MEDICAL NAVIGATOR – PROTOTYP 0.2
================================

Neu in 0.2
- Textbasierte PDFs werden im Browser lokal mit PDF.js ausgelesen.
- Heuristische Erkennung möglicher Laborzeilen (Parameter, Wert, Einheit, Referenzbereich).
- Erkannte Werte erscheinen in einer Prüfliste. Datum und jedes Feld müssen geprüft werden.
- Nur angehakte und bestätigte Werte werden in die Laborübersicht übernommen.
- Das Original-PDF bleibt verschlüsselt im lokalen Datentresor.
- PDF.js wird von cdnjs geladen. Zum Auslesen ist eine Internetverbindung nötig. Das PDF wird nicht an cdnjs übertragen; die Auswertung läuft lokal im Browser.

Update auf GitHub Pages
1. Vor dem Update ein verschlüsseltes Backup in der App exportieren.
2. ZIP entpacken.
3. Im bestehenden GitHub-Repository alle enthaltenen Dateien durch die neuen Dateien ersetzen/hochladen.
4. Commit changes. GitHub Pages baut die Seite neu.
5. Safari-Tab schließen und neu öffnen; falls nötig App vollständig beenden und neu starten.

WICHTIGE GRENZEN
- Die Erkennung ist heuristisch und kann Werte übersehen oder falsch zuordnen. Vor Übernahme jeden Vorschlag am Original prüfen.
- Gescannte PDFs und Fotos enthalten oft keinen maschinenlesbaren Text. OCR ist noch nicht enthalten.
- Datumsfindung erkennt nur ein einfaches deutsches Datumsformat und muss kontrolliert werden.
- PDF.js wird von einem CDN geladen; die Bibliotheksdatei kommt von einem externen Server. Das PDF selbst wird lokal verarbeitet.
- Maximal 15 MB pro Datei. Noch kein Sicherheitstest, keine medizinische Validierung und keine Synchronisierung.
- Keine echten Gesundheitsdaten verwenden, bis Sicherheitsarchitektur und Implementierung geprüft wurden. GitHub-Repository/Pages sind öffentlich, wenn das Repository public ist; dort nur App-Dateien ablegen.
- Kein Medizinprodukt und kein Ersatz für ärztliche Diagnostik.

Installation wie Version 0.1: GitHub Pages > Settings > Pages; iPhone Safari > Teilen > Zum Home-Bildschirm.
