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
console.log('all tests passed');
