'use strict';

const { randomInt } = require('node:crypto');
const R = require('../docs/round/rules.js');

// The room resolves a credential to a seat before calling act or view.
// Never serialize the moderator or take a seat number from the command.
class Match {
  #game;
  #phase = 'draw';
  #step = 1;
  #pending = new Map();

  constructor(n, extras = []) {
    if (!Array.isArray(extras)) throw new Error('บทพิเศษไม่ถูกต้อง');
    try {
      this.#game = R.create(n, 'random', extras, randomInt);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      throw new Error('จำนวนผู้เล่นหรือบทพิเศษไม่ถูกต้อง');
    }
  }

  snapshot() {
    return [this.#game, this.#phase, this.#step, [...this.#pending]];
  }
  static restore([game, phase, step, pending]) {
    const match = new Match(game.players.length);
    match.#game = game;
    match.#phase = phase;
    match.#step = step;
    match.#pending = new Map(pending);
    return match;
  }
  #checkSeat(seat) {
    if (!Number.isInteger(seat) || seat < 0 || seat >= this.#game.players.length)
      throw new Error('ไม่มีสิทธิ์เล่นในที่นั่งนี้');
  }

  view(seat = null) {
    const g = this.#game;
    const state = {
      phase: this.#phase,
      step: this.#step,
      leader: g.leader,
      team: g.team,
      requiredSize: g.requiredSize,
      plan: g.plan,
      rejections: g.rejections,
      missions: g.missions,
      history: g.history.filter((entry) => entry.open),
      outcome: g.outcome,
    };
    if (this.#phase === 'draw') {
      state.taken = Array.from(this.#pending.values()).sort((a, b) => a - b);
      if (seat !== null) {
        this.#checkSeat(seat);
        state.private = { pick: this.#pending.get(seat) ?? null };
      }
      return structuredClone(state);
    }
    // Publish the number of replies only. Names, order and answers stay private.
    if (this.#phase === 'deal' || this.#phase === 'vote' || this.#phase === 'ritual')
      state.received = this.#pending.size;
    if (seat !== null) {
      this.#checkSeat(seat);
      const role = g.players[seat];
      state.private = { role, ...R.known(g.players, seat), submitted: this.#pending.has(seat) };
      if (role === 'assassin' && this.#phase === 'mark') state.private.targets = R.targets(g);
    }
    if (this.#phase === 'finish') {
      state.roles = g.players;
      state.mark = g.mark;
    }
    return structuredClone(state);
  }

  #move(phase) {
    this.#pending.clear();
    this.#phase = phase;
    this.#step++;
  }

  #advance() {
    R.advance(this.#game);
    this.#move('nominate');
  }

  act(seat, command) {
    this.#checkSeat(seat);
    if (!command || command.step !== this.#step) throw new Error('จังหวะเกมเปลี่ยนแล้ว กรุณาลองอีกครั้ง');
    const g = this.#game;
    const pending = this.#pending;
    if (pending.has(seat)) throw new Error('คุณส่งคำตอบแล้ว');

    // Until the table is full, g.players is a shuffled deck indexed by card,
    // never by seat. Publish occupied positions only, without owner or order.
    if (this.#phase === 'draw' && command.type === 'pick') {
      const card = command.card;
      if (!Number.isInteger(card) || card < 0 || card >= g.players.length)
        throw new Error('เลือกไพ่ที่วางอยู่บนโต๊ะ');
      if (Array.from(pending.values()).includes(card))
        throw new Error('มีคนหยิบไพ่ใบนี้แล้ว เลือกใบอื่นได้เลย');
      pending.set(seat, card);
      if (pending.size === g.players.length) {
        const deck = g.players;
        g.players = deck.map((_, i) => deck[pending.get(i)]);
        this.#move('deal');
      }
      return;
    }

    // Until the last required answer, change only the private inbox.
    if (this.#phase === 'deal' && command.type === 'ack') {
      pending.set(seat, true);
      if (pending.size === g.players.length) this.#move('nominate');
    } else if (this.#phase === 'nominate' && command.type === 'propose') {
      if (seat !== g.leader || !R.validTeam(g, command.team)) throw new Error('ไม่สามารถเสนอทีมนี้ได้');
      g.team = command.team.slice();
      this.#move('vote');
    } else if (this.#phase === 'vote' && command.type === 'vote') {
      if (typeof command.yes !== 'boolean') throw new Error('มติไม่ถูกต้อง');
      pending.set(seat, command.yes);
      if (pending.size !== g.players.length) return;
      const pass = R.vote(
        g,
        g.players.map((_, i) => pending.get(i)),
      );
      g.history.at(-1).open = true;
      if (g.outcome) this.#move('finish');
      else if (pass) this.#move('ritual');
      else this.#advance();
    } else if (this.#phase === 'ritual' && command.type === 'card') {
      if (!g.team.includes(seat) || !R.legalCard(g.players[seat], command.card))
        throw new Error('ไม่สามารถส่งไพ่ใบนี้ได้');
      pending.set(seat, command.card);
      if (pending.size !== g.team.length) return;
      // The shared offline adapter treats seat zero separately. Online all
      // seats have supplied their own validated cards, including seat zero.
      const cards = R.submit(g, pending.get(0) ?? null, (_, i) => pending.get(i), randomInt);
      R.resolve(g, cards);
      if (g.outcome) this.#move('finish');
      else if (R.needsMark(g)) this.#move('mark');
      else this.#advance();
    } else if (this.#phase === 'mark' && command.type === 'guess') {
      if (g.players[seat] !== 'assassin' || !R.targets(g).includes(command.target))
        throw new Error('ไม่สามารถทายผู้เล่นคนนี้ได้');
      R.lockTarget(g, command.target);
      this.#move('finish');
    } else {
      throw new Error('ยังทำรายการนี้ไม่ได้');
    }
  }
}

module.exports = { Match };
