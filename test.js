// Run: node test.js
const assert = require('assert');
const J = require('./core.js');
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

// Long: entry 100, stop 90 (10 risk), exit 120 → +2R
near(J.rOf({ entry: 100, stop: 90, exit: 120 }), 2);
// Short: entry 100, stop 110, exit 85 → +1.5R ; stopped out → -1R
near(J.rOf({ entry: 100, stop: 110, exit: 85 }), 1.5);
near(J.rOf({ entry: 100, stop: 110, exit: 110 }), -1);
// $ from risk, and actual P&L override
near(J.usdOf({ entry: 100, stop: 90, exit: 120, risk: 50 }), 100);
near(J.rOf({ entry: 100, stop: 90, exit: 120, risk: 50, pnl: 75 }), 1.5);
assert.strictEqual(J.rOf({ entry: 100, stop: 100, exit: 1 }), null);
assert.strictEqual(J.rOf({ entry: 100, stop: 90 }), null);
near(J.plannedRR({ entry: 100, stop: 110, target: 70 }), 3);

const ts = [
  { entry: 100, stop: 90, exit: 120, risk: 50, rules: true, setup: 'A' },  // +2R +100
  { entry: 100, stop: 90, exit: 90, risk: 50, rules: false, setup: 'B' },  // -1R -50
  { entry: 100, stop: 90, exit: 100, risk: 50, rules: true, setup: 'A' },  // BE
  { entry: 100, stop: 90, rules: true, setup: 'A' },                       // open
];
const s = J.stats(ts);
assert.deepStrictEqual([s.n, s.closed, s.w, s.l, s.be], [4, 3, 1, 1, 1]);
near(s.win, 0.5); near(s.totR, 1); near(s.usd, 50); near(s.rules, 0.75); near(s.pf, 2); near(s.rBroke, -1);
assert.deepStrictEqual(J.group(ts, 'setup').map(g => [g.k, g.n]), [['A', 3], ['B', 1]]);

// Killzones: Sun 2026-12-06 19:00 NY (EST) → Monday London 07:00Z, NY AM 12:00Z
let k = J.killzones(new Date('2026-12-07T00:00:00Z'));
assert.deepStrictEqual(k.map(w => [w.name, w.start.toISOString(), w.end.toISOString()]), [
  ['London', '2026-12-07T07:00:00.000Z', '2026-12-07T10:00:00.000Z'],
  ['NY AM', '2026-12-07T12:00:00.000Z', '2026-12-07T15:00:00.000Z']]);
// Summer (EDT), during London: London live, then NY AM
k = J.killzones(new Date('2026-07-07T07:00:00Z'));
assert.deepStrictEqual(k.map(w => w.start.toISOString()), ['2026-07-07T06:00:00.000Z', '2026-07-07T11:00:00.000Z']);
// Friday after NY AM → skips weekend to Monday
k = J.killzones(new Date('2026-12-11T18:00:00Z'));
assert.strictEqual(k[0].start.toISOString(), '2026-12-14T07:00:00.000Z');

console.log('all tests passed');
