// tb-smoketest.ts — run the add-on in a real, headless Thunderbird.
//
//   bun run smoke            (uses $THUNDERBIRD_BIN, else autodetects)
//
// 1. builds dist-smoke/ (release build + src/smoke/smoketest.ts as background)
// 2. patches its manifest: smoke background, extra permissions for the test
// 3. creates a FRESH throwaway profile in .cache/tb-smoke-profile — your real
//    Thunderbird profile is never touched — with one local account/identity,
//    console → stdout, and the unsigned add-on side-loaded
// 4. starts Thunderbird --headless, streams "[SMOKE]" lines, exits with the
//    result once "[SMOKE] DONE …" appears (or after a timeout)

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const out = resolve(root, "dist-smoke");
const cache = resolve(root, ".cache");
const profile = resolve(cache, "tb-smoke-profile");
const TIMEOUT_MS = Number(process.env.SMOKE_TIMEOUT_MS ?? 120_000);

function findThunderbird(): string {
  const candidates = [
    process.env.THUNDERBIRD_BIN,
    // Snap: the wrapper refuses to start outside a snap cgroup (e.g. in IDE
    // sandboxes); the bundled binary runs fine directly.
    "/snap/thunderbird/current/usr/lib/thunderbird/thunderbird",
    "/usr/lib/thunderbird/thunderbird",
    "/usr/bin/thunderbird",
    "/Applications/Thunderbird.app/Contents/MacOS/thunderbird",
  ];
  for (const c of candidates) if (c && existsSync(c)) return c;
  throw new Error("Thunderbird not found — set THUNDERBIRD_BIN");
}

function sh(cmd: string[], cwd = root): void {
  const p = Bun.spawnSync(cmd, { cwd, stdout: "inherit", stderr: "inherit" });
  if (p.exitCode !== 0) throw new Error(`${cmd.join(" ")} failed (${p.exitCode})`);
}

// --- 1+2: build and patch ------------------------------------------------------
sh(["bunx", "vite", "build", "--mode", "smoke", "--logLevel", "warn"]);
const manifestPath = resolve(out, "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
manifest.background.scripts = ["smoke.js"];
manifest.permissions = [...new Set([...manifest.permissions, "accountsRead", "accountsFolders", "messagesImport"])];
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
const addonId: string = manifest.browser_specific_settings.gecko.id;

// --- 3: fresh profile ------------------------------------------------------------
rmSync(profile, { recursive: true, force: true });
mkdirSync(resolve(profile, "extensions"), { recursive: true });
const xpi = resolve(profile, "extensions", `${addonId}.xpi`);
sh(["zip", "-q", "-X", "-r", xpi, "."], out);

const prefs: Record<string, string | number | boolean> = {
  // console.* from extension pages → stdout
  "devtools.console.stdout.chrome": true,
  "devtools.console.stdout.content": true,
  "browser.dom.window.dump.enabled": true,
  // side-loaded, unsigned add-on: enable without prompts
  "xpinstall.signatures.required": false,
  "extensions.autoDisableScopes": 0,
  "extensions.enabledScopes": 15,
  // quiet, offline first run
  "mail.shell.checkDefaultClient": false,
  "mail.provider.suppress_dialog_on_startup": true,
  "mailnews.start_page.enabled": false,
  "app.update.enabled": false,
  "app.update.auto": false,
  "datareporting.policy.dataSubmissionEnabled": false,
  "toolkit.telemetry.enabled": false,
  "mail.rights.override": true,
  "mail.spotlight.firstRunDone": true,
  "browser.shell.checkDefaultBrowser": false,
  // one local account with an identity, so compose windows can open
  "mail.accountmanager.accounts": "account1",
  "mail.accountmanager.defaultaccount": "account1",
  "mail.accountmanager.localfoldersserver": "server1",
  "mail.account.account1.server": "server1",
  "mail.account.account1.identities": "id1",
  "mail.server.server1.type": "none",
  "mail.server.server1.hostname": "Local Folders",
  "mail.server.server1.userName": "nobody",
  "mail.server.server1.name": "Local Folders",
  "mail.identity.id1.useremail": "smoke@example.invalid",
  "mail.identity.id1.fullName": "Smoke Test",
  "mail.identity.id1.valid": true,
};
writeFileSync(
  resolve(profile, "user.js"),
  Object.entries(prefs)
    .map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`)
    .join("\n") + "\n",
);
cpSync(resolve(root, "public/manifest.json"), resolve(cache, "manifest.release.json")); // for diffing, if curious

// --- 4: run ------------------------------------------------------------------------
const bin = findThunderbird();
console.log(`→ ${bin} --headless (profile ${profile})`);
const tb = Bun.spawn([bin, "--headless", "--no-remote", "-profile", profile], {
  stdout: "pipe",
  stderr: "pipe",
  env: { ...process.env, MOZ_HEADLESS: "1" },
});

let result: "PASS" | "FAIL" | null = null;
const timer = setTimeout(() => {
  console.log(`[SMOKE] timeout after ${TIMEOUT_MS} ms`);
  tb.kill();
}, TIMEOUT_MS);

async function pump(stream: ReadableStream<Uint8Array>, verbose: boolean): Promise<void> {
  const dec = new TextDecoder();
  let buf = "";
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 1);
      const i = line.indexOf("[SMOKE]");
      if (i >= 0) {
        const msg = line.slice(i);
        console.log(msg.replace(/"\s*$/, ""));
        const m = /\[SMOKE\] DONE (PASS|FAIL)/.exec(msg);
        if (m) {
          result = m[1] as "PASS" | "FAIL";
          clearTimeout(timer);
          tb.kill();
        }
      } else if (verbose || /error|exception|warn/i.test(line)) {
        if (process.env.SMOKE_VERBOSE) console.log(`  · ${line}`);
      }
    }
  }
}

await Promise.all([pump(tb.stdout, false), pump(tb.stderr, false), tb.exited]);
console.log(result ? `smoke test: ${result}` : "smoke test: no result (see SMOKE_VERBOSE=1)");
process.exit(result === "PASS" ? 0 : 1);
