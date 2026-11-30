MEDICAL NAVIGATOR – PROTOTYP 0.5
================================

Schwerpunkt dieser Version: Bild-OCR für Laborbefunde.

Neu in Version 0.5
- Bildvorverarbeitung direkt im Browser: Vergrößerung und milde Kontrast-/Graustufenanpassung.
- Zwei OCR-Durchläufe mit unterschiedlichen Seitensegmentierungsmodi (Tabellen-/Textlayout), Auswahl anhand erkannter Laborparameter.
- Originalbild bleibt unverändert und wird wie zuvor lokal im verschlüsselten Tresor gespeichert.
- Erkannte Laborwerte werden weiterhin nur als Vorschläge angezeigt und müssen vor dem Übernehmen geprüft werden.
- PDF-Auswertung bleibt unverändert und ist nicht Schwerpunkt dieser Version.

Wichtige Grenzen
- Dies ist weiterhin Tesseract-OCR mit regelbasierter Nachverarbeitung, keine visuelle KI und keine medizinische Diagnostik.
- Es gibt keine Garantie für vollständige oder fehlerfreie Erkennung. Besonders Dezimaltrennzeichen, Spaltenzuordnung, Einheiten und Referenzbereiche müssen am Original geprüft werden.
- Die App darf aus unbestätigten OCR-Vorschlägen keine Diagnose ableiten. In dieser Version wird keine KI-Differenzialdiagnostik bereitgestellt.
- Die zwei OCR-Pässe können die Erkennung verbessern, aber auch unterschiedliche Fehler erzeugen.

Update
1. Zunächst in der bestehenden App ein verschlüsseltes Backup exportieren.
2. ZIP entpacken und alle enthaltenen Dateien im bestehenden GitHub-Repository ersetzen.
3. Niemals persönliche Laborbefunde, Fotos oder Backups in ein öffentliches Repository hochladen.
4. Commit changes und auf GitHub Pages warten.
5. Safari vollständig schließen und die App erneut öffnen.
6. Den Testbefund hochladen und jede Zeile mit dem Original vergleichen.

Datenschutz / Sicherheit
- OCR läuft im Browser. Tesseract.js wird weiterhin von einem externen CDN geladen.
- Es wird keine KI-API verwendet und das Bild wird nicht zur Analyse an einen KI-Dienst gesendet.
- Die lokale Verschlüsselung ist nicht unabhängig sicherheitsgeprüft. Keine echten Gesundheitsdaten verwenden, bis die Sicherheitsarchitektur professionell geprüft wurde.
- Öffentliches GitHub-Repository enthält ausschließlich App-Code, niemals persönliche Gesundheitsdaten.


VERSION 0.5 – RESPONSIVE LAYOUT
- Optimized layout for phones, tablets and laptops/desktops.
- On phones, the compact bottom navigation remains in place.
- On tablets, content uses the wider available screen.
- On laptops/desktops (1100px and wider), navigation becomes a persistent left sidebar and the workspace uses a wider content area.
- Forms and grids adapt to narrow screens; images and previews stay within the viewport.
