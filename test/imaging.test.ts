// Headless tests for the canvas-free parts of imaging.ts. The canvas paths
// (fileToImageData / imageDataToBlob) need OffscreenCanvas and are checked in a
// real Gecko via src/dev/selftest.html.

import { describe, expect, test } from "bun:test";
import { fitWithin, looksLikeImage, renameForType } from "../src/shared/imaging";
import { encode, probeAny } from "@engine";

describe("fitWithin", () => {
  test("never upscales", () => {
    expect(fitWithin(800, 600, 2048)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
  test("caps the longest side, keeps aspect", () => {
    expect(fitWithin(4032, 3024, 2048)).toEqual({ width: 2048, height: 1536 });
    expect(fitWithin(3024, 4032, 2048)).toEqual({ width: 1536, height: 2048 });
  });
  test("extreme aspect stays ≥ 1 px", () => {
    expect(fitWithin(10000, 1, 100)).toEqual({ width: 100, height: 1 });
  });
});

describe("looksLikeImage", () => {
  test("uses MIME type when present", () => {
    expect(looksLikeImage("x.bin", "image/png")).toBe(true);
    expect(looksLikeImage("x.png", "application/pdf")).toBe(false);
  });
  test("falls back to the extension", () => {
    expect(looksLikeImage("Urlaub.JPG")).toBe(true);
    expect(looksLikeImage("bild.jpeg")).toBe(true);
    expect(looksLikeImage("notes.txt")).toBe(false);
  });
});

describe("renameForType", () => {
  test("swaps the extension, keeps the base name", () => {
    expect(renameForType("urlaub.jpg", "image/png")).toBe("urlaub.png");
    expect(renameForType("a.b.png", "image/jpeg")).toBe("a.b.jpg");
    expect(renameForType("noext", "image/png")).toBe("noext.png");
    expect(renameForType(".hidden", "image/png")).toBe(".hidden.png");
  });
});

describe("@engine alias", () => {
  test("resolves to the vendored engine and roundtrips", async () => {
    const w = 32, h = 32;
    const data = new Uint8ClampedArray(w * h * 4).fill(200);
    const img = { data, width: w, height: h, colorSpace: "srgb" } as ImageData;
    const out = await encode(img, "hi");
    expect(probeAny(out)).toMatchObject({ mode: "lossless", encrypted: false, length: 2 });
  });
});
