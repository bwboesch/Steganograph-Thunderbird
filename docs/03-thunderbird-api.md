# 03 – Thunderbird-MailExtension-API

Referenz: <https://webextension-api.thunderbird.net/> (Versionen wählbar:
„release“, „esr“, „beta“; je Version gibt es eine MV2- und eine MV3-Variante).
Allgemeine Einführung: <https://developer.thunderbird.net/add-ons/>.
Beispiele: <https://github.com/thunderbird/webext-examples>.

> ⚠️ Die Versionsangaben in den Tabellen stammen aus dem Gedächtnis. Was davon
> tatsächlich läuft, belegt der Abschnitt **„Verifiziert“** unten (`bun run smoke`).
> Neue APIs vor der Nutzung in der Referenz nachschlagen und in den Smoke-Test aufnehmen.

## Zielversion

- **Mindestversion: Thunderbird 128 ESR**, Manifest V3. Thunderbird unterstützt
  MV3 seit 128 stabil. Der Hintergrund ist dort eine **Event-Page**
  (`"background": {"scripts": [...]}`), *kein* Service Worker. DOM, Canvas und
  `OffscreenCanvas` sind also verfügbar.
- In `browser_specific_settings.gecko.strict_min_version` eintragen.
- Namespace: `messenger.*`. `browser.*` funktioniert auch, aber nur `messenger`
  enthält die Mail-APIs vollständig typisiert.

## Benötigte Berechtigungen

| Berechtigung | Wofür |
|---|---|
| `compose` | Anhänge im Verfassen-Fenster lesen und ersetzen (`compose.*`) |
| `messagesRead` | Anhänge angezeigter Nachrichten lesen (`messages.listAttachments`, `getAttachmentFile`) |
| `menus` | Kontextmenüs an Anhängen |
| `storage` | Einstellungen (Auto-Scan an/aus, Standardmodus, Skalierungsgrenze). **Nie Passwörter.** |

**Keine** Host-Berechtigungen, kein `<all_urls>`, kein Netzwerk. Das ist ein
Verkaufsargument und hilft im ATN-Review. Content-Security-Policy:
Standard-MV3-CSP (kein `eval`, kein Remote-Code). Die Engine braucht nichts davon.

## Verwendete APIs

### Verfassen (Verstecken)

| API | Zweck |
|---|---|
| `menus.create({ contexts: ["compose_attachments"], … })` | Eintrag „Nachricht verstecken…“ am Anhang |
| `menus.onClicked(info, tab)` | `info.attachments` enthält die angeklickten `ComposeAttachment`s, `tab.id` ist das Verfassen-Fenster |
| `menus.onShown` + `menus.update` + `menus.refresh` | Eintrag nur bei genau **einem Bild**anhang aktivieren (Prüfung über den Dateinamen bzw. Typ aus `getAttachmentFile`) |
| `compose.listAttachments(tabId)` | Alternative zum Kontextmenü: Bildanhänge im Popup auflisten |
| `compose.getAttachmentFile(attachmentId)` | Anhang als `File` holen. Ältere APIs boten `attachment.getFile()`; das ist veraltet. |
| `compose.updateAttachment(tabId, attachmentId, { file, name })` | Anhang durch das präparierte Bild ersetzen |
| `compose.addAttachment(tabId, { file, name })` | optional: präpariertes Bild *zusätzlich* anhängen |
| `compose_action` (Manifest) + `composeAction.openPopup()` | Popup im Verfassen-Fenster. `openPopup` braucht eine Benutzergeste; ein Menüklick zählt. |
| `compose.onBeforeSend` | optional: Warnung „Bild enthält eine **unverschlüsselte** versteckte Nachricht – trotzdem senden?“ |

Den `File` für `updateAttachment` baut man so:
`new File([blob], name, { type: "image/png" })`.

### Anzeige (Auslesen)

| API | Zweck |
|---|---|
| `message_display_action` (Manifest) | Toolbar-Button in der Nachrichtenkopfzeile, mit Popup |
| `messageDisplayAction.setBadgeText({ tabId, text })`, `setTitle`, `setBadgeBackgroundColor` | Treffer pro Tab anzeigen |
| `messageDisplay.onMessagesDisplayed` (neu) / `onMessageDisplayed` (alt) | Auto-Scan beim Öffnen einer Mail |
| `messageDisplay.getDisplayedMessages(tabId)` | aus dem Popup heraus die aktuelle Mail ermitteln |
| `messages.listAttachments(messageId)` | Liste der `MessageAttachment` mit `contentType`, `name`, `size`, `partName` |
| `messages.getAttachmentFile(messageId, partName)` | Anhang als `File` |
| `menus.create({ contexts: ["message_attachments"], … })` | Rechtsklick auf einen Anhang, dann „Versteckte Nachricht auslesen…“ |
| `messages.getFull(messageId)` | Fallback für **Inline-Bilder** (`Content-Disposition: inline` mit `Content-ID`), falls `listAttachments` sie nicht liefert. MIME-Baum durchlaufen, dann `getAttachmentFile` mit dem `partName`. **Offene Frage, testen.** |

### Sonstiges

| API | Zweck |
|---|---|
| `i18n.getMessage` + `_locales/de`, `_locales/en` | Zweisprachige Oberfläche |
| `storage.local` | Einstellungen |
| `runtime.onInstalled` | Menüeinträge anlegen (MV3: Menüs bleiben über Neustarts der Event-Page bestehen, nur bei `onInstalled` erzeugen) |
| `windows.create({ type: "popup", url })` | Fallback-Dialog, wenn `openPopup` nicht greift |

## Manifest-Entwurf

Siehe [`../public/manifest.json`](../public/manifest.json). Kernpunkte:

```jsonc
{
  "manifest_version": 3,
  "browser_specific_settings": {
    "gecko": { "id": "steganograph@<eigene-domain>", "strict_min_version": "128.0" }
  },
  "background": { "scripts": ["background.js"], "type": "module" },
  "permissions": ["compose", "messagesRead", "menus", "storage"],
  "compose_action":         { "default_popup": "compose/popup.html", … },
  "message_display_action": { "default_popup": "display/popup.html", … }
}
```

Die `id` muss stabil bleiben. Nach der ersten ATN-Veröffentlichung ist sie
nicht mehr änderbar, also z. B. `steganograph@boesch.dev` oder eine
UUID-Form `{…}` festlegen.

## Verifiziert (Smoke-Test, Thunderbird 161, MV3)

`bun run smoke` startet einen echten Thunderbird headless mit Wegwerf-Profil und
ruft diese APIs mit echten Daten auf:

| API | Beobachtung |
|---|---|
| `compose.beginNew({attachments:[{file,name}]})` | Anhang erscheint asynchron, kurz pollen |
| `compose.listAttachments` | `[{id, name, size}]`, kein MIME-Typ |
| `compose.getAttachmentFile` | `File` **mit** `type` (z. B. `image/png`) |
| `tabs.query` im Verfassen-Fenster | `type: "messageCompose"` |
| `messages.listAttachments` | zusätzlich `contentDisposition`, `headers`, `type: "normal"`; `partName` z. B. `"1.2"` |
| `messages.getAttachmentFile(id, partName)` | `File`, byteexakt (LSB-Nachricht bleibt lesbar) |
| `messageDisplay.getDisplayedMessages` | gibt in MV3 eine **MessageList** `{messages: [...]}` zurück, kein Array |
| `messageDisplay.open({messageId, location:"tab"})` | funktioniert headless |
| Nur im Test: `accounts.list`, `folders.create`, `messages.import` | brauchen `accountsRead`, `accountsFolders`, `messagesImport`; nur im Smoke-Manifest |

## Fallstricke (bekannt bzw. zu erwarten)

- **Event-Page-Lebenszyklus (MV3):** Der Hintergrund kann jederzeit entladen
  werden. Keinen Zustand in globalen Variablen halten, den ein Popup später
  braucht. Stattdessen `storage.session` (falls verfügbar, prüfen) oder
  Query-Parameter an die Popup-URL hängen.
- **Popup schließt beim Fokusverlust:** Ein Dateidialog oder Kopieren kann das
  Popup schließen. Das Ergebnis wird deshalb sofort per `updateAttachment`
  geschrieben, nicht erst „bei Bestätigung später“.
- **Anhang-Typ:** `ComposeAttachment` hat keinen MIME-Typ. Erst
  `getAttachmentFile()` liefert `file.type`. Zur Not am Namen erkennen.
- **Große Anhänge:** `getAttachmentFile` lädt die Datei komplett in den Speicher.
  Beim Auto-Scan deshalb eine Größengrenze setzen.
- **Signierte/verschlüsselte Mails (S/MIME, OpenPGP):** `listAttachments` kann
  bei verschlüsselten Mails leer sein oder nur entschlüsselte Teile liefern.
  Testen und bei Bedarf dokumentieren.
- **Doppelte Badges:** In der 3-Pane-Ansicht und in Nachrichten-Tabs muss pro `tabId`
  gesetzt bzw. zurückgesetzt werden, sonst bleibt das Badge der vorherigen Mail stehen.
