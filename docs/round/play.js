'use strict';
const $ = (q) => document.querySelector(q);
const stage = $('#stage'),
  dock = $('#dock'),
  center = $('#center'),
  dialog = $('dialog');
const names = ['เอลดัน', 'เวสเปอร์', 'ออเรเลีย', 'ลีอา', 'ไอรา'];
const roles = { mage: 'พ่อมดพยากรณ์', knight: 'อัศวิน', assassin: 'มือสังหาร', shadow: 'เงาจันทรา' };
const anchors = [
  [20.45, 69.2],
  [30.38, 49.5],
  [50.18, 48.67],
  [72.73, 49.5],
  [79.43, 69.2],
];
const heads = [
  [10, 35],
  [26, 24],
  [50, 21],
  [73, 24],
  [91, 34],
];
const clips = [
  '0 0,18% 0,19% 43%,23% 78%,0 78%',
  '18% 0,36.5% 0,36.5% 49%,19.5% 49%',
  '36.5% 0,63% 0,63% 47%,36.5% 47%',
  '63% 0,82% 0,82% 51%,63% 51%',
  '82% 0,100% 0,100% 85%,79% 85%,79% 55%,82% 51%',
];
// Reuse the same illustration for speech and party portraits, even when
// #council holds a data URI in the offline edition.
const portraits = document.createElement('style');
portraits.textContent = '.portrait { background-image:url("' + $('#council').src + '") }';
document.head.append(portraits);
const portrait = (i) => '<span class="portrait p' + i + '" aria-hidden="true"></span>';
const icon = (id) =>
  '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><use href="#' + id + '"/></svg>';
const quotes = () =>
  game.clues
    .map(
      ({ speaker, target, accuse }) =>
        '<div class="speech">' +
        portrait(speaker) +
        '<div><b>' +
        names[speaker] +
        '</b> <span>“' +
        (accuse ? 'ระวัง' + names[target] + ' ไว้ให้ดี' : 'ข้าไว้ใจ' + names[target]) +
        '”</span></div></div>',
    )
    .join('');
const stepIcons = ['cards', 'group', 'ballot', 'grail', 'sealIcon'];
const steps = ['รับบท', 'เลือกทีม', 'ลงมติ', 'ทำพิธี', 'เปิดผล'];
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
const ritual = () => (game.size === 1 ? 'พิธีเล็ก' : 'พิธีใหญ่');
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
  $('#voices').innerHTML = ['nominate', 'vote'].includes(key)
    ? '<div class="asideTitle">คำให้การ <small>ผู้ทรยศอาจโกหก</small></div>' +
      quotes() +
      '<button id="recall">' +
      icon('book') +
      ' ดูคำให้การ</button>'
    : '';
  if ($('#recall')) $('#recall').onclick = () => $('#log').click();
  document.body.dataset.phase = key;
  $('#steps').innerHTML = steps
    .map(
      (s, i) =>
        '<span ' +
        (i === step ? 'class="current" aria-current="step"' : i < step ? 'class="done"' : '') +
        '>' +
        icon(stepIcons[i]) +
        s +
        '</span>',
    )
    .join('');
  $('#private').hidden = !game.seen;
  $('#log').hidden = !game.seen;
  const atShrine = step > 2 && (key !== 'finish' || stage.classList.contains('away'));
  $('#council').setAttribute('aria-hidden', atShrine);
  $('#sanctuary').setAttribute('aria-hidden', !atShrine);
}
function pop(heading, html) {
  $('#heading').textContent = heading;
  $('#detail').innerHTML = html;
  dialog.showModal();
  dialog.scrollTop = 0;
}
function roleText() {
  const role = game.players[0];
  if (R.enemy(role))
    return (
      'ฝ่ายทรยศ · ' +
      names[game.players.findIndex((p, i) => i > 0 && R.enemy(p))] +
      ' เป็นพวกคุณ<br>เลือกช่วยเพื่อพรางตัว หรือส่งคำสาปทำลายพิธี'
    );
  if (role === 'mage')
    return 'ฝ่ายอัศวิน · ดูจำนวนผู้ทรยศในทีมได้หนึ่งครั้งก่อนลงมติ เก็บนิมิตไว้เป็นความลับ';
  return 'ฝ่ายอัศวิน · เลือกทีมที่ไว้ใจได้และส่งพรแห่งแสง ระวังผู้ทรยศสองคนในสภา';
}
function seatPoint(i) {
  return point(socket(i));
}
const seats = anchors.map(([x, y], i) => {
  const s = document.createElement('button');
  s.className = 'seat';
  s.style.left = x + '%';
  s.style.top = y + '%';
  s.innerHTML = '<span class="socket"></span><strong></strong>';
  s.onclick = () => lock(() => toggleSeat(i));
  $('#seats').append(s);
  const layer = document.createElement('div');
  layer.style.clipPath = 'polygon(' + clips[i] + ')';
  $('#poses').append(layer);
  return s;
});
stage.addEventListener('click', (e) => {
  if (game.phase !== 'nominate' || busy || activeDrag || e.target.closest('.seat')) return;
  const i = aim(e.clientX, e.clientY, 0, 0, { x: 0, y: 0 });
  if (i > 0) lock(() => toggleSeat(i));
});
function drawSeats(showVotes = false) {
  seats.forEach((seat, i) => {
    const on = game.team.includes(i),
      pick = game.phase === 'nominate' && i !== 0;
    seat.disabled = !pick;
    seat.className = 'seat' + (on ? ' selected' : '') + (pick ? ' pickable' : '');
    seat.setAttribute('aria-pressed', on);
    seat.setAttribute(
      'aria-label',
      (i === 0 ? 'คุณ · ' : '') +
        names[i] +
        (showVotes ? (game.votes[i] ? ' เห็นชอบ' : ' คัดค้าน') : on ? ' อยู่ในทีม' : ''),
    );
    $('#poses').children[i].classList.toggle('chosen', on);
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
  if (direct) return seats.indexOf(direct) || -1;
  const rect = stage.getBoundingClientRect();
  const candidates = seats.slice(1).map((s, k) => {
    const i = k + 1,
      a = seatPoint(i),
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
function intro(preference = 'random') {
  game = {
    players: R.deal(preference),
    team: [],
    leader: 0,
    history: [],
    votes: [],
    size: 0,
    seen: false,
    vision: null,
    mark: null,
  };
  game.clues = R.testimony(game.players);
  phase('intro', 0);
  $('#seal')?.remove();
  stage.className = '';
  $('#seats').hidden = true;
  $('#sword').hidden = true;
  $('#sword').innerHTML = Relics.sword;
  drawSeats();
  center.innerHTML =
    '<button class="pile" aria-label="แจกไพ่">' +
    [-22, 22, -11, 11, 0]
      .map((a) => '<span class="card" style="--angle:' + a + 'deg">' + Cards.art('back') + '</span>')
      .join('') +
    '</button>';
  update(
    'คืนแห่งจอกศักดิ์สิทธิ์',
    'สองผู้ทรยศแฝงตัวในสภา<br>คืนนี้คุณจะฝากจอกไว้กับใคร',
    primary('แจกไพ่บทบาท') + '<button id="guide">' + icon('book') + 'วิธีเล่น</button>',
    '',
    'รอบฝึก &nbsp;·&nbsp; คุณกับบอต 4 คน',
  );
  $('#guide').onclick = guide;
  button('#next', deal);
  button('.pile', deal);
}
async function deal() {
  phase('deal', 0);
  const from = point($('.pile .card:last-child'));
  update('แจกไพ่ลับ', 'ทุกคนได้รับไพ่คนละหนึ่งใบ');
  $('#seats').hidden = false;
  await Promise.all(
    [1, 2, 3, 4, 0].map(async (i, j) => {
      await wait(145 * j);
      SFX.play('deal', 0.72, (i - 2) * 0.36);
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
    'คุณคือเอลดัน · ผ้าคลุมขาวทางซ้าย',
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
      'บทบาทลับของคุณ',
    );
    button('#next', async () => {
      game.team = [0];
      setLeader(0);
      const dest = point($('#sword'));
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
  const n = 3 - game.team.length;
  const coins = Array.from(
    { length: n },
    () => '<button class="coin token" aria-label="โยนเหรียญเลือกเพื่อน">' + Coins.face('team') + '</button>',
  ).join('');
  purse.innerHTML = coins;
  const party = Array.from({ length: 3 }, (_, slot) => {
    const i = game.team[slot];
    if (i === undefined) return '<span class="member"><i>?</i>รอเลือก</span>';
    const face = portrait(i) + (i === 0 ? 'คุณ' : names[i]);
    return i === 0
      ? '<span class="member">' + face + '</span>'
      : '<button class="member" data-return="' +
          i +
          '" aria-label="เรียกเหรียญคืนจาก' +
          names[i] +
          '">' +
          face +
          '</button>';
  }).join('');
  update(
    n ? 'เลือกอีก ' + n + ' คน' : 'ทีมพร้อมแล้ว',
    n ? 'โยนเหรียญให้คนที่ไว้ใจ หรือแตะชื่อบนโต๊ะ' : 'แตะคนในทีมเพื่อเรียกเหรียญคืน',
    '<div class="party">' + party + '</div>' + (n ? '' : primary('เลือกพิธี')),
    '',
    'คุณเป็นผู้นำ · ทีม ' + game.team.length + '/3 คน',
  );
  if (!n) button('#next', chooseSize);
  dock
    .querySelectorAll('[data-return]')
    .forEach((el) => (el.onclick = () => lock(() => toggleSeat(Number(el.dataset.return)))));
  purse.querySelectorAll('.coin').forEach((el) =>
    drag(el, 'team', (hit) => {
      if (hit) return toggleSeat(hit.over, hit, el);
      el.classList.add('gripped');
      toast('แตะชื่อเพื่อนบนโต๊ะเพื่อโยนเหรียญ');
    }),
  );
}
async function toggleSeat(i, hit, el) {
  if (game.phase !== 'nominate' || !i) return;
  const taken = game.team.includes(i);
  if (taken && hit) return toast('ที่นั่งนี้ได้รับเหรียญแล้ว');
  if (!taken && game.team.length === 3) return toast('แตะคนที่เลือกเพื่อเรียกเหรียญคืนก่อน');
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
function chooseSize() {
  phase('size', 1);
  drawSeats();
  update(
    'เลือกพิธีของทีม',
    list(game.team),
    '<button class="choice" id="small">' +
      icon('grail') +
      '<span>พิธีเล็ก<small>ทนคำสาปได้ 1 ใบ</small></span><b>+1 พลัง</b></button>' +
      '<button class="choice" id="large">' +
      icon('grail') +
      '<span>พิธีใหญ่<small>ห้ามมีคำสาปเลย</small></span><b>+2 พลัง</b></button>' +
      '<button id="back">‹ &nbsp; เปลี่ยนสมาชิก</button>',
    '',
    'เป้าหมายเกมเต็ม · 6 พลังใน 5 คืน',
  );
  button('#back', nominate);
  for (const [j, id] of ['#small', '#large'].entries())
    button(id, () => {
      game.size = j + 1;
      voting();
    });
}
function voting() {
  phase('vote', 2);
  drawSeats();
  const teamText = list(game.team);
  const vision =
    game.players[0] === 'mage' && game.vision === null
      ? '<button id="vision" class="minor">ใช้นิมิต 1 ครั้ง</button>'
      : '';
  const mark =
    game.players[0] === 'assassin' && game.mark === null
      ? '<button id="mark" class="minor">หมายหัวพ่อมด · ภารกิจเสริม</button>'
      : '';
  update(
    'รับรองทีมนี้ไหม',
    teamText,
    '<div class="hand">' +
      ['yes', 'no']
        .map(
          (kind, i) =>
            '<div class="item"><button aria-label="' +
            (i ? 'คัดค้าน' : 'เห็นชอบ') +
            '" class="coin" id="' +
            kind +
            '">' +
            Coins.face(kind) +
            '</button><small>' +
            (i ? 'คัดค้าน' : 'เห็นชอบ') +
            '</small></div>',
        )
        .join('') +
      '</div>' +
      vision +
      mark,
    'โยนหรือแตะเหรียญ · ผ่านเมื่อได้ 3 เสียง',
    (game.leader === 0 ? 'คุณ' : names[game.leader]) + 'เสนอ' + ritual() + ' · +' + game.size + ' พลัง',
  );
  if (vision)
    $('#vision').onclick = () => {
      if (busy || activeDrag) return;
      const count = game.team.filter((i) => R.enemy(game.players[i])).length;
      game.vision = teamText + ' · มีผู้ทรยศ ' + count + ' คน';
      SFX.play('magic');
      voting();
      pop('นิมิตส่วนตัว', card('mage') + '<p>' + game.vision + '</p>');
    };
  if (mark)
    $('#mark').onclick = () => {
      if (busy || activeDrag) return;
      pop(
        'หมายหัวพ่อมด',
        '<p>เป้าหมายเสริมของมือสังหาร ทายตัวพ่อมดหนึ่งครั้ง เฉลยหลังพิธี ไม่มีผลต่อคะแนน</p>' +
          names
            .map((name, i) =>
              R.enemy(game.players[i])
                ? ''
                : '<button class="minor" data-mark="' + i + '">' + name + '</button> ',
            )
            .join(''),
      );
      dialog.querySelectorAll('[data-mark]').forEach(
        (b) =>
          (b.onclick = () => {
            game.mark = +b.dataset.mark;
            dialog.close();
            SFX.play('sword');
            voting();
            toast('บันทึกเป้าหมายแล้ว');
          }),
      );
    };
  for (const kind of ['yes', 'no']) drag($('#' + kind), 'vote', (hit) => castVote(kind, hit));
}
async function castVote(kind, hit) {
  const from = hit || point($('#' + kind));
  phase('voting', 2);
  game.votes = R.ballot(game.players, game.team, kind === 'yes');
  game.history.push({
    leader: game.leader,
    team: game.team.slice(),
    votes: game.votes.slice(),
    size: game.size,
  });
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
  const pass = R.accept(game.votes),
    yes = game.votes.filter(Boolean).length;
  const stop = !pass && game.history.length >= 3;
  phase('verdict', 2);
  SFX.play(pass ? 'magic' : 'fail', 0.58);
  update(
    pass ? 'ทีมผ่านมติ' : stop ? 'สภาแตกเสียง' : 'ทีมไม่ผ่านมติ',
    'เห็นชอบ ' + yes + ' · คัดค้าน ' + (5 - yes),
    pass
      ? primary('ไปยังวิหาร')
      : stop
        ? primary('ดูผลรอบนี้')
        : '<button class="blade" aria-label="ส่งดาบ">' +
          Relics.sword +
          '</button>' +
          primary('ส่งดาบให้' + names[game.leader + 1]),
    pass
      ? ritual() + ' · ' + list(game.team)
      : stop
        ? 'ถูกปฏิเสธ 3 ครั้ง คืนนี้ไม่ได้พลัง'
        : 'ส่งดาบให้ผู้นำคนถัดไป · มติตก ' + game.history.length + '/3',
  );
  if (pass) button('#next', ritualScene);
  else if (stop) button('#next', () => finish(true));
  else {
    drag($('.blade'), 'sword', passSword);
    button('#next', () => passSword(null));
  }
}
async function passSword(hit) {
  const from = hit || point($('.blade'));
  const i = game.leader + 1;
  setLeader(i);
  const dest = point($('#sword'));
  $('#sword').hidden = true;
  update('ส่งดาบให้' + names[i], 'ผู้นำคนใหม่กำลังจัดทีม');
  SFX.play('sword');
  await floatObject('<span class="blade">' + Relics.sword + '</span>', from, dest, 650, -82);
  setLeader(i);
  const next = R.propose(game.team, i);
  game.team = [0, i];
  drawSeats();
  game.size = Math.random() < 0.5 ? 1 : 2;
  await Coins.fly('team', seatPoint(i), seatPoint(next[2]), { duration: duration(640) });
  game.team = next;
  voting();
}
function ritualScene() {
  phase('ritual', 3);
  stage.className = 'away';
  center.innerHTML = '<span class="cup">' + Relics.cup + '</span>';
  const canCurse = R.enemy(game.players[0]);
  update(
    'ส่งไพ่ลงจอก',
    ritual() + ' · คำสาป ' + (3 - game.size) + ' ใบขึ้นไปทำให้พิธีล้มเหลว',
    '<div class="hand">' +
      (canCurse ? ['bless', 'curse'] : ['bless'])
        .map(
          (k) =>
            '<div class="item"><button class="card" id="' +
            k +
            '" aria-label="' +
            (k === 'bless' ? 'พรแห่งแสง' : 'คำสาป') +
            '">' +
            Cards.art(k) +
            '</button><small>' +
            (k === 'bless' ? 'พรแห่งแสง' : 'คำสาป') +
            '</small></div>',
        )
        .join('') +
      '</div>',
    'ลากไพ่เข้าจอกหรือแตะเพื่อส่ง',
    canCurse ? 'ผู้ทรยศ · ส่งพรเพื่อพรางตัวได้' : 'ฝ่ายอัศวิน · ส่งได้เฉพาะพร',
  );
  SFX.play('magic');
  for (const el of dock.querySelectorAll('.card')) drag(el, 'card', (hit) => sendCard(el, hit));
}
async function sendCard(el, hit) {
  const from = hit || point(el);
  game.cards = R.submit(game.players, game.team, el.id, game.size);
  phase('mix', 3);
  update('ผนึกคำสั่ง', 'จอกจะสับการ์ดก่อนเปิดผล');
  const cup = $('.cup'),
    to = point(cup);
  to.y -= to.size * 0.39;
  to.size *= 0.14;
  SFX.play('paper');
  await floatObject(card(), from, to, 480, 20);
  SFX.play('cup');
  await Promise.all(
    [-1, 1].map(async (dir) => {
      await wait(dir === 1 ? 175 : 20);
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
  const backs = [...center.children];
  await Promise.all(
    backs.map((el, i) =>
      motion(
        el,
        [
          { transform: 'translateX(' + (1 - i) * 112 + '%) scale(.4)' },
          { transform: 'translateX(' + (1 - i) * 200 + '%) rotate(' + (i - 1) * 18 + 'deg)' },
          { transform: 'translateX(' + (1 - i) * 112 + '%) rotate(' + (1 - i) * 10 + 'deg)' },
          { transform: 'none' },
        ],
        870,
      ),
    ),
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
    'เปิดการ์ดพิธี ' + count + '/3',
    'พบคำสาป ' + curses + ' ใบ · ' + ritual() + ' รับได้ ' + (2 - game.size) + ' ใบ',
    primary(count === 2 ? 'เปิดใบสุดท้าย' : 'เปิดการ์ดถัดไป'),
    'แตะหรือปัดการ์ดคว่ำใบใดก็ได้',
  );
  const reveal = async (el) => {
    if (el.classList.contains('open')) return;
    const kind = game.cards[[...center.children].indexOf(el)];
    game.opened++;
    await turn(el, kind);
    el.classList.add('open');
    el.setAttribute('aria-label', kind === 'curse' ? 'คำสาป' : 'พรแห่งแสง');
    SFX.play(kind === 'curse' ? 'fail' : 'magic', 0.42);
    if (game.opened === 3) {
      await wait(480);
      finish(false);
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
function finish(stalled) {
  phase('finish', 4);
  const gain = stalled ? 0 : R.gain(game.cards, game.size);
  const ward = R.wardStatus([gain]);
  const curses = stalled ? 0 : game.cards.filter((c) => c === 'curse').length;
  const won = Boolean(gain) !== R.enemy(game.players[0]);
  if (!stalled) {
    stage.classList.add(gain ? 'success' : 'fail');
    paintSeal(gain > 0);
  }
  SFX.play(gain ? 'success' : 'fail');
  const sub = stalled
    ? 'สภาไม่ผ่านมติครบ 3 ครั้ง'
    : 'พบคำสาป ' + curses + ' ใบ · ' + (game.size === 1 ? 'พิธีเล็กทนได้ 1 ใบ' : 'พิธีใหญ่ห้ามมีคำสาป');
  update(
    stalled ? 'คืนนี้งดพิธี' : gain ? 'พิธีสำเร็จ · +' + gain + ' พลัง' : 'พิธีล้มเหลว · +0 พลัง',
    sub + '<br>' + (won ? 'ฝ่ายคุณได้เปรียบในคืนนี้' : 'ฝ่ายตรงข้ามได้เปรียบในคืนนี้'),
    '<button class="minor" id="disclose">เฉลยบทบาท</button>' + primary('เล่นอีกครั้ง'),
    (game.mark !== null
      ? (game.players[game.mark] === 'mage' ? 'คุณตามหาพ่อมดสำเร็จ' : 'เป้าหมายของคุณไม่ใช่พ่อมด') + '<br>'
      : '') +
      'ในเกมเต็ม อัศวินต้องเก็บอีก ' +
      ward.needed +
      ' พลังใน ' +
      ward.nightsLeft +
      ' คืน',
    'จบรอบฝึก · พลังม่านเวท ' + ward.energy + '/' + ward.goal,
  );
  $('#disclose').onclick = () =>
    pop(
      'เปิดไพ่ทั้งสภา',
      '<p>ฝ่ายอัศวิน 3 คน · ฝ่ายทรยศ 2 คน</p>' +
        names
          .map((name, i) => {
            const role = game.players[i];
            const faction = R.enemy(role) ? 'ทรยศ' : 'อัศวิน';
            return (
              '<div class="identity ' +
              (R.enemy(role) ? 'traitor' : 'loyal') +
              '">' +
              portrait(i) +
              '<div>' +
              name +
              (i === 0 ? ' (คุณ)' : '') +
              '<small>ฝ่าย' +
              faction +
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
  $('.copy').insertAdjacentHTML(
    'beforeend',
    '<div class="ward" aria-hidden="true">' +
      Array.from(
        { length: ward.goal },
        (_, i) => '<i class="' + (i < ward.energy ? 'lit' : '') + '"></i>',
      ).join('') +
      '</div>',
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
$('#close').onclick = () => dialog.close();
dialog.addEventListener('close', () => $('#detail').replaceChildren());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  dialog.close();
  if (['role', 'flip', 'ritual', 'vote'].includes(game.phase)) {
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
      (game.vision ? '<p>นิมิต · ' + game.vision + '</p>' : '') +
      (game.mark !== null ? '<p>เป้าหมาย · ' + names[game.mark] + '</p>' : ''),
  );
$('#log').onclick = () =>
  pop(
    'บันทึกสภา',
    (game.seen ? '<h3>คำให้การ</h3>' + quotes() + '<hr>' : '') +
      (game.history
        .map(
          (h, i) =>
            '<h3>มติ ' +
            (i + 1) +
            ' · ' +
            names[h.leader] +
            ' เสนอพิธี' +
            (h.size === 1 ? 'เล็ก' : 'ใหญ่') +
            '</h3><p>' +
            list(h.team) +
            '</p>' +
            (!h.open
              ? 'กำลังลงมติ'
              : h.votes
                  .map(
                    (v, j) =>
                      '<div class="row"><span>' +
                      names[j] +
                      '</span><span>' +
                      (v ? '✓ เห็นชอบ' : '× คัดค้าน') +
                      '</span></div>',
                  )
                  .join('')) +
            '<hr>',
        )
        .join('') || '<p>ยังไม่มีการลงมติ</p>'),
  );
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
      'เปิดบทบาทลับ',
      'คุณคือเอลดัน ผู้ถือจอก อีกสี่คนเป็นบอต ฝ่ายอัศวินต้องทำพิธีให้สำเร็จ ส่วนผู้ทรยศสองคนพยายามขัดขวาง',
    ],
    [
      'group',
      'หาเพื่อนอีกสองคน',
      'คุณอยู่ในทีมทุกครั้ง อ่านคำให้การแล้วโยนเหรียญให้คนที่ไว้ใจ ผู้ทรยศอาจโกหกได้',
    ],
    [
      'ballot',
      'ลงมติทั้งสภา',
      'ทีมต้องได้อย่างน้อย 3 เสียง ถ้ามติไม่ผ่าน ให้ส่งดาบต่อ หากตกครบ 3 ครั้ง คืนนี้จะงดพิธี',
    ],
    ['grail', 'ส่งไพ่ลงจอก', 'อัศวินส่งได้แค่พร ผู้ทรยศส่งพรหรือคำสาปก็ได้ จอกจะสับไพ่ก่อนเปิดผล'],
    [
      'sealIcon',
      'นับพลัง',
      'พิธีเล็กได้ 1 พลังและทนคำสาปได้ 1 ใบ พิธีใหญ่ได้ 2 พลังแต่เจอคำสาปใบเดียวก็ล้มเหลว',
    ],
  ];
  pop(
    'วิธีเล่นหนึ่งคืน',
    '<p>แตะสิ่งของแทนการลากได้ทุกจังหวะ</p>' +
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
  pop(
    'ตั้งค่ารอบฝึก',
    '<button id="how" class="minor">' +
      icon('book') +
      ' วิธีเล่นหนึ่งคืน</button>' +
      '<p>กดรูปไพ่เพื่อดูบทบาทลับอีกครั้ง หรือกดรูปหนังสือเพื่ออ่านคำให้การและดูมติย้อนหลัง</p><hr>' +
      '<label for="choose">บทบาทที่อยากลองในรอบใหม่</label><select id="choose"><option value="random">สุ่มบทบาท</option>' +
      Object.entries(roles)
        .map(([k, v]) => '<option value="' + k + '">' + v + '</option>')
        .join('') +
      '</select>' +
      primary(game.phase === 'intro' ? 'เตรียมสำรับใหม่' : 'ล้างรอบนี้แล้วเริ่มใหม่', 'restart'),
  );
  $('#how').onclick = guide;
  $('#restart').onclick = () => {
    const role = $('#choose').value;
    dialog.close();
    intro(role);
    toast('สำรับพร้อมแล้ว แตะแจกไพ่เพื่อเริ่ม');
  };
};
intro();
