# Steganograph für Thunderbird

Eine **Thunderbird-MailExtension**, die Textnachrichten unsichtbar in Bildanhängen
versteckt (optional AES-GCM-verschlüsselt) und sie beim Empfänger direkt im
Mailprogramm wieder sichtbar macht. Alles läuft lokal; nichts verlässt den Rechner.

Sie verwendet die **Engine** der PWA [Steganograph](https://github.com/bwboesch/Steganograph)
(`src/engine/`) unverändert. Bilder sind deshalb **in beide Richtungen kompatibel**:
Ein in Thunderbird erzeugtes Bild lässt sich in der Web-App auslesen und umgekehrt.

> **Status:** Konzept/Doku. Es gibt noch keinen Code. Dieser Ordner enthält alles,
> was man zum Bauen der Erweiterung wissen muss.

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
| [manifest.example.json](manifest.example.json) | Manifest-Entwurf (MV3) als Startpunkt |
| [CLAUDE.md](CLAUDE.md) | Arbeitsregeln für Coding-Sessions in diesem Repo |

## Lizenz

MIT, wie das Hauptprojekt.
