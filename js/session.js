// Start session: the pre-market cockpit. Readiness, checklist, plan and intention for today, then a live session clock.
import { S, cfg, saveCfg, saveDay, sessionDay } from './db.js';
import { READY, readiness, readyWord, statsU, KILLZONES, windowsIn, rOf, isClosed, hasPlan } from './core.js';
import { $, $$, esc, icon, seg, segVal, rate, radar, toast, today, dateLabel, relDay, fu, uv, f$, tone, timeIn, countdown, elapsed } from './ui.js';
import { clocks, tickClocks } from './parts.js';
import { cal, evList } from './markets.js';

const segT = (...a) => seg(...a).replace('data-seg=', 'data-toggle data-seg=');
const ADVICE = { Prime: 'Green light. Trade your plan and nothing else.', Ready: 'Good to go. A+ setups only.', 'Needs work': 'Trade smaller, or wait for the cleanest setup of the day.',
  'Sit out': 'Today may be a day to watch, not trade. Protect the account.', 'Not rated': 'Rate how you feel. Honest numbers make this useful.' };
const WORD_C = { Prime: 'green', Ready: 'acc', 'Needs work': 'amber', 'Sit out': 'red', 'Not rated': '' };
let root = null, day = today(), iv = 0, timer = 0, n = 0;
const kv = (k, v) => `<div class="kvl" style="padding:7px 0;border-bottom:1px solid rgba(255,255,255,.04)"><span>${k}</span><b>${v}</b></div>`;
const live = () => S.trades.filter(t => t.date >= day && t.test !== 'back'); // >=: a session that ran past midnight keeps the trades logged after it

// ---------- pieces ----------
function killzones() {
  const a = new Date(); a.setHours(0, 0, 0, 0);
  const b = new Date(a.getTime() + 864e5), now = Date.now();
  return KILLZONES.flatMap(([k, o, c]) => windowsIn(a, b, 'America/New_York', o, c).map(([f, t]) => ({ k, f: +f, t: +t }))).sort((x, y) => x.f - y.f).map(z => {
    const st = now >= z.t ? 'done' : now >= z.f ? 'now' : 'next';
    return kv(`${st === 'now' ? '<span class="sc green" style="height:20px;margin-right:6px">now</span>' : ''}<span class="${st === 'done' ? 't3' : ''}">${z.k}</span>`,
      `<span class="${st === 'done' ? 't3' : ''}">${timeIn(null, new Date(z.f))}–${timeIn(null, new Date(z.t))}</span>${st === 'next' ? ` <small class="t3" style="font-weight:400">in ${countdown(z.f - now)}</small>` : ''}`);
  }).join('');
}
// Average result by readiness word over past sessions: is feeling ready actually worth anything for you?
function insight() {
  const by = {};
  for (const d of Object.values(S.days)) {
    const sc = readiness(d.ready);
    if (sc == null || d.date >= day) continue;
    const ts = S.trades.filter(t => t.date === d.date && t.test !== 'back' && isClosed(t));
    if (!ts.length) continue;
    const w = readyWord(sc), u = statsU(ts, uv);
    (by[w] ||= []).push(u.tot);
  }
  const rows = Object.entries(by).filter(([, v]) => v.length >= 2);
  return rows.length ? `<div class="lbl" style="margin:14px 0 4px">Your days so far</div>${rows.map(([w, v]) => kv(`${w} <small class="t3">${v.length} days</small>`, `<span class="${tone(v.reduce((s, x) => s + x, 0))}">${fu(v.reduce((s, x) => s + x, 0) / v.length)}</span> avg`)).join('')}` : '';
}
function side() {
  const D = S.days[day] || {}, sc = readiness(D.ready), w = readyWord(sc), ts = live(), u = statsU(ts, uv);
  const rDay = ts.filter(isClosed).reduce((s, t) => s + (rOf(t) || 0), 0), lim = cfg.dailyLossR, mx = cfg.maxTrades;
  const red = cal().filter(e => e.impact === 'High' && new Date(e.at).toDateString() === new Date().toDateString());
  return `<div class="card"><div class="card-h"><h3>${icon('brain', 16)} Readiness</h3><span class="sc ${WORD_C[w]}">${w}</span></div>
      ${radar(READY.map(k => D.ready?.[k] || 0), READY)}
      <div style="text-align:center;margin-top:-6px"><b style="font:600 34px var(--mono);letter-spacing:-.04em">${sc == null ? '—' : sc.toFixed(1)}</b><span class="t3"> / 10</span>
        <p class="hint" style="margin:4px 0 0">${ADVICE[w]}</p></div>${insight()}</div>
    <div class="card"><div class="card-h"><h3>${icon('shield', 16)} Guardrails</h3></div>
      ${kv('Trades today', `${ts.length}${mx ? ' / ' + mx : ''}`)}${kv('Result today', `<span class="${tone(u.tot)}">${ts.length ? fu(u.tot) : '—'}</span>`)}
      ${kv('Daily loss limit', lim ? `<span class="${rDay <= -lim ? 'dn' : ''}">−${lim}R</span>` : 'off')}${kv('Risk per trade', cfg.riskUsd ? f$(cfg.riskUsd, false) : (cfg.riskPct || 0) + '%')}
      ${lim && rDay <= -lim ? `<div class="warn" style="margin-top:12px">${icon('alert', 16)}<span>Loss limit hit. You are done for today.</span></div>`
        : mx && ts.length >= mx ? `<div class="warn amber" style="margin-top:12px">${icon('alert', 16)}<span>Max trades reached for today.</span></div>` : ''}</div>
    <div class="card"><div class="card-h"><h3>${icon('clock', 16)} Killzones today</h3><p>Your time</p></div>${killzones()}</div>
    ${red.length ? `<div class="card"><div class="card-h"><h3>${icon('alert', 16)} Red folders today</h3></div>${evList(red)}</div>` : ''}`;
}
function checklist() {
  const on = new Set(S.days[day]?.routine || []);
  return cfg.routine.map(x => `<button type="button" class="ck ${on.has(x) ? 'on' : ''}" data-ck="${esc(x)}"><span class="bx">${on.has(x) ? icon('check', 13, 2.6) : ''}</span><span>${esc(x)}</span>
    <span class="x" data-rm="${esc(x)}" role="button" aria-label="Remove ${esc(x)}">${icon('x', 13)}</span></button>`).join('') || '<p class="empty">Add the steps you run through before every session.</p>';
}
function stick() {
  const D = S.days[day] || {}, ts = live(), u = statsU(ts, uv);
  if (D.live && !D.ended) return `<div><small><span class="sc green" style="height:18px;padding:0 7px;margin-right:6px">LIVE</span>since ${timeIn(null, new Date(D.live))}</small><b class="mono" id="st-el">${elapsed(Date.now() - D.live)}</b></div>
    <div style="display:flex;gap:8px"><button class="btn sm" data-act="new-trade">${icon('plus', 14)} Log trade</button><button class="btn sm danger" id="ss-end">${icon('stop', 13)} End session</button></div>`;
  if (D.ended && D.live) return `<div><small>Session finished · ${elapsed(D.ended - D.live)}</small><b>${ts.length} trade${ts.length === 1 ? '' : 's'}${ts.length ? ` · <span class="${tone(u.tot)}">${fu(u.tot)}</span>` : ''}</b></div>
    <div style="display:flex;gap:8px"><button class="btn sm ghost" id="ss-resume">Resume</button><button class="btn sm ac" data-go="journal/${day}">${icon('moon', 14)} Review the day</button></div>`;
  const sc = readiness(D.ready);
  return `<div><small>${sc == null ? 'Rate your readiness, then go' : `Readiness ${sc.toFixed(1)} · ${readyWord(sc)}`}</small><b>Checklist ${(D.routine || []).filter(x => cfg.routine.includes(x)).length}/${cfg.routine.length} · ${hasPlan(D) ? 'plan written' : 'no plan yet'}</b></div>
    <button class="btn ac" id="ss-go">${icon('play', 14)} Begin session</button>`;
}
function recent() {
  const ds = Object.values(S.days).filter(d => d.date < day && (d.ready || d.live || hasPlan(d))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 7);
  return ds.map(d => {
    const ts = S.trades.filter(t => t.date === d.date && t.test !== 'back'), u = statsU(ts, uv), sc = readiness(d.ready);
    return `<button class="li" data-go="journal/${d.date}"><span class="li-ic" style="font:600 11px var(--mono)">${sc == null ? '–' : sc.toFixed(1)}</span>
      <span class="li-m"><div class="li-t">${esc(d.intention || d.rule || (d.bias ? d.bias + ' bias' : 'Session'))}</div><div class="li-s">${esc(relDay(d.date))} · ${readyWord(sc)}${d.live && d.ended ? ' · ' + elapsed(d.ended - d.live).slice(0, -3) : ''}</div></span>
      <span class="li-r"><b class="${tone(u.tot)}">${ts.length ? fu(u.tot) : ''}</b><small>${ts.length ? ts.length + ' trade' + (ts.length > 1 ? 's' : '') : 'no trades'}</small></span></button>`;
  }).join('') || '<p class="empty">Your past sessions will show here.</p>';
}
function form() {
  const D = S.days[day] || {}, v = k => esc(D[k] || ''), r = D.ready || {};
  return `<div class="card glide" style="--i:1"><div class="card-h"><h3>${icon('bolt', 16)} Readiness check</h3><p>How you show up decides how you trade.</p></div>
      ${READY.map(k => `<div class="rt"><span>${k}</span>${rate('r-' + k, r[k])}<b id="rv-${k}">${r[k] || '–'}</b></div>`).join('')}</div>
    <div class="card glide" style="--i:2"><div class="card-h"><h3>${icon('check', 16)} Pre-market checklist</h3></div>
      <div class="ck-l" id="ckl">${checklist()}</div>
      <input class="inp" id="ck-add" style="margin-top:10px" placeholder="Add a step and press Enter" maxlength="80"></div>
    <div class="card glide" style="--i:3"><div class="card-h"><h3>${icon('target', 16)} Game plan</h3><p>Written before the open, read before every entry.</p></div>
      <div class="fld"><span>Daily bias</span>${segT('bias', ['Bullish', 'Bearish', 'Neutral'], D.bias)}</div>
      <div class="row2"><label class="fld"><span>Draw on liquidity</span><input class="inp" data-k="dol" value="${v('dol')}" placeholder="PDH, Asia low, EQH…"></label>
        <label class="fld"><span>News / events</span><input class="inp" data-k="news" value="${v('news')}" placeholder="CPI 8:30, FOMC…"></label></div>
      <label class="fld"><span>Key levels</span><textarea class="inp" data-k="levels" rows="2" style="min-height:64px" placeholder="HTF FVG, old highs/lows, NWOG…">${v('levels')}</textarea></label>
      <label class="fld"><span>Game plan</span><textarea class="inp" data-k="plan" placeholder="If London sweeps the Asia low and shifts on the 5m, look for the FVG long toward PDH…">${v('plan')}</textarea></label>
      <div class="row2"><label class="fld"><span>One rule for today</span><input class="inp" data-k="rule" value="${v('rule')}" placeholder="No entries before 9:50"></label>
        <label class="fld"><span>What I will not do</span><input class="inp" data-k="avoid" value="${v('avoid')}" placeholder="Chase a missed entry"></label></div></div>
    <div class="card glide" style="--i:4"><div class="card-h"><h3>${icon('sparkle', 16)} Intention</h3><p>One sentence you will hold yourself to today.</p></div>
      <input class="inp" data-k="intention" value="${v('intention')}" placeholder="Today I only take A+ setups.">
      <div class="chips" style="margin-top:10px">${cfg.intents.map(x => `<button type="button" class="chip" data-int="${esc(x)}">${esc(x)}</button>`).join('')}</div></div>
    <div class="card glide" style="--i:5"><div class="card-h"><h3>${icon('layers', 16)} Recent sessions</h3></div><div id="ssr">${recent()}</div></div>`;
}

// ---------- saving: one patch with everything on the form, so concurrent saves never undo each other ----------
function collect(extra = {}) {
  const p = { bias: segVal(root, 'bias') };
  $$('[data-k]', root).forEach(el => (p[el.dataset.k] = el.value));
  const r = {};
  READY.forEach(k => { const v = +segVal(root, 'r-' + k); if (v) r[k] = v; });
  p.ready = Object.keys(r).length ? r : null;
  return { ...p, ...extra };
}
async function save(extra) {
  clearTimeout(timer); timer = 0;
  try { await saveDay(day, collect(extra)); } catch (e) { toast('Could not save: ' + e.message, { err: true }); }
}
const later = () => { clearTimeout(timer); timer = setTimeout(save, 450); };

function render(el) {
  root = el; day = sessionDay();
  el.innerHTML = `<div class="pg"><div class="ph"><div><h1>Start session</h1><p>${dateLabel(day, { weekday: 'long', day: 'numeric', month: 'long' })} · get ready, then trade the plan.</p></div>
      <div class="ph-r"><button class="btn sm" data-go="journal/${day}">${icon('journal', 14)} Today’s journal</button></div></div>
    <div class="ss"><div style="display:grid;gap:14px;min-width:0"><div class="card glide" style="--i:0">${clocks()}</div>${form()}</div>
      <div class="ss-side" id="ssd" style="display:grid;gap:14px">${side()}</div></div>
    <div class="stick" id="stk">${stick()}</div></div>`;
  el.addEventListener('input', e => {
    const g = e.target.closest('[data-seg]');
    if (e.target.id === 'ck-add') return;
    if (g?.dataset.seg.startsWith('r-')) { const k = g.dataset.seg.slice(2); $('#rv-' + k, el).textContent = segVal(el, g.dataset.seg) || '–'; }
    later();
  });
  el.addEventListener('keydown', e => {
    if (e.target.id !== 'ck-add' || e.key !== 'Enter') return;
    const v = e.target.value.trim().slice(0, 80);
    if (!v) return;
    if (!cfg.routine.includes(v)) { cfg.routine.push(v); saveCfg(); }
    e.target.value = ''; $('#ckl', el).innerHTML = checklist(); refresh();
  });
  el.addEventListener('click', e => {
    const rm = e.target.closest('[data-rm]'), ck = e.target.closest('[data-ck]'), it = e.target.closest('[data-int]');
    const routine = () => (S.days[day]?.routine || []).slice();
    if (rm) {
      e.stopPropagation();
      const x = rm.dataset.rm, i = cfg.routine.indexOf(x);
      cfg.routine.splice(i, 1); saveCfg(); $('#ckl', el).innerHTML = checklist(); refresh();
      return toast(`Removed “${x}”`, { action: 'Undo', onAction: () => { cfg.routine.splice(i, 0, x); saveCfg(); if (root) { $('#ckl', root).innerHTML = checklist(); refresh(); } } });
    }
    if (ck) { const x = ck.dataset.ck, r = routine(); return save({ routine: r.includes(x) ? r.filter(y => y !== x) : [...r, x] }); }
    if (it) { $('[data-k="intention"]', el).value = it.dataset.int; return save(); }
    if (e.target.closest('#ss-go')) { save({ live: Date.now(), ended: null }); return toast('Session started. Trade your plan.'); }
    if (e.target.closest('#ss-end')) { save({ ended: Date.now() }); return toast('Session ended. Review it while it’s fresh.', { action: 'Review', onAction: () => (location.hash = '#/journal/' + day) }); }
    if (e.target.closest('#ss-resume')) save({ ended: null });
  });
  iv = setInterval(() => {
    if (!root) return;
    tickClocks(root);
    const D = S.days[day], t = $('#st-el', root);
    if (t && D?.live) t.textContent = elapsed(Date.now() - D.live);
    if (++n % 20 === 0) $('#ssd', root).innerHTML = side(); // killzone countdowns
  }, 1000);
}
// Saves elsewhere (or here) changed the day: redraw everything except the fields being typed in.
function refresh() {
  if (!root) return;
  $('#ssd', root).innerHTML = side(); $('#stk', root).innerHTML = stick(); $('#ssr', root).innerHTML = recent();
  const l = $('#ckl', root); if (l) l.innerHTML = checklist();
}
function destroy() { if (timer) save(); clearInterval(iv); root = null; }
export default { render, refresh, destroy };
