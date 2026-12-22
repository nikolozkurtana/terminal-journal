// Habits: what counts on which day, streaks, strength, scores and what they mean. No screen and no storage in here, so test.mjs can check it.
import { addDays, mondayOf, daysBetween, parseYmd, hasPlan, hasReview, rOf, isClosed, usdOf } from './core.js';

export const MILES = [3, 7, 14, 21, 30, 66, 100, 180, 365];
export const wd = s => (parseYmd(s).getDay() + 6) % 7; // Monday is 0
export const range = (a, b) => { const r = []; if (/^\d{4}-\d\d-\d\d$/.test(a) && /^\d{4}-/.test(b)) for (let d = a; d <= b && d > '1'; d = addDays(d, 1)) r.push(d); return r; }; // anything that isn't a date gives no days, never an endless loop
const COUNTS = new Set(['done', 'mini', 'part', 'miss', 'open']); // the states a score is made of
const HELD = new Set(['done', 'mini']); // the states that keep a streak
const OFF = { s: 'off', p: 0, v: null };
export const word = v => (v == null ? 'No data yet' : v >= 0.9 ? 'Iron' : v >= 0.75 ? 'Solid' : v >= 0.6 ? 'Building' : v >= 0.4 ? 'Shaky' : 'Slipping');

// Habits the journal answers by itself. Null: that day has nothing to say (no trades), so it doesn't count either way.
export const AUTO = {
  plan: 'Wrote a plan', checklist: 'Finished the checklist', review: 'Reviewed the day', rules: 'Followed my rules on every trade', max: 'Stayed within my max trades',
  revenge: 'No revenge trades', loss: 'Stopped at my daily loss limit', grade: 'Graded every trade', shot: 'Saved a chart for every trade', study: 'Study room minutes',
};
const FINAL = new Set(['rules', 'max', 'revenge', 'loss']); // once broken, the rest of the day can't mend it
export function autoFrom({ trades, days, study = {}, maxTrades = 0, dailyLossR = 0, checklist = 0 }) {
  const by = new Map();
  for (const t of trades) if (t.test !== 'back') { const l = by.get(t.date); if (l) l.push(t); else by.set(t.date, [t]); }
  const each = f => d => (by.has(d) ? +f(by.get(d)) : null);
  return {
    plan: d => +hasPlan(days[d]), review: d => +hasReview(days[d]), checklist: d => (checklist ? +((days[d]?.routine || []).length >= checklist) : null),
    rules: each(l => l.every(t => t.rules !== false)), max: each(l => !maxTrades || l.length <= maxTrades), grade: each(l => l.every(t => t.grade)), shot: each(l => l.every(t => t.imgIds?.length)),
    revenge: each(l => !l.some(t => t.exec?.revenge || (t.mistakes || []).includes('Revenge trade'))),
    loss: each(l => !dailyLossR || l.reduce((s, t) => s + (rOf(t) || 0), 0) >= -dailyLossR - 0.005), study: d => study[d] || 0,
  };
}

// Everything one page needs to know about the habits, worked out once per change (state() remembers its answers).
export function tracker({ habits, log, auto = {}, today }) {
  const memo = new Map();
  const active = (h, d) => d >= h.created && (!h.archived || d < h.archived) && !(h.paused || []).some(([a, b]) => d >= a && (!b || d < b));
  const planned = (h, d) => (h.freq === 'days' ? h.days.includes(wd(d)) : h.freq === 'trading' ? wd(d) < 5 : h.freq === 'every' ? daysBetween(h.created, d) % Math.max(1, h.n) === 0 : true);
  // One day, looked at alone: done, mini (the small version), part, miss, open (today, still time), skip or off.
  function raw(h, d) {
    if (!active(h, d)) return OFF;
    const L = log[d];
    if (L?.skip?.[h.id] != null) return { s: 'skip', p: 0, v: null, why: L.skip[h.id] };
    const v = (h.auto ? auto[h.auto]?.(d) : L?.v?.[h.id]) ?? null;
    if (h.auto && v == null) return OFF;
    if (h.kind === 'avoid') return v == null ? (d < today ? { s: 'done', p: 1, v } : { s: 'open', p: 0, v }) : v <= h.goal ? { s: 'done', p: 1, v } : { s: 'miss', p: 0, v }; // kept unless a slip is logged
    const p = Math.min(1, (v || 0) / (h.goal || 1));
    if (p < 1 && L?.mini?.[h.id]) return { s: 'mini', p: Math.max(p, 0.5), v };
    return { s: p >= 1 ? 'done' : d >= today && !(FINAL.has(h.auto) && v === 0) ? 'open' : p > 0 ? 'part' : 'miss', p, v };
  }
  const usable = (h, d) => active(h, d) && log[d]?.skip?.[h.id] == null;
  // How many times this week, out of how many. A week that is cut short (new habit, pause, skipped days) asks for less.
  function week(h, d) {
    const m = mondayOf(d), ds = range(m, addDays(m, 6)), n = ds.filter(x => usable(h, x)).length;
    return { m, quota: n === 7 ? h.n : Math.min(n, Math.ceil((h.n * n) / 7)), done: ds.filter(x => x <= today && HELD.has(raw(h, x).s)).length };
  }
  // The day as it counts. extra: done without being asked. free: a weekly habit that can still wait.
  function state(h, d) {
    const k = h.id + d;
    if (!memo.has(k)) memo.set(k, work(h, d));
    return memo.get(k);
  }
  function work(h, d) {
    const r = raw(h, d);
    if (r.s === 'off' || r.s === 'skip') return r;
    if (h.freq !== 'week') return planned(h, d) ? r : HELD.has(r.s) && r.v ? { ...r, s: 'extra' } : { ...OFF, v: r.v };
    const w = week(h, d), before = range(w.m, addDays(d, -1)).filter(x => HELD.has(raw(h, x).s)).length, need = w.quota - before;
    if (HELD.has(r.s)) return need > 0 ? r : { ...r, s: 'extra' };
    if (need > 0 && need >= range(d, addDays(w.m, 6)).filter(x => usable(h, x)).length) return r; // no slack left: today it has to happen
    return { ...r, s: 'free' };
  }
  const live = habits.filter(h => !h.archived || h.archived > today);
  // A day's score: the share of what was due that got done, heavier habits counting more, half-done ones in part.
  function day(d, list = habits) {
    let w = 0, got = 0, n = 0, done = 0, open = 0;
    for (const h of list) {
      const st = state(h, d); if (!COUNTS.has(st.s)) continue;
      n++; w += h.w || 1; got += st.p * (h.w || 1); if (st.s === 'done') done++; if (st.s === 'open') open++;
    }
    return { d, score: w ? got / w : null, n, done, open, perfect: n > 0 && done === n };
  }
  const settled = (from, to, list) => range(from, to).map(d => day(d, list)).filter(x => x.score != null && !(x.d >= today && x.open)); // today counts once nothing is left open
  const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const score = (from, to, list) => mean(settled(from, to, list).map(x => x.score));
  // Runs of kept days (or weeks). Days off, skips and a today that is still open leave a run alone.
  function streak(h) {
    const runs = []; let run = null;
    const hit = d => { if (run) { run.n++; run.to = d; } else runs.push(run = { from: d, to: d, n: 1 }); };
    if (h.freq === 'week') {
      for (let m = mondayOf(h.created); m <= today; m = addDays(m, 7)) {
        const w = week(h, m), now = addDays(m, 7) > today, left = now ? range(today, addDays(m, 6)).filter(x => usable(h, x) && !HELD.has(raw(h, x).s)).length : 0;
        if (!w.quota) continue;
        if (w.done >= w.quota) hit(addDays(m, 6) > today ? today : addDays(m, 6)); else if (w.done + left < w.quota) run = null;
      }
    } else for (const d of range(h.created, today)) { const s = state(h, d).s; if (HELD.has(s)) hit(d); else if (s === 'miss' || s === 'part') run = null; }
    return { cur: run?.n || 0, best: Math.max(0, ...runs.map(r => r.n)), runs, unit: h.freq === 'week' ? 'week' : 'day' };
  }
  // How settled a habit is, 0 to 1: every kept day adds a little, every miss takes a little, recent days weigh most.
  // For a daily habit two weeks without a miss is about half way and two months is 95%.
  function strength(h, to = today) {
    const f = h.freq === 'week' ? h.n / 7 : h.freq === 'days' ? h.days.length / 7 : h.freq === 'trading' ? 5 / 7 : h.freq === 'every' ? 1 / Math.max(1, h.n) : 1, k = 0.5 ** (Math.sqrt(Math.min(1, f)) / 13);
    let s = 0; const step = p => { s = s * k + p * (1 - k); };
    if (h.freq === 'week') { for (let m = mondayOf(h.created); m <= to; m = addDays(m, 7)) { const w = week(h, m); if (w.quota && addDays(m, 6) < today) for (let i = 0; i < h.n; i++) step(Math.min(1, w.done / w.quota)); } }
    else for (const d of range(h.created, to)) { const st = state(h, d); if (COUNTS.has(st.s) && st.s !== 'open') step(st.p); }
    return s;
  }
  // Of the days it was due: how much got done.
  function rate(h, from, to) {
    const st = range(from > h.created ? from : h.created, to).map(d => state(h, d)).filter(x => COUNTS.has(x.s) && x.s !== 'open');
    return { n: st.length, kept: st.filter(x => HELD.has(x.s)).length, rate: mean(st.map(x => x.p)) };
  }
  const total = h => range(h.created, today).filter(d => { const x = state(h, d); return HELD.has(x.s) || x.s === 'extra'; }).length;
  // Perfect days in a row. A day with nothing due is skipped over.
  function perfect(from) {
    let cur = 0, best = 0, n = 0;
    for (const x of settled(from, today)) { if (x.perfect) { cur++; n++; best = Math.max(best, cur); } else cur = 0; }
    return { cur, best, n };
  }
  const split = (from, to, key) => { // average score by weekday, part of day or category
    const days = key === 'wd' ? null : [...new Set(habits.map(h => h[key] || ''))];
    if (!days) { const s = settled(from, to); return [...Array(7)].map((_, i) => { const a = s.filter(x => wd(x.d) === i); return { k: i, v: mean(a.map(x => x.score)), n: a.length }; }); }
    return days.map(k => { const l = habits.filter(h => (h[key] || '') === k), a = settled(from, to, l); return { k, v: mean(a.map(x => x.score)), n: a.length, habits: l.length }; }).filter(x => x.n);
  };
  // What a day looks like with this habit and without it: the score of all the others, or the day's trading.
  function lift(h, from, to, val) {
    const on = [], no = [], others = habits.filter(x => x !== h);
    for (const d of range(from > h.created ? from : h.created, to)) {
      const s = state(h, d).s; if (!HELD.has(s) && s !== 'extra' && s !== 'miss' && s !== 'part') continue;
      const v = val ? val(d) : day(d, others).score; if (v == null || (d >= today && !val)) continue;
      (HELD.has(s) || s === 'extra' ? on : no).push(v);
    }
    return { on: mean(on), off: mean(no), nOn: on.length, nOff: no.length, diff: on.length && no.length ? mean(on) - mean(no) : null };
  }
  const first = habits.reduce((m, h) => (h.created < m ? h.created : m), today);
  return { habits, live, today, first, active, state, week, day, settled, score, streak, strength, rate, total, perfect, split, lift };
}

// Results of the days you traded live: total in R or in the unit the caller asks for.
export function tradeDays(trades, val = rOf) {
  const m = new Map();
  for (const t of trades) if (t.test !== 'back' && isClosed(t) && val(t) != null) { const x = m.get(t.date) || { v: 0, n: 0, win: 0, usd: 0 }; x.v += val(t); x.usd += usdOf(t) || 0; x.n++; m.set(t.date, x); }
  return m;
}

// What the numbers say, most useful first: { id, tone: good | bad | info, title, body, hid }.
const DAY = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'], PART = { morning: 'Mornings', day: 'Afternoons', evening: 'Evenings', any: 'Anytime habits' };
const nm = h => (h.kind === 'avoid' && !/^(no|not|stop|quit|avoid)\b/i.test(h.name) ? `Avoiding ${h.name[0].toLowerCase()}${h.name.slice(1)}` : h.name);
const pc = v => Math.round(v * 100) + '%';
export function advice(T, { from, results, fmt = v => v.toFixed(2) + 'R' } = {}) {
  const out = [], to = T.today, add = (rank, tone, title, body, hid) => out.push({ rank, tone, title, body, hid }), ago = n => addDays(to, -n);
  from = from && from > T.first ? from : T.first;
  const yes = T.live.filter(h => { const s = T.state(h, ago(1)).s; return s === 'miss' && h.kind !== 'avoid' && !h.auto && T.state(h, to).s === 'open'; });
  if (yes.length) add(100, 'bad', 'Don’t miss twice', `${yes.slice(0, 3).map(h => h.name).join(', ')} slipped yesterday. One miss is an accident, two is the start of a new habit. Even the small version counts.`, yes[0].id);
  const all = T.score(from, to);
  if (T.live.filter(h => !h.auto).length > 7 && all != null && all < 0.6) add(90, 'bad', 'Too many at once', `You track ${T.live.length} habits and keep ${pc(all)} of them. Pause all but the three that matter most and add the rest back one at a time.`);
  for (const h of T.live) {
    const a = T.rate(h, ago(13), to), b = T.rate(h, ago(27), ago(14));
    if (a.n >= 5 && b.n >= 5 && Math.abs(a.rate - b.rate) >= 0.2) add(50 + Math.abs(a.rate - b.rate) * 40, a.rate < b.rate ? 'bad' : 'good', `${nm(h)} is ${a.rate < b.rate ? 'slipping' : 'taking hold'}`,
      `${pc(b.rate)} two weeks ago, ${pc(a.rate)} now.${a.rate < b.rate ? (h.mini ? ` Bad day? Do the small version: ${h.mini}.` : ' Make it smaller or tie it to something you already do.') : ''}`, h.id);
  }
  const w = T.split(from, to, 'wd').filter(x => x.n >= 3).sort((x, y) => x.v - y.v);
  if (w.length >= 5 && w.at(-1).v - w[0].v >= 0.15) add(48, 'info', `${DAY[w[0].k]} are your weak spot`, `You keep ${pc(w[0].v)} then, against ${pc(w.at(-1).v)} on ${DAY[w.at(-1).k]}. Plan that day the evening before, or ask less of it.`);
  const p = T.split(from, to, 'part').filter(x => x.n >= 7 && x.k !== 'any').sort((x, y) => x.v - y.v);
  if (p.length > 1 && p.at(-1).v - p[0].v >= 0.15) add(44, 'info', `${PART[p[0].k]} slip first`, `${pc(p[0].v)} kept, against ${pc(p.at(-1).v)} for ${PART[p.at(-1).k].toLowerCase()}. Move one of them to when you are strongest.`);
  const key = T.live.length > 2 ? T.live.map(h => ({ h, ...T.lift(h, from, to) })).filter(x => x.nOn >= 7 && x.nOff >= 7 && x.diff >= 0.12).sort((x, y) => y.diff - x.diff)[0] : null;
  if (key) add(60, 'good', `${nm(key.h)} carries the others`, `On days you do it you keep ${pc(key.on)} of everything else, on days you don’t ${pc(key.off)}. Protect this one first.`, key.h.id);
  if (results) {
    const hi = [], lo = []; for (const [d, r] of results) { if (d < from || d > to) continue; const s = T.day(d).score; if (s != null) (s >= 0.75 ? hi : lo).push(r.v); }
    const m = a => a.reduce((s, x) => s + x, 0) / a.length;
    if (hi.length >= 5 && lo.length >= 5 && Math.abs(m(hi) - m(lo)) > 1e-6) add(m(hi) > m(lo) ? 80 : 30, m(hi) > m(lo) ? 'good' : 'info', m(hi) > m(lo) ? 'Discipline pays' : 'Discipline isn’t showing in your trades yet',
      `Days you kept 75% or more of your habits made ${fmt(m(hi))} on average, the others ${fmt(m(lo))} (${hi.length} and ${lo.length} days).`);
  }
  const s = T.live.map(h => ({ h, s: T.streak(h) })).filter(x => x.s.cur >= 5 && x.s.best > x.s.cur && x.s.best - x.s.cur <= 3).sort((x, y) => y.s.best - x.s.best)[0];
  if (s) add(55, 'good', `${s.s.best - s.s.cur + 1} more for a new record`, `${nm(s.h)} is at ${s.s.cur} ${s.s.unit}s, your best is ${s.s.best}.`, s.h.id);
  return out.sort((x, y) => y.rank - x.rank);
}
