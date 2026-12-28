'use strict';

// Both tables use only completed, public results. Never infer an outcome from a player's input.
const ResultMedals = (() => {
  let active;

  function ballot(entry) {
    if (!entry?.open) return null;
    const yes = entry.votes.filter(Boolean).length;
    const no = entry.votes.length - yes;
    return {
      kind: entry.pass ? 'yes' : 'no',
      sound: entry.pass ? 'magic' : 'fail',
      title: entry.pass ? 'ทีมผ่านมติ' : yes === no ? 'เสียงเสมอ · ทีมไม่ผ่าน' : 'ทีมไม่ผ่านมติ',
      detail: `เห็นชอบ ${yes} · คัดค้าน ${no}`,
      target: entry.pass ? '.mapCoin' : '.rejections > span',
      index: (entry.pass ? entry.mission : entry.attempt) - 1,
    };
  }

  function quest(result, number) {
    return {
      kind: result.success ? 'won' : 'lost',
      sound: result.success ? 'success' : 'fail',
      title: result.success ? 'ภารกิจสำเร็จ' : 'ภารกิจล้มเหลว',
      detail: `ด่าน ${number} · ไพ่ล้มเหลว ${result.curses} ใบ`,
      target: '.mapCoin',
      index: number - 1,
    };
  }

  function latest(before, after) {
    // A poll may skip multiple transitions. Show the newest resolved event only.
    if (after.missions.length > before.missions.length &&
        after.history.at(-1)?.mission === after.missions.length)
      return quest(after.missions.at(-1), after.missions.length);
    if (after.history.length > before.history.length) return ballot(after.history.at(-1));
    return null;
  }

  function clear() {
    if (!active) return;
    clearTimeout(active.timer);
    active.node.remove();
    active = null;
  }

  function show(event, speed = 1) {
    clear();
    if (!event || document.hidden) return;
    const node = document.createElement('div');
    node.className = 'resultMedal';
    node.dataset.kind = event.kind;
    node.setAttribute('role', 'status');
    node.innerHTML = '<div class="medalDisc">' + Coins.face(event.kind) + '</div>' +
      '<div class="medalRibbon"><strong>' + event.title + '</strong><span>' + event.detail + '</span></div>';
    const disc = node.firstElementChild;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = ms => ms / speed;
    const run = active = {node};
    const later = (fn, ms) => { run.timer = setTimeout(fn, duration(ms)); };
    const target = () => document.querySelectorAll('#mapOpen ' + event.target)[event.index];

    // Wait for the new phase to finish laying out the board, including the final quest.
    requestAnimationFrame(() => {
      if (active !== run) return;
      const board = document.querySelector('#stage, .board-host');
      const rect = board.getBoundingClientRect();
      const x = Math.max(0, rect.left) + (Math.min(innerWidth, rect.right) - Math.max(0, rect.left)) / 2;
      const y = (Math.max(0, rect.top) + Math.min(innerHeight, rect.bottom)) / 2;
      const margin = Math.min(145, innerWidth / 2);
      node.style.left = Math.max(margin, Math.min(innerWidth - margin, x)) + 'px';
      node.style.top = Math.max(100, Math.min(innerHeight - 115, y)) + 'px';
      document.body.append(node);
      if (still) return later(clear, 1700);
      disc.animate([
        {transform:'perspective(550px) translateY(44px) rotateY(-230deg) scale(.25)', opacity:0},
        {transform:'perspective(550px) translateY(-9px) rotateY(16deg) scale(1.12)', opacity:1, offset:.75},
        {transform:'none'}
      ],{duration:duration(490),easing:'ease-out'});
      node.lastElementChild.animate([{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'none'}],
        {duration:duration(280),delay:duration(120),fill:'backwards'});
      later(() => {
        const end = target()?.getBoundingClientRect();
        if (!end || !end.width || end.bottom <= 0 || end.top >= innerHeight) return clear();
        const start = disc.getBoundingClientRect();
        const dx = end.left + end.width/2 - start.left - start.width/2;
        const dy = end.top + end.height/2 - start.top - start.height/2;
        node.lastElementChild.animate([{opacity:1},{opacity:0}],{duration:duration(180),fill:'forwards'});
        disc.animate([
          {transform:'none'},
          {transform:`translate(${dx*.42}px,${dy*.6-18}px) scale(.77) rotate(-12deg)`,offset:.48},
          {transform:`translate(${dx}px,${dy}px) scale(${end.width/start.width})`}
        ],{duration:duration(570),fill:'forwards',easing:'cubic-bezier(.5,0,.24,1)'});
        later(() => {
          target()?.animate([{filter:'brightness(2.1) drop-shadow(0 0 10px #ffda70)'},{filter:'none'}],
            {duration:duration(550)});
          clear();
        },570);
      },1530);
    });
  }
  document.addEventListener('visibilitychange', clear);
  window.addEventListener('resize', clear);
  window.addEventListener('pagehide', clear);
  return {clear, show, latest, quest, ballot};
})();
