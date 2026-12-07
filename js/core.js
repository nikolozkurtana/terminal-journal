// Pure trade math and date helpers. No DOM, no storage: imported by the app and by test.mjs.

// ---------- dates (local YYYY-MM-DD strings) ----------
export const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
export const mondayOf = s => { const d = parseYmd(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); };
export const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 864e5);
export const minutesBetween = (a, b) => {
  if (!/^\d\d:\d\d$/.test(a || '') || !/^\d\d:\d\d$/.test(b || '')) return null;
  const m = (+b.slice(0, 2) * 60 + +b.slice(3)) - (+a.slice(0, 2) * 60 + +a.slice(3));
  return m < 0 ? m + 1440 : m; // trade held over midnight
};
export const chrono = (a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''));

// ---------- trade math ----------
const has = v => typeof v === 'number' && Number.isFinite(v);
export const dirOf = t => (has(t.entry) && has(t.stop) && t.entry !== t.stop ? (t.entry > t.stop ? 1 : -1) : 0);
export const stopPts = t => (has(t.entry) && has(t.stop) && t.entry !== t.stop ? Math.abs(t.entry - t.stop) : null);

// $ at risk: contracts × stop distance × $ per point, or the manual risk $ (CFDs, old entries).
export function riskOf(t) {
  const sp = stopPts(t);
  if (sp && t.contracts > 0 && t.pv > 0) return sp * t.contracts * t.pv;
  return t.risk > 0 ? t.risk : null;
}
// R from prices only (ignores fees).
export function priceR(t) {
  const sp = stopPts(t);
  return sp && has(t.exit) ? ((t.exit - t.entry) * dirOf(t)) / sp : null;
}
// Net $ result: manual P&L wins (partials, broker statement); else prices × size − fees.
export function usdOf(t) {
  if (has(t.pnl)) return t.pnl;
  const fees = has(t.fees) ? t.fees : 0, d = dirOf(t);
  if (has(t.exit) && d && t.contracts > 0 && t.pv > 0) return (t.exit - t.entry) * d * t.contracts * t.pv - fees;
  const r = priceR(t);
  return r != null && t.risk > 0 ? r * t.risk - fees : null;
}
// Net R: $ result ÷ $ risked when both are known, so fees count against you.
export function rOf(t) {
  const risk = riskOf(t), u = usdOf(t);
  return risk && u != null ? u / risk : priceR(t);
}
export function plannedRR(t) {
  const sp = stopPts(t);
  return sp && has(t.target) ? ((t.target - t.entry) * dirOf(t)) / sp : null;
}
export const isClosed = t => rOf(t) != null;
export const outcome = r => (r == null ? 'open' : r > 0.05 ? 'win' : r < -0.05 ? 'loss' : 'be');
// Whole contracts that fit a $ budget for a given stop.
export const sizeFor = (budget, sp, pv) => (budget > 0 && sp > 0 && pv > 0 ? Math.floor(budget / (sp * pv) + 1e-9) : null);

// ---------- aggregates ----------
const sum = a => a.reduce((x, y) => x + y, 0);
const avg = a => (a.length ? sum(a) / a.length : null);

export function stats(ts) {
  const c = ts.filter(isClosed).sort(chrono), rs = c.map(rOf);
  const wins = rs.filter(r => r > 0.05), losses = rs.filter(r => r < -0.05);
  let cum = 0, peak = 0, dd = 0, cw = 0, cl = 0, ws = 0, ls = 0;
  for (const r of rs) {
    cum += r; peak = Math.max(peak, cum); dd = Math.min(dd, cum - peak);
    if (r > 0.05) { cw++; cl = 0; } else if (r < -0.05) { cl++; cw = 0; }
    ws = Math.max(ws, cw); ls = Math.max(ls, cl);
  }
  const gw = sum(wins), gl = -sum(losses);
  const broke = c.filter(t => t.rules === false).map(rOf), kept = ts.filter(t => t.rules !== false).length;
  const us = c.map(t => usdOf(t) ?? 0);
  return {
    n: ts.length, closed: c.length, open: ts.length - c.length,
    w: wins.length, l: losses.length, be: c.length - wins.length - losses.length,
    win: wins.length + losses.length ? wins.length / (wins.length + losses.length) : null,
    totR: sum(rs), avgR: avg(rs), usd: sum(us), avgUsd: avg(us),
    avgWin: avg(wins), avgLoss: avg(losses),
    best: rs.length ? Math.max(...rs) : null, worst: rs.length ? Math.min(...rs) : null,
    pf: gl ? gw / gl : gw ? Infinity : null,
    maxDD: dd, winStreak: ws, lossStreak: ls, curStreak: cw || -cl,
    kept, rules: ts.length ? kept / ts.length : null,
    rKept: avg(c.filter(t => t.rules !== false).map(rOf)), rBroke: avg(broke), sumBroke: sum(broke), nBroke: broke.length,
  };
}

// Group trades by a field or function; a function returning an array puts the trade in every group it names.
export function group(ts, key) {
  const f = typeof key === 'function' ? key : t => t[key];
  const m = new Map();
  for (const t of ts) {
    let ks = f(t);
    if (!Array.isArray(ks)) ks = [ks];
    for (const k of ks) {
      const kk = k == null || k === '' ? '—' : String(k);
      if (!m.has(kk)) m.set(kk, []);
      m.get(kk).push(t);
    }
  }
  return [...m].map(([k, v]) => ({ k, ts: v, ...stats(v) }));
}

// Cumulative R series with drawdown, one point per closed trade.
export function equity(ts) {
  let cum = 0, peak = 0;
  return ts.filter(isClosed).sort(chrono).map(t => {
    const r = rOf(t); cum += r; peak = Math.max(peak, cum);
    return { t, r, cum, dd: cum - peak };
  });
}

export function histogram(rs, step = 0.5, lo = -2, hi = 4) {
  const bins = [];
  for (let x = lo; x < hi - 1e-9; x += step) bins.push({ from: x, to: x + step, n: 0 });
  for (const r of rs) {
    const i = Math.min(bins.length - 1, Math.max(0, Math.floor((r - lo) / step)));
    bins[i].n++;
  }
  return bins;
}

// ---------- sessions (ICT windows, New York time) ----------
const NYF = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', hour: 'numeric', minute: 'numeric' });
export const SESSIONS = ['Asia', 'London', 'NY AM', 'NY PM', 'Other'];
export function sessionAt(date, time) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date || '') || !/^\d\d:\d\d$/.test(time || '')) return '';
  const p = {};
  NYF.formatToParts(new Date(`${date}T${time}`)).forEach(x => (p[x.type] = +x.value));
  const m = (p.hour % 24) * 60 + p.minute;
  if (m >= 20 * 60) return 'Asia';
  if (m >= 2 * 60 && m < 5 * 60) return 'London';
  if (m >= 7 * 60 && m < 11 * 60) return 'NY AM';
  if (m >= 13 * 60 + 30 && m < 16 * 60) return 'NY PM';
  return 'Other';
}

// ---------- notes ----------
export const linksIn = text => [...String(text || '').matchAll(/\[\[([^\]\n]{1,80})\]\]/g)].map(m => m[1].trim().toLowerCase());
