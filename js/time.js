// Zeiterfassung: Timer, Soll nach Jahresarbeitszeit, Auswertungen
import * as store from './store.js';
import { ds, pd, addD, uid, feiertage } from './util.js';

export const CATS = [
  { k: 'adm', n: 'Administration & Organisation', s: 'Administration', c: '#8A8C8F' },
  { k: 'kol', n: 'Kollegium & Personal', s: 'Kollegium', c: '#A0743C' },
  { k: 'pc', n: 'PreCollege', s: 'PreCollege', c: '#4A6378' },
  { k: 'ens', n: 'Ensembles, Konzerte, Sichtbarkeit', s: 'Ensembles', c: '#5E7563' }
];
export const CAT = Object.fromEntries(CATS.map(c => [c.k, c]));

const cfg = () => store.get().settings;
const isFerien = s => (cfg().ferien || []).some(r => s >= r.von && s <= r.bis);

export function sollDay(d) {
  const s = ds(d), w = d.getDay(), c = cfg();
  if (w === 0 || w === 6 || s < c.start || feiertage(d.getFullYear()).has(s) || isFerien(s)) return 0;
  return (Number(c.week) || 0) / 5 * 60;
}
export function soll(from, to) { let t = 0; for (let d = new Date(from); d <= to; d = addD(d, 1)) t += sollDay(d); return t; }

export const liveMin = () => { const t = store.get().timer; return t.cat ? Math.max(0, (Date.now() - t.start) / 60000) : 0; };

export function ist(fromS, toS, cat) {
  let t = store.list('zeit').reduce((a, e) => a + (e.date >= fromS && e.date <= toS && (!cat || e.cat === cat) ? (e.min || 0) : 0), 0);
  const tm = store.get().timer, td = ds(new Date());
  if (tm.cat && td >= fromS && td <= toS && (!cat || tm.cat === cat)) t += liveMin();
  return t;
}

export function saldo() {
  const c = cfg(), now = new Date(), td = ds(now);
  if (td < c.start) return null;
  return ist(c.start, td) - soll(pd(c.start), now);
}

function saveRun(t, end) {
  const min = Math.round((end - t.start) / 60000);
  if (min < 1) return;
  store.put('zeit', { id: 'a' + t.start, date: ds(new Date(t.start)), cat: t.cat, start: t.start, end, min, src: 'app', note: '', projekt: t.projekt || null });
}

// Ein Klick: starten, wechseln oder (gleicher Bereich) stoppen
// Mit `projekt` wird die Zeit zusätzlich einem Projekt zugeordnet.
// Ohne `projekt` stoppt ein Klick auf den laufenden Bereich den Timer (auch wenn er an einem Projekt läuft).
export function tap(cat, projekt) {
  const t = store.get().timer, now = Date.now();
  const same = t.cat === cat && (projekt === undefined || (t.projekt || null) === (projekt || null));
  if (t.cat) saveRun(t, now);
  if (!cat || same) store.setTimer({ cat: null, start: null, projekt: null });
  else store.setTimer({ cat, start: now, projekt: projekt || null });
}

export function entry(p) { return { id: 'm' + uid(), src: 'manuell', note: '', ...p }; }
