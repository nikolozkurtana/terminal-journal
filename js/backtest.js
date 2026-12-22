// Backtest: practice accounts with their own trades, balance and stats. Nothing here counts on the live pages.
import { stats, usdOf, money } from './core.js';
import { cfg, saveCfg, demoTrades, deleteTrades } from './db.js';
import { $, esc, icon, sheet, closeLayer, toast, f$, fP, pct, tone, uid } from './ui.js';
import { statsPage } from './stats.js';

let on = localStorage.getItem('demo') || '';
export const current = () => cfg.demos.find(d => d.id === on) || cfg.demos[0];
const pick = id => { on = id; localStorage.setItem('demo', id); dispatchEvent(new Event('cfg')); }; // main.js re-renders the page

function tile(d) {
  const ts = demoTrades(d), p = ts.reduce((a, t) => a + (usdOf(t) || 0), 0), is = d === current();
  return `<button class="card ${is ? 'on' : ''}" data-demo="${esc(d.id)}" aria-pressed="${is}"><b>${esc(d.name)}</b><span class="bal">${f$(d.size + p, false)}</span>
    <small>${ts.length ? `<span class="mono ${tone(p)}">${f$(p)} · ${fP((p / d.size) * 100, 1)}</span> · ${ts.length} trade${ts.length === 1 ? '' : 's'} · ${pct(stats(ts).win)} win` : 'No trades yet'}</small></button>`;
}

function edit(d) {
  const { body } = sheet(`<div class="sheet-h"><button class="btn sm" data-close>Cancel</button><b>${d ? 'Edit account' : 'New backtesting account'}</b><button class="btn ac sm" id="ds">Save</button></div>
    <div class="sheet-b"><div class="row2"><label class="fld"><span>Name</span><input class="inp" id="dn" maxlength="60" placeholder="Silver Bullet 2025" value="${esc(d?.name ?? '')}"></label>
        <label class="fld"><span>Starting balance $</span><input class="inp num" id="dz" inputmode="decimal" placeholder="10000" value="${d?.size ?? 10000}"></label></div>
      <p class="hint">One account per idea works well: a setup, a session or a year of data.</p><div id="de"></div>
      ${d && cfg.demos.length > 1 ? `<div class="f-sec"><button class="btn danger" id="dd">${icon('trash', 15)} Delete account</button></div>` : ''}</div>`, { cls: 'narrow' });
  $('#ds', body).onclick = () => {
    const size = money($('#dz', body).value), name = $('#dn', body).value.trim() || 'Backtesting';
    if (!(size > 0)) return ($('#de', body).innerHTML = `<div class="warn">${icon('alert', 16)}<span>The starting balance must be above 0.</span></div>`);
    const x = d || { id: uid() };
    Object.assign(x, { name, size });
    if (!d) cfg.demos.push(x);
    saveCfg(); closeLayer(); pick(x.id);
  };
  let armed = 0;
  const del = $('#dd', body);
  if (del) del.onclick = async () => {
    const ts = demoTrades(d);
    if (Date.now() - armed > 4000) { armed = Date.now(); del.textContent = `Tap again to delete it${ts.length ? ` and its ${ts.length} trade${ts.length === 1 ? '' : 's'}` : ''}`; return; }
    del.disabled = true;
    let undo;
    try { undo = await deleteTrades(ts.map(t => t.id)); } catch (e) { del.disabled = false; return toast('Delete failed: ' + e.message, { err: true }); }
    const i = cfg.demos.indexOf(d);
    cfg.demos.splice(i, 1); saveCfg(); closeLayer(); pick(cfg.demos[0].id);
    toast(`${d.name} deleted`, { action: 'Undo', ms: 8000, onAction: async () => { cfg.demos.splice(i, 0, d); saveCfg(); await undo?.(); pick(d.id); } });
  };
}

export default statsPage({
  path: 'backtest',
  demo: current,
  head: () => `<header class="ph"><div><h1>Backtest</h1><p>Practice accounts with their own trades and stats. Nothing here counts in your live results.</p></div>
      <div class="ph-r"><button class="btn" data-demo-edit>${icon('edit', 15)} Edit account</button><button class="btn only-d" data-act="import" data-tip="A CSV, or the report MT4 / MT5 saves">${icon('upload', 15)} Import</button>
        <button class="btn ac" data-act="new-trade">${icon('plus', 15)} Log backtest</button></div></header>
    <div class="demos">${cfg.demos.map(tile).join('')}<button class="card new" data-demo-new>${icon('plus', 18)}New account</button></div>`,
  onClick(e) {
    const b = e.target.closest('[data-demo],[data-demo-edit],[data-demo-new]');
    if (!b) return;
    if (b.dataset.demo) pick(b.dataset.demo); else edit(b.dataset.demoEdit !== undefined ? current() : null);
  },
});
