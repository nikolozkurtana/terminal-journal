'use strict';
// ---------- helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sign = v => (v > 0 ? '+' : v < 0 ? '−' : '');
const fR = r => (r == null ? '—' : sign(r) + Math.abs(r).toFixed(2) + 'R');
const f$ = v => (v == null ? '—' : sign(v) + '$' + Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 0 }));
const pct = v => (v == null ? '—' : Math.round(v * 100) + '%');
const tone = v => (!v ? '' : v > 0 ? 'win' : 'loss');
const num = v => { v = String(v ?? '').trim().replace(',', '.'); return v === '' || isNaN(+v) ? null : +v; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const today = () => J.ymd(new Date());
const hm = d => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const dur = ms => { const m = Math.max(0, Math.round(ms / 6e4)); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : m + 'm'; };
const rng = s => { let h = 1779033703; for (const ch of s) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; };
function toast(m) { const e = $('#toast'); e.textContent = m; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (e.hidden = true), 2600); }

// ---------- storage (IndexedDB: survives offline, holds screenshots) ----------
const dbp = new Promise((res, rej) => {
  const r = indexedDB.open('terminal-journal', 1);
  r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('trades', { keyPath: 'id' }); d.createObjectStore('days', { keyPath: 'date' }); d.createObjectStore('imgs', { keyPath: 'id' }); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const tx = (store, mode, fn) => dbp.then(d => new Promise((res, rej) => {
  const t = d.transaction(store, mode), q = fn(t.objectStore(store));
  t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error);
}));
const dbAll = s => tx(s, 'readonly', o => o.getAll());
const dbGet = (s, k) => tx(s, 'readonly', o => o.get(k));
const dbPut = (s, v) => tx(s, 'readwrite', o => o.put(v));
const dbDel = (s, k) => tx(s, 'readwrite', o => o.delete(k));

const cfg = Object.assign({ name: '', account: null, risk: null }, JSON.parse(localStorage.getItem('cfg') || '{}'));
const saveCfg = () => localStorage.setItem('cfg', JSON.stringify(cfg));

let T = [], D = {};
const byTime = (a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || ''));
async function load() { T = (await dbAll('trades')).sort(byTime); D = Object.fromEntries((await dbAll('days')).map(d => [d.date, d])); }
async function saveDay(date, patch) { D[date] = { ...(D[date] || { date }), ...patch }; try { await dbPut('days', D[date]); } catch (e) { toast('Save failed: ' + e.message); } }
const overRisk = ts => (cfg.account ? ts.filter(t => t.risk && t.risk / cfg.account > 0.02).length : 0);

// ---------- shared pieces ----------
function weekly(ts) {
  const mon = addDays(new Date(), -((new Date().getDay() + 6) % 7));
  return [...Array(8)].map((_, i) => {
    const a = J.ymd(addDays(mon, -7 * (7 - i))), b = J.ymd(addDays(mon, -7 * (6 - i)));
    return J.stats(ts.filter(t => t.date >= a && t.date < b));
  });
}
function kpi(v, title, sub, badge, c, bars) {
  const m = Math.max(...bars.map(b => Math.abs(b || 0)), 1e-9);
  return `<div class="card kpi" style="--c:${c}"><span class="badge">${badge}</span><div class="v">${v}</div><div class="t">${title}</div><div class="mu sm">${sub}</div>
    <div class="bars" title="Last 8 weeks">${bars.map(b => `<i class="${b < 0 ? 'neg' : ''}" style="height:${Math.max(6, (Math.abs(b || 0) / m) * 100)}%"></i>`).join('')}</div></div>`;
}
function kpis(ts) {
  const s = J.stats(ts), wk = weekly(ts), over = overRisk(ts);
  return `<div class="kpis">
    ${kpi(f$(s.usd), 'Net P&L', `${s.n} trades`, fR(s.totR), s.totR < 0 ? 'var(--loss)' : 'var(--win)', wk.map(w => w.totR))}
    ${kpi(pct(s.win), 'Win rate', `${s.w}W · ${s.l}L · ${s.be}BE`, 'PF ' + (s.pf == null ? '—' : s.pf.toFixed(2)), 'var(--blue)', wk.map(w => w.win))}
    ${kpi(fR(s.avgR), 'Avg R', 'expectancy per trade', 'best ' + fR(s.best), 'var(--violet)', wk.map(w => w.avgR))}
    ${kpi(pct(s.rules), 'Rules followed', over ? `<span class="loss">${over} over 2% risk</span>` : 'risk within 2%', `${s.kept}/${s.n}`, 'var(--orange)', wk.map(w => w.rules))}
  </div>`;
}
const rows = ts => ts.map(t => {
  const r = J.rOf(t), u = J.usdOf(t);
  return `<button class="row" data-trade="${esc(t.id)}"><span><b>${esc(t.setup || 'No setup')}</b>
    <small class="mu">${esc(t.date.slice(5))} · ${esc(t.instrument)} · ${esc(t.session || '—')}${t.rules === false ? ' · <span class="loss">rules broken</span>' : ''}${t.imgIds?.length ? ' · ▣ ' + t.imgIds.length : ''}</small></span>
    <span class="r"><b class="mono ${tone(r)}">${r == null ? 'open' : fR(r)}</b><small class="mono mu">${f$(u)}</small></span></button>`;
}).join('');
const MOODS = ['😣', '😕', '😐', '🙂', '😎'];
const moodHTML = date => ['before', 'after'].map(k => `<div class="mood"><span class="mu sm">Mood ${k}</span>
  <div class="seg" data-mood="${k}" data-date="${date}">${MOODS.map((m, i) => `<button type="button" class="${D[date]?.[k] === i + 1 ? 'on' : ''}" data-val="${i + 1}" aria-label="Mood ${k} ${i + 1} of 5">${m}</button>`).join('')}</div></div>`).join('');
function hbars(gs, c) {
  const m = Math.max(...gs.map(g => Math.abs(g.totR)), 1e-9);
  return gs.map(g => `<div class="hb" style="--c:${c}"><div class="hbt"><span>${esc(g.k)}</span><span class="mono"><span class="${tone(g.totR)}">${fR(g.totR)}</span>
    <span class="mu">· ${pct(g.win)} · ${g.n}</span></span></div><div class="track"><i class="${g.totR < 0 ? 'neg' : ''}" style="width:${(Math.abs(g.totR) / m) * 100}%"></i></div></div>`).join('')
    || '<p class="mu">No data yet.</p>';
}

// ---------- killzones ----------
function kzHTML() {
  const now = new Date();
  return J.killzones(now).map(w => {
    const live = now >= w.start, day = J.ymd(w.start) === today() ? '' : w.start.toLocaleDateString('en', { weekday: 'short' }) + ' ';
    return `<div class="kz ${live ? 'live' : ''}"><span><b>${w.name}</b><small class="mono mu">${day}${hm(w.start)}–${hm(w.end)}</small></span>
      <span class="mono ${live ? 'win' : 'mu'}">${live ? '● LIVE · ' + dur(w.end - now) + ' left' : 'in ' + dur(w.start - now)}</span></div>`;
  }).join('') + `<p class="mono sm mu" style="margin:10px 0 0">Local ${hm(now)} · New York ${now.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit' })}</p>`;
}
function tick() {
  const now = new Date(), w = J.killzones(now)[0];
  $('#kz').textContent = !w ? '' : now >= w.start ? `● ${w.name} live · ${dur(w.end - now)} left` : `${w.name} in ${dur(w.start - now)}`;
  if ($('#kzc')) $('#kzc').innerHTML = kzHTML();
}
const guessSession = () => { const now = new Date(), w = J.killzones(now).find(w => now >= w.start); return w ? w.name : ''; };

// ---------- views ----------
let view = 'home', raf = 0, range = 'all', q = '';
const calM = new Date(); calM.setDate(1);

function homeV() {
  const h = new Date().getHours(), last = T[0];
  const greet = h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const days = last ? Math.round((new Date(today()) - new Date(last.date)) / 864e5) : 0;
  return `<h1>${greet}${cfg.name ? ', ' + esc(cfg.name) : ''}.</h1>
  <p class="mu" style="margin:0">${last ? 'Last trade ' + (days <= 0 ? 'today' : days === 1 ? 'yesterday' : days + ' days ago') : 'No trades yet. Tap + to log your first.'}</p>
  ${kpis(T)}
  <div class="grid2">
    <section>
      <div class="lbl" style="--c:var(--cyan)">Killzones · your time</div><div class="card" id="kzc">${kzHTML()}</div>
      <div class="lbl" style="--c:var(--violet)">Today</div><div class="card">${moodHTML(today())}<button class="pill wide" data-day="${today()}">Daily notes →</button></div>
    </section>
    <section><div class="lbl" style="--c:var(--orange)">Setup map</div><div class="card galaxy"><canvas id="gal" aria-label="Your setups as star clusters: green dots wins, red dots losses"></canvas></div></section>
  </div>
  <div class="lbl" style="--c:var(--win)">Recent trades</div><div class="card">${rows(T.slice(0, 6)) || '<p class="mu">Nothing here yet.</p>'}</div>`;
}

function calV() {
  const y = calM.getFullYear(), m = calM.getMonth(), key = `${y}-${String(m + 1).padStart(2, '0')}`;
  const mt = T.filter(t => t.date.startsWith(key)), s = J.stats(mt), byDay = {};
  mt.forEach(t => (byDay[t.date] ??= []).push(t));
  let cells = '<i></i>'.repeat((new Date(y, m, 1).getDay() + 6) % 7), g = 0, r = 0;
  for (let d = 1, n = new Date(y, m + 1, 0).getDate(); d <= n; d++) {
    const ds = `${key}-${String(d).padStart(2, '0')}`, ts = byDay[ds] || [], st = J.stats(ts), v = st.totR || st.usd;
    const cls = !ts.length ? '' : v > 0 ? 'g' : v < 0 ? 'r' : '';
    if (cls === 'g') g++; if (cls === 'r') r++;
    cells += `<button class="cd ${cls} ${ds === today() ? 'now' : ''}" data-day="${ds}" aria-label="${ds}${ts.length ? ', ' + ts.length + ' trades, ' + fR(st.totR) : ''}">
      <b>${d}</b>${ts.length ? `<span>${fR(st.totR)}</span><small>${ts.length}t</small>` : ''}${D[ds]?.note || D[ds]?.before ? '<em></em>' : ''}</button>`;
  }
  return `<div class="calh"><button class="pill" data-cal="-1" aria-label="Previous month">‹</button>
    <div><h1>${calM.toLocaleString('en', { month: 'long' })} <span class="mu">${y}</span></h1>
    <p class="mono sm"><span class="${tone(s.totR)}">${fR(s.totR)}</span> · <span class="${tone(s.usd)}">${f$(s.usd)}</span> · ${pct(s.win)} win · ${s.n} trades</p></div>
    <button class="pill" data-cal="1" aria-label="Next month">›</button></div>
  <div class="cal">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<i class="wd">${d}</i>`).join('')}${cells}</div>
  <p class="mono sm mu" style="text-align:center;margin-top:14px"><span class="win">● ${g} green</span> · <span class="loss">● ${r} red</span> · <span style="color:var(--cyan)">●</span> journal entry</p>`;
}

function statsV() {
  const from = range === 'all' ? '' : J.ymd(addDays(new Date(), 1 - +range)), ts = T.filter(t => t.date >= from), s = J.stats(ts);
  const mini = (t, v, c = '') => `<div class="card mini"><div class="v ${c}">${v}</div><div class="mu sm">${t}</div></div>`;
  return `<h1>Stats</h1>
  <div class="seg" style="max-width:340px;margin-top:10px">${[['all', 'All time'], ['30', '30 days'], ['7', '7 days']].map(([k, l]) => `<button class="${range === k ? 'on' : ''}" data-range="${k}">${l}</button>`).join('')}</div>
  ${kpis(ts)}
  <div class="lbl" style="--c:var(--cyan)">Equity curve · R</div><div class="card">${curve(ts)}</div>
  <div class="lbl" style="--c:var(--orange)">Discipline</div>
  <div class="kpis" style="margin-top:0">${mini('Avg R · rules followed', fR(s.rKept), tone(s.rKept))}${mini('Avg R · rules broken', fR(s.rBroke), tone(s.rBroke))}
    ${mini('R lost to broken rules', fR(s.sumBroke), tone(s.sumBroke))}${mini('Trades over 2% risk', overRisk(ts), overRisk(ts) ? 'loss' : '')}</div>
  <div class="grid2">
    <section><div class="lbl" style="--c:var(--win)">By setup</div><div class="card">${hbars(J.group(ts, 'setup'), 'var(--win)')}</div></section>
    <section><div class="lbl" style="--c:var(--blue)">By session</div><div class="card">${hbars(J.group(ts, 'session'), 'var(--blue)')}</div>
      <div class="lbl" style="--c:var(--violet)">By instrument</div><div class="card">${hbars(J.group(ts, 'instrument'), 'var(--violet)')}</div></section>
  </div>`;
}
function curve(ts) {
  const rs = ts.slice().reverse().map(J.rOf).filter(r => r != null);
  if (rs.length < 2) return '<p class="mu">Log 2+ closed trades to see the curve.</p>';
  let c = 0; const pts = [0, ...rs.map(r => (c += r))], lo = Math.min(...pts), hi = Math.max(...pts), sp = hi - lo || 1, W = 600, H = 170;
  const y = p => (H - 8 - ((p - lo) / sp) * (H - 16)).toFixed(1);
  const line = pts.map((p, i) => `${((i / (pts.length - 1)) * W).toFixed(1)},${y(p)}`).join(' ');
  return `<svg class="curve" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Cumulative ${fR(c)} over ${rs.length} trades">
    <defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22d3ee" stop-opacity=".35"/><stop offset="1" stop-color="#22d3ee" stop-opacity="0"/></linearGradient></defs>
    <line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" stroke="rgba(255,255,255,.18)" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>
    <polygon points="0,${H} ${line} ${W},${H}" fill="url(#cg)"/><polyline points="${line}" fill="none" stroke="#22d3ee" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>
    <div class="mono sm mu">${rs.length} closed trades · <span class="${tone(c)}">${fR(c)}</span> total</div>`;
}

const filtered = () => (q ? T.filter(t => [t.setup, t.instrument, t.session, t.notes, t.date].join(' ').toLowerCase().includes(q)) : T);
const listV = () => `<h1>Trades</h1><input id="q" type="search" placeholder="Search setup, notes, date…" value="${esc(q)}" aria-label="Search trades">
  <div class="card" id="lst" style="margin-top:10px">${rows(filtered()) || '<p class="mu">No trades.</p>'}</div>`;

const V = { home: homeV, cal: calV, stats: statsV, list: listV };
function render() {
  cancelAnimationFrame(raf);
  $('#view').innerHTML = `<div class="view">${V[view]()}</div>`;
  if (view === 'home') galaxy();
  if (view === 'list') $('#q').oninput = e => { q = e.target.value.trim().toLowerCase(); $('#lst').innerHTML = rows(filtered()) || '<p class="mu">No trades.</p>'; };
}
function go(v) { view = v; $$('.tabs [data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === v)); render(); scrollTo(0, 0); }

// ---------- visuals ----------
function stars() {
  const c = $('#stars'), x = c.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2), r = rng('stars');
  c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  const g = x.createRadialGradient(c.width * 0.85, 0, 0, c.width * 0.85, 0, c.width * 0.9);
  g.addColorStop(0, 'rgba(140,140,170,.08)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < (innerWidth * innerHeight) / 4500; i++) {
    x.fillStyle = `rgba(255,255,255,${0.08 + r() * 0.5})`; x.beginPath(); x.arc(r() * c.width, r() * c.height, (r() * 1.1 + 0.2) * dpr, 0, 6.283); x.fill();
  }
}
// Setups as star clusters orbiting a warm core. Each dot = one closed trade (green win / red loss), size = |R|.
function galaxy() {
  const cv = $('#gal'); if (!cv) return;
  const ctx = cv.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight;
  cv.width = W * dpr; cv.height = H * dpr; ctx.scale(dpr, dpr);
  const cx = W / 2, cy = H / 2, R = Math.min(W * 0.3, H * 0.62), lx = x => Math.min(W - 70, Math.max(70, x)); // keep labels on-canvas
  const gs = J.group(T.filter(t => J.rOf(t) != null), 'setup').sort((a, b) => b.n - a.n).slice(0, 7);
  const cl = gs.map((g, i) => { const rnd = rng(g.k), spread = 12 + Math.sqrt(g.n) * 6;
    return { g, a0: (i / gs.length) * 6.283 - 1.57, spread, dots: g.ts.map(t => { const r = J.rOf(t);
      return { a: rnd() * 6.283, d: Math.sqrt(rnd()) * spread, s: 1.2 + Math.min(3, Math.abs(r)) * 0.8, tw: rnd() * 6,
        c: r > 0.05 ? '34,227,154' : r < -0.05 ? '255,77,94' : '210,210,220' }; }) }; });
  const dr = rng('dust'), dust = [...Array(170)].map(() => ({ a: dr() * 6.283, d: (0.12 + dr() * 1.25) * R, s: dr() * 1.1 + 0.2, o: 0.1 + dr() * 0.45 }));
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, t0 = performance.now();
  const frame = now => {
    const t = (now - t0) / 1000, rot = still ? 0 : t * 0.025;
    ctx.clearRect(0, 0, W, H);
    const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.7);
    gr.addColorStop(0, 'rgba(255,205,150,.5)'); gr.addColorStop(0.15, 'rgba(255,150,80,.16)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    dust.forEach(p => { const a = p.a + (rot * R) / (p.d + 30); ctx.fillStyle = `rgba(255,240,225,${p.o})`;
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * p.d, cy + Math.sin(a) * p.d * 0.55, p.s, 0, 6.283); ctx.fill(); });
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, 0.24);
    ctx.beginPath(); ctx.arc(0, 0, R * 0.3, 0, 6.283); ctx.strokeStyle = 'rgba(255,190,120,.55)'; ctx.lineWidth = 5; ctx.stroke(); ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.09, 0, 6.283); ctx.fillStyle = '#000'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,180,.6)'; ctx.lineWidth = 1; ctx.stroke();
    if (!cl.length) { ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = '12px system-ui'; ctx.textAlign = 'center'; ctx.fillText('Your setups will orbit here', cx, cy + R * 0.5); }
    cl.forEach(c => {
      const a = c.a0 + rot, x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R * 0.55;
      ctx.strokeStyle = 'rgba(255,255,255,.09)'; ctx.lineWidth = 0.6; ctx.beginPath();
      c.dots.forEach((d, i) => { const px = x + Math.cos(d.a) * d.d, py = y + Math.sin(d.a) * d.d; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.stroke();
      c.dots.forEach(d => { ctx.fillStyle = `rgba(${d.c},${0.6 + 0.4 * Math.sin(t * 1.6 + d.tw)})`; ctx.shadowColor = `rgb(${d.c})`; ctx.shadowBlur = 6;
        ctx.beginPath(); ctx.arc(x + Math.cos(d.a) * d.d, y + Math.sin(d.a) * d.d, d.s, 0, 6.283); ctx.fill(); });
      ctx.shadowColor = '#000'; ctx.shadowBlur = 6; ctx.textAlign = 'center';
      ctx.fillStyle = '#fff'; ctx.font = '600 12px system-ui'; ctx.fillText(c.g.k.slice(0, 20), lx(x), y - c.spread - 8);
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.font = '10.5px ui-monospace,monospace'; ctx.fillText(`${c.g.n} trades · ${fR(c.g.totR)}`, lx(x), y + c.spread + 14);
      ctx.shadowBlur = 0;
    });
    if (!still) raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
}

// ---------- sheets (Android back button closes them) ----------
const S = $('#sheet');
let drawDone = null, drawResult = null;
function openSheet(html) { if (S.hidden) history.pushState({ s: 1 }, ''); S.innerHTML = `<div class="in">${html}</div>`; S.hidden = false; S.scrollTop = 0; document.body.classList.add('lock'); }
function closeSheet() { if (history.state?.s) history.back(); else hideSheet(); }
function hideSheet() { S.hidden = true; S.innerHTML = ''; document.body.classList.remove('lock'); render(); }
addEventListener('popstate', () => {
  if (!$('#draw').hidden) { $('#draw').hidden = true; drawDone?.(drawResult); drawDone = null; }
  else if (!S.hidden) hideSheet();
});

function daySheet(date) {
  const ts = T.filter(t => t.date === date), s = J.stats(ts);
  openSheet(`<div class="sh"><button class="pill" data-close>Close</button>
    <b>${new Date(date + 'T12:00').toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</b>
    <span class="mono ${tone(s.totR)}">${ts.length ? fR(s.totR) : ''}</span></div>
  ${moodHTML(date)}
  <div class="f"><label>Daily notes<textarea id="note" rows="7" placeholder="Bias, news, how I felt, what I learned…">${esc(D[date]?.note)}</textarea></label></div>
  <div class="lbl" style="--c:var(--win)">Trades · ${ts.length}${ts.length ? ' · ' + f$(s.usd) : ''}</div>
  <div class="card">${rows(ts) || '<p class="mu">No trades this day.</p>'}</div>
  <button class="pill wide" data-new="${date}">+ Trade on this day</button>`);
  $('#note').oninput = e => saveDay(date, { note: e.target.value });
}

const compress = file => new Promise((res, rej) => {
  const u = URL.createObjectURL(file), im = new Image();
  im.onload = () => { const s = Math.min(1, 1600 / im.naturalWidth), c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', 0.85)); };
  im.onerror = () => { URL.revokeObjectURL(u); rej(new Error(file.name + ' is not an image')); };
  im.src = u;
});

async function tradeSheet(id, date) {
  const t = id ? { ...T.find(x => x.id === id) }
    : { id: uid(), date: date || today(), time: date && date !== today() ? '' : new Date().toTimeString().slice(0, 5), instrument: T[0]?.instrument || 'NQ',
        session: guessSession(), setup: '', risk: cfg.risk, rules: true, imgIds: [] };
  const imgs = (await Promise.all((t.imgIds || []).map(k => dbGet('imgs', k)))).filter(Boolean), removed = [];
  const setups = [...new Set(T.map(x => x.setup).filter(Boolean))];
  openSheet(`<form id="tf" class="f" autocomplete="off">
    <div class="sh"><button type="button" class="pill" data-close>Cancel</button><b>${id ? 'Edit trade' : 'New trade'}</b><button class="pill pri">Save</button></div>
    <div class="g2"><label>Date<input type="date" name="date" value="${esc(t.date)}" required></label><label>Time<input type="time" name="time" value="${esc(t.time)}"></label></div>
    <div class="g2"><label>Instrument<input name="instrument" list="dl-ins" value="${esc(t.instrument)}"></label>
      <label>Setup<input name="setup" list="dl-set" value="${esc(t.setup)}" placeholder="Sweep → MSS → FVG"></label></div>
    <datalist id="dl-ins"><option>NQ</option><option>MNQ</option><option>USTEC</option></datalist>
    <datalist id="dl-set">${setups.map(s => `<option value="${esc(s)}"></option>`).join('')}</datalist>
    <label>Session</label><div class="seg" data-f="session">${['London', 'NY AM', 'Other'].map(s => `<button type="button" class="${t.session === s ? 'on' : ''}" data-val="${s}">${s}</button>`).join('')}</div>
    <div class="g2">${['entry', 'stop', 'target', 'exit'].map(k => `<label>${k}<input name="${k}" inputmode="decimal" value="${t[k] ?? ''}"></label>`).join('')}</div>
    <div class="g2"><label>Risk $<input name="risk" inputmode="decimal" value="${t.risk ?? ''}"></label>
      <label>Actual P&amp;L $ <small>optional</small><input name="pnl" inputmode="decimal" value="${t.pnl ?? ''}" placeholder="partials / fees"></label></div>
    <div class="card calc" id="calc"></div>
    <label>Rules followed?</label><div class="seg" data-f="rules"><button type="button" data-val="1" class="${t.rules !== false ? 'on' : ''}">Yes</button><button type="button" data-val="0" class="${t.rules === false ? 'on' : ''}">No, broke a rule</button></div>
    <label>Charts <small>tap a chart to draw on it</small></label><div class="thumbs" id="thumbs"></div>
    <label class="pill up">+ Add screenshot<input type="file" accept="image/*" multiple hidden id="file"></label>
    <label>Notes<textarea name="notes" rows="4" placeholder="Why I took it, what I saw, what I'd do differently">${esc(t.notes)}</textarea></label>
    ${id ? '<button type="button" class="pill del wide" id="del">Delete trade</button>' : ''}
  </form>`);
  const f = $('#tf');
  const read = () => {
    const fd = new FormData(f), o = { ...t };
    for (const k of ['date', 'time', 'instrument', 'setup', 'notes']) o[k] = String(fd.get(k) || '').trim();
    for (const k of ['entry', 'stop', 'target', 'exit', 'risk', 'pnl']) o[k] = num(fd.get(k));
    o.session = $('[data-f=session] .on', f)?.dataset.val || '';
    o.rules = $('[data-f=rules] .on', f)?.dataset.val !== '0';
    return o;
  };
  const calc = () => {
    const o = read(), r = J.rOf(o), u = J.usdOf(o), rr = J.plannedRR(o), rp = cfg.account && o.risk ? o.risk / cfg.account : null;
    const dir = o.entry != null && o.stop != null && o.entry !== o.stop ? (o.entry > o.stop ? 'LONG' : 'SHORT') : '—';
    $('#calc').innerHTML = `<span>${dir}</span><span class="${rr != null && rr < 0 ? 'loss' : ''}">Plan ${rr == null ? '—' : '1:' + rr.toFixed(1)}${rr != null && rr < 0 ? ' (target on wrong side?)' : ''}</span>
      <span class="${tone(r)}">${r == null ? 'R —' : fR(r)}</span><span class="${tone(u)}">${f$(u)}</span>
      <span class="${rp > 0.02 ? 'loss' : 'mu'}">${rp == null ? (cfg.account ? 'risk % —' : 'set account size in Settings') : (rp * 100).toFixed(1) + '% risk' + (rp > 0.02 ? ' ⚠ over 2%' : '')}</span>`;
  };
  const thumbs = () => { $('#thumbs').innerHTML = imgs.map((im, i) => `<div class="th"><button type="button" class="tb" data-i="${i}" aria-label="Draw on chart ${i + 1}"><img src="${im.data}" alt=""></button>
    <button type="button" class="x" data-rm="${i}" aria-label="Remove chart ${i + 1}">×</button></div>`).join(''); };
  f.oninput = calc; calc(); thumbs();
  $('#thumbs').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.rm != null) { const [im] = imgs.splice(+b.dataset.rm, 1); if (t.imgIds?.includes(im.id)) removed.push(im.id); return thumbs(); }
    const im = imgs[+b.dataset.i], out = await draw(im.data);
    if (out) { im.data = out; im.dirty = true; thumbs(); }
  };
  $('#file').onchange = async e => {
    for (const file of e.target.files) { try { imgs.push({ id: uid(), data: await compress(file), dirty: true }); } catch (err) { toast(err.message); } }
    e.target.value = ''; thumbs();
  };
  f.onsubmit = async e => {
    e.preventDefault();
    const o = read(); o.imgIds = imgs.map(i => i.id);
    try {
      for (const im of imgs) if (im.dirty) { await dbPut('imgs', { id: im.id, data: im.data }); im.dirty = false; }
      await dbPut('trades', o);
      for (const k of removed) await dbDel('imgs', k);
    } catch (err) { return toast('Save failed: ' + err.message); }
    T = T.filter(x => x.id !== o.id).concat(o).sort(byTime);
    closeSheet(); toast('Trade saved');
  };
  if (id) $('#del').onclick = async () => {
    if (!confirm('Delete this trade and its charts? This cannot be undone.')) return;
    try { await dbDel('trades', id); for (const k of t.imgIds || []) await dbDel('imgs', k); } catch (err) { return toast('Delete failed: ' + err.message); }
    T = T.filter(x => x.id !== id); closeSheet(); toast('Trade deleted');
  };
}

// Draw on a chart: pen, line, or zone box (FVG / OB). Resolves with a new JPEG data URL, or null if cancelled/unchanged.
function draw(src) {
  return new Promise(res => {
    const ov = $('#draw'), colors = ['#ff4d5e', '#22e39a', '#22d3ee', '#facc15', '#ffffff'];
    let tool = 'pen', color = colors[0], strokes = [], cur = null;
    ov.innerHTML = `<div class="dbar"><button class="pill" data-x="cancel">Cancel</button>
      <div class="seg">${[['pen', 'Pen'], ['line', 'Line'], ['box', 'Zone']].map(([k, l]) => `<button data-tool="${k}" class="${k === tool ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${colors.map(c => `<button class="dot ${c === color ? 'on' : ''}" data-color="${c}" style="background:${c}" aria-label="Colour ${c}"></button>`).join('')}
      <button class="pill" data-x="undo">Undo</button><button class="pill pri" data-x="done">Done</button></div>
      <div class="dwrap"><canvas></canvas></div>`;
    const cv = $('canvas', ov), ctx = cv.getContext('2d'), im = new Image();
    const shape = s => {
      const a = s.p[0], b = s.p[s.p.length - 1];
      ctx.strokeStyle = s.c; ctx.lineWidth = s.w; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath();
      if (s.t === 'pen') s.p.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      else if (s.t === 'line') { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
      else { ctx.fillStyle = s.c + '33'; ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); ctx.rect(a[0], a[1], b[0] - a[0], b[1] - a[1]); }
      ctx.stroke();
    };
    const paint = () => { ctx.drawImage(im, 0, 0); strokes.forEach(shape); if (cur) shape(cur); };
    im.onload = () => { cv.width = im.naturalWidth; cv.height = im.naturalHeight; paint(); };
    im.src = src;
    const pt = e => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) * cv.width) / r.width, ((e.clientY - r.top) * cv.height) / r.height]; };
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); cur = { t: tool, c: color, w: Math.max(2, cv.width / 320), p: [pt(e)] }; };
    cv.onpointermove = e => { if (!cur) return; const p = pt(e); if (cur.t === 'pen') cur.p.push(p); else cur.p[1] = p; paint(); };
    cv.onpointerup = cv.onpointercancel = () => { if (cur && cur.p.length > 1) strokes.push(cur); cur = null; paint(); };
    ov.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tool) { tool = b.dataset.tool; $$('[data-tool]', ov).forEach(x => x.classList.toggle('on', x === b)); }
      if (b.dataset.color) { color = b.dataset.color; $$('[data-color]', ov).forEach(x => x.classList.toggle('on', x === b)); }
      if (b.dataset.x === 'undo') { strokes.pop(); paint(); }
      if (b.dataset.x === 'cancel') history.back();
      if (b.dataset.x === 'done') { drawResult = strokes.length ? cv.toDataURL('image/jpeg', 0.88) : null; history.back(); }
    };
    drawResult = null; drawDone = res; ov.hidden = false; history.pushState({ d: 1 }, '');
  });
}

// ---------- settings + backup ----------
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });

function settingsSheet() {
  openSheet(`<div class="sh"><button class="pill" data-close>Close</button><b>Settings</b><span></span></div>
  <form class="f" id="sf" onsubmit="return false"><label>Your name<input name="name" value="${esc(cfg.name)}"></label>
    <div class="g2"><label>Account size $<input name="account" inputmode="decimal" value="${cfg.account ?? ''}"></label>
    <label>Default risk $<input name="risk" inputmode="decimal" value="${cfg.risk ?? ''}"></label></div></form>
  <p class="mu sm">Trades risking more than 2% of the account get flagged in red.</p>
  <div class="lbl" style="--c:var(--cyan)">Backup</div>
  <div class="card"><p class="mu sm" style="margin-top:0">Your journal is stored only on this device. Nobody else can see it. Export a backup now and then (and before clearing browser data).</p>
    <button class="pill" id="exp">Export backup</button> <label class="pill">Import backup<input type="file" id="imp" accept="application/json,.json" hidden></label></div>
  ${installEvt ? '<button class="pill pri wide" id="inst">Install app</button>' : ''}
  <p class="mono sm mu" style="margin-top:18px">${T.length} trades · ${Object.keys(D).length} journal days</p>`);
  $('#sf').oninput = () => { const fd = new FormData($('#sf')); cfg.name = String(fd.get('name')).trim(); cfg.account = num(fd.get('account')); cfg.risk = num(fd.get('risk')); saveCfg(); };
  $('#exp').onclick = exportAll;
  $('#imp').onchange = e => e.target.files[0] && importAll(e.target.files[0]);
  if (installEvt) $('#inst').onclick = () => { installEvt.prompt(); installEvt = null; };
}
async function exportAll() {
  const data = { app: 'terminal-journal', v: 1, at: new Date().toISOString(), cfg, trades: await dbAll('trades'), days: await dbAll('days'), imgs: await dbAll('imgs') };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  a.download = `terminal-journal-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function importAll(file) {
  let d; try { d = JSON.parse(await file.text()); } catch { return toast('That file is not a valid backup'); }
  if (d?.app !== 'terminal-journal' || !Array.isArray(d.trades)) return toast('Not a Terminal journal backup');
  if (!confirm(`Import ${d.trades.length} trades? Trades already here with the same ID will be replaced.`)) return;
  const str = v => (typeof v === 'string' ? v.slice(0, 20000) : ''), n = v => (typeof v === 'number' && isFinite(v) ? v : null), isDate = v => /^\d{4}-\d\d-\d\d$/.test(v);
  try {
    for (const t of d.trades) if (typeof t?.id === 'string' && isDate(t.date)) await dbPut('trades', {
      id: t.id, date: t.date, time: str(t.time), instrument: str(t.instrument), session: str(t.session), setup: str(t.setup), notes: str(t.notes),
      entry: n(t.entry), stop: n(t.stop), target: n(t.target), exit: n(t.exit), risk: n(t.risk), pnl: n(t.pnl), rules: t.rules !== false,
      imgIds: Array.isArray(t.imgIds) ? t.imgIds.filter(x => typeof x === 'string') : [] });
    for (const x of d.days || []) if (isDate(x?.date)) await dbPut('days', { date: x.date, note: str(x.note), before: n(x.before), after: n(x.after) });
    for (const x of d.imgs || []) if (typeof x?.id === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(x.data)) await dbPut('imgs', { id: x.id, data: x.data });
  } catch (e) { return toast('Import stopped: ' + e.message); }
  await load(); closeSheet(); toast('Backup imported');
}

// ---------- events ----------
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.closest('#draw') || b.closest('#thumbs')) return;
  const ds = b.dataset;
  if (ds.v) return go(ds.v);
  if (b.id === 'addBtn') return tradeSheet();
  if (b.id === 'setBtn') return settingsSheet();
  if ('close' in ds) return closeSheet();
  if (ds.trade) return tradeSheet(ds.trade);
  if (ds.new) return tradeSheet(null, ds.new);
  if (ds.day) return daySheet(ds.day);
  if (ds.cal) { calM.setMonth(calM.getMonth() + +ds.cal); return render(); }
  if (ds.range) { range = ds.range; return render(); }
  const seg = b.closest('.seg');
  if (seg && ds.val != null) {
    if (seg.dataset.mood) {
      const k = seg.dataset.mood, date = seg.dataset.date, v = +ds.val, off = D[date]?.[k] === v;
      $$('button', seg).forEach(x => x.classList.toggle('on', x === b && !off));
      return saveDay(date, { [k]: off ? null : v });
    }
    $$('button', seg).forEach(x => x.classList.toggle('on', x === b));
    seg.dispatchEvent(new Event('input', { bubbles: true }));
  }
});
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { stars(); if (view === 'home' && S.hidden) render(); }, 200); });

(async () => {
  if (history.state?.s || history.state?.d) history.replaceState(null, '');
  stars();
  try { await load(); } catch (e) { toast('Storage error: ' + e.message); }
  go('home'); tick(); setInterval(tick, 30000);
  navigator.storage?.persist?.();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
