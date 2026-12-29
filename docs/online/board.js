// The shared table consumes public room data only. Selection is a local draft.
window.Board = (() => {
  'use strict';
  const scenes = new WeakMap();
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const point = (node) => {
    const r = node.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width };
  };
  function element(parent, cls, tag = 'div') {
    const child = document.createElement(tag);
    child.className = cls;
    parent.append(child);
    return child;
  }
  function place(node, [x, y]) {
    node.style.left = x + '%';
    node.style.top = y + '%';
  }

  function scenery(frame, layout, players, game) {
    const cast = players.map(({ avatar }, i) => {
      const actor = Seating.figure(layout, i, avatar);
      frame.append(actor);
      if (game.leader === i && game.phase === 'nominate') actor.classList.add('bt-speaking');
      if (game.phase === 'finish' || game.phase === 'vote') actor.classList.add('bt-greet');
      const latest = game.missions?.at(-1);
      if (game.phase === 'nominate' && !game.rejections && latest?.success && latest.team.includes(i))
        actor.classList.add('bt-greet');
      return actor;
    });
    element(frame, 'bt-table');
    return cast;
  }

  function seatAt(frame, layout, index, name, isYou, leader, canChoose) {
    const [x, y] = layout.anchors[index];
    const [fx, fy] = layout.heads[index];
    const seat = element(frame, 'bt-seat', canChoose ? 'button' : 'div');
    if (canChoose) seat.type = 'button';
    else seat.setAttribute('role', 'img');
    seat.dataset.seat = index;
    const caption = [index + 1, name, isYou ? 'คุณ' : '', leader ? 'ผู้นำทีม' : '']
      .filter(Boolean)
      .join(' · ');
    seat.title = caption;
    seat.setAttribute('aria-label', caption);
    place(seat, [x, y]);
    if (isYou) seat.classList.add('bt-you');
    if (layout.actors[index].flank) seat.classList.add(x < 50 ? 'bt-flank-left' : 'bt-flank-right');
    else if (layout.actors[index].side) seat.classList.add('bt-front');
    // The head and the physical token belong to the same focusable control.
    const hit = element(seat, 'bt-hit', 'span');
    hit.style.left = 'calc(50% + ' + (fx - x) + 'cqw)';
    hit.style.top = 'calc(50% + ' + ((fy - y) * 941) / 1672 + 'cqw)';
    element(seat, 'bt-number', 'span').textContent = index + 1;
    element(seat, 'bt-name', 'span').textContent = isYou ? 'คุณ' : name;
    if (leader) element(seat, 'bt-leader', 'span').innerHTML = Relics.sword;
    return seat;
  }

  function enableToss(scene) {
    const coin = element(scene.frame, 'bt-purse');
    coin.innerHTML = Coins.face('team');
    coin.setAttribute('aria-hidden', 'true');
    scene.coin = coin;
    let start, hovered;
    const stop = () => {
      hovered?.classList.remove('bt-aim');
      hovered = start = null;
      coin.style.transform = '';
    };
    coin.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      coin.setPointerCapture(e.pointerId);
      start = { x: e.clientX, y: e.clientY };
    };
    coin.onpointermove = (e) => {
      if (!start || !coin.hasPointerCapture(e.pointerId)) return;
      coin.style.transform = 'translate(' + (e.clientX - start.x) + 'px,' + (e.clientY - start.y) + 'px)';
      const target = document
        .elementsFromPoint(e.clientX, e.clientY)
        .find((node) => scene.seats.includes(node));
      hovered?.classList.remove('bt-aim');
      hovered = target;
      hovered?.classList.add('bt-aim');
    };
    coin.onpointerup = (e) => {
      if (!start || !coin.hasPointerCapture(e.pointerId)) return;
      const i = scene.seats.indexOf(hovered);
      const from = point(coin);
      stop();
      if (i >= 0) {
        scene.from = from;
        scene.toggle(i);
        scene.from = null;
      }
    };
    coin.onpointercancel = coin.onlostpointercapture = stop;
  }

  function updateTeam(scene, selected) {
    const { seats, cast, coin } = scene;
    seats.forEach((seat, i) => {
      const chosen = selected.includes(i);
      if (coin) seat.setAttribute('aria-pressed', chosen);
      const old = seat.querySelector('.bt-token');
      if (chosen === !!old) return;
      cast[i]?.classList.toggle('bt-lit', chosen);
      seat.classList.toggle('bt-selected', chosen);
      old?.remove();
      const token = chosen && element(seat, 'bt-token', 'span');
      if (token) token.innerHTML = Coins.face('team');
      if (!coin || reduced() || !scene.frame.isConnected) return;
      const tray = scene.from || point(coin);
      const dest = point(seat);
      if (token) token.hidden = true;
      Coins.fly('team', chosen ? tray : dest, chosen ? dest : tray, { duration: 480 }).then(() => {
        if (token) token.hidden = false;
      });
    });
    if (coin) coin.classList.toggle('bt-empty', selected.length >= scene.size);
  }

  function render(root, { players, me, game }, draft, toggle) {
    const { phase, leader, team, requiredSize, mark } = game;
    const canChoose = phase === 'nominate' && leader === me && Number.isInteger(me);
    const selected = canChoose ? draft : phase === 'vote' ? team : [];
    // Preserve focus, captured pointers and animations on chat/presence updates.
    const key = JSON.stringify([phase, game.step, leader, me, mark, players.map((p) => [p.name,p.avatar])]);
    let scene = scenes.get(root);
    if (scene?.key === key && root.contains(scene.frame)) {
      scene.toggle = toggle;
      if (scene.seats) updateTeam(scene, selected);
      return;
    }
    root.replaceChildren();
    const frame = element(root, 'bt-frame');
    frame.dataset.count = players.length;
    frame.dataset.phase = phase;
    scene = { frame, key, toggle, size: requiredSize };
    scenes.set(root, scene);
    if (phase === 'ritual') {
      element(frame, 'bt-cup').innerHTML = Relics.cup;
      return;
    }
    const layout = Seating.layout(players.length);
    scene.cast = scenery(frame, layout, players, game);
    if (phase === 'mark' || (phase === 'finish' && Number.isInteger(mark))) {
      const blade = element(frame, 'bt-blade');
      blade.innerHTML = Relics.sword;
      if (phase === 'finish') {
        place(blade, layout.anchors[mark]);
        scene.cast[mark]?.classList.add('bt-lit');
      }
      return;
    }
    scene.seats = players.map(({ name }, i) => {
      const seat = seatAt(frame, layout, i, name, i === me, leader === i, canChoose);
      if (canChoose) seat.onclick = () => scene.toggle(i);
      return seat;
    });
    if (canChoose) enableToss(scene);
    updateTeam(scene, selected);
    if (phase === 'deal') {
      const deck = element(frame, 'bt-deck');
      const card = element(deck, 'bt-card');
      card.innerHTML = Cards.art('back');
    }
  }

  async function flyCard(root, fromNode) {
    const cup = root.querySelector('.bt-cup');
    if (!cup || !fromNode || reduced()) return;
    const from = point(fromNode);
    const to = point(cup);
    const r = root.getBoundingClientRect();
    const card = element(root, 'bt-offering');
    card.setAttribute('aria-hidden', 'true');
    card.innerHTML = Cards.art('back');
    card.style.left = from.x - r.left + 'px';
    card.style.top = from.y - r.top + 'px';
    card.style.width = Math.min(115, from.size) + 'px';
    const x = to.x - from.x;
    const y = to.y - from.y;
    try {
      await card.animate(
        [
          { transform: 'rotate(-8deg)' },
          {
            transform:
              'translate(' + x * 0.55 + 'px,' + (y * 0.55 - to.size * 0.6) + 'px) rotate(15deg) scale(.8)',
            offset: 0.55,
          },
          {
            transform: 'translate(' + x + 'px,' + (y - to.size * 0.22) + 'px) rotate(-14deg) scale(.08)',
            opacity: 0,
          },
        ],
        { duration: 580, easing: 'ease-in-out' },
      ).finished;
    } finally {
      card.remove();
    }
  }
  return { render, flyCard };
})();
