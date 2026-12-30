import * as T from 'three';
import { PI, clamp, lerp, rng } from '../core/util.js';
import { toon } from '../gfx/materials.js';
import { noise, sm } from './craft.js';

// The mesas and buttes on the skyline of every open place (30 Dec 2026, from an audit: they were turned on a lathe, with level stripes, a skirt
// of scree like a hat's brim, and as light on the side away from the sun as on the other). One is a plateau of beds, hard and soft by
// turns: the hard ones stand as cliffs, split into blocks by their joints, the soft ones lie back as slopes; rain has cut gullies down it, and what
// came down them lies in fans at its foot, with the boulders that rolled farthest. Its dark side is dark: the material has a ramp of its own.
//
// `MESA.of(r, h, o)` is the shape alone, standing at 0, 0, its foot 3 m under the ground: `sx` stretches it along x, `tilt` / `ta` lay its beds
// aslant, `ph` are the four numbers its outline is made from, `seed` all the rest, `falls` says where pieces of its top
// have gone ([]: none; left out, chance does), `far: true` is for one nobody sees but as an outline.

// The painting: a metre is `PER` of it, up; the lowest quarter is the scree's, the rest the beds of the cliff, 26 m of them
const SCREE = 0.25,
  BEDS = 26;
const painting = () => {
  const w = 512,
    h = 1024,
    foot = h * SCREE,
    d = new Uint8Array(w * h * 4),
    q = rng(733),
    Q = (a, b) => a + q() * (b - a),
    sway = noise(41, 5, 3),
    grain = noise(43, 90, 160),
    long = noise(45, 6, 220),
    stain = noise(47, 46, 4),
    drip = noise(49, 120, 7),
    lump = noise(53, 150, 90),
    lump2 = noise(55, 260, 150);
  // the beds, from the lowest up: how thick, what colour, how hard
  const ROCK = [
      [200, 146, 102],
      [188, 128, 88],
      [212, 160, 114],
      [176, 114, 78],
      [204, 150, 104],
      [220, 176, 130],
    ],
    beds = [];
  for (let y = 0, was = -1; y < BEDS;) {
    let k = (q() * ROCK.length) | 0;
    if (k === was) k = (k + 1) % ROCK.length;
    was = k;
    const thick = q() < 0.3 ? Q(1.6, 3.2) : Q(0.35, 1.2);
    // (and where each is split: [across, how dark], the thick ones farther apart)
    const splits = [];
    for (let x = Q(0, 0.03); x < 1; x += Q(0.012, 0.05) * (0.7 + 0.5 * thick)) splits.push([x, Q(0.1, 0.34)]);
    beds.push([y, y + thick, ROCK[k], Q(0.9, 1.06), splits]);
    y += thick;
  }
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const p = (j * w + i) * 4,
        u = i / w,
        v = j / h;
      let c, k;
      if (j < foot) {
        // broken stone lying in its own dust: lit from above, dark under
        const s = lump(u, v * 4) * 0.6 + lump2(u, v * 4) * 0.5,
          under = lump(u, v * 4 + 0.012) * 0.6 + lump2(u, v * 4 + 0.012) * 0.5;
        c = ROCK[4];
        k = 0.97 + 0.12 * clamp(s - under, -0.35, 0.35) + 0.04 * s + 0.05 * grain(u, v);
      } else {
        const y = ((j - foot) / (h - foot)) * BEDS + 0.22 * sway(u, v),
          n = beds.findIndex((b) => y < b[1]),
          b = beds[n < 0 ? beds.length - 1 : n],
          next = beds[Math.min(beds.length - 1, (n < 0 ? beds.length : n) + 1)][2],
          near = clamp(1 - (b[1] - y) / 0.18, 0, 1) * 0.5; // (one bed runs into the next, it is not ruled off from it)
        c = b[2].map((e, m) => lerp(e, next[m], near));
        const x = u + 0.0016 * grain(0.3, v) + 0.0012 * drip(0.1, v * 3);
        let split = 0;
        for (const [at, dark] of b[4]) split = Math.max(split, dark * sm(0.0019, 0.0006, Math.abs(x - at)));
        k =
          b[3] *
          (1 +
            0.055 * grain(u, v) +
            0.09 * long(u, v) - // (the thin layers in a bed)
            0.2 * sm(0.16, 0, y - b[0]) - // (and the shadow under the one above)
            0.24 * sm(0.25, 0.75, stain(u, v)) * sm(-0.4, 0.5, drip(u, v)) - // (what rain has run down it)
            split); // (where it has split)
      }
      for (let m = 0; m < 3; m++) d[p + m] = clamp(c[m] * k, 0, 255);
      d[p + 3] = 255;
    }
  const t = new T.DataTexture(d, w, h, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.colorSpace = T.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};

let mat = null;
export const mesaMat = () => {
  if (mat) return mat;
  // (a smooth ramp, and nearly nothing of the sun on the side away from it: under a low sun a mesa between it and us is a dark shape)
  const r = new T.DataTexture(new Uint8Array([10, 14, 22, 44, 112, 176, 226, 255]), 8, 1, T.RedFormat);
  r.minFilter = r.magFilter = T.LinearFilter;
  r.needsUpdate = true;
  mat = toon(0xffffff, { map: painting(), vertexColors: true });
  mat.gradientMap = r;
  return mat;
};

// [how high (0 the foot, 1 the top), how far out, how much of a cliff it is there, how light]. Two bands of cliff with a slope between them
const PROF = [
    [0.33, 1.03, 0.6, 0.94],
    [0.36, 1.0, 1, 1],
    [0.46, 0.99, 1, 1.02],
    [0.565, 0.985, 1, 1.02],
    [0.575, 0.945, 0.8, 1.14],
    [0.635, 0.905, 0.6, 1.0],
    [0.645, 0.895, 1, 0.82],
    [0.8, 0.885, 1, 1],
    [0.93, 0.885, 1, 1.04],
    [0.95, 0.9, 1, 1.08],
    [1, 0.88, 1, 1.05],
  ],
  // (the scree: from under the sand up to the foot of the cliff; how far out is a share of the way from the cliff to where it ends)
  FAN = [
    [0, 1],
    [0.45, 0.62],
    [0.78, 0.27],
    [1, 0],
  ];

export const MESA = {
  of(r, h, o = {}) {
    const { sx = 1, tilt = 0, ta = 0, ph = [1, 2, 3, 4], seed = 1, far = false } = o,
      q = rng(seed * 7919 + 13),
      Q = (a, b) => a + q() * (b - a),
      N = far ? 26 : 60,
      prof = far ? PROF.filter((p, i) => [0, 1, 3, 5, 7, 9, 10].includes(i)) : PROF,
      pos = [],
      col = [],
      uv = [],
      idx = [];
    // its outline, as it always was: every place is laid out by it
    const out = (a) =>
      1 + 0.2 * Math.sin(2 * a + ph[0]) + 0.12 * Math.sin(3 * a + ph[1]) + 0.06 * Math.sin(5 * a + ph[2]);
    // the gullies: [where, how wide (radians), how deep]
    const cuts = Array.from({ length: Math.round(Q(4.4, 7.4)) }, () => [0, Q(0.09, 0.2), Q(0.07, 0.2)]);
    cuts.forEach((c, i) => (c[0] = ((i + Q(0.1, 0.9)) / cuts.length) * 2 * PI));
    const gully = (a) => {
      let k = 0;
      for (const [at, w, d] of cuts) {
        let e = Math.abs(a - at) % (2 * PI);
        if (e > PI) e = 2 * PI - e;
        k = Math.max(k, d * (1 - sm(0, w, e)));
      }
      return k;
    };
    // where a piece of the top has gone, down to the slope between the cliffs: [where, how wide, how much lower]. Against the sky this is its shape
    const falls = o.falls || Array.from({ length: q() < 0.55 ? 2 : 1 }, () => [Q(0, 6.28), Q(0.35, 0.8), Q(0.1, 0.24)]);
    const fall = (a) => {
      let k = 0;
      for (const [at, w, d] of falls) {
        let e = Math.abs(a - at) % (2 * PI);
        if (e > PI) e = 2 * PI - e;
        if (e < w) k = Math.max(k, d * (e < w * 0.55 ? 1 : 0.55));
      }
      return k;
    };
    // the blocks between its joints: two to four columns of points to one, each standing in or out by itself
    const step = new Float32Array(N + 1),
      lost = new Float32Array(N + 1),
      turn = new Float32Array(N + 1); // (its two edges are close beside its neighbours', so that a corner is a corner)
    for (let i = 0; i < N;) {
      const n = Math.min(N - i, far ? 2 : 2 + ((q() * 3) | 0)),
        s = Q(-0.04, 0.04),
        l = (q() < 0.3 ? Q(0.03, 0.09) : Q(0, 0.018)) * (falls.length ? 1 : 0.35); // (and here and there one has lost its top)
      for (let k = 0; k < n; k++)
        ((turn[i + k] = i + (n > 1 ? lerp(0.0, n - 0.12, k / (n - 1)) : 0)), (step[i + k] = s), (lost[i + k] = l));
      i += n;
    }
    turn[N] = N;
    step[N] = step[0];
    lost[N] = lost[0];
    const fans = noise(seed + 3, 7, 2),
      rough = noise(seed + 5, 19, 6),
      lean = (a, t, rf) => 1 + sm(0.25, 0.5, t) * tilt * Math.cos(a - ta) * rf,
      wide = Math.max(2, Math.round((r * sx) / 6)),
      up = (y) => SCREE + clamp((y + 1) / (BEDS + 2), 0, 1) * (1 - SCREE - 0.01);
    const ring = (at) => {
      const s = pos.length / 3;
      for (let i = 0; i <= N; i++) {
        const a = (turn[i] / N) * 2 * PI,
          [R, y, v, c, u] = at(a, i % N, i);
        pos.push(Math.sin(a) * R * r * sx, y - 3, Math.cos(a) * R * r);
        uv.push((turn[i] / N) * (u || wide), v);
        col.push(...c);
      }
      return s;
    };
    const join = (p, s) => {
      for (let i = 0; i < N; i++) idx.push(p + i, p + i + 1, s + i, p + i + 1, s + i + 1, s + i);
    };
    // ---- the scree: fans that reach out where a gully comes down behind them, and climb into its mouth
    let was = -1;
    const base = PROF[0];
    const scree = (a, t, k, st) => {
      const g = gully(a),
        f = 0.5 + 0.5 * fans(a / (2 * PI), 0.3),
        reach = 0.2 + 0.36 * f + 1.6 * g,
        high = base[0] * (0.62 + 0.42 * f + 1.3 * g),
        m = rough(a / (2 * PI), t);
      return [
        out(a) * (base[1] - g * 0.75) + st * 0.5 + reach * k * (1 + 0.09 * m),
        h * high * t * (1 + 0.05 * m) * lean(a, 0.25, 1),
      ];
    };
    for (const [t, k] of FAN) {
      const s = ring((a, i) => {
        const l = lerp(1.1, 0.9, t) * (1 + 0.07 * rough(a / (2 * PI), t + 0.5)),
          dust = 1 - sm(0.02, 0.4, t); // (toward its rim it is half sand: lighter, and yellower)
        return [
          ...scree(a, t, k, step[i]),
          0.012 + 0.22 * t,
          [l * (1.02 + 0.12 * dust), l * (0.98 + 0.2 * dust), l * (0.88 + 0.2 * dust)],
          wide * 2,
        ];
      });
      if (was >= 0) join(was, s);
      was = s;
    }
    // ---- the cliff
    was = -1;
    prof.forEach(([t, rf, k, light], j) => {
      const cap = j >= prof.length - 2,
        s = ring((a, i) => {
          const g = gully(a) * (0.7 + 0.5 * t),
            m = rough(a / (2 * PI), t * 0.8 + 0.1),
            low = j === 0 ? -0.12 : 0, // (its first ring is down behind the scree)
            y = h * (t + low - (cap ? lost[i] + g * 0.45 : 0) - fall(a) * sm(0.645, 1, t)),
            R = out(a) * rf - g + (step[i] + 0.012 * m) * k,
            // dark in the gullies, and where a block stands behind the next one
            dim = light * (1 - 2.6 * g) * (1 + 0.06 * m) * (1 + 2.2 * clamp(step[i], -0.05, 0.03) * k);
          return [R, y * lean(a, t, rf), up(h * t - 3), [dim, dim * 0.98, dim * 0.96]];
        });
      if (was >= 0) join(was, s);
      was = s;
    });
    // ---- the top: sand and broken stone, a little hollow of a rise in it
    let edge = was;
    const rim = was;
    // (just in from the rim, behind a block that has lost its top; and farther in, where nothing has gone)
    for (const [k, y, f, l] of [
      [0.91, 1, 1, 1.12],
      [0.64, 1.01, 0, 1.0],
    ]) {
      const n0 = pos.length / 3;
      for (let i = 0; i <= N; i++) {
        const a = (turn[i] / N) * 2 * PI,
          at = (rim + i) * 3;
        pos.push(pos[at] * k, h * (y - (0.3 * gully(a) + fall(a)) * f) * lean(a, 1, k * 0.88) - 3, pos[at + 2] * k);
        uv.push((turn[i] / N) * wide * 2, 0.03 + 0.1 * (1 - k));
        col.push(1.04 * l, 0.97 * l, 0.86 * l);
      }
      join(edge, n0);
      edge = n0;
    }
    const mid = pos.length / 3;
    pos.push(0, h * 1.03 - 3, 0);
    uv.push(0.5, 0.2);
    col.push(1.12, 1.06, 0.92);
    for (let i = 0; i < N; i++) idx.push(mid, edge + i, edge + i + 1);
    // ---- the blocks that have come down, lying on the scree (never beyond it: nobody knows here how the ground goes)
    if (!far)
      for (let k = 0; k < 9; k++) {
        const c = cuts[(q() * cuts.length) | 0],
          a = c[0] + Q(-0.45, 0.45),
          t = Q(0.36, 0.8),
          [R0, y] = scree(a, t, lerp(0.7, 0.24, (t - 0.36) / 0.44), 0),
          R = R0 * r,
          s = Q(0.05, 0.13) * (3 + r * 0.55),
          x = Math.sin(a) * R * sx,
          z = Math.cos(a) * R,
          e = new T.IcosahedronGeometry(1, 0),
          p = e.attributes.position,
          m = new T.Matrix4()
            .makeRotationFromEuler(new T.Euler(Q(0, 6), Q(0, 6), Q(0, 6)))
            .scale(new T.Vector3(s * Q(0.7, 1.1), s * Q(0.55, 0.9), s)),
          at = new T.Vector3(),
          s0 = pos.length / 3,
          l = Q(0.86, 1.06);
        // (it is given back as single faces: they stay sharp)
        for (let i = 0; i < p.count; i++) {
          at.fromBufferAttribute(p, i).applyMatrix4(m);
          pos.push(x + at.x, y - 3 + at.y + s * 0.2, z + at.z);
          uv.push(at.x * 0.1, SCREE + 0.3 + at.y * 0.03);
          col.push(l, l * 0.97, l * 0.92);
          idx.push(s0 + i);
        }
      }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // close the seam of each ring
    const nr = geo.attributes.normal;
    for (let p = 0; p < mid; p += N + 1) {
      const e = p + N,
        nx = nr.getX(p) + nr.getX(e),
        ny = nr.getY(p) + nr.getY(e),
        nz = nr.getZ(p) + nr.getZ(e),
        l = Math.hypot(nx, ny, nz) || 1;
      nr.setXYZ(p, nx / l, ny / l, nz / l);
      nr.setXYZ(e, nx / l, ny / l, nz / l);
    }
    return geo;
  },
};
