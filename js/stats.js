// Stats: performance, distribution, breakdowns, discipline and psychology.
import { stats, group, equity, histogram, rOf, riskOf, plannedRR, minutesBetween, parseYmd, addDays, SESSIONS } from './core.js';
import { S, cfg } from './db.js';
import { $, esc, fR, f$, fN, pct, tone, icon, kpi, hbars, mountCurve, seg, segVal, today, dateLabel, MOODS, initials } from './ui.js';
import { weekly } from './parts.js';

let range = 'all', inst = '';
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function scope() {
  const from = range === 'all' ? '' : addDays(today(), 1 - +range);
  return S.trades.filter(t => t.date >= from && (!inst || t.instrument === inst));
}
const rowsOf = (gs, go) => gs.map(x => ({ k: x.k, val: x.totR, right: `<span class="${tone(x.totR)}">${fR(x.totR, 1)}</span> · ${pct(x.win)} · ${x.n}`,
  tip: `avg ${fR(x.avgR)} · PF ${x.pf == null ? '—' : x.pf === Infinity ? '∞' : x.pf.toFixed(2)}`, go: go ? go(x.k) : '' }));
const card = (title, sub, c, body) => `<div class="card"><div class="card-h"><div><h3><span class="dotc" style="--c:${c}"></span>${title}</h3>${sub ? `<p>${sub}</p>` : ''}</div></div>${body}</div>`;
const mini = (l, v, cls = '', tip = '') => `<div class="card mini" ${tip ? `data-tip="${esc(tip)}"` : ''}><div class="v ${cls}">${v}</div><div class="l">${l}</div></div>`;

function body() {
  const ts = scope(), s = stats(ts), wk = weekly(ts), closed = ts.filter(t => rOf(t) != null);
  const holds = closed.map(t => minutesBetween(t.time, t.timeOut)).filter(m => m != null);
  const rrs = ts.map(plannedRR).filter(v => v != null && v > 0);
  const days = new Set(closed.map(t => t.date)).size;
  const over = cfg.account ? ts.filter(t => riskOf(t) && riskOf(t) / cfg.account > (cfg.maxRiskPct || 2) / 100).length : 0;
  // bins centred on whole and half R, so a −1.03R loss (fees) counts as −1R
  const bins = histogram(closed.map(rOf), 0.5, -2.25, 4.25), bmax = Math.max(1, ...bins.map(b => b.n));
  const byWd = group(closed, t => WD[(parseYmd(t.date).getDay() + 6) % 7]).sort((a, b) => WD.indexOf(a.k) - WD.indexOf(b.k));
  const bySes = group(closed, 'session').sort((a, b) => SESSIONS.indexOf(a.k) - SESSIONS.indexOf(b.k));
  const byHour = group(closed.filter(t => t.time), t => t.time.slice(0, 2) + ':00').sort((a, b) => a.k.localeCompare(b.k));
  const byGrade = group(closed.filter(t => t.grade), 'grade').sort((a, b) => ['A+', 'A', 'B', 'C'].indexOf(a.k) - ['A+', 'A', 'B', 'C'].indexOf(b.k));
  const byDir = group(closed, t => (t.entry > t.stop ? 'Long' : 'Short'));
  const model = cfg.model.map(m => { const yes = closed.filter(t => (t.model || []).includes(m)), no = closed.filter(t => !(t.model || []).includes(m));
    const a = stats(yes), b = stats(no); return { k: m, n: yes.length, a, b }; }).filter(x => x.n).sort((x, y) => (y.a.avgR ?? -9) - (x.a.avgR ?? -9));
  const mis = group(ts.filter(t => t.mistakes?.length), t => t.mistakes).sort((a, b) => a.totR - b.totR);
  const emo = group(closed.filter(t => t.emotions?.length), t => t.emotions).sort((a, b) => b.avgR - a.avgR);
  const moodR = [1, 2, 3, 4, 5].map(m => { const ds = Object.values(S.days).filter(d => d.before === m).map(d => d.date); const x = stats(closed.filter(t => ds.includes(t.date))); return { m, ...x }; });
  const confl = closed.length ? stats(closed.filter(t => (t.model || []).length >= Math.ceil(cfg.model.length / 2))) : null;

  return `
  <div class="grid g4">
    ${kpi({ v: fR(s.totR), label: 'Net R', sub: `${f$(s.usd)} · ${s.closed} closed`, badge: `${s.open} open`, c: 'var(--orange)', bars: wk.map(w => w.totR), tips: wk.map(w => `Week of ${dateLabel(w.from, { day: 'numeric', month: 'short' })}\n${fR(w.totR)}`) })}
    ${kpi({ v: pct(s.win), label: 'Win rate', sub: `${s.w}W · ${s.l}L · ${s.be}BE`, badge: `${s.curStreak > 0 ? s.curStreak + 'W' : s.curStreak < 0 ? -s.curStreak + 'L' : '0'} streak`, c: 'var(--green)', bars: wk.map(w => w.win || 0) })}
    ${kpi({ v: s.pf == null ? '—' : s.pf === Infinity ? '∞' : s.pf.toFixed(2), label: 'Profit factor', sub: `avg win ${fR(s.avgWin, 1)} · loss ${fR(s.avgLoss, 1)}`, badge: `exp ${fR(s.avgR)}`, c: 'var(--blue)', bars: wk.map(w => w.avgR || 0) })}
    ${kpi({ v: fR(s.maxDD), label: 'Max drawdown', sub: `longest losing run ${s.lossStreak}`, badge: `${s.winStreak} best run`, c: 'var(--red)', bars: wk.map(w => w.maxDD || 0) })}
  </div>
  <div class="card" style="margin-top:12px"><div class="card-h"><div><h3><span class="dotc" style="--c:var(--cyan)"></span>Equity curve</h3><p>Cumulative R per trade · red band is drawdown · hover to inspect</p></div></div><div id="curve"></div></div>
  <div class="grid g4" style="margin-top:12px">
    ${mini('Expectancy per trade', f$(s.avgUsd), tone(s.avgUsd))}${mini('Best trade', fR(s.best), 'up')}${mini('Worst trade', fR(s.worst), 'dn')}
    ${mini('Avg planned R:R', rrs.length ? '1:' + fN(rrs.reduce((a, b) => a + b, 0) / rrs.length, 1) : '—', '', 'Average target ÷ stop on trades with a target')}
    ${mini('Avg hold time', holds.length ? Math.round(holds.reduce((a, b) => a + b, 0) / holds.length) + ' min' : '—', '', 'Needs entry and exit time')}
    ${mini('Trades per day', days ? fN(closed.length / days, 1) : '—', '', `${days} trading days`)}
    ${mini('Rules followed', pct(s.rules), s.rules != null && s.rules < 0.9 ? 'dn' : '')}
    ${mini(`Over ${cfg.maxRiskPct || 2}% risk`, cfg.account ? over : '—', over ? 'dn' : '', cfg.account ? 'Trades risking more than your max' : 'Set account size in your profile')}
  </div>
  <div class="grid g2" style="margin-top:12px">
    ${card('R distribution', 'How often each result happens', 'var(--cyan)', `<div class="histo">${bins.map((b, i) => { const c = b.from + 0.25, edge = i === 0 ? '≤' : i === bins.length - 1 ? '≥' : '';
          return `<div data-tip="${b.n} trade${b.n === 1 ? '' : 's'} at ${edge}${fN(c, 1)}R"><i class="${c < 0 ? 'neg' : c === 0 ? 'be' : ''}" style="height:${(b.n / bmax) * 100}%"></i><small>${edge}${fN(c, 1)}</small></div>`; }).join('')}</div>`)}
    ${card('Discipline', 'What breaking your rules costs', 'var(--violet)', `
      <div class="row2"><div class="card mini" style="border-color:rgba(47,230,160,.25)"><div class="v ${tone(s.rKept)}">${fR(s.rKept)}</div><div class="l">Avg R · rules followed</div></div>
      <div class="card mini" style="border-color:rgba(255,84,104,.25)"><div class="v ${tone(s.rBroke)}">${fR(s.rBroke)}</div><div class="l">Avg R · rules broken (${s.nBroke})</div></div></div>
      <p class="empty" style="margin-top:12px">${s.nBroke ? `Broken-rule trades cost you <b class="dn mono">${fR(s.sumBroke)}</b> in total.` : 'No broken-rule trades in this range. Keep it that way.'}
      ${confl && confl.closed ? `<br>Trades with at least ${Math.ceil(cfg.model.length / 2)} of your model’s confluences: <b class="mono ${tone(confl.avgR)}">${fR(confl.avgR)}</b> avg over ${confl.closed}.` : ''}</p>`)}
  </div>
  <div class="grid g3" style="margin-top:12px">
    ${card('By setup', 'Total R · win % · count', 'var(--green)', hbars(rowsOf(group(closed, 'setup').sort((a, b) => b.totR - a.totR), k => 'trades?setup=' + encodeURIComponent(k)), { c: 'var(--green)' }))}
    ${card('By session', 'ICT windows, New York time', 'var(--blue)', hbars(rowsOf(bySes, k => 'trades?session=' + encodeURIComponent(k)), { c: 'var(--blue)' }))}
    ${card('By weekday', '', 'var(--violet)', hbars(rowsOf(byWd), { c: 'var(--violet)' }))}
    ${card('By entry hour', 'Your local time', 'var(--amber)', hbars(rowsOf(byHour), { c: 'var(--amber)', empty: 'Add entry times to see this.' }))}
    ${card('By grade', 'Is your A+ really A+?', 'var(--pink)', hbars(rowsOf(byGrade), { c: 'var(--pink)', empty: 'Grade your trades to see this.' }))}
    ${card('Long vs short', '', 'var(--cyan)', hbars(rowsOf(byDir), { c: 'var(--cyan)' }))}
  </div>
  <div class="grid g3" style="margin-top:12px">
    ${card('Model confluences', 'Avg R when present vs absent', 'var(--green)', model.length ? hbars(model.map(x => ({ k: x.k, val: x.a.avgR || 0,
      right: `<span class="${tone(x.a.avgR)}">${fR(x.a.avgR)}</span> <span class="t3">vs ${fR(x.b.avgR)}</span> · ${x.n}`, tip: `${pct(x.a.win)} win with, ${pct(x.b.win)} without` })), { c: 'var(--green)' }) : '<p class="empty">Tick your model’s confluences on trades to see which ones matter.</p>')}
    ${card('Mistakes', 'Total R on trades with each tag', 'var(--red)', hbars(mis.map(x => ({ k: x.k, val: Math.min(0, x.totR) || -0.001, right: `<span class="${tone(x.totR)}">${fR(x.totR, 1)}</span> · ${x.n}×`, go: 'trades?mistake=' + encodeURIComponent(x.k) })), { c: 'var(--red)', empty: 'No mistakes tagged. Honest tagging makes this the most useful card.' }))}
    ${card('Emotions', 'Avg R by how you felt', 'var(--amber)', hbars(emo.map(x => ({ k: x.k, val: x.avgR || 0, right: `<span class="${tone(x.avgR)}">${fR(x.avgR)}</span> · ${x.n}` })), { c: 'var(--amber)', empty: 'Tag emotions on trades to see this.' }))}
  </div>
  ${card('Mood before the session', 'Average R on days you started in each mood', 'var(--violet)', `<div class="heat" style="margin-top:4px">${moodR.map(x => {
    const a = x.avgR, col = a == null ? 'transparent' : a > 0 ? `rgba(47,230,160,${Math.min(0.35, 0.08 + a * 0.12)})` : `rgba(255,84,104,${Math.min(0.35, 0.08 - a * 0.12)})`;
    return `<div style="background:${col}" data-tip="${x.closed} trades"><small>${MOODS[x.m - 1]}</small><span class="${tone(a)}">${fR(a, 1)}</span></div>`; }).join('')}</div>`).replace('class="card"', 'class="card" style="margin-top:12px"')}`;
}

export default {
  render(root) {
    const insts = [...new Set(S.trades.map(t => t.instrument).filter(Boolean))];
    root.innerHTML = `<div class="pg">
      <header class="ph"><div><h1>Stats</h1><p>Everything is in R first, dollars second</p></div><button class="av" data-act="profile" aria-label="Profile">${esc(initials(cfg.name))}</button></header>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">
        <div style="width:min(100%,360px)">${seg('range', [['all', 'All time'], ['90', '90D'], ['30', '30D'], ['7', '7D']], range)}</div>
        ${insts.length > 1 ? `<div style="width:min(100%,320px)">${seg('inst', [['', 'All'], ...insts.map(i => [i, esc(i)])], inst)}</div>` : ''}
      </div>
      <div id="sb"></div></div>`;
    const draw = () => {
      $('#sb', root).innerHTML = body();
      const eq = equity(scope());
      mountCurve($('#curve', root), eq.map(p => ({ cum: p.cum, dd: p.dd, label: `${dateLabel(p.t.date, { day: 'numeric', month: 'short' })} · ${p.t.setup || ''} ${fR(p.r)}` })));
    };
    draw();
    root.oninput = e => { if (e.target.closest('[data-seg]')) { range = segVal(root, 'range') || 'all'; inst = segVal(root, 'inst'); draw(); } };
    this._draw = draw;
  },
  refresh() { this._draw?.(); },
};
