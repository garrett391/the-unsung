import { ANKLE, onLeg } from './cloth.js';
import { at, bell, clamp, curves, even, form, lerp, PI, several, sm, TURN } from './form.js';

// What is on a foot (Dec 2026, the graphics audit): a shoe, the foot of a boot (its leg is in cloth.js), and an iron shoe over one. The
// leather is one sheet: from the middle of the sole out to its edge, round that, up the sides of the foot, and in over the instep to the
// ankle. Metres from the ankle's joint, his left foot. Colours: the leather, and the dust on it, or the steel.
const SOLE = -0.0685,
  WELT = SOLE + 0.0125, // (the top of the sole, where the upper is sewn to it)
  MID = 0.06, // (the middle of the foot, fore and aft, and half its length)
  HALF = 0.13;
// how wide the sole is, half of it, and how far over to the inside its middle is
const [WIDE, OVER] = curves([
  [-0.07, 0.031, 0],
  [-0.035, 0.0365, 0],
  [0.005, 0.0355, 0.0015],
  [0.045, 0.0395, 0.003],
  [0.085, 0.0475, 0.001],
  [0.12, 0.0465, -0.002],
  [0.155, 0.04, -0.005],
  [0.19, 0.03, -0.008],
]);
// a place on the edge of it, by the angle round it (0 the toe, a quarter turn the outside of it)
const edge = (a) => {
  const z = MID + HALF * Math.cos(a),
    s = Math.sin(a);
  return [OVER(z) + WIDE(z) * Math.sign(s) * Math.abs(s) ** 0.72, z];
};
// How the leather goes from there to the ankle: how far in, and how far up, before, at the sides, and behind.
const UP = 9,
  FRONT = [
    [0, 0.012, 0.055, 0.17, 0.33, 0.5, 0.66, 0.8, 0.92, 1],
    [0, 0.1, 0.2, 0.275, 0.34, 0.42, 0.54, 0.69, 0.86, 1],
  ],
  SIDE = [
    [0, -0.03, -0.02, 0.06, 0.2, 0.38, 0.58, 0.78, 0.93, 1],
    [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.61, 0.73, 0.86, 1],
  ],
  HEEL = [
    [0, -0.12, -0.2, -0.16, 0.02, 0.26, 0.52, 0.77, 0.93, 1],
    [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.61, 0.73, 0.86, 1],
  ];
// Where it ends, which is by what goes into it: how high that is over the ankle's joint, and how far off his leg it stands there. The leg of a
// boot goes in under it, and so does the end of a binding; a greave comes down over it.
const TOPS = {
  boot: [0.078, 0.0128],
  shoe: [0.048, 0.013],
  bronze: [0.062, 0.003],
  greaved: [0.034, 0.0015],
};
const ringOf = (kind, fat) => {
  const [y, h] = TOPS[kind];
  return (a) => {
    const p = onLeg(a, ANKLE - y, h, fat);
    return [p[0], y, p[2]];
  };
};
const upper = (a, j, ring) => {
  const f = Math.max(0, Math.cos(a)) ** 1.2,
    h = Math.max(0, -Math.cos(a)) ** 1.5,
    mix = (k) => FRONT[k][j] * f + HEEL[k][j] * h + SIDE[k][j] * (1 - f - h),
    [x0, z0] = edge(a),
    [x1, y1, z1] = ring(a),
    s = mix(0);
  return [lerp(x0, x1, s), lerp(WELT, y1, mix(1)), lerp(z0, z1, s)];
};
const UNDER = [
  // (the sole: how much of its outline, how far out from that, how high, and its shade)
  [0.02, 0, SOLE + 0.0015, 0.5],
  [0.6, 0, SOLE + 0.001, 0.5],
  [0.97, 0, SOLE, 0.46],
  [1, 0.0022, SOLE + 0.0022, 0.44],
  [1, 0.0036, SOLE + 0.0065, 0.5],
  [1, 0.003, SOLE + 0.0112, 0.62],
  [1, 0.0012, WELT, 0.3],
];
// (bones: his shin, his foot)
export const shoeG = (kind, fat = 1, steel) => {
  const n = UNDER.length,
    ring = ringOf(kind, fat);
  return form(
    `shoe ${kind} ${fat} ${!!steel}`,
    even(34, 2, 4),
    at(
      Array.from({ length: n + UP + 1 }, (_, j) => j),
      [0, 2, 4, 6, 8, 10, 12, 14, 16],
      [0, 3, 9, 12, 16],
    ),
    (u, j) => {
      const a = (u - 0.5) * TURN;
      if (j < n) {
        const [k, out, y, c] = UNDER[j],
          [x, z] = edge(a),
          l = Math.hypot(x, z - MID) || 1,
          r = k + out / l;
        return {
          at: [x * r, y, MID + (z - MID) * r],
          uv: [x * 4, z * 4],
          b: steel ? 0 : 1,
          k: steel ? 0 : 0.35,
          c,
          on: [0, 1],
        };
      }
      const [x, y, z] = upper(a, j - n, ring),
        up = clamp((y - WELT) / 0.1, 0, 1),
        low = sm(TOPS[kind][0], -0.005, y), // (its top goes with his shin)
        // (where it has bent: across the toes, and in front of the ankle; and where it is sewn, at the arch of the foot)
        toes = bell(z - 0.094 - 0.12 * Math.abs(x), 0.009) * sm(0.1, 0.3, up),
        toes2 = bell(z - 0.116 - 0.16 * Math.abs(x), 0.007) * sm(0.1, 0.3, up),
        ankle =
          Math.max(bell(y + 0.002 - 0.5 * (z - 0.05), 0.0055), bell(y - 0.02 - 0.5 * (z - 0.05), 0.005)) *
          sm(0, 0.04, z),
        sewn = bell(Math.abs(a) - 1.62 - 0.3 * up, 0.05) * (steel ? 0 : 1),
        bent = Math.max(toes, 0.7 * toes2, 0.8 * ankle),
        l = Math.hypot(x, z - MID * 0.4) || 1,
        out = -0.0022 * bent - 0.0008 * sewn + 0.0012 * bell(Math.abs(a) - 1.75 - 0.3 * up, 0.08);
      return {
        at: [x + (x / l) * out, y + (z > 0.04 ? out : 0), z + ((z - MID * 0.4) / l) * out * 0.4],
        uv: [u * 2.2, up * 0.5 + 0.2],
        b: steel ? 0 : 1,
        k: steel ? 0 : clamp(0.1 + 0.55 * sm(0.45, 0, up) + 0.2 * sm(0.08, 0.17, z), 0, 1),
        c:
          (j === n ? 0.45 : 1) *
          lerp(1, 0.5, bent) *
          lerp(1, 0.6, sewn) *
          lerp(0.78, 1.04, sm(0, 0.35, up)) *
          (j === n + UP ? 0.5 : 1),
        on: [1 - low, low],
      };
    },
  );
};

// An iron shoe over it: a cap on the toes and five plates across the foot, each over the edge of the one before it. `STEP`: how far back from
// the toe each begins (as FRONT has it).
const STEP = [0.3, 0.45, 0.59, 0.72, 0.84],
  LAMES = [
    // (how far back, how far off the leather, its shade)
    [0, 0.004, 0.6],
    [0.02, 0.0058, 1],
    [0.09, 0.0064, 1.04],
    [0.19, 0.0062, 1],
    ...STEP.flatMap((s, i) => [
      [s - 0.004, 0.0052, 0.62],
      [s, 0.0056, 0.4],
      [s + 0.006, 0.0088, 1.16],
      [s + 0.045, 0.0078, 1.02],
      ...(i === STEP.length - 1 ? [[0.965, 0.0072, 0.96]] : []),
    ]),
    [0.99, 0.0086, 1.14],
    [0.994, 0.004, 0.4],
  ],
  [HIGH, BACK] = curves(FRONT[0].map((s, j) => [s, FRONT[1][j], s]));
export const sabatonG = (fat = 1) =>
  several('sabaton' + fat, () => [
    shoeG('greaved', fat, true),
    form(
      'sabaton lames',
      even(15, 3, 5),
      at(
        LAMES.map((_, j) => j),
        LAMES.map((_, j) => j).filter(
          (j) => j === 0 || j === 2 || (j > 3 && (j - 4) % 4 !== 3) || j === LAMES.length - 1,
        ),
        [0, 2, 8, 16, LAMES.length - 1],
      ),
      (u, j) => {
        const [s, off, c] = LAMES[j],
          e = u * 2 - 1,
          k = Math.abs(e),
          z = MID + HALF - (MID + HALF - 0.041) * BACK(s) + off * sm(0.12, 0, s),
          t = clamp((z - MID) / (HALF + off), -1, 1),
          w = WIDE(Math.min(0.19, z)) * (1 - t * t) ** 0.36 + off,
          y1 = lerp(WELT, 0.045, HIGH(s)) + off,
          y0 = WELT + 0.002 + 0.03 * sm(0.72, 1, s), // (it opens over the ankle)
          rib = bell(e, 0.09) * 0.0016,
          x = OVER(z) + w * Math.sign(e) * Math.sin((k * PI) / 2) ** 0.86;
        return {
          // (the plates come forward at the middle)
          at: [x, lerp(y0, y1 + rib, Math.cos((k * PI) / 2) ** 0.62), z - 0.012 * k * k * sm(0.1, 0.4, s)],
          uv: [e * 0.16, z * 3.2],
          a: 1,
          b: 1,
          c: c * lerp(1, 0.72, sm(0.6, 1, k)) * lerp(1, 1.1, bell(e, 0.09)),
          on: [0, 1],
        };
      },
    ),
  ]);
