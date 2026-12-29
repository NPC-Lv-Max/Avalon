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
    mordred: 'เมอร์ลินมองไม่เห็นว่าคุณเป็นโจร แต่โจรคนอื่นยังรู้จักคุณ ยกเว้นโอเบอรอน',
    morgana: 'เพอร์ซิวัลมองเห็นคุณกับเมอร์ลินโดยแยกไม่ออกว่าใครเป็นใคร',
    percival: 'เห็นเมอร์ลินเพื่อช่วยปกป้องเขา ถ้ามีมอร์กานาจะเห็นทั้งคู่โดยไม่รู้ว่าใครเป็นใคร',
    oberon: 'คุณกับโจรคนอื่นไม่รู้จักกัน เมอร์ลินยังมองเห็นคุณ',
  };
  const modal = $('dialog');
  const mainBoard = $('.board-host');
  const portrait = (p) => Wardrobe.portrait(p.avatar);
  const primary = (id, label, disabled = false) =>
    `<button class="gold" id="${id}" ${disabled ? 'disabled' : ''}><span>${label}</span></button>`;
  const secondary = (id, label, symbol) =>
    `<button class="outline" id="${id}">${symbol ? icon(symbol) : ''}${label}</button>`;
  const on = (selector, callback) => {
    const node = $(selector);
    if (node) node.onclick = callback;
  };
  let profile = { games: 0, wins: 0, avatar: 0 },
    page = 'lobby',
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
    if (!$('#close').disabled) close();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && modal.dataset.kind === 'private') close();
    if (!document.hidden && session) schedule(0);
  });
  window.addEventListener('pagehide', () => {
    if (modal.dataset.kind === 'private') close();
  });
  SFX.mount();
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
    ResultMedals.clear();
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
      '#responses',
      '#presence',
      '#recap',
      '#mapOpen',
      '#roomInfo',
      '#roomAction',
      '#roomSetup',
      '#drawTable',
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
  async function equip(avatar) {
    try {
      const data = await api('equip', { avatar });
      profile = data.profile;
      if (page === 'dress') navigate('dress');
      toast('เปลี่ยนตัวละครแล้ว');
    } catch (e) {
      toast(errorText(e));
    }
  }
  function sizes(capacity, minimum = 5) {
    return `<div class="seatCount" role="group" aria-label="จำนวนผู้เล่น">${[5, 6, 7, 8, 9, 10]
      .map(
        (n) =>
          `<button type="button" data-capacity="${n}" aria-pressed="${capacity === n}" ${n < minimum ? 'disabled' : ''}>${n}</button>`,
      )
      .join('')}</div>`;
  }
  // Join by code first. A QR/link starts here too, without making a seat or taking a turn.
  const validCode = /^[A-HJ-NP-Z2-9]{6}$/;
  function roomCode(value) {
    let code = value.trim();
    try {
      const url = new URL(code);
      if (url.origin === location.origin) code = url.searchParams.get('room') || '';
    } catch { /* A plain code is expected. */ }
    return code.replace(/[\s-]/g, '').toUpperCase();
  }

  function entry(mode, invitation = '') {
    if (mode === 'create') {
      if (hasProfile) return identify();
      pop('สร้างห้อง', '<p>กำลังโหลดตัวละคร…</p>', 'entry');
      const loading = $('#detail p');
      return getProfile().then(() => {
        if (loading.isConnected) identify();
      }).catch(() => {
        if (loading.isConnected) loading.textContent = 'โหลดตัวละครไม่ได้ กรุณาลองใหม่';
      });
    }
    const watch = mode === 'watch';
    pop(watch ? 'เปิดจอกลาง' : 'เข้าร่วมห้อง', `
      <form id="entry" novalidate>
        <p>${watch ? 'ใช้จอนี้แสดงโต๊ะและผลโหวตให้ทุกคนดู ไม่ใช้ที่นั่งและไม่เห็นไพ่ลับ' : 'ขอรหัส 6 ตัวจากเจ้าของห้อง หรือวางลิงก์เชิญที่นี่'}</p>
        <label>รหัสห้อง
          <input id="code" dir="ltr" required autofocus autocomplete="off" autocapitalize="characters"
            spellcheck="false" enterkeyhint="go" placeholder="เช่น A7K4P9" aria-describedby="notice">
        </label>
        ${primary('enter', watch ? 'เปิดจอกลาง' : 'ตรวจรหัสห้อง')}
      </form>`, 'entry');
    const form = $('#entry');
    const input = $('#code');
    input.oninput = () => {
      $('#notice').textContent = '';
      input.removeAttribute('aria-invalid');
      // Normalize pasted invitations without discarding trailing characters from invalid codes.
      const normalized = roomCode(input.value);
      if (validCode.test(normalized) && normalized !== input.value) input.value = normalized;
    };
    form.onsubmit = async e => {
      e.preventDefault();
      const code = roomCode(input.value);
      if (!validCode.test(code)) {
        input.setAttribute('aria-invalid','true');
        input.focus();
        toast('ใส่รหัส 6 ตัว ใช้ตัวอักษรอังกฤษและเลข 2–9 ตามที่เพื่อนส่งให้');
        return;
      }
      input.value = code;
      if (watch) return submitEntry(form, 'watch', {code});
      const btn = $('#enter');
      btn.disabled = input.readOnly = true;
      btn.textContent = 'กำลังตรวจรหัส…';
      try {
        if (!hasProfile) await getProfile();
        if (!form.isConnected) return;
        const info = await api('lookup', {code});
        if (!form.isConnected) return;
        if (info.returning || (!info.started && info.count < info.capacity)) return identify(info);
        pop(info.started ? 'ห้องนี้เริ่มเล่นแล้ว' : 'ห้องนี้เต็มแล้ว',
          `<div class="invited">รหัสห้อง <b>${code}</b></div>
          <p>ดูโต๊ะและผลการเล่นได้โดยไม่ใช้ที่นั่ง</p>
          ${primary('viewRoom','เปิดจอกลาง')}${secondary('editCode','ใส่รหัสอื่น')}`, 'entry');
        on('#editCode', () => entry('join'));
        on('#viewRoom', () => submitEntry($('#viewRoom'), 'watch', {code}));
      } catch (err) {
        if (!form.isConnected) return;
        btn.disabled = input.readOnly = false;
        btn.innerHTML = '<span>ตรวจรหัสห้อง</span>';
        input.select();
        toast(errorText(err));
      }
    };
    if (invitation) {
      input.value = invitation;
      form.requestSubmit();
    } else input.focus();
  }

  function identify(info) {
    const returning = info?.returning;
    const create = !info;
    let capacity = 5;
    const heading = create ? 'สร้างห้อง' : returning ? 'กลับเข้าห้อง' : 'เข้าร่วมห้อง';
    pop(heading, `<form id="entry" novalidate>
      ${create ? '' : `<div class="invited"><span>รหัสห้อง <b>${info.code}</b></span>
        <button type="button" id="editCode">เปลี่ยนรหัส</button></div>`}
      <label>${returning ? 'ชื่อเดิมของคุณในห้องนี้' : 'ชื่อเล่นของคุณ'}
        <input id="name" required autocomplete="nickname" placeholder="ชื่อที่เพื่อนจะเห็น" maxlength="14"
          aria-describedby="notice" ${returning ? 'readonly' : ''}>
      </label>
      <div class="choose-avatar">
        <span>${info?.suggestedAvatar != null ? 'ตัวละครแนะนำ' : 'ตัวละครของคุณ'}</span>
        <div id="appearance"></div>
      </div>
      ${create ? `<div class="entryCount">จำนวนผู้เล่น <small>รวมคุณด้วย</small>${sizes(capacity)}</div>` : ''}
      ${primary('enter', create ? 'สร้างห้อง' : returning ? 'กลับไปที่นั่งเดิม' : 'เข้าร่วมห้อง')}
      </form>`, 'entry');
    const form = $('#entry');
    const input = $('#name');
    input.value = returning?.name || localStorage.getItem('avalon.name') || '';
    input.oninput = () => {
      input.removeAttribute('aria-invalid');
      $('#notice').textContent = '';
    };
    if (!returning && matchMedia('(pointer:fine)').matches) input.select();
    on('#editCode', () => entry('join'));
    const choices = Collection.items.filter(item => Collection.available(profile, item.id));
    let avatar = returning?.avatar ?? info?.suggestedAvatar ?? profile.avatar;
    const showAvatar = () => {
      $('#appearance').innerHTML = `
        ${returning ? '' : '<button type="button" aria-label="ตัวละครก่อนหน้า" data-delta="-1">‹</button>'}
        <span aria-live="polite">${Wardrobe.portrait(avatar)}${Collection.name(avatar)}</span>
        ${returning ? '' : '<button type="button" aria-label="ตัวละครถัดไป" data-delta="1">›</button>'}`;
    };
    showAvatar();
    $('#appearance').onclick = e => {
      const button = e.target.closest('[data-delta]');
      if (!button) return;
      $('.choose-avatar > span').textContent = 'ตัวละครของคุณ';
      const index = choices.findIndex(item => item.id === avatar);
      avatar = choices[(index + Number(button.dataset.delta) + choices.length) % choices.length].id;
      showAvatar();
      if (!e.detail) $('#appearance').querySelector(`[data-delta="${button.dataset.delta}"]`).focus();
    };
    const buttons = form.querySelectorAll('[data-capacity]');
    buttons.forEach(btn => btn.onclick = () => {
      capacity = Number(btn.dataset.capacity);
      buttons.forEach(b => b.setAttribute('aria-pressed', b === btn));
    });
    form.onsubmit = e => {
      e.preventDefault();
      const name = input.value.normalize('NFC')
        .replace(/[\p{Default_Ignorable_Code_Point}\u2800\p{Cc}]/gu, '')
        .trim().replace(/\s+/gu, ' ');
      if (!/[\p{L}\p{N}\p{S}\p{P}]/u.test(name)) {
        input.setAttribute('aria-invalid','true');
        input.focus();
        toast('ใส่ชื่อเล่นที่เพื่อนจะเห็นก่อนเข้าห้อง');
        return;
      }
      submitEntry(form, create ? 'create' : 'join', create ? {name, capacity, avatar} : {name, code: info.code, avatar});
    };
  }

  async function submitEntry(form, mode, params) {
    if (busy) return;
    busy = true;
    const controls = [...modal.querySelectorAll('input,button')];
    controls.forEach(b => b.disabled = true);
    const button = $('#enter') || form;
    const previous = button.innerHTML;
    button.textContent = mode === 'create' ? 'กำลังสร้างห้อง…' : 'กำลังเข้าห้อง…';
    try {
      if (mode !== 'watch' && !hasProfile) await getProfile();
      const data = await api(mode, params);
      if (params.name) localStorage.setItem('avalon.name', params.name);
      saveSession({ code: data.state.code, watch: mode === 'watch', ticket: data.ticket });
      close();
      receive(data);
      schedule();
    } catch (e) {
      toast(errorText(e));
    } finally {
      controls.forEach(b => b.disabled = false);
      button.innerHTML = previous;
      busy = false;
    }
  }
  let profileRequest, hasProfile = false;
  async function getProfile() {
    profileRequest ??= api('profile').finally(() => {
      profileRequest = null;
    });
    profile = (await profileRequest).profile;
    hasProfile = true;
    if (page === 'lobby') displayProfile();
    if (page === 'dress' || page === 'missions') navigate(page);
  }
  function displayProfile() {
    const rate = profile.games ? Math.round((100 * profile.wins) / profile.games) : 0;
    const stats = profile.games
      ? `<small class="stats"><span>ชนะ ${rate}%</span><span>แพ้ ${100 - rate}%</span></small>`
      : '';
    $('#profile').innerHTML = `${portrait(profile)}<span><small>เปลี่ยนตัวละคร</small><b>${Collection.name(profile.avatar)}</b></span>${stats}`;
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
        next === 'lobby'
          ? ''
          : `<button id="backPage">${icon('back')} หน้าหลัก</button>`;
      on('#backPage', () => navigate('lobby'));
    }
    window.scrollTo(0, 0);
  }
  function guide() {
    pop(
      'วิธีเล่น',
      `<ol class="guide">
      <li><b>รวมกลุ่ม 5–10 คน</b> กำหนดจำนวนคนแล้วส่งลิงก์หรือให้เพื่อนสแกน QR แต่ละคนตั้งชื่อบนเครื่องของตัวเอง เมื่อทุกคนพร้อม เจ้าของห้องจึงกดเริ่มเกม</li>
      <li><b>หยิบไพ่คว่ำคนละใบ</b> เมื่อทุกคนหยิบครบแล้ว จึงเปิดดูไพ่ของตัวเองได้</li>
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
      : 'คุณจะกลับไปหน้าหลัก';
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
      ${state.game && state.game.phase !== 'draw' ? badge('log', 'book', 'บันทึกมติ') : badge('rules', 'book', 'วิธีเล่น')}
      ${state.game && state.game.phase !== 'draw' && !monitor() ? badge('role', 'cardsIcon', 'ดูไพ่ของคุณ') : ''}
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
    const { players, extras, me, capacity, code } = state;
    const enough = players.length === capacity;
    const ready = players.every((p, i) => p.online && (p.ready || i === state.host));
    const status = !enough
      ? `รออีก ${capacity - players.length} คนจึงจะครบโต๊ะ`
      : players.some((p) => !p.online)
        ? 'รอผู้เล่นที่หลุดกลับเข้าห้อง'
        : ready
          ? 'ทุกคนพร้อมแล้ว'
          : 'รอสมาชิกกดพร้อม';
    const owner = host();
    const counts = RoundRules.counts(capacity);
    const cap = counts.bad - 1;
    const used = extras.filter(RoundRules.enemy).length;
    const selected = owner ? RoundRules.optional : extras;
    const note = monitor() ? 'จอกลาง · รหัสห้อง' : 'รหัสห้อง';
    const url = Invite.link(code);
    $('#roomInfo').innerHTML = `<button id="qrExpand" aria-label="ขยาย QR เข้าห้อง">${Invite.qr(url)}</button>
      <div><div class="roomCaption">${note}</div>
      <button id="copy" title="คัดลอกรหัสห้อง"><span id="roomCode">${code}</span>${icon('copyIcon')}</button>
      ${secondary('invite', 'แชร์ให้เพื่อน', 'shareIcon')}</div>`;
    const openRoles = $('#roleSettings')?.open ?? matchMedia('(min-width:801px)').matches;
    $('#roomSetup').innerHTML = `<div class="roomHeading"><h1>${owner ? 'ตั้งค่าห้อง' : 'ข้อมูลห้อง'}</h1>
      <span>${capacity} คน</span></div>
      ${owner ? sizes(capacity, players.length) : ''}
      <div class="factions"><span>อัศวิน ${counts.good} คน</span><i>✦</i><span>โจร ${counts.bad} คน</span></div>
      <p class="coreRoles">ทุกเกมมี <b>เมอร์ลิน</b> คอยช่วยฝ่ายอัศวิน และ <b>มือสังหาร</b> ที่ทายตัวเมอร์ลินได้ตอนจบ</p>
      ${
        selected.length
          ? `<details id="roleSettings" class="extras" ${openRoles || !owner ? 'open' : ''}>
      <summary>${owner ? 'เพิ่มตัวละครพิเศษ' : 'ตัวละครพิเศษในเกมนี้'} <span>${extras.length ? extras.length + ' ตัว' : 'ไม่บังคับ'}</span></summary>
      ${owner ? `<p>มือใหม่เล่นแบบพื้นฐานได้เลย ตัวละครที่เลือกจะแทนสมาชิกฝ่ายเดิม · เลือกโจรแล้ว ${used}/${cap}</p>` : ''}
      ${selected
        .map((r) => {
          const evil = RoundRules.enemy(r);
          const checked = extras.includes(r);
          const disabled = evil && !checked && used >= cap;
          return `<label class="roleOption ${evil ? 'evil' : ''}">
          <span class="miniCard">${Cards.art(r)}</span>
          <span><b>${roleNames[r]}</b><em>${evil ? 'โจร' : 'อัศวิน'}</em><small>${powers[r]}</small></span>
          ${owner ? `<input type="checkbox" value="${r}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}>` : ''}
        </label>`;
        })
        .join('')}</details>`
          : '<p class="coreRoles">วงนี้ใช้ตัวละครพื้นฐาน</p>'
      }
      ${owner && players.length > 1 ? '<small class="roomNote">เมื่อเปลี่ยนจำนวนคนหรือตัวละคร เพื่อนต้องกดพร้อมใหม่</small>' : ''}`;
    $('#guestList').innerHTML = `<h2>สมาชิกสภา <small>${players.length} / ${capacity}</small></h2>${players
      .map(
        (
          p,
          i,
        ) => `<div class="guest"><span>${i + 1}</span>${avatar(i)}<b>${name(i)}${i === me ? ' (คุณ)' : ''}</b>
      <small class="${!p.online ? 'offline' : i === state.host ? 'captain' : p.ready ? 'ready' : ''}">${!p.online ? 'หลุด' : i === state.host ? 'เจ้าของห้อง' : p.ready ? 'พร้อม' : 'รอ'}</small>
      ${owner && i !== me ? `<button data-remove="${i}" title="นำออก" aria-label="นำ ${name(i)} ออกจากห้อง">×</button>` : ''}</div>`,
      )
      .join('')}
      ${!enough ? '<p class="empty-seat">สแกน QR หรือเปิดลิงก์แล้วตั้งชื่อเพื่อเข้าร่วม</p>' : ''}`;
    $('#roomAction').innerHTML = `<p aria-live="polite">${status}</p>
      ${owner ? primary('begin', 'เริ่มเกม', !ready || !enough) : monitor() ? '<small>จอนี้แสดงข้อมูลร่วมของสภาเท่านั้น</small>' : primary('ready', players[me].ready ? 'ยกเลิกพร้อม' : 'พร้อมแล้ว')}`;
    on('#copy', copyCode);
    const invite = () => Invite.open(code, pop, toast);
    on('#qrExpand', invite);
    on('#invite', invite);
    on('#begin', () => command('start'));
    on('#ready', () => command('ready', { ready: !players[me].ready }));
    $('#roomSetup')
      .querySelectorAll('[data-capacity]')
      .forEach(
        (btn) =>
          (btn.onclick = () => {
            const value = +btn.dataset.capacity;
            if (value !== capacity) command('capacity', { capacity: value });
          }),
      );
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
    if (!g?.private?.role) return;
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
  function teamPreview(team, size, editable) {
    const cells = Array.from({ length: size }, (_, slot) => {
      const seat = team[slot];
      if (seat == null) return '<span class="space" aria-hidden="true"><i>+</i></span>';
      const label = name(seat);
      const face = `<span class="miniature">${avatar(seat)}<b>${seat + 1}</b></span>`;
      const caption = seat === state.me ? 'คุณ' : label;
      const tag = editable ? 'button' : 'span';
      const attr = editable ? ` data-recall="${seat}"` : '';
      const title = (editable ? 'เรียกเหรียญคืนจาก ' : '') + (seat + 1) + ' · ' + label;
      return `<${tag}${attr} title="${title}" aria-label="${title}">${face}<small>${caption}</small></${tag}>`;
    });
    return `<div class="company" role="group" aria-label="ทีมภารกิจ ${team.length} จาก ${size} คน">${cells.join('')}</div>`;
  }
  function turn(title, hint, buttons = '', kicker = '', members = '') {
    const { game: g, me } = state;
    // A shared screen, including the final guess, must never hint at the assassin's seat.
    const active = !monitor() && (
      (g.phase === 'nominate' && me === g.leader) ||
      (['vote', 'deal'].includes(g.phase) && !g.private.submitted) ||
      (g.phase === 'ritual' && g.team.includes(me) && !g.private.submitted)
    );
    const cue = active ? 'ตาคุณ' : monitor() ? 'จอกลาง' : 'รอเพื่อน';
    const tag = ['mark', 'finish'].includes(g.phase) ? '' :
      `<strong class="cue${active ? ' active' : ''}">${cue}</strong>`;
    $('#turn').innerHTML =
      `<div class="overline">${tag}${kicker}</div>
       <h1 aria-live="polite">${title}</h1>${hint ? '<p>' + hint + '</p>' : ''}${members}
       <div class="actions">${buttons}</div>`;
    $('#turn').querySelectorAll('[data-recall]').forEach(btn => {
      btn.onclick = () => toggle(Number(btn.dataset.recall));
    });
  }
  // Only the number received is public. The counters have no association with seat order.
  // Keep the buttons and any open private dialog intact on every background poll.
  function updateMeter(node, label, received, total) {
    const key = [label, received, total].join('/');
    if (node.dataset.meter === key && node.childElementCount) return;
    node.dataset.meter = key;
    let marks = node.querySelector('.response-marks');
    if (!marks || marks.childElementCount !== total) {
      node.innerHTML = '<span class="response-text"></span>' +
        '<span class="response-marks" aria-hidden="true">' + '<i></i>'.repeat(total) + '</span>';
      marks = node.lastElementChild;
    }
    node.firstElementChild.textContent = `${label} ${received} จาก ${total}`;
    [...marks.children].forEach((el, i) => el.classList.toggle('full', i < received));
  }
  // Every spectator sees the same card back arrive from above the altar.
  // Never start a flight at a player's seat or replay old cards on reconnection.
  function illuminateCup(cup, received, ownCard) {
    if (!cup || !Number.isInteger(received)) return;
    const before = Number(cup.dataset.sealed);
    if (before === received) return;
    cup.dataset.sealed = received;
    cup.style.setProperty('--charge', received / state.game.team.length);
    if (!(received > before) || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!ownCard) {
      const card = document.createElement('div');
      card.className = 'sealed-offering';
      card.setAttribute('aria-hidden', 'true');
      card.innerHTML = Cards.art('back');
      cup.before(card);
      const fall = card.animate([
        { opacity: 0, transform: 'translateY(-55%) rotate(-16deg)' },
        { opacity: 1, transform: 'translateY(-18%) rotate(-6deg)', offset: .34 },
        { opacity: 1, transform: 'translateY(32%) rotate(4deg) scale(.9)', offset: .76 },
        { opacity: 0, transform: 'translateY(84%) scale(.4)' },
      ], { duration: 740, easing: 'ease-in' });
      fall.finished.then(() => card.remove(), () => card.remove());
    }
    cup.animate([
      { filter: 'drop-shadow(0 0 1px #fff5c8)' },
      { filter: 'drop-shadow(0 0 15px #ffe8a0) brightness(1.32)', offset: .32 },
      { filter: 'drop-shadow(0 2px 7px #28112188)' },
    ], { duration: 580, delay: ownCard ? 0 : 570 });
  }
  function updateWaiting(oldGame) {
    const { players, game: g } = state;
    if (g.phase === 'ritual') {
      const justSent = g.private?.submitted && !oldGame?.private?.submitted;
      illuminateCup(mainBoard.querySelector('.bt-cup'), g.received, justSent);
    }
    const meter = $('#responses');
    const label = { deal: 'รับทราบแล้ว', vote: 'ลงมติแล้ว', ritual: 'ส่งไพ่แล้ว' }[g.phase];
    if (label && Number.isInteger(g.received)) {
      updateMeter(meter, label, g.received, g.phase === 'ritual' ? g.team.length : players.length);
    } else meter.replaceChildren();
    const note = g.phase === 'draw' ? $('#drawingPresence') : $('#presence');
    const absent = players.filter((p, i) => !p.online &&
      (g.phase === 'nominate' ? i === g.leader : g.phase !== 'ritual' || g.team.includes(i)));
    const warning = !absent.length || ['finish', 'mark'].includes(g.phase) ? '' :
      g.phase === 'nominate' ? 'ผู้นำขาดการเชื่อมต่อ · รอกลับเข้าห้อง' :
      `${absent.length} คนขาดการเชื่อมต่อ · กลับมาได้ด้วยลิงก์เดิม`;
    if (note.textContent !== warning) note.textContent = warning;
  }
  function scoreLine(good, bad) {
    const jewels = count => '<span class="jewels" aria-hidden="true">' +
      [1, 2, 3].map(n => n <= count ? '<i class="filled"></i>' : '<i></i>').join('') + '</span>';
    return `<span class="side">อัศวิน <b>${good}</b>${jewels(good)}</span>
      <i aria-hidden="true">✦</i>
      <span class="side">${jewels(bad)}<b>${bad}</b> โจร</span>`;
  }
  function showUnlocks(won) {
    const earned = (item) =>
      item.goal === profile[item.stat] && (item.stat === 'games' || (won && item.stat === 'wins'));
    const rewards = Collection.items.filter(earned).map((item) => Wardrobe.portrait(item.id) + item.name);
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
  function drawCards(g) {
    const table = $('#drawTable'),
      n = state.capacity,
      pick = g.private?.pick;
    if (!table.childElementCount) {
      table.innerHTML = `<svg class="crest" aria-hidden="true"><use href="#crest"/></svg><h1></h1>
        <p>รอทุกคนหยิบครบ แล้วเปิดดูไพ่ของคุณคนเดียว</p>
        <div class="drawGrid" data-count="${n}">${state.players
          .map(
            (_, i) =>
              `<button data-pick="${i}" style="--i:${i}"><span>${Cards.art('back')}</span><b></b></button>`,
          )
          .join('')}</div>
        <div class="drawProgress" role="status"></div><div id="drawingPresence" role="status"></div>`;
      table.querySelectorAll('[data-pick]').forEach(
        (btn) =>
          (btn.onclick = async () => {
            if (busy || btn.disabled) return;
            SFX.play('paper');
            await command('pick', { card: +btn.dataset.pick });
          }),
      );
    }
    table.querySelector('h1').textContent = monitor()
      ? 'สภากำลังหยิบไพ่'
      : pick == null
        ? 'หยิบไพ่ของคุณ 1 ใบ'
        : 'คุณหยิบไพ่แล้ว';
    updateMeter(table.querySelector('.drawProgress'), 'หยิบไพ่แล้ว', g.taken.length, n);
    table.querySelectorAll('[data-pick]').forEach((btn, i) => {
      const mine = pick === i,
        taken = g.taken.includes(i);
      btn.disabled = monitor() || taken || pick != null;
      btn.classList.toggle('taken', taken && !mine);
      btn.classList.toggle('mine', mine);
      btn.querySelector('b').textContent = mine ? 'ของคุณ' : taken ? '✓' : i + 1;
      btn.setAttribute(
        'aria-label',
        'ไพ่ใบที่ ' + (i + 1) + (mine ? ' ของคุณ' : taken ? ' มีคนหยิบแล้ว' : ''),
      );
    });
  }
  function play() {
    const { game: g, me } = state;
    const priv = g.private;
    const { good, bad } = RoundRules.score(g);
    const picking = g.phase === 'nominate' && g.leader === me;
    $('#game').dataset.phase = g.phase;
    $('#drawTable').hidden = g.phase !== 'draw';
    $('.play-layout').hidden = g.phase === 'draw';
    if (g.phase === 'draw') return drawCards(g);
    $('#drawTable').replaceChildren();
    QuestMap.update({ ...g, players: state.players, team: picking ? draft : g.team }, name);
    on('#mapOpen', () => QuestMap.open(pop));
    Board.render(mainBoard, state, draft, toggle);
    roster();
    $('#score').innerHTML = scoreLine(good, bad);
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
        if (monitor()) turn('เปิดไพ่ลับ', 'ดูไพ่บนอุปกรณ์ของตัวเอง แล้วกดรับทราบ', '', 'เริ่มประชุม');
        else if (priv.submitted)
          turn('รับไพ่แล้ว', 'เริ่มจัดทีมเมื่อทุกคนกดรับทราบ', secondary('showRole', 'ดูไพ่อีกครั้ง', 'cardsIcon'), 'เริ่มประชุม');
        else turn('เปิดไพ่ของคุณ', 'ดูคนเดียวแล้วกดรับทราบ', primary('showRole', 'ดูไพ่ลับ'), 'เริ่มประชุม');
        on('#showRole', showRole);
        break;
      case 'nominate':
        if (!picking) turn('ผู้นำกำลังจัดทีม', 'เมื่อเสนอทีมแล้ว ทุกคนจะได้ลงมติ', '', stage,
          `<div class="captain">${avatar(g.leader)}<span>${g.leader + 1} · ${name(g.leader)}</span></div>`);
        else {
          const left = g.requiredSize - draft.length;
          turn(
            left ? 'เลือกอีก ' + left + ' คน' : 'พร้อมเสนอทีม',
            draft.length ? 'แตะรูปในทีมเพื่อเรียกเหรียญคืน' : 'โยนเหรียญหรือแตะที่นั่ง เลือกตัวเองได้',
            primary('propose', 'เสนอทีม', left > 0),
            stage,
            teamPreview(draft, g.requiredSize, true),
          );
          on('#propose', () => command('propose', { team: draft.slice() }));
        }
        break;
      case 'vote':
        turn(
          monitor() ? 'สภากำลังลงมติ' : priv.submitted ? 'ลงมติแล้ว' : 'รับรองทีมนี้ไหม',
          !priv || priv.submitted ? 'เปิดผลพร้อมกันเมื่อลงมติครบ' : '',
          !priv || priv.submitted
            ? ''
            : choice('yes', 'yes', 'เห็นชอบ') + choice('no', 'no', 'คัดค้าน'),
          stage,
          teamPreview(g.team, g.team.length, false),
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
            'เปิดผลรวมเมื่อทีมส่งไพ่ครบ',
            '',
            stage,
            teamPreview(g.team, g.team.length, false),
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
              : secondary('returnRoom', 'กลับห้องรอ')),
          monitor() ? 'จบเกม' : won ? 'คุณชนะ' : 'คุณแพ้',
        );
        if (!monitor()) showUnlocks(won);
        on('#reset', () => command('reset'));
        on('#returnRoom', () => command('return'));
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
    if (answer.profile) { profile = answer.profile; hasProfile = true; }
    state = answer.state;
    if (JSON.stringify(old) === JSON.stringify(state)) return;
    const next = state.game ? 'game' : 'room';
    const switched = page !== next || old?.epoch !== state.epoch;
    const moved = switched || old?.game?.step !== state.game?.step;
    const medal = !switched && moved && next === 'game' && ResultMedals.latest(old.game, state.game);
    if (switched) {
      ResultMedals.clear();
      navigate(next);
      roomNav();
    }
    if (!switched && old?.game?.phase === 'draw' && moved) roomNav();
    if (moved) {
      draft = [];
      target = null;
      if (modal.open && modal.dataset.kind !== 'chat') close();
      if (medal) {
        ResultMedals.show(medal);
        SFX.play(medal.sound, 0.75);
      } else if (next === 'game')
        SFX.play(
          { draw: 'deal', deal: 'magic', ritual: 'magic', vote: 'coin', mark: 'sword', finish: 'success' }[
            state.game.phase
          ] || 'sword',
        );
    }
    if (next === 'room') {
      if (switched) $('#roomSetup').replaceChildren();
      waiting();
    } else if (
      moved ||
      state.game.phase === 'draw' ||
      old?.host !== state.host ||
      old?.game?.private?.submitted !== state.game.private?.submitted
    )
      play();
    else if (JSON.stringify(old.players) !== JSON.stringify(state.players)) roster();
    if (next === 'game') updateWaiting(old?.game);
    if (modal.dataset.kind === 'chat') chatList();
    else if (!switched && state.chat.length && JSON.stringify(state.chat) !== JSON.stringify(old.chat)) {
      unread++;
      $('#chat').classList.add('unread');
    }
  }
  async function init() {
    try {
      const url = new URL(location.href);
      if (url.searchParams.has('room')) {
        const code = url.searchParams.get('room').trim().toUpperCase();
        url.searchParams.delete('room');
        history.replaceState(null, '', url);
        navigate('lobby');
        if (validCode.test(code)) entry('join', code);
        else {
          await getProfile();
          entry('join');
          toast('ลิงก์ไม่ถูกต้อง กรุณาใส่รหัสห้อง 6 ตัว');
        }
        return;
      }
      displayProfile();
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
