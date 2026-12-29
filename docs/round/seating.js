// Shared by the online and practice tables. Placement never depends on a hidden role.
window.Seating = (() => {
  'use strict';
  // A skin can sit anywhere. The first nine drawings share the court atlas;
  // the other four share two rows (at rest / addressing the council).
  // Entries are indexed by the permanent wardrobe ID, never by a secret role.
  const skinCells = [5, 7, 6, 3, 9, 8, 0, 4, 10, 2, 1, 11, 12];

  // Positions in percentages of the illustrated terrace. Near seats sit
  // in front of the wood; the others follow its curved back edge.
  function layout(n) {
    if (!Number.isInteger(n) || n < 5 || n > 10) throw new RangeError('Expected 5 to 10 seats');
    const crowded = n >= 8;
    const back = crowded ? n - 4 : n - 2;
    const spacing = {3: 23, 4: 17.1, 5: 14.3, 6: 11.9}[back];
    const actors = [{ side: 'left', flank: crowded }];
    for (let i = 0; i < back; i++) actors.push({});
    actors.push({ side: 'right', flank: crowded });
    if (crowded) actors.push({ side: 'right' }, { side: 'left' });
    const layout = { actors, heads: [], anchors: [] };
    layout.positions = actors.map(({ side, flank }, i) => {
      const left = side === 'left';
      let x, base, width;
      if (flank) {
        x = left ? 7 : 93;
        base = 63;
        width = 20;
        layout.anchors[i] = [left ? 20 : 80, 72];
      } else if (side) {
        x = left ? 10 : 90;
        base = 103;
        width = crowded ? 27 : 35;
        layout.anchors[i] = [left ? 29 : 71, 84];
      } else {
        const offset = i - (back + 1) / 2;
        x = 50 + spacing * offset;
        base = 44 + 7.1 * ((x - 50) / 31) ** 2;
        width = Math.min(20, spacing * 1.2);
        layout.anchors[i] = [50 + spacing * 0.97 * offset, base + (crowded ? 1.8 : 4.5)];
      }
      layout.heads[i] = [x, base - width * 1.2];
      return [x, base, width];
    });
    return layout;
  }

  function figure(layout, i, avatar) {
    const { side, flank } = layout.actors[i];
    const cell = skinCells[avatar] ?? 5;
    const extra = cell >= 9;
    const chair = side && !flank;
    const actor = document.createElement('div');
    actor.className = 'bt-actor';
    actor.setAttribute('aria-hidden', 'true');
    const [x, base, width] = layout.positions[i];
    const left = x < 50;
    const faceLeft = chair ? false : cell === 6 || cell === 8;
    if (left === faceLeft) actor.classList.add('bt-mirror');
    if (chair) actor.classList.add('bt-near');
    if (extra) actor.classList.add('bt-envoy');
    actor.style.width = width + '%';
    actor.style.left = x - width/2 + '%';
    actor.style.bottom = 100 - base + '%';
    actor.style.setProperty('--col', extra ? (cell - 9) * 100 / 3 + '%' : cell % 3 * 50 + '%');
    actor.style.setProperty('--row', extra ? '0%' : Math.floor(cell / 3) * 50 + '%');
    actor.style.setProperty('--stagger', i * 55 + 'ms');
    actor.dataset.actor = i;
    return actor;
  }

  // Keep the same names and portraits when switching views in practice.
  function practice(n) {
    const table = layout(n);
    const avatars = {
      5: [0, 3, 9, 6, 2],
      6: [0, 6, 10, 9, 3, 2],
      7: [0, 6, 10, 9, 3, 7, 2],
      8: [0, 6, 10, 9, 3, 2, 5, 1],
      9: [0, 6, 10, 9, 3, 7, 2, 5, 1],
      10: [0, 6, 10, 9, 3, 7, 4, 2, 5, 1],
    }[n];
    table.avatars = avatars;
    table.names = avatars.map(Collection.name);
    // Keep the name in the sky above its portrait, independent of the coin.
    table.labels = table.actors.map(({ side, flank }, i) => {
      const [x, base, width] = table.positions[i];
      const size = flank ? 17 : side ? width : Math.min(width, 15.6);
      table.positions[i][2] = size;
      table.heads[i][1] = base - size * 1.2;
      if (flank) table.anchors[i] = [side === 'left' ? 19 : 81, 70];
      else if (side) table.anchors[i] = [side === 'left' ? 25 : 75, 83];
      if (side) return [side === 'left' ? 10 : 90, flank ? 29 : n >= 8 ? 56 : 34];
      const spread = n === 10 ? 1.24 : 1.1;
      return [50 + (x - 50) * spread, 11 + 7 * ((x - 50) / 30) ** 2];
    });
    return table;
  }

  return { layout, practice, figure };
})();
