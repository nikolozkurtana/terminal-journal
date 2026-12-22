// What your trades say: patterns found automatically, and one page per setup with its numbers, rules and examples.
import { findings, stats, statsU, group, rOf, isClosed, sessionAt, dirOf, plannedRR, minutesBetween, parseYmd, hasPlan, readiness, readyWord, chrono, mdToBlocks, notePlain } from './core.js';
import { S, cfg, getImg, demoTrades } from './db.js';
import { $, esc, fN, fR, fu, uv, pct, plural, tone, icon, sheet, smooth, mountCurve, closeLayer } from './ui.js';
import { tradeItem } from './parts.js';
import { openNote } from './notes.js';

const DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
const ses = t => t.session || sessionAt(t.date, t.time), day = t => DAYS[parseYmd(t.date).getDay()];
const sesName = s => (s === 'Other' ? 'Outside the killzones' : s);
const HOLD = [[5, 'under 5 minutes'], [15, '5 to 15 minutes'], [30, '15 to 30 minutes'], [60, '30 to 60 minutes'], [120, '1 to 2 hours'], [Infinity, 'over 2 hours']];
const pfS = pf => (pf == null ? '—' : pf === Infinity ? '∞' : pf.toFixed(2));

// Every way of sorting trades that is worth checking. Names are written so they read as a heading.
function dims(ts, journal) {
  const nth = new Map(), before = new Map(), last = {}; // place in the day, and the result of the trade before it that day
  for (const t of ts.slice().sort(chrono)) {
    const p = last[t.date]; nth.set(t, (p ? nth.get(p) : 0) + 1); if (p) before.set(t, rOf(p)); last[t.date] = t;
  }
  return [
    ['setup', t => t.setup],
    ['session', t => sesName(ses(t))],
    ['day', day],
    ['hour', t => t.time && `Entries from ${t.time.slice(0, 2)}:00 to ${String((+t.time.slice(0, 2) + 1) % 24).padStart(2, '0')}:00`],
    ['side', t => ({ 1: 'Longs', '-1': 'Shorts' })[dirOf(t)]],
    ['inst', t => t.instrument],
    ['grade', t => t.grade && `Grade ${t.grade} trades`],
    ['hold', t => { const m = minutesBetween(t.time, t.timeOut); return m == null ? null : `Held ${HOLD.find(h => m < h[0])[1]}`; }],
    ['htf', t => t.htf && `Bias from the ${t.htf}`],
    ['ltf', t => t.ltf && `Entries on the ${t.ltf}`],
    ['nth', t => ['First trade of the day', 'Second trade of the day'][nth.get(t) - 1] || 'Third trade of the day or later'],
    ['after', t => { const r = before.get(t); return r == null ? null : r > 0.05 ? 'Right after a win' : r < -0.05 ? 'Right after a loss' : null; }],
    ['rr', t => { const x = plannedRR(t); return x == null || x <= 0 ? null : x < 1.75 ? 'Targets under 1:1.75' : x < 2.75 ? 'Targets around 1:2' : 'Targets of 1:2.75 or more'; }],
    ['rules', t => t.rules === false && 'Trades that broke a rule'],
    ['model', t => (t.model || []).map(m => `With “${m}” ticked`)],
    ['feel', t => (t.emotions || []).map(e => `Feeling ${e.toLowerCase()}`)],
    ['mistake', t => (t.mistakes || []).map(m => `Tagged “${m}”`)],
    ...(journal ? [
      ['plan', t => (hasPlan(S.days[t.date]) ? 'Days with a plan' : 'Days without a plan')],
      ['ready', t => { const r = S.days[t.date]?.ready; return r && Object.keys(r).length ? `Readiness “${readyWord(readiness(r))}”` : null; }],
    ] : []),
    ['setup+session', t => t.setup && ses(t) && `${t.setup}, ${sesName(ses(t)).replace('O', 'o')}`],
    ['session+day', t => ses(t) && `${sesName(ses(t))} on ${day(t)}`],
    ['setup+side', t => t.setup && dirOf(t) && `${t.setup} ${dirOf(t) > 0 ? 'longs' : 'shorts'}`],
  ].map(([id, f]) => [id, t => { const k = f(t); return k === false || k === 0 ? null : k; }]);
}

const seen = new Map(); // what the rows on screen point at
const row = (f, closed) => {
  const id = `${f.dim}|${f.k}`, u = statsU(f.ts, uv), rest = statsU(closed.filter(t => !f.set.has(t)), uv);
  seen.set(id, f);
  return `<button class="li" data-act="pattern" data-k="${esc(id)}"><span class="li-ic ${f.z > 0 ? 'win' : 'loss'}">${icon(f.z > 0 ? 'up' : 'down', 16, 2)}</span>
    <span class="li-m"><div class="li-t">${esc(f.k)}</div><div class="li-s"><span class="${tone(u.avg)}">${fu(u.avg)}</span> a trade · ${fu(rest.avg)} on the rest</div></span>
    <span class="li-r"><b>${plural(f.n, 'trade')}</b><small class="sig" data-tip="${Math.abs(f.z) >= 3 ? 'Very unlikely to be luck' : 'Could still be luck. Watch it as more trades come in'}">${Math.abs(f.z) >= 3 ? 'strong' : 'hint'}<i></i><i></i><i class="${Math.abs(f.z) >= 3 ? '' : 'off'}"></i></small></span></button>`;
};
// The card on Analytics and on the dashboard.
export function patternCard(ts, { journal = true, max = 4, head } = {}) {
  const closed = ts.filter(isClosed), { list, checked, n } = findings(ts, dims(ts, journal));
  const up = list.filter(f => f.z > 0).slice(0, max), dn = list.filter(f => f.z < 0).slice(0, max);
  const skip = new Set(dn.filter(f => f.avg < 0).flatMap(f => f.ts)), now = statsU(closed, uv).tot, without = statsU(closed.filter(t => !skip.has(t)), uv).tot;
  const body = n < 20 ? `<p class="empty">About 20 closed trades are needed to tell a pattern from luck. You have ${n}.</p>`
    : !list.length ? `<p class="empty">Nothing stands out. Across ${plural(n, 'trade')} your results are about the same for every setup, session, day and habit checked. That is an answer too: no single thing is carrying you or costing you.</p>`
      : `<div class="pat ${up.length && dn.length ? '' : 'one'}">${[['Better than your usual', up], ['Worse than your usual', dn]].filter(x => x[1].length).map(([l, fs]) => `<div><div class="lbl">${l}</div><div class="pat-l">${fs.map(f => row(f, closed)).join('')}</div></div>`).join('')}</div>
        ${skip.size ? `<p class="hint pat-n">${icon('flask', 14)}<span>Leaving out the ${plural(skip.size, 'trade')} in your losing patterns, you would be at <b class="mono ${tone(without)}">${fu(without)}</b> instead of <b class="mono">${fu(now)}</b>. Easy to say afterwards, so use it to pick what to test next: <a href="#/${journal ? 'stats' : 'backtest'}/whatif">try rules in What if</a>.</span></p>` : ''}`;
  return `<div class="card">${head || `<div class="card-h"><div><h3><span class="dotc" style="--c:var(--violet)"></span>What stands out</h3><p>${n < 20 ? 'Patterns found by comparing your trades' : `${checked} patterns checked across ${plural(n, 'trade')}. Click one to see its trades`}</p></div></div>`}${body}</div>`;
}
export function openPattern(id) {
  const f = seen.get(id); if (!f) return;
  const u = statsU(f.ts, uv);
  sheet(`<div class="sheet-h"><button class="btn sm" data-close>${icon('left', 14)} Close</button><b>${esc(f.k)}</b><span></span></div><div class="sheet-b">
    ${kv([['Trades', f.n], ['Win rate', pct(f.win)], ['Average', fu(u.avg), tone(u.avg)], ['Total', fu(u.tot), tone(u.tot)]])}
    <div class="f-sec">${f.ts.slice().sort((a, b) => chrono(b, a)).map(t => tradeItem(t)).join('')}</div></div>`);
}
export const patternLines = ts => findings(ts, dims(ts, true)).list.slice(0, 10).map(f => `${f.k}: ${fR(f.avg)} avg over ${plural(f.n, 'trade')} vs ${fR(f.rest)} for the rest${Math.abs(f.z) >= 3 ? '' : ' (weak evidence)'}`);

// ---------- setups ----------
const kv = rows => `<div class="kv">${rows.map(([k, v, c = '']) => `<div><small>${k}</small><b class="${c}">${v}</b></div>`).join('')}</div>`;
// Is the average result clearly above or below zero, given how much the results jump around?
function verdict(rs) {
  const n = rs.length;
  if (n < 10) return ['Too early', 'var(--t3)', n ? `${n} closed trade${n === 1 ? '' : 's'}. Give it 10 before you judge it.` : 'Not traded yet.'];
  const m = rs.reduce((a, b) => a + b, 0) / n, se = Math.sqrt(rs.reduce((a, r) => a + (r - m) ** 2, 0) / (n - 1) / n);
  return m > 1.5 * se ? ['Working', 'var(--green)', 'Profitable by more than luck explains. Keep trading it the same way.']
    : m < -se ? ['Losing', 'var(--red)', 'It costs you money so far. Stop, or take it to the Backtest page.']
      : ['Not proven', 'var(--amber)', 'Results are still within luck, up or down. Trade it small and keep logging.'];
}
const playbook = name => S.notes.find(n => n.kind !== 'week' && n.title?.trim().toLowerCase() === name.trim().toLowerCase());
const bestOf = (ts, key) => group(ts, key).filter(g => g.k !== '—' && g.closed >= 3).sort((a, b) => b.avgR - a.avgR)[0];
let gid = 0;
function area(vals, c) {
  if (vals.length < 3) return '<svg viewBox="0 0 300 70"></svg>';
  const lo = Math.min(...vals), sp = Math.max(...vals) - lo || 1, y = v => 64 - ((v - lo) / sp) * 56, d = smooth(vals.map((v, i) => [(i / (vals.length - 1)) * 300, y(v)])), id = 'sg' + gid++;
  return `<svg viewBox="0 0 300 70" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${c};stop-opacity:.3"/><stop offset="1" style="stop-color:${c};stop-opacity:0"/></linearGradient></defs>
    <path d="${d} L300,70 L0,70 Z" fill="url(#${id})"/><path d="${d}" fill="none" stroke-width="2" vector-effect="non-scaling-stroke" style="stroke:${c}"/></svg>`;
}
// Analytics → Setups: a card each, best first.
export function setupsView(ts, demo) {
  const gs = group(ts.filter(t => t.setup), 'setup'), names = demo ? [] : cfg.setups.filter(s => !gs.some(g => g.k.toLowerCase() === s.toLowerCase()));
  const all = [...gs.map(g => ({ k: g.k, g, u: statsU(g.ts, uv), rs: g.ts.filter(isClosed).map(rOf) })).sort((a, b) => b.u.tot - a.u.tot), ...names.map(k => ({ k, g: null, u: null, rs: [] }))];
  if (!all.length) return '<div class="card"><p class="empty">Name the setup when you log a trade, and it gets its own page here.</p></div>';
  return `<div class="grid g3 same">${all.map(({ k, g, u, rs }, i) => {
    const [word, c] = verdict(rs), b = g && bestOf(g.ts.filter(isClosed), ses), line = !u ? 'var(--t4)' : u.tot >= 0 ? 'var(--green)' : 'var(--red)';
    return `<button class="card su" style="--i:${i}" data-act="setup" data-k="${esc(k)}"><span class="su-h"><b>${esc(k)}</b><span class="pill c" style="--c:${c}">${word}</span></span>
      <span class="su-c">${area(u ? [0, ...u.pts.map(p => p.cum)] : [], line)}</span>
      <span class="su-n"><span><small>Total</small><b class="${tone(u?.tot)}">${u ? fu(u.tot, 1) : '—'}</b></span><span><small>Average</small><b class="${tone(u?.avg)}">${u ? fu(u.avg) : '—'}</b></span><span><small>Win rate</small><b>${pct(g?.win)}</b></span><span><small>Trades</small><b>${g?.n || 0}</b></span></span>
      <span class="su-f">${b && b.avgR > 0 ? `<span>${icon('clock', 13)} Best in ${esc(sesName(b.k))}</span>` : ''}${demo ? '' : playbook(k) ? `<span>${icon('book', 13)} Playbook</span>` : `<span class="t4">No playbook yet</span>`}</span></button>`;
  }).join('')}</div>`;
}
// One setup: is it working, when, its rules, and what it looks like on the chart.
export async function openSetup(name, demo) {
  const ts = (demo ? demoTrades(demo) : S.trades.filter(t => t.test !== 'back')).filter(t => (t.setup || '').toLowerCase() === name.toLowerCase());
  const closed = ts.filter(isClosed), s = stats(ts), u = statsU(ts, uv), [word, c, why] = verdict(closed.map(rOf)), pb = playbook(name);
  const b = bestOf(closed, ses), d = bestOf(closed, day), rrs = ts.map(plannedRR).filter(x => x > 0), kept = statsU(closed.filter(t => t.rules !== false), uv);
  const list = closed.length >= 20 ? findings(ts, dims(ts, !demo), { min: 5 }).list.slice(0, 5) : [];
  const blocks = pb ? mdToBlocks(pb.body || '') : [], todo = blocks.filter(x => x.t === 'todo' && x.x.trim()), text = todo.length ? '' : notePlain(pb?.body || '').slice(0, 320);
  const shots = closed.filter(t => t.imgIds?.length).sort((x, y) => rOf(y) - rOf(x)), ex = shots.length > 6 ? [...shots.slice(0, 4), ...shots.slice(-2)] : shots;
  const sec = (col, title, body) => `<div class="f-sec"><div class="lbl"><span class="dotc" style="--c:${col}"></span>${title}</div>${body}</div>`;
  const { body } = sheet(`<div class="sheet-h"><button class="btn sm" data-close>${icon('left', 14)} Close</button><b>${esc(name)}</b>${demo ? '<span></span>' : `<button class="btn sm" data-go="trades?setup=${encodeURIComponent(name)}">${icon('list', 14)} Table</button>`}</div>
    <div class="sheet-b"><div class="td-hero"><div><div class="lbl">Setup · ${ts.length} trade${ts.length === 1 ? '' : 's'}</div><div class="big mono ${tone(u.tot)}" style="margin-top:10px">${closed.length ? fu(u.tot) : '—'}</div></div><span class="pill c" style="--c:${c}">${word}</span></div>
      <p class="hint" style="margin:10px 0 14px">${why}</p>
      ${closed.length > 1 ? '<div id="suc" style="margin-bottom:14px"></div>' : ''}
      ${kv([['Average', fu(u.avg), tone(u.avg)], ['Win rate', pct(s.win)], ['Profit factor', pfS(u.pf)], ['Max drawdown', fu(u.maxDD)], ['Avg win', fu(u.avgWin)], ['Avg loss', fu(u.avgLoss)], ['Planned R:R', rrs.length ? '1:' + fN(rrs.reduce((x, y) => x + y, 0) / rrs.length, 1) : '—'], ['Rules kept', pct(s.rules)],
        ['Best session', b ? esc(sesName(b.k)) : '—'], ['Best day', d ? d.k : '—'], ['Avg, rules kept', fu(kept.avg), tone(kept.avg)], ['Losing run', s.lossStreak]])}
      ${demo ? '' : sec('var(--violet)', 'Playbook', pb ? `${todo.length ? `<div class="mlist">${todo.slice(0, 12).map(x => `<div class="on"><span class="ck">${icon('check', 11, 3)}</span>${esc(notePlain(x.x))}</div>`).join('')}</div>` : `<p class="prose">${esc(text) || 'This playbook is still empty.'}</p>`}
        <button class="btn sm" data-x="open" style="margin-top:12px">${icon('book', 14)} Open the playbook</button>`
        : `<p class="hint" style="margin:0 0 12px">Write down when this setup is valid, how you enter and where the stop goes. Pictures welcome.</p><button class="btn ac sm" data-x="write">${icon('pen', 14)} Write its playbook</button>`)}
      ${list.length ? sec('var(--cyan)', 'What makes it better or worse', list.map(f => row(f, closed)).join('')) : ''}
      ${ex.length ? sec('var(--green)', 'On the chart', `<div class="su-x">${ex.map(t => `<button data-act="trade" data-id="${esc(t.id)}" data-img="${esc(t.imgIds[0])}" aria-label="Open this trade"><span class="mono ${tone(uv(t))}">${fu(uv(t), 1)}</span></button>`).join('')}</div>`) : ''}
      ${ts.length ? sec('var(--pink)', 'Latest trades', ts.slice(0, 8).map(t => tradeItem(t)).join('')) : ''}</div>`);
  body.onclick = async e => {
    const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return;
    await closeLayer();
    if (x === 'open') openNote(pb.id);
    else openNote(null, { title: name, cat: 'Playbook', tpl: 'play' });
  };
  const el = $('#suc', body);
  if (el) mountCurve(el, u.pts.map(p => ({ cum: p.cum, dd: p.dd, label: `${p.t.date} · ${fu(p.v)}` })), { c: u.tot >= 0 ? '#2fe6a0' : '#ff5468', fmt: v => fu(v) });
  for (const x of body.querySelectorAll('[data-img]')) getImg(x.dataset.img).then(im => { if (im) x.style.backgroundImage = `url("${im.data}")`; }, () => {});
}
