// selftest.ts — M0 end-to-end check of engine + imaging in the real runtime.
//
// Takes an image file, hides a known (encrypted) message in it, exports it the
// way the extension will (PNG for lossless, JPEG for robust), decodes the
// exported file again and checks that probeAny/decodeAny recover everything.
// Nothing is written back to the mail — this only proves the pipeline works.

import { encode, encodeRobust, robustMessageCapacityBytes, probeAny, decodeAny, isStegoError } from "@engine";
import { fileToImageData, imageDataToBlob } from "./imaging";

export const SELFTEST_MESSAGE = "Steganograph M0 Selbsttest ✓ äöü 🕵️";
export const SELFTEST_PASSWORD = "m0-selftest";

export interface Step {
  name: string;
  ok: boolean;
  ms: number;
  detail?: string;
}

export interface SelftestReport {
  ok: boolean;
  width: number;
  height: number;
  steps: Step[];
}

async function step<T>(steps: Step[], name: string, fn: () => Promise<T>, check?: (v: T) => string | null): Promise<T | undefined> {
  const t0 = performance.now();
  try {
    const v = await fn();
    const problem = check ? check(v) : null;
    steps.push({ name, ok: problem === null, ms: performance.now() - t0, detail: problem ?? undefined });
    return problem === null ? v : undefined;
  } catch (e) {
    const detail = isStegoError(e) ? `${e.code}: ${e.message}` : e instanceof Error ? e.message : String(e);
    steps.push({ name, ok: false, ms: performance.now() - t0, detail });
    return undefined;
  }
}

/**
 * Run the roundtrip on `source`. `maxSide` caps the carrier size so a huge
 * photo doesn't make the self-test slow (the real hide flow offers the same).
 */
export async function runSelftest(source: Blob, maxSide = 2048): Promise<SelftestReport> {
  const steps: Step[] = [];
  const report = (img?: ImageData): SelftestReport => ({
    ok: steps.length > 0 && steps.every((s) => s.ok),
    width: img?.width ?? 0,
    height: img?.height ?? 0,
    steps,
  });

  const carrier = await step(steps, "Bild dekodieren", () => fileToImageData(source, { maxSide }));
  if (!carrier) return report();

  // --- Lossless: PNG export must be byte-exact for the LSB payload. --------
  const stego = await step(steps, "Lossless: verstecken", () => encode(carrier, SELFTEST_MESSAGE, SELFTEST_PASSWORD));
  if (stego) {
    const png = await step(steps, "Lossless: als PNG exportieren", () => imageDataToBlob(stego, "image/png"));
    const back = png && (await step(steps, "Lossless: PNG wieder einlesen", () => fileToImageData(png)));
    if (back) {
      await step(
        steps,
        "Lossless: probeAny ohne Passwort",
        async () => probeAny(back),
        (p) => (p && p.mode === "lossless" && p.supported && p.encrypted ? null : `unerwartet: ${JSON.stringify(p)}`),
      );
      await step(
        steps,
        "Lossless: decodeAny mit Passwort",
        () => decodeAny(back, SELFTEST_PASSWORD),
        (r) => (r.message === SELFTEST_MESSAGE ? null : `falscher Text: ${r.message}`),
      );
    }
  }

  // --- Robust: JPEG export at the measured quality must survive. ------------
  if (robustMessageCapacityBytes(carrier) >= new TextEncoder().encode(SELFTEST_MESSAGE).length + 44) {
    const rob = await step(steps, "Robust: verstecken", () => encodeRobust(carrier, SELFTEST_MESSAGE, SELFTEST_PASSWORD));
    const jpg = rob && (await step(steps, "Robust: als JPEG exportieren", () => imageDataToBlob(rob, "image/jpeg")));
    const back = jpg && (await step(steps, "Robust: JPEG wieder einlesen", () => fileToImageData(jpg)));
    if (back) {
      await step(
        steps,
        "Robust: decodeAny mit Passwort",
        () => decodeAny(back, SELFTEST_PASSWORD),
        (r) => (r.mode === "robust" && r.message === SELFTEST_MESSAGE ? null : `unerwartet: ${r.mode} / ${r.message}`),
      );
    }
  } else {
    steps.push({ name: "Robust: übersprungen (Bild zu klein)", ok: true, ms: 0 });
  }

  return report(carrier);
}
