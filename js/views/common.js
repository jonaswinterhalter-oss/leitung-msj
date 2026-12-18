import { esc, kurz, today } from '../util.js';
import { BEREICH } from '../tasks.js';

// Eine Aufgaben-Zeile (Vorkommen)
export function taskRow(o, { showDate = false } = {}) {
  const td = today();
  const over = !o.done && o.date < td;
  const fr = o.frist && !o.done ? `<span class="chip ${o.frist < td ? 'ueber' : 'frist'}">Frist ${kurz(o.frist)}</span>` : '';
  const dt = showDate || over ? `<span class="chip ${over ? 'ueber' : ''}">${over ? 'seit ' : ''}${kurz(o.date)}</span>` : '';
  const wd = o.t.wdh ? '<span class="chip" title="Wiederholt sich">↻</span>' : '';
  return `<div class="task ${o.done ? 'done' : ''}">
    <input type="checkbox" aria-label="Erledigt" data-done="${esc(o.t.id)}|${esc(o.date)}"${o.done ? ' checked' : ''}>
    <span class="t" data-edit="${esc(o.t.id)}">${esc(o.t.titel)}</span>
    <span class="meta">${dt}${fr}${wd}<span class="cat">${esc(o.t.kategorie || BEREICH[o.t.bereich] || '')}</span></span>
  </div>`;
}

export const bereichOpts = (v) => `<option value="">Alle Bereiche</option>` + Object.entries(BEREICH).map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${l}</option>`).join('');
