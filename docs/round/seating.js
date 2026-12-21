// All positions are percentages of the original 1672 × 941 council paintings.
window.Seating = (() => {
  const small = [
    ['เอลดัน', [20.45, 69.2], [10, 35], '2.9% 27%'],
    ['เวสเปอร์', [30.38, 49.5], [26, 24], '21% 12%'],
    ['ออเรเลีย', [50.18, 48.67], [50, 21], '50% 9%'],
    ['ลีอา', [72.73, 49.5], [73, 24], '78% 12%'],
    ['ไอรา', [79.43, 69.2], [91, 34], '98% 27%'],
  ];

  // Clockwise from Eldan. The six far seats always participate. Add one
  // person on alternating sides, keeping the gap at the near end of the table.
  const large = [
    ['เอลดัน', [23.03, 46.23], [17.5, 25], 9],
    ['ลีอา', [32.78, 43.78], [30.7, 24.5], 10],
    ['โรแวน', [43.96, 42.51], [42.5, 21.75], 12],
    ['ออเรเลีย', [56.4, 42.83], [56.4, 21.5], 11],
    ['เวสเปอร์', [67.64, 44.21], [70.1, 24.5], 12],
    ['ไอรา', [77.63, 47.18], [82.3, 26.5], 11],
    [
      'โอเรน',
      [78.95, 61.74],
      [89.9, 43.7],
      12,
      7,
      '86% 33%,93% 30%,100% 43%,100% 62%,95% 50%,86% 69%,76% 65%,78% 56%,85% 49%',
    ],
    ['เนวา', [78.17, 76.51], [92.1, 65.5], 13, 9, '96% 49%,100% 57%,100% 100%,74% 100%,76% 74%,86% 69%'],
    ['มอสส์', [20.51, 76.41], [12, 69.5], 13, 10, '0 65%,9% 56%,19% 64%,16% 71%,22% 74%,26% 100%,0 100%'],
    ['บราม', [20.45, 61.74], [9.6, 40.5], 11, 8, '0 44%,7% 31%,13% 33%,15% 47%,24% 61%,19% 64%,9% 56%,0 65%'],
  ];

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
    const seats = n === 5 ? small : large.filter((row) => !row[4] || n >= row[4]);
    return {
      names: seats.map((row) => row[0]),
      anchors: seats.map((row) => [...row[1]]),
      heads: seats.map((row) => [...row[2]]),
      portraits: seats.map(portrait),
      vacant:
        n === 5 ? [] : large.filter((row) => n < row[4]).map((row) => 'clip-path:polygon(' + row[5] + ')'),
    };
  }
  return { layout };
})();
