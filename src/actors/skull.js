import { PI, clamp, lerp } from '../core/util.js';
import { sm, spline } from './wraps.js';

// The head every bare face is made from (Dec 2026, the graphics audit: after the Veiled's, halfface.js, whose sculpt this grew out of).
//
// There is one head, a grid of points laid once (`template`), and a person is that grid moved: a list of numbers (`MAN` has them all,
// with what each is) says how much of each part of a face he has. So a new face is a millisecond's sums, the lids and the lips are always
// at the same two numbers whoever it is, and one painting (gfx/faces.js), laid by those numbers, lies right on every one of them.
//   th   the angle round the head: 0 the nose, + his left
//   v    how high: 0 the edge of the jaw, 1 the top of the forehead (`YT`) and on over the scalp; down to -1 the underside of the jaw,
//        and to -2 the neck, where the collar is
// Metres from the neck's joint, y up, +z the way he faces, +x his left.
export const YT = 0.226;

// ==== the shape before anything stands out of it: half its width, how far it comes forward and goes back, by height; and how high the
// jaw's edge is, by the angle round
const wid = spline([
    [0.03, 0.05],
    [0.045, 0.0555],
    [0.06, 0.061],
    [0.083, 0.0665],
    [0.111, 0.0735],
    [0.14, 0.0808],
    [0.163, 0.081],
    [0.183, 0.0802],
    [0.205, 0.0812],
    [0.222, 0.0806],
    [0.238, 0.0775],
    [0.252, 0.0715],
    [0.265, 0.0615],
    [0.276, 0.048],
    [0.285, 0.029],
    [0.29, 0.004],
  ]),
  fro = spline([
    [0.03, 0.09],
    [0.045, 0.0935],
    [0.06, 0.0935],
    [0.083, 0.0955],
    [0.111, 0.096],
    [0.14, 0.0965],
    [0.163, 0.0975],
    [0.183, 0.101],
    [0.2, 0.1015],
    [0.215, 0.0993],
    [0.23, 0.0938],
    [0.244, 0.085],
    [0.258, 0.072],
    [0.271, 0.055],
    [0.282, 0.034],
    [0.29, 0.004],
  ]),
  bak = spline([
    [0.03, 0.06],
    [0.083, 0.075],
    [0.111, 0.09],
    [0.14, 0.104],
    [0.163, 0.112],
    [0.19, 0.118],
    [0.21, 0.119],
    [0.23, 0.1155],
    [0.248, 0.106],
    [0.263, 0.0905],
    [0.275, 0.07],
    [0.285, 0.041],
    [0.29, 0.004],
  ]);
export const jaw = spline([
  [0, 0.031],
  [0.35, 0.0325],
  [0.7, 0.04],
  [1.0, 0.053],
  [1.3, 0.071],
  [1.55, 0.088],
  [1.8, 0.1],
  [2.2, 0.104],
  [3.2, 0.1],
]);
export const ring = (th, y) => {
  const s = Math.abs(Math.sin(th)),
    c = Math.cos(th),
    a = wid(y),
    b = c > 0 ? fro(y) : bak(y),
    n = 2.15;
  return 1 / Math.pow(Math.pow(s / a, n) + Math.pow(Math.abs(c) / b, n), 1 / n);
};
const NZ = -0.016; // (the middle of the neck)
// how high the neck begins under it: at the front a little over the jaw's edge, at the back well below that of the skull
const neckY = (at) => jaw(at) + (at < 1.2 ? 0.006 : lerp(0.006, -0.036, sm(1.2, 2.2, at)));
const neckR = (th, y) => {
  const k = sm(0.03, -0.05, y),
    a = 0.05 + 0.01 * k,
    b = 0.05 + 0.006 * k,
    s = Math.sin(th),
    c = Math.cos(th),
    A = (s * s) / (a * a) + (c * c) / (b * b),
    B = (-2 * c * NZ) / (b * b),
    C = (NZ * NZ) / (b * b) - 1;
  return (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
};
// how far out the bare scalp of the first head is at this angle and height, and down the back of the neck: what a hood or a hat lies on
export const scalp = (th, y) => {
  const at = Math.abs(th),
    yj = jaw(at),
    yn = neckY(at);
  if (y >= yj || at < 1.5) return ring(th, Math.max(y, yj));
  return lerp(ring(th, yj), neckR(th, Math.min(y, yn)), sm(yj, yn, y));
};
// a soft bump at (cx, cy), and one along a line
export const g2 = (x, y, cx, cy, sx, sy, rot = 0) => {
  let dx = x - cx,
    dy = y - cy;
  if (rot) {
    const c = Math.cos(rot),
      s = Math.sin(rot),
      t = dx * c + dy * s;
    dy = dy * c - dx * s;
    dx = t;
  }
  return Math.exp(-((dx / sx) ** 2) - (dy / sy) ** 2);
};
export const seg = (x, y, x0, y0, x1, y1, w) => {
  const vx = x1 - x0,
    vy = y1 - y0,
    t = clamp(((x - x0) * vx + (y - y0) * vy) / (vx * vx + vy * vy), 0, 1),
    dx = x - x0 - vx * t,
    dy = y - y0 - vy * t;
  return Math.exp(-(dx * dx + dy * dy) / (w * w));
};
export const smax = (a, b, k) => {
  const h = clamp(0.5 + (0.5 * (a - b)) / k, 0, 1);
  return lerp(b, a, h) + k * h * (1 - h);
};
const noseH = spline([
    [0.104, 0],
    [0.108, 0.004],
    [0.1115, 0.0205],
    [0.1165, 0.0285],
    [0.122, 0.029],
    [0.13, 0.0255],
    [0.14, 0.0215],
    [0.15, 0.0175],
    [0.16, 0.011],
    [0.169, 0.0055],
    [0.18, 0.0015],
    [0.19, 0],
  ]),
  noseW = spline([
    [0.104, 0.017],
    [0.112, 0.0185],
    [0.12, 0.0185],
    [0.13, 0.0165],
    [0.145, 0.014],
    [0.16, 0.0125],
    [0.175, 0.0135],
    [0.19, 0.016],
  ]);
export const EYE = { x: 0.0342, y: 0.163, z: 0.076, r: 0.0162 }; // (the ball of the eye)

// ==== what stands out of it and what is hollow in it: each a number of a person's, by x across and y up (metres out, for 1)
const OUT = {
  brow: (x, y) =>
    0.0062 * seg(x, y, 0.014, 0.1785, 0.04, 0.1845, 0.0072) +
    0.0058 * seg(x, y, 0.04, 0.1845, 0.068, 0.1765, 0.0072) +
    0.0028 * g2(x, y, 0, 0.183, 0.012, 0.008),
  deep: (x, y) => -0.0125 * g2(x, y, 0.0358, 0.1645, 0.0225, 0.0122) - 0.0045 * g2(x, y, 0.0165, 0.168, 0.006, 0.0095),
  cheek: (x, y) => 0.0056 * seg(x, y, 0.046, 0.136, 0.078, 0.147, 0.014),
  hollow: (x, y) => -0.0082 * g2(x, y, 0.057, 0.103, 0.0195, 0.0265, 0.25),
  full: (x, y) => 0.0066 * g2(x, y, 0.045, 0.118, 0.024, 0.024) + 0.0056 * g2(x, y, 0.05, 0.078, 0.026, 0.026),
  bag: (x, y) =>
    0.0016 * seg(x, y, 0.024, 0.1525, 0.05, 0.1525, 0.0035) - 0.0018 * seg(x, y, 0.02, 0.1495, 0.045, 0.1455, 0.003),
  fold: (x, y) =>
    0.0035 * g2(x, y, 0.033, 0.112, 0.0105, 0.0135, -0.5) -
    0.003 * seg(x, y, 0.0225, 0.117, 0.0365, 0.082, 0.0034) -
    0.0018 * seg(x, y, 0.034, 0.08, 0.036, 0.055, 0.0036),
  jowl: (x, y) => 0.0062 * g2(x, y, 0.047, 0.056, 0.014, 0.014),
  lips: (x, y) =>
    0.0032 * seg(x, y, 0, 0.0884, 0.018, 0.0862, 0.0036) +
    0.0048 * seg(x, y, 0, 0.0768, 0.0135, 0.0784, 0.0046) -
    0.0016 * seg(x, y, 0, 0.083, 0.0245, 0.0828, 0.0016) -
    0.0018 * g2(x, y, 0.0286, 0.0828, 0.0042, 0.0042),
  muzzle: (x, y) =>
    0.0045 * g2(x, y, 0, 0.088, 0.033, 0.026) -
    0.0014 * seg(x, y, 0, 0.093, 0, 0.106, 0.0028) -
    0.0042 * seg(x, y, 0, 0.0665, 0.02, 0.0675, 0.0055),
  chin: (x, y) => 0.0072 * g2(x, y, 0, 0.0495, 0.0195, 0.0125) - 0.0008 * g2(x, y, 0, 0.049, 0.0028, 0.009),
  temple: (x, y) => -0.005 * g2(x, y, 0.076, 0.187, 0.012, 0.016),
};
// A grown man, and what each number is. Everything here is 1 (or 0, for a distance) as the head was first cut, which was an old, gaunt one's.
export const MAN = {
  size: 1, // of all of it
  wide: 1, // the skull and the cheeks
  jaw: 1, // the jaw at its corners
  chinW: 1, // and at the chin
  neck: 1,
  long: 0, // how much further down the chin is from the eyes (m)
  brow: 0.75, // the ridge of the brow
  deep: 0.85, // how deep the eyes are set
  cheek: 0.75, // cheekbones
  hollow: 0.35, // what is sunk under them
  full: 0.3, // flesh on the cheeks
  bag: 0.5, // under the eyes
  fold: 0.6, // from the nose to the corners of the mouth, and down from them
  jowl: 0,
  lips: 1,
  muzzle: 1, // how far the mouth stands out from the cheeks
  chin: 0.9,
  chinZ: 0, // how much further forward it is (m)
  temple: 0.6,
  nose: 0.9, // how far it stands out
  hump: 0.3, // of its bridge
  noseW: 1, // how wide at its wings
  noseL: 0, // how much lower its tip is (m)
  mouth: 1, // how wide
  mouthY: 0, // how much higher (m)
  eyes: 1, // how far open
  big: 1, // and how big they are, lids and all: a child's are nearly a man's, in a smaller face
  gap: 0, // how much further apart, each (m)
  tilt: 0, // how much higher their outer corners are (m)
  browY: 0, // how much higher the brow is (m)
  browIn: 0, // and its inner end by itself (m): up, he is troubled; down, stern
  corner: 0, // how much higher the corners of the mouth are (m): what his face says when he says nothing
};
const KEYS = Object.keys(OUT);
// and how far out a person's own is, which his hair lies on (over the top, where the sculpt ends, the first head's, as wide as his)
export const scalpOf = (H, th, y) => {
  const at = Math.abs(th),
    yj = jaw(at),
    yn = neckY(at),
    v = y >= yj ? vOf(th, y) : y > yn ? (y - yj) / (yj - yn) : -1 - (yn - y) / (yn + 0.05),
    [x, , z] = H.at(th, v),
    top = scalp(th, y) * Math.hypot(Math.sin(th) * H.F.wide, Math.cos(th));
  return lerp(Math.hypot(x, z), top, sm(0.2, 0.22, y));
};

// ==== the lids: between them, from the inner corner to the outer
export const LID = { xi: 0.0164, yi: 0.1604, xo: 0.0526, yo: 0.1636, up: 0.0052, lo: 0.0051 };
export const lidY = (x, up, shut = 0) => {
  const t = clamp((x - LID.xi) / (LID.xo - LID.xi), 0, 1),
    c = lerp(LID.yi, LID.yo, t),
    hi = c + LID.up * Math.pow(Math.sin(PI * Math.pow(t, 0.86)), 0.8),
    lo = c - LID.lo * Math.pow(Math.sin(PI * Math.pow(t, 1.15)), 0.85);
  return lerp(up ? hi : lo, lerp(lo, hi, 0.2), shut);
};
// The grid has the lids shut, and opens them as a face is made: the skin over and under a slit is drawn back from it, less the farther off
// (`fall`). So a place seen on a face with its eyes open is another on the grid, and in the painting laid by it: `y` to that, at `x` across
// and `th` round. (Lashes painted where the edges of the lids are seen lay four millimetres off them: every eye had a bare edge, and a line
// over it.)
const OVER = 0.0145,
  UNDER = 0.0135,
  fall = (d, r) => (d >= r ? 0 : (1 - d / r) ** 2 * (1 + (2 * d) / r));
export const underLid = (x, y, th) => {
  const X = Math.abs(x);
  if (X <= LID.xi || X >= LID.xo) return y;
  const yE = lerp(jaw(Math.abs(th)), YT, vOf(0, EYE.y)),
    [hi, lo] = [lidY(X, true), lidY(X, false)],
    up = y > (hi + lo) / 2,
    r = up ? OVER : UNDER,
    way = up ? 1 : -1,
    shut = lidY(X, up, 1);
  if (up ? y <= hi : y >= lo) return shut;
  let a = 0,
    b = r;
  if ((y - yE) * way >= r) return y;
  for (let i = 0; i < 14; i++) {
    const d = (a + b) / 2;
    if ((yE + way * d + ((up ? hi : lo) - yE) * fall(d, r) - y) * way < 0) a = d;
    else b = d;
  }
  return yE + way * a + (shut - yE) * fall(a, r);
};
// and the line of the lips, from the middle to the corner
export const lipLine = (x) => 0.0828 + 0.0008 * Math.sin(PI * Math.pow(clamp(Math.abs(x) / 0.0272, 0, 1), 0.75));

// Where a full beard grows: how far inside its edge a place is (m; under 0: outside it). Its edge runs from before the ear down the cheek to
// the corner of the mouth, and close under the lower lip, with a little of the skin bare either side of the tuft in the middle (a strip of
// skin left all the way along looked like a second lip, as thick again); what is over the upper lip is a moustache, and its own.
const EDGE = spline([
  [0, 0.0757],
  [0.005, 0.0752],
  [0.013, 0.0737],
  [0.02, 0.0752],
  [0.026, 0.0792],
  [0.031, 0.0832],
  [0.036, 0.0878],
  [0.044, 0.0925],
  [0.054, 0.1005],
  [0.062, 0.1135],
  [0.068, 0.131],
  [0.073, 0.15],
]);
export const beardIn = (x, y) => EDGE(Math.abs(x)) - y;
// Where the hair of the head begins: how high, by the angle round: across the forehead, back at the temples, down before the ear, over
// it, and down to the nape.
const HAIR = spline([
  [0, 0.2425],
  [0.35, 0.243],
  [0.62, 0.2365],
  [0.86, 0.221],
  [1.02, 0.198],
  [1.15, 0.165],
  [1.29, 0.146],
  [1.42, 0.17],
  [1.58, 0.184],
  [1.78, 0.174],
  [1.96, 0.132],
  [2.2, 0.083],
  [2.6, 0.063],
  [PI, 0.058],
]);
export const hairLine = (th) => HAIR(Math.abs(th));

// ==== the grid
const reliefOf = (x, y, F) => {
  let h = 0;
  for (const k of KEYS) h += F[k] * OUT[k](x, y);
  return h;
};
export const vOf = (th, y) => {
  const yj = jaw(Math.abs(th));
  return (y - yj) / (YT - yj);
};
// the angle round of a place x across and y up (the nose left out: a painting laid by this does not bunch up under it)
export const angle = (x, y) => {
  let th = Math.asin(clamp(x / ring(0, y), -1, 1));
  for (let i = 0; i < 4; i++) {
    const r = ring(th, y) + reliefOf(Math.abs(x), y, MAN) * sm(1.75, 1.15, Math.abs(th));
    th = Math.asin(clamp(x / r, -0.999, 0.999));
  }
  return th;
};
// places from the first of `nodes` to the last, `step(x)` apart, that hit every one of them
export const graded = (nodes, step) => {
  const out = [nodes[0]];
  for (let k = 1; k < nodes.length; k++) {
    const a = nodes[k - 1],
      b = nodes[k],
      N = 60,
      cdf = [0];
    for (let i = 0; i < N; i++) cdf.push(cdf[i] + (b - a) / N / step(a + ((b - a) * (i + 0.5)) / N));
    const n = Math.max(1, Math.round(cdf[N]));
    for (let i = 1; i <= n; i++) {
      const w = (cdf[N] * i) / n;
      let j = 1;
      while (j < N && cdf[j] < w) j++;
      const f = (w - cdf[j - 1]) / (cdf[j] - cdf[j - 1] || 1);
      out.push(i === n ? b : a + ((b - a) * (j - 1 + f)) / N);
    }
  }
  return out;
};

// Where the painting lies (gfx/faces.js): half a face, the other half the same turned over, in two layers, one over the other: `S` is the
// line where they meet, and each goes on a little past it.
export const VS = vOf(0, 0.121);
const V2 = vOf(0, 0.2),
  V3 = 1.16;
const along = (pts) => (x) => {
  let i = 1;
  while (i < pts.length - 1 && x > pts[i][0]) i++;
  const [a, p] = pts[i - 1],
    [b, q] = pts[i];
  return p + ((q - p) * (x - a)) / (b - a);
};
const ACROSS = along([
    [0, 0.055], // (far enough in that a small face does not get the dark of the back of the head, over the edge, as a line down its middle)
    [0.6, 0.6],
    [1.3, 0.88],
    [2.25, 0.96],
    [PI, 0.985],
  ]),
  LOWER = along([
    [-2, 0.01],
    [-1, 0.06],
    [0, 0.15],
    [VS, 0.965],
  ]),
  UPPER = along([
    [VS, 0.035],
    [V2, 0.72],
    [V3, 0.985],
  ]);
// (th, v) to a place in the lower layer (half 0) or the upper (1), 0 to 1 across and up
export const uvOf = (th, v, half) => [ACROSS(Math.abs(th)), (half ? UPPER : LOWER)(v)];

// The grid itself, and for each point of it what each number of a person's does to it: laid once.
let TPL = null;
export function template() {
  if (TPL) return TPL;
  const thOf = (x, y) => angle(x, y),
    thI = thOf(LID.xi, LID.yi),
    thO = thOf(LID.xo, LID.yo),
    vE = vOf(0, EYE.y),
    side = graded([0, thI, thO, 1.3, 2.25, PI], (a) =>
      a < 0.25 ? 0.042 : a < 0.65 ? 0.045 : a < 1.3 ? 0.092 : a < 2.25 ? 0.19 : 0.3,
    ),
    cols = [
      ...side
        .slice(1)
        .reverse()
        .map((a) => -a),
      ...side,
    ],
    step = (y) =>
      y < 0.068
        ? 0.0056
        : y < 0.097
          ? 0.0027
          : y < 0.103
            ? 0.0034
            : y < 0.121
              ? 0.0024
              : y < 0.148
                ? 0.0048
                : y < 0.179
                  ? 0.0023
                  : y < 0.2
                    ? 0.0042
                    : 0.0068,
    rows = [
      ...graded([-2, -1], () => 0.34),
      ...graded([-1, 0], () => 0.34).slice(1),
      ...graded([0, VS, vE, V2, 1, V3], (v) => step(lerp(0.031, YT, v)) / (YT - 0.031)).slice(1),
    ];
  const nr = rows.length,
    nc = cols.length,
    mid = side.length - 1, // (the column down the middle)
    iE = rows.indexOf(vE),
    iS = rows.indexOf(VS),
    i0 = rows.indexOf(0),
    jI = side.indexOf(thI),
    jO = side.indexOf(thO);
  // Points: the grid, row by row; then the lower copy of each along the two slits between the lids.
  const list = [],
    low = new Map(),
    id = (i, j) => i * nc + j;
  for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) list.push([i, j, 1]);
  for (const s of [-1, 1])
    for (let k = jI + 1; k < jO; k++) {
      low.set(id(iE, mid + s * k), list.length);
      list.push([iE, mid + s * k, -1]);
    }
  const n = list.length,
    F32 = () => new Float32Array(n),
    q = { th: F32(), v: F32(), x: F32(), y: F32(), s: F32(), c: F32(), r: F32(), open: F32(), lid: F32() },
    out = Object.fromEntries(KEYS.map((k) => [k, F32()])),
    nose = F32(), // how far out the nose is there,
    hump = F32(), // the bump of its bridge,
    wing = F32(), // and its wings
    far = { wide: F32(), jaw: F32(), chinW: F32(), long: F32(), noseW: F32(), noseL: F32(), mouth: F32() },
    more = { mouthY: F32(), gap: F32(), tilt: F32(), browY: F32(), browIn: F32(), corner: F32(), chinZ: F32() };
  list.forEach(([i, j, up], k) => {
    const th = cols[j],
      at = Math.abs(th),
      yj = jaw(at),
      s = Math.sin(th),
      c = Math.cos(th);
    let v = rows[i],
      y = lerp(yj, YT, v);
    q.th[k] = th;
    q.s[k] = s;
    q.c[k] = c;
    // the rows over and under a slit draw apart to open it (`open`: by how much, for lids open as wide as they were cut)
    const e = Math.abs(j - mid);
    if (v > 0 && e >= jI && e <= jO) {
      const above = i > iE || (i === iE && up > 0),
        yE = lerp(yj, YT, vE),
        x = Math.abs(lidX(th)),
        f = fall(Math.abs(y - yE), above ? OVER : UNDER),
        shut = lidY(x, above, 1) - yE;
      q.open[k] = (lidY(x, above) - lidY(x, above, 1)) * f;
      // (how far it goes with the upper lid when that comes down: as far, for each place along it, as the lids are apart there)
      if (above)
        q.lid[k] =
          clamp(((lidY(x, true) - lidY(x, false)) / (LID.up + LID.lo)) * 1.02, 0, 1) *
          sm(1, 0, clamp((y - yE) / 0.0125, 0, 1));
      y += shut * f;
      v = (y - yj) / (YT - yj);
    }
    q.v[k] = v;
    q.y[k] = y;
    if (v < 0) return;
    let r = ring(th, y);
    const x = Math.abs(r * s),
      front = sm(1.75, 1.15, at),
      ro = 0.015,
      u = clamp((y - yj) / ro, 0, 1);
    q.x[k] = x;
    r -= ro * 0.85 * (1 - Math.sqrt(1 - (1 - u) * (1 - u))) * sm(2.1, 1.5, at); // (the jaw's edge is rounded under)
    q.r[k] = r;
    // (taken with the lids open: the ball of the eye is what shapes them)
    const Y = y + q.open[k];
    for (const o of KEYS) out[o][k] = OUT[o](x, Y) * front;
    if (at < 0.6) {
      const t = x / noseW(y),
        w = t < 1 ? Math.pow(1 - Math.pow(t, 1.9), 1.35) : 0;
      nose[k] = noseH(y) * w - 0.002 * seg(x, y, 0.0205, 0.123, 0.0218, 0.112, 0.0024);
      hump[k] = 0.0034 * Math.exp(-(((y - 0.143) / 0.0105) ** 2)) * w;
      wing[k] = g2(x, y, 0.0142, 0.1172, 0.0052, 0.0062);
    }
    const J = sm(0.135, 0.095, y),
      C = sm(0.062, 0.042, y) * sm(0.8, 0.4, at);
    far.wide[k] = 1 - J;
    far.jaw[k] = J - C;
    far.chinW[k] = C;
    far.long[k] = sm(0.158, 0.05, y) * sm(1.9, 1, at);
    far.noseW[k] = Math.exp(-(((y - 0.1165) / 0.019) ** 2) - (x / 0.026) ** 2);
    far.noseL[k] = Math.exp(-(((y - 0.1145) / 0.0165) ** 2) - (x / 0.032) ** 2);
    far.mouth[k] = Math.exp(-(((y - 0.082) / 0.017) ** 2) - (x / 0.047) ** 4);
    more.mouthY[k] = Math.exp(-(((y - 0.084) / 0.016) ** 2) - (x / 0.05) ** 2);
    more.gap[k] = Math.exp(-(((y - 0.163) / 0.026) ** 2)) * sm(0, 0.02, x) * sm(0.079, 0.056, x) * front;
    more.tilt[k] = clamp((x - 0.0345) / 0.0181, -1, 1.3) * Math.exp(-(((Y - 0.165) / 0.02) ** 2)) * sm(0.082, 0.06, x);
    more.browY[k] = Math.exp(-(((y - 0.183) / 0.0115) ** 2)) * front;
    more.browIn[k] = Math.exp(-(((y - 0.181) / 0.0105) ** 2) - ((x - 0.017) / 0.013) ** 2);
    more.corner[k] = Math.exp(-(((y - 0.083) / 0.014) ** 2) - ((x - 0.032) / 0.0125) ** 2);
    more.chinZ[k] = sm(0.085, 0.045, y) * sm(1.15, 0.35, at);
  });
  // The triangles: every line (`fine`), every second one, and few. A slit's own rows and corners are in all of them.
  const lines = (n, by, ...keep) =>
      [...new Set([...Array(Math.ceil(n / by)).keys()].map((i) => i * by).concat(n - 1, keep))]
        .filter((i) => i < n)
        .sort((a, b) => a - b),
    at = (i, j, end) => (end ? (low.get(id(i, j)) ?? id(i, j)) : id(i, j)),
    corners = [mid - jO, mid - jI, mid, mid + jI, mid + jO],
    net = (R, C) => {
      const ix = [];
      for (let i = 1; i < R.length; i++)
        for (let j = 1; j < C.length; j++) {
          // (the row over a slit starts from the upper copies: only the one under it ends on the lower)
          const a = at(R[i - 1], C[j - 1], false),
            b = at(R[i], C[j - 1], true),
            c = at(R[i], C[j], true),
            d = at(R[i - 1], C[j], false);
          // (each square is cut across the same way on both sides of his face: one side is the other turned over)
          if (C[j] <= mid) ix.push(a, d, b, d, c, b);
          else ix.push(a, d, c, a, c, b);
        }
      return ix;
    };
  // points about 11 mm off each, four ways: what shades it (`shadeOf`)
  const near = [new Uint16Array(n), new Uint16Array(n), new Uint16Array(n), new Uint16Array(n)],
    dist = (a, b) => Math.hypot(q.y[a] - q.y[b], (q.r[a] || 0.09) * (q.th[a] - q.th[b]));
  list.forEach(([i, j], k) => {
    [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ].forEach(([di, dj], w) => {
      let a = i,
        b = j,
        to = k;
      while (a + di >= 0 && a + di < nr && b + dj >= 0 && b + dj < nc && dist(k, to) < 0.011) {
        a += di;
        b += dj;
        to = id(a, b);
      }
      near[w][k] = to;
    });
  });
  return (TPL = {
    n,
    nr,
    nc,
    mid,
    rows,
    cols,
    iE,
    iS,
    i0,
    jI,
    jO,
    low,
    id,
    list,
    q,
    out,
    nose,
    hump,
    wing,
    far,
    more,
    near,
    fine: net(lines(nr, 1), lines(nc, 1)),
    half: net(lines(nr, 2, iE, iS, i0), lines(nc, 2, ...corners)),
    few: net(
      [
        0,
        rows.indexOf(-1), // (the top of the neck: without it he has no jaw)
        i0,
        iE - 2,
        iE,
        iE + 2,
        iS,
        nr - 1,
        Math.round((i0 * 2 + iS) / 3),
        Math.round((i0 + iS * 2) / 3),
        iS - 2,
        iS + 4,
      ]
        .concat([Math.round((iE + nr) / 2)])
        .filter((v, i, a) => a.indexOf(v) === i)
        .sort((a, b) => a - b),
      lines(nc, 6, ...corners, mid - 2, mid + 2),
    ),
    // (the points along each slit, from the inner corner out: all of them, and those the middling net keeps)
    slit: [1, 2].map((by) => {
      const C = by > 1 && new Set(lines(nc, 2, ...corners));
      return [-1, 1].map((s) =>
        Array.from({ length: jO - jI + 1 }, (_, k) => mid + s * (jI + k))
          .filter((j) => !C || C.has(j))
          .map((j) => id(iE, j)),
      );
    }),
  });
}
// how far across a lid's point at angle `th` is
const lidX = (th) => {
  const y = EYE.y;
  return (ring(th, y) + reliefOf(ring(th, y) * Math.abs(Math.sin(th)), y, MAN)) * Math.sin(th);
};

// ==== a person: where every point of the grid is on this one, and which way it faces.
const PEOPLE = new Map();
export function person(f) {
  const F = { ...MAN, ...f },
    key = Object.values(F).join();
  let p = PEOPLE.get(key);
  if (p) return p;
  const G = template(),
    { n, nc, i0, q, out, nose, hump, wing, far, more, id, list } = G,
    pos = new Float32Array(n * 3),
    R = EYE.r + 0.0014,
    eye = { x: EYE.x * F.wide + F.gap, y: EYE.y, z: EYE.z, r: EYE.r * F.big };
  for (let k = 0; k < n; k++) {
    if (q.v[k] < 0) continue;
    let r = q.r[k],
      y = q.y[k] + q.open[k] * F.eyes;
    for (const o of KEYS) r += out[o][k] * F[o];
    let x = r * q.s[k],
      z = r * q.c[k] + nose[k] * F.nose + hump[k] * F.hump + 0.0085 * wing[k];
    x += Math.sign(x) * 0.0018 * wing[k];
    // the lids lie on the ball of the eye
    const dx = Math.abs(x) - EYE.x,
      dy = y - EYE.y,
      d2 = R * R - dx * dx - dy * dy;
    if (d2 > 0 && q.c[k] > 0) z = smax(z, EYE.z + Math.sqrt(d2), 0.0032);
    // and then what is his own: how wide, how long, and where each part of it sits
    const X = Math.abs(x);
    x =
      Math.sign(x) *
      (X * (far.wide[k] * F.wide + far.jaw[k] * F.jaw + far.chinW[k] * F.chinW) +
        X * (far.noseW[k] * (F.noseW - 1) + far.mouth[k] * (F.mouth - 1)) +
        more.gap[k] * F.gap);
    y +=
      more.mouthY[k] * F.mouthY +
      more.tilt[k] * F.tilt +
      more.browY[k] * F.browY +
      more.browIn[k] * F.browIn +
      more.corner[k] * F.corner -
      far.long[k] * F.long -
      far.noseL[k] * F.noseL;
    z += more.chinZ[k] * F.chinZ;
    if (F.big !== 1 && q.c[k] > 0) {
      const w = (F.big - 1) * sm(0.032, 0.012, Math.hypot(Math.abs(x) - eye.x, y - EYE.y));
      x += Math.sign(x) * (Math.abs(x) - eye.x) * w;
      y += (y - EYE.y) * w;
      z += (z - EYE.z) * w;
    }
    pos[k * 3] = x;
    pos[k * 3 + 1] = y;
    pos[k * 3 + 2] = z;
  }
  // under the jaw, and the neck
  for (let k = 0; k < i0 * nc; k++) {
    const [, j] = list[k],
      th = q.th[k],
      v = q.v[k],
      at = Math.abs(th),
      e = id(i0, j) * 3,
      yj = jaw(at),
      yn = neckY(at),
      fallen = pos[e + 1] - yj, // (how far his own jaw is from the first one's)
      put = (r) => [r * q.s[k] * F.neck, NZ + (r * q.c[k] - NZ) * F.neck];
    let P;
    if (v >= -1) {
      const a = -v,
        b = a * a * (3 - 2 * a) * 0.35 + a * 0.65,
        c = lerp(a, a * a * (3 - 2 * a), sm(1.4, 2, at)), // (at the back it curves in)
        [x, z] = put(neckR(th, yn));
      P = [lerp(pos[e], x, c), lerp(pos[e + 1], yn + fallen, b), lerp(pos[e + 2], z, c)];
    } else {
      const a = -v - 1,
        y = lerp(yn, -0.05, a),
        [x, z] = put(
          neckR(th, y) +
            0.0045 * seg(at * 0.055, y, 1.75 * 0.055, 0.1, 0.35 * 0.055, -0.05, 0.009) +
            0.004 * F.brow * g2(at * 0.055, y, 0, 0.004, 0.011, 0.012),
        );
      P = [x, y + fallen * (1 - a), z];
    }
    pos.set(P, k * 3);
  }
  // the way each point faces
  const nor = new Float32Array(n * 3),
    ix = G.fine;
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i] * 3,
      b = ix[i + 1] * 3,
      c = ix[i + 2] * 3,
      ux = pos[b] - pos[a],
      uy = pos[b + 1] - pos[a + 1],
      uz = pos[b + 2] - pos[a + 2],
      wx = pos[c] - pos[a],
      wy = pos[c + 1] - pos[a + 1],
      wz = pos[c + 2] - pos[a + 2],
      x = uy * wz - uz * wy,
      y = uz * wx - ux * wz,
      z = ux * wy - uy * wx;
    for (const m of [a, b, c]) {
      nor[m] += x;
      nor[m + 1] += y;
      nor[m + 2] += z;
    }
  }
  for (let k = 0; k < n * 3; k += 3) {
    const l = Math.hypot(nor[k], nor[k + 1], nor[k + 2]) || 1;
    nor[k] /= l;
    nor[k + 1] /= l;
    nor[k + 2] /= l;
  }
  // (down the back, where the grid's first line and its last are the same one)
  for (let i = 0; i < G.nr; i++) {
    const a = id(i, 0) * 3,
      b = id(i, nc - 1) * 3,
      x = nor[a] + nor[b],
      y = nor[a + 1] + nor[b + 1],
      z = nor[a + 2] + nor[b + 2],
      l = Math.hypot(x, y, z) || 1;
    for (const m of [a, b]) nor.set([x / l, y / l, z / l], m);
  }
  // how dark each is for lying lower than what is round it, or light for standing higher
  const shade = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    let s = 0;
    for (const w of G.near) {
      const m = w[k];
      if (m === k) continue;
      const x = pos[m * 3] - pos[k * 3],
        y = pos[m * 3 + 1] - pos[k * 3 + 1],
        z = pos[m * 3 + 2] - pos[k * 3 + 2],
        l = Math.hypot(x, y, z) || 1;
      s += clamp((x * nor[k * 3] + y * nor[k * 3 + 1] + z * nor[k * 3 + 2]) / l + 0.05, -0.2, 0.8);
    }
    shade[k] = clamp(1 - s * 0.23, 0.55, 1.05);
  }
  // (evened out down his face: what is 11 mm off is one row off, or two, and that showed as faint bars across his cheeks)
  for (let j = 0; j < nc; j++) {
    let was = shade[id(i0, j)];
    for (let i = i0 + 1; i < G.nr - 1; i++) {
      const k = id(i, j),
        now = shade[k];
      shade[k] = (was + 2 * now + shade[k + nc]) / 4;
      was = now;
    }
  }
  p = {
    F,
    key,
    pos,
    nor,
    shade,
    eye,
    // a place on him, by the two numbers: [x, y, z, and the way it faces]
    at(th, v) {
      const { rows, cols } = G,
        f = (l, a) => {
          let i = 1;
          while (i < l.length - 1 && a > l[i]) i++;
          return [i, clamp((a - l[i - 1]) / (l[i] - l[i - 1]), 0, 1)];
        },
        [i, a] = f(rows, v),
        [j, b] = f(cols, th),
        w = [
          [id(i - 1, j - 1), (1 - a) * (1 - b)],
          [id(i - 1, j), (1 - a) * b],
          [id(i, j - 1), a * (1 - b)],
          [id(i, j), a * b],
        ],
        o = [0, 0, 0, 0, 0, 0];
      for (const [k, u] of w)
        for (let c = 0; c < 3; c++) {
          o[c] += pos[k * 3 + c] * u;
          o[c + 3] += nor[k * 3 + c] * u;
        }
      return o;
    },
  };
  PEOPLE.set(key, p);
  return p;
}
