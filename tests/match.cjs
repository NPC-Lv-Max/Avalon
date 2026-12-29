'use strict';

const assert = require('node:assert/strict');
const { Match } = require('../server/match.cjs');
const R = require('../docs/round/rules.js');

const seats = (n) => Array.from({ length: n }, (_, i) => i);
const publicView = (m) => m.view(null);
const rolesOf = (m, n) => seats(n).map((i) => m.view(i).private.role);
const send = (m, i, type, fields = {}) => m.act(i, { type, step: publicView(m).step, ...fields });
function reject(m, i, command) {
  const before = publicView(m);
  assert.throws(() => m.act(i, command), /[ก-๙]/);
  assert.deepEqual(publicView(m), before);
}
function perspective(m, roles) {
  const pub = publicView(m);
  const visible = [
    'leader',
    'team',
    'requiredSize',
    'plan',
    'rejections',
    'missions',
    'history',
    'phase',
    'step',
    'outcome',
  ];
  if (['deal', 'vote', 'ritual'].includes(pub.phase)) {
    visible.push('received');
    assert.equal(pub.received, 0);
  }
  if (pub.phase === 'finish') {
    visible.push('roles', 'mark');
    assert.deepEqual(pub.roles, roles);
  }
  assert.deepEqual(Object.keys(pub).sort(), visible.sort());
  for (const i of seats(roles.length)) {
    const { private: own, ...rest } = m.view(i);
    assert.deepEqual(rest, pub);
    const expected = { role: roles[i], ...R.known(roles, i), submitted: false };
    if (pub.phase === 'mark' && roles[i] === 'assassin') expected.targets = R.targets({ players: roles });
    assert.deepEqual(own, expected);
  }
}
// Everyone sees one more reply, only the submitter gets the acknowledgement.
function partial(m, i, type, fields, n) {
  const all = [null, ...seats(n)];
  const expected = all.map((seat) => m.view(seat));
  send(m, i, type, fields);
  for (const view of expected) view.received++;
  expected[i + 1].private.submitted = true;
  assert.deepEqual(all.map((seat) => m.view(seat)), expected);
  reject(m, i, { type, step: publicView(m).step, ...fields });
}

for (const n of [4, 11, '5', 5.2]) assert.throws(() => new Match(n), /[ก-๙]/);
for (const extras of [
  null,
  'per',
  {},
  Array(1),
  ['mage'],
  ['shadow'],
  ['mordred', 'morgana'],
  ['percival', 'percival'],
])
  assert.throws(() => new Match(5, extras), /[ก-๙]/);

function draw(n, extras = []) {
  const m = new Match(n, extras);
  const start = publicView(m);
  assert.equal(start.phase, 'draw');
  assert.equal(start.step, 1);
  assert.deepEqual(start.taken, []);
  assert.equal(JSON.stringify(m), '{}');
  assert.deepEqual(Object.keys(start).sort(), [
    'history',
    'leader',
    'missions',
    'outcome',
    'phase',
    'plan',
    'rejections',
    'requiredSize',
    'step',
    'taken',
    'team',
  ]);
  for (const i of seats(n)) assert.deepEqual(m.view(i), { ...start, private: { pick: null } });
  for (const card of [undefined, '0', true, -1, n, NaN, 1.5, [], null])
    reject(m, 0, { type: 'pick', card, step: 1 });
  reject(m, 0, { type: 'pick', card: 0, step: 2 });
  reject(m, 0, { type: 'ack', step: 1 });
  reject(m, n, { type: 'pick', card: 0, step: 1 });
  const picks = seats(n).reverse();
  for (const i of seats(n)) {
    send(m, i, 'pick', { card: picks[i] });
    if (i === n - 1) break;
    const expected = { ...start, taken: picks.slice(0, i + 1).reverse() };
    assert.deepEqual(publicView(m), expected);
    for (const j of seats(n))
      assert.deepEqual(m.view(j), { ...expected, private: { pick: j <= i ? picks[j] : null } });
    reject(m, i, { type: 'pick', card: picks[i + 1], step: 1 });
    reject(m, i + 1, { type: 'pick', card: picks[i], step: 1 });
    assert.deepEqual(m.view(i + 1).private, { pick: null });
  }
  assert.equal(publicView(m).phase, 'deal');
  assert.equal(publicView(m).step, 2);
  reject(m, 0, { type: 'pick', card: 0, step: 1 });
  reject(m, 0, { type: 'pick', card: 0, step: 2 });
  reject(m, 0, { type: 'ack', step: 1 });
  return m;
}

// Verify that the selected position determines the role, not the seat or pick order.
{
  const create = R.create;
  let deck;
  R.create = (...args) => {
    const g = create(...args);
    deck = g.players.slice();
    return g;
  };
  try {
    const m = draw(10, R.optional);
    assert.deepEqual(rolesOf(m, 10), deck.reverse());
  } finally {
    R.create = create;
  }
}

function deal(n, extras = []) {
  const m = draw(n, extras);
  const roles = rolesOf(m, n);
  assert.deepEqual([...roles].sort(), R.deck(n, extras).sort());
  assert.equal(JSON.stringify(m), '{}');
  assert.equal(publicView(m).phase, 'deal');
  assert.equal(publicView(m).step, 2);
  assert.equal(publicView(m).leader, 0);
  perspective(m, roles);
  for (const i of [false, '0', -1, 1.5, n]) assert.throws(() => m.view(i), /[ก-๙]/);
  for (const i of [null, undefined, '0', -1, 1.5, n]) reject(m, i, { type: 'ack', step: 2 });
  for (const cmd of [
    null,
    {},
    [],
    { type: 'ack', step: '2' },
    { type: 'ack' },
    { type: 'vote', step: 2, yes: true },
  ])
    reject(m, 0, cmd);
  for (const i of seats(n - 1)) partial(m, i, 'ack', {}, n);
  send(m, n - 1, 'ack');
  reject(m, 0, { type: 'ack', step: 2 });
  perspective(m, roles);
  return { m, roles };
}

function nominate(m, team) {
  const { phase, leader, step } = publicView(m);
  assert.equal(phase, 'nominate');
  send(m, leader, 'propose', { team });
  assert.equal(publicView(m).phase, 'vote');
  assert.equal(publicView(m).received, 0);
  assert.equal(publicView(m).step, step + 1);
  assert.deepEqual(publicView(m).team, team);
}

function ballot(m, votes) {
  const { history, team, leader, step } = publicView(m);
  reject(m, 0, { type: 'vote', step, yes: 'true' });
  // A delayed ballot from the first team must never bind to a later team.
  if (history.length) reject(m, 0, { type: 'vote', step: 4, yes: false });
  reject(m, null, { type: 'vote', step, yes: true });
  for (const i of seats(votes.length - 1)) partial(m, i, 'vote', { yes: votes[i] }, votes.length);
  send(m, votes.length - 1, 'vote', { yes: votes.at(-1) });
  const after = publicView(m);
  assert.equal(after.step, step + 1);
  assert.equal(after.history.length, history.length + 1);
  assert.deepEqual(after.history.at(-1).votes, votes);
  assert.equal(after.history.at(-1).open, true);
  assert.deepEqual(after.history.at(-1).team, team);
  assert.equal(after.history.at(-1).leader, leader);
  assert.deepEqual(Object.keys(after.history.at(-1)).sort(), [
    'attempt',
    'leader',
    'mission',
    'open',
    'pass',
    'team',
    'votes',
  ]);
  reject(m, 0, { type: 'vote', step, yes: false });
}

function quest(m, roles, sabotage = false) {
  const n = roles.length;
  const { requiredSize, leader, step } = publicView(m);
  const assassin = roles.indexOf('assassin');
  const knight = roles.indexOf('knight');
  const team = Array.from(new Set([knight, assassin, ...seats(n)])).slice(0, requiredSize);
  nominate(m, team);
  const outside = seats(n).find((i) => !team.includes(i));
  ballot(
    m,
    seats(n).map((i) => i !== outside),
  );
  assert.equal(publicView(m).phase, 'ritual');
  assert.equal(publicView(m).rejections, 0);
  perspective(m, roles);
  const card = { type: 'card', step: step + 2, card: 'bless' };
  reject(m, outside, card);
  reject(m, assassin, { ...card, card: 'unknown' });
  reject(m, knight, { ...card, card: 'curse' });
  reject(m, assassin, { type: 'guess', step: step + 2, target: roles.indexOf('mage') });
  // Reverse order so that a traitor can be the first to submit.
  for (const i of team.slice(1).reverse())
    partial(m, i, 'card', { card: sabotage && i === assassin ? 'curse' : 'bless' }, n);
  send(m, knight, 'card', { card: 'bless' });
  const after = publicView(m);
  assert.equal(after.step, step + 3);
  assert.deepEqual(after.missions.at(-1), { leader, team, success: !sabotage, curses: +sabotage });
  perspective(m, roles);
  if (after.phase === 'nominate') assert.equal(after.leader, (leader + 1) % n);
}

// Two equal-sized inboxes must have identical public snapshots even when the
// choices and senders differ. Restoring a room must preserve this boundary.
{
  const { m, roles } = deal(5);
  const assassin = roles.indexOf('assassin');
  const knight = roles.indexOf('knight');
  const outsider = roles.indexOf('mage');
  const restore = () => Match.restore(JSON.parse(JSON.stringify(m.snapshot())));
  function compare(type, a, b) {
    const other = restore();
    send(other, knight, type, a);
    send(m, assassin, type, b);
    const resumed = restore();
    assert.equal(publicView(resumed).received, 1);
    assert.deepEqual(publicView(resumed), publicView(other));
    assert.deepEqual(resumed.view(outsider), other.view(outsider));
    assert.deepEqual(resumed.view(assassin), m.view(assassin));
    assert.equal(resumed.view(assassin).private.submitted, true);
  }
  nominate(m, [assassin, knight]);
  compare('vote', { yes: true }, { yes: false });
  for (const i of seats(5)) if (i !== assassin) send(m, i, 'vote', { yes: true });
  assert.equal(publicView(m).received, 0);
  compare('card', { card: 'bless' }, { card: 'curse' });
}

for (let n = 5; n <= 10; n++) {
  const extras = n === 10 ? R.optional : [];
  const everyone = seats(n);
  const { m, roles } = deal(n, extras);
  const team = everyone.slice(1, 1 + publicView(m).requiredSize);
  const proposal = { type: 'propose', step: 3, team };
  reject(m, 1, { ...proposal, seat: 0 });
  for (const invalid of [
    null,
    [],
    1,
    team.map(() => 0),
    [...team, n],
    team.map(String),
    [n, ...team.slice(1)],
    Array(team.length),
  ])
    reject(m, 0, { ...proposal, team: invalid });
  for (let attempt = 1; attempt <= 5; attempt++) {
    nominate(m, team);
    // No snapshot or caller-owned array may mutate the actual proposal.
    const saved = team[0];
    team[0] = n;
    publicView(m).team[0] = n;
    publicView(m).plan[0].size = 100;
    team[0] = saved;
    assert.deepEqual(publicView(m).team, team);
    assert.equal(publicView(m).plan[0].size, team.length);
    ballot(
      m,
      everyone.map((i) => i < Math.floor(n / 2)),
    );
    assert.equal(publicView(m).rejections, attempt);
    assert.deepEqual(publicView(m).missions, []);
    perspective(m, roles);
  }
  assert.equal(publicView(m).outcome, 'deadlock');
  assert.equal(publicView(m).mark, null);

  for (const correct of [true, false]) {
    const { m, roles } = deal(n, extras);
    const assassin = roles.indexOf('assassin');
    const mage = roles.indexOf('mage');
    const wrong = roles.indexOf('knight');
    nominate(m, team);
    ballot(
      m,
      everyone.map(() => false),
    );
    for (const bad of correct ? [false, false, false] : [false, false, true, true, false]) {
      assert.equal(publicView(m).phase, 'nominate');
      quest(m, roles, bad);
    }
    const step = publicView(m).step;
    const guess = { type: 'guess', step, target: correct ? mage : wrong };
    assert.equal(publicView(m).phase, 'mark');
    assert.equal(publicView(m).outcome, null);
    reject(m, wrong, { ...guess, seat: assassin });
    for (const target of [assassin, -1, n, ...m.view(assassin).private.allies])
      reject(m, assassin, { ...guess, target });
    m.act(assassin, guess);
    perspective(m, roles);
    assert.equal(publicView(m).outcome, correct ? 'assassination' : 'escaped');
    assert.equal(publicView(m).mark, guess.target);
    reject(m, assassin, guess);
    reject(m, assassin, { ...guess, step: step + 1 });
  }

  const loss = deal(n, extras);
  for (let i = 0; i < 3; i++) quest(loss.m, loss.roles, true);
  assert.equal(publicView(loss.m).outcome, 'sabotage');
  assert.equal(publicView(loss.m).mark, null);
}
console.log(
  'Online matches OK: 5–10 players, hidden draws, private clues, monitor and rejoin, permissions, hidden submissions, four endings',
);
