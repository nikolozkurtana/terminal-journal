// App shell: hash router, top bar + dock, edge drawers, units, privacy, global actions, keyboard shortcuts.
import { S, cfg, saveCfg, load, onChange, exportCSV, sessionDay, sweepPics } from './db.js';
import { readiness, readyWord, statsU, hasPlan, mondayOf } from './core.js';
import { $, $$, esc, icon, initTips, initControls, syncLayers, closeLayer, closeAll, layerCount, topLayer, go, toast, today, initials, sheet, fu, uv, tone, countdown, elapsed } from './ui.js';
import { clocks, tickClocks } from './parts.js';
import { applyLooks, openLooks } from './looks.js';
import { openMail, unread } from './mail.js';
import markets, { cal, refreshCal, nextRed, evList } from './markets.js';
import home, { customize } from './home.js';
import session from './session.js';
import journal, { openWeek } from './journal.js';
import trades, { importCSV } from './trades.js';
import analytics from './stats.js';
import backtest, { current } from './backtest.js';
import prop, { openCalc } from './prop.js';
import study from './study.js';
import map from './map.js';
import { openTrade, tradeForm } from './trade.js';
import { openNote } from './notes.js';
import { openProfile, backup } from './profile.js';
import { openPalette } from './palette.js';
import habits from './habits.js';
import { openHabit } from './habitview.js';
import { newHabit } from './habitedit.js';
import { habitTick } from './habitlog.js';
import { shareWeek } from './share.js';
import { openPattern, openSetup } from './insight.js';
import { openFill } from './exits.js';

const PAGES = { home, session, journal, trades, stats: analytics, markets, prop, study, map, backtest, habits };
export const NAV = [['home', 'Dashboard', 'home'], ['session', 'Start session', 'play'], ['journal', 'Journal', 'journal'], ['trades', 'My trades', 'trades'],
  ['stats', 'Analytics', 'stats'], ['markets', 'Markets', 'globe'], ['prop', 'Prop desk', 'building'], ['study', 'Study room', 'book'], ['map', 'Notes map', 'map'], ['backtest', 'Backtest', 'flask'], ['habits', 'Habits', 'habits']]; // keys 1 to 9 and 0 are the first ten, H is Habits
let cur = null;
const demoId = () => (cur?.name === 'backtest' ? current().id : ''); // on the Backtest page every "Log trade" logs to the account on show

// ---------- router: #/page/sub?a=b ; every render gets a fresh container so page handlers never leak ----------
function route(quiet = false) {
  const [path, qs = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [p, sub] = path.split('/');
  if (p === 'journal' && sub === 'notes') return location.replace('#/study'); // notes moved to the Study room in v3
  const name = Object.hasOwn(PAGES, p) ? p : 'home'; // not PAGES[p]: '#/constructor' would match the prototype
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
  if (layerCount()) return; // "Discard your changes?" was answered with no
  if (location.hash === '#/' + path) route(); else go(path);
}

// ---------- units + privacy ----------
function setUnit(u, cycle = false) {
  if (u === '%' && !cfg.account) {
    if (!cycle) return toast('Add your account size to see results in %', { action: 'Profile', onAction: openProfile });
    u = 'R';
  }
  if (!['R', '$', '%'].includes(u) || u === cfg.unit) return;
  cfg.unit = u; saveCfg(); updateShell(); route(true);
}
function setPriv(on) {
  cfg.priv = on; saveCfg(); updateShell(); route(true);
  toast(on ? 'Dollar amounts hidden' : 'Dollar amounts showing');
}

// ---------- actions: anything with data-act, plus the palette ----------
function act(k, d = {}) {
  switch (k) {
    case 'new-trade': return tradeForm(null, { date: d.date, demo: demoId() });
    case 'new-note': return openNote(null, d.cat ? { cat: d.cat } : {});
    case 'trade': return openTrade(d.id);
    case 'note': return openNote(d.id);
    case 'habit': return openHabit(d.id);
    case 'new-habit': return newHabit();
    case 'notes': return openNote();
    case 'week': return openWeek(d.week || mondayOf(today()));
    case 'profile': return openProfile();
    case 'palette': return topLayer()?.el.classList.contains('pal-l') ? closeLayer() : openPalette(act);
    case 'day': return nav('journal/' + (d.date || today()));
    case 'go': return nav(d.path);
    case 'backup': return backup();
    case 'csv': return exportCSV();
    case 'looks': return openLooks();
    case 'mail': return openMail(act);
    case 'priv': return setPriv(!cfg.priv);
    case 'unit': return setUnit(d.u);
    case 'more': return openMore();
    case 'drawer-l': return todayDrawer();
    case 'drawer-r': return marketDrawer();
    case 'calc': return openCalc();
    case 'pattern': return openPattern(d.k);
    case 'exits-fill': return openFill(demoId() && current());
    case 'setup': return openSetup(d.k, demoId() && current());
    case 'import': return importCSV(demoId());
    case 'customize': return nav('home').then(customize);
    case 'share-week': return shareWeek(d.week || mondayOf(today()));
  }
}
document.addEventListener('click', e => {
  const c = e.target.closest('[data-close]'), g = e.target.closest('[data-go]'), a = e.target.closest('[data-act]');
  if (c) { e.preventDefault(); closeLayer(); }
  else if (g) { e.preventDefault(); nav(g.dataset.go); }
  else if (a) { e.preventDefault(); (a.closest('.more-l') ? closeLayer() : Promise.resolve()).then(() => act(a.dataset.act, a.dataset)); }
});
document.addEventListener('keydown', e => {
  const k = e.key, typing = e.target.closest?.('input,textarea,select,[contenteditable]');
  if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'k') { e.preventDefault(); return act('palette'); }
  if (k === 'Escape' && layerCount()) { e.preventDefault(); return closeLayer(); }
  if (typing || e.ctrlKey || e.metaKey || e.altKey || layerCount()) return;
  if (k === '/') { e.preventDefault(); act('palette'); }
  else if (k === 'n' || k === 'N') { e.preventDefault(); act('new-trade'); }
  else if (k === 'u' || k === 'U') setUnit({ R: '$', $: '%', '%': 'R' }[cfg.unit] || 'R', true);
  else if (k === 'p' || k === 'P') setPriv(!cfg.priv);
  else if (k === 'h' || k === 'H') nav('habits');
  else if (k >= '0' && k <= '9') nav(NAV[(+k + 9) % 10][0]); // 0 is the tenth page
});

// ---------- shell ----------
function buildShell() {
  $('#top').innerHTML = `<a class="logo" href="#/home" aria-label="Terminal dashboard"><span class="acc">${icon('logo', 24, 1.7)}</span>Terminal</a>
    <nav class="top-nav" aria-label="Pages">${NAV.map(([p, l, ic], i) => `<a href="#/${p}" data-p="${p}" data-tip="${l} · ${i > 9 ? l[0] : (i + 1) % 10}" aria-label="${l}">${icon(ic, 18)}</a>`).join('')}</nav>
    <div class="top-r"><button class="ib" data-act="palette" data-tip="Search · Ctrl K" aria-label="Search">${icon('search', 18)}</button>
      <button class="ib" id="tpv" data-act="priv" aria-label="Hide or show dollar amounts"></button>
      <button class="ib" data-act="looks" data-tip="Looks" aria-label="Looks">${icon('palette', 18)}</button>
      <button class="btn ac sm" data-act="new-trade" style="margin:0 6px">${icon('plus', 15, 2.2)} Log trade</button>
      <button class="av" id="tav" data-act="profile" aria-label="Profile and settings"></button></div>`;
  const dk = (p, l, ic) => `<a href="#/${p}" data-p="${p}">${icon(ic, 20)}<span>${l}</span></a>`;
  $('#dock').innerHTML = dk('home', 'Home', 'home') + dk('journal', 'Journal', 'journal') + `<button class="dock-add" data-act="new-trade" aria-label="Log trade">${icon('plus', 22, 2.2)}</button>`
    + dk('trades', 'Trades', 'trades') + `<button class="dk" data-act="more" aria-label="More">${icon('more', 20)}<span>More</span><span class="badge" id="dmb"></span></button>`;
  $('#cnl').innerHTML = `<div class="units" role="radiogroup" aria-label="Show results in">${['R', '$', '%'].map(u =>
    `<button data-act="unit" data-u="${u}" role="radio" data-tip="${{ R: 'R multiples', $: 'Dollars', '%': '% of account' }[u]} · U">${u}</button>`).join('')}</div>`;
  $('#cnr').innerHTML = `<button class="mailb" data-act="mail">${icon('mail', 15)}Mailbox<span class="badge" id="mbb"></span></button>`;
  $('#edl').innerHTML = '<i></i>SESSION';
  $('#edr').innerHTML = '<i></i>MARKET<span class="rf" id="erf"></span>';
}
function updateShell() {
  $('#tav').textContent = initials(cfg.name);
  const pv = $('#tpv');
  pv.innerHTML = icon(cfg.priv ? 'eyeoff' : 'eye', 18); pv.classList.toggle('on', cfg.priv);
  pv.dataset.tip = cfg.priv ? 'Show dollar amounts · P' : 'Hide dollar amounts · P';
  $$('#cnl .units button').forEach(b => { b.classList.toggle('on', b.dataset.u === cfg.unit); b.setAttribute('aria-checked', b.dataset.u === cfg.unit); });
  const n = unread() || '';
  $('#mbb').textContent = n; $('#dmb').textContent = n;
  const d = S.days[sessionDay()], live = !!(d?.live && !d.ended);
  $('#top [data-p="session"]').classList.toggle('live', live);
  $('#edl').classList.toggle('live', live);
  $('#livep').style.display = live ? '' : 'none';
  tick();
}
let lastDay = today();
function tick() {
  const d = S.days[sessionDay()];
  habitTick();
  if (lastDay !== today()) { lastDay = today(); if (cur?.name === 'home' || cur?.name === 'habits') route(true); } // left open past midnight
  if (d?.live && !d.ended) $('#livep').innerHTML = `<i></i>LIVE ${elapsed(Date.now() - d.live)}`;
  const rf = nextRed(), ms = rf ? rf.at - Date.now() : 0;
  $('#erf').textContent = rf && ms < 12 * 36e5 ? '· ' + countdown(ms).split(' ')[0] : '';
  $('#edr').dataset.tip = rf ? `Next red folder: ${rf.country} ${rf.title}\nin ${countdown(ms)}` : 'Clocks and the calendar';
}

// ---------- drawers ----------
function todayDrawer() {
  const day = sessionDay(), d = S.days[day] || {}, r = readiness(d.ready), live = d.live && !d.ended, ts = S.trades.filter(t => t.date >= day && t.test !== 'back'), u = statsU(ts, uv);
  const row = (k, v, last) => `<div class="kvl" style="padding:8px 0;${last ? '' : 'border-bottom:1px solid var(--b1)'}"><span>${k}</span><b style="max-width:64%;text-align:right;white-space:normal">${v}</b></div>`;
  const plan = [['Bias', d.bias], ['Draw on liquidity', d.dol], ['Intention', d.intention], ['Rule', d.rule], ['Avoid', d.avoid], ['News', d.news], ['Levels', d.levels]].filter(x => x[1]);
  sheet(`<div class="sheet-h"><b>Today’s session</b><button class="btn sm" data-close>Close</button></div><div class="sheet-b">
    <div class="rank" style="margin:4px 0 18px"><span class="rank-ic" style="font:700 17px var(--mono)">${r == null ? '—' : r.toFixed(1)}</span>
      <div><b style="font-size:16px">${live ? 'Session is live' : d.ended ? 'Session finished' : 'Not started yet'}</b><div class="t3" style="font-size:12.5px">${readyWord(r)}${live ? ' · ' + elapsed(Date.now() - d.live) : ''}</div></div></div>
    ${hasPlan(d) && plan.length ? plan.map(([k, v]) => row(k, esc(v))).join('') : '<p class="empty">No plan for today yet. Two minutes now saves a bad trade later.</p>'}
    ${row('Checklist', `${(d.routine || []).length}/${cfg.routine.length}`)}${row('Today', ts.length ? `<span class="${tone(u.tot)}">${fu(u.tot)}</span> · ${ts.length} trade${ts.length > 1 ? 's' : ''}` : 'No trades', true)}
    <div style="display:flex;gap:8px;margin-top:18px"><button class="btn ac" data-go="session">${icon('play', 14)} ${live ? 'Open session' : 'Start session'}</button><button class="btn" data-go="journal/${day}">Journal</button></div></div>`, { cls: 'left narrow' });
}
function marketDrawer() {
  const now = Date.now(), ev = cal().filter(e => e.impact === 'High' && e.at > now - 36e5).sort((a, b) => a.at - b.at).slice(0, 10);
  const { L, body } = sheet(`<div class="sheet-h"><b>Markets now</b><button class="btn sm" data-close>Close</button></div><div class="sheet-b">${clocks()}
    <div class="lbl" style="margin:22px 0 2px">High impact, coming up</div>
    ${ev.length ? evList(ev) : '<p class="empty">No calendar yet. It loads from the hourly mirror when you are online.</p>'}
    <button class="btn wide" style="margin-top:16px" data-go="markets">${icon('globe', 15)} Open Markets</button></div>`, { cls: 'narrow' });
  const iv = setInterval(() => tickClocks(body), 1000);
  L.onClose = () => clearInterval(iv);
}
function openMore() {
  const n = unread();
  const items = NAV.map(([p, l, ic]) => `<a href="#/${p}" data-go="${p}"><span class="li-ic ${cur?.name === p ? 'acc' : ''}">${icon(ic, 16)}</span>${l}</a>`).join('')
    + [['palette', 'Search', 'search'], ['mail', 'Mailbox', 'mail'], ['looks', 'Looks', 'palette'], ['calc', 'Risk calculator', 'calc'], ['drawer-r', 'Clocks & news', 'clock'], ['profile', 'Profile', 'user']]
      .map(([a, l, ic]) => `<button data-act="${a}"><span class="li-ic">${icon(ic, 16)}</span><span>${l}${a === 'mail' && n ? ` <span class="badge" style="display:inline-block">${n}</span>` : ''}</span></button>`).join('');
  sheet(`<div class="sheet-h"><b>Everything</b><button class="btn sm" data-close>Close</button></div><div class="sheet-b">
    <div class="more">${items}</div>
    <div class="lbl" style="margin:22px 0 8px">Show results in</div>
    <div style="display:flex;gap:8px;align-items:center"><div class="units">${['R', '$', '%'].map(u => `<button data-act="unit" data-u="${u}" class="${cfg.unit === u ? 'on' : ''}">${u}</button>`).join('')}</div>
      <button class="btn sm" data-act="priv">${icon(cfg.priv ? 'eyeoff' : 'eye', 14)} ${cfg.priv ? 'Show $' : 'Hide $'}</button></div></div>`, { cls: 'more-l' });
}

// ---------- start ----------
(async () => {
  if (history.state?.layer) history.replaceState(null, ''); // a reload while a sheet was open
  if (cfg.unit === '%' && !cfg.account) cfg.unit = 'R';
  applyLooks(); initTips(); initControls(); buildShell();
  addEventListener('popstate', syncLayers);
  try { await load(); }
  catch (e) { $('#page').innerHTML = `<div class="pg"><div class="card"><h3 style="margin:0 0 6px">Could not open your journal</h3><p class="empty">${esc(e.message)}</p></div></div>`; return; }
  updateShell();
  const shortcut = location.hash === '#new'; // manifest shortcut "New trade"
  if (shortcut) history.replaceState(null, '', '#/home');
  route();
  addEventListener('hashchange', () => route());
  onChange(refresh);
  addEventListener('cfg', () => { updateShell(); route(true); }); // profile, looks or dashboard layout changed
  addEventListener('cal', refresh);
  addEventListener('mail', updateShell);
  if (shortcut) tradeForm();
  setTimeout(() => sweepPics().catch(() => {}), 8000);
  refreshCal(); setInterval(refreshCal, 20 * 6e4);
  setInterval(tick, 1000);
  navigator.serviceWorker?.register('sw.js').catch(() => {});
  if (matchMedia('(display-mode: standalone)').matches) navigator.storage?.persist?.();
  // The journal only lives on this device: nudge (at most every 3 days) when there is something to lose.
  const nag = +localStorage.getItem('nag') || 0;
  if (S.trades.length >= 5 && Date.now() - (cfg.lastBackup || 0) > 14 * 864e5 && Date.now() - nag > 3 * 864e5) {
    localStorage.setItem('nag', Date.now());
    setTimeout(() => toast(cfg.lastBackup ? 'Your last backup is over 2 weeks old' : 'Your journal lives only on this device', { action: 'Back up', onAction: backup }), 1800);
  }
})();
