import {
  at,
  bell,
  bendsTrunk,
  clamp,
  curves,
  dust,
  edged,
  even,
  fine,
  form,
  lerp,
  OFF,
  onTrunk,
  oval,
  parts,
  PI,
  pleat,
  several,
  sm,
  TURN,
  trunkR,
} from './form.js';

// What people wear who are not in armour, and what men in armour wear under it (Dec 2026, the graphics audit): a tunic and its skirt, a
// robe, sleeves, trousers, boots, a sash, a mantle, a leather jack, and the skin that shows between them. Each is one sheet laid on the
// shape of a man (form.js), with folds of its own, the shade of them laid in (`c`), dust in it from the road (`k`, towards a second,
// dustier colour), and one weave. It bends with him as skin does: `on` says how much of a point goes with each of the joints its material
// is given (`bones`).
export const WEAVE = 0.08; // (a repeat of the weave, in metres: gfx/coats.js)
export const BELT = 0.085; // (where he is belted, over the hips' joint)
// the dirt of the road, more of it low down
const dirt = (x, y, z, low = 0) => clamp(0.34 * dust(x, y, z) + low, 0, 1);
// round him, from the back by his right to the back again: the lines closer together in front
const about = (u) => {
  const t = u - 0.5;
  return TURN * (t - 0.055 * Math.sin(TURN * t));
};

// ==== the tunic, from under the belt to the neck: metres from the hips' joint; bones: hips, spine, chest, and what is between each
// shoulder and its arm (his left, his right)
const gather = (a, y) =>
  pleat((13 * a) / TURN + 0.4 * Math.sin(a * 2 + 2) + 0.3 * Math.sin(y * 11) * Math.cos(a + 0.6) + 0.5);
const drag = (a, y) => pleat((5 * a) / TURN + 2.2 * y * Math.sin(a) + 0.4 * Math.sin(a * 3 + 0.6) + 0.5);
const SHIRT_Y = [
  0, 0.05, 0.078, 0.1, 0.118, 0.138, 0.166, 0.2, 0.24, 0.285, 0.335, 0.385, 0.43, 0.47, 0.505, 0.535, 0.562, 0.585,
  0.605, 0.623, 0.639, 0.653, 0.664, 0.671, 0.672, 0.66,
];
// `drop`: how far it is open down the front; `top`: only the neck of it, where something else covers the rest
export const shirtG = (fem, drop = 0.05, top) =>
  form(
    `shirt ${!!fem} ${drop} ${!!top}`,
    even(64, 2, 4),
    top
      ? at(SHIRT_Y.slice(11), [0, 3, 5, 7, 9, 11, 12, 14], [0, 5, 8, 12])
      : at(SHIRT_Y, [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 23, 25], [0, 3, 6, 10, 13, 16, 19, 23]),
    (u, y0, i, j) => {
      const a = about(u),
        hem = j - (top ? 11 : 22), // (its last rows are the edge of it, turned in)
        open = 0.042 * bell(a, 0.62) + drop * bell(a, 0.13) + 0.012 * bell(a, 1.4),
        y = y0 - open * sm(0.52, 0.665, y0),
        low = sm(0.33, 0.14, y), // (gathered in at the belt, plain over the chest)
        // (it hangs a little over the top of his belt, and goes in close behind it)
        blouse = bell(y - 0.152, 0.05),
        tuck = sm(0.106, 0.14, y),
        g = gather(a, y),
        d = drag(a, y),
        up = sm(0.5, 0.62, y),
        side = Math.abs(Math.sin(a)),
        h =
          lerp(0.008, lerp(0.012, 0.0065, up) + 0.016 * blouse, tuck) +
          0.013 * low * (g - 0.55) * sm(0.108, 0.145, y) +
          0.007 * (1 - low) * (1 - up) * (d - 0.55) -
          // (under something else: in at his shoulder blades, and all of it a little, or it comes through a leather coat in a row of teeth)
          (top
            ? 0.006 * bell(y - 0.52, 0.11) * sm(0.2, -0.4, Math.cos(a)) +
              0.006 * sm(0.6, 0.54, y0) +
              0.006 * sm(0.49, 0.4, y0)
            : 0) +
          0.0022 * up * (pleat((17 * a) / TURN + 0.5) - 0.5) +
          (hem === 1 ? 0.0032 : hem === 2 ? 0.001 : hem === 3 ? -0.009 : 0),
        [x, , z] = onTrunk(fem, a, y, h),
        c =
          lerp(1, g ** 0.7, 0.6 * low) *
          lerp(1, d ** 0.8, 0.32 * (1 - low) * (1 - up)) *
          lerp(0.55, 1, sm(0.075, 0.12, y)) * // (in under the belt)
          lerp(1, 0.62, bell(y - 0.45, 0.1) * sm(0.8, 0.99, side)) * // (under his arms)
          lerp(1, 0.8, sm(0.6, 0.665, y) * sm(-0.2, 0.8, Math.cos(a))) * // (under his chin)
          (hem === 0 ? 0.86 : hem === 1 ? 1.12 : hem > 1 ? 0.5 : 1),
        arm = 0.42 * sm(0.45, 0.56, y) * sm(0.64, 0.56, y) * sm(0.7, 0.98, side),
        [b0, b1, b2] = bendsTrunk(y);
      return {
        at: [x, y, z],
        uv: [u * 13, y / WEAVE],
        c,
        b: 1,
        k: dirt(x, y, z, 0.16 * low),
        on: [b0, b1, b2 * (1 - arm), x > 0 ? b2 * arm : 0, x > 0 ? 0 : b2 * arm],
      };
    },
  );
// the skin at its neck: the pit of the throat and the two bones either side of it; bones: chest, neck
export const throatG = (fem) =>
  form(
    'throat' + !!fem,
    even(18, 2, 6),
    at([0.52, 0.55, 0.572, 0.59, 0.604, 0.617, 0.629, 0.641, 0.655], 2, [0, 4, 8]),
    (u, y) => {
      const a = lerp(-1.25, 1.25, u),
        x = Math.sin(a),
        top = sm(0.612, 0.65, y),
        dim = sm(0.592, 0.63, y), // (the shade under his jaw, as his neck is painted: without it two tones met in a line)
        r = trunkR(fem, a, y) - 0.001,
        w = fem ? 0.0465 : 0.0575,
        neck = oval(a, w, w * 0.98, 0.06, 2) - 0.0005,
        ridge = 0.602 + 0.05 * Math.abs(x) ** 1.5,
        bone = bell(y - ridge, 0.0075) * sm(0.1, 0.3, Math.abs(x)),
        pit = bell(a, 0.2) * bell(y - 0.622, 0.014),
        // (well in under the shirt either side of the opening: an arm across him draws the shirt in over his shoulder, and it came through)
        in_ = 0.032 * sm(0.4, 0.75, Math.abs(a)) * sm(0.625, 0.585, y),
        R = lerp(r + 0.003 * bone - 0.007 * pit, neck, top) - in_;
      return {
        at: [Math.sin(a) * R, y, Math.cos(a) * R - 0.016 * top],
        uv: [u, y],
        c:
          lerp(1, 1.1, bone) *
          lerp(1, 0.66, pit) *
          lerp(0.94, 0.88 - 0.16 * sm(0.45, 0.95, Math.abs(x)), dim) *
          lerp(1, 0.84, bell(y - ridge + 0.014, 0.009)) *
          lerp(0.72, 1, sm(0.53, 0.57, y)),
        b: 1,
        k: 0.62 * dim,
        on: [1 - 0.5 * top, 0.5 * top],
      };
    },
  );

// ==== the skirt of it, below the belt, and a long robe's; bones: hips, his left thigh and shin, his right
// (`least`: how much of it goes with the legs at any rate, over something that does)
export const bendsLegs = (x, y, knee = -0.45, least = 0, soft = 0.09) => {
  const leg = Math.max(sm(-0.02, 0.24, -y), least),
    l = leg * sm(-0.11, 0.11, x),
    r = leg - l,
    k = sm(-knee - soft, -knee + soft, -y);
  return [1 - leg, l * (1 - k), l * k, r * (1 - k), r * k];
};
// ...and of a long robe: before him and behind him it goes with neither leg, but with what hangs between them (`panel`, form.js); bones: those
// five, then the front of it above the knee and below, then the back
export const bendsRobe = (a, x, y) => {
  const legs = bendsLegs(x, y, -0.45, 0, 0.19), // (over a knee it bends in a curve)
    c = Math.cos(a),
    front = sm(0.1, 0.75, c),
    back = sm(0.1, 0.75, -c),
    own = 1 - front - back,
    up = legs[1] + legs[3],
    low = legs[2] + legs[4];
  return [legs[0], ...legs.slice(1).map((k) => k * own), up * front, low * front, up * back, low * back];
};
// `len`: how far down it comes from the hips' joint; `flare`: how far out it stands at the hem; `n`: how many folds; `off`: how far it is
// off him at the belt
const skirtR = (fem, a, y, len, flare, n, off) => {
  const v = clamp((BELT - y) / (len + BELT), 0, 1),
    crease = pleat((n * a) / TURN + 0.35 * Math.sin(a * 2 + 0.8) + 0.12 * Math.sin(y * 9) * Math.sin(a * 3 + 1)),
    deep = 0.005 + (0.01 + 0.19 * flare) * v ** 0.9,
    body = trunkR(fem, a, Math.max(y, -0.09), off);
  return [
    body + flare * Math.sin((v * PI) / 2) + deep * (crease - 0.6) + 0.1 * flare * v * Math.sin(a * 3 + 1),
    crease,
    v,
  ];
};
// (`under`: what is over it, where it is drawn in: it came out through that as he bent, or knelt. 'coat': a leather coat comes down over
// the top of it; 'cloth': a cloth hangs before and behind)
const drawnIn = {
  coat: (a, y) => 0.012 * sm(-0.11, -0.05, y),
  cloth: (a, y) => 0.018 * sm(0.62, 0.4, Math.abs(Math.sin(a))) * sm(0.02, -0.08, y),
};
export const skirtG = (fem, len, flare, n, { rows = 12, off = 0.011, soil = 0.7, under, robe } = {}) =>
  form(
    `skirt ${!!fem} ${len} ${flare} ${n} ${rows} ${off} ${soil} ${under} ${!!robe}`,
    even(n * 8, 2, 4),
    at(
      [...Array.from({ length: rows + 1 }, (_, i) => i / rows), 1.001, 0.93],
      Array.from({ length: rows >> 1 }, (_, i) => i * 2).concat(rows, rows + 1, rows + 2),
      [0, 2, rows >> 1, rows],
    ),
    (u, v0, i, j) => {
      const a = (u - 0.5) * TURN,
        lip = j === rows + 1,
        inn = j > rows + 1, // (its last row goes up inside it: it is thick, and dark in there)
        hem = -len - 0.012 * Math.sin(a * 2 + 0.6) - 0.009 * Math.sin(a * 7 + 2) * Math.sin(a * 3),
        y = lerp(BELT, hem, Math.min(1, v0)),
        [r, crease, v] = skirtR(fem, a, y, len, flare, n, off),
        R = r + (lip ? -0.004 : inn ? -0.012 : 0) - (under ? drawnIn[under](a, y) : 0),
        x = Math.sin(a) * R,
        z = Math.cos(a) * R;
      return {
        at: [x, y - (lip ? 0.003 : 0), z],
        uv: [u * Math.round((TURN * (0.17 + flare)) / WEAVE), y / WEAVE],
        c:
          lerp(1, crease ** 0.8, 0.4 + 0.3 * v) *
          lerp(0.5, 1, sm(0, 0.14, v)) *
          (inn ? 0.3 : lip ? 0.5 : j === rows ? 1.06 : j === rows - 1 ? 0.86 : 1),
        b: 1,
        k: dirt(x, y, z, 0.5 * soil * sm(0.45, 1, v)),
        on: robe ? bendsRobe(a, x, y) : bendsLegs(x, y),
      };
    },
    { down: true },
  );

// ==== a sleeve: metres from the shoulder's joint, for his left arm (his right is it turned over). It starts out sideways from inside the
// tunic, bends down over the shoulder, and goes on down the arm; bones: chest, what is between it and the arm, the arm, what is between
// that and the forearm, the forearm.
const BEND = 0.07; // (how sharp the turn of it is)
export const ELBOW = 0.27;
const TOP = -0.086; // (how high the end of the bend is, over the joint)
export const ARC = (BEND * PI) / 2;
export const E = ARC + ELBOW + TOP; // (where the elbow is along it)
// How far along it (metres, from where it starts): the middle of it there, and which way it is going
const along = (s) => {
  if (s >= ARC) return { x: 0, y: TOP - (s - ARC), t: PI / 2 };
  const t = s / BEND;
  return { x: -BEND + Math.sin(t) * BEND, y: TOP + Math.cos(t) * BEND, t };
};
// How far out an arm is: outside (over the shoulder), inside (the armpit), before and behind; by how far along
const ARM = curves([
  [0, 0.046, 0.05, 0.062, 0.06],
  [0.037, 0.053, 0.044, 0.062, 0.061],
  [0.073, 0.0565, 0.03, 0.059, 0.059],
  [0.11, 0.0505, 0.047, 0.0545, 0.0535],
  [0.165, 0.0465, 0.046, 0.0505, 0.05],
  [0.22, 0.0425, 0.0445, 0.047, 0.046],
  [0.28, 0.0405, 0.041, 0.042, 0.044],
  [0.34, 0.0425, 0.0425, 0.0425, 0.043],
  [0.4, 0.041, 0.0405, 0.0405, 0.041],
  // (a wrist is broad from the thumb's side to the other, and thin from the back of the hand to the palm)
  [0.48, 0.0315, 0.031, 0.034, 0.034],
  [0.545, 0.0225, 0.022, 0.0295, 0.029],
  [0.6, 0.0198, 0.0195, 0.0282, 0.0278],
]);
export const armR = (b, s) => {
  const [o, i, f, k] = ARM.map((c) => c(s)),
    c = Math.cos(b),
    n = Math.sin(b);
  return 1 / Math.hypot(c / (c > 0 ? o : i), n / (n > 0 ? f : k));
};
// a place on it: `b` round it (0 its outside, a quarter turn its front), `s` along it, `h` off it
export const onArm = (b, s, h = 0) => {
  const { x, y, t } = along(s),
    r = armR(b, s) + h,
    o = Math.cos(b) * r;
  return [x + Math.sin(t) * o, y + Math.cos(t) * o, Math.sin(b) * r];
};
export const bendsArm = (s, by = 0.085) => {
  const out = sm(-0.01, 0.075, s), // (from his chest to between)
    down = sm(0.045, 0.16, s), // (and to the arm)
    half = sm(E - 0.085, E - 0.005, s),
    low = sm(E + 0.005, E + by, s);
  return [1 - out, out * (1 - down), out * down * (1 - half), half * (1 - low), low];
};
// `len`: how far along it ends; `wide`: how much cloth there is in it; `cuff`: how it ends (a roll of it, or 0: a plain hem); `close`: how
// far it is off him at the least; `by`: how far below his elbow it is all his forearm's (soon, for one that goes into a plate there);
// `opens`: a gown's, close at the shoulder and wider all the way to the hand (so much more there, in metres)
export const sleeveG = (len, wide, cuff, close = 0.0055, by = 0.085, opens = 0) => {
  const n = 22;
  return form(
    `sleeve ${len} ${wide} ${cuff} ${close} ${by} ${opens}`,
    even(28, 2, 4),
    at(
      [...Array.from({ length: n + 1 }, (_, i) => (i / n) ** 1.05), 1.0001, 1.0002, 1.0003, 1.0004],
      [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 23, 24, 26], // (23: the top of the roll it ends in)
      [0, 3, 6, 9, 13, 17, 22, 26],
    ),
    (u, v, i, j) => {
      const b = PI - u * TURN, // (its seam is on the inside)
        end = Math.max(0, j - n), // (its last rows: the cuff)
        s = Math.min(1, v) * len,
        near = bell(s - E, 0.06) * (0.5 - 0.5 * Math.sin(b - 0.5)), // (bunched where the elbow bends)
        full = sm(0.07, 0.21, s),
        long = pleat((7 * b) / TURN + 0.5 * Math.sin(b * 2 + 1) + 1.3 * s + 0.24 * Math.sin(s * 40) * Math.cos(b)),
        slack = pleat(s * 21 + 0.9 * Math.sin(b + 1) + 0.3 * Math.sin(b * 2 + 0.4)),
        pull = pleat(s * 9 + 0.8 * Math.cos(b - 0.7)), // (drawn up over the shoulder)
        roll = (cuff ? [0, 0.006, 0.007, 0.001, -0.01] : [0, 0.001, -0.003, -0.008, -0.013])[end],
        h =
          close +
          wide * full * (0.55 + 0.45 * sm(0.1, len, s)) +
          opens * sm(E - 0.06, len, s) * (0.75 - 0.25 * Math.cos(b * 2)) + // (it hangs flat against his side)
          (0.2 * close + 0.4 * wide) * full * (long - 0.55) +
          0.5 * (close + wide) * near * (slack - 0.5) +
          0.0035 * (1 - full) * (pull - 0.5) +
          roll -
          (by < 0.06 ? 0.0115 * sm(E + 0.018, E + by, s) : 0), // (drawn in, to go under the plate)
        back = (cuff ? [0, -0.012, 0.022, 0.03, 0.012] : [0, 0.001, 0, -0.01, -0.03])[end],
        p = onArm(b, s + back, h);
      return {
        at: p,
        uv: [u * 5, s / WEAVE + end * 0.05],
        c:
          lerp(1, long ** 0.75, 0.55 * full) *
          lerp(1, slack ** 0.7, 0.5 * near) *
          lerp(1, pull ** 0.8, 0.22 * (1 - full)) *
          lerp(0.45, 1, sm(0.0, 0.045, s)) *
          lerp(0.8, 1, 0.5 + 0.5 * Math.cos(b)) * // (darker on the side by his ribs)
          (cuff ? [0.66, 0.8, 1.1, 1.02, 0.4] : [1, 0.96, 0.5, 0.26, 0.12])[end],
        b: 1,
        k: dirt(p[0] + 3, p[1], p[2], 0.25 * sm(0.2, len, s)),
        on: bendsArm(s, by),
      };
    },
    { down: true },
  );
};
// ==== a bare forearm, from inside the sleeve to the wrist: metres from the elbow's joint, his left
// a band of cloth tied round his arm over whatever is on it, above the elbow
export const stripeG = () =>
  form(
    'stripe',
    even(26, 2, 4),
    at([-1, -0.94, -0.7, -0.35, 0, 0.35, 0.7, 0.94, 1], [0, 1, 3, 5, 7, 8], [0, 1, 4, 7, 8]),
    (u, v, i, j) => {
      const b = PI - u * TURN,
        s = E - 0.088 + v * 0.036 + 0.004 * Math.sin(b * 2 + 1),
        k = Math.abs(v),
        fold = pleat(v * 1.3 + 0.3 * Math.sin(b * 2) + 0.12 * Math.sin(b * 5)),
        h = 0.0165 + (k > 0.98 ? -0.007 : 0.0045 * (1 - k ** 4) + 0.0035 * (fold - 0.5)),
        p = onArm(b, s, h);
      return {
        at: p,
        uv: [u * 4, v * 0.45],
        c: (k > 0.98 ? 0.4 : k > 0.9 ? 1.1 : 1) * lerp(0.7, 1.04, fold),
        b: 1,
        k: dirt(p[0], p[1], p[2]),
        on: bendsArm(s),
      };
    },
    { down: true },
  );
export const forearmG = () =>
  form(
    'forearm',
    even(16, 2, 4),
    even(14, 2, 7),
    (u, v) => {
      const b = u * TURN - PI,
        y = lerp(0.03, -0.262, v),
        k = armR(b, E - y),
        // (the long muscles, front and outside, and the tendons at the wrist)
        m = bell(y + 0.07, 0.05) * (0.0035 * Math.cos(b - 0.9) + 0.002 * Math.cos(b * 2 + 0.6)),
        t = bell(y + 0.225, 0.03) * 0.0014 * bell(((b + PI * 1.5) % TURN) - PI, 0.3),
        // (it goes in under the skin of the hand at the wrist, where there is a crease)
        r = (k + m + t) * lerp(1, 0.9, sm(-0.244, -0.262, y));
      return {
        at: [Math.cos(b) * r, y, Math.sin(b) * r],
        uv: [u, v],
        c:
          lerp(lerp(0.82, 1.03, 0.5 + 0.5 * Math.cos(b - 0.4)), 1, sm(-0.17, -0.235, y)) *
          lerp(0.55, 1, sm(0.015, -0.03, y)) *
          lerp(1, 0.9, bell(y + 0.13, 0.02)),
      };
    },
    { down: false },
  );

// ==== trousers, his left leg: metres from the thigh's joint, down to below the knee, where a boot or a binding has them; bones: hips, thigh,
// between, shin
const LEG = curves([
  // (outside, inside, before, behind; and how far the middle of it is to the back)
  [-0.07, 0.07, 0.07, 0.085, 0.1, 0.004],
  [0, 0.082, 0.078, 0.088, 0.1, 0.004],
  [0.07, 0.081, 0.075, 0.086, 0.093, 0.002],
  [0.16, 0.074, 0.069, 0.081, 0.081, 0],
  [0.26, 0.063, 0.059, 0.07, 0.066, -0.002],
  [0.35, 0.054, 0.052, 0.058, 0.054, -0.002],
  [0.42, 0.051, 0.05, 0.056, 0.049, 0.002],
  [0.48, 0.049, 0.049, 0.047, 0.055, 0.006],
  [0.55, 0.052, 0.052, 0.045, 0.062, 0.012],
  [0.62, 0.048, 0.046, 0.042, 0.055, 0.012],
  [0.7, 0.038, 0.037, 0.037, 0.041, 0.008],
  [0.77, 0.032, 0.033, 0.037, 0.037, 0.004],
  [0.82, 0.032, 0.033, 0.04, 0.041, 0.004],
]);
const legR = (b, s) => {
  const [o, i, f, k] = LEG.map((c) => c(s)),
    c = Math.sin(b),
    n = Math.cos(b);
  return 1 / Math.hypot(c / (c > 0 ? o : i), n / (n > 0 ? f : k));
};
// a place on his left leg: `b` round it (0 its front, a quarter turn its outside), `s` down it from the thigh's joint, `h` off it
export const onLeg = (b, s, h = 0, fat = 1) => {
  const r = legR(b, s) * fat + h;
  return [Math.sin(b) * r, -s, Math.cos(b) * r - LEG[4](s)];
};
export const KNEE = 0.42,
  ANKLE = 0.8;
export const bendsLeg = (s) => {
  const leg = sm(-0.05, 0.09, s),
    half = sm(KNEE - 0.1, KNEE - 0.005, s),
    low = sm(KNEE + 0.005, KNEE + 0.1, s);
  return [1 - leg, leg * (1 - half), half * (1 - low), low];
};
// `len`: how far down; `wide`: how much cloth; `fat`: how thick his legs are
// (`slip`: it goes in under what is over its foot, a greave, and does not blouse there. The front of his thigh is drawn in a little near the
// top, where a tunic is over it: it came out through that as he knelt)
export const trouserG = (len, wide, fat = 1, slip) =>
  form(
    `trouser ${len} ${wide} ${fat} ${!!slip}`,
    even(24, 2, 4),
    at(parts(24), 2, [0, 4, 8, 12, 16, 19, 22, 24]),
    (u, v) => {
      const b = u * TURN - PI,
        s = lerp(-0.05, len, v),
        long = pleat((6 * b) / TURN + 0.45 * Math.sin(b * 2 + 0.7) + 0.9 * s + 0.2 * Math.sin(s * 30)),
        knee = bell(s - KNEE, 0.07),
        behind = 0.5 - 0.5 * Math.cos(b),
        ring = pleat(s * 17 + 0.7 * Math.cos(b + 0.4) + 0.3 * Math.sin(b * 2)),
        tuck = bell(s - (len - 0.05), 0.03), // (it blouses over what holds it at the foot)
        h =
          0.006 +
          wide * (0.35 + 0.65 * sm(0.05, 0.35, s)) +
          (0.004 + 0.3 * wide) * (long - 0.55) * sm(0.02, 0.15, s) +
          0.009 * knee * behind * (ring - 0.5) +
          (slip ? 0 : 0.9 * wide * tuck) -
          0.026 * bell(s - 0.12, 0.08) * Math.max(0, Math.cos(b)) ** 0.7 -
          (0.01 + wide) * sm(len - (slip ? 0.05 : 0.02), len - (slip ? 0.03 : 0), s),
        p = onLeg(b, s, h, fat);
      return {
        at: p,
        uv: [u * 6, s / WEAVE],
        c:
          lerp(1, long ** 0.75, 0.5) *
          lerp(1, ring ** 0.7, 0.45 * knee * behind) *
          lerp(0.62, 1, sm(0, 0.2, s)) *
          lerp(1, 0.5, sm(len - 0.03, len, s)) *
          lerp(0.8, 1, 0.5 + 0.5 * Math.sin(b)), // (darker between his legs)
        b: 1,
        k: dirt(p[0], p[1], p[2] + 2, 0.3 * sm(0.2, 0.6, s)),
        on: bendsLeg(s),
      };
    },
    { down: true },
  );

// ==== the leg of a soft boot, from its top, turned down below the knee, to inside the foot of it (hands.js); as his trousers are.
// Its colours: the leather, the dust on it, and the inside of it, which shows where it is turned down.
// (`under`: a guard is laced over it, and it lies flat)
export const bootG = (fat = 1, under) => {
  const T = 0.478, // (its top)
    rows = [
      // (how far down, how far off his leg, its shade; and whether it is the inside of the leather)
      [T + 0.045, 0.002, 0.3, 1],
      [T + 0.004, 0.009, 0.62, 1],
      [T, 0.0125, 1.05, 1],
      [T + 0.004, 0.0165, 1.06, 1],
      [T + 0.03, 0.0195, 0.98, 1],
      [T + 0.056, 0.0225, 0.96, 1],
      [T + 0.06, 0.0215, 0.7, 1],
      [T + 0.057, 0.014, 0.34, 0],
      [T + 0.075, 0.012, 0.74, 0],
      ...[0.575, 0.6, 0.62, 0.638, 0.654, 0.668, 0.681, 0.693, 0.704, 0.715, 0.728, 0.745].map((s) => [
        s,
        0.0115,
        1,
        0,
      ]),
    ],
    n = rows.length - 1;
  return form(
    'boot' + fat + !!under,
    even(22, 2, 4, 6),
    at(
      rows.map((_, i) => i / n),
      [1, 3, 5, 7, 9, 11, 13, 15, 17, 20],
      1,
      [2, 5, 7, 12, 16, 20].map((i) => i / n),
    ),
    (u, v, i, j) => {
      const b = u * TURN - PI,
        [s, h, c0, inn] = rows[j],
        c = OFF.far ? Math.max(c0, 0.85) : c0, // (from a long way off the shade under its cuff is not seen)
        low = sm(0.58, 0.68, s) * sm(0.725, 0.7, s), // (it sinks in folds over the ankle, and goes in at the top of the foot of it: feet.js)
        sag = OFF.far ? 0.45 : pleat(s * 24 + 0.55 * Math.cos(b + 0.3) + 0.28 * Math.sin(b * 2 + 1)),
        soft = pleat(s * 7 + 0.4 * Math.sin(b + 2)),
        wave = j > 1 && j < 8 ? 0.006 * Math.sin(b * 2 + 0.5) : 0,
        p = onLeg(
          b,
          s + wave,
          // (what is turned down of it lies flat too: it came out over the guard)
          (under ? Math.min(h, 0.0095) - 0.003 : h + 0.009 * low * (sag - 0.45) + 0.004 * (1 - inn) * (soft - 0.5)) -
            0.005 * sm(0.718, 0.732, s),
          fat,
        );
      return {
        at: p,
        uv: [u * 2 + s * 0.6, s * 4],
        a: inn ? 2 : 0,
        b: 1,
        k: dirt(p[0], p[1], p[2], 0.55 * sm(0.6, 0.8, s)),
        c: c * lerp(1, sag ** 0.7, 0.6 * low) * lerp(1, soft, 0.18 * (1 - inn)) * lerp(0.8, 1, 0.5 + 0.5 * Math.sin(b)),
        on: bendsLeg(s),
      };
    },
    { down: true },
  );
};

// ==== limbs bound in strips of cloth: each turn laps the one below it. The painting has the laps (`strips`, gfx/coats.js), and close to
// they stand off him too. `of(b, s, h)`: a place on what is bound; from `s0` to `s1` along it, `n` turns.
const boundG = (key, of, s0, s1, n, around, on) =>
  form(
    key,
    even(16, 2, 4),
    even(n * 4, 4, n * 2),
    (u, v) => {
      const b = u * TURN - PI,
        s = lerp(s0, s1, v),
        t = v * n + u,
        k = t - Math.floor(t),
        p = of(b, s, 0.0025 + 0.0035 * sm(0, 0.75, k) * (1 - sm(0.9, 1, k)));
      return {
        at: p,
        uv: [u * around, t],
        c: lerp(0.72, 1.02, sm(0, 0.3, k)) * lerp(1, 0.75, sm(0.9, 1, k)) * lerp(0.8, 1, 0.5 + 0.5 * Math.sin(b)),
        b: 1,
        k: dirt(p[0], p[1], p[2] + 1, 0.2 * v),
        on: on?.(s),
      };
    },
    { down: true },
  );
// his left shin, from below the knee to the ankle: metres from the thigh's joint, as his trousers are
export const boundShinG = (fat = 1) =>
  boundG('bound shin' + fat, (b, s, h) => onLeg(b, s, h, fat), 0.5, 0.775, 8, 4, bendsLeg);
// his left forearm: metres from the elbow's joint
export const boundArmG = () =>
  boundG(
    'bound arm',
    (b, y, h) => {
      const r = armR(PI / 2 - b, E + y) + h + 0.0025; // (clear of the arm in it, which is cut into other faces than it)
      return [Math.sin(b) * r, -y, Math.cos(b) * r];
    },
    -0.01,
    0.243,
    8,
    3,
  );

// ==== a sash, wound three times round him over the tunic and knotted on his left hip; metres from the hips' joint; bones: hips, thighs and
// shins, as the skirt's. `turnG`: a strip of cloth round an oval, gathered along its length
const turnG = (key, on, [y0, w, lift, tip, seed], n = 48) =>
  form(key, even(n, 2, 4), at([-1, -0.86, -0.5, 0, 0.5, 0.86, 1], [0, 1, 3, 5, 6], [0, 3, 6]), (u, v) => {
    const a = (u - 0.5) * TURN,
      swell = Math.pow(Math.max(0, 1 - v * v), 0.42),
      fold = pleat(1.4 * v + 0.25 * Math.sin(a * 2 + seed) + 0.14 * Math.sin(a * 5 + seed * 2.1)),
      y =
        y0 +
        v * w * (1 + 0.14 * Math.sin(a + seed * 1.7)) +
        tip * Math.sin(a + seed) +
        0.003 * Math.sin(a * 2 + seed * 3),
      r = on(a, y) + lift + 0.013 * swell * (0.66 + 0.34 * fold) - 0.004 * (1 - swell),
      p = [Math.sin(a) * r, y, Math.cos(a) * r];
    return {
      at: p,
      uv: [u * 14, v * 0.4 + seed * 0.3],
      c: lerp(0.36, 1, Math.pow(swell, 0.8)) * lerp(0.7, 1, fold),
      b: 1,
      k: dirt(p[0], p[1] * 2, p[2]),
      on: [1, 0, 0, 0, 0],
    };
  });
// the end of one, hanging: `a0` where from, round him; `w` half its width at the foot, `len` how long, `lift` over what is under it
const fallG = (key, fem, a0, w, len, lift, seed, robe, off = 0.011) =>
  form(
    key,
    even(8, 2, 4),
    at(parts(14), 2, [0, 4, 8, 11, 14]),
    (i, s) => {
      const e = i * 2 - 1,
        y = lerp(BELT, BELT - 0.02 - len + 0.03 * e, s),
        fold = pleat(1.2 * e + 0.25 * Math.sin(s * 4 + seed)),
        a = a0 + 0.05 * Math.sin(s * 3 + seed) + (e * lerp(0.02, w, s ** 0.6)) / 0.2,
        r =
          trunkR(fem, a, Math.max(y, -0.09), off) +
          0.055 * Math.sin((clamp((BELT - y) / 0.42, 0, 1) * PI) / 2) +
          lift +
          0.012 +
          0.01 * fold,
        x = Math.sin(a) * r,
        z = Math.cos(a) * r;
      return {
        at: [x, y, z],
        uv: [i * 1.2, s * len * 12],
        c: lerp(0.5, 1, fold) * lerp(0.5, 1, sm(0, 0.2, s)),
        b: 1,
        k: dirt(x, y, z, 0.3 * s),
        on: robe ? bendsRobe(a, x, y) : bendsLegs(x, y),
      };
    },
    { down: true },
  );
// a knot: a cushion of cloth with one turn of it drawn tight across the middle
const knotG = (key, r, a0, size = 1) =>
  form(key, even(20, 2, 4), even(12, 2, 4), (u, v) => {
    const t = u * TURN,
      e = lerp(-1.5, 1.5, v),
      o = Math.cos(e),
      x = Math.sin(t) * o, // (across it, up it, and out from him: -1 to 1)
      y = Math.sin(e),
      z = Math.cos(t) * o,
      band = sm(0.42, 0.3, Math.abs(x + 0.12 * y)),
      side = bell(Math.abs(x + 0.12 * y) - 0.42, 0.1),
      crease = pleat(y * 1.6 + 0.5 * x + 0.3),
      k = size * (1 + 0.14 * band - 0.12 * side + 0.09 * (1 - band) * (crease - 0.6)),
      px = x * 0.039 * k,
      py = y * 0.031 * k,
      pz = z * 0.024 * k;
    return {
      at: [Math.sin(a0) * (r + pz) + Math.cos(a0) * px, BELT + py, Math.cos(a0) * (r + pz) - Math.sin(a0) * px],
      uv: [x * 0.5 + 0.5, y * 0.4],
      c: lerp(1, 0.48, side) * lerp(1, crease, 0.35 * (1 - band)) * lerp(0.7, 1.04, 0.5 + 0.5 * y),
      b: 1,
      k: 0.1,
      on: [1, 0, 0, 0, 0],
    };
  });
const TIED = 0.8; // (where, round him)
export const sashG = (fem) =>
  several('sash' + !!fem, () => {
    const on = (a, y) => trunkR(fem, a, y, 0.012);
    return [
      turnG('sash 0' + !!fem, on, [BELT - 0.025, 0.026, 0.002, 0.004, 3]),
      turnG('sash 1' + !!fem, on, [BELT + 0.023, 0.025, 0.003, -0.006, 8]),
      turnG('sash 2' + !!fem, on, [BELT, 0.022, 0.0075, -0.013, 12]),
      knotG('sash knot' + !!fem, on(TIED, BELT) + 0.026, TIED),
    ];
  });
// (its two ends, which are seen from both sides; `robe`: over a long one)
export const sashEndsG = (fem, robe) =>
  several(`sash ends${!!fem} ${!!robe}`, () => [
    fallG(`sash end a${!!fem} ${!!robe}`, fem, TIED - 0.1, 0.045, 0.32, 0, 1, robe),
    fallG(`sash end b${!!fem} ${!!robe}`, fem, TIED + 0.13, 0.038, 0.23, 0.005, 5, robe),
  ]);

// ==== a short cape over his shoulders, closed at the throat, in folds from there; metres from the hips' joint; bones: chest, and what is
// between each shoulder and its arm. `over`: how much wider than a man in a tunic he is (armour)
const CAPE = curves([
  // (half its width, how far it comes forward and goes back, how high; by how far down its length)
  [0, 0.074, 0.064, 0.084, 0.662],
  [0.05, 0.08, 0.07, 0.09, 0.656],
  [0.16, 0.118, 0.092, 0.108, 0.636],
  [0.32, 0.188, 0.124, 0.135, 0.607],
  [0.48, 0.25, 0.152, 0.156, 0.566],
  [0.6, 0.28, 0.17, 0.168, 0.515],
  [0.8, 0.297, 0.188, 0.182, 0.425],
  [1, 0.304, 0.2, 0.194, 0.345],
]);
// (how far out it is at angle `a` and height `y`, at the tops of its folds: for what lies over it)
const CAPE_R = curves([
  [0.3, 0.306, 0.203, 0.197],
  [0.325, 0.304, 0.2, 0.194],
  [0.4, 0.297, 0.188, 0.182],
  [0.495, 0.28, 0.17, 0.168],
  [0.554, 0.25, 0.152, 0.156],
  [0.603, 0.188, 0.124, 0.135],
  [0.635, 0.118, 0.092, 0.108],
  [0.656, 0.08, 0.07, 0.09],
]);
export const capeletR = (a, y) => {
  const [w, f, b] = CAPE_R.map((c) => c(Math.min(0.656, Math.max(0.3, y))));
  return oval(a, w, f, b, 2.15) + 0.4 * lerp(0.03, 0.004, sm(0.33, 0.63, y));
};
export const capeletG = (over = 0) => {
  const rows = 14;
  return form(
    'capelet' + over,
    even(72, 2, 4),
    at(
      [...Array.from({ length: rows + 1 }, (_, i) => i / rows), 1.001, 0.94],
      [0, 1, 3, 5, 7, 9, 11, 14, 16],
      [0, 3, 6, 9, 14],
    ),
    (u, v0, i, j) => {
      const a = (u - 0.5) * TURN,
        v = Math.min(1, v0),
        lip = j === rows + 1,
        inn = j > rows + 1,
        [w, f, b, h] = CAPE.map((c) => c(v)),
        side = Math.sin(a) ** 2,
        fold = pleat((11 * a) / TURN + 0.4 * Math.sin(a * 2 + 1.3) + 0.16 * Math.sin(v * 5) * Math.sin(a * 3) + 0.5),
        deep = (0.004 + 0.026 * v ** 1.4) * lerp(1, 0.55, side * sm(0.75, 0.45, v)),
        r =
          oval(a, w + over * sm(0.08, 0.36, v), f + 0.7 * over * sm(0, 0.5, v), b + 0.7 * over * sm(0, 0.5, v), 2.15) +
          deep * (fold - 0.6),
        R = r + (lip ? -0.004 : inn ? -0.013 : 0) + (j === 1 ? 0.004 : 0) + (over ? 0 : 0.0055 * sm(0.36, 0.2, v)), // (clear of the collar under it, which came out in the hollows of its folds)
        y =
          h +
          0.85 * over * sm(0.12, 0.34, v) * side +
          1.6 * over * sm(0.45, 1, v) * side * side -
          0.03 * v * v * (1 - side) -
          0.007 * v * Math.sin(a * 5 + 1) -
          (lip ? 0.003 : 0),
        x = Math.sin(a) * R,
        z = Math.cos(a) * R,
        arm = 0.7 * sm(0.35, 0.85, v) * sm(0.35, 0.95, Math.abs(Math.sin(a))),
        lies = (1 - arm) * sm(0.2, 0.9, v);
      return {
        at: [x, y, z],
        uv: [u * 22, (v * 0.42) / WEAVE],
        c:
          lerp(1, fold ** 0.8, 0.3 + 0.42 * sm(0.1, 0.9, v)) *
          (inn ? 0.3 : lip ? 0.5 : j === 0 ? 0.55 : j === 1 ? 1.08 : j === 2 ? 0.84 : 1),
        b: 1,
        k: dirt(x, y, z, 0.12 * v),
        on: [1 - arm - lies, x > 0 ? arm : 0, x > 0 ? 0 : arm, lies],
      };
    },
    { down: true },
  );
};

// ==== a leather jack over the tunic, closed down the front, to the hips; as the tunic is, and the hem of it with his thighs
const JACK_Y = [
  -0.092,
  -0.09,
  -0.083,
  -0.04,
  0.02,
  BELT - 0.01,
  0.13,
  0.19,
  0.25,
  0.31,
  0.37,
  0.43,
  0.48,
  0.525,
  0.56,
  0.59,
  0.611,
  0.617,
  0.62,
  0.616,
];
// how far its skirt goes with his thighs
export const jackLeg = (y) => 0.6 * sm(0, -0.1, y);
const jackR = (fem, a, y) =>
  trunkR(fem, a, Math.max(y, -0.09), 0.0165 + 0.012 * bell(y - 0.15, 0.09)) +
  0.058 * sm(BELT, -0.09, y) -
  0.004 * bell(y - BELT, 0.02);
// (where its panels are sewn)
const SEAMS = [-2.3, -0.95, 0.95, 2.3];
export const jackG = (fem) =>
  form(
    'jack' + !!fem,
    even(56, 2, 4),
    at(JACK_Y, [0, 2, 3, 5, 7, 9, 11, 13, 15, 17, 19], [0, 3, 6, 10, 14, 17]),
    (u, y0, i, j) => {
      const a = about(u),
        n = JACK_Y.length - 1,
        open = 0.055 * bell(a, 0.75) + 0.03 * bell(a, 0.24),
        y = y0 - open * sm(0.5, 0.615, y0),
        lap = sm(0.05, 0.12, a) * sm(0.5, 0.2, a), // (his left side of it laps over the right)
        edge = bell(a - 0.075, 0.03),
        seam = Math.max(...SEAMS.map((s) => bell(a - s, 0.035))),
        wear = pleat(y * 6 + 0.5 * Math.sin(a * 2)),
        top = j - (n - 3), // (its last rows: the neck of it, bound)
        foot = j < 3 ? 2 - j : 0,
        h =
          0.0045 * lap -
          0.0025 * seam +
          0.003 * (wear - 0.5) * sm(0.45, 0.2, y) +
          (top === 1 ? 0.0035 : top === 2 ? 0.001 : top === 3 ? -0.01 : 0) +
          (foot === 1 ? 0.0035 : foot === 2 ? -0.004 : 0),
        r = jackR(fem, a, y) + h,
        x = Math.sin(a) * r,
        z = Math.cos(a) * r,
        side = Math.abs(Math.sin(a)),
        leg = jackLeg(y),
        left = leg * sm(-0.11, 0.11, x), // (as the cloth that may hang over it does: a split down the middle came out through that)
        [b0, b1, b2] = bendsTrunk(y);
      return {
        at: [x, y, z],
        uv: [u * 4, y * 4],
        c:
          lerp(1, 0.56, seam) *
          lerp(1, 0.6, edge * sm(0.075, 0.05, a)) *
          lerp(1, 1.12, edge * sm(0.07, 0.1, a)) *
          lerp(1, wear, 0.16) *
          lerp(1, 0.6, bell(y - 0.44, 0.09) * sm(0.8, 0.99, side)) *
          lerp(1, 0.7, bell(y - BELT, 0.03)) *
          (top === 0 ? 0.8 : top === 1 ? 1.2 : top > 1 ? 0.45 : 1) *
          (foot === 1 ? 1.16 : foot === 2 ? 0.4 : 1),
        b: 1,
        k: dirt(x, y, z, 0.2 * sm(0.2, -0.1, y)),
        on: [b0 * (1 - leg), b1, b2, left, leg - left],
      };
    },
  );
// what closes it: four short straps across the front, and the studs of them
export const claspsG = (fem) =>
  several('clasps' + !!fem, () =>
    [0.46, 0.36, 0.26, 0.17].flatMap((y) => [
      form(`clasp ${!!fem} ${y}`, even(6, 3, 6), at([-1, -0.8, 0.8, 1], [0, 3], [0, 3]), (u, v) => {
        const a = lerp(-0.17, 0.26, u),
          flat = Math.abs(v) < 0.9 ? 1 : 0,
          end = u === 0 || u === 1 ? 0 : 1,
          r = jackR(fem, a, y) + 0.0045 * sm(0.05, 0.12, a) + (flat && end ? 0.0055 : 0.001);
        return { at: [Math.sin(a) * r, y + v * 0.011, Math.cos(a) * r], uv: [u, v], c: flat && end ? 1 : 0.5 };
      }),
      ...[-0.13, 0.21].map((a) =>
        fine(studG(`stud ${!!fem} ${y} ${a}`, a, jackR(fem, a, y) + (a > 0 ? 0.0095 : 0.005), y)),
      ),
    ]),
  );
// a stud: the head of one, facing outward at angle `a`
const studG = (key, a, r, y, size = 0.006) =>
  form(key, even(7, 1, 1), at([1, 0.6, 0], 1, 1), (u, v) => {
    const t = u * TURN,
      o = v * size,
      lift = (1 - v * v) * size * 0.6;
    return {
      at: [
        Math.sin(a) * (r + lift) + Math.cos(a) * Math.cos(t) * o,
        y + Math.sin(t) * o,
        Math.cos(a) * (r + lift) - Math.sin(a) * Math.cos(t) * o,
      ],
      a: 1,
      c: v === 1 ? 0.7 : v ? 1 : 1.2,
    };
  });
// a cap of it on the shoulder, open under the arm; as a sleeve is
export const capG = () =>
  form(
    'cap',
    edged(0.27, 14, { near: 2, rough: 6 }),
    edged(0.15, 6, { from: false, near: 2, rough: 3 }),
    (u, v) => {
      const b = lerp(2.05, -2.05, u),
        s = lerp(0.004, 0.158 - 0.012 * (b / 2.05) ** 2, v),
        d = OFF.far ? 1 : Math.min(Math.min(u, 1 - u) * 0.27, (1 - v) * 0.15), // (how far from its edge)
        roll = 0.0035 * bell(d - 0.005, 0.004) - 0.006 * bell(d, 0.0016),
        sewn = bell(d - 0.015, 0.0022),
        h = 0.0165 + 0.006 * sm(0.03, 0.12, s) + roll - 0.0015 * sewn,
        p = onArm(b, s, h);
      return {
        at: p,
        uv: [u * 1.3, v * 0.7],
        c:
          lerp(0.5, 1, sm(0, 0.03, s)) *
          lerp(1, 0.62, sewn) *
          lerp(1, 1.14, bell(d - 0.005, 0.004)) *
          lerp(1, 0.5, bell(d, 0.001)),
        b: 1,
        k: dirt(p[0] + 1, p[1], p[2]),
        on: bendsArm(s * 0.92),
      };
    },
    { down: true },
  );
// Leather round a limb, from `s0` to `s1` along it, laced: `of(b, s, h)` a place on what is under it, `at_` where its two edges meet
const guardG = (key, of, s0, s1, seam, len, on) =>
  form(
    key,
    even(20, 2, 4),
    edged(len, 6, { near: 2, far: 6 }),
    (u, v) => {
      const b = u * TURN - PI + seam,
        d = Math.min(v, 1 - v) * len,
        s = lerp(s0, s1, v),
        meet = Math.min(u, 1 - u) * TURN, // (how far round from where it is laced)
        cord = bell(meet - 0.3, 0.09) * pleat(v * 6),
        roll = 0.003 * bell(d - 0.005, 0.004) - 0.005 * bell(d, 0.0016),
        p = of(b, s, 0.0075 + roll - 0.002 * bell(meet, 0.12) + 0.002 * cord);
      return {
        at: p,
        uv: [u, v * 0.8],
        c:
          lerp(1, 0.45, bell(meet, 0.13)) *
          lerp(1, 0.75, cord) *
          lerp(1, 1.14, bell(d - 0.005, 0.004)) *
          lerp(1, 0.5, bell(d, 0.001)) *
          lerp(1, 0.72, bell(d - 0.013, 0.0024)),
        b: 1,
        k: dirt(p[0] + 2, p[1], p[2], 0.1),
        on: on?.(s),
      };
    },
    { down: true },
  );
// on his left forearm (metres from the elbow's joint), and his left shin (from the thigh's)
export const bracerG = () =>
  guardG(
    'bracer',
    (b, y, h) => {
      const r = armR(PI / 2 - b, E + y) + h;
      return [Math.sin(b) * r, -y, Math.cos(b) * r];
    },
    0.045,
    0.222,
    0,
    0.177,
  );
export const greaveG = (fat = 1) =>
  guardG('greave' + fat, (b, s, h) => onLeg(b, s, h + 0.012, fat), 0.5, 0.714, 0, 0.214, bendsLeg);
