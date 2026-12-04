# 04 – UX-Abläufe

Leitlinie: **so wenig Oberfläche wie möglich, die Einstiegspunkte sitzen dort, wo der
Benutzer schon ist.** Das sind der Anhang und die Kopfzeile der Mail.

## A. Nachricht verstecken (Verfassen-Fenster)

**Einstiege**
1. Rechtsklick auf einen Bildanhang, dann **„Nachricht darin verstecken…“**
2. Toolbar-Button **„Steganograph“** im Verfassen-Fenster: Das Popup listet alle
   Bildanhänge. Gibt es keinen, erscheint „Erst ein Bild anhängen“.

**Popup „Verstecken“**

```
┌ Nachricht verstecken ──────────────────────────┐
│ Träger:  urlaub.jpg  (4032×3024, 3,1 MB)        │
│                                                 │
│ Nachricht                                       │
│ ┌─────────────────────────────────────────────┐ │
│ │                                             │ │
│ └─────────────────────────────────────────────┘ │
│ 12 / 760 000 Byte                               │
│                                                 │
│ Passwort (empfohlen)    [••••••••]   [👁]       │
│ Passwort wiederholen    [••••••••]              │
│                                                 │
│ Modus  (•) Lossless PNG – Standard für E-Mail   │
│        ( ) Robust JPEG – übersteht Neukodierung │
│        ( ) Resize-robust – übersteht Verkleinern│
│                                                 │
│ [x] Bild auf max. 2048 px verkleinern           │
│     Ergebnis ca. 6,8 MB PNG                     │
│                                                 │
│              [Abbrechen]  [Verstecken]          │
└─────────────────────────────────────────────────┘
```

Regeln:
- Der **Kapazitätszähler** aktualisiert sich beim Tippen und bei Modus- oder
  Größenänderung. Der Knopf ist gesperrt, wenn die Nachricht nicht passt. Mit
  Passwort werden 44 Byte Overhead eingerechnet.
- **Passwort wiederholen:** Ein Tippfehler macht die Nachricht dauerhaft
  unlesbar, deshalb Pflicht bei gesetztem Passwort.
- **Ohne Passwort** ein deutlicher Hinweis: „Jeder mit Steganograph kann diese
  Nachricht lesen.“
- **Ergebnisgröße** schätzen und ab 10 MB gelb, ab 20 MB rot warnen
  (Mailserver-Limits).
- **Lossless** schreibt immer PNG. Ein JPEG-Träger wird also zu `name.png`. Darauf im
  Popup hinweisen, weil sich der Dateiname ändert.
- Nach Erfolg: Statuszeile „✓ Nachricht versteckt in urlaub.png“. Das Popup bleibt
  offen, bis der Benutzer es schließt. Den Anhang erst ersetzen, wenn das
  Einbetten durchgelaufen ist, und dann sofort.
- **Probe-Lesen nach dem Einbetten:** Das Ergebnis mit demselben Passwort
  dekodieren und vergleichen, bevor der Anhang ersetzt wird. Das kostet wenig und
  fängt Fehler beim Export ab.

**Optional (später):** Häkchen „Original zusätzlich behalten“ (`addAttachment`
statt `updateAttachment`). Standard ist aus, denn das Original neben der Kopie
macht einen Pixelvergleich trivial (siehe [05](05-sicherheit.md)).

## B. Nachricht auslesen (Nachrichtenanzeige)

**Erkennung:** Beim Öffnen einer Mail mit Bildanhängen prüft die Erweiterung still
den Header. Bei einem Treffer zeigt der Button in der Kopfzeile ein Badge:

| Badge | Bedeutung |
|---|---|
| 🔒 | verschlüsselte versteckte Nachricht gefunden |
| • | unverschlüsselte versteckte Nachricht gefunden |
| (kein) | nichts gefunden oder Auto-Scan aus |

**Popup „Auslesen“**

```
┌ Versteckte Nachricht ──────────────────────────┐
│ urlaub.png   Lossless · verschlüsselt · 212 B   │
│                                                 │
│ Passwort  [••••••••]         [Auslesen]         │
│                                                 │
│ ┌─────────────────────────────────────────────┐ │
│ │ Treffpunkt Freitag 18 Uhr, Hintereingang.   │ │
│ └─────────────────────────────────────────────┘ │
│                                  [Kopieren]     │
└─────────────────────────────────────────────────┘
```

- Bei mehreren Treffern eine Liste mit einem Eintrag pro Bild.
- Unverschlüsselte Nachrichten sofort anzeigen.
- Die Nachricht wird als **Text** angezeigt (`textContent`), niemals als HTML
  (siehe [05](05-sicherheit.md)).
- Zusätzlich gibt es den Kontextmenüpunkt am Anhang **„Versteckte Nachricht auslesen…“**.
  Er funktioniert auch bei abgeschaltetem Auto-Scan.

## C. Einstellungen (`options_ui`)

| Einstellung | Standard |
|---|---|
| Eingehende Mails automatisch prüfen | an |
| Max. Anhanggröße für den Auto-Scan | 30 MB |
| Standardmodus | Lossless |
| Träger standardmäßig verkleinern auf | 2048 px (aus/1024/2048/4096) |
| Warnen, wenn unverschlüsselt versteckt wird | an |

## Fehlertexte (nach `StegoError.code`)

Die Engine wirft `StegoError` mit stabilem `code`. Die Erweiterung zeigt pro Code
einen eigenen, übersetzten Text und wertet nie die englische `message` aus:

| `code` | Anzeige |
|---|---|
| `NO_MESSAGE` | „In diesem Bild wurde keine versteckte Nachricht gefunden.“ |
| `PASSWORD_REQUIRED` | „Die Nachricht ist verschlüsselt. Bitte Passwort eingeben.“ |
| `BAD_PASSWORD` | „Falsches Passwort, oder das Bild wurde verändert.“ |
| `TOO_LARGE` | „Die Nachricht ist zu lang für dieses Bild bzw. diesen Modus (max. N Byte).“ |
| `BAD_VERSION` | „Mit einer neueren Version erstellt. Bitte Erweiterung aktualisieren.“ |
| `CORRUPT` | „Die versteckten Daten sind beschädigt.“ |
| (kein `StegoError`) | „Unerwarteter Fehler“ plus Details in der Konsole |

## Barrierefreiheit und Sprache

- Deutsch und Englisch über `_locales`.
- Alle Eingaben mit `<label>`, Statusmeldungen in `role="status"`.
- Dunkles Theme über `prefers-color-scheme`. Thunderbird-Popups übernehmen das
  System-Theme. Farben aus `src/styles.css` des Hauptprojekts wiederverwenden.
