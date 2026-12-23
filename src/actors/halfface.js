import * as T from 'three';
import { PI, clamp, damp, lerp, rng } from '../core/util.js';
import { G } from '../core/game.js';
import { toon } from '../gfx/materials.js';
import { bootG, fistG, glassBladeG, hiltG, openG } from './hands.js';
import {
  boundG,
  clothMat,
  curtainG,
  lines,
  mantleG,
  quads,
  robeG,
  ruffG,
  sashG,
  shaded,
  shirtG,
  sleeveG,
  sm,
  softRamp,
  spline,
  tailG,
  turbanG,
  twoWays,
  veilG,
} from './wraps.js';

// The face under the veil of the first Veiled of the lost caravan (rig option `half`; owner, 22 Dec 2026): his left side still an old
// man's, his right gone to glass, the eye a black hollow and the teeth bare back to the ear. (It was a glass casing, a black box of
// teeth and some spikes set on the ordinary head, whose own mouth and moustache showed beside them. Owner, the same day: "we're
// still seeing his human mouth and mustache ... I don't want objects clearly misaligned or unconvincing blobs".)
//
// One head, cut from one shape. `faceAt(th, v)` is that shape: `th` the angle round it (0 the nose, + his left, the man's side), `v`
// how high (0 the edge of the jaw to 1 under the head-cloth; down to -1 the underside of the jaw; to -2 the neck). Everything is laid
// on it by the same two numbers: the skin and its painting, the lids and lips, the glass, and the jaws and teeth behind both. So
// nothing can sit wrong on anything else, and one mouth runs from his lips into the glass.
// Metres from the neck's joint, y up, +z the way he faces, +x his left; lists of places on the face are in millimetres (MM).
//
// `halfHead()` at the end hangs it on a rig, and `halfBody()` the rest of him: his robe and sleeves (wraps.js), his hands and his sword
// (hands.js). The shapes and paintings are made once and kept (`readyHalf()`: a stage calls it while the screen is still black).
const MM = 0.001,
  YT = 0.226; // (how high the face goes: under the cloth)

// ==== the shape
// Half its width, how far it comes forward and goes back, by height; and how high the jaw's edge is, by the angle round
const wid = spline([
    [0.03, 0.05],
    [0.045, 0.0555],
    [0.06, 0.061],
    [0.083, 0.0665],
    [0.111, 0.0735],
    [0.14, 0.0815],
    [0.163, 0.081],
    [0.183, 0.0795],
    [0.205, 0.081],
    [0.226, 0.09],
  ]),
  fro = spline([
    [0.03, 0.09],
    [0.045, 0.0935],
    [0.06, 0.0935],
    [0.083, 0.0955],
    [0.111, 0.096],
    [0.14, 0.0965],
    [0.163, 0.0975],
    [0.183, 0.102],
    [0.205, 0.1025],
    [0.226, 0.1],
  ]),
  bak = spline([
    [0.03, 0.06],
    [0.083, 0.075],
    [0.111, 0.09],
    [0.163, 0.112],
    [0.226, 0.118],
  ]),
  jaw = spline([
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
const ring = (th, y) => {
  const s = Math.abs(Math.sin(th)),
    c = Math.cos(th),
    a = wid(y),
    b = c > 0 ? fro(y) : bak(y),
    n = 2.15;
  return 1 / Math.pow(Math.pow(s / a, n) + Math.pow(Math.abs(c) / b, n), 1 / n);
};
const neckR = (th, y) => {
  const k = sm(0.03, -0.05, y),
    a = 0.05 + 0.01 * k,
    b = 0.05 + 0.006 * k,
    zc = -0.016,
    s = Math.sin(th),
    c = Math.cos(th),
    A = (s * s) / (a * a) + (c * c) / (b * b),
    B = (-2 * c * zc) / (b * b),
    C = (zc * zc) / (b * b) - 1;
  return (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A);
};
const g2 = (x, y, cx, cy, sx, sy, rot = 0) => {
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
const seg = (x, y, x0, y0, x1, y1, w) => {
  const vx = x1 - x0,
    vy = y1 - y0,
    t = clamp(((x - x0) * vx + (y - y0) * vy) / (vx * vx + vy * vy), 0, 1),
    dx = x - x0 - vx * t,
    dy = y - y0 - vy * t;
  return Math.exp(-(dx * dx + dy * dy) / (w * w));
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
const EYE = { x: 0.0372, y: 0.163, z: 0.0752, r: 0.0158 }; // (the ball of the eye)
// What stands out from that and what is hollow in it, at x across and y up (the same both sides)
const relief = (x, y) => {
  let h = 0;
  // brow
  h += 0.0062 * seg(x, y, 0.014, 0.18, 0.04, 0.1865, 0.0075);
  h += 0.0058 * seg(x, y, 0.04, 0.1865, 0.068, 0.178, 0.0075);
  h += 0.0028 * g2(x, y, 0, 0.183, 0.012, 0.008);
  // socket
  h -= 0.0125 * g2(x, y, 0.038, 0.1645, 0.021, 0.0125);
  h -= 0.006 * g2(x, y, 0.0185, 0.168, 0.0065, 0.0095);
  // cheekbone, and the hollow under it
  h += 0.0062 * seg(x, y, 0.046, 0.137, 0.08, 0.149, 0.0105);
  h -= 0.0095 * g2(x, y, 0.058, 0.104, 0.0165, 0.0225, 0.25);
  // bag and trough
  h += 0.0016 * seg(x, y, 0.024, 0.1525, 0.05, 0.1525, 0.0035);
  h -= 0.0018 * seg(x, y, 0.02, 0.1495, 0.045, 0.1455, 0.003);
  // muzzle, fold from nose to mouth
  h += 0.0045 * g2(x, y, 0, 0.088, 0.033, 0.026);
  h += 0.0035 * g2(x, y, 0.033, 0.112, 0.0105, 0.0135, -0.5);
  h -= 0.003 * seg(x, y, 0.0225, 0.117, 0.0365, 0.082, 0.0034);
  // lips and what is round them
  h += 0.0026 * seg(x, y, 0, 0.0885, 0.021, 0.0852, 0.0036);
  h += 0.0036 * seg(x, y, 0, 0.0775, 0.016, 0.0792, 0.0042);
  h -= 0.0014 * seg(x, y, 0, 0.093, 0, 0.106, 0.0028);
  h -= 0.0042 * seg(x, y, 0, 0.0665, 0.02, 0.0675, 0.0055);
  h -= 0.0018 * seg(x, y, 0.034, 0.08, 0.036, 0.055, 0.0036);
  // chin
  h += 0.0072 * g2(x, y, 0, 0.0495, 0.0195, 0.0125);
  h -= 0.0012 * g2(x, y, 0, 0.049, 0.0028, 0.009);
  // temple
  h -= 0.005 * g2(x, y, 0.076, 0.187, 0.012, 0.016);
  return h;
};
const smax = (a, b, k) => {
  const h = clamp(0.5 + (0.5 * (a - b)) / k, 0, 1);
  return lerp(b, a, h) + k * h * (1 - h);
};
const faceAt = (th, v) => {
  const at = Math.abs(th),
    yj = jaw(at),
    s = Math.sin(th),
    c = Math.cos(th);
  if (v < 0) {
    const yn = yj + 0.006 * (at < 1.2 ? 1 : sm(1.9, 1.2, at)),
      e = faceAt(th, 0);
    if (v >= -1) {
      const rn = neckR(th, yn),
        k = -v,
        kk = k * k * (3 - 2 * k) * 0.35 + k * 0.65;
      return [lerp(e[0], rn * s, k), lerp(e[1], yn, kk), lerp(e[2], rn * c, k)];
    }
    const u = -v - 1,
      y = lerp(yn, -0.05, u),
      r =
        neckR(th, y) +
        0.0045 * seg(at * 0.055, y, 1.75 * 0.055, 0.1, 0.35 * 0.055, -0.05, 0.009) +
        0.004 * g2(at * 0.055, y, 0, 0.004, 0.011, 0.012);
    return [r * s, y, r * c];
  }
  const y = lerp(yj, YT, v);
  let r = ring(th, y);
  const x0 = Math.abs(r * s),
    front = sm(1.75, 1.15, at);
  let h = relief(x0, y) * front;
  // the jaw's edge is rounded under
  const ro = 0.015,
    u = clamp((y - yj) / ro, 0, 1);
  r -= ro * 0.85 * (1 - Math.sqrt(1 - (1 - u) * (1 - u))) * sm(2.1, 1.5, at);
  r += h;
  let x = r * s,
    z = r * c;
  // the nose
  const nh = noseH(y),
    nw = noseW(y),
    t = x0 / nw;
  if (at < 0.6) {
    if (t < 1) z += nh * Math.pow(1 - Math.pow(t, 1.9), 1.35);
    const w = g2(x0, y, 0.0142, 0.1172, 0.0052, 0.0062);
    z += 0.0085 * w;
    x += Math.sign(s) * 0.0018 * w;
    z -= 0.002 * seg(x0, y, 0.0205, 0.123, 0.0218, 0.112, 0.0024);
  }
  // the lids lie on the ball of the eye
  const dx = Math.abs(x) - EYE.x,
    dy = y - EYE.y,
    R = EYE.r + 0.0014,
    d2 = R * R - dx * dx - dy * dy;
  if (d2 > 0 && c > 0) z = smax(z, EYE.z + Math.sqrt(d2), 0.0032);
  return [x, y, z];
};
// (and back: v by the height, th by how far across)
const vOf = (th, y) => {
  const yj = jaw(Math.abs(th));
  return (y - yj) / (YT - yj);
};
const thOf = (x, y) => {
  let a = 0,
    b = 1.6;
  const ax = Math.abs(x);
  for (let i = 0; i < 22; i++) {
    const m = (a + b) / 2;
    if (Math.abs(faceAt(m, vOf(m, y))[0]) < ax) a = m;
    else b = m;
  }
  return (Math.sign(x) * (a + b)) / 2;
};

// ==== where one half meets the other, top to bottom (mm; + is the side that is still a man's)
const SEAM = [
  [17, 226],
  [8.5, 211],
  [21, 200],
  [14, 196],
  [14.5, 188.5],
  [1.5, 180],
  [5.5, 175.5],
  [-3, 165.5],
  [0.5, 161],
  [-6.5, 147.5],
  [1, 138.5],
  [-5.5, 133],
  [-3.5, 128.5],
  [-10.5, 119.5],
  [-6, 111.5],
  [-9, 105.5],
  [-1.5, 98.5],
  [-5, 92.5],
  [-1, 86.5],
  [-2, 80],
  [3.5, 72.5],
  [-1.5, 62],
  [9.5, 52.5],
  [5.5, 47.5],
  [12, 38],
  [6, 31],
];
const seamX = (y) => {
  const q = y * 1000;
  if (q >= SEAM[0][1]) return SEAM[0][0] / 1000;
  for (let i = 1; i < SEAM.length; i++)
    if (q >= SEAM[i][1]) {
      const [x1, y1] = SEAM[i - 1],
        [x2, y2] = SEAM[i];
      return lerp(x2, x1, (q - y2) / (y1 - y2)) / 1000;
    }
  return SEAM[SEAM.length - 1][0] / 1000;
};
// down the neck it goes on from the jaw, by how far down it is (0 the jaw's edge, 1 the collar)
const NSEAM = [
  [0, 6],
  [0.2, 13],
  [0.4, 5],
  [0.6, 13],
  [0.8, 7],
  [1, 15],
];
const seamN = (u) => {
  for (let i = 1; i < NSEAM.length; i++)
    if (u <= NSEAM[i][0])
      return lerp(NSEAM[i - 1][1], NSEAM[i][1], (u - NSEAM[i - 1][0]) / (NSEAM[i][0] - NSEAM[i - 1][0])) / 1000;
  return NSEAM[NSEAM.length - 1][1] / 1000;
};
// (the same as an angle round the head)
const seamAt = (v, y) => (v >= 0 ? Math.asin(seamX(y) / ring(0, y)) : Math.asin(seamN(-v / 2) / 0.06));

// ==== the openings: between his lids, from the inner corner to the outer, and between his lips, from the corner of the mouth in
// (closed there, and parting toward the seam, so his teeth show through and run on into the glass). `shut`: how far the lids have come down.
const LID = { xi: 0.0212, yi: 0.1612, xo: 0.0527, yo: 0.1628, up: 0.006, lo: 0.0046 };
const lidY = (x, up, shut = 0) => {
  const t = clamp((x - LID.xi) / (LID.xo - LID.xi), 0, 1),
    c = lerp(LID.yi, LID.yo, t),
    hi = c + LID.up * Math.pow(Math.sin(PI * Math.pow(t, 0.86)), 0.8),
    lo = c - LID.lo * Math.pow(Math.sin(PI * Math.pow(t, 1.15)), 0.85);
  return lerp(up ? hi : lo, lerp(lo, hi, 0.2), shut);
};
const LIP = { x: 0.0292, y: 0.0812, c: 0.0835 };
const lipY = (x, up) => {
  const t = clamp(x / LIP.x, 0, 1),
    c = lerp(LIP.c, LIP.y, t * t),
    o = Math.pow(1 - t, 1.25);
  return up ? c + 0.0036 * o - 0.0006 * Math.exp(-((x / 0.004) ** 2)) : c - 0.003 * o;
};
// ==== the half that is still a man's
// Where its painting lies: across by the angle round the head, up by the height
const U0 = -0.26,
  U1 = 2.3;
const uvOf = (th, v) => [
  (th - U0) / (U1 - U0),
  v >= 0 ? 0.2 + 0.8 * v : v >= -1 ? 0.2 + 0.07 * v : 0.13 + 0.13 * (v + 1),
];
// (two spots of flat colour in a corner of it, where nothing of the face is: the edges of the lids, and the inside of the lips)
const KOHL = [0.985, 0.03],
  GUMS = [0.955, 0.03];
const YE = 0.163,
  YM = 0.083; // (the rows of the grid that open: the eye's and the mouth's)
// places from a to b, `step(x)` apart, that hit every node
const graded = (nodes, step) => {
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
// A smooth grid laid on the shape from the seam round to behind his ear, fine where the face is fine, slit at the eye and the mouth,
// with the slits' edges turned in. Its one morph target is the same with the lids shut.
function skinG() {
  const thI = thOf(LID.xi, LID.yi),
    thO = thOf(LID.xo, LID.yo),
    thM = thOf(LIP.x, LIP.y),
    vE = vOf(0, YE),
    vM = vOf(0, YM);
  const cols = graded([0, thI, thM, thO, 1.3, 2.25], (a) =>
      a < 0.25 ? 0.0185 : a < 0.7 ? 0.0235 : a < 1.2 ? 0.045 : 0.12,
    ),
    fine = (y) => (y > 0.07 && y < 0.097) || (y > 0.103 && y < 0.121) || (y > 0.148 && y < 0.179),
    rows = [
      ...graded([-2, -1], () => 0.2),
      ...graded([-1, 0], () => 0.25).slice(1),
      ...graded([0, vM, vE, 1], (v) => (fine(lerp(0.031, YT, v)) ? 0.0016 : 0.0033) / (YT - 0.031)).slice(1),
    ];
  const jI = cols.indexOf(thI),
    jO = cols.indexOf(thO),
    jM = cols.indexOf(thM),
    iE = rows.indexOf(vE),
    iM = rows.indexOf(vM),
    nr = rows.length,
    nc = cols.length;
  const pos = [],
    shut = [],
    uv = [],
    id = (i, j) => i * nc + j,
    low = new Map(), // the lower copy of each point along the two slits
    lo = (k) => low.get(k) ?? k,
    fall = (d, r) => (d >= r ? 0 : (1 - d / r) ** 2 * (1 + (2 * d) / r));
  // where point (i, j) of the grid lies: the rows over and under a slit draw apart to open it (`side`: which edge of it this is)
  const place = (i, j, side, closed) => {
    let v = rows[i],
      th = cols[j];
    if (v < 0) return [j < jI ? lerp(seamAt(v), thI, th / thI) : th, v];
    const yj = jaw(th);
    let y = lerp(yj, YT, v);
    const yE = lerp(yj, YT, vE),
      yM = lerp(yj, YT, vM);
    if (j >= jI && j <= jO) {
      const up = i > iE || (i === iE && side > 0);
      y += (lidY(faceAt(th, vE)[0], up, closed) - yE) * fall(Math.abs(y - yE), up ? 0.0145 : 0.0135);
    }
    if (j <= jM) {
      const up = i > iM || (i === iM && side > 0),
        x = lerp(seamX(YM), LIP.x, th / thM);
      y += (lipY(Math.max(0, x), up) - yM) * fall(Math.abs(y - yM), 0.011);
    }
    v = (y - yj) / (YT - yj);
    return [j < jI ? lerp(seamAt(v, y), thI, th / thI) : th, v];
  };
  const put = (i, j, side) => {
    const a = place(i, j, side, 0),
      b = place(i, j, side, 1),
      p = faceAt(...a);
    pos.push(...p);
    shut.push(...(b[1] === a[1] ? p : faceAt(...b)));
    uv.push(...uvOf(...a));
    return pos.length / 3 - 1;
  };
  for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) put(i, j, 1);
  for (let j = jI + 1; j < jO; j++) low.set(id(iE, j), put(iE, j, -1));
  for (let j = 0; j < jM; j++) low.set(id(iM, j), put(iM, j, -1));
  // (the row above a slit starts from the upper copies: only the one below it ends on the lower)
  const at = (i, j, end) => (end ? lo(id(i, j)) : id(i, j)),
    also = (l, ...k) => [...new Set([...l, ...k])].sort((a, b) => a - b),
    ix = quads(lines(nr - 1), lines(nc - 1), at),
    far = quads(also(lines(nr - 1, 2), iE, iM), also(lines(nc - 1, 2), jI, jO, jM), at);
  // the edges of the slits, turned in: the lids' to the ball of the eye, the lips' to the teeth
  const rim = (list, to, u) => {
    let p = null;
    for (const k of list) {
      const a = pos.length / 3;
      for (const P of [pos, shut]) {
        const q = P.slice(k * 3, k * 3 + 3);
        P.push(...q, ...to(q));
      }
      uv.push(...u, ...u);
      if (p !== null) for (const l of [ix, far]) l.push(p, p + 1, a + 1, p, a + 1, a);
      p = a;
    }
  };
  const inEye = (q) => {
      const x = q[0] - EYE.x,
        y = q[1] - EYE.y,
        z = q[2] - EYE.z,
        k = (EYE.r - 0.0004) / Math.hypot(x, y, z);
      return [EYE.x + x * k, EYE.y + y * k, EYE.z + z * k];
    },
    inMouth = (dy) => (q) => [q[0] * 0.98, q[1] + dy, q[2] - 0.0045],
    along = (i, a, b) => Array.from({ length: b - a + 1 }, (_, k) => id(i, a + k));
  rim(along(iE, jI, jO), inEye, KOHL);
  rim(along(iE, jI, jO).map(lo).reverse(), inEye, KOHL);
  rim(along(iM, 0, jM), inMouth(0.001), GUMS);
  rim(along(iM, 0, jM).map(lo).reverse(), inMouth(-0.001), GUMS);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  twoWays(g, ix, far);
  g.computeVertexNormals();
  g.morphAttributes.position = [new T.Float32BufferAttribute(shut, 3)];
  return g;
}

// Its painting, made on the unrolled face by the same places: an old man's skin, the paint of his kind round his eye, and the glass
// coming into him along the seam. (mm; colours are [r, g, b])
const N = 1024;
// the angle round the head of a place on it (the nose left out: the painting under it does not bunch up)
const angle = (x, y) => {
  let th = Math.asin(clamp(x / ring(0, y), -1, 1));
  for (let i = 0; i < 4; i++) {
    const r = ring(th, y) + relief(Math.abs(x), y) * sm(1.75, 1.15, Math.abs(th));
    th = Math.asin(clamp(x / r, -0.999, 0.999));
  }
  return th;
};
const paintSkin = () => {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d'),
    r = rng(41);
  const R = (a, b) => a + r() * (b - a);
  const pt = (th, v) => {
    const [u, w] = uvOf(th, v);
    return [u * N, (1 - w) * N];
  };
  const at = (x, y) => {
    const th = angle(x, y);
    return pt(th, vOf(th, y));
  };
  const col = (a, k = 1) => `rgba(${a[0]},${a[1]},${a[2]},${k})`;
  const spot = (x, y, rx, ry, a, k, rot = 0) => {
    const [px, py] = Array.isArray(x) ? x : at(x, y),
      s = N / 0.244;
    g.save();
    g.translate(px, py);
    g.rotate(rot);
    g.scale(rx * s, ry * s);
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    q.addColorStop(0, col(a, k));
    q.addColorStop(0.5, col(a, k * 0.62));
    q.addColorStop(1, col(a, 0));
    g.fillStyle = q;
    g.beginPath();
    g.arc(0, 0, 1, 0, 7);
    g.fill();
    g.restore();
  };
  // a brush line through face points, thick in the middle and tapering (w in mm)
  const line = (P, w, a, k, end = 0.12) => {
    const Q = P.map(([x, y]) => at(x / 1000, y / 1000)),
      cv = new T.CatmullRomCurve3(Q.map(([x, y]) => new T.Vector3(x, y, 0))),
      n = 26,
      L = [],
      s = N / 244;
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        p = cv.getPoint(u),
        t = cv.getTangent(u),
        h = (w * s * (end + (1 - end) * Math.sin(PI * u))) / 2;
      L.push([p.x - t.y * h, p.y + t.x * h, p.x + t.y * h, p.y - t.x * h]);
    }
    g.fillStyle = col(a, k);
    g.beginPath();
    g.moveTo(L[0][0], L[0][1]);
    for (const l of L) g.lineTo(l[0], l[1]);
    for (const l of L.reverse()) g.lineTo(l[2], l[3]);
    g.fill();
  };
  const hair = (p, q, w, a, k) => {
    g.strokeStyle = col(a, k);
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(p[0], p[1]);
    g.quadraticCurveTo((p[0] + q[0]) / 2 + (q[1] - p[1]) * 0.12, (p[1] + q[1]) / 2 - (q[0] - p[0]) * 0.12, q[0], q[1]);
    g.stroke();
  };
  const S = [158, 116, 90],
    mul = (k) => S.map((x) => Math.round(clamp(x * k, 0, 255)));
  g.fillStyle = col(S);
  g.fillRect(0, 0, N, N);
  // the weather in it
  for (let i = 0; i < 260; i++) {
    const p = [R(0, N), R(0, N)];
    spot(p, 0, R(0.004, 0.016), R(0.003, 0.011), r() < 0.5 ? mul(0.8) : mul(1.12), 0.16);
  }
  spot(0.004, 0.121, 0.016, 0.013, [150, 74, 54], 0.42);
  spot(0.05, 0.133, 0.026, 0.012, [152, 80, 56], 0.3);
  spot(0.01, 0.2, 0.05, 0.016, mul(1.16), 0.35);
  // light and shade out of the sculpt itself: how far each place lies in or out from what is round it
  {
    const W = 104,
      H = 128,
      f = new Float32Array(W * H);
    for (let i = 0; i < H; i++)
      for (let j = 0; j < W; j++) {
        const p = faceAt(lerp(U0, U1, (j + 0.5) / W), 1 - (i + 0.5) / H);
        f[i * W + j] = Math.hypot(p[0], p[2]);
      }
    const blur = (a, n) => {
      const b = new Float32Array(W * H),
        q = new Float32Array(W * H);
      for (let i = 0; i < H; i++)
        for (let j = 0; j < W; j++) {
          let s = 0;
          for (let k = -n; k <= n; k++) s += a[i * W + clamp(j + k, 0, W - 1)];
          b[i * W + j] = s / (2 * n + 1);
        }
      for (let i = 0; i < H; i++)
        for (let j = 0; j < W; j++) {
          let s = 0;
          for (let k = -n; k <= n; k++) s += b[clamp(i + k, 0, H - 1) * W + j];
          q[i * W + j] = s / (2 * n + 1);
        }
      return q;
    };
    const wide = blur(blur(f, 5), 5),
      near = blur(f, 2),
      m = document.createElement('canvas');
    m.width = W;
    m.height = H;
    const x = m.getContext('2d'),
      id = x.createImageData(W, H);
    for (let i = 0; i < W * H; i++) {
      const d = clamp((wide[i] - f[i]) / 0.008, -1, 1) * 0.75 + clamp((near[i] - f[i]) / 0.0022, -1, 1) * 0.35,
        dark = d > 0;
      id.data[i * 4] = dark ? 46 : 255;
      id.data[i * 4 + 1] = dark ? 20 : 226;
      id.data[i * 4 + 2] = dark ? 18 : 190;
      id.data[i * 4 + 3] = 255 * Math.min(0.62, dark ? d * 0.62 : -d * 0.2);
    }
    x.putImageData(id, 0, 0);
    g.imageSmoothingQuality = 'high';
    g.drawImage(m, 0, 0, N, N * 0.8);
  }
  // the shade under the head-cloth, and under the jaw
  {
    const [, y0] = pt(0, vOf(0, 0.214)),
      [, y1] = pt(0, vOf(0, 0.188));
    const q = g.createLinearGradient(0, y0, 0, y1);
    q.addColorStop(0, 'rgba(34,16,14,.75)');
    q.addColorStop(1, 'rgba(34,16,14,0)');
    g.fillStyle = q;
    g.fillRect(0, 0, N, y1);
    const [, y2] = pt(0, -0.05),
      [, y3] = pt(0, 0.05);
    const k = g.createLinearGradient(0, y3, 0, y2);
    k.addColorStop(0, 'rgba(38,20,18,0)');
    k.addColorStop(1, 'rgba(38,20,18,.5)');
    g.fillStyle = k;
    g.fillRect(0, y3, N, N - y3);
  }
  // the lines of an old man
  const DK = [62, 30, 22],
    LT = [214, 170, 132];
  const wrinkle = (P, w, k = 0.7) => {
    line(
      P.map(([x, y]) => [x + 0.2, y - w * 0.8]),
      w * 0.9,
      LT,
      k * 0.4,
    );
    line(P, w, DK, k);
  };
  for (const [P, w, k] of [
    [
      [
        [13, 199],
        [27, 200.5],
        [44, 199.5],
        [60, 194.5],
      ],
      1.3,
      0.55,
    ],
    [
      [
        [15, 206.5],
        [30, 208],
        [48, 206.5],
        [63, 201],
      ],
      1.3,
      0.5,
    ],
    [
      [
        [10.5, 193],
        [22, 194.5],
        [36, 194.5],
        [47, 193],
      ],
      1.0,
      0.4,
    ],
    [
      [
        [9, 175.5],
        [8.4, 183],
        [11, 191.5],
      ],
      1.7,
      0.75,
    ],
    [
      [
        [13.5, 178],
        [12.8, 184],
        [14.5, 189.5],
      ],
      1.1,
      0.5,
    ],
    [
      [
        [21, 154.2],
        [29, 149.3],
        [40, 147.8],
        [52, 151.5],
      ],
      1.4,
      0.65,
    ],
    [
      [
        [24, 149],
        [33, 144],
        [45, 143.6],
      ],
      1.0,
      0.45,
    ],
    [
      [
        [56, 166.5],
        [63, 170.5],
        [71, 176.5],
      ],
      1.2,
      0.6,
    ],
    [
      [
        [56.5, 163.5],
        [65, 164.5],
        [74, 167],
      ],
      1.2,
      0.6,
    ],
    [
      [
        [56, 160.5],
        [64, 157.5],
        [73, 157],
      ],
      1.2,
      0.6,
    ],
    [
      [
        [54.5, 157.5],
        [61, 152.5],
        [68, 150],
      ],
      1.0,
      0.5,
    ],
    [
      [
        [23.5, 118],
        [29.5, 109],
        [34.2, 98],
        [36.4, 88],
      ],
      2.2,
      0.5,
    ],
    [
      [
        [33.6, 97],
        [36.8, 86],
        [37.2, 77],
      ],
      1.3,
      0.5,
    ],
    [
      [
        [45, 121],
        [50, 108],
        [50.5, 95],
        [46, 82],
      ],
      1.5,
      0.5,
    ],
    [
      [
        [55, 116],
        [59, 104],
        [58, 91],
      ],
      1.1,
      0.38,
    ],
    [
      [
        [31, 79.5],
        [34.4, 72],
        [35, 62],
        [32.5, 54],
      ],
      1.7,
      0.65,
    ],
    [
      [
        [1, 66.6],
        [10, 66.2],
        [19, 68.5],
      ],
      1.6,
      0.6,
    ],
    [
      [
        [40, 76],
        [43, 66],
        [41, 55],
      ],
      1.0,
      0.4,
    ],
    [
      [
        [4, 157],
        [9, 156],
        [13.5, 158.5],
      ],
      1.0,
      0.4,
    ],
    [
      [
        [5, 151.5],
        [10, 151],
        [14, 154],
      ],
      0.9,
      0.35,
    ],
  ])
    wrinkle(P, w, k);
  // the nostril and the crease round the wing of the nose
  line(
    [
      [20.6, 124.5],
      [22.6, 118.5],
      [20.6, 111.6],
      [16, 109.4],
    ],
    1.8,
    [52, 22, 18],
    0.8,
  );
  spot(0.0098, 0.1106, 0.0046, 0.0024, [20, 8, 8], 1);
  spot(0.0098, 0.1106, 0.0034, 0.0018, [14, 5, 6], 1);
  // the lips: dry, dark where they meet
  {
    const top = (x) => [x, lipY(x / 1000, true) * 1000 + 5.4 - (x / 29) ** 2 * 4.6 - 1.1 * Math.exp(-((x / 3.4) ** 2))],
      bot = (x) => [x, lipY(x / 1000, false) * 1000 - 6.6 + (x / 29) ** 2 * 6];
    const poly = (f, up) => {
      g.beginPath();
      for (let x = -9; x <= 29; x += 2) {
        const p = at(...f(x).map((q) => q / 1000));
        x === -9 ? g.moveTo(...p) : g.lineTo(...p);
      }
      for (let x = 29; x >= -9; x -= 2) g.lineTo(...at(x / 1000, lipY(Math.max(0, x / 1000), up)));
      g.closePath();
    };
    for (const [f, up, k] of [
      [top, true, 0.72],
      [bot, false, 0.62],
    ]) {
      g.fillStyle = col([112, 56, 48], k);
      poly(f, up);
      g.fill();
      g.save();
      g.clip();
      for (let x = -8; x < 29; x += 1.3) {
        const y = lipY(Math.max(0, x / 1000), up) * 1000;
        line(
          [
            [x, y],
            [x + R(-0.5, 0.5), y + (up ? 2.4 : -3)],
            [x + R(-0.8, 0.8), y + (up ? 5 : -6)],
          ],
          0.55,
          r() < 0.6 ? [58, 22, 22] : [190, 128, 104],
          0.42,
        );
      }
      g.restore();
    }
    line(
      [
        [-6, lipY(0, true) * 1000 + 0.3],
        [8, lipY(0.008, true) * 1000 + 0.3],
        [20, lipY(0.02, true) * 1000 + 0.2],
        [30.5, 81],
      ],
      1.5,
      [34, 12, 14],
      0.9,
    );
    line(
      [
        [-6, lipY(0, false) * 1000 - 0.3],
        [8, lipY(0.008, false) * 1000 - 0.3],
        [20, lipY(0.02, false) * 1000 - 0.2],
        [30.5, 81],
      ],
      1.2,
      [34, 12, 14],
      0.8,
    );
    spot(0.031, 0.0808, 0.004, 0.003, [40, 16, 14], 0.75);
    // (the lines an old mouth is drawn in by: faint, and no two the same, or they are stitches)
    const q = rng(12);
    for (let x = 1.5; x < 26; x += lerp(2, 6.5, q())) {
      const y = top(x)[1] + lerp(0.3, 1.6, q());
      line(
        [
          [x, y],
          [x + 0.4 + x * 0.05 + lerp(-0.5, 0.5, q()), y + lerp(2, 6, q())],
        ],
        lerp(0.45, 0.8, q()),
        DK,
        lerp(0.08, 0.22, q()),
        0.3,
      );
    }
  }
  // the paint round his eye: a band of it brushed across from the nose to the temple, worn at its edges and run down the cheek
  {
    const INK = [21, 18, 33];
    for (let i = 0; i < 74; i++) {
      const u = r(),
        y0 = lerp(152.5, 175.5, u) + R(-1, 1),
        y1 = lerp(151, 178, u) + R(-1.5, 1.5),
        y2 = lerp(159, 172.5, u) + R(-1.5, 1.5),
        a = R(-9, 14),
        b = R(66, 88);
      const P = [];
      for (const [x, y] of [
        [a, y0],
        [30, y1],
        [54, lerp(y1, y2, 0.45)],
        [70, y2],
      ])
        P.push(at(x / 1000, y / 1000));
      if (b > 74) P.push(pt(R(1.12, 1.42), vOf(1.2, lerp(163.5, 170, u) / 1000)));
      g.strokeStyle = col(INK, R(0.16, 0.34));
      g.lineWidth = R(2.5, 9);
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(...P[0]);
      for (let k = 1; k < P.length - 1; k++)
        g.quadraticCurveTo(...P[k], (P[k][0] + P[k + 1][0]) / 2, (P[k][1] + P[k + 1][1]) / 2);
      g.lineTo(...P[P.length - 1]);
      g.stroke();
    }
    spot(0.037, 0.163, 0.023, 0.0125, INK, 0.9);
    spot(0.037, 0.163, 0.02, 0.0105, INK, 0.9);
    for (const [x, y, l, w] of [
      [27, 155, 36, 2.7],
      [33.5, 154, 14, 1.8],
      [46.5, 154, 25, 2],
    ]) {
      const P = [];
      for (let k = 0, q = x; k <= 7; k++, q += R(-0.5, 0.8)) P.push([q, y - (l * k) / 7]);
      for (const [n, f, k] of [
        [8, 0.62, 0.34],
        [6, 0.85, 0.36],
        [4, 1.15, 0.4],
        [3, 1.5, 0.4],
      ])
        line(P.slice(0, n), w * f, INK, k, 0.55);
    } // (where it has run)
    // the lids, and the lashes' line
    const lid = (up, w, k) => {
      const P = [];
      for (let i = 0; i <= 10; i++) {
        const x = lerp(LID.xi, LID.xo, i / 10);
        P.push([x * 1000, lidY(x, up) * 1000 + (up ? 0.7 : -0.7)]);
      }
      line(P, w, [9, 7, 14], k, 0.45);
    };
    lid(true, 3.4, 1);
    lid(false, 2.2, 0.95);
    line(
      [
        [24, 168.4],
        [36, 172.4],
        [48, 170.6],
        [54.5, 166],
      ],
      1.5,
      [8, 6, 12],
      0.8,
    );
    line(
      [
        [26, 167.2],
        [36, 170.4],
        [47, 169],
      ],
      1.6,
      [96, 84, 98],
      0.34,
    );
    line(
      [
        [26, 155],
        [37, 152.6],
        [48, 154.6],
      ],
      1.4,
      [92, 80, 92],
      0.3,
    );
  }
  // stubble, greyer and longer along the jaw
  {
    const edge = (x) =>
      x < 27 ? 104 - Math.max(0, 9 - x) * 0.1 : x < 38 ? lerp(103, 88, (x - 27) / 11) : lerp(88, 112, (x - 38) / 26); // its upper edge
    for (let i = 0; i < 90; i++) {
      const x = R(-8, 60),
        y = R(34, Math.min(edge(x), 98));
      if (y > 74 && x < 30) continue;
      spot(x / 1000, y / 1000, 0.01, 0.008, [112, 104, 100], 0.17);
    }
    const TONE = [
      [196, 190, 184],
      [158, 151, 146],
      [98, 90, 88],
      [70, 62, 62],
      [222, 216, 208],
    ];
    const whisker = (x, y, l, w, k) => {
      const p = at(x / 1000, y / 1000),
        dx = x < 26 && y > 86 ? (x - 4) * 0.05 : (12 - x) * 0.012,
        a = Math.atan2(1, dx + R(-0.35, 0.35)),
        s = N / 244;
      hair(p, [p[0] + Math.cos(a) * l * s, p[1] + Math.sin(a) * l * s], w * s, TONE[(r() * TONE.length) | 0], k);
    };
    for (let i = 0; i < 2600; i++) {
      const x = R(-9, 66),
        y = R(33, 112),
        e = edge(x);
      if (y > e) continue;
      if (y > 71.5 && x < 30.5) continue; // (none on his lips, and none over them: it read as the old head's moustache)
      const d = clamp((e - y) / 30, 0, 1),
        jawk = sm(74, 50, y);
      if (r() > 0.35 + d * 0.65) continue;
      whisker(x, y, R(1.1, 2.4) + jawk * R(1.5, 5), R(0.24, 0.5) + jawk * 0.16, R(0.45, 0.9));
    }
  }
  // the brow: grey, heavy, each hair laid the way it grows
  {
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < 230; i++) {
        const u = r(),
          x = lerp(13.5, 70, u),
          mid = u < 0.5 ? lerp(181, 188.6, u / 0.5) : lerp(188.6, 179.5, (u - 0.5) / 0.5),
          y = mid + R(-1, 1) * lerp(4.6, 2, u),
          p = at(x / 1000, y / 1000),
          a = -lerp(1.2, -0.42, Math.pow(u, 0.6)) + R(-0.3, 0.3),
          l = lerp(6.5, 9.5, r()) * (N / 244);
        hair(
          p,
          [p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l],
          pass ? R(1.3, 2.6) : R(2.6, 4.2),
          pass
            ? [
                [172, 165, 160],
                [128, 121, 118],
                [206, 200, 194],
                [92, 84, 82],
              ][(r() * 4) | 0]
            : [58, 50, 52],
          pass ? R(0.6, 0.95) : 0.5,
        );
      }
  }
  // where the glass starts: the skin gone ashen, and threads of glass run on into it
  {
    for (let y = 30; y < 215; y += 5) spot(seamX(y / 1000) + 0.001, y / 1000, 0.015, 0.009, [118, 126, 126], 0.3);
    for (let y = 30; y < 215; y += 4) spot(seamX(y / 1000), y / 1000, 0.0065, 0.005, [40, 48, 54], 0.5);
    g.lineJoin = 'round';
    for (const [w, k] of [
      [3.4, 0.3],
      [1.7, 0.55],
    ]) {
      g.strokeStyle = col([20, 14, 20], k);
      g.lineWidth = (w * N) / 244;
      g.beginPath();
      SEAM.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](...at((x + 0.8) * MM, y * MM)));
      g.stroke();
    } // (and the crease along it, where the glass stands over the skin)
    const thread = (x, y, a, l, w) => {
      const P = [[x, y]];
      let n = Math.max(3, Math.round(l / 4));
      while (n--) {
        a += R(-0.55, 0.55);
        const q = P[P.length - 1];
        P.push([q[0] + Math.cos(a) * 4, q[1] + Math.sin(a) * 4]);
        if (l > 14 && r() < 0.3) thread(...P[P.length - 1], a + (r() < 0.5 ? 0.8 : -0.8), l * 0.45, w * 0.7);
      }
      const Q = P.map(([X, Y]) => at(X / 1000, Y / 1000));
      for (const [dw, dx, c1, k] of [
        [1.8, 0, [24, 40, 46], 0.62],
        [0.7, -0.6, [150, 206, 204], 0.75],
      ])
        for (let i = 1; i < Q.length; i++) {
          g.strokeStyle = col(c1, k);
          g.lineWidth = Math.max(0.6, w * dw * 4.2 * (1 - (i - 1) / Q.length));
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(Q[i - 1][0] + dx, Q[i - 1][1] + dx);
          g.lineTo(Q[i][0] + dx, Q[i][1] + dx);
          g.stroke();
        }
    };
    for (const [x, y, a, l, w] of [
      [18, 199, 0.15, 30, 0.8],
      [10.5, 181, 0.5, 20, 0.7],
      [3, 163, -0.3, 14, 0.6],
      [-1.5, 98.5, 0.25, 26, 0.8],
      [3.5, 72.5, -0.2, 24, 0.8],
      [7.5, 55.5, 0.2, 30, 0.9],
      [9.5, 38, 0.1, 22, 0.8],
    ])
      thread(x, y, a, l, w);
  }
  g.fillStyle = '#07060b';
  g.fillRect(N * 0.97, N * 0.94, N * 0.03, N * 0.06);
  g.fillStyle = '#1f0a0c';
  g.fillRect(N * 0.94, N * 0.94, N * 0.03, N * 0.06);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

// the ball of his eye: its pole is the pupil, so the painting is rings (the angle out from the pupil runs down the canvas)
const paintEye = () => {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d'),
    r = rng(9);
  const Y = (deg) => (deg / 180) * 256;
  g.fillStyle = '#cfc4b8';
  g.fillRect(0, 0, 256, 256);
  let q = g.createLinearGradient(0, Y(26), 0, Y(75));
  q.addColorStop(0, 'rgba(150,120,112,0)');
  q.addColorStop(1, 'rgba(120,70,66,.75)');
  g.fillStyle = q;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 46; i++) {
    let x = r() * 256,
      y = Y(80);
    g.strokeStyle = `rgba(140,40,36,${0.25 + r() * 0.4})`;
    g.lineWidth = 0.6 + r() * 0.8;
    g.beginPath();
    g.moveTo(x, y);
    const e = Y(32 + r() * 24);
    while (y > e) {
      y -= 5;
      x += (r() - 0.5) * 7;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  // the iris: pale, faintly violet, dark round its edge
  g.fillStyle = '#a99cc4';
  g.fillRect(0, 0, 256, Y(26));
  for (let i = 0; i < 190; i++) {
    g.strokeStyle = r() < 0.5 ? 'rgba(232,224,250,.5)' : 'rgba(70,58,104,.5)';
    g.lineWidth = 0.7 + r();
    const x = r() * 256,
      a = Y(9 + r() * 5);
    g.beginPath();
    g.moveTo(x, a);
    g.lineTo(x + (r() - 0.5) * 3, Y(18 + r() * 7));
    g.stroke();
  }
  q = g.createLinearGradient(0, Y(19), 0, Y(29));
  q.addColorStop(0, 'rgba(24,18,40,0)');
  q.addColorStop(0.62, 'rgba(24,18,40,.95)');
  q.addColorStop(1, 'rgba(24,18,40,0)');
  g.fillStyle = q;
  g.fillRect(0, 0, 256, Y(29));
  g.fillStyle = '#060409';
  g.fillRect(0, 0, 256, Y(9.5));
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = T.RepeatWrapping;
  return t;
};
// The ball itself stays where it is. `uGaze` turns only the painting on it, so the shade of the lid and the light caught in it stay
// put; `uLight` is how much life is in it (the rig's eye colour, 0 when he lies dead).
const eyeMat = (map) => {
  const m = new T.ShaderMaterial({
    uniforms: {
      map: { value: map },
      uGaze: { value: new T.Matrix3() },
      uLight: { value: 1 },
      uFlash: { value: new T.Color(0) },
    },
    vertexShader:
      'varying vec3 vP; void main() { vP = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
    fragmentShader: `uniform sampler2D map; uniform mat3 uGaze; uniform float uLight; uniform vec3 uFlash; varying vec3 vP;
      void main() {
        vec3 p = normalize( vP ), g = p * uGaze;
        float out1 = acos( clamp( g.z, -1., 1. ) );
        vec3 c = textureLod( map, vec2( atan( g.y, g.x ) / 6.2832 + .5, 1. - out1 / 3.14159 ), 0. ).rgb;
        c *= mix( 1., .22, smoothstep( .08, .38, p.y + .12 * p.x * p.x ) ) * mix( .45, 1., smoothstep( .98, .7, abs( p.x ) + .12 ) ) * mix( .3, .74, min( uLight, 1. ) );
        c += ( vec3( .95, .9, .8 ) * smoothstep( .075, .045, length( p.xy - vec2( -.13, .16 ) ) ) + vec3( .1, .09, .11 ) * smoothstep( .2, .05, length( p.xy - vec2( .12, -.14 ) ) ) ) * min( uLight, 1. );
        c += vec3( .5, .36, 1. ) * max( 0., uLight - 1.7 ) * smoothstep( .46, .2, out1 );
        gl_FragColor = vec4( c + uFlash, 1. );
      }`,
  });
  m.emissive = m.uniforms.uFlash.value; // (what a blow lights on every other material of a rig: Char.animate)
  return m;
};

// ==== the half that is glass
// Hewn faces laid on the same shape, a little proud of it, with a hole broken in where the eye was and the cheek broken open from
// the seam nearly to the ear. Places on it: across and up in mm (across toward his right ear), or by the angle, or down the neck.
const gx = (x, y) => {
    const th = -thOf(x * MM, y * MM);
    return [th, vOf(th, y * MM)];
  },
  ga = (th, y) => [-th, vOf(th, y * MM)],
  gn = (th, v) => [-th, v];
const PIT = [
  [15.5, 172],
  [23.5, 178],
  [33, 178.5],
  [41.5, 183],
  [55, 177.5],
  [62.5, 167],
  [57.5, 160.5],
  [56, 151.5],
  [44.5, 147],
  [34, 150.5],
  [24.5, 145],
  [16.5, 157],
];
// where his nose was, from the seam to the seam
const NOSE = [
  [9.5, 138],
  [13, 131],
  [18.5, 124],
  [20, 115],
  [13.5, 109.5],
];
const GASH_T = [
    [11.5, 96.5],
    [18, 92.8],
    [25.5, 98.5],
    [33.5, 96],
    [41, 104],
    [49.5, 102.5],
    [56, 110.5],
  ],
  GASH_B = [
    [58, 95],
    [54, 87.5],
    [46.5, 81.5],
    [39, 77.8],
    [31, 70],
    [22.5, 71.5],
    [12.5, 66],
  ];
// unrolled flat (mm), to lay the faces out on
const flat = ([th, v]) => {
  const yj = jaw(Math.abs(th)) * 1000;
  return [th * 95, v >= 0 ? lerp(yj, YT * 1000, v) : v >= -1 ? yj + v * 26 : yj - 26 + (v + 1) * 85];
};
// (Bowyer-Watson: the triangles whose circles hold no other point)
const delaunay = (P) => {
  const n = P.length,
    Q = [...P, [-1e5, -1e5], [1e5, -1e5], [0, 1e5]];
  const circ = (a, b, c) => {
    const [ax, ay] = Q[a],
      [bx, by] = Q[b],
      [cx, cy] = Q[c],
      d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)),
      a2 = ax * ax + ay * ay,
      b2 = bx * bx + by * by,
      c2 = cx * cx + cy * cy,
      x = (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d,
      y = (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d;
    return { t: [a, b, c], x, y, r: (ax - x) ** 2 + (ay - y) ** 2 };
  };
  let tr = [circ(n, n + 1, n + 2)];
  for (let i = 0; i < n; i++) {
    const [x, y] = Q[i],
      ed = new Map(),
      keep = [];
    for (const t of tr) {
      if ((x - t.x) ** 2 + (y - t.y) ** 2 > t.r) {
        keep.push(t);
        continue;
      }
      for (let k = 0; k < 3; k++) {
        const a = t.t[k],
          b = t.t[(k + 1) % 3],
          key = ek(a, b);
        ed.set(key, ed.has(key) ? null : [a, b]);
      }
    }
    for (const e of ed.values()) if (e) keep.push(circ(e[0], e[1], i));
    tr = keep;
  }
  return tr.map((t) => t.t).filter((t) => t.every((k) => k < n));
};
const ek = (a, b) => Math.min(a, b) + '_' + Math.max(a, b); // (an edge, whichever way it is walked)
const within = (x, y, P) => {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++)
    if (P[i][1] > y !== P[j][1] > y && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0])
      c = !c;
  return c;
};
// The points it is cut between, where they stand, and the triangles between them (the two holes and the man's side left out)
const lay = () => {
  const r = rng(23),
    R = (a, b) => a + r() * (b - a),
    pts = [],
    add = (l, proud = 1.8, j = 0.9) => l.map((q) => pts.push([q[0], q[1], proud + R(-j, j)]) - 1);
  const seam = add(
      [
        ...SEAM.map(([, y]) => [seamAt(vOf(0, y * MM), y * MM), vOf(0, y * MM)]),
        ...NSEAM.slice(1).map(([u]) => [seamAt(-2 * u, 0), -2 * u]),
      ],
      2.1,
      0.35,
    ),
    pit = add(
      PIT.map((p) => gx(...p)),
      1.6,
      0.5,
    ),
    top = add(
      GASH_T.map((p) => gx(...p)),
      1.4,
      0.4,
    ),
    tip = add([ga(1.0, 111), ga(1.19, 118.5), ga(1.06, 104)], 1.4, 0.4),
    bot = add(
      GASH_B.map((p) => gx(...p)),
      1.4,
      0.4,
    ),
    nose = add(
      NOSE.map((p) => gx(...p)),
      1.4,
      0.3,
    );
  // brow, forehead, temple
  add([gx(11, 186.5), gx(29, 190.5), gx(51, 188.5), gx(67.5, 180)], 2.8);
  add([gx(17, 203), gx(49, 205), gx(74, 196)]);
  add([gx(4, 221), gx(38, 222), gx(74, 216)]);
  add([ga(1.2, 172), ga(1.36, 203), ga(1.62, 182)]);
  // that side of the nose
  add([gx(8.5, 170), gx(11, 153), gx(17.5, 139.5), gx(24.5, 126.5), gx(26, 113.5), gx(12.5, 104)], 1.5, 0.25);
  // the cheekbone, and under it to the break
  add([gx(29, 138.5), gx(48, 142), gx(66.5, 151.5), ga(1.3, 151), ga(1.72, 150)], 2.7);
  add([gx(29, 124.5), gx(45, 128), gx(63.5, 133), ga(1.36, 131), ga(1.78, 125)], 1.4);
  add([gx(36, 112), gx(56, 120.5), ga(1.42, 111)], 1.2);
  add([gx(15.5, 102)], 1.6, 0.3);
  // the jaw and the chin
  add([gx(8, 57.5), gx(25, 62), gx(39, 65), gx(51, 76.5), ga(1.17, 91)], 1.6);
  add([gx(5.5, 45.5), gx(21, 46.5), gx(37, 52), ga(0.94, 62), ga(1.22, 80), ga(1.5, 96)], 2.4);
  add(
    [0.14, 0.46, 0.8, 1.1, 1.4, 1.76].map((t) => gn(t, 0.015)),
    1.8,
    0.4,
  );
  // under it, and down the neck
  for (const [v, l] of [
    [-0.55, [0.3, 0.75, 1.2, 1.7]],
    [-1.04, [0.06, 0.55, 1.0, 1.45, 1.95]],
    [-1.4, [0.35, 0.8, 1.25, 1.8]],
    [-2, [0.4, 0.85, 1.35, 1.95]],
  ])
    add(
      l.map((t) => gn(t + R(-0.05, 0.05), v)),
      1.6,
      1.0,
    );
  // the back of the head, under the cloth
  for (const t of [2.1, 2.65, 3.25])
    add([ga(t, 215), ga(t + 0.15, 180), ga(t, 150), ga(t + 0.1, 122), gn(t, -0.02), gn(t + 0.1, -1.05), gn(t, -2)]);
  const F = pts.map(flat),
    X = pts.map(([th, v, out]) => {
      const p = faceAt(th, v),
        l = Math.hypot(p[0], p[2] + 0.02) || 1;
      return new T.Vector3(p[0] + (p[0] / l) * out * MM, p[1], p[2] + ((p[2] + 0.02) / l) * out * MM);
    });
  const at = (y) => seam[SEAM.findIndex((q) => q[1] === y)],
    gash = [at(92.5), ...top, ...tip, ...bot, at(72.5), at(80), at(86.5)],
    nostril = [at(138.5), ...nose, at(111.5), at(119.5), at(128.5), at(133)],
    pitF = pit.map((k) => F[k]),
    noseF = nostril.map((k) => F[k]),
    gashF = gash.map((k) => F[k]),
    S = seam.map((k) => F[k]);
  const mans = (x, y) => {
    let i = 1;
    while (i < S.length - 1 && y < S[i][1]) i++;
    return x > lerp(S[i][0], S[i - 1][0], clamp((y - S[i][1]) / (S[i - 1][1] - S[i][1]), 0, 1));
  };
  const tris = delaunay(F).filter((t) => {
    const x = (F[t[0]][0] + F[t[1]][0] + F[t[2]][0]) / 3,
      y = (F[t[0]][1] + F[t[1]][1] + F[t[2]][1]) / 3;
    return !within(x, y, pitF) && !within(x, y, gashF) && !within(x, y, noseF) && !mans(x, y);
  });
  return { pts, X, tris, pit, gash: gash.slice(0, -2), nostril: nostril.slice(0, -3), seam };
};
// Its geometry from triangles [three corners, o]: o.kind (0 a hewn face, 1 a broken edge, 2 the pit), o.rnd, o.n (the one normal of the
// whole face it is part of), o.cen and o.size (where that was struck, and how far it reaches), o.uv, o.thick (by corner: 0 at a hole,
// 1 well inside; for the pit how dark), o.form (by corner: the rounder shape of the head), o.edge (by side: how that edge takes the
// light, -1 for none).
const cut = (list) => {
  const A = { position: [], normal: [], uv: [], tone: [], cen: [], form: [], dist: [], edge: [] },
    n = new T.Vector3(),
    e = new T.Vector3(),
    m = new T.Vector3();
  for (const [V, o] of list) {
    n.subVectors(V[1], V[0]).cross(e.subVectors(V[2], V[0]));
    const area = n.length() || 1e-9,
      N = o.n || n.normalize(),
      cen = o.cen || m.copy(V[0]).add(V[1]).add(V[2]).divideScalar(3);
    for (let k = 0; k < 3; k++) {
      const f = o.form ? o.form[k] : N,
        d = [0, 0, 0];
      d[k] = (area / e.subVectors(V[(k + 1) % 3], V[(k + 2) % 3]).length()) * 1000; // (its height over the side across from it: the shader has the true distance to each, in mm)
      A.position.push(V[k].x, V[k].y, V[k].z);
      A.normal.push(N.x, N.y, N.z);
      A.form.push(f.x, f.y, f.z);
      A.uv.push(...(o.uv ? o.uv[k] : [0, 0]));
      A.tone.push(o.rnd, o.kind, o.thick[k]);
      A.cen.push(cen.x, cen.y, cen.z, o.size || 0.01);
      A.dist.push(...d);
      A.edge.push(...(o.edge || [0, 0, 0]));
    }
  }
  const g = new T.BufferGeometry();
  for (const k in A) g.setAttribute(k, new T.Float32BufferAttribute(A[k], k === 'uv' ? 2 : k === 'cen' ? 4 : 3));
  return g;
};
const guv = (th, v) => [(-th + 0.26) / 2.0, v >= 0 ? 0.2 + 0.8 * v : 0.2 + 0.1 * v];
function glassG() {
  const { pts, X, tris, pit, gash, nostril, seam } = lay(),
    r = rng(5),
    out = [],
    by = new Map(), // edge -> the triangles on it
    n = new T.Vector3(),
    e = new T.Vector3();
  for (const t of tris) {
    n.subVectors(X[t[1]], X[t[0]]).cross(e.subVectors(X[t[2]], X[t[0]]));
    t.area = n.length() / 2;
    n.normalize();
    if (n.x * X[t[0]].x + n.z * (X[t[0]].z + 0.02) < 0 && Math.abs(n.y) < 0.9) {
      t.reverse();
      n.negate();
    } // (facing out)
    t.n = n.clone();
    for (let k = 0; k < 3; k++) {
      const q = ek(t[k], t[(k + 1) % 3]);
      if (!by.has(q)) by.set(q, []);
      by.get(q).push(t);
    }
  }
  // Triangles that turn little from one another are one hewn face, of whatever shape: put together two at a time, the flattest pair
  // first, until none are left that would make a flat one. (Every triangle a face of its own read as a mesh, not as glass.)
  const own = new Map(tris.map((t) => [t, { l: [t], n: t.n.clone(), a: t.area }]));
  for (;;) {
    let best = null,
      flattest = 0.9;
    for (const [s, t] of by.values()) {
      const g = own.get(s),
        h = t && own.get(t);
      if (!t || g === h || g.a + h.a > 0.0011) continue;
      n.copy(g.n).multiplyScalar(g.a).addScaledVector(h.n, h.a).normalize();
      const c = Math.min(...g.l.map((q) => q.n.dot(n)), ...h.l.map((q) => q.n.dot(n)));
      if (c > flattest) {
        flattest = c;
        best = [g, h, n.clone()];
      }
    }
    if (!best) break;
    const [g, h, m] = best;
    g.n = m;
    g.a += h.a;
    g.l.push(...h.l);
    for (const t of h.l) own.set(t, g);
  }
  for (const g of new Set(own.values())) {
    const P = [...new Set(g.l.flatMap((t) => [...t]))],
      mid = P.reduce((v, k) => v.add(X[k]), new T.Vector3()).divideScalar(P.length);
    g.cen = mid.clone().lerp(X[P[(r() * P.length) | 0]], 0.75); // (where the blow fell that struck it off: near a corner, and the ripples run out from there)
    g.size = Math.max(...P.map((k) => X[k].distanceTo(mid)));
    g.rnd = r();
    if (mid.y < 0.06 && g.n.y > 0.1 && g.n.z > 0.85) g.n.setY(g.n.y - 0.24).normalize(); // (the front of his chin: it threw the sun at the lens, a pale smear, all the time he is looked at)
  }
  // How each edge takes the light: a ridge the more it turns and the more it faces the sun, no two the same; a valley not at all
  const lit = new Map();
  for (const [q, [s, t]] of by) {
    if (!t) lit.set(q, 0);
    const g = own.get(s),
      h = t && own.get(t);
    if (!t || g === h) continue;
    const [a, b] = q.split('_').map(Number),
      o = t.find((k) => k !== a && k !== b),
      ridge = e.subVectors(X[o], X[a]).dot(s.n) < 0,
      turned = 1 - g.n.dot(h.n);
    n.copy(g.n).add(h.n).normalize();
    lit.set(
      q,
      clamp((ridge ? 0.06 + turned * 3 : 0) * (0.15 + Math.max(0, n.dot(SUNWARD))) * lerp(0.2, 1.3, r() ** 1.6), 0, 1),
    );
  }
  const holes = new Set([...pit, ...gash, ...nostril, ...seam]),
    form = X.map(() => new T.Vector3());
  for (const t of tris) for (const k of t) form[k].addScaledVector(t.n, t.area);
  for (const f of form) f.normalize();
  for (const t of tris) {
    const g = own.get(t),
      side = (i, j) => lit.get(ek(t[i], t[j])) ?? -1;
    out.push([
      t.map((k) => X[k]),
      {
        kind: 0,
        rnd: g.rnd,
        n: g.n,
        cen: g.cen,
        size: g.size,
        uv: t.map((k) => guv(...pts[k])),
        thick: t.map((k) => (holes.has(k) ? 0 : 1)),
        form: t.map((k) => form[k]),
        edge: [side(1, 2), side(2, 0), side(0, 1)],
      },
    ]);
  }
  // Its thickness, round the pit and the break and along the seam: the broken edge, going `d` in and leaning to `to(k)`
  const rim = (l, to, d, lean, closed) => {
    const I = l.map((k) => {
      const p = X[k],
        h = Math.hypot(p.x, p.z + 0.02) || 1,
        q = p.clone(),
        c = to(p);
      q.x -= (p.x / h) * d;
      q.z -= ((p.z + 0.02) / h) * d;
      return q.lerp(c.setZ(q.z), lean);
    });
    for (let i = 0; i < l.length - (closed ? 0 : 1); i++) {
      const j = (i + 1) % l.length,
        s = by.get(ek(l[i], l[j]));
      if (!s || s.length > 1) continue;
      const o = { kind: 1, rnd: r() },
        [a, b, c, f] = [X[l[i]], X[l[j]], I[j], I[i]];
      out.push([[a, b, c], { ...o, thick: [0, 0, 1] }], [[a, c, f], { ...o, thick: [0, 1, 1] }]);
    }
    return I;
  };
  const mid = pit.reduce((v, k) => v.add(X[k]), new T.Vector3()).divideScalar(pit.length),
    pitI = rim(pit, () => mid.clone(), 0.006, 0.13, true);
  rim(gash, (p) => new T.Vector3(p.x, 0.0845 + Math.max(0, -p.x - 0.03) * 0.7, 0), 0.0055, 0.16);
  rim(nostril, () => new T.Vector3(-0.008, 0.121, 0), 0.0055, 0.16);
  rim(seam, (p) => new T.Vector3(p.x + 0.004, p.y, 0), 0.0045, 0.35);
  // The pit: rings of it going in, and down to nothing
  let ring = pitI,
    dark = 0.3;
  [
    [0.8, 0.013, 0.62],
    [0.55, 0.021, 0.9],
    [0.28, 0.027, 1],
  ].forEach(([k, z, dk], m) => {
    const next = pitI.map((p, i) => {
      const q = mid.clone().lerp(p, k * (1 + (((i * 7 + m * 3) % 5) - 2) * 0.03));
      return q.setZ(p.z - z + (mid.z - p.z) * (1 - k) * 0.5);
    });
    for (let i = 0; i < next.length; i++) {
      const j = (i + 1) % next.length,
        o = { kind: 2, rnd: r() };
      out.push(
        [[ring[i], ring[j], next[j]], { ...o, thick: [dark, dark, dk] }],
        [[ring[i], next[j], next[i]], { ...o, thick: [dark, dk, dk] }],
      );
    }
    ring = next;
    dark = dk;
  });
  const end = mid.clone().setZ(ring[0].z - 0.004);
  ring.forEach((p, i) => out.push([[p, ring[(i + 1) % ring.length], end], { kind: 2, rnd: 0, thick: [1, 1, 1] }]));
  return cut(out);
}
const SUNWARD = new T.Vector3(-0.75, 0.6, 0.35).normalize(); // (his right, up and forward: where the light is on him in the narrows)

// What is painted for it, by `guv`: red, old breaks deep in it, seen through its face; green, cracks in the face; blue, frost.
const paintGlass = () => {
  const n = 512,
    c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d'),
    r = rng(61),
    R = (a, b) => a + r() * (b - a),
    at = (x, y) => {
      const [u, w] = guv(...gx(x, y));
      return [u * n, (1 - w) * n];
    };
  g.fillStyle = '#000';
  g.fillRect(0, 0, n, n);
  g.globalCompositeOperation = 'lighter';
  // the breaks: sheets of light, sharp along one side and lost toward the other; and specks
  for (let i = 0; i < 46; i++) {
    const l = R(24, 92),
      w = R(10, 44),
      k = R(0.18, 0.62);
    g.save();
    g.translate(R(0, n), R(0, n));
    g.rotate(R(0, 6.3));
    const q = g.createLinearGradient(0, 0, 0, w);
    q.addColorStop(0, `rgba(255,0,0,${k})`);
    q.addColorStop(0.16, `rgba(255,0,0,${k * 0.42})`);
    q.addColorStop(1, 'rgba(255,0,0,0)');
    g.fillStyle = q;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(l * 0.5, -l * R(0.02, 0.16), l, 0);
    g.lineTo(l * R(0.6, 0.95), w);
    g.lineTo(l * R(0.05, 0.4), w * R(0.6, 1));
    g.fill();
    g.restore();
  }
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(255,0,0,${R(0.2, 0.7)})`;
    g.beginPath();
    g.arc(R(0, n), R(0, n), R(0.4, 1.3), 0, 7);
    g.fill();
  }
  // the cracks: out from the eye and from the break in the cheek, forking; and each goes down into it, a sheet hanging off the line
  const crack = ([x, y], a, l, w) => {
    for (let left = l; left > 0;) {
      const s = R(7, 19),
        k = 0.35 + 0.65 * (left / l);
      a += R(-0.5, 0.5);
      const x2 = x + Math.cos(a) * s,
        y2 = y + Math.sin(a) * s;
      g.strokeStyle = `rgba(0,255,0,${0.9 * k})`;
      g.lineWidth = w * k;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x2, y2);
      g.stroke();
      g.fillStyle = `rgba(150,0,0,${0.32 * k})`;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x2, y2);
      g.lineTo(x2 + R(2, 9), y2 + R(8, 24) * k);
      g.lineTo(x + R(2, 9), y + R(8, 24) * k);
      g.fill();
      if (left > 30 && r() < 0.42)
        crack([x2, y2], a + (r() < 0.5 ? 1 : -1) * R(0.5, 1.1), left * R(0.3, 0.6), w * 0.65);
      x = x2;
      y = y2;
      left -= s;
    }
  };
  for (const [x, y, a, l, w] of [
    [43.5, 181, -1.2, 95, 2],
    [21.5, 179, -1.9, 60, 1.5],
    [61.5, 169.5, -0.35, 130, 1.8],
    [53.5, 151, 1.0, 85, 1.9],
    [31.5, 146, 1.75, 70, 1.5],
    [56, 111, -0.5, 70, 1.6],
    [39, 77.5, 1.9, 70, 1.7],
    [22.5, 71, 1.4, 60, 1.4],
    [41, 104.5, -1.3, 55, 1.4],
  ])
    crack(at(x, y), a, l, w);
  for (let i = 0; i < 1500; i++) {
    const x = R(0, n),
      y = R(0, n),
      a = R(0, 6.3),
      l = R(1, 6);
    g.strokeStyle = `rgba(0,0,255,${R(0.1, 0.55)})`;
    g.lineWidth = R(0.5, 1.4);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  return t;
};
// Dark glass with no light of its own (it says who is watching only in his blade: docs/bible.md). Each hewn face is a little dished and
// rippled, and throws back one piece of the desert: the sand, the haze where it meets the sky, the sky, the sun. Behind that it is
// seen into, the old breaks sliding as the eye moves. It is thin, and so greener, by the holes in it.
const glassMat = (map) => {
  const m = new T.ShaderMaterial({
    side: T.DoubleSide,
    fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      uSun: { value: new T.Vector3(-34, 30, 12).normalize() }, // (the wash's: level.js, DAY)
      uIn: { value: map },
      uFlash: { value: new T.Color(0) },
    },
    vertexShader: `attribute vec3 tone, form, dist, edge; attribute vec4 cen;
      varying vec3 vW, vN, vT, vD, vE, vF, vP; varying vec2 vU;
      #include <fog_pars_vertex>
      void main() {
        vec4 w = modelMatrix * vec4( position, 1. );
        mat3 m = mat3( modelMatrix );
        vW = w.xyz; vN = m * normal; vF = m * form; vP = m * ( position - cen.xyz ) / cen.w;
        vT = tone; vD = dist; vE = edge; vU = uv;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 uSun, uFlash; uniform sampler2D uIn;
      varying vec3 vW, vN, vT, vD, vE, vF, vP; varying vec2 vU;
      #include <common>
      #include <fog_pars_fragment>
      vec3 land( vec3 d ) {
        vec3 c = d.y > 0. ? mix( vec3( 1., .84, .6 ), vec3( .1, .22, .46 ), smoothstep( 0., .55, d.y ) ) : mix( vec3( .52, .34, .16 ), vec3( .16, .1, .05 ), smoothstep( 0., -.5, d.y ) );
        float s = max( dot( d, uSun ), 0. ), g = smoothstep( .972, .9995, s );
        return c + vec3( 1., .93, .78 ) * ( pow( s, 7. ) * .9 + g * g * g * 6. );
      }
      void main() {
        vec3 V = normalize( cameraPosition - vW ), N = normalize( vN ), q = vP, c;
        float r = length( q ), thick = clamp( vT.z, 0., 1. );
        if ( vT.y < .5 ) N = normalize( N - q * ( .13 + .16 * vT.x ) - normalize( q + 1e-4 ) * sin( r * 17. + vT.x * 30. ) * .035 * ( 1. - smoothstep( .3, 1.5, r ) ) );
        float nv = dot( N, V );
        if ( vT.y > .5 && nv < 0. ) { N = -N; nv = -nv; }
        if ( nv < .04 ) { N = normalize( N + V * ( .04 - nv ) ); nv = .04; }
        float F = .05 + .3 * pow( 1. - nv, 4. ), sun = max( dot( normalize( vF ), uSun ), 0. ), lit = max( dot( N, uSun ), 0. );
        vec3 S = land( reflect( -V, N ) ) * F;
        if ( vT.y > 1.5 ) {
          c = mix( vec3( .01, .036, .036 ) * ( .3 + 1.2 * lit ) * ( .5 + vT.x ), vec3( 0. ), smoothstep( .1, .85, thick ) ) + S * .3 * ( 1. - smoothstep( .1, .7, thick ) );
        } else if ( vT.y > .5 ) {
          c = mix( vec3( .2, .46, .4 ), vec3( .03, .12, .11 ), thick ) * ( .22 + .35 * vT.x + .9 * lit ) + S * .6;
        } else {
          vec3 I = refract( -V, N, .66 ), U = normalize( vec3( vW.z - cameraPosition.z, 0., cameraPosition.x - vW.x ) );
          vec3 on = texture2D( uIn, vU ).rgb;
          float deep = texture2D( uIn, vU + vec2( dot( I, U ) * .06, I.y * .05 ) ).r, thin = 1. - smoothstep( 0., .8, thick );
          c = mix( vec3( .01, .042, .04 ), vec3( .05, .19, .165 ), thin ) * ( .12 + 1.15 * sun * sun ) * ( .5 + .8 * vT.x );
          c += deep * vec3( .05, .17, .155 ) * ( .25 + .9 * sun ) + S * .85;
          // the edges between its faces, chipped along their length
          float chip = smoothstep( .12, .5, texture2D( uIn, vU * vec2( 3.1, 2.3 ) + .37 ).b + .35 * texture2D( uIn, vU * .9 ).b ), w = max( fwidth( vD.x ) + fwidth( vD.y ) + fwidth( vD.z ), .02 ) * .4;
          vec3 l = max( vE, 0. ) * ( 1. - smoothstep( vec3( chip * .25 ), vec3( .1 + chip * .5 + w ), vD + step( vE, vec3( -.5 ) ) * 100. ) );
          c += vec3( .7, .88, .8 ) * max( l.x, max( l.y, l.z ) ) * ( .3 + .9 * chip );
          c += vec3( .34, .56, .5 ) * on.g * ( .12 + .55 * sun ) + vec3( .22, .36, .33 ) * on.b * thin * ( .2 + .8 * sun );
        }
        gl_FragColor = vec4( max( c, 0. ) + uFlash, 1. );
        #include <fog_fragment>
      }`,
  });
  m.emissive = m.uniforms.uFlash.value; // (as the eye's)
  return m;
};

// ==== what is behind both: his jaws, the teeth in them back to the ear, and nothing behind those
// The line the teeth meet on (mm), by the angle round to his right, and how far out they stand there: the one arch, inside the face
const biteY = spline([
  [-0.4, 81.6],
  [-0.1, 82.2],
  [0.1, 82.4],
  [0.3, 84.6],
  [0.5, 89.2],
  [0.8, 98.2],
  [1.1, 108.6],
]);
const arch = (() => {
  const K = [];
  for (let t = -0.45; t < 1.31; t += 0.05) {
    let m = 1;
    for (let d = -11; d <= 13; d += 4) {
      const p = faceAt(-t, vOf(-t, (biteY(t) + d) * MM));
      m = Math.min(m, Math.hypot(p[0], p[2]));
    }
    K.push([t, m]);
  } // (the innermost the face comes, over the height of the teeth)
  return spline(
    K.map(([t, m], i) => {
      const near = K.slice(Math.max(0, i - 3), i + 4),
        mean = near.reduce((s, k) => s + k[1], 0) / near.length;
      return [t, Math.min(mean, m + 0.001) - lerp(0.0068, 0.0085, clamp(t, 0, 1))];
    }),
  );
})();
const onArch = (t, up = 0, out = 0) => {
  const r = arch(t) + out * MM;
  return new T.Vector3(-Math.sin(t) * r, (biteY(t) + up) * MM, Math.cos(t) * r);
};
// Each tooth from the middle back: how wide, how high (mm)
const UPPER = [
    [9.4, 10.4],
    [7.6, 9.4],
    [8.4, 11.2],
    [8.0, 9.6],
    [8.2, 9.2],
    [9.8, 8.8],
    [9.6, 8.6],
    [9.0, 8.0],
    [8.2, 7.2],
    [7.4, 6.4],
  ],
  LOWER = [
    [6.6, 8.8],
    [7.0, 8.8],
    [8.0, 9.8],
    [8.0, 8.8],
    [8.4, 8.4],
    [10, 8.0],
    [9.8, 7.6],
    [9.2, 7.0],
    [8.2, 6.4],
    [7.2, 5.8],
  ];
// and where along the arch it stands: { t its middle, d how much of the arch it takes, w, h, i which it is }; `left`: how many of the man's side
const seats = (list, left) => {
  const out = [],
    slope = (f, t) => (f(t + 0.02) - f(t - 0.02)) / 0.04;
  for (const [dir, n] of [
    [1, list.length],
    [-1, left],
  ])
    for (let i = 0, t = 0; i < n; i++) {
      const [w, h] = list[i],
        d = (w * MM) / Math.hypot(arch(t), slope(arch, t), slope(biteY, t) * MM);
      out.push({ t: t + (dir * d) / 2, d, w, h, i });
      t += dir * d;
    }
  return out.sort((a, b) => a.t - b.t);
};
// The teeth and the gums they are rooted in, one mesh, bone to brown to black in its vertex colours
function jawsG() {
  const r = rng(77),
    R = (a, b) => a + r() * (b - a),
    pos = [],
    col = [],
    ix = [],
    far = [],
    along = new T.Vector3(),
    rise = new T.Vector3(),
    out = new T.Vector3(),
    p = new T.Vector3();
  const SEG = 10;
  const tooth = ({ t, w, h, i }, up) => {
    if (!up && t > 0 && i === 5) return; // (one is gone)
    const at = onArch(t),
      snapped = up && t > 0 && i === 3,
      dead = t > 0 && i === (up ? 6 : 1);
    along.subVectors(onArch(t + 0.03), onArch(t - 0.03)).normalize();
    rise.set(0, 1, 0).addScaledVector(along, -along.y).normalize();
    out.crossVectors(rise, along);
    const lean = R(-0.085, 0.085),
      turn = R(-0.2, 0.2),
      k = R(0.9, 1.05),
      worn = R(-0.35, 0.8), // (how far its edge falls short of the next one's)
      shade = lerp(1, 0.55, clamp(t / 1.1, 0, 1)) * R(0.74, 1.04) * (dead ? 0.55 : 1),
      dog = i === 2,
      back = i > 4,
      D = back ? 3.6 : dog ? 2.9 : 2.3,
      n0 = pos.length / 3;
    // rings from the biting edge to the root: how far up it, half its width there, half its depth, how far it swells out
    const rings = [
      [0, 0, 0, 0],
      [0, 0.62, back ? 0.8 : 0.42, 0],
      [0.05, 0.84, back ? 0.96 : 0.6, 0.05],
      [0.18, 0.95, back ? 1 : 0.78, 0.2],
      [0.48, 0.97, 1.02, 0.43],
      [0.82, 0.8, 1.04, 0.36],
      [1.12, 0.66, 0.92, 0],
      [1.5, 0.5, 0.7, -0.3],
    ];
    for (const [q, hw, hd, ot] of rings)
      for (let a = 0; a < SEG; a++) {
        const c = Math.cos((a / SEG) * PI * 2),
          s = Math.sin((a / SEG) * PI * 2),
          X =
            Math.sign(c) * Math.pow(Math.abs(c), 0.72) * hw * (w / 2) * k * (dog && q < 0.2 ? 1 - (0.2 - q) * 2.4 : 1),
          Z = Math.sign(s) * Math.pow(Math.abs(s), 0.72) * hd * D + ot + (up ? 0.7 : -0.7);
        let Y =
          (snapped ? Math.max(q, 0.47 + 0.13 * Math.sin((a / SEG) * PI * 2 + 0.6)) : q) * h +
          0.25 +
          Math.max(0, worn * (1 - q));
        if (q < 0.1 && dog) Y -= 0.7 * (1 - Math.abs(c)); // (a point to it)
        if (q < 0.1 && back) Y += 0.55 * Math.cos((a / SEG) * PI * 4); // (and cusps)
        if (!up) Y = -Y;
        p.copy(at)
          .addScaledVector(along, (X * Math.cos(turn) - Z * Math.sin(turn) * 0.5 + Y * lean) * MM)
          .addScaledVector(rise, Y * MM)
          .addScaledVector(out, (Z + X * Math.sin(turn)) * MM);
        pos.push(p.x, p.y, p.z);
        const root = sm(0.4, 1.05, q),
          m = shade * (1 - 0.5 * Math.pow(Math.abs(c), 4)); // (dark where it meets the next)
        col.push(lerp(0.76, 0.28, root) * m, lerp(0.67, 0.17, root) * m, lerp(0.48, 0.075, root) * m);
      }
    const of = (q, a) => n0 + q * SEG + (a % SEG);
    ix.push(...quads(lines(rings.length - 1), lines(SEG), of, up));
    far.push(...quads([0, 3, 5, 7], lines(SEG, 2), of, up));
  };
  // the gum: scalloped between the teeth, a swell over the root of each, going back up out of sight
  const gum = (row, up) => {
    const n0 = pos.length / 3,
      ROWS = 6,
      line = row.flatMap(({ t, d, h }) =>
        [0, 1, 2, 3, 4, 5].map((k) => [t + d * (k / 6 - 0.5), h, 0.5 - 0.5 * Math.cos((k / 3) * PI)]),
      );
    line.forEach(([t, h, o], j) => {
      // (o: 1 at the middle of a tooth, 0 between two)
      [
        [h - 2.6 + 2.9 * o, 0.6 + 1.2 * o, 0.4],
        [h - 1.4 + 2.9 * o, 1.8 + 1.0 * o, 0.9],
        [h + 1.6 + 1.2 * o, 2.0 + 1.3 * o, 1.1],
        [h + 5, 1.6 + 1.1 * o, 0.75],
        [h + 9.5, 0.2 + 0.5 * o, 0.4],
        [h + 15, -4.6, 0.15],
      ].forEach(([y, z, k], q) => {
        p.copy(onArch(t, up ? y : -y, z));
        pos.push(p.x, p.y, p.z);
        const m = k * (0.6 + 0.55 * o) * lerp(1, 0.5, clamp(t / 1.1, 0, 1));
        col.push(0.105 * m, 0.082 * m, 0.085 * m);
      });
    });
    const of = (j, q) => n0 + j * ROWS + q;
    ix.push(...quads(lines(line.length - 1), lines(ROWS - 1), of, !up));
    far.push(...quads(lines(line.length - 1, 3), [0, 2, 5], of, !up));
  };
  const top = seats(UPPER, 3),
    bottom = seats(LOWER, 4);
  for (const s of top) tooth(s, true);
  for (const s of bottom) tooth(s, false);
  gum(top, true);
  gum(bottom.slice(1), false);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  twoWays(g, ix, far);
  g.computeVertexNormals();
  return g;
}
// and behind them the dark: the shape of the head again, well inside itself (never past the edge of the jaw)
function voidG() {
  const pos = [],
    ix = [],
    A = 14,
    B = 18;
  for (let i = 0; i <= A; i++)
    for (let j = 0; j <= B; j++) {
      const th = lerp(-2.3, 0.75, j / B),
        y = lerp(Math.max(0.05, jaw(Math.abs(th)) + 0.013), 0.215, i / A),
        p = faceAt(th, vOf(th, y)),
        l = Math.hypot(p[0], p[2]),
        k = (y < 0.135 ? Math.min(l - 0.012, arch(clamp(-th, -0.4, 1.25)) - 0.006) : l - 0.032) / l;
      pos.push(p[0] * k, y, p[2] * k);
      if (!i || !j) continue;
      const c = i * (B + 1) + j,
        b = c - B - 1;
      ix.push(b - 1, b, c, b - 1, c, c - 1);
    }
  // and a wall down the seam behind the hole where his nose was: the inside of the half he still has was seen through it
  for (let i = 0, n = pos.length / 3; i <= 16; i++) {
    const y = lerp(0.107, 0.141, i / 16),
      v = vOf(0, y),
      [x, , z] = faceAt(seamAt(v, y), v);
    pos.push(x + 0.0003, y, z - 0.0012, x + 0.0003, y, z - 0.03);
    if (i) ix.push(n + 2 * i - 2, n + 2 * i, n + 2 * i + 1, n + 2 * i - 2, n + 2 * i + 1, n + 2 * i - 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(ix);
  return g;
}

// ==== hung on him
// What shows between his veil and his head-cloth while he wears both: the dark band painted across his eyes, as all his kind have it,
// and the eyes two lights in it, almonds, the inner corner lower (his left; the other is this turned over)
const slitG = () => {
  const s = new T.Shape();
  s.moveTo(-0.0165, -0.0035);
  s.quadraticCurveTo(-0.004, 0.0115, 0.0165, 0.002);
  s.quadraticCurveTo(0.003, -0.0095, -0.0165, -0.0035);
  return new T.ShapeGeometry(s, 8);
};
let KIT = null;
const kit = () =>
  (KIT ||= {
    skin: skinG(),
    skinT: paintSkin(),
    eye: new T.SphereGeometry(EYE.r, 28, 20),
    eyeT: paintEye(),
    glass: glassG(),
    glassT: paintGlass(),
    jaws: jawsG(),
    dark: voidG(),
    band: new T.CylinderGeometry(0.1145, 0.1145, 0.056, 28, 1, true, -1.25, 2.5),
    slit: slitG(),
    turban: turbanG(),
    ruff: ruffG(),
    mantle: mantleG(),
    tail: tailG(),
    veil: veilG(),
    sleeve: sleeveG(),
    robe: robeG(),
    shirt: shirtG(),
    sash: sashG(),
    bound: boundG(),
    fist: fistG(),
    open: openG(),
    hilt: hiltG(),
    boot: bootG(),
    curtain: curtainG((th, y) => {
      if (y < jaw(Math.abs(th)) - 0.004) return 0;
      const p = faceAt(th, Math.max(0, vOf(th, y)));
      return Math.hypot(p[0], p[2]);
    }),
  });
// Make it all ahead of time: a fifth of a second's work on a desktop, more on a phone, so where nothing is on the screen.
export const readyHalf = () => void kit();

const at2 = new T.Vector3();
// How each piece of him is hung: on `to`, its material put with the rig's (`mats`), so that a blow lights it with the rest.
const hanger = (mats) => (to, geo, mat, cloth) => {
  const m = geo.attributes.skinWeight ? new T.SkinnedMesh(geo, mat) : new T.Mesh(geo, mat);
  m.castShadow = !!cloth; // (the big pieces only: the face is inside the head-cloth, and a hand's shadow is a dot of it)
  // Drawn before the land. three.js draws what is solid by its material, oldest first, which is the sand, the rocks and the sky; in
  // his close-up he covers half of that, and it was all worked out and then painted over. (The same picture, a fifth sooner.)
  m.renderOrder = -1;
  // A few metres off, and for its shadow, its lighter self is drawn (wraps.js, `twoWays`): a quarter of the triangles, and no eye can
  // tell. (How far off is by how big he is in the picture, whatever the lens: five metres, in play.)
  // (`near` by its name, never as `geo.index`: every one of him shares these shapes, and one made after another had been drawn far off
  // took the rough one for the fine, and wore it in his close-up.)
  const { near, far } = geo.userData;
  if (far) {
    const at = new T.Vector3();
    m.onBeforeShadow = () => (geo.index = far);
    m.onBeforeRender = (r, s, cam) => {
      const d = at.setFromMatrixPosition(m.matrixWorld).distanceTo(at2.setFromMatrixPosition(cam.matrixWorld));
      geo.index = d > 2.6 * cam.projectionMatrix.elements[5] ? far : near;
    };
  }
  to.add(m);
  if (mat.emissive && !mats.includes(mat)) mats.push(mat);
  return m;
};

// `J` the rig's joints, `o` its look, `mats` its materials (each of these joins them, so a blow lights it with the rest), `light` the
// material of its eyes, which the game brightens and puts out. He wears the veil until `unveil()`; the head-cloth, the turns of
// cloth round his neck and the mantle are the same before and after, only the cut knocks the first back a little.
export function halfHead(J, o, mats, light) {
  const K = kit(),
    rim = o.rim ?? 0x40382c,
    wrap = clothMat(o.wrap, rim, true),
    veil = clothMat(o.veil || o.wrap, rim),
    bare = new T.Group(),
    turban = new T.Group();
  const add = hanger(mats);
  const band = add(J.neck, K.band, toon(o.paint, { rim }));
  band.position.y = 0.162;
  band.scale.set(0.9, 1, 1.04);
  for (const sd of [-1, 1]) {
    const e = add(J.neck, K.slit, light);
    e.position.set(sd * 0.0385, 0.1675, 0.1135);
    e.rotation.y = sd * 0.33;
    e.scale.x = sd;
  }
  add(J.neck, K.veil, veil, true);
  const worn = [...J.neck.children];
  const skin = add(bare, K.skin, toon(0xffffff, { rim, map: K.skinT, gradientMap: softRamp(), side: T.DoubleSide })),
    eye = add(bare, K.eye, eyeMat(K.eyeT));
  eye.position.set(EYE.x, EYE.y, EYE.z);
  const glass = add(bare, K.glass, glassMat(K.glassT));
  add(bare, K.jaws, shaded(0xffffff));
  add(bare, K.dark, new T.MeshBasicMaterial({ color: 0x010202, side: T.DoubleSide }));
  add(bare, K.curtain, veil, true);
  add(turban, K.turban, wrap, true).position.set(0, -0.17, 0.02);
  add(J.chest, K.ruff, clothMat(o.veil || o.wrap, rim, true)).position.y = J.neck.position.y;
  J.neck.add(bare, turban);
  const v = new T.Vector3(),
    gaze = new T.Matrix4(),
    turn = new T.Euler(0, 0, 0, 'YXZ');
  let was = 0,
    gy = 0,
    gp = 0;
  const half = {
    at: null, // (where he looks, a point in the world; null: at the hero)
    lids: 0, // (how far they are shut, 0 to 1; he does not blink)
    life: null, // (the light in his eye, as `light` has it, for a scene that opens it while he lies dead; null: the game's own)
    hung: [], // (what his cloth hangs from: `halfBody`)
    sunk: 0, // (1: his glass a little back inside his head, for a look at him from the other side: edges of it stood past his brow and lip)
    unveil(on = true) {
      for (const m of worn) m.visible = !on;
      bare.visible = on;
      turban.position.set(0, on ? 0.18 : 0.17, -0.02);
      turban.rotation.set(on ? -0.17 : -0.06, 0, on ? 0.05 : 0);
    },
    // His eye finds whoever he is after before his head does, and stays on him.
    update() {
      const dt = clamp(G.time - was, 0, 0.1);
      was = G.time;
      for (const [b, by] of half.hung) {
        const e = b.parent.matrixWorld.elements, // (its axes in the world: how far each of them points up)
          k = -by / Math.hypot(e[4], e[5], e[6]);
        b.position.x = damp(b.position.x, e[1] * k, 8, dt);
        b.position.z = damp(b.position.z, e[9] * k, 8, dt);
      }
      if (!bare.visible) return;
      const life = half.life ?? light.color.b, // (out when he lies dead)
        P = G.player;
      if (half.at) v.copy(half.at);
      else if (P) v.set(P.pos.x, P.pos.y + 1.6, P.pos.z);
      else v.set(0, 0, 0);
      J.neck.worldToLocal(v).sub(eye.position);
      const open = life > 0.05;
      gy = damp(gy, open ? clamp(Math.atan2(v.x, v.z), -0.5, 0.55) : 0, 14, dt);
      gp = damp(gp, open ? clamp(-Math.atan2(v.y, Math.hypot(v.x, v.z)), -0.2, 0.28) : 0, 14, dt);
      eye.material.uniforms.uGaze.value.setFromMatrix4(gaze.makeRotationFromEuler(turn.set(gp, gy, 0)));
      eye.material.uniforms.uLight.value = life;
      glass.position.set(-0.003 * half.sunk, 0, -0.008 * half.sunk);
      const m = skin.morphTargetInfluences;
      m[0] = damp(m[0], open ? half.lids : 0.6, 9, dt);
    },
  };
  half.unveil(false);
  return half;
}

// The rest of him, once the rig has its joints: his robe and sash, his mantle, his sleeves, his hands and his sword. `w` is the joint his
// weapon hangs from, `glass` the material of its blade, `half` what `halfHead` made. Returns the blade.
export function halfBody(J, w, o, mats, glass, half) {
  const K = kit(),
    rim = o.rim ?? 0x40382c,
    add = hanger(mats),
    robe = clothMat(o.armor, rim),
    strip = clothMat(o.wrap, rim),
    skin = shaded(0xffffff, { rim }),
    skels = [];
  // Cloth hangs. `hung`: a joint at `y` up `on` for the loose of it, which goes `by` metres toward the ground when `on` lies level and
  // nowhere when it stands: so the cloth lies on his back and hangs from his front as he stoops, and lies flat on him when he is down.
  const hung = (on, by, y = 0) => {
    const b = new T.Object3D();
    b.position.y = y;
    on.add(b);
    if (by) half.hung.push([b, by]);
    return b;
  };
  const neck = J.neck.position.y,
    over = [hung(J.chest, 0, neck), hung(J.chest, 0.1, neck), J.shL, J.shR],
    legs = [J.hips, hung(J.thL, 0.05), hung(J.knL, 0.13), hung(J.thR, 0.05), hung(J.knR, 0.13)];
  J.hips.updateWorldMatrix(true, true);
  // `geo` hung on the first of `bones` and bent by them all, as they stand now (he is built standing straight); `r`: how far any of it gets
  // from there (three.js measures it once, with him straight, and would leave it out of a picture it is in)
  const bent = (geo, bones, r, mat = robe) => {
    const m = add(bones[0], geo, mat, true),
      sk = new T.Skeleton(
        bones,
        bones.map((b) => b.matrixWorld.clone().invert().multiply(bones[0].matrixWorld)),
      );
    skels.push(sk);
    m.bind(sk, new T.Matrix4());
    m.boundingSphere = new T.Sphere(new T.Vector3(), r);
  };
  half.skel = { dispose: () => skels.forEach((s) => s.dispose()) };
  bent(K.shirt, [J.hips, J.spine, J.chest], 0.85);
  bent(K.robe, legs, 1.1);
  bent(K.mantle, over, 0.75, clothMat(o.mantle, rim));
  bent(K.tail, over, 0.75, clothMat(o.veil || o.wrap, rim));
  add(J.hips, K.sash, clothMat(o.sash, rim));
  for (const [sh, el, ha, hand] of [
    [J.shL, J.elL, J.haL, K.open],
    [J.shR, J.elR, J.haR, K.fist],
  ]) {
    const low = hung(el, 0.024); // (no further: his sleeve lies on his bound arm, and does not sink into it)
    low.updateWorldMatrix(true, false);
    bent(K.sleeve, [sh, low], 0.65);
    add(el, K.bound, strip);
    add(ha, hand, skin);
  }
  for (const an of [J.anL, J.anR]) add(an, K.boot, skin, true).scale.x = an === J.anL ? 1 : -1;
  add(w, K.hilt, skin);
  return add(w, (K.blade ||= glassBladeG(o.blade)), glass);
}
