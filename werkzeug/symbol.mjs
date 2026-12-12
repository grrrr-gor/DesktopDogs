// Erzeugt app/symbol.png (256 × 256, durchsichtig) aus der Bühne selbst: Mopskopf von vorn.
// Aufruf: node_modules\.bin\electron werkzeug/symbol.mjs
import { app, BrowserWindow } from 'electron';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..');
app.whenReady().then(async () => {
  const f = new BrowserWindow({ width: 256, height: 256, useContentSize: true, show: false, frame: false, transparent: true, backgroundColor: '#00000000', webPreferences: { offscreen: false } });
  await f.loadFile(join(wurzel, 'app', 'index.html'), { search: 'symbol' });
  for (let i = 0; i < 100 && f.getTitle() !== 'bereit'; i++) await new Promise(r => setTimeout(r, 100));
  const url = await f.webContents.executeJavaScript("document.getElementById('buehne').toDataURL('image/png')");
  const roh = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(join(wurzel, 'app', 'symbol.png'), roh);
  console.log('symbol.png', roh.length, 'Bytes');
  app.quit();
});
