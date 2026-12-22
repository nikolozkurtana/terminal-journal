// One habit up close: its days, streaks, strength, notes and what it does for the rest of your day. Also the pieces the Habits page shares with it.
import { S, onChange } from './db.js';
import { addDays, parseYmd } from './core.js';
import { MILES, wd, range, tradeDays, AUTO } from './habitcore.js';
import { $, esc, icon, sheet, today, dateLabel, plural, pct, fu, uv, tone } from './ui.js';
import { hico } from './habiticons.js';
import { popMenu } from './editor.js';
import { track, habitOf, setVal, toggle, skip, mini, note, bump, amount } from './habitlog.js';
import { editHabit, removeHabits, clearHistory, pauseHabits, archiveHabits, isPaused, freqText, goalText, DAYS, PARTS } from './habitedit.js';

export const md = d => dateLabel(d, { day: 'numeric', month: 'short' });
export const ring = (key, p, c, size, inner, cls = '') => `<span class="hx-ring ${cls}" data-ring="${key}" style="--p:${(p * 100).toFixed(1)};--c:${c};--sz:${size}px"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19.5"/><circle class="b" cx="22" cy="22" r="19.5" pathLength="100"/></svg><span>${inner}</span></span>`;
// Redraw without losing the movement: rings travel from where they were to where they are now.
export function swap(el, html) {
  const old = new Map([...el.querySelectorAll('[data-ring]')].map(r => [r.dataset.ring, r.style.getPropertyValue('--p')]));
  const f = el.contains(document.activeElement) && [...document.activeElement.attributes].filter(a => a.name.startsWith('data-') && a.name !== 'data-tip').map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
  el.innerHTML = html;
  if (f) el.querySelector(f)?.focus({ preventScroll: true }); // the keyboard stays where it was
  const mv = [...el.querySelectorAll('[data-ring]')].filter(r => old.has(r.dataset.ring) && old.get(r.dataset.ring) !== r.style.getPropertyValue('--p')).map(r => [r, r.style.getPropertyValue('--p')]);
  for (const [r] of mv) r.style.setProperty('--p', old.get(r.dataset.ring));
  if (mv.length) { el.offsetWidth; for (const [r, p] of mv) r.style.setProperty('--p', p); } // offsetWidth: the browser has to see the old value first
}
export const clean = h => (h.kind === 'avoid' ? ' clean' : '');
export const since = (h, s) => (s.cur ? `${plural(s.cur, s.unit)}${clean(h)}` : 'No streak yet');
const SAY = { done: 'Done', mini: 'Small version', part: 'Partly', miss: 'Missed', open: 'Still open', skip: 'Skipped', off: 'Not due', free: 'Not needed', extra: 'Extra' };
export const say = (h, st) => (h.kind === 'avoid' ? { ...SAY, done: 'Kept', miss: 'Slipped' } : SAY)[st.s] + (h.kind === 'count' || h.kind === 'time' ? (st.v ? ` · ${amount(h, st.v)}` : '') : h.kind === 'avoid' && st.v ? ` · ${plural(st.v, 'slip')}` : '') + (st.s === 'skip' && st.why ? ` · ${st.why}` : '');

// ---------- what you can do with one day of one habit ----------
export function dayMenu(h, d, el, full) {
  const st = track().state(h, d), L = S.hlog[d] || {}, at = el.getBoundingClientRect(), g = (n, s = 15) => icon(n, s), items = [{ sec: `${d === today() ? 'Today' : md(d)} · ${say(h, st)}` }];
  const type = () => popMenu([], at, { input: h.kind === 'time' ? 'Minutes' : `How much${h.unit ? ` (${h.unit})` : ''}`, filter: v => { const n = parseFloat(v.replace(',', '.')); return n >= 0 && n <= 1e6 ? [{ label: `Set to ${amount(h, n)}`, n }] : []; }, onPick: it => setVal(h, d, it.n || null, el) });
  const why = () => popMenu(['Rest day', 'Ill', 'Travelling', 'Holiday', 'No time'].map(l => ({ label: l, k: l })), at, { input: 'Why? (or pick one)', filter: v => [{ label: v.trim() ? `Skip: ${v.trim()}` : 'Skip', k: v.trim() }], onPick: it => skip(h, d, it.k.slice(0, 80)) });
  const text = () => popMenu([{ label: 'Save note', k: 1 }], at, { input: 'A note about this day', value: L.note?.[h.id] || '', filter: v => [{ label: v.trim() ? 'Save note' : 'Remove note', v }], onPick: it => note(h, d, it.v ?? L.note?.[h.id] ?? '') });
  if (!h.auto && d <= today()) {
    const on = ['done', 'extra'].includes(st.s);
    if (h.kind === 'avoid') items.push({ label: 'Log a slip', glyph: g('alert'), run: () => bump(h, d, 1, el) }, ...(st.v ? [{ label: 'Take one back', glyph: g('undo'), run: () => bump(h, d, -1, el) }] : []));
    else items.push({ label: on ? 'Not done after all' : 'Done', glyph: g(on ? 'undo' : 'check'), run: () => toggle(h, d, el) });
    if (h.kind === 'count' || h.kind === 'time') items.push({ label: h.kind === 'time' ? 'Set minutes' : 'Set amount', glyph: g('pos'), run: type });
    if (h.kind !== 'avoid') items.push({ label: L.mini?.[h.id] ? 'Not even the small version' : 'Only the small version', sub: h.mini || 'Keeps the streak, counts half', glyph: g('sparkle'), run: () => mini(h, d, el) });
  }
  items.push(st.s === 'skip' ? { label: 'Don’t skip', glyph: g('undo'), run: () => skip(h, d, null) } : { label: 'Skip this day', sub: 'Doesn’t break the streak', glyph: g('right'), run: why }, { label: L.note?.[h.id] ? 'Edit note' : 'Add a note', glyph: g('note'), run: text });
  if (full) items.push({ sec: 'Habit' }, { label: 'Details', glyph: g('stats'), run: () => openHabit(h.id) }, { label: 'Edit', glyph: g('edit'), run: () => editHabit(h) }, { label: 'Pause', glyph: g('pause'), run: () => pauseHabits([h]) }, { label: 'Delete', danger: true, glyph: g('trash'), run: () => removeHabits([h]) });
  popMenu(items, at, { onPick: it => setTimeout(it.run) });
}

export const cell = (h, d, st, inner = '', cls = '') => `<button type="button" class="hx-c s-${st.s} ${cls} ${d === today() ? 'now' : ''}" data-cell="${h.id}|${d}" ${d > today() ? 'disabled' : ''} style="--c:${h.color};--f:${Math.round(st.p * 100)}%" data-tip="${esc(`${dateLabel(d)} · ${say(h, st)}`)}" aria-label="${esc(`${h.name}, ${dateLabel(d)}: ${say(h, st)}`)}">${inner}</button>`;
// Click changes the day, right-click or a long press opens its menu.
export function cellEvents(root) {
  const get = e => { const b = e.target.closest('[data-cell]'); if (!b) return null; const [id, d] = b.dataset.cell.split('|'); return [habitOf(id), d, b]; };
  root.addEventListener('click', e => { const x = get(e); if (!x) return; const [h, d, b] = x; if (h.auto) return dayMenu(h, d, b); if (h.kind === 'avoid') return bump(h, d, track().state(h, d).s === 'miss' ? -99 : h.goal + 1, b); toggle(h, d, b); });
  root.addEventListener('contextmenu', e => { const x = get(e); if (x) { e.preventDefault(); dayMenu(...x); } });
}
// Rows on a fixed 0 to 100% scale: { k, ic, v, right, c }
export const meters = (rows, empty = 'Nothing to compare yet.') => (rows.length ? `<div class="hx-mt">${rows.map(r => `<div ${r.tip ? `data-tip="${esc(r.tip)}"` : ''}><span class="hx-mt-k">${r.ic || ''}${esc(r.k)}</span><i><u style="width:${Math.max(0, Math.min(100, r.v * 100)).toFixed(1)}%;--c:${r.c || 'var(--ac)'}"></u></i><b>${r.right ?? pct(r.v)}</b></div>`).join('')}</div>` : `<p class="empty">${empty}</p>`);
export const cols = (rows, c = 'var(--ac)') => `<div class="hx-co" style="--c:${c}">${rows.map(r => `<div data-tip="${esc(r.tip)}"><b>${r.v == null ? '' : Math.round(r.v * 100)}</b><i style="height:${r.v == null ? 0 : Math.max(2, r.v * 100)}%" class="${r.hi ? 'hi' : ''}"></i><span>${r.k}</span></div>`).join('')}</div>`;

const strong = s => (s >= 0.9 ? 'Part of who you are' : s >= 0.7 ? 'Nearly automatic' : s >= 0.45 ? 'Settling in' : s >= 0.2 ? 'Taking root' : 'Just planted');
export function openHabit(id) {
  let m = today().slice(0, 7);
  const { L, body } = sheet('<div id="hd"></div>'), box = $('#hd', body);
  const draw = () => {
    const h = habitOf(id); if (!h) return setTimeout(() => L.el.isConnected && $('[data-close]', L.el).click());
    const T = track(), td = today(), s = T.streak(h), st = T.strength(h), r30 = T.rate(h, addDays(td, -29), td), first = m + '-01', lead = wd(first), n = new Date(+m.slice(0, 4), +m.slice(5), 0).getDate(), days = range(first, `${m}-${String(n).padStart(2, '0')}`);
    const top = [...s.runs].sort((a, b) => b.n - a.n || b.to.localeCompare(a.to)).slice(0, 5), notes = Object.values(S.hlog).filter(x => x.note?.[id]).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
    const byWd = DAYS.map((k, i) => { const a = range(h.created, td).filter(d => wd(d) === i).map(d => T.state(h, d)).filter(x => ['done', 'mini', 'part', 'miss', 'extra'].includes(x.s)); return { k: k[0], v: a.length ? a.reduce((x, y) => x + y.p, 0) / a.length : null, tip: `${k}: ${a.length ? `${pct(a.reduce((x, y) => x + y.p, 0) / a.length)} of ${plural(a.length, 'day')}` : 'no days yet'}` }; });
    const res = tradeDays(S.trades, uv), tr = T.lift(h, '2000-01-01', td, d => res.get(d)?.v ?? null), ot = T.lift(h, addDays(td, -180), td), last = range(addDays(td, -29), td), mx = Math.max(h.goal, ...last.map(d => S.hlog[d]?.v?.[id] || 0), 1);
    const tile = (v, l, sub = '') => `<div><b>${v}</b><span>${l}</span><small>${sub}</small></div>`, sec = (c, t, x) => `<div class="f-sec"><div class="lbl"><span class="dotc" style="--c:${c}"></span>${t}</div>${x}</div>`;
    const y = body.scrollTop;
    swap(box, `<div class="sheet-h"><button class="btn sm" data-close>Close</button><div style="display:flex;gap:6px"><button class="btn sm ghost" data-h="pause">${icon(isPaused(h) ? 'play' : 'pause', 14)} ${isPaused(h) ? 'Resume' : 'Pause'}</button><button class="btn sm" data-h="edit">${icon('edit', 14)} Edit</button></div></div>
    <div class="sheet-b hx-d" style="--c:${h.color}">
      <div class="hx-dh">${ring('d-str', st, h.color, 92, hico(h.icon, 34, 1.4), 'glow')}<div><h2>${esc(h.name)}</h2><p>${esc(goalText(h))} · ${freqText(h)}${h.part !== 'any' ? ` · ${PARTS.find(p => p[0] === h.part)[1]}` : ''}${h.time ? ` · ${h.time}` : ''}</p>
        <div class="chiprow" style="margin-top:8px">${h.cat ? `<span class="pill">${esc(h.cat)}</span>` : ''}${h.w > 1 ? `<span class="pill c" style="--c:var(--orange)">${h.w === 3 ? 'Non-negotiable' : 'Important'}</span>` : ''}${h.auto ? `<span class="pill c" style="--c:var(--ac2)" data-tip="${esc(AUTO[h.auto])}">${icon('sparkle', 12)} Automatic</span>` : ''}${isPaused(h) ? '<span class="pill c" style="--c:var(--amber)">Paused</span>' : ''}${h.archived ? '<span class="pill">Archived</span>' : ''}</div></div></div>
      ${h.why || h.cue || h.mini ? `<div class="hx-why">${h.why ? `<p>“${esc(h.why)}”</p>` : ''}${h.cue ? `<small><b>Right after</b> ${esc(h.cue)}</small>` : ''}${h.mini ? `<small><b>${h.kind === 'avoid' ? 'Instead' : 'On a bad day'}</b> ${esc(h.mini)}</small>` : ''}</div>` : ''}
      <div class="hx-tl">${tile(s.cur, `${s.unit === 'week' ? 'weeks' : 'days'} in a row`, s.cur && s.cur === s.best ? 'your best yet' : `best ${s.best}`)}${tile(r30.rate == null ? '—' : pct(r30.rate), 'kept, 30 days', r30.n ? `${r30.kept} of ${r30.n}` : 'nothing due yet')}${tile(T.total(h).toLocaleString('en-US'), 'times in all', `since ${md(h.created)}`)}${tile(pct(st), 'strength', strong(st))}</div>
      ${sec(h.color, 'Days', `<div class="hx-mh"><button class="btn icon sm ghost" data-mo="-1" aria-label="Earlier">${icon('left', 15)}</button><b>${dateLabel(first, { month: 'long', year: 'numeric' })}</b><button class="btn icon sm ghost" data-mo="1" ${m >= td.slice(0, 7) ? 'disabled' : ''} aria-label="Later">${icon('right', 15)}</button></div>
        <div class="hx-cal">${DAYS.map(d => `<span>${d[0]}</span>`).join('')}${'<i></i>'.repeat(lead)}${days.map(d => cell(h, d, T.state(h, d), +d.slice(8) + (S.hlog[d]?.note?.[id] ? '<em></em>' : ''))).join('')}</div>
        <p class="hint">${h.auto ? 'Filled in from your journal.' : `Click a day to ${h.kind === 'avoid' ? 'log or clear a slip' : 'tick it'}. Right-click, or hold on a phone, for more.`}</p>`)}
      ${h.kind === 'count' || h.kind === 'time' ? sec('var(--cyan)', 'Last 30 days', `<div class="hx-am" style="--g:${(100 - h.goal / mx * 100).toFixed(1)}%">${last.map(d => { const v = (h.auto ? T.state(h, d).v : S.hlog[d]?.v?.[id]) || 0; return `<i style="height:${Math.max(v ? 3 : 0, v / mx * 100)}%" class="${v >= h.goal ? 'hi' : ''}" data-tip="${esc(`${dateLabel(d)} · ${amount(h, v)}`)}"></i>`; }).join('')}<u><small>${amount(h, h.goal)}</small></u></div>`) : ''}
      ${sec('var(--amber)', 'Milestones', `<div class="hx-ml">${MILES.map(x => `<span class="${s.best >= x ? 'on' : ''}" data-tip="${s.best >= x ? 'Reached' : `${x - s.cur} to go`}">${x}</span>`).join('')}</div>${s.unit === 'week' ? '<p class="hint">In weeks, because this habit is set per week.</p>' : ''}`)}
      ${top.length ? sec('var(--orange)', 'Longest runs', `<div class="hx-mt">${top.map(x => `<div><span class="hx-mt-k">${md(x.from)} – ${x.to >= addDays(td, -1) && x === s.runs.at(-1) && s.cur ? 'now' : md(x.to)}</span><i><u style="width:${x.n / top[0].n * 100}%;--c:${h.color}"></u></i><b>${x.n}</b></div>`).join('')}</div>`) : ''}
      ${sec('var(--blue)', 'By weekday', cols(byWd, h.color))}
      ${tr.nOn >= 3 && tr.nOff >= 3 ? sec('var(--green)', 'On your trading', `<div class="hx-vs"><div><span>${h.kind === 'avoid' ? 'Clean days' : 'Days with it'}</span><b class="${tone(tr.on)}">${fu(tr.on)}</b><small>a day · ${plural(tr.nOn, 'day')}</small></div><div><span>${h.kind === 'avoid' ? 'Slip days' : 'Days without'}</span><b class="${tone(tr.off)}">${fu(tr.off)}</b><small>a day · ${plural(tr.nOff, 'day')}</small></div></div><p class="hint">These fell on the same days. That’s a hint, not proof that one causes the other.</p>`) : ''}
      ${ot.nOn >= 5 && ot.nOff >= 5 ? sec('var(--ac)', 'On your other habits', meters([{ k: 'With it', v: ot.on, c: h.color }, { k: 'Without', v: ot.off, c: 'rgba(255,255,255,.35)' }])) : ''}
      ${notes.length ? sec('var(--violet)', 'Notes', notes.map(x => `<div class="hx-nt"><small>${md(x.date)}</small><p>${esc(x.note[id])}</p></div>`).join('')) : ''}
      <div class="hx-dgr"><button class="btn sm" data-h="arch">${icon('folder', 14)} ${h.archived ? 'Bring back' : 'Archive'}</button><button class="btn sm" data-h="clear">${icon('refresh', 14)} Clear history</button><button class="btn sm danger" data-h="del">${icon('trash', 14)} Delete</button></div></div>`);
    body.scrollTop = y;
  };
  draw(); cellEvents(box);
  const off = onChange(draw); L.onClose = off;
  box.addEventListener('click', e => {
    const mo = e.target.closest('[data-mo]'), a = e.target.closest('[data-h]')?.dataset.h, h = habitOf(id);
    if (mo) { const x = parseYmd(m + '-01'); x.setMonth(x.getMonth() + +mo.dataset.mo); m = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; draw(); }
    if (a === 'edit') editHabit(h); if (a === 'pause') pauseHabits([h]); if (a === 'arch') archiveHabits([h]); if (a === 'clear') clearHistory([h]); if (a === 'del') removeHabits([h]);
  });
}
