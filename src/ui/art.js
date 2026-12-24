// Small pixel illustrations for the how-to cards. 96x54, drawn in code, scaled nearest.
const C = {
  p: '#efe6d4',
  d: '#cfc3ab',
  k: '#15130f',
  g: '#2a241c',
  o: '#ff7a14',
  y: '#ffc14a',
  b: '#8cc4ea',
  n: '#34486e',
  r: '#ff5140',
  w: '#a8784a',
  v: '#7a5232',
  s: '#8f98a3',
  q: '#5b636e',
  e: '#6f8a3e',
  c: '#a4573d',
  t: '#7f3f2c',
};
const person = (R, x, y, a, h, gun = 1) => {
  R(x + 2, y, 5, 5, h);
  R(x + 3, y + 2, 4, 1, C.k);
  R(x + 1, y + 5, 7, 9, a);
  R(x + 2, y + 14, 2, 7, a);
  R(x + 5, y + 14, 2, 7, a);
  R(x + 1, y + 20, 3, 1, C.k);
  R(x + 5, y + 20, 3, 1, C.k);
  if (gun) {
    R(x + (gun > 0 ? 6 : -7), y + 8, 10, 2, C.k);
    R(x + (gun > 0 ? 15 : -9), y + 8, 3, 1, C.q);
  }
};
const wall = (R, x, y, w, h) => {
    R(x, y, w, h, C.p);
    for (let i = 0; i < w; i += 7) R(x + i, y + ((i * 13) % h), 2, 1, C.d);
    R(x, y + h - 2, w, 2, C.d);
  },
  hole = (R, x, y, r, c) => {
    for (let j = -r; j <= r; j++) {
      const k = Math.round(Math.sqrt(r * r - j * j) + ((j * 7 + 3) % 3) * 0.6);
      R(x - k - 1, y + j, k * 2 + 3, 1, C.w);
      R(x - k, y + j, k * 2 + 1, 1, c);
    }
  };
const A = {
  soft(R) {
    R(0, 0, 96, 54, '#3c4a63');
    R(0, 45, 96, 9, C.v);
    wall(R, 44, 4, 8, 41);
    hole(R, 48, 24, 5, '#3c4a63');
    hole(R, 48, 12, 2, '#3c4a63');
    hole(R, 48, 36, 2, '#3c4a63');
    person(R, 8, 24, C.n, C.s);
    person(R, 78, 24, '#7a7a3c', C.w, -1);
    for (let i = 0; i < 6; i++) R(28 + i * 8, (32 - i * 1.6) | 0, 5, 1, C.y);
    R(25, 31, 3, 3, C.y);
    for (const [x, y] of [
      [56, 20],
      [59, 28],
      [40, 30],
      [54, 36],
      [62, 24],
      [38, 20],
    ])
      R(x, y, 2, 2, C.p);
  },
  drone(R) {
    R(0, 0, 96, 54, '#1c2622');
    R(0, 40, 96, 14, '#33291f');
    wall(R, 60, 2, 36, 38);
    R(68, 14, 14, 26, C.v);
    R(70, 16, 10, 24, '#141a18');
    person(R, 71, 19, '#a8442e', C.w, 0);
    for (let i = 0; i < 26; i++) {
      const h = (i * 0.55) | 0;
      R((30 + i * 1.4) | 0, 42 - h, 1, (h * 1.4 + 2) | 0, 'rgba(140,196,234,.32)');
    }
    R(12, 41, 12, 5, C.s);
    R(15, 38, 5, 3, C.q);
    R(18, 39, 3, 1, C.o);
    R(10, 40, 3, 8, C.k);
    R(23, 40, 3, 8, C.k);
    R(16, 30, 1, 8, C.s);
    R(15, 29, 3, 1, C.o);
    R(67, 14, 1, 5, C.r);
    R(67, 14, 5, 1, C.r);
    R(83, 14, 1, 5, C.r);
    R(79, 14, 5, 1, C.r);
    R(67, 38, 5, 1, C.r);
    R(79, 38, 5, 1, C.r);
  },
  // a beam finds a man in a dark room, the laser is already on him
  light(R) {
    R(0, 0, 96, 54, '#10131b');
    R(0, 45, 96, 9, '#1a1712');
    for (let i = 0; i < 46; i++) R(32 + i, (32 - i * 0.42) | 0, 1, (1 + i * 0.84) | 0, `rgba(255,240,205,${(0.42 - i * 0.004).toFixed(3)})`);
    R(78, 13, 14, 39, 'rgba(255,240,205,.5)');
    person(R, 12, 24, '#1f2a44', C.q);
    person(R, 80, 24, '#a8442e', C.w, -1);
    for (let i = 0; i < 24; i++) R(33 + i * 2, 33, 1, 1, C.r);
    R(83, 32, 2, 2, C.r);
    R(30, 32, 2, 2, C.y);
  },
  // Red stacked on a closed door, one man holding the corner behind them
  squad(R) {
    R(0, 0, 96, 54, '#40352a');
    R(0, 45, 96, 9, C.v);
    wall(R, 0, 4, 96, 41);
    R(56, 11, 20, 34, C.v);
    R(58, 13, 16, 32, C.w);
    R(60, 16, 12, 10, C.v);
    R(60, 29, 12, 13, C.v);
    R(70, 28, 2, 2, C.y);
    person(R, 45, 24, C.n, C.s);
    person(R, 32, 24, C.n, C.s);
    person(R, 6, 24, C.n, C.s, -1);
    for (const x of [35, 48]) R(x, 17, 4, 4, C.r);
    R(9, 17, 4, 4, C.b);
    // "go"
    for (let i = 0; i < 5; i++) {
      R(80 + i, 24 + i, 3, 1, C.o);
      R(80 + i, 33 - i, 3, 1, C.o);
      R(86 + i, 24 + i, 3, 1, C.o);
      R(86 + i, 33 - i, 3, 1, C.o);
    }
  },
  // the first 20 seconds: waiting behind the mark, clock running
  start(R) {
    R(0, 0, 96, 54, '#8a6a7a');
    R(0, 0, 96, 12, '#4c4a6e');
    R(0, 36, 96, 18, C.e);
    R(58, 8, 34, 29, C.c);
    for (let y = 10; y < 37; y += 4) R(58, y, 34, 1, C.t);
    R(55, 5, 40, 4, C.k);
    R(70, 20, 9, 17, C.v);
    for (const x of [61, 83]) R(x, 16, 6, 7, C.y);
    for (const y of [17, 20]) R(82, y, 8, 2, C.w);
    for (let i = 0; i < 9; i++) R(40 - ((i * i) >> 2) + (i > 4 ? (i - 4) * 3 : 0), 38 + i * 2, 4, 1, C.o);
    person(R, 24, 22, C.n, C.s, 0);
    R(31, 31, 6, 2, C.k);
    R(35, 32, 2, 7, C.k);
    person(R, 8, 24, C.n, C.s, 0);
    R(15, 33, 6, 2, C.k);
    R(19, 34, 2, 6, C.k);
    R(38, 3, 20, 11, C.p);
    for (const [x, y, w, h] of [
      [41, 5, 5, 1],
      [45, 5, 1, 4],
      [41, 8, 5, 1],
      [41, 8, 1, 4],
      [41, 11, 5, 1],
      [49, 5, 1, 7],
      [53, 5, 1, 7],
      [49, 5, 5, 1],
      [49, 11, 5, 1],
    ])
      R(x, y, w, h, C.k);
  },
  // through the glass: the house in grey, somebody in it in red
  tablet(R) {
    R(0, 0, 96, 54, '#6d7f96');
    R(0, 40, 96, 14, C.e);
    R(14, 10, 68, 30, C.p);
    for (const x of [20, 66]) R(x, 14, 10, 10, C.w);
    R(20, 4, 56, 46, C.k);
    for (const [x, y] of [
      [18, 2],
      [70, 2],
      [18, 44],
      [70, 44],
    ])
      R(x, y, 8, 8, C.o);
    R(24, 9, 48, 36, '#14202a');
    for (const [x, y, w, h] of [
      [28, 20, 40, 1],
      [28, 20, 1, 20],
      [67, 20, 1, 20],
      [48, 13, 1, 1],
      [33, 25, 8, 1],
      [33, 33, 8, 1],
      [33, 25, 1, 9],
      [40, 25, 1, 9],
      [24, 40, 48, 1],
    ])
      R(x, y, w, h, '#5f7f92');
    for (let i = 0; i < 20; i++) {
      R(28 + i, 20 - ((i * 0.45) | 0), 1, 1, '#5f7f92');
      R(67 - i, 20 - ((i * 0.45) | 0), 1, 1, '#5f7f92');
    }
    for (const [x, y, w, h, c] of [
      [50, 23, 9, 17, '#4a1512'],
      [52, 25, 5, 13, '#8e2219'],
      [53, 27, 3, 8, C.r],
      [32, 31, 6, 9, '#3a1412'],
    ])
      R(x, y, w, h, c);
    R(10, 24, 10, 16, C.n);
    R(76, 24, 10, 16, C.n);
    R(15, 22, 6, 12, C.k);
    R(75, 22, 6, 12, C.k);
  },
  breach(R) {
    R(0, 0, 96, 54, '#6a4a5a');
    R(0, 45, 96, 9, C.e);
    for (let y = 2; y < 45; y += 4)
      for (let x = 34 + ((y >> 2) % 2) * 5 - 5; x < 96; x += 10) {
        if (x + 9 < 34) continue;
        R(Math.max(34, x), y, Math.min(9, x + 9 - 34), 3, (x + y) % 3 ? C.c : C.t);
      }
    R(54, 10, 22, 35, '#241a14');
    for (const [x, y, w, h, c] of [
      [50, 12, 8, 20, C.o],
      [58, 6, 12, 8, C.y],
      [72, 14, 8, 22, C.o],
      [56, 30, 18, 12, C.y],
      [61, 18, 9, 12, '#fff3cf'],
    ])
      R(x, y, w, h, c);
    for (const [x, y] of [
      [44, 8],
      [40, 20],
      [46, 34],
      [84, 10],
      [88, 26],
      [82, 38],
      [36, 30],
    ])
      R(x, y, 3, 2, C.c);
    person(R, 8, 24, C.n, C.s, 0);
    R(16, 32, 4, 3, C.k);
    R(17, 30, 1, 2, C.o);
  },
  fortify(R) {
    R(0, 0, 96, 54, '#40352a');
    R(0, 45, 96, 9, C.v);
    wall(R, 4, 4, 88, 41);
    R(12, 8, 26, 37, C.s);
    for (let y = 11; y < 44; y += 6) R(14, y, 22, 1, C.q);
    for (const x of [13, 36]) for (let y = 9; y < 44; y += 7) R(x, y, 1, 1, C.k);
    R(56, 12, 20, 33, '#1d1712');
    for (const y of [15, 24, 33]) {
      R(53, y, 26, 5, C.w);
      R(53, y + 4, 26, 1, C.v);
      R(55, y + 2, 1, 1, C.k);
      R(76, y + 2, 1, 1, C.k);
    }
    person(R, 41, 24, '#a8442e', C.w, 0);
    R(48, 28, 6, 2, C.v);
    R(53, 26, 3, 5, C.s);
  },
  plant(R) {
    R(0, 0, 96, 54, '#33404a');
    R(0, 40, 96, 14, C.v);
    wall(R, 0, 0, 96, 22);
    R(0, 22, 96, 18, C.d);
    R(34, 20, 30, 22, C.s);
    R(34, 38, 30, 4, C.q);
    R(38, 24, 16, 9, C.k);
    for (const [x, n] of [
      [40, 1],
      [43, 0],
      [48, 1],
      [51, 1],
    ]) {
      R(x, 26, 2, 5, C.o);
      if (n) R(x, 28, 1, 1, C.k);
    }
    R(46, 27, 1, 1, C.o);
    R(46, 29, 1, 1, C.o);
    R(57, 24, 4, 3, C.r);
    R(57, 29, 4, 3, C.q);
    R(38, 14, 2, 6, C.o);
    R(38, 13, 18, 2, C.o);
    R(55, 13, 2, 7, C.o);
    person(R, 10, 20, C.n, C.s, 0);
    R(18, 30, 14, 2, C.n);
    for (const r of [12, 18, 24]) {
      R(70 + r / 2, 30 - r / 2, 1, r, 'rgba(255,122,20,.6)');
    }
  },
  thumbs(R) {
    R(0, 0, 96, 54, '#2a241c');
    R(8, 6, 80, 42, C.k);
    R(11, 9, 74, 36, '#5d6b46');
    R(11, 9, 74, 14, '#8a6a7a');
    R(34, 14, 30, 20, C.c);
    R(40, 18, 6, 7, C.p);
    R(52, 18, 6, 16, '#241a14');
    for (let j = -7; j <= 7; j++) {
      const k = Math.sqrt(49 - j * j) | 0;
      R(23 - k, 34 + j, k * 2 + 1, 1, 'rgba(239,230,212,.35)');
    }
    R(20, 28, 6, 6, C.p);
    for (let j = -5; j <= 5; j++) {
      const k = Math.sqrt(25 - j * j) | 0;
      R(72 - k, 34 + j, k * 2 + 1, 1, C.o);
    }
    for (const [x, y] of [
      [80, 24],
      [80, 38],
      [62, 38],
      [63, 28],
    ])
      R(x, y, 4, 4, C.p);
    R(12, 36, 10, 18, '#d8a27c');
    R(20, 32, 6, 6, '#d8a27c');
    R(74, 38, 10, 16, '#d8a27c');
    R(70, 34, 7, 6, '#d8a27c');
    R(47, 23, 1, 7, C.p);
    R(44, 26, 7, 1, C.p);
  },
};
export function art(name) {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 54;
  c.className = 'art';
  const g = c.getContext('2d');
  A[name]((x, y, w, h, col) => {
    g.fillStyle = col;
    g.fillRect(x | 0, y | 0, w | 0, h | 0);
  });
  return c;
}

// Chief Abel Strand, 40x40. `talk` opens his mouth
export function chiefFace(cv, talk) {
  cv.width = cv.height = 40;
  const g = cv.getContext('2d'),
    R = (x, y, w, h, c) => {
      g.fillStyle = c;
      g.fillRect(x, y, w, h);
    };
  const sk = '#c98d68',
    sh = '#a26b4c',
    hi = '#dea882',
    gr = '#c9c1b0',
    gd = '#8f887a',
    cap = '#33445f',
    cd = '#222e44';
  // the back of a van: racks, a lamp, a map
  R(0, 0, 40, 40, '#4a4a3a');
  R(0, 0, 40, 3, '#2c2c24');
  R(1, 5, 9, 13, '#d9cdb3');
  R(2, 7, 5, 1, '#8c7f66');
  R(3, 9, 6, 1, '#8c7f66');
  R(5, 7, 1, 8, '#c05a3a');
  R(32, 4, 8, 18, '#2c2c24');
  for (const y of [6, 10, 14, 18]) R(33, y, 6, 2, '#5c6455');
  R(34, 6, 1, 1, '#9fd05a');
  R(36, 10, 1, 1, '#ff7a14');
  // coat and collar
  R(4, 33, 32, 7, cap);
  R(7, 31, 26, 3, cap);
  R(4, 33, 1, 7, cd);
  R(35, 33, 1, 7, cd);
  R(16, 32, 8, 8, '#e9dfc8');
  R(19, 33, 2, 7, '#5b2f26');
  R(13, 31, 4, 6, cd);
  R(23, 31, 4, 6, cd);
  R(8, 36, 4, 2, '#e0b23c');
  // neck, head
  R(15, 27, 10, 6, sh);
  R(11, 10, 18, 18, sk);
  R(12, 28, 16, 2, sk);
  R(14, 30, 12, 1, sh);
  R(11, 10, 2, 17, sh);
  R(25, 13, 3, 10, hi);
  R(9, 17, 2, 6, sh);
  R(29, 17, 2, 6, sk);
  // grey at the temples
  R(10, 12, 2, 6, gr);
  R(28, 12, 2, 6, gr);
  R(10, 17, 1, 2, gd);
  R(29, 17, 1, 2, gd);
  // cap
  R(10, 4, 20, 7, cap);
  R(12, 2, 16, 3, cap);
  R(12, 2, 16, 1, '#4c6186');
  R(8, 10, 24, 2, cd);
  R(10, 12, 20, 1, '#1a2334');
  R(18, 5, 4, 4, '#ff7a14');
  R(19, 6, 2, 2, '#f2ead9');
  // tired eyes under heavy brows
  R(13, 15, 5, 2, gd);
  R(22, 15, 5, 2, gd);
  R(14, 17, 4, 2, '#f0e6d2');
  R(22, 17, 4, 2, '#f0e6d2');
  R(16, 17, 2, 2, '#2c3a30');
  R(23, 17, 2, 2, '#2c3a30');
  R(14, 17, 4, 1, sh);
  R(22, 17, 4, 1, sh);
  R(14, 20, 4, 1, sh);
  R(22, 20, 4, 1, sh);
  // nose, moustache, mouth
  R(19, 17, 3, 5, hi);
  R(19, 21, 3, 1, sh);
  R(14, 23, 12, 2, gr);
  R(13, 24, 3, 2, gr);
  R(24, 24, 3, 2, gr);
  R(14, 24, 12, 1, gd);
  R(17, 25, 6, talk ? 3 : 1, talk ? '#4a1f1a' : '#7d4a38');
  if (talk) R(18, 25, 4, 1, '#efe6d5');
  // headset
  R(30, 15, 3, 9, '#17150f');
  R(31, 17, 1, 5, '#5b636e');
  R(29, 24, 2, 1, '#17150f');
  R(26, 26, 4, 1, '#17150f');
  R(24, 25, 3, 3, '#17150f');
}
