// release-assets.ts — build everything a GitHub release ships, into release/:
//   steganograph-thunderbird-<v>.xpi      installable add-on (release build)
//   steganograph-thunderbird-<v>-src.zip  full source INCLUDING the engine
//                                          submodule (GitHub's auto archives omit it)
//   SHA256SUMS
//
//   bun run release-assets [--tag vX.Y.Z]
//
// With --tag, fails unless the tag matches the manifest version — so a pushed
// tag can never publish an add-on that reports a different version.
// Used by .github/workflows/build.yml and runnable locally.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const outDir = resolve(root, "release");

function sh(cmd: string[], opts: { cwd?: string; stdin?: string } = {}): string {
  const p = Bun.spawnSync(cmd, {
    cwd: opts.cwd ?? root,
    stdin: opts.stdin !== undefined ? new TextEncoder().encode(opts.stdin) : undefined,
    stdout: "pipe",
    stderr: "inherit",
  });
  if (p.exitCode !== 0) throw new Error(`${cmd.join(" ")} failed (${p.exitCode})`);
  return p.stdout.toString();
}

const version: string = JSON.parse(readFileSync(resolve(root, "public/manifest.json"), "utf8")).version;
const tagArg = process.argv.indexOf("--tag");
const tag = tagArg >= 0 ? process.argv[tagArg + 1] : undefined;
if (tag !== undefined && tag !== `v${version}`) {
  console.error(`tag ${tag} does not match manifest version ${version} (expected v${version})`);
  process.exit(1);
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

// 1. Add-on (scripts/package.ts builds dist/ and zips it).
sh(["bun", "run", "package"]);
const xpiName = `steganograph-thunderbird-${version}.xpi`;
renameSync(resolve(root, xpiName), resolve(outDir, xpiName));

// 2. Source archive: every tracked file, recursing into the submodule, minus
//    the engine repo's large prebuilt demo binaries (not needed to build).
const SKIP = /^vendor\/Steganograph\/(Steganograph-portable\.zip|Steganograph\.html|docs\/.*\.(gif|png))$/;
const files = sh(["git", "ls-files", "--recurse-submodules"])
  .split("\n")
  .filter((f) => f && !SKIP.test(f));
const srcName = `steganograph-thunderbird-${version}-src.zip`;
sh(["zip", "-q", "-X", resolve(outDir, srcName), "-@"], { stdin: files.join("\n") + "\n" });

// 3. Checksums.
const sums = [xpiName, srcName]
  .map((f) => `${createHash("sha256").update(readFileSync(resolve(outDir, f))).digest("hex")}  ${f}`)
  .join("\n");
writeFileSync(resolve(outDir, "SHA256SUMS"), sums + "\n");

console.log(`release/ (v${version}):\n${sums}`);
