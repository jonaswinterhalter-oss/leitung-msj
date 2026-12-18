import * as store from '../store.js';
import { esc, ds, pd, addD, monday, today, lang, kw, kurz, hm, hms, MN } from '../util.js';
import { allOccurrences, overdue, toggleDone } from '../tasks.js';
import { CATS, CAT, ist, soll, saldo, tap, liveMin } from '../time.js';
import { openTask } from '../editor.js';
import * as sync from '../sync.js';
import { taskRow } from './common.js';
import { meilensteine, projektName } from '../projekte.js';

let range = 'tag';

function rangeOf(r) {
  const now = new Date(), td = ds(now);
  if (r === 'woche') return [td, ds(addD(monday(now), 6))];
  if (r === 'monat') return [td, ds(new Date(now.getFullYear(), now.getMonth() + 1, 0))];
  return [td, td];
}

export function tick() {
  const t = store.get().timer, el = document.getElementById('tLive');
  if (el && t.cat) el.textContent = hms((Date.now() - t.start) / 1000);
}

export function render(main, ctx) {
  const now = new Date(), td = today(), t = store.get().timer;
  const [a, b] = rangeOf(range);
  const ov = overdue(td);
  const occ = allOccurrences(a, b);
  const open = occ.filter(o => !o.done), done = occ.filter(o => o.done);
  const mo = monday(now), su = addD(mo, 6);
  const wI = ist(ds(mo), ds(su)), wS = soll(mo, su), sa = saldo();
  const next14 = ds(addD(now, 14));
  const termine = store.list('termine').filter(x => x.art !== 'semester' && x.bis >= td && x.von <= next14).sort((x, y) => x.von.localeCompare(y.von));
  const fristen = allOccurrences(ds(addD(now, -90)), next14).filter(o => o.frist && o.frist >= td && o.frist <= next14 && !o.done);
  const events = [...termine.map(x => ({ d: x.von < td ? td : x.von, t: x.titel, s: x.von === x.bis ? kurz(x.von) : kurz(x.von) + '–' + kurz(x.bis), art: x.art })),
    ...fristen.map(o => ({ d: o.frist, t: o.t.titel, s: 'Frist', art: 'frist', id: o.t.id })),
    ...meilensteine(td, next14).map(({ p, m }) => ({ d: m.datum, t: m.label, s: 'Meilenstein · ' + p.titel, art: 'ms', pid: p.id }))].sort((x, y) => x.d.localeCompare(y.d)).slice(0, 8);
  const daily = store.list('tasks').filter(x => x.dauer).length;
  const claude = (() => { try { return JSON.parse(localStorage.getItem('lmsj-claude-last')); } catch { return null; } })();

  main.innerHTML = `
  <header class="head mhead">
    <div><div class="sub">${esc(lang(td))} · KW ${kw(now)}</div><h1>Heute</h1></div>
    ${t.cat ? `<div class="right"><div class="timerbar"><span class="dot" style="background:${CAT[t.cat].c}"></span><span class="muted">${esc(CAT[t.cat].s)}${t.projekt && projektName(t.projekt) ? ' · ' + esc(projektName(t.projekt)) : ''}</span><span class="big" id="tLive">${hms(liveMin() * 60)}</span><button class="btn" data-stop>Stoppen</button></div></div>` : ''}
  </header>
  ${!sync.signedIn() ? `<div class="card small">OneDrive ist noch nicht verbunden. Die Daten liegen vorerst nur auf diesem Gerät. <a href="#einstellungen">Jetzt einrichten</a></div>` : ''}
  ${claude && Date.now() - Date.parse(claude.at) < 86400000 ? `<div class="card small">Claude hat ${claude.n} Änderung${claude.n === 1 ? '' : 'en'} eingetragen (${new Date(claude.at).toLocaleString('de-CH', { dateStyle: 'short', timeStyle: 'short' })}).</div>` : ''}
  <div class="grid3">
    <section class="card span2">
      <div class="head" style="margin-bottom:6px"><h2>Aufgaben</h2>
        <div class="right"><div class="seg" role="group" aria-label="Zeitraum">
          ${['tag', 'woche', 'monat'].map(r => `<button data-range="${r}" class="${r === range ? 'on' : ''}">${{ tag: 'Tag', woche: 'Woche', monat: 'Monat' }[r]}</button>`).join('')}
        </div><button class="btn pri" data-new>+ Aufgabe</button></div></div>
      <div class="tasks">
        ${ov.length ? `<div class="grp">Überfällig · ${ov.length}</div>` + ov.map(o => taskRow(o)).join('') : ''}
        ${ov.length && open.length ? `<div class="grp">${range === 'tag' ? 'Heute' : range === 'woche' ? 'Diese Woche' : MN[now.getMonth()]}</div>` : ''}
        ${open.map(o => taskRow(o, { showDate: range !== 'tag' })).join('')}
        ${!ov.length && !open.length ? `<div class="empty">${range === 'tag' ? 'Für heute ist nichts geplant.' : 'Nichts geplant in diesem Zeitraum.'}</div>` : ''}
        ${done.length ? `<div class="grp">Erledigt · ${done.length}</div>` + done.map(o => taskRow(o, { showDate: range !== 'tag' })).join('') : ''}
      </div>
      <div class="small muted" style="margin-top:10px">${daily} laufende Daueraufgaben · <a href="#planer/liste">alle Aufgaben</a></div>
    </section>
    <section class="card">
      <h2 style="margin-bottom:10px">Nächste 14 Tage</h2>
      ${events.length ? events.map(e => `<div style="display:grid;grid-template-columns:48px minmax(0,1fr);gap:10px;padding:7px 0;border-bottom:1px solid var(--line2)">
        <div style="text-align:center"><div class="small muted">${esc(['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][pd(e.d).getDay()])}</div><div style="font-size:18px;font-weight:600;${e.art === 'frist' ? 'color:var(--frist)' : ''}">${pd(e.d).getDate()}</div></div>
        <div><div style="font-weight:500"${e.id ? ` data-edit="${esc(e.id)}" class="t" ` : ''}>${e.pid ? `<a href="#projekte/${esc(e.pid)}" style="color:inherit;text-decoration:none">${esc(e.t)}</a>` : esc(e.t)}</div><div class="small muted">${esc(e.s)}</div></div></div>`).join('') : '<div class="empty">Keine Termine oder Fristen.</div>'}
    </section>
    <section class="card">
      <h2>Zeit diese Woche</h2>
      <div class="num" style="margin-top:6px">${hm(wI)} <span class="small muted" style="font-weight:400">von ${hm(wS)} h</span></div>
      <div class="meter"><i style="width:${Math.min(100, wS ? wI / wS * 100 : 0)}%"></i></div>
      <div class="small muted">${sa === null ? 'Saldo zählt ab ' + kurz(store.get().settings.start) + store.get().settings.start.slice(0, 4) : 'Saldo Jahresarbeitszeit ' + (sa > 0 ? '+' : '') + hm(sa)}</div>
    </section>
    <section class="card span2">
      <h2 style="margin-bottom:10px">Zeit erfassen</h2>
      <div class="cats" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        ${CATS.map(c => `<button class="catbtn ${t.cat === c.k ? 'on' : ''}" data-cat="${c.k}" aria-pressed="${t.cat === c.k}"><span class="sq" style="background:${c.c}"></span>${esc(c.s)}<span class="tt">${hm(ist(td, td, c.k))}</span></button>`).join('')}
      </div>
    </section>
  </div>`;

  main.onclick = e => {
    const el = e.target.closest('[data-range],[data-new],[data-edit],[data-cat],[data-stop]');
    if (!el) return;
    if (el.dataset.range) { range = el.dataset.range; ctx.rerender(); }
    else if ('new' in el.dataset) openTask({ datum: td }, ctx.rerender);
    else if (el.dataset.edit) openTask(el.dataset.edit, ctx.rerender);
    else if (el.dataset.cat) tap(el.dataset.cat);
    else if ('stop' in el.dataset) tap(null);
  };
  main.onchange = e => {
    const d = e.target.dataset.done; if (!d) return;
    const [id, date] = d.split('|'); const tk = store.one('tasks', id); if (!tk) return;
    toggleDone({ t: tk, date, done: !e.target.checked });
  };
}
