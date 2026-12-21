'use strict';
// Local moderator. The UI receives named votes and anonymous quest cards.
const RoundRules = (() => {
  const sizes = [
    [2, 3, 2, 3, 3],
    [2, 3, 4, 3, 4],
    [2, 3, 3, 4, 4],
    [3, 4, 4, 5, 5],
    [3, 4, 4, 5, 5],
    [3, 4, 4, 5, 5],
  ];
  const evilCounts = [2, 2, 3, 3, 3, 4];
  const optional = ['percival', 'morgana', 'mordred', 'oberon'];
  const enemy = (role) => ['shadow', 'assassin', 'morgana', 'mordred', 'oberon'].includes(role);
  function shuffle(list) {
    const result = list.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  function counts(n) {
    if (!Number.isInteger(n) || n < 5 || n > 10) throw new RangeError('Expected 5–10 players');
    const bad = evilCounts[n - 5];
    return { good: n - bad, bad };
  }
  function deck(n, extras = []) {
    const { good, bad } = counts(n);
    if (new Set(extras).size !== extras.length || extras.some((r) => !optional.includes(r)))
      throw new Error('Invalid roles');
    const loyal = ['mage', ...extras.filter((r) => !enemy(r))];
    const traitors = ['assassin', ...extras.filter(enemy)];
    if (traitors.length > bad) throw new RangeError('Too many special traitors');
    return [
      ...loyal,
      ...Array(good - loyal.length).fill('knight'),
      ...traitors,
      ...Array(bad - traitors.length).fill('shadow'),
    ];
  }
  function create(n, preference = 'random', extras = []) {
    const pool = deck(n, extras);
    const idx = pool.indexOf(preference);
    if (preference !== 'random' && idx < 0) throw new Error('Role not in this game');
    const players = idx < 0 ? shuffle(pool) : [...pool.splice(idx, 1), ...shuffle(pool)];
    const plan = sizes[n - 5].map((size) => ({ size, limit: 1 }));
    return {
      players,
      plan,
      leader: 0,
      missions: [],
      history: [],
      rejections: 0,
      mark: null,
      outcome: null,
      turn: 'proposal',
      team: [],
      votes: [],
      cards: [],
      requiredSize: plan[0].size,
      requiredCurses: 1,
    };
  }
  function known(players, i) {
    const role = players[i];
    if (!role) throw new RangeError('Unknown viewer');
    const allies = [],
      enemies = [],
      candidates = [];
    players.forEach((other, j) => {
      if (j === i) return;
      if (enemy(role) && role !== 'oberon' && enemy(other) && other !== 'oberon') allies.push(j);
      if (role === 'mage' && enemy(other) && other !== 'mordred') enemies.push(j);
      if (role === 'percival' && (other === 'mage' || other === 'morgana')) candidates.push(j);
    });
    return { allies, enemies, candidates };
  }
  function check(g, turn) {
    if (g.outcome || g.turn !== turn) throw new Error('Out of turn');
  }
  function score(g) {
    const good = g.missions.filter((m) => m.success).length;
    return { good, bad: g.missions.length - good };
  }
  const accept = (votes) => votes.filter(Boolean).length > votes.length / 2;
  function vote(g, votes) {
    check(g, 'proposal');
    const t = g.team;
    if (
      t.length !== g.requiredSize ||
      new Set(t).size !== t.length ||
      t.some((i) => !Number.isInteger(i) || !g.players[i])
    )
      throw new Error('Invalid team');
    if (votes.length !== g.players.length || Array.from(votes).some((v) => typeof v !== 'boolean'))
      throw new Error('Invalid ballot');
    const pass = accept(votes);
    g.votes = votes.slice();
    g.history.push({
      mission: g.missions.length + 1,
      attempt: g.rejections + 1,
      leader: g.leader,
      team: t.slice(),
      votes: g.votes.slice(),
      open: false,
      pass,
    });
    g.turn = pass ? 'quest' : 'handover';
    g.rejections = pass ? 0 : g.rejections + 1;
    if (g.rejections === 5) g.outcome = 'deadlock';
    return pass;
  }
  const needsMark = (g) => g.turn === 'quest' && g.mark === null && score(g).good === 2;
  function targets(g) {
    const assassin = g.players.indexOf('assassin');
    const { allies } = known(g.players, assassin);
    return g.players.map((_, i) => i).filter((i) => i !== assassin && !allies.includes(i));
  }
  // The first accepted team at two successes triggers a sealed prediction.
  // It cannot be changed, even if that particular quest later fails.
  function lockTarget(g, i) {
    if (!needsMark(g) || !targets(g).includes(i)) throw new Error('Invalid prediction');
    g.mark = i;
  }
  function submit(g, humanCard, botCard) {
    check(g, 'quest');
    if (needsMark(g)) throw new Error('Missing sealed prediction');
    if (!g.team.includes(0) && humanCard !== null) throw new Error('Not on the expedition');
    const cards = g.team.map((i) => {
      const kind = i === 0 ? humanCard : botCard(g, i, g.requiredCurses);
      if (kind !== 'bless' && !(kind === 'curse' && enemy(g.players[i])))
        throw new Error('Illegal quest card');
      return kind;
    });
    g.turn = 'opening';
    return shuffle(cards);
  }
  function resolve(g, cards) {
    check(g, 'opening');
    if (cards.length !== g.requiredSize || cards.some((c) => !['bless', 'curse'].includes(c)))
      throw new Error('Invalid cards');
    const curses = cards.filter((c) => c === 'curse').length;
    const mission = { leader: g.leader, team: g.team.slice(), curses, success: curses === 0 };
    g.missions.push(mission);
    const { good, bad } = score(g);
    if (bad === 3) g.outcome = 'sabotage';
    if (good === 3) g.outcome = g.players[g.mark] === 'mage' ? 'assassination' : 'escaped';
    g.turn = g.outcome ? 'finished' : 'handover';
    return mission;
  }
  function advance(g) {
    check(g, 'handover');
    g.leader = (g.leader + 1) % g.players.length;
    g.turn = 'proposal';
    g.votes = [];
    g.team = [];
    g.cards = [];
    g.requiredSize = g.plan[g.missions.length].size;
    return g.leader;
  }
  return {
    create,
    counts,
    optional,
    deck,
    enemy,
    known,
    score,
    accept,
    vote,
    advance,
    needsMark,
    targets,
    lockTarget,
    submit,
    resolve,
  };
})();
if (typeof module !== 'undefined') module.exports = RoundRules;
