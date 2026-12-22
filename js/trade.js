// Trade detail, the full-page trade form (live risk maths, limits, execution, psychology) and chart viewer (drawing lives in draw.js).
import { rOf, usdOf, riskOf, plannedRR, stopPts, dirOf, sizeFor, outcome, sessionAt, minutesBetween, stats, SESSIONS } from './core.js';
import { S, cfg, saveCfg, saveTrade, deleteTrade, loadImgs, putImg, instruments, demoOf, demoTrades, sizeOf, acctName, inAcct } from './db.js';
import { acctOptions } from './parts.js';
import { $, $$, esc, fR, f$, fN, fu, uv, pct, plural, tone, icon, sheet, pushLayer, topLayer, closeLayer, toast, seg, segVal, chips, chipVals, rate, tog, num, uid, today, nowHM, relDay, dateLabel, compress } from './ui.js';
import { shareTrade } from './share.js';
import { panzoom, redraw } from './draw.js';
import { hiLoWarn, moveText, pathBar } from './exits.js';

const TFS = ['', 'HTF', 'Weekly', 'Daily', '4H', '1H', '15m', '5m', '1m', 'Entry', 'Result'];
const segT = (...a) => seg(...a).replace('data-seg=', 'data-toggle data-seg=');
const SECTIONS = [
  ['when', 'When and what', 'Date, times, instrument and session.', 'var(--cyan)'],
  ['prices', 'Prices', 'Entry, stop, target and exit. R and P&amp;L work themselves out.', 'var(--blue)'],
  ['setup', 'Setup and model', 'What you saw, and how many boxes it ticked.', 'var(--green)'],
  ['exec', 'Execution', 'Did you do what you said you would?', 'var(--orange)'],
  ['psych', 'Psychology', 'How you felt and what slipped. Honest answers pay off here.', 'var(--amber)'],
  ['charts', 'Charts', 'Drop, paste or pick. Click one to draw on it.', 'var(--violet)'],
  ['notes', 'Notes', 'Why you took it, and the review after.', 'var(--pink)'],
  ['account', 'Account', 'Which account it counts for. Backtesting accounts stay out of your stats.', 'var(--t2)'],
];
const FAST = ['when', 'prices', 'setup'];
const EXEC = [['stop', 'Honoured my stop'], ['plan', 'Exited as planned'], ['revenge', 'Revenge trade'], ['limit', 'Over my trade limit']];
const ynv = v => (v === true ? 'yes' : v === false ? 'no' : '');

// =================== detail ===================
export async function openTrade(id) {
  const { L, body } = sheet('<div class="sheet-b"><p class="empty">Loading…</p></div>');
  await showDetail(L, body, id);
}
async function showDetail(L, body, id) {
  const t = S.trades.find(x => x.id === id);
  if (!t) { closeLayer(); return; }
  // An unreadable chart mustn't keep the trade from opening.
  const imgs = await loadImgs(t).catch(() => []), r = rOf(t), u = usdOf(t), v = uv(t), o = outcome(r), d = dirOf(t), risk = riskOf(t), rr = plannedRR(t), held = minutesBetween(t.time, t.timeOut);
  const model = [...new Set([...cfg.model, ...(t.model || [])])], bt = t.test === 'back', size = sizeOf(t);
  const ex = EXEC.filter(([k]) => t.exec?.[k] === true || t.exec?.[k] === false);
  const good = (t.emotions || []).filter(e => !cfg.hurt.includes(e)), bad = (t.emotions || []).filter(e => cfg.hurt.includes(e));
  const rated = [['Confidence', t.conf], ['Focus', t.focus], ['Setup quality', t.setupRating]].filter(x => x[1]);
  body.innerHTML = `
    <div class="sheet-h"><button class="btn sm" data-close>${icon('left', 14)} Close</button><b>${esc(t.setup || 'Trade')}</b><button class="btn sm" id="ed">${icon('edit', 14)} Edit</button></div>
    <div class="sheet-b">
      <div class="td-hero"><div><div class="lbl">${esc(relDay(t.date))}${t.time ? ' · ' + esc(t.time) : ''}${t.timeOut ? '–' + esc(t.timeOut) : ''}</div>
        <div class="big mono ${tone(v ?? r)}" style="margin-top:10px">${v != null ? fu(v) : r == null ? 'Open' : fR(r)}</div><div class="mono t2" style="margin-top:6px">${cfg.unit === 'R' ? f$(u) : fR(r)}</div></div>
        <span class="pill c" style="--c:${o === 'win' ? 'var(--green)' : o === 'loss' ? 'var(--red)' : 'var(--t2)'}">${{ win: 'Win', loss: 'Loss', be: 'Breakeven', open: 'Open' }[o]}</span></div>
      <div class="td-meta">${t.setup && !bt ? `<button class="pill c" style="--c:var(--ac2)" data-act="setup" data-k="${esc(t.setup)}" data-tip="How this setup does">${icon('book', 12)} ${esc(t.setup)}</button>` : ''}${[t.instrument, d ? (d > 0 ? 'Long' : 'Short') : '', t.session, t.grade && 'Grade ' + t.grade, t.bias && 'Bias ' + t.bias, t.htf && t.ltf ? `${t.htf} → ${t.ltf}` : t.htf || t.ltf, !bt && acctName(t)].filter(Boolean).map(x => `<span class="pill">${esc(x)}</span>`).join('')}
        ${bt ? `<span class="pill c" style="--c:var(--amber)">Backtest · ${esc(acctName(t))}</span>` : ''}
        ${t.rules === false ? '<span class="pill c" style="--c:var(--red)">Rule broken</span>' : '<span class="pill c" style="--c:var(--green)">Rules followed</span>'}</div>
      ${imgs.length ? `<div class="gal"><button class="gal-main" id="gm" aria-label="Open chart full screen"><img src="${imgs[0].data}" alt="Chart">${imgs[0].tf ? `<span class="pill gal-tf">${esc(imgs[0].tf)}</span>` : ''}</button>
        ${imgs.length > 1 ? `<div class="gal-th">${imgs.map((im, i) => `<button class="${i ? '' : 'on'}" data-g="${i}" aria-label="Chart ${i + 1}"><img src="${im.data}" alt=""></button>`).join('')}</div>` : ''}</div>` : ''}
      <div class="kv" style="margin-top:14px">
        ${[['Entry', fN(t.entry)], ['Stop', fN(t.stop)], ['Target', fN(t.target)], ['Exit', fN(t.exit)], ['Size', t.contracts ? `${t.contracts} ct` : '—'], ['Stop pts', fN(stopPts(t))],
          ['Risk', f$(risk, false)], ['Risk %', size && risk ? pct(risk / size, 2) : '—'], ['Planned', rr == null ? '—' : '1:' + fN(rr, 1)], ['Fees', t.fees ? f$(t.fees, false) : '—'],
          ['Held', held == null ? '—' : held + ' min'], ['P&L', f$(u)], ...rated.map(([k, x]) => [k, x + '/10'])].map(([k, x]) => `<div><small>${k}</small><b>${x}</b></div>`).join('')}</div>
      ${pathBar(t)}
      ${ex.length ? `<div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--orange)"></span>Execution</div><div class="mlist">${ex.map(([k, l]) => {
        const good = k === 'stop' || k === 'plan' ? t.exec[k] : !t.exec[k];
        return `<div class="${good ? 'on' : ''}"><span class="ck" style="${good ? '' : 'border-color:var(--red);color:var(--red)'}">${icon(good ? 'check' : 'x', 11, 3)}</span>${l}: ${t.exec[k] ? 'yes' : 'no'}</div>`;
      }).join('')}</div></div>` : ''}
      <div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--green)"></span>Model · ${(t.model || []).length}/${model.length}</div>
        <div class="mlist">${model.map(m => `<div class="${(t.model || []).includes(m) ? 'on' : ''}"><span class="ck">${(t.model || []).includes(m) ? icon('check', 11, 3) : ''}</span>${esc(m)}</div>`).join('')}</div></div>
      ${t.mistakes?.length || t.emotions?.length ? `<div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--amber)"></span>Psychology</div><div class="chips">
        ${(t.mistakes || []).map(m => `<span class="pill c" style="--c:var(--red)">${esc(m)}</span>`).join('')}${bad.map(m => `<span class="pill c" style="--c:var(--amber)">${esc(m)}</span>`).join('')}${good.map(m => `<span class="pill c" style="--c:var(--green)">${esc(m)}</span>`).join('')}</div></div>` : ''}
      ${t.why ? `<div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--cyan)"></span>Why I took it</div><p class="prose">${esc(t.why)}</p></div>` : ''}
      ${t.notes ? `<div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--violet)"></span>Review</div><p class="prose">${esc(t.notes)}</p></div>` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:26px">
        ${bt ? '' : `<button class="btn" data-go="journal/${t.date}">${icon('journal', 15)} Open day</button>`}<button class="btn" id="dup">${icon('copy', 15)} Duplicate</button>
        <button class="btn" id="sh">${icon('share', 15)} Share</button><button class="btn danger" id="del">${icon('trash', 15)} Delete</button></div>
    </div>`;
  body.scrollTop = 0;
  let gi = 0;
  const gm = $('#gm', body);
  if (gm) gm.onclick = () => viewer(imgs, gi, { onDraw: async im => { // drawings stay editable: the original and the shapes are saved with the picture
    if (!await redraw(im)) return false;
    const { id, data, ...rest } = im; await putImg(id, data, rest);
    const k = imgs.indexOf(im); if (k === gi) $('img', gm).src = data; const th = $(`[data-g="${k}"] img`, body); if (th) th.src = data;
    return true;
  } });
  $$('[data-g]', body).forEach(b => (b.onclick = () => {
    gi = +b.dataset.g; $('img', gm).src = imgs[gi].data;
    $('.gal-tf', gm)?.remove();
    if (imgs[gi].tf) gm.insertAdjacentHTML('beforeend', `<span class="pill gal-tf">${esc(imgs[gi].tf)}</span>`);
    $$('[data-g]', body).forEach(x => x.classList.toggle('on', x === b));
  }));
  $('#ed', body).onclick = async () => { await closeLayer(); tradeForm(id, { reopen: true }); };
  $('#sh', body).onclick = () => shareTrade(id);
  $('#dup', body).onclick = async () => { await closeLayer(); tradeForm(null, { dup: t }); };
  $('#del', body).onclick = async () => {
    if (!confirm('Delete this trade and its charts?')) return;
    try { const undo = await deleteTrade(id); await closeLayer(); toast('Trade deleted', { action: 'Undo', onAction: () => undo?.() }); }
    catch (e) { toast('Delete failed: ' + e.message, { err: true }); }
  };
}

// =================== form (full page) ===================
export async function tradeForm(id, { date, dup, reopen, demo } = {}) { // demo: the backtesting account a new trade goes to
  let t, imgs = [];
  if (id) {
    const x = S.trades.find(y => y.id === id);
    if (!x) return toast('That trade no longer exists', { err: true });
    t = structuredClone(x);
    try { imgs = await loadImgs(t); } catch (e) { return toast('Could not read this trade’s charts: ' + e.message, { err: true }); } // opening without them would drop them on save
  } else if (dup) {
    t = { ...structuredClone(dup), id: uid(), date: today(), time: nowHM(), timeOut: '', exit: null, hi: null, lo: null, pnl: null, imgIds: [], mistakes: [], emotions: [], notes: '', why: '',
      rules: true, exec: {}, conf: null, focus: null, created: undefined, updated: undefined };
    if (t.test === 'back') Object.assign(t, { date: dup.date, time: '' }); // a backtest carries on where it was, not today
    t.session = sessionAt(t.date, t.time);
  } else {
    const bt = cfg.demos.find(x => x.id === demo), last = bt ? demoTrades(bt)[0] : S.trades.find(x => x.test !== 'back');
    const d = date || (bt && last?.date) || today(), tm = !bt && d === today() ? nowHM() : '';
    const taken = S.trades.filter(x => x.date === d && x.test !== 'back').length;
    const inst = last?.instrument && cfg.pv[last.instrument] != null ? last.instrument : instruments()[0] || '';
    t = { id: uid(), date: d, time: tm, timeOut: '', instrument: inst, session: sessionAt(d, tm), setup: '', bias: (!bt && S.days[d]?.bias) || '', grade: '',
      model: [], mistakes: [], emotions: [], rules: true, imgIds: [],
      ...inAcct(bt ? bt.id : cfg.props.some(p => p.id === last?.acct && p.status === 'active') ? last.acct : ''),
      exec: { limit: !bt && cfg.maxTrades && taken >= cfg.maxTrades ? true : null } };
  }
  const { L, body } = sheet('', { cls: 'full' });
  mountForm(L, body, t, imgs, async saved => {
    L.guard = null; await closeLayer();
    if (!saved) return;
    if (reopen) openTrade(saved.id);
    else toast(id ? 'Trade updated' : 'Trade saved', { action: 'View', onAction: () => openTrade(saved.id) });
  });
}

const NUMS = ['entry', 'stop', 'target', 'exit', 'hi', 'lo', 'contracts', 'fees', 'risk', 'pnl'];
function mountForm(L, body, t, imgs, done) {
  const removed = [], insts = [...new Set([...instruments(), t.instrument].filter(Boolean))];
  const setups = [...new Set([...cfg.setups, ...S.trades.map(x => x.setup)].filter(Boolean))];
  const model = [...new Set([...cfg.model, ...(t.model || [])])], mist = [...new Set([...cfg.mistakes, ...(t.mistakes || [])])], hurt = cfg.hurt;
  const good = [...new Set([...cfg.emotions, ...(t.emotions || [])])].filter(e => !hurt.includes(e));
  let dirty = false, sesTouched = !!t.session && !!t.updated, rulesTouched = !!t.updated;
  const n = v => v ?? '';
  const hidden = () => new Set(cfg.fast ? SECTIONS.map(s => s[0]).filter(k => !FAST.includes(k)) : cfg.formHide);
  const sec = (k, inner) => {
    const [, h, p, c] = SECTIONS.find(s => s[0] === k);
    return `<section class="fp-sec ${hidden().has(k) ? 'off' : ''}" data-s="${k}"><header><h4><span class="dotc" style="--c:${c}"></span>${h}</h4><p>${p}</p></header><div style="min-width:0">${inner}</div></section>`;
  };
  body.innerHTML = `<form id="tf" autocomplete="off" novalidate>
    <div class="sheet-h"><button type="button" class="btn sm" id="cx">${icon('x', 14)} Cancel</button><b id="fh"></b>
      <div style="display:flex;gap:6px;align-items:center">
        <button type="button" class="btn sm ghost" id="ffast" aria-label="Switch between fast log and the full form" data-tip="Fast log shows only when, prices and setup">${icon('bolt', 14)}<span class="only-d" id="ffl">${cfg.fast ? 'Full form' : 'Fast log'}</span></button>
        <button type="button" class="btn sm ghost icon" id="fcz" aria-label="Choose form sections" data-tip="Choose sections">${icon('sliders', 15)}</button>
        <button class="btn sm ac" type="submit">Save</button></div></div>
    <div class="fp"><div class="fp-grid"><div style="min-width:0"><div id="fw"></div>
      ${sec('when', `<div class="row3"><label class="fld"><span>Date</span><input class="inp" type="date" name="date" value="${esc(t.date)}" required></label>
          <label class="fld"><span>Entry time</span><input class="inp" type="time" name="time" value="${esc(t.time || '')}"></label>
          <label class="fld"><span>Exit time</span><input class="inp" type="time" name="timeOut" value="${esc(t.timeOut || '')}"></label></div>
        <div class="fld"><span>Instrument</span>${chips('inst', insts, [t.instrument], 'var(--cyan)', true)}</div>
        <div class="fld"><span>Session · picked from the entry time</span>${segT('session', SESSIONS, t.session, 'sm')}</div>`)}
      ${sec('prices', `<div class="row4">${['entry', 'stop', 'target', 'exit'].map(k => `<label class="fld"><span>${k[0].toUpperCase() + k.slice(1)}</span><input class="inp num" name="${k}" inputmode="decimal" value="${n(t[k])}" placeholder="0.00"></label>`).join('')}</div>
        <div class="row4"><label class="fld"><span>Contracts</span><input class="inp num" name="contracts" inputmode="decimal" value="${n(t.contracts)}" placeholder="1"></label>
          <label class="fld"><span>Fees $</span><input class="inp num" name="fees" inputmode="decimal" value="${n(t.fees)}" placeholder="0"></label>
          <label class="fld"><span>Risk $ <span class="t3">no contracts</span></span><input class="inp num" name="risk" inputmode="decimal" value="${n(t.risk)}"></label>
          <label class="fld"><span>Actual P&amp;L $ <span class="t3">optional</span></span><input class="inp num" name="pnl" inputmode="decimal" value="${n(t.pnl)}" placeholder="partials"></label></div>
        <div class="calc" id="calc"></div><div id="cw"></div>`)}
      ${sec('setup', `<label class="fld"><span>Setup</span><input class="inp" name="setup" value="${esc(t.setup || '')}" placeholder="Sweep → MSS → FVG" list="dl-setups"></label>
        <datalist id="dl-setups">${setups.map(s => `<option value="${esc(s)}"></option>`).join('')}</datalist>
        <div class="fld">${chips('setupq', cfg.setups, [t.setup], 'var(--green)', true)}</div>
        <div class="row2"><div class="fld"><span>Bias</span>${segT('bias', ['Bullish', 'Bearish', 'Neutral'], t.bias, 'sm')}</div><div class="fld"><span>Grade</span>${segT('grade', ['A+', 'A', 'B', 'C'], t.grade, 'sm')}</div></div>
        <div class="row2"><div class="fld"><span>Bias timeframe</span>${segT('htf', ['W', 'D', '4H', '1H'], t.htf, 'sm')}</div><div class="fld"><span>Entry timeframe</span>${segT('ltf', ['15m', '5m', '3m', '1m'], t.ltf, 'sm')}</div></div>
        <div class="fld"><span>Confluences · <b id="mc">${(t.model || []).length}/${model.length}</b></span>${chips('model', model, t.model || [], 'var(--green)')}</div>`)}
      ${sec('exec', `<div class="row2">${[['hi', 'Highest price'], ['lo', 'Lowest price']].map(([k, l]) => `<label class="fld"><span>${l} <span class="t3">while you were in</span></span><input class="inp num" name="${k}" inputmode="decimal" value="${n(t[k])}" placeholder="optional"></label>`).join('')}</div>
        <p class="hint" id="xh" style="margin:-4px 0 14px"></p>` + EXEC.map(([k, l]) => `<div class="yn"><span>${l}</span>${segT('x-' + k, [['yes', 'Yes'], ['no', 'No']], ynv(t.exec?.[k]), 'sm')}</div>`).join(''))}
      ${sec('psych', `${[['conf', 'Confidence'], ['focus', 'Focus'], ['setupRating', 'Setup quality']].map(([k, l]) => `<div class="rt"><span>${l}</span>${rate(k, t[k])}<b id="rv-${k}">${t[k] || '–'}</b></div>`).join('')}
        <div class="fld" style="margin-top:14px"><span>Felt good</span>${chips('emotions', good, t.emotions || [], 'var(--green)')}</div>
        <div class="fld"><span>Felt off</span>${chips('hurt', hurt, t.emotions || [], 'var(--amber)')}</div>
        <div class="fld"><span>Mistakes</span>${chips('mistakes', mist, t.mistakes || [], 'var(--red)')}</div>
        <div class="tog-r" style="border:1px solid var(--b2);border-radius:12px;padding:10px 14px"><span><b style="font-weight:550">Followed my rules</b><br><small class="t3">Turns off by itself when you tag a mistake</small></span>
          <button type="button" class="tog ${t.rules !== false ? 'on' : ''}" data-tog="rules" role="switch" aria-checked="${t.rules !== false}" aria-label="Followed my rules"></button></div>`)}
      ${sec('charts', `<div class="thumbs" id="th"></div><label class="drop" id="drop" style="margin-top:12px">${icon('image', 22)}<b>Drop charts here</b>or click to pick · Ctrl+V pastes a screenshot<input type="file" accept="image/*" multiple hidden id="fi"></label>`)}
      ${sec('notes', `<label class="fld"><span>Why I took it</span><textarea class="inp" name="why" placeholder="Swept the Asia low into the H1 FVG, MSS on the 5m, entered on the retrace…">${esc(t.why || '')}</textarea></label>
        <label class="fld"><span>Review</span><textarea class="inp" name="notes" placeholder="What happened, and what I would do differently">${esc(t.notes || '')}</textarea></label>`)}
      ${sec('account', `<label class="fld"><span>Account</span><select class="inp" name="acct">${acctOptions(t.test === 'back' ? demoOf(t).id : t.acct)}</select></label>
        ${cfg.props.length ? '' : '<p class="hint">Add prop accounts on the Prop desk to track evaluations and payouts here.</p>'}`)}
    </div><aside class="fp-side"><div class="td" id="tdc"></div></aside></div></div>
    <div class="fp-save"><button type="button" class="btn" id="cx2">Cancel</button><button class="btn ac" type="submit">Save trade</button></div></form>`;
  const f = $('#tf', body);
  body.scrollTop = 0;
  L.guard = () => !dirty || confirm('Discard your changes to this trade?');

  // The $ at risk when neither a stop with contracts nor a risk $ says so: your default, or your usual % of the account it's on.
  const defRisk = o => (o.test !== 'back' && cfg.riskUsd) || (sizeOf(o) ? +((sizeOf(o) * (cfg.riskPct || 1)) / 100).toFixed(2) : null);
  const yn = k => { const v = segVal(f, 'x-' + k); return v === 'yes' ? true : v === 'no' ? false : null; };
  const read = () => {
    const fd = new FormData(f), o = { ...t };
    for (const k of ['date', 'time', 'timeOut', 'setup', 'notes', 'why']) o[k] = String(fd.get(k) || '').trim();
    for (const k of NUMS) o[k] = num(fd.get(k));
    o.instrument = chipVals(f, 'inst')[0] || t.instrument || '';
    o.pv = cfg.pv[o.instrument] ?? (o.instrument === t.instrument ? t.pv ?? null : null); // an instrument since removed from the profile keeps its $ value
    for (const k of ['session', 'bias', 'grade', 'htf', 'ltf']) o[k] = segVal(f, k);
    for (const k of ['conf', 'focus', 'setupRating']) o[k] = +segVal(f, k) || null;
    o.model = chipVals(f, 'model'); o.mistakes = chipVals(f, 'mistakes');
    o.emotions = [...new Set([...chipVals(f, 'emotions'), ...chipVals(f, 'hurt')])];
    o.exec = Object.fromEntries(EXEC.map(([k]) => [k, yn(k)]));
    o.rules = $('[data-tog="rules"]', f).classList.contains('on');
    Object.assign(o, inAcct(String(fd.get('acct') || '')));
    // No stop and no risk $: use the default risk, as imports do, or the trade has no R and drops out of every stat
    if (o.risk == null && riskOf(o) == null) o.risk = defRisk(o);
    return o;
  };
  // The sticky summary card beside the form.
  const side = o => {
    const d = dirOf(o), r = rOf(o), v = uv(o), u = usdOf(o);
    const rows = [['Setup', esc(o.setup || '—')], ['Grade', esc(o.grade || '—')], ['Model', `${o.model.length}/${model.length}`],
      ['Rules', o.rules ? '<span class="up">kept</span>' : '<span class="dn">broken</span>'], ['Charts', imgs.length || '—'],
      ['Account', o.test === 'back' ? `<span style="color:var(--amber)">${esc(acctName(o))}</span>` : esc(acctName(o) || 'Personal')]];
    return `<div class="td-box"><small>${esc(o.date ? dateLabel(o.date) : '—')}${o.time ? ' · ' + esc(o.time) : ''}${o.session ? ' · ' + esc(o.session) : ''}</small>
        <div class="td-sym"><b>${esc(o.instrument || '—')}</b>${d ? `<span class="pill c" style="--c:${d > 0 ? 'var(--green)' : 'var(--red)'}">${d > 0 ? 'Long' : 'Short'}</span>` : ''}</div></div>
      <div class="td-box"><small>Result</small><div class="td-res"><b class="${tone(v ?? r)}">${v != null ? fu(v) : r != null ? fR(r) : '—'}</b><span class="mono t3" style="font-size:12px">${cfg.unit === 'R' ? (u == null ? '' : f$(u)) : r == null ? '' : fR(r)}</span></div></div>
      <div class="td-box">${rows.map(([k, x]) => `<div class="kvl" style="padding:4px 0"><span>${k}</span><b>${x}</b></div>`).join('')}</div>
      <button class="btn ac wide" type="submit">${icon('check', 15, 2.2)} Save trade</button><p class="hint" style="text-align:center;margin:0">Ctrl + Enter saves</p>`;
  };
  const calc = () => {
    const o = read(), sp = stopPts(o), risk = riskOf(o), r = rOf(o), u = usdOf(o), rr = plannedRR(o), d = dirOf(o);
    const bal = sizeOf(o), rp = bal && risk ? risk / bal : null, budget = bal ? (bal * (cfg.riskPct || 1)) / 100 : cfg.riskUsd;
    const size = sizeFor(budget, sp, o.pv);
    $('#fh', f).textContent = `${t.updated ? 'Edit' : 'Log a'} ${o.test === 'back' ? 'backtest ' : ''}trade`;
    f.risk.placeholder = defRisk(o) ?? '—';
    $('#calc', f).innerHTML = [
      ['Direction', d ? `<span class="${d > 0 ? 'up' : 'dn'}">${d > 0 ? 'LONG' : 'SHORT'}</span>` : '—'], ['Stop', sp ? fN(sp) + ' pts' : '—'],
      ['Risk', risk ? f$(risk, false) : '—'], ['Risk %', rp == null ? '—' : `<span class="${rp > (cfg.maxRiskPct || 2) / 100 ? 'dn' : ''}">${pct(rp, 2)}</span>`],
      ['Planned', rr == null ? '—' : `<span class="${rr < 0 ? 'dn' : ''}">1:${fN(rr, 1)}</span>`], ['Result', `<span class="${tone(r)}">${r == null ? '—' : fR(r)}</span>`],
      ['P&L', `<span class="${tone(u)}">${f$(u)}</span>`], [`Size @${bal ? (cfg.riskPct || 1) + '%' : 'risk $'}`, size == null ? '—' : `${size} ct`],
    ].map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('');
    const far = hiLoWarn(o) || (o.exit != null && moveText(o));
    $('#xh', f).textContent = far || 'Read them off the chart, from entry to exit. Analytics → Exits then shows if your targets and stops fit.'; $('#xh', f).classList.toggle('dn', !!hiLoWarn(o));
    const w = [];
    if (rp != null && rp > (cfg.maxRiskPct || 2) / 100) w.push(['', `This trade risks ${pct(rp, 1)} of your account, above your ${cfg.maxRiskPct || 2}% max.`]);
    if (size === 0 && sp) w.push(['amber', `Your stop is too wide for ${cfg.riskPct || 1}% risk on ${esc(o.instrument)}. Even 1 contract is over budget.`]);
    if (rr != null && rr < 0) w.push(['', 'Target is on the wrong side of your entry.']);
    if (o.exit != null && o.entry != null && o.stop == null) w.push(['amber', 'Add your stop to calculate R.']);
    if (o.contracts > 0 && o.pv == null) w.push(['amber', `No $ per point set for ${esc(o.instrument)}. Add it in your profile or use Risk $.`]);
    $('#cw', f).innerHTML = w.map(([c, m]) => `<div class="warn ${c}">${icon('alert', 16)}<span>${m}</span></div>`).join('');
    // Day limits, not counting this trade. Backtests never count.
    const others = S.trades.filter(x => x.date === o.date && x.id !== o.id && x.test !== 'back'), ds = stats(others), fw = [];
    if (o.test !== 'back' && cfg.dailyLossR && ds.totR <= -cfg.dailyLossR) fw.push(['', `Daily loss limit already hit on this day (${fR(ds.totR)}). Logging a trade you already took is fine, but don’t take a new one.`]);
    if (o.test !== 'back' && cfg.maxTrades && others.length >= cfg.maxTrades) fw.push(['amber', `${plural(others.length, 'trade')} already logged this day. Your max is ${cfg.maxTrades}.`]);
    $('#fw', f).innerHTML = fw.map(([c, m]) => `<div class="warn ${c}" style="margin:0 0 6px">${icon('alert', 16)}<span>${m}</span></div>`).join('');
    $('#mc', f).textContent = `${o.model.length}/${model.length}`;
    $('#tdc', f).innerHTML = side(o);
  };
  const thumbs = () => {
    $('#th', f).innerHTML = imgs.map((im, i) => `<div class="th"><button type="button" class="th-img" data-draw="${i}" aria-label="Draw on chart ${i + 1}"><img src="${im.data}" alt=""></button>
      <button type="button" class="th-x" data-rm="${i}" aria-label="Remove chart ${i + 1}">${icon('x', 13, 2)}</button>
      <select data-tf="${i}" aria-label="Timeframe">${TFS.map(x => `<option value="${x}" ${x === (im.tf || '') ? 'selected' : ''}>${x || 'Timeframe'}</option>`).join('')}</select></div>`).join('');
  };
  const addFiles = async files => {
    const pics = files.filter(x => x.type.startsWith('image/'));
    if (!pics.length) return;
    for (const file of pics) { try { imgs.push({ id: uid(), data: await compress(file), tf: imgs.length ? '' : 'Entry', dirty: true }); } catch (err) { toast(err.message, { err: true }); } }
    dirty = true; thumbs(); calc();
    if ($('[data-s="charts"]', f).classList.contains('off')) toast(pics.length > 1 ? `${pics.length} charts added` : 'Chart added');
  };
  const applyHide = () => { const h = hidden(); $$('.fp-sec', f).forEach(s => s.classList.toggle('off', h.has(s.dataset.s))); $('#ffl', f).textContent = cfg.fast ? 'Full form' : 'Fast log'; };
  $('#fi', f).onchange = e => { addFiles([...e.target.files]); e.target.value = ''; };
  const drop = $('#drop', f);
  body.addEventListener('dragover', e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); drop.classList.add('over'); } });
  body.addEventListener('dragleave', e => { if (!body.contains(e.relatedTarget)) drop.classList.remove('over'); });
  body.addEventListener('drop', e => { if (!e.dataTransfer?.files?.length) return; e.preventDefault(); drop.classList.remove('over'); addFiles([...e.dataTransfer.files]); });
  // Paste anywhere while the form is the top layer, not only when a field has focus.
  const onPaste = e => {
    if (topLayer() !== L) return;
    const files = [...(e.clipboardData?.items || [])].filter(i => i.type.startsWith('image/')).map(i => i.getAsFile()).filter(Boolean);
    if (files.length) { e.preventDefault(); addFiles(files); }
  };
  addEventListener('paste', onPaste);
  L.onClose = () => removeEventListener('paste', onPaste);
  f.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); f.requestSubmit(); } });
  f.addEventListener('input', e => {
    dirty = true;
    const el = e.target, g = el.closest('[data-seg]');
    if (el.closest('[data-seg="session"]')) sesTouched = true;
    if ((el.name === 'date' || el.name === 'time') && !sesTouched) {
      const s = sessionAt(f.date.value, f.time.value);
      $$('[data-seg="session"] button', f).forEach(b => { b.classList.toggle('on', b.dataset.v === s); b.setAttribute('aria-checked', b.dataset.v === s); });
    }
    if (g?.classList.contains('rate')) $('#rv-' + g.dataset.seg, f).textContent = segVal(f, g.dataset.seg) || '–';
    if (el.closest('[data-chips="setupq"]')) f.setup.value = chipVals(f, 'setupq')[0] || '';
    if (el.name === 'setup') $$('[data-chips="setupq"] .chip', f).forEach(c => c.classList.toggle('on', c.dataset.v === el.value.trim()));
    if (el.dataset?.tog === 'rules') rulesTouched = true;
    if (el.closest('[data-chips="mistakes"]') && !rulesTouched) $('[data-tog="rules"]', f).classList.toggle('on', !chipVals(f, 'mistakes').length);
    if (el.dataset?.tf !== undefined) { imgs[+el.dataset.tf].tf = el.value; imgs[+el.dataset.tf].tfDirty = true; }
    calc();
  });
  f.addEventListener('change', e => { if (e.target.dataset?.tf !== undefined) { imgs[+e.target.dataset.tf].tf = e.target.value; imgs[+e.target.dataset.tf].tfDirty = true; dirty = true; } });
  f.addEventListener('click', async e => {
    const rm = e.target.closest('[data-rm]'), dr = e.target.closest('[data-draw]');
    if (rm) { const [im] = imgs.splice(+rm.dataset.rm, 1); if ((t.imgIds || []).includes(im.id)) removed.push(im.id); dirty = true; thumbs(); calc(); }
    if (dr && await redraw(imgs[+dr.dataset.draw])) { imgs[+dr.dataset.draw].dirty = true; dirty = true; thumbs(); }
    if (e.target.closest('#ffast')) { cfg.fast = !cfg.fast; saveCfg(); applyHide(); }
    if (e.target.closest('#fcz')) {
      const { body: b } = sheet(`<div class="sheet-h"><b>Form sections</b><button class="btn sm" data-close>Done</button></div><div class="sheet-b">
        <p class="hint" style="margin:0 0 8px">Hide what you never fill in. Fast log shows only when, prices and setup.</p>
        ${SECTIONS.filter(s => !FAST.includes(s[0])).map(([k, h, p]) => `<div class="tog-r"><span>${h}<small class="t3" style="display:block;font-size:11.5px">${p}</small></span>${tog('fs-' + k, !cfg.formHide.includes(k))}</div>`).join('')}</div>`, { cls: 'narrow' });
      b.addEventListener('click', ev => {
        const tg = ev.target.closest('[data-tog]');
        if (!tg) return;
        const k = tg.dataset.tog.slice(3), on = !tg.classList.contains('on'); // the shared handler flips .on after this runs
        cfg.formHide = on ? cfg.formHide.filter(x => x !== k) : [...cfg.formHide, k]; saveCfg(); applyHide();
      });
    }
  });
  $('#cx', f).onclick = $('#cx2', f).onclick = () => { if (L.guard()) { dirty = false; done(null); } };
  let busy = false; // a double click or a second Ctrl + Enter would close two layers and leave the page
  f.onsubmit = async e => {
    e.preventDefault();
    if (busy) return;
    const o = read();
    if (!/^\d{4}-\d\d-\d\d$/.test(o.date)) return toast('Pick a date', { err: true });
    const odd = NUMS.find(k => f[k].value.trim() && num(f[k].value) == null);
    if (odd) { f[odd].focus(); return toast(`“${f[odd].value.trim()}” is not a number`, { err: true }); } // saving would drop it without a word
    if (o.entry != null && o.entry === o.stop) return toast('Stop can’t equal entry', { err: true });
    o.imgIds = imgs.map(i => i.id);
    busy = true;
    try { await saveTrade(o, imgs, removed); }
    catch (err) { busy = false; return toast('Save failed: ' + err.message, { err: true }); }
    if (o.setup && !cfg.setups.includes(o.setup)) { cfg.setups.push(o.setup); saveCfg(); }
    dirty = false; done(o);
  };
  thumbs(); calc();
}

// =================== viewer ===================
export function viewer(imgs, i = 0, { onDraw } = {}) {
  const L = pushLayer(`<div class="viewer"><div class="vbar"><button class="btn sm" data-close>${icon('x', 14)} Close</button><span class="mono t3" id="vc" style="font-size:12px;margin-left:6px"></span><span class="sp"></span>
    <button class="btn icon sm ghost" id="zo" aria-label="Zoom out">${icon('zoomout', 16)}</button><button class="btn icon sm ghost" id="zi" aria-label="Zoom in">${icon('zoomin', 16)}</button>
    <button class="btn sm ghost" id="zf">Fit</button>${onDraw ? `<button class="btn sm" id="vd">${icon('pen', 14)} Draw</button>` : ''}</div>
    <div class="vstage" id="vs"><img id="vi" alt="Chart" draggable="false"></div>
    ${imgs.length > 1 ? `<button class="vnav" style="left:12px" id="vp" aria-label="Previous">${icon('left', 18)}</button><button class="vnav" style="right:12px" id="vn" aria-label="Next">${icon('right', 18)}</button>` : ''}</div>`);
  const img = $('#vi', L.el), stage = $('#vs', L.el);
  let pz;
  const show = k => {
    i = (k + imgs.length) % imgs.length; pz?.stop();
    $('#vc', L.el).textContent = `${i + 1} / ${imgs.length}${imgs[i].tf ? ' · ' + imgs[i].tf : ''}`;
    img.onload = () => { pz = panzoom(stage, img, img.naturalWidth, img.naturalHeight); pz.fit(); };
    img.src = imgs[i].data;
  };
  $('#zi', L.el).onclick = () => pz?.zoom(1.5); $('#zo', L.el).onclick = () => pz?.zoom(1 / 1.5); $('#zf', L.el).onclick = () => pz?.fit();
  if (imgs.length > 1) { $('#vp', L.el).onclick = () => show(i - 1); $('#vn', L.el).onclick = () => show(i + 1); }
  if (onDraw) $('#vd', L.el).onclick = async () => { if (await onDraw(imgs[i])) show(i); };
  const key = e => { if (topLayer() !== L) return; if (e.key === 'ArrowLeft') show(i - 1); if (e.key === 'ArrowRight') show(i + 1); };
  addEventListener('keydown', key);
  L.onClose = () => { removeEventListener('keydown', key); pz?.stop(); };
  show(i);
}
