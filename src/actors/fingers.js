import * as T from 'three';
import { PI, clamp, lerp } from '../core/util.js';
import { ACROSS, bone, from, join, nailsOf, platesOf, solid, wristOf } from './hands.js';
import { ON } from '../gfx/figure.js';
import { fine } from './form.js';
import { sm } from './wraps.js';

// A hand whose fingers move (Dec 2026: the shard he looks at stood out of the top of a clenched fist, like a dagger). Everybody's hands are a
// shape that is shut or one that is loose (hands.js), and go with the wrist alone. This is another, that he has in place of his own only while
// he has something in it that is looked at: a skin over fifteen bones, three to a finger, each of them a joint. It is made as he is, from his
// own look: bare, or in his gauntlet. What it does is said in `GRIP`, and `hold` goes from one of those to another.
//
// All of it is his left hand, as in hands.js: metres from the wrist, the fingers down (-y), the thumb's side forward (+z), the palm to -x. His
// right is the same one seen in a mirror (`jointedHand` in rig.js).
const V = (x, y, z) => new T.Vector3(x, y, z);

// ==== as it is made: flat, the fingers apart, so that nothing of one is run together with the next
const ROOT = [-0.086, -0.09, -0.085, -0.075],
  FAN = [0.2, 0.055, -0.095, -0.25],
  LONG = [
    [0.045, 0.028, 0.02],
    [0.049, 0.032, 0.021],
    [0.045, 0.03, 0.021],
    [0.036, 0.022, 0.018],
  ],
  THICK = [0.0101, 0.0106, 0.01, 0.0088],
  WAY = FAN.map((f) => V(0, -Math.cos(f), Math.sin(f))),
  FINGERS = ACROSS.map((z, i) => {
    let s = 0;
    return [0, ...LONG[i]].map((l) => V(0.003, ROOT[i], z).addScaledVector(WAY[i], (s += l)));
  }),
  THUMB = [V(-0.01, -0.02, 0.026), V(-0.021, -0.051, 0.047), V(-0.0275, -0.0805, 0.0605), V(-0.032, -0.1065, 0.067)],
  TWAY = THUMB.slice(1).map((p, k) => p.clone().sub(THUMB[k]).normalize());
const four = (p, r, x = 0) => [p.x + x, p.y, p.z, r];

// One finger's bones: thickest at its joints, with the flesh of it on the palm's side
const fingerBones = (i) => {
  const F = FINGERS[i],
    r = THICK[i],
    mid = (a, b, k) => F[a].clone().lerp(F[b], k);
  return [
    four(F[0], r * 1.12),
    four(mid(0, 1, 0.5), r * 0.99, -0.0012),
    four(F[1], r * 0.99),
    four(mid(1, 2, 0.5), r * 0.9, -0.0009),
    four(F[2], r * 0.88),
    four(mid(2, 3, 0.6), r * 0.84, -0.0011),
    four(F[3], r * 0.7),
  ];
};
const bones = () => {
  const root = FINGERS.map((f) => f[0]),
    t = THUMB;
  return {
    palm: [
      ...wristOf(0),
      ...root.map((p, i) => [
        [0.002, -0.004, p.z * 0.55, 0.0135],
        [p.x, p.y + 0.002, p.z, THICK[i] * 1.12],
      ]),
      [
        [-0.007, -0.014, 0.014, 0.0145],
        [-0.0125, -0.045, 0.033, 0.0135],
      ], // the ball of the thumb
      [
        [-0.007, -0.012, -0.014, 0.0135],
        [-0.0085, -0.054, -0.024, 0.0118],
      ], // the heel of the hand
    ],
    fingers: FINGERS.map((_, i) => fingerBones(i)),
    thumb: [
      four(t[0], 0.0135),
      four(t[1], 0.0117),
      four(t[1].clone().lerp(t[2], 0.5), 0.0108, -0.0008),
      four(t[2], 0.0109),
      four(t[2].clone().lerp(t[3], 0.55), 0.0103, -0.0012),
      four(t[3], 0.0083),
    ],
    cords: root.map((p) => [
      [0.0145, -0.014, p.z * 0.5, 0.0022],
      [p.x + 0.0092, p.y + 0.006, p.z, 0.0028],
    ]),
    back: (i) => (i < 4 ? [1, 0, 0] : [0.62, 0, 0.78]),
    lo: [-0.052, -0.2, -0.072],
    hi: [0.03, 0.042, 0.088],
  };
};

// How far out of it a place is; and which bones a place on it goes with: the hand, three to each finger, three to the thumb
const chains = (o) => {
  const run = (P) => P.slice(1).map((p, i) => bone(P[i], p));
  return {
    palm: o.palm.map(([a, b]) => bone(a, b)),
    cords: o.cords.map(([a, b]) => bone(a, b)),
    F: o.fingers.map(run),
    t: run(o.thumb),
  };
};
const least = (c, x, y, z) => c.reduce((m, b) => Math.min(m, from(b, x, y, z)), 1);
const skinOver = ({ palm, cords, F, t }) => {
  const far = (x, y, z) => {
    let p = 1,
      near = 1,
      f = 1;
    for (const b of palm) p = join(p, from(b, x, y, z), 0.011);
    for (const b of cords) p = join(p, from(b, x, y, z), 0.0035);
    for (const c of F) {
      let e = 1;
      c.forEach((b, i) => {
        const l = from(b, x, y, z);
        if (i < 1) near = join(near, l, 0.0062);
        else e = join(e, l, 0.0012);
      });
      f = join(f, e, 0.003);
    }
    p = join(p, near, 0.008);
    return join(
      join(p, f, 0.004),
      t.reduce((m, b) => join(m, from(b, x, y, z), 0.0016), 1),
      0.007,
    );
  };
  const open = (x, y, z, nx, ny, nz) => {
    let k = 0;
    for (const [h, w] of [
      [0.003, 0.4],
      [0.008, 0.35],
      [0.016, 0.25],
    ])
      k += w * clamp(far(x + nx * h, y + ny * h, z + nz * h) / h, 0, 1);
    return k;
  };
  return { far, open };
};
const along = (at, way, x, y, z) => (x - at.x) * way.x + (y - at.y) * way.y + (z - at.z) * way.z;
const goes =
  ({ F, t }) =>
  (x, y, z) => {
    const on = new Array(16).fill(0),
      d = [...F, t].map((c) => least(c, x, y, z)),
      i = d.indexOf(Math.min(...d));
    let a, b, c;
    if (i < 4) {
      const s = along(FINGERS[i][0], WAY[i], x, y, z),
        [l, m] = LONG[i];
      a = sm(-0.012, 0.013, s);
      b = sm(l - 0.0075, l + 0.0075, s);
      c = sm(l + m - 0.006, l + m + 0.006, s);
    } else {
      // (the ball of the thumb goes some of the way with it)
      const s = along(THUMB[0], TWAY[0], x, y, z);
      a = sm(-0.012, 0.034, s) * sm(0.017, 0.002, d[4]);
      b = sm(-0.008, 0.008, along(THUMB[1], TWAY[1], x, y, z)) * a;
      c = sm(-0.0065, 0.0065, along(THUMB[2], TWAY[2], x, y, z)) * b;
    }
    on[0] = 1 - a;
    on[1 + i * 3] = a * (1 - b);
    on[2 + i * 3] = a * b * (1 - c);
    on[3 + i * 3] = a * b * c;
    return on;
  };

const CELLS = [0.0046, 0.0092, 0.018];
// bare: the skin, the skin where no light gets to, the nails
const bareG = () => {
  const o = bones(),
    c = chains(o),
    { far, open } = skinOver(c),
    on = goes(c),
    knuckles = [...FINGERS.flatMap((f) => f.slice(0, 3)), ...THUMB.slice(1, 3)],
    pads = [...FINGERS.map((f) => f[3]), THUMB[3]],
    near = (list, r, x, y, z) =>
      list.reduce((m, j) => Math.max(m, Math.exp(-((x - j.x) ** 2 + (y - j.y) ** 2 + (z - j.z) ** 2) / r ** 2)), 0),
    nails = nailsOf(o);
  for (const p of nails.P) p.on = on(...p.at);
  return solid(
    'jointed hand',
    CELLS,
    far,
    o.lo,
    o.hi,
    (x, y, z, a, b, e) => {
      const dark = 1 - open(x, y, z, a, b, e),
        wrist = sm(0.012, -0.012, y);
      return {
        a: 0,
        b: 1,
        k:
          clamp(
            0.85 * sm(0.14, 0.9, dark) + 0.22 * near(knuckles, 0.012, x, y, z) + 0.2 * near(pads, 0.011, x, y, z),
            0,
            1,
          ) * wrist,
        c: lerp(1, lerp(1.03, 0.88, sm(0.2, 0.9, dark)), wrist),
        on: on(x, y, z),
      };
    },
    nails,
  );
};
// in a gauntlet: the glove (its leather, and from far off its steel), and the plates laid on it, each on a bone of its own
const gloveG = () => {
  const o = bones(),
    c = chains(o),
    { far, open } = skinOver(c),
    on = goes(c);
  return solid(
    'jointed glove',
    CELLS,
    (x, y, z) => far(x, y, z) - 0.0013,
    o.lo.map((x) => x - 0.004),
    o.hi.map((x) => x + 0.004),
    (x, y, z, a, b, e, rough) => {
      const steel = rough ? sm(-0.05, 0.3, a) * sm(0.01, -0.012, y) : 0;
      return {
        a: 0,
        b: 1,
        k: steel,
        uv: [z * 5, y * 5],
        c: lerp(lerp(1.05, 0.45, sm(0.1, 0.9, 1 - open(x, y, z, a, b, e))), 0.96, steel),
        on: on(x, y, z),
      };
    },
  );
};

// ==== its joints, and what they do
const HERE = V(-1, 0, 0), // (the way the palm looks)
  AXIS = WAY.map((w) => w.clone().cross(HERE).normalize()),
  DEG = PI / 180;
// Each: how far every finger is bent at each of its joints, and spread (degrees); which way each bone of the thumb points, and how far it is
// rolled over toward the fingers; and where the thing he holds is (`at`, `turn`), its own long side y.
export const GRIP = {
  // flat, as it is made
  flat: {
    fingers: [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    thumb: TWAY.map((w) => w.toArray()),
    roll: 0,
    at: [-0.03, -0.09, 0],
    turn: [0, PI / 2, PI / 2],
  },
  // between the thumb and two fingers by its lower third, stood up out of them
  hold: {
    fingers: [
      [58, 22, 12, 4],
      [62, 24, 12, 3],
      [72, 40, 22, 2],
      [78, 48, 26, 0],
    ],
    thumb: [
      [-0.55, -0.8, 0.24],
      [-0.75, -0.65, -0.1],
      [-0.9, -0.35, -0.25],
    ],
    roll: 60,
    at: [-0.098, -0.098, 0.024],
    turn: [0, PI / 2, PI / 2],
  },
  // open, about to close on it: what he holds is where `hold` has it, so that his hand comes down to a thing and shuts, and the thing never moves
  reach: {
    fingers: [
      [34, 14, 8, 7],
      [38, 15, 8, 3],
      [46, 26, 14, -1],
      [54, 34, 18, -5],
    ],
    thumb: [
      [-0.42, -0.72, 0.55],
      [-0.6, -0.74, 0.3],
      [-0.78, -0.6, 0.12],
    ],
    roll: 45,
    at: [-0.098, -0.098, 0.024],
    turn: [0, PI / 2, PI / 2],
  },
  // round the hilt of a sword, its blade out on the thumb's side: the one he is about to lay down
  haft: {
    fingers: [
      [48, 78, 40, 3],
      [50, 80, 42, 0],
      [54, 78, 40, -1],
      [56, 74, 30, -3],
    ],
    thumb: [
      [-0.62, -0.72, 0.3],
      [-0.62, -0.75, -0.1],
      [-0.35, -0.85, -0.3],
    ],
    roll: 60,
    at: [-0.036, -0.078, 0],
    turn: [0, 0, 0],
  },
  // ...and let go of: the hilt is where `haft` has it, and his fingers are off it
  leave: {
    fingers: [
      [6, 13, 9, 8],
      [8, 15, 9, 3],
      [12, 18, 11, -2],
      [16, 21, 13, -7],
    ],
    thumb: [
      [-0.3, -0.72, 0.62],
      [-0.4, -0.78, 0.45],
      [-0.5, -0.78, 0.3],
    ],
    roll: 35,
    at: [-0.036, -0.078, 0],
    turn: [0, 0, 0],
  },
  // his first finger out, the others shut, the thumb laid over them: he points
  point: {
    fingers: [
      [6, 7, 4, 0],
      [66, 84, 44, 0],
      [74, 90, 48, 0],
      [78, 88, 46, 0],
    ],
    thumb: [
      [-0.6, -0.74, 0.28],
      [-0.55, -0.82, -0.15],
      [-0.25, -0.85, -0.45],
    ],
    roll: 60,
    at: [-0.03, -0.07, 0.016],
    turn: [PI / 2, 0.12, 0],
  },
  // shut on it (`small`: it is as wide as his fist then and no wider: at its own length it stood out on both sides of his hand)
  shut: {
    small: 0.72,
    fingers: [
      [72, 92, 48, 0],
      [76, 94, 50, 0],
      [78, 94, 50, 0],
      [80, 90, 48, 0],
    ],
    thumb: [
      [-0.62, -0.72, 0.3],
      [-0.5, -0.8, -0.35],
      [-0.1, -0.75, -0.65],
    ],
    roll: 60,
    at: [-0.03, -0.07, 0.016],
    turn: [PI / 2, 0.12, 0],
  },
};
const q0 = new T.Quaternion(),
  q1 = new T.Quaternion(),
  q2 = new T.Quaternion(),
  e0 = new T.Euler(0, 0, 0, 'ZYX'),
  v0 = V(0, 0, 0);
const mixed = (a, b, k, out) => out.set(...a.map((x, i) => lerp(x, b[i], k)));

// `mk`, `joint`, `worn`..: what the rig builds with (rig.js, `jointedHand`); `k`: what he is dressed out of (dress.js); `steel`: his glove, if he has one
export function fingersOf({ mk, joint }, root, skin, glove) {
  const palm = joint(root, 0, 0, 0),
    chain = (P) => {
      const J = [];
      P.slice(0, 3).forEach((p, k) => {
        const o = k ? P[k - 1] : V(0, 0, 0);
        J.push(joint(k ? J[k - 1] : palm, p.x - o.x, p.y - o.y, p.z - o.z));
      });
      return J;
    },
    F = FINGERS.map(chain),
    t = chain(THUMB),
    all = [palm, ...F.flat(), ...t],
    thing = joint(palm, 0, 0, 0);
  if (glove) {
    const at = [...F, t];
    mk(gloveG(), { ...glove, bones: all }, palm);
    const o = bones(),
      P = platesOf('jointed', {
        fingers: FINGERS.map((f, i) => f.map((p, k) => four(p, THICK[i] * [1.1, 0.99, 0.88, 0.76][k]))),
        thumb: THUMB.map((p, k) => four(p, [0.0135, 0.0117, 0.0109, 0.0088][k])),
        back: o.back,
        far: (() => {
          const { far } = skinOver(chains(o));
          return (x, y, z) => far(x, y, z) - 0.0013;
        })(),
      });
    P.fingers.forEach((list, i) =>
      list.forEach(({ geo, k }) => {
        const p = (i < 4 ? FINGERS[i] : THUMB)[k];
        mk(fine(geo, { mid: true }), glove, at[i][k], -p.x, -p.y, -p.z);
      }),
    );
    mk(fine(P.hand, { mid: true }), glove, palm);
  } else mk(bareG(), { ...skin, over: ON.hand, bones: all }, palm);

  // `hold(a, b, k)`: from one grip to another
  const hold = (a, b = a, k = 0) => {
    F.forEach((J, i) => {
      const f = a.fingers[i],
        g = b.fingers[i];
      J.forEach((j, n) => {
        j.quaternion.setFromAxisAngle(AXIS[i], lerp(f[n], g[n], k) * DEG);
        if (!n) j.quaternion.premultiply(q0.setFromAxisAngle(HERE, lerp(f[3], g[3], k) * DEG));
      });
    });
    q1.identity(); // (how the bone before it is turned)
    const roll = lerp(a.roll, b.roll, k) * DEG;
    t.forEach((j, n) => {
      mixed(a.thumb[n], b.thumb[n], k, v0).normalize();
      q2.setFromUnitVectors(TWAY[n], v0).premultiply(q0.setFromAxisAngle(v0, roll * [0.4, 0.85, 1][n]));
      j.quaternion.copy(q1).invert().multiply(q2);
      q1.copy(q2);
    });
    mixed(a.at, b.at, k, thing.position);
    thing.scale.setScalar(lerp(a.small || 1, b.small || 1, k));
    q0.setFromEuler(e0.set(...a.turn));
    thing.quaternion.copy(q0).slerp(q1.setFromEuler(e0.set(...b.turn)), k);
  };
  return { bones: all, thing, hold, F, t };
}
