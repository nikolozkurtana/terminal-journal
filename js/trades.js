// My trades: a list with your own columns, days, months and highlights. Live / backtest / account filters, bulk edits and CSV import.
import { stats, rOf, usdOf, dirOf, stopPts, excursion, outcome, SESSIONS, minutesBetween, parseCSV, tableIn, sessionAt, chrono, ymd, money, localFrom } from './core.js';
import { S, cfg, saveCfg, saveTrades, deleteTrades, exportCSV, instruments, demoOf, sizeOf, acctName, inAcct } from './db.js';
import { $, $$, esc, fR, f$, fN, fP, fu, uv, pct, plural, tone, icon, dateLabel, seg, segVal, chips, chipVals, tog, sheet, closeLayer, toast, num, uid, spark } from './ui.js';
import { tradeItem, acctOptions } from './parts.js';

const F = { q: '', res: 'All', session: '', setup: '', mistake: '', month: '', broken: false, test: 'live', acct: '', sort: 'date', dir: -1, limit: 100, days: 30 };
const VIEWS = [['list', 'List', 'list'], ['days', 'Days', 'calendar'], ['months', 'Months', 'grid'], ['hl', 'Highlights', 'star']];
let view = localStorage.getItem('tr-view') || 'list', sel = null, root = null;
const segT = (...a) => seg(...a).replace('data-seg=', 'data-toggle data-seg=');
const sum = a => a.reduce((x, y) => x + y, 0);
const tot = ts => sum(ts.map(uv).filter(v => v != null));
const acctId = t => (t.test === 'back' ? demoOf(t).id : t.acct || '-');
// Accounts to filter by, matching the Live / Backtest / All switch.
const acctFilter = () => {
  const xs = [...(F.test !== 'back' && cfg.props.length ? [['-', 'Personal'], ...cfg.props.map(p => [p.id, p.name])] : []), ...(F.test !== 'live' && cfg.demos.length > 1 ? cfg.demos.map(d => [d.id, d.name]) : [])];
  return xs.length ? `<select class="inp sm" id="tacct" aria-label="Account" style="width:auto"><option value="">All accounts</option>${xs.map(([k, l]) => `<option value="${esc(k)}" ${F.acct === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>` : '';
};
const ck = on => `<span class="cbx">${on ? icon('check', 11, 3) : ''}</span>`;
const SEP = '<span style="width:1px;background:var(--b2);margin:4px;flex:none"></span>';

// [label, cell, td class, sort key]
const COLS = {
  time: ['Time', t => esc(t.time || ''), 'm t3'],
  inst: ['Inst', t => esc(t.instrument || ''), 'm'],
  dir: ['Dir', t => { const d = dirOf(t); return d ? `<span class="dirtag ${d > 0 ? 'l' : 's'}">${d > 0 ? 'LONG' : 'SHORT'}</span>` : ''; }],
  session: ['Session', t => esc(t.session || ''), 't2'],
  setup: ['Setup', t => esc(t.setup || '—'), 'setup', 'setup'],
  grade: ['Grade', t => esc(t.grade || ''), 'm'],
  entry: ['Entry', t => fN(t.entry), 'm r t2'],
  stop: ['Stop', t => fN(t.stop), 'm r t2'],
  target: ['Target', t => fN(t.target), 'm r t2'],
  exit: ['Exit', t => fN(t.exit), 'm r t2'],
  size: ['Size', t => t.contracts ?? '', 'm r t2'],
  mfe: ['Best R', t => { const x = excursion(t).mfe; return x == null ? '' : '+' + fN(x, 2); }, 'm r t2'],
  mae: ['Worst R', t => { const x = excursion(t).mae; return x == null ? '' : '−' + fN(x, 2); }, 'm r t2'],
  held: ['Held', t => { const m = minutesBetween(t.time, t.timeOut); return m == null ? '' : m + 'm'; }, 'm r t3'],
  r: ['R', t => { const r = rOf(t); return `<span class="${tone(r)}">${r == null ? 'open' : fR(r)}</span>`; }, 'm r', 'r'],
  usd: ['P&amp;L', t => `<span class="${tone(usdOf(t))}">${f$(usdOf(t))}</span>`, 'm r', 'usd'],
  pct: ['% of acct', t => { const u = usdOf(t), size = sizeOf(t); return u != null && size ? `<span class="${tone(u)}">${fP((u / size) * 100)}</span>` : '—'; }, 'm r', 'usd'],
  conf: ['Confidence', t => t.conf || '', 'm r t2'],
  model: ['Model', t => (t.model || []).length || '', 'm r t2'],
  feel: ['Feelings', t => esc((t.emotions || []).join(', ')), 'setup t2'],
  mistakes: ['Mistakes', t => esc((t.mistakes || []).join(', ')), 'setup t2'],
  acct: ['Account', t => esc(acctName(t)), 't2'],
  rules: ['Rules', t => (t.rules === false ? `<span class="dn" data-tip="${esc((t.mistakes || []).join(', ') || 'Rule broken')}">✕</span>` : '<span class="up">✓</span>')],
  img: ['Charts', t => (t.imgIds?.length ? icon('image', 14) : ''), 't3'],
};

function filtered() {
  const q = F.q.toLowerCase();
  const ts = S.trades.filter(t => {
    if (F.test !== 'all' && (t.test === 'back') !== (F.test === 'back')) return false;
    if (F.acct && acctId(t) !== F.acct) return false;
    if (F.month && !t.date.startsWith(F.month)) return false;
    if (F.setup && (t.setup || '—') !== F.setup) return false; // '—' is how group() names "none"
    if (F.session && (t.session || '—') !== F.session) return false;
    if (F.mistake && !(t.mistakes || []).includes(F.mistake)) return false;
    if (F.broken && t.rules !== false) return false;
    if (F.res !== 'All' && { Wins: 'win', Losses: 'loss', BE: 'be', Open: 'open' }[F.res] !== outcome(rOf(t))) return false;
    if (q && ![t.setup, t.instrument, t.session, t.notes, t.why, t.date, t.grade, acctName(t), ...(t.mistakes || []), ...(t.model || []), ...(t.emotions || [])].join(' ').toLowerCase().includes(q)) return false;
    return true;
  });
  const key = { date: t => t.date + (t.time || ''), r: t => rOf(t) ?? -1e9, usd: t => usdOf(t) ?? -1e9, setup: t => (t.setup || '').toLowerCase() }[F.sort];
  return ts.sort((a, b) => { const x = key(a), y = key(b); return (x > y ? 1 : x < y ? -1 : 0) * F.dir; });
}

// =================== views ===================
function listView(ts) {
  const shown = ts.slice(0, F.limit), cols = cfg.cols.filter(k => COLS[k]);
  const th = (sk, l, cls = '') => `<th class="${cls}" ${sk ? `data-sort="${sk}"` : 'style="cursor:default"'}>${l}${sk && F.sort === sk ? (F.dir > 0 ? ' ↑' : ' ↓') : ''}</th>`;
  return `<div class="card only-d" style="padding:6px 10px"><div class="tblw"><table class="tbl"><thead><tr>
      ${sel ? `<th class="cb" data-all aria-label="Select all shown">${ck(shown.length && shown.every(t => sel.has(t.id)))}</th>` : ''}${th('date', 'Date')}
      ${cols.map(k => th(COLS[k][3], COLS[k][0], /\br\b/.test(COLS[k][2] || '') ? 'r' : '')).join('')}</tr></thead><tbody>
      ${shown.map(t => `<tr data-act="trade" data-id="${esc(t.id)}" class="${sel?.has(t.id) ? 'sel' : ''}">${sel ? `<td class="cb">${ck(sel.has(t.id))}</td>` : ''}
        <td class="m">${dateLabel(t.date, { day: '2-digit', month: 'short', year: '2-digit' })}${t.test === 'back' ? ' <span class="bt">BT</span>' : ''}</td>
        ${cols.map(k => `<td class="${COLS[k][2] || ''}">${COLS[k][1](t)}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div></div>
    <div class="card only-m" style="padding:4px 16px">${shown.map(t => (sel ? tradeItem(t).replace('class="li"', `class="li${sel.has(t.id) ? ' sel' : ''}"`) : tradeItem(t))).join('')}</div>
    ${ts.length > F.limit ? `<button class="btn wide" style="margin-top:12px" data-more>Show ${Math.min(100, ts.length - F.limit)} more</button>` : ''}`;
}

function daysView(ts) {
  const by = new Map();
  for (const t of ts.slice().sort(chrono).reverse()) { if (!by.has(t.date)) by.set(t.date, []); by.get(t.date).push(t); }
  return `<div style="display:grid;gap:12px">${[...by].slice(0, F.days).map(([d, dts]) => {
    const vals = dts.slice().reverse().map(uv).filter(v => v != null), v = sum(vals), s = stats(dts), j = S.days[d];
    let cum = 0;
    const line = [0, ...vals.map(x => (cum += x))];
    return `<div class="card"><div class="card-h" style="align-items:center"><div><h3>${dateLabel(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h3>
        <p style="margin-left:0">${dts.length} trade${dts.length > 1 ? 's' : ''}${s.win == null ? '' : ' · ' + pct(s.win) + ' win'}${j?.bias ? ' · ' + esc(j.bias) : ''}${j?.grade ? ' · day graded ' + esc(j.grade) : ''}</p></div>
        <div style="display:flex;align-items:center;gap:12px">${vals.length > 1 ? `<span class="dspark">${spark(line, v >= 0 ? 'var(--green)' : 'var(--red)')}</span>` : ''}
          <b class="mono ${tone(v)}" style="font-size:17px">${vals.length ? fu(v) : '—'}</b>
          <button class="btn sm ghost icon" data-go="journal/${d}" aria-label="Open this day in the journal" data-tip="Open day">${icon('journal', 15)}</button></div></div>
      ${dts.map(t => tradeItem(t, { date: false })).join('')}</div>`;
  }).join('')}</div>${by.size > F.days ? '<button class="btn wide" style="margin-top:12px" data-moredays>Show more days</button>' : ''}`;
}

function monthsView(ts) {
  const by = new Map();
  for (const t of ts) { const k = t.date.slice(0, 7); if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
  return `<div class="mgrid">${[...by].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([k, mts]) => {
    const [y, m] = k.split('-').map(Number), first = new Date(y, m - 1, 1), dim = new Date(y, m, 0).getDate();
    const dv = new Map(), n = new Map();
    for (const t of mts) { n.set(t.date, (n.get(t.date) || 0) + 1); const v = uv(t); if (v != null) dv.set(t.date, (dv.get(t.date) || 0) + v); }
    const v = sum([...dv.values()]), s = stats(mts), mx = Math.max(1e-9, ...[...dv.values()].map(Math.abs));
    const cells = '<i class="e"></i>'.repeat((first.getDay() + 6) % 7) + [...Array(dim)].map((_, i) => {
      const d = `${k}-${String(i + 1).padStart(2, '0')}`, x = dv.get(d);
      return `<i class="${x > 0 ? 'g' : x < 0 ? 'r' : ''}" ${x ? `style="opacity:${(0.35 + 0.65 * Math.abs(x) / mx).toFixed(2)}"` : ''} ${n.has(d) ? `data-tip="${dateLabel(d)} · ${x == null ? 'open' : fu(x)} · ${n.get(d)} trade${n.get(d) > 1 ? 's' : ''}"` : ''}></i>`;
    }).join('');
    return `<button class="card" data-month="${k}" style="text-align:left"><div class="card-h" style="margin-bottom:6px"><div><h3>${first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h3>
        <p style="margin-left:0">${plural(mts.length, 'trade')} · ${pct(s.win)} win · ${[...dv.values()].filter(x => x > 0).length}/${dv.size} green days</p></div><b class="mono ${tone(v)}" style="font-size:17px">${fu(v)}</b></div>
      <div class="mcal">${cells}</div></button>`;
  }).join('')}</div>`;
}

function hlView(ts) {
  const c = ts.filter(t => uv(t) != null).sort(chrono);
  if (!c.length) return '<div class="card"><p class="empty">Highlights show up once these trades have results.</p></div>';
  const best = c.reduce((a, b) => (uv(b) > uv(a) ? b : a)), worst = c.reduce((a, b) => (uv(b) < uv(a) ? b : a));
  const days = new Map();
  for (const t of c) days.set(t.date, (days.get(t.date) || 0) + uv(t));
  const dl = [...days], bd = dl.reduce((a, b) => (b[1] > a[1] ? b : a)), wd = dl.reduce((a, b) => (b[1] < a[1] ? b : a));
  let ws = 0, ls = 0, cw = 0, cl = 0, we = '', le = '', clean = 0, cc = 0;
  for (const t of c) {
    const o = outcome(rOf(t));
    if (o === 'win') { cw++; cl = 0; if (cw > ws) { ws = cw; we = t.date; } } else if (o === 'loss') { cl++; cw = 0; if (cl > ls) { ls = cl; le = t.date; } }
    cc = t.rules === false ? 0 : cc + 1; clean = Math.max(clean, cc);
  }
  const top = f => {
    const m = new Map();
    for (const t of c) { const k = f(t); if (!k) continue; const x = m.get(k) || { k, n: 0, v: 0 }; x.n++; x.v += uv(t); m.set(k, x); }
    return [...m.values()].filter(x => x.n >= 2).sort((a, b) => b.v - a.v)[0];
  };
  const setup = top(t => t.setup), ses = top(t => t.session), wday = top(t => dateLabel(t.date, { weekday: 'long' }));
  const mm = new Map();
  for (const t of c) for (const k of t.mistakes || []) { const x = mm.get(k) || { k, n: 0, v: 0 }; x.n++; x.v += uv(t); mm.set(k, x); }
  const mis = [...mm.values()].sort((a, b) => b.n - a.n)[0];
  const hold = o => { const a = c.filter(t => outcome(rOf(t)) === o).map(t => minutesBetween(t.time, t.timeOut)).filter(x => x != null); return a.length ? Math.round(sum(a) / a.length) + 'm' : '—'; };
  const card = (label, val, sub, attrs = '', cls = '', text = false) => `<button class="card" ${attrs}><small>${label}</small><b class="${cls}" ${text ? 'style="font-size:18px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"' : ''}>${val}</b><small>${sub}</small></button>`;
  const long = d => dateLabel(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  return `<div class="hl">${[
    card('Best trade', fu(uv(best)), `${esc(best.setup || 'No setup')} · ${long(best.date)}`, `data-act="trade" data-id="${esc(best.id)}"`, tone(uv(best))),
    card('Worst trade', fu(uv(worst)), `${esc(worst.setup || 'No setup')} · ${long(worst.date)}`, `data-act="trade" data-id="${esc(worst.id)}"`, tone(uv(worst))),
    card('Best day', fu(bd[1]), long(bd[0]), `data-go="journal/${bd[0]}"`, tone(bd[1])),
    card('Worst day', fu(wd[1]), long(wd[0]), `data-go="journal/${wd[0]}"`, tone(wd[1])),
    card('Longest win streak', `${ws}`, ws ? `trades in a row, ending ${long(we)}` : 'no wins yet', '', ws ? 'up' : ''),
    card('Longest losing streak', `${ls}`, ls ? `trades in a row, ending ${long(le)}` : 'no losses yet', '', ls ? 'dn' : ''),
    card('Cleanest run', `${clean}`, 'trades in a row with every rule kept'),
    setup && card('Best setup', esc(setup.k), `${fu(setup.v)} over ${plural(setup.n, 'trade')}`, `data-hset="${esc(setup.k)}"`, '', true),
    ses && card('Best session', esc(ses.k), `${fu(ses.v)} over ${plural(ses.n, 'trade')}`, `data-hses="${esc(ses.k)}"`, '', true),
    wday && card('Best weekday', wday.k, `${fu(wday.v)} over ${plural(wday.n, 'trade')}`, '', '', true),
    mis && card('Most common mistake', esc(mis.k), `${mis.n}× · those trades made ${fu(mis.v)}`, `data-hmis="${esc(mis.k)}"`, 'dn', true),
    card('Time in trade', `${hold('win')} / ${hold('loss')}`, 'average hold on wins / losses', '', '', true),
  ].filter(Boolean).join('')}</div>`;
}

// =================== page ===================
function frame() {
  const setups = [...new Set(S.trades.map(t => t.setup).filter(Boolean))], live = S.trades.filter(t => t.test !== 'back'), nb = S.trades.length - live.length;
  root.innerHTML = `<div class="pg">
    <header class="ph"><div><h1>My trades</h1><p>${live.length} live${nb ? ` · ${nb} backtest` : ''}${live.length ? ' · since ' + dateLabel(live.at(-1).date, { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</p></div>
      <div class="ph-r"><button class="btn only-d" data-act="import" data-tip="A CSV, or the report MT4 / MT5 saves">${icon('upload', 15)} Import</button><button class="btn only-d" data-csv>${icon('download', 15)} CSV</button>
        <button class="btn ac" data-act="new-trade">${icon('plus', 15)} Log trade</button></div></header>
    <div class="fbar">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <div class="search" style="flex:1;min-width:200px">${icon('search', 16)}<input class="inp" id="tq" type="search" placeholder="Search setup, notes, mistakes, feelings, date…" value="${esc(F.q)}" aria-label="Search trades"></div>
        <div class="seg sm" data-seg="tview" role="radiogroup" style="flex:none">${VIEWS.map(([k, l, ic]) => `<button type="button" role="radio" aria-checked="${k === view}" class="${k === view ? 'on' : ''}" data-v="${k}" aria-label="${l}">${icon(ic, 14)}<span class="only-d">${l}</span></button>`).join('')}</div>
        <div style="flex:none">${seg('ttest', [['live', 'Live'], ['back', 'Backtest'], ['all', 'All']], F.test, 'sm')}</div>
        <div style="flex:none" id="tacw">${acctFilter()}</div>
      </div>
      <div class="chips scroll" id="trf">
        ${['All', 'Wins', 'Losses', 'BE', 'Open'].map(x => `<button class="chip" data-res="${x}">${x}</button>`).join('')}${SEP}
        ${SESSIONS.map(x => `<button class="chip" style="--c:var(--blue)" data-ses="${x}">${x}</button>`).join('')}${SEP}
        <button class="chip" style="--c:var(--red)" data-broken>Rules broken</button>
        ${setups.map(x => `<button class="chip" style="--c:var(--green)" data-setup="${esc(x)}">${esc(x)}</button>`).join('')}
      </div>
      <div id="tact"></div>
    </div>
    <div id="tbulk"></div><div class="sumline" id="tsum"></div><div id="tl"></div></div>`;
}

function paint() {
  if (!root) return;
  const ts = filtered(), s = stats(ts), v = tot(ts);
  $$('#trf .chip', root).forEach(c => c.classList.toggle('on',
    c.dataset.res ? F.res === c.dataset.res : c.dataset.ses ? F.session === c.dataset.ses : c.dataset.broken !== undefined ? F.broken : F.setup === c.dataset.setup));
  const shown = (k, v) => $$(`#trf [data-${k}]`, root).some(c => c.dataset[k] === v), none = v => (v === '—' ? 'none' : esc(v));
  const act = [F.mistake && `<button class="chip on" style="--c:var(--red)" data-clr="mistake">Mistake: ${esc(F.mistake)} <span class="chip-x">×</span></button>`,
    F.setup && !shown('setup', F.setup) && `<button class="chip on" style="--c:var(--green)" data-clr="setup">Setup: ${none(F.setup)} <span class="chip-x">×</span></button>`,
    F.session && !shown('ses', F.session) && `<button class="chip on" style="--c:var(--blue)" data-clr="session">Session: ${none(F.session)} <span class="chip-x">×</span></button>`,
    F.month && `<button class="chip on" style="--c:var(--violet)" data-clr="month">${dateLabel(F.month + '-01', { month: 'long', year: 'numeric' })} <span class="chip-x">×</span></button>`].filter(Boolean).join('');
  $('#tact', root).innerHTML = act ? `<div class="chips">${act}</div>` : '';
  $('#tbulk', root).innerHTML = !sel ? '' : `<div class="bulk"><b>${sel.size} selected</b>
    <button class="btn sm ghost" data-b="all">Select all ${ts.length}</button>
    <button class="btn sm" data-b="edit" ${sel.size ? '' : 'disabled'}>${icon('edit', 14)} Edit</button><button class="btn sm" data-b="csv" ${sel.size ? '' : 'disabled'}>${icon('download', 14)} CSV</button>
    <button class="btn sm danger" data-b="del" ${sel.size ? '' : 'disabled'}>${icon('trash', 14)} Delete</button><button class="btn sm ac" data-b="done">Done</button></div>`;
  $('#tsum', root).innerHTML = (ts.length ? `<span>${plural(ts.length, 'trade')}</span><span class="${tone(v)}">${fu(v)}</span>${cfg.unit === '$' ? `<span class="${tone(s.totR)}">${fR(s.totR)}</span>` : `<span class="${tone(s.usd)}">${f$(s.usd)}</span>`}
      <span>${pct(s.win)} win</span><span>PF ${fN(s.pf)}</span><span>avg ${fR(s.avgR)}</span>` : '')
    + (view === 'list' ? `<span style="margin-left:auto;display:flex;gap:6px">${sel || !ts.length ? '' : `<button class="btn sm ghost" data-b="select">${icon('check', 14)} Select</button>`}<button class="btn sm ghost only-d" data-cols>${icon('columns', 14)} Columns</button></span>` : '');
  $('#tl', root).innerHTML = !ts.length ? `<div class="card"><p class="empty">${S.trades.length ? 'No trades match these filters.' : 'No trades yet. Log your first one, or bring your history in from your broker’s CSV.'}</p>
      ${S.trades.length ? '' : `<div style="display:flex;gap:8px;margin-top:12px"><button class="btn ac" data-act="new-trade">${icon('plus', 15)} Log a trade</button><button class="btn" data-act="import" data-tip="A CSV, or the report MT4 / MT5 saves">${icon('upload', 15)} Import trades</button></div>`}</div>`
    : view === 'days' ? daysView(ts) : view === 'months' ? monthsView(ts) : view === 'hl' ? hlView(ts) : listView(ts);
}

const setView = v => {
  view = VIEWS.some(x => x[0] === v) ? v : 'list'; localStorage.setItem('tr-view', view);
  if (view !== 'list') sel = null;
  $$('[data-seg="tview"] button', root).forEach(b => { b.classList.toggle('on', b.dataset.v === view); b.setAttribute('aria-checked', b.dataset.v === view); });
  paint();
};

function onInput(e) {
  const el = e.target, g = el.closest?.('[data-seg]');
  if (el.id === 'tq') { F.q = el.value.trim(); F.limit = 100; return paint(); }
  if (el.id === 'tacct') { F.acct = el.value; return paint(); }
  if (g?.dataset.seg === 'tview') return setView(segVal(root, 'tview'));
  if (g?.dataset.seg === 'ttest') { F.test = segVal(root, 'ttest') || 'live'; F.acct = ''; F.limit = 100; $('#tacw', root).innerHTML = acctFilter(); return paint(); }
}

async function onClick(e) {
  // While selecting, a row toggles instead of opening the trade.
  const row = sel && e.target.closest('#tl [data-id]');
  if (row) { e.preventDefault(); e.stopPropagation(); const id = row.dataset.id; sel.has(id) ? sel.delete(id) : sel.add(id); return paint(); }
  const b = e.target.closest('[data-res],[data-ses],[data-broken],[data-setup],[data-clr],[data-sort],[data-more],[data-moredays],[data-csv],[data-b],[data-all],[data-cols],[data-month],[data-hset],[data-hses],[data-hmis]');
  if (!b) return;
  const d = b.dataset;
  if (d.csv !== undefined) return exportCSV(filtered(), F.test === 'back' ? 'backtests' : 'trades');
  if (d.more !== undefined) { F.limit += 100; return paint(); }
  if (d.moredays !== undefined) { F.days += 30; return paint(); }
  if (d.sort) { F.dir = F.sort === d.sort ? -F.dir : -1; F.sort = d.sort; return paint(); }
  if (d.cols !== undefined) return chooseCols();
  if (d.b) return bulk(d.b);
  if (d.all !== undefined) { const shown = filtered().slice(0, F.limit), on = shown.every(t => sel.has(t.id)); shown.forEach(t => (on ? sel.delete(t.id) : sel.add(t.id))); return paint(); }
  if (d.month) { F.month = d.month; F.days = 30; return setView('days'); }
  if (d.hset || d.hses || d.hmis) { if (d.hset) F.setup = d.hset; if (d.hses) F.session = d.hses; if (d.hmis) F.mistake = d.hmis; F.limit = 100; return setView('list'); }
  if (d.res) F.res = d.res;
  else if (d.ses) F.session = F.session === d.ses ? '' : d.ses;
  else if (d.broken !== undefined) F.broken = !F.broken;
  else if (d.setup !== undefined) F.setup = F.setup === d.setup ? '' : d.setup;
  else if (d.clr) F[d.clr] = '';
  F.limit = 100; F.days = 30; paint();
}

// =================== bulk ===================
async function bulk(a) {
  if (a === 'select') { sel = new Set(); return paint(); }
  if (a === 'done') { sel = null; return paint(); }
  if (a === 'all') { filtered().forEach(t => sel.add(t.id)); return paint(); }
  const ids = [...sel];
  if (!ids.length) return;
  if (a === 'csv') return exportCSV(S.trades.filter(t => sel.has(t.id)), 'selection');
  if (a === 'edit') return bulkEdit(ids);
  if (a === 'del') {
    if (!confirm(`Delete ${ids.length} trade${ids.length > 1 ? 's' : ''} and their charts?`)) return;
    try { const undo = await deleteTrades(ids); sel = new Set(); paint(); toast(`${ids.length} deleted`, { action: 'Undo', onAction: () => undo?.() }); }
    catch (err) { toast('Delete failed: ' + err.message, { err: true }); }
  }
}

function bulkEdit(ids) {
  const setups = [...new Set([...cfg.setups, ...S.trades.map(t => t.setup)].filter(Boolean))];
  const { body } = sheet(`<div class="sheet-h"><button class="btn sm" data-close>Cancel</button><b>Edit ${ids.length} trade${ids.length > 1 ? 's' : ''}</b><button class="btn sm ac" id="ba">Apply</button></div>
    <div class="sheet-b"><p class="hint" style="margin:0 0 14px">Only what you set here changes. Everything else stays as it is.</p>
      <label class="fld"><span>Setup</span><input class="inp" id="bs" list="dl-bs" placeholder="Leave empty to keep"></label><datalist id="dl-bs">${setups.map(s => `<option value="${esc(s)}"></option>`).join('')}</datalist>
      <div class="fld"><span>Grade</span>${segT('bg', ['A+', 'A', 'B', 'C'], '', 'sm')}</div>
      <div class="fld"><span>Session</span>${segT('bses', SESSIONS, '', 'sm')}</div>
      <div class="fld"><span>Rules</span>${segT('br', [['kept', 'Followed'], ['broken', 'Broken']], '', 'sm')}</div>
      <label class="fld"><span>Account</span><select class="inp" id="bac"><option value="~">Keep as is</option>${acctOptions('~', cfg.props.filter(p => p.status !== 'archived'))}</select></label>
      <div class="fld"><span>Add mistakes</span>${chips('bm', cfg.mistakes, [], 'var(--red)')}</div></div>`, { cls: 'narrow' });
  let busy = false; // a double click would save twice and close two layers
  $('#ba', body).onclick = async () => {
    if (busy) return;
    const p = {}, setup = $('#bs', body).value.trim(), add = chipVals(body, 'bm'), ac = $('#bac', body).value;
    if (setup) p.setup = setup.slice(0, 80);
    if (segVal(body, 'bg')) p.grade = segVal(body, 'bg');
    if (segVal(body, 'bses')) p.session = segVal(body, 'bses');
    if (segVal(body, 'br')) p.rules = segVal(body, 'br') === 'kept';
    if (ac !== '~') Object.assign(p, inAcct(ac));
    if (!Object.keys(p).length && !add.length) return closeLayer();
    const before = S.trades.filter(t => ids.includes(t.id)).map(t => structuredClone(t));
    const list = before.map(t => ({ ...structuredClone(t), ...p, ...(add.length ? { mistakes: [...new Set([...(t.mistakes || []), ...add])], rules: p.rules ?? false } : {}) }));
    busy = true;
    try { await saveTrades(list); } catch (err) { busy = false; return toast('Save failed: ' + err.message, { err: true }); }
    if (p.setup && !cfg.setups.includes(p.setup)) { cfg.setups.push(p.setup); saveCfg(); }
    await closeLayer();
    toast(`${list.length} trade${list.length > 1 ? 's' : ''} updated`, { action: 'Undo', onAction: () => saveTrades(before) });
  };
}

function chooseCols() {
  const { body } = sheet(`<div class="sheet-h"><b>Columns</b><button class="btn sm" data-close>Done</button></div><div class="sheet-b">
    <p class="hint" style="margin:0 0 8px">Pick what the table shows. Date is always there.</p>
    ${Object.entries(COLS).map(([k, [l]]) => `<div class="tog-r"><span>${l}</span>${tog('col-' + k, cfg.cols.includes(k))}</div>`).join('')}</div>`, { cls: 'narrow' });
  body.addEventListener('click', e => {
    const tg = e.target.closest('[data-tog]');
    if (!tg) return;
    const k = tg.dataset.tog.slice(4), on = !tg.classList.contains('on'); // the shared handler flips .on after this runs
    cfg.cols = Object.keys(COLS).filter(x => (x === k ? on : cfg.cols.includes(x)));
    saveCfg(); paint();
  });
}

// =================== CSV import ===================
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const pad = n => String(n).padStart(2, '0');
// Header names each field is guessed from, best first. "price@2" is the second column called Price (MT5 repeats Time and Price).
const FIELDS = [
  ['date', 'Date', 'date opendate entrydate tradedate day opened openedat openat createdat datetime opentime entrytime time'],
  ['time', 'Entry time', 'entrytime opentime timeopen time'],
  ['timeOut', 'Exit time', 'exittime closetime timeclose closedate exitdate closed closedat closeat time@2'],
  ['instrument', 'Instrument', 'symbol instrument ticker market contract asset product item'],
  ['side', 'Side · buy or sell', 'side direction buysell action marketpos longshort type'],
  ['entry', 'Entry price', 'entry entryprice openprice priceopen avgentry avgentryprice buyprice avgprice price'],
  ['exit', 'Exit price', 'exit exitprice closeprice priceclose avgexit avgexitprice sellprice price@2'],
  ['hi', 'Highest price', 'high highest highprice maxprice'],
  ['lo', 'Lowest price', 'low lowest lowprice minprice'],
  ['stop', 'Stop', 'stop stoploss sl'],
  ['target', 'Target', 'target takeprofit tp'],
  ['contracts', 'Contracts', 'contracts qty quantity filledqty size volume lots lot'],
  ['pnl', 'P&amp;L $', 'pnl netpnl netpl realizedpnl realizedpl profit netprofit pl profitloss result'],
  ['fees', 'Fees $', 'fees fee commission commissions'],
  ['setup', 'Setup', 'setup strategy playbook tag'],
  ['notes', 'Notes', 'notes note comment comments description'],
].map(([k, l, a]) => [k, l, a.split(' ')]);

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const okDate = (y, m, d) => { const x = new Date(y, m - 1, d); return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d ? ymd(x) : ''; };
// A timestamp with a zone ("…T14:30:00Z") is converted to local time; anything else is taken as local already.
const zoned = s => (/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:?\d\d)$/.test(s) ? new Date(s) : null);
function parseDate(s, dmy) {
  const z = zoned(s);
  if (z && !isNaN(z)) return ymd(z);
  let m = s.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if (m) return okDate(+m[1], +m[2], +m[3]);
  // 04-Mar-2025, 4 March 2025, Mar 4, 2025
  m = s.match(/\b(\d{1,2})[-\s.]*([a-z]{3})[a-z]*\.?[-\s.,]*(\d{4})\b/i) || s.match(/\b([a-z]{3})[a-z]*\.?\s*(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})\b/i);
  const [d, mo] = !m ? [] : /\d/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]], mi = m ? MON.indexOf(mo.toLowerCase()) : -1;
  if (mi >= 0) return okDate(+m[3], mi + 1, +d);
  m = s.match(/(\d{1,2})[-./](\d{1,2})[-./](\d{2,4})/);
  if (!m) return '';
  const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
  return dmy ? okDate(y, +m[2], +m[1]) : okDate(y, +m[1], +m[2]);
}
function hm(s) {
  const z = zoned(s);
  if (z && !isNaN(z)) return `${pad(z.getHours())}:${pad(z.getMinutes())}`;
  const m = String(s || '').match(/(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*([ap]\.?m\.?)?/i);
  if (!m) return '';
  let h = +m[1];
  if (m[3]) { const pm = /p/i.test(m[3]); h = h === 12 ? (pm ? 12 : 0) : pm ? h + 12 : h; }
  return h < 24 && +m[2] < 60 ? `${pad(h)}:${m[2]}` : '';
}
// MetaTrader saves its report as a UTF-16 web page; everything else is CSV.
async function readRows(file) {
  const b = new Uint8Array(await file.arrayBuffer()), text = new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : 'utf-8').decode(b);
  const rows = !/^\s*<(!doctype|html|table)/i.test(text) ? parseCSV(text)
    : [...new DOMParser().parseFromString(text, 'text/html').querySelectorAll('tr')].map(r => [...r.cells].filter(c => !c.classList.contains('hidden')).map(c => c.textContent.trim())).filter(r => r.length);
  const known = new Set(FIELDS.flatMap(f => f[2].map(a => a.split('@')[0])));
  return legs(tableIn(rows, c => known.has(norm(c))));
}
// Exports with a buy leg and a sell leg per round trip (Tradovate style) become entry / exit / side columns.
function legs(rows) {
  const h = rows[0].map(norm), [bp, sp, bt, st] = ['buyprice', 'sellprice', 'boughttimestamp', 'soldtimestamp'].map(k => h.indexOf(k));
  if ([bp, sp, bt, st].some(i => i < 0)) return rows;
  return [['Date', 'Exit time', 'Side', 'Entry price', 'Exit price', ...rows[0]], ...rows.slice(1).map(r => {
    const long = new Date(r[bt]) <= new Date(r[st]);
    return [long ? r[bt] : r[st], long ? r[st] : r[bt], long ? 'Long' : 'Short', long ? r[bp] : r[sp], long ? r[sp] : r[bp], ...r];
  })];
}
// Each backtesting account is its own book: the same trade may sit in two of them, or live too.
const dupKey = t => [t.test === 'back' ? demoOf(t).id : '', t.date, t.time, t.instrument, t.entry, t.exit].join('|');

export function importCSV(acct = '') {
  const inp = Object.assign(document.createElement('input'), { type: 'file', accept: '.csv,.txt,.htm,.html,text/csv,text/plain,text/html' });
  inp.onchange = async () => {
    const file = inp.files[0];
    if (!file) return;
    if (file.size > 10e6) return toast('That file is over 10 MB', { err: true });
    let rows;
    try { rows = await readRows(file); } catch { return toast('Could not read that file', { err: true }); }
    if (rows.length < 2) return toast('No rows found in that file', { err: true });
    mapSheet(rows, acct);
  };
  inp.click();
}

function mapSheet(rows, acct) {
  const head = rows[0], data = rows.slice(1, 5001), H = head.map(norm), total = rows.length - 1;
  const guess = k => {
    for (const a of FIELDS.find(f => f[0] === k)[2]) {
      const [name, nth = 1] = a.split('@');
      for (let i = 0, seen = 0; i < H.length; i++) if (H[i] === name && ++seen === +nth) return i;
    }
    return -1;
  };
  const opts = on => '<option value="-1">—</option>' + head.map((h, i) => `<option value="${i}" ${i === on ? 'selected' : ''}>${esc(h || `Column ${i + 1}`)}</option>`).join('');
  // Day-first or month-first: decided from the first date that can only be one of them.
  const dc = guess('date');
  let dmy = 'mdy';
  for (const r of dc < 0 ? [] : data) {
    const s = String(r[dc] || ''), m = !/\d{4}[-./]\d{1,2}[-./]\d{1,2}/.test(s) && s.match(/(\d{1,2})[-./](\d{1,2})[-./](\d{2,4})/);
    if (m && +m[1] > 12) { dmy = 'dmy'; break; }
    if (m && +m[2] > 12) break;
  }
  const riskFor = a => { const to = inAcct(a), bal = sizeOf(to); return String((to.test === 'live' && cfg.riskUsd) || (bal ? +((bal * (cfg.riskPct || 1)) / 100).toFixed(2) : '')); };
  let defRisk = riskFor(acct);
  const { body } = sheet(`<div class="sheet-h"><button class="btn sm" data-close>Cancel</button><b>Import trades</b><button class="btn sm ac" id="imp">Import</button></div>
    <div class="sheet-b">
      <p class="hint" style="margin:0 0 14px">${total > data.length ? `<b style="color:var(--amber)">${total} rows found; the first ${data.length} are read, so split the file to bring in the rest.</b>` : `${total} rows found.`}
        Match your file’s columns to the journal; the guesses are already filled in. Fees are taken off the P&amp;L unless that column says net.</p>
      <div class="map-cols">${FIELDS.map(([k, l]) => `<span>${l}</span><select class="inp sm" data-f="${k}" aria-label="${l}">${opts(guess(k))}</select>`).join('')}</div>
      <div class="f-sec">
        <div class="fld"><span>A date like 03/04/2025 means</span>${seg('dmy', [['mdy', 'Month first · 4 Mar'], ['dmy', 'Day first · 3 Apr']], dmy, 'sm')}</div>
        <label class="fld"><span>Times in this file are</span><select class="inp" id="itz">${[['local', 'My local time'], ['server', 'Broker server time · MT4 / MT5 (New York + 7 h)'], ['ny', 'New York time'], ['utc', 'UTC']]
          .map(([v, l]) => `<option value="${v}" ${v === (H.includes('swap') ? 'server' : 'local') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="fld"><span>Fees % per side, for rows without a fee</span><input class="inp num" id="ifee" inputmode="decimal" value="${esc(cfg.feePct ?? '')}" placeholder="e.g. 0.0025 of the trade’s size, in and out"></label>
        <div class="row2"><label class="fld"><span>Instrument if the file has none</span><select class="inp" id="idef">${instruments().map(x => `<option>${esc(x)}</option>`).join('')}</select></label>
          <label class="fld"><span>Risk $ per trade without a stop</span><input class="inp num" id="irisk" inputmode="decimal" value="${defRisk}" placeholder="needed for R"></label></div>
        <label class="fld"><span>Import into</span><select class="inp" id="iacct">${acctOptions(acct)}</select></label>
        <div class="tog-r"><span>Skip trades already in the journal</span>${tog('idup', true)}</div></div>
      <div class="f-sec"><div class="lbl">Preview</div><div id="ipv"></div></div></div>`, { cls: 'narrow' });

  const build = () => {
    const m = Object.fromEntries($$('[data-f]', body).map(s => [s.dataset.f, +s.value]));
    const dm = segVal(body, 'dmy') === 'dmy', def = $('#idef', body).value, risk = num($('#irisk', body).value), tz = $('#itz', body).value;
    const net = m.pnl >= 0 && /^net/.test(H[m.pnl]), feeR = num($('#ifee', body).value); // a net P&L column has the fees taken off already
    const book = inAcct($('#iacct', body).value);
    const keys = instruments().sort((a, b) => b.length - a.length), out = [];
    let bad = 0;
    for (const r of data) {
      const g = k => (m[k] >= 0 ? String(r[m[k]] ?? '').trim() : '');
      if (/^(balance|credit|deposit|withdraw)/i.test(g('side'))) continue; // money moved in or out, not a trade
      let date = parseDate(g('date'), dm), time = hm(g('time')) || hm(g('date')), timeOut = hm(g('timeOut'));
      if (!date) { bad++; continue; }
      const fd = date; // zoned ISO stamps are local already; everything else moves from the file's zone
      if (!zoned(g('date'))) [date, time] = localFrom(fd, time, tz);
      if (!zoned(g('timeOut'))) timeOut = localFrom(fd, timeOut, tz)[1];
      const sym = g('instrument').toUpperCase().slice(0, 20), inst = sym ? keys.find(k => sym.startsWith(k.toUpperCase())) || sym : def;
      const t = { id: uid(), date, time, timeOut, instrument: inst, session: sessionAt(date, time), setup: g('setup').slice(0, 80), grade: '', bias: '',
        entry: money(g('entry')), stop: money(g('stop')), target: money(g('target')), exit: money(g('exit')), hi: money(g('hi')), lo: money(g('lo')), contracts: money(g('contracts')), pv: cfg.pv[inst] ?? null,
        fees: null, risk: null, pnl: null, rules: true, model: [], mistakes: [], emotions: [], notes: g('notes').slice(0, 5000), imgIds: [], ...book, exec: {}, why: '', htf: '', ltf: '' };
      if (t.contracts != null) t.contracts = Math.abs(t.contracts);
      // Buy, B, BOT, Long / Sell, S, SLD, Short; an order type such as Limit or Stop says nothing about direction
      const fees = money(g('fees')), pnl = money(g('pnl')), sd = g('side'), side = /^(b(uy|ot|ought)?|l(ong)?)\b/i.test(sd) ? 1 : /^s(ell|old|ld|hort)?\b/i.test(sd) ? -1 : 0;
      if (fees) t.fees = Math.abs(fees);
      else if (feeR > 0 && !net && t.entry != null && t.contracts > 0) t.fees = +((feeR / 100) * t.contracts * (t.pv || 1) * (t.entry + (t.exit ?? t.entry))).toFixed(2); // charged on the way in and out
      if (side) t.side = side; // direction when there's no stop; without a P&L column, usdOf prices the trade from it
      if (pnl != null) t.pnl = +(pnl - (net ? 0 : t.fees || 0)).toFixed(2);
      if (!stopPts(t) && risk > 0) t.risk = risk;
      out.push(t);
    }
    const seen = new Set(S.trades.map(dupKey)), skip = $('[data-tog="idup"]', body).classList.contains('on');
    const list = skip ? out.filter(t => !seen.has(dupKey(t))) : out;
    return { list, bad, dupes: out.length - list.length };
  };
  const preview = () => {
    const { list, bad, dupes } = build();
    $('#ipv', body).innerHTML = (list.length ? list.slice(0, 5).map(t => `<div class="kvl" style="padding:5px 0"><span>${esc(dateLabel(t.date))}${t.time ? ' ' + esc(t.time) : ''} · ${esc(t.instrument || '—')}</span>
        <b><span class="${tone(usdOf(t))}">${f$(usdOf(t))}</span> · <span class="${tone(rOf(t))}">${rOf(t) == null ? 'no R' : fR(rOf(t))}</span></b></div>`).join('') : `<p class="empty">${dupes ? 'Everything in this file is already in the journal.' : 'No rows can be read with these columns yet. Start with the date column.'}</p>`)
      + `<p class="hint">${list.length} to import${list.length ? ` · net ${f$(list.reduce((a, t) => a + (usdOf(t) || 0), 0))}${list.some(t => t.fees) ? ` after ${f$(list.reduce((a, t) => a + (t.fees || 0), 0), false)} fees` : ''}` : ''}${dupes ? ` · ${dupes} already in the journal` : ''}${bad ? ` · ${bad} rows without a readable date` : ''}${list.some(t => rOf(t) == null) ? ' · rows without R need a stop column or a risk $' : ''}</p>`;
  };
  $('#iacct', body).addEventListener('input', e => { const r = $('#irisk', body), v = riskFor(e.target.value); if (r.value === defRisk) r.value = v; defRisk = v; }); // the default follows the account until you type your own
  body.addEventListener('input', preview);
  let busy = false; // a double click would import twice
  $('#imp', body).onclick = async () => {
    if (busy) return;
    const { list, dupes } = build();
    if (!list.length) return toast(dupes ? 'Every row is already in the journal' : 'Nothing to import yet', { err: true });
    busy = true;
    try { await saveTrades(list); } catch (err) { busy = false; return toast('Import failed: ' + err.message, { err: true }); }
    cfg.feePct = $('#ifee', body).value.trim(); saveCfg(); // the same broker next time
    await closeLayer();
    const ids = list.map(t => t.id);
    toast(`Imported ${list.length} trade${list.length > 1 ? 's' : ''}`, { action: 'Undo', onAction: () => deleteTrades(ids) });
  };
  preview();
}

export default {
  render(el, params) {
    root = el; sel = null;
    if (['setup', 'mistake', 'session', 'month', 'acct'].some(k => params[k] !== undefined)) { // links come from live stats, or from a backtesting account (acct)
      Object.assign(F, { test: params.acct ? 'back' : 'live', acct: cfg.demos.length > 1 && params.acct || '', setup: params.setup || '', mistake: params.mistake || '', session: params.session || '', month: /^\d{4}-\d\d$/.test(params.month || '') ? params.month : '', res: 'All', broken: false, q: '', limit: 100, days: 30 });
      view = F.month ? 'days' : 'list';
      history.replaceState(history.state, '', '#/trades'); // used once: a later redraw keeps the filters as you left them
    }
    frame(); paint();
    el.addEventListener('input', onInput);
    el.addEventListener('click', onClick);
  },
  refresh() { if (root) { frame(); paint(); } },
  destroy() { root = null; sel = null; },
};
