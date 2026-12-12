# DesktopDogs

Kleine Plüschhunde, die über den Windows-Desktop laufen: Sie sitzen auf Fenstern und der Taskleiste, spielen mit Ball, Knochen und Frisbee, schlafen, bellen, lassen sich hochheben – und fliegen mit Flügeln oder Jetpack.

*Little plush dogs that roam your Windows desktop: they sit on windows and the taskbar, play with toys, nap, bark, can be picked up – and fly with wings or a jetpack.*

## Was die App kann

- Bis zu sechs Hunde, viele Rassen und Vorlagen, alles einstellbar (Fell, Ohren, Rute, Größe, Wesen)
- Kleidung und Hüte: Pullover, Uniformen, Smoking, Astronautenanzug mit Helm, Tracht mit Lederhose und Trachtenhut, eigenes Design
- Zubehör: Napf, Körbchen, Spielzeug, Jetpack, Flügel
- Die Hunde weichen Vollbildanwendungen aus und lassen Klicks durch – nur über einem Hund greift die Maus
- Oberfläche auf Deutsch und Englisch

## Starten aus dem Quelltext

```
npm install
npm start
```

Voraussetzung: Windows 10/11 und Node.js 20 oder neuer. Die Hunde sind mit three.js als verschmolzene Formen (SDF) gezeichnet; die App läuft unter Electron.

## Bauen

`npm run einzel` erzeugt eine einzelne, portable `DesktopDogs.exe` unter `out/einzel`. Der Bau liest Adresse und Leseschlüssel eines eigenen Update-Dienstes aus `%USERPROFILE%\.webitapk\schluessel.json`; diese Angaben sind nicht Teil des Repos. `npm start` braucht sie nicht.

## Lizenz

MIT – siehe [LICENSE](LICENSE). `app/three.module.js` ist three.js (MIT).
