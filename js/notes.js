// Notes: a full-screen workspace. Folders and search on the left, the page in the middle (cover, icon, title,
// properties, the block editor from editor.js, backlinks) and its outline on the right. Saves as you type.
// Also the folder actions the Study room uses.
import { linksIn, notePlain, noteImgs, IMG_TOKEN, ymd } from './core.js';
import { S, cfg, saveCfg, saveNote, deleteNote, getImg, putImg, download } from './db.js';
import { $, $$, esc, icon, sheet, pushLayer, closeLayer, topLayer, toast, uid, relDay, compress, go } from './ui.js';
import { catColor } from './parts.js';
import { mountEditor, popMenu, menuOpen, EMOJI, picOf, setPic, pickColor } from './editor.js';
import { aiKey, askJSON } from './ai.js';
import { openProfile } from './profile.js';

const UNF = ' unfiled'; // folder names are trimmed, so this can't clash with one
const notes = () => S.notes.filter(n => n.kind !== 'week');
const byTitle = t => notes().find(n => (n.title || '').trim().toLowerCase() === t);
const isCat = c => cfg.categories.includes(c);
const byUpd = (a, b) => (b.updated || 0) - (a.updated || 0);
const wordsOf = s => (notePlain(s).match(/\S+/g) || []).length;
const store = (k, v) => (v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v));

// ---------- folders (a note's `cat`; the list is cfg.categories) ----------
const clash = (name, except = '') => cfg.categories.some(c => c !== except && c.toLowerCase() === name.toLowerCase());
export function askName(title, value = '', cta = 'Save') {
  return new Promise(res => {
    const { L, body } = sheet(`<div class="sheet-h"><b>${esc(title)}</b><button class="btn sm" data-close>Cancel</button></div>
      <div class="sheet-b"><form id="fn" style="display:flex;gap:8px"><input class="inp" id="fni" maxlength="40" autocomplete="off" value="${esc(value)}" placeholder="Folder name, e.g. ICT concepts" aria-label="Folder name" style="flex:1">
        <button class="btn ac">${esc(cta)}</button></form></div>`, { cls: 'narrow' });
    let out = null;
    $('#fn', body).onsubmit = e => { e.preventDefault(); out = $('#fni', body).value.trim().slice(0, 40); closeLayer(); };
    L.onClose = () => res(out);
    setTimeout(() => { const i = $('#fni', body); i?.focus(); i?.select(); }, 250);
  });
}
export async function addFolder() {
  const name = await askName('New folder', '', 'Create');
  if (!name) return null;
  if (clash(name)) { toast('You already have a folder with that name', { err: true }); return null; }
  cfg.categories.push(name); saveCfg();
  return name;
}
export async function renameFolder(old) {
  const name = await askName('Rename folder', old);
  if (!name || name === old) return null;
  if (clash(name, old)) { toast('You already have a folder with that name', { err: true }); return null; }
  cfg.categories[cfg.categories.indexOf(old)] = name; saveCfg();
  for (const n of S.notes.filter(x => x.kind !== 'week' && x.cat === old)) await saveNote({ ...n, cat: name }, true);
  return name;
}
export async function removeFolder(name, after = () => {}) {
  const i = cfg.categories.indexOf(name), ns = S.notes.filter(x => x.kind !== 'week' && x.cat === name);
  if (i < 0) return;
  cfg.categories.splice(i, 1); saveCfg();
  for (const n of ns) await saveNote({ ...n, cat: '' }, true);
  after();
  toast(`Folder “${name}” deleted${ns.length ? `. ${ns.length} note${ns.length > 1 ? 's' : ''} moved to Unfiled` : ''}`, {
    ms: 6000, action: 'Undo', onAction: async () => {
      if (!cfg.categories.includes(name)) { cfg.categories.splice(Math.min(i, cfg.categories.length), 0, name); saveCfg(); }
      for (const n of ns) await saveNote({ ...S.notes.find(x => x.id === n.id) || n, cat: name }, true);
      after();
    },
  });
}
export async function moveNote(id, folder) {
  const n = S.notes.find(x => x.id === id);
  if (!n || n.cat === folder) return;
  const was = n.cat;
  await saveNote({ ...n, cat: folder }, true);
  toast(`Moved to ${folder || 'Unfiled'}`, { action: 'Undo', onAction: () => saveNote({ ...S.notes.find(x => x.id === id), cat: was }, true) });
}

// ---------- page furniture ----------
// Page colours: the sky (the app's own background), dark tints, two light papers, or any colour. A note's own `bg` beats cfg.noteBg.
const PAGE = [['sky', '', 'Sky'], ['graphite', '#18181c', 'Graphite'], ['ink', '#09090b', 'Ink'], ['midnight', '#0d1424', 'Midnight'], ['navy', '#14203d', 'Navy'], ['slate', '#1c232c', 'Slate'],
  ['forest', '#0f1f19', 'Forest'], ['olive', '#1d2013', 'Olive'], ['espresso', '#211813', 'Espresso'], ['wine', '#250f1b', 'Wine'], ['plum', '#1e1429', 'Plum'], ['sepia', '#efe6d4', 'Sepia'], ['paper', '#f6f5f1', 'Paper']];
const isHex = c => /^#[0-9a-f]{6}$/i.test(c);
const pageKey = n => n.bg || cfg.noteBg || 'sky';
const pageOf = n => { const k = pageKey(n), p = PAGE.find(x => x[0] === k); return p ? p[1] : isHex(k) ? k : ''; };
const isLight = h => { const v = parseInt(h.slice(1), 16); return 0.299 * (v >> 16) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255) > 140; };
const COVERS = [
  'linear-gradient(120deg,#120c2c 0%,#33197a 42%,#7c5cff 72%,#22d3ee 118%)',
  'radial-gradient(ellipse at 28% 130%,#ff7a1a66,transparent 58%),linear-gradient(160deg,#0b0b18,#24123f 60%,#5b1f6e)',
  'radial-gradient(ellipse at 85% -20%,#2fe6a066,transparent 55%),linear-gradient(135deg,#031418,#0b3b44 60%,#0f5c52)',
  'radial-gradient(circle at 80% 30%,#f472b680,transparent 45%),linear-gradient(120deg,#0a0614,#2a0f3a 60%,#4a1450)',
  'radial-gradient(ellipse at 20% 0%,#3d86ff80,transparent 55%),linear-gradient(160deg,#050a1f,#0f2a6b 70%,#1a3f9e)',
  'radial-gradient(ellipse at 50% 150%,#fbbf2470,transparent 60%),linear-gradient(#07070c,#1d1528)',
  'radial-gradient(ellipse at 90% 120%,#ff546888,transparent 55%),linear-gradient(120deg,#12060a,#3d0f1b 60%,#5c1624)',
  'repeating-linear-gradient(115deg,#ffffff07 0 2px,transparent 2px 20px),linear-gradient(140deg,#0d0d12,#1f1f2e)',
];
const TAGC = ['var(--t2)', 'var(--red)', 'var(--amber)', 'var(--green)', 'var(--blue)', 'var(--violet)', 'var(--cyan)', 'var(--pink)'];
const tagC = t => TAGC[[...t.toLowerCase()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % TAGC.length];
const TPL = [
  ['play', '🎯', 'Setup playbook', 'The rules for one setup', `!> 🎯 One setup, written so clearly that someone else could take the same trades from it.
## When it is valid
- Higher-timeframe bias:
- Session and time window:
- Conditions to stay out:
## Entry checklist
- [ ] Liquidity taken
- [ ] Displacement that leaves a fair value gap
- [ ] Entry at the gap, stop and target set before the click
## Risk
- Stop goes:
- Targets:
- Risk per trade:
## Examples
Paste chart screenshots here: a clean win, a loss that followed the rules, and one you should have skipped.`],
  ['concept', '🧠', 'Concept study', 'Learn one idea properly', `!> 🧠 Explain it in your own words. If you can't, you don't own it yet.
## What it is

## Why it works

## How to spot it on a chart

## When it fails

## Check yourself
+ What must be true before this applies?
  Write the answer here, close the toggle, and test yourself next week.`],
  ['mistake', '⚠️', 'Mistake log', 'Turn an error into a rule', `!> ⚠️ Name the mistake, find what set it off, and write the rule that stops it next time.
## What happened

## What I was feeling

## What set it off

## The rule from now on
- [ ] `],
  ['week', '🗓️', 'Week plan', 'Bias, levels and news', `!> 🗓️ Plan the week before it starts, then grade yourself against it on Friday.
## Bias
- Weekly:
- Daily:
## Key levels
| Level | Why it matters |
| --- | --- |
|  |  |
## News to watch
- [ ]
## One thing to focus on
`],
];
const AI_SYS = `You help a futures day trader keep a study notebook. Write in the language of the note. Use only what the note says, never invent facts.
Answer with Markdown made only of these lines: "## " headings, "- " bullets, "1. " numbered items, "- [ ] " to-dos, "+ " toggles (their hidden lines are indented two spaces under them), "> " quotes, "!> emoji text" callouts and plain lines. Inline you may use **bold** and *italic*. No tables, no code, no HTML.`;
const AI = [
  ['sum', 'Summarize', 'A short summary in a callout at the top', 'Summarize the note in two to four sentences the trader can reread before the session. Answer with exactly one callout line that starts with "!> 💡 ".', 'start'],
  ['rules', 'Turn into rules', 'A checklist of the rules this note implies', 'List the concrete rules this note implies, each one checkable after a trade. Start with "## Rules", then at most 8 "- [ ] " lines.', 'end'],
  ['quiz', 'Quiz me', 'Questions with the answers folded away', 'Write 3 to 6 questions that test real understanding of the note. Start with "## Quiz", then each question as a "+ " toggle line with its answer on the next line, indented two spaces.', 'end'],
];
const SCHEMA = { type: 'object', required: ['markdown'], properties: { markdown: { type: 'string', description: 'The Markdown to add to the note' } } };

// ---------- the workspace ----------
const LAST = Symbol('last');
let W = null; // the open workspace
const q = s => W && $(s, W.L.el);
const narrow = () => innerWidth < 900;
const titleOf = w => ($('#nwt', w.L.el)?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120); // still readable while the layer closes
const titleText = () => (W ? titleOf(W) : '');
const worth = n => !!(n.title || notePlain(n.body).trim() || noteImgs(n.body).length || n.icon || n.cover || n.tags?.length);
const closed = () => new Set(JSON.parse(store('notes-closed') || '[]'));
const ico = n => (n.icon ? `<span class="nsb-em">${esc(n.icon)}</span>` : `<span class="nsb-em">${icon('note', 15)}</span>`);

const HTML = () => `<div class="nw" data-sb="${store('notes-sb') === '0' ? 0 : 1}" data-drawer="0">
  <aside class="nsb" aria-label="Notes">
    <div class="nsb-h">${icon('book', 16)}<span>Notes</span><button class="nib" data-w="sb" aria-label="Hide the sidebar" data-tip="Hide sidebar · Ctrl \\">${icon('sidebar', 16)}</button></div>
    <label class="nsb-q">${icon('search', 14)}<input id="nwq" type="search" placeholder="Search notes" autocomplete="off" spellcheck="false" aria-label="Search notes"><kbd>Ctrl P</kbd></label>
    <button class="nsb-r nsb-new" data-w="new">${icon('plus', 15)}<span class="nsb-tt">New note</span><kbd>Ctrl Alt N</kbd></button>
    <nav class="nsb-l" id="nwl"></nav>
    <button class="nsb-r nsb-new" data-w="folder-new">${icon('folder', 15)}<span class="nsb-tt">New folder</span></button>
  </aside>
  <main class="npg">
    <header class="ntop">
      <button class="nib nt-sb" data-w="sb" aria-label="Show the sidebar" data-tip="Sidebar · Ctrl \\">${icon('sidebar', 16)}</button>
      <button class="nib" data-w="back" id="nwbk" aria-label="Back" data-tip="Back · Alt ←" hidden>${icon('left', 16)}</button>
      <div class="ncrumb" id="nwc"></div>
      <span class="saved" id="nwst"></span>
      <button class="npill" data-w="lock" hidden>${icon('lock', 13)} Locked</button>
      <button class="nib" data-w="ai" aria-label="Ask AI about this note" data-tip="Ask AI">${icon('sparkle', 16)}</button>
      <button class="nib" data-w="pin" aria-label="Pin note" data-tip="Pin to the top">${icon('pin', 16)}</button>
      <button class="nib" data-w="more" aria-label="More actions">${icon('more', 16)}</button>
      <button class="nib" data-close aria-label="Close notes" data-tip="Close · Esc">${icon('x', 16)}</button>
    </header>
    <div class="nscroll" id="nwsc">
      <div class="ncov" id="nwcov" hidden><span class="ncov-hint">Drag the picture up or down</span>
        <div class="ncov-b"><button data-w="cover">Change cover</button><button data-w="repos">Reposition</button><button data-w="repos-ok" hidden>Save position</button><button data-w="repos-x" hidden>Cancel</button></div></div>
      <div class="nbody">
        <article class="ndoc">
          <div class="nhead">
            <div class="nhead-add" id="nwadd"><button data-w="add-icon">${icon('smile', 15)} Add icon</button><button data-w="add-cover">${icon('image', 15)} Add cover</button></div>
            <button class="nicon" data-w="icon" id="nwi" aria-label="Change icon" hidden></button>
            <h1 class="ntitle" id="nwt" contenteditable="plaintext-only" spellcheck="true" data-ph="Untitled" role="textbox" aria-label="Title"></h1>
            <div class="nprops" id="nwprops"></div>
          </div>
          <div id="nwe"></div>
          <div class="ntpl" id="nwtpl" hidden><div class="lbl">Or start from a template</div><div class="ntpl-g">${TPL.map(([k, ic, name, hint]) => `<button data-tpl="${k}"><span class="ntpl-i">${ic}</span><b>${esc(name)}</b><small>${esc(hint)}</small></button>`).join('')}</div></div>
          <div class="ntail" data-w="tail" aria-hidden="true"></div>
          <section class="nback" id="nwb" aria-label="Backlinks"></section>
        </article>
        <nav class="ntoc" id="nwtoc" aria-label="On this page"></nav>
      </div>
    </div>
  </main>
</div>`;

// openNote() opens the last note, openNote(id) that note, openNote(null, { title, cat, date }) a new one.
export function openNote(id = LAST, preset = {}) {
  if (W) return show(id, preset);
  const L = pushLayer(HTML(), {
    cls: 'nwl',
    guard: () => !$('.nb-up', L.el) || (toast('One moment, a picture is still saving'), false),
    onClose: () => { const w = W; W = null; clearTimeout(w.timer); save(w); relink(w); w.ed?.destroy(); removeEventListener('keydown', onKey, true); },
  });
  W = { L, el: $('.nw', L.el), n: null, ed: null, saved: false, timer: 0, q: '', trail: [], t0: '', hs: [] };
  wire();
  return show(id, preset);
}

async function show(id, preset = {}, { trail = true } = {}) {
  const w = W;
  if (w.n) { await save(w); await relink(w); }
  if (W !== w) return;
  if (id === LAST) { const l = store('note-last'); id = notes().some(n => n.id === l) ? l : notes().sort(byUpd)[0]?.id ?? null; }
  const ex = id && notes().find(n => n.id === id);
  if (ex && ex.id === w.n?.id) return;
  if (trail && w.n && w.saved) w.trail = [...w.trail.filter(x => x !== w.n.id), w.n.id].slice(-30);
  const cat = preset.cat ?? w.n?.cat ?? cfg.categories[0] ?? '';
  w.n = ex ? { ...ex, tags: [...(ex.tags || [])] } : { id: uid(), kind: 'note', title: (preset.title || '').trim(), body: '', cat: isCat(cat) ? cat : '', tags: [], date: preset.date || '' };
  w.saved = !!ex; w.t0 = w.n.title;
  if (ex) store('note-last', ex.id);
  paint();
  if (!ex && preset.tpl) useTpl(preset.tpl);
  if (!ex && w.n.title) await save(w, true); // made from a link: it should exist so the link works
}

function paint() {
  const n = W.n, t = q('#nwt');
  t.textContent = n.title || '';
  head();
  W.ed?.destroy();
  const host = document.createElement('div'); host.id = 'nwe'; q('#nwe').replaceWith(host);
  W.ed = mountEditor(host, n.body || '', {
    onChange, zone: q('#nwsc'),
    onLink: t => { const x = byTitle(t.trim().toLowerCase()); x ? show(x.id) : show(null, { title: t.trim(), cat: W.n.cat }); },
    notes: () => notes().filter(x => x.id !== W?.n.id && x.title).map(x => ({ title: x.title, icon: x.icon, cat: isCat(x.cat) ? x.cat : '' })),
    hasNote: t => !!byTitle(t.trim().toLowerCase()),
    isTop: () => !!W && topLayer() === W.L,
    onEdgeUp: () => { if (W.n.locked) return false; caretEnd(q('#nwt')); return true; },
  });
  if (n.locked) W.ed.lock(true);
  side(); backlinks(); toc(); tpl(); status();
  q('#nwsc').scrollTop = 0;
  if (!W.saved && !n.title) setTimeout(() => q('#nwt')?.focus(), 80);
}
function head() { // everything above the text that a property change can touch
  const n = W.n, el = W.el;
  el.dataset.wide = n.wide ? 1 : 0; el.dataset.font = n.font || ''; el.dataset.lock = n.locked ? 1 : 0;
  const pg = pageOf(n), main = $('.npg', el); main.style.setProperty('--pbg', pg || 'transparent'); main.dataset.light = pg && isLight(pg) ? 1 : 0;
  q('#nwt').contentEditable = n.locked ? 'false' : 'plaintext-only';
  const ic = q('#nwi'); ic.hidden = !n.icon; ic.textContent = n.icon || '';
  $('[data-w="add-icon"]', el).hidden = !!n.icon; $('[data-w="add-cover"]', el).hidden = !!n.cover; q('#nwadd').hidden = !!(n.icon && n.cover) || !!n.locked;
  const pin = $('[data-w="pin"]', el); pin.classList.toggle('on', !!n.pinned); pin.setAttribute('aria-pressed', !!n.pinned);
  $('[data-w="lock"]', el).hidden = !n.locked;
  W.ed?.lock(!!n.locked);
  cover(); props(); crumb(); tpl();
}
function crumb() {
  const n = W.n, c = isCat(n.cat) ? n.cat : '';
  q('#nwc').innerHTML = `<button data-w="folder" data-tip="Move to another folder"><span class="dotc" style="--c:${c ? catColor(c, cfg.categories) : 'var(--t3)'}"></span>${esc(c || 'Unfiled')}</button>
    <span class="ncrumb-s">/</span><span class="ncrumb-t">${n.icon ? esc(n.icon) + ' ' : ''}${esc(titleText() || 'Untitled')}</span>`;
  q('#nwbk').hidden = !W.trail.length;
}
function status(txt) {
  const s = q('#nwst'); if (!s) return;
  s.classList.toggle('on', txt === 'Saved');
  if (txt && txt !== 'Saved') return (s.textContent = txt);
  const w = W.ed ? wordsOf(W.ed.md()) : 0;
  s.textContent = !W.saved ? 'New note' : `${txt ? 'Saved' : 'Edited ' + relDay(ymd(new Date(W.n.updated || Date.now()))).replace(/^(Today|Yesterday)$/, d => d.toLowerCase())} · ${w} word${w === 1 ? '' : 's'}${w >= 200 ? ` · ${Math.ceil(w / 220)} min read` : ''}`;
}
async function cover() {
  const n = W.n, c = q('#nwcov');
  c.hidden = !n.cover; c.classList.remove('pos');
  if (!n.cover) return;
  c.style.setProperty('--cy', (n.coverY ?? 50) + '%');
  $('[data-w="repos"]', c).hidden = !n.cover.startsWith('img:');
  ['repos-ok', 'repos-x'].forEach(k => ($(`[data-w="${k}"]`, c).hidden = true)); $('[data-w="cover"]', c).hidden = false;
  if (!n.cover.startsWith('img:')) return (c.style.backgroundImage = COVERS[+n.cover.slice(1) - 1] || COVERS[0]);
  const d = await picOf(n.cover.slice(4));
  if (W?.n === n) c.style.backgroundImage = d ? `url("${d}")` : COVERS[0];
}
function props() {
  const n = W.n, c = isCat(n.cat) ? n.cat : '', all = [...new Set(notes().flatMap(x => x.tags || []))].filter(t => !n.tags.includes(t)).sort();
  const when = t => (t ? new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
  q('#nwprops').innerHTML = `
    <div class="nprop"><span class="nprop-k">${icon('folder', 15)} Folder</span><button class="nprop-v" data-w="folder"><span class="dotc" style="--c:${c ? catColor(c, cfg.categories) : 'var(--t3)'}"></span>${esc(c || 'Unfiled')}</button></div>
    <div class="nprop"><span class="nprop-k">${icon('tag', 15)} Tags</span><div class="nprop-v" data-w="tagbox">${n.tags.map(t => `<span class="ntag" style="--c:${tagC(t)}">${esc(t)}<button data-untag="${esc(t)}" aria-label="Remove tag ${esc(t)}">${icon('x', 11, 2.2)}</button></span>`).join('')}
      <input class="ntag-in" id="nwtag" list="nwtags" placeholder="${n.tags.length ? 'Add' : 'Empty'}" maxlength="30" autocomplete="off" aria-label="Add a tag"><datalist id="nwtags">${all.map(t => `<option value="${esc(t)}">`).join('')}</datalist></div></div>
    <div class="nprop"><span class="nprop-k">${icon('calendar', 15)} Trading day</span><div class="nprop-v"><input type="date" id="nwd" required value="${esc(n.date || '')}" aria-label="Linked trading day">
      ${n.date ? `<button class="nprop-go" data-w="day">Open day ${icon('right', 12)}</button>` : ''}</div></div>
    ${W.saved ? `<div class="nprop nprop-t"><span class="nprop-k">${icon('clock', 15)} Edited</span><span class="nprop-v" title="Created ${esc(when(n.created))}">${esc(when(n.updated))}</span></div>` : ''}`;
}
function side() {
  const box = q('#nwl'); if (!box) return;
  const s = W.q.trim().toLowerCase(), all = notes(), cur = W.n?.id, shut = closed();
  const sortT = ns => ns.sort((a, b) => (a.title || 'Untitled').localeCompare(b.title || 'Untitled', undefined, { numeric: true, sensitivity: 'base' }));
  const row = (n, d, sub = '') => `<button class="nsb-r${n.id === cur ? ' on' : ''}" style="--d:${d}" data-nid="${esc(n.id)}" draggable="true">${ico(n)}<span class="nsb-tt">${esc(n.title || 'Untitled')}${sub ? `<small>${sub}</small>` : ''}</span></button>`;
  const fold = (f, ns) => {
    const un = f === UNF, open = !shut.has(f);
    return `<div class="nsb-r nsb-fold" role="button" tabindex="0" data-fold="${esc(f)}" aria-expanded="${open}">
      <span class="nsb-chev">${icon('down', 13, 2)}</span><span class="dotc" style="--c:${un ? 'var(--t3)' : catColor(f, cfg.categories)}"></span><span class="nsb-tt">${esc(un ? 'Unfiled' : f)}</span><span class="nsb-n">${ns.length}</span>
      ${un ? '' : `<span class="nsb-act"><span class="nib sm" role="button" data-fm="${esc(f)}" aria-label="Folder options" title="Rename or delete">${icon('more', 14)}</span><span class="nib sm" role="button" data-fnew="${esc(f)}" aria-label="New note in ${esc(f)}" title="New note here">${icon('plus', 14)}</span></span>`}</div>
      ${open ? sortT(ns).map(n => row(n, 1)).join('') || '<div class="nsb-none" style="--d:1">Nothing inside yet</div>' : ''}`;
  };
  if (s) {
    const snip = n => {
      const p = notePlain(n.body).replace(/\s+/g, ' '), i = p.toLowerCase().indexOf(s);
      if (i < 0) return esc(n.cat || '');
      const a = Math.max(0, i - 24);
      return (a ? '…' : '') + esc(p.slice(a, i)) + '<mark>' + esc(p.slice(i, i + s.length)) + '</mark>' + esc(p.slice(i + s.length, i + s.length + 70));
    };
    const hits = all.map(n => ({ n, k: (n.title || '').toLowerCase().includes(s) ? 2 : `${notePlain(n.body)} ${(n.tags || []).join(' ')}`.toLowerCase().includes(s) ? 1 : 0 }))
      .filter(x => x.k).sort((a, b) => b.k - a.k || byUpd(a.n, b.n)).slice(0, 60);
    box.innerHTML = `<div class="nsb-sec">${hits.length ? `${hits.length} result${hits.length > 1 ? 's' : ''}` : 'No notes match'}</div>` + hits.map(({ n }) => row(n, 0, snip(n))).join('');
    return;
  }
  const pin = all.filter(n => n.pinned);
  box.innerHTML = (pin.length ? '<div class="nsb-sec">Pinned</div>' + sortT(pin).map(n => row(n, 0)).join('') : '')
    + '<div class="nsb-sec">Folders</div>' + cfg.categories.map(f => fold(f, all.filter(n => n.cat === f))).join('')
    + (all.some(n => !isCat(n.cat)) ? fold(UNF, all.filter(n => !isCat(n.cat))) : '');
}
function backlinks() {
  const t = (W.n.title || '').trim().toLowerCase(), box = q('#nwb');
  const bs = t ? notes().filter(x => x.id !== W.n.id && linksIn(x.body).includes(t)).sort(byUpd) : [];
  box.innerHTML = bs.length ? `<div class="nback-h">${icon('link', 14)} Linked from ${bs.length} note${bs.length > 1 ? 's' : ''}</div>` + bs.map(x => {
    const line = x.body.split('\n').find(l => linksIn(l).includes(t)) || '';
    return `<button class="nback-r" data-nid="${esc(x.id)}">${ico(x)}<span class="nback-m"><b>${esc(x.title || 'Untitled')}</b><small>${esc(notePlain(line).trim().slice(0, 160))}</small></span></button>`;
  }).join('') : '';
}
function toc() {
  if (!W?.ed) return;
  W.hs = W.ed.headings();
  q('#nwtoc').innerHTML = W.hs.length > 1 ? '<div class="ntoc-h">On this page</div>' + W.hs.map((h, i) => `<button class="ntoc-r" style="--l:${h.lvl}" data-toc="${i}">${esc(h.text)}</button>`).join('') : '';
  spy();
}
function spy() {
  if (!W?.hs.length) return;
  const top = q('#nwsc').getBoundingClientRect().top + 110;
  let a = 0; W.hs.forEach((h, i) => { if (h.el.isConnected && h.el.getBoundingClientRect().top < top) a = i; });
  $$('.ntoc-r', W.L.el).forEach((b, i) => b.classList.toggle('on', i === a));
}
const tpl = () => { const b = q('#nwtpl'); if (b && W.ed) b.hidden = !W.ed.empty() || !!W.n.locked; };
function caretEnd(el) {
  el.focus(); const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
  const s = getSelection(); s.removeAllRanges(); s.addRange(r);
}

// ---------- saving ----------
function onChange() {
  if (!W) return;
  status('Saving…'); tpl();
  clearTimeout(W.timer); W.timer = setTimeout(() => save(W), 500);
  clearTimeout(W.tt); W.tt = setTimeout(toc, 250);
}
async function save(w, meta = false) {
  if (!w?.n) return;
  clearTimeout(w.timer);
  const n = w.n, body = w.ed.md(), title = titleOf(w), edit = body !== (n.body || '') || title !== (n.title || '');
  if (!edit && !meta) return W === w && status();
  n.body = body; n.title = title;
  if (!w.saved && !worth(n)) return W === w && status();
  const c = { ...n, tags: [...n.tags] };
  try { await saveNote(c, !edit && w.saved); } catch (e) { return toast('Could not save: ' + e.message, { err: true }); }
  n.updated = c.updated; n.created = c.created; w.saved = true;
  if (W !== w || w.n !== n) return;
  store('note-last', n.id);
  status('Saved'); side(); crumb(); backlinks();
  if (!$('#nwprops', w.L.el).contains(document.activeElement)) props();
}
const meta = patch => { Object.assign(W.n, patch); head(); side(); save(W, true); };
async function relink(w) { // a renamed note keeps every [[link]] to it working
  if (!w?.saved) return;
  const t = titleOf(w), old = w.t0; w.t0 = t;
  if (!old || !t || old.toLowerCase() === t.toLowerCase()) return;
  const re = new RegExp(`\\[\\[\\s*${old.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\]\\]`, 'gi');
  const hit = notes().filter(x => x.id !== w.n.id && linksIn(x.body).includes(old.toLowerCase()));
  for (const x of hit) await saveNote({ ...x, body: x.body.replace(re, `[[${t}]]`) }, true);
  if (hit.length) toast(`Updated the links in ${hit.length} note${hit.length > 1 ? 's' : ''}`);
}

// ---------- actions ----------
const pick = (items, r, f) => popMenu(items, r, { onPick: f });
function moveMenu(r) {
  const n = W.n;
  pick([{ sec: 'Move to' }, ...cfg.categories.map(c => ({ k: c, label: c, glyph: `<span class="dotc" style="--c:${catColor(c, cfg.categories)}"></span>`, on: n.cat === c })),
    { k: '', label: 'Unfiled', glyph: '<span class="dotc" style="--c:var(--t3)"></span>', on: !isCat(n.cat) }, { k: '+', label: 'New folder…', glyph: icon('plus', 15) }],
  r, async it => { let c = it.k; if (c === '+') c = await addFolder(); if (c != null && W) meta({ cat: c }); });
}
function folderMenu(f, r) {
  pick([{ k: 'new', label: 'New note here', glyph: icon('plus', 15) }, { k: 'ren', label: 'Rename folder', glyph: icon('edit', 15) }, { k: 'del', label: 'Delete folder', sub: 'Its notes move to Unfiled', glyph: icon('trash', 15), danger: true }], r, async it => {
    if (it.k === 'new') return show(null, { cat: f });
    await save(W);
    const sync = () => { if (!W) return; const s = S.notes.find(x => x.id === W.n.id); if (s) W.n.cat = s.cat; else if (!isCat(W.n.cat)) W.n.cat = ''; head(); side(); };
    if (it.k === 'ren') { const name = await renameFolder(f); if (name && W) { const sh = closed(); if (sh.delete(f)) store('notes-closed', JSON.stringify([...sh, name])); sync(); } }
    else await removeFolder(f, sync);
  });
}
function coverMenu(r) {
  pick([{ sec: 'Covers' }, { grid: COVERS.map((g, i) => ({ k: 'g' + (i + 1), html: `<span class="ncov-sw" style="background:${g}"></span>`, title: 'Cover ' + (i + 1), on: W.n.cover === 'g' + (i + 1) })), cols: 4 },
    { k: 'up', label: 'Upload a picture', glyph: icon('image', 15) }, { k: 'rm', label: 'Remove cover', glyph: icon('trash', 15), danger: true }], r, it => {
    if (it.k === 'rm') return meta({ cover: '' });
    if (it.k !== 'up') return meta({ cover: it.k, coverY: 50 });
    const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
    i.onchange = async () => {
      const f = i.files[0]; if (!f || !W) return;
      try { const d = await compress(f), id = 'ncov-' + uid(); await putImg(id, d); setPic(id, d); if (W) meta({ cover: 'img:' + id, coverY: 50 }); }
      catch (e) { toast(e.message, { err: true }); }
    };
    i.click();
  });
}
function repos(on, keep) {
  const c = q('#nwcov');
  c.classList.toggle('pos', on);
  $('[data-w="cover"]', c).hidden = $('[data-w="repos"]', c).hidden = on;
  $('[data-w="repos-ok"]', c).hidden = $('[data-w="repos-x"]', c).hidden = !on;
  if (on) return;
  if (keep) meta({ coverY: Math.round(parseFloat(c.style.getPropertyValue('--cy')) || 50) }); else cover();
}
function moreMenu(r) {
  const n = W.n, ag = f => `<span class="nm-gl" style="font-family:${f}">Ag</span>`;
  pick([{ sec: 'Page' }, { k: 'wide', label: 'Full width', glyph: icon('columns', 15), on: !!n.wide },
    { k: 'font:', label: 'Default font', glyph: ag('var(--sans)'), on: !n.font }, { k: 'font:serif', label: 'Serif', glyph: ag('Georgia,serif'), on: n.font === 'serif' }, { k: 'font:mono', label: 'Mono', glyph: ag('var(--mono)'), on: n.font === 'mono' },
    { k: 'lock', label: n.locked ? 'Unlock page' : 'Lock page', sub: n.locked ? '' : 'Read it without changing it by accident', glyph: icon(n.locked ? 'unlock' : 'lock', 15) },
    { sec: 'Page colour' }, { grid: [...PAGE.map(([k, v, l]) => ({ k: 'bg', c: k, html: `<span class="nm-sw ${k}" style="background:${v}"></span>`, title: l, on: pageKey(n) === k })),
      ...(isHex(pageKey(n)) ? [{ k: 'bg', c: pageKey(n), html: `<span class="nm-sw" style="background:${pageKey(n)}"></span>`, title: pageKey(n), on: true }] : []),
      { k: 'bg', c: '+', html: '<span class="nm-a nm-any"></span>', title: 'Any colour' }], cols: 7 },
    { k: 'bg-all', label: 'Use this colour on every page', sub: 'Pages you coloured yourself keep their colour', glyph: icon('copy', 15), on: !!cfg.noteBg && pageKey(n) === cfg.noteBg },
    { sec: 'Note' }, { k: 'dup', label: 'Duplicate', glyph: icon('copy', 15) }, { k: 'copy', label: 'Copy as Markdown', glyph: icon('note', 15) },
    { k: 'md', label: 'Download as Markdown', glyph: icon('download', 15) }, { k: 'print', label: 'Print or save as PDF', glyph: icon('print', 15) },
    { k: 'del', label: 'Delete note', glyph: icon('trash', 15), danger: true }], r, it => {
    const k = it.k;
    if (k === 'wide') return meta({ wide: !n.wide });
    if (k === 'bg') return it.c === '+' ? pickColor(pageOf(n) || '#18181c', c => meta({ bg: c })) : meta({ bg: it.c });
    if (k === 'bg-all') { cfg.noteBg = pageKey(n) === 'sky' ? '' : pageKey(n); saveCfg(); meta({ bg: '' }); return toast('Every page now uses this colour'); }
    if (k.startsWith('font:')) return meta({ font: k.slice(5) });
    if (k === 'lock') { meta({ locked: !n.locked }); return toast(n.locked ? 'Locked. Click the Locked button to edit again' : 'Unlocked'); }
    if (k === 'dup') return duplicate();
    if (k === 'copy') return navigator.clipboard.writeText(mdOut()).then(() => toast('Copied as Markdown'));
    if (k === 'md') return downloadMd();
    if (k === 'print') { const t = document.title; document.title = titleText() || 'Note'; W.ed.unpick(); print(); document.title = t; return; }
    if (k === 'del') return remove();
  });
}
const mdOut = () => (titleText() ? `# ${titleText()}\n\n` : '') + W.ed.md();
async function downloadMd() {
  let md = mdOut();
  for (const id of new Set(noteImgs(md))) { const d = await picOf(id); if (d) md = md.split(`(img:${id})`).join(`(${d})`); }
  download(`${(titleText() || 'note').replace(/[\\/:*?"<>|]+/g, '').slice(0, 80)}.md`, md, 'text/markdown');
}
async function duplicate() {
  await save(W);
  const n = W.n; let body = W.ed.md();
  for (const id of new Set(noteImgs(body))) { // copies of the pictures, so drawing on one doesn't change the other
    const r = await getImg(id); if (!r) continue;
    const nid = 'nimg-' + uid(), { id: _, data, ...rest } = r; await putImg(nid, data, rest); // the copy keeps its drawing editable
    body = body.split(`(img:${id})`).join(`(img:${nid})`);
  }
  const c = { ...n, id: uid(), title: `${titleText() || 'Untitled'} (copy)`, body, tags: [...n.tags], pinned: false, created: undefined, updated: undefined };
  await saveNote(c); await show(c.id); toast('Duplicated');
}
async function remove() {
  const w = W, n = w.n;
  if (w.saved) await save(w);
  const undo = w.saved ? await deleteNote(n.id) : null;
  w.saved = false; w.n = null; w.trail = w.trail.filter(x => x !== n.id);
  const next = notes().sort(byUpd)[0];
  await show(next ? next.id : null, {}, { trail: false });
  if (undo) toast('Note deleted', { ms: 6000, action: 'Undo', onAction: async () => { await undo(); if (W) show(n.id); } });
}
async function useTpl(k) {
  const t = TPL.find(x => x[0] === k); if (!t) return;
  W.ed.insert(t[4]);
  if (!W.n.icon) meta({ icon: t[1] });
  tpl(); toc();
  const tt = q('#nwt'); if (!titleText()) tt.focus(); else W.ed.focusStart();
}
async function ai(k) {
  if (!aiKey()) return toast('Add your free Gemini key in Profile to use AI', { action: 'Profile', onAction: openProfile });
  const [, , , ask, where] = AI.find(a => a[0] === k), w = W, md = w.ed.md();
  if (wordsOf(md) < 15) return toast('Write a little more first, then ask again');
  const btn = $('[data-w="ai"]', w.L.el); btn.classList.add('busy'); status('Asking Gemini…');
  try {
    const { data, model } = await askJSON(`${AI_SYS}\n${ask}`, `Title: ${titleText() || 'Untitled'}\n\n${md.replace(IMG_TOKEN, '')}`, SCHEMA);
    const out = String(data?.markdown || '').trim();
    if (W !== w) return;
    if (!out) throw new Error('Gemini sent back nothing. Try again.');
    const added = w.ed.insert(out, where);
    added[0]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast(`Added by ${model}. Ctrl+Z takes it out`);
  } catch (e) { toast(e.message, { err: true }); }
  finally { btn.classList.remove('busy'); if (W === w) status(); }
}
function addTag(v) {
  v = String(v || '').replace(/[,#]/g, '').trim().slice(0, 30);
  const i = q('#nwtag');
  if (!v || W.n.tags.some(x => x.toLowerCase() === v.toLowerCase())) { if (i) i.value = ''; return; }
  meta({ tags: [...W.n.tags, v] });
  q('#nwtag')?.focus();
}
function sbToggle() {
  if (narrow()) return drawer(W.el.dataset.drawer !== '1');
  W.el.dataset.sb = W.el.dataset.sb === '0' ? '1' : '0'; store('notes-sb', W.el.dataset.sb);
}
const drawer = on => { if (W) W.el.dataset.drawer = on ? '1' : '0'; };
function find() { if (narrow()) drawer(true); else if (W.el.dataset.sb === '0') sbToggle(); const i = q('#nwq'); i.focus(); i.select(); }
function back() { const id = W.trail.pop(); if (id && notes().some(n => n.id === id)) show(id, {}, { trail: false }); else crumb(); }

// ---------- events ----------
function wire() {
  const el = W.L.el;
  el.addEventListener('click', onClick);
  el.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'nwt') { if (!t.textContent) t.innerHTML = ''; $('.ncrumb-t', el).textContent = (W.n.icon ? W.n.icon + ' ' : '') + (titleText() || 'Untitled'); return onChange(); }
    if (t.id === 'nwq') { W.q = t.value; side(); }
  });
  el.addEventListener('change', e => { if (e.target.id === 'nwd') meta({ date: e.target.value }); else if (e.target.id === 'nwtag') addTag(e.target.value); });
  el.addEventListener('keydown', e => {
    const t = e.target, k = e.key;
    if (t.id === 'nwt') {
      if (k === 'Enter') { e.preventDefault(); W.ed.focusStart(); }
      else if (k === 'ArrowDown' && getSelection().focusOffset >= t.textContent.length) { e.preventDefault(); W.ed.focusStart(); }
    } else if (t.id === 'nwtag') {
      if ((k === 'Enter' || k === ',' || (k === 'Tab' && t.value)) && !e.isComposing) { e.preventDefault(); addTag(t.value); }
      else if (k === 'Backspace' && !t.value && W.n.tags.length) meta({ tags: W.n.tags.slice(0, -1) }), q('#nwtag')?.focus();
    } else if (t.id === 'nwq' && k === 'Enter') { const r = $('#nwl [data-nid]', el); if (r) { drawer(false); show(r.dataset.nid); } }
    else if (t.matches('[data-fold]') && (k === 'Enter' || k === ' ')) { e.preventDefault(); t.click(); }
  });
  el.addEventListener('focusout', e => { if (e.target.id === 'nwt' && W) relink(W); });
  el.addEventListener('mousedown', e => {
    if (e.button !== 0 || e.target.closest('.nbs')) return;
    W.ed.unpick();
    if (e.target.closest('.nbody') && !e.target.closest('button,input,a,[contenteditable],.nhead,.nback,.ntoc,.ntpl')) W.ed.boxFrom(e);
  });
  // drag a note from the sidebar onto a folder to move it, or into the page to link it
  el.addEventListener('dragstart', e => {
    const r = e.target.closest?.('.nsb [data-nid]'); if (!r) return;
    const n = notes().find(x => x.id === r.dataset.nid);
    e.dataTransfer.setData('text/x-note', n.id); e.dataTransfer.setData('text/x-note-title', n.title || ''); e.dataTransfer.effectAllowed = 'copyMove';
  });
  el.addEventListener('dragover', e => { const f = e.target.closest?.('.nsb [data-fold]'); if (f && e.dataTransfer.types.includes('text/x-note')) { e.preventDefault(); f.classList.add('over'); } });
  el.addEventListener('dragleave', e => e.target.closest?.('[data-fold]')?.classList.remove('over'));
  el.addEventListener('drop', async e => {
    const f = e.target.closest?.('.nsb [data-fold]'); if (!f) return;
    e.preventDefault(); f.classList.remove('over');
    const id = e.dataTransfer.getData('text/x-note'), cat = f.dataset.fold === UNF ? '' : f.dataset.fold;
    if (id === W.n.id) return meta({ cat });
    await moveNote(id, cat); side();
  });
  q('#nwsc').addEventListener('scroll', () => requestAnimationFrame(spy), { passive: true });
  q('#nwcov').addEventListener('pointerdown', e => {
    const c = e.currentTarget; if (!c.classList.contains('pos') || e.target.closest('button')) return;
    e.preventDefault(); c.setPointerCapture(e.pointerId);
    const y0 = e.clientY, c0 = parseFloat(c.style.getPropertyValue('--cy')) || 50, h = c.offsetHeight;
    const mv = ev => c.style.setProperty('--cy', Math.max(0, Math.min(100, c0 - ((ev.clientY - y0) / h) * 100)) + '%');
    c.addEventListener('pointermove', mv); c.addEventListener('pointerup', () => c.removeEventListener('pointermove', mv), { once: true });
  });
  addEventListener('keydown', onKey, true);
}
function onClick(e) {
  const t = e.target, el = W.L.el;
  if (t === W.el && W.el.dataset.drawer === '1') return drawer(false);
  const fm = t.closest('[data-fm]'); if (fm) return folderMenu(fm.dataset.fm, fm.getBoundingClientRect());
  const fn = t.closest('[data-fnew]'); if (fn) { drawer(false); return show(null, { cat: fn.dataset.fnew }); }
  const nid = t.closest('[data-nid]'); if (nid) { drawer(false); return show(nid.dataset.nid); }
  const fold = t.closest('[data-fold]');
  if (fold) { const s = closed(), f = fold.dataset.fold; s.has(f) ? s.delete(f) : s.add(f); store('notes-closed', JSON.stringify([...s])); return side(); }
  const un = t.closest('[data-untag]'); if (un) return meta({ tags: W.n.tags.filter(x => x !== un.dataset.untag) });
  const tp = t.closest('[data-tpl]'); if (tp) return useTpl(tp.dataset.tpl);
  const tc = t.closest('[data-toc]'); if (tc) return W.hs[+tc.dataset.toc]?.el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const w = t.closest('[data-w]'); if (!w || !el.contains(w)) return;
  const r = w.getBoundingClientRect(), n = W.n;
  switch (w.dataset.w) {
    case 'sb': return sbToggle();
    case 'new': drawer(false); return show(null, {});
    case 'folder-new': return addFolder().then(f => f && W && side());
    case 'back': return back();
    case 'folder': return n.locked || moveMenu(r);
    case 'icon': return n.locked || pick([{ grid: EMOJI.map(x => ({ k: x, html: x, title: x, on: x === n.icon })), cols: 10 }, { rm: 1, label: 'Remove icon', glyph: icon('x', 15) }], r, it => meta({ icon: it.rm ? '' : it.k }));
    case 'add-icon': return meta({ icon: EMOJI[(Math.random() * 24) | 0] });
    case 'add-cover': return meta({ cover: 'g' + (1 + ((Math.random() * COVERS.length) | 0)), coverY: 50 });
    case 'cover': return coverMenu(r);
    case 'repos': return repos(true);
    case 'repos-ok': return repos(false, true);
    case 'repos-x': return repos(false);
    case 'tagbox': if (t === w) q('#nwtag')?.focus(); return;
    case 'day': { const d = n.date; return closeLayer().then(() => go('journal/' + d)); }
    case 'pin': meta({ pinned: !n.pinned }); return toast(n.pinned ? 'Pinned to the top' : 'Unpinned');
    case 'lock': return meta({ locked: false });
    case 'ai': return pick([{ sec: 'Ask AI about this note' }, ...AI.map(([k, label, sub]) => ({ k, label, sub, glyph: icon('sparkle', 15) }))], r, it => ai(it.k));
    case 'more': return moreMenu(r);
    case 'tail': return n.locked || W.ed.tail();
  }
}
function onKey(e) { // workspace shortcuts; menus and the editor's own keys go first
  if (!W || topLayer() !== W.L || menuOpen()) return;
  const k = e.key, mod = e.ctrlKey || e.metaKey, t = e.target, stop = () => { e.preventDefault(); e.stopPropagation(); };
  if (mod && k === '\\') { stop(); return sbToggle(); }
  if (mod && !e.shiftKey && !e.altKey && e.code === 'KeyP') { stop(); return find(); }
  if (mod && !e.shiftKey && !e.altKey && e.code === 'KeyS') { stop(); return save(W).then(() => W && status('Saved')); }
  if (mod && e.altKey && e.code === 'KeyN') { stop(); drawer(false); return show(null, {}); }
  if (e.altKey && !mod && k === 'ArrowLeft' && W.trail.length) { stop(); return back(); }
  if (k !== 'Escape' || W.ed.picked() || t.closest?.('.nbs')) return;
  if (W.el.dataset.drawer === '1') { stop(); return drawer(false); }
  if (W.L.el.contains(t) && t.matches?.('input,[contenteditable]:not([contenteditable=false])')) { stop(); t.blur(); }
}
