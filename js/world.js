// Dotted world map: land from a 1.5° grid, live day and night, market cities that glow while open, and an optional spinning globe.
import { MARKETS, isOpen } from './core.js';
import { cfg } from './db.js';
import { timeIn } from './ui.js';

// 240×96 cells of 1.5°, rows from 84°N down to 60°S, one bit per cell (Natural Earth 110m land, public domain).
const LAND = 'AAAAAAAAAAAAAADAfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPj/z////3EAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/++f///w8AAPADgAEAAOADAAAAAAAAAAAAAAAg3N4f/v///wcAAB8AAAAAAAA4AAAAAAAAAAAAAAADAOAH/P///wcAAA4AAAAAAAAwAAAAAAAAAAAAAAC8cQwBAP///wcAAAAAAIAHAMD/DwDwAAAAAAAAAOAAAAAAAPz//wMAAAAAAGAAAPz/AQAAAAAAAAAAAOBdc/MDAPj//wEAAAAAABjAwP///z9gAAAAA4AAAED8A/P/AOD//wEAAAAAADjg/v///z//HwCAAPj/A0/8X4PwB/D//wAAAOA/AADh/v///////wM+A/7///8Pw56BB+D/DwAAAPz/Y+zf/f//////////N/D///////+Bf/D/AQAAAP7/x////v//////////GP7//////7/wJ+AfAH4AAD9++P//////////////AOD//////88GH8AfAAwAwJ////////////////9/APz//////wNxDIAPAAAA8M///////////////98/APzf/////wHwAwAGAAAA+M///////////////+ADAPAB+P///wHwMwAAAAAA8A//////////////ZBgAAIACgP///wPgfwAAAAAQAAf///////////8fAA4AACAAAP///z/gfwAAAAAwYMf///////////8PAB8AAAQAAP7////5/wMAAABoQOj///////////8DAA8AAAAAgPz////5/wcAAADs+P////////////9/AAcAAAAAAPj////7/wMAAADg+f////////////9/AAEAAAAAAPj/////zwAAAAAw/v////////////+/AAAAAAAAAPD/////Gw4AAACg//////////////8fAAAAAAAAAOD/////HxAAAADA//////////////8fAAAAAAAAAOD//////wAAAACA//9P/vj///////8PAAAAAAAAAOD/////EwAAAACA//wHfPz////////HAAAAAAAAAOD/////AQAAAAD8g/EH8Pj////////gAAAAAAAAAOD/////AAAAAAD8Aebn+fH//////z8AAAAAAAAAAOD///9/AAAAAAD8AGT8//H//////xpgAAAAAAAAAMD///8/AAAAAAD8AMT8//H/////fzggAAAAAAAAAID///8fAAAAAABwdAD8/////////zE4AAAAAAAAAID///8fAAAAAACwfwBD/////////zA/AAAAAAAAAAD+//8PAAAAAAD4fwAA/////////wAHAAAAAAAAAAD8//8DAAAAAAD8/2OA/////////4EAAAAAAAAAAADo//8DAAAAAAD8/+///////////wEAAAAAAAAAAADo/wkCAAAAAAD+//////z//////wEAAAAAAAAAAADYfwACAAAAAID///8///n//////wEAAAAAAAAAAACgfwAWAAAAAMD///9//+H//////wAAAAAAAAAAAAAgfwAAAAAAAMD///9//jPg////fwAAAAAAAAAAAAAAfgAAAAAAAOD//////H/A////PwEAAAAAAAAAAAAAfAAIAAAAAOD//////f/A/+f/BwAAAAAAAAAAAAAAfDBwAAAAAOD/////+X8A/sN/AAAAAAAAAAAAAAAA+DgAAwAAAOD/////+T8A/oB/AwAAAAAAAAAAAAAA4B8AAAAAAOD/////8x8AfoB/AAMAAAAAAAAAAAAAgPwAAAAAAOD/////8wcAPoD+AAEAAAAAAAAAAAAAAPgBAAAAAOD/////7wEAHAD+AQEAAAAAAAAAAAAAAMAAAAAAAOD/////PwAAHAD8AQQAAAAAAAAAAAAAAICAAgAAAMD/////HwMAGADgAAoAAAAAAAAAAAAAAADBfgAAAID//////wMAGABAAAAAAAAAAAAAAAAAAADy/wAAAID//////wEAIAAGAAwAAAAAAAAAAAAAAADw/wEAAAD//////wEAIAAIAAgAAAAAAAAAAAAAAADw/x8AAAD8+P///wAAAAAZYAAAAAAAAAAAAAAAAADg/z8AAAAAwP///wAAAAAbMAAAAAAAAAAAAAAAAADw/z8AAAAAwP//fwAAAAAWfAAAAAAAAAAAAAAAAAD4/38AAAAAwP//HwAAAAAcficAAAAAAAAAAAAAAAD8//8BAAAAwP//DwAAAAAYPiABAAAAAAAAAAAAAAD8//8DAAAAwP//BwAAAAA4vgEaAAAAAAAAAAAAAAD8//8/AAAAgP//BwAAAABwEBL+AAAAAAAAAAAAAAD8////AAAAAP//AwAAAABgAADwAQAAAAAAAAAAAAD8////AQAAAP//AwAAAADABADyAwEAAAAAAAAAAAD4////AQAAAP7/AwAAAAAAHADwBgQAAAAAAAAAAADw////AAAAAP7/BwAAAAAAAAQADAAAAAAAAAAAAADw//9/AAAAAP7/BwAAAAAAAAAAAAAAAAAAAAAAAADg//9/AAAAAP7/BwAAAAAAAICHAAAAAAAAAAAAAADg//8/AAAAAP//BwEAAAAAANDHAAAAAAAAAAAAAADA//8/AAAAAP//hwMAAAAAAPjHAQAAAAAAAAAAAAAA//8/AAAAAP//4QEAAAAAAPzfAQAAAAAAAAAAAAAA/v8/AAAAAP//4AEAAAAAAP7/AwAAAAAAAAAAAAAA/v8fAAAAAP5/wAAAAAAAgP//ByAAAAAAAAAAAAAA/v8fAAAAAP7/4AAAAAAA4P//D0AAAAAAAAAAAAAA/v8HAAAAAPz/4AAAAAAA8P//HwAAAAAAAAAAAAAA/v8AAAAAAPx/YAAAAAAA8P//PwAAAAAAAAAAAAAA/v8AAAAAAPw/AAAAAAAA8P//PwAAAAAAAAAAAAAA/v8AAAAAAPw/AAAAAAAA8P//PwAAAAAAAAAAAAAA/38AAAAAAPgfAAAAAAAA4P//PwAAAAAAAAAAAAAA/z8AAAAAAPAPAAAAAAAA4P//PwAAAAAAAAAAAAAA/x8AAAAAAPAHAAAAAAAA4B/+PwAAAAAAAAAAAAAA/w8AAAAAAPABAAAAAAAA4Af0HwAAAAAAAAAAAAAA/wMAAAAAAAAAAAAAAAAAAADwDwAIAAAAAAAAAACA/wMAAAAAAAAAAAAAAAAAAADgDwAQAAAAAAAAAACA/wEAAAAAAAAAAAAAAAAAAADAAgBwAAAAAAAAAACAfwAAAAAAAAAAAAAAAAAAAAAAAAAwAAAAAAAAAACAHwAAAAAAAAAAAAAAAAAAAAAABgAQAAAAAAAAAACAHwAAAAAAAAAAAAAAAAAAAAAABgAMAAAAAAAAAADADwAAAAAAAAAAAAAAAAAAAAAAAAADAAAAAAAAAADABwAAAAAAAAAAAAAAAAAAAAAAAIADAAAAAAAAAADADwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAgwEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const COLS = 240, ROWS = 96, STEP = 1.5, TOP = 84, SPAN = ROWS * STEP, RAD = Math.PI / 180, TAU = 2 * Math.PI;
const LV = 10, AMAX = 0.58; // dots are batched into LV brightness levels, up to AMAX opacity
const trig = (lon, lat) => ({ sl: Math.sin(lon * RAD), cl: Math.cos(lon * RAD), sp: Math.sin(lat * RAD), cp: Math.cos(lat * RAD) });
const CITIES = [
  { k: 'Asia', name: 'Tokyo', lon: 139.69, lat: 35.69 },
  { k: 'London', name: 'London', lon: -0.13, lat: 51.51 },
  { k: 'New York', name: 'New York', lon: -74.01, lat: 40.71 },
  { name: 'Frankfurt', lon: 8.68, lat: 50.11 },
  { name: 'Sydney', lon: 151.21, lat: -33.87 },
].map(c => ({ ...c, ...trig(c.lon, c.lat), m: MARKETS.find(m => m.k === c.k) }));
const rgba = (c, a) => {
  const h = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(c)?.[1];
  if (!h) return c; // shortcut: only hex colours get transparency; the theme and Looks use hex
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};

let LP;
// Land cells, decoded once: degrees for the flat map, sines and cosines for the globe.
function land() {
  if (LP) return LP;
  const b = atob(LAND), lon = [], lat = [], keep = [];
  for (let i = 0; i < COLS * ROWS; i++) {
    if (!(b.charCodeAt(i >> 3) & (1 << (i & 7)))) continue;
    const c = i % COLS, la = TOP - (Math.floor(i / COLS) + 0.5) * STEP;
    lon.push(-180 + (c + 0.5) * STEP); lat.push(la);
    keep.push(c % Math.max(1, Math.round(1 / Math.cos(la * RAD))) === 0); // near the poles cells crowd together on a sphere
  }
  const t = lon.map((v, i) => trig(v, lat[i])), F = k => Float32Array.from(t, x => x[k]);
  return (LP = { n: lon.length, lon: Float32Array.from(lon), lat: Float32Array.from(lat), keep: Uint8Array.from(keep), sl: F('sl'), cl: F('cl'), sp: F('sp'), cp: F('cp') });
}

// Subsolar point (NOAA approximation, about 0.1°): where the sun is straight overhead at instant d.
function sunAt(d) {
  const y = d.getUTCFullYear(), h = (d - Date.UTC(y, d.getUTCMonth(), d.getUTCDate())) / 36e5;
  const g = ((2 * Math.PI) / 365) * (Math.floor((d - Date.UTC(y, 0, 1)) / 864e5) + (h - 12) / 24);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  return { lat: dec / RAD, lon: (((((720 - h * 60 - eq) / 4) % 360) + 540) % 360) - 180 };
}

// Mounts a canvas in host (a .world div). Returns stop(), which removes it and every timer and listener.
export function mountWorld(host, { globe = false } = {}) {
  const P = land(), cv = document.createElement('canvas'), ctx = cv.getContext('2d'), shade = new Float32Array(P.n);
  let W = 0, H = 0, dpr = 1, sun, C, raf = 0, last = 0, drawn = 0, seen = true, alive = true, drag = null, rot = -35, tilt = 24, aria = '';
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('still');
  cv.setAttribute('role', 'img');
  if (globe) cv.style.touchAction = 'pan-y'; // sideways swipes spin the globe, vertical ones still scroll the page
  else cv.style.cursor = 'default';
  host.append(cv);

  // Sun, day and night per land cell, and theme colours: refreshed once a minute.
  function light() {
    sun = sunAt(new Date());
    const sa = Math.sin(sun.lat * RAD), ca = Math.cos(sun.lat * RAD), sb = Math.sin(sun.lon * RAD), cb = Math.cos(sun.lon * RAD);
    for (let i = 0; i < P.n; i++) {
      const z = P.sp[i] * sa + P.cp[i] * ca * (P.cl[i] * cb + P.sl[i] * sb); // cosine of the sun's zenith angle
      const x = Math.min(1, Math.max(0, (z + 0.1) / 0.2)); // night to day across civil twilight (about ±6°)
      shade[i] = x * x * (3 - 2 * x);
    }
    const st = getComputedStyle(document.body), v = (k, f) => st.getPropertyValue(k).trim() || f;
    C = { ac: v('--ac', cfg.look?.accent || '#7c5cff'), amber: v('--amber', '#fbbf24'), t3: v('--t3', '#6c6c76'), mono: v('--mono', 'ui-monospace,monospace'),
      m: Object.fromEntries(MARKETS.map(m => [m.k, /^var\(--[\w-]+\)$/.test(m.c) ? v(m.c.slice(4, -1), '#fff') : m.c])) };
  }
  const halo = (x, y, r, c, a) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(c, a)); g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  };
  const levels = () => Array.from({ length: LV }, () => new Path2D());
  const fill = ps => ps.forEach((p, k) => { if (k) { ctx.fillStyle = `rgba(236,236,248,${((k / (LV - 1)) * AMAX).toFixed(3)})`; ctx.fill(p); } });
  const level = a => Math.min(LV - 1, Math.round((a / AMAX) * (LV - 1)));

  // Market city: glow while its session is open, name and local time beside it; f fades it near the globe's edge.
  function city(c, x, y, f) {
    if (!c.m) { ctx.fillStyle = `rgba(255,255,255,${0.26 * f})`; ctx.beginPath(); ctx.arc(x, y, 1.8 * dpr, 0, TAU); ctx.fill(); return; }
    const open = isOpen(c.m), col = C.m[c.k], name = c.name.toUpperCase(), time = timeIn(c.m.tz), pad = 10 * dpr;
    const f1 = `600 ${9.5 * dpr}px ${C.mono}`, f2 = `500 ${10.5 * dpr}px ${C.mono}`;
    ctx.globalAlpha = f;
    if (open) halo(x, y, 18 * dpr, col, 0.5);
    ctx.fillStyle = open ? col : 'rgba(255,255,255,.45)';
    ctx.beginPath(); ctx.arc(x, y, (open ? 3.2 : 2.4) * dpr, 0, TAU); ctx.fill();
    if (open) { ctx.strokeStyle = rgba(col, 0.6); ctx.lineWidth = dpr; ctx.beginPath(); ctx.arc(x, y, 6.5 * dpr, 0, TAU); ctx.stroke(); }
    ctx.letterSpacing = `${dpr}px`; ctx.font = f1;
    const w1 = ctx.measureText(name).width; ctx.font = f2;
    const w = Math.max(w1, ctx.measureText(time).width), left = x + pad + w > W - 4 * dpr, tx = left ? x - pad : x + pad;
    ctx.textAlign = left ? 'right' : 'left';
    ctx.fillStyle = open ? col : C.t3; ctx.fillText(time, tx, y + 11 * dpr);
    ctx.font = f1; ctx.fillStyle = open ? '#fff' : C.t3; ctx.fillText(name, tx, y - 1.5 * dpr);
    ctx.letterSpacing = '0px'; ctx.textAlign = 'left'; ctx.globalAlpha = 1;
  }

  function flat() {
    const s = Math.min(W / 360, H / SPAN), ox = (W - 360 * s) / 2, oy = (H - SPAN * s) / 2;
    const X = lo => ox + (lo + 180) * s, Y = la => oy + (TOP - la) * s, r = Math.max(0.6 * dpr, STEP * s * 0.32), ps = levels();
    ctx.save(); ctx.beginPath(); ctx.rect(ox, oy, 360 * s, SPAN * s); ctx.clip();
    const sx = X(sun.lon), sy = Y(sun.lat);
    for (const dx of [-360 * s, 0, 360 * s]) { // daylight glow, wrapped across the date line
      const g = ctx.createRadialGradient(sx + dx, sy, 0, sx + dx, sy, 110 * s);
      g.addColorStop(0, 'rgba(255,255,255,.055)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(ox, oy, 360 * s, SPAN * s);
    }
    // Terminator: latitude where the sun sits on the horizon, for every longitude.
    const td = Math.tan((Math.abs(sun.lat) < 0.05 ? 0.05 : sun.lat) * RAD), line = new Path2D();
    for (let lo = -180; lo <= 180; lo += 2) line[lo > -180 ? 'lineTo' : 'moveTo'](X(lo), Y(Math.atan(-Math.cos((lo - sun.lon) * RAD) / td) / RAD));
    ctx.lineJoin = 'round';
    for (const [w, a] of [[22, 0.05], [9, 0.07], [1.2, 0.4]]) { ctx.lineWidth = w * dpr; ctx.strokeStyle = rgba(C.ac, a); ctx.stroke(line); }
    for (let i = 0; i < P.n; i++) {
      const x = X(P.lon[i]), y = Y(P.lat[i]), p = ps[level(0.1 + 0.46 * shade[i])];
      p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU);
    }
    fill(ps);
    halo(sx, sy, 14 * dpr, C.amber, 0.45);
    ctx.fillStyle = C.amber; ctx.beginPath(); ctx.arc(sx, sy, 2.6 * dpr, 0, TAU); ctx.fill();
    ctx.restore();
    for (const c of CITIES) city(c, X(c.lon), Y(c.lat), 1);
  }

  function sphere() {
    const R = Math.min(W, H) / 2 - 26 * dpr, cx = W / 2, cy = H / 2, r = Math.max(0.7 * dpr, R * STEP * RAD * 0.34), ps = levels();
    const s0 = Math.sin(rot * RAD), c0 = Math.cos(rot * RAD), sp0 = Math.sin(tilt * RAD), cp0 = Math.cos(tilt * RAD);
    // Orthographic projection; z > 0 faces the viewer.
    const proj = (sl, cl, sp, cp) => { const cd = cl * c0 + sl * s0; return [cx + R * cp * (sl * c0 - cl * s0), cy - R * (cp0 * sp - sp0 * cp * cd), sp0 * sp + cp0 * cp * cd]; };
    const g = ctx.createRadialGradient(cx, cy, R * 0.94, cx, cy, R * 1.25);
    g.addColorStop(0, rgba(C.ac, 0.26)); g.addColorStop(1, rgba(C.ac, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.25, 0, TAU); ctx.fill();
    const b = ctx.createRadialGradient(cx - R * 0.4, cy - R * 0.45, R * 0.05, cx, cy, R);
    b.addColorStop(0, '#15131f'); b.addColorStop(1, '#040406');
    ctx.fillStyle = b; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba(C.ac, 0.35); ctx.lineWidth = 1.2 * dpr; ctx.stroke();
    for (let i = 0; i < P.n; i++) {
      if (!P.keep[i]) continue;
      const cd = P.cl[i] * c0 + P.sl[i] * s0, z = sp0 * P.sp[i] + cp0 * P.cp[i] * cd;
      if (z < 0.03) continue;
      const x = cx + R * P.cp[i] * (P.sl[i] * c0 - P.cl[i] * s0), y = cy - R * (cp0 * P.sp[i] - sp0 * P.cp[i] * cd), p = ps[level((0.1 + 0.46 * shade[i]) * (0.35 + 0.65 * z))];
      p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU);
    }
    fill(ps);
    const u = trig(sun.lon, sun.lat), [ux, uy, uz] = proj(u.sl, u.cl, u.sp, u.cp);
    if (uz > 0) { halo(ux, uy, 16 * dpr, C.amber, 0.4 * uz); ctx.fillStyle = C.amber; ctx.beginPath(); ctx.arc(ux, uy, 2.6 * dpr, 0, TAU); ctx.fill(); }
    for (const c of CITIES) { const [x, y, z] = proj(c.sl, c.cl, c.sp, c.cp); if (z > 0.05) city(c, x, y, Math.min(1, z * 4)); }
  }

  function frame() {
    if (!W || !C) return;
    ctx.clearRect(0, 0, W, H);
    if (globe) sphere(); else flat();
    drawn = Date.now();
    const open = CITIES.filter(c => c.m && isOpen(c.m)).map(c => c.name);
    const a = `World map with day and night right now. ${open.length ? `${open.join(' and ')} ${open.length > 1 ? 'are' : 'is'} open.` : 'Tokyo, London and New York are closed.'}`;
    if (a !== aria) cv.setAttribute('aria-label', (aria = a));
  }
  // Globe only: about 30 fps while it spins or is dragged; nothing runs off-screen or in a hidden tab.
  function loop(t) {
    raf = 0;
    if (!alive || !seen || document.hidden) return void (last = 0);
    if (!last || drag || t - last >= 30) {
      if (!drag && !still() && last) rot -= Math.min(100, t - last) * 0.004; // west to east, like the real thing
      last = t; frame();
    }
    if (drag || !still()) raf = requestAnimationFrame(loop);
  }
  const kick = () => { if (alive && !raf) raf = requestAnimationFrame(loop); };
  const wake = () => {
    if (!alive || !seen || document.hidden) return;
    const stale = Date.now() - drawn > 6e4;
    if (stale) light();
    if (globe) kick(); else if (stale) frame();
  };

  light();
  const ro = new ResizeObserver(() => {
    dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(host.clientWidth * dpr), h = Math.round(host.clientHeight * dpr);
    if (!w || !h || (w === W && h === H)) return;
    cv.width = W = w; cv.height = H = h;
    if (globe) kick(); else frame();
  });
  const io = new IntersectionObserver(es => { seen = es[es.length - 1].isIntersecting; wake(); });
  const tick = setInterval(() => { if (seen && !document.hidden) { light(); if (!raf) frame(); } }, 6e4);
  ro.observe(host); io.observe(host);
  document.addEventListener('visibilitychange', wake);
  if (globe) {
    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, rot, tilt }; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; kick(); });
    cv.addEventListener('pointermove', e => {
      if (!drag) return;
      const k = 57.3 / Math.max(40, Math.min(W, H) / 2 / dpr); // degrees per CSS pixel, so the surface follows the pointer
      rot = drag.rot - (e.clientX - drag.x) * k;
      tilt = Math.max(-75, Math.min(75, drag.tilt + (e.clientY - drag.y) * k));
      kick();
    });
    const up = () => { drag = null; cv.style.cursor = ''; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }
  return function stop() {
    alive = false; cancelAnimationFrame(raf); clearInterval(tick); ro.disconnect(); io.disconnect();
    document.removeEventListener('visibilitychange', wake); cv.remove();
  };
}
