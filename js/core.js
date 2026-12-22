// Pure trade math and date helpers. No DOM, no storage: imported by the app and by test.mjs.

// ---------- dates (local YYYY-MM-DD strings) ----------
export const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
// Result per day from statsU().pts, and the longest run of green days.
export function dayTotals(pts) {
  const days = {}; let run = 0, best = 0;
  for (const { t, v } of pts) { const d = days[t.date] ??= { v: 0, n: 0 }; d.v += v; d.n++; }
  for (const k of Object.keys(days).sort()) best = Math.max(best, run = days[k].v > 1e-9 ? run + 1 : 0);
  return { days, run: best };
}
export const mondayOf = s => { const d = parseYmd(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); };
export const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 864e5);
export const minutesBetween = (a, b) => {
  if (!/^\d\d:\d\d$/.test(a || '') || !/^\d\d:\d\d$/.test(b || '')) return null;
  const m = (+b.slice(0, 2) * 60 + +b.slice(3)) - (+a.slice(0, 2) * 60 + +a.slice(3));
  return m < 0 ? m + 1440 : m; // trade held over midnight
};
export const chrono = (a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''));

// ---------- trade math ----------
const has = v => typeof v === 'number' && Number.isFinite(v);
// From entry vs stop; an imported trade without a stop keeps the file's side (1 long, -1 short).
export const dirOf = t => (has(t.entry) && has(t.stop) && t.entry !== t.stop ? (t.entry > t.stop ? 1 : -1) : t.side === 1 || t.side === -1 ? t.side : 0);
export const stopPts = t => (has(t.entry) && has(t.stop) && t.entry !== t.stop ? Math.abs(t.entry - t.stop) : null);

// $ at risk: contracts × stop distance × $ per point, or the manual risk $ (CFDs, old entries).
export function riskOf(t) {
  const sp = stopPts(t);
  if (sp && t.contracts > 0 && t.pv > 0) return sp * t.contracts * t.pv;
  return t.risk > 0 ? t.risk : null;
}
// R from prices only (ignores fees).
export function priceR(t) {
  const sp = stopPts(t);
  return sp && has(t.exit) ? ((t.exit - t.entry) * dirOf(t)) / sp : null;
}
// Net $ result: manual P&L wins (partials, broker statement); else prices × size − fees.
export function usdOf(t) {
  if (has(t.pnl)) return t.pnl;
  const fees = has(t.fees) ? t.fees : 0, d = dirOf(t);
  if (has(t.exit) && d && t.contracts > 0 && t.pv > 0) return (t.exit - t.entry) * d * t.contracts * t.pv - fees;
  const r = priceR(t);
  return r != null && t.risk > 0 ? r * t.risk - fees : null;
}
// Net R: $ result ÷ $ risked when both are known, so fees count against you.
export function rOf(t) {
  const risk = riskOf(t), u = usdOf(t);
  return risk && u != null ? u / risk : priceR(t);
}
export function plannedRR(t) {
  const sp = stopPts(t);
  return sp && has(t.target) ? ((t.target - t.entry) * dirOf(t)) / sp : null;
}
export const isClosed = t => rOf(t) != null;
export const outcome = r => (r == null ? 'open' : r > 0.05 ? 'win' : r < -0.05 ? 'loss' : 'be');
// Whole contracts that fit a $ budget for a given stop.
export const sizeFor = (budget, sp, pv) => (budget > 0 && sp > 0 && pv > 0 ? Math.floor(budget / (sp * pv) + 1e-9) : null);

// ---------- aggregates ----------
const sum = a => a.reduce((x, y) => x + y, 0);
const avg = a => (a.length ? sum(a) / a.length : null);

export function stats(ts) {
  const c = ts.filter(isClosed).sort(chrono), rs = c.map(rOf);
  const wins = rs.filter(r => r > 0.05), losses = rs.filter(r => r < -0.05);
  let cum = 0, peak = 0, dd = 0, cw = 0, cl = 0, ws = 0, ls = 0;
  for (const r of rs) {
    cum += r; peak = Math.max(peak, cum); dd = Math.min(dd, cum - peak);
    if (r > 0.05) { cw++; cl = 0; } else if (r < -0.05) { cl++; cw = 0; }
    ws = Math.max(ws, cw); ls = Math.max(ls, cl);
  }
  const gw = sum(wins), gl = -sum(losses);
  const broke = c.filter(t => t.rules === false).map(rOf), kept = ts.filter(t => t.rules !== false).length;
  const us = c.map(t => usdOf(t) ?? 0);
  return {
    n: ts.length, closed: c.length, open: ts.length - c.length,
    w: wins.length, l: losses.length, be: c.length - wins.length - losses.length,
    win: wins.length + losses.length ? wins.length / (wins.length + losses.length) : null,
    totR: sum(rs), avgR: avg(rs), usd: sum(us), avgUsd: avg(us),
    avgWin: avg(wins), avgLoss: avg(losses),
    best: rs.length ? Math.max(...rs) : null, worst: rs.length ? Math.min(...rs) : null,
    pf: gl ? gw / gl : gw ? Infinity : null,
    maxDD: dd, winStreak: ws, lossStreak: ls, curStreak: cw || -cl,
    kept, rules: ts.length ? kept / ts.length : null,
    rKept: avg(c.filter(t => t.rules !== false).map(rOf)), rBroke: avg(broke), sumBroke: sum(broke), nBroke: broke.length,
  };
}

// Group trades by a field or function; a function returning an array puts the trade in every group it names.
export function group(ts, key) {
  const f = typeof key === 'function' ? key : t => t[key];
  const m = new Map();
  for (const t of ts) {
    let ks = f(t);
    if (!Array.isArray(ks)) ks = [ks];
    for (const k of ks) {
      const kk = k == null || k === '' ? '—' : String(k);
      if (!m.has(kk)) m.set(kk, []);
      m.get(kk).push(t);
    }
  }
  return [...m].map(([k, v]) => ({ k, ts: v, ...stats(v) }));
}

// Cumulative R series with drawdown, one point per closed trade.
export function equity(ts) {
  let cum = 0, peak = 0;
  return ts.filter(isClosed).sort(chrono).map(t => {
    const r = rOf(t); cum += r; peak = Math.max(peak, cum);
    return { t, r, cum, dd: cum - peak };
  });
}

export function histogram(rs, step = 0.5, lo = -2, hi = 4) {
  const bins = [];
  for (let x = lo; x < hi - 1e-9; x += step) bins.push({ from: x, to: x + step, n: 0 });
  for (const r of rs) {
    const i = Math.min(bins.length - 1, Math.max(0, Math.floor((r - lo) / step)));
    bins[i].n++;
  }
  return bins;
}

// ---------- sessions (ICT windows, New York time) ----------
const NYF = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', hour: 'numeric', minute: 'numeric' });
export const SESSIONS = ['Asia', 'London', 'NY AM', 'NY PM', 'Other'];
export function sessionAt(date, time) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date || '') || !/^\d\d:\d\d$/.test(time || '')) return '';
  const p = {};
  NYF.formatToParts(new Date(`${date}T${time}`)).forEach(x => (p[x.type] = +x.value));
  const m = (p.hour % 24) * 60 + p.minute;
  if (m >= 20 * 60) return 'Asia';
  if (m >= 2 * 60 && m < 5 * 60) return 'London';
  if (m >= 7 * 60 && m < 11 * 60) return 'NY AM';
  if (m >= 13 * 60 + 30 && m < 16 * 60) return 'NY PM';
  return 'Other';
}

// ---------- notes ----------
// Pictures sit in a note's text as ![image](img:ID); the image itself lives in the imgs store.
export const IMG_TOKEN = /!\[[^\]\n]*\]\(img:([\w-]{1,60})\)/g;
// Pictures made for notes that no text mentions, over a week old. Their id is a prefix plus the time they were added in base 36.
export const orphans = (ids, text, now) => ids.filter(k => /^(nimg|ncov)-\w{8}/.test(k) && !text.includes(k) && now - parseInt(k.slice(5, 13), 36) > 7 * 864e5);
export const noteImgs = s => [...String(s || '').matchAll(IMG_TOKEN)].map(m => m[1]);
// Note text and highlight colours: one of these names, or any #rrggbb from the colour picker.
export const NCOL = { gray: '#9b9aa6', brown: '#c4925f', orange: '#ff9f43', yellow: '#fbbf24', lime: '#a3e635', green: '#2fe6a0', teal: '#2dd4bf',
  cyan: '#22d3ee', blue: '#6aa5ff', indigo: '#8b93ff', purple: '#c08bff', pink: '#f472b6', red: '#ff5468' };
export const ncol = c => NCOL[c] || c;
const TC = Object.keys(NCOL).join('|') + '|#[0-9a-fA-F]{6}';
export const notePlain = s => String(s || '').replace(/^[ \t]*```.*$/gm, '').replace(IMG_TOKEN, '')
  .replace(/^[ \t]*\|[\s:|-]*-[\s:|-]*\|?[ \t]*$/gm, '')
  .replace(/^[ \t]*(?:#{1,3}[ \t]+|[-*•][ \t]+(?:\[[ xX]\][ \t]?)?|\d{1,3}[.)][ \t]+|\+[ \t]+|!>[ \t]*\S+[ \t]?|>[ \t]?|\\|(?:-{3,}|_{3,}|\*{3,})[ \t]*$)/gm, '')
  .replace(/^[ \t]*\|(.*?)\|?[ \t]*$/gm, (m, r) => r.split('|').map(c => c.trim()).join('  '))
  .replace(/<br>/g, ' ').replace(/<\/?u>/g, '').replace(/\[\[([^\]\n]{1,80})\]\]/g, '$1').replace(/\[([^\]\n]+)\]\(https?:[^)\s]+\)/g, '$1')
  .replace(new RegExp(`==\\{(?:${TC})\\}|==|~~|\\*\\*|\`|\\{(?:${TC})\\}|\\{\\/\\}`, 'g'), '').replace(/(^|[^\w*])\*([^*\n]+)\*/g, '$1$2')
  .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

// A note is a list of blocks, one per line: "# h1", "- list", "1. list", "- [ ] to-do", "+ toggle", "> quote",
// "!> 💡 callout", "---", ```code```, "| table |", "![caption|60](img:ID)"; two spaces of indent per nesting level.
const clampW = w => Math.max(20, Math.min(100, Math.round(w)));
const cellsOf = r => r.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
export function mdToBlocks(md) {
  const L = String(md ?? '').replace(/\r\n?/g, '\n').split('\n'), out = [];
  for (let i = 0; i < L.length; i++) {
    const raw = L[i], ws = raw.match(/^[ \t]*/)[0], s = raw.slice(ws.length), prev = out[out.length - 1];
    const ind = Math.min(Math.floor(ws.replace(/\t/g, '    ').length / 2), prev ? prev.ind + 1 : 0, 8);
    let m;
    if ((m = s.match(/^```\s*([\w+#.-]*)\s*$/))) {
      const code = [];
      while (++i < L.length && !/^\s*```\s*$/.test(L[i])) code.push(L[i].startsWith(ws) ? L[i].slice(ws.length) : L[i]);
      out.push({ t: 'code', ind, x: code.join('\n'), lang: m[1] });
    } else if (s.startsWith('|')) {
      const rows = [];
      for (; i < L.length && L[i].trim().startsWith('|'); i++) if (!/^\|[\s:|-]*-[\s:|-]*\|?$/.test(L[i].trim())) rows.push(cellsOf(L[i]));
      i--;
      const w = Math.max(...rows.map(r => r.length));
      out.push({ t: 'table', ind, rows: rows.map(r => [...r, ...Array(w - r.length).fill('')]) });
    } else if ((m = s.match(/^!\[([^\]\n]*)\]\(img:([\w-]{1,60})\)\s*$/))) {
      const [, cap, w] = m[1].match(/^(.*?)(?:\|(\d{2,3}))?$/);
      out.push({ t: 'img', ind, img: m[2], x: cap === 'image' ? '' : cap, w: w ? clampW(+w) : 100 });
    } else if ((m = s.match(/^(#{1,3})\s+(.*)$/))) out.push({ t: 'h' + m[1].length, ind, x: m[2] });
    else if ((m = s.match(/^[-*•]\s+\[([ xX])\]\s?(.*)$/))) out.push({ t: 'todo', ind, x: m[2], on: m[1] !== ' ' });
    else if ((m = s.match(/^[-*•]\s+(.*)$/))) out.push({ t: 'ul', ind, x: m[1] });
    else if ((m = s.match(/^\d{1,3}[.)]\s+(.*)$/))) out.push({ t: 'ol', ind, x: m[1] });
    else if ((m = s.match(/^\+\s+(.*)$/))) out.push({ t: 'toggle', ind, x: m[1] });
    else if ((m = s.match(/^!>\s*(\S+)\s?(.*)$/))) out.push({ t: 'callout', ind, ic: m[1], x: m[2] });
    else if ((m = s.match(/^>\s?(.*)$/))) out.push({ t: 'quote', ind, x: m[1] });
    else if (/^(-{3,}|_{3,}|\*{3,})$/.test(s)) out.push({ t: 'hr', ind });
    else out.push({ t: 'p', ind: s ? ind : 0, x: s.startsWith('\\') ? s.slice(1) : s });
  }
  return out.length ? out : [{ t: 'p', ind: 0, x: '' }];
}
const ESC_P = /^(\s|#{1,3}\s|[-*•+]\s|\d{1,3}[.)]\s|>|!>|```|\||!\[|\\|(-{3,}|_{3,}|\*{3,})$)/; // a paragraph that would read back as another block
export function blocksToMd(bs) {
  return bs.map(b => {
    const p = '  '.repeat(b.ind || 0), x = String(b.x ?? '').replace(/\n/g, '<br>');
    switch (b.t) {
      case 'h1': case 'h2': case 'h3': return p + '#'.repeat(+b.t[1]) + ' ' + x;
      case 'ul': return p + '- ' + x;
      case 'ol': return p + '1. ' + x;
      case 'todo': return p + `- [${b.on ? 'x' : ' '}] ` + x;
      case 'toggle': return p + '+ ' + x;
      case 'quote': return p + '> ' + x;
      case 'callout': return p + '!> ' + (b.ic || '💡') + ' ' + x;
      case 'hr': return p + '---';
      case 'code': return p + '```' + (b.lang || '') + '\n' + String(b.x ?? '').split('\n').map(l => p + l).join('\n') + '\n' + p + '```';
      case 'img': return p + `![${x.replace(/<br>/g, ' ').replace(/[[\]|]/g, ' ').trim()}${b.w && b.w < 100 ? '|' + clampW(b.w) : ''}](img:${b.img})`;
      case 'table': {
        const rows = b.rows?.length ? b.rows : [['']], row = r => p + '| ' + r.map(c => String(c ?? '').replace(/\|/g, '\\|').replace(/\n/g, '<br>')).join(' | ') + ' |';
        return [row(rows[0]), p + '|' + rows[0].map(() => ' --- ').join('|') + '|', ...rows.slice(1).map(row)].join('\n');
      }
      default: return p + (x && ESC_P.test(x) ? '\\' : '') + x;
    }
  }).join('\n');
}
// Inline marks → HTML for the editor: **bold** *italic* ~~strike~~ `code` <u>under</u> ==mark== =={blue}mark== {red}text{/} [[note]] [text](https://…)
const escH = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function inlineHtml(md) {
  const code = [];
  const s = escH(md).replace(/`([^`\n]+)`/g, (m, c) => `\u0000${code.push(c) - 1}\u0000`)
    .replace(/&lt;br&gt;/g, '<br>').replace(/&lt;u&gt;(.+?)&lt;\/u&gt;/g, '<u>$1</u>')
    .replace(/\[\[([^\]\n]{1,80})\]\]/g, '<a class="nl" data-note="$1" contenteditable="false">$1</a>')
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a class="xl" href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*\w])\*(?!\s)([^*\n]+?)\*(?!\*)/g, '$1<i>$2</i>').replace(/~~(.+?)~~/g, '<s>$1</s>')
    .replace(new RegExp(`==(?:\\{(${TC})\\})?(.+?)==`, 'g'), (m, c = 'yellow', x) => `<mark data-c="${c}" style="--mk:${ncol(c)}">${x}</mark>`)
    .replace(new RegExp(`\\{(${TC})\\}(.+?)\\{\\/\\}`, 'g'), (m, c, x) => `<span data-tc="${c}" style="color:${ncol(c)}">${x}</span>`);
  return s.replace(/\u0000(\d+)\u0000/g, (m, i) => `<code>${code[i]}</code>`);
}
export const linksIn = text => [...String(text || '').matchAll(/\[\[([^\]\n]{1,80})\]\]/g)].map(m => m[1].trim().toLowerCase());
export const hasPlan = d => !!(d && (d.bias || d.dol || d.levels || d.news || d.plan || d.rule || d.avoid || d.intention || d.routine?.length));
export const hasReview = d => !!(d && (d.well || d.improve || d.lesson || d.note || d.grade));

// ---------- any-unit series: f(t) → number (R, $ or %) ----------
export function statsU(ts, f) {
  const c = ts.filter(t => isClosed(t) && f(t) != null).sort(chrono), v = c.map(f);
  let cum = 0, peak = 0, low = 0, dd = 0;
  const pts = c.map((t, i) => { cum += v[i]; peak = Math.max(peak, cum); low = Math.min(low, cum); dd = Math.min(dd, cum - peak); return { t, v: v[i], cum, dd: cum - peak }; });
  const w = v.filter((x, i) => outcome(rOf(c[i])) === 'win'), l = v.filter((x, i) => outcome(rOf(c[i])) === 'loss');
  return { pts, tot: cum, avg: avg(v), avgWin: avg(w), avgLoss: avg(l), pf: sum(l) ? sum(w) / -sum(l) : sum(w) ? Infinity : null, peak, low, maxDD: dd, under: pts.length ? cum - peak : 0, best: v.length ? Math.max(...v) : null, worst: v.length ? Math.min(...v) : null };
}

// ---------- time zones ----------
const DTF = new Map();
const fmtIn = tz => DTF.get(tz) || DTF.set(tz, new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', weekday: 'short' })).get(tz);
export function partsIn(d, tz) { const p = {}; fmtIn(tz).formatToParts(d).forEach(x => (p[x.type] = x.type === 'weekday' ? x.value : +x.value)); p.hour %= 24; return p; }
const offMin = (d, tz) => { const p = partsIn(d, tz); return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(d.getTime() / 6e4) * 6e4) / 6e4; };
// The instant a wall-clock time happens in a zone (DST-safe).
export function wallTime(day, hm, tz) {
  const [y, m, d] = day.split('-').map(Number), [h, mi] = hm.split(':').map(Number), g = Date.UTC(y, m - 1, d, h, mi);
  const t = g - offMin(new Date(g), tz) * 6e4;
  return new Date(g - offMin(new Date(t), tz) * 6e4);
}
export const MARKETS = [
  { k: 'Asia', city: 'Tokyo', tz: 'Asia/Tokyo', open: '09:00', close: '18:00', c: 'var(--amber)' },
  { k: 'London', city: 'London', tz: 'Europe/London', open: '08:00', close: '17:00', c: 'var(--cyan)' },
  { k: 'New York', city: 'New York', tz: 'America/New_York', open: '08:00', close: '17:00', c: 'var(--green)' },
];
// ICT killzones in New York time, matching sessionAt.
export const KILLZONES = [['Asia', '20:00', '00:00'], ['London', '02:00', '05:00'], ['NY AM', '07:00', '11:00'], ['NY PM', '13:30', '16:00']];
// [from, to] instants of a daily window (wall times in tz) that overlap [a, b).
export function windowsIn(a, b, tz, open, close) {
  const out = [], day = ymd(new Date(a.getTime() - 2 * 864e5));
  for (let i = 0; i < 5; i++) {
    const d = addDays(day, i), f = wallTime(d, open, tz), t = wallTime(close <= open ? addDays(d, 1) : d, close, tz);
    if (t > a && f < b) out.push([new Date(Math.max(f, a)), new Date(Math.min(t, b)), f, t]); // the part inside a–b, then the whole window
  }
  return out;
}
export const isOpen = (m, now = new Date()) => { const p = partsIn(now, m.tz); if (p.weekday === 'Sat' || p.weekday === 'Sun') return false; const x = p.hour * 60 + p.minute, [o, c] = [m.open, m.close].map(s => +s.slice(0, 2) * 60 + +s.slice(3)); return x >= o && x < c; };

// ---------- readiness: six 1–10 ratings, unrated counts as 5 ----------
export const READY = ['Sleep', 'Energy', 'Focus', 'Calm', 'Confidence', 'Discipline'];
export const readiness = r => (r ? READY.reduce((s, k) => s + (r[k] || 5), 0) / READY.length : null);
export const readyWord = v => (v == null ? 'Not rated' : v >= 8 ? 'Prime' : v >= 6.5 ? 'Ready' : v >= 5 ? 'Needs work' : 'Sit out');

// ---------- streaks ----------
// Days in a row up to `end` (or up to the day before if `end` is missing) that are in the set. A weekend off never breaks a streak: the market is closed.
export function dayStreak(set, end) {
  for (let d = set.has(end) ? end : addDays(end, -1), n = 0; ; d = addDays(d, -1)) { if (set.has(d)) n++; else if (parseYmd(d).getDay() % 6) return n; }
}

// ---------- XP, ranks, achievements ----------
export const RANKS = [['Stardust', 0], ['Comet', 150], ['Satellite', 400], ['Moon', 900], ['Planet', 1800], ['Star', 3200], ['Pulsar', 5200], ['Quasar', 8000], ['Singularity', 12000]];
const ACH = [
  ['first', 'First light', 'Log your first trade', c => c.n >= 1], ['ten', 'Ten down', 'Log 10 trades', c => c.n >= 10],
  ['fifty', 'Half century', 'Log 50 trades', c => c.n >= 50], ['hundred', 'Centurion', 'Log 100 trades', c => c.n >= 100],
  ['plan7', 'Mapmaker', 'Write 7 day plans', c => c.plans >= 7], ['review7', 'Mirror', 'Write 7 day reviews', c => c.reviews >= 7],
  ['week1', 'Sunday ritual', 'Finish a weekly review', c => c.weeks >= 1], ['week4', 'Four Sundays', 'Finish 4 weekly reviews', c => c.weeks >= 4],
  ['clean10', 'Clean ten', '10 trades in a row with your rules kept', c => c.clean >= 10], ['green', 'Green week', 'A week in profit with 3+ trades', c => c.greenWeek],
  ['runner', 'Runner', 'Close a 3R+ winner', c => c.best >= 3], ['comeback', 'Comeback', 'A green day right after a red one', c => c.comeback],
  ['stops', 'Stop respecter', 'Honour your stop on 10 trades', c => c.stops >= 10], ['ready', 'Pre-flight', 'Rate your readiness on 5 days', c => c.rated >= 5],
  ['sniper', 'Sniper', 'Take 5 A+ trades', c => c.aplus >= 5], ['lab', 'Lab rat', 'Log 10 backtest trades', c => c.back >= 10],
  ['notes10', 'Librarian', 'Write 10 notes', c => c.notes >= 10], ['links', 'Constellation', 'Link notes together 3 times', c => c.links >= 3],
  ['streak5', 'Five in a row', 'Journal 5 days in a row', c => c.streak >= 5], ['study', 'Deep work', 'Study for 5 hours', c => c.study >= 300],
  ['habit7', 'One good week', 'Keep a habit 7 days in a row', c => c.hab.best >= 7], ['habit30', 'Thirty days', 'Keep a habit 30 days in a row', c => c.hab.best >= 30],
  ['habit66', 'Second nature', 'Keep a habit 66 days in a row', c => c.hab.best >= 66], ['flawless', 'Flawless week', '7 perfect habit days in a row', c => c.hab.perfectRun >= 7],
];
const chronoAll = ts => ts.slice().sort(chrono);
export function progress({ trades, days, notes, study = 0, hab = { done: 0, perfect: 0, perfectRun: 0, best: 0 } }) {
  const back = trades.filter(t => t.test === 'back').length;
  trades = trades.filter(t => t.test !== 'back'); // backtests earn their own badge, nothing else
  const ds = Object.values(days), wk = notes.filter(n => n.kind === 'week'), ns = notes.filter(n => n.kind !== 'week');
  const plans = ds.filter(hasPlan).length, reviews = ds.filter(hasReview).length, rated = ds.filter(d => d.ready && Object.keys(d.ready).length).length;
  const links = ns.reduce((s, n) => s + linksIn(n.body).length, 0);
  const xp = trades.reduce((s, t) => s + 10 + (t.imgIds?.length ? 3 : 0) + (t.notes ? 2 : 0) + (t.rules !== false ? 3 : 0), 0)
    + plans * 8 + reviews * 8 + rated * 5 + wk.length * 20 + ns.length * 5 + Math.floor(study / 5) + hab.done + hab.perfect * 5;
  let ri = 0;
  while (ri < RANKS.length - 1 && xp >= RANKS[ri + 1][1]) ri++;
  const [name, from] = RANKS[ri], next = RANKS[ri + 1];
  const c = chronoAll(trades);
  let clean = 0, run = 0;
  for (const t of c) { run = t.rules !== false ? run + 1 : 0; clean = Math.max(clean, run); }
  const byDay = new Map();
  for (const t of c) if (isClosed(t)) byDay.set(t.date, (byDay.get(t.date) || 0) + rOf(t));
  const dv = [...byDay].sort((a, b) => a[0].localeCompare(b[0]));
  const weeks = new Map();
  for (const t of c) { const m = mondayOf(t.date), w = weeks.get(m) || { n: 0, r: 0 }; w.n++; w.r += rOf(t) ?? 0; weeks.set(m, w); }
  const active = new Set([...trades.map(t => t.date), ...ds.filter(d => hasPlan(d) || hasReview(d)).map(d => d.date)]);
  let streak = 0;
  for (const d of active) if (!active.has(addDays(d, 1))) streak = Math.max(streak, dayStreak(active, d));
  const f = {
    n: trades.length, plans, reviews, rated, weeks: wk.length, notes: ns.length, links, clean, streak, study,
    comeback: dv.some(([, v], i) => i && v > 0.05 && dv[i - 1][1] < -0.05),
    greenWeek: [...weeks.values()].some(w => w.n >= 3 && w.r > 0), best: Math.max(0, ...c.map(t => rOf(t) ?? 0)),
    stops: trades.filter(t => t.exec?.stop === true).length, aplus: trades.filter(t => t.grade === 'A+').length, back, hab,
  };
  return { xp, rank: name, ri, next: next?.[0] || null, pct: next ? (xp - from) / (next[1] - from) : 1, toNext: next ? next[1] - xp : 0,
    ach: ACH.map(([id, nm, desc, test]) => ({ id, name: nm, desc, on: !!test(f) })) };
}

// ---------- habits: patterns that cost money ----------
const at = t => new Date(`${t.date}T${t.time || '12:00'}`).getTime();
const endAt = t => (t.timeOut ? new Date(`${t.date}T${t.timeOut}`).getTime() : at(t));
export function habits(ts, { maxTrades = 0, maxRiskPct = 0, account = 0 } = {}) {
  const c = chronoAll(ts), H = { revenge: [], tilt: [], fomo: [], over: [], hot: [], offhours: [], oversize: [] };
  const perDay = new Map();
  c.forEach((t, i) => {
    const prev = c[i - 1], sameDay = prev && prev.date === t.date, n = (perDay.get(t.date) || 0) + 1;
    perDay.set(t.date, n);
    const pr = prev && rOf(prev);
    if ((sameDay && pr != null && pr < -0.05 && at(t) - endAt(prev) <= 45 * 6e4) || t.exec?.revenge || (t.mistakes || []).includes('Revenge trade')) H.revenge.push(t);
    let losses = 0;
    for (let j = i - 1; j >= 0 && c[j].date === t.date && (rOf(c[j]) ?? 0) < -0.05; j--) losses++;
    if (losses >= 2) H.tilt.push(t);
    let wins = 0;
    for (let j = i - 1; j >= 0 && (rOf(c[j]) ?? 0) > 0.05; j--) wins++;
    if (wins >= 3) H.hot.push(t);
    if ((t.mistakes || []).includes('FOMO') || (t.emotions || []).includes('FOMO')) H.fomo.push(t);
    if ((maxTrades && n > maxTrades) || t.exec?.limit) H.over.push(t);
    if (t.session === 'Other') H.offhours.push(t);
    const rk = riskOf(t);
    if (account && maxRiskPct && rk && rk / account > maxRiskPct / 100) H.oversize.push(t);
  });
  const sumR = a => a.reduce((s, t) => s + (rOf(t) ?? 0), 0), sumU = a => a.reduce((s, t) => s + (usdOf(t) ?? 0), 0);
  return Object.fromEntries(Object.entries(H).map(([k, a]) => [k, { n: a.length, r: sumR(a), usd: sumU(a), avg: a.length ? sumR(a) / a.length : null, ts: a }]));
}

// ---------- exits: how far price went for and against a trade while it was open ----------
// t.hi and t.lo are the highest and lowest price you saw in the trade. In R, from prices alone; null for a side that isn't known.
export function excursion(t) {
  const sp = stopPts(t), d = dirOf(t);
  if (!sp || !d) return { mfe: null, mae: null };
  const at = p => ((p - t.entry) * d) / sp, out = has(t.exit) ? at(t.exit) : 0, far = d > 0 ? t.hi : t.lo, near = d > 0 ? t.lo : t.hi;
  return { mfe: has(far) ? Math.max(0, out, at(far)) : null, mae: has(near) ? Math.max(0, -out, -at(near)) : out <= -0.98 ? -out : null }; // a full stop-out went all the way by itself
}
const TARGETS = [1, 1.5, 2, 2.5, 3, 4, 5], STOPS = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
// What the same entries would have made with a fixed target, or with a tighter stop and the same money at risk (so a bigger size).
export function exitStats(ts) {
  const c = ts.filter(isClosed).map(t => ({ t, r: rOf(t), fee: riskOf(t) ? (t.fees || 0) / riskOf(t) : 0, ...excursion(t) })), add = (a, f) => a.reduce((s, x) => s + f(x), 0), e = 1e-9;
  const up = c.filter(x => x.mfe != null), dn = c.filter(x => x.mae != null), win = up.filter(x => x.r > 0.05), lose = up.filter(x => x.r < -0.05);
  const heat = dn.filter(x => x.r > 0.05).map(x => x.mae).sort((a, b) => a - b), best = add(win, x => x.mfe);
  return { both: up.filter(x => x.mae != null), kept: best ? Math.min(1, add(win, x => x.r) / best) : null, left: add(win, x => Math.max(0, x.mfe - x.r)),
    heat: heat.length ? heat[Math.ceil(heat.length * 0.9) - 1] : null, losers: lose.length, turned: lose.filter(x => x.mfe >= 1 - e).length,
    target: { n: up.length, now: add(up, x => x.r), list: TARGETS.map(k => ({ k, hit: up.filter(x => x.mfe >= k - e).length, tot: add(up, x => (x.mfe >= k - e ? k - x.fee : x.r)) })) },
    stop: { n: dn.length, now: add(dn, x => x.r), list: STOPS.map(s => ({ s, hit: dn.filter(x => x.mae >= s - e).length, tot: add(dn, x => (x.mae >= s - e ? -1 - x.fee / s : x.r / s)) })) } };
}

// ---------- findings: kinds of trades that did better or worse than all your others ----------
// dims: [id, t => name | names | nothing]. The gap in average R is measured against the normal spread of your trades (z);
// a small gap, or one from a handful of trades, is left out because luck explains it. Results: strongest first, no repeats.
export function findings(ts, dims, { min = 6, z0 = 2 } = {}) {
  const c = ts.filter(isClosed), rs = c.map(rOf), all = avg(rs), out = [];
  let checked = 0;
  if (c.length < min * 2) return { checked, list: [], n: c.length };
  const sd = Math.sqrt(sum(rs.map(r => (r - all) ** 2)) / (c.length - 1)), tot = sum(rs);
  for (const [dim, key] of dims) for (const g of group(c, key)) {
    const m = c.length - g.closed;
    if (g.k === '—' || g.closed < min || m < min) continue;
    checked++;
    const rest = (tot - g.totR) / m, z = sd ? (g.avgR - rest) / (sd * Math.sqrt(1 / g.closed + 1 / m)) : 0;
    if (Math.abs(z) >= z0) out.push({ dim, k: g.k, n: g.closed, avg: g.avgR, rest, z, win: g.win, tot: g.totR, ts: g.ts, set: new Set(g.ts) });
  }
  out.sort((a, b) => Math.abs(b.z) - Math.abs(a.z) || a.n - b.n);
  // Take away what each listed finding explains, then see whether the next one still stands. That drops "Tuesdays" when only
  // London on Tuesdays is bad, and "Shorts" once "Longs" is listed.
  const list = [], res = new Map(c.map((t, i) => [t, rs[i]]));
  for (const f of out) {
    const a = avg(f.ts.map(t => res.get(t))), b = avg(c.filter(t => !f.set.has(t)).map(t => res.get(t)));
    if (((a - b) * Math.sign(f.z)) / (sd * Math.sqrt(1 / f.n + 1 / (c.length - f.n))) < 1.5) continue;
    list.push(f); for (const t of f.ts) res.set(t, res.get(t) - (a - b));
  }
  return { checked, list, n: c.length };
}

// ---------- edge score 0–100 ----------
const clamp01 = v => Math.max(0, Math.min(1, v));
export function edgeScore(ts) {
  const s = stats(ts);
  if (!s.closed) return null;
  const days = new Map();
  for (const t of ts) if (isClosed(t)) days.set(t.date, (days.get(t.date) || 0) + rOf(t));
  const green = [...days.values()].filter(v => v > 0.05).length / days.size;
  const parts = [
    ['Expectancy', 0.35, clamp01(s.avgR + 0.5), `${s.avgR >= 0 ? '+' : ''}${s.avgR.toFixed(2)}R per trade`],
    ['Profit factor', 0.2, clamp01(((s.pf === Infinity ? 3 : s.pf ?? 0) - 0.5) / 2), s.pf == null ? '—' : s.pf === Infinity ? '∞' : s.pf.toFixed(2)],
    ['Consistency', 0.15, clamp01(green), `${Math.round(green * 100)}% green days`],
    ['Discipline', 0.15, clamp01(s.rules ?? 0), `${Math.round((s.rules ?? 0) * 100)}% rules kept`],
    ['Risk control', 0.15, clamp01(1 + s.maxDD / 10), `${s.maxDD.toFixed(1)}R max drawdown`],
  ];
  const raw = parts.reduce((a, [, w, v]) => a + w * v, 0) * 100, conf = Math.min(1, s.closed / 30);
  const score = Math.round(50 + (raw - 50) * conf);
  const verdict = score >= 75 ? 'Strong edge' : score >= 60 ? 'Edge forming' : score >= 45 ? 'Break-even zone' : 'No edge yet';
  return { score, raw, conf, verdict, parts: parts.map(([k, w, v, d]) => ({ k, w, v, d })), n: s.closed };
}

// ---------- prop: chance to pass, bootstrapped from your daily results ----------
export function passOdds(days, { target, dd, daily = 0, trailing = true, maxDays = 60, sims = 3000, rnd = Math.random }) {
  if (!days.length || !(target > 0) || !(dd > 0)) return null;
  let pass = 0, fail = 0, toPass = 0;
  for (let s = 0; s < sims; s++) {
    let bal = 0, peak = 0;
    for (let d = 1; d <= maxDays; d++) {
      const r = days[Math.floor(rnd() * days.length)];
      if (daily > 0 && r <= -daily) { fail++; break; }
      bal += r; peak = Math.max(peak, bal);
      if (bal <= (trailing ? peak : 0) - dd) { fail++; break; }
      if (bal >= target) { pass++; toPass += d; break; }
    }
  }
  return { pass: pass / sims, fail: fail / sims, days: pass ? toPass / pass : null };
}

// ---------- what if: which of these trades you would still have taken with extra rules on ----------
export function whatIf(ts, { stop = Infinity, max = Infinity, skip = () => false } = {}) {
  const day = new Map(), kept = new Set();
  for (const t of [...ts].sort(chrono)) {
    const d = day.get(t.date) || { n: 0, lost: 0 };
    if (skip(t) || d.n >= max || d.lost >= stop) continue;
    d.n++; if (outcome(rOf(t)) === 'loss') d.lost++;
    day.set(t.date, d); kept.add(t);
  }
  return kept;
}

// ---------- what the next n trades could look like: your own results, drawn again at random ----------
export function forecast(vals, { n = 50, sims = 2000, rnd = Math.random } = {}) {
  const at = [...Array(n + 1)].map(() => new Float64Array(sims)), dips = new Float64Array(sims), runs = new Float64Array(sims);
  for (let s = 0; s < sims; s++) {
    let sum = 0, peak = 0, run = 0;
    for (let i = 1; i <= n; i++) {
      const v = vals[Math.floor(rnd() * vals.length)];
      at[i][s] = sum += v; peak = Math.max(peak, sum); dips[s] = Math.max(dips[s], peak - sum);
      runs[s] = Math.max(runs[s], run = v < 0 ? run + 1 : 0);
    }
  }
  const up = at[n].filter(v => v > 1e-9).length / sims, q = (a, p) => a[Math.min(sims - 1, Math.floor(p * sims))];
  for (const a of [...at, dips, runs]) a.sort();
  return { bands: at.map(a => [0.1, 0.25, 0.5, 0.75, 0.9].map(p => q(a, p))), up, dip: q(dips, 0.5), dip90: q(dips, 0.9), run: q(runs, 0.5), run90: q(runs, 0.9) };
}

// ---------- CSV ----------
// A broker report has title lines above its table and more tables below: keep the first one with at least three known columns.
export function tableIn(rows, known) {
  const at = rows.slice(0, 80).findIndex(r => new Set(r.filter(c => known(c))).size >= 3);
  if (at < 1) return rows; // a plain file starts with its header
  const end = rows.findIndex((r, i) => i > at && r.filter(c => String(c).trim()).length < 2);
  return rows.slice(at, end < 0 ? undefined : end);
}
export function parseCSV(text) {
  text = String(text).replace(/^﻿/, '');
  const head = text.slice(0, text.indexOf('\n') + 1 || undefined), cnt = ch => head.split(ch).length - 1;
  const sep = [';', '\t'].find(ch => cnt(ch) > cnt(',')) || ',';
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); if (row.some(x => x.trim())) rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  row.push(cell); if (row.some(x => x.trim())) rows.push(row);
  return rows.map(r => r.map(x => x.trim()));
}
// A money cell or field: "$(1,250.50)" → -1250.5, "1.234,50" → 1234.5, "1,250" → 1250, "12,5" → 12.5.
// shortcut: a lone comma before exactly 3 digits ("150,125") reads as thousands and a lone dot as a decimal point; add a locale switch if a broker's file needs the other reading.
export function money(v) {
  let s = String(v ?? '').replace(/[\s$€£]/g, '').replace(/−/g, '-');
  const neg = /^\(.*\)$/.test(s);
  s = s.replace(/[()]/g, '');
  const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
  s = c >= 0 && d >= 0 ? (c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')) // whichever comes last is the decimal point
    : /^[-+]?[1-9]\d{0,2}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  const x = s === '' ? NaN : +s;
  return Number.isFinite(x) ? (neg ? -Math.abs(x) : x) : null;
}
// A file's date and time read in another zone → local [date, 'HH:MM']. 'server' is MT4/MT5 broker time:
// New York time + 7 h (GMT+2 in winter, GMT+3 in summer), so its midnight is the New York close.
export function localFrom(date, time, zone) {
  if (!zone || zone === 'local' || !/^\d{4}-\d\d-\d\d$/.test(date || '') || !/^\d\d:\d\d$/.test(time || '')) return [date, time];
  const w = new Date(`${date}T${time}:00Z`);
  if (zone === 'server') w.setUTCHours(w.getUTCHours() - 7);
  const d = zone === 'utc' ? w : wallTime(w.toISOString().slice(0, 10), w.toISOString().slice(11, 16), 'America/New_York');
  return [ymd(d), `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`];
}
