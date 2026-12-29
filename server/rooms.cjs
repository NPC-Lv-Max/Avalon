'use strict';
const { randomBytes, randomInt } = require('node:crypto');

const { Match } = require('./match.cjs');
const R = require('../docs/round/rules.js');
const Collection = require('../docs/online/collection.js');

const randomId = () => randomBytes(24).toString('base64url');
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
class Problem extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
function expect(ok, message, status) {
  if (!ok) throw new Problem(message, status);
}
function clean(text, max) {
  if (typeof text !== 'string') return '';
  const value = text
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .trim()
    .replace(/\s+/gu, ' ');
  return [...value].length <= max ? value : '';
}
function validCapacity(capacity) {
  expect(Number.isInteger(capacity) && capacity >= 5 && capacity <= 10, 'เลือกจำนวนผู้เล่น 5–10 คน');
  return capacity;
}
function playerName(text) {
  const name = clean(
    typeof text === 'string' ? text.replace(/[\p{Default_Ignorable_Code_Point}\u2800]/gu, '') : '',
    14,
  );
  expect(/[\p{L}\p{N}\p{S}\p{P}]/u.test(name), 'ใส่ชื่อผู้เล่น 1–14 ตัวอักษร');
  return name;
}
const online = (player, now) => !player.departed && now - player.last < 30000;

class Rooms {
  constructor(path = ':memory:', clock = Date.now) {
    this.now = clock;
    this.rooms = new Map();
    this.db = typeof path === 'string' ? new (require('node:sqlite').DatabaseSync)(path) : path;
    // No private game data, credentials, chat or player names in persistent storage.
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS profiles(id TEXT PRIMARY KEY, games INTEGER DEFAULT 0, wins INTEGER DEFAULT 0, avatar INTEGER DEFAULT 0)',
    );
    this.find = this.db.prepare('SELECT games,wins,avatar FROM profiles WHERE id=?');
    this.register = this.db.prepare('INSERT OR IGNORE INTO profiles(id) VALUES(?)');
    this.dress = this.db.prepare('UPDATE profiles SET avatar=? WHERE id=?');
    this.award = this.db.prepare('UPDATE profiles SET games=games+1,wins=wins+? WHERE id=?');
  }
  close() {
    this.db.close();
  }
  profile(id) {
    return this.find.get(id) || { games: 0, wins: 0, avatar: 0 };
  }
  sweep() {
    const now = this.now();
    for (const [key, room] of this.rooms) if (now - room.last >= 2 * 60 * 60 * 1000) this.rooms.delete(key);
  }
  create(capacity = 5) {
    expect(this.rooms.size < 500, 'ห้องเต็มชั่วคราว กรุณาลองอีกครั้ง');
    let code;
    do {
      code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
    } while (this.rooms.has(code));
    const room = {
      code,
      capacity: validCapacity(capacity),
      players: [],
      chat: [],
      host: null,
      match: null,
      extras: [],
      epoch: randomId(),
      last: this.now(),
    };
    this.rooms.set(code, room);
    return room;
  }
  // Keep identity and seat receipt separate. A room code grants read-only public access.
  reply(room, player = null) {
    const now = this.now();
    const me = player ? room.players.indexOf(player) : null;
    const state = {
      code: room.code,
      capacity: room.capacity,
      epoch: room.epoch,
      me,
      host: room.players.indexOf(room.host),
      players: room.players.map((p) => ({
        name: p.name,
        avatar: p.avatar,
        ready: p.ready,
        online: online(p, now),
      })),
      extras: room.extras.slice(),
      chat: room.chat.slice(),
      game: room.match ? room.match.view(me) : null,
    };
    return player ? { state, profile: this.profile(player.id) } : { state };
  }
  handover(room) {
    const now = this.now();
    if (!room.host || room.host.departed || now - room.host.last >= 45000) {
      room.host = room.players.find((p) => online(p, now)) || room.players.find((p) => !p.departed);
    }
  }
  remove(room, player) {
    room.players.splice(room.players.indexOf(player), 1);
    if (!room.players.length) {
      this.rooms.delete(room.code);
      return;
    }
    if (player === room.host) room.host = null;
    this.handover(room);
  }
  reward(room, game) {
    const knightsWon = game.outcome === 'escaped';
    const award = () => room.players.forEach((p, i) => this.award.run(Number(R.enemy(game.roles[i]) !== knightsWon), p.id));
    if (this.db.transactionSync) return this.db.transactionSync(award);
    this.db.exec('BEGIN');
    try {
      award();
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
  handle(route, id, body, ticket) {
    const now = this.now();
    if (route === 'profile') return { profile: this.profile(id) };
    if (route === 'equip') {
      expect(Collection.available(this.profile(id), body.avatar), 'ยังไม่ปลดล็อกตัวละครนี้');
      this.register.run(id);
      this.dress.run(body.avatar, id);
      return { profile: this.profile(id) };
    }
    let room = this.rooms.get(body.code);
    // Resolve a code without joining, changing presence or exposing the room's chat.
    if (route === 'lookup') {
      expect(room, 'ไม่พบห้องนี้ ลองตรวจรหัสกับเพื่อนอีกครั้ง', 404);
      const seat = room.players.find((p) => p.id === id);
      const info = {
        code: room.code,
        capacity: room.capacity,
        count: room.players.length,
        started: !!room.match,
        returning: seat ? { name: seat.name, avatar: seat.avatar } : null,
      };
      // Offer a less common starter only on a first visit. Never replace a saved choice.
      if (!seat && !info.started && info.count < info.capacity && !this.find.get(id)) {
        const counts = Collection.items.map(({ id }) => Collection.available(null, id) ? 0 : Infinity);
        for (const player of room.players) counts[player.avatar]++;
        const fewest = Math.min(...counts);
        const options = Collection.items.filter(({ id }) => counts[id] === fewest);
        info.suggestedAvatar = options[randomInt(options.length)].id;
      }
      return info;
    }
    if (route === 'join' || route === 'create') {
      const name = playerName(body.name);
      const avatar = body.avatar ?? this.profile(id).avatar;
      expect(Collection.available(this.profile(id), avatar), 'ยังไม่ปลดล็อกตัวละครนี้');
      if (route === 'create') room = this.create(body.capacity);
      expect(room, 'ไม่พบห้อง ตรวจรหัสอีกครั้ง', 404);
      const existing = room.players.find((p) => p.id === id);
      if (existing) {
        // The same browser may recover a lost tab. Invalidate the earlier tab.
        expect(existing.name === name, 'เบราว์เซอร์นี้มีที่นั่งแล้ว ใช้ชื่อเดิมเพื่อกลับเข้าห้อง');
        existing.departed = false;
        existing.ticket = randomId();
        existing.last = room.last = now;
        this.handover(room);
        return { ...this.reply(room, existing), ticket: existing.ticket };
      }
      expect(!room.match, 'เกมเริ่มแล้ว สามารถเข้าดูผ่านโหมดมอนิเตอร์');
      expect(room.players.length < room.capacity, 'ห้องนี้มีผู้เล่นครบแล้ว');
      expect(
        !room.players.some((p) => p.name.toLowerCase() === name.toLowerCase()),
        'มีผู้เล่นใช้ชื่อนี้แล้ว',
      );
      this.register.run(id);
      if (body.avatar !== undefined) this.dress.run(avatar, id);
      const player = {
        id,
        name,
        ticket: randomId(),
        avatar,
        ready: false,
        last: now,
        recent: new Set(),
      };
      room.players.push(player);
      room.last = now;
      this.handover(room);
      return { ...this.reply(room, player), ticket: player.ticket };
    }
    expect(room, 'ไม่พบห้องหรือห้องหมดอายุแล้ว', 404);
    if (route === 'watch') return this.reply(room);
    const player = room.players.find((p) => p.id === id && p.ticket === ticket);
    expect(player, 'ที่นั่งไม่พร้อมใช้งาน ลองเข้าห้องด้วยชื่อเดิมอีกครั้ง', 403);
    player.last = room.last = now;
    this.handover(room);
    if (route === 'sync') return this.reply(room, player);
    expect(route === 'command', 'ไม่พบคำสั่ง', 404);
    const { type, epoch, requestId } = body;
    expect(typeof requestId === 'string' && /^[a-zA-Z0-9_-]{8,80}$/.test(requestId), 'รหัสคำสั่งไม่ถูกต้อง');
    if (player.recent.has(requestId)) return this.reply(room, player);
    expect(epoch === room.epoch, 'สถานะห้องเปลี่ยนแล้ว ลองอีกครั้ง', 409);
    const host = room.host === player;
    const finished = room.match?.view().phase === 'finish';
    switch (type) {
      case 'leave':
        expect(!room.match || finished, 'พักหน้าจอได้ระหว่างเล่น ที่นั่งจะยังคงอยู่');
        // Keep the final scoreboard intact for everyone else until the host resets.
        if (finished) {
          player.departed = true;
          player.last = 0;
          player.ticket = randomId();
          if (host) {
            room.host = null;
            this.handover(room);
          }
          if (room.players.every((p) => p.departed)) this.rooms.delete(room.code);
        } else this.remove(room, player);
        return { left: true, profile: this.profile(id) };
      case 'chat': {
        const message = clean(body.message, 180);
        expect(message, 'พิมพ์ข้อความ 1–180 ตัวอักษร');
        expect(!player.sent || now - player.sent >= 750, 'ส่งข้อความเร็วเกินไป');
        player.sent = now;
        room.chat.push({ name: player.name, message });
        if (room.chat.length > 40) room.chat.shift();
        break;
      }
      case 'ready':
        expect(!room.match && !host && typeof body.ready === 'boolean', 'เปลี่ยนความพร้อมไม่ได้');
        player.ready = body.ready;
        break;
      case 'remove': {
        const target = room.players.find((p) => p.name === body.name);
        expect(!room.match && host && target && target !== player, 'นำผู้เล่นออกไม่ได้');
        this.remove(room, target);
        break;
      }
      case 'capacity': {
        expect(host && !room.match, 'เฉพาะเจ้าของห้องที่กำหนดจำนวนผู้เล่นก่อนเริ่มเกมได้');
        const capacity = validCapacity(body.capacity);
        expect(capacity >= room.players.length, 'จำนวนที่นั่งต้องไม่น้อยกว่าผู้เล่นที่อยู่ในห้อง');
        expect(
          room.extras.filter(R.enemy).length < R.counts(capacity).bad,
          'ลดจำนวนบทพิเศษฝ่ายโจรก่อนลดจำนวนผู้เล่น',
        );
        if (room.capacity !== capacity) {
          room.capacity = capacity;
          for (const p of room.players) p.ready = false;
        }
        break;
      }
      case 'extras': {
        const roles = body.extras;
        expect(host && !room.match, 'เฉพาะเจ้าของห้องที่ตั้งบทบาทได้');
        const cap = R.counts(room.capacity).bad - 1;
        expect(
          Array.isArray(roles) &&
            new Set(roles).size === roles.length &&
            roles.every((r) => R.optional.includes(r)) &&
            roles.filter(R.enemy).length <= cap,
          'จำนวนบทพิเศษเกินที่นั่งของฝ่ายโจร',
        );
        room.extras = roles.slice();
        for (const p of room.players) p.ready = false;
        break;
      }
      case 'start':
        expect(host && !room.match, 'เฉพาะเจ้าของห้องที่เริ่มเกมได้');
        expect(room.players.length === room.capacity, 'รอผู้เล่นให้ครบ ' + room.capacity + ' คน');
        expect(
          room.players.every((p) => (p === player || p.ready) && online(p, now)),
          'รอให้ทุกคนออนไลน์และพร้อม',
        );
        for (let i = room.players.length - 1; i > 0; i--) {
          const j = randomInt(i + 1);
          [room.players[i], room.players[j]] = [room.players[j], room.players[i]];
        }
        if (room.players[0] === player) room.players.push(room.players.shift());
        room.match = new Match(room.players.length, room.extras);
        room.epoch = randomId();
        break;
      case 'reset':
        expect(host && room.match, 'เฉพาะเจ้าของห้องที่กลับไปจัดห้องใหม่ได้');
        expect(finished || body.abort === true, 'ต้องยืนยันยกเลิกเกมก่อน');
        room.match = null;
        room.chat = [];
        room.epoch = randomId();
        room.players = room.players.filter((p) => !p.departed);
        for (const p of room.players) p.ready = false;
        room.extras = [];
        break;
      case 'return':
        expect(finished, 'กลับห้องรอได้เมื่อจบเกม');
        room.match = null;
        room.chat = [];
        room.epoch = randomId();
        room.players = room.players.filter((p) => !p.departed);
        for (const p of room.players) p.ready = false;
        break;
      default: {
        expect(room.match && !finished, 'เกมยังไม่เริ่มหรือจบแล้ว');
        try {
          room.match.act(room.players.indexOf(player), body);
        } catch (error) {
          throw new Problem(error.message, 409);
        }
        const game = room.match.view();
        if (game.phase === 'finish') this.reward(room, game);
      }
    }
    player.recent.add(requestId);
    if (player.recent.size > 64) player.recent.delete(player.recent.values().next().value);
    return this.reply(room, player);
  }
}
module.exports = { Rooms, Problem };
