// The black hole's colour themes, the dust around it, and the hole as a living background for the whole app.
// hole.js paints it; this decides the colours, where the camera stands on each page, and when to rest.
import { cfg } from './db.js';
import { $, topLayer } from './ui.js';
import { space, RS } from './hole.js';

// ---------- tiny math, shared with the notes map ----------
export const TAU = Math.PI * 2;
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp = (a, b, k) => a + (b - a) * k;
export const rng = seed => { let h = 1779033703; for (const ch of String(seed)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; };
export const gauss = r => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(TAU * r());
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const small = () => matchMedia('(max-width: 760px)').matches || matchMedia('(pointer: coarse)').matches;

// ---------- themes ----------
// heat: the disk from its cold edge to its hot one · sky: three clouds and the milky way · size: outer edge of the disk (the shadow is 2.6)
// light, rings, corona, jets, twoTone: how much of each · stars: brightness, colour, share missing · dust: [colours, how much, how much glowing gas]
// ac, bg, sun: what the rest of the app takes over (accent, page colour, the light that falls on the cards)
const GOLD = {
  id: 'gold', name: 'Golden Hour', sub: 'Warm gold, violet clouds', ac: '#a45cff', bg: '#030208', sun: '#ffb870',
  heat: [[.55, .09, .02], [1, .42, .11], [1, .76, .44], [1, .95, .88]], ring: [1, .82, .58], two: [[.05, .85, 1], [1, .08, .6]],
  size: 15.5, fall: 1.9, haze: 1, corona: 0, light: 1, rings: 0, doppler: 1.35, twoTone: 0, jets: 0, jetC: [.3, .6, 1],
  sky: [[.115, .045, .24], [.015, .085, .20], [.30, .055, .15], [.17, .135, .12]], tint: [.49, .36, 1], base: [.004, .005, .011],
  clouds: 1, lanes: .82, milky: 1, aurora: 0, stars: [1, 1, 0], bloom: .34, sat: 1, grain: 0,
  dust: { warm: [1, .8, .58], white: [.92, .94, 1], blue: [.5, .67, 1], pink: [1, .4, .62], violet: [.62, .42, 1] }, specks: 1, gas: 1,
};
const make = (id, name, sub, ac, bg, sun, o) => ({ ...GOLD, id, name, sub, ac, bg, sun, ...o });
const grey = v => [v, v, v * 1.02];
export const HOLES = [GOLD,
  make('zero', 'Absolute Zero', 'Almost black. Thin, cold light', '#a9cfe6', '#000102', '#cfeaff', {
    heat: [[.08, .14, .2], [.3, .46, .6], [.62, .8, .94], [.94, .98, 1]], ring: [.8, .93, 1], size: 11.5, fall: 1.35, haze: .15, light: .34, rings: 1, doppler: .8,
    sky: [[.02, .032, .05], [.01, .03, .05], [.0, .012, .02], [.03, .04, .05]], tint: [.1, .2, .3], base: [.0008, .0012, .002], clouds: .3, lanes: .9, milky: .1, stars: [.6, .1, .74], bloom: .2,
    dust: { warm: [.7, .82, .92], white: [.86, .94, 1], blue: [.6, .8, .95], pink: [.7, .8, .9], violet: [.5, .66, .8] }, specks: .22, gas: .1 }),
  make('ember', 'Blood Moon', 'Deep red, heavy smoke', '#ff5252', '#060101', '#ff8663', {
    heat: [[.26, .006, .01], [.8, .05, .028], [1, .27, .12], [1, .76, .58]], ring: [1, .46, .3], fall: 1.75, light: 1.12, doppler: 1.4,
    sky: [[.17, .012, .03], [.075, .008, .035], [.3, .03, .02], [.14, .05, .04]], tint: [.9, .1, .1], base: [.006, .0015, .002], lanes: .92,
    dust: { warm: [1, .5, .36], white: [1, .86, .8], blue: [1, .46, .34], pink: [1, .2, .22], violet: [.7, .12, .2] } }),
  make('quasar', 'Quasar', 'Blue-white fire, twin jets', '#5a94ff', '#01030a', '#9ccaff', {
    heat: [[.03, .1, .55], [.16, .42, 1], [.56, .8, 1], [.95, .985, 1]], ring: [.7, .88, 1], size: 14, fall: 1.7, haze: 1.3, light: 1.1, doppler: 1.5, jets: 1, jetC: [.24, .52, 1],
    sky: [[.03, .05, .26], [.008, .12, .3], [.11, .03, .3], [.1, .14, .2]], tint: [.2, .4, 1], base: [.002, .004, .012],
    dust: { warm: [.72, .86, 1], white: [.92, .96, 1], blue: [.42, .68, 1], pink: [.6, .5, 1], violet: [.35, .45, 1] } }),
  make('aurora', 'Aurora', 'Emerald under northern lights', '#34e0a1', '#000504', '#8affcb', {
    heat: [[0, .14, .09], [.05, .6, .34], [.42, 1, .64], [.9, 1, .94]], ring: [.6, 1, .8], doppler: 1.2,
    sky: [[.2, .06, .5], [.02, .5, .27], [0, .09, .12], [.06, .14, .13]], tint: [0, .5, .4], base: [.0008, .004, .006], clouds: .72, lanes: .5, milky: .5, aurora: 2.6,
    dust: { warm: [.72, 1, .84], white: [.9, 1, .97], blue: [.4, 1, .82], pink: [.55, .5, 1], violet: [.25, .8, .6] }, gas: .8 }),
  make('neon', 'Neon Tide', 'Cyan arriving, magenta leaving', '#e14bff', '#040109', '#7ce9ff', {
    heat: [[.25, .1, .4], [.7, .5, .9], [.9, .85, 1], [1, 1, 1]], ring: [.86, .74, 1], twoTone: 1, doppler: .5, light: 1.15, haze: 1.2,
    sky: [[.2, .012, .27], [0, .11, .22], [.3, .012, .2], [.1, .06, .16]], tint: [.9, .1, .8], base: [.004, .001, .01],
    dust: { warm: [1, .62, .95], white: [.95, .92, 1], blue: [.3, .88, 1], pink: [1, .28, .75], violet: [.6, .3, 1] } }),
  make('noir', 'Film Noir', 'Silver, smoke and grain', '#e8e8ec', '#000000', '#ffffff', {
    heat: [grey(.1), grey(.42), grey(.8), grey(1)], ring: grey(1), rings: .3, light: .95, doppler: 1.5,
    sky: [grey(.12), grey(.09), grey(.13), grey(.14)], tint: grey(.3), base: grey(.002), clouds: 1, lanes: .96, stars: [1, 0, .1], bloom: .42, sat: 0, grain: .06,
    dust: { warm: grey(.95), white: grey(1), blue: grey(.8), pink: grey(.7), violet: grey(.6) }, gas: .8 }),
  make('eclipse', 'Eclipse', 'Just a corona in the dark', '#ffcf8f', '#000000', '#ffe7c4', {
    heat: [[.3, .2, .12], [.8, .55, .32], [1, .85, .65], [1, .97, .92]], ring: [1, .9, .76], size: 5.4, fall: 2.6, haze: .1, light: .16, corona: 1.5, doppler: .3,
    sky: [[.03, .02, .04], [.015, .02, .04], [.03, .012, .01], [.05, .045, .04]], tint: [.2, .12, .05], base: [.001, .001, .0016], clouds: .5, milky: .22, stars: [.8, .4, .5], bloom: .5,
    dust: { warm: [1, .88, .72], white: [1, .96, .9], blue: [.86, .86, .95], pink: [1, .8, .7], violet: [.7, .6, .7] }, specks: .4, gas: .18 }),
  make('rose', 'Rosé', 'Rose gold, blush clouds', '#ff8fab', '#070305', '#ffcabf', {
    heat: [[.48, .09, .13], [1, .4, .4], [1, .73, .66], [1, .95, .92]], ring: [1, .8, .76], light: .95, doppler: 1.1,
    sky: [[.25, .065, .2], [.11, .07, .24], [.38, .11, .15], [.2, .13, .13]], tint: [1, .5, .65], base: [.007, .003, .005], lanes: .72,
    dust: { warm: [1, .78, .7], white: [1, .94, .94], blue: [.82, .66, 1], pink: [1, .48, .6], violet: [.95, .5, .78] } }),
  make('ivory', 'Ivory Rings', 'A ringed giant in teal space', '#d9bb8d', '#010506', '#f5e2c2', {
    heat: [[.26, .18, .12], [.58, .46, .33], [.9, .79, .62], [1, .97, .9]], ring: [1, .93, .8], fall: 1, size: 15, light: .44, rings: 1, doppler: .3, haze: .2,
    sky: [[.018, .1, .13], [.01, .12, .15], [.045, .05, .14], [.12, .12, .11]], tint: [.05, .4, .45], base: [.001, .004, .006], clouds: .85,
    dust: { warm: [1, .9, .74], white: [.96, .98, 1], blue: [.5, .85, .92], pink: [.9, .76, .6], violet: [.3, .62, .7] }, gas: .7 }),
  make('ultra', 'Ultraviolet', 'Violet heat, indigo night', '#8b5cff', '#030109', '#bb9dff', {
    heat: [[.13, .015, .46], [.4, .14, 1], [.72, .5, 1], [.97, .92, 1]], ring: [.8, .66, 1], light: 1.1, corona: .22,
    sky: [[.1, .02, .34], [.03, .04, .3], [.26, .02, .3], [.1, .08, .2]], tint: [.4, .1, 1], base: [.003, .001, .011],
    dust: { warm: [.86, .74, 1], white: [.93, .92, 1], blue: [.5, .5, 1], pink: [.95, .4, 1], violet: [.5, .25, 1] } }),
  make('abyss', 'Abyss', 'Teal glow in deep water', '#22c9d6', '#000406', '#8df3f7', {
    heat: [[0, .09, .15], [.015, .4, .5], [.32, .85, .9], [.88, 1, 1]], ring: [.6, .97, 1], size: 13, haze: 1.8, light: .95,
    sky: [[0, .07, .15], [.0, .12, .17], [.01, .04, .16], [.05, .12, .14]], tint: [0, .4, .6], base: [.0005, .004, .007], lanes: .7, stars: [.8, .5, .3],
    dust: { warm: [.66, 1, .97], white: [.86, 1, 1], blue: [.25, .8, .95], pink: [.3, .9, .75], violet: [.1, .5, .75] }, specks: 1.2, gas: 1.1 }),
];

// ---------- your own changes to a theme (cfg.look.tune[theme id]) ----------
const rgb = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 1.7);
const turn = (c, a) => { const s = Math.sin(a), k = Math.cos(a), m = (c[0] + c[1] + c[2]) / 3 * (1 - k), q = s * 0.57735; // the same colour, further round the wheel
  return [c[0] * k + m + q * (c[2] - c[1]), c[1] * k + m + q * (c[0] - c[2]), c[2] * k + m + q * (c[1] - c[0])].map(v => Math.max(0, v)); };
export const TUNES = [['light', 'Disk light', 0, 2], ['size', 'Disk size', 4, 15.5], ['rings', 'Clean rings', 0, 1], ['corona', 'Corona', 0, 2.5], ['jets', 'Jets', 0, 1.5], ['twoTone', 'Two colours', 0, 1], ['clouds', 'Clouds', 0, 1.8], ['specks', 'Star dust', 0, 1.6]];
export const holeId = () => (HOLES.some(h => h.id === cfg.look.hole) ? cfg.look.hole : 'gold');
export function holeTheme(id = holeId(), tune = cfg.look.tune?.[id]) {
  const t = { ...HOLES.find(h => h.id === id) };
  for (const [k, , lo, hi] of TUNES) if (Number.isFinite(tune?.[k])) t[k] = Math.min(hi, Math.max(lo, tune[k]));
  if (tune?.disk) {
    const c = rgb(tune.disk), hot = mix3(c, [1, 1, 1], .45);
    Object.assign(t, { heat: [c.map(v => v ** 1.6 * .5), c, hot, mix3(c, [1, 1, 1], .88)], ring: mix3(c, [1, 1, 1], .55), jetC: c, two: [turn(c, .9), turn(c, -.9)], sun: tune.disk, sat: 1, dust: { ...t.dust, warm: hot } });
  }
  if (tune?.sky) {
    const c = rgb(tune.sky), pale = mix3(c, [1, 1, 1], .4);
    Object.assign(t, { sky: [c.map(v => v * .27), turn(c, -.7).map(v => v * .22), turn(c, .8).map(v => v * .28), pale.map(v => v * .16)], tint: c, sat: 1, dust: { ...t.dust, blue: pale, violet: c, pink: turn(c, .8) } });
  }
  return t;
}

// ---------- what fills the space (14 floats a point, see dust in hole.js) ----------
const writer = n => { const a = new Float32Array(n * 14); let o = 0; return { put(U, V, y, a0, sp, size, c, al) { a.set(U, o); a.set(V, o + 3); a[o + 6] = y; a[o + 7] = a0; a[o + 8] = sp; a[o + 9] = size; a.set(c, o + 10); a[o + 13] = al; o += 14; }, get data() { return a.subarray(0, o); } }; };
const made = new Map(); // the last two galaxies, so opening the map or changing pages never makes one twice
// A two-armed spiral that turns as one piece, sparks circling close to the hole, and far stars all around. Made in slices, so the page never stutters.
export function galaxy(N, gas, th) {
  const key = [N, gas, th.specks, th.gas, JSON.stringify(th.dust)].join();
  if (!made.has(key)) { made.set(key, spiral(Math.round(N * th.specks), Math.round(gas * Math.min(1, th.gas * 3)), th)); if (made.size > 2) made.delete(made.keys().next().value); }
  return made.get(key);
}
async function spiral(N, gas, { dust: { warm: WARM, white: WHITE, blue: BLUE, pink: PINK, violet: VIOLET }, gas: thick }) {
  const r = rng('galaxy'), w = writer(N + gas), flat = (R, y, a, sp, size, c, al) => w.put([R, 0, 0], [0, 0, R], y, a, sp, size, c, al);
  const arm = blur => { const R = 330 + r() ** 1.25 * 1250; return [R, (r() < 0.5 ? 0 : Math.PI) + Math.log(R / 330) * 2.5 + gauss(r) * blur * (0.6 + 240 / R)]; };
  for (let i = 0; i < N; i++) {
    const kind = i / N, big = r() ** 6; if (i % 6000 === 5999) await new Promise(ok => setTimeout(ok));
    if (kind < 0.74) { const [R, a] = arm(0.24), k = Math.min(1, (R - 330) / 700); flat(R, gauss(r) * (9 + R * 0.022), a, 0.007, 0.6 + r() * 0.8 + big * 3, r() < 0.05 ? PINK : mix3(WARM, r() < 0.6 ? BLUE : WHITE, k), 0.16 + r() * 0.44 + big * 0.6); }
    else if (kind < 0.92) { const R = 300 + r() ** 0.8 * 1300; flat(R, gauss(r) * (14 + R * 0.05), r() * TAU, 0.007 + 1.5 / R ** 1.2, 0.6 + r() * 0.9, mix3(WARM, WHITE, r()), 0.1 + r() * 0.32); }
    else if (kind < 0.955) { const R = 215 + r() * 150; flat(R, gauss(r) * 7, r() * TAU, 34 / R ** 1.3, 0.6 + r() * 0.8, WARM, 0.25 + r() * 0.5); }
    else { const u = r() * 2 - 1, a = r() * TAU, q = Math.sqrt(1 - u * u), R = 900 + r() * 2300, U = [q * Math.cos(a) * R, u * R, q * Math.sin(a) * R], V = norm(cross(U, [0, 1, 0.3])).map(x => x * R); w.put(U, V, 0, r() * TAU, 0.002, 1.4 + r() * 2 + big * 5, r() < 0.2 ? WARM : r() < 0.5 ? BLUE : WHITE, 0.2 + r() * 0.5); }
  }
  for (let i = 0; i < gas; i++) { const [R, a] = arm(0.2), k = Math.min(1, (R - 330) / 600), q = r(); flat(R, gauss(r) * R * 0.03, a, 0.007, 130 + r() * 210, mix3(WARM, q < 0.4 ? VIOLET : q < 0.8 ? BLUE : PINK, 0.25 + k * 0.75), (0.036 + r() * 0.05) * thick); }
  return w.data;
}
export const comets = (n, still) => [...Array(n)].map((_, i) => { const q = rng('comet' + i), R = 420 + q() * 700, inc = (q() - 0.5) * 1.6, node = q() * TAU;
  const u = [Math.cos(node), 0, Math.sin(node)], v = norm(cross([0, 1, 0], u)), w = [v[0] * Math.cos(inc), Math.sin(inc), v[2] * Math.cos(inc)];
  return { R, u, w: norm(w), a: q() * TAU, sp: (0.04 + q() * 0.06) * (q() < 0.5 ? 1 : -1) * (still ? 0.1 : 1), len: 0.9 + q() * 1.1 }; });
// Each group of the map gets its own nebula and star dust; the comets come after them.
export function clouds(G, list, { dust: { white: WHITE, blue: BLUE } }) {
  const w = writer(G.length * 134 + list.length * 900);
  for (const g of G) {
    const r = rng('cloud' + g.key), c = g.key === 'trades' ? [0.28, 0.66, 0.72] : g.rgb.map(v => v / 255), n = g.items.length ? 14 : 5, s = Math.min(150, 40 + g.spread * 1.15);
    for (let i = 0; i < n; i++) w.put([g.pos[0] + gauss(r) * s * 0.62, 0, g.pos[2] + gauss(r) * s * 0.62], [0, 0, 0], g.pos[1] + gauss(r) * s * 0.36, 0, 0, s * (1.1 + r() * 1.3), mix3(c, i % 3 ? c : BLUE, 0.35), g.items.length ? 0.115 : 0.05);
    for (let i = 0; i < 120; i++) w.put([g.pos[0] + gauss(r) * s * 0.75, 0, g.pos[2] + gauss(r) * s * 0.75], [0, 0, 0], g.pos[1] + gauss(r) * s * 0.5, 0, 0, 0.4 + r() ** 3 * 1.6, mix3(c, WHITE, r() * 0.6), 0.16 + r() * 0.4);
  }
  for (const m of list) for (let i = 0; i < 900; i++) { // a comet is one orbit's worth of points, packed towards its head
    const f = (i / 899) ** 1.35, U = m.u.map(x => x * m.R), V = m.w.map(x => x * m.R);
    w.put(U, V, 0, m.a - Math.sign(m.sp) * f * m.len, m.sp, i ? 1.1 + 3.2 * (1 - f) ** 3 : 15, i ? mix3(WHITE, BLUE, f) : WHITE, i ? 0.26 * (1 - f) ** 2.2 : 0.9);
  }
  return w.data;
}

// ---------- camera ----------
// Stands `dist` from the hole and frames it at (x, y), as a share of the screen from its centre, turned by `roll`.
export function shot({ yaw, pitch, dist, x, y, roll }, W, H, F) {
  const cp = Math.cos(pitch), cam = [dist * cp * Math.sin(yaw), dist * Math.sin(pitch), dist * cp * Math.cos(yaw)];
  let fw = norm(cam.map(v => -v)), rt = norm(cross(fw, [0, 1, 0])), up = cross(rt, fw);
  const c = Math.cos(roll), s = Math.sin(roll); [rt, up] = [rt.map((v, i) => v * c + up[i] * s), up.map((v, i) => v * c - rt[i] * s)];
  const T = fw.map((v, i) => v - rt[i] * (x * W / F) - up[i] * (y * H / F));
  fw = norm(T); rt = norm(rt.map((v, i) => v - fw[i] * dot(rt, fw))); up = cross(rt, fw);
  const o = cam.map(v => -v), z = dot(o, fw);
  return { cam, fw, rt, up, F, hole: z > 1 ? [dot(o, rt) / z * F, dot(o, up) / z * F, z] : [0, 0, 1e9] };
}

// ---------- the hole behind the app ----------
// Every page has its own place to stand, so going from one to the next is a flight. [yaw, pitch, distance, x, y, roll]
export const VIEWS = {
  home: [0.55, 0.17, 560, 0.33, 0.27, -0.42], session: [2.3, 0.1, 430, -0.41, 0.2, 0.3], journal: [1.2, 0.34, 640, 0.4, 0.16, 0.25], trades: [-0.6, 0.07, 620, -0.37, 0.3, -0.2],
  stats: [3.4, 0.5, 660, 0.4, 0.22, -0.55], markets: [4.2, 0.13, 520, 0.42, 0.3, 0.38], prop: [5.1, 0.24, 560, -0.4, 0.1, -0.35], study: [1.9, 0.62, 720, 0.38, 0.25, 0.15],
  backtest: [2.9, 0.2, 600, -0.39, 0.27, 0.5], habits: [0.1, 0.3, 540, 0.37, 0.24, 0.32],
};
const TALL = { x: 0.12, y: 0.31, far: 1.5 }; // a phone held upright: the hole sits behind the page title
let B = null;
const FLOW = { alive: 1, calm: 0.35, still: 0 };
const key = () => holeId() + JSON.stringify(cfg.look.tune?.[holeId()] || '');

// Start, stop or re-dress the background so it matches the settings. False: this browser can't draw it.
export function cosmos() {
  if (cfg.look.bg !== 'hole') { B?.end(); return true; }
  if (!B) return begin();
  if (B.key !== key()) B.dress();
  B.wake();
  return true;
}
function begin() {
  const cv = document.createElement('canvas'), veil = document.createElement('div'), mobile = small(), still = reduced();
  cv.id = 'cos'; veil.id = 'veil'; cv.setAttribute('aria-hidden', 'true'); $('#sky').before(cv, veil);
  let th = holeTheme(), sp = space(cv, { theme: th, mobile, still, level: mobile ? 4 : 2, budget: mobile ? 14 : 7 });
  if (!sp) { cv.remove(); veil.remove(); return false; }
  const tail = comets(4, still), fill = () => { const mine = th; galaxy(mobile ? 9000 : 60000, mobile ? 80 : 240, th).then(a => { if (B && th === mine) { sp.dust(a); wake(); } }); sp.extra(clouds([], tail, th)); };
  let W = 0, H = 0, raf = 0, last = 0, raw = 0, t = 0, busy = 0, page = '', view = null, c = null, drawn = false, mx = 0, my = 0, px = 0, py = 0, sy = 0;
  const wake = (ms = 3800) => { busy = Math.max(busy, performance.now() + ms); };
  const size = () => { if (cv.clientWidth === W && Math.abs(cv.clientHeight - H) < 2) return; W = cv.clientWidth; H = cv.clientHeight; if (W && H) { sp.resize(W, H, Math.min(devicePixelRatio || 1, 1.5)); drawn = false; aim(); wake(900); } };
  function aim() {
    const p = document.body.dataset.page || 'home', v = VIEWS[p] || VIEWS.home, tall = H > W * 1.15, mid = W < 1500 && !tall;
    page = p; view = { yaw: v[0], pitch: v[1], dist: v[2] * (tall ? TALL.far : mid ? 1.1 : 1), x: tall ? TALL.x * Math.sign(v[3]) : v[3] * (mid ? 0.86 : 1), y: tall ? TALL.y : mid ? 0.33 : v[4], roll: v[5] };
    c ??= still ? { ...view } : { ...view, yaw: view.yaw - 0.9, pitch: 0.8, dist: 2200, x: 0, y: 0.1, roll: view.roll * 2 }; // opening the app is a fly-in
    while (view.yaw - c.yaw > Math.PI) c.yaw += TAU; while (view.yaw - c.yaw < -Math.PI) c.yaw -= TAU; // the short way round
    document.documentElement.style.setProperty('--la', Math.round(Math.atan2(-view.x * W, -view.y * H) * 180 / Math.PI) + 'deg'); // the hole lights the cards from its own side
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const ms = now - raw; raw = now;
    if (document.body.dataset.page === 'map') { page = 'map'; return; } // the map has the hole to itself
    if (document.body.dataset.page !== page) { aim(); wake(); }
    const flow = still ? 0 : FLOW[cfg.look.flow] ?? 1, moving = now < busy;
    if (drawn && ((topLayer() && !topLayer().el.classList.contains('see')) || (!flow && !moving))) { last = now; return; } // a sheet covers it, or it is set to hold still: let the graphics card rest
    if (now - last < (moving ? 15 : flow < 1 ? 48 : 31)) return; // about 60 frames a second while it moves, 30 while it only drifts
    const dt = Math.min(0.06, (now - last) / 1000), k = 1 - Math.exp(-dt * 1.9), q = 1 - Math.exp(-dt * 4); last = now; t += dt * (flow || (moving && !still ? 0.6 : 0));
    for (const i in view) c[i] = lerp(c[i], view[i], still ? 1 : k);
    px = lerp(px, mx, q); py = lerp(py, my, q); sy = lerp(sy, Math.min(1.6, scrollY / 1400), q);
    const roam = still ? 0 : 1, v = { ...c, yaw: c.yaw + t * 0.008 + (px * 0.07 + sy * 0.5) * roam, pitch: Math.min(1.2, c.pitch + (py * 0.05 + sy * 0.16) * roam), y: c.y + sy * 0.05 };
    const ok = sp.draw({ ...shot(v, W, H, Math.min(W, H) * 0.95 + 120), t, nodes: null, count: 0, ms });
    if (ok === null) { wake(); return; } // still compiling
    if (ok === false) { end(); $('#sky').style.display = ''; dispatchEvent(new Event('nohole')); return; } // no luck, or the graphics card was reset
    if (!drawn) { drawn = true; cv.classList.add('on'); }
  }
  const move = e => { if (e.pointerType === 'mouse' && cfg.look.parallax) { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; wake(700); } }, roll = () => wake(700);
  const ro = new ResizeObserver(size);
  function end() { cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('pointermove', move); removeEventListener('scroll', roll); sp.stop(); cv.remove(); veil.remove(); B = null; }
  let swap = 0;
  B = { key: key(), wake, end, level: () => sp.level(), cost: () => sp.cost(),
    dress() { B.key = key(); cv.classList.remove('on'); clearTimeout(swap); swap = setTimeout(() => { th = holeTheme(); sp.dress(th); fill(); drawn = false; wake(); }, drawn ? 240 : 0); } };
  addEventListener('pointermove', move, { passive: true }); addEventListener('scroll', roll, { passive: true });
  size(); ro.observe(cv); fill(); wake(6000); raf = requestAnimationFrame(frame);
  return true;
}
export const holeStats = () => B && { level: B.level(), cost: B.cost() };

// ---------- little portraits of every theme, for the picker ----------
const shots = new Map();
export async function portraits(list, show) {
  const todo = list.filter(([k]) => { if (shots.has(k)) show(k, shots.get(k)); return !shots.has(k); });
  if (!todo.length) return;
  const W = 400, H = 250, cv = document.createElement('canvas'), sp = space(cv, { theme: todo[0][1], level: 1, budget: 1e9, sky: 1024 });
  if (!sp) return;
  sp.resize(W, H, 1);
  for (const [k, th] of todo) {
    sp.dress(th); sp.dust(await galaxy(15000, 90, th));
    let ok; while ((ok = sp.draw({ ...shot({ yaw: 0.55, pitch: 0.19, dist: 560, x: 0, y: 0, roll: -0.2 }, W, H, 330), t: 9, nodes: null, count: 0, ms: 16 })) === null) await new Promise(r => setTimeout(r, 60));
    if (!ok) break;
    shots.set(k, cv.toDataURL('image/webp', 0.9)); if (shots.size > 40) shots.delete(shots.keys().next().value);
    show(k, shots.get(k)); await new Promise(r => setTimeout(r));
  }
  sp.stop();
}
