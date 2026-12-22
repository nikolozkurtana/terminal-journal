// Notes map: every trade, plan, review, lesson and note is a star orbiting a black hole.
// Drag to orbit, scroll / pinch to zoom, tap a star to open it. hole.js paints it on the graphics card; without WebGL2, plain() paints a simpler one.
// A second canvas on top holds the names and the selection ring.
import { rOf, linksIn, chrono, ymd, addDays, notePlain } from './core.js';
import { S, cfg, saveCfg } from './db.js';
import { $, esc, fu, uv, plural, icon, relDay, dateLabel, tog, layerCount } from './ui.js';
import { space, RS as HR } from './hole.js';
import { hasPlan, hasReview, firstLine, catColor, journalFeed, greet } from './parts.js';
import { openTrade } from './trade.js';
import { openNote } from './notes.js';
import { openWeek } from './journal.js';

// ---------- tiny math ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, k) => a + (b - a) * k;
const TAU = Math.PI * 2, RS = HR * 2.6; // RS: shadow radius of the hole in world units
const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const rng = seed => { let h = 1779033703; for (const ch of String(seed)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; };
const gauss = r => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(TAU * r());
const css2rgb = (() => { const c = document.createElement('canvas').getContext('2d'); return s => { c.fillStyle = '#000'; c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(s.replace(/var\((--[\w-]+)\)/, '$1')).trim() || s; const h = c.fillStyle; return h.startsWith('#') ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : [255, 255, 255]; }; })();

// ---------- textures ----------
function diskTex(S, inner, { hot = 1, streaks = 1600, seed = 'disk' } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), R = S / 2, r = rng(seed);
  g.translate(R, R);
  const grd = g.createRadialGradient(0, 0, R * inner, 0, 0, R);
  grd.addColorStop(0, `rgba(255,250,240,${hot})`); grd.addColorStop(0.08, 'rgba(255,234,200,.95)'); grd.addColorStop(0.28, 'rgba(255,190,115,.64)');
  grd.addColorStop(0.55, 'rgba(220,125,58,.28)'); grd.addColorStop(0.8, 'rgba(150,66,28,.09)'); grd.addColorStop(1, 'rgba(90,40,20,0)');
  g.fillStyle = grd; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.arc(0, 0, R * inner, 0, TAU, true); g.fill('evenodd');
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < streaks; i++) {
    const t = Math.pow(r(), 1.7), rad = R * (inner + t * (1 - inner)), a0 = r() * TAU, len = 0.15 + r() * 1.3;
    const al = Math.pow(1 - t, 1.4) * 0.16 * (0.3 + r());
    g.strokeStyle = `rgba(255,${Math.round(225 - 120 * t)},${Math.round(170 - 130 * t)},${al})`;
    g.lineWidth = (0.5 + r() * 1.8) * (S / 1024);
    g.beginPath(); g.arc(0, 0, rad, a0, a0 + len); g.stroke();
  }
  g.strokeStyle = 'rgba(255,252,245,.9)'; g.lineWidth = S * 0.005; g.beginPath(); g.arc(0, 0, R * inner * 1.015, 0, TAU); g.stroke();
  return c;
}
const sprites = new Map();
function glow(rgb) {
  const k = rgb.join(',');
  if (sprites.has(k)) return sprites.get(k);
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, `rgba(${k},1)`); grd.addColorStop(0.12, `rgba(${k},.85)`); grd.addColorStop(0.35, `rgba(${k},.22)`); grd.addColorStop(1, `rgba(${k},0)`);
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64); sprites.set(k, c); return c;
}
function nebula(W, H) {
  const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(W)); c.height = Math.max(2, Math.round(H));
  const g = c.getContext('2d'), r = rng('nebula');
  for (let i = 0; i < 70; i++) {
    const x = r() * W, y = H * (0.3 + r() * 0.7), rad = (0.06 + r() * 0.22) * W, warm = r() < 0.25, a = 0.025 + r() * 0.045;
    const grd = g.createRadialGradient(0, 0, 0, 0, 0, rad);
    grd.addColorStop(0, warm ? `rgba(160,128,112,${a})` : `rgba(150,152,168,${a})`); grd.addColorStop(1, 'rgba(0,0,0,0)');
    const rot = (r() - 0.5) * 0.5;
    g.fillStyle = grd;
    for (const wx of [x - W, x, x + W]) { // drawn three times so the texture tiles without a seam
      g.setTransform(1.9, 0, 0, 0.7, wx, y); g.rotate(rot); // stretched wisps of smoke, not round blobs
      g.fillRect(-rad, -rad, rad * 2, rad * 2);
    }
  }
  return c;
}

// ---------- graph from journal data ----------
const calm = (x, from, room) => (x <= from ? x : from + room * (1 - Math.exp((from - x) / room))); // grows freely up to `from`, then levels off at from + room
function build() {
  const G = [], nodes = [], byId = new Map(), links = [];
  const group = (key, name, color, items, unit = 'note') => { const g = { key, name, color, rgb: css2rgb(color), items, unit }; G.push(g); return g; };
  const trades = S.trades.filter(t => t.test !== 'back').sort(chrono);
  const days = Object.values(S.days).sort((a, b) => a.date.localeCompare(b.date));
  group('trades', 'Trades', '#ffffff', trades.map(t => { const r = rOf(t), v = uv(t);
    return { id: 't:' + t.id, sub: t.setup || 'No setup', title: t.setup || 'Trade', meta: `${relDay(t.date)} · ${t.instrument || ''} · ${v == null ? 'open' : fu(v)}`, text: t.notes,
      rgb: r == null ? [220, 220, 230] : r > 0.05 ? [47, 230, 160] : r < -0.05 ? [255, 84, 104] : [210, 210, 220], w: Math.min(3, Math.abs(r || 0.4)), date: t.date, v,
      lab: v == null ? 'open' : fu(v, 1), open: () => openTrade(t.id) }; }), 'trade');
  group('plans', 'Plans', 'var(--blue)', days.filter(hasPlan).map(d => ({ id: 'p:' + d.date, title: d.plan ? firstLine(d.plan, 60) : `Bias ${d.bias || '—'}`, meta: `Plan · ${relDay(d.date)}${d.bias ? ' · ' + d.bias : ''}`,
    text: [d.dol && 'DOL ' + d.dol, d.levels, d.plan].filter(Boolean).join('\n'), date: d.date, open: () => { location.hash = '#/journal/' + d.date; } })));
  group('reviews', 'Reviews', 'var(--violet)', days.filter(hasReview).map(d => ({ id: 'r:' + d.date, title: firstLine(d.well || d.improve || d.note, 60) || `Day graded ${d.grade}`, meta: `Review · ${relDay(d.date)}${d.grade ? ' · ' + d.grade : ''}`,
    text: [d.well, d.improve].filter(Boolean).join('\n'), date: d.date, open: () => { location.hash = '#/journal/' + d.date; } })));
  group('lessons', 'Lessons', 'var(--amber)', days.filter(d => d.lesson).map(d => ({ id: 'l:' + d.date, title: firstLine(d.lesson, 70), meta: `Lesson · ${relDay(d.date)}`, text: d.lesson, date: d.date, w: 1.2,
    open: () => { location.hash = '#/journal/' + d.date; } })));
  group('weeks', 'Weekly reviews', 'var(--cyan)', S.notes.filter(n => n.kind === 'week').map(n => ({ id: 'w:' + n.week, title: n.focus ? 'Focus: ' + n.focus : n.title, meta: n.title, text: [n.best, n.worst, n.patterns].filter(Boolean).join('\n'),
    week: n.week, w: 1.4, open: () => openWeek(n.week) })));
  const cats = [...new Set([...cfg.categories, ...S.notes.filter(n => n.kind !== 'week').map(n => n.cat || 'Notes')])];
  for (const c of cats) {
    const ns = S.notes.filter(n => n.kind !== 'week' && (n.cat || 'Notes') === c);
    group('c:' + c, c, catColor(c, cfg.categories), ns.map(n => ({ id: 'n:' + n.id, title: n.title || firstLine(notePlain(n.body), 50) || 'Untitled', meta: `${c} · ${n.updated ? relDay(ymd(new Date(n.updated))) : ''}`,
      text: notePlain(n.body), note: n, date: n.date, w: 1.1, open: () => openNote(n.id) })));
  }
  // Layout: groups on a tilted ring around the hole; each group is a gaussian blob, trades split into setup sub-clusters.
  G.forEach((g, i) => {
    const r = rng(g.key), a = (i / G.length) * TAU + 0.4, R = 470 + (i % 2) * 150 + r() * 50, y = Math.sin(i * 2.1 + 0.5) * 160;
    g.pos = [Math.cos(a) * R, y, Math.sin(a) * R];
    // Years of data: a cluster stops growing before it buries the hole, and its stars get finer instead (g.k).
    g.spread = calm(26 + Math.sqrt(g.items.length) * 9, 120, 60); g.k = Math.min(1, (90 / (g.items.length || 1)) ** 0.4);
    const per = new Map(); g.items.forEach(n => per.set(n.sub || '', (per.get(n.sub || '') || 0) + 1));
    const subs = [...per.keys()];
    g.items.forEach(n => {
      const q = rng(n.id), si = subs.indexOf(n.sub || ''), sa = si * 2.399 + 0.7, sr = subs.length > 1 ? g.spread * 0.9 : 0;
      const c = [g.pos[0] + Math.cos(sa) * sr, g.pos[1] + Math.sin(sa * 1.3) * sr * 0.4, g.pos[2] + Math.sin(sa) * sr];
      const sp = subs.length > 1 ? calm(10 + Math.sqrt(per.get(n.sub || '')) * 6, 50, 26) : g.spread * 0.55;
      n.p = [c[0] + gauss(q) * sp, c[1] + gauss(q) * sp * 0.7, c[2] + gauss(q) * sp];
      n.g = g; n.rgb ??= g.rgb; n.w ??= 1; n.tw = q() * TAU; n.core = n.rgb.map(v => Math.round(v * 0.22 + 199)).join(',');
      nodes.push(n); byId.set(n.id, n);
    });
  });
  const link = (a, b) => { if (a && b && a !== b) links.push([a, b]); };
  for (const d of days) { link(byId.get('p:' + d.date), byId.get('r:' + d.date)); link(byId.get('r:' + d.date) || byId.get('p:' + d.date), byId.get('l:' + d.date)); }
  const bySetup = new Map();
  for (const t of trades) {
    const n = byId.get('t:' + t.id);
    link(n, byId.get('p:' + t.date) || byId.get('r:' + t.date));
    const prev = bySetup.get(t.setup || ''); link(prev, n); bySetup.set(t.setup || '', n);
  }
  const titles = new Map(S.notes.filter(n => n.kind !== 'week' && n.title).map(n => [n.title.trim().toLowerCase(), byId.get('n:' + n.id)]));
  const tagPrev = new Map();
  for (const n of S.notes.filter(x => x.kind !== 'week')) {
    const me = byId.get('n:' + n.id);
    linksIn(n.body).forEach(t => link(me, titles.get(t)));
    if (n.date) link(me, byId.get('r:' + n.date) || byId.get('p:' + n.date));
    (n.tags || []).forEach(t => { link(tagPrev.get(t), me); tagPrev.set(t, me); });
  }
  for (const n of S.notes.filter(x => x.kind === 'week')) for (let i = 0; i < 7; i++) {
    const k = addDays(n.week, i);
    link(byId.get('w:' + n.week), byId.get('r:' + k) || byId.get('l:' + k));
  }
  nodes.forEach(n => (n.deg = 0)); links.forEach(([a, b]) => { a.deg++; b.deg++; });
  // Minimum spanning tree per group (Prim): draws every cluster as a constellation. shortcut: quadratic, about 250 ms at 3,000 trades; needs a grid search beyond that.
  const cons = [];
  for (const g of G) {
    let last = g.items[0];
    const best = new Map(g.items.slice(1).map(n => [n, [Infinity, null]]));
    while (best.size) {
      let pick = null;
      for (const [n, b] of best) { const d = dist2(n.p, last.p); if (d < b[0]) { b[0] = d; b[1] = last; } if (!pick || b[0] < best.get(pick)[0]) pick = n; }
      cons.push([pick, best.get(pick)[1]]); best.delete(pick); last = pick;
    }
  }
  return { G, nodes, links, cons };
}

// ---------- what fills the space between the notes (14 floats a point, see dust in hole.js) ----------
const WARM = [1, 0.8, 0.58], WHITE = [0.92, 0.94, 1], BLUE = [0.5, 0.67, 1], PINK = [1, 0.4, 0.62], VIOLET = [0.62, 0.42, 1];
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const writer = n => { const a = new Float32Array(n * 14); let o = 0; return { put(U, V, y, a0, sp, size, rgb, al) { a.set(U, o); a.set(V, o + 3); a[o + 6] = y; a[o + 7] = a0; a[o + 8] = sp; a[o + 9] = size; a.set(rgb, o + 10); a[o + 13] = al; o += 14; }, get data() { return a.subarray(0, o); } }; };
// A two-armed spiral that turns as one piece, sparks circling close to the hole, and far stars all around.
let milky = null; // made once, in slices, so opening the page never stutters
async function galaxy(N, gas) {
  const r = rng('galaxy'), w = writer(N + gas), flat = (R, y, a, sp, size, rgb, al) => w.put([R, 0, 0], [0, 0, R], y, a, sp, size, rgb, al);
  const arm = blur => { const R = 330 + r() ** 1.25 * 1250; return [R, (r() < 0.5 ? 0 : Math.PI) + Math.log(R / 330) * 2.5 + gauss(r) * blur * (0.6 + 240 / R)]; };
  for (let i = 0; i < N; i++) {
    const kind = i / N, big = r() ** 6; if (i % 6000 === 5999) await new Promise(ok => setTimeout(ok));
    if (kind < 0.74) { const [R, a] = arm(0.24), k = Math.min(1, (R - 330) / 700); flat(R, gauss(r) * (9 + R * 0.022), a, 0.007, 0.6 + r() * 0.8 + big * 3, r() < 0.05 ? PINK : mix3(WARM, r() < 0.6 ? BLUE : WHITE, k), 0.16 + r() * 0.44 + big * 0.6); }
    else if (kind < 0.92) { const R = 300 + r() ** 0.8 * 1300; flat(R, gauss(r) * (14 + R * 0.05), r() * TAU, 0.007 + 1.5 / R ** 1.2, 0.6 + r() * 0.9, mix3(WARM, WHITE, r()), 0.1 + r() * 0.32); }
    else if (kind < 0.955) { const R = 215 + r() * 150; flat(R, gauss(r) * 7, r() * TAU, 34 / R ** 1.3, 0.6 + r() * 0.8, WARM, 0.25 + r() * 0.5); }
    else { const u = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(1 - u * u), R = 900 + r() * 2300, U = [q * Math.cos(a) * R, u * R, q * Math.sin(a) * R], V = norm(cross(U, [0, 1, 0.3])).map(x => x * R); w.put(U, V, 0, r() * TAU, 0.002, 1.4 + r() * 2 + big * 5, r() < 0.2 ? WARM : r() < 0.5 ? BLUE : WHITE, 0.2 + r() * 0.5); }
  }
  for (let i = 0; i < gas; i++) { const [R, a] = arm(0.2), k = Math.min(1, (R - 330) / 600), q = r(); flat(R, gauss(r) * R * 0.03, a, 0.007, 130 + r() * 210, mix3(WARM, q < 0.4 ? VIOLET : q < 0.8 ? BLUE : PINK, 0.25 + k * 0.75), 0.036 + r() * 0.05); }
  return w.data;
}
// Each group's own nebula and star dust, plus the comets.
function clouds(G, comets) {
  const w = writer(G.length * 134 + comets.length * 900);
  for (const g of G) {
    const r = rng('cloud' + g.key), c = g.key === 'trades' ? [0.28, 0.66, 0.72] : g.rgb.map(v => v / 255), n = g.items.length ? 14 : 5, s = Math.min(150, 40 + g.spread * 1.15);
    for (let i = 0; i < n; i++) w.put([g.pos[0] + gauss(r) * s * 0.62, 0, g.pos[2] + gauss(r) * s * 0.62], [0, 0, 0], g.pos[1] + gauss(r) * s * 0.36, 0, 0, s * (1.1 + r() * 1.3), mix3(c, i % 3 ? c : BLUE, 0.35), g.items.length ? 0.115 : 0.05);
    for (let i = 0; i < 120; i++) w.put([g.pos[0] + gauss(r) * s * 0.75, 0, g.pos[2] + gauss(r) * s * 0.75], [0, 0, 0], g.pos[1] + gauss(r) * s * 0.5, 0, 0, 0.4 + r() ** 3 * 1.6, mix3(c, WHITE, r() * 0.6), 0.16 + r() * 0.4);
  }
  for (const m of comets) for (let i = 0; i < 900; i++) { // a comet is one orbit's worth of points, packed towards its head
    const f = (i / 899) ** 1.35, U = m.u.map(x => x * m.R), V = m.w.map(x => x * m.R);
    w.put(U, V, 0, m.a - Math.sign(m.sp) * f * m.len, m.sp, i ? 1.1 + 3.2 * (1 - f) ** 3 : 15, i ? mix3(WHITE, BLUE, f) : WHITE, i ? 0.26 * (1 - f) ** 2.2 : 0.9);
  }
  return w.data;
}

// ---------- the simple drawing, for a browser without WebGL2 ----------
function plain(ctx, { mobile, still, dpr }) {
  let neb = null;
  const disk = diskTex(mobile ? 768 : 1024, 0.14), ring = diskTex(mobile ? 512 : 768, 0.45, { streaks: 900, seed: 'ring' }), r0 = rng('sky');
  const SKY = [...Array(mobile ? 900 : 1500)].map(() => { const u = r0() * 2 - 1, a = r0() * TAU, s = Math.sqrt(1 - u * u);
    return { d: [s * Math.cos(a), u, s * Math.sin(a)], b: Math.pow(r0(), 3) * 0.85 + 0.08, s: r0() < 0.04 ? 1.6 : 0.5 + r0() * 0.7, tw: r0() * TAU }; });
  const DN = mobile ? 1300 : 2200, dust = new Float32Array(DN * 6), back = [], front = []; // r, angle, y, speed, size, alpha
  for (let i = 0; i < DN; i++) {
    const rr = 75 + Math.pow(r0(), 0.75) * 980, o = i * 6;
    dust[o] = rr; dust[o + 1] = r0() * TAU; dust[o + 2] = gauss(r0) * (6 + rr * 0.07); dust[o + 3] = 2.2 / Math.sqrt(rr); dust[o + 4] = 0.35 + r0() * 1.1; dust[o + 5] = 0.15 + r0() * 0.6;
  }
  function blackHole({ O, P, cam, t }) {
    const rs = RS, R0 = rs * O[2];
    if (R0 < 0.5) return;
    const [ox, oy] = O, spin = t * (still ? 0.05 : 0.35);
    const toCam = norm([cam[0], 0, cam[2]]), q = [toCam[2], 0, -toCam[0]];
    const qp = P([q[0] * rs * 4, 0, q[2] * rs * 4]), fp = P([toCam[0] * rs * 4, 0, toCam[2] * rs * 4]);
    if (!qp || !fp) return;
    let qs = [qp[0] - ox, qp[1] - oy], fs = [fp[0] - ox, fp[1] - oy];
    const ql = Math.hypot(...qs) || 1; qs = [qs[0] / ql, qs[1] / ql];
    const fl = Math.hypot(...fs); fs = fl < 1e-3 ? [-qs[1], qs[0]] : [fs[0] / fl, fs[1] / fl];
    const BIG = 1e4;
    const half = s => { ctx.beginPath(); ctx.moveTo(ox + qs[0] * BIG, oy + qs[1] * BIG); ctx.lineTo(ox - qs[0] * BIG, oy - qs[1] * BIG);
      ctx.lineTo(ox - qs[0] * BIG + fs[0] * BIG * s, oy - qs[1] * BIG + fs[1] * BIG * s); ctx.lineTo(ox + qs[0] * BIG + fs[0] * BIG * s, oy + qs[1] * BIG + fs[1] * BIG * s); ctx.closePath(); ctx.clip(); };
    const Rd = rs * 7.2, A = P([Math.cos(spin) * Rd, 0, Math.sin(spin) * Rd]), B = P([-Math.sin(spin) * Rd, 0, Math.cos(spin) * Rd]);
    const drawDisk = (alpha, side) => {
      if (!A || !B) return;
      ctx.save(); if (side) half(side);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha;
      const k = 2 / disk.width;
      ctx.setTransform(dpr * (A[0] - ox) * k, dpr * (A[1] - oy) * k, dpr * (B[0] - ox) * k, dpr * (B[1] - oy) * k, dpr * ox, dpr * oy);
      ctx.drawImage(disk, -disk.width / 2, -disk.height / 2);
      ctx.restore();
    };
    // soft halo
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    let grd = ctx.createRadialGradient(ox, oy, R0 * 0.8, ox, oy, R0 * 11);
    grd.addColorStop(0, 'rgba(255,190,130,.28)'); grd.addColorStop(0.25, 'rgba(255,150,90,.08)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd; ctx.fillRect(ox - R0 * 11, oy - R0 * 11, R0 * 22, R0 * 22); ctx.restore();
    // far side of the disk
    drawDisk(0.95, -1);
    // lensed image of the far disk: a ring hugging the shadow, brighter on the far side
    const Rr = R0 * 2.4, ca = Math.cos(spin * 0.6), sa = Math.sin(spin * 0.6), perp = [-qs[1], qs[0]];
    const U = [(qs[0] * ca + perp[0] * sa) * Rr, (qs[1] * ca + perp[1] * sa) * Rr], V = [(-qs[0] * sa + perp[0] * ca) * Rr, (-qs[1] * sa + perp[1] * ca) * Rr];
    for (const [side, a] of [[-1, 0.95], [1, 0.4]]) {
      ctx.save(); half(side); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a;
      const k = 2 / ring.width; ctx.setTransform(dpr * U[0] * k, dpr * U[1] * k, dpr * V[0] * k, dpr * V[1] * k, dpr * ox, dpr * oy);
      ctx.drawImage(ring, -ring.width / 2, -ring.height / 2); ctx.restore();
    }
    // shadow + photon ring
    ctx.save();
    grd = ctx.createRadialGradient(ox, oy, R0 * 0.85, ox, oy, R0 * 1.06);
    grd.addColorStop(0, '#000'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(ox, oy, R0 * 1.06, 0, TAU); ctx.fill();
    ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(ox, oy, R0 * 0.97, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,236,210,.85)'; ctx.lineWidth = Math.max(0.8, R0 * 0.045);
    ctx.shadowColor = 'rgba(255,200,140,.9)'; ctx.shadowBlur = R0 * 0.35;
    ctx.beginPath(); ctx.arc(ox, oy, R0 * 1.03, 0, TAU); ctx.stroke(); ctx.restore();
    // near side of the disk passes in front of the hole (symmetric, as Interstellar drew it: no Doppler beaming)
    drawDisk(1, 1);
  }
  return {
    resize(W, H) { neb = nebula(W * 1.6, H * 1.6); },
    draw(v) {
      const { W, H, F, t, dt, c, cam, fw, rt, up, P, O, zO, R0, comets, links, nodes } = v, Re2 = 4 * (R0 * 1.5) ** 2;
      const dirP = d => { const z = dot(d, fw); return z < 0.05 ? null : [W / 2 + (dot(d, rt) / z) * F, H / 2 - (dot(d, up) / z) * F]; };
      // Gravitational lensing (point lens, primary image): light passing the hole is pushed out to (r + √(r² + 4Re²)) / 2.
      const lens = (x, y) => { const dx = x - O[0], dy = y - O[1], r = Math.hypot(dx, dy) || 1e-6, k = (r + Math.sqrt(r * r + Re2)) / (2 * r); return [O[0] + dx * k, O[1] + dy * k]; };
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      if (neb) { const ox = ((-c.yaw * W * 0.25) % neb.width + neb.width) % neb.width, oy = c.pitch * H * 0.25 - H * 0.3; ctx.globalAlpha = 0.9; ctx.drawImage(neb, -ox, oy); ctx.drawImage(neb, neb.width - ox, oy); }
      ctx.fillStyle = '#ebebff';
      for (const s of SKY) { const d = dirP(s.d); if (!d) continue; const [x, y] = O ? lens(d[0], d[1]) : d; ctx.globalAlpha = s.b * (0.75 + 0.25 * Math.sin(t * 1.3 + s.tw)); ctx.fillRect(x, y, s.s, s.s); }
      ctx.globalAlpha = 1; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      for (const m of comets) for (let j = 0, prev = null; j <= 48; j++) {
        const f = j / 48, a = m.a + m.sp * t - Math.sign(m.sp) * f * m.len, ca = Math.cos(a) * m.R, sa = Math.sin(a) * m.R, p = P([m.u[0] * ca + m.w[0] * sa, m.w[1] * sa, m.u[2] * ca + m.w[2] * sa]);
        if (p && prev) { ctx.strokeStyle = `rgba(255,255,255,${(0.75 * (1 - f) ** 1.6).toFixed(3)})`; ctx.lineWidth = Math.max(0.6, 2 * (1 - f)); ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); }
        if (!j && p) ctx.drawImage(glow([255, 255, 255]), p[0] - 12, p[1] - 12, 24, 24);
        prev = p;
      }
      ctx.restore();
      back.length = front.length = 0; // dust: inline and without allocations, it is thousands of points a frame
      const [cx, cy, cz] = cam, [fx, fy, fz] = fw, [rx, ry, rz] = rt, [ux, uy, uz] = up;
      for (let i = 0; i < DN; i++) {
        const o = i * 6; dust[o + 1] += dust[o + 3] * dt * (still ? 0.05 : 0.25);
        const x = Math.cos(dust[o + 1]) * dust[o] - cx, y = dust[o + 2] - cy, z = Math.sin(dust[o + 1]) * dust[o] - cz, zz = x * fx + y * fy + z * fz;
        if (zz < 8) continue;
        let sx = W / 2 + ((x * rx + y * ry + z * rz) / zz) * F, sy = H / 2 - ((x * ux + y * uy + z * uz) / zz) * F;
        if (zz > zO && O) [sx, sy] = lens(sx, sy);
        (zz > zO ? back : front).push(sx, sy, Math.min(2.4, (dust[o + 4] * F * 1.4) / zz), dust[o + 5]);
      }
      for (const far of [true, false]) {
        if (!far && O) blackHole({ ...v });
        ctx.fillStyle = '#ffecd7'; const arr = far ? back : front;
        for (let i = 0; i < arr.length; i += 4) { const s = arr[i + 2]; ctx.globalAlpha = arr[i + 3]; ctx.fillRect(arr[i] - s / 2, arr[i + 1] - s / 2, s, s); }
        ctx.globalAlpha = 1; ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (const [a, b, al, hot] of links) { if (!a.s || !b.s || (a.s[3] + b.s[3]) / 2 > zO !== far) continue; ctx.strokeStyle = `rgba(210,218,255,${Math.min(0.7, al)})`; ctx.lineWidth = hot ? 1.1 : 0.7; ctx.beginPath(); ctx.moveTo(a.s[0], a.s[1]); ctx.lineTo(b.s[0], b.s[1]); ctx.stroke(); }
        for (const [n, size, al] of nodes) { if (n.s[3] > zO !== far) continue; const [x, y] = n.s, gl = size * 6; ctx.globalAlpha = al * 0.7; ctx.drawImage(glow(n.rgb), x - gl / 2, y - gl / 2, gl, gl); ctx.globalAlpha = al; ctx.fillStyle = `rgb(${n.core})`; ctx.beginPath(); ctx.arc(x, y, size * 0.5, 0, TAU); ctx.fill(); }
        ctx.restore();
      }
    },
  };
}

// ---------- page ----------
let st = null;
export default {
  render(root) {
    const touch = matchMedia('(pointer: coarse)').matches;
    root.innerHTML = `<div class="map" id="mp"><canvas id="mgl" aria-hidden="true"></canvas><canvas id="mc" aria-label="Notes map. Drag to orbit, scroll to zoom, tap a star to open it." role="img"></canvas>
      <div class="m-tl"><b>Notes map</b><small id="mstat"></small></div>
      <div class="m-hello" id="mh"></div>
      <div class="m-bar"><button class="m-pill m-home" id="mhome">${icon('home', 14)} Home</button>
        <label class="m-pill m-find">${icon('search', 14)}<input id="mq" placeholder="Find a star" autocomplete="off" spellcheck="false" enterkeyhint="search" aria-label="Find a note or trade on the map"><small id="mqn" aria-live="polite"></small></label></div>
      <button class="m-pill m-groups" id="mg">${icon('layers', 14)} Groups</button>
      <div class="m-side"><button class="m-h" id="mh2" aria-label="Home view">${icon('home', 16)}</button><button id="mzi" aria-label="Zoom in">${icon('plus', 16)}</button><button id="mzo" aria-label="Zoom out"><svg class="i" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg></button><button id="mrp" aria-label="Replay your journal from its first day" data-tip="Replay from day one">${icon('play', 15)}</button></div>
      <div class="m-when" id="mwhen" hidden></div>
      <div class="m-hint" id="mhint">${touch ? 'Drag to orbit · pinch to zoom · tap a star' : 'Drag to orbit · scroll to zoom · click a star'}</div>
      <div id="mpanel"></div><div id="mcard"></div></div>`;
    st = engine($('#mp', root));
  },
  refresh() { st?.rebuild(); },
  destroy() { st?.stop(); st = null; },
};

function engine(box) {
  const cv = $('#mc', box), ctx = cv.getContext('2d');
  const mobile = matchMedia('(max-width: 760px)').matches || matchMedia('(pointer: coarse)').matches;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dpr = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 1.75);
  const COMETS = [...Array(7)].map((_, i) => { const q = rng('comet' + i), R = 420 + q() * 700, inc = (q() - 0.5) * 1.6, node = q() * TAU;
    const u = [Math.cos(node), 0, Math.sin(node)], v = norm(cross([0, 1, 0], u)), w = [v[0] * Math.cos(inc), Math.sin(inc), v[2] * Math.cos(inc)];
    return { R, u, w: norm(w), a: q() * TAU, sp: (0.04 + q() * 0.06) * (q() < 0.5 ? 1 : -1) * (still ? 0.1 : 1), len: 0.9 + q() * 1.1 }; });
  let sp = space($('#mgl', box), { mobile, still, accent: css2rgb('var(--ac)') }), simple = sp ? null : plain(ctx, { mobile, still, dpr });
  let W = 0, H = 0, F = 0, raf = 0, last = performance.now(), t = 0, idle = 0, hintOff = false, drawn = false;
  let graph = build(), linkKey = '', replay = null, found = null;
  if (sp) (milky ??= galaxy(mobile ? 14000 : 110000, mobile ? 110 : 340)).then(a => sp?.dust(a));

  // camera: current (c) eases toward goal (g); it starts far out and high, so opening the map is a fly-in
  const home = { T: [0, 0, 0], yaw: 0.55, pitch: 0.2, dist: 1200 };
  const g = structuredClone(home), c = still ? structuredClone(home) : { ...structuredClone(home), yaw: -0.5, pitch: 0.95, dist: 3000 };
  let vYaw = 0, vPitch = 0, sel = null, hover = null, focusG = null;

  // ---------- projection ----------
  let cam, fw, rt, up;
  const setCam = () => {
    const cp = Math.cos(c.pitch);
    cam = [c.T[0] + c.dist * cp * Math.sin(c.yaw), c.T[1] + c.dist * Math.sin(c.pitch), c.T[2] + c.dist * cp * Math.cos(c.yaw)];
    fw = norm(sub(c.T, cam)); rt = norm(cross(fw, [0, 1, 0])); up = cross(rt, fw);
  };
  const P = p => { const v = sub(p, cam), z = dot(v, fw); if (z < 8) return null; return [W / 2 + (dot(v, rt) / z) * F, H / 2 - (dot(v, up) / z) * F, F / z, z]; };

  const resize = () => {
    const r = box.getBoundingClientRect(); if (!r.width || !r.height) return;
    W = r.width; H = r.height; F = Math.min(W, H) * 0.95 + 120;
    const hd = H > W * 1.2 ? 1420 : W > H * 1.6 ? 1020 : 1150; // a phone held upright needs more distance to fit the ring of groups
    if (g.dist === home.dist) g.dist = hd;
    home.dist = hd; drawn = false;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); sp?.resize(W, H, dpr); simple?.resize(W, H);
  };
  const ro = new ResizeObserver(resize); ro.observe(box); resize();
  const furnish = () => { linkKey = ''; sp?.extra(clouds(graph.G, cfg.map.comets ? COMETS : [])); };
  furnish();

  // ---------- frame ----------
  const labels = [], taken = [];
  let HO = null, helloBox = null, NODES = new Float32Array(0); // HO: the hole on screen: x, y, depth, shadow radius
  const hidden = n => HO && n.s[3] > HO[2] && Math.hypot(n.s[0] - HO[0], n.s[1] - HO[1]) < HO[3] * (sp ? 1.04 : 1.2); // behind the shadow
  const born = n => (replay ? Math.max(0, Math.min(1, (replay.at - n.day) / 2.5)) : 1); // during a replay a star lights up on its day
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (drawn && layerCount()) { last = now; return; } // a sheet is open over the map: hold the picture and let the graphics card rest
    const ms = now - last, dt = Math.min(0.05, ms / 1000); last = now; t += dt;
    idle += dt;
    if (!drag) { g.yaw += vYaw * dt; g.pitch += vPitch * dt; vYaw *= Math.pow(0.04, dt); vPitch *= Math.pow(0.04, dt); }
    if (cfg.map.motion && !still && (idle > 4 || replay) && !sel) g.yaw += dt * (replay ? 0.12 : 0.035);
    g.pitch = Math.max(-1.3, Math.min(1.3, g.pitch)); g.dist = Math.max(140, Math.min(3000, g.dist));
    const k = 1 - Math.exp(-dt * 7), slow = t > 3 ? k : 1 - Math.exp(-dt * 2.2); // the opening fly-in takes its time
    c.yaw = lerp(c.yaw, g.yaw, slow); c.pitch = lerp(c.pitch, g.pitch, slow); c.dist = lerp(c.dist, g.dist, slow * 0.8);
    for (let i = 0; i < 3; i++) c.T[i] = lerp(c.T[i], g.T[i], k * 0.7);
    setCam();
    box.classList.toggle('near', c.dist < 420);
    if (replay) { replay.at += dt * replay.speed; if (replay.at > replay.to + 4) endReplay(); else {
      const ts = graph.nodes.filter(n => n.lab && n.day <= replay.at), s = `${dateLabel(addDays(replay.from, Math.min(replay.to, Math.max(0, Math.floor(replay.at)))), { day: 'numeric', month: 'long', year: 'numeric' })}<small>${plural(ts.length, 'trade')} · ${fu(ts.reduce((x, n) => x + (n.v || 0), 0), 1)}</small>`;
      if (s !== replay.said) $('#mwhen', box).innerHTML = replay.said = s;
    } }

    const O = P([0, 0, 0]), zO = O ? O[3] : 1e9, R0 = O ? RS * O[2] : 0;
    HO = O ? [O[0], O[1], zO, R0] : null;
    // Where each star is on screen. Light from behind the hole reaches us around it, so those stars move outwards (a point lens).
    const NP = [];
    for (const n of graph.nodes) {
      const p = n.s = P(n.p); if (!p) continue;
      if (sp && O && p[3] > zO) { const dx = p[0] - O[0], dy = p[1] - O[1], r = Math.hypot(dx, dy) || 1e-3, q = (r + Math.sqrt(r * r + (8 * HR * F * F * (p[3] - zO)) / (p[3] * zO))) / (2 * r); p[0] = O[0] + dx * q; p[1] = O[1] + dy * q; }
      if (!hidden(n) && (!replay || born(n) > 0)) NP.push(n);
    }
    const hiSet = new Set(), focus = sel || hover;
    if (focus) { hiSet.add(focus); for (const [a, b] of graph.links) { if (a === focus) hiSet.add(b); if (b === focus) hiSet.add(a); } }
    const dimmed = n => (focus ? !hiSet.has(n) : found ? !found.has(n) : focusG ? n.g !== focusG : false);
    const starSize = n => (2.2 + n.w * 1.4 + Math.min(4, n.deg) * 0.25) * n.s[2] * 1.25 * (n === focus || found?.has(n) ? 1 : n.g.k);

    // links: [from, to, brightness, hot]; only sent to the graphics card again when they change
    const key = `${focus?.id}|${cfg.map.links}|${found?.size}|${focusG?.key}`;
    if (key !== linkKey || replay || !sp) {
      linkKey = key;
      const L = [], q = focus || found || focusG ? 0.3 : 1, thin = Math.min(1, 220 / (graph.links.length || 1)), many = Math.min(1, (500 / (graph.links.length || 1)) ** 0.6);
      if (cfg.map.links) for (const [a, b] of graph.cons) L.push([a, b, 0.26 * a.g.k * (dimmed(a) || dimmed(b) ? q : 1), 0, 0]);
      for (const [a, b] of graph.links) { const hot = focus && (a === focus || b === focus); if (hot || cfg.map.links) L.push([a, b, hot ? 0.6 : (0.05 + 0.1 * thin) * many * q, hot ? 1 : 0, 1]); }
      frame.links = L;
      if (sp) { const d = new Float32Array(L.length * 16); L.forEach(([a, b, al, hot, curve], i) => { d.set(a.p, i * 16); d.set(b.p, i * 16 + 3); for (let j = 0; j < 3; j++) { d[i * 16 + 6 + j] = a.rgb[j] / 255; d[i * 16 + 9 + j] = b.rgb[j] / 255; } d.set([al * born(a) * born(b), a.tw / TAU, curve, hot], i * 16 + 12); }); sp.links(d); }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.clearRect(0, 0, W, H);
    if (sp) {
      if (NODES.length < graph.nodes.length * 8) NODES = new Float32Array(graph.nodes.length * 8);
      NP.forEach((n, i) => {
        const b = born(n), flash = replay && b < 1 ? 2.6 - b * 1.6 : 1, on = n === focus, imp = Math.min(1, Math.max(0, (n.deg - 3) / 7) + (n.w > 2 ? 0.45 : 0)), fog = Math.max(0.35, Math.min(1, 1.75 - n.s[3] / 2000)) * (on ? 1 : n.g.k ** 0.3);
        NODES.set([n.s[0], n.s[1], Math.max(on ? 13 : 5 + 8 * n.g.k, Math.min(190, starSize(n) ** 0.8 * (on ? 15 : 10.5) * flash)), (dimmed(n) ? 0.14 : on ? 1.3 : 0.74 + 0.16 * Math.sin(t * 1.7 + n.tw)) * fog * Math.min(1, b * 2), n.rgb[0] / 255, n.rgb[1] / 255, n.rgb[2] / 255, on || found?.has(n) ? 1.2 : imp], i * 8);
      });
      const ok = sp.draw({ cam, fw, rt, up, F, t, hole: O ? [O[0] - W / 2, H / 2 - O[1], zO] : [0, 0, 1e9], nodes: NODES, count: NP.length, ms });
      if (ok === null) { t = 0; return; } // still compiling: the fly-in waits for it
      if (ok === false) { sp.stop(); sp = null; simple = plain(ctx, { mobile, still, dpr }); simple.resize(W, H); return; } // no luck, or the graphics card was reset
    } else simple.draw({ W, H, F, t, dt, c, cam, fw, rt, up, P, O, zO, R0, comets: cfg.map.comets ? COMETS : [], links: frame.links.map(l => [l[0], l[1], l[2] * born(l[0]) * born(l[1]), l[3]]), nodes: NP.map(n => [n, Math.max(0.9, Math.min(10, starSize(n))), (dimmed(n) ? 0.25 : 1) * born(n)]) });
    drawn = true; box.classList.add('on');

    // selection ring: two arcs turning around the star
    if (focus?.s && !hidden(focus)) {
      const [x, y] = focus.s, rr = Math.max(13, Math.min(34, starSize(focus) * 1.9)) + Math.sin(t * 2.4) * 1.2, a = t * 0.9;
      ctx.strokeStyle = `rgb(${focus.core})`; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
      for (const [r, o, d] of [[rr, 0.9, 1], [rr + 5, 0.35, -1]]) for (const h of [0, Math.PI]) { ctx.globalAlpha = o; ctx.beginPath(); ctx.arc(x, y, r, a * d + h, a * d + h + 2.1); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    // Names. Priority: selected star, then group names, then linked, found or nearby stars. One that would overlap a placed one is skipped.
    labels.length = taken.length = 0;
    if (helloBox) taken.push(helloBox); // keep star names off the greeting
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round'; ctx.lineWidth = 4;
    const say = (s, x, y, fill, a = 1) => { ctx.strokeStyle = `rgba(3,3,9,${0.66 * a * a})`; ctx.strokeText(s, x, y); ctx.fillStyle = fill; ctx.fillText(s, x, y); }; // dark outline: readable over bright gas
    const free = (x0, y0, x1, y1) => !taken.some(q => x0 < q[2] && x1 > q[0] && y0 < q[3] && y1 > q[1]) && taken.push([x0, y0, x1, y1]);
    const nodeLabel = (n, isF) => {
      if (!n.s || hidden(n) || !born(n)) return;
      const s0 = !n.lab ? n.title : isF ? `${n.title} · ${n.lab}` : `${dateLabel(n.date, { day: 'numeric', month: 'short' })} · ${n.lab}`; // linked trades share a setup name
      const tx = s0.length > 38 ? s0.slice(0, 37) + '…' : s0;
      ctx.font = `${isF ? 600 : 500} ${isF ? 13 : 11}px Inter, system-ui, sans-serif`;
      const w = ctx.measureText(tx).width, x = n.s[0], y = n.s[1] - (isF ? Math.max(24, Math.min(46, starSize(n) * 1.9 + 11)) : 14);
      if (!free(x - w / 2 - 4, y - 12, x + w / 2 + 4, y + 4) && !isF) return;
      say(tx, x, y, isF ? '#fff' : 'rgba(230,230,242,.9)');
    };
    if (focus) nodeLabel(focus, true);
    if (cfg.map.labels || focusG) for (const gr of graph.G) {
      const p = P([gr.pos[0], gr.pos[1] + gr.spread * 1.15, gr.pos[2]]); if (!p) continue;
      let a = Math.max(0, Math.min(1, 1.6 - p[3] / 2200)) * (focusG && focusG !== gr ? 0.35 : 1) * (found ? 0.4 : 1);
      if (O && p[3] > zO) a *= Math.max(0, Math.min(1, (Math.hypot(p[0] - O[0], p[1] - O[1]) - R0 * 1.4) / (R0 * 2))); // hidden by the hole
      if (a < 0.05) continue;
      ctx.font = '600 13px Inter, system-ui, sans-serif';
      const tw = Math.max(ctx.measureText(gr.name).width, 60);
      if (!free(p[0] - tw / 2 - 6, p[1] - 14, p[0] + tw / 2 + 6, p[1] + 19)) continue;
      say(gr.name, p[0], p[1], `rgba(${gr.rgb.map(v => Math.round(v * 0.25 + 191)).join(',')},${a})`, a);
      ctx.font = '11px ui-monospace, "JetBrains Mono", monospace'; 
      const k = replay ? gr.items.filter(n => n.day <= replay.at).length : gr.items.length;
      say(k ? plural(k, gr.unit) : 'empty', p[0], p[1] + 15, `rgba(190,190,206,${a * (k ? 0.9 : 0.5)})`, a);
      labels.push({ g: gr, x0: p[0] - tw / 2 - 6, x1: p[0] + tw / 2 + 6, y0: p[1] - 16, y1: p[1] + 20 });
    }
    // zoomed in: name the nearest written notes around the centre (trades only on hover, their names repeat)
    const near = c.dist < 520 && !found ? NP.filter(n => n !== focus && !n.lab && Math.hypot(n.s[0] - W / 2, n.s[1] - H / 2) < Math.min(W, H) * 0.32).sort((a, b) => a.s[3] - b.s[3]).slice(0, 8) : [];
    for (const n of [...(focus ? [...hiSet].filter(x => x !== focus).slice(0, 10) : found ? [...found].slice(0, 14) : []), ...near]) nodeLabel(n, false);
    if (now - lastStat > 500) {
      lastStat = now; $('#mstat', box).textContent = `${graph.nodes.length} stars · ${graph.links.length} links`;
      const h = $('#mh', box).getBoundingClientRect(), b = box.getBoundingClientRect();
      helloBox = h.width ? [h.left - b.left - 8, h.top - b.top - 8, h.right - b.left + 8, h.bottom - b.top + 8] : null;
    }
  }
  let lastStat = 0;

  // ---------- replay: the journal lighting up day by day ----------
  function startReplay() {
    const ds = graph.nodes.map(n => n.date || n.week || (n.note?.created && ymd(new Date(n.note.created)))).filter(Boolean).sort(), from = ds[0];
    if (!from) return;
    const at = d => Math.round((new Date(d + 'T12:00') - new Date(from + 'T12:00')) / 864e5);
    graph.nodes.forEach(n => (n.day = at(n.date || n.week || (n.note?.created ? ymd(new Date(n.note.created)) : from))));
    goHome(); $('#mq', box).value = ''; find();
    const to = Math.max(1, at(ds.at(-1)));
    replay = { from, to, at: -2, speed: Math.max(3, to / 16) }; $('#mwhen', box).hidden = false; $('#mrp', box).innerHTML = icon('stop', 14); $('#mrp', box).setAttribute('aria-label', 'Stop the replay');
  }
  function endReplay() { replay = null; linkKey = ''; $('#mwhen', box).hidden = true; $('#mrp', box).innerHTML = icon('play', 15); $('#mrp', box).setAttribute('aria-label', 'Replay your journal from its first day'); }
  $('#mrp', box).onclick = () => { poke(); if (replay) endReplay(); else startReplay(); };

  // ---------- find ----------
  let turn = 0;
  function find() {
    const ws = $('#mq', box).value.toLowerCase().split(/\s+/).filter(Boolean); turn = 0;
    const has = s => { s = s.toLowerCase(); return ws.every(w => s.includes(w)); };
    const rank = n => has(n.title) * 2 + n.id.startsWith('n:');
    found = ws.length ? new Set(graph.nodes.filter(n => has(`${n.title} ${n.meta} ${n.text} ${n.g.name}`)).sort((a, b) => rank(b) - rank(a))) : null; // a match in the title comes first, and your notes before the trades named after them
    linkKey = ''; $('#mqn', box).textContent = found ? (found.size ? found.size : 'none') : '';
  }
  $('#mq', box).oninput = () => { if (replay) endReplay(); select(null); find(); poke(); };
  $('#mq', box).onkeydown = e => {
    if (e.key === 'Enter' && found?.size) { e.preventDefault(); const l = [...found]; select(l[turn++ % l.length]); poke(); } // again: the next one
    if (e.key === 'Escape') { e.preventDefault(); e.target.value = ''; e.target.blur(); find(); goHome(); }
  };

  // ---------- input ----------
  const pts = new Map();
  let drag = false, moved = 0, lastP = null, pinchD = 0;
  const local = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const pick = (x, y) => {
    let best = null, bd = 1e9;
    for (const n of graph.nodes) { if (!n.s || hidden(n) || !born(n)) continue; const d = Math.hypot(n.s[0] - x, n.s[1] - y), lim = Math.max(14, n.s[2] * 12); if (d < lim && d + n.s[3] * 0.002 < bd) { bd = d + n.s[3] * 0.002; best = n; } }
    return best;
  };
  const pickG = (x, y) => labels.find(l => x >= l.x0 && x <= l.x1 && y >= l.y0 && y <= l.y1)?.g;
  const poke = () => { idle = 0; if (!hintOff) { hintOff = true; setTimeout(() => { const h = $('#mhint', box); if (h) h.style.opacity = 0; }, 2500); } };
  cv.onpointerdown = e => {
    cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, local(e)); poke();
    if (pts.size === 1) { drag = true; moved = 0; lastP = local(e); vYaw = vPitch = 0; cv.classList.add('drag'); }
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinchD = Math.hypot(a[0] - b[0], a[1] - b[1]); }
  };
  cv.onpointermove = e => {
    const p = local(e);
    if (!pts.has(e.pointerId)) { const h = pick(...p) || null; if (h !== hover) { hover = h; } cv.classList.toggle('hot', !!(h || pickG(...p))); return; }
    pts.set(e.pointerId, p);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinchD) g.dist *= pinchD / d; pinchD = d; moved += 10; return;
    }
    const dx = p[0] - lastP[0], dy = p[1] - lastP[1]; lastP = p; moved += Math.abs(dx) + Math.abs(dy);
    g.yaw -= dx * 0.0055; g.pitch += dy * 0.0045;
    vYaw = -dx * 0.0055 / Math.max(0.008, 1 / 60) * 0.6; vPitch = dy * 0.0045 / (1 / 60) * 0.6;
    c.yaw = lerp(c.yaw, g.yaw, 0.6); c.pitch = lerp(c.pitch, g.pitch, 0.6);
  };
  cv.onpointerup = cv.onpointercancel = e => {
    const p = local(e); pts.delete(e.pointerId);
    if (pts.size < 2) pinchD = 0;
    if (pts.size) { lastP = [...pts.values()][0]; return; }
    drag = false; cv.classList.remove('drag');
    if (moved < 6 && e.type === 'pointerup') { vYaw = vPitch = 0; tap(...p); }
  };
  cv.onpointerleave = () => { if (!pts.size) hover = null; };
  cv.onwheel = e => { e.preventDefault(); poke(); g.dist *= Math.exp(e.deltaY * 0.0012); };
  cv.ondblclick = e => { const n = pick(...local(e)); if (n) n.open(); else g.dist *= 0.6; };
  const keys = e => {
    if (e.target.closest('input,textarea') || layerCount() || e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl + and − are the browser's zoom
    const m = { ArrowLeft: () => (g.yaw += 0.15), ArrowRight: () => (g.yaw -= 0.15), ArrowUp: () => (g.pitch -= 0.1), ArrowDown: () => (g.pitch += 0.1), '+': () => (g.dist *= 0.8), '=': () => (g.dist *= 0.8), '-': () => (g.dist *= 1.25), Escape: () => select(null), h: goHome };
    if (m[e.key]) { m[e.key](); poke(); e.preventDefault(); }
  };
  addEventListener('keydown', keys);

  function tap(x, y) {
    const n = pick(x, y);
    if (n) return select(n);
    const gr = pickG(x, y);
    if (gr) return visit(gr);
    select(null);
  }
  function select(n) {
    sel = n; focusG = n ? n.g : null;
    const card = $('#mcard', box);
    if (!n) { card.innerHTML = ''; return; }
    g.T = [...n.p]; g.dist = Math.min(g.dist, 330);
    const con = graph.links.filter(([a, b]) => a === n || b === n).length;
    card.innerHTML = `<div class="m-card"><div class="row"><span class="pill c" style="--c:rgb(${n.g.rgb.join(',')})">${esc(n.g.name)}</span>
      <button class="btn icon sm ghost" id="mcx" aria-label="Close">${icon('x', 14)}</button></div>
      <h4>${esc(n.title)}</h4><p class="mono" style="font-size:11px;color:var(--t3);margin-bottom:6px">${esc(n.meta || '')}</p>${n.text ? `<p>${esc(n.text)}</p>` : ''}
      <div class="row"><span class="mono t3" style="font-size:11px">${icon('link', 12).replace('class="i"', 'class="i" style="display:inline;vertical-align:-2px"')} ${con} connection${con === 1 ? '' : 's'}</span><button class="btn sm pri" id="mco">Open ${icon('right', 13)}</button></div></div>`;
    $('#mcx', card).onclick = () => select(null);
    $('#mco', card).onclick = () => n.open();
  }
  function visit(gr) { select(null); focusG = gr; g.T = [...gr.pos]; g.dist = 260 + gr.spread * 4; poke(); }
  function goHome() { select(null); focusG = null; g.T = [...home.T]; g.dist = home.dist; g.pitch = home.pitch; }
  $('#mhome', box).onclick = $('#mh2', box).onclick = goHome;
  $('#mzi', box).onclick = () => { g.dist *= 0.7; poke(); };
  $('#mzo', box).onclick = () => { g.dist *= 1.4; poke(); };
  $('#mg', box).onclick = () => {
    const pnl = $('#mpanel', box);
    if (pnl.innerHTML) { pnl.innerHTML = ''; return; }
    pnl.innerHTML = `<div class="m-panel"><span class="lbl">Groups</span>
      ${graph.G.map((gr, i) => `<button class="grp" data-gi="${i}"><span><span class="dotc" style="--c:rgb(${gr.rgb.join(',')})"></span>${esc(gr.name)}</span><span>${gr.items.length}</span></button>`).join('')}
      <span class="lbl" style="margin-top:14px">Show</span>
      ${[['links', 'Links'], ['labels', 'Labels'], ['comets', 'Comets'], ['motion', 'Turning']].map(([k, l]) => `<div class="tog-r"><span>${l}</span>${tog('map-' + k, cfg.map[k])}</div>`).join('')}</div>`;
    pnl.onclick = e => {
      const gb = e.target.closest('[data-gi]');
      if (gb) visit(graph.G[+gb.dataset.gi]);
    };
    pnl.oninput = e => { const k = e.target.dataset.tog?.replace('map-', ''); if (k) { cfg.map[k] = e.target.classList.contains('on'); saveCfg(); if (k === 'comets') furnish(); } };
  };
  // desktop greeting, like a home screen floating in space
  const hello = () => {
    const gr = greet(), feed = journalFeed().slice(0, 5);
    $('#mh', box).innerHTML = `<h2>${gr.head}</h2><p>${gr.sub}</p>
      ${feed.length ? `<ul>${feed.map(f => `<li><button ${f.act}><span>${f.at ? dateLabel(ymd(new Date(f.at)), { day: '2-digit', month: '2-digit' }) : '—'}</span>${esc(f.title)}</button></li>`).join('')}</ul>` : ''}`;
  };
  hello();
  raf = requestAnimationFrame(frame);
  return {
    rebuild() { const id = sel?.id, gk = focusG?.key; if (replay) endReplay(); graph = build(); hover = null; sel = id ? graph.nodes.find(n => n.id === id) || null : null; focusG = graph.G.find(x => x.key === gk) || null; if (!sel) $('#mcard', box).innerHTML = ''; furnish(); find(); drawn = false; hello(); },
    stop() { cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('keydown', keys); sp?.stop(); },
  };
}
