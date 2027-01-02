import * as T from 'three';
import { PI, clamp, lerp } from '../core/util.js';
import { ON } from '../gfx/figure.js';
import { angle, beardIn, EYE, hairLine, person, scalpOf, template, uvOf, vOf } from './skull.js';
import { sm } from './wraps.js';

// The shapes of a bare head (Dec 2026, the graphics audit): the skin, the eyes and the ears here, all of them laid on the one sculpt
// (skull.js) and painted with the one set of paintings (gfx/faces.js). `headOf` at the end hangs a whole one on a rig.
//
// Every shape says, for each of its points, which of the colours it is given it wears and how dark (`aTint`), and the joined figure is
// drawn in one go with all its other pieces (join.js). A face has three selves (`userData.mid`, `userData.far`): 7,000 triangles for a
// close shot, about 2,000 in play, 500 from afar.

// A shape from its points: each [x, y, z, u, v], how light (1: as it is), and what of these it has: which layer of its painting (`sheet`),
// its two colours and how far from one to the other (`a`, `b`, `k`), the way it faces (`n`), and what joints it goes with: `much`, how far
// with the second of two, or `on`, how much with each of a list of them (no more than four count at any one place). `low`: it lies under
// whatever is by it, wherever the rest of the shape does (figure.js, `ON`).
export const shapeOf = (P, ix, { mid, far, rough } = {}) => {
  const n = P.length,
    pos = new Float32Array(n * 3),
    uv = new Float32Array(n * 2),
    tint = new Uint8Array(n * 4),
    g = new T.BufferGeometry(),
    any = (k) => P.some((p) => p[k] !== undefined),
    nor = any('n') && new Float32Array(n * 3),
    sheet = any('sheet') && new Uint8Array(n),
    low = any('low') && Uint8Array.from(P, (p) => (p.low ? 1 : 0)),
    joints = any('much') || any('on'),
    bone = joints && new Uint8Array(n * 4),
    much = joints && new Float32Array(n * 4);
  P.forEach((p, i) => {
    pos.set(p.at, i * 3);
    if (p.uv) uv.set(p.uv, i * 2);
    tint.set(
      [p.a || 0, p.b ?? p.a ?? 0, Math.round(255 * (p.k || 0)), Math.round(clamp((p.c ?? 1) * 200, 0, 255))],
      i * 4,
    );
    if (nor) nor.set(p.n, i * 3);
    if (sheet) sheet[i] = p.sheet || 0;
    if (much) {
      const four = (p.on || [1 - (p.much || 0), p.much || 0])
          .map((k, j) => [k, j])
          .sort((a, b) => b[0] - a[0])
          .slice(0, 4),
        all = four.reduce((s, [k]) => s + k, 0) || 1;
      four.forEach(([k, j], q) => {
        bone[i * 4 + q] = j;
        much[i * 4 + q] = k / all;
      });
    }
  });
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setAttribute('aTint', new T.BufferAttribute(tint, 4));
  if (sheet) g.setAttribute('aSheet', new T.BufferAttribute(sheet, 1));
  if (low) g.setAttribute('aLow', new T.BufferAttribute(low, 1));
  if (much) {
    g.setAttribute('skinIndex', new T.BufferAttribute(bone, 4));
    g.setAttribute('skinWeight', new T.BufferAttribute(much, 4));
  }
  g.setIndex(ix);
  if (nor) g.setAttribute('normal', new T.BufferAttribute(nor, 3));
  else {
    g.computeVertexNormals();
    facing(g, mid, far);
  }
  if (mid) g.userData.mid = mid;
  if (far) g.userData.far = far;
  if (rough) g.userData.rough = rough;
  return g;
};
// (a point that only a lighter self of a shape has is in no triangle of the shape itself: it faces the way it does in that one)
const facing = (g, ...nets) => {
  const { position: p, normal: n } = g.attributes,
    v = (i) => new T.Vector3().fromBufferAttribute(p, i),
    lost = (i) => !n.getX(i) && !n.getY(i) && !n.getZ(i),
    sum = new Map();
  for (const net of nets)
    for (let t = 0; net && t < net.length; t += 3) {
      const three = [net[t], net[t + 1], net[t + 2]];
      if (!three.some(lost)) continue;
      const [a, b, c] = three.map(v),
        way = b.sub(a).cross(c.sub(a));
      for (const i of three) if (lost(i)) sum.set(i, (sum.get(i) || new T.Vector3()).add(way));
    }
  for (const [i, s] of sum) n.setXYZ(i, ...s.normalize());
};
export const kept = new Map();
export const keep = (k, f) => {
  let g = kept.get(k);
  if (!g) kept.set(k, (g = f()));
  return g;
};

// ==== the skin. Its colours: 0 the skin, 1 his hair, 2 his beard.
// `part`: only what shows between the turns of a head-cloth ('eyes'), or that with a dark band painted across it ('painted', the Veiled)
const skinG = (F, part = '') =>
  keep(`skin ${person(F).key} ${part}`, () => {
    const G = template(),
      H = person(F),
      { list, q, iS, more } = G,
      P = [],
      where = [new Map(), new Map()]; // (each point in the lower layer of the painting, and in the upper)
    // (a face that `feels` has two places more that go by themselves, with the neck and the upper lids: his brows, the inner ends of them
    // most, and the corners of his mouth)
    const on = (k) => {
      const lid = q.lid[k],
        brow = clamp(more.browIn[k] * 0.72 + more.browY[k] * 0.34, 0, 1 - lid),
        mouth = more.corner[k];
      return [Math.max(0, 1 - lid - brow - mouth), lid, brow, mouth];
    };
    const point = (k, half) => {
      let i = where[half].get(k);
      if (i !== undefined) return i;
      where[half].set(k, (i = P.length));
      const th = q.th[k],
        v = q.v[k],
        y = H.pos[k * 3 + 1],
        down = v < 0 ? lerp(1, 0.84, sm(0, -0.75, v)) + 0.1 * sm(-0.9, -1.7, v) : 1, // (and lighter again toward his chest)
        // (paint: from temple to temple, ragged at its edges, and thinner toward them)
        wing = Math.abs(th),
        paint =
          part === 'painted'
            ? sm(
                0.0215,
                0.0165,
                Math.abs(y - 0.167 - 0.006 * wing + 0.0016 * Math.sin(th * 31)) + 0.006 * sm(0.8, 1.3, wing),
              )
            : 0;
      P.push({
        at: [H.pos[k * 3], y, H.pos[k * 3 + 2]],
        n: [H.nor[k * 3], H.nor[k * 3 + 1], H.nor[k * 3 + 2]],
        uv: uvOf(th, v, half),
        sheet: half,
        b: half || Math.abs(th) > 1.55 ? 1 : 2,
        c: H.shade[k] * down * lerp(1, 0.13, paint),
        ...(F.feels ? { on: on(k) } : { much: q.lid[k] }),
        low: v <= -1, // (his neck: it goes down inside his collar)
      });
      return i;
    };
    const shows = (k) => {
      const y = H.pos[k * 3 + 1];
      return y > 0.126 && y < 0.208 && Math.abs(q.th[k]) < 1.32;
    };
    const lay = (ix) => {
        const out = [];
        for (let t = 0; t < ix.length; t += 3) {
          const three = [ix[t], ix[t + 1], ix[t + 2]],
            half = three.every((k) => list[k][0] <= iS) ? 0 : 1;
          if (part && !three.some(shows)) continue;
          for (const k of three) out.push(point(k, half));
        }
        return out;
      },
      fine = lay(G.fine),
      mid = lay(G.half),
      far = lay(G.few);
    // the edges of the lids, turned in to the ball of the eye
    const rim = (out, ks, up) => {
      let p = null;
      for (const k of ks) {
        const m = up ? k : (G.low.get(k) ?? k),
          s = Math.sign(H.pos[m * 3]),
          e = [s * H.eye.x, H.eye.y, H.eye.z],
          a = [0, 1, 2].map((c) => H.pos[m * 3 + c]),
          d = a.map((c, i) => c - e[i]),
          l = (H.eye.r - 0.0036) / Math.hypot(...d), // (well inside it: it sinks as they shut)
          i = P.length,
          o = {
            n: [H.nor[m * 3], H.nor[m * 3 + 1], H.nor[m * 3 + 2]],
            uv: uvOf(q.th[m], q.v[m], 1),
            sheet: 1,
            ...(F.feels ? { on: on(m) } : { much: up ? q.lid[m] : 0 }),
          };
        P.push({ ...o, at: a, c: up ? 0.4 : 0.92 }, { ...o, at: d.map((c, j) => e[j] + c * l), c: up ? 0.05 : 0.3 }); // (the lower one is wet, and lit)
        if (p !== null) {
          if (up === s > 0) out.push(p, p + 1, i + 1, p, i + 1, i);
          else out.push(p, i + 1, p + 1, p, i, i + 1);
        }
        p = i;
      }
    };
    for (const [out, slit] of [
      [fine, G.slit[0]],
      [mid, G.slit[1]],
    ])
      for (const ks of slit) for (const up of [true, false]) rim(out, ks, up);
    return shapeOf(P, fine, { mid, far });
  });

// ==== the eyes: as much of the ball as can ever show, its middle the pupil's. Its colours: 0 the white, 1 the iris.
const eyeG = () =>
  keep('eye', () => {
    const cut = (rings, n, wide = 1, dim = 1) => {
      const P = [{ at: [0, 0, EYE.r], uv: [0.5, 0.5], b: 1, c: dim }],
        ix = [];
      rings.forEach((deg, i) => {
        const a = (deg / 180) * PI;
        for (let j = 0; j < n; j++) {
          const t = (j / n) * PI * 2,
            x = Math.sin(a) * Math.cos(t),
            y = Math.sin(a) * Math.sin(t),
            k = 0.5 * (Math.min(deg, 80) / 80) * 0.985;
          P.push({
            at: [x * EYE.r * wide, y * EYE.r, Math.cos(a) * EYE.r],
            uv: [0.5 + Math.cos(t) * k, 0.5 + Math.sin(t) * k],
            b: 1,
            c: dim * lerp(1, 0.46, sm(0.06, 0.4, y + 0.1 * x * x)) * lerp(1, 0.6, sm(0.55, 0.95, Math.abs(x))), // (the lid's shade on it)
          });
          const p = 1 + i * n + j,
            q = 1 + i * n + ((j + 1) % n);
          if (!i) ix.push(0, p, q);
          else ix.push(p - n, p, q, p - n, q, q - n);
        }
      });
      return shapeOf(P, ix);
    };
    const g = cut([11, 20, 28, 42, 60, 80, 112], 16); // (round behind the corners of the lids)
    g.userData.rough = cut([26, 86], 8, 1.3, 0.8); // (from far off the lids have no edges turned in to it: it fills all there is between them)
    return g;
  });

// ==== an ear: a shell, its rim rolled over and a hollow in the middle of it, set on the side of the head. From where it is joined on,
// its face outward (+z), its front edge toward -x: his left one. Colour 0 the skin.
const earG = () =>
  keep('ear', () => {
    const cut = (A, B) => {
      const P = [],
        ix = [];
      for (let i = 0; i <= A; i++)
        for (let j = 0; j <= B; j++) {
          const t = (i / A) * PI * 2, // (0 toward his face, then up and over)
            s = j / B,
            up = Math.sin(t),
            on = -Math.cos(t), // (-1 at its front edge, 1 at its back)
            // its outline: broad above, drawn in to the lobe
            R = 0.0305 * (1 + 0.1 * up) * (1 - 0.3 * Math.max(0, -up) ** 1.4) * (1 - 0.34 * Math.max(0, -on) ** 1.5),
            w = lerp(0.56, 0.66, 0.5 + 0.5 * up),
            lobe = sm(-0.6, -0.95, up),
            front = sm(-0.35, -0.9, on),
            r = R * Math.pow(s, 0.9),
            // across it, from the hollow out: the hollow, the inner fold, the groove, the rolled rim, and its edge back to the head
            dish = -0.0095 * (1 - sm(0.12, 0.5, s)) * (1 - 0.7 * lobe),
            inner = 0.0042 * Math.exp(-(((s - 0.6) / 0.12) ** 2)) * (1 - lobe) * (1 - front),
            helix = 0.0062 * Math.exp(-(((s - 0.88) / 0.1) ** 2)) * (1 - 0.6 * lobe) * (1 - 0.85 * front),
            edge = -0.014 * sm(0.93, 1, s) * (1 - 0.5 * front),
            z = dish + inner + helix + edge + 0.0075 * on * s * (1 - 0.4 * lobe); // (it stands away from the head behind)
          P.push({
            at: [on * r * w + 0.004 * up * s, up * r + 0.001, z],
            c:
              clamp(
                0.42 +
                  1.2 * sm(-0.011, 0.006, z - 0.006 * on * s) -
                  0.25 * Math.exp(-(((s - 0.74) / 0.07) ** 2)) * (1 - lobe),
                0.34,
                1.06,
              ) * 0.86,
          });
          if (!i || !j) continue;
          const c = i * (B + 1) + j,
            b = c - B - 1;
          ix.push(b - 1, c, b, b - 1, c - 1, c);
        }
      return shapeOf(P, ix);
    };
    const g = cut(20, 9);
    g.userData.rough = cut(8, 4);
    return g;
  });

// ==== hair. Its painting runs down the length of it, a lock to every 6 cm or so across (`HU`), and 9 cm to a repeat down (`HV`).
export const HU = 1 / 0.066,
  HV = 1 / 0.09;
// A full beard: the skin of the jaw again, standing off it by how thick the beard is there and hanging from the chin. `len`: how far it
// hangs (m), `thick`, `point`: how far it is drawn in to the end. Its colours: 0 the beard's, 1 the hair's (up before the ears).
const beardG = (F, { len = 0.018, thick = 0.013, point = 0.3 }) =>
  keep(`beard ${person(F).key} ${len} ${thick} ${point}`, () => {
    const G = template(),
      H = person(F),
      { q } = G,
      P = [],
      where = new Map(),
      deep = (k) => (q.v[k] < 0 ? 0.02 : beardIn(q.x[k], q.y[k]));
    // (`rough`: from far off no lock of it is told from the next)
    const place = (k, rough) => {
      const th = q.th[k],
        at = Math.abs(th),
        v = q.v[k],
        x0 = H.pos[k * 3],
        y0 = H.pos[k * 3 + 1],
        z0 = H.pos[k * 3 + 2],
        y = v < 0 ? 0.03 : q.y[k],
        d = deep(k),
        under = v < 0 ? sm(-1, -0.25, v) * sm(1.45, 1.05, at) : 1,
        lock = rough ? 0.5 : 0.5 + 0.5 * Math.cos(th * 17 + 1.2 * Math.sin(y * 90 + th * 3)),
        t =
          thick *
            lerp(1, 0.5, sm(0.03, 0.062, Math.abs(x0))) *
            sm(1.68, 1.3, at) * // (back to the ear)
            lerp(1, 0.6, sm(0.115, 0.15, y)) *
            sm(-0.001, 0.014, d) *
            under *
            (0.82 + 0.3 * lock) -
          0.0014,
        low = len * (v < 0 ? 1 - 0.75 * sm(0, -1, v) : sm(0.074, 0.034, y)) * Math.exp(-((x0 / 0.036) ** 2)),
        [nx, ny, nz] = [0, 1, 2].map((c) => H.nor[k * 3 + c]);
      return {
        at: [
          (x0 + nx * t) * (1 - (point * low) / (len + 0.012)),
          y0 + Math.min(ny, 0.2) * t - low * (0.86 + 0.2 * lock),
          z0 + nz * t + low * 0.12,
        ],
        uv: [th * 0.1 * HU, -(y0 - low) * HV + Math.abs(x0) * 5],
        a: 0,
        b: 1,
        k: sm(0.1, 0.135, y),
        c:
          (rough ? 1 : lerp(0.62, 1, sm(0, 0.012, d))) *
          lerp(0.8, 1.04, lock) *
          (v < 0 ? lerp(0.72, 0.4, sm(0, -1, v)) : 1),
      };
    };
    const point_ = (k) => {
      let i = where.get(k);
      if (i === undefined) {
        where.set(k, (i = P.length));
        P.push(place(k));
      }
      return i;
    };
    const lay = (ix) => {
      const out = [];
      for (let t = 0; t < ix.length; t += 3) {
        const three = [ix[t], ix[t + 1], ix[t + 2]];
        if (three.every((k) => deep(k) < -0.0015) || three.some((k) => q.v[k] < -1 || Math.abs(q.th[k]) > 1.7))
          continue;
        out.push(...three.map(point_));
      }
      return out;
    };
    const near = lay(G.half);
    // From far off, a few points down each of a few lines from the edge of it to his throat: laid on the few points his face has from there, it
    // was over his mouth.
    const { rows, cols, id, i0 } = G,
      nearest = (list, x) => list.reduce((b, y, i) => (Math.abs(y - x) < Math.abs(list[b] - x) ? i : b), 0),
      under = [-0.3, -0.95].map((v) => nearest(rows, v)),
      far = [];
    [-1.42, -1.15, -0.8, -0.46, -0.2, 0, 0.2, 0.46, 0.8, 1.15, 1.42].forEach((th, n) => {
      const j = nearest(cols, th);
      let i = i0;
      while (i < rows.length - 1 && deep(id(i + 1, j)) > 0) i++;
      const [a, b] = [id(i, j), id(i + 1, j)],
        t = deep(a) / Math.max(1e-6, deep(a) - deep(b)), // (how far from the one row to the next its edge is)
        mix = (p, q) => (Array.isArray(p) ? p.map((x, c) => lerp(x, q[c], t)) : lerp(p, q, t)),
        [p, q] = [place(a, true), place(b, true)],
        from = P.length;
      P.push(Object.fromEntries(Object.keys(p).map((c) => [c, mix(p[c], q[c])])));
      for (const m of [Math.round((i + i0) / 2), i0, ...under]) P.push(place(id(m, j), true));
      if (n)
        for (let m = 0; m < 4; m++) {
          const c = from + m,
            d = c - 5;
          far.push(d, d + 1, c + 1, d, c + 1, c);
        }
    });
    return shapeOf(P, near, { far });
  });

// A tuft that lies along a line on the face: a moustache, a heavy brow. `L`: places along it, [x, y, half its width, how thick] (mm),
// for his left side; the other is it turned over.
const tuftG = (F, name, L) =>
  keep(`tuft ${person(F).key} ${name}`, () => {
    const H = person(F),
      P = [],
      cut = (A, W) => {
        const ix = [];
        for (const sd of [1, -1]) {
          const from = P.length;
          for (let i = 0; i <= A; i++) {
            const s = Math.min(L.length - 1.0001, (i / A) * (L.length - 1)),
              j = s | 0,
              t = s - j,
              q = [L[Math.max(0, j - 1)], L[j], L[j + 1], L[Math.min(L.length - 1, j + 2)]],
              at = (c) =>
                0.5 *
                (2 * q[1][c] +
                  (q[2][c] - q[0][c]) * t +
                  (2 * q[0][c] - 5 * q[1][c] + 4 * q[2][c] - q[3][c]) * t * t +
                  (3 * q[1][c] - q[0][c] - 3 * q[2][c] + q[3][c]) * t * t * t),
              dx = q[2][0] - q[1][0],
              dy = q[2][1] - q[1][1],
              l = Math.hypot(dx, dy) || 1,
              w = Math.max(0.2, at(2));
            for (const k of W) {
              const e = k * w * (k === -1 && i % 2 ? 0.9 : 1), // (its lower edge uneven, as hair is)
                x = (at(0) - (dy / l) * e) / 1000,
                y = (at(1) + (dx / l) * e) / 1000,
                th = angle(Math.max(0, x), y),
                [px, py, pz, nx, ny, nz] = H.at(th, vOf(th, y)),
                h = (at(3) * Math.pow(1 - k * k, 0.6) - 0.9) / 1000;
              P.push({
                at: [sd * (px + nx * h), py + ny * h, pz + nz * h],
                uv: [k * w * 0.001 * HU * 0.8 + 0.2 * sd, (i / A) * 0.055 * HV],
                c: lerp(0.66, 1.06, 1 - Math.abs(k)) * (k < 0 ? 0.88 : 1),
              });
            }
            if (!i) continue;
            const n = W.length;
            for (let k = 1; k < n; k++) {
              const c = from + i * n + k,
                b = c - n;
              if (sd > 0) ix.push(b - 1, c - 1, c, b - 1, c, b);
              else ix.push(b - 1, c, c - 1, b - 1, b, c);
            }
          }
        }
        return ix;
      },
      near = cut(12, [-1, -0.6, 0, 0.6, 1]);
    return shapeOf(P, near, { far: cut(4, [-1, 0, 1]) });
  });
const TACHE = {
  // trimmed to the corners of the mouth
  short: [
    [-0.6, 97.2, 5.6, 4.8], // (over the middle, or a line of skin shows between his two halves)
    [8, 97.8, 7.2, 6.4],
    [18, 94.4, 6.8, 6.2],
    [27, 88.8, 5.6, 5.2],
    [33, 82.5, 4.4, 4.2],
    [36.5, 75, 2.2, 2.4],
  ],
  // long and heavy, its ends hanging past them
  long: [
    [-0.6, 96, 7, 5.6],
    [9, 96.4, 9, 8.2],
    [20, 91.6, 9.4, 8.4],
    [30, 83.6, 8, 7.2],
    [36.5, 74, 5.6, 5.4],
    [40, 65.5, 1.8, 2.2],
  ],
};
const BROW = [
  [14, 177, 2.8, 2.6],
  [24, 181.4, 3.5, 3.4],
  [40, 183.8, 3.2, 3.6],
  [54, 181, 2.5, 3.2],
  [64, 175, 1.1, 1.8],
];

// The hair of the head: a cap over the scalp from where it begins (`hairLine`) to the crown, and locks laid on it that break its edge.
// `T`: how thick; `quiff`: how far it stands up off the forehead; `edge`: how much lower it begins; `part`: how deep a parting; `top`: how
// high it goes, where something he wears covers the rest; `locks`: each a list of places it goes through, [the angle round, how high,
// half its width, how far off the scalp] (radians, mm), and for his other side too unless `one`. Colour 0 the hair.
const MIDDLE = 0.205,
  UP = 0.085; // (from the widest of the skull to its crown)
const hairG = (name, H) =>
  keep(`hair ${name} ${H.key}`, () => {
    const { T: thick = 0.011, quiff = 0, top = 1, edge = 0, part = 0, locks = [], ragged = 0.003 } = HAIR[name];
    const on = (a, y, t, k = 1) => {
      const r = (scalpOf(H, a, y) + t) * k;
      return [Math.sin(a) * r, y + (y > 0.235 ? t * 0.8 : 0), Math.cos(a) * r - 0.002];
    };
    const cut = (A, B, more) => {
      const P = [],
        ix = [],
        mid = [];
      for (let i = 0; i <= A; i++)
        for (let j = 0; j <= B; j++) {
          // (closer together where its edge turns, about the ears)
          const w = (i / A) * 2 - 1,
            a = PI * (w + 0.13 * Math.sin(w * PI * 2)),
            f = Math.abs(a),
            tuft = Math.pow(Math.abs(Math.cos(a * 5.5 + 0.6 * Math.sin(a * 3 + 1))), 0.7), // (each lock at its end)
            y0 = hairLine(f) - edge - ragged * tuft,
            s = (j / B) * top,
            phi0 = y0 > MIDDLE ? Math.asin((y0 - MIDDLE) / UP) : 0,
            tau = y0 < MIDDLE ? (MIDDLE - y0) / (MIDDLE - y0 + 0.13) : 0,
            y = s < tau ? lerp(y0, MIDDLE, s / tau) : MIDDLE + UP * Math.sin(lerp(phi0, PI / 2, (s - tau) / (1 - tau))),
            rise = sm(0, 0.16, s),
            front = sm(0.95, 0.3, f),
            // locks: laid back from the forehead and round to the nape, each a ridge with a groove either side of it
            lock = Math.pow(
              Math.abs(Math.cos(a * 5.5 + 1.7 * Math.sin(s * 5 + a) * sm(0, 0.2, s) + 0.6 * Math.sin(a * 3 + 1))),
              0.7,
            ),
            t =
              -0.001 +
              rise *
                thick *
                (0.72 + 0.4 * lock) *
                (1 - 0.4 * sm(0.85, 1.2, f) * sm(1.75, 1.45, f)) *
                lerp(0.55, 1, sm(0.07, 0.13, y)) +
              front * quiff * Math.exp(-(((s - 0.14) / 0.13) ** 2)) -
              part * Math.exp(-((a / 0.12) ** 2)) * sm(0.05, 0.2, s);
          P.push({
            at: on(a, y, t, j === B && top === 1 ? 0 : 1),
            uv: [a * 0.1 * HU, -s * 0.2 * HV + 0.2 * Math.sin(a * 2)],
            c: lerp(0.62, 1.08, lock) * lerp(0.62, 1, sm(0, 0.1, s)) * lerp(0.85, 1.08, sm(0.15, 0.29, y)),
          });
          if (!i || !j) continue;
          const c = i * (B + 1) + j,
            b = c - B - 1;
          ix.push(b - 1, c - 1, c, b - 1, c, b);
          if (i % 2 || j % 2) continue;
          const d = c - 2 * (B + 1);
          mid.push(d - 2, c - 2, c, d - 2, c, d);
        }
      if (more)
        locks.forEach(({ L, one }, q) => {
          for (const sd of one ? [1] : [1, -1]) {
            const from = P.length,
              N = 6;
            let run = 0,
              was = null;
            for (let i = 0; i <= N; i++) {
              const [[a, y, w, h], [a1, y1]] = [bent(L, i / N), bent(L, Math.min(1, i / N + 0.04))],
                [a0, y0] = i === N ? bent(L, 1 - 0.04) : [a, y],
                r = scalpOf(H, a, Math.max(0.08, y)),
                dx = (a1 - a0) * r,
                dy = y1 - y0,
                l = Math.hypot(dx, dy) || 1,
                m = on(a, y, h / 1000);
              if (was) run += Math.hypot(m[0] - was[0], m[1] - was[1], m[2] - was[2]);
              was = m;
              for (const k of [-1, 0, 1]) {
                const g = on(
                  a - ((dy / l) * k * w) / 1000 / r,
                  y + ((dx / l) * k * w) / 1000,
                  (k ? h * 0.42 - 0.6 : h) / 1000,
                );
                P.push({
                  at: [g[0] * sd, g[1], g[2]],
                  uv: [q * 0.31 + (k * w * HU) / 1000, -run * HV],
                  c: k ? 0.66 : lerp(1.12, 0.92, i / N),
                });
              }
              if (!i) continue;
              for (const k of [1, 2]) {
                const c = from + i * 3 + k,
                  b = c - 3;
                if (sd > 0) ix.push(b - 1, c - 1, c, b - 1, c, b);
                else ix.push(b - 1, c, c - 1, b - 1, b, c);
                if (i % 2) continue;
                const d = c - 6;
                if (sd > 0) mid.push(d - 1, c - 1, c, d - 1, c, d);
                else mid.push(d - 1, c, c - 1, d - 1, d, c);
              }
            }
          }
        });
      return shapeOf(P, ix, more && { mid });
    };
    const g = cut(44, top < 1 ? 6 : 12, true);
    g.userData.rough = cut(20, top < 1 ? 2 : 4);
    return g;
  });
// a place along a list of places (0 to 1), smoothly through them all
export const bent = (L, u) => {
  const s = Math.min(L.length - 1.0001, u * (L.length - 1)),
    i = s | 0,
    t = s - i,
    q = [L[Math.max(0, i - 1)], L[i], L[i + 1], L[Math.min(L.length - 1, i + 2)]];
  return L[0].map(
    (_, c) =>
      0.5 *
      (2 * q[1][c] +
        (q[2][c] - q[0][c]) * t +
        (2 * q[0][c] - 5 * q[1][c] + 4 * q[2][c] - q[3][c]) * t * t +
        (3 * q[1][c] - q[0][c] - 3 * q[2][c] + q[3][c]) * t * t * t),
  );
};
const HAIR = {
  // short, a soldier's
  crop: {
    T: 0.0095,
    quiff: 0.004,
    locks: [
      {
        L: [
          [0.1, 0.272, 5, 13],
          [0.02, 0.258, 8, 16],
          [-0.1, 0.244, 7, 10],
          [-0.16, 0.234, 1, 3],
        ],
        one: 1,
      },
      {
        L: [
          [0.42, 0.27, 5, 13],
          [0.34, 0.256, 8, 15],
          [0.24, 0.242, 7, 9],
          [0.16, 0.233, 1, 3],
        ],
        one: 1,
      },
      {
        L: [
          [-0.34, 0.27, 5, 13],
          [-0.42, 0.255, 8, 15],
          [-0.5, 0.241, 6, 8],
          [-0.56, 0.232, 1, 2.6],
        ],
        one: 1,
      },
      {
        L: [
          [0.8, 0.258, 6, 12],
          [0.74, 0.242, 8, 13],
          [0.7, 0.228, 5, 7],
          [0.68, 0.219, 1, 2.6],
        ],
      },
      {
        L: [
          [1.16, 0.206, 5, 9],
          [1.2, 0.186, 6, 9],
          [1.25, 0.166, 5, 6],
          [1.28, 0.143, 1, 2.4],
        ],
      },
      {
        L: [
          [2.0, 0.16, 7, 11],
          [2.12, 0.124, 9, 11],
          [2.26, 0.098, 7, 6],
          [2.38, 0.076, 1, 0.5],
        ],
      },
      {
        L: [
          [2.7, 0.15, 8, 11],
          [2.76, 0.116, 9, 11],
          [2.86, 0.088, 7, 6],
          [2.96, 0.068, 1, 0.5],
        ],
      },
    ],
  },
  // a boy's: thick, over his forehead and the tops of his ears, and never combed
  mop: {
    T: 0.015,
    quiff: 0.007,
    edge: 0.003,
    ragged: 0.0035,
    locks: [
      {
        L: [
          [0.34, 0.278, 6, 19],
          [0.1, 0.262, 11, 22],
          [-0.2, 0.243, 11, 12],
          [-0.52, 0.226, 3.5, 4],
        ],
        one: 1,
      },
      {
        L: [
          [0.62, 0.274, 6, 18],
          [0.42, 0.259, 11, 21],
          [0.14, 0.24, 11, 11.5],
          [-0.18, 0.223, 3.5, 4],
        ],
        one: 1,
      },
      {
        L: [
          [0.02, 0.279, 6, 19],
          [-0.28, 0.263, 11, 21],
          [-0.56, 0.242, 11, 11.5],
          [-0.82, 0.219, 3.5, 4],
        ],
        one: 1,
      },
      {
        L: [
          [0.86, 0.268, 6, 17],
          [0.74, 0.25, 10, 19],
          [0.52, 0.232, 10, 11],
          [0.24, 0.217, 3.5, 4],
        ],
        one: 1,
      },
      {
        L: [
          [-0.52, 0.272, 6, 17],
          [-0.7, 0.253, 9, 20],
          [-0.86, 0.23, 8, 13],
          [-0.94, 0.206, 1.2, 4],
        ],
        one: 1,
      },
      {
        L: [
          [1.14, 0.236, 6, 14],
          [1.14, 0.21, 9, 15],
          [1.18, 0.182, 7, 10],
          [1.24, 0.15, 1.2, 4],
        ],
      },
      {
        L: [
          [1.5, 0.226, 8, 15],
          [1.52, 0.202, 10, 19],
          [1.6, 0.18, 7, 19],
          [1.7, 0.163, 1.2, 17],
        ],
      },
      {
        L: [
          [2.02, 0.18, 8, 15],
          [2.1, 0.144, 11, 16],
          [2.22, 0.11, 9, 9],
          [2.36, 0.076, 1.2, 1],
        ],
      },
      {
        L: [
          [2.62, 0.17, 8, 15],
          [2.7, 0.134, 11, 16],
          [2.82, 0.098, 9, 9],
          [2.96, 0.064, 1.2, 1],
        ],
      },
      {
        L: [
          [2.9, 0.288, 3, 14],
          [2.4, 0.276, 8, 22],
          [2.1, 0.256, 8, 24],
          [1.96, 0.24, 1.2, 25],
        ],
        one: 1,
      },
      {
        L: [
          [-2.6, 0.287, 3, 14],
          [-2.1, 0.274, 8, 21],
          [-1.9, 0.254, 8, 22],
          [-1.76, 0.236, 1.2, 23],
        ],
        one: 1,
      },
    ],
  },
  // a woman's, parted and drawn back
  drawn: { T: 0.0085, part: 0.004, edge: -0.002, ragged: 0.001 },
  // what shows of it under a helm
  under: { T: 0.008, top: 0.3 },
  'under drawn': { T: 0.007, edge: -0.002, ragged: 0.001, top: 0.3 },
};

// ==== his eyes live. They blink, every few seconds and now and then twice, and wander a little from where his head is turned, in quick
// small moves; and they shut when he sleeps, or is dead. `shut`: how far the lids turn to close. What it returns is asked each frame:
// `time`, and how far something holds his eyes shut (`held`, 0 to 1), which it goes to over a second (at once, when he is first seen);
// `gaze`, if a scene turns his eyes in his head: how far down and how far to his left; `mood`, for a face that `feels` (`moves`: what is
// moved in it, his brows and his mouth): 0 as he was cut, 0.6 troubled, 1 horror, his eyes wide. It comes over him fast, and goes slowly.
const BLINK = [0.06, 0.1, 0.25]; // (seconds from its start: down, still down, up again)
const TOE = 0.045; // (how far each is turned in, toward what he looks at: with the two of them side by side he looked through everybody)
const BROWS = 0.0052,
  MOUTH = 0.0052, // (how far up the one goes at the most, and how far down the other, m)
  WIDE = 0.21; // (and how far his lids draw back: part of a turn)
function lively(lids, eyes, shut, moves) {
  const rnd = (a, b) => a + Math.random() * (b - a),
    to = [0, 0],
    at = [0, 0];
  let last = null,
    due = 0, // when he blinks next,
    from = -9, // when he last did,
    move = 0, // and when his eyes move
    down = 0,
    felt = 0,
    rest = null;
  return (time, held = 0, gaze = null, mood = 0) => {
    if (last === null || time < last) {
      due = time + rnd(0.2, 4);
      move = time + rnd(0, 2);
      from = -9;
      down = held;
      felt = mood;
      last = time;
    }
    const dt = time - last,
      ease = (k) => 1 - Math.exp(-dt * k);
    last = time;
    if (time > due) {
      from = time;
      due = time + (Math.random() < 0.14 ? 0.34 : rnd(1.8, 5.4));
    }
    if (time > move) {
      const wide = Math.random() < 0.35 ? 0 : 1; // (or back to where he is looking)
      to[0] = wide * rnd(-0.05, 0.05);
      to[1] = wide * rnd(-0.11, 0.11);
      move = time + rnd(0.7, 2.9);
    }
    down += (held - down) * ease(2.6);
    const [a, b, c] = BLINK,
      t = time - from,
      wink = t < a ? t / a : t < b ? 1 : t < c ? 1 - (t - b) / (c - b) : 0,
      k = ease(40);
    const over = Math.max(wink, down);
    let wide = 0;
    if (moves) {
      rest ||= moves.map((j) => j.position.y); // (as he was built: build.js has moved them)
      if (mood > 0.9 && felt < 0.5) due = Math.max(due, time + 1.6); // (and he does not blink as it comes)
      felt += (mood - felt) * ease(mood > felt ? 16 : 1.6);
      wide = sm(0.6, 1, felt) * (1 - over);
      moves[0].position.y = rest[0] + BROWS * felt;
      moves[1].position.y = rest[1] - MOUTH * felt;
    }
    lids.rotation.x = shut * over - WIDE * wide;
    for (const i of [0, 1]) at[i] += (to[i] - at[i]) * k;
    eyes.forEach((e, i) => {
      e.rotation.set(at[0] + (gaze ? gaze[0] : 0), at[1] + (gaze ? gaze[1] : 0) + (i ? TOE : -TOE), 0);
      e.position.z = lids.position.z - 0.0026 * over; // (sunk a little, so that nothing of them comes through the lids)
    });
  };
}

// ==== all of it on a rig. `R`: what the rig has to build with: `mk` and `M` (rig.js), its `neck`, `joint`; `o` the look.
// Returns what moves in it, `lids`, `eyes` (his left, his right) and `moves` (head of `lively`), and `live`, which moves them.
export function headOf(o, { mk: put, M, also, joint, neck, mSkin, mHair, mEye, hairOf }) {
  const mk = (g, m, ...at) => put(g, { over: ON.face, ...m }, ...at),
    f = o.face || {},
    kind = f.kind || 'man',
    H = person(f),
    s = H.F.size,
    col = (c, m) => new T.Color(c).multiplyScalar(m),
    lit = M(col(o.skin, 1.35), { skin: true }), // (a painting is laid a shade under white, to have room for light)
    beard = typeof o.beard === 'number' && o.beard > 1 ? hairOf(o.beard) : mHair,
    all = joint(neck, 0, 0, 0);
  all.scale.setScalar(s);
  const lids = joint(all, 0, H.eye.y, H.eye.z),
    eyes = [1, -1].map((d) => joint(all, d * H.eye.x, H.eye.y, H.eye.z)),
    moves = f.feels && [0, 1].map(() => joint(all, 0, H.eye.y, H.eye.z)),
    slots = [lit.slot, mHair.slot, beard.slot];
  const wrap = o.helm === 'wrap';
  mk(
    skinG(f, wrap ? (o.paint ? 'painted' : 'eyes') : ''),
    { ...also(lit, { map: 'face ' + kind }), slots, bones: [neck, lids, ...(moves || [])] },
    all,
  );
  // (`o.eye`: something looks out of him, and his eyes are lit with it, the white less than the iris)
  const lamp = new T.Color(o.eye || 0),
    lamped = !wrap && lamp.getHSL({}).l > 0.2,
    // (the white of an eye is never the lightest thing in a dark face)
    pale = lerp(0.62, 0.94, sm(0.02, 0.4, new T.Color(o.skin).getHSL({}).l)),
    white = lamped ? M(col(o.eye, 0.5), { flat: true }) : M(col(f.white || 0xf2e8dc, pale), { skin: true }),
    // (a raider's are only bright; they flare as he winds up to strike: `mEye`, which the game lights)
    iris = lamped ? M(col(o.eye, 2.2), { flat: true }) : wrap ? mEye : M(col(f.iris || 0x5a3a22, 1.7), { skin: true }),
    ball = { ...also(white, { map: 'eye' }), slots: [white.slot, iris.slot] };
  for (const e of eyes) {
    e.scale.setScalar(H.F.big);
    mk(eyeG(), ball, e);
  }
  // hair
  const hair = also(mHair, { map: 'hair' }),
    chin = { ...also(beard, { map: 'hair' }), over: ON.helm + 4, slots: [beard.slot, mHair.slot] };
  if (o.beard && !wrap) mk(beardG(f, f.beard || {}), chin, all);
  if ((o.beard || o.tache) && !wrap)
    mk(tuftG(f, f.tache || (o.beard ? 'short' : 'long'), TACHE[f.tache || (o.beard ? 'short' : 'long')]), chin, all);
  if (f.brows || wrap) mk(tuftG(f, 'brow', BROW), hair, all);
  const shut = 0.675 * H.F.eyes; // (how far the lids turn to close)
  const whole = () => ({ lids, eyes, moves, all, H, shut, live: lively(lids, eyes, shut, moves) });
  if (wrap) return whole(); // (the rest of him is under it: wrapped.js)
  if (o.helm === 'none' && !(o.cloth && !o.fem)) mk(hairG(f.hair || 'crop', H), hair, all);
  else if (!o.kettle && !o.cloth) mk(hairG(o.fem ? 'under drawn' : 'under', H), hair, all);
  const covered = o.kettle || (o.cloth && o.helm === 'none') || (o.helm === 'open' && !o.kettle);
  for (const d of covered ? [] : [1, -1]) {
    const e = mk(earG(), mSkin, all, d * 0.0862 * H.F.wide, 0.151, -0.014);
    e.rotation.set(-0.12, d * (PI / 2 - 0.42), 0, 'YXZ');
    e.scale.set(d, 1, 1);
  }
  return whole();
}
