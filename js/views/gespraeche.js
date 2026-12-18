// Gesprächsnotizen: Liste, Notiz, Pendenzen als Aufgaben, Word/PDF, vertrauliche Notizen verschlüsselt
import * as store from '../store.js';
import * as krypto from '../crypto.js';
import * as kontakte from '../kontakte.js';
import * as docx from '../docx.js';
import { esc, kurz, lang, today, uid } from '../util.js';
import { newTask } from '../tasks.js';
import { openTask } from '../editor.js';
import { dialog, armed } from './common.js';

export const ARTEN = ['Übergabe', 'Sekretariat', 'LMS', 'Leitungskonferenz', 'Teamkonferenz', 'Kollegium', 'Einzelgespräch', 'Mitarbeitendengespräch', 'Elterngespräch', 'PreCollege', 'Hochschule', 'Extern'];
const IMMER_VERTRAULICH = ['Elterngespräch', 'Mitarbeitendengespräch'];
const GEHEIM = ['teilnehmende', 'kontakte', 'inhalte', 'beschluesse', 'pendenzen', 'aufgaben'];
let q = '', artF = '';

// Anzeigbare Sicht (null, wenn gesperrt)
export function sicht(g) {
  if (!g) return null;
  if (!g.geheim) return g;
  const d = krypto.plain(g);
  return d && !d._fehler ? { ...g, ...d } : null;
}
export const kontakteVon = g => (sicht(g)?.kontakte || []);

async function speichern(g) {
  const base = { id: g.id, titel: g.titel, art: g.art, datum: g.datum, dauer: g.dauer, projekte: g.projekte || [], vertraulich: !!g.vertraulich, erstellt: g.erstellt };
  if (g.vertraulich) {
    const d = {}; GEHEIM.forEach(f => d[f] = g[f]);
    return store.put('gespraeche', { ...base, geheim: await krypto.encrypt(d, base.id) });
  }
  const r = { ...base }; GEHEIM.forEach(f => r[f] = g[f]);
  return store.put('gespraeche', r);
}

const zeilen = s => String(s || '').split('\n').map(l => l.replace(/^\s*[-–•*]\s*/, '').trim()).filter(Boolean);

export function render(main, ctx) {
  const [, raw = ''] = location.hash.split('/');
  const [sub, query = ''] = decodeURIComponent(raw).split('?');
  if (sub === 'neu') { const pj = new URLSearchParams(query).get('projekt'); history.replaceState(null, '', '#gespraeche'); setTimeout(() => edit(null, pj ? { projekte: [pj] } : {}), 0); }
  const id = sub && sub !== 'neu' ? sub : '';
  const all = store.list('gespraeche').sort((a, b) => (b.datum || '').localeCompare(a.datum || '') || (b.erstellt || '').localeCompare(a.erstellt || ''));
  const needLock = all.some(g => g.geheim) && !krypto.isUnlocked();
  const ql = q.toLowerCase();
  const list = all.filter(g => (!artF || g.art === artF) && (!ql || [g.titel, g.art, sicht(g)?.teilnehmende, sicht(g)?.inhalte].join(' ').toLowerCase().includes(ql)));
  const cur = id ? store.one('gespraeche', id) : null;
  const mobile = innerWidth <= 760;

  const listHtml = `<section class="glist">
      <div class="filters" style="margin-bottom:8px"><input type="search" placeholder="Suchen" value="${esc(q)}" data-q style="flex:1 1 140px">
        <select data-art aria-label="Art"><option value="">Alle Arten</option>${[...new Set([...ARTEN, ...all.map(g => g.art).filter(Boolean)])].map(a => `<option${a === artF ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select></div>
      ${list.map(g => `<a class="gitem${g.id === id ? ' on' : ''}" href="#gespraeche/${esc(g.id)}"><span class="small muted">${esc(g.art || 'Gespräch')} · ${g.datum ? kurz(g.datum) + g.datum.slice(0, 4) : 'ohne Datum'}</span><span>${g.vertraulich ? '<span title="Vertraulich, verschlüsselt">🔒 </span>' : ''}${esc(g.titel)}</span></a>`).join('')
        || `<div class="empty small">${all.length ? 'Keine Treffer.' : 'Noch keine Gesprächsnotizen.'}</div>`}
    </section>`;

  main.innerHTML = `
  <header class="head mhead"><div><div class="sub">${all.length} Notiz${all.length === 1 ? '' : 'en'}</div><h1>Gespräche</h1></div>
    <div class="right">${krypto.isUnlocked() ? '<button class="btn" data-lock>🔒 Sperren</button>' : ''}<button class="btn pri" data-neu>+ Neu</button></div></header>
  ${needLock || (!krypto.isSetup() && !all.length) ? krypto.lockCard(needLock ? 'Vertrauliche Notizen sind gesperrt.' : '') : ''}
  <div class="split">${mobile && id ? '' : listHtml}
    ${cur ? note(cur) : mobile ? '' : `<section class="card muted small">Notiz links auswählen oder mit «+ Neu» erfassen.</section>`}</div>`;

  main.onclick = async e => {
    const el = e.target.closest('[data-neu],[data-bearb],[data-word],[data-pdf],[data-pend],[data-ptask],[data-lock],[data-mkk]'); if (!el) return;
    if ('neu' in el.dataset) edit(null);
    else if ('lock' in el.dataset) { krypto.lock(); ctx.rerender(); }
    else if ('bearb' in el.dataset) edit(cur);
    else if ('word' in el.dataset) word(sicht(cur));
    else if ('pdf' in el.dataset) pdf(sicht(cur));
    else if (el.dataset.ptask) openTask(el.dataset.ptask, ctx.rerender);
    else if (el.dataset.pend !== undefined) {
      const g = sicht(cur), text = zeilen(g.pendenzen)[+el.dataset.pend];
      const t = store.put('tasks', newTask({ titel: text, gespraech: g.id, projekt: (g.projekte || [])[0] || null, bereich: 'ich', datum: null }));
      await speichern({ ...g, aufgaben: { ...(g.aufgaben || {}), [text]: t.id } });
      openTask(t.id, ctx.rerender);
    } else if ('mkk' in el.dataset) kontakteAnlegen(sicht(cur), ctx);
  };
  main.oninput = e => { if ('q' in e.target.dataset) { q = e.target.value; const pos = e.target.selectionStart; ctx.rerender(); const i = document.querySelector('[data-q]'); i.focus(); i.setSelectionRange(pos, pos); } };
  main.onchange = e => { if ('art' in e.target.dataset) { artF = e.target.value; ctx.rerender(); } };
  main.onsubmit = e => { if (e.target.dataset.krypto) { e.preventDefault(); krypto.handleLockSubmit(e.target, ctx.rerender); } };
}

function note(g0) {
  const back = `<a href="#gespraeche" class="crumb mobile-only">‹ Alle Gespräche</a>`;
  const g = sicht(g0);
  const meta = [g0.art, g0.datum && lang(g0.datum), g0.dauer && g0.dauer + ' Min.'].filter(Boolean).map(esc).join(' · ');
  if (!g) return `<section class="card note">${back}<div class="small muted">${meta}</div><h1 style="font-size:22px;margin:4px 0 10px">${esc(g0.titel)}</h1>
    <p class="muted">🔒 Vertrauliche Notiz. Zum Lesen oben entsperren.</p></section>`;
  const ks = (g.kontakte || []).map(id => kontakte.sicht(store.one('kontakte', id))).filter(Boolean);
  const unb = kontakte.zuordnen(g.teilnehmende).unbekannt;
  const ps = (g.projekte || []).map(id => store.one('projekte', id)).filter(Boolean);
  const pend = zeilen(g.pendenzen);
  const list = s => { const z = zeilen(s); return z.length > 1 ? `<ul>${z.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : z.length ? `<p>${esc(z[0])}</p>` : '<p class="muted small">–</p>'; };
  return `<section class="card note">${back}
    <div class="head"><div><div class="small muted">${meta}</div><h1 style="font-size:22px;margin-top:4px">${esc(g.titel)}</h1></div>
      <div class="right">${g.vertraulich ? '<span class="chip frist">Vertraulich · verschlüsselt</span>' : ''}<button class="btn" data-bearb>Bearbeiten</button><button class="btn" data-word>Word</button><button class="btn" data-pdf>PDF</button></div></div>
    <dl class="kv">
      <dt>Teilnehmende</dt><dd>${ks.map(k => `<a href="#kontakte/${esc(k.id)}">${esc(k.name)}</a>`).join(', ')}${ks.length && unb.length ? ', ' : ''}${esc(unb.join(', '))}${!ks.length && !unb.length ? esc(g.teilnehmende || '–') : ''}
        ${unb.length ? `<button class="btn ghost" style="height:28px;margin-left:6px" data-mkk>${unb.length === 1 ? 'Als Kontakt anlegen' : unb.length + ' als Kontakte anlegen'}</button>` : ''}</dd>
      ${ps.length ? `<dt>Projekte</dt><dd>${ps.map(p => `<a href="#projekte/${esc(p.id)}">${esc(p.titel)}</a>`).join(' · ')}</dd>` : ''}
    </dl>
    <h2>Inhalte</h2>${list(g.inhalte)}
    <h2>Beschlüsse</h2>${list(g.beschluesse)}
    <h2>Pendenzen</h2>
    ${pend.length ? pend.map((l, i) => { const tid = g.aufgaben?.[l], t = tid && store.one('tasks', tid);
      return `<div class="prow"><span${t && t.status === 'erledigt' ? ' class="done"' : ''}>${esc(l)}</span>${t ? `<button class="chip" data-ptask="${esc(t.id)}">Aufgabe${t.status === 'erledigt' ? ' · erledigt' : t.datum || t.frist ? ' · ' + kurz(t.datum || t.frist) : ''}</button>` : `<button class="btn ghost" style="height:28px" data-pend="${i}">+ als Aufgabe</button>`}</div>`; }).join('') : '<p class="muted small">–</p>'}
    ${g.vertraulich && pend.length ? '<p class="small muted">Hinweis: Aufgaben aus vertraulichen Gesprächen sind nicht verschlüsselt. Im Aufgabentitel keine Namen von Eltern oder Schüler:innen verwenden.</p>' : ''}
  </section>`;
}

// ---------- Bearbeiten ----------
function edit(g0, preset = {}) {
  if (g0 && g0.geheim && !sicht(g0)) return;
  const neu = !g0;
  const g = g0 ? { ...sicht(g0) } : { id: 'g' + uid(), titel: '', art: '', datum: today(), dauer: '', vertraulich: false, projekte: [], teilnehmende: '', inhalte: '', beschluesse: '', pendenzen: '', aufgaben: {}, erstellt: new Date().toISOString(), ...preset };
  const ps = store.list('projekte').sort((a, b) => a.titel.localeCompare(b.titel));
  const canLock = krypto.isUnlocked();
  dialog(`<h2>${neu ? 'Neues Gespräch' : 'Gespräch bearbeiten'}</h2>
    <div class="form">
      <label class="f full">Titel<input type="text" name="titel" required value="${esc(g.titel)}"></label>
      <label class="f">Art<input type="text" name="art" list="gartl" value="${esc(g.art)}" placeholder="z.B. Sekretariat"><datalist id="gartl">${ARTEN.map(a => `<option value="${esc(a)}">`).join('')}</datalist></label>
      <label class="f">Datum<input type="date" name="datum" value="${esc(g.datum || '')}"></label>
      <label class="f">Dauer (Min.)<input type="number" name="dauer" min="0" step="5" value="${esc(g.dauer || '')}"></label>
      <label class="chk" style="align-self:end"><input type="checkbox" name="vertraulich"${g.vertraulich ? ' checked' : ''}${canLock ? '' : ' disabled'}> Vertraulich (verschlüsselt)</label>
      <div class="small muted full" id="vhint">${canLock ? 'Vertraulich: Teilnehmende, Inhalte, Beschlüsse und Pendenzen werden verschlüsselt. Der Titel bleibt lesbar, deshalb dort keine Namen von Eltern oder Schüler:innen.' : 'Für vertrauliche Notizen zuerst in «Gespräche» oben das Passwort festlegen bzw. entsperren.'}</div>
      <label class="f full">Teilnehmende<input type="text" name="teilnehmende" value="${esc(g.teilnehmende)}" placeholder="Namen mit Komma getrennt; bekannte Kontakte werden verknüpft"></label>
      ${ps.length ? `<div class="f full">Projekte<div class="checks">${ps.map(p => `<label class="chk"><input type="checkbox" name="pj" value="${esc(p.id)}"${(g.projekte || []).includes(p.id) ? ' checked' : ''}> ${esc(p.titel)}</label>`).join('')}</div></div>` : ''}
      <label class="f full">Inhalte (ein Punkt pro Zeile)<textarea name="inhalte" rows="6">${esc(g.inhalte)}</textarea></label>
      <label class="f full">Beschlüsse<textarea name="beschluesse" rows="3">${esc(g.beschluesse)}</textarea></label>
      <label class="f full">Pendenzen (eine pro Zeile, lassen sich danach als Aufgabe übernehmen)<textarea name="pendenzen" rows="3">${esc(g.pendenzen)}</textarea></label>
    </div><div class="err small"></div>
    <div class="actions">${neu ? '' : '<button type="button" class="btn danger left" data-del>Löschen</button>'}<button type="button" class="btn" data-x>Abbrechen</button><button class="btn pri">Speichern</button></div>`,
  (f, close) => {
    const force = () => { if (IMMER_VERTRAULICH.includes(f.art.value.trim())) { f.vertraulich.checked = true; f.vertraulich.disabled = true; f.querySelector('#vhint').textContent = f.art.value.trim() + ' ist immer vertraulich und wird verschlüsselt.' + (canLock ? '' : ' Zuerst das Passwort festlegen bzw. entsperren.'); } else if (canLock) f.vertraulich.disabled = false; };
    f.art.oninput = force; force();
    f.onclick = e => { const d = e.target.closest('[data-del]'); if (d && armed(d)) { store.del('gespraeche', g.id); close(); location.hash = '#gespraeche'; } };
    f.onsubmit = async e => {
      e.preventDefault();
      const err = f.querySelector('.err'), titel = f.titel.value.trim(), art = f.art.value.trim();
      const vertraulich = f.vertraulich.checked || IMMER_VERTRAULICH.includes(art);
      if (!titel) { err.textContent = 'Bitte einen Titel angeben.'; return; }
      if (vertraulich && !krypto.isUnlocked()) { err.textContent = 'Vertrauliche Notizen brauchen das Passwort. Bitte zuerst oben festlegen bzw. entsperren.'; return; }
      const teilnehmende = f.teilnehmende.value.trim();
      const n = { ...g, titel, art, datum: f.datum.value || null, dauer: f.dauer.value ? +f.dauer.value : '', vertraulich, teilnehmende,
        kontakte: kontakte.zuordnen(teilnehmende).ids, projekte: [...f.querySelectorAll('[name=pj]:checked')].map(x => x.value),
        inhalte: f.inhalte.value, beschluesse: f.beschluesse.value, pendenzen: f.pendenzen.value };
      try { await speichern(n); } catch (x) { err.textContent = x.message; return; }
      close(); location.hash = '#gespraeche/' + n.id;
    };
  }, { wide: true });
}

// Unbekannte Teilnehmende als Kontakte anlegen (Schnellerfassung)
function kontakteAnlegen(g, ctx) {
  const unb = kontakte.zuordnen(g.teilnehmende).unbekannt;
  const gr = Object.entries(kontakte.GRUPPEN).filter(([k]) => k !== 'eltern' || krypto.isUnlocked());
  dialog(`<h2>Als Kontakte anlegen</h2>
    <div class="form">${unb.map((n, i) => `<label class="chk full" style="gap:10px"><input type="checkbox" name="on${i}" checked> <input type="text" name="n${i}" value="${esc(n)}" style="flex:1"> <select name="g${i}" style="width:auto">${gr.map(([k, l]) => `<option value="${k}"${k === (g.art === 'Elterngespräch' ? 'eltern' : 'kollegium') ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`).join('')}
    <p class="small muted full" style="margin:0">Mail, Telefon und Funktion kannst du später in «Kontakte» ergänzen.</p></div>
    <div class="actions"><button type="button" class="btn" data-x>Abbrechen</button><button class="btn pri">Anlegen</button></div>`,
  (f, close) => {
    f.onsubmit = async e => {
      e.preventDefault();
      for (let i = 0; i < unb.length; i++) if (f['on' + i].checked && f['n' + i].value.trim()) await kontakte.speichern({ name: f['n' + i].value.trim(), rolle: f['g' + i].value, quelle: 'app' });
      await speichern({ ...g, kontakte: kontakte.zuordnen(g.teilnehmende).ids });
      close(); ctx.rerender();
    };
  });
}

// ---------- Export ----------
function bloecke(g) {
  const ps = (g.projekte || []).map(id => store.one('projekte', id)?.titel).filter(Boolean);
  const pend = zeilen(g.pendenzen).map(l => { const t = g.aufgaben?.[l] && store.one('tasks', g.aufgaben[l]); return t ? `${l} (Aufgabe${t.datum || t.frist ? ', ' + kurz(t.datum || t.frist) + (t.datum || t.frist).slice(0, 4) : ''}${t.status === 'erledigt' ? ', erledigt' : ''})` : l; });
  const sec = (h, s) => { const z = zeilen(s); return [{ h: 2, text: h }, ...(z.length ? (z.length > 1 ? z.map(li => ({ li })) : [{ p: z[0] }]) : [{ p: '–', muted: true }])]; };
  return [
    { h: 1, text: g.titel },
    { p: [g.art, g.datum && lang(g.datum), g.dauer && g.dauer + ' Min.'].filter(Boolean).join(' · '), muted: true },
    { kv: [['Teilnehmende', g.teilnehmende || '–'], ...(ps.length ? [['Projekte', ps.join(', ')]] : []), ...(g.vertraulich ? [['Vertraulich', 'ja']] : [])] },
    ...sec('Inhalte', g.inhalte), ...sec('Beschlüsse', g.beschluesse),
    { h: 2, text: 'Pendenzen' }, ...(pend.length ? pend.map(li => ({ li })) : [{ p: '–', muted: true }])
  ];
}
const dateiname = g => docx.fileName(`Gespraech ${g.datum || ''} ${g.titel}`);

function word(g) {
  try { docx.download(bloecke(g), dateiname(g) + '.docx', { footer: `Leitung Musikschule Jazz · Gesprächsnotiz · erstellt ${new Date().toLocaleDateString('de-CH')}` }); }
  catch (e) { alert(e.message); }
}

// PDF: Druckansicht nur mit der Notiz; im Druckdialog «Als PDF sichern» wählen
function pdf(g) {
  const host = document.getElementById('print');
  host.innerHTML = bloecke(g).map(b => b.h === 1 ? `<h1>${esc(b.text)}</h1>` : b.h ? `<h2>${esc(b.text)}</h2>` : b.li !== undefined ? `<li>${esc(b.li)}</li>` : b.kv ? `<table>${b.kv.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</table>` : `<p class="${b.muted ? 'm' : ''}">${esc(b.p)}</p>`).join('')
    .replace(/(<li>.*?<\/li>)+/gs, m => `<ul>${m}</ul>`) + `<footer>Leitung Musikschule Jazz · Gesprächsnotiz · erstellt ${new Date().toLocaleDateString('de-CH')}</footer>`;
  const t = document.title; document.title = dateiname(g);
  document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); host.innerHTML = ''; document.title = t; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 50);
}
