// Bot decisions for the offline council. Seat 0 belongs to the player.
const CouncilAI = (() => {
  const R = typeof RoundRules !== 'undefined' ? RoundRules : require('./rules.js');
  const seats = (game) => Array.from({ length: game.players.length }, (_, i) => i);
  const sameTeam = (a, b) => a.length === b.length && a.every((i) => b.includes(i));
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  // Spread suspicion among possible contributors. Give a smaller share
  // to those who voted to send a tainted party, using only opened ballots.
  function publicEvidence(game, observer) {
    const risk = Array(game.players.length).fill(0);
    const accepted = game.history.filter((h) => h.open && R.accept(h.votes));
    game.missions.forEach(({ team, curses }, round) => {
      const others = team.filter((i) => i !== observer);
      const weight = curses ? (1.8 * curses) / others.length : -0.38;
      for (const i of others) risk[i] += weight;
      const vote = accepted[round];
      if (curses && vote && sameTeam(vote.team, team)) {
        vote.votes.forEach((yes, i) => {
          if (yes) risk[i] += 0.15;
        });
      }
    });
    risk[observer] = 0;
    return risk;
  }

  // Apply only this bot's private view. The seer tries to stay discreet.
  // An ambiguous pair receives the same prior, regardless of seat order.
  function suspicion(game, observer, view) {
    const risk = publicEvidence(game, observer);
    for (const { speaker, target, accuse } of game.clues || []) {
      const confidence = 0.3 / (1 + Math.max(0, risk[speaker]));
      risk[target] += accuse ? confidence : -confidence;
    }
    for (const i of view.enemies) risk[i] += 1.5;
    if (view.candidates.length === 1) risk[view.candidates[0]] -= 1;
    risk[observer] = 0;
    return risk;
  }

  // Draw once per stage. Both speakers comment on public evidence, never
  // report a faction check. The first comments on a returning participant.
  function testimony(game) {
    const pool = seats(game).slice(1);
    const draw = (eligible = pool) => {
      const seat = eligible[Math.floor(Math.random() * eligible.length)];
      pool.splice(pool.indexOf(seat), 1);
      return seat;
    };
    const recent = game.missions.at(-1);
    const returning = recent?.team.filter((i) => i !== 0);
    const first = draw(returning?.length ? returning : pool);
    return [first, draw()].map((target) => {
      const speaker = draw();
      const risk = publicEvidence(game, speaker)[target];
      const accuse = Math.random() < clamp(0.46 + 0.35 * risk, 0.18, 0.82);
      const claim = { speaker, target, accuse };
      if (recent?.team.includes(target)) {
        claim.reason = recent.curses ? 'ทีมล่าสุดเจอคำสาป ' + recent.curses + ' ใบ' : 'ทีมล่าสุดส่งพรทุกใบ';
      }
      return claim;
    });
  }

  // A captain usually joins their own expedition. After a rejection,
  // change at least one seat even if the best-ranked party is identical.
  function propose(game, size) {
    const { players, leader } = game;
    if (!Number.isInteger(size) || size < 1 || size >= players.length)
      throw new RangeError('Invalid party size');
    const view = R.known(players, leader);
    const risk = suspicion(game, leader, view);
    const ranked = seats(game)
      .map((i) => {
        const score =
          Math.random() * 1.7 - risk[i] + (i === leader ? 0.55 : view.allies.includes(i) ? 0.32 : 0);
        return { i, score };
      })
      .sort((a, b) => b.score - a.score);
    const team = ranked.slice(0, size).map(({ i }) => i);
    const last = game.history.at(-1);
    if (game.rejections && last?.open && sameTeam(team, last.team)) team[size - 1] = ranked[size].i;
    return team;
  }

  // All seats vote simultaneously. A bot cannot read humanYes or see
  // identities outside its own private view.
  function ballot(game, humanYes) {
    const { players, team, rejections = 0 } = game;
    return seats(game).map((i) => {
      if (i === 0) return humanYes;
      if (i === game.leader) return true;
      const view = R.known(players, i);
      if (R.enemy(players[i])) {
        const infiltrated = team.includes(i) || team.some((j) => view.allies.includes(j));
        return Math.random() < (infiltrated ? 0.81 : 0.29);
      }
      const risk = suspicion(game, i, view);
      const mean = team.reduce((total, j) => total + risk[j], 0) / team.length;
      const chance = (team.includes(i) ? 0.79 : 0.55) - mean * 0.56 + rejections * 0.09;
      return Math.random() < clamp(chance, 0.11, 0.97);
    });
  }

  // Only selected bots contribute. A saboteur may bluff, especially on
  // the first stage or when a known ally is present. Cards remain secret.
  function contribute(game, i) {
    if (!i || !game.team.includes(i) || !game.players[i]) throw new Error('Expected a selected bot');
    if (!R.enemy(game.players[i])) return 'bless';
    const view = R.known(game.players, i);
    const accomplices = view.allies.filter((j) => game.team.includes(j)).length;
    const { good, bad } = R.score(game);
    const pressure = good === 2 || bad === 2 ? 0.63 : game.missions.length ? 0.48 : 0.35;
    return Math.random() < pressure / (1 + accomplices) ? 'curse' : 'bless';
  }

  return { testimony, propose, ballot, contribute };
})();
if (typeof window !== 'undefined') window.CouncilAI = CouncilAI;
if (typeof module !== 'undefined') module.exports = CouncilAI;
