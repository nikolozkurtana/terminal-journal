// Study room: the notes library (moved here from the Journal), a focus timer, "close the door" mode,
// ambient sound made in the browser, a daily line, a study video and a study level.
import { ymd, addDays, mondayOf, noteImgs, notePlain } from './core.js';
import { S, cfg, saveCfg, getImg } from './db.js';
import { $, $$, esc, icon, seg, pushLayer, toast, relDay, plural, dateLabel, today, initials } from './ui.js';
import { catColor } from './parts.js';
import { openNote, addFolder, renameFolder, removeFolder, moveNote } from './notes.js';

// ---------- pure helpers (exported for the self-check) ----------
const YT_ID = /^[\w-]{11}$/, YT_LIST = /^[\w-]{10,64}$/;
// Any YouTube video, live, short or playlist link → a privacy-enhanced embed URL; '' for anything else.
export function ytEmbed(link) {
  const s = String(link || '').trim();
  let u;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch { return ''; }
  if (!/(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/i.test(u.hostname)) return '';
  const id = /youtu\.be$/i.test(u.hostname) ? u.pathname.split('/')[1] : u.searchParams.get('v') || u.pathname.match(/^\/(?:live|embed|shorts)\/([^/]+)/)?.[1];
  const list = u.searchParams.get('list') || '';
  if (YT_ID.test(id || '')) return `https://www.youtube-nocookie.com/embed/${id}${YT_LIST.test(list) ? '?list=' + list : ''}`;
  return YT_LIST.test(list) ? 'https://www.youtube-nocookie.com/embed/videoseries?list=' + list : '';
}
const LEVELS = ['Blank page', 'Note taker', 'Chart reader', 'Pattern seeker', 'Level mapper', 'Tape listener', 'Playbook author', 'Quiet operator',
  'Session architect', 'Market scholar', 'Master of the craft'];
const PER = 300; // a new level every 5 hours of finished focus sessions
export function studyLevel(min) {
  const m = Math.max(0, Math.round(+min || 0)), i = Math.floor(m / PER), into = m - i * PER;
  return { n: i + 1, name: LEVELS[Math.min(i, LEVELS.length - 1)], pct: into / PER, toNext: PER - into };
}
const QUOTES = [
  ['The setup will come back. Your capital might not.', 'patience'],
  ['A skipped trade costs nothing. A forced one costs twice.', 'patience'],
  ['You are paid to wait, then to act once.', 'patience'],
  ['Let price come to your level. Chasing is paying extra for the same ticket.', 'patience'],
  ['Size it so the outcome is boring.', 'risk'],
  ['Your stop is a promise you made while calm. Keep it.', 'risk'],
  ['A loss is a fee. A revenge trade is a fine.', 'losses'],
  ['After your limit, the best trade is closing the laptop.', 'losses'],
  ['Study your losers as hard as your winners. They teach faster.', 'losses'],
  ['Write the plan in calm so you can follow it in noise.', 'process'],
  ['If it isn’t in your playbook, it isn’t your trade.', 'process'],
  ['Grade the process. The P&L grades itself.', 'process'],
  ['Your edge shows up over a hundred trades, not in the next one.', 'process'],
  ['One clean trade beats five clever ones.', 'discipline'],
  ['Every rule you write is a mistake you only pay for once.', 'discipline'],
  ['Boredom is the price of consistency. Pay it gladly.', 'discipline'],
  ['The chart doesn’t know your position. Stop arguing with it.', 'discipline'],
  ['A plan you can’t say in one sentence is a hope.', 'clarity'],
  ['Fewer screens, clearer head.', 'clarity'],
  ['Calm is a position too.', 'mind'],
  ['Green days build the account. Disciplined days build the trader.', 'mind'],
  ['Rest is part of the routine, not a break from it.', 'mind'],
  ['Confidence comes from reps you logged, not trades you remember.', 'study'],
  ['Read one chart deeply before you read ten quickly.', 'study'],
  ['The hour you study today is the trade you don’t panic in next month.', 'study'],
];
const IDEAS = ['My A+ setup', 'Rules I never break', 'Mistakes I keep repeating', 'What a good day looks like'];

// ---------- module state: the timer and the sound outlive the page ----------
const R = 52, C = 2 * Math.PI * R, TITLE = /^⏱ [\d:]+ · /, KINDS = ['rain', 'brown', 'white'], LEN = { white: 5, brown: 11, drops: 9 };
const T = { dur: 25 * 6e4, left: 25 * 6e4, end: 0, run: false }; // kept in localStorage 'timer', so a reload or a closed window doesn't lose the session
const kept = () => { try { return JSON.parse(localStorage.getItem('timer')); } catch { return null; } };
const bufs = {};
let tick = null, ac = null, out = null, cur = null, playing = '', qOff = 0, root = null, nq = '', cat = '';

// ---------- focus timer ----------
const left = () => (T.run ? Math.max(0, T.end - Date.now()) : T.left);
const mmss = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const off = () => (C * (1 - left() / T.dur)).toFixed(2);
const deg = () => ((360 * left()) / T.dur).toFixed(2); // where the glowing tip of the arc sits
const clock = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const state = () => (T.run ? `ends ${clock(T.end)}` : left() < T.dur ? 'paused' : `${Math.round(T.dur / 6e4)} min`);
const hm = m => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`);
// The glow is a round halo behind the dial (it breathes while running), never a filter clipped to the SVG's square.
const ring = () => `<div class="timer${T.run ? ' run' : ''}" data-timer><i class="timer-halo" aria-hidden="true"></i><svg viewBox="0 0 120 120" aria-hidden="true">
  <circle class="timer-ticks" cx="60" cy="60" r="57.5" pathLength="60"/><circle class="timer-ticks big" cx="60" cy="60" r="57.5" pathLength="12"/>
  <circle class="timer-track" cx="60" cy="60" r="${R}"/>
  <circle class="timer-arc" data-ring cx="60" cy="60" r="${R}" stroke-dasharray="${C.toFixed(2)}" style="stroke-dashoffset:${off()}"/>
  <g class="timer-tip" data-tip-dot style="transform:rotate(${deg()}deg)"><circle cx="${60 + R}" cy="60" r="2.4"/></g></svg>
  <div class="timer-t"><b role="timer">${mmss(left())}</b><small>${state()}</small></div></div>`;
const ctl = () => `<button class="btn icon round" data-t="reset" aria-label="Reset timer" data-tip="Reset">${icon('refresh', 15)}</button>
  <button class="btn ac tgo" data-t="go">${T.run ? `${icon('pause', 14)} Pause` : `${icon('play', 14)} ${left() < T.dur ? 'Resume' : 'Start'}`}</button>`;
function timerCard() {
  const m = Math.round(T.dur / 6e4), lock = s => (T.run ? s.replace(/<button /g, '<button disabled ') : s);
  return `<div class="card-h"><h3><span class="dotc" style="--c:var(--ac)"></span>Focus timer</h3></div>${ring()}
    <div style="display:flex;gap:8px;align-items:center;margin-bottom:12px"><div style="flex:1">${lock(seg('tmin', [[25, '25 min'], [50, '50 min'], [90, '90 min']], m, 'sm acs'))}</div>
      <input class="inp num" type="number" min="1" max="240" inputmode="numeric" data-tcustom value="${[25, 50, 90].includes(m) ? '' : m}" placeholder="min"
        aria-label="Custom minutes" style="width:70px;height:36px;flex:none" ${T.run ? 'disabled' : ''}></div>
    <div data-tctl style="display:flex;gap:8px;justify-content:center">${ctl()}</div>
    <button class="btn wide" style="margin-top:8px" data-t="door">${icon('door', 15)} Close the door</button>`;
}
// Every second: the rings on screen and the tab title. Nothing else re-renders.
function paint() {
  const l = left();
  for (const el of $$('[data-timer]')) {
    $('b', el).textContent = mmss(l); $('small', el).textContent = state(); el.classList.toggle('run', T.run);
    $('[data-ring]', el).style.strokeDashoffset = off(); $('[data-tip-dot]', el).style.transform = `rotate(${deg()}deg)`;
  }
  const base = document.title.replace(TITLE, '');
  document.title = T.run ? `⏱ ${mmss(l)} · ${base}` : base;
}
function sync() {
  localStorage.setItem('timer', JSON.stringify(T));
  paint();
  $$('[data-tcard]').forEach(el => (el.innerHTML = timerCard()));
  $$('.focus [data-tctl]').forEach(el => (el.innerHTML = ctl()));
  if (!T.run) $$('.focus.calm').forEach(f => f.classList.remove('calm')); // a finished or paused session shows its controls again
}
const halt = () => { clearInterval(tick); tick = null; };
// The end chime waits on the audio clock: a hidden window's timers can fire a minute late, the audio clock can't.
let sched = null;
const unchime = () => { sched?.disconnect(); sched = null; };
function start() {
  if (T.run) return;
  if (T.left <= 0) T.left = T.dur;
  T.end = Date.now() + T.left; T.run = true;
  unchime(); sched = chime(T.left / 1000);
  tick ??= setInterval(step, 1000);
  sync();
}
function step() {
  if (T.run && Date.now() >= T.end) return finish();
  paint();
  if (!T.run) halt();
}
// Minutes studied: the total, and per day for the week chart.
function credit(m) {
  const s = cfg.study, d = today(), old = addDays(d, -370);
  s.min = Math.round(s.min || 0) + m;
  s.log = Object.fromEntries(Object.entries({ ...s.log, [d]: (s.log?.[d] || 0) + m }).filter(([k]) => k > old));
  saveCfg();
  $$('[data-level]').forEach(el => (el.innerHTML = levelHtml()));
}
function finish() {
  const m = Math.round(T.dur / 6e4), k = kept(), mine = k?.run && k.end === T.end, late = Date.now() - T.end > 6e4; // not mine: a second window has already counted it
  halt(); T.run = false; T.left = T.dur;
  if (!mine) return sync();
  cfg.study.sessions = (cfg.study.sessions || 0) + 1; credit(m);
  if (!sched || ac.currentTime < sched.at - 1) { unchime(); chime(); } // the queued chime has played, unless the audio clock stalled
  sched = null; sync();
  toast(`${late ? 'Your focus session ended while the app was closed' : 'Focus session done'} · ${m} min added to your study time`, { ms: 6000 });
}
function setDur(m, rerender = true) {
  if (T.run || !(m >= 1 && m <= 240)) return;
  T.dur = T.left = Math.round(m) * 6e4;
  if (rerender) return sync();
  localStorage.setItem('timer', JSON.stringify(T)); paint();
  $$('[data-seg="tmin"] button').forEach(b => b.classList.toggle('on', +b.dataset.v === m));
}
function timerAct(k) {
  ensureAudio(); // a click is the moment browsers allow sound: the chime at the end needs it
  if (k === 'go') { if (T.run) { T.left = Math.max(0, T.end - Date.now()); T.run = false; halt(); unchime(); sync(); } else start(); }
  else if (k === 'reset') {
    const m = Math.floor((T.dur - left()) / 6e4); // stopping early keeps what you did
    halt(); unchime(); T.run = false; T.left = T.dur; sync();
    if (m >= 5) { credit(m); toast(`${m} min added to your study time`); }
  }
  else if (k === 'door') door();
}

// ---------- close the door ----------
function door() {
  start();
  if (!playing && KINDS.includes(cfg.sound)) setSound(cfg.sound);
  const lv = studyLevel(cfg.study.min);
  const L = pushLayer(`<div class="focus" role="dialog" aria-modal="true" aria-label="Focus mode">
      <div class="fx-sky" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="fx-top fx-ui"><span class="lbl">${icon('door', 12)} Door closed</span><span class="lbl">Level ${lv.n} · ${esc(lv.name)}</span></div>
      ${ring()}
      <p class="quote fx-ui" data-q data-quote>${quoteHtml()}</p>
      <div class="fx-ctl fx-ui" data-tctl>${ctl()}</div>
      <div class="fx-ui" data-sound>${soundSeg('xs')}</div>
      <button class="fx-out fx-ui" data-close>Open the door <kbd>Esc</kbd></button></div>
    <div class="door" aria-hidden="true"><i></i><i></i></div>`, { cls: 'focus-l' });
  setTimeout(() => $('.door', L.el)?.classList.add('open'), 1150);
  L.el.addEventListener('click', e => { const b = e.target.closest('[data-t],[data-q]'); if (b?.dataset.t) timerAct(b.dataset.t); else if (b) nextQuote(); });
  L.el.addEventListener('input', e => { const b = e.target.closest('[data-seg="snd"] button'); if (b) setSound(b.dataset.v); });
  // While a session runs, everything but the dial fades away once the mouse rests; any movement brings it back.
  const f = $('.focus', L.el);
  let idle = 0;
  const calm = () => {
    if (!T.run || !f.isConnected) return;
    const r = $('.timer', f).getBoundingClientRect(), fr = f.getBoundingClientRect(); // the dial glides to the exact middle once the rest is gone
    f.style.setProperty('--dy', `${fr.top + fr.height / 2 - (r.top + r.height / 2)}px`); f.classList.add('calm');
  };
  const wake = () => { f.classList.remove('calm'); clearTimeout(idle); idle = setTimeout(calm, 3500); };
  for (const t of ['pointermove', 'pointerdown', 'keydown']) L.el.addEventListener(t, wake);
  wake();
  $('[data-t="go"]', L.el)?.focus();
}

// ---------- ambient sound: generated noise, nothing downloaded ----------
const vol = () => { const v = +cfg.study.vol; return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5; };
function ensureAudio() {
  const A = window.AudioContext || window.webkitAudioContext;
  if (!A) return false;
  if (!ac) { ac = new A(); out = ac.createGain(); out.gain.value = vol(); out.connect(ac.destination); }
  if (ac.state === 'suspended') ac.resume();
  return true;
}
function noise(kind) {
  if (bufs[kind]) return bufs[kind];
  const sr = ac.sampleRate, n = sr * LEN[kind], F = sr >> 1, g = new Float32Array(n + F);
  if (kind === 'white') for (let i = 0; i < g.length; i++) g[i] = (Math.random() * 2 - 1) * 0.25;
  else if (kind === 'brown') for (let i = 0, l = 0; i < g.length; i++) g[i] = (l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02) * 3.2;
  else for (let k = 0; k < LEN.drops * 24; k++) { // drops: short decaying plinks at random pitch and loudness
    const at = (Math.random() * g.length) | 0, f = 1800 + Math.random() * 4200, tau = sr * (0.002 + Math.random() * 0.008), a = 0.04 + Math.random() ** 3 * 0.3;
    for (let i = 0; i < tau * 6 && at + i < g.length; i++) g[at + i] += a * Math.exp(-i / tau) * Math.sin((2 * Math.PI * f * i) / sr);
  }
  for (let i = 0; i < F; i++) g[i] = g[i] * (i / F) + g[n + i] * (1 - i / F); // fade the tail into the head: no click where the loop restarts
  const b = ac.createBuffer(1, n, sr);
  b.copyToChannel(g.subarray(0, n), 0);
  return (bufs[kind] = b);
}
function stopSound() {
  if (!cur) return;
  const { g, srcs } = cur, t = ac.currentTime;
  g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.4);
  srcs.forEach(s => s.stop(t + 0.45));
  cur = null; playing = '';
}
function play(kind) {
  stopSound();
  if (!KINDS.includes(kind) || !ensureAudio()) return;
  const t = ac.currentTime, g = ac.createGain(), srcs = [];
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 1.5);
  g.connect(out);
  const filt = (type, f, Q = 0.7) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = Q; return x; };
  const amp = v => { const x = ac.createGain(); x.gain.value = v; return x; };
  const loop = (b, ...fx) => { const s = ac.createBufferSource(); s.buffer = b; s.loop = true; [s, ...fx, g].reduce((a, x) => a.connect(x)); s.start(); srcs.push(s); };
  if (kind === 'white') loop(noise('white'), filt('lowpass', 9000));
  else if (kind === 'brown') loop(noise('brown'));
  else { // rain: the hiss, the drops, a low body
    loop(noise('white'), filt('highpass', 450), filt('lowpass', 3000), amp(0.9));
    loop(noise('drops'), filt('bandpass', 3400, 0.8));
    loop(noise('brown'), amp(0.35));
  }
  cur = { g, srcs }; playing = kind;
}
// Three rising notes, `delay` seconds from now. Returns the bus they play through: disconnect it to cancel.
function chime(delay = 0) {
  if (!ac) return null;
  const t = ac.currentTime + delay + 0.05, bus = ac.createGain();
  bus.connect(ac.destination); bus.at = t;
  [523.25, 659.25, 783.99].forEach((f, i) => {
    const o = ac.createOscillator(), g = ac.createGain(), s = t + i * 0.16;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.18, s + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s + 1.8);
    o.connect(g).connect(bus); o.start(s); o.stop(s + 1.9);
  });
  return bus;
}
const SND = [['off', 'Off', 'mute'], ['rain', 'Rain', 'rain'], ['brown', 'Brown', 'wave'], ['white', 'White', 'noise']];
const soundSeg = cls => seg('snd', SND.map(([v, l]) => [v, l]), playing || 'off', cls);
// The study page's version: a tile per sound; the one playing shows a little equalizer.
const soundTiles = () => `<div class="snd" data-seg="snd" role="radiogroup" aria-label="Ambience">${SND.map(([v, l, i]) => {
  const on = (playing || 'off') === v;
  return `<button type="button" role="radio" aria-checked="${on}" class="${on ? 'on' : ''}" data-v="${v}">${on && v !== 'off' ? '<span class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' : icon(i, 18)}<span>${l}</span></button>`;
}).join('')}</div>`;
function setSound(kind) {
  if (kind !== 'off' && !ensureAudio()) return toast('Sound isn’t available in this browser', { err: true });
  play(kind);
  cfg.sound = kind; saveCfg();
  $$('[data-sound]').forEach(el => (el.innerHTML = el.closest('.focus') ? soundSeg('xs') : soundTiles()));
}
function setVol(v) {
  cfg.study.vol = v; saveCfg();
  if (out) out.gain.setTargetAtTime(v, ac.currentTime, 0.05);
}
const soundCard = () => `<div class="card-h"><h3><span class="dotc" style="--c:var(--cyan)"></span>Ambience</h3><span class="lbl">made in your browser</span></div>
  <div data-sound>${soundTiles()}</div>
  <label style="display:flex;align-items:center;gap:10px;margin-top:12px;color:var(--t3)">${icon('music', 15)}
    <input type="range" min="0" max="100" value="${Math.round(vol() * 100)}" data-vol aria-label="Ambience volume" style="flex:1;--v:${Math.round(vol() * 100)}%"></label>`;

// ---------- the daily line ----------
const qIdx = () => (Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5) + qOff) % QUOTES.length;
const quoteHtml = () => { const i = qIdx(), [t, c] = QUOTES[i]; return `${esc(t)}<cite>${String(i + 1).padStart(2, '0')} / ${QUOTES.length} · ${c}</cite>`; };
function nextQuote() { qOff++; $$('[data-quote]').forEach(el => (el.innerHTML = quoteHtml())); }
const quoteCard = () => `<div class="card-h"><h3><span class="dotc" style="--c:var(--amber)"></span>Today’s line</h3>
  <button class="btn icon sm ghost" data-q aria-label="Another line" data-tip="Another line">${icon('refresh', 14)}</button></div>
  <p class="quote" data-q data-quote style="cursor:pointer">${quoteHtml()}</p>`;

// ---------- study video ----------
function ytCard() {
  const src = ytEmbed(cfg.study.yt);
  return `<div class="card-h"><h3><span class="dotc" style="--c:var(--red)"></span>Study video</h3>${src ? `<button class="btn sm ghost" data-ytx>${icon('x', 13)} Remove</button>` : ''}</div>
    ${src ? `<div class="yt"><iframe src="${esc(src)}" title="Study video" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`
      : '<p class="empty" style="margin-top:0">Keep a lecture, a playlist or a live stream here while you study.</p>'}
    <form data-yt style="display:flex;gap:8px;margin-top:10px"><input class="inp" name="u" inputmode="url" autocomplete="off" placeholder="Paste a YouTube link" aria-label="YouTube link" style="height:36px;font-size:13px">
      <button class="btn sm" style="height:36px">${src ? 'Change' : 'Add'}</button></form>`;
}

// ---------- study level ----------
function levelHtml() {
  const m = Math.round(cfg.study.min || 0), lv = studyLevel(m);
  return `<div class="lvl"><b class="lvl-n" style="--p:${(lv.pct * 100).toFixed(1)}" aria-label="Level ${lv.n}, ${Math.round(lv.pct * 100)}% to the next">${lv.n}</b><div style="flex:1;min-width:0">
    <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><span style="font-weight:560">${lv.name}</span><span class="lbl">Study level</span></div>
    <div class="t3" style="font-size:11.5px;margin-top:5px">${hm(m)} studied · ${plural(cfg.study.sessions || 0, 'session')}</div>
    <div class="t3" style="font-size:11.5px;margin-top:2px">${hm(lv.toNext)} to level ${lv.n + 1}${LEVELS[lv.n] ? ` · ${LEVELS[lv.n]}` : ''}</div></div></div>${weekHtml()}`;
}

// This week, a bar per day.
function weekHtml() {
  const L = cfg.study.log || {}, td = today(), ds = [...Array(7)].map((_, i) => addDays(mondayOf(td), i)), mx = Math.max(60, ...ds.map(d => L[d] || 0)), sum = ds.reduce((s, d) => s + (L[d] || 0), 0);
  return `<div class="stw-h"><span>This week</span><b class="mono">${hm(sum)}</b></div><div class="stw">${ds.map(d => `<div class="${d === td ? 'now' : ''}" data-tip="${esc(dateLabel(d))}\n${L[d] ? hm(L[d]) + ' studied' : 'Nothing yet'}"><span><i style="height:${L[d] ? Math.max(6, (L[d] / mx) * 100) : 0}%"></i></span><small>${dateLabel(d, { weekday: 'narrow' })}</small></div>`).join('')}</div>`;
}

// ---------- notes library: folders (cfg.categories) with their notes; drag a card onto a folder to move it ----------
const UNF = ' unfiled'; // folder names are trimmed, so this can't clash with one
const words = s => (notePlain(s).match(/\S+/g) || []).length;
const inFolder = (n, f) => (f === UNF ? !cfg.categories.includes(n.cat) : n.cat === f);
const allNotes = () => S.notes.filter(n => n.kind !== 'week').sort((a, b) => (b.updated || 0) - (a.updated || 0));
const card = n => { const pic = n.cover?.startsWith('img:') ? n.cover.slice(4) : noteImgs(n.body)[0], c = cfg.categories.includes(n.cat) ? catColor(n.cat, cfg.categories) : 'var(--t3)';
  return `<button class="nc" data-act="note" data-id="${esc(n.id)}" draggable="true" style="--c:${c}">${n.pinned ? `<span class="pin">${icon('pin', 13)}<span class="sr">Pinned</span></span>` : ''}
  ${pic ? `<span class="nc-img" data-nimg="${esc(pic)}"></span>` : ''}
  <div class="nc-m"><span style="display:flex;align-items:center;gap:7px"><span class="dotc"></span>${esc(cfg.categories.includes(n.cat) ? n.cat : 'Unfiled')}</span></div>
  <h4>${n.icon ? `<span aria-hidden="true">${esc(n.icon)}</span> ` : ''}${esc(n.title || 'Untitled')}</h4><p>${esc(notePlain(n.body).slice(0, 400)) || '<span class="t3">Empty note</span>'}</p>
  <div class="nc-m nc-foot"><span>${words(n.body)} words${n.tags?.length ? ' · ' + n.tags.slice(0, 3).map(t => '#' + esc(t)).join(' ') : ''}</span>
    <span>${n.updated ? esc(relDay(ymd(new Date(n.updated)))) : ''}</span></div></button>`; };
const SHOW = 6; // per folder on the overview; the rest are one click away
const sec = (h, ns, { c = '', f = null } = {}) => (ns.length ? `<div class="sec"><div class="sec-h"><span class="lbl" style="display:flex;align-items:center;gap:7px">${c ? `<span class="dotc" style="--c:${c}"></span>` : ''}${esc(h)}</span>
  ${f !== null ? `<button class="btn sm ghost" data-ncat="${esc(f)}">${ns.length > SHOW ? `All ${ns.length}` : 'Open'} ${icon('right', 13)}</button>` : `<span class="lbl">${ns.length}</span>`}</div>
  <div class="ngrid">${(f !== null ? ns.slice(0, SHOW) : ns).map(card).join('')}</div></div>` : '');
function notesHtml() {
  const all = allNotes();
  if (!all.length) return `<div class="card sec"><p class="empty" style="margin-top:0">Notes are for everything that isn’t a single day: your playbook, psychology rules, ideas,
    market observations. Paste chart screenshots straight in, and keep them in folders.</p>
    <div class="chips sm" style="margin-top:12px">${IDEAS.map(t => `<button class="chip" data-nt="${esc(t)}">${icon('plus', 12)} ${esc(t)}</button>`).join('')}</div></div>`;
  const q = nq.trim().toLowerCase();
  if (q || cat) {
    const ns = all.filter(n => (!cat || inFolder(n, cat)) && (!q || `${n.title} ${notePlain(n.body)} ${n.cat} ${(n.tags || []).join(' ')}`.toLowerCase().includes(q)));
    const pin = q ? [] : ns.filter(n => n.pinned);
    return sec('Pinned', pin) + sec(q ? plural(ns.length, 'note') : 'Notes', q ? ns : ns.filter(n => !n.pinned))
      || `<div class="card sec"><p class="empty" style="margin:0">${q ? 'No notes match.' : 'This folder is empty. Drag a note onto it, or start one here.'}</p>
        ${q ? '' : `<button class="btn ac sm" data-act="new-note" data-cat="${cat === UNF ? '' : esc(cat)}" style="margin-top:12px">${icon('plus', 13)} New note here</button>`}</div>`;
  }
  return sec('Pinned', all.filter(n => n.pinned))
    + cfg.categories.map(c => sec(c, all.filter(n => !n.pinned && n.cat === c), { c: catColor(c, cfg.categories), f: c })).join('')
    + sec('Unfiled', all.filter(n => !n.pinned && inFolder(n, UNF)), { c: 'var(--t3)', f: UNF });
}
const cats = () => {
  const all = allNotes(), chip = (v, l, k, c) => `<button class="chip ${cat === v ? 'on' : ''}" aria-pressed="${cat === v}" ${c ? `style="--c:${c}"` : ''} data-ncat="${esc(v)}"${v ? ' data-drop' : ''}>${esc(l)} <span class="ncnt">${k}</span></button>`;
  const un = all.filter(n => inFolder(n, UNF)).length;
  return chip('', 'All', all.length) + cfg.categories.map(c => chip(c, c, all.filter(n => n.cat === c).length, catColor(c, cfg.categories))).join('')
    + (un || cat === UNF ? chip(UNF, 'Unfiled', un, 'var(--t3)') : '')
    + `<button class="chip" data-nf="new">${icon('plus', 12)} Folder</button>`
    + (cfg.categories.includes(cat) ? `<span class="nf-act"><button class="btn sm ghost" data-nf="rename">${icon('edit', 13)} Rename</button><button class="btn sm ghost" data-nf="delete">${icon('trash', 13)} Delete folder</button></span>` : '');
};
async function thumbs(el) {
  for (const d of $$('.nc-img[data-nimg]', el)) { const im = await getImg(d.dataset.nimg).catch(() => null); if (im) d.style.backgroundImage = `url("${im.data}")`; else d.remove(); }
}
function list() { const nl = root && $('#nl', root); if (nl) { nl.innerHTML = notesHtml(); thumbs(nl); } }
function folders() {
  if (!root) return;
  if (cat && cat !== UNF && !cfg.categories.includes(cat)) cat = '';
  $('#ncat', root).innerHTML = cats(); list();
  $$('[data-act="new-note"]', root).forEach(x => (x.dataset.cat = cat === UNF ? '' : cat)); // a new note starts in the folder you're looking at
}
async function folderAct(a) {
  if (a === 'new') { const name = await addFolder(); if (name) { cat = name; folders(); } }
  else if (a === 'rename') { const name = await renameFolder(cat); if (name) { cat = name; folders(); } }
  else if (a === 'delete') { const was = cat; cat = ''; await removeFolder(was, folders); }
}
// drag a note card onto a folder chip
function onDrag(e) {
  const c = e.target.closest?.('.nc[data-id]');
  if (e.type === 'dragstart' && c) { e.dataTransfer.setData('text/x-note', c.dataset.id); e.dataTransfer.effectAllowed = 'move'; root.classList.add('ndragging'); return; }
  if (e.type === 'dragend') { root.classList.remove('ndragging'); $$('[data-drop].over', root).forEach(x => x.classList.remove('over')); return; }
  const t = e.target.closest?.('[data-drop]');
  if (!t || ![...(e.dataTransfer?.types || [])].includes('text/x-note')) return;
  if (e.type === 'dragover') { e.preventDefault(); t.classList.add('over'); }
  else if (e.type === 'dragleave') t.classList.remove('over');
  else if (e.type === 'drop') { e.preventDefault(); t.classList.remove('over'); root.classList.remove('ndragging'); moveNote(e.dataTransfer.getData('text/x-note'), t.dataset.ncat === UNF ? '' : t.dataset.ncat); }
}

// ---------- page ----------
function onClick(e) {
  const b = e.target.closest('[data-t],[data-ncat],[data-nf],[data-q],[data-ytx],[data-nt]');
  if (!b) return;
  if (b.dataset.t) timerAct(b.dataset.t);
  else if (b.dataset.nf) folderAct(b.dataset.nf);
  else if (b.dataset.ncat !== undefined) {
    cat = b.dataset.ncat; folders();
    if (b.closest('#nl')) $('#ncat', root).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } else if (b.hasAttribute('data-q')) nextQuote();
  else if (b.hasAttribute('data-ytx')) { cfg.study.yt = ''; saveCfg(); $('#syt', root).innerHTML = ytCard(); }
  else openNote(null, { title: b.dataset.nt, cat: cfg.categories.includes(cat) ? cat : undefined });
}
function onInput(e) {
  const t = e.target, p = t.closest('[data-seg="tmin"] button'), s = t.closest('[data-seg="snd"] button');
  if (t.id === 'nq') { nq = t.value; list(); }
  else if (p) setDur(+p.dataset.v);
  else if (t.matches('[data-tcustom]')) setDur(+t.value, false);
  else if (s) setSound(s.dataset.v);
  else if (t.matches('[data-vol]')) { t.style.setProperty('--v', t.value + '%'); setVol(+t.value / 100); }
}
function onSubmit(e) {
  const f = e.target.closest('[data-yt]');
  if (!f) return;
  e.preventDefault();
  const src = ytEmbed(f.elements.u.value);
  if (!src) return toast('That isn’t a YouTube video or playlist link', { err: true });
  cfg.study.yt = src; saveCfg(); // stored already normalised: short, and re-checked when shown
  $('#syt', root).innerHTML = ytCard();
}

// Pick the timer up where it was. If it ran out in the meantime, step() finishes it a second from now.
{
  const k = kept();
  if (k?.dur >= 6e4 && k.dur <= 240 * 6e4 && k.left >= 0 && k.left <= k.dur) { Object.assign(T, { dur: k.dur, left: k.left, end: +k.end || 0, run: !!k.run }); if (T.run) tick = setInterval(step, 1000); }
}

export default {
  render(el) {
    root = el;
    el.innerHTML = `<div class="pg ${cfg.look?.glide === false ? '' : 'glide'}">
      <header class="ph"><div><h1>Study room</h1><p>Your playbook, your notes and an hour of deep work.</p></div>
        <div class="ph-r"><button class="btn" data-act="notes">${icon('book', 15)} Open notes</button><button class="btn ac" data-act="new-note" data-cat="${esc(cat)}">${icon('plus', 15, 2.2)} New note</button>
          <button class="av" data-act="profile" aria-label="Profile">${esc(initials(cfg.name))}</button></div></header>
      <div class="study">
        <section aria-label="Notes">
          <div class="search">${icon('search', 16)}<input class="inp" id="nq" type="search" placeholder="Search notes, tags and folders…" aria-label="Search notes" value="${esc(nq)}"></div>
          <div class="chips sm nfold" id="ncat" style="margin-top:12px" aria-label="Folders">${cats()}</div>
          <div id="nl">${notesHtml()}</div>
        </section>
        <aside class="study-side" aria-label="Focus tools" style="display:flex;flex-direction:column;gap:14px">
          <div class="card" style="--i:1" data-tcard>${timerCard()}</div>
          <div class="card" style="--i:2" data-level>${levelHtml()}</div>
          <div class="card" style="--i:3">${soundCard()}</div>
          <div class="card" style="--i:4">${quoteCard()}</div>
          <div class="card" style="--i:5" id="syt">${ytCard()}</div>
        </aside></div></div>`;
    el.onclick = onClick; el.oninput = onInput; el.onsubmit = onSubmit;
    for (const t of ['dragstart', 'dragend', 'dragover', 'dragleave', 'drop']) el['on' + t] = onDrag;
    thumbs($('#nl', el));
  },
  refresh() {
    if (!root?.isConnected) return;
    folders();
  },
  destroy() { root = null; }, // no page timers: the focus timer and the sound keep running on purpose
};
