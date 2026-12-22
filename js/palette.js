// Command palette (Ctrl K, /, or any search button): jump to a trade, note or journal day, or run a command.
import { mondayOf, notePlain } from './core.js';
import { S } from './db.js';
import { $, $$, esc, icon, fu, uv, tone, pushLayer, closeLayer, relDay, dateLabel, today } from './ui.js';
import { hasPlan, hasReview, firstLine } from './parts.js';

const go = (act, path) => () => act('go', { path });
const commands = act => [
  { ic: 'plus', t: 'Log a trade', k: 'N', run: () => act('new-trade') },
  { ic: 'note', t: 'New note', run: () => act('new-note') },
  { ic: 'book', t: 'Notes', s: 'Your notes workspace', run: () => act('notes') },
  { ic: 'sun', t: 'Today’s journal', s: 'Plan before, review after', run: () => act('day') },
  { ic: 'calendar', t: 'Weekly review', s: 'This week', run: () => act('week', { week: mondayOf(today()) }) },
  { ic: 'share', t: 'Share this week', s: 'A card with your week’s numbers', run: () => act('share-week') },
  { ic: 'home', t: 'Dashboard', k: '1', run: go(act, 'home') },
  { ic: 'play', t: 'Start session', s: 'Readiness, checklist, game plan', k: '2', run: go(act, 'session') },
  { ic: 'journal', t: 'Journal', k: '3', run: go(act, 'journal') },
  { ic: 'trades', t: 'My trades', s: 'List, days, months, highlights', k: '4', run: go(act, 'trades') },
  { ic: 'stats', t: 'Analytics', s: 'Overview, setups, edge, mind, breakdowns, report', k: '5', run: go(act, 'stats') },
  { ic: 'target', t: 'Exits', s: 'What other targets and stops would have made', run: go(act, 'stats/exits') },
  { ic: 'layers', t: 'What if', s: 'Your own trades again, with extra rules on', run: go(act, 'stats/whatif') },
  { ic: 'globe', t: 'Markets', s: 'Charts, sessions, news, calendar', k: '6', run: go(act, 'markets') },
  { ic: 'building', t: 'Prop desk', s: 'Evaluations, funded accounts, payouts', k: '7', run: go(act, 'prop') },
  { ic: 'book', t: 'Study room', s: 'Notes, focus timer, sounds', k: '8', run: go(act, 'study') },
  { ic: 'map', t: 'Notes map', k: '9', run: go(act, 'map') },
  { ic: 'flask', t: 'Backtest', s: 'Demo accounts, kept out of your live stats', k: '0', run: go(act, 'backtest') },
  { ic: 'habits', t: 'Habits', s: 'Today, board, analytics', k: 'H', run: go(act, 'habits') },
  { ic: 'plus', t: 'New habit', s: 'Ready-made ones, or your own', run: () => act('new-habit') },
  { ic: 'stats', t: 'Discipline analytics', s: 'Score, streaks, a year at a glance', run: go(act, 'habits/stats') },
  { ic: 'orbit', t: 'Black hole themes', s: 'Twelve looks for the whole app', run: () => act('looks') },
  { ic: 'brain', t: 'Ask AI about my journal', s: 'Gemini finds the patterns in your stats and notes', run: go(act, 'stats/report') },
  { ic: 'calc', t: 'Risk calculator', s: 'Contracts for your stop and risk', run: () => act('calc') },
  { ic: 'upload', t: 'Import trades', s: 'A CSV, or the report MT4 / MT5 saves', run: () => act('import') },
  { ic: 'grid', t: 'Customize dashboard', s: 'Move and hide widgets', run: () => act('customize') },
  { ic: 'palette', t: 'Looks', s: 'Themes, accent, background, motion', run: () => act('looks') },
  { ic: 'mail', t: 'Mailbox', run: () => act('mail') },
  { ic: 'eyeoff', t: 'Privacy mode', s: 'Hide dollar amounts', k: 'P', run: () => act('priv') },
  { ic: 'refresh', t: 'Show results in R', run: () => act('unit', { u: 'R' }) },
  { ic: 'refresh', t: 'Show results in dollars', run: () => act('unit', { u: '$' }) },
  { ic: 'refresh', t: 'Show results in % of account', run: () => act('unit', { u: '%' }) },
  { ic: 'user', t: 'Profile and settings', s: 'Rank, account, risk, instruments, lists', run: () => act('profile') },
  { ic: 'download', t: 'Back up journal', s: 'Download a .json file', run: () => act('backup') },
  { ic: 'download', t: 'Export trades to CSV', run: () => act('csv') },
];

function records(act) {
  const out = [];
  for (const t of S.trades) {
    const v = uv(t);
    out.push({ g: 'Trades', ic: 'trades', t: t.setup || 'Trade', s: [relDay(t.date), t.time, t.instrument, t.session, t.test === 'back' && 'Backtest'].filter(Boolean).join(' · '),
      r: `<b class="mono ${tone(v)}" style="font-size:12px">${v == null ? 'open' : fu(v)}</b>`,
      hay: [t.instrument, t.session, t.notes, t.why, t.date, dateLabel(t.date), t.grade, ...(t.mistakes || []), ...(t.model || []), ...(t.emotions || [])].join(' '),
      at: t.updated || 0, run: () => act('trade', { id: t.id }) });
  }
  for (const h of S.habits) out.push({ g: 'Habits', ic: 'habits', t: h.name, s: [h.cat, h.archived && 'Archived'].filter(Boolean).join(' · '), hay: [h.why, h.cue, 'habit'].join(' '), at: h.updated || 0, run: () => act('habit', { id: h.id }) });
  for (const n of S.notes) out.push(n.kind === 'week'
    ? { g: 'Weekly reviews', ic: 'calendar', t: n.title || 'Week', s: n.focus ? 'Focus: ' + n.focus : '', hay: [n.best, n.worst, n.patterns].join(' '), at: n.updated || 0, run: () => act('week', { week: n.week }) }
    : { g: 'Notes', ic: 'note', t: n.title || firstLine(notePlain(n.body), 60) || 'Untitled', s: [n.cat, ...(n.tags || []).map(x => '#' + x)].filter(Boolean).join(' · '), hay: notePlain(n.body), at: n.updated || 0, run: () => act('note', { id: n.id }) });
  for (const d of Object.values(S.days).sort((a, b) => b.date.localeCompare(a.date))) if (hasPlan(d) || hasReview(d)) out.push({
    g: 'Journal days', ic: 'journal', t: dateLabel(d.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
    s: firstLine(d.lesson || d.plan || d.well || d.improve || d.note || (d.bias ? 'Bias ' + d.bias : ''), 80),
    hay: [d.date, d.bias, d.dol, d.levels, d.news, d.plan, d.well, d.improve, d.lesson, d.note].join(' '), at: d.updated || 0, run: () => act('day', { date: d.date }) });
  return out;
}

export function openPalette(act) {
  const L = pushLayer(`<div class="scrim" data-close></div><div class="pal" role="dialog" aria-label="Search">
    <div class="pal-i">${icon('search', 18)}<input id="pq" placeholder="Search trades, notes, habits, days, or a command…" autocomplete="off" spellcheck="false" enterkeyhint="go" aria-label="Search">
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
      const inTitle = it => words.every(w => it.t.toLowerCase().includes(w)), found = recs.filter(hit).sort((a, b) => inTitle(b) - inTitle(a)); // a match in the title comes first
      for (const g of ['Habits', 'Trades', 'Notes', 'Journal days', 'Weekly reviews']) groups.push([g, found.filter(r => r.g === g).slice(0, 6)]);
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
