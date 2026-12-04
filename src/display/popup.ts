// Message-display popup (M0): list the image attachments of the displayed
// message and probe each one for a hidden message (public header only, no
// password). Revealing the text is M2.

import { probeAny, type ModeProbe } from "@engine";
import { fileToImageData, looksLikeImage } from "../shared/imaging";
import { formatBytes, h } from "../shared/report";

const list = document.getElementById("attachments") as HTMLUListElement;
const status = document.getElementById("status") as HTMLParagraphElement;
const footer = document.getElementById("footer") as HTMLParagraphElement;

footer.textContent = `Version ${messenger.runtime.getManifest().version}`;

const MODE_LABEL: Record<ModeProbe["mode"], string> = {
  lossless: "Lossless (PNG)",
  robust: "Robust (JPEG)",
  resilient: "Resize-robust (JPEG)",
};

function describe(p: ModeProbe | null): { text: string; kind: "ok" | "" } {
  if (!p) return { text: "keine versteckte Nachricht", kind: "" };
  if (!p.supported) return { text: `${MODE_LABEL[p.mode]}, unbekannte Formatversion ${p.version}`, kind: "ok" };
  const enc = p.encrypted ? "verschlüsselt 🔒" : "unverschlüsselt";
  return { text: `${MODE_LABEL[p.mode]} · ${enc} · ${p.length} B`, kind: "ok" };
}

async function displayedMessageId(): Promise<number> {
  const [tab] = await messenger.tabs.query({ active: true, currentWindow: true });
  const res = await messenger.messageDisplay.getDisplayedMessages(tab?.id);
  const msgs = Array.isArray(res) ? res : res.messages;
  if (msgs.length !== 1) throw new Error("Bitte genau eine Nachricht anzeigen.");
  return msgs[0].id;
}

async function main(): Promise<void> {
  const messageId = await displayedMessageId();
  const all = await messenger.messages.listAttachments(messageId);
  const images = all.filter((a) => looksLikeImage(a.name, a.contentType));

  if (images.length === 0) {
    list.append(h("li", { class: "empty", text: "Diese Mail hat keine Bildanhänge." }));
    return;
  }

  for (const att of images) {
    const result = h("span", { class: "attachment__meta", text: "wird geprüft…" });
    list.append(
      h(
        "li",
        { class: "attachment" },
        h("span", { class: "attachment__name", text: att.name, title: att.name }),
        h("span", { class: "attachment__meta", text: `${att.contentType} · ${formatBytes(att.size)}` }),
        result,
      ),
    );
    try {
      const file = await messenger.messages.getAttachmentFile(messageId, att.partName);
      const d = describe(probeAny(await fileToImageData(file)));
      result.textContent = d.text;
      if (d.kind) result.className = "attachment__meta status--ok";
    } catch (e) {
      result.textContent = e instanceof Error ? e.message : String(e);
      result.className = "attachment__meta status--error";
    }
  }
}

main().catch((e) => {
  status.className = "status status--error";
  status.textContent = e instanceof Error ? e.message : String(e);
});
