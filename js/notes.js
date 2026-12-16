// Note editor: title, folder, tags, pin, and the note itself, read or written. Pictures are pasted, dropped or picked
// and sit in the text where the cursor was. [[Wiki links]] join notes. Autosaves. Also the folder actions the Study room uses.
import { linksIn, noteImgs, IMG_TOKEN } from './core.js';
import { S, cfg, saveCfg, saveNote, deleteNote, getImg, putImg } from './db.js';
import { $, $$, esc, icon, sheet, closeLayer, toast, chips, chipVals, uid, relDay, compress } from './ui.js';
import { catColor } from './parts.js';
import { viewer } from './trade.js';

const byTitle = t => S.notes.find(n => n.kind !== 'week' && (n.title || '').trim().toLowerCase() === t);
const words = s => (String(s || '').replace(IMG_TOKEN, '').match(/\S+/g) || []).length;

// ---------- folders (a note's `cat`; the list is cfg.categories) ----------
const clash = (name, except = '') => cfg.categories.some(c => c !== except && c.toLowerCase() === name.toLowerCase());
export function askName(title, value = '', cta = 'Save') {
  return new Promise(res => {
    const { L, body } = sheet(`<div class="sheet-h"><b>${esc(title)}</b><button class="btn sm" data-close>Cancel</button></div>
      <div class="sheet-b"><form id="fn" style="display:flex;gap:8px"><input class="inp" id="fni" maxlength="40" autocomplete="off" value="${esc(value)}" placeholder="Folder name, e.g. ICT concepts" aria-label="Folder name" style="flex:1">
        <button class="btn ac">${esc(cta)}</button></form></div>`);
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
      for (const n of ns) await saveNote({ ...n }, true);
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

// ---------- reading: a small, safe Markdown (everything escaped first) ----------
const inl = s => esc(s)
  .replace(IMG_TOKEN, (m, id) => `<img data-nimg="${id}" alt="Picture" draggable="false">`)
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/\[\[([^\]\n]{1,80})\]\]/g, (m, t) => `<a href="#" class="wl" data-wl="${t}">${t}</a>`);
export function renderNote(body) {
  const out = [];
  let list = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of String(body || '').split('\n')) {
    const t = raw.trim(), ind = Math.min(6, Math.floor((raw.match(/^\s*/)[0].replace(/\t/g, '  ').length) / 2));
    let m;
    if ((m = t.match(/^(#{1,3})\s+(.+)/))) { close(); out.push(`<h${m[1].length + 2}>${inl(m[2])}</h${m[1].length + 2}>`); }
    else if ((m = t.match(/^(?:[-*•]|(\d+)[.)])\s+(.*)/))) {
      const tag = m[1] ? 'ol' : 'ul';
      if (list !== tag) { close(); out.push(`<${tag}>`); list = tag; }
      out.push(`<li${ind ? ` style="margin-left:${ind * 18}px"` : ''}${m[1] ? ` value="${+m[1]}"` : ''}>${inl(m[2])}</li>`);
    } else {
      close();
      if (/^(_{3,}|-{3,})$/.test(t)) out.push('<hr>');
      else if (/^>\s?/.test(t)) out.push(`<blockquote>${inl(t.replace(/^>\s?/, ''))}</blockquote>`);
      else if (!t) out.push('<div class="gap"></div>');
      else out.push(`<p>${inl(t)}</p>`);
    }
  }
  close();
  return out.join('');
}

// ---------- the editor ----------
export function openNote(id, preset = {}) {
  const existing = id && S.notes.find(n => n.id === id);
  const n = existing ? { ...existing } : { id: uid(), kind: 'note', title: preset.title || '', body: '', cat: preset.cat ?? cfg.categories[0] ?? '', tags: [], date: preset.date || '' };
  let reading = !!(existing && n.body.trim());
  const folderChips = sel => chips('cat', cfg.categories, [sel], catColor(sel, cfg.categories), true);
  const { L, body } = sheet(`
    <div class="sheet-h"><button class="btn sm" data-close>${icon('left', 14)} Done</button><span class="saved" id="ns">${existing ? 'Saved' : 'New note'}</span>
      <div style="display:flex;gap:4px"><button class="btn sm" id="nmode"></button>
        <button class="btn sm ghost icon" id="npin" aria-pressed="${!!n.pinned}" aria-label="Pin note" data-tip="Pin to the top of the Study room" style="${n.pinned ? 'color:var(--amber)' : ''}">${icon('pin', 15)}</button>
        <button class="btn sm ghost" id="ndel" ${existing ? '' : 'hidden'} aria-label="Delete note">${icon('trash', 15)}</button></div></div>
    <div class="sheet-b nsheet">
      <input class="inp" id="nt" placeholder="Title" value="${esc(n.title)}" style="height:auto;border:0;background:none;padding:6px 0;font-size:26px;font-weight:600;letter-spacing:-.03em;box-shadow:none">
      <div class="f-sec" style="margin-top:8px"><div class="lbl">Folder</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center"><span id="nfc">${folderChips(n.cat)}</span>
          <button type="button" class="chip" id="nnf">${icon('plus', 12)} New folder</button></div></div>
      <details class="nmeta"${n.tags?.length || n.date ? ' open' : ''}><summary class="lbl">Tags and linked day</summary>
        <div class="row2" style="margin-top:10px">
          <label class="fld"><span>Tags</span><input class="inp" id="ntags" placeholder="fvg, london, patience" value="${esc((n.tags || []).join(', '))}"></label>
          <label class="fld"><span>Linked day (optional)</span><input class="inp" type="date" id="nd" value="${esc(n.date)}"></label></div></details>
      <div class="ntool" id="ntool" role="toolbar" aria-label="Formatting">
        <button type="button" class="btn sm ghost" data-fmt="img" data-tip="Add pictures · or paste / drop them">${icon('image', 15)} Picture</button>
        <span class="ntool-s"></span>
        <button type="button" class="btn sm ghost" data-fmt="h" data-tip="Heading">H</button>
        <button type="button" class="btn sm ghost" data-fmt="b" data-tip="Bold · Ctrl+B"><b>B</b></button>
        <button type="button" class="btn sm ghost" data-fmt="ul" data-tip="List">${icon('list', 15)}</button>
        <button type="button" class="btn sm ghost" data-fmt="ol" data-tip="Numbered list">1.</button>
        <button type="button" class="btn sm ghost" data-fmt="q" data-tip="Quote">❝</button>
        <button type="button" class="btn sm ghost" data-fmt="link" data-tip="Link another note">${icon('link', 15)}</button>
        <input type="file" accept="image/*" multiple id="nfile" hidden></div>
      <textarea class="inp" id="nb" style="min-height:44vh;font-size:15px;line-height:1.65" placeholder="Write freely. Paste a chart screenshot with Ctrl+V. Start a line with - for a list, ## for a heading.">${esc(n.body)}</textarea>
      <div class="nread" id="nr" title="Double-click to edit"></div>
      <div class="ndrop" id="ndrop">${icon('image', 22)}<span>Drop pictures to add them</span></div>
      <div id="nlinks"></div>
    </div>`);
  const ta = $('#nb', body), pics = new Map();
  const links = () => {
    const out = [...new Set(linksIn(ta.value))], back = S.notes.filter(x => x.id !== n.id && n.title && linksIn(x.body).includes(n.title.trim().toLowerCase()));
    $('#nlinks', body).innerHTML = (out.length || back.length) ? `<div class="f-sec"><div class="lbl">${icon('link', 12)} Links</div>
      ${out.map(t => { const x = byTitle(t); return `<button class="li" ${x ? `data-open="${esc(x.id)}"` : `data-make="${esc(t)}"`}><span class="li-ic">${icon(x ? 'note' : 'plus', 15)}</span><span class="li-m"><div class="li-t">${esc(x?.title || t)}</div><div class="li-s">${x ? 'Links to' : 'Not written yet · tap to create'}</div></span></button>`; }).join('')}
      ${back.map(x => `<button class="li" data-open="${esc(x.id)}"><span class="li-ic">${icon('link', 15)}</span><span class="li-m"><div class="li-t">${esc(x.title || 'Untitled')}</div><div class="li-s">Linked from · ${esc(relDay(new Date(x.updated).toISOString().slice(0, 10)))}</div></span></button>`).join('')}</div>` : '';
  };
  const fill = async el => {
    for (const im of $$('img[data-nimg]', el)) {
      const k = im.dataset.nimg;
      if (!pics.has(k)) pics.set(k, (await getImg(k).catch(() => null))?.data || '');
      if (pics.get(k)) im.src = pics.get(k);
      else im.replaceWith(Object.assign(document.createElement('span'), { className: 't3', textContent: '(picture missing)' }));
    }
  };
  const paintRead = () => {
    const nr = $('#nr', body);
    nr.innerHTML = ta.value.trim() ? renderNote(ta.value) : '<p class="t3">Nothing written yet. Press Edit or double-click here to start.</p>';
    fill(nr);
  };
  const setMode = r => {
    reading = r;
    $('#ntool', body).hidden = ta.hidden = r; $('#nr', body).hidden = !r;
    $('#nmode', body).innerHTML = r ? `${icon('edit', 14)} Edit` : `${icon('eye', 14)} Read`;
    if (r) paintRead(); else { grow(); ta.focus({ preventScroll: true }); }
  };

  let timer, saved = !!existing;
  const save = async () => {
    n.title = $('#nt', body).value.trim(); n.body = ta.value; n.cat = chipVals(body, 'cat')[0] || '';
    n.tags = $('#ntags', body).value.split(',').map(s => s.trim()).filter(Boolean).slice(0, 20); n.date = $('#nd', body).value;
    if (!saved && !n.title && !n.body.trim()) return;
    try { await saveNote({ ...n }); saved = true; $('#ns', body).textContent = `Saved · ${words(n.body)} words`; $('#ns', body).classList.add('on'); $('#ndel', body).hidden = false; setTimeout(() => $('#ns', body)?.classList.remove('on'), 900); }
    catch (e) { toast('Could not save: ' + e.message, { err: true }); }
    links();
  };
  const grow = () => { // the box grows with the note, so the sheet scrolls and the toolbar stays pinned
    if (ta.hidden) return;
    const sc = ta.closest('.sheet') || body, y = sc.scrollTop;
    ta.style.height = 'auto'; ta.style.height = Math.max(ta.scrollHeight + 2, innerHeight * 0.44) + 'px'; sc.scrollTop = y;
  };
  const dirty = () => { grow(); $('#ns', body).textContent = 'Saving…'; clearTimeout(timer); timer = setTimeout(save, 400); };

  // pictures: compressed like trade charts, stored once, referenced from the text
  // shortcut: a picture removed from the text (or a deleted note's pictures) stays in storage; add a sweep if backups grow large
  const addPics = async files => {
    const imgs = files.filter(f => f.type.startsWith('image/'));
    if (!imgs.length) return;
    let txt = '';
    for (const f of imgs) {
      try { const data = await compress(f, 2400, 0.9), k = 'nimg-' + uid(); await putImg(k, data); pics.set(k, data); txt += `\n![image](img:${k})\n`; }
      catch (e) { toast(e.message, { err: true }); }
    }
    if (!txt) return;
    if (reading) ta.value = ta.value.replace(/\s*$/, '') + txt;
    else { ta.setRangeText(txt, ta.selectionStart, ta.selectionEnd, 'end'); ta.focus(); }
    if (reading) paintRead();
    dirty();
    toast(imgs.length > 1 ? `${imgs.length} pictures added` : 'Picture added');
  };
  const wrap = (a, b, ph) => {
    const s = ta.selectionStart, e = ta.selectionEnd, sel = ta.value.slice(s, e) || ph;
    ta.setRangeText(a + sel + b, s, e, 'end'); ta.setSelectionRange(s + a.length, s + a.length + sel.length); ta.focus(); dirty();
  };
  const prefix = p => {
    const s = ta.selectionStart, ls = ta.value.lastIndexOf('\n', s - 1) + 1, has = ta.value.startsWith(p, ls);
    ta.setRangeText(has ? '' : p, ls, has ? ls + p.length : ls, 'end'); ta.setSelectionRange(s + (has ? -p.length : p.length), s + (has ? -p.length : p.length)); ta.focus(); dirty();
  };
  const FMT = { h: () => prefix('## '), b: () => wrap('**', '**', 'bold text'), ul: () => prefix('- '), ol: () => prefix('1. '), q: () => prefix('> '), link: () => wrap('[[', ']]', 'Note title'), img: () => $('#nfile', body).click() };

  ta.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') { e.preventDefault(); return FMT.b(); }
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || ta.selectionStart !== ta.selectionEnd) return;
    const s = ta.selectionStart, ls = ta.value.lastIndexOf('\n', s - 1) + 1, m = ta.value.slice(ls, s).match(/^(\s*)(?:([-*•])|(\d+)([.)]))\s(.*)$/);
    if (!m) return;
    e.preventDefault(); // keep a list going; Enter on an empty item ends it
    if (!m[5].trim()) ta.setRangeText('', ls, s, 'end');
    else ta.setRangeText(`\n${m[1]}${m[2] || `${+m[3] + 1}${m[4]}`} `, s, s, 'end');
    dirty();
  });
  body.addEventListener('paste', e => {
    const fs = [...(e.clipboardData?.files || [])];
    if (fs.some(f => f.type.startsWith('image/'))) { e.preventDefault(); addPics(fs); }
  });
  let dragN = 0;
  const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
  body.addEventListener('dragenter', e => { if (hasFiles(e)) { dragN++; $('#ndrop', body).classList.add('on'); } });
  body.addEventListener('dragleave', e => { if (hasFiles(e) && --dragN <= 0) { dragN = 0; $('#ndrop', body).classList.remove('on'); } });
  body.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
  body.addEventListener('drop', e => {
    if (!hasFiles(e)) return;
    e.preventDefault(); dragN = 0; $('#ndrop', body).classList.remove('on');
    addPics([...e.dataTransfer.files]);
  });
  $('#nfile', body).onchange = e => { addPics([...e.target.files]); e.target.value = ''; };

  body.addEventListener('input', e => {
    if (e.target.id === 'nfile') return;
    if (e.target.closest('[data-chips="cat"]')) $('[data-chips="cat"]', body).style.setProperty('--c', catColor(chipVals(body, 'cat')[0], cfg.categories));
    dirty();
  });
  $('#nr', body).addEventListener('dblclick', e => { if (!e.target.closest('a,img')) setMode(false); });
  L.onClose = () => { clearTimeout(timer); save(); };
  body.addEventListener('click', async e => {
    const f = e.target.closest('[data-fmt]');
    if (f) return FMT[f.dataset.fmt]();
    if (e.target.closest('#nmode')) return setMode(!reading);
    const pic = e.target.closest('#nr img[data-nimg]');
    if (pic) {
      const all = noteImgs(ta.value).filter(k => pics.get(k)), list = all.map(k => ({ data: pics.get(k), tf: '' }));
      return viewer(list, Math.max(0, all.indexOf(pic.dataset.nimg)));
    }
    const wl = e.target.closest('[data-wl]'), hit = wl && byTitle(wl.dataset.wl.trim().toLowerCase());
    const o = wl ? { dataset: hit ? { open: hit.id } : { make: wl.dataset.wl } } : e.target.closest('[data-open],[data-make]');
    if (o) {
      e.preventDefault(); clearTimeout(timer); await save(); await closeLayer();
      return o.dataset.open ? openNote(o.dataset.open) : openNote(null, { title: o.dataset.make.replace(/\b\w/g, c => c.toUpperCase()), cat: n.cat });
    }
    if (e.target.closest('#nnf')) {
      const name = await addFolder();
      if (name) { $('#nfc', body).innerHTML = folderChips(name); dirty(); }
      return;
    }
    const pin = e.target.closest('#npin');
    if (pin) {
      n.pinned = !n.pinned; pin.setAttribute('aria-pressed', n.pinned); pin.style.color = n.pinned ? 'var(--amber)' : '';
      toast(n.pinned ? 'Pinned to the top of the Study room' : 'Unpinned'); clearTimeout(timer); return save();
    }
    if (e.target.closest('#ndel')) {
      if (!saved) return closeLayer();
      clearTimeout(timer); saved = false; L.onClose = null;
      const undo = await deleteNote(n.id); await closeLayer();
      toast('Note deleted', { action: 'Undo', onAction: () => undo?.() });
    }
  });
  setMode(reading);
  links();
  if (!existing) setTimeout(() => $('#nt', body).focus(), 300);
}
