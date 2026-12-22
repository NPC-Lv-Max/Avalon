const assert = require('node:assert/strict');
const R = require('../docs/round/rules.js');
const schedules = ['23233', '23434', '23344', '34455', '34455', '34455'];
const shadows = [2, 2, 3, 3, 3, 4];
const teamFor = (g) => Array.from({ length: g.requiredSize }, (_, i) => i + 1);
const unanimous = (g, yes = true) => g.players.map(() => yes);
function pass(g) {
  g.team = teamFor(g);
  assert.equal(R.vote(g, unanimous(g)), true);
}
function resolve(g, curses = 0) {
  const cards = R.submit(g, null, () => 'bless');
  assert.equal(cards.length, g.requiredSize);
  assert.equal(R.needsMark(g), false);
  assert.throws(() => R.lockTarget(g, g.players.indexOf('mage')));
  assert.throws(() => R.submit(g, null, () => 'bless'));
  // Exercise the result counter separately from deciding individual cards.
  cards.fill('curse', 0, curses);
  R.resolve(g, cards);
  assert.throws(() => R.resolve(g, cards));
}
for (const count of [4, 11, 5.5, '6']) assert.throws(() => R.create(count));
for (let n = 5; n <= 10; n++) {
  for (const role of ['mage', 'assassin', 'knight', 'shadow', 'random']) {
    const g = R.create(n, role);
    if (role !== 'random') assert.equal(g.players[0], role);
    assert.equal(g.players.filter(R.enemy).length, shadows[n - 5]);
    for (const unique of ['mage', 'assassin']) assert.equal(g.players.filter((x) => x === unique).length, 1);
    assert.equal(g.plan.map((x) => x.size).join(''), schedules[n - 5]);
    assert.deepEqual(
      g.plan.map((x) => x.limit),
      [1, 1, 1, 1, 1],
    );
    const votes = Array.from({ length: n }, (_, i) => i < Math.floor(n / 2));
    assert.equal(R.accept(votes), false);
    votes[Math.floor(n / 2)] = true;
    assert.equal(R.accept(votes), true);
    g.team = [0, ...teamFor(g).slice(1)];
    assert.throws(() => R.vote(g, [true]));
    assert.ok(R.vote(g, unanimous(g)));
    assert.throws(() => R.vote(g, unanimous(g)));
    assert.throws(() => R.submit(g, null, () => 'bless'));
    if (!R.enemy(g.players[0])) assert.throws(() => R.submit(g, 'curse', () => 'bless'));
    const cards = R.submit(g, R.enemy(g.players[0]) ? 'curse' : 'bless', () => 'bless');
    assert.equal(cards.includes('curse'), R.enemy(g.players[0]));
  }
  const g = R.create(n);
  g.team = [1, 1];
  assert.throws(() => R.vote(g, unanimous(g)));
  g.team = [];
  assert.throws(() => R.vote(g, unanimous(g)));
  for (let j = 0; j < 5; j++) {
    g.team = teamFor(g);
    assert.equal(R.vote(g, unanimous(g, false)), false);
    assert.equal(g.missions.length, 0);
    assert.equal(g.rejections, j + 1);
    if (j < 4) {
      R.advance(g);
      assert.equal(g.leader, j + 1);
    }
  }
  assert.equal(g.outcome, 'deadlock');
  assert.equal(R.needsMark(g), false);
  assert.throws(() => R.lockTarget(g, g.players.indexOf('mage')));
  assert.throws(() => R.advance(g));
  // Every stop point of a five-stage campaign. No mark or disclosure early.
  for (let mask = 0; mask < 32; mask++) {
    for (const correct of [false, true]) {
      const m = R.create(n, 'assassin');
      const roles = m.players.slice();
      let won = 0,
        lost = 0;
      for (let j = 0; j < 5; j++) {
        assert.equal(m.leader, j % n);
        assert.equal(m.missions.length, j);
        pass(m);
        assert.throws(() => R.submit(m, 'bless', () => 'bless')); // outside this team
        assert.equal(R.needsMark(m), false);
        assert.throws(() => R.lockTarget(m, m.players.indexOf('mage')));
        const success = (mask & (1 << j)) === 0;
        resolve(m, success ? 0 : 1);
        assert.equal(m.missions.at(-1).success, success);
        assert.deepEqual(m.players, roles);
        if (success) won++;
        else lost++;
        assert.equal(m.mark, null);
        assert.equal(R.needsMark(m), won === 3);
        if (won === 3) {
          assert.equal(m.turn, 'assassination');
          assert.equal(m.outcome, null);
          assert.throws(() => R.advance(m));
          assert.throws(() => R.vote(m, unanimous(m)));
          assert.throws(() => R.submit(m, null, () => 'bless'));
          for (const i of [0, m.players.indexOf('shadow'), -1, n]) {
            assert.throws(() => R.lockTarget(m, i));
          }
          const target = m.players.indexOf(correct ? 'mage' : 'knight');
          R.lockTarget(m, target);
          assert.equal(m.mark, target);
        }
        if (won === 3 || lost === 3) {
          assert.equal(m.outcome, lost === 3 ? 'sabotage' : correct ? 'assassination' : 'escaped');
          assert.equal(m.turn, 'finished');
          assert.equal(R.needsMark(m), false);
          assert.throws(() => R.lockTarget(m, m.players.indexOf('mage')));
          assert.throws(() => R.advance(m));
          break;
        }
        assert.equal(m.outcome, null);
        R.advance(m);
      }
    }
  }
}
const g = R.create(5);
for (let i = 0; i < 4; i++) {
  g.team = teamFor(g);
  R.vote(g, unanimous(g, false));
  R.advance(g);
}
pass(g);
resolve(g);
R.advance(g);
assert.equal(g.leader, 0);
assert.equal(g.rejections, 0);
assert.equal(g.requiredSize, 3);
assert.equal(g.history.length, 5);
assert.equal(g.missions.length, 1);
console.log('6 council sizes, 384 mission and target paths, ballots, permissions and rotation OK');

const party = [
  'knight',
  'assassin',
  'mage',
  'percival',
  'mordred',
  'morgana',
  'oberon',
  'knight',
  'knight',
  'knight',
];
assert.deepEqual(R.known(party, 0), { allies: [], enemies: [], candidates: [] });
assert.deepEqual(R.known(party, 1).allies, [4, 5]);
assert.deepEqual(R.known(party, 2).enemies, [1, 5, 6]);
assert.deepEqual(R.known(party, 3).candidates, [2, 5]);
assert.deepEqual(R.known(party, 6), { allies: [], enemies: [], candidates: [] });
assert.deepEqual(R.targets({ players: party }), [0, 2, 3, 6, 7, 8, 9]);
assert.throws(() => R.create(5, 'knight', ['morgana', 'mordred']));
assert.throws(() => R.create(10, 'mage', ['morgana', 'morgana']));
for (let n = 5; n <= 10; n++) {
  for (let mask = 0; mask < 16; mask++) {
    const extras = R.optional.filter((r, i) => mask & (1 << i));
    if (extras.filter(R.enemy).length >= shadows[n - 5]) continue;
    const deck = R.deck(n, extras);
    assert.equal(deck.length, n);
    assert.equal(deck.filter(R.enemy).length, shadows[n - 5]);
    for (const role of deck) assert.equal(R.create(n, role, extras).players[0], role);
  }
}
console.log('Optional roles and hidden knowledge OK');
