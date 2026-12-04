# 07 – Roadmap und offene Fragen

## Meilensteine

### M0 – Gerüst ✅
- Repo, Submodule `vendor/Steganograph` (gepinnt auf `a12fd78`), Bun, Vite, TS,
  `public/manifest.json` (MV3, ab 128), Icons, `_locales` de/en.
- Popups mit Anhangsliste: Verfassen-Fenster mit **Selbsttest** (Engine plus
  Bildverarbeitung, Lossless und Robust, Anhang bleibt unverändert),
  Nachrichtenanzeige mit `probeAny` pro Bildanhang.
- `imaging.ts` (OffscreenCanvas, 50-MP-Grenze, optionales Herunterskalieren).
- `bun run package` erzeugt das XPI.
- **Geprüft:** Typecheck, `bun run test` (7/7), Build ohne `eval`/Inline-Skripte,
  Selbsttest im Browser (Chromium) 10/10 und **`bun run smoke` in Thunderbird
  161 (headless, Wegwerf-Profil): alle Schritte bestanden.** Das umfasst:
  Bildverarbeitung in Gecko, `compose.beginNew`/`listAttachments`/`getAttachmentFile`
  mit Selbsttest am echten Anhang, `messages.import`/`listAttachments`/
  `getAttachmentFile` mit `probeAny` und `decodeAny` auf einer präparierten Mail,
  `messageDisplay.open`/`getDisplayedMessages` sowie das Laden beider
  Popup-Seiten unter der Erweiterungs-CSP.
- **Nicht automatisiert:** echte Klicks auf die Toolbar-Buttons (Popup-Kontext).
  Ein kurzer manueller Test in der eigenen Thunderbird-Installation lohnt sich vor M1.

### M1 – Verstecken (MVP)
- Kontextmenü `compose_attachments` → Popup → `encode()` (nur **Lossless**) →
  `updateAttachment`.
- Kapazitätsanzeige, Passwort plus Wiederholung, Probe-Lesen vor dem Ersetzen.
- Interop-Test: das Ergebnis in der PWA auslesen.

### M2 – Auslesen (MVP)
- `message_display_action`-Popup: Anhänge auflisten, Passwort, `decode()`.
- Kontextmenü `message_attachments`.
- Interop-Test: ein PWA-Bild per Mail empfangen und auslesen.

### M3 – Alle Modi und Erkennung
- Robust und Resize-robust im Verstecken-Popup, Ergebnis als JPEG.
- Auto-Scan beim Anzeigen über `probeAny()` der Engine, Badges.
- Träger herunterskalieren, Größenwarnung.

### M4 – Feinschliff und Release
- Einstellungen (`options_ui`), `_locales` de/en, Dark Mode.
- `compose.onBeforeSend`-Warnung bei unverschlüsselt versteckten Nachrichten.
- ATN-Einreichung mit Quell-ZIP (siehe [06](06-build-test-release.md)).

### Später
- Kodieren/Dekodieren in einem **Worker**, damit sehr große Bilder die
  Oberfläche nicht blockieren.
- **Stealth-Format** ohne öffentlichen Magic: Der Header würde ebenfalls über die
  passwortgeschlüsselte Permutation laufen, dann wäre ohne Passwort nichts
  erkennbar. Kostet die Badge-Erkennung und braucht eine neue Formatversion in
  der Engine.
- Eingehende Mails **ordnerweise** scannen (Suchlauf statt nur beim Anzeigen).
- Kurzer Herkunftsnachweis bzw. Wasserzeichen über Resize-robust.

## Änderungen am Hauptprojekt (Steganograph)

**Erledigt** (im Hauptrepo umgesetzt, 63/63 Tests):

1. ✅ `probe(image)`, `probeRobust`, `probeResilient` liefern
   `{found, supported, version, encrypted, length}` ohne Passwort und ohne Exceptions.
2. ✅ `StegoError` mit `code` (`NO_MESSAGE`, `BAD_VERSION`, `PASSWORD_REQUIRED`,
   `BAD_PASSWORD`, `CORRUPT`, `TOO_LARGE`), dazu `isStegoError()`.
3. ✅ Einstiegspunkt `src/engine/index.ts` mit `probeAny()` und `decodeAny()`.
   Die PWA nutzt ihn bereits.

Noch offen bzw. bei Bedarf:
- `exports`-Feld in `package.json`, falls statt Submodule ein Workspace-Paket
  verwendet wird.
- Die PWA-Oberfläche zeigt noch die englischen Engine-Texte. Ein Code→Text-Mapping
  wie in [04](04-ux-ablaeufe.md) wäre dort genauso sinnvoll.

Unverändert lassen: Kryptoparameter, Magic-Werte, Schrittweiten (Δ) und
Kachelraster. Sie sind Teil des Formats; jede Änderung braucht eine neue Version.

## Offene Fragen (vor bzw. während M1–M3 klären)

| # | Frage | Wie klären |
|---|---|---|
| 1 | Liefert `messages.listAttachments` **Inline-Bilder** (eingefügt in HTML-Mails)? | In Thunderbird testen. Sonst `messages.getFull` und den MIME-Baum durchlaufen. |
| 2 | Kann man **eingefügte Inline-Bilder** im Verfassen-Fenster erreichen? Sie sind keine `ComposeAttachment`s, sondern stecken im HTML-Body (`compose.getComposeDetails().body`, `data:`- oder `cid:`-URLs). | Testen. Für den MVP nur echte Anhänge unterstützen. |
| 3 | Funktioniert `composeAction.openPopup()` aus `menus.onClicked` in der Ziel-ESR? (Mit M1 in den Smoke-Test aufnehmen.) | Testen, sonst `windows.create({type:"popup"})`. |
| 4 | Verhalten bei **OpenPGP/S/MIME**-verschlüsselten Mails? | Testen und dokumentieren. |
| 5 | Wie viel CPU kostet der Auto-Scan bei großen Bildern (Header lesen braucht das ganze `ImageData`)? | Messen. Eventuell nur Bilder unter X MP automatisch scannen. |
| 6 | Erhalten verbreitete Webmailer (Gmail, Outlook.com, GMX, web.de) den heruntergeladenen Anhang byteexakt? | Mail an Testkonten senden, Anhang herunterladen, Hash vergleichen. Ergebnis in [01](01-konzept.md) eintragen. |
| 7 | Gibt es aktuelle, gepflegte TS-Typen für `messenger.*` passend zu 128 ESR oder neuer? | npm bzw. Thunderbird-GitHub prüfen, sonst eigene `messenger.d.ts`. |
| 8 | Welche ESR ist zum Release-Zeitpunkt aktuell, und lohnt sich `strict_min_version` höher als 128? | Thunderbird-Release-Kalender prüfen. |
| 9 | Add-on-ID festlegen (Domain-Form oder UUID). Nach der ersten Veröffentlichung unveränderlich. | Entscheidung des Entwicklers |
