// Command palette (Ctrl K, /, or any search button): jump to a trade, note or journal day, or run a command.
import { rOf, mondayOf } from './core.js';
import { S } from './db.js';
import { $, $$, esc, icon, fR, tone, pushLayer, closeLayer, relDay, dateLabel, today } from './ui.js';
import { hasPlan, hasReview, firstLine } from './parts.js';

const commands = act => [
  { ic: 'plus', t: 'New trade', k: 'N', run: () => act('new-trade') },
  { ic: 'note', t: 'New note', run: () => act('new-note') },
  { ic: 'sun', t: 'Today’s journal', s: 'Plan before, review after', run: () => act('day') },
  { ic: 'calendar', t: 'Weekly review', s: 'This week', run: () => act('week', { week: mondayOf(today()) }) },
  { ic: 'home', t: 'Home', k: '1', run: () => act('go', { path: 'home' }) },
  { ic: 'journal', t: 'Journal', k: '2', run: () => act('go', { path: 'journal' }) },
  { ic: 'trades', t: 'Trades', k: '3', run: () => act('go', { path: 'trades' }) },
  { ic: 'stats', t: 'Stats', k: '4', run: () => act('go', { path: 'stats' }) },
  { ic: 'map', t: 'Notes map', k: '5', run: () => act('go', { path: 'map' }) },
  { ic: 'book', t: 'All notes', run: () => act('go', { path: 'journal/notes' }) },
  { ic: 'user', t: 'Profile and settings', s: 'Account, risk, instruments, lists', run: () => act('profile') },
  { ic: 'download', t: 'Back up journal', s: 'Download a .json file', run: () => act('backup') },
  { ic: 'download', t: 'Export trades to CSV', run: () => act('csv') },
];

function records(act) {
  const out = [];
  for (const t of S.trades) {
    const r = rOf(t);
    out.push({ g: 'Trades', ic: 'trades', t: t.setup || 'Trade', s: [relDay(t.date), t.time, t.instrument, t.session].filter(Boolean).join(' · '),
      r: `<b class="mono ${tone(r)}" style="font-size:12px">${r == null ? 'open' : fR(r)}</b>`,
      hay: [t.instrument, t.session, t.notes, t.date, dateLabel(t.date), t.grade, ...(t.mistakes || []), ...(t.model || []), ...(t.emotions || [])].join(' '),
      at: t.updated || 0, run: () => act('trade', { id: t.id }) });
  }
  for (const n of S.notes) out.push(n.kind === 'week'
    ? { g: 'Weekly reviews', ic: 'calendar', t: n.title || 'Week', s: n.focus ? 'Focus: ' + n.focus : '', hay: [n.best, n.worst, n.patterns].join(' '), at: n.updated || 0, run: () => act('week', { week: n.week }) }
    : { g: 'Notes', ic: 'note', t: n.title || firstLine(n.body, 60) || 'Untitled', s: [n.cat, ...(n.tags || []).map(x => '#' + x)].filter(Boolean).join(' · '), hay: n.body, at: n.updated || 0, run: () => act('note', { id: n.id }) });
  for (const d of Object.values(S.days).sort((a, b) => b.date.localeCompare(a.date))) if (hasPlan(d) || hasReview(d)) out.push({
    g: 'Journal days', ic: 'journal', t: dateLabel(d.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
    s: firstLine(d.lesson || d.plan || d.well || d.improve || d.note || (d.bias ? 'Bias ' + d.bias : ''), 80),
    hay: [d.date, d.bias, d.dol, d.levels, d.news, d.plan, d.well, d.improve, d.lesson, d.note].join(' '), at: d.updated || 0, run: () => act('day', { date: d.date }) });
  return out;
}

export function openPalette(act) {
  const L = pushLayer(`<div class="scrim" data-close></div><div class="pal" role="dialog" aria-label="Search">
    <div class="pal-i">${icon('search', 18)}<input id="pq" placeholder="Search trades, notes, days, or a command…" autocomplete="off" spellcheck="false" enterkeyhint="go" aria-label="Search">
      <kbd class="only-d">Esc</kbd></div><div class="pal-r" role="listbox" id="pr"></div>
    <div class="pal-f"><span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Ctrl K</kbd> toggle</span></div></div>`, { cls: 'pal-l' });
  const inp = $('#pq', L.el), box = $('#pr', L.el), cmds = commands(act), recs = records(act);
  let flat = [], sel = 0;
  const mark = () => $$('.pal-o', box).forEach((b, i) => { b.classList.toggle('on', i === sel); b.setAttribute('aria-selected', i === sel); if (i === sel) b.scrollIntoView({ block: 'nearest' }); });
  const draw = () => {
    const words = inp.value.toLowerCase().split(/\s+/).filter(Boolean);
    const hit = it => words.every(w => `${it.t} ${it.s || ''} ${it.hay || ''}`.toLowerCase().includes(w));
    const re = words.length && new RegExp(`(${words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'ig');
    const hl = s => (re ? s.split(re).map((p, i) => (i % 2 ? `<mark>${esc(p)}</mark>` : esc(p))).join('') : esc(s));
    const groups = [];
    if (!words.length) {
      groups.push(['Recent', recs.slice().sort((a, b) => b.at - a.at).slice(0, 4)], ['Commands', cmds]);
    } else {
      groups.push(['Commands', cmds.filter(c => words.every(w => `${c.t} ${c.s || ''}`.toLowerCase().includes(w))).slice(0, 4)]);
      const found = recs.filter(hit);
      for (const g of ['Trades', 'Notes', 'Journal days', 'Weekly reviews']) groups.push([g, found.filter(r => r.g === g).slice(0, 6)]);
    }
    flat = [];
    box.innerHTML = groups.filter(([, its]) => its.length).map(([g, its]) => `<div class="pal-g">${g}</div>` + its.map(it => {
      flat.push(it);
      return `<button class="pal-o" role="option" data-i="${flat.length - 1}"><span class="li-ic">${icon(it.ic, 15)}</span>
        <span class="li-m"><div class="li-t">${hl(it.t)}</div>${it.s ? `<div class="li-s">${hl(it.s)}</div>` : ''}</span>${it.r || (it.k ? `<kbd>${it.k}</kbd>` : '')}</button>`;
    }).join('')).join('') || `<p class="empty" style="padding:18px 12px">Nothing matches “${esc(inp.value)}”.</p>`;
    sel = 0; mark();
  };
  const run = async i => { const it = flat[i]; if (!it) return; await closeLayer(); it.run(); };
  inp.oninput = draw;
  inp.onkeydown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (flat.length) { sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + flat.length) % flat.length; mark(); } }
    if (e.key === 'Enter') { e.preventDefault(); run(sel); }
  };
  box.onpointermove = e => { const b = e.target.closest('.pal-o'); if (b && +b.dataset.i !== sel) { sel = +b.dataset.i; mark(); } };
  box.onclick = e => { const b = e.target.closest('.pal-o'); if (b) run(+b.dataset.i); };
  draw();
  inp.focus();
}
