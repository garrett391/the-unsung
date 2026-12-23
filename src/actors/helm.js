import { at, bell, curves, edged, even, fine, form, lerp, oval, PI, several, sm, TURN } from './form.js';

// The closed helm (Dec 2026, the graphics audit): the captain's before he is one, and anybody's whose face is not seen. One shape beaten
// out of steel, drawn forward to a keel down the face and in under a chin, with a slit for the eyes, a band round the brow, a bar down the
// face, a comb over the crown, breaths in the cheeks and lames down the nape. Metres from the neck's joint. Its colours: the steel, what it
// is trimmed with, the dark in the slit (or what looks out of it), and the bare metal where its paint is worn through.
// (Owner, 23 Dec 2026, of the captain from the side: a mushroom's head on a stalk; then "almost bird like". What made a bird of him: a short
// bar that stood out as a beak, no chin, a crest that stood out over his brow, and a slit that was a small box at the front of his face.)
const [W, F, B] = curves([
  // (half its width, how far it comes forward and goes back; by height)
  // (it comes straight down to a chin, and hardly draws in at the neck)
  [-0.03, 0.109, 0.136, 0.123],
  [-0.012, 0.1035, 0.137, 0.117],
  [0.012, 0.1025, 0.139, 0.1175],
  [0.036, 0.104, 0.1425, 0.1215],
  [0.06, 0.106, 0.1455, 0.126],
  [0.1, 0.109, 0.1475, 0.132],
  [0.15, 0.1115, 0.1445, 0.137],
  [0.2, 0.111, 0.1375, 0.1425],
  [0.245, 0.109, 0.129, 0.143],
  [0.278, 0.1015, 0.1175, 0.1335],
  [0.304, 0.0855, 0.0985, 0.1125],
  [0.323, 0.064, 0.0735, 0.0835],
  [0.337, 0.038, 0.044, 0.05],
  [0.3445, 0.003, 0.003, 0.003],
]);
const SLIT = [0.1525, 0.1805, 1.2]; // (from, to; and how far round to each side)
export const helmR = (a, y, h = 0) => {
  const keel = 0.0105 * Math.exp(-Math.abs(a) / 0.14) * sm(0.24, 0.17, y) * sm(-0.03, 0.03, y);
  return oval(a, W(y) + h, F(y) + h, B(y) + h, 2.2) + keel;
};
const on = (a, y, h = 0) => {
  const r = helmR(a, y, h);
  return [Math.sin(a) * r, y, Math.cos(a) * r];
};
const SLIT_AT = (SLIT[0] + SLIT[1]) / 2;
// where his face ends below, to a chin before and up to his ears; and what comes down inside of it round his neck
const jaw = (s) => lerp(0.004, 0.066, sm(0.25, 1.5, s) ** 1.3);
const inside = (a, y) => {
  const s = Math.abs(a);
  return lerp(oval(a, W(y), lerp(0.109, 0.118, sm(0.004, -0.024, y)), B(y), 2.2), helmR(a, y), sm(1.15, 1.6, s));
};
const ROWS = [
  // (height, off it, shade; `s`: in the slit; then `n`: round his neck, from its rim up to his jaw, or `f`: his face, from the jaw to the slit;
  // and the band along his jaw)
  [0.02, -0.032, 0.2], // (up inside of its rim, or with his head thrown back one looks out through it)
  [-0.0255, -0.006, 0.4],
  [-0.03, 0.001, 0.9],
  [-0.028, 0.0045, 1.15],
  [-0.022, 0.0038, 1.05],
  [-0.017, 0.0002, 0.7],
  [0.5, 0, 0.7, 0, 'n'],
  [1, 0, 0.45, 0, 'n'],
  [0, 0.0002, 0.6, 0, 'f', 1],
  [0.012, 0.0042, 1.12, 0, 'f', 1],
  [0.07, 0.0046, 1.1, 0, 'f', 1],
  [0.085, 0.0008, 0.72, 0, 'f'],
  [0.3, 0, 0.93, 0, 'f'],
  [0.52, 0, 1, 0, 'f'],
  [0.76, 0, 1, 0, 'f'],
  [0.139, 0, 0.98],
  [0.148, 0.0036, 1.14],
  [0.1522, 0.0032, 1.02],
  [0.1528, -0.0065, 1, 1],
  [0.1665, -0.0075, 1, 1],
  [0.1802, -0.0065, 1, 1],
  [0.1808, 0.0042, 0.66],
  [0.1855, 0.0048, 1.1],
  [0.194, 0, 0.84],
  [0.215, 0, 1],
  [0.245, 0, 1],
  [0.27, 0, 1.03],
  [0.293, 0, 1.05],
  [0.313, 0, 1.06],
  [0.329, 0, 1.06],
  [0.34, 0, 1.05],
  [0.3445, 0, 1],
];
const NECK_ROWS = 8; // (the first of them, that lie round his neck)
// round it: close together at the ends of the slit and at the keel
const ROUND = (() => {
  const half = [
      0,
      0.03,
      0.08,
      0.16,
      0.28,
      0.42,
      0.58,
      0.74,
      0.9,
      1.0,
      SLIT[2] - 0.012,
      SLIT[2],
      SLIT[2] + 0.035,
      1.25,
      1.5,
      1.8,
      2.1,
      2.4,
      2.75,
      PI,
    ],
    all = [
      ...half
        .slice(1)
        .map((x) => -x)
        .reverse(),
      ...half,
    ];
  return {
    at: all,
    near: all.map((_, i) => i).filter((i) => [0, 2, 4, 6, 8, 10, 11, 13, 15, 17, 19].includes(Math.abs(i - 19))),
    far: all.map((_, i) => i).filter((i) => [0, 4, 8, 11, 14, 17, 19].includes(Math.abs(i - 19))),
  };
})();
export const helmG = () =>
  form(
    'closed helm',
    ROUND,
    at(
      ROWS.map((_, i) => i),
      [0, 1, 3, 5, 7, 8, 9, 10, 11, 13, 14, 16, 17, 18, 20, 21, 22, 24, 26, 28, 29, 31],
      [2, 7, 8, 10, 11, 16, 17, 18, 20, 21, 25, 28, 31], // (11: without it the gold along his jaw runs up his cheeks)
    ),
    (a, j) => {
      const [y0, h, c, s, part, gold] = ROWS[j],
        side = Math.abs(a),
        cut = side < SLIT[2] - 0.004 ? 1 : 0,
        inSlit = s && cut,
        lip = j >= 16 && j <= 23 ? (side < SLIT[2] + 0.02 ? 1 : 0) : 1,
        band = gold && side < 1.52,
        fade = gold ? sm(1.62, 1.45, side) : 1,
        one = sm(1.15, 1.6, side), // (behind his ears the two are one wall, with no step and no shade between them)
        // (at the nape it is cut higher, for the lames)
        foot = 0.034 * sm(1.6, 2.6, side) - 0.012 * bell(a, 0.5) - 0.014,
        pinch = part ? 0 : sm(0.45, SLIT[2], side) * bell(y0 - SLIT_AT, 0.022), // (the slit: narrower toward his temples, and a little higher)
        y =
          part === 'n'
            ? lerp(-0.017 + foot, jaw(side) + lerp(0.003, -0.002, one), y0)
            : part === 'f'
              ? lerp(jaw(side), 0.139, y0)
              : y0 + foot * sm(0.05, -0.02, y0) - (y0 - SLIT_AT) * 0.42 * pinch + 0.004 * pinch,
        dent = 0.0005 * Math.sin(a * 5 + y * 80) + 0.0004 * Math.sin(a * 11 - y * 60),
        r = inside(a, y) + h;
      return {
        at:
          j < NECK_ROWS
            ? [Math.sin(a) * r, y, Math.cos(a) * r]
            : on(a, y, s && !inSlit ? 0.0002 : h * lip * fade + (inSlit ? 0 : dent)),
        uv: [a * 0.42, y * 3.2],
        a: inSlit ? 2 : band ? 1 : 0,
        b: inSlit ? 2 : band ? 1 : 3,
        c:
          s && !inSlit
            ? 0.98
            : inSlit
              ? 1
              : lerp(1, part ? lerp(c, 0.95, one) : c, lip) * lerp(1, 0.82, sm(0.02, -0.03, y)),
      };
    },
  );
// the inside of it, lined, for one that lies about with no head in it
export const hollowG = () =>
  form(
    'helm hollow',
    even(20, 2, 4),
    at([-0.02, 0.02, 0.08, 0.15, 0.22, 0.28, 0.32, 0.342], 2, 3),
    (u, y) => {
      const a = (u * 2 - 1) * PI,
        h = y + 0.034 * sm(1.6, 2.6, Math.abs(a)) * sm(0.05, -0.02, y),
        r = (y < 0.05 ? inside(a, h) : helmR(a, h)) - 0.0085; // (inside his chin it is no wider than round his neck)
      return {
        at: [Math.sin(a) * r, h, Math.cos(a) * r],
        uv: [a * 0.6, y * 4],
        c: lerp(0.95, 0.25, sm(-0.02, 0.2, y)),
      };
    },
    { down: true },
  );
// the band round the brow, the bar over the nose and the comb, all in what it is trimmed with
export const helmTrimG = () =>
  several('helm trim', () => [
    form(
      'helm band',
      even(36, 2, 3),
      at([0, 0.04, 0.16, 0.5, 0.84, 0.96, 1], [0, 1, 3, 5, 6], [0, 3, 6]),
      (u, v, i, j) => {
        const a = (u - 0.5) * TURN;
        return {
          at: on(a, lerp(0.206, 0.236, v), [-0.002, 0.004, 0.0062, 0.0058, 0.0062, 0.004, -0.002][j]),
          uv: [u * 3, v * 0.1],
          c: [0.4, 0.95, 1.16, 0.94, 1.16, 1, 0.5][j],
        };
      },
    ),
    form(
      'helm nasal',
      at([-1, -0.96, -0.6, 0, 0.6, 0.96, 1], [0, 1, 3, 5, 6], [0, 3, 6]),
      at([0, 0.12, 0.25, 0.4, 0.55, 0.68, 0.76, 0.86, 1], [0, 2, 4, 6, 7, 8], [0, 4, 6, 8]),
      (e, v, i, j) => {
        const y = lerp(0.012, 0.224, v),
          // (down the whole of his face, and flat on it, to the band along his jaw: one that ended half way stood out as a beak)
          w = lerp(0.0078, 0.0105, sm(0.02, 0.15, y)) + 0.0085 * sm(0.185, 0.224, y) - 0.0025 * bell(y - 0.1665, 0.014),
          r = helmR(0, y),
          h = [-0.006, 0.0035, 0.005, 0.0066, 0.005, 0.0035, -0.006][i];
        return {
          at: [e * w, y, r + h - 0.012 * (e * w * 20) ** 2],
          uv: [e * 0.05, y * 3],
          c: [0.4, 0.96, 1.02, 1.18, 1.02, 0.96, 0.4][i],
        };
      },
    ),
    form(
      'helm comb',
      even(22, 2, 3),
      at([-1, -0.8, -0.35, 0, 0.35, 0.8, 1], [0, 1, 3, 5, 6], [0, 3, 6]),
      (u, e, i, j) => {
        // (over the crown: from the band before to the band behind)
        const t = lerp(-1.32, 1.42, u),
          y0 = 0.206,
          up = 0.1385,
          run = t < 0 ? 0.133 : 0.1445,
          z = -Math.sin(t) * run,
          y = y0 + Math.cos(t) * up,
          n = [-Math.sin(t) / run, Math.cos(t) / up],
          l = Math.hypot(...n),
          h = lerp(-0.004, 0.0165 * Math.sin(PI * u) ** 0.55 + 0.001, 1 - Math.abs(e) ** 1.5),
          x = Math.sign(e) * lerp(0.0012, 0.0085, Math.abs(e) ** 1.6) * (e ? 1 : 0);
        return {
          at: [-x, y + (n[1] / l) * h, z + (n[0] / l) * h],
          uv: [u * 1.3, e * 0.1],
          c: lerp(1.2, 0.62, Math.abs(e)),
        };
      },
    ),
  ]);
// the breaths: three slots in each cheek, dark (they lie on the steel, a little proud of it)
export const breathsG = () =>
  several('helm breaths', () =>
    [1, -1].flatMap((s) =>
      [0.24, 0.38, 0.52].map((a0, k) => {
        const g = form(`breath ${s} ${k}`, at([0, 0.5, 1], 2, 2), at([0, 0.12, 0.88, 1], 1, 1), (u, v) => {
          const y = lerp(0.052 + k * 0.004, 0.112 - k * 0.006, v),
            w = 0.022 * (v === 0 || v === 1 ? 0.35 : 1);
          return { at: on(s * a0 + (u - 0.5) * 2 * w, y, 0.0009), a: 2, c: 1 };
        });
        return fine(g, { mid: true });
      }),
    ),
  );
// the lames down the nape, each under the one above
const NAPE = [
  [0.058, -0.004, 0.5],
  [0.052, 0.0052, 1.02],
  [0.02, 0.008, 1],
  [0.012, 0.0108, 1.14],
  [0.009, 0.006, 0.36],
  [0.004, 0.0095, 0.98],
  [-0.026, 0.0165, 1],
  [-0.034, 0.02, 1.14],
  [-0.037, 0.0145, 0.36],
  [-0.042, 0.02, 0.98],
  [-0.068, 0.031, 1],
  [-0.077, 0.036, 1.14, 1],
  [-0.08, 0.036, 1.1, 1],
  [-0.079, 0.028, 0.4, 1],
];
export const napeG = () =>
  form(
    'helm nape',
    edged(0.28, 14, { near: 2, far: 7 }),
    at(
      NAPE.map((_, i) => i),
      [0, 1, 3, 4, 7, 8, 11, 12, 13],
      [0, 3, 7, 12],
    ),
    (u, j) => {
      const [y, h, c, t = 0] = NAPE[j],
        e = u * 2 - 1,
        a = PI + e * 1.42,
        k = Math.abs(e),
        // (on the helm as far down as it goes in to his neck, and out again over his shoulders)
        r = helmR(a, Math.max(y, -0.004)) + (h * 0.62 + 0.35 * Math.max(0, -0.004 - y)) * lerp(1, 0.2, k ** 3) + 0.001,
        edge = bell(k - 0.97, 0.02);
      return {
        at: [Math.sin(a) * r, y + 0.02 * k ** 3, Math.cos(a) * r],
        uv: [e * 0.45, y * 3.4],
        a: t,
        b: 3,
        c: c * lerp(1, 1.12, edge) * lerp(1, 0.8, sm(0.55, 0.9, k)),
      };
    },
    { down: true },
  );
export const helmRivetsG = () =>
  fine(
    several('helm rivets', () =>
      Array.from({ length: 12 }, (_, k) => {
        const a = ((k + 0.5) / 12) * TURN - PI,
          y = 0.221,
          r = helmR(a, y, 0.0062);
        return form('helm rivet ' + k, even(6, 1, 1), at([1, 0.6, 0], 1, 1), (u, v) => {
          const t = u * TURN,
            o = v * 0.0048,
            l = (1 - v * v) * 0.0034;
          return {
            at: [
              Math.sin(a) * (r + l) + Math.cos(a) * Math.cos(t) * o,
              y + Math.sin(t) * o,
              Math.cos(a) * (r + l) - Math.sin(a) * Math.cos(t) * o,
            ],
            a: 1,
            c: v === 1 ? 0.55 : v ? 1.05 : 1.25,
          };
        });
      }),
    ),
  );
// what looks out of the slit: two lights, sunk in the dark of it
export const eyesG = () =>
  several('helm eyes', () =>
    [1, -1].map((s) =>
      form('helm eye ' + s, even(10, 2, 2), at([1, 0.55, 0], [0, 2], [0, 2]), (u, v) => {
        const t = u * TURN,
          x = s * 0.038 + Math.cos(t) * v * 0.0165,
          y = 0.1665 + Math.sin(t) * v * 0.0072 * (1 - 0.35 * s * Math.cos(t)) + s * (x - s * 0.038) * 0.12,
          a = Math.asin(Math.min(1, x / 0.135));
        return { at: [x, y, Math.cos(a) * helmR(a, y, -0.0055) + 0.0012 * (1 - v)], c: lerp(1.2, 0.75, v) };
      }),
    ),
  );
// a horn, at the side of it: out, and then up; his left. Ringed near the root.
export const hornG = () => {
  const path = [
      [0.088, 0.232],
      [0.142, 0.243],
      [0.198, 0.268],
      [0.242, 0.312],
      [0.264, 0.372],
      [0.258, 0.436],
      [0.232, 0.486],
    ],
    n = path.length - 1,
    on_ = (t) => {
      const q = Math.min(n - 1, Math.floor(t * n)),
        f = t * n - q,
        p = (i) => path[Math.max(0, Math.min(n, i))],
        cr = (c) => {
          const [a, b, d, e] = [p(q - 1)[c], p(q)[c], p(q + 1)[c], p(q + 2)[c]];
          return 0.5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - e) * f * f + (3 * b - a - 3 * d + e) * f ** 3);
        };
      return [cr(0), cr(1)];
    };
  return form(
    'horn',
    even(12, 2, 3),
    even(24, 2, 6),
    (u, t) => {
      const a = u * TURN,
        [x, y] = on_(t),
        [x0, y0] = on_(Math.max(0, t - 0.02)),
        [x1, y1] = on_(Math.min(1, t + 0.02)),
        l = Math.hypot(x1 - x0, y1 - y0),
        ring_ = bell(((t * 11) % 1) - 0.5, 0.2) * sm(0.62, 0.3, t),
        r = 0.034 * (1 - t) ** 0.72 * (1 + 0.09 * ring_) + 0.0012,
        out = Math.cos(a) * r;
      return {
        at: [x + ((y1 - y0) / l) * out, y - ((x1 - x0) / l) * out, Math.sin(a) * r * 0.9 - 0.004 - 0.03 * t * t],
        uv: [u * 0.4, t * 1.2],
        c: lerp(0.8, 1.15, t) * lerp(0.72, 1, ring_) * lerp(0.82, 1, 0.5 + 0.5 * Math.sin(a)),
      };
    },
    { down: true },
  );
};
// a crown round it: a band over the brow, with five points before (or none: `bare`, for one that something else stands on)
export const crownG = (bare) =>
  form('crown' + !!bare, even(96, 2, 4), at([0, 1, 2, 3, 4, 5, 6, 7], [0, 1, 3, 4, 5, 7], [0, 1, 5, 7]), (u, j) => {
    const a = (u - 0.5) * TURN;
    let up = 0;
    if (!bare)
      for (let i = -2; i <= 2; i++)
        up = Math.max(up, (i ? 0.062 : 0.092) * Math.max(0, 1 - Math.abs(a - i * 0.5) / 0.2) ** 1.25);
    const top = 0.258 + up,
      y = [0.231, 0.23, 0.2345, 0.241, lerp(0.247, top, 0.5), top, top - 0.001, 0.236][j],
      h = [0.004, 0.0105, 0.0128, 0.0102, 0.0108, 0.0112, 0.0072, 0.005][j],
      // (the points stand straight up, and do not follow the helm in)
      r = Math.max(helmR(a, Math.min(y, 0.262), h), helmR(a, 0.246, h) + 0.12 * Math.max(0, y - 0.258));
    return {
      at: [Math.sin(a) * r, y, Math.cos(a) * r],
      uv: [u * 3, y * 3],
      c: [0.35, 0.8, 1.16, 0.7, 1, 1.12, 0.8, 0.35][j],
    };
  });
