# DesktopDogs

[English](README.md) · **Deutsch**

Kleine Plüschhunde, die über den Windows-Desktop laufen: Sie sitzen auf Fenstern und der Taskleiste, spielen mit Ball, Knochen und Frisbee, schlafen, bellen, lassen sich hochheben – und fliegen mit Flügeln oder Jetpack.

## Herunterladen

Die fertige Anwendung liegt unter [`bin/DesktopDogs.exe`](bin/DesktopDogs.exe): eine einzelne Datei, keine Installation. Starten genügt; die Hunde erscheinen auf dem Desktop, das Symbol im Infobereich öffnet die Einstellungen. Diese Fassung aktualisiert sich nicht selbst – neue Fassungen gibt es hier im Repo.

Die exe ist nicht signiert; Windows SmartScreen fragt beim ersten Start nach („Weitere Informationen“ → „Trotzdem ausführen“).

## Was die App kann

- Bis zu sechs Hunde, viele Rassen und Vorlagen, alles einstellbar (Fell, Ohren, Rute, Größe, Wesen), Welpen wachsen heran
- Kleidung und Hüte: Pullover, Uniformen, Smoking, Astronautenanzug mit Helm, Tracht mit Lederhose und Trachtenhut, eigenes Design
- Zubehör: Napf, Körbchen, Spielzeug, Jetpack, Flügel
- Die Hunde verstecken sich bei Vollbildanwendungen und lassen Klicks durch – nur über einem Hund greift die Maus
- Hunde lassen sich als Datei exportieren und importieren
- Oberfläche auf Deutsch und Englisch

## Starten aus dem Quelltext

```
npm install
npm start
```

Voraussetzung: Windows 10/11 und Node.js 20 oder neuer. Die Hunde sind mit three.js als verschmolzene Formen (SDF) gezeichnet; die App läuft unter Electron.

## Bauen

`npm run einzel` erzeugt eine einzelne, portable `DesktopDogs.exe` unter `out/einzel`. Ohne eigene Update-Konfiguration (`%USERPROFILE%\.webitapk\schluessel.json`) entsteht dabei automatisch eine Fassung ohne Selbstaktualisierung.

## Lizenz

MIT – siehe [LICENSE](LICENSE). `app/three.module.js` ist three.js (MIT).
