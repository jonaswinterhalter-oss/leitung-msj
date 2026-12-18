// Kontakte: Liste, Detail, Schnellerfassung, Import aus Listen/vCard, Doppelte, Export
import * as store from '../store.js';
import * as krypto from '../crypto.js';
import * as K from '../kontakte.js';
import { esc, today } from '../util.js';
import { dialog, armed, download } from './common.js';
import { kontakteVon } from './gespraeche.js';

let gruppe = '', q = '';
const NODUP = 'lmsj-keine-doppelten';
const ignored = () => { try { return new Set(JSON.parse(localStorage.getItem(NODUP)) || []); } catch { return new Set(); } };
const offeneDoppelte = () => { const ig = ignored(); return K.doppelte().filter(d => !ig.has([d.a.id, d.b.id].sort().join('|'))); };

export function render(main, ctx) {
  const id = decodeURIComponent(location.hash.split('/')[1] || '');
  const vis = K.sichtbar(), locked = K.gesperrt();
  const ql = K.norm(q);
  const list = vis.filter(k => (!gruppe || k.rolle === gruppe) && (!ql || K.norm([k.name, k.funktion, k.org, k.mail].join(' ')).includes(ql) || ql.split(' ').every(w => K.norm([k.name, k.funktion, k.org, k.mail].join(' ')).includes(w))))
    .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'de'));
  const cur = id ? K.sicht(store.one('kontakte', id)) : null;
  const dups = offeneDoppelte();
  const mobile = innerWidth <= 760;
  const count = g => vis.filter(k => !g || k.rolle === g).length + (g === 'eltern' || !g ? locked : 0);

  const table = `<section class="card klist"><input type="search" placeholder="Name, Funktion, Mail suchen" value="${esc(q)}" data-q style="margin-bottom:10px">
    <div class="scroll"><table class="list"><thead><tr><th>Name</th><th>Gruppe</th><th class="hide-m">Funktion</th><th class="hide-m">Mail</th><th class="hide-m">Telefon</th></tr></thead><tbody>
    ${list.map(k => `<tr class="krow${k.id === id ? ' on' : ''}" data-k="${esc(k.id)}"><td><a href="#kontakte/${esc(k.id)}">${esc(k.name)}</a>${k.neu ? ' <span class="chip frist">neu · Claude</span>' : ''}${k.geheim ? ' <span title="verschlüsselt">🔒</span>' : ''}</td>
      <td>${esc(K.GRUPPEN[k.rolle] || '')}</td><td class="hide-m">${esc(k.funktion)}</td><td class="hide-m">${k.mail ? `<a href="mailto:${esc(k.mail)}">${esc(k.mail)}</a>` : ''}</td><td class="hide-m">${esc(k.tel || k.mobil)}</td></tr>`).join('')
      || `<tr><td colspan="5" class="muted">${vis.length ? 'Keine Treffer.' : 'Noch keine Kontakte. Mit «+ Kontakt» erfassen, eine Liste importieren oder Claude Vorschläge aus Mails machen lassen.'}</td></tr>`}
    </tbody></table></div></section>`;

  main.innerHTML = `
  <header class="head mhead"><div><div class="sub">${vis.length + locked} Kontakt${vis.length + locked === 1 ? '' : 'e'}</div><h1>Kontakte</h1></div>
    <div class="right">${dups.length ? `<button class="btn" data-dups>Doppelte prüfen · ${dups.length}</button>` : ''}
      <label class="btn">Import<input type="file" accept=".xlsx,.xls,.csv,.vcf,text/vcard,text/csv" data-import hidden></label>
      <button class="btn" data-exp="xlsx">Excel</button><button class="btn" data-exp="vcf">vCard</button>
      <button class="btn pri" data-neu>+ Kontakt</button></div></header>
  <div class="filters"><button class="pill ${gruppe ? '' : 'on'}" data-g="">Alle · ${count('')}</button>${Object.entries(K.GRUPPEN).map(([k, n]) => `<button class="pill ${gruppe === k ? 'on' : ''}" data-g="${k}">${esc(n)}${k === 'eltern' ? ' 🔒' : ''} · ${count(k)}</button>`).join('')}</div>
  ${locked || (gruppe === 'eltern' && !krypto.isUnlocked()) ? krypto.lockCard(locked ? `${locked} verschlüsselte${locked === 1 ? 'r' : ''} Kontakt${locked === 1 ? '' : 'e'} (Eltern/SuS) gesperrt.` : '') : ''}
  <div class="split wide">${mobile && cur ? '' : table}${cur ? detail(cur) : id && !mobile ? '<section class="card muted small">Kontakt gesperrt oder gelöscht.</section>' : ''}</div>`;

  if (cur?.neu) setTimeout(() => { const r = K.sicht(store.one('kontakte', cur.id)); if (r?.neu) { const { neu, ...rest } = r; K.speichern(rest); } }, 1500);

  main.onclick = e => {
    const row = e.target.closest('tr[data-k]');
    if (row && !e.target.closest('a')) { location.hash = '#kontakte/' + row.dataset.k; return; }
    const el = e.target.closest('[data-g],[data-neu],[data-bearb],[data-dups],[data-exp],[data-kdel]'); if (!el) return;
    if (el.dataset.g !== undefined) { gruppe = el.dataset.g; ctx.rerender(); }
    else if ('neu' in el.dataset) edit(null, { rolle: gruppe || 'kollegium' });
    else if ('bearb' in el.dataset) edit(cur);
    else if ('dups' in el.dataset) doppelteDialog(ctx);
    else if (el.dataset.exp) exportieren(el.dataset.exp, ctx);
    else if ('kdel' in el.dataset && armed(el)) { store.del('kontakte', cur.id); location.hash = '#kontakte'; }
  };
  main.oninput = e => { if ('q' in e.target.dataset) { q = e.target.value; const pos = e.target.selectionStart; ctx.rerender(); const i = document.querySelector('[data-q]'); if (i) { i.focus(); i.setSelectionRange(pos, pos); } } };
  main.onchange = async e => {
    if (!('import' in e.target.dataset)) return;
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    try { await importStart(file, ctx); } catch (err) { ctx.toast('Import fehlgeschlagen: ' + err.message); }
  };
  main.onsubmit = e => { if (e.target.dataset.krypto) { e.preventDefault(); krypto.handleLockSubmit(e.target, ctx.rerender); } };
}

function detail(k) {
  const gs = store.list('gespraeche').filter(g => kontakteVon(g).includes(k.id)).sort((a, b) => (b.datum || '').localeCompare(a.datum || ''));
  const ps = store.list('projekte').filter(p => (p.kontakte || []).includes(k.id));
  const row = (l, v) => v ? `<dt>${l}</dt><dd>${v}</dd>` : '';
  return `<section class="card kdetail"><a href="#kontakte" class="crumb mobile-only">‹ Alle Kontakte</a>
    <div style="display:flex;gap:14px;align-items:center;margin-bottom:12px"><div class="avatar">${esc((k.name || '?').trim()[0] || '?')}</div>
      <div><h2 style="font-size:18px">${esc(k.name)}</h2><div class="small muted">${esc([k.funktion, K.GRUPPEN[k.rolle]].filter(Boolean).join(' · '))}</div></div></div>
    <dl class="kv">
      ${row('Mail', k.mail && `<a href="mailto:${esc(k.mail)}">${esc(k.mail)}</a>`)}
      ${row('Telefon', k.tel && `<a href="tel:${esc(k.tel.replace(/[^\d+]/g, ''))}">${esc(k.tel)}</a>`)}
      ${row('Mobile', k.mobil && `<a href="tel:${esc(k.mobil.replace(/[^\d+]/g, ''))}">${esc(k.mobil)}</a>`)}
      ${row('Organisation', esc(k.org))}
      ${row('Notizen', k.notiz && `<span class="pre">${esc(k.notiz)}</span>`)}
      ${row('Herkunft', esc({ app: 'Selbst erfasst', liste: 'Aus Liste importiert', claude: 'Von Claude aus Mails' }[k.quelle] || ''))}
    </dl>
    ${gs.length || ps.length ? `<h2 style="font-size:14px;margin:14px 0 6px">Verknüpft</h2>
      ${gs.map(g => `<a class="lrow" href="#gespraeche/${esc(g.id)}"><span>Gespräch · ${esc(g.titel)}</span><span class="small muted">${g.datum ? esc(g.datum.split('-').reverse().join('.')) : ''}</span></a>`).join('')}
      ${ps.map(p => `<a class="lrow" href="#projekte/${esc(p.id)}"><span>Projekt · ${esc(p.titel)}</span></a>`).join('')}` : ''}
    <div class="actions" style="margin-top:14px"><button class="btn danger left" data-kdel>Löschen</button><button class="btn" data-bearb>Bearbeiten</button></div>
  </section>`;
}

// Schnellerfassung: nur der Name ist Pflicht
export function edit(k0, preset = {}) {
  const neu = !k0, k = k0 ? { ...k0 } : { name: '', rolle: 'kollegium', funktion: '', org: '', mail: '', tel: '', mobil: '', notiz: '', quelle: 'app', ...preset };
  const unlocked = krypto.isUnlocked();
  dialog(`<h2>${neu ? 'Neuer Kontakt' : 'Kontakt bearbeiten'}</h2>
    <div class="form">
      <label class="f full">Name<input type="text" name="name" required value="${esc(k.name)}" autocomplete="off"></label>
      <label class="f">Gruppe<select name="rolle">${Object.entries(K.GRUPPEN).map(([v, n]) => `<option value="${v}"${v === k.rolle ? ' selected' : ''}${v === 'eltern' && !unlocked ? ' disabled' : ''}>${esc(n)}${v === 'eltern' ? ' (verschlüsselt)' : ''}</option>`).join('')}</select></label>
      <label class="f">Funktion<input type="text" name="funktion" value="${esc(k.funktion)}" placeholder="z.B. Lehrperson Schlagzeug"></label>
      <label class="f">Mail<input type="email" name="mail" value="${esc(k.mail)}" autocomplete="off"></label>
      <label class="f">Telefon<input type="tel" name="tel" value="${esc(k.tel)}"></label>
      <label class="f">Mobile<input type="tel" name="mobil" value="${esc(k.mobil)}"></label>
      <label class="f">Organisation<input type="text" name="org" value="${esc(k.org)}"></label>
      <label class="f full">Notizen<textarea name="notiz" rows="3">${esc(k.notiz)}</textarea></label>
      <p class="small muted full" style="margin:0">${unlocked ? 'Eltern/SuS werden vollständig verschlüsselt; Claude kann sie nicht lesen.' : 'Die Gruppe Eltern/SuS ist erst nach dem Entsperren wählbar (Passwort für vertrauliche Einträge).'}</p>
    </div><div class="err small"></div>
    <div class="actions"><button type="button" class="btn" data-x>Abbrechen</button><button class="btn pri">Speichern</button></div>`,
  (f, close) => {
    f.onsubmit = async e => {
      e.preventDefault();
      const v = n => f[n].value.trim(), err = f.querySelector('.err');
      if (!v('name')) { err.textContent = 'Bitte einen Namen angeben.'; return; }
      const n = { ...k, name: v('name'), rolle: f.rolle.value, funktion: v('funktion'), org: v('org'), mail: v('mail'), tel: v('tel'), mobil: v('mobil'), notiz: f.notiz.value.trim() };
      delete n.neu;
      if (neu) { const twin = K.findMatch(K.sichtbar(), n); if (twin && !f.dataset.ok) { f.dataset.ok = 1; err.innerHTML = `Es gibt schon <b>${esc(twin.name)}</b>${twin.mail ? ' (' + esc(twin.mail) + ')' : ''}. Nochmals «Speichern» legt trotzdem einen neuen Kontakt an.`; return; } }
      try { const r = await K.speichern(n); close(); location.hash = '#kontakte/' + r.id; } catch (x) { err.textContent = x.message; }
    };
  }, { wide: true });
}

// ---------- Import ----------
async function importStart(file, ctx) {
  const unlocked = krypto.isUnlocked();
  const gr = Object.entries(K.GRUPPEN).filter(([k]) => k !== 'eltern' || unlocked);
  let rows = [], headers = [], map = {}, vcf = null;
  if (/\.vcf$/i.test(file.name) || file.type === 'text/vcard') vcf = K.vcardLesen(await file.text());
  else {
    if (!window.XLSX) throw new Error('Excel-Leser wird noch geladen');
    const buf = await file.arrayBuffer();
    let wb;
    if (/\.(csv|txt)$/i.test(file.name)) {
      // CSV: UTF-8, sonst Windows-1252 (Outlook-Export); Trennzeichen ; oder ,
      let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { text = new TextDecoder('windows-1252').decode(buf); }
      text = text.replace(/^\uFEFF/, '');
      const first = text.split(/\r?\n/)[0], fs = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? '\t' : ',';
      wb = XLSX.read(text, { type: 'string', FS: fs, raw: true });
    } else wb = XLSX.read(buf, { type: 'array' });
    const all = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false }).filter(r => r.some(c => String(c).trim()));
    headers = (all[0] || []).map(String); rows = all.slice(1); map = K.rateSpalten(headers);
  }
  const kand = rolle => vcf ? vcf.map(c => ({ ...c, rolle })) : K.zeilenZuKontakten(rows, map, rolle);
  const colSel = f => `<select data-map="${f}"><option value="">–</option>${headers.map((h, i) => `<option value="${i}"${map[f] === i ? ' selected' : ''}>${esc(h || 'Spalte ' + (i + 1))}</option>`).join('')}</select>`;

  dialog(`<h2>Kontakte importieren</h2>
    <div class="small muted">${esc(file.name)} · ${vcf ? vcf.length + ' vCards' : rows.length + ' Zeilen'}</div>
    ${vcf ? '' : `<div class="mapgrid">${K.ZIEL.map(([f, n]) => `<label class="f">${esc(n)}${colSel(f)}</label>`).join('')}</div>`}
    <label class="f" style="max-width:260px">Gruppe für alle ${vcf ? '' : '(wenn keine Spalte «Gruppe»)'}<select name="rolle">${gr.map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select></label>
    <div id="pv"></div>
    <p class="small muted" style="margin:0">Bestehende Kontakte (gleiche Mail oder gleicher Name) werden nur ergänzt, nichts wird überschrieben. Nur Mitarbeitende und externe Kontakte gehören in Listen, die Claude sehen darf.</p>
    <div class="actions"><button type="button" class="btn" data-x>Abbrechen</button><button class="btn pri">Übernehmen</button></div>`,
  (f, close) => {
    let res = [];
    const upd = () => {
      f.querySelectorAll('[data-map]').forEach(s => { map[s.dataset.map] = s.value === '' ? undefined : +s.value; });
      res = K.vorschau(kand(f.rolle.value));
      const n = a => res.filter(r => r.art === a).length;
      f.querySelector('#pv').innerHTML = `<div class="small" style="margin:4px 0 6px"><b>${n('neu')}</b> neu · <b>${n('ergaenzt')}</b> ergänzen bestehende · ${n('gleich')} schon vorhanden${n('intern') ? ` · ${n('intern')} doppelt in der Liste (werden zusammengeführt)` : ''}</div>
        <div class="scroll"><table class="list"><thead><tr><th>Name</th><th>Funktion</th><th>Mail</th><th>Telefon</th><th></th></tr></thead><tbody>${res.slice(0, 6).map(r =>
          `<tr><td>${esc(r.k.name)}</td><td>${esc(r.k.funktion)}</td><td>${esc(r.k.mail)}</td><td>${esc(r.k.tel || r.k.mobil)}</td><td class="small muted">${(r.art === 'ergaenzt' ? 'ergänzt ' + esc(r.m.name) : { neu: 'neu', intern: 'doppelt', gleich: 'vorhanden' }[r.art])}</td></tr>`).join('')}</tbody></table></div>
        ${res.length > 6 ? `<div class="small muted">… und ${res.length - 6} weitere</div>` : ''}`;
    };
    f.onchange = upd; upd();
    f.onsubmit = async e => {
      e.preventDefault();
      try { const r = await K.uebernehmen(res, 'liste'); close(); ctx.toast(`${r.neu} neu, ${r.erg} ergänzt`); ctx.rerender(); }
      catch (x) { ctx.toast(x.message); }
    };
  }, { wide: true });
}

// ---------- Doppelte ----------
function doppelteDialog(ctx) {
  const card = k => `<div class="dupc"><b>${esc(k.name)}</b><div class="small muted">${esc([K.GRUPPEN[k.rolle], k.funktion, k.mail, k.tel].filter(Boolean).join(' · ')) || '–'}</div></div>`;
  const draw = () => offeneDoppelte().map((d, i) => `<div class="dup"><div class="small muted">${esc(d.grund)}</div><div class="dupgrid">${card(d.a)}${card(d.b)}</div>
    <div class="actions"><button type="button" class="btn" data-nodup="${i}">Keine Doppelten</button><button type="button" class="btn" data-keep="${i}|b">Rechts behalten</button><button type="button" class="btn pri" data-keep="${i}|a">Links behalten</button></div></div>`).join('') || '<p class="muted">Keine möglichen Doppelten mehr.</p>';
  dialog(`<h2>Doppelte prüfen</h2><p class="small muted" style="margin:0">Beim Zusammenführen werden leere Felder ergänzt, Notizen angehängt und Verknüpfungen zu Gesprächen und Projekten übernommen.</p>
    <div id="dl">${draw()}</div><div class="actions"><button type="button" class="btn" data-x>Fertig</button></div>`,
  (f, close) => {
    f.onclick = async e => {
      const ds = offeneDoppelte();
      const nd = e.target.closest('[data-nodup]');
      if (nd) { const d = ds[+nd.dataset.nodup], s = ignored(); s.add([d.a.id, d.b.id].sort().join('|')); localStorage.setItem(NODUP, JSON.stringify([...s])); }
      const kp = e.target.closest('[data-keep]');
      if (kp) { const [i, w] = kp.dataset.keep.split('|'), d = ds[+i]; await (w === 'a' ? K.zusammenfuehren(d.a.id, d.b.id) : K.zusammenfuehren(d.b.id, d.a.id)); }
      if (nd || kp) f.querySelector('#dl').innerHTML = draw();
    };
  }, { wide: true });
}

function exportieren(art, ctx) {
  const l = K.sichtbar().filter(k => k.rolle !== 'eltern').sort((a, b) => (a.name || '').localeCompare(b.name || '', 'de'));
  if (!l.length) { ctx.toast('Keine Kontakte zum Exportieren'); return; }
  const name = `Kontakte Leitung MSJ ${today()}`;
  if (art === 'vcf') download(K.vcard(l), name + '.vcf', 'text/vcard');
  else if (!window.XLSX) ctx.toast('Excel-Export wird noch geladen …');
  else K.exportXlsx(l, name + '.xlsx');
  ctx.toast(`${l.length} Kontakte exportiert${K.alle().some(k => k.rolle === 'eltern') ? ' (ohne Eltern/SuS)' : ''}`);
}
