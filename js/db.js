// IndexedDB storage + in-memory state. Everything lives on this device only.
import { chrono, rOf, usdOf, riskOf, dirOf, stopPts, minutesBetween, ymd } from './core.js';

// ---------- settings (small, sync access → localStorage) ----------
const DEF = {
  name: '', account: null, riskPct: 1, maxRiskPct: 2, dailyLossR: 2, maxTrades: 3, riskUsd: null,
  pv: { NQ: 20, MNQ: 2, USTEC: 1 },
  setups: ['Sweep → MSS → FVG', 'OB retest', 'Judas swing', 'Silver Bullet'],
  model: ['Liquidity sweep', 'MSS', 'FVG', 'Order block', 'Premium / discount', 'Killzone timing', 'HTF bias aligned', 'SMT divergence'],
  mistakes: ['FOMO', 'Moved stop', 'Oversized', 'Revenge trade', 'Early exit', 'Late entry', 'No setup', 'Overtrading', 'Ignored news'],
  emotions: ['Calm', 'Confident', 'Patient', 'Anxious', 'Impatient', 'Greedy', 'Fearful', 'Tilted'],
  routine: ['Slept well', 'Checked news calendar', 'Marked HTF levels', 'Defined daily bias', 'Set max loss'],
  categories: ['Playbook', 'Psychology', 'Ideas', 'Market notes'],
  map: { links: true, labels: true, motion: true, comets: true },
};
export const cfg = (() => {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem('cfg') || '{}') || {}; } catch { /* corrupt → defaults */ }
  const c = { ...structuredClone(DEF), ...raw, pv: { ...DEF.pv, ...(raw.pv || {}) }, map: { ...DEF.map, ...(raw.map || {}) } };
  if (raw.risk != null && c.riskUsd == null) c.riskUsd = raw.risk; // v1 stored a default risk $ as `risk`
  delete c.risk;
  return c;
})();
export const saveCfg = () => localStorage.setItem('cfg', JSON.stringify(cfg));
export const instruments = () => Object.keys(cfg.pv);

// ---------- IndexedDB ----------
let dbp;
const open = () => (dbp ??= new Promise((res, rej) => {
  const r = indexedDB.open('terminal-journal', 2);
  r.onupgradeneeded = () => {
    const d = r.result;
    for (const [s, k] of [['trades', 'id'], ['days', 'date'], ['imgs', 'id'], ['notes', 'id']])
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
export const getImg = id => tx('imgs', 'readonly', o => o.get(id));

// ---------- state ----------
export const S = { trades: [], days: {}, notes: [], ready: false };
const listeners = new Set();
export const onChange = f => (listeners.add(f), () => listeners.delete(f));
const changed = () => listeners.forEach(f => f());

export async function load() {
  const [t, d, n] = await Promise.all([all('trades'), all('days'), all('notes')]);
  // v1 saved no timestamps: date old records by their own day, so forms open them as saved and feeds date them right
  for (const x of [...t, ...d]) x.updated ??= new Date(x.date + 'T12:00').getTime() || 1;
  S.trades = t.sort(chrono).reverse();
  S.days = Object.fromEntries(d.map(x => [x.date, x]));
  S.notes = n.sort((a, b) => (b.updated || 0) - (a.updated || 0));
  S.ready = true;
}

// Trade + its new/changed charts in one transaction, then removed charts.
export async function saveTrade(t, imgs = [], removed = []) {
  t.updated = Date.now(); t.created ??= t.updated;
  await tx(['trades', 'imgs'], 'readwrite', (ts, is) => {
    for (const im of imgs) if (im.dirty) is.put({ id: im.id, data: im.data, tf: im.tf || '' });
    for (const im of imgs) if (!im.dirty && im.tfDirty) is.put({ id: im.id, data: im.data, tf: im.tf || '' });
    for (const k of removed) is.delete(k);
    ts.put(t);
  });
  imgs.forEach(im => (im.dirty = im.tfDirty = false));
  S.trades = S.trades.filter(x => x.id !== t.id).concat(t).sort(chrono).reverse();
  changed();
}
// Deletes and returns an undo function that restores trade and charts exactly.
export async function deleteTrade(id) {
  const t = S.trades.find(x => x.id === id);
  if (!t) return null;
  const imgs = (await Promise.all((t.imgIds || []).map(getImg))).filter(Boolean);
  await tx(['trades', 'imgs'], 'readwrite', (ts, is) => { ts.delete(id); (t.imgIds || []).forEach(k => is.delete(k)); });
  S.trades = S.trades.filter(x => x.id !== id); changed();
  return async () => {
    await tx(['trades', 'imgs'], 'readwrite', (ts, is) => { imgs.forEach(im => is.put(im)); ts.put(t); });
    S.trades = S.trades.concat(t).sort(chrono).reverse(); changed();
  };
}
export async function saveDay(date, patch) {
  const d = { ...(S.days[date] || { date }), ...patch, updated: Date.now() };
  await tx('days', 'readwrite', o => o.put(d));
  S.days[date] = d; changed();
  return d;
}
export async function saveNote(n) {
  n.updated = Date.now(); n.created ??= n.updated;
  await tx('notes', 'readwrite', o => o.put(n));
  S.notes = [n, ...S.notes.filter(x => x.id !== n.id)]; changed();
}
export async function deleteNote(id) {
  const n = S.notes.find(x => x.id === id);
  await tx('notes', 'readwrite', o => o.delete(id));
  S.notes = S.notes.filter(x => x.id !== id); changed();
  return n ? () => saveNote(n) : null;
}

// ---------- backup ----------
export async function exportJSON() {
  const [trades, days, imgs, notes] = await Promise.all([all('trades'), all('days'), all('imgs'), all('notes')]);
  download(`terminal-journal-${ymd(new Date())}.json`, JSON.stringify({ app: 'terminal-journal', v: 2, at: new Date().toISOString(), cfg, trades, days, imgs, notes }), 'application/json');
}
export function exportCSV() {
  const cols = ['date', 'time', 'timeOut', 'instrument', 'direction', 'session', 'setup', 'grade', 'bias', 'entry', 'stop', 'target', 'exit',
    'contracts', 'fees', 'stopPts', 'risk$', 'pnl$', 'R', 'rulesFollowed', 'model', 'mistakes', 'emotions', 'minutes', 'notes'];
  const q = v => { const s = v == null ? '' : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = S.trades.slice().reverse().map(t => [t.date, t.time, t.timeOut, t.instrument, dirOf(t) > 0 ? 'long' : dirOf(t) < 0 ? 'short' : '',
    t.session, t.setup, t.grade, t.bias, t.entry, t.stop, t.target, t.exit, t.contracts, t.fees, stopPts(t), round(riskOf(t)), round(usdOf(t)),
    round(rOf(t), 3), t.rules !== false ? 'yes' : 'no', (t.model || []).join(' | '), (t.mistakes || []).join(' | '), (t.emotions || []).join(' | '),
    minutesBetween(t.time, t.timeOut), t.notes].map(q).join(','));
  download(`terminal-trades-${ymd(new Date())}.csv`, '﻿' + [cols.join(','), ...rows].join('\n'), 'text/csv');
}
const round = (v, d = 2) => (v == null ? '' : +v.toFixed(d));
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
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
  const arr = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string').map(x => x.slice(0, 80)).slice(0, 50) : []);
  const isDate = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);
  const trades = d.trades.filter(t => typeof t?.id === 'string' && isDate(t.date)).map(t => ({
    id: t.id.slice(0, 40), date: t.date, time: str(t.time, 5), timeOut: str(t.timeOut, 5), instrument: str(t.instrument, 20),
    session: str(t.session, 20), setup: str(t.setup, 80), grade: str(t.grade, 3), bias: str(t.bias, 10),
    entry: n(t.entry), stop: n(t.stop), target: n(t.target), exit: n(t.exit), contracts: n(t.contracts), pv: n(t.pv), fees: n(t.fees),
    risk: n(t.risk), pnl: n(t.pnl), rules: t.rules !== false, model: arr(t.model), mistakes: arr(t.mistakes), emotions: arr(t.emotions),
    notes: str(t.notes), imgIds: arr(t.imgIds), created: n(t.created), updated: n(t.updated),
  }));
  const dayKeys = ['bias', 'dol', 'levels', 'news', 'plan', 'well', 'improve', 'lesson', 'grade', 'note'];
  const days = (d.days || []).filter(x => isDate(x?.date)).map(x => ({
    date: x.date, ...Object.fromEntries(dayKeys.map(k => [k, str(x[k])])), routine: arr(x.routine),
    before: n(x.before), after: n(x.after), updated: n(x.updated),
  }));
  const notes = (d.notes || []).filter(x => typeof x?.id === 'string').map(x => ({
    id: x.id.slice(0, 40), kind: x.kind === 'week' ? 'week' : 'note', title: str(x.title, 200), body: str(x.body, 100000), cat: str(x.cat, 40),
    tags: arr(x.tags), date: isDate(x.date) ? x.date : '', week: isDate(x.week) ? x.week : '',
    best: str(x.best), worst: str(x.worst), patterns: str(x.patterns), focus: str(x.focus), rating: n(x.rating),
    created: n(x.created), updated: n(x.updated),
  }));
  const imgs = (d.imgs || []).filter(x => typeof x?.id === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(x.data))
    .map(x => ({ id: x.id.slice(0, 40), data: x.data, tf: str(x.tf, 20) }));
  await tx(['trades', 'days', 'notes', 'imgs'], 'readwrite', (a, b, c, e) => {
    trades.forEach(x => a.put(x)); days.forEach(x => b.put(x)); notes.forEach(x => c.put(x)); imgs.forEach(x => e.put(x));
  });
  if (d.cfg && typeof d.cfg === 'object') {
    for (const k of ['setups', 'model', 'mistakes', 'emotions', 'routine', 'categories']) if (Array.isArray(d.cfg[k])) cfg[k] = arr(d.cfg[k]);
    for (const k of ['account', 'riskPct', 'maxRiskPct', 'dailyLossR', 'maxTrades', 'riskUsd']) if (n(d.cfg[k]) != null) cfg[k] = n(d.cfg[k]);
    if (cfg.riskUsd == null && n(d.cfg.risk) != null) cfg.riskUsd = n(d.cfg.risk); // v1 backups call it `risk`
    if (typeof d.cfg.name === 'string' && !cfg.name) cfg.name = str(d.cfg.name, 60);
    if (d.cfg.pv && typeof d.cfg.pv === 'object') for (const [k, v] of Object.entries(d.cfg.pv)) if (n(v) > 0) cfg.pv[str(k, 20)] = v;
    saveCfg();
  }
  await load(); changed();
  return { trades: trades.length, days: days.length, notes: notes.length, imgs: imgs.length };
}

export async function storageInfo() {
  const e = await navigator.storage?.estimate?.();
  const persisted = await navigator.storage?.persisted?.();
  return { used: e?.usage, quota: e?.quota, persisted };
}
