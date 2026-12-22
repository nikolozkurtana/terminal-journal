// What if: your own trades again, with extra rules on, such as "stop after 2 losses" or "skip Tuesdays".
import { whatIf, statsU, isClosed, rOf, group, sessionAt, parseYmd, chrono } from './core.js';
import { cfg, saveCfg } from './db.js';
import { esc, fu, uv, pct, plural, tone, icon, axis, dateLabel, toast } from './ui.js';

const on = new Set(); // the rules switched on; a reload starts clean
let names = []; // what those are called
const DAYS = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
const past = t => rOf(t) < -1.1; // fees and a little slippage put an honest full stop just under -1R
const cut = t => (past(t) ? uv(t) / -rOf(t) : uv(t)); // the same loss, stopped at -1R

// The rules that are on become items on the pre-session checklist.
export function keepRules(redraw) {
  const add = names.filter(n => !cfg.routine.includes(n));
  cfg.routine.push(...add); saveCfg(); redraw();
  toast(`Added to your pre-session checklist: ${add.join(', ')}`, { action: 'Undo', onAction: () => { cfg.routine = cfg.routine.filter(x => !add.includes(x)); saveCfg(); redraw(); } });
}
export function pickRule(id) {
  if (!id) return on.clear();
  const was = on.has(id), kind = id.split(':')[0];
  if (kind === 'stop' || kind === 'max') for (const x of [...on]) if (x.startsWith(kind + ':')) on.delete(x); // one limit of each kind
  was ? on.delete(id) : on.add(id);
}

// Only things you know before the entry: a rule like "skip my mistakes" would be cheating.
function rulesFor(closed) {
  const skip = (label, id, key, name) => ({ label, rules: group(closed, key).filter(g => g.k && g.k !== '—' && g.closed >= 3).map(g => ({ id: `${id}:${g.k}`, name: name(g.k), skip: new Set(g.ts) })) });
  return [
    { label: 'Discipline', rules: [
      ...[1, 2, 3].map(n => ({ id: 'stop:' + n, name: `Stop after ${n} ${n > 1 ? 'losses' : 'loss'}`, stop: n })),
      ...[1, 2, 3].map(n => ({ id: 'max:' + n, name: `Max ${plural(n, 'trade')} a day`, max: n })),
      { id: 'cap', name: 'No loss past −1R', cap: true },
      { id: 'kept', name: 'Only with my rules kept', skip: new Set(closed.filter(t => t.rules === false)) }] },
    skip('Sessions', 'ses', t => t.session || sessionAt(t.date, t.time), k => `Skip ${k}`),
    skip('Weekdays', 'day', t => DAYS[(parseYmd(t.date).getDay() + 6) % 7], k => `Skip ${k}`),
    skip('Setups', 'set', 'setup', k => `Skip ${k}`),
    skip('Grades', 'grd', 'grade', k => `Skip ${k} trades`),
    skip('Feelings', 'emo', t => (t.emotions || []).filter(e => (cfg.hurt || []).includes(e)), k => `Not when ${k === k.toUpperCase() ? k : k.toLowerCase()}`),
  ].filter(g => g.rules.length);
}
function run(closed, rs) {
  const least = k => Math.min(...rs.map(r => r[k] || Infinity));
  return { kept: whatIf(closed, { stop: least('stop'), max: least('max'), skip: t => rs.some(r => r.skip?.has(t)) }), val: rs.some(r => r.cap) ? cut : uv };
}

export function whatView(ts) {
  const closed = ts.filter(t => isClosed(t) && uv(t) != null).sort(chrono), head = (t, s, c, extra = '') => `<div class="card-h"><div><h3><span class="dotc" style="--c:${c}"></span>${t}</h3><p>${s}</p></div>${extra}</div>`;
  if (closed.length < 20) return `<div class="card">${head('What if', 'Your own trades, with extra rules on', 'var(--ac)')}<p class="empty">Opens after 20 closed trades in this range (${closed.length} so far).</p></div>`;
  const groups = rulesFor(closed), all = groups.flatMap(g => g.rules), was = statsU(closed, uv);
  for (const r of all) {
    const x = run(closed, [r]);
    r.gain = statsU([...x.kept], x.val).tot - was.tot; r.hits = r.cap ? closed.filter(past).length : closed.length - x.kept.size;
  }
  const picked = all.filter(r => on.has(r.id)), { kept, val } = run(closed, picked), now = statsU([...kept], val), gain = now.tot - was.tot;
  names = picked.map(r => r.name); const fresh = names.some(n => !cfg.routine.includes(n));
  let a = 0, b = 0; const A = [0], B = [0];
  for (const t of closed) { A.push(a += uv(t)); B.push(b += kept.has(t) ? val(t) : 0); } // both lines share every trade's place, so a skipped trade is a flat step
  const { ticks, y, dec } = axis([...A, ...B]), line = s => 'M' + s.map((v, i) => `${((i / closed.length) * 100).toFixed(2)},${y(v).toFixed(2)}`).join('L');
  const fact = (k, v, old, cls = '') => `<div><small>${k}</small><b class="${cls}">${v}</b><span>${picked.length ? 'was ' + old : 'as traded'}</span></div>`;
  const best = all.filter(r => r.gain > 1e-9 && r.hits >= 5).sort((p, q) => q.gain - p.gain).slice(0, 5);
  const year = { month: 'short', year: 'numeric' };
  return `<div class="card">${head('What if', 'Your own trades, with extra rules on', 'var(--ac)', picked.length ? `<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end"><button class="btn sm" data-wikeep ${fresh ? '' : 'disabled'} data-tip="Tick them off in Start session">${icon('check', 14)} ${fresh ? 'Add to my checklist' : 'On your checklist'}</button><button class="btn sm ghost" data-wi="">${icon('x', 14)} Clear</button></div>` : '')}
      <div class="fc"><div class="fc-c"><div class="fc-y">${ticks.map(v => `<span style="top:${y(v)}%">${fu(v, dec)}</span>`).join('')}</div>
        <div class="fc-p">${ticks.map(v => `<u class="${Math.abs(v) < 1e-9 ? 'z' : ''}" style="top:${y(v)}%"></u>`).join('')}<svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Your curve as traded, and with the rules you picked"><path class="was" d="${line(A)}"/>${picked.length ? `<path class="m" d="${line(B)}"/>` : ''}</svg></div>
        <div class="fc-x"><span style="left:0;transform:none">${dateLabel(closed[0].date, year)}</span><span style="left:100%">${dateLabel(closed.at(-1).date, year)}</span></div></div>
      <div class="fc-f">${fact('Total', fu(now.tot), fu(was.tot), tone(now.tot))}${fact('Average trade', fu(now.avg), fu(was.avg), tone(now.avg))}${fact('Deepest dip', fu(now.maxDD), fu(was.maxDD))}${fact('Trades', kept.size, closed.length)}</div></div>
      <p class="hint" style="margin-top:14px">${picked.length ? `<b class="${tone(gain)}">${fu(gain)}</b> against what you did. ${gain > 1e-9 ? 'A rule picked by looking back always looks good on the past, so test it on your next trades before you trust it.' : gain < -1e-9 ? 'On these trades the rules would have cost you.' : 'On these trades the rules change nothing.'}` : 'The grey line is what you did. Pick rules below and a second line shows the same trades with them on.'}</p></div>
    <div class="grid g2" style="margin-top:12px"><div class="card">${head('Rules', 'The number is what each one alone would have changed', 'var(--cyan)')}
        ${groups.map(g => `<div class="lbl" style="margin:14px 0 8px">${g.label}</div><div class="chips sm wi">${g.rules.map(r => `<button class="chip ${on.has(r.id) ? 'on' : ''}" aria-pressed="${on.has(r.id)}" data-wi="${esc(r.id)}" ${r.hits ? '' : 'data-tip="This never came up in these trades"'}>${esc(r.name)} <small class="${r.hits ? tone(r.gain) : ''}">${r.hits ? fu(r.gain, 1) : '—'}</small></button>`).join('')}</div>`).join('')}</div>
      <div class="card">${head('Worth testing', 'The single rules that would have helped most, 5+ trades each', 'var(--green)')}
        ${best.length ? best.map(r => `<button class="li ${on.has(r.id) ? 'on' : ''}" data-wi="${esc(r.id)}" aria-pressed="${on.has(r.id)}"><span class="li-ic ${on.has(r.id) ? 'acc' : ''}">${icon(on.has(r.id) ? 'check' : 'plus', 15)}</span><span class="li-m"><div class="li-t">${esc(r.name)}</div><div class="li-s">${r.cap ? `Changes ${plural(r.hits, 'trade')}` : `Skips ${plural(r.hits, 'trade')}, ${pct(r.hits / closed.length)} of them all`}</div></span><span class="li-r"><b class="up">${fu(r.gain)}</b></span></button>`).join('')
          : '<p class="empty">No single rule beats what you already do. That is a good sign.</p>'}</div></div>`;
}
