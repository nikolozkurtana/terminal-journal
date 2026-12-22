// Block editor for notes. Every line is a block (text, headings, lists, to-dos, toggles, quotes, callouts, code,
// tables, pictures, dividers) you can type into, turn into another kind, drag, indent and select, like a modern docs app.
// "/" opens the block menu, "[[" or "@" links a note, Markdown shortcuts work as you type, pictures paste straight in.
// The document is stored as Markdown-like text (mdToBlocks in core.js), so search, links and backups keep working.
import { mdToBlocks, blocksToMd, inlineHtml, NCOL, ncol } from './core.js';
import { getImg, putImg } from './db.js';
import { $, $$, esc, icon, toast, compress, uid } from './ui.js';
import { viewer } from './trade.js';
import { redraw } from './draw.js';

// kind, label, glyph, search words, Ctrl+Alt digit, Markdown shortcut
export const TYPES = [
  ['p', 'Text', 'Aa', 'text paragraph plain', '0', ''],
  ['h1', 'Heading 1', 'H1', 'title big heading', '1', '#'],
  ['h2', 'Heading 2', 'H2', 'subtitle heading', '2', '##'],
  ['h3', 'Heading 3', 'H3', 'small heading', '3', '###'],
  ['todo', 'To-do list', '☑', 'todo checkbox task check', '4', '[]'],
  ['ul', 'Bulleted list', '•', 'bullet list unordered', '5', '-'],
  ['ol', 'Numbered list', '1.', 'numbered ordered list', '6', '1.'],
  ['toggle', 'Toggle list', '▸', 'toggle collapse fold hide dropdown', '7', '+'],
  ['quote', 'Quote', '❝', 'quote citation', '', '>'],
  ['callout', 'Callout', '💡', 'callout note info tip box warning highlight', '', ''],
  ['code', 'Code', '&lt;/&gt;', 'code snippet pine script', '8', '```'],
  ['table', 'Table', '▦', 'table grid columns rows', '', ''],
  ['hr', 'Divider', '—', 'divider line separator hr', '', '---'],
];
const MEDIA = [['img', 'Picture', '🖼', 'image picture photo chart screenshot upload'], ['link', 'Link to note', '↗', 'link note page mention reference'], ['date', 'Today’s date', '📅', 'date today time now']];
const TEXT = new Set(['p', 'h1', 'h2', 'h3', 'todo', 'ul', 'ol', 'toggle', 'quote', 'callout']);
const PH = { p: 'Type / for blocks', h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', todo: 'To-do', ul: 'List', ol: 'List', toggle: 'Toggle', quote: 'Quote', callout: 'Callout' };
export const EMOJI = '💡 ⚠️ 📌 🎯 ✅ ❌ 🔥 🧠 📈 📉 💰 ⏰ 📓 📚 🧭 ⭐ 🚀 🛡️ ⚡ 🔑 🌙 ☀️ 🌌 🪐 🎓 📊 🧩 🔍 ✍️ 🗓️ 🏆 💎 🐂 🐻 🦉 ⚖️ 🎲 🧘 💤 ❗ ❓ ✨ 🔒 📝 📎 🔔 🌊 🏁 🧱 🪙 💵 📍 🍀 👀 💬 🛑 🟢 🔴 🟡 🔵 🟣 ⚪ ⚫'.split(' ');

// ---------- one floating menu at a time (block menus, links, pickers); it gets keys before anything else ----------
let M = null;
export const closeMenu = () => M?.close();
export const menuOpen = () => !!M;
addEventListener('keydown', e => { if (M?.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true); // registered first, so it wins
addEventListener('pointerdown', e => { if (M && !M.el.contains(e.target)) M.close(); }, true);
export function popMenu(items, at, { onPick, onClose, input, value = '', filter, cls = '' } = {}) {
  closeMenu();
  const el = document.createElement('div');
  el.className = 'nmenu ' + cls;
  el.innerHTML = (input ? `<input class="nm-in" placeholder="${esc(input)}" autocomplete="off" spellcheck="false" value="${esc(value)}">` : '') + '<div class="nm-l" role="listbox"></div>';
  document.body.append(el);
  const box = $('.nm-l', el), inp = $('.nm-in', el);
  let picks = [], act = 0, list = items;
  const light = () => $$('[data-i]', box).forEach(b => {
    const on = +b.dataset.i === act; b.classList.toggle('act', on);
    if (on && (b.offsetTop < box.scrollTop || b.offsetTop + b.offsetHeight > box.scrollTop + box.clientHeight)) box.scrollTop = b.offsetTop - box.clientHeight / 2;
  });
  const render = () => {
    picks = [];
    box.innerHTML = list.map(it => it.sec ? `<div class="nm-sec">${esc(it.sec)}</div>`
      : it.grid ? `<div class="nm-grid" style="--cols:${it.cols || 8}">${it.grid.map(g => `<button type="button" class="nm-cell${g.on ? ' on' : ''}" data-i="${picks.push(g) - 1}" title="${esc(g.title || '')}" aria-label="${esc(g.title || g.k || '')}">${g.html}</button>`).join('')}</div>`
      : it.note ? `<div class="nm-note">${esc(it.note)}</div>`
      : `<button type="button" class="nm-it${it.danger ? ' dan' : ''}" data-i="${picks.push(it) - 1}" role="option">${it.glyph != null ? `<span class="nm-g">${it.glyph}</span>` : ''}<span class="nm-t">${esc(it.label)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>${it.hint ? `<kbd>${esc(it.hint)}</kbd>` : ''}${it.on ? `<span class="nm-on">${icon('check', 14, 2.2)}</span>` : ''}</button>`).join('')
      || '<div class="nm-note">No results</div>';
    act = Math.max(0, Math.min(act, picks.length - 1)); light();
  };
  const place = () => {
    const r = typeof at === 'function' ? at() : at, w = el.offsetWidth, h = el.offsetHeight;
    let y = r.bottom + 6;
    if (y + h > innerHeight - 8) y = r.top - h - 6 > 8 ? r.top - h - 6 : Math.max(8, innerHeight - h - 8);
    el.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px'; el.style.top = y + 'px';
  };
  const pick = i => { const it = picks[i]; if (!it) return; h.close(true); onPick?.(it); };
  el.addEventListener('mousedown', e => { if (e.target !== inp) e.preventDefault(); }); // keep the caret and selection where they were
  box.addEventListener('pointermove', e => { const b = e.target.closest('[data-i]'); if (b && +b.dataset.i !== act) { act = +b.dataset.i; light(); } });
  box.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) pick(+b.dataset.i); });
  const h = M = {
    el,
    update(next) { list = next; act = 0; render(); place(); },
    key(e) {
      if (e.isComposing) return false;
      const k = e.key, g = box.querySelector(`[data-i="${act}"]`)?.closest('.nm-grid'), c = g ? +g.style.getPropertyValue('--cols') : 1;
      const mv = d => { if (picks.length) { act = (act + d + picks.length * 9) % picks.length; light(); } return true; };
      if (k === 'Escape') { h.close(); return true; }
      if (k === 'Enter' || (k === 'Tab' && !e.shiftKey)) { if (!picks.length) return false; pick(act); return true; }
      if (k === 'ArrowDown') return mv(c);
      if (k === 'ArrowUp') return mv(-c);
      if (g && (k === 'ArrowRight' || k === 'ArrowLeft')) return mv(k === 'ArrowRight' ? 1 : -1);
      return false;
    },
    close(picked) { if (M !== h) return; M = null; el.remove(); onClose?.(picked); },
  };
  if (inp) { inp.addEventListener('input', () => h.update(filter(inp.value))); setTimeout(() => { inp.focus(); inp.select(); }, 0); }
  render(); place();
  return h;
}

// ---------- colours: the system colour picker, opened from a menu click, plus the last few custom colours ----------
let picker = null;
export function pickColor(value, onPick) {
  picker?.remove();
  const i = picker = Object.assign(document.createElement('input'), { type: 'color', value });
  i.style.cssText = 'position:fixed;left:50%;top:30%;width:1px;height:1px;opacity:0;pointer-events:none';
  document.body.append(i);
  i.addEventListener('change', () => { i.remove(); const r = recentColors().filter(c => c !== i.value); localStorage.setItem('note-colors', JSON.stringify([i.value, ...r].slice(0, 6))); onPick(i.value); });
  try { i.showPicker(); } catch { i.click(); }
}
export const recentColors = () => { try { return JSON.parse(localStorage.getItem('note-colors') || '[]').filter(c => /^#[0-9a-f]{6}$/i.test(c)); } catch { return []; } };

// ---------- pictures: one cache for the editor, the outline and the viewer ----------
const pics = new Map();
export const picOf = async id => { if (!pics.has(id)) pics.set(id, (await getImg(id).catch(() => null))?.data || ''); return pics.get(id); };
export const setPic = (id, d) => pics.set(id, d);

// ---------- inline HTML ⇄ Markdown ----------
const MARK = { B: '**', STRONG: '**', I: '*', EM: '*', S: '~~', STRIKE: '~~', DEL: '~~' };
const around = (m, s) => (s.trim() ? s.match(/^\s*/)[0] + m + s.trim() + m + s.match(/\s*$/)[0] : s);
export function mdOf(node) {
  let s = '';
  for (const c of node.childNodes) {
    if (c.nodeType === 3) { s += c.data.replace(/​/g, '').replace(/ /g, ' '); continue; }
    if (c.nodeType !== 1) continue;
    const t = c.tagName, st = c.getAttribute('style') || '', inner = () => mdOf(c);
    if (t === 'BR') s += '<br>';
    else if (c.classList.contains('nl')) s += `[[${c.dataset.note}]]`;
    else if (t === 'A' && /^https?:\/\//i.test(c.getAttribute('href') || '')) { const x = inner().replace(/[[\]]/g, ''); s += x.trim() ? `[${x}](${c.getAttribute('href').replace(/[()\s]/g, encodeURIComponent)})` : ''; }
    else if (MARK[t] && !(t === 'B' && /font-weight:\s*(normal|400)/.test(st))) s += around(MARK[t], inner());
    else if (t === 'U') s += (x => (x.trim() ? `<u>${x}</u>` : x))(inner());
    else if (t === 'CODE') s += c.textContent.replace(/[`​]/g, '') ? '`' + c.textContent.replace(/[`​]/g, '') + '`' : '';
    else if (t === 'MARK') s += (x => (x.trim() ? `==${c.dataset.c && c.dataset.c !== 'yellow' ? `{${c.dataset.c}}` : ''}${x}==` : x))(inner());
    else if (c.dataset?.tc) s += (x => (x.trim() ? `{${c.dataset.tc}}${x}{/}` : x))(inner());
    else if (t === 'SPAN' && /font-weight:\s*(bold|[6-9]00)/.test(st)) s += around('**', inner());
    else if (t === 'SPAN' && /font-style:\s*italic/.test(st)) s += around('*', inner());
    else if ((t === 'DIV' || t === 'P') && s && !s.endsWith('<br>')) s += '<br>' + inner();
    else s += inner();
  }
  return s;
}
// Pasted HTML (web pages, other note apps, docs) → our Markdown blocks.
const BLOCKY = 'p,div,h1,h2,h3,h4,h5,h6,ul,ol,li,table,pre,blockquote,hr,section,article';
export function htmlToMd(html) {
  const d = new DOMParser().parseFromString(html, 'text/html'), out = [];
  d.querySelectorAll('script,style,meta,link,title,noscript,template').forEach(n => n.remove());
  const line = (ind, s) => { s = s.replace(/^(\s|<br>)+|(\s|<br>)+$/g, ''); if (s) out.push('  '.repeat(ind) + s); };
  const inl = n => { const c = n.cloneNode(true); c.querySelectorAll?.('ul,ol,table,pre,blockquote').forEach(x => x.remove()); return mdOf(c).replace(/[ \t\r\n]+/g, ' ').replace(/ ?<br> ?/g, '<br>'); };
  const walk = (el, ind) => {
    let buf = document.createElement('span');
    const flush = () => { line(ind, inl(buf)); buf = document.createElement('span'); };
    for (const n of [...el.childNodes]) {
      if (n.nodeType === 3 || (n.nodeType === 1 && !n.matches(BLOCKY + ',br') && !n.querySelector(BLOCKY))) { buf.append(n.cloneNode(true)); continue; }
      if (n.nodeType !== 1) continue;
      flush();
      const t = n.tagName;
      if (t === 'BR') continue;
      if (/^H[1-6]$/.test(t)) line(ind, '#'.repeat(Math.min(3, +t[1])) + ' ' + inl(n));
      else if (t === 'UL' || t === 'OL') for (const li of n.children) {
        const cb = li.querySelector('input[type=checkbox]');
        line(ind, (t === 'OL' ? '1. ' : cb ? `- [${cb.checked ? 'x' : ' '}] ` : '- ') + inl(li));
        for (const sub of li.querySelectorAll(':scope > ul, :scope > ol')) walk({ childNodes: [sub] }, ind + 1);
      }
      else if (t === 'BLOCKQUOTE') line(ind, '> ' + inl(n));
      else if (t === 'PRE') out.push('```', n.textContent.replace(/\n+$/, ''), '```');
      else if (t === 'HR') out.push('---');
      else if (t === 'TABLE') [...n.rows].forEach((tr, i) => { line(ind, '| ' + [...tr.cells].map(c => inl(c).replace(/\|/g, '\\|')).join(' | ') + ' |'); if (!i) line(ind, '|' + [...tr.cells].map(() => ' --- ').join('|') + '|'); });
      else if (n.querySelector(BLOCKY)) walk(n, ind);
      else line(ind, inl(n));
    }
    flush();
  };
  walk(d.body, 0);
  return out.join('\n');
}

// ---------- blocks ----------
const GRIP = '<svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden="true"><circle cx="2.5" cy="3" r="1.3"/><circle cx="7.5" cy="3" r="1.3"/><circle cx="2.5" cy="8" r="1.3"/><circle cx="7.5" cy="8" r="1.3"/><circle cx="2.5" cy="13" r="1.3"/><circle cx="7.5" cy="13" r="1.3"/></svg>';
const HD = `<div class="nb-hd" contenteditable="false"><button type="button" class="nb-add" tabindex="-1" aria-label="Add a block below" title="Add below · Alt-click to add above">${icon('plus', 16, 1.8)}</button><button type="button" class="nb-grip" draggable="true" tabindex="-1" aria-label="Drag to move, click for options" title="Drag to move · click for options">${GRIP}</button></div>`;
const el1 = n => (n?.nodeType === 3 ? n.parentElement : n);
const blk = n => el1(n)?.closest?.('.nb');
const indOf = b => +b?.dataset.ind || 0;
const setInd = (b, n) => { b.dataset.ind = n; b.style.setProperty('--ind', n); };
const hasText = x => !!x && !!x.textContent.replace(/[​\s]/g, '');
const sel = () => getSelection();
const order = (a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1);
const unwrap = e => e.replaceWith(...e.childNodes);
const chip = t => `<a class="nl" data-note="${esc(t)}" contenteditable="false">${esc(t)}</a>`;
const roman = n => [[10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']].reduce((s, [v, r]) => { while (n >= v) { s += r; n -= v; } return s; }, '');
const olLabel = (i, d) => (d % 3 === 1 ? String.fromCharCode(97 + ((i - 1) % 26)) : d % 3 === 2 ? roman(i) : i) + '.';
const dateTxt = (d = new Date()) => d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const plainOf = n => { let s = ''; for (const c of n.childNodes) s += c.nodeType === 3 ? c.data : c.tagName === 'BR' ? '\n' : (c.tagName === 'DIV' || c.tagName === 'P' ? (s && !s.endsWith('\n') ? '\n' : '') : '') + plainOf(c); return s; };

function make(o) {
  const b = document.createElement('div'), t = o.t;
  b.className = 'nb'; b.dataset.t = t; setInd(b, o.ind || 0);
  if (TEXT.has(t)) {
    b.innerHTML = HD + '<span class="nb-mk" contenteditable="false"></span><div class="nb-x" contenteditable="true" spellcheck="true"></div>';
    $('.nb-x', b).innerHTML = inlineHtml(o.x || '');
    if (t === 'todo' && o.on) b.dataset.on = '1';
    if (t === 'callout') b.dataset.ic = o.ic || '💡';
    if (t === 'toggle' && o.open) b.dataset.open = '1';
  } else if (t === 'code') {
    b.dataset.lang = o.lang || '';
    b.innerHTML = HD + `<div class="nb-code"><div class="nb-cbar" contenteditable="false"><input class="nb-lang" value="${esc(o.lang || '')}" placeholder="Plain text" maxlength="24" spellcheck="false" aria-label="Language">
      <button type="button" class="nb-copy" tabindex="-1">${icon('copy', 13)} Copy</button></div><pre class="nb-x" contenteditable="plaintext-only" spellcheck="false"></pre></div>`;
    $('.nb-x', b).textContent = o.x || '';
  } else if (t === 'img') {
    b.dataset.img = o.img || ''; b.dataset.w = o.w || 100;
    b.innerHTML = HD + `<figure class="nb-fig"><div class="nb-iw" style="width:${o.w || 100}%"><img alt="" draggable="false"><span class="nb-rs l" aria-hidden="true"></span><span class="nb-rs r" aria-hidden="true"></span>
      <div class="nb-ibar" contenteditable="false"><button type="button" data-im="draw">${icon('pen', 14)} Draw</button><button type="button" data-im="view" aria-label="View full size" title="View full size">${icon('expand', 14)}</button><button type="button" data-im="more" aria-label="More" title="More">${icon('more', 14)}</button></div></div>
      <figcaption class="nb-x nb-cap" contenteditable="true" data-ph="Add a caption"></figcaption></figure>`;
    $('.nb-cap', b).innerHTML = inlineHtml(o.x || '');
  } else if (t === 'table') {
    const rows = o.rows?.length ? o.rows : [['', '', ''], ['', '', '']];
    b.innerHTML = HD + `<div class="nb-tw"><div class="nb-ts"><table><tbody>${rows.map(r => `<tr>${r.map(c => `<td class="nb-cell" contenteditable="true">${inlineHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <button type="button" class="nb-tadd c" data-tb="colEnd" tabindex="-1" aria-label="Add a column" title="Add a column">${icon('plus', 13)}</button><button type="button" class="nb-tadd r" data-tb="rowEnd" tabindex="-1" aria-label="Add a row" title="Add a row">${icon('plus', 13)}</button></div>`;
  } else b.innerHTML = HD + '<div class="nb-hr"><hr></div>';
  deco(b);
  return b;
}
function deco(b) {
  const t = b.dataset.t, mk = $(':scope > .nb-mk', b), x = $(':scope > .nb-x', b);
  if (x) x.dataset.ph = PH[t];
  if (!mk) return;
  mk.innerHTML = t === 'todo' ? `<button type="button" class="nb-chk" role="checkbox" aria-checked="${!!b.dataset.on}" tabindex="-1" aria-label="Done">${icon('check', 12, 2.8)}</button>`
    : t === 'toggle' ? `<button type="button" class="nb-tg" aria-expanded="${!!b.dataset.open}" tabindex="-1" aria-label="Open or close"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2.2 8.8 6 4 9.8z" fill="currentColor"/></svg></button>`
      : t === 'callout' ? `<button type="button" class="nb-ic" tabindex="-1" aria-label="Change icon">${esc(b.dataset.ic || '💡')}</button>` : '';
}
function blockOf(b) {
  const t = b.dataset.t, o = { t, ind: indOf(b) }, x = $('.nb-x', b);
  if (TEXT.has(t)) {
    o.x = mdOf(x).replace(/(<br>)+$/, '');
    if (t === 'todo') o.on = !!b.dataset.on;
    if (t === 'callout') o.ic = b.dataset.ic || '💡';
    if (t === 'toggle') o.open = !!b.dataset.open;
  } else if (t === 'code') { o.x = plainOf(x).replace(/​/g, '').replace(/\n$/, ''); o.lang = b.dataset.lang || ''; }
  else if (t === 'img') { o.img = b.dataset.img; o.w = +b.dataset.w || 100; o.x = mdOf(x).replace(/<br>/g, ' ').trim(); }
  else if (t === 'table') o.rows = $$('tr', b).map(tr => $$('td', tr).map(td => mdOf(td).replace(/\n/g, '<br>').replace(/(<br>)+$/, '')));
  return o;
}

// ---------- caret helpers (a <br> or a note link counts as its length) ----------
function posAt(x, off) {
  let res = null;
  const walk = n => {
    for (const c of n.childNodes) {
      if (res) return;
      if (c.nodeType === 3) { if (off <= c.length) { res = [c, off]; return; } off -= c.length; continue; }
      if (c.nodeType !== 1) continue;
      if (c.tagName !== 'BR' && c.contentEditable !== 'false') { walk(c); continue; }
      const l = c.tagName === 'BR' ? 1 : c.textContent.length, i = [...n.childNodes].indexOf(c);
      if (off === 0) { res = [n, i]; return; }
      if (off <= l) { res = [n, i + 1]; return; }
      off -= l;
    }
  };
  walk(x);
  return res || [x, x.childNodes.length];
}
function caretOff(x) {
  const s = sel(); if (!s.rangeCount || !x?.contains(s.anchorNode)) return -1;
  const a = s.getRangeAt(0), r = document.createRange(); r.selectNodeContents(x); r.setEnd(a.startContainer, a.startOffset);
  const f = r.cloneContents(); return f.textContent.length + f.querySelectorAll('br').length;
}
function setCaret(x, off) { const [n, o] = posAt(x, Math.max(0, off)), r = document.createRange(); r.setStart(n, o); r.collapse(true); const s = sel(); s.removeAllRanges(); s.addRange(r); }
function focusX(x, end) {
  if (!x) return;
  x.focus({ preventScroll: true });
  const r = document.createRange(); r.selectNodeContents(x); r.collapse(!end);
  const s = sel(); s.removeAllRanges(); s.addRange(r);
  x.scrollIntoView({ block: 'nearest' });
}
function edge(x, end) { // caret at the very start / end of x
  const s = sel(); if (!s.rangeCount || !s.isCollapsed || !x.contains(s.anchorNode)) return false;
  const a = s.getRangeAt(0), r = document.createRange(); r.selectNodeContents(x);
  end ? r.setStart(a.endContainer, a.endOffset) : r.setEnd(a.startContainer, a.startOffset);
  const f = r.cloneContents(); return !f.textContent.replace(/​/g, '') && f.querySelectorAll('br').length <= (end ? 1 : 0);
}
function cutTail(x) { const a = sel().getRangeAt(0), r = document.createRange(); r.setStart(a.startContainer, a.startOffset); r.setEnd(x, x.childNodes.length); return r.extractContents(); }
function tidy(x) {
  if (!x) return;
  for (const e of $$('b,i,s,u,code,mark,span,strong,em,strike,del,font,a.xl', x)) if (!e.textContent.replace(/​/g, '') && !e.querySelector('br,.nl')) e.remove();
  if (!hasText(x) && !x.querySelector('.nl')) x.innerHTML = '';
}
function caretRect(x) {
  const s = sel();
  if (s.rangeCount) { const r = s.getRangeAt(0).cloneRange(); r.collapse(true); const rc = r.getClientRects()[0]; if (rc && (rc.width || rc.height)) return rc; }
  return x.getBoundingClientRect();
}
function insertHtml(html) {
  const s = sel(); if (!s.rangeCount) return;
  const r = s.getRangeAt(0); r.deleteContents();
  const t = document.createElement('template'); t.innerHTML = html;
  const last = t.content.lastChild; r.insertNode(t.content);
  if (last) { r.setStartAfter(last); r.collapse(true); s.removeAllRanges(); s.addRange(r); }
}

// ======================================================================
export function mountEditor(root, md0, o = {}) {
  root.classList.add('nbs');
  document.execCommand('styleWithCSS', false, false);
  let hist, hi, pend = 0, locked = false, picked = [], SM = null, drag = null, dropAt = null, lastCell = null, dragSel = null;
  const blocks = () => [...root.children];
  const xOf = b => (b ? $('.nb-x', b) : null);
  const vis = b => b && !b.hidden;
  const next = b => { let n = b.nextElementSibling; while (n?.hidden) n = n.nextElementSibling; return n; };
  const prev = b => { let n = b.previousElementSibling; while (n?.hidden) n = n.previousElementSibling; return n; };
  const group = b => { const g = [b], n0 = indOf(b); for (let n = b.nextElementSibling; n && indOf(n) > n0; n = n.nextElementSibling) g.push(n); return g; };
  const groupEnd = b => group(b).at(-1);
  const groups = bs => [...new Set(bs.flatMap(group))].sort(order);
  const fresh = (t, ind = 0) => make({ t, ind, x: '' });
  const md = () => blocksToMd(blocks().filter(b => b.dataset.t !== 'img' || b.dataset.img).map(blockOf));
  const isTop = () => root.isConnected && o.isTop?.() !== false;

  function load(text) { root.replaceChildren(...mdToBlocks(text).map(make)); if (locked) lock(true); refresh(); pictures(); }
  function pictures() {
    for (const b of $$('.nb[data-t="img"]', root)) {
      const im = $('img', b), id = b.dataset.img;
      if (id && !im.getAttribute('src')) picOf(id).then(d => { if (d) im.src = d; else b.classList.add('nb-miss'); });
    }
  }
  function refresh() {
    const bs = blocks(); let cnt = [], hide = Infinity;
    for (const b of bs) {
      const t = b.dataset.t, n = indOf(b);
      if (n > hide) { b.hidden = true; continue; }
      hide = Infinity; b.hidden = false; cnt.length = n + 1;
      if (t === 'ol') { cnt[n] = (cnt[n] || 0) + 1; $('.nb-mk', b).textContent = olLabel(cnt[n], n); } else cnt[n] = 0;
      if (t === 'ul') $('.nb-mk', b).textContent = '•◦▪'[n % 3];
      if (t === 'toggle') { const nx = b.nextElementSibling; b.classList.toggle('nb-leaf', !nx || indOf(nx) <= n); if (!b.dataset.open) hide = n; }
    }
    root.classList.toggle('nbs-empty', bs.length === 1 && bs[0].dataset.t === 'p' && !hasText(xOf(bs[0])));
    for (const a of $$('.nl', root)) a.classList.toggle('miss', !o.hasNote?.(a.dataset.note));
  }

  // ---------- history: snapshots of the document; typing groups into one step ----------
  const where = () => {
    const s = sel(), b = blk(s.anchorNode); if (!b || !root.contains(b)) return null;
    const x = el1(s.anchorNode).closest('.nb-x'); return { i: blocks().indexOf(b), off: x ? caretOff(x) : 0 };
  };
  const record = () => { clearTimeout(pend); const m = md(); if (m === hist[hi].md) return; hist.splice(hi + 1, hist.length, { md: m, at: where() }); if (hist.length > 300) hist.shift(); hi = hist.length - 1; };
  const changed = now => { refresh(); clearTimeout(pend); if (now) record(); else pend = setTimeout(record, 700); o.onChange?.(); };
  function undo(redo) {
    record();
    const j = hi + (redo ? 1 : -1); if (j < 0 || j >= hist.length) return;
    const at = (redo ? hist[j] : hist[hi]).at, open = blocks().map(b => b.dataset.open);
    hi = j; load(hist[j].md);
    blocks().forEach((b, i) => { if (open[i] && b.dataset.t === 'toggle') { b.dataset.open = '1'; deco(b); } });
    refresh(); closeMenu(); unpick();
    const b = at && blocks()[Math.min(at.i, blocks().length - 1)], x = xOf(b);
    if (x) { x.focus({ preventScroll: true }); setCaret(x, at.off); x.scrollIntoView({ block: 'nearest' }); }
    o.onChange?.();
  }

  // ---------- block selection ----------
  const pick = bs => { unpick(); picked = bs.filter(Boolean); picked.forEach(b => b.classList.add('nb-sel')); };
  const unpick = () => { picked.forEach(b => b.classList.remove('nb-sel')); picked = []; };

  // ---------- block operations ----------
  function turnInto(b, t) {
    const o0 = blockOf(b), x0 = xOf(b), off = x0 && x0.contains(sel().anchorNode) ? caretOff(x0) : -1;
    if (t === 'img') { pickFiles(b); return b; }
    if (o0.t === t) return b;
    record();
    if (t === 'hr' || t === 'table') {
      const nb = make({ t, ind: o0.ind });
      if (TEXT.has(o0.t) && !hasText(x0)) b.replaceWith(nb); else groupEnd(b).after(nb);
      let after = nb.nextElementSibling;
      if (!after || !TEXT.has(after.dataset.t)) { after = fresh('p', o0.ind); nb.after(after); }
      changed(true);
      focusX(t === 'table' ? $('.nb-cell', nb) : xOf(after));
      return nb;
    }
    if (!TEXT.has(o0.t) && o0.t !== 'code') return b;
    if (t === 'code') o0.x = x0.textContent.replace(/​/g, '');
    else if (o0.t === 'code') o0.x = o0.x.replace(/\n/g, '<br>');
    const nb = make({ ...o0, t, open: t === 'toggle' || o0.open }); b.replaceWith(nb); changed(true); // a new toggle opens, so Enter goes inside it
    const nx = xOf(nb); nx.focus({ preventScroll: true });
    off >= 0 ? setCaret(nx, off) : focusX(nx, true);
    return nb;
  }
  function shift(bs, d) {
    const g = groups(bs), top = g[0], p = top.previousElementSibling;
    if (d > 0 && (!p || indOf(top) > indOf(p))) return;
    if (d < 0 && g.every(b => !indOf(b))) return;
    record();
    g.forEach(b => setInd(b, Math.max(0, Math.min(8, indOf(b) + d))));
    changed(true);
  }
  function keepFocus(fn) {
    const x = document.activeElement, off = x && root.contains(x) && x.classList.contains('nb-x') ? caretOff(x) : -1;
    fn();
    if (off >= 0 && x.isConnected) { x.focus({ preventScroll: true }); setCaret(x, off); x.scrollIntoView({ block: 'nearest' }); }
  }
  function moveBy(bs, d) {
    const g = groups(bs), n0 = indOf(g[0]);
    keepFocus(() => {
      if (d < 0) {
        let p = g[0].previousElementSibling; while (p && indOf(p) > n0) p = p.previousElementSibling;
        if (!p) return; record(); const k = indOf(p) - n0; g.forEach(b => setInd(b, indOf(b) + k)); p.before(...g);
      } else {
        const n = g.at(-1).nextElementSibling; if (!n) return;
        record(); const k = Math.min(0, indOf(n) - n0); g.forEach(b => setInd(b, indOf(b) + k)); groupEnd(n).after(...g);
      }
      changed(true);
    });
  }
  function moveTo(bs, at) {
    const g = groups(bs); if (g.includes(at.b)) return;
    record();
    const k = indOf(at.b) - indOf(g[0]); g.forEach(b => setInd(b, Math.max(0, Math.min(8, indOf(b) + k))));
    at.before ? at.b.before(...g) : groupEnd(at.b).after(...g);
    changed(true); pick(bs);
  }
  function copies(bs) { const g = groups(bs), base = indOf(g[0]); return mdToBlocks(blocksToMd(g.map(blockOf))).map(x => make({ ...x, ind: Math.min(8, x.ind + base) })); }
  function dup(bs) { const g = groups(bs), c = copies(bs); record(); g.at(-1).after(...c); changed(true); pictures(); pick(c.filter(x => indOf(x) === indOf(g[0]))); }
  function remove(bs) {
    const g = groups(bs), before = prev(g[0]);
    record(); g.forEach(b => b.remove());
    if (!root.children.length) root.append(fresh('p'));
    unpick(); changed(true);
    const x = xOf(before?.isConnected ? before : blocks()[0]); if (x && TEXT.has(blk(x).dataset.t)) focusX(x, true);
  }
  function enter(b, x) {
    const t = b.dataset.t, n = indOf(b);
    if (t === 'img') { record(); const p = fresh('p', n); b.after(p); changed(true); return focusX(xOf(p)); }
    const empty = !hasText(x);
    if (empty && t !== 'p') return ['ul', 'ol', 'todo', 'toggle'].includes(t) && n > 0 ? shift([b], -1) : turnInto(b, 'p');
    if (empty && n > 0) return shift([b], -1);
    record();
    if (!empty && edge(x, false)) { b.before(fresh(['ul', 'ol', 'todo'].includes(t) ? t : 'p', n)); return changed(true); } // caret at the start: new line above
    sel().getRangeAt(0).deleteContents();
    const tail = cutTail(x), open = t === 'toggle' && b.dataset.open;
    const nb = fresh(['ul', 'ol', 'todo'].includes(t) ? t : t === 'toggle' && !open ? 'toggle' : 'p', open ? n + 1 : n);
    xOf(nb).append(tail); tidy(xOf(nb)); tidy(x);
    (t === 'toggle' && !open ? groupEnd(b) : b).after(nb);
    changed(true); focusX(xOf(nb));
  }
  function backspace(b, x) {
    const t = b.dataset.t;
    if (t === 'img') { if (hasText(x)) return false; x.blur(); pick([b]); return true; }
    if (t === 'code') { if (hasText(x)) return false; turnInto(b, 'p'); return true; }
    if (t !== 'p') { turnInto(b, 'p'); return true; }
    if (indOf(b) > 0) { shift([b], -1); return true; }
    const p = prev(b); if (!p) return false;
    record();
    if (!TEXT.has(p.dataset.t)) { if (!hasText(x)) { b.remove(); changed(true); } else x.blur(); pick([p]); return true; }
    const px = xOf(p); while (px.lastChild?.nodeName === 'BR') px.lastChild.remove();
    const off = px.textContent.length + px.querySelectorAll('br').length;
    px.append(...x.childNodes); b.remove(); tidy(px); changed(true);
    px.focus({ preventScroll: true }); setCaret(px, off);
    return true;
  }
  function del(b, x) {
    const n = next(b); if (!n || !TEXT.has(n.dataset.t) || b.dataset.t === 'img') return false;
    record(); const off = caretOff(x);
    x.append(...xOf(n).childNodes); n.remove(); tidy(x); changed(true); setCaret(x, off);
    return true;
  }
  function plus(b, above) {
    const nb = fresh('p', indOf(b));
    record(); above ? b.before(nb) : groupEnd(b).after(nb); refresh();
    focusX(xOf(nb)); document.execCommand('insertText', false, '/');
  }

  // ---------- pictures ----------
  async function addImages(files, ref, where = 'after') {
    files = files.filter(f => f.type.startsWith('image/')); if (!files.length) return;
    record();
    const n = ref ? indOf(ref) : 0, made = files.map(f => { const b = make({ t: 'img', ind: n, img: '', w: 100 }); b.classList.add('nb-up'); $('img', b).src = URL.createObjectURL(f); return b; });
    if (!ref) root.append(...made);
    else if (where === 'before') ref.before(...made);
    else if (ref.dataset.t === 'p' && !hasText(xOf(ref))) ref.replaceWith(...made);
    else groupEnd(ref).after(...made);
    const last = made.at(-1); if (!last.nextElementSibling) last.after(fresh('p', n));
    refresh(); last.scrollIntoView({ block: 'nearest' });
    for (const [i, f] of files.entries()) {
      const b = made[i], im = $('img', b);
      try { const data = await compress(f), id = 'nimg-' + uid(); await putImg(id, data); pics.set(id, data); URL.revokeObjectURL(im.src); im.src = data; b.dataset.img = id; b.classList.remove('nb-up'); }
      catch (e) { b.remove(); toast(e.message, { err: true }); }
    }
    changed(true);
    const after = last.isConnected && last.nextElementSibling; if (after && after.dataset.t === 'p') focusX(xOf(after));
  }
  function pickFiles(ref, then = fs => addImages(fs, ref)) {
    const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true });
    i.onchange = () => then([...i.files]); i.click();
  }
  const setW = (b, w) => { record(); b.dataset.w = w; $('.nb-iw', b).style.width = w + '%'; changed(true); };
  async function imgAct(b, a, at) {
    const id = b.dataset.img; if (!id) return;
    if (a === 'view') {
      const all = $$('.nb[data-t="img"]', root).filter(x => pics.get(x.dataset.img));
      return viewer(all.map(x => ({ data: pics.get(x.dataset.img), tf: mdOf($('.nb-cap', x)).replace(/<br>/g, ' ') })), Math.max(0, all.indexOf(b)));
    }
    if (a === 'draw') {
      const rec = await getImg(id); if (!rec) return toast('Picture not found', { err: true });
      if (!await redraw(rec)) return;
      const { id: _, data: d, ...rest } = rec; await putImg(id, d, rest);
      pics.set(id, d); $$('.nb[data-t="img"]', root).filter(x => x.dataset.img === id).forEach(x => ($('img', x).src = d));
      o.onChange?.(); return toast(rec.orig ? 'Saved. Click Draw again any time to change it.' : 'Picture back to the original');
    }
    if (a === 'more') return popMenu([
      { k: 'draw', label: 'Draw on picture', glyph: icon('pen', 15) }, { k: 'view', label: 'View full size', glyph: icon('expand', 15) },
      { sec: 'Size' }, { k: 'w40', label: 'Small', glyph: icon('image', 15), on: +b.dataset.w <= 45 }, { k: 'w70', label: 'Medium', glyph: icon('image', 15), on: +b.dataset.w > 45 && +b.dataset.w < 100 }, { k: 'w100', label: 'Full width', glyph: icon('columns', 15), on: +b.dataset.w === 100 },
      { sec: 'Picture' }, { k: 'replace', label: 'Replace', glyph: icon('refresh', 15) }, { k: 'down', label: 'Download', glyph: icon('download', 15) }, { k: 'del', label: 'Delete', glyph: icon('trash', 15), danger: true },
    ], at, { onPick: it => imgAct(b, it.k) });
    if (a.startsWith('w')) return setW(b, +a.slice(1));
    if (a === 'replace') return pickFiles(b, async ([f]) => {
      if (!f) return;
      try { const data = await compress(f), nid = 'nimg-' + uid(); await putImg(nid, data); pics.set(nid, data); record(); b.dataset.img = nid; $('img', b).src = data; b.classList.remove('nb-miss'); changed(true); }
      catch (e) { toast(e.message, { err: true }); }
    });
    if (a === 'down') { const d = pics.get(id); if (d) Object.assign(document.createElement('a'), { href: d, download: `picture-${id.slice(5)}.jpg` }).click(); }
    if (a === 'del') remove([b]);
  }

  // ---------- tables ----------
  function tableAct(b, a) {
    const rows = $$('tr', b), cell = lastCell?.isConnected && b.contains(lastCell) ? lastCell : null, w = rows[0].cells.length;
    const ri = a.endsWith('End') || !cell ? rows.length - 1 : cell.parentNode.rowIndex, ci = a.endsWith('End') || !cell ? w - 1 : cell.cellIndex;
    const td = () => Object.assign(document.createElement('td'), { className: 'nb-cell', contentEditable: locked ? 'false' : 'true' });
    record();
    if (a.startsWith('row')) { const tr = document.createElement('tr'); for (let i = 0; i < w; i++) tr.append(td()); rows[ri].after(tr); changed(true); return focusX(tr.cells[a === 'rowEnd' ? 0 : Math.max(0, ci)]); }
    if (a.startsWith('col')) { rows.forEach(r => r.cells[ci].after(td())); changed(true); return focusX(rows[cell && !a.endsWith('End') ? ri : 0].cells[ci + 1]); }
    if (a === 'delrow' && rows.length > 1) rows[ri].remove();
    if (a === 'delcol' && w > 1) rows.forEach(r => r.cells[ci].remove());
    changed(true);
  }
  function cellKey(e, b, td) {
    const tr = td.parentNode, rows = $$('tr', b), r = tr.rowIndex, c = td.cellIndex, k = e.key;
    const go = (ri, ci, end) => { const cell = rows[ri]?.cells[ci]; if (!cell) return false; e.preventDefault(); focusX(cell, end); return true; };
    if (k === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) return c > 0 ? go(r, c - 1, true) : r > 0 && go(r - 1, tr.cells.length - 1, true);
      if (c < tr.cells.length - 1) return go(r, c + 1);
      if (r < rows.length - 1) return go(r + 1, 0);
      lastCell = td; return tableAct(b, 'rowEnd');
    }
    if (k === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!go(r + 1, c)) { lastCell = td; tableAct(b, 'row'); } return; }
    if ((k === 'ArrowUp' || k === 'ArrowDown') && !e.shiftKey && edgeLine(td, k === 'ArrowDown')) {
      const d = k === 'ArrowDown' ? 1 : -1; if (go(r + d, c)) return;
      if (goto(b, d > 0, caretRect(td).left)) e.preventDefault();
      else if (d > 0) { e.preventDefault(); lineBelow(b); }
    }
  }

  // ---------- moving the caret between blocks ----------
  function edgeLine(x, down) {
    const s = sel(); if (!s.rangeCount) return true;
    const r = s.getRangeAt(0).cloneRange(); r.collapse(!down);
    const rc = [...r.getClientRects()].at(down ? -1 : 0);
    if (!rc || !rc.height) return down ? edge(x, true) : edge(x, false) || !hasText(x);
    const xr = x.getBoundingClientRect(), lh = parseFloat(getComputedStyle(x).lineHeight) || 24;
    return down ? xr.bottom - rc.bottom < lh * 0.7 : rc.top - xr.top < lh * 0.7;
  }
  function lineBelow(b) { const p = fresh('p'); b.after(p); changed(false); focusX(xOf(p)); } // leave a code block or table that ends the page
  function goto(b, down, cx) {
    let n = down ? next(b) : prev(b);
    while (n && !xOf(n) && n.dataset.t !== 'table') n = down ? next(n) : prev(n);
    if (!n) return false;
    let x = xOf(n);
    if (n.dataset.t === 'table') { const rows = $$('tr', n); x = (down ? rows[0] : rows.at(-1)).cells[0]; }
    x.focus({ preventScroll: true }); x.scrollIntoView({ block: 'nearest' });
    const r = x.getBoundingClientRect(), y = down ? r.top + 6 : r.bottom - 6, px = Math.max(r.left + 1, Math.min(cx, r.right - 2));
    let range = null;
    const p = document.caretPositionFromPoint?.(px, y);
    if (p && x.contains(p.offsetNode)) { range = document.createRange(); range.setStart(p.offsetNode, p.offset); }
    else { const c = document.caretRangeFromPoint?.(px, y); if (c && x.contains(c.startContainer)) range = c; }
    if (!range) { focusX(x, !down); return true; }
    range.collapse(true); const s = sel(); s.removeAllRanges(); s.addRange(range);
    return true;
  }
  const prevX = b => { let p = prev(b); while (p && !xOf(p)) p = prev(p); return xOf(p); };
  const nextX = b => { let n = next(b); while (n && !xOf(n)) n = next(n); return xOf(n); };

  // ---------- inline formatting ----------
  function wrapSel(tag, attrs = {}, match = tag, off = false) {
    const s = sel(); if (!s.rangeCount || s.isCollapsed) return;
    const r = s.getRangeAt(0), host = el1(r.commonAncestorContainer).closest('.nb-x,.nb-cell'); if (!host) return;
    const inside = el1(r.commonAncestorContainer).closest(match);
    if (inside && host.contains(inside) && inside !== host) {
      if (off || Object.entries(attrs).every(([k, v]) => inside.getAttribute(k) === v)) return unwrap(inside);
      for (const [k, v] of Object.entries(attrs)) inside.setAttribute(k, v);
      return;
    }
    const f = r.extractContents(); f.querySelectorAll(match).forEach(unwrap);
    if (off) { const last = f.lastChild; r.insertNode(f); if (last) { const nr = document.createRange(); nr.setStart(r.startContainer, r.startOffset); nr.setEndAfter(last); s.removeAllRanges(); s.addRange(nr); } return; }
    const w = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) w.setAttribute(k, v);
    w.append(f); r.insertNode(w);
    const nr = document.createRange(); nr.selectNodeContents(w); s.removeAllRanges(); s.addRange(nr);
  }
  function fmt(k, c) {
    const s = sel(); if (!s.rangeCount) return;
    const x = el1(s.anchorNode)?.closest('.nb-x,.nb-cell'); if (!x || !root.contains(x) || x.tagName === 'PRE' || locked) return;
    record();
    if (['bold', 'italic', 'underline', 'strikeThrough'].includes(k)) document.execCommand(k);
    else if (k === 'code') wrapSel('code');
    else if (k === 'hl') wrapSel('mark', c ? { 'data-c': c, style: '--mk:' + ncol(c) } : {}, 'mark', !c);
    else if (k === 'tc') wrapSel('span', c ? { 'data-tc': c, style: 'color:' + ncol(c) } : {}, 'span[data-tc]', !c);
    tidy(x); changed(true); tbSync();
  }
  function colorMenu(at) {
    const s = sel(), saved = s.rangeCount ? s.getRangeAt(0).cloneRange() : null, all = [...Object.keys(NCOL), ...recentColors()];
    const grid = (k, none, title, a) => ({ grid: [{ k, c: '', html: `<span class="nm-a ${none}">A</span>`, title }, ...all.map(c => ({ k, c, html: a(ncol(c)), title: NCOL[c] ? c[0].toUpperCase() + c.slice(1) : c })),
      { k, c: '+', html: '<span class="nm-a nm-any"></span>', title: 'Any colour' }], cols: 7 });
    popMenu([{ sec: 'Text colour' }, grid('tc', '', 'Default', v => `<span class="nm-a" style="color:${v}">A</span>`),
      { sec: 'Highlight' }, grid('hl', 'nm-none', 'No highlight', v => `<mark class="nm-a" style="--mk:${v}">A</mark>`)],
    at, { onPick: it => (it.c !== '+' ? fmt(it.k, it.c) : pickColor(it.k === 'tc' ? '#ff9f43' : '#fbbf24', c => { if (saved) { s.removeAllRanges(); s.addRange(saved); } fmt(it.k, c); })) });
  }
  function linkPrompt() {
    const s = sel(); if (!s.rangeCount) return;
    const saved = s.getRangeAt(0).cloneRange(), x = el1(saved.startContainer)?.closest('.nb-x,.nb-cell'); if (!x || !root.contains(x)) return;
    const rr = saved.getBoundingClientRect(), at = rr.width ? rr : caretRect(x), text = saved.toString().trim();
    const items = q => {
      const u = q.trim(), url = /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(u);
      return [...(url ? [{ url: /^https?:\/\//i.test(u) ? u : 'https://' + u, label: 'Link to ' + u, glyph: icon('link', 15) }] : []), ...noteItems(q)];
    };
    popMenu(items(text), at, { input: 'Paste a link, or search notes', value: text, filter: items, onPick: it => {
      x.focus({ preventScroll: true }); s.removeAllRanges(); s.addRange(saved); record();
      if (it.url && saved.collapsed) insertHtml(`<a class="xl" href="${esc(it.url)}" target="_blank" rel="noopener noreferrer">${esc(it.url)}</a>&nbsp;`);
      else if (it.url) wrapSel('a', { class: 'xl', href: it.url, target: '_blank', rel: 'noopener noreferrer' }, 'a.xl');
      else insertHtml(chip(it.title) + '&nbsp;');
      tidy(x); changed(true);
    } });
  }

  // ---------- floating toolbar over selected text ----------
  const tb = document.createElement('div');
  tb.className = 'nb-tb'; tb.hidden = true;
  tb.innerHTML = `<button type="button" data-f="turn" class="nb-tb-turn"><span>Text</span>${icon('down', 12)}</button><i></i>
    <button type="button" data-f="bold" aria-label="Bold" title="Bold · Ctrl B"><b>B</b></button><button type="button" data-f="italic" aria-label="Italic" title="Italic · Ctrl I"><i class="nb-tb-i">i</i></button>
    <button type="button" data-f="underline" aria-label="Underline" title="Underline · Ctrl U"><u>U</u></button><button type="button" data-f="strikeThrough" aria-label="Strikethrough" title="Strikethrough · Ctrl Shift S"><s>S</s></button>
    <button type="button" data-f="code" aria-label="Inline code" title="Code · Ctrl E">&lt;/&gt;</button><button type="button" data-f="link" aria-label="Link" title="Link · Ctrl K">${icon('link', 15)}</button><i></i>
    <button type="button" data-f="color" aria-label="Colour" title="Colour and highlight"><span class="nb-tb-a">A</span>${icon('down', 12)}</button>`;
  document.body.append(tb);
  tb.addEventListener('mousedown', e => e.preventDefault());
  tb.addEventListener('click', e => {
    const btn = e.target.closest('[data-f]'); if (!btn) return;
    const f = btn.dataset.f, r = btn.getBoundingClientRect();
    if (f === 'color') return colorMenu(r);
    if (f === 'link') return linkPrompt();
    if (f === 'turn') {
      const b = blk(sel().anchorNode); if (!b) return;
      return popMenu(TYPES.filter(T => TEXT.has(T[0])).map(T => ({ k: T[0], label: T[1], glyph: `<span class="nm-gl">${T[2]}</span>`, on: T[0] === b.dataset.t })), r, { onPick: it => { tb.hidden = true; turnInto(b, it.k); } });
    }
    fmt(f);
  });
  let raf = 0;
  const onSel = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(tbSync); };
  function tbSync() {
    const s = sel();
    if (!isTop() || !s.rangeCount || s.isCollapsed || locked || M) return (tb.hidden = true);
    const a = el1(s.anchorNode)?.closest?.('.nb-x,.nb-cell'), f = el1(s.focusNode)?.closest?.('.nb-x,.nb-cell');
    if (!a || a !== f || !root.contains(a) || a.tagName === 'PRE') return (tb.hidden = true);
    const b = blk(a), turn = $('.nb-tb-turn', tb);
    turn.hidden = !TEXT.has(b.dataset.t); $('span', turn).textContent = TYPES.find(T => T[0] === b.dataset.t)?.[1] || 'Text';
    for (const k of ['bold', 'italic', 'underline', 'strikeThrough']) $(`[data-f="${k}"]`, tb).classList.toggle('on', document.queryCommandState(k));
    $('[data-f="code"]', tb).classList.toggle('on', !!el1(s.anchorNode).closest('code'));
    tb.hidden = false;
    const r = s.getRangeAt(0).getBoundingClientRect(), w = tb.offsetWidth, h = tb.offsetHeight;
    tb.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
    tb.style.top = (r.top - h - 10 < 8 ? r.bottom + 10 : r.top - h - 10) + 'px';
  }
  document.addEventListener('selectionchange', onSel);

  // ---------- "/" block menu, "[[" and "@" note links ----------
  const words = q => q.toLowerCase().split(/\s+/).filter(Boolean);
  function noteItems(q, dates) {
    const ql = q.trim().toLowerCase(), all = (o.notes?.() || []).filter(n => n.title);
    const hits = all.filter(n => n.title.toLowerCase().includes(ql)).sort((a, b) => b.title.toLowerCase().startsWith(ql) - a.title.toLowerCase().startsWith(ql) || a.title.localeCompare(b.title)).slice(0, 8);
    const out = hits.length ? [{ sec: 'Link to a note' }, ...hits.map(n => ({ title: n.title, label: n.title, sub: n.cat || '', glyph: n.icon ? `<span class="nm-em">${esc(n.icon)}</span>` : icon('note', 15) }))] : [];
    if (ql && !all.some(n => n.title.trim().toLowerCase() === ql)) out.push({ title: q.trim().slice(0, 80), label: `New note “${q.trim().slice(0, 60)}”`, glyph: icon('plus', 15) });
    if (dates) {
      const D = [['Today', 0], ['Tomorrow', 1], ['Yesterday', -1]].filter(([l]) => !ql || l.toLowerCase().startsWith(ql));
      if (D.length) out.push({ sec: 'Date' }, ...D.map(([l, d]) => { const t = dateTxt(new Date(Date.now() + d * 864e5)); return { date: t, label: l, sub: t, glyph: icon('calendar', 15) }; }));
    }
    if (!out.length) out.push({ note: ql ? 'No matching notes' : 'Type a note title' });
    return out;
  }
  function smItems(kind, q) {
    if (kind !== 'slash') return noteItems(q, kind === 'at');
    const w = words(q), ok = T => w.every(x => (T[1] + ' ' + T[3]).toLowerCase().includes(x));
    const basic = TYPES.filter(ok).map(T => ({ k: T[0], label: T[1], glyph: `<span class="nm-gl">${T[2]}</span>`, hint: T[5] }));
    const media = MEDIA.filter(ok).map(T => ({ k: T[0], label: T[1], glyph: `<span class="nm-gl">${T[2]}</span>` }));
    return [...(basic.length ? [{ sec: 'Blocks' }, ...basic] : []), ...(media.length ? [{ sec: 'Insert' }, ...media] : [])];
  }
  function openSM(kind, x, node, start) {
    const st = { kind, x, node, start }; SM = st; tb.hidden = true;
    popMenu(smItems(kind, ''), caretRect(x), { cls: 'nm-slash', onPick: it => smPick(it, st), onClose: () => { if (SM === st) SM = null; } });
  }
  function syncSM() {
    if (!SM) return;
    const s = sel(), skip = SM.kind === 'link' ? 2 : 1;
    if (!SM.node.isConnected || s.anchorNode !== SM.node || s.anchorOffset < SM.start + skip) return closeMenu();
    const q = SM.node.data.slice(SM.start + skip, s.anchorOffset);
    if (q.length > 50 || (SM.kind !== 'link' && /\s\s/.test(q))) return closeMenu();
    const items = smItems(SM.kind, q);
    if (SM.kind === 'slash' && !items.length && / $/.test(q)) return closeMenu();
    M?.update(items.length ? items : [{ note: 'No matching blocks' }]);
  }
  function smPick(it, { kind, x, node, start }) {
    if (it.note || !node.isConnected) return;
    const s = sel(), end = s.anchorNode === node ? s.anchorOffset : Math.min(node.length, start + 1), r = document.createRange();
    record();
    r.setStart(node, Math.min(start, node.length)); r.setEnd(node, Math.max(Math.min(end, node.length), Math.min(start, node.length))); r.deleteContents();
    x.focus({ preventScroll: true }); s.removeAllRanges(); s.addRange(r);
    if (kind === 'slash') return slashDo(blk(x), x, it.k);
    insertHtml(it.date ? esc(it.date) + '&nbsp;' : chip(it.title) + '&nbsp;');
    changed(true);
  }
  function slashDo(b, x, k) {
    tidy(x);
    if (k === 'link') { document.execCommand('insertText', false, '['); document.execCommand('insertText', false, '['); return; }
    if (k === 'date') { insertHtml(esc(dateTxt()) + '&nbsp;'); return changed(true); }
    if (k === 'img') return pickFiles(b);
    if (!hasText(x) || k === 'hr' || k === 'table') return turnInto(b, k);
    const nb = make({ t: k, ind: indOf(b), x: '' }); groupEnd(b).after(nb); changed(true); focusX(xOf(nb));
  }

  // ---------- Markdown shortcuts while typing ----------
  const SHORT = { '#': 'h1', '##': 'h2', '###': 'h3', '-': 'ul', '*': 'ul', '•': 'ul', '+': 'toggle', '>': 'quote', '"': 'quote', '[]': 'todo', '[ ]': 'todo', '[x]': 'todo' };
  function autoBlock(b, x, data) {
    const off = caretOff(x), pre = x.textContent.slice(0, off);
    let t = null;
    if (data.endsWith(' ')) { const m = pre.slice(0, -1); t = SHORT[m] || (/^\d{1,3}[.)]$/.test(m) ? 'ol' : null); }
    else if (pre === '```') t = 'code';
    else if (pre === '---') t = 'hr';
    if (!t || (t === b.dataset.t && t !== 'todo')) return false;
    record();
    const [n0, o0] = posAt(x, 0), [n1, o1] = posAt(x, off), r = document.createRange();
    r.setStart(n0, o0); r.setEnd(n1, o1); r.deleteContents(); tidy(x);
    const nb = turnInto(b, t);
    if (t === 'todo' && pre.startsWith('[x]')) { nb.dataset.on = '1'; deco(nb); changed(true); }
    if (t !== 'hr') { const nx = xOf(nb); nx.focus({ preventScroll: true }); setCaret(nx, 0); }
    return true;
  }
  const INL = [[/\*\*([^*\n]+)\*\*$/, 'b', '**'], [/(?:^|[^*\w])\*([^*\s][^*\n]*)\*$/, 'i', '*'], [/~~([^~\n]+)~~$/, 's', '~~'], [/`([^`\n]+)`$/, 'code', '`'], [/==([^=\n]+)==$/, 'mark', '==']];
  function autoInline(data) {
    if (!data || !'*~`='.includes(data)) return;
    const s = sel(), node = s.anchorNode, off = s.anchorOffset;
    if (node?.nodeType !== 3 || el1(node).closest('code')) return;
    const before = node.data.slice(0, off);
    for (const [re, tag, mk] of INL) {
      const m = before.match(re); if (!m || !m[1].trim()) continue;
      const start = off - m[1].length - 2 * mk.length; if (start < 0) continue;
      record();
      const r = document.createRange(); r.setStart(node, start); r.setEnd(node, off); r.deleteContents();
      const w = document.createElement(tag); if (tag === 'mark') w.dataset.c = 'yellow'; w.textContent = m[1];
      const z = document.createTextNode('​'); r.insertNode(z); r.insertNode(w);
      const nr = document.createRange(); nr.setStartAfter(z); nr.collapse(true); s.removeAllRanges(); s.addRange(nr);
      return;
    }
  }

  // ---------- events ----------
  root.addEventListener('input', e => {
    const t = e.target;
    if (t.classList?.contains('nb-lang')) { blk(t).dataset.lang = t.value.trim(); return changed(false); }
    const x = t.closest?.('.nb-x,.nb-cell'), b = blk(t); if (!x || !b) return;
    if (e.inputType === 'insertText' && !e.isComposing && e.data && b.dataset.t !== 'code') { // e.data can be several characters (IME, dictation)
      if (x.matches('.nb-x:not(.nb-cap)') && autoBlock(b, x, e.data)) return;
      autoInline(e.data.slice(-1));
      const s = sel(), node = s.anchorNode, off = s.anchorOffset;
      if (node?.nodeType === 3 && !SM) {
        const T = node.data, from = off - e.data.length, free = p => !p || /\s/.test(T[p - 1]);
        const at = c => { const p = T.lastIndexOf(c, off - c.length); return p >= 0 && p + c.length > from ? p : -1; }; // a trigger typed just now
        let p;
        if ((p = at('[[')) >= 0) openSM('link', x, node, p);
        else if ((p = at('/')) >= 0 && free(p) && x.matches('.nb-x:not(.nb-cap)')) openSM('slash', x, node, p);
        else if ((p = at('@')) >= 0 && free(p)) openSM('at', x, node, p);
      }
      syncSM();
    } else syncSM();
    if (x.innerHTML === '<br>') x.innerHTML = '';
    changed(false);
  });
  root.addEventListener('beforeinput', e => { if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); undo(e.inputType === 'historyRedo'); } });
  root.addEventListener('keyup', e => { if (SM && /^Arrow(Left|Right)$|^Home$|^End$/.test(e.key)) syncSM(); });
  root.addEventListener('keydown', e => {
    if (e.isComposing) return;
    const x = e.target.closest?.('.nb-x,.nb-cell'), b = blk(e.target); if (!x || !b) return;
    const k = e.key, kl = k.toLowerCase(), mod = e.ctrlKey || e.metaKey, t = b.dataset.t;
    if (SM && (k === 'Enter' || k === 'Tab')) closeMenu();
    if (mod && !e.altKey && kl === 'z') { e.preventDefault(); return undo(e.shiftKey); }
    if (mod && !e.altKey && kl === 'y') { e.preventDefault(); return undo(true); }
    if (mod && !e.shiftKey && kl === 'a') { if (sel().toString().length >= x.textContent.length) { e.preventDefault(); x.blur(); sel().removeAllRanges(); pick(blocks().filter(vis)); } return; }
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); x.blur(); sel().removeAllRanges(); return pick([b]); }
    if (locked) return;
    if (mod && e.altKey && /^Digit[0-8]$/.test(e.code)) { e.preventDefault(); const T = TYPES.find(y => y[4] === e.code.slice(5)); return T && (TEXT.has(t) || t === 'code') && turnInto(b, T[0]); }
    if (mod && !e.shiftKey && kl === 'd') { e.preventDefault(); return dup([b]); }
    if (mod && e.shiftKey && (k === 'ArrowUp' || k === 'ArrowDown')) { e.preventDefault(); return moveBy([b], k === 'ArrowDown' ? 1 : -1); }
    if (mod && k === 'Enter') {
      e.preventDefault();
      if (t === 'todo') { record(); b.dataset.on = b.dataset.on ? '' : '1'; deco(b); return changed(true); }
      if (t === 'toggle') { b.dataset.open = b.dataset.open ? '' : '1'; deco(b); return refresh(); }
      if (t === 'code') { const p = fresh('p', indOf(b)); b.after(p); changed(true); return focusX(xOf(p)); }
      return;
    }
    if (mod && t !== 'code') {
      const f = !e.shiftKey && !e.altKey && { b: 'bold', i: 'italic', u: 'underline', e: 'code' }[kl];
      if (f) { e.preventDefault(); return fmt(f); }
      if (e.shiftKey && (kl === 's' || kl === 'x')) { e.preventDefault(); return fmt('strikeThrough'); }
      if (e.shiftKey && kl === 'h') { e.preventDefault(); return fmt('hl', 'yellow'); }
      if (kl === 'k') { e.preventDefault(); e.stopPropagation(); return linkPrompt(); } // not the app's command palette
    }
    if (x.classList.contains('nb-cell')) return cellKey(e, b, x);
    if (k === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (t === 'code') { document.execCommand('insertText', false, '\n'); return; }
      return enter(b, x);
    }
    if (k === 'Enter' && t === 'img') { e.preventDefault(); return; }
    if (k === 'Backspace' && sel().isCollapsed && edge(x, false)) { if (backspace(b, x)) e.preventDefault(); return; }
    if (k === 'Delete' && sel().isCollapsed && edge(x, true) && t !== 'code') { if (del(b, x)) e.preventDefault(); return; }
    if (k === 'Tab') { e.preventDefault(); if (t === 'code') return document.execCommand('insertText', false, '  '); return shift([b], e.shiftKey ? -1 : 1); }
    if ((k === 'ArrowUp' || k === 'ArrowDown') && !e.shiftKey && !mod && !e.altKey && sel().isCollapsed && edgeLine(x, k === 'ArrowDown')) {
      if (goto(b, k === 'ArrowDown', caretRect(x).left) || (k === 'ArrowUp' && o.onEdgeUp?.())) e.preventDefault();
      else if (k === 'ArrowDown' && t === 'code') { e.preventDefault(); lineBelow(b); }
      return;
    }
    if (k === 'ArrowLeft' && !e.shiftKey && !mod && edge(x, false)) { const p = prevX(b); if (p) { e.preventDefault(); focusX(p, true); } else if (o.onEdgeUp?.()) e.preventDefault(); return; }
    if (k === 'ArrowRight' && !e.shiftKey && !mod && edge(x, true)) { const n = nextX(b); if (n) { e.preventDefault(); focusX(n); } }
  });
  // keys while whole blocks are selected (nothing has the caret)
  function onKey(e) {
    if (!isTop() || M) return;
    const tg = e.target, typing = tg.closest?.('input,textarea,select') || tg.isContentEditable;
    const k = e.key, kl = k.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (!picked.length) { if (!typing && mod && (kl === 'z' || kl === 'y')) { stop(); undo(kl === 'y' || e.shiftKey); } return; }
    if (typing) return;
    const bs = blocks().filter(vis), ord = picked.slice().sort(order);
    if (k === 'Escape') { stop(); return unpick(); }
    if (locked && !(mod && kl === 'c') && k !== 'ArrowUp' && k !== 'ArrowDown') return;
    if (k === 'Backspace' || k === 'Delete') { stop(); return remove(picked); }
    if (mod && (kl === 'c' || kl === 'x')) { stop(); navigator.clipboard?.writeText(blocksToMd(groups(picked).map(blockOf))).then(() => toast(kl === 'x' ? 'Cut' : 'Copied')); if (kl === 'x') remove(picked); return; }
    if (mod && kl === 'd') { stop(); return dup(picked); }
    if (mod && kl === 'a') { stop(); return pick(bs); }
    if (mod && (kl === 'z' || kl === 'y')) { stop(); return undo(kl === 'y' || e.shiftKey); }
    if (mod && e.shiftKey && (k === 'ArrowUp' || k === 'ArrowDown')) { stop(); moveBy(ord, k === 'ArrowDown' ? 1 : -1); return pick(ord); }
    if (k === 'ArrowUp' || k === 'ArrowDown') {
      stop(); const d = k === 'ArrowDown' ? 1 : -1, n = bs[bs.indexOf(d > 0 ? ord.at(-1) : ord[0]) + d];
      if (n) pick(e.shiftKey ? [...ord, n] : [n]); n?.scrollIntoView({ block: 'nearest' }); return;
    }
    if (k === 'Tab') { stop(); return shift(ord, e.shiftKey ? -1 : 1); }
    if (k === 'Enter') { stop(); const b = ord.at(-1), x = xOf(b) || $('.nb-cell', b); unpick(); if (x) focusX(x, true); }
  }
  addEventListener('keydown', onKey, true);

  root.addEventListener('paste', e => {
    const x = e.target.closest?.('.nb-x,.nb-cell'), b = blk(e.target); if (!x || !b || locked) return;
    const cd = e.clipboardData, files = [...(cd?.files || [])].filter(f => f.type.startsWith('image/'));
    e.preventDefault();
    if (files.length) return addImages(files, b);
    const text = cd.getData('text/plain'), html = cd.getData('text/html');
    record();
    if (b.dataset.t === 'code') { document.execCommand('insertText', false, text); return; }
    if (x.classList.contains('nb-cell') || x.classList.contains('nb-cap')) { insertHtml(esc(text.replace(/\s*\n\s*/g, ' '))); tidy(x); return changed(true); }
    const url = text.trim();
    if (/^https?:\/\/\S+$/i.test(url)) {
      if (!sel().isCollapsed) wrapSel('a', { class: 'xl', href: url, target: '_blank', rel: 'noopener noreferrer' }, 'a.xl');
      else insertHtml(`<a class="xl" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(url)}</a>&nbsp;`);
      return changed(true);
    }
    const bs = mdToBlocks(html && /<(p|div|h\d|li|br|table|b|strong|i|em|a|span)\b/i.test(html) ? htmlToMd(html) : text.replace(/\t/g, '  '));
    if (bs.length === 1 && bs[0].t === 'p') { insertHtml(inlineHtml(bs[0].x)); tidy(x); return changed(true); }
    sel().getRangeAt(0).deleteContents();
    const tail = cutTail(x), n0 = indOf(b);
    let rest = bs;
    if (bs[0].t === 'p' && hasText(x)) { x.insertAdjacentHTML('beforeend', inlineHtml(bs[0].x)); rest = bs.slice(1); }
    const made = rest.map(y => make({ ...y, ind: Math.min(8, y.ind + n0) }));
    if (!hasText(x) && b.dataset.t === 'p' && made.length) b.replaceWith(...made); else groupEnd(b).after(...made);
    const last = made.at(-1) || b;
    let lx = xOf(last), off = -1;
    if (tail.textContent || tail.querySelector?.('.nl')) {
      if (lx && TEXT.has(last.dataset.t)) { tidy(lx); off = lx.textContent.length + lx.querySelectorAll('br').length; lx.append(tail); }
      else { const p = fresh('p', indOf(last)); xOf(p).append(tail); last.after(p); lx = xOf(p); off = 0; }
    }
    refresh(); pictures(); changed(true);
    if (lx) { lx.focus({ preventScroll: true }); off >= 0 ? setCaret(lx, off) : focusX(lx, true); lx.scrollIntoView({ block: 'nearest' }); }
  });

  root.addEventListener('focusin', e => { if (picked.length) unpick(); if (e.target.classList?.contains('nb-cell')) lastCell = e.target; });
  root.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    if (!e.target.closest('.nb-grip,.nb-add')) unpick();
    const b = blk(e.target); dragSel = b && e.target.closest('.nb-x,.nb-cell') ? { from: b, on: false } : null;
  });
  const blockAtY = y => { const bs = blocks().filter(vis); return bs.find(b => y <= b.getBoundingClientRect().bottom) || bs.at(-1); };
  const onMove = e => { // dragging a text selection out of its block selects whole blocks
    if (!dragSel || !(e.buttons & 1)) return;
    const over = blockAtY(e.clientY); if (!over || (over === dragSel.from && !dragSel.on)) return;
    if (!dragSel.on) { dragSel.on = true; document.activeElement?.blur(); }
    sel().removeAllRanges();
    const bs = blocks(), i = bs.indexOf(dragSel.from), j = bs.indexOf(over);
    pick(bs.slice(Math.min(i, j), Math.max(i, j) + 1).filter(vis));
  };
  const onUp = () => { dragSel = null; };
  addEventListener('mousemove', onMove); addEventListener('mouseup', onUp);
  function boxFrom(e) { // press in the page margin and drag: selects the blocks you sweep over
    const y0 = e.clientY; let moved = false;
    const mv = ev => {
      if (!moved && Math.abs(ev.clientY - y0) < 6) return;
      moved = true; ev.preventDefault(); sel().removeAllRanges();
      const a = Math.min(y0, ev.clientY), z = Math.max(y0, ev.clientY);
      pick(blocks().filter(b => { if (!vis(b)) return false; const r = b.getBoundingClientRect(); return r.bottom > a && r.top < z; }));
    };
    const up = () => { removeEventListener('mousemove', mv); removeEventListener('mouseup', up); };
    addEventListener('mousemove', mv); addEventListener('mouseup', up);
  }

  root.addEventListener('click', e => {
    const t = e.target, b = blk(t); if (!b || !root.contains(b)) return;
    const nl = t.closest('.nl'); if (nl) { e.preventDefault(); return o.onLink?.(nl.dataset.note); }
    const xl = t.closest('a.xl'); if (xl) { e.preventDefault(); return window.open(xl.href, '_blank', 'noopener'); }
    if (t.closest('.nb-chk')) { record(); b.dataset.on = b.dataset.on ? '' : '1'; deco(b); return changed(true); }
    if (t.closest('.nb-tg')) {
      b.dataset.open = b.dataset.open ? '' : '1'; deco(b); refresh();
      if (b.dataset.open && b.classList.contains('nb-leaf') && !locked) { const c = fresh('p', indOf(b) + 1); b.after(c); refresh(); focusX(xOf(c)); }
      return;
    }
    if (t.closest('.nb-copy')) return navigator.clipboard?.writeText(plainOf($('pre', b))).then(() => toast('Code copied'));
    const im = t.closest('[data-im]'); if (im) return imgAct(b, im.dataset.im, im.getBoundingClientRect());
    if (t.closest('.nb-iw img') || t.closest('.nb-hr')) { document.activeElement?.blur(); return pick([b]); }
    if (locked) return;
    if (t.closest('.nb-ic')) return popMenu([{ grid: EMOJI.map(y => ({ k: y, html: y, title: y })), cols: 10 }], t.getBoundingClientRect(), { onPick: it => { record(); b.dataset.ic = it.k; deco(b); changed(true); } });
    if (t.closest('.nb-add')) return plus(b, e.altKey);
    if (t.closest('.nb-grip')) {
      if (e.shiftKey && picked.length) { const bs = blocks(), i = bs.indexOf(picked[0]), j = bs.indexOf(b); return pick(bs.slice(Math.min(i, j), Math.max(i, j) + 1).filter(vis)); }
      return blockMenu(b, t.closest('.nb-grip').getBoundingClientRect());
    }
    const ta = t.closest('[data-tb]'); if (ta) return tableAct(b, ta.dataset.tb);
  });
  root.addEventListener('dblclick', e => { if (e.target.closest('.nb-iw img')) imgAct(blk(e.target), 'view'); });
  root.addEventListener('pointerdown', e => { // resize a picture from its side handles
    const h = e.target.closest('.nb-rs'); if (!h || locked) return;
    e.preventDefault(); e.stopPropagation();
    const b = blk(h), iw = $('.nb-iw', b), W = $('.nb-fig', b).clientWidth || 1, x0 = e.clientX, w0 = iw.getBoundingClientRect().width, dir = h.classList.contains('l') ? -1 : 1;
    record(); h.setPointerCapture(e.pointerId); b.classList.add('nb-sizing');
    const mv = ev => { const w = Math.max(20, Math.min(100, ((w0 + 2 * dir * (ev.clientX - x0)) / W) * 100)); iw.style.width = w + '%'; b.dataset.w = Math.round(w); };
    const up = () => { h.removeEventListener('pointermove', mv); h.removeEventListener('pointerup', up); b.classList.remove('nb-sizing'); changed(true); };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up);
  });

  function blockMenu(b, at) {
    if (!picked.includes(b)) pick([b]);
    const bs = picked.slice().sort(order), one = bs.length === 1, t = b.dataset.t, items = [];
    if (bs.every(x => TEXT.has(x.dataset.t) || x.dataset.t === 'code')) items.push({ sec: 'Turn into' }, { grid: TYPES.filter(T => TEXT.has(T[0]) || T[0] === 'code').map(T => ({ k: 'turn', to: T[0], html: `<span class="nm-gl">${T[2]}</span>`, title: T[1], on: one && T[0] === t })), cols: 6 });
    if (one && t === 'img') items.push({ sec: 'Picture' }, { k: 'draw', label: 'Draw on picture', glyph: icon('pen', 15) }, { k: 'view', label: 'View full size', glyph: icon('expand', 15) }, { k: 'replace', label: 'Replace', glyph: icon('refresh', 15) }, { k: 'down', label: 'Download', glyph: icon('download', 15) });
    if (one && t === 'table') items.push({ sec: 'Table' }, { k: 'row', label: 'Add row below', glyph: icon('plus', 15) }, { k: 'col', label: 'Add column right', glyph: icon('plus', 15) }, { k: 'delrow', label: 'Delete row', glyph: icon('x', 15) }, { k: 'delcol', label: 'Delete column', glyph: icon('x', 15) });
    if (one && t === 'callout') items.push({ k: 'icon', label: 'Change icon', glyph: icon('smile', 15) });
    items.push({ sec: one ? TYPES.concat([['img', 'Picture']]).find(T => T[0] === t)?.[1] || 'Block' : `${bs.length} blocks` },
      { k: 'dup', label: 'Duplicate', glyph: icon('copy', 15), hint: 'Ctrl D' }, { k: 'up', label: 'Move up', glyph: icon('up', 15), hint: 'Ctrl ⇧ ↑' }, { k: 'down', label: 'Move down', glyph: icon('down', 15), hint: 'Ctrl ⇧ ↓' },
      { k: 'copy', label: 'Copy as text', glyph: icon('note', 15) }, { k: 'del', label: 'Delete', glyph: icon('trash', 15), hint: 'Del', danger: true });
    popMenu(items, at, { onPick: it => {
      if (it.k === 'turn') { bs.filter(x => x.isConnected).forEach(x => turnInto(x, it.to)); return unpick(); }
      if (['draw', 'view', 'replace', 'down'].includes(it.k) && t === 'img') { unpick(); return imgAct(b, it.k); }
      if (['row', 'col', 'delrow', 'delcol'].includes(it.k)) { unpick(); return tableAct(b, it.k); }
      if (it.k === 'icon') return $('.nb-ic', b)?.click();
      if (it.k === 'dup') return dup(bs);
      if (it.k === 'up' || it.k === 'down') { moveBy(bs, it.k === 'down' ? 1 : -1); return pick(bs); }
      if (it.k === 'copy') { navigator.clipboard?.writeText(blocksToMd(groups(bs).map(blockOf))).then(() => toast('Copied')); return; }
      if (it.k === 'del') return remove(bs);
    } });
  }

  // ---------- drag blocks, drop pictures or notes ----------
  const line = document.createElement('div'); line.className = 'nb-drop'; line.hidden = true; document.body.append(line);
  const zone = o.zone || root;
  root.addEventListener('dragstart', e => {
    const g = e.target.closest?.('.nb-grip'); if (!g) return;
    const b = blk(g); drag = picked.includes(b) ? picked.slice().sort(order) : [b];
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-nb', '1');
    try { e.dataTransfer.setDragImage(b, 30, 14); } catch { /* some browsers refuse a custom image */ }
    closeMenu(); requestAnimationFrame(() => groups(drag || []).forEach(y => y.classList.add('nb-ghost')));
  });
  const endDrag = () => { drag = null; dropAt = null; line.hidden = true; $$('.nb-ghost', root).forEach(y => y.classList.remove('nb-ghost')); };
  root.addEventListener('dragend', endDrag);
  const gone = new AbortController(), sig = { signal: gone.signal }; // the zone outlives this editor
  zone.addEventListener('dragover', e => {
    const ty = [...e.dataTransfer.types];
    if (locked || !(drag || ty.includes('Files') || ty.includes('text/x-note'))) return;
    e.preventDefault(); e.dataTransfer.dropEffect = drag ? 'move' : 'copy';
    const t = blockAtY(e.clientY); if (!t) return;
    const r = t.getBoundingClientRect(), before = e.clientY < r.top + r.height / 2, lx = (xOf(t) || $('.nb-fig,.nb-tw,.nb-hr,.nb-code', t) || t).getBoundingClientRect().left;
    dropAt = { b: t, before };
    Object.assign(line.style, { left: lx + 'px', width: Math.max(40, root.getBoundingClientRect().right - lx) + 'px', top: (before ? r.top : r.bottom) - 1.5 + 'px' });
    line.hidden = false;
  }, sig);
  zone.addEventListener('dragleave', e => { if (!zone.contains(e.relatedTarget)) line.hidden = true; }, sig);
  zone.addEventListener('drop', e => {
    const at = dropAt, ty = [...e.dataTransfer.types];
    line.hidden = true;
    if (drag) { e.preventDefault(); const d = drag; endDrag(); if (at) moveTo(d, at); return; }
    if (ty.includes('Files')) { e.preventDefault(); const fs = [...e.dataTransfer.files]; return at ? addImages(fs, at.b, at.before ? 'before' : 'after') : addImages(fs, null); }
    if (ty.includes('text/x-note')) {
      e.preventDefault(); const title = e.dataTransfer.getData('text/x-note-title'); if (!title) return;
      record(); const nb = make({ t: 'p', ind: at ? indOf(at.b) : 0, x: `[[${title}]]` });
      if (!at) root.append(nb); else if (at.before) at.b.before(nb); else groupEnd(at.b).after(nb);
      changed(true);
    }
  }, sig);

  function lock(v) {
    locked = v; root.classList.toggle('nbs-lock', v); tb.hidden = true;
    for (const x of $$('.nb-x,.nb-cell', root)) x.contentEditable = v ? 'false' : x.tagName === 'PRE' ? 'plaintext-only' : 'true';
    for (const i of $$('.nb-lang', root)) i.disabled = v;
  }

  load(md0);
  hist = [{ md: md(), at: null }]; hi = 0;
  return {
    md,
    focusStart() { const x = $('.nb-x,.nb-cell', root); if (x) focusX(x); },
    tail() { // a click under the last block: continue on an empty line there
      const l = blocks().at(-1);
      if (l?.dataset.t === 'p' && !hasText(xOf(l)) && !indOf(l)) return focusX(xOf(l));
      const p = fresh('p'); root.append(p); changed(false); focusX(xOf(p));
    },
    insert(text, where = 'end') { // Markdown from a template or the AI
      record();
      const bs = mdToBlocks(text).map(make), all = blocks(), only = all.length === 1 && all[0].dataset.t === 'p' && !hasText(xOf(all[0]));
      if (only) all[0].replaceWith(...bs); else if (where === 'start') root.prepend(...bs); else root.append(...bs);
      changed(true); pictures();
      return bs;
    },
    headings: () => blocks().filter(b => vis(b) && /^h[123]$/.test(b.dataset.t) && hasText(xOf(b))).map(b => ({ el: b, lvl: +b.dataset.t[1], text: xOf(b).textContent.replace(/​/g, '').trim() })),
    addFiles: fs => addImages(fs, blocks().at(-1)),
    empty: () => root.classList.contains('nbs-empty'),
    picked: () => picked.length,
    lock, boxFrom, unpick, undo, refresh,
    destroy() {
      closeMenu(); tb.remove(); line.remove(); clearTimeout(pend); gone.abort();
      document.removeEventListener('selectionchange', onSel); removeEventListener('keydown', onKey, true);
      removeEventListener('mousemove', onMove); removeEventListener('mouseup', onUp);
    },
  };
}
