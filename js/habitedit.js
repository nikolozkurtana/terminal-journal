// Making and changing a habit: ready-made ones to start from, then one form with everything about it.
import { S, saveHabits, wipeHabits } from './db.js';
import { AUTO } from './habitcore.js';
import { $, $$, esc, icon, sheet, seg, segVal, toast, today, uid, num, closeLayer, plural, dateLabel } from './ui.js';
import { hico, ICON_SETS } from './habiticons.js';
import { closeMenu, popMenu, EMOJI } from './editor.js';
import { canNotify, fV, track } from './habitlog.js';
import { addDays } from './core.js';

export const COLORS = ['#2fe6a0', '#34d399', '#a3e635', '#fbbf24', '#ff9f43', '#ff7a1a', '#ff5468', '#f472b6', '#e14bff', '#a45cff', '#7c5cff', '#5a94ff', '#38bdf8', '#22d3ee', '#d9bb8d', '#e8e8ec'];
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const PARTS = [['morning', 'Morning', 'sunrise'], ['day', 'Afternoon', 'sun'], ['evening', 'Evening', 'moon-star'], ['any', 'Anytime', 'clock']];
const CATS = ['Trading', 'Body', 'Mind', 'Sleep', 'Learning', 'Life', 'Quit'];

// ---------- ready-made habits: [name, icon, colour, what is different from "do it once every day"] ----------
const t = 'trading', PACKS = [
  ['Trader discipline', 'Trading', 'The first ones fill themselves in from your journal', [
    ['Follow my rules', 'shield-check', '#2fe6a0', { auto: 'rules', freq: t, w: 3, part: 'day' }], ['Write a plan', 'target', '#5a94ff', { auto: 'plan', freq: t, w: 2, part: 'day', cue: 'Before the first trade' }],
    ['Finish the checklist', 'list-checks', '#22d3ee', { auto: 'checklist', freq: t, part: 'day' }], ['Stay within max trades', 'octagon-x', '#ff9f43', { auto: 'max', freq: t, w: 2, part: 'evening' }],
    ['No revenge trades', 'ban', '#ff5468', { auto: 'revenge', freq: t, w: 3, part: 'evening' }], ['Respect the loss limit', 'scale', '#fbbf24', { auto: 'loss', freq: t, w: 3, part: 'evening' }],
    ['Review the day', 'scroll-text', '#a45cff', { auto: 'review', freq: t, w: 2, part: 'evening', cue: 'Right after I close the platform' }], ['Save a chart for every trade', 'camera', '#38bdf8', { auto: 'shot', freq: t, part: 'evening' }],
    ['Grade every trade', 'award', '#d9bb8d', { auto: 'grade', freq: t, part: 'evening' }], ['Check the news calendar', 'newspaper', '#ff7a1a', { freq: t, part: 'morning' }],
    ['Mark key levels', 'chart-candlestick', '#34d399', { freq: t, part: 'day' }], ['Backtest', 'flask-conical', '#7c5cff', { kind: 'time', goal: 30, freq: 'week', n: 3, part: 'evening', mini: 'Replay one setup' }],
    ['Trading outside my window', 'clock', '#f472b6', { kind: 'avoid', freq: t, part: 'evening', w: 2 }], ['Watching charts after I’m done', 'monitor-off', '#e8e8ec', { kind: 'avoid', freq: t, part: 'evening' }]]],
  ['Body', 'Body', 'Energy is edge', [
    ['Workout', 'dumbbell', '#ff7a1a', { freq: 'week', n: 4, w: 2, mini: 'Ten push-ups' }], ['Walk', 'footprints', '#2fe6a0', { kind: 'count', goal: 8000, unit: 'steps', step: 1000, mini: 'Once around the block' }], ['Drink water', 'glass-water', '#38bdf8', { kind: 'count', goal: 2.5, unit: 'L', step: 0.25 }],
    ['Stretch', 'stretch-horizontal', '#a3e635', { kind: 'time', goal: 10, part: 'morning', mini: 'One stretch' }], ['Run', 'timer', '#ff5468', { freq: 'week', n: 3 }], ['Push-ups', 'biceps-flexed', '#fbbf24', { kind: 'count', goal: 50, step: 10 }], ['Eat clean', 'salad', '#34d399', {}],
    ['Protein', 'beef', '#ff9f43', { kind: 'count', goal: 150, unit: 'g', step: 25 }], ['Cold shower', 'shower-head', '#22d3ee', { part: 'morning' }], ['Vitamins', 'pill', '#f472b6', { part: 'morning' }], ['Skincare', 'droplet', '#d9bb8d', { part: 'evening' }], ['Sunlight first', 'sun', '#fbbf24', { part: 'morning', cue: 'After I wake up' }]]],
  ['Sleep', 'Sleep', 'Tomorrow’s session starts tonight', [
    ['Sleep 8 hours', 'bed', '#7c5cff', { kind: 'count', goal: 8, unit: 'h', step: 0.5, part: 'morning', w: 2 }], ['In bed on time', 'moon-star', '#5a94ff', { part: 'evening', time: '23:00' }], ['Up at the first alarm', 'alarm-clock', '#ff9f43', { part: 'morning' }],
    ['Phone in bed', 'smartphone', '#ff5468', { kind: 'avoid', part: 'evening' }], ['Caffeine after 14:00', 'coffee', '#d9bb8d', { kind: 'avoid', part: 'day' }]]],
  ['Mind', 'Mind', 'Calm hands, clear head', [
    ['Meditate', 'brain', '#a45cff', { kind: 'time', goal: 10, part: 'morning', mini: 'Three slow breaths' }], ['Write in a journal', 'notebook-pen', '#f472b6', { part: 'evening' }], ['Gratitude', 'heart', '#ff5468', { kind: 'count', goal: 3, unit: 'things', part: 'evening' }], ['Breathing', 'wind', '#22d3ee', { kind: 'time', goal: 5, cue: 'Before the session' }],
    ['Pray', 'church', '#d9bb8d', {}], ['Time in nature', 'leaf', '#34d399', { freq: 'week', n: 2 }], ['An hour offline', 'wifi-off', '#38bdf8', { kind: 'time', goal: 60 }]]],
  ['Learning', 'Learning', 'One percent a day', [
    ['Read', 'book-open', '#fbbf24', { kind: 'count', goal: 20, unit: 'pages', step: 5, mini: 'One page' }], ['Study', 'graduation-cap', '#5a94ff', { auto: 'study', kind: 'time', goal: 45 }], ['Language', 'languages', '#e14bff', { kind: 'time', goal: 15 }], ['Code', 'code', '#2fe6a0', { kind: 'time', goal: 60 }], ['Deep work', 'hourglass', '#a45cff', { kind: 'time', goal: 90, w: 2 }], ['Practise an instrument', 'guitar', '#ff7a1a', { kind: 'time', goal: 20 }]]],
  ['Life', 'Life', 'The small things that hold it together', [
    ['Make the bed', 'bed-double', '#e8e8ec', { part: 'morning' }], ['Tidy up', 'brush-cleaning', '#22d3ee', { kind: 'time', goal: 10 }], ['Call family', 'phone', '#f472b6', { freq: 'week', n: 2 }], ['See friends', 'users', '#ff9f43', { freq: 'week', n: 1 }], ['Plan tomorrow', 'clipboard-list', '#5a94ff', { part: 'evening' }], ['Track spending', 'wallet', '#34d399', { part: 'evening' }], ['Save money', 'piggy-bank', '#fbbf24', { freq: 'week', n: 1 }], ['Something creative', 'palette', '#e14bff', { freq: 'week', n: 2 }]]],
  ['Quit', 'Quit', 'Kept unless you log a slip', [
    ['Smoking', 'cigarette-off', '#ff5468', { kind: 'avoid', w: 3 }], ['Alcohol', 'wine-off', '#a45cff', { kind: 'avoid', w: 2 }], ['Sugar', 'candy-off', '#f472b6', { kind: 'avoid' }], ['Junk food', 'pizza', '#ff9f43', { kind: 'avoid' }], ['Doomscrolling', 'smartphone', '#38bdf8', { kind: 'avoid', w: 2 }],
    ['Gambling', 'dices', '#2fe6a0', { kind: 'avoid', w: 3 }], ['Impulse buys', 'shopping-bag', '#fbbf24', { kind: 'avoid' }], ['Coffee, 2 at most', 'coffee', '#d9bb8d', { kind: 'avoid', goal: 2, unit: 'cups' }], ['Snoozing', 'bell-off', '#e8e8ec', { kind: 'avoid', part: 'morning' }]]],
];
const blank = o => ({ id: uid(), name: '', icon: 'star', color: '#2fe6a0', cat: '', kind: 'check', auto: '', goal: o?.kind === 'avoid' ? 0 : 1, unit: '', step: 1, freq: 'daily', days: [0, 1, 2, 3, 4], n: 3, part: 'any', time: '', why: '', cue: '', mini: '', w: 1, created: today(), archived: '', paused: [], ...o });
// A habit the journal fills in can look back at once: it starts from the first day you journaled, a year at most.
const since = () => { const ds = [...S.trades.filter(x => x.test !== 'back').map(x => x.date), ...Object.keys(S.days)].sort(), y = new Date(); y.setFullYear(y.getFullYear() - 1); const lim = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`; return ds.find(d => d >= lim && d <= today()) || today(); };
const fromPack = ([name, ic, color, o], cat) => blank({ name, icon: ic, color, cat, ...o, ...(o.auto && o.auto !== 'study' && { created: since() }) });

export const freqText = h => (h.freq === 'daily' ? 'Every day' : h.freq === 'trading' ? 'Trading days' : h.freq === 'week' ? `${h.n}× a week` : h.freq === 'every' ? (h.n === 1 ? 'Every day' : h.n === 2 ? 'Every other day' : `Every ${h.n} days`)
  : h.days.length === 7 ? 'Every day' : h.days.length ? [...h.days].sort().map(d => DAYS[d]).join(', ') : 'No days picked');
export const goalText = h => (h.auto && h.auto !== 'study' ? 'From your journal' : h.kind === 'avoid' ? (h.goal ? `At most ${fV(h.goal)}${h.unit ? ' ' + h.unit : ''}` : 'Avoid') : h.kind === 'check' ? 'Do it' : h.kind === 'time' ? `${fV(h.goal)} min` : `${fV(h.goal)}${h.unit ? ' ' + h.unit : ' times'}`);
export const kindOf = h => (h.auto ? 'auto' : h.kind);

// ---------- step 1: pick some, or start empty ----------
export function newHabit() {
  const picked = new Map(), have = new Set(S.habits.filter(h => !h.archived).map(h => h.name.toLowerCase()));
  const { body } = sheet(`<div class="sheet-h"><b>Add habits</b><button class="btn sm" data-close>Cancel</button></div><div class="sheet-b hx-pk">
    <button type="button" class="hx-own" id="hown"><span class="hx-ic" style="--c:var(--ac)">${icon('plus', 20, 2)}</span><span><b>Make your own</b><small>Any name, icon, goal and schedule</small></span>${icon('right', 16)}</button>
    <label class="hx-find">${icon('search', 16)}<input class="inp" id="hq" placeholder="Search ${PACKS.reduce((s, p) => s + p[3].length, 0)} ready-made habits" autocomplete="off"></label><div id="hpk"></div></div>
    <div class="hx-bar" id="hbar" hidden><span></span><button class="btn ac" id="hadd"></button></div>`);
  const box = $('#hpk', body), bar = $('#hbar', body);
  const draw = (q = '') => {
    const w = q.trim().toLowerCase(), hit = p => p[3].map((x, i) => [x, i]).filter(([x]) => !w || `${x[0]} ${p[0]}`.toLowerCase().includes(w));
    box.innerHTML = PACKS.map((p, pi) => { const l = hit(p); return l.length ? `<div class="hx-pack"><div class="hx-pack-h"><span><b>${p[0]}</b><small>${p[2]}</small></span></div><div class="hx-tpl">${l.map(([x, i]) => { const k = `${pi}.${i}`, h = fromPack(x, p[1]), had = have.has(x[0].toLowerCase());
      return `<button type="button" class="${picked.has(k) ? 'on' : ''}" data-tpl="${k}" aria-pressed="${picked.has(k)}" style="--c:${x[2]}" ${had ? 'disabled' : ''}><span class="hx-ic">${hico(x[1], 18)}</span><span><b>${esc(x[0])}</b><small>${had ? 'Already added' : `${esc(goalText(h))} · ${freqText(h)}`}</small></span><i>${icon('check', 12, 3)}</i></button>`; }).join('')}</div></div>` : ''; }).join('')
      || `<p class="empty">Nothing ready-made for “${esc(q)}”. <button type="button" class="acc" id="hmk">Make it yourself</button></p>`;
  };
  draw();
  const tally = () => { bar.hidden = !picked.size; $('span', bar).textContent = plural(picked.size, 'habit') + ' picked'; $('#hadd', bar).textContent = picked.size === 1 ? 'Add it' : `Add ${picked.size}`; };
  $('#hq', body).oninput = e => draw(e.target.value);
  body.addEventListener('click', async e => {
    const b = e.target.closest('[data-tpl]');
    if (b) { const k = b.dataset.tpl; if (picked.has(k)) picked.delete(k); else { const [p, i] = k.split('.'); picked.set(k, fromPack(PACKS[p][3][i], PACKS[p][1])); } b.classList.toggle('on', picked.has(k)); b.setAttribute('aria-pressed', picked.has(k)); tally(); }
    else if (e.target.closest('#hown,#hmk')) { const name = $('#hq', body).value.trim(); await closeLayer(); editHabit(null, { name }); }
    else if (e.target.closest('#hadd')) {
      const l = [...picked.values()]; let o = Math.max(-1, ...S.habits.map(h => h.order)); l.forEach(h => { h.order = ++o; });
      await closeLayer(); await saveHabits(l);
      toast(l.length === 1 ? `${l[0].name} added` : `${l.length} habits added`, l.length === 1 ? { action: 'Adjust', onAction: () => editHabit(l[0]) } : { action: 'Undo', onAction: () => wipeHabits(l.map(h => h.id)) });
    }
  });
}

// ---------- step 2: the form ----------
const KINDS = [['check', 'check', 'Do it', 'Once and it’s done'], ['count', 'hash', 'Count', 'Glasses, pages, steps'], ['time', 'timer', 'Time', 'Minutes, with a timer'], ['avoid', 'ban', 'Avoid', 'Kept unless you slip'], ['auto', 'sparkles', 'Automatic', 'From your journal']];
export function editHabit(old, start = {}) {
  const h = structuredClone(old || blank(start)), was = JSON.stringify(h); let set = Object.keys(ICON_SETS).find(k => ICON_SETS[k].some(x => x[0] === h.icon)) || 'Body', q = '';
  const { L, body } = sheet(`<div class="sheet-h"><button class="btn sm ghost" id="hcx">Cancel</button><b>${old ? 'Edit habit' : 'New habit'}</b><button class="btn ac sm" id="hsv">Save</button></div><div class="sheet-b hx-ed" id="hed"></div>`);
  const box = $('#hed', body); let ok = false;
  L.guard = () => ok || JSON.stringify(h) === was || confirm('Discard your changes to this habit?');
  const sec = (c, title, inner, id = '') => `<div class="f-sec" ${id ? `id="${id}"` : ''}><div class="lbl"><span class="dotc" style="--c:${c}"></span>${title}</div>${inner}</div>`;
  const icons = () => { const w = q.trim().toLowerCase(), l = w ? Object.values(ICON_SETS).flat().filter(x => `${x[0]} ${x[2]}`.includes(w)) : ICON_SETS[set]; return l.map(x => `<button type="button" data-ic="${x[0]}" class="${h.icon === x[0] ? 'on' : ''}" title="${x[0].replace(/-/g, ' ')}" aria-label="${x[0].replace(/-/g, ' ')}">${hico(x[0], 20)}</button>`).join('') || '<p class="empty" style="grid-column:1/-1">No icon by that name. Try an emoji.</p>'; };
  const head = () => { $('#hpv', box).innerHTML = `<span class="hx-ic big">${hico(h.icon, 30, 1.5)}</span><span><b>${esc(h.name || 'Your habit')}</b><small>${esc(goalText(h))} · ${freqText(h)}${h.time ? ' · ' + h.time : ''}</small></span>`; box.style.setProperty('--c', h.color); };
  const inp = (k, l, ph, o = '') => `<label class="fld"><span>${l}</span><input class="inp" data-k="${k}" placeholder="${esc(ph)}" value="${esc(h[k] ?? '')}" ${o}></label>`;
  const goals = () => {
    const k = kindOf(h), nm = (key, l, v = h[key]) => `<label class="fld"><span>${l}</span><input class="inp num" data-n="${key}" inputmode="decimal" value="${fV(v).replace(/,/g, '')}"></label>`;
    return k === 'auto' ? `<div class="hx-autos">${Object.entries(AUTO).map(([a, l]) => `<button type="button" class="${h.auto === a ? 'on' : ''}" data-auto="${a}">${icon(h.auto === a ? 'check' : 'sparkle', 14)}<span>${l}</span></button>`).join('')}</div>${h.auto === 'study' ? nm('goal', 'Minutes a day') : ''}<p class="hint">${h.auto === 'study' ? 'Counts the minutes from the Study room timer.' : ['plan', 'review', 'checklist'].includes(h.auto) ? 'Ticks itself when that part of the day’s journal is filled in.' : 'Looks at your live trades. Days without a trade don’t count for or against you.'}</p>`
      : k === 'count' ? `<div class="row3">${nm('goal', 'Goal')}${inp('unit', 'Unit', 'pages', 'maxlength="16"')}${nm('step', 'Each tap adds')}</div>`
      : k === 'time' ? `<div class="row2">${nm('goal', 'Minutes')}<div class="fld"><span>Quick picks</span><div class="hx-qk">${[5, 10, 20, 30, 45, 60].map(m => `<button type="button" data-min="${m}" class="${h.goal === m ? 'on' : ''}">${m}</button>`).join('')}</div></div></div>`
      : k === 'avoid' ? `<div class="row2">${nm('goal', 'Allowed a day')}${inp('unit', 'Unit', 'cups', 'maxlength="16"')}</div><p class="hint">${h.goal ? 'Up to that many still counts as kept.' : 'Zero means none at all.'} You don’t have to do anything on good days: only log a slip.</p>` : '';
  };
  const when = () => `${seg('freq', [['daily', 'Every day'], ['trading', 'Mon–Fri'], ['days', 'Pick days'], ['week', '× a week'], ['every', 'Every n days']], h.freq, 'sm wrap')}
    ${h.freq === 'days' ? `<div class="hx-dys">${DAYS.map((d, i) => `<button type="button" data-dy="${i}" class="${h.days.includes(i) ? 'on' : ''}" aria-pressed="${h.days.includes(i)}">${d[0]}<small>${d.slice(1)}</small></button>`).join('')}</div>`
      : h.freq === 'week' || h.freq === 'every' ? `<div class="hx-step"><button type="button" data-st="-1" aria-label="Less">−</button><b>${h.n}</b><button type="button" data-st="1" aria-label="More">+</button><span>${h.freq === 'week' ? `time${h.n > 1 ? 's' : ''} a week, on any days you like` : h.n === 1 ? 'day: every day' : `days apart, from ${dateLabel(h.created, { day: 'numeric', month: 'short' })}`}</span></div>` : ''}`;
  const draw = () => {
    const cats = [...new Set([...CATS, ...S.habits.map(x => x.cat).filter(Boolean)])];
    box.innerHTML = `<div class="hx-pv" id="hpv"></div>
      <label class="fld"><span>Name</span><input class="inp big" data-k="name" maxlength="80" placeholder="${h.kind === 'avoid' ? 'What do you want to avoid?' : 'What will you do?'}" value="${esc(h.name)}"></label>
      ${sec('var(--violet)', 'Look', `<div class="hx-cl">${COLORS.map(c => `<button type="button" data-cl="${c}" class="${h.color === c ? 'on' : ''}" style="--c:${c}" aria-label="Colour ${c}"></button>`).join('')}<label class="${COLORS.includes(h.color) ? '' : 'on'}" style="--c:${h.color}" data-tip="Any colour"><input type="color" id="hcl" value="${h.color}">${icon('palette', 14)}</label></div>
        <div class="hx-ih"><label class="hx-find sm">${icon('search', 14)}<input class="inp sm" id="hiq" placeholder="Search icons" value="${esc(q)}" autocomplete="off"></label><button type="button" class="btn sm" id="hem">${h.icon.startsWith('e:') ? esc(h.icon.slice(2)) : '🙂'} Emoji</button></div>
        <div class="hx-sets">${Object.keys(ICON_SETS).map(s => `<button type="button" data-set="${s}" class="${!q && s === set ? 'on' : ''}">${s}</button>`).join('')}</div><div class="hx-ics" id="hics">${icons()}</div>`)}
      ${sec('var(--green)', 'How it counts', `<div class="hx-kd">${KINDS.map(([k, ic, l, s]) => `<button type="button" data-kd="${k}" class="${kindOf(h) === k ? 'on' : ''}">${hico(ic, 18)}<b>${l}</b><small>${s}</small></button>`).join('')}</div><div id="hgl">${goals()}</div>`)}
      ${sec('var(--blue)', 'When', `<div id="hwh">${when()}</div><div class="fld" style="margin-top:12px"><span>Part of the day</span>${seg('part', PARTS.map(([v, l]) => [v, l]), h.part, 'sm')}</div>
        <div class="row2"><label class="fld"><span>Remind me at</span><input class="inp" type="time" data-k="time" value="${h.time}"></label><label class="fld"><span>Counting since</span><input class="inp" type="date" data-k="created" min="2000-01-01" max="${today()}" value="${h.created}"></label></div>
        <p class="hint" id="hnt">${rem()}</p>`)}
      ${sec('var(--orange)', 'Weight', `${seg('w', [[1, 'Normal'], [2, 'Important'], [3, 'Non-negotiable']], h.w, 'sm')}<p class="hint">Important habits count twice in your score, non-negotiable ones three times.</p>`)}
      ${sec('var(--cyan)', 'Group', `<div class="chips sm">${cats.map(c => `<button type="button" class="chip ${h.cat === c ? 'on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}<input class="inp chip-in" id="hct" maxlength="30" placeholder="+ New group"></div>`)}
      ${sec('var(--pink)', 'Make it stick <span class="t3" style="letter-spacing:0;text-transform:none">· optional</span>', `${inp('cue', 'Right after…', 'I pour my morning coffee', 'maxlength="300"')}${kindOf(h) === 'auto' ? '' : inp('mini', h.kind === 'avoid' ? 'What I do instead' : 'The small version, for bad days', h.kind === 'avoid' ? 'Drink a glass of water' : 'One page, one push-up', 'maxlength="200"')}
        <label class="fld"><span>Why it matters</span><textarea class="inp" data-k="why" rows="2" maxlength="500" placeholder="You’ll see this when you feel like skipping">${esc(h.why)}</textarea></label>`)}
      ${old ? `<div class="hx-dgr"><button type="button" class="btn sm" id="hdup">${icon('copy', 14)} Duplicate</button><button type="button" class="btn sm danger" id="hdel">${icon('trash', 14)} Delete habit</button></div>` : ''}`;
    head();
  };
  const rem = () => (!h.time ? 'No reminder set.' : `The app reminds you while it is open or in the background.${'Notification' in window && Notification.permission === 'default' ? ' <button type="button" class="acc" id="hprm">Allow notifications</button> to see it when the window is hidden.' : canNotify() ? ' Notifications are on.' : ''}`);
  draw(); if (!old) setTimeout(() => { if (!h.name) $('[data-k="name"]', box)?.focus({ preventScroll: true }); }, 60);
  box.addEventListener('input', e => {
    const x = e.target, k = x.dataset.k;
    if (x.id === 'hiq') { q = x.value; $('#hics', box).innerHTML = icons(); $$('[data-set]', box).forEach(b => b.classList.toggle('on', !q && b.dataset.set === set)); return; }
    if (x.id === 'hcl') { h.color = x.value; $$('[data-cl]', box).forEach(b => b.classList.remove('on')); x.parentElement.classList.add('on'); x.parentElement.style.setProperty('--c', h.color); return head(); }
    if (k === 'created') { if (x.value >= '2000-01-01' && x.value <= today()) h.created = x.value; return; }
    if (k) h[k] = k === 'time' ? x.value : x.value.replace(/\s+/g, ' ').trimStart();
    if (k === 'time') $('#hnt', box).innerHTML = rem();
    if (x.dataset.n) { const v = num(x.value); if (v != null && v >= 0) h[x.dataset.n] = v; }
    if (x.closest('[data-seg]')) { const s = x.closest('[data-seg]').dataset.seg; h[s] = s === 'w' ? +segVal(box, 'w') : segVal(box, s); if (s === 'freq') { if (h.freq === 'every' && h.n < 2) h.n = 2; if (h.freq === 'week') h.n = Math.min(7, h.n); $('#hwh', box).innerHTML = when(); } }
    head();
  });
  box.addEventListener('change', e => { if (e.target.id === 'hct' && e.target.value.trim()) { h.cat = e.target.value.trim().slice(0, 30); keep(); } });
  const keep = () => { const y = body.scrollTop; draw(); body.scrollTop = y; };
  box.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.cl) { h.color = d.cl; $$('[data-cl]', box).forEach(x => x.classList.toggle('on', x === b)); $('.hx-cl label', box).classList.remove('on'); return head(); }
    if (d.ic) { h.icon = d.ic; $$('[data-ic]', box).forEach(x => x.classList.toggle('on', x === b)); return head(); }
    if (d.set) { set = d.set; q = ''; $('#hiq', box).value = ''; $('#hics', box).innerHTML = icons(); $$('[data-set]', box).forEach(x => x.classList.toggle('on', x === b)); return; }
    if (b.id === 'hem') return popMenu([{ grid: [...new Set(EMOJI)].map(x => ({ k: x, html: x })), cols: 8 }], b.getBoundingClientRect(), { input: 'Or type any emoji', filter: v => (v.trim() ? [{ label: `Use ${v.trim()}`, k: v.trim(), glyph: esc(v.trim()) }] : [{ grid: [...new Set(EMOJI)].map(x => ({ k: x, html: x })), cols: 8 }]), onPick: it => { h.icon = 'e:' + [...new Intl.Segmenter().segment(it.k)].slice(0, 1).map(x => x.segment).join(''); keep(); } });
    if (d.kd) { const k = d.kd; h.auto = k === 'auto' ? h.auto || 'rules' : ''; h.kind = k === 'auto' ? (h.auto === 'study' ? 'time' : 'check') : k; h.goal = { check: 1, auto: h.auto === 'study' ? 45 : 1, count: h.goal > 1 ? h.goal : 10, time: h.goal > 1 ? h.goal : 10, avoid: 0 }[k]; if (k === 'auto' && !old && h.auto !== 'study') h.created = since(); return keep(); }
    if (d.auto) { h.auto = d.auto; h.kind = d.auto === 'study' ? 'time' : 'check'; h.goal = d.auto === 'study' ? 45 : 1; if (!h.name) h.name = AUTO[d.auto]; return keep(); }
    if (d.min) { h.goal = +d.min; $('#hgl', box).innerHTML = goals(); return head(); }
    if (d.dy) { const i = +d.dy; h.days = h.days.includes(i) ? h.days.filter(x => x !== i) : [...h.days, i].sort(); $('#hwh', box).innerHTML = when(); return head(); }
    if (d.st) { h.n = Math.max(h.freq === 'week' ? 1 : 2, Math.min(h.freq === 'week' ? 7 : 60, h.n + +d.st)); $('#hwh', box).innerHTML = when(); return head(); }
    if (d.cat != null) { h.cat = h.cat === d.cat ? '' : d.cat; return keep(); }
    if (b.id === 'hprm') { await Notification.requestPermission(); $('#hnt', box).innerHTML = rem(); return; }
    if (b.id === 'hdup') { ok = true; await closeLayer(); return editHabit(null, { ...old, id: uid(), name: old.name + ' copy', created: today(), archived: '', paused: [], order: undefined }); }
    if (b.id === 'hdel') { ok = true; await closeLayer(); return removeHabits([old]); }
  });
  const save = async () => {
    closeMenu();
    if (!h.name.trim()) { $('[data-k="name"]', box).focus(); return toast('Give it a name first', { err: true }); }
    if (h.freq === 'days' && !h.days.length) return toast('Pick at least one day', { err: true });
    if (h.kind !== 'avoid' && !(h.goal > 0)) return toast('The goal has to be more than zero', { err: true });
    h.name = h.name.trim(); h.step = h.step > 0 ? h.step : 1; if (h.order == null) delete h.order;
    ok = true; await closeLayer(); await saveHabits([h]);
    if (!old) toast(`${h.name} added`);
  };
  $('#hsv', body).onclick = save; $('#hcx', body).onclick = () => closeLayer();
  body.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.target.dataset?.k === 'name')) { e.preventDefault(); save(); } });
}

// ---------- off the list again: at once, and always with a way back ----------
export async function removeHabits(list) {
  const undo = await wipeHabits(list.map(h => h.id));
  toast(list.length === 1 ? `${list[0].name} deleted` : `${list.length} habits deleted`, { action: 'Undo', onAction: undo, ms: 15000 });
}
export async function clearHistory(list) {
  const before = list.map(h => ({ ...h })), undo = await wipeHabits(list.map(h => h.id), true);
  await saveHabits(list.map(h => ({ ...h, created: today(), paused: [] })));
  toast(list.length === 1 ? `History of ${list[0].name} cleared` : `History of ${list.length} habits cleared`, { action: 'Undo', onAction: async () => { await undo(); await saveHabits(before); }, ms: 15000 });
}
export const isPaused = h => { const p = h.paused?.at(-1); return !!p && !p[1]; };
export async function pauseHabits(list, on = !list.every(isPaused)) {
  const td = today(), from = h => (['done', 'mini', 'extra'].includes(track().state(h, td).s) ? addDays(td, 1) : td); // what is done today still counts
  await saveHabits(list.filter(h => isPaused(h) !== on).map(h => ({ ...h, paused: on ? [...(h.paused || []), [from(h), '']] : h.paused.map((p, i) => (i === h.paused.length - 1 ? [p[0], td] : p)).filter(p => p[0] < p[1]) })));
  toast(`${list.length === 1 ? list[0].name : plural(list.length, 'habit')} ${on ? 'paused. Your streak waits for you' : 'back on'}`, { action: 'Undo', onAction: () => saveHabits(list) });
}
export async function archiveHabits(list, on = !list[0].archived) {
  const td = today(); // coming back, the time away doesn't count as missed
  await saveHabits(list.map(h => ({ ...h, archived: on ? td : '', ...(!on && h.archived < td && { paused: [...(h.paused || []), [h.archived, td]] }) })));
  toast(`${list.length === 1 ? list[0].name : plural(list.length, 'habit')} ${on ? 'archived. Its history stays' : 'is back'}`, { action: 'Undo', onAction: () => saveHabits(list) });
}
