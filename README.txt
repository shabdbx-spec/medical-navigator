MEDICAL NAVIGATOR 0.8

Neu in Version 0.8
- Bereits verschlüsselt gespeicherte Bilder und PDFs können über „Erneut auslesen“ erneut lokal verarbeitet werden.
- Bilder werden mit Tesseract.js im Browser per OCR gelesen.
- PDFs werden zuerst auf eingebetteten Text geprüft; wenn kein Text vorhanden ist, versucht die App OCR auf den ersten 20 Seiten.
- Erkannte Laborwerte werden nur als Vorschläge angezeigt. Du musst Parameter, Messwert, Einheit, Referenzbereich und Datum anhand des Originalbefunds kontrollieren und die Werte ausdrücklich übernehmen.
- Originaldateien werden nicht an Cloudflare übertragen. Die OCR läuft im Browser; die bereits eingerichtete KI-Schnittstelle erhält weiterhin nur die von dir ausgewählten strukturierten Daten nach ausdrücklicher Einwilligung.

Wichtige Grenzen
- OCR kann Dezimalzeichen, Einheiten, Referenzbereiche und Zuordnungen falsch erkennen. Keine automatische Übernahme ohne Prüfung.
- Bei gescannten PDFs werden maximal 20 Seiten OCR-verarbeitet. Große Dateien können langsam sein.
- DOC/DOCX und DICOM werden archiviert, aber nicht mit dieser Funktion ausgelesen. MRT-/CT-/Ultraschallbilder werden nicht medizinisch interpretiert.
- Bereits gespeicherte Dokumente müssen einzeln über „Erneut auslesen“ gestartet werden.
- Nutze zunächst Testdaten. Die App ist kein Medizinprodukt und ersetzt keine ärztliche Beurteilung.
