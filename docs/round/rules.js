// This is a one-night rehearsal. All hidden information lives on this device.
const RoundRules = (() => {
  const enemy = (role) => role === 'assassin' || role === 'shadow';
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  function shuffle(list) {
    const result = [...list];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  function deal(preference = 'random') {
    const deck = ['knight', 'mage', 'shadow', 'assassin', 'knight'];
    if (!deck.includes(preference)) return shuffle(deck);
    deck.splice(deck.indexOf(preference), 1);
    return [preference, ...shuffle(deck)];
  }
  // The human is always cupbearer so even a rejected proposal leads to a playable ritual.
  function propose(previous, leader) {
    const third = pick([1, 2, 3, 4].filter((i) => i !== leader && !previous.includes(i)));
    return [0, leader, third];
  }
  function testimony(players) {
    // Each witness comments on a third person. Never identify the second speaker's role.
    const [a, b, c, d] = shuffle([1, 2, 3, 4]);
    return [
      [a, c],
      [b, d],
    ].map(([speaker, target]) => {
      const lie = enemy(players[speaker]) && Math.random() < 0.72;
      return { speaker, target, accuse: enemy(players[target]) !== lie };
    });
  }
  function ballot(players, team, humanYes) {
    // A candidate tends to vote for their own party. Loyal mages can read the group.
    return players.map((role, i) => {
      if (i === 0) return humanYes;
      const infiltrated = team.some((p) => enemy(players[p]));
      const chance = enemy(role)
        ? infiltrated
          ? 0.83
          : 0.29
        : role === 'mage'
          ? infiltrated
            ? 0.3
            : 0.92
          : team.includes(i)
            ? 0.82
            : 0.49;
      return Math.random() < chance;
    });
  }
  function submit(players, team, action, size) {
    if (team.length !== 3 || new Set(team).size !== 3 || !team.includes(0) || team.some((i) => !players[i]))
      throw Error('Invalid team');
    if (action !== 'bless' && !(action === 'curse' && enemy(players[0]))) throw Error('Unknown card');
    // First decide in private, then discard the association between player and card.
    return shuffle(
      team.map((i) => {
        if (i === 0) return action;
        if (!enemy(players[i])) return 'bless';
        const both = team.filter((j) => enemy(players[j])).length === 2;
        const risk = size === 1 ? (both ? 0.8 : 0.14) : both ? 0.55 : 0.78;
        return Math.random() < risk ? 'curse' : 'bless';
      }),
    );
  }
  // The demo passes one score. A full match can check each prefix without
  // tying scoring to the number of rejected proposals or the player's role.
  function wardStatus(gains) {
    const goal = 6;
    const nightsLeft = 5 - gains.length;
    if (nightsLeft < 0 || !gains.every((gain) => [0, 1, 2].includes(gain))) {
      throw new RangeError('Expected up to five nights with 0, 1 or 2 energy each');
    }
    const energy = gains.reduce((total, gain) => total + gain, 0);
    const needed = Math.max(0, goal - energy);
    const outcome = needed === 0 ? 'secured' : needed > 2 * nightsLeft ? 'unreachable' : 'open';
    return { goal, energy, needed, nightsLeft, outcome };
  }
  return {
    wardStatus,
    deal,
    testimony,
    enemy,
    propose,
    ballot,
    submit,
    accept: (votes) => votes.filter(Boolean).length >= 3,
    gain: (cards, size) => (cards.filter((c) => c === 'curse').length >= 3 - size ? 0 : size),
  };
})();
if (typeof module !== 'undefined') module.exports = RoundRules;
