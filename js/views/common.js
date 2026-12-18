import { esc, kurz, today } from '../util.js';
import { BEREICH } from '../tasks.js';
import { projektName } from '../projekte.js';

// Eine Aufgaben-Zeile (Vorkommen)
export function taskRow(o, { showDate = false } = {}) {
  const td = today();
  const over = !o.done && o.date < td;
  const fr = o.frist && !o.done ? `<span class="chip ${o.frist < td ? 'ueber' : 'frist'}">Frist ${kurz(o.frist)}</span>` : '';
  const dt = showDate || over ? `<span class="chip ${over ? 'ueber' : ''}">${over ? 'seit ' : ''}${kurz(o.date)}</span>` : '';
  const wd = o.t.wdh ? '<span class="chip" title="Wiederholt sich">↻</span>' : '';
  const pj = o.t.projekt && projektName(o.t.projekt) ? `<a class="chip proj" href="#projekte/${esc(o.t.projekt)}">${esc(projektName(o.t.projekt))}</a>` : '';
  return `<div class="task ${o.done ? 'done' : ''}">
    <input type="checkbox" aria-label="Erledigt" data-done="${esc(o.t.id)}|${esc(o.date)}"${o.done ? ' checked' : ''}>
    <span class="t" data-edit="${esc(o.t.id)}">${esc(o.t.titel)}</span>
    <span class="meta">${dt}${fr}${wd}${pj}<span class="cat">${esc(o.t.kategorie || BEREICH[o.t.bereich] || '')}</span></span>
  </div>`;
}

export const bereichOpts = (v) => `<option value="">Alle Bereiche</option>` + Object.entries(BEREICH).map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${l}</option>`).join('');

// Einfacher Dialog. `html` ist der Inhalt des Formulars; Buttons mit data-x schliessen.
// setup(form, close) bindet die Ereignisse. Gibt close zurück.
export function dialog(html, setup, { wide = false } = {}) {
  const host = document.getElementById('dlg');
  host.innerHTML = `<div class="dlg" role="dialog" aria-modal="true"><form class="box${wide ? ' wide' : ''}" novalidate>${html}</form></div>`;
  const f = host.querySelector('form');
  const close = () => { host.innerHTML = ''; document.removeEventListener('keydown', onKey); window.dispatchEvent(new Event('dlgclose')); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  host.querySelector('.dlg').addEventListener('mousedown', e => { if (e.target.classList.contains('dlg')) close(); });
  f.querySelectorAll('[data-x]').forEach(b => b.onclick = close);
  setup && setup(f, close);
  const first = f.querySelector('input:not([type=hidden]):not([type=checkbox]),textarea,select'); first && first.focus();
  return close;
}

// Löschen-Knopf mit Rückfrage durch zweiten Klick
export function armed(btn) {
  if (btn.dataset.armed) return true;
  btn.dataset.armed = 1; btn.dataset.txt = btn.textContent; btn.textContent = 'Wirklich löschen?';
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = btn.dataset.txt; } }, 4000);
  return false;
}

export function download(text, name, type = 'text/plain') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
