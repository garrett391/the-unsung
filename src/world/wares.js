import * as T from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI, clamp, lerp, rng } from '../core/util.js';
import { arc, cut, GRAIN, nail, noise, plank, pole, ring, simply, skin, sm, turned } from './craft.js';
import { chest, sack, wheel } from './joinery.js';

// What people carry about with them and live beside (Dec 2026, the objects' audit, its second batch): a wagon and what is on it, casks,
// bales and bolts of cloth, jars and pots, a bed on the ground, the stones and the wood of a fire, a trough, a well. As in joinery.js, each lays
// itself on a bench (`W`, craft.js's `work`) and stands on y = 0 there, and is made of wood, iron, stone and hemp (and water); clay is
// stone turned on a wheel. They keep the measures of the plain shapes they took the place of: people sit on them and lean against them.

const V = (x, y, z) => new T.Vector3(x, y, z),
  IRON = 0x4a4d55,
  STUD = 0x6d6f78,
  LONG = [PI / 2, 0, 0], // a plank lying along z, its face up
  ACROSS = [0, 0, PI / 2], // along x, its face toward z
  EDGE = [PI / 2, PI / 2, 0], // along z on its edge, its face to the side
  shade = (k) => (p, c) => c.multiplyScalar(k);
let soft;
const lumps = (u, v) => (soft ||= noise(83, 7))(u, v);

// ---- a wagon of four wheels, its front toward +z. Its bed is a metre up, 1.7 across and 3.8 long. o.tilt: how much of its cover is left, from
// the front back (metres; under 2: torn off there); o.pole: how far the pole has swung to the side where it lies (false: none);
// o.paint: the colour its top board was painted; o.gone: spokes lost from one wheel.
export const HOOPS = [1.4, 0.45, -0.5, -1.45];
export const wagon = (W, o = {}) => {
  const { seed = 1, tilt = 0, paint = 0x4a6f86, stripe = 0x9a3a2c, pole: swing = 0.3, gone = 0, k = 1 } = o,
    tint = 0x94744f,
    dark = 0x64492f,
    q = rng(seed * 91 + 5),
    Q = (a, b) => a + q() * (b - a),
    tone = (a, b) => shade(k * Q(a, b)),
    old = new T.Color(tint),
    // paint that has gone from where hands and ropes have been
    worn = (a, b) => {
      const t = k * Q(a, b),
        s = Q(0, 9);
      return (p, c) =>
        c
          .lerp(old, clamp(0.3 + 0.7 * sm(-0.1, 0.55, lumps(p.x * 0.31 + p.z * 0.37 + s, p.y * 0.8 + s)), 0, 0.95))
          .multiplyScalar(t);
    };
  // the bed: six boards along it, on two sills
  for (let i = 0; i < 6; i++)
    W.put('wood', plank(1.7 / 6 - 0.01, 3.8 + Q(-0.02, 0.03), 0.05, { seed: seed * 20 + i, b: 0.008 }), {
      at: [((i + 0.5) / 6 - 0.5) * 1.7, 1.035, -1.9],
      turn: LONG,
      tint,
      paint: tone(0.7, 0.95),
    });
  for (const s of [-1, 1]) {
    W.put('wood', plank(0.11, 3.7, 0.13, { seed: seed * 21 + s, b: 0.014 }), {
      at: [s * 0.55, 0.945, -1.85],
      turn: LONG,
      tint: dark,
      paint: tone(0.8, 1),
    });
    // its sides: two boards, the upper one painted (nine millimetres between them: from under it, a wider gap was a bright line of sky), and four stakes to hold them
    for (const [b, y] of [
      [0, 1.165],
      [1, 1.405],
    ])
      W.put('wood', plank(0.231, 3.8, 0.04, { seed: seed * 22 + s + b * 5, b: 0.01, rows: b ? 9 : 2 }), {
        at: [s * 0.84, y, -1.9],
        turn: EDGE,
        tint: b ? paint : tint,
        paint: b ? worn(0.95, 1.1) : tone(0.9, 1.1),
      });
    for (const z of HOOPS.map((h) => h + 0.075)) {
      W.put('wood', plank(0.085, 0.66, 0.06, { seed: seed * 23 + s + z, b: 0.012 }), {
        at: [s * 0.893, 0.9, z],
        turn: [0, PI / 2, 0],
        tint: dark,
        paint: tone(0.9, 1.15),
      });
      for (const y of [1.165, 1.405])
        W.put('iron', nail(0.017), { at: [s * 0.923, y, z], turn: [0, (s * PI) / 2, 0], tint: STUD });
    }
    // the ends: two boards each, between the sides
    for (const [b, y] of [
      [0, 1.165],
      [1, 1.405],
    ])
      W.put('wood', plank(0.231, 1.62, 0.04, { seed: seed * 24 + s * 3 + b, b: 0.01, rows: b ? 5 : 2 }), {
        at: [0.81, y, s * 1.87],
        turn: ACROSS,
        tint: b ? paint : tint,
        paint: b ? worn(0.95, 1.1) : tone(0.88, 1.08),
      });
    for (const x of [-0.52, 0.52]) {
      // straps, on the outside of each end
      W.put(
        'iron',
        cut(
          [
            [-0.024, 0],
            [0.024, 0],
            [0.02, 0.36],
            [0.034, 0.41],
            [0, 0.47],
            [-0.034, 0.41],
            [-0.02, 0.36],
          ],
          0.009,
          0.003,
        ),
        { at: [x, 1.05, s * 1.891], turn: s > 0 ? undefined : [0, PI, 0], tint: IRON },
      );
      for (const y of [0.06, 0.16, 0.3, 0.41])
        W.put('iron', nail(0.013), {
          at: [x, 1.05 + y, s * 1.9],
          turn: s > 0 ? undefined : [0, PI, 0],
          tint: STUD,
        });
    }
    if (paint !== tint)
      for (let i = -2; i <= 2; i++)
        W.put(
          'wood',
          cut(
            [
              [0, -0.075],
              [0.1, 0],
              [0, 0.075],
              [-0.1, 0],
            ],
            0.007,
            0.004,
            0.5,
          ),
          {
            at: [i * 0.29, 1.405, s * 1.888],
            turn: s > 0 ? undefined : [0, PI, 0],
            tint: i % 2 ? 0xb98d48 : stripe,
            paint: worn(0.85, 1.05),
          },
        );
  }
  // under it: a block over each axle, the axles, and the beam from one to the other
  for (const [z, r, front] of [
    [1.25, 0.56, 1],
    [-1.25, 0.66, 0],
  ]) {
    W.put('wood', plank(0.16, 1.5, 0.16, { seed: seed * 25 + front, b: 0.02 }), {
      at: [0.75, 0.81, z],
      turn: ACROSS,
      tint: dark,
      paint: tone(0.8, 0.95),
    });
    W.put('wood', plank(0.13, 1.76, 0.14, { seed: seed * 26 + front, b: 0.02 }), {
      at: [0.88, r, z],
      turn: ACROSS,
      tint: dark,
      paint: tone(0.75, 0.9),
    });
    if (front) W.put('iron', pole(V(0, r + 0.05, z), V(0, 0.78, z), 0.05, 0.05, 8), { tint: IRON });
    else
      for (const s of [-1, 1])
        W.put('wood', plank(0.1, 0.13, 0.12, { seed: seed + s, b: 0.012 }), {
          at: [s * 0.5, 0.67, z],
          tint: dark,
          paint: tone(0.8, 0.95),
        });
    for (const s of [-1, 1]) {
      W.put('iron', pole(V(s * 0.86, r, z), V(s * 1.24, r, z), 0.036, 0.03, 7), { tint: IRON });
      W.at(s * 1.06, r, z, (s * PI) / 2, () =>
        wheel(W, r + 0.034, {
          seed: seed * 2 + s + z,
          k: 1.02 * k,
          tint: 0x8a6a48,
          dark: 0x5e452e,
          gone: s > 0 && !front ? gone : 0,
          per: 5,
        }),
      );
      W.put('iron', nail(0.034, 0.03, 6), { at: [s * 1.2, r, z], turn: [0, (s * PI) / 2, 0], tint: STUD });
    }
  }
  W.put('wood', pole(V(0, 0.62, 1.2), V(0, 0.6, -1.2), 0.05, 0.05, 7), { tint: dark, paint: tone(0.8, 0.95) });
  for (const s of [-1, 1])
    W.put('wood', pole(V(0, 0.61, 0.35), V(s * 0.5, 0.66, -1.2), 0.03, 0.034, 6), {
      tint: dark,
      paint: tone(0.8, 0.95),
    });
  // a pot of grease for the axles, hung at the back
  W.at(0.38, 0.52, -1.72, 0.4, () => {
    cask(W, { r: 0.085, h: 0.2, staves: 8, seed: seed + 3, lid: false, bands: [0.25, 0.75], dark: true });
    for (const s of [-1, 1])
      W.put('hemp', pole(V(s * 0.085, 0.18, 0), V(0, 0.42, 0), 0.007, 0.007, 4), { tint: 0x6e5a3a });
  });
  if (swing !== false) {
    // the pole, down on the sand where the team was cut out of it, and on it the bar they pulled by
    const a = V(0, 0.55, 1.36),
      b = V(Math.sin(swing) * 0.6, 0.06, 4.3),
      at = (t) => a.clone().lerp(b, t),
      ry = Math.atan2(b.x - a.x, b.z - a.z);
    W.put('wood', pole(a, at(0.55), 0.06, 0.05, 8), { tint, paint: tone(0.85, 1) });
    W.put('wood', pole(at(0.55), b, 0.05, 0.036, 8), { tint, paint: tone(0.85, 1) });
    W.put('iron', pole(at(0.955), at(1.004), 0.043, 0.04, 8), { tint: IRON });
    W.at(at(0.17).x, at(0.17).y + 0.06, at(0.17).z, ry, () => {
      W.put('wood', bar(0.62, 0.032, 0.022), { tint: dark, paint: tone(0.95, 1.1) });
      W.put('iron', ring(0.045, 0.011, { n: 10, m: 4 }), { at: [0, 0, 0], turn: [0, PI / 2, 0], tint: IRON });
      for (const s of [-1, 1])
        W.put('iron', ring(0.032, 0.008, { n: 8, m: 4 }), {
          at: [s * 0.57, 0, 0.02],
          turn: [0.4, 0, 0],
          tint: IRON,
        });
    });
  }
  // the hoops, each let into an iron staple on the side
  for (const z of HOOPS) {
    W.put(
      'wood',
      arc(
        [
          [0.822, 0.024],
          [0.85, 0.024],
          [0.85, -0.024],
          [0.822, -0.024],
          [0.822, 0.024],
        ],
        -PI / 2,
        PI,
        14,
      ),
      { at: [0, 1.5, z], tint, paint: tone(0.8, 1) },
    );
    for (const s of [-1, 1]) {
      W.put('wood', plank(0.048, 0.41, 0.028, { seed: seed + z, b: 0.005 }), {
        at: [s * 0.803, 1.1, z],
        turn: [0, PI / 2, 0],
        tint,
        paint: tone(0.8, 0.95),
      });
    }
  }
  if (tilt) cover(W, tilt, { seed, stripe, k });
  return W;
};
// a turned bar lying along x, its middle at 0, thicker there: half as long as `l`
const bar = (l, r0, r1) => {
  const g = turned(
    [
      [0.001, -l],
      [r1, -l],
      [r1 * 1.25, -l * 0.94],
      [r1, -l * 0.86],
      [r0, -l * 0.2],
      [r0, l * 0.2],
      [r1, l * 0.86],
      [r1 * 1.25, l * 0.94],
      [r1, l],
      [0.001, l],
    ],
    7,
  );
  g.rotateZ(PI / 2);
  return g;
};
// the wagon's cover: heavy cloth over the hoops, sinking between them, its skirts tied down outside the boards; a stripe toward each end.
// It begins ahead of the front hoop and goes back `l`; where that is not the last hoop it was torn.
const cover = (W, l, { seed = 1, stripe, k = 1, tint = 0xd9cbaa } = {}) => {
  const z0 = HOOPS[0] + 0.1,
    whole = l > 2.6,
    z1 = whole ? HOOPS[3] - 0.1 : z0 - l,
    base = new T.Color(tint),
    red = new T.Color(stripe),
    gold = new T.Color(0xc79a4a),
    rows = [],
    last = HOOPS.filter((h) => h > z1 + 0.05).pop(); // (the hoop it was torn at)
  // the rows of points along it: closer at the stripes, which have two at each of their edges, one of each colour
  const bands = [[z0 - 0.3, z0 - 0.5]];
  if (whole) bands.push([z1 + 0.5, z1 + 0.3]);
  for (let z = z0, n = 0; z > z1 + 0.03; z = z0 - ++n * 0.19) rows.push([z, base]);
  rows.push([z1, base]);
  for (const [a, b] of bands) {
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i][0] < a + 0.06 && rows[i][0] > b - 0.06) rows.splice(i, 1);
    const e = 0.022;
    rows.push([a + e, base], [a + e, gold], [a, gold], [a, red], [b, red], [b, gold], [b - e, gold], [b - e, base]);
  }
  rows.sort((a, b) => b[0] - a[0]); // (it keeps those of one place in the order they were given)
  const nu = 16,
    len = z0 - z1;
  W.put(
    'hemp',
    skin(
      nu,
      rows.length - 1,
      (u, v, i, j) => {
        const [z, c] = rows[j],
          th = lerp(-1.78, 1.78, u),
          over = Math.max(0, Math.abs(th) - PI / 2), // (past the hoop's foot: the skirt, hanging)
          s = Math.sign(th),
          near = HOOPS.reduce((m, h) => Math.min(m, Math.abs(h - z)), 9),
          sink = 0.052 * sm(0, 0.44, near) * sm(1.62, 1.2, Math.abs(th)),
          tuck = Math.abs(Math.sin(z * 3.3 + seed)), // (tied down here and there along the side, and puffed out between)
          f =
            sm(0, 0.12, near) *
            (0.01 * Math.sin(z * 23 + s * 2 + seed) * sm(0.7, 1.7, Math.abs(th)) +
              0.012 * lumps(u * 1.3 + seed * 0.3, z * 0.4)),
          r = 0.866 + f - sink * (0.55 + 0.45 * Math.cos(th));
        let x = Math.sin(th) * r,
          y = 1.5 + Math.cos(th) * r,
          zz = z;
        if (over) {
          x = s * (0.866 + 0.022 * sm(0, 0.05, over) + (0.008 + 0.03 * tuck) * sm(0.02, 0.16, over));
          y = 1.52 - over * 0.86 - 0.05 * tuck * sm(0.1, 0.2, over);
        }
        const end = whole ? 9 : z - z1; // (torn: its edge goes in and out, and hangs)
        if (end < 0.3) {
          const e = 1 - end / 0.3,
            jag = lumps(u * 2.1 + seed, 0.3) + 0.5 * Math.sin(u * 31 + seed);
          zz += e * 0.17 * jag;
          y -= sm(last - 0.03, last - 0.3, z) * 0.12 * (0.7 + 0.5 * jag);
        }
        const light =
          0.86 + 0.16 * sm(0.42, 0, near) + 0.08 * lumps(u * 2 + 3, z * 0.7) - 0.16 * sm(1.35, 1.78, Math.abs(th));
        return [x, y, zz, th * 0.86, z, k * light, c];
      },
      { inside: 0.62, per: 1.15 },
    ),
  );
  // its rolled edge in front, and behind when it is whole
  for (const z of whole ? [z0, z1] : [z0])
    W.put('hemp', new T.TorusGeometry(0.866, 0.018, 4, 16, PI), { at: [0, 1.5, z], tint, paint: shade(0.8 * k) });
  // and its ties
  for (const s of [-1, 1])
    for (let z = z0 - 0.25; z > z0 - len + 0.1; z -= 0.952)
      W.put('hemp', pole(V(s * 0.9, 1.33, z), V(s * 0.93, 1.1, z - 0.05), 0.007, 0.007, 4), { tint: 0x7a6440 });
};

// ---- a cask. o.lid: it is headed; o.bands: where its hoops are (0 to 1 up it); o.broken: it has been stove in, and no stave of it is whole
const bulge = (r, belly) => (v) => r * (1 + belly * Math.sin(PI * v));
const makeCask = (W, o = {}) => {
  const {
      r = 0.33,
      h = 0.9,
      belly = 0.14,
      staves = 14,
      seed = 1,
      lid = true,
      bands = [0.06, 0.27, 0.73, 0.94],
      broken = 0,
      dark = false,
      k = 1,
    } = o,
    q = rng(seed * 67 + 23),
    Q = (a, b) => a + q() * (b - a),
    at = bulge(r, belly),
    tint = dark ? 0x4a3828 : 0x8f6c46,
    tones = Array.from({ length: staves }, () => Q(0.82, 1.12));
  if (!broken) {
    // the staves in one skin, with the joint between each two dark
    const list = [0, 0.13, 0.87],
      n = staves * 3;
    W.put(
      'wood',
      skin(
        n,
        5,
        (u, v, i) => {
          const s = Math.floor(i / 3) % staves,
            e = i % 3,
            a = ((Math.floor(i / 3) + list[e]) / staves) * PI * 2,
            rr = at(v) - (e ? 0 : 0.006);
          return [
            Math.sin(a) * rr,
            v * h,
            Math.cos(a) * rr,
            a * r * (GRAIN[0] > 0 ? 1 : 1) + s * 0.31,
            (v * h * 0.5) / GRAIN[1] + s * 0.17,
            k * (e ? tones[s] * (0.84 + 0.16 * Math.sin(PI * v)) : 0.34),
          ];
        },
        { per: 0.5 },
      ),
      { tint },
    );
    if (lid)
      for (const end of [1, 0]) {
        // its head: boards let in a little way below the rim, and the dark in the joints between them
        W.put('wood', new T.CircleGeometry(r - 0.012, 10), {
          at: [0, end ? h - 0.036 : 0.036, 0],
          turn: [end ? -PI / 2 : PI / 2, 0, 0],
          tint: 0x1d150e,
        });
        const y = end ? h - 0.028 : 0.028,
          ri = r - 0.016;
        W.put(
          'wood',
          skin(
            staves,
            1,
            (u, v) => {
              const a = u * PI * 2,
                rr = r - 0.018 * v,
                f = end ? 1 : -1;
              return [
                Math.sin(a) * rr * f,
                end ? h - v * 0.03 : v * 0.03,
                Math.cos(a) * rr,
                a * r,
                v * 0.1,
                k * (v ? 0.45 : 1.05),
              ];
            },
            { per: 0.5 },
          ),
          { tint },
        );
        for (let b = 0; b < 4; b++) {
          const x0 = lerp(-ri, ri, b / 4) + 0.003,
            x1 = lerp(-ri, ri, (b + 1) / 4) - 0.003,
            pts = [],
            f = (x) => Math.sqrt(Math.max(0, ri * ri - x * x));
          for (let i = 0; i <= 3; i++) pts.push([lerp(x0, x1, i / 3), -f(lerp(x0, x1, i / 3))]);
          for (let i = 3; i >= 0; i--) pts.push([lerp(x0, x1, i / 3), f(lerp(x0, x1, i / 3))]);
          const g = flat(pts);
          W.put('wood', g, {
            at: [0, y, 0],
            turn: [end ? -PI / 2 : PI / 2, 0, 0],
            tint,
            paint: shade(k * Q(0.78, 1)),
          });
        }
      }
    else
      W.put('wood', new T.CircleGeometry(r * 0.97, 10), {
        at: [0, h * 0.8, 0],
        turn: [-PI / 2, 0, 0],
        tint: 0x120d0a,
      });
  } else
    for (let i = 0; i < staves; i++) {
      if (q() < 0.14) continue;
      const top = clamp(broken * Q(0.75, 1.5), 0.12, 0.98);
      W.put('wood', stave(at, h, (i / staves) * PI * 2, ((i + 0.94) / staves) * PI * 2, top, Q(-0.09, 0.09), Q(0, 9)), {
        tint,
        turn: [0, 0, 0],
        paint: shade(k * tones[i]),
      });
    }
  for (const v of bands) {
    if (broken && v > broken * 0.8) continue;
    const w = 0.042 * clamp(h / 0.9, 0.4, 1),
      a = at(v - w / 2 / h) + 0.001,
      b = at(v + w / 2 / h) + 0.001;
    W.put(
      'iron',
      turned(
        [
          [a, v * h - w / 2],
          [a + 0.006, v * h - w / 2 + 0.004],
          [b + 0.006, v * h + w / 2 - 0.004],
          [b, v * h + w / 2],
        ],
        staves,
      ),
      { tint: IRON, paint: shade(k) },
    );
    W.put('iron', nail(0.012), {
      at: [Math.sin(v * 9) * (at(v) + 0.007), v * h, Math.cos(v * 9) * (at(v) + 0.007)],
      turn: [0, v * 9, 0],
      tint: STUD,
    });
  }
  return W;
};
export const cask = simply(
  ({ r = 0.33, h = 0.9, broken } = {}) =>
    broken ? null : [['wood', new T.CylinderGeometry(r * 1.07, r * 1.07, h - 0.02, 10), { at: [0, h / 2, 0] }]],
  makeCask,
);
// a flat piece cut to an outline, lying in x, y and facing z, with nothing behind it
const flat = (pts, per = 0.5) => {
  const g = new T.BufferGeometry(),
    pos = [],
    uv = [],
    idx = [];
  for (const [x, y] of pts) {
    pos.push(x, y, 0);
    uv.push(x / per, y);
  }
  for (const t of T.ShapeUtils.triangulateShape(
    pts.map(([x, y]) => new T.Vector2(x, y)),
    [],
  ))
    idx.push(...t);
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute(
    'normal',
    new T.Float32BufferAttribute(
      pos.map((e, i) => (i % 3 === 2 ? 1 : 0)),
      3,
    ),
  );
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
};
// one stave of a cask, bent, from its foot to where it broke off
const stave = (at, h, a0, a1, top, slant, seed) => {
  const round = [
      [0, 0, 0.5],
      [0.14, 0, 1],
      [0.86, 0, 1],
      [1, 0, 0.5],
      [1, 1, 0.42],
      [0, 1, 0.42],
      [0, 0, 0.5],
    ],
    n = round.length - 1;
  return skin(
    n,
    4,
    (u, v, i, j) => {
      const [f, inn, k] = round[i],
        w = Math.min(j, 3) / 3,
        end = top + slant * (f - 0.5) + (j > 2 ? 0.03 * Math.sin(f * 11 + seed) : 0),
        y = w * end,
        a = lerp(a0, a1, f),
        close = j === 4; // (the last row draws in to the middle of its thickness: the broken end)
      const r = at(clamp(y, 0, 1)) - (close ? 0.011 : inn * 0.022);
      return [
        Math.sin(a) * r,
        y * h + (close ? 0.012 : 0),
        Math.cos(a) * r,
        a * r + seed,
        y * h,
        k * (close ? 1.25 : 1),
      ];
    },
    { per: 0.5 },
  );
};
// a stave by itself, lying along z with its hollow side down, and an iron hoop lying on the ground
export const looseStave = (W, l, { seed = 1, k = 1 } = {}) =>
  W.put(
    'wood',
    skin(
      5,
      4,
      (u, v, i) => {
        const x = [-0.048, -0.04, 0.04, 0.048, 0.03][i] ?? -0.048,
          t = i === 4 || i === 5 ? 0 : i === 0 || i === 3 ? 0.012 : 0.022,
          bow = 0.05 * l * Math.sin(PI * v),
          jag = v === 1 ? 0.035 * Math.sin(x * 160 + seed) : 0;
        return [x * (0.82 + 0.18 * Math.sin(PI * v)), t + bow, (v - 0.5) * l + jag, x + seed * 0.7, v * l, t ? 1 : 0.5];
      },
      { per: 0.5 },
    ),
    { tint: 0x8f6c46, paint: shade(k) },
  );
export const looseHoop = (W, r = 0.36) =>
  W.put(
    'iron',
    turned(
      [
        [r, 0.002],
        [r + 0.006, 0.002],
        [r + 0.009, 0.04],
        [r, 0.002],
      ],
      18,
    ),
    { tint: IRON },
  );

// ---- a bale: goods pressed square and sewn up in sacking, corded across. Its long side lies along z; w, h, d are its own
const makeBale = (W, w, h, d, { tint = 0xc4a878, cords = 2, seed = 1, k = 1 } = {}) => {
  const nu = 12,
    at = [],
    rope = 0.014,
    ties = Array.from({ length: cords }, (_, i) => ((i + 0.5) / cords - 0.5) * d * (cords > 1 ? 1.12 : 1));
  for (const z of [-0.5, -0.5, -0.485, -0.44]) at.push([z * d, 0]);
  for (const t of ties) at.push([t - 0.07, 1], [t - 0.012, 2], [t + 0.012, 2], [t + 0.07, 1]);
  for (let i = 0; i + 1 < ties.length; i++) at.push([(ties[i] + ties[i + 1]) / 2, 1]);
  for (const z of [0.44, 0.485, 0.5, 0.5]) at.push([z * d, 0]);
  at.sort((a, b) => a[0] - b[0]);
  const last = at.length - 1,
    sec = (a, p) => Math.sign(a) * Math.abs(a) ** p,
    grow = (j) =>
      j === 0 || j === last ? 0.02 : j === 1 || j === last - 1 ? 0.8 : j === 2 || j === last - 2 ? 0.93 : 1;
  const place = (a, j) => {
    const [z, kind] = at[j],
      g = grow(j),
      pinch = kind === 2 ? 0.94 : kind === 1 ? 1.005 : 0.99,
      f = 1 + 0.035 * lumps(a / (PI * 2) + seed * 0.13, z * 0.6 + seed);
    return [
      sec(Math.sin(a), 0.42) * (w / 2) * g * pinch * f,
      h / 2 + sec(Math.cos(a), 0.42) * (h / 2) * g * pinch * (a > PI * 0.6 && a < PI * 1.4 ? 1 : f),
    ];
  };
  W.put(
    'hemp',
    skin(nu, last, (u, v, i, j) => {
      const a = u * PI * 2,
        [x, y] = place(a, j),
        z = at[j][0] * (1 + 0.02 * lumps(u + seed, 0.2)),
        g = grow(j),
        kind = at[j][1];
      return [
        x,
        y,
        -z,
        (a * (w + h)) / PI,
        z + (1 - g) * 0.3,
        k * (kind === 2 ? 0.62 : 1) * (0.7 + 0.3 * sm(0, h * 0.35, y)) * (g < 0.9 ? 0.86 : 1),
      ];
    }),
    { tint },
  );
  for (const t of ties) {
    const pts = Array.from({ length: 10 }, (_, i) => {
      const a = ((i + 0.5) / 10) * PI * 2;
      return V(sec(Math.sin(a), 0.42) * (w / 2) * 0.985, h / 2 + sec(Math.cos(a), 0.42) * (h / 2) * 0.985, -t);
    });
    for (let i = 0; i < 10; i++)
      W.put('hemp', pole(pts[i], pts[(i + 1) % 10], rope, rope, 4, false), { tint: 0x7d6640, paint: shade(k) });
  }
  W.put('hemp', knot(0.03), { at: [w * 0.12, h * 0.985, -ties[0]], tint: 0x7d6640 });
  return W;
};
export const bale = simply(
  (w, h, d) => [['hemp', new T.BoxGeometry(w * 0.95, h * 0.96, d * 0.97), { at: [0, h / 2, 0] }]],
  makeBale,
);
const knot = (r) => {
  const g = new T.IcosahedronGeometry(r, 0);
  g.scale(1.3, 0.7, 1);
  return g;
};

// ---- cloth. A bolt of it, rolled, lying along z: `loose`: how far it has run out over the ground to its side (toward -x)
const DYED = { indigo: 0x33456e, madder: 0x8e3a2c, weld: 0xb98a3a, green: 0x5a6b42 };
export const DYES = Object.values(DYED);
const makeBolt = (W, r, l, { tint = DYES[0], edge = 0xd8c8a0, loose = 0, seed = 1, k = 1, ground } = {}) => {
  const nu = 12,
    dye = new T.Color(tint),
    pale = new T.Color(edge),
    rows = [-0.5, -0.47, -0.44, -0.44, -0.16, 0.15, 0.44, 0.44, 0.47, 0.5],
    band = (j) => j < 3 || j > 6;
  const sec = (a, z) => {
    // (lying on the ground it is a little flat there, and where the cloth ends round it there is a step)
    const f = 1 + 0.03 * lumps(a / (PI * 2) + seed, z * 0.7 + seed),
      step = a > 4.4 ? 0.965 : 1,
      y = Math.cos(a) * r * f * step;
    return [Math.sin(a) * r * f * step, Math.max(y, -r * 0.88) + r * 0.88];
  };
  W.put(
    'hemp',
    skin(nu, rows.length - 1, (u, v, i, j) => {
      const a = u * PI * 2,
        z = rows[j] * l,
        [x, y] = sec(a, z);
      return [
        x,
        y,
        -z,
        a * r,
        z,
        k * (0.62 + 0.38 * sm(-0.1 * r, r, y)) * (a > 4.2 && a < 4.5 ? 0.7 : 1),
        band(j) ? pale : dye,
      ];
    }),
  );
  // its ends: the turns of it, one inside another
  for (const s of [-1, 1])
    W.put(
      'hemp',
      skin(nu, 4, (u, v, i, j) => {
        const a = u * PI * 2 * -s,
          f = 1 - v,
          [x, y] = sec(a < 0 ? a + PI * 2 : a, s * 0.5 * l);
        return [
          x * f,
          (y - r * 0.88) * f + r * 0.88,
          s * (l / 2 - (j % 2 ? 0.014 : 0) - v * 0.012),
          a * r * f,
          v * r,
          k * (j % 2 ? 0.45 : 0.95),
          dye,
        ];
      }),
    );
  if (loose) {
    // what has run out: over the ground, in ripples, its end turned under
    const n = 9;
    W.put(
      'hemp',
      skin(
        6,
        n,
        (u, v) => {
          const z = lerp(-0.485, 0.485, u) * l,
            x = -r * 0.55 - v * loose + 0.05 * Math.sin(u * 5 + seed) * v,
            g = ground ? ground(x, z) : 0,
            up =
              0.012 +
              0.05 *
                Math.max(0, Math.sin(v * 13 + 1.4 * Math.sin(u * 4 + seed))) *
                (0.5 + 0.5 * lumps(u * 0.7 + seed, v)) *
                sm(1, 0.8, v);
          return [
            x,
            g + up + (v < 0.12 ? (0.12 - v) * 0.6 : 0),
            z,
            v * loose,
            z,
            k * (0.72 + up * 6),
            u < 0.1 || u > 0.9 ? pale : dye,
          ];
        },
        { inside: 0.7 },
      ),
    );
  } else
    for (const z of [-0.27, 0.25])
      W.put('hemp', ring(r * 0.99, 0.009, { n: 12, m: 3 }), { at: [0, r * 0.93, z * l], tint: 0x6e5a3a });
  return W;
};
export const bolt = simply(
  (r, l) => [['hemp', new T.CylinderGeometry(r * 0.98, r * 0.98, l, 9), { at: [0, r * 0.9, 0], turn: [PI / 2, 0, 0] }]],
  makeBolt,
);
// a bed rolled up and strapped, lying along z
export const bedroll = (W, r, l, { tint = 0x6e5c44, band = 0xb8a67e, seed = 1 } = {}) =>
  bolt(W, r, l, { tint, edge: band, seed });
// a bed left as it was got out of: the mat, and the blanket thrown back off it. Its head is toward -z. `ground(x, z)`: how high the ground is there
export const leftBed = (W, { tint = 0x6e5c44, band = 0xb8a67e, mat = 0x8a6e48, seed = 1, ground = () => 0 } = {}) => {
  const wool = new T.Color(tint),
    pale = new T.Color(band),
    reed = new T.Color(mat),
    trim = new T.Color(mat).multiplyScalar(0.6);
  W.put(
    'hemp',
    skin(8, 10, (u, v, i, j) => {
      const x = (u - 0.5) * 0.75,
        z = (v - 0.5) * 1.75,
        curl = j === 0 ? 0.05 * sm(0.4, 1, u) : 0;
      return [
        x,
        ground(x, z) + 0.05 + 0.006 * Math.sin(v * 19 + u * 3) + curl,
        -z,
        x,
        z,
        0.86 + 0.14 * Math.sin(v * 50),
        i === 0 || i === 8 || j === 0 || j === 10 ? trim : reed,
      ];
    }),
  );
  // (heaped over to one side, in long folds that run in to where a hand threw it from)
  W.put(
    'hemp',
    skin(
      14,
      9,
      (u, v) => {
        const a = lerp(-0.5, 0.5, u),
          spread = 0.62 + 0.55 * v,
          x = 0.28 + a * spread * 0.95 + 0.14 * Math.sin(v * 3 + seed),
          z = lerp(-0.25, 0.92, v) + 0.12 * Math.sin(u * 5 + seed),
          fold = 0.5 + 0.5 * Math.sin(u * 21 + 2.2 * lumps(u * 0.6 + seed, v * 0.8) + v * 2),
          edge = Math.min(1, 5 * Math.min(u, 1 - u), 6 * Math.min(v, 1 - v)),
          up = 0.045 + edge * (0.055 + 0.13 * fold * sm(1.1, 0.1, v) + 0.03 * lumps(u + seed, v * 2));
        return [x, ground(x, -z) + up, -z, u * 1.3, v * 1.2, 0.6 + 0.42 * fold, v > 0.78 && v < 0.9 ? pale : wool];
      },
      { inside: 0.6 },
    ),
  );
  return W;
};

// ---- clay: a jar thrown on a wheel. `s`: it is 0.72 of that high. `lying`: it is on its side, its mouth toward +x
const POTS = [
  [0.001, 0.004],
  [0.15, 0],
  [0.165, 0.018],
  [0.215, 0.1],
  [0.262, 0.24],
  [0.266, 0.36],
  [0.236, 0.47],
  [0.2, 0.52],
  [0.206, 0.53],
  [0.16, 0.575],
  [0.108, 0.612],
  [0.096, 0.652],
  [0.118, 0.695],
  [0.146, 0.712],
  [0.15, 0.728],
  [0.13, 0.734],
  [0.1, 0.69],
  [0.08, 0.63],
  [0.001, 0.6],
];
// (`rough`: small, and never near by)
const makeJar = (W, s = 1, { tint = 0xa3694a, seed = 1, k = 1, lying = false, rough = false } = {}) => {
  const body = () => {
    const n = rough ? 8 : 12,
      rows = rough ? [1, 3, 4, 5, 7, 10, 11, 14, 16, 18] : POTS.map((_, j) => j),
      m = rows.length - 1;
    W.put(
      'stone',
      skin(n, m, (u, v, i, at) => {
        const j = rows[at],
          [r, y] = POTS[j],
          a = u * PI * 2,
          f = 1 + 0.012 * lumps(u + seed, y * 2);
        return [
          Math.sin(a) * r * s * f,
          y * s,
          Math.cos(a) * r * s * f,
          0.11,
          y * 0.3 + seed * 0.13,
          k * (j > 15 ? 0.22 : j === 7 ? 0.7 : 0.8 + 0.24 * sm(0, 0.3, y)),
        ];
      }),
      { tint, paint: (p, c) => c },
    );
    // two ears to lift it by
    for (const e of [-1, 1]) {
      const pts = [
        [0.205, 0.5],
        [0.262, 0.55],
        [0.255, 0.62],
        [0.19, 0.652],
        [0.1, 0.645],
      ].map(([a, b]) => V(e * a * s, b * s, 0));
      for (let i = 0; i < 4; i++)
        W.put('stone', pole(pts[i], pts[i + 1], 0.019 * s, 0.019 * s, rough ? 3 : 5, false), {
          tint,
          paint: shade(0.92 * k),
        });
    }
  };
  if (lying) W.at(-0.3 * s, 0.33 * s, 0, 0, body, 0, -PI / 2 - 0.22);
  else body();
  return W;
};
export const jar = simply(
  (s = 1, { lying } = {}) =>
    lying
      ? null
      : [
          [
            'stone',
            turned(
              [
                [0.001, 0],
                [0.2, 0.06],
                [0.262, 0.24],
                [0.255, 0.42],
                [0.1, 0.62],
                [0.14, 0.72],
                [0.001, 0.72],
              ].map(([r, y]) => [r * s, y * s]),
              8,
            ),
          ],
        ],
  makeJar,
);
// an iron pot, round, on three feet, with a handle over it; `lying`: on its side, its mouth toward +x
export const pot = (W, s = 1, { lying = false, handle = true, hung = false, tint = 0x3a3b40 } = {}) => {
  const body = () => {
    W.put(
      'iron',
      turned(
        [
          [0.001, 0.02],
          [0.12, 0.028],
          [0.21, 0.08],
          [0.255, 0.17],
          [0.25, 0.25],
          [0.215, 0.315],
          [0.24, 0.335],
          [0.246, 0.35],
          [0.222, 0.352],
          [0.2, 0.31],
          [0.225, 0.22],
          [0.18, 0.09],
          [0.001, 0.05],
        ].map(([a, b]) => [a * s, b * s]),
        16,
      ),
      { tint, paint: (p, c, n) => c.multiplyScalar(0.8 + 0.3 * n.y) },
    );
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094 + 0.5;
      W.put(
        'iron',
        pole(
          V(Math.sin(a) * 0.15 * s, 0.07 * s, Math.cos(a) * 0.15 * s),
          V(Math.sin(a) * 0.19 * s, -0.005, Math.cos(a) * 0.19 * s),
          0.022 * s,
          0.013 * s,
          5,
        ),
        { tint },
      );
    }
    for (const e of [-1, 1])
      W.put('iron', ring(0.024 * s, 0.008 * s, { n: 8, m: 4 }), {
        at: [e * 0.246 * s, 0.33 * s, 0],
        turn: [0, 0, 0],
        tint: STUD,
      });
    if (handle) {
      const g = new T.TorusGeometry(0.25 * s, 0.0085 * s, 4, 14, PI);
      W.put('iron', g, { at: [0, 0.33 * s, 0], turn: [hung ? 0 : lying ? 1.2 : 1.32, 0, 0], tint: STUD });
    }
  };
  if (lying) W.at(0, 0.24 * s, 0, 0, body, 0, -PI / 2 - 0.12);
  else body();
  return W;
};

// ---- stones as they are picked up, and what is made of them. `cobble(W, i, s, o)`: one about `s` from its middle to its side, sunk a little
const STONES = [];
const stoneOf = (i) => {
  i = ((i % 7) + 7) % 7;
  if (STONES[i]) return STONES[i];
  const q = rng(501 + i * 13),
    g = new T.IcosahedronGeometry(1, 1),
    p = g.attributes.position,
    v = V(0, 0, 0),
    cuts = Array.from({ length: 6 }, () => [
      V(q() * 2 - 1, (q() * 2 - 1) * 0.8, q() * 2 - 1).normalize(),
      0.62 + q() * 0.26,
    ]);
  for (let k = 0; k < p.count; k++) {
    v.fromBufferAttribute(p, k);
    v.multiplyScalar(1 + 0.12 * Math.sin(v.x * 3.1 + i) * Math.cos(v.z * 2.7 - i));
    for (const [n, d] of cuts) {
      const o = v.dot(n) - d;
      if (o > 0) v.addScaledVector(n, -o * 0.92);
    }
    p.setXYZ(k, v.x, v.y * 0.74, v.z * 0.88);
  }
  const c = toCreasedNormals(g, 0.5),
    uv = c.attributes.uv,
    P = c.attributes.position;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, P.getX(k) * 0.4 + i * 0.21, P.getY(k) * 0.4 + P.getZ(k) * 0.3);
  return (STONES[i] = c);
};
export const cobble = (W, i, s, { at = [0, 0, 0], ry = 0, tint = 0xa8967c, rx = 0, rz = 0, size, paint } = {}) =>
  W.put('stone', stoneOf(i), {
    at,
    turn: [rx, ry, rz],
    size: size || s,
    tint,
    paint: (p, c, n) => {
      c.multiplyScalar(0.9 + 0.12 * n.y);
      if (paint) paint(p, c, n);
    },
  });
// a length of a tree, its bark on, from a to b: `cut`: its two ends as the axe or the saw left them; `char`: burnt, more toward b (0 to 1)
export const billet = (
  W,
  a,
  b,
  r0,
  r1 = r0,
  { seed = 1, tint = 0x6e5640, wood = 0xc09a66, char = 0, n = 9, k = 1, stub = 0, caps = 3, rows = 0 } = {}, // (`n` round it, `rows` along it, `caps` rings to an end)
) => {
  const l = a.distanceTo(b),
    along = rows || Math.max(3, Math.min(7, Math.round(l / 0.28) + 2)),
    dir = b.clone().sub(a).normalize(),
    m = new T.Matrix4().compose(a, new T.Quaternion().setFromUnitVectors(V(0, 1, 0), dir), V(1, 1, 1)),
    q = rng(seed * 31 + 7),
    bend = (q() - 0.5) * 0.05 * l,
    skew = [0, 1].map(() => (q() < 0.5 ? -1 : 1) * (0.12 + 0.16 * q())), // (its ends are not cut square)
    round = (p, c, no) => c.multiplyScalar(lerp(0.62, 1.1, sm(-0.75, 0.7, no.y))), // (darker underneath: by a fire's light it is flat otherwise)
    black = new T.Color(0x17120f),
    ash = new T.Color(0x8c857c),
    burnt = (t) => (char ? sm(1 - char, 1 - char * 0.35, t) : 0),
    m2 = n + (n % 2);
  W.within(m, () => {
    const R = (u, v) =>
      lerp(r0, r1, v) *
      (1 + 0.09 * lumps(u + seed * 0.37, v * l * 0.5 + seed) + 0.045 * Math.cos(u * PI * 2 * 5 + seed));
    const tone = (u, v, i, j) => {
      const g = i % 2 ? 0.8 : 1.04;
      return g * k * (0.94 + 0.12 * lumps(u * 2 + seed, v * 2));
    };
    const c = new T.Color();
    W.put(
      'wood',
      skin(
        m2,
        along,
        (u, v, i, j) => {
          const an = u * PI * 2,
            r = R(u === 1 ? 0 : u, v) * (1 - 0.18 * burnt(v)),
            t = burnt(v);
          c.setHex(tint)
            .lerp(black, t)
            .lerp(ash, 0.5 * sm(0.75, 1, t) * sm(0.1, 0.6, lumps(u * 3 + seed, v * 5)));
          return [
            Math.sin(an) * r + bend * Math.sin(PI * v),
            v * l + (j === 0 || j === along ? skew[j ? 1 : 0] * Math.sin(an) * r : 0),
            Math.cos(an) * r,
            u * PI * 2 * r0 + seed * 0.3,
            v * l,
            tone(u === 1 ? 0 : u, v, i, j),
            c.clone(),
          ];
        },
        { per: 0.5 },
      ),
      { paint: round },
    );
    // its ends: bark, then the pale wood in rings, split from the middle
    for (const e of [0, 1]) {
      const t = burnt(e),
        rr = e ? r1 * (1 - 0.18 * t) : r0,
        light = new T.Color(wood).lerp(black, t),
        bark = new T.Color(tint).lerp(black, t);
      W.put(
        'wood',
        skin(
          m2,
          caps,
          (u, v, i, j) => {
            const an = u * PI * 2 * (e ? 1 : -1),
              f = [1, 0.84, 0.45, 0.001][j + (j ? 3 - caps : 0)],
              w = R(e ? (u === 1 ? 0 : u) : u === 1 || u === 0 ? 0 : 1 - u, e) / (e ? r1 : r0);
            return [
              Math.sin(an) * rr * f * w,
              e * l + (e ? 1 : -1) * 0.012 * (j ? 1 : 0) + skew[e] * Math.sin(an) * rr * f * w,
              Math.cos(an) * rr * f * w,
              Math.sin(an) * rr * f,
              Math.cos(an) * rr * f * 0.3,
              j === 0 ? 0.75 : j % 2 ? 1.06 : 0.86,
              j === 0 ? bark : light,
            ];
          },
          { per: 0.5 },
        ),
      );
    }
    if (stub)
      W.put('wood', pole(V(0, l * stub, r0 * 0.8), V(0.03, l * stub + 0.06, r0 * 1.55), r0 * 0.32, r0 * 0.26, 6), {
        tint,
        paint: shade(0.9 * k),
      });
  });
  return W;
};
// a place for a fire: a ring of stones, black on the side toward it, and `sticks` of wood burnt in from their ends toward its middle. `r`: how far out
// the stones are; `ground(x, z)`: how high the ground is there; `at`: [how far round, how big] each stone is; `cold`: it is out: grey ash, black ends
export const hearth = (
  W,
  r,
  at,
  { ground = () => 0, sticks = 5, long = 0.8, thick = 0.062, tint = 0xa8967c, cold = false, seed = 1 } = {},
) => {
  const soot = new T.Color(0x201a17),
    q = rng(seed * 17 + 3),
    Q = (a, b) => a + q() * (b - a);
  at.forEach(([a, s], i) => {
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r;
    cobble(W, i + seed, s, {
      at: [x, ground(x, z) + s * 0.42, z],
      ry: a + Q(-0.5, 0.5),
      rx: Q(-0.2, 0.2),
      tint,
      paint: (p, c, n) => {
        // (its middle is at 0 on the bench only if the bench was put there: asked of the way the face looks, that does not matter)
        const inward = -(n.x * Math.sin(a) + n.z * Math.cos(a));
        c.lerp(soot, 0.78 * sm(0.05, 0.8, inward) + 0.15);
      },
    });
  });
  for (let i = 0; i < sticks; i++) {
    const a = (i / sticks) * PI * 2 + 0.2 + Q(-0.12, 0.12),
      l = long * Q(0.86, 1.14),
      out = 0.1 + l,
      x = Math.sin(a),
      z = Math.cos(a),
      th = thick * Q(0.82, 1.15),
      rise = cold ? 0.03 : 0.2 + 0.03 * (i % 2);
    billet(
      W,
      V(x * out, ground(x * out, z * out) + th * 0.9 + (out > r - 0.05 ? 0.05 : 0), z * out),
      V(x * (cold ? 0.22 : 0.04), ground(0, 0) + rise, z * (cold ? 0.22 : 0.04)),
      th,
      th * 0.82,
      { seed: seed * 7 + i, char: cold ? 0.7 : 0.78, tint: 0x4c3a2b, wood: 0x8a6a44, n: 6, rows: 4, caps: 2 },
    );
  }
  if (cold)
    W.put(
      'stone',
      skin(12, 4, (u, v) => {
        const a = u * PI * 2,
          f = 1 - v,
          rr = (r - 0.08) * f * (1 + 0.12 * lumps(u === 1 ? 0 : u, 0.4)),
          x = Math.sin(a) * rr,
          z = Math.cos(a) * rr;
        return [
          x,
          ground(x, z) + 0.008 + 0.05 * (1 - f * f) + 0.012 * lumps(u * 3, v * 2),
          z,
          x,
          z,
          v < 0.3 ? 0.5 : 0.85 + 0.2 * lumps(u * 2 + 1, v),
        ];
      }),
      { tint: 0x8a837a },
    );
  return W;
};

// ---- wood and water. A trough of hewn boards on two sleepers, 2.2 long (x) and 0.7 across, its rim 0.48 up, a hand's breadth short of full
// (`base`: how high the ground is where it stands: the wet goes up it from there)
const makeTrough = (W, { seed = 1, tint = 0x86664a, dark = 0x5c4734, base = 0 } = {}) => {
  const q = rng(seed * 7 + 41),
    Q = (a, b) => a + q() * (b - a),
    // the wet has gone up the wood from inside and from the ground, and the rim is worn pale
    wet = (t, inn = 0) => {
      const k = Q(t - 0.1, t + 0.1);
      return (p, c, n) =>
        c.multiplyScalar(k * (inn ? 0.5 : 1) * (0.72 + 0.28 * sm(0.1, 0.34, p.y - base)) * (n.y > 0.7 ? 1.22 : 1));
    };
  for (const s of [-1, 1]) {
    for (const [i, y, h] of [
      [0, 0.21, 0.172],
      [1, 0.392, 0.176],
    ])
      W.put(
        'wood',
        plank(h, 2.2 + (i ? 0.06 : 0), 0.07, { rows: 5, seed: seed * 3 + s + i * 7, b: 0.014, wander: 0.006 }),
        {
          at: [1.1 + (i ? 0.03 : 0), y, s * 0.313],
          turn: ACROSS,
          tint,
          paint: wet(i ? 1.05 : 0.92),
        },
      );
    // the inner side of the board, wet
    W.put('wood', plank(0.33, 1.9, 0.012, { seed: seed + s, back: true }), {
      at: [0.95, 0.31, s * 0.272],
      turn: ACROSS,
      tint: dark,
      paint: wet(0.9, 1),
    });
    // the ends, let in, with a peg through each side of them
    W.put('wood', plank(0.31, 0.56, 0.06, { rows: 3, seed: seed * 5 + s, b: 0.012 }), {
      at: [s * 0.98, 0.305, -0.28],
      turn: EDGE,
      tint,
      paint: wet(0.96),
    });
    for (const e of [-1, 1])
      W.put('wood', plank(0.055, 0.08, 0.04, { seed: seed + e, b: 0.008 }), {
        at: [s * 0.98, 0.31, e * 0.35],
        turn: [e > 0 ? PI / 2 : -PI / 2, 0, 0],
        tint: 0xa07c54,
      });
    // the sleepers it stands on
    W.put('wood', plank(0.17, 0.86, 0.24, { seed: seed * 9 + s, b: 0.022 }), {
      at: [s * 0.72, 0.03, -0.43],
      turn: LONG,
      tint: dark,
      paint: shade(Q(0.85, 1.05)),
    });
    // an iron strap up each side
    for (const x of [-0.5, 0.5]) {
      W.put(
        'iron',
        cut(
          [
            [-0.022, 0.13],
            [0.022, 0.13],
            [0.022, 0.44],
            [0, 0.465],
            [-0.022, 0.44],
          ],
          0.008,
          0.003,
        ),
        { at: [x, 0, s * 0.348], turn: s > 0 ? undefined : [0, PI, 0], tint: 0x55504c },
      );
      for (const y of [0.2, 0.3, 0.41])
        W.put('iron', nail(0.012), { at: [x, y, s * 0.356], turn: s > 0 ? undefined : [0, PI, 0], tint: STUD });
    }
  }
  W.put('wood', plank(0.56, 1.94, 0.04, { seed: seed + 60 }), {
    at: [0.97, 0.15, 0],
    turn: [PI / 2, 0, PI / 2],
    tint: 0x3a2c1e,
  });
  W.at(0, 0.405, 0, 0, () => pool(W, 1.92, 0.53, seed));
  return W;
};
export const trough = simply(
  ({ base = 0 } = {}) => [['wood', new T.BoxGeometry(2.24, 0.36, 0.66), { at: [0, 0.29 + base, 0] }]],
  makeTrough,
);
// the top of water, lying at y = 0, w by d: dark, with the sky along its ripples
export const pool = (W, w, d, seed = 1, round = false) => {
  const nu = round ? 18 : 20,
    nv = round ? 6 : 7,
    far = new T.Color(0x14211f),
    sky = new T.Color(0x5f7c80),
    c = new T.Color();
  const g = skin(nu, nv, (u, v) => {
    const a = u * PI * 2,
      x = round ? Math.sin(a) * w * (1 - v) : (u - 0.5) * w,
      z = round ? Math.cos(a) * w * (1 - v) : (0.5 - v) * d,
      s = 0.5 + 0.5 * Math.sin(x * 7 + 2.2 * Math.sin(z * 9 + seed) + z * 5),
      edge = round ? sm(0, 0.12, v) : Math.min(sm(0, 0.12, u), sm(0, 0.12, 1 - u), sm(0, 0.2, v), sm(0, 0.2, 1 - v));
    c.copy(far).lerp(sky, 0.75 * s * s * edge);
    return [x, 0.004 * (s - 0.5), z, x, z, 0.45 + 0.55 * edge, c.clone()];
  });
  // (each ripple leans the light its own way)
  const N = g.attributes.normal,
    P = g.attributes.position;
  for (let i = 0; i < N.count; i++) {
    const x = P.getX(i),
      z = P.getZ(i),
      n = V(0.16 * Math.sin(x * 9 + z * 4 + seed), 1, 0.16 * Math.cos(z * 11 - x * 3)).normalize();
    N.setXYZ(i, n.x, n.y, n.z);
  }
  return W.put('water', g);
};
// a well: a round wall of cut stone under flat slabs, a windlass over it, and paving about it. Its wall is 1.35 out, and the top of it 1 up
const wellShade = () => [
  [
    'stone',
    turned(
      [
        [1.1, 0],
        [1.36, 0],
        [1.42, 0.99],
        [1.1, 0.99],
        [1.1, 0],
      ],
      18,
    ),
  ],
  ...[-1, 1].map((s) => ['wood', new T.BoxGeometry(0.14, 2.3, 0.12), { at: [s * 1.3, 1.2, 0] }]),
  ['wood', pole(V(-1.45, 2.2, 0), V(1.45, 2.2, 0), 0.055, 0.055, 6)],
  ['wood', pole(V(-0.6, 2.2, 0), V(0.6, 2.2, 0), 0.13, 0.13, 8)],
];
export const well = simply(wellShade, (W, { seed = 1, tint = 0xc4ae8a, paveTint = 0xb0a084 } = {}) => {
  const q = rng(seed * 43 + 1),
    Q = (a, b) => a + q() * (b - a);
  // three courses, each stone proud of the joints round it
  const n = 13;
  for (let c = 0; c < 3; c++)
    for (let i = 0; i < n; i++) {
      const y0 = [-0.12, 0.27, 0.55][c],
        y1 = [0.27, 0.55, 0.84][c],
        a0 = ((i + c * 0.5) / n) * PI * 2,
        a1 = a0 + (PI * 2) / n,
        R = 1.335 - c * 0.012 + Q(-0.012, 0.012),
        t = Q(0.84, 1.08),
        b = 0.02,
        pos = [],
        lit = [],
        put = (a, y, r, k) => {
          pos.push([Math.sin(a) * r, y, Math.cos(a) * r, a * 1.3, y, k]);
        };
      const da = b / R;
      // rows of points up it: the joint, the edge of its face, its face, its edge, the joint
      const ys = [y0, y0 + b, y1 - b, y1],
        as = [a0, a0 + da, (a0 + a1) / 2, a1 - da, a1];
      for (let j = 0; j < 4; j++)
        for (let e = 0; e < 5; e++)
          put(
            as[e],
            ys[j],
            j === 0 || j === 3 || e === 0 || e === 4 ? R - 0.028 : R,
            j === 0 || j === 3 || e === 0 || e === 4 ? 0.45 : 1,
          );
      lit.length = 0;
      W.put(
        'stone',
        skin(4, 3, (u, v, e, j) => pos[j * 5 + e]),
        { tint, paint: (p, col) => col.multiplyScalar(t * (0.78 + 0.22 * sm(0, 0.4, y0 + 0.2))) },
      );
    }
  // the inside, going down into the dark
  W.put(
    'stone',
    skin(18, 3, (u, v) => {
      const a = -u * PI * 2,
        y = [0.86, 0.6, 0.34, 0.2][Math.round(v * 3)];
      return [Math.sin(a) * 1.12, y, Math.cos(a) * 1.12, a, y, [0.8, 0.5, 0.3, 0.18][Math.round(v * 3)]];
    }),
    { tint },
  );
  // the slabs on it, no two of a length, their edges worn round by ropes and elbows
  let a = 0.1;
  const cuts = [];
  while (a < PI * 2 + 0.1 - 0.3) {
    const l = Math.min(Q(0.5, 0.82), PI * 2 + 0.1 - a);
    cuts.push([a, PI * 2 + 0.1 - (a + l) < 0.3 ? PI * 2 + 0.1 : a + l]);
    a = cuts[cuts.length - 1][1];
  }
  const sec = [
    [1.09, 0.84],
    [1.075, 0.88],
    [1.08, 0.965],
    [1.11, 0.995],
    [1.38, 1.0],
    [1.42, 0.965],
    [1.425, 0.88],
    [1.41, 0.84],
  ];
  cuts.forEach(([s0, s1], i) => {
    const t = Q(0.94, 1.16),
      dy = Q(-0.012, 0.012);
    W.put(
      'stone',
      skin(sec.length - 1, 5, (u, v, e, j) => {
        const an = [s0 + 0.012, s0 + 0.03, lerp(s0, s1, 0.35), lerp(s0, s1, 0.7), s1 - 0.03, s1 - 0.012][j],
          [r, y] = sec[e],
          end = j === 0 || j === 5 ? 0.018 : 0,
          mid = 1.25;
        return [
          Math.sin(an) * (r + (r < mid ? end : -end)),
          (y > 0.9 ? y - end : y) + dy,
          Math.cos(an) * (r + (r < mid ? end : -end)),
          r + y,
          an * 1.25 + i,
          end ? 0.6 : 1,
        ];
      }),
      { tint, paint: (p, c, nn) => c.multiplyScalar(t * (nn.y < -0.2 ? 0.55 : 1)) },
    );
  });
  // the paving: flags of all sizes, sunk and tilted, sand between them
  let f = 0;
  for (let i = 0; f < PI * 2 - 0.2; i++) {
    const l = Math.min(Q(0.42, 0.66), PI * 2 - f),
      r1 = Q(1.72, 1.95),
      m = 0.018,
      pts = [
        [f + m, 1.3],
        [f + l - m, 1.3],
        [f + l - m * 0.8, r1 * Q(0.94, 1)],
        [f + l * 0.5, r1 * Q(1, 1.03)],
        [f + m * 0.8, r1 * Q(0.94, 1)],
      ].map(([b, r]) => [Math.sin(b) * r, Math.cos(b) * r]);
    W.put('stone', cut(area(pts) < 0 ? pts.reverse() : pts, 0.16, 0.016, 0.5), {
      at: [0, -0.05 + Q(-0.012, 0.012), 0],
      turn: [-PI / 2 + Q(-0.012, 0.012), Q(-0.012, 0.012), 0],
      size: [1, -1, 1],
      tint: paveTint,
      paint: shade(Q(0.82, 1.08)),
    });
    f += l;
  }
  // the windlass: two posts with a fork to them, the drum with its rope, a crank
  for (const s of [-1, 1]) {
    W.put('wood', plank(0.15, 2.16, 0.13, { rows: 5, seed: seed + s, b: 0.02, wander: 0.01 }), {
      at: [s * 1.3, 0.06, 0],
      tint: 0x7a5b3f,
      paint: shade(Q(0.88, 1.05)),
    });
    for (const e of [-1, 1])
      W.put('wood', plank(0.13, 0.24, 0.045, { seed: seed + s + e * 3, b: 0.01 }), {
        at: [s * 1.3, 2.16, e * 0.075],
        turn: [e * -0.12, 0, 0],
        tint: 0x7a5b3f,
        paint: shade(0.95),
      });
    W.put('wood', pole(V(s * 1.3, 0.95, 0), V(s * 1.3, 0.14, 0.62), 0.045, 0.05, 6), { tint: 0x64492f });
    W.put(
      'iron',
      arc(
        [
          [0.075, 0.07],
          [0.083, 0.07],
          [0.083, -0.07],
          [0.075, -0.07],
        ],
        0,
        PI * 2,
        8,
      ),
      { at: [s * 1.3, 2.2, 0], turn: [0, PI / 2, 0], tint: IRON },
    );
  }
  W.put('wood', pole(V(-1.45, 2.2, 0), V(1.45, 2.2, 0), 0.055, 0.055, 8), { tint: 0x64492f });
  W.put('wood', pole(V(-0.62, 2.2, 0), V(0.62, 2.2, 0), 0.115, 0.115, 10), { tint: 0x8a6a48, paint: shade(0.9) });
  // (the rope on it, turn by turn)
  const turns = [[0.112, -0.2]];
  for (let i = 0; i < 9; i++) turns.push([0.143, -0.17 + i * 0.037], [0.127, -0.1515 + i * 0.037]);
  turns.push([0.112, 0.17]);
  W.put('hemp', turned(turns, 10), { at: [0, 2.2, 0], turn: [0, 0, -PI / 2], tint: 0xa88f60 });
  W.put('iron', pole(V(-1.45, 2.2, 0), V(-1.55, 2.2, 0), 0.02, 0.02, 6), { tint: IRON });
  W.put('iron', pole(V(-1.55, 2.22, 0), V(-1.55, 1.88, 0.12), 0.019, 0.017, 6), { tint: IRON });
  W.put('wood', pole(V(-1.54, 1.89, 0.116), V(-1.74, 1.89, 0.116), 0.026, 0.022, 7), { tint: 0x9a7650 });
  // its rope, and the bucket at the end of it
  W.put('hemp', pole(V(0.13, 2.2, 0), V(0, 1.24, 0), 0.014, 0.014, 5), { tint: 0xa88f60 });
  W.at(0, 0.76, 0, 0.5, () => bucket(W, { seed: seed + 5 }));
  return W;
});
const area = (poly) =>
  poly.reduce((s, p, i) => {
    const r = poly[(i + 1) % poly.length];
    return s + (p[0] * r[1] - r[0] * p[1]) / 2;
  }, 0);
// one with a roof to it, a yard's: a little smaller than the other, its water a hand's span down, its crank toward +x
const makeWellHouse = (W, { seed = 1, tint = 0xc9b48e, paveTint = 0xb0a084 } = {}) => {
  const k = 0.87,
    q = rng(seed * 59 + 7),
    Q = (a, b) => a + q() * (b - a);
  W.within(new T.Matrix4().makeRotationY(PI).scale(V(k, k, k)), () => {
    well(W, { seed, tint, paveTint });
    W.at(0, 0.66, 0, 0, () => pool(W, 1.13, 0, seed, true));
  });
  // the roof: its two posts go on up to a ridge, with a brace to each side, and boards are laid down from that, one over the edge of the next
  const top = 2.98,
    half = 0.82,
    foot = 2.42,
    long = 2.75;
  W.put('wood', pole(V(-long / 2, top - 0.03, 0), V(long / 2, top - 0.03, 0), 0.05, 0.05, 7), { tint: 0x64492f });
  for (const s of [-1, 1]) {
    W.put('wood', plank(0.11, 0.95, 0.1, { rows: 3, seed: seed + s, b: 0.014 }), {
      at: [s * 1.13, 2.0, 0],
      tint: 0x7a5b3f,
    });
    for (const e of [-1, 1]) {
      W.put('wood', pole(V(s * 1.13, top - 0.06, 0), V(s * 1.13, foot - 0.04, e * half * 0.98), 0.034, 0.03, 6), {
        tint: 0x64492f,
      });
      W.put('wood', pole(V(s * 1.13, 2.1, 0), V(s * 1.13, 2.56, e * half * 0.62), 0.026, 0.026, 6), {
        tint: 0x64492f,
      });
    }
  }
  const run = Math.hypot(half, top - foot),
    tip = Math.atan2(top - foot, half),
    n = 6;
  for (const e of [-1, 1])
    for (let i = 0; i < n; i++) {
      const s = ((i + 0.5) / n) * run;
      W.within(
        new T.Matrix4()
          .makeRotationFromEuler(new T.Euler(e * tip, 0, 0))
          .setPosition(0, top + 0.012 - Math.sin(tip) * s, e * Math.cos(tip) * s),
        () =>
          W.put(
            'wood',
            plank(run / n + 0.045, long + Q(-0.06, 0.06), 0.026, {
              rows: 4,
              seed: seed * 7 + i + e * 11,
              b: 0.006,
              wander: 0.01,
            }),
            {
              at: [long / 2, 0.018, 0],
              turn: [PI / 2 + e * -0.13, 0, PI / 2],
              tint: 0x8a6c4c,
              paint: shade(Q(0.72, 1.02)),
            },
          ),
      );
    }
  W.put('wood', plank(0.16, long + 0.04, 0.03, { rows: 4, seed: seed + 40, b: 0.008, wander: 0.01 }), {
    at: [long / 2 + 0.02, top + 0.05, 0],
    turn: [PI / 2, 0, PI / 2],
    tint: 0x7a5b3f,
  });
  return W;
};
export const wellHouse = simply(
  () => [
    ...wellShade().map(([s, g, o = {}]) => [s, g, { ...o, at: (o.at || [0, 0, 0]).map((v) => v * 0.87), size: 0.87 }]),
    // its roof, and what holds that up
    ...[-1, 1].map((e) => [
      'wood',
      new T.BoxGeometry(2.75, 0.03, 0.99),
      { at: [0, 2.71, e * 0.41], turn: [e * 0.6, 0, 0] },
    ]),
    ...[-1, 1].map((s) => ['wood', new T.BoxGeometry(0.1, 0.95, 0.1), { at: [s * 1.13, 2.47, 0] }]),
  ],
  makeWellHouse,
);
const makeBucket = (W, { r = 0.15, h = 0.3, seed = 1, water = false, down = false } = {}) => {
  const n = 9;
  W.put(
    'wood',
    skin(
      n * 3,
      2,
      (u, v, i) => {
        const e = i % 3,
          a = ((Math.floor(i / 3) + [0, 0.14, 0.86][e]) / n) * PI * 2,
          rr = lerp(r * 0.82, r * 1.1, v) - (e ? 0 : 0.004);
        return [
          Math.sin(a) * rr,
          v * h,
          Math.cos(a) * rr,
          a * r,
          v * h * 0.6,
          e ? 0.88 + 0.2 * Math.sin(Math.floor(i / 3) * 2.7 + seed) : 0.4,
        ];
      },
      { inside: 0.45, per: 0.5 },
    ),
    { tint: 0x8a6a48 },
  );
  W.put('wood', new T.CircleGeometry(r * 0.9, n), { at: [0, h * 0.18, 0], turn: [-PI / 2, 0, 0], tint: 0x3a2c1e });
  for (const v of [0.18, 0.8]) {
    const a = lerp(r * 0.82, r * 1.1, v - 0.05),
      b = lerp(r * 0.82, r * 1.1, v + 0.05);
    W.put(
      'iron',
      turned(
        [
          [a, (v - 0.05) * h],
          [a + 0.005, (v - 0.05) * h],
          [b + 0.005, (v + 0.05) * h],
          [b, (v + 0.05) * h],
        ],
        12,
      ),
      { tint: IRON },
    );
  }
  const g = new T.TorusGeometry(r * 1.1, 0.0075, 4, 14, PI);
  g.scale(1, 1.25, 1);
  W.put('iron', g, { at: [0, h * 0.94, 0], turn: down ? [1.72, 0, 0] : undefined, tint: STUD }); // (`down`: nobody holds it, and it has dropped to one side)
  if (water) W.at(0, h * 0.82, 0, 0, () => pool(W, r * 1.02, 0, seed, true));
  return W;
};
export const bucket = simply(
  ({ r = 0.15, h = 0.3 } = {}) => [['wood', new T.CylinderGeometry(r * 1.08, r * 0.82, h, 8), { at: [0, h / 2, 0] }]],
  makeBucket,
);

// ---- a yoke for two, thrown down: the beam with its two hollows and the bows that went round their necks. It lies along x
export const yoke = (W, { seed = 1 } = {}) => {
  const q = rng(seed * 5 + 77),
    tint = 0x84643f,
    // along it: [where, how thick there]
    rows = [-1, -1, -0.97, -0.84, -0.66, -0.55, -0.44, -0.27, -0.13, 0, 0.13, 0.27, 0.44, 0.55, 0.66, 0.84, 0.97, 1, 1];
  W.put(
    'wood',
    skin(
      8,
      rows.length - 1,
      (u, v, i, j) => {
        const t = rows[j],
          hollow = Math.exp(-(((Math.abs(t) - 0.55) / 0.2) ** 2)),
          end = j === 0 || j === rows.length - 1 ? 0.01 : Math.abs(t) === 1 ? 0.86 : 1,
          a = (u + 1 / 16) * PI * 2,
          ry = (0.066 + 0.03 * Math.exp(-((t / 0.2) ** 2)) - 0.01 * hollow) * end,
          rz = (0.06 + 0.012 * hollow) * end;
        return [
          -t * 0.96,
          0.075 + 0.055 * hollow + Math.cos(a) * ry,
          Math.sin(a) * rz,
          a * 0.06,
          -t,
          (0.72 + 0.36 * sm(-1, 1, Math.cos(a))) * (end < 0.5 ? 0.8 : 1),
        ];
      },
      { per: 0.5 },
    ),
    { tint },
  );
  W.put('iron', ring(0.05, 0.012, { n: 12, m: 5 }), { at: [0, 0.055, 0.1], turn: [1.2, 0, 0], tint: IRON });
  W.put(
    'iron',
    arc(
      [
        [0.105, 0.03],
        [0.112, 0.03],
        [0.112, -0.03],
        [0.105, -0.03],
      ],
      0,
      PI * 2,
      10,
    ),
    { at: [0, 0.075, 0], turn: [0, PI / 2, 0], size: [0.62, 0.93, 1], tint: IRON },
  );
  // the bows: bent ash, one still in its holes and lying over, one out of them
  for (const s of [-1, 1]) {
    const g = new T.TorusGeometry(0.15, 0.017, 5, 12, PI),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.06) p.setY(i, p.getY(i) + 0.17 * sm(0.0, 0.1, p.getY(i)));
    g.computeVertexNormals();
    W.put('wood', g, {
      at: [s * 0.55, 0.05 + (s > 0 ? 0.03 : 0), s > 0 ? 0.06 : 0.34 + q() * 0.1],
      turn: [PI / 2 - 0.06, 0, s > 0 ? 0.1 : 0.7],
      tint: 0xa98553,
    });
  }
  return W;
};
// a strap of leather lying along the ground through these points
export const strap = (W, pts, { w = 0.04, tint = 0x5a3a26 } = {}) => {
  const n = pts.length - 1;
  return W.put(
    'hemp',
    skin(3, n, (u, v, i, j) => {
      const p = pts[j],
        a = pts[Math.max(0, j - 1)],
        b = pts[Math.min(n, j + 1)],
        l = Math.hypot(b.x - a.x, b.z - a.z) || 1,
        s = (u - 0.5) * w,
        up = i === 1 || i === 2 ? 0.008 : 0;
      return [
        p.x + ((b.z - a.z) / l) * -s,
        p.y + up,
        p.z + ((b.x - a.x) / l) * s,
        s,
        j * 0.2,
        i === 1 || i === 2 ? 1 : 0.6,
      ];
    }),
    { tint },
  );
};

// a skin of water: a goat's, sewn up, hanging by its neck. `s`: about how far out its side is; it hangs down to y = 0, and is 2.6 of that high
export const skinBag = (W, s, { tint = 0x6e4c30, seed = 1 } = {}) => {
  const rows = [
    [0.001, 0],
    [0.4, 0.05],
    [0.8, 0.4],
    [0.98, 0.95],
    [0.84, 1.5],
    [0.5, 1.95],
    [0.24, 2.2],
    [0.16, 2.35],
    [0.26, 2.52],
    [0.2, 2.62],
  ];
  W.put(
    'hemp',
    skin(12, rows.length - 1, (u, v, i, j) => {
      const [r, y] = rows[j],
        a = u * PI * 2,
        up = sm(1.4, 2.3, y),
        f = 1 + 0.07 * lumps(u + seed, y * 0.3) + (i % 2 ? 1 : -1) * 0.12 * up;
      return [
        Math.sin(a) * r * s * f,
        y * s,
        Math.cos(a) * r * s * f * 0.74,
        0.1 + u * 0.05,
        y * 0.05,
        (0.72 + 0.34 * sm(0.1, 1.2, y)) * (i % 2 ? 1 : 1 - 0.3 * up),
      ];
    }),
    { tint },
  );
  W.put('hemp', ring(s * 0.17, 0.011, { n: 9, m: 4 }), { at: [0, s * 2.36, 0], turn: [PI / 2, 0, 0], tint: 0x8a7250 });
  // the stumps of its legs, tied off
  for (const [a, y] of [
    [0.9, 0.55],
    [-1.1, 1.5],
    [2.4, 1.4],
  ])
    W.put(
      'hemp',
      pole(
        V(Math.sin(a) * s * 0.8, y * s, Math.cos(a) * s * 0.6),
        V(Math.sin(a) * s * 1.18, (y - 0.12) * s, Math.cos(a) * s * 0.88),
        s * 0.19,
        s * 0.1,
        6,
      ),
      { tint, paint: shade(0.85) },
    );
  return W;
};

export { chest, sack };
