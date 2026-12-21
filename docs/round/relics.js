// Inlined artwork so both relics work from the offline edition.
window.Relics = (() => {
  let instance = 0;
  const ink = '#482314';
  const stops = palette => palette.split(' ').map((hex, index, colors) =>
    `<stop offset="${index/(colors.length-1)}" stop-color="#${hex}"/>`
  ).join('');
  const gradient = (id, colors, angle = 0) =>
    `<linearGradient id="${id}" gradientTransform="rotate(${angle} .5 .5)">${stops(colors)}</linearGradient>`;
  const pair = left => `<g>${left}</g><g transform="scale(-1 1)">${left}</g>`;

  // Both objects share the same metal and cut of stone.
  const gold = '6c3218 cb7727 fdc566 ffe699 f6b93f c16c21 813514 af5a1c fbd370';
  const metal = '7e431f f2ac48 fff4c1 eeb04a a3561d 864116 ffdc74';
  const rim = 'fffbd9 f5c165 9d4c17 5f290e f1aa34';
  function svg(width, height, art) {
    const id = 'relic' + (++instance) + '-';
    const result = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"
      width="100%" height="100%" aria-hidden="true" focusable="false" style="display:block">
      <defs>
        ${gradient('gold',gold)}
        ${gradient('metal',metal)}
        ${gradient('rim',rim,90)}
        ${gradient('bevel','fffcc9 eeb345 923812 6b2812 eda538 fff2a5',60)}
        ${gradient('jewel','083940 007978 09c9b9 7affec',65)}
      </defs>
      <g transform="translate(${width/2} 0)" stroke="${ink}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
        ${art}
      </g>
    </svg>`;
    return result.replaceAll('id="', 'id="' + id).replaceAll('url(#', 'url(#' + id);
  }
  function gem(y, scale) {
    return `<g transform="translate(0 ${y}) scale(${scale})">
      <path d="M0-39 28 0 0 39-28 0Z" fill="url(#bevel)"/>
      <path d="M0-34 23 0 0 34-23 0Z" fill="#572814" stroke="#ffe192" stroke-width="1"/>
      <path d="M0-29 19 0 0 29-19 0Z" fill="url(#jewel)"/>
      <g stroke="none">
        <path d="M-19 0 0-29-8 0Z" fill="#68fff4"/>
        <path d="M0-29 19 0 9 0Z" fill="#065658"/>
        <path d="M9 0 19 0 0 29Z" fill="#00ad9e"/>
        <path d="M0 29-8 0-19 0Z" fill="#027678"/>
        <path d="M-8 0 0-17 9 0 0 17Z" fill="url(#jewel)"/>
        <path d="M-11-21 -9-14 -2-12 -9-10 -11-3 -12-10 -19-12 -12-14Z" fill="#ffffeb"/>
      </g>
    </g>`;
  }
  const chalice = `
    <defs>
      ${gradient('well','36180e b86e24 6e3415 30150e 9d5118 e6a544 6f3415')}
      <radialGradient id="depth" cx=".5" cy=".85" r=".65">
        ${stops('188b88 0e656a 0c363d 10212a 1c161a')}
      </radialGradient>
      ${gradient('shade','551d08 6b2b0d a35717',90)}
    </defs>
    <path fill="url(#gold)" stroke-width="3" d="M-92 267V277C-87 302 87 302 92 277V267Z"/>
    <ellipse cy="267" rx="92" ry="23" fill="url(#metal)"/>
    <path d="M-87 273C-61 293 62 293 87 273" fill="none" stroke="#fff2a5" stroke-width="3"/>
    <path d="M-82 265C-77 285 77 285 82 265Q82 256 61 251C38 243 15 231 15 201V151H-15V201C-15 231-38 243-61 251Q-82 256-82 265Z"
      fill="url(#gold)"/>
    <path fill="url(#shade)" d="M-14 199Q0 205 14 199V210Q0 218-14 210Z"/>
    ${pair(`<path d="M-18 223Q-25 251-64 269C-41 269-36 260-30 254Q-25 250-22 256Q-13 250-18 223Z" fill="#a25117" stroke="#7d3b14"/>
      <path d="M-63 269Q-28 250-19 225M-80 264Q-68 250-44 249" fill="none" stroke="#ffe58d" stroke-width="3"/>
      <path d="M-81 267Q-51 279-11 275" fill="none" stroke="#72340d" />
      <path d="M-78 265Q-69 269-58 270" fill="none" stroke="#fff3af"/>`)}
    ${gem(262,.44)}
    <path d="M-19 225Q0 231 19 225Q25 229 20 234Q0 241-20 234Q-25 229-19 225Z" fill="url(#rim)"/>
    <path d="M-15 171L-32 193-15 207Q0 212 15 207L32 193 15 171Z" fill="url(#metal)"/>
    ${pair(`<path d="M-21 183Q-32 187-33 193C-30 200-25 202-16 203L-4 193Z" fill="url(#bevel)"/>`)}
    ${gem(193,.45)}
    <path d="M-20 175Q0 181 20 175Q25 179 19 183Q0 189-19 183Q-25 179-20 175Z" fill="url(#rim)"/>
    <path d="M-50 145Q-20 157-20 173Q0 183 20 173Q20 157 50 145Z" fill="url(#gold)"/>
    <path d="M-122 44C-121 103-83 154-20 166Q0 170 20 166C83 154 121 103 122 44Z" fill="url(#gold)" stroke-width="3"/>
    <path d="M-118 57C-78 86 78 86 118 57L115 76C77 106-77 106-115 76Z" fill="url(#well)"/>
    <path d="M-116 73C-76 104 76 104 116 73" fill="none" stroke="#ffda7d" stroke-width="3"/>
    ${pair(`<path d="M-115 79C-90 99-63 95-36 101Q-56 107-56 122C-61 113-76 107-91 108Q-106 100-115 79Z" fill="#793714" stroke-width="1"/>
      <path d="M-102 91Q-84 97-76 100Q-94 106-102 91Z" fill="#f6b740" stroke="none"/>
      <path d="M-87 111Q-64 109-55 133Q-14 123-25 156Q-65 146-87 111Z" fill="#773313" stroke-width="1"/>
      <path d="M-117 77Q-112 109-73 126C-98 119-112 111-124 98Q-111 130-54 145L-28 153Q-45 118-74 118Q-56 125-54 133Q-99 113-117 77Z" fill="url(#bevel)" stroke-width="1.6"/>
      <path d="M-122 101Q-96 124-67 129M-96 111Q-83 124-55 134L-58 128" fill="none" stroke="#fff3b4"/>
      <path d="M-28 143C-61 119-45 99-61 96C-81 91-80 112-67 112C-58 112-59 102-64 104C-61 106-65 109-68 106C-73 100-62 98-59 106C-55 117-48 134-28 143Z" fill="url(#metal)" stroke-width="1.25"/>
      <path d="M-72 98Q-61 91-55 103M-49 114Q-43 133-31 139" fill="none" stroke="#fff8c8" stroke-width="2"/>
      <path d="M-50 140Q-37 148-5 156L-14 163Q-39 157-50 140Z" fill="url(#bevel)"/>
      <path d="M-58 69-48 82-60 90-69 77Z" fill="url(#bevel)"/>
      <path d="M-58 73-53 81-60 86-65 78Z" fill="url(#jewel)" stroke-width="1"/>
      <path d="M-23 115Q-32 103-45 99L-34 99-39 89Q-19 94-19 111Z" fill="url(#bevel)"/>`)}
    <path d="M-130 39V48C-130 92 130 92 130 48V39Z" fill="url(#metal)" stroke-width="3"/>
    <ellipse cy="39" rx="130" ry="34" fill="url(#metal)" stroke-width="3"/>
    <ellipse cy="39" rx="124" ry="30" fill="none" stroke="#ffeda1" stroke-width="3"/>
    <ellipse cy="39" rx="118" ry="27" fill="url(#well)"/>
    <path d="M-113 46C-91 14 91 14 113 46C101 72-101 72-113 46Z" fill="url(#depth)" stroke-width="1.4"/>
    <path d="M-103 50C-75 68 75 68 103 50" stroke="#48b8b1" fill="none" stroke-width="1.5"/>
    <path d="M-117 48Q-84 73-10 69M-91 65Q-65 74-29 74" fill="none" stroke="#fff9cb" stroke-width="3"/>
    <path d="M-33 118Q-13 91 0 74Q13 91 33 118Q16 143 0 165Q-16 143-33 118Z" fill="url(#metal)"/>
    ${gem(118,1.04)}
    <path d="M-65 52L-63 63L-48 65L-63 67L-66 79L-67 67L-82 64L-67 63Z" stroke="none" fill="#fffee2"/>`;

  const sword = `
    <defs>
      ${gradient('steel','455574 c4e2ef f5fbfb b7d3e5',78)}
      ${gradient('edge','e6f8ff 8497ae 53728d 89b5ca',83)}
      ${gradient('leather','17101d 213c4b 407175 1c3242 1d1220')}
    </defs>
    <path d="M-28 133L-23 424L0 496L23 424L28 133Z" fill="url(#steel)" stroke="#332732" stroke-width="4"/>
    <path d="M0 148L26 136 21.5 424 0 493Z" stroke="none" fill="url(#edge)"/>
    <path d="M-26 145L-22 424L0 491L-16 423L-19 147Z" stroke="none" fill="#fffdea"/>
    <path d="M26 145L22 424L0 491L16 423L19 148Z" stroke="none" fill="#d7f0f3"/>
    <path d="M0 185L-5 201 0 406 5 201Z" fill="#35516e" stroke="#243349" stroke-width="1"/>
    <path d="M0 185L-5 201 0 406" fill="none" stroke="#fbfbef" stroke-width="1.5"/>
    <path d="M-21 146L0 193 21 146Z" fill="url(#bevel)"/>
    <path d="M-12 39V112H12V39Z" fill="url(#leather)" stroke-width="3"/>
    ${Array.from({length:5},(_,i)=>`<path d="M-12 ${46+i*12}l24 9" stroke-width="4" stroke="#121c25"/><path d="M-12 ${45+i*12}l24 9" stroke-width="2" stroke="#d99c46"/>`).join('')}
    <rect x="-18" y="32" width="36" height="14" rx="4" fill="url(#metal)" stroke-width="3"/>
    <circle cy="23" r="20" fill="url(#bevel)" stroke-width="3"/>
    ${gem(23,.49)}
    <rect x="-17" y="105" width="34" height="14" rx="4" fill="url(#metal)" stroke-width="3"/>
    ${pair(`<path d="M-11 118C-33 116-53 99-66 82Q-69 105-53 119L-66 114Q-64 133-46 137L-57 139Q-47 155-18 150L-5 138Z"
        fill="url(#bevel)" stroke-width="3"/>
      <path d="M-62 95Q-55 120-20 128Q-45 128-60 121Q-46 140-19 134L-28 143Q-39 146-49 141"
        fill="none" stroke="#6e3218" stroke-width="3"/>
      <path d="M-65 87Q-42 117-15 119M-63 117Q-49 128-31 128M-54 139L-40 139" fill="none" stroke="#fffad1" stroke-width="2.5"/>
      <path d="M-36 150Q-20 154-13 170L-17 148Z" fill="url(#gold)"/>`)}
    ${gem(137,1)}
    <path d="M-14 278L-13 300L-4 307L-13 310L-16 330L-17 310L-29 305L-17 303Z" stroke="none" fill="#ffffee"/>`;
  return {
    get cup() { return svg(270, 300, chalice); },
    get sword() { return svg(140, 500, sword); }
  };
})();
