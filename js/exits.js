// Exits: how far each trade went for and against you, and what other targets or stops would have made.
import { excursion, exitStats, isClosed, outcome, priceR, plannedRR, rOf, stopPts, dirOf } from './core.js';
import { S, demoTrades, loadImgs, saveTrades } from './db.js';
import { $, $$, esc, fN, fR, pct, plural, tone, icon, sheet, toast, num, dateLabel } from './ui.js';
import { panzoom } from './draw.js';

const known = t => { const x = excursion(t); return x.mfe != null && x.mae != null; };
const missing = ts => ts.filter(t => isClosed(t) && stopPts(t) && !known(t));
// Price was at the entry and at the exit, so the high can't be under either and the low can't be above. A tenth of the stop is left for the spread.
export function hiLoWarn(t) {
  const ps = [t.entry, t.exit].filter(p => p != null), room = (stopPts(t) || 0) / 10;
  if (!ps.length) return '';
  if (t.hi != null && t.hi < Math.max(...ps) - room) return `The highest price can’t be below ${fN(Math.max(...ps))}: you were in the trade there.`;
  if (t.lo != null && t.lo > Math.min(...ps) + room) return `The lowest price can’t be above ${fN(Math.min(...ps))}: you were in the trade there.`;
  return '';
}
export function moveText(t) {
  const { mfe, mae } = excursion(t), r = priceR(t);
  return [mfe != null && `went ${fN(mfe, 2)}R for you`, mae != null && `${fN(mae, 2)}R against you`].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase())
    + (mfe > 0.05 && r > 0.05 ? `. You kept ${pct(Math.min(1, r / mfe))} of the move` : '');
}
// One trade as a line from stop to target, with where you got out.
export function pathBar(t) {
  const r = priceR(t), rr = plannedRR(t), { mfe, mae } = excursion(t);
  if (r == null) return '';
  const a = Math.min(-1, r, -(mae ?? 0)) - 0.12, b = Math.max(1, r, rr ?? 0, mfe ?? 0) + 0.12, x = v => `${(((v - a) / (b - a)) * 100).toFixed(2)}%`, w = (p, q) => `left:${x(p)};width:calc(${x(q)} - ${x(p)})`;
  return `<div class="xp" role="img" aria-label="${esc(`Exit at ${fR(r)}. ${moveText(t)}`)}"><div class="xp-l"><span style="left:${x(r)}" class="${tone(r)}">${fR(r)}</span></div>
    <div class="xp-t"><i class="no" style="${w(-1, 0)}"></i><i class="ok" style="${w(0, Math.max(rr ?? 0, r, mfe ?? 0))}"></i>${mfe != null || mae != null ? `<i class="ran" style="${w(-(mae ?? 0), mfe ?? Math.max(0, r))}"></i>` : ''}
      <u style="left:${x(-1)}"></u><u style="left:${x(0)}"></u>${rr > 0 ? `<u style="left:${x(rr)}"></u>` : ''}<b class="${r > 0.05 ? 'win' : r < -0.05 ? 'loss' : ''}" style="left:${x(r)}"></b></div>
    <div class="xp-l"><small style="left:${x(-1)}">Stop</small><small style="left:${x(0)}">Entry</small>${rr > 0 ? `<small style="left:${x(rr)}">Target</small>` : ''}</div>
    ${mfe != null || mae != null ? `<p class="hint" style="margin:8px 0 0">${moveText(t)}.</p>` : ''}</div>`;
}

// ---------- Analytics → Exits ----------
const card = (i, title, sub, c, body, side = '') => `<div class="card" style="--i:${i}"><div class="card-h"><div><h3><span class="dotc" style="--c:${c}"></span>${title}</h3><p>${sub}</p></div>${side}</div>${body}</div>`;
const fill = n => (n ? `<button class="btn sm" data-act="exits-fill">${icon('edit', 14)} Fill in ${plural(n, 'trade')}</button>` : '');
// Bars side by side; the white one is what you really made.
function bars(items, best) {
  const top = Math.max(0, ...items.map(i => i.tot)), low = Math.min(0, ...items.map(i => i.tot)), sp = top - low || 1, z = (top / sp) * 100;
  return `<div class="xb">${items.map(i => { const h = (Math.abs(i.tot) / sp) * 100; return `<div class="${i.you ? 'you' : i === best ? 'best' : ''}" data-tip="${esc(i.tip)}"><span class="xb-p"><i class="${i.tot < 0 ? 'neg' : ''}" style="top:${i.tot >= 0 ? z - h : z}%;height:${Math.max(1, h)}%"></i><b class="mono" style="top:${i.tot >= 0 ? z - h : z}%">${fR(i.tot, Math.abs(i.tot) >= 100 ? 0 : 1)}</b></span><small>${i.l}</small></div>`; }).join('')}</div>`;
}
function advice(what, items, n) {
  const you = items.find(i => i.you), best = items.reduce((a, b) => (b.tot > a.tot ? b : a)), gain = best.tot - you.tot;
  const real = !best.you && gain > Math.max(1, Math.abs(you.tot) * 0.05);
  return [real ? best : you, `${!real ? (what === 'target' ? 'No fixed target beats the way you exit now.' : 'Your stop distance is fine: a tighter one would not have made more.')
    : what === 'target' ? `Taking everything off at ${best.l} would have made <b class="mono up">${fR(best.tot, 1)}</b> instead of ${fR(you.tot, 1)}.`
      : `A stop at ${best.l} of the distance, with the same money at risk, would have made <b class="mono up">${fR(best.tot, 1)}</b> instead of ${fR(you.tot, 1)}.`} ${n < 30 ? `Only ${plural(n, 'trade')} so far, so treat it as a hint.` : `Worth testing on the next trades before you change your rules.`}`];
}
function scatter(xs, heat) { // full stop-outs all sit at exactly 1R, so they are fanned out a little to be seen and clicked
  const top = Math.min(8, Math.max(2, Math.ceil(Math.max(...xs.map(x => x.mfe))))), y = v => `${(100 - ((Math.max(-1.3, Math.min(top, v)) + 1.3) / (top + 1.3)) * 100).toFixed(2)}%`, x = v => `${((Math.min(1.25, v) / 1.3) * 100).toFixed(2)}%`;
  const ticks = Array.from({ length: top + 2 }, (_, i) => i - 1).filter(v => top < 6 || v % 2 === 0 || v === -1);
  return `<div class="xs"><div class="xs-y">${ticks.map(v => `<span style="top:${y(v)}">${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}R</span>`).join('')}</div>
    <div class="xs-p">${ticks.map(v => `<u style="top:${y(v)}" class="${v ? '' : 'z'}"></u>`).join('')}${heat != null ? `<em style="width:${x(heat)}"><span class="${heat > 0.5 ? 'in' : ''}">9 in 10 winners</span></em>` : ''}
      ${xs.map((p, i) => `<button data-act="trade" data-id="${esc(p.t.id)}" class="${{ win: 'win', loss: 'loss' }[outcome(p.r)] || ''}" style="left:${x(p.mae > 0.97 && p.mae < 1.06 ? 1 + (((i * 37) % 23) - 11) / 130 : p.mae)};top:${y(Math.max(p.mfe, p.r))};height:calc(${y(p.r)} - ${y(Math.max(p.mfe, p.r))})" aria-label="Open the trade of ${esc(p.t.date)}, ${fR(p.r)}" data-tip="${esc(`${dateLabel(p.t.date)} · ${p.t.setup || 'No setup'}\n${fR(p.r)} · best +${fN(p.mfe, 2)}R · worst −${fN(p.mae, 2)}R`)}"></button>`).join('')}</div>
    <div class="xs-x">${[0, 0.25, 0.5, 0.75, 1].map(v => `<span style="left:${x(v)}">${v ? `−${v}R` : '0'}</span>`).join('')}</div></div>
    <p class="hint" style="margin:10px 0 0">Across: how far it went against you. Up: how far it went for you, and the dot is where you got out. A long line above a dot is profit you gave back. Click one to open the trade.</p>`;
}
export function exitsView(ts) {
  const e = exitStats(ts), gaps = missing(ts).length;
  if (e.both.length < 3) return card(0, 'Exits', 'Is your target too far, or your stop too wide?', 'var(--cyan)', `<p class="empty" style="margin:0 0 6px">Add the highest and the lowest price each trade saw while you were in it. From those two numbers this page works out:</p>
      <div class="mlist" style="margin:0 0 16px">${['How much of each move you kept', 'How many losers were at +1R before they turned', 'What a fixed 1R, 2R or 3R target would have made', 'How much tighter your stop could have been'].map(x => `<div class="on"><span class="ck">${icon('check', 11, 3)}</span>${x}</div>`).join('')}</div>
      ${gaps ? `<button class="btn ac sm" data-act="exits-fill">${icon('edit', 14)} Fill in ${plural(gaps, 'trade')}</button><p class="hint">Your saved chart opens beside each trade, so you can read the prices off it. New trades have the two fields under Execution.</p>` : '<p class="hint">Log trades with an entry, a stop and an exit first.</p>'}`);
  const targets = [{ l: 'You', tot: e.target.now, you: true, tip: `Your own exits\n${fR(e.target.now)} over ${plural(e.target.n, 'trade')}` }, ...e.target.list.map(x => ({ l: `${x.k}R`, tot: x.tot, tip: `Everything off at ${x.k}R\n${fR(x.tot)} · reached by ${pct(x.hit / e.target.n)} of trades` }))];
  const stops = [...e.stop.list.map(x => ({ l: `${Math.round(x.s * 100)}%`, tot: x.tot, tip: `Stop at ${Math.round(x.s * 100)}% of the distance, bigger size for the same risk\n${fR(x.tot)} · stopped out ${pct(x.hit / e.stop.n)} of the time` })), { l: 'You', tot: e.stop.now, you: true, tip: `Your own stop\n${fR(e.stop.now)} over ${plural(e.stop.n, 'trade')}` }];
  const [tb, tt] = advice('target', targets, e.target.n), [sb, st] = advice('stop', stops, e.stop.n);
  const big = (i, v, l, s, c = '') => `<div class="card mini" style="--i:${i}" data-tip="${esc(s)}"><div class="v ${c}">${v}</div><div class="l">${l}</div></div>`;
  return `<div class="grid g4">${big(0, pct(e.kept), 'of the move kept on winners', 'Your result divided by the best the trade reached. 60 to 80% is typical for a trader who trails or takes partials.', e.kept >= 0.6 ? 'up' : '')}
      ${big(1, e.heat == null ? '—' : `−${fN(e.heat, 2)}R`, '9 in 10 winners never go below', 'If your winners rarely go far against you, a tighter stop costs you little.')}
      ${big(2, e.losers ? `${e.turned} of ${e.losers}` : '—', 'losers were at +1R first', 'Trades that were up at least what you risked and still ended in a loss. Break-even stops or partials save these.', e.turned ? 'dn' : 'up')}
      ${big(3, `+${fN(e.left, 1)}R`, 'given back in total', 'The best every trade reached, minus what you walked away with, winners only. Nobody gets all of it.')}</div>
    <div style="margin-top:12px">${card(4, 'Every trade', `${plural(e.both.length, 'trade')} with a high and a low`, 'var(--violet)', scatter(e.both, e.heat), fill(gaps))}</div>
    <div class="grid g2" style="margin-top:12px">${card(5, 'If you always took profit at…', 'Total result, in R', 'var(--green)', bars(targets, tb) + `<p class="hint" style="margin:14px 0 0">${tt}</p>`)}
      ${card(6, 'If your stop had been tighter…', 'As a share of your real stop, risking the same money', 'var(--red)', bars(stops, sb) + `<p class="hint" style="margin:14px 0 0">${st}</p>`)}</div>`;
}
export function exitLines(ts) {
  const e = exitStats(ts);
  return e.both.length < 5 ? [] : [`Kept ${pct(e.kept)} of the best price on winners · ${e.turned} of ${e.losers} losers were at +1R first · 9 in 10 winners never went more than ${fN(e.heat, 2)}R against me (${e.both.length} trades with highs and lows)`,
    `Fixed targets instead of my exits: ${e.target.list.map(x => `${x.k}R ${fR(x.tot, 1)}`).join(' | ')} (mine ${fR(e.target.now, 1)})`];
}

// ---------- filling in highs and lows, with the trade's own chart beside it ----------
export function openFill(demo) {
  const all = missing(demo ? demoTrades(demo) : S.trades.filter(t => t.test !== 'back')), list = all.slice(0, 100);
  if (!list.length) return toast('Every closed trade has its high and low');
  const { L, body } = sheet(`<div class="sheet-h"><button class="btn sm" data-close>${icon('check', 14)} Done</button><b>Highs and lows</b><span class="mono t3" style="font-size:12px" id="xfn"></span></div>
    <div class="xf"><div class="xf-l"><p class="hint" style="margin:0 0 12px">The highest and lowest price while you were in the trade. Tab moves on; every number saves as you go.${all.length > list.length ? ` Showing the latest ${list.length} of ${all.length}.` : ''}</p>
      ${list.map(t => `<div class="xf-r" data-id="${esc(t.id)}"><div><b>${esc(dateLabel(t.date))}${t.time ? ` · ${esc(t.time)}` : ''}</b><small>${esc(t.instrument || '')} <span class="${dirOf(t) > 0 ? 'up' : 'dn'}">${dirOf(t) > 0 ? 'long' : 'short'}</span> ${fN(t.entry)} → ${t.exit == null ? '—' : fN(t.exit)} · ${fR(rOf(t))}</small><small class="xf-m"></small></div>
        ${[['hi', 'Highest'], ['lo', 'Lowest']].map(([k, l]) => `<label class="fld"><span>${l}</span><input class="inp num sm" name="${k}" inputmode="decimal" value="${t[k] ?? ''}" placeholder="0.00"></label>`).join('')}</div>`).join('')}</div>
      <div class="xf-c vstage" id="xfc"></div></div>`, { cls: 'full' });
  const box = $('#xfc', body); let at = null, pz = null, wait = Promise.resolve();
  const count = () => { $('#xfn', body).textContent = `${list.filter(t => known(S.trades.find(x => x.id === t.id) || t)).length} / ${list.length}`; };
  async function show(id) {
    if (at === id) return; at = id; pz?.stop(); pz = null;
    $$('.xf-r', body).forEach(r => r.classList.toggle('on', r.dataset.id === id));
    const im = (await loadImgs(S.trades.find(t => t.id === id) || {}).catch(() => []))[0];
    if (at !== id || !box.isConnected) return;
    box.innerHTML = im ? '<img alt="Chart of this trade" draggable="false">' : `<div class="tv-off"><div>${icon('image', 22)}<p style="margin:8px 0 0">No chart saved with this trade. Read the prices off your platform.</p></div></div>`;
    const el = $('img', box); if (el) { el.onload = () => { pz = panzoom(box, el, el.naturalWidth, el.naturalHeight); pz.fit(); }; el.src = im.data; }
  }
  function save(r) {
    const now = S.trades.find(t => t.id === r.dataset.id), msg = $('.xf-m', r); if (!now) return;
    const val = k => { const v = $(`[name=${k}]`, r).value.trim(); return v ? num(v) : null; }, t = { ...now, hi: val('hi'), lo: val('lo') };
    const odd = ['hi', 'lo'].some(k => $(`[name=${k}]`, r).value.trim() && t[k] == null), warn = odd ? 'That is not a number.' : hiLoWarn(t);
    msg.className = `xf-m ${warn ? 'dn' : 'up'}`; msg.textContent = warn || moveText(t);
    if (warn || (t.hi === (now.hi ?? null) && t.lo === (now.lo ?? null))) return;
    wait = wait.then(() => saveTrades([t])).then(count, e => toast('Save failed: ' + e.message, { err: true }));
  }
  body.addEventListener('focusin', e => { const r = e.target.closest('.xf-r'); if (r) show(r.dataset.id); });
  body.addEventListener('change', e => { const r = e.target.closest('.xf-r'); if (r) save(r); });
  body.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); const xs = $$('.xf-r input', body); xs[xs.indexOf(e.target) + 1]?.focus(); if (e.target === xs.at(-1)) save(e.target.closest('.xf-r')); } });
  L.onClose = () => { const r = document.activeElement?.closest?.('.xf-r'); if (r) save(r); pz?.stop(); }; // Esc while still in a field
  count(); show(list[0].id); $('.xf-r input', body)?.focus({ preventScroll: true });
}
