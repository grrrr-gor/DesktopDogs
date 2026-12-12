// Rechtsklick-Menü am Napf: schickt die Wahl an den Hauptprozess.
(async () => {
  const api = window.hunde, s = await api.napfStand(), tx = (de, en) => (s.en ? en : de);
  const huette = s.art === 'huette';
  document.getElementById('was').textContent = huette ? tx('Hundehütte', 'Dog house') : s.art === 'napf' ? tx('Futternapf', 'Food bowl') : tx('Wassernapf', 'Water bowl');
  if (huette) { for (const el of document.querySelectorAll('#stand, [data-was=fuellen], #ft, #farben, hr')) el.style.display = 'none'; document.getElementById('neu').textContent = tx('Weitere Hütte aufstellen', 'Add another dog house'); }
  const p = Math.round(Math.max(0, Math.min(1, s.fuell)) * 100);
  document.getElementById('balken').style.width = p + '%'; document.getElementById('prozent').textContent = p + ' %';
  document.getElementById('zu').textContent = tx('Zuweisen', 'Assign to');
  const wahl = document.getElementById('wahl');
  const knopf = (text, was, an) => { const b = document.createElement('button'); b.textContent = text; b.dataset.was = was; b.className = 'wahl' + (an ? ' an' : ''); wahl.append(b); };
  knopf(tx('Für alle Hunde', 'All dogs'), 'alle', !s.hund);
  for (const h of s.hunde) knopf(h.name || tx('Hund', 'Dog'), 'hund:' + h.id, s.hund === h.id);
  document.getElementById('ft').textContent = tx('Farbe', 'Colour');
  const vorgabe = s.art === 'napf' ? '#d9463e' : '#3f8fd6', ist = (s.farbe || vorgabe).toLowerCase();
  for (const f of ['#d9463e', '#e8833a', '#e9c43c', '#3aa26b', '#2ec4b6', '#3f8fd6', '#7a4fb5', '#e56fa5', '#8a5a33', '#f2f2f2', '#8d99a6', '#2b2f36']) {
    const b = document.createElement('button'); b.style.background = f; b.dataset.was = 'farbe:' + (f === vorgabe ? '' : f); b.title = f; if (f === ist) b.className = 'an';
    document.getElementById('farben').append(b);
  }
  const EN = { 'Auffüllen': 'Refill', 'Weiteren Napf aufstellen': 'Add another bowl', 'Wegstellen': 'Put away' };
  if (!s.mehr) document.getElementById('neu').style.display = 'none';
  for (const b of document.querySelectorAll('button')) {
    if (s.en && EN[b.textContent]) b.textContent = EN[b.textContent];
    b.onclick = () => api.napfWahl(b.dataset.was);
  }
  addEventListener('keydown', ev => { if (ev.key === 'Escape') window.close(); });
})();
