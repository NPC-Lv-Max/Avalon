'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join: pathJoin } = require('node:path');
const { Rooms } = require('../server/rooms.cjs');
const { application } = require('../server/http.cjs');
const { enemy, known } = require('../docs/round/rules.js');

test('HTTP snapshots isolate five players, the monitor and a reconnected player', async (t) => {
  const server = application();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port;
  async function post(route, body, client = {}, status = 200, source = origin) {
    const headers = { 'Content-Type': 'application/json', origin: source };
    if (client.cookie) headers.cookie = client.cookie;
    if (client.ticket) headers['x-seat'] = client.ticket;
    const response = await fetch(origin + '/api/' + route, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    assert.equal(response.status, status, route);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const cookie = response.headers.get('set-cookie');
    if (cookie) {
      assert.match(cookie, /HttpOnly/i);
      assert.match(cookie, /SameSite=(Lax|Strict)/i);
      client.cookie = cookie.split(';')[0];
    }
    const result = await response.json();
    if (status !== 200) assert.deepEqual(Object.keys(result), ['error']);
    return result;
  }

  for (const path of ['/', '/round', '/online/app.js', '/art/lake.png']) {
    const asset = await fetch(origin + path, { method: 'HEAD' });
    assert.equal(asset.status, 200, path);
    if (path === '/round') assert.equal(asset.url, origin + '/round/');
  }
  for (const path of ['/.data/profiles.sqlite', '/server/rooms.cjs', '/api/sync', '/.git/config']) {
    assert.equal((await fetch(origin + path)).status, 404, path);
  }
  await post('profile', {}, {}, 403, 'https://other.invalid');
  await post('profile', [], {}, 400);
  await post('create', { name: 'Guest' }, {}, 403);
  const clients = Array.from({ length: 5 }, (_, i) => ({ name: 'ผู้เล่น' + i }));
  const stranger = {};
  await post('profile', {}, stranger);
  await post('create', { name: 'Guest', avatar: 12 }, stranger, 400);
  await post('lookup', { code: '000000' }, stranger, 404);
  let code, epoch;
  for (const client of clients) {
    await post('profile', {}, client);
    const reply = await post(code ? 'join' : 'create', { code, name: client.name }, client);
    client.ticket = reply.ticket;
    ({ code, epoch } = reply.state);
    if (reply.state.players.length === 1) {
      const suggestion = await post('lookup', { code }, stranger);
      assert.ok([3, 6, 9].includes(suggestion.suggestedAvatar));
      assert.equal(suggestion.count, 1);
      await post('equip', { avatar: 0 }, stranger);
      assert.ok(!('suggestedAvatar' in await post('lookup', { code }, stranger)));
    }
  }
  const sync = (i) => post('sync', { code }, clients[i]);
  const watch = async () => {
    const reply = await post('watch', { code, me: 0, seat: 0 });
    assert.equal(reply.state.me, null);
    assert.ok(!reply.ticket && !reply.profile && !reply.state.game.private);
    assert.ok(!reply.state.game.roles && !('mark' in reply.state.game));
    for (const p of reply.state.players) {
      assert.deepEqual(Object.keys(p).sort(), ['avatar', 'name', 'online', 'ready']);
    }
    return reply.state;
  };
  const send = (i, type, fields = {}, status = 200) =>
    post(
      'command',
      {
        code,
        epoch,
        type,
        requestId: randomUUID(),
        ...fields,
      },
      clients[i],
      status,
    );
  for (let i = 1; i < 5; i++) await send(i, 'ready', { ready: true });
  epoch = (await send(0, 'start')).state.epoch;
  const draw = await watch();
  const { version, ...info } = await post('lookup', { code }, stranger);
  assert.deepEqual(info, { code, capacity: 5, count: 5, started: true, returning: null });
  assert.deepEqual((await post('lookup', { code }, clients[0])).returning, {
    name: clients[0].name, avatar: 0,
  });
  assert.equal(draw.capacity, 5);
  assert.equal(draw.game.phase, 'draw');
  for (const i of [0, 1, 2, 3, 4]) assert.deepEqual((await sync(i)).state.game.private, { pick: null });
  const pick = { step: draw.game.step, card: 0, requestId: randomUUID() };
  const picked = await send(1, 'pick', pick);
  assert.deepEqual(picked.state.game.private, { pick: 0 });
  assert.deepEqual((await send(1, 'pick', pick)).state, picked.state);
  await send(1, 'pick', { step: 1, card: 1 }, 409);
  await send(2, 'pick', { step: 1, card: 0 }, 409);
  await send(0, 'capacity', { capacity: 6 }, 400);
  await send(0, 'extras', { extras: ['percival'] }, 400);
  const recovered = await post('join', { code, name: clients[1].name }, clients[1]);
  await post('sync', { code }, clients[1], 403);
  clients[1].ticket = recovered.ticket;
  assert.deepEqual(recovered.state, picked.state);
  for (const [i, card] of [
    [0, 2],
    [2, 1],
    [3, 4],
  ])
    await send(i, 'pick', { step: 1, card });
  const hidden = await watch();
  assert.deepEqual(hidden.game.taken, [0, 1, 2, 4]);
  for (const [i, card] of [2, 0, 1, 4, null].entries()) {
    const result = await sync(i);
    assert.deepEqual(result.state.game, { ...hidden.game, private: { pick: card } });
  }
  await send(4, 'pick', { step: 1, card: 3 });
  const publicState = await watch();
  assert.equal(publicState.game.phase, 'deal');
  assert.equal(publicState.game.received, 0);
  const seats = await Promise.all(clients.map(async (_, i) => (await sync(i)).state.me));
  assert.deepEqual([...seats].sort(), [0, 1, 2, 3, 4]);
  assert.notEqual(seats[0], 0);
  const clientAt = (seat) => seats.indexOf(seat);
  const roles = await Promise.all(
    clients.map(async (_, i) => {
      const { state } = await sync(i);
      const { private: own, ...common } = state.game;
      assert.deepEqual(common, publicState.game);
      assert.equal(state.me, seats[i]);
      return own.role;
    }),
  );
  const rolesBySeat = seats.map((_, seat) => roles[clientAt(seat)]);
  for (let i = 0; i < 5; i++) {
    assert.deepEqual((await sync(i)).state.game.private, {
      role: roles[i],
      ...known(rolesBySeat, seats[i]),
      submitted: false,
    });
  }
  // A viewer cannot claim a seat by name, by ticket alone or by a forged body index.
  const [host, guest] = clients;
  await post('sync', { code }, { cookie: guest.cookie, ticket: host.ticket }, 403);
  await post('sync', { code }, { cookie: host.cookie }, 403);
  await post('command', { code, type: 'ack', epoch, step: 2, requestId: randomUUID(), seat: 0 }, {}, 403);
  await post('join', { code, name: host.name }, { cookie: guest.cookie }, 400);
  assert.deepEqual((await post('watch', { code }, host)).state, publicState);
  for (let i = 0; i < 5; i++) await send(i, 'ack', { step: 2 });
  const leaderClient = clientAt(0);
  const wrongClient = (leaderClient + 1) % 5;
  await send(wrongClient, 'propose', { step: 3, seat: 0, team: [0, 1] }, 409);
  await send(leaderClient, 'propose', { step: 3, team: [0, 1] });
  const voting = await watch();
  assert.equal(voting.game.received, 0);
  await send(1, 'vote', { step: 4, yes: false });
  assert.deepEqual(await watch(), { ...voting, game: { ...voting.game, received: 1 } });
  assert.equal((await sync(0)).state.game.private.submitted, false);

  const before = await sync(1);
  const old = { ...guest };
  const rejoined = await post('join', { code, name: guest.name }, guest);
  guest.ticket = rejoined.ticket;
  assert.notEqual(guest.ticket, old.ticket);
  assert.deepEqual(rejoined.state, before.state);
  assert.equal(rejoined.state.game.received, 1);
  assert.equal(rejoined.state.game.private.submitted, true);
  await post('sync', { code }, old, 403);
  await send(1, 'vote', { step: 4, yes: true }, 409);
  for (const i of [0, 2, 3, 4]) await send(i, 'vote', { step: 4, yes: true });
  const ritual = await watch();
  assert.equal(ritual.game.received, 0);
  assert.equal(ritual.game.history[0].votes.filter(Boolean).length,4);
  const outsider = clientAt(2);
  await send(outsider, 'card', { step: 5, seat: 1, card: 'bless' }, 409);
  await send(clientAt(1), 'card', { step: 5, card: 'bless' });
  assert.deepEqual(await watch(), { ...ritual, game: { ...ritual.game, received: 1 } });
  await send(clientAt(0), 'card', { step: 5, card: 'bless' });
  assert.deepEqual((await watch()).game.missions, [{ team: [0, 1], leader: 0, success: true, curses: 0 }]);
});

// Use a simulated clock and the same ticket checks as the HTTP handler.
function lobby(t, count = 5) {
  let now = Date.now();
  const dir = mkdtempSync(pathJoin(tmpdir(), 'avalon-test-'));
  const open = () => new Rooms(pathJoin(dir, 'profiles.sqlite'), () => now);
  let rooms = open();
  t.after(() => {
    rooms.close();
    rmSync(dir, { recursive: true });
  });
  const players = [];
  let code;
  function join(i) {
    const id = 'guest-' + i;
    const name = 'Seat ' + i;
    const reply = rooms.handle(code ? 'join' : 'create', id, { code, name });
    code = reply.state.code;
    players[i] = { id, ticket: reply.ticket };
    return reply.state;
  }
  for (let i = 0; i < count; i++) join(i);
  const watch = () => rooms.handle('watch', null, { code }).state;
  const call = (i, route, data = {}) =>
    rooms.handle(route, players[i].id, { code, ...data }, players[i].ticket);
  function act(i, type, data = {}) {
    const { epoch, game } = watch();
    return call(i, 'command', { epoch, step: game?.step, requestId: randomUUID(), type, ...data }).state;
  }
  return {
    restart() {
      rooms.close();
      rooms = open();
    },
    players,
    call,
    watch,
    act,
    join,
    advance(ms) {
      now += ms;
      rooms.sweep();
    },
  };
}

test('Names must be visible and capacity must be an integer from five through ten', (t) => {
  const rooms = new Rooms();
  t.after(() => rooms.close());
  for (const name of [
    undefined,
    12,
    null,
    '',
    '\u200B',
    '\uFE0F',
    '\u3164',
    '\u2800',
    '\u0E48',
    '    ',
    'a'.repeat(15),
  ]) {
    assert.throws(() => rooms.handle('create', 'host', { name }), { status: 400 });
  }
  for (const capacity of [null, '5', 4, 11, 5.5, {}, false]) {
    assert.throws(() => rooms.handle('create', 'host', { name: 'เจ้าบ้าน', capacity }), { status: 400 });
  }
  assert.equal(rooms.rooms.size, 0);
  for (let capacity = 5; capacity <= 10; capacity++) {
    const { state } = rooms.handle('create', 'host', { name: 'เจ้าบ้าน', capacity });
    assert.equal(state.capacity, capacity);
    assert.throws(() => rooms.handle('join', 'guest', { code: state.code, name: '\u2800' }), { status: 400 });
    assert.throws(() => rooms.handle('join', 'guest', { code: state.code, name: 'เจ้า\u3164บ้าน' }), {
      status: 400,
    });
  }
});

test('Only the host may change capacity and all seats must be ready before drawing cards', (t) => {
  const { act, watch, join } = lobby(t);
  assert.equal(watch().capacity, 5);
  assert.throws(() => join(5));
  assert.throws(() => act(1, 'capacity', { capacity: 10 }));
  for (const capacity of [null, '5', 4, 11, 5.5, {}, false])
    assert.throws(() => act(0, 'capacity', { capacity }));
  for (let i = 1; i < 5; i++) act(i, 'ready', { ready: true });
  act(0, 'capacity', { capacity: 10 });
  assert.equal(watch().capacity, 10);
  assert.ok(watch().players.every((p) => !p.ready));
  act(0, 'extras', { extras: ['percival', 'morgana', 'oberon', 'mordred'] });
  assert.throws(() => act(0, 'capacity', { capacity: 9 }));
  assert.equal(watch().capacity, 10);
  act(0, 'extras', { extras: [] });
  act(0, 'capacity', { capacity: 6 });
  for (let i = 1; i < 5; i++) act(i, 'ready', { ready: true });
  assert.throws(() => act(0, 'start'));
  join(5);
  assert.throws(() => act(0, 'capacity', { capacity: 5 }));
  assert.throws(() => act(0, 'start'));
  act(5, 'ready', { ready: true });
  assert.equal(act(0, 'start').game.phase, 'draw');
});

test('Lobby permissions, capacity, presence, host succession and expiry', (t) => {
  const { act, call, join, watch, advance } = lobby(t, 4);
  assert.throws(() => act(0, 'start'));
  act(0, 'capacity', { capacity: 10 });
  for (let i = 4; i < 10; i++) join(i);
  assert.throws(() => join(10));
  assert.throws(() => act(1, 'extras', { extras: ['morgana'] }));
  assert.throws(() => act(1, 'remove', { name: 'Seat 2' }));
  assert.throws(() => act(1, 'start'));
  assert.throws(() => act(0, 'start'));
  act(1, 'ready', { ready: true });
  act(0, 'extras', { extras: ['percival', 'morgana'] });
  assert.equal(watch().players[1].ready, false);
  act(0, 'remove', { name: 'Seat 9' });
  assert.throws(() => call(9, 'sync'));
  advance(46000);
  assert.equal(call(2, 'sync').state.host, 2);
  assert.equal(watch().players[0].online, false);
  assert.throws(() => act(0, 'remove', { name: 'Seat 1' }));
  act(2, 'leave');
  assert.equal(watch().host, 0);
  advance(119 * 60000);
  watch(); // Watching alone must not prolong the lifetime of a room.
  advance(2 * 60000);
  assert.throws(watch, { status: 404 });
});

test('Finishing once grants persistent unlocks, rejoining before reset preserves the seat', (t) => {
  const { act, call, join, watch, players, restart } = lobby(t);
  const equip = (i, avatar) => call(i, 'equip', { avatar });
  assert.throws(() => equip(0, 1));
  assert.throws(() => equip(0, '1'));
  const start = () => {
    for (let i = 1; i < 5; i++) act(i, 'ready', { ready: true });
    return act(0, 'start');
  };
  const first = start();
  assert.throws(() => act(0, 'leave'));
  assert.throws(() => act(1, 'reset', { abort: true }));
  act(0, 'reset', { abort: true });
  assert.equal(call(0, 'profile').profile.games, 0);
  const { epoch } = start();
  assert.notEqual(epoch, first.epoch);
  assert.notEqual(call(0, 'sync').state.me, 0);
  assert.throws(() => act(0, 'ack', { epoch: first.epoch }), { status: 409 });
  for (let i = 0; i < 5; i++) act(i, 'pick', { card: 4 - i });
  for (let i = 0; i < 5; i++) act(i, 'ack');
  const roles = players.map((_, i) => call(i, 'sync').state.game.private.role);
  for (let mission = 0; mission < 3; mission++) {
    const { leader, requiredSize } = watch().game;
    const team = players.map((_, i) => i).slice(0, requiredSize);
    const leaderClient = players.findIndex((_, i) => call(i, 'sync').state.me === leader);
    act(leaderClient, 'propose', { team });
    for (let i = 0; i < 5; i++) act(i, 'vote', { yes: true });
    team.forEach((seat) => act(players.findIndex((_, i) => call(i, 'sync').state.me === seat), 'card', { card: 'bless' }));
  }
  const pending = watch().game;
  assert.equal(pending.phase, 'mark');
  assert.equal(call(0, 'profile').profile.games, 0);
  const assassin = roles.indexOf('assassin');
  const guess = { requestId: randomUUID(), step: pending.step, target: call(roles.indexOf('mage'), 'sync').state.me };
  act(assassin, 'guess', guess);
  act(assassin, 'guess', guess);
  assert.throws(() => act(assassin, 'guess', { target: guess.target }));
  assert.deepEqual(watch().game.roles, watch().players.map((p) => roles[+p.name.slice(5)]));
  assert.equal(watch().game.outcome, 'assassination');
  for (const [i, role] of roles.entries()) {
    const { profile } = call(i, 'profile');
    assert.equal(profile.games, 1);
    assert.equal(profile.wins, +enemy(role));
    assert.equal(equip(i, 1).profile.avatar, 1);
  }
  act(3, 'leave');
  assert.equal(join(3).me, watch().players.findIndex(p=>p.name==='Seat 3'));
  act(4, 'leave');
  act(0, 'reset');
  assert.equal(watch().game, null);
  assert.deepEqual(new Set(watch().players.map((p) => p.name)), new Set(['Seat 0', 'Seat 1', 'Seat 2', 'Seat 3']));
  assert.equal(call(3, 'sync').profile.games, 1);
  // Profiles survive a process restart. Live rooms and match data are ephemeral.
  restart();
  assert.throws(watch, { status: 404 });
  assert.deepEqual({ ...call(assassin, 'profile').profile }, { games: 1, wins: 1, avatar: 1 });
});
