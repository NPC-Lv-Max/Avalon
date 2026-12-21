// One-shot acoustic cues. Create the audio graph only from a user gesture.
(() => {
  let ctx, noise, output, bus;
  let enabled = true;
  const vary = spread => 1 + (Math.random() * 2 - 1) * spread;

  function connectBus() {
    bus = ctx.createGain();
    bus.connect(output);
  }

  function unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!enabled || !Audio) return;
    try {
      if (!ctx || ctx.state === 'closed') {
        ctx = new Audio({ latencyHint: 'interactive' });
        output = ctx.createDynamicsCompressor();
        output.threshold.value = -17;
        output.knee.value = 10;
        output.ratio.value = 8;
        output.attack.value = 0.002;
        output.release.value = 0.13;
        output.connect(ctx.destination);
        connectBus();
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    } catch {
      // Devices without audio output must still allow the game to run.
      ctx = null;
    }
  }

  function setEnabled(value) {
    if (enabled === !!value) return;
    enabled = !!value;
    if (!ctx || ctx.state === 'closed') return;
    // Switching back on must never replay a delayed hit from the previous cue.
    if (enabled) connectBus();
    else bus.gain.setTargetAtTime(0, ctx.currentTime, 0.003);
  }

  function play(name, intensity = 1, pan = 0) {
    if (!enabled || !ctx || ctx.state === 'closed' || !(intensity > 0)) return;
    const now = ctx.currentTime;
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
        metal(1090 * vary(0.06), 0.025, 0.14, 0.063);
        break;
      case 'coin':
        wood(0, 0.95);
        metal(1520 * vary(0.045), 0, 0.33, 0.105);
        tone(2650 * vary(0.05), 0, 0.104, 0.04);
        break;
      case 'vote':
        scrape(600, 2100, 0, 0.13, 0.22, 0.055);
        wood(0.089, 0.72);
        metal(933 * vary(0.03), 0.09, 0.26, 0.082);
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
        metal(764, 0.16, 0.85, 0.105);
        metal(1350, 0.17, 0.58, 0.05);
        wood(0.33, 0.9);
        break;
      case 'cup':
        wood(0, 0.82);
        metal(587.33, 0, 1.28, 0.124);
        tone(1740, 0, 0.48, 0.035);
        break;
      case 'magic':
        scrape(280, 1800, 0, 0.65, 0.12, 0.17);
        chime([440, 659.25, 880], 0.081, 0.81);
        break;
      case 'success':
        tone(146.83, 0, 1.85, 0.148, 0.04);
        chime([293.66, 440, 587.33, 739.99, 880], 0.108, 1.62);
        break;
      case 'fail':
        scrape(680, 100, 0, 0.82, 0.32, 0.055);
        tone(146.83, 0, 1.94, 0.17, 0.03, 73.42);
        chime([349.23, 293.66, 220, 146.83], 0.16, 1.35);
        break;
    }
  }
  window.SFX = { unlock, setEnabled, play };
})();
