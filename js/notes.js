// Note editor: title, category, tags, pin, body with [[wiki links]], backlinks. Autosaves.
import { linksIn } from './core.js';
import { S, cfg, saveNote, deleteNote } from './db.js';
import { $, esc, icon, sheet, closeLayer, toast, chips, chipVals, uid, relDay } from './ui.js';
import { catColor } from './parts.js';

const byTitle = t => S.notes.find(n => n.kind !== 'week' && (n.title || '').trim().toLowerCase() === t);
const words = s => (String(s || '').match(/\S+/g) || []).length;

export function openNote(id, preset = {}) {
  const existing = id && S.notes.find(n => n.id === id);
  const n = existing ? { ...existing } : { id: uid(), kind: 'note', title: preset.title || '', body: '', cat: preset.cat || cfg.categories[0] || '', tags: [], date: preset.date || '' };
  const { L, body } = sheet(`
    <div class="sheet-h"><button class="btn sm" data-close>${icon('left', 14)} Done</button><span class="saved" id="ns">${existing ? 'Saved' : 'New note'}</span>
      <div style="display:flex;gap:4px"><button class="btn sm ghost icon" id="npin" aria-pressed="${!!n.pinned}" aria-label="Pin note" data-tip="Pin to the top of the Study room" style="${n.pinned ? 'color:var(--amber)' : ''}">${icon('pin', 15)}</button>
        <button class="btn sm ghost" id="ndel" ${existing ? '' : 'hidden'} aria-label="Delete note">${icon('trash', 15)}</button></div></div>
    <div class="sheet-b">
      <input class="inp" id="nt" placeholder="Title" value="${esc(n.title)}" style="height:auto;border:0;background:none;padding:6px 0;font-size:26px;font-weight:600;letter-spacing:-.03em;box-shadow:none">
      <div class="f-sec" style="margin-top:8px"><div class="lbl">Group</div>${chips('cat', cfg.categories, [n.cat], catColor(n.cat, cfg.categories), true)}</div>
      <div class="row2" style="margin-top:14px">
        <label class="fld"><span>Tags</span><input class="inp" id="ntags" placeholder="fvg, london, patience" value="${esc((n.tags || []).join(', '))}"></label>
        <label class="fld"><span>Linked day (optional)</span><input class="inp" type="date" id="nd" value="${esc(n.date)}"></label></div>
      <label class="fld"><span>Note · link other notes with [[Note title]]</span>
        <textarea class="inp" id="nb" style="min-height:44vh;font-size:15px;line-height:1.65" placeholder="Write freely. Rules, observations, a setup you want to remember…">${esc(n.body)}</textarea></label>
      <div id="nlinks"></div>
    </div>`);
  const links = () => {
    const out = [...new Set(linksIn(n.body))], back = S.notes.filter(x => x.id !== n.id && n.title && linksIn(x.body).includes(n.title.trim().toLowerCase()));
    $('#nlinks', body).innerHTML = (out.length || back.length) ? `<div class="f-sec"><div class="lbl">${icon('link', 12)} Links</div>
      ${out.map(t => { const x = byTitle(t); return `<button class="li" ${x ? `data-open="${esc(x.id)}"` : `data-make="${esc(t)}"`}><span class="li-ic">${icon(x ? 'note' : 'plus', 15)}</span><span class="li-m"><div class="li-t">${esc(x?.title || t)}</div><div class="li-s">${x ? 'Links to' : 'Not written yet · tap to create'}</div></span></button>`; }).join('')}
      ${back.map(x => `<button class="li" data-open="${esc(x.id)}"><span class="li-ic">${icon('link', 15)}</span><span class="li-m"><div class="li-t">${esc(x.title || 'Untitled')}</div><div class="li-s">Linked from · ${esc(relDay(new Date(x.updated).toISOString().slice(0, 10)))}</div></span></button>`).join('')}</div>` : '';
  };
  let timer, saved = !!existing;
  const save = async () => {
    n.title = $('#nt', body).value.trim(); n.body = $('#nb', body).value; n.cat = chipVals(body, 'cat')[0] || '';
    n.tags = $('#ntags', body).value.split(',').map(s => s.trim()).filter(Boolean).slice(0, 20); n.date = $('#nd', body).value;
    if (!saved && !n.title && !n.body.trim()) return;
    try { await saveNote({ ...n }); saved = true; $('#ns', body).textContent = `Saved · ${words(n.body)} words`; $('#ns', body).classList.add('on'); $('#ndel', body).hidden = false; setTimeout(() => $('#ns', body)?.classList.remove('on'), 900); }
    catch (e) { toast('Could not save: ' + e.message, { err: true }); }
    links();
  };
  body.addEventListener('input', e => {
    if (e.target.closest('[data-chips="cat"]')) $('[data-chips="cat"]', body).style.setProperty('--c', catColor(chipVals(body, 'cat')[0], cfg.categories));
    $('#ns', body).textContent = 'Saving…'; clearTimeout(timer); timer = setTimeout(save, 400);
  });
  L.onClose = () => { clearTimeout(timer); save(); };
  body.addEventListener('click', async e => {
    const o = e.target.closest('[data-open],[data-make]');
    if (o) { await save(); await closeLayer(); return o.dataset.open ? openNote(o.dataset.open) : openNote(null, { title: o.dataset.make.replace(/\b\w/g, c => c.toUpperCase()), cat: n.cat }); }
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
  links();
  if (!existing) setTimeout(() => $('#nt', body).focus(), 300);
}
