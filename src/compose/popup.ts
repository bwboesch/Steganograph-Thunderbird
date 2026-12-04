// Compose popup (M0): list the image attachments of the current draft and run
// the engine+imaging self-test on a copy. The draft is never modified here —
// replacing the attachment is M1.

import { looksLikeImage } from "../shared/imaging";
import { runSelftest } from "../shared/selftest";
import { formatBytes, h, renderReport } from "../shared/report";

const list = document.getElementById("attachments") as HTMLUListElement;
const status = document.getElementById("status") as HTMLParagraphElement;
const footer = document.getElementById("footer") as HTMLParagraphElement;

footer.textContent = `Version ${messenger.runtime.getManifest().version}`;

async function composeTabId(): Promise<number> {
  const [tab] = await messenger.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) throw new Error("kein Verfassen-Fenster gefunden");
  return tab.id;
}

async function main(): Promise<void> {
  const tabId = await composeTabId();
  const all = await messenger.compose.listAttachments(tabId);
  const images = all.filter((a) => looksLikeImage(a.name));

  if (images.length === 0) {
    list.append(h("li", { class: "empty", text: "Keine Bildanhänge. Erst ein PNG oder JPEG anhängen." }));
    return;
  }

  for (const att of images) {
    const button = h("button", { text: "Selbsttest" });
    const item = h(
      "li",
      { class: "attachment" },
      h("span", { class: "attachment__name", text: att.name, title: att.name }),
      h("span", { class: "attachment__meta", text: formatBytes(att.size) }),
      h("span", { class: "attachment__action" }, button),
    );
    button.addEventListener("click", async () => {
      button.disabled = true;
      item.querySelector(".report")?.remove();
      try {
        const file = await messenger.compose.getAttachmentFile(att.id);
        item.append(renderReport(await runSelftest(file)));
      } catch (e) {
        item.append(h("p", { class: "status status--error report", text: e instanceof Error ? e.message : String(e) }));
      } finally {
        button.disabled = false;
      }
    });
    list.append(item);
  }
}

main().catch((e) => {
  status.className = "status status--error";
  status.textContent = e instanceof Error ? e.message : String(e);
});
