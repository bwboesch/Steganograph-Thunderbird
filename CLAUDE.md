# CLAUDE.md – Steganograph-Thunderbird

Thunderbird-MailExtension (MV3, ab Thunderbird 128 ESR), die die Engine der PWA
`../Steganograph` nutzt. Erst die Doku in `docs/` lesen. `docs/07-roadmap.md` sagt,
wo das Projekt steht.

## Befehle

`bun run test` · `bun run typecheck` · `bun run build` · `bun run package` (→ .xpi) ·
`bun run dev` (→ http://localhost:5180/dev/selftest.html) · `bun run smoke`
· `bun run release-assets` (→ release/). Ein Release entsteht durch Push eines Tags `vX.Y.Z`
(siehe docs/06).
(headless Thunderbird mit Wegwerf-Profil; vor jedem Commit, der Mail-APIs berührt). Klonen mit
`--recurse-submodules`; Engine-Update: `git -C vendor/Steganograph pull` und dann den
Submodule-Pointer committen.

## Regeln

- **Toolchain: Bun** (kein Node auf der Maschine), TypeScript, Vite.
- **Engine nicht kopieren oder ändern.** Sie wird aus `vendor/Steganograph/src/engine`
  über den Alias `@engine` eingebunden (Einstieg `@engine/index`: `probeAny`,
  `decodeAny`, `StegoError`). Engine-Änderungen gehören ins Hauptrepo
  `../Steganograph`, mit Tests dort (`bun run test`).
- Fehler immer über `isStegoError(e, code)` behandeln, nie über den Meldungstext.
- **Das Bildformat muss mit der PWA kompatibel bleiben.** Magic, Kryptoparameter,
  Δ und Raster nicht anfassen. Vor jedem Release einen Interop-Test machen (Thunderbird ⇄ PWA).
- **Sicherheit** (Details in `docs/05-sicherheit.md`): keine Passwörter speichern
  oder per `sendMessage` verschicken, versteckten Text nur per `textContent`
  rendern, keine Netzwerkzugriffe und keine Host-Berechtigungen.
- Neue Mail-APIs in <https://webextension-api.thunderbird.net/> (MV3) nachschlagen,
  in `src/types/messenger.d.ts` typisieren und in `src/smoke/smoketest.ts` mit
  echten Daten aufrufen. `bun run smoke` ist der Nachweis, nicht die Doku.
- Build nicht minifizieren (ATN-Quellcode-Review).
