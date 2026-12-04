# 05 – Sicherheit

## Was geschützt wird

| Ziel | Mechanismus (aus der Engine) |
|---|---|
| **Vertraulichkeit** des Textes | AES-GCM-256, Schlüssel per PBKDF2-SHA-256 mit 250 000 Iterationen, zufälliges Salt (16 B) und IV (12 B) pro Nachricht |
| **Integrität** | GCM-Tag: ein falsches Passwort oder manipulierte Pixel führen zu einem Fehler statt zu Datenmüll |
| **Ort** der Nutzdaten (Lossless) | passwortabhängige Feistel-Permutation der Bit-Slots (`scatter.ts`) |
| **Unauffälligkeit** | Änderungen im LSB- bzw. QIM-Bereich sind visuell nicht erkennbar |

## Was **nicht** geschützt wird – ehrlich dokumentieren

- **Existenz ist erkennbar, wenn das Werkzeug bekannt ist.** Der Header ist
  absichtlich ohne Passwort lesbar (Magic `STG1`, `STGR`, `STGZ`). Wer Steganograph
  kennt, sieht, *dass* etwas versteckt ist, aber nicht *was*. Darauf baut auch die
  Badge-Erkennung auf. Ein späterer „Stealth“-Header ohne festen Magic wäre eine
  Engine-Änderung mit neuer Formatversion (siehe Roadmap).
- **Steganalyse:** Statistische Verfahren (Chi-Quadrat, RS-Analyse) können
  LSB-Einbettung bei hoher Auslastung erkennen. Gegenmittel: großer Träger, kurze
  Nachricht. Das Popup kann ab ca. 10 % Auslastung einen Hinweis zeigen.
- **Original plus Kopie:** Liegt das unveränderte Original irgendwo, wo der Gegner
  es sieht (Social Media, frühere Mail), verrät ein Pixelvergleich alles. Daher
  „Original zusätzlich anhängen“ standardmäßig aus, und im Hilfetext empfehlen,
  frische Fotos zu verwenden.
- **Auffälliges Format:** Ein 12-MP-Foto als PNG ist ungewöhnlich. Der Robust-Modus
  (JPEG) fällt weniger auf, hat aber weniger Kapazität.
- **Metadaten der Mail** (Absender, Empfänger, Betreff, Zeit) sind nicht geschützt.
  Das ist Sache von Transportverschlüsselung bzw. OpenPGP.
- **Passwortaustausch** liegt außerhalb der Erweiterung. Das Passwort **niemals** in
  derselben Mail schicken. Ein Hinweis dazu kommt in die Hilfe, nicht in die Oberfläche.

## Regeln für die Implementierung

1. **Keine Passwörter speichern**: nicht in `storage.local`, `storage.session`,
   Einstellungen oder Logs. Sie leben nur im Popup-Speicher.
2. **Passwörter nicht per `runtime.sendMessage` verschicken.** Das Ver- und
   Entschlüsseln passiert im Popup selbst (siehe [02](02-architektur.md)).
3. **Klartext nur als Text rendern** (`textContent`, nie `innerHTML`). Der versteckte
   Inhalt kommt von Fremden und ist nicht vertrauenswürdig: kein HTML, keine Links
   automatisch klickbar machen.
4. **Kein Netzwerk.** Keine `host_permissions`, kein `fetch`, keine Telemetrie,
   keine Remote-Schriften oder -Skripte. Im ATN-Listing ausdrücklich erwähnen.
5. **Keine Abhängigkeiten zur Laufzeit** außer der eigenen Engine. Das hält die
   Review-Fläche klein.
6. **Auto-Scan liest nur Header.** Er fragt nie nach einem Passwort und gibt
   keinen Inhalt preis. Eine Größengrenze schützt vor Speicher- und CPU-Last
   durch präparierte Riesenbilder (Dekompressionsbomben: Bildmaße vor
   `getImageData` prüfen, z. B. max. 50 MP).
7. **Längenfeld nicht vertrauen:** Alle drei Header-Leser der Engine prüfen die
   Länge aus dem Header gegen die Bildkapazität, bevor Speicher angefordert wird.
   `probe*()` meldet einen unmöglichen Wert als `found: false`, `decode*()` wirft
   `CORRUPT`. Ein präparierter Header löst also weder Fehlalarm noch große
   Allokation aus.
8. **Speicher aufräumen:** `ImageBitmap.close()`, Referenzen auf Klartext nach dem
   Schließen des Popups verwerfen. Das ist Best-Effort, weil JS keine sichere
   Speicherlöschung kennt.

## Kryptoparameter

Sie bleiben aus Kompatibilitätsgründen identisch zur PWA. Eine Änderung (z. B.
Argon2 statt PBKDF2, mehr Iterationen) ist eine **Engine-Änderung mit neuer
Formatversion** im Hauptrepo und betrifft beide Projekte.
