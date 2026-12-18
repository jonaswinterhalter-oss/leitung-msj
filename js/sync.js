// Synchronisation mit dem eigenen OneDrive (App-Ordner) über Microsoft Graph.
// Daten: OneDrive › Apps › <App-Name> › daten.json
// Claude-Eingang: claude-eingang.json im selben Ordner (wird übernommen und danach gelöscht)
// Sicherungen: backups/daten-JJJJ-MM-TT.json, die letzten 30 bleiben
import { CONFIG } from './config.js';
import * as store from './store.js';
import { today, nowIso } from './util.js';
import * as K from './kontakte.js';

const SCOPES = ['Files.ReadWrite.AppFolder', 'User.Read'];
const G = 'https://graph.microsoft.com/v1.0';
const FILE = 'daten.json', INBOX = 'claude-eingang.json', KEEP = 30;

let pca = null, account = null, busy = false, again = false;
const st = { state: 'aus', text: 'Nicht verbunden', last: null };
const subs = new Set();
export const status = () => ({ ...st, account: account?.username || null });
export const onStatus = fn => { subs.add(fn); return () => subs.delete(fn); };
function set(state, text) { st.state = state; st.text = text; if (state === 'ok') st.last = new Date(); subs.forEach(f => f(status())); }

export const clientId = () => localStorage.getItem('lmsj-client-id') || CONFIG.clientId || '';
export const setClientId = id => localStorage.setItem('lmsj-client-id', id.trim());

export async function init() {
  if (!window.msal || !clientId()) { set('aus', clientId() ? 'Anmeldung nicht verfügbar' : 'Nicht eingerichtet'); return; }
  try {
    pca = new msal.PublicClientApplication({
      auth: { clientId: clientId(), authority: 'https://login.microsoftonline.com/consumers', redirectUri: location.origin + location.pathname },
      cache: { cacheLocation: 'localStorage' }
    });
    await pca.initialize();
    const res = await pca.handleRedirectPromise();
    account = res?.account || pca.getAllAccounts()[0] || null;
    if (account) { pca.setActiveAccount(account); sync(); } else set('aus', 'Nicht angemeldet');
  } catch (e) { console.error(e); set('fehler', 'Anmeldung fehlgeschlagen: ' + (e.errorMessage || e.message)); }
}

export async function login() {
  if (!pca) await init();
  if (!pca) return;
  await pca.loginRedirect({ scopes: SCOPES, prompt: 'select_account' });
}
export async function logout() {
  if (!pca || !account) return;
  await pca.logoutRedirect({ account, postLogoutRedirectUri: location.origin + location.pathname });
}

async function token() {
  try { return (await pca.acquireTokenSilent({ scopes: SCOPES, account })).accessToken; }
  catch (e) {
    if (e instanceof msal.InteractionRequiredAuthError) { await pca.acquireTokenRedirect({ scopes: SCOPES, account }); }
    throw e;
  }
}

async function graph(path, opt = {}) {
  const t = await token();
  const r = await fetch(G + path, { ...opt, headers: { Authorization: 'Bearer ' + t, ...(opt.headers || {}) } });
  return r;
}
const enc = s => s.split('/').map(encodeURIComponent).join('/');
const item = p => `/me/drive/special/approot:/${enc(p)}`;

async function readJson(p) {
  const meta = await graph(item(p));
  if (meta.status === 404) return { meta: null, data: null };
  if (!meta.ok) throw new Error('OneDrive ' + meta.status);
  const m = await meta.json();
  const c = await graph(`/me/drive/items/${m.id}/content`);
  if (!c.ok) throw new Error('OneDrive ' + c.status);
  return { meta: m, data: await c.json() };
}
async function writeJson(p, obj, eTag) {
  const headers = { 'Content-Type': 'application/json' };
  if (eTag) headers['If-Match'] = eTag;
  return graph(item(p) + ':/content', { method: 'PUT', headers, body: JSON.stringify(obj) });
}

export async function sync() {
  if (!pca || !account) return;
  if (!navigator.onLine) { set('offline', 'Offline – Änderungen bleiben auf diesem Gerät'); return; }
  if (busy) { again = true; return; }
  busy = true; set('laeuft', 'Synchronisiere …');
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const { meta, data } = await readJson(FILE);
      const { needPush, merged } = store.absorb(data || {});
      if (!needPush && meta) break;
      const r = await writeJson(FILE, merged, meta?.eTag);
      if (r.status === 412) continue; // jemand anderes hat zwischenzeitlich gespeichert
      if (!r.ok) throw new Error('Speichern ' + r.status);
      break;
    }
    await inbox();
    await backup();
    set('ok', 'Synchronisiert');
  } catch (e) {
    console.error(e);
    set('fehler', 'Sync-Fehler: ' + e.message);
  } finally {
    busy = false;
    if (again) { again = false; setTimeout(sync, 500); }
  }
}

// Änderungen, die Claude in claude-eingang.json abgelegt hat, übernehmen.
// Format: { "aenderungen": [ { "sammlung": "tasks", "datensatz": { "id": "...", ... } }, ... ] }
// Schutzregeln: Verschlüsselte Einträge werden nie überschrieben; Eltern/SuS-Kontakte und vertrauliche
// Gespräche nimmt die App von Claude nicht an. Neue Kontakte werden mit bestehenden (gleiche Mail oder
// gleicher Name) zusammengeführt und als «neu · Claude» markiert.
const GESPERRT_ART = ['Elterngespräch', 'Mitarbeitendengespräch'];
export function claudeAenderung(a) {
  if (!store.COLLS.includes(a?.sammlung) || !a?.datensatz?.id) return false;
  const c = a.sammlung, d = a.datensatz, raw = store.get()[c][d.id], old = raw && !raw.geloescht ? raw : null;
  if (old?.geheim || d.geheim) return false;
  if (c === 'kontakte' && (d.rolle === 'eltern' || old?.rolle === 'eltern')) return false;
  if (c === 'gespraeche' && (d.vertraulich || GESPERRT_ART.includes(d.art))) return false;
  if (a.loeschen) { if (!old) return false; store.del(c, d.id); return true; }
  if (c === 'kontakte' && !old) {
    const m = K.findMatch(K.sichtbar().filter(k => k.rolle !== 'eltern'), d);
    if (m) { const { out, changed } = K.ergaenzen(m, d); if (changed.length) store.put('kontakte', { ...out, neu: true }); return changed.length > 0; }
    store.put('kontakte', { name: '', funktion: '', org: '', mail: '', tel: '', mobil: '', notiz: '', rolle: 'extern', ...d, quelle: 'claude', neu: true, quelleClaude: nowIso() });
    return true;
  }
  store.put(c, { ...(old || {}), ...d, quelleClaude: nowIso() });
  return true;
}

async function inbox() {
  const { meta, data } = await readJson(INBOX);
  if (!meta) return;
  const list = Array.isArray(data?.aenderungen) ? data.aenderungen : [];
  let n = 0;
  for (const a of list) if (claudeAenderung(a)) n++;
  await graph(`/me/drive/items/${meta.id}`, { method: 'DELETE' });
  if (n) { localStorage.setItem('lmsj-claude-last', JSON.stringify({ n, at: nowIso() })); again = true; }
}

async function backup() {
  const d = today();
  if (localStorage.getItem('lmsj-backup') === d) return;
  const r = await writeJson(`backups/daten-${d}.json`, store.exportAll());
  if (!r.ok) return;
  localStorage.setItem('lmsj-backup', d);
  const l = await graph(item('backups') + ':/children?$select=id,name&$top=200');
  if (!l.ok) return;
  const files = (await l.json()).value.filter(f => /^daten-\d{4}-\d{2}-\d{2}\.json$/.test(f.name)).sort((a, b) => b.name.localeCompare(a.name));
  for (const f of files.slice(KEEP)) await graph(`/me/drive/items/${f.id}`, { method: 'DELETE' });
}

export const signedIn = () => !!account;
