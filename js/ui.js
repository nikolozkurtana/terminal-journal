// Shared UI: formatting (R / $ / %), icons, layers (sheets with back-button support), toasts, tooltips, charts.
import { ymd, parseYmd, daysBetween, rOf, usdOf, money } from './core.js';
import { cfg, sizeOf } from './db.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '');
const ok = v => typeof v === 'number' && Number.isFinite(v);
export const fR = (r, d = 2) => (!ok(r) ? '—' : sgn(r) + Math.abs(r).toFixed(d) + 'R');
export const f$ = (v, signed = true) => (!ok(v) ? '—' : cfg.priv ? '$•••' : (signed ? sgn(v) : v < 0 ? '−' : '') + '$' +
  Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: Math.abs(v) < 10 ? 2 : 0 }));
export const fN = (v, d = 2) => (!ok(v) ? '—' : (+v.toFixed(d)).toLocaleString('en-US', { maximumFractionDigits: d }));
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
export const pct = (v, d = 0) => (!ok(v) ? '—' : (v * 100).toFixed(d) + '%');
export const fP = (v, d = 2) => (!ok(v) ? '—' : sgn(v) + Math.abs(v).toFixed(d) + '%');
// A trade's result in the unit picked in the corner: R, $ or % of its account.
export const uv = t => { if (cfg.unit === 'R') return rOf(t); const u = usdOf(t), size = sizeOf(t); return cfg.unit === '$' ? u : u != null && size ? (u / size) * 100 : null; };
export const fu = (v, d) => (cfg.unit === '$' ? f$(v) : cfg.unit === '%' ? fP(v, d) : fR(v, d));
export const fuShort = v => (cfg.unit === '$' && !cfg.priv && Math.abs(v) >= 1000 ? `${v < 0 ? '−' : '+'}$${fN(Math.abs(v) / 1000, 1)}k` : fu(v, 1)); // for calendar cells
export const tone = v => (!ok(v) || Math.abs(v) < 1e-9 ? '' : v > 0 ? 'up' : 'dn');
export const num = money; // "25,310.25", "$50,000" and "12,5" all read right
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const today = () => ymd(new Date());
export const nowHM = () => new Date().toTimeString().slice(0, 5);
const DF = new Map(); // one formatter per style: building it is the slow part, and curves label thousands of days
export const dateLabel = (s, o = { weekday: 'short', day: 'numeric', month: 'short' }) => {
  const k = JSON.stringify(o), d = parseYmd(s);
  if (!DF.has(k)) DF.set(k, new Intl.DateTimeFormat('en-GB', o));
  return Number.isNaN(+d) ? '—' : DF.get(k).format(d); // format() throws on a broken date
};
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
  habits: '<path d="M20.6 9.6A9 9 0 1 1 14.4 3.3"/><path d="m8.2 11.8 3.3 3.3L20.5 6"/>',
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
  marker: '<path d="m9 15.5-3 3h-3l1.5-3L13.5 6.5l4 4z"/><path d="m15.5 4.5 2-2 4 4-2 2M3 21.5h18" opacity=".55"/>',
  eraser: '<path d="M8.5 20.5h12M4.2 13.8 13.8 4.2a1.8 1.8 0 0 1 2.5 0l3.5 3.5a1.8 1.8 0 0 1 0 2.5L10.5 20.5h-3l-3.3-3.3a1.8 1.8 0 0 1 0-2.5zM9 9l6 6"/>',
  smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.2c.9 1.2 2.1 1.8 3.5 1.8s2.6-.6 3.5-1.8M9 9.6v.4M15 9.6v.4"/>',
  sidebar: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 6.8-1.2"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  print: '<path d="M7 9V3.5h10V9M7 17.5H5a1.5 1.5 0 0 1-1.5-1.5v-5A2 2 0 0 1 5.5 9h13a2 2 0 0 1 2 2v5a1.5 1.5 0 0 1-1.5 1.5h-2"/><rect x="7" y="14" width="10" height="6.5" rx="1"/>',
  folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.2h7a2 2 0 0 1 2 2v7.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
  tag: '<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.4 1.4 0 0 1 0 2l-6.2 6.2a1.4 1.4 0 0 1-2 0z"/><circle cx="8" cy="8" r="1.4"/>',
  type: '<path d="M4 7V4.5h16V7M12 4.5v15M8.5 19.5h7"/>',
  line: '<path d="M4 20 20 4"/><circle cx="4" cy="20" r="1.6" fill="currentColor"/><circle cx="20" cy="4" r="1.6" fill="currentColor"/>',
  level: '<path d="M2.5 12h19"/><path d="M2.5 7h4M2.5 17h4" opacity=".4"/>',
  box: '<rect x="4" y="7" width="16" height="10" rx="1.5"/>',
  arrow: '<path d="M4.5 19.5 19 5M19 5h-7.5M19 5v7.5"/>',
  text: '<path d="M5 6.5V4.5h14v2M12 4.5v15M9 19.5h6"/>',
  flask: '<path d="M9.5 3h5M10.5 3v6L5 18.6A1.6 1.6 0 0 0 6.4 21h11.2a1.6 1.6 0 0 0 1.4-2.4L13.5 9V3M7.6 15h8.8"/>',
  mute: '<path d="M11 5 6.5 9H3.5v6h3l4.5 4z"/><path d="m16 9.5 5 5m0-5-5 5"/>',
  rain: '<path d="M7 15.5a4 4 0 1 1 .9-7.9 5.5 5.5 0 0 1 10.3 1.6 3.2 3.2 0 0 1-.7 6.3z"/><path d="m8.5 18.5-1 2.5m5-2.5-1 2.5m5-2.5-1 2.5"/>',
  wave: '<path d="M2.5 12c2.4-5 4.8-5 7.2 0s4.8 5 7.2 0c1.2-2.5 2.4-3.2 4.6-2.6"/>',
  noise: '<path d="M2.5 12h2l1.5-4.5 2 9 2-11 2 13 2-9.5 1.8 6.5 1.7-4.5 1.5 2.5h2"/>',
  select: '<path d="M5.5 3.5 18.5 11l-5.8 1.7-2.7 6.3z"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="8.5" ry="6.2"/>',
  fib: '<path d="M3.5 5h17M3.5 19h17M3.5 9.5h17M3.5 13.5h17" /><path d="M3.5 9.5h17v4h-17z" fill="currentColor" fill-opacity=".25" stroke="none"/>',
  pos: '<rect x="4.5" y="4" width="15" height="9" rx="1.2"/><rect x="4.5" y="13" width="15" height="7" rx="1.2" fill="currentColor" fill-opacity=".3"/>',
  num: '<circle cx="12" cy="12" r="8.5"/><path d="M10.3 9.2 12.6 7.6v8.8"/>',
  blur: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16" opacity=".55"/><path d="M4 4h5.3v5.3H4zM14.7 9.3H20v5.4h-5.3zM9.3 14.7h5.4V20H9.3z" fill="currentColor" fill-opacity=".45" stroke="none"/>',
  crop: '<path d="M6.5 2.5v15h15M2.5 6.5h15v15"/>',
  front: '<path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3"/><rect x="9" y="9" width="11" height="11" rx="2" fill="currentColor" fill-opacity=".3"/>',
  back: '<rect x="4" y="4" width="11" height="11" rx="2" fill="currentColor" fill-opacity=".3"/><path d="M15 9h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-7a2 2 0 0 1-2-2v-3"/>',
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
  play: '<path d="M8 5.5v13l10.5-6.5z"/>', pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>', stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.5 3.8 5.3 3.8 8.5s-1.2 6-3.8 8.5c-2.6-2.5-3.8-5.3-3.8-8.5S9.4 6 12 3.5z"/>',
  building: '<path d="M4.5 20.5V6.5l7-3v17M11.5 8.5h8v12M2.5 20.5h19M7.5 9v.5M7.5 12.5v.5M7.5 16v.5M15 12v.5M15 15.5v.5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M4 4l16 16M10.6 5.6c.5-.1.9-.1 1.4-.1 6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.6 3.4M6.5 7.3A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.4-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  palette: '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 1.8-.9 1.8-1.8 0-1.4-1.2-1.6-1.2-2.8 0-1 .8-1.6 1.8-1.6h2.3a3.8 3.8 0 0 0 3.8-3.8c0-3.9-3.8-7-8.5-7z"/><circle cx="7.8" cy="11" r="1" fill="currentColor"/><circle cx="10.5" cy="7.5" r="1" fill="currentColor"/><circle cx="14.8" cy="7.8" r="1" fill="currentColor"/>',
  bell: '<path d="M6 10a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 15 6 10zM10 19.5a2 2 0 0 0 4 0"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>',
  more: '<circle cx="5.5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8.5 7h7M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 15h.01M12 15h.01M15.5 15v2.5"/>',
  trophy: '<path d="M8 4.5h8v5a4 4 0 0 1-8 0zM8 6H4.5c0 3 1.5 4.5 3.7 4.8M16 6h3.5c0 3-1.5 4.5-3.7 4.8M12 13.5v3.5M8.5 20.5h7M9.5 20.5c0-2 1-3.5 2.5-3.5s2.5 1.5 2.5 3.5"/>',
  music: '<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  pin: '<path d="M9 3.5h6l-1 5 3.5 3.5h-11L10 8.5zM12 12v8.5"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  list: '<path d="M8.5 6h12M8.5 12h12M8.5 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  columns: '<rect x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M9.2 4v16M14.8 4v16"/>',
  share: '<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12.5v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  bolt: '<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z"/>',
  brain: '<path d="M9 4.5a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 .5V6a2.5 2.5 0 0 0-3-1.5zM15 4.5a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 .5"/>',
  door: '<path d="M5 20.5h14M7 20.5V4.5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16M13.5 12.5h.01"/>',
  star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>',
  news: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M7.5 9h9M7.5 12.5h9M7.5 16h5"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4.5V11h-6.5"/>',
  logo: '<circle cx="12" cy="12" r="3.2" fill="currentColor"/><ellipse cx="12" cy="12" rx="9.8" ry="4.3" transform="rotate(-28 12 12)"/><circle cx="20.2" cy="7.6" r="1.2" fill="currentColor"/>',
};
export const icon = (n, s = 18, sw = 1.6) => `<svg class="i" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;

// ---------- layers: every overlay is one history entry, so Android back closes the top one ----------
const stack = [];
export function pushLayer(html, { cls = '', guard, onClose } = {}) {
  const el = document.createElement('div');
  el.className = 'layer ' + cls;
  el.innerHTML = html;
  $('#layers').append(el);
  const L = { el, guard, onClose, back: document.activeElement };
  stack.push(L);
  history.pushState({ layer: stack.length }, '');
  document.body.classList.add('lock');
  return L;
}
export const topLayer = () => stack[stack.length - 1];
export const layerCount = () => stack.length;
let waiters = [];
// Resolves once the top layer is really gone (history.back is async). A second call before that (a double click) must not step back again: that would leave the page.
export const closeLayer = () => new Promise(r => { if (!stack.length) return r(); if (waiters.push(r) === 1) history.back(); });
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
    if (document.activeElement === document.body && L.back?.isConnected) L.back.focus({ preventScroll: true });
  }
  if (!stack.length) document.body.classList.remove('lock');
  waiters.splice(0).forEach(f => f());
}
export const go = path => { location.hash = '#/' + path; };
// Sheet: scrim + panel. Returns { L, body } where body is the scrollable panel.
export function sheet(inner, opts = {}) {
  const L = pushLayer(`<div class="scrim" data-close></div><section class="sheet" role="dialog" aria-modal="true" tabindex="-1">${inner}</section>`, opts);
  $('.sheet', L.el).focus({ preventScroll: true }); // keys and screen readers start inside the sheet, and go back where they were after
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
  const timer = setTimeout(kill, action ? Math.max(6000, ms) : ms);
  if (action) $('button', t).onclick = () => { clearTimeout(timer); kill(); onAction?.(); };
}

// ---------- tooltip: any element with data-tip ----------
export function initTips() {
  const tip = $('#tip');
  let cur = null;
  const show = el => {
    cur = el; tip.textContent = el.dataset.tip;
    const r = el.getBoundingClientRect(), half = tip.offsetWidth / 2 + 8, below = r.top < 90; // keep the whole tip on screen
    tip.style.left = Math.min(innerWidth - half, Math.max(half, r.left + r.width / 2)) + 'px';
    tip.style.top = (below ? r.bottom : r.top) + 'px';
    tip.classList.toggle('below', below);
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
      if (g.classList.contains('rate')) { const v = b.classList.contains('on') ? +b.dataset.v : 0; $$('button', g).forEach(x => x.classList.toggle('fill', +x.dataset.v < v)); }
    } else {
      const g = b.closest('[data-chips]');
      if (g.hasAttribute('data-single')) $$('.chip', g).forEach(x => { if (x !== b) { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); } });
      b.classList.toggle('on'); b.setAttribute('aria-pressed', b.classList.contains('on'));
    }
    b.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

// ---------- charts ----------
export function kpi({ v, label, sub = '', badge = '', c, bars = [], tips = [], g = '' }) {
  const m = Math.max(...bars.map(b => Math.abs(b || 0)), 1e-9);
  return `<div class="kpi" style="--c:${c}">${g ? `<span class="kpi-g">${g}</span>` : badge ? `<span class="kpi-b">${badge}</span>` : ''}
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
// A 0-100% scale for a chart, with 0 always on it and round gridlines.
export function axis(vals) {
  const hi = Math.max(0, ...vals), lo = Math.min(0, ...vals), sp = hi - lo || 1, p = 10 ** Math.floor(Math.log10(sp / 5)), step = [1, 2, 5, 10].map(m => m * p).find(v => v >= sp / 5), ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks.push(v);
  return { ticks, y: v => ((hi - v) / sp) * 100, dec: step < 1 ? 1 : 0 };
}
// On a phone a row of tabs or tools is wider than the screen: bring the active one to the middle.
export const centerOn = row => { const on = $('.on', row); if (on) row.scrollLeft += on.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - on.offsetWidth) / 2; };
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
    <div class="curve-meta"><span class="cm-l">${plural(pts.length, 'trade')}</span><span>peak ${fmt(Math.max(...vals))} · now <span class="${tone(vals.at(-1))}">${fmt(vals.at(-1))}</span></span></div>`;
  const box = $('.curve', el), x = $('.x', el), p = $('.p', el), meta = $('.cm-l', el);
  box.onpointermove = e => {
    const r = box.getBoundingClientRect(), i = Math.round(((e.clientX - r.left) / r.width) * (pts.length - 1));
    const q = pts[Math.max(0, Math.min(pts.length - 1, i))], px = (X(pts.indexOf(q)) / W) * r.width, py = (Y(q.cum) / H) * r.height;
    x.style.left = px + 'px'; p.style.left = px + 'px'; p.style.top = py + 'px';
    box.classList.add('hov');
    meta.innerHTML = `${esc(q.label || '')} · <span class="${tone(q.cum)}">${fmt(q.cum)}</span>${q.dd < -1e-9 ? ` · <span class="dn">DD ${fmt(q.dd)}</span>` : ''}`;
  };
  box.onpointerleave = () => { box.classList.remove('hov'); meta.textContent = `${plural(pts.length, 'trade')}`; };
}

// ---------- images ----------
// A picture that already fits is kept byte for byte. A bigger one is scaled down once, smoothly: PNG stays PNG
// (screenshots and charts keep sharp text and lines), anything else becomes a high-quality JPEG.
export const compress = (file, max = 3840, q = 0.92) => new Promise((res, rej) => {
  const u = URL.createObjectURL(file), im = new Image();
  im.onload = () => {
    const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    if (s === 1 && /^image\/(png|jpeg|webp)$/.test(file.type)) {
      URL.revokeObjectURL(u);
      const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); return r.readAsDataURL(file);
    }
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
    g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
    URL.revokeObjectURL(u); res(file.type === 'image/png' ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', q));
  };
  im.onerror = () => { URL.revokeObjectURL(u); rej(new Error(`${file.name || 'File'} is not an image`)); };
  im.src = u;
});

// ---------- time ----------
const TF = new Map();
// HH:MM (or HH:MM:SS) in a time zone; null = this device's zone.
export const timeIn = (tz, d = new Date(), sec = false) => {
  const k = (tz || '') + sec;
  if (!TF.has(k)) TF.set(k, new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', ...(sec ? { second: '2-digit' } : {}), hourCycle: 'h23', ...(tz ? { timeZone: tz } : {}) }));
  return TF.get(k).format(d);
};
// "3d 4h", "2h 14m", "14m 05s"
export function countdown(ms) {
  if (ms <= 0) return 'now';
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(s % 60).padStart(2, '0')}s`;
}
// "1:02:33"
export const elapsed = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

// ---------- small charts ----------
// Smooth path through [[x, y], …] (Catmull-Rom as cubic Béziers).
export function smooth(p) {
  if (p.length < 2) return '';
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
    d += `C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)},${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)},${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)},${c[1].toFixed(1)}`;
  }
  return d;
}
// Half-circle gauge for v in 0..1.
export function gauge(v, { c = 'var(--ac)', w = 64, sw = 8 } = {}) {
  const len = Math.PI * 40, f = Math.max(0, Math.min(1, ok(v) ? v : 0));
  return `<svg width="${w}" height="${Math.round(w * 0.58)}" viewBox="0 0 100 58" aria-hidden="true"><path d="M10 50a40 40 0 0 1 80 0" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="${sw}" stroke-linecap="round"/>
    <path d="M10 50a40 40 0 0 1 80 0" fill="none" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${(f * len).toFixed(1)} 999" style="stroke:${c};filter:drop-shadow(0 0 5px ${c})"/></svg>`;
}
export function radar(vals, labels, { max = 10, c = 'var(--ac)' } = {}) {
  const n = vals.length, pt = (i, f) => { const a = -Math.PI / 2 + (i / n) * 2 * Math.PI; return `${(150 + Math.cos(a) * 96 * f).toFixed(1)},${(128 + Math.sin(a) * 96 * f).toFixed(1)}`; };
  return `<svg class="radar" viewBox="0 0 300 256" aria-hidden="true">${[0.25, 0.5, 0.75, 1].map(f => `<polygon points="${vals.map((_, i) => pt(i, f)).join(' ')}" fill="none" stroke="rgba(255,255,255,.07)"/>`).join('')}
    ${vals.map((_, i) => `<line x1="150" y1="128" x2="${pt(i, 1).split(',')[0]}" y2="${pt(i, 1).split(',')[1]}" stroke="rgba(255,255,255,.06)"/>`).join('')}
    <polygon points="${vals.map((v, i) => pt(i, Math.max(0.05, (v || 0) / max))).join(' ')}" stroke-width="2" stroke-linejoin="round" style="fill:color-mix(in srgb,${c} 22%,transparent);stroke:${c};filter:drop-shadow(0 0 10px ${c});transition:all .4s"/>
    ${labels.map((l, i) => { const [x, y] = pt(i, 1.2).split(','); return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" style="fill:var(--t3);font:500 11px var(--sans)">${esc(l)}</text>`; }).join('')}</svg>`;
}
export function spark(vals, c = 'var(--ac)') {
  if (vals.length < 2) return '<svg viewBox="0 0 64 20"></svg>';
  const lo = Math.min(...vals), sp = Math.max(...vals) - lo || 1;
  return `<svg viewBox="0 0 64 20" preserveAspectRatio="none" aria-hidden="true"><path d="${smooth(vals.map((v, i) => [(i / (vals.length - 1)) * 64, 18 - ((v - lo) / sp) * 16]))}" fill="none" stroke-width="1.5" vector-effect="non-scaling-stroke" style="stroke:${c}"/></svg>`;
}
// segs: [{ v, c }]
export function donut(segs, { label = '', sub = '' } = {}) {
  const tot = segs.reduce((s, x) => s + x.v, 0) || 1, C = 2 * Math.PI * 42;
  let off = 0;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,.06)" stroke-width="9"/>
    ${segs.map(x => { const len = (x.v / tot) * C, s = `<circle cx="50" cy="50" r="42" fill="none" stroke-width="9" stroke-dasharray="${Math.max(0.01, len - 1.2).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 50 50)" style="stroke:${x.c}"/>`; off += len; return s; }).join('')}
    <text x="50" y="50" text-anchor="middle" style="fill:#fff;font:600 ${label.length > 7 ? 11 : 14}px var(--mono)">${esc(label)}</text><text x="50" y="63" text-anchor="middle" style="fill:var(--t3);font:7.5px var(--sans)">${esc(sub)}</text></svg>`;
}
// 1–10 rating; click the lit number again to clear it.
export const rate = (name, v) => `<div class="rate" data-seg="${name}" data-toggle role="radiogroup">${[...Array(10)].map((_, i) => `<button type="button" role="radio" aria-checked="${i + 1 === v}" class="${i + 1 === v ? 'on' : i + 1 < (v || 0) ? 'fill' : ''}" data-v="${i + 1}">${i + 1}</button>`).join('')}</div>`;
