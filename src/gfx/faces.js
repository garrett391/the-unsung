import { PI, clamp, lerp, rng } from '../core/util.js';
import { angle, beardIn, EYE, hairLine, LID, lidY, lipLine, uvOf, vOf } from '../actors/skull.js';
import { sm } from '../actors/wraps.js';

// The paintings every bare face is drawn with (Dec 2026, the graphics audit; the way of it is the Veiled's, actors/halfface.js). A kind
// of face is painted once, on half a head laid flat (the other half is it turned over), and worn in any skin: what is here is only how
// much lighter or darker, redder or browner, a place is than the skin it lies on (`BASE` leaves it as it is). Where hair grows (brows,
// stubble, the edge of a beard) a second painting, the mask, says how much of the colour there is the hair's.
// Places on the face are in millimetres: x across from the middle, y up (actors/skull.js).
export const FN = 256; // (texels to a layer, each way)
const BASE = 223,
  TAU = PI * 2;

// What makes one kind of face differ from another. `age`: how deep the lines of it are, 0 to 1. `brow`: from x to x, its height at the
// nose, the arch and the end, how thick at the nose and the end, how many hairs. `lash`: how heavy the line of the lashes. `lip`: how
// much redder than the skin, how full. `stub`: shaved some days ago. `beard`: the skin at the edge of one.
const KINDS = {
  lad: {
    seed: 5,
    age: 0,
    brow: [16, 62, 182, 187.5, 181.5, 3.4, 1.4, 190],
    lash: [2.4, 0.85, 1.1, 0.4],
    lip: [0.86, 0.62, 0.62, 0.62, 5.4],
    blush: 0.5,
    freckles: 60,
  },
  man: {
    seed: 11,
    age: 0.36,
    brow: [14, 67, 181.5, 188, 180.5, 4.4, 1.8, 250],
    lash: [2.6, 0.85, 1.3, 0.5],
    lip: [0.8, 0.58, 0.58, 0.55, 5],
    blush: 0.4,
    stub: 0.42,
  },
  beard: {
    seed: 23,
    age: 0.45,
    brow: [13.5, 68, 181, 188, 180, 4.8, 2, 270],
    lash: [2.6, 0.85, 1.3, 0.5],
    lip: [0.8, 0.58, 0.58, 0.55, 5],
    blush: 0.4,
    beard: 1,
  },
  old: {
    seed: 41,
    age: 1,
    brow: [13, 70, 180.5, 188.6, 179, 5.6, 2.6, 330],
    lash: [2.4, 0.8, 1.5, 0.6],
    lip: [0.78, 0.6, 0.6, 0.5, 4.2],
    blush: 0.5,
    beard: 1,
  },
  woman: {
    seed: 61,
    age: 0.04,
    brow: [16.5, 65, 183, 190.5, 183.5, 2.7, 0.9, 170],
    lash: [3.6, 1, 1.5, 0.6],
    lip: [0.86, 0.56, 0.57, 0.66, 6.3],
    blush: 0.55,
    wing: 1,
  },
};
export const FACE_KINDS = Object.keys(KINDS);

// The angle round the head of a place across and up it, looked up: the sum itself is slow, and a face is a few thousand strokes.
let ROUND = null;
const round = (x, y) => {
  const W = 26,
    H = 34,
    X = 0.092,
    Y0 = 0.028,
    Y1 = 0.262;
  if (!ROUND) {
    ROUND = new Float32Array(W * H);
    for (let i = 0; i < H; i++)
      for (let j = 0; j < W; j++) ROUND[i * W + j] = angle((X * j) / (W - 1), lerp(Y0, Y1, i / (H - 1)));
  }
  const a = clamp((Math.abs(x) / X) * (W - 1), 0, W - 1.001),
    b = clamp(((y - Y0) / (Y1 - Y0)) * (H - 1), 0, H - 1.001),
    j = a | 0,
    i = b | 0,
    q = (m, n) => ROUND[m * W + n];
  return lerp(lerp(q(i, j), q(i, j + 1), a - j), lerp(q(i + 1, j), q(i + 1, j + 1), a - j), b - i);
};

const sheetOf = (w = FN, h = FN) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true });
};
// a painting and its mask (white: hair), as one layer of the figures' sheets: the mask is its alpha, turned round (figure.js)
const joinedUp = (g, m, n = FN) => {
  const a = g.getImageData(0, 0, n, n).data,
    b = m && m.getImageData(0, 0, n, n).data,
    out = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4,
        o = ((n - 1 - y) * n + x) * 4; // (a canvas has its first row at the top)
      out[o] = a[i];
      out[o + 1] = a[i + 1];
      out[o + 2] = a[i + 2];
      out[o + 3] = b ? 255 - b[i] : 255;
    }
  return out;
};

// One half of a kind of face: `half` 0 the lower layer, 1 the upper. The two are painted alike, stroke for stroke, each showing what falls
// on it, so nothing breaks where they meet.
export function paintFace(kind, half) {
  const K = KINDS[kind],
    g = sheetOf(),
    m = sheetOf(),
    r = rng(K.seed),
    R = (a, b) => a + r() * (b - a),
    age = K.age;
  const pt = (th, v) => {
    const [u, w] = uvOf(th, v, half);
    return [(th < 0 ? 2 * uvOf(0, v, half)[0] - u : u) * FN, (1 - w) * FN];
  };
  // a place on the face, in millimetres, to one on the canvas
  const at = (x, y) => {
      const a = round(x / 1000, y / 1000) * (x < 0 ? -1 : 1);
      return pt(a, vOf(a, y / 1000));
    },
    MM = at(20, half ? 150 : 90)[0] - at(10, half ? 150 : 90)[0], // (texels to ten of them)
    S = MM / 10;
  const col = (a, k = 1) => `rgba(${a[0]},${a[1]},${a[2]},${k})`,
    by = (a, b, c) => [BASE * a, BASE * b, BASE * c].map((x) => Math.round(Math.min(255, x))); // (so much of the skin's own red, green and blue)
  const DK = by(0.42, 0.27, 0.25),
    LT = [255, 252, 246],
    SHADE = by(0.42, 0.29, 0.29),
    INK = by(0.13, 0.08, 0.09);
  const seen = ([, y], d = 40) => y > -d && y < FN + d;
  const spot = (x, y, rx, ry, a, k, rot = 0, c = g) => {
    const p = at(x, y);
    if (!seen(p, ry * S * 2 + 8)) return;
    // (as big as it is on the face, whichever of the two layers it lies on: they are not drawn out alike)
    const [ax, ay] = at(x + (x < 0 ? -2 : 2), y),
      [bx, by_] = at(x, y + 2);
    c.save();
    c.translate(p[0], p[1]);
    c.scale(
      Math.max(0.4 * S, Math.hypot(ax - p[0], ay - p[1]) / 2),
      Math.max(0.4 * S, Math.hypot(bx - p[0], by_ - p[1]) / 2),
    );
    c.rotate(rot);
    c.scale(rx, ry);
    const q = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    q.addColorStop(0, col(a, k));
    q.addColorStop(0.5, col(a, k * 0.62));
    q.addColorStop(1, col(a, 0));
    c.fillStyle = q;
    c.beginPath();
    c.arc(0, 0, 1, 0, 7);
    c.fill();
    c.restore();
  };
  // a brush line through places on the face, thick in the middle and tapering (w in mm)
  const line = (P, w, a, k, end = 0.12, c = g) => {
    const Q = P.map(([x, y]) => at(x, y));
    if (!Q.some((p) => seen(p))) return;
    const L = [],
      n = 22,
      cr = (p0, p1, p2, p3, t) =>
        0.5 *
        (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t),
      on = (u) => {
        const s = Math.min(Q.length - 1.0001, u * (Q.length - 1)),
          i = s | 0,
          t = s - i,
          q = [Q[Math.max(0, i - 1)], Q[i], Q[i + 1], Q[Math.min(Q.length - 1, i + 2)]];
        return [0, 1].map((d) => cr(q[0][d], q[1][d], q[2][d], q[3][d], t));
      };
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        p = on(u),
        a0 = on(Math.max(0, u - 0.02)),
        b0 = on(Math.min(1, u + 0.02)),
        l = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]) || 1,
        h = (w * S * (end + (1 - end) * Math.sin(PI * u))) / 2,
        tx = ((b0[0] - a0[0]) / l) * h,
        ty = ((b0[1] - a0[1]) / l) * h;
      L.push([p[0] - ty, p[1] + tx, p[0] + ty, p[1] - tx]);
    }
    c.fillStyle = col(a, k);
    c.beginPath();
    c.moveTo(L[0][0], L[0][1]);
    for (const l of L) c.lineTo(l[0], l[1]);
    for (const l of L.reverse()) c.lineTo(l[2], l[3]);
    c.fill();
  };
  // a hair from p to q (canvas places), so wide (texels), so light (0 to 1 of the hair's own colour), so solid
  const hair = (p, q, w, tone, k) => {
    if (!seen(p) && !seen(q)) return;
    const t = Math.round(255 * tone),
      cx = (p[0] + q[0]) / 2 + (q[1] - p[1]) * 0.12,
      cy = (p[1] + q[1]) / 2 - (q[0] - p[0]) * 0.12;
    for (const [c, s] of [
      [g, `rgba(${t},${t},${t},${k})`],
      [m, `rgba(255,255,255,${k})`],
    ]) {
      c.strokeStyle = s;
      c.lineWidth = w;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(p[0], p[1]);
      c.quadraticCurveTo(cx, cy, q[0], q[1]);
      c.stroke();
    }
  };
  m.fillStyle = '#000';
  m.fillRect(0, 0, FN, FN);
  g.fillStyle = col([BASE, BASE, BASE]);
  g.fillRect(0, 0, FN, FN);
  // the skin's own unevenness, and where the blood shows
  for (let i = 0; i < 150; i++)
    spot(R(0, 90), R(34, 215), R(4, 15), R(3, 10), r() < 0.5 ? by(0.86, 0.8, 0.78) : LT, 0.05 + 0.08 * (0.3 + age));
  spot(3, 121, 15, 11, by(1.02, 0.66, 0.62), 0.5 * K.blush);
  spot(48, 132, 25, 14, by(1.02, 0.7, 0.66), 0.62 * K.blush, -0.15);
  spot(0, 50, 16, 10, by(1, 0.78, 0.74), 0.4 * K.blush);
  if (K.freckles)
    for (let i = 0; i < K.freckles; i++) {
      const a = r() * TAU,
        d = Math.sqrt(r());
      spot(26 + Math.cos(a) * d * 32, 133 + Math.sin(a) * d * 13, R(0.7, 1.4), R(0.7, 1.4), by(0.72, 0.52, 0.42), 0.5);
    }
  // light and shade, as the shape of any face has them
  for (const [x, y, rx, ry, k, rot] of [
    [38, 172.5, 21, 7, 0.46, 0], // over the eye
    [17.5, 166, 7, 10, 0.5, 0], // its inner corner
    [38, 153, 19, 5, 0.2 + 0.14 * age, 0],
    [18.5, 138, 5.5, 20, 0.26, 0.12], // beside the nose
    [8, 106.5, 13, 4.4, 0.55, 0], // under it
    [0, 67, 17, 4.6, 0.42, 0], // under the lip
    [60, 103, 14, 22, 0.16 + 0.26 * age, 0.25], // under the cheekbone
    [77, 188, 11, 15, 0.26, 0], // the temple
    [36, 82, 5, 6, 0.24 + 0.2 * age, 0], // the corner of the mouth
    [78, 90, 16, 26, 0.24, 0.2], // the corner of the jaw, going round
    [92, 150, 10, 34, 0.3, 0],
  ])
    spot(x, y, rx, ry, SHADE, k, rot);
  for (const [x, y, rx, ry, k, rot] of [
    [40, 193, 24, 5.5, 0.34, 0.02], // the brow
    [0, 197, 12, 10, 0.2, 0],
    [56, 147, 18, 5.5, 0.4, -0.16], // the cheekbone
    [0, 141, 3.6, 19, 0.5, 0], // down the nose
    [0, 121.5, 6, 4.6, 0.6, 0], // its tip
    [0, 49, 11, 7, 0.28, 0], // the chin
    [27, 176.8, 7, 2, 0.2, 0], // the lid under the brow
    [0, 97, 5, 7, 0.14, 0],
  ])
    spot(x, y, rx, ry, LT, k, rot);
  // under the jaw and down the neck, darker
  if (!half) {
    const [, a] = pt(0, 0.06),
      [, b] = pt(0, -2),
      q = g.createLinearGradient(0, a, 0, b);
    q.addColorStop(0, col(SHADE, 0));
    q.addColorStop(0.45, col(SHADE, 0.42));
    q.addColorStop(1, col(SHADE, 0.12));
    g.fillStyle = q;
    g.fillRect(0, a, FN, FN - a);
  } else {
    // and under whatever is on his head
    const [, a] = pt(0, 1.0),
      [, b] = pt(0, vOf(0, 0.198)),
      q = g.createLinearGradient(0, a, 0, b);
    q.addColorStop(0, col(SHADE, 0.34));
    q.addColorStop(1, col(SHADE, 0));
    g.fillStyle = q;
    g.fillRect(0, 0, FN, b);
  }
  // the lines of a face, each with the light on the lip of it: how old he must be for it to show (0 to 1), how wide, how dark
  const crease = (P, w, k, from) => {
    const a = clamp((age - from) / 0.45 + 0.12, 0, 1);
    if (age < from) return;
    line(
      P.map(([x, y]) => [x + 0.2, y - w * 0.85]),
      w * 0.9,
      LT,
      k * 0.5 * a,
    );
    line(P, w * lerp(0.75, 1, a), DK, k * a);
  };
  for (const [P, w, k, from] of [
    // across the forehead
    [
      [
        [-9, 200],
        [13, 199],
        [27, 200.5],
        [44, 199.5],
        [60, 194.5],
      ],
      1.4,
      0.55,
      0.3,
    ],
    [
      [
        [-9, 207.5],
        [15, 206.5],
        [30, 208],
        [48, 206.5],
        [63, 201],
      ],
      1.4,
      0.5,
      0.42,
    ],
    [
      [
        [10.5, 193],
        [22, 194.5],
        [36, 194.5],
        [47, 193],
      ],
      1.0,
      0.4,
      0.6,
    ],
    // between the brows
    [
      [
        [8.6, 175.5],
        [8, 183],
        [10.6, 191.5],
      ],
      1.8,
      0.75,
      0.3,
    ],
    [
      [
        [13.5, 178],
        [12.8, 184],
        [14.5, 189.5],
      ],
      1.1,
      0.5,
      0.6,
    ],
    // under the eye
    [
      [
        [21, 154.2],
        [29, 149.3],
        [40, 147.8],
        [52, 151.5],
      ],
      1.5,
      0.65,
      0.3,
    ],
    [
      [
        [24, 149],
        [33, 144],
        [45, 143.6],
      ],
      1.0,
      0.45,
      0.6,
    ],
    // from its outer corner
    [
      [
        [56, 166.5],
        [63, 170.5],
        [71, 176.5],
      ],
      1.2,
      0.6,
      0.4,
    ],
    [
      [
        [56.5, 163.5],
        [65, 164.5],
        [74, 167],
      ],
      1.2,
      0.6,
      0.35,
    ],
    [
      [
        [56, 160.5],
        [64, 157.5],
        [73, 157],
      ],
      1.2,
      0.6,
      0.4,
    ],
    [
      [
        [54.5, 157.5],
        [61, 152.5],
        [68, 150],
      ],
      1.0,
      0.5,
      0.6,
    ],
    // from the nose to the mouth, and down past it
    [
      [
        [23.5, 118],
        [29.5, 109],
        [34.2, 98],
        [36.4, 88],
      ],
      2.3,
      0.6,
      0.2,
    ],
    [
      [
        [33.6, 97],
        [36.8, 86],
        [37.2, 77],
      ],
      1.3,
      0.5,
      0.6,
    ],
    [
      [
        [31, 79.5],
        [34.4, 72],
        [35, 62],
        [32.5, 54],
      ],
      1.7,
      0.65,
      0.5,
    ],
    // the cheek
    [
      [
        [45, 121],
        [50, 108],
        [50.5, 95],
        [46, 82],
      ],
      1.5,
      0.5,
      0.6,
    ],
    [
      [
        [55, 116],
        [59, 104],
        [58, 91],
      ],
      1.1,
      0.38,
      0.7,
    ],
    // the bridge of the nose, and the chin
    [
      [
        [-4, 157],
        [4, 157],
        [9, 156],
        [13.5, 158.5],
      ],
      1.0,
      0.4,
      0.6,
    ],
    [
      [
        [5, 151.5],
        [10, 151],
        [14, 154],
      ],
      0.9,
      0.35,
      0.7,
    ],
    [
      [
        [-10, 66.2],
        [1, 66.6],
        [10, 66.2],
        [19, 68.5],
      ],
      1.6,
      0.6,
      0.3,
    ],
  ])
    crease(P, w, k, from);
  // the nose: the crease round its wing, and the nostril
  line(
    [
      [20.4, 124.5],
      [22.4, 118.5],
      [20.4, 111.6],
      [15.6, 109.2],
    ],
    1.9,
    by(0.33, 0.19, 0.2),
    0.62 + 0.2 * age,
  );
  line(
    [
      [2.5, 108.8],
      [8, 107.6],
      [14.5, 108.8],
    ],
    1.4,
    by(0.33, 0.19, 0.2),
    0.4,
  );
  spot(9.6, 110.9, 4.8, 2.5, INK, 0.9);
  spot(9.6, 110.9, 3.6, 1.9, INK, 0.9);
  // the lips
  {
    const [lr, lg, lb, lk, full] = K.lip,
      mid = (x) => lipLine(x / 1000) * 1000,
      top = (x) => mid(x) + full * (1 - 0.86 * (x / 29.5) ** 2) - 1.3 * Math.exp(-((x / 3.6) ** 2)),
      bot = (x) => mid(x) - full * 1.18 * (1 - 0.94 * (x / 29.5) ** 2);
    const poly = (f) => {
      g.beginPath();
      for (let x = -8; x <= 29.5; x += 1.5) g[x === -8 ? 'moveTo' : 'lineTo'](...at(x, f(x)));
      for (let x = 29.5; x >= -8; x -= 1.5) g.lineTo(...at(x, mid(x)));
      g.closePath();
    };
    for (const [f, k, d] of [
      [top, lk, 0.9],
      [bot, lk * 0.92, 1.04],
    ]) {
      g.save();
      g.fillStyle = col(by(lr * d, lg * d, lb * d), k);
      g.shadowColor = col(by(lr, lg, lb), k);
      g.shadowBlur = 1.6;
      poly(f);
      g.fill();
      g.restore();
      // the small lines down them
      for (let x = -7; x < 28; x += 1.5) {
        const y = mid(x),
          e = f(x);
        line(
          [
            [x, y],
            [x + R(-0.4, 0.4), lerp(y, e, 0.5)],
            [x + R(-0.6, 0.6), lerp(y, e, 0.86)],
          ],
          0.6,
          r() < 0.62 ? by(0.5, 0.3, 0.32) : LT,
          0.12 + 0.2 * age,
        );
      }
    }
    line(
      [
        [-8, bot(8) + full * 0.62],
        [2, bot(2) + full * 0.55],
        [11, bot(11) + full * 0.55],
      ],
      full * 0.3,
      LT,
      0.34,
      0.05,
    ); // the light on the lower one
    line(
      [
        [-7, top(7) + 0.8],
        [3.4, top(3.4) + 0.9],
        [14, top(14) + 0.8],
        [25, top(25) + 0.6],
      ],
      1.1,
      LT,
      0.24,
    );
    line(
      [
        [-8, mid(8)],
        [2, mid(2)],
        [12, mid(12) + 0.2],
        [22, mid(22)],
        [30.5, mid(30) - 0.5],
      ],
      1.7,
      by(0.24, 0.12, 0.14),
      0.92,
      0.3,
    ); // and where they meet
    spot(30.6, 80.8, 3.4, 2.6, by(0.28, 0.16, 0.17), 0.66);
  }
  // the eye: its lids, the crease over them, and the line of the lashes
  {
    const [w1, k1, w2, k2] = K.lash,
      lid = (up, w, k, from = 0, a = by(0.13, 0.08, 0.09)) => {
        const P = [];
        for (let i = 0; i <= 10; i++) {
          const x = lerp(lerp(LID.xi, LID.xo, from), LID.xo, i / 10);
          P.push([x * 1000, lidY(x, up) * 1000 + (up ? 0.5 : -0.5)]);
        }
        if (up && K.wing) P.push([56.5, 165.2], [60, 168]);
        line(P, w, a, k, 0.42);
      };
    spot(EYE.x * 1000, 163, 21, 11, by(0.5, 0.33, 0.33), 0.34 + 0.12 * age);
    if (K.wing) spot(40, 172, 19, 6, by(0.4, 0.24, 0.28), 0.45); // (a little kohl on it)
    lid(true, w1 * 1.9, k1 * 0.4, 0.05);
    lid(true, w1, k1);
    lid(false, w2 * 2.2, k2 * 0.4, 0.1);
    lid(false, w2, k2, 0.15);
    line(
      [
        [23.5, 167.6],
        [36, 172.3],
        [48, 170.8],
        [55.5, 165.4],
      ],
      1.6,
      by(0.3, 0.17, 0.17),
      0.72,
    );
    line(
      [
        [26, 168.9],
        [36, 170.9],
        [47, 169.5],
      ],
      1.3,
      LT,
      0.2,
    );
    spot(20.6, 160.9, 2.6, 1.8, by(1, 0.6, 0.58), 0.7); // (the pink of its inner corner)
  }
  // stubble, or the skin where a beard begins: single hairs, thickening into it
  // (Not behind the corner of the jaw, where a painting is drawn out over the side of the neck: `back`.)
  if (K.stub || K.beard) {
    const k0 = K.beard ? 1 : K.stub,
      back = (x, y) =>
        sm(1.36, 1.2, round(x / 1000, y / 1000)) * (y < 60 ? sm(1.2, 0.9, round(x / 1000, y / 1000)) : 1);
    for (let i = 0; i < (K.beard ? 320 : 150); i++) {
      const x = R(0, 78),
        y = R(30, 150),
        d = beardIn(x / 1000, y / 1000) * 1000,
        lip = x < 30 && y > 88 && y < 106;
      if (d < (K.beard ? 2.5 : 1) && !lip) continue;
      const k = k0 * (lip ? 0.42 : clamp(d / 9, 0.15, 0.8)) * (K.beard ? 0.75 : 0.34) * back(x, y),
        s = K.beard ? 5 : 7;
      if (k < 0.02) continue;
      spot(x, y, s, s * 0.8, [255, 255, 255], k, 0, m);
      spot(x, y, s, s * 0.8, [150, 150, 150], k, 0, g);
    }
    const whisker = (x, y, l, w, k) => {
      const p = at(x, y),
        dx = x < 27 && y > 86 ? (x - 3) * 0.05 : (10 - x) * 0.012,
        a = Math.atan2(1, dx + R(-0.4, 0.4));
      hair(p, [p[0] + Math.cos(a) * l * S, p[1] + Math.sin(a) * l * S], w * S, R(0.45, 1), k);
    };
    for (let i = 0; i < (K.beard ? 2000 : 1100); i++) {
      const x = R(-6, 76),
        y = R(30, 152),
        d = beardIn(Math.abs(x) / 1000, y / 1000) * 1000,
        lip = Math.abs(x) < 31 && y > 89 && y < 105.5 - Math.max(0, Math.abs(x) - 17) * 0.75;
      if (d < -1.5 && !lip) continue;
      if (Math.abs(x) < 30 && y > 67 && y < 90) continue;
      if (y > 124 && round(x / 1000, y / 1000) < 1.1) continue; // (nor loose on the cheekbone)
      if (r() > (lip ? 0.75 : 0.3 + clamp(d / 14, 0, 0.7)) * back(Math.abs(x), y)) continue;
      whisker(
        x,
        y,
        (K.beard ? R(2.2, 5) : R(1, 2)) * (lip ? 0.8 : 1),
        K.beard ? R(0.35, 0.8) * (lip ? 0.6 : 1) : R(0.3, 0.5),
        k0 * R(0.4, 0.9) * (lip ? 0.5 : 1),
      );
    }
  }
  // the brow: each hair laid the way it grows
  {
    const [x0, x1, y0, y1, y2, t0, t1, n] = K.brow;
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < n; i++) {
        const u = r(),
          x = lerp(x0, x1, u),
          top =
            u < 0.55
              ? lerp(y0, y1, Math.sin((u / 0.55) * PI * 0.5))
              : lerp(y1, y2, 1 - Math.cos(((u - 0.55) / 0.45) * PI * 0.5)),
          y = top + R(-1, 1) * lerp(t0, t1, Math.pow(u, 1.3)) * (u < 0.06 ? 0.55 : 1),
          p = at(x, y),
          a = -lerp(1.15, -0.45, Math.pow(u, 0.6)) + R(-0.28, 0.28),
          l = lerp(4.5, 8.5, r()) * lerp(0.75, 1, age) * S;
        hair(
          p,
          [p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l],
          (pass ? R(0.4, 0.8) : R(1, 1.7)) * S,
          pass ? R(0.55, 1) : 0.5,
          pass ? R(0.6, 0.95) : 0.42,
        );
      }
  }
  // the roots of the hair: what is inside its line, and single hairs over the edge of it
  {
    const ed = [];
    for (let i = 0; i <= 90; i++) ed.push((i / 90) * PI);
    for (const [c, s] of [
      [g, 'rgb(110,110,110)'],
      [m, '#fff'],
    ]) {
      c.fillStyle = s;
      c.shadowColor = s;
      c.shadowBlur = 4;
      c.beginPath();
      c.moveTo(-9, -9);
      for (const a of [-0.2, ...ed]) c.lineTo(...pt(a, vOf(a, hairLine(a) + 0.0035)));
      c.lineTo(FN + 9, -9);
      c.fill();
      c.shadowBlur = 0;
    }
    for (let i = 0; i < 420; i++) {
      const th = R(-0.05, 1.5),
        y = hairLine(th) + R(-0.0045, 0.004),
        p = pt(th, vOf(th, y)),
        q = pt(th + R(0.02, 0.06) * (0.4 + th), vOf(th, y + R(0.005, 0.012)));
      hair(p, q, R(0.6, 1.2) * S, R(0.35, 0.9), R(0.35, 0.85));
    }
  }
  return joinedUp(g, m);
}

// An eye, seen from straight before it, out to 80 degrees round from the middle: the white of it, and the iris, whose colour is the
// wearer's own (the mask). The light that stands in it is painted too: he never turns his eyes far enough for that to look wrong.
export function paintEye() {
  const n = FN,
    g = sheetOf(),
    m = sheetOf(),
    r = rng(9),
    C = n / 2,
    D = (deg) => (deg / 80) * C,
    disc = (c, x, y, a, s) => {
      c.fillStyle = s;
      c.beginPath();
      c.arc(x, y, a, 0, 7);
      c.fill();
    };
  g.fillStyle = '#d0c9c2';
  g.fillRect(0, 0, n, n);
  let q = g.createRadialGradient(C, C, D(26), C, C, D(74));
  q.addColorStop(0, 'rgba(190,150,140,0)');
  q.addColorStop(1, 'rgba(150,84,78,.8)');
  g.fillStyle = q;
  g.fillRect(0, 0, n, n);
  for (let i = 0; i < 26; i++) {
    let a = r() * TAU,
      d = D(78);
    g.strokeStyle = `rgba(150,50,44,${0.16 + r() * 0.3})`;
    g.lineWidth = 0.7 + r() * 0.7;
    g.beginPath();
    g.moveTo(C + Math.cos(a) * d, C + Math.sin(a) * d);
    const e = D(36 + r() * 24);
    while (d > e) {
      d -= 6;
      a += (r() - 0.5) * 0.16;
      g.lineTo(C + Math.cos(a) * d, C + Math.sin(a) * d);
    }
    g.stroke();
  }
  m.fillStyle = '#000';
  m.fillRect(0, 0, n, n);
  // the iris: light toward the pupil, dark round its edge
  disc(g, C, C, D(28.5), 'rgba(60,46,40,.55)');
  disc(g, C, C, D(27), '#b9b9b9');
  disc(m, C, C, D(27), '#fff');
  for (let i = 0; i < 130; i++) {
    const a = r() * TAU,
      l = r() < 0.55;
    g.strokeStyle = l ? 'rgba(255,255,255,.55)' : 'rgba(60,60,60,.5)';
    g.lineWidth = 0.8 + r() * 1.2;
    g.beginPath();
    g.moveTo(C + Math.cos(a) * D(9 + r() * 5), C + Math.sin(a) * D(9 + r() * 5));
    g.lineTo(C + Math.cos(a) * D(18 + r() * 8), C + Math.sin(a) * D(18 + r() * 8));
    g.stroke();
  }
  q = g.createRadialGradient(C, C, D(17), C, C, D(27.5));
  q.addColorStop(0, 'rgba(20,16,20,0)');
  q.addColorStop(1, 'rgba(20,16,20,.9)');
  g.fillStyle = q;
  g.beginPath();
  g.arc(C, C, D(27.5), 0, 7);
  g.fill();
  disc(g, C, C, D(12.5), '#050404');
  // the sky in it, and what the ground gives back
  for (const c of [g, m]) {
    disc(c, C - D(9), C - D(11), D(3.8), c === g ? '#f4f0ea' : '#000');
    c.globalAlpha = c === g ? 0.22 : 1;
    if (c === g) disc(c, C + D(9), C + D(12), D(4), '#e8dccb');
    c.globalAlpha = 1;
  }
  return joinedUp(g, m);
}

// Hair, laid straight down: locks, and the light along them. It meets itself at every edge.
export function paintHair() {
  const n = FN,
    g = sheetOf(),
    r = rng(77);
  g.fillStyle = '#a8a8a8';
  g.fillRect(0, 0, n, n);
  for (let pass = 0; pass < 3; pass++)
    for (let i = 0; i < [70, 260, 200][pass]; i++) {
      const x = r() * n,
        w = [9 + r() * 12, 1.6 + r() * 2.6, 0.7 + r()][pass],
        t = [r() < 0.6 ? 70 : 205, r() < 0.5 ? 60 + r() * 50 : 190 + r() * 60, 225 + r() * 30][pass] | 0,
        a = r() * TAU,
        b = 3 + r() * 6,
        f = 1 + ((r() * 2) | 0),
        y0 = pass ? r() * n : 0,
        l = pass ? n * (0.25 + r() * 0.6) : n;
      g.strokeStyle = `rgba(${t},${t},${t},${[0.3, 0.42, 0.34][pass]})`;
      g.lineWidth = w;
      g.lineCap = pass ? 'round' : 'butt';
      for (const dx of [-n, 0, n])
        for (const dy of [0, -n]) {
          g.beginPath();
          for (let k = 0; k <= 12; k++) {
            const y = y0 + (l * k) / 12;
            g.lineTo(x + dx + b * Math.sin(a + (y / n) * TAU * f), y + dy);
          }
          g.stroke();
        }
    }
  return joinedUp(g);
}

// Steel, for what is worn on a head: brushed, with the scratches and the small dents of use. It too meets itself at every edge.
export function paintSteel() {
  const n = FN,
    g = sheetOf(),
    m = sheetOf(), // (where paint on it is worn to the bare metal)
    r = rng(31),
    all = (f) => {
      for (const x of [-n, 0, n])
        for (const y of [-n, 0, n]) {
          for (const c of [g, m]) {
            c.save();
            c.translate(x, y);
          }
          f();
          g.restore();
          m.restore();
        }
    };
  g.fillStyle = '#d2d2d4';
  g.fillRect(0, 0, n, n);
  m.fillStyle = '#000';
  m.fillRect(0, 0, n, n);
  for (let i = 0; i < 46; i++) {
    // where it has been hammered, and where it is dull
    const x = r() * n,
      y = r() * n,
      a = 14 + r() * 40,
      t = r() < 0.55 ? '132,134,142' : '250,250,250',
      k = 0.1 + r() * 0.14;
    all(() => {
      const q = g.createRadialGradient(x, y, 0, x, y, a);
      q.addColorStop(0, `rgba(${t},${k})`);
      q.addColorStop(1, `rgba(${t},0)`);
      g.fillStyle = q;
      g.fillRect(x - a, y - a, a * 2, a * 2);
    });
  }
  for (let i = 0; i < 330; i++) {
    const x = r() * n,
      y = r() * n,
      l = 14 + r() * 60,
      w = 0.6 + r() * 0.9,
      s = `rgba(${r() < 0.5 ? '96,98,108' : '255,255,255'},${0.05 + r() * 0.1})`,
      d = (r() - 0.5) * 3;
    all(() => {
      g.strokeStyle = s;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + l, y + d);
      g.stroke();
    });
  }
  for (let i = 0; i < 20; i++) {
    const x = r() * n,
      y = r() * n,
      a = r() * PI,
      l = 7 + r() * 22,
      k = 0.35 + r() * 0.35;
    all(() => {
      for (const [d, s] of [
        [1.1, `rgba(74,76,86,${k})`],
        [0, `rgba(255,255,255,${k})`],
      ]) {
        g.strokeStyle = s;
        g.lineWidth = 1.1;
        g.beginPath();
        g.moveTo(x, y + d);
        g.quadraticCurveTo(
          x + (Math.cos(a) * l) / 2 + 2,
          y + (Math.sin(a) * l) / 2 + d,
          x + Math.cos(a) * l,
          y + Math.sin(a) * l + d,
        );
        g.stroke();
      }
    });
  }
  m.strokeStyle = m.fillStyle = '#fff';
  for (let i = 0; i < 40; i++) {
    // scratches, most of them short
    const x = r() * n,
      y = r() * n,
      a = 0.5 + (r() - 0.5) * 1.6,
      l = 4 + r() * r() * 34,
      k = 0.25 + r() * 0.6,
      w = 0.45 + r() * 0.7;
    all(() => {
      m.globalAlpha = k;
      m.lineWidth = w;
      m.beginPath();
      m.moveTo(x, y);
      m.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      m.stroke();
    });
  }
  for (let i = 0; i < 9; i++) {
    // chips
    const x = r() * n,
      y = r() * n,
      a = 1 + r() * r() * 4.5,
      p = Array.from({ length: 7 }, (_, q) => [(q / 7) * PI * 2, a * (0.5 + r() * 0.6)]);
    all(() => {
      m.globalAlpha = 0.7;
      m.beginPath();
      for (const [t, q] of p) m.lineTo(x + Math.cos(t) * q * 1.5, y + Math.sin(t) * q);
      m.closePath();
      m.fill();
    });
  }
  return joinedUp(g, m);
}
