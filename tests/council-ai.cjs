const assert = require('node:assert/strict');
const ai = require('../docs/round/council-ai.js');
const R = require('../docs/round/rules.js');

function check() {
  const players = ['knight', 'knight', 'shadow', 'mage', 'assassin'];
  const game = { players, leader: 1, team: [1, 2], missions: [], history: [], rejections: 0 };
  for (let n = 5; n <= 10; n++) {
    const table = {
      ...game,
      players: [...players, ...['percival', 'morgana', 'mordred', 'oberon', 'knight'].slice(0, n - 5)],
    };
    const leaders = new Set();
    const human = new Set();
    for (let i = 0; i < 48; i++) {
      const claims = ai.testimony(table);
      assert.equal(claims.length, 2);
      assert.equal(new Set(claims.flatMap(({ speaker, target }) => [speaker, target])).size, 4);
      for (const { speaker, target, accuse } of claims) {
        assert.ok(speaker > 0 && speaker < n && target > 0 && target < n);
        assert.equal(typeof accuse, 'boolean');
      }
      const size = 2 + (i % Math.min(4, n - 2));
      const team = ai.propose(table, size);
      assert.equal(team.length, size);
      assert.equal(new Set(team).size, size);
      assert.ok(team.every((j) => j >= 0 && j < n));
      leaders.add(team.includes(table.leader));
      human.add(team.includes(0));
      const votes = ai.ballot({ ...table, team }, i % 2 === 0);
      assert.equal(votes.length, n);
      assert.ok(votes.every((v) => typeof v === 'boolean'));
      assert.equal(votes[0], i % 2 === 0);
    }
    assert.equal(leaders.size, 2);
    assert.equal(human.size, 2);
  }

  assert.throws(() => ai.contribute(game, 4));
  assert.throws(() => ai.contribute({ ...game, team: [0, 1] }, 0));
  for (const role of ['knight', 'mage', 'percival', 'morgana', 'shadow', 'assassin', 'mordred', 'oberon']) {
    const stage = {
      ...game,
      team: [1, 2],
      players: ['knight', role, 'knight', 'mage', 'assassin'],
      missions: [{ success: true }, { success: true }],
    };
    Math.random = () => 0.01;
    assert.equal(ai.contribute(stage, 1), R.enemy(role) ? 'curse' : 'bless');
    Math.random = () => 0.98;
    assert.equal(ai.contribute(stage, 1), 'bless');
  }

  // Fix the noise and compare each bot's choices under equivalent hidden deals.
  function compare(actor, deals, random) {
    Math.random = () => random;
    const outputs = deals.map((players) => {
      const g = { ...game, players, leader: actor, team: [1, 2] };
      return {
        proposed: ai.propose(g, 2),
        vote: ai.ballot({ ...g, leader: 0 }, false)[actor],
        contribution: ai.contribute(g, actor),
        claims: ai.testimony(g),
      };
    });
    assert.deepEqual(outputs[0], outputs[1]);
  }
  for (const r of [0.02, 0.32, 0.55, 0.76, 0.96]) {
    compare(1, [players, ['assassin', 'knight', 'mage', 'shadow', 'knight']], r);
    compare(
      1,
      [
        ['knight', 'mage', 'mordred', 'knight', 'assassin'],
        ['knight', 'mage', 'knight', 'mordred', 'assassin'],
      ],
      r,
    );
    compare(
      1,
      [
        ['knight', 'assassin', 'oberon', 'knight', 'mage'],
        ['knight', 'assassin', 'knight', 'oberon', 'mage'],
      ],
      r,
    );
    compare(
      1,
      [
        ['knight', 'oberon', 'assassin', 'knight', 'mage'],
        ['knight', 'oberon', 'knight', 'assassin', 'mage'],
      ],
      r,
    );
    compare(
      1,
      [
        ['knight', 'percival', 'mage', 'morgana', 'assassin'],
        ['knight', 'percival', 'morgana', 'mage', 'assassin'],
      ],
      r,
    );
  }

  Math.random = () => 0.5;
  const team = ai.propose(game, 2);
  const rejected = {
    ...game,
    rejections: 1,
    history: [{ team, open: true, votes: players.map(() => false) }],
  };
  assert.ok(ai.propose(rejected, 2).some((i) => !team.includes(i)));
  assert.deepEqual(ai.propose({ ...rejected, history: [{ ...rejected.history[0], open: false }] }, 2), team);
  const failed = { ...game, missions: [{ team: [1, 2], success: false, curses: 1 }] };
  assert.ok(!ai.propose(failed, 2).includes(2));
  const vote = { ...game, leader: 4 };
  assert.equal(ai.ballot(vote, true)[1], true);
  assert.equal(ai.ballot({ ...vote, missions: failed.missions }, true)[1], false);
  // When the only known enemy is on the team, a mage may oppose a
  // proposal another loyal voter would back, without learning Mordred.
  assert.equal(
    ai.ballot({ ...vote, players: ['knight', 'mage', 'shadow', 'knight', 'assassin'] }, true)[1],
    false,
  );
  assert.equal(
    ai.ballot({ ...vote, players: ['knight', 'mage', 'mordred', 'knight', 'assassin'] }, true)[1],
    true,
  );
  const [witness] = ai.testimony(failed);
  assert.ok([1, 2].includes(witness.target));
  assert.ok(witness.reason.includes('คำสาป'));
}

const random = Math.random;
try {
  let seed = 73;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  check();
  console.log('Council bot choices and information boundaries OK');
} finally {
  Math.random = random;
}
