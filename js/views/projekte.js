// Projekte: Board nach Phasen, Zeitachse, Projektseite
import * as store from '../store.js';
import { esc, kurz, today, pd, ds, addD, MN, hm, uid } from '../util.js';
import { ARTEN, PHASEN, VORLAGEN, newProjekt, fromVorlage, stats, tasksOf, minutesOf, gespraecheOf, spalte } from '../projekte.js';
import { CATS, CAT, tap, liveMin } from '../time.js';
import { openTask } from '../editor.js';
import { BEREICH } from '../tasks.js';
import * as kontakte from '../kontakte.js';
import { dialog, armed } from './common.js';

let filter = '';
const tag = a => `<span class="tag" style="color:${ARTEN[a]?.fg};background:${ARTEN[a]?.bg}">${esc(ARTEN[a]?.n || a)}</span>`;

export function render(main, ctx) {
  const sub = location.hash.split('/')[1] || '';
  if (sub && sub !== 'zeitachse') return detail(main, ctx, decodeURIComponent(sub));
  const ps = store.list('projekte');
  const shown = ps.filter(p => !filter || p.art === filter);
  const td = today();

  const head = `<header class="head mhead"><div><div class="sub">${ps.length} Projekt${ps.length === 1 ? '' : 'e'}</div><h1>Projekte</h1></div>
    <div class="right"><div class="seg" role="group" aria-label="Ansicht"><button data-mode="" class="${sub ? '' : 'on'}">Board</button><button data-mode="zeitachse" class="${sub ? 'on' : ''}">Zeitachse</button></div>
    <button class="btn" data-vorlage>Aus Vorlage</button><button class="btn pri" data-neu>+ Projekt</button></div></header>
  <div class="filters"><button class="pill ${filter ? '' : 'on'}" data-f="">Alle · ${ps.length}</button>${Object.entries(ARTEN).map(([k, a]) =>
    `<button class="pill ${filter === k ? 'on' : ''}" data-f="${k}" style="${filter === k ? '' : `color:${a.fg};background:${a.bg};border-color:${a.bg}`}">${esc(a.n)}</button>`).join('')}</div>`;

  let body;
  if (!ps.length) body = `<section class="card"><p style="margin:0 0 8px"><b>Noch keine Projekte.</b></p><p class="muted small" style="margin:0 0 12px">Mit «Aus Vorlage» entsteht ein Projekt mit Meilensteinen und Aufgaben, berechnet ab einem Stichdatum (z.B. Konzertdatum oder Stellenantritt). Alles lässt sich danach anpassen.</p>
    <button class="btn pri" data-vorlage>Projekt aus Vorlage</button></section>`;
  else if (sub === 'zeitachse') body = zeitachse(shown, td);
  else body = `<div class="board">${Object.entries(PHASEN).map(([ph, name]) => {
    const cards = shown.filter(p => (p.phase || 'idee') === ph).sort((a, b) => (a.ende || a.start || '9').localeCompare(b.ende || b.start || '9'));
    return `<section class="bcol" data-phase="${ph}"><div class="bhead">${esc(name)}<span>${cards.length}</span></div>
      ${cards.map(p => { const s = stats(p, td); return `<a class="pcard${s.warn ? ' warn' : ''}" href="#projekte/${esc(p.id)}" draggable="true" data-drag="${esc(p.id)}">
        ${tag(p.art)}<div class="pt">${esc(p.titel)}</div>${s.next ? `<div class="pn">${esc(s.next)}</div>` : ''}
        ${s.total ? `<div class="pb"><i style="width:${Math.round(s.done / s.total * 100)}%"></i></div><div class="pn">${s.done}/${s.total} Aufgaben</div>` : ''}</a>`; }).join('') || '<div class="empty small">–</div>'}
    </section>`; }).join('')}</div>`;

  main.innerHTML = head + body;
  bindBoard(main, ctx);
}

function zeitachse(ps, td) {
  const now = pd(td), y0 = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  const a = new Date(y0, 7, 1), b = new Date(y0 + 1, 7, 0), span = (b - a) / 864e5 + 1;
  const pos = s => Math.max(0, Math.min(100, (pd(s) - a) / 864e5 / span * 100));
  const rows = ps.map(p => {
    const ds_ = [p.start, p.ende, ...(p.meilensteine || []).map(m => m.datum)].filter(Boolean).sort();
    if (!ds_.length) return { p, none: true };
    return { p, von: ds_[0], bis: ds_[ds_.length - 1] };
  }).sort((x, y) => (x.von || '9').localeCompare(y.von || '9'));
  const months = [...Array(12)].map((_, i) => new Date(y0, 7 + i, 1));
  return `<section class="card scroll"><div class="tl">
    <div class="tlrow tlhead"><div></div><div class="tlgrid">${months.map(m => `<span>${MN[m.getMonth()].slice(0, 3)}${m.getMonth() === 0 || m.getMonth() === 7 ? ' ' + String(m.getFullYear()).slice(2) : ''}</span>`).join('')}</div></div>
    ${rows.map(r => `<div class="tlrow"><a href="#projekte/${esc(r.p.id)}" class="tlname">${esc(r.p.titel)}<small>${esc(ARTEN[r.p.art]?.n || '')}</small></a>
      <div class="tlgrid">${r.none ? '<span class="small muted" style="grid-column:1/-1;padding-left:6px">ohne Daten</span>' : `
        <i class="tlbar" style="left:${pos(r.von)}%;width:${Math.max(1, pos(r.bis) - pos(r.von))}%;background:${ARTEN[r.p.art]?.bg};border-color:${ARTEN[r.p.art]?.fg}"></i>
        ${(r.p.meilensteine || []).filter(m => m.datum).map(m => `<b class="tlms${m.erledigt ? ' ok' : ''}" style="left:${pos(m.datum)}%;border-color:${ARTEN[r.p.art]?.fg}" title="${esc(m.label + ' · ' + kurz(m.datum))}"></b>`).join('')}`}
      </div></div>`).join('')}
    <div class="tlrow"><div></div><div class="tlgrid"><i class="tlnow" style="left:${pos(td)}%"></i></div></div>
  </div><div class="small muted" style="margin-top:8px">Schuljahr ${y0}/${String(y0 + 1).slice(2)} · Balken von Start bis Ende, Punkte = Meilensteine</div></section>`;
}

function bindBoard(main, ctx) {
  main.onclick = e => {
    const el = e.target.closest('[data-mode],[data-f],[data-neu],[data-vorlage]'); if (!el) return;
    if (el.dataset.mode !== undefined) location.hash = el.dataset.mode ? '#projekte/zeitachse' : '#projekte';
    else if (el.dataset.f !== undefined) { filter = el.dataset.f; ctx.rerender(); }
    else if ('neu' in el.dataset) editProjekt(null);
    else if ('vorlage' in el.dataset) vorlageDialog();
  };
  main.ondragstart = e => { const c = e.target.closest('[data-drag]'); if (c) e.dataTransfer.setData('text/plain', c.dataset.drag); };
  main.ondragover = e => { const col = e.target.closest('[data-phase]'); if (col) { e.preventDefault(); col.classList.add('over'); } };
  main.ondragleave = e => { const col = e.target.closest('[data-phase]'); if (col && !col.contains(e.relatedTarget)) col.classList.remove('over'); };
  main.ondrop = e => {
    const col = e.target.closest('[data-phase]'); if (!col) return; e.preventDefault();
    const p = store.one('projekte', e.dataTransfer.getData('text/plain'));
    if (p && p.phase !== col.dataset.phase) store.put('projekte', { ...p, phase: col.dataset.phase });
  };
}

// ---------- Projektseite ----------
function detail(main, ctx, id) {
  const p = store.one('projekte', id);
  if (!p) { main.innerHTML = `<section class="card">Projekt nicht gefunden. <a href="#projekte">Zur Übersicht</a></section>`; return; }
  const td = today(), ts = tasksOf(p.id), timer = store.get().timer;
  const cols = { offen: 'Offen', woche: 'Diese Woche', wartet: 'Wartet auf', erledigt: 'Erledigt' };
  const by = Object.fromEntries(Object.keys(cols).map(k => [k, []]));
  ts.forEach(t => by[spalte(t, td)].push(t));
  Object.values(by).forEach(l => l.sort((a, b) => (a.datum || a.frist || '9').localeCompare(b.datum || b.frist || '9')));
  const ms = p.meilensteine || [], nextIdx = ms.findIndex(m => !m.erledigt);
  const zeit = store.list('zeit').filter(e => e.projekt === p.id);
  const live = timer.cat && timer.projekt === p.id ? liveMin() : 0;
  const total = minutesOf(p.id) + live;
  const gs = gespraecheOf(p.id).sort((a, b) => (b.datum || '').localeCompare(a.datum || ''));
  const ks = (p.kontakte || []).map(k => kontakte.sicht(store.one('kontakte', k))).filter(Boolean);
  const hinweis = VORLAGEN[p.art]?.hinweis;

  const item = t => {
    const d = t.datum || t.frist, over = d && d < td && t.status !== 'erledigt';
    return `<div class="pitem${t.status === 'erledigt' ? ' done' : ''}">${t.wdh ? '<span class="chip" title="Wiederholt sich">↻</span>' : `<input type="checkbox" data-pdone="${esc(t.id)}"${t.status === 'erledigt' ? ' checked' : ''} aria-label="Erledigt">`}
      <div><div class="t" data-edit="${esc(t.id)}">${esc(t.titel)}</div><div class="small ${over ? 'ueber' : 'muted'}">${[d && (t.datum ? kurz(d) : 'Frist ' + kurz(d)), t.wartet && 'wartet auf ' + t.wartet, BEREICH[t.bereich] !== 'Ich' && BEREICH[t.bereich]].filter(Boolean).map(esc).join(' · ')}</div></div></div>`;
  };

  main.innerHTML = `
  <header class="head mhead"><div><div class="sub"><a href="#projekte" class="crumb">Projekte</a> › ${esc(PHASEN[p.phase] || '')}</div><h1>${esc(p.titel)}</h1>
    <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center">${tag(p.art)}
      ${p.ziel ? `<span class="small">Ziel: ${esc(p.ziel)}</span>` : ''}
      ${p.beteiligt || ks.length ? `<span class="small">Beteiligt: ${ks.length ? ks.map(k => `<a href="#kontakte/${esc(k.id)}">${esc(k.name)}</a>`).join(', ') : ''}${ks.length && p.beteiligt ? ' · ' : ''}${esc(rest(p.beteiligt, ks))}</span>` : ''}
      ${p.start || p.ende ? `<span class="small muted">${p.start ? kurz(p.start) + p.start.slice(0, 4) : ''} – ${p.ende ? kurz(p.ende) + p.ende.slice(0, 4) : ''}</span>` : ''}</div></div>
    <div class="right"><div class="seg" role="group" aria-label="Phase">${Object.entries(PHASEN).map(([k, n]) => `<button data-phase="${k}" class="${p.phase === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <button class="btn" data-bearb>Bearbeiten</button><button class="btn pri" data-task>+ Aufgabe</button></div></header>
  ${hinweis ? `<div class="card small hint">${esc(hinweis)}</div>` : ''}
  ${ms.length ? `<section class="card"><h2 style="margin-bottom:12px">Meilensteine</h2><div class="ms">${ms.map((m, i) =>
    `<button class="msi ${m.erledigt ? 'ok' : i === nextIdx ? 'next' : ''}" data-ms="${esc(m.id)}" title="${m.erledigt ? 'Als offen markieren' : 'Als erreicht markieren'}"><span class="small ${m.datum && !m.erledigt && m.datum < td ? 'ueber' : 'muted'}">${m.datum ? kurz(m.datum) + m.datum.slice(0, 4) : esc(m.wann || '–')}</span><span>${esc(m.label)}</span></button>`).join('')}</div></section>` : ''}
  <div class="grid3">
    <section class="card span2"><h2 style="margin-bottom:12px">Aufgaben</h2>
      <div class="pcols">${Object.entries(cols).map(([k, n]) => `<div><div class="bhead">${n}<span>${by[k].length}</span></div>${by[k].map(item).join('') || '<div class="empty small">–</div>'}</div>`).join('')}</div>
    </section>
    <div class="side">
      <section class="card"><h2>Zeit</h2><div class="num" style="margin:6px 0 4px" id="pLive">${hm(total)} h</div>
        <div class="small muted" style="margin-bottom:10px">${CATS.map(c => { const v = zeit.filter(e => e.cat === c.k).reduce((a, e) => a + e.min, 0) + (timer.projekt === p.id && timer.cat === c.k ? live : 0); return v ? `${esc(c.s)} ${hm(v)}` : ''; }).filter(Boolean).join(' · ') || 'Noch keine Zeit erfasst.'}</div>
        <div class="cats">${CATS.map(c => `<button class="catbtn ${timer.cat === c.k && timer.projekt === p.id ? 'on' : ''}" data-pcat="${c.k}"><span class="sq" style="background:${c.c}"></span>${esc(c.s)}</button>`).join('')}</div>
        <div class="small muted" style="margin-top:8px">Startet den Timer für dieses Projekt.</div></section>
      <section class="card"><div class="head"><h2>Gespräche</h2><div class="right"><a class="btn" href="#gespraeche/neu?projekt=${esc(p.id)}">+ Gespräch</a></div></div>
        ${gs.length ? gs.map(g => `<a class="lrow" href="#gespraeche/${esc(g.id)}"><span>${esc(g.titel)}</span><span class="small muted">${g.datum ? kurz(g.datum) + g.datum.slice(0, 4) : ''}</span></a>`).join('') : '<div class="empty small">Noch keine verknüpften Gespräche.</div>'}</section>
      ${p.notiz ? `<section class="card"><h2>Notiz</h2><p class="pre small" style="margin:6px 0 0">${esc(p.notiz)}</p></section>` : ''}
    </div>
  </div>`;

  main.onclick = e => {
    const el = e.target.closest('[data-phase],[data-bearb],[data-task],[data-ms],[data-edit],[data-pcat]'); if (!el) return;
    if (el.dataset.phase) store.put('projekte', { ...p, phase: el.dataset.phase });
    else if ('bearb' in el.dataset) editProjekt(p);
    else if ('task' in el.dataset) openTask({ projekt: p.id, bereich: 'ich' }, ctx.rerender);
    else if (el.dataset.edit) openTask(el.dataset.edit, ctx.rerender);
    else if (el.dataset.ms) store.put('projekte', { ...p, meilensteine: ms.map(m => m.id === el.dataset.ms ? { ...m, erledigt: !m.erledigt } : m) });
    else if (el.dataset.pcat) tap(el.dataset.pcat, p.id);
  };
  main.onchange = e => {
    const id = e.target.dataset.pdone; if (!id) return;
    const t = store.one('tasks', id); if (t) store.put('tasks', { ...t, status: e.target.checked ? 'erledigt' : 'offen' });
  };
}

// Teil von «Beteiligt», der keinem Kontakt zugeordnet ist
function rest(text, ks) {
  const names = ks.map(k => kontakte.norm(k.name));
  return String(text || '').split(/[,;]+/).map(s => s.trim()).filter(s => s && !names.includes(kontakte.norm(s.replace(/\(.*?\)/g, '')))).join(', ');
}

export function tick() {
  const t = store.get().timer, el = document.getElementById('pLive'), id = decodeURIComponent(location.hash.split('/')[1] || '');
  if (el && t.cat && t.projekt === id) el.textContent = hm(minutesOf(id) + liveMin()) + ' h';
}

// ---------- Dialoge ----------
export function editProjekt(p) {
  const neu = !p; p = p ? { ...p } : newProjekt();
  let ms = (p.meilensteine || []).map(m => ({ ...m }));
  const msRows = () => ms.map((m, i) => `<div class="msrow" data-i="${i}">
      <input type="text" data-k="label" value="${esc(m.label)}" placeholder="Meilenstein" aria-label="Meilenstein">
      <input type="date" data-k="datum" value="${esc(m.datum || '')}" aria-label="Datum">
      <label class="chk"><input type="checkbox" data-k="erledigt"${m.erledigt ? ' checked' : ''}> erreicht</label>
      <button type="button" class="btn" data-msdel="${i}" aria-label="Entfernen">×</button></div>`).join('');
  const sel = (o, v) => Object.entries(o).map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${esc(typeof n === 'string' ? n : n.n)}</option>`).join('');
  dialog(`<h2>${neu ? 'Neues Projekt' : 'Projekt bearbeiten'}</h2>
    <div class="form">
      <label class="f full">Titel<input type="text" name="titel" required value="${esc(p.titel)}"></label>
      <label class="f">Art<select name="art">${sel(ARTEN, p.art)}</select></label>
      <label class="f">Phase<select name="phase">${sel(PHASEN, p.phase)}</select></label>
      <label class="f full">Ziel<input type="text" name="ziel" value="${esc(p.ziel)}"></label>
      <label class="f full">Beteiligt<input type="text" name="beteiligt" value="${esc(p.beteiligt)}" placeholder="Namen mit Komma getrennt; bekannte Kontakte werden verknüpft"></label>
      <label class="f">Start<input type="date" name="start" value="${esc(p.start || '')}"></label>
      <label class="f">Ende<input type="date" name="ende" value="${esc(p.ende || '')}"></label>
      <div class="full"><div class="f" style="margin-bottom:6px">Meilensteine</div><div id="msl">${msRows()}</div><button type="button" class="btn ghost" data-msadd style="margin-top:6px">+ Meilenstein</button></div>
      <label class="f full">Notiz<textarea name="notiz" rows="4">${esc(p.notiz)}</textarea></label>
    </div>
    <div class="err small"></div>
    <div class="actions">${neu ? '' : '<button type="button" class="btn danger left" data-del>Projekt löschen</button>'}<button type="button" class="btn" data-x>Abbrechen</button><button class="btn pri">Speichern</button></div>`,
  (f, close) => {
    const msl = f.querySelector('#msl');
    const read = () => { msl.querySelectorAll('.msrow').forEach(r => { const m = ms[+r.dataset.i]; m.label = r.querySelector('[data-k=label]').value.trim(); m.datum = r.querySelector('[data-k=datum]').value || null; m.erledigt = r.querySelector('[data-k=erledigt]').checked; }); };
    f.onclick = e => {
      if (e.target.closest('[data-msadd]')) { read(); ms.push({ id: uid(), label: '', datum: null, wann: '', erledigt: false }); msl.innerHTML = msRows(); msl.querySelector('.msrow:last-child input').focus(); }
      const d = e.target.closest('[data-msdel]'); if (d) { read(); ms.splice(+d.dataset.msdel, 1); msl.innerHTML = msRows(); }
      const del = e.target.closest('[data-del]');
      if (del && armed(del)) { tasksOf(p.id).forEach(t => store.put('tasks', { ...t, projekt: null })); store.del('projekte', p.id); close(); location.hash = '#projekte'; }
    };
    f.onsubmit = e => {
      e.preventDefault(); read();
      const titel = f.titel.value.trim(); if (!titel) { f.querySelector('.err').textContent = 'Bitte einen Titel angeben.'; return; }
      const beteiligt = f.beteiligt.value.trim();
      const r = store.put('projekte', { ...p, titel, art: f.art.value, phase: f.phase.value, ziel: f.ziel.value.trim(), beteiligt, kontakte: kontakte.zuordnen(beteiligt).ids,
        start: f.start.value || null, ende: f.ende.value || null, notiz: f.notiz.value, meilensteine: ms.filter(m => m.label) });
      close(); if (neu) location.hash = '#projekte/' + r.id;
    };
  }, { wide: true });
}

export function vorlageDialog() {
  const opts = Object.entries(ARTEN).map(([k, a]) => `<option value="${k}">${esc(a.n)}</option>`).join('');
  const preview = art => `<div class="small muted">Meilensteine: ${VORLAGEN[art].ms.map(m => esc(m[0])).join(' · ')}</div><div class="small muted" style="margin-top:4px">${VORLAGEN[art].tasks.length} Aufgaben werden angelegt${VORLAGEN[art].ms[0][1] === null ? ', ohne Daten' : ', mit Fristen ab Stichdatum'}.</div>${VORLAGEN[art].hinweis ? `<div class="small" style="margin-top:4px;color:#86602F">${esc(VORLAGEN[art].hinweis)}</div>` : ''}`;
  dialog(`<h2>Projekt aus Vorlage</h2>
    <div class="form">
      <label class="f">Art<select name="art">${opts}</select></label>
      <label class="f"><span id="stl">${ARTEN.kon.stich}</span><input type="date" name="stich"></label>
      <label class="f full">Titel<input type="text" name="titel" required placeholder="z.B. Bandfestival Januar"></label>
      <div class="full" id="pv">${preview('kon')}</div>
      <p class="small muted full" style="margin:0">Die Abstände sind Richtwerte. Fristen und Zuständigkeiten danach mit dem Übergabeprotokoll abgleichen und anpassen.</p>
    </div><div class="err small"></div>
    <div class="actions"><button type="button" class="btn" data-x>Abbrechen</button><button class="btn pri">Anlegen</button></div>`,
  (f, close) => {
    f.art.onchange = () => { f.querySelector('#stl').textContent = ARTEN[f.art.value].stich; f.querySelector('#pv').innerHTML = preview(f.art.value); };
    f.onsubmit = e => {
      e.preventDefault();
      const titel = f.titel.value.trim(), art = f.art.value, stich = f.stich.value;
      if (!titel) { f.querySelector('.err').textContent = 'Bitte einen Titel angeben.'; return; }
      if (!stich && VORLAGEN[art].ms[0][1] !== null) { f.querySelector('.err').textContent = 'Für diese Vorlage braucht es ein Stichdatum.'; return; }
      const p = fromVorlage(art, titel, stich || null); close(); location.hash = '#projekte/' + p.id;
    };
  });
}
