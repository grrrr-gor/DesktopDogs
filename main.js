// DesktopDogs – Hauptprozess: durchsichtiges Fenster über dem Desktop, das Klicks nur über einem Hund abfängt,
// Symbol im Infobereich und ein Einrichtungsfenster für Anzahl, Rasse, Farben, Ohren und Rute.
const { app, BrowserWindow, Tray, Menu, screen, ipcMain, nativeImage, globalShortcut, powerMonitor, dialog, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
// Die App hieß früher „Desktophunde“: Einstellungen bleiben in ihrem bisherigen Ordner, damit beim Umstieg nichts verloren geht.
const eigenerDatenordner = process.argv.some(a => a.startsWith('--user-data-dir'));
if (!eigenerDatenordner) app.setPath('userData', path.join(app.getPath('appData'), 'Desktophunde'));
// Über Remotedesktop bekommt die Bühne sonst nur den Software-Zeichner und die Hunde ruckeln: dort Vulkan mit der echten Grafikkarte nehmen.
function fernsitzung() {
  try { return /^>\s*rdp-tcp/im.test(require('node:child_process').execFileSync('qwinsta', { encoding: 'latin1', timeout: 3000, windowsHide: true })); } catch { return false; }
}
// --grafik=standard schaltet das ab, --grafik=vulkan erzwingt es, --grafik=vulkan-direkt lässt auch das Zusammensetzen auf der Grafikkarte
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); // Bellen ohne vorherigen Klick
const grafik = (process.argv.find(x => x.startsWith('--grafik=')) || '').slice(9);
if (process.platform === 'win32' && grafik !== 'standard' && (grafik.startsWith('vulkan') || fernsitzung())) {
  app.commandLine.appendSwitch('use-angle', 'vulkan');
  app.commandLine.appendSwitch('ignore-gpu-blocklist');
  if (grafik !== 'vulkan-direkt') app.commandLine.appendSwitch('disable-gpu-compositing'); // sonst bleibt das Fenster über Remotedesktop grau
}
const { RASSEN, VORLAGEN, HOECHSTENS, neuerHund, saeubere } = require('./vorlagen');
const SPIELZEUG = ['ball', 'knochen', 'ente', 'seil', 'frisbee', 'stock', 'teddy', 'napf', 'wasser', 'korb', 'huette'];
const DINGNAMEN = { ball: ['Ball', 'Ball'], knochen: ['Knochen', 'Bone'], ente: ['Quietscheente', 'Rubber duck'], seil: ['Zerrseil', 'Tug rope'], napf: ['Futternapf', 'Food bowl'], wasser: ['Wassernapf', 'Water bowl'], frisbee: ['Frisbee', 'Frisbee'], stock: ['Stöckchen', 'Stick'], teddy: ['Teddy', 'Teddy'], korb: ['Körbchen', 'Dog bed'], huette: ['Hundehütte', 'Kennel'] };
const PAUSEN = [0, 20, 30, 45, 60, 90];
const saeubereErinnerungen = l => (Array.isArray(l) ? l : []).filter(r => r && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.zeit)).slice(0, 8).map(r => ({ zeit: r.zeit, text: String(r.text || '').slice(0, 60) }));
// Sprache: unter System wählbar (automatisch, Deutsch, Englisch). Automatisch heißt Deutsch auf deutschem Windows, sonst Englisch (--sprache=en|de zum Prüfen)
const englisch = () => (schalter('sprache') || (e && (e.sprache === 'de' || e.sprache === 'en') ? e.sprache : app.getLocale())).toLowerCase().slice(0, 2) !== 'de';
const tx = (de, en) => (englisch() ? en : de);

const GROESSEN = [[38, 'Mini', 'Mini'], [75, 'Klein', 'Small'], [100, 'Mittel', 'Medium'], [130, 'Groß', 'Large']];
const VORGABE = { weg: 'leiste', groesse: 75, autostart: false, stupsen: false, laut: 0.4, stunde: true, saison: true, wuensche: true, spuren: true, updates: true, hunde: null, spielzeug: ['ball', 'knochen'], mausLust: 'normal', sprache: 'auto', termine: true, tagesform: true, pauseMin: 0, erinnerungen: [] };

// Prüfaufrufe: --foto=<Datei> nimmt nach ein paar Sekunden das eigene Fenster auf und beendet sich;
// --probe=schlaf|kraul|treff|name|alle|kuller|bell|sabber|griff stellt dafür einen bestimmten Zustand her.
function schalter(name) { return (process.argv.find(a => a.startsWith('--' + name + '=')) || '').slice(name.length + 3); }
const schalterAlt = name => (process.argv.find(a => a.startsWith('--' + name + '=')) || '').slice(name.length + 3);
const demoZiel = schalter('demo');
const filmZiel = schalter('film'), filmNr = Math.max(1, Math.min(12, Number(schalter('szene')) || 1)), filmBild = schalter('bild'), filmDauer = Number(schalter('dauer')) || 12;
const fotoZiel = schalter('foto') || demoZiel || filmZiel, pruefWeg = schalter('weg'), probe = demoZiel ? 'demo' : filmZiel ? 'film' : schalter('probe'), pruefGroesse = Number(schalter('groesse')) || 0;

let fenster = null, tray = null, einrichtFenster = null, e = { ...VORGABE }, hochgehoben = false, wahl = '';
const datei = () => path.join(app.getPath('userData'), 'einstellungen.json');

let erstStart = false;
function lade(vorgabe) {
  let roh = {};
  if (vorgabe) roh = vorgabe; // aus einem Speicherplatz
  else try { roh = JSON.parse(fs.readFileSync(datei(), 'utf8')); } catch { erstStart = true; /* erster Start */ }
  e = { ...VORGABE, ...roh };
  if (!Array.isArray(e.hunde) || !e.hunde.length) e.hunde = [neuerHund('Mops Beige'), neuerHund('Bulldogge Schecke')].map(h => ({ ...h, welpe: 1, waechst: true })); // neue Hunde kommen als Welpen
  e.hunde = e.hunde.slice(0, HOECHSTENS).map(saeubere);
  if (!probe) altere();
  if (!GROESSEN.some(([w]) => w === e.groesse)) e.groesse = 75;
  e.spielzeug = SPIELZEUG.filter(a => Array.isArray(e.spielzeug) && e.spielzeug.includes(a));
  if (!['aus', 'normal', 'viel'].includes(e.mausLust)) e.mausLust = 'normal';
  if (!['auto', 'de', 'en'].includes(e.sprache)) e.sprache = 'auto';
  { const o = {}; for (const a of ['napf', 'wasser', 'korb', 'huette']) { const v = Number(e.dingOrt && e.dingOrt[a]); if (e.dingOrt && e.dingOrt[a] != null && Number.isFinite(v)) o[a] = Math.max(-0.5, Math.min(0.5, v)); } e.dingOrt = probe ? {} : o; } // gemerkte Plätze der Näpfe (Anteil der Breite)
  if (!PAUSEN.includes(e.pauseMin)) e.pauseMin = 0;
  e.erinnerungen = saeubereErinnerungen(e.erinnerungen);
  if (probe) { e.pauseMin = 0; e.erinnerungen = []; }
  if (pruefWeg) e.weg = pruefWeg;
  if (pruefGroesse) e.groesse = pruefGroesse;
  if (probe === 'alle') e.hunde = Object.keys(VORLAGEN).map((v, i) => ({ ...neuerHund(v), name: ['Mopsi', '', '', 'Bella'][i] || '', ...(i === 1 ? { ohren: 'links', rute: 'knick' } : i === 2 ? { ohren: 'halb' } : {}), ...[{ schleife: 'kopf', pulli: 'jacke', pulliFarbe: '#3f6fb5', schild: 'herz', po: 'x' }, { schleife: 'ohr', schild: 'stern' }, { pulli: 'weihnacht', schild: 'rund' }, { pulli: 'jaeger', pulliFarbe: '#4a6b3a', schild: 'eckig' }, { schleife: 'hals', schleifeFarbe: '#3f6fb5' }, { schleife: 'kopf', schleifeFarbe: '#e03030', pulli: 'weihnacht' }][i % 6], ...[{ hut: 'zylinder', brille: 'rund' }, { pulli: 'ringel', pulliFarbe: '#d6336c', hut: 'kappe', hutFarbe: '#d6336c' }, { hut: 'cowboy', hutFarbe: '#8a5a33', brille: 'sonne' }, { hut: 'krone', hutFarbe: '#f0c030' }, { pulli: 'biene', pulliFarbe: '#f5c518', hut: 'party', hutFarbe: '#7b4fd6' }, { pulli: 'karo', pulliFarbe: '#c0392b' }][i % 6] }));
  if (probe === 'alle' || probe === 'spiel' || probe === 'zerr' || probe === 'seil' || probe === 'napf' || probe === 'vergrab' || probe === 'hol' || probe === 'loch') e.spielzeug = SPIELZEUG;
  if (probe === 'film') {
    const S = FILM[filmNr - 1];
    e.weg = 'leiste'; e.groesse = Number(schalter('hundgroesse')) || 130; if (schalter('nick')) e.nick = { ...(e.nick || {}), staerke: Number(schalter('nick')) }; e.spielzeug = S.zeug; e.saison = !!S.winter; e.naepfe = []; e.dingOrt = {};
    e.hunde = S.hunde.map(([v, o]) => ({ ...neuerHund(v), ...o }));
    // --hunde=a.json,b.json: eigene Hunde statt der Vorlagen (ab --ab=N der Reihe nach); Kleidung der Szene bleibt, Name und Aussehen kommen aus der Datei
    if (schalter('hunde')) {
      const eigene = schalter('hunde').split(',').flatMap(f => { try { return leseHundeDatei(fs.readFileSync(f, 'utf8')); } catch { return []; } }), ab = Number(schalter('ab')) || 0;
      if (eigene.length) e.hunde = S.hunde.map(([, o], i) => { const { name, schild, schleife, ...kleid } = o; return { ...eigene[(i + ab) % eigene.length], tragen: 'nichts', ...kleid }; }); // Jetpack und Flügel nur in den Flugszenen
    }
    if (filmNr === 2) e.naepfe = [{ id: 'f1', art: 'napf', x: -0.2, hund: e.hunde[0].id, farbe: '#3aa26b' }, { id: 'f2', art: 'wasser', x: 0.22, hund: e.hunde[1].id, farbe: '' }];
  }
  if (probe === 'demo') {
    e.weg = 'leiste'; e.groesse = 110; e.spielzeug = ['ball', 'knochen', 'napf', 'wasser'];
    e.hunde = [{ ...neuerHund('Mops Beige'), name: 'Mopsi' }, { ...neuerHund('Bulldogge Schecke'), name: 'Bella' }, { ...neuerHund('Dackel Rotbraun'), name: 'Waldi' }, { ...neuerHund('Corgi'), name: 'Keks' }];
  }
  if (probe === 'ohneseil') e.spielzeug = SPIELZEUG.filter(a => a !== 'seil');
  if (probe === 'gross') e.hunde = ['Mops Beige', 'Schäferhund', 'Dackel Rotbraun', 'Husky', 'Pudel Weiß'].map((v, i) => ({ ...neuerHund(v), gross: [0.5, 1.6, 0.75, 1.3, 1][i] }));
  if (probe === 'mode' || probe === 'mode2') e.hunde = (probe === 'mode' ? [['Mops Beige', 'punkte', 'bommel', 'herz', 'rucksack'], ['Schäferhund', 'hawaii', 'stroh', 'eckig', 'nichts'], ['Husky', 'smoking', 'zylinder', 'monokel', 'umhang'], ['Pudel Weiß', 'herzen', 'blume', 'keine', 'schmetter'], ['Golden Retriever', 'warn', 'helm', 'keine', 'nichts'], ['Dalmatiner', 'regenbogen', 'propeller', 'keine', 'fluegel']]
    : [['Shiba', 'trikot', 'koch', 'keine', 'nichts'], ['Dackel Rotbraun', 'tarn', 'geweih', 'keine', 'sattel'], ['Border Collie', 'keiner', 'zauber', 'keine', 'umhang'], ['Mops Schwarz', 'keiner', 'halo', 'keine', 'fluegel'], ['Zwergspitz', 'keiner', 'keiner', 'herz', 'rucksack']]).map(([v, pulli, hut, brille, tragen]) => ({ ...neuerHund(v), pulli, hut, brille, tragen, pulliFarbe: { punkte: '#d6336c', hawaii: '#2f8fd6', trikot: '#c62f2f', smoking: '#22222a', regenbogen: '#7b4fd6', tarn: '#6b7a45', herzen: '#e8508a', warn: '#f28a1e' }[pulli], hutFarbe: { bommel: '#2f7fd6', koch: '#fbfbfb', stroh: '#e2c275', zauber: '#3b3f9e', helm: '#f2c230', geweih: '#8a5a33', halo: '#f6d24a', propeller: '#3fae5a', blume: '#ff8fb5', zylinder: '#2b2b33' }[hut], tragenFarbe: { rucksack: '#3f6fb5', schmetter: '#b05fd6', umhang: '#c62f2f', sattel: '#8a5a33' }[tragen] }));
  if (probe === 'kragen') e.hunde = ['Border Collie', 'Zwergspitz', 'Husky', 'Schäferhund'].map((v, i) => ({ ...neuerHund(v), maehne: [1, 1, 0.8, 0.6][i], brust: [0, 0, 0.8, 1][i], hals: [0.3, 0, 0, 1][i], band: '#e2574c' }));
  if (probe === 'ruecken') e.hunde = [['Labrador Gelb', 'rucksack', '#3f6fb5'], ['Husky', 'umhang', '#c62f2f'], ['Dalmatiner', 'fluegel', '#ffffff'], ['Pudel Weiß', 'schmetter', '#b05fd6'], ['Golden Retriever', 'sattel', '#8a5a33']].map(([v, tragen, tragenFarbe]) => ({ ...neuerHund(v), tragen, tragenFarbe, hut: 'kappe' }));
  if (probe === 'eigen') e.hunde = ['ringel', 'laengs', 'punkte', 'karo', 'herzen', 'zickzack', 'sterne'].map((pulliMuster, i) => ({ ...neuerHund(['Mops Beige', 'Husky', 'Golden Retriever', 'Dalmatiner', 'Pudel Weiß', 'Shiba', 'Mops Schwarz'][i]), pulli: 'eigen', pulliMuster, pulliFarbe: ['#2f7fd6', '#c62f2f', '#3fae5a', '#7b4fd6', '#e8508a', '#f28a1e', '#22222a'][i], pulliFarbe2: ['#ffffff', '#f6d24a', '#ffffff', '#f6d24a', '#ffffff', '#2b2b33', '#f6d24a'][i], pulliBund: ['#1f3f7a', '#2b2b33', '#ffffff', '#2b2b33', '#ffffff', '#2b2b33', '#f6d24a'][i], pulliDichte: [1, 1, 0.7, 1.4, 1, 1, 1][i] }));
  if (probe === 'welpe') e.hunde = ['Mops Beige', 'Labrador Gold', 'Husky', 'Dackel Rotbraun', 'Golden Retriever', 'Golden Retriever'].map((v, i) => ({ ...neuerHund(v), welpe: [1, 1, 0.5, 1, 1, 0][i] }));
  if (probe === 'hut') e.hunde = (schalter('rassen') || 'Mops Beige,Husky,Dackel Rotbraun,Pudel Weiß,Bulldogge Blaugrau,Schäferhund').split(',').map(v => ({ ...neuerHund(v), tragen: schalter('tragen') || 'nichts', pulli: schalter('pulli') || 'keiner', hut: schalter('hut') || 'keiner', hals: schalter('hals') || 'nichts', schuhe: schalter('schuhe') || 'keine', maul: schalter('maul') || 'nichts', ...(schalter('tragenfarbe') ? { tragenFarbe: '#' + schalter('tragenfarbe') } : {}), ...(schalter('hutfarbe') ? { hutFarbe: '#' + schalter('hutfarbe') } : {}), ...(schalter('pullifarbe') ? { pulliFarbe: '#' + schalter('pullifarbe') } : {}) })); // Prüflauf: ein Kleidungsstück an sechs Rassen
  if (probe === 'tracht') e.hunde = ['Mops Beige', 'Husky', 'Dackel Rotbraun', 'Labrador Gold', 'Corgi', 'Schäferhund'].map(v => ({ ...neuerHund(v), tragen: 'nichts', hut: 'tracht', hutFarbe: '#3d5a35', pulli: 'tracht', pulliFarbe: '#7a5230' }));
  if (probe === 'astrow') e.hunde = ['Mops Beige', 'Bulldogge Schecke', 'Husky', 'Labrador Gold', 'Beagle', 'Schäferhund'].map(v => ({ ...neuerHund(v), welpe: 1, tragen: 'nichts', hut: 'astronaut', hutFarbe: '#e9edf2', pulli: 'astronaut', pulliFarbe: '#eef1f4' }));
  if (probe === 'astro') e.hunde = [['Mops Beige', '#d2483a'], ['Husky', '#3f6fb5'], ['Beagle', '#e0b020'], ['Labrador Gold', '#3f6fb5'], ['Chihuahua', '#d2483a'], ['Schäferhund', '#3f6fb5']].map(([v, tragenFarbe], i) => ({ ...neuerHund(v), tragen: i === 2 ? 'nichts' : 'jetpack', tragenFarbe, hut: 'astronaut', hutFarbe: '#e9edf2', pulli: 'astronaut', pulliFarbe: '#eef1f4' }));
  if (probe === 'jet') e.hunde = [['Mops Beige', '#d2483a'], ['Husky', '#3f6fb5'], ['Dackel Rotbraun', '#e0b020']].map(([v, tragenFarbe]) => ({ ...neuerHund(v), tragen: 'jetpack', tragenFarbe }));
  if (probe === 'glitzer') e.hunde = ['Mops Beige', 'Husky'].map(v => ({ ...neuerHund(v), pulli: 'regenbogen' }));
  if (probe === 'flug') e.hunde = [['Mops Beige', 'fluegel'], ['Pudel Weiß', 'schmetter'], ['Husky', 'fluegel'], ['Dackel Rotbraun', 'nichts']].map(([v, tragen]) => ({ ...neuerHund(v), tragen, tragenFarbe: '#b05fd6' }));
  if (probe === 'tiefe') e.hunde = ['Dackel Rotbraun', 'Husky', 'Golden Retriever', 'Mops Beige', 'Labrador Gold', 'Pudel Weiß'].map(v => neuerHund(v));
  if (probe === 'sprungfilm') { e.hunde = ['Labrador Gold', 'Labrador Gold', 'Labrador Gold', 'Labrador Gold', 'Labrador Gold', 'Labrador Gold'].map(v => neuerHund(v)); e.spielzeug = []; }
  if (probe === 'uniform') { e.hunde = [['Mops Beige', 'marineDE', 6], ['Labrador Gold', 'marineDE', 10], ['Husky', 'navyUS', 3], ['Border Collie', 'marineDE', 2], ['Dackel Rotbraun', 'navyUS', 10], ['Pudel Weiß', 'marineDE', 0]].map(([v, uniform, rang]) => ({ ...neuerHund(v), pulli: 'uniform', uniform, rang, hut: 'dienst' })); e.saison = false; }
  if (probe === 'uniform2') { e.hunde = [['Schäferhund', 'polizeiDE'], ['Labrador Gold', 'polizeiUS'], ['Mops Beige', 'polizeiGB'], ['Pudel Weiß', 'polizeiFR'], ['Husky', 'polizeiIT'], ['Golden Retriever', 'polizeiIT']].map(([v, uniform]) => ({ ...neuerHund(v), pulli: 'uniform', uniform, hut: 'dienst' })); e.saison = false; }
  if (probe === 'zeug') e.spielzeug = ['frisbee', 'stock', 'teddy'];
  if (probe === 'frisbee') e.spielzeug = ['frisbee'];
  if (probe === 'apport') e.spielzeug = ['ball'];
  if (probe === 'brille') { e.hunde = [['Mops Beige', 'ski'], ['Labrador Gold', 'pilot'], ['Husky', 'nerd'], ['Pudel Weiß', 'stern'], ['Golden Retriever', 'dreid'], ['Dackel Rotbraun', 'ski']].map(([v, brille]) => ({ ...neuerHund(v), brille })); e.saison = false; e.spielzeug = []; }
  if (probe === 'schlafplatz') { e.spielzeug = ['korb', 'huette']; e.hunde = ['Golden Retriever', 'Mops Beige', 'Husky'].map(v => neuerHund(v)); }
  if (probe === 'mal') { // gemaltes Muster: roter Ring um den Rumpf, blauer Fleck am Rücken, grüner Fleck über einem Auge
    const b = Buffer.alloc(256 * 128 * 4);
    const punkt = (x, y, r, g, bl) => { const i = (y * 256 + x) * 4; b[i] = bl; b[i + 1] = g; b[i + 2] = r; b[i + 3] = 255; };
    for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) {
      if (x >= 40 && x < 56) punkt(x, y, 214, 40, 40);
      if (Math.hypot(x - 90, y - 22) < 14) punkt(x, y, 40, 90, 220);
      if (Math.hypot(x - 218, y - 52) < 16) punkt(x, y, 40, 170, 80);
    }
    const muster = 'data:image/png;base64,' + nativeImage.createFromBitmap(b, { width: 256, height: 128 }).toPNG().toString('base64');
    e.hunde = ['Labrador Gold', 'Pudel Weiß', 'Husky', 'Mops Beige'].map(v => ({ ...neuerHund(v), muster }));
  }
  if (probe === 'anzug') e.hunde = [['Mops Beige', { pulli: 'smoking', pulliFarbe: '#22222a' }], ['Labrador Gold', { pulli: 'trikot', pulliFarbe: '#c62f2f' }], ['Husky', { pulli: 'smoking', pulliFarbe: '#22222a' }], ['Dackel Rotbraun', { pulli: 'trikot', pulliFarbe: '#2f7fd6' }],
    ['Golden Retriever', { pulli: 'eigen', pulliSchnitt: 'anzug', pulliAermel: 1, pulliMuster: 'rauten', pulliFarbe: '#3fae5a', pulliFarbe2: '#f6d24a', pulliBund: '#2b2b33', pulliKragen: 'fliege', pulliEmblem: 'stern', pulliEmblemFarbe: '#ffffff' }],
    ['Pudel Weiß', { pulli: 'eigen', pulliSchnitt: 'pulli', pulliAermel: 0.5, pulliMuster: 'wellen', pulliFarbe: '#7b4fd6', pulliFarbe2: '#ffffff', pulliBund: '#f6d24a', pulliEmblem: 'pfote', pulliEmblemGr: 1.6, pulliAermelArt: 'eigen', pulliAermelFarbe: '#f6d24a', pulliEmblemFarbe: '#e8508a' }]].map(([v, o]) => ({ ...neuerHund(v), ...o }));
  if (probe === 'lid') e.hunde = ['Mops Beige', 'Husky', 'Golden Retriever', 'Pudel Weiß'].map(v => neuerHund(v));
  if (probe === 'rassen') e.hunde = ['Schäferhund', 'Pudel Schwarz', 'Husky', 'Dalmatiner', 'Shiba', 'Golden Retriever'].map(v => neuerHund(v));
  if (probe === 'rassen2') e.hunde = ['Zwergspitz', 'Border Collie', 'Pudel Weiß', 'Pudel Apricot', { v: 'Mops Beige', figur: 0.5 }, { v: 'Labrador Gold', figur: 0.5 }].map(v => (typeof v === 'string' ? neuerHund(v) : { ...neuerHund(v.v), ...v }));
  if (probe === 'name') e.hunde = e.hunde.map((h, i) => ({ ...h, name: ['Mopsi', 'Bella', 'Emma', 'Paul', 'Lotte', 'Fritz'][i] }));
}
function speichere() {
  if (fotoZiel) return;
  try {
    fs.mkdirSync(path.dirname(datei()), { recursive: true });
    fs.writeFileSync(datei(), JSON.stringify({ zufall: zufall(), huetteHund: e.huetteHund || '', nick: nick(), naepfe: e.naepfe || [], weg: e.weg, groesse: e.groesse, autostart: e.autostart, stupsen: !!e.stupsen, laut: e.laut, stunde: e.stunde !== false, saison: e.saison !== false, wuensche: e.wuensche !== false, spuren: e.spuren !== false, updates: e.updates !== false, spielzeug: e.spielzeug, sprache: e.sprache, dingOrt: e.dingOrt || {}, termine: e.termine !== false, mausLust: e.mausLust, tagesform: e.tagesform !== false, pauseMin: e.pauseMin, erinnerungen: e.erinnerungen, hunde: e.hunde }, null, 2));
  } catch { /* Einstellungen sind nicht lebenswichtig */ }
}

// Fensterlage: unten auf der Taskleiste (schmaler Streifen) oder über der ganzen Arbeitsfläche.
// Ein Fenster über alle Bildschirme hinweg; jeder Bildschirm bringt seine eigene Bodenlinie (Oberkante der Taskleiste) mit.
// Werbevideos im Hochformat (--film): je Szene eigene Hunde, Kleidung und Spielzeug; den Ablauf spielt die Bühne
const FILM = [
  { hunde: [['Mops Beige', { name: 'Mopsi' }], ['Corgi', { name: 'Keks', schleife: 'hals' }]], zeug: [] },
  { hunde: [['Labrador Gold', { name: 'Balu', schild: 'herz' }], ['Dackel Rotbraun', { name: 'Waldi' }]], zeug: ['napf', 'wasser'] },
  { hunde: [['Husky', { tragenFarbe: '#3f6fb5' }], ['Mops Beige', { tragenFarbe: '#d2483a' }]].map(([v, o]) => [v, { ...o, tragen: 'jetpack', hut: 'astronaut', hutFarbe: '#e9edf2', pulli: 'astronaut', pulliFarbe: '#eef1f4' }]), zeug: [] },
  { hunde: [['Golden Retriever', { name: 'Sunny' }], ['Beagle', {}]], zeug: ['ball'] },
  { hunde: [['Pudel Weiß', { schleife: 'kopf' }], ['Shiba', {}]], zeug: [] },
  { hunde: [['Golden Retriever', {}], ['Mops Beige', { welpe: 1 }]], zeug: ['huette'] },
  { hunde: [['Dackel Rotbraun', {}], ['Schäferhund', {}]].map(([v, o]) => [v, { ...o, hut: 'tracht', hutFarbe: '#3d5a35', pulli: 'tracht', pulliFarbe: '#7a5230' }]), zeug: [] },
  { hunde: [['Bulldogge Schecke', {}], ['Border Collie', {}]], zeug: ['seil'] },
  { hunde: [['Mops Beige', { welpe: 1 }], ['Labrador Gold', { welpe: 1 }], ['Husky', { welpe: 1 }]], zeug: ['teddy'] },
  { hunde: [['Pudel Weiß', { pulli: 'smoking', pulliFarbe: '#22222a', hut: 'zylinder' }], ['Mops Beige', { pulli: 'hawaii', hut: 'stroh' }]], zeug: [] },
  { hunde: [['Mops Beige', { tragen: 'fluegel', tragenFarbe: '#ffffff' }], ['Pudel Weiß', { tragen: 'schmetter', tragenFarbe: '#b05fd6' }]], zeug: [] },
  { hunde: [['Husky', { pulli: 'weihnacht' }], ['Corgi', { pulli: 'ringel' }]], zeug: ['knochen'], winter: true },
];
let filmDaten = null;
function rahmen() {
  if (probe === 'film') { // schmales hohes Fenster: 9:16, die Hunde stehen auf der Tischplatte des Hintergrundbilds
    const wa = screen.getPrimaryDisplay().workArea, h = Math.min(1080, wa.height), b = Math.round(h * 9 / 16);
    return { x: wa.x + Math.round((wa.width - b) / 2), y: wa.y + wa.height - h, width: b, height: h, mitte: b / 2, flaechen: [{ x0: 0, x1: b, boden: Math.round(h * (Number(schalter('boden')) || 0.172)), hoehe: h }] };
  }
  if (probe === 'demo') { // festes kleines Fenster fürs Demovideo
    const wa = screen.getPrimaryDisplay().workArea, b = 1280, h = 480;
    return { x: wa.x + Math.round((wa.width - b) / 2), y: wa.y + wa.height - h, width: b, height: h, mitte: b / 2, flaechen: [{ x0: 0, x1: b, boden: 44, hoehe: h }] };
  }
  const alle = screen.getAllDisplays().map(d => {
    const b = d.bounds, wa = d.workArea, unten = wa.y + wa.height;
    return { b, wa, unten, rand: unten < b.y + b.height ? 14 : 4 }; // die Pfoten ragen ein Stück in die Taskleiste
  });
  const x0 = Math.min(...alle.map(a => a.b.x)), x1 = Math.max(...alle.map(a => a.b.x + a.b.width));
  const ganzUnten = Math.max(...alle.map(a => a.unten + a.rand));
  const streifen = Math.round(e.groesse * 5.2); // hoch genug zum Hochheben und Werfen, ohne das Fenster je zu vergrößern
  // Das Fenster reicht immer über den ganzen Bildschirm, damit sich Hunde und Spielzeug auch im Taskleisten-Modus überallhin ziehen lassen; der Laufweg entscheidet nur, wo sie von selbst laufen.
  const oben = probe && probe !== 'desktop' && e.weg !== 'frei' ? Math.min(...alle.map(a => a.unten)) - streifen : Math.min(...alle.map(a => a.wa.y));
  const haupt = screen.getPrimaryDisplay().bounds;
  return {
    x: x0, y: oben, width: x1 - x0, height: ganzUnten - oben,
    mitte: haupt.x + haupt.width / 2 - x0,
    flaechen: alle.map(a => ({ x0: a.b.x - x0, x1: a.b.x + a.b.width - x0, boden: ganzUnten - a.unten, hoehe: a.wa.height })),
  };
}
const nurLage = ({ x, y, width, height }) => ({ x, y, width, height });
const fuerBuehne = () => { const r = rahmen(); ordneNaepfe(); if (probe === 'film' && !filmDaten) filmDaten = { nr: filmNr, takt: (() => { try { return JSON.parse(fs.readFileSync(schalter('takt'), 'utf8')); } catch { return null; } })(), bild: filmBild && fs.existsSync(filmBild) ? 'data:image/jpeg;base64,' + fs.readFileSync(filmBild).toString('base64') : '' }; return { film: filmDaten, gast, huetteHund: e.huetteHund || '', nick: nick(), naepfe: e.naepfe, weg: e.weg, groesse: e.groesse, hunde: e.hunde, spielzeug: e.spielzeug, dingOrt: e.dingOrt || {}, stupsen: !!e.stupsen, stunde: e.stunde !== false, saison: e.saison !== false, wuensche: e.wuensche !== false, spuren: e.spuren !== false, updates: e.updates !== false, laut: fotoZiel ? (probe === 'bell' ? 0.01 : 0) : Math.max(0, Math.min(1, Number(e.laut ?? 0.4) || 0)), flaechen: r.flaechen, mitte: r.mitte, probe, mausLust: e.mausLust, tagesform: e.tagesform !== false, pauseMin: e.pauseMin, erinnerungen: e.erinnerungen, en: englisch() }; };

// Setzt die Fensterlage nur, wenn sie sich wirklich geändert hat: wiederholtes Setzen derselben Lage kann das Fenster bei
// mehreren Bildschirmen mit verschiedener Skalierung um einige Bildpunkte verschieben – dann stünden alle Hunde höher.
let lageAlt = '';
function setzeLage() {
  const l = nurLage(rahmen()), k = JSON.stringify(l);
  // Windows verkleinert das Fenster manchmal von sich aus (Bildschirm aus und an, Fernsitzung, anderes Vollbild): deshalb zählt die wirkliche Lage, nicht die gemerkte
  const ist = fenster.getBounds(), passt = Math.abs(ist.x - l.x) < 3 && Math.abs(ist.y - l.y) < 3 && Math.abs(ist.width - l.width) < 3 && Math.abs(ist.height - l.height) < 3;
  if (k === lageAlt && passt) return;
  lageAlt = k; fenster.setBounds(l);
}
function legeFenster() {
  if (!fenster) return;
  setzeLage();
  fenster.webContents.send('einstellungen', fuerBuehne());
}
// Näpfe: mehrere je Art, jeder mit Platz und Besitzer (leer = für alle). Der Schalter „Futternapf/Wassernapf“ bestimmt, ob es welche gibt.
function ordneNaepfe() {
  const gesehen = new Set();
  let l = (Array.isArray(e.naepfe) ? e.naepfe : []).filter(n => n && ['napf', 'wasser', 'huette'].includes(n.art) && typeof n.id === 'string' && n.id && !gesehen.has(n.id) && gesehen.add(n.id)).slice(0, 16)
    .map(n => ({ id: n.id.slice(0, 24), art: n.art, x: Number.isFinite(n.x) ? Math.max(-0.5, Math.min(0.5, n.x)) : null, farbe: /^#[0-9a-f]{6}$/i.test(n.farbe || '') ? n.farbe.toLowerCase() : '', hund: (e.hunde || []).some(h => h.id === n.hund) ? n.hund : '' }));
  // Näpfe und Hütten: je Art beliebig viele, an den Schalter der Art gekoppelt
  for (const art of ['napf', 'wasser', 'huette']) {
    if (!(e.spielzeug || []).includes(art)) l = l.filter(n => n.art !== art);
    else if (!l.some(n => n.art === art)) l.push({ id: art + '1', art, x: e.dingOrt && Number.isFinite(e.dingOrt[art]) ? e.dingOrt[art] : null, hund: art === 'huette' && (e.hunde || []).some(h => h.id === e.huetteHund) ? e.huetteHund : '' });
  }
  e.huetteHund = ''; // aus 0.5.26: die Zuweisung steht jetzt an der Hütte selbst
  if (probe === 'napf' && e.hunde && e.hunde[0]) { const h1 = l.find(n => n.art === 'huette'); if (h1) h1.hund = e.hunde[0].id; }
  if (probe === 'napf' && !l.some(n => n.id === 'p2') && (e.hunde || []).length > 1) { l[0].hund = e.hunde[0].id; l[0].farbe = '#7a4fb5'; l.splice(1, 0, { id: 'p2', art: 'napf', x: null, hund: '', farbe: '#3aa26b' }); l[l.length - 1].hund = e.hunde[1].id; }
  e.naepfe = l;
}
function aendere(teil) {
  Object.assign(e, teil);
  ordneNaepfe();
  speichere();
  legeFenster();
  baueMenue();
}
// Die einzelne exe entpackt sich beim Start; im Autostart muss die exe selbst stehen, nicht die entpackte Kopie.
function setzeAutostart(an) {
  try { app.setLoginItemSettings({ openAtLogin: false, name: 'electron.app.Desktophunde' }); } catch { /* kein alter Eintrag */ } // Eintrag unter dem früheren Namen
  app.setLoginItemSettings({ openAtLogin: !!an, path: process.env.PORTABLE_EXECUTABLE_FILE || process.execPath });
}
function setzeSpielzeug(liste) {
  aendere({ spielzeug: SPIELZEUG.filter(a => liste.includes(a)) });
  if (einrichtFenster) einrichtFenster.webContents.send('spielzeug', e.spielzeug);
}
// Selbstaktualisierung über den Store WEBITapk: Fassung abfragen, laden, prüfen, exe tauschen, neu starten
const GITHUB = 'https://github.com/grrrr-gor/DesktopDogs';
const mitUpdate = () => fs.existsSync(path.join(__dirname, 'konfig.json')); // die öffentliche Fassung hat keinen Update-Dienst
let updater = null, updateLaeuft = false;
async function pruefeUpdate(vonHand) {
  if (fotoZiel || probe || updateLaeuft || !app.isPackaged) return;
  if (!vonHand && e.updates === false) return;
  if (!mitUpdate()) { // öffentliche Fassung ohne Update-Dienst
    if (vonHand) {
      const wahl = await dialog.showMessageBox({ type: 'info', title: 'DesktopDogs', noLink: true, cancelId: 1, defaultId: 0,
        message: tx('Fassung ' + app.getVersion(), 'Version ' + app.getVersion()),
        detail: tx('Diese Fassung aktualisiert sich nicht selbst. Neue Fassungen gibt es auf GitHub:\n' + GITHUB, 'This build does not update itself. New versions are published on GitHub:\n' + GITHUB),
        buttons: [tx('GitHub öffnen', 'Open GitHub'), tx('Schließen', 'Close')] });
      if (wahl.response === 0) shell.openExternal(GITHUB);
    }
    return;
  }
  try {
    if (!updater) { const k = JSON.parse(fs.readFileSync(path.join(__dirname, 'konfig.json'), 'utf8')); updater = require('./webit-update')({ paket: 'de.webit.desktophunde', version: app.getVersion(), adresse: k.adresse, lesen: k.lesen }); }
    const neu = await updater.pruefe();
    if (!neu) { if (vonHand && tray) tray.displayBalloon({ title: 'DesktopDogs', content: tx('Du hast die neueste Fassung (' + app.getVersion() + ').', 'You have the latest version (' + app.getVersion() + ').') }); return; }
    updateLaeuft = true;
    if (tray) tray.displayBalloon({ title: 'DesktopDogs', content: tx('Fassung ' + neu.versionName + ' wird geladen …', 'Downloading version ' + neu.versionName + ' …') });
    await updater.installiere(neu);
    updater.neustart(app);
  } catch (err) { updateLaeuft = false; if (vonHand && tray) tray.displayBalloon({ title: 'DesktopDogs', content: tx('Update nicht möglich: ', 'Update failed: ') + (err.message || err) }); }
}
// Verstecken von Hand: blendet Hunde und Spielzeug aus, bis man sie über das Symbol in der Taskleiste oder Strg+Alt+H wieder holt
let versteckMan = false;
function verstecke(an) {
  versteckMan = an;
  if (fenster && !fotoZiel) { if (an) fenster.hide(); else if (!versteckt) fenster.showInactive(); }
  if (an && tray) tray.displayBalloon({ title: 'DesktopDogs', content: tx('Die Hunde sind versteckt. Zurückholen: Symbol in der Taskleiste oder Strg+Alt+H.', 'The dogs are hidden. Bring them back: tray icon or Ctrl+Alt+H.') });
  baueMenue();
}
function rufen() { if (versteckMan) verstecke(false); if (fenster) fenster.webContents.send('rufen'); }

function oeffneEinrichten(hundId) {
  wahl = typeof hundId === 'string' ? hundId : '';
  if (einrichtFenster) { if (wahl) einrichtFenster.webContents.send('wahl', wahl); return einrichtFenster.focus(); }
  // Lage: neben dem Mauspfeil, aber ganz auf dem Bildschirm
  const p = screen.getCursorScreenPoint(), wa = screen.getDisplayNearestPoint(p).workArea, b = 700, h = Math.min(600, wa.height - 24);
  einrichtFenster = new BrowserWindow({
    width: b, height: h, x: Math.max(wa.x + 8, Math.min(p.x - b / 2, wa.x + wa.width - b - 8)), y: Math.max(wa.y + 8, Math.min(p.y - h - 30, wa.y + wa.height - h - 8)),
    frame: false, resizable: true, minWidth: b, maxWidth: b, minHeight: h, maxHeight: h, maximizable: false, fullscreenable: false, alwaysOnTop: true, title: 'DesktopDogs', // „resizable“ bleibt an, sonst rundet Windows 11 die Ecken nicht; die feste Größe halten Mindest- und Höchstmaß
    icon: path.join(__dirname, 'app', 'symbol.png'), backgroundColor: '#00000000', backgroundMaterial: 'acrylic', roundedCorners: true, // Acryl: der Desktop scheint verschwommen durch (Windows 11)
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  einrichtFenster.setAlwaysOnTop(true, 'screen-saver');
  einrichtFenster.loadFile(path.join(__dirname, 'app', 'einrichten.html'));
  einrichtFenster.on('closed', () => { einrichtFenster = null; });
}
// Zufallshund: kommt etwa alle „alleMin“ Minuten durch eine Tür, bleibt „bleibMin“ Minuten und geht wieder. Er wird nie gespeichert.
const GAST_ALLE = [5, 10, 20, 30, 60, 120], GAST_BLEIB = [1, 2, 5, 10, 20, 30];
const zufall = () => { const z = e.zufall && typeof e.zufall === 'object' ? e.zufall : {}; return { an: !!z.an, alleMin: GAST_ALLE.includes(z.alleMin) ? z.alleMin : 30, bleibMin: GAST_BLEIB.includes(z.bleibMin) ? z.bleibMin : 5 }; };
let gast = null, gastBis = 0, gastNaechst = 0, gastGeht = 0;
const wuerfle = l => l[Math.floor(Math.random() * l.length)];
function neuerGast() {
  const farbe = () => wuerfle(['#d9463e', '#3f8fd6', '#3aa26b', '#f2b632', '#7a4fb5', '#e56fa5', '#2ec4b6', '#e8833a']);
  const h = { ...neuerHund(wuerfle(Object.keys(VORLAGEN))), name: wuerfle(['Bello', 'Luna', 'Rocky', 'Emma', 'Balu', 'Nala', 'Fips', 'Kira', 'Paul', 'Lotte', 'Oskar', 'Frieda', 'Max', 'Bonnie', 'Sammy', 'Wilma']), band: farbe(), schild: wuerfle(['knochen', 'herz', 'stern', 'rund']) };
  if (Math.random() < 0.35) h.schleife = wuerfle(['kopf', 'hals', 'ohr']);
  if (Math.random() < 0.4) { h.pulli = wuerfle(['jacke', 'ringel', 'hawaii', 'smoking', 'weihnacht']); h.pulliFarbe = farbe(); }
  if (Math.random() < 0.3) h.hut = wuerfle(['stroh', 'zylinder', 'propeller']);
  if (Math.random() < 0.25) h.welpe = 0.8;
  const r = saeubere(h); r.id = 'gast' + Date.now().toString(36); r.gast = true;
  return r;
}
function gastKommt() {
  if (gast || !fenster) return;
  gast = neuerGast(); gastBis = Date.now() + (probe === 'gast' ? 9000 : zufall().bleibMin * 60000); gastGeht = 0;
  fenster.webContents.send('einstellungen', fuerBuehne());
}
function gastTakt() {
  const z = zufall(), nun = Date.now();
  if (gast) {
    if (!gastGeht && (nun >= gastBis || !z.an && probe !== 'gast' && !gastJetzt)) { gastGeht = nun; if (fenster) fenster.webContents.send('gastGeh'); }
    else if (gastGeht && nun - gastGeht > 45000) gastWeg(); // die Bühne hat sich nicht gemeldet
    return;
  }
  if (probe === 'gast') return gastKommt(); // Prüflauf: kommt sofort, geht nach neun Sekunden, kommt wieder
  if (!z.an) { gastNaechst = 0; return; }
  if (!gastNaechst) gastNaechst = nun + z.alleMin * 60000 * (0.6 + Math.random() * 0.8);
  if (nun >= gastNaechst && !versteckt && !fotoZiel) gastKommt();
}
let gastJetzt = false;
function gastWeg() { if (!gast) return; gast = null; gastGeht = 0; gastNaechst = 0; gastJetzt = false; if (fenster) fenster.webContents.send('einstellungen', fuerBuehne()); }
ipcMain.on('gastWeg', ev => { if (fenster && ev.sender === fenster.webContents) gastWeg(); });
setInterval(gastTakt, 5000);
if (probe === 'gast' && schalter('adoptiere')) setTimeout(adoptiere, 7000); // Prüflauf: der Gast wird nach sieben Sekunden adoptiert
// Kopfnicken zur Musik: Stärke des Nickens, Empfindlichkeit (ab welchem Pegel ein Schlag zählt), Frequenzbereich in Hz
const nick = () => {
  const n = e.nick && typeof e.nick === 'object' ? e.nick : {}, z = (w, v, a, b) => (Number.isFinite(+w) ? Math.max(a, Math.min(b, +w)) : v);
  const von = Math.round(z(n.von, 20, 0, 400)), bis = Math.round(Math.max(von + 20, z(n.bis, 110, 40, 1000)));
  return { staerke: z(n.staerke, 1, 0, 2.5), empf: z(n.empf, 1, 0.1, 10), von, bis };
};
const sendeBass = () => { const n = nick(); try { if (helfer) helfer.stdin.write('bass ' + n.von + ' ' + n.bis + '\n'); } catch { /* Helfer gerade weg */ } };
const systemStand = () => ({ zufall: zufall(), gastAlle: GAST_ALLE, gastBleib: GAST_BLEIB, nick: nick(), mitUpdate: mitUpdate(), spielzeug: e.spielzeug, weg: e.weg, groesse: e.groesse, autostart: e.autostart, stupsen: !!e.stupsen, stunde: e.stunde !== false, saison: e.saison !== false, wuensche: e.wuensche !== false, spuren: e.spuren !== false, updates: e.updates !== false, laut: Number(e.laut ?? 0.4) || 0, mausLust: e.mausLust, tagesform: e.tagesform !== false, pauseMin: e.pauseMin, erinnerungen: e.erinnerungen, groessen: GROESSEN.map(([w, de, en]) => [w, tx(de, en)]), wahl, sprache: englisch() ? 'en' : 'de', sprachWahl: e.sprache, termine: e.termine !== false, deskCalendar: deskDa() });

function baueMenue() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: tx('Hunde einrichten …', 'Set up dogs …'), click: () => oeffneEinrichten() },
    { label: versteckMan ? tx('Hunde wieder zeigen', 'Show the dogs again') : tx('Hunde verstecken', 'Hide the dogs'), click: () => verstecke(!versteckMan) },
    { label: mitUpdate() ? tx('Nach Updates suchen (Fassung ' + app.getVersion() + ')', 'Check for updates (version ' + app.getVersion() + ')') : tx('Neue Fassungen auf GitHub … (Fassung ' + app.getVersion() + ')', 'New versions on GitHub … (version ' + app.getVersion() + ')'), click: () => pruefeUpdate(true) },
    { label: tx('Leckerli werfen (Strg+Alt+L)', 'Throw a treat (Ctrl+Alt+L)'), click: () => leckerli() },
    { type: 'separator' },
    { label: tx('Laufweg', 'Walking area'), submenu: [
      { label: tx('Auf der Taskleiste', 'On the taskbar'), type: 'radio', checked: e.weg !== 'frei', click: () => aendere({ weg: 'leiste' }) },
      { label: tx('Über den ganzen Desktop', 'Across the whole desktop'), type: 'radio', checked: e.weg === 'frei', click: () => aendere({ weg: 'frei' }) }] },
    { label: tx('Größe', 'Size'), submenu: GROESSEN.map(([wert, name, en]) => ({ label: tx(name, en), type: 'radio', checked: e.groesse === wert, click: () => aendere({ groesse: wert }) })) },
    { label: tx('Spielzeug und Näpfe', 'Toys and bowls'), submenu: SPIELZEUG.map(a => ({ label: tx(...DINGNAMEN[a]), type: 'checkbox', checked: e.spielzeug.includes(a),
      click: m => setzeSpielzeug(m.checked ? [...e.spielzeug, a] : e.spielzeug.filter(x => x !== a)) })) },
    { label: tx('Herbeirufen', 'Call the dogs'), accelerator: 'Ctrl+Alt+H', click: rufen },
    { type: 'separator' },
    { label: tx('Mit Windows starten', 'Start with Windows'), type: 'checkbox', checked: e.autostart, click: m => { setzeAutostart(m.checked); aendere({ autostart: m.checked }); } },
    { label: tx('Beenden', 'Quit'), click: () => app.quit() },
  ]));
}

// ---------- Desktop-Helfer: Fensterkanten, Vollbild, Tonpegel, Mitteilungen ----------
let helfer = null, vollbildZahl = 0, versteckt = false, cpuAlt = null, last = 0, zeigerAlt = null, zeigerStill = 0, tippt = false;
// ---------- Termine aus DeskCalendar ----------
// DeskCalendar legt seine anstehenden Erinnerungen in am-storage.json ab (local.deskErinnerungen: Titel, Zeitpunkt, Vorlaufzeiten in Minuten).
// Die Datei wird nur gelesen. Ist eine Erinnerung fällig, bellt ein Hund und zeigt den Titel, bis er gekrault wird.
const DESK_DATEI = schalter('deskdatei') || path.join(app.getPath('appData'), 'DeskCalendar', 'am-storage.json');
const deskDa = () => { try { return fs.existsSync(DESK_DATEI); } catch { return false; } };
let deskStand = 0, deskListe = [], deskZuletzt = Date.now();
const deskGemeldet = new Set();
function pruefeTermine() {
  if (e.termine === false || !fenster) return;
  try {
    const st = fs.statSync(DESK_DATEI);
    if (st.mtimeMs !== deskStand) {
      const d = JSON.parse(fs.readFileSync(DESK_DATEI, 'utf8')), l = d && d.local && d.local.deskErinnerungen;
      // Erinnerungen des Kalenders und dazu die gespiegelten Notizen mit Fälligkeit (dort liegen die meisten Termine); doppelte nur einmal
      const n = d && d.local && d.local.tmNotesMirror, gesehen = new Set();
      deskListe = [...(Array.isArray(l) ? l : []), ...(Array.isArray(n) ? n.filter(t => t && t.alarm !== false).map(t => ({ id: 'n' + t.id, title: t.title, deadline: /^\d{4}-\d{2}-\d{2}$/.test(t.deadline) ? t.deadline + 'T09:00' : t.deadline, reminders: [{ min: 0 }] })) : [])]
        .filter(t => t && typeof t === 'object' && t.deadline && !gesehen.has(t.deadline + '|' + t.title) && gesehen.add(t.deadline + '|' + t.title)).slice(0, 300);
      deskStand = st.mtimeMs;
    }
  } catch { return; } // nicht installiert oder gerade im Schreiben: beim nächsten Takt wieder
  const jetzt = Date.now();
  for (const t of deskListe) {
    const ende = Date.parse(t.deadline); if (!isFinite(ende)) continue;
    const vor = Array.isArray(t.reminders) && t.reminders.length ? t.reminders.map(r => Math.max(0, Number(r && r.min) || 0)) : [0];
    for (const m of new Set(vor)) {
      const wann = ende - m * 60000, key = t.deadline + '|' + t.title + '|' + m;
      if (wann <= deskZuletzt || wann > jetzt || deskGemeldet.has(key)) continue;
      deskGemeldet.add(key);
      const uhr = new Date(ende).toLocaleTimeString(englisch() ? 'en-GB' : 'de-DE', { hour: '2-digit', minute: '2-digit' });
      const frist = m >= 1440 ? tx('morgen ', 'tomorrow ') : '';
      fenster.webContents.send('trick', { art: 'termin', text: (m >= 2880 ? new Date(ende).toLocaleDateString(englisch() ? 'en-GB' : 'de-DE', { day: '2-digit', month: '2-digit' }) + ' ' : frist) + uhr + ' · ' + String(t.title || tx('Termin', 'Appointment')).slice(0, 80) });
    }
  }
  deskZuletzt = jetzt;
}
function starteHelfer() {
  try {
    const ziel = path.join(app.getPath('userData'), 'desktop-helfer.ps1');
    fs.mkdirSync(path.dirname(ziel), { recursive: true });
    fs.writeFileSync(ziel, fs.readFileSync(path.join(__dirname, 'desktop-helfer.ps1')));
    helfer = require('child_process').spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ziel, String(process.pid)], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    let rest = '';
    helfer.stdout.on('data', d => { rest += d; let i; while ((i = rest.indexOf('\n')) >= 0) { try { liesHelfer(rest.slice(0, i).trim()); } catch { /* eine kaputte Zeile schadet nicht */ } rest = rest.slice(i + 1); } });
    helfer.on('exit', () => { helfer = null; });
    helfer.on('error', () => { helfer = null; });
    helfer.stdin.on('error', () => {});
    sendeBass();
  } catch { helfer = null; }
}
function liesHelfer(zeile) {
  if (fenster && /^b=[0-9.]+$/.test(zeile)) { if (einrichtFenster && !einrichtFenster.isDestroyed()) einrichtFenster.webContents.send('bassPegel', +zeile.slice(2) || 0); return void fenster.webContents.send('desktop', { bass: +zeile.slice(2) || 0 }); } // Stärke der tiefen Töne, rund 25-mal je Sekunde
  if (!fenster || !/^(p=[^|]*\|)?v=/.test(zeile)) return;
  const teile = Object.fromEntries(zeile.split('|').map(a => { const i = a.indexOf('='); return [a.slice(0, i), a.slice(i + 1)]; }));
  // Vollbild (Film, Spiel): Hunde verstecken, danach wieder zeigen
  vollbildZahl = teile.v === '1' ? vollbildZahl + 1 : 0;
  if (!fotoZiel) {
    if (vollbildZahl >= 3 && !versteckt) { versteckt = true; fenster.hide(); }
    if (vollbildZahl === 0 && versteckt) { versteckt = false; if (!versteckMan) fenster.showInactive(); }
  }
  const b = fenster.getBounds();
  const fen = (teile.w || '').split(';').filter(Boolean).map(a => {
    const [id, x, y, w, h, gross, vorn] = a.split(',');
    const r = screen.screenToDipRect(null, { x: +x, y: +y, width: +w, height: +h });
    return { id, x: r.x - b.x, y: r.y - b.y, w: r.width, h: r.height, gross: gross === '1', vorn: vorn === '1' };
  });
  // Begehbare Kanten: Oberkante jedes Fensters, soweit kein davorliegendes Fenster den Platz darüber verdeckt
  const kanten = [];
  fen.forEach((f, i) => {
    if (f.gross || f.y < 60) return;
    let st = [[f.x, f.x + f.w]];
    for (let j = 0; j < i; j++) {
      const o = fen[j];
      if (o.y > f.y - 6 || o.y + o.h < f.y - 6) continue;
      st = st.flatMap(([a, c]) => (o.x >= c || o.x + o.w <= a ? [[a, c]] : [[a, Math.min(c, o.x)], [Math.max(a, o.x + o.w), c]].filter(([p, q]) => q - p > 1)));
    }
    st.forEach(([a, c], n) => { if (c - a > 160) kanten.push({ id: f.id + ':' + n, fenster: f.id, x0: Math.round(a), x1: Math.round(c), y: Math.round(f.y) }); });
  });
  let papierkorb = null;
  if (teile.p) { const [px, py, voll] = teile.p.split(',').map(Number), o = screen.screenToDipPoint({ x: px, y: py }); papierkorb = { x: o.x - b.x + 38, y: o.y - b.y + 34, voll: voll === 1 }; }
  const v = fen.find(f => f.vorn);
  fenster.webContents.send('desktop', { papierkorb, kanten, ton: +teile.a || 0, mitteilung: teile.n === '1', last, tippt, vorn: v ? { x: v.x + v.w / 2, y: v.y + v.h / 2 } : null });
}
function stupse(id, dx) {
  if (!e.stupsen || !helfer || !/^\d+$/.test(String(id))) return;
  const schritt = Math.sign(dx) * 3, mal = Math.min(12, Math.round(Math.abs(dx) / 3));
  for (let i = 0; i < mal; i++) setTimeout(() => { if (helfer) helfer.stdin.write('schieb ' + id + ' ' + schritt + ' 0\n'); }, i * 28);
}

function start() {
  lade();
  if (!fotoZiel) wendeBefehleAn(process.argv, process.cwd(), false);
  // Termine aus DeskCalendar: im Prüflauf nur mit eigener Datei (--deskdatei), nie mit der echten
  if (!fotoZiel || (probe === 'termin' && schalter('deskdatei'))) { deskZuletzt = Date.now() - (fotoZiel ? 3600000 : 0); setInterval(pruefeTermine, fotoZiel ? 1500 : 20000); }
  fenster = new BrowserWindow({
    ...nurLage(rahmen()), show: false, frame: false, transparent: true, backgroundColor: '#00000000',
    resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false,
    focusable: false, skipTaskbar: true, hasShadow: false, alwaysOnTop: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false },
  });
  lageAlt = JSON.stringify(nurLage(rahmen()));
  fenster.setAlwaysOnTop(true, 'screen-saver');
  fenster.setIgnoreMouseEvents(true);
  fenster.loadFile(path.join(__dirname, 'app', 'index.html'));
  fenster.once('ready-to-show', () => fenster.showInactive());
  fenster.on('closed', () => { fenster = null; app.quit(); });
  // Sicherheitsnetz: stürzt die Bühne ab, darf das Fenster keine Klicks mehr abfangen.
  fenster.webContents.on('render-process-gone', () => { fenster.setIgnoreMouseEvents(true); fenster.reload(); });

  // Das Fenster lässt Klicks durch, deshalb kommt der Mauspfeil per Abfrage (samt Leerlaufzeit fürs Einschlafen).
  const takt = setInterval(() => {
    if (!fenster) return clearInterval(takt);
    const p = screen.getCursorScreenPoint(), b = fenster.getBounds();
    // Eingaben bei stehendem Mauspfeil heißen: es wird getippt
    const ruhe = powerMonitor.getSystemIdleTime();
    zeigerStill = zeigerAlt && zeigerAlt.x === p.x && zeigerAlt.y === p.y ? zeigerStill + 0.033 : 0; zeigerAlt = p;
    tippt = ruhe < 1 && zeigerStill > 1.5;
    fenster.webContents.send('maus', { x: p.x - b.x, y: p.y - b.y, ruhe });
  }, 33);

  if (!fotoZiel || probe === 'desktop') starteHelfer();
  // Auslastung des Rechners, alle zwei Sekunden
  setInterval(() => {
    const jetzt = require('os').cpus().reduce((a, c) => { const z = c.times; a.frei += z.idle; a.alles += z.idle + z.user + z.sys + z.irq + z.nice; return a; }, { frei: 0, alles: 0 });
    if (cpuAlt && jetzt.alles > cpuAlt.alles) last = 1 - (jetzt.frei - cpuAlt.frei) / (jetzt.alles - cpuAlt.alles);
    cpuAlt = jetzt;
  }, 2000);
  screen.on('display-metrics-changed', legeFenster);
  screen.on('display-added', legeFenster);
  setInterval(() => { if (fenster && !hochgehoben) setzeLage(); }, 4000); // hält das Fenster über alle Bildschirme gespannt
  screen.on('display-removed', legeFenster);

  if (!fotoZiel) {
    const symbolDatei = path.join(__dirname, 'app', 'symbol.png');
    const bild = fs.existsSync(symbolDatei) ? nativeImage.createFromPath(symbolDatei).resize({ width: 32, height: 32 }) : nativeImage.createEmpty();
    tray = new Tray(bild);
    tray.setToolTip('DesktopDogs');
    if (app.isPackaged && !fotoZiel && !eigenerDatenordner) { // Umstieg vom früheren Namen: Autostart neu eintragen, alte Laufzeitkopie wegräumen
      try { if (e.autostart) setzeAutostart(true); } catch { /* bleibt, wie es ist */ }
      try { if (process.env.LOCALAPPDATA) require('original-fs').rmSync(path.join(process.env.LOCALAPPDATA, 'Desktophunde'), { recursive: true, force: true }); } catch { /* läuft noch oder fehlt */ }
    }
    tray.on('click', () => tray.popUpContextMenu());
    tray.on('double-click', () => oeffneEinrichten());
    baueMenue();
    globalShortcut.register('Ctrl+Alt+H', rufen);
    globalShortcut.register('Ctrl+Alt+L', () => leckerli());
    setTimeout(() => pruefeUpdate(false), 30000); setInterval(() => pruefeUpdate(false), 6 * 3600 * 1000);
  } else {
    if (probe.startsWith('einrichten')) { oeffneEinrichten(); { const wa = screen.getPrimaryDisplay().workArea; einrichtFenster.setPosition(wa.x + 30, wa.y + 30); einrichtFenster.webContents.setBackgroundThrottling(false); einrichtFenster.setIgnoreMouseEvents(true); einrichtFenster.setFocusable(false); einrichtFenster.blur(); } const reiter = probe.split(':')[1]; if (reiter) einrichtFenster.webContents.once('did-finish-load', () => setTimeout(() => einrichtFenster.webContents.executeJavaScript('document.querySelector(\'[data-tab="' + reiter + '"]\').click();' + (probe.split(':')[2] ? 'for (const el of document.querySelectorAll("*")) el.scrollTop = 1e5;' : '')), 1500)); }
    if (probe === 'napfmenue') setTimeout(() => { e.spielzeug = [...new Set([...e.spielzeug, 'napf'])]; ordneNaepfe(); e.naepfe[0].hund = e.hunde[0].id; e.naepfe[0].farbe = '#7a4fb5'; oeffneNapfMenue(e.naepfe[0].id, 0.5); }, 3000);
    if (probe === 'trick') setTimeout(() => { launen = { [e.hunde[0].id]: { hunger: 0.8, durst: 0.3, lust: 1, muede: 0.55 } }; oeffneTricks(e.hunde[0].id); }, 3000);
    if (filmZiel) return void fenster.webContents.once('did-finish-load', nimmFilm);
    if (demoZiel) return void fenster.webContents.once('did-finish-load', nimmAuf);
    setTimeout(async () => {
      // Prüffoto: nur der Bereich um die Mitte des Hauptbildschirms, dort stehen die Hunde
      const r = rahmen(), breit = probe === 'alle' ? 3400 : probe === 'desktop' ? 9000 : 1800, links = Math.max(0, Math.round(r.mitte - breit / 2));
      const aufnahme = probe.startsWith('einrichten') ? await einrichtFenster.webContents.capturePage() : probe === 'trick' && trickFenster ? await trickFenster.webContents.capturePage() : probe === 'napfmenue' && napfFenster ? await napfFenster.webContents.capturePage()
        : await fenster.webContents.capturePage({ x: links, y: 0, width: Math.min(breit, r.width - links), height: r.height });
      fs.writeFileSync(fotoZiel, aufnahme.toPNG());
      app.quit();
    }, probe === 'schlaf' ? 7000 : probe === 'desktop' ? 15000 : 9000);
  }
}

// Werbevideo: wartet auf „film-start“ der Bühne, nimmt dann filmDauer Sekunden auf und rechnet auf 1080×1920 um
async function nimmFilm() {
  const ordner = filmZiel + '.bilder';
  fs.rmSync(ordner, { recursive: true, force: true }); fs.mkdirSync(ordner, { recursive: true });
  const w0 = Date.now();
  while (fenster && fenster.getTitle() !== 'film-start' && Date.now() - w0 < 15000) await new Promise(f => setTimeout(f, 50));
  // Bild für Bild: die Bühne rechnet je Aufruf genau 1/30 Sekunde weiter, erst dann wird fotografiert – so ruckelt nichts, egal wie lange das Foto dauert
  let n = 0; const t0 = Date.now();
  while (fenster && n < filmDauer * 30 && Date.now() - t0 < 300000) {
    await fenster.webContents.executeJavaScript('window.__filmSchritt()');
    const bild = await fenster.webContents.capturePage();
    fs.writeFileSync(path.join(ordner, 'b' + String(n++).padStart(5, '0') + '.jpg'), bild.toJPEG(95));
  }
  const fps = '30';
  console.log('FILM ' + n + ' Bilder in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  try {
    require('node:child_process').execFileSync('ffmpeg', ['-y', '-framerate', fps, '-i', path.join(ordner, 'b%05d.jpg'), '-vf', 'scale=1080:1920:flags=lanczos,fps=30',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', filmZiel], { stdio: 'ignore' });
    fs.rmSync(ordner, { recursive: true, force: true });
  } catch (f) { console.error('ffmpeg fehlt oder ist gescheitert – die Einzelbilder liegen in', ordner, f.message); }
  app.quit();
}

// Demovideo: Bild für Bild das eigene Fenster aufnehmen, bis die Bühne „demo-fertig“ meldet, dann mit ffmpeg zusammensetzen
async function nimmAuf() {
  const ordner = demoZiel + '.bilder';
  fs.mkdirSync(ordner, { recursive: true });
  let n = 0; const t0 = Date.now();
  while (fenster && Date.now() - t0 < 70000) {
    const start = Date.now();
    const bild = await fenster.webContents.capturePage();
    fs.writeFileSync(path.join(ordner, 'b' + String(n++).padStart(5, '0') + '.jpg'), bild.toJPEG(93));
    if (fenster.getTitle() === 'demo-fertig') break;
    const rest = 50 - (Date.now() - start);
    if (rest > 0) await new Promise(f => setTimeout(f, rest));
  }
  const fps = (n / ((Date.now() - t0) / 1000)).toFixed(2);
  try {
    require('node:child_process').execFileSync('ffmpeg', ['-y', '-framerate', fps, '-i', path.join(ordner, 'b%05d.jpg'), '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', demoZiel], { stdio: 'ignore' });
    fs.rmSync(ordner, { recursive: true, force: true });
  } catch (fehler) { console.error('ffmpeg:', fehler.message); }
  app.quit();
}

ipcMain.handle('einstellungen', () => fuerBuehne());
ipcMain.handle('vorlagen', () => ({ rassen: RASSEN, vorlagen: VORLAGEN, hoechstens: HOECHSTENS }));
ipcMain.on('ueberHund', (ev, ja) => { if (fenster && ev.sender === fenster.webContents && !fotoZiel) fenster.setIgnoreMouseEvents(!ja); }); // Prüfläufe fangen nie Klicks ab
ipcMain.on('hoch', (ev, ja) => {
  if (!fenster || ev.sender !== fenster.webContents || hochgehoben === !!ja || probe === 'demo') return;
  hochgehoben = !!ja; setzeLage();
});
ipcMain.on('stups', (ev, was) => { if (fenster && ev.sender === fenster.webContents && was) stupse(was.id, +was.dx || 0); });
ipcMain.on('wegraeumen', (ev, art) => { if (fenster && ev.sender === fenster.webContents) setzeSpielzeug(e.spielzeug.filter(a => a !== art)); });
let trickFenster = null, trickId = '';
function oeffneTricks(id) {
  trickId = id;
  if (trickFenster) { trickFenster.close(); trickFenster = null; }
  const p = screen.getCursorScreenPoint(), wa = screen.getDisplayNearestPoint(p).workArea, b = 236, h = Math.min(698, wa.height - 8);
  trickFenster = new BrowserWindow({
    width: b, height: h, x: Math.max(wa.x + 4, Math.min(p.x - 20, wa.x + wa.width - b - 4)), y: Math.max(wa.y + 4, Math.min(p.y - h + 10, wa.y + wa.height - h - 4)),
    frame: false, resizable: false, skipTaskbar: true, alwaysOnTop: true, show: false, backgroundColor: '#14313b',
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  trickFenster.setAlwaysOnTop(true, 'screen-saver');
  const dies = trickFenster;
  dies.loadFile(path.join(__dirname, 'app', 'trick.html'));
  dies.once('ready-to-show', () => dies.show());
  dies.on('blur', () => { if (!dies.isDestroyed() && probe !== 'trick') dies.close(); });
  dies.on('closed', () => { if (trickFenster === dies) trickFenster = null; });
}
// Rechtsklick-Menü am Napf: Auffüllen, Zuweisen (ein Hund oder alle), weiteren Napf aufstellen, Wegstellen
let napfFenster = null, napfWas = { id: '', fuell: 0 };
function oeffneNapfMenue(id, fuell) {
  const n = (e.naepfe || []).find(a => a.id === id); if (!n) return;
  const huette = n.art === 'huette';
  napfWas = { id, fuell };
  if (napfFenster) { napfFenster.close(); napfFenster = null; }
  const p = screen.getCursorScreenPoint(), wa = screen.getDisplayNearestPoint(p).workArea, b = 236, h = Math.min(wa.height - 8, (huette ? 190 : 338) + 33 * (e.hunde || []).length);
  napfFenster = new BrowserWindow({
    width: b, height: h, x: Math.max(wa.x + 4, Math.min(p.x - 20, wa.x + wa.width - b - 4)), y: Math.max(wa.y + 4, Math.min(p.y - h + 10, wa.y + wa.height - h - 4)),
    frame: false, resizable: false, skipTaskbar: true, alwaysOnTop: true, show: false, backgroundColor: '#14313b',
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  napfFenster.setAlwaysOnTop(true, 'screen-saver');
  const dies = napfFenster;
  dies.loadFile(path.join(__dirname, 'app', 'napf.html'));
  dies.once('ready-to-show', () => dies.show());
  dies.on('blur', () => { if (!dies.isDestroyed() && probe !== 'napfmenue') dies.close(); });
  dies.on('closed', () => { if (napfFenster === dies) napfFenster = null; });
}
ipcMain.on('napfMenue', (ev, o) => { if (fenster && ev.sender === fenster.webContents && o) oeffneNapfMenue(String(o.id), Number(o.fuell) || 0); });
ipcMain.handle('napfStand', () => { const n = (e.naepfe || []).find(a => a.id === napfWas.id) || {}; return { en: englisch(), art: n.art || 'napf', fuell: napfWas.fuell, farbe: n.farbe || '', hund: n.hund || '', hunde: (e.hunde || []).map(h => ({ id: h.id, name: h.name || '' })), mehr: (e.naepfe || []).filter(a => a.art === n.art).length < (n.art === 'huette' ? 4 : 6) }; });
ipcMain.on('napfWahl', (ev, was) => {
  if (!napfFenster || ev.sender !== napfFenster.webContents) return;
  const id = napfWas.id, n = (e.naepfe || []).find(a => a.id === id); napfFenster.close();
  if (!n) return;
  if (was === 'fuellen') { if (fenster) fenster.webContents.send('napf', { id, was: 'fuellen' }); }
  else if (was === 'alle') aendere({ naepfe: e.naepfe.map(a => a.id === id ? { ...a, hund: '' } : a) });
  else if (was.startsWith('hund:')) aendere({ naepfe: e.naepfe.map(a => a.id === id ? { ...a, hund: was.slice(5) } : a) });
  else if (/^farbe:(#[0-9a-f]{6})?$/i.test(was)) aendere({ naepfe: e.naepfe.map(a => a.id === id ? { ...a, farbe: was.slice(6) } : a) });
  else if (was === 'neu') aendere({ naepfe: [...e.naepfe, { id: n.art + Date.now().toString(36), art: n.art, x: null, hund: '' }] });
  else if (was === 'weg') {
    const rest = e.naepfe.filter(a => a.id !== id);
    if (rest.some(a => a.art === n.art)) aendere({ naepfe: rest }); else { e.naepfe = rest; setzeSpielzeug(e.spielzeug.filter(a => a !== n.art)); }
  }
});
function leckerli() { if (fenster) fenster.webContents.send('leckerli'); }
let launen = {};
ipcMain.on('laune', (ev, liste) => { if (fenster && ev.sender === fenster.webContents && Array.isArray(liste) && !(probe === 'trick')) launen = Object.fromEntries(liste.filter(a => a && a.id).map(a => [String(a.id), a])); });
ipcMain.handle('trickHund', () => { const h = (e.hunde || []).find(a => a.id === trickId); return { name: h ? h.name : '', en: englisch(), laune: launen[trickId] || null }; });
ipcMain.on('dingOrt', (ev, o) => { if (o && o.id && Number.isFinite(o.x)) { const n = (e.naepfe || []).find(a => a.id === o.id); if (n) { n.x = Math.max(-0.5, Math.min(0.5, o.x)); speichere(); } return; }
  if (!o || !['napf', 'wasser', 'korb', 'huette'].includes(o.art) || !Number.isFinite(o.x)) return; e.dingOrt = { ...(e.dingOrt || {}), [o.art]: Math.max(-0.5, Math.min(0.5, o.x)) }; speichere(); });
ipcMain.on('trick', (ev, art) => {
  if (!trickFenster || ev.sender !== trickFenster.webContents) return;
  const id = trickId; trickFenster.close();
  if (art === 'einrichten') oeffneEinrichten(id);
  else if (art === 'leckerli') leckerli();
  else if (art === 'verstecken') verstecke(true);
  else if (art.startsWith('hol:') && SPIELZEUG.includes(art.slice(4))) { // Spielzeug herholen: bei Bedarf einschalten, dann fällt es beim Hund herunter (auch ein vergrabener Knochen)
    const ding = art.slice(4);
    if (!(e.spielzeug || []).includes(ding)) aendere({ spielzeug: [...(e.spielzeug || []), ding] });
    if (fenster) setTimeout(() => { if (fenster) fenster.webContents.send('trick', { id, art }); }, 150);
  }
  else if (['sitz', 'platz', 'pfote', 'maenn', 'blasen', 'jagen'].includes(art) && fenster) fenster.webContents.send('trick', { id, art });
});
ipcMain.on('menue', (ev, id) => {
  if (!fenster || ev.sender !== fenster.webContents) return;
  if (gast && String(id) === gast.id) { // Zufallshund: lässt sich adoptieren und gehört dann fest dazu
    const voll = e.hunde.length >= HOECHSTENS, name = gast.name || tx('Hund', 'dog');
    return Menu.buildFromTemplate([
      { label: tx(name + ' adoptieren', 'Adopt ' + name), enabled: !voll, click: adoptiere },
      ...(voll ? [{ label: tx('Kein Platz: höchstens ' + HOECHSTENS + ' Hunde', 'No room: at most ' + HOECHSTENS + ' dogs'), enabled: false }] : []),
    ]).popup({ window: fenster });
  }
  oeffneTricks(String(id));
});
function adoptiere() {
  if (!gast || e.hunde.length >= HOECHSTENS) return;
  const h = { ...gast }; delete h.gast; // behält seine Kennung: die Bühne lässt ihn stehen, wo er ist
  e.hunde.push(saeubere(h)); e.hunde[e.hunde.length - 1].id = h.id;
  gast = null; gastGeht = 0; gastNaechst = 0; gastJetzt = false;
  speichere();
  if (fenster) { fenster.webContents.send('einstellungen', fuerBuehne()); setTimeout(() => { if (fenster) fenster.webContents.send('trick', { art: 'adoptiert', id: h.id }); }, 400); }
}
const vomMenue = ev => einrichtFenster && ev.sender === einrichtFenster.webContents;
ipcMain.handle('system', () => systemStand());
ipcMain.on('system', (ev, teil) => {
  if (!vomMenue(ev) || !teil) return;
  const neu = {};
  if (teil.weg === 'leiste' || teil.weg === 'frei') neu.weg = teil.weg;
  if (GROESSEN.some(([w]) => w === teil.groesse)) neu.groesse = teil.groesse;
  if (Array.isArray(teil.spielzeug)) neu.spielzeug = SPIELZEUG.filter(a => teil.spielzeug.includes(a));
  if (typeof teil.stupsen === 'boolean') neu.stupsen = teil.stupsen;
  for (const k of ['stunde', 'saison', 'wuensche', 'spuren', 'updates', 'tagesform', 'termine']) if (typeof teil[k] === 'boolean') neu[k] = teil[k];
  if (['aus', 'normal', 'viel'].includes(teil.mausLust)) neu.mausLust = teil.mausLust;
  const spracheNeu = ['auto', 'de', 'en'].includes(teil.sprache) && teil.sprache !== e.sprache; if (spracheNeu) neu.sprache = teil.sprache;
  if (PAUSEN.includes(teil.pauseMin)) neu.pauseMin = teil.pauseMin;
  if (Array.isArray(teil.erinnerungen)) neu.erinnerungen = saeubereErinnerungen(teil.erinnerungen);
  if (typeof teil.laut === 'number' && teil.laut >= 0 && teil.laut <= 1) neu.laut = teil.laut;
  if (typeof teil.autostart === 'boolean') { neu.autostart = teil.autostart; setzeAutostart(teil.autostart); }
  if (teil.zufall && typeof teil.zufall === 'object') { e.zufall = { ...zufall(), ...teil.zufall }; neu.zufall = zufall(); gastNaechst = 0; }
  if (teil.nick && typeof teil.nick === 'object') { e.nick = { ...nick(), ...teil.nick }; neu.nick = nick(); }
  aendere(neu);
  if (neu.nick) sendeBass();
  if (spracheNeu) { try { baueMenue(); } catch { /* Menü folgt beim nächsten Aufbau */ } if (einrichtFenster) einrichtFenster.reload(); } // alle Texte neu
});
ipcMain.on('aktion', (ev, name) => {
  if (!vomMenue(ev)) return;
  if (name === 'rufen') rufen();
  if (name === 'gastJetzt') { gastJetzt = true; gastKommt(); }
  if (name === 'zu') einrichtFenster.close();
  if (name === 'beenden') app.quit();
});
// Speicherplätze: bis zu fünf Stände der Einstellungen samt Hunden, Spielzeug und Näpfen ablegen und wieder laden.
// Nicht abgelegt wird, was zum Rechner gehört statt zum Stand: Autostart, Sprache, Aktualisierung, Pause, Erinnerungen.
const platzDatei = () => path.join(app.getPath('userData'), 'plaetze.json');
const PLATZ_FELDER = ['zufall', 'nick', 'hunde', 'spielzeug', 'naepfe', 'dingOrt', 'weg', 'groesse', 'stupsen', 'laut', 'stunde', 'saison', 'wuensche', 'spuren', 'termine', 'mausLust', 'tagesform'];
function liesPlaetze() {
  let l = []; try { l = JSON.parse(fs.readFileSync(platzDatei(), 'utf8')); } catch { /* noch keine */ }
  return Array.from({ length: 5 }, (_, i) => (Array.isArray(l) && l[i] && l[i].daten && Array.isArray(l[i].daten.hunde) ? l[i] : null));
}
const platzListe = () => liesPlaetze().map(p => (p ? { name: String(p.name || ''), zeit: Number(p.zeit) || 0, anzahl: p.daten.hunde.length, hunde: p.daten.hunde.map(h => h.name || '').filter(Boolean).slice(0, 5) } : null));
ipcMain.handle('plaetze', () => platzListe());
ipcMain.handle('platz', (ev, o) => {
  if (!vomMenue(ev) || !o || !Number.isInteger(o.nr) || o.nr < 0 || o.nr > 4) return platzListe();
  const l = liesPlaetze();
  if (o.was === 'laden') {
    if (!l[o.nr]) return platzListe();
    const bleibt = { autostart: e.autostart, sprache: e.sprache, updates: e.updates, pauseMin: e.pauseMin, erinnerungen: e.erinnerungen };
    lade({ ...JSON.parse(JSON.stringify(l[o.nr].daten)), ...bleibt });
    ordneNaepfe(); speichere(); legeFenster(); baueMenue(); sendeBass();
    setTimeout(() => { if (einrichtFenster) einrichtFenster.reload(); }, 50); // das Einstellfenster zeigt danach den geladenen Stand
    return platzListe();
  }
  if (o.was === 'ablegen') l[o.nr] = { name: String(o.name || '').slice(0, 40), zeit: Date.now(), daten: JSON.parse(JSON.stringify(Object.fromEntries(PLATZ_FELDER.map(k => [k, e[k]])))) };
  else if (o.was === 'leeren') l[o.nr] = null;
  else return platzListe();
  try { fs.mkdirSync(path.dirname(platzDatei()), { recursive: true }); fs.writeFileSync(platzDatei(), JSON.stringify(l)); } catch { /* dann eben nicht */ }
  return platzListe();
});
// Hunde als Datei sichern und wieder einlesen (ohne Kennung; beim Einlesen kommen sie als zusätzliche Hunde dazu)
const leseHundeDatei = text => {
  const d = JSON.parse(String(text).replace(/^\uFEFF/, '')), roh = Array.isArray(d) ? d : Array.isArray(d && d.hunde) ? d.hunde : d && typeof d === 'object' && d.rasse ? [d] : [];
  return roh.filter(h => h && typeof h === 'object').map(h => { const r = saeubere({ ...h, id: undefined }); r.id = neuerHund().id; return r; });
};
const schreibeHundeDatei = liste => JSON.stringify({ art: 'desktophunde', fassung: 1, hunde: liste.map(h => { const { id, ...rest } = saeubere(h); return rest; }) }, null, 2);
ipcMain.handle('exportHunde', async (ev, id) => {
  if (!vomMenue(ev)) return { ok: false };
  const liste = (e.hunde || []).filter(h => id === 'alle' || h.id === id);
  if (!liste.length) return { ok: false };
  const name = (liste.length === 1 ? (liste[0].name || RASSEN[liste[0].rasse]?.name || 'Hund') : 'DesktopDogs').replace(/[^\wäöüÄÖÜß -]/g, '').trim() || 'Hund';
  const erg = await dialog.showSaveDialog(einrichtFenster, { title: tx('Hunde exportieren', 'Export dogs'), defaultPath: path.join(app.getPath('documents'), name + '.hunde.json'), filters: [{ name: tx('DesktopDogs', 'Desktop dogs'), extensions: ['json'] }] });
  if (erg.canceled || !erg.filePath) return { ok: false };
  try { fs.writeFileSync(erg.filePath, schreibeHundeDatei(liste)); return { ok: true, anzahl: liste.length }; } catch (f) { return { ok: false, fehler: String(f.message || f) }; }
});
ipcMain.handle('importHunde', async ev => {
  if (!vomMenue(ev)) return { ok: false };
  const erg = await dialog.showOpenDialog(einrichtFenster, { title: tx('Hunde importieren', 'Import dogs'), defaultPath: app.getPath('documents'), properties: ['openFile'], filters: [{ name: tx('DesktopDogs', 'Desktop dogs'), extensions: ['json'] }] });
  if (erg.canceled || !erg.filePaths[0]) return { ok: false };
  let neu;
  try { neu = leseHundeDatei(fs.readFileSync(erg.filePaths[0], 'utf8')); } catch { return { ok: false, fehler: tx('Die Datei enthält keine Hunde.', 'This file does not contain any dogs.') }; }
  if (!neu.length) return { ok: false, fehler: tx('Die Datei enthält keine Hunde.', 'This file does not contain any dogs.') };
  const platz = HOECHSTENS - (e.hunde || []).length, dazu = neu.slice(0, Math.max(0, platz));
  if (dazu.length) aendere({ hunde: [...e.hunde, ...dazu] });
  return { ok: dazu.length > 0, anzahl: dazu.length, uebrig: neu.length - dazu.length, hunde: e.hunde, fehler: dazu.length ? '' : tx('Es sind schon ' + HOECHSTENS + ' Hunde da – bitte erst einen entfernen.', 'There are already ' + HOECHSTENS + ' dogs – please remove one first.') };
});
// Alter: wachsende Hunde werden jeden Tag eine von zehn Stufen älter, vom Welpen bis zum erwachsenen Hund
const ALTERSSTUFEN = 10;
function heuteTag() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function altere() {
  const heute = heuteTag(); let neu = false;
  for (const h of e.hunde || []) {
    if (!h.waechst) continue;
    if (!h.alterTag) { h.alterTag = heute; neu = true; continue; }
    const tage = Math.round((new Date(heute + 'T12:00') - new Date(h.alterTag + 'T12:00')) / 86400000);
    if (tage === 0) continue;
    if (tage > 0) h.welpe = Math.max(0, Math.round((h.welpe - tage / ALTERSSTUFEN) * ALTERSSTUFEN) / ALTERSSTUFEN);
    h.alterTag = heute; neu = true; if (h.welpe <= 0) h.waechst = false;
  }
  return neu;
}
ipcMain.on('hunde', (ev, liste) => {
  if (!einrichtFenster || ev.sender !== einrichtFenster.webContents || !Array.isArray(liste) || !liste.length) return;
  aendere({ hunde: liste.slice(0, HOECHSTENS).map(saeubere) }); if (altere()) aendere({ hunde: e.hunde });
});
setInterval(() => { if (!fotoZiel && altere()) aendere({ hunde: e.hunde.slice() }); }, 30 * 60000);

// ---------- Fester Programmort ----------
// Die einzelne exe entpackt sich bei jedem Start in einen anderen Ordner. Windows erkennt das Symbol im Infobereich am Pfad des Programms
// und vergisst deshalb die Anheftung. Darum kopiert sich das Programm einmal je Fassung an einen festen Ort und läuft von dort.
function verlegeAnFestenOrt() {
  try {
    const quelle = process.env.PORTABLE_EXECUTABLE_FILE;
    if (fotoZiel || !app.isPackaged || !quelle || !process.env.LOCALAPPDATA || (!process.env.DESKTOPHUNDE_LAUFZEIT && process.argv.some(a => a.startsWith('--user-data-dir')))) return false; // Prüfläufe mit eigenem Datenordner bleiben, wo sie sind
    const fest = process.env.DESKTOPHUNDE_LAUFZEIT || path.join(process.env.LOCALAPPDATA, 'DesktopDogs', 'Laufzeit'), hier = path.dirname(process.execPath);
    if (path.resolve(hier).toLowerCase() === path.resolve(fest).toLowerCase()) return false;
    if (!app.requestSingleInstanceLock({ argv: process.argv, ordner: process.cwd() })) { app.quit(); return true; }
    const st = fs.statSync(quelle), marke = app.getVersion() + '|' + st.size + '|' + Math.round(st.mtimeMs), mDatei = path.join(fest, 'fassung.txt');
    const ofs = require('original-fs'); // das gewöhnliche fs behandelt app.asar als Ordner und kann es nicht kopieren
    let alt = ''; try { alt = fs.readFileSync(mDatei, 'utf8'); } catch { /* noch nicht da */ }
    if (alt !== marke) {
      let fehler = null;
      for (let i = 0; i < 12; i++) { // die vorige Fassung beendet sich vielleicht gerade noch
        try { ofs.rmSync(fest, { recursive: true, force: true }); ofs.cpSync(hier, fest, { recursive: true }); ofs.writeFileSync(mDatei, marke); fehler = null; break; }
        catch (f) { fehler = f; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500); }
      }
      if (fehler) { try { protokoll('Fester Programmort nicht nutzbar: ' + (fehler.message || fehler)); } catch { /* ohne Protokoll */ } return false; } // dann eben vom Entpackordner aus, wie bisher
    }
    app.releaseSingleInstanceLock();
    require('child_process').spawn(path.join(fest, path.basename(process.execPath)), process.argv.slice(1), { detached: true, stdio: 'ignore', cwd: process.cwd() }).unref();
    app.exit(0);
    return true;
  } catch { return false; }
}

// ---------- Startparameter ----------
// DesktopDogs.exe --installieren[=Ordner] [--import=Hunde.json] [--ersetzen] [--autostart[=aus]] [--ohne-startmenue]
//   --installieren  kopiert die exe nach %LOCALAPPDATA%\Programs\DesktopDogs (oder in den genannten Ordner), legt einen Startmenü-Eintrag an und startet sie dort
//   --import        übernimmt die Hunde aus einer exportierten Datei: beim ersten Start oder mit --ersetzen statt der vorhandenen, sonst zusätzlich
//   --autostart     trägt die exe in den Windows-Autostart ein (--autostart=aus nimmt sie heraus)
// Was geschehen ist, steht in installation.log neben den Einstellungen.
const befehl = (argv, name) => { const a = (argv || []).find(x => x === '--' + name || String(x).startsWith('--' + name + '=')); return a == null ? null : String(a).slice(name.length + 3); };
function protokoll(text) {
  try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); fs.appendFileSync(path.join(app.getPath('userData'), 'installation.log'), new Date().toISOString() + ' ' + text + '\n'); } catch { /* ohne Protokoll geht es auch */ }
}
function installiere(zielOrdner, startmenue) {
  const ordner = path.resolve(zielOrdner || path.join(process.env.LOCALAPPDATA || app.getPath('userData'), 'Programs', 'DesktopDogs'));
  const ziel = path.join(ordner, 'DesktopDogs.exe'), quelle = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  fs.mkdirSync(ordner, { recursive: true });
  if (path.resolve(quelle).toLowerCase() !== ziel.toLowerCase()) fs.copyFileSync(quelle, ziel);
  if (startmenue) { try { shell.writeShortcutLink(path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'DesktopDogs.lnk'), { target: ziel, description: 'DesktopDogs' }); } catch (f) { protokoll('Startmenü-Eintrag nicht angelegt: ' + f.message); } }
  return ziel;
}
function wendeBefehleAn(argv, ordner, laeuft) {
  const imp = befehl(argv, 'import'), auto = befehl(argv, 'autostart'), teil = {};
  if (imp) {
    try {
      const neu = leseHundeDatei(fs.readFileSync(path.resolve(ordner || process.cwd(), imp), 'utf8'));
      if (!neu.length) throw new Error('die Datei enthält keine Hunde');
      const ersetzen = befehl(argv, 'ersetzen') != null || (!laeuft && erstStart);
      teil.hunde = (ersetzen ? neu : [...(e.hunde || []), ...neu]).slice(0, HOECHSTENS);
      protokoll('Import aus ' + imp + ': ' + neu.length + ' Hunde gelesen, ' + (ersetzen ? 'vorhandene ersetzt' : 'hinzugefügt') + ', jetzt ' + teil.hunde.length);
    } catch (f) { protokoll('Import fehlgeschlagen (' + imp + '): ' + (f.message || f)); }
  }
  if (auto != null) { teil.autostart = auto !== 'aus'; setzeAutostart(teil.autostart); protokoll('Autostart ' + (teil.autostart ? 'eingetragen' : 'entfernt')); }
  if (!Object.keys(teil).length) return false;
  if (laeuft) { aendere(teil); if (einrichtFenster) einrichtFenster.close(); } else { Object.assign(e, teil); speichere(); }
  return true;
}
const instZiel = fotoZiel ? null : befehl(process.argv, 'installieren');
if (instZiel != null) {
  // Installation: kopieren, dann die installierte exe mit den übrigen Parametern starten und selbst enden
  app.whenReady().then(() => {
    let code = 0;
    try {
      const ziel = installiere(instZiel, befehl(process.argv, 'ohne-startmenue') == null);
      protokoll('Installiert nach ' + ziel);
      const weiter = process.argv.slice(1).filter(a => /^--(import|autostart|ersetzen|user-data-dir)(=|$)/.test(a)).map(a => (a.startsWith('--import=') ? '--import=' + path.resolve(a.slice(9)) : a));
      const umgebung = { ...process.env }; for (const k of Object.keys(umgebung)) if (k.startsWith('PORTABLE_EXECUTABLE')) delete umgebung[k];
      require('child_process').spawn(ziel, weiter, { detached: true, stdio: 'ignore', env: umgebung }).unref();
    } catch (f) {
      code = 1; protokoll('Installation fehlgeschlagen: ' + (f.message || f));
      dialog.showErrorBox('DesktopDogs', tx('Installation fehlgeschlagen: ', 'Installation failed: ') + (f.message || f) + tx('\nLäuft DesktopDogs noch? Dann bitte erst beenden.', '\nIs DesktopDogs still running? Please quit it first.'));
    }
    app.exit(code);
  });
} else if (verlegeAnFestenOrt()) {
  // läuft vom festen Ort weiter (oder eine andere Instanz hat die Parameter übernommen)
} else if (!fotoZiel && !app.requestSingleInstanceLock({ argv: process.argv, ordner: process.cwd() })) {
  app.quit();
} else {
  // zweiter Aufruf mit Parametern: die laufende Fassung übernimmt Import und Autostart; ohne Parameter öffnet sich das Einrichtungsfenster
  app.on('second-instance', (_ev, argv, ordner, daten) => { if (!wendeBefehleAn((daten && daten.argv) || argv, (daten && daten.ordner) || ordner, true)) oeffneEinrichten(); });
  app.whenReady().then(start);
  app.on('window-all-closed', () => { if (!fenster) app.quit(); });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); if (helfer) { try { helfer.kill(); } catch { /* schon weg */ } } });
}
