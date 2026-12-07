// Pure trade math + killzone times. No DOM: shared by app.js and test.js.
const NYF = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23',
  year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });

const J = {
  // ICT killzones, New York wall-clock hours
  KZ: [{ name: 'London', a: 2, b: 5 }, { name: 'NY AM', a: 7, b: 10 }],

  ymd: d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,

  // Actual P&L $ (if given with risk) wins over prices: covers partials and fees.
  rOf(t) {
    if (t.pnl != null && t.risk) return t.pnl / t.risk;
    if (t.entry == null || t.stop == null || t.exit == null || t.entry === t.stop) return null;
    return (t.exit - t.entry) / (t.entry - t.stop); // same formula for long and short
  },
  usdOf(t) {
    if (t.pnl != null) return t.pnl;
    const r = J.rOf(t);
    return r != null && t.risk ? r * t.risk : null;
  },
  plannedRR(t) {
    if (t.entry == null || t.stop == null || t.target == null || t.entry === t.stop) return null;
    return (t.target - t.entry) / (t.entry - t.stop);
  },

  stats(ts) {
    const sum = a => a.reduce((x, y) => x + y, 0), avg = a => (a.length ? sum(a) / a.length : null);
    const c = ts.filter(t => J.rOf(t) != null), rs = c.map(J.rOf);
    const w = rs.filter(r => r > 0.05).length, l = rs.filter(r => r < -0.05).length;
    const gw = sum(rs.filter(r => r > 0)), gl = -sum(rs.filter(r => r < 0));
    const broke = c.filter(t => t.rules === false).map(J.rOf);
    const kept = ts.filter(t => t.rules !== false).length;
    return {
      n: ts.length, closed: c.length, w, l, be: c.length - w - l,
      win: w + l ? w / (w + l) : null, avgR: avg(rs), totR: sum(rs),
      best: rs.length ? Math.max(...rs) : null, pf: gl ? gw / gl : null,
      usd: sum(ts.map(t => J.usdOf(t) || 0)),
      kept, rules: ts.length ? kept / ts.length : null,
      rKept: avg(c.filter(t => t.rules !== false).map(J.rOf)), rBroke: avg(broke), sumBroke: sum(broke),
    };
  },
  group(ts, key) {
    const m = {};
    ts.forEach(t => (m[t[key] || '—'] ??= []).push(t));
    return Object.entries(m).map(([k, v]) => ({ k, ts: v, ...J.stats(v) })).sort((a, b) => b.totR - a.totR);
  },

  ny(d) { const p = {}; NYF.formatToParts(d).forEach(x => (p[x.type] = +x.value)); return p; },
  // Next two killzone windows (current one included) as real Date objects.
  // shortcut: NY offset is taken at `now + i days`, so a window on a DST-switch day can be off by 1h; fine for a timer.
  killzones(now) {
    const out = [];
    for (let i = 0; i < 5 && out.length < 2; i++) {
      const base = new Date(+now + i * 864e5), p = J.ny(base);
      const wall = Date.UTC(p.year, p.month - 1, p.day);
      if ([0, 6].includes(new Date(wall).getUTCDay())) continue;
      const off = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(base / 1000) * 1000;
      for (const k of J.KZ) {
        const start = new Date(wall + k.a * 36e5 - off), end = new Date(wall + k.b * 36e5 - off);
        if (end > now) out.push({ name: k.name, start, end });
      }
    }
    return out.slice(0, 2);
  },
};
if (typeof module !== 'undefined') module.exports = J;
