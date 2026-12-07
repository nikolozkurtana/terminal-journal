// App shell: hash router, sidebar + dock, global actions, keyboard shortcuts, background sky.
import { S, cfg, load, onChange, exportCSV } from './db.js';
import { $, $$, esc, icon, initTips, initControls, syncLayers, closeLayer, closeAll, layerCount, topLayer, go, toast, today, initials } from './ui.js';
import { hasPlan, hasReview } from './parts.js';
import home from './home.js';
import journal, { openWeek } from './journal.js';
import trades from './trades.js';
import stats from './stats.js';
import map from './map.js';
import { openTrade, tradeForm } from './trade.js';
import { openNote } from './notes.js';
import { openProfile, backup } from './profile.js';
import { openPalette } from './palette.js';

const PAGES = { home, journal, trades, stats, map };
const NAV = [['home', 'Home', 'Home'], ['journal', 'Journal', 'Journal'], ['trades', 'Trades', 'Trades'], ['stats', 'Stats', 'Stats'], ['map', 'Notes map', 'Map']];
let cur = null;

// ---------- router: #/page/sub?a=b ; every render gets a fresh container so page handlers never leak ----------
function route(quiet = false) {
  const [path, qs = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [p, sub] = path.split('/'), name = PAGES[p] ? p : 'home';
  cur?.page.destroy?.();
  const el = document.createElement('div');
  if (quiet) el.className = 'quiet';
  $('#page').replaceChildren(el);
  cur = { name, page: PAGES[name] };
  document.body.dataset.page = name;
  document.title = `${NAV.find(n => n[0] === name)[1]} · Terminal`;
  $$('[data-p]').forEach(a => { a.classList.toggle('on', a.dataset.p === name); a.toggleAttribute('aria-current', a.dataset.p === name); });
  try { cur.page.render(el, { ...Object.fromEntries(new URLSearchParams(qs)), sub }); }
  catch (e) { console.error(e); el.innerHTML = `<div class="pg"><div class="card"><p class="empty">This page hit an error: ${esc(e.message)}</p></div></div>`; }
  if (!quiet) scrollTo(0, 0);
}
// Data changed: pages that can update in place do; the rest re-render without the entrance animation.
function refresh() {
  updateShell();
  if (!cur) return;
  if (cur.page.refresh) cur.page.refresh(); else route(true);
}
async function nav(path) {
  await closeAll();
  if (location.hash === '#/' + path) route(); else go(path);
}

// ---------- actions: anything with data-act, plus the palette ----------
function act(k, d = {}) {
  if (k === 'new-trade') return tradeForm(null, { date: d.date });
  if (k === 'new-note') return openNote(null, d.cat ? { cat: d.cat } : {});
  if (k === 'trade') return openTrade(d.id);
  if (k === 'note') return openNote(d.id);
  if (k === 'week') return openWeek(d.week);
  if (k === 'profile') return openProfile();
  if (k === 'palette') return topLayer()?.el.classList.contains('pal-l') ? closeLayer() : openPalette(act);
  if (k === 'day') return nav('journal/' + (d.date || today()));
  if (k === 'go') return nav(d.path);
  if (k === 'backup') return backup();
  if (k === 'csv') return exportCSV();
}
document.addEventListener('click', e => {
  const c = e.target.closest('[data-close]'), g = e.target.closest('[data-go]'), a = e.target.closest('[data-act]');
  if (c) { e.preventDefault(); closeLayer(); }
  else if (g) { e.preventDefault(); nav(g.dataset.go); }
  else if (a) { e.preventDefault(); act(a.dataset.act, a.dataset); }
});
document.addEventListener('keydown', e => {
  const k = e.key, typing = e.target.closest?.('input,textarea,select,[contenteditable]');
  if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'k') { e.preventDefault(); return act('palette'); }
  if (k === 'Escape' && layerCount()) { e.preventDefault(); return closeLayer(); }
  if (typing || e.ctrlKey || e.metaKey || e.altKey || layerCount()) return;
  if (k === '/') { e.preventDefault(); act('palette'); }
  else if (k === 'n' || k === 'N') { e.preventDefault(); act('new-trade'); }
  else if (k >= '1' && k <= '5') nav(NAV[k - 1][0]);
});

// ---------- shell ----------
function buildShell() {
  $('#side').innerHTML = `<button class="side-me" data-act="profile"><span class="av" id="sav"></span><span style="min-width:0"><b id="snm"></b><small>Profile &amp; settings</small></span></button>
    <button class="side-search" data-act="palette">${icon('search', 15)}<span>Search</span><kbd>Ctrl K</kbd></button>
    <div class="side-l">Workspace</div>
    ${NAV.map(([p, l], i) => `<a class="side-i" href="#/${p}" data-p="${p}">${icon(p, 17)}${l}<kbd>${i + 1}</kbd></a>`).join('')}
    <div class="side-l">Create</div>
    <button class="side-i" data-act="new-trade">${icon('plus', 17)}New trade<kbd>N</kbd></button>
    <button class="side-i" data-act="day">${icon('sun', 17)}Today’s journal</button>
    <button class="side-i" data-act="new-note">${icon('note', 17)}New note</button>
    <a class="side-legend" href="#/map" id="sleg" aria-label="Notes map"></a>`;
  $('#dock').innerHTML = NAV.map(([p, , s]) => `<a href="#/${p}" data-p="${p}">${icon(p, 20)}<span>${s}</span></a>`).join('')
    + `<button class="dock-add" data-act="new-trade" aria-label="New trade">${icon('plus', 22, 2.2)}</button>`;
}
function updateShell() {
  $('#sav').textContent = initials(cfg.name);
  $('#snm').textContent = cfg.name || 'Your journal';
  const days = Object.values(S.days), notes = S.notes.filter(n => n.kind !== 'week');
  const rows = [['Trades', '#fff', S.trades.length], ['Plans', 'var(--blue)', days.filter(hasPlan).length], ['Reviews', 'var(--violet)', days.filter(hasReview).length],
    ['Lessons', 'var(--amber)', days.filter(d => d.lesson).length], ['Notes', 'var(--pink)', notes.length], ['Weekly reviews', 'var(--cyan)', S.notes.length - notes.length]];
  $('#sleg').innerHTML = `<div class="lbl" style="margin-bottom:8px">On your map</div>${rows.map(([l, c, n]) => `<div class="row"><span><span class="dotc" style="--c:${c}"></span>${l}</span><span>${n}</span></div>`).join('')}`;
}

// A still starfield behind every page except the map (which draws its own sky).
function sky() {
  const c = $('#sky'), dpr = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight;
  c.width = w * dpr; c.height = h * dpr;
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  let s = 11;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0, n = (w * h) / 2400; i < n; i++) {
    const z = r() < 0.03 ? 1.5 : 0.8;
    g.fillStyle = `rgba(235,235,255,${(r() ** 3 * 0.55 + 0.04).toFixed(3)})`; g.fillRect(r() * w, r() * h, z, z);
  }
  const grd = g.createRadialGradient(w * 0.82, -h * 0.15, 0, w * 0.82, -h * 0.15, Math.max(w, h) * 0.75);
  grd.addColorStop(0, 'rgba(150,140,190,.09)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
}

// ---------- start ----------
(async () => {
  if (history.state?.layer) history.replaceState(null, ''); // a reload while a sheet was open
  initTips(); initControls(); buildShell(); sky();
  let rs; addEventListener('resize', () => { cancelAnimationFrame(rs); rs = requestAnimationFrame(sky); });
  addEventListener('popstate', syncLayers);
  try { await load(); }
  catch (e) { $('#page').innerHTML = `<div class="pg"><div class="card"><h3 style="margin:0 0 6px">Could not open your journal</h3><p class="empty">${esc(e.message)}</p></div></div>`; return; }
  updateShell();
  const shortcut = location.hash === '#new'; // manifest shortcut "New trade"
  if (shortcut) history.replaceState(null, '', '#/home');
  route();
  addEventListener('hashchange', () => route());
  onChange(refresh);
  addEventListener('cfg', refresh); // profile closed
  if (shortcut) tradeForm();
  navigator.serviceWorker?.register('sw.js').catch(() => {});
  if (matchMedia('(display-mode: standalone)').matches) navigator.storage?.persist?.();
  // The journal only lives on this device: nudge (at most every 3 days) when there is something to lose.
  const nag = +localStorage.getItem('nag') || 0;
  if (S.trades.length >= 5 && Date.now() - (cfg.lastBackup || 0) > 14 * 864e5 && Date.now() - nag > 3 * 864e5) {
    localStorage.setItem('nag', Date.now());
    setTimeout(() => toast(cfg.lastBackup ? 'Your last backup is over 2 weeks old' : 'Your journal lives only on this device', { action: 'Back up', onAction: backup }), 1800);
  }
})();
