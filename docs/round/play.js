'use strict';
const $ = (q) => document.querySelector(q);
const stage = $('#stage'),
  dock = $('#dock'),
  center = $('#center'),
  dialog = $('dialog');
let names, anchors, heads, seats, cast;
const roles = {
  mage: 'เมอร์ลิน',
  assassin: 'มือสังหาร',
  knight: 'อัศวิน',
  shadow: 'สมุนฝ่ายโจร',
  percival: 'เพอร์ซิวัล',
  morgana: 'มอร์กานา',
  mordred: 'มอร์เดร็ด',
  oberon: 'โอเบอรอน',
};
const extraRules = {
  percival: 'มองหาเมอร์ลินเพื่อปกป้อง',
  morgana: 'ทำให้เพอร์ซิวัลเห็นคุณเป็นผู้ที่อาจเป็นเมอร์ลิน',
  mordred: 'ซ่อนตัวจากเมอร์ลิน',
  oberon: 'ไม่รู้จักพวกพ้องและพวกพ้องก็ไม่รู้จัก',
};
let preference = 'random',
  extras = [];
const fiveClips = [
  '0 0,18% 0,19% 43%,23% 78%,0 78%',
  '18% 0,36.5% 0,36.5% 49%,19.5% 49%',
  '36.5% 0,63% 0,63% 47%,36.5% 47%',
  '63% 0,82% 0,82% 51%,63% 51%',
  '82% 0,100% 0,100% 85%,79% 85%,79% 55%,82% 51%',
];
const portraits = document.createElement('style');
document.head.append(portraits);
function arrange(n) {
  const layout = Seating.layout(n);
  ({ names, anchors, heads } = layout);
  const { actors } = layout;
  stage.dataset.count = n;
  $('#council').hidden = n !== 5;
  $('#wideCouncil').hidden = n !== 10;
  const ensemble = $('#ensemble');
  ensemble.replaceChildren();
  ensemble.hidden = !actors.length;
  ensemble.setAttribute('aria-label', 'สภา ' + n + ' คน เอลดันอยู่ทางซ้าย');
  if (!ensemble.hidden) {
    const table = document.createElement('div');
    table.className = 'tabletop';
    ensemble.append(table);
  }
  cast = actors.map(({ key, style, sheet }, i) => {
    const actor = document.createElement('div');
    actor.dataset.seat = i;
    actor.className = 'actor ' + sheet + ' ' + key;
    actor.style.cssText = style;
    ensemble.append(actor);
    return { element: actor, sheet };
  });
  const picture = n === 5 ? $('#council') : $('#wideCouncil');
  portraits.textContent =
    (cast.length ? '' : '.portrait{background-image:url("' + picture.src + '")}') +
    layout.portraits.map((style, i) => '.portrait.p' + i + '{' + style + '}').join('');
  $('#seats').replaceChildren();
  $('#poses').replaceChildren();
  seats = anchors.map(([x, y], i) => {
    const el = document.createElement('button');
    el.className = 'seat';
    if (n === 10 && (i === 0 || i >= 5)) el.dataset.side = x < 50 ? 'left' : 'right';
    if (cast.length) {
      const { side, flank } = actors[i];
      if (flank) el.dataset.flank = '';
      if (side) el.dataset.side = side;
      else el.dataset.far = i;
    }
    el.style.left = x + '%';
    el.style.top = y + '%';
    el.innerHTML = '<span class="socket"></span><strong></strong>';
    if (cast.length) {
      // Give touch browsers an explicit target at the face, so they do
      // not snap a tap to another player's nearby button.
      const face = document.createElement('span');
      face.className = 'faceHit';
      face.style.left = 'calc(50% + ' + (heads[i][0] - x) + 'cqw)';
      face.style.top = 'calc(50% + ' + ((heads[i][1] - y) * 941) / 1672 + 'cqw)';
      el.append(face);
    }
    el.onclick = () => lock(() => toggleSeat(i));
    $('#seats').append(el);
    if (n === 5) {
      const layer = document.createElement('div');
      layer.style.clipPath = 'polygon(' + fiveClips[i] + ')';
      $('#poses').append(layer);
    }
    return el;
  });
}
const who = (i) => (i === 0 ? 'คุณ' : names[i]);
const roundName = () => 'ภารกิจที่ ' + (game.missions.length + 1);
const lineUp = (arr) => arr.map(who).join(' · ');
const scoreLine = () => {
  const { good, bad } = R.score(game);
  return 'ฝ่ายอัศวิน ' + good + ' · ฝ่ายโจร ' + bad;
};
const portrait = (i) =>
  '<span class="portrait p' + i + (cast[i] ? ' ' + cast[i].sheet : '') + '" aria-hidden="true"></span>';
const icon = (id) =>
  '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#' + id + '"/></svg>';
const quotes = (details = false) =>
  game.clues
    .map(
      ({ speaker, target, accuse, reason }) =>
        '<div class="speech">' +
        portrait(speaker) +
        '<div><b>' +
        names[speaker] +
        '</b> <span>“' +
        (accuse ? 'ระวัง' + names[target] + ' ไว้ให้ดี' : 'ข้าไว้ใจ' + names[target]) +
        '”</span>' +
        (details && reason ? '<small class="evidence">' + reason + '</small>' : '') +
        '</div></div>',
    )
    .join('');
const purse = $('#purse');
const etching = Array.from(
  { length: 60 },
  (_, i) =>
    '<path transform="rotate(' +
    i * 6 +
    ' 100 100)" d="M100 28V' +
    (i % 5 === 0 ? 5 : i % 2 ? 20 : 12) +
    '"/>',
).join('');
$('#frontispiece').innerHTML =
  '<svg viewBox="0 0 200 200" fill="none" stroke="currentColor">' +
  '<circle cx="100" cy="100" r="65"/><circle cx="100" cy="100" r="68" stroke-dasharray="1 5"/>' +
  etching +
  '</svg><span>' +
  Relics.cup +
  '</span>';
const card = (kind = 'back', cls = '') => '<span class="card ' + cls + '">' + Cards.art(kind) + '</span>';
const primary = (label, id = 'next') => '<button class="primary" id="' + id + '">' + label + '</button>';
const point = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, size: r.width };
};
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const R = RoundRules,
  socket = (i) => seats[i].querySelector('.socket'),
  list = (arr) => arr.map((i) => names[i]).join(' · ');
let game,
  busy = false,
  speed = 1,
  sound = true,
  toastTimer,
  activeDrag;
const duration = (ms) => (reduced() ? 0 : ms / speed);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, duration(ms)));
function toast(message) {
  clearTimeout(toastTimer);
  $('#message').textContent = message;
  toastTimer = setTimeout(() => ($('#message').textContent = ''), 2400);
}
async function lock(fn) {
  if (busy || activeDrag) return;
  busy = true;
  try {
    await fn();
  } finally {
    busy = false;
  }
}
function button(id, fn) {
  $(id).onclick = () => lock(fn);
}
function update(title, body, actions = '', tip = '', kicker = '') {
  const refocus = dock.contains(document.activeElement) || purse.contains(document.activeElement);
  dock.innerHTML =
    '<div class="copy">' +
    (kicker ? '<div class="kicker">' + kicker + '</div>' : '') +
    '<h1 tabindex="-1">' +
    title +
    '</h1><p>' +
    body +
    '</p>' +
    (tip ? '<div class="note">' + tip + '</div>' : '') +
    '</div><div class="actions">' +
    actions +
    '</div>';
  if (refocus) dock.querySelector('h1').focus({ preventScroll: true });
}
function phase(key, step) {
  game.phase = key;
  if (key !== 'nominate') purse.replaceChildren();
  clearTimeout(toastTimer);
  $('#message').textContent = '';
  $('#voices').innerHTML = ['nominate', 'vote'].includes(key)
    ? '<div class="asideTitle">เสียงในสภา <small>บอตอาจประเมินผิด</small></div>' +
      quotes() +
      '<button id="recall">' +
      icon('book') +
      ' ฟังเสียงในสภา</button>'
    : '';
  if ($('#recall')) $('#recall').onclick = () => $('#log').click();
  document.body.dataset.phase = key;
  QuestMap.update(game, who);
  $('#private').hidden = !game.seen;
  $('#log').hidden = !game.seen;
  const atShrine = step > 2 && (key !== 'finish' || stage.classList.contains('away'));
  $('#council').setAttribute('aria-hidden', atShrine || names.length > 5);
  $('#wideCouncil').setAttribute('aria-hidden', atShrine || names.length !== 10);
  $('#ensemble').setAttribute('aria-hidden', atShrine || !cast.length);
  $('#sanctuary').setAttribute('aria-hidden', !atShrine);
}
function pop(heading, html) {
  $('#heading').textContent = heading;
  $('#detail').innerHTML = html;
  dialog.showModal();
  dialog.scrollTop = 0;
}
function roleText() {
  const own = game.players[0];
  const { allies, enemies, candidates } = R.known(game.players, 0);
  if (own === 'mage')
    return (
      'ฝ่ายอัศวิน · โจรที่มองเห็นคือ ' +
      list(enemies) +
      (extras.includes('mordred') ? '<br>มอร์เดร็ดซ่อนตัวอยู่' : '') +
      '<br>อย่าให้มือสังหารจับได้ว่าคุณรู้'
    );
  if (own === 'percival')
    return (
      'ฝ่ายอัศวิน · ' +
      (candidates.length === 2
        ? 'เมอร์ลินกับมอร์กานาคือสองคนนี้<br>' + list(candidates) + ' · คุณต้องแยกให้ออก'
        : list(candidates) + ' คือเมอร์ลิน ช่วยปกป้องเขา')
    );
  if (own === 'knight') return 'ฝ่ายอัศวิน · ช่วยกันทำภารกิจให้สำเร็จ 3 ด่าน และปกป้องตัวตนของเมอร์ลิน';
  if (own === 'oberon')
    return 'ฝ่ายโจร · คุณกับโจรคนอื่นไม่รู้จักกัน<br>เลือกขัดขวางหรือส่งไพ่สำเร็จเพื่อพรางตัว';
  return (
    'ฝ่ายโจร · ' +
    (allies.length ? 'พวกของคุณคือ ' + list(allies) : 'คุณมองไม่เห็นพวกเดียวกัน') +
    '<br>' +
    (own === 'assassin'
      ? 'เมื่ออัศวินผ่านครบ 3 ด่าน คุณทายเมอร์ลินได้ครั้งเดียวเพื่อพลิกชนะ'
      : extraRules[own] || 'เลือกขัดขวางหรือส่งไพ่สำเร็จเพื่อพรางตัว')
  );
}
function seatPoint(i) {
  return point(socket(i));
}
stage.addEventListener('click', (e) => {
  if (game.phase !== 'nominate' || busy || activeDrag || e.target.closest('.seat')) return;
  const i = aim(e.clientX, e.clientY, 0, 0, { x: 0, y: 0 });
  if (i >= 0) lock(() => toggleSeat(i));
});
function highlightSeat(i, on) {
  cast[i]?.element.classList.toggle('chosen', on);
  if (names.length === 5) $('#poses').children[i].classList.toggle('chosen', on);
}
function drawSeats(showVotes = false) {
  seats.forEach((seat, i) => {
    const on = game.team.includes(i),
      pick = game.phase === 'nominate';
    seat.disabled = !pick;
    seat.className = 'seat' + (on ? ' selected' : '') + (pick ? ' pickable' : '');
    seat.classList.toggle('leader', game.seen && game.leader === i && game.phase !== 'role');
    seat.setAttribute('aria-pressed', on);
    seat.setAttribute(
      'aria-label',
      (i === 0 ? 'คุณ · ' : '') +
        names[i] +
        (showVotes ? (game.votes[i] ? ' เห็นชอบ' : ' คัดค้าน') : on ? ' อยู่ในทีม' : ''),
    );
    highlightSeat(i, on);
    socket(i).innerHTML = showVotes ? Coins.face(game.votes[i] ? 'yes' : 'no') : on ? Coins.face('team') : '';
    seat.querySelector('strong').textContent = i === 0 ? 'คุณ' : names[i];
    if (showVotes) seat.dataset.vote = game.votes[i] ? 'yes' : 'no';
    else delete seat.dataset.vote;
  });
}
function setLeader(i) {
  game.leader = i;
  const sword = $('#sword');
  sword.hidden = false;
  sword.style.left = anchors[i][0] + (i === 4 ? -10 : i === 0 ? 10 : 6) + '%';
  sword.style.top = anchors[i][1] + (i === 4 || i === 0 ? 9 : 11) + '%';
}
function motion(el, frames, ms) {
  return el
    .animate(frames, { duration: duration(ms), easing: 'ease-in-out', fill: 'none' })
    .finished.catch(() => {});
}
async function floatObject(html, from, to, ms = 500, angle = 0) {
  if (reduced()) return;
  const el = document.createElement('div');
  el.className = 'flight';
  el.innerHTML = html;
  el.style.cssText = 'left:' + from.x + 'px;top:' + from.y + 'px';
  el.firstElementChild.style.width = from.size + 'px';
  document.body.append(el);
  const dx = to.x - from.x,
    dy = to.y - from.y,
    scale = to.size / from.size;
  const frame = (k, lift, s, r) => ({
    transform:
      'translate(-50%,-50%) translate(' +
      dx * k +
      'px,' +
      (dy * k - lift) +
      'px) scale(' +
      s +
      ') rotate(' +
      r +
      'deg)',
  });
  await motion(
    el,
    [
      frame(0, 0, 1, 0),
      frame(0.5, Math.min(60, Math.abs(dy) * 0.3 + 12), 0.65 + 0.5 * scale, angle),
      frame(1, 0, scale, 0),
    ],
    ms,
  );
  el.remove();
}
async function turn(el, kind) {
  SFX.play('flip', 0.66);
  await motion(
    el,
    [{ transform: 'perspective(500px) rotateY(0)' }, { transform: 'perspective(500px) rotateY(90deg)' }],
    170,
  );
  el.innerHTML = Cards.art(kind);
  await motion(
    el,
    [{ transform: 'perspective(500px) rotateY(-90deg)' }, { transform: 'perspective(500px) rotateY(0)' }],
    195,
  );
}
// Aim at either a person's portrait or their place on the table. Short flicks
// project the last stroke along its velocity. Taps use the same release handler.
function aim(x, y, vx, vy, origin) {
  // A release over a name belongs to that seat even when a neighbouring
  // coin is closer. The dragged copy has pointer-events disabled.
  const direct = document.elementFromPoint(x, y)?.closest('.seat');
  if (direct) return seats.indexOf(direct);
  const rect = stage.getBoundingClientRect();
  const candidates = seats.map((s, i) => {
    const a = seatPoint(i),
      head = heads[i];
    const b = { x: rect.left + (rect.width * head[0]) / 100, y: rect.top + (rect.height * head[1]) / 100 };
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
    const distance = Math.hypot(x - a.x - dx * t, y - a.y - dy * t);
    const dot = (a.x - origin.x) * (x - origin.x) + (a.y - origin.y) * (y - origin.y);
    const alignment =
      dot / (Math.hypot(a.x - origin.x, a.y - origin.y) * Math.hypot(x - origin.x, y - origin.y) || 1);
    return { i, distance, alignment };
  });
  const nearest = candidates.sort((a, b) => a.distance - b.distance)[0];
  if (nearest.distance < Math.max(26, rect.width * 0.083)) return nearest.i;
  if (vy < -0.24 && origin.y - y > 28) {
    const best = candidates.sort((a, b) => b.alignment - a.alignment)[0];
    if (best.alignment > 0.91) return best.i;
  }
  return -1;
}
function atCup(x, y) {
  const r = $('.cup').getBoundingClientRect();
  return (
    Math.abs(x - r.left - r.width / 2) < r.width * 0.72 &&
    Math.abs(y - r.top - r.height * 0.34) < r.height * 0.76
  );
}
function onTable(x, y) {
  const r = stage.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}
function drag(el, kind, onRelease) {
  el.dataset.gesture = '';
  el.style.touchAction = 'none';
  el.onclick = (e) => {
    if (e.detail === 0 && !busy && !activeDrag) lock(() => onRelease(null));
  };
  el.onpointerdown = (e) => {
    if (busy || activeDrag || !e.isPrimary || e.button !== 0) return;
    if (e.pointerType === 'mouse') e.preventDefault();
    const origin = point(el),
      x0 = e.clientX,
      y0 = e.clientY;
    const token = { id: e.pointerId };
    activeDrag = token;
    el.setPointerCapture(token.id);
    let ghost,
      last = e,
      vx = 0,
      vy = 0,
      over = -1;
    function move(ev) {
      if (token !== activeDrag || ev.pointerId !== token.id) return;
      if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      if (!ghost) {
        ghost = document.createElement('div');
        ghost.className = 'flight';
        ghost.innerHTML = el.innerHTML.replaceAll('id="', 'id="grab-').replaceAll('url(#', 'url(#grab-');
        ghost.style.cssText =
          'width:' +
          origin.size +
          'px;height:' +
          el.offsetHeight +
          'px;translate:-50% -50%;filter:drop-shadow(0 12px 8px #0008)';
        document.body.append(ghost);
        el.style.opacity = '.2';
        SFX.play(kind === 'card' ? 'paper' : 'pick');
      }
      const dt = Math.max(8, ev.timeStamp - last.timeStamp);
      vx = (ev.clientX - last.clientX) / dt;
      vy = (ev.clientY - last.clientY) / dt;
      last = ev;
      ghost.style.left = ev.clientX + 'px';
      ghost.style.top = ev.clientY + 'px';
      ghost.style.rotate = Math.max(-14, Math.min(14, vx * 8)) + 'deg';
      if (kind === 'team') {
        over = aim(ev.clientX, ev.clientY, vx, vy, origin);
        seats.forEach((s, i) => s.classList.toggle('aim', over === i));
      }
      if (kind === 'card') $('.cup').classList.toggle('aim', atCup(ev.clientX, ev.clientY));
    }
    function finish(ev) {
      if (activeDrag !== token || ev.pointerId !== token.id) return;
      const { clientX: x, clientY: y } = ev;
      activeDrag = null;
      ghost?.remove();
      el.style.opacity = '';
      seats.forEach((s) => s.classList.remove('aim'));
      $('.cup')?.classList.remove('aim');
      el.onpointerup = el.onpointermove = el.onpointercancel = el.onlostpointercapture = null;
      if (ev.type !== 'pointerup') return;
      if (!ghost) return lock(() => onRelease(null));
      if (kind === 'team') {
        if (Math.abs(ev.timeStamp - last.timeStamp) > 110) vx = vy = 0;
        over = aim(x, y, vx, vy, origin);
        if (over < 0) return toast('ปัดเหรียญไปทางคนที่ต้องการ หรือแตะที่นั่ง');
      } else if (kind === 'card') {
        if (!atCup(x, y)) {
          toast('วางการ์ดบนจอก หรือแตะไพ่เพื่อส่ง');
          return lock(() => floatObject(card(el.id), { x, y, size: origin.size }, origin, 240, -8));
        }
      } else if (kind !== 'flip' && y0 - y < 24 && !onTable(x, y)) {
        return toast('ลากไปที่โต๊ะ ปัดขึ้น หรือแตะเพื่อส่ง');
      }
      lock(() => onRelease({ x, y, size: origin.size, vx, vy, over }));
    }
    el.onpointermove = move;
    el.onpointerup = el.onpointercancel = el.onlostpointercapture = finish;
  };
}
function intro(n = game?.players.length || 5) {
  const slots = R.counts(n);
  // Keep preferences when possible, never remove the two mandatory roles.
  extras = extras.filter((r, i) => !R.enemy(r) || extras.slice(0, i + 1).filter(R.enemy).length < slots.bad);
  if (!R.deck(n, extras).includes(preference)) preference = 'random';
  game = R.create(n, preference, extras);
  arrange(n);
  game.clues = CouncilAI.testimony(game);
  phase('intro', 0);
  $('#seal')?.remove();
  stage.className = '';
  $('#seats').hidden = true;
  $('#sword').hidden = true;
  $('#sword').innerHTML = Relics.sword;
  drawSeats();
  center.innerHTML =
    '<button class="pile" aria-label="แจกไพ่">' +
    Array.from({ length: n }, (_, i) => {
      const spread = i === n - 1 ? 0 : ((i % 2 === 0 ? -1 : 1) * Math.ceil((n - 1 - i) / 2) * 44) / n;
      return '<span class="card" style="--angle:' + spread + 'deg">' + Cards.art('back') + '</span>';
    }).join('') +
    '</button>';
  const picker =
    '<div id="countPicker" role="group" aria-label="เลือกจำนวนผู้เล่น">' +
    [5, 6, 7, 8, 9, 10]
      .map(
        (count) =>
          '<button data-count-choice="' +
          count +
          '" aria-label="' +
          count +
          ' คน" aria-pressed="' +
          (count === n) +
          '">' +
          count +
          '</button>',
      )
      .join('') +
    '</div>';
  update(
    'ภารกิจจอกศักดิ์สิทธิ์',
    'เลือกจำนวนผู้เล่น · คุณและบอต ' + (n - 1) + ' คน',
    picker +
      '<small class="split">อัศวิน ' +
      slots.good +
      ' คน &nbsp; · &nbsp; โจร ' +
      slots.bad +
      ' คน</small>' +
      primary('แจกไพ่บทบาท') +
      '<div class="intro-links"><button id="guide">' +
      icon('book') +
      'วิธีเล่น</button>' +
      '<button id="config">' +
      icon('cards') +
      'จัดบทบาท</button></div>',
    '',
    'สภาอัศวิน · ชิงชัย 3 ใน 5 ด่าน',
  );
  $('#guide').onclick = guide;
  $('#config').onclick = () => $('#settings').click();
  dock.querySelectorAll('[data-count-choice]').forEach(
    (b) =>
      (b.onclick = () => {
        const next = +b.dataset.countChoice;
        const before = extras.length;
        intro(next);
        if (extras.length < before) toast('ปรับจำนวนบทบาทเสริมตามที่นั่งฝ่ายโจร');
        dock.querySelector('[data-count-choice="' + next + '"]').focus({ preventScroll: true });
      }),
  );
  button('#next', deal);
  button('.pile', deal);
}
async function deal() {
  phase('deal', 0);
  const from = point($('.pile .card:last-child'));
  update('แจกไพ่ลับ', 'ทุกคนได้รับไพ่คนละหนึ่งใบ');
  $('#seats').hidden = false;
  await Promise.all(
    seats
      .map((_, i) => (i + 1) % seats.length)
      .map(async (i, j) => {
        await wait(Math.min(145, 800 / names.length) * j);
        SFX.play('deal', 0.72, (i / (names.length - 1)) * 1.6 - 0.8);
        $('.pile .card:last-child')?.remove();
        const target = seatPoint(i);
        await floatObject(card(), from, { ...target, size: target.size * 0.85 }, 440, i % 2 ? 24 : -24);
        socket(i).innerHTML = card();
        socket(i).firstChild.style.width = '85%';
      }),
  );
  await wait(350);
  center.replaceChildren();
  drawSeats();
  phase('flip', 0);
  update(
    'เปิดไพ่ของคุณ',
    'แตะหรือปัดไพ่เพื่อดูบทบาทลับ',
    '<button aria-label="พลิกไพ่" id="mycard" class="card titlecard">' + Cards.art('back') + '</button>',
    '',
    'คุณคือเอลดัน · เกราะทองทางซ้าย',
  );
  drag($('#mycard'), 'flip', async () => {
    await turn($('#mycard'), game.players[0]);
    game.seen = true;
    phase('role', 0);
    update(
      roles[game.players[0]],
      roleText(),
      card(game.players[0], 'titlecard') + primary('รับดาบผู้นำ'),
      '',
      'ข้อมูลจากผู้ดำเนินเกม · เฉพาะคุณ',
    );
    button('#next', async () => {
      game.team = [];
      setLeader(0);
      const dest = names.length === 5 ? point($('#sword')) : seatPoint(0);
      $('#sword').hidden = true;
      SFX.play('sword');
      await floatObject(
        '<span class="blade">' + Relics.sword + '</span>',
        { ...point(stage), size: 55 },
        dest,
        640,
        60,
      );
      setLeader(0);
      nominate();
    });
  });
}
function nominate() {
  phase('nominate', 1);
  drawSeats();
  const n = game.requiredSize - game.team.length;
  purse.innerHTML = Array.from(
    { length: n },
    () => '<button class="coin token" aria-label="โยนเหรียญเลือกสมาชิก">' + Coins.face('team') + '</button>',
  ).join('');
  const party = Array.from({ length: game.requiredSize }, (_, slot) => {
    const i = game.team[slot];
    if (i === undefined) return '<span class="member"><i>?</i>รอเลือก</span>';
    return (
      '<button class="member" data-return="' +
      i +
      '" aria-label="เรียกเหรียญคืนจาก' +
      who(i) +
      '">' +
      portrait(i) +
      who(i) +
      '</button>'
    );
  }).join('');
  update(
    n ? 'เลือกอีก ' + n + ' คน' : 'พร้อมเสนอทีม',
    n ? 'โยนเหรียญหรือแตะชื่อ เลือกตัวเองได้' : 'แตะรูปสมาชิกเพื่อเปลี่ยนคน',
    '<div class="party" data-size="' +
      game.requiredSize +
      '">' +
      party +
      '</div>' +
      (n ? '' : primary('เสนอทีมให้สภา')),
    game.rejections === 4 ? 'ถ้าทีมนี้ไม่ผ่าน ฝ่ายโจรชนะ' : '',
    roundName() + ' · ทีม ' + game.team.length + '/' + game.requiredSize + ' คน',
  );
  if (!n) button('#next', voting);
  dock
    .querySelectorAll('[data-return]')
    .forEach((el) => (el.onclick = () => lock(() => toggleSeat(+el.dataset.return))));
  purse.querySelectorAll('.coin').forEach((el) =>
    drag(el, 'team', (hit) => {
      if (hit) return toggleSeat(hit.over, hit, el);
      el.classList.add('gripped');
      toast('แตะชื่อสมาชิกบนโต๊ะเพื่อโยนเหรียญ');
    }),
  );
}
async function toggleSeat(i, hit, el) {
  if (game.phase !== 'nominate' || i < 0 || !seats[i]) return;
  const taken = game.team.includes(i);
  if (taken && hit) return toast('ที่นั่งนี้ได้รับเหรียญแล้ว');
  if (!taken && game.team.length === game.requiredSize) return toast('แตะคนที่เลือกเพื่อเรียกเหรียญคืนก่อน');
  const target = seatPoint(i);
  if (taken) {
    socket(i).replaceChildren();
    const dst = point(purse);
    await Coins.fly(
      'team',
      target,
      { x: dst.x, y: dst.y, size: purse.offsetHeight },
      { duration: duration(430) },
    );
    game.team = game.team.filter((v) => v !== i);
  } else {
    el = el || $('.token');
    const from = hit || point(el);
    el.style.visibility = 'hidden';
    await Coins.fly('team', from, target, {
      vx: hit?.vx,
      vy: hit?.vy,
      duration: duration(hit ? 570 : 730),
    });
    game.team.push(i);
  }
  nominate();
  seats[i].classList.add('hit');
}
function voting() {
  phase('vote', 2);
  drawSeats();
  const needed = Math.floor(names.length / 2) + 1;
  const hand =
    '<div class="hand">' +
    ['yes', 'no']
      .map((k, i) => {
        const text = i ? 'คัดค้าน' : 'เห็นชอบ';
        return (
          '<div class="item"><button class="coin" aria-label="' +
          text +
          '" id="' +
          k +
          '">' +
          Coins.face(k) +
          '</button><small>' +
          text +
          '</small></div>'
        );
      })
      .join('') +
    '</div>';
  update(
    'รับรองทีมนี้ไหม',
    lineUp(game.team),
    hand,
    'ต้องได้ ' +
      needed +
      ' เสียง · มติตก ' +
      game.rejections +
      '/5' +
      (game.rejections === 4 ? ' · หากตกอีกครั้ง โจรชนะ' : ''),
    roundName() + ' · ' + who(game.leader) + 'เสนอ ' + game.requiredSize + ' คน',
  );
  for (const k of ['yes', 'no']) drag($('#' + k), 'vote', (hit) => castVote(k, hit));
}
async function castVote(kind, hit) {
  const from = hit || point($('#' + kind));
  phase('voting', 2);
  const pass = R.vote(game, CouncilAI.ballot(game, kind === 'yes'));
  update('รอเปิดมติ', 'ทุกคนวางเหรียญคว่ำหน้า');
  await Promise.all(
    seats.map(async (s, i) => {
      await wait(i ? 140 + Math.random() * 420 : 0);
      const dst = seatPoint(i);
      const src = i ? { x: dst.x, y: dst.y - dst.size, size: dst.size * 0.6 } : from;
      socket(i).replaceChildren();
      await Coins.fly('back', src, dst, { duration: duration(i ? 380 : 620) });
      socket(i).innerHTML = Coins.face('back');
    }),
  );
  await wait(320);
  await Promise.all(
    game.votes.map((v, i) => Coins.flip(socket(i), v ? 'yes' : 'no', reduced() || speed > 1)),
  );
  game.history.at(-1).open = true;
  drawSeats(true);
  const yes = game.votes.filter(Boolean).length;
  const stop = game.outcome === 'deadlock';
  const next = (game.leader + 1) % names.length;
  phase('verdict', 2);
  SFX.play(pass ? 'magic' : 'fail', 0.58);
  update(
    pass
      ? 'ทีมผ่านมติ'
      : stop
        ? 'มติตกครบ 5 ครั้ง'
        : yes * 2 === names.length
          ? 'เสียงเสมอ · ทีมไม่ผ่าน'
          : 'ทีมไม่ผ่านมติ',
    'เห็นชอบ ' + yes + ' · คัดค้าน ' + (names.length - yes),
    pass
      ? primary('ไปทำภารกิจ')
      : stop
        ? primary('ดูผลเกม')
        : '<button class="blade" aria-label="ส่งดาบ">' +
          Relics.sword +
          '</button>' +
          primary('ส่งดาบให้' + who(next)),
    pass
      ? lineUp(game.team)
      : stop
        ? 'ฝ่ายโจรชนะ'
        : 'เลือกทีมใหม่ในด่านเดิม · มติตก ' + game.rejections + '/5',
    roundName() + ' · ' + scoreLine(),
  );
  if (pass) button('#next', ritualScene);
  else if (stop) button('#next', finish);
  else {
    drag($('.blade'), 'sword', passSword);
    button('#next', () => passSword(null));
  }
}
async function passSword(hit) {
  const from = hit || point($('.blade') || stage);
  const retry = game.rejections > 0;
  const i = R.advance(game);
  if (!retry) game.clues = CouncilAI.testimony(game);
  stage.className = '';
  center.replaceChildren();
  $('#seal')?.remove();
  phase('handover', 1);
  drawSeats();
  setLeader(i);
  const dest = names.length === 5 ? point($('#sword')) : seatPoint(i);
  $('#sword').hidden = true;
  update('ส่งดาบให้' + who(i), roundName() + ' · เลือก ' + game.requiredSize + ' คน');
  SFX.play('sword');
  await floatObject('<span class="blade">' + Relics.sword + '</span>', { ...from, size: 34 }, dest, 650, -82);
  setLeader(i);
  if (i === 0) return nominate();
  const next = CouncilAI.propose(game, game.requiredSize);
  drawSeats();
  await Promise.all(
    next.map(async (j, idx) => {
      await wait(idx * 135);
      await Coins.fly('team', { ...point(stage), size: seatPoint(j).size }, seatPoint(j), {
        duration: duration(510),
      });
      socket(j).innerHTML = Coins.face('team');
    }),
  );
  game.team = next;
  voting();
}
function ritualScene() {
  phase('ritual', 3);
  stage.className = 'away';
  center.innerHTML = '<span class="cup">' + Relics.cup + '</span>';
  SFX.play('magic');
  if (!game.team.includes(0)) {
    update(
      'คุณเฝ้าสภา',
      lineUp(game.team),
      primary('รอดูไพ่จากทีม'),
      'เฉพาะสมาชิกที่ออกภารกิจเท่านั้นที่ส่งไพ่ได้',
      roundName() + ' · ' + game.requiredSize + ' คน',
    );
    button('#next', () => sendCard(null, null));
    return;
  }
  const villain = R.enemy(game.players[0]);
  const hand =
    '<div class="hand">' +
    (villain ? ['bless', 'curse'] : ['bless'])
      .map((k) => {
        const text = k === 'bless' ? 'สำเร็จ' : 'ล้มเหลว';
        return (
          '<div class="item"><button class="card" id="' +
          k +
          '" aria-label="' +
          text +
          '">' +
          Cards.art(k) +
          '</button><small>' +
          text +
          '</small></div>'
        );
      })
      .join('') +
    '</div>';
  update(
    'ส่งไพ่ลงจอก',
    'ไพ่ล้มเหลว 1 ใบก็ขัดขวางภารกิจได้',
    hand,
    'ลากไพ่เข้าจอกหรือแตะเพื่อส่ง',
    roundName() + (villain ? ' · เลือกไพ่ได้ทั้งสองแบบ' : ' · อัศวินส่งได้เฉพาะไพ่สำเร็จ'),
  );
  for (const el of dock.querySelectorAll('.card')) drag(el, 'card', (hit) => sendCard(el, hit));
}
async function sendCard(el, hit) {
  const from = hit || (el ? point(el) : null);
  game.cards = R.submit(game, el?.id ?? null, CouncilAI.contribute);
  phase('mix', 3);
  update('สับไพ่ในจอก', 'ทีมส่งไพ่รวม ' + game.requiredSize + ' ใบโดยไม่เปิดเผยผู้ส่ง');
  const to = point($('.cup'));
  to.y -= to.size * 0.39;
  to.size *= 0.14;
  if (from) {
    SFX.play('paper');
    await floatObject(card(), from, to, 480, 20);
    SFX.play('cup');
  }
  const total = game.cards.length;
  await Promise.all(
    Array.from({ length: total - Number(Boolean(el)) }, async (_, i) => {
      const dir = i % 2 ? 1 : -1;
      await wait(135 * i + 20);
      SFX.play('paper', 0.7);
      await floatObject(
        card(),
        { x: to.x + dir * Math.min(innerWidth * 0.39, 320), y: to.y + 15, size: to.size * 3 },
        to,
        550,
        dir * 30,
      );
    }),
  );
  SFX.play('shuffle');
  await wait(180);
  center.innerHTML = game.cards.map(() => card()).join('');
  await Promise.all(
    [...center.children].map((el, i) => {
      const offset = (total - 1) / 2 - i;
      return motion(
        el,
        [
          { transform: 'translateX(' + offset * 112 + '%) scale(.4)' },
          { transform: 'translateX(' + offset * 200 + '%) rotate(' + -offset * 18 + 'deg)' },
          { transform: 'translateX(' + offset * 112 + '%) rotate(' + offset * 10 + 'deg)' },
          { transform: 'none' },
        ],
        870,
      );
    }),
  );
  phase('reveal', 4);
  game.opened = 0;
  revealPrompt();
}
function revealPrompt() {
  const count = game.opened;
  const curses = [...center.children].filter(
    (el, i) => el.classList.contains('open') && game.cards[i] === 'curse',
  ).length;
  update(
    'เปิดไพ่ ' + count + '/' + game.cards.length,
    roundName() + ' · ไพ่ล้มเหลว ' + curses + ' ใบ',
    primary(count === game.cards.length - 1 ? 'เปิดใบสุดท้าย' : 'เปิดไพ่ถัดไป'),
    'แตะหรือปัดไพ่คว่ำใบใดก็ได้',
  );
  const reveal = async (el) => {
    if (el.classList.contains('open')) return;
    const kind = game.cards[[...center.children].indexOf(el)];
    game.opened++;
    await turn(el, kind);
    el.classList.add('open');
    el.setAttribute('aria-label', kind === 'curse' ? 'ล้มเหลว' : 'สำเร็จ');
    SFX.play(kind === 'curse' ? 'fail' : 'magic', 0.42);
    if (game.opened === game.cards.length) {
      await wait(480);
      results();
    } else revealPrompt();
  };
  button('#next', () => reveal($('#center .card:not(.open)')));
  center.querySelectorAll('.card:not(.open)').forEach((el, i) => {
    el.setAttribute('aria-label', 'เปิดการ์ดคว่ำ ' + (i + 1));
    el.setAttribute('role', 'button');
    el.tabIndex = 0;
    drag(el, 'flip', () => reveal(el));
    el.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        lock(() => reveal(el));
      }
    };
  });
}
function paintSeal(success) {
  const rays = Array.from(
    { length: 12 },
    (_, i) =>
      '<path transform="rotate(' +
      i * 30 +
      ' 100 100)" d="M100 8 104 26 100 35 96 26Z" fill="currentColor"/>',
  ).join('');
  const crack =
    '<path class="scar" pathLength="1" stroke-linejoin="bevel" stroke-width="4" d="M118 3 106 52 123 63 86 101 107 97 83 144 91 151 62 196 M96 91 72 88 59 60 24 55M98 117 140 135 159 128 182 158"/>';
  stage.insertAdjacentHTML(
    'beforeend',
    '<svg id="seal" aria-hidden="true" viewBox="0 0 200 200" color="' +
      (success ? '#ffed9c' : '#ff9b88') +
      '" stroke="currentColor" fill="none"><g class="rim"><circle cx="100" cy="100" r="74" stroke-width="2"/><circle cx="100" cy="100" r="64" stroke-dasharray="2 5"/>' +
      (success ? rays : '') +
      '</g>' +
      (success ? '' : crack) +
      '</svg>',
  );
}
function results() {
  const result = R.resolve(game, game.cards);
  stage.classList.add(result.success ? 'success' : 'fail');
  paintSeal(result.success);
  SFX.play(result.success ? 'success' : 'fail');
  if (game.outcome) return finish();
  if (R.needsMark(game)) return finalGuess();
  phase('result', 4);
  const next = (game.leader + 1) % names.length;
  update(
    'ภารกิจที่ ' + game.missions.length + (result.success ? ' สำเร็จ' : ' ล้มเหลว'),
    'สำเร็จ ' + (game.cards.length - result.curses) + ' ใบ · ล้มเหลว ' + result.curses + ' ใบ',
    primary('ส่งดาบให้' + who(next)),
    'ด่านถัดไปใช้ ' + game.plan[game.missions.length].size + ' คน',
    scoreLine(),
  );
  button('#next', () => passSword(null));
}
function finalGuess() {
  // All quest cards have been revealed. Return to the table without the
  // previous team, leader or vote markers, and keep identities secret.
  phase('mark', 2);
  stage.className = 'lastStand';
  $('#seal')?.remove();
  $('#seats').hidden = true;
  $('#sword').hidden = true;
  seats.forEach((_, i) => highlightSeat(i, false));
  center.innerHTML = '<span class="blade" aria-hidden="true">' + Relics.sword + '</span>';
  const targets = R.targets(game);
  const title = 'อัศวินผ่านครบ 3 ด่าน';
  if (game.players[0] !== 'assassin') {
    update(
      title,
      'ถ้ามือสังหารทายเมอร์ลินถูก ฝ่ายโจรจะพลิกชนะ',
      primary('ดูคำทายของมือสังหาร'),
      'มือสังหารทายได้ครั้งเดียว',
      scoreLine(),
    );
    button('#next', () => {
      // The bot uses public votes and completed missions, not Merlin's identity.
      const options = targets.map((i) => {
        const correct = game.history.filter((h) => {
          const result = game.missions[h.mission - 1];
          return h.pass && result && h.votes[i] === result.success;
        }).length;
        return { i, weight: Math.random() + 0.16 * correct };
      });
      return revealGuess(options.sort((a, b) => b.weight - a.weight)[0].i);
    });
    return;
  }
  update(
    'ใครคือเมอร์ลิน',
    'คุณเป็นมือสังหาร ทายถูกโจรพลิกชนะ',
    '<div class="targets">' +
      targets
        .map(
          (i) => '<button data-mark="' + i + '" aria-pressed="false">' + portrait(i) + names[i] + '</button>',
        )
        .join('') +
      '</div>' +
      primary('ยืนยันคำทาย'),
    'เปลี่ยนใจได้จนกว่าจะยืนยัน ทายได้ครั้งเดียว',
    title,
  );
  const confirm = $('#next');
  confirm.disabled = true;
  const choices = dock.querySelectorAll('[data-mark]');
  choices.forEach((btn) => {
    btn.onclick = () => {
      if (busy) return;
      choices.forEach((b) => b.setAttribute('aria-pressed', b === btn));
      confirm.disabled = false;
      const target = +btn.dataset.mark;
      confirm.textContent = 'ยืนยันคำทาย · ' + names[target];
      button('#next', () => revealGuess(target));
    };
  });
}
async function revealGuess(target) {
  const [x, y] = anchors[target];
  const blade = center.firstElementChild;
  const from = point(blade);
  const rect = stage.getBoundingClientRect();
  const dest = {
    x: rect.left + (rect.width * x) / 100,
    y: rect.top + (rect.height * y) / 100,
    size: from.size * 0.68,
  };
  blade.hidden = true;
  SFX.play('sword');
  await floatObject('<span class="blade">' + Relics.sword + '</span>', from, dest, 650, -65);
  R.lockTarget(game, target);
  highlightSeat(target, true);
  center.style.setProperty('--target-x', x + '%');
  center.style.setProperty('--target-y', y + '%');
  blade.hidden = false;
  finish();
}
function finish() {
  phase('finish', 4);
  const good = game.outcome === 'escaped';
  const win = good !== R.enemy(game.players[0]);
  const last = game.missions.at(-1);
  const reason = {
    deadlock: 'สภาปฏิเสธทีม 5 ครั้งติดกันในด่านเดียว',
    sabotage: 'ภารกิจล้มเหลวครบ 3 ด่าน',
    assassination: 'มือสังหารทายถูก · ' + names[game.mark] + ' คือเมอร์ลิน',
    escaped: 'มือสังหารเลือก' + names[game.mark] + ' แต่เมอร์ลินคือ' + names[game.players.indexOf('mage')],
  }[game.outcome];
  const summary =
    game.outcome === 'deadlock'
      ? ''
      : 'ด่าน ' +
        game.missions.length +
        (last.success ? ' สำเร็จ' : ' ล้มเหลว') +
        ' · ไพ่ล้มเหลว ' +
        last.curses +
        ' ใบ<br>';
  SFX.play(win ? 'success' : 'fail');
  update(
    good ? 'ฝ่ายอัศวินชนะ' : game.outcome === 'assassination' ? 'ฝ่ายโจรพลิกชนะ' : 'ฝ่ายโจรชนะ',
    summary + reason,
    '<button class="minor" id="disclose">เฉลยบทบาท</button>' + primary('เล่นอีกครั้ง'),
    'คุณเป็น' + roles[game.players[0]] + (win ? ' · ชนะเกม' : ' · แพ้เกม'),
    scoreLine(),
  );
  $('#disclose').onclick = () =>
    pop(
      'เปิดไพ่ทั้งสภา',
      names
        .map((name, i) => {
          const role = game.players[i],
            bad = R.enemy(role);
          return (
            '<div class="identity ' +
            (bad ? 'traitor' : 'loyal') +
            '">' +
            portrait(i) +
            '<div>' +
            name +
            (i === 0 ? ' (คุณ)' : '') +
            '<small>ฝ่าย' +
            (bad ? 'โจร' : 'อัศวิน') +
            '</small></div>' +
            '<span>' +
            roles[role] +
            '</span>' +
            card(role) +
            '</div>'
          );
        })
        .join(''),
    );
  button('#next', () => intro());
}
// Mobile browsers can suppress the synthetic click immediately following a
// flick. Only translate short, stationary single-finger taps on regular buttons.
// Pointer-captured objects keep the drag path above, and scrolling cancels a tap.
let tapStart;
document.addEventListener(
  'touchstart',
  (e) => {
    const button = e.target.closest('button:not([data-gesture])');
    tapStart = e.touches.length === 1 && button && !button.disabled ? { button, point: e.touches[0] } : null;
  },
  { passive: true },
);
document.addEventListener('touchcancel', () => (tapStart = null));
document.addEventListener(
  'touchmove',
  (e) => {
    if (!tapStart) return;
    const t = e.touches[0],
      p = tapStart.point;
    if (Math.hypot(t.clientX - p.clientX, t.clientY - p.clientY) > 10) tapStart = null;
  },
  { passive: true },
);
document.addEventListener(
  'touchend',
  (e) => {
    const start = tapStart;
    tapStart = null;
    if (!start || !e.cancelable || !start.button.isConnected || e.touches.length) return;
    e.preventDefault();
    start.button.click();
  },
  { passive: false },
);
document.addEventListener('pointerdown', () => SFX.unlock(), true);
document.addEventListener('keydown', () => SFX.unlock(), true);
$('#mapOpen').onclick = () => {
  if (busy || activeDrag) return toast('รอให้จบจังหวะนี้ก่อน');
  QuestMap.open(pop);
};
$('#close').onclick = () => dialog.close();
dialog.addEventListener('close', () => $('#detail').replaceChildren());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  dialog.close();
  if (['role', 'flip', 'ritual', 'vote', 'mark'].includes(game.phase)) {
    dock.style.visibility = 'hidden';
    $('#message').textContent = '';
  }
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && dock.style.visibility === 'hidden') {
    const reveal = () => {
      dock.style.visibility = '';
    };
    if (!dialog.open) pop('พักหน้าส่วนตัว', '<p>กดปิดเมื่อพร้อมเล่นต่อ</p>');
    dialog.addEventListener('close', reveal, { once: true });
  }
});
$('#private').onclick = () =>
  pop(
    'บทบาทของคุณ',
    card(game.players[0]) +
      '<h3>' +
      roles[game.players[0]] +
      '</h3><p>' +
      roleText() +
      '</p>' +
      (game.players[0] === 'assassin' && game.mark !== null
        ? '<p>คำทายของคุณ · ' + names[game.mark] + '</p>'
        : ''),
  );
$('#log').onclick = () => {
  const missions = game.missions
    .map(
      (m, j) =>
        '<div class="record"><b>ด่าน ' +
        (j + 1) +
        (m.success ? ' สำเร็จ' : ' ล้มเหลว') +
        '</b> · ไพ่ล้มเหลว ' +
        m.curses +
        ' ใบ<br>' +
        lineUp(m.team) +
        '</div>',
    )
    .join('');
  const ballots = game.history
    .slice()
    .reverse()
    .map(
      (h, index) =>
        '<details' +
        (index === 0 ? ' open' : '') +
        '><summary>ด่าน ' +
        h.mission +
        ' · มติครั้งที่ ' +
        h.attempt +
        ' · ' +
        (!h.open ? 'กำลังลงมติ' : h.pass ? 'ผ่าน' : 'ไม่ผ่าน') +
        '</summary>' +
        '<p>' +
        who(h.leader) +
        'เสนอ ' +
        lineUp(h.team) +
        '</p>' +
        (h.open
          ? h.votes
              .map(
                (v, i) =>
                  '<div class="row"><span>' +
                  who(i) +
                  '</span><span>' +
                  (v ? '✓ เห็นชอบ' : '× คัดค้าน') +
                  '</span></div>',
              )
              .join('')
          : '') +
        '</details>',
    )
    .join('');
  pop(
    'บันทึกสภา',
    '<h3>' +
      scoreLine() +
      '</h3>' +
      missions +
      '<hr><h3>เสียงในสภา</h3>' +
      quotes(true) +
      '<hr><h3>มติย้อนหลัง</h3>' +
      (ballots || '<p>ยังไม่มีการลงมติ</p>'),
  );
};
$('#speed').onclick = () => {
  speed = speed === 1 ? 2 : 1;
  $('#speed').textContent = speed + '×';
  $('#speed').setAttribute('aria-pressed', speed > 1);
};
$('#sound').onclick = () => {
  sound = !sound;
  SFX.setEnabled(sound);
  $('#sound').setAttribute('aria-pressed', sound);
  $('#sound').setAttribute('aria-label', sound ? 'ปิดเสียง' : 'เปิดเสียง');
  $('#sound').title = $('#sound').getAttribute('aria-label');
  if (sound) {
    SFX.unlock();
    SFX.play('coin', 0.6);
  }
};
function guide() {
  const sections = [
    [
      'cards',
      'เปิดไพ่ลับ',
      'คุณคือเอลดัน เกมจะบอกข้อมูลลับที่คุณรู้ ดูซ้ำได้ที่รูปไพ่ แตะแผนที่ด้านบนเพื่อดูจำนวนคนและผลรายด่าน',
    ],
    [
      'group',
      'จัดทีมตามด่าน',
      'โยนเหรียญหรือแตะชื่อจนครบจำนวน หัวหน้าจะไปเองหรืออยู่ที่สภาก็ได้ ใครก็อาจเป็นโจร ความเห็นของบอตเป็นเพียงเบาะแส',
    ],
    [
      'ballot',
      'ทุกคนโหวต',
      'ต้องได้เสียงเห็นชอบเกินครึ่ง เสมอถือว่าไม่ผ่าน ส่งดาบให้ผู้นำคนถัดไป ถ้าทีมไม่ผ่าน 5 ครั้งติดในด่านเดียว โจรชนะทันที',
    ],
    [
      'grail',
      'เฉพาะคนในทีมส่งไพ่',
      'อัศวินส่งได้แค่ไพ่สำเร็จ โจรเลือกได้ทั้งสองแบบ จอกสับไพ่ก่อนเปิดผล ไพ่ล้มเหลวเพียงใบเดียวทำให้ด่านล้มเหลว',
    ],
    [
      'sealIcon',
      'ชิงชัย 3 ด่าน',
      'ภารกิจล้มเหลว 3 ด่าน โจรชนะทันที เมื่ออัศวินผ่านครบ 3 ด่าน มือสังหารจะได้ทายว่าใครคือเมอร์ลินหนึ่งครั้งก่อนเฉลยบทบาท ทายถูกโจรพลิกชนะ ทายผิดอัศวินชนะ',
    ],
  ];
  pop(
    'วิธีเล่น',
    '<p>วง ' +
      names.length +
      ' คน · ' +
      game.plan.map((m) => m.size).join(' / ') +
      ' คนต่อด่าน</p>' +
      sections
        .map(
          ([id, title, body]) =>
            '<div class="instruction">' +
            icon(id) +
            '<div><h3>' +
            title +
            '</h3><p>' +
            body +
            '</p></div></div>',
        )
        .join('') +
      primary('เข้าใจแล้ว', 'understood'),
  );
  $('#understood').onclick = () => dialog.close();
}
$('#settings').onclick = () => {
  if (activeDrag || busy) return toast('รอให้จบจังหวะนี้ก่อน');
  const n = names.length,
    { good, bad } = R.counts(n);
  pop(
    'จัดบทบาท · ' + n + ' คน',
    '<button id="how" class="minor">' +
      icon('book') +
      ' วิธีเล่น</button>' +
      '<p>อัศวิน ' +
      good +
      ' คน มีเมอร์ลินเสมอ<br>โจร ' +
      bad +
      ' คน มีมือสังหารเสมอ</p>' +
      '<h3>บทบาทเสริม</h3>' +
      R.optional
        .map(
          (role) =>
            '<label class="option"><input type="checkbox" value="' +
            role +
            '" ' +
            (extras.includes(role) ? 'checked' : '') +
            '>' +
            card(role) +
            '<span>' +
            roles[role] +
            ' · ' +
            (R.enemy(role) ? 'โจร' : 'อัศวิน') +
            '<small>' +
            extraRules[role] +
            '</small></span></label>',
        )
        .join('') +
      '<small id="capacity"></small><hr><label for="choose">บทบาทของคุณในเกมถัดไป</label>' +
      '<select id="choose"></select>' +
      primary(game.phase === 'intro' ? 'เตรียมสำรับใหม่' : 'ล้างเกมนี้แล้วเริ่มใหม่', 'restart'),
  );
  const boxes = Array.from(dialog.querySelectorAll('input'));
  const chosen = () => boxes.filter((b) => b.checked).map((b) => b.value);
  const select = $('#choose');
  function refresh(old) {
    const selected = chosen(),
      left = bad - 1 - selected.filter(R.enemy).length;
    for (const b of boxes) b.disabled = !b.checked && R.enemy(b.value) && left === 0;
    $('#capacity').textContent = 'เลือกบทโจรเสริมได้อีก ' + left + ' คน';
    const deck = R.deck(n, selected);
    select.innerHTML =
      '<option value="random">สุ่มบทบาท</option>' +
      Object.keys(roles)
        .filter((k) => deck.includes(k))
        .map((k) => '<option value="' + k + '">' + roles[k] + '</option>')
        .join('');
    select.value = deck.includes(old) ? old : 'random';
  }
  refresh(preference);
  boxes.forEach((b) => (b.onchange = () => refresh(select.value)));
  $('#how').onclick = guide;
  $('#restart').onclick = () => {
    preference = select.value;
    extras = chosen();
    dialog.close();
    intro(n);
    toast('สำรับพร้อมแล้ว แตะแจกไพ่เพื่อเริ่ม');
  };
};
intro();
