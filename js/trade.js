// Trade detail, trade form (with live risk math + limits), chart viewer and chart drawing.
import { rOf, usdOf, riskOf, plannedRR, stopPts, dirOf, sizeFor, outcome, sessionAt, minutesBetween, stats, SESSIONS } from './core.js';
import { S, cfg, saveCfg, saveTrade, deleteTrade, getImg, instruments } from './db.js';
import { $, $$, esc, fR, f$, fN, pct, tone, icon, sheet, pushLayer, closeLayer, closeAll, toast, seg, segVal, chips, chipVals, num, uid, today, nowHM, relDay, dateLabel, compress, go } from './ui.js';

const TFS = ['', 'HTF', 'Daily', '4H', '1H', '15m', '5m', '1m', 'Entry', 'Result'];
const loadImgs = async t => (await Promise.all((t.imgIds || []).map(getImg))).filter(Boolean).map(im => ({ ...im }));
const segT = (...a) => seg(...a).replace('data-seg=', 'data-toggle data-seg=');

// =================== detail ===================
export async function openTrade(id) {
  const { L, body } = sheet('<div class="sheet-b"><p class="empty">Loading…</p></div>');
  await showDetail(L, body, id);
}
async function showDetail(L, body, id) {
  L.guard = null;
  const t = S.trades.find(x => x.id === id);
  if (!t) { closeLayer(); return; }
  const imgs = await loadImgs(t), r = rOf(t), u = usdOf(t), o = outcome(r), d = dirOf(t), risk = riskOf(t), rr = plannedRR(t), held = minutesBetween(t.time, t.timeOut);
  const model = [...new Set([...cfg.model, ...(t.model || [])])];
  body.innerHTML = `
    <div class="sheet-h"><button class="btn sm" data-close>${icon('left', 14)} Close</button><b>${esc(t.setup || 'Trade')}</b><button class="btn sm" id="ed">${icon('edit', 14)} Edit</button></div>
    <div class="sheet-b">
      <div class="td-hero"><div><div class="lbl">${esc(relDay(t.date))}${t.time ? ' · ' + esc(t.time) : ''}${t.timeOut ? '–' + esc(t.timeOut) : ''}</div>
        <div class="big mono ${tone(r)}" style="margin-top:10px">${r == null ? 'Open' : fR(r)}</div><div class="mono t2" style="margin-top:6px">${f$(u)}</div></div>
        <span class="pill c" style="--c:${o === 'win' ? 'var(--green)' : o === 'loss' ? 'var(--red)' : 'var(--t2)'}">${{ win: 'Win', loss: 'Loss', be: 'Breakeven', open: 'Open' }[o]}</span></div>
      <div class="td-meta">${[t.instrument, d ? (d > 0 ? 'Long' : 'Short') : '', t.session, t.grade && 'Grade ' + t.grade, t.bias && 'HTF ' + t.bias].filter(Boolean).map(x => `<span class="pill">${esc(x)}</span>`).join('')}
        ${t.rules === false ? '<span class="pill c" style="--c:var(--red)">Rule broken</span>' : '<span class="pill c" style="--c:var(--green)">Rules followed</span>'}</div>
      ${imgs.length ? `<div class="gal"><button class="gal-main" id="gm" aria-label="Open chart full screen"><img src="${imgs[0].data}" alt="Chart">${imgs[0].tf ? `<span class="pill gal-tf">${esc(imgs[0].tf)}</span>` : ''}</button>
        ${imgs.length > 1 ? `<div class="gal-th">${imgs.map((im, i) => `<button class="${i ? '' : 'on'}" data-g="${i}" aria-label="Chart ${i + 1}"><img src="${im.data}" alt=""></button>`).join('')}</div>` : ''}</div>` : ''}
      <div class="kv" style="margin-top:14px">
        ${[['Entry', fN(t.entry)], ['Stop', fN(t.stop)], ['Target', fN(t.target)], ['Exit', fN(t.exit)], ['Size', t.contracts ? `${t.contracts} ct` : '—'], ['Stop pts', fN(stopPts(t))],
          ['Risk', f$(risk, false)], ['Risk %', cfg.account && risk ? pct(risk / cfg.account, 2) : '—'], ['Planned', rr == null ? '—' : '1:' + fN(rr, 1)], ['Fees', t.fees ? f$(t.fees, false) : '—'],
          ['Held', held == null ? '—' : held + ' min'], ['P&L', f$(u)]].map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>
      <div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--green)"></span>Model · ${(t.model || []).length}/${model.length}</div>
        <div class="mlist">${model.map(m => `<div class="${(t.model || []).includes(m) ? 'on' : ''}"><span class="ck">${(t.model || []).includes(m) ? icon('check', 11, 3) : ''}</span>${esc(m)}</div>`).join('')}</div></div>
      ${t.mistakes?.length || t.emotions?.length ? `<div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--amber)"></span>Psychology</div><div class="chips">
        ${(t.mistakes || []).map(m => `<span class="pill c" style="--c:var(--red)">${esc(m)}</span>`).join('')}${(t.emotions || []).map(m => `<span class="pill c" style="--c:var(--amber)">${esc(m)}</span>`).join('')}</div></div>` : ''}
      ${t.notes ? `<div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--violet)"></span>Notes</div><p class="prose">${esc(t.notes)}</p></div>` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:26px">
        <button class="btn" id="day">${icon('journal', 15)} Open day</button><button class="btn" id="dup">${icon('copy', 15)} Duplicate</button>
        <button class="btn danger" id="del">${icon('trash', 15)} Delete</button></div>
    </div>`;
  body.scrollTop = 0;
  let gi = 0;
  const gm = $('#gm', body);
  if (gm) gm.onclick = () => viewer(imgs, gi);
  $$('[data-g]', body).forEach(b => (b.onclick = () => {
    gi = +b.dataset.g; $('img', gm).src = imgs[gi].data;
    const tf = $('.gal-tf', gm); if (tf) tf.remove();
    if (imgs[gi].tf) gm.insertAdjacentHTML('beforeend', `<span class="pill gal-tf">${esc(imgs[gi].tf)}</span>`);
    $$('[data-g]', body).forEach(x => x.classList.toggle('on', x === b));
  }));
  $('#ed', body).onclick = () => mountForm(L, body, { ...t }, imgs, saved => showDetail(L, body, saved ? saved.id : id));
  $('#dup', body).onclick = async () => { await closeLayer(); tradeForm(null, { dup: t }); };
  $('#day', body).onclick = async () => { await closeAll(); go('journal/' + t.date); };
  $('#del', body).onclick = async () => {
    if (!confirm('Delete this trade and its charts?')) return;
    try { const undo = await deleteTrade(id); await closeLayer(); toast('Trade deleted', { action: 'Undo', onAction: () => undo?.() }); }
    catch (e) { toast('Delete failed: ' + e.message, { err: true }); }
  };
}

// =================== form ===================
export async function tradeForm(id, { date, dup } = {}) {
  let t, imgs = [];
  if (id) { t = { ...S.trades.find(x => x.id === id) }; imgs = await loadImgs(t); }
  else if (dup) {
    t = { ...dup, id: uid(), date: today(), time: nowHM(), timeOut: '', exit: null, pnl: null, imgIds: [], mistakes: [], emotions: [], notes: '', rules: true, created: undefined, updated: undefined };
    t.session = sessionAt(t.date, t.time);
  } else {
    const d = date || today(), tm = d === today() ? nowHM() : '';
    const inst = S.trades[0]?.instrument && cfg.pv[S.trades[0].instrument] != null ? S.trades[0].instrument : instruments()[0] || '';
    t = { id: uid(), date: d, time: tm, timeOut: '', instrument: inst, session: sessionAt(d, tm), setup: '', bias: S.days[d]?.bias || '', grade: '', model: [], mistakes: [], emotions: [], rules: true, imgIds: [] };
  }
  const { L, body } = sheet('');
  mountForm(L, body, t, imgs, async saved => {
    L.guard = null; await closeLayer();
    if (saved) toast(id ? 'Trade updated' : 'Trade saved', { action: 'View', onAction: () => openTrade(saved.id) });
  });
}

function mountForm(L, body, t, imgs, done) {
  const removed = [], insts = [...new Set([...instruments(), t.instrument].filter(Boolean))];
  const setups = [...new Set([...cfg.setups, ...S.trades.map(x => x.setup)].filter(Boolean))];
  const model = [...new Set([...cfg.model, ...(t.model || [])])], mist = [...new Set([...cfg.mistakes, ...(t.mistakes || [])])], emos = [...new Set([...cfg.emotions, ...(t.emotions || [])])];
  let dirty = false, sesTouched = !!t.session && !!t.updated, rulesTouched = !!t.updated;
  const n = v => (v ?? '');
  body.innerHTML = `
    <form id="tf" autocomplete="off" novalidate>
    <div class="sheet-h"><button type="button" class="btn sm" id="cx">Cancel</button><b>${t.updated ? 'Edit trade' : 'New trade'}</b><button class="btn sm pri" type="submit">Save</button></div>
    <div class="sheet-b">
      <div id="fw"></div>
      <div class="f-sec" style="margin-top:6px"><div class="lbl"><span class="dotc" style="--c:var(--cyan)"></span>When &amp; what</div>
        <div class="row3"><label class="fld"><span>Date</span><input class="inp" type="date" name="date" value="${esc(t.date)}" required></label>
          <label class="fld"><span>Entry time</span><input class="inp" type="time" name="time" value="${esc(t.time || '')}"></label>
          <label class="fld"><span>Exit time</span><input class="inp" type="time" name="timeOut" value="${esc(t.timeOut || '')}"></label></div>
        <div class="fld"><span>Instrument</span>${chips('inst', insts, [t.instrument], 'var(--cyan)', true)}</div>
        <div class="fld"><span>Session · auto from entry time</span>${segT('session', SESSIONS, t.session, 'sm')}</div></div>
      <div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--blue)"></span>Prices</div>
        <div class="row4">${['entry', 'stop', 'target', 'exit'].map(k => `<label class="fld"><span>${k[0].toUpperCase() + k.slice(1)}</span><input class="inp num" name="${k}" inputmode="decimal" value="${n(t[k])}" placeholder="0.00"></label>`).join('')}</div>
        <div class="row4">
          <label class="fld"><span>Contracts</span><input class="inp num" name="contracts" inputmode="decimal" value="${n(t.contracts)}" placeholder="1"></label>
          <label class="fld"><span>Fees $</span><input class="inp num" name="fees" inputmode="decimal" value="${n(t.fees)}" placeholder="0"></label>
          <label class="fld"><span>Risk $ <span class="t3">no contracts</span></span><input class="inp num" name="risk" inputmode="decimal" value="${n(t.risk)}" placeholder="${cfg.riskUsd ?? '—'}"></label>
          <label class="fld"><span>Actual P&amp;L $ <span class="t3">optional</span></span><input class="inp num" name="pnl" inputmode="decimal" value="${n(t.pnl)}" placeholder="partials"></label></div>
        <div class="calc" id="calc"></div><div id="cw"></div></div>
      <div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--green)"></span>Model</div>
        <label class="fld"><span>Setup</span><input class="inp" name="setup" value="${esc(t.setup || '')}" placeholder="Sweep → MSS → FVG" list="dl-setups"></label>
        <datalist id="dl-setups">${setups.map(s => `<option value="${esc(s)}"></option>`).join('')}</datalist>
        <div class="fld">${chips('setupq', cfg.setups, [t.setup], 'var(--green)', true)}</div>
        <div class="row2"><div class="fld"><span>HTF bias</span>${segT('bias', ['Bullish', 'Bearish', 'Neutral'], t.bias, 'sm')}</div>
          <div class="fld"><span>Grade</span>${segT('grade', ['A+', 'A', 'B', 'C'], t.grade, 'sm')}</div></div>
        <div class="fld"><span>Confluences · <b id="mc">${(t.model || []).length}/${model.length}</b></span>${chips('model', model, t.model || [], 'var(--green)')}</div></div>
      <div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--amber)"></span>Psychology</div>
        <div class="fld"><span>How I felt</span>${chips('emotions', emos, t.emotions || [], 'var(--amber)')}</div>
        <div class="fld"><span>Mistakes</span>${chips('mistakes', mist, t.mistakes || [], 'var(--red)')}</div>
        <div class="tog-r" style="border:1px solid var(--b2);border-radius:12px;padding:10px 14px"><span><b style="font-weight:550">Followed my rules</b><br><small class="t3">Turns off automatically when you tag a mistake</small></span>${`<button type="button" class="tog ${t.rules !== false ? 'on' : ''}" data-tog="rules" role="switch" aria-checked="${t.rules !== false}" aria-label="Followed my rules"></button>`}</div></div>
      <div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--violet)"></span>Charts · tap to draw, paste with Ctrl+V</div><div class="thumbs" id="th"></div></div>
      <div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--pink)"></span>Notes</div>
        <textarea class="inp" name="notes" placeholder="Why I took it, what I saw, what I’d do differently">${esc(t.notes || '')}</textarea></div>
    </div></form>`;
  const f = $('#tf', body);
  body.scrollTop = 0;
  L.guard = () => !dirty || confirm('Discard your changes to this trade?');

  const read = () => {
    const fd = new FormData(f), o = { ...t };
    for (const k of ['date', 'time', 'timeOut', 'setup', 'notes']) o[k] = String(fd.get(k) || '').trim();
    for (const k of ['entry', 'stop', 'target', 'exit', 'contracts', 'fees', 'risk', 'pnl']) o[k] = num(fd.get(k));
    o.instrument = chipVals(f, 'inst')[0] || t.instrument || '';
    o.pv = cfg.pv[o.instrument] ?? null;
    o.session = segVal(f, 'session'); o.bias = segVal(f, 'bias'); o.grade = segVal(f, 'grade');
    o.model = chipVals(f, 'model'); o.mistakes = chipVals(f, 'mistakes'); o.emotions = chipVals(f, 'emotions');
    o.rules = $('[data-tog="rules"]', f).classList.contains('on');
    if (o.risk == null && !(o.contracts > 0 && o.pv) && cfg.riskUsd) o.risk = cfg.riskUsd;
    return o;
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
    // Day limits, excluding this trade.
    const others = S.trades.filter(x => x.date === o.date && x.id !== o.id), ds = stats(others);
    const fw = [];
    if (cfg.dailyLossR && ds.totR <= -cfg.dailyLossR) fw.push(['', `Daily loss limit already hit on this day (${fR(ds.totR)}). Logging a trade you already took is fine, but don’t take a new one.`]);
    if (cfg.maxTrades && others.length >= cfg.maxTrades) fw.push(['amber', `${others.length} trades already logged this day. Your max is ${cfg.maxTrades}.`]);
    $('#fw', f).innerHTML = fw.map(([c, m]) => `<div class="warn ${c}" style="margin:0 0 6px">${icon('alert', 16)}<span>${m}</span></div>`).join('');
    $('#mc', f).textContent = `${o.model.length}/${model.length}`;
  };
  const thumbs = () => {
    $('#th', f).innerHTML = imgs.map((im, i) => `<div class="th"><button type="button" class="th-img" data-draw="${i}" aria-label="Draw on chart ${i + 1}"><img src="${im.data}" alt=""></button>
      <button type="button" class="th-x" data-rm="${i}" aria-label="Remove chart ${i + 1}">${icon('x', 13, 2)}</button>
      <select data-tf="${i}" aria-label="Timeframe">${TFS.map(x => `<option value="${x}" ${x === (im.tf || '') ? 'selected' : ''}>${x || 'Timeframe'}</option>`).join('')}</select></div>`).join('')
      + `<label class="th-add">${icon('image', 18)}<span style="display:block;margin-top:4px">Add chart</span><input type="file" accept="image/*" multiple hidden id="fi"></label>`;
    $('#fi', f).onchange = e => addFiles([...e.target.files]);
  };
  const addFiles = async files => {
    for (const file of files) { try { imgs.push({ id: uid(), data: await compress(file), tf: imgs.length ? '' : 'Entry', dirty: true }); } catch (err) { toast(err.message, { err: true }); } }
    dirty = true; thumbs();
  };
  body.addEventListener('paste', e => {
    const files = [...(e.clipboardData?.items || [])].filter(i => i.type.startsWith('image/')).map(i => i.getAsFile()).filter(Boolean);
    if (files.length) { e.preventDefault(); addFiles(files); }
  });
  f.addEventListener('input', e => {
    dirty = true;
    const el = e.target;
    if (el.closest('[data-seg="session"]')) sesTouched = true;
    if ((el.name === 'date' || el.name === 'time') && !sesTouched) {
      const s = sessionAt(f.date.value, f.time.value);
      $$('[data-seg="session"] button', f).forEach(b => b.classList.toggle('on', b.dataset.v === s));
    }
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
    if (rm) { const [im] = imgs.splice(+rm.dataset.rm, 1); if ((t.imgIds || []).includes(im.id)) removed.push(im.id); dirty = true; thumbs(); }
    if (dr) { const im = imgs[+dr.dataset.draw], out = await draw(im.data); if (out) { im.data = out; im.dirty = true; dirty = true; thumbs(); } }
  });
  $('#cx', f).onclick = () => { if (L.guard()) { dirty = false; done(null); } };
  f.onsubmit = async e => {
    e.preventDefault();
    const o = read();
    if (!/^\d{4}-\d\d-\d\d$/.test(o.date)) return toast('Pick a date', { err: true });
    if (o.entry != null && o.entry === o.stop) return toast('Stop can’t equal entry', { err: true });
    o.imgIds = imgs.map(i => i.id);
    try { await saveTrade(o, imgs, removed); }
    catch (err) { return toast('Save failed: ' + err.message, { err: true }); }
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
// Resolves with a new JPEG data URL, or null when cancelled / nothing drawn.
export function draw(src) {
  return new Promise(resolve => {
    const COLORS = ['#ff5468', '#2fe6a0', '#22d3ee', '#fbbf24', '#a45cff', '#ffffff'];
    const TOOLS = [['hand', 'Pan'], ['pen', 'Pen'], ['line', 'Line'], ['level', 'Level'], ['box', 'Zone'], ['arrow', 'Arrow'], ['text', 'Text']];
    let tool = 'pen', color = COLORS[0], width = 1, strokes = [], redo = [], cur = null, result = null;
    const L = pushLayer(`<div class="viewer"><div class="vbar">
      <button class="btn sm" data-close>Cancel</button>
      <div class="seg sm" id="tools" style="flex:none">${TOOLS.map(([k, l]) => `<button class="${k === tool ? 'on' : ''}" data-tool="${k}" aria-label="${l}" title="${l}">${icon(k === 'hand' ? 'orbit' : k, 16)}</button>`).join('')}</div>
      <div style="display:flex;gap:6px" id="cols">${COLORS.map(c => `<button class="sw ${c === color ? 'on' : ''}" data-col="${c}" style="background:${c}" aria-label="Colour"></button>`).join('')}</div>
      <div class="seg sm" id="wd" style="flex:none">${[[0.6, 'S'], [1, 'M'], [1.8, 'L']].map(([v, l]) => `<button class="${v === width ? 'on' : ''}" data-w="${v}">${l}</button>`).join('')}</div>
      <span class="sp"></span>
      <button class="btn icon sm ghost" id="un" aria-label="Undo">${icon('undo', 16)}</button><button class="btn icon sm ghost" id="re" aria-label="Redo">${icon('redo', 16)}</button>
      <button class="btn sm pri" id="dn">Done</button></div>
      <div class="vstage" id="ds"><canvas id="dc"></canvas></div></div>`, { onClose: () => resolve(result) });
    L.guard = () => !strokes.length || result !== null || confirm('Discard your drawing?');
    const cv = $('#dc', L.el), ctx = cv.getContext('2d'), im = new Image();
    const base = () => Math.max(2, Math.max(cv.width, cv.height) / 420);
    const shape = s => {
      const [a, b] = [s.p[0], s.p[s.p.length - 1]], lw = base() * s.w;
      ctx.save(); ctx.strokeStyle = s.c; ctx.fillStyle = s.c; ctx.lineWidth = lw; ctx.lineCap = ctx.lineJoin = 'round';
      ctx.beginPath();
      if (s.t === 'pen') { s.p.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); }
      else if (s.t === 'line') { ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }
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
    const paint = () => { ctx.drawImage(im, 0, 0); strokes.forEach(shape); if (cur) shape(cur); };
    let pz;
    im.onload = () => {
      cv.width = im.naturalWidth; cv.height = im.naturalHeight; paint();
      pz = panzoom($('#ds', L.el), cv, cv.width, cv.height, (phase, x, y) => {
        if (phase === 'down') {
          if (tool === 'hand') return false;
          if (tool === 'text') { const text = prompt('Label'); if (text) { strokes.push({ t: 'text', c: color, w: width, p: [[x, y]], text: text.slice(0, 60) }); redo = []; paint(); } return false; }
          cur = { t: tool, c: color, w: width, p: [[x, y]] }; return true;
        }
        if (phase === 'move' && cur) { if (cur.t === 'pen') cur.p.push([x, y]); else cur.p[1] = [x, y]; paint(); }
        if (phase === 'up' && cur) { if (cur.p.length > 1 || cur.t === 'level') { if (cur.p.length === 1) cur.p.push(cur.p[0]); strokes.push(cur); redo = []; } cur = null; paint(); }
        if (phase === 'cancel') { cur = null; paint(); }
        return true;
      });
      pz.fit();
    };
    im.src = src;
    L.el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tool) { tool = b.dataset.tool; $$('#tools button', L.el).forEach(x => x.classList.toggle('on', x === b)); }
      if (b.dataset.col) { color = b.dataset.col; $$('#cols button', L.el).forEach(x => x.classList.toggle('on', x === b)); }
      if (b.dataset.w) { width = +b.dataset.w; $$('#wd button', L.el).forEach(x => x.classList.toggle('on', x === b)); }
      if (b.id === 'un' && strokes.length) { redo.push(strokes.pop()); paint(); }
      if (b.id === 're' && redo.length) { strokes.push(redo.pop()); paint(); }
      if (b.id === 'dn') { result = strokes.length ? cv.toDataURL('image/jpeg', 0.88) : null; L.guard = null; pz?.stop(); closeLayer(); }
    });
    const key = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); $(e.shiftKey ? '#re' : '#un', L.el).click(); } };
    addEventListener('keydown', key);
    const prevClose = L.onClose; L.onClose = () => { removeEventListener('keydown', key); pz?.stop(); prevClose(); };
  });
}
