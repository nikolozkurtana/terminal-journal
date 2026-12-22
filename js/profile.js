// Profile (replaces settings): rank, account & risk, instruments, your lists, data, install.
import { habitXp } from './habitlog.js';
import { S, cfg, saveCfg, saveTrades, exportJSON, exportCSV, importJSON, storageInfo, fillRisk } from './db.js';
import { progress, RANKS } from './core.js';
import { applyLooks } from './looks.js';
import { $, $$, esc, icon, sheet, toast, num, initials, plural, f$, fN, dateLabel } from './ui.js';

let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
addEventListener('appinstalled', () => { installEvt = null; });
const chip = (x, i) => `<span class="chip on">${esc(x)}<button type="button" class="chip-x" data-lrm="${i}" aria-label="Remove ${esc(x)}">×</button></span>`;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const ago = ms => { const d = Math.floor((Date.now() - ms) / 864e5); return d < 1 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'; };

export async function backup() {
  try { await exportJSON(); cfg.lastBackup = Date.now(); saveCfg(); toast('Backup downloaded. Keep it somewhere safe.'); }
  catch (e) { toast('Backup failed: ' + e.message, { err: true }); }
}

const NUMS = [
  ['account', 'Account size $', '5000'], ['riskPct', 'Risk per trade %', '1'], ['maxRiskPct', 'Max risk % · warns above', '2'],
  ['riskUsd', 'Default risk $ · CFD / no contracts', '50'], ['dailyLossR', 'Daily loss limit R', '2'], ['maxTrades', 'Max trades per day', '3'],
];
const LISTS = [
  ['setups', 'Setups', 'var(--green)', 'Offered when you log a trade.'],
  ['model', 'My Model checklist', 'var(--green)', 'Ticked on every trade. Stats show what each confluence is worth.'],
  ['mistakes', 'Mistakes', 'var(--red)', 'Tagging one marks the trade as a broken rule.'],
  ['emotions', 'Feelings that help', 'var(--green)', 'Offered on every trade under “Felt good”.'],
  ['hurt', 'Feelings that hurt', 'var(--amber)', 'Under “Felt off”. Analytics shows what each one costs you.'],
  ['routine', 'Pre-session routine', 'var(--blue)', 'The checklist in Start session and on every journal day.'],
  ['intents', 'Intentions', 'var(--blue)', 'Quick picks for the day’s intention in Start session.'],
  ['categories', 'Note folders', 'var(--violet)', 'Each folder is a cluster on your notes map. Manage them in the Study room too.'],
];

// What the risk settings mean in contracts: the widest stop that still fits the budget at 1 contract.
function riskHint() {
  const budget = cfg.account ? (cfg.account * (cfg.riskPct || 1)) / 100 : cfg.riskUsd;
  if (!budget) return 'Set your account size to see your risk per trade in dollars and contracts.';
  const per = Object.entries(cfg.pv).filter(([, v]) => v > 0).map(([k, v]) => `${esc(k)} ${fN(budget / v, 1)} pts`).join(' · ');
  return `You risk <b>${f$(budget, false)}</b> per trade${cfg.account ? ` (${fN(cfg.riskPct || 1)}% of ${f$(cfg.account, false)})` : ''}. Widest stop for 1 contract: ${per || '—'}.`;
}

export function openProfile() {
  const { L, body } = sheet('');
  let timer;
  const draw = () => {
    const live = S.trades.filter(t => t.test !== 'back'), first = live.at(-1)?.date, p = progress({ trades: S.trades, days: S.days, notes: S.notes, study: cfg.study.min, hab: habitXp() });
    body.innerHTML = `<div class="sheet-h"><button class="btn sm" data-close>${icon('left', 14)} Done</button><b>Profile</b><span class="saved" id="psv">Changes save automatically</span></div>
    <div class="sheet-b">
      <div class="pf-top"><span class="av lg" id="pav">${esc(initials(cfg.name))}</span><div style="flex:1;min-width:0">
        <input class="inp pf-name" id="pn" value="${esc(cfg.name)}" placeholder="Your name" maxlength="60" aria-label="Your name" autocomplete="given-name">
        <small class="t3">${plural(live.length, 'trade')} · ${plural(Object.keys(S.days).length, 'journal day')} · ${plural(S.notes.length, 'note')}${first ? ' · since ' + dateLabel(first, { day: 'numeric', month: 'short', year: 'numeric' }) : ''}</small></div></div>
      <div class="pf-jump">${[['acc', 'Account & risk'], ['inst', 'Instruments'], [LISTS[0][0], 'Your lists'], ['data', 'Your data'], ['app', 'App']].map(([k, l]) => `<button class="btn sm" data-jump="${k}">${esc(l)}</button>`).join('')}</div>

      <div class="f-sec"><div class="rank"><span class="rank-ic">${icon('trophy', 24)}</span><div style="flex:1;min-width:0">
          <div class="lbl">Rank ${p.ri + 1} of ${RANKS.length}</div><b style="display:block;font-size:21px;letter-spacing:-.02em;margin-top:2px">${p.rank}</b>
          <div style="height:6px;border-radius:4px;background:var(--b1);overflow:hidden;margin:9px 0 5px"><i style="display:block;height:100%;width:${Math.round(p.pct * 100)}%;background:var(--ac);box-shadow:0 0 12px var(--ac)"></i></div>
          <small class="t3">${p.xp.toLocaleString('en-US')} XP${p.next ? ` · ${p.toNext.toLocaleString('en-US')} to ${p.next}` : ' · the top rank'}</small></div></div>
        <details class="ach-d"><summary><span class="lbl">Achievements · ${p.ach.filter(a => a.on).length}/${p.ach.length}</span>${p.ach.some(a => !a.on) ? `<small>Next: ${esc(p.ach.find(a => !a.on).name)}</small>` : ''}${icon('down', 14)}</summary>
        <div class="ach">${p.ach.map(a => `<div class="${a.on ? 'on' : ''}">${icon(a.on ? 'trophy' : 'star', 16)}<b>${esc(a.name)}</b><small>${esc(a.desc)}</small></div>`).join('')}</div>
        <p class="hint">You earn XP by logging trades, planning and reviewing your days, writing notes and studying.</p></details></div>

      <div class="f-sec" data-sec="acc"><div class="lbl"><span class="dotc" style="--c:var(--orange)"></span>Account &amp; risk</div>
        <div class="row2">${NUMS.map(([k, l, ph]) => `<label class="fld"><span>${l}</span><input class="inp num" data-n="${k}" inputmode="decimal" value="${cfg[k] ?? ''}" placeholder="${ph}"></label>`).join('')}</div>
        <p class="hint" id="rh">${riskHint()}</p></div>

      <div class="f-sec" data-sec="inst"><div class="lbl"><span class="dotc" style="--c:var(--cyan)"></span>Instruments · $ per point per contract</div>
        <div id="pi">${Object.entries(cfg.pv).map(([k, v]) => instRow(k, v)).join('')}</div>
        <button class="btn sm" id="pia" style="margin-top:4px">${icon('plus', 14)} Add instrument</button>
        <p class="hint">NQ $20 · MNQ $2 · ES $50 · MES $5. For a CFD like USTEC use your broker’s $ per point at 1 lot.</p></div>

      ${LISTS.map(([k, l, c, h]) => `<div class="f-sec" data-sec="${k}"><div class="lbl"><span class="dotc" style="--c:${c}"></span>${l}</div>
        <div class="chips" data-list="${k}" style="--c:${c}">${cfg[k].map(chip).join('')}
          <input class="inp chip-in" data-ladd="${k}" placeholder="+ Add" maxlength="60" enterkeyhint="done" aria-label="Add to ${l}"></div>
        <p class="hint">${h}</p></div>`).join('')}

      <div class="f-sec" data-sec="data"><div class="lbl"><span class="dotc" style="--c:var(--green)"></span>Your data</div>
        <p class="hint" style="margin:-4px 0 12px">Everything stays on this device. Nothing is uploaded. To move to a new phone: back up here, restore there.</p>
        <div class="pf-data">
          <button class="tcell" id="pb"><span class="li-ic">${icon('download', 16)}</span><div><b>Back up</b><small>${cfg.lastBackup ? 'Last ' + ago(cfg.lastBackup) : '<span style="color:var(--amber)">Never backed up</span>'}</small></div></button>
          <label class="tcell" style="cursor:pointer"><span class="li-ic">${icon('upload', 16)}</span><div><b>Restore</b><small>From a .json backup</small></div><input type="file" accept=".json,application/json" hidden id="pr"></label>
          <button class="tcell" id="pc"><span class="li-ic">${icon('trades', 16)}</span><div><b>Export CSV</b><small>For Excel or Sheets</small></div></button>
          <button class="tcell" id="pst"><span class="li-ic">${icon('shield', 16)}</span><div><b>Storage</b><small id="pss">Checking…</small></div></button></div></div>

      <div class="f-sec" data-sec="app"><div class="lbl"><span class="dotc" style="--c:var(--blue)"></span>App</div>
        <div class="pf-data">
          <button class="tcell" id="pin" ${standalone() ? 'disabled' : ''}><span class="li-ic">${icon(standalone() ? 'check' : 'download', 16)}</span><div><b>${standalone() ? 'Installed' : 'Install app'}</b>
            <small>${standalone() ? 'Running as an app' : installEvt ? 'Adds it to your home screen' : 'Browser menu → Install app'}</small></div></button>
          <button class="tcell" id="psh"><span class="li-ic">${icon('link', 16)}</span><div><b>Share the app</b><small>Your friend gets their own empty journal</small></div></button></div>
        <div class="kbds"><span><kbd>Ctrl K</kbd> Search</span><span><kbd>N</kbd> Log trade</span><span><kbd>U</kbd> Switch R / $ / %</span><span><kbd>P</kbd> Privacy</span><span><kbd>1</kbd>–<kbd>9</kbd> Pages</span><span><kbd>Esc</kbd> Close</span><span><kbd>H</kbd> Map home</span></div></div>
      <p class="hint" style="text-align:center;margin-top:30px">Terminal journal · v3 · works offline</p>
    </div>`;
    storageInfo().then(s => { const el = $('#pss', body); if (el) el.textContent = `${s.used != null ? (s.used / 1e6).toFixed(1) + ' MB used' : 'On this device'}${s.persisted ? ' · protected' : ' · tap to protect'}`; });
  };
  const instRow = (k = '', v = '') => `<div class="pi-r"><input class="inp" data-pk value="${esc(k)}" placeholder="MNQ" maxlength="20" aria-label="Instrument">
    <input class="inp num" data-pv value="${v ?? ''}" inputmode="decimal" placeholder="$ / pt" aria-label="Dollars per point">
    <button type="button" class="btn icon sm ghost" data-pirm aria-label="Remove instrument">${icon('trash', 15)}</button></div>`;

  const redraw = () => { if (timer) save(); draw(); }; // drawing over a field whose autosave is still waiting would lose it
  const save = () => {
    clearTimeout(timer); timer = null;
    cfg.name = $('#pn', body).value.trim().slice(0, 60);
    for (const el of $$('[data-n]', body)) { const v = num(el.value); cfg[el.dataset.n] = v != null && v > 0 ? v : null; }
    const pv = {};
    for (const r of $$('.pi-r', body)) { const k = $('[data-pk]', r).value.trim(), v = num($('[data-pv]', r).value); if (k && v > 0) pv[k] = v; }
    cfg.pv = pv;
    saveCfg();
    $('#pav', body).textContent = initials(cfg.name); $('#rh', body).innerHTML = riskHint();
    const sv = $('#psv', body); sv.textContent = 'Saved'; sv.classList.add('on'); setTimeout(() => sv.classList.remove('on'), 900);
  };
  const addItem = inp => {
    const k = inp.dataset.ladd, v = inp.value.trim().slice(0, 60);
    if (!v) return;
    if (cfg[k].some(x => x.toLowerCase() === v.toLowerCase())) return toast(`“${v}” is already there`);
    cfg[k].push(v); saveCfg();
    inp.insertAdjacentHTML('beforebegin', chip(v, cfg[k].length - 1)); inp.value = ''; // in place, so a click that caused this blur still lands
  };

  body.addEventListener('input', e => {
    if (e.target.dataset.ladd) return;
    $('#psv', body).textContent = 'Saving…'; clearTimeout(timer); timer = setTimeout(save, 350);
  });
  body.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.ladd) { e.preventDefault(); addItem(e.target); } });
  body.addEventListener('focusout', e => { if (e.target.dataset?.ladd && e.target.value.trim()) addItem(e.target); });
  // A corrected $ per point: trades keep the value they were saved with, so offer to fix them all in one go.
  body.addEventListener('change', e => {
    const r = e.target.closest('.pi-r'); if (!r) return;
    const k = $('[data-pk]', r).value.trim(), v = num($('[data-pv]', r).value), old = v > 0 ? S.trades.filter(t => t.instrument === k && t.pv !== v) : [];
    if (old.length) toast(`${plural(old.length, k + ' trade')} saved with another $ per point`, { action: 'Update to $' + fN(v), onAction: async () => { await saveTrades(old.map(t => ({ ...t, pv: v }))); toast(`${plural(old.length, 'trade')} updated`, { action: 'Undo', onAction: () => saveTrades(old) }); } });
  });
  body.addEventListener('change', async e => {
    if (e.target.id !== 'pr' || !e.target.files[0]) return;
    const file = e.target.files[0]; e.target.value = '';
    if (!confirm(`Restore “${file.name}”?\n\nIts trades, days, notes and habits are added to this journal. Items that already exist here are replaced by the backup’s version.`)) return;
    try { const n = await importJSON(await file.text()); clearTimeout(timer); timer = null; draw(); applyLooks(); toast(`Restored ${plural(n.trades, 'trade')}, ${plural(n.days, 'day')}, ${plural(n.notes, 'note')}${n.habits ? `, ${plural(n.habits, 'habit')}` : ''}`); }
    catch (err) { toast(err.message, { err: true }); }
  });
  body.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.jump) return $(`[data-sec="${b.dataset.jump}"]`, body).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    if (b.dataset.lrm !== undefined) {
      const k = b.closest('[data-list]').dataset.list, i = +b.dataset.lrm;
      if (k === 'categories' && cfg.categories.length < 2) return toast('Keep at least one note group');
      cfg[k].splice(i, 1); saveCfg(); redraw();
    }
    if (b.dataset.pirm !== undefined) { b.closest('.pi-r').remove(); save(); }
    if (b.id === 'pia') { $('#pi', body).insertAdjacentHTML('beforeend', instRow()); $('#pi .pi-r:last-child [data-pk]', body).focus(); }
    if (b.id === 'pb') { if (timer) save(); await backup(); redraw(); }
    if (b.id === 'pc') exportCSV();
    if (b.id === 'pst') { const ok = await navigator.storage?.persist?.(); toast(ok ? 'Storage protected: the browser won’t clear your journal to free space' : 'The browser decides this itself. Installing the app usually protects it.'); draw(); }
    if (b.id === 'pin' && installEvt) { installEvt.prompt(); const r = await installEvt.userChoice; installEvt = null; if (r.outcome === 'accepted') toast('Installed'); redraw(); }
    else if (b.id === 'pin') toast('Open your browser menu and tap “Install app” or “Add to Home screen”', { ms: 5000 });
    if (b.id === 'psh') {
      const url = location.origin + location.pathname;
      try { if (navigator.share) await navigator.share({ title: 'Trading journal', text: 'A private trading journal that runs on your phone', url }); else { await navigator.clipboard.writeText(url); toast('Link copied'); } }
      catch { /* share sheet dismissed */ }
    }
  });
  L.onClose = () => { if (timer) save(); fillRisk(); dispatchEvent(new Event('cfg')); };
  draw();
}
