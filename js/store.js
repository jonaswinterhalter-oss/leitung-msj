// Lokaler Datenspeicher (local-first) mit Zusammenführen pro Datensatz.
// Jeder Datensatz trägt `geaendert` (ISO-Zeit). Beim Zusammenführen gewinnt der neuere.
// Gelöschte Datensätze bleiben als { id, geloescht: true, geaendert } erhalten, damit
// die Löschung auf anderen Geräten ankommt.
import { nowIso } from './util.js';

const KEY = 'leitung-msj-daten-v1';
export const COLLS = ['tasks', 'termine', 'zeit', 'projekte', 'gespraeche', 'kontakte'];
const SINGLE = ['timer', 'settings'];

export function blank() {
  const s = { schema: 1 };
  COLLS.forEach(c => s[c] = {});
  s.timer = { cat: null, start: null, geaendert: '1970-01-01T00:00:00.000Z' };
  s.settings = { week: 25.2, start: '2027-01-01', ferien: [], geaendert: '1970-01-01T00:00:00.000Z' };
  return s;
}

function normalize(s) {
  const b = blank();
  if (!s || typeof s !== 'object') return b;
  COLLS.forEach(c => { if (s[c] && typeof s[c] === 'object') b[c] = s[c]; });
  SINGLE.forEach(k => { if (s[k] && typeof s[k] === 'object') b[k] = { ...b[k], ...s[k] }; });
  return b;
}

let state = (() => { try { return normalize(JSON.parse(localStorage.getItem(KEY))); } catch { return blank(); } })();
const listeners = new Set();

export const get = () => state;
export const onChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = (why) => listeners.forEach(fn => { try { fn(why); } catch (e) { console.error(e); } });

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { console.error('Speichern im Browser fehlgeschlagen', e); }
}

export function list(coll) { return Object.values(state[coll] || {}).filter(r => r && !r.geloescht); }
export function one(coll, id) { const r = state[coll]?.[id]; return r && !r.geloescht ? r : null; }

export function put(coll, rec) {
  const r = { ...rec, geaendert: nowIso() };
  state[coll][r.id] = r; save(); emit('local');
  return r;
}
export function del(coll, id) {
  if (!state[coll][id]) return;
  state[coll][id] = { id, geloescht: true, geaendert: nowIso() }; save(); emit('local');
}
export function setTimer(t) { state.timer = { cat: null, start: null, ...t, geaendert: nowIso() }; save(); emit('local'); }
export function setSettings(p) { state.settings = { ...state.settings, ...p, geaendert: nowIso() }; save(); emit('local'); }

const newer = (a, b) => (!b ? a : !a ? b : (String(a.geaendert || '') >= String(b.geaendert || '') ? a : b));

// Führt zwei Datenstände zusammen. Liefert das Ergebnis und ob es vom jeweiligen Stand abweicht.
export function mergeStates(aRaw, bRaw) {
  const a = normalize(aRaw), b = normalize(bRaw), out = blank();
  COLLS.forEach(c => {
    const ids = new Set([...Object.keys(a[c]), ...Object.keys(b[c])]);
    ids.forEach(id => { out[c][id] = newer(a[c][id], b[c][id]); });
  });
  SINGLE.forEach(k => { out[k] = newer(a[k], b[k]); });
  const sig = s => JSON.stringify(COLLS.map(c => Object.keys(s[c]).sort().map(id => [id, s[c][id]?.geaendert])).concat(SINGLE.map(k => s[k].geaendert)));
  const so = sig(out);
  return { merged: out, diffA: so !== sig(a), diffB: so !== sig(b) };
}

// Übernimmt einen fremden Stand (z.B. OneDrive). Gibt zurück, ob der fremde Stand nachgeführt werden muss.
export function absorb(remote) {
  const { merged, diffA, diffB } = mergeStates(state, remote);
  if (diffA) { state = merged; save(); emit('remote'); }
  return { needPush: diffB, merged: state };
}

// Import aus Datei (Claude-Export oder Sicherung). Datensätze werden nur übernommen,
// wenn sie hier fehlen oder neuer sind.
export function importData(obj) {
  const src = obj && obj.format === 'leitung-msj-import' ? obj : obj;
  const incoming = blank();
  COLLS.forEach(c => { if (src[c]) incoming[c] = Array.isArray(src[c]) ? Object.fromEntries(src[c].map(r => [r.id, r])) : src[c]; });
  if (src.settings) incoming.settings = { ...incoming.settings, ...src.settings, geaendert: src.settings.geaendert || '1970-01-02T00:00:00.000Z' };
  if (src.timer) incoming.timer = src.timer;
  const before = COLLS.reduce((n, c) => n + Object.keys(state[c]).length, 0);
  absorb(incoming);
  const after = COLLS.reduce((n, c) => n + Object.keys(state[c]).length, 0);
  return after - before;
}

export function exportAll() { return JSON.parse(JSON.stringify(state)); }
