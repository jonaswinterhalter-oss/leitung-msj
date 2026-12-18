import * as store from './store.js';
import * as sync from './sync.js';
import { $, esc, debounce } from './util.js';
import * as heute from './views/heute.js';
import * as planer from './views/planer.js';
import * as zeit from './views/zeit.js';
import * as einst from './views/einstellungen.js';
import * as projekte from './views/projekte.js';
import * as gespraeche from './views/gespraeche.js';
import * as kontakte from './views/kontakte.js';
import * as krypto from './crypto.js';

const ICON = {
  heute: 'M4 11l8-7 8 7v9H4z',
  planer: 'M4 5h16v15H4zM4 10h16M9 3v4M15 3v4',
  projekte: 'M4 4h5v16H4zM10 4h5v10h-5zM16 4h4v13h-4z',
  gespraeche: 'M5 5h14v10H9l-4 4z',
  kontakte: 'M8 9a4 4 0 1 0 8 0a4 4 0 1 0-8 0M5 20c1-4 4-6 7-6s6 2 7 6',
  zeit: 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M12 8v4l3 2',
  einstellungen: 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M4 12h2M18 12h2M12 4v2M12 18v2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4'
};
const svg = k => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;

const VIEWS = {
  heute: { label: 'Heute', mod: heute },
  planer: { label: 'Planer', mod: planer },
  projekte: { label: 'Projekte', mod: projekte },
  gespraeche: { label: 'Gespräche', mod: gespraeche },
  kontakte: { label: 'Kontakte', mod: kontakte },
  zeit: { label: 'Zeit', mod: zeit },
  einstellungen: { label: 'Einstellungen', mod: einst }
};
const route = () => { const h = location.hash.slice(1).split('/')[0]; return VIEWS[h] ? h : 'heute'; };

function navs() {
  const r = route(), s = sync.status();
  $('#rail').innerHTML = `<div class="brand">Leitung MSJ</div>` +
    Object.entries(VIEWS).filter(([k]) => k !== 'einstellungen').map(([k, v]) =>
      `<a href="#${k}" class="${k === r ? 'on' : ''}">${svg(k)}${v.label}</a>`).join('') +
    `<div class="src">Annapurna · SRTM/Mapzen</div>
     <a href="#einstellungen" class="${r === 'einstellungen' ? 'on' : ''}">${svg('einstellungen')}Einstellungen</a>
     <div class="foot"><span class="dot ${esc(s.state)}"></span>${esc(s.text)}${s.last ? '<br>' + esc(s.last.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' })) : ''}</div>`;
  const mehr = ['gespraeche', 'kontakte', 'einstellungen'].includes(r);
  $('#tabbar').innerHTML = ['heute', 'planer', 'projekte', 'zeit', 'einstellungen'].map(k =>
    `<a href="#${k}" class="${k === r || (k === 'einstellungen' && mehr) ? 'on' : ''}">${svg(k)}${k === 'einstellungen' ? 'Mehr' : VIEWS[k].label}</a>`).join('');
}

let current = null;
function render() {
  const r = route(), v = VIEWS[r];
  const main = $('#main');
  if (current !== location.hash) { main.onclick = main.onchange = main.oninput = main.onsubmit = main.ondragstart = main.ondragover = main.ondragleave = main.ondrop = null; if (current?.split('/')[0] !== location.hash.split('/')[0] || innerWidth <= 760) window.scrollTo(0, 0); current = location.hash; }
  try { v.mod.render(main, { route: r, rerender: render, toast }); }
  catch (e) { console.error(e); main.innerHTML = `<div class="card">Fehler beim Anzeigen: ${esc(e.message)}</div>`; }
  navs();
  document.title = v.label + ' · Leitung MSJ';
}

export function toast(text) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = text;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
}

// Neu zeichnen bei Datenänderung; Sync kurz nach lokalen Änderungen
const later = debounce(() => sync.sync(), 3000);
store.onChange(why => {
  if (!document.querySelector('.dlg')) render();
  if (why === 'local') later();
  if (krypto.isUnlocked()) krypto.refresh().then(n => { if (n && !document.querySelector('.dlg')) render(); });
});
krypto.onUnlockChange(() => { if (!document.querySelector('.dlg')) render(); });
window.addEventListener('dlgclose', () => setTimeout(render, 0));
sync.onStatus(navs);
window.addEventListener('hashchange', render);
window.addEventListener('online', () => sync.sync());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync.sync(); });
setInterval(() => { if (document.visibilityState === 'visible') sync.sync(); }, 60000);
setInterval(() => { const tk = VIEWS[route()].mod.tick; if (tk && store.get().timer.cat) tk(); }, 1000);

render();
sync.init();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
