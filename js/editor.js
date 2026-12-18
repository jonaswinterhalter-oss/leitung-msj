// Dialog zum Erfassen und Bearbeiten einer Aufgabe
import * as store from './store.js';
import { esc, $, kurz } from './util.js';
import { WDH, BEREICH, kategorien, newTask } from './tasks.js';

export function openTask(idOrPreset, onDone) {
  const existing = typeof idOrPreset === 'string' ? store.one('tasks', idOrPreset) : null;
  const t = existing ? { ...existing } : newTask(idOrPreset || {});
  const host = $('#dlg');
  const opt = (obj, v) => Object.entries(obj).map(([k, l]) => `<option value="${esc(k)}"${k === (v || '') ? ' selected' : ''}>${esc(l)}</option>`).join('');
  host.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlgT"><form class="box" id="tf">
    <h2 id="dlgT">${existing ? 'Aufgabe bearbeiten' : 'Neue Aufgabe'}</h2>
    <div class="form">
      <label class="f full">Titel<input type="text" name="titel" required value="${esc(t.titel)}"></label>
      <label class="f">Datum<input type="date" name="datum" value="${esc(t.datum || '')}"></label>
      <label class="f">Frist<input type="date" name="frist" value="${esc(t.frist || '')}"></label>
      <label class="f">Wiederholung<select name="wdh">${opt(WDH, t.wdh)}</select></label>
      <label class="f">Bereich<select name="bereich">${opt(BEREICH, t.bereich)}</select></label>
      <label class="f">Kategorie<input type="text" name="kategorie" list="katlist" value="${esc(t.kategorie || '')}"><datalist id="katlist">${kategorien().map(k => `<option value="${esc(k)}">`).join('')}</datalist></label>
      <label class="f">Zuständig / beteiligt<input type="text" name="zust" value="${esc(t.zust || '')}" placeholder="SEK, LP, LMS"></label>
      <label class="f">Projekt<select name="projekt"><option value="">Kein Projekt</option>${store.list('projekte').sort((a, b) => a.titel.localeCompare(b.titel)).map(p => `<option value="${esc(p.id)}"${p.id === t.projekt ? ' selected' : ''}>${esc(p.titel)}</option>`).join('')}</select></label>
      <label class="f">Wartet auf<input type="text" name="wartet" value="${esc(t.wartet || '')}" placeholder="z.B. LMS, Sekretariat"></label>
      <label class="f full">Notiz<textarea name="notiz" rows="5">${esc(t.notiz || '')}</textarea></label>
      <label class="chk"><input type="checkbox" name="dauer"${t.dauer ? ' checked' : ''}> Laufende Daueraufgabe (ohne Termin)</label>
      ${t.wdh ? `<div class="small muted">${Object.keys(t.erledigt || {}).length} Vorkommen erledigt${Object.keys(t.erledigt || {}).length ? ': ' + Object.keys(t.erledigt).sort().slice(-4).map(kurz).join(', ') : ''}</div>`
              : `<label class="chk"><input type="checkbox" name="erledigt"${t.status === 'erledigt' ? ' checked' : ''}> Erledigt</label>`}
      ${t.quelle ? `<div class="small muted full">Quelle: ${esc(t.quelle)}</div>` : ''}
    </div>
    <div class="actions">
      ${existing ? '<button type="button" class="btn danger left" data-del>Löschen</button>' : ''}
      <button type="button" class="btn" data-x>Abbrechen</button>
      <button type="submit" class="btn pri">Speichern</button>
    </div>
  </form></div>`;
  const f = $('#tf', host);
  const close = () => { host.innerHTML = ''; document.removeEventListener('keydown', esc_); onDone && onDone(); };
  const esc_ = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', esc_);
  f.titel.focus();
  host.querySelector('.dlg').addEventListener('mousedown', e => { if (e.target.classList.contains('dlg')) close(); });
  f.querySelector('[data-x]').onclick = close;
  const del = f.querySelector('[data-del]');
  if (del) del.onclick = () => {
    if (!del.dataset.armed) { del.dataset.armed = 1; del.textContent = 'Wirklich löschen?'; return; }
    store.del('tasks', t.id); close();
  };
  f.onsubmit = e => {
    e.preventDefault();
    const v = n => f[n].value.trim();
    const n = { ...t, titel: v('titel'), datum: v('datum') || null, frist: v('frist') || null, wdh: f.wdh.value, bereich: f.bereich.value,
      kategorie: v('kategorie'), zust: v('zust'), notiz: f.notiz.value, dauer: f.dauer.checked, projekt: f.projekt.value || null, wartet: v('wartet') };
    if (!n.wdh && f.erledigt) n.status = f.erledigt.checked ? 'erledigt' : 'offen';
    if (n.wdh && !n.datum && !n.frist) { alertIn(f, 'Für eine Wiederholung braucht es ein Datum oder eine Frist.'); return; }
    store.put('tasks', n); close();
  };
}

function alertIn(f, text) {
  let p = f.querySelector('.err');
  if (!p) { p = document.createElement('div'); p.className = 'err small'; p.style.color = 'var(--danger)'; f.querySelector('.actions').before(p); }
  p.textContent = text;
}
