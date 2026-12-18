import * as store from '../store.js';
import { esc, ds, pd, addD, monday, today, hm, hms, tm, kurz, MN, WD, pad } from '../util.js';
import { CATS, CAT, ist, soll, saldo, tap, liveMin, entry } from '../time.js';
import { projektName } from '../projekte.js';

let weekOff = 0, editId = null;

export function tick() {
  const t = store.get().timer, el = document.getElementById('zLive');
  if (el && t.cat) el.textContent = hms((Date.now() - t.start) / 1000);
}

function parseDur(s) {
  const m = String(s).trim().match(/^(\d+)(?:([:.,])(\d{1,2}))?$/); if (!m) return 0;
  return +m[1] * 60 + (m[3] ? (m[2] === ':' ? +m[3] : Math.round(+('0.' + m[3]) * 60)) : 0);
}

export function render(main, ctx) {
  const now = new Date(), td = today(), t = store.get().timer, cfg = store.get().settings;
  const mo = addD(monday(now), weekOff * 7), su = addD(mo, 6), a = ds(mo), b = ds(su);
  const m1 = new Date(now.getFullYear(), now.getMonth(), 1), m2 = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const wI = ist(a, b), wS = soll(mo, su), mI = ist(ds(m1), ds(m2)), mS = soll(m1, now), sa = saldo();
  const es = store.list('zeit').filter(e => e.date >= a && e.date <= b).sort((x, y) => (x.date + (x.start || 0)).localeCompare(y.date + (y.start || 0)));
  const ed = editId && store.one('zeit', editId);
  const days = [...Array(7)].map((_, i) => { const d = addD(mo, i), s = ds(d); return { d, s, tot: es.filter(e => e.date === s).reduce((n, e) => n + e.min, 0) }; });
  const maxDay = Math.max(360, ...days.map(x => x.tot));

  let list = '', last = '';
  for (const e of es) {
    if (e.date !== last) { last = e.date; const d = pd(e.date); list += `<tr><td colspan="5" style="background:var(--soft);font-weight:600">${WD[d.getDay()]} ${kurz(e.date)} · ${hm(days.find(x => x.s === e.date)?.tot || 0)}</td></tr>`; }
    list += `<tr><td>${esc(CAT[e.cat]?.s || e.cat)}${e.src === 'rueckblick' ? ' <span class="muted small">(Rückblick)</span>' : e.src === 'manuell' ? ' <span class="muted small">(nachgetragen)</span>' : ''}</td>
      <td style="white-space:nowrap">${e.start ? tm(e.start) + '–' + tm(e.end) : '–'}</td><td class="r">${hm(e.min)}</td><td>${e.projekt && projektName(e.projekt) ? `<a class="chip proj" href="#projekte/${esc(e.projekt)}">${esc(projektName(e.projekt))}</a> ` : ''}${esc(e.note || '')}</td>
      <td class="r" style="white-space:nowrap"><button class="btn" style="height:30px" data-ed="${esc(e.id)}">Bearbeiten</button> <button class="btn danger" style="height:30px" data-del="${esc(e.id)}">Löschen</button></td></tr>`;
  }

  main.innerHTML = `
  <header class="head mhead"><div><div class="sub">Soll ${String(cfg.week).replace('.', ',')} h pro Woche · Jahresarbeitszeit</div><h1>Zeit</h1></div>
    <div class="right"><button class="btn" data-x="m">Monat als Excel</button><button class="btn" data-x="y">Jahr als Excel</button></div></header>
  <div class="grid3">
    <section class="card span2">
      <div class="row" style="align-items:center">
        <div style="flex:1 1 220px">
          <div class="sub">${t.cat ? 'Läuft seit ' + tm(t.start) + ' · ' + esc(CAT[t.cat].s) + (t.projekt && projektName(t.projekt) ? ' · ' + esc(projektName(t.projekt)) : '') : 'Keine Tätigkeit läuft'}</div>
          <div style="font-size:52px;font-weight:600;font-variant-numeric:tabular-nums;letter-spacing:-.02em;line-height:1.1;${t.cat ? '' : 'color:#A3A4A6'}" id="zLive">${hms(liveMin() * 60)}</div>
        </div>
        <div class="cats" style="flex:1 1 280px">
          ${CATS.map(c => `<button class="catbtn ${t.cat === c.k ? 'on' : ''}" data-cat="${c.k}" aria-pressed="${t.cat === c.k}"><span class="sq" style="background:${c.c}"></span>${esc(c.s)}<span class="tt">${hm(ist(td, td, c.k))}</span></button>`).join('')}
          <button class="btn" style="grid-column:span 2;height:44px;justify-content:center" data-stop ${t.cat ? '' : 'disabled'}>Stoppen</button>
        </div>
      </div>
    </section>
    <section class="card" style="display:flex;flex-direction:column;gap:10px">
      <div><div class="sub">Woche</div><div class="num">${hm(wI)} <span class="small muted" style="font-weight:400">von ${hm(wS)}</span></div></div>
      <div><div class="sub">${MN[now.getMonth()]}</div><div class="num">${hm(mI)} <span class="small muted" style="font-weight:400">Soll bis heute ${hm(mS)}</span></div></div>
      <div><div class="sub">Saldo Jahresarbeitszeit</div><div class="num ${sa < 0 ? 'neg' : ''}">${sa === null ? '–' : (sa > 0 ? '+' : '') + hm(sa)}</div>${sa === null ? `<div class="small muted">zählt ab ${kurz(cfg.start)}${cfg.start.slice(0, 4)}</div>` : ''}</div>
    </section>
  </div>
  <section class="card">
    <div class="head" style="margin-bottom:10px"><h2>Woche ${kurz(a)}–${kurz(b)}</h2>
      <div class="right"><button class="btn" data-w="-1" aria-label="Vorherige Woche">‹</button><button class="btn" data-w="0">Diese Woche</button><button class="btn" data-w="1" aria-label="Nächste Woche">›</button></div></div>
    <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px">
      ${days.slice(0, 7).map(x => `<div style="display:grid;grid-template-columns:40px minmax(0,1fr) 48px;gap:10px;align-items:center;font-size:13px">
        <span class="muted">${WD[x.d.getDay()]}</span>
        <div style="display:flex;height:12px;background:#F1F0EC;border-radius:3px;overflow:hidden">${CATS.map(c => { const v = es.filter(e => e.date === x.s && e.cat === c.k).reduce((n, e) => n + e.min, 0); return v ? `<div style="width:${v / maxDay * 100}%;background:${c.c}"></div>` : ''; }).join('')}</div>
        <span style="text-align:right;font-variant-numeric:tabular-nums">${x.tot ? hm(x.tot) : '–'}</span></div>`).join('')}
    </div>
    <div class="legend" style="margin-bottom:12px">${CATS.map(c => `<span><i style="background:${c.c}"></i>${esc(c.s)}</span>`).join('')}</div>
    <div class="scroll"><table class="list"><thead><tr><th>Bereich</th><th>Zeit</th><th class="r">Dauer</th><th>Notiz</th><th></th></tr></thead>
    <tbody>${list || '<tr><td colspan="5" class="muted">Keine Einträge in dieser Woche.</td></tr>'}</tbody></table></div>
  </section>
  <section class="card">
    <h2 style="margin-bottom:10px">${ed ? 'Eintrag bearbeiten' : 'Eintrag nachtragen'}</h2>
    <form id="zf" class="form" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr))">
      <label class="f">Datum<input type="date" name="date" required value="${esc(ed ? ed.date : td)}"></label>
      <label class="f">Bereich<select name="cat">${CATS.map(c => `<option value="${c.k}"${ed && ed.cat === c.k ? ' selected' : ''}>${esc(c.s)}</option>`).join('')}</select></label>
      <label class="f">Von<input type="time" name="von" value="${ed && ed.start ? tm(ed.start) : ''}"></label>
      <label class="f">Bis<input type="time" name="bis" value="${ed && ed.end ? tm(ed.end) : ''}"></label>
      <label class="f">oder Dauer (h:mm)<input type="text" name="dur" inputmode="decimal" placeholder="1:30" value="${ed && !ed.start ? hm(ed.min) : ''}"></label>
      <label class="f">Projekt<select name="projekt"><option value="">Kein Projekt</option>${store.list('projekte').sort((x, y) => x.titel.localeCompare(y.titel)).map(p => `<option value="${esc(p.id)}"${ed && ed.projekt === p.id ? ' selected' : ''}>${esc(p.titel)}</option>`).join('')}</select></label>
      <label class="f full">Notiz<input type="text" name="note" value="${esc(ed ? ed.note || '' : '')}" maxlength="160"></label>
      <div class="actions full">${ed ? '<button type="button" class="btn" data-cancel>Abbrechen</button>' : ''}<button class="btn pri" type="submit">Speichern</button></div>
      <div class="err small full" style="color:var(--danger)"></div>
    </form>
  </section>`;

  main.onclick = e => {
    const el = e.target.closest('[data-cat],[data-stop],[data-w],[data-ed],[data-del],[data-cancel],[data-x]'); if (!el) return;
    if (el.dataset.cat) tap(el.dataset.cat);
    else if ('stop' in el.dataset) tap(null);
    else if (el.dataset.w !== undefined) { weekOff = +el.dataset.w === 0 ? 0 : weekOff + +el.dataset.w; ctx.rerender(); }
    else if (el.dataset.ed) { editId = el.dataset.ed; ctx.rerender(); document.getElementById('zf').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    else if (el.dataset.del) { if (!el.dataset.armed) { el.dataset.armed = 1; el.textContent = 'Sicher?'; return; } store.del('zeit', el.dataset.del); }
    else if ('cancel' in el.dataset) { editId = null; ctx.rerender(); }
    else if (el.dataset.x) exportXlsx(el.dataset.x === 'y', ctx);
  };
  main.onsubmit = e => {
    e.preventDefault();
    const fm = e.target, date = fm.date.value, von = fm.von.value, bis = fm.bis.value;
    let start = null, end = null, min = 0;
    if (von && bis) { const base = pd(date).getTime(); start = base + (+von.slice(0, 2) * 60 + +von.slice(3)) * 60000; end = base + (+bis.slice(0, 2) * 60 + +bis.slice(3)) * 60000; if (end <= start) end += 86400000; min = Math.round((end - start) / 60000); }
    else min = parseDur(fm.dur.value);
    if (!date || min < 1) { fm.querySelector('.err').textContent = 'Bitte Von und Bis oder eine Dauer angeben.'; return; }
    const old = editId && store.one('zeit', editId);
    const projekt = fm.projekt.value || null;
    store.put('zeit', old ? { ...old, date, cat: fm.cat.value, start, end, min, note: fm.note.value.trim(), projekt } : entry({ date, cat: fm.cat.value, start, end, min, note: fm.note.value.trim(), projekt }));
    editId = null;
  };
}

function exportXlsx(year, ctx) {
  if (!window.XLSX) { ctx.toast('Excel-Export wird noch geladen …'); return; }
  const now = new Date(), y = now.getFullYear(), r2 = v => +(v / 60).toFixed(2);
  const wb = XLSX.utils.book_new();
  let a, b, name;
  if (year) {
    a = y + '-01-01'; b = y + '-12-31'; name = `Zeiterfassung Leitung MSJ ${y}.xlsx`;
    const rows = [['Monat', ...CATS.map(c => c.n), 'Total h', 'Soll h', 'Differenz h', 'Saldo kumuliert h']]; let cum = 0;
    for (let i = 0; i < 12; i++) { const f = new Date(y, i, 1), t = new Date(y, i + 1, 0), fs = ds(f), ts = ds(t), tot = ist(fs, ts), so = soll(f, t); cum += tot - so; rows.push([MN[i], ...CATS.map(c => r2(ist(fs, ts, c.k))), r2(tot), r2(so), r2(tot - so), r2(cum)]); }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Übersicht');
  } else {
    const f = new Date(y, now.getMonth(), 1), t = new Date(y, now.getMonth() + 1, 0); a = ds(f); b = ds(t);
    name = `Zeiterfassung Leitung MSJ ${y}-${pad(now.getMonth() + 1)}.xlsx`;
    const tot = ist(a, b), so = soll(f, t);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Bereich', 'Stunden'], ...CATS.map(c => [c.n, r2(ist(a, b, c.k))]), ['Total', r2(tot)], ['Soll', r2(so)], ['Differenz', r2(tot - so)]]), 'Übersicht');
  }
  const rows = store.list('zeit').filter(e => e.date >= a && e.date <= b).sort((x, y2) => (x.date + (x.start || 0)).localeCompare(y2.date + (y2.start || 0)))
    .map(e => [pd(e.date), WD[pd(e.date).getDay()], CAT[e.cat]?.n || e.cat, e.start ? tm(e.start) : '', e.end ? tm(e.end) : '', e.min, r2(e.min), e.src === 'app' ? 'App' : e.src === 'rueckblick' ? 'Rückblick' : 'nachgetragen', projektName(e.projekt) || '', e.note || '']);
  const ws = XLSX.utils.aoa_to_sheet([['Datum', 'Tag', 'Bereich', 'Von', 'Bis', 'Minuten', 'Stunden', 'Quelle', 'Projekt', 'Notiz'], ...rows], { cellDates: true, dateNF: 'dd.mm.yyyy' });
  ws['!cols'] = [{ wch: 11 }, { wch: 4 }, { wch: 32 }, { wch: 6 }, { wch: 6 }, { wch: 8 }, { wch: 8 }, { wch: 12 }, { wch: 28 }, { wch: 40 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Einträge');
  const pj = {};
  store.list('zeit').filter(e => e.date >= a && e.date <= b && e.projekt).forEach(e => { pj[e.projekt] = (pj[e.projekt] || 0) + e.min; });
  if (Object.keys(pj).length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Projekt', 'Stunden'], ...Object.entries(pj).map(([id, m]) => [projektName(id) || '(gelöscht)', r2(m)]).sort((x, y) => y[1] - x[1])]), 'Projekte');
  XLSX.writeFile(wb, name);
}
