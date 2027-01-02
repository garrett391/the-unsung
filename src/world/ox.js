import * as T from 'three';
import { PI, clamp, lerp } from '../core/util.js';
import { shape, simply, sm } from './craft.js';

// The caravans' oxen, lying down (Jan 2027; the owner: they looked poor. They were balls pushed into one another, their feet lying
// clear of them on the sand). `ox(W, { pose, hide, flip, halter })` lays one on a bench, its feet at y = 0 and its head toward +z, about 2.6 m
// from rump to muzzle.
//
// It is cut the way a sculptor does it: the beast is first worked out as a solid (`trunk`, `skull`: bones and muscles run into one another,
// how far any place is from the skin), and then a net of lines is laid on that from inside (`lay`). So it is one skin, hollow
// behind the ribs and full at the haunch, and no more points than it needs; which way each faces, and how much light comes into
// the folds, are asked of the solid and not of the net. A pose is worked out once and every ox that lies so is laid from it.
// All of it is in one stuff of the bench, `hide` (craft.js), and its shadow is thrown by a few boxes' worth of it: where the old one cost
// seven things to draw, twice over, this is one. `ONLY=ox node test/court.mjs` shoots them.

const V = (x, y, z) => new T.Vector3(x, y, z);

// ---- the solid. A part gives how far (x, y, z) is from it, below 0 inside it.
// (run into one another over about `k`)
const melt = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const ball = (cx, cy, cz, rx, ry = rx, rz = rx) => {
  const m = Math.min(rx, ry, rz);
  return (x, y, z) => {
    const a = (x - cx) / rx,
      b = (y - cy) / ry,
      c = (z - cz) / rz,
      l = Math.hypot(a, b, c),
      g = Math.hypot(a / rx, b / ry, c / rz);
    return g < 1e-5 ? -m : (l * (l - 1)) / g;
  };
};
// from one place to another, `r0` thick there and `r1` here; `thin`: how wide it is for its height
const bone = ([ax, ay, az], [bx, by, bz], r0, r1 = r0, thin = 1) => {
  const ux = (bx - ax) / thin,
    uy = by - ay,
    uz = bz - az,
    l2 = ux * ux + uy * uy + uz * uz;
  return (x, y, z) => {
    const px = (x - ax) / thin,
      py = y - ay,
      pz = z - az,
      t = clamp((px * ux + py * uy + pz * uz) / l2, 0, 1);
    return (Math.hypot(px - ux * t, py - uy * t, pz - uz * t) - r0 - (r1 - r0) * t) * (thin < 1 ? 0.5 + thin / 2 : 1);
  };
};
// [part, k]: each melted into all before it; k below 0, pressed into it as a thumb does
const solid = (list) => (x, y, z) => {
  let d = list[0][0](x, y, z);
  for (let i = 1; i < list.length; i++) {
    const k = list[i][1],
      p = list[i][0](x, y, z);
    d = k > 0 ? melt(d, p, k) : -melt(-d, p, -k);
  }
  return d;
};
// one on each side: it is asked of the left one, wherever the place is (half the work, and there is a good deal of it as the game loads)
const twin = (part) => (x, y, z) => part(Math.abs(x), y, z);
const both = (f) => [-1, 1].map(f);

// How it lies. `head`: where the back of its skull is, `nod` (down) and `turn` (to its left) how that is held; `reach`: a foreleg put out in
// front; `shut`: its eyes.
const POSE = {
  watch: { head: [0.05, 0.98, 1.2], nod: 0.5, turn: 0.28 },
  up: { head: [-0.16, 0.84, 1.3], nod: 0.72, turn: -0.5, reach: true },
  low: { head: [0.1, 0.46, 1.5], nod: 0.5, turn: 0.3, shut: true },
  asleep: { head: [-0.12, 0.17, 1.5], nod: 0.06, turn: -0.35, reach: false, shut: true },
};

const trunk = ({ head: H }) => {
  const mid = [H[0] * 0.45, lerp(0.56, H[1], 0.5) + 0.01, lerp(0.8, H[2], 0.5) - 0.02],
    top = [H[0], H[1] - 0.045, H[2] - 0.03];
  return solid([
    [ball(0.01, 0.46, 0.08, 0.37, 0.4, 0.84)], // the ribs
    [ball(0.03, 0.17, -0.1, 0.52, 0.34, 0.86), 0.16], // the belly, let down on the ground
    [ball(0, 0.46, -0.64, 0.33, 0.35, 0.38), 0.14], // the rump
    [bone([0, 0.8, 0.34], [0, 0.765, -0.62], 0.065, 0.06), 0.16], // the back's ridge
    [twin(ball(0.44, 0.66, -0.31, 0.16, 0.17, 0.13)), -0.14], // hollow before the hips
    [twin(bone([0.26, 0.715, -0.5], [0.1, 0.63, -0.94], 0.07, 0.065)), 0.1], // the points of the hips, and back to the seat
    [bone([0, 0.8, 0.68], [0, 0.865, 0.42], 0.15, 0.185, 0.92), 0.14], // the hump over the withers
    [twin(bone([0.17, 0.72, 0.52], [0.3, 0.33, 0.8], 0.13, 0.15)), 0.12], // the blades of its shoulders, down to their points
    [twin(ball(0.46, 0.5, 0.36, 0.13, 0.24, 0.1)), -0.12], // (and hollow behind them)
    [twin(bone([0.29, 0.3, 0.78], [0.34, 0.2, 0.5], 0.145, 0.12)), 0.08], // and back to the elbows
    [bone([0.2, 0.5, -0.64], [0.47, 0.28, -0.22], 0.26, 0.165), 0.05], // the near thigh, drawn up
    [bone([-0.2, 0.42, -0.64], [-0.43, 0.17, -0.3], 0.26, 0.16), 0.13], // the other, sat on
    [ball(0, 0.15, 0.88, 0.24, 0.3, 0.24), 0.14], // the brisket, between its knees
    [bone([0, 0.58, 0.72], mid, 0.29, 0.205, 0.68), 0.13], // the neck
    [bone(mid, top, 0.205, 0.118, 0.78), 0.14],
    [bone([0, 0.2, 1.0], [H[0] * 0.8, H[1] - 0.15, H[2]], 0.12, 0.045, 0.3), 0.07], // the dewlap under it
  ]);
};
// (the head by itself, looking along +z, 0 at the back of its skull)
const skull = solid([
  [ball(0, 0.03, 0.03, 0.112, 0.1, 0.14)],
  [bone([0, 0.025, 0.06], [0, -0.012, 0.33], 0.088, 0.058, 0.92), 0.06], // the long flat of its nose
  [twin(bone([0.05, -0.09, 0.01], [0.026, -0.074, 0.3], 0.066, 0.04)), 0.05], // the jaw
  [twin(ball(0.094, 0.04, 0.095, 0.034, 0.034, 0.048)), 0.03], // over the eyes
  [bone([-0.07, 0.1, -0.03], [0.07, 0.1, -0.03], 0.042), 0.05], // the poll, where the horns stand
  [ball(0, -0.032, 0.375, 0.082, 0.062, 0.07), 0.04], // the muzzle
  [twin(ball(0.05, -0.012, 0.415, 0.032, 0.034, 0.03)), 0.02], // its nostrils' wings
  [ball(0, -0.094, 0.35, 0.045, 0.03, 0.06), 0.025], // the chin
]);

// out from a place inside, until the skin is met
const out = (D, o, d, p, from = 0.05) => {
  let t = from;
  for (let i = 0; i < 16; i++) {
    p.copy(o).addScaledVector(d, t);
    const s = D(p.x, p.y, p.z);
    if (s > -0.0015 && s < 0.0015) break;
    t = Math.max(0.01, t - s * 0.95);
  }
  return p;
};
const facing = (D, p, n, e = 0.012) => {
  // (asked at the four corners of a pyramid about it: two thirds of the work of asking along each way)
  const a = D(p.x + e, p.y - e, p.z - e),
    b = D(p.x - e, p.y - e, p.z + e),
    c = D(p.x - e, p.y + e, p.z - e),
    d = D(p.x + e, p.y + e, p.z + e);
  return n.set(a - b - c + d, c + d - a - b, b + d - a - c).normalize();
};
// how much light comes into a place: what else of the beast stands near over it, and the ground
const open = (D, p, n, floor, wide = 1) => {
  let k = 0;
  for (const [h, w] of [
    [0.04, 1.5],
    [0.1, 0.9],
    [0.2, 0.55],
  ]) {
    const e = h * wide;
    k += (w / wide) * Math.max(0, e - D(p.x + n.x * e, p.y + n.y * e, p.z + n.z * e));
  }
  const low = floor == null ? 1 : lerp(0.62, 1, sm(0, 0.34, p.y - floor + 0.12 * Math.max(0, n.y)));
  return clamp(1 - k * 2.1, 0.45, 1) * low;
};

const PER = 0.5; // metres to the painting of the coat
// A net of `nu` round and `rows.length - 1` along. A row is [where it starts from, the way it goes toward up, toward its left]. `of(p, n, k)`: the colour there
const lay = (D, nu, rows, { floor = null, wide = 1, smooth = 0.012, top = 0, girth = 0.36 } = {}) => {
  const pos = [],
    nor = [],
    uv = [],
    lit = [],
    far = [],
    idx = [],
    d = V(),
    p = V(),
    n = V(),
    m = nu + 1;
  let along = 0;
  rows.forEach(([o, up, left, ahead = 0], j) => {
    const fore = V().crossVectors(left, up);
    let gone = 0; // how far its skin has gone on from the row before
    for (let i = 0; i <= nu; i++) {
      const w = (i / nu) * PI * 2 + PI, // (the seam is under it)
        a = w - top * Math.sin(w); // (and the lines stand closer over its back)
      d.copy(up)
        .multiplyScalar(Math.cos(a))
        .addScaledVector(left, Math.sin(a))
        .multiplyScalar(Math.cos(ahead))
        .addScaledVector(fore, Math.sin(ahead))
        .normalize();
      out(D, o, d, p, far[i] || 0.05);
      facing(D, p, n, smooth);
      far[i] = p.distanceTo(o);
      if (j && i < nu) {
        const b = (j * m + i - m) * 3;
        gone += Math.hypot(p.x - pos[b], p.y - pos[b + 1], p.z - pos[b + 2]) / nu;
      }
      pos.push(p.x, p.y, p.z);
      nor.push(n.x, n.y, n.z);
      // (the hair runs along the lines, closer where the beast is narrower: measured out round each row by itself, it lay in rings on the rump)
      uv.push((a * girth) / PER, 0);
      lit.push(open(D, p, n, floor, wide));
      if (i < nu && j < rows.length - 1) {
        const q = j * m + i;
        idx.push(q, q + 1 + m, q + 1, q, q + m, q + 1 + m);
      }
    }
    along += gone;
    for (let i = 0; i <= nu; i++) uv[(j * m + i) * 2 + 1] = along / PER;
  });
  // (worked out once; then `of(place, which way it faces, how light)` gives its colours, for each coat there is)
  return (of) => {
    const g = shape(pos, nor, uv, idx),
      dye = new Float32Array(pos.length);
    lit.forEach((k, i) => of(p.fromArray(pos, i * 3), n.fromArray(nor, i * 3), k).toArray(dye, i * 3));
    g.setAttribute('dye', new T.BufferAttribute(dye, 3));
    return g;
  };
};
// A round thing along a line of places, [x, y, z, how thick, of what colour]: a leg, a horn, a tail. `flat`: how high it is for its width
const limb = (pts, n, { flat = 1, turn = 0, tip = true, light = () => 1 } = {}) => {
  const P = pts.map((a) => V(a[0], a[1], a[2])),
    pos = [],
    uv = [],
    nor = [],
    dye = [],
    idx = [],
    up = V(),
    side = V(),
    t = V(),
    c = new T.Color();
  let l = 0;
  const m = n + 1,
    row = (o, r, ax, j, col) => {
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * PI * 2 + turn,
          ca = Math.cos(a),
          sa = Math.sin(a);
        const x = side.x * ca + up.x * sa * flat,
          y = side.y * ca + up.y * sa * flat,
          z = side.z * ca + up.z * sa * flat;
        pos.push(o.x + x * r, o.y + y * r, o.z + z * r);
        t.set(side.x * ca + (up.x * sa) / flat, side.y * ca + (up.y * sa) / flat, side.z * ca + (up.z * sa) / flat);
        t.normalize().addScaledVector(ax, j).normalize();
        nor.push(t.x, t.y, t.z);
        uv.push((a * Math.max(r, 0.03)) / PER, l / PER);
        const k = light(o.y + y * r, t.y);
        dye.push(col.r * k, col.g * k, col.b * k);
      }
    };
  const ax = V();
  const turned = P.map((p, j) => {
    ax.copy(P[Math.min(j + 1, P.length - 1)])
      .sub(P[Math.max(j - 1, 0)])
      .normalize();
    return ax.clone();
  });
  up.set(0, 1, 0);
  P.forEach((p, j) => {
    const a = turned[j];
    if (j) l += p.distanceTo(P[j - 1]);
    up.addScaledVector(a, -up.dot(a));
    if (up.lengthSq() < 1e-4) up.set(0, 0, 1).addScaledVector(a, -a.z);
    up.normalize();
    side.crossVectors(up, a);
    const r = pts[j][3],
      r1 = pts[Math.min(j + 1, P.length - 1)][3],
      r0 = pts[Math.max(j - 1, 0)][3];
    c.set(pts[j][4]);
    row(
      p,
      r,
      a,
      clamp((r0 - r1) / (P[Math.min(j + 1, P.length - 1)].distanceTo(P[Math.max(j - 1, 0)]) || 1), -1, 1),
      c,
    );
  });
  let rows = P.length;
  if (tip) {
    const a = turned[rows - 1],
      r = pts[rows - 1][3];
    row(P[rows - 1].clone().addScaledVector(a, r * 0.45), r * 0.5, a, 1.6, c);
    row(P[rows - 1].clone().addScaledVector(a, r * 0.6), 0.0001, a, 9, c);
    rows += 2;
  }
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < n; i++) {
      const q = j * m + i;
      idx.push(q, q + 1, q + 1 + m);
      if (j < rows - 2 || !tip) idx.push(q, q + 1 + m, q + m);
    }
  const g = shape(pos, nor, uv, idx);
  g.setAttribute('dye', new T.Float32BufferAttribute(dye, 3));
  return g;
};

// ---- the colours. An ox's coat is not one: it is darkest on the head, the neck, the hump and the shins, and pale under the belly, inside the
// legs, and in a ring round the muzzle.
const HIDES = {
  red: [0x70492f, 0x3f2a1f, 0xa58561],
  dun: [0x96785a, 0x5a4534, 0xc6b08e],
  dark: [0x54402f, 0x33261f, 0x8a7056],
  grey: [0x9a8c78, 0x564c44, 0xc8bba4],
};
const NOSE = new T.Color(0x2c2422),
  HORN = new T.Color(0xc8b896),
  HORNTIP = new T.Color(0x3a302a),
  HOOF = new T.Color(0x30281f);

// the line its net is laid from, from its tail to inside its skull
const along = (pose) => {
  const H = pose.head,
    c = new T.CatmullRomCurve3([
      V(0, 0.44, -0.86),
      V(0.01, 0.42, -0.5),
      V(0.01, 0.42, 0),
      V(0, 0.46, 0.45),
      V(H[0] * 0.08, lerp(0.56, H[1], 0.12), 0.78),
      V(H[0] * 0.48, lerp(0.56, H[1], 0.56), lerp(0.8, H[2], 0.52)),
      V(...H),
    ]),
    rows = [],
    t = V(),
    U = V(0, 1, 0),
    Z = V(0, 0, 1);
  const AT = [
    0, 0, 0, 0, 0.04, 0.085, 0.13, 0.18, 0.235, 0.29, 0.35, 0.41, 0.465, 0.515, 0.56, 0.6, 0.64, 0.68, 0.725, 0.775,
    0.83, 0.89, 0.95, 1,
  ];
  AT.forEach((s, j) => {
    const o = c.getPoint(s);
    // (the rows lean less than the line does, or they would run into each other over the withers)
    c.getTangent(s, t).lerp(Z, 0.38).normalize();
    const left = V().crossVectors(U, t).normalize(),
      up = V().crossVectors(t, left).normalize();
    rows.push([o, up, left, j < 4 ? [-1.52, -1.12, -0.72, -0.34][j] : s === 1 ? 0.9 : 0]);
  });
  return rows;
};

const made = {};
const body = (name, hide) =>
  (made[name + hide] ||= (() => {
    const pose = POSE[name],
      net = (made['net' + name] ||= lay(trunk(pose), 26, along(pose), { floor: 0, smooth: 0.036, top: 0.34 })),
      [main, dark, pale] = HIDES[hide].map((h) => new T.Color(h)),
      c = new T.Color(),
      H = pose.head,
      coat = (p, n, k) => {
        const neck = sm(0.72, 1.15, p.z),
          hump = sm(0.72, 1.0, p.y) * sm(0.05, 0.4, p.z),
          under = sm(0.4, 0.14, p.y) * sm(0.45, -0.3, n.y) * (1 - neck);
        c.copy(main)
          .lerp(dark, clamp(0.85 * neck + 0.8 * hump + 0.3 * sm(0.3, 0.9, n.y) * sm(0.6, 0.8, p.y), 0, 0.95))
          .lerp(pale, 0.7 * under);
        return c.multiplyScalar(k);
      },
      shade = (y, ny) => lerp(0.5, 1, sm(0.0, 0.16, y + 0.05 * ny)),
      leg = (pts, n = 8) =>
        limb(
          pts.map((a) => [a[0], a[1], a[2], a[3], a[4] ?? dark]),
          n,
          { light: shade },
        ),
      half = main.clone().lerp(dark, 0.5),
      // two toes, side by side
      hoof = (x, y, z, a, e = 0) =>
        both((s) => {
          const ca = Math.cos(a),
            sa = Math.sin(a),
            q = (f, w, h, r) => [x + sa * f + ca * w * s, y + h, z + ca * f - sa * w * s, r, HOOF];
          return limb(
            [q(-0.075, 0.016, 0.014 + e, 0.034), q(0.02, 0.026, 0, 0.034), q(0.075, 0.02, -0.014, 0.022)],
            6,
            {
              flat: 1.1,
              light: shade,
            },
          );
        });
    const parts = [net(coat)];
    // the forelegs, folded under its chest: one sees the knee, and the shin going back under. Or one put out before it
    for (const s of [-1, 1]) {
      if (s > 0 === H[0] < 0 && pose.reach) {
        parts.push(
          leg([
            [s * 0.25, 0.25, 0.66, 0.1, main],
            [s * 0.275, 0.2, 0.84, 0.098, main],
            [s * 0.275, 0.14, 1.02, 0.07, half],
            [s * 0.268, 0.108, 1.13, 0.068],
            [s * 0.262, 0.08, 1.21, 0.047],
            [s * 0.25, 0.062, 1.36, 0.045],
            [s * 0.245, 0.06, 1.44, 0.055],
            [s * 0.24, 0.052, 1.5, 0.046],
          ]),
          ...hoof(s * 0.236, 0.04, 1.56, -s * 0.1),
        );
      } else
        parts.push(
          leg([
            [s * 0.25, 0.24, 0.64, 0.1, main],
            [s * 0.275, 0.19, 0.82, 0.1, main],
            [s * 0.27, 0.13, 1.0, 0.07, half],
            [s * 0.258, 0.1, 1.1, 0.072],
            [s * 0.245, 0.068, 1.15, 0.058],
            [s * 0.225, 0.04, 1.1, 0.045],
            [s * 0.2, 0.035, 0.95, 0.045],
          ]),
        );
    }
    // the near hind leg, folded: the hock on the ground behind the thigh, the shin forward along it; and the other's foot, out from under the belly
    parts.push(
      leg([
        [0.37, 0.32, -0.34, 0.12, main],
        [0.44, 0.255, -0.5, 0.115, main],
        [0.475, 0.19, -0.66, 0.085, main],
        [0.495, 0.13, -0.8, 0.06, half],
        [0.515, 0.085, -0.855, 0.056],
        [0.55, 0.068, -0.78, 0.053],
        [0.575, 0.06, -0.6, 0.05],
        [0.6, 0.055, -0.4, 0.046],
        [0.606, 0.058, -0.3, 0.056],
        [0.608, 0.052, -0.24, 0.046],
      ]),
      ...hoof(0.612, 0.04, -0.18, 0.06),
      leg(
        [
          [0.34, 0.06, -0.1, 0.05],
          [0.47, 0.055, 0.08, 0.046],
          [0.525, 0.056, 0.17, 0.054],
          [0.55, 0.05, 0.22, 0.044],
        ],
        7,
      ),
      ...hoof(0.58, 0.04, 0.275, 0.5),
      // its tail, down over the rump and round on the sand, dark at its brush
      limb(
        [
          [0.0, 0.69, -0.9, 0.055, main],
          [0.01, 0.62, -1.0, 0.046, main],
          [0.04, 0.43, -1.05, 0.032, main],
          [0.1, 0.2, -1.09, 0.025, half],
          [0.19, 0.07, -1.13, 0.022, half],
          [0.3, 0.035, -1.13, 0.032, dark],
          [0.41, 0.032, -1.08, 0.046, dark],
          [0.53, 0.02, -0.98, 0.016, NOSE],
        ],
        6,
        { light: shade },
      ),
    );
    return parts;
  })());

const headOf = (hide, shut) =>
  (made['head' + hide + !!shut] ||= (() => {
    const [main, dark, pale] = HIDES[hide].map((h) => new T.Color(h)),
      c = new T.Color(),
      o = V(),
      d = V(),
      p = V(),
      n = V(),
      coat = (p, n, k) => {
        c.copy(main).lerp(dark, 0.55 + 0.25 * sm(0.0, 0.3, p.z) * sm(0, 0.6, n.y));
        c.lerp(pale, 0.3 * sm(-0.02, -0.11, p.y)); // under the jaw
        c.lerp(pale, 0.8 * Math.exp(-(((p.z - 0.318) / 0.026) ** 2)) * sm(-0.14, 0.02, p.y + 0.1)); // the ring round its muzzle
        c.lerp(pale, 0.35 * Math.exp(-((Math.hypot(Math.abs(p.x) - 0.11, p.y - 0.045, p.z - 0.1) / 0.045) ** 2))); // and round its eyes
        c.lerp(NOSE, sm(0.345, 0.372, p.z));
        return c.multiplyScalar(k);
      },
      up = V(0, 1, 0),
      left = V(1, 0, 0),
      // [how far along it, how high, how far the net is turned to the front]
      rows = [
        [-0.05, 0, -0.2],
        [0.0, 0, 0],
        [0.045, 0, 0],
        [0.08, 0, 0],
        [0.115, 0, 0],
        [0.16, 0, 0],
        [0.225, -0.02, 0],
        [0.29, -0.03, 0],
        [0.325, -0.035, 0],
        [0.35, -0.035, 0],
        [0.37, -0.035, 0.25],
        [0.375, -0.035, 0.7],
        [0.375, -0.035, 1.15],
        [0.375, -0.035, 1.56],
      ].map(([z, y, a]) => [V(0, y, z), up, left, a]),
      parts = [(made.skull ||= lay(skull, 18, rows, { wide: 0.4, girth: 0.14 }))(coat)];
    // what lies on its skin: from inside, out toward `to`
    const on = (from, to, off = 0.002) => {
      o.set(...from);
      d.set(...to)
        .sub(o)
        .normalize();
      out(skull, o, d, p);
      facing(skull, p, n, 0.006);
      return p.clone().addScaledVector(n, off);
    };
    const line = (pts, r, col, flat = 0.5) =>
      limb(
        pts.map((q, i) => [q.x, q.y, q.z, r * (i && i < pts.length - 1 ? 1 : 0.4), col]),
        4,
        { flat, tip: false },
      );
    const lid = main.clone().lerp(dark, 0.9).multiplyScalar(0.8);
    for (const s of [-1, 1]) {
      const eye = on([0, 0.03, 0.105], [s * 0.2, 0.046, 0.118], -0.008);
      if (!shut) {
        const e = new T.SphereGeometry(0.021, 8, 6);
        e.translate(eye.x, eye.y, eye.z);
        parts.push([e, 0x120d0b]);
        // the light in it
        const g = new T.SphereGeometry(0.0045, 4, 3);
        g.translate(eye.x + s * 0.0185, eye.y + 0.008, eye.z + 0.006);
        parts.push([g, 0xe8e0d0]);
      }
      // the lid over it, or the two shut
      const arch = shut ? -0.006 : 0.017;
      parts.push(
        line(
          [-0.034, -0.016, 0.004, 0.022, 0.036].map((z, i) =>
            on(
              [0, 0.03, 0.105 + z],
              [s * 0.2, 0.04 + [0, arch, arch * 1.25, arch * 0.7, -0.008][i] * 1.7, 0.116 + z * 1.15],
              shut ? 0 : 0.005,
            ),
          ),
          shut ? 0.0055 : 0.009,
          shut ? NOSE : lid,
          0.8,
        ),
      );
      // the nostril: a comma
      parts.push(
        line(
          [
            [0.032, 0.006],
            [0.05, 0.004],
            [0.062, -0.012],
            [0.058, -0.03],
          ].map(([x, y]) => on([0, -0.02, 0.35], [s * x * 1.9, y * 1.9, 0.47], 0)),
          0.0095,
          0x0c0908,
          0.45,
        ),
      );
      // the mouth
      parts.push(
        line(
          [
            [0, -0.068, 0.5],
            [0.07, -0.075, 0.47],
            [0.12, -0.084, 0.39],
            [0.12, -0.085, 0.3],
            [0.12, -0.075, 0.235],
          ].map(([x, y, z], i) => on([0, -0.07, [0.36, 0.35, 0.34, 0.29, 0.235][i]], [s * x, y, z], 0)),
          0.006,
          0x0c0908,
        ),
      );
      // a horn: out, forward and up, ringed and pale, dark at its point
      const hornAt = (u) =>
        HORN.clone()
          .multiplyScalar(0.7 + 0.3 * sm(0, 0.3, u))
          .lerp(HORNTIP, sm(0.6, 1, u));
      parts.push(
        limb(
          [
            [0.07, 0.105, -0.035, 0.036, hornAt(0)],
            [0.13, 0.122, -0.04, 0.034, hornAt(0.15)],
            [0.2, 0.14, -0.03, 0.03, hornAt(0.35)],
            [0.265, 0.18, -0.005, 0.025, hornAt(0.55)],
            [0.305, 0.245, 0.022, 0.018, hornAt(0.78)],
            [0.315, 0.315, 0.035, 0.007, hornAt(1)],
          ].map((a) => [a[0] * s, ...a.slice(1)]),
          7,
        ),
      );
      // an ear: a leaf, folded along its middle, hanging a little
      const ear = [],
        E = 5;
      for (let j = 0; j <= E; j++) {
        const u = j / E,
          w = 0.062 * Math.sin(PI * Math.min(1, 0.12 + u * 0.9)) ** 0.75;
        ear.push([0.1 + u * 0.19, 0.045 - 0.05 * u - 0.05 * u * u, -0.04 - 0.02 * u, j === E ? 0.002 : w]);
      }
      const pos = [],
        uv = [],
        nor = [],
        dye = [],
        idx = [];
      for (const face of [1, -1]) {
        const at = pos.length / 3;
        ear.forEach(([x, y, z, w], j) => {
          for (let i = 0; i < 4; i++) {
            const a = -1 + (i / 3) * 2,
              fold = 0.55 * w * (1 - a * a);
            pos.push(s * x, y + a * w * 0.85, z - fold + 0.3 * w * a);
            const N = V(s * 0.25, a * 0.75, 0.75)
              .multiplyScalar(face)
              .normalize();
            nor.push(N.x, N.y, N.z);
            uv.push((a * w) / PER, x / PER);
            c.copy(main).lerp(dark, 0.5);
            if (face > 0) c.lerp(pale, 0.5 * (1 - a * a)).multiplyScalar(0.62 + 0.38 * Math.abs(a));
            dye.push(c.r, c.g, c.b);
            if (i < 3 && j < E) {
              const q = at + j * 4 + i,
                t = s * face > 0;
              idx.push(...(t ? [q, q + 4, q + 1, q + 1, q + 4, q + 5] : [q, q + 1, q + 4, q + 1, q + 5, q + 4]));
            }
          }
        });
      }
      const g = shape(pos, nor, uv, idx);
      g.setAttribute('dye', new T.Float32BufferAttribute(dye, 3));
      parts.push(g);
    }
    return parts;
  })());

// A rope halter: round its nose, up its cheeks and behind the horns. And where a tether is tied to it, under the jaw
const ROPE = 0xa88c5e;
const halter = () =>
  (made.halter ||= (() => {
    const o = V(),
      d = V(),
      p = V(),
      n = V(),
      on = (z, a, lean = 0) => {
        o.set(0, -0.015, z);
        d.set(Math.sin(a), Math.cos(a), lean).normalize();
        out(skull, o, d, p);
        facing(skull, p, n, 0.006);
        return [p.x + n.x * 0.007, p.y + n.y * 0.007, p.z + n.z * 0.007, 0.0095, ROPE];
      };
    const ring = Array.from({ length: 13 }, (_, i) =>
      on(0.235 + 0.02 * Math.cos((i / 12) * PI * 2), (i / 12) * PI * 2),
    );
    return [
      limb(ring, 5, { tip: false }),
      ...both((s) =>
        limb([on(0.232, s * 1.75), on(0.16, s * 1.8), on(0.08, s * 1.85), on(0.02, s * 1.62), on(-0.02, s * 1.2)], 5, {
          tip: false,
        }),
      ),
    ];
  })());

const BOX = new T.BoxGeometry(1, 1, 1);
const drum = (r0, r1, l) => {
  const g = new T.CylinderGeometry(r1, r0, l, 7, 1);
  g.rotateX(PI / 2);
  return g;
};
// (its shadow: the barrel of it, the haunch, the neck and the head)
const shadowOf = ({ pose = 'up', flip = false } = {}) => {
  const { head: H, nod, turn } = POSE[pose],
    s = flip ? -1 : 1,
    nz = Math.hypot(H[2] - 0.7, H[1] - 0.6, H[0]),
    gx = -Math.atan2(H[1] - 0.6, H[2] - 0.7),
    gy = Math.atan2(H[0] * s, H[2] - 0.7);
  return [
    ['hide', drum(0.36, 0.38, 1.44), { at: [0, 0.38, 0] }],
    ['hide', drum(0.2, 0.34, 0.3), { at: [0, 0.45, -0.88] }],
    ['hide', drum(0.14, 0.14, 0.34), { at: [0, 0.83, 0.49] }],
    ['hide', BOX, { at: [s * 0.44, 0.17, -0.45], size: [0.34, 0.34, 0.72] }],
    ['hide', BOX, { at: [0, 0.14, 0.86], size: [0.62, 0.26, 0.5] }],
    [
      'hide',
      drum(0.3, 0.15, nz + 0.1),
      { at: [(H[0] * s) / 2, (H[1] + 0.58) / 2, (H[2] + 0.7) / 2], turn: [gx, gy, 0] },
    ],
    [
      'hide',
      drum(0.11, 0.07, 0.46),
      {
        at: [
          H[0] * s + Math.sin(turn * s) * 0.18 * Math.cos(nod),
          H[1] - 0.18 * Math.sin(nod),
          H[2] + 0.18 * Math.cos(turn) * Math.cos(nod),
        ],
        turn: [nod, turn * s, 0],
      },
    ],
  ];
};
// A rope along a line of places
export const cord = (W, pts, r = 0.011) =>
  W.put(
    'hemp',
    limb(
      pts.map((p) => [p.x, p.y, p.z, r, ROPE]),
      5,
      { tip: false },
    ),
  );
// Where one lies on the ground `hl(x, z)`: turned to `ry`, and leaning with the slope under it
export const settled = (hl, x, z, ry, size = 1) => {
  const s = Math.sin(ry),
    c = Math.cos(ry),
    at = (f, l) => hl(x + s * f + c * l, z + c * f - s * l),
    fore = V(s, (at(1, 0) - at(-0.8, 0)) / 1.8, c).normalize(),
    up = V()
      .crossVectors(fore, V(c, (at(0, 0.5) - at(0, -0.5)) / 1.0, -s))
      .normalize(),
    left = V().crossVectors(up, fore);
  return new T.Matrix4()
    .makeBasis(left, up, fore)
    .scale(V(size, size, size))
    .setPosition(x, (at(0.9, 0) + at(-0.7, 0) + at(0, 0.45) + at(0, -0.45)) / 4 - 0.025, z);
};
// where the place its tether is tied to is, on the bench before it is put down
export const tieOf = ({ pose = 'up', flip = false } = {}) => {
  const { head: H, nod, turn } = POSE[pose],
    p = V(0, -0.115, 0.22).applyEuler(new T.Euler(nod, turn, 0, 'YXZ'));
  return V((H[0] + p.x) * (flip ? -1 : 1), H[1] + p.y, H[2] + p.z);
};
export const ox = simply(shadowOf, (W, { pose = 'up', hide = 'red', flip = false, rope = true } = {}) => {
  const { head: H, nod, turn, shut } = POSE[pose],
    lot = (parts) => {
      for (const p of parts) {
        if (Array.isArray(p)) W.put('hide', p[0], { tint: p[1] });
        else W.put('hide', p);
      }
    };
  W.within(new T.Matrix4().makeScale(flip ? -1 : 1, 1, 1), () => {
    lot(body(pose, hide));
    W.within(
      new T.Matrix4().compose(V(...H), new T.Quaternion().setFromEuler(new T.Euler(nod, turn, 0, 'YXZ')), V(1, 1, 1)),
      () => {
        lot(headOf(hide, shut));
        if (rope) for (const g of halter()) W.put('hemp', g);
      },
    );
  });
});
