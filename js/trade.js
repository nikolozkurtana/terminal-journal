// Trade detail, the full-page trade form (live risk maths, limits, execution, psychology), chart viewer and chart drawing.
import { rOf, usdOf, riskOf, plannedRR, stopPts, dirOf, sizeFor, outcome, sessionAt, minutesBetween, stats, SESSIONS } from './core.js';
import { S, cfg, saveCfg, saveTrade, deleteTrade, getImg, instruments } from './db.js';
import { $, $$, esc, fR, f$, fN, fu, uv, pct, tone, icon, sheet, pushLayer, topLayer, closeLayer, closeAll, toast, seg, segVal, chips, chipVals, rate, tog, num, uid, today, nowHM, relDay, dateLabel, compress, go } from './ui.js';
import { shareTrade } from './share.js';

const TFS = ['', 'HTF', 'Weekly', 'Daily', '4H', '1H', '15m', '5m', '1m', 'Entry', 'Result'];
const loadImgs = async t => (await Promise.all((t.imgIds || []).map(getImg))).filter(Boolean).map(im => ({ ...im }));
const segT = (...a) => seg(...a).replace('data-seg=', 'data-toggle data-seg=');
const SECTIONS = [
  ['when', 'When and what', 'Date, times, instrument and session.', 'var(--cyan)'],
  ['prices', 'Prices', 'Entry, stop, target and exit. R and P&amp;L work themselves out.', 'var(--blue)'],
  ['setup', 'Setup and model', 'What you saw, and how many boxes it ticked.', 'var(--green)'],
  ['exec', 'Execution', 'Did you do what you said you would?', 'var(--orange)'],
  ['psych', 'Psychology', 'How you felt and what slipped. Honest answers pay off here.', 'var(--amber)'],
  ['charts', 'Charts', 'Drop, paste or pick. Click one to draw on it.', 'var(--violet)'],
  ['notes', 'Notes', 'Why you took it, and the review after.', 'var(--pink)'],
  ['account', 'Account', 'Live or backtest, and which account it counts for.', 'var(--t2)'],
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
  const model = [...new Set([...cfg.model, ...(t.model || [])])], acct = cfg.props.find(p => p.id === t.acct);
  const ex = EXEC.filter(([k]) => t.exec?.[k] === true || t.exec?.[k] === false);
  const good = (t.emotions || []).filter(e => !cfg.hurt.includes(e)), bad = (t.emotions || []).filter(e => cfg.hurt.includes(e));
  const rated = [['Confidence', t.conf], ['Focus', t.focus], ['Setup quality', t.setupRating]].filter(x => x[1]);
  body.innerHTML = `
    <div class="sheet-h"><button class="btn sm" data-close>${icon('left', 14)} Close</button><b>${esc(t.setup || 'Trade')}</b><button class="btn sm" id="ed">${icon('edit', 14)} Edit</button></div>
    <div class="sheet-b">
      <div class="td-hero"><div><div class="lbl">${esc(relDay(t.date))}${t.time ? ' · ' + esc(t.time) : ''}${t.timeOut ? '–' + esc(t.timeOut) : ''}</div>
        <div class="big mono ${tone(v ?? r)}" style="margin-top:10px">${v != null ? fu(v) : r == null ? 'Open' : fR(r)}</div><div class="mono t2" style="margin-top:6px">${cfg.unit === 'R' ? f$(u) : fR(r)}</div></div>
        <span class="pill c" style="--c:${o === 'win' ? 'var(--green)' : o === 'loss' ? 'var(--red)' : 'var(--t2)'}">${{ win: 'Win', loss: 'Loss', be: 'Breakeven', open: 'Open' }[o]}</span></div>
      <div class="td-meta">${[t.instrument, d ? (d > 0 ? 'Long' : 'Short') : '', t.session, t.grade && 'Grade ' + t.grade, t.bias && 'Bias ' + t.bias, t.htf && t.ltf ? `${t.htf} → ${t.ltf}` : t.htf || t.ltf, acct?.name].filter(Boolean).map(x => `<span class="pill">${esc(x)}</span>`).join('')}
        ${t.test === 'back' ? '<span class="pill c" style="--c:var(--amber)">Backtest</span>' : ''}
        ${t.rules === false ? '<span class="pill c" style="--c:var(--red)">Rule broken</span>' : '<span class="pill c" style="--c:var(--green)">Rules followed</span>'}</div>
      ${imgs.length ? `<div class="gal"><button class="gal-main" id="gm" aria-label="Open chart full screen"><img src="${imgs[0].data}" alt="Chart">${imgs[0].tf ? `<span class="pill gal-tf">${esc(imgs[0].tf)}</span>` : ''}</button>
        ${imgs.length > 1 ? `<div class="gal-th">${imgs.map((im, i) => `<button class="${i ? '' : 'on'}" data-g="${i}" aria-label="Chart ${i + 1}"><img src="${im.data}" alt=""></button>`).join('')}</div>` : ''}</div>` : ''}
      <div class="kv" style="margin-top:14px">
        ${[['Entry', fN(t.entry)], ['Stop', fN(t.stop)], ['Target', fN(t.target)], ['Exit', fN(t.exit)], ['Size', t.contracts ? `${t.contracts} ct` : '—'], ['Stop pts', fN(stopPts(t))],
          ['Risk', f$(risk, false)], ['Risk %', cfg.account && risk ? pct(risk / cfg.account, 2) : '—'], ['Planned', rr == null ? '—' : '1:' + fN(rr, 1)], ['Fees', t.fees ? f$(t.fees, false) : '—'],
          ['Held', held == null ? '—' : held + ' min'], ['P&L', f$(u)], ...rated.map(([k, x]) => [k, x + '/10'])].map(([k, x]) => `<div><small>${k}</small><b>${x}</b></div>`).join('')}</div>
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
        <button class="btn" id="day">${icon('journal', 15)} Open day</button><button class="btn" id="dup">${icon('copy', 15)} Duplicate</button>
        <button class="btn" id="sh">${icon('share', 15)} Share</button><button class="btn danger" id="del">${icon('trash', 15)} Delete</button></div>
    </div>`;
  body.scrollTop = 0;
  let gi = 0;
  const gm = $('#gm', body);
  if (gm) gm.onclick = () => viewer(imgs, gi);
  $$('[data-g]', body).forEach(b => (b.onclick = () => {
    gi = +b.dataset.g; $('img', gm).src = imgs[gi].data;
    $('.gal-tf', gm)?.remove();
    if (imgs[gi].tf) gm.insertAdjacentHTML('beforeend', `<span class="pill gal-tf">${esc(imgs[gi].tf)}</span>`);
    $$('[data-g]', body).forEach(x => x.classList.toggle('on', x === b));
  }));
  $('#ed', body).onclick = async () => { await closeLayer(); tradeForm(id, { reopen: true }); };
  $('#sh', body).onclick = () => shareTrade(id);
  $('#dup', body).onclick = async () => { await closeLayer(); tradeForm(null, { dup: t }); };
  $('#day', body).onclick = async () => { await closeAll(); go('journal/' + t.date); };
  $('#del', body).onclick = async () => {
    if (!confirm('Delete this trade and its charts?')) return;
    try { const undo = await deleteTrade(id); await closeLayer(); toast('Trade deleted', { action: 'Undo', onAction: () => undo?.() }); }
    catch (e) { toast('Delete failed: ' + e.message, { err: true }); }
  };
}

// =================== form (full page) ===================
export async function tradeForm(id, { date, dup, reopen } = {}) {
  let t, imgs = [];
  if (id) {
    const x = S.trades.find(y => y.id === id);
    if (!x) return toast('That trade no longer exists', { err: true });
    t = structuredClone(x); imgs = await loadImgs(t);
  } else if (dup) {
    t = { ...structuredClone(dup), id: uid(), date: today(), time: nowHM(), timeOut: '', exit: null, pnl: null, imgIds: [], mistakes: [], emotions: [], notes: '', why: '',
      rules: true, exec: {}, conf: null, focus: null, created: undefined, updated: undefined };
    t.session = sessionAt(t.date, t.time);
  } else {
    const d = date || today(), tm = d === today() ? nowHM() : '', last = S.trades[0];
    const taken = S.trades.filter(x => x.date === d && x.test !== 'back').length;
    const inst = last?.instrument && cfg.pv[last.instrument] != null ? last.instrument : instruments()[0] || '';
    t = { id: uid(), date: d, time: tm, timeOut: '', instrument: inst, session: sessionAt(d, tm), setup: '', bias: S.days[d]?.bias || '', grade: '',
      model: [], mistakes: [], emotions: [], rules: true, imgIds: [], test: 'live',
      acct: cfg.props.some(p => p.id === last?.acct && p.status === 'active') ? last.acct : '',
      exec: { limit: cfg.maxTrades && taken >= cfg.maxTrades ? true : null } };
  }
  const { L, body } = sheet('', { cls: 'full' });
  mountForm(L, body, t, imgs, async saved => {
    L.guard = null; await closeLayer();
    if (!saved) return;
    if (reopen) openTrade(saved.id);
    else toast(id ? 'Trade updated' : 'Trade saved', { action: 'View', onAction: () => openTrade(saved.id) });
  });
}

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
    <div class="sheet-h"><button type="button" class="btn sm" id="cx">${icon('x', 14)} Cancel</button><b>${t.updated ? 'Edit trade' : 'Log a trade'}</b>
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
          <label class="fld"><span>Risk $ <span class="t3">no contracts</span></span><input class="inp num" name="risk" inputmode="decimal" value="${n(t.risk)}" placeholder="${cfg.riskUsd ?? '—'}"></label>
          <label class="fld"><span>Actual P&amp;L $ <span class="t3">optional</span></span><input class="inp num" name="pnl" inputmode="decimal" value="${n(t.pnl)}" placeholder="partials"></label></div>
        <div class="calc" id="calc"></div><div id="cw"></div>`)}
      ${sec('setup', `<label class="fld"><span>Setup</span><input class="inp" name="setup" value="${esc(t.setup || '')}" placeholder="Sweep → MSS → FVG" list="dl-setups"></label>
        <datalist id="dl-setups">${setups.map(s => `<option value="${esc(s)}"></option>`).join('')}</datalist>
        <div class="fld">${chips('setupq', cfg.setups, [t.setup], 'var(--green)', true)}</div>
        <div class="row2"><div class="fld"><span>Bias</span>${segT('bias', ['Bullish', 'Bearish', 'Neutral'], t.bias, 'sm')}</div><div class="fld"><span>Grade</span>${segT('grade', ['A+', 'A', 'B', 'C'], t.grade, 'sm')}</div></div>
        <div class="row2"><div class="fld"><span>Bias timeframe</span>${segT('htf', ['W', 'D', '4H', '1H'], t.htf, 'sm')}</div><div class="fld"><span>Entry timeframe</span>${segT('ltf', ['15m', '5m', '3m', '1m'], t.ltf, 'sm')}</div></div>
        <div class="fld"><span>Confluences · <b id="mc">${(t.model || []).length}/${model.length}</b></span>${chips('model', model, t.model || [], 'var(--green)')}</div>`)}
      ${sec('exec', EXEC.map(([k, l]) => `<div class="yn"><span>${l}</span>${segT('x-' + k, [['yes', 'Yes'], ['no', 'No']], ynv(t.exec?.[k]), 'sm')}</div>`).join(''))}
      ${sec('psych', `${[['conf', 'Confidence'], ['focus', 'Focus'], ['setupRating', 'Setup quality']].map(([k, l]) => `<div class="rt"><span>${l}</span>${rate(k, t[k])}<b id="rv-${k}">${t[k] || '–'}</b></div>`).join('')}
        <div class="fld" style="margin-top:14px"><span>Felt good</span>${chips('emotions', good, t.emotions || [], 'var(--green)')}</div>
        <div class="fld"><span>Felt off</span>${chips('hurt', hurt, t.emotions || [], 'var(--amber)')}</div>
        <div class="fld"><span>Mistakes</span>${chips('mistakes', mist, t.mistakes || [], 'var(--red)')}</div>
        <div class="tog-r" style="border:1px solid var(--b2);border-radius:12px;padding:10px 14px"><span><b style="font-weight:550">Followed my rules</b><br><small class="t3">Turns off by itself when you tag a mistake</small></span>
          <button type="button" class="tog ${t.rules !== false ? 'on' : ''}" data-tog="rules" role="switch" aria-checked="${t.rules !== false}" aria-label="Followed my rules"></button></div>`)}
      ${sec('charts', `<div class="thumbs" id="th"></div><label class="drop" id="drop" style="margin-top:12px">${icon('image', 22)}<b>Drop charts here</b>or click to pick · Ctrl+V pastes a screenshot<input type="file" accept="image/*" multiple hidden id="fi"></label>`)}
      ${sec('notes', `<label class="fld"><span>Why I took it</span><textarea class="inp" name="why" placeholder="Swept the Asia low into the H1 FVG, MSS on the 5m, entered on the retrace…">${esc(t.why || '')}</textarea></label>
        <label class="fld"><span>Review</span><textarea class="inp" name="notes" placeholder="What happened, and what I would do differently">${esc(t.notes || '')}</textarea></label>`)}
      ${sec('account', `<div class="fld"><span>Type</span>${seg('test', [['live', 'Live'], ['back', 'Backtest']], t.test === 'back' ? 'back' : 'live', 'sm')}</div>
        <label class="fld"><span>Account</span><select class="inp" name="acct"><option value="">Personal</option>${cfg.props.filter(p => p.status === 'active' || p.id === t.acct).map(p => `<option value="${esc(p.id)}" ${p.id === t.acct ? 'selected' : ''}>${esc(p.name || p.firm || 'Account')}</option>`).join('')}</select></label>
        ${cfg.props.length ? '' : '<p class="hint">Add prop accounts on the Prop desk to track evaluations and payouts here.</p>'}`)}
    </div><aside class="fp-side"><div class="td" id="tdc"></div></aside></div></div>
    <div class="fp-save"><button type="button" class="btn" id="cx2">Cancel</button><button class="btn ac" type="submit">Save trade</button></div></form>`;
  const f = $('#tf', body);
  body.scrollTop = 0;
  L.guard = () => !dirty || confirm('Discard your changes to this trade?');

  const yn = k => { const v = segVal(f, 'x-' + k); return v === 'yes' ? true : v === 'no' ? false : null; };
  const read = () => {
    const fd = new FormData(f), o = { ...t };
    for (const k of ['date', 'time', 'timeOut', 'setup', 'notes', 'why']) o[k] = String(fd.get(k) || '').trim();
    for (const k of ['entry', 'stop', 'target', 'exit', 'contracts', 'fees', 'risk', 'pnl']) o[k] = num(fd.get(k));
    o.instrument = chipVals(f, 'inst')[0] || t.instrument || '';
    o.pv = cfg.pv[o.instrument] ?? null;
    for (const k of ['session', 'bias', 'grade', 'htf', 'ltf']) o[k] = segVal(f, k);
    for (const k of ['conf', 'focus', 'setupRating']) o[k] = +segVal(f, k) || null;
    o.model = chipVals(f, 'model'); o.mistakes = chipVals(f, 'mistakes');
    o.emotions = [...new Set([...chipVals(f, 'emotions'), ...chipVals(f, 'hurt')])];
    o.exec = Object.fromEntries(EXEC.map(([k]) => [k, yn(k)]));
    o.rules = $('[data-tog="rules"]', f).classList.contains('on');
    o.test = segVal(f, 'test') === 'back' ? 'back' : 'live';
    o.acct = String(fd.get('acct') || '');
    // No stop and no risk $: use the default risk, as imports do, or the trade has no R and drops out of every stat
    if (o.risk == null && riskOf(o) == null) o.risk = cfg.riskUsd || (cfg.account ? +((cfg.account * (cfg.riskPct || 1)) / 100).toFixed(2) : null);
    return o;
  };
  // The sticky summary card beside the form.
  const side = o => {
    const d = dirOf(o), r = rOf(o), v = uv(o), u = usdOf(o);
    const rows = [['Setup', esc(o.setup || '—')], ['Grade', esc(o.grade || '—')], ['Model', `${o.model.length}/${model.length}`],
      ['Rules', o.rules ? '<span class="up">kept</span>' : '<span class="dn">broken</span>'], ['Charts', imgs.length || '—'],
      ['Type', o.test === 'back' ? '<span style="color:var(--amber)">Backtest</span>' : 'Live']];
    return `<div class="td-box"><small>${esc(o.date ? dateLabel(o.date) : '—')}${o.time ? ' · ' + esc(o.time) : ''}${o.session ? ' · ' + esc(o.session) : ''}</small>
        <div class="td-sym"><b>${esc(o.instrument || '—')}</b>${d ? `<span class="pill c" style="--c:${d > 0 ? 'var(--green)' : 'var(--red)'}">${d > 0 ? 'Long' : 'Short'}</span>` : ''}</div></div>
      <div class="td-box"><small>Result</small><div class="td-res"><b class="${tone(v ?? r)}">${v != null ? fu(v) : r != null ? fR(r) : '—'}</b><span class="mono t3" style="font-size:12px">${cfg.unit === 'R' ? (u == null ? '' : f$(u)) : r == null ? '' : fR(r)}</span></div></div>
      <div class="td-box">${rows.map(([k, x]) => `<div class="kvl" style="padding:4px 0"><span>${k}</span><b>${x}</b></div>`).join('')}</div>
      <button class="btn ac wide" type="submit">${icon('check', 15, 2.2)} Save trade</button><p class="hint" style="text-align:center;margin:0">Ctrl + Enter saves</p>`;
  };
  const calc = () => {
    const o = read(), sp = stopPts(o), risk = riskOf(o), r = rOf(o), u = usdOf(o), rr = plannedRR(o), d = dirOf(o);
    const rp = cfg.account && risk ? risk / cfg.account : null, budget = cfg.account ? (cfg.account * (cfg.riskPct || 1)) / 100 : cfg.riskUsd;
    const size = sizeFor(budget, sp, o.pv);
    $('#calc', f).innerHTML = [
      ['Direction', d ? `<span class="${d > 0 ? 'up' : 'dn'}">${d > 0 ? 'LONG' : 'SHORT'}</span>` : '—'], ['Stop', sp ? fN(sp) + ' pts' : '—'],
      ['Risk', risk ? f$(risk, false) : '—'], ['Risk %', rp == null ? '—' : `<span class="${rp > (cfg.maxRiskPct || 2) / 100 ? 'dn' : ''}">${pct(rp, 2)}</span>`],
      ['Planned', rr == null ? '—' : `<span class="${rr < 0 ? 'dn' : ''}">1:${fN(rr, 1)}</span>`], ['Result', `<span class="${tone(r)}">${r == null ? '—' : fR(r)}</span>`],
      ['P&L', `<span class="${tone(u)}">${f$(u)}</span>`], [`Size @${cfg.account ? (cfg.riskPct || 1) + '%' : 'risk $'}`, size == null ? '—' : `${size} ct`],
    ].map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('');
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
    if (o.test !== 'back' && cfg.maxTrades && others.length >= cfg.maxTrades) fw.push(['amber', `${others.length} trades already logged this day. Your max is ${cfg.maxTrades}.`]);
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
      $$('[data-seg="session"] button', f).forEach(b => b.classList.toggle('on', b.dataset.v === s));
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
    if (dr) { const im = imgs[+dr.dataset.draw], out = await draw(im.data); if (out) { im.data = out; im.dirty = true; dirty = true; thumbs(); } }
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

// =================== pan / zoom stage ===================
// Pans and zooms `el` (natural size w×h) inside `stage`. onDraw(phase, x, y) takes single-pointer input when it returns true.
function panzoom(stage, el, w, h, onDraw) {
  let s = 1, x = 0, y = 0, fitS = 1;
  const pts = new Map();
  let last = null, mode = '';
  el.style.width = w + 'px'; el.style.height = h + 'px';
  const apply = () => (el.style.transform = `translate(${x}px,${y}px) scale(${s})`);
  const fit = () => { const r = stage.getBoundingClientRect(); fitS = s = Math.min(r.width / w, r.height / h) * 0.96; x = (r.width - w * s) / 2; y = (r.height - h * s) / 2; apply(); };
  const zoomAt = (f, cx, cy) => { const ns = Math.min(fitS * 12, Math.max(fitS * 0.6, s * f)); x = cx - ((cx - x) * ns) / s; y = cy - ((cy - y) * ns) / s; s = ns; apply(); };
  const local = e => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const toImg = ([cx, cy]) => [(cx - x) / s, (cy - y) / s];
  stage.onpointerdown = e => {
    stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, local(e));
    if (pts.size === 1) { mode = onDraw?.('down', ...toImg(local(e))) ? 'draw' : 'pan'; last = local(e); }
    else { if (mode === 'draw') onDraw('cancel'); mode = 'pinch'; }
  };
  stage.onpointermove = e => {
    if (!pts.has(e.pointerId)) return;
    const p = local(e), prev = pts.get(e.pointerId); pts.set(e.pointerId, p);
    if (mode === 'draw') onDraw('move', ...toImg(p));
    else if (mode === 'pan' && pts.size === 1) { x += p[0] - last[0]; y += p[1] - last[1]; last = p; apply(); }
    else if (pts.size === 2) {
      const [a, b] = [...pts.values()], other = a === p ? b : a;
      const d1 = Math.hypot(prev[0] - other[0], prev[1] - other[1]), d2 = Math.hypot(p[0] - other[0], p[1] - other[1]);
      x += (p[0] - prev[0]) / 2; y += (p[1] - prev[1]) / 2;
      if (d1 > 0) zoomAt(d2 / d1, (p[0] + other[0]) / 2, (p[1] + other[1]) / 2); else apply();
    }
  };
  stage.onpointerup = stage.onpointercancel = e => {
    if (!pts.has(e.pointerId)) return;
    pts.delete(e.pointerId);
    if (mode === 'draw' && !pts.size) onDraw(e.type === 'pointercancel' ? 'cancel' : 'up', ...toImg(local(e)));
    if (!pts.size) mode = ''; else if (pts.size === 1) { mode = 'pan'; last = [...pts.values()][0]; }
  };
  stage.onwheel = e => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0015), ...local(e)); };
  stage.ondblclick = e => { if (onDraw) return; s > fitS * 1.5 ? fit() : zoomAt(2.5, ...local(e)); };
  const ro = new ResizeObserver(fit); ro.observe(stage);
  return { fit, zoom: f => { const r = stage.getBoundingClientRect(); zoomAt(f, r.width / 2, r.height / 2); }, stop: () => ro.disconnect() };
}

// =================== viewer ===================
export function viewer(imgs, i = 0, { onDraw } = {}) {
  const L = pushLayer(`<div class="viewer"><div class="vbar"><button class="btn sm" data-close>${icon('x', 14)} Close</button><span class="mono t3" id="vc" style="font-size:12px;margin-left:6px"></span><span class="sp"></span>
    <button class="btn icon sm ghost" id="zo" aria-label="Zoom out">${icon('zoomout', 16)}</button><button class="btn icon sm ghost" id="zi" aria-label="Zoom in">${icon('zoomin', 16)}</button>
    <button class="btn sm ghost" id="zf">Fit</button></div>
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
  const key = e => { if (e.key === 'ArrowLeft') show(i - 1); if (e.key === 'ArrowRight') show(i + 1); };
  addEventListener('keydown', key);
  L.onClose = () => { removeEventListener('keydown', key); pz?.stop(); };
  show(i);
}

// =================== drawing ===================
// Resolves with a new JPEG data URL, or null when cancelled / nothing drawn. `strokes` reopens an earlier drawing
// over its untouched picture; onStrokes gets the final strokes so they can be kept and edited again later.
const segD = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
export function draw(src, { strokes: init = [], onStrokes } = {}) {
  return new Promise(resolve => {
    const COLORS = ['#ff5468', '#2fe6a0', '#22d3ee', '#fbbf24', '#a45cff', '#ffffff'];
    const TOOLS = [['hand', 'Pan · Space'], ['pen', 'Pen · P'], ['marker', 'Highlighter · H'], ['line', 'Line · L'], ['level', 'Level · V'], ['box', 'Zone · Z'], ['arrow', 'Arrow · A'], ['text', 'Text · T'], ['eraser', 'Eraser · E']];
    const KEYS = { p: 'pen', h: 'marker', l: 'line', v: 'level', z: 'box', a: 'arrow', t: 'text', e: 'eraser' };
    let tool = 'pen', color = COLORS[0], width = 1, strokes = init.map(s => ({ ...s, p: s.p.map(q => [...q]) })), past = [], future = [], cur = null, result = null, erased = false, edited = false;
    const L = pushLayer(`<div class="viewer"><div class="vbar">
      <button class="btn sm" data-close>Cancel</button>
      <div class="seg sm" id="tools" style="flex:none">${TOOLS.map(([k, l]) => `<button class="${k === tool ? 'on' : ''}" data-tool="${k}" aria-label="${l}" data-tip="${l}">${icon(k === 'hand' ? 'orbit' : k, 16)}</button>`).join('')}</div>
      <div style="display:flex;gap:6px" id="cols">${COLORS.map(c => `<button class="sw ${c === color ? 'on' : ''}" data-col="${c}" style="background:${c}" aria-label="Colour"></button>`).join('')}</div>
      <div class="seg sm" id="wd" style="flex:none">${[[0.6, 'S'], [1, 'M'], [1.8, 'L']].map(([v, l]) => `<button class="${v === width ? 'on' : ''}" data-w="${v}">${l}</button>`).join('')}</div>
      <span class="sp"></span>
      <button class="btn icon sm ghost" id="un" aria-label="Undo" data-tip="Undo · Ctrl Z">${icon('undo', 16)}</button><button class="btn icon sm ghost" id="re" aria-label="Redo" data-tip="Redo · Ctrl Shift Z">${icon('redo', 16)}</button>
      <button class="btn sm ghost" id="clr">Clear</button>
      <button class="btn sm pri" id="dn">Done</button></div>
      <div class="vstage" id="ds"><canvas id="dc"></canvas></div></div>`, { onClose: () => resolve(result) });
    L.guard = () => !edited || result !== null || confirm('Discard your drawing?');
    const cv = $('#dc', L.el), ctx = cv.getContext('2d'), im = new Image(), stage = $('#ds', L.el);
    const commit = () => { past.push(strokes.slice()); future = []; edited = true; };
    const base = () => Math.max(2, Math.max(cv.width, cv.height) / 420);
    const shape = s => {
      const [a, b] = [s.p[0], s.p[s.p.length - 1]], lw = base() * s.w;
      ctx.save(); ctx.strokeStyle = s.c; ctx.fillStyle = s.c; ctx.lineWidth = lw; ctx.lineCap = ctx.lineJoin = 'round';
      ctx.beginPath();
      if (s.t === 'pen' || s.t === 'marker') {
        if (s.t === 'marker') { ctx.globalAlpha = 0.35; ctx.lineWidth = lw * 4.5; ctx.lineCap = 'butt'; }
        s.p.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
      } else if (s.t === 'line') { ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }
      else if (s.t === 'level') { ctx.setLineDash([lw * 4, lw * 2.5]); ctx.moveTo(0, b[1]); ctx.lineTo(cv.width, b[1]); ctx.stroke(); }
      else if (s.t === 'box') { ctx.globalAlpha = 0.2; ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); ctx.globalAlpha = 1; ctx.strokeRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); }
      else if (s.t === 'arrow') {
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), hl = lw * 5;
        ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.beginPath();
        ctx.moveTo(...b); ctx.lineTo(b[0] - hl * Math.cos(ang - 0.45), b[1] - hl * Math.sin(ang - 0.45)); ctx.lineTo(b[0] - hl * Math.cos(ang + 0.45), b[1] - hl * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill();
      } else if (s.t === 'text') {
        ctx.font = `600 ${lw * 7}px Inter, system-ui, sans-serif`; ctx.textBaseline = 'middle';
        ctx.lineWidth = lw * 1.6; ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.strokeText(s.text, a[0], a[1]); ctx.fillText(s.text, a[0], a[1]);
      }
      ctx.restore();
    };
    const hit = (s, q) => { // is point q on stroke s? (for the eraser)
      const lw = base() * s.w, r = base() * 4 + lw * (s.t === 'marker' ? 2.3 : 0.5), [a, b] = [s.p[0], s.p[s.p.length - 1]];
      if (s.t === 'pen' || s.t === 'marker') return s.p.some((p, i) => segD(q, i ? s.p[i - 1] : p, p) < r);
      if (s.t === 'line' || s.t === 'arrow') return segD(q, a, b) < r;
      if (s.t === 'level') return Math.abs(q[1] - b[1]) < r;
      if (s.t === 'box') return q[0] > Math.min(a[0], b[0]) - r && q[0] < Math.max(a[0], b[0]) + r && q[1] > Math.min(a[1], b[1]) - r && q[1] < Math.max(a[1], b[1]) + r;
      if (s.t === 'text') { ctx.font = `600 ${lw * 7}px Inter, system-ui, sans-serif`; const w = ctx.measureText(s.text).width; return q[0] > a[0] - r && q[0] < a[0] + w + r && Math.abs(q[1] - a[1]) < lw * 4 + r; }
      return false;
    };
    const erase = (x, y) => { for (let i = strokes.length - 1; i >= 0; i--) if (hit(strokes[i], [x, y])) { if (!erased) { commit(); erased = true; } strokes = strokes.filter((_, j) => j !== i); paint(); return; } };
    const paint = () => { ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(im, 0, 0); strokes.forEach(shape); if (cur) shape(cur); };
    // text goes in where you click, typed straight onto the chart
    const label = (x, y) => {
      const r = cv.getBoundingClientRect(), k = r.width / cv.width, sr = stage.getBoundingClientRect(), fs = base() * width * 7 * k;
      const inp = Object.assign(document.createElement('input'), { className: 'dtext', maxLength: 60, placeholder: 'Label', spellcheck: false });
      Object.assign(inp.style, { left: r.left - sr.left + x * k + 'px', top: r.top - sr.top + y * k - fs * 0.75 + 'px', fontSize: Math.max(12, fs) + 'px', color: color });
      stage.append(inp); setTimeout(() => inp.focus(), 0);
      let done = false;
      const end = ok => { if (done) return; done = true; const v = inp.value.trim(); inp.remove(); if (ok && v) { commit(); strokes.push({ t: 'text', c: color, w: width, p: [[x, y]], text: v }); paint(); } };
      inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); };
      inp.onblur = () => end(true);
    };
    let pz;
    im.onload = () => {
      cv.width = im.naturalWidth; cv.height = im.naturalHeight; paint();
      pz = panzoom(stage, cv, cv.width, cv.height, (phase, x, y) => {
        if (phase === 'down') {
          if (tool === 'hand') return false;
          if (tool === 'text') { label(x, y); return false; }
          if (tool === 'eraser') { erased = false; erase(x, y); return true; }
          cur = { t: tool, c: color, w: width, p: [[x, y]] }; return true;
        }
        if (tool === 'eraser') { if (phase === 'move') erase(x, y); return true; }
        if (phase === 'move' && cur) { if (cur.t === 'pen' || cur.t === 'marker') cur.p.push([x, y]); else cur.p[1] = [x, y]; paint(); }
        if (phase === 'up' && cur) { if (cur.p.length > 1 || cur.t === 'level') { if (cur.p.length === 1) cur.p.push(cur.p[0]); commit(); strokes.push(cur); } cur = null; paint(); }
        if (phase === 'cancel') { cur = null; paint(); }
        return true;
      });
      pz.fit();
    };
    im.src = src;
    const setTool = k => { tool = k; $$('#tools button', L.el).forEach(x => x.classList.toggle('on', x.dataset.tool === k)); stage.dataset.tool = k; };
    const undo = () => { if (past.length) { future.push(strokes); strokes = past.pop(); edited = true; paint(); } };
    const redo = () => { if (future.length) { past.push(strokes); strokes = future.pop(); edited = true; paint(); } };
    setTool(tool);
    L.el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tool) setTool(b.dataset.tool);
      if (b.dataset.col) { color = b.dataset.col; $$('#cols button', L.el).forEach(x => x.classList.toggle('on', x === b)); }
      if (b.dataset.w) { width = +b.dataset.w; $$('#wd button', L.el).forEach(x => x.classList.toggle('on', x === b)); }
      if (b.id === 'un') undo();
      if (b.id === 're') redo();
      if (b.id === 'clr' && strokes.length) { commit(); strokes = []; paint(); }
      if (b.id === 'dn') {
        result = strokes.length || init.length ? cv.toDataURL('image/jpeg', 0.9) : null;
        onStrokes?.(strokes); L.guard = null; pz?.stop(); closeLayer();
      }
    });
    const key = e => {
      if (e.target.closest?.('input')) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
      else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); }
      else if (!e.ctrlKey && !e.metaKey && !e.altKey && KEYS[k]) setTool(KEYS[k]);
      else if (k === ' ' && tool !== 'hand') { e.preventDefault(); const was = tool; setTool('hand'); addEventListener('keyup', function up(ev) { if (ev.key === ' ') { removeEventListener('keyup', up); setTool(was); } }); }
    };
    addEventListener('keydown', key);
    const prevClose = L.onClose; L.onClose = () => { removeEventListener('keydown', key); pz?.stop(); prevClose(); };
  });
}
