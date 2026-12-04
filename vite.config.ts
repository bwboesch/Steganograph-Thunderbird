import { defineConfig, type Plugin } from "vite";
import { fileURLToPath } from "node:url";

// Build layout for the MailExtension:
//   src/            → Vite root; HTML entries keep their relative paths
//   public/         → copied verbatim to dist/ (manifest.json, _locales/, icons/)
//   dist/           → load dist/manifest.json as a temporary add-on, or zip to .xpi
//
// Not minified on purpose: addons.thunderbird.net reviewers must be able to read
// the bundle and rebuild it from source (see docs/06-build-test-release.md).

const r = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

/**
 * Vite marks bundled <script>/<link> tags `crossorigin`. Extension pages load
 * same-origin moz-extension:// resources, where that attribute only adds a CORS
 * mode that can fail — strip it.
 */
const stripCrossorigin = (): Plugin => ({
  name: "strip-crossorigin",
  enforce: "post",
  transformIndexHtml: (html) => html.replace(/ crossorigin(?=[\s>])/g, ""),
});

// `vite build --mode smoke` (bun run smoke) builds into dist-smoke/ with an
// extra background entry that drives the real Mail APIs; see src/smoke/ and
// scripts/tb-smoketest.ts. The release build never contains it.
export default defineConfig(({ mode }) => ({
  plugins: [stripCrossorigin()],
  root: r("./src"),
  publicDir: r("./public"),
  base: "./",
  resolve: {
    alias: [
      { find: /^@engine$/, replacement: r("./vendor/Steganograph/src/engine/index.ts") },
      { find: /^@engine\//, replacement: r("./vendor/Steganograph/src/engine/") },
    ],
  },
  server: {
    // Dev server only serves src/dev/selftest.html for testing the imaging
    // pipeline in a plain browser; the extension itself always runs from dist/.
    port: 5180,
    strictPort: true,
  },
  build: {
    outDir: r(mode === "smoke" ? "./dist-smoke" : "./dist"),
    emptyOutDir: true,
    target: "firefox128",
    minify: false,
    // Extension pages have a strict CSP and load modules natively — the
    // modulepreload polyfill is neither needed nor wanted.
    modulePreload: false,
    rollupOptions: {
      input: {
        background: r("./src/background.ts"),
        compose: r("./src/compose/popup.html"),
        display: r("./src/display/popup.html"),
        ...(mode === "smoke" ? { smoke: r("./src/smoke/smoketest.ts") } : {}),
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name].js",
        assetFileNames: "assets/[name][extname]",
      },
    },
  },
}));
