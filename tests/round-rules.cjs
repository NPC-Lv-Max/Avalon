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
console.log('round rules OK');
