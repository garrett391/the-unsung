import * as T from 'three';
import { G } from '../core/game.js';
import { PI, clamp, lerp, rng } from '../core/util.js';
import { toon } from '../gfx/materials.js';
import { FX } from '../gfx/fx.js';
import { DECAL, decals } from '../gfx/decals.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CLAN, LOOKS } from '../actors/data.js';
import { asleep, openArea, openSheet, rockSet } from './front.js';
import { pole, ring as hoop, work } from './craft.js';
import { chest, cobble, hearth, jar, pot, sack, skinBag } from './wares.js';

// The black tents (Act I, chapter `tents`, between the lost caravan and the tracks north): an eighth site, at the mouth of the
// wash, where the clan that took Corin is camped. Coordinates are local: x east, z north, from TENTS. Open country, built as the
// wash and the hollow are (front.js).
//   south   a low ridge of sand they come over before light, and from it a dry gully that goes down between rock into
//   north   a bowl among the rocks, where the clan is camped: four low tents of black goat hair in a crescent round a fire, their
//           mouths to it; the caravan's oxen lying tethered on the west side; and on the east, by the guard's fire, a stake with
//           the boy roped to it.
export const TENTS = { x: -60, z: 330 };
const sm = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const gauss = (x, z, cx, cz, s) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * s * s));

// Where things are, for the stage (local).
export const TFIRE = [0, 8.6]; // the clan's fire, in the middle of the crescent
export const GFIRE = [4.4, -2.4]; // the guard's fire, by the stake, where the gully comes into the bowl
export const STAKE = [7.4, -0.6]; // the stake the boy is roped to
export const RIM = [0.3, -23.5]; // the top of the gully, where the bowl is first seen from
export const START = [0.6, -40]; // over the ridge, where they come from
export const SALT = [8.7, 2.7]; // the caravan's salt, stacked, and its drivers' things on a rail (north of the stake: seen behind the boy from the rim)
// The tents: [x, z, which way the mouth faces, width]. Each one's mouth is toward the fire.
const face = (x, z) => Math.atan2(TFIRE[0] - x, TFIRE[1] - z);
export const TENT = [
  [-8.6, 10.4, 0, 4.4],
  [-4.6, 16.0, 0, 4.8],
  [4.8, 16.2, 0, 4.6],
  [8.8, 10.2, 0, 4.2],
].map(([x, z, , w]) => [x, z, face(x, z), w]);
// Where someone stands in a tent's mouth, a step out in front of it.
export const mouth = (i, out = 1.9) => {
  const [x, z, f] = TENT[i];
  return [x + Math.sin(f) * out, z + Math.cos(f) * out, f];
};

// the way down: the gully, from the ridge into the bowl (its middle line), and the bowl itself
const GULLY = [
  [0.6, -42],
  [0.2, -37.5],
  [-0.9, -33],
  [-0.8, -28.5],
  [0.3, -24],
  [1.3, -19.5],
  [1.4, -15],
  [1.0, -10.5],
];
const DISCS = [[0.6, -44.5, 6.0]]; // (the ridge: room behind where they set out)
for (const [x, z] of GULLY) DISCS.push([x, z, 4.2]);
DISCS.push(
  [0.6, -6.5, 6.0],
  [0, 4.5, 12.5],
  [-7.0, 10.0, 7.5],
  [7.0, 10.0, 7.5],
  [0, 13.5, 8.5],
  [8.6, -1.2, 5.6],
  [-8.8, -0.8, 5.6],
);
const OPEN = openArea(DISCS, TENTS),
  outside = OPEN.outside;
export const TAREA = OPEN.area,
  tentsRoute = OPEN.route;

function land(x, z) {
  let h =
    0.24 * Math.sin(x * 0.13 + 0.6) * Math.cos(z * 0.11 - 0.2) +
    0.1 * Math.sin(x * 0.33 + z * 0.27 + 0.9) +
    0.04 * Math.sin(x * 0.8 - z * 0.6);
  h += 3.8 * sm(-8, -27, z); // the high ground to the south: the gully goes down out of it into the bowl
  h += 0.9 * gauss(x, z, 0.5, -42, 7); // the ridge they come over
  h -= 0.45 * (1 - sm(2, 13, Math.hypot(x, z - 6))); // the bowl's floor, a little lower in the middle
  const o = outside(x, z),
    s = 0.5 + 0.5 * Math.sin(x * 0.07 + 0.3) * Math.cos(z * 0.06 + 1.1),
    up = 1 + 0.6 * sm(-14, -2, z); // (higher round the bowl than along the gully)
  h += sm(-1.5, 6, o) * (2.0 + 4.4 * s) * up; // the edge of the walkable ground: rock walls round the bowl, the gully's sides
  h +=
    sm(8, 45, o) *
    (2.6 * Math.sin(x * 0.05 + z * 0.03) + 2.0 * Math.sin(z * 0.06 - x * 0.035 + 0.8) + 0.9 * Math.sin(x * 0.12) + 1.6); // and dunes beyond
  return h;
}

// One of the dead under a blanket, on his back, all of him covered: a sheet over his head, his chest, his knees and his feet, its bands at the
// ends of it. `x` along him, his head toward +x. Every one of a row is joined into one shape (`row`, on the level).
const SHROUD = [
  // (how far along, how high, how wide to either side where it is as high as that)
  [-1.0, 0.02, 0.2],
  [-0.94, 0.22, 0.1],
  [-0.86, 0.245, 0.13],
  [-0.72, 0.13, 0.15],
  [-0.4, 0.155, 0.18],
  [-0.1, 0.2, 0.2],
  [0.2, 0.225, 0.22],
  [0.44, 0.215, 0.24],
  [0.6, 0.13, 0.14],
  [0.68, 0.17, 0.09],
  [0.78, 0.215, 0.095],
  [0.86, 0.15, 0.09],
  [0.97, 0.02, 0.18],
];
const WOOL = [0x6a4436, 0x4a4650, 0x6e5a3c, 0x54383a, 0x5c5648];
function shroud(x, z, a, n, hl, out) {
  const NU = 46,
    NV = 22,
    c = new T.Color(),
    band = new T.Color(0xa08e6a),
    wool = new T.Color(WOOL[n % WOOL.length]),
    ca = Math.cos(a),
    sa = Math.sin(a),
    k0 = out.pos.length / 3;
  for (let i = 0; i <= NU; i++) {
    const u = lerp(-1.05, 1.0, i / NU);
    let s = 1;
    while (s < SHROUD.length - 1 && SHROUD[s][0] < u) s++;
    const [u0, h0, w0] = SHROUD[s - 1],
      [u1, h1, w1] = SHROUD[s],
      t = sm(u0, u1, u),
      h = lerp(h0, h1, t),
      w = lerp(w0, w1, t);
    for (let j = 0; j <= NV; j++) {
      const v = (j / NV) * 2 - 1,
        m = Math.abs(v),
        half = w + 0.24, // (down his side, and a hand's breadth of it on the ground)
        r = m * half,
        fold = Math.sin(u * 13 + n * 2.1 + v * 3) * Math.sin(u * 5.1 - n + v * 1.7),
        // (rounded over him, and steep down his sides)
        y = h * Math.pow(Math.max(0, 1 - Math.pow(r / (w + 0.1), 2.6)), 0.6) + 0.02 + 0.014 * fold * sm(0.3, 0.7, m),
        lx = u + 0.02 * Math.sin(v * 5 + n),
        lz = Math.sign(v) * r + 0.02 * fold,
        wx = x + lx * ca + lz * sa,
        wz = z - lx * sa + lz * ca,
        e = Math.min(u + 1.05, 1.0 - u);
      out.pos.push(wx, hl(wx, wz) + y, wz);
      c.copy(wool);
      if ((e > 0.1 && e < 0.19) || (e > 0.23 && e < 0.26)) c.copy(band);
      c.multiplyScalar(0.82 + 0.18 * sm(0.02, 0.16, y) + 0.12 * fold);
      out.col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < NU; i++)
    for (let j = 0; j < NV; j++) {
      const p = k0 + i * (NV + 1) + j,
        q = p + NV + 1;
      out.idx.push(p, p + 1, q, p + 1, q + 1, q);
    }
}

export function buildTents(scene, kit) {
  const g = new T.Group();
  g.position.set(TENTS.x, 0, TENTS.z);
  scene.add(g);
  const q = rng(5151),
    Q = (a, b) => a + q() * (b - a),
    obs = [];
  const block = (x, z, r) => obs.push({ x: TENTS.x + x, z: TENTS.z + z, r });
  const V = (x, y, z) => new T.Vector3(x, y, z),
    UP = V(0, 1, 0);

  // ---- the ground: paler sand on the ridge, grey gravel and trodden earth in the bowl, ash and dark round the fires
  const SAND = new T.Color(0xf6e6c8),
    PALE = new T.Color(0xfff0d6),
    EARTH = new T.Color(0x9a8468),
    ASH = new T.Color(0x4e463e),
    ROCK = new T.Color(0xb08466);
  const hl = openSheet(
    g,
    land,
    (x, z, sl, c) => {
      const e = outside(x, z),
        blot = 0.5 + 0.5 * Math.sin(x * 0.29 + Math.sin(z * 0.17) * 2) * Math.cos(z * 0.27 - Math.sin(x * 0.12) * 2);
      c.copy(SAND).lerp(PALE, 0.5 * blot * sm(0, 14, e));
      c.lerp(EARTH, 0.6 * (1 - sm(9, 16, Math.hypot(x, z - 6))) * (0.7 + 0.3 * blot)); // trodden about the camp
      for (const [fx, fz, r] of [
        [TFIRE[0], TFIRE[1], 2.6],
        [GFIRE[0], GFIRE[1], 1.7],
      ])
        c.lerp(ASH, 0.7 * (1 - sm(0.6, r, Math.hypot(x - fx, z - fz))));
      c.lerp(ROCK, clamp((sl - 0.45) * 2.4, 0, 0.85) * (1 - sm(10, 30, e)));
    },
    { c: [0, -12], n: 200 },
  );
  const height = (wx, wz) => hl(wx - TENTS.x, wz - TENTS.z);

  // ---- rock: the bowl's walls and the gully's sides are rock; scattered and half buried out on the dunes
  const rock = rockSet(g, hl, q, block);
  for (let i = 0; i < 150; i++) {
    const a = Q(0, 6.3),
      d = Q(9, 30),
      x = Math.sin(a) * d,
      z = Math.cos(a) * d - 8,
      o = outside(x, z);
    if (o > 1.6 && o < 9) rock(x, z, Q(1.2, 3.4), { sy: Q(0.8, 1.5), bed: true });
  }
  for (let i = 0; i < 70; i++) {
    const a = Q(0, 6.3),
      d = Q(30, 95),
      x = Math.sin(a) * d,
      z = Math.cos(a) * d - 10;
    if (outside(x, z) > 6) rock(x, z, Q(0.6, 3.0), { sy: Q(0.5, 1.0), bed: true, shade: false });
  }
  for (const [x, z, r] of [
    [-3.2, -6.8, 0.8],
    [-10.6, 6.2, 0.9],
    [11.6, 4.4, 0.8],
  ])
    rock(x, z, r, { solid: true }); // three to fight round in the bowl
  rock.done();
  kit.into(g, () => {
    kit.mesa(-80, 40, 13, 18, { sx: 1.3, ry: 0.4 });
    kit.mesa(70, 66, 15, 20, { sx: 1.4, ry: 1.8, tilt: 0.2, ta: 1 });
    kit.mesa(-58, -90, 11, 14, { sx: 1.5, ry: 0.9 });
  });

  // what is built is merged, one mesh to a material
  const parts = new Map(),
    M4 = new T.Matrix4(),
    eu = new T.Euler(),
    qt = new T.Quaternion();
  const put = (geo, mat, m) => {
    if (geo.index) geo = geo.toNonIndexed();
    if (!geo.attributes.uv)
      geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    if (m) geo.applyMatrix4(m);
    (parts.get(mat) || parts.set(mat, []).get(mat)).push(geo);
  };
  const at = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, base) => {
    geo = geo.clone();
    geo.applyMatrix4(M4.makeRotationFromEuler(eu.set(rx, ry, rz, 'YXZ')));
    geo.translate(x, y, z);
    put(geo, mat, base);
  };
  const stick = (a, b, rad, mat) => {
    const geo = new T.CylinderGeometry(rad, rad * 1.1, a.distanceTo(b), 6);
    geo.applyQuaternion(qt.setFromUnitVectors(UP, b.clone().sub(a).normalize()));
    const m = a.clone().lerp(b, 0.5);
    geo.translate(m.x, m.y, m.z);
    put(geo, mat);
  };
  const on = (x, z) => hl(x, z);
  // (what is made by hand lies on one bench: craft.js, wares.js. here(x, z, ry, fn): lay what `fn` makes at that place of the ground)
  const bench = work(),
    here = (x, z, ry, fn, up = 0) => {
      const y = on(x, z),
        a = Math.sin(ry),
        c = Math.cos(ry);
      bench.at(x, y + up, z, ry, () => fn(bench, (u, v) => on(x + u * c + v * a, z - u * a + v * c) - y));
    };
  const mHair = toon(0xffffff, { vertexColors: true, side: T.DoubleSide }),
    mPole = toon(0x6a5038),
    mRope = toon(0x8a7250),
    mRug = toon(0x8e2f24),
    mRug2 = toon(0x3a4a6a),
    mRug3 = toon(0xb48a3c);
  const mSkin = toon(0x5e3e26),
    mWool = toon(0xd8c8a6),
    mIron = toon(0x3c3a38, { shine: 0.4 }),
    mDark = toon(0x16120f),
    mGlow = new T.MeshBasicMaterial({ color: 0x7a3c16 }),
    mLamp = new T.MeshBasicMaterial({ color: 0xffc070 }),
    mKnot = toon(0xd9cfb4);

  // ---- the tents: low and long, black goat hair woven in strips (a paler strip now and then), the roof cloth sagging between
  // three poles along its middle, the back and the sides pegged down to the sand, the mouth open toward the fire with its edge
  // propped up on short poles. Rugs and cushions inside, in the dark under the cloth.
  const HAIR = [new T.Color(0x2a2320), new T.Color(0x332a24), new T.Color(0x241e1b), new T.Color(0x5a4a3a)];
  const cloth = (pts, nu, nv, band) => {
    // a grid of points [nu+1][nv+1] -> a mesh in the tent's frame, striped across u
    const pos = [],
      col = [],
      idx = [];
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j <= nv; j++) {
        const p = pts(i / nu, j / nv);
        pos.push(p.x, p.y, p.z);
        const c = HAIR[band(i / nu)];
        col.push(c.r, c.g, c.b);
      }
    for (let i = 0; i < nu; i++)
      for (let j = 0; j < nv; j++) {
        const a = i * (nv + 1) + j,
          b = a + nv + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };
  // Who sleeps where: how far across the tent, turned how much, who, and the bed. They come out of these tents when it is over (the
  // chapter's `kin`, the child, the elder).
  const ABED = [
      [[0.18, 0.12, CLAN[0], { wool: 0x4a2a24, turn: 1, n: 0, size: 0.92 }]],
      [
        [-0.22, -0.1, LOOKS.elder, { wool: 0x4a4438, turn: 1, n: 1, size: 0.96 }],
        [0.17, 0.14, LOOKS.clanchild, { wool: 0x6a3026, turn: -1, n: 2, size: 0.66 }],
      ],
      [[0.18, 0.1, CLAN[1], { wool: 0x33343e, turn: -1, n: 2, size: 0.92 }]],
      [[-0.2, -0.12, CLAN[2], { wool: 0x5a4630, turn: 1, n: 0, size: 0.92 }]],
    ].map((l) => l.map(([s, a, look, bed]) => [s, a, look, { band: 0x8a7a5c, mat: 0x3a2c22, dim: 1, ...bed }])),
    beds = [];
  const tent = (x, z, f, w, k) => {
    const D = 3.1,
      YF = 1.5,
      YB = 1.0,
      YR = 1.95,
      base = new T.Matrix4().compose(
        V(x, on(x, z), z),
        new T.Quaternion().setFromEuler(new T.Euler(0, f, 0)),
        V(1, 1, 1),
      );
    const gy = (lx, lz) => {
      const p = V(lx, 0, lz).applyMatrix4(base);
      return on(p.x, p.z) - base.elements[13];
    }; // the ground under a point of the tent, in its frame
    const poles = [-w * 0.3, 0, w * 0.3],
      band = (u) => (Math.floor(u * 7 + k) % 5 === 3 ? 3 : Math.floor(u * 7 + k) % 3);
    const roof = (u, v) => {
      const lx = (u - 0.5) * w,
        lz = D / 2 - v * D,
        ridge = Math.sin(PI * clamp(v * 1.15 - 0.05, 0, 1)),
        prop = poles.reduce((a, p) => Math.max(a, Math.exp(-((lx - p) ** 2) / 0.35)), 0);
      return V(
        lx,
        lerp(YF, YB, v) +
          ridge * (YR - lerp(YF, YB, 0.5)) * (0.72 + 0.28 * prop) -
          0.1 * (1 - prop) * ridge -
          0.06 * Math.sin(PI * u * 3) ** 2 * (1 - v),
        lz,
      );
    };
    put(cloth(roof, 18, 8, band), mHair, base);
    put(
      cloth(
        (u, v) => {
          const t = roof(u, 1),
            lz = -D / 2 - 0.25 * (1 - v);
          return V(t.x * (1 + 0.03 * (1 - v)), lerp(gy(t.x, lz) - 0.03, t.y, v), lz);
        },
        18,
        2,
        band,
      ),
      mHair,
      base,
    ); // the back, pegged out a little at its foot
    for (const s of [-1, 1])
      put(
        cloth(
          (u, v) => {
            const t = roof(s < 0 ? 0 : 1, u),
              lx = t.x + s * 0.22 * (1 - v);
            return V(lx, lerp(gy(lx, t.z) - 0.03, t.y, v), t.z);
          },
          8,
          2,
          () => 0,
        ),
        mHair,
        base,
      ); // the sides
    const P3 = (lx, ly, lz) => V(lx, ly, lz).applyMatrix4(base);
    for (const p of poles) {
      const t = roof(p / w + 0.5, 0.5);
      stick(P3(p, gy(p, t.z) - 0.05, t.z), P3(p, t.y - 0.02, t.z), 0.05, mPole);
    }
    for (const s of [-1, 0.0, 1]) {
      const lx = s * (w / 2 - 0.25),
        t = roof(lx / w + 0.5, 0);
      stick(P3(lx, gy(lx, D / 2) - 0.05, D / 2 + 0.05), P3(lx, t.y + 0.04, D / 2 + 0.05), 0.04, mPole); // the mouth's edge, propped
      if (s) {
        const a = P3(lx, t.y, D / 2),
          b = P3(lx + s * 1.1, 0, D / 2 + 1.3);
        b.y = on(b.x, b.z) + 0.12;
        stick(a, b, 0.012, mRope);
        at(new T.CylinderGeometry(0.03, 0.02, 0.3, 5), mPole, b.x, b.y, b.z);
      }
    } // and its guy ropes
    for (const s of [-1, 1]) {
      const a = P3(s * (w / 2 + 0.1), 0.9, -D * 0.25),
        b = P3(s * (w / 2 + 1.0), 0, -D * 0.3);
      b.y = on(b.x, b.z) + 0.12;
      stick(a, b, 0.012, mRope);
    }
    // inside: rugs over the sand (a centimetre up), cushions along the back, a chest, a pot by the mouth
    at(
      new T.BoxGeometry(w * 0.84, 0.02, D * 0.78),
      [mRug, mRug2, mRug3][k % 3],
      0,
      gy(0, 0.1) + 0.03,
      0.1,
      0,
      0,
      0,
      base,
    );
    for (const s of [-0.32, 0, 0.32]) {
      const sk = new T.SphereGeometry(0.28, 10, 7);
      sk.scale(1.5, 0.55, 0.9);
      at(sk, s ? [mRug2, mRug3, mRug][k % 3] : mWool, s * w, gy(s * w, -D * 0.32) + 0.14, -D * 0.32, 0, 0, 0, base);
    }
    bench.within(base, (W) =>
      W.at(-w * 0.36, gy(-w * 0.36, -0.4) + 0.03, -0.4, 0.3, () =>
        chest(W, 0.7, 0.42, 0.45, { seed: k + 2, tint: 0x7a5c3e, dark: 0x54402c }),
      ),
    );
    {
      const p = P3(w * 0.38, 0, D / 2 + 0.45);
      here(p.x, p.z, k * 1.3, (W) => jar(W, 0.78, { seed: k, tint: 0x97644a }), -0.02);
    }
    const lit = k === 1 || k === 2; // (the two big ones at the back have a lamp left burning: the others are dark, and asleep)
    at(
      new T.PlaneGeometry(w * 0.9, YB + 0.3),
      lit ? mGlow : mDark,
      0,
      gy(0, -D / 2 + 0.05) + (YB + 0.3) / 2 - 0.02,
      -D / 2 + 0.06,
      0,
      0,
      0,
      base,
    ); // the back from inside: dim in there, or warm with a lamp
    if (lit) {
      const t = roof(0.5, 0.5);
      at(new T.SphereGeometry(0.07, 8, 6), mLamp, 0, t.y - 0.5, t.z, 0, 0, 0, base);
      const st = new T.CylinderGeometry(0.006, 0.006, 0.45, 4);
      at(st, mIron, 0, t.y - 0.25, t.z, 0, 0, 0, base);
    }
    // who is asleep in there, on the rug, heads to the mouth (the end of the mat a hand's breadth inside the rug's edge)
    for (const [s, a, look, bed] of ABED[k]) {
      const p = P3(s * w, 0, 1.2 - 1.17 * bed.size);
      beds.push([p.x, p.z, f + PI / 2 + a, look, bed, base.elements[13] + gy(0, 0.1) + 0.04]);
    }
    for (const s of [-0.33, 0, 0.33]) {
      const p = P3(s * w, 0, -0.1);
      block(p.x, p.z, 1.45);
    }
  };
  TENT.forEach(([x, z, f, w], i) => tent(x, z, f, w, i));
  const bedG = new T.Group();
  g.add(bedG);

  // ---- the fires: the clan's, a ring of stones with a pot on three stones and a skin bag hung on a tripod beside it; and the
  // guard's, smaller, by the stake
  const fires = new T.Group(),
    lights = [];
  const ring = (fx, fz, r, n, o) => {
    const list = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * PI * 2 + Q(-0.1, 0.1),
        s = Q(0.12, 0.17);
      Q(0, 3);
      Q(0, 3); // (two numbers nothing takes any more: what is strewn after this lies where it lay)
      return [a, s];
    });
    here(fx, fz, 0, (W, ground) => hearth(W, r, list, { ground, tint: 0x948a80, ...o }));
  };
  ring(TFIRE[0], TFIRE[1], 0.75, 11, { seed: 3, long: 0.62, thick: 0.06 });
  ring(GFIRE[0], GFIRE[1], 0.5, 8, { seed: 5, sticks: 4, long: 0.46, thick: 0.048 });
  for (const [fx, fz, s] of [
    [TFIRE[0], TFIRE[1], 1.0],
    [GFIRE[0], GFIRE[1], 0.62],
  ]) {
    const n0 = scene.children.length;
    kit.fire(TENTS.x + fx, on(fx, fz) + 0.05, TENTS.z + fz, s, { coals: s < 1 ? 0.32 : 0.46 });
    for (const m of scene.children.slice(n0)) fires.add(m);
    const l = new T.PointLight(0xff8a3c, 9 * s, 20 * s, 1.5);
    l.position.set(fx, on(fx, fz) + 1.0, fz);
    g.add(l);
    lights.push([l, 9 * s, Q(0, 6)]);
  }
  scene.add(fires);
  {
    const [fx, fz] = TFIRE,
      tp = V(fx - 1.2, on(fx - 1.2, fz + 0.6) + 1.45, fz + 0.6);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * PI * 2,
        b = V(tp.x + Math.sin(a) * 0.5, 0, tp.z + Math.cos(a) * 0.5);
      b.y = on(b.x, b.z);
      stick(b, tp, 0.03, mPole);
    }
    here(tp.x, tp.z, 0.4, (W) => {
      const h = tp.y - on(tp.x, tp.z);
      W.at(0, h - 0.72, 0, 0, () => skinBag(W, 0.2, { seed: 2 }));
      W.put('hemp', pole(V(0, h - 0.2, 0), V(0, h, 0), 0.009, 0.009, 5), { tint: 0x8a7250 });
    }); // a water skin
    here(fx + 0.4, fz - 0.24, 0.8, (W) => {
      for (let k = 0; k < 3; k++) {
        const a = k * 2.094 + 0.5;
        cobble(W, k + 2, 0.1, { at: [Math.sin(a) * 0.2, 0.025, Math.cos(a) * 0.2], ry: k * 1.9, tint: 0x6a5f56 });
      }
      W.at(0, 0.1, 0, 0, () => pot(W, 0.95));
    });
  }

  // ---- the stake the boy is roped to: a post driven into the sand, a coil of the rope at its foot
  {
    const [sx, sz] = STAKE;
    stick(V(sx, on(sx, sz) - 0.2, sz), V(sx + 0.04, on(sx, sz) + 1.15, sz - 0.02), 0.06, mPole);
    here(sx + 0.32, sz + 0.25, 0, (W) => {
      // (a hank of it: no two turns lie the same)
      for (let k = 0; k < 6; k++)
        W.put('hemp', hoop(0.165 - (k % 3) * 0.026, 0.014, { n: 16, m: 5 }), {
          at: [Math.sin(k * 2.3) * 0.018, 0.02 + k * 0.016, Math.cos(k * 2.3) * 0.018],
          turn: [PI / 2 + Math.sin(k * 1.7) * 0.07, Math.cos(k * 2.1) * 0.07, 0],
          tint: 0x2b2520,
        });
    });
    at(new T.IcosahedronGeometry(0.05, 0), mKnot, sx + 0.47, on(sx + 0.3, sz + 0.25) + 0.07, sz + 0.2);
    block(sx, sz, 0.3);
  } // (the Tallymen's cord: black goat hair, a pale knot)

  // ---- what came off the salt caravan, by the stake: the sacks of salt stacked, and on a rail over them what its drivers wore,
  // head-cloths and indigo sashes and a satchel, hung up like the hides (goods taken, and then people: nobody says so)
  {
    const mSalt = toon(0xf2efe6),
      mHead = toon(0xd9cfb6),
      mSash = toon(0x2c3f60),
      [cx, cz] = SALT;
    for (const [dx, dz, dy, ry] of [
      [-0.5, 0, 0, 0.2],
      [0.35, 0.1, 0, -0.3],
      [-0.1, 0.55, 0, 1.2],
      [-0.1, 0.1, 0.34, 0.6],
      [0.9, -0.5, 0, 0.9],
    ]) {
      here(cx + dx, cz + dz, ry, (W) => sack(W, 0.34, { seed: ry * 9, tint: 0xd2c4a2 }), dy * 0.94 - 0.02);
    }
    {
      const sp = new T.ConeGeometry(0.22, 0.12, 8);
      at(sp, mSalt, cx + 1.25, on(cx + 1.25, cz - 0.35) + 0.06, cz - 0.35);
    } // (one has split)
    const f = 0.12,
      e = (dx) => V(cx + 0.2 + Math.cos(f) * dx, 0, cz + 1.3 - Math.sin(f) * dx);
    for (const s of [-1, 1]) {
      const p = e(s * 1.3);
      p.y = on(p.x, p.z);
      stick(V(p.x, p.y - 0.1, p.z), V(p.x, p.y + 1.5, p.z), 0.04, mPole);
    }
    {
      const a = e(-1.35),
        b = e(1.35);
      a.y = on(a.x, a.z) + 1.46;
      b.y = on(b.x, b.z) + 1.46;
      stick(a, b, 0.03, mPole);
    }
    [
      [-1.0, mHead, 0.5, 0.8],
      [-0.55, mSash, 0.2, 1.1],
      [-0.2, mHead, 0.46, 0.7],
      [0.2, mHead, 0.52, 0.86],
      [0.55, mSash, 0.2, 1.0],
      [0.95, mHead, 0.48, 0.74],
    ].forEach(([dx, c, wd, ht]) => {
      const p = e(dx);
      at(new T.PlaneGeometry(wd, ht, 1, 3), c, p.x, on(p.x, p.z) + 1.44 - ht / 2, p.z, 0.04, f);
    });
    {
      const p = e(0.72),
        bag = new T.BoxGeometry(0.3, 0.26, 0.1);
      at(bag, mSkin, p.x, on(p.x, p.z) + 0.95, p.z + 0.06, 0, f);
    }
    block(cx, cz + 0.2, 1.0);
  }

  // ---- the caravan's oxen, lying tethered on the west side of the bowl, a rope between two stakes (the same beasts that were
  // led away north from the bend: nobody says so)
  {
    const HIDE = [toon(0x5a4232), toon(0x463426), toon(0x684e3a)],
      mMuz = toon(0x2e2622),
      mHorn = toon(0xb8ac94);
    const ell = (sx, sy, sz, n = 12) => {
      const e = new T.SphereGeometry(1, n, Math.round(n * 0.6));
      e.scale(sx, sy, sz);
      return e;
    };
    const ox = (x, z, ry, s, k, up) => {
      const Wm = new T.Matrix4().compose(
          V(x, on(x, z) - 0.02, z),
          new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)),
          V(s, s, s),
        ),
        p = (geo, mat, lx, ly, lz, rx = 0) => at(geo, mat, lx, ly, lz, rx, 0, 0, Wm),
        hide = HIDE[k];
      p(ell(0.47, 0.42, 1.02), hide, 0.04, 0.44, 0);
      p(ell(0.34, 0.24, 0.42), hide, 0.02, 0.8, 0.5, 0.15);
      p(ell(0.44, 0.38, 0.52), hide, 0.14, 0.38, -0.62); // the body, the hump, the haunch
      for (const sx of [-1, 1]) p(ell(0.1, 0.08, 0.34, 8), hide, sx * 0.22, 0.08, 0.98); // forelegs folded under the chest
      p(ell(0.25, 0.26, 0.44), hide, 0.02, lerp(0.52, 0.74, up), 1.02, lerp(0.55, -0.15, up)); // the neck
      const hy = lerp(0.28, 0.78, up),
        hz = lerp(1.62, 1.42, up);
      p(ell(0.17, 0.19, 0.27), hide, 0.02, hy, hz, lerp(1.15, 0.35, up));
      p(ell(0.13, 0.13, 0.13), mMuz, 0.02, hy - 0.06, hz + 0.2);
      for (const sx of [-1, 1]) {
        const hn = new T.ConeGeometry(0.035, 0.22, 6);
        hn.translate(0, 0.11, 0);
        hn.rotateZ(sx * -1.05);
        p(hn, mHorn, sx * 0.12, hy + 0.12, hz - 0.06);
      }
      block(x, z, 0.95 * s);
    };
    for (const [x, z, ry, s, k, up] of [
      [-10.8, 3.2, 1.9, 1.0, 0, 0.8],
      [-11.6, -0.6, 1.5, 0.95, 1, 0.2],
      [-9.4, -3.6, 1.2, 1.05, 2, 0.6],
    ])
      ox(x, z, ry, s, k, up);
    const a = V(-9.4, 0, 5.4),
      b = V(-8.2, 0, -5.8);
    for (const p of [a, b]) {
      p.y = on(p.x, p.z);
      stick(V(p.x, p.y - 0.1, p.z), V(p.x, p.y + 0.7, p.z), 0.04, mPole);
    }
    stick(V(a.x, a.y + 0.6, a.z), V(b.x, b.y + 0.6, b.z), 0.012, mRope);
  }

  // ---- what a camp has about it: a rack of hides drying, water skins, javelins leant against a tent, saddle bags, and by the
  // second tent's mouth a child's doll left in the sand (a stick in a bundle of cloth, a knot for a head)
  {
    const [rx, rz] = [-3.4, 3.6],
      f = 0.5;
    const e = (dx) => V(rx + Math.cos(f) * dx, 0, rz - Math.sin(f) * dx);
    for (const s of [-1, 1]) {
      const p = e(s * 1.1);
      p.y = on(p.x, p.z);
      stick(V(p.x, p.y - 0.1, p.z), V(p.x, p.y + 1.3, p.z), 0.04, mPole);
    }
    {
      const a = e(-1.15),
        b = e(1.15);
      a.y = on(a.x, a.z) + 1.28;
      b.y = on(b.x, b.z) + 1.28;
      stick(a, b, 0.03, mPole);
    }
    for (const [dx, c] of [
      [-0.5, mSkin],
      [0.45, toon(0x8a6a4a)],
    ]) {
      const p = e(dx);
      at(new T.PlaneGeometry(0.75, 0.9, 2, 3), c, p.x, on(p.x, p.z) + 0.82, p.z, 0.05, f);
    }
  }
  for (const [x, z, ry] of [
    [6.6, 13.0, 0.3],
    [-6.2, 12.6, -0.4],
  ])
    for (let i = 0; i < 3; i++)
      stick(V(x + i * 0.12, on(x, z), z), V(x + i * 0.12 + Math.sin(ry) * 0.3, on(x, z) + 1.9, z - 0.4), 0.018, mPole);
  for (const [x, z] of [
    [-1.6, 12.4],
    [2.6, 12.0],
    [10.6, 7.0],
  ]) {
    const tint = [0x6e4c30, 0x8e3a2c, 0xd8c8a6][Math.floor(Q(0, 3))];
    here(x, z, Q(0, 3), (W) => sack(W, 0.27, { seed: x + 4, tint }), -0.02);
  }
  {
    const [x, z] = [mouth(1, 1.4)[0] + 0.8, mouth(1, 1.4)[1]],
      y = on(x, z);
    at(new T.CylinderGeometry(0.07, 0.09, 0.3, 7), mWool, x, y + 0.06, z, 0, 0.4, PI / 2 - 0.15);
    at(new T.SphereGeometry(0.06, 8, 6), mWool, x + 0.17, y + 0.1, z - 0.07);
    at(new T.CylinderGeometry(0.075, 0.095, 0.12, 7), mRug, x - 0.04, y + 0.065, z + 0.02, 0, 0.4, PI / 2 - 0.15);
  }
  {
    for (let i = 0; i < 4; i++) {
      const x = Q(-1.5, 1.5) + TFIRE[0],
        z = TFIRE[1] - Q(1.4, 2.2),
        l = 0.12 + (i % 3) * 0.03;
      here(
        x,
        z,
        Q(0, 3),
        (W) => {
          W.put('stone', pole(V(-l, 0, 0), V(l, 0.004, 0), 0.013, 0.012, 6, false), { tint: 0xa39983 });
          for (const s of [-1, 1])
            for (const e of [-1, 1])
              W.put('stone', new T.IcosahedronGeometry(0.017, 0), { at: [s * l, 0.002, e * 0.012], tint: 0xaba18a });
        },
        0.02,
      );
    }
  }

  for (const [mat, list] of parts) {
    const m = new T.Mesh(mergeGeometries(list), mat);
    m.castShadow = m.receiveShadow = mat !== mDark;
    g.add(m);
  }
  bench.done(g);

  // ---- feet in the sand: down the gully from the ridge (the haulers came this way with him), and trodden about the camp
  {
    const pr = decals(DECAL.prints, 0x6a543c, 0.85, hl),
      drag = decals(DECAL.soft, 0x8a765a, 0.35, hl);
    for (let i = 1; i < GULLY.length; i++) {
      const [ax, az] = GULLY[i - 1],
        [bx, bz] = GULLY[i],
        l = Math.hypot(bx - ax, bz - az),
        h = Math.atan2(bx - ax, bz - az);
      for (let s = 0; s < l; s += 1.6) {
        const x = lerp(ax, bx, s / l),
          z = lerp(az, bz, s / l);
        for (const o of [-0.5, 0.5])
          pr.at(x + Math.cos(h) * o + Q(-0.15, 0.15), z - Math.sin(h) * o, 0.9, 3.4, h + Q(-0.1, 0.1), 0.04);
        drag.at(x, z, Q(1.6, 2.4), 3.4, h, 0.03);
      }
    } // two walking, and something dragged between them
    for (let i = 0; i < 70; i++) {
      const a = Q(0, 6.3),
        d = Q(1.5, 11),
        x = Math.sin(a) * d,
        z = 6 + Math.cos(a) * d;
      if (outside(x, z) < -1) pr.at(x, z, 0.9, 3.4, Q(0, 6.3), 0.04);
    }
    pr.done(g);
    drag.done(g);
  }

  // the fires' light flickers; sand on the wind, now and then
  const tmp = V(0, 0, 0);
  const update = (t, dt) => {
    for (const [l, k, ph] of lights)
      l.intensity = k * (0.85 + 0.1 * Math.sin(t * 7.3 + ph) + 0.06 * Math.sin(t * 13.1 + ph * 2));
    const p = G.player.pos;
    if (Math.random() < dt * 5)
      FX.dust.emit(
        tmp
          .set(p.x + (Math.random() - 0.5) * 26, 0, p.z + (Math.random() - 0.5) * 26)
          .setY(height(tmp.x, tmp.z) + 0.1 + Math.random() * 0.4),
        1,
        0.3,
        0xd8c8a6,
        2.2,
        { grav: -0.05, vx: -1.6, vz: 0.9, spread: 0.2, flat: 1 },
      );
  };
  // the clan's dead laid in a row: [[x, z, which way (his head toward +x at 0)], ...], one thing to draw, its points in this place's measure
  const row = (list) => {
    const out = { pos: [], col: [], idx: [] },
      geo = new T.BufferGeometry();
    list.forEach(([x, z, a], n) => shroud(x, z, a, n, hl, out));
    geo.setAttribute('position', new T.Float32BufferAttribute(out.pos, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(out.col, 3));
    geo.setIndex(out.idx);
    geo.computeVertexNormals();
    const m = new T.Mesh(geo, mHair);
    m.position.copy(g.position);
    m.castShadow = m.receiveShadow = true;
    m.addEventListener('removed', () => geo.dispose());
    return m;
  };
  return { group: g, fires, obs, height, update, hl, row, asleep: asleep(bedG, null, beds) };
}
