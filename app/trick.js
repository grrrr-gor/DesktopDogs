// Rechtsklick-Menü am Hund: schickt den gewählten Trick an den Hauptprozess.
(async () => {
  const api = window.hunde, wer = await api.trickHund();
  const EN = { 'Sitz': 'Sit', 'Platz': 'Down', 'Gib Pfote': 'Shake a paw', 'Männchen': 'Sit pretty', 'Tanzen': 'Dance', 'Salto': 'Backflip', 'Rute jagen': 'Chase tail', 'Strecken': 'Stretch', 'Skateboard': 'Skateboard', 'Seilspringen': 'Skip rope', 'Leckerli werfen': 'Throw a treat', 'Verstecken': 'Hide', 'Spielzeug herholen': 'Fetch a toy', 'Knochen': 'Bone', 'Ente': 'Duck', 'Zerrseil': 'Tug rope', 'Futternapf': 'Food bowl', 'Wassernapf': 'Water bowl', 'Einrichten …': 'Set up …', 'Seifenblasen': 'Soap bubbles', 'Jagen (bis zum Kraulen)': 'Chase (until petted)', 'Stöckchen': 'Stick', 'Körbchen': 'Dog bed', 'Hundehütte': 'Kennel', 'Hunger': 'Hunger', 'Durst': 'Thirst', 'Spiellaune': 'Playfulness', 'Müdigkeit': 'Tiredness' };
  const zeige = l => { if (!l) return; for (const u of document.querySelectorAll('#laune u')) u.style.width = Math.round(Math.max(0, Math.min(1, Number(l[u.dataset.k]) || 0)) * 100) + '%'; };
  zeige(wer.laune); setInterval(async () => zeige((await api.trickHund()).laune), 1500);
  document.getElementById('wer').textContent = wer.name || (wer.en ? 'Dog' : 'Hund');
  for (const k of document.querySelectorAll('small, #laune span')) if (wer.en) k.textContent = EN[k.textContent] || k.textContent;
  for (const b of document.querySelectorAll('button')) {
    if (wer.en) b.textContent = EN[b.textContent] || b.textContent;
    b.onclick = () => api.trick(b.dataset.art);
  }
  addEventListener('keydown', ev => { if (ev.key === 'Escape') window.close(); });
})();
