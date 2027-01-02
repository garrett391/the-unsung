import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI, clamp, rng } from '../core/util.js';
import { toon } from '../gfx/materials.js';

// Things made by hand that people stand beside (Dec 2026, the objects' audit: once the people had been made fine, a gate of one flat
// brown box beside them looked like card). What is here is what a joiner and a smith make: planks with worn edges, forged straps,
// nails, rings, links. A thing is put together out of them in a `work`, which ends as ONE shape for each stuff it is made of (wood,
// iron, ...), so a gate of three hundred pieces is two draw calls where the plain one was eight.
//
// All of them are painted the way people's clothes are (gfx/coats.js): the painting is near white and says only how light a place is, and
// the colour is each piece's own, on its points. So everything of wood, in every place, is one material, and one painting.

const sm = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export { sm };

// smooth noise that comes round again after `pu` steps across and `pv` up: -1 to 1
const noise = (seed, pu, pv = pu) => {
  const r = rng(seed),
    m = pu + 1,
    k = new Float32Array(m * (pv + 1));
  for (let j = 0; j < pv; j++) for (let i = 0; i < pu; i++) k[j * m + i] = r() * 2 - 1;
  // (its first row and column again at its far edges, so that no neighbour has to be looked for round the corner)
  for (let j = 0; j < pv; j++) k[j * m + pu] = k[j * m];
  for (let i = 0; i < m; i++) k[pv * m + i] = k[i];
  return (u, v) => {
    const x = (u - Math.floor(u)) * pu,
      y = (v - Math.floor(v)) * pv,
      i = Math.min(pu - 1, x | 0),
      j = Math.min(pv - 1, y | 0),
      a = x - i,
      b = y - j,
      s = a * a * (3 - 2 * a),
      t = b * b * (3 - 2 * b),
      o = j * m + i,
      p = k[o] + (k[o + 1] - k[o]) * s,
      q = k[o + m] + (k[o + m + 1] - k[o + m]) * s;
    return p + (q - p) * t;
  };
};
export { noise };
// a painting w by h, `of(u, v)`: [how light, how warm]; v is up
const painting = (w, h, of) => {
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [k, warm] = of((x + 0.5) / w, (y + 0.5) / h),
        o = (y * w + x) * 4;
      d[o] = clamp(255 * k * (1 + warm), 0, 255);
      d[o + 1] = clamp(255 * k, 0, 255);
      d[o + 2] = clamp(255 * k * (1 - warm), 0, 255);
      d[o + 3] = 255;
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

// Old timber, its grain up the painting: half a metre across and a metre along to the repeat (`GRAIN`).
export const GRAIN = [0.5, 1];
const timber = () => {
  const drift = noise(3, 3, 2),
    wave = noise(5, 7, 4),
    fibre = noise(7, 128, 5),
    fine = noise(9, 200, 9),
    tone = noise(11, 5, 3),
    q = rng(13),
    knots = Array.from({ length: 4 }, () => [q(), q(), 0.7 + q() * 0.6]),
    splits = Array.from({ length: 7 }, () => [q(), q(), 0.1 + q() * 0.22, q()]),
    round = (d) => d - Math.round(d); // (the painting comes round again)
  return painting(256, 512, (u, v) => {
    let s = u * 27 + 1.7 * drift(u, v) + 0.5 * wave(u, v),
      dark = 0;
    for (const [ku, kv, r] of knots) {
      // the grain goes round a knot
      const a = (round(u - ku) * GRAIN[0]) / (0.022 * r),
        b = round(v - kv) / (0.05 * r),
        d = Math.hypot(a, b);
      s += Math.sign(a) * 1.5 * Math.exp(-d * d * 0.35);
      dark = Math.max(dark, sm(0.62, 0.3, d) * 0.55 + 0.25 * Math.exp(-(((d - 0.68) / 0.1) ** 2)));
    }
    const t = s - Math.floor(s),
      ring = sm(0.35, 0.92, t) * (1 - sm(0.93, 1, t));
    let k =
      0.88 -
      0.13 * ring * (0.75 + 0.5 * drift(v, u)) +
      0.085 * fibre(u, v) +
      0.05 * fine(u, v) +
      0.06 * tone(u, v) -
      dark;
    for (const [su, sv, l, w] of splits) {
      // where it has split as it dried: a hair, wider at its middle
      const along = Math.abs(round(v - sv)) / l;
      if (along < 1) {
        const off = Math.abs(round(u - su - 0.012 * wave(su, v))) * 256;
        k -= 0.5 * sm(1.7 * (1 - along) * (0.6 + w), 0, off);
      }
    }
    return [k, 0.015 + 0.02 * ring];
  });
};
// Iron from the forge: the hammer's flats, pits, and rust in the low places.
const forged = () => {
  const flats = noise(21, 9),
    big = noise(23, 4),
    pit = noise(25, 61),
    fine = noise(27, 120);
  return painting(256, 256, (u, v) => {
    const f = Math.abs(flats(u + 0.02 * big(v, u), v)),
      rust = sm(0.1, 0.75, big(u, v) + 0.5 * flats(v, u) + 0.3 * pit(u, v));
    return [
      0.86 + 0.16 * f - 0.16 * rust - 0.2 * sm(0.45, 0.8, pit(v, u)) + 0.05 * fine(u, v),
      0.02 + 0.3 * rust * (0.7 + 0.3 * pit(u, v)),
    ];
  });
};

// Dressed stone, near by: a grain, the mason's chisel in slanting strokes, chips and stains.
const dressed = () => {
  const big = noise(41, 5),
    mid = noise(43, 17),
    fine = noise(45, 110),
    chip = noise(47, 43),
    q = rng(49),
    row = Array.from({ length: 24 }, () => q() * 0.8 + 0.2);
  return painting(256, 256, (u, v) => {
    const s = (u * 0.35 + v) * 24 + 0.35 * mid(u, v),
      r = ((Math.floor(s) % 24) + 24) % 24,
      f = s - Math.floor(s);
    return [
      0.88 +
        0.07 * big(u, v) +
        0.055 * mid(v, u) +
        0.05 * fine(u, v) -
        0.07 * row[r] * sm(0.35, 0, Math.abs(f - 0.5)) -
        0.2 * sm(0.55, 0.85, chip(u, v)),
      0.01 * big(v, u),
    ];
  });
};

// The same stone rubbed fair, for what is large and seen whole (mouldings, shafts, obelisks: masonry.js): the chisel only just shows, a stain
// here and there, few chips. It comes round again after a metre or so.
const fair = () => {
  const big = noise(81, 4),
    mid = noise(83, 11),
    small = noise(85, 37),
    fine = noise(87, 120),
    chip = noise(89, 31);
  return painting(256, 256, (u, v) => {
    const s = (u * 0.3 + v) * 40 + 0.5 * mid(u, v),
      f = Math.abs(s - Math.floor(s) - 0.5);
    return [
      0.9 +
        0.07 * big(u, v) +
        0.05 * mid(v, u) +
        0.025 * small(u, v) +
        0.03 * fine(u, v) -
        0.03 * sm(0.3, 0, f) * (0.5 + 0.5 * mid(u, v)) -
        0.16 * sm(0.72, 0.95, chip(u, v)),
      0.012 * big(v, u),
    ];
  });
};

// Sacking: a coarse weave, its threads thick and thin, and the long soft creases of cloth that has been carried.
const sacking = () => {
  const big = noise(61, 4),
    slub = noise(63, 6, 96),
    slub2 = noise(65, 96, 6),
    fine = noise(67, 128);
  return painting(256, 256, (u, v) => {
    const a = Math.sin(u * PI * 2 * 48),
      b = Math.sin(v * PI * 2 * 48);
    return [
      0.86 +
        0.08 * big(u, v) +
        0.06 * (a * b > 0 ? a : b) +
        0.06 * slub(u, v) +
        0.05 * slub2(u, v) +
        0.04 * fine(u, v) -
        0.04 * sm(0.5, 0, Math.abs(big(v, u + 0.3))),
      0.02 * big(v, u),
    ];
  });
};

// A beast's coat (ox.js): short hair lying along it, in locks, with the skin's slow changes under it.
const haired = () => {
  const big = noise(91, 4),
    sway = noise(93, 6, 5),
    lock = noise(95, 30, 13),
    hair = noise(97, 90, 26),
    fine = noise(99, 128, 44);
  return painting(256, 256, (u, v) => {
    const a = u + 0.012 * sway(u, v);
    return [
      0.86 + 0.06 * big(u, v) + 0.05 * lock(a, v) + 0.06 * hair(a, v) + 0.045 * fine(a, v),
      0.015 * big(v, u) + 0.02 * lock(a, v),
    ];
  });
};

const made = {};
// The stuffs. (One of each for the whole game: a colour is on the points.)
export const STUFF = {
  wood: () => (made.wood ||= toon(0xffffff, { map: timber(), vertexColors: true })),
  stone: () => (made.stone ||= toon(0xffffff, { map: dressed(), vertexColors: true })),
  fair: () => (made.fair ||= toon(0xffffff, { map: fair(), vertexColors: true })),
  hemp: () => (made.hemp ||= toon(0xffffff, { map: sacking(), vertexColors: true })),
  hide: () => (made.hide ||= toon(0xffffff, { map: haired(), vertexColors: true })),
  iron: () => (made.iron ||= toon(0xfff0d6, { map: forged(), vertexColors: true, shine: 0.7 })),
  water: () => (made.water ||= toon(0xffffff, { vertexColors: true, shine: 1 })),
};

// ---- shapes. Each has a place on it for the painting in metres, so one plank is as fine as the next whatever its length.
export const shape = (pos, nor, uv, idx) => {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
};
// A plank standing on end: w across, h up, d through, its long edges worn round (`b`). `rows` of points up it carry a shade that
// changes along it. `back: false` leaves out the side nobody sees. Its middle is at 0, its foot at y = 0.
export const plank = (w, h, d, { b = 0.008, rows = 2, back = true, seed = 1, wander = 0 } = {}) => {
  const q = rng(seed * 7919 + 17),
    x = w / 2,
    z = d / 2,
    ou = q() * 3,
    ov = q() * 3,
    // round it, seen from above: two points at each corner, each with the way its own side faces
    ring = [
      [-x, z - b, -1, 0],
      [-x + b, z, 0, 1],
      [x - b, z, 0, 1],
      [x, z - b, 1, 0],
      [x, -z + b, 1, 0],
      [x - b, -z, 0, -1],
      [-x + b, -z, 0, -1],
      [-x, -z + b, -1, 0],
    ],
    n = ring.length,
    pos = [],
    nor = [],
    uv = [],
    idx = [];
  for (let j = 0; j < rows; j++) {
    const v = j / (rows - 1),
      y = v * h,
      wx = j && j < rows - 1 ? (q() - 0.5) * wander : 0;
    for (const [a, c, nx, nz] of ring) {
      pos.push(a + wx, y, c);
      nor.push(nx, 0, nz);
      uv.push(ou + (nx ? c : a) / GRAIN[0], ov + y / GRAIN[1]);
    }
  }
  for (let j = 0; j < rows - 1; j++)
    for (let i = 0; i < n; i++) {
      if (!back && i >= 4 && i < 7) continue;
      const p = j * n + i,
        r = j * n + ((i + 1) % n);
      idx.push(p, r, r + n, p, r + n, p + n);
    }
  // its two ends: end grain
  for (const top of [0, 1]) {
    const s = pos.length / 3;
    for (const [a, c] of ring) {
      pos.push(a, top * h, c);
      nor.push(0, top ? 1 : -1, 0);
      uv.push(ou + a / GRAIN[0], ov + (top * h + c * 0.4) / GRAIN[1]);
    }
    for (let i = 1; i < n - 1; i++) idx.push(...(top ? [s, s + i, s + i + 1] : [s, s + i + 1, s + i]));
  }
  return shape(pos, nor, uv, idx);
};
// A block with all its edges taken off: bars, plates, stone. Its middle is at 0.
export const block = (w, h, d, b = 0.006, per = 0.4) => {
  const e = [w / 2, h / 2, d / 2],
    pos = [],
    nor = [],
    uv = [],
    idx = [],
    at = (sx, sy, sz, f) => ((sx > 0 ? 4 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 1 : 0)) * 3 + f,
    out = (list) => {
      // (turned so that it faces out)
      const P = (i) => pos.slice(i * 3, i * 3 + 3),
        [a, c, f] = list.map(P),
        u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
        v = [f[0] - a[0], f[1] - a[1], f[2] - a[2]],
        nx = u[1] * v[2] - u[2] * v[1],
        ny = u[2] * v[0] - u[0] * v[2],
        nz = u[0] * v[1] - u[1] * v[0];
      const o = nx * (a[0] + c[0]) + ny * (a[1] + c[1]) + nz * (a[2] + c[2]) > 0 ? list : [...list].reverse();
      idx.push(o[0], o[1], o[2]);
      if (o.length > 3) idx.push(o[0], o[2], o[3]);
    };
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1])
        for (let f = 0; f < 3; f++) {
          const s = [sx, sy, sz],
            p = s.map((k, i) => k * (e[i] - (i === f ? 0 : b)));
          pos.push(...p);
          nor.push(...s.map((k, i) => (i === f ? k : 0)));
          uv.push(...(f === 0 ? [p[2], p[1]] : f === 1 ? [p[0], p[2]] : [p[0], p[1]]).map((k) => k / per));
        }
  const S = [-1, 1];
  for (const k of S) {
    out([at(k, -1, -1, 0), at(k, 1, -1, 0), at(k, 1, 1, 0), at(k, -1, 1, 0)]);
    out([at(-1, k, -1, 1), at(1, k, -1, 1), at(1, k, 1, 1), at(-1, k, 1, 1)]);
    out([at(-1, -1, k, 2), at(1, -1, k, 2), at(1, 1, k, 2), at(-1, 1, k, 2)]);
    for (const l of S) {
      out([at(k, l, -1, 0), at(k, l, 1, 0), at(k, l, 1, 1), at(k, l, -1, 1)]);
      out([at(k, -1, l, 0), at(k, 1, l, 0), at(k, 1, l, 2), at(k, -1, l, 2)]);
      out([at(-1, k, l, 1), at(1, k, l, 1), at(1, k, l, 2), at(-1, k, l, 2)]);
      for (const m of S) out([at(k, l, m, 0), at(k, l, m, 1), at(k, l, m, 2)]);
    }
  }
  return shape(pos, nor, uv, idx);
};
// A flat thing cut to an outline ([x, y] points, going round to the left) with its front edge taken off: a forged strap, a plate. It
// lies in x, y and is `d` thick, its back at z = 0, and the back is not made.
export const cut = (outline, d, b = 0.005, per = 0.4) => {
  const n = outline.length,
    pos = [],
    nor = [],
    uv = [],
    idx = [],
    side = outline.map((p, i) => {
      const r = outline[(i + 1) % n],
        l = Math.hypot(r[0] - p[0], r[1] - p[1]) || 1;
      return [(r[1] - p[1]) / l, -(r[0] - p[0]) / l];
    }),
    inner = outline.map((p, i) => {
      const a = side[(i + n - 1) % n],
        c = side[i],
        k = Math.max(0.35, 1 + a[0] * c[0] + a[1] * c[1]);
      return [p[0] - ((a[0] + c[0]) / k) * b, p[1] - ((a[1] + c[1]) / k) * b];
    }),
    v = (x, y, z, nx, ny, nz, a = x, b = y) => {
      pos.push(x, y, z);
      nor.push(nx, ny, nz);
      uv.push(a / per, b / per);
      return pos.length / 3 - 1;
    };
  const face = inner.map(([x, y]) => v(x, y, d, 0, 0, 1));
  for (const t of T.ShapeUtils.triangulateShape(
    inner.map(([x, y]) => new T.Vector2(x, y)),
    [],
  ))
    idx.push(face[t[0]], face[t[1]], face[t[2]]);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n,
      [nx, ny] = side[i],
      l = Math.hypot(outline[j][0] - outline[i][0], outline[j][1] - outline[i][1]),
      // (on its edge the painting runs along it and through it, or it would be one line of it drawn out)
      a = v(...outline[i], 0, nx, ny, 0, 0, 0),
      c = v(...outline[j], 0, nx, ny, 0, l, 0),
      e = v(...outline[i], d - b, nx, ny, 0, 0, d),
      f = v(...outline[j], d - b, nx, ny, 0, l, d);
    idx.push(a, c, f, a, f, e, e, f, face[j], e, face[j], face[i]);
  }
  return shape(pos, nor, uv, idx);
};
// A skin laid over points: `at(u, v, i, j)` gives [x, y, z, u and v in the painting (metres), how light, its colour] for each of nu + 1 across by
// nv + 1 along, u and v from 0 to 1. It faces the way that has v to the left of u. Points that lie on one another share the way they face, so a
// round thing has no seam. `inside`: it has another side to it, that much darker.
export const skin = (nu, nv, at, { inside = 0, per = 0.4 } = {}) => {
  const pos = [],
    uv = [],
    col = [],
    dye = [],
    idx = [],
    m = nu + 1;
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const [x, y, z, a, b, k = 1, c] = at(i / nu, j / nv, i, j);
      pos.push(x, y, z);
      uv.push(a / per, b / per);
      col.push(k, 0, 0);
      if (c) dye.push(c.r, c.g, c.b);
      if (i < nu && j < nv) {
        const p = j * m + i;
        idx.push(p, p + 1, p + 1 + m, p, p + 1 + m, p + m);
      }
    }
  const at1 = new Map(),
    n = pos.length / 3,
    same = [];
  for (let i = 0; i < n; i++) {
    const key = [0, 1, 2].map((e) => Math.round(pos[i * 3 + e] * 5000)).join();
    if (!at1.has(key)) at1.set(key, []);
    at1.get(key).push(i);
    same.push(at1.get(key)[0]);
  }
  // (where points lie on one another, at a tip or where a colour ends, there is nothing between them to draw)
  let kept = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]];
    if (same[a] === same[b] || same[b] === same[c] || same[c] === same[a]) continue;
    idx[kept++] = a;
    idx[kept++] = b;
    idx[kept++] = c;
  }
  idx.length = kept;
  const g = shape(
    pos,
    pos.map(() => 0),
    uv,
    idx,
  );
  g.computeVertexNormals();
  const N = g.attributes.normal;
  for (const l of at1.values()) {
    if (l.length < 2) continue;
    let x = 0,
      y = 0,
      z = 0;
    for (const i of l) {
      x += N.getX(i);
      y += N.getY(i);
      z += N.getZ(i);
    }
    const d = Math.hypot(x, y, z) || 1;
    for (const i of l) N.setXYZ(i, x / d, y / d, z / d);
  }
  const both = (a, w, f = (e) => e) => new T.Float32BufferAttribute(inside ? [...a, ...Array.from(a, f)] : a, w);
  if (inside) {
    const q = idx.length;
    for (let i = 0; i < q; i += 3) idx.push(idx[i] + n, idx[i + 2] + n, idx[i + 1] + n);
    g.setAttribute('position', both(pos, 3));
    g.setAttribute(
      'normal',
      both(Array.from(N.array), 3, (e) => -e),
    );
    g.setAttribute('uv', both(uv, 2));
    g.setIndex(idx);
  }
  g.setAttribute(
    'color',
    both(col, 3, (e) => e * inside),
  );
  if (dye.length) g.setAttribute('dye', both(dye, 3));
  return g;
};
// the head of a forged nail: a few hammered flats. It stands on z = 0, facing z.
const nails = {}; // (there are hundreds of a size)
export const nail = (r = 0.02, h = r * 0.6, n = 6) => {
  const key = [r, h, n].join();
  if (nails[key]) return nails[key];
  const g = new T.ConeGeometry(r, h, n, 1, true).toNonIndexed();
  g.rotateX(PI / 2);
  g.translate(0, 0, h / 2);
  g.computeVertexNormals();
  return (nails[key] = g);
};
// a round bar bent into a ring (its middle at 0, lying in x, y), or, with `long`, into the link of a chain
export const ring = (r, bar, { n = 14, m = 6, long = 0 } = {}) => {
  const g = new T.TorusGeometry(r, bar, m, n),
    p = g.attributes.position;
  if (long) for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.sign(Math.round(p.getY(i) * 1e4)) * long);
  return g;
};
// round a middle line: [radius, height] from the foot up
export const turned = (rows, n = 12) =>
  new T.LatheGeometry(
    rows.map(([r, y]) => new T.Vector2(r, y)),
    n,
  );
// a pole from one place to another, thicker at one end or the other; `caps: false`: its ends are in something
export const pole = (a, b, r0, r1 = r0, n = 8, caps = true) => {
  const g = new T.CylinderGeometry(r1, r0, a.distanceTo(b), n, 1, !caps),
    uv = g.attributes.uv,
    l = a.distanceTo(b);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * r0 * 2 * PI) / GRAIN[0], (uv.getY(i) * l) / GRAIN[1]);
  g.applyMatrix4(
    new T.Matrix4().compose(
      a.clone().lerp(b, 0.5),
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()),
      new T.Vector3(1, 1, 1),
    ),
  );
  return g;
};

// part of a moulded ring standing in x, y: [radius, how far toward us] round its section, from `a` (at the top, going toward his right) on
// through `l`; its two ends are closed. With no `a` it is a whole ring
export const arc = (rows, a = 0, l = PI * 2, n = 20) => {
  const pos = [],
    nor = [],
    uv = [],
    idx = [],
    m = rows.length;
  for (let j = 0; j < m - 1; j++) {
    const [r0, z0] = rows[j],
      [r1, z1] = rows[j + 1],
      k = Math.hypot(r1 - r0, z1 - z0) || 1,
      nr = -(z1 - z0) / k,
      nz = (r1 - r0) / k,
      s = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const t = a + (l * i) / n,
        x = Math.sin(t),
        y = Math.cos(t);
      for (const [r, z] of [rows[j], rows[j + 1]]) {
        pos.push(x * r, y * r, z);
        nor.push(x * nr, y * nr, nz);
        uv.push(t * r, r + z);
      }
      if (i < n) {
        const p = s + i * 2;
        idx.push(p, p + 3, p + 1, p, p + 2, p + 3);
      }
    }
  }
  if (l < PI * 2 - 0.01)
    for (const e of [0, 1]) {
      const t = a + l * e,
        x = Math.sin(t),
        y = Math.cos(t),
        s = pos.length / 3,
        d = e ? 1 : -1;
      for (const [r, z] of rows) {
        pos.push(x * r, y * r, z);
        nor.push(y * d, -x * d, 0);
        uv.push(r, z);
      }
      for (const f of T.ShapeUtils.triangulateShape(
        rows.map(([r, z]) => new T.Vector2(r, z)),
        [],
      ))
        idx.push(...(e ? [s + f[0], s + f[1], s + f[2]] : [s + f[0], s + f[2], s + f[1]]));
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
};

// ---- putting it together
// `work()` is a bench. `put(stuff, shape, { at, turn, size, tint, paint })` lays a piece on it: where, turned how (three angles), how big, of
// what colour (hex), and `paint(p, c, n)`, which may change the colour `c` at a point `p` that faces `n`. `within(matrix, fn)` lays all
// that `fn` puts down in a place of its own. `done(group, o)` makes the shapes: one for each stuff, given back by its name.
//
// A shadow is drawn from every triangle that casts it, and at the size a shadow has on the ground a cask is a drum and a crate a box. So
// `shade(list, fn)`: what `fn` lays down is in the picture only, and `list` ([stuff, shape, { at, turn, size }], as few triangles as will do) is
// in the shadow only; `seen(fn)`: in the picture only, and nothing for its shadow (what is small, or lies flat on something). `simply(shapeOf, fn)`
// makes a thing with a plain shadow of its own: `shapeOf` is given what `fn` is given, and gives back such a list (null: as it is drawn).
// (A shadow is made by the sides turned from the sun: a sheet in such a list faces away from it, or is a thin box.)
// They are one shape all the same, in three parts: what is only seen, what is both, what only casts. `Laid` draws the parts that are asked for.
export class Laid extends T.Mesh {
  onBeforeShadow() {
    const p = this.geometry.userData.parts;
    if (p) this.geometry.setDrawRange(p[0], p[1] + p[2]);
  }
  onAfterShadow() {
    const p = this.geometry.userData.parts;
    if (p) this.geometry.setDrawRange(0, p[0] + p[1]);
  }
}
const inParts = (g, parts) => {
  g.userData = { parts };
  g.setDrawRange(0, parts[0] + parts[1]);
  return g;
};
export const simply =
  (shapeOf, fn) =>
  (W, ...a) => {
    const list = shapeOf(...a);
    if (list) W.shade(list, () => fn(W, ...a));
    else fn(W, ...a);
    return W;
  };
const E = new T.Euler(),
  Qt = new T.Quaternion(),
  M4 = new T.Matrix4(),
  P3 = new T.Vector3(),
  D3 = new T.Vector3(),
  C3 = new T.Color(),
  Tint = new T.Color(),
  N3 = new T.Matrix3();
export const work = () => {
  const lots = new Map(),
    stack = [new T.Matrix4()];
  let part = 1; // (which part what is laid down now belongs to: 0 seen only, 1 both, 2 casts only)
  const W = {
    seen(fn) {
      const was = part;
      part = 0;
      fn(W);
      part = was;
      return W;
    },
    shade(list, fn) {
      if (part === 1) {
        part = 2;
        for (const l of list) W.put(...l);
        part = 1;
      }
      return W.seen(fn);
    },
    put(stuff, geo, { at = [0, 0, 0], turn, size = 1, tint = 0xffffff, paint } = {}) {
      M4.compose(
        P3.set(...at),
        turn ? Qt.setFromEuler(E.set(...turn)) : Qt.identity(),
        Array.isArray(size) ? D3.set(...size) : D3.setScalar(size),
      ).premultiply(stack[stack.length - 1]);
      N3.getNormalMatrix(M4);
      const { position: p, normal: nm, uv, color: own, dye } = geo.attributes, // (some shapes bring a shade of their own: a flute is dark at its bottom; and some their colours, `dye`: striped cloth)
        n = p.count,
        pos = new Float32Array(n * 3),
        nor = new Float32Array(n * 3),
        col = new Float32Array(n * 3),
        // (a mirrored piece is inside out until it is turned)
        [a, b] = M4.determinant() < 0 ? [1, 0] : [0, 1],
        m = geo.index ? geo.index.count : n,
        idx = new Uint32Array(m);
      for (let i = 0; i < m; i += 3) {
        idx[i + a] = geo.index ? geo.index.array[i] : i;
        idx[i + b] = geo.index ? geo.index.array[i + 1] : i + 1;
        idx[i + 2] = geo.index ? geo.index.array[i + 2] : i + 2;
      }
      Tint.setHex(tint);
      for (let i = 0; i < n; i++) {
        P3.fromBufferAttribute(p, i)
          .applyMatrix4(M4)
          .toArray(pos, i * 3);
        D3.fromBufferAttribute(nm, i)
          .applyNormalMatrix(N3)
          .toArray(nor, i * 3);
        if (dye) C3.fromBufferAttribute(dye, i);
        else C3.copy(Tint);
        if (own) C3.multiplyScalar(own.getX(i));
        if (paint) paint(P3, C3, D3);
        C3.toArray(col, i * 3);
      }
      if (!lots.has(stuff)) lots.set(stuff, []);
      lots.get(stuff).push({ position: pos, normal: nor, uv: uv.array.slice(0, n * 2), color: col, idx, part });
      return W;
    },
    within(m, fn) {
      stack.push(new T.Matrix4().multiplyMatrices(stack[stack.length - 1], m));
      fn(W);
      stack.pop();
      return W;
    },
    at(x, y, z, ry, fn, rx = 0, rz = 0) {
      return W.within(
        new T.Matrix4().compose(
          new T.Vector3(x, y, z),
          new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
          new T.Vector3(1, 1, 1),
        ),
        fn,
      );
    },
    shapes() {
      const out = {};
      for (const [k, list] of lots) {
        const g = (out[k] = new T.BufferGeometry()),
          n = list.reduce((s, l) => s + l.position.length / 3, 0);
        for (const [name, size] of [
          ['position', 3],
          ['normal', 3],
          ['uv', 2],
          ['color', 3],
        ]) {
          const all = new Float32Array(n * size);
          let o = 0;
          for (const l of list) {
            all.set(l[name], o);
            o += l[name].length;
          }
          g.setAttribute(name, new T.BufferAttribute(all, size));
        }
        const idx = new (n > 65535 ? Uint32Array : Uint16Array)(list.reduce((s, l) => s + l.idx.length, 0));
        const parts = [0, 0, 0];
        let o = 0;
        for (const p of [0, 1, 2]) {
          let from = 0;
          for (const l of list) {
            if (l.part === p) {
              for (let i = 0; i < l.idx.length; i++) idx[o + i] = l.idx[i] + from;
              o += l.idx.length;
              parts[p] += l.idx.length;
            }
            from += l.position.length / 3;
          }
        }
        g.setIndex(new T.BufferAttribute(idx, 1));
        if (parts[0] || parts[2]) inParts(g, parts);
      }
      return out;
    },
    done(to, { cast = true, receive = true, stuffs = {} } = {}) {
      const out = {};
      for (const [k, g] of Object.entries(W.shapes())) {
        const m = new Laid(g, stuffs[k] || STUFF[k]()),
          p = g.userData.parts;
        m.castShadow = cast && (k !== 'iron' || !!stuffs.iron) && (!p || p[1] + p[2] > 0); // (nails and straps lie on wood, and it is the wood's shadow one sees)
        m.receiveShadow = receive;
        if (to) to.add(m);
        out[k] = m;
      }
      lots.clear();
      return out;
    },
  };
  return W;
};
// ---- what never moves, made one. Everything directly in `group` that is a plain shape is joined with the others of its stuff that stand
// near it (`cell` metres), but for what is in `keep` or what `mine` says no to. A place of six hundred pieces is sixty things to draw.
export const settle = (group, { cell = 16, keep = [], mine = () => true } = {}) => {
  const kept = new Set(keep),
    lots = new Map(),
    c = new T.Vector3();
  for (const m of [...group.children]) {
    if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || m.children.length || !m.visible || m.renderOrder) continue;
    if (
      Array.isArray(m.material) ||
      m.material.transparent ||
      kept.has(m) ||
      !m.layers.test(new T.Layers()) ||
      !mine(m)
    )
      continue;
    const g = m.geometry;
    if (g.morphAttributes.position || (g.drawRange.count !== Infinity && !g.userData.parts)) continue;
    m.updateMatrix();
    if (!g.boundingSphere) g.computeBoundingSphere();
    c.copy(g.boundingSphere.center).applyMatrix4(m.matrix);
    const key = [
      m.material.uuid,
      m.castShadow,
      m.receiveShadow,
      m.frustumCulled,
      Object.keys(g.attributes).sort(),
      Math.round(c.x / cell),
      Math.round(c.z / cell),
    ].join();
    if (!lots.has(key)) lots.set(key, []);
    lots.get(key).push(m);
  }
  let n = 0;
  for (const list of lots.values()) {
    if (list.length < 2) continue;
    const parts = list.map((m) => {
      const g = m.geometry.clone();
      if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
      g.applyMatrix4(m.matrix);
      if (m.matrix.determinant() < 0) {
        const i = g.index.array;
        for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]];
      }
      return g;
    });
    const one = mergeGeometries(parts);
    if (!one) continue;
    if (parts.some((g) => g.userData.parts)) {
      // (each has its three parts: all that is only seen comes first again, and so on)
      const all = one.index.array.slice(),
        now = [0, 0, 0],
        of = parts.map((g) => g.userData.parts || [0, g.index.count, 0]);
      let to = 0;
      for (const p of [0, 1, 2]) {
        let from = 0;
        for (const n of of) {
          const a = from + (p > 0 ? n[0] : 0) + (p > 1 ? n[1] : 0);
          one.index.array.set(all.subarray(a, a + n[p]), to);
          to += n[p];
          now[p] += n[p];
          from += n[0] + n[1] + n[2];
        }
      }
      inParts(one, now);
    }
    const o = new Laid(one, list[0].material);
    o.castShadow = list[0].castShadow;
    o.receiveShadow = list[0].receiveShadow;
    o.frustumCulled = list[0].frustumCulled;
    for (const m of list) group.remove(m);
    group.add(o);
    n += list.length - 1;
  }
  return n;
};
// ---- and in less room. Which way a point faces fits in a byte a number (in two, on land: a dune is smooth, and one would see the steps), and
// its colour in two: a third less for a phone to hold, and nothing one can see. For everything under `root` that was laid on a bench or
// settled, and whatever else has points by the thousand, once it is all built. (A shape packed can still be drawn, moved and hidden, but no
// longer merged with one that is not.) The colour stays three numbers: with a fourth, three.js takes it for a thing one sees through, and
// loads another shader; and what is brighter than white (the crystals the door of glass shines on) keeps its colour as it is.
export const pack = (root) => {
  const done = new Set();
  root.traverse((o) => {
    const g = o.geometry;
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || done.has(g)) return;
    done.add(g);
    const { position, normal: n, color: c } = g.attributes,
      laid = o instanceof Laid;
    if (!laid && position.count < 3000) return;
    const small = (a, To, most) => {
      const to = new To(a.count * 4);
      for (let i = 0; i < a.count; i++)
        for (let k = 0; k < 3; k++) to[i * 4 + k] = Math.round(a.array[i * 3 + k] * most);
      return to;
    };
    const plain = (a) => a?.isBufferAttribute && a.array instanceof Float32Array && a.itemSize === 3;
    if (plain(n)) {
      g.setAttribute(
        'normal',
        new T.BufferAttribute(laid ? small(n, Int8Array, 127) : small(n, Int16Array, 32767), 4, true),
      );
    }
    if (plain(c) && c.array.every((v) => v <= 1)) {
      const b = new T.InterleavedBuffer(small(c, Uint16Array, 65535), 4);
      g.setAttribute('color', new T.InterleavedBufferAttribute(b, 3, 0, true));
    }
  });
};
