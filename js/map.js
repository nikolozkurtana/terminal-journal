// Notes map: every trade, plan, review, lesson and note is a star orbiting a black hole.
// Drag to orbit, scroll / pinch to zoom, tap a star to open it. Canvas 2D, perspective camera.
import { rOf, linksIn, chrono, ymd, notePlain } from './core.js';
import { S, cfg, saveCfg } from './db.js';
import { $, esc, fR, icon, relDay, dateLabel, tog } from './ui.js';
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
const TAU = Math.PI * 2, RS = 52; // RS: shadow radius of the hole in world units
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
function build() {
  const td = new Date().toISOString().slice(0, 10);
  const G = [], nodes = [], byId = new Map(), links = [];
  const group = (key, name, color, items, unit = 'notes') => { const g = { key, name, color, rgb: css2rgb(color), items, unit }; G.push(g); return g; };
  const trades = S.trades.filter(t => t.test !== 'back').sort(chrono);
  const days = Object.values(S.days).sort((a, b) => a.date.localeCompare(b.date));
  group('trades', 'Trades', '#ffffff', trades.map(t => { const r = rOf(t);
    return { id: 't:' + t.id, sub: t.setup || 'No setup', title: t.setup || 'Trade', meta: `${relDay(t.date)} · ${t.instrument || ''} · ${r == null ? 'open' : fR(r)}`, text: t.notes,
      rgb: r == null ? [220, 220, 230] : r > 0.05 ? [47, 230, 160] : r < -0.05 ? [255, 84, 104] : [210, 210, 220], w: Math.min(3, Math.abs(r || 0.4)), date: t.date,
      lab: r == null ? 'open' : fR(r, 1), open: () => openTrade(t.id) }; }), 'trades');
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
    group('c:' + c, c, catColor(c, cfg.categories), ns.map(n => ({ id: 'n:' + n.id, title: n.title || firstLine(notePlain(n.body), 50) || 'Untitled', meta: `${c} · ${n.updated ? relDay(new Date(n.updated).toISOString().slice(0, 10)) : ''}`,
      text: notePlain(n.body), note: n, date: n.date, w: 1.1, open: () => openNote(n.id) })));
  }
  // Layout: groups on a tilted ring around the hole; each group is a gaussian blob, trades split into setup sub-clusters.
  G.forEach((g, i) => {
    const r = rng(g.key), a = (i / G.length) * TAU + 0.4, R = 470 + (i % 2) * 150 + r() * 50, y = Math.sin(i * 2.1 + 0.5) * 160;
    g.pos = [Math.cos(a) * R, y, Math.sin(a) * R];
    g.spread = 26 + Math.sqrt(g.items.length) * 9;
    const subs = [...new Set(g.items.map(n => n.sub || ''))];
    g.items.forEach(n => {
      const q = rng(n.id), si = subs.indexOf(n.sub || ''), sa = si * 2.399 + 0.7, sr = subs.length > 1 ? g.spread * 0.9 : 0;
      const c = [g.pos[0] + Math.cos(sa) * sr, g.pos[1] + Math.sin(sa * 1.3) * sr * 0.4, g.pos[2] + Math.sin(sa) * sr];
      const sp = subs.length > 1 ? 10 + Math.sqrt(g.items.filter(x => x.sub === n.sub).length) * 6 : g.spread * 0.55;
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
    const d = new Date(n.week + 'T12:00'); d.setDate(d.getDate() + i); const k = d.toISOString().slice(0, 10);
    link(byId.get('w:' + n.week), byId.get('r:' + k) || byId.get('l:' + k));
  }
  nodes.forEach(n => (n.deg = 0)); links.forEach(([a, b]) => { a.deg++; b.deg++; });
  // Minimum spanning tree per group (Prim): draws every cluster as a constellation.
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

// ---------- page ----------
let st = null;
export default {
  render(root) {
    root.innerHTML = `<div class="map" id="mp"><canvas id="mc" aria-label="Notes map. Drag to orbit, scroll to zoom, tap a star to open it." role="img"></canvas>
      <div class="m-tl"><b>Notes map</b><small id="mstat"></small></div>
      <div class="m-hello" id="mh"></div>
      <button class="m-pill m-home" id="mhome">${icon('home', 14)} Home</button>
      <button class="m-pill m-groups" id="mg">${icon('layers', 14)} Groups</button>
      <div class="m-side"><button class="m-h" id="mh2" aria-label="Home view">${icon('home', 16)}</button><button id="mzi" aria-label="Zoom in">${icon('plus', 16)}</button><button id="mzo" aria-label="Zoom out"><svg class="i" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M5 12h14"/></svg></button></div>
      <div class="m-hint" id="mhint">${matchMedia('(pointer: coarse)').matches ? 'Drag to orbit · pinch to zoom · tap a star' : 'Drag to orbit · scroll to zoom · click a star'}</div>
      <div id="mpanel"></div><div id="mcard"></div></div>`;
    st = engine($('#mp', root));
  },
  refresh() { st?.rebuild(); },
  destroy() { st?.stop(); st = null; },
};

function engine(box) {
  const cv = $('#mc', box), ctx = cv.getContext('2d');
  const mobile = matchMedia('(max-width: 760px)').matches || navigator.maxTouchPoints > 1;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dpr = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 1.75);
  let W = 0, H = 0, F = 0, neb = null, raf = 0, last = performance.now(), fps = 60, t = 0, idle = 0, hintOff = false;
  let graph = build();
  const disk = diskTex(mobile ? 768 : 1024, 0.14), ring = diskTex(mobile ? 512 : 768, 0.45, { streaks: 900, seed: 'ring' });

  // camera: current (c) eases toward goal (g); it starts far out and high, so opening the map is a fly-in
  const home = { T: [0, 0, 0], yaw: 0.55, pitch: 0.16, dist: 1200 };
  const g = structuredClone(home), c = still ? structuredClone(home) : { ...structuredClone(home), yaw: -0.4, pitch: 0.8, dist: 3400 };
  let vYaw = 0, vPitch = 0, sel = null, hover = null, focusG = null;

  // background stars (directions), galaxy dust (orbiting), comets (big tilted orbits)
  const r0 = rng('sky');
  const SKY = [...Array(mobile ? 900 : 1500)].map(() => { const u = r0() * 2 - 1, a = r0() * TAU, s = Math.sqrt(1 - u * u);
    return { d: [s * Math.cos(a), u, s * Math.sin(a)], b: Math.pow(r0(), 3) * 0.85 + 0.08, s: r0() < 0.04 ? 1.6 : 0.5 + r0() * 0.7, tw: r0() * TAU }; });
  const DN = mobile ? 1300 : 2200, dust = new Float32Array(DN * 6); // r, angle, y, speed, size, alpha
  for (let i = 0; i < DN; i++) {
    const rr = 75 + Math.pow(r0(), 0.75) * 980, o = i * 6;
    dust[o] = rr; dust[o + 1] = r0() * TAU; dust[o + 2] = gauss(r0) * (6 + rr * 0.07); dust[o + 3] = 2.2 / Math.sqrt(rr); dust[o + 4] = 0.35 + r0() * 1.1; dust[o + 5] = 0.15 + r0() * 0.6;
  }
  const COMETS = [...Array(7)].map((_, i) => { const q = rng('comet' + i), R = 420 + q() * 700, inc = (q() - 0.5) * 1.6, node = q() * TAU;
    const u = [Math.cos(node), 0, Math.sin(node)], v = norm(cross([0, 1, 0], u)), w = [v[0] * Math.cos(inc), Math.sin(inc), v[2] * Math.cos(inc)];
    return { R, u, w: norm(w), a: q() * TAU, sp: (0.04 + q() * 0.06) * (q() < 0.5 ? 1 : -1), len: 0.9 + q() * 1.1 }; });

  // ---------- projection ----------
  let cam, fw, rt, up;
  const setCam = () => {
    const cp = Math.cos(c.pitch);
    cam = [c.T[0] + c.dist * cp * Math.sin(c.yaw), c.T[1] + c.dist * Math.sin(c.pitch), c.T[2] + c.dist * cp * Math.cos(c.yaw)];
    fw = norm(sub(c.T, cam)); rt = norm(cross(fw, [0, 1, 0])); up = cross(rt, fw);
  };
  const P = p => { const v = sub(p, cam), z = dot(v, fw); if (z < 8) return null; return [W / 2 + (dot(v, rt) / z) * F, H / 2 - (dot(v, up) / z) * F, F / z, z]; };
  const dirP = d => { const z = dot(d, fw); if (z < 0.05) return null; return [W / 2 + (dot(d, rt) / z) * F, H / 2 - (dot(d, up) / z) * F]; };

  const resize = () => {
    const r = box.getBoundingClientRect(); W = r.width; H = r.height; F = Math.min(W, H) * 0.95 + 120;
    const hd = H > W * 1.2 ? 1300 : 1150; // a phone held upright needs more distance to fit the ring of groups
    if (g.dist === home.dist) g.dist = hd;
    home.dist = hd;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); neb = nebula(W * 1.6, H * 1.6);
  };
  const ro = new ResizeObserver(resize); ro.observe(box); resize();

  // ---------- black hole ----------
  function blackHole(O) {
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

  // ---------- frame ----------
  const labels = [], taken = [], back = [], front = [];
  let HO = null, helloBox = null; // last frame's hole on screen: x, y, depth, shadow radius
  const hidden = n => HO && n.s[3] > HO[2] && Math.hypot(n.s[0] - HO[0], n.s[1] - HO[1]) < HO[3] * 1.2; // behind the shadow
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt; fps = lerp(fps, 1 / Math.max(dt, 1e-3), 0.05);
    idle += dt;
    if (!drag) { g.yaw += vYaw * dt; g.pitch += vPitch * dt; vYaw *= Math.pow(0.04, dt); vPitch *= Math.pow(0.04, dt); }
    if (cfg.map.motion && !still && idle > 4 && !sel) g.yaw += dt * 0.035;
    g.pitch = Math.max(-1.3, Math.min(1.3, g.pitch)); g.dist = Math.max(140, Math.min(3000, g.dist));
    const k = 1 - Math.exp(-dt * 7);
    c.yaw = lerp(c.yaw, g.yaw, k); c.pitch = lerp(c.pitch, g.pitch, k); c.dist = lerp(c.dist, g.dist, k * 0.8);
    for (let i = 0; i < 3; i++) c.T[i] = lerp(c.T[i], g.T[i], k * 0.7);
    setCam();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    // nebula parallax
    if (neb) {
      const ox = ((-c.yaw * W * 0.25) % neb.width + neb.width) % neb.width, oy = c.pitch * H * 0.25 - H * 0.3;
      ctx.globalAlpha = 0.9; ctx.drawImage(neb, -ox, oy); ctx.drawImage(neb, neb.width - ox, oy); ctx.globalAlpha = 1;
    }
    const O = P([0, 0, 0]), zO = O ? O[3] : 1e9, R0 = O ? RS * O[2] : 0, Re2 = 4 * (R0 * 1.5) ** 2;
    // Gravitational lensing (point lens, primary image): light passing the hole is pushed out to (r + √(r² + 4Re²)) / 2.
    const lens = (x, y) => { const dx = x - O[0], dy = y - O[1], r = Math.hypot(dx, dy) || 1e-6, k = (r + Math.sqrt(r * r + Re2)) / (2 * r); return [O[0] + dx * k, O[1] + dy * k]; };
    // sky
    ctx.fillStyle = '#ebebff';
    for (const s of SKY) {
      const d = dirP(s.d); if (!d) continue;
      const [x, y] = O ? lens(d[0], d[1]) : d;
      ctx.globalAlpha = s.b * (0.75 + 0.25 * Math.sin(t * 1.3 + s.tw)); ctx.fillRect(x, y, s.s, s.s);
    }
    ctx.globalAlpha = 1;
    // comets: long luminous arcs with a bright head
    if (cfg.map.comets) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      for (const cm of COMETS) {
        cm.a += cm.sp * dt * (still ? 0.1 : 1);
        let prev = null;
        for (let j = 0; j <= 48; j++) {
          const f = j / 48, a = cm.a - Math.sign(cm.sp) * f * cm.len, ca = Math.cos(a) * cm.R, sa = Math.sin(a) * cm.R;
          const p = P([cm.u[0] * ca + cm.w[0] * sa, cm.w[1] * sa, cm.u[2] * ca + cm.w[2] * sa]);
          if (p && prev) { ctx.strokeStyle = `rgba(255,255,255,${(0.75 * (1 - f) ** 1.6).toFixed(3)})`; ctx.lineWidth = Math.max(0.6, 2 * (1 - f)); ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); }
          if (j === 0 && p) ctx.drawImage(glow([255, 255, 255]), p[0] - 12, p[1] - 12, 24, 24);
          prev = p;
        }
      }
      ctx.restore();
    }
    // project dust (inline, no allocations: it is thousands of points per frame); dust behind the hole is lensed too
    back.length = front.length = 0;
    const [cx, cy, cz] = cam, [fx, fy, fz] = fw, [rx, ry, rz] = rt, [ux, uy, uz] = up;
    for (let i = 0; i < DN; i++) {
      const o = i * 6; dust[o + 1] += dust[o + 3] * dt * (still ? 0.05 : 0.25);
      const x = Math.cos(dust[o + 1]) * dust[o] - cx, y = dust[o + 2] - cy, z = Math.sin(dust[o + 1]) * dust[o] - cz, zz = x * fx + y * fy + z * fz;
      if (zz < 8) continue;
      let sx = W / 2 + ((x * rx + y * ry + z * rz) / zz) * F, sy = H / 2 - ((x * ux + y * uy + z * uz) / zz) * F;
      const isBack = zz > zO;
      if (isBack && O) [sx, sy] = lens(sx, sy);
      (isBack ? back : front).push(sx, sy, Math.min(2.4, (dust[o + 4] * F * 1.4) / zz), dust[o + 5]);
    }
    const NP = [];
    for (const n of graph.nodes) {
      const p = P(n.p); n.s = p;
      if (p) NP.push(n);
    }
    const drawDust = arr => {
      ctx.fillStyle = '#ffecd7';
      for (let i = 0; i < arr.length; i += 4) { const s = arr[i + 2]; ctx.globalAlpha = arr[i + 3]; ctx.fillRect(arr[i] - s / 2, arr[i + 1] - s / 2, s, s); }
      ctx.globalAlpha = 1;
    };
    const hiSet = new Set(); const focus = sel || hover;
    if (focus) { hiSet.add(focus); for (const [a, b] of graph.links) { if (a === focus) hiSet.add(b); if (b === focus) hiSet.add(a); } }
    const behind = (a, b) => (a.s[3] + b.s[3]) / 2 > zO;
    const drawLinks = isBack => {
      if (!cfg.map.links && !focus) return;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      if (cfg.map.links) { // constellation lines inside each group: one path, one stroke
        ctx.strokeStyle = `rgba(255,255,255,${focus ? 0.06 : 0.17})`; ctx.lineWidth = 0.7; ctx.beginPath();
        for (const [a, b] of graph.cons) if (a.s && b.s && behind(a, b) === isBack) { ctx.moveTo(a.s[0], a.s[1]); ctx.lineTo(b.s[0], b.s[1]); }
        ctx.stroke();
      }
      for (const [a, b] of graph.links) {
        if (!a.s || !b.s || behind(a, b) !== isBack) continue;
        const hot = focus && (a === focus || b === focus);
        if (!hot && !cfg.map.links) continue;
        ctx.strokeStyle = hot ? 'rgba(255,255,255,.6)' : `rgba(200,210,255,${focus ? 0.03 : 0.06})`; ctx.lineWidth = hot ? 1.1 : 0.6;
        ctx.beginPath(); ctx.moveTo(a.s[0], a.s[1]); ctx.lineTo(b.s[0], b.s[1]); ctx.stroke();
      }
      ctx.restore();
    };
    const drawNodes = isBack => {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const n of NP) {
        if (n.s[3] > zO !== isBack) continue;
        const [x, y, sc] = n.s, dim = focus && !hiSet.has(n) ? 0.25 : 1;
        const tw = 0.75 + 0.25 * Math.sin(t * 2 + n.tw), size = Math.max(0.9, Math.min(10, (2.2 + n.w * 1.4 + Math.min(4, n.deg) * 0.25) * sc * 1.25));
        const gl = size * (n === focus ? 10 : 6);
        ctx.globalAlpha = dim * tw * 0.7; ctx.drawImage(glow(n.rgb), x - gl / 2, y - gl / 2, gl, gl);
        ctx.globalAlpha = dim; ctx.fillStyle = `rgb(${n.core})`;
        ctx.beginPath(); ctx.arc(x, y, size * 0.5, 0, TAU); ctx.fill();
      }
      ctx.restore();
    };
    drawDust(back); drawLinks(true); drawNodes(true);
    if (O) blackHole(O);
    drawDust(front); drawLinks(false); drawNodes(false);

    // selection ring
    if (focus?.s) {
      const [x, y] = focus.s, rr = 9 + Math.sin(t * 3) * 1.5;
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.stroke();
    }
    // labels: groups always, nodes when hovered / selected / zoomed in near the centre
    // Priority: selected star, then group names, then linked / nearby stars. A label that would overlap a placed one is skipped.
    labels.length = taken.length = 0; HO = O ? [O[0], O[1], zO, R0] : null;
    if (helloBox) taken.push(helloBox); // keep star labels off the greeting
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.shadowColor = '#000';
    const free = (x0, y0, x1, y1) => !taken.some(q => x0 < q[2] && x1 > q[0] && y0 < q[3] && y1 > q[1]) && taken.push([x0, y0, x1, y1]);
    const nodeLabel = (n, isF) => {
      if (!n.s || hidden(n)) return;
      const s0 = !n.lab ? n.title : isF ? `${n.title} · ${n.lab}` : `${dateLabel(n.date, { day: 'numeric', month: 'short' })} · ${n.lab}`; // linked trades share a setup name
      const tx = s0.length > 38 ? s0.slice(0, 37) + '…' : s0;
      ctx.font = `${isF ? 600 : 500} ${isF ? 13 : 11}px Inter, system-ui, sans-serif`;
      const w = ctx.measureText(tx).width, x = n.s[0], y = n.s[1] - 14;
      if (!free(x - w / 2 - 4, y - 12, x + w / 2 + 4, y + 4) && !isF) return;
      ctx.shadowBlur = 6; ctx.fillStyle = isF ? '#fff' : 'rgba(220,220,230,.75)'; ctx.fillText(tx, x, y); ctx.shadowBlur = 0;
    };
    if (focus) nodeLabel(focus, true);
    if (cfg.map.labels || focusG) for (const gr of graph.G) {
      const p = P([gr.pos[0], gr.pos[1] + gr.spread * 1.15, gr.pos[2]]); if (!p) continue;
      let a = Math.max(0, Math.min(1, 1.6 - p[3] / 2200)) * (focusG && focusG !== gr ? 0.35 : 1);
      if (O && p[3] > zO) a *= Math.max(0, Math.min(1, (Math.hypot(p[0] - O[0], p[1] - O[1]) - R0 * 1.4) / (R0 * 2))); // hidden by the hole
      if (a < 0.05) continue;
      ctx.font = '600 13px Inter, system-ui, sans-serif';
      const tw = Math.max(ctx.measureText(gr.name).width, 60);
      if (!free(p[0] - tw / 2 - 6, p[1] - 14, p[0] + tw / 2 + 6, p[1] + 19)) continue;
      ctx.shadowBlur = 8; ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fillText(gr.name, p[0], p[1]);
      ctx.font = '11px ui-monospace, "JetBrains Mono", monospace'; ctx.fillStyle = `rgba(160,160,172,${a})`;
      ctx.fillText(`${gr.items.length} ${gr.unit}`, p[0], p[1] + 15); ctx.shadowBlur = 0;
      labels.push({ g: gr, x0: p[0] - tw / 2 - 6, x1: p[0] + tw / 2 + 6, y0: p[1] - 16, y1: p[1] + 20 });
    }
    // zoomed in: name the nearest written notes around the centre (trades only on hover, their names repeat)
    const near = c.dist < 520 ? NP.filter(n => n !== focus && !n.lab && Math.hypot(n.s[0] - W / 2, n.s[1] - H / 2) < Math.min(W, H) * 0.32).sort((a, b) => a.s[3] - b.s[3]).slice(0, 8) : [];
    for (const n of [...(focus ? [...hiSet].filter(x => x !== focus).slice(0, 10) : []), ...near]) nodeLabel(n, false);
    if (now - lastStat > 500) {
      lastStat = now; $('#mstat', box).textContent = `${graph.nodes.length} notes · ${graph.links.length} links · ${Math.round(fps)} fps`;
      const h = $('#mh', box).getBoundingClientRect(), b = box.getBoundingClientRect();
      helloBox = h.width ? [h.left - b.left - 8, h.top - b.top - 8, h.right - b.left + 8, h.bottom - b.top + 8] : null;
    }
    raf = requestAnimationFrame(frame);
  }
  let lastStat = 0;

  // ---------- input ----------
  const pts = new Map();
  let drag = false, moved = 0, lastP = null, pinchD = 0;
  const local = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const pick = (x, y) => {
    let best = null, bd = 1e9;
    for (const n of graph.nodes) { if (!n.s || hidden(n)) continue; const d = Math.hypot(n.s[0] - x, n.s[1] - y), lim = Math.max(14, n.s[2] * 12); if (d < lim && d + n.s[3] * 0.002 < bd) { bd = d + n.s[3] * 0.002; best = n; } }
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
  cv.onwheel = e => { e.preventDefault(); poke(); g.dist *= Math.exp(e.deltaY * 0.0012); };
  cv.ondblclick = e => { const n = pick(...local(e)); if (n) n.open(); else g.dist *= 0.6; };
  const keys = e => {
    if (e.target.closest('input,textarea') || document.querySelector('.layer')) return;
    const m = { ArrowLeft: () => (g.yaw += 0.15), ArrowRight: () => (g.yaw -= 0.15), ArrowUp: () => (g.pitch -= 0.1), ArrowDown: () => (g.pitch += 0.1), '+': () => (g.dist *= 0.8), '=': () => (g.dist *= 0.8), '-': () => (g.dist *= 1.25), Escape: () => select(null), h: goHome };
    if (m[e.key]) { m[e.key](); poke(); e.preventDefault(); }
  };
  addEventListener('keydown', keys);

  function tap(x, y) {
    const n = pick(x, y);
    if (n) return select(n);
    const gr = pickG(x, y);
    if (gr) { select(null); focusG = gr; g.T = [...gr.pos]; g.dist = 260 + gr.spread * 4; return; }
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
      if (gb) { const gr = graph.G[+gb.dataset.gi]; select(null); focusG = gr; g.T = [...gr.pos]; g.dist = 260 + gr.spread * 4; poke(); }
    };
    pnl.oninput = e => { const k = e.target.dataset.tog?.replace('map-', ''); if (k) { cfg.map[k] = e.target.classList.contains('on'); saveCfg(); } };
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
    rebuild() { const id = sel?.id; graph = build(); sel = id ? graph.nodes.find(n => n.id === id) || null : null; if (!sel) $('#mcard', box).innerHTML = ''; hello(); },
    stop() { cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('keydown', keys); },
  };
}
