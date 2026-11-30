MEDICAL NAVIGATOR – PROTOTYP 0.4
================================

Neu in Version 0.4
- Verbesserte, parameterorientierte Laborwert-Erkennung aus OCR-Text und PDF-Text.
- Erkennung häufiger Parameter wie Hb, Erythrozyten, MCV, MCH, MCHC, Leukozyten, Thrombozyten, Ferritin, CRP, TSH, Kreatinin, Leberwerte, Elektrolyte und weitere.
- OCR-Laborvorschläge aus Bildern werden nach dem Speichern in einer separaten Prüfliste angezeigt.
- Werte werden erst nach deiner Bestätigung in die Laborübersicht übernommen.
- Quelle und Quelldokument-ID werden bei übernommenen Laborwerten mitgeführt.
- Laborübersicht vergleicht frühere Werte desselben Parameters, wenn Einheit und Parameterbezeichnung übereinstimmen.
- Referenzbereichsüberschreitungen werden markiert, sofern ein Referenzbereich vorhanden ist.

Wichtige Grenzen
- OCR und Parser können sich irren, besonders bei Tabellen, Spalten, Dezimaltrennzeichen, Einheiten, Referenzbereichen und schlecht lesbaren Scans.
- Die Parametererkennung deckt häufige Laborwerte ab, nicht jedes Speziallabor.
- Automatischer Vergleich ist eine technische Verlaufshilfe, keine Diagnose. Referenzbereiche unterscheiden sich je nach Labor, Methode, Alter, Geschlecht und klinischem Kontext.
- Es werden keine Diagnosen automatisch gestellt und keine Wahrscheinlichkeiten berechnet.
- Bitte jeden Vorschlag am Original prüfen. Unklare Werte manuell korrigieren oder nicht übernehmen.

Update
1. Verschlüsseltes Backup in der App exportieren.
2. ZIP entpacken und alle Dateien im bestehenden GitHub-Repository ersetzen.
3. Commit changes und auf GitHub Pages warten.
4. App/Safari vollständig schließen und erneut öffnen.
5. Mit einem unkritischen Testbefund testen.

Datenschutz / Sicherheit
- OCR/PDF-Bibliotheken werden von externen CDNs geladen. Verarbeitung erfolgt im Browser; Dokumente werden nicht an einen KI-Dienst gesendet.
- Lokale Verschlüsselung ist nicht unabhängig sicherheitsgeprüft. Keine echten Gesundheitsdaten verwenden, bis eine professionelle Prüfung erfolgt ist.
- Öffentliches GitHub-Repository enthält nur App-Code, niemals persönliche Gesundheitsdaten.
