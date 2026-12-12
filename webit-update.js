// WEBITapk-Updater für Windows-Programme (Node/Electron, ohne weitere Pakete).
// Vorlage: diese Datei ins Programm kopieren und im Hauptprozess einbinden:
//
//   const update = require('./webit-update')({ paket: 'de.webit.beispiel', version: app.getVersion(), adresse, lesen });
//   const neu = await update.pruefe();            // null oder die neuere Fassung { versionCode, versionName, hinweise, … }
//   if (neu) { await update.installiere(neu); update.neustart(app); }
//
// Ablauf: Fassung beim Store abfragen, Datei neben die exe laden (….neu), SHA-256 prüfen. Getauscht wird erst beim
// Neustart: ein kleines Hilfsskript wartet, bis das Programm beendet ist, legt die neue Datei an die Stelle der alten
// und startet sie. Eine laufende exe lässt sich nicht überall umbenennen (Google-Drive-Laufwerk: „busy or locked“).
// adresse und lesen (Leseschlüssel) kommen beim Bau aus %USERPROFILE%\.webitapk\schluessel.json, nie in den Quelltext.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

// „1.2.3“ → 1002003, so rechnet auch der Store
function codeVon(version) {
  const t = String(version || '').trim().split('.');
  if (!t.length || t.length > 3) return 0;
  let code = 0;
  for (let i = 0; i < 3; i++) {
    const n = i < t.length ? Number(t[i]) : 0;
    if (!Number.isInteger(n) || n < 0 || n > 999) return 0;
    code = code * 1000 + n;
  }
  return code;
}

// Die exe, die der Mensch gestartet hat: bei der portablen Fassung die äußere Datei, sonst das Programm selbst.
function eigeneExe() { return process.env.PORTABLE_EXECUTABLE_FILE || process.execPath; }

async function ladeDatei(adresse, lesen, paket, fassung, ziel, fortschritt) {
  const r = await fetch(adresse + '/api/apk?paket=' + encodeURIComponent(paket) + '&code=' + fassung.versionCode, { headers: { 'X-Store-Key': lesen } });
  if (!r.ok || !r.body) throw new Error('Laden fehlgeschlagen (' + r.status + ')');
  const summe = crypto.createHash('sha256'), aus = fs.createWriteStream(ziel);
  let geladen = 0;
  try {
    for await (const stueck of r.body) {
      summe.update(stueck); geladen += stueck.length;
      if (!aus.write(stueck)) await new Promise(f => aus.once('drain', f));
      if (fortschritt) fortschritt(geladen, fassung.groesse || 0);
    }
  } finally { await new Promise(f => aus.end(f)); }
  if (summe.digest('hex') !== String(fassung.sha256).toLowerCase()) { fs.rmSync(ziel, { force: true }); throw new Error('Die Prüfsumme stimmt nicht'); }
}

// Legt neu an die Stelle von exe; die alte Datei bleibt als exe.alt liegen, bis sie nicht mehr läuft.
function tausche(exe, neu) {
  const alt = exe + '.alt';
  fs.rmSync(alt, { force: true });
  if (fs.existsSync(exe)) fs.renameSync(exe, alt);
  try { fs.renameSync(neu, exe); } catch (e) { if (fs.existsSync(alt) && !fs.existsSync(exe)) fs.renameSync(alt, exe); throw e; }
}

module.exports = function webitUpdate({ paket, version, adresse, lesen, exe = eigeneExe() }) {
  const eigen = codeVon(version);
  // Reste des letzten Updates wegräumen (geht erst, wenn die alte Fassung beendet ist)
  for (const rest of [exe + '.alt']) { try { fs.rmSync(rest, { force: true }); } catch { /* läuft noch */ } }
  return {
    exe, versionCode: eigen,
    async pruefe() {
      if (!adresse || !lesen || !eigen) return null;
      const r = await fetch(adresse + '/api/neueste?paket=' + encodeURIComponent(paket), { headers: { 'X-Store-Key': lesen } });
      if (!r.ok) return null;
      const f = await r.json();
      return f && f.versionCode > eigen ? f : null;
    },
    // Lädt und prüft die neue Fassung; sie liegt danach als exe.neu bereit. Wirksam wird sie mit neustart().
    async installiere(fassung, fortschritt) {
      await ladeDatei(adresse, lesen, paket, fassung, exe + '.neu', fortschritt);
    },
    // Startet die neue Fassung und beendet diese. app: das Electron-Objekt (für die Einzelinstanz-Sperre).
    neustart(app) {
      if (app && app.releaseSingleInstanceLock) app.releaseSingleInstanceLock();
      const umgebung = { ...process.env }; delete umgebung.PORTABLE_EXECUTABLE_FILE; delete umgebung.PORTABLE_EXECUTABLE_DIR; delete umgebung.PORTABLE_EXECUTABLE_APP_FILENAME;
      if (fs.existsSync(exe + '.neu')) {
        // Hilfsskript: bis zu 90 s lang versuchen, die neue Datei an die Stelle der alten zu legen, dann starten
        const skript = path.join(require('node:os').tmpdir(), 'webit-update-' + process.pid + '.cmd');
        fs.writeFileSync(skript, ['@echo off', 'chcp 65001 >nul', 'setlocal enabledelayedexpansion', 'set n=0', ':w', 'ping -n 2 127.0.0.1 >nul',
          'move /y "' + exe + '.neu" "' + exe + '" >nul 2>&1', 'if errorlevel 1 ( set /a n+=1 & if !n! lss 90 goto w )', 'start "" "' + exe + '"', 'del "%~f0"', ''].join('\r\n'), 'utf8');
        spawn('cmd.exe', ['/d', '/c', skript], { detached: true, stdio: 'ignore', windowsHide: true, env: umgebung, cwd: path.dirname(exe) }).unref();
      } else spawn(exe, [], { detached: true, stdio: 'ignore', env: umgebung, cwd: path.dirname(exe) }).unref();
      if (app) app.exit(0); else process.exit(0);
    },
  };
};
module.exports.codeVon = codeVon;
module.exports.ladeDatei = ladeDatei;
module.exports.tausche = tausche;
