# Leitung MSJ

Persönliches Arbeitswerkzeug für die Leitung der Musikschule Jazz (Musik-Akademie Basel):
Aufgaben mit Tages-, Wochen- und Monatsansicht, Jahresplaner, Zeiterfassung. Projekte,
Gespräche und Kontakte folgen in Etappe 2.

- Läuft im Browser auf jedem Computer und auf dem iPhone, auch offline.
- Die Daten liegen **nicht** in diesem Repository, sondern im privaten OneDrive des Nutzers
  (`OneDrive › Apps › Leitung MSJ › daten.json`). Das Repository enthält nur Programmcode.
- Kein Server, keine Datenbank, keine Kosten.

## 1. Veröffentlichen (GitHub Pages)

1. Alle Dateien dieses Ordners ins Repository `jonaswinterhalter-oss/leitung-msj` hochladen
   (Add file › Upload files; die Ordnerstruktur beibehalten).
2. Im Repository: **Settings › Pages › Build and deployment › Source: Deploy from a branch**,
   Branch `main`, Ordner `/ (root)`, speichern.
3. Nach ein bis zwei Minuten ist die App erreichbar unter
   `https://jonaswinterhalter-oss.github.io/leitung-msj/`

## 2. Microsoft-Anmeldung einrichten (einmalig, ca. 15 Minuten)

Damit die App in dein OneDrive schreiben darf, braucht sie eine eigene «App-Registrierung».
Diese ist kostenlos und gibt der App Zugriff **nur auf ihren eigenen Ordner** in deinem OneDrive.

1. <https://portal.azure.com> mit dem **privaten** Microsoft-Konto öffnen (dasselbe wie für OneDrive).
   Falls noch kein Verzeichnis existiert, legt Microsoft ein kostenloses «Standardverzeichnis» an.
2. Suche oben: **App-Registrierungen** › **Neue Registrierung**.
   - Name: `Leitung MSJ` (so heisst später auch der Ordner in OneDrive › Apps)
   - Unterstützte Kontotypen: **Nur persönliche Microsoft-Konten**
   - Umleitungs-URI: Plattform **Single-Page-Anwendung (SPA)**,
     URI `https://jonaswinterhalter-oss.github.io/leitung-msj/`
   - **Registrieren**
3. Auf der Übersichtsseite die **Anwendungs-ID (Client)** kopieren.
4. **API-Berechtigungen › Berechtigung hinzufügen › Microsoft Graph › Delegierte Berechtigungen**:
   `Files.ReadWrite.AppFolder` hinzufügen (`User.Read` ist schon da).
5. Die Anwendungs-ID entweder in `js/config.js` bei `clientId` eintragen (dann gilt sie auf allen
   Geräten) oder in der App unter **Einstellungen › OneDrive** einfügen (gilt pro Gerät).
   Die ID ist kein Geheimnis und darf öffentlich sein.
6. In der App **Mit Microsoft anmelden**. Beim ersten Mal fragt Microsoft, ob die App auf ihren
   Ordner zugreifen darf.

Lokales Testen: zusätzlich `http://localhost:8000/` als SPA-Umleitungs-URI eintragen und den Ordner
mit `python3 -m http.server 8000` starten.

## 3. Bestehende Daten übernehmen

Die Aufgaben aus dem bisherigen Claude-Kalender und die Termine der Musikschule Jazz 2026/27
liegen in einer separaten Datei `import-claude-…json`. **Diese Datei nicht ins Repository laden.**
In der App: **Einstellungen › Daten › Import aus Datei**. Der Import überschreibt nichts, was neuer ist.

## 4. Auf dem iPhone

Safari › App-Adresse öffnen › Teilen › **Zum Home-Bildschirm**. Danach startet sie wie eine App,
auch ohne Netz; Änderungen werden abgeglichen, sobald wieder Verbindung besteht.

## 5. Zusammenarbeit mit Claude

- Claude liest `OneDrive › Apps › Leitung MSJ › daten.json` (über die Claude-Desktop-App mit
  freigegebenem Ordner).
- Claude schreibt nie direkt in `daten.json`, sondern legt Änderungen in `claude-eingang.json` ab:

```json
{ "aenderungen": [
  { "sammlung": "tasks", "datensatz": { "id": "neu-123", "titel": "…", "datum": "2027-01-20", "bereich": "ich" } },
  { "sammlung": "zeit",  "datensatz": { "id": "r2027011101", "date": "2027-01-11", "cat": "adm", "min": 45, "src": "rueckblick", "note": "Mails" } },
  { "sammlung": "tasks", "datensatz": { "id": "alt-1" }, "loeschen": true }
] }
```

  Die App übernimmt diese Änderungen beim nächsten Abgleich und löscht die Datei danach.

## 6. Sicherungen

- Automatisch: täglich `backups/daten-JJJJ-MM-TT.json` im App-Ordner, die letzten 30 bleiben.
- Von Hand: **Einstellungen › Alles als Datei sichern**.
- OneDrive führt zusätzlich einen eigenen Versionsverlauf.

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html`, `css/app.css` | Oberfläche (Gestaltung «Graphit») |
| `js/store.js` | lokaler Speicher, Zusammenführen pro Datensatz (neuere Änderung gewinnt) |
| `js/sync.js` | Anmeldung und Abgleich mit OneDrive, Claude-Eingang, Sicherungen |
| `js/tasks.js`, `js/time.js` | Aufgaben mit Wiederholungen; Zeiterfassung mit Soll nach Jahresarbeitszeit |
| `js/views/*` | Ansichten Heute, Planer, Zeit, Einstellungen |
| `vendor/` | Microsoft Authentication Library, SheetJS (Excel-Export) |
| `sw.js`, `manifest.webmanifest` | Offline-Betrieb und Installation als App |

## Lizenzen und Quellen

- Microsoft Authentication Library for JavaScript (`vendor/msal-browser.min.js`): MIT-Lizenz, © Microsoft Corporation.
- SheetJS Community Edition (`vendor/xlsx.full.min.js`): Apache-Lizenz 2.0, © SheetJS LLC.
- Höhenlinien der Seitenleiste: Annapurna-Massiv, berechnet aus Terrain Tiles (Mapzen, AWS Open Data; u. a. SRTM, NASA).
