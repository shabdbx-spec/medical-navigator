MEDICAL NAVIGATOR – PROTOTYP 0.1
================================

Zweck
- Private iPhone-PWA zur strukturierten Dokumentation der eigenen Krankengeschichte.
- Lokale verschlüsselte Speicherung im Browser (IndexedDB + AES-GCM).
- Keine Serverübertragung, kein KI-Dienst, keine Diagnosefunktion in diesem Prototyp.

Enthalten
- Passwortgeschützter lokaler Datentresor (PBKDF2, 310.000 Iterationen; AES-256-GCM).
- Symptomtagebuch mit Datum, Stärke, Körperbereich und Notizen.
- Manuelle Laborwerterfassung mit Einheit, Referenzbereich und Quelle.
- Verschlüsselte Ablage von Dateien bis 15 MB je Datei.
- Gemeinsame Zeitachse.
- Verschlüsselter Backup-Export und -Import.

Installation
1. Dateien auf einen HTTPS-Webhost laden (z. B. private Cloudflare Pages Site).
2. Auf dem iPhone in Safari öffnen.
3. Teilen > Zum Home-Bildschirm.
4. App starten und ein langes, einzigartiges Passwort festlegen.
5. Regelmäßig ein verschlüsseltes Backup exportieren und sicher aufbewahren.

WICHTIGE GRENZEN
- Dies ist ein früher Prototyp, kein Medizinprodukt und kein Ersatz für ärztliche Diagnostik.
- Noch keine automatische PDF-/OCR-Auswertung, keine automatische Laborerkennung und keine KI-Differenzialdiagnostik.
- Daten bleiben im Browserprofil dieses Geräts. iPhone-Safari-Datenlöschung, Geräteverlust oder ein vergessener Schlüssel können Daten unzugänglich machen. Backup ist daher essenziell.
- Passwort und Schlüssel werden nicht an einen Server übertragen. Es gibt keine Passwort-Zurücksetzung.
- Dateien werden im verschlüsselten Datensatz gespeichert; sehr große Datenmengen können Browser-Speichergrenzen erreichen.
- Der Prototyp hat noch keine geräteübergreifende Synchronisation.
- Für spätere KI-Analyse wäre eine gesonderte, ausdrücklich freigegebene Übermittlung nötig. Gesundheitsdaten sollten nicht ohne bewusste Einwilligung an externe Dienste gesendet werden.
- Bei akuten oder bedrohlichen Symptomen bitte medizinische Hilfe in Anspruch nehmen; die App überwacht keine Notfälle.

Nächste Ausbaustufen
1. Sichere Dokumentenextraktion mit Vorschau und Bestätigung aller erkannten Daten.
2. Automatische Labor-Zeitreihen mit Einheiten und laborspezifischen Referenzbereichen.
3. Befund-/Quellenverknüpfung, Genetik, Medikamente und Bildgebungsberichte.
4. Medizinische Recherche und offene Differenzialdiagnostik mit Evidenz- und Gegenargumenten.
5. Datenschutzprüfung, Backup-Konzept und optional sichere Synchronisation.
