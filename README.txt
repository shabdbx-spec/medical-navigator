MEDICAL NAVIGATOR – PROTOTYP 0.3.1
================================

Neu in 0.3: Bild- und Dokumentenworkflow
- Bilddateien (z.B. JPG/PNG/WEBP) werden vor dem Speichern in einer Vorschau gezeigt.
- Die App schlägt anhand von Dateiname und OCR-Text eine Bildkategorie vor; du kannst sie ändern.
- Browserseitige OCR versucht lesbaren Text aus Bildern zu erkennen (z.B. fotografierte Laborzettel, Arztbriefe, Medikamentenpackungen).
- Du kannst Datum, Körperbereich/Kontext und eigene Beobachtungen ergänzen.
- Erst nach deiner Bestätigung wird das Originalbild mit Angaben im verschlüsselten lokalen Tresor gespeichert.
- Erkannter Text bleibt als ungeprüfter OCR-Text am Dokument hängen; er wird nicht automatisch in Laborwerte umgewandelt.
- PDF-Textauslesung und die Laborwert-Prüfliste aus 0.2 bleiben erhalten.

Wichtige fachliche Grenzen
- OCR ist keine medizinische Bildanalyse und kann Text falsch erkennen. Alles am Original kontrollieren.
- Die App klassifiziert Bilder nur heuristisch anhand von Dateiname und erkannten Wörtern. Die Kategorie muss von dir bestätigt werden.
- Hautbilder: Es werden Bild, Datum, Körperbereich und deine Beschreibung archiviert. Keine Diagnose, keine automatische Beurteilung einer Hautveränderung.
- MRT/CT/Röntgen/Ultraschall: Originaldatei wird archiviert. Die App interpretiert keine DICOM-Daten und erstellt keine radiologische Diagnose.
- DICOM-Dateien werden aktuell nur als sonstige Datei archiviert, nicht dargestellt oder ausgewertet.
- Kein automatischer Bildvergleich/Verlaufsvergleich in dieser Version.
- Max. 15 MB pro Datei.

Technik / Datenschutz
- OCR läuft im Browser mit Tesseract.js; PDF-Text mit PDF.js. Die Bibliotheken werden von CDNs geladen, daher ist Internetzugriff erforderlich.
- Das Bild/PDF wird zur OCR-Verarbeitung im Browser geladen und nicht an einen KI-Dienst gesendet. Die extern geladenen Bibliotheksdateien stammen von Drittservern.
- Bilder und extrahierte Daten werden vor lokalem IndexedDB-Speichern verschlüsselt.
- Das ist ein nicht sicherheitsgeprüfter Prototyp. Keine echten Gesundheitsdaten verwenden, bis Sicherheit und Architektur professionell geprüft wurden.
- GitHub Pages ist öffentlich, wenn das Repository public ist; dort ausschließlich App-Dateien ablegen, niemals Gesundheitsdaten.

Update
1. In der bisherigen App zuerst ein verschlüsseltes Backup exportieren.
2. ZIP entpacken und alle enthaltenen Dateien im bestehenden GitHub-Repository ersetzen.
3. Commit changes; GitHub Pages baut die Seite neu.
4. Safari-Tab schließen und neu öffnen. Bei Problemen App beenden und neu starten.

Keine medizinische Diagnostik, kein Medizinprodukt, kein Ersatz für ärztliche Befundung.


KORREKTUR 0.3.1
- Die benötigten PDF.js- und Tesseract.js-Skripte sind jetzt ausdrücklich in index.html eingebunden.
- Service Worker Cache-Version erhöht; neuer Worker aktiviert sich sofort und übernimmt die Kontrolle.
- Nach dem GitHub-Update Safari/PWA vollständig schließen und erneut öffnen. In Safari bei Bedarf Website-Daten für die GitHub-Pages-Adresse löschen; vorher Backup exportieren.
