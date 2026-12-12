# DesktopDogs

**English** · [Deutsch](README.de.md)

Little plush dogs that roam your Windows desktop: they sit on windows and the taskbar, play with a ball, bone and frisbee, nap, bark, let you pick them up – and fly with wings or a jetpack.

## Download

The ready-to-run app is at [`bin/DesktopDogs.exe`](bin/DesktopDogs.exe): a single file, no installation. Just start it; the dogs appear on your desktop, and the tray icon opens the settings. This build does not update itself – new versions are published here in the repository.

The exe is not code-signed, so Windows SmartScreen asks on first start ("More info" → "Run anyway").

## Features

- Up to six dogs, many breeds and presets, everything adjustable (coat, ears, tail, size, temperament); puppies grow up
- Clothing and hats: sweaters, uniforms, tuxedo, space suit with helmet, lederhosen outfit with alpine hat, your own design
- Accessories: bowl, basket, toys, jetpack, wings
- The dogs hide while an app is in full screen and let clicks pass through – the mouse only grabs when it is over a dog
- Dogs can be exported to a file and imported again
- User interface in German and English

## Run from source

```
npm install
npm start
```

Requirements: Windows 10/11 and Node.js 20 or newer. The dogs are drawn with three.js as blended shapes (SDF); the app runs on Electron.

## Build

`npm run einzel` produces a single portable `DesktopDogs.exe` in `out/einzel`. Without your own update configuration (`%USERPROFILE%\.webitapk\schluessel.json`) the build automatically comes without self-update.

Source comments and identifiers are mostly in German.

## License

MIT – see [LICENSE](LICENSE). `app/three.module.js` is three.js (MIT).
