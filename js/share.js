// Share cards: a week or one trade drawn on a 1080×1350 canvas, then downloaded, copied or shared.
import { S, cfg, getImg, download } from './db.js';
import { stats, statsU, rOf, dirOf, addDays } from './core.js';
import { sheet, toast, icon, esc, fu, uv, fR, smooth, dateLabel } from './ui.js';

const CW = 1080, CH = 1350, TAU = 2 * Math.PI;
// Privacy mode never puts dollars on a card: $ falls back to R (% of account stays, it hides the account size).
const inR = () => cfg.unit === 'R' || (cfg.priv && cfg.unit === '$');
const val = t => (inR() ? rOf(t) : uv(t));
const fmt = v => (inR() ? fR(v) : fu(v));
const rgba = (c, a) => {
  const h = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(c)?.[1];
  if (!h) return c; // shortcut: only hex colours get transparency; the theme and Looks use hex
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
// Seeded random, so the same week or trade always gets the same starfield.
const rng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

function glow(x, cx, cy, r, c, a) {
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, rgba(c, a)); g.addColorStop(1, rgba(c, 0));
  x.fillStyle = g; x.fillRect(0, 0, CW, CH);
}
// The app mark (icon 'logo'): a dot, a tilted orbit and a small moon, in a 24-unit box.
function logo(x, ac) {
  x.save(); x.translate(70, 78); x.scale(2.4, 2.4);
  x.shadowColor = ac; x.shadowBlur = 22; x.fillStyle = x.strokeStyle = ac; x.lineWidth = 1.7;
  x.beginPath(); x.arc(12, 12, 3.2, 0, TAU); x.fill();
  x.beginPath(); x.ellipse(12, 12, 9.8, 4.3, (-28 * Math.PI) / 180, 0, TAU); x.stroke();
  x.beginPath(); x.arc(20.2, 7.6, 1.2, 0, TAU); x.fill();
  x.restore();
}
// Largest font from size down to min that fits max; past that the text is cut with an ellipsis. Leaves x.font set.
function fit(x, s, max, size, min, weight, fam) {
  s = String(s);
  do x.font = `${weight} ${size}px ${fam}`; while (x.measureText(s).width > max && (size -= 2) >= min);
  if (x.measureText(s).width <= max) return s;
  while (s.length > 1 && x.measureText(s + '…').width > max) s = s.slice(0, -1);
  return s + '…';
}
function label(x, C, s, X0, y) {
  x.font = `600 18px ${C.mono}`; x.letterSpacing = '3px'; x.fillStyle = C.t3;
  x.fillText(s.toUpperCase(), X0, y); x.letterSpacing = '0px';
}
function cell(x, C, X0, y, name, value, color = '#fff') {
  label(x, C, name, X0, y);
  x.fillStyle = color; x.fillText(fit(x, value, 215, 44, 26, 500, C.mono), X0, y + 54);
}

// Background, starfield, glow, mark and wordmark shared by every card.
async function card(kind, seed) {
  await document.fonts?.ready;
  const cv = Object.assign(document.createElement('canvas'), { width: CW, height: CH }), x = cv.getContext('2d');
  const st = getComputedStyle(document.body), v = (k, f) => st.getPropertyValue(k).trim() || f;
  const C = { bg: v('--bg', '#000'), ac: v('--ac', cfg.look?.accent || '#7c5cff'), win: v('--green', cfg.look?.win || '#2fe6a0'), loss: v('--red', cfg.look?.loss || '#ff5468'),
    t2: v('--t2', '#a2a2ac'), t3: v('--t3', '#6c6c76'), sans: v('--sans', 'system-ui,sans-serif'), mono: v('--mono', 'ui-monospace,monospace') };
  x.fillStyle = C.bg; x.fillRect(0, 0, CW, CH);
  glow(x, 900, 160, 780, C.ac, 0.36); glow(x, 90, 1260, 640, C.ac, 0.14);
  const r = rng([...String(seed)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7));
  for (let i = 0; i < 240; i++) {
    x.fillStyle = `rgba(255,255,255,${(0.12 + r() * 0.6).toFixed(2)})`;
    x.beginPath(); x.arc(r() * CW, r() * CH, 0.4 + r() ** 4 * 2.2, 0, TAU); x.fill();
  }
  logo(x, C.ac);
  x.textBaseline = 'middle'; x.font = `600 40px ${C.sans}`; x.fillStyle = '#fff'; x.fillText('Terminal', 156, 106);
  x.textAlign = 'right'; x.font = `600 20px ${C.mono}`; x.letterSpacing = '4px'; x.fillStyle = C.t3; x.fillText(kind, 1000, 106);
  x.textAlign = 'left'; x.letterSpacing = '0px'; x.textBaseline = 'alphabetic';
  return { cv, x, C, tone: v => (v == null || Math.abs(v) < 1e-9 ? '#fff' : v > 0 ? C.win : C.loss) };
}
function footer(x, C) {
  x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(80, 1262, 920, 2);
  if (cfg.name) { x.fillStyle = C.t2; x.fillText(fit(x, cfg.name, 520, 26, 18, 500, C.sans), 80, 1310); }
  x.textAlign = 'right'; x.font = `500 18px ${C.mono}`; x.fillStyle = C.t3;
  x.fillText(inR() ? 'Results in R multiples' : cfg.unit === '$' ? 'Results in dollars' : 'Results in % of account', 1000, 1310);
  x.textAlign = 'left';
}

function curve(x, C, vals, X0, Y0, w, h) {
  const v = [0, ...vals], lo = Math.min(...v), sp = Math.max(...v) - lo || 1;
  const P = v.map((y, i) => [X0 + (i / (v.length - 1)) * w, Y0 + h - ((y - lo) / sp) * h]), zy = Y0 + h + (lo / sp) * h, d = smooth(P);
  x.setLineDash([4, 10]); x.strokeStyle = 'rgba(255,255,255,.14)'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(X0, zy); x.lineTo(X0 + w, zy); x.stroke(); x.setLineDash([]);
  const g = x.createLinearGradient(0, Y0, 0, Y0 + h);
  g.addColorStop(0, rgba(C.ac, 0.34)); g.addColorStop(1, rgba(C.ac, 0));
  x.fillStyle = g; x.fill(new Path2D(`${d}L${X0 + w},${zy}L${X0},${zy}Z`));
  x.strokeStyle = C.ac; x.lineWidth = 5; x.lineCap = x.lineJoin = 'round'; x.shadowColor = C.ac; x.shadowBlur = 26;
  x.stroke(new Path2D(d)); x.shadowBlur = 0;
  const [ex, ey] = P[P.length - 1];
  x.fillStyle = '#fff'; x.beginPath(); x.arc(ex, ey, 8, 0, TAU); x.fill();
}
// One bar per day, up for green days, down for red ones. Monday to Friday, plus the weekend when it has trades
// (a late New York afternoon trade is already Saturday in Tbilisi), so the bars always add up to the headline.
const weekLen = (mon, pts) => (pts.some(q => q.t.date > addDays(mon, 4)) ? 7 : 5);
function days(x, C, tone, mon, pts) {
  const nd = weekLen(mon, pts), ds = [...Array(nd).keys()].map(i => { const d = addDays(mon, i), p = pts.filter(q => q.t.date === d); return { d, n: p.length, v: p.reduce((a, q) => a + q.v, 0) }; });
  const m = Math.max(...ds.map(d => Math.abs(d.v)), 1e-9), mid = 1080, half = 62, bw = nd === 7 ? 104 : 132, gap = (920 - nd * bw) / (nd - 1);
  x.fillStyle = 'rgba(255,255,255,.1)'; x.fillRect(80, mid - 1, 920, 2);
  x.textAlign = 'center';
  ds.forEach((d, i) => {
    const cx = 80 + i * (bw + gap) + bw / 2;
    x.font = `600 18px ${C.mono}`; x.letterSpacing = '3px'; x.fillStyle = C.t3;
    x.fillText(dateLabel(d.d, { weekday: 'short' }).toUpperCase(), cx, 1214); x.letterSpacing = '0px';
    if (!d.n) { x.fillStyle = 'rgba(255,255,255,.18)'; x.beginPath(); x.arc(cx, mid, 5, 0, TAU); x.fill(); return; }
    const h = Math.max(8, (Math.abs(d.v) / m) * half), c = tone(d.v), up = d.v >= 0;
    const g = x.createLinearGradient(0, up ? mid - h : mid + h, 0, mid);
    g.addColorStop(0, c); g.addColorStop(1, rgba(c, 0.25));
    x.fillStyle = g; x.beginPath(); x.roundRect(cx - bw / 2, up ? mid - h : mid, bw, h, up ? [12, 12, 2, 2] : [2, 2, 12, 12]); x.fill();
    x.font = `500 24px ${C.mono}`; x.fillStyle = c === '#fff' ? C.t2 : c;
    x.fillText(fmt(d.v), cx, up ? mid - h - 14 : mid + h + 30);
  });
  x.textAlign = 'left';
}
function pill(x, X0, y, s, c, mono) {
  x.font = `700 22px ${mono}`; x.letterSpacing = '3px';
  const w = x.measureText(s).width + 36;
  x.beginPath(); x.roundRect(X0, y - 23, w, 46, 23);
  x.fillStyle = rgba(c, 0.14); x.fill(); x.strokeStyle = rgba(c, 0.55); x.lineWidth = 2; x.stroke();
  x.fillStyle = c; x.textBaseline = 'middle'; x.fillText(s, X0 + 18, y + 1);
  x.textBaseline = 'alphabetic'; x.letterSpacing = '0px';
}
function frame(x, img, X0, Y0, w, h) {
  x.save(); x.beginPath(); x.roundRect(X0, Y0, w, h, 28); x.clip();
  const s = Math.max(w / img.width, h / img.height);
  x.drawImage(img, X0 + (w - img.width * s) / 2, Y0 + (h - img.height * s) / 2, img.width * s, img.height * s);
  x.restore();
  x.beginPath(); x.roundRect(X0 + 1, Y0 + 1, w - 2, h - 2, 27); x.strokeStyle = 'rgba(255,255,255,.14)'; x.lineWidth = 2; x.stroke();
}
// No chart attached: draw the trade's price levels instead.
function ladder(x, C, t, X0, Y0, w, h) {
  x.beginPath(); x.roundRect(X0, Y0, w, h, 28);
  x.fillStyle = 'rgba(255,255,255,.025)'; x.fill(); x.strokeStyle = 'rgba(255,255,255,.09)'; x.lineWidth = 2; x.stroke();
  const v = val(t), ok = Number.isFinite;
  const lv = [['Target', t.target, C.ac], ['Entry', t.entry, '#fff'], ['Stop', t.stop, C.loss], ['Exit', t.exit, v == null || v >= 0 ? C.win : C.loss]].filter(l => ok(l[1]));
  if (lv.length < 2) {
    x.textAlign = 'center'; x.font = `500 26px ${C.sans}`; x.fillStyle = C.t3; x.fillText('No chart attached', X0 + w / 2, Y0 + h / 2 + 9); x.textAlign = 'left';
    return;
  }
  const ps = lv.map(l => l[1]), lo = Math.min(...ps), sp = Math.max(...ps) - lo || 1, Y = p => Y0 + 70 + (1 - (p - lo) / sp) * (h - 140);
  if (ok(t.entry)) for (const [p, c, a] of [[t.target, C.ac, 0.1], [t.stop, C.loss, 0.09]]) {
    if (!ok(p)) continue;
    x.fillStyle = rgba(c, a); x.fillRect(X0 + 40, Math.min(Y(p), Y(t.entry)), w - 80, Math.abs(Y(p) - Y(t.entry)));
  }
  let prev = -1e9;
  lv.map(l => [...l, Y(l[1])]).sort((a, b) => a[3] - b[3]).forEach(([name, p, c, y]) => {
    x.setLineDash(name === 'Exit' ? [] : [10, 10]); x.lineWidth = name === 'Exit' ? 4 : 2; x.strokeStyle = c;
    x.beginPath(); x.moveTo(X0 + 40, y); x.lineTo(X0 + w - 40, y); x.stroke(); x.setLineDash([]);
    const ly = Math.max(y - 12, prev + 34); prev = ly; // keep labels apart when levels sit close together
    x.font = `600 18px ${C.mono}`; x.letterSpacing = '3px'; x.fillStyle = c; x.fillText(name.toUpperCase(), X0 + 48, ly); x.letterSpacing = '0px';
    x.textAlign = 'right'; x.font = `500 24px ${C.mono}`; x.fillText(p.toLocaleString('en-US', { maximumFractionDigits: 5 }), X0 + w - 48, ly); x.textAlign = 'left';
  });
}

// Preview sheet with download, copy and share (each only where the browser supports it).
async function present(cv, name, title) {
  const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
  if (!blob) return toast('Could not draw the card', { err: true });
  const url = URL.createObjectURL(blob), file = new File([blob], name, { type: 'image/png' });
  const canCopy = !!(navigator.clipboard?.write && window.ClipboardItem), canShare = !!navigator.canShare?.({ files: [file] });
  const { body } = sheet(`<div class="sheet-h"><b>Share card</b><button class="btn sm" data-close>Close</button></div><div class="sheet-b">
    <img src="${url}" alt="${esc(title)}" style="display:block;width:100%;border-radius:18px;border:1px solid var(--b2)">
    <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px">
      <button class="btn ac" data-k="dl">${icon('download', 15)} Download</button>
      ${canCopy ? `<button class="btn" data-k="copy">${icon('copy', 15)} Copy image</button>` : ''}
      ${canShare ? `<button class="btn" data-k="share">${icon('share', 15)} Share</button>` : ''}</div></div>`, { cls: 'narrow', onClose: () => URL.revokeObjectURL(url) });
  body.addEventListener('click', e => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (k === 'dl') download(name, blob);
    else if (k === 'copy') navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(() => toast('Card copied'), () => toast('Could not copy the card', { err: true }));
    else if (k === 'share') navigator.share({ files: [file], title }).catch(err => err.name === 'AbortError' || toast('Could not share the card', { err: true }));
  });
}

// mon: the week's Monday, 'YYYY-MM-DD'. Live trades only.
export async function shareWeek(mon) {
  const ts = S.trades.filter(t => t.date >= mon && t.date <= addDays(mon, 6) && t.test !== 'back'), u = statsU(ts, val);
  if (!u.pts.length) return toast('No closed live trades that week');
  const s = stats(ts), { cv, x, C, tone } = await card('WEEKLY RECAP', mon);
  const range = `${dateLabel(mon, { day: 'numeric', month: 'short' })} – ${dateLabel(addDays(mon, weekLen(mon, u.pts) - 1), { day: 'numeric', month: 'short', year: 'numeric' })}`, big = fmt(u.tot), col = tone(u.tot);
  x.font = `500 32px ${C.sans}`; x.fillStyle = C.t2; x.fillText(range, 80, 236);
  x.fillStyle = col; x.shadowColor = rgba(col, 0.45); x.shadowBlur = 48;
  x.fillText(fit(x, big, 920, 150, 60, 600, C.mono), 72, 392); x.shadowBlur = 0;
  x.font = `400 28px ${C.sans}`; x.fillStyle = C.t3; x.fillText(`Net result · ${u.pts.length} closed trade${u.pts.length === 1 ? '' : 's'}`, 80, 448);
  [['Win rate', s.win == null ? '—' : Math.round(s.win * 100) + '%'], ['Profit factor', s.pf == null ? '—' : s.pf === Infinity ? '∞' : s.pf.toFixed(2)],
    ['Best trade', fmt(u.best)], ['Trades', String(s.n)]].forEach(([l, v], i) => cell(x, C, 80 + i * 235, 540, l, v, i === 2 ? tone(u.best) : '#fff'));
  label(x, C, 'Equity', 80, 660);
  curve(x, C, u.pts.map(p => p.cum), 80, 690, 920, 210);
  label(x, C, 'By day', 80, 960);
  days(x, C, tone, mon, u.pts);
  footer(x, C);
  return present(cv, `terminal-week-${mon}.png`, `Week of ${range}: ${big}`);
}

export async function shareTrade(id) {
  const t = S.trades.find(q => q.id === id);
  if (!t) return toast('That trade no longer exists', { err: true });
  const im = t.imgIds?.length ? await getImg(t.imgIds[0]).catch(() => null) : null;
  const img = im?.data ? await loadImg(im.data).catch(() => null) : null;
  const { cv, x, C, tone } = await card(t.test === 'back' ? 'BACKTEST' : 'TRADE RECAP', id);
  const v = val(t), r = rOf(t), d = dirOf(t), col = tone(v), name = t.instrument || 'Trade', big = v == null ? 'Open' : fmt(v);
  x.fillStyle = '#fff';
  const nm = fit(x, name, 640, 96, 48, 700, C.sans);
  x.fillText(nm, 80, 262);
  if (d) pill(x, 80 + x.measureText(nm).width + 28, 228, d > 0 ? 'LONG' : 'SHORT', d > 0 ? C.win : C.loss, C.mono);
  x.font = `500 28px ${C.sans}`; x.fillStyle = C.t2;
  x.fillText(dateLabel(t.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + (t.time ? ` · ${t.time}${t.timeOut ? '–' + t.timeOut : ''}` : ''), 80, 318);
  x.fillStyle = col; x.shadowColor = rgba(col, 0.45); x.shadowBlur = 44;
  const bt = fit(x, big, 700, 130, 60, 600, C.mono), bw = x.measureText(bt).width;
  x.fillText(bt, 72, 446); x.shadowBlur = 0;
  if (v != null && r != null && !inR()) { x.font = `500 38px ${C.mono}`; x.fillStyle = C.t2; x.fillText(fR(r), 72 + bw + 28, 446); }
  const fh = img ? Math.round(Math.max(360, Math.min(560, (920 * img.height) / img.width))) : 520;
  if (img) frame(x, img, 80, 492, 920, fh); else ladder(x, C, t, 80, 492, 920, fh);
  [['Setup', t.setup || '—'], ['Session', t.session || '—'], ['Grade', t.grade || '—'], ['Rules', t.rules === false ? 'Broken' : 'Kept']]
    .forEach(([l, s], i) => cell(x, C, 80 + i * 235, 492 + fh + 72, l, s, i === 3 ? (t.rules === false ? C.loss : C.win) : '#fff'));
  footer(x, C);
  return present(cv, `terminal-trade-${t.date}-${name.replace(/[^\w-]+/g, '') || 'trade'}.png`, `${name} ${big}`);
}
