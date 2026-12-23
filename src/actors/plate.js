import { armR, bendsArm, bendsLeg, bendsLegs, E, KNEE, onArm, onLeg } from './cloth.js';
import {
  at,
  bell,
  bendsTrunk,
  curves,
  EDGE,
  edged,
  even,
  fine,
  form as sheet,
  lerp,
  OFF,
  oval,
  PI,
  several,
  sm,
  TURN,
  trunkR,
} from './form.js';

// Plate armour (Dec 2026, the graphics audit). Each plate is one sheet cut to its outline and laid over what it covers (form.js), its
// edges rolled as an armourer rolls them, and dark where it goes in under the next. Colours of a plate: the steel, what its edges are
// trimmed with, and the bare metal under its paint. Metres from the joint each is named by, his left; his right is it turned over.

// (where the paint of a plate is worn through, it is the third of its colours)
const form = (key, U, V, f, o) => sheet(key, U, V, (...x) => ({ b: 2, ...f(...x) }), o);
// how a plate is at its edge, `d` metres in from it: how far the roll stands up, and how light it is (from a long way off, `OFF.far`, all
// of that is too small to be seen)
const roll = (d) => (OFF.far ? 0.0015 : 0.0036 * bell(d - 0.0052, 0.0034) - 0.0062 * bell(d, 0.0015));
const lit = (d) =>
  OFF.far
    ? 1
    : lerp(1, 1.13, bell(d - 0.005, 0.003)) * lerp(1, 0.66, bell(d - 0.0118, 0.0026)) * (d < 0.001 ? 0.42 : 1);
const STEEL = 3.2; // (repeats of the painting of steel to a metre)
// a line cut into it, along its edge
const cut = (d, at_) => (OFF.far ? 1 : 1 - 0.34 * bell(d - at_, 0.0016));
// how far in from its edge a point is: `d`, or from a long way off by where the lines of the net lie (`edged`, form.js), so that its trim is
// one band all along it
const inset = (d, u, wide, v, high) => (OFF.far ? Math.min(Math.min(u, 1 - u) * wide, Math.min(v, 1 - v) * high) : d);

// ==== the breastplate and the backplate: metres from the hips' joint; bones: hips, spine, chest
const [BW, BF, BB] = curves([
  // (half its width, how far it comes forward, and goes back; by height)
  [0.1, 0.163, 0.13, 0.121],
  [0.14, 0.164, 0.135, 0.12],
  [0.19, 0.17, 0.146, 0.124],
  [0.26, 0.183, 0.162, 0.136],
  [0.33, 0.196, 0.173, 0.148],
  [0.4, 0.204, 0.176, 0.156],
  [0.46, 0.204, 0.169, 0.158],
  [0.51, 0.195, 0.154, 0.152],
  [0.56, 0.174, 0.13, 0.139],
  [0.6, 0.146, 0.106, 0.121],
  [0.64, 0.112, 0.086, 0.1],
]);
const SLIM = 0.87; // (a woman's)
export const breastR = (fem, a, y, h = 0) => {
  const k = fem ? SLIM : 1,
    n = lerp(2.5, 2.15, sm(0.45, 0.6, y));
  return oval(a, BW(y) * k + h, BF(y) * (fem ? 0.93 : 1) + h, BB(y) * (fem ? 0.92 : 1) + h, n);
};
// the same, straight ahead of `x` (or behind): how far
export const breastZ = (fem, x, y, back, h = 0) => {
  const k = fem ? SLIM : 1,
    n = lerp(2.5, 2.15, sm(0.45, 0.6, y)),
    w = BW(y) * k + h,
    d = (back ? BB : BF)(y) * (fem ? 0.93 : 1) + h;
  return d * Math.max(0.02, 1 - Math.min(1, Math.abs(x) / w) ** n) ** (1 / n);
};
// how far round each half of it goes, by height: in at the arms, to a strap over the shoulder
const [ROUND] = curves([
    [0.1, 1.6],
    [0.38, 1.6],
    [0.42, 1.5],
    [0.46, 1.22],
    [0.5, 0.98],
    [0.55, 0.84],
    [0.64, 0.8],
  ]),
  FOOT = 0.112;
const halfG = (fem, back) => {
  const len = 0.5,
    wide = 0.55;
  return form(
    `${back ? 'back' : 'breast'}plate ${!!fem}`,
    edged(wide, 22, { near: 2, rough: 6, trim: 'both' }),
    edged(len, 14, { near: 2, rough: 3, trim: 'to' }),
    (u, v) => {
      const e = u * 2 - 1,
        yt = back ? 0.638 - 0.012 * bell(e, 0.5) : 0.632 - 0.05 * bell(e, 0.62),
        y0 = FOOT - (back ? 0 : 0.012 * bell(e, 0.3)),
        y = lerp(y0, yt, v),
        A = ROUND(y) + (back ? 0.09 : 0), // (it goes in under the breastplate at his sides)
        t = e * A,
        a = back ? PI + t : t,
        d = inset(Math.min(y - y0, yt - y, (1 - Math.abs(e)) * A * 0.18), u, wide, Math.max(v, 0.5), len),
        ridge = back
          ? -0.008 * bell(t, 0.16) * sm(0.6, 0.4, y)
          : 0.0075 * Math.exp(-Math.abs(t) / 0.12) * sm(0.1, 0.2, y) * sm(0.62, 0.52, y),
        blade = back ? 0.006 * bell(Math.abs(t) - 0.62, 0.3) * bell(y - 0.45, 0.09) : 0,
        yoke = (back ? 0.006 : 0.0025) * bell(y - 0.565, 0.055), // (over what he wears under it, where that is thickest)
        r = breastR(fem, a, y, (back ? -0.0015 : 0.004) + roll(d)) + ridge + blade + yoke,
        [b0, b1, b2] = bendsTrunk(Math.max(y, 0.17));
      return {
        at: [Math.sin(a) * r, y, Math.cos(a) * r],
        uv: [t * 0.17 * STEEL + (back ? 0.4 : 0), y * STEEL],
        a: d < EDGE ? 1 : 0,
        c:
          lit(d) *
          cut(d, 0.024) *
          cut(d, 0.028) *
          lerp(1, 0.7, bell(y - 0.45, 0.08) * sm(0.8, 1.5, Math.abs(t))) * // (under his arms)
          lerp(1, 0.78, sm(0.57, 0.63, y)) *
          lerp(1, 0.86, sm(0.2, 0.11, y)),
        on: [b0, b1, b2],
      };
    },
  );
};
export const breastplateG = (fem) => halfG(fem, false);
export const backplateG = (fem) => halfG(fem, true);

// ==== the hoops below it, each under the one above; bones: hips, thighs and shins, as a skirt's, and the spine, which the top of the first goes
// half way with (standing up over the belt as it does, it came out through a tabard as he twisted)
export const fauldG = (fem, hoops = 4) => {
  const H = 0.052,
    rows = [];
  for (let k = 0; k < hoops; k++) {
    const y = 0.128 - k * H;
    rows.push(
      [y, k * 0.0045 - 0.002, 0.36, 0],
      [y - 0.012, k * 0.0045 + 0.0015, 0.94, 0],
      [y - 0.034, k * 0.0045 + 0.005, 1, 0],
      [y - 0.05, k * 0.0045 + 0.0085, 1.14, k === hoops - 1 ? 1 : 0],
      [y - 0.055, k * 0.0045 + 0.0085, 1.1, k === hoops - 1 ? 1 : 0],
      [y - 0.0565, k * 0.0045 + 0.003, 0.34, 0],
    );
  }
  const n = rows.length - 1;
  return form(
    `fauld ${!!fem} ${hoops}`,
    even(44, 2, 4, 12),
    at(
      rows.map((_, i) => i / n),
      // (in play: the face of each and the turn of its foot; its top only if it shows, and the trim of the last)
      rows.map((_, i) => i).filter((i) => (i % 6 !== 0 || !i) && (i % 6 !== 3 || i === n - 2)),
      1,
      // (from a long way off: the top of each, in the shade of the one above, and its foot; and where the trim of the last begins)
      rows.flatMap((_, i) => (i % 6 === 1 || i % 6 === 4 || i === n - 3 ? [i / n] : [])),
    ),
    (u, v) => {
      const a = (u - 0.5) * TURN,
        j = Math.round(v * n),
        [y0, h, c0, t] = rows[j],
        c = OFF.far && j % 6 === 1 && j > 1 ? 0.42 : c0,
        y = y0 - 0.01 * Math.cos(a) * sm(0.12, -0.05, y0),
        // (its top edge lies close on the breastplate)
        r = lerp(
          trunkR(fem, a, Math.max(y, -0.09), 0.0215 + h) + 0.026 * sm(0.09, -0.08, y),
          breastR(fem, a, y, j ? 0.0105 : 0.006),
          j < 2 ? 1 : 0,
        ),
        x = Math.sin(a) * r,
        up = 0.6 * sm(0.085, 0.122, y0),
        legs = bendsLegs(x, 0.3 * y);
      return {
        at: [x, y, Math.cos(a) * r],
        uv: [u * 3.6, y * STEEL + Math.floor(j / 6) * 0.37],
        a: t,
        c: c * lerp(1, 0.84, bell(Math.abs(Math.sin(a)) - 1, 0.25)),
        on: [legs[0] - up, ...legs.slice(1), up],
      };
    },
    { down: true },
  );
};

// ==== the shoulder: a cop over the joint and two lames down his arm under it; bones: a sleeve's. `pad`: how big
export const pauldronG = (pad = 1) =>
  several('pauldron ' + pad, () =>
    [
      // (from and to along the arm, how far round to the front and to the back, how far off, how much smaller at its foot)
      [-0.022, 0.108, 1.92, 2.05, 0.022, 0.004],
      [0.092, 0.142, 1.75, 1.85, 0.0205, 0.002],
      [0.128, 0.176, 1.6, 1.7, 0.0165, 0.0015],
    ].map(([s0, s1, front, back, off, out], n) =>
      form(
        `pauldron ${pad} ${n}`,
        edged(0.24, 14, { near: 2, rough: 7 }),
        n
          ? edged(0.05, 3, { from: false, near: 3, rough: 1, trim: 'to' })
          : edged(0.13, 9, { near: 2, rough: 3, trim: 'both' }),
        (u, v) => {
          const e = u * 2 - 1,
            k = Math.abs(e),
            b = lerp(front, -back, u),
            // (its ends are rounded: narrower there)
            mid = lerp(s0, s1, n ? 0.35 : 0.52),
            taper = n ? 1 - 0.32 * k ** 4 : 1 - 0.4 * k ** 3.2,
            s = mid + (lerp(s0, s1, v) - mid) * taper,
            d = inset(
              Math.min((1 - k) * 0.12, (1 - v) * (s1 - s0) * taper, n ? 1 : v * (s1 - s0) * taper),
              0.5,
              1,
              n ? Math.max(v, 0.5) : v,
              n ? 0.05 : 0.13,
            ),
            dome = n ? 0 : 0.012 * bell(s - 0.05, 0.05) * bell(b - 0.1, 1.5),
            h =
              (off + dome) * lerp(1, pad, 0.75) +
              out * v +
              roll(d) +
              (n ? 0 : 0.004 * Math.exp(-Math.abs(s - 0.055) / 0.008)),
            p = onArm(b, s, h);
          return {
            at: p,
            uv: [b * 0.2, s * STEEL + n * 0.3],
            a: d < EDGE ? 1 : 0,
            c:
              lit(d) *
              (n ? lerp(OFF.far ? 0.62 : 0.32, 1, sm(0.05, 0.42, v)) : cut(d, 0.02)) *
              lerp(1, 0.8, sm(1.0, 1.9, Math.abs(b))),
            on: bendsArm(lerp(0.052, 0.115, n / 2) + (n ? 0 : 0.012 * (v - 0.5))),
          };
        },
        { down: true },
      ),
    ),
  );
// the outside of his upper arm, between the last of those and the elbow
export const rerebraceG = () =>
  form(
    'rerebrace',
    edged(0.19, 10, { near: 2, rough: 5 }),
    edged(0.085, 3, { from: false, near: 3, rough: 1 }),
    (u, v) => {
      const e = u * 2 - 1,
        s = lerp(0.16, 0.25, v),
        d = Math.min((1 - Math.abs(e)) * 0.095, (1 - v) * 0.09),
        p = onArm(-e * 1.75 - 0.15, s, 0.0115 + roll(d) + 0.004 * Math.exp(-Math.abs(e) / 0.1));
      return { at: p, uv: [e * 0.3, s * STEEL], c: lit(d) * lerp(0.5, 1, sm(0.165, 0.19, s)), on: bendsArm(s) };
    },
    { down: true },
  );
// the cop of his elbow, with a wing over the outside of it: metres from the elbow's joint; it hangs on the joint between (form.js)
export const couterG = (wing = 1) =>
  form(
    'couter ' + wing,
    edged(0.26, 16, { near: 2, rough: 6 }),
    edged(0.1, 8, { near: 2, rough: 2, trim: 'both' }),
    (u, v) => {
      const e = u * 2 - 1,
        b = lerp(0.95, -2.75, u), // (from the front of its outside, round the back, to the inside)
        fan = bell(b - 0.05, 0.62),
        t = v * 2 - 1,
        half = (0.04 + 0.024 * wing * fan) * (1 - 0.34 * Math.abs(e) ** 5),
        s = E + t * half,
        d = inset(Math.min((1 - Math.abs(e)) * 0.13, (1 - Math.abs(t)) * half), 0.5, 1, v, 0.1),
        point = bell(b + PI / 2, 0.8),
        h =
          0.0125 +
          0.017 * point * bell(t, 0.55) +
          0.02 * wing * fan * sm(0, 0.7, 1 - 0.4 * t * t) +
          roll(d) +
          0.005 * Math.exp(-Math.abs(t) / 0.09),
        [x, y, z] = onArm(b, s, h);
      return {
        at: [x, y + ELB, z],
        uv: [b * 0.2, s * STEEL],
        a: d < EDGE ? 1 : 0,
        c: lit(d) * lerp(1, 0.84, 1 - point) * lerp(1, 1.08, fan),
      };
    },
    { down: true },
  );
const ELB = 0.27;
// his forearm, a tube: metres from the elbow's joint
export const vambraceG = () =>
  form(
    'vambrace',
    even(20, 2, 4, 7),
    edged(0.15, 6, { near: 2, rough: 1, trim: 'from' }),
    (u, v) => {
      const b = PI - u * TURN,
        y = lerp(-0.052, -0.2, v),
        d = Math.min(v, 1 - v) * 0.148,
        r = armR(b, E - y) + 0.0085 + roll(d) + 0.0028 * Math.exp(-Math.abs(b - 0.2) / 0.12);
      return {
        at: [Math.cos(b) * r, y, Math.sin(b) * r],
        uv: [u * 0.9, y * STEEL],
        a: d < EDGE && v < 0.5 ? 1 : 0,
        c: lit(d) * lerp(0.76, 1, 0.5 + 0.5 * Math.cos(b)) * lerp(1, 0.6, bell(Math.abs(b) - PI, 0.05)),
      };
    },
    { down: true },
  );
// the cuff of his gauntlet, wide at the top: metres from the elbow's joint; bones: forearm, hand
export const cuffG = () =>
  form(
    'gauntlet cuff',
    even(22, 2, 4, 7),
    edged(0.115, 6, { to: false, near: 2, rough: 1, trim: 'from' }),
    (u, v) => {
      const b = PI - u * TURN,
        y0 = -0.142 - 0.012 * Math.cos(b),
        y = lerp(y0, -0.258, v),
        d = OFF.far ? v * 0.115 : y0 - y,
        r = armR(b, E - y) + lerp(0.0275, 0.0105, sm(0, 0.8, v)) + roll(d) + 0.0035 * bell(v - 0.86, 0.05),
        k = sm(0.55, 1, v) * 0.7;
      return {
        at: [Math.cos(b) * r, y, Math.sin(b) * r],
        uv: [u * 1.1, y * STEEL],
        a: d < EDGE ? 1 : 0,
        c: lit(d) * cut(d, 0.021) * lerp(1, 0.66, bell(v - 0.78, 0.035)) * lerp(0.8, 1, 0.5 + 0.5 * Math.cos(b)),
        on: [1 - k, k],
      };
    },
    { down: true },
  );

// ==== his leg, as his trousers are (metres from the thigh's joint; bones: hips, thigh, between, shin): the front of the thigh
export const cuisseG = (fat = 1) =>
  form(
    'cuisse' + fat,
    edged(0.28, 12, { near: 2, rough: 6 }),
    edged(0.26, 7, { near: 2, rough: 1, trim: 'from' }),
    (u, v) => {
      const e = u * 2 - 1,
        b = 0.18 + e * 1.85,
        s0 = 0.142 + 0.018 * e * e - 0.012 * e, // (well up under the mail, and no farther: it came out through that as he raised his knee)
        s = lerp(s0, 0.355, v),
        d = inset(Math.min((1 - Math.abs(e)) * 0.14, s - s0, 0.355 - s), 0.5, 1, v, 0.26),
        p = onLeg(b, s, 0.0135 + roll(d) + 0.0055 * Math.exp(-Math.abs(e) / 0.09), fat);
      return {
        at: p,
        uv: [e * 0.45, s * STEEL],
        a: d < EDGE && v < 0.5 ? 1 : 0,
        c: lit(d) * cut(d, 0.022) * lerp(1, 0.74, sm(0.4, 1, Math.abs(e))) * lerp(0.62, 1, sm(0.14, 0.23, s)),
        on: bendsLeg(s),
      };
    },
    { down: true },
  );
// the cop of his knee, and a wing on the outside of it: metres from the knee's joint; it hangs on the joint between
export const poleynG = (fat = 1, wing = 1) =>
  form(
    `poleyn ${fat} ${wing}`,
    edged(0.26, 14, { near: 2, rough: 6 }),
    edged(0.12, 10, { near: 2, rough: 2, trim: 'both' }),
    (u, v) => {
      const e = u * 2 - 1,
        b = 0.22 + e * 1.95,
        fan = bell(b - 1.62, 0.5),
        t = v * 2 - 1,
        half = (0.05 + 0.02 * wing * fan) * (1 - 0.3 * Math.abs(e) ** 5),
        s = KNEE + t * half,
        d = inset(Math.min((1 - Math.abs(e)) * 0.13, (1 - Math.abs(t)) * half), 0.5, 1, v, 0.12),
        point = bell(b, 0.85),
        h =
          0.0145 +
          0.02 * point * bell(t, 0.55) +
          0.02 * wing * fan +
          roll(d) +
          0.0045 * Math.exp(-Math.abs(t) / 0.08) * sm(1.7, 0.9, Math.abs(b)) -
          0.003 * bell(Math.abs(t) - 0.62, 0.07),
        [x, y, z] = onLeg(b, s, h, fat);
      return {
        at: [x, y + KNEE, z],
        uv: [b * 0.24, s * STEEL],
        a: d < EDGE ? 1 : 0,
        c: lit(d) * lerp(1, 0.7, bell(Math.abs(t) - 0.62, 0.06)) * lerp(0.86, 1, point),
      };
    },
    { down: true },
  );
// his shin and calf, all round
// (`foot`: how far down they come)
export const greavesG = (fat = 1, foot = 0.8) =>
  form(
    `greaves ${fat} ${foot}`,
    even(22, 2, 4, 8),
    edged(0.32, 10, { near: 2, rough: 3, trim: 'both' }),
    (u, v) => {
      const b = u * TURN - PI,
        s0 = 0.468 - 0.012 * bell(b, 0.9),
        s = lerp(s0, foot, v),
        d = inset(Math.min(s - s0, foot - s), 0.5, 1, v, 0.32),
        side = bell(Math.abs(b) - PI / 2, 0.05),
        p = onLeg(b, s, 0.0085 + roll(d) + 0.0065 * Math.exp(-Math.abs(b) / 0.16) * sm(0.8, 0.72, s), fat);
      return {
        at: p,
        uv: [u * 1.1, s * STEEL],
        a: d < EDGE ? 1 : 0,
        c:
          lit(d) *
          cut(d, 0.02) *
          lerp(1, 0.58, side) *
          lerp(0.8, 1, 0.5 + 0.5 * Math.sin(b)) *
          lerp(0.7, 1, sm(0.465, 0.5, s)),
        on: bendsLeg(s),
      };
    },
    { down: true },
  );

// what his legs are strapped in with: across the back of his thigh twice, behind the knee, and twice round his calf. Colours: leather's.
export const legStrapsG = (fat = 1) =>
  several('leg straps' + fat, () =>
    [
      // (how far down; from and to round him, by the back; how far off his leg)
      [0.165, 1.95, 4.68, 0.015],
      [0.3, 1.95, 4.68, 0.015],
      [KNEE, 2.1, 4.6, 0.0165],
      [0.54, 1.45, 4.85, 0.0135],
      [0.69, 1.45, 4.85, 0.0125],
    ].map(([s0, b0, b1, h], n) =>
      fine(
        sheet(
          `leg strap ${fat} ${n}`,
          even(12, 2),
          at([-1, -0.9, 0, 0.9, 1], [0, 2, 4]),
          (u, v) => {
            const b = lerp(b0, b1, u),
              e = Math.abs(v),
              s = s0 + v * 0.011;
            return {
              at: onLeg(b, s, h + (e > 0.95 ? -0.004 : 0.0015), fat),
              uv: [u * 0.9, v * 0.06 + n * 0.2],
              c: e > 0.95 ? 0.45 : e > 0.8 ? 1.1 : 0.92,
              b: 1,
              k: 0.15,
              on: bendsLeg(s),
            };
          },
          { down: true },
        ),
        { mid: true },
      ),
    ),
  );

// ==== a gorget: a plate lying on his chest and shoulders over the breastplate, and a collar standing up out of it round his neck; metres
// from the hips' joint; bones: chest, neck
const GORGET = [
  // (how far up it: height, how far off what it lies on, shade, trimmed; the last ones stand clear of it, and are how wide)
  [0, 0.0035, 0.4, 1],
  [0.002, 0.0115, 1.12, 1],
  [0.006, 0.0125, 1.1, 1],
  [0.0105, 0.0095, 0.7],
  [0.03, 0.009, 0.98],
  [0.052, 0.009, 1],
];
export const gorgetG = (fem) =>
  form(
    'gorget' + !!fem,
    even(36, 2, 4),
    at([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], [0, 2, 3, 5, 6, 8, 10, 11], 1, [1, 2, 3, 5, 8, 9, 10]),
    (u, j) => {
      const a = (u - 0.5) * TURN,
        k = fem ? SLIM : 1,
        front = 0.5 + 0.5 * Math.cos(a),
        // (its lower edge: to a point on his breast, up over the shoulders, and down again between the blades of them)
        foot = 0.585 - 0.052 * bell(a, 0.62) - 0.03 * bell(PI - Math.abs(a), 0.8),
        neck = [
          // (the bend of it, and the collar: height, half its width, how far before and behind)
          [0.63, 0.104, 0.09, 0.1, 0.86],
          [0.645, 0.09, 0.084, 0.095, 0.96],
          [0.668, 0.0865, 0.084, 0.095, 1.02],
          [0.684, 0.089, 0.088, 0.098, 0.8],
          [0.6885, 0.0945, 0.093, 0.103, 1.14, 1],
          [0.69, 0.0905, 0.089, 0.099, 0.5, 1],
        ][j - 6];
      if (neck) {
        const [y, w, f, b, c, t = 0] = neck,
          n = 0.6 * sm(0.63, 0.685, y);
        return {
          at: [Math.sin(a) * oval(a, w * k, f, b, 2.1), y - 0.014 * front, Math.cos(a) * oval(a, w * k, f, b, 2.1)],
          uv: [u * 2.2, y * STEEL],
          a: t,
          c,
          on: [1 - n, n],
        };
      }
      const [up, h, c, t = 0] = GORGET[j],
        // (from a long way off its trim ends in one line, and no groove is seen inside of it)
        off = OFF.far && j === 3,
        y = lerp(foot, 0.62, (off ? 0.0075 : up) / 0.056),
        r = breastR(fem, a, Math.min(y, 0.622), h + 0.004) + 0.004 * Math.exp(-Math.abs(a) / 0.12);
      return {
        at: [Math.sin(a) * r, y, Math.cos(a) * r],
        uv: [u * 2.6, y * STEEL],
        a: t,
        c: off ? 1 : c,
        on: [1, 0],
      };
    },
  );
// a mark on his breast, in what he is trimmed with: a lozenge with a smaller one sunk in it, and a rib running down from it to the belt
export const badgeG = (fem) =>
  several('badge' + !!fem, () => {
    const out = (x, y, h) => breastZ(fem, x, y, false, h + 0.003) + 0.0075 * Math.exp(-Math.abs(x) / 0.02),
      E = [-1, -0.97, -0.84, -0.56, -0.5, 0, 0.5, 0.56, 0.84, 0.97, 1],
      line = at(E, [0, 2, 3, 5, 7, 8, 10], [0, 5, 10]);
    return [
      sheet('badge lozenge' + !!fem, line, line, (p, q) => {
        const x = ((p - q) / 2) * 0.046,
          y = 0.468 + ((p + q) / 2) * 0.07,
          m = Math.max(Math.abs(p), Math.abs(q)),
          h = m > 0.99 ? -0.001 : m > 0.95 ? 0.006 : m > 0.8 ? 0.0085 : m > 0.55 ? 0.0085 : m > 0.4 ? 0.0055 : 0.0105;
        return {
          at: [x, y, out(x, y, h)],
          uv: [x * 4, y * 4],
          c: m > 0.99 ? 0.5 : m > 0.95 ? 0.95 : m > 0.55 ? 1.14 : m > 0.4 ? 0.62 : 1.05,
          on: bendsTrunk(y),
        };
      }),
      sheet('badge rib' + !!fem, at([-1, -0.7, 0, 0.7, 1], [0, 2, 4], [0, 2, 4]), even(10, 2, 5), (e, v) => {
        const y = lerp(0.108, 0.402, v),
          x = e * lerp(0.0045, 0.0085, bell(v - 1, 0.25)),
          k = Math.abs(e);
        return {
          at: [x, y, out(x, y, k > 0.9 ? -0.002 : k > 0.5 ? 0.004 : 0.0066)],
          uv: [x * 4, y * 4],
          c: k > 0.9 ? 0.5 : k > 0.5 ? 0.92 : 1.16,
          on: bendsTrunk(Math.max(y, 0.17)),
        };
      }),
    ];
  });
