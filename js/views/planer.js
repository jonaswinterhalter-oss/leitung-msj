import * as store from '../store.js';
import { esc, ds, pd, addD, addM, monday, today, kurz, kw, MN, WD } from '../util.js';
import { allOccurrences, overdue, occurrences, toggleDone, moveTo, kategorien, BEREICH } from '../tasks.js';
import { openTask } from '../editor.js';
import { taskRow, bereichOpts } from './common.js';

let cursor = new Date();
const f = { bereich: '', kat: '', q: '', erledigte: false };
const MODES = { monat: 'Monat', woche: 'Woche', liste: 'Liste', jahr: 'Jahr' };
const mode = () => { const m = location.hash.split('/')[1]; return MODES[m] ? m : (window.innerWidth < 760 ? 'woche' : 'monat'); };

const match = t => (!f.bereich || t.bereich === f.bereich) && (!f.kat || t.kategorie === f.kat) &&
  (!f.q || (t.titel + ' ' + (t.notiz || '') + ' ' + (t.zust || '')).toLowerCase().includes(f.q.toLowerCase()));

function evChip(o) {
  const cls = o.done ? 'done' : (o.nurFrist ? 'frist' : (o.t.bereich === 'sek' ? 'sek' : o.t.bereich === 'kollegium' ? 'kollegium' : ''));
  return `<div class="ev ${cls}" draggable="${o.t.wdh ? 'false' : 'true'}" data-id="${esc(o.t.id)}" data-edit="${esc(o.t.id)}" title="${esc(o.t.titel)}${o.frist ? ' · Frist ' + kurz(o.frist) : ''}">${o.t.wdh ? '↻ ' : ''}${esc(o.t.titel)}</div>`;
}
const termineIn = (a, b) => store.list('termine').filter(x => x.art !== 'semester' && x.bis >= a && x.von <= b);

function monthView() {
  const y = cursor.getFullYear(), m = cursor.getMonth();
  const first = new Date(y, m, 1), last = new Date(y, m + 1, 0);
  const start = monday(first), end = addD(monday(last), 6);
  const a = ds(start), b = ds(end), td = today();
  const occ = allOccurrences(a, b, match), ter = termineIn(a, b);
  let html = '';
  for (let d = new Date(start); d <= end; d = addD(d, 1)) {
    const s = ds(d), dow = (d.getDay() + 6) % 7;
    const bands = ter.filter(x => x.von <= s && x.bis >= s).map(x => `<div class="band ${esc(x.art)}" title="${esc(x.titel)}">${x.von === s || dow === 0 || d.getDate() === 1 ? esc(x.titel) : '&nbsp;'}</div>`).join('');
    html += `<div class="day ${d.getMonth() !== m ? 'out' : ''} ${dow >= 5 ? 'we' : ''} ${s === td ? 'today' : ''}" data-day="${s}">
      <div class="n"><span>${d.getDate()}</span><button class="add" data-newday="${s}" aria-label="Aufgabe am ${d.getDate()}. hinzufügen">+</button></div>
      ${bands}${occ.filter(o => o.date === s).map(evChip).join('')}</div>`;
  }
  return `<div class="row"><section class="cal" style="flex:999 1 640px">
      <div class="wd">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(x => `<div>${x}</div>`).join('')}</div>
      <div class="days">${html}</div></section>${sidebar()}</div>`;
}

function sidebar() {
  const back = store.list('tasks').filter(t => !t.dauer && !t.datum && !t.frist && t.status !== 'erledigt' && match(t));
  return `<aside class="side">
    <section class="card backlog"><h2>Ohne Datum · ${back.length}</h2><div class="small muted">In den Kalender ziehen oder antippen</div>
      ${back.map(t => `<div class="it" draggable="true" data-id="${esc(t.id)}" data-edit="${esc(t.id)}">${esc(t.titel)}</div>`).join('') || '<div class="empty">Keine.</div>'}</section>
    <section class="card"><h2 style="margin-bottom:8px">Legende</h2><div class="legend" style="flex-direction:column;gap:6px">
      <span><i style="background:var(--accent)"></i>Ich</span><span><i style="background:#5F6E7C"></i>Mit Sekretariat</span>
      <span><i style="background:#5E7563"></i>Kollegium</span><span><i style="background:var(--frist)"></i>Nur Frist</span>
      <span><i style="background:#ECEAE6;border:1px solid #D6D4CE"></i>Ferien</span><span><i style="background:#E4EAEF"></i>Anlass</span><span>↻ wiederkehrend</span></div></section>
  </aside>`;
}

function weekView() {
  const mo = monday(cursor), td = today(), a = ds(mo), b = ds(addD(mo, 6));
  const occ = allOccurrences(a, b, match), ter = termineIn(a, b);
  let cols = '';
  for (let i = 0; i < 7; i++) {
    const d = addD(mo, i), s = ds(d);
    cols += `<div class="col ${s === td ? 'today' : ''}" data-day="${s}">
      <div class="n" style="display:flex;justify-content:space-between;font-size:13px"><b>${WD[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.</b><button class="add btn" style="height:26px;padding:0 8px" data-newday="${s}" aria-label="Aufgabe hinzufügen">+</button></div>
      ${ter.filter(x => x.von <= s && x.bis >= s).map(x => `<div class="band ${esc(x.art)}" style="display:block">${esc(x.titel)}</div>`).join('')}
      ${occ.filter(o => o.date === s).map(evChip).join('')}</div>`;
  }
  return `<div class="week">${cols}</div>`;
}

function listView() {
  const td = today(), now = new Date();
  const we = ds(addD(monday(now), 6)), w4 = ds(addD(now, 28)), y1 = ds(addD(now, 365));
  const ov = overdue(td, 365, match);
  const occ = allOccurrences(td, y1, match);
  const seen = new Set(), firstOnly = occ.filter(o => { if (!o.t.wdh) return true; if (seen.has(o.t.id)) return false; seen.add(o.t.id); return true; });
  const grp = (title, arr, opts) => arr.length ? `<div class="grp">${title} · ${arr.length}</div>` + arr.map(o => taskRow(o, opts)).join('') : '';
  const open = firstOnly.filter(o => !o.done);
  const tasks = store.list('tasks').filter(match);
  const undated = tasks.filter(t => !t.dauer && !t.datum && !t.frist && t.status !== 'erledigt').map(t => ({ t, date: '', done: false }));
  const laufend = tasks.filter(t => t.dauer);
  const done = f.erledigte ? tasks.filter(t => !t.wdh && t.status === 'erledigt').map(t => ({ t, date: t.datum || t.frist || '', done: true })) : [];
  const row = o => `<div class="task"><span class="t" data-edit="${esc(o.t.id)}">${esc(o.t.titel)}</span><span class="meta"><span class="cat">${esc(o.t.kategorie || '')}</span></span></div>`;
  return `<section class="card"><div class="tasks">
    ${grp('Überfällig', ov, { showDate: true })}
    ${grp('Diese Woche', open.filter(o => o.date <= we), { showDate: true })}
    ${grp('Nächste 4 Wochen', open.filter(o => o.date > we && o.date <= w4), { showDate: true })}
    ${grp('Später (nächste 12 Monate)', open.filter(o => o.date > w4), { showDate: true })}
    ${undated.length ? `<div class="grp">Ohne Datum · ${undated.length}</div>` + undated.map(row).join('') : ''}
    ${laufend.length ? `<div class="grp">Laufende Daueraufgaben · ${laufend.length}</div>` + laufend.map(t => row({ t })).join('') : ''}
    ${done.length ? `<div class="grp">Erledigt · ${done.length}</div>` + done.map(o => taskRow(o, { showDate: true })).join('') : ''}
  </div></section>`;
}

function yearView() {
  const y0 = cursor.getMonth() >= 7 ? cursor.getFullYear() : cursor.getFullYear() - 1;
  let html = '';
  for (let i = 0; i < 12; i++) {
    const m1 = new Date(y0, 7 + i, 1), m2 = new Date(y0, 8 + i, 0);
    const occ = allOccurrences(ds(m1), ds(m2), match);
    const ter = termineIn(ds(m1), ds(m2));
    html += `<section class="card" style="padding:14px 16px"><div class="head"><h2>${MN[m1.getMonth()]} ${m1.getFullYear()}</h2><span class="right small muted">${occ.length}</span></div>
      ${ter.map(x => `<div class="band ${esc(x.art)}" style="margin-top:4px">${esc(x.titel)} · ${kurz(x.von)}${x.bis !== x.von ? '–' + kurz(x.bis) : ''}</div>`).join('')}
      <div style="margin-top:6px">${occ.slice(0, 10).map(o => `<div class="small" style="padding:3px 0;border-bottom:1px solid var(--line2);cursor:pointer;${o.done ? 'color:#8A8C8F;text-decoration:line-through' : ''}" data-edit="${esc(o.t.id)}"><span class="muted">${kurz(o.date)}</span> ${esc(o.t.titel)}</div>`).join('')}
      ${occ.length > 10 ? `<div class="small muted" style="padding-top:4px">+ ${occ.length - 10} weitere</div>` : ''}</div></section>`;
  }
  return `<div class="grid3">${html}</div>`;
}

function title(md) {
  if (md === 'monat') return MN[cursor.getMonth()] + ' ' + cursor.getFullYear();
  if (md === 'woche') { const mo = monday(cursor); return 'KW ' + kw(mo) + ' · ' + kurz(ds(mo)) + '–' + kurz(ds(addD(mo, 6))); }
  if (md === 'jahr') { const y0 = cursor.getMonth() >= 7 ? cursor.getFullYear() : cursor.getFullYear() - 1; return 'Schuljahr ' + y0 + '/' + String(y0 + 1).slice(2); }
  return 'Alle Aufgaben';
}

export function render(main, ctx) {
  const md = mode();
  main.innerHTML = `
  <header class="head"><h1>Planer</h1>
    <div class="seg" role="group" aria-label="Ansicht">${Object.entries(MODES).map(([k, l]) => `<button data-mode="${k}" class="${k === md ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="right">
      ${md !== 'liste' ? `<button class="btn" data-nav="-1" aria-label="Zurück">‹</button><b style="min-width:150px;text-align:center">${esc(title(md))}</b><button class="btn" data-nav="1" aria-label="Weiter">›</button><button class="btn" data-nav="0">Heute</button>` : ''}
      <button class="btn pri" data-newday="">+ Aufgabe</button>
    </div>
  </header>
  <div class="filters">
    <select data-f="bereich" aria-label="Bereich">${bereichOpts(f.bereich)}</select>
    <select data-f="kat" aria-label="Kategorie"><option value="">Alle Kategorien</option>${kategorien().map(k => `<option${k === f.kat ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select>
    <input type="search" data-f="q" placeholder="Suchen" value="${esc(f.q)}" aria-label="Aufgaben suchen" style="width:200px">
    ${md === 'liste' ? `<label class="chk small"><input type="checkbox" data-f="erledigte"${f.erledigte ? ' checked' : ''}> Erledigte zeigen</label>` : ''}
  </div>
  ${md === 'monat' ? monthView() : md === 'woche' ? weekView() : md === 'jahr' ? yearView() : listView()}`;

  main.onclick = e => {
    const el = e.target.closest('[data-mode],[data-nav],[data-newday],[data-edit]');
    if (!el) return;
    if (el.dataset.mode) location.hash = 'planer/' + el.dataset.mode;
    else if (el.dataset.nav !== undefined) {
      const n = +el.dataset.nav;
      cursor = n === 0 ? new Date() : md === 'woche' ? addD(cursor, 7 * n) : md === 'jahr' ? addM(cursor, 12 * n) : addM(new Date(cursor.getFullYear(), cursor.getMonth(), 1), n);
      ctx.rerender();
    } else if (el.dataset.newday !== undefined) openTask(el.dataset.newday ? { datum: el.dataset.newday } : {}, ctx.rerender);
    else if (el.dataset.edit) openTask(el.dataset.edit, ctx.rerender);
  };
  const setF = e => {
    const k = e.target.dataset.f; if (!k) {
      const d = e.target.dataset.done; if (d && e.type === 'change') { const [id, date] = d.split('|'); const t = store.one('tasks', id); if (t) toggleDone({ t, date }); }
      return;
    }
    f[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (k === 'q' && e.type === 'input') { clearTimeout(setF.t); setF.t = setTimeout(() => { ctx.rerender(); const q = main.querySelector('[data-f=q]'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 250); }
    else if (e.type === 'change') ctx.rerender();
  };
  main.onchange = setF; main.oninput = setF;

  // Ziehen und Ablegen (Computer)
  main.ondragstart = e => { const id = e.target.closest('[data-id]')?.dataset.id; if (id) e.dataTransfer.setData('text/plain', id); };
  main.ondragover = e => { const d = e.target.closest('[data-day]'); if (d) { e.preventDefault(); d.classList.add('over'); } };
  main.ondragleave = e => { const d = e.target.closest('[data-day]'); if (d) d.classList.remove('over'); };
  main.ondrop = e => {
    const d = e.target.closest('[data-day]'); if (!d) return; e.preventDefault();
    const id = e.dataTransfer.getData('text/plain'); const t = store.one('tasks', id); if (!t) return;
    if (t.wdh) { ctx.toast('Wiederkehrende Aufgaben bitte im Dialog verschieben.'); ctx.rerender(); return; }
    if (!t.datum && !t.frist) store.put('tasks', { ...t, datum: d.dataset.day }); else moveTo(id, d.dataset.day);
  };
}
