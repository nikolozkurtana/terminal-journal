// Picture editor: mark up a chart or photo with shapes, text and trade tools, then select and change any of it later.
// The untouched picture and the shapes are kept apart (orig + strokes + crop on the image record), so nothing is ever baked in for good.
import { $, $$, icon, pushLayer, topLayer, closeLayer, centerOn } from './ui.js';

// =================== pan / zoom stage ===================
// Pans and zooms `el` (natural size w×h) inside `stage`. onDraw(phase, x, y, e) takes single-pointer input when it returns true;
// onView(scale) hears every pan and zoom.
export function panzoom(stage, el, w, h, onDraw, onView) {
  let s = 1, x = 0, y = 0, fitS = 1;
  const pts = new Map();
  let last = null, mode = '';
  el.style.width = w + 'px'; el.style.height = h + 'px';
  const apply = () => { el.style.transform = `translate(${x}px,${y}px) scale(${s})`; onView?.(s); };
  const fit = () => { const r = stage.getBoundingClientRect(); fitS = s = Math.min(r.width / w, r.height / h) * 0.96; x = (r.width - w * s) / 2; y = (r.height - h * s) / 2; apply(); };
  const zoomAt = (f, cx, cy) => { const ns = Math.min(fitS * 12, Math.max(fitS * 0.6, s * f)); x = cx - ((cx - x) * ns) / s; y = cy - ((cy - y) * ns) / s; s = ns; apply(); };
  const local = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const toImg = ([cx, cy]) => [(cx - x) / s, (cy - y) / s];
  stage.onpointerdown = e => {
    if (e.button === 2) return;
    stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, local(e));
    if (pts.size === 1) { mode = e.button !== 1 && onDraw?.('down', ...toImg(local(e)), e) ? 'draw' : 'pan'; last = local(e); } // middle button always pans
    else { if (mode === 'draw') onDraw('cancel'); mode = 'pinch'; }
  };
  stage.onpointermove = e => {
    if (!pts.has(e.pointerId)) return;
    const p = local(e), prev = pts.get(e.pointerId); pts.set(e.pointerId, p);
    if (mode === 'draw') onDraw('move', ...toImg(p), e);
    else if (mode === 'pan' && pts.size === 1) { x += p[0] - last[0]; y += p[1] - last[1]; last = p; apply(); }
    else if (pts.size === 2) {
      const [a, b] = [...pts.values()], other = a === p ? b : a;
      const d1 = Math.hypot(prev[0] - other[0], prev[1] - other[1]), d2 = Math.hypot(p[0] - other[0], p[1] - other[1]);
      x += (p[0] - prev[0]) / 2; y += (p[1] - prev[1]) / 2;
      if (d1 > 0) zoomAt(d2 / d1, (p[0] + other[0]) / 2, (p[1] + other[1]) / 2); else apply();
    }
  };
  stage.onpointerup = stage.onpointercancel = e => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (mode === 'draw' && !pts.size) onDraw(e.type === 'pointercancel' ? 'cancel' : 'up', ...toImg(local(e)), e);
    if (!pts.size) mode = ''; else if (pts.size === 1) { mode = 'pan'; last = [...pts.values()][0]; }
  };
  stage.onwheel = e => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0015), ...local(e)); };
  stage.ondblclick = e => { if (onDraw) return; s > fitS * 1.5 ? fit() : zoomAt(2.5, ...local(e)); };
  const ro = new ResizeObserver(fit); ro.observe(stage);
  return { fit, zoom: f => { const r = stage.getBoundingClientRect(); zoomAt(f, r.width / 2, r.height / 2); }, stop: () => ro.disconnect(), scale: () => s, toImg: e => toImg(local(e)) };
}

// =================== picture editor ===================
const FONT = 'Inter, "Segoe UI", system-ui, sans-serif', LH = 1.25, AC = '#8b7bff';
const PALETTE = [['#000000', 'Black'], ['#ffffff', 'White'], ['#9aa1ad', 'Grey'], ['#ff5468', 'Red'], ['#ff9f43', 'Orange'], ['#fbbf24', 'Yellow'],
  ['#2fe6a0', 'Green'], ['#22d3ee', 'Cyan'], ['#4f8dff', 'Blue'], ['#a45cff', 'Purple'], ['#ff6bcb', 'Pink']];
const TOOLS = [['select', 'Select', 'V'], ['hand', 'Pan', 'Space'], 0, ['pen', 'Pen', 'P'], ['marker', 'Highlighter', 'M'], ['eraser', 'Eraser', 'E'], 0,
  ['line', 'Line', 'L'], ['arrow', 'Arrow', 'A'], ['level', 'Level', 'H'], ['box', 'Zone', 'R'], ['ellipse', 'Circle', 'O'], 0,
  ['fib', 'Fib levels', 'F'], ['pos', 'Long / short', 'B'], ['num', 'Step number', 'N'], ['text', 'Text', 'T'], 0, ['blur', 'Hide (pixelate)', 'X'], ['crop', 'Crop', 'C']];
const KEYS = { ...Object.fromEntries(TOOLS.filter(t => t && t[2].length === 1).map(([k, , s]) => [s.toLowerCase(), k])), z: 'box' };
const HINT = {
  select: 'Click to select · Shift adds · drag empty space to box-select · Alt+drag copies · double-click text to edit',
  hand: 'Drag to move around · scroll to zoom', pen: 'Draw freely', marker: 'Highlight freely', eraser: 'Drag across shapes to remove them',
  line: 'Shift snaps to 45°', arrow: 'Shift snaps to 45°', level: 'Click to place a level', box: 'Shift makes a square', ellipse: 'Shift makes a circle',
  fib: 'Drag from the swing start to its end', pos: 'Drag from entry to stop · then drag the edges to adjust', num: 'Click to place 1, 2, 3…',
  text: 'Click to type · Enter adds a line · Esc finishes', blur: 'Drag over anything you want to hide', crop: 'Drag the edges · Enter applies · Esc cancels',
};
const SHAPES = new Set(['pen', 'marker', 'line', 'arrow', 'level', 'box', 'ellipse', 'fib', 'pos', 'num', 'text', 'blur']);
const WIDTHS = [[0.6, 1.5], [1, 2.5], [1.8, 4], [3, 6]], TSIZES = [[0.7, 'S'], [1, 'M'], [1.5, 'L'], [2.2, 'XL']], FIB = [1, 0.79, 0.705, 0.62, 0.5, 0];
const TAKES = { // which shapes each setting applies to
  c: t => t !== 'blur' && t !== 'pos', w: t => t !== 'text' && t !== 'pos', d: t => ['line', 'arrow', 'level', 'box', 'ellipse'].includes(t),
  f: t => t === 'box' || t === 'ellipse', h: t => t === 'arrow', ts: t => t === 'text', b: t => t === 'text', bg: t => t === 'text', al: t => t === 'text',
};
const CUR = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', w: 'ew-resize', e: 'ew-resize',
  p0: 'crosshair', p1: 'crosshair', pe: 'move', pr: 'ew-resize', ps: 'ns-resize', pt: 'ns-resize', move: 'move' };
let CLIP = []; // copied shapes, kept while the app is open so they paste onto another picture too

const okC = c => (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c) ? c : '#ff5468');
const hex6 = c => (c.length === 4 ? '#' + c.slice(1).replace(/./g, '$&$&') : c);
const lum = c => { const n = parseInt(hex6(c).slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const ink = c => (lum(c) > 0.6 ? '#000' : '#fff'); // text on a solid label of colour c
const num = v => (Number.isFinite(+v) ? +v : 0);
const clone = v => structuredClone(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const near = (opts, v) => opts.reduce((a, o) => (Math.abs(o[0] - v) < Math.abs(a[0] - v) ? o : a))[0];
const fillOf = s => s.f || (s.t === 'box' ? 'soft' : 'none');
const dashOf = s => s.d || (s.t === 'level' ? 'dash' : 'solid');
function loadPrefs() { try { return JSON.parse(localStorage.getItem('draw-prefs')) || {}; } catch { return {}; } }

// Opens the editor. Resolves with a JPEG data URL, or null when cancelled or there was never anything on the picture.
// onSave({ strokes, crop }) gets the shapes and crop so the picture can be reopened and changed later.
export function draw(src, { strokes: init = [], crop: crop0 = null, onSave } = {}) {
  return new Promise(resolve => {
    const P = { tool: 'pen', c: '#ff5468', w: 1, d: 'solid', dl: 'dash', f: 'soft', h: 'end', ts: 1, b: true, bg: 'outline', al: 'left', ...loadPrefs() };
    P.c = okC(P.c); if (!TOOLS.some(t => t && t[0] === P.tool) || P.tool === 'crop' || P.tool === 'hand') P.tool = 'pen';
    const savePrefs = () => localStorage.setItem('draw-prefs', JSON.stringify(P));
    const im = new Image(), pix = document.createElement('canvas'), pctx = pix.getContext('2d');
    let W = 1, H = 1, B = 2, view = { x: 0, y: 0, w: 1, h: 1 }, strokes = [], crop = null, sel = [], tool = P.tool, gest = null, ed = null, hover = null;
    let cropBox = null, past = [], future = [], result = null, edited = false, pz = null, nid = 0, raf = 0, spaced = false, colorLive = false, nudged = 0, pasted = 0;

    const tbtn = ([k, l, s]) => `<button type="button" data-tool="${k}" aria-label="${l}" data-tip="${l} · ${s}">${icon(k === 'hand' ? 'orbit' : k, 18)}</button>`;
    const L = pushLayer(`<div class="viewer dw">
      <div class="vbar"><button class="btn sm" data-close>Cancel</button><span class="dhint t3" id="dh"></span>
        <button class="btn icon sm ghost" data-z="out" aria-label="Zoom out" data-tip="Zoom out · −">${icon('zoomout', 16)}</button><button class="btn sm ghost mono dzp" data-z="fit" data-tip="Fit · 0">100%</button><button class="btn icon sm ghost" data-z="in" aria-label="Zoom in" data-tip="Zoom in · +">${icon('zoomin', 16)}</button>
        <button class="btn icon sm ghost" id="un" aria-label="Undo" data-tip="Undo · Ctrl Z">${icon('undo', 16)}</button><button class="btn icon sm ghost" id="re" aria-label="Redo" data-tip="Redo · Ctrl Shift Z">${icon('redo', 16)}</button>
        <button class="btn sm ghost" id="clr" data-tip="Remove every shape">Clear</button><button class="btn sm pri" id="dn" data-tip="Save · Ctrl Enter">Done</button></div>
      <div class="vstage" id="ds"><div class="dwrap" id="dw"><canvas id="dc"></canvas></div></div>
      <div class="drail" id="dt" role="toolbar" aria-label="Tools">${TOOLS.map(t => (t ? tbtn(t) : '<i></i>')).join('')}</div>
      <div class="dprops" id="dp" hidden></div></div>`, { onClose: () => { removeEventListener('keydown', key, true); removeEventListener('keyup', keyUp, true); cancelAnimationFrame(raf); pz?.stop(); resolve(result); } });
    L.guard = () => !edited || result !== null || confirm('Discard your changes to this picture?');
    const cv = $('#dc', L.el), ctx = cv.getContext('2d'), stage = $('#ds', L.el), wrap = $('#dw', L.el), dp = $('#dp', L.el), zp = $('.dzp', L.el);
    const px = n => n / (pz?.scale() || 1); // n screen pixels in picture pixels
    const queue = () => (raf ||= requestAnimationFrame(() => { raf = 0; paint(); }));

    // ---------- shapes ----------
    function norm(s) { // shapes from storage or a backup: keep only what's safe to draw
      if (!s || !SHAPES.has(s.t) || !Array.isArray(s.p) || !s.p.length) return null;
      const o = { ...s, id: ++nid, c: okC(s.c), w: Math.min(30, Math.max(0.2, num(s.w) || 1)), p: s.p.slice(0, 20000).map(q => [num(q?.[0]), num(q?.[1])]) };
      if (o.t === 'level') o.p = [o.p.at(-1)];
      if (o.t === 'pos' && o.p.length < 3) return null;
      if (o.t === 'num') o.n = Math.max(1, Math.min(999, Math.round(num(o.n)) || 1));
      if (o.t === 'text') {
        o.text = String(o.text ?? '').slice(0, 4000);
        if (!(num(o.fs) > 0)) { o.fs = B * o.w * 7; o.bg = 'outline'; o.p = [[o.p[0][0], o.p[0][1] - (o.fs * LH) / 2]]; } // older one-line labels sat on their middle
      }
      return o;
    }
    const make = (t, p, extra) => ({ id: ++nid, t, c: P.c, w: P.w, p, ...(TAKES.d(t) && { d: t === 'level' ? P.dl : P.d }), ...(TAKES.f(t) && { f: P.f }),
      ...(t === 'arrow' && { h: P.h }), ...(t === 'text' && { fs: B * 7 * P.ts, b: P.b, bg: P.bg, al: P.al, text: '' }), ...extra });
    const tfont = s => `${s.b === false ? 500 : 700} ${s.fs}px ${FONT}`;
    function tmet(s) {
      ctx.save(); ctx.font = tfont(s);
      const lines = s.text.split('\n'), w = Math.max(s.fs * 0.3, ...lines.map(l => ctx.measureText(l).width)), m = ctx.measureText('Hg');
      ctx.restore();
      const lh = s.fs * LH, asc = m.fontBoundingBoxAscent ?? s.fs * 0.8, desc = m.fontBoundingBoxDescent ?? s.fs * 0.2;
      return { lines, w, lh, h: lines.length * lh, off: (lh - asc - desc) / 2 + asc, pad: s.bg === 'solid' ? s.fs * 0.32 : 0 };
    }
    const numR = s => B * s.w * 5;
    function bbox(s) {
      const p = s.p, [x, y] = p[0];
      if (s.t === 'text') { const m = tmet(s); return [x - m.pad, y - m.pad * 0.6, x + m.w + m.pad, y + m.h + m.pad * 0.6]; }
      if (s.t === 'num') { const r = numR(s); return [x - r, y - r, x + r, y + r]; }
      if (s.t === 'level') return [0, y - B, W, y + B];
      let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
      for (const [a, b] of p) { x1 = Math.min(x1, a); y1 = Math.min(y1, b); x2 = Math.max(x2, a); y2 = Math.max(y2, b); }
      return s.t === 'fib' ? [x1, y1, x2 + B * 16, y2] : [x1, y1, x2, y2];
    }
    const union = list => list.map(bbox).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
    const inBox = ([x, y], [x1, y1, x2, y2], r = 0) => x > x1 - r && x < x2 + r && y > y1 - r && y < y2 + r;
    function hit(s, q, tol) {
      const p = s.p, a = p[0], b = p.at(-1), r = tol + B * s.w * (s.t === 'marker' ? 2.3 : 0.5);
      if (s.t === 'pen' || s.t === 'marker') return p.length === 1 ? Math.hypot(q[0] - a[0], q[1] - a[1]) < r : p.some((c, i) => i && segD(q, p[i - 1], c) < r);
      if (s.t === 'line' || s.t === 'arrow') return segD(q, a, b) < r;
      if (s.t === 'level') return Math.abs(q[1] - a[1]) < r;
      return inBox(q, bbox(s), tol);
    }
    const topAt = (q, ok = () => true, tol = px(6)) => { for (let i = strokes.length - 1; i >= 0; i--) if (ok(strokes[i]) && hit(strokes[i], q, tol)) return strokes[i]; return null; };
    const snapPt = (a, q, t) => { // Shift: 45° steps for lines, squares for areas
      const dx = q[0] - a[0], dy = q[1] - a[1];
      if (t === 'box' || t === 'ellipse' || t === 'blur') { const d = Math.max(Math.abs(dx), Math.abs(dy)); return [a[0] + Math.sign(dx || 1) * d, a[1] + Math.sign(dy || 1) * d]; }
      const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), l = Math.hypot(dx, dy);
      return [a[0] + l * Math.cos(ang), a[1] + l * Math.sin(ang)];
    };

    // ---------- painting ----------
    function setDash(s, lw) { const d = dashOf(s); ctx.setLineDash(d === 'dash' ? [lw * 3.2, lw * 2.2] : d === 'dot' ? [0.01, lw * 2.2] : []); }
    function pill(text, x, y, fs, bg, fg) {
      ctx.font = `700 ${fs}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(text).width + fs; ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(x - w / 2, y - fs * 0.8, w, fs * 1.6, fs * 0.5); ctx.fill();
      ctx.fillStyle = fg; ctx.fillText(text, x, y + fs * 0.04);
    }
    function render(s) {
      const p = s.p, a = p[0], b = p.at(-1), lw = B * s.w;
      ctx.save(); ctx.strokeStyle = ctx.fillStyle = s.c; ctx.lineWidth = lw; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath();
      if (s.t === 'pen' || s.t === 'marker') {
        if (s.t === 'marker') { ctx.globalAlpha = 0.35; ctx.lineWidth = lw * 4.5; ctx.lineCap = 'butt'; }
        if (p.length === 1) { ctx.arc(a[0], a[1], ctx.lineWidth / 2, 0, 7); ctx.fill(); }
        else { ctx.moveTo(...a); for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); ctx.lineTo(...b); ctx.stroke(); }
      } else if (s.t === 'line') { setDash(s, lw); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }
      else if (s.t === 'arrow') {
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), hl = lw * 5, c = Math.cos(ang), n = Math.sin(ang), len = Math.hypot(b[0] - a[0], b[1] - a[1]), cut = len > hl * 2 ? hl * 0.8 : 0;
        const head = (t, d) => { ctx.beginPath(); ctx.setLineDash([]); ctx.moveTo(...t); ctx.lineTo(t[0] - hl * Math.cos(d - 0.45), t[1] - hl * Math.sin(d - 0.45)); ctx.lineTo(t[0] - hl * Math.cos(d + 0.45), t[1] - hl * Math.sin(d + 0.45)); ctx.closePath(); ctx.fill(); };
        setDash(s, lw); ctx.moveTo(a[0] + (s.h === 'both' ? cut * c : 0), a[1] + (s.h === 'both' ? cut * n : 0)); ctx.lineTo(b[0] - cut * c, b[1] - cut * n); ctx.stroke();
        head(b, ang); if (s.h === 'both') head(a, ang + Math.PI);
      } else if (s.t === 'level') { setDash(s, lw); ctx.moveTo(0, a[1]); ctx.lineTo(W, a[1]); ctx.stroke(); }
      else if (s.t === 'box' || s.t === 'ellipse') {
        const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]), f = fillOf(s);
        if (s.t === 'box') ctx.rect(x, y, w, h); else ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
        if (f !== 'none') { ctx.globalAlpha = f === 'solid' ? 1 : 0.2; ctx.fill(); ctx.globalAlpha = 1; }
        setDash(s, lw); ctx.stroke();
      } else if (s.t === 'fib') {
        const x1 = Math.min(a[0], b[0]), x2 = Math.max(a[0], b[0]), at = r => b[1] + (a[1] - b[1]) * r;
        ctx.globalAlpha = 0.14; ctx.fillRect(x1, Math.min(at(0.62), at(0.79)), x2 - x1, Math.abs(at(0.79) - at(0.62))); ctx.globalAlpha = 1;
        ctx.lineWidth = lw * 0.7; ctx.font = `600 ${B * 4.2}px ${FONT}`; ctx.textBaseline = 'middle';
        for (const r of FIB) { ctx.beginPath(); ctx.setLineDash(r === 0.5 ? [lw * 2, lw * 1.6] : []); ctx.moveTo(x1, at(r)); ctx.lineTo(x2, at(r)); ctx.stroke(); ctx.fillText(String(r), x2 + B * 2, at(r)); }
        ctx.beginPath(); ctx.globalAlpha = 0.45; ctx.setLineDash([lw, lw * 1.6]); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
      } else if (s.t === 'pos') {
        const [x1, ye] = p[0], [x2, ys] = p[1], yt = p[2][1], l = Math.min(x1, x2), w = Math.abs(x2 - x1), rr = Math.abs(yt - ye) / Math.max(1e-6, Math.abs(ys - ye));
        for (const [y, c] of [[ys, '#ff5468'], [yt, '#2fe6a0']]) { ctx.fillStyle = ctx.strokeStyle = c; ctx.globalAlpha = 0.2; ctx.fillRect(l, Math.min(ye, y), w, Math.abs(y - ye)); ctx.globalAlpha = 0.9; ctx.lineWidth = B * 0.5; ctx.strokeRect(l, Math.min(ye, y), w, Math.abs(y - ye)); }
        ctx.globalAlpha = 1; ctx.strokeStyle = '#e9e9ef'; ctx.lineWidth = B * 0.8; ctx.beginPath(); ctx.moveTo(l, ye); ctx.lineTo(l + w, ye); ctx.stroke();
        const fs = B * 3.6, dir = Math.sign(yt - ye) || -1;
        pill(`${ys > ye ? 'Long' : 'Short'} · ${rr.toFixed(2)}R`, l + w / 2, yt - dir * fs * 1.3, fs, 'rgba(10,10,14,.82)', '#fff');
      } else if (s.t === 'num') {
        const r = numR(s); ctx.arc(a[0], a[1], r, 0, 7); ctx.fill(); ctx.lineWidth = r * 0.12; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.stroke();
        ctx.fillStyle = ink(s.c); ctx.font = `700 ${r * 1.15}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(s.n), a[0], a[1] + r * 0.06);
      } else if (s.t === 'text') {
        const m = tmet(s), [x, y] = a, tx = s.al === 'center' ? x + m.w / 2 : s.al === 'right' ? x + m.w : x;
        ctx.font = tfont(s); ctx.textBaseline = 'alphabetic'; ctx.textAlign = s.al === 'center' || s.al === 'right' ? s.al : 'left';
        if (s.bg === 'solid') { ctx.roundRect(x - m.pad, y - m.pad * 0.6, m.w + m.pad * 2, m.h + m.pad * 1.2, m.pad); ctx.fill(); ctx.fillStyle = ink(s.c); }
        m.lines.forEach((l, i) => {
          const ly = y + i * m.lh + m.off;
          if (s.bg === 'outline') { ctx.lineWidth = s.fs * 0.16; ctx.strokeStyle = lum(s.c) < 0.35 ? 'rgba(255,255,255,.9)' : 'rgba(0,0,0,.85)'; ctx.strokeText(l, tx, ly); }
          ctx.fillText(l, tx, ly);
        });
      } else if (s.t === 'blur') {
        const x = Math.max(0, Math.min(a[0], b[0])), y = Math.max(0, Math.min(a[1], b[1])), w = Math.min(W, Math.max(a[0], b[0])) - x, h = Math.min(H, Math.max(a[1], b[1])) - y, k = Math.max(4, B * 4 * s.w);
        if (w >= 1 && h >= 1) {
          pix.width = Math.max(1, Math.ceil(w / k)); pix.height = Math.max(1, Math.ceil(h / k));
          pctx.drawImage(im, x, y, w, h, 0, 0, pix.width, pix.height);
          ctx.imageSmoothingEnabled = false; ctx.drawImage(pix, 0, 0, pix.width, pix.height, x, y, w, h);
        }
      }
      ctx.restore();
    }
    function paint(ui = true) {
      ctx.setTransform(1, 0, 0, 1, -view.x, -view.y); ctx.clearRect(view.x, view.y, view.w, view.h);
      ctx.drawImage(im, 0, 0);
      for (const s of strokes) render(s);
      if (gest?.cur) render(gest.cur);
      if (ui) overlay();
    }
    function handles(s) {
      const p = s.p;
      if (s.t === 'line' || s.t === 'arrow' || s.t === 'fib') return [{ k: 'p0', x: p[0][0], y: p[0][1] }, { k: 'p1', x: p.at(-1)[0], y: p.at(-1)[1] }];
      if (s.t === 'level') return [];
      if (s.t === 'pos') { const [x1, ye] = p[0], [x2, ys] = p[1], m = (x1 + x2) / 2; return [{ k: 'pe', x: x1, y: ye }, { k: 'pr', x: x2, y: ye }, { k: 'ps', x: m, y: ys }, { k: 'pt', x: m, y: p[2][1] }]; }
      const [x1, y1, x2, y2] = bbox(s);
      return [{ k: 'nw', x: x1, y: y1 }, { k: 'ne', x: x2, y: y1 }, { k: 'sw', x: x1, y: y2 }, { k: 'se', x: x2, y: y2 }];
    }
    const cropHandles = c => [['nw', c.x, c.y], ['n', c.x + c.w / 2, c.y], ['ne', c.x + c.w, c.y], ['e', c.x + c.w, c.y + c.h / 2], ['se', c.x + c.w, c.y + c.h], ['s', c.x + c.w / 2, c.y + c.h], ['sw', c.x, c.y + c.h], ['w', c.x, c.y + c.h / 2]];
    function mark(s, strong) { // how a selected or hovered shape is outlined
      ctx.strokeStyle = AC; ctx.lineWidth = px(strong ? 1.5 : 1); ctx.globalAlpha = strong ? 1 : 0.7; ctx.setLineDash([]);
      if (s.t === 'line' || s.t === 'arrow' || s.t === 'level') {
        ctx.globalAlpha = 0.35; ctx.lineWidth = B * s.w + px(8); ctx.lineCap = 'round'; ctx.beginPath();
        if (s.t === 'level') { ctx.moveTo(0, s.p[0][1]); ctx.lineTo(W, s.p[0][1]); } else { ctx.moveTo(...s.p[0]); ctx.lineTo(...s.p.at(-1)); }
        ctx.stroke();
      } else { const [x1, y1, x2, y2] = bbox(s), g = px(4); ctx.strokeRect(x1 - g, y1 - g, x2 - x1 + g * 2, y2 - y1 + g * 2); }
      ctx.globalAlpha = 1;
    }
    const knob = (x, y) => { ctx.beginPath(); ctx.arc(x, y, px(5.5), 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = px(1.6); ctx.strokeStyle = AC; ctx.stroke(); };
    function overlay() {
      ctx.save();
      if (tool === 'select' && hover && !sel.includes(hover) && !gest) mark(hover, false);
      if (ed) { const [x1, y1, x2, y2] = bbox(ed.s), g = px(5); ctx.strokeStyle = AC; ctx.lineWidth = px(1.2); ctx.setLineDash([px(4), px(3)]); ctx.strokeRect(x1 - g, y1 - g, x2 - x1 + g * 2, y2 - y1 + g * 2); ctx.setLineDash([]); }
      else {
        sel.forEach(s => mark(s, true));
        if (sel.length > 1) { const [x1, y1, x2, y2] = union(sel), g = px(9); ctx.strokeStyle = AC; ctx.lineWidth = px(1); ctx.setLineDash([px(5), px(4)]); ctx.strokeRect(x1 - g, y1 - g, x2 - x1 + g * 2, y2 - y1 + g * 2); ctx.setLineDash([]); }
        if (sel.length === 1 && (!gest || gest.kind === 'handle')) handles(sel[0]).forEach(h => knob(h.x, h.y));
      }
      if (gest?.kind === 'marquee') { const [a, b] = [gest.a, gest.b]; ctx.fillStyle = 'rgba(139,123,255,.1)'; ctx.strokeStyle = AC; ctx.lineWidth = px(1); ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); }
      if (cropBox) {
        const c = cropBox;
        ctx.fillStyle = 'rgba(0,0,0,.62)'; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(c.x, c.y, c.w, c.h); ctx.fill('evenodd');
        ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = px(1); ctx.beginPath();
        for (const f of [1 / 3, 2 / 3]) { ctx.moveTo(c.x + c.w * f, c.y); ctx.lineTo(c.x + c.w * f, c.y + c.h); ctx.moveTo(c.x, c.y + c.h * f); ctx.lineTo(c.x + c.w, c.y + c.h * f); }
        ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = px(1.5); ctx.strokeRect(c.x, c.y, c.w, c.h);
        cropHandles(c).forEach(([, x, y]) => { ctx.fillStyle = '#fff'; ctx.fillRect(x - px(5), y - px(5), px(10), px(10)); });
      }
      ctx.restore();
    }

    // ---------- history ----------
    const snap = () => clone({ strokes, crop });
    const push = s => { past.push(s); if (past.length > 200) past.shift(); future = []; edited = true; };
    function restore(s) {
      const ids = sel.map(x => x.id), moved = !same(crop, s.crop);
      strokes = s.strokes; crop = s.crop; sel = strokes.filter(x => ids.includes(x.id)); hover = null;
      if (moved) setView(crop); refresh();
    }
    const undo = () => { endEdit(); if (!past.length) return; future.push(snap()); restore(past.pop()); edited = true; };
    const redo = () => { endEdit(); if (!future.length) return; past.push(snap()); restore(future.pop()); edited = true; };

    // ---------- view ----------
    function setView(v) {
      view = v ? { ...v } : { x: 0, y: 0, w: W, h: H };
      cv.width = view.w; cv.height = view.h; ed && placeEd();
      pz?.stop(); pz = panzoom(stage, wrap, view.w, view.h, input, s => { zp.textContent = Math.round(s * 100) + '%'; queue(); });
      pz.fit();
    }
    const fixCrop = c => { // a crop from storage: whole pixels inside the picture, or none
      if (!c) return null;
      const x = Math.max(0, Math.round(num(c.x))), y = Math.max(0, Math.round(num(c.y))), w = Math.min(W - x, Math.round(num(c.w))), h = Math.min(H - y, Math.round(num(c.h)));
      return w >= 8 && h >= 8 && (w < W || h < H) ? { x, y, w, h } : null;
    };
    function leaveCrop(apply) {
      if (apply && cropBox) { const c = fixCrop(cropBox); if (!same(c, crop)) { push(snap()); crop = c; } }
      cropBox = null; tool = 'select'; setView(crop);
    }

    // ---------- input ----------
    function input(phase, cx, cy, e) {
      const q = [cx + view.x, cy + view.y];
      if (phase === 'down') return down(q, e);
      if (!gest) return true;
      if (phase === 'move') move(q, e); else if (phase === 'up') up(); else cancel();
      return true;
    }
    function down(q, e) {
      hover = null;
      if (ed) { endEdit(); gest = { kind: 'none' }; return true; } // a click away from the text box just finishes it
      if (tool === 'hand' || spaced) return false;
      if (tool === 'crop') {
        const c = cropBox, h = cropHandles(c).find(([, x, y]) => Math.hypot(x - q[0], y - q[1]) < px(12))?.[0] || (inBox(q, [c.x, c.y, c.x + c.w, c.y + c.h]) ? 'move' : 'new');
        gest = { kind: 'crop', h, a: q, o: { ...c } }; return true;
      }
      if (tool === 'select') {
        if (sel.length === 1) { const h = handles(sel[0]).find(h => Math.hypot(h.x - q[0], h.y - q[1]) < px(9)); if (h) { gest = { kind: 'handle', h: h.k, o: clone(sel[0]), bb: bbox(sel[0]), snap: snap() }; return true; } }
        const t = topAt(q);
        if (t && e.shiftKey) { sel = sel.includes(t) ? sel.filter(x => x !== t) : [...sel, t]; gest = { kind: 'none' }; refresh(); return true; }
        if (t || (sel.length > 1 && inBox(q, union(sel), px(9)))) {
          if (t && !sel.includes(t)) sel = [t];
          let s0 = snap();
          if (e.altKey) { push(s0); s0 = null; const copies = clone(sel).map(s => ({ ...s, id: ++nid })); strokes.push(...copies); sel = copies; }
          gest = { kind: 'move', a: q, o: clone(sel), snap: s0, moved: !s0 }; refresh(); return true;
        }
        gest = { kind: 'marquee', a: q, b: q, base: e.shiftKey ? sel.slice() : [] }; sel = gest.base.slice(); refresh(); return true;
      }
      if (tool === 'eraser') { gest = { kind: 'erase', snap: snap(), n: 0 }; erase(q); return true; }
      if (tool === 'text') { const t = topAt(q, s => s.t === 'text'); t ? editText(t) : newText(q); gest = { kind: 'none' }; return true; }
      if (tool === 'num') { push(snap()); strokes.push(make('num', [q], { n: Math.max(0, ...strokes.filter(s => s.t === 'num').map(s => s.n)) + 1 })); gest = { kind: 'none' }; refresh(); return true; }
      gest = { kind: 'draw', a: q, cur: make(tool, tool === 'pos' ? [q, q, q] : [q]) };
      return true;
    }
    function move(q, e) {
      const g = gest;
      if (g.kind === 'draw') {
        const c = g.cur, a = g.a;
        if (c.t === 'pen' || c.t === 'marker') c.p.push(q);
        else if (c.t === 'level') c.p = [q];
        else if (c.t === 'pos') c.p = [a, q, [q[0], a[1] + (a[1] - q[1]) * 2]]; // target starts at 2R
        else c.p = [a, e.shiftKey ? snapPt(a, q, c.t) : q];
      } else if (g.kind === 'move') {
        let dx = q[0] - g.a[0], dy = q[1] - g.a[1];
        if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
        sel.forEach((s, i) => (s.p = g.o[i].p.map(([x, y]) => [x + dx, y + dy])));
        g.moved ||= Math.hypot(dx, dy) > px(2);
      } else if (g.kind === 'handle') {
        const s = sel[0], o = g.o, h = g.h;
        if (h === 'p0' || h === 'p1') { const i = h === 'p0' ? 0 : o.p.length - 1; s.p = clone(o.p); s.p[i] = e.shiftKey ? snapPt(o.p[o.p.length - 1 - i], q, 'line') : q; }
        else if (s.t === 'pos') { s.p = clone(o.p); if (h === 'pe') s.p[0] = q; if (h === 'ps') s.p[1][1] = q[1]; if (h === 'pt') s.p[2][1] = q[1]; if (h === 'pr') s.p[1][0] = s.p[2][0] = q[0]; }
        else {
          const [x1, y1, x2, y2] = g.bb, anc = [h.includes('w') ? x2 : x1, h.includes('n') ? y2 : y1]; // the opposite corner stays put
          if (s.t === 'box' || s.t === 'ellipse' || s.t === 'blur') s.p = [anc, e.shiftKey ? snapPt(anc, q, s.t) : q];
          else { // pen, highlighter, text and numbers scale evenly
            const c0 = [h.includes('w') ? x1 : x2, h.includes('n') ? y1 : y2], f = Math.max(0.05, Math.hypot(q[0] - anc[0], q[1] - anc[1]) / Math.max(1e-6, Math.hypot(c0[0] - anc[0], c0[1] - anc[1])));
            s.p = o.p.map(([x, y]) => [anc[0] + (x - anc[0]) * f, anc[1] + (y - anc[1]) * f]);
            if (s.t === 'text') s.fs = o.fs * f; if (s.t === 'num') s.w = o.w * f;
          }
        }
        g.moved = true;
      } else if (g.kind === 'marquee') {
        g.b = q; const r = [Math.min(g.a[0], q[0]), Math.min(g.a[1], q[1]), Math.max(g.a[0], q[0]), Math.max(g.a[1], q[1])];
        sel = [...g.base, ...strokes.filter(s => !g.base.includes(s) && (([a, b, c, d]) => a < r[2] && c > r[0] && b < r[3] && d > r[1])(bbox(s)))];
      } else if (g.kind === 'erase') erase(q);
      else if (g.kind === 'crop') {
        const o = g.o, m = px(24); let x1 = o.x, y1 = o.y, x2 = o.x + o.w, y2 = o.y + o.h;
        if (g.h === 'move') { const dx = Math.max(-o.x, Math.min(W - x2, q[0] - g.a[0])), dy = Math.max(-o.y, Math.min(H - y2, q[1] - g.a[1])); x1 += dx; x2 += dx; y1 += dy; y2 += dy; }
        else if (g.h === 'new') [x1, y1, x2, y2] = [Math.min(g.a[0], q[0]), Math.min(g.a[1], q[1]), Math.max(g.a[0], q[0]), Math.max(g.a[1], q[1])];
        else { if (g.h.includes('w')) x1 = Math.min(q[0], x2 - m); if (g.h.includes('e')) x2 = Math.max(q[0], x1 + m); if (g.h.includes('n')) y1 = Math.min(q[1], y2 - m); if (g.h.includes('s')) y2 = Math.max(q[1], y1 + m); }
        x1 = Math.max(0, x1); y1 = Math.max(0, y1); x2 = Math.min(W, x2); y2 = Math.min(H, y2);
        if (x2 - x1 > 2 && y2 - y1 > 2) cropBox = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
      }
      queue();
    }
    function up() {
      const g = gest; gest = null;
      if (g.kind === 'draw') {
        const c = g.cur, far = Math.hypot(c.p.at(-1)[0] - c.p[0][0], c.p.at(-1)[1] - c.p[0][1]) > px(4);
        if (c.t === 'pos') { // a click, or a drag with no height, gets a ready-made 1:2 box
          const [x, y] = c.p[0], w = Math.abs(c.p[1][0] - x) > px(4) ? c.p[1][0] : x + B * 45;
          if (Math.abs(c.p[1][1] - y) < px(4)) c.p = [[x, y], [w, y + B * 12], [w, y - B * 24]]; else c.p[1][0] = c.p[2][0] = w;
        }
        if (far || ['pen', 'marker', 'level', 'pos'].includes(c.t)) { push(snap()); strokes.push(c); }
      }
      if ((g.kind === 'move' || g.kind === 'handle') && g.moved && g.snap) push(g.snap);
      if (g.kind === 'handle' && ['box', 'ellipse', 'blur'].includes(sel[0].t)) { const [a, b] = sel[0].p; sel[0].p = [[Math.min(a[0], b[0]), Math.min(a[1], b[1])], [Math.max(a[0], b[0]), Math.max(a[1], b[1])]]; }
      if (g.kind === 'erase' && g.n) push(g.snap);
      refresh();
    }
    function cancel() {
      const g = gest; gest = null;
      if (g.snap && (g.kind === 'move' || g.kind === 'handle' || (g.kind === 'erase' && g.n))) restore(g.snap); else refresh();
    }
    function erase(q) {
      const t = topAt(q, undefined, px(10)); if (!t) return;
      strokes = strokes.filter(x => x !== t); sel = sel.filter(x => x !== t); gest.n++;
    }

    // ---------- text: typed straight onto the picture, exactly as it will look ----------
    function newText(q) { const before = snap(), s = make('text', [[q[0], q[1] - (B * 7 * P.ts * LH) / 2]]); strokes.push(s); editText(s, before); }
    function editText(s, before = snap()) {
      endEdit(); sel = [s];
      const ta = document.createElement('textarea');
      ta.className = 'dte'; ta.spellcheck = false; ta.value = s.text; ta.setAttribute('aria-label', 'Text on the picture');
      wrap.append(ta); ed = { s, ta, before };
      ta.addEventListener('input', () => { s.text = ta.value; placeEd(); queue(); });
      ta.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); endEdit(); } });
      ta.addEventListener('pointerdown', e => e.stopPropagation()); // clicks inside place the caret
      placeEd(); ta.focus({ preventScroll: true }); ta.setSelectionRange(ta.value.length, ta.value.length); refresh();
    }
    function placeEd() { // the box sits exactly over the canvas text; its own letters are invisible, only the caret and selection show
      const { s, ta } = ed, m = tmet(s), [x, y] = s.p[0], room = s.fs;
      Object.assign(ta.style, { left: (s.al === 'center' ? x - room / 2 : s.al === 'right' ? x - room : x) - view.x + 'px', top: y - view.y + 'px', width: m.w + room + 'px', height: m.h + 'px',
        font: tfont(s), lineHeight: m.lh + 'px', textAlign: s.al || 'left', caretColor: s.bg === 'solid' ? ink(s.c) : lum(s.c) < 0.35 ? '#fff' : s.c });
      ta.scrollTop = ta.scrollLeft = 0;
    }
    function endEdit() {
      if (!ed) return;
      const { s, ta, before } = ed; ed = null; ta.remove();
      s.text = s.text.replace(/\s+$/, '');
      if (!s.text) { strokes = strokes.filter(x => x !== s); sel = sel.filter(x => x !== s); }
      if (!same(before.strokes, strokes)) push(before);
      refresh();
    }

    // ---------- settings bar ----------
    const ctxShapes = () => (ed ? [ed.s] : sel.length ? sel : SHAPES.has(tool) ? [{ t: tool }] : []);
    function val(k) {
      const s = (ed ? [ed.s] : sel).find(x => TAKES[k](x.t));
      if (!s) return k === 'd' && tool === 'level' ? P.dl : P[k];
      return k === 'ts' ? s.fs / (B * 7) : k === 'd' ? dashOf(s) : k === 'f' ? fillOf(s) : k === 'h' ? s.h || 'end' : k === 'b' ? s.b !== false : k === 'bg' ? s.bg || 'none' : k === 'al' ? s.al || 'left' : s[k];
    }
    const line = (sw, dash = '') => `<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" ${dash}/></svg>`;
    const opt = (k, v, label, tip) => `<button type="button" class="${String(val(k)) === String(v) ? 'on' : ''}" data-p="${k}" data-v="${v}" aria-label="${tip}" data-tip="${tip}">${label}</button>`;
    function props() {
      if (tool === 'crop') {
        dp.innerHTML = `<div class="dg"><button type="button" data-a="crop-reset">Whole picture</button><button type="button" data-a="crop-cancel">Cancel</button><button type="button" class="pri" data-a="crop-apply">Apply crop</button></div>`;
        return (dp.hidden = false);
      }
      const list = ctxShapes(), any = k => list.some(s => TAKES[k](s.t)), g = [];
      if (any('c')) {
        const c = val('c'), known = PALETTE.some(([v]) => v === c);
        g.push(PALETTE.map(([v, n]) => `<button type="button" class="sw${v === c ? ' on' : ''}" style="background:${v}" data-p="c" data-v="${v}" aria-label="${n}" data-tip="${n}"></button>`).join('')
          + `<label class="sw sw-any${known ? '' : ' on'}" data-tip="Any colour"${known ? '' : ` style="background:${c}"`}><input type="color" value="${hex6(c)}" aria-label="Any colour"></label>`);
      }
      if (any('w')) { const w = near(WIDTHS, val('w')); g.push(WIDTHS.map(([v, sw], i) => `<button type="button" class="${v === w ? 'on' : ''}" data-p="w" data-v="${v}" aria-label="${['Thin', 'Medium', 'Thick', 'Extra thick'][i]}" data-tip="${['Thin', 'Medium', 'Thick', 'Extra thick'][i]}">${line(sw)}</button>`).join('')); }
      if (any('d')) g.push(opt('d', 'solid', line(2), 'Solid') + opt('d', 'dash', line(2, 'stroke-dasharray="4 3"'), 'Dashed') + opt('d', 'dot', line(2.6, 'stroke-dasharray="0.1 4.4"'), 'Dotted'));
      if (any('f')) g.push(opt('f', 'none', '<span class="dfl"></span>', 'No fill') + opt('f', 'soft', '<span class="dfl soft"></span>', 'Soft fill') + opt('f', 'solid', '<span class="dfl solid"></span>', 'Solid fill'));
      if (any('h')) g.push(opt('h', 'end', '→', 'One head') + opt('h', 'both', '↔', 'Both ends'));
      if (any('ts')) {
        const ts = near(TSIZES, val('ts'));
        g.push(TSIZES.map(([v, l]) => `<button type="button" class="${v === ts ? 'on' : ''}" data-p="ts" data-v="${v}" data-tip="Text size">${l}</button>`).join('')
          + `<button type="button" class="${val('b') ? 'on' : ''}" data-p="b" data-v="${!val('b')}" aria-label="Bold" data-tip="Bold"><b>B</b></button>`);
        g.push(opt('bg', 'none', '<span class="dta">A</span>', 'Plain') + opt('bg', 'outline', '<span class="dta o">A</span>', 'Outlined, readable on any chart') + opt('bg', 'solid', '<span class="dta s">A</span>', 'On a label'));
        g.push(['left', 'center', 'right'].map(a => opt('al', a, `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="${{ left: 'M4 6h16M4 10.5h10M4 15h16M4 19.5h10', center: 'M4 6h16M7 10.5h10M4 15h16M7 19.5h10', right: 'M4 6h16M10 10.5h10M4 15h16M10 19.5h10' }[a]}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`, `Align ${a}`)).join(''));
      }
      if (sel.length && !ed) g.push([['dup', 'copy', 'Duplicate · Ctrl D'], ['front', 'front', 'Bring to front · ]'], ['back', 'back', 'Send to back · ['], ['del', 'trash', 'Delete · Del']].map(([a, i, t]) => `<button type="button" data-a="${a}" aria-label="${t}" data-tip="${t}">${icon(i, 17)}</button>`).join(''));
      dp.innerHTML = g.map(x => `<div class="dg">${x}</div>`).join('');
      dp.hidden = !g.length;
    }
    function setProp(k, raw, live = false) {
      const v = k === 'w' || k === 'ts' ? +raw : k === 'b' ? raw === true || raw === 'true' : k === 'c' ? okC(raw) : raw;
      const targets = (ed ? [ed.s] : sel).filter(s => TAKES[k](s.t));
      if (targets.length) {
        if (!ed && !(live && colorLive)) push(snap());
        if (live) colorLive = true;
        for (const s of targets) { if (k === 'ts') s.fs = B * 7 * v; else s[k] = v; }
      }
      P[k === 'd' && (targets[0]?.t || tool) === 'level' ? 'dl' : k] = v; savePrefs(); // remembered for the next shape
      if (ed) { placeEd(); ed.ta.focus({ preventScroll: true }); }
      queue(); if (!live) props();
    }
    function act(a) {
      if (a === 'crop-apply') return leaveCrop(true), refresh();
      if (a === 'crop-cancel') return leaveCrop(false), refresh();
      if (a === 'crop-reset') { cropBox = { x: 0, y: 0, w: W, h: H }; return queue(); }
      if (!sel.length) return;
      push(snap());
      if (a === 'del') { strokes = strokes.filter(s => !sel.includes(s)); sel = []; }
      if (a === 'dup') { const c = clone(sel).map(s => ({ ...s, id: ++nid, p: s.p.map(([x, y]) => [x + B * 6, y + B * 6]) })); strokes.push(...c); sel = c; }
      if (a === 'front' || a === 'back') { const rest = strokes.filter(s => !sel.includes(s)), mine = strokes.filter(s => sel.includes(s)); strokes = a === 'front' ? [...rest, ...mine] : [...mine, ...rest]; }
      refresh();
    }
    function paste() {
      if (!CLIP.length) return;
      push(snap()); pasted++;
      let c = clone(CLIP).map(s => ({ ...s, id: ++nid }));
      const [x1, y1] = union(c), off = B * 6 * pasted, dx = x1 > W - B * 10 ? W / 3 - x1 : off, dy = y1 > H - B * 10 ? H / 3 - y1 : off; // keep it on this picture
      c = c.map(s => ({ ...s, p: s.p.map(([x, y]) => [x + dx, y + dy]) }));
      strokes.push(...c); setTool('select'); sel = c; refresh();
    }
    function setTool(k) {
      endEdit();
      if (tool === 'crop' && k !== 'crop') leaveCrop(false);
      if (k === 'crop' && tool !== 'crop') { cropBox = crop ? { ...crop } : { x: 0, y: 0, w: W, h: H }; setView(null); }
      if (k !== 'select') sel = [];
      tool = k; hover = null; stage.style.cursor = '';
      if (k !== 'crop' && k !== 'hand') { P.tool = k; savePrefs(); }
      refresh();
    }
    function refresh() {
      $$('#dt button', L.el).forEach(b => b.classList.toggle('on', b.dataset.tool === tool)); centerOn($('#dt', L.el));
      stage.dataset.tool = spaced ? 'hand' : tool;
      $('#dh', L.el).textContent = sel.length && tool === 'select' && !ed ? `${sel.length} selected · drag to move · arrows nudge · Del removes` : HINT[tool] || '';
      $('#un', L.el).disabled = !past.length; $('#re', L.el).disabled = !future.length;
      props(); queue();
    }
    function finish() {
      endEdit(); if (tool === 'crop') leaveCrop(true);
      sel = []; hover = null; paint(false);
      result = strokes.length || crop || init.length || crop0 ? cv.toDataURL(src.startsWith('data:image/png') ? 'image/png' : 'image/jpeg', 0.95) : null;
      onSave?.({ strokes: strokes.map(({ id, ...s }) => s), crop });
      L.guard = null; closeLayer();
    }

    // ---------- wiring ----------
    L.el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tool) setTool(b.dataset.tool);
      else if (b.dataset.p) setProp(b.dataset.p, b.dataset.v);
      else if (b.dataset.a) act(b.dataset.a);
      else if (b.dataset.z) b.dataset.z === 'fit' ? pz?.fit() : pz?.zoom(b.dataset.z === 'in' ? 1.25 : 0.8);
      else if (b.id === 'un') undo(); else if (b.id === 're') redo();
      else if (b.id === 'clr' && strokes.length) { push(snap()); strokes = []; sel = []; refresh(); }
      else if (b.id === 'dn') finish();
    });
    dp.addEventListener('pointerdown', e => { if (e.target.closest('button')) e.preventDefault(); }); // keeps the caret in a text being typed
    dp.addEventListener('input', e => { if (e.target.type === 'color') setProp('c', e.target.value, true); });
    dp.addEventListener('change', e => { if (e.target.type === 'color') { colorLive = false; props(); } });
    stage.addEventListener('mousedown', e => { if (e.target !== ed?.ta) e.preventDefault(); }); // a click on the picture must not pull focus out of the text being typed
    stage.addEventListener('dblclick', e => {
      if (tool !== 'select' || !pz) return;
      const [x, y] = pz.toImg(e), t = topAt([x + view.x, y + view.y]);
      if (t?.t === 'text') editText(t);
    });
    stage.addEventListener('pointermove', e => { // hover: outline what a click would pick, and show what dragging there does
      if (e.buttons || !pz || gest) return;
      const [x, y] = pz.toImg(e), q = [x + view.x, y + view.y];
      let cur = '';
      if (tool === 'select' && !spaced) {
        const h = sel.length === 1 && !ed && handles(sel[0]).find(h => Math.hypot(h.x - q[0], h.y - q[1]) < px(9)), t = h ? null : topAt(q);
        cur = h ? CUR[h.k] : t ? 'move' : '';
        if (t !== hover) { hover = t; queue(); }
      } else if (tool === 'crop' && cropBox) {
        const h = cropHandles(cropBox).find(([, x, y]) => Math.hypot(x - q[0], y - q[1]) < px(12));
        cur = h ? CUR[h[0]] : inBox(q, [cropBox.x, cropBox.y, cropBox.x + cropBox.w, cropBox.y + cropBox.h]) ? 'move' : '';
      } else if (tool === 'text' && topAt(q, s => s.t === 'text')) cur = 'text';
      stage.style.cursor = cur;
    });
    const nudge = (dx, dy) => {
      if (Date.now() - nudged > 700) push(snap()); // a run of arrow presses undoes as one
      nudged = Date.now(); sel.forEach(s => (s.p = s.p.map(([x, y]) => [x + dx, y + dy]))); refresh();
    };
    function key(e) {
      if (topLayer() !== L || e.target.closest?.('input,textarea')) return; // the text box handles its own keys
      const k = e.key, kl = k.toLowerCase(), mod = e.ctrlKey || e.metaKey, stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
      if (mod) {
        if (kl === 'z') { stop(); return e.shiftKey ? redo() : undo(); }
        if (kl === 'y') { stop(); return redo(); }
        if (k === 'Enter') { stop(); return finish(); }
        if (kl === 'a') { stop(); setTool('select'); sel = strokes.slice(); return refresh(); }
        if (kl === 'v' && CLIP.length) { stop(); return paste(); }
        if (!sel.length) return;
        if (kl === 'c' || kl === 'x') { stop(); CLIP = clone(sel); pasted = 0; return kl === 'x' && act('del'); }
        if (kl === 'd') { stop(); return act('dup'); }
        return;
      }
      if (e.altKey) return;
      if (k === 'Escape') {
        if (ed) { stop(); return endEdit(); }
        if (tool === 'crop') { stop(); leaveCrop(false); return refresh(); }
        if (sel.length) { stop(); sel = []; return refresh(); }
        return; // nothing to let go of: Esc closes the editor
      }
      if (k === 'Enter') { if (tool === 'crop') { stop(); leaveCrop(true); return refresh(); } if (sel.length === 1 && sel[0].t === 'text') { stop(); return editText(sel[0]); } }
      if ((k === 'Delete' || k === 'Backspace') && sel.length) { stop(); return act('del'); }
      if (k.startsWith('Arrow') && sel.length) { stop(); const d = e.shiftKey ? B * 5 : Math.max(1, px(1)); return nudge(k === 'ArrowLeft' ? -d : k === 'ArrowRight' ? d : 0, k === 'ArrowUp' ? -d : k === 'ArrowDown' ? d : 0); }
      if ((k === ']' || k === '[') && sel.length) { stop(); return act(k === ']' ? 'front' : 'back'); }
      if (k === '0') { stop(); return pz?.fit(); }
      if (k === '+' || k === '=' || k === '-') { stop(); return pz?.zoom(k === '-' ? 0.8 : 1.25); }
      if (k === ' ') { stop(); if (!spaced && !e.repeat) { spaced = true; refresh(); } return; }
      if (KEYS[kl]) { stop(); setTool(KEYS[kl]); }
    }
    function keyUp(e) { if (e.key === ' ' && spaced) { spaced = false; refresh(); } }
    addEventListener('keydown', key, true); addEventListener('keyup', keyUp, true);

    im.onload = () => {
      W = im.naturalWidth; H = im.naturalHeight; B = Math.max(2, Math.max(W, H) / 420);
      strokes = init.slice(0, 5000).map(norm).filter(Boolean); crop = fixCrop(crop0);
      setView(crop); refresh();
    };
    im.onerror = () => { L.guard = null; closeLayer(); };
    im.src = src;
  });
}

// Opens the editor on an image record ({ data, orig?, strokes?, crop? }) and updates it in place. True when it changed.
// With nothing left on it, the picture goes back to its original.
export async function redraw(rec) {
  let doc = null;
  const orig = rec.orig || rec.data, out = await draw(orig, { strokes: rec.strokes, crop: rec.crop, onSave: d => (doc = d) });
  if (!out || !doc) return false;
  delete rec.orig; delete rec.strokes; delete rec.crop;
  if (doc.strokes.length || doc.crop) Object.assign(rec, { data: out, orig, strokes: doc.strokes }, doc.crop && { crop: doc.crop });
  else rec.data = orig;
  return true;
}
