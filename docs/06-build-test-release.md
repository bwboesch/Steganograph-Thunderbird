# 06 – Build, Test, Release

## Toolchain

Wie im Hauptprojekt: **Bun** (auf dieser Maschine gibt es kein Node), **TypeScript
~5.6**, **Vite 5**.

```bash
bun install
bun run typecheck
bun run build        # → dist/ (manifest.json, background.js, compose/, display/, _locales/, icons/)
bun run package      # → steganograph-thunderbird-<version>.xpi
```

Skizze für `package.json` (umgesetzt ist eine Variante mit `scripts/package.ts` statt `zip` im Skript):

```jsonc
{
  "scripts": {
    "typecheck": "tsc --noEmit",
    "build": "tsc --noEmit && vite build",
    "package": "bun run build && cd dist && zip -r -FS ../steganograph-thunderbird.xpi .",
    "test": "bun run test/*.test.ts"
  },
  "devDependencies": {
    "typescript": "~5.6.3",
    "vite": "^5.4.10",
    "vite-plugin-static-copy": "*"   // manifest, _locales, icons nach dist kopieren
  }
}
```

Typen für `messenger.*`: Thunderbird veröffentlicht Schema-Dateien. Es gibt
Community-Typpakete (z. B. auf npm unter „thunderbird webext types“ suchen,
Version passend zur ESR wählen). Notfalls eine schmale eigene `messenger.d.ts`
nur für die genutzten APIs schreiben. Das ist bei ca. 15 Funktionen überschaubar.

### Vite-Hinweise

- **Mehrere Einstiegspunkte:** `background.ts`, `compose/popup.html`, `display/popup.html`
  und `options/options.html` über `build.rollupOptions.input`.
- **Kein Minify** (`build.minify: false`). Das erleichtert das ATN-Review deutlich,
  und die Größe spielt bei einer lokal installierten Erweiterung keine Rolle.
- `base: "./"`, weil Erweiterungsseiten relativ laden.
- Keine Code-Splitting-Chunks mit Hash-Namen nötig, aber auch nicht schädlich.
- Das XPI ist ein ZIP mit `manifest.json` **im Wurzelverzeichnis** (nicht in einem
  Unterordner).

## In Thunderbird laden (Entwicklung)

1. Thunderbird öffnen, ☰ → *Add-ons und Themes* → Zahnrad → **Add-ons debuggen**
   (`about:debugging#/runtime/this-firefox`).
2. **Temporäres Add-on laden…** und `dist/manifest.json` wählen.
3. Nach jedem `bun run build` dort auf **Neu laden** klicken.
4. **Untersuchen** öffnet die DevTools für den Hintergrund. Popups lassen sich
   untersuchen, wenn in den DevTools „Popups nicht automatisch ausblenden“ aktiv ist.

`web-ext run` unterstützt Thunderbird nicht offiziell. `web-ext lint` ist
trotzdem nützlich, kennt aber die Mail-APIs nicht und meldet sie als unbekannt.
Diese Meldungen kann man ignorieren.

Für Tests ein **eigenes Thunderbird-Profil** mit einem Testkonto anlegen
(`thunderbird -P`, dann „Profil erstellen“). Ein lokaler Ordner reicht oft:
Mails per „Als Entwurf speichern“ und Kopieren landen ohne Versand in Ordnern.

## Tests

| Ebene | Wie |
|---|---|
| **Engine** | Liegt im Hauptrepo: `bun run test` (63/63, inkl. `probe*`, `probeAny`, `decodeAny`, Fehlercodes). Bei einem Submodule-Update dort laufen lassen. |
| **`modes.ts`, Fehler-Mapping** | Headless mit Bun: jeder `StegoError.code` wird auf einen übersetzten Text abgebildet. Die Erkennung selbst (`probeAny`) ist bereits in der Engine getestet. |
| **`imaging.ts`** | Braucht `OffscreenCanvas`, das Bun nicht hat. Nur in Thunderbird bzw. Playwright-Firefox testen, oder die Schnittstelle so schneiden, dass die Logik ohne Canvas testbar ist. |
| **Thunderbird (automatisch)** | `bun run smoke`: baut `dist-smoke/` (Release-Build plus `src/smoke/smoketest.ts` als Hintergrund und Test-Berechtigungen), legt in `.cache/tb-smoke-profile` ein frisches Profil mit lokalem Konto an, lädt das unsignierte Add-on, startet Thunderbird `--headless` und wertet die `[SMOKE]`-Zeilen auf stdout aus. Binary über `THUNDERBIRD_BIN`, sonst automatisch gesucht (Snap: direkt `/snap/thunderbird/current/usr/lib/thunderbird/thunderbird`). Das echte Profil bleibt unberührt. |
| **Interop** | In Thunderbird verstecken, in der PWA auslesen, und umgekehrt. Pro Modus einmal. **Pflicht vor jedem Release.** |
| **Mailweg** | Mail an sich selbst über einen echten Server senden, empfangen und auslesen. Zusätzlich: Empfang auf iPhone, Weiterleitung mit „Mittel“, zurück an Thunderbird. Nur Resize-robust sollte das überstehen. |

### Manuelle Testmatrix (Kurzform)

| Fall | Erwartung |
|---|---|
| PNG-Träger, Lossless, mit/ohne Passwort | Roundtrip ok, Badge 🔒/• |
| JPEG-Träger, Lossless | Anhang wird zu `.png` umbenannt, Roundtrip ok |
| Robust, mit JPEG Q75 neu gespeichert | ok |
| Resize-robust, auf 50 % skaliert | ok |
| falsches Passwort | Meldung „Falsches Passwort…“, kein Absturz |
| Bild ohne Nachricht | kein Badge, Popup: „nichts gefunden“ |
| 40-MP-Bild | Auto-Scan überspringt (Größengrenze), manuelles Auslesen funktioniert |
| Mail mit 10 Bildanhängen | Auto-Scan blockiert die Oberfläche nicht spürbar |
| OpenPGP-verschlüsselte Mail mit Bild | Verhalten dokumentieren |
| Inline-Bild (eingefügt in HTML-Mail) | Verhalten dokumentieren (siehe offene Fragen) |

## Release auf GitHub (automatisch)

`.github/workflows/build.yml` testet und baut bei jedem Push. Bei einem **Tag**
`vX.Y.Z` veröffentlicht er zusätzlich ein GitHub-Release mit dem `.xpi`, dem
Quell-ZIP (inklusive Engine-Submodule) und den `SHA256SUMS`:

```bash
# 1. Version in public/manifest.json UND package.json erhöhen, committen
git tag -a v0.2.0 -m "v0.2.0 – …"
git push origin main v0.2.0
```

- Der Tag muss zur Manifest-Version passen, sonst bricht der Lauf ab.
- 0.x-Versionen und Versionen mit `-` (z. B. `1.0.0-rc1`) werden als Vorabversion markiert.
- Gibt es das Release schon, werden nur seine Dateien ersetzt.
- Lokal liefert `bun run release-assets` dieselben Dateien in `release/`.
- `bun run smoke` läuft **nicht** in CI (dort gibt es kein Thunderbird). Vor dem Taggen lokal ausführen.

## Release auf addons.thunderbird.net (ATN)

1. Konto auf <https://addons.thunderbird.net> anlegen. Das macht der Entwickler selbst.
2. **Neues Add-on einreichen**, XPI hochladen, dann *„Auf dieser Seite gelistet“*
   oder *„Selbst verteilt“* (signiert, aber nicht gelistet) wählen.
3. **Quellcode-Einreichung:** Weil der Code gebündelt (Vite) ist, verlangt ATN ein
   Quell-ZIP plus Build-Anleitung, mit der die Reviewer das XPI byte-gleich
   nachbauen können:
   - Repo-Snapshot **inklusive Submodule-Inhalt** (`git archive` nimmt Submodules
     nicht mit, deshalb z. B. `git ls-files --recurse-submodules | zip -@ src.zip`).
   - `BUILD.md` mit genauen Versionen (Bun, `bun.lock`) und dem Befehl
     `bun install --frozen-lockfile && bun run build`.
   - Reviewer haben eventuell kein Bun. Prüfen, ob `npm ci && npx vite build`
     dasselbe Ergebnis liefert, und das alternativ dokumentieren.
4. Listing-Texte (de/en), Screenshots (Verfassen-Popup, Badge, Auslesen-Popup),
   Datenschutzangabe „sammelt keine Daten, kein Netzwerkzugriff“.
5. Versionierung: SemVer. `version` im Manifest **muss** bei jedem Upload steigen.
6. Optional: CI-Workflow (GitHub Actions wie im Hauptprojekt), der bei einem Tag
   das XPI und das Quell-ZIP als Release-Artefakte baut.

Selbst verteilen ohne ATN: Thunderbird verlangt für dauerhaft installierte
Add-ons eine Signatur. Unsignierte XPIs laufen nur temporär oder mit
geändertem `xpinstall.signatures.required` in Entwickler- bzw. ESR-Konfigurationen.
Deshalb ist auch für private Nutzung ATN „selbst verteilt“ der einfachste Weg.
**Diese Regel vor dem Release für die Ziel-ESR prüfen.**
