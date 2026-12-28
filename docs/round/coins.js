/* Coins on the council table. All geometry is local to this script. */
(() => {
  'use strict';
  let serial = 0;
  const enamel = {
    team: ['#fff5b0', '#e9a838', '#925018'],
    yes: ['#45d2c4', '#087776', '#073943'],
    no: ['#d76864', '#9b2947', '#4d1429'],
    won: ['#79edd3', '#0b8674', '#063441'],
    lost: ['#f28253', '#a1273f', '#470f2d'],
    back: ['#e6ad75', '#a46039', '#683820']
  };
  const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
  const repeat = (n, draw) => Array.from({ length:n }, (_,i) =>
    '<g transform="rotate(' + (360*i/n) + ')">' + draw(i) + '</g>').join('');

  function emblem(kind, gold) {
    const raised = 'fill="' + gold + '" stroke="#6a310c" stroke-width="1.3" stroke-linejoin="round"';
    if (kind === 'won' || kind === 'lost') {
      const cracked = kind === 'lost';
      return '<path d="M-17 -15H-25Q-25 1 -10 1M17 -15H25Q25 1 10 1" fill="none" stroke="' + gold + '" stroke-width="4"/>' +
        '<path ' + raised + ' d="M-18 -19H18Q17 0 4 6V14L14 19V22H-14V19L-4 14V6Q-17 0 -18 -19Z"/>' +
        '<path d="M-15 -15H15M-11 -11Q-9 -3 -5 -2" stroke="#fff6c5" fill="none" stroke-width="2"/>' +
        (cracked ? '<path d="M5 -20L-3 -10L2 -8L-5 4" fill="none" stroke="#600f28" stroke-width="4"/>' :
          '<path d="M0 -33L2 -27L8 -25L2 -23L0 -17L-2 -23L-8 -25L-2 -27Z" fill="#fff8ce"/>');
    }
    if (kind === 'yes') {
      return repeat(8, () => '<path ' + raised + ' d="M-5 -17L0 -30L5 -17Z"/>') +
        '<circle r="15" ' + raised + '/><path d="M-11 -4Q-7 -14 4 -11" fill="none" stroke="#fff9d5" stroke-width="2.6" stroke-linecap="round"/>';
    }
    if (kind === 'no') {
      return '<path ' + raised + ' d="M5 -27A27 27 0 1 0 26 9A22 22 0 0 1 5 -27Z"/>' +
        '<path d="M-12 17A23 23 0 0 1 -4 -23" fill="none" stroke="#fff9d0" stroke-width="2"/>' +
        '<path fill="#fff2a6" d="M15 -24L18 -15L26 -12L18 -9L15 0L12 -9L4 -12L12 -15Z"/>';
    }
    if (kind === 'back') {
      return repeat(12, i => '<path d="M0 -6Q-12 -16 0 -29Q12 -16 0 -6Z" fill="' +
        (i%2 ? '#935739' : '#73412c') + '" stroke="#edba7d" stroke-width="1.6"/>') +
        '<circle r="8" ' + raised + '/><circle r="4" fill="#895130"/>';
    }
    return '<circle r="20" fill="#753c19" stroke="#ffef9b" stroke-width="1.5"/>' +
      repeat(4, () => '<path d="M0 -12L18 -18L12 0Z" fill="#fff2a8" stroke="#6f340d" stroke-width="1.6"/>') +
      repeat(4, () => '<path d="M-8 -8L0 -32L8 -8L0 0Z" stroke="#6f340d" stroke-width="1.5" fill="#fff6b3"/>' +
        '<path d="M0 -29L7 -8L0 0Z" fill="#b56b19"/>') +
      '<circle r="9" ' + raised + '/><circle r="6" fill="#0b595d"/><path fill="#80e0ce" d="M-5 0L0 -5L4 -2Z"/>';
  }

  function face(kind) {
    if (!Object.hasOwn(enamel,kind)) kind='team';
    const id = 'avalon-coin-' + ++serial;
    const bronze = kind === 'back';
    const gold = 'url(#' + id + '-metal)';
    const [hi, mid, lo] = enamel[kind];
    const metal = bronze ? ['#fce0ab','#c17e4f','#7d4125'] : ['#fff7bd','#f9be50','#a15815'];
    const bright = metal[0];
    return `<svg xmlns="http://www.w3.org/2000/svg" data-coin-kind="${kind}" viewBox="0 0 100 100" width="100%" height="100%" style="display:block;overflow:visible;pointer-events:none" aria-hidden="true">
      <defs>
        <linearGradient id="${id}-metal" x1=".1" y1="0" x2=".8" y2="1">
          <stop stop-color="${metal[1]}"/><stop offset=".21" stop-color="${bright}"/>
          <stop offset=".47" stop-color="${metal[1]}"/><stop offset=".68" stop-color="${metal[2]}"/>
          <stop offset=".91" stop-color="${bright}"/><stop offset="1" stop-color="${metal[1]}"/>
        </linearGradient>
        <radialGradient id="${id}-inlay" cx=".32" cy=".22" r=".82">
          <stop stop-color="${hi}"/><stop offset=".6" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/>
        </radialGradient>
      </defs>
      <ellipse cx="50" cy="52" rx="49" ry="47" fill="#723613" stroke="#492815" stroke-width="1.6"/>
      <ellipse cx="50" cy="52" rx="47.7" ry="45.4" fill="none" stroke="${metal[1]}" stroke-width="3" stroke-dasharray="1.7 2.2"/>
      <g transform="translate(50 48) scale(1 .96)">
        <circle r="49" fill="${gold}" stroke="#754210" stroke-width="1.4"/>
        <circle r="47" fill="none" stroke="${bright}" stroke-width="1.5"/>
        <circle r="43" fill="none" stroke="#8c4b19" stroke-width="4" stroke-dasharray="1.5 3.5" opacity=".78"/>
        <circle r="38" fill="url(#${id}-inlay)" stroke="#70390e" stroke-width="2.6"/>
        <circle r="35" fill="none" stroke="${bright}" stroke-width="1.3"/>
        ${emblem(kind,gold)}
        <path d="M-43 -15A46 46 0 0 1 -11 -44" stroke="#fffee7" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      </g>
    </svg>`;
  }

  // Keep the edge visible through every rotation using a stack of ridged metal rings.
  function disc(front, rear) {
    const body = document.createElement('div');
    body.style.cssText='position:absolute;left:-50px;top:-50px;width:100px;height:100px;transform-style:preserve-3d';
    const plate = 'position:absolute;inset:0;backface-visibility:hidden;transform:';
    const side = 'position:absolute;inset:2px 1px;border-radius:50%;background:repeating-conic-gradient(#84410f 0deg 2deg,#edaf49 2deg 4deg);transform:';
    body.innerHTML='<div style="' + plate + 'translateZ(5px)">' + front + '</div>' +
      [-4,-2,0,2,4].map(d => '<div style="' + side + 'translateZ(' + d + 'px)"></div>').join('') +
      '<div style="' + plate + 'rotateX(180deg) translateZ(5px)">' + rear + '</div>';
    return body;
  }

  async function toss(kind, from, to, opts, initial) {
    const reveal = !!initial;
    const pan = clamp(to.x*2/innerWidth-1,-1,1);
    const impact = k => window.SFX?.play(reveal ? 'vote' : 'coin',k,pan);
    if (opts.reduced || opts.duration === 0) {
      impact(.7);
      return;
    }
    const root = document.createElement('div');
    root.setAttribute('aria-hidden','true');
    root.style.cssText='pointer-events:none;position:fixed;top:0;left:0;width:0;height:0;z-index:900';
    const shadow = document.createElement('div');
    shadow.style.cssText='position:absolute;top:-50px;left:-50px;width:100px;height:100px;background:radial-gradient(ellipse,#160806ce 23%,transparent 70%);will-change:transform,opacity';
    const body = disc(initial || face(kind),face(reveal ? kind : 'back'));
    root.append(shadow,body);
    document.body.append(root);

    const vx = clamp(opts.vx || 0,-3,3), vy = clamp(opts.vy || 0,-3,3);
    const distance = Math.hypot(to.x-from.x,to.y-from.y);
    const speed = Math.hypot(vx,vy);
    const duration = opts.duration ?? (reveal ? 480 : clamp(605 + distance*.32 - 37*speed,525,855));
    const peak = reveal ? .62 * from.size : clamp(distance*.21 + 44 + speed*15,56,172);
    const height = Math.max(0, Math.min(peak, (from.y+to.y)/2 - Math.max(from.size,to.size)*.62));
    const tilt = reveal ? 0 : clamp((to.x-from.x)*.085+vx*5,-34,34);
    const turns = reveal ? .5 : (speed>1.4 || distance>360 ? 2 : 1);
    const start = performance.now();
    let struck=0;
    // Equal gravity through a main flight followed by two shorter rebounds.
    const e = reveal ? .19 : .32;
    const a = 1/(1+e+e*e), b = a*(1+e);
    try {
      await new Promise(resolve => {
        function frame(time) {
          const t = clamp((time-start)/duration,0,1);
          const leg = t<a ? 0 : t<b ? 1 : 2;
          const u = leg===0 ? t/a : leg===1 ? (t-a)/(b-a) : (t-b)/(1-b);
          const arc = 4*u*(1-u);
          const lift = height * arc * e**(leg*2);
          // Most slide is spent on first contact. The final bounce settles on target.
          const progress = [0,.93,.99][leg]+[.93,.06,.01][leg]*u;
          const drift = leg===0 ? arc*(1-u) : 0;
          const x = from.x+(to.x-from.x)*progress+vx*15*drift;
          const y = from.y+(to.y-from.y)*progress+vy*9*drift;
          const size = from.size+(to.size-from.size)*progress;
          const angle = 360*turns*Math.min(1,t/a) + (leg===1 ? -32 : leg===2 ? 11 : 0)*arc;
          const lean = tilt * Math.sin(Math.PI*progress);
          body.style.transform=`translate3d(${x}px,${y-lift}px,0) perspective(650px) scale3d(${size/100},${size/100},${size/100}) rotateZ(${lean}deg) rotateX(${angle}deg)`;
          shadow.style.transform=`translate(${x+lift*.12}px,${y+size*.12}px) scale(${(size+lift*.43)*.013},${(size+lift*.38)*.008})`;
          shadow.style.opacity=String(.9/(1+lift*.04));
          if (leg>struck) {
            struck=leg;
            if (leg===1 || !reveal) impact(leg===1 ? .87 : .29);
          }
          if (t<1) requestAnimationFrame(frame);
          else resolve();
        }
        frame(start);
      });
    } finally {
      root.remove();
    }
  }

  async function flip(el,kind,reduced=false) {
    const current = el.querySelector('svg[data-coin-kind]')?.dataset.coinKind || 'back';
    const rect = el.getBoundingClientRect();
    const point = {x:rect.x+rect.width/2,y:rect.y+rect.height/2,size:Math.min(rect.width,rect.height)};
    const mask = !reduced && el.animate?.([{opacity:0},{opacity:0}],{duration:500,fill:'both'});
    try {
      await toss(kind,point,point,{reduced},face(current));
      el.innerHTML=face(kind);
    } finally {
      if (mask) mask.cancel();
    }
  }

  window.Coins = {face,fly:(kind,from,to,opts={})=>toss(kind,from,to,opts),flip};
})();
