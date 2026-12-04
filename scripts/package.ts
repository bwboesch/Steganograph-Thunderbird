// package.ts — zip dist/ into an installable .xpi (manifest.json at the root).
// Run via `bun run package` (which builds first).

import { existsSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const dist = resolve(root, "dist");
const manifestPath = resolve(dist, "manifest.json");

if (!existsSync(manifestPath)) {
  console.error("dist/manifest.json missing — run `bun run build` first");
  process.exit(1);
}

const { version } = JSON.parse(readFileSync(manifestPath, "utf8")) as { version: string };
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as { version: string };
if (pkg.version !== version) {
  console.error(`version mismatch: package.json ${pkg.version} ≠ manifest.json ${version}`);
  process.exit(1);
}

const xpi = resolve(root, `steganograph-thunderbird-${version}.xpi`);
rmSync(xpi, { force: true });

// -X: no extra file attributes, -r: recurse; run inside dist so paths are root-relative.
const proc = Bun.spawnSync(["zip", "-q", "-X", "-r", xpi, "."], { cwd: dist, stdout: "inherit", stderr: "inherit" });
if (proc.exitCode !== 0) process.exit(proc.exitCode ?? 1);

console.log(`→ ${xpi}`);
