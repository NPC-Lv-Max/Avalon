'use strict';

window.Wardrobe = (() => {
  const { items, tints, available } = Collection;
  const last = items.length - 1;
  const groups = ['อัศวิน', 'นักเวท', 'นักบวช', 'ราชวงศ์', 'ผู้รักษาเรื่องเล่า'];
  const lock =
    '<svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="currentColor"><path d="M5 8V6a5 5 0 0 1 10 0v2h1l1 1v8l-1 1H4l-1-1V9l1-1Zm2 0h6V6a3 3 0 0 0-6 0Zm2 3v4h2v-4Z" fill-rule="evenodd"/></svg>';
  const star =
    '<svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="m10 0 2 7 6-5-5 6 7 2-7 2 5 6-6-5-2 7-2-7-6 5 5-6-7-2 7-2-5-6 6 5Z"/></svg>';
  let preview;

  // A string of fixed classes and bounded integer IDs only, including in room rosters.
  function portrait(avatar = 0, tint = 0) {
    if (!Number.isSafeInteger(avatar) || !items[avatar]) avatar = 0;
    if (!Number.isSafeInteger(tint) || !tints[tint]) tint = 0;
    return `<span class="ward-face ward-art ward-id-${avatar} ward-dye-${tint}" aria-hidden="true"></span>`;
  }

  function task({ stat, goal }) {
    return stat === 'wins' ? `ชนะ ${goal} เกม` : `เล่นจบ ${goal} เกม`;
  }

  function render(root, page, profile, navigate, equip) {
    const missions = page === 'missions';
    const owns = (id) => available(profile, id, 0);
    const hidden = (id) => id === last && !owns(id);
    const name = (id) => (hidden(id) ? 'ตัวละครลับ' : items[id].name);
    const tracks = ['games', 'wins'].map((stat) => items.filter((item) => item.stat === stat));
    const pending = tracks.flat().find((item) => !owns(item.id));
    const next = preview?.page === page ? preview : null;
    preview = null;
    let avatar = next?.avatar ?? (missions && pending ? pending.id : profile.avatar);
    let tint = next?.tint ?? profile.tint;
    const other = missions ? 'dress' : 'missions';
    const count = items.filter((item) => owns(item.id)).length;

    function option({ id, stat, goal }) {
      const earned = owns(id);
      const picture = hidden(id)
        ? '<span class="ward-face ward-mystery" aria-hidden="true"></span>'
        : portrait(id);
      const mark = earned ? (missions || id === profile.avatar ? '✓' : '') : lock;
      const caption = missions ? task(items[id]) : name(id);
      const label = [
        name(id),
        !earned ? task(items[id]) : 'ปลดล็อกแล้ว',
        id === profile.avatar ? 'กำลังใช้' : '',
      ].join(' ');
      return `<button type="button" data-hero="${id}" class="ward-option" aria-label="${label}" title="${label}">
        <span class="ward-token ${earned ? '' : 'ward-locked'}">${picture}${mark ? `<b>${mark}</b>` : ''}</span>
        <span>${caption}</span>
        ${missions ? `<small>${earned ? 'ปลดล็อกแล้ว' : profile[stat] + ' / ' + goal}</small>` : ''}
      </button>`;
    }

    function track(row, heading) {
      return `<section class="ward-track"><h3>${heading}</h3>
        <div class="ward-steps">${row.map(option).join('')}</div></section>`;
    }

    root.innerHTML = `<section class="ward-room ${missions ? 'ward-missions' : 'ward-dress'}">
      <header class="ward-head">
        <div><small>สมุดภาพแห่งสภา</small><h1>${missions ? 'ภารกิจปลดล็อก' : 'แต่งตัว'}</h1></div>
        <button type="button" class="ward-link">${missions ? 'แต่งตัว' : 'ภารกิจปลดล็อก'} <span aria-hidden="true">›</span></button>
      </header>
      <div class="ward-layout">
        <div class="ward-frame"><div class="ward-hero"></div></div>
        <div class="ward-selection">
          <div class="ward-name" aria-live="polite"></div>
          ${
            missions
              ? ''
              : `<div class="ward-dyes" role="group" aria-label="เลือกสีชุด">
            ${tints.map(({ name }, id) => `<button type="button" data-tint="${id}" title="${name}" aria-label="สีชุด${name}"><span>${available(profile, 0, id) ? '' : lock}</span></button>`).join('')}
          </div>`
          }
          <div class="ward-hint" aria-live="polite"></div>
          <button type="button" class="ward-action"></button>
        </div>
        <div class="ward-gallery">
          ${
            missions
              ? track(tracks[0], 'เล่นจนจบ') +
                track(tracks[1], 'ชนะร่วมกับฝ่ายของคุณ') +
                `<p>${star} ชนะครั้งแรก รับสีชุดทับทิมด้วย</p>`
              : `
          <h3>เลือกตัวละคร <span>ปลดล็อกแล้ว ${count} / ${items.length}</span></h3>
          <div class="ward-roster">${items.map(option).join('')}</div>`
          }
        </div>
      </div>
      <p class="ward-foot">${missions ? 'นับเฉพาะเกมออนไลน์ที่เล่นจบ รับรางวัลอัตโนมัติเมื่อจบเกม' : 'ชุดและรูปประจำตัวไม่มีผลต่อการสุ่มบทบาทลับ'}</p>
    </section>`;

    const section = root.querySelector('.ward-room');
    const find = (selector) => section.querySelector(selector);
    const action = find('.ward-action');
    const heroes = section.querySelectorAll('[data-hero]');
    const dyes = section.querySelectorAll('[data-tint]');
    const hero = find('.ward-hero');

    function refresh() {
      const item = items[avatar];
      const secret = hidden(avatar);
      const equipped = profile.avatar === avatar && profile.tint === tint;
      const earned = available(profile, avatar, tint);
      hero.className =
        'ward-hero ' + (secret ? 'ward-mystery' : `ward-art ward-id-${avatar} ward-dye-${tint}`);
      hero.innerHTML = secret ? star + '<span></span>' : '';
      find('.ward-name').innerHTML = `
        <small>${secret ? 'หน้าสุดท้าย' : groups[Math.floor(avatar / 3)]} · ${String(avatar + 1).padStart(2, '0')}</small>
        <h2>${name(avatar)}</h2><span>${secret ? 'ปริศนาแห่งสภา' : item.title}</span>`;
      heroes.forEach((button) => button.setAttribute('aria-pressed', +button.dataset.hero === avatar));
      dyes.forEach((button) => button.setAttribute('aria-pressed', +button.dataset.tint === tint));

      const reward = owns(avatar) ? tints[tint] : item;
      const status = missions ? 'ปลดล็อกแล้ว' : 'สีชุด' + tints[tint].name;
      find('.ward-hint').innerHTML = earned
        ? status
        : `${lock} ${task(reward)} · ${profile[reward.stat]} / ${reward.goal}`;
      action.disabled = !missions && (!earned || equipped);
      action.textContent = missions
        ? 'ดูในห้องแต่งตัว'
        : !earned
          ? 'ยังไม่ปลดล็อก'
          : equipped
            ? 'กำลังใช้'
            : 'สวมชุดนี้';
    }
    const switchPage = () => {
      preview = { page: other, avatar, tint: missions ? tint : profile.tint };
      if (!missions && !items[avatar].stat) preview = null;
      navigate(other);
    };
    find('.ward-link').onclick = switchPage;
    heroes.forEach((button) => {
      button.onclick = () => {
        avatar = +button.dataset.hero;
        refresh();
      };
    });
    dyes.forEach((button) => {
      button.onclick = () => {
        tint = +button.dataset.tint;
        refresh();
      };
    });
    action.onclick = async () => {
      if (missions) return switchPage();
      if (!available(profile, avatar, tint)) return;
      action.disabled = true;
      try {
        await equip(avatar, tint);
      } finally {
        if (section.isConnected) refresh();
      }
    };
    refresh();
  }

  return { portrait, render };
})();
