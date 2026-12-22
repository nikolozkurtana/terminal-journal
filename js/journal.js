// Journal: calendar + day plan/review (autosaved), weekly reviews.
import { stats as statsR, statsU, mondayOf, addDays, parseYmd, ymd, rOf } from './core.js';
import { S, cfg, saveDay, saveNote } from './db.js';
import { $, $$, esc, fR, f$, fu, fuShort, uv, pct, plural, tone, icon, seg, segVal, chips, chipVals, sheet, today, dateLabel, relDay, MOODS, toast, initials } from './ui.js';
import { tradeItem, hasPlan, hasReview, catColor, firstLine } from './parts.js';

let mode = 'days', sel = today(), month = sel.slice(0, 7), seen = sel; // seen: the day it was when the page was last open
const live = () => S.trades.filter(t => t.test !== 'back'); // backtests never count in the journal
const stats = ts => ({ ...statsR(ts), u: statsU(ts, uv).tot }); // u: the total in the unit picked with R / $ / %
const dayStats = d => stats(live().filter(t => t.date === d));
const segT = (...a) => seg(...a).replace('data-seg=', 'data-toggle data-seg=');

// ---------- calendar ----------
function calendar() {
  const first = parseYmd(month + '-01'), start = mondayOf(month + '-01');
  const last = addDays(ymd(new Date(first.getFullYear(), first.getMonth() + 1, 1)), -1), end = addDays(mondayOf(last), 6);
  const ms = stats(live().filter(t => t.date.startsWith(month)));
  let cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S', 'Σ'].map(d => `<div class="cal-wd">${d}</div>`).join(''), g = 0, r = 0;
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const s = dayStats(d), v = s.u, cls = !s.n ? '' : v > 0.0001 ? 'g' : v < -0.0001 ? 'r' : '', D = S.days[d];
    if (d.startsWith(month)) { if (cls === 'g') g++; if (cls === 'r') r++; }
    cells += `<button class="cd ${cls} ${d.startsWith(month) ? '' : 'out'} ${d === sel ? 'sel' : ''} ${d === today() ? 'now' : ''}" data-d="${d}"
      aria-label="${dateLabel(d)}${s.n ? `, ${plural(s.n, 'trade')}, ${fu(s.u)}` : ''}"><b>${+d.slice(8)}</b>${s.n ? `<span>${fuShort(s.u)}</span>` : ''}
      <div class="dots">${hasPlan(D) ? '<i style="background:var(--blue)"></i>' : ''}${hasReview(D) ? '<i style="background:var(--violet)"></i>' : ''}</div></button>`;
    if (parseYmd(d).getDay() === 0) {
      const mon = addDays(d, -6), w = stats(live().filter(t => t.date >= mon && t.date <= d));
      cells += `<button class="cw" data-week="${mon}" aria-label="Week of ${dateLabel(mon)} review">${w.n ? `<b class="${tone(w.u)}">${fuShort(w.u)}</b>` : ''}<span>${S.notes.some(n => n.id === 'week-' + mon) ? '✓' : mon > today() ? '' : 'review'}</span></button>`;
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
  const ts = live().filter(t => t.date === d), s = stats(ts), lim = cfg.dailyLossR;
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
  const sun = addDays(mon, 6), ts = live().filter(t => t.date >= mon && t.date <= sun), s = stats(ts);
  const id = 'week-' + mon, w = S.notes.find(n => n.id === id) || { id, kind: 'week', week: mon, title: 'Week of ' + dateLabel(mon, { day: 'numeric', month: 'short', year: 'numeric' }) };
  const days = [...Array(7)].map((_, i) => addDays(mon, i));
  const { L, body } = sheet(`<div class="sheet-h"><button class="btn sm" data-close>${icon('left', 14)} Done</button><b>${esc(w.title)}</b><span class="saved" id="wsv">${w.updated ? 'Saved' : ''}</span></div>
    <div class="sheet-b">
      <div class="kv"><div><small>Net R</small><b class="${tone(s.totR)}">${fR(s.totR)}</b></div><div><small>P&amp;L</small><b class="${tone(s.usd)}">${f$(s.usd)}</b></div>
        <div><small>Win rate</small><b>${pct(s.win)}</b></div><div><small>Rules</small><b>${pct(s.rules)}</b></div></div>
      <div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--green)"></span>Day by day</div>
        ${days.map(d => { const x = stats(ts.filter(t => t.date === d)), D = S.days[d];
          return `<button class="li" data-go="journal/${d}"><span class="li-ic ${x.u > 0 ? 'win' : x.u < 0 ? 'loss' : ''}" style="font:600 11px var(--mono)">${parseYmd(d).toLocaleDateString('en-GB', { weekday: 'short' })}</span>
            <span class="li-m"><div class="li-t">${esc(D?.lesson || firstLine(D?.well || D?.improve) || (x.n ? `${x.n} trade${x.n > 1 ? 's' : ''}` : 'No trades'))}</div><div class="li-s">${dateLabel(d)}${D?.grade ? ' · grade ' + esc(D.grade) : ''}</div></span>
            <span class="li-r"><b class="${tone(x.u)}">${x.n ? fu(x.u) : ''}</b></span></button>`; }).join('')}</div>
      <div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--violet)"></span>Review</div>
        <label class="fld"><span>What worked</span><textarea class="inp" data-k="best">${esc(w.best || '')}</textarea></label>
        <label class="fld"><span>Biggest mistake</span><textarea class="inp" data-k="worst">${esc(w.worst || '')}</textarea></label>
        <label class="fld"><span>Patterns I noticed</span><textarea class="inp" data-k="patterns">${esc(w.patterns || '')}</textarea></label>
        <label class="fld"><span>One focus for next week</span><input class="inp" data-k="focus" value="${esc(w.focus || '')}"></label>
        <div class="fld"><span>How was the week?</span>${segT('rating', [1, 2, 3, 4, 5].map(i => [i, '★'.repeat(i)]), w.rating, 'sm')}</div></div>
    </div>`);
  let timer;
  const save = async () => {
    clearTimeout(timer); timer = 0;
    $$('[data-k]', body).forEach(el => (w[el.dataset.k] = el.value));
    w.rating = +segVal(body, 'rating') || null;
    try { await saveNote(w); $('#wsv', body).textContent = 'Saved'; } catch (e) { toast('Could not save: ' + e.message, { err: true }); }
  };
  body.addEventListener('input', () => { $('#wsv', body).textContent = 'Saving…'; clearTimeout(timer); timer = setTimeout(save, 400); });
  L.onClose = () => { if (timer) save(); };
}
function weeksView() {
  const mons = new Set([mondayOf(today()), ...live().map(t => mondayOf(t.date)), ...S.notes.filter(n => n.kind === 'week').map(n => n.week)]);
  return [...mons].sort().reverse().map(m => {
    const ts = live().filter(t => t.date >= m && t.date <= addDays(m, 6)), s = stats(ts), wn = S.notes.find(n => n.id === 'week-' + m);
    const bars = [...Array(7)].map((_, i) => stats(ts.filter(t => t.date === addDays(m, i))).u).filter((b, i) => i < 5 || b), mx = Math.max(...bars.map(Math.abs)) || 1;
    return `<button class="card li" style="margin:0 0 10px;width:100%;padding:14px 16px" data-week="${m}">
      <span class="li-m"><div class="li-t">Week of ${dateLabel(m, { day: 'numeric', month: 'short', year: 'numeric' })}</div>
        <div class="li-s">${plural(s.n, 'trade')} · ${pct(s.win)} win · rules ${pct(s.rules)}${wn?.focus ? ' · focus: ' + esc(wn.focus) : ''}</div></span>
      <span style="display:flex;align-items:center;gap:3px;height:30px;margin-right:10px">${bars.map(b => `<i style="width:6px;border-radius:2px;height:${Math.max(8, (Math.abs(b) / mx) * 100)}%;background:${b > 0 ? 'var(--green)' : b < 0 ? 'var(--red)' : 'var(--t4)'}"></i>`).join('')}</span>
      <span class="li-r"><b class="${tone(s.u)}">${fu(s.u)}</b><small>${wn?.updated ? '✓ reviewed' : 'not reviewed'}</small></span></button>`;
  }).join('');
}

// ---------- page ----------
let root;
function draw() {
  root.innerHTML = `<div class="pg">
    <header class="ph"><div><h1>Journal</h1><p>${mode === 'days' ? 'Plan before, review after. Every day.' : 'Zoom out once a week.'}</p></div>
      <div class="ph-r"><a class="btn" href="#/study">${icon('book', 15)} Notes</a><button class="btn ac" data-act="share-week" data-week="${mondayOf(mode === 'days' ? sel : today())}">${icon('share', 15)} Share week</button></div></header>
    <div style="max-width:260px;margin-bottom:16px">${seg('jm', [['days', 'Days'], ['weeks', 'Weeks']], mode)}</div>
    <div id="jb">${mode === 'days' ? `<div class="jr"><div class="card jr-cal" id="jc">${calendar()}</div><div id="je">${dayEditor(sel)}</div></div>` : weeksView()}</div></div>`;
}

let timer, pending = {};
async function flush(d) {
  const p = pending; pending = {};
  if (!Object.keys(p).length) return;
  try { await saveDay(d, p); const sv = $('#dsv'); if (sv) { sv.textContent = 'Saved · ' + new Date().toTimeString().slice(0, 5); sv.classList.add('on'); setTimeout(() => sv.classList.remove('on'), 900); } }
  catch (e) { if (d === sel) pending = { ...p, ...pending }; toast('Could not save: ' + e.message, { err: true }); } // kept for the next try
}

export default {
  render(el, params) {
    root = el;
    if (seen !== today()) { if (sel === seen) { sel = today(); month = sel.slice(0, 7); } seen = today(); } // the app stayed open past midnight
    if (params.sub === 'weeks') mode = 'weeks';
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
      const b = e.target.closest('[data-d],[data-m],[data-week]');
      if (!b || b.dataset.act) return; // the Share week button is main's
      if (b.dataset.week) return openWeek(b.dataset.week);
      if (b.dataset.m) { const p = parseYmd(month + '-01'); p.setMonth(p.getMonth() + +b.dataset.m); month = ymd(p).slice(0, 7); $('#jc', root).innerHTML = calendar(); return; }
      if (b.dataset.d) {
        flushNow(); sel = b.dataset.d;
        const sw = $('[data-act="share-week"]', root); if (sw) sw.dataset.week = mondayOf(sel);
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
    else $('#jb', root).innerHTML = weeksView();
  },
  destroy() { flushNow(); },
};
function flushNow() { clearTimeout(timer); timer = null; flush(sel); }
