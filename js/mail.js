// Mailbox: notes the app writes to you from your own journal (nothing is sent or received). Read ids live in cfg.mailRead.
import { S, cfg, saveCfg } from './db.js';
import { track, habitXp } from './habitlog.js';
import { progress, mondayOf, addDays, hasPlan, dayStreak, rOf, isClosed } from './core.js';
import { $, esc, icon, sheet, today, dateLabel, closeLayer, timeIn } from './ui.js';
import { cal } from './markets.js';

const nyNow = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value])); return { wd: p.weekday, h: +p.hour }; };
const MILES = [3, 5, 10, 20, 30, 50, 100];

// Every message has a stable id, so reading it once keeps it read.
export function messages() {
  const td = today(), out = [], add = (id, ic, title, body, act = '') => out.push({ id, ic, title, body, act });
  const live = S.trades.filter(t => t.test !== 'back');
  add('v3', 'sparkle', 'Welcome to Terminal v3',
    'A new home: widgets you can rearrange, a Start session cockpit, Markets with a live calendar, a Prop desk, a Study room, share cards, Looks and this mailbox. Press Ctrl K to find anything.', 'data-act="customize"');
  add('v4', 'habits', 'New: Habits', 'Track what you do every day: streaks, a score for your discipline, a year at a glance, and what it does for your trading. Some habits fill themselves in from your journal.', 'data-go="habits"');
  add('v4-look', 'orbit', 'New: live inside the black hole', 'Open Looks and pick one of twelve black holes. It lives behind every page and on your notes map, and you can tune its colours.', 'data-act="looks"');
  if (S.habits.length) {
    const T = track(), D = T.day(td), left = T.live.filter(h => T.state(h, td).s === 'open');
    if (new Date().getHours() >= 19 && left.length && D.n) add('hab-' + td, 'habits', `${left.length} habit${left.length > 1 ? 's' : ''} left today`, `${left.slice(0, 4).map(h => h.name).join(', ')}${left.length > 4 ? ' and more' : ''}. There is still time.`, 'data-go="habits"');
    for (const h of T.live) { const s = T.streak(h), m = [7, 21, 30, 66, 100, 365].filter(x => s.cur >= x).pop(); if (m) add(`hab-${h.id}-${m}-${s.runs.at(-1).from}`, 'flame', `${h.name}: ${m} ${s.unit}s in a row`, s.cur > m ? `You are at ${s.cur} now.` : 'Keep it going.', 'data-go="habits"'); }
  }
  if (S.trades.length >= 5 && Date.now() - (cfg.lastBackup || 0) > 14 * 864e5)
    add('backup-' + mondayOf(td), 'download', 'Time for a backup', 'Your journal lives only on this device. One click saves everything, charts included, to a file.', 'data-act="backup"');
  const lastMon = addDays(mondayOf(td), -7), wd = new Date().getDay();
  if ((wd === 0 || wd === 6 || wd === 1) && live.some(t => t.date >= lastMon && t.date < addDays(lastMon, 7))
    && !S.notes.some(n => n.kind === 'week' && n.week === lastMon && (n.best || n.worst || n.patterns || n.focus)))
    add('week-' + lastMon, 'calendar', 'Your weekly review is waiting', `Five minutes on the week of ${dateLabel(lastMon, { day: 'numeric', month: 'short' })}: what worked, what to drop, one focus for next week.`, `data-act="week" data-week="${lastMon}"`);
  const red = cal().filter(e => e.impact === 'High' && e.at > Date.now() - 36e5 && new Date(e.at).toDateString() === new Date().toDateString());
  if (red.length) add('red-' + td, 'alert', `${red.length} red folder${red.length > 1 ? 's' : ''} today`, red.slice(0, 4).map(e => `${timeIn(null, new Date(e.at))} ${e.country} ${e.title}`).join(' · '), 'data-go="markets"');
  const n = nyNow();
  if (!['Sat', 'Sun'].includes(n.wd) && n.h < 16 && !hasPlan(S.days[td]))
    add('plan-' + td, 'target', 'No plan for today yet', 'Bias, draw on liquidity, one rule. Two minutes before the open beats an hour of regret after it.', 'data-go="session"');
  const todayR = live.filter(t => t.date === td && isClosed(t)).reduce((s, t) => s + (rOf(t) || 0), 0);
  if (cfg.dailyLossR && todayR <= -cfg.dailyLossR)
    add('limit-' + td, 'shield', 'Daily loss limit reached', `You are at ${todayR.toFixed(2)}R today, past your ${cfg.dailyLossR}R limit. The best trade now is no trade.`, 'data-go="session"');
  const journaled = new Set([...Object.values(S.days).filter(d => hasPlan(d) || d.grade || d.lesson).map(d => d.date), ...live.map(t => t.date)]);
  const streak = dayStreak(journaled, td), mile = MILES.filter(m => streak >= m).pop();
  if (mile) add('streak-' + mile, 'flame', `${mile} days in a row`, `You have journaled ${streak} days straight. Streaks build the habit; the habit builds the edge.`, 'data-act="profile"');
  const p = progress({ trades: S.trades, days: S.days, notes: S.notes, study: cfg.study.min, hab: habitXp() });
  if (p.ri > 0) add('rank-' + p.rank, 'trophy', `New rank: ${p.rank}`, `${p.xp.toLocaleString('en-US')} XP so far.${p.next ? ` ${p.toNext.toLocaleString('en-US')} XP to ${p.next}.` : ' The top of the ladder.'}`, 'data-act="profile"');
  for (const a of p.ach.filter(x => x.on)) add('ach-' + a.id, 'star', `Achievement: ${a.name}`, a.desc + '.', 'data-act="profile"');
  return out;
}
export const unread = () => { const r = new Set(cfg.mailRead); return messages().filter(m => !r.has(m.id)).length; };
const markRead = ids => { cfg.mailRead = [...new Set([...cfg.mailRead, ...ids])].slice(-400); saveCfg(); dispatchEvent(new Event('mail')); };

export function openMail() {
  const { body } = sheet(`<div class="sheet-h"><b>Mailbox</b><div style="display:flex;gap:6px"><button class="btn sm ghost" id="mr">Mark all read</button><button class="btn sm" data-close>Close</button></div></div><div class="sheet-b" id="mb"></div>`, { cls: 'narrow' });
  const draw = () => {
    const r = new Set(cfg.mailRead), ms = messages().sort((a, b) => r.has(a.id) - r.has(b.id));
    $('#mb', body).innerHTML = ms.length ? ms.map(m => `<button class="mail ${r.has(m.id) ? '' : 'new'}" data-mid="${esc(m.id)}"><span class="li-ic ${r.has(m.id) ? '' : 'acc'}">${icon(m.ic, 16)}</span><span><b>${esc(m.title)}</b><p>${esc(m.body)}</p></span></button>`).join('')
      : '<p class="empty">Nothing here. Messages appear when there is something worth your attention.</p>';
  };
  draw();
  $('#mr', body).onclick = () => { markRead(messages().map(m => m.id)); draw(); };
  $('#mb', body).addEventListener('click', e => {
    const b = e.target.closest('.mail');
    if (!b) return;
    const m = messages().find(x => x.id === b.dataset.mid);
    markRead([b.dataset.mid]);
    if (!m?.act) return draw();
    // Run the message's own data-act / data-go once the mailbox has closed.
    const t = document.createElement('button');
    t.hidden = true;
    m.act.replace(/data-([\w-]+)="([^"]*)"/g, (_, k, v) => t.setAttribute('data-' + k, v));
    closeLayer().then(() => { document.body.append(t); t.click(); t.remove(); });
  });
}
