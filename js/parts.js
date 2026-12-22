// Small renderers shared by several pages.
import { rOf, usdOf, outcome, stats, mondayOf, addDays, parseYmd, ymd, daysBetween, hasPlan, hasReview, MARKETS, isOpen, wallTime, partsIn, notePlain } from './core.js';
import { S, cfg } from './db.js';
import { esc, fR, f$, fu, uv, tone, icon, relDay, today, timeIn, countdown } from './ui.js';

// ---------- market clocks (Markets page, MARKET drawer, Start session) ----------
const pad = n => String(n).padStart(2, '0');
const dayIn = (now, tz) => { const p = partsIn(now, tz); return `${p.year}-${pad(p.month)}-${pad(p.day)}`; };
// When the market next closes (if open) or opens (skipping weekends).
export function nextEdge(m, now = new Date()) {
  const day = dayIn(now, m.tz);
  if (isOpen(m, now)) return { open: true, at: wallTime(day, m.close, m.tz) };
  for (let i = 0; i < 8; i++) {
    const d = addDays(day, i), at = wallTime(d, m.open, m.tz), wd = parseYmd(d).getDay();
    if (wd && wd < 6 && at > now) return { open: false, at };
  }
  return { open: false, at: now };
}
export const gmt = () => { const o = -new Date().getTimezoneOffset() / 60; return `GMT${o >= 0 ? '+' : '−'}${Math.abs(o)}`; };
function clockCells(now = new Date()) {
  return [...MARKETS.map(m => { const e = nextEdge(m, now); return { name: m.city, t: timeIn(m.tz, now), open: e.open, sub: `${e.open ? 'Closes' : 'Opens'} in ${countdown(e.at - now)}` }; }),
    { name: 'You · ' + gmt(), t: timeIn(null, now), me: true, sub: now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) }];
}
export const clocks = () => `<div class="clocks">${clockCells().map(c => `<div class="clk-c ${c.open ? 'open' : ''}"><small><i ${c.me ? 'style="background:var(--ac);box-shadow:0 0 8px var(--ac)"' : ''}></i>${esc(c.name)}</small><b>${c.t}</b><span>${c.sub}</span></div>`).join('')}</div>`;
export function tickClocks(root) {
  const cells = clockCells();
  root.querySelectorAll('.clk-c').forEach((el, i) => {
    const c = cells[i]; if (!c) return;
    el.classList.toggle('open', !!c.open); el.querySelector('b').textContent = c.t; el.querySelector('span').textContent = c.sub;
  });
}

const lastSeen = (() => { const p = +localStorage.getItem('lastSeen') || 0; localStorage.setItem('lastSeen', Date.now()); return p; })();
// "Happy Monday, Niko." plus when you were last here: used by Home and the notes map.
export function greet() {
  const d = new Date(), wd = d.toLocaleDateString('en-GB', { weekday: 'long' }), h = d.getHours();
  const name = cfg.name ? `, ${esc(cfg.name.split(' ')[0])}` : '';
  const head = h < 5 ? `Late night${name}.` : `Happy ${wd}${name}.`;
  let sub = 'Welcome. Set your account and risk in your profile, then log your first trade.';
  if (S.trades.length || Object.keys(S.days).length) {
    const days = lastSeen ? daysBetween(ymd(new Date(lastSeen)), today()) : 0;
    sub = !lastSeen ? 'Welcome back.' : days < 1 ? 'You were last here earlier today' : days === 1 ? 'You were last here yesterday' : `You were last here ${days} days ago`;
  }
  return { head, sub };
}

export { hasPlan, hasReview };
// Options for picking a trade's account: Personal, prop accounts, then the backtesting ones.
export function acctOptions(on, props = cfg.props.filter(p => p.status === 'active' || p.id === on)) {
  const o = x => `<option value="${esc(x.id)}" ${x.id === on ? 'selected' : ''}>${esc(x.name || x.firm || 'Account')}</option>`;
  return `<option value="">Personal</option>${props.map(o).join('')}<optgroup label="Backtesting · stays out of your stats">${cfg.demos.map(o).join('')}</optgroup>`;
}
// Stats for each of the `n` weeks (Mon–Sun) up to `end`, oldest first.
export function weekly(ts, n = 8, end = today()) {
  const mon = mondayOf(end);
  return [...Array(n)].map((_, i) => {
    const a = addDays(mon, -7 * (n - 1 - i)), b = addDays(a, 7);
    return { from: a, ...stats(ts.filter(t => t.date >= a && t.date < b)) };
  });
}
const CAT_C = ['var(--violet)', 'var(--blue)', 'var(--amber)', 'var(--pink)', 'var(--cyan)', 'var(--green)', 'var(--orange)'];
export const catColor = (cat, cats) => CAT_C[Math.max(0, cats.indexOf(cat)) % CAT_C.length];
export const firstLine = (s, n = 90) => { const l = String(s || '').trim().split('\n').find(x => x.trim()) || ''; return l.length > n ? l.slice(0, n - 1) + '…' : l; };

export function tradeItem(t, { date = true } = {}) {
  const r = rOf(t), o = outcome(r), v = uv(t);
  const sub = [date && relDay(t.date), t.time, t.instrument, t.session, t.grade && 'Grade ' + t.grade].filter(Boolean).map(esc).join(' · ');
  return `<button class="li" data-act="trade" data-id="${esc(t.id)}">
    <span class="li-ic ${o}">${icon(o === 'win' ? 'up' : o === 'loss' ? 'down' : 'clock', 16, 2)}</span>
    <span class="li-m"><div class="li-t">${esc(t.setup || 'No setup')}</div>
      <div class="li-s">${sub}${t.rules === false ? ' · <span class="dn">rule broken</span>' : ''}${t.imgIds?.length ? ` · ${icon('image', 11)}`.replace('class="i"', 'class="i" style="display:inline;vertical-align:-1px"') : ''}</div></span>
    <span class="li-r"><b class="${tone(v)}">${v == null ? 'open' : fu(v)}</b><small>${cfg.unit === 'R' ? f$(usdOf(t)) : fR(r)}</small></span></button>`;
}

// Everything written in the journal, newest first: day plans, day reviews, notes, weekly reviews.
export function journalFeed() {
  const items = [];
  for (const d of Object.values(S.days)) {
    if (hasPlan(d)) items.push({ kind: 'Plan', ic: 'sun', title: d.plan ? firstLine(d.plan) : `Bias ${d.bias || '—'}${d.dol ? ' · DOL ' + d.dol : ''}`, date: d.date, at: d.updated || 0, act: `data-act="day" data-date="${d.date}"` });
    if (hasReview(d)) items.push({ kind: 'Review', ic: 'moon', title: firstLine(d.lesson || d.well || d.improve || d.note) || `Day graded ${d.grade}`, date: d.date, at: (d.updated || 0) + 1, act: `data-act="day" data-date="${d.date}"` });
  }
  for (const n of S.notes) items.push({
    kind: n.kind === 'week' ? 'Weekly review' : n.cat || 'Note', ic: n.kind === 'week' ? 'calendar' : 'note',
    title: n.title || firstLine(notePlain(n.body)) || 'Untitled', date: n.date || n.week || '', at: n.updated || 0,
    act: n.kind === 'week' ? `data-act="week" data-week="${n.week}"` : `data-act="note" data-id="${esc(n.id)}"`,
  });
  return items.sort((a, b) => b.at - a.at);
}
export const feedItem = it => `<button class="li" ${it.act}><span class="li-ic">${icon(it.ic, 16)}</span>
  <span class="li-m"><div class="li-t">${esc(it.title)}</div><div class="li-s">${esc(it.kind)}${it.date ? ' · ' + esc(relDay(it.date)) : ''}</div></span></button>`;
