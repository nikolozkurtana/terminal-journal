// Home: greeting, search, today strip, KPI cards, charts, recent activity.
import { stats, group, rOf, usdOf, addDays, mondayOf } from './core.js';
import { S, cfg } from './db.js';
import { esc, fR, f$, pct, tone, icon, kpi, barChart, hbars, today, dateLabel, initials } from './ui.js';
import { tradeItem, journalFeed, feedItem, hasPlan, weekly, greet } from './parts.js';

function todayStrip() {
  const td = today(), d = S.days[td], ts = S.trades.filter(t => t.date === td), s = stats(ts);
  const lim = cfg.dailyLossR || 0, used = Math.min(0, s.totR), hit = lim && used <= -lim;
  const maxT = cfg.maxTrades || 0, tHit = maxT && ts.length >= maxT;
  return `<div class="today">
    <button class="tcell" data-act="day" data-date="${td}"><span class="li-ic">${icon('sun', 16)}</span><div>
      <b>${hasPlan(d) ? 'Plan written' : 'Write today’s plan'}</b><small>${hasPlan(d) ? `Bias ${esc(d.bias || '—')}${d.dol ? ' · ' + esc(d.dol) : ''}` : 'Bias, levels, news'}</small></div></button>
    <button class="tcell" data-act="new-trade"><span class="li-ic">${icon('trades', 16)}</span><div>
      <b>${ts.length}${maxT ? ' / ' + maxT : ''} trades today</b><small>${tHit ? '<span style="color:var(--amber)">Max reached, done for today</span>' : maxT ? `${maxT - ts.length} left` : 'Tap to log one'}</small>
      ${maxT ? `<div class="meter" style="--c:${tHit ? 'var(--amber)' : 'var(--blue)'}"><i style="width:${Math.min(100, (ts.length / maxT) * 100)}%"></i></div>` : ''}</div></button>
    <a class="tcell" href="#/journal/${td}"><span class="li-ic ${s.totR > 0 ? 'win' : s.totR < 0 ? 'loss' : ''}">${icon('target', 16)}</span><div>
      <b class="mono ${tone(s.totR)}">${ts.length ? fR(s.totR) : '0.00R'}</b><small>${ts.length ? f$(s.usd) + ' today' : 'Nothing closed today'}</small></div></a>
    <button class="tcell" data-act="profile"><span class="li-ic ${hit ? 'loss' : ''}">${icon('shield', 16)}</span><div>
      <b>${hit ? '<span class="dn">Loss limit hit</span>' : 'Daily loss limit'}</b><small class="mono">${lim ? `${fR(used)} of −${lim}R` : 'Not set'}</small>
      ${lim ? `<div class="meter" style="--c:var(--red)"><i style="width:${Math.min(100, (-used / lim) * 100)}%"></i></div>` : ''}</div></button>
  </div>`;
}

function kpis(ts) {
  const s = stats(ts), wk = weekly(ts), thisWeek = wk.at(-1), wl = w => dateLabel(w.from, { day: 'numeric', month: 'short' });
  const noUsd = !ts.some(t => usdOf(t) != null);
  return `<div class="grid g4">
    ${kpi({ v: noUsd ? fR(s.totR) : f$(s.usd), label: 'Net P&L', sub: `${noUsd ? '' : fR(s.totR) + ' · '}${s.n} trades`, badge: `+${thisWeek.n} this wk`, c: 'var(--orange)',
      bars: wk.map(w => w.totR), tips: wk.map(w => `Week of ${wl(w)}\n${fR(w.totR)} · ${w.n} trades`) })}
    ${kpi({ v: pct(s.win), label: 'Win rate', sub: `${s.w}W · ${s.l}L · ${s.be}BE`, badge: 'PF ' + (s.pf == null ? '—' : s.pf === Infinity ? '∞' : s.pf.toFixed(2)), c: 'var(--green)',
      bars: wk.map(w => w.win || 0), tips: wk.map(w => `Week of ${wl(w)}\n${pct(w.win)} win · ${w.w}W ${w.l}L`) })}
    ${kpi({ v: fR(s.avgR), label: 'Expectancy', sub: 'Average R per trade', badge: `best ${fR(s.best, 1)}`, c: 'var(--blue)',
      bars: wk.map(w => w.avgR || 0), tips: wk.map(w => `Week of ${wl(w)}\navg ${fR(w.avgR)}`) })}
    ${kpi({ v: pct(s.rules), label: 'Rules followed', sub: s.nBroke ? `${s.nBroke} broken · cost ${fR(s.sumBroke)}` : 'No broken rules', badge: thisWeek.n ? `${pct(thisWeek.rules)} wk` : '—', c: 'var(--violet)',
      bars: wk.map(w => w.rules || 0), tips: wk.map(w => `Week of ${wl(w)}\n${pct(w.rules)} followed`) })}
  </div>`;
}

function perDay() {
  const td = today(), days = [...Array(30)].map((_, i) => addDays(td, i - 29));
  const items = days.map(d => { const ts = S.trades.filter(t => t.date === d), s = stats(ts);
    return { v: s.totR, tip: `${dateLabel(d)}\n${ts.length ? `${fR(s.totR)} · ${f$(s.usd)} · ${ts.length} trade${ts.length > 1 ? 's' : ''}` : 'No trades'}` }; });
  const short = d => dateLabel(d, { day: 'numeric', month: 'short' });
  return barChart(items, { c: 'var(--violet)', xl: [short(days[0]), short(days[15]), short(days[29])] });
}

export default {
  render(root) {
    const ts = S.trades, g = greet();
    const setups = group(ts, 'setup').filter(x => x.closed).sort((a, b) => b.totR - a.totR).slice(0, 6);
    const mistakes = group(ts.filter(t => t.mistakes?.length), t => t.mistakes).map(x => ({ ...x })).sort((a, b) => a.totR - b.totR).slice(0, 6);
    const feed = journalFeed().slice(0, 6);
    root.innerHTML = `<div class="pg">
      <header class="ph hello"><div><h1>${g.head}</h1><p>${g.sub}</p></div><button class="av" data-act="profile" aria-label="Profile">${esc(initials(cfg.name))}</button></header>
      <button class="hsearch" data-act="palette">${icon('search', 17)}<span>Search every trade, note and review…</span><kbd class="only-d">Ctrl K</kbd></button>
      ${todayStrip()}
      ${!ts.length ? `<div class="card" style="margin-bottom:12px"><div class="card-h"><div><h3><span class="dotc" style="--c:var(--cyan)"></span>Start here</h3><p>Three steps and the dashboard fills itself.</p></div></div>
        <div class="grid g3" style="gap:8px">
          <button class="tcell" data-act="profile"><span class="li-ic">1</span><div><b>Set account & risk</b><small>Size, risk %, daily limits</small></div></button>
          <button class="tcell" data-act="day" data-date="${today()}"><span class="li-ic">2</span><div><b>Write today’s plan</b><small>Bias, draw on liquidity, levels</small></div></button>
          <button class="tcell" data-act="new-trade"><span class="li-ic">3</span><div><b>Log a trade</b><small>Prices, model, charts</small></div></button>
        </div></div>` : ''}
      ${kpis(ts)}
      <div class="grid g3 sec" style="margin-top:12px">
        <div class="card"><div class="card-h"><div><h3><span class="dotc" style="--c:var(--violet)"></span>R per day</h3><p>Last 30 days</p></div><a class="btn ghost sm" href="#/stats">Stats ${icon('right', 14)}</a></div>${perDay()}</div>
        <div class="card"><div class="card-h"><div><h3><span class="dotc" style="--c:var(--green)"></span>By setup</h3><p>Total R · tap to filter</p></div></div>
          ${hbars(setups.map(x => ({ k: x.k, val: x.totR, right: `<span class="${tone(x.totR)}">${fR(x.totR, 1)}</span> · ${x.n}`, go: 'trades?setup=' + encodeURIComponent(x.k), tip: `${pct(x.win)} win · avg ${fR(x.avgR)}` })), { c: 'var(--green)', empty: 'Your setups rank here once trades are closed.' })}</div>
        <div class="card"><div class="card-h"><div><h3><span class="dotc" style="--c:var(--blue)"></span>Costly mistakes</h3><p>R lost when tagged</p></div></div>
          ${hbars(mistakes.map(x => ({ k: x.k, val: Math.min(0, x.totR) || -0.001, right: `<span class="${tone(x.totR)}">${fR(x.totR, 1)}</span> · ${x.n}×`, go: 'trades?mistake=' + encodeURIComponent(x.k) })), { c: 'var(--blue)', empty: 'Tag mistakes on trades to see what they cost you.' })}</div>
      </div>
      <div class="grid g2" style="margin-top:12px">
        <div class="card"><div class="card-h"><div><h3 class="lst-h" style="margin:0">Recent trades</h3></div><a class="btn ghost sm" href="#/trades">All ${icon('right', 14)}</a></div>
          ${ts.slice(0, 6).map(t => tradeItem(t)).join('') || '<p class="empty">No trades yet.</p>'}</div>
        <div class="card"><div class="card-h"><div><h3 class="lst-h" style="margin:0">Latest in your journal</h3></div><a class="btn ghost sm" href="#/journal">Journal ${icon('right', 14)}</a></div>
          ${feed.map(feedItem).join('') || '<p class="empty">Plans, reviews and notes you write show up here.</p>'}</div>
      </div>
    </div>`;
  },
};
