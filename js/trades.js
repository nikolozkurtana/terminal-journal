// Trades: searchable, filterable, sortable log. Table on desktop, list on phone.
import { stats, rOf, usdOf, dirOf, outcome, SESSIONS, minutesBetween } from './core.js';
import { S, cfg, exportCSV } from './db.js';
import { $, esc, fR, f$, fN, pct, tone, icon, dateLabel, chips } from './ui.js';
import { tradeItem } from './parts.js';

const F = { q: '', res: 'All', session: '', setup: '', mistake: '', broken: false, sort: 'date', dir: -1, limit: 100 };

function filtered() {
  const q = F.q.toLowerCase();
  let ts = S.trades.filter(t => {
    if (F.setup && t.setup !== F.setup) return false;
    if (F.session && t.session !== F.session) return false;
    if (F.mistake && !(t.mistakes || []).includes(F.mistake)) return false;
    if (F.broken && t.rules !== false) return false;
    if (F.res !== 'All') { const o = outcome(rOf(t)); if ({ Wins: 'win', Losses: 'loss', BE: 'be', Open: 'open' }[F.res] !== o) return false; }
    if (q && ![t.setup, t.instrument, t.session, t.notes, t.date, t.grade, ...(t.mistakes || []), ...(t.model || [])].join(' ').toLowerCase().includes(q)) return false;
    return true;
  });
  const key = { date: t => t.date + (t.time || ''), r: t => rOf(t) ?? -1e9, usd: t => usdOf(t) ?? -1e9, setup: t => (t.setup || '').toLowerCase() }[F.sort];
  return ts.sort((a, b) => { const x = key(a), y = key(b); return (x > y ? 1 : x < y ? -1 : 0) * F.dir; });
}

function list() {
  const ts = filtered(), s = stats(ts), shown = ts.slice(0, F.limit);
  $('#tsum').innerHTML = ts.length ? `<span>${ts.length} trades</span><span class="${tone(s.totR)}">${fR(s.totR)}</span><span class="${tone(s.usd)}">${f$(s.usd)}</span><span>${pct(s.win)} win</span><span>avg ${fR(s.avgR)}</span>` : '';
  const th = (k, l, cls = '') => `<th class="${cls}" data-sort="${k}">${l}${F.sort === k ? (F.dir > 0 ? ' ↑' : ' ↓') : ''}</th>`;
  $('#tl').innerHTML = !ts.length ? `<div class="card"><p class="empty">${S.trades.length ? 'No trades match these filters.' : 'No trades yet. Tap + to log your first one.'}</p></div>` : `
    <div class="card only-d" style="padding:6px 10px"><div class="tblw"><table class="tbl"><thead><tr>
      ${th('date', 'Date')}<th class="x">Time</th><th>Inst</th><th>Dir</th><th>Session</th>${th('setup', 'Setup')}<th class="x">Grade</th>
      <th class="r x">Entry</th><th class="r x">Exit</th><th class="r x">Size</th>${th('r', 'R', 'r')}${th('usd', 'P&L', 'r')}<th>Rules</th><th></th></tr></thead><tbody>
      ${shown.map(t => { const r = rOf(t), d = dirOf(t), min = minutesBetween(t.time, t.timeOut);
        return `<tr data-act="trade" data-id="${esc(t.id)}"><td class="m">${dateLabel(t.date, { day: '2-digit', month: 'short', year: '2-digit' })}</td>
        <td class="m t3 x" ${min != null ? `data-tip="Held ${min} min"` : ''}>${esc(t.time || '')}</td><td class="m">${esc(t.instrument || '')}</td>
        <td>${d ? `<span class="dirtag ${d > 0 ? 'l' : 's'}">${d > 0 ? 'LONG' : 'SHORT'}</span>` : ''}</td><td class="t2">${esc(t.session || '')}</td>
        <td class="setup">${esc(t.setup || '—')}</td><td class="m x">${esc(t.grade || '')}</td>
        <td class="m r t2 x">${fN(t.entry)}</td><td class="m r t2 x">${fN(t.exit)}</td><td class="m r t2 x">${t.contracts ?? ''}</td>
        <td class="m r ${tone(r)}">${r == null ? 'open' : fR(r)}</td><td class="m r ${tone(usdOf(t))}">${f$(usdOf(t))}</td>
        <td>${t.rules === false ? `<span class="dn" data-tip="${esc((t.mistakes || []).join(', ') || 'Rule broken')}">✕</span>` : '<span class="up">✓</span>'}</td>
        <td class="t3">${t.imgIds?.length ? icon('image', 14) : ''}</td></tr>`; }).join('')}
      </tbody></table></div></div>
    <div class="card only-m" style="padding:4px 16px">${shown.map(t => tradeItem(t)).join('')}</div>
    ${ts.length > F.limit ? `<button class="btn wide" style="margin-top:12px" data-more>Show ${Math.min(100, ts.length - F.limit)} more</button>` : ''}`;
}

export default {
  render(root, params) {
    if (params.setup !== undefined || params.mistake !== undefined || params.session !== undefined) {
      Object.assign(F, { setup: params.setup || '', mistake: params.mistake || '', session: params.session || '', res: 'All', broken: false, q: '' });
    }
    const setups = [...new Set(S.trades.map(t => t.setup).filter(Boolean))];
    root.innerHTML = `<div class="pg">
      <header class="ph"><div><h1>Trades</h1><p>${S.trades.length} logged${S.trades.length ? ' · since ' + dateLabel(S.trades.at(-1).date, { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</p></div>
        <div class="ph-r"><button class="btn only-d" data-csv>${icon('download', 15)} CSV</button><button class="btn pri" data-act="new-trade">${icon('plus', 15)} New trade</button></div></header>
      <div class="fbar">
        <div class="search">${icon('search', 16)}<input class="inp" id="tq" type="search" placeholder="Search setup, notes, mistakes, date…" value="${esc(F.q)}" aria-label="Search trades"></div>
        <div class="chips scroll" id="tf">
          ${['All', 'Wins', 'Losses', 'BE', 'Open'].map(x => `<button class="chip ${F.res === x ? 'on' : ''}" data-res="${x}">${x}</button>`).join('')}
          <span style="width:1px;background:var(--b2);margin:4px 4px;flex:none"></span>
          ${SESSIONS.map(x => `<button class="chip ${F.session === x ? 'on' : ''}" style="--c:var(--blue)" data-ses="${x}">${x}</button>`).join('')}
          <span style="width:1px;background:var(--b2);margin:4px 4px;flex:none"></span>
          <button class="chip ${F.broken ? 'on' : ''}" style="--c:var(--red)" data-broken>Rules broken</button>
          ${setups.map(x => `<button class="chip ${F.setup === x ? 'on' : ''}" style="--c:var(--green)" data-setup="${esc(x)}">${esc(x)}</button>`).join('')}
        </div>
        ${F.mistake ? `<div><button class="chip on" style="--c:var(--red)" data-mis>Mistake: ${esc(F.mistake)} <span class="chip-x">×</span></button></div>` : ''}
      </div>
      <div class="sumline" id="tsum"></div>
      <div id="tl"></div></div>`;
    list();
    $('#tq', root).oninput = e => { F.q = e.target.value.trim(); F.limit = 100; list(); };
    root.onclick = e => {
      const b = e.target.closest('[data-res],[data-ses],[data-broken],[data-setup],[data-mis],[data-sort],[data-more],[data-csv]');
      if (!b) return;
      if (b.dataset.csv !== undefined) return exportCSV();
      if (b.dataset.more !== undefined) { F.limit += 100; return list(); }
      if (b.dataset.sort) { F.dir = F.sort === b.dataset.sort ? -F.dir : -1; F.sort = b.dataset.sort; return list(); }
      if (b.dataset.res) F.res = b.dataset.res;
      if (b.dataset.ses) F.session = F.session === b.dataset.ses ? '' : b.dataset.ses;
      if (b.dataset.broken !== undefined) F.broken = !F.broken;
      if (b.dataset.setup !== undefined) F.setup = F.setup === b.dataset.setup ? '' : b.dataset.setup;
      if (b.dataset.mis !== undefined) { F.mistake = ''; b.parentElement.remove(); }
      root.querySelectorAll('#tf .chip').forEach(c => c.classList.toggle('on',
        c.dataset.res ? F.res === c.dataset.res : c.dataset.ses ? F.session === c.dataset.ses : c.dataset.broken !== undefined ? F.broken : F.setup === c.dataset.setup));
      F.limit = 100; list();
    };
  },
  refresh() { if ($('#tl')) list(); },
};
