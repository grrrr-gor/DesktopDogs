// Einrichtungsfenster: Anzahl der Hunde, Rasse, Name, Farben, Ohren, Rute. Jede Änderung geht sofort an die Bühne.
(async () => {
  const api = window.hunde;
  const { rassen, vorlagen, hoechstens } = await api.vorlagen();
  let hunde = (await api.einstellungen()).hunde.map(h => ({ ...h }));
  const system = await api.system();
  const en = system.sprache === 'en', tx = (de, e2) => (en ? e2 : de);
  // Englische Fassung: die Texte der Seite werden beim Laden ersetzt
  const EN = {
    'Aussehen': 'Looks', 'Spielen und Futter': 'Play and food', 'Spielzeug': 'Toys', 'Hunde': 'Dogs', 'Hund': 'Dog',
    'Name (Plakette am Halsband)': 'Name (tag on the collar)', 'Rasse': 'Breed', 'Vorlage übernehmen': 'Apply preset', 'Zeichnung': 'Markings',
    'einfarbig': 'solid', 'dunkle Maske': 'dark mask', 'Schecke (Flecken)': 'pied (patches)', 'Blesse auf der Stirn': 'blaze on the forehead',
    'Ohren und Rute': 'Ears and tail', 'Ohren': 'Ears', 'beide stehend': 'both upright', 'Knickohren (nach vorn geklappt)': 'button ears (folded forward)',
    'Schlappohren (lang herabhängend)': 'floppy ears (hanging down)', 'halb stehend (Spitze umgeknickt)': 'semi-erect (tip folded)',
    'links geknickt, rechts stehend': 'left folded, right upright', 'rechts geknickt, links stehend': 'right folded, left upright',
    'Rute': 'Tail', 'geringelt': 'curled', 'Stummel': 'stub', 'lang': 'long', 'Knickschwanz': 'kinked tail', 'selbst gezeichnet': 'drawn by hand',
    'Klick in die Fläche setzt einen weiteren Knoten ans Ende, Knoten lassen sich mit der Maus verschieben, Rechtsklick entfernt einen (Seitenansicht, der Hund schaut nach links).':
      'Click the area to add a node at the end, drag nodes to move them, right-click to remove one (side view, the dog faces left).',
    'Neu beginnen': 'Start over',
    'Ohrgröße': 'Ear size', 'Ohrform: rund bis spitz': 'Ear shape: round to pointed', 'Knickgrad (Knick- und halb stehende Ohren)': 'Fold (button and semi-erect ears)',
    'Figur und Schwung': 'Build and bounce', 'Kopfgröße': 'Head size', 'Schnauzenlänge': 'Snout length', 'Beinlänge': 'Leg length', 'Beindicke': 'Leg thickness', 'Rumpflänge': 'Body length', 'Halslänge': 'Neck length', 'Brustkorb': 'Chest', 'Taille': 'Waist', 'Abfallender Rücken': 'Sloping back', 'Fellkragen': 'Neck ruff', 'Locken und Pompons': 'Curls and pompoms',
    'Kopfbreite': 'Head width', 'Schnauzendicke': 'Snout thickness', 'buschig (hängend)': 'bushy (hanging)', 'buschig geringelt': 'bushy curl', 'Pompon': 'pompom',
    'dunkler Sattel': 'dark saddle', 'helles Gesicht': 'light face', 'Punkte': 'spots', 'Figur: schlank bis dick': 'Build: slim to chubby', 'Größe dieses Hundes': 'Size of this dog', 'Schwung: ruhig bis wippend': 'Bounce: calm to bouncy',
    'Accessoires': 'Accessories', 'Schleife': 'Bow', 'keine': 'none', 'auf dem Kopf': 'on the head', 'am Ohr': 'at the ear', 'am Hals': 'at the neck', 'Kleidung': 'Clothing',
    'Astronautenanzug': 'Space suit', 'Superhelden-Anzug': 'Superhero suit', 'Hoodie mit Kapuze': 'Hoodie', 'Latzhose': 'Dungarees', 'Bademantel': 'Bathrobe', 'Dino-Kostüm': 'Dino costume', 'Hai-Kostüm': 'Shark costume', 'Skelett-Kostüm': 'Skeleton costume', 'Tracht mit Lederhose': 'Lederhosen outfit', 'Trachtenhut': 'Alpine hat', 'Astronautenhelm': 'Space helmet', 'Weihnachtspullover': 'Christmas jumper', 'Jägerjacke': 'Hunting jacket', 'Jäckchen': 'Little jacket', 'Schildform': 'Tag shape', 'Poloch': 'Bum mark', 'Bei Musik mit dem Kopf nicken und wedeln': 'Nod and wag along to music', 'Automatisch aktualisieren': 'Update automatically', 'Hut': 'Hat', 'Sichern und übertragen': 'Back up and transfer', 'Diesen Hund exportieren …': 'Export this dog …', 'Alle exportieren …': 'Export all …', 'Importieren …': 'Import …', 'Eigenes Design …': 'Custom design …', 'Eigenes Kleidungsdesign': 'Custom clothing design', 'Muster': 'Pattern', 'einfarbig': 'plain', 'Querstreifen': 'Hoops', 'Längsstreifen': 'Stripes', 'Karo': 'Check', 'Herzen': 'Hearts', 'Zickzack': 'Zigzag', 'Sterne': 'Stars', 'Musterfarbe': 'Pattern colour', 'Bündchen': 'Cuffs', 'Mustergröße: grob bis fein': 'Pattern size: coarse to fine', 'Pünktchenkleid': 'Polka-dot dress', 'Hawaiihemd': 'Hawaiian shirt', 'Trikot': 'Jersey', 'Smoking': 'Tuxedo', 'Regenbogenpullover': 'Rainbow jumper', 'Tarnweste': 'Camo vest', 'Herzchenpullover': 'Heart jumper', 'Warnweste': 'Hi-vis vest', 'Bommelmütze': 'Bobble hat', 'Kochmütze': 'Chef hat', 'Strohhut': 'Straw hat', 'Zauberhut': 'Wizard hat', 'Bauhelm': 'Hard hat', 'Rentiergeweih': 'Reindeer antlers', 'Heiligenschein': 'Halo', 'Propellermütze': 'Propeller cap', 'Piratenhut': 'Pirate hat', 'Wikingerhelm': 'Viking helmet', 'Baskenmütze': 'Beret', 'Fez': 'Fez', 'Sombrero': 'Sombrero', 'Kopfhörer': 'Headphones', 'Stirnband': 'Headband', 'Einhorn-Horn': 'Unicorn horn', 'Teufelshörner': 'Devil horns', 'Katzenohren': 'Cat ears', 'Blume im Haar': 'Flower', 'eckige Brille': 'Square glasses', 'Herzbrille': 'Heart glasses', 'Monokel': 'Monocle', 'Auf dem Rücken': 'On the back', 'Rucksack': 'Backpack', 'Engelsflügel': 'Angel wings', 'Schmetterlingsflügel': 'Butterfly wings', 'Umhang': 'Cape', 'Sattel': 'Saddle', 'Gitarre': 'Guitar', 'Schwimmring': 'Swim ring', 'Skateboard': 'Skateboard', 'Am Hals': 'Around the neck', 'Schal': 'Scarf', 'Fliege': 'Bow tie', 'Krawatte': 'Tie', 'Schuhe': 'Shoes', 'Stiefel': 'Boots', 'Sneaker': 'Sneakers', 'Socken': 'Socks', 'Im Maul': 'In the mouth', 'Stock': 'Stick', 'Rose': 'Rose', 'Zeitung': 'Newspaper', 'Schnuller': 'Pacifier', 'Hals': 'Neck', 'Rücken': 'Back', 'Brille': 'Glasses', 'Zylinder': 'Top hat', 'Cowboyhut': 'Cowboy hat', 'Partyhut': 'Party hat', 'Krone': 'Crown', 'Schirmmütze': 'Cap', 'Sonnenbrille': 'Sunglasses', 'runde Brille': 'Round glasses', 'Ringelpullover': 'Striped jumper', 'Regenmantel': 'Raincoat', 'Bienenkostüm': 'Bee costume', 'Karohemd': 'Plaid shirt', 'Matrosenhemd': 'Sailor shirt', 'Pfotenabdrücke (Laufspur und an der Scheibe)': 'Paw prints (trail and on the glass)', 'Zerrseil (zwei Hunde ziehen daran)': 'Tug rope (two dogs pull on it)', 'Zur vollen Stunde bellen': 'Bark on the hour', 'Jahreszeit: im Winter Mütze und Schnee': 'Season: hat and snow in winter', 'Wünsche zeigen (Hunger, Durst, Spielen)': 'Show wishes (hunger, thirst, play)', 'Bellen': 'Bark', 'stumm': 'silent', 'Lautstärke beim Bellen (ganz links: stumm)': 'Bark volume (far left: silent)', 'nichts': 'none', 'Knochen': 'bone', 'oval': 'oval', 'Herz': 'heart', 'Stern': 'star', 'eckig': 'square',
    'Körper': 'Body', 'Hunde': 'Dogs', 'Allgemein': 'General', 'Desktop und System': 'Desktop and system', 'Spielzeug und Futter': 'Toys and food', 'Knickgrad': 'Fold amount', 'Lautstärke beim Bellen': 'Bark volume',
    'Farben': 'Colours', 'Fell': 'Coat', 'Bauch': 'Belly', 'Schnauze': 'Muzzle', 'Pfoten': 'Paws', 'Flecken': 'Patches', 'Augen': 'Eyes', 'Halsband': 'Collar',
    'Rosa Bäckchen': 'Rosy cheeks', 'Diesen Hund entfernen': 'Remove this dog', 'Knochen': 'Bone', 'Quietscheente': 'Rubber duck',
    'Spielzeug lässt sich mit der Maus greifen und werfen, der nächste Hund rennt hinterher. Von selbst stupsen die Hunde Ball und Ente an und nagen am Knochen.':
      'Grab and throw toys with the mouse and the nearest dog runs after them. On their own the dogs nudge the ball and the duck and gnaw on the bone.',
    'Schneller geht es auf dem Desktop: Rechtsklick auf ein Spielzeug oder einen Napf räumt es weg. Hinstellen geht hier oder über das Symbol im Infobereich unter „Spielzeug und Näpfe“; Neues fällt beim Mauspfeil herein.':
      'Quicker on the desktop: right-click a toy or a bowl to put it away. Add things here or via the tray icon under “Toys and bowls”; new items drop in at the pointer.',
    'Futter und Wasser': 'Food and water', 'Futternapf': 'Food bowl', 'Wassernapf': 'Water bowl',
    'Die Hunde fressen und trinken von selbst, bis der Napf leer ist. Ein Klick auf den Napf füllt ihn wieder, mit gedrückter Maustaste lässt er sich verschieben. Ausschalten räumt ihn weg.':
      'The dogs eat and drink on their own until the bowl is empty. Click a bowl to refill it, drag it to move it. Switch it off to put it away.',
    'Laufweg': 'Walking area', 'Größe': 'Size', 'Bedienung': 'Controls', 'Alle Hunde zum Mauspfeil holen (Strg+Alt+H)': 'Call all dogs to the pointer (Ctrl+Alt+H)',
    'Herbeirufen': 'Call', 'Mit Windows starten': 'Start with Windows', 'Hunde dürfen Fenster anstupsen': 'Dogs may nudge windows',
    'Mit dem Laufweg „ganzer Desktop“ klettern die Hunde auf die Oberkanten offener Fenster.': 'With the route “whole desktop” the dogs climb onto the top edges of open windows.',
    'Mit dem Mauszeiger über einem Hund auf und ab streichen krault ihn, Ziehen hebt ihn hoch, Rechtsklick öffnet die Tricks. Strg+Alt+H holt alle Hunde zum Mauspfeil, Strg+Alt+L wirft ein Leckerli.': 'Stroke up and down over a dog to pet it, drag to pick it up, right-click to open the tricks. Ctrl+Alt+H calls all dogs to the pointer, Ctrl+Alt+L throws a treat.',
    'Änderungen gelten sofort.': 'Changes apply immediately.', 'DesktopDogs beenden': 'Quit DesktopDogs',
    'Alter: Welpe bis erwachsen': 'Age: puppy to adult', 'Wird jeden Tag eine Stufe älter': 'Grows one step older every day', 'Sprache': 'Language', 'Uniform …': 'Uniform …', 'Was ist neu': 'What\'s new', 'Bellt: nie bis oft': 'Barks: never to often', 'Jetpack (fliegt damit)': 'Jetpack (flies with it)', 'Uniform': 'Uniform', 'Dienstgrad': 'Rank', 'Skibrille': 'Ski goggles', 'Pilotenbrille': 'Aviator glasses', 'dicke Hornbrille': 'Thick horn-rimmed glasses', 'Sternbrille': 'Star glasses', 'Kinobrille (rot und blau)': 'Cinema glasses (red and blue)', 'Pfote': 'Paw', 'Raute': 'Diamond', 'Kreuz': 'Cross', 'Ärmelfarbe': 'Sleeve colour', 'wie die Kleidung': 'same as clothing', 'eigene Farbe': 'own colour', 'Ärmel': 'Sleeves', 'Emblem: klein bis groß': 'Emblem: small to large', 'Emblem: hinten bis vorn': 'Emblem: back to front', 'Deutsche Marine': 'German Navy', 'Polizei Deutschland': 'Police Germany', 'Polizei USA': 'Police USA', 'Polizei Großbritannien': 'Police Great Britain', 'Polizei Frankreich': 'Police France', 'Carabinieri Italien': 'Carabinieri Italy', 'Kapitänsmütze / Dienstmütze zur Uniform': 'Captain\'s cap / service cap for the uniform',
    'Die passende Mütze gibt es unter Hut: „Kapitänsmütze / Dienstmütze zur Uniform“. Seeoffiziere tragen ihre Streifen am Ärmel und auf den Schulterklappen.': 'The matching cap is under Hat: “Captain\'s cap / service cap for the uniform”. Naval officers wear their stripes on the sleeves and on the shoulder boards.', 'An Termine aus DeskCalendar erinnern (bellt, bis gekrault wird)': 'Remind me of DeskCalendar appointments (barks until petted)', 'Automatisch': 'Automatic', 'Rauten': 'Diamonds', 'Wellen': 'Waves', 'Schachbrett': 'Chequered', 'Schnitt': 'Cut', 'Pullover (Rumpfmitte)': 'Jumper (mid body)', 'Anzug (ganzer Körper, Rute schaut heraus)': 'Suit (whole body, tail pokes out)',
    'Am Hals': 'At the neck', 'Halsband darüber': 'Collar on top', 'Fliege statt Halsband': 'Bow tie instead of collar', 'Emblem an der Seite': 'Emblem on the side', 'keins': 'none', 'Kreis': 'Circle', 'Herz': 'Heart', 'Stern': 'Star', 'Bündchen, Fliege': 'Cuffs, bow tie', 'Emblem': 'Emblem', 'Ärmel: ohne bis lang': 'Sleeves: none to long', 'Fellmuster malen': 'Paint coat markings', 'Farbe': 'Colour', 'Pinselgröße': 'Brush size', 'Radierer': 'Eraser', 'Alles löschen': 'Clear all',
    'Links der Rumpf von der Seite (der Hund schaut nach rechts, beide Seiten werden gleich bemalt), rechts der Kopf von vorn. Beine, Ohren und Rute behalten ihre Farbe.': 'Left: the body from the side (the dog faces right, both sides are painted alike). Right: the head from the front. Legs, ears and tail keep their colour.',
    'Frisbee (segelt beim Werfen)': 'Frisbee (glides when thrown)', 'Stöckchen': 'Stick', 'Schlafplätze': 'Places to sleep', 'Körbchen': 'Dog bed', 'Hundehütte': 'Kennel',
    'Ein müder Hund geht von selbst zu einem freien Schlafplatz und legt sich hinein. Körbchen und Hütte lassen sich mit gedrückter Maustaste verschieben.': 'A tired dog walks to a free place on its own and lies down in it. Drag the bed and the kennel to move them.',
    'Seifenblasen gibt es im Rechtsklick-Menü eines Hundes.': 'Soap bubbles are in a dog\'s right-click menu.',
    'Tagesform: morgens munter, abends müde, Nickerchen zwischendurch': 'Time of day: lively in the morning, tired at night, naps in between',
    'Mauszeiger beachten': 'Notice the pointer', 'gar nicht': 'never', 'ab und zu': 'now and then', 'oft': 'often', 'An Pausen erinnern': 'Break reminder', 'aus': 'off',
    'alle 20 Minuten': 'every 20 minutes', 'alle 30 Minuten': 'every 30 minutes', 'alle 45 Minuten': 'every 45 minutes', 'jede Stunde': 'every hour', 'alle 90 Minuten': 'every 90 minutes',
    'Steht der Mauszeiger eine Weile still, kommt ein Hund hin und bettelt. Für die Pause zählt nur die Zeit, in der am Rechner gearbeitet wird.': 'When the pointer rests for a while, a dog comes over and begs. Only time spent working at the computer counts towards the break.',
    'Zufallshund': 'Random dog', 'Ab und zu erscheint eine Tür, ein zufällig erstellter Hund kommt heraus, bleibt eine Weile und geht durch eine Tür wieder.': 'Now and then a door appears, a randomly created dog comes out, stays for a while and leaves through a door again.', 'Zufallshund kommt zu Besuch': 'Random dog comes to visit', 'Kommt etwa': 'Comes about', 'Bleibt': 'Stays', 'Jetzt einen vorbeischicken': 'Send one over now', 'Kopfnicken zur Musik': 'Nodding to music', 'Die Hunde nicken auf Schläge im gewählten Frequenzbereich. Der Pegel zeigt live, was gerade ankommt; der Strich ist die Schwelle.': 'The dogs nod to beats in the chosen frequency range. The meter shows live what is coming in; the line marks the threshold.', 'Stärke': 'Strength', 'Empfindlichkeit': 'Sensitivity', 'Frequenz von': 'Frequency from', 'Frequenz bis': 'Frequency to', 'Speicherplätze': 'Slots', 'Legt die aktuellen Einstellungen samt Hunden, Spielzeug und Näpfen ab und holt sie später wieder.': 'Stores the current settings including dogs, toys and bowls, and brings them back later.', 'Erinnerungen': 'Reminders', '+ Erinnerung': '+ Reminder', 'Zur eingestellten Uhrzeit bellt ein Hund und zeigt den Text in einer Sprechblase, jeden Tag.': 'At the set time a dog barks and shows the text in a speech bubble, every day.',
  };
  if (en) {
    document.documentElement.lang = 'en';
    const lauf = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = lauf.nextNode());) { const k = n.nodeValue.trim(); if (EN[k]) n.nodeValue = n.nodeValue.replace(k, EN[k]); }
    document.getElementById('name').placeholder = 'no name: bone';
    document.getElementById('zu').title = 'Close (Esc)';
  }
  const FARBWORT = [['Französische Bulldogge', 'French Bulldog'], ['Bulldogge', 'Frenchie'], ['Mops', 'Pug'], ['Dackel', 'Dachshund'], ['Beige', 'Fawn'], ['Schwarzrot', 'Black & Tan'],
    ['Schwarz', 'Black'], ['Creme', 'Cream'], ['Blaugrau', 'Blue'], ['Schecke', 'Pied'], ['Rotbraun', 'Red'], ['Gold', 'Golden'], ['Schoko', 'Chocolate']];
  const vorlagenName = n => (en ? FARBWORT.reduce((s, [de, e2]) => s.replace(de, e2), n) : n);
  let aktiv = Math.max(0, hunde.findIndex(h => h.id === system.wahl));
  let tab = 'koerper';
  const HUNDTABS = ['koerper', 'ohren', 'farben', 'zubehoer'], hundTab = () => HUNDTABS.includes(tab);

  const $ = id => document.getElementById(id);
  const FARBFELDER = ['fell', 'bauch', 'schnauze', 'ohr', 'pfote', 'fleck', 'iris', 'band', 'schleifeFarbe', 'pulliFarbe', 'hutFarbe', 'tragenFarbe', 'halsFarbe', 'schuhFarbe', 'maulFarbe', 'pulliFarbe2', 'pulliBund', 'pulliEmblemFarbe', 'pulliAermelFarbe'];
  const WAHLFELDER = ['zeichnung', 'ohren', 'rute', 'schleife', 'pulli', 'schild', 'po', 'bellTon', 'hut', 'brille', 'tragen', 'hals', 'schuhe', 'maul', 'pulliMuster', 'pulliSchnitt', 'pulliKragen', 'pulliEmblem', 'pulliAermelArt', 'uniform', 'rang'];
  // Offiziersdienstgrade, vom niedrigsten zum höchsten
  const RAENGE = {
    marineDE: ['Leutnant zur See', 'Oberleutnant zur See', 'Kapitänleutnant', 'Stabskapitänleutnant', 'Korvettenkapitän', 'Fregattenkapitän', 'Kapitän zur See', 'Flottillenadmiral', 'Konteradmiral', 'Vizeadmiral', 'Admiral'],
    navyUS: ['Ensign', 'Lieutenant (junior grade)', 'Lieutenant', 'Lieutenant Commander', 'Commander', 'Captain', 'Rear Admiral (lower half)', 'Rear Admiral', 'Vice Admiral', 'Admiral', 'Fleet Admiral'],
  };
  const fuelleRaenge = (uniform, rang) => { const l = RAENGE[uniform] || [], r = $('rang'); r.replaceChildren(...l.map((n, i) => new Option(n, String(i)))); $('rangZeile').hidden = !l.length; r.value = String(Math.max(0, Math.min(l.length - 1, Number(rang) || 0))); };
  const REGLER = { ohrGr: 1, knick: 0.5, spitz: 0.3, schwung: 1, figur: 1, kopf: 1, schnL: 0, beinL: 1, beinD: 1, rumpfL: 1, hals: 0, brust: 0, taille: 0, ruecken: 0, maehne: 0, locken: 0, gross: 1, pulliDichte: 1, kopfB: 1, schnB: 1, welpe: 0, pulliAermel: 0, pulliEmblemGr: 1, pulliEmblemLage: 0, bellLust: 1 };
  const rassenName = r => { const R = rassen[r] || rassen.mops; return en ? R.en.replace('French ', '') : R.name.replace('Französische ', ''); };
  for (const [k, r] of Object.entries(rassen)) $('rasse').append(new Option(en ? r.en : r.name, k));
  const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  const sende = () => api.speichereHunde(hunde);

  function zeichneReiter() {
    const r = $('reiter'); r.textContent = '';
    hunde.forEach((h, i) => {
      const b = document.createElement('button');
      const punkt = document.createElement('i'); punkt.style.background = h.fell;
      b.append(punkt, h.name || rassenName(h.rasse) + ' ' + (i + 1));
      if (i === aktiv && hundTab()) b.className = 'an';
      b.onclick = () => { aktiv = i; if (!hundTab()) zeigeTab('koerper'); zeichne(); };
      r.append(b);
    });
    const neu = document.createElement('button');
    neu.className = 'neu'; neu.textContent = tx('+ Hund', '+ Dog'); neu.disabled = hunde.length >= hoechstens;
    neu.onclick = () => {
      // Abwechselnd Mops und Bulldogge vorschlagen
      const namen = Object.keys(vorlagen), v = namen[hunde.length % namen.length];
      hunde.push({ id: neueId(), name: '', ...vorlagen[v], welpe: 1, waechst: true, alterTag: '' }); // neue Hunde sind erst einmal Welpen
      aktiv = hunde.length - 1; sende(); zeichne();
    };
    r.append(neu);
    $('anzahl').textContent = tx(hunde.length + ' von höchstens ' + hoechstens + ' Hunden', hunde.length + ' of up to ' + hoechstens + ' dogs');
    $('entfernen').disabled = hunde.length <= 1;
  }

  // Kopfzeile: Name, Steckbrief und ein kleines Bild in den Farben des Hundes
  function zeichneKopf() {
    const h = hunde[aktiv];
    if (hundTab()) {
      $('titel').textContent = h.name || rassenName(h.rasse);
      const z = $('zeichnung'), o = $('ohren');
      $('untertitel').textContent = (en ? rassen[h.rasse].en : rassen[h.rasse].name) + ' · ' + (z.selectedOptions[0] ? z.selectedOptions[0].textContent : '') + ' · ' + (o.selectedOptions[0] ? o.selectedOptions[0].textContent.replace(/ \(.*/, '') : '');
    } else {
      $('titel').textContent = tab === 'spielen' ? tx('Spielzeug und Futter', 'Toys and food') : tx('Desktop und System', 'Desktop and system');
      $('untertitel').textContent = tx('Gilt für alle Hunde.', 'Applies to all dogs.');
    }
    for (const el of document.querySelectorAll('#vorschau [data-f]')) el.setAttribute('fill', h[el.dataset.f]);
  }
  function zeigeTab(t2) {
    tab = t2;
    for (const x of document.querySelectorAll('[data-tab]')) x.classList.toggle('an', x.dataset.tab === tab);
    for (const f of document.querySelectorAll('.feld')) f.hidden = f.dataset.feld !== tab;
    $('hundtabs').hidden = !hundTab();
    zeichneReiter(); zeichneKopf();
  }

  function zeichne() {
    zeichneReiter();
    const h = hunde[aktiv];
    $('name').value = h.name || '';
    $('rasse').value = h.rasse;
    $('vorlage').value = '';
    for (const f of WAHLFELDER) $(f).value = h[f];
    for (const f of FARBFELDER) $(f).value = h[f];
    $('baeckchen').checked = !!h.baeckchen; $('musik').checked = h.musik !== false;
    for (const f of Object.keys(REGLER)) $(f).value = h[f] ?? REGLER[f];
    $('welpe').value = 1 - (h.welpe ?? 0); $('waechst').checked = !!h.waechst; // die Skala läuft vom Welpen (links) zum erwachsenen Hund
    zeichneRute(); zeichneKopf(); $('eigenBlock').hidden = h.pulli !== 'eigen'; $('uniformBlock').hidden = h.pulli !== 'uniform'; fuelleRaenge(h.uniform, h.rang);
    ladeMuster();
  }

  // Fellmuster malen: links der Rumpf von der Seite, rechts der Kopf von vorn; gespeichert wird ein kleines PNG im Hund
  const malbild = $('malbild'), mg = malbild.getContext('2d'), farbe = document.createElement('canvas');
  farbe.width = 256; farbe.height = 128;
  const fg = farbe.getContext('2d', { willReadFrequently: true });
  let radiert = false, malt = null, malNr = 0;
  function zeichneMalbild() {
    const h = hunde[aktiv];
    mg.clearRect(0, 0, 512, 256);
    mg.lineWidth = 1.5; mg.strokeStyle = 'rgba(0,0,0,.22)';
    mg.fillStyle = h.fell; mg.beginPath(); mg.ellipse(128, 128, 120, 120, 0, 0, Math.PI * 2); mg.fill(); mg.stroke();
    mg.fillStyle = h.bauch; mg.beginPath(); mg.ellipse(150, 205, 78, 38, 0, 0, Math.PI * 2); mg.fill();
    mg.fillStyle = h.fell; mg.beginPath(); mg.ellipse(384, 128, 120, 120, 0, 0, Math.PI * 2); mg.fill(); mg.stroke();
    mg.fillStyle = h.schnauze; mg.beginPath(); mg.ellipse(384, 170, 52, 34, 0, 0, Math.PI * 2); mg.fill();
    mg.drawImage(farbe, 0, 0, 512, 256);
    // Anhaltspunkte: Augen und Nase am Kopf, Richtung am Rumpf
    mg.fillStyle = '#15100d';
    for (const x of [-1, 1]) { mg.beginPath(); mg.ellipse(384 + x * 50, 116, 15, 17, 0, 0, Math.PI * 2); mg.fill(); }
    mg.beginPath(); mg.ellipse(384, 148, 11, 8, 0, 0, Math.PI * 2); mg.fill();
    mg.fillStyle = 'rgba(0,0,0,.5)'; mg.font = '600 13px "Segoe UI", sans-serif'; mg.textAlign = 'center';
    mg.fillText(tx('Rücken', 'back'), 128, 22); mg.fillText(tx('Bauch', 'belly'), 128, 246); mg.fillText(tx('vorn →', 'front →'), 212, 132); mg.fillText(tx('← hinten', '← rear'), 44, 132);
  }
  function ladeMuster() {
    const h = hunde[aktiv], nr = ++malNr;
    fg.clearRect(0, 0, 256, 128);
    zeichneMalbild();
    if (!h.muster) return;
    const bild = new Image();
    bild.onload = () => { if (nr !== malNr) return; fg.clearRect(0, 0, 256, 128); fg.drawImage(bild, 0, 0, 256, 128); zeichneMalbild(); };
    bild.src = h.muster;
  }
  const malOrt = ev => { const r = malbild.getBoundingClientRect(); return [(ev.clientX - r.left) * 256 / r.width, (ev.clientY - r.top) * 128 / r.height]; };
  function tupfe(von, nach) {
    const r = Number($('malGr').value) / 4, weit = Math.hypot(nach[0] - von[0], nach[1] - von[1]), n = Math.max(1, Math.ceil(weit / Math.max(1, r / 2)));
    fg.globalCompositeOperation = radiert ? 'destination-out' : 'source-over'; fg.fillStyle = $('malFarbe').value;
    for (let i = 0; i <= n; i++) { const u = i / n; fg.beginPath(); fg.arc(von[0] + (nach[0] - von[0]) * u, von[1] + (nach[1] - von[1]) * u, r, 0, Math.PI * 2); fg.fill(); }
    fg.globalCompositeOperation = 'source-over';
    zeichneMalbild();
  }
  const sichereMuster = () => {
    const d = fg.getImageData(0, 0, 256, 128).data; let leer = true;
    for (let i = 3; i < d.length; i += 4) if (d[i]) { leer = false; break; }
    hunde[aktiv].muster = leer ? '' : farbe.toDataURL('image/png'); sende();
  };
  malbild.onpointerdown = ev => { if (ev.button !== 0) return; malt = malOrt(ev); try { malbild.setPointerCapture(ev.pointerId); } catch { /* ohne Fang geht es auch */ } tupfe(malt, malt); };
  malbild.onpointermove = ev => { if (!malt) return; const p = malOrt(ev); tupfe(malt, p); malt = p; };
  malbild.onpointerup = malbild.onpointercancel = () => { if (!malt) return; malt = null; sichereMuster(); };
  $('malRadier').onclick = () => { radiert = !radiert; $('malRadier').classList.toggle('an', radiert); };
  $('malFarbe').addEventListener('input', () => { radiert = false; $('malRadier').classList.remove('an'); });
  $('malLeer').onclick = () => { fg.clearRect(0, 0, 256, 128); zeichneMalbild(); sichereMuster(); };

  // Vorlagen-Auswahl füllen
  const vw = $('vorlage');
  vw.append(new Option(tx('– auswählen –', '– choose –'), ''));
  for (const name of Object.keys(vorlagen)) vw.append(new Option(vorlagenName(name), name));
  vw.onchange = () => {
    if (!vw.value) return;
    const h = hunde[aktiv];
    hunde[aktiv] = { id: h.id, name: h.name, ...vorlagen[vw.value] };
    sende(); zeichne();
  };

  $('name').oninput = ev => { hunde[aktiv].name = ev.target.value.slice(0, 20); sende(); zeichneReiter(); zeichneKopf(); };
  $('rasse').onchange = ev => {
    // Die Rasse bestimmt Körperbau und schlägt die passenden Ohren und die Rute vor; Farben bleiben.
    const h = hunde[aktiv];
    h.rasse = ev.target.value;
    const v = vorlagen[rassen[h.rasse].vorlage];
    h.ohren = v.ohren; h.rute = v.rute;
    for (const f of Object.keys(REGLER)) if (f !== 'schwung' && f !== 'gross' && f !== 'pulliDichte' && f !== 'welpe' && f !== 'bellLust' && !f.startsWith('pulli')) h[f] = v[f] ?? REGLER[f]; // Körperbau der Rasse als Ausgangswert
    sende(); zeichne();
  };
  for (const f of WAHLFELDER) $(f).onchange = ev => {
    const h = hunde[aktiv];
    h[f] = ev.target.value;
    if (f === 'rute' && h.rute === 'eigen' && !(h.rutePunkte && h.rutePunkte.length > 1)) h.rutePunkte = KNICK.map(p => [...p]);
    sende(); zeichneRute(); zeichneKopf();
  };

  // Rute selbst zeichnen: Seitenansicht, Ansatz am orangen Punkt; 1 Welt-Einheit = MASS Bildpunkte
  const bild = $('rutenbild'), g = bild.getContext('2d'), MASS = 300, AX = 70, AY = 165;
  const KNICK = [[0, 0], [0.05, 0.12], [0.09, 0.27], [0.13, 0.3], [0.27, 0.27], [0.4, 0.2]];
  let strich = null;
  function zeichneRute() {
    const h = hunde[aktiv];
    $('zeichnen').classList.toggle('an', h.rute === 'eigen');
    if (h.rute !== 'eigen') return;
    g.clearRect(0, 0, bild.width, bild.height);
    // angedeuteter Rumpf
    g.fillStyle = h.fell; g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1.5;
    g.beginPath(); g.ellipse(AX - 95, AY + 5, 115, 82, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    const punkte = strich || (h.rutePunkte || []).map(([u, v]) => [AX + u * MASS, AY - v * MASS]);
    if (punkte.length > 1) {
      g.strokeStyle = h.fell; g.lineWidth = 30; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); punkte.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1.5; g.setLineDash([4, 4]);
      g.beginPath(); punkte.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.setLineDash([]);
    }
    // Knoten: der orange Ansatz sitzt fest, die weißen lassen sich verschieben
    punkte.forEach(([x, y], i) => {
      g.fillStyle = i ? '#ffffff' : '#e8792b'; g.strokeStyle = '#3a2c27'; g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, i ? 7 : 8, 0, Math.PI * 2); g.fill(); g.stroke();
    });
  }
  const ort = ev => { const r = bild.getBoundingClientRect(); return [(ev.clientX - r.left) * bild.width / r.width, (ev.clientY - r.top) * bild.height / r.height]; };
  const alsBild = ([u, v]) => [AX + u * MASS, AY - v * MASS], alsWelt = ([x, y]) => [+((x - AX) / MASS).toFixed(3), +((AY - y) / MASS).toFixed(3)];
  const knotenBei = p => (hunde[aktiv].rutePunkte || []).findIndex(k => { const b = alsBild(k); return Math.hypot(b[0] - p[0], b[1] - p[1]) < 14; });
  let zug = -1;
  // Klick auf freie Fläche hängt einen Knoten an, Knoten lassen sich ziehen, Rechtsklick entfernt einen
  bild.onpointerdown = ev => {
    if (ev.button !== 0) return;
    const h = hunde[aktiv], p = ort(ev);
    if (!(h.rutePunkte && h.rutePunkte.length)) h.rutePunkte = [[0, 0]];
    zug = knotenBei(p);
    if (zug < 0 && h.rutePunkte.length < 16) { h.rutePunkte.push(alsWelt(p)); zug = h.rutePunkte.length - 1; sende(); }
    if (zug === 0) zug = -1;
    bild.setPointerCapture(ev.pointerId); zeichneRute();
  };
  bild.onpointermove = ev => { if (zug < 1) return; hunde[aktiv].rutePunkte[zug] = alsWelt(ort(ev)); zeichneRute(); sende(); };
  bild.onpointerup = bild.onpointercancel = () => { zug = -1; };
  bild.oncontextmenu = ev => {
    ev.preventDefault();
    const h = hunde[aktiv], i = knotenBei(ort(ev));
    if (i > 0 && h.rutePunkte.length > 2) { h.rutePunkte.splice(i, 1); sende(); zeichneRute(); }
  };
  $('ruteNeu').onclick = () => { hunde[aktiv].rutePunkte = [[0, 0], [0.12, 0.1]]; sende(); zeichneRute(); };
  for (const f of FARBFELDER) $(f).oninput = ev => { hunde[aktiv][f] = ev.target.value; sende(); zeichneKopf(); if (f === 'fell') { zeichneReiter(); zeichneRute(); } if (f === 'fell' || f === 'bauch' || f === 'schnauze') zeichneMalbild(); };
  // Kleidung gewählt: passende Grundfarbe vorschlagen
  $('uniform').addEventListener('change', ev => fuelleRaenge(ev.target.value, $('rang').value));
  $('pulli').addEventListener('change', ev => { $('eigenBlock').hidden = ev.target.value !== 'eigen'; $('uniformBlock').hidden = ev.target.value !== 'uniform'; const f = { astronaut: '#eef1f4', superheld: '#2f6fd0', hoodie: '#7a7f8c', latzhose: '#3f6aa8', bademantel: '#f4f1ea', dino: '#5aa646', hai: '#7d93a8', skelett: '#17171c', tracht: '#7a5230', weihnacht: '#c62f2f', jaeger: '#4a6b3a', jacke: '#3f6fb5', ringel: '#d6336c', regen: '#f2c230', biene: '#f5c518', karo: '#c0392b', matrose: '#1f3f7a', punkte: '#d6336c', hawaii: '#2f8fd6', trikot: '#c62f2f', smoking: '#22222a', regenbogen: '#7b4fd6', tarn: '#6b7a45', herzen: '#e8508a', warn: '#f28a1e' }[ev.target.value]; if (f) { hunde[aktiv].pulliFarbe = f; $('pulliFarbe').value = f; sende(); } });
  for (const f of Object.keys(REGLER)) $(f).oninput = ev => { hunde[aktiv][f] = Number(ev.target.value); sende(); };
  $('welpe').oninput = ev => { hunde[aktiv].welpe = Math.round((1 - Number(ev.target.value)) * 10) / 10; sende(); };
  $('waechst').onchange = ev => { hunde[aktiv].waechst = ev.target.checked; sende(); };
  $('baeckchen').onchange = ev => { hunde[aktiv].baeckchen = ev.target.checked; sende(); };
  $('musik').onchange = ev => { hunde[aktiv].musik = ev.target.checked; sende(); };
  $('entfernen').onclick = () => {
    if (hunde.length <= 1) return;
    hunde.splice(aktiv, 1);
    aktiv = Math.min(aktiv, hunde.length - 1);
    sende(); zeichne();
  };

  // Reiter Aussehen | System
  for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => zeigeTab(b.dataset.tab);
  // System: Laufweg, Größe, Autostart, Herbeirufen, Beenden
  const wahlreihe = (id, eintraege, wert, setze) => {
    const r = $(id); r.textContent = '';
    for (const [w, name] of eintraege) {
      const b = document.createElement('button'); b.textContent = name; b.classList.toggle('an', w === wert);
      b.onclick = () => { setze(w); wahlreihe(id, eintraege, w, setze); };
      r.append(b);
    }
  };
  wahlreihe('weg', [['leiste', tx('Auf der Taskleiste', 'On the taskbar')], ['frei', tx('Ganzer Desktop', 'Whole desktop')]], system.weg === 'frei' ? 'frei' : 'leiste', w => api.setzeSystem({ weg: w }));
  wahlreihe('groesse', system.groessen, system.groesse, w => api.setzeSystem({ groesse: w }));
  let dinge = [...(system.spielzeug || [])];
  for (const b of document.querySelectorAll('[data-ding]')) {
    b.checked = dinge.includes(b.dataset.ding);
    b.onchange = () => { dinge = dinge.filter(a => a !== b.dataset.ding); if (b.checked) dinge.push(b.dataset.ding); api.setzeSystem({ spielzeug: dinge }); };
  }
  api.aufSpielzeug(liste => { dinge = [...liste]; for (const b of document.querySelectorAll('[data-ding]')) b.checked = dinge.includes(b.dataset.ding); });
  { // Speicherplätze: ablegen, laden, leeren
    const tx = (de, e2) => (en ? e2 : de), feld = $('plaetze');
    const zeige = liste => {
      feld.textContent = '';
      liste.forEach((p, i) => {
        const z = document.createElement('div'); z.className = 'platz';
        const l = document.createElement('div'), name = document.createElement('input'), info = document.createElement('small');
        name.type = 'text'; name.maxLength = 40; name.placeholder = tx('Platz ', 'Slot ') + (i + 1); name.value = p ? p.name : '';
        info.textContent = p ? p.anzahl + (p.anzahl === 1 ? tx(' Hund', ' dog') : tx(' Hunde', ' dogs')) + (p.hunde.length ? ' (' + p.hunde.join(', ') + ')' : '') + ' · ' + new Date(p.zeit).toLocaleString(en ? 'en-GB' : 'de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : tx('leer', 'empty');
        l.append(name, info);
        const knopf = (text, was, aus, rot) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'knopf' + (rot ? ' rot' : ''); b.textContent = text; b.disabled = !!aus; b.onclick = async () => zeige(await api.platz({ nr: i, was, name: name.value.trim() })); return b; };
        z.append(l, knopf(tx('Ablegen', 'Save'), 'ablegen'), knopf(tx('Laden', 'Load'), 'laden', !p), knopf(tx('Leeren', 'Clear'), 'leeren', !p, true));
        feld.append(z);
      });
    };
    api.plaetze().then(zeige);
  }
  { // Zufallshund
    const z = { an: false, alleMin: 30, bleibMin: 5, ...(system.zufall || {}) }, min = n => (n >= 60 ? (n / 60) + (en ? (n === 60 ? ' hour' : ' hours') : (n === 60 ? ' Stunde' : ' Stunden')) : n + (en ? (n === 1 ? ' minute' : ' minutes') : (n === 1 ? ' Minute' : ' Minuten')));
    for (const n of system.gastAlle || []) $('gastAlle').append(new Option((en ? 'every ' : 'alle ') + min(n), n));
    for (const n of system.gastBleib || []) $('gastBleib').append(new Option(min(n), n));
    $('gastAn').checked = z.an; $('gastAlle').value = z.alleMin; $('gastBleib').value = z.bleibMin;
    $('gastAn').onchange = ev => api.setzeSystem({ zufall: { an: ev.target.checked } });
    $('gastAlle').onchange = ev => api.setzeSystem({ zufall: { alleMin: Number(ev.target.value) } });
    $('gastBleib').onchange = ev => api.setzeSystem({ zufall: { bleibMin: Number(ev.target.value) } });
    $('gastJetzt').onclick = () => api.aktion('gastJetzt');
  }
  { // Kopfnicken: Regler und Live-Pegel (gleiche Schlag-Erkennung wie bei den Hunden)
    const n = { staerke: 1, empf: 1, von: 20, bis: 110, ...(system.nick || {}) }, tx = (de, e2) => (en ? e2 : de);
    const lage = b => Math.max(0, Math.min(1, (Math.log10(Math.max(b, 1e-5)) + 4) / 3)); // 0,0001 … 0,1 logarithmisch
    const zeige = () => {
      $('nickStaerkeW').textContent = Math.round(n.staerke * 100) + ' %'; $('nickEmpfW').textContent = Math.round(n.empf * 100) + ' %';
      $('nickVonW').textContent = n.von + ' Hz'; $('nickBisW').textContent = n.bis + ' Hz';
      $('pegelStrich').style.left = 'calc(' + lage(0.002 / n.empf) * 100 + '% - 1px)';
    };
    const setze = () => { zeige(); api.setzeSystem({ nick: { ...n } }); };
    $('nickStaerke').value = n.staerke; $('nickEmpf').value = Math.log2(n.empf); $('nickVon').value = n.von; $('nickBis').value = n.bis;
    $('nickStaerke').oninput = ev => { n.staerke = Number(ev.target.value); setze(); };
    $('nickEmpf').oninput = ev => { n.empf = +Math.pow(2, Number(ev.target.value)).toFixed(3); setze(); };
    $('nickVon').oninput = ev => { n.von = Number(ev.target.value); if (n.bis < n.von + 20) { n.bis = Math.min(1000, n.von + 20); $('nickBis').value = n.bis; } setze(); };
    $('nickBis').oninput = ev => { n.bis = Number(ev.target.value); if (n.bis < n.von + 20) { n.von = Math.max(0, n.bis - 20); $('nickVon').value = n.von; } setze(); };
    let mittel = null, pulsT = -1e9, pulsZ = 0, zuletzt = -1e9, zeigt = 0;
    api.aufBass(b => {
      const nun = performance.now(); zuletzt = nun;
      mittel = mittel == null ? b : mittel + (b - mittel) * 0.06;
      if (b > 0.002 / n.empf && b > mittel * 1.3 && nun - pulsT > 230) { pulsT = nun; pulsZ++; $('pegelLampe').classList.add('an'); setTimeout(() => $('pegelLampe').classList.remove('an'), 120); }
      zeigt = Math.max(b, zeigt * 0.8); $('pegelBalken').style.width = lage(zeigt) * 100 + '%';
    });
    setInterval(() => {
      const nun = performance.now();
      if (nun - pulsT > 2500) pulsZ = 0;
      if (nun - zuletzt > 400) { zeigt = 0; $('pegelBalken').style.width = '0'; }
      $('pegelWort').textContent = pulsZ >= 3 && nun - pulsT < 1500 ? tx('Takt erkannt – die Hunde nicken', 'Beat detected – the dogs are nodding') : nun - zuletzt > 400 ? tx('Stille', 'Silence') : tx('Ton, aber kein Takt über der Schwelle', 'Sound, but no beat above the threshold');
    }, 200);
    zeige();
  }
  $('autostart').checked = !!system.autostart;
  $('autostart').onchange = ev => api.setzeSystem({ autostart: ev.target.checked });
  $('stupsen').checked = !!system.stupsen;
  $('stupsen').onchange = ev => api.setzeSystem({ stupsen: ev.target.checked });
  $('termineZeile').hidden = !system.deskCalendar;
  if (system.mitUpdate === false) $('updates').closest('label').style.display = 'none'; // öffentliche Fassung: kein Update-Dienst, also auch kein Schalter
  for (const k of ['stunde', 'saison', 'wuensche', 'spuren', 'updates', 'tagesform', 'termine']) { $(k).checked = system[k] !== false; $(k).onchange = ev => api.setzeSystem({ [k]: ev.target.checked }); }
  for (const b of $('sprache').querySelectorAll('button')) { b.classList.toggle('an', b.dataset.w === (system.sprachWahl || 'auto')); b.onclick = () => api.setzeSystem({ sprache: b.dataset.w }); }
  $('mausLust').value = system.mausLust || 'normal';
  $('mausLust').onchange = ev => api.setzeSystem({ mausLust: ev.target.value });
  $('pauseMin').value = String(system.pauseMin || 0);
  $('pauseMin').onchange = ev => api.setzeSystem({ pauseMin: Number(ev.target.value) });
  // Erinnerungen: Uhrzeit und Text, höchstens acht
  let erinn = (system.erinnerungen || []).map(r => ({ zeit: r.zeit, text: r.text || '' }));
  const sendeErinn = () => api.setzeSystem({ erinnerungen: erinn });
  function zeichneErinn() {
    const feld = $('erinnerungen'); feld.textContent = '';
    erinn.forEach((r, i) => {
      const z = document.createElement('div'); z.className = 'erinn';
      const zeit = document.createElement('input'); zeit.type = 'time'; zeit.value = r.zeit;
      const text = document.createElement('input'); text.type = 'text'; text.maxLength = 60; text.value = r.text; text.placeholder = tx('Woran soll der Hund erinnern?', 'What should the dog remind you of?');
      const weg = document.createElement('button'); weg.className = 'knopf rot'; weg.textContent = '✕'; weg.title = tx('Entfernen', 'Remove');
      zeit.onchange = () => { if (zeit.value) { r.zeit = zeit.value.slice(0, 5); sendeErinn(); } };
      text.onchange = () => { r.text = text.value.slice(0, 60); sendeErinn(); };
      weg.onclick = () => { erinn.splice(i, 1); sendeErinn(); zeichneErinn(); };
      z.append(zeit, text, weg); feld.append(z);
    });
    $('erinnNeu').disabled = erinn.length >= 8;
  }
  $('erinnNeu').onclick = () => { if (erinn.length >= 8) return; erinn.push({ zeit: '12:00', text: '' }); sendeErinn(); zeichneErinn(); };
  zeichneErinn();
  $('laut').value = system.laut ?? 0.4;
  $('laut').onchange = ev => { api.setzeSystem({ laut: Number(ev.target.value) }); system.laut = Number(ev.target.value); };
  // Probehören beim Auswählen
  $('bellTon').addEventListener('change', ev => { if (ev.target.value === 'aus') return; const a = new Audio('ton/bell' + ev.target.value.padStart(2, '0') + '.mp3'); a.volume = Math.max(0.15, Number($('laut').value) || 0.4); a.play().catch(() => {}); });
  $('hut').addEventListener('change', ev => { const f = { zylinder: '#2b2b33', cowboy: '#8a5a33', party: '#7b4fd6', krone: '#f0c030', kappe: '#d6336c', bommel: '#2f7fd6', koch: '#fbfbfb', stroh: '#e2c275', zauber: '#3b3f9e', helm: '#f2c230', astronaut: '#e9edf2', tracht: '#3d5a35', geweih: '#8a5a33', halo: '#f6d24a', propeller: '#3fae5a', blume: '#ff8fb5', pirat: '#22222a', wikinger: '#9aa3ad', baske: '#b3202a', fez: '#b3202a', sombrero: '#e2c275', kopfhoerer: '#d6336c', stirnband: '#e23b3b', einhorn: '#f6e7b0', teufel: '#c62f2f', katze: '#2b2b33' }[ev.target.value]; if (f) { hunde[aktiv].hutFarbe = f; $('hutFarbe').value = f; sende(); } });
  $('tragen').addEventListener('change', ev => { const f = { rucksack: '#3f6fb5', schmetter: '#b05fd6', jetpack: '#d2483a', umhang: '#c62f2f', sattel: '#8a5a33', gitarre: '#d99a3a', schwimmring: '#e23b3b', skateboard: '#3fae5a' }[ev.target.value]; if (f) { hunde[aktiv].tragenFarbe = f; $('tragenFarbe').value = f; sende(); } });
  const hinweis = t => { $('dateiHinweis').textContent = t; };
  $('exportEins').onclick = async () => { const r = await api.exportHunde(hunde[aktiv].id); if (r.ok) hinweis(tx('Hund exportiert.', 'Dog exported.')); else if (r.fehler) hinweis(r.fehler); };
  $('exportAlle').onclick = async () => { const r = await api.exportHunde('alle'); if (r.ok) hinweis(tx(r.anzahl + ' Hunde exportiert.', r.anzahl + ' dogs exported.')); else if (r.fehler) hinweis(r.fehler); };
  $('importHunde').onclick = async () => {
    const r = await api.importHunde();
    if (r.ok) { hunde = r.hunde.map(h => ({ ...h })); aktiv = hunde.length - 1; zeichne(); hinweis(tx(r.anzahl + (r.anzahl === 1 ? ' Hund' : ' Hunde') + ' importiert.', r.anzahl + (r.anzahl === 1 ? ' dog' : ' dogs') + ' imported.') + (r.uebrig ? ' ' + tx(r.uebrig + ' weitere passten nicht mehr (höchstens ' + hoechstens + ').', r.uebrig + ' more did not fit (up to ' + hoechstens + ').') : '')); }
    else if (r.fehler) hinweis(r.fehler);
  };
  $('rufen').onclick = () => api.aktion('rufen');
  $('beenden').onclick = () => api.aktion('beenden');
  $('zu').onclick = () => api.aktion('zu');
  addEventListener('keydown', ev => { if (ev.key === 'Escape') api.aktion('zu'); });
  api.aufWahl(id => { const i = hunde.findIndex(h => h.id === id); if (i >= 0) { aktiv = i; zeichne(); } });

  zeichne();
})();

// Was ist neu: Liste der Fassungen (app/changelog.js)
(() => {
  const ziel = document.getElementById('neues'); if (!ziel || !window.CHANGELOG) return;
  for (const [fassung, datum, punkte] of window.CHANGELOG) {
    const k = document.createElement('div'); k.style.margin = '0 0 9px';
    const kopf = document.createElement('b'); kopf.textContent = fassung + ' · ' + datum; k.append(kopf);
    const ul = document.createElement('ul'); ul.style.cssText = 'margin:3px 0 0;padding-left:18px';
    for (const p of punkte) { const li = document.createElement('li'); li.textContent = p; ul.append(li); }
    k.append(ul); ziel.append(k);
  }
})();
