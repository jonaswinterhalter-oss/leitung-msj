// Kontakte: Gruppen, Speichern (Eltern/SuS verschlüsselt), Doppelte, Import aus Listen und vCard, Export
// Datensatz: id, name, rolle (Gruppe), funktion, org, mail, tel, mobil, notiz, quelle (app | liste | claude), neu (von Claude, noch nicht angesehen)
// Eltern/SuS: nur { id, rolle: 'eltern', geheim, erstellt } im Klartext – alles andere verschlüsselt.
import * as store from './store.js';
import * as krypto from './crypto.js';
import { uid } from './util.js';

export const GRUPPEN = { kollegium: 'Kollegium', mab: 'MAB', hochschule: 'Hochschule', extern: 'Extern', eltern: 'Eltern/SuS' };
export const FELDER = ['name', 'funktion', 'org', 'mail', 'tel', 'mobil', 'notiz'];
const GEHEIM = ['name', 'funktion', 'org', 'mail', 'tel', 'mobil', 'notiz', 'quelle'];

// Anzeigbare Sicht auf einen Kontakt (null, wenn gesperrt)
export function sicht(r) {
  if (!r) return null;
  if (!r.geheim) return r;
  const d = krypto.plain(r);
  return d && !d._fehler ? { ...r, ...d } : null;
}
export const alle = () => store.list('kontakte');
export const sichtbar = () => alle().map(sicht).filter(Boolean);
export const gesperrt = () => alle().filter(r => r.geheim && !sicht(r)).length;

export async function speichern(k) {
  const base = { id: k.id || 'k' + uid(), rolle: k.rolle || 'extern', erstellt: k.erstellt || new Date().toISOString() };
  if (base.rolle === 'eltern') {
    const d = {}; GEHEIM.forEach(f => { if (k[f]) d[f] = k[f]; });
    return store.put('kontakte', { ...base, geheim: await krypto.encrypt(d, base.id) });
  }
  const r = { ...base }; GEHEIM.forEach(f => r[f] = k[f] || ''); if (k.neu) r.neu = true;
  return store.put('kontakte', r);
}

// Normalform eines Namens: klein, ohne Akzente, Wörter sortiert («von Grünigen Kaspar» = «Kaspar von Grünigen»)
export const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9@. ]+/g, ' ').split(/\s+/).filter(Boolean).sort().join(' ');
const mailOf = s => String(s || '').trim().toLowerCase();

export function findMatch(list, c) {
  const m = mailOf(c.mail), n = norm(c.name);
  return list.find(k => (m && mailOf(k.mail) === m) || (n && norm(k.name) === n)) || null;
}

// Leere Felder aus `src` ergänzen; Notizen anhängen. Gibt die geänderten Felder zurück.
export function ergaenzen(target, src) {
  const out = { ...target }, changed = [];
  for (const f of ['name', 'funktion', 'org', 'mail', 'tel', 'mobil']) if (!out[f] && src[f]) { out[f] = src[f]; changed.push(f); }
  if (src.notiz && !(out.notiz || '').includes(src.notiz)) { out.notiz = (out.notiz ? out.notiz + '\n' : '') + src.notiz; changed.push('notiz'); }
  return { out, changed };
}

// Mögliche Doppelte unter den sichtbaren Kontakten
export function doppelte() {
  const l = sichtbar(), pairs = [], seen = new Set();
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const a = l[i], b = l[j];
    if (a.rolle === 'eltern' !== (b.rolle === 'eltern')) continue;
    const sameMail = mailOf(a.mail) && mailOf(a.mail) === mailOf(b.mail);
    const na = norm(a.name), nb = norm(b.name);
    const sameName = na && na === nb;
    const partName = !sameName && na && nb && (na.split(' ').length > 1 || nb.split(' ').length > 1) && (na.split(' ').every(w => nb.split(' ').includes(w)) || nb.split(' ').every(w => na.split(' ').includes(w)));
    if ((sameMail || sameName || partName) && !seen.has(a.id + b.id)) { seen.add(a.id + b.id); pairs.push({ a, b, grund: sameMail ? 'gleiche Mail' : sameName ? 'gleicher Name' : 'ähnlicher Name' }); }
  }
  return pairs;
}

// `drop` in `keep` zusammenführen, Verknüpfungen umhängen, `drop` löschen
export async function zusammenfuehren(keepId, dropId) {
  const keep = sicht(store.one('kontakte', keepId)), drop = sicht(store.one('kontakte', dropId));
  if (!keep || !drop) return;
  const { out } = ergaenzen(keep, drop);
  delete out.neu;
  // Bei ähnlichen Namen den vollständigeren behalten («Simone» + «Simone Muster» → «Simone Muster»)
  const nk = norm(keep.name).split(' '), nd = norm(drop.name).split(' ');
  if (nd.length > nk.length && nk.every(w => nd.includes(w))) out.name = drop.name;
  await speichern(out);
  for (const c of ['gespraeche', 'projekte']) store.list(c).forEach(r => {
    if ((r.kontakte || []).includes(dropId)) store.put(c, { ...r, kontakte: [...new Set(r.kontakte.map(x => x === dropId ? keepId : x))] });
  });
  store.del('kontakte', dropId);
}

// ---------- Import ----------
// Zielfelder mit Erkennungsmustern für Spaltenköpfe (Outlook de/en, Google, eigene Listen)
export const ZIEL = [
  ['name', 'Name (ganz)', /^(name|full ?name|anzeigename|display ?name|kontakt|person)$/],
  ['vorname', 'Vorname', /^(vorname|first ?name|given ?name)$/],
  ['nachname', 'Nachname', /^(nachname|name ?\(nach\)|last ?name|family ?name|surname)$/],
  ['funktion', 'Funktion', /(funktion|position|job ?title|titel|title|rolle|role|instrument|fach)/],
  ['org', 'Organisation', /(organisation|firma|company|institution|abteilung|department)/],
  ['mail', 'Mail', /(e-?mail|mail)(?!.*(2|3|typ|type))/],
  ['tel', 'Telefon', /(telefon geschäftlich|business phone|telefon|phone|tel\b|tel\.)(?!.*(mobil|mobile|handy))/],
  ['mobil', 'Mobile', /(mobil|mobile|handy|natel)/],
  ['notiz', 'Notiz', /(notiz|notizen|notes?|bemerkung|kommentar)/],
  ['gruppe', 'Gruppe', /^(gruppe|group|kategorie|category|kategorien|categories)$/]
];

export function rateSpalten(headers) {
  const map = {}, used = new Set();
  for (const [f, , re] of ZIEL) {
    const i = headers.findIndex((h, j) => !used.has(j) && re.test(String(h || '').trim().toLowerCase()));
    if (i >= 0) { map[f] = i; used.add(i); }
  }
  return map;
}

const gruppeAus = s => {
  const v = norm(s);
  if (!v) return null;
  if (/kolleg|lehr|lp\b/.test(v)) return 'kollegium';
  if (/hochschule|hsm|fhnw/.test(v)) return 'hochschule';
  if (/\bmab\b|akademie|sekretariat|leitung/.test(v)) return 'mab';
  if (/eltern|schuler|sus\b/.test(v)) return 'eltern';
  if (/extern/.test(v)) return 'extern';
  return null;
};

export function zeilenZuKontakten(rows, map, rolle) {
  const g = (r, f) => map[f] === undefined || map[f] === '' ? '' : String(r[map[f]] ?? '').trim();
  return rows.map(r => {
    const name = g(r, 'name') || [g(r, 'vorname'), g(r, 'nachname')].filter(Boolean).join(' ');
    return { name, funktion: g(r, 'funktion'), org: g(r, 'org'), mail: g(r, 'mail'), tel: g(r, 'tel'), mobil: g(r, 'mobil'), notiz: g(r, 'notiz'), rolle: gruppeAus(g(r, 'gruppe')) || rolle };
  }).filter(k => k.name || k.mail).map(k => ({ ...k, name: k.name || k.mail }));
}

export function vcardLesen(text) {
  const lines = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const out = []; let c = null;
  const val = l => l.slice(l.indexOf(':') + 1).replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();
  for (const l of lines) {
    const key = l.split(':')[0].split(';')[0].toUpperCase().replace(/^ITEM\d+\./, '');
    if (key === 'BEGIN') c = { name: '', funktion: '', org: '', mail: '', tel: '', mobil: '', notiz: '' };
    else if (key === 'END' && c) { if (c.name || c.mail) out.push({ ...c, name: c.name || c.mail }); c = null; }
    else if (!c) continue;
    else if (key === 'FN') c.name = val(l);
    else if (key === 'N' && !c.name) { const [n, v] = val(l).split(';'); c.name = [v, n].filter(Boolean).join(' '); }
    else if (key === 'EMAIL' && !c.mail) c.mail = val(l);
    else if (key === 'TEL') { const t = val(l); if (/cell|mobile|iphone/i.test(l.split(':')[0])) c.mobil = c.mobil || t; else c.tel = c.tel || t; }
    else if (key === 'ORG') c.org = val(l).replace(/;+$/, '').replace(/;/g, ', ');
    else if (key === 'TITLE' || key === 'ROLE') c.funktion = c.funktion || val(l);
    else if (key === 'NOTE') c.notiz = val(l);
  }
  return out;
}

// Kandidaten einordnen: neu, intern (doppelt in der Liste selbst), ergänzt einen bestehenden Kontakt, oder schon vorhanden
export function vorschau(kand) {
  const vorhanden = sichtbar(), res = [];
  const batch = [];
  for (const k of kand) {
    const m = findMatch(vorhanden, k);
    if (!m) { res.push({ k, art: findMatch(batch, k) ? 'intern' : 'neu' }); batch.push(k); continue; }
    const { changed } = ergaenzen(m, k);
    res.push({ k, m, art: changed.length ? 'ergaenzt' : 'gleich', changed });
  }
  return res;
}

export async function uebernehmen(res, quelle = 'liste') {
  let neu = 0, erg = 0;
  const created = [];
  for (const r of res) {
    if (r.art === 'neu' || r.art === 'intern') {
      const twin = findMatch(created, r.k);
      if (twin) { const { out } = ergaenzen(twin, r.k); Object.assign(twin, out); await speichern(twin); continue; }
      const s = await speichern({ ...r.k, quelle }); created.push({ ...r.k, id: s.id, quelle }); neu++;
    } else if (r.art === 'ergaenzt') {
      const cur = sicht(store.one('kontakte', r.m.id)); if (!cur) continue;
      await speichern(ergaenzen(cur, r.k).out); erg++;
    }
  }
  return { neu, erg };
}

// ---------- Export ----------
export function exportXlsx(liste, name) {
  const rows = [['Name', 'Gruppe', 'Funktion', 'Organisation', 'Mail', 'Telefon', 'Mobile', 'Notiz'],
    ...liste.map(k => [k.name, GRUPPEN[k.rolle] || '', k.funktion, k.org, k.mail, k.tel, k.mobil, k.notiz])];
  const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 26 }, { wch: 12 }, { wch: 28 }, { wch: 22 }, { wch: 30 }, { wch: 16 }, { wch: 16 }, { wch: 40 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Kontakte');
  XLSX.writeFile(wb, name);
}

const ve = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
export function vcard(liste) {
  return liste.map(k => {
    const parts = String(k.name || '').trim().split(/\s+/), last = parts.length > 1 ? parts.pop() : '', first = parts.join(' ');
    return ['BEGIN:VCARD', 'VERSION:3.0', `FN:${ve(k.name)}`, `N:${ve(last)};${ve(first)};;;`,
      k.org && `ORG:${ve(k.org)}`, k.funktion && `TITLE:${ve(k.funktion)}`, k.mail && `EMAIL;TYPE=INTERNET:${k.mail}`,
      k.tel && `TEL;TYPE=WORK:${k.tel}`, k.mobil && `TEL;TYPE=CELL:${k.mobil}`, k.notiz && `NOTE:${ve(k.notiz)}`,
      `CATEGORIES:${ve(GRUPPEN[k.rolle] || '')}`, 'END:VCARD'].filter(Boolean).join('\r\n');
  }).join('\r\n') + '\r\n';
}

// Namen aus einem Freitext (z.B. Teilnehmende) den Kontakten zuordnen
export function zuordnen(text) {
  const teile = String(text || '').split(/[,;\n]+|\s+und\s+/).map(s => s.replace(/\(.*?\)/g, '').trim()).filter(Boolean);
  const l = sichtbar(), ids = [], unbekannt = [];
  for (const t of teile) {
    const n = norm(t);
    if (!n || /^(sek|lms|lk|ich|jonas winterhalter|jonas)$/i.test(t)) continue;
    const m = l.find(k => norm(k.name) === n) || l.find(k => k.name && n.split(' ').length === 1 && norm(k.name).split(' ').includes(n) && l.filter(x => norm(x.name).split(' ').includes(n)).length === 1);
    if (m) ids.push(m.id); else unbekannt.push(t);
  }
  return { ids: [...new Set(ids)], unbekannt };
}
