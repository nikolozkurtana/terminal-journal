// IndexedDB storage + in-memory state + settings. Everything lives on this device only.
import { chrono, rOf, usdOf, riskOf, dirOf, stopPts, minutesBetween, ymd, addDays, orphans, READY } from './core.js';

// ---------- settings (small, sync access → localStorage) ----------
export const WIDGETS = ['hello', 'hero', 'perf', 'habits', 'curve', 'mind', 'insight', 'days', 'market', 'cal', 'split', 'heat', 'spread', 'week', 'world', 'live', 'recent'];
const DEF = {
  name: '', account: null, riskPct: 1, maxRiskPct: 2, dailyLossR: 2, maxTrades: 3, riskUsd: null,
  pv: { NQ: 20, MNQ: 2, USTEC: 1 },
  setups: ['Sweep → MSS → FVG', 'OB retest', 'Judas swing', 'Silver Bullet'],
  model: ['Liquidity sweep', 'MSS', 'FVG', 'Order block', 'Premium / discount', 'Killzone timing', 'HTF bias aligned', 'SMT divergence'],
  mistakes: ['FOMO', 'Moved stop', 'Oversized', 'Revenge trade', 'Early exit', 'Late entry', 'No setup', 'Overtrading', 'Ignored news'],
  emotions: ['Calm', 'Focused', 'Patient', 'Disciplined', 'Confident', 'Prepared', 'Selective'],
  hurt: ['FOMO', 'Revenge', 'Greedy', 'Impatient', 'Fearful', 'Anxious', 'Frustrated', 'Overconfident', 'Distracted', 'Tired'],
  routine: ['Slept well', 'Checked news calendar', 'Marked HTF levels', 'Defined daily bias', 'Set max loss'],
  intents: ['Only A+ setups', 'Max 2 trades', 'Walk away after 2 losses', 'Wait for the killzone', 'Respect my stop', 'No trading into news'],
  categories: ['Playbook', 'Psychology', 'Ideas', 'Market notes'],
  map: { links: true, labels: true, motion: true, comets: true },
  unit: 'R', priv: false, fast: false, formHide: [], globe: false, sound: 'rain', mailRead: [],
  look: { theme: 'void', accent: '#7c5cff', cards: 'glass', bg: 'stars', parallax: true, glide: true, trail: false, win: '#2fe6a0', loss: '#ff5468', hole: 'gold', tune: {}, flow: 'alive', dim: 0.5, saved: [] },
  dash: { order: WIDGETS, hidden: [] },
  cols: ['time', 'inst', 'dir', 'session', 'setup', 'grade', 'entry', 'exit', 'size', 'r', 'usd', 'rules', 'img'],
  props: [], study: { min: 0, sessions: 0, yt: '' },
};
// A saved order, plus widgets added since then: each goes in after the one it follows by default.
const dashOrder = saved => WIDGETS.reduce((o, w, i) => { if (!o.includes(w)) o.splice(o.indexOf(WIDGETS[i - 1]) + 1, 0, w); return o; }, [...new Set(saved.filter(w => WIDGETS.includes(w)))]);
export const cfg = (() => {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem('cfg') || '{}') || {}; } catch { /* corrupt → defaults */ }
  const c = { ...structuredClone(DEF), ...raw, pv: Object.keys(raw.pv || {}).length ? raw.pv : { ...DEF.pv }, map: { ...DEF.map, ...(raw.map || {}) },
    look: { ...DEF.look, ...(raw.look || {}) }, study: { ...DEF.study, ...(raw.study || {}) } };
  if (raw.risk != null && c.riskUsd == null) c.riskUsd = raw.risk; // v1 stored a default risk $ as `risk`
  delete c.risk;
  if (!raw.hurt && Array.isArray(raw.emotions)) { // v2 kept good and bad feelings in one list
    const bad = new Set([...DEF.hurt, 'Tilted']);
    c.hurt = [...new Set([...raw.emotions.filter(e => bad.has(e)), ...DEF.hurt])];
    c.emotions = [...new Set([...raw.emotions.filter(e => !bad.has(e)), ...DEF.emotions])];
  }
  const d = raw.dash || {};
  c.dash = { order: dashOrder(d.order || []), hidden: (d.hidden || []).filter(w => WIDGETS.includes(w)) };
  if (!raw.demos?.length) c.demos = [{ id: 'demo', name: 'Backtesting', size: c.account || 10000 }]; // there is always one to log into
  return c;
})();
export const saveCfg = () => localStorage.setItem('cfg', JSON.stringify(cfg));
// Backtesting accounts: their trades have test 'back' and never count in live results. A backtest without one belongs to the first.
export const demoOf = t => cfg.demos.find(d => d.id === t.acct) || cfg.demos[0];
export const demoTrades = d => S.trades.filter(t => t.test === 'back' && demoOf(t) === d);
export const sizeOf = t => (t.test === 'back' ? demoOf(t).size : cfg.account); // the balance a trade's % is measured against
// What a trade risks when neither its stop nor a risk $ is known. Null until the account's size (or a default risk $) is set.
export const defRisk = t => (t.test !== 'back' && cfg.riskUsd) || (sizeOf(t) ? +((sizeOf(t) * (cfg.riskPct || 1)) / 100).toFixed(2) : null);
// A result without a risk has no R and drops out of every stat, so such trades get the default. Only in memory: it follows the setting until the trade is saved again.
export const noRisk = t => usdOf(t) != null && rOf(t) == null;
export const fillRisk = () => S.trades.filter(noRisk).forEach(t => { t.risk = defRisk(t); });
export const acctName = t => (t.test === 'back' ? demoOf(t).name : cfg.props.find(p => p.id === t.acct)?.name || '');
export const inAcct = id => ({ acct: id, test: cfg.demos.some(d => d.id === id) ? 'back' : 'live' }); // the account decides whether a trade is a backtest
export const instruments = () => Object.keys(cfg.pv);

// ---------- IndexedDB ----------
let dbp;
const open = () => (dbp ??= new Promise((res, rej) => {
  const r = indexedDB.open('terminal-journal', 3);
  r.onupgradeneeded = () => {
    const d = r.result;
    for (const [s, k] of [['trades', 'id'], ['days', 'date'], ['imgs', 'id'], ['notes', 'id'], ['habits', 'id'], ['hlog', 'date']])
      if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: k });
  };
  r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); res(r.result); };
  r.onerror = () => rej(r.error);
  r.onblocked = () => rej(new Error('Another tab has the journal open. Close it and reload.'));
}));
const tx = (stores, mode, fn) => open().then(d => new Promise((res, rej) => {
  const t = d.transaction(stores, mode);
  const out = fn(...[].concat(stores).map(s => t.objectStore(s)));
  t.oncomplete = () => res(out && 'result' in out ? out.result : out);
  t.onerror = t.onabort = () => rej(t.error || new Error('Storage error'));
}));
const all = s => tx(s, 'readonly', o => o.getAll());
const DATA_URL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
export const getImg = id => tx('imgs', 'readonly', o => o.get(id));
export const putImg = (id, data, extra = {}) => tx('imgs', 'readwrite', o => o.put({ id, data, tf: '', ...extra })); // extra: { orig, strokes, crop } keeps a drawing editable
export const delImg = id => tx('imgs', 'readwrite', o => o.delete(id));

// ---------- state ----------
export const S = { trades: [], days: {}, notes: [], habits: [], hlog: {}, ready: false };
const listeners = new Set();
export const onChange = f => (listeners.add(f), () => listeners.delete(f));
const changed = () => listeners.forEach(f => f());

export async function load() {
  const [t, d, n, h, l] = await Promise.all(['trades', 'days', 'notes', 'habits', 'hlog'].map(all));
  // v1 saved no timestamps: date old records by their own day, so forms open them as saved and feeds date them right
  for (const x of [...t, ...d]) x.updated ??= new Date(x.date + 'T12:00').getTime() || 1;
  S.trades = t.sort(chrono).reverse(); fillRisk();
  S.days = Object.fromEntries(d.map(x => [x.date, x]));
  S.notes = n.sort(newest);
  S.habits = h.sort(byOrder); S.hlog = Object.fromEntries(l.map(x => [x.date, x]));
  S.ready = true;
}
const newest = (a, b) => (b.updated || 0) - (a.updated || 0);
// The day a session belongs to. NY PM ends after midnight here, so until it is ended (or 12 h old) a running session keeps its own day.
export function sessionDay() {
  const t = ymd(new Date()), y = addDays(t, -1), on = d => d?.live && !d.ended;
  return !on(S.days[t]) && on(S.days[y]) && Date.now() - S.days[y].live < 12 * 36e5 ? y : t;
}
// Note pictures nothing mentions any more (their note was deleted, or they were taken out of it). Runs at start, so undo still finds them.
export async function sweepPics() {
  const old = orphans(await tx('imgs', 'readonly', o => o.getAllKeys()), JSON.stringify([S.notes, S.days, S.trades]), Date.now());
  if (old.length) await tx('imgs', 'readwrite', o => old.forEach(k => o.delete(k)));
}

// Trade + its new/changed charts in one transaction, then removed charts.
export async function saveTrade(t, imgs = [], removed = []) {
  t.updated = Date.now(); t.created ??= t.updated;
  await tx(['trades', 'imgs'], 'readwrite', (ts, is) => {
    for (const im of imgs) if (im.dirty || im.tfDirty) is.put({ id: im.id, data: im.data, tf: im.tf || '', ...(im.orig && { orig: im.orig, strokes: im.strokes, ...(im.crop && { crop: im.crop }) }) });
    for (const k of removed) is.delete(k);
    ts.put(t);
  });
  imgs.forEach(im => (im.dirty = im.tfDirty = false));
  S.trades = S.trades.filter(x => x.id !== t.id).concat(t).sort(chrono).reverse();
  changed();
}
// Many trades at once (bulk edit, CSV import).
export async function saveTrades(list) {
  const now = Date.now();
  for (const t of list) { t.updated = now; t.created ??= now; }
  await tx('trades', 'readwrite', o => list.forEach(t => o.put(t)));
  const ids = new Set(list.map(t => t.id));
  S.trades = S.trades.filter(x => !ids.has(x.id)).concat(list).sort(chrono).reverse();
  changed();
}
// Deletes and returns an undo function that restores trades and charts exactly.
export async function deleteTrades(ids) {
  const ts = S.trades.filter(t => ids.includes(t.id));
  if (!ts.length) return null;
  const imgs = (await Promise.all(ts.flatMap(t => t.imgIds || []).map(getImg))).filter(Boolean);
  await tx(['trades', 'imgs'], 'readwrite', (a, b) => ts.forEach(t => { a.delete(t.id); (t.imgIds || []).forEach(k => b.delete(k)); }));
  S.trades = S.trades.filter(t => !ids.includes(t.id)); changed();
  return async () => {
    await tx(['trades', 'imgs'], 'readwrite', (a, b) => { imgs.forEach(im => b.put(im)); ts.forEach(t => a.put(t)); });
    S.trades = S.trades.concat(ts).sort(chrono).reverse(); changed();
  };
}
export const deleteTrade = id => deleteTrades([id]);
export async function saveDay(date, patch) {
  const d = S.days[date] = { ...(S.days[date] || { date }), ...patch, updated: Date.now() }; // before the write: a second save for the same day builds on this one
  await tx('days', 'readwrite', o => o.put(d));
  changed();
  return d;
}
export async function saveNote(n, keepTime = false) { // keepTime: a folder move or rename isn't an edit
  if (!keepTime || !n.updated) n.updated = Date.now();
  n.created ??= n.updated;
  await tx('notes', 'readwrite', o => o.put(n));
  S.notes = [n, ...S.notes.filter(x => x.id !== n.id)].sort(newest); changed();
}
export async function deleteNote(id) {
  const n = S.notes.find(x => x.id === id);
  await tx('notes', 'readwrite', o => o.delete(id));
  S.notes = S.notes.filter(x => x.id !== id); changed();
  return n ? () => saveNote(n, true) : null;
}

// ---------- habits: what you track (habits), and one record a day with what happened (hlog: v value, skip, mini, note, at) ----------
const byOrder = (a, b) => a.order - b.order || a.created.localeCompare(b.created);
export async function saveHabits(list) {
  for (const h of list) { h.updated = Date.now(); h.order ??= Math.max(-1, ...S.habits.map(x => x.order)) + 1; }
  await tx('habits', 'readwrite', o => list.forEach(h => o.put(h)));
  const ids = new Set(list.map(h => h.id));
  S.habits = S.habits.filter(h => !ids.has(h.id)).concat(list).sort(byOrder); changed();
}
const PARTS = ['v', 'skip', 'mini', 'note', 'at'];
// Change some days in one go. edit(day) gets a copy and changes it; days left empty are removed.
export async function editLog(dates, edit, quiet) {
  const next = dates.map(date => { const L = structuredClone(S.hlog[date] || { date }); for (const p of PARTS) L[p] ??= {}; edit(L); for (const p of PARTS) if (!Object.keys(L[p]).length) delete L[p]; return L; });
  await tx('hlog', 'readwrite', o => next.forEach(L => (Object.keys(L).length > 1 ? o.put(L) : o.delete(L.date))));
  for (const L of next) if (Object.keys(L).length > 1) S.hlog[L.date] = L; else delete S.hlog[L.date];
  if (!quiet) changed();
}
// Removes habits and everything logged for them (or only what was logged). Returns an undo that puts it all back.
export async function wipeHabits(ids, keep = false) {
  const gone = S.habits.filter(h => ids.includes(h.id)), days = Object.values(S.hlog).filter(L => PARTS.some(p => ids.some(id => L[p] && id in L[p]))).map(L => structuredClone(L));
  if (!keep) { await tx('habits', 'readwrite', o => ids.forEach(id => o.delete(id))); S.habits = S.habits.filter(h => !ids.includes(h.id)); }
  await editLog(days.map(L => L.date), L => PARTS.forEach(p => ids.forEach(id => delete L[p][id])));
  return async () => {
    const back = new Map(days.map(L => [L.date, L])); // only these habits' entries: anything logged since stays
    await editLog([...back.keys()], L => PARTS.forEach(p => ids.forEach(id => { const o = back.get(L.date)[p]; if (o && id in o) L[p][id] = o[id]; })), true);
    if (keep) changed(); else await saveHabits(gone);
  };
}

// ---------- backup ----------
export async function exportJSON() {
  const [trades, days, imgs, notes, habits, hlog] = await Promise.all(['trades', 'days', 'imgs', 'notes', 'habits', 'hlog'].map(all));
  download(`terminal-journal-${ymd(new Date())}.json`, JSON.stringify({ app: 'terminal-journal', v: 3, at: new Date().toISOString(), cfg, trades, days, imgs, notes, habits, hlog }), 'application/json');
}
// A trade's charts, as copies: drawing on one mustn't change what is stored until it's saved.
export const loadImgs = async t => (await Promise.all((t.imgIds || []).map(getImg))).filter(Boolean).map(im => ({ ...im }));
const yesNo = v => (v === true ? 'yes' : v === false ? 'no' : '');
export function exportCSV(list = S.trades, name = 'trades') {
  const cols = ['date', 'time', 'timeOut', 'instrument', 'direction', 'session', 'setup', 'grade', 'bias', 'entry', 'stop', 'target', 'exit', 'high', 'low',
    'contracts', 'fees', 'stopPts', 'risk$', 'pnl$', 'R', 'rulesFollowed', 'model', 'mistakes', 'emotions', 'minutes', 'test', 'account',
    'confidence', 'focus', 'setupRating', 'stopHonoured', 'exitedAsPlanned', 'revenge', 'overLimit', 'htf', 'ltf', 'why', 'notes'];
  const q = v => { const s = v == null ? '' : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = list.slice().sort(chrono).map(t => [t.date, t.time, t.timeOut, t.instrument, dirOf(t) > 0 ? 'long' : dirOf(t) < 0 ? 'short' : '',
    t.session, t.setup, t.grade, t.bias, t.entry, t.stop, t.target, t.exit, t.hi, t.lo, t.contracts, t.fees, stopPts(t), round(riskOf(t)), round(usdOf(t)),
    round(rOf(t), 3), t.rules !== false ? 'yes' : 'no', (t.model || []).join(' | '), (t.mistakes || []).join(' | '), (t.emotions || []).join(' | '),
    minutesBetween(t.time, t.timeOut), t.test === 'back' ? 'backtest' : 'live', acctName(t), t.conf, t.focus, t.setupRating,
    yesNo(t.exec?.stop), yesNo(t.exec?.plan), yesNo(t.exec?.revenge), yesNo(t.exec?.limit), t.htf, t.ltf, t.why, t.notes].map(q).join(','));
  download(`terminal-${name}-${ymd(new Date())}.csv`, '﻿' + [cols.join(','), ...rows].join('\n'), 'text/csv');
}
const round = (v, d = 2) => (v == null ? '' : +v.toFixed(d));
export function download(name, data, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// Import validates every record: a backup file is untrusted input.
export async function importJSON(text) {
  let d;
  try { d = JSON.parse(text); } catch { throw new Error('That file is not a valid backup'); }
  if (d?.app !== 'terminal-journal' || !Array.isArray(d.trades)) throw new Error('Not a Terminal journal backup');
  const str = (v, max = 20000) => (typeof v === 'string' ? v.slice(0, max) : '');
  const n = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const r10 = v => (n(v) != null && v >= 1 && v <= 10 ? Math.round(v) : null);
  const yn = v => (v === true || v === false ? v : null);
  const arr = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string').map(x => x.slice(0, 80)).slice(0, 50) : []);
  const isDate = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);
  const trades = d.trades.filter(t => typeof t?.id === 'string' && isDate(t.date)).map(t => ({
    id: t.id.slice(0, 40), date: t.date, time: str(t.time, 5), timeOut: str(t.timeOut, 5), instrument: str(t.instrument, 20),
    session: str(t.session, 20), setup: str(t.setup, 80), grade: str(t.grade, 3), bias: str(t.bias, 10),
    entry: n(t.entry), stop: n(t.stop), target: n(t.target), exit: n(t.exit), hi: n(t.hi), lo: n(t.lo), contracts: n(t.contracts), pv: n(t.pv), fees: n(t.fees),
    risk: n(t.risk), pnl: n(t.pnl), rules: t.rules !== false, model: arr(t.model), mistakes: arr(t.mistakes), emotions: arr(t.emotions),
    notes: str(t.notes), imgIds: arr(t.imgIds), created: n(t.created), updated: n(t.updated),
    conf: r10(t.conf), focus: r10(t.focus), setupRating: r10(t.setupRating), test: t.test === 'back' ? 'back' : 'live',
    exec: { stop: yn(t.exec?.stop), plan: yn(t.exec?.plan), revenge: yn(t.exec?.revenge), limit: yn(t.exec?.limit) },
    acct: str(t.acct, 40), why: str(t.why, 5000), htf: str(t.htf, 10), ltf: str(t.ltf, 10),
  }));
  const dayKeys = ['bias', 'dol', 'levels', 'news', 'plan', 'well', 'improve', 'lesson', 'grade', 'note', 'intention', 'rule', 'avoid'];
  const days = (d.days || []).filter(x => isDate(x?.date)).map(x => ({
    date: x.date, ...Object.fromEntries(dayKeys.map(k => [k, str(x[k])])), routine: arr(x.routine),
    before: n(x.before), after: n(x.after), updated: n(x.updated), live: n(x.live), ended: n(x.ended),
    ready: x.ready && typeof x.ready === 'object' ? Object.fromEntries(READY.filter(k => r10(x.ready[k])).map(k => [k, r10(x.ready[k])])) : undefined,
  }));
  const notes = (d.notes || []).filter(x => typeof x?.id === 'string').map(x => ({
    id: x.id.slice(0, 40), kind: x.kind === 'week' ? 'week' : 'note', title: str(x.title, 200), body: str(x.body, 100000), cat: str(x.cat, 40),
    tags: arr(x.tags), date: isDate(x.date) ? x.date : '', week: isDate(x.week) ? x.week : '', pinned: x.pinned === true,
    best: str(x.best), worst: str(x.worst), patterns: str(x.patterns), focus: str(x.focus), rating: n(x.rating),
    icon: str(x.icon, 16), cover: str(x.cover, 80), coverY: n(x.coverY), wide: x.wide === true, font: ['serif', 'mono'].includes(x.font) ? x.font : '', locked: x.locked === true,
    bg: /^(#[0-9a-f]{6}|[a-z]{2,12})$/i.test(x.bg) ? x.bg : '', created: n(x.created), updated: n(x.updated),
  }));
  const imgs = (d.imgs || []).filter(x => typeof x?.id === 'string' && DATA_URL.test(x.data))
    .map(x => ({ id: x.id.slice(0, 40), data: x.data, tf: str(x.tf, 20), // a drawing comes back editable; the editor checks each shape before drawing it
      ...(DATA_URL.test(x.orig) && Array.isArray(x.strokes) && { orig: x.orig, strokes: x.strokes.slice(0, 5000), ...(x.crop && typeof x.crop === 'object' && { crop: { x: n(x.crop.x), y: n(x.crop.y), w: n(x.crop.w), h: n(x.crop.h) } }) }) }));
  const one = (v, list) => (list.includes(v) ? v : list[0]), within = (v, lo, hi, or) => (n(v) != null ? Math.min(hi, Math.max(lo, v)) : or);
  const habits = (Array.isArray(d.habits) ? d.habits : []).filter(x => typeof x?.id === 'string' && /^[a-z0-9]{1,40}$/i.test(x.id) && isDate(x.created)).slice(0, 500).map((x, i) => ({
    id: x.id, name: str(x.name, 80) || 'Habit', icon: /^([a-z0-9-]{1,40}|e:.{1,12})$/su.test(x.icon) ? x.icon : 'star', color: /^#[0-9a-f]{6}$/i.test(x.color) ? x.color : '#2fe6a0', cat: str(x.cat, 30),
    kind: one(x.kind, ['check', 'count', 'time', 'avoid']), auto: str(x.auto, 12), goal: within(x.goal, 0, 1e6, 1), unit: str(x.unit, 16), step: within(x.step, 0.01, 1e5, 1), freq: one(x.freq, ['daily', 'days', 'trading', 'week', 'every']),
    days: (Array.isArray(x.days) ? x.days : []).filter(v => Number.isInteger(v) && v >= 0 && v < 7), n: Math.round(within(x.n, 1, 60, 1)), part: one(x.part, ['any', 'morning', 'day', 'evening']), time: /^\d\d:\d\d$/.test(x.time) ? x.time : '',
    why: str(x.why, 500), cue: str(x.cue, 300), mini: str(x.mini, 200), w: Math.round(within(x.w, 1, 3, 1)), created: x.created < '2000-01-01' ? '2000-01-01' : x.created, archived: isDate(x.archived) ? x.archived : '',
    paused: (Array.isArray(x.paused) ? x.paused : []).filter(p => Array.isArray(p) && isDate(p[0])).map(p => [p[0], isDate(p[1]) ? p[1] : '']).slice(0, 200), order: n(x.order) ?? i, updated: n(x.updated),
  }));
  const pick = (o, f) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k]) => /^[a-z0-9]{1,40}$/i.test(k)).map(([k, v]) => [k, f(v)]).filter(x => x[1] != null).slice(0, 500));
  const hlog = (Array.isArray(d.hlog) ? d.hlog : []).filter(x => isDate(x?.date)).map(x => { const L = { date: x.date, v: pick(x.v, n), skip: pick(x.skip, v => str(v, 80)), mini: pick(x.mini, v => (v ? 1 : null)), note: pick(x.note, v => str(v, 2000) || null), at: pick(x.at, n) }; for (const p of PARTS) if (!Object.keys(L[p]).length) delete L[p]; return L; }).filter(L => Object.keys(L).length > 1);
  await tx(['trades', 'days', 'notes', 'imgs', 'habits', 'hlog'], 'readwrite', (a, b, c, e, f, g) => {
    trades.forEach(x => a.put(x)); days.forEach(x => b.put(x)); notes.forEach(x => c.put(x)); imgs.forEach(x => e.put(x)); habits.forEach(x => f.put(x)); hlog.forEach(x => g.put(x));
  });
  if (d.cfg && typeof d.cfg === 'object') {
    for (const k of ['setups', 'model', 'mistakes', 'emotions', 'hurt', 'routine', 'intents', 'categories']) if (Array.isArray(d.cfg[k])) cfg[k] = arr(d.cfg[k]);
    for (const k of ['account', 'riskPct', 'maxRiskPct', 'dailyLossR', 'maxTrades', 'riskUsd']) if (n(d.cfg[k]) != null) cfg[k] = n(d.cfg[k]);
    if (cfg.riskUsd == null && n(d.cfg.risk) != null) cfg.riskUsd = n(d.cfg.risk); // v1 backups call it `risk`
    if (typeof d.cfg.name === 'string' && !cfg.name) cfg.name = str(d.cfg.name, 60);
    if (d.cfg.pv && typeof d.cfg.pv === 'object') for (const [k, v] of Object.entries(d.cfg.pv)) if (n(v) > 0) cfg.pv[str(k, 20)] = v;
    if (Array.isArray(d.cfg.props)) for (const p of d.cfg.props) if (typeof p?.id === 'string' && !cfg.props.some(x => x.id === p.id)) cfg.props.push({
      id: p.id.slice(0, 40), name: str(p.name, 60), firm: str(p.firm, 60), phase: str(p.phase, 20), status: str(p.status, 20), start: isDate(p.start) ? p.start : '',
      size: n(p.size), target: n(p.target), dd: n(p.dd), daily: n(p.daily), minDays: n(p.minDays), split: n(p.split), trailing: p.trailing !== false,
      payouts: (Array.isArray(p.payouts) ? p.payouts : []).filter(x => isDate(x?.date) && n(x.amount) != null).map(x => ({ date: x.date, amount: n(x.amount) })),
    });
    const demos = (Array.isArray(d.cfg.demos) ? d.cfg.demos : []).filter(x => typeof x?.id === 'string' && x.id && n(x.size) > 0).map(x => ({ id: x.id.slice(0, 40), name: str(x.name, 60) || 'Backtesting', size: x.size }));
    cfg.demos = [...demos, ...cfg.demos.filter(x => !demos.some(y => y.id === x.id))];
    for (const k of ['min', 'sessions']) if (n(d.cfg.study?.[k]) != null) cfg.study[k] = Math.max(cfg.study[k] || 0, n(d.cfg.study[k]));
    for (const [k, v] of Object.entries(d.cfg.study?.log || {})) if (/^\d{4}-\d\d-\d\d$/.test(k) && v > 0) cfg.study.log = { ...cfg.study.log, [k]: Math.max(cfg.study.log?.[k] || 0, +v) };
    if (!cfg.study.yt) cfg.study.yt = str(d.cfg.study?.yt, 300); // checked again when it is shown
    // How the app looks and what is shown where.
    const word = v => typeof v === 'string' && /^[a-z]{2,12}$/.test(v), hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
    const look = o => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => (['theme', 'cards', 'bg', 'hole', 'flow'].includes(k) ? word(v) : k === 'dim' ? n(v) != null && v >= 0 && v <= 1 : k === 'tune' ? v && typeof v === 'object' && Object.values(v).every(t => t && typeof t === 'object' && Object.values(t).every(x => n(x) != null || hex(x))) : ['accent', 'win', 'loss'].includes(k) ? hex(v) : ['parallax', 'glide', 'trail'].includes(k) && yn(v) != null)));
    const saved = (Array.isArray(d.cfg.look?.saved) ? d.cfg.look.saved : []).map(x => ({ name: str(x?.name, 30), look: { ...DEF.look, saved: undefined, ...look(x?.look) } })).filter(x => x.name).slice(-8);
    cfg.look = { ...cfg.look, ...look(d.cfg.look), ...(saved.length && { saved }) };
    for (const k of ['links', 'labels', 'motion', 'comets']) if (yn(d.cfg.map?.[k]) != null) cfg.map[k] = d.cfg.map[k];
    for (const k of ['fast', 'globe']) if (yn(d.cfg[k]) != null) cfg[k] = d.cfg[k];
    if (['R', '$', '%'].includes(d.cfg.unit)) cfg.unit = d.cfg.unit;
    if (word(d.cfg.noteBg) || hex(d.cfg.noteBg)) cfg.noteBg = d.cfg.noteBg;
    if (word(d.cfg.sound)) cfg.sound = d.cfg.sound;
    if (+d.cfg.feePct >= 0 && str(d.cfg.feePct, 12)) cfg.feePct = str(d.cfg.feePct, 12);
    if (Array.isArray(d.cfg.mailRead)) cfg.mailRead = [...new Set([...cfg.mailRead, ...d.cfg.mailRead.filter(x => typeof x === 'string').map(x => x.slice(0, 80))])].slice(-400);
    if (arr(d.cfg.cols).length) cfg.cols = arr(d.cfg.cols);
    if (Array.isArray(d.cfg.formHide)) cfg.formHide = arr(d.cfg.formHide);
    if (d.cfg.dash && typeof d.cfg.dash === 'object') {
      cfg.dash = { order: dashOrder(arr(d.cfg.dash.order)), hidden: arr(d.cfg.dash.hidden).filter(x => WIDGETS.includes(x)) };
    }
    saveCfg();
  }
  await load(); changed();
  return { trades: trades.length, days: days.length, notes: notes.length, imgs: imgs.length, habits: habits.length };
}

export async function storageInfo() {
  const e = await navigator.storage?.estimate?.();
  const persisted = await navigator.storage?.persisted?.();
  return { used: e?.usage, quota: e?.quota, persisted };
}
