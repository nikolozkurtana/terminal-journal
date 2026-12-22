// Prop desk: evaluation and funded accounts with live limits, pass odds and payouts, plus the risk calculator.
import { S, cfg, saveCfg, instruments } from './db.js';
import { usdOf, passOdds, sizeFor, money } from './core.js';
import { $, $$, esc, icon, sheet, closeLayer, toast, kpi, f$, fN, pct, plural, tone, num, uid, today, dateLabel, seg, segVal, tog } from './ui.js';

// Generic sizes with typical rules; every number stays editable.
const PRESETS = [['25K', { size: 25000, target: 1500, dd: 1500, daily: 500 }], ['50K', { size: 50000, target: 3000, dd: 2500, daily: 1100 }],
  ['100K', { size: 100000, target: 6000, dd: 3000, daily: 2200 }], ['150K', { size: 150000, target: 9000, dd: 4500, daily: 3300 }]];
const isDate = s => /^\d{4}-\d\d-\d\d$/.test(s || '');
const byDate = (a, b) => a.date.localeCompare(b.date);
const commit = () => { saveCfg(); dispatchEvent(new Event('cfg')); }; // main.js re-renders the page and the mailbox badge
const bar = (f, c) => `<div class="pbar"><i style="width:${(Math.max(0, Math.min(1, f || 0)) * 100).toFixed(1)}%;--c:${c}"></i></div>`;

// Where an account stands: its closed live trades and payouts replayed in date order.
export function acctState(p, trades = S.trades, day = today()) {
  const size = p.size || 0, ev = trades.filter(t => t.acct === p.id && t.test !== 'back' && (!p.start || t.date >= p.start) && usdOf(t) != null)
    .map(t => ({ k: t.date + (t.time || ''), d: t.date, v: usdOf(t), tr: 1 }))
    .concat((p.payouts || []).map(x => ({ k: x.date + '~', d: x.date, v: -x.amount }))) // '~' sorts after any trade time that day
    .sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0)); // code-point order: localeCompare puts '~' before digits
  // Trailing: the floor follows the highest balance (after each closed trade; open P&L is unknown here)
  // until it reaches the starting balance, then stays there. Static: start balance minus max drawdown.
  const dd = p.dd || 0, floorAt = h => (p.trailing ? Math.min(h - dd, size) : size - dd), days = {};
  let bal = size, hwm = size, profit = 0, n = 0, blown = '';
  for (const e of ev) {
    bal += e.v; hwm = Math.max(hwm, bal); // a payout lowers the balance and the room, never the floor
    if (!e.tr) continue;
    profit += e.v; n++; days[e.d] = (days[e.d] || 0) + e.v;
    if (dd > 0 && !blown && bal <= floorAt(hwm)) blown = e.d; // only a trade breaches: the firm approved the payout
  }
  const floor = floorAt(hwm);
  const dv = Object.values(days), tot = dv.reduce((a, b) => a + b, 0), best = dv.length ? Math.max(...dv) : 0, todayPnl = days[day] || 0;
  return {
    bal, hwm, floor, room: bal - floor, profit, n, days, tradingDays: dv.length, todayPnl, todayLoss: Math.max(0, -todayPnl),
    paid: (p.payouts || []).reduce((a, x) => a + x.amount, 0), share: tot > 0 && best > 0 ? best / tot : null,
    reached: p.target > 0 && profit >= p.target, blown, dailyHit: p.daily > 0 && -todayPnl >= p.daily,
    locked: !!p.trailing && hwm - dd >= size,
  };
}

// Seeded per account so the odds don't wobble every time the page redraws.
function rng(str) {
  let s = [...str].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function odds(p, st) {
  if (p.phase === 'Funded' || p.status !== 'active' || st.reached || st.blown) return '';
  const msg = t => `<div class="odds"><span class="li-ic acc">${icon('target', 16)}</span><p>${t}</p></div>`;
  if (!(p.target > 0) || !(p.dd > 0)) return msg('Add a profit target and a max drawdown to see your chance to pass.');
  if (st.tradingDays < 5) return msg(`Your chance to pass shows up after 5 trading days on this account (${st.tradingDays} so far).`);
  // shortcut: replays from today's balance with the room you have now as the drawdown, stricter than a real trail (which sits a full drawdown behind each new high); a guide, not a promise
  const o = passOdds(Object.values(st.days), { target: p.target - st.profit, dd: st.room, daily: p.daily || 0, trailing: !!p.trailing && !st.locked, rnd: rng(p.id) });
  if (!o) return '';
  const more = Math.max(Math.round(o.days || 0), (p.minDays || 0) - st.tradingDays), still = 1 - o.pass - o.fail;
  const c = o.pass >= 0.6 ? 'var(--green)' : o.pass >= 0.35 ? 'var(--amber)' : 'var(--red)';
  return `<div class="odds"><b style="color:${c}">${o.pass > 0.99 ? '99%+' : pct(o.pass)}</b><p>Chance to pass from here, replaying your ${st.tradingDays} trading days 3,000 times.${st.tradingDays < 20 ? ` <span style="color:var(--amber)">${st.tradingDays} days is a small sample, so read it as a rough guess.</span>` : ''}
    ${o.days ? `Usually about ${plural(more, 'more trading day')}.` : ''} ${pct(o.fail)} fail${still > 0.005 ? ` · ${pct(still)} still going after 60 days` : ''}.</p></div>`;
}

function card(p, st, i) {
  const id = esc(p.id), live = p.status === 'active', ev = p.phase !== 'Funded', pays = p.payouts || [];
  const [pl, pc] = live ? (ev ? ['Evaluation', 'var(--ac)'] : ['Funded', 'var(--green)'])
    : { passed: ['Passed', 'var(--green)'], failed: ['Failed', 'var(--red)'] }[p.status] || [p.status || 'Inactive', 'var(--t3)'];
  const roomF = p.dd > 0 ? st.room / p.dd : 0, usedF = p.daily > 0 ? st.todayLoss / p.daily : 0, need = Math.max(0, (p.minDays || 0) - st.tradingDays);
  const warn = (c, ic, t, a = '') => `<div class="warn ${c}" style="margin:0;align-items:center">${icon(ic, 16)}<span style="flex:1">${t}</span>${a
    ? `<button class="chip" data-pa="${a}" data-id="${id}">${{ passed: 'Mark passed', failed: 'Mark failed', fund: 'Add funded account' }[a]}</button>` : ''}</div>`;
  // Crossing a target or a limit only offers the change; the status never flips on its own.
  const alerts = live ? [
    ev && st.reached && warn('ok', 'check', need ? `Target reached · ${plural(need, 'more trading day')} to go` : 'Target reached', need ? '' : 'passed'),
    st.blown && warn('', 'alert', `Hit the drawdown floor (${f$(st.floor, false)}) on ${dateLabel(st.blown, { day: 'numeric', month: 'short' })}`, 'failed'),
    !st.blown && st.dailyHit && warn('amber', 'alert', 'Daily loss limit hit · done for today', 'failed'),
  ] : [ev && p.status === 'passed' && warn('ok', 'check', 'Passed. Add the funded account to keep tracking it.', 'fund')];
  return `<div class="card acct" style="--i:${i + 1}">
    <div class="acct-h"><div><h3>${esc(p.name || 'Account')}</h3><small>${esc(p.firm || 'Prop account')} · ${f$(p.size, false)}</small></div>
      <div style="display:flex;gap:6px;align-items:center;flex:none"><span class="pill c" style="--c:${pc}">${esc(pl)}</span>
        <button class="btn icon sm ghost" data-pa="edit" data-id="${id}" aria-label="Edit ${esc(p.name)}" data-tip="Edit">${icon('pen', 15)}</button></div></div>
    <div><div class="bal">${f$(st.bal, false)}</div>
      <div class="mono ${tone(st.profit)}" style="font-size:12px;margin-top:3px">${f$(st.profit)} · ${plural(st.n, 'trade')}${isDate(p.start) ? ' since ' + dateLabel(p.start, { day: 'numeric', month: 'short' }) : ''}</div></div>
    ${alerts.filter(Boolean).join('')}
    <div class="lim">
      ${p.target > 0 ? `<div><div class="kvl"><span>Profit target</span><b>${f$(st.profit)} / ${f$(p.target, false)}</b></div>${bar(st.profit / p.target, 'var(--green)')}</div>` : ''}
      ${p.dd > 0 ? `<div><div class="kvl"><span>Drawdown room</span><b>${f$(st.room, false)}</b></div>${bar(roomF, roomF > 0.5 ? 'var(--green)' : roomF > 0.25 ? 'var(--amber)' : 'var(--red)')}
        <div class="t3" style="font-size:11.5px;margin-top:5px">Floor ${f$(st.floor, false)} · ${p.trailing ? (st.locked ? 'trailing, locked at the start balance' : 'trailing') : 'static'} · max ${f$(p.dd, false)}</div></div>` : ''}
      ${p.daily > 0 ? `<div><div class="kvl"><span>Today</span><b>${f$(st.todayPnl)} <span class="t3">· limit −${f$(p.daily, false)}</span></b></div>${bar(usedF, usedF >= 0.8 ? 'var(--red)' : usedF >= 0.5 ? 'var(--amber)' : 'var(--green)')}</div>` : ''}
      <div class="kvl"><span>Trading days</span><b>${st.tradingDays}${p.minDays ? ' / ' + p.minDays : ''}</b></div>
      <div class="kvl" data-tip="Your best day as a share of total profit. Many firms cap it at 30–50%."><span>Best day share</span><b ${st.share >= 0.5 ? 'style="color:var(--amber)"' : ''}>${st.share == null ? '—' : pct(st.share)}</b></div>
    </div>
    ${odds(p, st)}
    ${!ev || pays.length ? `<div><div class="kvl"><span>Payouts</span><b>${f$(st.paid, false)}${pays.length && p.split != null ? ` <span class="t3">· you kept ${f$((st.paid * p.split) / 100, false)}</span>` : ''}</b></div>
      ${pays.map((x, j) => `<div class="kvl" style="margin-top:6px"><span>${dateLabel(x.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        <span style="display:flex;align-items:center;gap:2px"><b>${f$(x.amount, false)}</b><button class="btn icon sm ghost" data-pa="unpay" data-id="${id}" data-j="${j}" aria-label="Remove this payout">${icon('x', 13)}</button></span></div>`).join('')}
      <button class="btn sm" style="margin-top:10px" data-pa="pay" data-id="${id}">${icon('plus', 13)} Add payout</button></div>` : ''}
  </div>`;
}

function onClick(e) {
  const b = e.target.closest('[data-pa]');
  if (!b) return;
  const a = b.dataset.pa, p = cfg.props.find(x => x.id === b.dataset.id);
  if (a === 'add') return openEdit();
  if (!p) return;
  if (a === 'edit') openEdit(p.id);
  else if (a === 'pay') openPayout(p);
  else if (a === 'restore') { p.status = p.prev || 'active'; delete p.prev; commit(); toast(`${p.name} is back on the desk`); }
  else if (a === 'fund') openEdit(null, { name: `${p.name.replace(/\s*\beval(uation)?\b/i, '')} Funded`.trim(), firm: p.firm, phase: 'Funded', size: p.size, dd: p.dd, daily: p.daily, trailing: p.trailing, split: p.split ?? 80 });
  else if (a === 'unpay') {
    const [x] = p.payouts.splice(+b.dataset.j, 1);
    commit();
    toast(`Payout of ${f$(x.amount, false)} removed`, { action: 'Undo', onAction: () => { p.payouts.push(x); p.payouts.sort(byDate); commit(); } });
  } else if (a === 'passed' || a === 'failed') {
    p.status = a; commit();
    toast(`${p.name} marked ${a}`, { action: 'Undo', onAction: () => { p.status = 'active'; commit(); } });
  }
}

function openEdit(id, pre = {}) {
  const old = cfg.props.find(x => x.id === id), p = old || { phase: 'Evaluation', start: today(), trailing: true, split: 80, ...pre };
  const f = (k, l, ph) => `<label class="fld"><span>${l}</span><input class="inp num" data-f="${k}" inputmode="decimal" placeholder="${ph}" value="${p[k] ?? ''}"></label>`;
  const { body } = sheet(`<div class="sheet-h"><button class="btn sm" data-close>Cancel</button><b>${old ? 'Edit account' : 'New account'}</b><button class="btn ac sm" data-s="save">Save</button></div>
    <div class="sheet-b">
      ${old ? '' : `<div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--ac)"></span>Start from a preset</div>
        <div class="chips">${PRESETS.map(([k], i) => `<button type="button" class="chip" style="--c:var(--ac)" data-pre="${i}">${k}</button>`).join('')}</div>
        <p class="hint">Typical numbers. Change them to match your firm’s rules.</p></div>`}
      <div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--cyan)"></span>Account</div>
        <div class="row2"><label class="fld"><span>Name</span><input class="inp" data-f="name" maxlength="60" placeholder="50K Eval" value="${esc(p.name ?? '')}"></label>
          <label class="fld"><span>Firm</span><input class="inp" data-f="firm" maxlength="60" placeholder="Firm name" value="${esc(p.firm ?? '')}"></label></div>
        <div class="row2"><div class="fld"><span>Phase</span>${seg('phase', ['Evaluation', 'Funded'], p.phase || 'Evaluation', 'sm')}</div>
          <label class="fld"><span>Start date</span><input class="inp" type="date" data-f="start" value="${esc(p.start || today())}"></label></div>
        ${old && old.status !== 'archived' ? `<div class="fld"><span>Status</span>${seg('status', [['active', 'Active'], ['passed', 'Passed'], ['failed', 'Failed']], old.status, 'sm')}</div>` : ''}</div>
      <div class="f-sec"><div class="lbl"><span class="dotc" style="--c:var(--orange)"></span>Rules</div>
        <div class="row2">${f('size', 'Account size $', '50000')}${f('target', 'Profit target $', '3000')}${f('dd', 'Max drawdown $', '2500')}
          ${f('daily', 'Daily loss limit $', '1100')}${f('minDays', 'Min trading days', '5')}${f('split', 'Profit split %', '80')}</div>
        <div class="tog-r"><span>Trailing drawdown<small class="t3" style="display:block;font-size:11.5px">Follows your highest balance until the floor reaches the starting balance</small></span>${tog('trailing', p.trailing)}</div></div>
      <div id="perr"></div>
      ${old ? `<div class="f-sec" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-s="arch">${icon(old.status === 'archived' ? 'undo' : 'box', 15)} ${old.status === 'archived' ? 'Restore' : 'Archive'}</button>
        <button class="btn danger" data-s="del">${icon('trash', 15)} Delete</button></div>` : ''}
    </div>`);
  let armed = 0;
  body.onclick = e => {
    const b = e.target.closest('[data-pre],[data-s]');
    if (!b) return;
    if (b.dataset.pre) {
      const [k, v] = PRESETS[b.dataset.pre], nm = $('[data-f="name"]', body);
      for (const [f, x] of Object.entries(v)) $(`[data-f="${f}"]`, body).value = x;
      if (!nm.value.trim()) nm.value = `${k} ${segVal(body, 'phase') === 'Funded' ? 'Funded' : 'Eval'}`;
      return $$('[data-pre]', body).forEach(c => c.classList.toggle('on', c === b));
    }
    const s = b.dataset.s;
    if (s === 'arch') {
      if (old.status === 'archived') { old.status = old.prev || 'active'; delete old.prev; } else { old.prev = old.status; old.status = 'archived'; } // a restore keeps Passed or Failed
      commit(); closeLayer();
      return toast(old.status === 'archived' ? `${old.name} archived · it’s at the bottom of the page` : `${old.name} restored`);
    }
    if (s === 'del') {
      if (Date.now() - armed > 4000) { armed = Date.now(); b.innerHTML = `${icon('trash', 15)} Tap again to delete`; return; }
      cfg.props = cfg.props.filter(x => x !== old); commit(); closeLayer();
      return toast(`${old.name} deleted · its trades stay in your journal`);
    }
    const v = k => $(`[data-f="${k}"]`, body).value.trim(), m = k => money(v(k));
    const o = { name: v('name'), firm: v('firm'), phase: segVal(body, 'phase') || 'Evaluation', start: v('start'), size: m('size'), target: m('target'), dd: m('dd'),
      daily: m('daily'), minDays: num(v('minDays')), split: num(v('split')), trailing: $('[data-tog="trailing"]', body).classList.contains('on') };
    if (old && segVal(body, 'status')) o.status = segVal(body, 'status');
    const err = [
      !(o.size > 0) && 'Account size must be above 0.',
      !(o.dd > 0) ? 'Max drawdown must be above 0.' : o.size > 0 && o.dd >= o.size && 'Max drawdown must be smaller than the account size.',
      o.phase === 'Evaluation' && !(o.target > 0) && 'An evaluation needs a profit target above 0.',
      [o.target, o.daily].some(x => x != null && x < 0) && 'Target and daily limit can’t be negative.',
      o.minDays != null && !(Number.isInteger(o.minDays) && o.minDays >= 0) && 'Min trading days must be a whole number.',
      o.split != null && !(o.split >= 0 && o.split <= 100) && 'Profit split is a % from 0 to 100.',
      !isDate(o.start) && 'Pick a start date.',
    ].filter(Boolean);
    if (err.length) return ($('#perr', body).innerHTML = `<div class="warn">${icon('alert', 16)}<span>${err.join('<br>')}</span></div>`);
    o.name ||= `${fN(o.size / 1000, 1)}K ${o.phase === 'Funded' ? 'Funded' : 'Eval'}`;
    if (old) Object.assign(old, o); else cfg.props.push({ id: uid(), status: 'active', payouts: [], ...o });
    commit(); closeLayer();
    toast(old ? 'Account saved' : `${o.name} added · pick it when you log a trade`);
  };
}

function openPayout(p) {
  const { body } = sheet(`<div class="sheet-h"><button class="btn sm" data-close>Cancel</button><b>Payout · ${esc(p.name)}</b><button class="btn ac sm" id="pps">Save</button></div>
    <div class="sheet-b"><div class="row2"><label class="fld"><span>Date</span><input class="inp" type="date" id="ppd" value="${today()}"></label>
      <label class="fld"><span>Amount before split $</span><input class="inp num" id="ppa" inputmode="decimal" placeholder="2000"></label></div>
      <p class="hint" id="ppk"></p><div id="ppe"></div></div>`, { cls: 'narrow' });
  const amt = () => money($('#ppa', body).value);
  const hint = () => {
    const a = amt();
    $('#ppk', body).innerHTML = p.split == null ? 'Log the full payout amount.' : a > 0 ? `You keep <b>${f$((a * p.split) / 100, false)}</b> at a ${fN(p.split)}% split.` : `Log it before the split; ${fN(p.split)}% is yours.`;
  };
  body.oninput = hint; hint();
  $('#pps', body).onclick = () => {
    const date = $('#ppd', body).value, amount = amt();
    if (!isDate(date) || !(amount > 0)) return ($('#ppe', body).innerHTML = `<div class="warn">${icon('alert', 16)}<span>Pick a date and an amount above 0.</span></div>`);
    (p.payouts ||= []).push({ date, amount }); p.payouts.sort(byDate);
    commit(); closeLayer(); toast(`Payout of ${f$(amount, false)} logged`);
  };
}

// ---------- risk calculator ----------
const last = { inst: '', stop: '', mode: '%', risk: '' }; // remembered until the app reloads
export function openCalc() {
  const accts = cfg.props.filter(p => p.status === 'active'), insts = instruments();
  const risk0 = last.risk || (last.mode === '%' ? cfg.riskPct ?? 1 : cfg.riskUsd ?? '');
  const { body } = sheet(`<div class="sheet-h"><b>Risk calculator</b><button class="btn sm" data-close>Close</button></div>
    <div class="sheet-b">
      <div class="row2"><label class="fld"><span>Instrument</span><select class="inp" data-c="inst">${insts.map(k => `<option value="${esc(k)}" ${k === last.inst ? 'selected' : ''}>${esc(k)} · $${fN(cfg.pv[k])} / pt</option>`).join('')}</select></label>
        <label class="fld"><span>Stop · points</span><input class="inp num" data-c="stop" inputmode="decimal" placeholder="20" value="${esc(last.stop)}"></label></div>
      <div class="row2"><label class="fld"><span>Account $</span><input class="inp num" data-c="size" inputmode="decimal" placeholder="50000" value="${cfg.account ?? ''}"></label>
        <div class="fld"><span>Risk per trade</span><div style="display:flex;gap:6px"><div style="flex:none;width:88px">${seg('cmode', ['%', '$'], last.mode)}</div>
          <input class="inp num" data-c="risk" inputmode="decimal" value="${esc(risk0)}" aria-label="Risk per trade"></div></div></div>
      ${accts.length ? `<label class="fld"><span>Prop account · optional</span><select class="inp" data-c="acct"><option value="">None</option>${accts.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></label>` : ''}
      <div class="calc" id="cc1"></div><div class="calc" id="cc2" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-top:10px;display:none"></div><div id="ccw"></div>
      <p class="hint">Whole contracts for futures; “Exact size” is the lot size a CFD would take. Prop limits come from the closed trades tagged to that account.</p></div>`);
  const q = k => $(`[data-c="${k}"]`, body);
  const cell = (l, v, tip = '') => `<div ${tip ? `data-tip="${tip}"` : ''}><small>${l}</small><b>${v}</b></div>`;
  const losses = k => { const n = Math.floor(k + 1e-9); return `${n} loss${n === 1 ? '' : 'es'}`; };
  let mode = last.mode;
  const calc = () => {
    const pv = cfg.pv[q('inst').value], sp = money(q('stop').value), size = money(q('size').value), rv = (mode === '%' ? num : money)(q('risk').value); // "0,125" % is a decimal
    const p = accts.find(x => x.id === q('acct')?.value), st = p && acctState(p), left = p?.daily > 0 ? p.daily - st.todayLoss : null;
    const budget = rv > 0 ? (mode === '%' ? (size > 0 ? (size * rv) / 100 : null) : rv) : null;
    const n = sizeFor(budget, sp, pv), risk = n ? n * sp * pv : null, exact = budget && sp > 0 && pv > 0 ? budget / (sp * pv) : null;
    Object.assign(last, { inst: q('inst').value, stop: q('stop').value, mode, risk: q('risk').value });
    $('#cc1', body).innerHTML = [cell('Contracts', n ?? '—'), cell('Risk', f$(risk, false)), cell('% of acct', size > 0 && risk ? pct(risk / size, 2) : '—'),
      cell('Budget', f$(budget, false)), cell('$ / point', n ? f$(n * pv, false) : '—', 'What one point is worth at this size'),
      cell('Exact size', exact ? fN(exact, 2) : '—', 'Unrounded size: the lot size for a CFD'), cell('Max stop @1', budget && pv > 0 ? fN(budget / pv, 1) + ' pt' : '—', 'Widest stop that fits the budget with 1 contract'),
      cell('2R pays', f$(risk && 2 * risk, false))].join('');
    const c2 = $('#cc2', body);
    c2.style.display = st ? '' : 'none';
    if (st) c2.innerHTML = [cell('DD room', f$(st.room, false), 'Balance minus the drawdown floor'), cell('% of room', risk && st.room > 0 ? pct(risk / st.room, 1) : '—'),
      cell('To floor', risk && st.room > 0 ? losses(st.room / risk) : '—', 'Full losses at this size before the drawdown floor'),
      ...(left != null ? [cell('Daily left', f$(left, false)), cell('% of daily', risk && left > 0 ? pct(risk / left, 1) : '—'),
        cell('To daily', risk && left > 0 ? losses(left / risk) : '—', 'Full losses at this size before today’s limit')] : [])].join('');
    const w = [];
    if (budget && sp > 0 && pv > 0 && n === 0) w.push(['amber', `Too wide for 1 contract at this risk. Widest stop: ${fN(budget / pv, 1)} pts.`]);
    if (size > 0 && risk && (risk / size) * 100 > (cfg.maxRiskPct || 2)) w.push(['amber', `${pct(risk / size, 1)} of the account is above your ${fN(cfg.maxRiskPct || 2)}% max.`]);
    if (st && risk && p.dd > 0 && risk >= st.room) w.push(['', 'One loss takes this account to its drawdown floor.']);
    else if (left != null && risk && risk >= left) w.push(['', 'One loss breaks today’s daily limit.']);
    $('#ccw', body).innerHTML = w.map(([c, t]) => `<div class="warn ${c}">${icon('alert', 16)}<span>${t}</span></div>`).join('');
  };
  body.oninput = e => {
    const m = segVal(body, 'cmode') || '%';
    if (m !== mode) { // keep the same dollars at risk when switching % ↔ $
      const s = money(q('size').value), r = (mode === '%' ? num : money)(q('risk').value);
      if (s > 0 && r > 0) q('risk').value = m === '$' ? +((s * r) / 100).toFixed(2) : +((r / s) * 100).toFixed(3);
      mode = m;
    }
    if (e.target.dataset?.c === 'acct') { const p = accts.find(x => x.id === e.target.value); if (p) q('size').value = Math.round(acctState(p).bal); }
    calc();
  };
  calc();
}

// ---------- page ----------
export default {
  render(root) {
    const st = new Map(cfg.props.map(p => [p.id, acctState(p)]));
    const live = cfg.props.filter(p => p.status === 'active'), funded = live.filter(p => p.phase === 'Funded'), arch = cfg.props.filter(p => p.status === 'archived');
    const order = { active: 0, passed: 1, failed: 2 };
    const shown = cfg.props.filter(p => p.status !== 'archived').sort((a, b) => (order[a.status] ?? 3) - (order[b.status] ?? 3) || (b.start || '').localeCompare(a.start || ''));
    // Evaluations only; an archived one counts by what its trades say.
    const result = p => (p.phase === 'Funded' ? '' : p.status !== 'archived' ? p.status : p.prev && p.prev !== 'active' ? p.prev : st.get(p.id).reached ? 'passed' : st.get(p.id).blown ? 'failed' : '');
    const passed = cfg.props.filter(p => result(p) === 'passed').length, failed = cfg.props.filter(p => result(p) === 'failed').length;
    const paid = cfg.props.reduce((a, p) => a + st.get(p.id).paid, 0), kept = cfg.props.reduce((a, p) => a + (st.get(p.id).paid * (p.split ?? 100)) / 100, 0);
    root.innerHTML = `<div class="pg">
      <header class="ph"><div><h1>Prop desk</h1><p>Evaluations, funded accounts and payouts. Tag a trade to an account when you log it.</p></div>
        <div class="ph-r"><button class="btn" data-act="calc">${icon('calc', 15)} Risk calculator</button><button class="btn ac" data-pa="add">${icon('plus', 15)} Add account</button></div></header>
      ${cfg.props.length ? `<div class="grid g4">
        ${kpi({ v: String(live.length), label: 'Active accounts', sub: `${live.length - funded.length} evaluation · ${funded.length} funded`, c: 'var(--ac)' })}
        ${kpi({ v: f$(funded.reduce((a, p) => a + (p.size || 0), 0), false), label: 'Funded capital', sub: funded.length ? plural(funded.length, 'funded account') : 'Pass an evaluation to get here', c: 'var(--green)' })}
        ${kpi({ v: f$(paid, false), label: 'Paid out', sub: paid ? `You kept ${f$(kept, false)}` : 'No payouts yet', c: 'var(--amber)' })}
        ${kpi({ v: passed + failed ? pct(passed / (passed + failed)) : '—', label: 'Pass rate', sub: `${passed} passed · ${failed} failed`, c: 'var(--cyan)' })}</div>` : ''}
      <div class="sec">${shown.length ? `<div class="sec-h"><span class="lbl">Accounts</span></div><div class="grid g2">${shown.map((p, i) => card(p, st.get(p.id), i)).join('')}</div>`
        : `<div class="card" style="text-align:center;padding:42px 20px"><span class="li-ic acc" style="margin:0 auto 14px;width:46px;height:46px">${icon('building', 22)}</span>
          <h3 style="margin:0 0 6px;font-size:17px">${arch.length ? 'No active accounts' : 'Track your prop accounts'}</h3>
          <p class="empty" style="max-width:430px;margin:0 auto 18px">Add an evaluation or a funded account, tag trades to it when you log them, and watch your balance, drawdown room, daily limit and chance to pass update live.</p>
          <button class="btn ac" data-pa="add">${icon('plus', 15)} Add account</button></div>`}</div>
      ${arch.length ? `<details class="sec"><summary class="lbl" style="cursor:pointer;padding:4px 2px">Archived · ${arch.length}</summary>
        <div class="card" style="margin-top:10px">${arch.map(p => `<div class="li"><span class="li-ic">${icon('box', 16)}</span>
          <div class="li-m"><div class="li-t">${esc(p.name || 'Account')}</div><div class="li-s">${esc([p.firm, p.phase].filter(Boolean).join(' · '))} · ${plural(st.get(p.id).n, 'trade')} · ${f$(st.get(p.id).profit)}</div></div>
          <div class="li-r"><button class="btn sm" data-pa="restore" data-id="${esc(p.id)}">Restore</button></div></div>`).join('')}</div></details>` : ''}
    </div>`;
    root.onclick = onClick;
  },
};
