import * as T from 'three';
import { G } from '../core/game.js';
import { PI, clamp, lerp, rng } from '../core/util.js';
import { toon } from '../gfx/materials.js';
import { FX } from '../gfx/fx.js';
import { DECAL, decals } from '../gfx/decals.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { asleep, openArea, openSheet, rockSet } from './front.js';
import { DRIVERS } from '../actors/data.js';
import { block as block3, pole, work } from './craft.js';
import {
  DYES,
  bale,
  bedroll,
  bolt,
  cask,
  chest,
  hearth,
  jar,
  leftBed,
  looseHoop,
  looseStave,
  pot,
  sack,
  strap,
  wagon,
  yoke,
} from './wares.js';

// The wash (Act I, excursion 1, "the lost caravan"): a sixth site, out past the frontier on the road in from the deep desert.
// Coordinates are local: x east, z north, from WASH. Built the way the frontier is (circles of walkable ground, a heightfield,
// a router through the circles: front.js), and from its kit.
//   south   a gravel plain, where the squad comes up from the picket along the caravans' track
//   then    the track goes down into a dry wash that winds north between banks, with a pocket off its west side (the narrows)
//   north   a wider bend, and in it the caravan, stopped: three wagons, no beasts, no drivers, the goods still on them, the
//           water casks stove in. Tracks lead on north out of the wash and up over the dunes, deeper in.
// The bend has two states (owner, 9 Dec 2026: the chapter opens on the caravan before it was taken): what the squad finds,
// and (`before(true)`, resetWorld's `before`) the night before: camped, the third wagon on its wheels, the casks whole, a
// fire, the drivers asleep, the team lying down in the bay and one pair before the first wagon. What belongs to one state only is built into its own pieces.
export const WASH = { x: -330, z: -120 };
const sm = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const gauss = (x, z, cx, cz, s) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * s * s));

// the wash's line, and its bays (full depth inside r, then the bank)
const LINE = [
  [0, -36],
  [-3, -24],
  [-1, -12],
  [4, -2],
  [8, 8],
  [7, 19],
  [2, 29],
  [-3, 38],
];
const BAYS = [
  [-6.5, -14, 4.2],
  [12.5, 17.5, 4.8],
]; // the pocket in the narrows; the bend where the caravan stopped
const LLEN = LINE.reduce((l, p, i) => (i ? l + Math.hypot(p[0] - LINE[i - 1][0], p[1] - LINE[i - 1][1]) : 0), 0);
const along = (s) => {
  for (let i = 1; i < LINE.length; i++) {
    const a = LINE[i - 1],
      b = LINE[i],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s <= l || i === LINE.length - 1) return [lerp(a[0], b[0], s / l), lerp(a[1], b[1], s / l)];
    s -= l;
  }
  return LINE[0];
};
const nearLine = (x, z) => {
  let bd = 1e9,
    bs = 0,
    acc = 0;
  for (let i = 1; i < LINE.length; i++) {
    const a = LINE[i - 1],
      b = LINE[i],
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
const DISCS = [
  [0, -52, 12],
  [0.5, -40, 9],
  [0.4, -65, 7.5],
]; // the plain the track comes in over (the last: room behind where the squad sets out, each in his place)
for (let s = 0; s <= LLEN + 0.1; s += 5) DISCS.push([...along(Math.min(s, LLEN)), 6.4]); // the wash
for (const [x, z, r] of BAYS) DISCS.push([x, z, r + 2.6]);
const OPEN = openArea(DISCS, WASH),
  outside = OPEN.outside;
export const WAREA = OPEN.area,
  washRoute = OPEN.route;

// Where things are, for the stage (local): the three wagons (x, z, which way the front faces, and the one on its side), the casks
export const WAGONS = [
  [6.2, 10.6, PI + 0.22],
  [12.4, 16.6, PI - 0.62],
  [6.2, 24.0, PI + 0.95, 1],
];
export const CASKS = [7.6, 15.0];
export const JUMP = 1.3; // how high the jump down off a bank arcs (see `rims`)
export const TRACKS = [
  [3.5, 25.5],
  [0.5, 31],
  [-3.5, 38],
  [-6.5, 45],
  [-9, 53],
  [-12, 62],
]; // the drivers and the beasts, walked away north

function land(x, z) {
  let h =
    0.28 * Math.sin(x * 0.12 + 0.4) * Math.cos(z * 0.1 - 0.7) +
    0.13 * Math.sin(x * 0.29 + z * 0.23 + 2.1) +
    0.05 * Math.sin(x * 0.7 - z * 0.5);
  const [wd, ws] = nearLine(x, z);
  let e = wd - 4.8;
  for (const [bx, bz, br] of BAYS) e = Math.min(e, Math.hypot(x - bx, z - bz) - br);
  h -= 2.5 * sm(0, 14, ws) * (1 - sm(0, 4.4, e)); // the wash, cut in gradually from where the track comes down into it
  h -= 0.4 * gauss(x, z, 0, -50, 12); // the plain dips a little toward its middle
  const o = outside(x, z),
    s = 0.5 + 0.5 * Math.sin(x * 0.06 + 0.4) * Math.cos(z * 0.05 + 1.2),
    open = 1 - 0.7 * gauss(x, z, 0, -60, 22);
  h += sm(-1.5, 7, o) * (1.2 + 4.2 * s) * open; // the edge of the walkable ground: a bank, a dune face
  h +=
    sm(8, 45, o) *
    (2.8 * Math.sin(x * 0.05 + z * 0.025) + 2.2 * Math.sin(z * 0.065 - x * 0.03 + 1) + 0.9 * Math.sin(x * 0.14) + 1.8); // and dunes beyond
  h += 3.2 * sm(40, 56, z) * gauss(x, 0, -8, 0, 22); // the big dune the tracks go up and over, north of the wash
  return h;
}

export function buildWash(scene, kit) {
  const g = new T.Group();
  g.position.set(WASH.x, 0, WASH.z);
  scene.add(g);
  const afterG = new T.Group(),
    beforeG = new T.Group();
  g.add(afterG, beforeG);
  beforeG.visible = false; // the two states of the bend (see the top)
  const q = rng(7272),
    Q = (a, b) => a + q() * (b - a),
    obs = [];
  const block = (x, z, r) => obs.push({ x: WASH.x + x, z: WASH.z + z, r });
  const V = (x, y, z) => new T.Vector3(x, y, z),
    UP = V(0, 1, 0);

  // ---- the ground: paler and stonier than the frontier's, a gravel floor in the wash, the caravans' track worn into it
  const SAND = new T.Color(0xfff4e0),
    GRAVEL = new T.Color(0xa89c8a),
    ROCK = new T.Color(0xb48a6c),
    PALE = new T.Color(0xfff2d8),
    TRACK = new T.Color(0x9a8c78),
    c2 = new T.Color();
  const trackD = (x, z) => {
    const [wd, ws] = nearLine(x, z);
    return ws < 0.5 ? Math.abs(x - lerp(0, 0.5, clamp((z + 64) / 24, 0, 1))) : wd + 0.4 * Math.sin(ws * 0.4);
  }; // where the wheels have run: up the plain, then down the bed
  const hl = openSheet(g, land, (x, z, sl, c) => {
    const [wd, ws] = nearLine(x, z),
      e = outside(x, z),
      blot = 0.5 + 0.5 * Math.sin(x * 0.27 + Math.sin(z * 0.19) * 2) * Math.cos(z * 0.31 - Math.sin(x * 0.11) * 2);
    const bed = sm(2, 14, ws) * (1 - sm(4.5, 8.5, wd));
    c.copy(SAND).lerp(PALE, 0.55 * blot * sm(2, 20, e));
    c.lerp(
      c2.copy(GRAVEL).multiplyScalar(0.84 + 0.22 * blot),
      Math.max(bed * 0.85, 0.5 * (1 - blot) * (1 - sm(-2, 6, e))),
    );
    c.lerp(TRACK, 0.35 * (1 - sm(0.6, 1.8, trackD(x, z))) * (1 - sm(-1, 3, e)));
    c.lerp(ROCK, clamp((sl - 0.4) * 2.6, 0, 0.85) * (1 - sm(10, 30, e)));
  });
  const height = (wx, wz) => hl(wx - WASH.x, wz - WASH.z);

  // ---- rock: heavy along the wash's banks, scattered on the plain, half buried out on the dunes
  const nRock = g.children.length;
  const rock0 = rockSet(g, hl, q, block),
    rocks = [],
    rock = (x, z, r, o) => {
      rocks.push([x, z, r]);
      rock0(x, z, r, o);
    };
  rock.done = rock0.done; // (kept: where someone can stand on a bank, clear of them)
  for (let i = 0; i < DISCS.length; i++) {
    const [cx, cz, cr] = DISCS[i],
      n = Math.round((cr * 2 * PI) / 2.4);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * PI * 2 + Q(-0.1, 0.1),
        x = cx + Math.sin(a) * (cr + 1.3),
        z = cz + Math.cos(a) * (cr + 1.3);
      if (outside(x, z) < 1.1) continue;
      const [wd, ws] = nearLine(x, z),
        bank = wd < 11 && ws > 8 && !(z > 40 && x < 4); // (not across the way the tracks go out)
      if (q() > (bank ? 0.92 : 0.5)) continue;
      const r = bank ? Q(1.4, 2.7) : Q(0.7, 1.9);
      rock(x + Q(-0.5, 0.5), z + Q(-0.5, 0.5), r, {
        kind: bank ? ((q() * 2) | 0) + 2 * (q() < 0.6 ? 1 : 0) : undefined,
        sy: bank ? Q(0.9, 1.7) : undefined,
      });
      if (q() < 0.45) rock(x + Math.sin(a) * r * 1.1 + Q(-1, 1), z + Math.cos(a) * r * 1.1 + Q(-1, 1), r * Q(0.4, 0.7));
    }
  }
  // standing in the open, to fight round (each with room to pass on both sides)
  for (const [x, z, r] of [
    [-5, -47, 1.0],
    [6, -55, 1.2],
    [3.5, -30, 0.8],
    [1.8, -15.5, 0.9],
    [-9.2, -15.5, 1.1],
    [7.5, 1.5, 0.9],
    [-0.5, 31.5, 0.8],
  ])
    rock(x, z, r, { solid: true });
  for (let i = 0; i < 80; i++) {
    const a = Q(0, 6.3),
      d = Q(28, 95),
      x = Math.sin(a) * d,
      z = Math.cos(a) * d - 6;
    if (outside(x, z) > 7) rock(x, z, Q(0.6, 3.4), { sy: Q(0.5, 1.0) });
  }
  rock.done();
  // Places up on the banks of the narrows where someone can stand against the sky and jump down into the bed (the Veiled, on
  // the way back: story/chapters/caravan.js). Each: where he stands [x, z], how far that is above the ground there (he may be standing on a
  // rock: its top is found by `top`), where he lands [x, z], and which bank (-1 west, 1 east); local. The top
  // must be level enough to stand on, and the jump (JUMP: its arc and the same curve as Enemy's vault) must clear every rock.
  const rims = [],
    stones = g.children.slice(nRock);
  // The height of whatever stands highest at (x, z), local: the ground, or a rock's top. (Also returned: the stage's cameras use it to
  // keep a rock out of the near part of a shot.)
  // Asked some forty thousand times below, so not of three.js's ray, which goes through every face of every rock (a seventh of the whole
  // load, 29 Dec 2026): each rock is listed in the square metres it covers, and has its upper faces laid out (nine numbers each) the first time
  // one of those is asked about.
  const rocksAt = new Map(),
    cell = (x, z) => Math.floor(x) * 4096 + Math.floor(z);
  const facesOf = (r) => {
    const p = r.geo.attributes.position,
      index = r.geo.index,
      f = [],
      v = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
    for (let i = 0; i < (index || p).count; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, index ? index.getX(i + k) : i + k).applyMatrix4(r.at);
      const [a, b, c] = v;
      if ((b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) > 0)
        f.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
    return new Float64Array(f);
  };
  const top = (x, z) => {
    let y = hl(x, z);
    for (const r of rocksAt.get(cell(x, z)) || []) {
      const f = (r.faces ||= facesOf(r));
      for (let i = 0; i < f.length; i += 9) {
        const ax = f[i] - x,
          az = f[i + 2] - z,
          bx = f[i + 3] - x,
          bz = f[i + 5] - z,
          cx = f[i + 6] - x,
          cz = f[i + 8] - z,
          u = bz * cx - bx * cz,
          v = cz * ax - cx * az,
          w = az * bx - ax * bz; // (how much of each corner there is in the point)
        if (u >= 0 && v >= 0 && w >= 0) y = Math.max(y, (u * f[i + 1] + v * f[i + 4] + w * f[i + 7]) / (u + v + w));
      }
    }
    return y;
  };
  {
    const ball = new T.Sphere();
    for (const im of stones)
      for (let i = 0; i < im.count; i++) {
        const r = { geo: im.geometry, at: new T.Matrix4(), faces: null };
        im.getMatrixAt(i, r.at);
        if (!r.geo.boundingSphere) r.geo.computeBoundingSphere();
        const { center: c, radius } = ball.copy(r.geo.boundingSphere).applyMatrix4(r.at);
        for (let x = Math.floor(c.x - radius); x <= c.x + radius; x++)
          for (let z = Math.floor(c.z - radius); z <= c.z + radius; z++) {
            const k = cell(x, z);
            if (!rocksAt.has(k)) rocksAt.set(k, []);
            rocksAt.get(k).push(r);
          }
      }
    for (let s = 0; s < LLEN; s += 0.6) {
      const [ax, az] = along(s),
        [bx2, bz2] = along(Math.min(LLEN, s + 0.5));
      if (az < -31 || az > -4) continue;
      const tl = Math.hypot(bx2 - ax, bz2 - az) || 1,
        nx = (bz2 - az) / tl,
        nz = -(bx2 - ax) / tl;
      for (const side of [-1, 1]) {
        let land = null,
          best = null;
        for (let d = 2; d < 15; d += 0.3) {
          const x = ax + nx * side * d,
            z = az + nz * side * d,
            o = outside(x, z);
          if (o < -2.4) {
            land = [x, z];
            continue;
          }
          if (o < 0.6 || !land) continue;
          if (o > 6) break;
          const y = top(x, z),
            flat = Math.max(
              ...[
                [0.3, 0],
                [-0.3, 0],
                [0, 0.3],
                [0, -0.3],
              ].map(([u, v]) => Math.abs(top(x + u, z + v) - y)),
            ),
            h = y - hl(x, z),
            drop = y - hl(...land);
          if (flat > 0.22 || drop < 2.2 || drop > 6.5) continue;
          let ok = true;
          for (let k = 0.1; k < 0.95; k += 0.1) {
            const px = lerp(x, land[0], k),
              pz = lerp(z, land[1], k);
            if (hl(px, pz) + h * (1 - k * k) + Math.sin(PI * k) * JUMP < top(px, pz) + 0.15) ok = false;
          }
          if (ok && (!best || drop > best.drop)) best = { at: [x, z], h, to: land, drop, side: nx * side < 0 ? -1 : 1 };
        }
        if (best && !rims.some((r) => Math.hypot(r.at[0] - best.at[0], r.at[1] - best.at[1]) < 2.6)) rims.push(best);
      }
    }
    // The east bank at the narrows' north mouth is one steep face, and the search above finds nothing on it: every place it has is
    // on the west. (19 Dec 2026: the Veiled come down across the mouth from both banks.) Here a place is a rock's top on that
    // face, level enough to stand on; the landing is the nearest of the bed below. `east`: found this way.
    for (let z = -3; z >= -9.5; z -= 0.5)
      for (let x = 7; x <= 11; x += 0.5) {
        const y = top(x, z),
          h = y - hl(x, z);
        if (
          Math.max(
            ...[
              [0.3, 0],
              [-0.3, 0],
              [0, 0.3],
              [0, -0.3],
            ].map(([u, v]) => Math.abs(top(x + u, z + v) - y)),
          ) > 0.3 ||
          rims.some((r) => Math.hypot(r.at[0] - x, r.at[1] - z) < 2.0)
        )
          continue;
        const land = [3.5 + (z + 7) * 0.5, z + 0.5],
          drop = y - hl(...land);
        if (drop < 2.2 || drop > 6.5) continue;
        let ok = true;
        for (let k = 0.1; k < 0.95; k += 0.1) {
          const px = lerp(x, land[0], k),
            pz = lerp(z, land[1], k);
          if (hl(px, pz) + h * (1 - k * k) + Math.sin(PI * k) * JUMP < top(px, pz) + 0.15) ok = false;
        }
        if (ok) rims.push({ at: [x, z], h, to: land, drop, side: 1, east: true });
      }
  }

  // ---- mesas on the skyline, and the far butte the tracks are heading for
  kit.into(g, () => {
    kit.mesa(-62, 40, 13, 21, { sx: 1.3, ry: 0.4 });
    kit.mesa(58, 26, 10, 17, { sx: 1.1, ry: 1.3, tilt: 0.2, ta: 1 });
    kit.mesa(-48, -40, 9, 14, { sx: 0.9, ry: 2.2 });
    kit.mesa(42, -62, 14, 15, { sx: 1.7, ry: 0.2 });
    kit.mesa(-30, 104, 15, 24, { sx: 1.5, ry: 0.6, tilt: 0.2, ta: 2 });
    kit.mesa(26, 96, 16, 19, { sx: 1.6, ry: -0.4, tilt: 0.25, ta: PI });
  });

  // ---- everything that never moves, merged one mesh a material
  const parts = new Map(),
    partsB = new Map(),
    M4 = new T.Matrix4(),
    eu = new T.Euler(),
    qt = new T.Quaternion();
  let into = parts; // which pieces what is put goes into: always there (parts), or only the night before (partsB)
  const put = (geo, mat, m) => {
    if (geo.index) geo = geo.toNonIndexed();
    if (m) geo.applyMatrix4(m);
    (into.get(mat) || into.set(mat, []).get(mat)).push(geo);
  };
  const at = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, base) => {
    geo = geo.clone ? geo.clone() : geo;
    geo.applyMatrix4(M4.makeRotationFromEuler(eu.set(rx, ry, rz, 'YXZ')));
    geo.translate(x, y, z);
    put(geo, mat, base);
  };
  const mScrub = toon(0x8a8a52),
    mScrubD = toon(0x6c6440),
    mThorn = toon(0x5a4a38);
  // What people brought here is made on benches (craft.js, wares.js), one for what is always there and one for each of the two states:
  // whatever lies on one of them is one shape for each stuff it is made of.
  const bench = work(),
    benchA = work(),
    benchB = work();
  // over(W, x, z, ry, fn): lay down what `fn` puts on that bench at a place of the ground. `fn` is given how high the ground is about it there
  const over = (W, x, z, ry, fn, up = 0, rx = 0, rz = 0) => {
    const y = hl(x, z),
      s = Math.sin(ry),
      c = Math.cos(ry);
    W.at(x, y + up, z, ry, () => fn((u, v) => hl(x + u * c + v * s, z - u * s + v * c) - y), rx, rz);
  };

  // A wagon (wares.js), its front toward +z before it is turned; the pole lies on the ground where the team was cut loose. `side`: on its side.
  const stand = (x, z, ry, side) => {
    const m = new T.Matrix4().compose(
      V(x, hl(x, z), z),
      new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)),
      V(1, 1, 1),
    );
    if (side) m.multiply(new T.Matrix4().makeTranslation(0.9, 1.18, 0)).multiply(new T.Matrix4().makeRotationZ(1.47)); // rolled onto its left side: the wheels on that side lie on the ground
    return m;
  };
  const [A, B, C] = WAGONS;
  const SACKING = [0xc4a26a, 0xb0946a, 0xcdb184],
    PAINT = [0x4d7288, 0x6e7a48, 0x9a5a34],
    Wc = stand(...C.slice(0, 3), true);
  bench.within(stand(...A), (W) => wagon(W, { tilt: 2.9, pole: -0.4, seed: 1, paint: PAINT[0] }));
  bench.within(stand(...B), (W) => wagon(W, { tilt: 1.2, pole: 0.5, seed: 2, paint: PAINT[1], stripe: 0x2f4a6a }));
  benchA.within(Wc, (W) => wagon(W, { pole: false, seed: 3, paint: PAINT[2], stripe: 0x3a5a4a, gone: 3 }));
  benchB.within(stand(...C.slice(0, 3)), (W) =>
    wagon(W, { tilt: 2.2, pole: -0.2, seed: 3, paint: PAINT[2], stripe: 0x3a5a4a }),
  ); // (on its side, or the night before on its wheels)
  for (const [x, z, ry] of WAGONS) {
    const s = Math.sin(ry),
      c = Math.cos(ry);
    for (const k of [-1.3, 0, 1.3]) block(x + s * k, z + c * k, 1.25);
  }
  // On the beds, what they carried: nobody has touched it. (Bolts of cloth lie side by side, never end to end on one axis: two
  // there shared a surface and flickered, owner, 16 Dec 2026.)
  {
    const onBed = (W, w, list) =>
      W.within(stand(...w.slice(0, 3)), () =>
        list.forEach(([kind, px, pz, s, r2, up = 0], i) => {
          const y = 1.06 + up;
          if (kind === 'crate')
            W.at(px, y, pz, r2, () =>
              chest(W, s, s, s, { seed: i + 1, tint: 0x9c7a54, dark: 0x6e5138, k: 0.95 + (i % 3) * 0.08 }),
            );
          else if (kind === 'sack') W.at(px, y, pz, r2, () => sack(W, s * 0.86, { seed: i + 2, tint: SACKING[i % 3] }));
          else if (kind === 'bale') W.at(px, y, pz, r2, () => bale(W, 0.62, 0.44, 0.9, { seed: i + 3 }));
          else if (kind === 'bolt') W.at(px, y, pz, 0, () => bolt(W, 0.15, 1.3, { tint: DYES[r2], seed: i }));
        }),
      );
    onBed(bench, A, [
      ['crate', -0.4, 0.9, 0.6, 0.1],
      ['crate', 0.35, 0.95, 0.5, -0.2],
      ['crate', -0.35, 0.95, 0.45, 0.3, 0.6],
      ['sack', 0.35, 0.1, 0.32, 0.4],
      ['sack', -0.35, 0.0, 0.3, 1.1],
      ['sack', 0, -0.6, 0.34, 2],
      ['bale', 0, -1.3, 0, 0.1],
    ]);
    onBed(bench, B, [
      ['bale', -0.36, 1.2, 0, 0],
      ['bale', 0.36, 1.2, 0, 0.06],
      ['bale', 0, 1.15, 0, -0.1, 0.44],
      ['bolt', -0.17, -0.1, 0, 0],
      ['bolt', 0.17, -0.05, 0, 1],
      ['bolt', 0, -0.08, 0, 2, 0.24],
      ['crate', 0.3, -1.1, 0.55, 0.2],
      ['sack', -0.4, -1.2, 0.3, 0],
    ]);
    onBed(benchB, C, [
      ['crate', -0.4, 1.0, 0.55, 0.4],
      ['crate', 0.35, 0.9, 0.5, 1.1],
      ['sack', 0.35, 0.1, 0.3, 0.3],
      ['sack', -0.35, 0.0, 0.32, 2],
      ['bolt', -0.17, -0.62, 0, 1],
      ['bolt', 0.17, -0.66, 0, 3],
      ['sack', -0.3, -1.4, 0.28, 1],
      ['sack', 0.3, -1.35, 0.3, 0.6],
    ]);
  } // (what spills from it, the night before still on its bed)
  // the one on its side has spilled its load across the bed of the wash
  {
    const [x, z, ry] = C,
      W = benchA,
      s = Math.sin(ry),
      c = Math.cos(ry),
      ox = -c,
      oz = s; // out from its bed, which faces across the wash now that it lies on its side
    const spill = (u, v) => [x + s * u + ox * v, z + c * u + oz * v];
    for (const [u, v, k, sz, r2] of [
      [-1.0, 1.6, 'crate', 0.55, 0.4],
      [0.3, 1.9, 'crate', 0.5, 1.1],
      [1.2, 2.2, 'sack', 0.3, 0.3],
      [-0.2, 2.6, 'bolt', 0, 1],
      [0.8, 3.0, 'bolt', 0, 3],
      [-1.4, 2.4, 'sack', 0.32, 2],
      [1.7, 1.5, 'jar', 0.55, 0],
      [2.1, 2.1, 'jar', 0.45, 0],
      [-0.6, 3.3, 'sack', 0.28, 1],
    ]) {
      const [px, pz] = spill(u, v);
      if (k === 'crate')
        over(
          W,
          px,
          pz,
          r2,
          () => chest(W, sz, sz, sz, { seed: r2 * 9, tint: 0x9c7a54, dark: 0x6e5138 }),
          -0.03,
          Q(-0.1, 0.1),
          Q(-0.1, 0.1),
        );
      else if (k === 'sack')
        over(W, px, pz, r2, () => sack(W, sz * 0.86, { seed: r2 * 7, tint: SACKING[(r2 % 3) | 0] }), -0.02);
      else if (k === 'bolt')
        over(W, px, pz, r2 + 0.4, (ground) =>
          bolt(W, 0.15, 1.3, { tint: DYES[r2 % 4], seed: r2, loose: 0.9 + r2 * 0.25, ground }),
        );
      else if (k === 'jar')
        over(
          W,
          px,
          pz,
          0.4 + sz * 3,
          () => jar(W, sz * 1.6, { lying: true, seed: sz * 9, tint: sz > 0.5 ? 0xa3694a : 0x8f6650 }),
          -0.02,
        );
    }
    for (const [u, v, r] of [
      [-0.6, 1.9, 0.75],
      [0.9, 2.4, 0.7],
    ]) {
      const [bx, bz] = spill(u, v);
      block(bx, bz, r);
    }
  }
  // ---- the water: every cask stove in where it stood behind the first wagon, the staves thrown about, the hoops lying flat, and
  // a dark stain where the sand drank it
  {
    const [cx, cz] = CASKS;
    for (const [x, z, left, ry, down] of [
      [0, 0, 0.42, 0],
      [0.9, 0.5, 0.34, 1],
      [-0.7, 0.7, 0.62, 0.6, 1],
      [0.4, -0.9, 0.28, 2],
    ])
      over(
        benchA,
        cx + x,
        cz + z,
        ry,
        (_, W = benchA) => {
          const it = () => cask(W, { broken: left, seed: 3 + ry * 5 });
          if (down) W.at(0.26, 0.35, 0, 0, it, 0, PI / 2 - 0.06);
          else it();
        },
        -0.03,
      ); // what is left standing of each: broken off short
    for (let k = 0; k < 22; k++) {
      const a = Q(0, 6.3),
        d = Q(0.4, 2.6),
        x = cx + Math.sin(a) * d,
        z = cz + Math.cos(a) * d,
        l = Q(0.5, 0.85),
        rx = Q(-0.1, 0.1),
        ry = Q(0, 6.3),
        rz = Q(-0.2, 0.2);
      over(benchA, x, z, ry, () => looseStave(benchA, l, { seed: k, k: 0.8 + (k % 5) * 0.07 }), 0.004, rx, rz);
    }
    for (let k = 0; k < 6; k++) {
      const x = cx + Q(-2, 2),
        z = cz + Q(-1.6, 1.8),
        rx = Q(-0.15, 0.15),
        rz = Q(-0.15, 0.15);
      over(benchA, x, z, 0, () => looseHoop(benchA), 0.012, rx, rz);
    }
    block(cx, cz, 1.0);
    const wet = decals(DECAL.soft, 0x5a4634, 0.6, hl);
    wet.at(cx + 0.2, cz + 0.3, 5.2, 4.4, 0.4);
    wet.at(cx - 1.4, cz + 1.8, 2.6, 2.2, 1.6);
    wet.done(afterG);
    // the night before: the same casks whole, lidded and hooped, standing where they will be broken; one on its side on chocks, tapped
    for (const [x, z, ry] of [
      [0, 0, 0],
      [0.78, 0.42, 1],
      [-0.74, 0.55, 0.6],
      [0.42, -0.78, 2],
    ])
      over(benchB, cx + x, cz + z, ry, () => cask(benchB, { seed: 3 + ry * 5 }));
    over(benchB, cx - 0.2, cz + 1.5, 0.3, (_, W = benchB) => {
      W.at(0.45, 0.45, 0, 0, () => cask(W, { seed: 9 }), 0, PI / 2);
      for (const k of [-0.28, 0.28])
        for (const e of [-1, 1])
          W.put('wood', block3(0.11, 0.13, 0.2, 0.014), {
            at: [k, 0.06, e * 0.24],
            turn: [e * 0.5, 0, 0],
            tint: 0x64492f,
          });
      W.put('wood', pole(V(0.44, 0.2, 0), V(0.56, 0.19, 0), 0.026, 0.02, 7), { tint: 0xb08a58 });
      W.put('wood', pole(V(0.52, 0.17, 0), V(0.52, 0.27, 0), 0.011, 0.013, 6), { tint: 0x64492f });
    });
  }
  // where they slept: a ring of stones and cold ash, a pot on its side, bedrolls, and harness lying where the team was cut out of it
  {
    const fx = 3.4,
      fz = 15.2;
    const ring = Array.from({ length: 8 }, (_, i) => [i * 0.79, Q(0.12, 0.18)]);
    // (its stones are the same ones both days; cold, there is the ash and what did not burn)
    for (const [W, cold] of [
      [benchA, true],
      [benchB, false],
    ])
      over(W, fx, fz, 0, (ground) =>
        hearth(W, 0.55, ring, { ground, cold, sticks: cold ? 4 : 5, long: cold ? 0.42 : 0.6, thick: 0.052, seed: 2 }),
      );
    over(benchA, fx + 0.9, fz - 0.4, 0.5, () => pot(benchA, 1, { lying: true }), -0.02);
    [
      [6.1, 15.4, 0.3],
      [2.2, 17.4, 2.0],
      [5.4, 18.2, 1.2],
    ].forEach(([x, z, ry], i) => {
      const wool = [0x4a525a, 0x6a3a2e, 0x4c4838, 0x5c4a3a][(q() * 4) | 0],
        s = Math.sin(ry),
        c = Math.cos(ry);
      over(benchA, x + s * 1.1, z + c * 1.1, ry, (ground) => leftBed(benchA, { tint: wool, seed: i + 1, ground }));
      over(
        benchA,
        x + s * 0.1,
        z + c * 0.1,
        ry + PI / 2,
        () => bedroll(benchA, 0.13, 0.6, { tint: 0x7a6a50, seed: i }),
        -0.01,
      );
    }); // a bed each, left as it was got out of, and what was under its head
    // ---- the night before: the fire low on its coals with the pot in the edge of them (a tripod over the fire stood between the drover's face
    // and anyone looking at him from the north), the drivers asleep round it, and a bale on its south side where the drover sits up keeping
    // it in (SEAT in story/helpers.js: hips at 0.53 m)
    over(benchB, fx - 0.62, fz + 0.18, 0.4, () => pot(benchB, 1), -0.02);
    over(benchB, fx, fz - 1.3, PI / 2 + 0.08, () => bale(benchB, 0.62, 0.43, 0.9, { seed: 6 }), -0.02);
    block(fx, fz, 0.8);
    for (const [x, z, ry] of [
      [A[0] + Math.sin(A[2]) * 4.6, A[1] + Math.cos(A[2]) * 4.6, A[2]],
      [B[0] + Math.sin(B[2]) * 4.6, B[1] + Math.cos(B[2]) * 4.6, B[2] + 0.3],
    ]) {
      // a yoke and its traces, cut
      over(bench, x, z, ry, () => yoke(bench, { seed: x }), -0.02);
      for (const s of [-1, 1]) {
        const pts = Array.from({ length: 7 }, (_, i) => {
          const u = i / 6,
            a = ry + s * 0.3 + 0.35 * Math.sin(u * 5 + s),
            px = x + Math.cos(ry) * s * 0.5 + Math.sin(a) * 1.6 * u,
            pz = z - Math.sin(ry) * s * 0.5 + Math.cos(a) * 1.6 * u;
          return V(px, hl(px, pz) + 0.02 + (i ? 0 : 0.05), pz);
        });
        strap(bench, pts, { w: 0.045 });
      }
    }
  }

  // ---- the night before: the team lying down in the bay behind the second wagon, legs folded under, one with its head up.
  // An ox: a long barrel of a body, a hump over the shoulders, the neck and a heavy head, short curved horns, the near legs
  // folded under and showing, a tail laid along the sand. `up`: how far the head is raised (0, chin on the sand; 1, up).
  into = partsB;
  {
    const HIDE = [toon(0x5a4232), toon(0x463426), toon(0x684e3a), toon(0x3a2c22)],
      mMuz = toon(0x2e2622),
      mHorn = toon(0xb8ac94),
      mHoof = toon(0x2a2420);
    const ell = (sx, sy, sz, n = 14) => {
      const e = new T.SphereGeometry(1, n, Math.round(n * 0.6));
      e.scale(sx, sy, sz);
      return e;
    };
    const ox = (x, z, ry, s, k, up) => {
      const Wm = new T.Matrix4().compose(
          V(x, hl(x, z) - 0.02, z),
          new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)),
          V(s, s, s),
        ),
        p = (geo, mat, lx, ly, lz, rx = 0, r2 = 0, rz = 0) => at(geo, mat, lx, ly, lz, rx, r2, rz, Wm),
        hide = HIDE[k];
      p(ell(0.47, 0.42, 1.02), hide, 0.04, 0.44, 0, 0, 0, 0.06); // the body, settled a little to one side
      p(ell(0.34, 0.24, 0.42), hide, 0.02, 0.8, 0.5, 0.15); // the hump over the shoulders
      p(ell(0.44, 0.38, 0.52), hide, 0.14, 0.38, -0.62); // the haunch, the hind leg folded under it
      p(ell(0.13, 0.09, 0.42, 10), hide, 0.5, 0.1, -0.42, 0, 0.35);
      p(new T.CylinderGeometry(0.06, 0.07, 0.12, 8), mHoof, 0.6, 0.08, -0.06, PI / 2, 0.35); // the near hind leg and its hoof
      for (const sx of [-1, 1]) {
        p(ell(0.1, 0.08, 0.34, 10), hide, sx * 0.22, 0.08, 0.98, 0, sx * -0.12);
        p(new T.CylinderGeometry(0.055, 0.06, 0.1, 8), mHoof, sx * 0.25, 0.07, 1.3, PI / 2);
      } // forelegs folded forward under the chest
      p(ell(0.04, 0.04, 0.5, 6), hide, -0.18, 0.12, -1.25, 0.25, 0.5); // the tail, laid along the sand
      const hy = lerp(0.28, 0.78, up),
        hz = lerp(1.62, 1.42, up),
        pitch = lerp(1.15, 0.35, up); // the neck from the shoulders down and forward to the head
      p(ell(0.25, 0.26, 0.44), hide, 0.02, lerp(0.52, 0.74, up), 1.02, lerp(0.55, -0.15, up));
      p(ell(0.2, 0.22, 0.17), hide, 0.0, lerp(0.42, 0.68, up), lerp(1.34, 1.22, up), 0.3); // the dewlap under the neck
      const H = new T.Matrix4().compose(
          V(0.02, hy, hz),
          new T.Quaternion().setFromEuler(new T.Euler(pitch, 0.12, 0)),
          V(1, 1, 1),
        ),
        ph = (geo, mat, lx, ly, lz, rx = 0, r2 = 0, rz = 0) => {
          geo.applyMatrix4(M4.makeRotationFromEuler(eu.set(rx, r2, rz, 'YXZ')));
          geo.translate(lx, ly, lz);
          geo.applyMatrix4(H);
          put(geo, mat, Wm);
        };
      ph(ell(0.17, 0.19, 0.27), hide, 0, 0, 0);
      ph(ell(0.13, 0.13, 0.13), mMuz, 0, -0.05, 0.25); // the head, and the dark muzzle
      for (const sx of [-1, 1]) {
        ph(ell(0.1, 0.035, 0.06, 8), hide, sx * 0.2, 0.06, -0.12, 0, 0, sx * -0.3); // the ears, out to the side
        const hn = new T.ConeGeometry(0.035, 0.22, 7);
        hn.translate(0, 0.11, 0);
        hn.rotateZ(sx * -1.05);
        hn.rotateX(-0.35);
        ph(hn, mHorn, sx * 0.12, 0.14, -0.08);
      } // short horns, out and up
    };
    for (const [x, z, ry, s, k, up] of [
      [15.9, 19.4, -2.4, 1.0, 0, 0.85],
      [14.0, 21.6, -1.9, 0.95, 1, 0.1],
      [16.8, 15.6, -2.9, 1.05, 2, 0.55],
      [11.4, 22.2, -1.4, 0.9, 3, 0.2],
      [17.1, 22.2, -2.1, 0.95, 1, 0.7],
      [13.4, 12.6, -0.4, 1.0, 0, 0.3],
      [8.9, 8.1, 1.75, 1.0, 2, 0.95],
      [10.7, 9.9, 1.3, 0.95, 0, 0.25],
    ])
      ox(x, z, ry, s, k, up);
  } // (the last two side on to the way the squad comes in, where the night's first shot sees them)
  into = parts;

  // ---- the tracks: many feet, and the beasts led among them, out of the bend and away north up the wash and over the dune
  {
    const pr = decals(DECAL.prints, 0x5a4634, 0.95, hl),
      drag = decals(DECAL.soft, 0x9a8a72, 0.32, hl);
    for (let i = 1; i < TRACKS.length; i++) {
      const [ax, az] = TRACKS[i - 1],
        [bx, bz] = TRACKS[i],
        l = Math.hypot(bx - ax, bz - az),
        h = Math.atan2(bx - ax, bz - az);
      for (let s = 0; s < l; s += 1.7) {
        const u = s / l,
          x = lerp(ax, bx, u),
          z = lerp(az, bz, u);
        for (let k = 0; k < 4; k++) {
          const o = (k - 1.5) * 0.85 + Q(-0.25, 0.25);
          pr.at(
            x + Math.cos(h) * o + Q(-0.2, 0.2),
            z - Math.sin(h) * o + Q(-0.2, 0.2),
            0.9,
            3.4,
            h + PI + Q(-0.12, 0.12),
            0.04 + k * 0.004,
          );
        }
        if (s % 3.4 < 1.7) drag.at(x + Q(-0.6, 0.6), z, Q(1.8, 2.8), 3.4, h + PI, 0.03);
      }
    } // trodden: many feet, and the beasts led among them
    // and around the wagons, everyone's: where they stood, and were made to walk
    for (let k = 0; k < 26; k++) {
      const x = Q(-1, 13),
        z = Q(9, 25),
        a = Q(0, 6.3);
      if (outside(x, z) > -1) continue;
      pr.at(x, z, 0.9, 3.4, a, 0.04);
    }
    pr.done(afterG);
    drag.done(afterG);
  } // (none of it the night before)
  // the caravans' road: old ruts up the plain and down the bed of the wash
  {
    // (the brown of the sand in its own shade: they were grey, and lay on it like chalk; close to a low lens, like a strip of film)
    const ruts = decals(DECAL.ruts, 0x7a5a36, 0.45, hl);
    const pts = [[0.5, -64], [0.3, -50], [0, -40], ...LINE.slice(1, 5)];
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1],
        [bx, bz] = pts[i],
        l = Math.hypot(bx - ax, bz - az),
        h = Math.atan2(bx - ax, bz - az);
      for (let s = 0; s < l; s += 3) ruts.at(lerp(ax, bx, s / l), lerp(az, bz, s / l), 2.3, 3.4, h + PI, 0.03);
    }
    ruts.done(g);
  }

  // ---- dry thorn trees, scrub and stones
  const thorn = (x, z, h, seed) => {
    const r = rng(seed),
      y = hl(x, z) - 0.1,
      R2 = (a, b) => a + r() * (b - a);
    const limb = (p, dir, len, rad, depth) => {
      const e = p.clone().addScaledVector(dir, len);
      const geo = new T.CylinderGeometry(rad * 0.62, rad, len, 6);
      geo.translate(0, len / 2, 0);
      geo.applyQuaternion(qt.setFromUnitVectors(UP, dir));
      geo.translate(p.x, p.y, p.z);
      put(geo, mThorn);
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
  // (these two are where neither stands on a head in the end of the duel, his or the corporal's, wherever down here he is beaten:
  // nearer in on the west, one of them was behind one man or the other in every shot of it)
  thorn(-31, -64, 4.4, 41);
  thorn(15, -44, 3.4, 43);
  thorn(-9.8, 4.5, 3.6, 47);
  thorn(17.5, 12.5, 4.2, 53);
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
      n = 300,
      im = new T.InstancedMesh(tuft, mScrub, n),
      im2 = new T.InstancedMesh(tuft, mScrubD, n),
      pv = V(0, 0, 0),
      sv = V(1, 1, 1);
    let a = 0,
      b = 0;
    for (let i = 0; i < n * 2; i++) {
      const x = Q(-70, 70),
        z = Q(-80, 75),
        e = outside(x, z);
      if (e > 24 || (e < -1.5 && q() < 0.8)) continue;
      const s = Q(0.5, 1.4) * (e < 0 ? 0.7 : 1);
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
  // Loose stones, pieces of the rock of its banks, sitting on the slope they are on and a little sunk in it. (They were plain pale balls.)
  // (loose: the ones big enough to fill the foot of a shot from low down, [x, z, size], local; nothing stops at them)
  const loose = [],
    bits = [];
  {
    const up = V(0, 1, 0),
      nm = V(0, 1, 0),
      pv = V(0, 0, 0),
      sv = V(1, 1, 1),
      lean = new T.Quaternion();
    for (let i = 0; i < 560; i++) {
      const x = Q(-55, 55),
        z = Q(-70, 60),
        [wd] = nearLine(x, z),
        s = wd < 7 ? Q(0.06, 0.32) : Q(0.04, 0.16);
      if (s > 0.12) loose.push([x, z, s]);
      nm.set(hl(x - 0.2, z) - hl(x + 0.2, z), 0.4, hl(x, z - 0.2) - hl(x, z + 0.2)).normalize();
      lean.setFromUnitVectors(up, nm);
      qt.setFromEuler(eu.set(Q(-0.25, 0.25), Q(0, 6.3), Q(-0.25, 0.25))).premultiply(lean);
      sv.set(s, s * Q(0.55, 0.9), s * Q(0.7, 1.2));
      pv.set(x, hl(x, z), z).addScaledVector(nm, -0.14 * s);
      bits.push([x, z, M4.compose(pv, qt, sv).clone()]);
    }
  }
  const lying = rock0.stones(bits.map(([, , m]) => m));
  // Those of them at the places `out(x, z)` holds for (the world's) are not drawn; with nothing given, they all are. (For a close shot
  // through a long lens: one ten metres behind a man was as big as his fist, and hung beside his face.)
  const sweep = (out) => {
    bits.forEach(([x, z, m], i) => lying.set(i, out?.(WASH.x + x, WASH.z + z) ? M4.makeScale(0, 0, 0) : m));
  };
  for (const [map, to] of [
    [parts, g],
    [partsB, beforeG],
  ])
    for (const [mat, list] of map) {
      const m = new T.Mesh(mergeGeometries(list), mat);
      m.castShadow = m.receiveShadow = mat.isMeshToonMaterial;
      to.add(m);
    }
  bench.done(g);
  benchA.done(afterG);
  benchB.done(beforeG);
  // the night before, the fire (kit.fire works in the world's coordinates, so its pieces live in a group of their own outside `g`)
  const fireG = new T.Group();
  fireG.visible = false;
  {
    const n0 = scene.children.length,
      fx = 3.4,
      fz = 15.2;
    kit.fire(WASH.x + fx, hl(fx, fz) + 0.05, WASH.z + fz, 0.85, { coals: 0.4 });
    for (const m of scene.children.slice(n0)) fireG.add(m);
    scene.add(fireG);
  }
  const cfl = new T.PointLight(0xff8a3c, 0, 18, 1.6);
  cfl.position.set(3.4, hl(3.4, 15.2) + 1.1, 15.2);
  beforeG.add(cfl); // its light: at that hour what the camp is seen by
  // the drivers asleep round it, but for the old man, who sits up (story/chapters/caravan.js); all of them on the flat of the bed: its bank
  // begins at x 2, and there is a rock on it west of the fire
  const bedG = new T.Group();
  beforeG.add(bedG);
  const beds = asleep(
    bedG,
    hl,
    [
      [3.5, 11.5, 1.7, 0x5c4a3a, 1],
      [2.35, 17.95, 1.2, 0x4a525a, 1],
      [5.6, 18.6, 2.5, 0x6a3a2e, -1],
      [5.9, 14.4, 1.85, 0x4c4838, -1],
    ].map(([x, z, f, wool, turn], i) => [x, z, f, DRIVERS[i], { wool, band: 0xb8a67e, mat: 0x8a6e48, turn, n: i % 3 }]),
  );
  const before = (on) => {
    beforeG.visible = fireG.visible = !!on;
    afterG.visible = !on;
    beds(on);
  };

  // sand on the wind, low, across wherever he is; and now and then a gust lifts it off the dune's crest
  const tmp = V(0, 0, 0);
  let calm = false;
  const update = (t, dt) => {
    if (beforeG.visible) cfl.intensity = 15 * (0.84 + Math.sin(t * 9 + 1) * 0.09 + Math.sin(t * 23) * 0.07);
    if (calm) return; // (the wind has dropped: the stage's `still`)
    const p = G.player.pos;
    if (Math.random() < dt * 11)
      FX.dust.emit(
        tmp
          .set(p.x + (Math.random() - 0.5) * 30, 0, p.z + (Math.random() - 0.5) * 30)
          .setY(height(tmp.x, tmp.z) + 0.1 + Math.random() * 0.5),
        1,
        0.3,
        0xdcc8a2,
        2.4,
        { grav: -0.05, vx: 2.6, vz: -1.0, spread: 0.2, flat: 1 },
      );
  };
  const w2 = (k) => {
    const [x, z, ry] = WAGONS[k];
    return [WASH.x + x, WASH.z + z, ry];
  };
  return {
    group: g,
    obs,
    height,
    update,
    reset: () => {
      before(false);
      calm = false;
    },
    before,
    still: (v) => {
      calm = !!v;
    },
    banners: [],
    wagon: w2,
    Wc,
    sheet: hl.mesh,
    rims,
    hl,
    top,
    loose,
    sweep,
  };
}
