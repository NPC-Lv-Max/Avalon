'use strict';

window.Invite = (() => {
  // Build from the site origin so neither the previous URL nor a seat credential travels with an invite.
  function link(code) {
    const url = new URL('/', location.origin);
    url.searchParams.set('room', code);
    return url.href;
  }

  let cachedUrl, cachedQr;
  function qr(url) {
    if (url !== cachedUrl) {
      const matrix = qrcode(0, 'M');
      matrix.addData(url);
      matrix.make();
      cachedQr = matrix.createSvgTag({ scalable: true });
      cachedUrl = url;
    }
    return cachedQr;
  }

  function accessHint(host) {
    if (host === 'localhost' || host.endsWith('.localhost') || /^(?:127\.|0\.0\.0\.0$|\[::1\]$)/.test(host))
      return 'ลิงก์นี้ใช้ได้เฉพาะเครื่องนี้ หากจะชวนเพื่อนใน Wi-Fi เดียวกัน ให้เปิดเกมด้วยที่อยู่ IP ของเครื่องที่สร้างห้อง';
    if (host.endsWith('--preview.chatgpt.site') || host.endsWith('.preview.chatgpt.site'))
      return 'พรีวิวส่วนตัวนี้เปิดได้เฉพาะเจ้าของ เพื่อนจะเข้าร่วมได้เมื่อเปิดเกมบนเครือข่ายที่ใช้ร่วมกัน';
    if (/^(?:192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host) || host.endsWith('.local'))
      return 'ให้เพื่อนเชื่อมต่อ Wi-Fi เดียวกันก่อนเปิดลิงก์';
    return 'ส่งลิงก์ให้คนในวงเท่านั้น ผู้ที่มีลิงก์สามารถดูโต๊ะและแชทได้';
  }

  function open(code, pop, toast) {
    const url = link(code);
    pop(
      'ชวนเพื่อนเข้าห้อง',
      `<div class="invite-sheet">
        <div id="inviteQr" role="img" aria-label="QR สำหรับเข้าห้อง">${qr(url)}</div>
        <div class="invite-actions">
          <div class="invite-code">รหัสห้อง <b dir="ltr"></b></div>
          <p>สแกน QR แล้วตั้งชื่อเพื่อเข้าร่วม</p>
          <button class="gold" id="shareLink" type="button"><span>แชร์ให้เพื่อน</span></button>
          <button id="copyLink" type="button"><svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><use href="#copyIcon"/></svg>คัดลอกลิงก์</button>
          <input id="inviteUrl" aria-label="ลิงก์เข้าห้อง" readonly hidden dir="ltr">
          <small>${accessHint(location.hostname)}</small>
        </div>
      </div>`,
      'invite',
    );
    const sheet = document.querySelector('.invite-sheet');
    sheet.querySelector('.invite-code b').textContent = code;
    const field = sheet.querySelector('#inviteUrl');
    field.value = url;
    field.onclick = () => field.select();

    async function copy(message) {
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        // Plain HTTP on a local Wi-Fi network often has no Clipboard API.
        if (!sheet.isConnected) return;
        field.hidden = false;
        field.focus();
        field.select();
        field.setSelectionRange(0, url.length);
        try {
          if (document.execCommand('copy')) field.hidden = true;
        } catch {
          // Keep the URL selected for manual copying.
        }
        if (!field.hidden) return toast('แตะค้างที่ลิงก์แล้วเลือกคัดลอก');
      }
      if (sheet.isConnected) toast(message);
    }
    sheet.querySelector('#copyLink').onclick = () => copy('คัดลอกลิงก์แล้ว');
    sheet.querySelector('#shareLink').onclick = async () => {
      if (navigator.share) {
        try {
          await navigator.share({ title: 'Avalon', text: 'มาเล่น Avalon ด้วยกัน ห้อง ' + code, url });
          return;
        } catch (error) {
          if (error.name === 'AbortError' || !sheet.isConnected) return;
        }
      }
      await copy('คัดลอกลิงก์แล้ว วางในแชทเพื่อชวนเพื่อนได้เลย');
    };
  }
  return { link, qr, open };
})();
