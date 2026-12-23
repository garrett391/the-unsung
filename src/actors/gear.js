import { armR, BELT, bendsLegs, E, jackLeg } from './cloth.js';
import {
  at,
  bell,
  bendsTrunk,
  clamp,
  even,
  fine,
  form,
  keep,
  lerp,
  OFF,
  parts,
  PI,
  pleat,
  several,
  shapeOf,
  sm,
  spline,
  SQUARE,
  TURN,
  trunkR,
} from './form.js';
import { breastR, breastZ } from './plate.js';

// What people carry and what is hung on them (Dec 2026, the graphics audit): a sword in its three parts, a scabbard, shields, a maul, a
// javelin, a belt with a pouch on it, a satchel, a quiver, the company's tabard, a cape. Made as the rest of a figure is (form.js).

// A tube along a line: `of(v)` its middle there, how thick it is either way across (`x`, `y`), how light, and which colour it is; the line
// goes along z. `sq`: how square it is.
const tube = (key, n, V, of, { sq = 2, cap = true, uv = [1, 1], down } = {}) =>
  form(
    key,
    even(n, 2, Math.max(2, n >> 2)),
    V,
    (u, v, i, j) => {
      const a = -u * TURN,
        { p, x, y, c = 1, k = 0, a: slot = 0 } = of(v),
        o = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** (2 / sq),
        s = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** (2 / sq),
        end = cap && (j === 0 || j === V.at.length - 1) ? 0 : 1;
      return { at: [p[0] + o * x * end, p[1] + s * y * end, p[2]], uv: [u * uv[0], v * uv[1]], c, a: slot, b: 1, k };
    },
    { down },
  );
const steps = (rows) =>
  at(
    rows.map((_, i) => i / (rows.length - 1)),
    2,
    4,
  );
// the same, from rows of numbers: along, across x, across y, how light, which colour (in either direction along z)
const lathe = (key, n, rows, o) =>
  tube(
    key,
    n,
    o?.lines || steps(rows),
    (v) => {
      const [z, x, y = x, c = 1, a = 0] = rows[Math.round(v * (rows.length - 1))];
      return { p: [0, 0, z], x, y, c, a };
    },
    { ...o, down: rows[0][0] < rows[rows.length - 1][0] },
  );

// ==== the sword, along +z from the hand, its edges up and down. Colours of the hilt: leather, and what it is mounted in.
export const swordHiltG = () =>
  several('sword hilt', () => {
    const wrap = Array.from({ length: 34 }, (_, i) => {
      const z = lerp(-0.112, 0.102, i / 33),
        r = 0.0158 + 0.0022 * Math.cos((z + 0.02) * 26) + 0.0011 * (i % 2);
      return [z, r * 0.88, r * 1.1, i % 2 ? 1.08 : 0.66];
    });
    const bar = form(
      'guard',
      even(12, 2, 3),
      at(parts(26), [0, 1, 3, 6, 10, 13, 16, 20, 23, 25, 26], [0, 1, 4, 13, 22, 25, 26]), // (1 and 25: the knobs it ends in)
      (u, v) => {
        const y = v * 2 - 1,
          k = Math.abs(y),
          a = u * TURN,
          r = lerp(0.0125, 0.0078, sm(0, 0.7, k)) + 0.0055 * bell(k - 0.93, 0.05) + 0.004 * bell(k, 0.12),
          end = k > 0.999 ? 0 : k > 0.96 ? 0.75 : 1;
        return {
          at: [Math.cos(a) * r * 0.95 * end, y * 0.138, 0.114 + 0.014 * k * k + Math.sin(a) * r * 1.15 * end],
          uv: [u * 0.3, v],
          a: 1,
          c: lerp(1.05, 0.72, bell(k - 0.82, 0.045)) * lerp(0.86, 1.05, k),
        };
      },
      { down: true },
    );
    return [
      lathe('grip', 10, wrap, {
        uv: [0.5, 1.6],
        lines: at(
          wrap.map((_, i) => i / 33),
          [0, 1, 6, 12, 18, 24, 28, 32, 33], // (1 and 32: with its ends alone it was drawn to a point)
          [1, 17, 32],
        ),
      }),
      lathe(
        'pommel',
        16,
        [
          [-0.163, 0.001, 0.001, 0.8, 1],
          [-0.163, 0.013, 0.016, 0.9, 1],
          [-0.159, 0.0195, 0.025, 1.12, 1],
          [-0.147, 0.0225, 0.0295, 1, 1],
          [-0.134, 0.0195, 0.025, 1.1, 1],
          [-0.128, 0.0125, 0.0155, 0.7, 1],
          [-0.12, 0.0165, 0.0185, 1.1, 1],
          [-0.112, 0.0165, 0.0185, 0.9, 1],
          [-0.11, 0.012, 0.013, 0.4, 1],
        ],
        { uv: [0.5, 0.3], lines: at(parts(8), 2, [0, 2, 4, 7]) },
      ),
      bar,
    ];
  });
// The blade: hollow down the middle of each side for two thirds of it, and ground to an edge. `snap`: broken off, with a slant. In flat
// faces, as steel is, each its own points.
export const bladeG = (len, snap) =>
  keep(`blade ${len} ${!!snap}`, () => {
    const P = [],
      near = [],
      far = [],
      w = (z) => lerp(0.0325, 0.0235, z / len),
      t = (z) => lerp(0.0078, 0.0056, z / len),
      hollow = snap ? 1 : 0.62,
      Z = snap ? [0, 0.5, 1] : [0, 0.3, 0.58, 0.64, 0.86, 1],
      quad = (list, a, b, c, d, shade) => {
        const n = P.length;
        for (const q of [a, b, c, d]) P.push({ at: q, uv: [q[1] * 6 + 0.3, q[2] * 1.4], c: shade });
        list.push(n, n + 1, n + 2, n, n + 2, n + 3);
      };
    for (const s of [1, -1]) {
      // across one side of it: edge, shoulder, the middle, shoulder, edge
      const line = (z) => {
        const W = w(z),
          H = t(z),
          deep = z < hollow * len ? 0.42 : lerp(0.42, 1, clamp((z - hollow * len) / (0.05 * len), 0, 1));
        return [
          [0, -W, z],
          [s * H, -0.0095, z],
          [s * H * deep, 0, z],
          [s * H, 0.0095, z],
          [0, W, z],
        ];
      };
      const strip = (list, z0, z1, only) => {
        const a = line(z0),
          b = line(z1);
        for (let i = 0; i < 4; i++) {
          if (only && (i === 1 || i === 2)) continue;
          const shade = [1.08, 0.7, 0.86, 1][i];
          if (s > 0) quad(list, a[i], a[i + 1], b[i + 1], b[i], shade);
          else quad(list, a[i], b[i], b[i + 1], a[i + 1], shade);
        }
        if (only) {
          const q = [a[1], a[3], b[3], b[1]];
          if (s > 0) quad(list, ...q, 0.82);
          else quad(list, q[0], q[3], q[2], q[1], 0.82);
        }
      };
      for (let i = 1; i < Z.length; i++) strip(near, Z[i - 1] * len, Z[i] * len);
      strip(far, 0, len, true);
      // the point of it
      const a = line(len),
        tip = snap ? [0, 0.02, len + 0.055] : [0, 0, len + 0.12];
      for (const list of [near, far])
        for (let i = 0; i < 4; i++) {
          const n = P.length;
          for (const q of s > 0 ? [a[i], a[i + 1], tip] : [a[i], tip, a[i + 1]])
            P.push({ at: q, uv: [q[1] * 6 + 0.3, q[2] * 1.4], c: snap ? 0.8 : [1.08, 0.94, 0.98, 1][i] });
          list.push(n, n + 1, n + 2);
        }
    }
    return shapeOf(P, near, { mid: near, far });
  });
// a scabbard, back along −z from its mouth: leather over wood, the mouth and the foot of it in metal
export const scabbardG = () =>
  lathe(
    'scabbard',
    12,
    [
      [0.03, 0.006, 0.026, 0.3, 1],
      [0.032, 0.0125, 0.036, 1.12, 1],
      [0.022, 0.0135, 0.037, 1, 1],
      [-0.034, 0.013, 0.0365, 1, 1],
      [-0.04, 0.0125, 0.0355, 0.55, 1],
      [-0.041, 0.011, 0.034, 0.7, 0],
      [-0.2, 0.0112, 0.033, 1, 0],
      [-0.21, 0.0124, 0.0345, 1.05, 0],
      [-0.226, 0.0124, 0.0344, 0.95, 0],
      [-0.236, 0.011, 0.0325, 0.8, 0],
      [-0.4, 0.0105, 0.0305, 1, 0],
      [-0.56, 0.0098, 0.0275, 0.95, 0],
      [-0.562, 0.0118, 0.0295, 0.6, 1],
      [-0.57, 0.012, 0.03, 1.1, 1],
      [-0.63, 0.0105, 0.025, 1, 1],
      [-0.655, 0.009, 0.014, 1.05, 1],
      [-0.664, 0.001, 0.001, 0.9, 1],
    ].map((r) => r),
    {
      sq: 2.4,
      uv: [0.5, 2.2],
      lines: at(
        Array.from({ length: 17 }, (_, i) => i / 16),
        [0, 1, 3, 5, 8, 10, 12, 14, 16],
        [1, 5, 12, 14, 16],
      ),
    },
  );

// ==== a shield, worn on the outside of the forearm: metres from its own joint: +x out from the arm, +z the top of it. Its point is down,
// and it is bent round him.
const [HW, HT, HB] = [0.222, 0.272, -0.352],
  halfAt = spline([
    [HB, 0],
    [-0.335, 0.03],
    [-0.29, 0.088],
    [-0.22, 0.148],
    [-0.14, 0.192],
    [-0.05, 0.216],
    [0.04, HW],
    [HT, HW],
  ]),
  bow = (x) => 0.042 - 0.05 * (1 - Math.cos((x / HW) * 1.18)) * 1.45;
const onShield = (x, y, h = 0) => {
  const s = Math.sin((x / HW) * 1.0) * 0.5;
  return [bow(x) + h * Math.cos(s), x + h * s * 0.6, y];
};
// (from a long way off: how far up it the corners of its outline are. Its face, its back and its rim all have them, or one sees between them)
const CORNERS = [HB, -0.285, -0.19, -0.06, HT],
  UPSHIELD = CORNERS.map((y) => (y - HB) / (HT - HB));
export const shieldFaceG = () =>
  form('shield face', even(16, 2, 4, 4), even(18, 2, 6, UPSHIELD), (u, v) => {
    const y = lerp(HB, HT, v),
      x = (u * 2 - 1) * Math.max(0.0005, halfAt(y)),
      d = Math.min(halfAt(y) - Math.abs(x), HT - y);
    return {
      at: onShield(x, y, 0.0015 * bell(d - 0.03, 0.01)),
      uv: [x / 0.448 + 0.5, (y - HB) / (HT - HB)],
      c: lerp(0.62, 1, sm(0.004, 0.02, d)),
    };
  });
// the back of it: boards, and the straps his arm goes through
export const shieldBackG = () =>
  form(
    'shield back',
    even(8, 2, 4, 4),
    // (closer together toward its point, where it is roundest, and all of them in play: any fewer, and one saw between the boards and the rim)
    at([0, 0.055, 0.12, 0.21, 0.32, 0.46, 0.65, 1], 1, 1, UPSHIELD),
    (u, v) => {
      const y = lerp(HB, HT, v),
        x = (u * 2 - 1) * Math.max(0.0005, halfAt(y));
      return {
        at: onShield(x, y, -0.012),
        uv: [x * 4, y * 2.4],
        c: 0.8 * (OFF.far ? 0.96 : lerp(1, 0.6, bell(((x * 11) % 1) - 0.02, 0.05))),
      };
    },
    { down: true },
  );
// its rim, all the way round
export const shieldRimG = () => {
  // (up one side of it, along the top and down the other)
  const round = (Y, across) => [
      ...Y.map((y) => [halfAt(y), y]),
      ...Array.from({ length: across - 1 }, (_, i) => [lerp(HW, -HW, (i + 1) / across), HT]),
      ...[...Y].reverse().map((y) => [-halfAt(y), y]),
    ],
    fine_ = round(
      parts(14).map((t) => lerp(HB, HT, t ** 1.15)),
      6,
    ),
    few = round(CORNERS, 4);
  return form(
    'shield rim',
    even(fine_.length - 1, 1, 3, few.length - 1),
    at([0, 1, 2, 3, 4, 5, 6], [0, 2, 4, 6], [0, 2, 4, 6]),
    (u, v) => {
      const path = OFF.far ? few : fine_,
        n = path.length - 1,
        i = Math.round(u * n),
        [x, y] = path[i],
        [ax, ay] = path[Math.max(0, i - 1)],
        [bx, by] = path[Math.min(n, i + 1)],
        l = Math.hypot(bx - ax, by - ay) || 1,
        out = i % n ? [(by - ay) / l, -(bx - ax) / l] : [0, -1], // (straight out from the edge; at its point its two ends are one)
        a = -PI / 2 + (v / 6) * TURN,
        o = 0.0045 + 0.0075 * Math.cos(a),
        h = -0.005 + 0.0105 * Math.sin(a) * -1;
      return {
        at: onShield(x + out[0] * (o - 0.006), y + out[1] * (o - 0.006), h),
        uv: [u * 5, v * 0.05],
        c: lerp(0.7, 1.08, 0.5 - 0.5 * Math.sin(a)),
      };
    },
    { down: true },
  );
};
export const bossG = () =>
  form(
    'shield boss',
    even(18, 2, 3),
    at([1, 0.94, 0.8, 0.76, 0.7, 0.5, 0.25, 0], [0, 2, 3, 5, 7], [0, 3, 7]),
    (u, v) => {
      const a = u * TURN,
        r = v * 0.078,
        h = v > 0.75 ? 0.003 + (v < 0.99 ? 0.003 : 0) : 0.008 + 0.036 * Math.sqrt(Math.max(0, 1 - (v / 0.76) ** 2));
      return {
        at: onShield(Math.cos(a) * r, 0.02 + Math.sin(a) * r, h),
        uv: [Math.cos(a) * v * 0.3, Math.sin(a) * v * 0.3],
        c: v > 0.99 ? 0.6 : v === 0.76 ? 0.55 : 1,
      };
    },
  );
// what holds it on his arm: one broad strap, round whatever he wears on his forearm and into the boards; metres from the elbow's joint. It
// goes with his arm and not with the shield, which turns on it (it hangs point down at his side, and lies across his arm as he guards): so
// its ends are close together behind the middle of it, where it turns. (Two loops that went with the shield lay along his arm as he stood,
// in through the plate and out again.)
export const armStrapG = () => {
  const N = 18,
    ends = [
      [0.112, 0.014],
      [0.09, 0.0165],
      [0.068, 0.0215],
    ],
    line = Array.from({ length: N + 1 }, (_, i) => {
      const n = Math.min(i, N - i), // (from either end)
        side = i < N / 2 ? 1 : -1;
      if (n < ends.length) return [ends[n][0], ends[n][1] * side];
      const b = lerp(0.56, TURN - 0.56, (i - 3) / (N - 6)), // (round it from the front of its outside, by the inside, to the back)
        r = armR(b, E + 0.1) + 0.0145;
      return [Math.cos(b) * r, Math.sin(b) * r];
    });
  return form(
    'arm strap',
    even(
      N,
      1,
      3,
      [0, 3, 6, 9, 12, 15, 18].map((i) => i / N),
    ),
    at([0, 0.08, 0.5, 0.92, 1], 2, 4),
    (u, v) => {
      const i = Math.round(u * N),
        [x, z] = line[i],
        [ax, az] = line[Math.max(0, i - 1)],
        [bx, bz] = line[Math.min(N, i + 1)],
        l = Math.hypot(bx - ax, bz - az) || 1,
        rim = v === 0 || v === 1,
        lift = rim ? -0.003 : 0.0008 * bell(v - 0.5, 0.3), // (it has a thickness: its edges are turned in)
        k = 1 - sm(1, 4, Math.min(i, N - i));
      return {
        at: [x + ((bz - az) / l) * lift, -0.1 - (v * 2 - 1) * lerp(0.024, 0.018, k), z - ((bx - ax) / l) * lift],
        uv: [u * 1.7, v * 0.2],
        c: (rim ? 0.6 : lerp(0.86, 1, bell(v - 0.5, 0.35))) * lerp(1, 0.7, k),
      };
    },
  );
};
// ...with a pad on the boards for his arm to lie against, which the ends of it go in behind. (Round, since it is there that the shield
// turns on his arm. Without it, looked at along his arm, as one looks at what is in his hand, the two ends were a pair of thorns.)
export const shieldPadG = () =>
  form(
    'shield pad',
    even(16, 2, 4),
    at([1, 0.95, 0.86, 0.79, 0.5, 0], [0, 1, 4, 5], [0, 5]),
    (u, v) => {
      const a = u * TURN,
        r = v * 0.066,
        h = 0.036 * Math.sqrt(Math.max(0, 1 - v ** 3));
      return {
        at: onShield(Math.cos(a) * r, Math.sin(a) * r, -0.01 - h),
        uv: [Math.cos(a) * v * 0.3, Math.sin(a) * v * 0.3],
        c: v === 0.86 ? 0.72 : lerp(1, 0.6, sm(0.9, 1, v)), // (sewn round, a little way in from its edge)
      };
    },
    { down: true },
  );
// ...and what his hand is shut on, a grip bound in leather; metres from the middle of his fist, along z as a sword's is
export const shieldGripG = () =>
  lathe(
    'shield grip',
    10,
    [
      [-0.057, 0.001, 0.001, 0.6],
      [-0.057, 0.016, 0.0175, 0.7],
      [-0.0545, 0.0205, 0.0225, 0.95],
      [-0.03, 0.0214, 0.0234, 0.9],
      [0, 0.022, 0.024, 0.8],
      [0.03, 0.0214, 0.0234, 0.9],
      [0.0545, 0.0205, 0.0225, 0.95],
      [0.057, 0.016, 0.0175, 0.7],
      [0.057, 0.001, 0.001, 0.6],
    ],
    { lines: at(parts(8), 2, [0, 2, 6, 8]) },
  );
// (and of a shield that lies somewhere with nobody to it: the two loops an arm goes through)
export const shieldStrapsG = () =>
  several('shield straps', () =>
    [
      [-0.065, 0.026, 0.056],
      [0.085, 0.017, 0.05],
    ].map(([y0, w, r], k) =>
      form(
        'shield strap ' + k,
        even(10, 2, 5),
        even(2, 2, 2),
        (u, v) => {
          // (round the forearm, from the boards and back: along the arm is y here)
          const a = lerp(-0.42, PI + 0.42, u);
          return {
            at: [-0.078 - Math.sin(a) * r * 1.1 + 0.055, y0 + (v * 2 - 1) * w, Math.cos(a) * r],
            uv: [u, v * 0.3],
            c: v === 0.5 ? 1 : 0.8,
          };
        },
        { down: true },
      ),
    ),
  );

// ==== a maul: its haft along +z to `len`, a head of iron with bands round it. Colours: the wood, the leather on it, the iron, its bands.
export const maulHaftG = (len) =>
  several('maul haft ' + len, () => [
    lathe(
      'maul stick ' + len,
      10,
      [
        [-0.17, 0.001, 0.001, 0.7, 0],
        [-0.17, 0.026, 0.026, 0.9, 0],
        [-0.14, 0.03, 0.03, 1, 0],
        [-0.12, 0.0255, 0.0255, 0.8, 0],
        [len * 0.5, 0.0235, 0.0235, 1, 0],
        [len + 0.16, 0.0245, 0.0245, 1, 0],
        [len + 0.2, 0.02, 0.02, 0.8, 0],
        [len + 0.2, 0.001, 0.001, 0.8, 0],
      ],
      {
        uv: [1, 3],
        lines: at(
          Array.from({ length: 8 }, (_, i) => i / 7),
          [0, 1, 2, 3, 5, 6, 7],
          [1, 6, 7],
        ),
      },
    ),
    lathe(
      'maul grip',
      10,
      Array.from({ length: 23 }, (_, i) => [
        lerp(-0.1, 0.2, i / 22),
        0.0275 + 0.0016 * (i % 2),
        0.0275 + 0.0016 * (i % 2),
        i % 2 ? 1.05 : 0.62,
        1,
      ]),
      {
        uv: [1, 2],
        cap: false,
        lines: at(
          Array.from({ length: 23 }, (_, i) => i / 22),
          [0, 11, 22],
          [0, 22],
        ),
      },
    ),
  ]);
const block = (key, z0, X, Y, Zs, sq, a) =>
  // a block of iron lying across the haft: along y, `X` by `Zs` in section, its edges knocked round
  form(
    key,
    even(24, 2, 3),
    at([0, 0.012, 0.05, 0.5, 0.95, 0.988, 1], [0, 1, 2, 4, 5, 6], [0, 1, 5, 6]),
    (u, v, i, j) => {
      const t = u * TURN,
        o = Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** (2 / sq),
        s = Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** (2 / sq),
        k = [0, 0.9, 1, 0.97, 1, 0.9, 0][j],
        dent = 1 - 0.02 * Math.sin(t * 5 + v * 9);
      return {
        at: [o * X * k * dent, lerp(-Y, Y, v), z0 + s * Zs * k * dent],
        uv: [u * 2, v * 1.4],
        a,
        c: [0.86, 0.95, 1.14, 1, 1.14, 0.95, 0.86][j],
      };
    },
    { down: true },
  );
export const maulHeadG = (len) =>
  several('maul head ' + len, () => [
    block('maul block ' + len, len, 0.066, 0.235, 0.146, 6, 0),
    ...[-0.15, 0, 0.15].map((y, i) =>
      form(
        `maul band ${len} ${i}`,
        even(24, 2, 3),
        at([-1, -0.98, -0.9, 0.9, 0.98, 1], [0, 1, 4, 5], [0, 1, 4, 5]),
        (u, v, _, j) => {
          const t = u * TURN,
            o = Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** (2 / 6),
            s = Math.sign(Math.sin(t)) * Math.abs(Math.sin(t)) ** (2 / 6),
            lift = [-0.004, 0.005, 0.0075, 0.0075, 0.005, -0.004][j],
            w = i === 1 ? 0.046 : 0.022;
          return {
            at: [o * (0.066 + lift), y + v * w, len + s * (0.146 + lift)],
            uv: [u * 2, v * 0.2],
            a: 1,
            c: [0.4, 0.9, 1.12, 1.12, 0.9, 0.4][j],
          };
        },
        { down: true },
      ),
    ),
  ]);
// ==== a javelin, `len` over all, its middle at the hand: its shaft, bound where it is held, and the head on it
export const javelinG = (from, to) =>
  lathe(
    `javelin ${from} ${to}`,
    8,
    [
      [from, 0.001, 0.001, 0.7],
      [from, 0.0085, 0.0085, 0.9],
      [from + 0.3, 0.0125, 0.0125, 1],
      [-0.075, 0.0135, 0.0135, 0.95],
      [-0.07, 0.0168, 0.0168, 0.62, 1],
      [-0.035, 0.0172, 0.0172, 1.05, 1],
      [0, 0.0168, 0.0168, 0.7, 1],
      [0.035, 0.0172, 0.0172, 1.05, 1],
      [0.07, 0.0168, 0.0168, 0.62, 1],
      [0.075, 0.0138, 0.0138, 0.95],
      [to - 0.02, 0.0122, 0.0122, 1],
      [to, 0.0145, 0.0145, 0.6, 1],
      [to + 0.02, 0.012, 0.012, 0.9, 1],
    ],
    {
      uv: [1, 6],
      lines: at(
        Array.from({ length: 13 }, (_, i) => i / 12),
        [0, 1, 3, 4, 6, 8, 9, 10, 12],
        [1, 6, 12],
      ),
    },
  );
export const spearheadG = (z) =>
  keep('spearhead ' + z, () => {
    const P = [],
      ix = [],
      ring = [
        [0, 0.0125, 0.0125],
        [0.045, 0.0085, 0.0085],
        [0.085, 0.006, 0.029],
        [0.215, 0.0008, 0.0008],
      ];
    for (let i = 1; i < ring.length; i++)
      for (let k = 0; k < 4; k++) {
        const n = P.length,
          q = (r, m) => {
            const [s, x, y] = r;
            return [
              [0, y, z + s],
              [x, 0, z + s],
              [0, -y, z + s],
              [-x, 0, z + s],
            ][m % 4];
          },
          v = [q(ring[i - 1], k), q(ring[i - 1], k + 1), q(ring[i], k + 1), q(ring[i], k)];
        for (const p of v) P.push({ at: p, uv: [p[1] * 5, p[2] * 2], c: k % 2 ? 0.92 : 1.05 });
        ix.push(n, n + 2, n + 1, n, n + 3, n + 2);
      }
    return shapeOf(P, ix);
  });

// ==== a belt: round what he has on, `on(a, y)` how far out that is; its colours: the leather, and the metal of its buckle. Metres from the
// hips' joint; bones: the hips, and the loose of them, which its end goes with. `clear`: how much farther out that hangs, over a cloth.
export const beltG = (key, on, w = 0.024, up = 0, clear = 0) =>
  several('belt ' + key, () => {
    const strap = form(
        'belt strap ' + key,
        even(40, 2, 4, 12),
        at([-1, -0.97, -0.8, 0, 0.8, 0.97, 1], [0, 1, 5, 6], [0, 6]),
        (u, v, i, j) => {
          const a = (u - 0.5) * TURN,
            far = OFF.far, // (from there one flat band, and its edges are not seen)
            h = far ? 0.006 : [0, 0.0045, 0.006, 0.0062, 0.006, 0.0045, 0][j],
            y = BELT + up + v * w - 0.006 * Math.cos(a),
            r = on(a, BELT) + 0.002 + h;
          return {
            at: [Math.sin(a) * r, y, Math.cos(a) * r],
            uv: [u * 4, v * 0.1],
            c: far ? 0.88 : [0.4, 0.8, 0.86, 1.02, 0.86, 0.8, 0.4][j],
            much: 0,
          };
        },
      ),
      r0 = on(0, BELT) + 0.0095,
      sq = (x) => Math.sign(x) * Math.abs(x) ** 0.5,
      frame = form(
        'belt buckle ' + key,
        even(24, 2, 4, SQUARE),
        even(6, 2, 3),
        (u, v) => {
          const a = -u * TURN,
            q = v * TURN,
            t = 0.0045;
          return {
            at: [
              sq(Math.cos(a)) * (0.031 + t * Math.cos(q)),
              BELT + up - 0.006 + sq(Math.sin(a)) * (w + 0.0065 + t * Math.cos(q)),
              r0 + t * 1.2 * Math.sin(q),
            ],
            a: 1,
            c: lerp(0.62, 1.12, 0.5 + 0.5 * Math.sin(q)),
          };
        },
        { down: true },
      ),
      tongue = form('belt tongue ' + key, even(6, 2, 3), even(3, 3, 3), (u, v) => {
        const a = u * TURN;
        return {
          at: [lerp(-0.031, 0.034, v), BELT + up - 0.006 + Math.cos(a) * 0.0038, r0 + 0.005 + Math.sin(a) * 0.0036],
          a: 1,
          c: 1.05,
        };
      }),
      // (what is left of it, tucked under and hanging)
      end = form(
        'belt end ' + key,
        even(4, 2, 4),
        even(8, 2, 4),
        (u, v) => {
          const e = u * 2 - 1,
            y = BELT - 0.02 - 0.13 * v,
            a = -0.3 - 0.06 * v,
            // (clear of the skirt of whatever he wears, which stands out below)
            r = on(a, Math.min(BELT, Math.max(y, -0.09))) + 0.012 + 0.046 * Math.sin((v * PI) / 2) + clear * v,
            k = v > 0.9 ? 0.55 : 1,
            x = Math.sin(a) * r + e * (w - 0.004) * k;
          return {
            at: [x, y, Math.cos(a) * r + 0.002 * (1 - e * e)],
            uv: [u * 0.2, v],
            c: lerp(0.5, 1, sm(0, 0.15, v)) * (Math.abs(e) > 0.9 ? 0.8 : 1),
            much: v,
          };
        },
        { down: true },
      );
    return [strap, frame, tongue, end];
  });
// a pouch hung on it, at `a` round him: a soft bag, and a lid that comes over it from the back and is buttoned down in front. Its colours as
// the belt's.
export const pouchG = (key, a0, r0, size = 1) =>
  several('pouch ' + key, () => {
    const soft = (t, n) => Math.sign(t) * Math.abs(t) ** (2 / n),
      place = (x, y, z) => [
        Math.sin(a0) * (r0 + z * size) + Math.cos(a0) * x * size,
        BELT - 0.012 + y * size,
        Math.cos(a0) * (r0 + z * size) - Math.sin(a0) * x * size,
      ],
      // on the bag: `a` round it (a quarter of the way round: the middle of its front), `v` up it, `off` it
      bag = (a, v, off = 0) => {
        const e = (v - 0.5) * PI,
          k = Math.max(0, Math.cos(e)) ** 0.42 * (1 + 0.16 * bell(v - 0.3, 0.25));
        return place(
          -soft(Math.cos(a), 3) * (0.05 * k + off),
          -0.055 + soft(Math.sin(e), 2.6) * (0.055 + off),
          0.024 + soft(Math.sin(a), 2.6) * (0.026 * k + off),
        );
      },
      LOW = 0.4; // (how far up it the lid comes down to)
    return [
      form(
        'pouch bag ' + key,
        even(20, 2, 4, SQUARE),
        at([0, 0.06, 0.16, 0.3, 0.42, 0.58, 0.72, 0.84, 0.93, 1], [0, 1, 2, 3, 4, 6, 7, 9], [0, 2, 4, 7, 9]),
        (u, v) => {
          const a = u * TURN;
          return {
            at: bag(a, v),
            uv: [u * 1.4, v * 0.6],
            c:
              lerp(0.6, 1.04, v * 1.4) *
              lerp(1, 0.8, pleat(a * 1.3 + v) * bell(v - 0.2, 0.2)) *
              lerp(0.62, 1, sm(0.02, 0.12, LOW - v)),
          };
        },
      ),
      form(
        'pouch lid ' + key,
        even(16, 2, 4, [0, 0.277, 0.723, 1]),
        at([0, 0.16, 0.34, 0.55, 0.78, 0.93, 0.98, 1], [0, 1, 2, 4, 5, 7], [0, 2, 4, 6]),
        (u, v, i, j) => {
          const e = u * 2 - 1,
            a = PI * (0.5 + 0.56 * e);
          return {
            at: bag(a, lerp(1, LOW + 0.2 * Math.abs(e) ** 2.4, Math.min(1, v)), j === 7 ? -0.001 : 0.0036),
            uv: [u * 0.7, v * 0.4],
            c: (j === 7 ? 0.45 : j === 6 ? 1.16 : 1) * lerp(1.06, 0.94, v) * lerp(1, 0.84, sm(0.8, 1, Math.abs(e))),
          };
        },
        { down: true },
      ),
      fine(
        form('pouch stud ' + key, even(8, 1, 1), at([1, 0.6, 0], 1, 1), (u, v) => {
          const t = u * TURN,
            q = v * 0.0072;
          return {
            at: place(Math.cos(t) * q, -0.062 + Math.sin(t) * q, 0.0572 + (1 - v * v) * 0.005),
            a: 1,
            c: v ? 0.95 : 1.2,
          };
        }),
      ),
    ];
  });
// (behind him it lies on the hoops of his armour, or the hem of a jerkin, and goes with them that far down: a thigh drawn up took it in
// through them)
const hangs = (x, y, back) => bendsLegs(x, back ? lerp(0.3 * y, y, sm(-0.07, -0.22, y)) : y);

// ==== the tabard: a cloth hung over his head, before and behind, and belted: over the breastplate, metres from the hips' joint. The upper part
// of one side of it (bones: hips, spine, chest) and what hangs below the belt (hips, thighs, shins). `mantle`: only as far up as shows.
const TW = 0.152; // (half its width)
// (what hangs below the belt: how far off him, by how far down it is)
const skirtOff = (fem, back, y, v) =>
  trunkR(fem, back ? PI : 0, Math.max(y, -0.09), lerp(0.034, 0.05, sm(0.03, 0.12, v))) +
  0.04 * Math.sin((clamp(v * 1.5, 0, 1) * PI) / 2);
// (it goes on down under the belt, inside what hangs from there: he stoops, and it is drawn up out of the belt and not clear of it)
const TUCK = [-0.075, -0.035];
const UP = at(
  [...TUCK, ...Array.from({ length: 17 }, (_, i) => i / 16)],
  [0, 1, 2, 4, 6, 8, 10, 12, 14, 16, 18],
  [0, 2, 6, 10, 14, 18],
);
export const tabardG = (fem, back) =>
  form(`tabard ${!!fem} ${!!back}`, even(14, 2, 7), UP, (u, v0) => {
    const e = (u * 2 - 1) * (back ? -1 : 1),
      v = Math.max(0, v0),
      in_ = v0 < 0,
      // (its top is cut to the slope of his shoulders)
      y = in_ ? BELT - 0.012 + v0 : lerp(BELT - 0.012, (back ? 0.634 : 0.644) - 0.052 * sm(0.45, 1, Math.abs(e)), v),
      w = TW * lerp(1, 0.86, sm(0.42, 0.62, y)) * (fem ? 0.94 : 1),
      x = e * w,
      low = sm(0.3, 0.12, y),
      fold = pleat(e * 2.1 + 0.35 * Math.sin(y * 13 + e * 2) + 0.5),
      long = pleat(e * 1.1 + 0.9 * y * Math.sign(e) + 0.2),
      z =
        breastZ(fem, x, Math.max(y, 0.105), back, 0.0115) +
        0.021 * low * bell(y - 0.125, 0.055) + // (full over the belt: the hoops of his armour are close under it there as he stoops)
        0.009 * low * (fold - 0.5) +
        0.004 * (1 - low) * (long - 0.5),
      under = in_ ? skirtOff(fem, back, y, (BELT - y) / 0.4) * Math.sqrt(1 - (x / 0.31) ** 2) - 0.0035 : 9,
      // (over the hollow under the ribs it hangs, and does not follow it in)
      ease = 0.012 * bell(y - 0.2, 0.09),
      [b0, b1, b2] = bendsTrunk(y);
    return {
      at: [x, y, (back ? -1 : 1) * Math.min(z + ease, under)],
      uv: [u, v],
      c:
        lerp(1, fold ** 0.7, 0.5 * low) *
        lerp(1, long, 0.12 * (1 - low)) *
        lerp(0.5, 1, sm(BELT, BELT + 0.045, y)) *
        lerp(1, 0.7, sm(0.56, 0.64, y)),
      on: [b0, b1, b2],
    };
  });
export const tabardSkirtG = (fem, back) =>
  form(
    `tabard skirt ${!!fem} ${!!back}`,
    even(12, 2, 6, 4),
    at([0, 0.06, 0.14, 0.25, 0.37, 0.5, 0.63, 0.76, 0.88, 1, 1.0001], [0, 2, 4, 6, 8, 9, 10], [0, 2, 4, 6, 9]),
    (u, v0, i, j) => {
      const v = Math.min(1, v0),
        e = (u * 2 - 1) * (back ? -1 : 1),
        len = 0.45 - 0.1 * Math.abs(e),
        y = lerp(BELT, BELT - len, v),
        x = e * lerp(TW * 0.96, TW * 1.05, v),
        fold = pleat(e * 1.5 + 0.2 * Math.sin(v * 4 + e) + 0.5 + (back ? 0.25 : 0)),
        z =
          skirtOff(fem, back, y, v) * Math.sqrt(Math.max(0.1, 1 - (x / 0.31) ** 2)) +
          (0.004 + 0.02 * v) * (fold - 0.35) -
          (j === 10 ? 0.006 : 0);
      return {
        at: [x, y, (back ? -1 : 1) * z],
        uv: [u, 1 - (v * len) / 0.45],
        c: lerp(1, fold ** 0.8, 0.28 + 0.24 * v) * lerp(0.45, 1, sm(0.03, 0.2, v)) * (j === 10 ? 0.4 : 1),
        on: hangs(x, y, back),
      };
    },
    { down: true },
  );
// its two shoulders, from front to back beside his neck (from far off nothing of them shows between the mail and the plates)
export const tabardTopG = (fem) =>
  fine(
    several('tabard top' + !!fem, () =>
      [1, -1].map((s) =>
        form(
          `tabard top ${!!fem} ${s}`,
          even(4, 2, 4),
          even(8, 2, 4),
          (u, v) => {
            const t = lerp(-1.18, 1.18, v), // (from behind to before, over the top)
              x = s * lerp(0.082, 0.132, s > 0 ? u : 1 - u) * (fem ? 0.92 : 1),
              high = 0.643 - 0.35 * (Math.abs(x) - 0.08),
              // (each end goes in under the cloth before and behind)
              h = 0.014 - 0.012 * sm(0.7, 1.18, Math.abs(t)),
              z = t > 0 ? breastZ(fem, x, 0.6, false, h) : breastZ(fem, x, 0.61, true, h);
            return {
              at: [x, high - 0.07 * (1 - Math.cos(t)), (Math.sin(t) * z) / 0.92],
              uv: [0.02, 0.3 + 0.4 * v],
              c: lerp(1, 0.8, Math.abs(t) / 1.18),
              on: [0, 0, 1],
            };
          },
          { down: true },
        ),
      ),
    ),
    { mid: true },
  );
// how far out a belt lies over a breastplate and a tabard
export const plateR = (fem) => (a, y) =>
  Math.max(breastR(fem, a, Math.max(y, 0.1), 0.014), trunkR(fem, a, y, 0.032)) +
  0.022 * sm(0.28, 0.6, Math.abs(Math.cos(a)));

// ==== a satchel at his left hip, on a strap over his right shoulder (straps.js); its colours: the leather, and what it is buckled with
export const satchelG = (key, r0) =>
  several('satchel ' + key, () => {
    const a0 = 1.42,
      place = (x, y, z) => [
        Math.sin(a0) * (r0 + z) + Math.cos(a0) * x,
        -0.075 + y - 0.1 * x * x,
        Math.cos(a0) * (r0 + z) - Math.sin(a0) * x,
      ],
      soft = (t, n) => Math.sign(t) * Math.abs(t) ** (2 / n);
    return [
      form(
        'satchel bag ' + key,
        even(28, 2, 4),
        at([0, 0.04, 0.1, 0.2, 0.34, 0.5, 0.66, 0.8, 0.9, 0.96, 1], [0, 2, 3, 5, 7, 8, 10], [0, 2, 5, 8, 10]),
        (u, v) => {
          const a = u * TURN,
            e = (v - 0.5) * PI,
            k = Math.max(0, Math.cos(e)) ** 0.3,
            belly = 1 + 0.2 * bell(v - 0.3, 0.26),
            crease = pleat(a * 0.9 + v * 1.3);
          return {
            at: place(
              soft(Math.cos(a), 3.6) * -0.1 * k,
              soft(Math.sin(e), 3) * 0.088,
              0.034 + soft(Math.sin(a), 2.8) * 0.033 * k * (Math.sin(a) > 0 ? belly : 0.9) + 0.003 * (crease - 0.5) * k,
            ),
            uv: [u * 2.4, v * 0.9],
            c: lerp(0.6, 1.02, sm(0, 0.35, v)) * lerp(0.86, 1.03, crease),
            b: 1,
            k: 0.35 * (1 - v),
          };
        },
      ),
      form(
        'satchel flap ' + key,
        even(14, 2, 7),
        at([0, 0.08, 0.18, 0.3, 0.45, 0.6, 0.75, 0.88, 0.95, 0.985, 1], [0, 2, 4, 6, 8, 9, 10], [0, 3, 6, 10]),
        (u, v, i, j) => {
          const e = u * 2 - 1,
            l = 0.135 - 0.03 * e ** 4,
            s = v * l,
            d = Math.min(l - s, (1 - Math.abs(e)) * 0.105);
          return {
            at: place(
              e * 0.106,
              0.088 + 0.006 * bell(s - 0.03, 0.03) - Math.max(0, s - 0.045),
              lerp(0.004, 0.0745, sm(0, 0.062, s)) +
                0.006 * bell(s - 0.09, 0.05) -
                0.006 * e ** 4 -
                (j === 10 ? 0.006 : 0),
            ),
            uv: [u, v * 0.7],
            c: (d < 0.002 ? 0.5 : 1) * lerp(1, 1.14, bell(d - 0.004, 0.003)) * lerp(1, 0.68, bell(d - 0.011, 0.002)),
            b: 1,
            k: 0.2,
          };
        },
        { down: true },
      ),
      ...[-0.052, 0.052].map((x, n) =>
        form(
          `satchel tab ${key} ${n}`,
          at([-1, -0.85, 0.85, 1], [0, 3], [0, 3]),
          at([0, 0.1, 0.9, 1], [0, 3], [0, 3]),
          (u, v, i, j) => ({
            at: place(x + u * 0.0105, lerp(0.0, -0.06, v), 0.0815 - 0.012 * v * v - ((i % 3) * (j % 3) ? 0 : 0.004)),
            uv: [u * 0.1, v * 0.4],
            c: (i % 3) * (j % 3) ? 0.82 : 0.45,
          }),
          { down: true },
        ),
      ),
      ...[-0.052, 0.052].map((x, n) =>
        fine(
          form(`satchel buckle ${key} ${n}`, even(12, 2, 4), even(4, 2, 2), (u, v) => {
            const a = u * TURN,
              q = v * TURN,
              sq = (t) => Math.sign(t) * Math.abs(t) ** 0.5;
            return {
              at: place(
                x + sq(Math.cos(a)) * (0.0125 + 0.0024 * Math.cos(q)),
                -0.026 + sq(Math.sin(a)) * (0.0105 + 0.0024 * Math.cos(q)),
                0.0828 + 0.0026 * Math.sin(q),
              ),
              a: 2,
              c: lerp(0.7, 1.1, 0.5 + 0.5 * Math.sin(q)),
            };
          }),
        ),
      ),
    ];
  });

// ==== a case of javelins on his back: metres from its own joint, its mouth up; colours: the leather, the wood of them, the iron
export const quiverG = () =>
  several('quiver', () => {
    const up = (g) => g, // (they are made along z: `stand` turns them up)
      stand = (list, x, z, y0) =>
        list.map((g) => {
          const c = g.clone(),
            p = c.attributes.position,
            n = c.attributes.normal;
          c.userData = { ...g.userData };
          for (let i = 0; i < p.count; i++) {
            p.setXYZ(i, p.getX(i) + x, p.getZ(i) + y0, -p.getY(i) + z);
            n.setXYZ(i, n.getX(i), n.getZ(i), -n.getY(i));
          }
          return up(c);
        }),
      tinted = (g, a, b) => {
        const c = g.clone(),
          t = c.attributes.aTint;
        c.userData = { ...g.userData };
        for (let i = 0; i < t.count; i++) {
          const w = t.getX(i) ? b : a;
          t.setX(i, w);
          t.setY(i, w);
        }
        return c;
      };
    const box = lathe(
      'quiver case',
      14,
      [
        [-0.245, 0.001, 0.001, 0.6, 0],
        [-0.245, 0.044, 0.036, 0.7, 0],
        [-0.236, 0.05, 0.042, 1.08, 0],
        [-0.19, 0.053, 0.045, 1, 0],
        [-0.185, 0.056, 0.048, 0.55, 0],
        [-0.178, 0.058, 0.05, 1.05, 0],
        [-0.155, 0.058, 0.05, 1.02, 0],
        [-0.148, 0.055, 0.047, 0.55, 0],
        [0.12, 0.066, 0.055, 1, 0],
        [0.126, 0.07, 0.059, 0.55, 0],
        [0.133, 0.0725, 0.0615, 1.05, 0],
        [0.158, 0.0725, 0.0615, 1.02, 0],
        [0.165, 0.069, 0.058, 0.55, 0],
        [0.222, 0.072, 0.061, 1, 0],
        [0.231, 0.076, 0.065, 1.14, 0],
        [0.236, 0.074, 0.063, 1.05, 0],
        [0.234, 0.066, 0.055, 0.3, 0],
        [0.15, 0.06, 0.05, 0.12, 0],
      ],
      {
        sq: 2.2,
        cap: false,
        uv: [1.4, 1.6],
        lines: at(
          Array.from({ length: 18 }, (_, i) => i / 17),
          [0, 1, 2, 5, 6, 8, 11, 12, 14, 15, 17],
          [0, 2, 8, 15, 17],
        ),
      },
    );
    const shaft = tinted(javelinG(-0.7, 0.28), 1, 0),
      head = tinted(spearheadG(0.28), 2, 2);
    return [
      ...stand([box], 0, 0, 0),
      ...[
        [-0.024, 0.012, 0.47],
        [0.027, 0.016, 0.52],
        [0.002, -0.026, 0.43],
      ].flatMap(([x, z, y]) => stand([shaft, head], x, z, y)),
    ];
  });

// ==== the long cloth a raider hangs from his belt, before and behind: metres from the hips' joint; bones as a skirt's. Its colours: the
// cloth, the dust on it, and the band along its foot.
// How far out from him it hangs, by how far it has come down from his belt: under that as far as the buckle comes, and then clear of what he
// has on there. `over`: a leather coat, a tunic, that under bronze, or plate.
const loinOver = {
  coat: spline([
    [0, 0.023],
    [0.038, 0.031],
    [0.055, 0.042],
    [0.085, 0.057],
    [0.12, 0.072],
    [0.175, 0.087],
    [0.205, 0.0915],
    [0.3, 0.1],
    [0.415, 0.1095],
    [0.56, 0.113],
  ]),
  tunic: spline([
    [0, 0.018],
    [0.036, 0.026],
    [0.06, 0.038],
    [0.1, 0.051],
    [0.2, 0.077],
    [0.3, 0.097],
    [0.415, 0.109],
    [0.56, 0.113],
  ]),
  bronze: (s) => loinOver.tunic(s) + 0.01,
  plate: (s) => 0.046 + 0.055 * Math.sin((clamp((s / LOIN) * 1.25, 0, 1) * PI) / 2),
};
const LOIN = 0.56; // (how long it is)
const RAGS = [-1, -0.714, -0.428, -0.143, 0.143, 0.428, 0.714, 1].map((e) => (e + 1) / 2); // (across it: the points of its foot)
export const hangingG = (fem, back, over) =>
  form(
    `hanging ${!!fem} ${!!back} ${over}`,
    even(14, 2, 7, RAGS),
    at(
      [0, 0.064, 0.1, 0.152, 0.214, 0.31, 0.42, 0.53, 0.64, 0.75, 0.85, 0.905, 0.91, 0.955, 1, 1.0001],
      [0, 1, 3, 5, 7, 9, 11, 12, 14, 15],
      [0, 3, 6, 11, 12, 14],
    ),
    (u, v0, i, j) => {
      const v = Math.min(1, v0),
        e = (u * 2 - 1) * (back ? -1 : 1),
        len = LOIN * (1 - 0.04 * Math.sin(e * 4 + (back ? 2 : 0)) - 0.03 * Math.sin(e * 11)),
        y = BELT - len * v,
        x = e * lerp(0.112, 0.152, v ** 0.8),
        fold = pleat(e * 1.9 + 0.3 * Math.sin(v * 5 + e * 2) + 0.4 + (back ? 0.3 : 0)),
        out = trunkR(fem, back ? PI : 0, Math.max(y, -0.09), loinOver[over](len * v)),
        z =
          out * Math.sqrt(Math.max(0.1, 1 - (x / 0.34) ** 2)) +
          (0.005 + 0.026 * v) * (fold - 0.5) -
          (j === 15 ? 0.006 : 0),
        band = j >= 12;
      return {
        at: [x, y, (back ? -1 : 1) * z],
        uv: [(u * 0.28) / 0.08, (v * len) / 0.08],
        a: band ? 2 : 0,
        b: band ? 2 : 1,
        k: band ? 0 : clamp(0.2 + 0.7 * sm(0.45, 1, v) * (0.6 + 0.4 * Math.sin(x * 60 + v * 9)), 0, 1),
        c: lerp(1, fold ** 0.8, 0.34 + 0.24 * v) * lerp(0.45, 1, sm(0.05, 0.17, v)) * (j === 15 ? 0.4 : 1),
        // (with his legs exactly as what is under it goes with them. Over plate: the hoops hardly do, the plate of his thigh does wholly, and
        // either came out through it)
        on:
          over === 'plate'
            ? back
              ? hangs(x, y, true)
              : bendsLegs(x, y * lerp(0.3, 1, sm(-0.06, -0.14, y)))
            : bendsLegs(x, y, -0.45, over === 'coat' ? jackLeg(y) : 0),
      };
    },
    { down: true },
  );

// ==== a cape: one cloth from his shoulders down over a chain of joints (`n` of them, 0.3 m apart from `CAPE_AT`; char.js swings them).
// Metres from the chest's joint; bones: the chest, then the chain. Colours: the cloth, its dust, its hem. `torn`: it ends in rags.
export const CAPE_AT = [0, 0.33, -0.15],
  LINK = 0.3;
export const capeG = (n, torn, plated) => {
  const len = n * LINK + (torn ? 0.02 : 0.0),
    rows = n * 5 + 3,
    V = Array.from({ length: rows + 1 }, (_, i) => i / rows),
    lines = torn ? V : [...V.slice(0, -1), 1 - 0.028 / len, 1 - 0.0275 / len, 1];
  const last = lines.length - 1;
  return form(
    `cape ${n} ${!!torn} ${!!plated}`,
    even(28, 2, 4),
    at(
      lines,
      lines.map((_, i) => i).filter((i) => i % 2 === 0 || i > last - (torn ? 1 : 3)),
      lines
        .map((_, i) => i)
        .filter((i) => (i % 5 === 0 && (torn || i < last - 2)) || i === 1 || i === 3 || i > last - (torn ? 1 : 3)),
    ),
    (u, v, i, j) => {
      const e = u * 2 - 1, // (from his right to his left)
        k = Math.abs(e),
        // (the rags: where one is torn from the next it is short)
        tear = torn
          ? 0.34 * (0.5 + 0.5 * Math.sin(e * 9.5 + 1)) * (0.6 + 0.4 * Math.sin(e * 23)) + 0.05 * Math.sin(e * 61)
          : 0.03 * Math.sin(e * 7),
        s = v * len * (1 - tear * (torn ? 0.5 : 0.06) * v ** 2),
        // (from the points of his shoulders: it is drawn in there, over the top of them, and falls straight behind)
        up = sm(0.16, 0, s),
        half = lerp(0.205, 0.3, sm(0.05, 1.1, s)) + (plated ? 0.016 : 0.007),
        // (and clear of what is under it: the blades of his shoulders, and the hoops below his belt)
        over = plated
          ? 0.022 + 0.022 * sm(0, 0.14, s) + 0.042 * sm(0.26, 0.6, s) + 0.034 * sm(0.52, 0.85, s)
          : 0.012 + 0.05 * sm(0.4, 0.8, s),
        fold = pleat(e * 3.6 + 0.35 * Math.sin(e * 5 + 2) + 0.18 * Math.sin(s * 6) * Math.sin(e * 3) + 0.5),
        deep = 0.007 + 0.034 * sm(0, 0.7, s),
        x = e * half,
        wrap = (0.105 + over) * k ** 2.4 * lerp(1, 0.62, sm(0, 0.5, s)), // (round his sides a little)
        y = CAPE_AT[1] + 0.045 * up * (1 - k ** 3) - 0.03 * k ** 2 * up - s,
        // (from close behind his collar, down over the blades of his shoulders and what he wears there: hung straight from where the
        // blades stand it was a fin behind his neck, from the side. Owner, 23 Dec 2026)
        near = sm(0.15, 0, s),
        hung =
          CAPE_AT[2] - over + wrap + (plated ? 0.022 : 0.03) * up + 0.06 * near * (1 - k ** 4) - deep * (fold - 0.35),
        lain =
          -breastZ(
            false,
            x,
            Math.min(y + 0.27, 0.622),
            true,
            (plated ? 0.042 : 0.022) * lerp(0.6, 1, sm(0, 0.045, s)),
          ) * lerp(0.88, 1, Math.max(k, sm(0, 0.045, s))),
        z = lerp(hung, Math.min(hung, lain), sm(0.24, 0.1, s)),
        // which of the chain it goes with
        t = s / LINK,
        on = Array(n + 1).fill(0);
      if (t < 0.25) {
        const w = sm(0.25, 0, t) * lerp(0.75, 1, k);
        on[0] = w;
        on[1] = 1 - w;
      } else {
        const q = Math.min(n - 1, Math.floor(t)),
          f = t - q,
          // (shared with the next all the way along it: bent over any less it broke, as card does, where it comes to the floor)
          a = sm(0.5, 1.5, f),
          b = sm(0.5, -0.5, f);
        on[q + 1] += 1;
        if (q + 1 < n) {
          on[q + 2] += a;
          on[q + 1] -= a;
        }
        if (q > 0) {
          on[q] += b;
          on[q + 1] -= b;
        }
      }
      const hem = !torn && j >= last - 1;
      return {
        at: [x, y, z],
        uv: [(e * half) / 0.08, s / 0.08],
        a: hem ? 2 : 0,
        b: hem ? 2 : 1,
        k: hem ? 0 : clamp(0.12 + 0.75 * sm(0.55, 1, v) * (0.6 + 0.4 * Math.sin(e * 17 + s * 9)), 0, 1),
        c: lerp(1, fold ** 0.8, 0.45 + 0.15 * sm(0, 0.6, s)) * (j === last - 2 && !torn ? 0.7 : 1),
        on,
      };
    },
  );
};
// what holds it: a brooch at each shoulder, and (`corded`) a cord across his chest from one to the other; metres from the chest's joint;
// colours: the metal, the cord
export const capePinsG = (fem, corded) =>
  several(`cape pins ${!!fem} ${!!corded}`, () => [
    ...[1, -1].map((s) =>
      form(
        `cape pin ${!!fem} ${s}`,
        even(14, 2, 4),
        at([1, 0.92, 0.72, 0.66, 0.4, 0], [0, 1, 3, 5], [0, 3, 5]),
        (u, v) => {
          const t = u * TURN,
            x = s * 0.132 * (fem ? 0.9 : 1),
            y = 0.292,
            o = v * 0.0235,
            z = breastZ(fem, x, y + 0.27, false, 0.014);
          return {
            at: [
              x + Math.cos(t) * o * 0.92,
              y + Math.sin(t) * o,
              z - Math.abs(Math.cos(t)) * o * 0.35 + 0.0125 * (1 - v ** 3) + 0.003 * bell(v - 0.92, 0.06),
            ],
            c: v === 1 ? 0.5 : v === 0.66 ? 0.6 : 1.05,
          };
        },
      ),
    ),
    ...(corded
      ? [
          form(
            'cape cord' + !!fem,
            even(18, 2, 6),
            even(6, 2, 3),
            (u, v) => {
              const e = u * 2 - 1,
                x = e * 0.12 * (fem ? 0.9 : 1),
                q = v * TURN,
                y = 0.292 - 0.03 * (1 - e * e),
                z = breastZ(fem, x, y + 0.27, false, 0.019),
                r = 0.0052;
              return {
                at: [x, y + r * Math.cos(q), z + r * Math.sin(q)],
                uv: [u * 9 + v * 0.5, u * 9 - v * 0.5],
                a: 1,
                c: lerp(0.55, 1.1, 0.5 + 0.5 * Math.sin(q)),
              };
            },
            { down: true },
          ),
        ]
      : []),
  ]);

// ==== a glaive's blade, along +z from `z0`: one edge, and a back; in flat faces, as a sword's
export const glaiveG = (z0) =>
  keep('glaive ' + z0, () => {
    const P = [],
      ix = [],
      R = [
        // (along it, where its back is, its ridge and its edge, and half how thick)
        [0, -0.022, -0.004, 0.026, 0.011],
        [0.1, -0.044, -0.012, 0.056, 0.0105],
        [0.3, -0.044, -0.004, 0.074, 0.0095],
        [0.56, -0.03, 0.014, 0.086, 0.008],
        [0.8, 0.004, 0.04, 0.09, 0.006],
        [0.96, 0.052, 0.072, 0.092, 0.0035],
        [1.03, 0.096, 0.096, 0.096, 0.0004],
      ];
    for (const s of [1, -1])
      for (let i = 1; i < R.length; i++)
        for (const [m, n, c] of [
          [1, 2, 0.8],
          [2, 3, 1.08],
        ]) {
          const q = (r, j) => [j === 2 ? s * r[4] : j === 1 ? s * r[4] * 0.6 : 0, r[j], z0 + r[0]],
            four = [q(R[i - 1], m), q(R[i - 1], n), q(R[i], n), q(R[i], m)],
            k = P.length;
          for (const p of s > 0 ? four : four.reverse()) P.push({ at: p, uv: [p[1] * 5, p[2] * 1.5], c });
          ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
        }
    return shapeOf(P, ix);
  });

// ==== what grows out of the Usurper and his guard: a crystal standing on its root, 1 tall, six-sided and slanted at the point. Its faces
// each in one tone, dark at the root (it is its own colour whatever the light)
export const shardG = (n = 0) =>
  keep('shard ' + n, () => {
    const P = [],
      ix = [],
      N = 6,
      at_ = (i, y, r) => {
        const a = (i / N) * TURN + n;
        return [
          Math.cos(a) * r * (1 + 0.16 * Math.sin(i * 2.4 + n * 3)),
          y,
          Math.sin(a) * r * (1 + 0.16 * Math.sin(i * 2.4 + n * 3)),
        ];
      },
      top = (i) => 0.62 + 0.12 * Math.sin((i / N) * TURN + n * 2),
      tip = [0.03 * Math.cos(n * 5), 1, 0.03 * Math.sin(n * 5)];
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N) * TURN + n,
        face = 0.62 + 0.42 * Math.max(0, -0.45 * Math.cos(a) + 0.74 * Math.sin(a) + 0.3),
        k = P.length,
        f = [at_(i, 0, 0.16), at_(i + 1, 0, 0.16), at_(i + 1, top(i + 1), 0.128), at_(i, top(i), 0.128)];
      f.forEach((p, j) => P.push({ at: p, c: face * (j < 2 ? 0.34 : 0.86) }));
      for (const p of [f[3], f[2]]) P.push({ at: p, c: face * 0.98 });
      P.push({ at: tip, c: Math.min(1.27, face * 1.3) });
      ix.push(k, k + 2, k + 1, k, k + 3, k + 2, k + 4, k + 6, k + 5);
    }
    return shapeOf(P, ix);
  });
// a wound across a breastplate: metal laid open, its lips turned back, and the dark in it. Metres from the hips' joint; bones: hips, spine,
// chest. Colours: the dark, the steel.
export const gashG = (fem) =>
  form(
    'gash' + !!fem,
    at([-1.5, -1, -0.78, 0, 0.78, 1, 1.5], [0, 1, 2, 4, 5, 6], [0, 2, 4, 6]),
    even(16, 2, 4),
    (e, v) => {
      const t = v * 2 - 1,
        w = 0.0135 * Math.max(0, 1 - t * t) ** 0.7 * (1 + 0.35 * Math.sin(v * 23) * Math.sin(v * 9 + 1)),
        [cx, cy] = [-0.015 + 0.118 * t, 0.455 + 0.094 * t + 0.008 * Math.sin(v * 14)],
        x = cx - e * w * -0.62,
        y = cy + e * w * -0.78,
        k = Math.abs(e),
        h =
          (k > 1.2 ? 0.0032 : k > 0.9 ? 0.0095 : 0.0048) +
          0.0025 +
          0.0025 * bell(y - 0.565, 0.055) +
          0.007 * bell(x, 0.035); // (through the badge as well)
      return {
        at: [x, y, breastZ(fem, x, y, false, h) + 0.0075 * Math.exp(-Math.abs(x) / 0.02)],
        a: k > 0.9 ? 1 : 0,
        c: k > 1.2 ? 0.8 : k > 0.9 ? 1.25 : k > 0.5 ? 0.7 : 1.1,
        on: bendsTrunk(y),
      };
    },
  );
