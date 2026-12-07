// Journal: calendar + day plan/review (autosaved), weekly reviews, notes.
import { stats, mondayOf, addDays, parseYmd, ymd, rOf } from './core.js';
import { S, cfg, saveDay, saveNote } from './db.js';
import { $, $$, esc, fR, f$, pct, tone, icon, seg, segVal, chips, chipVals, sheet, today, dateLabel, relDay, MOODS, toast, initials } from './ui.js';
import { tradeItem, hasPlan, hasReview, catColor, firstLine } from './parts.js';
import { openNote } from './notes.js';

let mode = 'days', sel = today(), month = sel.slice(0, 7), cat = '', nq = '';
const dayStats = d => stats(S.trades.filter(t => t.date === d));
const segT = (...a) => seg(...a).replace('data-seg=', 'data-toggle data-seg=');

// ---------- calendar ----------
function calendar() {
  const first = parseYmd(month + '-01'), start = mondayOf(month + '-01');
  const last = addDays(ymd(new Date(first.getFullYear(), first.getMonth() + 1, 1)), -1), end = addDays(mondayOf(last), 6);
  const ms = stats(S.trades.filter(t => t.date.startsWith(month)));
  let cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S', 'Σ'].map(d => `<div class="cal-wd">${d}</div>`).join(''), g = 0, r = 0;
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const s = dayStats(d), v = s.closed ? s.totR : 0, cls = !s.n ? '' : v > 0.0001 ? 'g' : v < -0.0001 ? 'r' : '', D = S.days[d];
    if (d.startsWith(month)) { if (cls === 'g') g++; if (cls === 'r') r++; }
    cells += `<button class="cd ${cls} ${d.startsWith(month) ? '' : 'out'} ${d === sel ? 'sel' : ''} ${d === today() ? 'now' : ''}" data-d="${d}"
      aria-label="${dateLabel(d)}${s.n ? `, ${s.n} trades, ${fR(s.totR)}` : ''}"><b>${+d.slice(8)}</b>${s.n ? `<span>${fR(s.totR, 1)}</span>` : ''}
      <div class="dots">${hasPlan(D) ? '<i style="background:var(--blue)"></i>' : ''}${hasReview(D) ? '<i style="background:var(--violet)"></i>' : ''}</div></button>`;
    if (parseYmd(d).getDay() === 0) {
      const mon = addDays(d, -6), w = stats(S.trades.filter(t => t.date >= mon && t.date <= d));
      cells += `<button class="cw" data-week="${mon}" aria-label="Week of ${dateLabel(mon)} review">${w.n ? `<b class="${tone(w.totR)}">${fR(w.totR, 1)}</b>` : ''}<span>${S.notes.some(n => n.id === 'week-' + mon) ? '✓' : 'review'}</span></button>`;
    }
  }
  return `<div class="cal-h"><button class="btn icon sm ghost" data-m="-1" aria-label="Previous month">${icon('left', 16)}</button>
      <h3>${first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h3>
      <button class="btn icon sm ghost" data-m="1" aria-label="Next month">${icon('right', 16)}</button></div>
    <div class="cal">${cells}</div>
    <div class="cal-sum"><span class="${tone(ms.totR)}">${fR(ms.totR)}</span><span class="${tone(ms.usd)}">${f$(ms.usd)}</span><span>${pct(ms.win)} win</span>
      <span class="up">● ${g}</span><span class="dn">● ${r}</span><span><i style="display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--blue)"></i> plan</span>
      <span><i style="display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--violet)"></i> review</span></div>`;
}

// ---------- day ----------
function dayHead(d) {
  const s = dayStats(d);
  return `<div><div class="lbl">${relDay(d) === dateLabel(d) ? parseYmd(d).toLocaleDateString('en-GB', { weekday: 'long' }) : relDay(d)}</div>
    <h2>${parseYmd(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</h2></div>
    <div class="day-chips">${s.n ? `<span class="pill mono ${tone(s.totR)}">${fR(s.totR)}</span><span class="pill mono">${f$(s.usd)}</span><span class="pill">${s.n} trade${s.n > 1 ? 's' : ''}</span>` : '<span class="pill">No trades</span>'}</div>`;
}
function dayTrades(d) {
  const ts = S.trades.filter(t => t.date === d), s = stats(ts), lim = cfg.dailyLossR;
  return `${lim && s.totR <= -lim ? `<div class="warn" style="margin:0 0 10px">${icon('alert', 16)}<span>Daily loss limit hit (${fR(s.totR)}). The best trade now is no trade.</span></div>` : ''}
    ${cfg.maxTrades && ts.length >= cfg.maxTrades ? `<div class="warn amber" style="margin:0 0 10px">${icon('alert', 16)}<span>${ts.length} of ${cfg.maxTrades} max trades taken.</span></div>` : ''}
    ${ts.map(t => tradeItem(t, { date: false })).join('') || '<p class="empty">No trades this day.</p>'}
    <button class="btn sm" style="margin-top:8px" data-act="new-trade" data-date="${d}">${icon('plus', 14)} Log a trade</button>`;
}
function dayEditor(d) {
  const D = S.days[d] || {};
  const v = k => esc(D[k] || '');
  return `<div class="card"><div class="day-h" id="dh">${dayHead(d)}</div><span class="saved" id="dsv">${D.updated ? 'Saved' : 'Autosaves as you type'}</span>
    <div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--blue)"></span>Before the session</div>
      <div class="fld"><span>Daily bias</span>${segT('bias', ['Bullish', 'Bearish', 'Neutral'], D.bias)}</div>
      <div class="row2"><label class="fld"><span>Draw on liquidity</span><input class="inp" data-k="dol" value="${v('dol')}" placeholder="PDH, Asia low, EQH…"></label>
        <label class="fld"><span>News / events</span><input class="inp" data-k="news" value="${v('news')}" placeholder="CPI 8:30, FOMC…"></label></div>
      <label class="fld"><span>Key levels</span><textarea class="inp" data-k="levels" rows="2" style="min-height:64px" placeholder="HTF FVG, old highs/lows, NWOG…">${v('levels')}</textarea></label>
      <label class="fld"><span>Game plan</span><textarea class="inp" data-k="plan" placeholder="If London sweeps the Asia low and shifts on the 5m, look for the FVG long toward PDH…">${v('plan')}</textarea></label>
      <div class="fld"><span>Routine</span>${chips('routine', cfg.routine, D.routine || [], 'var(--blue)')}</div>
      <div class="fld"><span>Mood before</span>${segT('before', MOODS.map((m, i) => [i + 1, m]), D.before, 'emo')}</div></div>
    <div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--green)"></span>Trades</div><div id="dtr">${dayTrades(d)}</div></div>
    <div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--violet)"></span>After the session</div>
      <label class="fld"><span>What went well</span><textarea class="inp" data-k="well" placeholder="Waited for the killzone, took only my A setup…">${v('well')}</textarea></label>
      <label class="fld"><span>What to improve</span><textarea class="inp" data-k="improve" placeholder="Entered before the MSS candle closed…">${v('improve')}</textarea></label>
      <label class="fld"><span>Lesson of the day · shows on your notes map</span><input class="inp" data-k="lesson" value="${v('lesson')}" placeholder="One sentence you want to remember"></label>
      <label class="fld"><span>Anything else</span><textarea class="inp" data-k="note" style="min-height:70px">${v('note')}</textarea></label>
      <div class="row2"><div class="fld"><span>Mood after</span>${segT('after', MOODS.map((m, i) => [i + 1, m]), D.after, 'emo')}</div>
        <div class="fld"><span>Day grade</span>${segT('grade', ['A+', 'A', 'B', 'C', 'F'], D.grade)}</div></div></div></div>`;
}

// ---------- weeks ----------
export function openWeek(mon) {
  const sun = addDays(mon, 6), ts = S.trades.filter(t => t.date >= mon && t.date <= sun), s = stats(ts);
  const id = 'week-' + mon, w = S.notes.find(n => n.id === id) || { id, kind: 'week', week: mon, title: 'Week of ' + dateLabel(mon, { day: 'numeric', month: 'short', year: 'numeric' }) };
  const days = [...Array(7)].map((_, i) => addDays(mon, i));
  const { L, body } = sheet(`<div class="sheet-h"><button class="btn sm" data-close>${icon('left', 14)} Done</button><b>${esc(w.title)}</b><span class="saved" id="wsv">${w.updated ? 'Saved' : ''}</span></div>
    <div class="sheet-b">
      <div class="kv"><div><small>Net R</small><b class="${tone(s.totR)}">${fR(s.totR)}</b></div><div><small>P&amp;L</small><b class="${tone(s.usd)}">${f$(s.usd)}</b></div>
        <div><small>Win rate</small><b>${pct(s.win)}</b></div><div><small>Rules</small><b>${pct(s.rules)}</b></div></div>
      <div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--green)"></span>Day by day</div>
        ${days.map(d => { const x = stats(ts.filter(t => t.date === d)), D = S.days[d];
          return `<button class="li" data-go="journal/${d}"><span class="li-ic ${x.totR > 0 ? 'win' : x.totR < 0 ? 'loss' : ''}" style="font:600 11px var(--mono)">${parseYmd(d).toLocaleDateString('en-GB', { weekday: 'short' })}</span>
            <span class="li-m"><div class="li-t">${esc(D?.lesson || firstLine(D?.well || D?.improve) || (x.n ? `${x.n} trade${x.n > 1 ? 's' : ''}` : 'No trades'))}</div><div class="li-s">${dateLabel(d)}${D?.grade ? ' · grade ' + esc(D.grade) : ''}</div></span>
            <span class="li-r"><b class="${tone(x.totR)}">${x.n ? fR(x.totR) : ''}</b></span></button>`; }).join('')}</div>
      <div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--violet)"></span>Review</div>
        <label class="fld"><span>What worked</span><textarea class="inp" data-k="best">${esc(w.best || '')}</textarea></label>
        <label class="fld"><span>Biggest mistake</span><textarea class="inp" data-k="worst">${esc(w.worst || '')}</textarea></label>
        <label class="fld"><span>Patterns I noticed</span><textarea class="inp" data-k="patterns">${esc(w.patterns || '')}</textarea></label>
        <label class="fld"><span>One focus for next week</span><input class="inp" data-k="focus" value="${esc(w.focus || '')}"></label>
        <div class="fld"><span>How was the week?</span>${segT('rating', [1, 2, 3, 4, 5].map(i => [i, '★'.repeat(i)]), w.rating, 'sm')}</div></div>
    </div>`);
  let timer;
  const save = async () => {
    $$('[data-k]', body).forEach(el => (w[el.dataset.k] = el.value));
    w.rating = +segVal(body, 'rating') || null;
    try { await saveNote({ ...w }); $('#wsv', body).textContent = 'Saved'; } catch (e) { toast('Could not save: ' + e.message, { err: true }); }
  };
  body.addEventListener('input', () => { $('#wsv', body).textContent = 'Saving…'; clearTimeout(timer); timer = setTimeout(save, 400); });
  L.onClose = () => { if (timer) { clearTimeout(timer); save(); } };
}
function weeksView() {
  const mons = new Set([mondayOf(today()), ...S.trades.map(t => mondayOf(t.date)), ...S.notes.filter(n => n.kind === 'week').map(n => n.week)]);
  return [...mons].sort().reverse().map(m => {
    const ts = S.trades.filter(t => t.date >= m && t.date <= addDays(m, 6)), s = stats(ts), wn = S.notes.find(n => n.id === 'week-' + m);
    const bars = [...Array(5)].map((_, i) => stats(ts.filter(t => t.date === addDays(m, i))).totR), mx = Math.max(0.5, ...bars.map(Math.abs));
    return `<button class="card li" style="margin:0 0 10px;width:100%;padding:14px 16px" data-week="${m}">
      <span class="li-m"><div class="li-t">Week of ${dateLabel(m, { day: 'numeric', month: 'short', year: 'numeric' })}</div>
        <div class="li-s">${s.n} trades · ${pct(s.win)} win · rules ${pct(s.rules)}${wn?.focus ? ' · focus: ' + esc(wn.focus) : ''}</div></span>
      <span style="display:flex;align-items:center;gap:3px;height:30px;margin-right:10px">${bars.map(b => `<i style="width:6px;border-radius:2px;height:${Math.max(8, (Math.abs(b) / mx) * 100)}%;background:${b > 0 ? 'var(--green)' : b < 0 ? 'var(--red)' : 'var(--t4)'}"></i>`).join('')}</span>
      <span class="li-r"><b class="${tone(s.totR)}">${fR(s.totR)}</b><small>${wn?.updated ? '✓ reviewed' : 'not reviewed'}</small></span></button>`;
  }).join('');
}

// ---------- notes ----------
function notesList() {
  const q = nq.toLowerCase();
  const ns = S.notes.filter(n => n.kind !== 'week' && (!cat || n.cat === cat) && (!q || `${n.title} ${n.body} ${(n.tags || []).join(' ')}`.toLowerCase().includes(q)));
  return ns.length ? `<div class="ngrid">${ns.map(n => `<button class="nc" data-act="note" data-id="${esc(n.id)}">
      <div class="nc-m"><span style="display:flex;align-items:center;gap:7px"><span class="dotc" style="--c:${catColor(n.cat, cfg.categories)}"></span>${esc(n.cat || 'Note')}</span><span>${n.updated ? relDay(ymd(new Date(n.updated))) : ''}</span></div>
      <h4>${esc(n.title || 'Untitled')}</h4><p>${esc(n.body || '')}</p>
      ${n.tags?.length ? `<div class="nc-m" style="margin-top:10px;justify-content:flex-start;gap:8px">${n.tags.slice(0, 4).map(t => '#' + esc(t)).join(' ')}</div>` : ''}</button>`).join('')}</div>`
    : `<div class="card"><p class="empty">${S.notes.some(n => n.kind !== 'week') ? 'No notes match.' : 'Notes are for everything that isn’t a single day: your playbook, psychology rules, ideas, market observations. Each one becomes a star on your map.'}</p></div>`;
}

// ---------- page ----------
let root;
function draw() {
  const sub = mode === 'days' ? 'Plan before, review after. Every day.' : mode === 'weeks' ? 'Zoom out once a week.' : 'Your playbook, psychology and ideas.';
  root.innerHTML = `<div class="pg">
    <header class="ph"><div><h1>Journal</h1><p>${sub}</p></div><button class="av" data-act="profile" aria-label="Profile">${esc(initials(cfg.name))}</button></header>
    <div style="max-width:380px;margin-bottom:16px">${seg('jm', [['days', 'Days'], ['weeks', 'Weeks'], ['notes', 'Notes']], mode)}</div>
    <div id="jb">${mode === 'days' ? `<div class="jr"><div class="card jr-cal" id="jc">${calendar()}</div><div id="je">${dayEditor(sel)}</div></div>`
      : mode === 'weeks' ? weeksView()
      : `<div style="display:flex;gap:10px;margin-bottom:12px"><div class="search" style="flex:1">${icon('search', 16)}<input class="inp" id="nq" type="search" placeholder="Search notes…" value="${esc(nq)}"></div>
          <button class="btn pri" data-act="new-note">${icon('plus', 15)} Note</button></div>
          <div class="chips scroll" style="margin-bottom:14px"><button class="chip ${!cat ? 'on' : ''}" data-cat="">All</button>${cfg.categories.map(c => `<button class="chip ${cat === c ? 'on' : ''}" style="--c:${catColor(c, cfg.categories)}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}</div>
          <div id="nl">${notesList()}</div>`}</div></div>`;
  const q = $('#nq', root);
  if (q) q.oninput = e => { nq = e.target.value.trim(); $('#nl', root).innerHTML = notesList(); };
}

let timer, pending = {};
async function flush(d) {
  const p = pending; pending = {};
  if (!Object.keys(p).length) return;
  try { await saveDay(d, p); const sv = $('#dsv'); if (sv) { sv.textContent = 'Saved · ' + new Date().toTimeString().slice(0, 5); sv.classList.add('on'); setTimeout(() => sv.classList.remove('on'), 900); } }
  catch (e) { toast('Could not save: ' + e.message, { err: true }); }
}

export default {
  render(el, params) {
    root = el;
    if (params.sub === 'weeks' || params.sub === 'notes') mode = params.sub;
    else if (/^\d{4}-\d\d-\d\d$/.test(params.sub || '')) { mode = 'days'; sel = params.sub; month = sel.slice(0, 7); }
    draw();
    root.oninput = e => {
      const t = e.target;
      if (t.closest('[data-seg="jm"]')) { flushNow(); mode = segVal(root, 'jm'); history.replaceState(history.state, '', '#/journal' + (mode === 'days' ? '' : '/' + mode)); return draw(); }
      if (mode !== 'days' || !t.closest('#je')) return;
      const k = t.dataset.k || t.closest('[data-seg]')?.dataset.seg || t.closest('[data-chips]')?.dataset.chips;
      if (!k) return;
      pending[k] = k === 'routine' ? chipVals(root, 'routine') : ['before', 'after'].includes(k) ? (+segVal(root, k) || null) : t.dataset.k ? t.value : segVal(root, k);
      $('#dsv').textContent = 'Saving…';
      const d = sel; clearTimeout(timer); timer = setTimeout(() => flush(d), 450);
    };
    root.onclick = e => {
      const b = e.target.closest('[data-d],[data-m],[data-week],[data-cat]');
      if (!b) return;
      if (b.dataset.week) return openWeek(b.dataset.week);
      if (b.dataset.cat !== undefined) { cat = b.dataset.cat; $$('[data-cat]', root).forEach(x => x.classList.toggle('on', x === b)); $('#nl', root).innerHTML = notesList(); return; }
      if (b.dataset.m) { const p = parseYmd(month + '-01'); p.setMonth(p.getMonth() + +b.dataset.m); month = ymd(p).slice(0, 7); $('#jc', root).innerHTML = calendar(); return; }
      if (b.dataset.d) {
        flushNow(); sel = b.dataset.d;
        if (!sel.startsWith(month)) month = sel.slice(0, 7);
        history.replaceState(history.state, '', '#/journal/' + sel);
        $('#jc', root).innerHTML = calendar(); $('#je', root).innerHTML = dayEditor(sel);
        if (innerWidth < 1100) $('#je', root).scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
  },
  refresh() {
    if (!root || !root.isConnected) return;
    if (mode === 'days') { $('#jc', root).innerHTML = calendar(); const h = $('#dh', root); if (h) h.innerHTML = dayHead(sel); const tr = $('#dtr', root); if (tr) tr.innerHTML = dayTrades(sel); }
    else if (mode === 'weeks') $('#jb', root).innerHTML = weeksView();
    else $('#nl', root).innerHTML = notesList();
  },
  destroy() { flushNow(); },
};
function flushNow() { if (timer) { clearTimeout(timer); timer = null; flush(sel); } }
