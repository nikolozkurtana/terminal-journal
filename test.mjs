// Run: node test.mjs   (sets its own time zone for the session checks)
process.env.TZ = 'Asia/Tbilisi';
const assert = (await import('node:assert')).default;
const J = await import('./js/core.js');

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);

// Price R, long and short
near(J.rOf({ entry: 100, stop: 90, exit: 120 }), 2);
near(J.rOf({ entry: 100, stop: 110, exit: 85 }), 1.5);
near(J.rOf({ entry: 100, stop: 110, exit: 110 }), -1);
assert.strictEqual(J.rOf({ entry: 100, stop: 100, exit: 1 }), null);
assert.strictEqual(J.rOf({ entry: 100, stop: 90 }), null);
near(J.plannedRR({ entry: 100, stop: 110, target: 70 }), 3);

// Futures: 2 MNQ ($2/pt), 20pt stop → $80 risk; exit +45pt → $180 − $4 fees = $176 → 2.2R net
const f = { entry: 21500, stop: 21480, exit: 21545, contracts: 2, pv: 2, fees: 4 };
near(J.riskOf(f), 80); near(J.usdOf(f), 176); near(J.rOf(f), 2.2);
// Short futures: 1 NQ, entry 21500 stop 21510, exit 21480 → +$400
near(J.usdOf({ entry: 21500, stop: 21510, exit: 21480, contracts: 1, pv: 20 }), 400);
// Legacy/CFD: manual risk $ + price R
near(J.usdOf({ entry: 100, stop: 90, exit: 120, risk: 50 }), 100);
// Manual P&L overrides prices
near(J.rOf({ entry: 100, stop: 90, exit: 120, risk: 50, pnl: 75 }), 1.5);
// Position size
assert.strictEqual(J.sizeFor(25, 20, 2), 0);
assert.strictEqual(J.sizeFor(25, 5, 2), 2);
assert.strictEqual(J.sizeFor(40, 20, 2), 1);

// Stats: +2, −1, −1, BE, open
const ts = [
  { date: '2026-12-01', time: '10:00', entry: 100, stop: 90, exit: 120, risk: 50, rules: true, setup: 'A', mistakes: [] },
  { date: '2026-12-02', time: '10:00', entry: 100, stop: 90, exit: 90, risk: 50, rules: false, setup: 'B', mistakes: ['FOMO'] },
  { date: '2026-12-02', time: '11:00', entry: 100, stop: 90, exit: 90, risk: 50, rules: true, setup: 'A', mistakes: ['FOMO', 'Moved stop'] },
  { date: '2026-12-03', time: '10:00', entry: 100, stop: 90, exit: 100, risk: 50, rules: true, setup: 'A' },
  { date: '2026-12-04', time: '10:00', entry: 100, stop: 90, rules: true, setup: 'A' },
];
const s = J.stats(ts);
assert.deepStrictEqual([s.n, s.closed, s.open, s.w, s.l, s.be], [5, 4, 1, 1, 2, 1]);
near(s.win, 1 / 3); near(s.totR, 0); near(s.maxDD, -2); near(s.pf, 1);
assert.deepStrictEqual([s.winStreak, s.lossStreak], [1, 2]);
near(s.rBroke, -1); near(s.rules, 0.8);
assert.deepStrictEqual(Object.fromEntries(J.group(ts, 'setup').map(g => [g.k, g.n])), { A: 4, B: 1 });
assert.deepStrictEqual(Object.fromEntries(J.group(ts, t => t.mistakes || []).map(g => [g.k, g.n])), { FOMO: 2, 'Moved stop': 1 });
assert.deepStrictEqual(J.equity(ts).map(p => [p.cum, p.dd]), [[2, 0], [1, -1], [0, -2], [0, -2]]);
assert.deepStrictEqual(J.histogram([-1, -1, 0, 2.2], 1, -2, 3).map(b => b.n), [0, 2, 1, 0, 1]);

// Dates
assert.strictEqual(J.mondayOf('2026-12-10'), '2026-12-07');
assert.strictEqual(J.mondayOf('2026-12-13'), '2026-12-07');
assert.strictEqual(J.addDays('2026-12-31', 1), '2027-01-01');
assert.strictEqual(J.minutesBetween('10:15', '11:05'), 50);
assert.strictEqual(J.minutesBetween('23:50', '00:10'), 20);

// Sessions: Tbilisi (UTC+4) → New York (UTC−5 in December) is −9h
assert.strictEqual(J.sessionAt('2026-12-07', '16:30'), 'NY AM');  // 07:30 NY
assert.strictEqual(J.sessionAt('2026-12-07', '11:30'), 'London'); // 02:30 NY
assert.strictEqual(J.sessionAt('2026-12-07', '23:00'), 'NY PM');  // 14:00 NY
assert.strictEqual(J.sessionAt('2026-12-08', '05:30'), 'Asia');   // 20:30 NY
assert.strictEqual(J.sessionAt('2026-12-07', '14:00'), 'Other');  // 05:00 NY

assert.deepStrictEqual(J.linksIn('see [[Silver Bullet]] and [[ FVG rules ]]'), ['silver bullet', 'fvg rules']);
assert.ok(J.hasPlan({ intention: 'Only A+' }) && !J.hasPlan({}) && J.hasReview({ grade: 'A' }));

// Imported side when there's no stop; a stop still decides
assert.strictEqual(J.dirOf({ entry: 100, side: -1 }), -1);
assert.strictEqual(J.dirOf({ entry: 100, stop: 90, side: -1 }), 1);
near(J.usdOf({ entry: 26585.75, exit: 26591.5, side: -1, contracts: 0.4641, pv: 1 }), -2.668575, 1e-6);

// Money cells from broker files and form fields
assert.deepStrictEqual(['$(1,250.50)', '1,250', '1,250,000', '+1,250', '12,5', '0,125', '21000,25', '1.234,50', '1,234.50', '-40', '−40', '$51.00', '(40.00)', '', '—'].map(J.money),
  [-1250.5, 1250, 1250000, 1250, 12.5, 0.125, 21000.25, 1234.5, 1234.5, -40, -40, 51, -40, null, null]);

// File times → local (Tbilisi is UTC+4 all year)
assert.deepStrictEqual(J.localFrom('2026-12-01', '17:35', 'server'), ['2026-12-01', '19:35']); // MT5 in winter, GMT+2: 10:35 New York
assert.deepStrictEqual(J.localFrom('2026-07-01', '17:35', 'server'), ['2026-07-01', '18:35']); // in summer, GMT+3: still 10:35 New York
assert.strictEqual(J.sessionAt(...J.localFrom('2026-12-01', '17:35', 'server')), 'NY AM');
assert.deepStrictEqual(J.localFrom('2026-12-01', '23:30', 'utc'), ['2026-12-02', '03:30']);
assert.deepStrictEqual(J.localFrom('2026-12-04', '15:30', 'ny'), ['2026-12-05', '00:30']); // a late NY PM trade lands on Saturday here
assert.deepStrictEqual(J.localFrom('2026-12-04', '15:30', 'local'), ['2026-12-04', '15:30']);
assert.deepStrictEqual(J.localFrom('2026-12-04', '', 'server'), ['2026-12-04', '']);

// Note pictures: found in the text, left out of previews
const nb = '## Setup\nLook here ![image](img:nimg-a1)\n\n\n\n![x](img:nimg-b2) **done**';
assert.deepStrictEqual(J.noteImgs(nb), ['nimg-a1', 'nimg-b2']);
assert.strictEqual(J.notePlain(nb), 'Setup\nLook here\n\n done');
assert.deepStrictEqual(J.noteImgs('![image](img:../x)'), []);
// note blocks: every kind survives a round trip, old plain notes still read, inline marks render safely
const doc = ['# Title', 'Plain **bold** *it* ~~gone~~ `c` ==hl== =={blue}b== {red}r{/} [[Order Blocks]] [site](https://x.com/a?b=1&c=2)', '- one',
  '  1. nested', '- [ ] open', '- [x] done', '+ Toggle', '  hidden child', '> quote', '!> ⚠️ careful', '---', '```js', 'const a = 1;', '  indented', '```',
  '| A | B |', '| --- | --- |', '| 1 | x\\|y |', '![chart|60](img:nimg-1)', '![image](img:nimg-2)', '\\- not a list', '', '## End'].join('\n');
const bl = J.mdToBlocks(doc);
assert.deepStrictEqual(bl.map(b => b.t), ['h1', 'p', 'ul', 'ol', 'todo', 'todo', 'toggle', 'p', 'quote', 'callout', 'hr', 'code', 'table', 'img', 'img', 'p', 'p', 'h2']);
assert.deepStrictEqual([bl[3].ind, bl[7].ind, bl[5].on, bl[9].ic, bl[11].x, bl[11].lang], [1, 1, true, '⚠️', 'const a = 1;\n  indented', 'js']);
assert.deepStrictEqual(bl[12].rows, [['A', 'B'], ['1', 'x|y']]);
assert.deepStrictEqual([bl[13].x, bl[13].w, bl[14].x, bl[14].w, bl[15].x], ['chart', 60, '', 100, '- not a list']);
assert.deepStrictEqual(J.mdToBlocks(J.blocksToMd(bl)), bl);
assert.deepStrictEqual(J.noteImgs(J.blocksToMd(bl)), ['nimg-1', 'nimg-2']);
assert.deepStrictEqual(J.linksIn(J.blocksToMd(bl)), ['order blocks']);
assert.strictEqual(J.mdToBlocks('  x\n      deep')[1].ind, 1); // indent never skips a level
const ih = J.inlineHtml('**b** *i* `<b>` [[A & B]] [x](https://e.com/?q="1") [y](javascript:alert(1)) <img src=x> =={red}m== {blue}t{/}');
assert.ok(ih.includes('<b>b</b>') && ih.includes('<i>i</i>') && ih.includes('<code>&lt;b&gt;</code>') && ih.includes('data-note="A &amp; B"'));
assert.ok(ih.includes('href="https://e.com/?q=&quot;1&quot;"') && !ih.includes('href="javascript') && ih.includes('&lt;img') && !ih.includes('<img'));
assert.ok(ih.includes('<mark data-c="red" style="--mk:#ff5468">m</mark>') && ih.includes('<span data-tc="blue" style="color:#6aa5ff">t</span>'));
// colours: a name or any #rrggbb; nothing else ever reaches the style attribute
const ic = J.inlineHtml('{#A1b2C3}x{/} =={teal}y== {#12}z{/} {red;x:1}w{/} {url(x)}v{/}');
assert.ok(ic.includes('<span data-tc="#A1b2C3" style="color:#A1b2C3">x</span>') && ic.includes('<mark data-c="teal" style="--mk:#2dd4bf">y</mark>'));
assert.strictEqual(ic.match(/data-tc=/g).length, 1);
assert.strictEqual(J.notePlain('{#a1b2c3}x{/} =={pink}y== {lime}z{/}'), 'x y z');
assert.strictEqual(J.notePlain('- [ ] **Wait** for [[Liquidity]]\n!> 💡 ==Patience== pays\n| a | b |\n| --- | --- |\n```\ncode\n```'), 'Wait for Liquidity\nPatience pays\na  b\n\ncode');

// Gemini: newest stable Flash first, a model out of quota hands over to the next, a bad key stops at once
const LS = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => LS.get(k) ?? null, setItem: (k, v) => LS.set(k, String(v)), removeItem: k => LS.delete(k) } });
const AI = await import('./js/ai.js'), hit = [];
const reply = (status, body) => ({ ok: status < 300, status, json: async () => body });
let mode = 'quota';
globalThis.fetch = async (url, o) => {
  hit.push([url.replace(/^.*v1beta\//, ''), o.headers['x-goog-api-key']]);
  if (url.includes('/models?')) return reply(200, { models: ['gemini-2.5-flash', 'gemini-3.6-flash', 'gemini-3.6-flash-lite', 'gemini-3-flash-preview', 'gemini-flash-latest', 'gemini-3.6-pro']
    .map(n => ({ name: 'models/' + n, supportedGenerationMethods: ['generateContent'] })).concat({ name: 'models/text-embedding-004', supportedGenerationMethods: ['embedContent'] }) });
  if (mode === 'badkey') return reply(400, { error: { message: 'API key not valid. Please pass a valid API key.' } });
  if (url.includes('gemini-3.6-flash:')) return reply(429, { error: { message: 'Resource exhausted' } });
  return reply(200, { candidates: [{ content: { parts: [{ text: '{"summary":"ok"}' }] } }] });
};
AI.setAiKey(' test-key ');
const got = await AI.askJSON('sys', 'text', { type: 'object' });
assert.deepStrictEqual(got, { data: { summary: 'ok' }, model: 'gemini-2.5-flash' });
assert.deepStrictEqual(hit.map(h => h[0]), ['models?pageSize=1000', 'models/gemini-3.6-flash:generateContent', 'models/gemini-2.5-flash:generateContent']);
assert.ok(hit.every(h => h[1] === 'test-key'));
assert.strictEqual(LS.get('gemini-model'), 'gemini-2.5-flash');
mode = 'badkey'; hit.length = 0;
await assert.rejects(AI.askJSON('sys', 'text', {}), /refused this key/);
assert.strictEqual(hit.length, 2); // the list, then the remembered model, then stop
AI.setAiKey('');
assert.strictEqual(AI.aiKey(), ''); assert.ok(!LS.has('gemini-model'));

// Backtests earn the Lab rat badge and nothing else: no XP, streaks or result badges
const bts = [...Array(12)].map((_, i) => ({ date: J.addDays('2025-03-03', i), entry: 100, stop: 90, exit: 150, grade: 'A+', test: 'back' }));
const p0 = J.progress({ trades: ts, days: {}, notes: [] }), p1 = J.progress({ trades: [...ts, ...bts], days: {}, notes: [] });
assert.strictEqual(p1.xp, p0.xp);
assert.deepStrictEqual(p1.ach.filter((a, i) => a.on !== p0.ach[i].on).map(a => a.id), ['lab']);
// A weekend off keeps a streak; a missed weekday ends it (2025-03-07 is a Friday)
assert.strictEqual(J.dayStreak(new Set(['2025-03-06', '2025-03-07', '2025-03-10']), '2025-03-11'), 3);
assert.strictEqual(J.dayStreak(new Set(['2025-03-06', '2025-03-10']), '2025-03-10'), 1);

// Pictures of deleted notes: only old, unmentioned ones that were made for notes
const now = Date.now(), pid = (p, days) => p + '-' + (now - days * 864e5).toString(36) + 'abcdef', used = pid('nimg', 30);
assert.deepStrictEqual(J.orphans([used, pid('nimg', 9), pid('nimg', 2), pid('ncov', 30), 'bg', pid('chart', 30)], `![](img:${used})`, now), [pid('nimg', 9), pid('ncov', 30)]);

// Findings: 20 London winners and 20 Asia losers are one finding (Asia is its mirror image), and an even split of the same trades is none
const mix = [...Array(40)].map((_, i) => ({ date: J.addDays('2025-03-03', i), entry: 100, stop: 90, exit: i % 2 ? (i % 4 === 1 ? 130 : 120) : (i % 4 ? 90 : 95), session: i % 2 ? 'London' : 'Asia', setup: i % 8 < 4 ? 'a' : 'b' }));
const fd = J.findings(mix, [['session', t => t.session], ['setup', t => t.setup]]);
assert.strictEqual(fd.checked, 4);
assert.deepStrictEqual(fd.list.map(f => f.dim), ['session']);
near(fd.list[0].k === 'London' ? fd.list[0].avg : -fd.list[0].avg, fd.list[0].k === 'London' ? 2.5 : 0.75);
// The wider group goes when only its narrower part does well, and stays when the rest of it does well too
const part = [...Array(60)].map((_, i) => ({ date: J.addDays('2025-03-03', i), entry: 100, stop: 90, exit: i < 10 ? 130 : i % 2 ? 110 : 90, wide: i < 20 ? 'w' : 'x', slim: i < 10 ? 's' : 'y' })), two = [['wide', t => t.wide], ['slim', t => t.slim]];
assert.deepStrictEqual(J.findings(part, two).list.map(f => f.k), ['s']);
assert.deepStrictEqual(J.findings(part.map((t, i) => (i >= 10 && i < 20 ? { ...t, exit: 125 } : t)), two).list.length, 1);
// Exits: how far a trade went each way, and the what-ifs
const xl = { date: '2025-03-03', entry: 100, stop: 90, exit: 120, hi: 130, lo: 95 }, xs = { ...xl, stop: 110, exit: 90, hi: 104, lo: 70 }, xx = { ...xl, exit: 90, hi: 112, lo: null };
assert.deepStrictEqual(J.excursion(xl), { mfe: 3, mae: 0.5 });
assert.deepStrictEqual(J.excursion(xs), { mfe: 3, mae: 0.4 });
assert.deepStrictEqual(J.excursion(xx), { mfe: 1.2, mae: 1 }); // stopped out: the low is implied
assert.deepStrictEqual(J.excursion({ ...xl, hi: null, lo: null }), { mfe: null, mae: null });
const xe = J.exitStats([xl, xx]), xt = (k, v) => +xe[k].list.find(x => x[k === 'stop' ? 's' : 'k'] === v).tot.toFixed(3);
assert.deepStrictEqual([xe.target.now, xt('target', 1), xt('target', 2), xt('target', 3), xt('stop', 0.4), xt('stop', 0.6)], [1, 2, 1, 2, -2, 2.333]);
assert.deepStrictEqual([xe.turned, xe.losers, xe.heat, xe.left, +xe.kept.toFixed(3)], [1, 1, 0.5, 1, 0.667]);
assert.deepStrictEqual(J.findings(mix.slice(0, 5), [['session', t => t.session]]).list, []);
// Year view: totals per day and the longest run of green days, whatever order the trades come in
const dpt = (date, v) => ({ t: { date }, v }), dt = J.dayTotals([dpt('2025-03-05', 2), dpt('2025-03-03', 1), dpt('2025-03-03', -0.5), dpt('2025-03-06', -1), dpt('2025-03-07', 1), dpt('2025-03-04', 1)]);
assert.deepStrictEqual([dt.days['2025-03-03'], dt.run], [{ v: 0.5, n: 2 }, 3]);
// The next n trades: a sure winner only climbs; win, loss, win, loss dips by one and ends flat
const fw = J.forecast([1], { n: 4, sims: 3 }); assert.deepStrictEqual([fw.bands.length, fw.bands[4], fw.up, fw.dip90, fw.run90], [5, [4, 4, 4, 4, 4], 1, 0, 0]);
let fi = 0; const fz = J.forecast([1, -1], { n: 4, sims: 3, rnd: () => (fi++ % 2) / 2 }); assert.deepStrictEqual([fz.bands[4][2], fz.bands[1][0], fz.up, fz.dip, fz.run], [0, 1, 0, 1, 1]);
// A broker report: title lines above, the Orders table below; a plain file stays as it is
const rep = [['Report'], ['Name:', 'x'], ['Time', 'Symbol', 'Type', 'Price'], ['1', 'NQ', 'buy', '2'], ['Orders', ''], ['Time', 'Symbol', 'Type', 'Price'], ['1', 'NQ', 'buy', '2']], kn = c => ['Time', 'Symbol', 'Type', 'Price'].includes(c);
assert.deepStrictEqual(J.tableIn(rep, kn), rep.slice(2, 4)); assert.strictEqual(J.tableIn(rep.slice(2), kn).length, 5);
// What if: a day stops after a loss, a skipped trade never counts towards the day's limit, and no rules keep everything
const wt = (date, time, r) => ({ date, time, pnl: r * 100, risk: 100 }), w1 = wt('2026-01-05', '10:00', -1), w2 = wt('2026-01-05', '11:00', 2), w3 = wt('2026-01-06', '10:00', 1), w4 = wt('2026-01-06', '11:00', 1), wAll = [w4, w2, w3, w1];
assert.deepStrictEqual([J.whatIf(wAll).size, [...J.whatIf(wAll, { stop: 1 })], [...J.whatIf(wAll, { max: 1 })], [...J.whatIf(wAll, { max: 1, skip: t => t === w1 })]], [4, [w1, w3, w4], [w1, w3], [w2, w3]]);
// Profit factor follows the unit: +8R on $1 of risk and -1R on $100 is a losing pair in dollars
const pa = [{ date: '2026-01-05', pnl: 8, risk: 1 }, { date: '2026-01-06', pnl: -100, risk: 100 }];
assert.deepStrictEqual([J.statsU(pa, J.rOf).pf, J.statsU(pa, J.usdOf).pf, J.statsU(pa, J.rOf).pf === J.stats(pa).pf, J.statsU([], J.rOf).pf, J.statsU(pa.slice(0, 1), J.rOf).pf], [8, 0.08, true, null, Infinity]);
// Habits. 2026-01-05 is a Monday; "today" is Wednesday the 14th
const HB = await import('./js/habitcore.js');
const hab = (id, o = {}) => ({ id, name: id, kind: 'check', goal: 1, freq: 'daily', created: '2026-01-05', w: 1, ...o }), logs = o => Object.fromEntries(Object.entries(o).map(([d, v]) => ['2026-01-' + d, v]));
const track = (habits, log, extra) => HB.tracker({ habits, log: logs(log), today: '2026-01-14', ...extra }), yes = id => ({ v: { [id]: 1 } });
{ // a miss ends a streak, a skip and an unfinished today don't, the small version keeps it, half a goal doesn't
  const h = hab('a'), T = track([h], { '05': yes('a'), '06': yes('a'), '08': yes('a'), '09': { skip: { a: 'ill' } }, 10: yes('a'), 11: { v: {}, mini: { a: 1 } }, 12: yes('a'), 13: yes('a') });
  const s = T.streak(h); assert.deepStrictEqual([s.cur, s.best, T.state(h, '2026-01-07').s, T.state(h, '2026-01-09').s, T.state(h, '2026-01-14').s], [5, 5, 'miss', 'skip', 'open']);
  assert.deepStrictEqual([T.rate(h, '2026-01-05', '2026-01-14').n, T.rate(h, '2026-01-05', '2026-01-14').kept, T.total(h)], [8, 7, 7]);
  const w = hab('w', { kind: 'count', goal: 3 }), W = track([w], { 12: { v: { w: 1 } }, 13: { v: { w: 5 } } }); near(W.state(w, '2026-01-12').p, 1 / 3); assert.strictEqual(W.state(w, '2026-01-13').p, 1); assert.strictEqual(W.streak(w).cur, 1);
}
{ // avoid: kept unless a slip over the limit is logged, and a slip shows at once
  const h = hab('s', { kind: 'avoid', goal: 1 }), T = track([h], { 10: { v: { s: 1 } }, 12: { v: { s: 2 } }, 14: { v: { s: 2 } } });
  assert.deepStrictEqual(['2026-01-10', '2026-01-11', '2026-01-12', '2026-01-13', '2026-01-14'].map(d => T.state(h, d).s), ['done', 'done', 'miss', 'done', 'miss']); assert.strictEqual(T.streak(h).cur, 0);
}
{ // three times a week: free while there is slack, due when there is none, extra on top; weeks make the streak
  const h = hab('g', { freq: 'week', n: 3 }), T = track([h], { '05': yes('g'), '06': yes('g'), '08': yes('g'), '09': yes('g'), 12: yes('g') });
  assert.deepStrictEqual(['07', '09', '10', '13', '14'].map(d => T.state(h, '2026-01-' + d).s), ['free', 'extra', 'free', 'free', 'free']); assert.deepStrictEqual([T.streak(h).cur, T.streak(h).unit], [1, 'week']);
  const M = track([h], {}); assert.deepStrictEqual(['05', '08', '09', '11'].map(d => M.state(h, '2026-01-' + d).s), ['free', 'free', 'miss', 'miss']); // none done: exactly three misses
  const late = hab('l', { freq: 'week', n: 3, created: '2026-01-09' }); assert.strictEqual(track([late], {}).week(late, '2026-01-09').quota, 2); // a week that starts on Friday asks for less
}
{ // chosen days, every other day, pauses, archive; importance weighs the day's score; a perfect day needs all of it
  const h = hab('d', { freq: 'days', days: [0, 2] }), e = hab('e', { freq: 'every', n: 2 }), p = hab('p', { paused: [['2026-01-06', '2026-01-08']], archived: '2026-01-10' }), T = track([h, e, p], { '06': yes('d') });
  assert.deepStrictEqual(['05', '06', '07'].map(d => T.state(h, '2026-01-' + d).s), ['miss', 'extra', 'miss']); assert.deepStrictEqual(['05', '06', '07'].map(d => T.state(e, '2026-01-' + d).s), ['miss', 'off', 'miss']);
  assert.deepStrictEqual(['05', '06', '08', '10'].map(d => T.state(p, '2026-01-' + d).s), ['miss', 'off', 'miss', 'off']); assert.strictEqual(T.live.length, 2);
  const a = hab('a', { w: 3 }), b = hab('b'), Q = track([a, b], { 12: yes('a'), 13: { v: { a: 1, b: 1 } } }); near(Q.day('2026-01-12').score, 0.75); assert.deepStrictEqual([Q.day('2026-01-12').perfect, Q.day('2026-01-13').perfect, Q.perfect('2026-01-05').cur], [false, true, 1]);
}
{ // the journal answers for itself: no trades is no answer, a broken rule can't be mended later today
  const t = (date, o = {}) => ({ date, pnl: 100, risk: 100, ...o }), auto = HB.autoFrom({ trades: [t('2026-01-12'), t('2026-01-13', { rules: false }), t('2026-01-14', { rules: false }), t('2026-01-09', { test: 'back', rules: false })], days: { '2026-01-12': { bias: 'Bullish' } }, study: { '2026-01-13': 30 } });
  const r = hab('r', { auto: 'rules' }), pl = hab('p', { auto: 'plan' }), st = hab('s', { auto: 'study', kind: 'time', goal: 60 }), T = track([r, pl, st], {}, { auto });
  assert.deepStrictEqual(['09', '12', '13', '14'].map(d => T.state(r, '2026-01-' + d).s), ['off', 'done', 'miss', 'miss']); assert.deepStrictEqual(['12', '13', '14'].map(d => T.state(pl, '2026-01-' + d).s), ['done', 'miss', 'open']); near(T.state(st, '2026-01-13').p, 0.5);
}
{ // strength: about half after two weeks, 95% after two months, and a miss only dents it
  assert.deepStrictEqual([HB.range('1', '2026-01-02'), HB.range(undefined, '2026-01-02'), HB.range('2026-01-01', '2026-01-02').length], [[], [], 2]); // a bad date once froze the page
  const all = (n, miss) => Object.fromEntries(HB.range('2026-01-01', J.addDays('2026-01-01', n - 1)).filter(d => d !== miss).map(d => [d, yes('a')])), S = (n, miss) => { const h = hab('a', { created: '2026-01-01' }); return HB.tracker({ habits: [h], log: all(n, miss), today: J.addDays('2026-01-01', n) }).strength(h); };
  near(S(13), 0.5, 0.01); near(S(60), 0.96, 0.01); assert.ok(S(60, '2026-02-28') > 0.88);
}
console.log('all tests passed');
