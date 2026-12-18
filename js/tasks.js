// Aufgaben: Wiederholungen, Fälligkeit, Erledigt-Status
// Datenfelder (kompatibel mit dem bisherigen Claude-Kalender):
// titel, datum (Start/Termin), frist, dauer (laufende Daueraufgabe), wdh ('' | w | m | b | s | j),
// erledigt (Map Datum → true bei Wiederholungen), status ('offen' | 'erledigt'),
// bereich (ich | sek | kollegium), kategorie, zust, notiz, quelle,
// projekt (Projekt-ID), wartet (auf wen gewartet wird), gespraech (Gespräch, aus dem die Pendenz stammt)
import * as store from './store.js';
import { pd, ds, addD, addM, diffDays, uid } from './util.js';

export const WDH = { '': 'Keine', w: 'Wöchentlich', m: 'Monatlich', b: 'Alle 2 Monate', s: 'Halbjährlich', j: 'Jährlich' };
export const BEREICH = { ich: 'Ich', sek: 'Mit Sekretariat', kollegium: 'Kollegium' };
export const KATEGORIEN = ['Unterrichtsorganisation', 'PreCollege/TaF', 'Prüfungen', 'Ensembles/Bandgefässe', 'Veranstaltungen', 'Kollegium', 'Personal',
  'Finanzen/Administration', 'Kommunikation/Sichtbarkeit', 'Kooperation/Hochschule', 'Gremien', 'Infrastruktur'];

export function kategorien() {
  const s = new Set(KATEGORIEN);
  store.list('tasks').forEach(t => t.kategorie && s.add(t.kategorie));
  return [...s];
}

const step = (d, w, n) => w === 'w' ? addD(d, 7 * n) : w === 'm' ? addM(d, n) : w === 'b' ? addM(d, 2 * n) : w === 's' ? addM(d, 6 * n) : addM(d, 12 * n);

// Alle Vorkommen einer Aufgabe im Zeitraum [from, to] (Datumstexte).
export function occurrences(t, from, to) {
  if (t.dauer) return [];
  const anchor = t.datum || t.frist;
  if (!anchor) return [];
  const off = t.datum && t.frist ? diffDays(t.datum, t.frist) : null;
  const mk = date => ({
    t, date, key: date,
    frist: off !== null ? ds(addD(pd(date), off)) : (!t.datum ? date : null),
    nurFrist: !t.datum,
    done: t.wdh ? !!(t.erledigt && t.erledigt[date]) : t.status === 'erledigt'
  });
  if (!t.wdh) return anchor >= from && anchor <= to ? [mk(anchor)] : [];
  const out = [], a = pd(anchor);
  for (let n = 0; n < 600; n++) {
    const d = ds(step(a, t.wdh, n));
    if (d > to) break;
    if (d >= from) out.push(mk(d));
  }
  return out;
}

export function allOccurrences(from, to, filter) {
  const out = [];
  store.list('tasks').forEach(t => { if (!filter || filter(t)) out.push(...occurrences(t, from, to)); });
  return out.sort((x, y) => x.date.localeCompare(y.date) || (x.t.titel || '').localeCompare(y.t.titel || ''));
}

// Offene Vorkommen vor `before` (überfällig), höchstens `days` Tage zurück.
export function overdue(before, days = 120, filter) {
  const from = ds(addD(pd(before), -days));
  return allOccurrences(from, ds(addD(pd(before), -1)), filter).filter(o => !o.done);
}

export function toggleDone(o) {
  const t = { ...o.t };
  if (t.wdh) { t.erledigt = { ...(t.erledigt || {}) }; if (t.erledigt[o.date]) delete t.erledigt[o.date]; else t.erledigt[o.date] = true; }
  else t.status = t.status === 'erledigt' ? 'offen' : 'erledigt';
  store.put('tasks', t);
}

export function moveTo(id, date) {
  const t = store.one('tasks', id); if (!t) return;
  const n = { ...t };
  if (n.datum) { if (n.frist) n.frist = ds(addD(pd(date), diffDays(n.datum, n.frist))); n.datum = date; }
  else n.frist = date;
  store.put('tasks', n);
}

export function newTask(p = {}) {
  return { id: uid(), titel: '', datum: null, frist: null, dauer: false, wdh: '', erledigt: {}, status: 'offen', bereich: 'ich', kategorie: '', zust: '', notiz: '', quelle: null, projekt: null, wartet: '', gespraech: null, erstellt: new Date().toISOString(), ...p };
}

export const isOpen = t => !t.dauer && (t.wdh ? true : t.status !== 'erledigt');
