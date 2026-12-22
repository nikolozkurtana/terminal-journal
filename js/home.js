// Dashboard: widgets you can show, hide and reorder (cfg.dash). Every result follows the R / $ / % toggle; backtests stay out.
import { stats, statsU, group, rOf, isClosed, outcome, addDays, mondayOf, parseYmd, MARKETS, KILLZONES, windowsIn, partsIn, readiness, readyWord, habits, progress, dayStreak, hasPlan, isOpen } from './core.js';
import { S, cfg, saveCfg, WIDGETS, sessionDay, noRisk } from './db.js';
import { $, esc, fR, fu, uv, pct, plural, tone, icon, kpi, gauge, donut, spark, smooth, mountCurve, sheet, seg, segVal, tog, today, dateLabel, timeIn, countdown, elapsed } from './ui.js';
import { tradeItem, greet, gmt } from './parts.js';
import { cal, nextRed } from './markets.js';
import { mountWorld } from './world.js';
import { track, habitXp, habitOf, toggle, bump, startTimer, stopTimer, timer } from './habitlog.js';
import { ring, swap, since } from './habitview.js';
import { hico } from './habiticons.js';
import { distro } from './stats.js';
import { patternCard } from './insight.js';

const live = () => S.trades.filter(t => t.test !== 'back');
const dot = c => `<span class="dotc" style="--c:${c}"></span>`;
const head = (c, title, sub = '', right = '') => `<div class="card-h"><div><h3>${dot(c)}${title}</h3>${sub ? `<p>${sub}</p>` : ''}</div>${right}</div>`;
const more = (href, label) => `<a class="btn ghost sm" href="#/${href}">${label} ${icon('right', 14)}</a>`;
const heat = (v, mx) => `color-mix(in srgb,var(${v >= 0 ? '--green' : '--red'}) ${Math.round(12 + 62 * Math.min(1, Math.abs(v) / mx))}%,transparent)`;
const weekday = (d, tz) => partsIn(new Date(+d + 6e4), tz).weekday;
const open = (ws, tz) => ws.filter(([f]) => !['Sat', 'Sun'].includes(weekday(f, tz)));

// ---------- widgets ----------
function hello() {
  const g = greet(), td = today(), D = S.days[sessionDay()] || {}, rf = nextRed(), sc = readiness(D.ready), on = D.live && !D.ended;
  const p = progress({ trades: S.trades, days: S.days, notes: S.notes, study: cfg.study.min, hab: habitXp() });
  const st = dayStreak(new Set([...live().map(t => t.date), ...Object.values(S.days).filter(d => hasPlan(d) || d.grade || d.lesson).map(d => d.date)]), td), lost = live().filter(noRisk).length;
  const chips = [
    on ? `<a class="sc green" href="#/session">${icon('play', 12)} Session live <small id="hl-el">${elapsed(Date.now() - D.live)}</small></a>`
      : `<a class="sc ${hasPlan(D) ? 'green' : 'amber'}" href="#/session">${icon(hasPlan(D) ? 'check' : 'target', 13)} ${hasPlan(D) ? 'Plan ready' : 'No plan yet'}</a>`,
    sc != null ? `<a class="sc" href="#/session">${icon('brain', 13)} ${readyWord(sc)} <small>${sc.toFixed(1)}</small></a>` : '',
    lost ? `<button class="sc red" data-act="profile" data-tip="They have a result but no risk, so there is no R\nYour account size fills it in">${icon('alert', 13)} ${plural(lost, 'trade')} left out of the stats: set your account size</button>` : '',
    st ? `<span class="sc amber">${icon('flame', 13)} ${st}-day streak</span>` : '',
    `<button class="sc acc" data-act="profile">${icon('trophy', 13)} ${p.rank} <small>${p.xp.toLocaleString('en-US')} XP</small></button>`,
    rf && rf.at - Date.now() < 864e5 ? `<a class="sc red" href="#/markets">${icon('alert', 13)} ${esc(rf.country)} ${esc(rf.title)} <small id="hl-rf">${countdown(rf.at - Date.now())}</small></a>` : '',
  ].join('');
  return `<div class="hello"><div><h1>${g.head}</h1>
      <div class="when"><span>${dateLabel(td, { weekday: 'long', day: 'numeric', month: 'long' })}</span><span class="clk" id="hl-clk">${timeIn(null, new Date(), true)}</span><span class="gmt">${gmt()}</span><span>${esc(g.sub)}</span></div>
      <div class="chiprow">${chips}</div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn ac" href="#/session">${icon('play', 14)} ${on ? 'Open session' : 'Start session'}</a><button class="btn ghost" data-act="customize">${icon('sliders', 15)} Customize</button></div></div>`;
}
const startHere = () => `<div class="card">${head('var(--cyan)', 'Start here', 'Three steps and this dashboard fills itself.')}
  <div class="grid g3" style="gap:8px"><button class="tcell" data-act="profile"><span class="li-ic">1</span><div><b>Set account and risk</b><small>Size, risk %, daily limits</small></div></button>
    <a class="tcell" href="#/session"><span class="li-ic">2</span><div><b>Start a session</b><small>Readiness, checklist, plan</small></div></a>
    <button class="tcell" data-act="new-trade"><span class="li-ic">3</span><div><b>Log a trade</b><small>Prices, model, charts</small></div></button></div></div>`;

const PER = [['week', 'Week'], ['month', 'Month'], ['year', 'Year'], ['all', 'All']];
function hero() {
  const p = localStorage.getItem('hero-p') || 'month', td = today();
  const from = { week: mondayOf(td), month: td.slice(0, 8) + '01', year: td.slice(0, 5) + '01-01', all: '' }[p] ?? '';
  const ts = live().filter(t => t.date >= from), u = statsU(ts, uv), s = stats(ts);
  const c = u.tot > 1e-9 ? 'var(--green)' : u.tot < -1e-9 ? 'var(--red)' : 'var(--ac)';
  const vals = [0, ...u.pts.map(x => x.cum)], lo = Math.min(...vals), hi = Math.max(...vals), sp = hi - lo || 1;
  const pts = vals.length > 1 ? vals.map((v, i) => [(i / (vals.length - 1)) * 1000, 262 - ((v - lo) / sp) * 214]) : [[0, 160], [1000, 160]];
  const d = smooth(pts), z = 262 - ((0 - lo) / sp) * 214, last = pts.at(-1);
  const label = { week: 'this week', month: 'this month', year: 'this year', all: 'all time' }[p];
  return `<div class="card hero"><div class="hero-top"><h3>${dot('var(--ac)')}Total P&amp;L</h3>${seg('hp', PER, p, 'sm')}</div>
    <div class="hero-plot"><svg viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="hg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${c};stop-opacity:.34"/><stop offset="1" style="stop-color:${c};stop-opacity:0"/></linearGradient></defs>
      <line x1="0" x2="1000" y1="${z.toFixed(1)}" y2="${z.toFixed(1)}" stroke="rgba(255,255,255,.14)" stroke-dasharray="4 6" vector-effect="non-scaling-stroke"/>
      <path d="${d} L1000,300 L0,300 Z" fill="url(#hg)"/><path d="${d}" fill="none" stroke-width="2.5" vector-effect="non-scaling-stroke" style="stroke:${c};filter:drop-shadow(0 0 8px ${c})"/></svg>
      <i style="position:absolute;left:${last[0] / 10}%;top:${(last[1] / 300) * 100}%;width:9px;height:9px;margin:-4.5px 0 0 -4.5px;border-radius:50%;background:${c};box-shadow:0 0 0 4px color-mix(in srgb,${c} 25%,transparent),0 0 16px ${c}"></i>
      <div class="hero-v" style="--c:${c}"><b class="${tone(u.tot)}">${fu(u.tot)}</b><small>${ts.length ? `${ts.length} trade${ts.length > 1 ? 's' : ''} ${label}` : `No live trades ${label}`}</small></div></div>
    <div class="hero-f"><span>Win rate <b>${pct(s.win)}</b></span><span>Profit factor <b>${u.pf == null ? '—' : u.pf === Infinity ? '∞' : u.pf.toFixed(2)}</b></span>
      <span>Average <b>${fu(u.avg)}</b></span><span class="wl"><span class="up">${s.w}W</span>/<span class="dn">${s.l}L</span></span><span>Best <b>${fu(u.best)}</b></span><span>Max DD <b class="dn">${fu(u.maxDD)}</b></span></div></div>`;
}
function weeks(n) {
  const mon = mondayOf(today());
  return [...Array(n)].map((_, i) => { const a = addDays(mon, -7 * (n - 1 - i)), b = addDays(a, 7), ts = live().filter(t => t.date >= a && t.date < b); return { a, s: stats(ts), u: statsU(ts, uv) }; });
}
function perf() {
  const ts = live(), s = stats(ts), u = statsU(ts, uv), broke = statsU(ts.filter(t => t.rules === false), uv).tot, wk = weeks(8), tip = (f, w) => `Week of ${dateLabel(w.a, { day: 'numeric', month: 'short' })}\n${f(w)}`;
  const pf = v => (v == null ? 0 : v === Infinity ? 3 : v);
  return `<div class="perf">
    ${kpi({ v: pct(s.win), label: 'Win rate', sub: `${s.w}W · ${s.l}L · <span data-tip="BE: break-even, within 5% of what you risked">${s.be}BE</span>`, c: 'var(--green)', g: gauge(s.win ?? 0, { c: 'var(--green)', w: 56, sw: 10 }), bars: wk.map(w => w.s.win || 0), tips: wk.map(w => tip(x => pct(x.s.win) + ' win', w)) })}
    ${kpi({ v: u.pf == null ? '—' : u.pf === Infinity ? '∞' : u.pf.toFixed(2), label: 'Profit factor', sub: 'Money won for each unit lost', c: 'var(--blue)', g: gauge(pf(u.pf) / 3, { c: 'var(--blue)', w: 56, sw: 10 }), bars: wk.map(w => pf(w.u.pf)), tips: wk.map(w => tip(x => 'PF ' + (x.u.pf == null ? '—' : x.u.pf === Infinity ? '∞' : x.u.pf.toFixed(2)), w)) })}
    ${kpi({ v: fu(u.avg), label: 'Expectancy', sub: 'Average per trade', badge: u.best != null ? 'best ' + fu(u.best, 1) : '', c: 'var(--orange)', bars: wk.map(w => w.u.avg || 0), tips: wk.map(w => tip(x => 'avg ' + fu(x.u.avg), w)) })}
    ${kpi({ v: pct(s.rules), label: 'Rules followed', sub: s.nBroke ? `${s.nBroke} broken · ${broke < 0 ? 'cost' : 'made'} ${fu(Math.abs(broke)).replace('+', '')}` : 'Clean so far', c: 'var(--violet)', g: gauge(s.rules ?? 0, { c: 'var(--violet)', w: 56, sw: 10 }), bars: wk.map(w => w.s.rules || 0), tips: wk.map(w => tip(x => pct(x.s.rules) + ' kept', w)) })}</div>`;
}
const curve = () => `<div class="card">${head('var(--cyan)', 'Equity curve', 'Every closed live trade, drawdown in red', more('stats', 'Analytics'))}<div id="w-curve"></div></div>`;
function mind() {
  const D = S.days[today()] || {}, sc = readiness(D.ready), ts = live(), last = ts.slice(0, 12).reverse();
  const h = habits(ts.filter(t => t.date.startsWith(today().slice(0, 7))), { maxTrades: cfg.maxTrades, maxRiskPct: cfg.maxRiskPct, account: cfg.account });
  const hurt = group(ts.filter(t => t.emotions?.some(e => cfg.hurt.includes(e))), t => t.emotions.filter(e => cfg.hurt.includes(e))).sort((a, b) => b.n - a.n)[0];
  const gc = sc == null ? 'var(--t4)' : sc >= 6.5 ? 'var(--green)' : sc >= 5 ? 'var(--amber)' : 'var(--red)';
  const row = (k, x) => `<div class="kvl" style="padding:5px 0"><span>${k}</span><b>${x.n}${x.n ? ` · <span class="${tone(tot(x.ts))}">${fu(tot(x.ts))}</span>` : ''}</b></div>`, tot = a => statsU(a, uv).tot;
  return `<div class="card mind">${head('var(--violet)', 'Mindset', '', more('stats/mind', 'More'))}
    <a class="gwrap" href="#/session" style="margin-top:-14px">${gauge(sc == null ? 0 : sc / 10, { c: gc, w: 240, sw: 9 })}<div class="gv"><b>${sc == null ? '—' : sc.toFixed(1)}</b><small>${sc == null ? 'Rate today’s readiness' : readyWord(sc) + ' today'}</small></div></a>
    <div><div class="lbl" style="margin-bottom:8px">Rules · last ${plural(last.length || 0, 'trade')}</div><div class="segbar">${last.map(t => `<i class="${t.rules === false ? 'hot' : 'on'}" data-tip="${esc(dateLabel(t.date))} · ${t.rules === false ? 'rule broken' : 'rules kept'}"></i>`).join('') || '<i></i>'.repeat(12)}</div></div>
    <div><div class="lbl" style="margin-bottom:2px">This month</div>${row('Revenge trades', h.revenge)}${row('Trades on tilt', h.tilt)}${row('FOMO entries', h.fomo)}${row('Over the trade limit', h.over)}
      ${hurt ? `<div class="kvl" style="padding:5px 0"><span>Felt most</span><b>${esc(hurt.k)} · ${hurt.n}×</b></div>` : ''}</div></div>`;
}
function days() {
  const list = [], had = new Set(live().map(t => t.date)); // a weekend day counts when it has trades: Friday's NY PM ends on Saturday here
  for (let d = today(); list.length < 18; d = addDays(d, -1)) if (parseYmd(d).getDay() % 6 || had.has(d)) list.unshift(d);
  return `<div class="card">${head('var(--green)', 'Last 18 trading days', '', more('journal', 'Journal'))}<div class="tiles">${list.map(d => {
    const ts = live().filter(t => t.date === d), u = statsU(ts, uv), cls = !ts.length ? '' : u.tot > 1e-9 ? 'g' : u.tot < -1e-9 ? 'r' : '';
    return `<button class="tile ${cls}" data-go="journal/${d}" data-tip="${esc(dateLabel(d))}\n${ts.length ? ts.length + ' trade' + (ts.length > 1 ? 's' : '') : 'No trades'}"><small>${dateLabel(d, { weekday: 'short', day: 'numeric' })}</small><b>${ts.length ? fu(u.tot, 1) : '—'}</b></button>`;
  }).join('')}</div></div>`;
}
const KZC = { Asia: 'var(--amber)', London: 'var(--cyan)', 'NY AM': 'var(--green)', 'NY PM': 'var(--blue)' };
function market() {
  const a = new Date(); a.setHours(0, 0, 0, 0);
  const b = new Date(+a + 864e5), pos = t => ((+t - +a) / 864e5) * 100, hm = t => timeIn(null, new Date(+t));
  const bar = (f, t, c, cls, tip) => `<i class="tl-bar ${cls}" style="left:${pos(f).toFixed(2)}%;width:${Math.max(0.5, pos(t) - pos(f)).toFixed(2)}%;--c:${c}" data-tip="${esc(tip)}"></i>`;
  const ses = MARKETS.map(m => ({ m, ws: open(windowsIn(a, b, m.tz, m.open, m.close), m.tz) }));
  const ov = ses[1].ws.flatMap(([f1, t1]) => ses[2].ws.map(([f2, t2]) => [Math.max(f1, f2), Math.min(t1, t2)])).filter(([f, t]) => t > f);
  const kz = KILLZONES.flatMap(([k, o, c]) => open(windowsIn(a, b, 'America/New_York', o, c), 'America/New_York').map(([f, t, f0, t0]) => bar(f, t, KZC[k], 'kz', `${k} killzone · ${hm(f0)}–${hm(t0)}`)));
  const byT = new Map();
  for (const e of cal()) if (e.at >= +a && e.at < +b && e.impact !== 'Holiday') { const k = Math.round(e.at / 6e4); if (!byT.has(k)) byT.set(k, []); byT.get(k).push(e); }
  const news = [...byT.values()].map(g => `<span class="tl-ev ${g.some(e => e.impact === 'High') ? 'hi' : ''}" style="left:${pos(g[0].at).toFixed(2)}%" data-tip="${esc(hm(g[0].at) + '\n' + g.map(e => `${e.country} ${e.title}`).join('\n'))}">${esc([...new Set(g.map(e => e.country))].join('/'))}${g.length > 1 ? ' ×' + g.length : ''}</span>`).join('');
  const tds = live().filter(t => t.date === today() && /^\d\d:\d\d$/.test(t.time || ''));
  const trs = tds.map(t => {
    const f = new Date(`${t.date}T${t.time}`), to = /^\d\d:\d\d$/.test(t.timeOut || '') ? new Date(`${t.date}T${t.timeOut}`) : f, v = uv(t), o = outcome(rOf(t));
    return `<span class="tl-ev tr ${o === 'win' ? 'w' : o === 'loss' ? 'l' : ''}" style="left:${pos(f).toFixed(2)}%;width:max(8px,${Math.max(0, pos(to) - pos(f)).toFixed(2)}%)" data-act="trade" data-id="${esc(t.id)}"
      data-tip="${esc(`${t.setup || t.instrument || 'Trade'} · ${t.time}${t.timeOut ? '–' + t.timeOut : ''}\n${v == null ? 'open' : fu(v)}`)}">${v == null ? '' : fu(v, 1)}</span>`;
  }).join('');
  const lbl = (x, s) => `<div class="tl-l"><b>${x}</b><small>${s}</small></div>`, wk = [0, 6].includes(a.getDay());
  return `<div class="card">${head('var(--ac)', 'Today’s sessions', wk ? 'Weekend: the markets are closed' : `Your time (${gmt()}) · killzones are New York windows`, more('session', 'Session'))}
    <div class="tl" id="tl">${lbl('', '')}<div class="tl-h">${[0, 3, 6, 9, 12, 15, 18, 21].map(h => `<span style="left:${(h / 24) * 100}%">${String(h).padStart(2, '0')}</span>`).join('')}</div>
      ${ses.map(({ m, ws }) => lbl(m.city, ws.length ? `${hm(ws[0][2])}–${hm(ws[0][3])}` : 'closed') + `<div class="tl-t">${ws.map(([f, t, f0, t0]) => bar(f, t, m.c, '', `${m.city} · ${hm(f0)}–${hm(t0)}`)).join('')}</div>`).join('')}
      ${lbl('Overlap', 'London + NY')}<div class="tl-t">${ov.map(([f, t]) => bar(f, t, 'var(--ac)', 'ov', `London and New York both open · ${hm(f)}–${hm(t)}`)).join('')}</div>
      ${lbl('Killzones', 'ICT windows')}<div class="tl-t">${kz.join('')}</div>
      ${lbl('News', byT.size ? `${[...byT.values()].flat().filter(e => e.impact === 'High').length} high impact` : 'nothing listed')}<div class="tl-t">${news}</div>
      ${lbl('Trades', tds.length ? `${tds.length} today` : 'none yet')}<div class="tl-t">${trs}</div>
      <div class="tl-now" id="tln"></div></div></div>`;
}
function calW() {
  const td = today(), m = td.slice(0, 7), first = parseYmd(m + '-01'), n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const ds = [...Array(n)].map((_, i) => `${m}-${String(i + 1).padStart(2, '0')}`), vals = {};
  for (const d of ds) { const ts = live().filter(t => t.date === d); if (ts.length) vals[d] = statsU(ts, uv).tot; }
  const v = Object.values(vals), mx = Math.max(1e-9, ...v.map(Math.abs)), tot = v.reduce((s, x) => s + x, 0);
  return `<div class="card">${head('var(--blue)', first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }), `${v.filter(x => x > 1e-9).length} green · ${v.filter(x => x < -1e-9).length} red days`, `<b class="mono ${tone(tot)}" style="font-size:14px">${fu(tot)}</b>`)}
    <div class="hm" style="grid-template-columns:repeat(7,minmax(0,1fr))">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => `<div class="h">${x}</div>`).join('')}${'<div class="h"></div>'.repeat((first.getDay() + 6) % 7)}
      ${ds.map(d => `<div data-go="journal/${d}" style="cursor:pointer;min-height:38px;background:${vals[d] == null ? 'rgba(255,255,255,.025)' : heat(vals[d], mx)};${d === td ? 'box-shadow:inset 0 0 0 1.5px var(--ac)' : ''}" data-tip="${esc(dateLabel(d))}${vals[d] != null ? '\n' + fu(vals[d]) : ''}">${+d.slice(8)}</div>`).join('')}</div></div>`;
}
const SC = ['#7c5cff', '#22d3ee', '#2fe6a0', '#fbbf24', '#f472b6', '#3d86ff'];
function split() {
  const ts = live(), s = stats(ts);
  const g = group(ts.filter(isClosed), 'setup').map(x => ({ ...x, u: statsU(x.ts, uv) })).sort((a, b) => b.u.tot - a.u.tot).slice(0, 6);
  return `<div class="card">${head('var(--violet)', 'Wins, losses and setups', 'Top setups with their running total')}
    <div class="donut">${donut([{ v: s.w, c: 'var(--green)' }, { v: s.l, c: 'var(--red)' }, { v: s.be, c: 'var(--t4)' }], { label: pct(s.win), sub: 'win rate' })}
      <div>${g.map((x, i) => `<div class="sl" ${x.k === '—' ? 'data-go="trades"' : `data-act="setup" data-k="${esc(x.k)}"`} style="cursor:pointer" data-tip="${esc(x.k)}\n${plural(x.n, 'trade')} · ${pct(x.win)} win"><i style="background:${SC[i]}"></i><span>${esc(x.k)}</span>${spark(x.u.pts.map(p => p.cum), SC[i])}<b class="${tone(x.u.tot)}">${fu(x.u.tot, 1)}</b></div>`).join('') || '<p class="empty">Setups rank here once trades close.</p>'}</div></div></div>`;
}
function heatW() {
  const ts = live().filter(isClosed), SS = ['Asia', 'London', 'NY AM', 'NY PM'], WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const cells = WD.map((w, i) => SS.map(se => { const x = ts.filter(t => t.session === se && parseYmd(t.date).getDay() === (i + 1) % 7); return { w, se, n: x.length, v: statsU(x, uv).tot, win: stats(x).win }; })).filter((r, i) => i < 5 || r.some(c => c.n));
  const mx = Math.max(1e-9, ...cells.flat().map(c => Math.abs(c.v)));
  return `<div class="card">${head('var(--orange)', 'When you trade best', 'Weekday × session')}
    <div class="hm" style="grid-template-columns:38px repeat(4,minmax(0,1fr))"><div class="h"></div>${SS.map(x => `<div class="h">${x}</div>`).join('')}
      ${cells.map(row => `<div class="h">${row[0].w}</div>${row.map(c => `<div data-go="trades?session=${encodeURIComponent(c.se)}" style="cursor:pointer;min-height:36px;background:${c.n ? heat(c.v, mx) : 'rgba(255,255,255,.025)'}" data-tip="${c.w} · ${c.se}\n${c.n ? `${fu(c.v)} · ${plural(c.n, 'trade')} · ${pct(c.win)} win` : 'No trades'}">${c.n ? fu(c.v, 1) : ''}</div>`).join('')}`).join('')}</div></div>`;
}
function spread() {
  const vals = statsU(live(), uv).pts.map(p => p.v);
  return `<div class="card">${head('var(--cyan)', 'Result spread', plural(vals.length, 'closed trade'))}${distro(vals)}</div>`;
}
function week() {
  const mon = mondayOf(today()), vals = [...Array(7)].map((_, i) => { const d = addDays(mon, i), ts = live().filter(t => t.date === d); return { d, n: ts.length, v: statsU(ts, uv).tot }; });
  const mx = Math.max(1e-9, ...vals.map(x => Math.abs(x.v))), tot = vals.reduce((s, x) => s + x.v, 0), n = vals.reduce((s, x) => s + x.n, 0);
  const past = weeks(5).slice(0, 4), had = past.filter(w => w.s.closed), avg = had.reduce((s, w) => s + w.u.tot, 0) / had.length, lw = past[3];
  const line = (k, v, note) => `<div class="kvl"><span>${k} <small class="t3">${note}</small></span><b class="${tone(v)}">${v == null ? '—' : fu(v)}</b></div>`;
  return `<div class="card card-fill">${head('var(--green)', 'This week', `<b class="mono ${tone(tot)}">${fu(tot)}</b> · ${n} trade${n === 1 ? '' : 's'}`,
    `<div style="display:flex;gap:6px"><button class="btn ghost sm" data-act="week" data-week="${mon}">Review</button><button class="btn sm" data-act="share-week" data-week="${mon}">${icon('share', 14)} Share</button></div>`)}
    <div class="wkb">${vals.map(x => `<div data-go="journal/${x.d}" style="cursor:pointer" data-tip="${esc(dateLabel(x.d))}\n${x.n ? fu(x.v) + ' · ' + x.n + ' trade' + (x.n > 1 ? 's' : '') : 'No trades'}"><em class="${tone(x.v)}">${x.n ? fu(x.v, 1) : ''}</em><i class="${!x.n ? 'no' : x.v < 0 ? 'neg' : ''}" style="height:${x.n ? Math.max(4, (Math.abs(x.v) / mx) * 76) : 3}%"></i><small>${dateLabel(x.d, { weekday: 'short' })}</small></div>`).join('')}</div>
    <div class="wk-l">${line('Last week', lw.s.closed ? lw.u.tot : null, lw.s.closed ? plural(lw.s.closed, 'trade') : 'no trades')}${had.length > 1 ? line('Usual week', avg, `average of the last ${had.length}`) : ''}</div></div>`;
}
function world() {
  const on = MARKETS.filter(m => isOpen(m));
  return `<div class="card">${head('var(--cyan)', 'World sessions', on.length ? on.map(m => m.city).join(' + ') + ' open now' : 'The big three are closed', `<button class="btn ghost sm" id="w-globe">${icon(cfg.globe ? 'map' : 'globe', 14)} ${cfg.globe ? 'Flat map' : 'Globe'}</button>`)}
    <div class="world ${cfg.globe ? 'globe' : ''}" id="w-world"></div></div>`;
}
function liveVs() {
  const L = S.trades.filter(t => t.test !== 'back'), B = S.trades.filter(t => t.test === 'back'), sl = stats(L), sb = stats(B);
  const col = (name, ts, s) => { const u = statsU(ts, uv); return `<div><small>${name}</small><b class="${tone(u.tot)}">${ts.length ? fu(u.tot) : '—'}</b><span>${plural(ts.length, 'trade')} · ${pct(s.win)} win · avg ${fu(u.avg)}</span></div>`; };
  const gap = sl.closed >= 10 && sb.closed >= 10 && sl.win != null && sb.win != null ? Math.round((sl.win - sb.win) * 100) : null;
  const avgOf = ts => (ts.length ? `<span class="${tone(statsU(ts, uv).avg)}">${fu(statsU(ts, uv).avg)}</span>` : '<span class="t3">—</span>');
  const rows = group(L.filter(isClosed), 'setup').filter(x => x.k !== '—').sort((a, b) => b.n - a.n).slice(0, 4).map(x => `<div class="kvl" data-act="setup" data-k="${esc(x.k)}" style="cursor:pointer"><span>${esc(x.k)}</span><b>${avgOf(x.ts)} <span class="t3">/</span> ${avgOf(B.filter(t => t.setup === x.k && isClosed(t)))}</b></div>`);
  return `<div class="card">${head('var(--amber)', 'Live vs backtest', 'Is your execution matching your research?')}
    <div class="vs">${col('Live', L, sl)}${col('Backtest', B, sb)}</div>
    ${rows.length ? `<div class="lbl" style="margin:16px 0 4px">Average per trade · live, then backtest</div>${rows.join('')}` : ''}
    <p class="hint" style="margin-top:12px">${gap == null ? 'Log 10+ live trades, and 10+ on the <a class="acc" href="#/backtest">Backtest page</a>, to compare.' : gap < -5 ? `Live wins ${-gap} points less often than your backtests. That gap is execution: entries, patience, management.` : gap > 5 ? `Live is beating your backtests by ${gap} points. Keep doing what you do.` : 'Live and backtest are in line. Your edge is transferring.'}</p></div>`;
}
const recent = () => `<div class="card">${head('var(--pink)', 'Recent trades', '', more('trades', 'All trades'))}${live().slice(0, 6).map(t => tradeItem(t)).join('') || '<p class="empty">No trades yet. Press N to log one.</p>'}</div>`;

const stands = () => patternCard(live(), { max: 3, head: head('var(--violet)', 'What stands out', 'Patterns in your own trades, checked against luck', more('stats', 'Analytics')) });
const DEFS = { habits: ['', habitsW], insight: ['', stands], hello: ['', hello], hero: ['', hero], perf: ['', perf], curve: ['w8', curve], mind: ['w4', mind], days: ['', days], market: ['', market], cal: ['w6', calW],
  split: ['w6', split], heat: ['w7', heatW], spread: ['w5', spread], week: ['w5', week], world: ['w7', world], live: ['w5', liveVs], recent: ['w7', recent] };
export const NAMES = { habits: 'Habits today', insight: 'What stands out', hello: 'Greeting and status', hero: 'Total P&L', perf: 'Performance cards', curve: 'Equity curve', mind: 'Mindset', days: 'Daily results', market: 'Session timeline',
  cal: 'Month heatmap', split: 'Wins and setups', heat: 'Weekday × session', spread: 'Result spread', week: 'This week', world: 'World sessions', live: 'Live vs backtest', recent: 'Recent trades' };
const safe = w => { try { return DEFS[w][1](); } catch (e) { console.error(e); return `<div class="card"><p class="empty">${esc(NAMES[w])} hit an error: ${esc(e.message)}</p></div>`; } };

// Today's habits, one tap each. A count goes up a step, a time starts its timer.
function habitsW() {
  if (!S.habits.length) return `<div class="card hx-inv"><span class="hx-ic" style="--c:var(--ac)">${icon('habits', 20)}</span><div><b>Track your daily habits</b><p>Streaks, a discipline score, and what it does for your trading.</p></div><a class="btn sm" href="#/habits">Set it up</a></div>`;
  const T = track(), td = today(), D = T.day(td), t = timer(), due = T.live.filter(h => ['open', 'done', 'miss', 'mini', 'extra', 'free'].includes(T.state(h, td).s)), rank = h => ({ open: 0, free: 1 }[T.state(h, td).s] ?? 2), list = due.sort((a, b) => rank(a) - rank(b)), left = list.filter(h => T.state(h, td).s === 'open').length;
  return `<div class="card"><div class="card-h"><div><h3>${dot('var(--ac)')}Habits</h3><p>${!D.n ? 'Nothing due today' : D.perfect ? 'Perfect day' : `${left} left · ${D.done} of ${D.n} done`}</p></div>${more('habits', 'All habits')}</div>
    <div class="hx-w">${ring('w-hero', D.score || 0, 'var(--ac)', 76, `<b>${D.score == null ? '—' : Math.round(D.score * 100)}</b>`, 'glow')}<div class="hx-wl">${list.slice(0, 12).map(h => { const st = T.state(h, td), run = t?.id === h.id, on = ['done', 'extra', 'mini'].includes(st.s); return `<button type="button" class="s-${st.s} ${run ? 'run' : ''}" data-hw="${h.id}" style="--c:${h.color}" aria-pressed="${on}" data-tip="${esc(h.auto ? 'Fills itself in from your journal' : since(h, T.streak(h)))}">${ring('w-' + h.id, st.p, h.color, 34, on ? icon('check', 14, 2.6) : hico(h.icon, 15))}<span>${esc(h.name)}${h.kind === 'count' && !on ? `<small>${st.v || 0}/${h.goal}</small>` : run ? '<small>running</small>' : ''}</span></button>`; }).join('')}${list.length > 12 ? `<a class="btn sm ghost" href="#/habits">+${list.length - 12}</a>` : ''}</div></div></div>`;
}
async function tapHabit(b) {
  const h = habitOf(b.dataset.hw), td = today(), st = track().state(h, td), on = st.s === 'done' || st.s === 'extra';
  if (h.kind === 'time' && !h.auto && !on) return timer()?.id === h.id ? stopTimer(b) : startTimer(h);
  return h.kind === 'count' && !on ? bump(h, td, h.step || 1, b) : toggle(h, td, b);
}

// ---------- page ----------
let root = null, iv = 0, n = 0, stopWorld = null;
function placeNow() {
  const tl = root && $('#tl', root), now = tl && $('#tln', tl), tr = tl && $('.tl-t', tl);
  if (!now || !tr) return;
  const a = new Date(); a.setHours(0, 0, 0, 0);
  now.style.left = tr.offsetLeft + tr.offsetWidth * ((Date.now() - a) / 864e5) + 'px';
}
function mountW(w) {
  if (w === 'curve') {
    const el = $('#w-curve', root);
    if (el) mountCurve(el, statsU(live(), uv).pts.map(p => ({ cum: p.cum, dd: p.dd, label: `${dateLabel(p.t.date)} · ${p.t.setup || p.t.instrument || ''}` })), { c: '#22d3ee', fmt: v => fu(v) });
  }
  if (w === 'world') { stopWorld?.(); const el = $('#w-world', root); stopWorld = el ? mountWorld(el, { globe: !!cfg.globe }) : null; }
  if (w === 'market') placeNow();
}
function render(el) {
  root = el;
  const list = cfg.dash.order.filter(w => DEFS[w] && !cfg.dash.hidden.includes(w));
  if (!S.trades.length) list.splice(list[0] === 'hello' ? 1 : 0, 0, 'start');
  el.innerHTML = `<div class="pg"><div class="dash">${list.map((w, i) => `<section class="w ${DEFS[w]?.[0] || ''}" data-w="${w}" style="--i:${i}">${w === 'start' ? startHere() : safe(w)}</section>`).join('')}</div></div>`;
  list.forEach(mountW);
  el.addEventListener('input', e => {
    if (!e.target.closest('[data-seg="hp"]')) return;
    localStorage.setItem('hero-p', segVal(el, 'hp') || 'month');
    $('[data-w="hero"]', el).innerHTML = safe('hero');
  });
  el.addEventListener('click', e => {
    const hb = e.target.closest('[data-hw]'); if (hb) return tapHabit(hb);
    if (!e.target.closest('#w-globe')) return;
    cfg.globe = !cfg.globe; saveCfg();
    $('[data-w="world"]', el).innerHTML = safe('world'); mountW('world');
  });
  iv = setInterval(() => {
    const D = S.days[sessionDay()], c = $('#hl-clk', el), s = $('#hl-el', el), r = $('#hl-rf', el), rf = r && nextRed();
    if (c) c.textContent = timeIn(null, new Date(), true);
    if (s && D?.live) s.textContent = elapsed(Date.now() - D.live);
    if (rf) r.textContent = countdown(rf.at - Date.now());
    if (++n % 30 === 0) placeNow();
  }, 1000);
  addEventListener('resize', placeNow); addEventListener('htimer', habitsDraw);
}
const habitsDraw = () => { const w = root && $('[data-w="habits"]', root); if (w) swap(w, safe('habits')); };
function destroy() { clearInterval(iv); stopWorld?.(); stopWorld = null; removeEventListener('resize', placeNow); removeEventListener('htimer', habitsDraw); root = null; }

export function customize() {
  const { body } = sheet(`<div class="sheet-h"><b>Customize dashboard</b><button class="btn sm" data-close>Done</button></div><div class="sheet-b" id="cz"></div>`, { cls: 'narrow' });
  const box = $('#cz', body), o = () => cfg.dash.order;
  const draw = () => {
    box.innerHTML = `<p class="hint" style="margin:0 0 12px">Show, hide and reorder. On a wide screen widgets pair up side by side.</p>
      ${o().map((w, i) => `<div class="tog-r"><span style="display:flex;align-items:center;gap:6px"><button class="btn icon sm ghost" data-mv="${i}" data-d="-1" ${i ? '' : 'disabled'} aria-label="Move ${NAMES[w]} up">${icon('up', 14)}</button>
        <button class="btn icon sm ghost" data-mv="${i}" data-d="1" ${i < o().length - 1 ? '' : 'disabled'} aria-label="Move ${NAMES[w]} down">${icon('down', 14)}</button>${NAMES[w]}</span>${tog('w-' + w, !cfg.dash.hidden.includes(w))}</div>`).join('')}
      <button class="btn ghost sm" id="cz-reset" style="margin-top:14px">${icon('undo', 14)} Reset layout</button>`;
  };
  draw();
  box.addEventListener('click', e => {
    const mv = e.target.closest('[data-mv]'), tg = e.target.closest('[data-tog]');
    if (mv) { const i = +mv.dataset.mv, j = i + +mv.dataset.d; [o()[i], o()[j]] = [o()[j], o()[i]]; }
    else if (tg) { const w = tg.dataset.tog.slice(2), on = !tg.classList.contains('on'); cfg.dash.hidden = on ? cfg.dash.hidden.filter(x => x !== w) : [...cfg.dash.hidden, w]; } // the shared handler flips .on next
    else if (e.target.closest('#cz-reset')) cfg.dash = { order: [...WIDGETS], hidden: [] };
    else return;
    saveCfg(); dispatchEvent(new Event('cfg'));
    if (!tg) draw();
  });
}
export default { render, destroy };
