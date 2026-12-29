# Location labels

Open **Locations**, choose an existing location, then tap **Label this location**. The label shows its location name, QR and readable code. Use **Print** to open system printing or **Save or share PDF** to choose a destination in the system share sheet. Attach the printed label to the box, drawer, or other storage location. Open **Scan** to find that location again with the QR or the readable code. **Browse locations** is available from the same screen.

Labels work with the device’s Personal inventory, including a backup restored with the same location ID. Rename or move the location and the codes stay the same. The printed name is a snapshot. **Add Item Here** opens the item form from the resolved location.

- The QR payload is `whereisit://location/v1/<uuid>`. The app also accepts raw UUIDs and `whereisit` and `wherezit` v1 URLs with legacy query parameters. Lookup uses only the UUID.
- The readable code is the first 12 hex characters of the UUID in uppercase groups of four. Manual input also accepts lowercase, ungrouped codes and pasted full labels.
- A short code must match one active Personal location. A retained Personal deletion reserves its prefix. For a collision, scan the full QR or browse locations. A missing, deleted, or Household UUID gives the same lookup message.
- Print/PDF contains the current location name, QR, and readable code. The app renders the QR locally as vector art with a four-module quiet zone. The device handles the printer or share destination.
- Older restored records with non-UUID IDs remain browseable from Locations. Labels require UUID-based records.

## Android smoke test on a physical phone

Use a disposable Personal inventory. Open the beta in airplane mode. Re-enable local Wi-Fi only if needed for a network printer.

1. Open Scan. Confirm it opens without a permission prompt and lets you enter a code or browse.
2. Create a room, a nested location named `Ukras <zima> & Grüße`, and an item inside. Open its details and choose **Label this location**. Check the name, code, and QR. Tap Print and cancel the preview. Open Save or share PDF, choose a local destination, open the saved PDF, and check that the name renders literally and the QR has a white border. If sharing is unavailable, verify the message and try Save as PDF from Print. Print one copy at actual size.
3. Tap **Scan QR code** and deny permission. Open the location with the readable code. For a permanent denial, try Open Settings, grant camera access, return and scan. Scan the printed label or show the PDF on another screen. Keep the label in the frame to check that only one detail screen opens. Press Back and scan another label. Switch tabs or background the app mid-scan and confirm that the old camera doesn’t navigate.
4. Rename or move the location. Use the old label and check the new name and current contents. Use **Add Item Here** and check that this location is preselected. Test an unrelated QR, a future label version, and an unavailable camera or camera mount failure.
5. Export a Personal backup, restore it to a disposable inventory, and open the same location with the existing label and short code. Delete the test location and check the no-match message.
6. Repeat the preview and manual entry with dark mode, the largest system text size, and TalkBack.

The automated checks cover the QR format, SVG, SQLite lookup and backup/restore, and stale scan attempts. Native permission dialogs, physical scanning, TalkBack, and native PDF/printing require the device test.

## EN, BS, and DE copy for integration

The app name and sample code `AB12-CD34-EF56` are shared. Use the i18n branch’s existing keys where a string is already defined.

| EN | BS | DE |
| --- | --- | --- |
| Scan | Skeniranje | Scannen |
| Scan or enter a label | Skeniraj ili unesi oznaku | Etikett scannen oder eingeben |
| Scan QR code | Skeniraj QR kod | QR-Code scannen |
| Opening camera… | Otvaranje kamere… | Kamera wird geöffnet… |
| Close camera | Zatvori kameru | Kamera schließen |
| Hold the QR code inside the frame. If it won’t scan, enter the code below. | Drži QR kod unutar okvira. Ako skeniranje ne uspije, unesi kod ispod. | Halte den QR-Code in den Rahmen. Wenn das Scannen fehlschlägt, gib den Code unten ein. |
| Looking up label… | Traženje oznake… | Etikett wird gesucht… |
| Enter label code | Unesi kod oznake | Etikettencode eingeben |
| Label code | Kod oznake | Etikettencode |
| Open location | Otvori lokaciju | Ort öffnen |
| Browse locations | Pregledaj lokacije | Orte durchsuchen |
| Open Settings | Otvori postavke | Einstellungen öffnen |
| Camera access was denied. Try again or enter the label code. | Pristup kameri je odbijen. Pokušaj ponovo ili unesi kod oznake. | Der Kamerazugriff wurde verweigert. Versuche es erneut oder gib den Etikettencode ein. |
| Allow camera access in Settings, or enter the label code. | Dozvoli pristup kameri u postavkama ili unesi kod oznake. | Erlaube den Kamerazugriff in den Einstellungen oder gib den Etikettencode ein. |
| The camera is unavailable. Enter the label code or browse locations. | Kamera nije dostupna. Unesi kod oznake ili pregledaj lokacije. | Die Kamera ist nicht verfügbar. Gib den Etikettencode ein oder durchsuche die Orte. |
| This QR code isn’t a location label for Where Is It? | Ovaj QR kod nije oznaka lokacije za aplikaciju Where Is It? | Dieser QR-Code ist kein Ortsetikett für Where Is It? |
| This label uses an unsupported version. Browse locations to find it. | Verzija ove oznake nije podržana. Potraži lokaciju u pregledu lokacija. | Diese Etikettenversion wird nicht unterstützt. Suche den Ort in der Ortsübersicht. |
| Enter the 12 letters and numbers shown on the label. | Unesi 12 slova i cifara s oznake. | Gib die 12 Buchstaben und Ziffern vom Etikett ein. |
| No matching location was found in your Personal inventory. | Nema odgovarajuće lokacije u tvom ličnom inventaru. | In deinem persönlichen Inventar wurde kein passender Ort gefunden. |
| This code matches more than one label. Scan the full QR code or browse locations. | Ovaj kod odgovara više oznaka. Skeniraj cijeli QR kod ili pregledaj lokacije. | Dieser Code passt zu mehreren Etiketten. Scanne den vollständigen QR-Code oder durchsuche die Orte. |
| Couldn’t look up the label. Try again or browse locations. | Pretraga oznake nije uspjela. Pokušaj ponovo ili pregledaj lokacije. | Das Etikett konnte nicht gesucht werden. Versuche es erneut oder durchsuche die Orte. |
| Couldn’t open Settings. Enter the label code or browse locations. | Postavke se nisu mogle otvoriti. Unesi kod oznake ili pregledaj lokacije. | Die Einstellungen konnten nicht geöffnet werden. Gib den Etikettencode ein oder durchsuche die Orte. |
| Label this location | Označi ovu lokaciju | Diesen Ort beschriften |
| Location label | Oznaka lokacije | Ortsetikett |
| Close label | Zatvori oznaku | Etikett schließen |
| Location QR code | QR kod lokacije | QR-Code des Orts |
| Scan the QR code or enter the label code in Where Is It? to open this location. | Skeniraj QR kod ili unesi kod oznake u aplikaciji Where Is It? da otvoriš ovu lokaciju. | Scanne den QR-Code oder gib den Etikettencode in Where Is It? ein, um diesen Ort zu öffnen. |
| Print | Štampaj | Drucken |
| Save or share PDF | Sačuvaj ili podijeli PDF | PDF speichern oder teilen |
| Printing unavailable | Štampanje nije dostupno | Drucken nicht verfügbar |
| You can still use the label on this screen. | Oznaku i dalje možeš koristiti s ovog ekrana. | Du kannst das Etikett weiterhin auf diesem Bildschirm verwenden. |
| PDF sharing unavailable | Dijeljenje PDF-a nije dostupno | PDF-Freigabe nicht verfügbar |
| Try Print if your device offers Save as PDF. | Pokušaj sa štampanjem ako uređaj nudi opciju Sačuvaj kao PDF. | Wähle Drucken, wenn dein Gerät „Als PDF speichern“ anbietet. |
| Couldn’t open printing | Štampanje se nije moglo otvoriti | Druckdialog konnte nicht geöffnet werden |
| Couldn’t share the label PDF | PDF oznake se nije mogao podijeliti | Etiketten-PDF konnte nicht geteilt werden |
| Please try again. | Pokušaj ponovo. | Bitte versuche es erneut. |
| Where Is It? needs camera access to photograph items and scan location labels. | Aplikaciji Where Is It? potreban je pristup kameri za fotografisanje predmeta i skeniranje oznaka lokacija. | Where Is It? benötigt Kamerazugriff, um Gegenstände zu fotografieren und Ortsetiketten zu scannen. |
| Printable QR Labels & Scan | Štampanje i skeniranje QR oznaka | QR-Etiketten drucken und scannen |
| All features unlocked: no ads, cloud sync, AI item recognition, shared household (up to 5 members). | Sve funkcije su dostupne: bez oglasa, sinhronizacija u oblaku, AI prepoznavanje predmeta i zajedničko domaćinstvo (do 5 članova). | Alle Funktionen verfügbar: werbefrei, Cloud-Synchronisierung, KI-Gegenstandserkennung und gemeinsamer Haushalt (bis zu 5 Mitglieder). |
| Permanent ad removal active. Upgrade to Pro for cloud sync. | Trajno uklanjanje oglasa je aktivno. Za sinhronizaciju u oblaku pređi na Pro. | Dauerhaft werbefrei. Für Cloud-Synchronisierung auf Pro wechseln. |
