// Small renderers shared by several pages.
import { rOf, usdOf, outcome, stats, mondayOf, addDays } from './core.js';
import { S, cfg } from './db.js';
import { esc, fR, f$, tone, icon, relDay, today } from './ui.js';

const lastSeen = (() => { const p = +localStorage.getItem('lastSeen') || 0; localStorage.setItem('lastSeen', Date.now()); return p; })();
// "Happy Monday, Niko." plus when you were last here: used by Home and the notes map.
export function greet() {
  const d = new Date(), wd = d.toLocaleDateString('en-GB', { weekday: 'long' }), h = d.getHours();
  const name = cfg.name ? `, ${esc(cfg.name.split(' ')[0])}` : '';
  const head = h < 5 ? `Late night${name}.` : `Happy ${wd}${name}.`;
  let sub = 'Welcome. Set your account and risk in your profile, then log your first trade.';
  if (S.trades.length || Object.keys(S.days).length) {
    const days = lastSeen ? Math.floor((Date.now() - lastSeen) / 864e5) : 0;
    sub = !lastSeen ? 'Welcome back.' : days < 1 ? 'You were last here earlier today' : days === 1 ? 'You were last here yesterday' : `You were last here ${days} days ago`;
  }
  return { head, sub };
}

export const hasPlan = d => !!(d && (d.bias || d.dol || d.levels || d.news || d.plan || d.routine?.length));
export const hasReview = d => !!(d && (d.well || d.improve || d.lesson || d.note || d.grade));
// Stats for each of the last `n` weeks (Mon–Sun), oldest first.
export function weekly(ts, n = 8) {
  const mon = mondayOf(today());
  return [...Array(n)].map((_, i) => {
    const a = addDays(mon, -7 * (n - 1 - i)), b = addDays(a, 7);
    return { from: a, ...stats(ts.filter(t => t.date >= a && t.date < b)) };
  });
}
const CAT_C = ['var(--violet)', 'var(--blue)', 'var(--amber)', 'var(--pink)', 'var(--cyan)', 'var(--green)', 'var(--orange)'];
export const catColor = (cat, cats) => CAT_C[Math.max(0, cats.indexOf(cat)) % CAT_C.length];
export const firstLine = (s, n = 90) => { const l = String(s || '').trim().split('\n').find(x => x.trim()) || ''; return l.length > n ? l.slice(0, n - 1) + '…' : l; };

export function tradeItem(t, { date = true } = {}) {
  const r = rOf(t), o = outcome(r);
  const sub = [date && relDay(t.date), t.time, t.instrument, t.session, t.grade && 'Grade ' + t.grade].filter(Boolean).map(esc).join(' · ');
  return `<button class="li" data-act="trade" data-id="${esc(t.id)}">
    <span class="li-ic ${o}">${icon(o === 'win' ? 'up' : o === 'loss' ? 'down' : 'clock', 16, 2)}</span>
    <span class="li-m"><div class="li-t">${esc(t.setup || 'No setup')}</div>
      <div class="li-s">${sub}${t.rules === false ? ' · <span class="dn">rule broken</span>' : ''}${t.imgIds?.length ? ` · ${icon('image', 11)}`.replace('class="i"', 'class="i" style="display:inline;vertical-align:-1px"') : ''}</div></span>
    <span class="li-r"><b class="${tone(r)}">${r == null ? 'open' : fR(r)}</b><small>${f$(usdOf(t))}</small></span></button>`;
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
    title: n.title || firstLine(n.body) || 'Untitled', date: n.date || n.week || '', at: n.updated || 0,
    act: n.kind === 'week' ? `data-act="week" data-week="${n.week}"` : `data-act="note" data-id="${esc(n.id)}"`,
  });
  return items.sort((a, b) => b.at - a.at);
}
export const feedItem = it => `<button class="li" ${it.act}><span class="li-ic">${icon(it.ic, 16)}</span>
  <span class="li-m"><div class="li-t">${esc(it.title)}</div><div class="li-s">${esc(it.kind)}${it.date ? ' · ' + esc(relDay(it.date)) : ''}</div></span></button>`;
