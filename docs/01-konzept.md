# 01 – Konzept

## Ziel

Die Funktion der PWA „Nachricht in einem Bild verstecken bzw. auslesen“ dorthin
bringen, wo die Bilder ohnehin verschickt werden: ins Mailprogramm. Bisher sieht
der Ablauf so aus: App öffnen, Bild laden, Text eintippen, PNG herunterladen,
die Mail öffnen und das PNG anhängen. In Thunderbird ist es **ein Rechtsklick auf
den Anhang**. Auf der Empfängerseite fallen „Anhang speichern, App öffnen, Datei
laden“ weg.

## Warum E-Mail gut passt

| Eigenschaft | Folge |
|---|---|
| Anhänge werden per MIME/Base64 **byteexakt** übertragen | Der **Lossless-Modus (LSB/PNG)** übersteht den Weg und hat die mit Abstand größte Kapazität. Bei Messengern ist das gerade das Problem. |
| Thunderbird verändert Anhänge beim Senden nicht (kein Verkleinern, kein Neukodieren) | Es gibt keinen versteckten Verlustkanal auf der Senderseite. |
| Die Engine ist DOM-frei und braucht nur `ImageData` | Sie läuft unverändert im Hintergrundskript bzw. Popup einer MailExtension (Gecko, `OffscreenCanvas` oder Canvas). |
| Das Bildformat ist das der PWA | Empfänger **ohne** Thunderbird nutzen einfach die Web-App oder `Steganograph.html`. |

### Wo Bilder auf dem Mailweg doch verändert werden

Diese Liste dient der Wahl des Modus und gehört in die Hilfetexte:

- **Apple Mail/iOS Mail:** fragt beim Senden „Klein / Mittel / Groß / Originalgröße“.
  Alles außer *Originalgröße* skaliert und kodiert neu.
- **Outlook (Desktop):** hat die Option „Große Bilder beim Senden verkleinern“.
- **Webmailer:** zeigen Vorschauen umgerechnet an. Der *heruntergeladene Anhang* ist
  in der Regel das Original. Vor einem Versprechen testen.
- **Weiterleiten über Messenger** (WhatsApp, Instagram): skaliert immer.

Daraus folgt die Moduswahl:

| Szenario | Modus |
|---|---|
| Mail an Mail, Bild bleibt Anhang (Normalfall) | **Lossless (PNG)**, Standard |
| Empfänger leitet eventuell weiter oder der Client kodiert JPEG neu | **Robust (JPEG)** |
| Bild könnte verkleinert werden (iPhone „Mittel“, Messenger) | **Resize-robust (JPEG)**: nur ca. 79 Byte Klartext bzw. ca. 35 Byte verschlüsselt |

## Anwendungsfälle

1. **Vertrauliche Kurznachricht in einer harmlosen Mail.** Eine Urlaubsmail mit Foto
   trägt den eigentlichen Inhalt verschlüsselt im Bild.
2. **Zweitkanal für Zugangsdaten.** Die Mail selbst nennt den Zweck. Das Passwort zum
   Bild wurde vorher anders ausgetauscht (Telefon, Signal).
3. **Empfangen und Prüfen.** Eingehende Mails mit Bildanhängen zeigen dezent an, dass
   etwas versteckt ist. Der Inhalt erscheint erst nach Passworteingabe.
4. **Wasserzeichen/Herkunftsnachweis (später):** ein kurzer Kennungstext im
   Resize-robust-Modus.

## Was die Erweiterung ausdrücklich nicht ist

- **Kein Ersatz für S/MIME oder OpenPGP.** Thunderbird hat OpenPGP eingebaut. Wer
  *Vertraulichkeit* braucht, aber keine *Unauffälligkeit*, nimmt das.
  Steganographie lohnt sich, wenn schon die Tatsache einer verschlüsselten
  Kommunikation auffallen würde.
- **Keine Schlüsselverwaltung.** Passwörter werden nicht gespeichert und nicht
  ausgetauscht (siehe [05-sicherheit](05-sicherheit.md)).
- **Keine Mail-Text-Steganographie.** Es werden nur Bilder verwendet.

## Kapazität (aus der Engine)

| Modus | Kapazität | Verschlüsselungs-Overhead |
|---|---|---|
| Lossless | `B × H × 3 / 8 − 10` Byte (z. B. 1920×1080 ≈ 760 KB) | +44 Byte (16 Salt, 12 IV, 16 GCM-Tag) |
| Robust | 1 Bit pro 8×8-Block mit Wiederholungscode, abhängig von der Bildgröße | +44 Byte |
| Resize-robust | **fest** ca. 79 Byte Klartext, unabhängig von der Bildgröße | ca. 35 Byte nutzbar |

Die genauen Werte liefern `messageCapacityBytes()`, `robustMessageCapacityBytes()`
und `resilientMessageCapacityBytes()`. Das Popup zeigt die Kapazität live an.

### Praktischer Haken bei Lossless

Ein Handyfoto (12 MP) als PNG wird schnell **15 bis 25 MB** groß. Viele Mailserver
lehnen Mails ab 20 bis 25 MB ab. Deshalb bietet das Popup an, den Träger vor dem
Einbetten herunterzuskalieren (Standard: längste Kante 2048 px), und warnt ab
ca. 10 MB Ergebnisgröße. Für kurze Texte reicht schon ein 800-px-Bild bei weitem.
