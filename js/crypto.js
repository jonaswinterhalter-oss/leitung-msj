// Verschlüsselung vertraulicher Einträge (Gespräche, Eltern/SuS-Kontakte).
// AES-GCM 256, Schlüssel aus dem Passwort über PBKDF2-SHA-256. Das Passwort wird nirgends
// gespeichert; der Schlüssel liegt nur im Arbeitsspeicher, solange die App entsperrt ist.
// In daten.json steht nur { v, iv, ct } – weder Claude noch OneDrive können den Inhalt lesen.
import * as store from './store.js';

const ITER = 310000, CHECK = 'leitung-msj-ok';
const te = new TextEncoder(), td = new TextDecoder();
const b64 = u8 => btoa(String.fromCharCode(...u8));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

let key = null, lastUse = 0;
const cache = new Map(); // id → { ct: Chiffrat, d: entschlüsselte Daten }
const subs = new Set();
export const onUnlockChange = fn => { subs.add(fn); return () => subs.delete(fn); };
const emit = () => subs.forEach(f => { try { f(); } catch (e) { console.error(e); } });

export const available = () => !!(window.crypto && crypto.subtle);
export const isSetup = () => !!store.get().settings.krypto?.check;
export const isUnlocked = () => !!key;

async function derive(pw, saltB64, iter = ITER) {
  const base = await crypto.subtle.importKey('raw', te.encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(saltB64), iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encWith(k, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, te.encode(JSON.stringify(obj))));
  return { v: 1, iv: b64(iv), ct: b64(ct) };
}
async function decWith(k, blob) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(blob.iv) }, k, unb64(blob.ct));
  return JSON.parse(td.decode(pt));
}

export async function setup(pw) {
  if (isSetup()) throw new Error('Passwort ist bereits festgelegt');
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  const k = await derive(pw, salt);
  const check = await encWith(k, CHECK);
  store.setSettings({ krypto: { salt, iter: ITER, check } });
  key = k; lastUse = Date.now(); emit();
}

export async function unlock(pw) {
  const kc = store.get().settings.krypto;
  const k = await derive(pw, kc.salt, kc.iter || ITER);
  try { if (await decWith(k, kc.check) !== CHECK) throw 0; }
  catch { throw new Error('Passwort stimmt nicht'); }
  key = k; lastUse = Date.now(); await refresh(); emit();
}

export function lock() { key = null; cache.clear(); emit(); }

// Passwort ändern: alle verschlüsselten Einträge neu verschlüsseln.
export async function change(oldPw, newPw) {
  const kc = store.get().settings.krypto;
  const ko = await derive(oldPw, kc.salt, kc.iter || ITER);
  try { if (await decWith(ko, kc.check) !== CHECK) throw 0; } catch { throw new Error('Bisheriges Passwort stimmt nicht'); }
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  const kn = await derive(newPw, salt);
  const todo = [];
  for (const c of ['gespraeche', 'kontakte']) for (const r of store.list(c)) if (r.geheim) todo.push([c, r, await decWith(ko, r.geheim)]);
  for (const [c, r, d] of todo) { const b = await encWith(kn, d); cache.set(r.id, { ct: b.ct, d }); store.put(c, { ...r, geheim: b }); }
  store.setSettings({ krypto: { salt, iter: ITER, check: await encWith(kn, CHECK) } });
  key = kn; lastUse = Date.now(); await refresh(); emit();
}

// Verschlüsselt `obj`; mit `id` steht der Klartext sofort für die Anzeige bereit.
export async function encrypt(obj, id) {
  if (!key) throw new Error('Vertrauliche Einträge sind gesperrt');
  lastUse = Date.now();
  const b = await encWith(key, obj);
  if (id) cache.set(id, { ct: b.ct, d: obj });
  return b;
}

// Entschlüsselte Daten eines Datensatzes (aus dem Zwischenspeicher), sonst null.
export function plain(rec) {
  if (!rec?.geheim || !key) return null;
  const c = cache.get(rec.id);
  return c && c.ct === rec.geheim.ct ? c.d : null;
}

// Fehlende Einträge entschlüsseln. Gibt true zurück, wenn neue dazugekommen sind.
export async function refresh() {
  if (!key) return false;
  let n = 0;
  for (const c of ['gespraeche', 'kontakte']) for (const r of store.list(c)) {
    if (!r.geheim) continue;
    const have = cache.get(r.id);
    if (have && have.ct === r.geheim.ct) continue;
    try { cache.set(r.id, { ct: r.geheim.ct, d: await decWith(key, r.geheim) }); n++; }
    catch { cache.set(r.id, { ct: r.geheim.ct, d: { _fehler: true } }); }
  }
  return n > 0;
}

// Automatisch sperren, wenn die App länger als 10 Minuten im Hintergrund war.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') lastUse = Date.now();
  else if (key && Date.now() - lastUse > 10 * 60000) lock();
});

// Kleines Formular zum Entsperren / Festlegen, als HTML-Baustein
export function lockCard(text = 'Vertrauliche Einträge sind gesperrt.') {
  if (!available()) return `<div class="card small">Verschlüsselung wird von diesem Browser nicht unterstützt.</div>`;
  if (!isSetup()) return `<form class="card lockcard" data-krypto="setup">
    <div><b>Passwort für vertrauliche Einträge festlegen</b><div class="small muted">Mindestens 8 Zeichen. Damit werden vertrauliche Gespräche und Eltern/SuS-Kontakte verschlüsselt. Geht das Passwort verloren, sind diese Einträge nicht mehr lesbar.</div></div>
    <input type="password" name="pw" autocomplete="new-password" placeholder="Neues Passwort" minlength="8" required>
    <input type="password" name="pw2" autocomplete="new-password" placeholder="Wiederholen" minlength="8" required>
    <button class="btn pri">Festlegen</button><span class="err small"></span></form>`;
  return `<form class="card lockcard" data-krypto="unlock"><span>🔒 ${text}</span>
    <input type="password" name="pw" autocomplete="current-password" placeholder="Passwort" required>
    <button class="btn pri">Entsperren</button><span class="err small"></span></form>`;
}

// Bindet die Formulare aus lockCard(); ruft danach `done` auf.
export async function handleLockSubmit(form, done) {
  const err = form.querySelector('.err'), pw = form.pw.value;
  err.textContent = '';
  try {
    if (form.dataset.krypto === 'setup') {
      if (pw.length < 8) throw new Error('Mindestens 8 Zeichen');
      if (pw !== form.pw2.value) throw new Error('Die beiden Eingaben stimmen nicht überein');
      await setup(pw);
    } else await unlock(pw);
    done && done();
  } catch (e) { err.textContent = e.message; }
}
