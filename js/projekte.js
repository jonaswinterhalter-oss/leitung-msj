// Projekte: Arten, Phasen, Vorlagen, Kennzahlen
// Datensatz: id, titel, art, phase, ziel, beteiligt, start, ende, notiz,
// meilensteine [{ id, label, datum (JJJJ-MM-TT | null), wann (Freitext), erledigt }]
// Aufgaben gehören über tasks.projekt, Zeiteinträge über zeit.projekt, Gespräche über gespraeche.projekte dazu.
import * as store from './store.js';
import { uid, ds, pd, addD, today, kurz } from './util.js';
import { newTask } from './tasks.js';

export const ARTEN = {
  kon: { n: 'Konzert/Anlass', fg: '#4A6378', bg: '#E4EAEF', stich: 'Datum des Anlasses' },
  kur: { n: 'Kurs/Prüfung', fg: '#4F6654', bg: '#E5EDE6', stich: 'Kursbeginn / Prüfungstag' },
  ste: { n: 'Stellenbesetzung', fg: '#86602F', bg: '#F3EBDF', stich: 'Stellenantritt' },
  wei: { n: 'Weiterbildung', fg: '#6E5A6B', bg: '#EFE8EE', stich: 'Datum der Weiterbildung' },
  pae: { n: 'Päd. Entwicklung', fg: '#55575A', bg: '#ECEBE8', stich: 'Ziel-Datum (optional)' },
  inf: { n: 'Infrastruktur', fg: '#6A5F52', bg: '#EEEAE4', stich: 'Ziel-Datum (optional)' }
};
export const PHASEN = { idee: 'Idee', planung: 'Planung', umsetzung: 'Umsetzung', abschluss: 'Abschluss' };

// Vorlagen: Meilensteine und Aufgaben mit Abstand in Tagen zum Stichdatum (null = ohne Datum)
export const VORLAGEN = {
  kon: {
    ms: [['Datum und Ort fix', -120], ['Raum und Technik reserviert', -90], ['Programm und Besetzung', -60], ['Kommunikation läuft', -30], ['Anlass', 0], ['Auswertung', 14]],
    tasks: [['Raum und Technik reservieren', -90, 'sek'], ['Programm und Besetzung festlegen', -60, 'kollegium'], ['Probenplan an Beteiligte', -45, 'kollegium'],
      ['Text und Bild für Website/Newsletter', -35, 'sek'], ['Plakat/Flyer', -30, 'sek'], ['Ablauf und Technik klären', -14, 'ich'], ['Ablaufplan an Beteiligte', -7, 'kollegium'],
      ['Abrechnung und Spesen', 10, 'sek'], ['Auswertung mit Beteiligten', 14, 'kollegium']]
  },
  kur: {
    ms: [['Konzept steht', -90], ['Ausschreibung', -60], ['Anmeldeschluss', -21], ['Einteilung kommuniziert', -10], ['Beginn', 0], ['Auswertung', 60]],
    tasks: [['Konzept und Lehrpersonen klären', -90, 'kollegium'], ['Ausschreibungstext', -65, 'ich'], ['Anmeldung mit Sekretariat einrichten', -60, 'sek'],
      ['Räume planen', -30, 'sek'], ['Einteilung festlegen und kommunizieren', -10, 'ich'], ['Rückmeldungen einholen', 60, 'kollegium']]
  },
  ste: {
    ms: [['Stellenprofil und Pensum', -240], ['Ausschreibung', -220], ['Anzeigenschluss', -200], ['Dossiers sichten', -180], ['Gespräche, Probelektion', -130], ['Entscheid, Vertrag', -90], ['Stellenantritt', 0]],
    tasks: [['Stellenprofil mit LMS abstimmen', -245, 'ich'], ['Pensum klären', -240, 'ich'], ['Inserat an Sekretariat', -225, 'sek'], ['Kommission festlegen', -200, 'ich'],
      ['Termine Gespräche und Probelektion, Raum reservieren', -150, 'sek'], ['Einführung und Mentoring planen', -14, 'kollegium']],
    hinweis: 'Bewerbungsunterlagen nur in der MAB-Ablage, nicht hier.'
  },
  wei: {
    ms: [['Thema mit Kollegium', -90], ['Referent:in zugesagt', -75], ['Einladung verschickt', -30], ['Durchführung', 0], ['Rückmeldung', 14]],
    tasks: [['Thema im Kollegium abfragen', -100, 'kollegium'], ['Referent:in anfragen', -80, 'ich'], ['Raum und Budget klären', -60, 'sek'], ['Einladung verschicken', -30, 'ich'], ['Rückmeldung einholen', 14, 'kollegium']]
  },
  pae: {
    ms: [['Bestandsaufnahme', null], ['Austausch im Kollegium', null], ['Konzept', null], ['Pilot', null], ['Auswertung', null]],
    tasks: [['Bestand und Bedarf aufnehmen', null, 'ich'], ['Austausch im Kollegium planen', null, 'kollegium'], ['Konzeptentwurf zur Diskussion', null, 'ich']]
  },
  inf: {
    ms: [['Bestand aufnehmen', null], ['Bedarf mit Kollegium', null], ['Offerten und Budget', null], ['Antrag/Bestellung', null], ['Umsetzung', null]],
    tasks: [['Bestand aufnehmen', null, 'ich'], ['Bedarf im Kollegium abfragen', null, 'kollegium'], ['Offerten einholen', null, 'sek'], ['Budgetweg klären', null, 'ich']]
  }
};

export function newProjekt(p = {}) {
  return { id: 'p' + uid(), titel: '', art: 'pae', phase: 'idee', ziel: '', beteiligt: '', start: null, ende: null, notiz: '', meilensteine: [], erstellt: new Date().toISOString(), ...p };
}

// Projekt mit Meilensteinen und Aufgaben aus der Vorlage anlegen
export function fromVorlage(art, titel, stich) {
  const v = VORLAGEN[art], at = n => (stich && n !== null ? ds(addD(pd(stich), n)) : null);
  const ms = v.ms.map(([label, n]) => ({ id: uid(), label, datum: at(n), wann: '', erledigt: false }));
  const dates = ms.map(m => m.datum).filter(Boolean).sort();
  const p = store.put('projekte', newProjekt({ titel, art, phase: 'planung', start: dates[0] || null, ende: dates[dates.length - 1] || stich || null, meilensteine: ms }));
  v.tasks.forEach(([t, n, bereich]) => store.put('tasks', newTask({ titel: t, frist: at(n), bereich, projekt: p.id, kategorie: '' })));
  return p;
}

export const tasksOf = id => store.list('tasks').filter(t => t.projekt === id);
export const minutesOf = id => store.list('zeit').reduce((a, e) => a + (e.projekt === id ? e.min || 0 : 0), 0);
export const gespraecheOf = id => store.list('gespraeche').filter(g => (g.projekte || []).includes(id));

// Status einer (nicht wiederholten) Projektaufgabe
const taskDate = t => t.datum || t.frist || null;
export function spalte(t, td = today()) {
  if (t.wdh ? false : t.status === 'erledigt') return 'erledigt';
  if (t.wartet) return 'wartet';
  const d = taskDate(t), wEnd = ds(addD(pd(td), 6 - ((pd(td).getDay() + 6) % 7)));
  if (d && d <= wEnd) return 'woche';
  return 'offen';
}

// Kennzahlen für die Board-Karte
export function stats(p, td = today()) {
  const ts = tasksOf(p.id).filter(t => !t.wdh);
  const done = ts.filter(t => t.status === 'erledigt').length;
  const offen = ts.filter(t => t.status !== 'erledigt');
  const faellig = offen.filter(t => taskDate(t) && taskDate(t) <= td).length;
  const ms = (p.meilensteine || []).filter(m => !m.erledigt);
  const nextMs = ms.find(m => m.datum) || ms[0] || null;
  const soon = ds(addD(pd(td), 7));
  const warn = faellig > 0 || (nextMs?.datum && nextMs.datum <= soon && p.phase !== 'abschluss');
  let next = '';
  if (nextMs) next = nextMs.label + (nextMs.datum ? ' ' + kurz(nextMs.datum) : nextMs.wann ? ' · ' + nextMs.wann : '');
  else { const nt = offen.filter(taskDate).sort((a, b) => taskDate(a).localeCompare(taskDate(b)))[0]; if (nt) next = nt.titel + ' ' + kurz(taskDate(nt)); }
  if (faellig) next += (next ? ' · ' : '') + faellig + ' fällig';
  return { done, total: ts.length, next, warn };
}

// Meilensteine mit Datum im Zeitraum (für «Heute» und Planer)
export function meilensteine(from, to) {
  const out = [];
  store.list('projekte').forEach(p => (p.meilensteine || []).forEach(m => { if (m.datum && m.datum >= from && m.datum <= to && !m.erledigt) out.push({ p, m }); }));
  return out.sort((a, b) => a.m.datum.localeCompare(b.m.datum));
}

export const projektName = id => store.one('projekte', id)?.titel || '';
