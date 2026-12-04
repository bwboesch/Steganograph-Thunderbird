# 02 – Architektur

## Überblick

```
┌─────────────────────────── Thunderbird ───────────────────────────┐
│                                                                   │
│  Verfassen-Fenster                 Nachrichtenanzeige             │
│  ├─ Kontextmenü am Anhang          ├─ message_display_action      │
│  │   „Nachricht verstecken…“       │   (Badge: 🔒 / •)            │
│  └─ compose_action (Popup)         └─ Popup „Auslesen“            │
│            │                                  │                   │
│            ▼                                  ▼                   │
│   ┌──────────────── background (Event-Page) ────────────────┐     │
│   │  menus-/Display-Events → Anhang als File holen          │     │
│   │  imaging.ts : File ⇄ ImageData (OffscreenCanvas)        │     │
│   │  probeAny() der Engine: Modus? verschlüsselt? Länge?    │     │
│   └───────────────────────┬─────────────────────────────────┘     │
│                           ▼                                       │
│        @engine  =  Steganograph/src/engine/* (unverändert)        │
│        codec.ts · robust.ts · resilient.ts · crypto.ts · …        │
└───────────────────────────────────────────────────────────────────┘
```

## Ordnerstruktur

Stand M0. Mit ➕ markierte Einträge kommen in späteren Meilensteinen dazu.

```
Steganograph-Thunderbird/
├─ package.json               # Bun + Vite + TypeScript
├─ vite.config.ts             # Root = src/, Alias @engine, kein Minify, crossorigin entfernt
├─ tsconfig.json              # paths: @engine → vendor/Steganograph/src/engine
├─ vendor/Steganograph/       # git submodule, auf einen Commit gepinnt
├─ public/                    # wird unverändert nach dist/ kopiert
│  ├─ manifest.json
│  ├─ _locales/{de,en}/messages.json
│  └─ icons/icon-{16,32,64,128}.png
├─ src/
│  ├─ background.ts           # Event-Page (M0: nur onInstalled-Log)
│  ├─ types/messenger.d.ts    # schmale, handgeschriebene Typen der Mail-APIs
│  ├─ shared/
│  │  ├─ imaging.ts           # File/Blob ⇄ ImageData (OffscreenCanvas), Skalierung, Dateinamen
│  │  ├─ selftest.ts          # M0: Roundtrip Engine + Imaging (Lossless/PNG, Robust/JPEG)
│  │  ├─ report.ts            # DOM-Helfer (nur textContent), Ergebnisanzeige
│  │  ├─ popup.css            # Farben als Tokens, hell/dunkel
│  │  └─ ➕ modes.ts, i18n.ts
│  ├─ compose/popup.{html,ts} # M0: Bildanhänge + Selbsttest; ➕ M1: Verstecken
│  ├─ display/popup.{html,ts} # M0: Bildanhänge + probeAny; ➕ M2: Auslesen
│  ├─ ➕ options/
│  ├─ dev/selftest.{html,ts}  # nur Dev-Server, nicht im Build
│  └─ smoke/                  # nur Smoke-Build: Test-Hintergrund + zusätzliche API-Typen
├─ scripts/package.ts         # dist/ → .xpi (prüft Version package.json = manifest.json)
├─ scripts/tb-smoketest.ts    # bun run smoke: headless Thunderbird mit Wegwerf-Profil
├─ test/imaging.test.ts       # bun test: reine Funktionen + Engine-Alias
└─ docs/
```

## Engine-Einbindung

Die Engine (`src/engine/*.ts`, ca. 1000 Zeilen) ist DOM-frei und hat **keine
Laufzeitabhängigkeiten**. Sie nutzt nur `crypto.subtle`, `TextEncoder` und die
Form von `ImageData`. Alle drei stehen in Thunderbird-Erweiterungsseiten zur
Verfügung (sicherer Kontext).

**Empfehlung: Git-Submodule plus Vite-Alias.**

```bash
git submodule add https://github.com/bwboesch/Steganograph vendor/Steganograph
```

```ts
// vite.config.ts (Ausschnitt)
resolve: { alias: { "@engine": resolve(__dirname, "vendor/Steganograph/src/engine") } }
```

Begründung:
- **Reproduzierbar:** ATN verlangt bei gebündeltem Code den Quellcode plus
  Build-Anleitung (siehe [06](06-build-test-release.md)). Ein gepinnter Submodule-
  Commit macht eindeutig, welche Engine-Version drinsteckt.
- **Formatkompatibilität:** Beide Projekte lesen und schreiben dieselben
  Magic-Header. Ein Kopieren der Dateien würde früher oder später auseinanderlaufen.
- Zum lokalen Entwickeln kann der Alias auch auf `../Steganograph/src/engine`
  zeigen, um Engine-Änderungen sofort zu testen.

Alternative, falls Submodules stören: die Engine als Bun-Workspace-Paket
(`"steganograph-engine": "file:../Steganograph"`). Dann braucht das Hauptprojekt
aber ein `exports`-Feld.

### Engine-API, die genutzt wird

Einstiegspunkt ist **`@engine/index`** (`src/engine/index.ts` im Hauptrepo).

| Modus | Kodieren | Dekodieren | Probe (ohne Passwort) | Kapazität | Magic |
|---|---|---|---|---|---|
| Lossless | `encode(img, msg, pw?)` | `decode(img, pw?)` | `probe(img)` | `messageCapacityBytes(img)` | `STG1` (v2) |
| Robust | `encodeRobust(...)` | `decodeRobust(...)` | `probeRobust(img)` | `robustMessageCapacityBytes(img)` | `STGR` (v1) |
| Resize-robust | `encodeResilient(...)` | `decodeResilient(...)` | `probeResilient(img)` | `resilientMessageCapacityBytes()` | `STGZ` (v1) |
| *beliebig* | – | `decodeAny(img, pw?)` → `{message, mode}` | `probeAny(img)` → `ModeProbe \| null` | – | – |

`encode*`/`decode*` sind `async` (WebCrypto). Fehler werfen sie als
**`StegoError`** mit stabilem `code`:

| `code` | Bedeutung |
|---|---|
| `NO_MESSAGE` | kein Header dieses Modus (bzw. bei `decodeAny`: keines Modus) |
| `BAD_VERSION` | Magic passt, aber unbekannte Formatversion (neuere App) |
| `PASSWORD_REQUIRED` | verschlüsselt, kein Passwort übergeben |
| `BAD_PASSWORD` | AES-GCM-Prüfung fehlgeschlagen: falsches Passwort oder Bild verändert |
| `CORRUPT` | Header widersprüchlich (Länge passt nicht ins Bild, Chiffretext zu kurz) |
| `TOO_LARGE` | beim Kodieren: Nachricht passt nicht in Bild bzw. Modus |

Prüfen mit `isStegoError(e, "BAD_PASSWORD")`. Englische `message`-Texte sind
nur für Logs gedacht, nicht zum Auswerten.

### Modus-Erkennung ohne Passwort

Der Header (Magic, Version, Flags, Länge) ist in allen drei Modi **ohne Passwort**
lesbar: im Lossless-Modus über die öffentliche Permutation, in den JPEG-Modi
mit Wiederholungscode und ohne Schlüssel. `probe*()` liest **nur** diesen Header,
wirft nie und gibt zurück:

```ts
type ProbeResult =
  | { found: false }
  | { found: true; supported: false; version: number }           // neuere Formatversion
  | { found: true; supported: true; version: number; encrypted: boolean; length: number };
```

`probeAny(img)` probiert Lossless, dann Robust, dann Resize-robust (Lossless ist
am billigsten, nur 80 Header-Bits) und liefert den ersten Treffer plus `mode`
oder `null`. Ein Header, dessen Längenangabe nicht ins Bild passt, zählt als
„nichts gefunden“ (Fehlalarm-Schutz). Darauf baut die Badge-Anzeige auf:
`probeAny` im Hintergrund, `decodeAny` mit Passwort im Popup.

## Bildverarbeitung (`imaging.ts`)

```ts
export async function fileToImageData(file: Blob): Promise<ImageData> {
  const bmp = await createImageBitmap(file);
  const c = new OffscreenCanvas(bmp.width, bmp.height);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  return ctx.getImageData(0, 0, c.width, c.height);
}

export async function imageDataToBlob(img: ImageData, type: "image/png" | "image/jpeg"): Promise<Blob> {
  const c = new OffscreenCanvas(img.width, img.height);
  c.getContext("2d")!.putImageData(img, 0, 0);
  return c.convertToBlob(type === "image/jpeg" ? { type, quality: 0.92 } : { type });
}
```

Hinweise:
- Die Qualität **0.92** für JPEG und das „alles opak machen“ der LSB-Engine sind aus
  der PWA übernommen (`src/ui.ts`). Nicht ändern, ohne die Robustheitsmessungen
  in `tools/*/FINDINGS.md` zu wiederholen.
- **Herunterskalieren** des Trägers (optional, vor dem Einbetten): `drawImage` mit
  Zielgröße auf `OffscreenCanvas`. Danach wird eingebettet, nicht umgekehrt.
- **EXIF-Orientierung:** `createImageBitmap` wendet sie in Gecko standardmäßig an
  (`imageOrientation: "from-image"`). Das Ergebnis ist ohne EXIF gedreht, was
  gewollt ist und Metadaten entfernt.
- **Große Bilder:** Die Engine arbeitet synchron auf den Pixeln. Ab ca. 20 MP kann
  das Popup kurz einfrieren. Später lässt sich die Arbeit in einen Worker
  verlagern (siehe Roadmap).

## Wo läuft was?

| Aufgabe | Ort | Grund |
|---|---|---|
| Menüs registrieren, Events | `background.ts` | nur dort dauerhaft registriert |
| Kodieren (Verstecken) | **Popup** des Verfassen-Fensters | Benutzereingaben (Text/Passwort) bleiben im Popup und laufen nicht über `runtime.sendMessage` |
| Auto-Scan beim Anzeigen (Badge) | `background.ts` | ohne Benutzerinteraktion; liest nur den Header |
| Dekodieren mit Passwort | **Popup** der Nachrichtenanzeige | das Passwort verlässt das Popup nicht |

Das Passwort existiert also nur im Speicher des jeweiligen Popups und
verschwindet mit dem Schließen.

## Datenfluss beim Verstecken

1. Der Benutzer klickt rechts auf einen Bildanhang im Verfassen-Fenster und wählt
   „Nachricht verstecken…“.
2. `background.ts` merkt sich `{tabId, attachmentId}` und öffnet das Compose-Popup
   (`messenger.composeAction.openPopup()`) oder ein kleines Fenster
   (`messenger.windows.create({type:"popup"})`) mit Query-Parametern.
3. Das Popup holt die Datei mit `messenger.compose.getAttachmentFile(attachmentId)`,
   wandelt sie in `ImageData` um, zeigt die Kapazität und nimmt Text, Passwort und
   Modus entgegen.
4. Es ruft `encode*()` auf und wandelt das Ergebnis in einen Blob um.
5. `messenger.compose.updateAttachment(tabId, attachmentId, { file, name })` ersetzt den
   Anhang. Der Name bekommt bei Bedarf die Endung `.png`/`.jpg`, der Basisname
   bleibt, damit nichts auffällt.

## Datenfluss beim Auslesen

1. `messageDisplay.onMessagesDisplayed` (bzw. `onMessageDisplayed` in älteren
   Versionen) feuert, und `messages.listAttachments(id)` wird gefiltert auf
   `image/png` und `image/jpeg`.
2. Für jeden Bildanhang unter einer Größengrenze (Standard 30 MB):
   `messages.getAttachmentFile(id, partName)`, dann `fileToImageData` und `probeAny`.
3. Bei einem Treffer setzt die Erweiterung Badge und Titel der
   `message_display_action` für diesen Tab (🔒 bei verschlüsselt, • bei Klartext).
4. Klick auf den Button öffnet das Popup mit der Liste der Treffer.
   Passwort eingeben und `decodeAny()` aufrufen. Der Text erscheint im Popup und kann
   kopiert werden.

Der Auto-Scan lässt sich in den Einstellungen abschalten. Dann scannt erst der
Klick auf den Button.
