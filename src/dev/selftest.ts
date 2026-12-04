import { runSelftest } from "../shared/selftest";
import { renderReport } from "../shared/report";

const out = document.getElementById("out") as HTMLDivElement;
const input = document.getElementById("file") as HTMLInputElement;

/** A smooth photo-like test carrier (no saturated areas to clip QIM offsets). */
async function generatedCarrier(width = 1024, height = 768): Promise<Blob> {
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

async function run(source: Blob): Promise<void> {
  out.replaceChildren();
  const report = await runSelftest(source);
  out.append(renderReport(report));
  document.title = `selftest:${report.ok ? "pass" : "fail"}`;
}

input.addEventListener("change", () => {
  const f = input.files?.[0];
  if (f) void run(f);
});

void generatedCarrier().then(run);
