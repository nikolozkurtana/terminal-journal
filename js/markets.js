// Markets: TradingView charts, the economic calendar (hourly mirror of the public weekly feed), clocks and the world map.
import { $, $$, esc, icon, seg, segVal, chips, chipVals, timeIn, countdown } from './ui.js';
import { clocks, tickClocks } from './parts.js';
import { mountWorld } from './world.js';
import { cfg } from './db.js';

// ---------- calendar data: cached in localStorage, refreshed at most hourly ----------
const SRC = 'https://raw.githubusercontent.com/nikolozkurtana/terminal-journal/data/calendar.json';
const KEY = 'cal3';
let C = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || { at: 0, list: [] }; } catch { return { at: 0, list: [] }; } })();
let parsed = null, busy = null;
export const cal = () => (parsed ??= C.list.map(e => ({ ...e, at: Date.parse(e.date) })).filter(e => Number.isFinite(e.at)).sort((a, b) => a.at - b.at));
export function refreshCal(force = false) {
  if (busy || (!force && Date.now() - C.at < 36e5)) return busy;
  busy = fetch(SRC, { cache: 'no-cache' })
    .then(r => { if (!r.ok) throw new Error('Calendar ' + r.status); return r.json(); })
    .then(list => {
      if (!Array.isArray(list)) throw new Error('Calendar feed is not a list');
      // The feed is remote input: keep only well-formed events, trimmed.
      const ok = list.filter(e => e && typeof e.title === 'string' && typeof e.country === 'string' && typeof e.date === 'string' && ['High', 'Medium', 'Holiday'].includes(e.impact))
        .slice(0, 500).map(e => ({ title: e.title.slice(0, 120), country: e.country.slice(0, 6), date: e.date.slice(0, 40), impact: e.impact, forecast: String(e.forecast ?? '').slice(0, 24), previous: String(e.previous ?? '').slice(0, 24) }));
      C = { at: Date.now(), list: ok }; parsed = null;
      try { localStorage.setItem(KEY, JSON.stringify(C)); } catch { /* storage full: keep it in memory */ }
      dispatchEvent(new Event('cal'));
    })
    .catch(e => console.warn(e.message))
    .finally(() => { busy = null; });
  return busy;
}
// The next high-impact release, US first (it moves the index futures most).
export function nextRed(now = Date.now()) {
  const hi = cal().filter(e => e.impact === 'High' && e.at > now);
  return hi.find(e => e.country === 'USD') || hi[0] || null;
}
export function evList(evs) {
  const now = Date.now(), td = new Date().toDateString();
  let last = '';
  return evs.map(e => {
    const d = new Date(e.at), day = d.toDateString(), head = day !== last ? `<div class="day-l">${day === td ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}</div>` : '';
    last = day;
    const fp = [e.forecast && 'F ' + e.forecast, e.previous && 'P ' + e.previous].filter(Boolean).join(' · ');
    return head + `<div class="ev ${e.at < now - 15 * 6e4 ? 'past' : ''}"><time>${timeIn(null, d)}</time><span class="cur ${e.impact === 'High' ? 'hi' : e.impact === 'Medium' ? 'md' : ''}">${esc(e.country)}</span><span title="${esc(e.title)}">${esc(e.title)}</span><small>${esc(fp)}</small></div>`;
  }).join('');
}

// ---------- TradingView embeds ----------
const WL = [['OANDA:NAS100USD', 'NAS100', 'Nasdaq 100'], ['OANDA:SPX500USD', 'SPX500', 'S&P 500'], ['OANDA:US30USD', 'US30', 'Dow Jones'], ['CAPITALCOM:DXY', 'DXY', 'US dollar index'],
  ['OANDA:XAUUSD', 'XAUUSD', 'Gold'], ['FX:EURUSD', 'EURUSD', 'Euro / dollar'], ['BITSTAMP:BTCUSD', 'BTCUSD', 'Bitcoin']];
const symNow = () => { const s = localStorage.getItem('mk-sym'); return WL.some(w => w[0] === s) ? s : WL[0][0]; }; // a symbol we no longer list falls back to the first
const INTS = [['1', '1m'], ['5', '5m'], ['15', '15m'], ['60', '1H'], ['240', '4H'], ['D', 'D']];
const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
function tv(host, kind, conf) {
  host.innerHTML = '<div class="tradingview-widget-container"><div class="tradingview-widget-container__widget" style="height:100%"></div></div>';
  const s = document.createElement('script');
  s.src = `https://s3.tradingview.com/external-embedding/embed-widget-${kind}.js`;
  s.async = true;
  s.textContent = JSON.stringify(conf);
  s.onerror = () => { host.innerHTML = `<div class="tv-off"><div>${icon('globe', 22)}<p style="margin:8px 0 0">Live charts need an internet connection.</p></div></div>`; };
  host.firstChild.append(s);
}
const chart = host => tv(host, 'advanced-chart', {
  autosize: true, symbol: symNow(), interval: localStorage.getItem('mk-int') || '15', timezone: tz, theme: 'dark', style: '1', locale: 'en',
  backgroundColor: 'rgba(5,5,6,1)', gridColor: 'rgba(255,255,255,0.04)', hide_side_toolbar: false, allow_symbol_change: true, withdateranges: true, save_image: true, calendar: false, support_host: 'https://www.tradingview.com',
});

// ---------- page ----------
const F = (() => { try { return { imp: 'High', cur: ['USD'], ...JSON.parse(localStorage.getItem('calf') || '{}') }; } catch { return { imp: 'High', cur: ['USD'] }; } })();
const CUR = ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'CHF', 'CNY'];
let root = null, iv = 0, stopWorld = null;

function calCard() {
  const all = cal(), imp = { High: ['High'], Medium: ['High', 'Medium'], All: ['High', 'Medium', 'Holiday'] }[F.imp] || ['High'];
  const list = all.filter(e => imp.includes(e.impact) && (!F.cur.length || F.cur.includes(e.country)));
  if (!all.length) return '<div class="tv" style="height:540px" id="tvev"></div><p class="hint">The calendar mirror has not loaded yet, so this is the live widget. It switches over by itself once the mirror answers.</p>';
  const ahead = list.filter(e => e.at > Date.now() - 36e5);
  return `${list.length ? evList(ahead.length ? ahead : list) : '<p class="empty">Nothing this week for that filter.</p>'}
    <p class="hint" style="margin-top:12px">Times are yours (${esc(tz)}). Updated ${C.at ? new Date(C.at).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' }) : '—'}.</p>`;
}
const redLine = () => { const r = nextRed(); return r ? `<span class="sc red">${icon('alert', 13)}<span title="${esc(r.title)}">${esc(r.country)} ${esc(r.title)}</span><small>${countdown(r.at - Date.now())}</small></span>` : ''; };

function render(el) {
  root = el;
  const sym = symNow();
  el.innerHTML = `<div class="pg"><div class="ph"><div><h1>Markets</h1><p>Live charts, this week’s calendar and who is open right now.</p></div>
      <div class="ph-r"><button class="btn sm" id="mk-rf" data-tip="Check the calendar mirror now">${icon('refresh', 14)} Calendar</button></div></div>
    <div class="card glide" style="--i:0;margin-bottom:14px">${clocks()}</div>
    <div class="tv" style="height:46px;margin-bottom:14px" id="tvtape"></div>
    <div class="mk"><div style="display:grid;gap:14px;min-width:0">
        <div class="card" style="--i:1"><div class="card-h" style="margin-bottom:12px"><h3>${icon('stats', 16)} Chart</h3>${seg('mkint', INTS, localStorage.getItem('mk-int') || '15', 'sm')}</div>
          <div class="tv tv-chart" id="tvchart"></div></div>
        <div class="card" style="--i:2"><div class="card-h"><h3>${icon('globe', 16)} Who is trading now</h3><p>Sessions light up while they are open; the shadow is night.</p></div><div class="world" id="mkw"></div></div>
      </div>
      <div style="display:grid;gap:14px;min-width:0">
        <div class="card" style="--i:2"><div class="card-h"><h3>Watchlist</h3></div><div class="wl-l">${WL.map(([s, k, n]) =>
          `<button class="li ${s === sym ? 'on' : ''}" data-sym="${s}"><span class="li-ic ${s === sym ? 'acc' : ''}">${icon('line', 15)}</span><span class="li-m"><div class="li-t mono">${k}</div><div class="li-s">${n}</div></span></button>`).join('')}</div></div>
        <div class="card" style="--i:3"><div class="card-h"><h3>${icon('calendar', 16)} Calendar</h3><span id="mkred">${redLine()}</span></div>
          ${seg('mkimp', [['High', 'High'], ['Medium', '+ Medium'], ['All', 'All']], F.imp, 'sm')}
          <div style="margin:10px 0 4px">${chips('mkcur', CUR, F.cur, 'var(--ac)')}</div>
          <div id="mkcal">${calCard()}</div></div>
        <div class="card" style="--i:3"><div class="card-h"><h3>${icon('news', 16)} Headlines</h3></div><div class="tv" style="height:460px" id="tvnews"></div></div>
      </div></div></div>`;
  tv($('#tvtape', el), 'ticker-tape', { symbols: WL.map(([s, k]) => ({ proName: s, title: k })), showSymbolLogo: true, isTransparent: true, displayMode: 'adaptive', colorTheme: 'dark', locale: 'en' });
  chart($('#tvchart', el));
  tv($('#tvnews', el), 'timeline', { feedMode: 'all_symbols', isTransparent: true, displayMode: 'regular', width: '100%', height: '100%', colorTheme: 'dark', locale: 'en' });
  mountEv();
  stopWorld = mountWorld($('#mkw', el), { globe: !!cfg.globe });
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-sym]');
    if (b) { localStorage.setItem('mk-sym', b.dataset.sym); $$('[data-sym]', el).forEach(x => { x.classList.toggle('on', x === b); $('.li-ic', x).classList.toggle('acc', x === b); }); chart($('#tvchart', el)); }
    if (e.target.closest('#mk-rf')) refreshCal(true).then(() => refresh());
  });
  el.addEventListener('input', e => {
    if (e.target.closest('[data-seg="mkint"]')) { localStorage.setItem('mk-int', segVal(el, 'mkint')); chart($('#tvchart', el)); }
    if (e.target.closest('[data-seg="mkimp"], [data-chips="mkcur"]')) {
      F.imp = segVal(el, 'mkimp') || 'High'; F.cur = chipVals(el, 'mkcur');
      localStorage.setItem('calf', JSON.stringify(F)); refresh();
    }
  });
  iv = setInterval(() => { tickClocks(el); const r = $('#mkred', el); if (r) r.innerHTML = redLine(); }, 1000);
}
function mountEv() {
  const h = $('#tvev', root);
  if (h) tv(h, 'events', { colorTheme: 'dark', isTransparent: true, width: '100%', height: '100%', locale: 'en', importanceFilter: '0,1', countryFilter: 'us,eu,gb,jp' });
}
// Data changed (a new calendar, or a trade saved elsewhere): only the calendar list redraws; the charts stay.
function refresh() { const c = root && $('#mkcal', root); if (c) { c.innerHTML = calCard(); mountEv(); } }
function destroy() { clearInterval(iv); stopWorld?.(); stopWorld = null; root = null; }
export default { render, refresh, destroy };
