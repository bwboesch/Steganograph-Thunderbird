// smoketest.ts — background entry for the SMOKE build only (bun run smoke).
//
// Runs inside a real Thunderbird against a throwaway profile and exercises
// every MailExtension call the add-on relies on, with real data:
//   1. Gecko imaging: engine + OffscreenCanvas roundtrip (same self-test as the popup)
//   2. Compose: open a draft with an image attachment → listAttachments →
//      getAttachmentFile → self-test; tabs.query shape as the popup sees it
//   3. Display: import a mail whose PNG attachment carries an encrypted hidden
//      message → listAttachments / getAttachmentFile → probeAny + decodeAny;
//      open it → getDisplayedMessages (shape differs MV2 vs MV3)
// Results go to the console as "[SMOKE] …" lines; scripts/tb-smoketest.ts
// reads them from Thunderbird's stdout. Never shipped: the release build has
// neither this file nor the extra permissions it needs.

import "../background";
import { encode, probeAny, decodeAny } from "@engine";
import { fileToImageData, imageDataToBlob } from "../shared/imaging";
import { runSelftest } from "../shared/selftest";

// Extra APIs used only here are typed in ./messenger-smoke.d.ts.
// `import` is a reserved word, so it can't be declared as a namespace function.
const importMessage = (file: File, destination: string): Promise<messenger.messages.MessageHeader> =>
  (messenger.messages as unknown as {
    import(file: File, destination: string): Promise<messenger.messages.MessageHeader>;
  }).import(file, destination);

const SECRET = "Hallo aus dem Thunderbird-Smoke-Test ✓";
const PASSWORD = "smoke-pw";

let failures = 0;
const log = (msg: string): void => console.log(`[SMOKE] ${msg}`);

async function check<T>(name: string, fn: () => Promise<T>, verify?: (v: T) => string | null): Promise<T | undefined> {
  try {
    const v = await fn();
    const problem = verify ? verify(v) : null;
    if (problem) {
      failures++;
      log(`FAIL ${name}: ${problem}`);
      return undefined;
    }
    log(`ok   ${name}`);
    return v;
  } catch (e) {
    failures++;
    log(`FAIL ${name}: ${e instanceof Error ? `${e.name}: ${e.message}` : String(e)}`);
    return undefined;
  }
}

async function carrierPng(width = 800, height = 600): Promise<Blob> {
  const c = new OffscreenCanvas(width, height);
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      img.data[p] = 128 + 60 * Math.sin(x / 40) * Math.cos(y / 55);
      img.data[p + 1] = 128 + 50 * Math.sin((x + y) / 60);
      img.data[p + 2] = 128 + 40 * Math.cos(x / 70);
      img.data[p + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return c.convertToBlob({ type: "image/png" });
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/.{76}/g, "$&\r\n");
}

function eml(pngBase64: string): string {
  return [
    "From: Smoke Sender <sender@example.invalid>",
    "To: Smoke Receiver <receiver@example.invalid>",
    "Subject: Steganograph smoke test",
    `Date: ${new Date().toUTCString()}`,
    "Message-ID: <steganograph-smoke@example.invalid>",
    "MIME-Version: 1.0",
    'Content-Type: multipart/mixed; boundary="SMOKE-BOUNDARY"',
    "",
    "--SMOKE-BOUNDARY",
    "Content-Type: text/plain; charset=utf-8",
    "",
    "Schöne Grüße, siehe Bild.",
    "--SMOKE-BOUNDARY",
    'Content-Type: image/png; name="urlaub.png"',
    'Content-Disposition: attachment; filename="urlaub.png"',
    "Content-Transfer-Encoding: base64",
    "",
    pngBase64,
    "--SMOKE-BOUNDARY--",
    "",
  ].join("\r\n");
}

async function run(): Promise<void> {
  log(`start: ${messenger.runtime.getManifest().name} ${messenger.runtime.getManifest().version}, UA ${navigator.userAgent}`);

  // 1. Gecko imaging + engine.
  const carrier = await carrierPng();
  await check("gecko: self-test (lossless PNG + robust JPEG)", () => runSelftest(carrier), (r) =>
    r.ok ? null : r.steps.filter((s) => !s.ok).map((s) => `${s.name}: ${s.detail}`).join("; "),
  );

  // 2. Compose side.
  const tab = await check("compose.beginNew with image attachment", () =>
    messenger.compose.beginNew({
      subject: "Steganograph smoke draft",
      attachments: [{ file: new File([carrier], "urlaub.png", { type: "image/png" }), name: "urlaub.png" }],
    }),
  );
  if (tab?.id !== undefined) {
    const tabId = tab.id;
    // Attachments are added asynchronously; give the window a moment.
    let atts: messenger.compose.ComposeAttachment[] = [];
    for (let i = 0; i < 20 && atts.length === 0; i++) {
      atts = await messenger.compose.listAttachments(tabId);
      if (atts.length === 0) await new Promise((r) => setTimeout(r, 250));
    }
    log(`info compose.listAttachments → ${JSON.stringify(atts)}`);
    const att = atts.find((a) => a.name === "urlaub.png");
    if (!att) {
      failures++;
      log("FAIL compose.listAttachments: urlaub.png not listed");
    } else {
      const file = await check("compose.getAttachmentFile", () => messenger.compose.getAttachmentFile(att.id), (f) =>
        f instanceof File && f.size > 0 ? null : `unexpected ${String(f)}`,
      );
      if (file) {
        log(`info attachment file: name=${file.name} type=${file.type || "(empty)"} size=${file.size}`);
        await check("compose: self-test on the attachment", () => runSelftest(file), (r) => (r.ok ? null : "self-test failed"));
      }
    }
    const tabs = await messenger.tabs.query({ windowId: tab.windowId, active: true } as never);
    log(`info tabs.query in compose window → ${JSON.stringify(tabs.map((t) => ({ id: t.id, type: t.type })))}`);
  }

  // 3. Display side.
  const stegoImage = await encode(await fileToImageData(carrier), SECRET, PASSWORD);
  const stegoPng = await imageDataToBlob(stegoImage, "image/png");
  const accounts = await check("accounts.list", () => messenger.accounts.list(false), (a) => (a.length ? null : "no accounts"));
  const root = accounts?.find((a) => a.rootFolder)?.rootFolder;
  const folder = root && (await check("folders.create", () => messenger.folders.create(root.id, `smoke-${Date.now()}`)));
  if (folder) {
    const file = new File([eml(await toBase64(stegoPng))], "smoke.eml", { type: "message/rfc822" });
    const msg = await check("messages.import", () => importMessage(file, folder.id));
    if (msg) {
      const list = await check("messages.listAttachments", () => messenger.messages.listAttachments(msg.id), (l) =>
        l.some((a) => a.name === "urlaub.png") ? null : `got ${JSON.stringify(l)}`,
      );
      log(`info messages.listAttachments → ${JSON.stringify(list)}`);
      const att = list?.find((a) => a.name === "urlaub.png");
      if (att) {
        const f = await check("messages.getAttachmentFile", () => messenger.messages.getAttachmentFile(msg.id, att.partName));
        if (f) {
          const img = await fileToImageData(f);
          await check("display: probeAny without password", async () => probeAny(img), (p) =>
            p?.mode === "lossless" && p.supported && p.encrypted ? null : `got ${JSON.stringify(p)}`,
          );
          await check("display: decodeAny with password", () => decodeAny(img, PASSWORD), (r) =>
            r.message === SECRET ? null : `got ${JSON.stringify(r)}`,
          );
        }
      }
      const shown = await check("messageDisplay.open", () => messenger.messageDisplay.open({ messageId: msg.id, location: "tab" }));
      if (shown?.id !== undefined) {
        await check("messageDisplay.getDisplayedMessages", () => messenger.messageDisplay.getDisplayedMessages(shown.id), (r) => {
          const msgs = Array.isArray(r) ? r : r?.messages;
          log(`info getDisplayedMessages shape: ${Array.isArray(r) ? "array" : "MessageList"}`);
          return msgs?.length === 1 && msgs[0].id === msg.id ? null : `got ${JSON.stringify(r)}`;
        });
      }
    }
  }

  // 4. Popup pages: load each as a tab and inspect its DOM via getViews().
  //    Proves the bundled modules + CSS load under the extension CSP. (In a
  //    tab the "active tab" is the page itself, so the API part is expected to
  //    report an error — that path is covered by sections 2 and 3.)
  for (const page of ["compose/popup.html", "display/popup.html"]) {
    await check(`popup page loads: ${page}`, async () => {
      const t = await messenger.tabs.create({ url: page });
      let view: Window | undefined;
      for (let i = 0; i < 40; i++) {
        view = messenger.extension.getViews({ type: "tab" }).find((v) => v.location.pathname.endsWith(page));
        if (view?.document.getElementById("footer")?.textContent) break;
        await new Promise((r) => setTimeout(r, 100));
      }
      const doc = view?.document;
      const footer = doc?.getElementById("footer")?.textContent ?? "";
      const styled = doc ? view!.getComputedStyle(doc.body).width === "380px" : false;
      const status = doc?.getElementById("status")?.textContent ?? "";
      if (t.id !== undefined) await messenger.tabs.remove(t.id);
      return { footer, styled, status };
    }, (r) => {
      log(`info ${page}: footer="${r.footer}" styled=${r.styled} status="${r.status}"`);
      return r.footer.startsWith("Version ") && r.styled ? null : "script or CSS did not load";
    });
  }

  log(`DONE ${failures === 0 ? "PASS" : `FAIL (${failures})`}`);
}

run().catch((e) => {
  log(`FAIL uncaught: ${e instanceof Error ? e.stack : String(e)}`);
  log("DONE FAIL (uncaught)");
});
