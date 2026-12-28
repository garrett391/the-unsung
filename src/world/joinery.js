import * as T from 'three';
import { PI, clamp, lerp, rng } from '../core/util.js';
import { arc, cut, GRAIN, nail, noise, plank, pole, ring, shape, simply, sm, turned } from './craft.js';

// What a joiner, a smith and a mason have made for a place, out of the shapes in craft.js: gates and doors, a window, a cart, a sack, a
// column. Each lays itself on a bench (`W`, craft.js's `work`), standing on y = 0 where the bench is, and is made of nothing but wood, iron,
// stone and cloth, so any number of them in a place are four things to draw.

// ---- a gate
// One leaf of a great gate, standing in x (0 at its hinge, `w` at its free edge) and y, its good face toward +z. Boards on edge in a
// frame, three forged straps with spear points, nails wherever a rail lies behind, plates on the corners, and a ring to pull it by.
//   o.tint, o.dark: its wood, and the frame's; o.wicket: a small door in it; o.dust: [colour, how high] blown against its foot;
//   o.broken: some of its boards are gone short at the free end; o.back: its other side is seen too (ledges and a brace)
const IRON = 0x54565e;
const makeGateLeaf = (W, w, h, o = {}) => {
  const { tint = 0x8d7458, dark = 0x6b5641, wicket, dust, seed = 1, thick = 0.12, broken, back } = o,
    q = rng(seed * 101 + 3),
    Q = (a, b) => a + q() * (b - a),
    F = 0.17, // the frame's breadth
    zf = thick / 2, // its face
    zb = zf - 0.03, // the boards' face, sunk in it
    sand = new T.Color(dust ? dust[0] : 0),
    top = dust ? dust[1] : 0;
  // rain and sun: paler and greyer high up and toward the foot, dark in under a rail
  const worn =
    (k, warm = 1) =>
    (p, c) => {
      c.multiplyScalar(k);
      c.r *= warm;
      if (dust) c.lerp(sand, 0.62 * sm(top, 0, p.y));
    };
  // boards
  const wk = wicket ? { x0: w * 0.5 - 0.46, x1: w * 0.5 + 0.46, y1: 1.98 } : null,
    x0 = F - 0.01,
    x1 = w - F + 0.01;
  let x = x0,
    k = 0;
  while (x < x1 - 0.02) {
    let bw = Math.min(Q(0.19, 0.27), x1 - x);
    if (x1 - x - bw < 0.09) bw = x1 - x;
    const cx = x + bw / 2,
      over = wk && cx > wk.x0 && cx < wk.x1,
      y0 = over ? wk.y1 : 0.05,
      y1 = broken && cx > w * 0.55 ? h - Q(0.1, 0.9) : h - 0.05,
      t = Q(0.8, 1.14);
    W.put(
      'wood',
      plank(bw - 0.007, y1 - y0, 0.05, { rows: 5, back: false, seed: seed * 40 + k, wander: 0.004, b: 0.007 }),
      {
        at: [cx, y0, zb - 0.025 + Q(-0.004, 0.004)],
        tint,
        paint: worn(t, Q(0.97, 1.04)),
      },
    );
    x += bw;
    k++;
  }
  // the dark behind the joints
  const whole = broken ? lerp(x0, x1, 0.5) : x1;
  W.put('wood', plank(whole - x0, h - 0.1, 0.02, { back: false, seed: 3 }), {
    at: [(x0 + whole) / 2, 0.05, zb - 0.05],
    tint: 0x1c130c,
  });
  if (back) {
    // from behind: the same boards, three ledges across them and a brace between
    const n = Math.round((x1 - x0) / 0.24),
      bw = (x1 - x0) / n,
      zk = -zf + 0.03,
      turn = [0, PI, 0];
    for (let i = 0; i < n; i++) {
      const cx = x0 + (i + 0.5) * bw;
      W.put(
        'wood',
        plank(bw - 0.008, h - 0.1 - (broken && cx > whole ? Q(0.1, 0.9) : 0), 0.03, {
          back: false,
          seed: seed * 80 + i,
          b: 0.007,
        }),
        {
          at: [cx, 0.05, zk],
          turn,
          tint,
          paint: worn(Q(0.7, 1)),
        },
      );
    }
    for (const y of [h * 0.17, h * 0.5, h * 0.83])
      W.put('wood', plank(0.16, x1 - x0, 0.05, { back: false, seed: seed * 90 + y, b: 0.012 }), {
        at: [x0, y, zk - 0.035],
        turn: [0, PI, PI / 2],
        tint: dark,
        paint: worn(1),
      });
    for (const s of [0, 1]) {
      const a = Math.atan2(x1 - x0 - 0.2, h * 0.33 - 0.16);
      W.put(
        'wood',
        plank(0.13, Math.hypot(x1 - x0 - 0.2, h * 0.33 - 0.16), 0.04, { back: false, seed: seed * 95 + s, b: 0.01 }),
        {
          at: [x0 + 0.1, h * (0.17 + s * 0.33) + 0.08, zk - 0.03],
          turn: [0, PI, a],
          tint: dark,
          paint: worn(0.94),
        },
      );
    }
  }
  // the frame: two stiles, a head and a foot
  const stile = (cx, y0, y1, ww, s, zz = zf) =>
    W.put('wood', plank(ww, y1 - y0, thick, { rows: 6, seed: seed * 50 + s, b: 0.014 }), {
      at: [cx, y0, zz - thick / 2],
      tint: dark,
      paint: worn(Q(0.9, 1.1)),
    });
  const rail = (y, xa, xb, ww, s, zz = zf - 0.002) =>
    W.put('wood', plank(ww, xb - xa, thick - 0.004, { rows: 2, seed: seed * 60 + s, b: 0.014 }), {
      at: [xb, y, zz - thick / 2],
      turn: [0, 0, PI / 2],
      tint: dark,
      paint: worn(Q(0.88, 1.06)),
    });
  stile(F / 2, 0, h, F, 1);
  if (broken) {
    // its head has gone at the free corner, in splinters
    const hy = h - 0.66,
      hx = w * 0.46;
    stile(w - F / 2, 0, hy, F, 2);
    rail(h - F / 2, F, hx, F, 1);
    for (let i = 0; i < 3; i++) {
      const c = (i + 0.5) * (F / 3);
      W.put('wood', plank(F / 3 - 0.006, Q(0.08, 0.4), thick * 0.7, { seed: seed * 51 + i, b: 0.012 }), {
        at: [w - F + c, hy, Q(-0.02, 0.01)],
        tint,
        paint: worn(Q(1, 1.3)),
      });
      const l = Q(0.06, 0.34);
      W.put('wood', plank(F / 3 - 0.006, l, thick * 0.7, { seed: seed * 52 + i, b: 0.012 }), {
        at: [hx + l, h - F + c, Q(-0.02, 0.01)],
        turn: [0, 0, PI / 2],
        tint,
        paint: worn(Q(1, 1.3)),
      });
    }
  } else {
    stile(w - F / 2, 0, h, F, 2);
    rail(h - F / 2, F, w - F, F, 1);
  }
  rail(F * 0.55, F, w - F, F * 1.1, 2);
  // straps: from the hinge out across the boards, tapering, to a spear point
  const strap = (y, l, s = 1) => {
    const a = 0.062 * s,
      e = 0.036 * s;
    W.put(
      'iron',
      cut(
        [
          [-0.02, -a],
          [l - 0.3 * s, -e],
          [l - 0.26 * s, -e * 1.05],
          [l - 0.19 * s, -a * 1.35],
          [l - 0.13 * s, -a * 0.9],
          [l, 0],
          [l - 0.13 * s, a * 0.9],
          [l - 0.19 * s, a * 1.35],
          [l - 0.26 * s, e * 1.05],
          [l - 0.3 * s, e],
          [-0.02, a],
        ],
        zf - zb + 0.016,
        0.006,
      ),
      { at: [0, y, zb], tint: IRON },
    );
    // the shade it throws close under it
    W.put('wood', plank(0.02, l - 0.32 * s, 0.004, { back: false }), {
      at: [l - 0.32 * s, y - a * 0.95, zb + 0.002],
      turn: [0, 0, PI / 2],
      tint: 0x1a110a,
    });
    for (let i = 0, n = Math.round(l / 0.24); i < n; i++)
      W.put('iron', nail(0.024 * s), {
        at: [0.1 + (i * (l - 0.42 * s)) / (n - 1), y + (i % 2 ? 0.012 : -0.012), zf + 0.015],
        turn: [0, 0, Q(0, 3)],
        tint: 0x6d6f78,
      });
    W.put('iron', nail(0.03 * s), { at: [l - 0.19 * s, y, zf + 0.015], tint: 0x6d6f78 });
  };
  const ys = o.straps || [h * 0.17, h * 0.5, h * 0.83];
  for (const y of ys) strap(y, wk && y < wk.y1 ? wk.x0 - 0.05 : w * 0.86);
  // the rails behind the boards show as lines of nails
  for (const y of o.nails || [h * 0.335, h * 0.665])
    for (let nx = x0 + 0.1; nx < x1 - 0.05; nx += 0.155) {
      if (wk && y < wk.y1 + 0.12 && nx > wk.x0 - 0.06 && nx < wk.x1 + 0.06) continue;
      for (const e of [-0.045, 0.045])
        W.put('iron', nail(0.018), { at: [nx, y + e + Q(-0.006, 0.006), zb], turn: [0, 0, Q(0, 3)], tint: 0x5a5b62 });
    }
  // plates on the free corners
  for (const y of broken ? [0] : [0, h]) {
    const s = y ? -1 : 1,
      pts = [
        [w - 0.4, y + s * 0.012],
        [w - 0.012, y + s * 0.012],
        [w - 0.012, y + s * 0.42],
        [w - 0.06, y + s * 0.36],
        [w - 0.12, y + s * 0.15],
        [w - 0.33, y + s * 0.09],
      ];
    W.put('iron', cut(s > 0 ? pts : pts.reverse(), 0.012, 0.005), { at: [0, 0, zf], tint: IRON });
    for (const [a, b] of [
      [-0.34, 0.05],
      [-0.06, 0.05],
      [-0.06, 0.32],
      [-0.17, 0.07],
    ])
      W.put('iron', nail(0.018), { at: [w + a, y + s * b, zf + 0.011], tint: 0x6d6f78 });
  }
  // a ring to pull it by, on a boss
  if (o.pull !== false) {
    const [px, py] = o.pull || [w - F * 0.56, 1.2];
    W.put(
      'iron',
      turned(
        [
          [0.075, 0],
          [0.07, 0.014],
          [0.05, 0.02],
          [0.03, 0.036],
          [0, 0.042],
        ],
        10,
      ),
      { at: [px, py, zf], turn: [PI / 2, 0, 0], tint: IRON },
    );
    W.put('iron', ring(0.07, 0.011, { n: 16 }), {
      at: [px, py - 0.062, zf + 0.034],
      turn: [0.16, 0, 0],
      tint: 0x74767f,
    });
  }
  // the small door
  if (wk) {
    const ww = wk.x1 - wk.x0,
      wh = wk.y1 - 0.1;
    let bx = wk.x0 + 0.02,
      i = 0;
    while (bx < wk.x1 - 0.04) {
      const bw = Math.min(Q(0.16, 0.22), wk.x1 - 0.02 - bx),
        t = Q(0.94, 1.22);
      W.put(
        'wood',
        plank(bw - 0.006, wh - 0.02, 0.04, { rows: 5, back: false, seed: seed * 70 + i, b: 0.006, wander: 0.003 }),
        {
          at: [bx + bw / 2, 0.1, zb + 0.004],
          tint,
          paint: worn(t),
        },
      );
      bx += bw;
      i++;
    }
    const fr = (a, y0, y1, s) => stile(a, y0, y1, 0.09, s, zf + 0.012);
    fr(wk.x0 - 0.035, 0.05, wk.y1 + 0.05, 11);
    fr(wk.x1 + 0.035, 0.05, wk.y1 + 0.05, 12);
    rail(wk.y1 + 0.045, wk.x0 + 0.01, wk.x1 - 0.01, 0.09, 13, zf + 0.012);
    for (const y of [0.45, 1.6]) W.at(wk.x0 + 0.01, y, 0.0, 0, () => strapOn(W, ww * 0.74, 0.62, zb + 0.024, Q));
    W.put(
      'iron',
      turned(
        [
          [0.05, 0],
          [0.045, 0.012],
          [0.02, 0.026],
          [0, 0.03],
        ],
        8,
      ),
      { at: [wk.x1 - 0.1, 1.06, zb + 0.024], turn: [PI / 2, 0, 0], tint: IRON },
    );
    W.put('iron', ring(0.052, 0.008, { n: 12 }), {
      at: [wk.x1 - 0.1, 1.015, zb + 0.05],
      turn: [0.2, 0, 0],
      tint: 0x74767f,
    });
  }
  return W;
};
export const gateLeaf = simply(
  (w, h, { broken, thick = 0.12 } = {}) =>
    broken ? null : [['wood', new T.BoxGeometry(w, h, thick * 0.9), { at: [w / 2, h / 2, 0] }]],
  makeGateLeaf,
);
const strapOn = (W, l, s, z, Q) => {
  const a = 0.05 * s,
    e = 0.034 * s;
  W.put(
    'iron',
    cut(
      [
        [-0.02, -a],
        [l - 0.2 * s, -e],
        [l - 0.13 * s, -a * 1.3],
        [l, 0],
        [l - 0.13 * s, a * 1.3],
        [l - 0.2 * s, e],
        [-0.02, a],
      ],
      0.012,
      0.005,
    ),
    { at: [0, 0, z], tint: IRON },
  );
  for (let i = 0; i < 4; i++)
    W.put('iron', nail(0.015), {
      at: [0.05 + (i * (l - 0.2)) / 3, 0, z + 0.011],
      turn: [0, 0, Q(0, 3)],
      tint: 0x6d6f78,
    });
};

// ---- a door of a house: two narrow leaves of panelled board, painted once and the paint long gone from the edges, in a heavy frame with
// a carved head. It stands on y = 0 with its middle at x = 0 and the wall at z = 0, and w and h are the opening's. `o.paint`: the paint's colour.
const PAINT = 0x3f7d80;
const makeHouseDoor = (W, w, h, o = {}) => {
  const { colour = PAINT, tint = 0x8d7458, dark = 0x5f4a36, seed = 5, dust } = o,
    q = rng(seed * 131 + 9),
    Q = (a, b) => a + q() * (b - a),
    bare = new T.Color(tint),
    sand = new T.Color(dust ? dust[0] : 0),
    // the paint is gone where hands and feet and the sun have been
    old =
      (k, more = 0) =>
      (p, c, n) => {
        const gone = clamp(
          more +
            0.75 * sm(0.55, 0.05, p.y) +
            0.35 * sm(0.55, 0.95, Math.sin(p.x * 23 + seed) * Math.sin(p.y * 5.3 + 1.7)) +
            (Math.abs(n.z) < 0.5 ? 0.35 : 0),
          0,
          0.92,
        );
        c.lerp(bare, gone).multiplyScalar(k);
        if (dust) c.lerp(sand, 0.5 * sm(dust[1], 0, p.y));
      },
    wood = (k) => (p, c) => {
      c.multiplyScalar(k);
      if (dust) c.lerp(sand, 0.55 * sm(dust[1], 0, p.y));
    };
  // the dark round the leaves
  W.put('wood', plank(w + 0.04, h + 0.02, 0.02, { back: false }), { at: [0, 0, 0.012], tint: 0x0d0907 });
  const lw = w / 2 - 0.012;
  for (const s of [-1, 1]) {
    const cx = (s * w) / 4,
      z = 0.05;
    // boards, and over them a frame: two stiles and four rails, which leave three panels
    for (let i = 0; i < 3; i++)
      W.put(
        'wood',
        plank(lw / 3 - 0.005, h - 0.02, 0.03, { rows: 6, back: false, seed: seed + i + (s > 0 ? 9 : 0), b: 0.006 }),
        {
          at: [cx + (i - 1) * (lw / 3), 0.01, z],
          tint: colour,
          paint: old(Q(0.62, 0.78)),
        },
      );
    for (const e of [-1, 1])
      W.put('wood', plank(0.095, h - 0.02, 0.036, { rows: 7, seed: seed + 20 + e + s * 3, b: 0.009 }), {
        at: [cx + e * (lw / 2 - 0.048), 0.01, z + 0.03],
        tint: colour,
        paint: old(Q(0.92, 1.06), e * s < 0 ? 0.25 : 0),
      });
    const ys = [0.09, 0.86, 1.62, h - 0.07];
    ys.forEach((y, i) =>
      W.put('wood', plank(i ? 0.11 : 0.16, lw - 0.18, 0.034, { rows: 4, seed: seed + 30 + i + s * 5, b: 0.009 }), {
        at: [cx + (lw - 0.18) / 2, y, z + 0.029],
        turn: [0, 0, PI / 2],
        tint: colour,
        paint: old(Q(0.9, 1.04), 0.08),
      }),
    );
    // in each panel a lozenge, cut and raised, with a nail at its heart
    for (let i = 0; i < 3; i++) {
      const y = (ys[i] + ys[i + 1]) / 2,
        a = lw * 0.24,
        b = i === 2 ? 0.17 : 0.25;
      W.put(
        'wood',
        cut(
          [
            [0, -b],
            [a, 0],
            [0, b],
            [-a, 0],
          ],
          0.022,
          0.014,
          0.5,
        ),
        { at: [cx, y, z + 0.014], tint: colour, paint: old(1.12, 0.16) },
      );
      W.put('iron', nail(0.02), { at: [cx, y, z + 0.035], tint: 0x6d6f78 });
      for (const e of [-1, 1])
        W.put('iron', nail(0.014), { at: [cx + e * (lw / 2 - 0.048), y, z + 0.047], tint: 0x5a5b62 });
    }
    // hinges and a ring
    for (const y of [0.32, h - 0.34]) W.at(s * (w / 2 + 0.01), y, z + 0.048, 0, () => hinge(W, s, Q));
    W.put(
      'iron',
      turned(
        [
          [0.042, 0],
          [0.038, 0.01],
          [0.018, 0.02],
          [0, 0.024],
        ],
        8,
      ),
      { at: [s * 0.055, 1.12, z + 0.048], turn: [PI / 2, 0, 0], tint: IRON },
    );
    W.put('iron', ring(0.05, 0.007, { n: 12 }), {
      at: [s * 0.055, 1.075, z + 0.066],
      turn: [0.16, 0, 0],
      tint: 0x8a7a4c,
    });
  }
  // the frame: posts, a sill, and a head with a run of notches cut in it
  const fw = 0.2,
    fd = 0.2;
  for (const s of [-1, 1])
    W.put('wood', plank(fw, h + 0.04, fd, { rows: 6, seed: seed + 50 + s, b: 0.018, back: false }), {
      at: [s * (w / 2 + fw / 2), 0, fd / 2],
      tint: dark,
      paint: wood(Q(0.92, 1.08)),
    });
  W.put('wood', plank(0.27, w + fw * 2 + 0.36, fd + 0.05, { rows: 2, seed: seed + 60, b: 0.02, back: false }), {
    at: [(w + fw * 2 + 0.36) / 2, h + 0.165, (fd + 0.05) / 2],
    turn: [0, 0, PI / 2],
    tint: dark,
    paint: wood(1.04),
  });
  for (let i = -5; i <= 5; i++)
    W.put(
      'wood',
      cut(
        [
          [0, -0.055],
          [0.05, 0],
          [0, 0.055],
          [-0.05, 0],
        ],
        0.012,
        0.01,
        0.5,
      ),
      { at: [(i * (w + 0.26)) / 10, h + 0.165, fd + 0.048], tint: i % 2 ? colour : 0x9b7f5c, paint: old(0.95, 0.2) },
    );
  return W;
};
export const houseDoor = simply(
  (w, h) => [['wood', new T.BoxGeometry(w + 0.36, h + 0.2, 0.14), { at: [0, h / 2 + 0.08, 0.06] }]],
  makeHouseDoor,
);
const hinge = (W, s, Q) => {
  const l = 0.34,
    pts = [
      [0.02, -0.024],
      [-l + 0.1, -0.016],
      [-l + 0.06, -0.034],
      [-l, 0],
      [-l + 0.06, 0.034],
      [-l + 0.1, 0.016],
      [0.02, 0.024],
    ].map(([x, y]) => [x * s, y]);
  W.put('iron', cut(s > 0 ? pts.reverse() : pts, 0.009, 0.004), { tint: IRON });
  for (const x of [-0.04, -0.14, -0.28])
    W.put('iron', nail(0.012), { at: [x * s, 0, 0.008], turn: [0, 0, Q(0, 3)], tint: 0x6d6f78 });
};

// ---- a window of a house, standing out from the wall at z = 0, its sill at y = 0: the dark inside, a frame, a grille of turned
// spindles, and, with `shutters`, two small ones folded back against the wall, painted as the door is.
const makeCasement = (W, w, h, o = {}) => {
  const { colour = PAINT, tint = 0x8d7458, dark = 0x5f4a36, seed = 1, shutters } = o,
    q = rng(seed * 67 + 5),
    Q = (a, b) => a + q() * (b - a),
    f = 0.075,
    bare = new T.Color(tint),
    worn = (k) => (p, c) => c.multiplyScalar(k);
  W.put('wood', plank(w + 0.02, h, 0.02, { back: false }), { at: [0, 0, 0.012], tint: 0x0d0907 });
  for (const s of [-1, 1])
    W.put('wood', plank(f, h, 0.1, { seed: seed * 3 + s, b: 0.01, back: false }), {
      at: [s * (w / 2 + f / 2), 0, 0.05],
      tint: dark,
      paint: worn(Q(0.92, 1.1)),
    });
  const across = (y, ww, over, d, k) =>
    W.put('wood', plank(ww, w + f * 2 + over, d, { seed: seed * 5 + y, b: 0.012, back: false }), {
      at: [(w + f * 2 + over) / 2, y, d / 2],
      turn: [0, 0, PI / 2],
      tint: dark,
      paint: worn(k),
    });
  across(h + 0.05, 0.11, 0.12, 0.12, 1.04);
  across(-0.045, 0.09, 0.2, 0.17, 1.12);
  // the grille
  const n = Math.max(3, Math.round(w / 0.14)),
    bar = [
      [0.012, 0],
      [0.022, 0.12],
      [0.013, 0.2],
      [0.024, 0.5],
      [0.013, 0.8],
      [0.022, 0.88],
      [0.012, 1],
    ];
  for (let i = 0; i < n; i++)
    for (const s of [0, 1])
      W.put(
        'wood',
        turned(
          bar.map(([r, y]) => [r, (y * h) / 2]),
          5,
        ),
        {
          at: [((i + 0.5) / n - 0.5) * w, (s * h) / 2, 0.055],
          tint,
          paint: worn(Q(0.62, 0.8)),
        },
      );
  W.put('wood', plank(0.045, w, 0.045, { b: 0.008, seed: seed + 8, back: false }), {
    at: [w / 2, h / 2, 0.058],
    turn: [0, 0, PI / 2],
    tint,
    paint: worn(0.8),
  });
  if (shutters)
    for (const s of [-1, 1]) {
      const sw = w / 2 + 0.02,
        cx = s * (w / 2 + f + 0.03 + sw / 2),
        old = (k) => (p, c) =>
          c
            .lerp(
              bare,
              clamp(
                0.3 * sm(0.4, 0.95, Math.sin(p.x * 31 + seed) * Math.sin(p.y * 6.1)) + 0.4 * sm(0.2, 0, p.y),
                0,
                0.9,
              ),
            )
            .multiplyScalar(k);
      for (let i = 0; i < 3; i++)
        W.put('wood', plank(sw / 3 - 0.005, h, 0.026, { rows: 4, seed: seed * 11 + i + s, b: 0.005 }), {
          at: [cx + (i - 1) * (sw / 3), 0, 0.03],
          tint: colour,
          paint: old(Q(0.8, 1)),
        });
      for (const y of [0.16, h - 0.16]) {
        W.put('wood', plank(0.07, sw - 0.03, 0.022, { seed: seed + y, b: 0.006, back: false }), {
          at: [cx + (sw - 0.03) / 2, y, 0.052],
          turn: [0, 0, PI / 2],
          tint: colour,
          paint: old(1.05),
        });
        for (const e of [-1, 1]) W.put('iron', nail(0.011), { at: [cx + e * sw * 0.33, y, 0.062], tint: 0x5a5b62 });
      }
    }
  return W;
};
export const casement = simply(
  (w, h, { shutters } = {}) => [
    ['wood', new T.BoxGeometry(w + 0.18, h + 0.16, 0.1), { at: [0, h / 2, 0.05] }],
    ...(shutters ? [['wood', new T.BoxGeometry(w * 2 + 0.26, h, 0.04), { at: [0, h / 2, 0.025] }]] : []),
  ],
  makeCasement,
);

// ---- a cart of two wheels. Its bed is `y` off the ground, `w` across (x) and `l` long (z), its shafts toward +z, and x, z = 0 is the bed's middle.
// o.r: its wheels; o.side: how high its sides are; o.shafts: where each ends, [out to the side, y, z]; o.gone: one wheel has lost some spokes; o.off: the other is not on it
const WHEEL = { tint: 0x7c6248, dark: 0x5b4735 };
export const wheel = (W, r, { tint = WHEEL.tint, dark = WHEEL.dark, seed = 1, gone = 0, k = 1, per = 4 } = {}) => {
  // standing in x, y, its middle at 0; `per`: how many lengths each piece of its rim is bent in
  const q = rng(seed * 53 + 7),
    n = 10,
    b = 0.034,
    ri = r - 0.075;
  for (let i = 0; i < 5; i++) {
    // the rim is five pieces of bent wood, each with its own tone, under one tyre
    const g = arc(
        [
          [ri, b],
          [r, b],
          [r, -b],
          [ri, -b],
          [ri, b],
        ],
        (i / 5) * PI * 2 + 0.005 / r,
        (PI * 2) / 5 - 0.01 / r,
        per,
      ),
      uv = g.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getY(j) / GRAIN[0], uv.getX(j) / GRAIN[1] + i * 0.37);
    const t = k * (0.85 + q() * 0.3);
    W.put('wood', g, { tint, paint: (p, c) => c.multiplyScalar(t) });
  }
  W.put(
    'iron',
    arc(
      [
        [r - 0.004, b - 0.004],
        [r + 0.016, b - 0.004],
        [r + 0.016, -b + 0.004],
        [r - 0.004, -b + 0.004],
      ],
      0,
      PI * 2,
      per * 5,
    ),
    { tint: IRON, paint: (p, c) => c.multiplyScalar(k) },
  );
  for (let i = 0; i < n; i++) {
    if (i < gone) continue;
    const a = ((i + 0.5) / n) * PI * 2,
      t = k * (0.85 + q() * 0.3);
    W.put(
      'wood',
      pole(
        new T.Vector3(Math.sin(a) * 0.06, Math.cos(a) * 0.06, 0),
        new T.Vector3(Math.sin(a) * (ri + 0.01), Math.cos(a) * (ri + 0.01), 0),
        0.027,
        0.019,
        5,
        false,
      ),
      { tint, paint: (p, c) => c.multiplyScalar(t) },
    );
  }
  W.put(
    'wood',
    turned(
      [
        [0.001, -0.13],
        [0.062, -0.13],
        [0.07, -0.06],
        [0.092, -0.04],
        [0.092, 0.04],
        [0.07, 0.06],
        [0.058, 0.14],
        [0.001, 0.14],
      ],
      per * 2 + 1,
    ),
    { turn: [PI / 2, 0, 0], tint: dark, paint: (p, c) => c.multiplyScalar(k) },
  );
  for (const [z, rr] of [
    [0.1, 0.069],
    [-0.09, 0.071],
  ])
    W.put(
      'iron',
      arc(
        [
          [rr - 0.012, z + 0.014],
          [rr, z + 0.014],
          [rr, z - 0.014],
          [rr - 0.012, z - 0.014],
        ],
        0,
        PI * 2,
        per * 2 + 1,
      ),
      { tint: IRON, paint: (p, c) => c.multiplyScalar(k) },
    );
  return W;
};
export const cart = (W, o = {}) => {
  const {
      w = 1.5,
      l = 2.7,
      y = 0.95,
      r = 0.62,
      axle = r,
      side = 0.42,
      seed = 1,
      gone = 0,
      off = false,
      tint = 0x86694c,
      dark = 0x604a36,
      k = 1,
      shafts = [0.5, 0.07, 3.5],
    } = o,
    q = rng(seed * 71 + 11),
    Q = (a, b) => a + q() * (b - a),
    tone = (a, b) => {
      const t = k * Q(a, b);
      return (p, c) => c.multiplyScalar(t);
    },
    long = [PI / 2, 0, 0], // a plank lying along the cart, its face up
    wall = [PI / 2, PI / 2, 0], // and one on its edge, its face to the side
    n = 6;
  for (let i = 0; i < n; i++) {
    const e = Q(-0.03, 0.04);
    W.put('wood', plank(w / n - 0.012, l + e, 0.045, { seed: seed * 20 + i, b: 0.008, rows: 3 }), {
      at: [((i + 0.5) / n - 0.5) * w, y, -l / 2],
      turn: long,
      tint,
      paint: tone(0.78, 1.08),
    });
  }
  // under it: two long timbers that go on as the shafts, and the block on the axle
  for (const s of [-1, 1]) {
    W.put('wood', plank(0.09, l + 0.05, 0.1, { seed: seed * 21 + s, b: 0.012 }), {
      at: [s * w * 0.35, y - 0.072, -l / 2],
      turn: long,
      tint: dark,
      paint: tone(0.8, 1),
    });
    if (shafts) {
      const from = new T.Vector3(s * w * 0.36, y - 0.05, l / 2 - 0.1),
        to = new T.Vector3(s * shafts[0], shafts[1], shafts[2]),
        mid = from.clone().lerp(to, 0.5);
      mid.y += 0.06;
      mid.x += s * 0.03;
      W.put('wood', pole(from, mid, 0.05, 0.044, 7), { tint, paint: tone(0.85, 1) });
      W.put('wood', pole(mid, to, 0.044, 0.033, 7), { tint, paint: tone(0.85, 1) });
    }
    // the sides: two boards, with a gap, held by three stakes
    const h = side / 2 - 0.03;
    for (const b of [0, 1])
      W.put('wood', plank(h, l, 0.034, { seed: seed * 22 + s + b * 5, b: 0.008, rows: 3 }), {
        at: [s * (w / 2 - 0.02), y + 0.06 + h / 2 + b * (h + 0.035), -l / 2],
        turn: wall,
        tint,
        paint: tone(0.84, 1.12),
      });
    for (const e of [-1, 0, 1]) {
      W.put('wood', plank(0.065, side + 0.2, 0.05, { seed: seed * 23 + s + e * 3, b: 0.01 }), {
        at: [s * (w / 2 + 0.022), y - 0.11, e * (l / 2 - 0.16)],
        turn: [0, PI / 2, 0],
        tint: dark,
        paint: tone(0.85, 1.1),
      });
      for (const b of [0, 1])
        W.put('iron', nail(0.015), {
          at: [s * (w / 2 + 0.047), y + 0.06 + h / 2 + b * (h + 0.035), e * (l / 2 - 0.16)],
          turn: [0, (s * PI) / 2, 0],
          tint: 0x6d6f78,
        });
    }
    // the ends
    for (const b of [0, 1])
      W.put('wood', plank(h, w - 0.06, 0.034, { seed: seed * 24 + s * 3 + b, b: 0.008, rows: 3 }), {
        at: [w / 2 - 0.03, y + 0.06 + h / 2 + b * (h + 0.035), s * (l / 2 - 0.05)],
        turn: [0, 0, PI / 2],
        tint,
        paint: tone(0.82, 1.08),
      });
  }
  W.put('wood', plank(0.13, w + 0.16, 0.13, { seed: seed + 40, b: 0.016 }), {
    at: [w / 2 + 0.08, lerp(axle, y - 0.13, 0.55), 0],
    turn: [0, 0, PI / 2],
    tint: dark,
    paint: tone(0.75, 0.9),
  });
  W.put('iron', pole(new T.Vector3(-w / 2 - 0.36, axle, 0), new T.Vector3(w / 2 + 0.36, axle, 0), 0.026, 0.026, 6), {
    tint: IRON,
  });
  for (const s of off ? [1] : [-1, 1])
    W.at(
      s * (w / 2 + 0.2),
      axle,
      0,
      (s * PI) / 2,
      () => wheel(W, r, { seed: seed * 2 + s, k, gone: s > 0 ? gone : 0 }),
      0,
      0,
    );
  return W;
};

// ---- a box of boards nailed to four posts, standing on y = 0
const makeChest = (W, w, h, d, { tint = 0x86694c, dark = 0x604a36, seed = 1, k = 1 } = {}) => {
  const q = rng(seed * 37 + 3),
    paint = () => {
      const t = k * (0.8 + q() * 0.3);
      return (p, c) => c.multiplyScalar(t);
    },
    n = Math.max(2, Math.round(h / 0.17)),
    m = Math.max(3, Math.round(d / 0.18));
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const y = ((i + 0.5) / n) * (h - 0.03);
      W.put('wood', plank(h / n - 0.012, w, 0.028, { seed: seed * 9 + i + s, b: 0.006, back: false }), {
        at: [(s * w) / 2, y, s * (d / 2 - 0.014)],
        turn: [0, s > 0 ? 0 : PI, PI / 2],
        tint,
        paint: paint(),
      });
      W.put('wood', plank(h / n - 0.012, d - 0.06, 0.028, { seed: seed * 13 + i + s, b: 0.006 }), {
        at: [s * (w / 2 - 0.014), y, -d / 2 + 0.03],
        turn: [PI / 2, PI / 2, 0],
        tint,
        paint: paint(),
      });
    }
    for (const e of [-1, 1])
      W.put('wood', plank(0.08, h - 0.03, 0.03, { seed: seed + s * 3 + e, b: 0.008, back: false }), {
        at: [e * (w / 2 - 0.05), 0, s * (d / 2 + 0.012)],
        turn: [0, s > 0 ? 0 : PI, 0],
        tint: dark,
        paint: paint(),
      });
  }
  for (let i = 0; i < m; i++)
    W.put('wood', plank(d / m - 0.01, w + 0.03, 0.028, { seed: seed * 17 + i, b: 0.006 }), {
      at: [w / 2 + 0.015, h - 0.014, ((i + 0.5) / m - 0.5) * d],
      turn: [PI / 2, 0, PI / 2],
      tint,
      paint: paint(),
    });
  return W;
};
export const chest = simply(
  (w, h, d) => [['wood', new T.BoxGeometry(w - 0.01, h - 0.01, d - 0.01), { at: [0, h / 2, 0] }]],
  makeChest,
);

// ---- a sack: filled, tied at the neck, lying on its side with its neck toward +x and its weight settled under it. It stands on y = 0 at
// x, z = 0, and `s` is what a round one of the same size would measure from its middle.
let folds;
const makeSack = (W, s, { tint = 0xc9a268, seed = 1, k = 1 } = {}) => {
  folds ||= noise(71, 6);
  const m = 10,
    pos = [],
    uv = [],
    idx = [],
    col = [],
    // along it: [where, how thick, how much its cloth is gathered]
    rows = [
      [-1.12, 0.02, 0],
      [-1.1, 0.45, 0],
      [-0.98, 0.7, 0.1],
      [-0.6, 0.93, 0],
      [0, 1, 0],
      [0.5, 0.95, 0.15],
      [0.9, 0.7, 0.7],
      [1.12, 0.3, 1],
      [1.18, 0.16, 0.8],
      [1.27, 0.34, 1.6],
      [1.52, 0.56, 1.8],
      [1.38, 0.004, 0.4],
    ],
    o = seed * 0.37;
  for (const [x, r, g] of rows)
    for (let i = 0; i <= m; i++) {
      const a = (i / m) * PI * 2,
        crease = i % 2 ? 1 : -1,
        rr = r * (1 + 0.07 * folds(i / m + o, x * 0.4 + o) + crease * g * 0.09),
        z = Math.sin(a) * rr * 0.86,
        yy = Math.cos(a) * rr * 0.72;
      // what lies on the ground is flat, and has gone out to the sides
      const low = Math.min(0, yy + 0.42),
        lift = x > 0.9 ? (x - 0.9) * 0.35 : 0;
      pos.push(x * s * 1.05, (Math.max(yy, -0.42 + low * 0.12) + 0.45 + lift) * s, z * s * (1 - low * 0.35));
      uv.push((x * s) / 0.4, (a * s * 0.8) / 0.4);
      col.push((1 - 0.32 * g * (crease < 0 ? 1 : 0.25)) * (0.72 + 0.28 * sm(-0.5, 0.35, yy)), 0, 0);
    }
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < m; i++) {
      const p = j * (m + 1) + i;
      idx.push(p, p + 1, p + m + 1, p + 1, p + m + 2, p + m + 1);
    }
  const g = shape(
    pos,
    pos.map(() => 0),
    uv,
    idx,
  );
  g.computeVertexNormals();
  const N = g.attributes.normal;
  for (let j = 0; j < rows.length; j++) {
    // (its first line of points and its last are one)
    const a = j * (m + 1),
      b = a + m,
      v = new T.Vector3().fromBufferAttribute(N, a).add(new T.Vector3().fromBufferAttribute(N, b)).normalize();
    for (const i of [a, b]) N.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  W.put('hemp', g, { tint, paint: (p, c) => c.multiplyScalar(k) });
  W.put('hemp', ring(s * 0.16, s * 0.035, { n: 8, m: 3 }), {
    at: [1.18 * s * 1.05, 0.55 * s, 0],
    turn: [0, PI / 2, 0],
    size: [1, 0.85, 1],
    tint: 0x5e4a2c,
  });
  return W;
};
export const sack = simply(
  (s) => [['hemp', new T.SphereGeometry(s, 7, 5), { at: [0, 0.42 * s, 0], size: [1.16, 0.66, 0.92] }]],
  makeSack,
);

// a turned moulding on a column `r` thick: [how thick, how high] in the shaft's thickness; `half`: only the front of it
const turnOn =
  (W, r, half) =>
  (list, y, t, shade = 1) => {
    const a0 = half ? -PI * 0.56 : 0,
      span = half ? PI * 1.12 : PI * 2,
      l = new T.LatheGeometry(
        list.map(([a, b]) => new T.Vector2(a * r, b * r)),
        half ? 8 : 15,
        a0,
        span,
      ),
      u = l.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) * span * r) / 0.6, l.attributes.position.getY(i) / 0.9);
    W.put('stone', l, {
      at: [0, y, 0],
      tint: t,
      paint: (p, c, n) => c.multiplyScalar(shade * (n.y < -0.2 ? 0.62 : 1)),
    });
  };
// the head of a column, its foot at `y`: a bell with leaves round it, under a square of mouldings
export const capital = (W, y, { r = 0.32, half = false, tint = 0x8a94a6 } = {}) => {
  const turn = turnOn(W, r, half);
  turn(
    [
      [0.87, -0.02],
      [0.99, 0.0],
      [1.02, 0.07],
      [0.97, 0.13],
      [0.86, 0.16],
      [0.88, 0.4],
      [0.98, 0.72],
      [1.22, 1.02],
      [1.34, 1.1],
    ],
    y,
    tint,
    0.9,
  );
  turn(
    [
      [1.34, 1.1],
      [1.46, 1.13],
      [1.46, 1.3],
      [1.52, 1.36],
      [1.52, 1.45],
      [0.4, 1.45],
    ],
    y,
    tint,
    1.04,
  );
  // the leaves
  const n = half ? 7 : 12;
  for (let i = 0; i < n; i++) {
    const a = half ? -PI * 0.46 + (PI * 0.92 * i) / (n - 1) : (i / n) * PI * 2,
      long = i % 2 ? 0.62 : 0.86;
    W.at(Math.sin(a) * r * 0.86, y + 0.15 * r, Math.cos(a) * r * 0.86, a, () =>
      W.put('stone', leaf(r * 0.24, r * long, r * 0.3), {
        tint,
        paint: (p, c, nn) => c.multiplyScalar(0.8 + 0.45 * sm(-0.2, 0.7, nn.y + 0.3)),
      }),
    );
  }
  return W;
};
// ---- a column, fluted: a foot of three mouldings, a shaft, and a head of leaves under a plate. It stands on y = 0 at x, z = 0 and is `h`
// high. `half`: only the side toward +z (it stands in a wall). `r`: how thick at the foot. `short`: it is broken off that high.
export const pillar = (
  W,
  h,
  { r = 0.32, half = false, tint = 0x8a94a6, dark = 0x59627a, flutes = half ? 9 : 18, short } = {},
) => {
  const a0 = half ? -PI * 0.56 : 0,
    span = half ? PI * 1.12 : PI * 2,
    foot = r * 1.72,
    top = short || h - r * 1.45,
    pos = [],
    nor = [],
    uv = [],
    col = [],
    idx = [],
    // round one flute: how far in, and how dark
    cut1 = [
      [0, 0, 1],
      [0.16, 0, 1.06],
      [0.24, 0.45, 0.8],
      [0.58, 1, 0.52],
      [0.92, 0.45, 0.8],
    ],
    rows = [0, 0.02, 0.98, 1],
    m = flutes * cut1.length + 1;
  rows.forEach((v, j) => {
    const y = lerp(foot, top, v),
      R = r * (1.0 - 0.13 * v * v),
      deep = j === 0 || j === rows.length - 1 ? 0 : 0.1 * r;
    for (let i = 0; i < m; i++) {
      const [f, d, k] = cut1[i % cut1.length],
        a = a0 + (span * (Math.floor(i / cut1.length) + f)) / flutes,
        x = R - deep * d;
      pos.push(Math.sin(a) * x, y, Math.cos(a) * x);
      // (which way it faces: round, and turned into the flute on its two sides)
      const t = a + (d === 0.45 ? (f < 0.5 ? 0.75 : -0.75) : 0);
      nor.push(Math.sin(t), 0, Math.cos(t));
      uv.push((a * r) / 0.6, y / 0.9);
      col.push(deep ? k : 0.8, 0, 0);
    }
  });
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < m - 1; i++) {
      const p = j * m + i;
      idx.push(p, p + 1, p + 1 + m, p, p + 1 + m, p + m);
    }
  const g = shape(pos, nor, uv, idx);
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  W.put('stone', g, { tint, paint: (p, c) => c.multiplyScalar(0.82 + 0.18 * sm(foot, foot + 1.4, p.y)) });
  const turn = turnOn(W, r, half);
  turn(
    [
      [1.5, 0],
      [1.5, 0.5],
      [1.44, 0.56],
      [1.4, 0.58],
    ],
    0,
    dark,
    0.9,
  );
  turn(
    [
      [1.4, 0.58],
      [1.5, 0.66],
      [1.53, 0.78],
      [1.48, 0.9],
      [1.34, 0.97],
      [1.2, 1.0],
      [1.14, 1.12],
      [1.18, 1.22],
      [1.26, 1.26],
    ],
    0,
    dark,
    1.08,
  );
  turn(
    [
      [1.26, 1.26],
      [1.33, 1.34],
      [1.33, 1.44],
      [1.24, 1.53],
      [1.06, 1.57],
      [1.03, 1.66],
      [0.99, 1.74],
    ],
    0,
    tint,
  );
  if (short) return W;
  return capital(W, top, { r, half, tint });
};
// a leaf standing against something, its tip curling out: `w` half as wide, `h` high, `out` how far its tip comes
const leaf = (w, h, out) => {
  const pos = [],
    idx = [],
    rows = [
      [0, 0.62, 0],
      [0.4, 1, 0.08],
      [0.78, 0.82, 0.42],
      [0.97, 0.42, 0.92],
      [0.9, 0.12, 1.12],
    ];
  for (const [y, k, z] of rows) for (const s of [-1, 0, 1]) pos.push(s * w * k, y * h, z * out + (s ? 0 : 0.16 * w));
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < 2; i++) {
      const p = j * 3 + i;
      idx.push(p, p + 1, p + 4, p, p + 4, p + 3);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute(
    'uv',
    new T.Float32BufferAttribute(
      pos.flatMap((k, i) => (i % 3 === 2 ? [] : [k / 0.9])),
      2,
    ),
  );
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};
