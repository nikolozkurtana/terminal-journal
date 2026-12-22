// Looks: theme, accent, card style, background, motion and result colours. Applied at start and live from the Looks sheet.
import { cfg, saveCfg, getImg, putImg, delImg } from './db.js';
import { $, $$, esc, icon, sheet, toast, compress, tog, seg } from './ui.js';
import { cosmos, HOLES, TUNES, holeId, holeTheme, portraits } from './cosmos.js';

const BASE = { theme: 'void', accent: '#7c5cff', cards: 'glass', bg: 'stars', parallax: true, glide: true, trail: false, win: '#2fe6a0', loss: '#ff5468', hole: 'gold', tune: {}, flow: 'alive', dim: 0.5 };
const ACCENTS = ['#7c5cff', '#a45cff', '#3d86ff', '#22d3ee', '#2fe6a0', '#fbbf24', '#ff7a1a', '#ff5468', '#f472b6', '#e8e8ec'];
const THEMES = [['void', 'Void', '#000', 'Pure black'], ['midnight', 'Midnight', '#03060f', 'Blue-black'], ['graphite', 'Graphite', '#0b0b0d', 'Soft charcoal'], ['nebula', 'Nebula', '#030208', 'Coloured haze']];
const CARDS = [['glass', 'Glass', 'Soft gradient'], ['solid', 'Solid', 'Opaque panels'], ['outline', 'Outline', 'Borders only'], ['frost', 'Frost', 'Blurred glass']];
const BGS = [['hole', 'Black hole', 'Alive, on every page'], ['galaxy', 'Galaxy', 'Nebulae and a milky way'], ['stars', 'Stars', 'Seeded starfield'], ['grid', 'Grid', 'Dotted grid'], ['none', 'Plain', 'Nothing at all'], ['image', 'Image', 'Your own picture']];
const PAIRS = [['#2fe6a0', '#ff5468', 'Classic'], ['#3d86ff', '#ff7a1a', 'Colour-blind safe'], ['#22d3ee', '#f472b6', 'Neon'], ['#e8e8ec', '#6c6c76', 'Mono']];
const PRESETS = [
  ['Galaxy', { theme: 'nebula', accent: '#a45cff', cards: 'frost', bg: 'galaxy' }],
  ['Deep space', { theme: 'void', accent: '#7c5cff', cards: 'glass', bg: 'stars' }],
  ['Midnight desk', { theme: 'midnight', accent: '#3d86ff', cards: 'frost', bg: 'stars' }],
  ['Green screen', { theme: 'graphite', accent: '#2fe6a0', cards: 'outline', bg: 'grid' }],
  ['Ember', { theme: 'nebula', accent: '#ff7a1a', cards: 'glass', bg: 'stars' }],
  ['Paper black', { theme: 'graphite', accent: '#e8e8ec', cards: 'solid', bg: 'none' }],
];
const KEYS = Object.keys(BASE);
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rgba = (hex, a) => { const n = parseInt(String(hex).slice(1, 7), 16) || 0; return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

export function applyLooks() {
  const L = cfg.look, h = document.documentElement, hole = L.bg === 'hole', th = holeTheme();
  h.dataset.theme = L.theme;
  h.classList.toggle('cosmos', hole);
  for (const [k, v] of [['--bg', th.bg], ['--sun', th.sun], ['--dim', L.dim]]) { if (hole) h.style.setProperty(k, v); else h.style.removeProperty(k); } // the hole's theme decides the page colour and the light on the cards
  h.style.setProperty('--ac', L.accent);
  h.style.setProperty('--on', [1, 3, 5].reduce((s, i, n) => s + (parseInt(L.accent.slice(i, i + 2), 16) / 255) ** 2.2 * [0.21, 0.72, 0.07][n], 0) > 0.26 ? '#08080b' : '#fff'); // text on the accent: dark on a light one
  h.style.setProperty('--green', L.win);
  h.style.setProperty('--red', L.loss);
  for (const c of ['solid', 'outline', 'frost']) h.classList.toggle('cards-' + c, L.cards === c);
  document.body.classList.toggle('glide', !!L.glide);
  $('meta[name=theme-color]')?.setAttribute('content', hole ? th.bg : THEMES.find(t => t[0] === L.theme)?.[2] || '#000');
  if (!L.parallax) ['#sky', '#bgimg'].forEach(s => $(s) && ($(s).style.transform = ''));
  sky = cosmos() ? L.bg : 'galaxy'; // no WebGL2: the painted galaxy instead
  drawSky(); bgImage(); trail(L.trail);
}
let sky = '';
addEventListener('nohole', () => { sky = 'galaxy'; drawSky(); });

// ---------- background ----------
function drawSky() {
  const c = $('#sky'), L = cfg.look;
  if (!c) return;
  c.style.display = ['stars', 'grid', 'galaxy'].includes(sky) ? '' : 'none';
  if (c.style.display) return;
  const d = Math.min(devicePixelRatio || 1, 2), w = innerWidth + 48, h = innerHeight + 48;
  c.width = Math.round(w * d); c.height = Math.round(h * d);
  const g = c.getContext('2d');
  g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
  const glow = (x, y, r, col, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgba(col, a)); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.fillRect(0, 0, w, h); };
  glow(w * 0.5, -h * 0.15, Math.max(w, h) * 0.65, L.accent, L.theme === 'nebula' ? 0.16 : 0.07);
  if (L.theme === 'nebula') { glow(w * 0.08, h * 0.85, w * 0.5, '#f472b6', 0.06); glow(w * 0.95, h * 0.45, w * 0.45, '#22d3ee', 0.05); }
  if (L.bg === 'grid') {
    g.fillStyle = 'rgba(255,255,255,.075)';
    for (let x = 14; x < w; x += 28) for (let y = 14; y < h; y += 28) g.fillRect(x, y, 1.3, 1.3);
    return;
  }
  let s = 7; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); // seeded: the same sky every visit
  const gx = sky === 'galaxy', band = (x) => h * 0.75 - x * (h * 0.5 / w); // galaxy: a diagonal milky way through nebula clouds
  if (gx) {
    for (const [x, y, rr, col, a] of [[0.15, 0.25, 0.45, '#7c3aed', 0.16], [0.85, 0.7, 0.5, '#db2777', 0.11], [0.6, 0.15, 0.35, '#22d3ee', 0.08], [0.3, 0.85, 0.4, '#3d86ff', 0.1], [0.5, 0.5, 0.3, L.accent, 0.08]]) glow(w * x, h * y, Math.max(w, h) * rr, col, a);
    for (let i = 0; i < 70; i++) { const x = r() * w; glow(x, band(x) + (r() - 0.5) * h * 0.18, 60 + r() * 140, r() < 0.5 ? '#c4b5fd' : '#f9a8d4', 0.035); }
  }
  const n = Math.round((w * h) / (gx ? 900 : 2400));
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = gx && i % 2 ? band(x) + (r() + r() + r() - 1.5) * h * 0.12 : r() * h, z = r() ** 3, rad = z * 1.4 + 0.25, side = Math.min(1, Math.max(0, (Math.abs(x - w / 2) - 570) / 90)), a = (0.12 + r() * 0.55) * (0.35 + 0.65 * side), t = r(); // dimmer behind the text column, so no star reads as a dot or an accent
    g.fillStyle = t < 0.07 ? L.accent : t < 0.14 ? '#9ec5ff' : '#fff';
    g.globalAlpha = a; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
    if (z > 0.72 && side > 0.5) { const q = rad * 6, h = g.createRadialGradient(x, y, 0, x, y, q); h.addColorStop(0, rgba(g.fillStyle, a * 0.5)); h.addColorStop(0.3, rgba(g.fillStyle, a * 0.12)); h.addColorStop(1, rgba(g.fillStyle, 0)); g.globalAlpha = 1; g.fillStyle = h; g.fillRect(x - q, y - q, q * 2, q * 2); }
  }
  g.globalAlpha = 1;
}
async function bgImage() {
  const el = $('#bgimg');
  if (!el) return;
  const im = cfg.look.bg === 'image' ? await getImg('bg').catch(() => null) : null;
  el.style.backgroundImage = im ? `url("${im.data}")` : '';
  el.style.display = im ? '' : 'none';
}
let rt = 0;
addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { drawSky(); sizeTrail(); }, 200); });

// ---------- parallax + cursor trail (mouse only) ----------
let pf = 0;
addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  if (trc) { pts.push({ x: e.clientX, y: e.clientY, a: 1 }); if (pts.length > 36) pts.shift(); traf ||= requestAnimationFrame(drawTrail); }
  if (cfg.look.bg === 'hole') { const c = e.target.closest?.('.card,.kpi'); if (c) { const r = c.getBoundingClientRect(); c.style.setProperty('--mx', e.clientX - r.left + 'px'); c.style.setProperty('--my', e.clientY - r.top + 'px'); } } // the card's edge lights up near the mouse
  if (!cfg.look.parallax || reduced() || pf) return;
  pf = requestAnimationFrame(() => {
    pf = 0;
    const dx = (e.clientX / innerWidth - 0.5) * -18, dy = (e.clientY / innerHeight - 0.5) * -18;
    const sky = $('#sky'), img = $('#bgimg');
    if (sky) sky.style.transform = `translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0)`;
    if (img) img.style.transform = `translate3d(${(dx * 0.5).toFixed(1)}px,${(dy * 0.5).toFixed(1)}px,0)`;
  });
}, { passive: true });
let trc = null, pts = [], traf = 0;
function trail(on) {
  if (!on || reduced() || !matchMedia('(pointer: fine)').matches) { trc?.remove(); trc = null; pts = []; return; }
  if (trc) return;
  trc = document.createElement('canvas'); trc.id = 'trail'; trc.setAttribute('aria-hidden', 'true');
  document.body.append(trc); sizeTrail();
}
function sizeTrail() {
  if (!trc) return;
  const d = Math.min(devicePixelRatio || 1, 2);
  trc.width = innerWidth * d; trc.height = innerHeight * d;
  trc.getContext('2d').setTransform(d, 0, 0, d, 0, 0);
}
function drawTrail() {
  traf = 0;
  if (!trc) return;
  const g = trc.getContext('2d');
  g.clearRect(0, 0, innerWidth, innerHeight);
  g.lineCap = 'round'; g.strokeStyle = cfg.look.accent; g.shadowColor = cfg.look.accent; g.shadowBlur = 12;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    g.globalAlpha = Math.max(0, b.a) * 0.7; g.lineWidth = Math.max(0.5, b.a * 4);
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
  }
  pts.forEach(p => (p.a -= 0.06)); pts = pts.filter(p => p.a > 0);
  g.globalAlpha = 1; g.shadowBlur = 0;
  if (pts.length) traf = requestAnimationFrame(drawTrail);
}

// ---------- the Looks sheet ----------
const cur = () => structuredClone(Object.fromEntries(KEYS.map(k => [k, cfg.look[k]])));
function set(patch, quiet = false) {
  Object.assign(cfg.look, patch); saveCfg(); applyLooks();
  if (!quiet) dispatchEvent(new Event('cfg')); // pages redraw charts in the new colours
}
const optB = (key, [v, l, sub], pv = '') => `<button type="button" data-k="${key}" data-v="${v}" class="${cfg.look[key] === v ? 'on' : ''}">${pv}${l}<small>${sub}</small></button>`;
const swatch = (v, on) => `<button type="button" class="swc ${on ? 'on' : ''}" data-k="accent" data-v="${v}" style="background:${v}" aria-label="Accent ${v}"></button>`;
function body() {
  const L = cfg.look, same = p => Object.entries(p).every(([k, v]) => JSON.stringify(L[k]) === JSON.stringify(v));
  return `${holes()}<div class="lbl" style="margin:26px 0 8px">${L.bg === 'hole' ? 'Other looks' : 'Presets'}</div>
    <div class="opt">${PRESETS.map(([n, p]) => `<button type="button" data-preset="${esc(n)}" class="${same(p) ? 'on' : ''}"><div class="pv" style="background:radial-gradient(90% 120% at 50% 0,${rgba(p.accent, 0.45)},${THEMES.find(t => t[0] === p.theme)[2]} 70%)"></div>${esc(n)}<small>${p.cards} · ${p.bg}</small></button>`).join('')}
      ${L.saved.map((s, i) => `<button type="button" data-saved="${i}" class="${same(s.look) ? 'on' : ''}"><div class="pv" style="background:radial-gradient(90% 120% at 50% 0,${rgba(s.look.accent, 0.45)},#000 70%)"></div>${esc(s.name)}<small><span data-unsave="${i}" role="button" tabindex="0" style="text-decoration:underline">remove</span></small></button>`).join('')}</div>
    <button class="btn sm" id="lk-save" style="margin-top:10px">${icon('plus', 13, 2)} Save this look</button>
    <div class="lbl" style="margin:24px 0 10px">Accent</div>
    <div class="sws">${ACCENTS.map(a => swatch(a, L.accent === a)).join('')}
      <label class="swc ${ACCENTS.includes(L.accent) ? '' : 'on'}" style="background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red);cursor:pointer;position:relative" data-tip="Any colour"><input type="color" id="lk-c" value="${L.accent}" style="opacity:0;position:absolute;inset:0;width:100%;height:100%;cursor:pointer"></label></div>
    <div class="lbl" style="margin:24px 0 10px">Page colour${L.bg === 'hole' ? ' <span class="t3">· the black hole sets it</span>' : ''}</div>
    <div class="opt">${THEMES.map(t => optB('theme', [t[0], t[1], t[3]], `<div class="pv" style="background:${t[2]}"></div>`)).join('')}</div>
    <div class="lbl" style="margin:24px 0 10px">Cards</div>
    <div class="opt">${CARDS.map(c => optB('cards', c)).join('')}</div>
    <div class="lbl" style="margin:24px 0 10px">Background</div>
    <div class="opt">${BGS.map(b => optB('bg', b)).join('')}</div>
    ${L.bg === 'image' ? `<div style="display:flex;gap:8px;margin-top:10px"><label class="btn sm">${icon('image', 14)} Choose picture<input type="file" accept="image/*" id="lk-img" hidden></label><button class="btn sm ghost" id="lk-noimg">Remove picture</button></div>` : ''}
    <div class="lbl" style="margin:24px 0 10px">Win and loss colours</div>
    <div class="opt">${PAIRS.map(([w, l, n]) => `<button type="button" data-pair="${w},${l}" class="${L.win === w && L.loss === l ? 'on' : ''}"><div class="pv" style="background:linear-gradient(90deg,${w} 0 50%,${l} 50%)"></div>${n}<small>${n === 'Colour-blind safe' ? 'Blue and orange' : 'Up and down'}</small></button>`).join('')}</div>
    <div class="lbl" style="margin:24px 0 4px">Motion</div>
    <div class="tog-r"><span>Parallax background<small class="t3" style="display:block;font-size:11.5px">The sky drifts a little with your mouse</small></span>${tog('parallax', L.parallax)}</div>
    <div class="tog-r"><span>Glide in<small class="t3" style="display:block;font-size:11.5px">Cards float up when a page opens</small></span>${tog('glide', L.glide)}</div>
    <div class="tog-r"><span>Cursor trail<small class="t3" style="display:block;font-size:11.5px">A comet tail in your accent colour</small></span>${tog('trail', L.trail)}</div>
    <button class="btn ghost sm" id="lk-reset" style="margin-top:18px">${icon('undo', 14)} Back to default</button>`;
}
// The black hole: a portrait of every theme, then what you can change about the one that's on.
function holes() {
  const L = cfg.look, on = L.bg === 'hole', id = holeId(), t = L.tune?.[id] || {}, th = holeTheme(), base = holeTheme(id, null), hx = (v, k) => t[k] || '#' + v.map(x => Math.round(Math.min(1, x) ** 0.6 * 255).toString(16).padStart(2, '0')).join('');
  return `<div class="lk-h"><div><b>Black hole</b><small>${on ? 'Behind every page, and on the notes map' : 'Pick one and the whole app moves in'}</small></div>${tog('hole', on)}</div>
    <div class="holes">${HOLES.map(x => `<button type="button" class="hole ${id === x.id ? (on ? 'on' : 'was') : ''}" data-hole="${x.id}" style="--c:${x.sun}"><img alt="" data-shot="${x.id}"><b>${x.name}</b><small>${x.sub}</small></button>`).join('')}</div>
    ${on ? `<details class="lk-t" ${tuning ? 'open' : ''}><summary>${icon('sliders', 15)}<span>Tune ${esc(th.name)}</span><span class="btn sm ghost" id="lk-untune" ${Object.keys(t).length ? '' : 'hidden'} role="button" tabindex="0">${icon('undo', 13)} Original</span>${icon('down', 15)}</summary>
      <div class="lk-cs"><label><input type="color" data-tc="disk" value="${hx(base.heat[1], 'disk')}"><span>Disk colour</span></label><label><input type="color" data-tc="sky" value="${hx(base.sky[0].map(v => v * 3), 'sky')}"><span>Sky colour</span></label></div>
      ${TUNES.map(([k, l, lo, hi]) => `<label class="lk-r"><span>${l}</span><input type="range" class="rng" data-tr="${k}" min="${lo}" max="${hi}" step="${(hi - lo) / 100}" value="${th[k]}" style="--v:${(th[k] - lo) / (hi - lo) * 100}%"></label>`).join('')}</details>
    <label class="lk-r" style="margin-top:14px"><span>Darken behind text</span><input type="range" class="rng" id="lk-dim" min="0" max="1" step="0.05" value="${L.dim}" style="--v:${L.dim * 100}%"></label>
    <div class="lk-r"><span>Movement</span>${seg('flow', [['alive', 'Alive'], ['calm', 'Calm'], ['still', 'Still']], L.flow, 'sm')}</div>
    <p class="hint" style="margin:8px 0 0">${L.flow === 'still' ? 'It only moves when you change pages, so it costs almost no power.' : 'It rests while a panel is open or the app is out of sight. On battery, pick Still.'}</p>` : ''}`;
}
let tuning = false;
export function openLooks() {
  const { body: el } = sheet(`<div class="sheet-h"><b>Looks</b><button class="btn sm" data-close>Done</button></div><div class="sheet-b" id="lk"></div>`, { cls: 'narrow see' }); // see: the page stays in view behind it
  const box = $('#lk', el), scr = box.closest('.sheet'), draw = () => { const y = scr.scrollTop; box.innerHTML = body(); scr.scrollTop = y; paint(); };
  const paint = () => portraits(HOLES.map(h => [h.id, h]), (k, url) => { const im = $(`[data-shot="${k}"]`, box); if (im) { im.src = url; im.classList.add('on'); } });
  draw();
  box.addEventListener('toggle', e => { if (e.target.matches('.lk-t')) tuning = e.target.open; }, true);
  box.addEventListener('click', async e => {
    const b = e.target.closest('button, [data-unsave], #lk-untune');
    if (!b) return;
    const d = b.dataset;
    if (d.unsave != null) { e.stopPropagation(); cfg.look.saved.splice(+d.unsave, 1); saveCfg(); return draw(); }
    if (b.id === 'lk-untune') { e.preventDefault(); const { [holeId()]: _, ...tune } = cfg.look.tune; set({ tune }); return draw(); }
    if (d.hole) set({ bg: 'hole', hole: d.hole, accent: holeTheme(d.hole).ac });
    else if (d.tog === 'hole') { set({ bg: b.classList.contains('on') ? 'stars' : 'hole', ...(!b.classList.contains('on') && { accent: holeTheme().ac }) }); return setTimeout(draw); }
    else if (b.closest('[data-seg="flow"]')) set({ flow: d.v }, true);
    else if (d.k) set({ [d.k]: d.v });
    else if (d.preset) set(PRESETS.find(p => p[0] === d.preset)[1]);
    else if (d.saved) set(cfg.look.saved[+d.saved].look);
    else if (d.pair) { const [w, l] = d.pair.split(','); set({ win: w, loss: l }); }
    else if (d.tog) return set({ [d.tog]: !b.classList.contains('on') }, d.tog !== 'glide'); // the shared handler flips .on after this runs
    else if (b.id === 'lk-save') {
      const name = prompt('Name this look', `Look ${cfg.look.saved.length + 1}`)?.trim();
      if (!name) return;
      cfg.look.saved = [...cfg.look.saved, { name: name.slice(0, 30), look: cur() }].slice(-8); saveCfg(); toast('Look saved');
    } else if (b.id === 'lk-noimg') { await delImg('bg'); set({ bg: 'stars' }); }
    else if (b.id === 'lk-reset') set({ ...BASE });
    else return;
    draw();
  });
  let wait = 0;
  box.addEventListener('input', e => { // live while dragging
    const x = e.target, k = x.dataset.tr || x.dataset.tc, id = holeId();
    if (x.type === 'range') x.style.setProperty('--v', (x.value - x.min) / (x.max - x.min) * 100 + '%');
    if (x.id === 'lk-c') set({ accent: x.value }, true);
    else if (x.id === 'lk-dim') set({ dim: +x.value }, true);
    else if (k) { $('#lk-untune', box).hidden = false; clearTimeout(wait); wait = setTimeout(() => set({ tune: { ...cfg.look.tune, [id]: { ...cfg.look.tune?.[id], [k]: x.dataset.tc ? x.value : +x.value } } }, true), 60); }
  });
  box.addEventListener('change', async e => {
    if (e.target.id === 'lk-c') { set({ accent: e.target.value }); return draw(); }
    if (e.target.id !== 'lk-img' || !e.target.files[0]) return;
    try { await putImg('bg', await compress(e.target.files[0], 3840, 0.95)); set({ bg: 'image' }); toast('Background set'); }
    catch (err) { toast(err.message, { err: true }); }
    draw();
  });
}
