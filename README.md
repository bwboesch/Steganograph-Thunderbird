# Steganograph für Thunderbird

Eine **Thunderbird-MailExtension**, die Textnachrichten unsichtbar in Bildanhängen
versteckt (optional AES-GCM-verschlüsselt) und sie beim Empfänger direkt im
Mailprogramm wieder sichtbar macht. Alles läuft lokal; nichts verlässt den Rechner.

Sie verwendet die **Engine** der PWA [Steganograph](https://github.com/bwboesch/Steganograph)
(`src/engine/`) unverändert. Bilder sind deshalb **in beide Richtungen kompatibel**:
Ein in Thunderbird erzeugtes Bild lässt sich in der Web-App auslesen und umgekehrt.

> **Status:** M0 (Gerüst) steht: Build, Manifest, zwei Popups mit Selbsttest.
> Verstecken und Auslesen mit eigener Nachricht folgen in M1/M2
> (siehe [Roadmap](docs/07-roadmap.md)).

## Schnellstart

```bash
git clone --recurse-submodules git@github.com:bwboesch/Steganograph-Thunderbird.git
bun install
bun run test       # Hilfsfunktionen + Engine-Alias (headless)
bun run build      # → dist/
bun run package    # → steganograph-thunderbird-<version>.xpi
bun run dev        # http://localhost:5180/dev/selftest.html – Selbsttest im Browser
bun run smoke      # echter Thunderbird, headless, Wegwerf-Profil: alle Mail-APIs
```

In Thunderbird: ☰ → Add-ons und Themes → Zahnrad → *Add-ons debuggen* →
*Temporäres Add-on laden…* → `dist/manifest.json`. Danach im Verfassen-Fenster
ein Bild anhängen und über den Steganograph-Button den **Selbsttest** starten.
Bei einer empfangenen Mail mit Bildanhang zeigt der Button in der Kopfzeile, ob
ein Bild eine versteckte Nachricht trägt.

## Kurz: was sie können soll

- **Beim Schreiben:** Rechtsklick auf einen Bildanhang, dann *„Nachricht darin
  verstecken…“*. Es öffnet sich ein Popup für Text, Passwort und Modus. Der
  Anhang wird durch das präparierte Bild ersetzt.
- **Beim Lesen:** Die Erweiterung erkennt ohne Passwort, ob ein Bildanhang eine
  versteckte Nachricht trägt (Badge am Toolbar-Button). Ein Klick plus Passwort
  zeigt den Text.
- **Drei Modi** wie in der PWA: *Lossless (PNG)*, *Robust (JPEG)* und
  *Resize-robust (JPEG)*. Für E-Mail ist **Lossless der Standard**, weil
  Anhänge byteexakt ankommen (siehe [Konzept](docs/01-konzept.md)).

## Dokumente

| Datei | Inhalt |
|---|---|
| [docs/01-konzept.md](docs/01-konzept.md) | Ziel, Anwendungsfälle, warum E-Mail gut passt, Moduswahl |
| [docs/02-architektur.md](docs/02-architektur.md) | Aufbau der Erweiterung, Engine-Einbindung, Datenfluss |
| [docs/03-thunderbird-api.md](docs/03-thunderbird-api.md) | benötigte MailExtension-APIs, Berechtigungen, Manifest-Entwurf |
| [docs/04-ux-ablaeufe.md](docs/04-ux-ablaeufe.md) | Abläufe zum Verstecken und Auslesen, Popups, Fehlertexte |
| [docs/05-sicherheit.md](docs/05-sicherheit.md) | Bedrohungsmodell, Passwort-Umgang, was die Erweiterung *nicht* schützt |
| [docs/06-build-test-release.md](docs/06-build-test-release.md) | Toolchain, Laden in Thunderbird, Tests, Veröffentlichung auf ATN |
| [docs/07-roadmap.md](docs/07-roadmap.md) | Meilensteine, offene Fragen, nötige Änderungen an der Engine |
| [public/manifest.json](public/manifest.json) | Manifest (MV3) |
| [CLAUDE.md](CLAUDE.md) | Arbeitsregeln für Coding-Sessions in diesem Repo |

## Lizenz

MIT, wie das Hauptprojekt.
