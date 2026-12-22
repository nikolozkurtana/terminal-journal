// Habits page: today's list, the board, what it all adds up to, and the list of everything you track.
import { S, saveHabits, download } from './db.js';
import { addDays, mondayOf, parseYmd, ymd } from './core.js';
import { wd, range, word, advice, tradeDays } from './habitcore.js';
import { $, $$, esc, icon, kpi, today, dateLabel, plural, pct, fu, uv, tone, seg, segVal, spark, toast } from './ui.js';
import { hico } from './habiticons.js';
import { popMenu, closeMenu } from './editor.js';
import { track, habitOf, toggle, bump, setVal, startTimer, stopTimer, timer, ran, amount, fV } from './habitlog.js';
import { newHabit, editHabit, removeHabits, clearHistory, pauseHabits, archiveHabits, isPaused, freqText, goalText, DAYS, PARTS } from './habitedit.js';
import { openHabit, ring, swap, dayMenu, cell, cellEvents, meters, cols, md, since, say } from './habitview.js';

const TABS = [['today', 'Today', 'check'], ['board', 'Board', 'grid'], ['stats', 'Analytics', 'stats'], ['all', 'All habits', 'list']];
const ui = { tab: 'today', d: null, by: 'part', hide: false, board: 'month', at: null, days: 30, year: null, sort: ['v', -1], sel: new Set(), arch: false };
try { Object.assign(ui, JSON.parse(localStorage.getItem('hab') || '{}')); } catch { /* defaults */ }
const keep = () => localStorage.setItem('hab', JSON.stringify({ tab: ui.tab, by: ui.by, hide: ui.hide, board: ui.board, days: ui.days }));
let root = null, iv = 0;
const day = () => ui.d || today();
const head = (c, title, sub = '', right = '') => `<div class="card-h"><div><h3><span class="dotc" style="--c:${c}"></span>${title}</h3>${sub ? `<p>${sub}</p>` : ''}</div>${right}</div>`;

// ---------- today ----------
function control(h, d, st) {
  const on = st.s === 'done' || st.s === 'extra', big = (ic, l, dis = '') => `<button type="button" class="hx-do ${on ? 'on' : ''}" data-do="${h.id}" aria-pressed="${on}" aria-label="${esc(l)}" ${dis}>${icon(ic, 20, 2.4)}</button>`;
  if (h.auto) return `<span class="hx-do auto ${on ? 'on' : st.s === 'miss' ? 'no' : ''}" data-tip="Your journal fills this one in">${icon(on ? 'check' : st.s === 'miss' ? 'x' : 'sparkle', 18, on ? 2.4 : 1.7)}</span>`;
  if (h.kind === 'avoid') return `<button type="button" class="btn sm hx-slip ${st.v > h.goal ? 'on' : ''}" data-slip="${h.id}">${st.v ? plural(st.v, h.goal ? 'time' : 'slip') : h.goal ? '+1' : 'I slipped'}</button>${big('check', `${h.name}: clean today`)}`;
  if (h.kind === 'count') return `<span class="hx-cnt"><button type="button" data-b="-1" data-id="${h.id}" aria-label="Less ${esc(h.name)}">−</button><button type="button" class="v" data-amt="${h.id}" data-tip="Type an amount">${fV(st.v)}</button><button type="button" data-b="1" data-id="${h.id}" aria-label="More ${esc(h.name)}">+</button></span>${big('check', `${h.name}: done`)}`;
  if (h.kind === 'time') { const t = timer(), run = t?.id === h.id && t.d === d; return `<button type="button" class="btn sm hx-go ${run ? 'on' : ''}" data-tm="${h.id}">${icon(run ? 'pause' : 'play', 13)}<span ${run ? 'data-ran' : ''}>${run ? clock(ran(t)) : st.v ? amount(h, st.v) : 'Start'}</span></button>${big('check', `${h.name}: done`)}`; }
  return big('check', `${h.name}: done`);
}
const clock = m => { const s = Math.floor(m * 60); return `${s >= 3600 ? Math.floor(s / 3600) + ':' : ''}${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
function card(h, d, T) {
  const st = T.state(h, d), s = T.streak(h), w = h.freq === 'week' ? T.week(h, d) : null, risk = d === today() && st.s === 'open' && s.cur >= 3 && new Date().getHours() >= 18;
  const sub = st.s === 'skip' ? `Skipped${st.why ? ' · ' + esc(st.why) : ''}` : st.s === 'mini' ? 'Small version done' : h.kind === 'count' && h.goal ? `${fV(st.v)} of ${esc(amount(h, h.goal))}` : h.kind === 'time' ? `${fV(Math.round(st.v || 0))} of ${amount(h, h.goal)}` : h.kind === 'avoid' ? (st.s === 'miss' ? 'Slipped. Tomorrow is a new day' : st.v != null && h.goal ? `${fV(st.v)} of ${fV(h.goal)} allowed` : st.s === 'done' ? 'Clean' : 'Clean so far') : h.auto ? { done: 'Kept', miss: 'Broken', open: 'Not yet' }[st.s] || freqText(h) : esc(h.cue || (st.s === 'miss' ? 'Missed' : freqText(h)));
  return `<article class="hx-h s-${st.s} ${isPaused(h) ? 'paused' : ''}" style="--c:${h.color};--f:${(st.p * 100).toFixed(0)}%" data-h="${h.id}">
    <button type="button" class="hx-hb" data-open="${h.id}" aria-label="${esc(h.name)}, details">${ring(h.id, st.p, h.color, 50, hico(h.icon, 21))}<span class="hx-hn"><b>${esc(h.name)}</b><small>${w ? `<span>${w.done} of ${w.quota} this week</span>` : `<span>${sub}</span>`}${s.cur ? `<span class="hx-fl on ${risk ? 'risk' : ''}" ${risk ? 'data-tip="Do it today to keep the streak"' : ''}>${icon('flame', 12)}${s.cur}${s.unit === 'week' ? ' wk' : ''}</span>` : ''}${S.hlog[d]?.note?.[h.id] ? `<span data-tip="${esc(S.hlog[d].note[h.id])}">${icon('note', 12)}</span>` : ''}</small></span></button>
    <span class="hx-ctl">${control(h, d, st)}</span><button type="button" class="hx-more" data-menu="${h.id}" aria-label="More for ${esc(h.name)}">${icon('more', 16)}</button></article>`;
}
function todayTab(T) {
  const d = day(), td = today(), D = T.day(d), m = mondayOf(d), week = range(m, addDays(m, 6)), show = T.habits.filter(h => T.state(h, d).s !== 'off' || (h.freq === 'week' && T.active(h, d))), rest = T.live.filter(h => !show.includes(h) && T.active(h, d) && !h.auto);
  const isDone = h => ['done', 'extra', 'mini', 'skip'].includes(T.state(h, d).s), left = show.filter(h => !isDone(h));
  const keys = ui.by === 'part' ? PARTS.map(p => [p[0], p[1], p[2]]) : [...new Set(show.map(h => h.cat))].map(c => [c, c || 'No group', 'folder']);
  const groups = keys.map(([k, l, ic]) => { const all = show.filter(h => h[ui.by === 'part' ? 'part' : 'cat'] === k), l2 = ui.hide ? all.filter(h => !isDone(h)) : all; return all.length ? { k, l, ic, all, l2, n: all.filter(isDone).length } : null; }).filter(Boolean);
  const p30 = T.score(addDays(td, -29), td), pf = T.perfect(T.first), kept7 = range(addDays(td, -6), td).reduce((s, x) => s + T.day(x).done, 0), tip = d === td ? advice(T, { from: addDays(td, -89), results: tradeDays(S.trades, uv), fmt: fu })[0] : null;
  const need = left.filter(h => T.state(h, d).s === 'open'); // a weekly habit that can still wait isn't due
  const t = timer(), th = t && habitOf(t.id), pc = D.score == null ? 0 : D.score, line = !D.n ? 'Nothing due. Rest well.' : D.perfect ? 'Everything done. Perfect day.' : d < td ? `${plural(D.n - D.done, 'habit')} left undone` : !need.length ? 'That was today. Tomorrow is a new one.' : !D.done ? 'Start with the easiest one.' : need.length === 1 ? `Only ${need[0].name} left.` : `${need.length} to go.`;
  return `<div class="hx-td"><div class="hx-main">
      <div class="hx-wk"><button class="btn icon sm ghost" data-wk="-7" aria-label="Week before">${icon('left', 16)}</button>${week.map(x => { const q = T.day(x), f = x > td; return `<button type="button" class="${x === d ? 'on' : ''} ${x === td ? 'now' : ''} ${q.perfect ? 'full' : ''}" data-day="${x}" ${f ? 'disabled' : ''} aria-label="${dateLabel(x)}${q.score == null ? '' : `, ${pct(q.score)}`}"><small>${DAYS[wd(x)]}</small>${ring('w' + x, f || q.score == null ? 0 : q.score, 'var(--ac)', 38, +x.slice(8))}</button>`; }).join('')}<button class="btn icon sm ghost" data-wk="7" ${addDays(m, 7) > td ? 'disabled' : ''} aria-label="Week after">${icon('right', 16)}</button></div>
      ${d !== td ? `<div class="hx-past">${icon('clock', 14)}<span>You are looking at <b>${dateLabel(d, { weekday: 'long', day: 'numeric', month: 'long' })}</b>. Changes count for that day.</span><button class="btn sm" data-day="${td}">Back to today</button></div>` : ''}
      ${th ? `<div class="hx-run" style="--c:${th.color}">${ring('run', Math.min(1, ran(t) / (th.goal || 1)), th.color, 54, hico(th.icon, 22), 'glow')}<div><small>${esc(th.name)}</small><b data-ran>${clock(ran(t))}</b></div><button class="btn" data-tm="${th.id}">${icon('stop', 14)} Stop and save</button></div>` : ''}
      <div class="hx-bar2">${seg('hby', [['part', 'By time of day'], ['cat', 'By group']], ui.by, 'sm')}<button type="button" class="chip sm ${ui.hide ? 'on' : ''}" data-hide>${ui.hide ? 'Showing what’s left' : 'Hide done'}</button></div>
      ${groups.map(g => `<section class="hx-gr"><div class="hx-gh">${ui.by === 'part' ? hico(g.ic, 15) : ''}<b>${esc(g.l)}</b><small>${g.n}/${g.all.length}</small></div>${g.l2.length ? `<div class="hx-list">${g.l2.map(h => card(h, d, T)).join('')}</div>` : '<p class="empty" style="margin-left:2px">All done here.</p>'}</section>`).join('')}
      ${rest.length ? `<details class="hx-rest"><summary>${plural(rest.length, 'habit')} not due ${d === td ? 'today' : 'that day'}</summary><div class="hx-list">${rest.map(h => card(h, d, T)).join('')}</div></details>` : ''}</div>
    <aside class="hx-side"><div class="card hx-hero ${D.perfect ? 'full' : ''}">${ring('hero', pc, 'var(--ac)', 196, `<b>${D.score == null ? '—' : Math.round(pc * 100)}${D.score == null ? '' : '<i>%</i>'}</b><small>${D.done} of ${D.n}</small>`, 'glow hx-big')}<p>${esc(line)}</p>
        <div class="hx-hs"><div><b>${p30 == null ? '—' : Math.round(p30 * 100)}</b><small>score, 30 days<br>${word(p30)}</small></div><div><b>${pf.cur}</b><small>perfect days<br>in a row</small></div><div><b>${kept7}</b><small>done in the<br>last 7 days</small></div></div></div>
      ${tip ? `<button type="button" class="card hx-tip t-${tip.tone}" ${tip.hid ? `data-open="${tip.hid}"` : 'data-tab="stats"'}><b>${icon(tip.tone === 'good' ? 'sparkle' : tip.tone === 'bad' ? 'alert' : 'bolt', 15)}${esc(tip.title)}</b><p>${esc(tip.body)}</p></button>` : ''}</aside></div>`;
}

// ---------- board ----------
function boardTab(T) {
  const td = today(), wk = ui.board === 'week', at = ui.at || td, a = wk ? mondayOf(at) : at.slice(0, 8) + '01', b = wk ? addDays(a, 6) : (() => { const x = parseYmd(a); return ymd(new Date(x.getFullYear(), x.getMonth() + 1, 0)); })(), ds = range(a, b), list = T.habits.filter(h => ds.some(d => T.active(h, d)));
  const next = wk ? addDays(a, 7) : addDays(b, 1), prev = wk ? addDays(a, -7) : addDays(a, -1);
  return `<div class="card hx-bd"><div class="hx-bh"><button class="btn icon sm ghost" data-at="${prev}" aria-label="Earlier">${icon('left', 16)}</button><b>${wk ? `${md(a)} – ${md(b)}` : dateLabel(a, { month: 'long', year: 'numeric' })}</b><button class="btn icon sm ghost" data-at="${next}" ${next > td ? 'disabled' : ''} aria-label="Later">${icon('right', 16)}</button><span style="flex:1"></span>${seg('hbd', [['week', 'Week'], ['month', 'Month']], ui.board, 'sm')}</div>
    ${list.length ? `<div class="hx-sc"><div class="hx-gd ${ui.board}" style="--n:${ds.length}"><span class="hx-gn"></span>${ds.map(d => `<span class="hx-gt ${d === td ? 'now' : ''} ${wd(d) > 4 ? 'we' : ''}"><small>${DAYS[wd(d)][wk ? 'slice' : 'charAt'](0, 3)}</small>${+d.slice(8)}</span>`).join('')}<span class="hx-gt">Kept</span>
      ${list.map(h => { const r = T.rate(h, a, b < td ? b : td); return `<button type="button" class="hx-gn" data-open="${h.id}" style="--c:${h.color}"><span>${hico(h.icon, 16)}</span><b>${esc(h.name)}</b></button>${ds.map(d => { const st = T.state(h, d); return cell(h, d, st, st.s === 'skip' ? icon('right', 11) : wk && st.s === 'done' ? icon('check', 14, 2.6) : S.hlog[d]?.note?.[h.id] ? '<em></em>' : ''); }).join('')}<span class="hx-gr2">${r.rate == null ? '—' : pct(r.rate)}</span>`; }).join('')}
      <span class="hx-gn"><b class="t3">Day’s score</b></span>${ds.map(d => { const q = T.day(d), v = d > td ? null : q.score; return `<span class="hx-gs ${q.perfect ? 'full' : ''}" data-tip="${esc(`${dateLabel(d)} · ${v == null ? 'nothing due' : `${pct(v)}, ${q.done} of ${q.n}`}`)}"><i style="height:${v == null ? 0 : Math.max(4, v * 100)}%"></i></span>`; }).join('')}<span class="hx-gr2">${pct(T.score(a, b < td ? b : td))}</span></div></div>
    <div class="hx-lg"><span><i style="--f:100%"></i>Done</span><span><i style="--f:50%"></i>Partly</span><span><i class="miss"></i>Missed</span><span><i class="skip"></i>Skipped</span><span class="t3">Click to tick, right-click or hold for more</span></div>` : '<p class="empty">Nothing was tracked in this period.</p>'}</div>`;
}

// ---------- analytics ----------
function statsTab(T) {
  const td = today(), all = !ui.days, from = all ? T.first : [addDays(td, -ui.days + 1), T.first].sort()[1], len = range(from, td).length, set = T.settled(from, td), sc = T.score(from, td), pv = all || addDays(from, -len) < T.first ? null : T.score(addDays(from, -len), addDays(from, -1));
  const pf = T.perfect(from), pfAll = T.perfect(T.first), done = set.reduce((s, x) => s + x.done, 0), res = tradeDays(S.trades, uv), adv = advice(T, { from, results: res, fmt: fu });
  const wks = [...Array(8)].map((_, i) => { const m = addDays(mondayOf(td), -7 * (7 - i)); return { m, v: T.score(m, addDays(m, 6)), n: T.settled(m, addDays(m, 6)).filter(x => x.perfect).length, k: T.settled(m, addDays(m, 6)).reduce((s, x) => s + x.done, 0) }; });
  const st = T.live.map(h => ({ h, s: T.streak(h) })).sort((a, b) => b.s.cur * (b.s.unit === 'week' ? 7 : 1) - a.s.cur * (a.s.unit === 'week' ? 7 : 1)), top = st[0], tips = f => wks.map(w => `Week of ${md(w.m)}: ${f(w)}`), dl = pv == null || sc == null ? null : Math.round((sc - pv) * 100);
  const wkd = T.split(from, td, 'wd'), worst = [...wkd].filter(x => x.n).sort((a, b) => a.v - b.v)[0], best = [...wkd].filter(x => x.n).sort((a, b) => b.v - a.v)[0];
  const rows = T.live.map(h => { const r = T.rate(h, from, td), b = T.rate(h, addDays(from, -len), addDays(from, -1)), s = T.streak(h); return { h, v: r.rate, n: r.n, ch: b.n >= 3 && r.rate != null && !all ? r.rate - b.rate : null, cur: s.cur, best: s.best, u: s.unit, str: T.strength(h), sp: wks.map(w => T.rate(h, w.m, addDays(w.m, 6)).rate).filter(x => x != null) }; });
  const [k, dir] = ui.sort, key = { name: r => r.h.name.toLowerCase(), v: r => r.v ?? -1, ch: r => r.ch ?? -9, cur: r => r.cur, best: r => r.best, str: r => r.str }[k]; rows.sort((a, b) => (key(a) > key(b) ? 1 : key(a) < key(b) ? -1 : 0) * dir);
  const hi = [], lo = []; for (const [d, r] of res) { if (d < from) continue; const s = T.day(d).score; if (s != null) (s >= 0.75 ? hi : lo).push(r); }
  const avg = a => a.reduce((s, x) => s + x.v, 0) / a.length, lifts = T.live.map(h => ({ h, ...T.lift(h, from, td, d => res.get(d)?.v ?? null) })).filter(x => x.nOn >= 3 && x.nOff >= 3).sort((a, b) => b.diff - a.diff), mx = Math.max(...lifts.map(x => Math.abs(x.diff)), 1e-9);
  const th = (id, l, cls = '') => `<th class="${cls} ${k === id ? 'on' : ''}" aria-sort="${k === id ? (dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-sort="${id}">${l}${k === id ? icon(dir > 0 ? 'up' : 'down', 11) : ''}</button></th>`;
  return `<div class="hx-bar2">${seg('hdays', [[30, '30 days'], [90, '90 days'], [365, 'Year'], [0, 'All time']], ui.days, 'sm')}<span class="t3" style="font-size:12px">${md(from)} to today</span></div>
    <div class="grid g4">${kpi({ v: sc == null ? '—' : Math.round(sc * 100) + '%', label: 'Discipline score', sub: `${word(sc)}${dl == null ? '' : ` · ${dl >= 0 ? '▲' : '▼'} ${Math.abs(dl)} on the ${ui.days} days before`}`, c: 'var(--ac)', bars: wks.map(w => w.v || 0), tips: tips(w => pct(w.v)) })}
      ${kpi({ v: pf.n, label: 'Perfect days', sub: `${pfAll.cur} in a row now · best ${pfAll.best}`, c: 'var(--green)', bars: wks.map(w => w.n), tips: tips(w => plural(w.n, 'perfect day')) })}
      ${kpi({ v: done.toLocaleString('en-US'), label: 'Habits done', sub: set.length ? `${fV(done / set.length)} a day on average` : 'Nothing yet', c: 'var(--blue)', bars: wks.map(w => w.k), tips: tips(w => `${w.k} done`) })}
      ${kpi({ v: top?.s.cur || 0, label: 'Longest streak right now', sub: top?.s.cur ? `${esc(top.h.name)}${top.s.unit === 'week' ? ', in weeks' : ''}` : 'Two days in a row starts one', c: 'var(--orange)', bars: st.slice(0, 8).map(x => x.s.cur).reverse(), tips: st.slice(0, 8).map(x => `${x.h.name}: ${plural(x.s.cur, x.s.unit)}`).reverse() })}</div>
    <div class="card" style="margin-top:12px">${head('var(--ac)', 'Your discipline, day by day', 'Bars are single days, the line is the average of the last seven', '<span class="hx-key"><i class="b"></i>Day<i class="l"></i>7-day average</span>')}<div id="htr"></div></div>
    <div class="card" style="margin-top:12px" id="hyr">${year(T)}</div>
    ${adv.length ? `<div class="sec"><div class="sec-h"><b>What your habits say</b></div><div class="hx-ad">${adv.slice(0, 6).map(x => `<button type="button" class="card hx-tip t-${x.tone}" ${x.hid ? `data-open="${x.hid}"` : 'tabindex="-1"'}><b>${icon(x.tone === 'good' ? 'sparkle' : x.tone === 'bad' ? 'alert' : 'bolt', 15)}${esc(x.title)}</b><p>${esc(x.body)}</p></button>`).join('')}</div></div>` : ''}
    <div class="grid g3 same" style="margin-top:12px"><div class="card">${head('var(--violet)', 'By weekday', worst && best && best.v > worst.v ? `Strongest on ${DAYS[best.k]}, weakest on ${DAYS[worst.k]}` : 'Average score')}${cols(wkd.map(x => ({ k: DAYS[x.k][0], v: x.v, hi: x === best, tip: `${DAYS[x.k]}: ${x.n ? `${pct(x.v)} over ${plural(x.n, 'day')}` : 'no days yet'}` })), 'var(--violet)')}</div>
      <div class="card">${head('var(--amber)', 'By time of day', 'Where the day slips')}${meters(PARTS.map(p => [p, T.split(from, td, 'part').find(x => x.k === p[0])]).filter(x => x[1]).map(([p, x]) => ({ k: p[1], ic: hico(p[2], 14), v: x.v, c: 'var(--amber)', tip: plural(x.habits, 'habit') })))}</div>
      <div class="card">${head('var(--cyan)', 'By group', 'Which part of life you look after')}${meters(T.split(from, td, 'cat').sort((a, b) => b.v - a.v).map(x => ({ k: x.k || 'No group', v: x.v, c: 'var(--cyan)', tip: plural(x.habits, 'habit') })))}</div></div>
    <div class="card" style="margin-top:12px">${head('var(--blue)', 'Every habit', 'Click a row for its days, runs and notes')}<div class="hx-sc"><table class="hx-tb"><thead><tr>${th('name', 'Habit', 'l')}${th('v', 'Kept')}${all ? '' : th('ch', 'Change')}${th('cur', 'Streak')}${th('best', 'Best')}${th('str', 'Strength')}<th class="sp">8 weeks</th></tr></thead><tbody>
      ${rows.map(r => `<tr data-open="${r.h.id}" style="--c:${r.h.color}"><td class="l"><button type="button" class="hx-tn"><span>${hico(r.h.icon, 16)}</span>${esc(r.h.name)}</button></td><td><span class="hx-pb"><i style="width:${(r.v || 0) * 100}%"></i></span>${r.v == null ? '—' : pct(r.v)}</td>${all ? '' : `<td class="${r.ch == null || Math.abs(r.ch) < 0.005 ? 't3' : r.ch > 0 ? 'up' : 'dn'}">${r.ch == null ? '—' : `${r.ch > 0.005 ? '▲' : r.ch < -0.005 ? '▼' : ''} ${Math.abs(Math.round(r.ch * 100))}`}</td>`}<td>${r.cur || '—'}${r.cur && r.u === 'week' ? ' wk' : ''}</td><td class="t2">${r.best || '—'}</td><td>${Math.round(r.str * 100)}</td><td class="sp">${spark(r.sp, r.h.color)}</td></tr>`).join('')}</tbody></table></div></div>
    <div class="card" style="margin-top:12px">${head('var(--green)', 'Discipline and your trading', 'Live trades only, in the unit you picked in the corner')}
      ${hi.length >= 3 && lo.length >= 3 ? `<div class="hx-vs"><div><span>Days with 75% or more kept</span><b class="${tone(avg(hi))}">${fu(avg(hi))}</b><small>a day · ${pct(hi.filter(x => x.v > 0).length / hi.length)} green · ${plural(hi.length, 'day')}</small></div><div><span>All other days</span><b class="${tone(avg(lo))}">${fu(avg(lo))}</b><small>a day · ${pct(lo.filter(x => x.v > 0).length / lo.length)} green · ${plural(lo.length, 'day')}</small></div></div>` : `<p class="empty">Shows up once you have three or more trading days both with and without good discipline${ui.days && ui.days < 365 ? '. A longer period may already have them' : ''}.</p>`}
      ${lifts.length ? `<div class="lbl" style="margin:20px 0 10px">Result of a day with the habit, compared with days without</div><div class="hx-lf">${lifts.map(x => `<button type="button" data-open="${x.h.id}" data-tip="${esc(`With: ${fu(x.on)} a day (${x.nOn}) · Without: ${fu(x.off)} (${x.nOff})`)}"><span style="--c:${x.h.color}">${hico(x.h.icon, 15)}${esc(x.h.name)}</span><i class="${x.diff < 0 ? 'neg' : ''}"><u style="width:${Math.abs(x.diff) / mx * 50}%"></u></i><b class="${tone(x.diff)}">${fu(x.diff)}</b></button>`).join('')}</div><p class="hint">Same days, not proof: a habit may help, or good days may make it easier to keep.</p>` : ''}</div>`;
}
function year(T) {
  const td = today(), y = ui.year || +td.slice(0, 4), a = `${y}-01-01`, b = `${y}-12-31`, ds = range(a, b), lead = wd(a), q = ds.map(d => (d > td || d < T.first ? null : T.day(d))), ok = q.filter(x => x && x.score != null && !(x.d === td && x.open)), lv = v => (v >= 1 ? 5 : v >= 0.8 ? 4 : v >= 0.6 ? 3 : v >= 0.4 ? 2 : v > 0 ? 1 : 0);
  const months = [...Array(12)].map((_, i) => { const d = `${y}-${String(i + 1).padStart(2, '0')}-01`; return `<span style="grid-column:${Math.floor((range(a, d).length - 1 + lead) / 7) + 1}">${dateLabel(d, { month: 'short' })}</span>`; }).join('');
  return `${head('var(--ac)', `${y} at a glance`, ok.length ? `${plural(ok.length, 'day')} tracked · ${pct(ok.reduce((s, x) => s + x.score, 0) / ok.length)} on average · ${plural(ok.filter(x => x.perfect).length, 'perfect day')}` : 'Nothing tracked this year', `<span style="display:flex;gap:4px"><button class="btn icon sm ghost" data-yr="${y - 1}" ${String(y) <= T.first.slice(0, 4) ? 'disabled' : ''} aria-label="Year before">${icon('left', 15)}</button><button class="btn icon sm ghost" data-yr="${y + 1}" ${String(y) >= td.slice(0, 4) ? 'disabled' : ''} aria-label="Year after">${icon('right', 15)}</button></span>`)}
    <div class="hx-sc"><div class="hx-yr"><div class="hx-ym">${months}</div><div class="hx-yd">${'<i class="x"></i>'.repeat(lead)}${ds.map((d, i) => { const x = q[i]; return `<button type="button" tabindex="-1" class="l${!x || x.score == null ? 'n' : lv(x.score)} ${d === td ? 'now' : ''}" data-day="${d}" ${!x ? 'disabled' : ''} data-tip="${esc(`${dateLabel(d)} · ${!x || x.score == null ? 'nothing due' : `${pct(x.score)}, ${x.done} of ${x.n}`}`)}"></button>`; }).join('')}</div></div></div>
    <div class="hx-lg end"><span>Less</span>${[0, 1, 2, 3, 4, 5].map(i => `<b class="l${i}"></b>`).join('')}<span>Perfect</span></div>`;
}
// Bars for the days, a line for the 7-day average, one 0 to 100% scale, and a readout under the pointer.
function trend(el, T) {
  const td = today(), from = ui.days ? [addDays(td, -ui.days + 1), T.first].sort()[1] : T.first, set = new Map(T.settled(addDays(from, -6), td).map(x => [x.d, x])), ds = range(from, td);
  if (ds.length < 2) { el.innerHTML = '<p class="empty">Come back tomorrow: two days make a trend.</p>'; return; }
  const W = 1000, H = 220, pts = ds.map((d, i) => { const w = range(addDays(d, -6), d).map(x => set.get(x)).filter(Boolean); return { d, x: (i + 0.5) / ds.length * W, q: set.get(d), a: w.length ? w.reduce((s, x) => s + x.score, 0) / w.length : null }; });
  const Y = v => H - v * (H - 8), seg1 = []; let cur = []; for (const p of pts) { if (p.a == null) { if (cur.length) seg1.push(cur); cur = []; } else cur.push(p); } if (cur.length) seg1.push(cur);
  const bw = Math.max(1.5, Math.min(16, W / ds.length - Math.min(3, W / ds.length * 0.3))), line = s => s.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${Y(p.a).toFixed(1)}`).join('');
  el.innerHTML = `<div class="hx-tr"><div class="hx-ty"><span>100%</span><span>50%</span><span>0</span></div><div class="hx-tp"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="htg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--ac)" stop-opacity=".28"/><stop offset="1" stop-color="var(--ac)" stop-opacity="0"/></linearGradient></defs>
    ${[1, 0.5].map(v => `<line x1="0" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" class="g"/>`).join('')}${pts.map(p => (p.q ? `<rect x="${(p.x - bw / 2).toFixed(1)}" y="${Y(p.q.score).toFixed(1)}" width="${bw.toFixed(1)}" height="${(p.q.score * (H - 8)).toFixed(1)}" rx="1.5" class="${p.q.perfect ? 'full' : ''}"/>` : '')).join('')}
    ${seg1.map(s => `<path d="${line(s)}L${s.at(-1).x},${H}L${s[0].x},${H}Z" fill="url(#htg)"/><path d="${line(s)}" class="ln"/>`).join('')}</svg><div class="hx-tx"></div><div class="hx-tt"></div></div></div><div class="hx-tl2"><span>${md(ds[0])}</span>${ds.length > 20 ? `<span>${md(ds[Math.floor(ds.length / 2)])}</span>` : ''}<span>Today</span></div>`;
  const box = $('.hx-tp', el), x = $('.hx-tx', el), tt = $('.hx-tt', el);
  box.onpointermove = e => { const r = box.getBoundingClientRect(), p = pts[Math.max(0, Math.min(pts.length - 1, Math.floor((e.clientX - r.left) / r.width * pts.length)))], px = p.x / W * r.width; box.classList.add('hov'); x.style.left = px + 'px'; tt.style.left = Math.max(66, Math.min(r.width - 66, px)) + 'px'; tt.innerHTML = `<small>${dateLabel(p.d)}</small><b>${p.q ? pct(p.q.score) : '—'}</b><span>${p.q ? `${p.q.done} of ${p.q.n} done` : p.d === td ? 'still open' : 'nothing due'}</span>${p.a != null ? `<span>7 days: ${pct(p.a)}</span>` : ''}`; };
  box.onpointerleave = () => box.classList.remove('hov');
}

// ---------- all habits ----------
function allTab(T) {
  const live = S.habits.filter(h => !h.archived), arch = S.habits.filter(h => h.archived), n = ui.sel.size, one = [...ui.sel].map(habitOf).filter(Boolean);
  const row = h => { const s = T.streak(h); return `<div class="hx-row ${ui.sel.has(h.id) ? 'sel' : ''} ${isPaused(h) ? 'paused' : ''}" data-row="${h.id}" style="--c:${h.color}">${h.archived ? '<span></span>' : `<button type="button" class="hx-grip" data-grip aria-label="Move ${esc(h.name)}. Drag, or press the arrow keys">${icon('grid', 14)}</button>`}<button type="button" class="cbx ${ui.sel.has(h.id) ? 'on' : ''}" data-sel="${h.id}" role="checkbox" aria-checked="${ui.sel.has(h.id)}" aria-label="Select ${esc(h.name)}">${ui.sel.has(h.id) ? icon('check', 11, 3) : ''}</button>
    <button type="button" class="hx-rb" data-open="${h.id}"><span class="hx-ic">${hico(h.icon, 18)}</span><span><b>${esc(h.name)}</b><small>${esc(goalText(h))} · ${freqText(h)}${h.cat ? ` · ${esc(h.cat)}` : ''}${isPaused(h) ? ' · Paused' : ''}</small></span></button><span class="hx-rs">${h.archived ? `Archived ${md(h.archived)}` : since(h, s)}</span>
    <span class="hx-ra">${h.archived ? `<button class="btn sm" data-a="arch">Bring back</button>` : `<button class="btn icon sm ghost" data-a="edit" data-tip="Edit" aria-label="Edit">${icon('edit', 15)}</button><button class="btn icon sm ghost" data-a="dup" data-tip="Duplicate" aria-label="Duplicate">${icon('copy', 15)}</button><button class="btn icon sm ghost" data-a="pause" data-tip="${isPaused(h) ? 'Resume' : 'Pause'}" aria-label="${isPaused(h) ? 'Resume' : 'Pause'}">${icon(isPaused(h) ? 'play' : 'pause', 15)}</button><button class="btn icon sm ghost" data-a="arch" data-tip="Archive, keep its history" aria-label="Archive">${icon('folder', 15)}</button>`}<button class="btn icon sm ghost dn" data-a="del" data-tip="Delete" aria-label="Delete">${icon('trash', 15)}</button></span></div>`; };
  return `<div class="card"><div class="card-h"><div><h3><span class="dotc" style="--c:var(--ac)"></span>${plural(live.length, 'habit')}</h3><p>Drag to put them in your order. Everything you remove can be undone.</p></div><div style="display:flex;gap:6px"><button class="btn sm" data-x="csv">${icon('download', 14)} CSV</button><button class="btn sm" data-x="more" aria-label="More">${icon('more', 14)}</button></div></div>
    <div id="hrows">${live.map(row).join('') || '<p class="empty">Nothing here. Add your first habit.</p>'}</div>
    ${arch.length ? `<details class="hx-rest" ${ui.arch ? 'open' : ''} id="harch"><summary>${plural(arch.length, 'archived habit')}</summary>${arch.map(row).join('')}</details>` : ''}</div>
    ${n ? `<div class="hx-bar"><span><b>${n}</b> picked</span><button class="btn sm ghost" data-m="all">All</button><button class="btn sm ghost" data-m="none">None</button><span style="flex:1"></span><button class="btn sm" data-m="pause">${one.every(isPaused) ? 'Resume' : 'Pause'}</button><button class="btn sm" data-m="arch">${one.every(h => h.archived) ? 'Bring back' : 'Archive'}</button><button class="btn sm" data-m="clear">Clear history</button><button class="btn sm danger" data-m="del">${icon('trash', 14)} Delete</button></div>` : ''}`;
}
function csv() {
  const T = track(), q = v => { const s = v == null ? '' : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : /^[=+@-]/.test(s) && Number.isNaN(+s) ? `'${s}` : s; }, rows = [['date', 'habit', 'group', 'state', 'value', 'goal', 'unit', 'note']];
  for (const h of T.habits) for (const d of range(h.created, today())) { const st = T.state(h, d); if (st.s !== 'off' && st.s !== 'free') rows.push([d, h.name, h.cat, say(h, st).split(' · ')[0].toLowerCase(), st.v, h.goal, h.kind === 'time' ? 'min' : h.unit, S.hlog[d]?.note?.[h.id]]); }
  download(`habits-${today()}.csv`, '\ufeff' + rows.map(r => r.map(q).join(',')).join('\n'), 'text/csv');
}
// Press the grip and drag; the row follows and the others make room.
function drag(e, grip) {
  const row = grip.closest('.hx-row'), box = row.parentElement; e.preventDefault(); row.classList.add('mv'); grip.setPointerCapture(e.pointerId);
  const mv = ev => { const r = [...box.children].find(x => x !== row && ev.clientY < x.getBoundingClientRect().bottom && ev.clientY > x.getBoundingClientRect().top); if (r) r.offsetTop < row.offsetTop ? r.before(row) : r.after(row); };
  const up = () => { grip.removeEventListener('pointermove', mv); row.classList.remove('mv'); order(box); };
  grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up, { once: true }); grip.addEventListener('pointercancel', up, { once: true });
}
const order = box => { const l = $$('.hx-row', box).map((r, i) => { const h = habitOf(r.dataset.row); return h.order === i ? null : { ...h, order: i }; }).filter(Boolean); if (l.length) saveHabits(l); };

// ---------- page ----------
const hello = () => `<div class="card hx-new"><div class="hx-orb">${['shield-check', 'dumbbell', 'moon-star', 'brain', 'book-open', 'glass-water', 'target', 'flame'].map((n, i) => `<span style="--i:${i};--c:${['#2fe6a0', '#ff7a1a', '#7c5cff', '#a45cff', '#fbbf24', '#38bdf8', '#5a94ff', '#ff5468'][i]}">${hico(n, 20)}</span>`).join('')}<b>${icon('check', 40, 2)}</b></div>
  <h2>Discipline you can see</h2><p>Track what you do every day, watch the streaks grow, and find out what it does for your trading. Start with three. Fewer habits kept beat many forgotten.</p><div><button class="btn ac" data-new>${icon('plus', 15, 2.2)} Add habits</button></div></div>`;
function draw() {
  if (!root) return;
  const T = track(), box = $('#hbx', root), none = !S.habits.length;
  for (const id of ui.sel) if (!habitOf(id)) ui.sel.delete(id);
  $$('.tabs button', root).forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab));
  $('.tabs', root).hidden = none;
  const left = $('.hx-gd.month', box)?.parentElement.scrollLeft; // a tick doesn't move the board
  swap(box, none ? hello() : { today: todayTab, board: boardTab, stats: statsTab, all: allTab }[ui.tab](T));
  if (!none && ui.tab === 'stats') trend($('#htr', box), T);
  const sc = $('.hx-gd.month', box)?.parentElement, now = sc && $('.hx-gt.now', sc); if (sc) sc.scrollLeft = left ?? (now ? now.offsetLeft + now.offsetWidth * 2.2 - sc.clientWidth : 0);
  const yr = $('.hx-yr', box)?.parentElement, n2 = yr && $('.now', yr); if (n2) yr.scrollLeft = n2.offsetLeft - yr.clientWidth * 0.7;
}
function render(el, { sub } = {}) {
  root = el; ui.d = null; if (TABS.some(t => t[0] === sub)) ui.tab = sub;
  el.innerHTML = `<div class="pg hx"><header class="ph"><div><h1>Habits</h1><p>${dateLabel(today(), { weekday: 'long', day: 'numeric', month: 'long' })}. Small things, every day.</p></div><div class="ph-r"><button class="btn ac" data-new>${icon('plus', 15, 2.2)} Add habit</button></div></header>
    <nav class="tabs" aria-label="Habits">${TABS.map(([k, l]) => `<button type="button" data-tab="${k}">${l}</button>`).join('')}</nav><div id="hbx"></div></div>`;
  draw(); cellEvents(el);
  el.addEventListener('input', e => {
    const g = e.target.closest('[data-seg]')?.dataset.seg; if (!g) return; const v = segVal(el, g);
    if (g === 'hby') ui.by = v; if (g === 'hbd') { ui.board = v; ui.at = null; } if (g === 'hdays') ui.days = +v; keep(); draw();
  });
  el.addEventListener('contextmenu', e => { const c = e.target.closest('.hx-h'); if (c) { e.preventDefault(); dayMenu(habitOf(c.dataset.h), day(), $('.hx-more', c), true); } });
  el.addEventListener('click', async e => {
    const q = s => e.target.closest(s), d = day(); let b;
    if (q('[data-new]')) return newHabit();
    if ((b = q('[data-do]'))) return toggle(habitOf(b.dataset.do), d, b);
    if ((b = q('[data-b]'))) { const h = habitOf(b.dataset.id); return bump(h, d, +b.dataset.b * (h.step || 1), b); }
    if ((b = q('[data-slip]'))) { const h = habitOf(b.dataset.slip); await bump(h, d, 1, b); if (track().state(h, d).s === 'miss') toast('Logged. Slipping once isn’t failing', { action: 'Undo', onAction: () => bump(h, d, -1) }); return; }
    if ((b = q('[data-tm]'))) { const h = habitOf(b.dataset.tm), t = timer(); if (t?.id === h.id) return stopTimer(b); if (d !== today()) return toast('The timer runs for today. For another day, set the minutes from the menu'); return startTimer(h); }
    if ((b = q('[data-amt]'))) { const h = habitOf(b.dataset.amt); return popMenu([], b.getBoundingClientRect(), { input: h.unit || 'Amount', filter: v => { const n = parseFloat(v.replace(',', '.')); return n >= 0 && n <= 1e6 ? [{ label: `Set to ${amount(h, n)}`, n }] : []; }, onPick: it => setVal(h, d, it.n || null, b) }); }
    if ((b = q('[data-menu]'))) return dayMenu(habitOf(b.dataset.menu), d, b, true);
    if ((b = q('[data-day]'))) { ui.d = b.dataset.day === today() ? null : b.dataset.day; if (ui.tab !== 'today') { ui.tab = 'today'; keep(); scrollTo(0, 0); } return draw(); }
    if ((b = q('[data-wk]'))) { const n = addDays(d, +b.dataset.wk); ui.d = n >= today() ? null : n; return draw(); }
    if (q('[data-hide]')) { ui.hide = !ui.hide; keep(); return draw(); }
    if ((b = q('[data-at]'))) { ui.at = b.dataset.at; return draw(); }
    if ((b = q('[data-yr]'))) { ui.year = +b.dataset.yr; $('#hyr', el).innerHTML = year(track()); return; }
    if ((b = q('[data-sort]'))) { const k = b.dataset.sort; ui.sort = [k, ui.sort[0] === k ? -ui.sort[1] : k === 'name' ? 1 : -1]; return draw(); }
    if ((b = q('.tabs [data-tab], .hx-tip[data-tab]'))) { ui.tab = b.dataset.tab; ui.sel.clear(); keep(); scrollTo(0, 0); return draw(); }
    if ((b = q('[data-sel]'))) { const id = b.dataset.sel; ui.sel.has(id) ? ui.sel.delete(id) : ui.sel.add(id); return draw(); }
    if ((b = q('[data-a]'))) { const h = habitOf(b.closest('[data-row]').dataset.row), a = b.dataset.a; return a === 'edit' ? editHabit(h) : a === 'dup' ? dup(h) : a === 'pause' ? pauseHabits([h]) : a === 'arch' ? archiveHabits([h]) : removeHabits([h]); }
    if ((b = q('[data-m]'))) { const l = [...ui.sel].map(habitOf), a = b.dataset.m; if (a === 'all') { S.habits.forEach(h => ui.sel.add(h.id)); return draw(); } ui.sel.clear(); return a === 'pause' ? pauseHabits(l) : a === 'arch' ? archiveHabits(l) : a === 'clear' ? clearHistory(l) : a === 'del' ? removeHabits(l) : draw(); }
    if ((b = q('[data-x]'))) return b.dataset.x === 'csv' ? csv() : popMenu([{ label: 'Clear all history', sub: 'Keeps the habits, starts from zero', glyph: icon('refresh', 15), run: () => clearHistory(S.habits) }, { label: 'Delete all habits', danger: true, glyph: icon('trash', 15), run: () => removeHabits(S.habits) }], b.getBoundingClientRect(), { onPick: it => S.habits.length && it.run() });
    if ((b = q('[data-open]'))) return openHabit(b.dataset.open);
  });
  el.addEventListener('toggle', e => { if (e.target.id === 'harch') ui.arch = e.target.open; }, true);
  el.addEventListener('pointerdown', e => { const g = e.target.closest('[data-grip]'); if (g) drag(e, g); });
  el.addEventListener('keydown', e => { const g = e.target.closest?.('[data-grip]'), up = e.key === 'ArrowUp', id = g?.closest('.hx-row').dataset.row; if (!g || !(up || e.key === 'ArrowDown')) return; e.preventDefault(); const r = g.closest('.hx-row'), o = up ? r.previousElementSibling : r.nextElementSibling; if (o) { up ? o.before(r) : o.after(r); order(r.parentElement); setTimeout(() => $(`[data-row="${id}"] [data-grip]`, el)?.focus(), 60); } });
  addEventListener('htimer', draw);
  iv = setInterval(() => { const t = timer(); if (!t) return; $$('[data-ran]', el).forEach(x => { x.textContent = clock(ran(t)); }); $('[data-ring="run"]', el)?.style.setProperty('--p', Math.min(100, ran(t) / (habitOf(t.id).goal || 1) * 100)); }, 1000);
}
const dup = h => saveHabits([{ ...structuredClone(h), id: crypto.randomUUID().replace(/-/g, '').slice(0, 20), name: (h.name + ' copy').slice(0, 80), created: today(), paused: [], order: S.habits.length }]).then(() => toast(`${h.name} duplicated`));
function destroy() { clearInterval(iv); removeEventListener('htimer', draw); closeMenu(); root = null; ui.sel.clear(); }
export default { render, destroy, refresh: draw };
