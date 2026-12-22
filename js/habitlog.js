// Doing a habit: checking it off, counting, timing, skipping; the reminders and the small celebrations that go with it.
import { S, cfg, editLog, saveHabits, onChange } from './db.js';
import { tracker, autoFrom, AUTO, MILES } from './habitcore.js';
import { $, esc, icon, toast, today, nowHM, plural } from './ui.js';
import { hico } from './habiticons.js';

// ---------- the numbers, worked out once per change ----------
let T = null, made = '';
onChange(() => { T = null; });
addEventListener('cfg', () => { T = null; });
export function track() {
  const k = `${today()}|${cfg.study.log?.[today()] || 0}|${cfg.maxTrades}|${cfg.dailyLossR}`; // these change without a record being saved
  if (!T || made !== k) { made = k; T = tracker({ habits: S.habits, log: S.hlog, today: today(), auto: autoFrom({ trades: S.trades, days: S.days, study: cfg.study.log, maxTrades: cfg.maxTrades, dailyLossR: cfg.dailyLossR, checklist: cfg.routine.length }) }); }
  return T;
}
// What habits are worth in XP. Automatic ones don't count here: the journal already pays for those.
export function habitXp() {
  const T = track(); if (T.xp) return T.xp;
  const own = T.habits.filter(h => !h.auto), p = own.length ? T.perfect(T.first) : { n: 0, best: 0 };
  return (T.xp = { done: own.reduce((s, h) => s + (h.kind === 'avoid' ? 0 : T.total(h)), 0), perfect: p.n, perfectRun: p.best, best: Math.max(0, ...own.map(h => { const s = T.streak(h); return s.unit === 'week' ? s.best * 7 : s.best; })) });
}
export const habitOf = id => S.habits.find(h => h.id === id);
const r2 = v => Math.round(v * 100) / 100;
export const fV = v => (v == null ? '0' : r2(v).toLocaleString('en-US'));
export const mins = m => (m >= 60 ? `${Math.floor(m / 60)} h${Math.round(m % 60) ? ` ${Math.round(m % 60)} min` : ''}` : m && m < 1 ? `${Math.round(m * 60)} s` : `${Math.round(m)} min`);
export const amount = (h, v) => (h.kind === 'time' ? mins(v || 0) : `${fV(v)}${h.unit ? ' ' + h.unit : ''}`);

// ---------- changing a day ----------
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Everything that changes a day goes through here, so finishing always feels the same wherever it was tapped.
async function change(h, d, edit, el) {
  if (d > today()) return toast('That day hasn’t happened yet');
  const at = el?.getBoundingClientRect(), a = track(), was = a.state(h, d).s, full = a.day(d).perfect, run = a.streak(h).cur;
  if (d < h.created) await saveHabits([{ ...h, created: d }]); // filled in further back: it counts from there
  await editLog([d], edit);
  const n = habitOf(h.id), b = track(), now = b.state(n, d).s, s = b.streak(n);
  if (now === was || !(now === 'done' || now === 'extra')) return;
  navigator.vibrate?.(12);
  if (at) burst(at.left + at.width / 2, at.top + at.height / 2, n.color);
  if (b.day(d).perfect && !full && d === today() && b.day(d).n > 1) setTimeout(() => perfectDay(b), 350);
  else if (s.cur > run && MILES.includes(s.cur)) setTimeout(() => mile(n, s), 250);
}
const id = h => h.id;
export function setVal(h, d, v, el) {
  if (h.auto) return toast(`${AUTO[h.auto]}: your journal fills this one in`);
  return change(h, d, L => { if (v == null) { delete L.v[id(h)]; delete L.at[id(h)]; } else { L.v[id(h)] = Math.max(0, r2(v)); L.at[id(h)] = Date.now(); } delete L.skip[id(h)]; delete L.mini[id(h)]; }, el);
}
const val = (h, d) => S.hlog[d]?.v?.[h.id];
export const bump = (h, d, n, el) => setVal(h, d, Math.max(0, (val(h, d) || 0) + n) || (h.kind === 'avoid' ? null : 0) || (n < 0 ? null : 0), el);
// The big button: done or not. For a count it fills the goal, for something to avoid it says "clean today".
export const toggle = (h, d, el) => {
  const on = ['done', 'extra'].includes(track().state(h, d).s);
  if (h.kind === 'avoid') return setVal(h, d, val(h, d) == null ? 0 : null, el);
  return setVal(h, d, on ? null : h.goal || 1, el);
};
export const skip = (h, d, why) => change(h, d, L => { if (why == null) delete L.skip[h.id]; else L.skip[h.id] = why; });
export const mini = (h, d, el) => change(h, d, L => { if (L.mini[h.id]) delete L.mini[h.id]; else { L.mini[h.id] = 1; delete L.skip[h.id]; } }, el);
export const note = (h, d, text) => editLog([d], L => { if (text.trim()) L.note[h.id] = text.trim().slice(0, 2000); else delete L.note[h.id]; });

// ---------- timer: one at a time, and it keeps running if the app is closed ----------
export const timer = () => { try { const t = JSON.parse(localStorage.getItem('htimer')); return t && habitOf(t.id) ? t : null; } catch { return null; } };
export const ran = t => (t.base || 0) + (Date.now() - t.at) / 6e4; // minutes, with what was already logged that day
export async function startTimer(h, d = today()) {
  if (timer()) await stopTimer();
  localStorage.setItem('htimer', JSON.stringify({ id: h.id, d, at: Date.now(), base: val(h, d) || 0 }));
  dispatchEvent(new Event('htimer'));
}
export async function stopTimer(el) {
  const t = timer(); if (!t) return;
  localStorage.removeItem('htimer');
  const m = Math.min(ran(t), (t.base || 0) + 720); // forgotten overnight: 12 hours at most
  if (m - (t.base || 0) >= 0.05) await setVal(habitOf(t.id), t.d, m, el);
  dispatchEvent(new Event('htimer'));
}

// ---------- reminders, while the app is open or in the background ----------
export const canNotify = () => 'Notification' in window && Notification.permission === 'granted';
export async function notify(title, body) {
  if (!canNotify() || document.visibilityState === 'visible') return;
  const o = { body, icon: 'icon-192.png', tag: 'habit' }, r = await navigator.serviceWorker?.getRegistration?.();
  try { if (r) await r.showNotification(title, o); else new Notification(title, o); } catch { /* the browser said no */ }
}
let checked = '';
export function habitTick() { // called every second
  const t = timer(), h = t && habitOf(t.id);
  if (h && (t.base || 0) < h.goal && ran(t) >= h.goal) { stopTimer(); toast(`${h.name}: ${mins(h.goal)} done`); notify(h.name, `${mins(h.goal)} done.`); }
  const now = nowHM(); if (checked === now) return; checked = now;
  const td = today(), key = localStorage.getItem('hrem')?.split('|') || [], told = new Set(key[0] === td ? key.slice(1) : []);
  const late = m => { const [a, b] = m.split(':'), [c, e] = now.split(':'); return c * 60 + +e - (a * 60 + +b); };
  for (const h of S.habits) {
    if (!h.time || told.has(h.id) || late(h.time) < 0 || late(h.time) > 45 || !['open', 'free'].includes(track().state(h, td).s) || (h.freq === 'week' && weekDone(h))) continue;
    told.add(h.id); localStorage.setItem('hrem', [td, ...told].join('|'));
    toast(`${h.time} · ${h.name}`, h.auto ? {} : { action: h.kind === 'time' ? 'Start' : 'Done', onAction: () => (track().state(habitOf(h.id) || h, td).s === 'done' ? 0 : h.kind === 'time' ? startTimer(h) : toggle(h, td)) }); // done elsewhere meanwhile: don't untick it
    notify(h.name, h.cue || h.why || 'Time for it.');
  }
}
export const weekDone = (h, d = today()) => { const w = track().week(h, d); return w.done >= w.quota; };

// ---------- celebrations ----------
export function burst(x, y, color, n = 26, power = 1) {
  if (calm() || !x) return;
  const c = document.createElement('canvas'), R = 190 * power, k = devicePixelRatio || 1; c.className = 'hx-burst'; c.width = c.height = R * 2 * k;
  c.style.cssText = `left:${x - R}px;top:${y - R}px;width:${R * 2}px;height:${R * 2}px`; document.body.append(c);
  const g = c.getContext('2d'), t0 = performance.now(), ps = [...Array(n)].map((_, i) => { const a = (i / n) * 6.283 + Math.random() * 0.5, v = (0.35 + Math.random() * 0.65) * R; return { a, v, s: 1 + Math.random() * 2.6, w: Math.random() < 0.3 }; });
  g.scale(k, k); g.globalCompositeOperation = 'lighter';
  const f = now => {
    const t = (now - t0) / (720 + 380 * power); if (t >= 1) return c.remove();
    const e = 1 - (1 - t) ** 3; g.clearRect(0, 0, R * 2, R * 2);
    g.globalAlpha = (1 - t) ** 2 * 0.8; g.strokeStyle = color; g.lineWidth = 2.5 * (1 - t); g.beginPath(); g.arc(R, R, 16 + e * R * 0.42, 0, 7); g.stroke();
    for (const p of ps) { g.globalAlpha = (1 - t) ** 1.4; g.fillStyle = p.w ? '#fff' : color; g.beginPath(); g.arc(R + Math.cos(p.a) * p.v * e, R + Math.sin(p.a) * p.v * e + 26 * t * t, p.s * (1 - t * 0.6), 0, 7); g.fill(); }
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
}
function show(html, color, ms = 3400) {
  $('.hx-win')?.remove();
  const el = document.createElement('div'); el.className = 'hx-win'; el.style.setProperty('--c', color); el.setAttribute('role', 'status'); el.innerHTML = html;
  const bye = () => { el.classList.add('bye'); setTimeout(() => el.remove(), 350); };
  el.onclick = bye; document.body.append(el); setTimeout(bye, ms);
  burst(innerWidth / 2, innerHeight / 2 - 40, color, 70, 1.9);
}
function perfectDay(b) {
  const p = b.perfect(b.first), n = b.day(today()).n;
  show(`<span class="hx-win-i">${hico('sparkles', 44, 1.4)}</span><b>Perfect day</b><p>${n} of ${n} done${p.cur > 1 ? ` · ${p.cur} perfect days in a row` : ''}</p>`, 'var(--ac)');
}
const mile = (h, s) => show(`<span class="hx-win-i">${hico(h.icon, 44, 1.4)}</span><b>${plural(s.cur, s.unit)} in a row</b><p>${esc(h.name)}${h.kind === 'avoid' ? ', kept clean' : ''}${s.cur === s.best && s.runs.length > 1 ? ' · your longest yet' : ''}</p>`, h.color);
