'use strict';
(() => {
  const $ = (sel) => document.querySelector(sel);
  const icon = (id) => `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><use href="#${id}"/></svg>`;
  const escapeHTML = (text) =>
    String(text).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const roleNames = {
    mage: 'เมอร์ลิน',
    assassin: 'มือสังหาร',
    knight: 'อัศวิน',
    shadow: 'สมุนฝ่ายโจร',
    mordred: 'มอร์เดร็ด',
    morgana: 'มอร์กานา',
    percival: 'เพอร์ซิวัล',
    oberon: 'โอเบอรอน',
  };
  const powers = {
    mage: 'เห็นฝ่ายโจรทุกคน ยกเว้นมอร์เดร็ด ต้องปิดบังตัวตนจนจบเกม',
    assassin: 'ทายเมอร์ลินได้ครั้งเดียวหลังอัศวินผ่านครบ 3 ด่าน ทายถูกโจรพลิกชนะ',
    knight: 'ช่วยจัดทีมที่ไว้ใจได้ ส่งไพ่สำเร็จ และปกป้องเมอร์ลิน',
    shadow: 'รู้จักโจรคนอื่นยกเว้นโอเบอรอน เลือกส่งไพ่สำเร็จหรือขัดขวางได้',
    mordred: 'ซ่อนตัวจากเมอร์ลิน',
    morgana: 'เพอร์ซิวัลมองเห็นคุณกับเมอร์ลินโดยแยกไม่ออกว่าใครเป็นใคร',
    percival: 'รู้ว่าใครอาจเป็นเมอร์ลิน คอยช่วยปกป้องเขา',
    oberon: 'คุณกับโจรคนอื่นไม่รู้จักกัน เมอร์ลินยังมองเห็นคุณ',
  };
  const modal = $('dialog');
  const mainBoard = $('.board-host');
  const portrait = (p) => Wardrobe.portrait(p.avatar, p.tint);
  const primary = (id, label, disabled = false) =>
    `<button class="gold" id="${id}" ${disabled ? 'disabled' : ''}><span>${label}</span></button>`;
  const secondary = (id, label, symbol) =>
    `<button class="outline" id="${id}">${symbol ? icon(symbol) : ''}${label}</button>`;
  const on = (selector, callback) => {
    const node = $(selector);
    if (node) node.onclick = callback;
  };
  let profile = { games: 0, wins: 0, avatar: 0, tint: 0 },
    page = 'title',
    state = null,
    session = null;
  let draft = [],
    target = null,
    busy = false,
    timer,
    noticeTimer,
    serial = 0,
    unread = 0;
  const host = () => state?.me != null && state.host === state.me;
  const monitor = () => state?.me === null;
  const name = (i) => escapeHTML(state.players[i].name);
  const teamNames = (team) => team.map((i) => name(i)).join(' · ');
  const avatar = (i) => portrait(state.players[i]);
  function toast(message) {
    if (modal.open) {
      $('#notice').textContent = message;
      return;
    }
    clearTimeout(noticeTimer);
    $('#toast').textContent = message;
    $('#toast').hidden = false;
    noticeTimer = setTimeout(() => ($('#toast').hidden = true), 3500);
  }
  function pop(heading, html, kind = '') {
    modal.dataset.kind = kind;
    $('#heading').textContent = heading;
    $('#detail').innerHTML = html;
    $('#notice').textContent = '';
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
  }
  function close() {
    modal.close();
    $('#detail').replaceChildren();
    $('#notice').textContent = '';
    modal.dataset.kind = '';
  }
  on('#close', close);
  modal.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && modal.dataset.kind === 'private') close();
    if (!document.hidden && session) schedule(0);
  });
  window.addEventListener('pagehide', () => {
    if (modal.dataset.kind === 'private') close();
  });
  let sound = localStorage.getItem('avalon.sound') !== 'off';
  function audioButton() {
    SFX.setEnabled(sound);
    $('#sound').innerHTML = icon(sound ? 'audio' : 'mute');
    $('#sound').setAttribute('aria-label', sound ? 'ปิดเสียง' : 'เปิดเสียง');
  }
  audioButton();
  document.addEventListener('pointerdown', () => SFX.unlock(), true);
  document.addEventListener('keydown', () => SFX.unlock(), true);
  on('#sound', () => {
    sound = !sound;
    localStorage.setItem('avalon.sound', sound ? 'on' : 'off');
    audioButton();
    if (sound) {
      SFX.unlock();
      SFX.play('coin');
    }
  });
  $('#screen').innerHTML = icon('expand');
  $('#screen').hidden = !document.fullscreenEnabled;
  on('#screen', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      toast('อุปกรณ์นี้เปิดเต็มจอไม่ได้');
    }
  });
  async function api(route, body = {}, ticket) {
    const response = await fetch('/api/' + route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(ticket ? { 'X-Seat': ticket } : {}) },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(9000),
    });
    const data = await response.json();
    if (!response.ok) throw Object.assign(new Error(data.error), { status: response.status });
    $('#version').textContent = 'v' + data.version;
    return data;
  }
  const errorText = (e) => (e.status ? e.message : 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองอีกครั้ง');
  function saveSession(next) {
    session = next;
    if (session) sessionStorage.setItem('avalon.seat', JSON.stringify(session));
    else sessionStorage.removeItem('avalon.seat');
  }
  function schedule(ms = 1200) {
    clearTimeout(timer);
    if (session) timer = setTimeout(poll, ms);
  }
  function detach(message) {
    clearTimeout(timer);
    serial++;
    saveSession(null);
    state = null;
    draft = [];
    target = null;
    unread = 0;
    $('#network').hidden = true;
    for (const sel of [
      '#turn',
      '#score',
      '#recap',
      '#mapOpen',
      '#roomInfo',
      '#guestList',
      '#roster',
      '.board-host',
    ])
      $(sel).replaceChildren();
    navigate('lobby');
    if (message) toast(message);
  }
  function failed(e) {
    if (e.status === 403 || e.status === 404) detach(e.message);
    else if (!e.status) $('#network').hidden = false;
    else toast(errorText(e));
  }
  async function poll() {
    if (!session || busy) return schedule();
    const request = ++serial;
    try {
      const result = await api(session.watch ? 'watch' : 'sync', { code: session.code }, session.ticket);
      if (request === serial) receive(result);
    } catch (e) {
      if (request === serial) failed(e);
    } finally {
      if (request === serial) schedule($('#network').hidden ? 1200 : 2600);
    }
  }
  window.addEventListener('online', () => schedule(0));
  window.addEventListener('offline', () => {
    if (session) $('#network').hidden = false;
  });
  async function command(type, params = {}, animate = null) {
    if (busy || !session || monitor()) return false;
    busy = true;
    const request = ++serial;
    const requestId = Array.from(crypto.getRandomValues(new Uint32Array(4)), (i) => i.toString(16)).join('');
    const data = { type, requestId, code: state.code, epoch: state.epoch, step: state.game?.step, ...params };
    try {
      if (animate) await animate();
      const answer = await api('command', data, session.ticket);
      if (request !== serial) return false;
      if (answer.left) detach();
      else receive(answer);
      return true;
    } catch (e) {
      failed(e);
      return false;
    } finally {
      busy = false;
      schedule(450);
    }
  }
  async function equip(avatar, tint) {
    try {
      const data = await api('equip', { avatar, tint });
      profile = data.profile;
      if (page === 'dress') navigate('dress');
      toast('สวมชุดแล้ว');
    } catch (e) {
      toast(errorText(e));
    }
  }
  function entry(mode) {
    const watch = mode === 'watch',
      create = mode === 'create';
    const title = create ? 'สร้างห้อง' : watch ? 'โหมดมอนิเตอร์' : 'ใส่รหัสห้อง';
    pop(
      title,
      `<form id="entry">
      ${
        watch
          ? '<p>เปิดบนจอกลางเพื่อดูโต๊ะและผลการเล่น โดยไม่ใช้ที่นั่งและไม่เห็นไพ่ลับ</p>'
          : `<div class="identity">${portrait(profile)}<span>${Collection.name(profile.avatar)}</span></div>
      <label>ชื่อผู้เล่น<input id="name" required autocomplete="off" placeholder="ชื่อที่เพื่อนเห็น" maxlength="14"></label>`
      }
      ${create ? '<p>รองรับ 5–10 คน ส่งรหัสให้เพื่อนหลังสร้างห้อง</p>' : `<label>รหัสห้อง<input id="code" required autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="รหัส 6 ตัว" minlength="6" maxlength="6"></label>`}
      ${primary('enter', create ? 'สร้างห้อง' : watch ? 'เปิดจอมอนิเตอร์' : 'เข้าห้อง')}
    </form>`,
      'entry',
    );
    if (!watch) $('#name').value = localStorage.getItem('avalon.name') || '';
    if (!watch && !$('#name').value) $('#name').focus();
    else if (!create) $('#code').focus();
    $('#entry').onsubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      const name = $('#name')?.value.trim(),
        code = $('#code')?.value.trim().toUpperCase();
      const btn = $('#enter');
      btn.disabled = busy = true;
      try {
        if (!watch) await getProfile();
        const data = await api(mode, { name, code });
        if (!watch) localStorage.setItem('avalon.name', name);
        saveSession({ code: data.state.code, watch, ticket: data.ticket });
        close();
        receive(data);
        schedule();
      } catch (e) {
        toast(errorText(e));
      } finally {
        busy = btn.disabled = false;
      }
    };
  }
  let profileRequest;
  async function getProfile() {
    profileRequest ??= api('profile').finally(() => {
      profileRequest = null;
    });
    profile = (await profileRequest).profile;
    if (page === 'lobby') displayProfile();
    if (page === 'dress' || page === 'missions') navigate(page);
  }
  function displayProfile() {
    $('#profile').innerHTML =
      `${portrait(profile)} <span>${Collection.name(profile.avatar)}</span><small>ชนะ ${profile.wins} / ${profile.games} เกม</small>`;
  }
  function navigate(next) {
    close();
    page = next;
    document.body.dataset.page = next;
    const view = ['missions', 'dress'].includes(page) ? 'collection' : page;
    document.querySelectorAll('.page').forEach((node) => (node.hidden = node.id !== view));
    if (view === 'collection') Wardrobe.render($('#collection'), next, profile, navigate, equip);
    if (next === 'lobby') displayProfile();
    if (next !== 'room' && next !== 'game') {
      $('#nav').innerHTML =
        next === 'title'
          ? ''
          : `<button id="backPage">${icon('back')} ${next === 'lobby' ? 'หน้าเริ่มเกม' : 'ล็อบบี้'}</button>`;
      on('#backPage', () => navigate(next === 'lobby' ? 'title' : 'lobby'));
    }
    window.scrollTo(0, 0);
  }
  function guide() {
    pop(
      'วิธีเล่น',
      `<ol class="guide">
      <li><b>รวมกลุ่ม 5–10 คน</b> สร้างห้องและบอกรหัสให้เพื่อน ทุกคนใช้เบราว์เซอร์หรืออุปกรณ์ของตัวเอง กดพร้อม แล้วให้เจ้าของห้องเริ่มเกม</li>
      <li><b>ดูไพ่คนเดียว</b> จดจำฝ่ายและเบาะแสของคุณ กดรับทราบแล้วปิดไพ่ คุยกันทางแชทห้องหรือพูดคุยภายนอกเกม</li>
      <li><b>เลือกทีม</b> ผู้นำโยนเหรียญหรือแตะที่นั่งตามจำนวนบนแผนที่ จะเลือกตัวเองก็ได้ ทุกคนโหวตพร้อมกัน ต้องเห็นชอบเกินครึ่ง เสมอถือว่าไม่ผ่าน แล้วส่งดาบให้คนถัดไป</li>
      <li><b>ส่งไพ่ลงจอก</b> คนในทีมเท่านั้นที่ส่งไพ่ อัศวินส่งสำเร็จ โจรเลือกสำเร็จหรือล้มเหลว ไพ่ล้มเหลวใบเดียวทำให้ด่านนั้นล้มเหลว ผลรวมจะเปิดเมื่อส่งครบ</li>
      <li><b>ตัดสินผู้ชนะ</b> โจรชนะเมื่อขัดขวางได้ 3 ด่าน หรือทีมถูกปฏิเสธ 5 ครั้งติดกันในด่านเดียว เมื่ออัศวินผ่านครบ 3 ด่าน มือสังหารทายเมอร์ลินได้ครั้งเดียว ทายถูกโจรพลิกชนะ ทายผิดอัศวินชนะ</li>
      </ol>
      <details><summary>บทบาทและความสามารถ</summary>${Object.keys(roleNames)
        .map(
          (r) => `<p><b>${roleNames[r]} · ${RoundRules.enemy(r) ? 'โจร' : 'อัศวิน'}</b><br>${powers[r]}</p>`,
        )
        .join('')}</details>
      <details><summary>จำนวนสมาชิกต่อด่าน</summary>${[5, 6, 7, 8, 9, 10]
        .map(
          (n) =>
            `<p>${n} คน · อัศวิน ${RoundRules.counts(n).good} / โจร ${RoundRules.counts(n).bad}<br>${RoundRules.planFor(
              n,
            )
              .map((m) => m.size)
              .join(' → ')}</p>`,
        )
        .join('')}</details>
      <p>เมื่อหลุดให้เปิดหน้าเดิม หรือเข้าห้องด้วยชื่อเดิมในเบราว์เซอร์เดิม จอมอนิเตอร์ใช้ดูข้อมูลสาธารณะเท่านั้น</p>`,
    );
  }
  for (const [id, label, symbol] of [
    ['join', 'ใส่รหัสห้อง', 'joinIcon'],
    ['watch', 'โหมดมอนิเตอร์', 'monitor'],
    ['dress', 'แต่งตัว', 'armor'],
    ['missions', 'ภารกิจปลดล็อก', 'cup'],
    ['help', 'วิธีเล่น', 'book'],
  ]) {
    $('#' + id).innerHTML = icon(symbol) + label;
  }
  on('#start', () => {
    SFX.play('magic');
    navigate('lobby');
  });
  for (const mode of ['create', 'join', 'watch']) on('#' + mode, () => entry(mode));
  on('#dress', () => navigate('dress'));
  on('#missions', () => navigate('missions'));
  on('#help', guide);
  function copyCode() {
    navigator.clipboard
      ?.writeText(state.code)
      .then(() => toast('คัดลอกรหัสแล้ว'))
      .catch(() => toast('รหัสห้อง ' + state.code));
    if (!navigator.clipboard) toast('รหัสห้อง ' + state.code);
  }
  function leave() {
    if (monitor()) return detach();
    const active = state.game && !state.game.outcome;
    const message = active
      ? 'คุณกลับมาที่นั่งเดิมได้ด้วยรหัสห้องและชื่อเดิมในเบราว์เซอร์นี้ เกมจะรอเมื่อถึงตาของคุณ'
      : 'คุณจะกลับไปที่ล็อบบี้';
    pop(
      'ออกจากห้อง ' + state.code,
      `<p>${message}</p>${primary('confirmLeave', active ? 'พักเกมและออก' : 'ออกจากห้อง')}${active && host() ? secondary('abort', 'ยกเลิกเกมทั้งห้อง') : ''}`,
    );
    on('#confirmLeave', () =>
      active ? detach('ใช้รหัส ' + state.code + ' เพื่อกลับเข้าห้อง') : command('leave'),
    );
    on('#abort', () => {
      pop(
        'ยกเลิกเกมทั้งห้อง',
        `<p>ทุกคนจะกลับไปที่ห้องรอ เกมนี้จะไม่นับภารกิจปลดล็อกและไม่มีการเฉลยไพ่</p>${primary('confirmAbort', 'ยืนยันยกเลิกเกม')}`,
      );
      on('#confirmAbort', () => command('reset', { abort: true }));
    });
  }
  function badge(id, symbol, label) {
    return `<button class="round" id="${id}" title="${label}" aria-label="${label}">${icon(symbol)}</button>`;
  }
  function roomNav() {
    $('#nav').innerHTML =
      `<button id="leave" title="ออกจากห้อง" aria-label="ออกจากห้อง" class="round">${icon('door')}</button>
      <button id="roomTag" title="คัดลอกรหัสห้อง">${monitor() ? icon('monitor') : ''} ${state.code}</button>
      ${state.game ? badge('log', 'book', 'บันทึกมติ') : badge('rules', 'book', 'วิธีเล่น')}
      ${state.game && !monitor() ? badge('role', 'cardsIcon', 'ดูไพ่ของคุณ') : ''}
      ${badge('chat', 'speak', 'แชทห้อง')}`;
    on('#roomTag', copyCode);
    on('#leave', leave);
    on('#chat', openChat);
    on('#rules', guide);
    on('#role', showRole);
    on('#log', historyLog);
    $('#chat').classList.toggle('unread', unread > 0);
  }
  function chatList() {
    const log = $('#messages');
    if (!log) return;
    log.innerHTML =
      state.chat.map((m) => `<p><b>${escapeHTML(m.name)}</b>${escapeHTML(m.message)}</p>`).join('') ||
      '<p>ยังไม่มีข้อความ</p>';
    log.scrollTop = log.scrollHeight;
    unread = 0;
    $('#chat').classList.remove('unread');
  }
  function openChat() {
    pop(
      'แชทห้อง',
      `<small>ทุกคนในห้องและจอมอนิเตอร์เห็นข้อความนี้</small><div id="messages" role="log"></div>
    ${monitor() ? '' : `<form id="chatForm"><input id="message" aria-label="ข้อความ" required maxlength="180" placeholder="พิมพ์ข้อความ…" autocomplete="off"><button>ส่ง</button></form>`}`,
      'chat',
    );
    chatList();
    if (!monitor()) {
      $('#message').focus();
      $('#chatForm').onsubmit = async (e) => {
        e.preventDefault();
        const input = $('#message'),
          message = input.value.trim();
        if (message && (await command('chat', { message }))) {
          input.value = '';
          $('#notice').textContent = '';
        }
      };
    }
  }
  function waiting() {
    const { players, extras, me } = state;
    const enough = players.length >= 5;
    const ready = players.every((p, i) => p.online && (p.ready || i === state.host));
    const status = !enough
      ? `รออีก ${5 - players.length} คนเพื่อเริ่มเกม`
      : ready
        ? 'ทุกคนพร้อมแล้ว'
        : 'รอสมาชิกกดพร้อม';
    const label = monitor() ? 'จอมอนิเตอร์' : host() ? 'คุณเป็นเจ้าของห้อง' : 'ห้องรอ';
    const counts = RoundRules.counts(Math.max(5, players.length));
    $('#roomInfo').innerHTML =
      `<svg class="crest" aria-hidden="true"><use href="#crest"/></svg><div class="overline">${label}</div>
    <h1>รหัสห้อง</h1>
    <button id="copy" title="คัดลอกรหัสห้อง"><span id="roomCode">${state.code}</span>${icon('copyIcon')}</button>
    <p>${status}</p>
    ${host() ? primary('begin', 'เริ่มเกม', !ready || !enough) : monitor() ? '<p>จอนี้แสดงข้อมูลร่วมของสภาเท่านั้น</p>' : primary('ready', players[me].ready ? 'ยกเลิกพร้อม' : 'พร้อมแล้ว')}
    <small>${enough ? `อัศวิน ${counts.good} คน · โจร ${counts.bad} คน` : 'รองรับ 5–10 คน'}</small>
    <div class="extras"><h3>บทบาทเสริม</h3>${host() ? RoundRules.optional.map((r) => `<label><input type="checkbox" value="${r}" ${extras.includes(r) ? 'checked' : ''} ${!extras.includes(r) && RoundRules.enemy(r) && extras.filter(RoundRules.enemy).length >= counts.bad - 1 ? 'disabled' : ''}>${roleNames[r]}</label>`).join('') : extras.map((r) => roleNames[r]).join(' · ') || 'ใช้บทบาทพื้นฐาน'}</div>`;
    $('#guestList').innerHTML = `<h2>สมาชิกสภา <small>${players.length} / 10</small></h2>${players
      .map(
        (p, i) => `
      <div class="guest"><span>${i + 1}</span>${avatar(i)}<b>${name(i)}${i === me ? ' (คุณ)' : ''}</b>
      <small class="${!p.online ? 'offline' : i === state.host ? 'captain' : p.ready ? 'ready' : ''}">${!p.online ? 'หลุด' : i === state.host ? 'เจ้าของห้อง' : p.ready ? 'พร้อม' : 'รอ'}</small>
      ${host() && i !== me ? `<button data-remove="${i}" title="นำออก" aria-label="นำ ${name(i)} ออกจากห้อง">×</button>` : ''}</div>`,
      )
      .join('')}
      ${players.length < 10 ? '<p class="empty-seat">ส่งรหัสห้องให้เพื่อนเพื่อเข้าร่วม</p>' : ''}`;
    on('#copy', copyCode);
    on('#begin', () => command('start'));
    on('#ready', () => command('ready', { ready: !players[me].ready }));
    document.querySelectorAll('.extras input').forEach(
      (box) =>
        (box.onchange = async () => {
          const selection = Array.from(
            document.querySelectorAll('.extras input:checked'),
            (node) => node.value,
          );
          if (!(await command('extras', { extras: selection })) && page === 'room') waiting();
        }),
    );
    document.querySelectorAll('[data-remove]').forEach(
      (btn) =>
        (btn.onclick = () => {
          const player = players[+btn.dataset.remove];
          pop(
            'นำสมาชิกออก',
            `<p>นำ ${escapeHTML(player.name)} ออกจากห้องนี้หรือไม่</p>${primary('remove', 'นำออก')}`,
          );
          on('#remove', async () => {
            if (await command('remove', { name: player.name })) close();
          });
        }),
    );
  }
  function showRole() {
    const g = state.game;
    if (!g?.private) return;
    const { role, allies, enemies, candidates, submitted } = g.private;
    const traitor = RoundRules.enemy(role);
    const clue =
      role === 'mage'
        ? 'โจรที่มองเห็น · ' + teamNames(enemies)
        : role === 'percival'
          ? (candidates.length === 1 ? 'เมอร์ลิน · ' : 'ผู้ที่อาจเป็นเมอร์ลิน · ') + teamNames(candidates)
          : allies.length
            ? 'พวกของคุณ · ' + teamNames(allies)
            : '';
    pop(
      'ไพ่ของคุณ',
      `<div class="private"><div class="role-card">${Cards.art(role)}</div>
      <h3>${roleNames[role]} · ฝ่าย${traitor ? 'โจร' : 'อัศวิน'}</h3>
      <p>${powers[role]}</p>${clue ? `<b>${clue}</b>` : ''}
      ${g.phase === 'deal' && !submitted ? primary('ack', 'รับทราบและปิดไพ่') : primary('hideRole', 'ปิดไพ่')}</div>`,
      'private',
    );
    SFX.play('flip');
    on('#hideRole', close);
    on('#ack', async () => {
      if (await command('ack')) close();
    });
  }
  function historyLog() {
    const { history, missions } = state.game;
    const rows = history.map(
      (v, i) => `<article><b>ด่าน ${v.mission} · มติที่ ${v.attempt} · ${v.pass ? 'ผ่าน' : 'ไม่ผ่าน'}</b>
      <p>${name(v.leader)} เสนอ ${teamNames(v.team)}</p>
      <p>เห็นชอบ · ${teamNames(v.votes.flatMap((yes, index) => (yes ? [index] : []))) || 'ไม่มี'}</p>
      <p>คัดค้าน · ${teamNames(v.votes.flatMap((yes, index) => (yes ? [] : [index]))) || 'ไม่มี'}</p>
      ${v.pass && missions[v.mission - 1] ? `<strong>ไพ่ล้มเหลว ${missions[v.mission - 1].curses} ใบ</strong>` : ''}</article>`,
    );
    pop('บันทึกมติ', rows.reverse().join('') || '<p>รอทุกคนลงมติครบก่อนเปิดผล</p>', 'history');
  }
  function toggle(i) {
    if (busy || state.me !== state.game.leader || state.game.phase !== 'nominate') return;
    const idx = draft.indexOf(i);
    if (idx >= 0) draft.splice(idx, 1);
    else if (draft.length < state.game.requiredSize) draft.push(i);
    else return toast('แตะสมาชิกที่เลือกไว้เพื่อเรียกเหรียญคืน');
    play();
  }
  function roster() {
    const { players, game: g, me } = state;
    const picking = me === g.leader && g.phase === 'nominate';
    const selected = picking ? draft : g.team;
    $('#roster').innerHTML = players
      .map(
        (
          p,
          i,
        ) => `<button data-player="${i}" ${picking ? '' : 'disabled'} class="${selected.includes(i) ? 'chosen' : ''} ${p.online ? '' : 'absent'}">${avatar(i)}<span>${i + 1} · ${name(i)}${i === me ? ' (คุณ)' : ''}</span>
     ${!p.online ? '<small>หลุด</small>' : g.leader === i ? '<small>ผู้นำ</small>' : ''}</button>`,
      )
      .join('');
    $('#roster')
      .querySelectorAll('button')
      .forEach((btn) => (btn.onclick = () => toggle(+btn.dataset.player)));
  }
  function choice(symbol, id, label, tag = 'coin') {
    const art = tag === 'coin' ? Coins.face(symbol) : Cards.art(symbol);
    return `<button class="choice ${tag}" id="${id}"><span>${art}</span>${label}</button>`;
  }
  function turn(title, hint, buttons = '', kicker = '') {
    $('#turn').innerHTML =
      `<div class="overline">${kicker}</div><h1>${title}</h1><p>${hint}</p><div class="actions">${buttons}</div>`;
  }
  function showUnlocks(won) {
    const earned = (item) =>
      item.goal === profile[item.stat] && (item.stat === 'games' || (won && item.stat === 'wins'));
    const heroes = Collection.items.filter(earned).map((item) => Wardrobe.portrait(item.id, 0) + item.name);
    const dyes = Collection.tints.filter(earned).map((item) => 'สีชุด' + item.name);
    const rewards = heroes.concat(dyes);
    if (rewards.length)
      $('#turn').insertAdjacentHTML(
        'beforeend',
        `<div class="reward"><b>ปลดล็อกแล้ว</b>${rewards.map((label) => `<span>${label}</span>`).join('')}</div>`,
      );
  }
  // The default screen must look the same from across a physical table.
  function openOffering() {
    if (busy) return;
    const cards =
      choice('bless', 'bless', 'สำเร็จ', 'offering') +
      (RoundRules.enemy(state.game.private.role) ? choice('curse', 'curse', 'ล้มเหลว', 'offering') : '');
    pop(
      'เลือกไพ่ของคุณ',
      `<div class="private"><p>แตะไพ่เพื่อส่งลงจอก เมื่อส่งแล้วจะเปลี่ยนไม่ได้</p><div class="actions">${cards}</div></div>`,
      'private',
    );
    for (const card of ['bless', 'curse'])
      on('#' + card, () => {
        close();
        const node = $('#offer span');
        command('card', { card }, async () => {
          SFX.play('paper');
          await Board.flyCard(mainBoard, node);
          SFX.play('cup');
        });
      });
  }
  function openFinal() {
    const targets = state.game.private.targets;
    if (!targets) {
      pop(
        'การตัดสินครั้งสุดท้าย',
        `<div class="private"><p>ปิดไพ่ของคุณไว้ รอมือสังหารเลือกเป้าหมาย หากเมอร์ลินรอด ฝ่ายอัศวินจะชนะ</p>${primary('wait', 'กลับไปที่โต๊ะ')}</div>`,
        'private',
      );
      on('#wait', close);
      return;
    }
    const choices = targets
      .map((i) => `<button data-target="${i}" aria-pressed="${target === i}">${avatar(i)}${name(i)}</button>`)
      .join('');
    pop(
      'ใครคือเมอร์ลิน',
      `<div class="private"><p>คุณเป็นมือสังหาร ทายได้ครั้งเดียวก่อนเฉลยบทบาท</p><div class="suspects">${choices}</div>${primary('guess', target === null ? 'ยืนยันคำทาย' : 'ยืนยัน · ' + name(target), target === null)}</div>`,
      'private',
    );
    const buttons = modal.querySelectorAll('[data-target]');
    buttons.forEach(
      (btn) =>
        (btn.onclick = () => {
          if (busy) return;
          target = +btn.dataset.target;
          buttons.forEach((b) => b.setAttribute('aria-pressed', b === btn));
          $('#guess span').textContent = 'ยืนยัน · ' + state.players[target].name;
          $('#guess').disabled = false;
        }),
    );
    on('#guess', () => command('guess', { target }));
  }
  function play() {
    const { game: g, me } = state;
    const priv = g.private;
    const { good, bad } = RoundRules.score(g);
    const picking = g.phase === 'nominate' && g.leader === me;
    $('#game').dataset.phase = g.phase;
    QuestMap.update({ ...g, players: state.players, team: picking ? draft : g.team }, name);
    on('#mapOpen', () => QuestMap.open(pop));
    Board.render(mainBoard, state, draft, toggle);
    roster();
    $('#score').innerHTML = `<span>อัศวิน <b>${good}</b></span><i>✦</i><span><b>${bad}</b> โจร</span>`;
    const mission = g.missions.at(-1),
      ballot = g.history.at(-1);
    $('#recap').innerHTML =
      (mission
        ? `<p>ด่าน ${g.missions.length} · ${mission.success ? 'สำเร็จ' : 'ล้มเหลว'} · ไพ่ล้มเหลว ${mission.curses} ใบ</p>`
        : '') +
      (ballot
        ? `<button id="voteHistory">${icon('book')} มติล่าสุด · เห็นชอบ ${ballot.votes.filter(Boolean).length} / ${state.players.length}</button>`
        : '');
    on('#voteHistory', historyLog);
    const stage = `ด่าน ${g.missions.length + 1} · ทีม ${g.requiredSize} คน`;
    switch (g.phase) {
      case 'deal':
        if (monitor()) turn('แจกไพ่ลับ', 'รอผู้เล่นทุกคนดูไพ่บนอุปกรณ์ของตัวเอง', '', 'จอมอนิเตอร์');
        else if (priv.submitted)
          turn('รับไพ่แล้ว', 'รอทุกคนเปิดดูไพ่ลับ', secondary('showRole', 'ดูไพ่อีกครั้ง', 'cardsIcon'));
        else turn('เปิดไพ่ของคุณ', 'ดูคนเดียวแล้วกดรับทราบ', primary('showRole', 'ดูไพ่ลับ'), 'เริ่มประชุม');
        on('#showRole', showRole);
        break;
      case 'nominate':
        if (!picking) turn(name(g.leader) + ' กำลังจัดทีม', 'รอผู้นำเสนอทีม แล้วทุกคนลงมติ', '', '' + stage);
        else {
          const left = g.requiredSize - draft.length;
          turn(
            left ? 'เลือกอีก ' + left + ' คน' : 'พร้อมเสนอทีม',
            draft.length ? teamNames(draft) : 'โยนเหรียญหรือแตะที่นั่ง เลือกตัวเองได้',
            primary('propose', 'เสนอทีม', left > 0),
            stage,
          );
          on('#propose', () => command('propose', { team: draft.slice() }));
        }
        break;
      case 'vote':
        turn(
          monitor() ? 'สภากำลังลงมติ' : priv.submitted ? 'ลงมติแล้ว' : 'รับรองทีมนี้ไหม',
          teamNames(g.team),
          !priv || priv.submitted
            ? 'รอเปิดมติพร้อมกัน'
            : choice('yes', 'yes', 'เห็นชอบ') + choice('no', 'no', 'คัดค้าน'),
          stage,
        );
        for (const yes of [true, false])
          on(yes ? '#yes' : '#no', () => {
            SFX.play('coin');
            command('vote', { yes });
          });
        break;
      case 'ritual':
        if (!g.team.includes(me) || priv.submitted)
          turn(
            priv?.submitted ? 'ส่งไพ่แล้ว' : 'กำลังทำภารกิจ',
            teamNames(g.team),
            'เปิดผลเมื่อส่งไพ่ครบ',
            stage,
          );
        else {
          turn(
            'ส่งไพ่ลงจอก',
            'ดูไพ่คนเดียว ผลรวมจะไม่ระบุชื่อผู้ส่ง',
            choice('back', 'offer', 'เปิดไพ่ภารกิจ', 'offering'),
            stage,
          );
          on('#offer', openOffering);
        }
        break;
      case 'mark':
        turn(
          'ทายเมอร์ลิน',
          'มือสังหารมีโอกาสทายหนึ่งครั้งเพื่อพลิกเกม',
          monitor() ? 'รอคำทาย' : primary('finalAction', 'ดูหน้าที่ของฉัน'),
          'อัศวินผ่านครบ 3 ด่าน',
        );
        on('#finalAction', openFinal);
        break;
      case 'finish': {
        const reason = {
          assassination: 'มือสังหารทายถูก · ' + name(g.mark ?? 0) + ' คือเมอร์ลิน',
          escaped: 'มือสังหารเลือก ' + name(g.mark ?? 0) + ' แต่เมอร์ลินคือ ' + name(g.roles.indexOf('mage')),
          sabotage: 'ภารกิจล้มเหลวครบ 3 ครั้ง',
          deadlock: 'ทีมไม่ผ่านมติ 5 ครั้งติดในด่านเดียว',
        }[g.outcome];
        const win = g.outcome === 'escaped';
        const won = !monitor() && win !== RoundRules.enemy(priv.role);
        turn(
          win ? 'ฝ่ายอัศวินชนะ' : g.outcome === 'assassination' ? 'ฝ่ายโจรพลิกชนะ' : 'ฝ่ายโจรชนะ',
          reason,
          secondary('reveal', 'เฉลยบทบาท', 'cardsIcon') +
            (host()
              ? primary('reset', 'กลับห้องรอ')
              : monitor()
                ? ''
                : secondary('returnLobby', 'กลับล็อบบี้')),
          monitor() ? 'จบเกม' : won ? 'คุณชนะ' : 'คุณแพ้',
        );
        if (!monitor()) showUnlocks(won);
        on('#reset', () => command('reset'));
        on('#returnLobby', () => command('leave'));
        on('#reveal', () =>
          pop(
            'เฉลยบทบาท',
            g.roles
              .map(
                (r, i) =>
                  `<div class="guest">${avatar(i)}<b>${name(i)}</b><small class="${RoundRules.enemy(r) ? 'offline' : 'ready'}">${roleNames[r]}</small></div>`,
              )
              .join(''),
          ),
        );
        break;
      }
    }
  }
  function receive(answer) {
    $('#network').hidden = true;
    const old = state;
    if (answer.profile) profile = answer.profile;
    state = answer.state;
    if (JSON.stringify(old) === JSON.stringify(state)) return;
    const next = state.game ? 'game' : 'room';
    const switched = page !== next || old?.epoch !== state.epoch;
    const moved = switched || old?.game?.step !== state.game?.step;
    if (switched) {
      navigate(next);
      roomNav();
    }
    if (moved) {
      draft = [];
      target = null;
      if (modal.open && modal.dataset.kind !== 'chat') close();
      if (next === 'game')
        SFX.play(
          { deal: 'deal', ritual: 'magic', vote: 'coin', mark: 'sword', finish: 'success' }[
            state.game.phase
          ] || 'sword',
        );
    }
    if (next === 'room') waiting();
    else if (
      moved ||
      old?.host !== state.host ||
      old?.game?.private?.submitted !== state.game.private?.submitted
    )
      play();
    else if (JSON.stringify(old.players) !== JSON.stringify(state.players)) roster();
    if (modal.dataset.kind === 'chat') chatList();
    else if (!switched && state.chat.length && JSON.stringify(state.chat) !== JSON.stringify(old.chat)) {
      unread++;
      $('#chat').classList.add('unread');
    }
  }
  async function init() {
    try {
      const saved = JSON.parse(sessionStorage.getItem('avalon.seat') || 'null');
      if (saved) {
        session = saved;
        await poll();
      }
      if (!saved || saved.watch || !session) await getProfile();
    } catch (e) {
      toast(errorText(e));
    }
  }
  init();
})();
