// Shared UI: formatting, icons, layers (sheets with back-button support), toasts, tooltips, charts.
import { ymd, parseYmd, daysBetween } from './core.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '');
const ok = v => typeof v === 'number' && Number.isFinite(v);
export const fR = (r, d = 2) => (!ok(r) ? '—' : sgn(r) + Math.abs(r).toFixed(d) + 'R');
export const f$ = (v, signed = true) => (!ok(v) ? '—' : (signed ? sgn(v) : v < 0 ? '−' : '') + '$' +
  Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: Math.abs(v) < 10 ? 2 : 0 }));
export const fN = (v, d = 2) => (!ok(v) ? '—' : (+v.toFixed(d)).toLocaleString('en-US', { maximumFractionDigits: d }));
export const pct = (v, d = 0) => (!ok(v) ? '—' : (v * 100).toFixed(d) + '%');
export const tone = v => (!ok(v) || Math.abs(v) < 1e-9 ? '' : v > 0 ? 'up' : 'dn');
export const num = v => { v = String(v ?? '').trim().replace(/\s/g, '').replace(',', '.'); return v === '' || !Number.isFinite(+v) ? null : +v; };
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const today = () => ymd(new Date());
export const nowHM = () => new Date().toTimeString().slice(0, 5);
export const dateLabel = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => parseYmd(s).toLocaleDateString('en-GB', o);
export function relDay(s) {
  const n = daysBetween(s, today());
  if (n === 0) return 'Today';
  if (n === 1) return 'Yesterday';
  if (n > 1 && n < 7) return parseYmd(s).toLocaleDateString('en-GB', { weekday: 'long' });
  return dateLabel(s, { day: 'numeric', month: 'short', year: n > 300 ? 'numeric' : undefined });
}
export const initials = name => (name || '').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase() || '·';
export const MOODS = ['😣', '😕', '😐', '🙂', '😎'];

// ---------- icons (24px grid, stroke) ----------
const P = {
  home: '<path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1h-4.8v-6.2H9.3V21H4.5a1 1 0 0 1-1-1z"/>',
  journal: '<path d="M5 4.6A2.6 2.6 0 0 1 7.6 2H20v16.5H7.6A2.6 2.6 0 0 0 5 21.1z"/><path d="M5 21.1V4.6M9 7h7M9 10.5h5"/>',
  trades: '<path d="M7 2.5v4M7 17.5v4M17 3.5v5.5M17 15v5.5"/><rect x="4.8" y="6.5" width="4.4" height="11" rx="1.2"/><rect x="14.8" y="9" width="4.4" height="6" rx="1.2"/>',
  stats: '<path d="M3 21h18M6.5 17v-5M11 17V6M15.5 17v-8M20 17v-3"/>',
  map: '<circle cx="12" cy="12" r="2.6"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-22 12 12)"/><circle cx="19.6" cy="6.6" r="1.1" fill="currentColor"/><circle cx="5" cy="17.4" r=".8" fill="currentColor"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>', down: '<path d="m6 9 6 6 6-6"/>', up: '<path d="m6 15 6-6 6 6"/>',
  edit: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="m14.5 7.5 3 3"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  image: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.7"/><path d="m21 16-5-5-9 8.5"/>',
  note: '<path d="M6 3h9l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14.5 3v4.5H19M8.5 12h7M8.5 16h5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  alert: '<path d="M12 3.5 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8" fill="currentColor"/>',
  flame: '<path d="M12 21.5c4 0 7-2.6 7-6.6 0-4.3-3.6-6.5-4.2-10.4-2.3 1.6-3.4 3.6-3.4 5.8-1-.7-1.6-1.7-1.8-2.8C7.2 9.2 5 11.8 5 14.9c0 4 3 6.6 7 6.6z"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6z"/><path d="m8.8 12 2.2 2.2 4.3-4.4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  link: '<path d="M10 14a4.2 4.2 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1 1"/><path d="M14 10a4.2 4.2 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1-1"/>',
  download: '<path d="M12 3.5v12M7 11l5 5 5-5M4.5 20.5h15"/>', upload: '<path d="M12 16V4M7 8.5l5-5 5 5M4.5 20.5h15"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
  pen: '<path d="M3.5 20.5c3-1 5.5-3.5 7.5-6.5l6-9 2.5 1.7-6 9c-2 3-4.8 4.5-8 4.8z"/>',
  line: '<path d="M4 20 20 4"/><circle cx="4" cy="20" r="1.6" fill="currentColor"/><circle cx="20" cy="4" r="1.6" fill="currentColor"/>',
  level: '<path d="M2.5 12h19"/><path d="M2.5 7h4M2.5 17h4" opacity=".4"/>',
  box: '<rect x="4" y="7" width="16" height="10" rx="1.5"/>',
  arrow: '<path d="M4.5 19.5 19 5M19 5h-7.5M19 5v7.5"/>',
  text: '<path d="M5 6.5V4.5h14v2M12 4.5v15M9 19.5h6"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  zoomin: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2M8.5 11h5M11 8.5v5"/>',
  zoomout: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2M8.5 11h5"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  orbit: '<circle cx="12" cy="12" r="8.5" stroke-dasharray="2 3"/><circle cx="12" cy="12" r="2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  layers: '<path d="m12 3.5 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  sparkle: '<path d="M12 3.5c.6 4.2 2.3 5.9 6.5 6.5-4.2.6-5.9 2.3-6.5 6.5-.6-4.2-2.3-5.9-6.5-6.5 4.2-.6 5.9-2.3 6.5-6.5z"/>',
  book: '<path d="M4 5.5C6.5 4 9.5 4 12 5.5 14.5 4 17.5 4 20 5.5v13c-2.5-1.5-5.5-1.5-8 0-2.5-1.5-5.5-1.5-8 0z"/><path d="M12 5.5v13"/>',
};
export const icon = (n, s = 18, sw = 1.6) => `<svg class="i" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

// ---------- layers: every overlay is one history entry, so Android back closes the top one ----------
const stack = [];
export function pushLayer(html, { cls = '', guard, onClose } = {}) {
  const el = document.createElement('div');
  el.className = 'layer ' + cls;
  el.innerHTML = html;
  $('#layers').append(el);
  const L = { el, guard, onClose };
  stack.push(L);
  history.pushState({ layer: stack.length }, '');
  document.body.classList.add('lock');
  return L;
}
export const topLayer = () => stack[stack.length - 1];
export const layerCount = () => stack.length;
let waiters = [];
// Resolves once the top layer is really gone (history.back is async).
export const closeLayer = () => new Promise(r => { if (!stack.length) return r(); waiters.push(r); history.back(); });
export async function closeAll() { while (stack.length) { const n = stack.length; await closeLayer(); if (stack.length >= n) break; } }
// Called on popstate: closes layers above the depth the history now points at.
export function syncLayers() {
  const depth = history.state?.layer || 0;
  while (stack.length > depth) {
    const L = stack[stack.length - 1];
    if (L.guard && !L.guard()) { history.pushState({ layer: stack.length }, ''); break; }
    stack.pop();
    L.onClose?.();
    L.el.remove();
  }
  if (!stack.length) document.body.classList.remove('lock');
  waiters.splice(0).forEach(f => f());
}
export const go = path => { location.hash = '#/' + path; };
// Sheet: scrim + panel. Returns { L, body } where body is the scrollable panel.
export function sheet(inner, opts = {}) {
  const L = pushLayer(`<div class="scrim" data-close></div><section class="sheet" role="dialog" aria-modal="true">${inner}</section>`, opts);
  return { L, body: $('.sheet', L.el) };
}

// ---------- toast ----------
export function toast(msg, { action, onAction, err = false, ms = 3200 } = {}) {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : '');
  t.setAttribute('role', 'status');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  $('#toasts').append(t);
  const kill = () => { t.style.transition = 'opacity .25s, transform .25s'; t.style.opacity = 0; t.style.transform = 'translateY(6px)'; setTimeout(() => t.remove(), 260); };
  const timer = setTimeout(kill, action ? 6000 : ms);
  if (action) $('button', t).onclick = () => { clearTimeout(timer); kill(); onAction?.(); };
}

// ---------- tooltip: any element with data-tip ----------
export function initTips() {
  const tip = $('#tip');
  let cur = null;
  const show = el => {
    cur = el; tip.textContent = el.dataset.tip;
    const r = el.getBoundingClientRect(), half = tip.offsetWidth / 2 + 8; // keep the whole tip on screen
    tip.style.left = Math.min(innerWidth - half, Math.max(half, r.left + r.width / 2)) + 'px';
    tip.style.top = Math.max(40, r.top) + 'px';
    tip.classList.add('on');
  };
  document.addEventListener('pointerover', e => { const el = e.target.closest('[data-tip]'); if (el && el.dataset.tip) show(el); else if (cur) { tip.classList.remove('on'); cur = null; } });
  document.addEventListener('scroll', () => { tip.classList.remove('on'); cur = null; }, true);
}

// ---------- form controls ----------
export const seg = (name, opts, val, cls = '') => `<div class="seg ${cls}" data-seg="${name}" role="radiogroup">${opts.map(o => {
  const [v, l] = Array.isArray(o) ? o : [o, o];
  return `<button type="button" role="radio" aria-checked="${String(v) === String(val)}" class="${String(v) === String(val) ? 'on' : ''}" data-v="${esc(v)}">${l}</button>`;
}).join('')}</div>`;
export const segVal = (root, name) => $(`[data-seg="${name}"] .on`, root)?.dataset.v ?? '';
export const chips = (name, list, sel = [], c = '#fff', single = false) => `<div class="chips" data-chips="${name}" ${single ? 'data-single' : ''} style="--c:${c}">${list.map(x =>
  `<button type="button" class="chip ${sel.includes(x) ? 'on' : ''}" aria-pressed="${sel.includes(x)}" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>`;
export const chipVals = (root, name) => $$(`[data-chips="${name}"] .chip.on`, root).map(b => b.dataset.v);
export const tog = (name, on) => `<button type="button" class="tog ${on ? 'on' : ''}" data-tog="${name}" role="switch" aria-checked="${!!on}"></button>`;
// One delegated handler for seg / chips / toggles anywhere in the document.
export function initControls() {
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-seg] button, [data-chips] .chip, [data-tog]');
    if (!b) return;
    if (b.dataset.tog) { b.classList.toggle('on'); b.setAttribute('aria-checked', b.classList.contains('on')); }
    else if (b.closest('[data-seg]')) {
      const g = b.closest('[data-seg]'), wasOn = b.classList.contains('on');
      $$('button', g).forEach(x => { x.classList.remove('on'); x.setAttribute('aria-checked', 'false'); });
      if (!(wasOn && g.hasAttribute('data-toggle'))) { b.classList.add('on'); b.setAttribute('aria-checked', 'true'); }
    } else {
      const g = b.closest('[data-chips]');
      if (g.hasAttribute('data-single')) $$('.chip', g).forEach(x => x !== b && x.classList.remove('on'));
      b.classList.toggle('on'); b.setAttribute('aria-pressed', b.classList.contains('on'));
    }
    b.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

// ---------- charts ----------
export function kpi({ v, label, sub = '', badge = '', c, bars = [], tips = [] }) {
  const m = Math.max(...bars.map(b => Math.abs(b || 0)), 1e-9);
  return `<div class="kpi" style="--c:${c}">${badge ? `<span class="kpi-b">${badge}</span>` : ''}
    <div class="kpi-v">${v}</div><div class="kpi-l">${label}</div><div class="kpi-s">${sub}</div>
    <div class="kpi-bars">${bars.map((b, i) => `<i class="${b < 0 ? 'neg' : ''}" style="height:${Math.max(5, (Math.abs(b || 0) / m) * 100)}%;opacity:${(0.3 + (0.7 * (i + 1)) / bars.length).toFixed(2)}" ${tips[i] ? `data-tip="${esc(tips[i])}"` : ''}></i>`).join('')}</div></div>`;
}
// Vertical bars around a zero line (positive up, negative down).
export function barChart(items, { c = 'var(--violet)', fmt = v => fN(v, 1), xl = [] } = {}) {
  const max = Math.max(0, ...items.map(i => i.v)), min = Math.min(0, ...items.map(i => i.v)), span = max - min || 1;
  const z = (max / span) * 100;
  return `<div class="bc" style="--c:${c}"><div class="bc-y"><span style="top:0">${fmt(max)}</span>${min < 0 ? `<span style="top:${z}%">0</span><span style="top:100%">${fmt(min)}</span>` : `<span style="top:50%">${fmt(max / 2)}</span><span style="top:100%">0</span>`}</div>
    <div class="bc-plot"><div class="bc-grid" style="top:0"></div><div class="bc-grid" style="top:50%"></div><div class="bc-zero" style="top:${z}%"></div>
    ${items.map(i => { const h = (Math.abs(i.v) / span) * 100; return `<div class="bc-col" ${i.tip ? `data-tip="${esc(i.tip)}"` : ''}>${i.v ? `<i class="${i.v < 0 ? 'neg' : ''}" style="top:${i.v >= 0 ? z - h : z}%;height:${Math.max(0.6, h)}%"></i>` : ''}</div>`; }).join('')}</div>
    <div class="bc-x">${xl.map(l => `<span>${esc(l)}</span>`).join('')}</div></div>`;
}
// Horizontal bar rows: { k, val, right, tip, go }
export function hbars(rows, { c = 'var(--green)', empty = 'No data yet.' } = {}) {
  if (!rows.length) return `<p class="empty">${empty}</p>`;
  const m = Math.max(...rows.map(r => Math.abs(r.val)), 1e-9);
  return `<div class="hb">${rows.map(r => `<div class="hb-r" ${r.go ? `data-go="${esc(r.go)}"` : ''} ${r.tip ? `data-tip="${esc(r.tip)}"` : ''}>
    <div class="hb-t"><span>${esc(r.k)}</span><span class="hb-v">${r.right}</span></div>
    <div class="hb-track"><i class="${r.val < 0 ? 'neg' : ''}" style="width:${(Math.abs(r.val) / m) * 100}%;--c:${c}"></i></div></div>`).join('')}</div>`;
}
// Equity curve with hover crosshair. pts: [{cum, dd, label}]
export function mountCurve(el, pts, { c = '#22d3ee', fmt = v => fR(v) } = {}) {
  if (pts.length < 2) { el.innerHTML = '<p class="empty">Log at least 2 closed trades to see the curve.</p>'; return; }
  const W = 1000, H = 300, vals = pts.map(p => p.cum), lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), sp = hi - lo || 1;
  const X = i => (i / (pts.length - 1)) * W, Y = v => H - 10 - ((v - lo) / sp) * (H - 20);
  const line = pts.map((p, i) => `${X(i).toFixed(1)},${Y(p.cum).toFixed(1)}`).join(' ');
  const ddArea = pts.map((p, i) => `${X(i).toFixed(1)},${Y(p.cum - p.dd).toFixed(1)}`).join(' ') + ' ' + pts.map((p, i) => `${X(i).toFixed(1)},${Y(p.cum).toFixed(1)}`).reverse().join(' ');
  const gid = 'g' + Math.random().toString(36).slice(2, 7);
  el.innerHTML = `<div class="curve"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
    <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".32"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs>
    ${[0.25, 0.5, 0.75].map(f => `<line x1="0" x2="${W}" y1="${H * f}" y2="${H * f}" stroke="rgba(255,255,255,.05)" stroke-dasharray="3 5" vector-effect="non-scaling-stroke"/>`).join('')}
    <line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" stroke="rgba(255,255,255,.2)" vector-effect="non-scaling-stroke"/>
    <polygon points="${ddArea}" fill="rgba(255,84,104,.14)"/>
    <polygon points="0,${H} ${line} ${W},${H}" fill="url(#${gid})"/>
    <polyline points="${line}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" style="filter:drop-shadow(0 0 6px ${c})"/></svg>
    <div class="x"></div><div class="p"></div></div>
    <div class="curve-meta"><span class="cm-l">${pts.length} trades</span><span>peak ${fmt(Math.max(...vals))} · now <span class="${tone(vals.at(-1))}">${fmt(vals.at(-1))}</span></span></div>`;
  const box = $('.curve', el), x = $('.x', el), p = $('.p', el), meta = $('.cm-l', el);
  box.onpointermove = e => {
    const r = box.getBoundingClientRect(), i = Math.round(((e.clientX - r.left) / r.width) * (pts.length - 1));
    const q = pts[Math.max(0, Math.min(pts.length - 1, i))], px = (X(pts.indexOf(q)) / W) * r.width, py = (Y(q.cum) / H) * r.height;
    x.style.left = px + 'px'; p.style.left = px + 'px'; p.style.top = py + 'px';
    box.classList.add('hov');
    meta.innerHTML = `${esc(q.label || '')} · <span class="${tone(q.cum)}">${fmt(q.cum)}</span>${q.dd < -1e-9 ? ` · <span class="dn">DD ${fmt(q.dd)}</span>` : ''}`;
  };
  box.onpointerleave = () => { box.classList.remove('hov'); meta.textContent = `${pts.length} trades`; };
}

// ---------- images ----------
export const compress = (file, max = 1800) => new Promise((res, rej) => {
  const u = URL.createObjectURL(file), im = new Image();
  im.onload = () => {
    const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', 0.86));
  };
  im.onerror = () => { URL.revokeObjectURL(u); rej(new Error(`${file.name || 'File'} is not an image`)); };
  im.src = u;
});
