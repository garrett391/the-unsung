import * as T from 'three';
import { PI, clamp, lerp } from '../core/util.js';
import { ON } from '../gfx/figure.js';
import { OFF } from './form.js';
import { bent, HU, HV, keep, shapeOf } from './head.js';
import { ring, scalp, scalpOf } from './skull.js';
import { sm, spline } from './wraps.js';

// What a bare face wears on its head (Dec 2026, the graphics audit), cut to the new heads (skull.js): the line's helm, an iron kettle hat
// over a quilted hood, a head-cloth held by a cord, a woman's shawl, a felt cap, a bandage, and a braid. Each is a sheet laid round the
// head by the angle and the height, so it lies as close as it should everywhere, and has a lighter self for play and one for far off.
//
// `sheet`: A by B squares; `f(u, v)` is a point of it, `u` (0 to 1) round toward his left and `v` up, so that it faces outward. `far`: how
// many squares each way from a long way off (or up it, which of the `B` rows are kept). In play it has every second line, or up it every
// `up`th.
export const sheet = (key, [A, B], far, f, up = 2) =>
  keep(key, () => {
    const cut = (A, B, rows) => {
      const P = [],
        ix = [],
        mid = [];
      for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) P.push(f(i / A, rows ? rows[j] : j / B));
      const net = (out, by, up) => {
        for (let i = by; i <= A; i += by)
          for (let j = up; j <= B; j += up) {
            const c = i * (B + 1) + j,
              b = c - by * (B + 1);
            out.push(b - up, c - up, c, b - up, c, b);
          }
      };
      net(ix, 1, 1);
      if (A % 2 === 0 && B % 2 === 0) net(mid, 2, up);
      return [P, ix, mid];
    };
    const [P, ix, mid] = cut(A, B),
      g = seamless(shapeOf(P, ix, mid.length ? { mid } : {}), B);
    if (far) {
      const [n, rows] = far,
        list = Array.isArray(rows) && rows.map((j) => j / B),
        m = list ? list.length - 1 : rows;
      OFF.far = true;
      g.userData.rough = seamless(shapeOf(...cut(n, m, list)), m);
      OFF.far = false;
    }
    return g;
  });
// (where its two ends meet, or its two sides, they are lit as one)
const seamless = (g, B) => {
  const { position: p, normal: n } = g.attributes,
    A = p.count / (B + 1) - 1,
    meet = (i, k) => {
      if (Math.hypot(p.getX(i) - p.getX(k), p.getY(i) - p.getY(k), p.getZ(i) - p.getZ(k)) > 1e-5) return;
      const x = n.getX(i) + n.getX(k),
        y = n.getY(i) + n.getY(k),
        z = n.getZ(i) + n.getZ(k),
        l = Math.hypot(x, y, z) || 1;
      for (const m of [i, k]) n.setXYZ(m, x / l, y / l, z / l);
    };
  for (let j = 0; j <= B; j++) meet(j, A * (B + 1) + j);
  for (let i = 0; i <= A; i++) meet(i * (B + 1), i * (B + 1) + B);
  return g;
};
// how far out an oval is at angle `a`: half its width, how far it comes forward and goes back
const oval = (a, w, f, b, n = 2.15) =>
  1 /
  Math.pow(
    Math.pow(Math.abs(Math.sin(a)) / w, n) + Math.pow(Math.abs(Math.cos(a)) / (Math.cos(a) > 0 ? f : b), n),
    1 / n,
  );
const round = (a, r, y, z = 0) => [Math.sin(a) * r, y, Math.cos(a) * r + z];
// places given as numbers, by one of them, to a curve for each of the others
const curves = (rows) => rows[0].slice(1).map((_, c) => spline(rows.map((r) => [r[0], r[c + 1]])));
const TURN = PI * 2;
// How far a point goes with his chest and not his head (`much`, shapeOf), by its height: what hangs from a head to the shoulders lies on
// them, and stays there as he turns or nods. The material has both joints, in that order (`bones`: the neck, the chest).
const rests = (y, from = 0.08, to = -0.03) => sm(from, to, y);

// ==== the tail of a desert head-wrap: from under the roll of it down the back of the neck, over what is wound there, and down his back; or
// `long`, over a mantle, as the Veiled have it
const TAIL = [
  [
    [-0.155, 0.081, -0.177],
    [-0.12, 0.08, -0.169],
    [-0.09, 0.079, -0.162],
    [-0.06, 0.078, -0.155],
    [-0.03, 0.077, -0.149],
    [0.01, 0.075, -0.1455],
    [0.05, 0.073, -0.1465],
    [0.1, 0.071, -0.148],
    [0.15, 0.069, -0.146],
    [0.2, 0.066, -0.128],
  ],
  [
    [-0.43, 0.15, -0.306],
    [-0.28, 0.142, -0.301],
    [-0.19, 0.133, -0.294],
    [-0.1, 0.12, -0.266],
    [-0.04, 0.104, -0.215],
    [0.01, 0.092, -0.172],
    [0.05, 0.085, -0.157],
    [0.1, 0.079, -0.15],
    [0.15, 0.075, -0.146],
    [0.2, 0.07, -0.128],
  ],
].map((rows) => ({ foot: rows[0][0], at: curves(rows) }));
// (the short one is the end of the cloth he is wound in, as broad as his neck and cut square, with a fringe and three stripes of the
// colour woven into the wrap: where its lines lie, from the fringe up, and which are of a stripe. Its lighter self has every second line:
// one on each stripe, and one of the plain at each side of it. Dark, narrow at the top and down to the middle of his back, the end was long
// hair; with stripes across that, a plait; and with one broad pale border, a label stuck on his neck)
const ENDS = [
    -0.155, -0.142, -0.1405, -0.134, -0.1325, -0.121, -0.1195, -0.1125, -0.111, -0.1065, -0.105, -0.08, -0.064, -0.0625,
    -0.055, -0.0535, -0.045, -0.02, 0.01, 0.04, 0.08, 0.13, 0.2,
  ],
  STRIPES = [4, 5, 8, 9, 13, 14];
// (its joints: the neck, the chest, and the loose of it at each, which lies down on his nape and his back when he is on his face. `out`: how
// much farther back the short one hangs, for whoever has something on his back)
export const wrapTail = (long, out = 0) =>
  sheet('wrap tail' + !!long + out, [12, long ? 16 : 22], [4, long ? 4 : [0, 10, 16, 20, 22]], (u, v) => {
    const {
        foot,
        at: [wide, back],
      } = TAIL[long ? 1 : 0],
      k = 1 - u * 2,
      j = Math.round(v * 22),
      stripe = !long && (OFF.far ? j <= 10 : STRIPES.includes(j)),
      y = long ? lerp(foot, 0.2, v) : ENDS[j],
      fold = Math.cos(k * 6.4 + 0.7 + v * 1.1),
      deep = long ? lerp(0.011, 0.004, v) : 0.005,
      tip = long || j ? 0 : [0.004, 0.02, 0.008, 0.016][Math.round(u * 12) % 4];
    return {
      at: [
        k * wide(y) + 0.012 * (1 - v),
        y + (long ? 0.022 : 0.012) * k * sm(0.5, 0, v) - tip,
        // (round his neck a little, where it hangs clear of his back)
        back(y) -
          out * sm(0.06, -0.06, y) +
          deep * fold +
          k * k * (long ? 0.01 * v : lerp(0.008, 0.03, sm(-0.04, 0.08, y))),
      ],
      uv: [k * (long ? 1.4 : 0.7), y * 12],
      c: lerp(1, 0.78, (fold + 1) / 2) * lerp(1, 0.6, sm(0.86, 1, v)),
      b: long ? 0 : stripe ? 2 : 1,
      k: long ? 0 : !stripe ? 0.5 : OFF.far ? 0.3 : 0.62,
      // (`r`: how far it goes with his chest and not his head; `l`, `h`: how much of its loose it has at each. A long one lies on his mantle,
      // and comes down over the hem of that onto his back)
      on: ((r, l, h) => [(1 - r) * (1 - h), r * (1 - l), (1 - r) * h, r * l])(
        rests(y),
        long
          ? 0.62 * sm(0.05, -0.06, y) + 0.06 * sm(-0.12, -0.28, y) + 0.32 * sm(-0.31, -0.4, y)
          : 0.66 * sm(0.05, -0.06, y),
        sm(0.17, 0.06, y),
      ),
    };
  });

// ==== the line's helm: a bowl with a comb over it, a band, a brim broad before and behind and narrow at the sides, cheek plates hung from
// the band, and lames down the nape.
const [bowlW, bowlF, bowlB] = curves([
  [0.2, 0.1015, 0.1195, 0.1345],
  [0.235, 0.102, 0.119, 0.1345],
  [0.262, 0.0955, 0.111, 0.126],
  [0.287, 0.0805, 0.093, 0.106],
  [0.305, 0.06, 0.0695, 0.079],
  [0.318, 0.036, 0.0415, 0.047],
  [0.325, 0.003, 0.003, 0.003],
]);
const bowlR = (a, y) => oval(a, bowlW(y), bowlF(y), bowlB(y));
const bowlG = () =>
  sheet('bowl', [32, 10], [12, 4], (u, v) => {
    const a = (u - 0.5) * TURN,
      y = lerp(0.205, 0.325, Math.sin((v * PI) / 2) * 0.55 + v * 0.45),
      r = bowlR(a, y),
      dent = 0.0006 * Math.sin(a * 5 + y * 90) + 0.0005 * Math.sin(a * 11 - y * 60);
    return { at: round(a, r + dent, y), uv: [u * 2, y * 3.4], c: lerp(0.86, 1.08, sm(0.21, 0.3, y)) };
  });
// the comb: a keel of steel from the brow over the crown to the nape, standing up off the bowl
const crest = (q) => {
  // (a place on the bowl's own middle line, `q` 0 at the brow, 0.5 at the crown, 1 at the nape: how far forward, and how high)
  const v = 1 - Math.abs(q * 2 - 1),
    y = lerp(0.205, 0.325, Math.sin((v * PI) / 2) * 0.55 + v * 0.45);
  return [q < 0.5 ? bowlF(y) : -bowlB(y), y];
};
const combG = () =>
  sheet('comb', [20, 4], [8, 2], (u, v) => {
    const q = lerp(0.17, 0.86, u),
      [z, y] = crest(q),
      [z0, y0] = crest(q - 0.02),
      [z1, y1] = crest(q + 0.02),
      l = Math.hypot(z1 - z0, y1 - y0),
      e = Math.abs(v * 2 - 1), // (1 at its foot either side, 0 along its edge)
      h = lerp(0.017 * Math.sin(PI * u) + 0.0005, -0.0035, e);
    return {
      at: [
        (v < 0.5 ? 1 : -1) * lerp(0.001, 0.0066, e * e) * (e < 0.01 ? 0 : 1),
        y - ((z1 - z0) / l) * h,
        z + ((y1 - y0) / l) * h,
      ],
      uv: [u * 1.4, v * 0.3],
      c: lerp(1.22, 0.74, e),
    };
  });
const bandG = () =>
  sheet('band', [32, 4], [12, 1], (u, v) => {
    const a = (u - 0.5) * TURN,
      y = lerp(0.211, 0.236, v);
    return {
      at: round(a, bowlR(a, y) + 0.0008 + 0.0044 * Math.pow(Math.sin(PI * v), 0.5), y),
      uv: [u * 6, v],
      c: lerp(0.78, 1.12, Math.pow(Math.sin(PI * v), 0.6)),
    };
  });
const brimW = (a) => {
  const c = Math.cos(a);
  return lerp(0.0165, c > 0 ? 0.035 : 0.03, Math.pow(Math.abs(c), 1.6));
};
const brimG = () =>
  sheet('brim', [36, 6], [14, 2], (u, v) => {
    // from under it at the bowl, out to its rolled edge, and back in over the top
    const a = (u - 0.5) * TURN,
      [k, dy] = [
        [0, -0.0035],
        [0.6, -0.0035],
        [0.96, -0.0042],
        [1.06, 0],
        [0.95, 0.0042],
        [0.55, 0.0014],
        [0, 0.0025],
      ][Math.round(v * 6)],
      w = brimW(a),
      r0 = bowlR(a, 0.212),
      c = Math.cos(a),
      y = 0.212 - k * (c > 0 ? 0.004 : 0.022 * c * c) + 0.006 * k * Math.max(0, c) ** 3;
    return {
      at: round(a, r0 + w * k, y + dy),
      uv: [u * 3, k * 0.2 + v * 0.1],
      c: v < 0.4 ? 0.42 : v < 0.6 ? 1.16 : 0.98,
    };
  });
// a cheek plate, his left: a tongue of steel from the band down over the ear to a rounded end beside the chin, its edge rolled
const cheekF = spline([
    [0, 1.08],
    [0.1, 0.97],
    [0.3, 0.91],
    [0.55, 0.945],
    [0.8, 1.03],
    [1, 1.06],
  ]),
  cheekB = spline([
    [0, 1.6],
    [0.1, 1.76],
    [0.3, 1.88],
    [0.6, 1.97],
    [1, 2.0],
  ]),
  GRADED = [0, 0.045, 0.12, 0.3, 0.5, 0.7, 0.88, 0.955, 1];
const cheekG = () =>
  sheet('cheek', [8, 8], [2, 3], (u0, v0) => {
    const u = lerp(GRADED[Math.floor(u0 * 8)], GRADED[Math.ceil(u0 * 8)], (u0 * 8) % 1),
      v = lerp(GRADED[Math.floor(v0 * 8)], GRADED[Math.ceil(v0 * 8)], (v0 * 8) % 1),
      a = lerp(cheekF(v), cheekB(v), u),
      y = lerp(0.05 + 0.024 * Math.pow(Math.abs(2 * u - 1), 2.4), 0.214, v),
      e = Math.min(u, 1 - u, v), // (how far in from its edge)
      lip = 0.0034 * Math.exp(-(((e - 0.045) / 0.035) ** 2)) - 0.0015 * sm(0.03, 0, e),
      gap = lerp(0.0135, 0.0265, sm(0.9, 1.5, a)) * lerp(0.9, 1, sm(0.05, 0.12, y)) * lerp(1, 0.8, sm(0.17, 0.212, y));
    return {
      at: round(a, ring(a, Math.max(y, 0.06)) + gap + lip, y),
      uv: [a * 0.42, y * 4],
      c: e < 0.02 ? 0.8 : e < 0.06 ? 1.2 : e < 0.13 ? 0.84 : lerp(0.88, 1.03, sm(0.05, 0.18, y)),
    };
  });
// down the nape: three lames, each over the next
const NAPE = [
  [0.21, 0.134],
  [0.163, 0.1385],
  [0.1605, 0.132],
  [0.114, 0.1365],
  [0.1115, 0.13],
  [0.062, 0.1435],
  [0.059, 0.1395],
].reverse();
const napeG = () =>
  sheet(
    'nape',
    [16, 6],
    [6, 2],
    (u, v) => {
      const j = Math.round(v * 6),
        [y, b] = NAPE[j],
        a = lerp(-1.98, 1.98, u) + PI,
        s = Math.abs(u - 0.5) * 2; // (how far round toward his ears)
      return {
        at: round(a, oval(a, lerp(0.1, 0.108, sm(0.18, 0.12, y)), 0.12, b), y + 0.016 * s * s * sm(0.12, 0.06, y)),
        uv: [u * 1.4, y * 3],
        c: [1.12, 0.96, 0.7, 1.1, 0.7, 1.1, 0.74][j],
      };
    },
    1,
  );
// a small dome: a rivet, a boss
const studG = () =>
  sheet('stud', [6, 2], null, (u, v) => {
    const a = u * TURN,
      e = (v * PI) / 2;
    return { at: [Math.sin(a) * Math.cos(e), Math.cos(a) * -Math.cos(e), Math.sin(e) * 0.7], c: lerp(0.75, 1.2, v) };
  });
// the mail round his neck: over the yoke of the breastplate, and standing up under the jaw
const MAIL = [
  [0.139, -0.05],
  [0.1435, -0.041],
  [0.133, -0.031],
  [0.119, -0.018],
  [0.104, -0.001],
  [0.092, 0.014],
  [0.081, 0.026],
  [0.0715, 0.036],
  [0.06, 0.034],
];
const mailG = () =>
  sheet('standard', [28, 8], [10, 4], (u, v) => {
    const a = (u - 0.5) * TURN,
      [r, y] = MAIL[Math.round(v * 8)],
      near = sm(0.112, 0.075, r); // (close about the neck, whose middle is a little further back)
    return {
      at: round(
        a,
        r * lerp(oval(a, 1, 0.87, 0.92, 2), 1, near),
        y - 0.012 * (1 - near) * Math.sin(a) ** 2,
        -0.016 * near,
      ),
      uv: [u * 10, r * 14],
      c: v === 0 ? 0.5 : v < 0.2 ? 1.12 : lerp(1.02, 0.6, sm(0.105, 0.062, r)),
      much: rests(y, 0.05, -0.005),
    };
  });

// ==== crests
// Horsehair, thick as a brush and ragged at the end. Across the helm from ear to ear (a sergeant's, so he can be found in a line), or
// along it, brow to nape, and falling behind (an officer's). `BRUSH`: across it, how far to one side (m), and how far out along the hair.
const BRUSH = [
  [0.0125, -0.06],
  [0.0165, 0.45],
  [0.019, 0.93],
  [0, 1],
  [-0.019, 0.93],
  [-0.0165, 0.45],
  [-0.0125, -0.06],
];
const rag = (u) => 0.5 + 0.3 * Math.sin(u * 71) + 0.2 * Math.sin(u * 43 + 1);
const fanG = () =>
  sheet('fan', [32, 6], [10, 2], (u, v) => {
    const s = lerp(-1.3, 1.3, u),
      [d, k] = BRUSH[Math.round(v * 6)],
      h = k * lerp(0.05, 0.078, sm(1.3, 0.7, Math.abs(s))) * lerp(1, 0.9 + 0.16 * rag(u), sm(0.6, 1, k)),
      lean = Math.max(0, k) ** 2 * 0.014,
      y = 0.208,
      w = 0.0985 + h,
      up = 0.1125 + h;
    return {
      at: [Math.sin(s) * w, y + Math.cos(s) * up, -0.008 + d - lean],
      uv: [s * 0.1 * HU + d * 9, -h * HV],
      c: lerp(0.56, 1.1, sm(-0.06, 1, k)) * (0.84 + 0.26 * rag(u * 1.7)),
    };
  });
// (owner, 23 Dec 2026, of the captain's: thicker. Six centimetres, narrower at the brow, and round along its top)
const THICK = [
  [0.0192, -0.06],
  [0.0295, 0.42],
  [0.0248, 0.86],
  [0, 1],
  [-0.0248, 0.86],
  [-0.0295, 0.42],
  [-0.0192, -0.06],
];
// (it stood out all round like a cockatoo's, and over his brow. It begins as a point on the comb now, its hair lies back, and what is past
// the bowl hangs down behind him)
const CREST = { from: 0.15, to: 0.95, lie: 0.13, hang: 0.1 }; // (along the bowl; how far back its tips lie; how far down it hangs, m)
export const crestG = () =>
  sheet('crest', [40, 6], [14, 2], (u, v) => {
    const [d0, k] = THICK[Math.round(v * 6)],
      { from, to, lie, hang } = CREST,
      up = Math.max(0, k),
      along = from + u * (to - from + hang * 2.2),
      q = Math.min(along, to),
      on = Math.max(0, along - to) / (hang * 2.2), // (how far down what hangs of it: 0 to 1)
      d =
        d0 *
        lerp(0.4, 1, sm(0, 0.2, u) ** 0.7) *
        lerp(1, 0.8, sm(0.7, 1, u)) *
        (0.95 + 0.1 * rag(u * 1.3 + (v > 0.5 ? 0.37 : 0))),
      t = Math.min(q + lie * up * lerp(0.35, 1, sm(0, 0.3, u)), 1), // (where on the bowl the hair has got to, so high up)
      [z, y] = crest(q),
      [zt, yt] = crest(t),
      s = Math.min(t, 0.97),
      [z0, y0] = crest(s - 0.03),
      [z1, y1] = crest(s + 0.03),
      l = Math.hypot(z1 - z0, y1 - y0),
      h =
        k *
        lerp(lerp(0.02, 0.088, sm(0, 0.42, u)), 0.054, sm(0.5, 1, u)) *
        lerp(1, 0.93 + 0.12 * rag(u), sm(0.6, 1, k)) *
        lerp(1, 0.25, sm(0.6, 1, on));
    return {
      at: [
        d * lerp(1, 0.6, on),
        lerp(y, yt, up) - ((z1 - z0) / l) * h - hang * on * (1 + 0.25 * up) - 0.03 * up * sm(0.55, 0.9, u) * (1 - on),
        lerp(z, zt, up) + ((y1 - y0) / l) * h - 0.012 * on,
      ],
      uv: [u * 0.5 * HU + d * 9, -h * HV],
      c: lerp(0.6, 1.12, sm(-0.06, 1, k)) * (0.86 + 0.24 * rag(u * 1.7)),
    };
  });

// ==== an iron kettle hat: a turned bowl, and a broad brim that slopes away from it to a rolled edge
const KETTLE = [
  [0.08, 0.2285], // (in as far as the hood)
  [0.14, 0.221],
  [0.186, 0.2075],
  [0.1945, 0.2065],
  [0.197, 0.2105],
  [0.1925, 0.2135],
  [0.156, 0.2255],
  [0.131, 0.2355],
  [0.1236, 0.2425],
  [0.1234, 0.2595],
  [0.1196, 0.2615],
  [0.1178, 0.278],
  [0.1095, 0.298],
  [0.0905, 0.3165],
  [0.061, 0.329],
  [0.029, 0.3345],
  [0.001, 0.336],
];
const kettleG = () =>
  sheet('kettle', [32, 16], [12, 4], (u, v) => {
    const a = (u - 0.5) * TURN,
      j = Math.round(v * 16),
      [r, y] = KETTLE[j],
      keel = j > 10 && j < 16 ? 0.0042 * Math.exp(-(((Math.sin(a) * r) / 0.0075) ** 2)) : 0; // (a low ridge over the crown)
    return {
      at: [Math.sin(a) * r, y + keel, Math.cos(a) * (r * 1.09 + keel) - 0.006],
      uv: [u * 3, j < 5 ? r * 4 : 0.4 + (0.2 - r) * 3 + y],
      c:
        j < 3
          ? 0.42
          : j < 6
            ? 1.16
            : j === 7
              ? 0.82
              : j === 8 || j === 9
                ? 1.1
                : j === 10
                  ? 0.76
                  : lerp(0.96, 1.1, sm(0.28, 0.33, y)),
    };
  });

// ==== cloth: a hood round the face, or a head-cloth that hangs either side of it
// Rows from the bottom up: how high, how far round from the middle of the face its edge is (0: closed in front), half its width, how far
// it comes forward and goes back.
const COIF = [
  [-0.04, 0, 0.152, 0.145, 0.15],
  [-0.026, 0, 0.138, 0.134, 0.142],
  [-0.004, 0, 0.112, 0.113, 0.124],
  [0.014, 0, 0.093, 0.105, 0.112],
  [0.026, 0.12, 0.085, 0.106, 0.108],
  [0.034, 0.42, 0.083, 0.106, 0.108],
  [0.052, 0.68, 0.083, 0.106, 0.11],
  [0.08, 0.86, 0.088, 0.106, 0.114],
  [0.115, 0.93, 0.092, 0.106, 0.121],
  [0.155, 0.94, 0.094, 0.107, 0.129],
  [0.195, 0.86, 0.094, 0.111, 0.132],
  [0.219, 0.7, 0.0935, 0.1105, 0.131],
  [0.231, 0.45, 0.0915, 0.1075, 0.129],
  [0.2365, 0.14, 0.09, 0.1055, 0.127],
  [0.246, 0, 0.0865, 0.0985, 0.121],
  [0.268, 0, 0.071, 0.079, 0.098],
  [0.301, 0, 0.004, 0.004, 0.004],
];
// (under a cloth wound round his neck it goes straight in)
const TUCKED = COIF.map((r) =>
  r[0] < 0.02 ? [r[0], r[1], ...[0.074, 0.076, 0.094].map((x, i) => Math.min(x, r[i + 2]))] : r,
);
// `R`: rows as above, and how much lower the row is before and behind than at his sides, where it lies on his shoulders; `fold(a, y)`: what its
// folds add; `lie`: how close its edge comes to the skin (m); `H`: whose head it is cut to (or the first one's); `shade(a, y)`: how light it is;
// `nape(a, y)`: how much it is drawn in there, no closer than his skin.
const hoodG = (key, R, A, far, fold, lie = 0.004, H, shade = () => 1, nape) =>
  sheet(H ? `${key} ${H.key}` : key, [A, R.length - 1], far, (u, v) => {
    const s = v * (R.length - 1),
      j = Math.min(R.length - 2, s | 0),
      [y0, e, w, f, b, before = 0, behind = 0] = R[j].map((x, c) => lerp(x, R[j + 1][c] ?? 0, s - j)),
      // (round from one edge to the other, by way of the back; closer together at the edges)
      q = u * 2 - 1,
      a = PI + Math.sign(q) * Math.pow(Math.abs(q), 0.9) * (PI - e),
      off = Math.min(u, 1 - u) * A, // (how many squares in from its edge)
      open = sm(0, 0.12, e),
      th = a > PI ? a - TURN : a,
      y = y0 - (Math.cos(a) > 0 ? before : behind) * Math.min(1, 1.7 * Math.cos(a) ** 2),
      at = clamp(y, 0.02, 0.285),
      skin = (H ? scalpOf(H, th, at) : scalp(th, at)) + lie,
      loose = oval(a, w, f, b) + fold(a, y),
      full = nape ? Math.max(loose * (1 - nape(a, y)), skin - lie + 0.007) : loose,
      r = lerp(full, Math.min(full, skin), open * clamp(1 - off, 0, 1) * sm(-0.02, 0.03, y)),
      edge = open * clamp(1 - off, 0, 1);
    return {
      at: round(a, r, y - (H ? H.F.long * sm(0.13, 0.03, y) * sm(-0.035, 0.015, y) : 0)), // (closed under a chin so long)
      uv: [a * 1.6, y * 12.5], // (the weave, a repeat to 8 cm)
      c:
        lerp(lerp(0.9, 1.03, 0.5 + 0.5 * Math.sin(a * 14)), 0.62, edge) *
        shade(a, y) *
        (v === 0 ? 0.6 : 1) *
        (y < 0.02 && Math.cos(a) > 0.3 ? lerp(0.72, 1, sm(0.02, -0.04, y)) : 1),
      much: rests(y),
    };
  });
// (behind, it is sewn down the middle and drawn together at his nape, and its folds spread from there up the back of his head: from how far
// out of one, 0, to the top of the next, 1; and how much of them there is, which is none beside his face)
const gather = (a, y) => {
    const b = Math.abs(a - PI);
    return Math.abs(Math.sin((PI * b) / lerp(0.42, 0.66, sm(0, 0.16, y)))) ** 0.7;
  },
  gathered = (a, y) => sm(1.95, 1.25, Math.abs(a - PI)) * sm(0.27, 0.2, y);
const coifG = (H, tucked) =>
  hoodG(
    tucked ? 'tucked coif' : 'coif',
    tucked ? TUCKED : COIF,
    52,
    [14, 8],
    (a, y) =>
      gathered(a, y) *
      lerp(0.0115, 0.0045, sm(0.03, 0.18, y)) *
      (gather(a, y) - 0.25) *
      (tucked ? sm(0.02, 0.055, y) : 1),
    -0.003,
    H,
    // (dark in the folds, in under the brim of the hat, and where it goes in under what is round his neck)
    (a, y) =>
      lerp(1, lerp(0.46, 1.06, gather(a, y)), gathered(a, y)) *
      lerp(1, 0.7, sm(0.14, 0.205, y) * sm(1.2, 1.7, Math.abs(((a + PI) % TURN) - PI))) *
      lerp(0.7, 1, sm(0.005, 0.05, y)),
    // (into a scarf it went straight down, and from behind he was a post with a hat on: drawn in from his ears to his neck)
    tucked && ((a, y) => 0.27 * sm(2.05, 1.45, Math.abs(a - PI)) * sm(0.135, 0.035, y)),
  );
// a head-cloth: close over the crown, its edge level across the brow, and open below it: it falls from the temples beside his neck, lies on
// the slope of his shoulders, and hangs from there before and behind, in folds. `over`: how much wider what he has on his shoulders is.
const CLOTH = [
  [-0.132, 0.96, 0.244, 0.158, 0.172, 0.105, 0.14],
  [-0.128, 0.965, 0.243, 0.16, 0.174, 0.09, 0.12],
  [-0.112, 0.98, 0.232, 0.162, 0.178, 0.055, 0.075],
  [-0.09, 1.02, 0.205, 0.158, 0.178, 0.022, 0.035],
  [-0.064, 1.06, 0.171, 0.147, 0.172, 0.005, 0.01],
  [-0.03, 1.1, 0.141, 0.136, 0.164],
  [0.01, 1.13, 0.122, 0.128, 0.155],
  [0.05, 1.14, 0.114, 0.123, 0.149],
  [0.1, 1.13, 0.109, 0.12, 0.144],
  [0.15, 1.1, 0.1055, 0.119, 0.1405],
  [0.19, 0.99, 0.102, 0.12, 0.138],
  [0.2125, 0.72, 0.0995, 0.119, 0.137],
  [0.2185, 0.3, 0.0985, 0.1175, 0.1365],
  [0.2205, 0, 0.098, 0.117, 0.136],
  [0.247, 0, 0.0915, 0.107, 0.1275],
  [0.272, 0, 0.0765, 0.087, 0.107],
  [0.293, 0, 0.0475, 0.053, 0.066],
  [0.303, 0, 0.004, 0.004, 0.004],
];
const wider = (rows, over) =>
  rows.map(([y, e, w, f, b, ...r]) => {
    const k = over * sm(0, -0.07, y);
    return [y + 0.25 * k, e, w + k, f + 0.7 * k, b + 0.7 * k, ...r];
  });
const clothG = (over = 0) =>
  hoodG(
    'headcloth' + over,
    wider(CLOTH, over),
    44,
    [12, [0, 3, 5, 8, 10, 12, 13, 15, 16, 17]], // (13: where it closes over his brow)
    (a, y) =>
      sm(0.16, -0.02, y) * (0.007 * Math.sin(a * 9 + 1 + 5 * (0.2 - y)) + 0.004 * Math.sin(a * 17 + 2)) +
      0.0014 * Math.sin(a * 6 + y * 130) * sm(0.2, 0.25, y),
    0.012,
  );
// a woman's shawl, laid over her hair and crossed under the chin
const SHAWL = [
  [-0.125, 0, 0.226, 0.145, 0.158, 0.06, 0.1],
  [-0.105, 0, 0.212, 0.146, 0.16, 0.035, 0.06],
  [-0.08, 0, 0.186, 0.142, 0.159, 0.014, 0.025],
  [-0.05, 0, 0.154, 0.132, 0.153, 0.004, 0.006],
  [-0.02, 0, 0.128, 0.121, 0.147],
  [0.002, 0, 0.115, 0.116, 0.143],
  [0.014, 0.2, 0.109, 0.117, 0.141],
  [0.03, 0.62, 0.107, 0.118, 0.14],
  [0.07, 0.94, 0.106, 0.118, 0.14],
  [0.12, 1.06, 0.106, 0.118, 0.142],
  [0.17, 1.06, 0.105, 0.119, 0.143],
  [0.215, 0.98, 0.1035, 0.119, 0.142],
  [0.246, 0.82, 0.099, 0.115, 0.1365],
  [0.264, 0.58, 0.09, 0.104, 0.124],
  [0.276, 0.3, 0.079, 0.092, 0.11],
  [0.283, 0, 0.0695, 0.08, 0.0965],
  [0.302, 0, 0.0365, 0.041, 0.05],
  [0.308, 0, 0.004, 0.004, 0.004],
];
const shawlG = (over = 0) =>
  hoodG(
    'shawl' + over,
    wider(SHAWL, over),
    40,
    [12, [0, 2, 5, 7, 9, 11, 13, 15, 16, 17]],
    (a, y) =>
      0.0035 * Math.sin(a * 7 + 40 * y) * sm(0.28, 0.2, y) +
      sm(0.05, -0.08, y) * 0.007 * Math.sin(a * 5 + y * 60 + 1.4 * Math.sin(a * 2)),
    0.017,
  );
// the cord that holds a head-cloth: two turns of it
const cordG = (n) =>
  sheet('cord' + n, [28, 6], [12, 3], (u, v) => {
    const a = (u - 0.5) * TURN,
      y = 0.2335 + n * 0.0155 - 0.006 * Math.cos(a),
      t = -v * TURN + PI / 2,
      w = lerp(0.0965, 0.0925, n),
      r = oval(a, w, lerp(0.115, 0.1105, n), lerp(0.1345, 0.13, n)) + 0.003;
    return {
      at: round(a, r + Math.sin(t) * 0.0078, y + Math.cos(t) * 0.0078),
      uv: [u * 14, v],
      c: lerp(0.7, 1.1, 0.5 + 0.5 * Math.cos(t - 0.6)) * (0.9 + 0.12 * Math.sin(u * TURN * 26 + v * 9)),
    };
  });

// ==== a soft felt cap: a rolled edge round the brow, and a full crown that has slid back and to one side
const CAP = [
  [0.217, 0.0945, 0],
  [0.2135, 0.1, 0],
  [0.221, 0.107, 0],
  [0.236, 0.1085, 0],
  [0.246, 0.104, 0.05],
  [0.252, 0.103, 0.2],
  [0.27, 0.118, 0.6],
  [0.29, 0.119, 0.9],
  [0.309, 0.098, 1],
  [0.318, 0.055, 1],
  [0.32, 0.003, 1],
];
const capG = () =>
  sheet('cap', [32, 10], [12, 5], (u, v) => {
    const a = (u - 0.5) * TURN,
      [y, w, k] = CAP[Math.round(v * 10)],
      r = oval(a, w, w * 1.14, w * 1.3) + k * (0.004 * Math.sin(a * 5 + y * 40) + 0.003 * Math.sin(a * 8 + 1)),
      x = Math.sin(a) * r,
      z = Math.cos(a) * r;
    return {
      at: [
        x + 0.012 * k,
        y - k * (0.1 * z + 0.12 * x) * 0.5 - 0.02 * k * sm(0, 0.1, -z) + 0.05 * (z < 0 ? z : 0) * (1 - k),
        z - 0.012 * k,
      ],
      uv: [u * 9, y * 12.5],
      c: v === 0 ? 0.5 : lerp(0.8, 1.06, sm(0.245, 0.28, y)) * (v < 0.36 ? 1.15 : 1),
    };
  });
// a bandage wound round the brow
const bandageG = () =>
  sheet('bandage', [28, 8], [12, 2], (u, v) => {
    const a = (u - 0.5) * TURN,
      y = lerp(0.196, 0.251, v) + 0.012 * Math.sin(a + 0.5) - 0.012 * Math.cos(a),
      r = scalp(a, clamp(y, 0.12, 0.285));
    return {
      at: round(
        a,
        r + 0.0125 + 0.0022 * Math.abs(Math.sin(v * PI * 3 + a * 0.5)) - (v === 0 || v === 1 ? 0.007 : 0),
        y,
      ),
      uv: [u * 8, v * 0.7],
      c: v === 0 || v === 1 ? 0.6 : lerp(0.84, 1.08, Math.abs(Math.sin(v * PI * 3 + a * 0.5))),
    };
  });

// ==== a braid down the back: three strands plaited, from the nape to the shoulder blades, and a tuft under the tie. `n`: which strand.
const braidG = (from, n) =>
  sheet(
    `braid ${from} ${n}`,
    n < 3 ? [40, 4] : [8, 6],
    [n < 3 ? 10 : 3, 3],
    (u, v) => {
      const end = 0.94,
        t = n < 3 ? u * end : lerp(end - 0.02, 1.1, u),
        at = (q) => bent(BRAID[from], clamp(q, 0, 1)),
        p = at(t),
        // (which way it goes there; past its end, as at its end)
        q = Math.min(t, 1),
        d = at(Math.min(1, q + 0.02)).map((x, i) => x - at(Math.max(0, q - 0.02))[i]),
        l = Math.hypot(...d) || 1,
        // (its own ways: along it, across it, and out from the back)
        T_ = d.map((x) => x / l),
        O = [0, -T_[2], T_[1]].map((x) => -x),
        over = Math.max(0, t - 1),
        thick = lerp(0.0165, 0.0105, t),
        w = t * 27 + (n * TURN) / 3,
        dx = n < 3 ? Math.sin(w) * thick * 0.95 : 0,
        dz = n < 3 ? Math.sin(w * 2) * thick * 0.42 : 0,
        r = n < 3 ? thick * 0.86 : thick * 1.15 * Math.pow(Math.sin(PI * clamp(0.16 + u * 0.86, 0, 1)), 0.7),
        a = -v * TURN;
      return {
        at: [0, 1, 2].map(
          (i) =>
            p[i] +
            (i === 0 ? dx + Math.cos(a) * r : 0) +
            O[i] * (dz + Math.sin(a) * r * (n < 3 ? 0.86 : 0.7)) +
            T_[i] * over * 0.5,
        ),
        uv: [v * 1.1 + n * 0.3, -t * 4.6 + 0.3 * Math.sin(w)],
        c: n < 3 ? lerp(0.62, 1.12, 0.5 + 0.5 * Math.sin(w * 2)) : lerp(1, 0.8, u),
        much: rests(p[1], 0.06, -0.06),
      };
    },
    n < 3 ? 1 : 2,
  );
const BRAID = {
  // out under a helm, or from the back of a bare head
  helm: [
    [0, 0.1, -0.095],
    [0, 0.05, -0.11],
    [0.002, 0.005, -0.158],
    [0.006, -0.1, -0.236],
    [0.01, -0.25, -0.258],
    [0.014, -0.42, -0.25],
  ],
  bare: [
    [0, 0.165, -0.118],
    [0, 0.09, -0.142],
    [0.002, 0, -0.176],
    [0.006, -0.17, -0.25],
    [0.012, -0.37, -0.25],
  ],
};
const tieG = () =>
  sheet('tie', [10, 2], [6, 1], (u, v) => {
    const a = (u - 0.5) * TURN;
    return { at: [Math.sin(a) * 0.0175, (v - 0.5) * 0.02, Math.cos(a) * 0.0165], c: lerp(0.7, 1.1, v), much: 1 };
  });

// ==== all of it on a rig. `R`: what the rig has to build with (rig.js), and its colours; `all`: the head (headOf).
// (rings of iron, a little of the colour of what is under them)
export const MAILED = (under) => new T.Color(0x767c86).lerp(new T.Color(under), 0.3);
// `o.empty`: with nobody in it, so that the inside of it is seen.
export function headwear(o, { mk: put, M, also, neck, chest, mA, mT, mD, mHair }, { all, H }) {
  const mk = (g, m, ...at) => put(g, { ...m, over: ON.helm + (m.up || 0) }, ...at),
    two = 2, // (T.DoubleSide)
    F = H.F,
    on = (m, up) => ({ ...m, up }), // (so much farther out than the helm; a hood of mail is under it)
    hood = ON.hair - ON.helm,
    hung = (m) => ({ ...m, bones: [neck, chest] }); // (for what lies on his shoulders: `rests`)
  if (!o.plain && (o.helm === 'open' || o.helm === 'none'))
    mk(mailG(), on(hung(M(MAILED(o.under), { map: 'mail', shine: 0.4 })), hood), all);
  if (o.braid && !o.cloth) {
    const m = typeof o.braid === 'number' && o.braid > 1 ? M(o.braid) : mHair,
      from = o.helm === 'none' ? 'bare' : 'helm';
    for (let n = 0; n < 4; n++) mk(braidG(from, n), hung(also(m, { map: 'hair' })), all);
    const p = bent(BRAID[from], 0.94);
    mk(tieG(), on(hung(mD), 4), all, ...p);
  }
  if (o.helm === 'none') {
    if (o.cloth) {
      const m = M(o.cloth, { map: 'weave', side: two });
      // (clear of his shoulders: any closer, and his sleeve came out through it as he lifted an arm)
      mk((o.fem ? shawlG : clothG)(o.mantle ? 0.032 : o.fem ? 0.014 : 0.022), hung(m), all);
      if (!o.fem) for (const n of [0, 1]) mk(cordG(n), on(mD, 4), all);
    } else if (o.hat) mk(capG(), M(o.hat, { map: 'weave' }), all).scale.set(F.wide, 1, 1);
    if (o.bandage) mk(bandageG(), M(0xd8d0bc, { map: 'weave' }), all).scale.set(F.wide, 1, 1);
    return;
  }
  if (o.kettle) {
    const mI = M(o.kettle, { map: 'steel', shine: 0.5 }),
      hat = mk(kettleG(), o.empty ? { ...mI, two: 'in' } : mI, all);
    // (its edge is over his beard at the cheek: from far off that came out through it)
    mk(coifG(H, !!o.scarf), on(hung(M(o.coif || o.under, { map: 'weave' })), hood + 8), all);
    hat.rotation.set(-0.09, 0, 0.045); // (worn pushed back a little, and not quite straight)
    hat.position.set(0.009, 0.003, 0.02);
    hat.updateMatrix();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TURN + 0.3,
        s = mk(studG(), on(mI, 6), all);
      s.position.set(Math.sin(a) * 0.1236, 0.251, Math.cos(a) * 0.1347 - 0.006).applyMatrix4(hat.matrix);
      s.rotation.y = a;
      s.scale.setScalar(0.0052);
    }
    return;
  }
  // (over a woman's hair, or a boy's, it is the same helm)
  mk(bowlG(), o.empty ? { ...mA, two: 'in' } : mA, all);
  mk(brimG(), on(also(mA, { map: 'steel' }), 4), all);
  mk(bandG(), on(mT, 4), all);
  if (!o.rank && !o.plume) mk(combG(), on(mT, 4), all);
  mk(napeG(), also(mA, { map: 'steel', side: two }), all);
  for (const d of [1, -1]) {
    mk(cheekG(), also(mA, { map: 'steel', side: two }), all).scale.x = d;
    for (const [a, y, s] of [
      [1.72, 0.152, 0.0125], // (over the ear)
      [1.3, 0.2, 0.005],
      [1.86, 0.2, 0.005],
    ]) {
      const m = mk(studG(), on(mT, 6), all),
        r = ring(a, y) + lerp(0.0265, 0.0215, sm(0.17, 0.2, y)) + 0.0005;
      m.position.set(d * Math.sin(a) * r, y, Math.cos(a) * r);
      m.rotation.y = d * a;
      m.scale.setScalar(s);
    }
  }
  if (o.rank) mk(fanG(), on(M(o.rank, { map: 'hair', side: two }), 4), all);
  if (o.plume) mk(crestG(), on(M(o.plume, { map: 'hair', side: two }), 4), all);
}
