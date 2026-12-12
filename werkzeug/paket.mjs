// Baut die fertige Windows-Anwendung nach out/DesktopDogs-win32-x64.
// Vorher: app/symbol.png muss vorhanden sein (siehe werkzeug/symbol.mjs).
import { packager } from '@electron/packager';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const wurzel = join(dirname(fileURLToPath(import.meta.url)), '..');
const png = join(wurzel, 'app', 'symbol.png');
if (!existsSync(png)) throw new Error('app/symbol.png fehlt – zuerst node werkzeug/symbol.mjs ausführen');

// ICO mit eingebettetem PNG (256 × 256) schreiben
const daten = readFileSync(png);
const kopf = Buffer.alloc(22);
kopf.writeUInt16LE(0, 0); kopf.writeUInt16LE(1, 2); kopf.writeUInt16LE(1, 4);
kopf.writeUInt8(0, 6); kopf.writeUInt8(0, 7); kopf.writeUInt8(0, 8); kopf.writeUInt8(0, 9);
kopf.writeUInt16LE(1, 10); kopf.writeUInt16LE(32, 12);
kopf.writeUInt32LE(daten.length, 14); kopf.writeUInt32LE(22, 18);
mkdirSync(join(wurzel, 'out'), { recursive: true });
const ico = join(wurzel, 'out', 'symbol.ico');
writeFileSync(ico, Buffer.concat([kopf, daten]));

// Adresse und Leseschlüssel des Stores WEBITapk für die Selbstaktualisierung: nur im Paket, nie im Quelltext
const { homedir } = await import('node:os'), { rmSync } = await import('node:fs');
// Mit --oeffentlich (oder ohne Schlüsseldatei) entsteht eine Fassung ohne Store-Zugang: sie läuft vollständig, aktualisiert sich aber nicht selbst.
const schluesselDatei = join(homedir(), '.webitapk', 'schluessel.json'), oeffentlich = process.argv.includes('--oeffentlich') || !existsSync(schluesselDatei);
rmSync(join(wurzel, 'konfig.json'), { force: true });
if (!oeffentlich) { const keys = JSON.parse(readFileSync(schluesselDatei, 'utf8')); writeFileSync(join(wurzel, 'konfig.json'), JSON.stringify({ adresse: keys.adresse, lesen: keys.lesen })); }
console.log(oeffentlich ? 'Fassung ohne Store-Zugang' : 'Fassung mit Selbstaktualisierung');
// Ohne Netz: ELECTRON_ZIP_DIR zeigt auf einen Ordner mit dem schon geladenen Electron-Paket (z. B. %LOCALAPPDATA%\\electron\\Cache\\…)
let ziel;
try {
ziel = await packager({
  dir: wurzel, out: join(wurzel, 'out'), overwrite: true,
  platform: 'win32', arch: 'x64', name: 'DesktopDogs', icon: ico, asar: true, prune: true,
  ignore: [/^\/out($|\/)/, /^\/bin($|\/)/, /^\/web($|\/)/, /^\/werkzeug($|\/)/, /^\/node_modules($|\/)/, /^\/\.git($|\/)/],
  win32metadata: { CompanyName: 'WE-BIT', FileDescription: 'DesktopDogs', ProductName: 'DesktopDogs' },
  ...(process.env.ELECTRON_ZIP_DIR ? { electronZipDir: process.env.ELECTRON_ZIP_DIR } : {}),
});
} finally { rmSync(join(wurzel, 'konfig.json'), { force: true }); } // die Schlüsseldatei bleibt auch bei einem Fehler nicht liegen
console.log('fertig:', ziel.join(', '));
