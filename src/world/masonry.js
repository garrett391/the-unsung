import * as T from 'three';
import { PI, clamp, lerp, rng } from '../core/util.js';
import { arc, block, cut, noise, shape, simply, sm } from './craft.js';

// What a mason makes (28 Dec 2026, the objects' audit; owner: "the fallen over columns, ... the window at the top of the temple, and the
// courtyard obelisk all look like the blocky old art style"). The mouldings of the court, the halls and the vault were bent pipes in one
// flat colour, a broken column a smooth drum, a broken stone a ball of twelve sides. All of it is laid on a bench (craft.js) in its `fair`
// stone; what is broken off a column in its `stone`, as the column is.

const V = (x, y, z) => new T.Vector3(x, y, z);
export const PALE = 0x8a94a6, // the vault's stone and its darker one, as its columns are (`pillar`)
  DARK = 0x59627a;
const GILT = 0xd09a38;
const FRESH = 1.32; // (where stone has broken it is lighter than where it has stood in the air)
const shaded = (g, col) => {
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return g;
};
const jitter = (q, k = 0.09) => {
  const s = 1 - k + q() * 2 * k;
  return (p, c) => c.multiplyScalar(s);
};

// ---- broken stone
// What is left of a block w by h by d once planes have cut it: [nx, ny, nz, how far from its middle, how light]. Whatever is convex can be made so:
// a dressed stone with its edges off, one with a corner gone, a splinter.
const hewn = (w, h, d, planes, per = 1) => {
  const [a, b, c] = [w / 2, h / 2, d / 2];
  let faces = [];
  const quad = (n, u, v, o) => {
    const p = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([i, j]) => [0, 1, 2].map((k) => o[k] + u[k] * i + v[k] * j));
    faces.push({ n, p, k: 1 });
  };
  for (const s of [-1, 1]) {
    quad([s, 0, 0], [0, s * b, 0], [0, 0, c], [s * a, 0, 0]);
    quad([0, s, 0], [0, 0, s * c], [a, 0, 0], [0, s * b, 0]);
    quad([0, 0, s], [s * a, 0, 0], [0, b, 0], [0, 0, s * c]);
  }
  for (const [x, y, z, far, k] of planes) {
    const l = Math.hypot(x, y, z),
      n = [x / l, y / l, z / l],
      out = (p) => p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - far,
      rim = [];
    const left = [];
    for (const f of faces) {
      const q = [];
      f.p.forEach((p, i) => {
        const r = f.p[(i + 1) % f.p.length],
          e = out(p),
          g = out(r);
        if (e <= 0) q.push(p);
        if (e * g < 0) {
          const t = e / (e - g),
            m = [0, 1, 2].map((j) => p[j] + (r[j] - p[j]) * t);
          q.push(m);
          rim.push(m);
        }
      });
      if (q.length > 2) left.push({ ...f, p: q });
    }
    faces = left;
    if (rim.length < 3) continue;
    // the new face: the points of the cut, in their order round it
    const mid = [0, 1, 2].map((j) => rim.reduce((s, p) => s + p[j], 0) / rim.length),
      N = V(...n),
      U = V(...(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]))
        .cross(N)
        .normalize(),
      W2 = N.clone().cross(U),
      turn = (p) => {
        const e = V(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]);
        return Math.atan2(e.dot(W2), e.dot(U));
      },
      ring = rim
        .map((p) => [turn(p), p])
        .sort((e, g) => e[0] - g[0])
        .map((e) => e[1])
        .filter((p, i, l2) => Math.hypot(...p.map((e, j) => e - l2[(i + 1) % l2.length][j])) > 1e-4);
    if (ring.length > 2) faces.push({ n, p: ring, k });
  }
  const pos = [],
    nor = [],
    uv = [],
    col = [],
    idx = [];
  for (const { n, p, k } of faces) {
    const s = pos.length / 3,
      m = n.map(Math.abs),
      f = m[0] > m[1] && m[0] > m[2] ? [2, 1] : m[1] > m[2] ? [0, 2] : [0, 1];
    for (const e of p) {
      pos.push(...e);
      nor.push(...n);
      uv.push(e[f[0]] / per, e[f[1]] / per);
      col.push(k, 0, 0);
    }
    for (let i = 1; i < p.length - 1; i++) idx.push(s, s + i, s + i + 1);
  }
  return shaded(shape(pos, nor, uv, idx), col);
};
// A stone broken out of dressed work: `breaks` sides of it gone, its edges worn by `b` (0: too small for that to be seen)
export const chunk = (w, h, d, { seed = 1, breaks = 2, b = 0 } = {}) => {
  const q = rng(seed * 331 + 7),
    Q = (a, c) => a + q() * (c - a),
    e = [w / 2, h / 2, d / 2],
    planes = [];
  if (b)
    for (const [i, j] of [
      [0, 1],
      [1, 2],
      [0, 2],
    ])
      for (const s of [-1, 1])
        for (const t of [-1, 1]) {
          const n = [0, 0, 0];
          n[i] = s;
          n[j] = t;
          planes.push([...n, (e[i] + e[j] - b * Q(0.8, 1.6)) * Math.SQRT1_2, 1.12]);
        }
  for (let i = 0; i < breaks; i++) {
    // (a break is two or three faces that lie nearly one way)
    const n = [Q(-1, 1), Q(-1, 1), Q(-1, 1)],
      l = Math.hypot(...n) || 1,
      reach = n.reduce((s, k, j) => s + (Math.abs(k) / l) * e[j], 0) * Q(0.42, 0.72);
    for (let k = b ? 3 : 2; k--;)
      planes.push([...n.map((v) => v / l + Q(-0.3, 0.3)), reach * Q(0.95, 1.1), FRESH * Q(0.86, 1.04)]);
  }
  return hewn(w, h, d, planes);
};
// Lay a shape on the ground as it is turned: its lowest point `sink` under y
const E = new T.Euler(),
  Q4 = new T.Quaternion(),
  P3 = new T.Vector3();
const lieDown = (W, g, [x, y, z], turn, { sink = 0.015, ...o } = {}) => {
  Q4.setFromEuler(E.set(...turn));
  const p = g.attributes.position;
  let low = 1e9;
  for (let i = 0; i < p.count; i++) low = Math.min(low, P3.fromBufferAttribute(p, i).applyQuaternion(Q4).y);
  return W.put('fair', g, { at: [x, y - low - sink, z], turn, ...o });
};
// loose stones, each [x, z, how big]: splinters of dressed work, no two alike. Small ones cast nothing
export const rubble = (W, list, { tint = PALE, seed = 1, y = 0.01 } = {}) => {
  const q = rng(seed * 97 + 3),
    Q = (a, c) => a + q() * (c - a);
  list.forEach(([x, z, s], i) => {
    const g = chunk(s * Q(1.7, 2.3), s * Q(1.0, 1.6), s * Q(1.2, 1.9), {
        seed: seed * 71 + i,
        breaks: 3 + (i % 2),
        b: s > 0.3 ? 0.02 : 0,
      }),
      lay = () => lieDown(W, g, [x, y, z], [Q(-0.25, 0.25), Q(0, 6.3), Q(-0.25, 0.25)], { tint, paint: jitter(q) });
    if (s < 0.14) W.seen(lay);
    else lay();
  });
};

// ---- shafts: whatever stands up with the same outline all the way: `ring(y)` gives it round once, [x, z, the way it faces x, z, how light], its last point
// on its first; `rows` its heights, [y, how far in, how light]. `foot` and `head`: null (not seen), or how rough the break is there (0: sawn).
const prism = (rows, ring, { foot = null, head = null, seed = 1, per = [0.6, 0.9], cap = 1 } = {}) => {
  const pos = [],
    nor = [],
    uv = [],
    col = [],
    idx = [],
    n = noise(seed * 13 + 5, 7),
    fine = noise(seed * 17 + 1, 19),
    y0 = rows[0][0],
    y1 = rows[rows.length - 1][0],
    // how far a break stands out or in at a place across it
    rough = (x, z, k) => k * (n(x * 0.9 + 0.5, z * 0.9 + 0.5) + 0.12 * fine(x * 0.8 + 0.3, z * 0.8 + 0.1) + 0.6 * x),
    at = rows.map(([y, inset = 0, k = 1], j) => {
      const end = j === 0 ? foot : j === rows.length - 1 ? head : 0;
      return ring(y).map(([x, z, nx, nz, s = 1]) => {
        const p = [x - nx * inset, y + (end ? rough(x, z, end) : 0), z - nz * inset];
        return { p, nx, nz, k: k * s };
      });
    }),
    m = at[0].length;
  at.forEach((l) => {
    let a = 0;
    l.forEach(({ p, nx, nz, k }, i) => {
      if (i) a += Math.hypot(p[0] - l[i - 1].p[0], p[2] - l[i - 1].p[2]);
      pos.push(...p);
      nor.push(nx, 0, nz);
      uv.push(a / per[0], p[1] / per[1]);
      col.push(k, 0, 0);
    });
  });
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < m - 1; i++) {
      const p = j * m + i;
      idx.push(p, p + 1, p + 1 + m, p, p + 1 + m, p + m);
    }
  const tri = (a, b, c, k, even = 0.78) => {
    // (each faces its own way, for stone breaks in flats, but not by as much as it lies (`even`: how little): the light has only four
    // steps, and a break was crumpled paper)
    const N = V(...b)
        .sub(V(...a))
        .cross(V(...c).sub(V(...a)))
        .normalize(),
      s = pos.length / 3;
    N.lerp(V(0, Math.sign(N.y) || 1, 0), even).normalize();
    for (const p of [a, b, c]) {
      pos.push(...p);
      nor.push(N.x, N.y, N.z);
      uv.push(p[0], p[2]);
      col.push(k, 0, 0);
    }
    idx.push(s, s + 1, s + 2);
  };
  for (const [end, l, y, up] of [
    [foot, at[0], y0, -1],
    [head, at[rows.length - 1], y1, 1],
  ]) {
    if (end === null) continue;
    const tone = (a) => (end ? FRESH * (0.92 + 0.16 * fine(a[0] * 1.7, a[2] * 1.7)) : 0.95) * cap,
      // (its rim has more points than what lies inside it needs)
      inner = (f, c) =>
        Array.from({ length: c + 1 }, (_, i) => {
          const o = l[Math.round((i / c) * (m - 1))].p,
            x = o[0] * f,
            z = o[2] * f;
          return [x, y + (end ? rough(x, z, end) * (1 + 0.25 * (1 - f)) : -up * 0.012 * (f < 0.6 ? 1 : 0)), z];
        }),
      c1 = Math.min(m - 1, 20),
      c2 = 9,
      r1 = inner(0.66, c1),
      r2 = inner(0.3, c2),
      o = l.map((e) => e.p);
    const join = (A, B, even) => {
      // (two rings, one with fewer points than the other)
      let i = 0,
        j = 0;
      const s = A.length - 1,
        t = B.length - 1;
      while (i < s || j < t) {
        const outer = j >= t || (i < s && (i + 1) / s <= (j + 1) / t),
          T3 = outer ? [A[i], A[i + 1], B[j]] : [A[i], B[j + 1], B[j]];
        if (up < 0) T3.reverse();
        tri(...T3, tone(B[Math.min(j, t)]), even);
        if (outer) i++;
        else j++;
      }
    };
    join(o, r1, 0.95); // (all round the rim the triangles are thin: lit each its own way they were a star)
    join(r1, r2, 0.82);
    const mid = [0, y + (end ? rough(0, 0, end) * 1.25 : -up * 0.012), 0];
    for (let i = 0; i < c2; i++) {
      const T3 = [r2[i], r2[i + 1], mid];
      if (up < 0) T3.reverse();
      tri(...T3, tone(T3[0]) * (end ? 1 : 0.75));
    }
  }
  return shaded(shape(pos, nor, uv, idx), col);
};

// ---- a fallen piece of a column, its flutes those of `pillar` (joinery.js): `l` long, standing on y = 0 until it is laid down; broken off at its
// head, and at its foot sawn, as the drum of a column is, or broken too
const FLUTE = [
  [0, 0, 1],
  [0.16, 0, 1.06],
  [0.24, 0.45, 0.8],
  [0.58, 1, 0.52],
  [0.92, 0.45, 0.8],
];
const fluted =
  (r, n = 18) =>
  () =>
    Array.from({ length: n * FLUTE.length + 1 }, (_, i) => {
      const [f, d, k] = FLUTE[i % FLUTE.length],
        a = ((Math.floor(i / FLUTE.length) + f) / n) * PI * 2,
        x = r * (1 - 0.1 * d),
        t = a + (d === 0.45 ? (f < 0.5 ? 0.75 : -0.75) : 0);
      return [Math.sin(a) * x, Math.cos(a) * x, Math.sin(t), Math.cos(t), k];
    });
export const drum = simply(
  (l, { r = 0.42 } = {}) => [['stone', new T.CylinderGeometry(r, r, l, 8), { at: [0, l / 2, 0] }]],
  (W, l, { r = 0.42, tint = PALE, seed = 1, foot = 0, head = 0.1 } = {}) =>
    W.put('stone', prism([[0], [l * 0.5, 0, 0.97], [l]], fluted(r), { foot, head, seed, cap: 0.86 }), {
      tint,
      paint: (p, c, n) => c.multiplyScalar(0.8 + 0.1 * sm(-0.6, 0.5, n.y)),
    }),
);
// the rough top of what still stands of it, at `y` (over the open end of a `pillar` that is `short`)
export const stump = (W, y, { r = 0.4, tint = PALE, seed = 1 } = {}) =>
  W.put('stone', prism([[-0.14], [0.02]], fluted(r), { head: 0.11, seed }), { at: [0, y, 0], tint });

// ---- mouldings
// A run of moulding standing up y, `l` long: `rows` go round its section from the wall on one side to the wall on the other, [x, z out from the wall].
// It faces to the left of the way they go round, seen from above... so list them from low x to high x, and it faces +z.
const mould = (rows, l, { ends = true } = {}) => {
  const pos = [],
    nor = [],
    uv = [],
    idx = [];
  let a = 0;
  for (let j = 0; j < rows.length - 1; j++) {
    const [x0, z0] = rows[j],
      [x1, z1] = rows[j + 1],
      k = Math.hypot(x1 - x0, z1 - z0) || 1,
      s = pos.length / 3;
    for (const y of [0, l])
      for (const [x, z, b] of [
        [x0, z0, a],
        [x1, z1, a + k],
      ]) {
        pos.push(x, y, z);
        nor.push(-(z1 - z0) / k, 0, (x1 - x0) / k);
        uv.push(b / 1.1, y / 1.1);
      }
    idx.push(s, s + 1, s + 3, s, s + 3, s + 2);
    a += k;
  }
  if (ends)
    for (const e of [0, 1]) {
      const s = pos.length / 3;
      for (const [x, z] of rows) {
        pos.push(x, e * l, z);
        nor.push(0, e ? 1 : -1, 0);
        uv.push(x / 1.1, z / 1.1);
      }
      for (const f of T.ShapeUtils.triangulateShape(
        rows.map(([x, z]) => new T.Vector2(x, z)),
        [],
      )) {
        const [p, q, r] = f.map((i) => rows[i]),
          turn = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); // (seen from above, x to the right and z down)
        idx.push(...(turn > 0 === !e ? [s + f[0], s + f[1], s + f[2]] : [s + f[0], s + f[2], s + f[1]]));
      }
    }
  return shape(pos, nor, uv, idx);
};
// The same laid level along x from 0 to l, in stones about `each` long with an open joint between them. `rows`: [y, z out from the wall], from the foot up
export const course = (W, l, rows, { each = 1.7, tint = PALE, seed = 1, k = 0.07 } = {}) => {
  const q = rng(seed * 41 + 9),
    n = Math.max(1, Math.round(l / each));
  for (let i = 0; i < n; i++)
    W.put('fair', mould(rows, l / n - 0.012, { ends: n > 1 }), {
      at: [l - (l / n) * i - 0.006, 0, 0],
      turn: [0, 0, PI / 2],
      tint,
      paint: jitter(q, k),
    });
};
// what runs along a wall where a vault springs from it, and at its foot: [y, z]
export const CORNICE = [
    [-0.16, 0],
    [-0.13, 0.04],
    [-0.05, 0.06],
    [0.01, 0.12],
    [0.03, 0.17],
    [0.12, 0.17],
    [0.15, 0.13],
    [0.16, 0],
  ],
  SKIRTING = [
    [0, 0.17],
    [0.15, 0.17],
    [0.18, 0.14],
    [0.21, 0.13],
    [0.26, 0.05],
    [0.27, 0],
  ];
// Stones round part of a circle (standing in x, y; `a` from the top toward the right, on through `l`), `n` of them, each `m` flats round
export const voussoirs = (
  W,
  rows,
  n,
  { a = -PI / 2, l = PI, m = 3, tint = PALE, seed = 1, k = 0.08, gap = 0.006, skip = -1 } = {},
) => {
  const q = rng(seed * 53 + 11),
    g = gap / rows[0][0],
    one = arc(rows, 0, l / n - g * 2, m),
    uv = one.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.1, uv.getY(i) / 1.1);
  for (let i = 0; i < n; i++) {
    const paint = jitter(q, k);
    if (i !== skip) W.put('fair', one, { turn: [0, 0, -(a + (l * i) / n + g)], tint, paint });
  }
};
// A rib under a vault: `r` its outer edge, `t` how thick; [how far round from the top, how far on] as above
export const rib = (W, r, t, n, o = {}) =>
  voussoirs(
    W,
    [
      [r, -t],
      [r - t * 0.55, -t],
      [r - t * 0.8, -t * 0.62],
      [r - t * 1.1, -t * 0.4],
      [r - t * 1.1, t * 0.4],
      [r - t * 0.8, t * 0.62],
      [r - t * 0.55, t],
      [r, t],
    ],
    n,
    o,
  );
// What stands round an arched opening: stones up both sides and round its head. `hw` half the opening's width, `spr` where the arch springs (0: the head
// only), `w` how broad, `d` how far it stands out; `key`: a keystone; `y0`: where its feet stand
export const surround = (
  W,
  hw,
  spr,
  {
    w = 0.3,
    d = 0.16,
    tint = PALE,
    dark = DARK,
    seed = 1,
    n,
    courses,
    key = false,
    foot = true,
    back = 0.05,
    y0 = 0,
  } = {},
) => {
  const rows = [
      [hw - 0.015, -back],
      [hw - 0.015, d * 0.62],
      [hw + 0.02, d * 0.72],
      [hw + w * 0.52, d * 0.72],
      [hw + w * 0.6, d * 0.94],
      [hw + w * 0.78, d],
      [hw + w * 0.94, d * 0.86],
      [hw + w, d * 0.4],
      [hw + w, -back],
    ],
    q = rng(seed * 59 + 1),
    many = n || Math.round(((hw + w / 2) * PI) / 0.36) | 1;
  W.shade(
    [
      ['fair', new T.TorusGeometry(hw + w / 2, w * 0.42, 4, 10, PI), { at: [0, spr, 0], size: [1, 1, d / (w * 0.42)] }],
      ...(spr - y0 > 0.3
        ? [-1, 1].map((s) => [
            'fair',
            new T.BoxGeometry(w, spr - y0, d),
            { at: [s * (hw + w / 2), (spr + y0) / 2, d / 2] },
          ])
        : []),
    ],
    () => {
      W.at(0, spr, 0, 0, () => voussoirs(W, rows, many, { tint, seed, skip: key ? (many - 1) / 2 : -1 }));
      if (key) {
        const a = PI / many / 2 + 0.035,
          r0 = hw - 0.05,
          r1 = hw + w + 0.16;
        W.put(
          'fair',
          cut(
            [
              [-Math.sin(a) * r0, Math.cos(a) * r0],
              [Math.sin(a) * r0, Math.cos(a) * r0],
              [Math.sin(a) * r1 * 1.12, r1],
              [-Math.sin(a) * r1 * 1.12, r1],
            ],
            d * 1.55 + back,
            0.022,
          ),
          { at: [0, spr, -back], tint, paint: jitter(q, 0.03) },
        );
        // the company's lozenge on it
        if (key === 'device')
          W.put('iron', lozenge(w * 0.3, w * 0.42, d * 0.3), { at: [0, spr + hw + w * 0.55, d * 1.53], tint: GILT });
      }
      const h = spr - y0;
      if (h < 0.3) return;
      const up = foot ? 0.2 : 0,
        c = courses || Math.round((h - up) / 0.46),
        lie = rows.map(([x, z]) => [x, z]);
      for (const s of [-1, 1]) {
        for (let i = 0; i < c; i++)
          W.put('fair', mould(lie, (h - up) / c - 0.01), {
            at: [0, y0 + up + ((h - up) * i) / c + 0.005, 0],
            size: [s, 1, 1],
            tint,
            paint: jitter(q),
          });
        if (foot)
          W.put('fair', block(w + 0.1, up, d + 0.07 + back, 0.018), {
            at: [s * (hw + w / 2), y0 + up / 2, (d + 0.07 - back) / 2],
            tint: dark,
          });
      }
    },
  );
};
// A flight of steps `w` wide, `n` of them, each `rise` high and `run` deep: from 0, 0, 0 it climbs toward +z (`rise` below 0: it goes down). The
// treads are hollowed where people have walked
export const flight = (W, w, n, rise, run, { tint = DARK, worn = 0.022, seed = 1 } = {}) => {
  const q = rng(seed * 61 + 5),
    nx = 8,
    dn = rise < 0,
    h = Math.abs(rise),
    lip = 0.03,
    // one step, from the front of it: up its face, over the lip, and back along its top
    rows = [
      [0, lip],
      [h - 0.055, lip],
      [h - 0.05, 0.004],
      [h - 0.012, 0],
      [h, 0.014],
      [h, run + (dn ? 0 : lip)],
    ],
    dip = (u, z) => worn * Math.exp(-(((u - 0.5) / 0.23) ** 2)) * sm(run * 1.1, 0, z);
  for (let k = 0; k < n; k++) {
    const pos = [],
      nor = [],
      uv = [],
      col = [],
      idx = [],
      o = q();
    for (let j = 0; j < rows.length - 1; j++) {
      const [a, za] = rows[j],
        [b, zb] = rows[j + 1],
        l = Math.hypot(b - a, zb - za),
        s = pos.length / 3;
      for (const [y, z, v] of [
        [a, za, 0],
        [b, zb, l],
      ])
        for (let i = 0; i <= nx; i++) {
          const u = i / nx,
            hollow = y > h * 0.5 ? dip(u, z) : 0;
          pos.push((u - 0.5) * w, y - hollow, z);
          nor.push(0, (zb - za) / l, -(b - a) / l);
          uv.push(u * w + o, v + j * 0.3 + o);
          col.push(
            (j === 0 ? 0.72 + 0.2 * sm(0, h, y) : j === 1 ? 0.6 : j < 4 ? 1.18 : 1 - 0.18 * sm(run * 0.55, run, z)) *
              (1 + 6 * hollow),
            0,
            0,
          );
        }
      for (let i = 0; i < nx; i++) {
        const p = s + i,
          r = p + nx + 1;
        idx.push(p, r + 1, p + 1, p, r, r + 1);
      }
    }
    // (going down, one comes over the lip of a step first: it is the same step seen from the other side, so its face is turned round)
    W.put('fair', shaded(shape(pos, nor, uv, idx), col), {
      at: [0, dn ? -h * (k + 1) : h * k, dn ? run * (k + 1) : run * k],
      turn: dn ? [0, PI, 0] : [0, 0, 0],
      tint,
      paint: jitter(q, 0.06),
    });
  }
};

// ---- square work: mouldings that go round something square. `rows`: [half as wide, y] from the foot up
const square = (rows, per = 1.1) => {
  const pos = [],
    nor = [],
    uv = [],
    idx = [];
  for (let e = 0; e < 4; e++) {
    const c = [1, 0, -1, 0][e],
      s = [0, 1, 0, -1][e];
    for (let j = 0; j < rows.length - 1; j++) {
      const [a, y0] = rows[j],
        [b, y1] = rows[j + 1],
        l = Math.hypot(b - a, y1 - y0) || 1,
        o = pos.length / 3;
      for (const [r, y] of [rows[j], rows[j + 1]])
        for (const t of [-1, 1]) {
          pos.push(t * r * c + r * s, y, -t * r * s + r * c);
          nor.push((s * (y1 - y0)) / l, -(b - a) / l, (c * (y1 - y0)) / l);
          uv.push((t * r) / per, (y + r) / per);
        }
      idx.push(o, o + 1, o + 3, o, o + 3, o + 2);
    }
  }
  return shape(pos, nor, uv, idx);
};
// ---- the obelisks of the court: two steps, a die with the company's device on each side of it, and a shaft with a tall frame cut on each face and the
// device over and over up it, to a gilt point. `Y` its shaft's height; broken, a stretch of the same shaft from `from` to `to` can be laid by itself.
const OB = { foot: 1.86, h: 6.4, w0: 0.5, w1: 0.3, tip: 0.72 };
const wide = (y) => lerp(OB.w0, OB.w1, y / OB.h);
const four = (y) => {
  const r = wide(y),
    b = 0.045,
    out = [];
  for (let e = 0; e < 4; e++) {
    const c = [1, 0, -1, 0][e],
      s = [0, 1, 0, -1][e];
    for (const t of [-1, -0.36, 0.3, 1]) {
      const x = clamp(t * r, -r + b, r - b);
      out.push([x * c + r * s, -x * s + r * c, s, c, Math.abs(t) === 1 ? 1.06 : 1]);
    }
  }
  return [...out, out[0]];
};
// a lozenge standing out from a face, its middle at 0
const lozenge = (w, h, d) => {
  const g = new T.ConeGeometry(1, d, 4, 1, true).toNonIndexed();
  g.rotateX(PI / 2);
  g.scale(w, h, 1);
  g.translate(0, 0, d / 2);
  g.computeVertexNormals();
  return g;
};
const onFaces = (fn) => {
  for (let e = 0; e < 4; e++) fn((e * PI) / 2);
};
const shaftOf = (W, from, to, { tint, seed = 1, foot = null, head = null }) => {
  const rows = [[from]];
  for (const j of [1.62, 3.3, 4.9])
    if (j > from + 0.25 && j < to - 0.25)
      rows.push([j - 0.014], [j - 0.004, 0.012, 0.45], [j + 0.004, 0.012, 0.45], [j + 0.014]);
  rows.push([to]);
  W.put('fair', prism(rows, four, { foot, head, seed, per: [1.1, 1.1] }), {
    tint,
    paint: (p, c, n) => c.multiplyScalar(1 + 0.04 * Math.sin(p.x * 3 + p.y * 2.3)),
  });
  // the frame and what is in it, as far as there is stone behind them
  const lo = Math.max(0.3, from + (foot ? foot * 2.2 : 0.02)),
    hi = Math.min(5.95, to - (head ? head * 2.2 : 0.02)),
    lean = Math.atan2(OB.w0 - OB.w1, OB.h);
  W.seen(() =>
    onFaces((a) => {
      for (const s of [-1, 1]) {
        const x = (y) => s * (wide(y) - 0.13),
          l = hi - lo;
        W.within(new T.Matrix4().makeRotationY(a), () =>
          W.put('fair', block(0.06, l, 0.026, 0.009), {
            at: [(x(lo) + x(hi)) / 2, (lo + hi) / 2, wide((lo + hi) / 2) + 0.004],
            turn: [-lean, 0, s * lean],
            tint,
            paint: (p, c) => c.multiplyScalar(1.05),
          }),
        );
      }
      for (const y of [0.3, 5.95])
        if (y >= lo - 0.01 && y <= hi + 0.01)
          W.within(new T.Matrix4().makeRotationY(a), () =>
            W.put('fair', block((wide(y) - 0.13) * 2 + 0.06, 0.06, 0.026, 0.009), {
              at: [0, y, wide(y) + 0.004],
              tint,
              paint: (p, c) => c.multiplyScalar(1.05),
            }),
          );
      for (let i = 0; i < 7; i++) {
        const y = 0.86 + i * 0.74,
          k = 1 - i * 0.065;
        if (y - 0.33 * k < lo || y + 0.3 * k > hi) continue;
        W.within(new T.Matrix4().makeRotationY(a), () => {
          // (each in a bed cut for it, dark)
          W.put('fair', lozenge(0.2 * k, 0.28 * k, 0.012), {
            at: [0, y, wide(y) - 0.001],
            turn: [-lean, 0, 0],
            tint,
            paint: (p, c) => c.multiplyScalar(0.42),
          });
          W.put('fair', lozenge(0.145 * k, 0.21 * k, 0.07), { at: [0, y, wide(y) + 0.004], turn: [-lean, 0, 0], tint });
        });
      }
    }),
  );
};
const pointOf = (W, y) =>
  W.put(
    'iron',
    square(
      [
        [OB.w1 + 0.012, y],
        [OB.w1 + 0.03, y + 0.03],
        [OB.w1 + 0.012, y + 0.06],
        [0.004, y + OB.tip],
      ],
      0.6,
    ),
    { tint: GILT },
  );
const obeliskFoot = (W, { tint, dark, seed }) => {
  const q = rng(seed * 83 + 1);
  // two steps, each of four stones laid round
  for (const [r, y, h] of [
    [1.0, 0, 0.26],
    [0.86, 0.26, 0.22],
  ])
    onFaces((a) =>
      W.within(new T.Matrix4().makeRotationY(a), () =>
        W.put('fair', block(r * 1.4 - 0.01, h, r * 0.6 - 0.01, 0.024), {
          at: [-r * 0.3, y + h / 2, r * 0.7],
          tint,
          paint: jitter(q, 0.08),
        }),
      ),
    );
  // the die, between a base and a cornice
  W.put(
    'fair',
    square([
      [0.86, 0.48],
      [0.84, 0.52],
      [0.84, 0.6],
      [0.8, 0.66],
      [0.75, 0.68],
      [0.74, 0.74],
      [0.7, 0.76],
      [0.7, 1.44],
      [0.73, 1.47],
      [0.74, 1.52],
      [0.8, 1.6],
      [0.86, 1.63],
      [0.86, 1.73],
      [0.82, 1.77],
      [0.62, 1.8],
      [0.6, OB.foot],
      [0.4, OB.foot],
    ]),
    { tint, paint: (p, c, n) => c.multiplyScalar(p.y > 0.75 && p.y < 1.45 ? 0.94 : n.y < -0.2 ? 0.8 : 1.04) },
  );
  W.seen(() =>
    onFaces((a) =>
      W.within(new T.Matrix4().makeRotationY(a), () => {
        for (const s of [-1, 1]) {
          W.put('fair', block(0.06, 0.6, 0.05, 0.014), { at: [s * 0.56, 1.1, 0.705], tint });
          W.put('fair', block(1.18, 0.06, 0.05, 0.014), { at: [0, 1.1 + s * 0.27, 0.705], tint });
        }
        W.put(
          'fair',
          cut(
            [
              [0, -0.2],
              [0.15, 0],
              [0, 0.2],
              [-0.15, 0],
            ],
            0.03,
            0.012,
          ),
          { at: [0, 1.13, 0.698], tint },
        );
        W.put('iron', lozenge(0.095, 0.13, 0.03), { at: [0, 1.13, 0.727], tint: GILT });
        for (const s of [-1, 1]) W.put('fair', lozenge(0.07, 0.07, 0.03), { at: [s * 0.36, 1.13, 0.698], tint: dark });
      }),
    ),
  );
};
const four4 = (y0, y1) => new T.CylinderGeometry(wide(y1) * 1.41, wide(y0) * 1.41, y1 - y0, 4).rotateY(PI / 4);
export const obelisk = simply(
  ({ broken = 0 } = {}) => [
    ['fair', new T.BoxGeometry(2, 0.48, 2), { at: [0, 0.24, 0] }],
    ['fair', new T.BoxGeometry(1.5, 1.38, 1.5), { at: [0, 1.17, 0] }],
    ['fair', four4(0, broken || OB.h), { at: [0, OB.foot + (broken || OB.h) / 2, 0] }],
    ...(broken
      ? []
      : [['fair', new T.ConeGeometry(0.43, OB.tip, 4).rotateY(PI / 4), { at: [0, OB.foot + OB.h + OB.tip / 2, 0] }]]),
  ],
  (W, { broken = 0, tint = 0x8f93a1, dark = 0x4e4d57, seed = 1 } = {}) => {
    obeliskFoot(W, { tint, dark, seed });
    W.at(0, OB.foot, 0, 0, () => {
      shaftOf(W, 0, broken || OB.h, { tint, seed, head: broken ? 0.2 : null });
      if (!broken) pointOf(W, OB.h);
    });
  },
);
// a stretch of its shaft, thrown down: lying along +x from 0, one face of it on the ground
export const obeliskLength = simply(
  (from, to) => [['fair', four4(from, to), { at: [(to - from) / 2, wide(from), 0], turn: [0, 0, -PI / 2] }]],
  (W, from, to, { tint = 0x8f93a1, seed = 1, tip = false } = {}) =>
    W.within(
      new T.Matrix4()
        .makeRotationZ(-PI / 2 - Math.atan2(OB.w0 - OB.w1, OB.h))
        .premultiply(new T.Matrix4().makeTranslation(0, wide(from), 0))
        .multiply(new T.Matrix4().makeTranslation(0, -from, 0)),
      () => {
        shaftOf(W, from, to, { tint, seed, foot: 0.17, head: tip ? null : 0.17 });
        if (tip) pointOf(W, to);
      },
    ),
);

// ---- the round window over the doors: a moulded ring of stones, a wheel of twelve lights round a small one, and leaded glass in them.
// `whole`: the glass is all there, in the company's colours; else most of it is out, and what is behind it is the Usurper's light
export const roseStone = (W, R, { tint, dark, seed = 1 }) => {
  voussoirs(
    W,
    [
      [R - 0.04, -0.04],
      [R - 0.04, 0.06],
      [R + 0.02, 0.09],
      [R + 0.06, 0.15],
      [R + 0.14, 0.17],
      [R + 0.18, 0.22],
      [R + 0.29, 0.24],
      [R + 0.36, 0.19],
      [R + 0.38, -0.04],
    ],
    20,
    { a: 0, l: PI * 2, m: 2, tint, seed },
  );
  const n = 12,
    r0 = R * 0.3,
    r1 = R * 0.76,
    half = PI / n,
    s = Math.sin(half) * r1,
    bar = (r, t) => [
      [r - t, 0],
      [r - t * 0.5, 0.1],
      [r + t * 0.5, 0.1],
      [r + t, 0],
    ];
  // the hub, a small ring with a flower in it
  W.put('fair', arc(bar(r0, 0.065), 0, PI * 2, 24), { tint });
  for (let i = 0; i < 6; i++)
    W.at(
      0,
      0,
      0,
      0,
      () => W.put('fair', block(0.03, r0 * 0.92, 0.05, 0.01), { at: [0, r0 * 0.46, 0.03], tint }),
      0,
      (i * PI) / 3,
    );
  for (let i = 0; i < n; i++)
    W.at(
      0,
      0,
      0,
      0,
      () => {
        // a little column, and the round head of the light beside it
        W.at(0, 0, 0, 0, () => {
          W.put('fair', block(0.08, r1 - r0 - 0.06, 0.12, 0.028), { at: [0, (r0 + r1) / 2 + 0.01, 0.045], tint });
          W.put('fair', block(0.13, 0.06, 0.13, 0.02), { at: [0, r1 - 0.02, 0.05], tint });
        });
        W.at(
          Math.sin(half) * r1 * Math.cos(half) * 1.0,
          Math.cos(half) * r1 * Math.cos(half),
          0,
          0,
          () => W.put('fair', arc(bar(s, 0.045), -PI / 2 - 0.05, PI + 0.1, 9), { tint }),
          0,
          -half,
        );
      },
      0,
      (-i * PI) / 6,
    );
};
// its glass: small panes, each its own colour, with the dark of the lead between them. Laid on the bench as `water` (it shines)
export const roseGlass = (W, R, { whole = true, seed = 5 } = {}) => {
  const q = rng(seed),
    pos = [],
    nor = [],
    uv = [],
    dye = [],
    idx = [],
    C = new T.Color(),
    lead = 0.011,
    pane = (pts, hex, k) => {
      // (each pane is let into its leads a little askew, so that one takes the light and the next does not)
      const x = pts.reduce((s, p) => s + p[0], 0) / pts.length,
        y = pts.reduce((s, p) => s + p[1], 0) / pts.length,
        s = pos.length / 3,
        n = V((q() - 0.5) * 0.35, (q() - 0.5) * 0.35, 1).normalize();
      C.setHex(hex).multiplyScalar(k * (0.75 + q() * 0.5));
      for (const [a, b] of pts) {
        const l = Math.hypot(a - x, b - y) || 1,
          f = Math.max(0.3, 1 - (lead * 1.5) / l);
        pos.push(x + (a - x) * f, y + (b - y) * f, 0);
        nor.push(n.x, n.y, n.z);
        uv.push(0, 0);
        dye.push(C.r, C.g, C.b);
      }
      for (let i = 1; i < pts.length - 1; i++) idx.push(s, s + i, s + i + 1);
    },
    RED = 0x7c1820,
    GOLD = 0x9a7434,
    BLUE = 0x1f3560,
    PALEG = 0x5d6a58,
    DIM = 0x274a4c,
    at = (r, a) => [Math.sin(a) * r, Math.cos(a) * r],
    // a ring of panes between two radii, `n` round; the colour by its number
    ring = (r0, r1, n, of, off = 0, m = 1) => {
      for (let i = 0; i < n; i++) {
        const a = ((i + off) / n) * PI * 2,
          b = ((i + 1 + off) / n) * PI * 2,
          pts = [];
        for (let j = 0; j <= m; j++) pts.push(at(r0, a + ((b - a) * j) / m));
        for (let j = m; j >= 0; j--) pts.push(at(r1, a + ((b - a) * j) / m));
        const gone = !whole && q() < 0.42;
        if (!whole) q();
        if (!gone) pane(pts, whole ? of(i) : DIM, whole ? 1 : 0.7);
      }
    };
  ring(0.001, R * 0.13, 6, () => GOLD);
  ring(R * 0.13, R * 0.27, 12, (i) => (i % 2 ? RED : PALEG));
  ring(R * 0.33, R * 0.5, 24, (i) => (i % 4 < 2 ? RED : BLUE));
  ring(R * 0.5, R * 0.64, 24, (i) => (i % 4 < 2 ? RED : BLUE));
  ring(R * 0.64, R * 0.8, 24, (i) => (i % 4 < 2 ? GOLD : PALEG));
  ring(R * 0.8, R * 0.985, 24, () => BLUE, 0, 2);
  const g = shape(pos, nor, uv, idx);
  g.setAttribute('dye', new T.Float32BufferAttribute(dye, 3));
  W.put('water', g, {});
};

// ---- slates, for the roofs: courses of them, each its own grey. Near white; about 1.6 m to the repeat
export const SLATE = 0x4a4550;
export const slates = () => {
  const c = document.createElement('canvas'),
    q = rng(733);
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#3a3a3e';
  g.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 8; j++)
    for (let i = -1; i < 7; i++) {
      const x = i * 42.67 + (j % 2 ? 21 : 0),
        y = j * 32,
        k = 132 + q() * 74,
        d = q() * 3;
      for (const xx of [x, x - 256]) {
        g.fillStyle = `rgb(${k | 0},${(k * 0.99) | 0},${(k * (1.0 + q() * 0.06)) | 0})`;
        g.fillRect(xx + 1.5, y - 3, 39.5, 32 + d);
        g.fillStyle = 'rgba(0,0,0,.34)';
        g.fillRect(xx + 1.5, y + 28 + d, 39.5, 2.5);
        g.fillStyle = 'rgba(255,255,255,.16)';
        g.fillRect(xx + 1.5, y + 25 + d, 39.5, 2);
      }
    }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(1 / 1.6, 1 / 1.6);
  t.anisotropy = 4;
  return t;
};
// a pointed roof of `n` sides, its painting in metres (`flat`: its sides are flats, with an edge between them)
export const spire = (r, h, n, flat = false) => {
  let g = new T.ConeGeometry(r, h, n);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, uv.getX(i) * Math.round((r * PI * 1.3) / 1.6) * 1.6, uv.getY(i) * Math.hypot(r, h));
  if (flat) {
    g = g.toNonIndexed();
    g.computeVertexNormals();
  }
  return g;
};
