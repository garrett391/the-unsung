import * as T from 'three';
import { PI, lerp } from '../core/util.js';
import { keep } from './head.js';
import { sheet } from './headwear.js';
import { sm, spline } from './wraps.js';

// What is worn across a chest and lies on it: straps, a sash, the front of a tabard (Dec 2026, the graphics audit: they were flat boards
// laid against it, which ended in the air above the shoulder in every close shot of a soldier).
//
// `CHEST`: the outside of what is under them, by height over the chest's joint: [how far out, how high], and how deep it is for its width.
const CHEST = {
  plate: {
    deep: 0.8,
    at: [
      [0.235, -0.2],
      [0.224, -0.02], // (over the tabard at the waist)
      [0.219, 0.06],
      [0.262, 0.17],
      [0.288, 0.27],
      [0.268, 0.335],
      [0.21, 0.366],
      [0.118, 0.422],
      [0, 0.424],
    ],
  },
  cloth: {
    deep: 0.78,
    at: [
      [0.2, -0.2],
      [0.19, 0],
      [0.196, 0.07],
      [0.222, 0.19],
      [0.238, 0.275],
      [0.216, 0.335],
      [0.152, 0.378],
      [0.085, 0.41],
      [0, 0.412],
    ],
  },
  // (over the joint of the spine: the waist, under the edge of the breastplate)
  waist: {
    deep: 0.8,
    at: [
      [0.216, -0.3],
      [0.215, -0.1],
      [0.215, 0.1],
      [0.217, 0.3],
    ],
  },
  jack: {
    deep: 0.8,
    at: [
      [0.216, -0.2],
      [0.208, -0.01],
      [0.214, 0.07],
      [0.239, 0.19],
      [0.254, 0.275],
      [0.234, 0.335],
      [0.174, 0.368],
      [0.085, 0.41],
      [0, 0.412],
    ],
  },
};
for (const c of Object.values(CHEST))
  c.at = new T.SplineCurve(c.at.map(([a, b]) => new T.Vector2(a, b))).getPoints(80).map((p) => [p.x, p.y]); // (as they are turned)
const out = (at, y) => {
  if (y <= at[0][1]) return at[0][0];
  for (let i = 1; i < at.length; i++)
    if (y < at[i][1]) return lerp(at[i - 1][0], at[i][0], (y - at[i - 1][1]) / (at[i][1] - at[i - 1][1]));
  return -1;
};
// how far out from (x, y) in the middle of him, going by `e`, it is
const reach = ({ at, deep }, slim, x, y, e) => {
  let lo = 0,
    hi = 0.6;
  for (let i = 0; i < 18; i++) {
    const m = (lo + hi) / 2;
    if (Math.hypot((x + e[0] * m) / slim, (e[2] * m) / deep) < out(at, y + e[1] * m)) lo = m;
    else hi = m;
  }
  return lo;
};
// (A by B squares: each point's place, where it is on the painting, and how light)
const grid = (A, B, f) => {
  const pos = [],
    uv = [],
    tint = [],
    ix = [];
  for (let i = 0; i <= A; i++)
    for (let j = 0; j <= B; j++) {
      const [p, q, light = 1] = f(i / A, j / B, j);
      pos.push(...p);
      uv.push(...q);
      tint.push(0, 0, 0, Math.round(light * 200));
      if (!i || !j) continue;
      const c = i * (B + 1) + j,
        b = c - B - 1;
      ix.push(b - 1, c - 1, c, b - 1, c, b);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('aTint', new T.Uint8BufferAttribute(tint, 4));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
};
// A strap all the way round him, over one shoulder and under the other arm: `w` wide, `t` thick, lying `off` from what is under it.
// `lean`: the angle it goes at (over his right shoulder and down to his left hip; below nothing, the other way). `slim`: how much
// narrower he is than most. `low`: only the lower half of it, where a mantle covers the rest.
export const sling = (on, w, t, lean, off = 0.002, slim = 1, low = false) =>
  keep(`sling ${on} ${w} ${t} ${lean} ${off} ${slim} ${low}`, () => {
    const s = Math.sin(lean),
      c = Math.cos(lean),
      // (across it: its two edges, and the flat between them)
      flat = [
        [-0.5, 0],
        [-0.42, 1],
        [0, 1.12],
        [0.42, 1],
        [0.5, 0],
      ];
    const cut = (A, L) => {
      const g = grid(A, L.length - 1, (u, _, j) => {
        const a = low ? lerp(PI * 0.44, PI * 1.56, u) : u * PI * 2,
          [k, h] = L[j],
          x0 = 0.01 + c * k * w,
          y0 = 0.17 + s * k * w,
          e = [-s * Math.cos(a), c * Math.cos(a), Math.sin(a)];
        const r = reach(CHEST[on], slim, x0, y0, e) + off + h * t;
        return [
          [x0 + e[0] * r, y0 + e[1] * r, e[2] * r],
          [k * w * 5, u * 7],
        ];
      });
      // (its two ends meet: one shading over the join)
      if (low) return g;
      const n = g.attributes.normal,
        W = L.length,
        v = new T.Vector3();
      for (let j = 0; j < W; j++) {
        v.fromBufferAttribute(n, j)
          .add(new T.Vector3().fromBufferAttribute(n, A * W + j))
          .normalize();
        n.setXYZ(j, v.x, v.y, v.z);
        n.setXYZ(A * W + j, v.x, v.y, v.z);
      }
      return g;
    };
    const g = cut(36, flat);
    g.userData.rough = cut(14, [flat[0], flat[2], flat[4]]);
    return g;
  });
// A buckle: a bent bar, square with its corners rounded, and the tongue across it. Flat on (x, y), a strap going through it up and down.
export const buckle = () =>
  sheet('buckle', [28, 6], [10, 3], (u, v) => {
    const turns = u < 0.8,
      a = turns ? (u / 0.8) * PI * 2 : 0,
      q = -v * PI * 2,
      r = turns ? 0.0052 : 0.0042,
      sq = (x) => Math.sign(x) * Math.pow(Math.abs(x), 0.45),
      w = 0.0345 + r * Math.cos(q),
      h = 0.027 + r * Math.cos(q);
    // (the tongue is the last of it: from the bar on one side to the other)
    return turns
      ? {
          at: [sq(Math.cos(a)) * w, sq(Math.sin(a)) * h, r * Math.sin(q)],
          uv: [u, v],
          c: lerp(0.6, 1.1, 0.5 - 0.5 * Math.sin(q)),
        }
      : {
          at: [Math.cos(q) * r, lerp(0.027, -0.03, (u - 0.8) / 0.2), 0.004 + r * Math.sin(q)],
          uv: [u, v],
          c: 0.95,
        };
  });
// Cloth laid down the front of it (`back`: or his back), `w` wide, from `y0` up to `y1`; its painting once over it. `most`: how much of
// its length is made, from the foot.
export const laid = (on, w, y0, y1, back = false, off = 0.006, slim = 1, most = 1) =>
  keep(`laid ${on} ${w} ${y0} ${y1} ${back} ${off} ${slim} ${most}`, () => {
    const { at, deep } = CHEST[on],
      far = (x, y) => deep * Math.sqrt(Math.max(0.0001, out(at, y) ** 2 - (x / slim) ** 2)),
      // (how high each part of its length comes, measured along the chest)
      N = 60,
      len = [0];
    for (let i = 1; i <= N; i++) {
      const [a, b] = [lerp(y0, y1, (i - 1) / N), lerp(y0, y1, i / N)];
      len.push(len[i - 1] + Math.hypot(b - a, far(0, b) - far(0, a)));
    }
    const high = (v) => {
      const l = v * len[N];
      let i = 1;
      while (i < N && len[i] < l) i++;
      return lerp(y0, y1, (i - 1 + (l - len[i - 1]) / (len[i] - len[i - 1])) / N);
    };
    const cut = (A, B) =>
      grid(A, B, (u, v1) => {
        const x = (u - 0.5) * w,
          v = v1 * most,
          y = high(v),
          z = far(x, y) + off;
        return [back ? [-x, y, -z] : [x, y, z], [u, v], lerp(1, 0.6, sm(0.8, 0.97, v))]; // (in the shade of the collar at the top)
      });
    const g = cut(8, 11);
    g.userData.rough = cut(3, 4);
    return g;
  });
// The end of a scarf, hanging down it from under the roll of it: `x` to one side at the top and `x1` at the foot, `w` wide there, from `y1`
// down to `y0`, in soft folds, clear of any strap.
export const tail = (on, x, x1, w, y0, y1, back = false, off = 0.02) =>
  keep(`tail ${on} ${x} ${x1} ${w} ${y0} ${y1} ${back} ${off}`, () => {
    const { at, deep } = CHEST[on],
      cut = (A, B) =>
        grid(A, B, (u, v) => {
          const y = lerp(y0, y1, v),
            k = u * 2 - 1,
            wide = lerp(w, w * 0.74, v),
            px = lerp(x1, x, v) + (k * wide) / 2,
            // (over the fullest of the chest it hangs, and does not follow it in again)
            r = Math.max(out(at, y), y < 0.27 ? out(at, 0.27) * lerp(0.94, 1, v) : 0),
            fold = 0.006 * Math.cos(k * 4.2 + 0.5) * lerp(1, 0.5, v) - 0.004 * k * k,
            z = deep * Math.sqrt(Math.max(0.0001, r * r - px * px)) + off + fold;
          return [back ? [-px, y, -z] : [px, y, z], [(px - x) * 5, y * 5]];
        });
    const g = cut(8, 7);
    g.userData.rough = cut(2, 3);
    return g;
  });
// A rope coiled and worn across him, over his left shoulder and down under his right arm, and what binds it together at the shoulder.
// Each turn of it: how far across from the middle, how high on the others, how thick, and how low it hangs.
const TURNS = [
    [-0.036, 0, 0.0135, 0.034],
    [-0.012, 0.002, 0.0135, 0.04],
    [0.013, 0, 0.0135, 0.037],
    [0.037, 0.001, 0.0135, 0.031],
    [-0.024, 0.0215, 0.0125, 0.046],
    [0.001, 0.022, 0.0125, 0.041],
    [0.026, 0.0205, 0.0125, 0.05],
  ],
  OVER = -0.6;
const roped = (on, slim, a, k, h) => {
  const s = Math.sin(OVER),
    c = Math.cos(OVER),
    x = 0.01 + c * k,
    y = 0.17 + s * k,
    e = [-s * Math.cos(a), c * Math.cos(a), Math.sin(a)],
    r = reach(CHEST[on], slim, x, y, e) + 0.01 + h;
  return [x + e[0] * r, y + e[1] * r, e[2] * r, e];
};
export const coil = (on, n, slim = 1) =>
  sheet(`coil ${on} ${n} ${slim}`, [40, 6], [12, 3], (u, v) => {
    const a = u * PI * 2,
      q = -v * PI * 2,
      [k, h, r, low] = TURNS[n],
      hang = low * sm(-0.1, 1, -Math.cos(a)),
      [x, y, z, e] = roped(
        on,
        slim,
        a,
        k + 0.0016 * Math.sin(a * 2 + n * 1.7),
        h + r + hang + 0.0016 * Math.sin(a * 3 + n * 2.1) + r * Math.cos(q),
      ),
      w = r * Math.sin(q);
    return {
      at: [x + Math.cos(OVER) * w, y + Math.sin(OVER) * w, z],
      uv: [u * 11 + v * 0.5, u * 11 - v * 0.5], // (the lay of it goes round as it goes along)
      c: lerp(0.5, 1.12, sm(-0.9, 0.7, Math.cos(q))) * lerp(0.82, 1, e[2] * 0.5 + 0.5),
    };
  });
export const coilTie = (on, slim = 1) =>
  sheet(`coil tie ${on} ${slim}`, [6, 10], [2, 5], (u, v) => {
    const a = lerp(0.36, 0.62, u),
      q = -v * PI * 2,
      sq = (x) => Math.sign(x) * Math.pow(Math.abs(x), 0.7),
      rim = u === 0 || u === 1 ? 0.9 : 1,
      [x, y, z] = roped(on, slim, a, 0, 0.0225 + 0.026 * rim * sq(Math.cos(q))),
      w = 0.055 * rim * sq(Math.sin(q));
    return { at: [x + Math.cos(OVER) * w, y + Math.sin(OVER) * w, z], uv: [u * 0.6, v * 2], c: rim < 1 ? 0.6 : 1 };
  });
// A cloth wound twice and more round the neck, bunched and soft: the turns of it climb as they go round, with a groove between one and the
// next, and it sags in front, under the chin.
const [windR, windY] = [
  [0, 0.118, 0.325],
  [0.1, 0.166, 0.333],
  [0.26, 0.189, 0.36],
  [0.46, 0.186, 0.395],
  [0.66, 0.16, 0.43],
  [0.82, 0.122, 0.45],
  [0.92, 0.09, 0.452],
  [1, 0.04, 0.418], // (in as far as the neck)
]
  .reduce(([r, y], [v, a, b]) => [r.push([v, a]) && r, y.push([v, b]) && y], [[], []])
  .map((c) => spline(c));
export const neckcloth = () =>
  sheet('neckcloth', [56, 16], [16, 4], (u, v) => {
    const a = (u - 0.5) * PI * 2,
      way = v * 2.2 + u + 0.2 * Math.sin(a + 0.8) + 0.05 * Math.sin(a * 3), // (which turn of it this is)
      turn = Math.pow(Math.abs(Math.sin(PI * way)), 0.5),
      full = Math.pow(Math.sin(PI * Math.min(1, v * 1.02)), 0.6),
      crease = Math.cos(a * 5 + way * PI * 4 + 1.6 * Math.sin(a * 2 + 1)) + 0.45 * Math.cos(a * 13 - way * PI * 2),
      front = Math.max(0, Math.cos(a)),
      r =
        windR(v) * (1 + 0.05 * Math.exp(-(((a + 0.45) / 0.6) ** 2))) + full * (0.03 * (turn - 0.74) + 0.0026 * crease);
    return {
      at: [
        Math.sin(a) * r,
        windY(v) -
          0.022 * Math.pow(front, 1.4) * sm(0.2, 0.75, v) -
          0.008 * front * sm(0.5, 0, v) +
          0.012 * sm(0.4, -1, Math.cos(a)) * sm(0.3, 0.8, v),
        Math.cos(a) * r * 0.94 + 0.012,
      ],
      uv: [u * 7, v * 2.2],
      c: lerp(0.46, 1.06, turn) * lerp(1, 0.95 + 0.05 * crease, full) * lerp(0.6, 1, sm(1, 0.84, v)),
    };
  });
