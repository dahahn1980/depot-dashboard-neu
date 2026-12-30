# Depot Dashboard V6.1 – Wealth Intelligence

Enthalten:
- bestehendes Dashboard-Design als Basis
- ein-/ausfahrbare Insight-Leiste
- Lernmodus und Erklärungsebene für jede Darstellung
- Gewinnkonto
- anpassbare Steuerannahmen
- Gewinnmitnahme-Simulator
- Cash-Generator mit drei Strategien
- Gewinnschutz
- Rebalancing-Assistent
- Markt- und Zukunftsszenarien
- vereinfachte Monte-Carlo-Spanne
- Zielmonitor
- transparenter Portfolio Health Score
- Alltagsbezug des geschätzten Nettogewinns
- Portfolio-Tagebuch

## Wichtige Modellannahmen

Die Steuerberechnung ist eine Schätzung und keine Steuerberatung. Standardwerte:
- 25 % Abgeltungsteuer
- 5,5 % Solidaritätszuschlag auf die Steuer
- 0 % Kirchensteuer
- 2.000 € verbleibender Pauschbetrag
- angenommene Teilfreistellung: 30 % Aktienfonds, 15 % Mischfonds, 0 % Zertifikat
- 0,15 % angenommene Verkaufskosten

Alle Werte können im Dashboard angepasst werden.

## Installation

Alle Dateien in das Root-Verzeichnis des GitHub-Pages-Repositories hochladen und bestehende Dateien ersetzen.

## Automatische Kursbewertung

Das Dashboard lädt zusätzlich `verified-quotes.json` (öffentliche Wertpapierkurse und Quellen, keine zusätzlichen Bankbestände). Das bestehende `data.js` bleibt die Quelle für Stückzahlen, Einstand und Bankhistorie. Die Kursdatei wird nach den vereinbarten Abfragen aus dem privaten Kursmonitor synchronisiert. Die Seite lädt sie beim Öffnen, bei manueller Aktualisierung und alle fünf Minuten bei aktivem Tab neu; der Service Worker speichert den Feed nicht.

Die Berechnung verwendet für jede exakte ISIN in EUR den neuesten tatsächlich datierten, konfliktfreien Rücknahmepreis bzw. den Geldkurs des Zertifikats. Bei >0,1 % Abweichung gleicher Preisart und gleichen Kursdatums wird auf den letzten konfliktfreien Kurs zurückgegriffen und der Konflikt angezeigt. Börsenkurse dienen nur zur Kontrolle. Fehlende Kurse ergeben keinen Nullkurs, sondern einen gekennzeichneten Teilwert. Gemischte oder ältere Daten ergeben einen vorläufigen Gesamtwert, keine bestätigte Tagesrendite. Alle bisherigen Bank-Messpunkte bleiben unverändert. Neuere Bewertungen werden als berechnet bzw. vorläufig markiert; Simulationen nutzen den aktuell dargestellten Wert. Ein jüngerer Bankstand hat Vorrang vor älteren oder gleich datierten externen Kursen. Eine Tagesveränderung wird nur bei zwei vollständig vergleichbaren Handelstagen gezeigt. Die Quellenabdeckung wird getrennt vom Bank-/Bewertungsstand ausgewiesen. Beim regelmäßigen Aktualisieren wird auch ein neuer Bankstand erkannt.

Regressionstest: `node --test auto-quotes.test.js` (synthetische Daten, kein Netzwerk).


## Mobile Ansicht (V6.2)
- Auf kleinen Bildschirmen startet das Dashboard in der kompakten Übersicht; über „Vollansicht“ sind sämtliche bisherigen Analysen erreichbar. Die gewählte Ansicht wird lokal gespeichert. Auf großen Bildschirmen bleibt die Vollansicht Standard.
- Der Kurzüberblick verwendet direkt dieselbe geprüfte Bewertungslogik, die letzten zwölf tatsächlich dokumentierten Messpunkte (gestrichelt = berechnet) und die acht Positionen inklusive Quellen-/Datumsstatus. Er erzeugt keine separaten Kursdaten.
- Safari auf iPhone/iPad: Teilen → Zum Home-Bildschirm → ggf. Als Web-App öffnen → Hinzufügen. Das bestehende App-Symbol und der Standalone-Modus bleiben erhalten.
- Beim Öffnen bzw. Wiederaufnehmen wird der bestehende Kursfeed kontrolliert; bei fehlender Verbindung werden keine frischen Werte vorgetäuscht. Der GitHub-Zeitplan läuft weiterhin unabhängig vom Gerät.
- Ein natives iOS-Homescreen-Widget benötigt eine WidgetKit-App-Erweiterung und ist nicht Teil dieser Web-App.
- Tests: `node --test auto-quotes.test.js compact.test.js`.
