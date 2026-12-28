// All positions are percentages of the original 1672 × 941 council paintings.
window.Seating = (() => {
  const small = [
    ['เอลดัน', [20.45, 69.2], [10, 35], '2.9% 27%'],
    ['เวสเปอร์', [30.38, 49.5], [26, 24], '21% 12%'],
    ['ออเรเลีย', [50.18, 48.67], [50, 21], '50% 9%'],
    ['ลีอา', [72.73, 49.5], [73, 24], '78% 12%'],
    ['ไอรา', [79.43, 69.2], [91, 34], '98% 27%'],
  ];

  // Original ten-player illustration, with all ten seats occupied.
  const large = [
    ['เอลดัน', [23.03, 46.23], [17.5, 25], 9],
    ['ลีอา', [32.78, 43.78], [30.7, 24.5], 10],
    ['โรแวน', [43.96, 42.51], [42.5, 21.75], 12],
    ['ออเรเลีย', [56.4, 42.83], [56.4, 21.5], 11],
    ['เวสเปอร์', [67.64, 44.21], [70.1, 24.5], 12],
    ['ไอรา', [77.63, 47.18], [82.3, 26.5], 11],
    ['โอเรน', [78.95, 61.74], [89.9, 43.7], 12],
    ['เนวา', [78.17, 76.51], [92.1, 65.5], 13],
    ['มอสส์', [20.51, 76.41], [12, 69.5], 13],
    ['บราม', [20.45, 61.74], [9.6, 40.5], 11],
  ];

  // Source rectangles [left, top, width, height], face centre and portrait
  // size in pixels in each transparent atlas. No inactive seat is drawn.
  const sheets = { court: [1254, 1254], chairs: [1199, 1312] };
  const actors = {
    lea: ['ลีอา', 'court', [18, 0, 392, 406], [230, 126], 206],
    rowan: ['โรแวน', 'court', [420, 0, 410, 406], [628, 124], 243],
    aurelia: ['ออเรเลีย', 'court', [848, 0, 392, 406], [1044, 120], 225],
    vesper: ['เวสเปอร์', 'court', [18, 411, 392, 410], [215, 565], 264],
    oren: ['โอเรน', 'court', [420, 411, 410, 410], [625, 544], 240],
    eldan: ['เอลดัน', 'chairs', [0, 0, 565, 622], [247, 143], 237],
    ira: ['ไอรา', 'chairs', [634, 0, 565, 622], [943, 154], 260],
    bram: ['บราม', 'chairs', [0, 640, 565, 650], [251, 782], 240],
    neva: ['เนวา', 'chairs', [634, 640, 565, 650], [1009, 806], 306],
  };
  function atlasStyle(sheet, [x, y, w, h]) {
    const [sw, sh] = sheets[sheet];
    return (
      'background-size:' +
      (sw / w) * 100 +
      '% ' +
      (sh / h) * 100 +
      '%;background-position:' +
      (x / (sw - w)) * 100 +
      '% ' +
      (y / (sh - h)) * 100 +
      '%;'
    );
  }
  function layered(n) {
    const rows = [];
    function place(key, x, base, width, anchor, side, flank = false) {
      const [name, sheet, rect, [fx, fy], diameter] = actors[key];
      const [sx, sy, w, h] = rect;
      const height = (((width * h) / w) * 1672) / 941;
      const left = x - width / 2,
        top = base - height;
      const head = [left + (width * (fx - sx)) / w, top + (height * (fy - sy)) / h];
      const portrait = atlasStyle(sheet, [fx - diameter / 2, fy - diameter / 2, diameter, diameter]);
      const style =
        'left:' +
        left +
        '%;top:' +
        top +
        '%;width:' +
        width +
        '%;height:' +
        height +
        '%;' +
        atlasStyle(sheet, rect);
      rows.push({ key, name, head, anchor, portrait, sheet, style, side, flank });
    }
    // Clockwise from the player. The rear seats follow the far edge of
    // the tabletop. At eight players the two knights sit farther back.
    const crowded = n >= 8;
    const end = (left) => {
      const side = left ? 'left' : 'right';
      if (crowded) {
        place(left ? 'eldan' : 'ira', left ? 8 : 92, 65, 22.5, [left ? 11 : 89, 55], side, true);
      } else {
        place(left ? 'eldan' : 'ira', left ? 10.2 : 89.8, 104, 35, [left ? 23 : 77, 81], side);
      }
    };
    end(true);
    const back =
      n === 5 ? ['lea', 'aurelia', 'vesper'] :
      n === 10 ? ['lea', 'rowan', 'aurelia', 'vesper', 'oren', 'lea'] :
      n % 2 ? ['lea', 'rowan', 'aurelia', 'vesper', 'oren'] : ['lea', 'rowan', 'aurelia', 'vesper'];
    back.forEach((key, i) => {
      const five = back.length === 5;
      const offset = i - (back.length - 1) / 2;
      const x = 50 + offset * (n === 10 ? 12.1 : five ? 14.3 : n === 5 ? 24 : 17.9);
      const base = 43 + 5.5 * ((x - 50) / 30) ** 2;
      place(key, x, base, n === 10 ? 15.5 : five ? 17 : 19.3,
        [50 + offset * (n === 10 ? 11.7 : five ? 13.55 : n === 5 ? 23 : 16.8), base + 4.3]);
    });
    end(false);
    if (crowded) {
      place('neva', 90.5, 108, 26, [77, 85], 'right');
      place('bram', 9.5, 108, 26, [23, 85], 'left');
    }
    return {
      names: rows.map((row) => row.name),
      anchors: rows.map((row) => row.anchor),
      heads: rows.map((row) => row.head),
      portraits: rows.map((row) => row.portrait),
      actors: rows,
    };
  }

  function portrait([, , [x, y], width]) {
    if (typeof width === 'string') return 'background-size:630% auto;background-position:' + width;
    // background-position is relative to the available travel of the image,
    // not the full width/height. Center a square crop on the painted face.
    const height = (width * 1672) / 941;
    const offset = (center, span) => (((center - span / 2) * 100) / (100 - span)).toFixed(2) + '%';
    return (
      'background-size:' +
      (10000 / width).toFixed(2) +
      '% auto;background-position:' +
      offset(x, width) +
      ' ' +
      offset(y, height)
    );
  }

  function layout(n) {
    if (!Number.isInteger(n) || n < 5 || n > 10) throw new RangeError('Expected 5 to 10 seats');
    if (n > 5 && n < 10) return layered(n);
    const seats = n === 5 ? small : large;
    return {
      names: seats.map((row) => row[0]),
      anchors: seats.map((row) => [...row[1]]),
      heads: seats.map((row) => [...row[2]]),
      portraits: seats.map(portrait),
      actors: [],
    };
  }
  return { layout, layered };
})();
