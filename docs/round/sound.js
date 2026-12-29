// The two original scores stream through a shared gain so iOS and desktop
// both support independent music and effects levels.
(() => {
  let ctx, noise, bus, music, track, theme, panel, trigger, scene, transition;
  const recent = new Map();
  const vary = spread => 1 + (Math.random() * 2 - 1) * spread;
  const defaults = { music: 35, effects: 22 };
  const levels = { ...defaults };
  const previous = { ...defaults };
  try {
    for (const key of Object.keys(levels)) {
      const saved = localStorage.getItem('avalon.' + key);
      if (saved === null && localStorage.getItem('avalon.sound') === 'off') levels[key] = 0;
      else if (saved !== null && /^([0-9]{1,2}|100)$/.test(saved)) levels[key] = Number(saved);
    }
  } catch {} // Preferences remain usable in a tab without local storage.

  function unlock() {
    if (document.hidden || !(levels.music || levels.effects)) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!ctx) {
      try {
        ctx = new Audio({ latencyHint: 'interactive' });
        bus = ctx.createGain();
        bus.gain.value = levels.effects / 100;
        const warm = ctx.createBiquadFilter();
        warm.type = 'lowpass';
        warm.frequency.value = 2600;
        warm.Q.value = 0.35;
        bus.connect(warm).connect(ctx.destination);
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        music = ctx.createGain();
        music.gain.value = 0;
        ctx.createMediaElementSource(track).connect(music).connect(ctx.destination);
      } catch { return; }
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (music && levels.music && track.paused && !transition) score();
  }

  function score() {
    if (!music || document.hidden) return;
    const { page, phase } = document.body.dataset;
    const inGame = page === 'game' || (phase && phase !== 'intro');
    const next = inGame ? 'council' : 'moonlit';
    const now = ctx.currentTime;
    const volume = music.gain;
    // Fade down before changing source, and always use the same unlocked player.
    clearTimeout(transition);
    transition = null;
    if (!levels.music || (scene !== next && !track.paused)) {
      volume.setTargetAtTime(0, now, levels.music ? 0.18 : 0.025);
      transition = setTimeout(() => {
        transition = null;
        track.pause();
        if (levels.music) score();
      }, levels.music ? 850 : 120);
      return;
    }
    if (scene !== next) {
      track.src = next === 'council' ? track.dataset.council : theme;
      scene = next;
    }
    const soft = page === 'room' || inGame;
    const level = levels.music / 100 * (soft ? 0.52 : 1);
    volume.setTargetAtTime(level, now, track.paused ? 0.45 : 0.07);
    if (track.paused) track.play().catch(() => {}); // Resume on the next gesture.
  }

  const icon = enabled => '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M3 9h4l5-5v16l-5-5H3z"/><path d="' +
    (enabled ? 'M16 8q4 4 0 8M19 5q7 7 0 14' : 'M16 9l6 6m0-6-6 6') + '"/></svg>';

  function display() {
    trigger.innerHTML = icon(levels.music || levels.effects);
    trigger.title = levels.music || levels.effects ? 'ตั้งค่าเสียง' : 'ปิดเสียงอยู่ · ตั้งค่าเสียง';
    for (const [key, level] of Object.entries(levels)) {
      const row = panel.querySelector('[data-channel="' + key + '"]');
      row.querySelector('input').value = level;
      row.querySelector('output').textContent = level + '%';
      const toggle = row.querySelector('button');
      toggle.innerHTML = icon(level);
      toggle.setAttribute('aria-label', (level ? 'ปิด' : 'เปิด') + row.querySelector('label').textContent);
    }
  }

  function set(key, value) {
    if (levels[key]) previous[key] = levels[key];
    levels[key] = value;
    try { localStorage.setItem('avalon.' + key, value); } catch {}
    display();
    unlock();
    if (key === 'music') score();
    else if (bus) bus.gain.setTargetAtTime(value / 100, ctx.currentTime, 0.01);
  }

  function mount() {
    trigger = document.getElementById('sound');
    track = document.getElementById('musicTrack');
    theme = track.src;
    scene = 'moonlit';
    track.loop = true;
    panel = document.createElement('div');
    panel.id = 'soundPanel';
    panel.hidden = true;
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', 'ตั้งค่าเสียง');
    panel.innerHTML = Object.entries({music:'เพลงประกอบ',effects:'เสียงเอฟเฟกต์'}).map(([key, label]) =>
      '<div data-channel="' + key + '"><label for="volume-' + key + '">' + label +
      '</label><output for="volume-' + key + '"></output><button type="button"></button>' +
      '<input type="range" id="volume-' + key + '" min="0" max="100"></div>'
    ).join('');
    document.body.append(panel);
    trigger.removeAttribute('aria-pressed');
    trigger.setAttribute('aria-label', 'ตั้งค่าเสียง');
    trigger.setAttribute('aria-controls', panel.id);
    function show(open) {
      panel.hidden = !open;
      trigger.setAttribute('aria-expanded', String(open));
      if (!open) return;
      const rect = trigger.getBoundingClientRect();
      panel.style.left = Math.max(8, Math.min(innerWidth - panel.offsetWidth - 8, rect.right - panel.offsetWidth)) + 'px';
      panel.style.top = Math.max(8, Math.min(innerHeight - panel.offsetHeight - 8, rect.bottom + 8)) + 'px';
      panel.querySelector('button').focus({ preventScroll: true });
    }
    for (const row of panel.children) {
      const key = row.dataset.channel;
      row.querySelector('button').onclick = () => set(key, levels[key] ? 0 : previous[key]);
      row.querySelector('input').oninput = e => set(key, Number(e.target.value));
    }
    trigger.onclick = () => show(panel.hidden);
    show(false);
    display();
    const outside = e => {
      if (!panel.hidden && !trigger.contains(e.target) && !panel.contains(e.target)) show(false);
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', e => {
      if (!panel.hidden && e.key === 'Escape') {
        show(false);
        trigger.focus();
      }
    });
    window.addEventListener('resize', () => show(false));
    for (const key of ['pointerdown','keydown','click'])
      document.addEventListener(key, unlock, true);
    function pause() {
      clearTimeout(transition);
      transition = null;
      track.pause();
      if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
    }
    const resume = () => { if (ctx) unlock(); };
    document.addEventListener('visibilitychange', () => document.hidden ? pause() : resume());
    window.addEventListener('pagehide', pause);
    window.addEventListener('pageshow', resume);
    new MutationObserver(score).observe(document.body, { attributeFilter:['data-page','data-phase'] });
  }

  function play(name, intensity = 1, pan = 0) {
    if (!levels.effects || !bus || ctx.state !== 'running' || document.hidden || intensity <= 0) return;
    // A team vote can land ten coins at once. Give it a single soft impact.
    const now = ctx.currentTime;
    const group = ['coin','vote','pick'].includes(name) ? 'token' : name;
    if (now - (recent.get(group) ?? -2) < (group === 'token' ? .36 : .22)) return;
    recent.set(group, now);
    const gain = ctx.createGain();
    gain.gain.value = Math.min(intensity, 1.25);
    if (ctx.createStereoPanner && Number.isFinite(pan) && pan !== 0) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan)) * 0.78;
      gain.connect(panner).connect(bus);
    } else gain.connect(bus);

    // Rise from silence and give each resonance an independent decay.
    function envelope(start, attack, length, level) {
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0, start);
      amp.gain.linearRampToValueAtTime(level, start + attack);
      amp.gain.exponentialRampToValueAtTime(0.00005, start + length);
      amp.connect(gain);
      return amp;
    }
    function tone(f, delay, length, level, attack = 0.002, end = f) {
      const start = now + delay;
      const source = ctx.createOscillator();
      source.frequency.setValueAtTime(f, start);
      source.frequency.exponentialRampToValueAtTime(end, start + length);
      source.connect(envelope(start, attack, length, level));
      source.start(start);
      source.stop(start + length);
    }
    function scrape(f, end, delay, length, level, attack = 0.004) {
      const start = now + delay;
      const source = ctx.createBufferSource();
      source.buffer = noise;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 0.85;
      filter.frequency.setValueAtTime(f, start);
      filter.frequency.exponentialRampToValueAtTime(end, start + length);
      source.connect(filter).connect(envelope(start, attack, length, level));
      source.start(start, Math.random() * (1 - length), length);
    }
    function wood(delay, force) {
      tone(202 * vary(0.08), delay, 0.115, force * 0.19, 0.001, 125);
      tone(400 * vary(0.06), delay, 0.067, force * 0.11);
      scrape(1700, 540, delay, 0.048, force * 0.24, 0.001);
    }
    function metal(f, delay, length, level) {
      tone(f, delay, length, level);
      tone(f * 1.026, delay, length * 0.76, level * 0.56);
      tone(f * 2.39, delay, length * 0.48, level * 0.25);
    }
    function paper(delay, force) {
      scrape(850, 3400 * vary(0.2), delay, 0.125, force * 0.25, 0.038);
      scrape(3500, 450, delay + 0.035, 0.115, force * 0.19, 0.019);
    }
    function chime(notes, step, duration) {
      notes.forEach((f, i) => {
        const t = step * i;
        tone(f, t, duration, 0.102, 0.018);
        tone(f * 2.004, t, duration * 0.65, 0.031, 0.006);
        tone(f * 0.997, t + 0.09, duration, 0.04, 0.08);
      });
    }

    switch (name) {
      case 'tap':
        wood(0, 0.46);
        break;
      case 'pick':
        scrape(540, 1850, 0, 0.07, 0.22, 0.02);
        wood(0.035, 0.38);
        break;
      case 'coin':
        wood(0, 0.62);
        metal(720 * vary(0.025), 0.01, 0.19, 0.045);
        break;
      case 'vote':
        scrape(600, 2100, 0, 0.13, 0.22, 0.055);
        wood(0.089, 0.72);
        metal(530 * vary(0.03), 0.09, 0.21, 0.036);
        break;
      case 'paper':
        paper(0, 0.86);
        break;
      case 'deal':
        paper(0, 0.66);
        wood(0.074, 0.36);
        break;
      case 'flip':
        paper(0, 1);
        tone(465 * vary(0.12), 0.039, 0.078, 0.12, 0.003, 155);
        wood(0.124, 0.54);
        break;
      case 'shuffle':
        for (let i = 0; i < 8; i++) {
          const t = 0.042 * i + 0.01 * Math.random();
          scrape(3000 * vary(0.33), 620, t, 0.074, 0.24 * vary(0.3));
          tone(300 * vary(0.27), t, 0.043, 0.07);
        }
        wood(0.39, 0.4);
        break;
      case 'sword':
        scrape(520, 3900, 0, 0.41, 0.22, 0.14);
        metal(560, 0.16, 0.6, 0.065);
        wood(0.33, 0.9);
        break;
      case 'cup':
        wood(0, 0.82);
        metal(440, 0.01, 0.86, 0.079);
        break;
      case 'magic':
        scrape(280, 1800, 0, 0.65, 0.12, 0.17);
        chime([293.66, 440], 0.135, 0.75);
        break;
      case 'success':
        tone(146.83, 0, 1.85, 0.148, 0.04);
        chime([293.66, 440, 587.33], 0.15, 1.35);
        break;
      case 'fail':
        scrape(680, 100, 0, 0.82, 0.32, 0.055);
        tone(146.83, 0, 1.94, 0.17, 0.03, 73.42);
        chime([349.23, 220], 0.19, 1.05);
        break;
    }
  }
  window.SFX = { mount, play };
})();
