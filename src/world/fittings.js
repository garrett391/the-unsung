import * as T from 'three';
import { PI, lerp, rng } from '../core/util.js';
import { cut, nail, noise, plank, pole, ring, simply, skin, sm, turned } from './craft.js';

// The small things of a yard, a hall and a guard's post (Dec 2026, the objects' audit, its third batch): tables and seats, a ladder, awnings
// and what holds them up, straw, baskets, lanterns, torches' irons, braziers, spears in their rack. As in joinery.js and wares.js, each
// lays itself on a bench (`W`, craft.js's `work`) and stands on y = 0 there, unless it says it hangs; and each is as wide, as high and as
// far out as the plain shape it took the place of, for people sit, lean and walk by those.

const V = (x, y, z) => new T.Vector3(x, y, z),
  IRON = 0x4a4d55,
  STUD = 0x6d6f78,
  WOOD = 0x8a6a48,
  DARK = 0x64492f,
  ROPE = 0xa88f60,
  STRAW = 0xd6a75c,
  ACROSS = [0, 0, PI / 2], // a plank lying along x, its face toward z
  FLAT = [PI / 2, 0, PI / 2], // along x, its face up
  LONG = [PI / 2, 0, 0], // along z, its face up
  shade = (k) => (p, c) => c.multiplyScalar(k);
let soft;
const lumps = (u, v) => (soft ||= noise(89, 7))(u, v);

// ---- a table: four boards on two pairs of splayed legs, with a rail between them
const makeTrestle = (W, w, d, h) => {
  for (let i = 0; i < 4; i++)
    W.put('wood', plank(d / 4 - 0.006, w, 0.04, { seed: i + w * 9, b: 0.006 }), {
      at: [w / 2, h - 0.02, ((i + 0.5) / 4 - 0.5) * d],
      turn: FLAT,
      tint: [0x8a6a48, 0x7c5e40, 0x94744f, 0x826343][i],
    });
  for (const s of [-1, 1]) {
    for (const e of [-1, 1])
      W.put('wood', pole(V(s * w * 0.4, 0, e * d * 0.46), V(s * w * 0.4, h - 0.07, e * d * 0.2), 0.03, 0.028, 6), {
        tint: DARK,
      });
    W.put('wood', plank(0.07, d * 0.9, 0.05, { seed: s + 5 }), {
      at: [s * w * 0.4, h - 0.065, -d * 0.45],
      turn: LONG,
      tint: DARK,
    });
  }
  W.put('wood', plank(0.06, w * 0.86, 0.03, { seed: 7 }), {
    at: [w * 0.43, h * 0.42, 0],
    turn: ACROSS,
    tint: DARK,
  });
  return W;
};
export const trestle = simply(
  (w, d, h) => [
    ['wood', new T.BoxGeometry(w, 0.05, d), { at: [0, h - 0.03, 0] }],
    ...[-1, 1].flatMap((s) =>
      [-1, 1].map((e) => [
        'wood',
        pole(V(s * w * 0.4, 0, e * d * 0.46), V(s * w * 0.4, h - 0.07, e * d * 0.2), 0.03, 0.03, 4, false),
      ]),
    ),
  ],
  makeTrestle,
);
const makeStool = (W, h) => {
  W.put('wood', pole(V(0, h - 0.055, 0), V(0, h, 0), 0.185, 0.19, 12), { tint: WOOD });
  for (let k = 0; k < 3; k++) {
    const a = k * 2.094 + 0.3;
    W.put(
      'wood',
      pole(
        V(Math.sin(a) * 0.18, 0, Math.cos(a) * 0.18),
        V(Math.sin(a) * 0.09, h - 0.05, Math.cos(a) * 0.09),
        0.024,
        0.028,
        6,
      ),
      { tint: DARK },
    );
  }
  return W;
};
export const stool = simply(
  (h) => [
    ['wood', new T.CylinderGeometry(0.185, 0.185, 0.05, 8), { at: [0, h - 0.028, 0] }],
    ...[0.3, 2.394, 4.488].map((a) => [
      'wood',
      pole(
        V(Math.sin(a) * 0.18, 0, Math.cos(a) * 0.18),
        V(Math.sin(a) * 0.09, h - 0.05, Math.cos(a) * 0.09),
        0.026,
        0.026,
        4,
        false,
      ),
    ]),
  ],
  makeStool,
);
// ---- a bench, along x: one thick board, worn pale where it is sat on, let into two uprights with a rail between. `legs: false`: the board
// alone (its feet are stone)
const makeBench = (W, w, d, h, { seed = 1, tint = WOOD, dark = DARK, legs = true, thick = 0.065 } = {}) => {
  W.put('wood', plank(d, w, thick, { rows: 7, seed: seed * 5 + 2, b: 0.016, wander: 0.014 }), {
    at: [w / 2, h - thick / 2, 0],
    turn: FLAT,
    tint,
    paint: (p, c, n) => c.multiplyScalar(n.y > 0.7 ? 1.1 : 0.82),
  });
  // (a crack from one end, and the pegs that hold it down)
  for (const s of [-1, 1])
    for (const e of [-1, 1])
      W.put('wood', nail(0.016, 0.006, 7), { at: [s * w * 0.4, h, e * d * 0.24], turn: [-PI / 2, 0, 0], tint: dark });
  if (!legs) return;
  const lh = h - thick * 0.6,
    leg = [
      [-0.46, 0],
      [-0.2, 0],
      [-0.11, 0.2],
      [0.11, 0.2],
      [0.2, 0],
      [0.46, 0],
      [0.36, 1],
      [-0.36, 1],
    ].map(([x, y]) => [x * d, y * lh]);
  // (each upright in two halves, back to back: both its sides are seen)
  for (const s of [-1, 1])
    for (const e of [-1, 1])
      W.put('wood', cut(leg, 0.027, 0.006), { at: [s * w * 0.4, 0, 0], turn: [0, (e * PI) / 2, 0], tint: dark });
  W.put('wood', plank(0.075, w * 0.86, 0.034, { seed: seed + 11 }), {
    at: [w * 0.43, h * 0.42, 0],
    turn: ACROSS,
    tint: dark,
  });
  return W;
};
export const bench = simply(
  (w, d, h, { legs = true, thick = 0.065 } = {}) => [
    ['wood', new T.BoxGeometry(w - 0.02, thick - 0.01, d - 0.02), { at: [0, h - thick / 2, 0] }],
    ...(legs
      ? [-1, 1].map((s) => ['wood', new T.BoxGeometry(0.05, h - 0.04, d * 0.8), { at: [s * w * 0.4, h / 2 - 0.02, 0] }])
      : []),
  ],
  makeBench,
);
// ---- a ladder leaning: from (0, 0, 0) up to (0, h, back). Two poles, and rungs let through them; the topmost are lashed as well
export const ladder = (W, h, back, { w = 0.44, rungs = 11, seed = 1 } = {}) => {
  const q = rng(seed * 53 + 9),
    Q = (a, b) => a + q() * (b - a),
    at = (s, v) =>
      V(s * (w / 2) * (1 - 0.12 * v) + 0.02 * Math.sin(v * 5 + s + seed), h * v, back * v + 0.03 * Math.sin(v * 3.1));
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      W.put(
        'wood',
        pole(at(s, i / 4), at(s, (i + 1) / 4), 0.04 - i * 0.002, 0.038 - i * 0.002, 7, i === 0 || i === 3),
        {
          tint: 0x8c6d4a,
          paint: shade(s > 0 ? 0.94 : 1.04),
        },
      );
  for (let k = 0; k < rungs; k++) {
    const v = (k + 0.8) / (rungs + 0.7),
      a = at(-1, v),
      b = at(1, v),
      out = b.clone().sub(a).normalize().multiplyScalar(0.075);
    a.sub(out).y += Q(-0.008, 0.008);
    b.add(out).y += Q(-0.008, 0.008);
    // (worn pale in the middle, where feet have been)
    W.put('wood', pole(a, b, 0.021, 0.019, 6), {
      tint: 0xa5835a,
      paint: (p, c) => c.multiplyScalar(Q(0.92, 1.04)),
    });
    if (k % 4 === 0)
      for (const s of [-1, 1])
        W.seen(() =>
          W.put('hemp', ring(0.045, 0.012, { n: 7, m: 3 }), {
            at: at(s, v).toArray(),
            turn: [PI / 2 - 0.5 * s, 0.4 * s, 0],
            tint: ROPE,
          }),
        );
  }
  return W;
};
// ---- a post: a young tree with its bark off, not quite straight, knots in it, and its foot dark from the ground. `cap`: lashed about at the
// top, where something is tied to it
export const post = (W, x, z, h, r = 0.08, { seed = 1, tint = 0x94714c, y = 0, tied = true, n = 8 } = {}) => {
  W.put(
    'wood',
    skin(
      n,
      6,
      (u, v) => {
        const a = u * PI * 2,
          rr = r * (1.12 - 0.26 * v + 0.16 * sm(0.12, 0, v)) * (1 + 0.09 * lumps(u + seed * 0.3, v * 2 + seed)),
          bx = 0.3 * r * Math.sin(v * 4 + seed),
          bz = 0.3 * r * Math.sin(v * 3 + seed * 2);
        return [
          x + bx + Math.sin(a) * rr,
          y + v * h,
          z + bz + Math.cos(a) * rr,
          a * r,
          v * h * 0.35 + seed * 0.2,
          (0.62 + 0.4 * sm(0, 0.22, v)) * (0.94 + 0.12 * lumps(u * 2 + seed, v * 5)),
        ];
      },
      { per: 0.5 },
    ),
    { tint },
  );
  const tx = x + 0.3 * r * Math.sin(4 + seed),
    tz = z + 0.3 * r * Math.sin(3 + seed * 2);
  W.put('wood', new T.CircleGeometry(r * 0.84, n), {
    at: [tx, y + h - 0.002, tz],
    turn: [-PI / 2, 0, 0],
    tint: 0xb9956a,
  });
  if (tied)
    W.seen(() => {
      for (let i = 0; i < 3; i++)
        W.put('hemp', ring(r * 0.93, 0.013, { n: 8, m: 3 }), {
          at: [tx, y + h - 0.07 - i * 0.024, tz],
          turn: [PI / 2 + 0.07 * Math.sin(i * 3 + seed), 0.07 * Math.cos(i * 5), 0],
          tint: ROPE,
          paint: shade(i % 2 ? 0.85 : 1),
        });
    });
  return W;
};
// ---- an awning: striped cloth from a wall (z = 0, at the height y0) out to a pole `out` metres off (at y1), w across, sagging between, laced
// to the pole and hanging over it in a scalloped edge. `every`: how wide a stripe is
export const canopy = (
  W,
  w,
  y0,
  y1,
  out,
  { base = 0xd6c6a2, band = 0x55688c, every = 0.3, fall = 0.2, seed = 1, slack = 0.2 } = {},
) => {
  const n = Math.max(2, Math.round(w / every / 2) * 2 + 1),
    a = new T.Color(base),
    b = new T.Color(band),
    c = new T.Color(),
    cols = [];
  // (each stripe has columns of its own, so that one ends where the next begins)
  for (let i = 0; i < n; i++) for (const e of [0, 0.5, 1]) cols.push([i, e]);
  // `cols`, `rows`: where across it (which stripe, how far over it) and how far down it (1: the pole; 2: the hem) it has points
  const sheet = (cols, rows, o) =>
    skin(
      cols.length - 1,
      rows.length - 1,
      (u, v, i, j) => {
        const [s, e] = cols[i],
          t = (s + e) / n,
          x = (0.5 - t) * w,
          q = Math.min(1, rows[j]),
          f = Math.max(0, rows[j] - 1),
          sag = Math.sin(PI * t) * Math.sin(PI * q) * slack + Math.sin(PI * t) * q * slack * 0.4,
          fold = 0.02 * lumps(t * 2.3 + seed, q * 1.3) + 0.012 * Math.sin(t * w * 9 + seed) * Math.sin(PI * q),
          hang = f * (fall + 0.055 * Math.sin(PI * e) + 0.02 * lumps(t * 3 + seed, 3)),
          // old cloth: gone pale in the sun along the folds, and dark at the wall and the hem
          k =
            (0.86 + 0.16 * lumps(t * 3 + seed, q * 2)) *
            (q === 0 ? 0.6 : 1) *
            (f === 1 ? 0.78 : 1) *
            (rows[j] === 1 ? 1.08 : 1);
        c.copy(s % 2 ? b : a);
        return [
          x,
          y0 + (y1 - y0) * q - sag + fold - hang + (rows[j] === 1 ? 0.012 : 0),
          out * q + (f ? 0.05 + 0.03 * Math.sin(t * w * 7 + seed) * f : 0),
          x,
          q * out + hang,
          k,
          c.clone(),
        ];
      },
      o,
    );
  // (what casts a shadow is the side of a thing that is turned from the sun: this sheet faces down)
  W.shade([['hemp', sheet([...cols.filter(([, e]) => e < 1), [n - 1, 1]].reverse(), [0, 0.5, 1, 2])]], () =>
    W.put('hemp', sheet(cols, [0, 0.25, 0.55, 0.82, 1, 1.35, 2], { inside: 0.72 })),
  );
  // the pole along its edge, and the cord it is laced on with
  const sag = (t) => Math.sin(PI * t) * slack * 0.4;
  for (let i = 0; i < 6; i++) {
    const [t0, t1] = [i / 6, (i + 1) / 6],
      e = 0.12;
    W.put(
      'wood',
      pole(
        V((t0 - 0.5) * (w + 2 * e), y1 - 0.045 - sag(t0) * 0.8, out - 0.01),
        V((t1 - 0.5) * (w + 2 * e), y1 - 0.045 - sag(t1) * 0.8, out - 0.01),
        0.042,
        0.042,
        7,
        i === 0 || i === 5,
      ),
      { tint: 0x8c6d4a },
    );
  }
  W.seen(() => {
    for (let i = 1; i < n; i += 3) {
      const t = i / n;
      W.put('hemp', ring(0.056, 0.01, { n: 6, m: 3 }), {
        at: [(t - 0.5) * w, y1 - 0.04 - sag(t) * 0.8, out - 0.008],
        turn: [0, PI / 2 + 0.25 * (i % 4 ? 1 : -1), 0],
        tint: ROPE,
      });
    }
  });
  return W;
};
// a rod along x with a gilt knob at each end, for a banner to hang from
export const rod = (W, w, r = 0.034) => {
  W.put('wood', pole(V(-w / 2, 0, 0), V(w / 2, 0, 0), r, r, 8), { tint: 0x7a5b3f });
  W.seen(() => {
    for (const e of [-1, 1])
      W.put('wood', new T.SphereGeometry(r * 1.8, 8, 6), {
        at: [e * (w / 2 + 0.02), 0, 0],
        size: [1.2, 1, 1],
        tint: 0xe6bc58,
      });
  });
  return W;
};
// ---- a length of cloth hung over a line: its middle at the top is 0, 0, 0; `edge`: the colour woven across its foot
const makeHung = (W, w, h, { tint = 0xd8ccb0, edge, seed = 1 } = {}) => {
  const a = new T.Color(tint),
    b = new T.Color(edge ?? tint),
    rows = [0, 0.04, 0.3, 0.6, 0.8, 0.8, 0.88, 0.88, 1];
  W.put(
    'hemp',
    skin(
      6,
      rows.length - 1,
      (u, v, i, j) => {
        const y = rows[j],
          wave = Math.sin(u * 7 + seed + y * 0.7) * 0.035 * y + Math.sin(y * 2.4 + seed) * 0.05 * y;
        return [
          (u - 0.5) * w * (1 - 0.05 * y * Math.sin(seed)),
          -y * h - 0.02 * y * Math.sin(u * 5 + seed) + (j ? 0 : 0.012),
          wave,
          u * w,
          y * h,
          (0.9 + 1.6 * wave) * (j < 2 ? 0.8 : 1),
          j === 5 || j === 6 ? b : a,
        ];
      },
      { inside: 0.85 },
    ),
  );
  // (folded over the line, and pegged)
  for (const s of [-1, 1])
    W.put('wood', plank(0.016, 0.075, 0.03, { seed: seed + s, b: 0.003 }), {
      at: [s * w * 0.4, -0.05, 0],
      tint: 0xb9956a,
    });
  return W;
};
export const hung = simply((w, h) => [['hemp', new T.BoxGeometry(w, h, 0.01), { at: [0, -h / 2, 0] }]], makeHung);

// ---- a bundle of straw, tied in the middle, lying along x
const makeStraw = (W, l, r, { seed = 1, tint = STRAW, k = 1, loose = 12 } = {}) => {
  const q = rng(seed * 29 + 3),
    Q = (a, b) => a + q() * (b - a),
    nu = 15,
    ends = [-0.5, -0.47, -0.3, -0.04, 0.04, 0.3, 0.47, 0.5],
    rag = Array.from({ length: nu }, () => [Q(-0.05, 0.05), Q(0.68, 1.1), Q(-0.05, 0.05)]),
    of = (e) => 0.72 + 0.34 * Math.min(1, Math.abs(e) * 2.2) ** 1.4;
  W.put(
    'wood',
    skin(
      nu,
      ends.length + 1,
      (u, v, i, j) => {
        const [d0, light, d1] = rag[i % nu],
          tip = j === 0 || j === ends.length + 1,
          e = ends[Math.max(0, Math.min(ends.length - 1, j - 1))],
          a = u * PI * 2,
          rr = tip ? 0 : r * of(e) * (1 + 0.08 * lumps(u + seed, e * 1.5)),
          x = e * l + (tip ? (e < 0 ? 0.05 : -0.05) : Math.abs(e) > 0.45 ? (e < 0 ? d0 : d1) * l * 0.5 : 0),
          y = Math.max(-Math.sin(a) * rr, -r * 0.8);
        return [
          x,
          y + r * 0.8,
          Math.cos(a) * rr,
          a * r * 3,
          x * 0.6 + seed,
          k * light * (tip ? 0.42 : Math.abs(e) < 0.1 ? 0.72 : 0.8 + 0.3 * sm(-r, r, y)),
        ];
      },
      { per: 0.5 },
    ),
    { tint },
  );
  for (const s of [-0.012, 0.012])
    W.put('hemp', ring(r * 0.77, 0.011, { n: 11, m: 3 }), {
      at: [s, r * 0.8, 0],
      turn: [0, PI / 2 + s * 5, 0],
      size: [1, 0.97, 1],
      tint: 0x8a7040,
    });
  for (let i = 0; i < loose; i++) {
    const a = Q(-0.4, PI + 0.4),
      s = i % 2 ? 1 : -1,
      p = V(s * l * Q(0.2, 0.44), r * 0.8 + Math.sin(a) * r * 0.86, Math.cos(a) * r * 0.86);
    W.put(
      'wood',
      pole(
        p,
        p.clone().add(V(s * l * Q(0.1, 0.24), Math.sin(a) * r * Q(0.1, 0.6), Math.cos(a) * r * Q(0.1, 0.6))),
        0.005,
        0.003,
        3,
        false,
      ),
      { tint, paint: shade(k * Q(0.85, 1.25)) },
    );
  }
  return W;
};
export const straw = simply(
  (l, r) => [['wood', new T.CylinderGeometry(r * 0.95, r * 0.95, l * 0.96, 8), { at: [0, r * 0.8, 0], turn: ACROSS }]],
  makeStraw,
);
// ---- a roof of thatch: three courses of reed laid one over the foot of the next, from its top (z = 0, y = 0) down to its eave (z = run,
// y = -drop), w across; `under`: the dark of it from below
const makeThatch = (W, w, run, drop, { seed = 1, tint = 0xbd9660, courses = 3, thick = 0.13, step = 0.22 } = {}) => {
  const q = rng(seed * 47 + 1),
    nu = Math.round(w / step),
    dir = V(0, -drop, run).normalize(),
    up = V(0, dir.z, -dir.y),
    L = Math.hypot(run, drop),
    tone = Array.from({ length: nu + 1 }, () => [q(), q(), q()]);
  for (let c = 0; c < courses; c++) {
    const s0 = (c / courses) * L - (c ? 0.12 : 0),
      s1 = ((c + 1) / courses) * L + (c === courses - 1 ? 0.12 : 0);
    // [how far down it, how high off it]: under the course above, its body, its butts, and in under them
    const rows = [
      [s0, 0.05],
      [lerp(s0, s1, 0.45), thick * 0.92],
      [s1 - 0.02, thick],
      [s1, thick * 0.55],
      [s1 - 0.05, -0.02],
    ];
    W.put(
      'wood',
      skin(
        nu + 2,
        rows.length - 1,
        (u, v, i, j) => {
          const e = i === 0 || i === nu + 2,
            t = Math.max(0, Math.min(nu, i - 1)),
            [a, b, k] = tone[(t + c * 7) % (nu + 1)],
            [s, h] = rows[j],
            at = s + (j > 1 ? (a - 0.5) * 0.13 : 0),
            off = e ? -0.03 : h + (j === 1 || j === 2 ? (b - 0.5) * 0.035 : 0),
            x = (0.5 - t / nu) * w;
          return [
            x,
            dir.y * at + up.y * off,
            dir.z * at + up.z * off,
            x * 2.4,
            at * 0.6 + c * 0.3,
            (0.74 + 0.36 * k) * (j > 2 ? 0.5 : j === 0 ? 0.5 : 1) * (e ? 0.6 : 1),
          ];
        },
        { per: 0.5 },
      ),
      { tint },
    );
  }
  // from under it: the reeds' other side, and the rods they are tied to
  W.put(
    'wood',
    skin(Math.round(nu / 3), 1, (u, v, i) => {
      const x = (u - 0.5) * w;
      return [x, dir.y * v * L - 0.012, dir.z * v * L, x * 2, v * L * 0.5, i % 2 ? 0.34 : 0.46];
    }),
    { tint },
  );
  for (let i = 0; i < 4; i++) {
    const s = ((i + 0.6) / 4.2) * L;
    W.put(
      'wood',
      pole(
        V(-w / 2 - 0.05, dir.y * s - 0.045, dir.z * s),
        V(w / 2 + 0.05, dir.y * s - 0.045, dir.z * s),
        0.028,
        0.025,
        6,
      ),
      {
        tint: DARK,
      },
    );
  }
  return W;
};
export const thatch = simply(
  (w, run, drop) => [
    [
      'wood',
      new T.BoxGeometry(w, 0.12, Math.hypot(run, drop) + 0.12),
      { at: [0, 0.05 - drop / 2, run / 2], turn: [Math.atan2(drop, run), 0, 0] },
    ],
  ],
  makeThatch,
);

// ---- a basket, plaited in coils: `s` 1 is half a metre across. `fill`: 'grain' or 'dates' (and a wooden scoop in it, with `scoop`)
const WALL = [
  [0.158, 0],
  [0.176, 0.012],
  [0.206, 0.06],
  [0.226, 0.11],
  [0.242, 0.16],
  [0.252, 0.21],
  [0.254, 0.26],
  [0.25, 0.292],
];
const makeBasket = (W, s = 1, { fill = 'grain', tint = 0xb08a54, seed = 1, scoop = false } = {}) => {
  const q = rng(seed * 61 + 7),
    Q = (a, b) => a + q() * (b - a),
    nu = 20;
  W.put(
    'hemp',
    skin(nu, WALL.length - 1, (u, v, i, j) => {
      const a = u * PI * 2,
        [r, y] = WALL[j],
        rr = r * (1 + (j && (i + j) % 2 ? 0.022 : 0));
      return [Math.sin(a) * rr * s, y * s, Math.cos(a) * rr * s, a * r, y, (i + j) % 2 ? 1.08 : 0.66];
    }),
    { tint },
  );
  W.put('hemp', ring(0.25 * s, 0.019 * s, { n: 18, m: 5 }), {
    at: [0, 0.297 * s, 0],
    turn: [PI / 2, 0, 0],
    tint,
    paint: (p, c) => c.multiplyScalar(0.92 + 0.2 * Math.sin(Math.atan2(p.x, p.z) * 20)),
  });
  const dates = fill === 'dates',
    top = (x, z) =>
      0.262 * s + 0.055 * s * (1 - (x * x + z * z) / (0.056 * s * s)) + 0.012 * s * lumps(x * 3 + seed, z * 3);
  W.put(
    'stone',
    skin(14, 3, (u, v) => {
      const a = u * PI * 2,
        r = 0.238 * s * (1 - v),
        x = Math.sin(a) * r,
        z = Math.cos(a) * r;
      return [x, top(x, z), z, x * 3, z * 3, 0.72 + 0.28 * v];
    }),
    { tint: dates ? 0x5a3420 : 0xdba85e },
  );
  for (let i = 0; i < (dates ? 26 : 0); i++) {
    const a = Q(0, 6.3),
      r = 0.2 * s * Math.sqrt(q()),
      x = Math.sin(a) * r,
      z = Math.cos(a) * r;
    W.put('stone', new T.OctahedronGeometry(1, 0), {
      at: [x, top(x, z) + 0.006, z],
      turn: [Q(-0.4, 0.4), Q(0, 3), Q(-0.4, 0.4)],
      size: [0.036, 0.018, 0.018],
      tint: [0x6e4024, 0x4a2a1a, 0x7c4a26][i % 3],
    });
  }
  if (scoop)
    W.at(0.06 * s, 0.33 * s, 0.02, 0.8, () => {
      W.put('wood', pole(V(0.03, 0, 0), V(0.17, 0.075, 0), 0.01, 0.012, 6), { tint: 0xa07c54 });
      W.put(
        'wood',
        skin(
          8,
          2,
          (u, v) => {
            const a = u * PI * 2,
              r = [0.012, 0.034, 0.042][Math.round(v * 2)];
            return [
              Math.sin(a) * r * 1.3 - 0.02,
              [-0.02, -0.012, 0.012][Math.round(v * 2)],
              Math.cos(a) * r,
              a * 0.03,
              v * 0.05,
              1,
            ];
          },
          { inside: 0.6 },
        ),
        { tint: 0xa07c54 },
      );
    });
  return W;
};
export const basket = simply(
  (s = 1) => [['hemp', new T.CylinderGeometry(0.25 * s, 0.17 * s, 0.3 * s, 9), { at: [0, 0.15 * s, 0] }]],
  makeBasket,
);
// ---- a broom standing against a wall: from its foot (0, 0, 0) to the top of its stick
const makeBroom = (W, top, { seed = 1 } = {}) => {
  const b = V(...top),
    n = b.clone().normalize();
  W.put('wood', pole(n.clone().multiplyScalar(0.24), b, 0.014, 0.012, 6), { tint: 0xa5835a });
  W.within(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), n)), () => {
    W.put(
      'wood',
      skin(
        14,
        3,
        (u, v, i, j) => {
          const a = u * PI * 2,
            r = [0.115, 0.085, 0.032, 0.02][j],
            y = [0.02 * (i % 2) - 0.005, 0.12, 0.3, 0.37][j];
          return [Math.sin(a) * r, y, Math.cos(a) * r * 0.6, a * 0.3, y, (i % 2 ? 0.7 : 1.08) * (j ? 1 : 0.75)];
        },
        { inside: 0.4, per: 0.5 },
      ),
      { tint: 0xc4a25c },
    );
    for (const y of [0.27, 0.305, 0.335])
      W.put('hemp', ring(0.036 - (y - 0.27) * 0.1, 0.007, { n: 8, m: 3 }), {
        at: [0, y, 0],
        turn: [PI / 2, 0, 0],
        tint: 0x7a5a36,
      });
  });
  return W;
};
export const broom = simply((top) => [['wood', pole(V(0, 0, 0), V(...top), 0.014, 0.012, 4, false)]], makeBroom);
export const bowl = (W, r = 0.1, { tint = 0xa3694a } = {}) =>
  W.put(
    'stone',
    skin(
      12,
      4,
      (u, v, i, j) => {
        const a = u * PI * 2,
          [q, y] = [
            [0.4, 0],
            [0.46, 0.05],
            [0.78, 0.3],
            [0.96, 0.58],
            [1, 0.66],
          ][j];
        return [Math.sin(a) * r * q, y * r, Math.cos(a) * r * q, a * r, y * r, j === 4 ? 1.12 : 0.92];
      },
      { inside: 0.55 },
    ),
    { tint },
  );
// a bit of a broken pot: a piece of its round wall, `s` from its middle to its corners, lying on its edges or on its back
export const sherd = (W, s, { tint = 0xa3694a, seed = 1 } = {}) => {
  const q = rng(seed * 17 + 3),
    n = 5 + Math.floor(q() * 2),
    rag = Array.from({ length: n }, (_, i) => [((i + 0.55 * (q() - 0.5)) / n) * PI * 2, 0.72 + 0.28 * q()]),
    over = q() < 0.6;
  return W.put(
    'stone',
    skin(
      n,
      3,
      (u, v, i, j) => {
        const [a, r] = rag[i % n],
          f = [1, 0.96, 0.5, 0][j] * r * s,
          x = Math.sin(a) * f,
          z = Math.cos(a) * f,
          c = (x * x) / (s * s);
        // (its broken edge: as thick as the wall was, and paler)
        return [x, (over ? 0.3 * s * (1 - c) : 0.3 * s * c) + (j ? 0.03 : 0.012), z, x, z, j < 2 ? 1.2 : 0.95];
      },
      { inside: 0.6 },
    ),
    { tint },
  );
};
// a jug with a lip and an ear, `h` high
const makeJug = (W, h = 0.24, { tint = 0xa3694a, seed = 1 } = {}) => {
  const rows = [
    [0.27, 0],
    [0.36, 0.08],
    [0.42, 0.28],
    [0.37, 0.52],
    [0.23, 0.72],
    [0.2, 0.84],
    [0.27, 0.97],
    [0.28, 1],
  ];
  W.put(
    'stone',
    skin(
      12,
      rows.length - 1,
      (u, v, i, j) => {
        const a = u * PI * 2,
          [r, y] = rows[j],
          lip = j > 5 ? 1 + 0.5 * Math.max(0, Math.cos(a)) ** 6 : 1;
        return [Math.sin(a) * r * h, y * h, Math.cos(a) * r * h * lip, a * r * h, y * h + seed, 0.8 + 0.28 * v];
      },
      { inside: 0.35 },
    ),
    { tint },
  );
  const pts = [
    [-0.24, 0.9],
    [-0.46, 0.88],
    [-0.52, 0.66],
    [-0.38, 0.45],
  ].map(([z, y]) => V(0, y * h, z * h));
  for (let i = 0; i < 3; i++) W.put('stone', pole(pts[i], pts[i + 1], 0.05 * h, 0.05 * h, 6), { tint });
  return W;
};
export const jug = simply(
  (h = 0.24) => [['stone', new T.CylinderGeometry(h * 0.3, h * 0.36, h, 7), { at: [0, h / 2, 0] }]],
  makeJug,
);

// ---- iron
// a lantern, hanging: 0, 0, 0 is the middle of its light (which is the place's own to make: `lampLight`). `arm`: from its ring back to the
// wall, a hook that far (z)
export const lantern = (W, { arm = 0.25 } = {}) => {
  const e = 0.095;
  W.put(
    'iron',
    turned(
      [
        [0.001, 0.29],
        [0.035, 0.27],
        [0.05, 0.225],
        [0.15, 0.17],
        [0.152, 0.158],
        [0.1, 0.156],
      ].reverse(),
      8,
    ),
    { turn: [0, PI / 8, 0], tint: IRON },
  );
  W.put(
    'iron',
    turned(
      [
        [0.001, -0.185],
        [0.05, -0.18],
        [0.13, -0.165],
        [0.135, -0.145],
        [0.09, -0.142],
      ],
      8,
    ),
    { turn: [0, PI / 8, 0], tint: IRON },
  );
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      W.put('iron', pole(V(x * e, -0.15, z * e), V(x * e * 0.94, 0.165, z * e * 0.94), 0.009, 0.009, 4, false), {
        tint: IRON,
      });
  for (const y of [-0.03, 0.09])
    W.put('iron', new T.TorusGeometry(e * 1.41, 0.006, 3, 4), { at: [0, y, 0], turn: [PI / 2, 0, PI / 4], tint: IRON });
  W.put('iron', ring(0.028, 0.006, { n: 8, m: 4 }), { at: [0, 0.31, 0], turn: [0, PI / 2, 0], tint: STUD });
  if (arm) {
    const s = Math.sign(arm);
    W.put('iron', pole(V(0, 0.335, -0.02 * s), V(0, 0.4, 0.05 * s), 0.009, 0.01, 5, false), { tint: IRON });
    W.put('iron', pole(V(0, 0.4, 0.05 * s), V(0, 0.42, arm), 0.01, 0.013, 5, false), { tint: IRON });
    W.put('iron', pole(V(0, 0.4, 0.09 * s), V(0, 0.27, arm), 0.008, 0.01, 5, false), { tint: IRON });
    W.put('iron', plank(0.06, 0.22, 0.014, { b: 0.004 }), { at: [0, 0.23, arm], tint: IRON });
  }
  return W;
};
// what shines in it: four panes of horn, bright low down in the middle where the flame is. (A shape, for a stuff of the place's own.)
export const lampLight = () => {
  const g = skin(8, 5, (u, v, i) => {
    const c = [
        [-1, -1],
        [0, -1],
        [1, -1],
        [1, 0],
        [1, 1],
        [0, 1],
        [-1, 1],
        [-1, 0],
      ][(8 - i) % 8],
      mid = i % 2 ? 1 : 0.55,
      y = v * 0.3 - 0.145;
    return [c[0] * 0.082, y, c[1] * 0.082, 0, 0, mid * (0.5 + 0.75 * Math.exp(-(((v - 0.36) / 0.3) ** 2)))];
  });
  const k = g.attributes.color,
    all = new Float32Array(k.count * 3);
  for (let i = 0; i < k.count; i++) all.fill(k.getX(i), i * 3, i * 3 + 3);
  g.setAttribute('color', new T.BufferAttribute(all, 3));
  return g;
};
// ---- a torch in its iron, on a wall: the wall is at x = 0 and it stands out along +x to (out, 0, 0), where the torch's head is (its flame is
// the place's own). `burnt`: how black the head is
const makeSconce = (W, out = 0.36, { burnt = 1, seed = 1 } = {}) => {
  // the plate on the wall, the arm out of it with a stay under it that curls at its foot
  W.put(
    'iron',
    cut(
      [
        [0, -0.36],
        [0.045, -0.3],
        [0.04, -0.1],
        [0.055, 0.02],
        [0, 0.09],
        [-0.055, 0.02],
        [-0.04, -0.1],
        [-0.045, -0.3],
      ],
      0.014,
      0.005,
    ),
    { at: [0, 0, 0], turn: [0, PI / 2, 0], tint: IRON },
  );
  for (const y of [-0.28, -0.02]) W.put('iron', nail(0.015), { at: [0.014, y, 0], turn: [0, PI / 2, 0], tint: STUD });
  W.put('iron', pole(V(0.01, -0.06, 0), V(out - 0.05, -0.085, 0), 0.016, 0.013, 6, false), { tint: IRON });
  const pts = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    pts.push(V(0.012 + (out - 0.075) * t, -0.27 + 0.175 * Math.sqrt(t), 0));
  }
  for (let i = 0; i < 5; i++) W.put('iron', pole(pts[i], pts[i + 1], 0.01, 0.01, 5, false), { tint: IRON });
  W.put('iron', ring(0.028, 0.008, { n: 9, m: 4 }), { at: [0.04, -0.17, 0], tint: IRON });
  // the cage it stands in: two hoops and four straps, drawn in at the foot
  W.at(out, 0, 0, 0, () => {
    W.put('iron', ring(0.062, 0.009, { n: 12, m: 4 }), { at: [0, -0.02, 0], turn: [PI / 2, 0, 0], tint: IRON });
    W.put('iron', ring(0.05, 0.009, { n: 12, m: 4 }), { at: [0, -0.13, 0], turn: [PI / 2, 0, 0], tint: IRON });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * PI * 2 + PI / 4,
        s = Math.sin(a),
        c = Math.cos(a);
      W.put('iron', pole(V(s * 0.088, 0.055, c * 0.088), V(s * 0.062, -0.02, c * 0.062), 0.007, 0.008, 4, false), {
        tint: IRON,
      });
      W.put('iron', pole(V(s * 0.062, -0.02, c * 0.062), V(s * 0.048, -0.13, c * 0.048), 0.008, 0.008, 4, false), {
        tint: IRON,
      });
      W.put('iron', pole(V(s * 0.048, -0.13, c * 0.048), V(0, -0.19, 0), 0.008, 0.008, 4, false), { tint: IRON });
    }
    // the torch: a stave, and its head of rag soaked in pitch, bound round
    W.put('wood', pole(V(0, -0.3, 0), V(0, 0.02, 0), 0.024, 0.028, 7), { tint: 0x54422f });
    W.put(
      'hemp',
      skin(9, 6, (u, v, i, j) => {
        const a = u * PI * 2,
          r = [0.03, 0.05, 0.056, 0.062, 0.06, 0.05, 0.006][j] * (1 + 0.08 * Math.sin(u * PI * 4 + j * 1.9 + seed)),
          y = [-0.005, 0.0, 0.04, 0.085, 0.13, 0.16, 0.175][j];
        return [
          Math.sin(a) * r,
          y,
          Math.cos(a) * r,
          a * 0.05,
          y,
          (j % 2 ? 1 : 0.72) * lerp(1, 0.4, burnt * sm(0, 0.12, y)),
        ];
      }),
      { tint: 0x6e5a40 },
    );
  });
  return W;
};
export const sconce = simply(() => [], makeSconce);
// ---- a brazier: an iron basket of coals on three legs, its rim `h` up and `r` from its middle
const makeBrazier = (W, { r = 0.4, h = 1.37, coals = true, seed = 1 } = {}) => {
  const d = r * 0.8,
    n = 12;
  W.put(
    'iron',
    skin(
      n,
      5,
      (u, v, i, j) => {
        const a = u * PI * 2,
          [q, y] = [
            [0.12, 0],
            [0.5, 0.06],
            [0.78, 0.3],
            [0.93, 0.68],
            [0.98, 0.95],
            [1, 1],
          ][j];
        return [Math.sin(a) * r * q, h - d + y * d, Math.cos(a) * r * q, a * r, y * d, 0.8 + 0.25 * v];
      },
      { inside: 0.5 },
    ),
    { tint: IRON },
  );
  W.put('iron', ring(r * 1.005, 0.015, { n: 16, m: 4 }), { at: [0, h, 0], turn: [PI / 2, 0, 0], tint: STUD });
  W.put('iron', ring(r * 0.86, 0.011, { n: 16, m: 4 }), {
    at: [0, h - d * 0.52, 0],
    turn: [PI / 2, 0, 0],
    tint: IRON,
  });
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 0.4,
      s = Math.sin(a),
      c = Math.cos(a),
      at = (q, y) => V(s * q * r, y, c * q * r);
    for (const [p, w] of [
      [at(1.03, h - 0.01), at(0.92, h - d * 0.52)],
      [at(0.92, h - d * 0.52), at(0.56, h * 0.42)],
      [at(0.56, h * 0.42), at(0.98, 0.03)],
      [at(0.98, 0.03), at(1.12, 0.0)],
    ])
      W.put('iron', pole(p, w, 0.019, 0.017, 6, false), { tint: IRON });
    W.put('iron', ring(0.045, 0.009, { n: 9, m: 4 }), {
      at: at(1.09, h - 0.08).toArray(),
      turn: [0, a, 0],
      tint: STUD,
    });
  }
  W.put('iron', ring(r * 0.57, 0.012, { n: 12, m: 4 }), { at: [0, h * 0.42, 0], turn: [PI / 2, 0, 0], tint: IRON });
  if (coals) {
    const q = rng(seed * 11 + 5);
    W.put('stone', new T.CircleGeometry(r * 0.94, 10), {
      at: [0, h - d * 0.22, 0],
      turn: [-PI / 2, 0, 0],
      tint: 0x1c1918,
    });
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4,
        f = Math.sqrt((i + 0.4) / 13) * r * 0.82,
        s = r * (0.15 + 0.08 * q());
      W.put('stone', new T.DodecahedronGeometry(s, 0), {
        at: [Math.sin(a) * f, h - d * 0.2 + s * 0.35 + 0.03 * (1 - f / r), Math.cos(a) * f],
        turn: [q() * 3, q() * 3, 0],
        size: [1, 0.75, 1],
        tint: i % 4 === 2 ? 0x77706a : 0x2e2926, // (some gone to ash)
      });
    }
  }
  return W;
};
export const brazier = simply(
  ({ r = 0.4, h = 1.37 } = {}) => [
    ['stone', new T.CylinderGeometry(r, r * 0.5, r * 0.75, 9), { at: [0, h - r * 0.4, 0] }],
    ...[0.4, 2.494, 4.588].map((a) => [
      'stone',
      pole(
        V(Math.sin(a) * r, 0, Math.cos(a) * r),
        V(Math.sin(a) * r * 0.6, h - r * 0.7, Math.cos(a) * r * 0.6),
        0.02,
        0.02,
        4,
        false,
      ),
    ]),
  ],
  makeBrazier,
);
// ---- a spear, from its butt (a) to where its shaft ends (b), and its head past that
export const spear = (W, a, b, { tint = 0x8c6d4a, head = 0.3, seed = 1 } = {}) => {
  const n = b.clone().sub(a).normalize();
  W.put('wood', pole(a, b, 0.017, 0.015, 6), { tint, paint: shade(0.9 + 0.16 * Math.abs(Math.sin(seed * 3.3))) });
  W.within(new T.Matrix4().compose(b, new T.Quaternion().setFromUnitVectors(V(0, 1, 0), n), V(1, 1, 1)), () => {
    W.put(
      'iron',
      turned(
        [
          [0.02, -0.09],
          [0.021, -0.08],
          [0.014, head * 0.2],
          [0.008, head * 0.3],
        ],
        7,
      ),
      { tint: IRON },
    );
    // its blade, a leaf with a ridge down each side
    const line = [
      [0.012, 0.14],
      [0.034, 0.3],
      [0.036, 0.42],
      [0.022, 0.75],
      [0.001, 1],
    ];
    for (const f of [1, -1])
      W.put(
        'iron',
        skin(2, line.length - 1, (u, v, i, j) => {
          const [w, y] = line[j];
          return [
            (u - 0.5) * 2 * w * f,
            y * head,
            i === 1 ? 0.009 * f * (1 - v * 0.8) : 0,
            u * 0.06,
            y * head,
            i === 1 ? 1.15 : 0.9,
          ];
        }),
        { tint: 0x8a8d96 },
      );
    W.seen(() =>
      W.put('hemp', ring(0.021, 0.006, { n: 7, m: 3 }), { at: [0, -0.1, 0], turn: [PI / 2, 0, 0], tint: 0x7a2a26 }),
    );
  });
  return W;
};
// a log set about with sharpened stakes, along x, `l` long, its middle at 0, 0, 0 and `up` above the ground: what stops horses
export const spikes = (W, l, up, { seed = 1, tint = 0x7a5b3f, from = -l / 2 + 0.3, step = 0.55 } = {}) => {
  const q = rng(seed * 73 + 1),
    Q = (a, b) => a + q() * (b - a);
  W.put('wood', pole(V(-l / 2, 0, 0), V(l / 2, 0, 0), 0.105, 0.095, 9), { tint });
  for (let s = from; s < l / 2; s += step)
    for (const k of [-1, 1]) {
      const a = k * (0.85 + Q(-0.06, 0.06)),
        x = s + k * 0.05,
        d = V(Q(-0.05, 0.05), Math.cos(a), Math.sin(a)),
        at = (t) =>
          d
            .clone()
            .multiplyScalar(t)
            .add(V(x, 0, 0)),
        end = Math.min(0.88, (up / Math.cos(a)) * 1.03);
      W.put('wood', pole(at(-end + 0.05), at(0.64), 0.043, 0.036, 6, false), { tint, paint: shade(Q(0.8, 1.12)) });
      W.put('wood', pole(at(0.64), at(0.9), 0.036, 0.003, 6, false), { tint: 0xb9956a }); // (its point, new wood where it was cut)
    }
  // lashed where they cross
  W.seen(() => {
    for (let s = from; s < l / 2; s += step)
      W.put('hemp', ring(0.115, 0.014, { n: 9, m: 3 }), {
        at: [s + 0.1, 0, 0],
        turn: [0, PI / 2 + 0.2, 0],
        tint: ROPE,
      });
  });
  return W;
};
// a rack of them, along x: `n` spears leaning in the notches of a rail `h` up, their heads toward `lean` (z)
export const rack = (W, w, h, n, { lean = 0.14, seed = 1 } = {}) => {
  for (const s of [-1, 1]) {
    W.put('wood', plank(0.085, h + 0.06, 0.085, { rows: 4, seed: seed + s, b: 0.014, wander: 0.008 }), {
      at: [(s * w) / 2, 0, 0],
      tint: 0x7a5b3f,
    });
    W.put('wood', plank(0.09, 0.5, 0.07, { seed: seed + s + 4, b: 0.012 }), {
      at: [(s * w) / 2, 0.035, -0.25],
      turn: LONG,
      tint: DARK,
    });
  }
  for (const [y, k] of [
    [h - 0.08, 1],
    [0.3, 0.85],
  ])
    W.put('wood', plank(0.075, w + 0.12, 0.05, { rows: 3, seed: seed + y, b: 0.01 }), {
      at: [w / 2 + 0.06, y, 0.055],
      turn: ACROSS,
      tint: 0x7a5b3f,
      paint: shade(k),
    });
  for (let i = 0; i <= n; i++) {
    // the pegs between them
    const x = lerp(-w / 2 + 0.1, w / 2 - 0.1, i / n);
    W.put('wood', pole(V(x, h - 0.08, 0.06), V(x, h - 0.065, -0.1), 0.013, 0.011, 5), { tint: 0xa07c54 });
  }
  for (let i = 0; i < n; i++) {
    const x = lerp(-w / 2 + 0.1, w / 2 - 0.1, (i + 0.5) / n) + 0.02 * Math.sin(i * 5 + seed);
    spear(W, V(x, 0, -0.03 - lean), V(x + 0.03 * Math.sin(i * 7), 2.36, 0.02 + lean * 0.5), { seed: seed + i });
  }
  return W;
};

// ---- a stone tub for a tree, a metre across: a foot, a belly with a band round it, and a thick rolled lip (0.71 up); no earth in it
const TUB = [
  [0.36, 0],
  [0.37, 0.07],
  [0.325, 0.1],
  [0.335, 0.15],
  [0.42, 0.32],
  [0.445, 0.42],
  [0.464, 0.432],
  [0.464, 0.485],
  [0.447, 0.497],
  [0.452, 0.56],
  [0.505, 0.6],
  [0.515, 0.66],
  [0.5, 0.705],
  [0.455, 0.71],
  [0.445, 0.65],
];
const makeTub = (W, { tint = 0xa8a29a } = {}) =>
  W.put(
    'stone',
    skin(16, TUB.length - 1, (u, v, i, j) => {
      const a = u * PI * 2,
        [r, y] = TUB[j];
      // (dark at its foot, and in the turn over and under each band)
      return [
        Math.sin(a) * r,
        y,
        Math.cos(a) * r,
        a * 0.45,
        y * 1.3,
        (0.74 + 0.28 * sm(0, 0.3, y)) * (j === 2 || j === 6 || j === 8 || j === 14 ? 0.72 : 1),
      ];
    }),
    { tint },
  );
export const tub = simply(() => [['stone', new T.CylinderGeometry(0.5, 0.36, 0.7, 12), { at: [0, 0.35, 0] }]], makeTub);

// ---- a clerk's things. A book lying open, its spine along z and its foot toward -z: 0.5 by 0.36, `lines` of writing on it
const makeBook = (W, { w = 0.5, d = 0.36, seed = 1, lines = 11, cover = 0x5a2f22 } = {}) => {
  const q = rng(seed * 19 + 1),
    rise = (t) => 0.012 + 0.034 * Math.sin(Math.min(1, t * 1.5) * PI * 0.62) * (1 - 0.55 * t); // the pages, from the spine out
  for (const s of [-1, 1]) {
    W.put(
      'hemp',
      cut(
        [
          [0, 0],
          [w / 2 + 0.012, 0],
          [w / 2 + 0.012, d + 0.024],
          [0, d + 0.024],
        ],
        0.007,
        0.002,
      ),
      {
        at: [0, 0.001, d / 2 + 0.012],
        turn: [-PI / 2, 0, 0],
        size: [s, 1, 1],
        tint: cover,
      },
    );
    W.put(
      'hemp',
      skin(7, 3, (u, v, i, j) => {
        // over the top of the leaves from the spine, and down their edge
        const t = Math.min(1, u * 1.17),
          down = i === 7;
        return [
          (s * (t * w)) / 2,
          down ? 0.008 : 0.008 + rise(t),
          (s > 0 ? 0.5 - v : v - 0.5) * d,
          t * 0.05,
          v * 0.05,
          down ? 0.62 : t < 0.12 ? 0.7 : 1,
        ];
      }),
      { tint: 0xe9dfc4 },
    );
    // (the leaves' ends, at the head and the foot of it)
    for (const e of [-1, 1])
      W.put(
        'hemp',
        skin(6, 1, (u, v) => [
          s * e * -1 * (u - 0.5) * (w / 2) + (s * w) / 4,
          0.008 + v * rise(s * e < 0 ? u : 1 - u),
          (e * d) / 2,
          u,
          v * 0.02,
          0.68,
        ]),
        { tint: 0xe0d4b4 },
      );
    // what is written there, in lines that run toward -x (he who writes stands at its foot, and looks toward +z)
    const n = s > 0 ? lines : Math.round(lines * 0.6),
      from = s > 0 ? w / 2 - 0.03 : -0.034;
    for (let i = 0; i < n; i++) {
      const z = d / 2 - 0.045 - (i * (d - 0.085)) / (lines - 1),
        l = (w / 2 - 0.066) * (s < 0 && i === n - 1 ? 0.4 : 0.84 + 0.16 * q());
      for (let k = 0; k < 3; k++)
        W.put(
          'hemp',
          skin(1, 1, (u, v) => {
            const x = from - l * lerp((k + 0.9) / 3, k / 3, u);
            return [x, 0.0095 + rise((Math.abs(x) * 2) / w), z - (v - 0.5) * 0.007, 0, 0, 1];
          }),
          { tint: 0x3a3028 },
        );
    }
  }
  return W;
};
export const book = simply(() => [], makeBook);
// ink in a horn pot, and a quill in it
const makeInkpot = (W) => {
  W.put(
    'stone',
    skin(
      10,
      4,
      (u, v, i, j) => {
        const a = u * PI * 2,
          [r, y] = [
            [0.044, 0],
            [0.048, 0.02],
            [0.036, 0.058],
            [0.024, 0.07],
            [0.028, 0.082],
          ][j];
        return [Math.sin(a) * r, y, Math.cos(a) * r, a * r, y, 0.9 + 0.2 * v];
      },
      { inside: 0.3 },
    ),
    { tint: 0x4a4640 },
  );
  W.put('stone', new T.CircleGeometry(0.03, 8), { at: [0, 0.062, 0], turn: [-PI / 2, 0, 0], tint: 0x0c0d14 });
  W.put('hemp', pole(V(0.006, 0.05, 0), V(0.075, 0.25, 0.03), 0.0032, 0.0018, 4, false), { tint: 0xe8e0cc });
  W.put(
    'hemp',
    skin(
      2,
      5,
      (u, v) => {
        const t = 0.38 + 0.66 * v,
          b = Math.sin(PI * Math.min(1, v * 0.86 + 0.14)) * 0.021,
          x = (u - 0.5) * 2 * b;
        return [
          0.006 + 0.069 * t + x * 0.5,
          0.05 + 0.2 * t - Math.abs(x) * 0.5,
          0.03 * t + x,
          u * 0.02,
          v * 0.2,
          u === 0.5 ? 0.85 : 1.05,
        ];
      },
      { inside: 0.95 },
    ),
    { tint: 0xe8e0cc },
  );
  return W;
};
export const inkpot = simply(() => [], makeInkpot);
