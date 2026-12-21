const assert = require('node:assert/strict');
const R = require('../docs/round/rules.js');
for (const role of ['mage', 'knight', 'assassin', 'shadow', 'random']) {
  for (let i = 0; i < 30; i++) {
    const players = R.deal(role);
    assert.deepEqual([...players].sort(), ['assassin', 'knight', 'knight', 'mage', 'shadow']);
    if (role !== 'random') assert.equal(players[0], role);
    const next = R.propose([0, 1, 2], 1);
    assert.equal(new Set(next).size, 3);
    assert.ok(next.includes(0) && next.includes(1) && !next.includes(2));
    assert.ok(R.ballot(players, next, false)[0] === false);
    if (!R.enemy(players[0])) assert.throws(() => R.submit(players, next, 'curse', 1));
    assert.throws(() => R.submit(players, [0, 1, 1], 'bless', 1));
    assert.equal(R.submit(players, next, 'bless', 1).length, 3);
  }
}
for (const size of [1, 2])
  for (let n = 0; n <= 3; n++) {
    const cards = Array.from({ length: 3 }, (_, i) => (i < n ? 'curse' : 'bless'));
    assert.equal(R.gain(cards, size), n >= 3 - size ? 0 : size);
  }
assert.ok(!R.accept([true, true, false, false, false]));
assert.ok(R.accept([true, true, false, false, true]));

// Compare every prefix with all possible endings. These are possible scores,
// not equiprobable simulations of how real people will play.
let paths = [[]];
for (let night = 0; night < 5; night++) {
  paths = paths.flatMap((path) => [0, 1, 2].map((gain) => [...path, gain]));
}
assert.equal(paths.length, 243);
const sum = (values) => values.reduce((total, value) => total + value, 0);
for (const path of paths) {
  for (let n = 0; n <= 5; n++) {
    const prefix = path.slice(0, n);
    const endings = paths.filter((p) => prefix.every((score, i) => p[i] === score));
    const reachable = endings.some((p) => sum(p) >= 6);
    const secured = endings.every((p) => sum(p) >= 6);
    const status = R.wardStatus(prefix);
    assert.equal(status.outcome, secured ? 'secured' : reachable ? 'open' : 'unreachable');
    assert.equal(status.needed, Math.max(0, 6 - sum(prefix)));
    assert.equal(status.nightsLeft, 5 - n);
  }
}
assert.equal(R.wardStatus([1, 1, 1, 1, 1]).outcome, 'unreachable');
assert.equal(R.wardStatus([1, 1, 1, 1, 2]).outcome, 'secured');
for (const bad of [[3], [-1], [1.5], ['2'], [0, 1, 0, 1, 0, 1]]) {
  assert.throws(() => R.wardStatus(bad), RangeError);
}
console.log('round rules OK, including 243 score paths');
