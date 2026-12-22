// Analytics: overview, edge, mind, breakdowns, report. Results follow the R / $ / % switch; win rate, profit factor and the edge score stay in R.
import { stats, statsU, group, histogram, rOf, riskOf, plannedRR, minutesBetween, parseYmd, addDays, mondayOf, dayTotals, forecast, dirOf, isClosed, chrono, edgeScore, habits, readiness, readyWord, sessionAt, SESSIONS } from './core.js';
import { S, cfg, download, saveCfg, demoTrades } from './db.js';
import { $, esc, fR, fN, pct, plural, tone, icon, kpi, hbars, mountCurve, seg, segVal, today, nowHM, dateLabel, MOODS, initials, uv, fu, gauge, toast, sheet, tog, axis, centerOn } from './ui.js';
import { weekly, tradeItem, gmt } from './parts.js';
import { aiKey, setAiKey, askJSON } from './ai.js';
import { patternCard, patternLines, setupsView } from './insight.js';
import { exitsView, exitLines } from './exits.js';
import { whatView, pickRule, keepRules } from './whatif.js';

const TABS = [['overview', 'Overview'], ['setups', 'Setups'], ['exits', 'Exits'], ['edge', 'Edge'], ['whatif', 'What if'], ['mind', 'Mind'], ['breakdowns', 'Breakdowns'], ['report', 'Report']];
const UNIT = { R: 'R multiples', $: 'dollars', '%': '% of account' };
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], WDL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const GRADES = ['A+', 'A', 'B', 'C'], READY_W = ['Prime', 'Ready', 'Needs work', 'Sit out', 'Not rated'];
const DUR = [[5, 'Under 5m'], [15, '5–15m'], [30, '15–30m'], [60, '30–60m'], [120, '1–2h'], [Infinity, 'Over 2h']];
let range = 'all', inst = '', tab = 'overview', root = null, ci = 0, curve = null, src = null;

// The backtesting account on show (Backtest page), or undefined on Analytics, which only ever counts live trades.
const demo = () => src.demo?.();
const pool = () => (demo() ? demoTrades(demo()) : S.trades.filter(t => t.test !== 'back'));
const tabs = () => (demo() ? [TABS[0], ['trades', 'Trades'], ...TABS.filter(t => ['setups', 'exits', 'edge', 'whatif', 'breakdowns'].includes(t[0]))] : TABS); // Mind and Report read the live journal
function scope() {
  const from = demo() || range === 'all' ? '' : addDays(today(), 1 - +range); // a backtest's dates are history, so "last 30 days" says nothing
  return pool().filter(t => t.date >= from && (!inst || t.instrument === inst));
}
const wdi = t => (parseYmd(t.date).getDay() + 6) % 7;
const ses = t => t.session || sessionAt(t.date, t.time) || '—';
const pfS = pf => (pf == null ? '—' : pf === Infinity ? '∞' : pf.toFixed(2));
const hopt = () => ({ maxTrades: cfg.maxTrades, maxRiskPct: cfg.maxRiskPct, account: cfg.account });
const byOrder = (gs, order) => gs.sort((a, b) => order.indexOf(a.k) - order.indexOf(b.k));
const readyOf = t => { const r = S.days[t.date]?.ready; return r && Object.keys(r).length ? readyWord(readiness(r)) : 'Not rated'; };
// hbars rows in the current unit: bar = total, then total · win % · trades.
const rowsOf = (gs, go) => gs.map(x => { const u = statsU(x.ts, uv); return { k: x.k, val: u.tot, right: `<span class="${tone(u.tot)}">${fu(u.tot, 1)}</span> · ${pct(x.win)} · ${x.closed}`, tip: `avg ${fu(u.avg)} · PF ${pfS(u.pf)}`, go: go ? go(x.k) : '' }; });
const best1st = rows => rows.sort((a, b) => b.val - a.val);
const card = (title, sub, c, body) => `<div class="card" style="--i:${ci++}"><div class="card-h"><div><h3><span class="dotc" style="--c:${c}"></span>${title}</h3>${sub ? `<p>${sub}</p>` : ''}</div></div>${body}</div>`;
const mini = (l, v, cls = '', tip = '') => `<div class="card mini" style="--i:${ci++}" ${tip ? `data-tip="${esc(tip)}"` : ''}><div class="v ${cls}">${v}</div><div class="l">${l}</div></div>`;
const row = (cls, html) => `<div class="grid ${cls}" style="margin-top:12px">${html}</div>`;
const empty = (msg, cta) => `<div class="card"><p class="empty">${msg}</p>${cta ? `<button class="btn ac sm" data-act="new-trade" style="margin-top:8px">${icon('plus', 14, 2.2)} Log trade</button>` : ''}</div>`;

// R: bins centred on whole and half R, so a −1.03R loss (fees) counts as −1R. $ and %: about 12 bins on round steps.
export function distro(vals) {
  const R = cfg.unit === 'R';
  let step = 0.5, a = -2, b = 4;
  if (!R) {
    a = Math.min(0, ...vals); b = Math.max(0, ...vals);
    const raw = (b - a) / 12 || 1, p = 10 ** Math.floor(Math.log10(raw));
    step = [1, 2, 2.5, 5, 10].map(m => m * p).find(v => v >= raw);
    a = Math.floor(a / step) * step; b = Math.ceil(b / step) * step;
  }
  const bins = histogram(vals, step, a - step / 2, b + step / 2), max = Math.max(1, ...bins.map(x => x.n));
  const short = v => (R || cfg.unit === '%' ? fN(v, 1) : cfg.priv ? '•' : (v < 0 ? '−' : '') + '$' + (Math.abs(v) >= 1000 ? fN(Math.abs(v) / 1000, 1) + 'k' : fN(Math.abs(v), 0)));
  return `<div class="histo">${bins.map((x, i) => {
    const c = x.from + step / 2, edge = R ? (i === 0 ? '≤' : i === bins.length - 1 ? '≥' : '') : '';
    return `<div data-tip="${x.n} trade${x.n === 1 ? '' : 's'} at ${edge}${fu(c, 1)}"><i class="${!x.n ? 'no' : c < -1e-9 ? 'neg' : Math.abs(c) < 1e-9 ? 'be' : ''}" style="height:${(x.n / max) * 100}%"></i><small>${bins.length > 10 && i % 2 ? '' : edge + short(c)}</small></div>`;
  }).join('')}</div>`;
}

// ---------- overview ----------
// A square per day, a column per week, for the year up to now (a backtest: up to its last trade).
function year(pts, end) {
  const { days, run } = dayTotals(pts), ks = Object.keys(days).filter(d => d >= addDays(mondayOf(end), -364) && d <= end).sort(), vs = ks.map(d => days[d].v);
  if (ks.length < 5) return '';
  const full = Math.round((parseYmd(mondayOf(end)) - parseYmd(mondayOf(ks[0].slice(0, 8) + '01'))) / 6048e5) + 1, weeks = Math.min(53, Math.max(26, full)); // a young journal starts at its first month instead of showing empty ones
  const mx = vs.map(Math.abs).sort((a, b) => a - b)[Math.ceil(vs.length * 0.9) - 1] || 1; // one huge day shouldn't fade all the others
  const rows = ks.some(d => [0, 6].includes(parseYmd(d).getDay())) ? 7 : 5, month = {};
  ks.forEach((d, i) => { month[d.slice(0, 7)] = (month[d.slice(0, 7)] || 0) + vs[i]; });
  const cell = d => {
    const x = days[d], a = x && Math.round(20 + 75 * Math.min(1, Math.abs(x.v) / mx));
    return `<i ${x && !demo() ? `data-go="journal/${d}"` : ''} class="${d === today() ? 'now' : d > end ? 'off' : ''}" ${x ? `style="background:color-mix(in srgb,var(${x.v > 1e-9 ? '--green' : x.v < -1e-9 ? '--red' : '--t3'}) ${a}%,transparent)"` : ''} data-tip="${esc(dateLabel(d))}${x ? `\n${fu(x.v)} · ${plural(x.n, 'trade')}` : ''}"></i>`;
  };
  const cols = [...Array(weeks)].map((_, w) => {
    const mon = addDays(mondayOf(end), (w + 1 - weeks) * 7), first = [...Array(7)].map((_, i) => addDays(mon, i)).find(d => d.endsWith('-01')), m = first?.slice(0, 7);
    return `<div>${m ? `<small>${dateLabel(first, { month: 'short' })}${month[m] != null ? ` <b class="${tone(month[m])}">${fu(month[m], 0)}</b>` : ''}</small>` : '<small></small>'}${[...Array(rows)].map((_, i) => cell(addDays(mon, i))).join('')}</div>`;
  });
  return row('', card('Your year', `${plural(ks.length, 'trading day')} · <span class="up">${vs.filter(v => v > 1e-9).length} green</span> · <span class="dn">${vs.filter(v => v < -1e-9).length} red</span> · longest green run ${run}`, 'var(--green)', `<div class="yr">${cols.join('')}</div>`));
}
function overview(ts) {
  const s = stats(ts), u = statsU(ts, uv), closed = ts.filter(isClosed);
  const size = demo() ? demo().size : cfg.account, wk = weekly(ts, 8, demo() ? ts[0].date : today()), wu = wk.map(w => statsU(ts.filter(t => t.date >= w.from && t.date < addDays(w.from, 7)), uv)), wl = w => dateLabel(w.from, { day: 'numeric', month: 'short' });
  const holds = closed.map(t => minutesBetween(t.time, t.timeOut)).filter(m => m != null);
  const rrs = ts.map(plannedRR).filter(v => v != null && v > 0), days = new Set(closed.map(t => t.date)).size;
  const over = size ? ts.filter(t => riskOf(t) / size > (cfg.maxRiskPct || 2) / 100).length : 0;
  const kept = statsU(closed.filter(t => t.rules !== false), uv), broke = statsU(closed.filter(t => t.rules === false), uv);
  const nc = Math.ceil(cfg.model.length / 2), confl = nc ? statsU(closed.filter(t => (t.model || []).length >= nc), uv) : null;
  const ranked = u.pts.slice().sort((a, b) => b.v - a.v).map(p => p.t), best = ranked.slice(0, 3), worst = ranked.slice(Math.max(best.length, ranked.length - 3)).reverse();
  curve = u.pts.map(p => ({ cum: p.cum, dd: p.dd, label: `${dateLabel(p.t.date, { day: 'numeric', month: 'short' })} · ${p.t.setup || ''} ${fu(p.v)}` }));
  const brokeTxt = !broke.pts.length ? 'No broken-rule trades in this range. Keep it that way.'
    : broke.tot < 0 ? `Broken-rule trades cost you <b class="dn mono">${fu(broke.tot)}</b> in total.` : `Broken-rule trades still netted <b class="mono">${fu(broke.tot)}</b>. That is luck, not an edge.`;
  return `<div class="grid g4">
    ${kpi({ v: fu(u.tot), label: 'Net result', sub: `${s.closed} closed · ${days} trading days`, badge: `${s.open} open`, c: 'var(--orange)', bars: wu.map(x => x.tot), tips: wk.map((w, i) => `Week of ${wl(w)}\n${fu(wu[i].tot)}`) })}
    ${kpi({ v: pct(s.win), label: 'Win rate', sub: `${s.w}W · ${s.l}L · <span data-tip="BE: break-even, within 5% of what you risked">${s.be}BE</span>`, badge: `${s.curStreak > 0 ? s.curStreak + 'W' : s.curStreak < 0 ? -s.curStreak + 'L' : '0'} streak`, c: 'var(--green)', bars: wk.map(w => w.win || 0), tips: wk.map(w => `Week of ${wl(w)}\n${pct(w.win)} win · ${plural(w.closed, 'trade')}`) })}
    ${kpi({ v: pfS(u.pf), label: 'Profit factor', sub: `avg win ${fu(u.avgWin, 1)} · loss ${fu(u.avgLoss, 1)}`, badge: `exp ${fu(u.avg)}`, c: 'var(--blue)', bars: wu.map(w => (w.pf === Infinity ? 3 : w.pf) || 0) })}
    ${kpi({ v: fu(u.maxDD), label: 'Max drawdown', sub: `${u.under < -1e-9 ? `${fu(u.under)} from peak now` : 'At the equity peak'} · losing run ${s.lossStreak}`, badge: `${s.winStreak} best run`, c: 'var(--red)', bars: wu.map(x => x.maxDD) })}
  </div>
  ${row('', `<div class="card" style="--i:${ci++}"><div class="card-h"><div><h3><span class="dotc" style="--c:var(--cyan)"></span>Equity curve</h3><p>Cumulative ${UNIT[cfg.unit]} per trade · red band is drawdown · hover to inspect</p></div></div><div id="curve"></div></div>`)}
  ${year(u.pts, demo() ? ts[0].date : today())}
  ${row('', patternCard(ts, { journal: !demo() }))}
  ${row('g4', `${mini('Expectancy per trade', fu(u.avg), tone(u.avg))}${mini('Best trade', fu(u.best), tone(u.best))}${mini('Worst trade', fu(u.worst), tone(u.worst))}
    ${mini('Avg planned R:R', rrs.length ? '1:' + fN(rrs.reduce((a, b) => a + b, 0) / rrs.length, 1) : '—', '', 'Average target ÷ stop on trades with a target')}
    ${mini('Avg hold time', holds.length ? Math.round(holds.reduce((a, b) => a + b, 0) / holds.length) + ' min' : '—', '', 'Needs entry and exit time')}
    ${mini('Trades per day', days ? fN(closed.length / days, 1) : '—', '', `${days} trading days`)}
    ${mini('Rules followed', pct(s.rules), s.rules != null && s.rules < 0.9 ? 'dn' : '')}
    ${mini(`Over ${cfg.maxRiskPct || 2}% risk`, size ? over : '—', over ? 'dn' : '', size ? 'Trades risking more than your max' : 'Set account size in your profile')}`)}
  ${row('g2', card(cfg.unit === 'R' ? 'R distribution' : 'Result distribution', 'How often each result happens', 'var(--cyan)', distro(u.pts.map(p => p.v)))
    + card('Discipline', 'What breaking your rules costs', 'var(--violet)', `<div class="vs"><div><small>Rules followed</small><b class="${tone(kept.avg)}">${fu(kept.avg)}</b><span>avg · ${plural(kept.pts.length, 'trade')}</span></div>
      <div><small>Rules broken</small><b class="${tone(broke.avg)}">${fu(broke.avg)}</b><span>avg · ${plural(broke.pts.length, 'trade')}</span></div></div>
      <p class="empty" style="margin-top:12px">${brokeTxt}${confl?.pts.length ? `<br>With at least ${nc} of your model’s ${cfg.model.length} confluences: <b class="mono ${tone(confl.avg)}">${fu(confl.avg)}</b> avg over ${confl.pts.length}.` : ''}</p>`))}
  ${row('g2', card('Best trades', 'Your top results in this range', 'var(--green)', best.map(t => tradeItem(t)).join('') || '<p class="empty">No closed trades yet.</p>')
    + card('Worst trades', 'Study these before your next session', 'var(--red)', worst.map(t => tradeItem(t)).join('') || '<p class="empty">Not enough closed trades yet.</p>'))}`;
}

// ---------- trades (Backtest page only; live ones have My trades) ----------
const inTable = () => (demo() ? `&acct=${encodeURIComponent(demo().id)}` : ''); // My trades, filtered to this account
const trades = ts => `<div class="card" style="--i:${ci++}"><div class="card-h"><div><h3><span class="dotc" style="--c:var(--amber)"></span>Trades</h3><p>${ts.length > 100 ? `The newest 100 of ${ts.length}` : 'Newest first'} · click one to open or edit it</p></div>
    <button class="btn sm" data-go="trades?${inTable().slice(1)}">${icon('list', 14)} Open as a table</button></div>${ts.slice(0, 100).map(t => tradeItem(t)).join('')}</div>`;

// ---------- edge ----------
const scoreC = v => (v >= 75 ? 'var(--green)' : v >= 60 ? 'var(--ac)' : v >= 45 ? 'var(--amber)' : 'var(--red)');
// Plain-English read of each component, by its 0–1 value (thresholds match edgeScore's scaling).
const EDGE_NOTE = {
  Expectancy: [[0.8, 'You make clearly more than you lose per trade. This is the engine.'], [0.5, 'Positive but thin: fees or one sloppy week can flip it.'], [0, 'You lose a little per trade on average. Find what your winners share before adding size.']],
  'Profit factor': [[0.75, 'Your winners pay for your losers twice over.'], [0.4, 'Healthy: gross wins comfortably beat gross losses.'], [0.25, 'Barely above break-even. Cut your weakest setup first.'], [0, 'Losses outweigh wins in total.']],
  Consistency: [[0.6, 'Most of your trading days end green.'], [0.45, 'About half your days are green: fine when your winners are bigger.'], [0, 'Red days dominate. Check whether a few big days carry the curve.']],
  Discipline: [[0.9, 'You follow your own rules.'], [0.75, 'Some slippage. The Mind tab shows what it costs.'], [0, 'Rules get broken often. That is the cheapest edge to win back.']],
  'Risk control': [[0.7, 'Drawdowns stay shallow.'], [0.4, 'Moderate drawdowns: size so a 6R dip does not shake you.'], [0, 'Deep drawdowns. A daily loss limit or smaller size would help.']],
};
function edge(ts) {
  const e = edgeScore(ts);
  if (!e) return empty('Close a few trades to see your edge score.');
  const c = scoreC(e.score), closed = ts.filter(isClosed);
  const comp = e.parts.map(p => `<div><div class="kvl"><span>${p.k} <span class="t3">· ${Math.round(p.w * 100)}%</span></span><b>${esc(p.d)}</b></div>
    <div class="pbar"><i style="width:${Math.round(p.v * 100)}%;--c:${scoreC(p.v * 100)}"></i></div><p class="empty" style="margin:5px 0 0;font-size:12px">${EDGE_NOTE[p.k].find(([x]) => p.v >= x)[1]}</p></div>`).join('');
  // "Right now": how you have done in the session, weekday and hour you are in.
  const hm = nowHM(), cs = sessionAt(today(), hm), cw = (new Date().getDay() + 6) % 7, ch = hm.slice(0, 2);
  const slots = [[cs === 'Other' ? 'Outside the killzones' : `${cs} session`, t => ses(t) === cs], [`${WDL[cw]}s`, t => wdi(t) === cw],
    [`${ch}:00–${String((+ch + 1) % 24).padStart(2, '0')}:00`, t => t.time?.slice(0, 2) === ch], [`${cs === 'Other' ? 'Off-hours' : cs} on ${WDL[cw]}s`, t => ses(t) === cs && wdi(t) === cw]]
    .map(([k, f]) => { const xs = closed.filter(f); return { k, n: xs.length, s: stats(xs), u: statsU(xs, uv) }; });
  const ref = slots[3].n >= 5 ? slots[3] : slots[0];
  const say = ref.n < 5 ? ['amber', 'Not enough history in this window yet. Trade it small, or watch and learn.']
    : ref.u.avg > 0 ? ['ok', `A good window for you so far: ${fu(ref.u.avg)} per trade over ${plural(ref.n, 'trade')} (${ref.k}).`]
      : ['', `A weak window for you so far: ${fu(ref.u.avg)} per trade over ${plural(ref.n, 'trade')} (${ref.k}). Be picky or sit it out.`];
  const sl = rowsOf(group(closed, t => `${ses(t)} · ${WD[wdi(t)]}`).filter(g => g.closed >= 3)).sort((a, b) => b.val - a.val);
  return `<div class="card" style="--i:${ci++}"><div class="edge-s"><div class="gwrap">${gauge(e.score / 100, { c, w: 240, sw: 9 })}<div class="gv"><b style="color:${c}">${e.score}</b><small>edge score</small></div></div>
    <div><p class="verdict" style="color:${c}">${e.verdict}</p><p class="empty" style="margin:0 0 14px">From ${e.n} closed trades, scored in R so position size does not skew it.</p>
    ${e.conf < 1 ? `<div class="warn amber" style="margin:0 0 14px">${icon('alert', 16)}<span>Only ${e.n} closed trade${e.n === 1 ? '' : 's'}: the score leans toward 50 until you have 30. Read it as a hint.</span></div>` : ''}
    <div class="comp">${comp}</div></div></div></div>
  ${row('g2', card('Right now', `${hm} your time · ${cs === 'Other' ? 'no killzone open' : cs}`, 'var(--cyan)', `<div class="tblw"><table class="rtbl"><thead><tr><th>Window</th><th>Trades</th><th>Win</th><th>Avg</th><th>Total</th></tr></thead>
      <tbody>${slots.map(x => `<tr><td>${esc(x.k)}</td><td>${x.n}</td><td>${pct(x.s.win)}</td><td class="${tone(x.u.avg)}">${fu(x.u.avg)}</td><td class="${tone(x.u.tot)}">${fu(x.u.tot)}</td></tr>`).join('')}</tbody></table></div>
      <div class="warn ${say[0]}">${icon(say[0] === 'ok' ? 'check' : 'alert', 16)}<span>${say[1]}</span></div>`)
    + card('Best and worst windows', 'Session and weekday, 3+ trades', 'var(--violet)', `<div class="lbl" style="margin-bottom:6px">Best</div>${hbars(sl.filter(r => r.val > 0).slice(0, 4), { c: 'var(--green)', empty: 'No winning window with 3+ trades yet.' })}
      <div class="lbl" style="margin:14px 0 6px">Worst</div>${hbars(sl.filter(r => r.val < 0).slice(-4).reverse(), { c: 'var(--red)', empty: 'No losing window with 3+ trades. Nice.' })}`))}
  ${ahead(closed)}`;
}

// ---------- the next 50 trades ----------
function ahead(closed) {
  const vals = statsU(closed, uv).pts.map(p => p.v), N = 50, sub = `Your own ${vals.length} results, drawn again at random 2,000 times`;
  if (vals.length < 20) return row('', card(`Your next ${N} trades`, 'What to expect if you keep trading like this', 'var(--ac)', `<p class="empty">Shows up after 20 closed trades (${vals.length} so far).</p>`));
  let s = vals.length; const f = forecast(vals, { n: N, rnd: () => (s = (s * 16807) % 2147483647) / 2147483647 }); // the same trades always draw the same picture
  const end = f.bands[N], { ticks, y, dec } = axis(f.bands.flatMap(b => [b[0], b[4]])), x = i => (i / N) * 100;
  const line = k => f.bands.map((b, i) => `${x(i).toFixed(2)},${y(b[k]).toFixed(2)}`), band = (a, b) => `M${line(b).join('L')}L${line(a).reverse().join('L')}Z`;
  const fact = (k, v, note, cls = '') => `<div><small>${k}</small><b class="${cls}">${v}</b><span>${note}</span></div>`;
  return row('', card(`Your next ${N} trades`, sub, 'var(--ac)', `<div class="fc"><div class="fc-c"><div class="fc-y">${ticks.map(v => `<span style="top:${y(v)}%">${fu(v, dec)}</span>`).join('')}</div>
      <div class="fc-p">${ticks.map(v => `<u class="${Math.abs(v) < 1e-9 ? 'z' : ''}" style="top:${y(v)}%"></u>`).join('')}<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="o" d="${band(0, 4)}"/><path class="i" d="${band(1, 3)}"/><path class="m" d="M${line(2).join('L')}"/></svg></div>
      <div class="fc-x">${[0, 10, 20, 30, 40, N].map(i => `<span style="left:${x(i)}%">${i || 'now'}</span>`).join('')}</div></div>
    <div class="fc-f">${fact('Middle outcome', fu(end[2]), `8 in 10 land between ${fu(end[0], 0)} and ${fu(end[4], 0)}`, tone(end[2]))}${fact('Ends in profit', f.up > 0.99 ? '99%+' : pct(f.up), `of the ${N}-trade runs`)}
      ${fact('Normal dip on the way', fu(-f.dip), `1 in 10 go through ${fu(-f.dip90)}`)}${fact('Normal losing run', `${f.run} ${f.run === 1 ? 'loss' : 'losses'}`, `1 in 10 see ${f.run90} or more in a row`)}</div></div>
    <p class="hint" style="margin-top:14px">A dip up to <b>${fu(-f.dip90)}</b> or <b>${f.run90} losses</b> in a row is still ordinary for these results. Past that, bad luck is still possible (1 run in 10), but stop and review first. It assumes the next trades behave like these${vals.length < 50 ? `, and ${vals.length} is a small sample` : ''}.</p>`));
}

// ---------- mind ----------
const HABITS = () => [
  ['revenge', 'Revenge trades', 'A new trade within 45 minutes of a loss, or tagged as revenge', 'flame'],
  ['tilt', 'Trading on tilt', 'Taken after two or more losses the same day', 'alert'],
  ['fomo', 'FOMO entries', 'Tagged FOMO as a mistake or a feeling', 'bolt'],
  ['over', 'Overtrading', cfg.maxTrades ? `Trade ${cfg.maxTrades + 1} or later in a day, or flagged over your limit` : 'Flagged over your daily trade limit', 'layers'],
  ['hot', 'Hot-hand trades', 'Taken after three or more wins in a row', 'sparkle'],
  ['offhours', 'Outside the killzones', 'Entered outside the four ICT sessions', 'clock'],
  ['oversize', 'Oversized risk', cfg.account ? `Risked more than ${cfg.maxRiskPct || 2}% of your account` : 'Add your account size in your profile to check this', 'shield'],
];
function mind(ts) {
  const closed = ts.filter(isClosed), h = habits(ts, hopt()), all = statsU(closed, uv), oneR = cfg.unit === 'R' ? 1 : Math.abs(all.avgLoss || all.avg || 1);
  const hb = HABITS().map(([k, l, d, ic]) => { const set = new Set(h[k].ts); return { l, d, ic, n: h[k].n, u: statsU(h[k].ts, uv), rest: statsU(closed.filter(t => !set.has(t)), uv) }; })
    .sort((a, b) => !a.n - !b.n || a.u.tot - b.u.tot);
  const few = x => x.u.pts.length < 5, worse = x => x.rest.avg != null && x.u.avg < x.rest.avg; // under 5 trades one result decides the average
  const take = x => (!x.n ? 'None in this range.' : x.u.avg == null ? 'No closed results yet.'
    : `Averages ${fu(x.u.avg)} against your normal ${fu(x.rest.avg)}${few(x) ? '. Too few to judge yet.' : worse(x) ? ': a leak.' : ': not a leak so far.'}`);
  const leak = hb.find(x => x.n && x.u.tot < 0);
  const bad = new Set([...(cfg.hurt || []), 'Tilted']), emo = group(closed.filter(t => t.emotions?.length), t => t.emotions);
  const er = gs => gs.map(x => { const u = statsU(x.ts, uv); return { k: x.k, val: u.avg || 0, right: `<span class="${tone(u.avg)}">${fu(u.avg)}</span> · ${pct(x.win)} · ${x.closed}` }; }).sort((a, b) => b.val - a.val);
  const hasBad = t => (t.emotions || []).some(e => bad.has(e)), wb = statsU(closed.filter(hasBad), uv), nb = statsU(closed.filter(t => !hasBad(t)), uv);
  const wash = a => (a == null || Math.abs(a) < 1e-9 ? 'transparent' : `rgba(${a > 0 ? '47,230,160' : '255,84,104'},${Math.min(0.35, 0.08 + (Math.abs(a) / oneR) * 0.12).toFixed(2)})`);
  const heat = (labels, key) => `<div class="heat">${labels.map(l => {
    const xs = closed.filter(t => key(t) === l), u = statsU(xs, uv), dn = new Set(xs.map(t => t.date)).size;
    return `<div style="background:${wash(u.avg)}" data-tip="${xs.length} trade${xs.length === 1 ? '' : 's'} on ${dn} day${dn === 1 ? '' : 's'} · ${pct(stats(xs).win)} win"><small>${esc(l)}</small><span class="${tone(u.avg)}">${fu(u.avg, 1)}</span></div>`;
  }).join('')}</div>`;
  const BK = [['1–4', 1, 4], ['5–6', 5, 6], ['7–8', 7, 8], ['9–10', 9, 10]];
  const rt = `<table class="rtbl"><thead><tr><th>Rated</th>${BK.map(b => `<th>${b[0]}</th>`).join('')}</tr></thead><tbody>${[['Confidence', 'conf'], ['Focus', 'focus'], ['Setup quality', 'setupRating']].map(([l, k]) =>
    `<tr><td>${l}</td>${BK.map(([, a, b]) => { const xs = closed.filter(t => t[k] >= a && t[k] <= b), u = statsU(xs, uv); return `<td class="${tone(u.avg)}" data-tip="${plural(xs.length, 'trade')} · ${pct(stats(xs).win)} win">${xs.length ? fu(u.avg, 1) : '—'}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
  const ex = [['stop', 'Honoured the stop'], ['plan', 'Exited as planned']].map(([k, l]) => {
    const y = statsU(closed.filter(t => t.exec?.[k] === true), uv), n = statsU(closed.filter(t => t.exec?.[k] === false), uv);
    if (!y.pts.length && !n.pts.length) return '';
    return `<div class="lbl" style="margin:16px 0 8px">${l}</div><div class="vs"><div><small>Yes</small><b class="${tone(y.avg)}">${fu(y.avg)}</b><span>avg · ${plural(y.pts.length, 'trade')}</span></div><div><small>No</small><b class="${tone(n.avg)}">${fu(n.avg)}</b><span>avg · ${plural(n.pts.length, 'trade')}</span></div></div>`;
  }).join('') || '<p class="hint" style="margin-top:14px">Answer the Execution questions when you log a trade, and this shows what honouring your stop and your plan is worth.</p>';
  const moods = closed.some(t => S.days[t.date]?.before) ? heat(MOODS, t => MOODS[S.days[t.date]?.before - 1]) : '<p class="hint" style="margin:0">Pick your mood in the day’s journal before you trade, and its results show here.</p>';
  return card('Habits that cost you', leak ? `Biggest leak: ${leak.l.toLowerCase()}, ${fu(leak.u.tot)} over ${plural(leak.n, 'trade')}` : 'Spotted automatically from your trades', 'var(--red)', hb.map(x => `<div class="habit"><span class="li-ic ${!x.n || few(x) ? '' : worse(x) ? 'loss' : 'win'}">${icon(x.ic, 16)}</span>
      <div><b>${x.l}</b><p>${esc(x.d)}. ${take(x)}</p></div><div class="li-r"><b class="${tone(x.u.tot)}">${x.n ? fu(x.u.tot) : '—'}</b><small>${x.n}×</small></div></div>`).join(''))
    + row('g2', card('Helpful states', 'Average result when you felt…', 'var(--green)', hbars(er(emo.filter(x => !bad.has(x.k))), { c: 'var(--green)', empty: 'Tag how you felt on your trades to see this.' }))
      + card('Harmful states', wb.pts.length ? `${fu(wb.avg)} avg with one of these, ${fu(nb.avg)} without` : 'Average result when you felt…', 'var(--red)', hbars(er(emo.filter(x => bad.has(x.k))), { empty: 'No harmful states tagged. Honest tags make this card useful.' })))
    + row('g2', card('Readiness', 'Your pre-session rating vs that day’s trades', 'var(--violet)', heat(READY_W, readyOf) + '<div class="lbl" style="margin:16px 0 8px">Mood before the session</div>' + moods)
      + card('Ratings and execution', 'Average result by how you rated the trade', 'var(--amber)', `<div class="tblw">${rt}</div>${ex}`));
}

// ---------- breakdowns ----------
function breakdowns(ts) {
  const closed = ts.filter(isClosed), q = k => v => `trades?${k}=${encodeURIComponent(v)}${inTable()}`;
  const dur = t => { const m = minutesBetween(t.time, t.timeOut); return m == null ? null : DUR.find(([x]) => m < x)[1]; };
  const model = cfg.model.map(m => { const yes = closed.filter(t => (t.model || []).includes(m)); return { k: m, n: yes.length, a: statsU(yes, uv), b: statsU(closed.filter(t => !(t.model || []).includes(m)), uv), w: stats(yes).win }; })
    .filter(x => x.n).sort((x, y) => (y.a.avg ?? -1e9) - (x.a.avg ?? -1e9));
  const cards = [
    ['By session', 'ICT killzones, New York time', 'var(--blue)', rowsOf(byOrder(group(closed, ses), SESSIONS), q('session'))],
    ['By setup', 'Total · win % · trades', 'var(--green)', best1st(rowsOf(group(closed.filter(t => t.setup), 'setup'), q('setup'))), 'Name your setups to see this.'],
    ['By weekday', '', 'var(--violet)', rowsOf(byOrder(group(closed, t => WD[wdi(t)]), WD))],
    ['By entry hour', 'Your local time', 'var(--amber)', rowsOf(group(closed.filter(t => t.time), t => t.time.slice(0, 2) + ':00').sort((a, b) => a.k.localeCompare(b.k))), 'Add entry times to see this.'],
    ['By instrument', '', 'var(--cyan)', best1st(rowsOf(group(closed, 'instrument')))],
    ['Long vs short', '', 'var(--pink)', rowsOf(group(closed.filter(dirOf), t => (dirOf(t) > 0 ? 'Long' : 'Short')))],
    ['By grade', 'Is your A+ really A+?', 'var(--orange)', rowsOf(byOrder(group(closed.filter(t => t.grade), 'grade'), GRADES)), 'Grade your trades to see this.'],
    ['By hold time', 'Entry to exit', 'var(--blue)', rowsOf(byOrder(group(closed.filter(dur), dur), DUR.map(d => d[1]))), 'Add exit times to see this.'],
    ['Model confluences', 'Avg when present vs absent', 'var(--green)', model.map(x => ({ k: x.k, val: x.a.avg || 0, right: `<span class="${tone(x.a.avg)}">${fu(x.a.avg)}</span> <span class="t3">vs ${fu(x.b.avg)}</span> · ${x.n}`, tip: `${pct(x.w)} win with it` })), 'Tick your model’s confluences on trades to see which ones matter.'],
    ['Mistakes', 'Total on trades with each tag', 'var(--red)', rowsOf(group(closed.filter(t => t.mistakes?.length), t => t.mistakes), q('mistake')).sort((a, b) => a.val - b.val), 'No mistakes tagged. Honest tagging makes this the most useful card.'],
    ['Higher timeframe', 'Where you read the bias', 'var(--violet)', best1st(rowsOf(group(closed.filter(t => t.htf), 'htf'))), 'Set the HTF on your trades to see this.'],
    ['Entry timeframe', '', 'var(--cyan)', best1st(rowsOf(group(closed.filter(t => t.ltf), 'ltf'))), 'Set the entry timeframe on your trades to see this.'],
  ];
  const has = cards.filter(x => x[3].length), none = cards.filter(x => !x[3].length && x[4]);
  return `<div class="grid g3 brk" style="--from:${(has.length - !none.length) % 3 + 1}">${has.map(([t, s, c, rows]) => card(t, s, c, hbars(rows, { c: t === 'Mistakes' ? undefined : c }))).join('')}
    ${none.length ? card('Not filled in yet', '', 'var(--t3)', `<div class="nofill">${none.map(([t, , , , e]) => `<div><b>${t}</b><span>${e}</span></div>`).join('')}</div>`) : ''}</div>`;
}

// ---------- report ----------
function report(ts) {
  const cl = ts.filter(isClosed), key = aiKey();
  const tr = (k, g) => { const u = statsU(g.ts, uv); return `<tr><td>${k}</td><td>${g.closed}</td><td>${pct(g.win)}</td><td>${pfS(u.pf)}</td><td class="${tone(u.tot)}">${fu(u.tot)}</td><td class="${tone(u.avg)}">${fu(u.avg)}</td><td>${fu(u.best)}</td><td>${fu(u.worst)}</td><td class="${u.maxDD < 0 ? 'dn' : ''}">${fu(u.maxDD)}</td></tr>`; };
  const tbl = (title, len, lab) => card(title, '', 'var(--ac)', `<div class="tblw"><table class="rtbl"><thead><tr><th>${len === 7 ? 'Month' : 'Year'}</th><th>Trades</th><th>Win</th><th>PF</th><th>Total</th><th>Avg</th><th>Best</th><th>Worst</th><th>Max DD</th></tr></thead>
    <tbody>${group(cl, t => t.date.slice(0, len)).sort((a, b) => b.k.localeCompare(a.k)).map(g => tr(lab(g.k), g)).join('')}</tbody><tfoot>${tr('Total', { ts: cl, ...stats(cl) })}</tfoot></table></div>`);
  return `<div class="card" style="--i:${ci++}"><div class="card-h" style="margin:0;flex-wrap:wrap"><div><h3><span class="dotc" style="--c:var(--ac)"></span>Your report</h3><p>${cl.length} closed trades · totals in ${UNIT[cfg.unit]}</p></div>
      <div class="ph-r"><button class="btn sm" data-sa="csv">${icon('download', 14)} CSV</button><button class="btn sm" data-sa="copy">${icon('copy', 14)} Copy prompt</button>${key ? `<button class="btn ac sm" data-sa="ai">${icon('sparkle', 14)} Ask Gemini</button>` : ''}</div></div>
      ${key ? `<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px">${tog('aiwords', cfg.aiWords)}<span class="empty" style="margin:0;flex:1;min-width:200px">Send my written notes too. Off, Gemini gets your numbers and tags only.</span><button class="btn sm" data-sa="unkey">Remove key</button></div>`
        : `<form id="aikf" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><input class="inp" id="aikey" type="password" autocomplete="off" spellcheck="false" aria-label="Gemini API key" placeholder="Paste your Gemini API key" style="flex:1;min-width:220px"><button class="btn ac sm">Save key</button></form>`}
      <p class="empty" style="margin:12px 0 0">${key ? 'Ask Gemini sends this range’s stats, habits and last 30 days of journal to Google, and shows what it finds below. On Google’s free tier, what you send may be used to improve their models.'
        : 'Paste a key from <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a> and Gemini reads your journal for you. The key stays on this device and goes only to Google. Or copy the prompt into any AI chat.'}</p></div>
    ${aiCard()}
    ${row('', tbl('By month', 7, k => parseYmd(k + '-01').toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })))}
    ${row('', tbl('By year', 4, k => k))}`;
}
function reportCSV(ts) {
  const cl = ts.filter(isClosed), n = v => (typeof v === 'number' && Number.isFinite(v) ? +v.toFixed(2) : '');
  const line = (k, g) => { const u = statsU(g.ts, uv); return [k, g.closed, g.win == null ? '' : n(g.win * 100), u.pf === Infinity ? 'inf' : n(u.pf), n(u.tot), n(u.avg), n(u.best), n(u.worst), n(u.maxDD)].join(','); };
  const per = len => group(cl, t => t.date.slice(0, len)).sort((a, b) => b.k.localeCompare(a.k)).map(g => line(g.k, g));
  const head = ['period', 'trades', 'win_pct', 'profit_factor', ...['total', 'avg', 'best', 'worst', 'max_drawdown'].map(c => `${c}_${cfg.unit}`)].join(',');
  download(`terminal-report-${today()}.csv`, '﻿' + [head, ...per(7), ...per(4), line('all', { ts: cl, ...stats(cl) })].join('\n'), 'text/csv');
}

// ---------- AI: one plain-text prompt, copied for any chat or sent to Gemini with the trader's own key ----------
const clip = (s, n = 300) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const scopeTxt = () => `${range === 'all' ? 'all time' : `last ${range} days`}, live trades${inst ? ', ' + inst : ''}`;
function aiPrompt(ts, words = true) {
  const cl = ts.filter(isClosed), s = stats(ts), e = edgeScore(ts), h = habits(ts, hopt());
  const fmt = gs => gs.map(x => `${x.k} ${fR(x.totR, 1)} · ${pct(x.win)} · ${x.closed}`).join(' | ') || 'none';
  const ends = gs => { gs.sort((a, b) => b.totR - a.totR); return gs.length > 7 ? [...gs.slice(0, 4), ...gs.slice(-3)] : gs; };
  const avgs = gs => gs.sort((a, b) => b.avgR - a.avgR).map(x => `${x.k} ${fR(x.avgR)} · ${x.closed}`).join(' | ') || 'none';
  const base = [
    `I keep a trading journal. I trade ICT concepts (killzones, liquidity, fair value gaps) on ${[...new Set(ts.map(t => t.instrument).filter(Boolean))].join(', ') || 'futures'}. Times are my local time (${gmt()}); sessions are New York killzones.`,
    '',
    'Act as a blunt, specific trading-performance coach. Use only the data below.',
    '1. Find the patterns that repeat, good and bad: time of day, weekday, setups, sessions, emotions, readiness, mistakes, rule breaks, and what I plan versus what I actually do.',
    '2. Rank my 3 biggest leaks by cost in R, with the evidence.',
    '3. Name the 3 strengths I should lean on.',
    '4. Give me 3 concrete rules for next week that I can check off.',
    '5. Ask me one question to journal about.',
    'Cite numbers, and say so when a sample is too small to trust. Results are in R: profit or loss divided by the amount risked.',
    ...(words ? [] : ['My written notes are left out, so work from the numbers and tags.']),
    '',
    `== HEADLINE (${scopeTxt()}) ==`,
    `${plural(s.n, 'trade')} (${s.closed} closed) on ${new Set(cl.map(t => t.date)).size} days`,
    `Win rate ${pct(s.win)} (${s.w}W ${s.l}L ${s.be}BE) · profit factor ${pfS(s.pf)} · expectancy ${fR(s.avgR)} per trade`,
    `Total ${fR(s.totR, 1)} · best ${fR(s.best)} · worst ${fR(s.worst)} · max drawdown ${fR(s.maxDD, 1)} · avg win ${fR(s.avgWin)} · avg loss ${fR(s.avgLoss)}`,
    `Longest win run ${s.winStreak} · longest losing run ${s.lossStreak} · rules kept on ${pct(s.rules)} of trades; broken-rule trades total ${fR(s.sumBroke, 1)} over ${s.nBroke}`,
    e ? `Edge score ${e.score}/100 (${e.verdict}): ${e.parts.map(p => `${p.k} ${p.d}`).join('; ')}` : 'Edge score: not enough closed trades',
    '',
    '== BREAKDOWNS (total R · win rate · closed trades) ==',
    `Session: ${fmt(byOrder(group(cl, ses), SESSIONS))}`,
    `Weekday: ${fmt(byOrder(group(cl, t => WD[wdi(t)]), WD))}`,
    `Entry hour: ${fmt(group(cl.filter(t => t.time), t => t.time.slice(0, 2) + ':00').sort((a, b) => a.k.localeCompare(b.k)))}`,
    `Setup: ${fmt(ends(group(cl.filter(t => t.setup), 'setup')))}`,
    `Grade: ${fmt(byOrder(group(cl.filter(t => t.grade), 'grade'), GRADES))}`,
    `Direction: ${fmt(group(cl.filter(dirOf), t => (dirOf(t) > 0 ? 'Long' : 'Short')))}`,
    `Mistakes: ${fmt(group(cl.filter(t => t.mistakes?.length), t => t.mistakes).sort((a, b) => a.totR - b.totR))}`,
    `Emotions (avg R · trades): ${avgs(group(cl.filter(t => t.emotions?.length), t => t.emotions))}`,
    `Readiness (avg R · trades): ${avgs(group(cl, readyOf))}`,
    '',
    '== HABITS FOUND AUTOMATICALLY (count · total R · avg R vs the other trades) ==',
    ...HABITS().map(([k, l, d]) => { const x = h[k], set = new Set(x.ts); return `${l} (${d}): ${x.n} · ${fR(x.r, 1)} · ${fR(x.avg)} vs ${fR(stats(cl.filter(t => !set.has(t))).avgR)}`; }),
    '',
    '== PATTERNS THAT STAND OUT (average R against all other trades) ==',
    ...(patternLines(ts).length ? patternLines(ts) : ['None beyond normal luck']),
    ...(exitLines(ts).length ? ['', '== EXITS ==', ...exitLines(ts)] : []),
  ].join('\n');
  // Newest days first until the ~12k character budget is used, then printed oldest first.
  const from = addDays(today(), -29), out = [];
  let room = 12000 - base.length - 120;
  for (const d of [...new Set([...Object.keys(S.days), ...ts.map(t => t.date)])].filter(x => x >= from).sort().reverse()) {
    const x = S.days[d] || {}, r = x.ready && Object.keys(x.ready).length ? readiness(x.ready) : null;
    const kv = pairs => pairs.filter(p => p[1]).map(([k, v]) => `${k}: ${clip(v)}`).join(' · ');
    const meta = [x.grade && 'day grade ' + x.grade, r != null && `readiness ${r.toFixed(1)} (${readyWord(r)})`].filter(Boolean).join(' · ');
    const lines = [...(words ? [kv([['Bias', x.bias], ['DOL', x.dol], ['Intention', x.intention], ['Rule', x.rule], ['Avoid', x.avoid], ['News', x.news]]), kv([['Plan', x.plan]]),
      kv([['Went well', x.well], ['Improve', x.improve], ['Lesson', x.lesson], ['Note', x.note]])] : [kv([['Bias', x.bias]])]),
      ...ts.filter(t => t.date === d).sort(chrono).map(t => '- ' + [t.time, t.instrument, dirOf(t) > 0 ? 'long' : dirOf(t) < 0 ? 'short' : '', t.setup, ses(t), t.grade && 'grade ' + t.grade,
        isClosed(t) ? fR(rOf(t)) : 'open', t.rules === false ? 'RULE BROKEN' : 'rules kept', t.mistakes?.length && 'mistakes: ' + t.mistakes.join(', '),
        t.emotions?.length && 'felt: ' + t.emotions.join(', '), words && t.why && 'why: ' + clip(t.why, 200), words && t.notes && 'notes: ' + clip(t.notes, 250)].filter(Boolean).join(' · '))].filter(Boolean);
    if (!lines.length) continue;
    const block = [`### ${d} ${WD[(parseYmd(d).getDay() + 6) % 7]}${meta ? ' · ' + meta : ''}`, ...lines].join('\n');
    if (block.length + 1 > room) break;
    out.unshift(block); room -= block.length + 1;
  }
  return `${base}\n\n== JOURNAL, LAST 30 DAYS (oldest first) ==\n${out.join('\n') || '(nothing written in the last 30 days)'}\n== END ==`;
}
const AI_SYS = 'You are a blunt, specific trading-performance coach. Use only the journal data the trader sends. Back every point with its numbers and say when a sample is too small to trust. Short, plain sentences a trader reads in a minute. Results are in R.';
const AI_SCHEMA = { type: 'object', required: ['summary', 'leaks', 'strengths', 'patterns', 'rules', 'question'], properties: {
  summary: { type: 'string', description: 'Two or three sentences on where this trader stands right now' },
  leaks: { type: 'array', description: 'The 3 biggest leaks, costliest first', items: { type: 'object', required: ['title', 'costR', 'evidence'],
    properties: { title: { type: 'string' }, costR: { type: 'number', description: 'What it cost, in R' }, evidence: { type: 'string' } } } },
  strengths: { type: 'array', description: 'The 3 strengths to lean on', items: { type: 'object', required: ['title', 'evidence'], properties: { title: { type: 'string' }, evidence: { type: 'string' } } } },
  patterns: { type: 'array', description: 'Other patterns that repeat, good or bad, one sentence each with its numbers', items: { type: 'string' } },
  rules: { type: 'array', description: '3 concrete rules for next week that can be checked off', items: { type: 'string' } },
  question: { type: 'string', description: 'One question to journal about' },
} };
const lastAI = () => { try { return JSON.parse(localStorage.getItem('ai-report')); } catch { return null; } };
let asking = false;
async function askGemini(btn) {
  if (asking) return;
  asking = true; btn.disabled = true; btn.innerHTML = `${icon('sparkle', 14)} Reading your journal…`;
  const words = !!cfg.aiWords, label = scopeTxt();
  try {
    const { data, model } = await askJSON(AI_SYS, aiPrompt(scope(), words), AI_SCHEMA);
    localStorage.setItem('ai-report', JSON.stringify({ data, model, words, scope: label, day: today(), time: nowHM() }));
  } catch (e) { toast(e.message, { err: true, ms: 7000 }); }
  asking = false;
  if (root && tab === 'report') draw(false);
}
// Gemini's text is untrusted: everything goes through esc().
function aiCard() {
  const r = lastAI(), d = r?.data, arr = x => (Array.isArray(x) ? x : []);
  if (!d) return '';
  const item = (ic, cls, title, text = '', right = '') => `<div class="habit"><span class="li-ic ${cls}">${icon(ic, 16)}</span><div>${title ? `<b>${esc(title)}</b>` : ''}${text ? `<p>${esc(text)}</p>` : ''}</div>${right}</div>`;
  const part = (label, html) => (html ? `<div class="lbl" style="margin:16px 0 2px">${label}</div>${html}` : '');
  return row('', card('What Gemini found', `${esc(r.scope)} · ${dateLabel(r.day)} ${r.time} · ${esc(r.model)}${r.words ? '' : ' · numbers and tags only'}`, 'var(--ac)',
    `<p style="margin:0;line-height:1.55">${esc(d.summary)}</p>`
    + part('Biggest leaks', arr(d.leaks).map(x => item('flame', 'loss', x.title, x.evidence, Number.isFinite(x.costR) ? `<div class="li-r"><b class="dn">${fR(-Math.abs(x.costR), 1)}</b></div>` : '')).join(''))
    + part('Strengths to lean on', arr(d.strengths).map(x => item('trophy', 'win', x.title, x.evidence)).join(''))
    + part('Rules for next week', arr(d.rules).map(x => item('check', 'acc', x)).join(''))
    + part('Other patterns', arr(d.patterns).map(x => item('eye', '', '', x)).join(''))
    + part('Journal on this', d.question ? `<p style="margin:8px 0 0;line-height:1.55;font-style:italic">${esc(d.question)}</p>` : '')));
}
async function copyPrompt(ts) {
  const text = aiPrompt(ts);
  const show = () => {
    const { body } = sheet(`<div class="sheet-h"><b>Prompt for your AI</b><button class="btn sm" data-close>Close</button></div><div class="sheet-b">
      <p class="empty" style="margin:0 0 10px">Paste this into any AI chat. Nothing is sent from here.</p><textarea class="inp" rows="20" readonly style="font:12px/1.5 var(--mono)">${esc(text)}</textarea></div>`);
    $('textarea', body).select();
  };
  try { await navigator.clipboard.writeText(text); toast('Prompt copied. Paste it into your AI chat', { action: 'View', onAction: show }); }
  catch { show(); } // no clipboard permission: let them copy it by hand
}

// ---------- page ----------
const VIEWS = { overview, trades, setups: ts => setupsView(ts, demo()), exits: exitsView, edge, whatif: whatView, mind, breakdowns, report };
function draw(anim) {
  const sb = $('#sb', root), ts = scope();
  ci = 0; curve = null;
  sb.className = anim ? 'glide' : '';
  if (!demo()) $('#ssub', root).textContent = `${ts.filter(isClosed).length} closed trades · results in ${UNIT[cfg.unit]}`;
  sb.innerHTML = !pool().length ? empty(demo() ? 'No trades on this account yet. Log one, or import a CSV from your backtesting platform, and its stats show up here.' : 'No trades yet. Log your first one and this page fills itself in.', true) : !ts.length ? empty('No trades match these filters.') : VIEWS[tab](ts);
  const el = $('#curve', sb);
  if (el && curve) mountCurve(el, curve, { fmt: v => fu(v) });
}
function paint(anim) {
  const y = scrollY, insts = [...new Set(pool().map(t => t.instrument).filter(Boolean))].sort();
  if (!insts.includes(inst)) inst = '';
  root.innerHTML = `<div class="pg">${src.head()}
    <div class="tabs" role="tablist" aria-label="Views">${tabs().map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-go="${src.path}/${k}">${l}</button>`).join('')}</div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">
      ${demo() ? '' : `<div style="width:min(100%,330px)">${seg('range', [['all', 'All time'], ['90', '90D'], ['30', '30D'], ['7', '7D']], range, 'sm')}</div>`}
      ${insts.length > 1 ? `<div style="width:min(100%,320px)">${seg('inst', [['', 'All'], ...insts.map(i => [i, esc(i)])], inst, 'sm')}</div>` : ''}
    </div><div id="sb"></div></div>`;
  centerOn($('.tabs', root));
  draw(anim);
  if (!anim) scrollTo(0, y);
}

// One stats page. Analytics runs it over live trades; the Backtest page over one of its accounts (`demo`), with its own head.
export const statsPage = opts => ({
  render(el, p = {}) {
    src = opts; root = el; tab = tabs().some(t => t[0] === p.sub) ? p.sub : 'overview';
    paint(true);
    el.oninput = e => { if (!e.target.closest('[data-seg]')) return; if (!demo()) range = segVal(el, 'range') || 'all'; inst = segVal(el, 'inst'); draw(false); };
    el.onclick = e => {
      opts.onClick?.(e);
      if (e.target.closest('[data-tog="aiwords"]')) { cfg.aiWords = !cfg.aiWords; saveCfg(); } // runs before the shared handler flips the switch
      if (e.target.closest('[data-wikeep]')) keepRules(() => { if (root && tab === 'whatif') draw(false); });
      const wi = e.target.closest('[data-wi]')?.dataset.wi;
      if (wi !== undefined) { pickRule(wi); draw(false); $(`[data-wi="${CSS.escape(wi)}"]`, el)?.focus({ preventScroll: true }); }
      const a = e.target.closest('[data-sa]')?.dataset.sa;
      if (a === 'csv') reportCSV(scope());
      else if (a === 'copy') copyPrompt(scope());
      else if (a === 'ai') askGemini(e.target.closest('[data-sa]'));
      else if (a === 'unkey') { setAiKey(''); toast('Key removed from this device'); draw(false); }
    };
    el.onsubmit = e => {
      if (e.target.id !== 'aikf') return;
      e.preventDefault();
      const v = $('#aikey', el).value.trim();
      if (v) { setAiKey(v); toast('Key saved on this device'); draw(false); }
    };
  },
  refresh() { if (!root) return; root.classList.add('quiet'); paint(false); }, // data changed: same tab, filters and scroll, no entrance animation
  destroy() { root = null; },
});
export default statsPage({
  path: 'stats',
  head: () => `<header class="ph"><div><h1>Analytics</h1><p id="ssub"></p></div><div class="ph-r"><button class="av" data-act="profile" aria-label="Profile">${esc(initials(cfg.name))}</button></div></header>`,
});
