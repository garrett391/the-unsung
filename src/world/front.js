import * as T from 'three';
import { G } from '../core/game.js';
import { PI, clamp, lerp, rng } from '../core/util.js';
import { toon, TEX, canvasTex, speck } from '../gfx/materials.js';
import { FX } from '../gfx/fx.js';
import { DECAL, decals } from '../gfx/decals.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { bakeGear, bakeSleeper } from '../actors/rig.js';
import { LOOKS, face } from '../actors/data.js';
import { nail, plank, pole, turned as lathe, work } from './craft.js';
import {
  billet,
  bucket,
  cask,
  chest,
  cobble,
  hearth,
  jar as clayJar,
  pot,
  sack as fullSack,
  trough,
  well,
  pool,
} from './wares.js';

// The frontier beyond the last wells (owner, Nov 2026: not another walled box with one way in, but open,
// varied country). A fifth site, far from the others. Coordinates here are local: x east, z north, from FRONT.
//   south   the well picket, in a hollow with palms
//   then    a stony pan, and a rise across it with a rock shelf on its east end that looks out over lower ground
//   then    down into a dry riverbed that winds north-west and back, between rock banks, with a pocket off its west side
//   north   a basin under a butte, and on the butte the beacon tower
// What can be walked on is a run of overlapping circles (FAREA), so its edge is never a straight line; the edge itself is
// made by the land: dune faces, rock, the riverbed's banks. The ground has real height (`height`), which every figure,
// shadow, stain and particle stands on (Char.animate, fx.js, level.lay). Slopes inside the circles are gentle: there is
// no foot placement, so a steep one would show.
export const FRONT = { x: 260, z: -160 };
const sm = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const gauss = (x, z, cx, cz, s) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * s * s));

// The riverbed's line, and circles strung along it.
const WADI = [
  [5, -8],
  [-2, -2],
  [-9, 4],
  [-15, 12],
  [-16, 20],
  [-12, 27],
  [-4, 32],
];
const WLEN = WADI.reduce((l, p, i) => (i ? l + Math.hypot(p[0] - WADI[i - 1][0], p[1] - WADI[i - 1][1]) : 0), 0);
const along = (line, s) => {
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= l || i === line.length - 1) return [lerp(a[0], b[0], s / l), lerp(a[1], b[1], s / l)];
    s -= l;
  }
  return line[0];
};
const nearLine = (line, x, z) => {
  let bd = 1e9,
    bs = 0,
    acc = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i],
      dx = b[0] - a[0],
      dz = b[1] - a[1],
      l2 = dx * dx + dz * dz,
      t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1),
      d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t),
      l = Math.sqrt(l2);
    if (d < bd) {
      bd = d;
      bs = acc + t * l;
    }
    acc += l;
  }
  return [bd, bs];
};
// [x, z, r], local. Neighbours overlap by well over the widest walker (see confine in level.js).
// the well, the pan, the rise, the shelf on its east end, and the slope down east of that to the low ground
const DISCS = [
  [0, -44, 12],
  [3, -30, 10],
  [8, -17, 10],
  [22, -20, 9],
  [35, -14, 8],
  [47, -10, 9],
];
for (let s = 0; s <= WLEN + 0.1; s += 5.5) DISCS.push([...along(WADI, Math.min(s, WLEN)), 6.3]); // the riverbed
DISCS.push([-25, 10, 7]); // a pocket off its west bank
DISCS.push([-3, 35, 10], [10, 39, 13], [8, 55, 10], [9, 68, 9], [27, 35, 9], [40, 37, 9]); // the basin, and the two ways into it off the dunes: north and east
DISCS.push([16, -44, 8.5], [-15, -40, 8.5]); // the picket's lines either side of the well's hollow: the men's tents east, the sergeant's tent and the cook's hearth west

// Finding the way: which circle leads to which. A walker whose straight line to its target leaves the walkable ground
// (the riverbed bends) heads for the overlap with the next circle on the shortest chain of them instead.
// (Any open site is built this way: `openArea` turns its circles, local to `at`, into the walkable area, the distance
// outside it, and the router.)
export function openArea(discs, at) {
  const area = discs.map(([x, z, r]) => ({ x: at.x + x, z: at.z + z, r }));
  const outside = (x, z) => {
    let e = 1e9;
    for (const d of discs) e = Math.min(e, Math.hypot(x - d[0], z - d[1]) - d[2]);
    return e;
  }; // metres outside the walkable ground (negative inside it)
  const n = discs.length,
    adj = discs.map((a, i) => discs.map((b, j) => i !== j && a[2] + b[2] - Math.hypot(a[0] - b[0], a[1] - b[1]) > 2.2));
  const next = discs.map((_, to) => {
    const nx = new Int16Array(n).fill(-1),
      q = [to];
    nx[to] = to;
    while (q.length) {
      const c = q.shift();
      for (let k = 0; k < n; k++)
        if (adj[c][k] && nx[k] < 0) {
          nx[k] = c;
          q.push(k);
        }
    }
    return nx;
  }); // next[to][from] = the next circle on the way
  const discOf = (x, z) => {
    let b = -1,
      bm = -1e9;
    discs.forEach((d, i) => {
      const m = d[2] - Math.hypot(x - d[0], z - d[1]);
      if (m > bm) {
        bm = m;
        b = i;
      }
    });
    return b;
  };
  const route = (p, t) => {
    const px = p.x - at.x,
      pz = p.z - at.z,
      tx = t.x - at.x,
      tz = t.z - at.z,
      l = Math.hypot(tx - px, tz - pz),
      k0 = Math.ceil(l / 1.5);
    let clear = true;
    for (let k = 1; k < k0 && clear; k++) if (outside(lerp(px, tx, k / k0), lerp(pz, tz, k / k0)) > -0.5) clear = false;
    if (clear) return null;
    const a = discOf(px, pz),
      b = discOf(tx, tz);
    if (a === b) return null;
    const c = next[b][a];
    if (c < 0 || c === a) return null;
    const A = discs[a],
      C = discs[c],
      d = Math.hypot(C[0] - A[0], C[1] - A[1]),
      u = (d + A[2] - C[2]) / 2 / d;
    let gx = lerp(A[0], C[0], u),
      gz = lerp(A[1], C[1], u); // the middle of the overlap of the two
    if (Math.hypot(gx - px, gz - pz) < 1.6) {
      gx = C[0];
      gz = C[1];
    } // there already: on into the next one
    return [gx + at.x, gz + at.z];
  };
  return { area, outside, route };
}
const OPEN = openArea(DISCS, FRONT),
  outside = OPEN.outside;
export const FAREA = OPEN.area,
  frontRoute = OPEN.route;

// The lie of the land.
const RA = -0.18,
  RNX = -Math.sin(RA),
  RNZ = Math.cos(RA); // the rise runs a little north of east
const BEACON = [28, 53];
function land(x, z) {
  let h =
    0.3 * Math.sin(x * 0.11 + 0.7) * Math.cos(z * 0.09 - 0.4) +
    0.14 * Math.sin(x * 0.27 + z * 0.21 + 1.1) +
    0.06 * Math.sin(x * 0.6 - z * 0.45);
  const dr = (x - 8) * RNX + (z + 17) * RNZ,
    al = (x - 8) * RNZ - (z + 17) * RNX;
  h +=
    2.5 *
    (0.78 + 0.22 * Math.sin(al * 0.09 + 0.5)) *
    Math.exp(-(dr * dr) / (2 * 6.8 * 6.8)) *
    (1 - sm(36, 56, al)) *
    sm(-46, -26, al); // the rise
  const [wd, ws] = nearLine(WADI, x, z);
  h -= 2.3 * sm(0, 13, ws) * (1 - 0.55 * sm(WLEN - 9, WLEN, ws)) * (1 - sm(4.2, 8.4, wd)); // the riverbed, cut in gradually from its south end and opening out at the north
  h -= 0.7 * gauss(x, z, 0, -44, 9) + 1.0 * gauss(x, z, 8, 39, 13) + 3.2 * gauss(x, z, 54, -12, 18); // the well's hollow, the basin, the low ground to the east
  h += 1.3 * gauss(x, z, BEACON[0], BEACON[1], 8);
  const e = outside(x, z),
    s = 0.5 + 0.5 * Math.sin(x * 0.05 + 1.0) * Math.cos(z * 0.045 + 0.3),
    open = 1 - 0.85 * gauss(x, z, 48, -14, 20);
  h += sm(-1.5, 7, e) * (1.4 + 4.6 * s) * open; // the edge of the walkable ground: a bank, a dune face
  h +=
    sm(8, 45, e) *
    (2.6 * Math.sin(x * 0.045 + z * 0.02) + 2.0 * Math.sin(z * 0.06 - x * 0.03) + 0.8 * Math.sin(x * 0.13) + 1.5); // and dunes beyond
  return h;
}

// ---- shared by every open site (the frontier, the wash)
// The ground: one sheet, fine where he walks and coarse far off (the grid's lines crowd toward the middle). `colour(x, z, slope, c)`
// sets each vertex's colour in `c`. Returns the height at a local point: exactly the sheet's own surface (each cell is two
// triangles, split along the same diagonal as the mesh), so feet meet it. `o.c` = [x, z] moves the fine middle of the grid
// off the site's origin (a site whose walkable ground runs a long way to one side of it); `o.n` sets how many cells across.
export function openSheet(g, land, colour, o = {}) {
  const N = o.n || 190,
    [cx, cz] = o.c || [0, 0],
    warp = (u) => 92 * u + 178 * u ** 7,
    xs = new Float32Array(N + 1);
  for (let i = 0; i <= N; i++) xs[i] = warp((i / N) * 2 - 1);
  const H = new Float32Array((N + 1) * (N + 1));
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = land(cx + xs[i], cz + xs[j]);
  const cell = (v) => {
    let a = 0,
      b = N;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (xs[m] <= v) a = m;
      else b = m;
    }
    return a;
  };
  const hl = (x, z) => {
    x = clamp(x - cx, xs[0], xs[N] - 1e-3);
    z = clamp(z - cz, xs[0], xs[N] - 1e-3);
    const i = cell(x),
      j = cell(z),
      u = (x - xs[i]) / (xs[i + 1] - xs[i]),
      v = (z - xs[j]) / (xs[j + 1] - xs[j]),
      k = j * (N + 1) + i;
    const a = H[k],
      b = H[k + 1],
      c = H[k + N + 1],
      d = H[k + N + 2];
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  };
  const pos = new Float32Array((N + 1) * (N + 1) * 3),
    uv = new Float32Array((N + 1) * (N + 1) * 2),
    col = new Float32Array((N + 1) * (N + 1) * 3),
    idx = [],
    c = new T.Color();
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      const k = j * (N + 1) + i,
        x = cx + xs[i],
        z = cz + xs[j],
        h = H[k];
      pos[k * 3] = x;
      pos[k * 3 + 1] = h;
      pos[k * 3 + 2] = z;
      uv[k * 2] = x / 7;
      uv[k * 2 + 1] = z / 7;
      colour(x, z, Math.hypot(land(x + 0.5, z) - land(x - 0.5, z), land(x, z + 0.5) - land(x, z - 0.5)), c);
      col[k * 3] = c.r;
      col[k * 3 + 1] = c.g;
      col[k * 3 + 2] = c.b;
      if (i < N && j < N) idx.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2);
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const tx = TEX.sand.clone();
  tx.repeat.set(1, 1);
  tx.needsUpdate = true;
  const mat = toon(0xffffff, { map: tx, vertexColors: true }),
    ramp = new T.DataTexture(new Uint8Array([64, 92, 124, 156, 188, 216, 238, 255]), 8, 1, T.RedFormat);
  ramp.minFilter = ramp.magFilter = T.LinearFilter;
  ramp.needsUpdate = true;
  mat.gradientMap = ramp; // a soft ramp: on broad smooth slopes the four hard toon bands showed as polygons the size of the grid
  g.userData.sand = mat; // (for what is heaped up of it)
  const m = new T.Mesh(geo, mat);
  m.receiveShadow = true;
  g.add(m);
  hl.mesh = m; // (the sheet itself, for a stage that lays something in the ground's own look over it)
  return hl;
}
// Rock. Smooth, weathered lumps (a ball pushed about by a few octaves of noise), bedded like the mesas: four shapes,
// drawn many times over (made once, for every open site). Sand lies on their tops.
let ROCKKIT = null;
const hash = (x, y, z) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
const vnoise = (x, y, z) => {
  const X = Math.floor(x),
    Y = Math.floor(y),
    Z = Math.floor(z),
    fx = x - X,
    fy = y - Y,
    fz = z - Z,
    u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy),
    w = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t;
  return (
    L(
      L(L(hash(X, Y, Z), hash(X + 1, Y, Z), u), L(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), u), v),
      L(L(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), u), L(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), u), v),
      w,
    ) *
      2 -
    1
  );
};
function rockKit() {
  if (ROCKKIT) return ROCKKIT;
  const rockTex = canvasTex(256, (c, n) => {
    const r = rng(88);
    speck(c, n, [186, 138, 100], 16, r);
    for (let y = 0; y < n;) {
      const h = 6 + r() * 22;
      c.fillStyle = ['rgba(140,84,56,.5)', 'rgba(224,182,134,.45)', 'rgba(116,72,52,.4)', 'rgba(206,150,100,.4)'][
        (r() * 4) | 0
      ];
      c.fillRect(0, y, n, h);
      c.fillStyle = 'rgba(60,36,26,.32)';
      c.fillRect(0, y + h - 1.5, n, 1.5);
      y += h;
    }
    for (let k = 0; k < 12; k++) {
      let x = r() * n,
        y = r() * n;
      c.strokeStyle = `rgba(62,38,28,${0.08 + r() * 0.12})`;
      c.lineWidth = 0.8 + r() * 1.2;
      c.beginPath();
      c.moveTo(x, y);
      for (let m = 0; m < 5; m++) {
        x += (r() - 0.5) * 8;
        y += 8 + r() * 20;
        c.lineTo(x, y);
      }
      c.stroke();
    }
    for (let i = 0; i < 40; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(70,44,34,.14)' : 'rgba(236,206,160,.12)';
      c.beginPath();
      c.arc(r() * n, r() * n, 6 + r() * 24, 0, 7);
      c.fill();
    }
  });
  const rockGeo = (seed, slab, fine = 4) => {
    let geo = new T.IcosahedronGeometry(1, fine);
    geo.deleteAttribute('normal');
    geo.deleteAttribute('uv');
    geo = mergeVertices(geo, 1e-4);
    const p = geo.attributes.position,
      uv = new Float32Array(p.count * 2),
      col = new Float32Array(p.count * 3),
      o = seed * 17.3;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const d =
        1 +
        0.3 * vnoise(x * 1.3 + o, y * 1.3, z * 1.3) +
        0.14 * vnoise(x * 2.9, y * 2.9 + o, z * 2.9) +
        0.05 * vnoise(x * 6.5, y * 6.5, z * 6.5 + o);
      x *= d;
      z *= d;
      y = y * d * (slab ? 0.5 : 0.82);
      if (slab) {
        const t = Math.round(y * 5) / 5;
        y = lerp(y, t, 0.6);
      } // a slab: lower, and stepped along its beds
      if (y < -0.25) y = -0.25 + (y + 0.25) * 0.2;
      p.setXYZ(i, x, y + 0.25, z);
      uv[i * 2] = (x + z) * 0.3 + seed;
      uv[i * 2 + 1] = y * 0.42 + seed * 0.37;
    }
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    const nm = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i),
        top = sm(0.72, 0.95, nm.getY(i)) * sm(0.2, 0.6, y),
        foot = 0.62 + 0.38 * sm(0.0, 0.35, y); // sand on what faces the sky; darker where it meets the ground
      col[i * 3] = lerp(foot, 1.16, top);
      col[i * 3 + 1] = lerp(foot, 1.02, top * 0.9);
      col[i * 3 + 2] = lerp(foot * 0.98, 0.78, top);
    }
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    return geo;
  };
  // (a loose stone: a small piece of the same, its faces flat)
  const chipped = (geo) => {
    const g = geo.toNonIndexed();
    g.computeVertexNormals();
    return g;
  };
  ROCKKIT = {
    mRock: toon(0xffffff, { map: rockTex, vertexColors: true }),
    ROCKS: [rockGeo(1), rockGeo(2), rockGeo(3, true), rockGeo(4, true)],
    STONE: chipped(rockGeo(6, false, 1)),
    PEBBLE: chipped(rockGeo(9, false, 0)),
  };
  return ROCKKIT;
}
// A site's rocks: rock(x, z, r, o) puts one of half-width r at a local point, sunk a little into the ground (o.solid makes it
// something to walk round, through `block`; o.kind picks the shape, o.sy its height; o.bed sinks it to the lowest ground under
// its rim, so one on a steep dune face is buried on the uphill side instead of standing out from the slope; o.hide draws nothing but still
// takes its random numbers, so the rocks after it stay where they were; o.shade false keeps it from
// casting a shadow: the sand casts none, so under a low sun a rock high on a dune throws a dark blob through the dune onto the ground below); rock.done() draws them all.
export function rockSet(g, hl, q, block) {
  const { mRock, ROCKS, STONE, PEBBLE } = rockKit(),
    rockAt = ROCKS.map(() => []),
    flatAt = ROCKS.map(() => []),
    Q = (a, b) => a + q() * (b - a);
  const M4 = new T.Matrix4(),
    qt = new T.Quaternion(),
    eu = new T.Euler(),
    sv = new T.Vector3(1, 1, 1),
    pv = new T.Vector3();
  const rock = (x, z, r, o = {}) => {
    const k = o.kind == null ? (q() * 4) | 0 : o.kind,
      sy = o.sy || Q(0.75, 1.25);
    let y = hl(x, z);
    if (o.bed)
      for (let a = 0; a < 6.28; a += PI / 4) y = Math.min(y, hl(x + Math.sin(a) * r * 0.9, z + Math.cos(a) * r * 0.9));
    pv.set(x, y - r * 0.12, z);
    qt.setFromEuler(eu.set(Q(-0.12, 0.12), Q(0, 6.3), Q(-0.12, 0.12)));
    sv.set(r * Q(0.85, 1.2), r * sy, r * Q(0.85, 1.2));
    if (o.hide) return;
    (o.shade === false ? flatAt : rockAt)[k].push(M4.compose(pv, qt, sv).clone());
    if (o.solid) block(x, z, r * 0.92);
  };
  rock.done = () =>
    ROCKS.forEach((geo, k) => {
      for (const [list, cast] of [
        [rockAt[k], true],
        [flatAt[k], false],
      ]) {
        if (!list.length) continue;
        const im = new T.InstancedMesh(geo, mRock, list.length);
        list.forEach((m, i) => im.setMatrixAt(i, m));
        im.castShadow = cast;
        im.receiveShadow = true;
        im.frustumCulled = false;
        g.add(im);
      }
    });
  // loose stones, a matrix for each: small pieces of the same rock. The smallest have a quarter of the faces. `set(i, m)` moves one afterwards
  rock.stones = (list) => {
    const small = list.map((m) => m.getMaxScaleOnAxis() < 0.13),
      im = [false, true].map((k) => {
        const n = small.filter((e) => e === k).length,
          x = new T.InstancedMesh(k ? PEBBLE : STONE, mRock, n);
        x.receiveShadow = true;
        if (n) g.add(x);
        return x;
      }),
      n = [0, 0],
      at = small.map((k) => [im[+k], n[+k]++]),
      set = (i, m) => {
        at[i][0].setMatrixAt(at[i][1], m);
        at[i][0].instanceMatrix.needsUpdate = true;
      };
    list.forEach((m, i) => set(i, m));
    return { set };
  };
  // stones somebody has laid (a grave's), all in one mesh: a matrix for each, and `flat` for a slab of it and not a lump
  rock.laid = (list) => {
    const m = new T.Mesh(
      mergeGeometries(
        list.map(([mat, flat], i) => (flat ? ROCKS[2 + (i % 2)].toNonIndexed() : STONE.clone()).applyMatrix4(mat)),
      ),
      mRock,
    );
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  return rock;
}

// Who is asleep in a camp at night (actors/bed.js), each laid on the ground where he is, as it goes up and down under him. They are made the
// first time they are shown, behind that chapter's black screen, and kept. `list`: [x, z, which way he lies, whose look, his bed, and how high
// a floor he is on if it is not the ground]; `on(x, z)`: the ground. His bed is as big as he is (`size`), and casts no shadow in a
// place that is dark already (`dim`).
export const asleep = (to, on, list) => (show) => {
  to.visible = !!show;
  if (!show || to.children.length) return;
  for (const [x, z, f, look, bed, floor] of list) {
    const b = bakeSleeper(look, bed),
      size = bed.size || 1,
      c = Math.cos(f) * size,
      s = Math.sin(f) * size,
      h = (lx, lz) => floor ?? on(x + lx * c + lz * s, z - lx * s + lz * c),
      y0 = h(0, 0),
      head = h(-0.93, 0) - y0;
    for (const m of b.children) {
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count && on; i++) {
        const lx = p.getX(i),
          y = p.getY(i),
          lz = p.getZ(i),
          k = sm(0.08, 0.2, y) * sm(-0.7, -0.82, lx); // (his head keeps its shape)
        p.setY(i, y + lerp(h(lx, lz) - y0, head, k) / size);
      }
      m.geometry.computeBoundingSphere();
      m.castShadow = !bed.dim;
    }
    b.position.set(x, y0, z);
    b.rotation.y = f;
    b.scale.setScalar(size);
    to.add(b);
  }
};

export function buildFront(scene, kit) {
  const g = new T.Group();
  g.position.set(FRONT.x, 0, FRONT.z);
  scene.add(g);
  const q = rng(5151),
    Q = (a, b) => a + q() * (b - a),
    obs = [],
    banners = [];
  const block = (x, z, r) => obs.push({ x: FRONT.x + x, z: FRONT.z + z, r });
  const V = (x, y, z) => new T.Vector3(x, y, z),
    UP = V(0, 1, 0);

  // ---- the ground
  const SAND = new T.Color(0xffffff),
    GRAVEL = new T.Color(0xb0a696),
    ROCK = new T.Color(0xb98f72),
    DAMP = new T.Color(0x9a9c74),
    PALE = new T.Color(0xfff0d2),
    c2 = new T.Color();
  const tint = (x, z, sl, c) => {
    const [wd, ws] = nearLine(WADI, x, z),
      e = outside(x, z);
    const bed = sm(2, 13, ws) * (1 - sm(3.6, 6.2, wd)),
      blot = 0.5 + 0.5 * Math.sin(x * 0.31 + Math.sin(z * 0.17) * 2) * Math.cos(z * 0.27 - Math.sin(x * 0.13) * 2);
    c.copy(SAND).lerp(PALE, 0.5 * blot * sm(2, 20, e)); // wind-sorted sand on the dunes
    c.lerp(
      c2.copy(GRAVEL).multiplyScalar(0.86 + 0.2 * blot),
      Math.max(bed * 0.9, 0.55 * (1 - blot) * (1 - sm(-2, 6, e))),
    ); // gravel in the riverbed, and stony patches on the pans
    c.lerp(ROCK, clamp((sl - 0.42) * 2.6, 0, 0.8) * (1 - sm(10, 30, e))); // bared rock where a bank is steep
    c.lerp(DAMP, 0.6 * gauss(x, z, 0, -44, 6.5)); // darker and greener round the well
  };
  const hl = openSheet(g, land, tint);
  const height = (wx, wz) => hl(wx - FRONT.x, wz - FRONT.z);

  // ---- rock
  const M4 = new T.Matrix4(),
    qt = new T.Quaternion(),
    eu = new T.Euler(),
    sv = V(1, 1, 1),
    pv = V(0, 0, 0);
  // The caravan's dusk walk is shot from the valley west of the basin's north way, across to the crest of the dune beyond it
  // (local x -16.5, z 52 to 76): the rocks along the edge between were in the way, so none is drawn there. Solid ones are kept.
  const rock0 = rockSet(g, hl, q, block),
    dusk = (x, z, o) => !o.solid && x > -15 && x < -1 && z > 42 && z < 86;
  const rock = (x, z, r, o = {}) => rock0(x, z, r, dusk(x, z, o) ? { ...o, hide: true } : o);
  rock.done = rock0.done;
  // along the edge of the walkable ground: outcrops where the land does not rise much by itself, heavier and nearly unbroken down the riverbed's banks
  for (let i = 0; i < DISCS.length; i++) {
    const [cx, cz, cr] = DISCS[i],
      n = Math.round((cr * 2 * PI) / 2.6);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * PI * 2 + Q(-0.1, 0.1),
        x = cx + Math.sin(a) * (cr + 1.4),
        z = cz + Math.cos(a) * (cr + 1.4);
      if (outside(x, z) < 1.2) continue;
      const s = 0.5 + 0.5 * Math.sin(x * 0.05 + 1.0) * Math.cos(z * 0.045 + 0.3),
        [wd, ws] = nearLine(WADI, x, z),
        bank = wd < 10 && ws > 6 && ws < WLEN - 3;
      if (q() > (bank ? 0.95 : 0.72 - s * 0.6)) continue;
      const r = bank ? Q(1.5, 2.8) : Q(0.7, 2.1);
      rock(x + Q(-0.5, 0.5), z + Q(-0.5, 0.5), r, {
        kind: bank ? ((q() * 2) | 0) + 2 * (q() < 0.6 ? 1 : 0) : undefined,
        sy: bank ? Q(0.9, 1.6) : undefined,
      });
      if (q() < 0.5) rock(x + Math.sin(a) * r * 1.1 + Q(-1, 1), z + Math.cos(a) * r * 1.1 + Q(-1, 1), r * Q(0.4, 0.7));
    }
  }
  // standing in the open, to fight round: on the pan and the rise, in the riverbed, in the basin
  // (each with room to pass on both sides: a rock close to the edge of the walkable ground makes a pocket that a walker steers into and stays in)
  for (const [x, z, r] of [
    [8.5, -27.5, 1.2],
    [0, -25, 0.8],
    [1.5, -16.5, 1.0],
    [12, -15, 1.3],
    [26.5, -24, 1.1],
    [-5.5, 0.5, 0.9],
    [-17.5, 15.5, 1.0],
    [-10, 28.5, 0.8],
    [-27.5, 12.5, 1.2],
    [3.5, 45, 1.4],
    [16, 32, 1.1],
    [-6.5, 39.5, 1.0],
    [12, 57.5, 1.2],
    [30.5, 38.5, 1.3],
  ])
    rock(x, z, r, { solid: true });
  rock(21.5, 47.2, 0.9);
  rock(24.2, 45.6, 0.7); // fallen from the tower, at the foot of its rock
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * PI * 2 + Q(-0.15, 0.15),
      d = Q(7.6, 9.6),
      x = BEACON[0] + Math.sin(a) * d,
      z = BEACON[1] + Math.cos(a) * d;
    if (outside(x, z) < 0.8) continue;
    rock(x, z, Q(1.6, 3.0), { kind: (q() * 4) | 0, sy: Q(0.9, 1.7) });
  } // heaped against the foot of the beacon's rock, so it does not stand on the sand like a drum
  // out on the dunes, half buried
  for (let i = 0; i < 70; i++) {
    const a = Q(0, 6.3),
      d = Q(30, 95),
      x = Math.sin(a) * d + 4,
      z = Math.cos(a) * d + 4;
    if (outside(x, z) > 7) rock(x, z, Q(0.6, 3.2), { sy: Q(0.5, 1.0) });
  }
  rock.done();

  // ---- mesas and buttes on the skyline (the waystation's), and the butte the beacon stands on
  const TOP = 7.2; // how high the beacon's rock stands
  kit.into(g, () => {
    kit.mesa(BEACON[0], BEACON[1], 6.6, TOP + 3 /* its foot is sunk 3 m */, { sx: 1.15, ry: 0.7 });
    kit.mesa(-58, 30, 12, 19, { sx: 1.3, ry: 0.5 });
    kit.mesa(-44, -34, 9, 15, { sx: 0.9, ry: 1.2 });
    kit.mesa(64, 62, 14, 23, { sx: 1.4, ry: -0.3, tilt: 0.22, ta: 2 });
    kit.mesa(78, -44, 12, 17, { sx: 1.2 });
    kit.mesa(-20, 88, 15, 21, { sx: 1.7, ry: 0.2, tilt: 0.25, ta: PI });
    kit.mesa(40, 84, 7, 22, { sx: 0.85 });
    kit.mesa(-78, -6, 10, 24, { sx: 0.9, ry: 2 });
    kit.mesa(20, -84, 14, 14, { sx: 1.9, ry: 0.1 });
  });
  // palms by the well, stood on the hollow's floor
  {
    const c0 = g.children.length;
    kit.into(g, () => {
      kit.palm(-5.5, -49.5, 7.4, 1.2, 2.2);
      kit.palm(4.8, -52, 6.4, 0.9, -0.8);
      kit.palm(-9, -43, 5.8, 0.8, 1.2);
      kit.palm(7.5, -46.5, 8.0, 1.3, 0.4);
      kit.palm(-2, -55.5, 6.8, 1.0, 3.0);
    });
    for (const m of g.children.slice(c0)) m.position.y += hl(m.position.x, m.position.z) - 0.1;
  }
  for (const [x, z] of [
    [-5.5, -49.5],
    [4.8, -52],
    [-9, -43],
    [7.5, -46.5],
  ])
    block(x, z, 0.5);

  // ---- things built: shared materials, and a way to stand them on the ground
  const mStone = toon(0xffffff, { map: TEX.block }),
    mStoneD = toon(0x8f8068),
    mWood = toon(0x5c4028),
    mWoodD = toon(0x3e2c1c),
    mIron = toon(0x2a2c32),
    mRope = toon(0x8a7650),
    mCoal = new T.MeshBasicMaterial({ color: new T.Color(1.25, 0.3, 0.06) }),
    mDark = new T.MeshBasicMaterial({ color: 0x0c0a09 });
  const mBanner = toon(0xffffff, { map: TEX.banner, side: T.DoubleSide, alphaTest: 0.5 }),
    mScrub = toon(0x8a8a52),
    mScrubD = toon(0x6c6440),
    mThorn = toon(0x5a4a38);
  const parts = new Map(),
    put = (geo, mat, x, y, z, ry, rx, rz) => {
      if (rx || rz || ry) geo.applyMatrix4(M4.makeRotationFromEuler(eu.set(rx || 0, ry || 0, rz || 0, 'YXZ')));
      geo.translate(x, y, z);
      if (geo.index) geo = geo.toNonIndexed();
      (parts.get(mat) || parts.set(mat, []).get(mat)).push(geo);
    }; // everything that never moves is merged, one mesh a material
  const on = (x, z) => hl(x, z);
  const stick = (a, b, rad, mat) => {
    const geo = new T.CylinderGeometry(rad, rad, a.distanceTo(b), 6);
    geo.applyQuaternion(qt.setFromUnitVectors(UP, b.clone().sub(a).normalize()));
    const m = a.clone().lerp(b, 0.5);
    put(geo, mat, m.x, m.y, m.z);
  };

  // What people made is laid on one bench (craft.js, wares.js), and is one shape for each stuff it is made of. here(x, z, ry, fn): put down
  // what `fn` lays on it at that place of the ground; `fn` is given how high the ground is about it there
  const bench = work(),
    here = (x, z, ry, fn, up = 0, rx = 0, rz = 0) => {
      const y = on(x, z),
        a = Math.sin(ry),
        c = Math.cos(ry);
      bench.at(x, y + up, z, ry, () => fn(bench, (u, v) => on(x + u * c + v * a, z - u * a + v * c) - y), rx, rz);
    },
    CRATE = { tint: 0x9c7a54, dark: 0x6e5138 },
    SACKING = [0xb8a078, 0xc4ab7e, 0xa8926c];

  // the well picket: the well, a trough, the stores, a fire with somewhere to sit, a line of stakes to the north, the company's colours
  {
    const wx = -1.5,
      wz = -45.5;
    here(wx, wz, 0, (W) => well(W, { seed: 4 }));
    block(wx, wz, 1.75);
    const tx = 2.6,
      tz = -41.6;
    here(tx, tz, 0.4, (W) => trough(W, { seed: 2, base: on(tx, tz) }));
    block(tx, tz, 1.0);
    for (const [x, z, s, ry] of [
      [-7.6, -38.2, 0.8, 0.3],
      [-8.5, -38.8, 0.65, 1.1],
      [-7.9, -39.3, 0.7, 0.7],
    ]) {
      here(x, z, ry, (W) => chest(W, s, s, s, { seed: s * 20, ...CRATE }));
    }
    here(-7.7, -38.3, 0.9, (W) => chest(W, 0.5, 0.5, 0.5, { seed: 8, ...CRATE }), 0.81);
    block(-8.0, -38.8, 1.1);
    for (const [x, z] of [
      [-6.7, -39.6],
      [-9.2, -37.9],
      [-6.9, -37.5],
    ]) {
      here(x, z, Q(0, 3), (W) => fullSack(W, 0.27, { seed: x, tint: SACKING[0] }), -0.02);
    }
    const fx = 6.4,
      fz = -38.2,
      fy = on(fx, fz); // the picket's fire
    {
      const ring = Array.from({ length: 9 }, (_, i) => [i * 0.7, Q(0.13, 0.2)]);
      here(fx, fz, 0, (W, ground) => hearth(W, 0.62, ring, { ground, seed: 1, long: 0.62, thick: 0.07 }));
    }
    kit.fire(FRONT.x + fx, fy + 0.07, FRONT.z + fz, 1.2, { coals: 0.44 });
    block(fx, fz, 0.7);
    for (const [x, z, ry] of [
      [8.1, -37.6, 1.23],
      [5.6, -36.5, -0.44],
    ]) {
      // (each log lies across the fire's line, so whoever sits on it faces the fire: the campfire in 'tracks')
      here(x, z, ry, (W) =>
        billet(W, V(0.85, 0.215, 0), V(-0.85, 0.2, 0), 0.225, 0.205, { seed: x, n: 10, tint: 0x6a5138 }),
      );
      block(x, z, 0.5);
    }
    for (let k = 0; k < 13; k++) {
      const x = -9 + k * 1.5,
        z = -33.2 + Math.sin(k * 1.3) * 0.5;
      if (Math.abs(x - 2.5) < 2.4 || x > 8) continue;
      // (the way out; the lookout's stones at the east end)
      here(
        x,
        z,
        Q(-0.2, 0.2),
        (W) => {
          W.put('wood', pole(V(0, -1, 0), V(0, 0.72, 0), 0.06, 0.05, 7, false), { tint: 0x6e5438 });
          W.put('wood', pole(V(0, 0.72, 0), V(0, 1.02, 0), 0.05, 0.005, 7, false), { tint: 0xb08c5c }); // (the point, cut lately)
        },
        0.6,
        0.95,
      );
    }
    const bx = 3.2,
      bz = -47.6,
      by = on(bx, bz);
    put(new T.CylinderGeometry(0.05, 0.06, 4.6, 8), mWood, bx, by + 2.3, bz);
    block(bx, bz, 0.3);
    const b = new T.Group();
    b.position.set(bx, by + 4.4, bz + 0.08);
    g.add(b);
    b.add(new T.Mesh(new T.BoxGeometry(1.2, 0.08, 0.08), mWood));
    const cl = new T.Mesh(new T.PlaneGeometry(1.0, 2.6, 1, 6), mBanner);
    cl.position.y = -1.32;
    cl.castShadow = true;
    b.add(cl);
    banners.push(b);
    // a spear rack
    {
      const x = -4.8,
        z = -40.2,
        yy = on(x, z);
      for (const s of [-1, 1]) put(new T.BoxGeometry(0.1, 1.5, 0.1), mWood, x + s * 0.8, yy + 0.75, z);
      put(new T.BoxGeometry(1.8, 0.08, 0.08), mWood, x, yy + 1.35, z);
      put(new T.BoxGeometry(1.8, 0.08, 0.08), mWood, x, yy + 0.45, z);
      for (let k = 0; k < 4; k++) {
        const sx = x - 0.54 + k * 0.36;
        put(new T.CylinderGeometry(0.025, 0.025, 2.3, 5), mWood, sx, yy + 1.12, z + 0.2, 0, -0.2);
        put(new T.ConeGeometry(0.06, 0.32, 4), mIron, sx, yy + 2.38, z - 0.04, 0, -0.2);
      }
      block(x, z, 0.9);
    }
  }
  // ---- the picket's lines (owner, 23 Nov 2026: he keeps coming back here, and it was a well, a fire and a few crates; make it
  // lived in). A forward post for a dozen men, not the company's camp (the company is down the line: it sees the beacon). East of
  // the fire, the men's three tents; west of the well, the sergeant's wall tent under a striped awning, the cook's hearth and the
  // stores under a shade; a whetstone by the palms; a lookout of piled stone at the east end of the stakes; washing behind the
  // tents; the ground worn where people walk. All of it stands in the two circles added to DISCS for it, outside the old hollow,
  // so the scenes shot round the well and the fire keep their cameras. Who is about is the stage's business (`camp` in
  // story/helpers.js); what belongs only to some chapters is in two groups a stage turns on with `camp({ night, grave })`: the
  // sleepers by the tent doors, and the corporal's grave under the palms (from the morning after he dies).
  const night = new T.Group(),
    grave = new T.Group(),
    later = []; // (what is made when he first comes here, and not as the game loads)
  let nights; // (the sleepers)
  g.add(night, grave);
  const lines = {}; // where the stage's people go: { hearth, wheel, dice, lookout, ... } in local terms
  {
    const R = rng(7272),
      D = (a, b) => a + R() * (b - a); // its own rng: the scatter after it keeps its layout
    const mCanvas = toon(0xf0e4cc, { map: TEX.canvas, side: T.DoubleSide }),
      mCanvas2 = toon(0xd4bf94, { map: TEX.canvas, side: T.DoubleSide });
    const stripeTex = canvasTex(64, (c, n) => {
      for (let i = 0; i < 8; i++) {
        c.fillStyle = i % 2 ? '#eadfc4' : '#94382a';
        c.fillRect((i * n) / 8, 0, n / 8, n);
      }
      for (let i = 0; i < 60; i++) {
        c.fillStyle = `rgba(70,48,30,${(0.06 + R() * 0.12).toFixed(2)})`;
        c.fillRect(R() * n, R() * n, 1 + R() * 3, 1 + R() * 2);
      }
    });
    const mStripe = toon(0xffffff, { map: stripeTex, side: T.DoubleSide }),
      mBlanket = toon(0x6e5c44),
      mBlanket2 = toon(0x3e4a66),
      mRug = toon(0x7a3a2c),
      mLeather = toon(0x5a3c24);
    const mPot = toon(0x2e2a28),
      mBread = toon(0xb98a4e),
      mMap = toon(0xd8c8a0, { side: T.DoubleSide }),
      mHelm = toon(0x8e949c, { shine: 0.6 }),
      mBone = toon(0xe8e0cc);
    // A frame turned to face `f` at (x, z): w() turns local x, z into the site's; p() a point at a height over y0 (the frame's floor),
    // gp() one on the ground itself; put() and gput() place a piece on the floor or on the ground there.
    const frame = (x, z, f, y0 = on(x, z)) => {
      const c = Math.cos(f),
        s = Math.sin(f),
        w = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
      return {
        y0,
        w,
        p: (lx, ly, lz) => {
          const [a, b] = w(lx, lz);
          return V(a, y0 + ly, b);
        },
        gp: (lx, lz, up = 0) => {
          const [a, b] = w(lx, lz);
          return V(a, on(a, b) + up, b);
        },
        put: (geo, mat, lx = 0, ly = 0, lz = 0, ry = 0, rx = 0, rz = 0) => {
          const [a, b] = w(lx, lz);
          put(geo, mat, a, y0 + ly, b, f + ry, rx, rz);
        },
        gput: (geo, mat, lx = 0, ly = 0, lz = 0, ry = 0, rx = 0, rz = 0) => {
          const [a, b] = w(lx, lz);
          put(geo, mat, a, on(a, b) + ly, b, f + ry, rx, rz);
        },
      };
    };
    const floor = (x, z, f, hx, hz) => {
      const c0 = frame(x, z, f);
      return (
        Math.min(
          ...[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
            [0, 0],
          ].map(([a, b]) => c0.gp(a * hx, b * hz).y),
        ) - 0.04
      );
    }; // the lowest ground under a footprint
    // cloth: a quad from corners a (u0 v0), b (u1 v0), c (u0 v1), d (u1 v1), sagging in the middle by `sag`
    const sheet = (a, b, c, d, nu, nv, sag, ru = 1, rv = 1) => {
      const pos = [],
        uv = [],
        ix = [],
        t = V(0, 0, 0),
        t2 = V(0, 0, 0);
      for (let i = 0; i <= nu; i++)
        for (let j = 0; j <= nv; j++) {
          const u = i / nu,
            v = j / nv;
          t.copy(a).lerp(b, u);
          t2.copy(c).lerp(d, u);
          t.lerp(t2, v);
          t.y -= sag * Math.sin(PI * u) * Math.sin(PI * v);
          pos.push(t.x, t.y, t.z);
          uv.push(u * ru, v * rv);
        }
      for (let i = 0; i < nu; i++)
        for (let j = 0; j < nv; j++) {
          const k = i * (nv + 1) + j;
          ix.push(k, k + 1, k + nv + 1, k + 1, k + nv + 2, k + nv + 1);
        }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setIndex(ix);
      geo.computeVertexNormals();
      return geo;
    };
    const tri = (a, b, c) => {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute([a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z], 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0.5, 0.86], 2));
      geo.computeVertexNormals();
      return geo;
    };
    const peg = (F, lx, lz) => stick(F.gp(lx, lz, -0.02), F.gp(lx * 0.97, lz * 0.97, 0.28), 0.028, mWood);
    const rope = (a, b) => stick(a, b, 0.012, mRope);
    const roll = (F, lx, lz, ry, mat = mBlanket, len = 0.75) =>
      F.gput(new T.CylinderGeometry(0.14, 0.14, len, 9), mat, lx, 0.13, lz, ry, 0, PI / 2);
    const sack = (x, z, s = 1) =>
      here(
        x,
        z,
        D(0, 3),
        (W) => fullSack(W, 0.27 * s, { seed: x + z, tint: SACKING[Math.abs(Math.round(x * 3)) % 3] }),
        -0.02,
      );
    const jar = (x, z, s = 1, tint = 0xa3694a) =>
      here(x, z, x * 2, (W) => clayJar(W, s * 0.97, { seed: x, tint }), -0.03);
    const keg = (x, z, h = 0.43) =>
      here(x, z, D(0, 3), (W) =>
        cask(W, { r: 0.205, h, belly: h > 0.5 ? 0.17 : 0.1, staves: 11, seed: x, bands: [0.1, 0.3, 0.7, 0.9] }),
      );
    const crate = (x, z, s, ry, up = 0) => here(x, z, ry, (W) => chest(W, s, s, s, { seed: x, ...CRATE }), up);
    // What a soldier of the line has, laid by (the very helm, shield and sword they wear: rig.js), made when the frontier is first come to
    const LINE = LOOKS.soldier,
      had = {},
      gear = (what, x, y, z, turn, to = g) =>
        later.push(() => {
          const o = (had[what] ||= bakeGear(LINE, what)).clone();
          o.position.set(x, y, z);
          o.quaternion.copy(turn);
          to.add(o);
        }),
      turned = (y, x = 0, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ'));
    // (in its joint a shield faces along x, with its top toward z)
    const STOOD = new T.Quaternion().setFromRotationMatrix(
      new T.Matrix4().makeBasis(V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)),
    );
    const shield = (x, z, f, lean) =>
      gear('shield', x, on(x, z) + 0.36 * Math.cos(lean), z, turned(f, -lean).multiply(STOOD));
    const helm = (pt, ry = 0, tip = 0) => gear('hat', pt.x, pt.y - 0.283, pt.z, turned(ry, tip));

    // a ridge tent for four: sagging canvas, a closed back, the door's flaps rolled and tied, poles, ropes and pegs, kit inside
    const tent = (x, z, f, mat, o = {}) => {
      const hw = 1.55,
        H = 2.05,
        L = 3.3,
        F = frame(x, z, f, floor(x, z, f, hw, L / 2)),
        P3 = F.p;
      for (const s of [-1, 1])
        F.put(
          sheet(V(0, H, -L / 2), V(0, H, L / 2), V(s * hw, 0, -L / 2), V(s * hw, 0, L / 2), 6, 4, 0.12, 1.5, 0.86),
          mat,
        );
      F.put(tri(V(-hw, 0, -L / 2), V(hw, 0, -L / 2), V(0, H, -L / 2)), mat); // the back
      F.put(tri(V(-hw, 0, L / 2), V(-0.6, 0, L / 2), V(0, H, L / 2)), mat);
      F.put(tri(V(0.6, 0, L / 2), V(hw, 0, L / 2), V(0, H, L / 2)), mat);
      F.put(tri(V(-0.23, H * 0.62, L / 2), V(0.23, H * 0.62, L / 2), V(0, H, L / 2)), mat);
      for (const s of [-1, 1]) {
        stick(P3(s * 0.64, 0.06, L / 2 + 0.06), P3(s * 0.25, H * 0.6, L / 2 + 0.06), 0.065, mat);
        rope(P3(s * 0.48, H * 0.3, L / 2 + 0.1), P3(s * 0.9, H * 0.33, L / 2 + 0.02));
      } // the flaps, rolled back and tied
      F.put(
        tri(V(-hw * 0.92, 0.02, -L / 2 + 0.07), V(hw * 0.92, 0.02, -L / 2 + 0.07), V(0, H * 0.92, -L / 2 + 0.07)),
        mDark,
      ); // the back from inside: it is dim in there
      stick(P3(0, H + 0.03, -L / 2 - 0.22), P3(0, H + 0.03, L / 2 + 0.22), 0.04, mWood);
      for (const s of [-1, 1]) {
        stick(P3(0, -0.1, s * (L / 2 + 0.03)), P3(0, H + 0.18, s * (L / 2 + 0.03)), 0.045, mWood);
        rope(P3(0, H + 0.05, s * (L / 2 + 0.2)), F.gp(0, s * (L / 2 + 1.0), 0.22));
        peg(F, 0, s * (L / 2 + 1.04));
        for (const e of [-1, 1]) {
          const zz = s * L * 0.36;
          rope(P3(e * hw * 0.96, 0.05, zz), F.gp(e * (hw + 0.36), zz, 0.2));
          peg(F, e * (hw + 0.4), zz);
        }
      }
      F.put(new T.BoxGeometry(hw * 1.7, 0.02, L - 0.3), mBlanket2, 0, 0.05, -0.05); // a ground cloth, and the bedrolls along the back
      for (const s of [-0.7, 0, 0.7])
        F.put(new T.CylinderGeometry(0.13, 0.13, 0.8, 8), s ? mBlanket : mRug, s, 0.17, -L / 2 + 0.55, 0, 0, PI / 2);
      if (o.roll) roll(F, -1.05, L / 2 + 0.38, 0.2); // aired out by the door
      if (o.pack) {
        const [a, b] = F.w(1.08, L / 2 + 0.32);
        sack(a, b, 0.9);
      }
      if (o.shield) {
        const [a, b] = F.w(hw - 0.12, 0.4);
        shield(a, b, f + PI / 2, 0.62); // (against the canvas, which leans as far)
      }
      if (o.helm) {
        stick(F.gp(0.95, L / 2 + 0.75, -0.05), F.gp(0.95, L / 2 + 0.75, 1.15), 0.03, mWood);
        helm(F.gp(0.95, L / 2 + 0.75, 1.14), D(0, 3), 0.1);
      } // hung up to air on a stake
      if (o.boots) {
        const p = F.gp(-0.3, L / 2 + 0.55, 0);
        gear('boots', p.x, p.y, p.z, turned(f + 0.2));
      }
      block(x, z, Math.max(hw, L / 2) + 0.2);
      return F;
    };
    const toward = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
    // the men's lines, east of the fire, their doors toward it
    tent(14.0, -37.8, toward(14.0, -37.8, 6.4, -38.4), mCanvas, { roll: true, pack: true, boots: true });
    tent(18.6, -43.4, toward(18.6, -43.4, 10.5, -42.2), mCanvas2, { roll: true, shield: true, helm: true });
    tent(16.4, -49.2, toward(16.4, -49.2, 10.0, -44.6), mCanvas, { pack: true });
    // their washing, behind the tents, on a line between two poles (it moves in the wind: each piece swings like the banners)
    {
      const A = [21.8, -44.4],
        B = [21.0, -49.4],
        hA = on(...A),
        hB = on(...B),
        top = 1.9;
      for (const [x, z, h] of [
        [...A, hA],
        [...B, hB],
      ]) {
        stick(V(x, h - 0.1, z), V(x, h + top + 0.1, z), 0.045, mWood);
        block(x, z, 0.3);
      }
      rope(V(A[0], hA + top, A[1]), V(B[0], hB + top, B[1]));
      const ln = new T.Group();
      ln.position.set(A[0], hA + top - 0.03, A[1]);
      ln.rotation.y = Math.atan2(-(B[1] - A[1]), B[0] - A[0]);
      g.add(ln);
      const len = Math.hypot(B[0] - A[0], B[1] - A[1]),
        dy = (hB - hA) / len;
      for (const [u, w, h, col] of [
        [0.14, 0.62, 0.72, 0xe9e0cc],
        [0.32, 0.5, 0.6, 0x2a3560],
        [0.5, 0.92, 1.05, 0x7a5c3e],
        [0.7, 0.16, 0.8, 0xd8ccb0],
        [0.76, 0.16, 0.74, 0xd8ccb0],
        [0.88, 0.42, 0.5, 0x8c2c26],
      ]) {
        const piece = new T.Group(),
          sag = -Math.sin(PI * u) * 0.12;
        piece.position.set(u * len, u * len * dy + sag, 0);
        ln.add(piece);
        const geo = new T.PlaneGeometry(w, h, 1, 3);
        geo.translate(0, -h / 2 - 0.02, 0);
        const m = new T.Mesh(geo, toon(col, { side: T.DoubleSide }));
        m.castShadow = m.receiveShadow = true;
        piece.add(m);
        banners.push(piece);
      }
    }
    // a table on two trestles, its top h up
    const table = (W, w, d, h) => {
      for (let i = 0; i < 4; i++)
        W.put('wood', plank(d / 4 - 0.006, w, 0.04, { seed: i + w * 9, b: 0.006 }), {
          at: [w / 2, h - 0.02, ((i + 0.5) / 4 - 0.5) * d],
          turn: [PI / 2, 0, PI / 2],
          tint: [0x8a6a48, 0x7c5e40, 0x94744f, 0x826343][i],
        });
      for (const s of [-1, 1]) {
        for (const e of [-1, 1])
          W.put('wood', pole(V(s * w * 0.4, 0, e * d * 0.46), V(s * w * 0.4, h - 0.07, e * d * 0.2), 0.03, 0.028, 6), {
            tint: 0x64492f,
          });
        W.put('wood', plank(0.07, d * 0.9, 0.05, { seed: s + 5 }), {
          at: [s * w * 0.4, h - 0.065, -d * 0.45],
          turn: [PI / 2, 0, 0],
          tint: 0x64492f,
        });
      }
      W.put('wood', plank(0.06, w * 0.86, 0.03, { seed: 7 }), {
        at: [w * 0.43, h * 0.42, 0],
        turn: [0, 0, PI / 2],
        tint: 0x64492f,
      });
    };
    const stool = (W, h) => {
      W.put('wood', pole(V(0, h - 0.055, 0), V(0, h, 0), 0.185, 0.19, 12), { tint: 0x8a6a48 });
      for (let k = 0; k < 3; k++) {
        const a = k * 2.094 + 0.3;
        W.put(
          'wood',
          pole(
            V(Math.sin(a) * 0.18, 0, Math.cos(a) * 0.18),
            V(Math.sin(a) * 0.09, h - 0.05, Math.cos(a) * 0.09),
            0.024,
            0.028,
            6,
          ),
          { tint: 0x64492f },
        );
      }
    };
    const log = (W, l, rad, seed) =>
      billet(W, V(l / 2, 0, 0), V(-l / 2, 0, 0), rad, rad * 0.9, {
        seed,
        n: 8,
        rows: 3,
        caps: 2,
        tint: seed % 2 ? 0x6e5640 : 0x7c6248,
      });
    // the woodpile, and the men's spears stood together in a stack
    {
      const x = 19.8,
        z = -38.4;
      for (let r = 0; r < 3; r++)
        for (let k = 0; k < 4 - r; k++)
          here(
            x + (k - (3 - r) / 2) * 0.22 + D(-0.02, 0.02),
            z + D(-0.08, 0.08),
            0.4 + D(-0.1, 0.1),
            (W) => log(W, 1.1, 0.105, r * 7 + k),
            0.1 + r * 0.19,
          );
      block(x, z, 0.8);
      here(x + 0.9, z - 0.6, 1.2, (W) => log(W, 0.7, 0.035, 5), 0.05);
    }
    {
      const x = 11.2,
        z = -47.8,
        y = on(x, z);
      for (let k = 0; k < 5; k++) {
        const a = k * 1.256,
          b = V(x + Math.sin(a) * 0.55, y, z + Math.cos(a) * 0.55),
          t = V(x + Math.sin(a) * 0.06, y + 2.2, z + Math.cos(a) * 0.06);
        stick(b, t, 0.025, mWood);
        const tip = t.clone().sub(b).normalize();
        put(
          new T.ConeGeometry(0.055, 0.3, 4),
          mIron,
          t.x + tip.x * 0.15,
          t.y + tip.y * 0.15,
          t.z + tip.z * 0.15,
          0,
          Math.acos(tip.y) * 0.98,
          0,
        );
      }
      rope(V(x - 0.1, y + 1.7, z - 0.1), V(x + 0.1, y + 1.72, z + 0.1));
      block(x, z, 0.7);
    }
    // dice on an upturned crate between the tents, and two kegs to sit on
    {
      const x = 13.4,
        z = -41.5;
      crate(x, z, 0.55, 0.3);
      const y = on(x, z) + 0.55;
      lines.dice = [x, z];
      for (const [dx, dz] of [
        [-0.06, 0.05],
        [0.09, -0.04],
      ])
        put(new T.BoxGeometry(0.035, 0.035, 0.035), mBone, x + dx, y + 0.018, z + dz, D(0, 1.5));
      put(new T.CylinderGeometry(0.05, 0.04, 0.11, 8), mLeather, x - 0.16, y + 0.055, z - 0.1);
      for (let k = 0; k < 5; k++)
        put(
          new T.CylinderGeometry(0.022, 0.022, 0.006, 8),
          mHelm,
          x + D(-0.2, 0.2),
          y + 0.004 + k * 0.006,
          z + D(0.08, 0.2),
        );
      keg(12.55, -41.85);
      keg(14.3, -41.15);
      block(x, z, 0.6);
      block(12.55, -41.85, 0.3);
      block(14.3, -41.15, 0.3);
    }

    // the sergeant's wall tent, west of the well, its door toward it under a striped awning; the table out in front
    {
      const x = -16.2,
        z = -41.0,
        f = toward(-16.2, -41.0, -2, -43.5),
        W = 3.4,
        Dp = 4.0,
        h = 1.45,
        Rh = 2.75,
        F = frame(x, z, f, floor(x, z, f, W / 2, Dp / 2)),
        P3 = F.p;
      for (const s of [-1, 1])
        F.put(
          sheet(
            V((s * W) / 2, h, -Dp / 2),
            V((s * W) / 2, h, Dp / 2),
            V((s * W) / 2, 0, -Dp / 2),
            V((s * W) / 2, 0, Dp / 2),
            4,
            2,
            0,
            2,
            0.6,
          ),
          mCanvas2,
        );
      F.put(
        sheet(
          V(-W / 2, h, -Dp / 2),
          V(W / 2, h, -Dp / 2),
          V(-W / 2, 0, -Dp / 2),
          V(W / 2, 0, -Dp / 2),
          2,
          1,
          0,
          1.6,
          0.6,
        ),
        mCanvas2,
      );
      for (const s of [-1, 1])
        F.put(
          sheet(
            V((s * W) / 2, h, Dp / 2),
            V(s * 0.66, h, Dp / 2),
            V((s * W) / 2, 0, Dp / 2),
            V(s * 0.66, 0, Dp / 2),
            1,
            1,
            0,
            0.5,
            0.6,
          ),
          mCanvas2,
        );
      for (const zz of [-Dp / 2, Dp / 2]) F.put(tri(V(-W / 2, h, zz), V(W / 2, h, zz), V(0, Rh, zz)), mCanvas2);
      for (const s of [-1, 1])
        F.put(
          sheet(
            V(0, Rh, -Dp / 2 - 0.2),
            V(0, Rh, Dp / 2 + 0.2),
            V(s * (W / 2 + 0.3), h - 0.16, -Dp / 2 - 0.2),
            V(s * (W / 2 + 0.3), h - 0.16, Dp / 2 + 0.2),
            6,
            3,
            0.07,
            2,
            0.8,
          ),
          mCanvas2,
        );
      F.put(
        tri(
          V((-W / 2) * 0.95, 0.02, -Dp / 2 + 0.05),
          V((W / 2) * 0.95, 0.02, -Dp / 2 + 0.05),
          V(0, Rh * 0.85, -Dp / 2 + 0.05),
        ),
        mDark,
      );
      stick(P3(0, Rh + 0.04, -Dp / 2 - 0.25), P3(0, Rh + 0.04, Dp / 2 + 0.25), 0.045, mWood);
      for (const s of [-1, 1])
        stick(P3(0, -0.1, s * (Dp / 2 + 0.03)), P3(0, Rh + 0.2, s * (Dp / 2 + 0.03)), 0.05, mWood);
      for (const s of [-1, 1]) {
        stick(P3(s * 0.7, 0.05, Dp / 2 + 0.05), P3(s * 0.7, h, Dp / 2 + 0.05), 0.08, mCanvas2); // the door's flaps, rolled
        for (const zz of [-1.4, 0, 1.4]) {
          rope(P3(s * (W / 2 + 0.28), h - 0.17, zz), F.gp(s * (W / 2 + 1.15), zz, 0.22));
          peg(F, s * (W / 2 + 1.2), zz);
        }
      }
      // the awning, and its poles and ropes
      const ax = W / 2 + 0.2,
        az = Dp / 2 + 2.1;
      F.put(
        sheet(
          V(-ax, h + 0.05, Dp / 2 + 0.1),
          V(ax, h + 0.05, Dp / 2 + 0.1),
          V(-ax, h - 0.42, az),
          V(ax, h - 0.42, az),
          4,
          3,
          0.1,
          1,
          1,
        ),
        mStripe,
      );
      F.put(
        sheet(
          V(-ax, h - 0.42, az),
          V(ax, h - 0.42, az),
          V(-ax, h - 0.66, az + 0.02),
          V(ax, h - 0.66, az + 0.02),
          4,
          1,
          0,
          1,
          0.25,
        ),
        mStripe,
      );
      for (const s of [-1, 1]) {
        stick(F.gp(s * ax, az, -0.1), P3(s * ax, h - 0.3, az), 0.045, mWood);
        rope(P3(s * ax, h - 0.36, az), F.gp(s * (ax + 0.5), az + 1.0, 0.22));
        peg(F, s * (ax + 0.55), az + 1.05);
        const [a, b] = F.w(s * ax, az);
        block(a, b, 0.25);
      }
      // inside: a rug, a cot, a chest
      F.put(new T.BoxGeometry(W - 0.3, 0.025, Dp - 0.3), mRug, 0, 0.05, 0);
      F.put(new T.BoxGeometry(0.75, 0.38, 1.9), mBlanket2, -W / 2 + 0.55, 0.2, -0.4);
      F.put(new T.BoxGeometry(0.8, 0.5, 0.5), mWoodD, W / 2 - 0.6, 0.25, -Dp / 2 + 0.45);
      // under the awning: a trestle table with the post's map held flat with stones, a cup, a lamp; a stool; a chest of records
      {
        const tz = Dp / 2 + 1.05;
        F.put(new T.BoxGeometry(1.5, 0.06, 0.78), mWood, 0, 0.78, tz);
        for (const s of [-1, 1]) {
          F.put(new T.BoxGeometry(0.06, 0.76, 0.7), mWoodD, s * 0.6, 0.38, tz, 0, 0, s * 0.12);
        }
        F.put(new T.PlaneGeometry(0.72, 0.52), mMap, 0.12, 0.815, tz, 0.08, -PI / 2);
        for (const [dx, dz] of [
          [-0.22, -0.2],
          [0.44, 0.22],
        ])
          F.put(new T.SphereGeometry(0.04, 6, 4), mStoneD, 0.12 + dx, 0.83, tz + dz);
        F.put(new T.CylinderGeometry(0.04, 0.035, 0.09, 8), mPot, -0.5, 0.855, tz + 0.18);
        F.put(new T.CylinderGeometry(0.06, 0.07, 0.16, 8), mIron, -0.55, 0.89, tz - 0.2);
        F.put(new T.SphereGeometry(0.05, 8, 6), mCoal, -0.55, 0.99, tz - 0.2);
        F.put(new T.CylinderGeometry(0.2, 0.18, 0.43, 10), mWood, 0.1, 0.215, tz - 0.75);
        F.put(new T.BoxGeometry(0.7, 0.42, 0.42), mWoodD, 1.25, 0.21, tz - 0.25, 0.3);
        const [a, b] = F.w(0, tz);
        block(a, b, 0.85);
        lines.table = F.w(0.1, tz - 0.75);
        lines.tableF = f + PI;
      }
      block(x, z, 2.4);
      const [a, b] = F.w(-W / 2 - 0.5, Dp / 2 + 0.3); // and his pennant on a pole by the door
      stick(V(a, on(a, b) - 0.1, b), V(a, on(a, b) + 3.4, b), 0.04, mWood);
      block(a, b, 0.25);
      const pn = new T.Group();
      pn.position.set(a, on(a, b) + 3.3, b);
      pn.rotation.y = f;
      g.add(pn);
      pn.add(new T.Mesh(new T.BoxGeometry(0.7, 0.05, 0.05), mWood));
      const cl = new T.Mesh(new T.PlaneGeometry(0.6, 1.3, 1, 4), mBanner);
      cl.position.y = -0.68;
      cl.castShadow = true;
      pn.add(cl);
      banners.push(pn);
    }

    // the stores, under a shade on four poles (the crates and sacks were already there), with jars and barrels
    {
      const n = -37.3,
        s = -40.1,
        e = -6.9,
        w = -9.5,
        hN = 2.05,
        hS = 1.75;
      for (const [x, z, h] of [
        [e, n, hN],
        [w, n, hN],
        [e, s, hS],
        [w, s, hS],
      ]) {
        stick(V(x, on(x, z) - 0.1, z), V(x, on(x, z) + h, z), 0.04, mWood);
        block(x, z, 0.2);
      }
      put(
        sheet(
          V(e + 0.25, on(e, n) + hN, n - 0.2),
          V(w - 0.25, on(w, n) + hN, n - 0.2),
          V(e + 0.25, on(e, s) + hS, s + 0.2),
          V(w - 0.25, on(w, s) + hS, s + 0.2),
          4,
          4,
          0.12,
          1.4,
          1.2,
        ),
        mCanvas2,
        0,
        0,
        0,
      );
      for (const [x, z] of [
        [e, n],
        [w, n],
      ])
        rope(V(x, on(x, z) + hN, z), V(x + (x === e ? 0.5 : -0.5), on(x, z) + 0.2, z + 0.9));
      jar(-6.6, -40.7);
      jar(-6.2, -40.1, 0.85);
      jar(-10.0, -40.6, 1.1);
      keg(-9.9, -37.0, 0.75);
      keg(-10.35, -37.55, 0.75);
      sack(-7.0, -36.9);
      sack(-6.5, -37.4, 0.8);
    }

    // the cook's hearth, west of the stores: a ring of stones, a pot on a tripod over a small fire, his table, his water, his wood
    {
      const x = -12.0,
        z = -36.4,
        y = on(x, z);
      lines.hearth = [x, z];
      {
        const ring = Array.from({ length: 8 }, (_, i) => [i * 0.785 + D(-0.1, 0.1), D(0.12, 0.18)]);
        here(x, z, 0, (W, ground) => hearth(W, 0.48, ring, { ground, seed: 4, sticks: 4, long: 0.46, thick: 0.05 }));
      }
      kit.fire(FRONT.x + x, y + 0.05, FRONT.z + z, 0.62, { coals: 0.31 });
      here(x, z, 0, (W) => {
        for (let k = 0; k < 3; k++) {
          const a = k * 2.094 + 0.4;
          W.put(
            'wood',
            pole(
              V(Math.sin(a) * 0.62, -0.05, Math.cos(a) * 0.62),
              V(Math.sin(a) * -0.05, 1.42, Math.cos(a) * -0.05),
              0.028,
              0.02,
              6,
            ),
            { tint: 0x64492f },
          );
        }
        W.put('hemp', nail(0.05, 0.05), { at: [0, 1.31, 0], turn: [-PI / 2, 0, 0], tint: 0x8a7650 });
        W.put('iron', pole(V(0, 1.33, 0), V(0, 0.91, 0), 0.008, 0.008, 5), { tint: 0x4a4d55 });
        W.at(0, 0.44, 0, 0.6, () => pot(W, 0.82, { hung: true })); // (its handle's top is where the chain ends)
        W.put('stone', new T.CircleGeometry(0.17, 12), { at: [0, 0.7, 0], turn: [-PI / 2, 0, 0], tint: 0x6a5a3a }); // what's in it
        W.put('wood', pole(V(0.03, 0.62, 0.02), V(0.17, 1.02, 0.16), 0.011, 0.013, 5), { tint: 0x9a7650 }); // the ladle
      });
      // his table: bowls, a stack of loaves, a knife
      const tx = -13.9,
        tz = -35.1,
        ty = on(tx, tz),
        tf = 0.35;
      here(tx, tz, tf, (W) => table(W, 1.3, 0.6, 0.765));
      for (let k = 0; k < 4; k++)
        put(new T.CylinderGeometry(0.09, 0.06, 0.06, 10), mWood, tx - 0.4 + k * 0.17, ty + 0.795, tz + D(-0.15, 0.1));
      for (let k = 0; k < 3; k++) {
        const b = new T.SphereGeometry(0.11, 9, 6);
        b.scale(1.3, 0.6, 1);
        put(b, mBread, tx + 0.35 + D(-0.04, 0.04), ty + 0.82 + k * 0.05, tz + D(-0.08, 0.08), D(0, 3));
      }
      put(new T.BoxGeometry(0.03, 0.01, 0.22), mIron, tx + 0.05, ty + 0.77, tz + 0.18, 0.9);
      block(tx, tz, 0.7);
      jar(-10.9, -35.6, 1.25);
      jar(-11.2, -35.1, 0.8, 0x7c6a5c);
      sack(-14.7, -36.2);
      sack(-14.4, -35.7, 0.8);
      sack(-13.2, -34.5, 0.75);
      block(-11.0, -35.4, 0.45);
      block(-14.5, -36.0, 0.45);
      {
        const wx = -14.9,
          wz = -37.6;
        for (let r = 0; r < 2; r++)
          for (let k = 0; k < 3 - r; k++)
            here(wx + (k - (2 - r) / 2) * 0.18, wz, 1.4, (W) => log(W, 0.8, 0.085, r * 5 + k), 0.08 + r * 0.15);
        block(wx, wz, 0.5);
      }
      keg(-10.95, -37.35);
      block(-10.95, -37.35, 0.28);
      lines.seat = [-10.95, -37.35]; // a keg to sit on by the fire
      block(x, z, 0.75);
    }

    // the whetstone, by the palms: a wheel on a frame with a trough under it, and a stool; blades waiting their turn
    {
      const x = -10.6,
        z = -44.6,
        y = on(x, z);
      lines.wheel = [x, z - 0.82];
      here(x, z, 0, (W) => {
        for (const s of [-1, 1]) {
          for (const e of [-1, 1])
            W.put('wood', plank(0.075, 0.9, 0.07, { seed: s * 3 + e, b: 0.01 }), {
              at: [s * 0.3, 0, e * 0.24],
              turn: [e * -0.3, 0, 0],
              tint: 0x7a5b3f,
            });
          W.put('wood', plank(0.07, 0.44, 0.05, { seed: s + 9 }), {
            at: [s * 0.3, 0.3, -0.22],
            turn: [PI / 2, 0, 0],
            tint: 0x64492f,
          });
        }
        // the wheel, its rim worn, and the crank
        const g = new T.LatheGeometry(
          [
            [0.03, -0.055],
            [0.3, -0.055],
            [0.33, -0.04],
            [0.322, 0],
            [0.33, 0.04],
            [0.3, 0.055],
            [0.03, 0.055],
          ].map(([a, b]) => new T.Vector2(a, b)),
          20,
        );
        W.put('stone', g, { at: [0, 0.78, 0], turn: [0, 0, PI / 2], tint: 0xa09a8c });
        W.put('iron', pole(V(-0.4, 0.78, 0), V(0.42, 0.78, 0), 0.022, 0.022, 7), { tint: 0x4a4d55 });
        W.put('iron', pole(V(0.41, 0.8, 0), V(0.41, 0.58, 0.02), 0.016, 0.016, 6), { tint: 0x4a4d55 });
        W.put('wood', pole(V(0.4, 0.59, 0.02), V(0.54, 0.59, 0.02), 0.02, 0.018, 7), { tint: 0x9a7650 });
        W.at(0, 0.24, 0, 0, () => {
          // (the box of water it turns in)
          for (const e of [-1, 1]) {
            W.put('wood', plank(0.17, 0.5, 0.03, { seed: e + 2 }), {
              at: [0.25, 0.08, e * 0.165],
              turn: [0, 0, PI / 2],
              tint: 0x64492f,
            });
            W.put('wood', plank(0.17, 0.3, 0.03, { seed: e + 7 }), {
              at: [e * 0.235, 0.08, -0.15],
              turn: [PI / 2, PI / 2, 0],
              tint: 0x64492f,
            });
          }
          W.at(0, 0.12, 0, 0, () => pool(W, 0.44, 0.3, 3));
        });
      });
      here(x, z - 0.82, 0, (W) => stool(W, 0.43)); // the stool
      // swords leaning on the end of its axle, waiting their turn: each from its point on the ground to there, and on past it
      for (let k = 0; k < 3; k++) {
        const px = x + 0.72 + k * 0.06,
          pz = z + 0.34 - k * 0.26,
          tip = V(px, on(px, pz) - 0.01, pz),
          down = tip
            .clone()
            .sub(V(x + 0.41, y + 0.8, z + 0.03 - k * 0.03))
            .normalize(),
          side = V(0, 1, 0)
            .cross(down)
            .normalize()
            .applyAxisAngle(down, 0.5 + k * 0.7),
          at = tip.clone().addScaledVector(down, -1.05),
          m = new T.Matrix4().makeBasis(side, down.clone().cross(side), down);
        gear('sword', at.x, at.y, at.z, new T.Quaternion().setFromRotationMatrix(m));
      }
      block(x, z, 0.55);
    }

    // the lookout at the east end of the stakes, just inside them: a crescent of piled stone toward the north, a spear against it, a
    // waterskin (out past the stakes it made a pocket with the rock on the pan, and a Breaker coming down off the rise stuck in it)
    {
      const x = 9.4,
        z = -34.8;
      lines.lookout = [x, z - 0.35];
      // fieldstones, picked up off the pan, laid in three courses
      for (let c = 0; c < 3; c++)
        for (let k = 0; k < 10 - c; k++) {
          const a = -1.3 + (k + c * 0.5) * (2.6 / 9),
            r = 1.3 + D(-0.08, 0.08) - c * 0.04,
            w = D(0.24, 0.3) - c * 0.02,
            hh = D(0.15, 0.19),
            d = D(0.2, 0.24),
            ry = a + D(-0.3, 0.3),
            rx = D(-0.15, 0.15),
            rz = D(-0.15, 0.15);
          here(
            x + Math.sin(a) * r,
            z + Math.cos(a) * r,
            ry,
            (W) =>
              cobble(W, k + c * 3, 1, { size: [w * 1.1, hh * 1.3, d * 1.15], tint: (k + c) % 3 ? 0xa8967c : 0xc0a47e }),
            hh * 0.85 + c * 0.29,
            rx,
            rz,
          );
        }
      for (const a of [-0.95, 0, 0.95]) block(x + Math.sin(a) * 1.3, z + Math.cos(a) * 1.3, 0.45);
      {
        const b0 = V(x - 0.75, on(x - 0.75, z + 0.1), z + 0.1),
          t0 = V(x - 0.95, on(x, z) + 2.25, z + 1.2);
        stick(b0, t0, 0.024, mWood);
        const tip = t0.clone().sub(b0).normalize();
        put(
          new T.ConeGeometry(0.05, 0.28, 4),
          mIron,
          t0.x + tip.x * 0.14,
          t0.y + tip.y * 0.14,
          t0.z + tip.z * 0.14,
          Math.atan2(tip.x, tip.z),
          Math.acos(tip.y),
        );
      }
      /* his spear, against the stones */ {
        const sk = new T.SphereGeometry(0.16, 8, 6);
        sk.scale(1, 1.3, 0.7);
        put(sk, mLeather, x + 0.85, on(x + 0.85, z + 0.5) + 0.2, z + 0.5, 0.4);
      }
    }

    // waterskins hung on a tripod by the well, in the palms' shade
    {
      const x = 1.4,
        z = -50.6,
        y = on(x, z),
        top = V(x, y + 1.95, z);
      for (let k = 0; k < 3; k++) {
        const a = k * 2.094 + 0.3;
        stick(V(x + Math.sin(a) * 0.7, y - 0.05, z + Math.cos(a) * 0.7), top, 0.03, mWood);
      }
      for (let k = 0; k < 3; k++) {
        const a = k * 2.094 + 1.3,
          px = x + Math.sin(a) * 0.17,
          pz = z + Math.cos(a) * 0.17,
          sk = new T.SphereGeometry(0.15, 8, 6);
        sk.scale(0.9, 1.4, 0.7);
        rope(V(x, y + 1.9, z), V(px, y + 1.45 - k * 0.08, pz));
        put(sk, mLeather, px, y + 1.25 - k * 0.08, pz, a);
      }
      block(x, z, 0.6);
    }
    // more of the post's things about the well and the fire: buckets, a bench, a mended shield, the night's wood
    // (owner, 8 Dec 2026: the bucket east of the well is gone; at the first lesson he walked round it, which looked odd)
    here(-3.6, -47.0, 0.4, (W) => bucket(W, { seed: 3, r: 0.155 }), 0.01, 0.12);

    // ---- the ground worn where they walk: round the fire and the hearth, in front of the doors, the ways between, the boots
    {
      const worn = decals(DECAL.soft, 0x7a6244, 0.62, hl),
        ash = decals(DECAL.soft, 0x34302c, 0.78, hl),
        pr = decals(DECAL.prints, 0x5e4a36, 0.9, hl),
        straw = decals(DECAL.straw, 0xd2b878, 0.85, hl),
        damp = decals(DECAL.soft, 0x5e5240, 0.5, hl),
        path0 = decals(DECAL.soft, 0x8a7050, 0.42, hl);
      for (const [x, z, w, h, r] of [
        [6.4, -38.2, 6.2, 5.2, 0.3],
        [-1.5, -45.5, 5.5, 5, 1],
        [-12.2, -36.2, 4.2, 3.6, 0.5],
        [12.0, -38.0, 3.4, 3.0, 0.2],
        [16.0, -42.6, 3.2, 3.0, 1.2],
        [13.6, -46.8, 3.0, 2.8, 2],
        [-12.6, -40.4, 4.4, 3.6, 0.8],
        [-8.2, -38.8, 4, 3.6, 0.3],
        [9.4, -35.5, 2.6, 2.2, 0],
        [2.6, -41.6, 3.4, 2.4, 0.4],
        [-10.6, -45.2, 2.4, 2.2, 0.6],
        [13.4, -41.5, 2.6, 2.4, 0.3],
      ])
        worn.at(x, z, w, h, r);
      ash.at(6.4, -38.2, 1.9, 1.9, 0.5);
      ash.at(-12.0, -36.4, 1.5, 1.5, 1.2);
      ash.at(7.4, -38.9, 0.9, 0.7, 2);
      const path = (a, b, gap = 3.2) => {
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]),
          h = Math.atan2(b[0] - a[0], b[1] - a[1]) + PI;
        for (let s = 1.2; s < l - 1; s += gap) {
          const u = s / l;
          pr.at(lerp(a[0], b[0], u) + D(-0.3, 0.3), lerp(a[1], b[1], u) + D(-0.3, 0.3), 0.9, 3.4, h + D(-0.15, 0.15));
        }
        for (let s = 0.8; s < l - 0.6; s += 1.9) {
          const u = s / l;
          path0.at(lerp(a[0], b[0], u), lerp(a[1], b[1], u), 1.5, 3.4, h + D(-0.1, 0.1), 0.025);
        }
      };
      path([6.4, -38.2], [12.2, -38.0]);
      path([6.4, -38.2], [15.8, -42.8]);
      path([6.4, -38.2], [13.2, -46.5]);
      path([2.6, -33.4], [5.6, -37.4]);
      path([-1.5, -45.5], [-11.0, -37.4]);
      path([-1.5, -45.5], [-12.6, -40.3]);
      path([-1.5, -45.5], [2.4, -41.8], 2.6);
      path([5.6, -37.4], [9.0, -35.6]);
      path([6.4, -38.2], [-6.8, -38.6]);
      path([-1.5, -45.5], [-9.8, -44.8]);
      straw.at(-8.0, -38.6, 2.4, 2.4, 0);
      straw.at(17.0, -40.0, 1.8, 1.8, 1);
      straw.at(15.4, -45.6, 1.6, 1.6, 2);
      damp.at(2.6, -41.6, 2.6, 1.6, 0.4);
      damp.at(21.4, -47.0, 1.4, 4.2, 0.2);
      damp.at(-10.6, -44.6, 1.2, 1.2, 0);
      for (const d of [path0, worn, damp, ash, straw, pr]) d.done(g);
    }

    // ---- the night: three of the line asleep by their doors on their bedrolls, boots and a helm set by. (They are the two at the dice and
    // the one at the wheel by day: `camp`, story/helpers.js.)
    nights = asleep(
      night,
      on,
      [
        [11.2, -36.4, 1.75, 0, { wool: 0x6e5c44, band: 0xb09a70, turn: -1, n: 0 }],
        [15.4, -40.3, 0.35, 5, { wool: 0x4c5058, band: 0xb8ac88, turn: 1, n: 1 }],
        [12.4, -48.4, 2.3, 6, { wool: 0x7a3a2c, band: 0xb09a70, turn: -1, n: 2 }],
      ].map(([x, z, f, who, bed]) => [x, z, f, { ...LINE, ...face(who) }, { mat: 0x4a4438, kit: 1, ...bed }]),
    );

    // ---- the corporal's grave, under the palms: a long mound edged with stones, a cairn at its head, his helm on it, a cup of water
    {
      const x = -4.6,
        z = -52.4,
        f = 0.25,
        c = Math.cos(f),
        s = Math.sin(f),
        wl = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c],
        r = rng(311),
        E = (a, b) => a + r() * (b - a);
      // The mound: the ground itself, heaped, with what came up from below on it darker, and running out into the sand round it. (Its top is
      // level for the length of a sword, which lies there: `graveSword`, story/helpers.js.)
      const NX = 44,
        NZ = 26,
        pos = [],
        uv = [],
        col = [],
        ix = [],
        k0 = new T.Color(),
        DUG = new T.Color(0xa8825e),
        lump = (a, b) =>
          0.5 +
          0.5 * Math.sin(a * 9 + 2.1 * Math.sin(b * 7 + 1)) * Math.sin(b * 12 + 1.7 * Math.sin(a * 6)) +
          0.35 * Math.sin(a * 27 + b * 19) * Math.sin(b * 31 - a * 11);
      for (let i = 0; i <= NX; i++)
        for (let j = 0; j <= NZ; j++) {
          const lx = lerp(-1.5, 1.5, i / NX),
            lz = lerp(-0.86, 0.86, j / NZ),
            [a, b] = wl(lx, lz),
            along = 1 - sm(0.42, 1.24, Math.abs(lx)),
            up = along * (1 - sm(0.02, 0.7 * lerp(0.6, 1, along), Math.abs(lz))),
            h = 0.335 * up ** 0.8;
          pos.push(
            a,
            on(a, b) + h - 0.02 * (1 - lump(lx, lz)) * sm(0.02, 0.4, up) * sm(0.0, 0.2, Math.abs(lz)) - 0.006,
            b,
          );
          uv.push(a / 7, b / 7);
          tint(a, b, 0, k0);
          k0.lerp(DUG, sm(0.04, 0.5, up) * lerp(0.62, 1, lump(lx, lz)));
          col.push(k0.r, k0.g, k0.b);
          if (i < NX && j < NZ) {
            const n = i * (NZ + 1) + j;
            ix.push(n, n + 1, n + NZ + 1, n + 1, n + NZ + 2, n + NZ + 1);
          }
        }
      const mg = new T.BufferGeometry();
      mg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      mg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      mg.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      mg.setIndex(ix);
      mg.computeVertexNormals();
      const mound = new T.Mesh(mg, g.userData.sand);
      mound.castShadow = mound.receiveShadow = true;
      grave.add(mound);
      // its stones: along its edge, a few on it, and the cairn, flat ones on one another
      const laid = [],
        lay = (lx, lz, up, w, h, flat, tip = 0.14) => {
          const [a, b] = wl(lx, lz);
          laid.push([
            new T.Matrix4().compose(
              V(a, on(a, b) + up, b),
              new T.Quaternion().setFromEuler(new T.Euler(E(-tip, tip), E(0, 6.3), E(-tip, tip))),
              V(w * E(0.85, 1.2), h, w * E(0.85, 1.15)),
            ),
            flat,
          ]);
        };
      for (let k = 0; k < 17; k++) {
        const a = ((k + E(-0.25, 0.25)) / 17) * PI * 2,
          w = E(0.09, 0.16);
        lay(Math.cos(a) * 1.2, Math.sin(a) * 0.6, -0.02, w, w * E(0.6, 0.85));
      }
      for (const [lx, lz] of [
        [0.72, 0.16],
        [0.62, -0.2],
        [-0.76, 0.2],
        [-0.62, -0.24],
        [0.1, 0.3],
      ])
        lay(
          lx,
          lz,
          lerp(0.3, 0.12, Math.abs(lz) / 0.4) * (1 - sm(0.5, 1.3, Math.abs(lx))),
          E(0.06, 0.09),
          E(0.06, 0.08),
        );
      const CAIRN = [0.25, 0.225, 0.2, 0.185, 0.165, 0.15];
      let top = -0.03;
      CAIRN.forEach((w, k) => {
        const h = w * (k % 2 ? 0.72 : 0.92);
        lay(-1.42 + E(-0.025, 0.025), E(-0.025, 0.025), top, w * 0.86, h, true, 0.05);
        top += h * 0.6;
      });
      grave.add(rock0.laid(laid));
      const [hx, hz] = wl(-1.42, 0);
      gear('hat', hx, on(hx, hz) + top - 0.12, hz, turned(PI / 2 + f - 0.2, 0.1, 0.06), grave);
      const [cx, cz] = wl(-1.02, 0.5),
        cup = work();
      cup.put(
        'stone',
        lathe(
          [
            [0.001, 0.004],
            [0.03, 0],
            [0.036, 0.012],
            [0.047, 0.05],
            [0.046, 0.085],
            [0.05, 0.092],
            [0.045, 0.094],
            [0.04, 0.084],
            [0.041, 0.068],
            [0.001, 0.066],
          ],
          14,
        ),
        { at: [cx, on(cx, cz) - 0.004, cz], tint: 0xa86a4a },
      );
      cup.done(grave);
    }
  }
  // the beacon: a round watchtower on the butte, its head broken on one side, an iron basket for the fire, and at the rock's
  // foot what is left of the stair up to it
  const bx = BEACON[0],
    bz = BEACON[1],
    bt = TOP - 0.15;
  {
    put(new T.CylinderGeometry(2.0, 2.5, 7.4, 22), mStone, bx, bt + 3.7, bz);
    put(new T.CylinderGeometry(2.7, 2.7, 0.3, 22), mStoneD, bx, bt + 0.15, bz);
    put(new T.CylinderGeometry(2.3, 2.05, 0.5, 22), mStoneD, bx, bt + 7.5, bz);
    for (let k = 0; k < 10; k++) {
      if (k === 3 || k === 4) continue;
      const a = (k / 10) * PI * 2;
      put(
        new T.BoxGeometry(0.8, 0.7 - (k === 5 ? 0.3 : 0), 0.4),
        mStone,
        bx + Math.sin(a) * 2.05,
        bt + 8.05,
        bz + Math.cos(a) * 2.05,
        a,
      );
    } // merlons, some gone
    for (const [a, y] of [
      [2.6, 3.0],
      [-2.3, 5.2],
    ])
      put(new T.BoxGeometry(0.34, 0.9, 0.2), mDark, bx + Math.sin(a) * 2.24, bt + y, bz + Math.cos(a) * 2.24, a); // loops, toward the basin
    for (let k = 0; k < 3; k++) {
      const a = k * 2.094;
      stick(
        V(bx + Math.sin(a) * 0.7, bt + 7.7, bz + Math.cos(a) * 0.7),
        V(bx + Math.sin(a) * 0.5, bt + 9.2, bz + Math.cos(a) * 0.5),
        0.05,
        mIron,
      );
    }
    put(new T.CylinderGeometry(0.75, 0.5, 0.5, 12, 1, true), mIron, bx, bt + 9.3, bz);
    put(new T.TorusGeometry(0.75, 0.05, 6, 14), mIron, bx, bt + 9.55, bz, 0, PI / 2);
    for (let k = 0; k < 6; k++) {
      const x = 20.6 + k * 0.62,
        z = 46.6 + k * 0.55;
      put(new T.BoxGeometry(1.5, 0.3, 0.7), mStoneD, x, on(20.6, 46.6) + 0.1 + k * 0.42, z, 0.85);
    } // the first steps of the stair, which ends in air
  }
  // dry thorn trees, and scrub
  const thorn = (x, z, h, seed) => {
    const r = rng(seed),
      y = on(x, z) - 0.1,
      R2 = (a, b) => a + r() * (b - a);
    const limb = (p, dir, len, rad, depth) => {
      const e = p.clone().addScaledVector(dir, len);
      const geo = new T.CylinderGeometry(rad * 0.62, rad, len, 6);
      geo.translate(0, len / 2, 0);
      geo.applyQuaternion(qt.setFromUnitVectors(UP, dir));
      put(geo, mThorn, p.x, p.y, p.z);
      if (depth > 0)
        for (let k = 0, n = depth > 2 ? 2 : 3; k < n; k++) {
          const d2 = dir
            .clone()
            .add(V(R2(-0.8, 0.8), R2(-0.1, 0.5), R2(-0.8, 0.8)))
            .normalize();
          if (d2.y < 0.15) d2.y = 0.15;
          limb(e, d2.normalize(), len * R2(0.55, 0.8), rad * 0.62, depth - 1);
        }
    };
    limb(V(x, y, z), V(R2(-0.25, 0.25), 1, R2(-0.25, 0.25)).normalize(), h * 0.4, h * 0.045, 3);
    block(x, z, 0.35);
  };
  thorn(-12.5, -26.5, 4.2, 3);
  thorn(17.5, -31, 3.6, 5);
  thorn(-28.5, 6.5, 4.6, 8);
  thorn(20.5, 27.5, 4.0, 13);
  thorn(-11.5, 41, 3.4, 21);
  thorn(27.5, -6.5, 3.8, 34);
  {
    const blades = [];
    for (let k = 0; k < 9; k++) {
      const b = new T.ConeGeometry(0.03, 0.6, 3);
      b.translate(0, 0.3, 0);
      b.rotateZ(0.2 + (k % 3) * 0.16);
      b.rotateY(k * 0.7);
      blades.push(b);
    }
    const tuft = mergeGeometries(blades),
      n = 420,
      im = new T.InstancedMesh(tuft, mScrub, n),
      im2 = new T.InstancedMesh(tuft, mScrubD, n);
    let a = 0,
      b = 0;
    for (let i = 0; i < n * 2; i++) {
      const x = Q(-70, 70),
        z = Q(-75, 80),
        e = outside(x, z);
      if (e > 26 || (e < -1.5 && q() < 0.75)) continue;
      if (Math.max(gauss(x, z, 0, -42, 9), gauss(x, z, 16, -44, 6), gauss(x, z, -14, -39, 6)) > 0.35 + 0.3 * q())
        continue; // trodden bare in the picket
      const s = Q(0.5, 1.5) * (e < 0 ? 0.7 : 1);
      pv.set(x, hl(x, z) - 0.04, z);
      qt.setFromEuler(eu.set(0, Q(0, 6.3), 0));
      sv.set(s, s * Q(0.7, 1.4), s);
      if (i % 2) {
        if (a < n) im.setMatrixAt(a++, M4.compose(pv, qt, sv));
      } else if (b < n) im2.setMatrixAt(b++, M4.compose(pv, qt, sv));
    }
    im.count = a;
    im2.count = b;
    im.receiveShadow = im2.receiveShadow = true;
    g.add(im, im2);
  }
  // pebbles and small stones, everywhere
  {
    const list = [];
    for (let i = 0; i < 520; i++) {
      const x = Q(-60, 60),
        z = Q(-65, 72),
        [wd] = nearLine(WADI, x, z),
        s = wd < 6 ? Q(0.06, 0.3) : Q(0.04, 0.16);
      const ry = Q(0, 3);
      qt.setFromEuler(eu.set((Q(0, 3) - 1.5) * 0.15, ry * 2.1, (Q(0, 3) - 1.5) * 0.15));
      sv.set(s, s * Q(0.55, 0.85), s * Q(0.7, 1.2));
      pv.set(x, hl(x, z) - s * 0.12, z);
      list.push(new T.Matrix4().compose(pv, qt, sv));
    }
    rock0.stones(list);
  }
  for (const [mat, list] of parts) {
    const m = new T.Mesh(mergeGeometries(list), mat);
    m.castShadow = m.receiveShadow = mat.isMeshToonMaterial;
    g.add(m);
  }
  bench.done(g);

  // ---- the picket's fire gives light (at night it is what the camp is seen by); `fireK` is the sky's share of it, set by setDawn
  const pfl = new T.PointLight(0xff8a3c, 0, 16, 2);
  pfl.position.set(6.4, hl(6.4, -38.2) + 1.3, -38.2);
  g.add(pfl);
  // ---- the beacon's fire: unlit until a stage lights it (`light`)
  const n0 = scene.children.length;
  kit.fire(FRONT.x + bx, bt + 9.45, FRONT.z + bz, 3.4, { rate: 0.6 });
  const beaconG = new T.Group();
  for (const m of scene.children.slice(n0)) beaconG.add(m);
  scene.add(beaconG);
  const bl = new T.PointLight(0xff8a3c, 0, 70, 1.6);
  bl.position.set(FRONT.x + bx, bt + 10.5, FRONT.z + bz);
  scene.add(bl);
  let lit = 0;
  // light(on, k): k is how far it has caught, 0 to 1 (a stage runs it up to show the fire catching). Flames are sized through the numbers
  // the level reads each frame (userData.w, h).
  for (const { userData: q } of beaconG.children) {
    q.w0 = q.w * 1.12;
    q.h0 = q.h * 1.18; // (it has a wall round its foot, and is looked up at; any taller and the wide shot of it cuts off its top)
  }
  const light = (on2, k = 1) => {
    beaconG.visible = !!on2;
    lit = on2 ? k : 0;
    for (const { userData: q } of beaconG.children) {
      q.w = q.w0 * k;
      q.h = q.h0 * k;
    }
    if (!on2) bl.intensity = 0;
  };
  const camp = (o) => {
    if (o.night != null) nights(o.night);
    if (o.grave != null) grave.visible = !!o.grave;
  }; // what is set is changed; the rest is left
  // (`here`: it is this place he comes to, behind a black screen)
  const reset = (here) => {
    light(false);
    camp({ night: false, grave: false });
    if (here) for (const f of later.splice(0)) f();
  };
  const tmp = V(0, 0, 0);
  const update = (t, dt) => {
    pfl.intensity = 16 * api.fireK * (0.86 + Math.sin(t * 9 + 2) * 0.08 + Math.sin(t * 23) * 0.06);
    if (lit) {
      bl.intensity = 60 * lit * (0.86 + Math.sin(t * 9) * 0.08 + Math.sin(t * 23) * 0.06);
      if (Math.random() < dt * 8 * lit)
        FX.dust.emit(
          tmp.set(FRONT.x + bx + (Math.random() - 0.5), bt + 11.5, FRONT.z + bz + (Math.random() - 0.5)),
          1,
          0.4,
          0x2c2826,
          3.5,
          { grav: -1.6, spread: 0.3, up: 0.8 },
        );
    } // and its smoke
    // sand on the wind, low, across wherever he is
    const p = G.player.pos;
    if (Math.random() < dt * 9)
      FX.dust.emit(
        tmp
          .set(p.x + (Math.random() - 0.5) * 30, 0, p.z + (Math.random() - 0.5) * 30)
          .setY(height(tmp.x, tmp.z) + 0.1 + Math.random() * 0.5),
        1,
        0.3,
        0xd8c29a,
        2.4,
        { grav: -0.05, vx: 2.2, vz: -0.8, spread: 0.2, flat: 1 },
      );
  };
  light(false);
  const api = {
    group: g,
    obs,
    height,
    update,
    reset,
    light,
    camp,
    lines,
    fireK: 0.3,
    banners,
    beacon: [FRONT.x + bx, FRONT.z + bz],
    top: bt,
  };
  reset();
  return api;
}
