// Vorlagen für Hunde: Farben, Ohren, Rute, Zeichnung. Der Hauptprozess reicht sie an Bühne und Einrichtungsfenster weiter.
// ohren: steh | haeng | halb | links (links hängt) | rechts (rechts hängt)
// rute: ringel | stummel | lang | knick | eigen (selbst gezeichnet, Punkte in rutePunkte als [nach hinten, nach oben])
// zeichnung: keine | maske | schecke | blesse | sattel (dunkler Rücken) | gesicht (helles Gesicht) | punkte
// Körperregler in einer Vorlage (hals, brust, taille, ruecken, maehne, locken, kopfB, schnB …) gelten als Ausgangswerte der Rasse.
// Rassen mit ihrer Ausgangsvorlage; der Körperbau steht in app/hunde.js (BAU).
const RASSEN = {
  mops: { name: 'Mops', en: 'Pug', vorlage: 'Mops Beige' }, bully: { name: 'Französische Bulldogge', en: 'French Bulldog', vorlage: 'Bulldogge Creme' },
  dackel: { name: 'Dackel', en: 'Dachshund', vorlage: 'Dackel Rotbraun' }, corgi: { name: 'Corgi', en: 'Corgi', vorlage: 'Corgi' }, labrador: { name: 'Labrador', en: 'Labrador', vorlage: 'Labrador Gold' },
  beagle: { name: 'Beagle', en: 'Beagle', vorlage: 'Beagle' }, chihuahua: { name: 'Chihuahua', en: 'Chihuahua', vorlage: 'Chihuahua' },
  schaefer: { name: 'Schäferhund', en: 'German Shepherd', vorlage: 'Schäferhund' }, pudel: { name: 'Pudel', en: 'Poodle', vorlage: 'Pudel Schwarz' },
  husky: { name: 'Husky', en: 'Husky', vorlage: 'Husky' }, dalmatiner: { name: 'Dalmatiner', en: 'Dalmatian', vorlage: 'Dalmatiner' },
  shiba: { name: 'Shiba', en: 'Shiba', vorlage: 'Shiba' }, golden: { name: 'Golden Retriever', en: 'Golden Retriever', vorlage: 'Golden Retriever' },
  spitz: { name: 'Zwergspitz', en: 'Pomeranian', vorlage: 'Zwergspitz' }, collie: { name: 'Border Collie', en: 'Border Collie', vorlage: 'Border Collie' },
};
const VORLAGEN = {
  'Mops Beige':        { rasse: 'mops',  fell: '#e2bd86', bauch: '#f2dcb2', schnauze: '#3a2c27', ohr: '#3a2c27', pfote: '#d9b57f', fleck: '#35323a', iris: '#b97a34', band: '#d9463e', zeichnung: 'maske',   baeckchen: false, ohren: 'haeng', rute: 'ringel' },
  'Mops Schwarz':      { rasse: 'mops',  fell: '#3a3840', bauch: '#45434c', schnauze: '#2a282e', ohr: '#2a282e', pfote: '#3a3840', fleck: '#f8f4ec', iris: '#e3a63c', band: '#f2b632', zeichnung: 'keine',   baeckchen: false, ohren: 'haeng', rute: 'ringel' },
  'Mops Apricot':      { rasse: 'mops',  fell: '#e9a25f', bauch: '#f7d2a3', schnauze: '#3a2c27', ohr: '#4a3329', pfote: '#e09a58', fleck: '#35323a', iris: '#b97a34', band: '#3f8fd6', zeichnung: 'maske',   baeckchen: false, ohren: 'haeng', rute: 'ringel' },
  'Bulldogge Creme':   { rasse: 'bully', fell: '#eedbbf', bauch: '#fbf2e3', schnauze: '#f9eedc', ohr: '#eedbbf', pfote: '#f6e8d2', fleck: '#35323a', iris: '#a56d35', band: '#3fae8f', zeichnung: 'keine',   baeckchen: true,  ohren: 'steh',  rute: 'stummel' },
  'Bulldogge Blaugrau': { rasse: 'bully', fell: '#8b95a4', bauch: '#d3d8de', schnauze: '#a4adb9', ohr: '#8b95a4', pfote: '#c6ccd4', fleck: '#35323a', iris: '#7fb4e6', band: '#ef7f9c', zeichnung: 'blesse',  baeckchen: false, ohren: 'steh',  rute: 'stummel' },
  'Dackel Rotbraun':   { rasse: 'dackel',    fell: '#a8643a', bauch: '#c98a55', schnauze: '#b87446', ohr: '#8a4f2c', pfote: '#a8643a', fleck: '#35323a', iris: '#6b4423', band: '#3f8fd6', zeichnung: 'keine',  baeckchen: false, ohren: 'schlapp', rute: 'lang' },
  'Dackel Schwarzrot': { rasse: 'dackel',    fell: '#35302f', bauch: '#b06a3a', schnauze: '#b06a3a', ohr: '#2a2625', pfote: '#b06a3a', fleck: '#35323a', iris: '#6b4423', band: '#e2574c', zeichnung: 'keine',  baeckchen: false, ohren: 'schlapp', rute: 'lang' },
  'Corgi':             { rasse: 'corgi',     fell: '#e0a05a', bauch: '#fff8ec', schnauze: '#fff8ec', ohr: '#e0a05a', pfote: '#fff8ec', fleck: '#35323a', iris: '#6b4423', band: '#3fae8f', zeichnung: 'blesse', baeckchen: true,  ohren: 'steh',    rute: 'stummel' },
  'Labrador Gold':     { rasse: 'labrador',  fell: '#e8c98a', bauch: '#f3dfb4', schnauze: '#eed3a0', ohr: '#d9b672', pfote: '#e8c98a', fleck: '#35323a', iris: '#6b4423', band: '#d9463e', zeichnung: 'keine',  baeckchen: false, ohren: 'schlapp', rute: 'lang' },
  'Labrador Schoko':   { rasse: 'labrador',  fell: '#6a4330', bauch: '#7a5040', schnauze: '#70483a', ohr: '#5a3626', pfote: '#6a4330', fleck: '#35323a', iris: '#c99a4a', band: '#f2b632', zeichnung: 'keine',  baeckchen: false, ohren: 'schlapp', rute: 'lang' },
  'Beagle':            { rasse: 'beagle',    fell: '#b9783f', bauch: '#fffaf0', schnauze: '#fffaf0', ohr: '#8f5a2e', pfote: '#fffaf0', fleck: '#35323a', iris: '#6b4423', band: '#3f8fd6', zeichnung: 'blesse', baeckchen: false, ohren: 'schlapp', rute: 'lang' },
  'Chihuahua':         { rasse: 'chihuahua', fell: '#e6c79c', bauch: '#f8ead2', schnauze: '#f3dfc0', ohr: '#e6c79c', pfote: '#f3dfc0', fleck: '#35323a', iris: '#4a2f1c', band: '#ef7f9c', zeichnung: 'keine',  baeckchen: true,  ohren: 'steh',    rute: 'ringel' },
  'Schäferhund':       { rasse: 'schaefer', fell: '#c98f4e', bauch: '#e0b377', schnauze: '#2e2623', ohr: '#3a2c24', pfote: '#c98f4e', fleck: '#2b2422', iris: '#6b4423', band: '#3f8fd6', zeichnung: 'sattel', baeckchen: false, ohren: 'steh', rute: 'buschig', spitz: 0.8, ohrGr: 1.1, hals: 0.55, brust: 0.4, taille: 0.35, ruecken: 0.7 },
  'Pudel Schwarz':     { rasse: 'pudel', fell: '#2f2d33', bauch: '#3a383f', schnauze: '#2a282e', ohr: '#29272c', pfote: '#2f2d33', fleck: '#f8f4ec', iris: '#8a5a2c', band: '#ef7f9c', zeichnung: 'keine', baeckchen: false, ohren: 'schlapp', rute: 'pompon', hals: 0.7, brust: 0.3, taille: 0.5, locken: 1, schnB: 0.8 },
  'Pudel Weiß':        { rasse: 'pudel', fell: '#f6f1e8', bauch: '#ffffff', schnauze: '#f3ece0', ohr: '#ece4d6', pfote: '#f6f1e8', fleck: '#35323a', iris: '#4a2f1c', band: '#3f8fd6', zeichnung: 'keine', baeckchen: true, ohren: 'schlapp', rute: 'pompon', hals: 0.7, brust: 0.3, taille: 0.5, locken: 1, schnB: 0.8 },
  'Pudel Apricot':     { rasse: 'pudel', fell: '#e3a569', bauch: '#f0c391', schnauze: '#e9b47c', ohr: '#d6965a', pfote: '#e3a569', fleck: '#35323a', iris: '#4a2f1c', band: '#3fae8f', zeichnung: 'keine', baeckchen: false, ohren: 'schlapp', rute: 'pompon', hals: 0.7, brust: 0.3, taille: 0.5, locken: 1, schnB: 0.8 },
  'Husky':             { rasse: 'husky', fell: '#70757f', bauch: '#fbfbfb', schnauze: '#fbfbfb', ohr: '#5d626c', pfote: '#fbfbfb', fleck: '#35323a', iris: '#6fb6ee', band: '#d9463e', zeichnung: 'gesicht', baeckchen: false, ohren: 'steh', rute: 'buschig', spitz: 0.7, hals: 0.3, brust: 0.3, taille: 0.2, maehne: 0.45 },
  'Dalmatiner':        { rasse: 'dalmatiner', fell: '#fbfaf7', bauch: '#ffffff', schnauze: '#fbfaf7', ohr: '#fbfaf7', pfote: '#fbfaf7', fleck: '#26242a', iris: '#5a3a20', band: '#d9463e', zeichnung: 'punkte', baeckchen: false, ohren: 'schlapp', rute: 'lang', hals: 0.5, brust: 0.35, taille: 0.45 },
  'Shiba':             { rasse: 'shiba', fell: '#dc9450', bauch: '#fff6e8', schnauze: '#fff6e8', ohr: '#c98042', pfote: '#fff6e8', fleck: '#35323a', iris: '#4a2f1c', band: '#d9463e', zeichnung: 'gesicht', baeckchen: true, ohren: 'steh', rute: 'puschel', spitz: 0.6, maehne: 0.3 },
  'Golden Retriever':  { rasse: 'golden', fell: '#e0b46a', bauch: '#f1d79e', schnauze: '#e8c383', ohr: '#cf9f55', pfote: '#e6bf7a', fleck: '#35323a', iris: '#5a3a20', band: '#3f8fd6', zeichnung: 'keine', baeckchen: false, ohren: 'schlapp', rute: 'buschig', hals: 0.3, brust: 0.4, maehne: 0.4 },
  'Zwergspitz':        { rasse: 'spitz', fell: '#e79a4e', bauch: '#f7c98b', schnauze: '#f0b56f', ohr: '#d98a40', pfote: '#eda95e', fleck: '#35323a', iris: '#3a2416', band: '#ef7f9c', zeichnung: 'keine', baeckchen: true, ohren: 'steh', rute: 'puschel', figur: 1.15, maehne: 1, ohrGr: 0.85 },
  'Border Collie':     { rasse: 'collie', fell: '#2c2a30', bauch: '#fbfbfb', schnauze: '#fbfbfb', ohr: '#2c2a30', pfote: '#fbfbfb', fleck: '#35323a', iris: '#8a5a2c', band: '#3fae8f', zeichnung: 'blesse', baeckchen: false, ohren: 'halb', rute: 'buschig', hals: 0.3, taille: 0.3, maehne: 0.6 },
  'Bulldogge Schecke': { rasse: 'bully', fell: '#f8f4ec', bauch: '#ffffff', schnauze: '#fdfaf5', ohr: '#f8f4ec', pfote: '#f8f4ec', fleck: '#35323a', iris: '#a56d35', band: '#e2574c', zeichnung: 'schecke', baeckchen: true,  ohren: 'steh',  rute: 'stummel' },
};
const REGLER = [['ohrGr', 0.6, 1.6, 1], ['knick', 0, 1, 0.5], ['spitz', 0, 1, 0.3], ['schwung', 0, 2.5, 1], ['figur', 0.5, 1.5, 1],
  ['kopf', 0.7, 1.3, 1], ['beinL', 0.6, 1.5, 1], ['beinD', 0.6, 1.5, 1], ['rumpfL', 0.75, 1.35, 1], ['schnL', -0.1, 0.25, 0],
  ['hals', 0, 1, 0], ['brust', 0, 1, 0], ['taille', 0, 1, 0], ['ruecken', 0, 1, 0], ['maehne', 0, 1, 0], ['locken', 0, 1, 0], ['kopfB', 0.8, 1.25, 1], ['schnB', 0.7, 1.4, 1], ['gross', 0.5, 1.6, 1], ['pulliDichte', 0.5, 2, 1], ['welpe', 0, 1, 0], ['pulliAermel', 0, 1, 0], ['pulliEmblemGr', 0.5, 2, 1], ['pulliEmblemLage', -0.6, 0.6, 0], ['bellLust', 0, 3, 1]];
const HOECHSTENS = 6;

let zaehler = 0;
function neuerHund(vorlage, name = '') {
  return { id: Date.now().toString(36) + (zaehler++).toString(36), name, ...(VORLAGEN[vorlage] || VORLAGEN['Mops Beige']) };
}

// Bringt beliebige gespeicherte Angaben in eine gültige Form (fehlende Felder aus der Rassenvorlage).
function saeubere(h) {
  const grund = VORLAGEN[(RASSEN[h && h.rasse] || RASSEN.mops).vorlage];
  const farbe = (v, ersatz) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : ersatz);
  const eins = (v, liste, ersatz) => (liste.includes(v) ? v : ersatz);
  const r = { id: String((h && h.id) || neuerHund().id).slice(0, 24), name: String((h && h.name) || '').trim().slice(0, 20), rasse: grund.rasse };
  for (const k of ['fell', 'bauch', 'schnauze', 'ohr', 'pfote', 'fleck', 'iris', 'band']) r[k] = farbe(h && h[k], grund[k]);
  r.zeichnung = eins(h && h.zeichnung, ['keine', 'maske', 'schecke', 'blesse', 'sattel', 'gesicht', 'punkte'], grund.zeichnung);
  r.ohren = eins(h && h.ohren, ['steh', 'haeng', 'schlapp', 'halb', 'links', 'rechts'], grund.ohren);
  r.rute = eins(h && h.rute, ['ringel', 'stummel', 'lang', 'knick', 'buschig', 'puschel', 'pompon', 'eigen'], grund.rute);
  if (Array.isArray(h && h.rutePunkte)) {
    const zahl = (v, a, b) => Math.max(a, Math.min(b, Number(v) || 0));
    r.rutePunkte = h.rutePunkte.slice(0, 16).filter(p => Array.isArray(p) && p.length === 2).map(p => [zahl(p[0], -0.3, 0.8), zahl(p[1], -0.4, 0.8)]);
  }
  if (r.rute === 'eigen' && !(r.rutePunkte && r.rutePunkte.length > 1)) r.rute = 'knick';
  r.baeckchen = !!(h && h.baeckchen);
  r.musik = !(h && h.musik === false); // nickt bei Musik mit dem Kopf
  // Accessoires
  r.schleife = eins(h && h.schleife, ['keine', 'kopf', 'ohr', 'hals'], 'keine'); r.schleifeFarbe = farbe(h && h.schleifeFarbe, '#e8508a');
  r.pulli = eins(h && h.pulli, ['keiner', 'weihnacht', 'jaeger', 'jacke', 'ringel', 'regen', 'biene', 'karo', 'matrose', 'punkte', 'hawaii', 'trikot', 'smoking', 'regenbogen', 'tarn', 'herzen', 'warn', 'eigen', 'uniform', 'astronaut', 'tracht', 'superheld', 'hoodie', 'latzhose', 'bademantel', 'dino', 'hai', 'skelett'], 'keiner');
  r.uniform = eins(h && h.uniform, ['marineDE', 'navyUS', 'polizeiDE', 'polizeiUS', 'polizeiGB', 'polizeiFR', 'polizeiIT'], 'marineDE'); r.rang = Math.max(0, Math.min(10, Math.round(Number(h && h.rang) || 0)));
  r.hut = eins(h && h.hut, ['keiner', 'zylinder', 'cowboy', 'party', 'krone', 'kappe', 'bommel', 'koch', 'stroh', 'zauber', 'helm', 'geweih', 'halo', 'propeller', 'blume', 'dienst', 'astronaut', 'tracht', 'pirat', 'wikinger', 'baske', 'fez', 'sombrero', 'kopfhoerer', 'stirnband', 'einhorn', 'teufel', 'katze'], 'keiner'); r.hutFarbe = farbe(h && h.hutFarbe, '#2b2b33');
  r.brille = eins(h && h.brille, ['keine', 'sonne', 'rund', 'eckig', 'herz', 'monokel', 'ski', 'pilot', 'stern', 'dreid', 'nerd'], 'keine');
  r.pulliMuster = eins(h && h.pulliMuster, ['uni','ringel','laengs','punkte','karo','herzen','zickzack','sterne','rauten','wellen','schach'], 'ringel');
  r.pulliSchnitt = eins(h && h.pulliSchnitt, ['pulli', 'anzug'], 'pulli'); r.pulliKragen = eins(h && h.pulliKragen, ['halsband', 'fliege'], 'halsband');
  r.pulliEmblem = eins(h && h.pulliEmblem, ['keins', 'kreis', 'herz', 'stern', 'pfote', 'raute', 'kreuz'], 'keins'); r.pulliAermelArt = eins(h && h.pulliAermelArt, ['gleich', 'eigen'], 'gleich'); r.pulliAermelFarbe = farbe(h && h.pulliAermelFarbe, '#ffffff'); r.pulliEmblemFarbe = farbe(h && h.pulliEmblemFarbe, '#f6d24a'); r.pulliFarbe2 = farbe(h && h.pulliFarbe2, '#ffffff'); r.pulliBund = farbe(h && h.pulliBund, '#2b2b33');
  r.tragen = eins(h && h.tragen, ['nichts', 'rucksack', 'fluegel', 'schmetter', 'jetpack', 'umhang', 'sattel', 'gitarre', 'schwimmring', 'skateboard'], 'nichts'); r.hals = eins(h && h.hals, ['nichts', 'schal', 'fliege', 'krawatte'], 'nichts'); r.halsFarbe = farbe(h && h.halsFarbe, '#d6336c'); r.schuhe = eins(h && h.schuhe, ['keine', 'stiefel', 'sneaker', 'socken'], 'keine'); r.schuhFarbe = farbe(h && h.schuhFarbe, '#d6336c'); r.maul = eins(h && h.maul, ['nichts', 'stock', 'rose', 'zeitung', 'schnuller'], 'nichts'); r.maulFarbe = farbe(h && h.maulFarbe, '#5ab0f0'); r.tragenFarbe = farbe(h && h.tragenFarbe, '#3f6fb5'); r.pulliFarbe = farbe(h && h.pulliFarbe, '#c62f2f');
  r.bellTon = eins(String((h && h.bellTon) ?? ''), ['aus', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'], { mops: '2', chihuahua: '1', dackel: '3', bully: '9', corgi: '5', labrador: '6', schaefer: '7', husky: '8', golden: '6', pudel: '4', spitz: '1', shiba: '3', dalmatiner: '6', collie: '5' }[grund.rasse] || '5');
  r.po = eins(h && h.po, ['nichts', 'x', 'o'], 'nichts');
  // selbst gemaltes Fellmuster: kleines PNG (links Rumpf von der Seite, rechts Kopf von vorn)
  r.muster = h && typeof h.muster === 'string' && h.muster.length < 200000 && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(h.muster) ? h.muster : '';
  r.schild = eins(h && h.schild, ['knochen', 'rund', 'herz', 'stern', 'eckig'], 'knochen');
  // Regler: Ohrgröße, Knickgrad, spitz (1) oder rund (0), Schwung, Figur (schlank < 1 < dick)
  r.waechst = !!(h && h.waechst); r.alterTag = h && /^\d{4}-\d{2}-\d{2}$/.test(h.alterTag) ? h.alterTag : '';
  for (const [k, von, bis, vorgabe] of REGLER) { const v = Number(h && h[k]); r[k] = Number.isFinite(v) && h[k] != null ? Math.max(von, Math.min(bis, v)) : vorgabe; }
  return r;
}

module.exports = { RASSEN, VORLAGEN, HOECHSTENS, neuerHund, saeubere };
