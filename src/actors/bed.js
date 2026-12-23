import { bootOf } from './build.js';
import { OFF, PI, TURN, at, bell, clamp, even, form, keep, lerp, pleat, sm } from './form.js';
import { WEAVE, bootG, onLeg } from './cloth.js';
import { shoeG } from './feet.js';
import { headwear } from './headwear.js';

// Somebody asleep on the ground (Dec 2026, the graphics audit: in the camps they were half balls in a row with a ball for a head, beside
// people with faces). Only his head is his own (head.js). The rest of him is what his blanket lies over: a man on his side with his knees
// drawn up. All of it is joined to one shape, as anybody is (rig.js, `bakeSleeper`).
// The bed's own place: `x` along it, his feet toward +x; `z` toward where he looks; the ground at 0.
export const PILLOW = [-0.79, 0.236, 0.01]; // (where the joint of his neck is)
// What is under the blanket, bone by bone: from, to (x, how high, z), and how thick at each end
const UNDER = [
  [[-0.8, 0.236, 0.01], [-0.66, 0.225, 0.01], 0.068, 0.15], // his neck
  [[-0.65, 0.21, 0], [-0.3, 0.18, -0.02], 0.198, 0.165], // shoulders to waist
  [[-0.3, 0.18, -0.02], [-0.08, 0.205, -0.05], 0.165, 0.192], // to his hips
  [[-0.64, 0.34, 0.05], [-0.4, 0.27, 0.17], 0.078, 0.064], // the arm he does not lie on, and his hand before his chin
  [[-0.4, 0.25, 0.17], [-0.6, 0.12, 0.29], 0.06, 0.05],
  [[-0.08, 0.27, -0.01], [0.27, 0.18, 0.31], 0.115, 0.082], // the upper leg
  [[0.27, 0.18, 0.31], [0.62, 0.13, 0.1], 0.078, 0.056],
  [[0.62, 0.12, 0.1], [0.7, 0.1, 0.24], 0.05, 0.046],
  [[-0.08, 0.13, 0], [0.33, 0.1, 0.18], 0.1, 0.08], // the lower one
  [[0.33, 0.1, 0.18], [0.74, 0.075, 0.0], 0.074, 0.055],
  [[0.74, 0.08, 0.0], [0.8, 0.07, 0.13], 0.048, 0.042],
];
const NX = 72,
  NZ = 64,
  X0 = -0.86,
  X1 = 1.06,
  Z0 = -0.56,
  Z1 = 0.74;
// How high the blanket lies, on a grid: over what is under it and steeply down beside it, and across the hollows between
const HIGH = () =>
  keep('bed high', () => {
    const h = new Float32Array((NX + 1) * (NZ + 1)),
      soft = (a, b, k) => {
        const t = clamp(0.5 + (0.5 * (a - b)) / k, 0, 1);
        return lerp(b, a, t) + k * t * (1 - t);
      };
    for (let i = 0; i <= NX; i++)
      for (let j = 0; j <= NZ; j++) {
        const x = lerp(X0, X1, i / NX),
          z = lerp(Z0, Z1, j / NZ);
        let y = -0.4;
        for (const [a, b, ra, rb] of UNDER) {
          const dx = b[0] - a[0],
            dz = b[2] - a[2],
            t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz), 0, 1),
            r = lerp(ra, rb, t) + 0.012,
            d = Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t),
            e = r * 0.88,
            top = d < e ? Math.sqrt(r * r - d * d) : Math.sqrt(r * r - e * e) - (d - e) * 2.1;
          y = soft(y, lerp(a[1], b[1], t) + top, 0.03);
        }
        h[i * (NZ + 1) + j] = Math.max(0, y);
      }
    // (cloth goes across a hollow, it is not laid into it)
    for (let n = 0; n < 14; n++) {
      const o = h.slice(),
        g = (i, j) => o[clamp(i, 0, NX) * (NZ + 1) + clamp(j, 0, NZ)];
      for (let i = 0; i <= NX; i++)
        for (let j = 0; j <= NZ; j++) {
          const over = Math.max((g(i - 1, j) + g(i + 1, j)) / 2, (g(i, j - 1) + g(i, j + 1)) / 2);
          h[i * (NZ + 1) + j] = Math.max(o[i * (NZ + 1) + j], over - 0.0016);
        }
    }
    return h;
  });
const high = (x, z) => {
  const h = HIGH(),
    a = clamp(((x - X0) / (X1 - X0)) * NX, 0, NX - 1e-4),
    b = clamp(((z - Z0) / (Z1 - Z0)) * NZ, 0, NZ - 1e-4),
    i = a | 0,
    j = b | 0,
    g = (m, n) => h[m * (NZ + 1) + n];
  return lerp(lerp(g(i, j), g(i, j + 1), b - j), lerp(g(i + 1, j), g(i + 1, j + 1), b - j), a - i);
};
// The blanket: rows across him from his neck to past his feet, each as long as the cloth is over him there. It is turned down at his neck,
// and goes in round it. Its colours: the wool, and the bands across its two ends. `n`: which way it has creased.
const EDGE = [
  // (at his neck: how far along, how far off, its shade; `in`: how far in to his neck it has gone)
  [0.05, -0.03, 0.2, 0.8],
  [0.02, -0.012, 0.34, 0.3],
  [0.004, -0.002, 0.66, 0.05],
  [0, 0.006, 1.02, 0],
  [0.006, 0.0125, 1.08, 0],
  [0.03, 0.0135, 1, 0],
  [0.065, 0.013, 0.98, 0],
  [0.082, 0.0115, 1.02, 0],
  [0.088, 0.006, 0.7, 0],
  [0.092, 0, 0.5, 0],
];
const LONG = 1.77,
  BANDS = [
    [0.15, 0.158],
    [0.172, 0.212],
    [0.226, 0.234],
  ], // (from either end of it)
  ROWS = [
    ...Array.from({ length: 33 }, (_, i) => [lerp(0.115, LONG, i / 32), i % 2 ? 1 : i % 4 ? 2 : 3]),
    // (the broad band of the three is seen from far off as well)
    ...BANDS.flat().flatMap((e, b) =>
      [-0.0015, 0.0015].flatMap((d) => [e + d, LONG - e - d].map((x) => [x, b === 2 || b === 3 ? 3 : 2])),
    ),
  ].sort((a, b) => a[0] - b[0]); // (how far along it each row is after its edge, and how many of its selves have it: the first, or two, or all)
const blanketG = (n) => {
  const E = EDGE.length,
    x0 = -0.8,
    row = (j) => x0 + (j < E ? EDGE[j][0] : ROWS[j - E][0]),
    N = E + ROWS.length,
    across = 30,
    // where a row lies, a point every so far along the cloth; and how far it goes either way before it is on the ground
    M = 96,
    zAt = (i) => lerp(Z0 + 0.02, Z1 - 0.02, i / M),
    P = Array.from({ length: N }, (_, j) => {
      const l = [];
      for (let i = 0, s = 0; i <= M; i++) {
        const z = zAt(i),
          y = high(row(j), z);
        if (i) s += Math.hypot(z - l[i - 1][0], y - l[i - 1][1]);
        l.push([z, y, s]);
      }
      return l;
    }),
    ends = P.map((l) => {
      const on = l.filter((p) => p[1] > 0.02);
      return on.length ? [on[0][2], on[on.length - 1][2], l] : null;
    }),
    held = ends.map((e, j) => {
      // (past his feet there is nothing under it: it lies as wide as it did over them, and a little less)
      let k = j;
      while (!ends[k]) k--;
      const [a, b, l] = ends[k],
        z = (s) => l.find((p) => p[2] >= s)[0],
        sOf = (x) => P[j].find((p) => p[0] >= x)[2];
      return k === j ? [a, b] : [sOf(z(a) + 0.02 * (j - k)), sOf(z(b) - 0.02 * (j - k))];
    }),
    even_ = held.map((_, j) =>
      [0, 1].map((m) => {
        let s = 0,
          w = 0;
        for (let k = Math.max(0, j - 4); k <= Math.min(N - 1, j + 4); k++) {
          const g = bell(row(k) - row(j), 0.09);
          s += held[k][m] * g;
          w += g;
        }
        return s / w;
      }),
    ),
    L = P.map((l, j) => {
      const lies = 0.13 + 0.02 * Math.sin(row(j) * 9 + n * 2), // (so much of it on the ground)
        a = even_[j][0] - lies,
        b = even_[j][1] + lies,
        top = l.reduce((p, q) => (q[1] > p[1] ? q : p))[2];
      return (side) => {
        const t = clamp(lerp(a, b, (side + 1) / 2), 0, l[M][2] - 1e-6);
        let k = 1;
        while (k < M && l[k][2] < t) k++;
        const p = l[k - 1],
          r = l[k],
          q = (t - p[2]) / (r[2] - p[2] || 1);
        return [lerp(p[0], r[0], q), lerp(p[1], r[1], q), t - top];
      };
    });
  return form(
    'blanket' + n,
    even(across, 2, 3),
    at(
      Array.from({ length: N }, (_, j) => j),
      [0, 2, 3, 5, 7, 9, ...ROWS.flatMap(([, m], i) => (m > 1 ? [E + i] : []))],
      [0, 3, 7, ...ROWS.flatMap(([, m], i) => (m > 2 ? [E + i] : []))],
    ),
    (u, j) => {
      const x = row(j),
        side = u * 2 - 1,
        [z, y, s] = L[j](side),
        [z2, y2] = L[j](clamp(side + 0.03, -1, 1)),
        [z3, y3] = L[j](clamp(side - 0.03, -1, 1)),
        l = Math.hypot(z2 - z3, y2 - y3) || 1,
        [nz, ny] = [-(y2 - y3) / l, (z2 - z3) / l], // (out from the cloth, across him)
        steep = Math.abs(y2 - y3) / l,
        [, off, shade, gone] = j < E ? EDGE[j] : [0, 0, 1, 0],
        // folds: down his sides, pulled from his hip and his shoulder toward the ground; and across the waist, where it is slack
        a = x * 7.5 + 0.55 * Math.sin(s * 5 + n * 2) + n * 0.37 + s * (side > 0 ? 1.4 : -1.1),
        down = pleat(a) * steep * sm(0, 0.05, y),
        slack =
          pleat((s + 0.5 * x) * 9 + n + 0.4 * Math.sin(x * 9)) * bell(x + 0.33, 0.17) * (1 - steep) * sm(0.05, 0.2, y),
        knees = pleat((x * 0.8 - z) * 8 + n * 0.6) * bell(x - 0.12, 0.16) * bell(z - 0.12, 0.2) * sm(0.05, 0.2, y),
        lies = 1 - sm(0.0, 0.05, y), // (on the ground beside him)
        wave = lies * (0.5 + 0.5 * Math.sin(x * 21 + n * 3 + 2 * Math.sin(x * 9))) * 0.02 * sm(0.2, 1, Math.abs(side)),
        out = 0.03 * (down - 0.4 * steep) + 0.016 * slack + 0.017 * knees + off,
        rim = Math.abs(side) > 0.985 || j === N - 1,
        far = N - 1 - j,
        along = x - x0,
        band = BANDS.some(([a, b]) => [along, LONG - along].some((e) => e > a && e < b)) ? 1 : 0;
      const p = [x + (gone ? 0.02 * gone : 0), Math.max(0.034, y + 0.036 * lies) + ny * out + wave, z + nz * out];
      if (rim) p[1] -= 0.012;
      if (gone) {
        p[1] = lerp(p[1], PILLOW[1], gone);
        p[2] = lerp(p[2], PILLOW[2], gone);
      }
      return {
        at: p,
        uv: [s / WEAVE, along / WEAVE],
        a: 0,
        b: 1,
        k: band,
        c:
          shade *
          lerp(1, 0.5 + 0.6 * down, steep) *
          lerp(1, 0.66 + 0.42 * slack, bell(x + 0.33, 0.17) * (1 - steep)) *
          lerp(1, 0.72 + 0.36 * knees, bell(x - 0.12, 0.16) * bell(z - 0.12, 0.2)) *
          lerp(0.66, 1, sm(-0.02, 0.16, y + lies * 0.12)) *
          (rim ? 0.62 : 1) *
          (far === 1 ? 1.06 : 1),
      };
    },
  );
};
// What he lies on: a woven mat, its edges worn, laid on ground that is never quite flat (it goes down into it all round)
const MAT = [0.036, 0.0375, 0.0615, 0.063, 0.071, 0.0725, 0.079, 0.0805], // (where its bands begin and end, from either end of it)
  ACROSS = [0, 0.008, 0.02, 0.05, 0.12, 0.24, 0.37, 0.5, 0.63, 0.76, 0.88, 0.95, 0.98, 0.992, 1],
  ALONG = [
    ...[0, 0.004, 0.01, 0.025, 0.12, 0.2, 0.3, 0.4].flatMap((v) => [v, 1 - v]),
    0.5,
    ...MAT.flatMap((v) => [v, 1 - v]),
  ].sort((a, b) => a - b);
const matG = () =>
  form(
    'bed mat',
    at(ACROSS, [0, 2, 4, 6, 8, 10, 12, 14], [0, 2, 12, 14]),
    at(
      ALONG,
      ALONG.flatMap((v, i) => (v !== 0.004 && v !== 1 - 0.004 && v !== 0.3 && v !== 0.7 ? [i] : [])),
      ALONG.flatMap((v, i) =>
        [0, 0.01, 0.036, 0.0375, 0.0615, 0.063].includes(Math.min(v, +(1 - v).toFixed(6))) ? [i] : [],
      ),
    ),
    (u, v) => {
      const ez = Math.min(u, 1 - u),
        ex = Math.min(v, 1 - v),
        x = lerp(-1.17, 1.02, v) + 0.012 * Math.sin(u * 9 + 1) * sm(0.1, 0, ex),
        z = lerp(-0.43, 0.47, u) + 0.014 * Math.sin(v * 13) * sm(0.1, 0, ez),
        edge = Math.min(sm(0, 0.022, ez), sm(0, 0.011, ex));
      return {
        at: [x, lerp(-0.06, 0.026 + 0.004 * Math.sin(x * 11 + z * 7) * Math.sin(z * 13), edge), z],
        uv: [z / WEAVE, x / WEAVE],
        b: 1,
        k: (ex > 0.037 && ex < 0.062) || (ex > 0.072 && ex < 0.08) ? 1 : 0,
        c: lerp(0.5, 1, edge) * lerp(0.86, 1.04, 0.5 + 0.5 * Math.sin(x * 17 + 2 * Math.sin(z * 11))),
      };
    },
  );
// A pack for a pillow: a soft leather bag, sunk in where his head is
const packG = () =>
  form(
    'bed pack',
    even(28, 2, 4),
    at([0, 0.03, 0.08, 0.16, 0.26, 0.36, 0.44, 0.5, 0.56, 0.64, 0.74, 0.84, 0.92, 0.97, 1], 2, [0, 2, 5, 9, 12, 14]),
    (u, v) => {
      const a = u * TURN,
        w = v * 2 - 1,
        full = Math.pow(Math.max(0, 1 - Math.abs(w) ** 3.4), 0.42),
        q = (x) => Math.sign(x) * Math.abs(x) ** 0.72,
        up = q(Math.sin(a)),
        dent = 0.05 * bell(w + 0.02, 0.36) * sm(0, 0.8, up),
        slack = 0.005 * pleat(w * 7 + 0.4 * Math.sin(a * 2)) * (1 - bell(w, 0.4)),
        seam = bell(Math.abs(a - PI) < PI / 2 ? 0 : Math.sin(a), 0.07);
      return {
        at: [-0.975 + 0.155 * full * q(Math.cos(a)), 0.1 + (0.085 + slack) * full * up - dent, w * 0.31],
        uv: [u * 2, v * 2.4],
        c: lerp(0.55, 1.04, sm(-0.9, 0.5, up)) * lerp(1, 0.7, seam) * lerp(0.7, 1, full),
      };
    },
  );

// (how far one sees down a boot with no leg in it: placed as the leg of it is. From far off, where its inside is not drawn, just under its top)
const deepG = () =>
  form('boot deep', even(12, 2, 2, 6), even(1, 1, 1, 1), (u, v) => {
    const [x, y, z] = onLeg(u * TURN, OFF.far ? 0.49 : 0.64, 0.009),
      mid = (onLeg(0, 0.64)[2] + onLeg(PI, 0.64)[2]) / 2;
    return { at: [lerp(x, 0, v), y, lerp(z, mid, v)], c: 0.3 };
  });

// A pair of boots with nobody in them, on joint `on`: each where its ankle is, which way its toe points, and how far over it has gone
// (`o`: whose they are)
export function bootsOff(on, o, { mk, M, also, joint }, places) {
  const mL = M(0x5a3c24, { map: 'leather' }),
    dark = M(0x2a1c12),
    dust = M(0x8a7350),
    as = (l) => ({ ...also(mL, { map: 'leather' }), slots: l.map((m) => m.slot), bones: [on, on, on] });
  for (const [x, y, z, f, lean] of places) {
    const b = joint(on, x, y, z);
    b.rotation.set(0, f, lean, 'YXZ');
    b.scale.set(...bootOf(o));
    mk(bootG(), { ...as([mL, dust, dark]), two: 'in' }, b, 0, 0.8, 0);
    mk(shoeG('boot'), as([mL, dust]), b);
    mk(deepG(), dark, b, 0, 0.8, 0);
  }
}

// The bed, made up round somebody whose neck is at PILLOW, on joint `on`, which is at the bed's origin. `o.bed`: the colours of his
// blanket, its bands and his mat (`wool`, `band`, `mat`); `turn` (-1: he looks the other way); `kit`: his boots, and his helm, set by.
export function bedOf(o, { mk, M, also, joint, mA, mT, mD, ...R }, H, on) {
  const { wool, band, mat, turn = 1, kit, n = 0 } = o.bed,
    mW = M(wool, { map: 'weave' }),
    mB = M(band, { map: 'weave' }),
    mM = M(mat, { map: 'weave' }),
    mL = M(0x5a3c24, { map: 'leather' });
  mk(blanketG(n), { ...mW, slots: [mW.slot, mB.slot] }, on).scale.z = turn;
  mk(matG(), { ...mM, slots: [mM.slot, mB.slot] }, on);
  mk(packG(), mL, on).scale.z = turn;
  if (!kit) return;
  // (one of them stands, and one has gone over)
  bootsOff(on, o, { mk, M, also, joint }, [
    [0.5, 0.066, 0.7 * turn, 0.5 * turn, 0.02],
    [0.74, 0.04, 0.72 * turn, 2.3 * turn, 1.46],
  ]);
  const by = joint(on, -0.62, -0.05, 0.72 * turn);
  by.rotation.set(-0.06, turn * 0.9, 0.05);
  headwear({ ...o, helm: 'open', plain: true, braid: 0, empty: 1 }, { mk, M, also, mA, mT, mD, ...R }, { all: by, H });
}
