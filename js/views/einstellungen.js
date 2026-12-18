import * as store from '../store.js';
import * as sync from '../sync.js';
import { esc, kurz, today } from '../util.js';
import * as krypto from '../crypto.js';

export const VERSION = '1.1.0 · Etappe 2';

export function render(main, ctx) {
  const s = sync.status(), cfg = store.get().settings, cid = sync.clientId();
  const counts = store.COLLS.map(c => [c, store.list(c).length]);
  main.innerHTML = `
  <header class="head mhead"><div><div class="sub">Leitung MSJ · ${VERSION}</div><h1><span class="mobile-only">Mehr</span><span class="desk-only">Einstellungen</span></h1></div></header>
  <nav class="card mobile-only mlinks"><a href="#gespraeche">Gespräche<span>›</span></a><a href="#kontakte">Kontakte<span>›</span></a></nav>
  <section class="card">
    <h2>OneDrive</h2>
    <p class="small muted" style="margin:4px 0 12px">Die Daten liegen in deinem privaten OneDrive unter <b>Apps › Leitung MSJ › daten.json</b>. Jedes Gerät arbeitet zuerst lokal und gleicht sich danach ab, auch nach einer Offline-Phase.</p>
    <div class="row" style="align-items:center"><span><span class="dot ${esc(s.state)}"></span>${esc(s.text)}${s.account ? ' · ' + esc(s.account) : ''}</span>
      <div style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap">
        ${s.account ? '<button class="btn" data-sync>Jetzt synchronisieren</button><button class="btn" data-logout>Abmelden</button>' : `<button class="btn pri" data-login ${cid ? '' : 'disabled'}>Mit Microsoft anmelden</button>`}
      </div></div>
    <form id="cf" class="form" style="margin-top:14px">
      <label class="f full">Anwendungs-ID (Client-ID) aus der App-Registrierung<input type="text" name="cid" value="${esc(cid)}" placeholder="00000000-0000-0000-0000-000000000000" autocomplete="off" spellcheck="false"></label>
      <div class="actions full"><button class="btn" type="submit">ID speichern</button></div>
    </form>
    <p class="small muted">Einrichtung: siehe README im Repository. Weiterleitungs-URI für die App-Registrierung: <code>${esc(location.origin + location.pathname)}</code></p>
  </section>
  <section class="card">
    <h2>Vertrauliche Einträge</h2>
    <p class="small muted" style="margin:4px 0 12px">Vertrauliche Gespräche (Elterngespräche und Mitarbeitendengespräche immer) und Kontakte der Gruppe Eltern/SuS werden mit diesem Passwort verschlüsselt, bevor sie gespeichert werden. In OneDrive und für Claude sind sie nicht lesbar. Das Passwort wird nirgends gespeichert. <b>Geht es verloren, lassen sich diese Einträge nicht wiederherstellen.</b></p>
    ${!krypto.isSetup() ? krypto.lockCard() : krypto.isUnlocked() ? `<div class="row" style="align-items:center"><span>🔓 Entsperrt auf diesem Gerät (sperrt nach 10 Minuten im Hintergrund)</span><div style="margin-left:auto;display:flex;gap:8px"><button class="btn" data-klock>Sperren</button></div></div>
      <form class="form" data-kchange style="margin-top:12px"><label class="f">Bisheriges Passwort<input type="password" name="alt" autocomplete="current-password"></label><label class="f">Neues Passwort<input type="password" name="neu" autocomplete="new-password" minlength="8"></label>
      <div class="actions full"><span class="err small" style="margin-right:auto"></span><button class="btn">Passwort ändern</button></div></form>` : krypto.lockCard()}
  </section>
  <section class="card">
    <h2>Zeiterfassung</h2>
    <form id="tf" class="form" style="margin-top:10px">
      <label class="f">Soll pro Woche (h)<input type="number" name="week" step="0.1" min="0" max="50" value="${esc(cfg.week)}"></label>
      <label class="f">Erfassung zählt ab<input type="date" name="start" value="${esc(cfg.start)}"></label>
      <label class="f">Eigene Ferien von<input type="date" name="fv"></label>
      <label class="f">bis<input type="date" name="fb"></label>
      <div class="full" style="display:flex;flex-wrap:wrap;gap:8px">${(cfg.ferien || []).map((r, i) => `<span class="chip" style="font-size:12px;padding:4px 8px">${kurz(r.von)}${r.von.slice(0, 4)} – ${kurz(r.bis)}${r.bis.slice(0, 4)} <button type="button" data-fdel="${i}" style="border:0;background:none;padding:0 0 0 6px" aria-label="Entfernen">×</button></span>`).join('') || '<span class="small muted">Noch keine eigenen Ferien eingetragen.</span>'}</div>
      <p class="small muted full" style="margin:0">Jahresarbeitszeit: Soll von Montag bis Freitag, auch in Schulferien. Ausgenommen sind die Feiertage Basel-Stadt und die eigenen Ferien.</p>
      <div class="actions full"><button class="btn pri" type="submit">Speichern</button></div>
    </form>
  </section>
  <section class="card">
    <h2>Daten</h2>
    <p class="small muted" style="margin:4px 0 10px">${counts.map(([c, n]) => `${{ tasks: 'Aufgaben', termine: 'Termine', zeit: 'Zeiteinträge', projekte: 'Projekte', gespraeche: 'Gespräche', kontakte: 'Kontakte' }[c]}: ${n}`).join(' · ')}</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <label class="btn">Import aus Datei<input type="file" accept="application/json,.json" data-import hidden></label>
      <button class="btn" data-export>Alles als Datei sichern</button>
    </div>
    <p class="small muted">Import übernimmt nur Einträge, die hier fehlen oder neuer sind. Nichts wird überschrieben, was du inzwischen geändert hast.</p>
  </section>
  <section class="card small muted">
    Claude kann <b>daten.json</b> lesen und Änderungen in <b>claude-eingang.json</b> im selben Ordner ablegen; die App übernimmt sie beim nächsten Abgleich. Verschlüsselte Einträge, Eltern/SuS-Kontakte und vertrauliche Gespräche nimmt die App von Claude nie an. Sicherungen: täglich in <b>backups/</b>, die letzten 30 bleiben.
    <br>Höhenlinien der Seitenleiste: Annapurna-Massiv, Höhendaten SRTM/Mapzen (Terrain Tiles, AWS Open Data).
  </section>`;

  main.onclick = async e => {
    const el = e.target.closest('[data-login],[data-logout],[data-sync],[data-export],[data-fdel],[data-klock]'); if (!el) return;
    if ('klock' in el.dataset) krypto.lock();
    else if ('login' in el.dataset) sync.login();
    else if ('logout' in el.dataset) sync.logout();
    else if ('sync' in el.dataset) sync.sync();
    else if ('export' in el.dataset) {
      const blob = new Blob([JSON.stringify(store.exportAll(), null, 1)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `leitung-msj-sicherung-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } else if (el.dataset.fdel !== undefined) {
      const fer = [...(cfg.ferien || [])]; fer.splice(+el.dataset.fdel, 1); store.setSettings({ ferien: fer });
    }
  };
  main.onchange = async e => {
    if (!('import' in e.target.dataset)) return;
    const file = e.target.files[0]; if (!file) return;
    try { const n = store.importData(JSON.parse(await file.text())); ctx.toast(n > 0 ? `${n} neue Einträge übernommen` : 'Import abgeschlossen, nichts Neues'); }
    catch (err) { ctx.toast('Import fehlgeschlagen: ' + err.message); }
    e.target.value = '';
  };
  main.onsubmit = async e => {
    e.preventDefault();
    const fm = e.target;
    if (fm.dataset.krypto) { krypto.handleLockSubmit(fm, () => ctx.toast(fm.dataset.krypto === 'setup' ? 'Passwort festgelegt' : 'Entsperrt')); return; }
    if ('kchange' in fm.dataset) {
      const err = fm.querySelector('.err'); err.textContent = '';
      if (fm.neu.value.length < 8) { err.textContent = 'Neues Passwort: mindestens 8 Zeichen'; return; }
      try { await krypto.change(fm.alt.value, fm.neu.value); ctx.toast('Passwort geändert, Einträge neu verschlüsselt'); } catch (x) { err.textContent = x.message; }
      return;
    }
    if (fm.id === 'cf') { sync.setClientId(fm.cid.value); ctx.toast('Gespeichert. Die Seite wird neu geladen.'); setTimeout(() => location.reload(), 900); return; }
    const p = { week: parseFloat(fm.week.value) || 0, start: fm.start.value || cfg.start };
    const v = fm.fv.value, b = fm.fb.value || v;
    if (v && b >= v) p.ferien = [...(cfg.ferien || []), { von: v, bis: b }].sort((x, y) => x.von.localeCompare(y.von));
    store.setSettings(p); ctx.toast('Gespeichert');
  };
}
