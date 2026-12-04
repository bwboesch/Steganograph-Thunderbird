// report.ts — tiny DOM helpers shared by the popups and the dev page.
// Everything is rendered with textContent: hidden messages come from strangers.

import type { SelftestReport } from "./selftest";

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: { class?: string; text?: string; title?: string } = {},
  ...children: (Node | null | undefined)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props.class) el.className = props.class;
  if (props.text !== undefined) el.textContent = props.text;
  if (props.title) el.title = props.title;
  for (const c of children) if (c) el.append(c);
  return el;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function renderReport(r: SelftestReport): HTMLElement {
  const list = h("ul", { class: "steps" });
  for (const s of r.steps) {
    list.append(
      h(
        "li",
        { class: s.ok ? "step step--ok" : "step step--fail" },
        h("span", { class: "step__mark", text: s.ok ? "✓" : "✗" }),
        h("span", { class: "step__name", text: s.name }),
        h("span", { class: "step__ms", text: `${Math.round(s.ms)} ms` }),
        s.detail ? h("div", { class: "step__detail", text: s.detail }) : null,
      ),
    );
  }
  const summary = h("p", {
    class: r.ok ? "status status--ok" : "status status--error",
    text: r.ok ? `Selbsttest bestanden (${r.width}×${r.height})` : "Selbsttest fehlgeschlagen",
  });
  summary.setAttribute("role", "status");
  summary.dataset.result = r.ok ? "pass" : "fail";
  return h("div", { class: "report" }, summary, list);
}
