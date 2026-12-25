import {
  at,
  bell,
  bendsTrunk,
  clamp,
  even,
  fine,
  form,
  lerp,
  PI,
  pleat,
  several,
  sm,
  spline,
  SQUARE,
  trunkR,
  TURN,
} from './form.js';
import { BELT } from './cloth.js';
import { breastR } from './plate.js';
import { sheet } from './headwear.js';

// What is worn across a chest and lies on it, and round a neck (Dec 2026, the graphics audit: they were flat boards laid against it, which
// ended in the air above the shoulder in every close shot of a soldier): straps, a sergeant's sash, a coil of rope, a neckcloth and its
// ends. Metres from the hips' joint; bones: hips, spine, chest.
//
// `outside(on, fem)`: how far out he is, with all he has on there, at angle `a` and height `y`: over plate (and a tabard), a tunic, or a
// leather jack.
export const outside = (on, fem) => {
  if (on === 'plate')
    return (a, y) => {
      // (over the hoops at the waist, and the top of it closed over his shoulders)
      const low = trunkR(fem, a, Math.max(y, -0.09), 0.036) + 0.03 * sm(0.06, -0.08, y);
      if (y < 0.05) return low;
      const top = y > 0.625 ? Math.sqrt(Math.max(0, 1 - ((y - 0.625) / 0.036) ** 2)) : 1,
        // (and the cloth of the tabard, which hangs a little clear of it over the belt)
        loose = (0.014 * bell(y - 0.2, 0.1) + 0.022 * bell(y - 0.145, 0.06)) * sm(0.4, 0.75, Math.abs(Math.cos(a))),
        r = breastR(fem, a, clamp(y, 0.1, 0.64), 0.0155 + loose) * top;
      return lerp(low, r, sm(0.06, 0.12, y));
    };
  const jack = on === 'jack',
    h = jack ? 0.0225 : 0.0125;
  // (over a tunic where it blouses above the belt, and the belt or the sash below that)
  return (a, y) =>
    trunkR(
      fem,
      a,
      Math.max(y, -0.09),
      // (the leather of a jack goes on up to its neck: a strap sank into it at the chest)
      (jack ? lerp(h, 0.018, sm(0.57, 0.64, y)) : lerp(h, 0.008, sm(0.5, 0.64, y))) +
        (jack ? 0.012 : 0.022) * bell(y - 0.13, 0.075) +
        (jack ? 0.004 : 0.01) * sm(0.13, 0.08, y),
    ) +
    (jack ? 0.055 : 0.03) * sm(BELT, -0.09, y);
};
// how far out from (x, y) in the middle of him, going by `e`, it is
const reach = (R, x, y, e) => {
  let lo = 0,
    hi = 0.7;
  for (let i = 0; i < 20; i++) {
    const m = (lo + hi) / 2,
      px = x + e[0] * m,
      pz = e[2] * m;
    if (Math.hypot(px, pz) < R(Math.atan2(px, pz), y + e[1] * m)) lo = m;
    else hi = m;
  }
  return lo;
};
// how far forward (or back) it is at (x, y)
const ahead = (R, x, y, back) => {
  let lo = 0,
    hi = 0.4;
  for (let i = 0; i < 20; i++) {
    const m = (lo + hi) / 2;
    if (Math.hypot(x, m) < R(Math.atan2(x, back ? -m : m), y)) lo = m;
    else hi = m;
  }
  return lo;
};
// A line round him over one shoulder and under the other arm. `lean`: the angle it goes at (over his right shoulder and down to his left
// hip; below nothing, the other way). `a`: how far along it, from the top of the shoulder, to the front first; `k`: how far across it;
// `h`: how far off him, going on the way it comes out of him; `clear`: how far off him sideways, for what must lie over all of him (it goes
// steeply down past his hip, and `h` alone left it in his tunic there).
const MIDDLE = 0.44;
const line = (R, lean, a, k, h, clear = 0) => {
  const s = Math.sin(lean),
    c = Math.cos(lean),
    x = 0.008 + c * k,
    y = MIDDLE + s * k,
    e = [-s * Math.cos(a), c * Math.cos(a), Math.sin(a)],
    r = reach(clear ? (b, z) => R(b, z) + clear : R, x, y, e) + h;
  return [x + e[0] * r, y + e[1] * r, e[2] * r, e];
};
const goes = (y) => bendsTrunk(Math.max(-0.02, y));
// how far along it (to the front of him, or with `back` the other way) it has come down to `y`, `k` across it: all the way round, if it never
// does
const downTo = (R, lean, y, back, k = 0) => {
  const at_ = (a) => line(R, lean, back ? -a : a, k, 0)[1];
  if (at_(PI) > y) return PI;
  let lo = 0.2,
    hi = PI;
  for (let i = 0; i < 12; i++) {
    const m = (lo + hi) / 2;
    if (at_(m) > y) lo = m;
    else hi = m;
  }
  return lo;
};

// A strap: `w` wide, `t` thick, lying `off` from what is under it. `cloth`: a band of cloth, in folds along it, and not leather with a seam
// down each side. Its colours: the leather, and the dust on it.
// Over plate it goes in behind his belt, before and behind. `low`: only what shows of it below a mantle.
export const sling = (on, fem, { w = 0.042, t = 0.006, lean = 0.56, off = 0.002, cloth, low } = {}) => {
  const R = outside(on, fem),
    name = `sling ${on} ${!!fem} ${w} ${t} ${lean} ${off} ${!!cloth}`,
    // (each line of it has its own end: it is cut level)
    ends = new Map(),
    end = (back, k) => {
      if (on !== 'plate') return PI;
      const key = back + ' ' + k;
      if (!ends.has(key)) ends.set(key, downTo(R, lean, BELT, back, k));
      return ends.get(key);
    },
    before = (k) => end(false, k),
    behind = (k) => -end(true, k),
    under = low && [false, true].map((b) => downTo(R, lean, 0.44, b));
  if (low)
    return several(name + ' low', () => [
      strip(name + ' low 0', R, { w, t, lean, off, cloth }, () => under[0], before, 14),
      strip(name + ' low 1', R, { w, t, lean, off, cloth }, behind, () => -under[1], 14),
    ]);
  return strip(name, R, { w, t, lean, off, cloth }, behind, before, 44);
};
const strip = (key, R, { w, t, lean, off, cloth }, from, to, n) =>
  form(
    key,
    even(n, 2, 4),
    cloth
      ? at(
          [-1, -0.94, -0.8, -0.62, -0.44, -0.26, -0.08, 0.1, 0.28, 0.46, 0.64, 0.8, 0.94, 1],
          [0, 2, 4, 6, 8, 10, 11, 13],
          [0, 3, 7, 10, 13],
        )
      : at([-1, -0.96, -0.86, -0.74, 0, 0.74, 0.86, 0.96, 1], [0, 1, 4, 7, 8], [0, 4, 8]),
    (u, v, i, j) => {
      const a = lerp(from((v * w) / 2), to((v * w) / 2), u),
        e = Math.abs(v),
        fold = cloth ? pleat(v * 2.1 + 0.22 * Math.sin(a * 2 + 1) + 0.12 * Math.sin(a * 5) + 0.2) : 0,
        // (a cloth is drawn together where it goes over the shoulder; and a strap that goes round his hip was twice as broad there)
        wide = cloth ? lerp(1, 0.72, bell(a, 0.5)) : lerp(1, 0.58, bell(PI - Math.abs(a), 0.6)),
        h = e > 0.99 ? -0.002 : cloth ? 0.003 + t * fold * (1 - 0.5 * e ** 3) : t * lerp(1, 0.9, bell(e - 0.74, 0.08)),
        // (a strap over plate goes under the mail round his neck, which came through it)
        under = cloth || !key.startsWith('sling plate') ? 0 : 0.014 * bell(a, 0.44),
        [x, y, z] = line(R, lean, a, (v * w * wide) / 2, 0, off + h - under);
      return {
        at: [x, y, z],
        uv: cloth ? [v * w * 6, (a / TURN) * 16] : [v * w * 5, (a / TURN) * 7],
        c: e > 0.99 ? 0.4 : cloth ? lerp(0.62, 1.06, fold) : e > 0.94 ? 1.12 : e > 0.7 && e < 0.8 ? 0.7 : 1,
        b: 1,
        k: 0.25 * (0.5 + 0.5 * Math.sin(a * 7 + v * 2)),
        on: goes(y),
      };
    },
  );
// Where such a strap is, for something that is on it: its place, and how it is turned (the way it goes there, and the way out of him)
const placeOn = (on, fem, lean, a, h = 0) => {
  const R = outside(on, fem),
    p = line(R, lean, a, 0, 0, h),
    q = line(R, lean, a + 0.05, 0, 0, h),
    s = line(R, lean, a, 0.01, 0, h),
    sub = (m, n) => [m[0] - n[0], m[1] - n[1], m[2] - n[2]],
    norm = (m) => m.map((x) => x / Math.hypot(...m)),
    along = norm(sub(q, p)),
    across = norm(sub(s, p)),
    out = [
      along[1] * across[2] - along[2] * across[1],
      along[2] * across[0] - along[0] * across[2],
      along[0] * across[1] - along[1] * across[0],
    ];
  return { at: p.slice(0, 3), along, across, out: norm(out) };
};
// A buckle on a strap: a bent bar, square with its corners rounded, and the tongue across it
export const slingBuckleG = (on, fem, lean, a, w = 0.042) =>
  several(`sling buckle ${on} ${!!fem} ${lean} ${a} ${w}`, () => {
    const { at: p, along, across, out } = placeOn(on, fem, lean, a, 0.011),
      place = (x, y, z) => [0, 1, 2].map((i) => p[i] + across[i] * x + along[i] * y + out[i] * z),
      sq = (x) => Math.sign(x) * Math.abs(x) ** 0.45,
      g = goes(p[1]);
    return [
      form(`sling buckle bar ${on} ${!!fem} ${lean} ${a} ${w}`, even(20, 2, 5, SQUARE), even(6, 2, 3), (u, v) => {
        const b = -u * TURN,
          q = v * TURN,
          t = 0.0042;
        return {
          at: place(
            sq(Math.cos(b)) * (w * 0.5 + 0.0085 + t * Math.cos(q)),
            sq(Math.sin(b)) * (0.023 + t * Math.cos(q)),
            t * 1.15 * Math.sin(q),
          ),
          c: lerp(0.62, 1.12, 0.5 + 0.5 * Math.sin(q)),
          on: g,
        };
      }),
      fine(
        form(
          `sling buckle tongue ${on} ${!!fem} ${lean} ${a} ${w}`,
          even(5, 1, 1),
          even(2, 1, 1),
          (u, v) => {
            const b = u * TURN;
            return {
              at: place(Math.cos(b) * 0.0034, lerp(0.023, -0.027, v), 0.004 + Math.sin(b) * 0.0034),
              c: 1,
              on: g,
            };
          },
          { down: true },
        ),
      ),
    ];
  });

// ==== the ends of a cloth, hanging: `x` to one side at the top (`y1` up) and `x1` at the foot (`y0`), `w` wide there, in soft folds, clear
// of any strap
export const tail = (on, fem, x, x1, w, y0, y1, back = false, off = 0.016) => {
  const R = outside(on, fem),
    fullest = 0.42; // (over the fullest of the chest it hangs, and does not follow it in again)
  return form(
    `tail ${on} ${!!fem} ${x} ${x1} ${w} ${y0} ${y1} ${back} ${off}`,
    even(12, 2, 6),
    at([0, 0.0001, 0.03, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 1], [0, 1, 3, 5, 7, 9], [1, 5, 9]),
    (u, v, i, j) => {
      const y = lerp(y0, y1, v),
        e = u * 2 - 1,
        wide = lerp(w, w * 0.66, v),
        px = lerp(x1, x, v) + (e * wide) / 2,
        fold = pleat(e * 1.35 + 0.25 * Math.sin(v * 4 + e) + 0.3),
        z =
          Math.max(ahead(R, px, y, back), y < fullest ? ahead(R, px, fullest, back) * lerp(0.96, 1, v) : 0) +
          off +
          0.012 * (fold - 0.5) * lerp(1, 0.6, v) -
          0.004 * e * e -
          (j === 0 ? 0.006 : 0);
      return {
        at: [back ? -px : px, y + 0.006 * Math.sin(e * 3 + x * 40) * (1 - v), back ? -z : z],
        uv: [(u * w) / 0.08, y / 0.08],
        c: (j === 0 ? 0.4 : j === 2 ? 1.08 : 1) * lerp(0.62, 1.05, fold),
        b: 1,
        k: 0.2 * (1 - v),
        on: goes(y),
      };
    },
  );
};

// ==== a sergeant's sash: over his left shoulder and across to his right hip (`sling`), and tied there: the knot and its two ends, over his
// belt and whatever else is on his hip
export const RANK = -0.5; // (the angle it goes at)
export const rankTieG = (on, fem) =>
  several(`rank tie ${on} ${!!fem}`, () => {
    const R = outside(on, fem),
      a0 = -1.12, // (where on him: his right, toward the front)
      y0 = 0.125,
      place = (a, y, h) => {
        const r = R(a, Math.max(y, -0.09)) + h;
        return [Math.sin(a) * r, y, Math.cos(a) * r];
      },
      knot = form(
        `rank knot ${on} ${!!fem}`,
        even(14, 2, 4),
        at([0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1], [0, 2, 4, 6, 8], [0, 2, 4, 6, 8]),
        (u, v) => {
          const t = u * TURN,
            q = (v - 0.5) * PI,
            k = Math.cos(q) ** 0.7,
            crease = pleat(u * 3 + v * 1.4),
            o = 0.035 * k * lerp(0.86, 1.05, crease);
          return {
            at: place(a0 + (Math.cos(t) * o) / 0.24, y0 + Math.sin(q) * 0.034, 0.02 + Math.sin(t) * o * 0.75),
            uv: [u * 2, v],
            c: lerp(0.55, 1.08, crease) * lerp(0.7, 1, 0.5 + 0.5 * Math.sin(t)),
            on: [1, 0, 0],
          };
        },
        { down: true },
      ),
      end = (n, a1, w, len) =>
        form(
          `rank end ${on} ${!!fem} ${n}`,
          even(10, 2, 5),
          at([0, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.93, 0.97, 1, 1.0001], [0, 2, 4, 6, 7, 9, 10], [0, 5, 9]),
          (u, v0, i, j) => {
            const v = Math.min(1, v0),
              e = u * 2 - 1,
              y = y0 - 0.012 - len * v,
              wide = w * lerp(0.42, 1, sm(0, 0.35, v)),
              fold = pleat(e * 1.2 + 0.4 * Math.sin(v * 3 + n) + 0.35 * n),
              p = place(
                a0 + a1 * sm(0, 0.6, v) + (e * wide) / 0.24,
                y,
                0.018 + 0.006 * n + 0.014 * v + 0.012 * (fold - 0.5) - (j === 10 ? 0.006 : 0),
              );
            return {
              at: p,
              uv: [(u * w) / 0.05, (v * len) / 0.08],
              c: lerp(0.6, 1.06, fold) * (j === 10 ? 0.4 : j === 8 ? 0.72 : 1) * lerp(0.6, 1, sm(0, 0.12, v)),
              b: 1,
              k: 0.3 * v,
              on: [1, 0, 0],
            };
          },
          { down: true },
        );
    return [knot, end(0, -0.05, 0.036, 0.3), end(1, 0.2, 0.031, 0.23)];
  });

// ==== a rope coiled and worn across him, over his left shoulder and down under his right arm, and what binds it together at the shoulder.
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
export const coilG = (on, fem) => {
  const R = outside(on, fem);
  return several(`coil ${on} ${!!fem}`, () =>
    TURNS.map(([k, h, r, low], n) =>
      form(
        `coil ${on} ${!!fem} ${n}`,
        even(40, 2, 4),
        even(6, 1, 2), // (round in play: on three sides it is all edge, and the light round him takes it)
        (u, v) => {
          const a = u * TURN,
            q = -v * TURN,
            hang = low * sm(-0.1, 1, -Math.cos(a)),
            [x, y, z, e] = line(
              R,
              OVER,
              a,
              k + 0.0016 * Math.sin(a * 2 + n * 1.7),
              0.008 + h + r + hang + 0.0016 * Math.sin(a * 3 + n * 2.1) + r * Math.cos(q),
            ),
            w = r * Math.sin(q);
          return {
            at: [x + Math.cos(OVER) * w, y + Math.sin(OVER) * w, z],
            uv: [u * 17, v], // (the painting has the lay of it)
            c: lerp(0.5, 1.12, sm(-0.9, 0.7, Math.cos(q))) * lerp(0.82, 1, e[2] * 0.5 + 0.5),
            b: 1,
            k: 0.35 * (0.5 + 0.5 * Math.sin(a * 5 + n * 2)),
            on: goes(y),
          };
        },
        { down: true },
      ),
    ),
  );
};
export const coilTieG = (on, fem) => {
  const R = outside(on, fem);
  return form(
    `coil tie ${on} ${!!fem}`,
    at([0, 0.12, 0.35, 0.65, 0.88, 1], [0, 1, 2, 3, 4, 5], [0, 5]),
    even(10, 1, 2),
    (u, v) => {
      const a = lerp(0.36, 0.62, u),
        q = -v * TURN,
        sq = (x) => Math.sign(x) * Math.pow(Math.abs(x), 0.7),
        rim = u === 0 || u === 1 ? 0.9 : 1,
        // (round all of them: from under the lowest of its turns to over the highest)
        [x, y, z] = line(R, OVER, a, 0, 0.0315 + 0.0295 * rim * sq(Math.cos(q))),
        w = 0.056 * rim * sq(Math.sin(q));
      return {
        at: [x + Math.cos(OVER) * w, y + Math.sin(OVER) * w, z],
        uv: [u * 0.6, v * 2],
        c: rim < 1 ? 0.6 : 1,
        on: goes(y),
      };
    },
    { down: true },
  );
};

// ==== a tallyman's cord, over his left shoulder and across him, and on it a pale knot for each person he has taken (`n`). Its colours: the
// cord's (two of them), and the knots'.
export const tallyG = (on, fem, n) => {
  const R = outside(on, fem),
    lean = -0.66,
    r = 0.0072;
  return several(`tally ${on} ${!!fem} ${n}`, () => [
    form(
      `tally cord ${on} ${!!fem}`,
      even(44, 2, 4),
      even(5, 1, 1),
      (u, v) => {
        const a = u * TURN,
          q = -v * TURN,
          [x, y, z] = line(R, lean, a, 0.0012 * Math.sin(a * 5), 0.003 + r + r * Math.cos(q)),
          w = r * Math.sin(q);
        return {
          at: [x + Math.cos(lean) * w, y + Math.sin(lean) * w, z],
          uv: [u * 34, v],
          c: lerp(0.6, 1.15, sm(-0.9, 0.7, Math.cos(q))),
          b: 1,
          k: 0.5 + 0.5 * Math.sin(a * 6),
          on: goes(y),
        };
      },
      { down: true },
    ),
    ...Array.from({ length: n }, (_, i) => {
      const a = lerp(0.62, 2.62, ((i + 0.5) / n) ** 0.92) + 0.012 * Math.sin(i * 2.7),
        { at: p, along, across, out } = placeOn(on, fem, lean, a, 0.003 + r + 0.003),
        big = 0.94 + 0.1 * Math.sin(i * 1.9 + 1),
        g = goes(p[1]);
      return form(
        `tally knot ${on} ${!!fem} ${n} ${i}`,
        even(10, 2, [0, 3, 7, 10]), // (white on blue: from a long way off it is by these that one tells him from the others)
        even(7, [0, 1, 3, 5, 7], [0, 3, 7]),
        (u, v) => {
          // (a cord turned round and round on itself: a ball of it, longer than it is wide, waisted where the last turn goes over)
          const t = u * TURN,
            q = (v - 0.5) * PI,
            turn = pleat(v * 2.5 + u + i * 0.3),
            s = big * lerp(0.86, 1.06, turn) * Math.cos(q) ** 0.72,
            x = Math.cos(t) * 0.0172 * s,
            z = Math.sin(t) * 0.0155 * s,
            y = Math.sin(q) * 0.0205 * big;
          return {
            at: [0, 1, 2].map((m) => p[m] + across[m] * x + along[m] * y + out[m] * z),
            uv: [u * 2 + v, v * 2],
            a: 2,
            b: 2,
            c: lerp(0.5, 1.06, turn) * lerp(0.6, 1, 0.5 + 0.5 * Math.sin(t)),
            on: g,
          };
        },
      );
    }),
  ]);
};

// ==== a cloth wound twice and more round the neck, bunched and soft: the turns of it climb as they go round, with a groove between one and
// the next, and it sags in front, under the chin. Metres from the chest's joint. Under a closed helm it is a great roll (`high`); on a man
// whose face is seen it is lower and closer, or he has no neck.
const wound = (rows) =>
  rows.reduce(([r, y], [v, a, b]) => [r.push([v, a]) && r, y.push([v, b]) && y], [[], []]).map((c) => spline(c));
const HIGH = wound([
  [0, 0.112, 0.322],
  [0.1, 0.143, 0.327],
  [0.26, 0.158, 0.352],
  [0.46, 0.155, 0.385],
  [0.66, 0.136, 0.418],
  [0.82, 0.107, 0.437],
  [0.92, 0.082, 0.44],
  [1, 0.04, 0.41], // (in as far as the neck)
]);
const LOW = wound([
  [0, 0.108, 0.322],
  [0.1, 0.132, 0.326],
  [0.26, 0.141, 0.346],
  [0.46, 0.136, 0.372],
  [0.66, 0.119, 0.399],
  [0.82, 0.097, 0.417],
  [0.92, 0.077, 0.42],
  [1, 0.04, 0.395],
]);
export const neckclothG = (high) => {
  const [windR, windY] = high ? HIGH : LOW;
  return sheet(`neckcloth ${!!high}`, [56, 16], [16, 4], (u, v) => {
    const a = (u - 0.5) * PI * 2,
      way = v * 2.2 + u + 0.2 * Math.sin(a + 0.8) + 0.05 * Math.sin(a * 3), // (which turn of it this is)
      turn = Math.pow(Math.abs(Math.sin(PI * way)), 0.5),
      full = Math.pow(Math.sin(PI * Math.min(1, v * 1.02)), 0.6),
      crease = Math.cos(a * 5 + way * PI * 4 + 1.6 * Math.sin(a * 2 + 1)) + 0.45 * Math.cos(a * 13 - way * PI * 2),
      front = Math.max(0, Math.cos(a)),
      r =
        windR(v) * (1 + 0.05 * Math.exp(-(((a + 0.45) / 0.6) ** 2))) + full * (0.026 * (turn - 0.74) + 0.0024 * crease);
    return {
      at: [
        Math.sin(a) * r,
        windY(v) -
          0.022 * Math.pow(front, 1.4) * sm(0.2, 0.75, v) -
          0.012 * front * sm(0.5, 0, v) +
          0.012 * sm(0.4, -1, Math.cos(a)) * sm(0.3, 0.8, v),
        Math.cos(a) * r * 0.9 + 0.006,
      ],
      uv: [u * 12, v * 3.6],
      c: lerp(0.46, 1.06, turn) * lerp(1, 0.95 + 0.05 * crease, full) * lerp(0.6, 1, sm(1, 0.84, v)),
      b: 1,
      k: 0.12 * (1 - turn),
    };
  });
};
