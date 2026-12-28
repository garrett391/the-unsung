import * as T from 'three';
import { PI, rng } from '../core/util.js';
import { toon, TEX, canvasTex, speck } from '../gfx/materials.js';
import { DECAL, ON_GROUND, decals } from '../gfx/decals.js';
import { PZ } from '../actors/anim.js';
import { LOOKS } from '../actors/data.js';
import { wreckage } from './halls.js';
import { lineOff } from './waystation.js';
import { block as hewnBlock, pole, plank, ring, work } from './craft.js';
import { arms, colours as cloth } from './banner.js';
import { cart, chest, gateLeaf, sack, wheel } from './joinery.js';
import { cask, jar, trough } from './wares.js';
import {
  SLATE,
  chunk,
  obelisk,
  obeliskLength,
  roseGlass,
  roseStone,
  rubble,
  slates,
  spire,
  surround,
  voussoirs,
} from './masonry.js';
import { runner } from './runner.js';
import { bench, bowl, brazier, canopy, jug, post, rack, rod, spear, spikes, stool, trestle, tub } from './fittings.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The forecourt (prologue; owner, Nov 2026): where the game opens, in front of the building whose
// halls lead down to the vault. A walled court under a sky full of smoke; the realm's last stand was
// made here, at a barricade across the middle, and it was broken. He comes in by the north gate and
// crosses to the doors in the south front, where the Door's light shows and glass has begun to grow
// out of the stone. Lit to say where to go: red light and long shadows across the court, and the one
// cold light in it is the doorway. Local coordinates: x east, z north, the middle of the court at 0;
// everything is placed in the world at FORE. Stone and glass are the vault's kit (level.js).
export const FORE = { x: -150, z: 60 };
const R = (x0, x1, z0, z1) => ({ x0: FORE.x + x0, x1: FORE.x + x1, z0: FORE.z + z0, z1: FORE.z + z1 });
export const FCOURT = R(-10.9, 10.9, -13.05, 14.2),
  FGATE = R(-2.1, 2.1, 12.4, 20),
  FDOOR = R(-1.35, 1.35, -16.6, -11.4); // the court, the way in under the gate arch, the doorway
// The road he came by, north from the gate (court coordinates): straight out, then round to the east and lost in
// the smoke. The dunes are levelled along it (level.js).
export const FROAD = [
  [0, 15.2],
  [0, 26],
  [0.8, 36],
  [4, 47],
  [11, 58],
  [23, 67],
  [40, 73],
  [62, 76],
  [92, 76],
];

export function buildFore(scene, kit) {
  const obs = [],
    q = rng(613),
    Q = (a, b) => a + q() * (b - a),
    X = (x) => FORE.x + x,
    Z = (z) => FORE.z + z;
  const { tex, ashlar, paving, veinTex, cluster, shard, mIron } = kit;
  // The court is seen twice: as the war left it, and whole (level.setSite's `after`: the seal has undone the
  // Usurper's years, and he walks out into it in daylight). Most of it is in both; `only(war, ...)` and
  // `only(whole, ...)` build what belongs to one of them, and each has its own obstacles.
  const war = new T.Group(),
    whole = new T.Group(),
    obsWhole = [];
  let layer = null;
  const only = (g, fn) => {
    const n = scene.children.length,
      was = layer;
    layer = g;
    fn();
    layer = was;
    for (const m of scene.children.slice(n)) g.add(m);
  };
  const block = (x, z, r) => {
    const o = { x: X(x), z: Z(z), r };
    if (layer !== whole) obs.push(o);
    if (layer !== war) obsWhole.push(o);
  };
  const V = (x, y, z) => new T.Vector3(x, y, z),
    M = new T.Matrix4(),
    qt = new T.Quaternion(),
    eu = new T.Euler(),
    ONE = V(1, 1, 1);
  // Nothing here moves, so every piece is baked into place and merged: one mesh per material.
  const bins = new Map();
  const put = (geo, mat, x, y, z, ry = 0, rx = 0, rz = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(M.compose(V(X(x), y, Z(z)), qt.setFromEuler(eu.set(rx, ry, rz)), ONE));
    let b = bins.get(layer);
    if (!b) bins.set(layer, (b = new Map()));
    if (!b.has(mat)) b.set(mat, []);
    b.get(mat).push(g);
  };
  // boxes and drums whose texture coordinates are in metres, so stone courses are one size on everything
  const tbox = (w, h, d) => {
    const g = new T.BoxGeometry(w, h, d),
      uv = g.attributes.uv,
      dims = [
        [d, h],
        [d, h],
        [w, d],
        [w, d],
        [w, h],
        [w, h],
      ];
    for (let f = 0; f < 6; f++)
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]);
      }
    return g;
  };
  const tcyl = (rt, rb, h, n = 20) => {
    const g = new T.CylinderGeometry(rt, rb, h, n),
      uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2 * PI * rb, uv.getY(i) * h);
    return g;
  };
  const box = (w, h, d, mat, x, y, z, ry, rx, rz) => put(tbox(w, h, d), mat, x, y, z, ry, rx, rz);
  const stone = (c) => toon(c, { map: tex(ashlar, 1 / 3.9, 1 / 2.6) });
  const mWall = stone(new T.Color(1.2, 1.06, 0.97)),
    mKeep = stone(0x988c8a), // (the vault's stone is painted dark, for its own light: out here it is lifted)
    mTrim = stone(new T.Color(1.5, 1.36, 1.24)),
    mSlate = toon(SLATE, { map: slates() }),
    mWood = toon(0x4a3524),
    mChar = toon(0x1a1513),
    mDark = new T.MeshBasicMaterial({ color: 0x070506 });
  // (the same stones as they are on a bench, whose painting is lighter: the walls', and the pale dressings')
  const WALL = 0x82848f,
    TRIM = 0x91949f,
    KEEP = 0x47464e;
  const shades = (i) => {
    const k = 0.9 + 0.2 * Math.abs(Math.sin(i * 12.9));
    return (p, c) => c.multiplyScalar(k);
  };

  // ---- ground: the court's paving, running out under the gate and in under the doors; a worn road outside
  const flat = (w, d, mat, x, y, z) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, d), mat);
    m.rotation.x = -PI / 2;
    m.position.set(X(x), y, Z(z));
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  // Before the doors it gives way to a darker floor with a kerb of pale stone round it. All of it lies in one plane, each piece in a hole
  // cut for it in the last. (Owner, 26 Dec 2026: the dead by the doors flickered. The dark floor was a sheet laid 8 mm over the court's, at
  // the very height the blood under them lies at (`pool`, halls.js): the two fought over every pixel of it.)
  const APRON = { x: 3.7, z0: -13.5, z1: -9.1, kerb: 0.24 };
  {
    const { x, z0, z1, kerb } = APRON,
      w = 24.6,
      d = 33.6,
      top = -1.6 - d / 2;
    // the part of the court between these, its painting where it would be if the court were whole
    const part = (xa, za, xb, zb) => {
      const g = new T.PlaneGeometry(xb - xa, zb - za).rotateX(-PI / 2).translate((xa + xb) / 2, 0, (za + zb) / 2),
        p = g.attributes.position,
        uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, 1 - (p.getZ(i) - top) / d);
      return g;
    };
    const lay = (parts, mat) => {
      const m = new T.Mesh(mergeGeometries(parts), mat);
      m.position.set(X(0), 0.012, Z(0));
      m.receiveShadow = true;
      scene.add(m);
    };
    const xk = x + kerb,
      zk = z1 + kerb;
    lay(
      [part(-w / 2, top, -xk, zk), part(xk, top, w / 2, zk), part(-xk, top, xk, z0), part(-w / 2, zk, w / 2, top + d)],
      toon(new T.Color(1.35, 1.22, 1.1), { map: tex(paving, w / 2.9, d / 2.9) }),
    );
    flat(x * 2, z1 - z0, toon(0xa89c94, { map: tex(paving, 3, 2) }), 0, 0.012, (z0 + z1) / 2);
    // the kerb: long stones end to end, their tops level with the paving
    const stones = (n, len, at) => {
      for (let i = 0; i < n; i++) at(len / n, (i + 0.5) * (len / n));
    };
    // (no gap between them: the sand under the court shone through it)
    stones(7, xk * 2, (l, s) => box(l, 0.1, kerb, mTrim, -xk + s, -0.038, z1 + kerb / 2));
    for (const sd of [-1, 1])
      stones(4, z1 - z0, (l, s) => box(kerb, 0.1, l, mTrim, sd * (x + kerb / 2), -0.038, z0 + s));
  }
  // the road: a ribbon along FROAD that starts where the court's paving ends (the two used to overlap in one plane under the arch, and flickered)
  {
    const cv = new T.CatmullRomCurve3(FROAD.map(([x, z]) => V(X(x), 0.012, Z(z)))),
      n = 80,
      pts = cv.getSpacedPoints(n),
      L = cv.getLength(),
      pos = [],
      uv = [],
      nor = [],
      idx = [];
    for (let i = 0; i <= n; i++) {
      const p = pts[i],
        a = pts[Math.max(0, i - 1)],
        c = pts[Math.min(n, i + 1)],
        dx = c.x - a.x,
        dz = c.z - a.z,
        l = Math.hypot(dx, dz),
        w = (5.2 - 1.4 * Math.min(1, (i / n) * 3)) / 2;
      pos.push(p.x - (dz / l) * w, p.y, p.z + (dx / l) * w, p.x + (dz / l) * w, p.y, p.z - (dx / l) * w);
      uv.push(0, ((i / n) * L) / 3, 2, ((i / n) * L) / 3);
      nor.push(0, 1, 0, 0, 1, 0);
      if (i < n) {
        const k = i * 2;
        idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
    const rg = new T.BufferGeometry();
    rg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    rg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    rg.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    rg.setIndex(idx);
    const m = new T.Mesh(rg, toon(0xb8aa9c, { map: tex(paving, 1, 1) }));
    m.receiveShadow = true;
    scene.add(m);
  }

  // ---- the country the road crosses (owner, Nov 2026: it used to stop at nothing): Joshua trees, rock and dry scrub.
  // Its own random numbers, so the court's stay as they were.
  {
    const t = rng(771),
      TQ = (a, b) => a + t() * (b - a),
      UPV = V(0, 1, 0),
      shagTex = canvasTex(128, (c, n) => {
        speck(c, n, [214, 206, 192], 26, t);
        for (let i = 0; i < 260; i++) {
          c.fillStyle = `rgba(0,0,0,${0.1 + t() * 0.3})`;
          c.fillRect(t() * n, t() * n, 1 + t() * 1.6, 8 + t() * 26);
        }
        for (let i = 0; i < 60; i++) {
          c.fillStyle = 'rgba(255,255,255,.2)';
          c.fillRect(t() * n, t() * n, 1, 6 + t() * 14);
        }
      }),
      mBark = toon(0x5c4a3a, { map: shagTex }),
      mShag = toon(0x6a5a40, { map: shagTex }),
      mLeaf = toon(0x56683a),
      mLeaf2 = toon(0x6f7a3c),
      mHeart = toon(0x3c4a2c),
      mRock = toon(0x8c7c6c),
      mScrub = toon(0x8a8450);
    const gy = (x, z) => kit.dune(X(x), Z(z));
    const tilt = (dir, az, ang) => {
      const u = V(dir.z, 0, -dir.x);
      if (u.lengthSq() < 1e-4) u.set(1, 0, 0);
      u.normalize();
      const v = V(0, 0, 0).crossVectors(dir, u);
      return dir
        .clone()
        .multiplyScalar(Math.cos(ang))
        .addScaledVector(u, Math.cos(az) * Math.sin(ang))
        .addScaledVector(v, Math.sin(az) * Math.sin(ang));
    }; // `ang` off `dir`, round it by `az`
    const along = (g, dir) => g.applyQuaternion(qt.setFromUnitVectors(UPV, dir));
    // a Joshua tree: a thick trunk that forks and forks again, each arm ending in a skirt of dead leaves and a ball of spikes
    // (Owner, Nov 2026: more detail.) Bark with its shag painted on, a knuckle at every fork, and each arm ending in a
    // rosette of thin blades (it was a faceted ball and ten spikes) over a skirt of dead ones.
    const limb = (p, dir, len, rad, depth) => {
      const g = new T.CylinderGeometry(rad * 0.8, rad, len, 10, 3);
      {
        const q2 = g.attributes.position;
        for (let i = 0; i < q2.count; i++) {
          const k = 1 + 0.07 * Math.sin(q2.getY(i) * 9 + q2.getX(i) * 20);
          q2.setX(i, q2.getX(i) * k);
          q2.setZ(i, q2.getZ(i) * k);
        }
        g.computeVertexNormals();
      }
      g.translate(0, len / 2, 0);
      put(along(g, dir), mBark, p.x, p.y, p.z);
      const e = p.clone().addScaledVector(dir, len);
      if (!depth) {
        const sk = new T.CylinderGeometry(rad * 1.15, rad * 2.0, len * 0.45, 12, 1, true);
        sk.translate(0, len * 0.74, 0);
        put(along(sk, dir), mShag, p.x, p.y, p.z);
        for (let i = 0; i < 12; i++) {
          const L = TQ(0.3, 0.5),
            c = new T.ConeGeometry(0.03, L, 3);
          c.translate(0, L / 2, 0);
          put(
            along(c, tilt(dir, TQ(0, 6.3), TQ(2.2, 2.75))),
            mShag,
            e.x - dir.x * len * 0.12,
            e.y - dir.y * len * 0.12,
            e.z - dir.z * len * 0.12,
          );
        } // dead blades, hanging
        put(new T.SphereGeometry(rad * 1.5, 8, 6), mHeart, e.x, e.y, e.z);
        for (let i = 0; i < 42; i++) {
          const L = TQ(0.45, 0.75),
            c = new T.ConeGeometry(0.046, L, 4);
          c.scale(1, 1, 0.4);
          c.translate(0, L / 2, 0);
          put(along(c, tilt(dir, TQ(0, 6.3), Math.acos(1 - 1.25 * t()))), i % 3 ? mLeaf : mLeaf2, e.x, e.y, e.z);
        }
        return;
      }
      put(new T.SphereGeometry(rad * 0.84, 10, 8), mBark, e.x, e.y, e.z);
      const n = depth > 1 && t() < 0.3 ? 3 : 2,
        a0 = TQ(0, 6.3);
      for (let k = 0; k < n; k++) {
        const d2 = tilt(dir, a0 + (k / n) * 2 * PI + TQ(-0.5, 0.5), TQ(0.55, 0.95));
        d2.y += 0.3;
        limb(e, d2.normalize(), len * TQ(0.6, 0.8), rad * 0.74, depth - 1);
      }
    };
    for (const [x, z, h] of [
      [-6.5, 22, 4.6],
      [7.5, 26, 5.6],
      [-9, 33, 6.4],
      [5.5, 38, 4.2],
      [-4, 44, 5.2],
      [12, 43, 6.0],
      [-1, 54, 6.6],
      [4, 63, 5.0],
      [-10, 60, 4.4],
      [17, 52, 4.8],
      [20, 76, 5.8],
      [30, 60, 5.2],
      [-16, 47, 5.6],
      [36, 82, 6.0],
      [48, 65, 5.0],
      [-24, 37, 4.8],
      [16, 30, 4.4],
      [-13, 20.5, 5.2],
    ])
      limb(
        V(x, gy(x, z) - 0.4, z),
        V(TQ(-0.12, 0.12), 1, TQ(-0.12, 0.12)).normalize(),
        h * 0.4 + 0.4,
        h * 0.05,
        h > 5 ? 3 : 2,
      );
    for (let i = 0; i < 70; i++) {
      const x = TQ(-34, 62),
        z = TQ(16.5, 86);
      if (
        lineOff(FROAD, x, z) < 3.6 ||
        (z < 17.5 && Math.abs(x) < 14) ||
        Math.hypot(x + 21, z - 24) < 5 ||
        Math.hypot(x - 26, z - 18) < 5.5
      )
        continue;
      if (i % 3) {
        const s = TQ(0.2, 0.85),
          g = new T.DodecahedronGeometry(s, 0);
        g.scale(1.25, 0.6, 1);
        put(g, mRock, x, gy(x, z) + s * 0.1, z, TQ(0, 3), TQ(-0.2, 0.2));
      } else
        for (let k = 0; k < 7; k++) {
          const L = TQ(0.35, 0.7),
            c = new T.ConeGeometry(0.035, L, 4);
          c.translate(0, L / 2, 0);
          put(
            along(c, tilt(UPV, TQ(0, 6.3), TQ(0.1, 0.9))),
            mScrub,
            x + TQ(-0.15, 0.15),
            gy(x, z) - 0.05,
            z + TQ(-0.15, 0.15),
          );
        }
    }
  }

  // ---- the enclosing walls: dressed stone, a walk along the top behind what is left of the battlements
  const WH = 6.4,
    XW = 11.6,
    ZN = 14.9;
  const run = (x0, z0, x1, z1, bite) => {
    const len = Math.hypot(x1 - x0, z1 - z0),
      ry = Math.atan2(x1 - x0, z1 - z0) + PI / 2,
      ux = (x1 - x0) / len,
      uz = (z1 - z0) / len,
      mx = (x0 + x1) / 2,
      mz = (z0 + z1) / 2;
    box(len, WH, 1.2, mWall, mx, WH / 2, mz, ry);
    box(len, 0.9, 1.5, mKeep, mx, 0.45, mz, ry);
    box(len, 0.24, 1.5, mTrim, mx, WH + 0.12, mz, ry);
    for (let s = 0.7; s < len - 0.6; s += 1.7) {
      const m = () => box(0.9, 0.8, 0.5, mWall, x0 + ux * s, WH + 0.64, z0 + uz * s, ry);
      if (q() < 0.22 || (bite && Math.abs(s - bite) < 2.6)) only(whole, m);
      else m();
    }
  }; // merlons, with gaps where they have been knocked off
  run(-XW, -13.4, -XW, ZN + 0.6);
  run(XW, -13.4, XW, ZN + 0.6, 17);
  run(-XW - 0.6, ZN, -3.4, ZN);
  run(3.4, ZN, XW + 0.6, ZN);
  for (const sd of [-1, 1])
    for (const z of [-6.5, 0.5, 7.5]) {
      box(0.7, 4.6, 1.0, mWall, sd * (XW - 0.75), 2.3, z);
      {
        const s = new T.Shape();
        s.moveTo(0, 0);
        s.lineTo(0.55, 0);
        s.lineTo(0.55, 0.9);
        const g = new T.ExtrudeGeometry(s, { depth: 1.0, bevelEnabled: false });
        g.translate(0, 0, -0.5);
        put(g, mWall, sd * (XW - 1.1), 4.6, z, sd > 0 ? 0 : PI);
      }
    } // buttresses, each weathered back to the wall by a sloped top (a wedge: it was a tilted block, which stuck out past the buttress's face and down through the banner's pole)
  // the east wall has taken something heavy: a bite out of its top, and what came down lying at its foot
  only(war, () => {
    const W = work();
    for (let i = 0; i < 16; i++) {
      const s = Q(0.3, 0.9);
      W.put('fair', chunk(s * 1.5, s, s, { seed: i + 3, breaks: 1 + (i % 2), b: 0.03 }), {
        at: [X(XW - 1.2 - Q(0, 2.4)), s * 0.4, Z(3.4 + Q(-2.6, 2.6))],
        turn: ((ry) => [Q(-0.4, 0.4), ry, Q(-0.4, 0.4)])(Q(0, 3)),
        tint: WALL,
        paint: shades(i),
      });
    }
    W.done(scene);
    block(XW - 1.9, 3.4, 1.5);
    block(XW - 1.6, 1.6, 1.0);
    block(XW - 1.6, 5.2, 1.0);
  });
  // the gate: two square towers and an arch between them; one leaf hangs from a hinge, the other lies in the court
  for (const sd of [-1, 1]) {
    box(2.2, 8.4, 2.4, mWall, sd * 3.5, 4.2, ZN);
    box(2.5, 1.0, 2.7, mKeep, sd * 3.5, 0.5, ZN);
    box(2.5, 0.3, 2.7, mTrim, sd * 3.5, 8.55, ZN);
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const m = () => box(0.7, 0.7, 0.7, mWall, sd * 3.5 + a * 0.85, 9.05, ZN + b * 0.95);
        if (sd > 0 && a > 0 && b < 0) only(whole, m);
        else m();
      }
  }
  // a leaf of it, by its middle; the back wall of a leaf swung against a tower is not made. `s` -1: hinged on the other side
  const leafAt = (W, x, y, z, ry, rx, rz, o, s = 1) =>
    W.within(
      new T.Matrix4()
        .compose(V(X(x), y, Z(z)), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), V(s, 1, 1))
        .multiply(new T.Matrix4().makeTranslation(-1.15, -2.2, 0)),
      () => gateLeaf(W, 2.3, 4.4, o),
    );
  {
    const sh = new T.Shape();
    sh.moveTo(-2.4, 3.5);
    sh.absellipse(0, 3.5, 2.4, 1.5, PI, 0, true);
    sh.lineTo(2.4, 6.9);
    sh.lineTo(-2.4, 6.9);
    sh.lineTo(-2.4, 3.5);
    put(new T.ExtrudeGeometry(sh, { depth: 1.6, bevelEnabled: false, curveSegments: 18 }), mWall, 0, 0, ZN - 0.8);
    box(5.0, 0.26, 1.9, mTrim, 0, 7.03, ZN);
    only(war, () => {
      const W = work(),
        o = { tint: 0x7d6450, dark: 0x5a4735, broken: true };
      // hanging open, off true, clear of the tower's foot
      leafAt(W, -3.33, 2.3, ZN - 2.02, 2.62, 0, -0.07, { ...o, seed: 11, back: true });
      for (const k of [-0.9, -0.3, 0.3, 0.9]) block(-3.33 - k * 0.867, ZN - 2.02 - k * 0.498, 0.25);
      // torn off and thrown down in the corner by the gate, out of the way of the opening's fight (26 Dec 2026: it lay where the men of it
      // fall, and they were in the wood of it to the ears); nobody walks through it
      leafAt(W, 7.4, 0.075, 12.0, 1.4, -PI / 2, 0, { ...o, seed: 12, pull: [2.2, 1.7] });
      for (const k of [-1.3, 0, 1.3]) block(7.4 + k, 12.0 + k * 0.17, 1.0);
      W.done(scene);
    });
    only(whole, () => {
      const W = work();
      for (const sd of [-1, 1])
        leafAt(W, sd * 3.62, 2.2, ZN - 1.5, PI, 0, 0, { seed: 12 + sd, dust: [0xa8957c, 0.4] }, -sd);
      W.done(scene);
    });
  } // both leaves, swung back against the towers

  // ---- the south front: a tall middle tower with the doors in it, a wing either side, a round turret at each end
  const ZF = -13.4,
    TW = 7.2,
    TH = 16.5,
    DW = 1.5,
    DS = 2.9; // the tower's face; the doorway's half-width and springing
  {
    const sh = new T.Shape();
    sh.moveTo(-TW / 2, 0);
    sh.lineTo(TW / 2, 0);
    sh.lineTo(TW / 2, TH);
    sh.lineTo(-TW / 2, TH);
    sh.lineTo(-TW / 2, 0);
    const hl = new T.Path();
    hl.moveTo(-DW, 0);
    hl.lineTo(DW, 0);
    hl.lineTo(DW, DS);
    hl.absarc(0, DS, DW, 0, PI, false);
    hl.lineTo(-DW, 0);
    sh.holes.push(hl);
    put(new T.ExtrudeGeometry(sh, { depth: 4.6, bevelEnabled: false, curveSegments: 20 }), mKeep, 0, 0, ZF - 4.6); // the doorway is a passage through its whole depth
    const W = work();
    W.at(X(0), 0, Z(ZF), 0, () => {
      surround(W, DW, DS, { w: 0.4, d: 0.24, n: 13, key: 'device', tint: TRIM, dark: 0x787b86, seed: 3 });
      // an outer order over it, its two ends on corbels
      W.at(0, DS, 0, 0, () =>
        voussoirs(
          W,
          [
            [DW + 0.56, -0.05],
            [DW + 0.56, 0.12],
            [DW + 0.64, 0.2],
            [DW + 0.72, 0.22],
            [DW + 0.78, 0.15],
            [DW + 0.8, -0.05],
          ],
          14,
          { tint: TRIM, seed: 4 },
        ),
      );
      for (const sd of [-1, 1]) {
        W.put('fair', hewnBlock(0.36, 0.13, 0.34, 0.02), { at: [sd * (DW + 0.68), DS - 0.065, 0.12], tint: TRIM });
        W.put('fair', hewnBlock(0.26, 0.12, 0.24, 0.03), { at: [sd * (DW + 0.68), DS - 0.19, 0.08], tint: TRIM });
        W.put('fair', hewnBlock(0.15, 0.1, 0.15, 0.03), { at: [sd * (DW + 0.68), DS - 0.3, 0.04], tint: TRIM });
      }
    });
    for (const y of [6.4, 13.2]) box(TW + 0.3, 0.3, 4.9, mTrim, 0, y, ZF - 2.3); // string courses
    for (const sd of [-1, 1]) {
      box(1.0, TH, 0.6, mKeep, sd * (TW / 2 - 0.42), TH / 2, ZF + 0.25);
      box(1.1, 1.2, 0.8, mTrim, sd * (TW / 2 - 0.45), 0.6, ZF + 0.3);
    } // corner pilasters
    box(TW + 0.8, 0.7, 5.4, mTrim, 0, TH + 0.35, ZF - 2.3);
    for (let i = 0; i < 5; i++)
      for (const b of [-1, 1]) box(0.9, 0.9, 0.6, mKeep, -3.2 + i * 1.6, TH + 1.15, ZF - 2.3 + b * 2.3);
    {
      const g = spire(4.4, 8.5, 4, true);
      g.rotateY(PI / 4);
      put(g, mSlate, 0, TH + 0.7 + 4.25, ZF - 2.3);
      put(new T.CylinderGeometry(0.05, 0.09, 1.8, 6), mIron, 0, TH + 9.9, ZF - 2.3);
    }
    // the round window over the doors: a wheel of stone, most of its glass out, and the Usurper's pushing through it
    {
      W.at(X(0), 9.7, Z(ZF + 0.05), 0, () => roseStone(W, 1.45, { tint: TRIM, dark: KEEP, seed: 6 }));
      const back = (hex) => {
        const m = new T.Mesh(new T.CircleGeometry(1.45, 28), new T.MeshBasicMaterial({ color: hex }));
        m.position.set(X(0), 9.7, Z(ZF + 0.02));
        scene.add(m);
      };
      only(war, () => back(new T.Color(0.035, 0.1, 0.095)));
      only(whole, () => back(0x08070a));
      for (const g of [war, whole])
        only(g, () => {
          const G = work();
          G.at(X(0), 9.7, Z(ZF + 0.035), 0, () => roseGlass(G, 1.45, { whole: g === whole }));
          G.done(scene, { cast: false });
        });
    }
    W.done(scene);
    for (const [x, y, w] of [
      [-2.1, 14.6, 0.34],
      [2.1, 14.6, 0.34],
      [-2.1, 7.6, 0.3],
      [2.1, 7.6, 0.3],
    ]) {
      const m = new T.Mesh(new T.PlaneGeometry(w, 1.5), mDark);
      m.position.set(X(x), y, Z(ZF + 0.03));
      scene.add(m);
    } // loops
  }
  // inside the doorway: the leaves stand open against the passage walls, and past them it is dark, with the Door's light coming up from below
  {
    const W = work();
    for (const sd of [-1, 1])
      W.within(
        new T.Matrix4()
          .makeRotationY((-sd * PI) / 2 + sd * 0.12)
          .setPosition(X(sd * (DW - 0.14)), 0.01, Z(ZF - 0.75))
          .scale(V(-sd, 1, 1)),
        () => gateLeaf(W, 1.5, 3.6, { seed: 15 + sd, tint: 0x5f4c3b, dark: 0x453628 }),
      );
    W.done(scene);
  }
  {
    const t = canvasTex(64, (g, n) => {
      const gr = g.createLinearGradient(0, 0, 0, n);
      gr.addColorStop(0, '#020303');
      gr.addColorStop(0.45, '#061413');
      gr.addColorStop(0.8, '#1c5a52');
      gr.addColorStop(1, '#3f9a8c');
      g.fillStyle = gr;
      g.fillRect(0, 0, n, n);
      g.fillStyle = 'rgba(2,3,3,.55)';
      for (let k = 0; k < 4; k++) g.fillRect(0, n * (0.74 + k * 0.07), n, n * 0.016);
    }); // the first treads of the stair down, their edges dark against the light
    const m = new T.Mesh(new T.PlaneGeometry(DW * 2, DS + DW), new T.MeshBasicMaterial({ map: t }));
    m.position.set(X(0), (DS + DW) / 2, Z(ZF - 3.3));
    war.add(m);
    const d = new T.Mesh(new T.PlaneGeometry(DW * 2, DS + DW), mDark);
    d.position.copy(m.position);
    whole.add(d);
  } // afterwards it is only an unlit passage
  const doorL = new T.PointLight(0x7fe0d0, 14, 15, 2);
  doorL.position.set(X(0), 1.6, Z(ZF - 1.2));
  doorL.userData.base = 14;
  war.add(doorL);
  // four lights side by side, each of small lozenge panes: greenish old glass, no two alike; `all`: none is out
  const leaded = (all) => {
    const c = document.createElement('canvas'),
      b = rng(829);
    c.width = 512;
    c.height = 384;
    const g = c.getContext('2d'),
      dx = 32,
      dy = 38;
    g.fillStyle = '#0b0a0c';
    g.fillRect(0, 0, 512, 384);
    for (let j = -1; j < 22; j++)
      for (let i = -1; i < 18; i++) {
        const x = i * dx + (j % 2 ? dx / 2 : 0),
          y = (j * dy) / 2,
          out = b(),
          t = b();
        if (!all && out < 0.4 + 0.25 * Math.sin(i * 0.9 + j * 0.35)) continue;
        const k = (all ? 1 : 0.62) * (0.62 + 0.55 * t);
        g.fillStyle = `rgb(${(74 * k) | 0},${(92 * k) | 0},${(98 * k) | 0})`;
        g.beginPath();
        g.moveTo(x, y - dy / 2 + 2.4);
        g.lineTo(x + dx / 2 - 2, y);
        g.lineTo(x, y + dy / 2 - 2.4);
        g.lineTo(x - dx / 2 + 2, y);
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(220,235,235,.12)';
        g.beginPath();
        g.moveTo(x, y - dy / 2 + 3);
        g.lineTo(x + dx / 2 - 3, y);
        g.lineTo(x - dx / 2 + 3, y);
        g.closePath();
        g.fill();
      }
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  // the wings, with two tall windows each, and the body of the building behind
  const WGH = 9.8,
    ZW = -14.2;
  const WW = work(),
    lights4 = [];
  for (const sd of [-1, 1]) {
    box(7.0, WGH, 3.0, mKeep, sd * 7.1, WGH / 2, ZW - 1.5);
    box(7.0, 1.1, 0.8, mTrim, sd * 7.1, 0.55, ZW + 0.3);
    box(7.2, 0.3, 3.2, mTrim, sd * 7.1, WGH + 0.15, ZW - 1.5);
    box(7.0, 0.22, 0.3, mTrim, sd * 7.1, 6.4, ZW + 0.1);
    for (let i = 0; i < 5; i++) {
      const m = () => box(0.9, 0.8, 0.5, mKeep, sd * (4.2 + i * 1.45), WGH + 0.7, ZW - 0.3);
      if (sd < 0 && i > 2) only(whole, m);
      else m();
    }
    for (const wx of [5.3, 8.6]) {
      lights4.push([sd * wx, 2.4]);
      WW.at(X(sd * wx), 2.4, Z(ZW + 0.03), 0, () => {
        surround(WW, 0.55, 2.6, { w: 0.24, d: 0.14, n: 7, courses: 6, tint: TRIM, foot: false, seed: wx * 2 + sd });
        WW.put('fair', hewnBlock(1.76, 0.15, 0.36, 0.02), { at: [0, -0.07, 0.13], tint: TRIM });
        WW.put('fair', hewnBlock(1.6, 0.1, 0.24, 0.03), { at: [0, -0.19, 0.07], tint: TRIM });
        // iron let into the stone: two uprights and three across
        for (const k of [-0.19, 0.19])
          WW.put('iron', hewnBlock(0.03, 3.05, 0.03, 0.006), { at: [k, 1.52, 0.05], tint: 0x2b2c33 });
        for (const y of [0.62, 1.4, 2.18, 2.72])
          WW.put('iron', hewnBlock(1.12, 0.035, 0.022, 0.006), { at: [0, y, 0.035], tint: 0x2b2c33 });
      });
    }
  }
  WW.done(scene);
  // their glass: small panes in lead, a good many out while the war is on
  for (const g of [war, whole])
    only(g, () => {
      const parts = lights4.map(([x, y], i) => {
          const sp = new T.Shape();
          sp.moveTo(-0.55, 0);
          sp.lineTo(0.55, 0);
          sp.lineTo(0.55, 2.6);
          sp.absarc(0, 2.6, 0.55, 0, PI);
          sp.lineTo(-0.55, 0);
          const s = new T.ShapeGeometry(sp, 12),
            uv = s.attributes.uv;
          for (let k = 0; k < uv.count; k++) uv.setXY(k, (uv.getX(k) + 0.55 + i * 1.1) / 4.4, uv.getY(k) / 3.2);
          return s.translate(X(x), y, Z(ZW + 0.04));
        }),
        m = new T.Mesh(mergeGeometries(parts), toon(0xffffff, { map: leaded(g === whole), shine: 0.8 }));
      m.receiveShadow = true;
      scene.add(m);
    });
  box(27, 12.5, 14, mKeep, 0, 6.25, -24.6);
  {
    const sh = new T.Shape();
    sh.moveTo(-7.4, 0);
    sh.lineTo(7.4, 0);
    sh.lineTo(0, 6.2);
    sh.lineTo(-7.4, 0);
    const g = new T.ExtrudeGeometry(sh, { depth: 27.4, bevelEnabled: false });
    g.rotateY(PI / 2);
    put(g, mSlate, -13.7, 12.5, -24.6);
  } // the hall roof, ridge east to west
  // the turrets: the east one whole under its cap; the west one's cap is gone and glass stands out of it against the sky
  for (const sd of [-1, 1]) {
    const x = sd * 11.7,
      z = -14.7,
      h = sd < 0 ? 11.2 : 12.6;
    put(tcyl(2.0, 2.15, h), mKeep, x, h / 2, z);
    put(tcyl(2.3, 2.3, 0.9, 20), mTrim, x, 0.45, z);
    put(new T.CylinderGeometry(2.25, 2.0, 0.5, 20), mTrim, x, h - 2.2, z);
    const cap = () => {
      put(new T.CylinderGeometry(2.3, 2.05, 0.4, 20), mTrim, x, h + 0.2, z);
      put(spire(2.6, 5.2, 20), mSlate, x, h + 0.4 + 2.6, z);
    };
    if (sd > 0) cap();
    else
      (only(whole, cap),
        only(war, () => {
          for (let i = 0; i < 9; i++) {
            const a = i * 0.7,
              hh = Q(0.3, 1.5);
            put(tbox(0.9, hh, 0.5), mKeep, x + Math.sin(a) * 1.75, h + hh / 2 - 0.05, z + Math.cos(a) * 1.75, a);
          }
          cluster(X(x + 0.2), h - 0.4, Z(z + 0.3), 3.4, 0.22);
          cluster(X(x - 0.7), h - 0.3, Z(z - 0.2), 2.2, -0.35);
          cluster(X(x + 0.9), h - 0.3, Z(z + 0.9), 1.6, 0.5);
        }));
    for (const y of [4.2, 8.2]) {
      const m = new T.Mesh(new T.PlaneGeometry(0.3, 1.3), mDark);
      m.position.set(X(x - sd * 0.9), y, Z(z + 1.96));
      m.rotation.y = -sd * 0.45;
      scene.add(m);
    }
  }
  // more of the place beyond the walls, dark against the sky. (Owner, 5 Dec 2026: two of these stood north of the gate, out on the
  // open sand by the road, where there is no "place" for them to be part of: plain dark blocks with nothing round them. Gone.
  // What is left stands behind the front and beside the court.)
  for (const [x, z, w, h, cap] of [
    [-24, -30, 5, 19, 1],
    [22, -34, 6, 15, 0],
    [31, -12, 5, 12, 1],
    [-30, 6, 6, 11, 0],
    [14, -44, 7, 22, 1],
  ]) {
    box(w, h, w, mSlate, x, h / 2, z, 0.3);
    if (cap) {
      const g = spire(w * 0.82, w * 1.3, 4, true);
      g.rotateY(PI / 4 + 0.3);
      put(g, mSlate, x, h + w * 0.65, z);
    } else
      for (let i = 0; i < 4; i++)
        box(
          w * 0.3,
          0.9,
          w * 0.3,
          mSlate,
          x + (i % 2 ? 1 : -1) * w * 0.36,
          h + 0.4,
          z + (i < 2 ? 1 : -1) * w * 0.36,
          0.3,
        );
  }

  // ---- glass: out of the doorway and along the foot of the front, thickest at the doors; veins in the paving before them
  only(war, () => {
    for (const [x, z, h, lean] of [
      [-2.1, ZF + 0.5, 1.5, 0.3],
      [2.2, ZF + 0.4, 1.1, -0.35],
      [-3.3, ZF + 0.3, 0.7, 0.2],
      [3.4, ZF + 0.5, 0.8, -0.15],
      [-5.9, ZW + 0.9, 0.9, 0.3],
      [7.4, ZW + 0.8, 0.6, -0.4],
      [-1.25, ZF - 1.0, 0.6, -0.5],
      [1.2, ZF - 2.0, 0.7, 0.5],
    ])
      cluster(X(x), 0.02, Z(z), h, lean);
    block(-2.1, ZF + 0.5, 0.6);
    block(2.2, ZF + 0.4, 0.5);
    for (let i = 0; i < 5; i++) {
      const a = Q(0, 6.3);
      shard(
        X(Math.cos(a) * Q(0.3, 1.2)),
        9.7 + Math.sin(a) * Q(0.3, 1.2),
        Z(ZF + 0.08),
        Q(0.5, 1.1),
        PI / 2 + Q(-0.5, 0.5),
        Q(-0.6, 0.6),
        0,
      );
    } // through the round window
    for (const [x, y, sd] of [
      [-5.3, 4.4, -1],
      [-8.6, 3.2, -1],
      [5.3, 5.2, 1],
    ])
      for (let n = 0; n < 3; n++)
        shard(X(x + Q(-0.2, 0.2)), y + Q(-0.3, 0.3), Z(ZW + 0.08), Q(0.3, 0.7), PI / 2 + Q(-0.6, 0.1), Q(-0.5, 0.5), 0); // and the wings' windows
    {
      const m = new T.Mesh(
        new T.PlaneGeometry(9, 7),
        new T.MeshBasicMaterial({
          map: veinTex(1024, 512, 16, 83, true),
          color: new T.Color(0.3, 0.86, 0.76),
          transparent: true,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
      );
      m.rotation.x = -PI / 2;
      m.rotation.z = PI / 2;
      m.position.set(X(0), 0.03, Z(ZF + 3.6));
      m.renderOrder = ON_GROUND.light;
      scene.add(m);
    }
  });

  // ---- what stood in the court: a pair of obelisks either side of the way to the doors. One has been broken off short.
  for (const sd of [-1, 1]) {
    const x = sd * 5.4,
      z = 5.2;
    block(x, z, 1.25);
    const stand = (o) => {
      const W = work();
      W.at(X(x), 0, Z(z), 0, () => obelisk(W, { tint: TRIM, dark: KEEP, seed: 4 + sd, ...o }));
      W.done(scene);
    };
    if (sd > 0) stand();
    else
      (only(whole, stand),
        only(war, () => {
          stand({ broken: 1.5 });
          const W = work();
          W.at(X(x + 1.12), 0, Z(z - 1.05), 1.18, () => obeliskLength(W, 1.5, 4.0, { tint: TRIM, seed: 8 }));
          W.at(X(x + 2.25), 0, Z(z - 3.5), 1.3, () => obeliskLength(W, 4.1, 6.4, { tint: TRIM, seed: 9, tip: true }));
          block(x + 1.6, z - 2.2, 1.0);
          block(x + 2.6, z - 4.7, 0.8); // it fell south-east, clear of the way down the middle
          const bits = [];
          for (let i = 0; i < 9; i++) {
            const s = Q(0.15, 0.45);
            bits.push([X(x + Q(0.2, 3.4)), Z(z + Q(-5.6, -0.4)), s * 0.8]);
            Q(0, 6); // (the draws the old stones took, so that what is laid after them lands where it did)
          }
          Q(0, 9);
          rubble(W, bits, { tint: TRIM, seed: 5 });
          W.done(scene);
        }));
  }

  // ---- the barricade: carts, casks and stakes dragged across the court, and broken through in the middle
  const BZ = -3.4;
  const wreck = (W, x, z, ry, o) => {
    W.at(X(x), 0, Z(z), ry, () => {
      // on its side, the one wheel in the air; the other has come off, and lies by it
      W.at(
        0.3,
        0.78,
        0,
        0,
        () =>
          W.at(0, -0.95, 0, 0, () =>
            cart(W, { l: 2.8, side: 0.56, axle: 0.85, shafts: [0.5, 0.95, 3.3], off: true, ...o }),
          ),
        0,
        1.5,
      );
      W.at(1.45, 0.05, -0.9, 0, () => wheel(W, 0.62, { seed: o.seed * 3, k: o.k, gone: o.gone }), PI / 2 - 0.05, 0.7);
      W.at(-0.9, 0, 0.9, 0.4, () => chest(W, 0.9, 0.5, 0.7, o)); // (and what was in it)
    });
    block(x, z, 1.5);
  };
  only(war, () => {
    const W = work();
    wreck(W, 4.2, BZ, 0.25, { seed: 21, k: 0.2, gone: 3, tint: 0x6b625c, dark: 0x4a4440 }); // (burnt)
    wreck(W, -6.6, BZ + 0.5, -0.2, { seed: 22, k: 0.85 });
    wreck(W, -4.4, 25.5, 1.9, { seed: 23, k: 0.9, gone: 2 }); // and one that never reached the gate, off the side of the road
    const frise = (x, z, ry, broken) => {
      const len = broken ? 1.5 : 3.0;
      W.at(X(x), 0.62, Z(z), ry, () => spikes(W, len, 0.62, { seed: x })); // a log set with crossed stakes
      block(x, z, len * 0.42);
    };
    frise(-3.3, BZ, 0.1);
    frise(8.3, BZ - 0.3, -0.15);
    frise(1.9, BZ - 1.5, 1.0, true);
    for (const [x, z, s, r] of [
      [6.4, BZ + 0.6, 0.9, 0.3],
      [7.2, BZ + 0.9, 0.7, 1.1],
      [-9.4, BZ + 0.2, 0.9, 0.2],
      [-9.2, BZ + 0.1, 0.62, 0.9],
    ]) {
      const top = s < 0.8 && x < 0;
      W.at(X(x), top ? 0.9 : 0, Z(z), r, () => chest(W, s, s, s, { seed: x * 3, k: 0.86 }));
      if (!top) block(x, z, s * 0.75);
    }
    for (const [x, z, down] of [
      [-8.3, BZ - 0.6, 0],
      [9.9, BZ + 0.3, 0],
      [2.2, BZ + 2.1, 1],
      [-1.6, BZ - 2.2, 1],
    ]) {
      const ry = Q(0, 3);
      W.within(new T.Matrix4().makeRotationY(ry).setPosition(X(x), down ? 0.37 : 0, Z(z)), () =>
        W.at(down ? 0.45 : 0, 0, 0, 0, () => cask(W, { seed: x * 5, k: 0.86 }), 0, down ? PI / 2 : 0),
      );
      block(x, z, 0.45);
    }
    for (const [x, z, ry, t] of [
      [-1.2, BZ + 0.4, 0.4, 0.5],
      [0.4, BZ - 0.6, 2.1, 0.62],
      [2.9, BZ + 1.6, -0.6, 0.45],
      [-4.8, BZ - 1.4, 1.3, 0.55],
      [6.8, 8.5, 1.4, 0.5], // (clear of the captain's head all through the opening fight: from the gate it stood out of his helm)
      [-2.2, -9.2, 2.6, 0.5],
    ])
      W.at(X(x), 0, Z(z), ry, () => {
        const at = (l) => V(0, Math.cos(t) * l, Math.sin(t) * l - Math.tan(t));
        spear(W, at(2.3), at(0.17), { seed: x });
      }); // spears left standing in the ground, and in what they hit
    W.done(scene);
  });

  // ---- fire: the burnt cart, a heap of timbers by the west wall, a brazier kicked over by the gate
  const lights = [];
  only(war, () => {
    const fireAt = (x, y, z, s, li) => {
      kit.fire(X(x), y, Z(z), s);
      if (li) {
        const l = new T.PointLight(0xff7a30, li, 17, 2);
        l.position.set(X(x), y + 0.9, Z(z));
        l.userData.base = li;
        scene.add(l);
        lights.push(l);
      }
    };
    fireAt(4.3, 0.9, BZ + 0.1, 1.7, 15);
    fireAt(3.5, 0.3, BZ + 0.9, 1.0, 0);
    const W = work();
    for (let i = 0; i < 7; i++) {
      const l = Q(1.4, 2.4),
        x = -8.9 + Q(-0.6, 0.6),
        z = 9.2 + Q(-0.5, 0.5),
        ry = Q(0, 3),
        rx = Q(-0.25, 0.25);
      // squared beams, burnt to coal, and gone to ash along their upper edges
      W.at(
        X(x),
        0.2 + i * 0.07,
        Z(z),
        ry,
        () =>
          W.put('wood', plank(0.17, l, 0.16, { rows: 6, seed: i + 60, b: 0.026, wander: 0.022 }), {
            at: [0, 0, -l / 2],
            turn: [PI / 2, 0, 0],
            tint: 0x211c1a,
            paint: (p, c, n) =>
              c.multiplyScalar((n.y > 0.4 ? 1.25 : 0.8) * (0.8 + 0.5 * Math.abs(Math.sin(p.x * 5 + p.z * 7)))),
          }),
        rx,
      );
    }
    block(-8.9, 9.2, 1.1);
    fireAt(-8.9, 0.5, 9.2, 1.4, 12);
    fireAt(8.6, 0.2, -10.6, 0.8, 0);
    // the brazier, on its side, and what was in it
    W.at(X(4.3), 0.36, Z(11.95), 0.12, () => brazier(W, { r: 0.34, h: 1.2, coals: false }), 0, PI / 2);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        r = 0.12 + 0.05 * i;
      W.put('stone', new T.DodecahedronGeometry(0.045 + 0.012 * (i % 3), 0), {
        at: [X(2.95 - r * 0.9 + 0.2 * Math.sin(a)), 0.03, Z(11.95 + r * Math.cos(a))],
        turn: [i, i * 2, 0],
        size: [1, 0.75, 1],
        tint: i % 4 === 2 ? 0x77706a : 0x2a2523,
      });
    }
    W.done(scene);
  });
  // afterwards the court is a place people use: cypresses in stone tubs along the way to the doors, benches under
  // the west wall, stores stacked under the east one, and braziers standing either side of the doors, unlit in the daytime
  only(whole, () => {
    const W = work();
    // The cypresses (owner, Nov 2026: more detail; each was one smooth cone on a ball). A short trunk out of the tub's
    // soil; a dark flame-shaped body, fluted and uneven, with its foliage painted on; over it a coat of upswept sprays
    // in two lighter greens, which is what breaks the outline; and a thin leader at the top, a little off true.
    // Its own random numbers, so the court's stay as they were.
    const c = rng(905),
      CQ = (a2, b2) => a2 + c() * (b2 - a2);
    const leafTex = canvasTex(128, (g, n) => {
      speck(g, n, [206, 214, 196], 30, c);
      for (let i = 0; i < 520; i++) {
        g.fillStyle = `rgba(0,0,0,${0.12 + c() * 0.3})`;
        g.fillRect(c() * n, c() * n, 1 + c() * 1.5, 5 + c() * 16);
      } // the shadow between sprays: short, upright
      for (let i = 0; i < 200; i++) {
        g.fillStyle = `rgba(255,255,230,${0.1 + c() * 0.22})`;
        g.fillRect(c() * n, c() * n, 1, 3 + c() * 9);
      }
    });
    const mYew = toon(0x2b4226, { map: leafTex }),
      mSpray = toon(0x3d5a31, { map: leafTex }),
      mSpray2 = toon(0x58733c, { map: leafTex }),
      mStem = toon(0x4a3a2c);
    const PROF = [
      [0, 0.1],
      [0.05, 0.3],
      [0.14, 0.43],
      [0.3, 0.47],
      [0.5, 0.41],
      [0.7, 0.3],
      [0.86, 0.17],
      [0.96, 0.07],
      [1, 0.012],
    ]; // height (0 to 1), radius
    const radAt = (t2) => {
      for (let i = 1; i < PROF.length; i++)
        if (t2 <= PROF[i][0]) {
          const [t0, r0] = PROF[i - 1],
            [t1, r1] = PROF[i];
          return r0 + (r1 - r0) * ((t2 - t0) / (t1 - t0));
        }
      return 0;
    };
    for (const sd of [-1, 1])
      for (const z of [-9, -4.5, 0, 9.6]) {
        const x = sd * 3.5;
        W.at(X(x), 0, Z(z), z, () => tub(W));
        put(new T.CylinderGeometry(0.46, 0.46, 0.06, 12), mChar, x, 0.66, z);
        block(x, z, 0.55);
        const H = CQ(3.1, 3.9),
          wide = CQ(0.92, 1.12),
          y0 = 1.0,
          ph = CQ(0, 6.3);
        put(new T.CylinderGeometry(0.06, 0.085, 0.5, 7), mStem, x, 0.94, z);
        const body = new T.LatheGeometry(
            PROF.map(([t2, r]) => new T.Vector2(r * wide, t2 * H)),
            18,
          ),
          bp = body.attributes.position;
        for (let i = 0; i < bp.count; i++) {
          const px = bp.getX(i),
            pz = bp.getZ(i),
            az = Math.atan2(pz, px),
            k =
              1 + 0.1 * Math.sin(az * 5 + bp.getY(i) * 2.6 + ph) + 0.06 * Math.sin(az * 11 - bp.getY(i) * 4.3 + ph * 2);
          bp.setX(i, px * k);
          bp.setZ(i, pz * k);
        }
        body.computeVertexNormals();
        body.attributes.uv.array.forEach((v, i, arr) => {
          arr[i] = v * (i % 2 ? H / 1.1 : 3);
        });
        put(body, mYew, x, y0, z);
        for (let i = 0; i < 84; i++) {
          const t2 = Math.pow(c(), 0.8) * 0.95,
            r = radAt(t2) * wide,
            L = CQ(0.38, 0.68) * (1 - t2 * 0.35),
            g = new T.ConeGeometry(CQ(0.07, 0.11), L, 5);
          g.scale(1, 1, 0.55);
          g.translate(0, L / 2, 0);
          g.rotateZ(-CQ(0.16, 0.5));
          g.translate(r * 0.8, y0 + t2 * H - L * 0.3, 0);
          put(g, i % 3 ? mSpray : mSpray2, x, 0, z, CQ(0, 6.3));
        }
        for (let i = 0; i < 9; i++) {
          const L = CQ(0.25, 0.4),
            g = new T.ConeGeometry(0.08, L, 5);
          g.scale(1, 1, 0.55);
          g.translate(0, L / 2, 0);
          g.rotateZ(-CQ(1.0, 1.5));
          g.translate(0.12, y0 + CQ(0.02, 0.2), 0);
          put(g, mYew, x, 0, z, CQ(0, 6.3));
        } // the skirt, hanging out over the trunk
        put(
          new T.ConeGeometry(0.035, 0.5, 5),
          mSpray2,
          x + CQ(-0.03, 0.03),
          y0 + H + 0.18,
          z + CQ(-0.03, 0.03),
          0,
          CQ(-0.12, 0.12),
          CQ(-0.12, 0.12),
        );
      }
    for (const z of [-3, 4]) {
      W.at(X(-10.2), 0, Z(z), PI / 2, () => bench(W, 2.2, 0.5, 0.55, { seed: z, legs: false, thick: 0.1 }));
      for (const k of [-0.8, 0.8]) box(0.4, 0.45, 0.3, mTrim, -10.2, 0.225, z + k);
      block(-10.2, z - 0.6, 0.45);
      block(-10.2, z + 0.6, 0.45);
    }
    for (const [x, z, sz, r, y] of [
      [9.9, 3.2, 0.9, 0.1, 0],
      [9.8, 4.3, 0.9, -0.15, 0],
      [9.9, 3.7, 0.7, 0.4, 0.9],
    ]) {
      W.at(X(x), y, Z(z), r, () => chest(W, sz, sz, sz, { seed: z * 3 }));
      if (!y) block(x, z, sz * 0.7);
    }
    for (const [x, z] of [
      [9.9, 5.5],
      [9.2, 6.1],
      [10.0, 6.4],
    ]) {
      W.at(X(x), 0, Z(z), x * 3, () => cask(W, { seed: z * 5 }));
      block(x, z, 0.45);
    }
    for (const sd of [-1, 1]) {
      W.at(X(sd * 2.9), 0, Z(ZF + 1.1), sd, () => brazier(W, { seed: sd + 3 }));
      block(sd * 2.9, ZF + 1.1, 0.4);
    }
    W.done(scene);
  });

  // (Owner, Nov 2026: more in it.) What a court at peace has that a battlefield has not: the realm's colours on every
  // buttress and on the gate towers, a runner laid out from the doors, an awning over the stores, a cart half unloaded,
  // the watch's post by the gate (spears racked, a table, a trough and rail for horses), beds of green along the front.
  // Its own random numbers, so the war's layout stays as it was. Kept clear of where the watch and the clerk walk (story/chapters/forecourt.js).
  only(whole, () => {
    const w = rng(977),
      WQ = (a, b) => a + w() * (b - a);
    const mBed = toon(0x3a2c22),
      W = work();
    const hang = (x, y, z, ry, bw, bh) => {
      const b = cloth(bw, bh, { seed: Math.round(x * 3 + z * 7) & 63, wind: 0.8 });
      b.position.set(X(x), y, Z(z));
      b.rotation.y = ry;
      scene.add(b);
      W.at(X(x), y, Z(z), ry, () => {
        rod(W, bw + 0.26);
        arms(W, bw + 0.26, 0.18);
      });
    }; // (y: its rod's height; a hand out from the wall, for its folds)
    for (const sd of [-1, 1]) {
      for (const z of [-6.5, 0.5, 7.5]) {
        hang(sd * (XW - 1.18), 4.34, z, (-sd * PI) / 2, 1.0, 2.6);
      }
      hang(sd * 3.5, 7.84, ZN - 1.3, PI, 1.2, 3.2);
    }
    // the runner, crimson edged with gold, from the doors out onto the paving
    {
      const r = runner(1.7, 5.6);
      r.position.set(X(0), 0.012, Z(-10.3));
      scene.add(r);
    }
    // the awning over the stores under the east wall
    W.at(X(11.1), 0, Z(4.8), -PI / 2, () =>
      canopy(W, 5.0, 3.32, 2.62, 2.85, { base: 0xd9cdae, band: 0x96292e, every: 0.45, seed: 7 }),
    );
    for (const z of [2.5, 7.1]) {
      post(W, X(8.25), Z(z), 2.62, 0.075, { seed: z });
      block(8.25, z, 0.2);
    }
    for (const [x, z, h] of [
      [8.9, 7.6, 0.6],
      [9.5, 7.9, 0.45],
      [8.7, 2.0, 0.5],
    ]) {
      W.at(X(x), 0, Z(z), z * 2, () => jar(W, (h + 0.1) / 0.72, { seed: x, tint: 0x9c6648 }));
      block(x, z, 0.3);
    } // oil jars
    // a hand cart by the east wall, half unloaded: sacks on it and beside it
    {
      const x = 9.3,
        z = -3.2;
      W.at(X(x), 0, Z(z), 0, () =>
        cart(W, { w: 1.3, l: 2.2, y: 0.72, r: 0.55, side: 0.36, seed: 24, shafts: [0.45, 0.08, 2.6] }),
      );
      for (const [sx, sy, sz, ry] of [
        [-0.1, 0.74, -0.5, 0.3],
        [0.1, 0.74, 0.4, 1.4],
        [0, 1.1, -0.1, 0.8],
        [-0.9, 0.01, -1.5, 0.5],
        [-0.5, 0.01, -2.1, 2.0],
        [-0.8, 0.36, -1.8, 1.2],
      ])
        W.at(X(x + sx), sy, Z(z + sz), ry, () => sack(W, 0.34, { seed: sx * 9 + sz, tint: 0xbaa47c }));
      block(x, z, 1.25);
      block(x - 0.7, z - 1.8, 0.6);
    }
    // the watch's post, west of the gate: spears racked against the wall, a table and a stool
    {
      const z = ZN - 0.95;
      W.at(X(-6.4), 0, Z(z), 0, () => rack(W, 1.2, 1.5, 4, { seed: 2 }));
      block(-6.4, z - 0.1, 0.75);
      W.at(X(-8.7), 0, Z(13.3), 0, () => trestle(W, 1.2, 0.7, 0.815));
      W.at(X(-8.5), 0.815, Z(13.25), 0.7, () => jug(W, 0.24, { tint: 0x9c6648 }));
      W.at(X(-8.9), 0.815, Z(13.4), 0, () => bowl(W, 0.055, { tint: 0x9c6648 }));
      W.at(X(-8.6), 0, Z(12.5), 0, () => stool(W, 0.53));
      block(-8.7, 13.3, 0.75);
      block(-8.6, 12.5, 0.3);
    }
    // east of it, a trough and a hitching rail
    W.at(X(6.6), 0, Z(13.7), 0, () => trough(W, { seed: 8 }));
    for (const x of [5.4, 7.8]) {
      post(W, X(x), Z(12.8), 1.14, 0.07, { seed: x });
      block(x, 12.8, 0.2);
    }
    W.put('wood', pole(V(X(5.22), 1.0, Z(12.8)), V(X(7.98), 1.03, Z(12.8)), 0.046, 0.04, 7), { tint: 0x8c6d4a });
    for (const x of [6.1, 7.1])
      W.put('iron', ring(0.05, 0.008, { n: 10, m: 4 }), {
        at: [X(x), 0.93, Z(12.8)],
        turn: [0, PI / 2, 0],
        tint: 0x5a5d66,
      }); // (to tie to)
    block(6.1, 13.7, 0.6);
    block(7.1, 13.7, 0.6);
    // beds along the foot of the wings: clipped green, and a little colour in it
    for (const sd of [-1, 1]) {
      for (let k = 0; k < 4; k++)
        W.put('fair', hewnBlock(1.39, 0.32, 0.16, 0.022), {
          at: [X(sd * 7.3 - 2.1 + k * 1.4), 0.16, Z(-12.68)],
          tint: TRIM,
          paint: shades(k + sd),
        });
      for (const e of [-1, 1])
        W.put('fair', hewnBlock(0.16, 0.32, 0.64, 0.022), {
          at: [X(sd * 7.3 + e * 2.72), 0.16, Z(-13.08)],
          tint: TRIM,
        });
      box(5.4, 0.06, 0.6, mBed, sd * 7.3, 0.31, -13.0);
      for (let k = 0; k < 70; k++) w(); // (the draws the old round bushes took, so the wear below lands where it did; the plants are built after this block, with their own numbers)
      for (let i = 0; i < 4; i++) block(sd * (5.3 + i * 1.3), -13.0, 0.55);
    }
    W.done(scene);
    // wear: water spilt round the tubs and the trough, and the tracks of a day's coming and going through the gate
    {
      const damp = decals(DECAL.soft, 0x4a3c30, 0.6),
        prints = decals(DECAL.prints, 0x3a2e26, 0.55);
      for (const sd of [-1, 1])
        for (const z of [-9, -4.5, 0, 9.6])
          damp.at(X(sd * 3.5 + WQ(-0.2, 0.2)), Z(z + WQ(-0.2, 0.2)), 1.7, 1.5, WQ(0, 6.3));
      damp.at(X(6.5), Z(13.0), 3.0, 1.8, 0.1);
      damp.at(X(8.6), Z(-3.6), 2.4, 2.0, 0.8);
      for (const [x, z, r] of [
        [0.5, 10.5, 0],
        [-0.6, 7.2, PI],
        [0.3, 3.0, 0.1],
        [-0.4, -2.5, PI],
        [1.2, 12.6, 0.3],
        [5.0, 9.6, -0.9],
        [-4.6, 10.8, 0.8],
      ])
        prints.at(X(x), Z(z), 0.9, 3.4, r, 0.036);
      damp.done(scene);
      prints.done(scene);
    }
  });

  // The beds' planting (owner, 1 Dec 2026: much more detail; each bush was a green ball with a few beads on it). Five
  // shrubs to a bed, each a dark lumpy heart under a coat of leaf cards (quads cut out by a painted spray of
  // leaves, drawn both ways round, every card's normal pointing out from the bush so it shades as one rounded mass, the
  // top ones a lighter, newer green), and between them, a little forward, clumps of strap leaves with flowers on
  // stems: crimson and cream, the realm's colours, each flower five cupped petals round a gold eye, turned up to the
  // court. Its own random numbers, so nothing else in the court moves.
  only(whole, () => {
    const b = rng(983),
      BQ = (a, c) => a + b() * (c - a),
      tv = new T.Vector3(),
      tm = new T.Matrix4(),
      M2 = new T.Matrix4(),
      te = new T.Euler(),
      ZERO = V(0, 0, 0),
      UP = V(0, 1, 0);
    const sprig = canvasTex(128, (g, n) => {
      g.clearRect(0, 0, n, n); // a spray of small pointed leaves, thinning toward the edge so the card's outline breaks up
      for (let i = 0; i < 46; i++) {
        const a = b() * 6.3,
          d = Math.sqrt(b()) * n * 0.37,
          L = BQ(8, 14),
          W = L * BQ(0.36, 0.5),
          v = BQ(0.72, 1.22);
        g.save();
        g.translate(n / 2 + Math.cos(a) * d, n / 2 + Math.sin(a) * d);
        g.rotate(a + BQ(-0.9, 0.9));
        g.beginPath();
        g.moveTo(-L, 0);
        g.quadraticCurveTo(0, -W * 1.6, L, 0);
        g.quadraticCurveTo(0, W * 1.6, -L, 0);
        g.fillStyle = `rgb(${Math.min(255, 92 * v) | 0},${Math.min(255, 134 * v) | 0},${Math.min(255, 62 * v) | 0})`;
        g.fill();
        g.strokeStyle = 'rgba(22,38,16,0.65)';
        g.lineWidth = 1.3;
        g.stroke();
        g.strokeStyle = `rgba(210,230,170,${0.25 + b() * 0.2})`;
        g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(-L * 0.8, 0);
        g.lineTo(L * 0.7, 0);
        g.stroke();
        g.restore();
      }
    });
    const mHeart = toon(0x324a26),
      mFol = toon(0xffffff, { map: sprig, alphaTest: 0.5 }),
      mFolTop = toon(new T.Color(1.14, 1.16, 0.9), { map: sprig, alphaTest: 0.5 });
    const mStalk = toon(0x3e5a2a),
      mStrap = toon(0x4d6c33),
      mRed = toon(0xa3232f),
      mCream = toon(0xeee2c2),
      mEye = toon(0xd8a73c);
    const QD = [
        [-0.5, -0.5, 0, 0],
        [0.5, -0.5, 1, 0],
        [0.5, 0.5, 1, 1],
        [-0.5, 0.5, 0, 1],
      ],
      TRI = [
        [0, 1, 2],
        [0, 2, 3],
        [0, 2, 1],
        [0, 3, 2],
      ];
    const cards = () => ({ P: [], N: [], U: [] }),
      geo = (c) => {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(c.P, 3));
        g.setAttribute('normal', new T.Float32BufferAttribute(c.N, 3));
        g.setAttribute('uv', new T.Float32BufferAttribute(c.U, 2));
        return g;
      };
    const shrub = (x, z, r) => {
      const cy = 0.34 + r * 0.66,
        ph = BQ(0, 6.3),
        sq = BQ(0.8, 0.9);
      const core = new T.IcosahedronGeometry(r * 0.7, 2),
        cp = core.attributes.position,
        cn = core.attributes.normal; // lumpy, flattened, sitting in the soil
      for (let i = 0; i < cp.count; i++) {
        tv.fromBufferAttribute(cp, i);
        tv.multiplyScalar(
          1 + 0.11 * Math.sin(tv.x * 9 + ph) * Math.cos(tv.z * 8 - ph) + 0.06 * Math.sin(tv.y * 15 + ph),
        );
        tv.y = Math.max(tv.y * sq, 0.36 - cy);
        cp.setXYZ(i, tv.x, tv.y, tv.z);
        tv.normalize();
        cn.setXYZ(i, tv.x, tv.y, tv.z);
      }
      put(core, mHeart, x, cy, z);
      const lo = cards(),
        hi = cards(),
        n = Math.round((170 * r) / 0.4),
        s0 = 0.14 + r * 0.22;
      // each card faces out of the bush, give or take, so they cover it instead of lying edge-on
      for (let i = 0; i < n; i++) {
        const u = BQ(-0.3, 1),
          a = BQ(0, 6.3),
          sr = Math.sqrt(1 - u * u),
          rr = r * BQ(0.68, 1.04),
          c = V(Math.cos(a) * sr * rr, u * rr * sq, Math.sin(a) * sr * rr),
          on = V(Math.cos(a) * sr, u + 0.35, Math.sin(a) * sr).normalize(),
          s = s0 * BQ(0.8, 1.2);
        tm.lookAt(on, ZERO, UP).multiply(M2.makeRotationFromEuler(te.set(BQ(-0.7, 0.7), BQ(-0.7, 0.7), BQ(0, 6.3))));
        const vs = QD.map(([qx, qy]) =>
            V(qx * s, qy * s, 0)
              .applyMatrix4(tm)
              .add(c),
          ),
          into = u > 0.5 ? hi : lo;
        for (const t of TRI)
          for (const j of t) {
            into.P.push(vs[j].x, vs[j].y, vs[j].z);
            into.N.push(on.x, on.y, on.z);
            into.U.push(QD[j][2], QD[j][3]);
          }
      }
      put(geo(lo), mFol, x, cy, z);
      if (hi.P.length) put(geo(hi), mFolTop, x, cy, z);
    };
    const flower = (hx, hy, hz, mPet, s) => {
      const tilt = BQ(0.25, 0.6),
        turn = BQ(-0.6, 0.6);
      for (let k = 0; k < 5; k++) {
        const g = new T.SphereGeometry(0.05 * s, 6, 3);
        g.scale(1, 0.24, 0.56);
        g.translate(0.048 * s, 0, 0);
        g.rotateZ(0.42);
        g.rotateY((k * 2 * PI) / 5 + BQ(-0.15, 0.15));
        g.rotateX(tilt);
        g.rotateY(turn);
        put(g, mPet, hx, hy, hz);
      }
      put(new T.SphereGeometry(0.022 * s, 6, 4), mEye, hx, hy + 0.012, hz);
    };
    const clump = (x, z, mPet) => {
      for (let i = 0; i < 11; i++) {
        const L = BQ(0.24, 0.4),
          g = new T.ConeGeometry(0.032, L, 4);
        g.scale(1, 1, 0.3);
        g.translate(0, L / 2, 0);
        g.rotateZ(BQ(0.25, 0.75));
        put(g, mStrap, x + BQ(-0.06, 0.06), 0.33, z + BQ(-0.06, 0.06), BQ(0, 6.3));
      } // strap leaves, arching out
      for (let i = 0; i < 6; i++) {
        const a = BQ(0, 6.3),
          lean = BQ(0.05, 0.3),
          h = BQ(0.3, 0.52),
          hx = x + Math.sin(a) * h * Math.sin(lean),
          hz = z + 0.04 + Math.cos(a) * h * Math.sin(lean),
          hy = 0.34 + h * Math.cos(lean);
        const st = new T.CylinderGeometry(0.007, 0.01, h, 4);
        st.translate(0, h / 2, 0);
        st.rotateX(lean);
        st.rotateY(a);
        put(st, mStalk, x, 0.34, z + 0.04); // leaning out the way its head was placed
        flower(hx, hy, hz, mPet, BQ(0.85, 1.15));
      }
    };
    for (const sd of [-1, 1]) {
      for (let i = 0; i < 5; i++) shrub(sd * (5.08 + i * 1.18), -13.06 + BQ(-0.04, 0.04), BQ(0.33, 0.43));
      for (let i = 0; i < 4; i++) clump(sd * (5.67 + i * 1.18), -12.82, (i + (sd > 0 ? 1 : 0)) % 2 ? mCream : mRed);
    }
  });

  // ---- colours: the realm's, hanging on the front; one has come down
  const colours = (x, tilt) => {
    const b = cloth(1.3, 3.4, { seed: x > 0 ? 21 : 23, wind: 0.8, torn: tilt });
    b.position.set(X(x), 9.14 - tilt * 0.3, Z(ZW + 0.36));
    b.rotation.z = tilt * 0.3;
    scene.add(b);
    const r = work();
    b.updateMatrix();
    r.within(b.matrix, () => {
      rod(r, 1.6);
      arms(r, 1.6, 0.36);
    });
    r.done(scene);
  };
  colours(-7.1, 0);
  only(war, () => colours(7.1, 0.5));
  only(whole, () => colours(7.1, 0));
  only(war, () => {
    const b = cloth(1.3, 3.4, { seed: 25, torn: 0.8, flat: true });
    b.rotation.set(-PI / 2, 0, 0.8);
    b.position.set(X(-3.6), 0.02, Z(-8.4));
    scene.add(b);
  });

  // ---- the dead, and what they dropped. The realm's line held the barricade with a few knights among them; they are
  // thickest there and before the doors, where the last of them fell back to.
  only(war, () => {
    const { sword, piece, spear, shield, helm, body } = wreckage(scene, X, Z, Q),
      KNIGHT = LOOKS.captain,
      LINE = LOOKS.line,
      GLASS = LOOKS.glass,
      bare = (l) => ({ ...l, shield: undefined, weapon: 'none' });
    const D = PZ.prone2,
      B = PZ.back,
      PR = PZ.prone;
    [
      [LINE, D, -2.2, BZ + 1.3, 2.4],
      [LINE, B, 1.3, BZ + 0.6, -0.7],
      [KNIGHT, PR, -0.4, BZ - 1.2, 3.0],
      [GLASS, B, 2.6, BZ + 2.6, 1.2],
      [LINE, PZ.side, -4.6, BZ + 1.4, 0.6],
      [GLASS, D, -0.9, BZ + 3.1, -2.2],
      [bare(LINE), PZ.back2, 6.0, BZ - 1.3, 2.0],
      [LINE, PZ.crawl, -3.9, BZ - 3.4, 3.0],
      [KNIGHT, B, 1.9, -8.6, 2.7],
      [LINE, D, -1.2, -10.6, 0.15],
      [GLASS, PR, 0.5, -7.2, 0.3],
      [bare(KNIGHT), PZ.sitDead, -3.0, -12.5, 0],
      [LINE, PZ.sitDead, 4.3, -12.55, 0],
      [GLASS, PZ.side, 3.4, -10.4, 1.8],
      [LINE, B, 7.8, 2.2, 0.9],
      [bare(LINE), PZ.crawl, -6.6, 9.9, 0.4],
      [LINE, D, 1.4, 4.6, 2.9],
      [GLASS, B, -7.9, -7.6, -1.1],
      [LINE, PZ.sitDead, 10.45, -7.0, -PI / 2],
      [KNIGHT, D, -8.6, 1.2, 1.6],
      [LINE, PR, 7.6, 9.2, 1.1],
    ].forEach(([look, pose, x, z, face]) =>
      body(look, pose, x, z, face, { scale: Q(0.96, 1.04), pool: pose === PZ.crawl ? 0.5 : 0.85 }),
    );
    shield(-1.5, BZ + 2.3, 0.6, 2);
    shield(0.9, BZ - 0.2, 2.2, 2, 0.15);
    shield(-3.4, BZ - 1.9, 1.3, 0);
    shield(5.2, BZ - 2.3, -0.7, 2);
    shield(2.0, -11.0, 0.4, 0);
    shield(0.1, -11.2, 2.7, 2);
    shield(8.6, 3.2, 1.9, 2);
    shield(-5.4, 9.0, -1.1, 2, 0.14);
    shield(3.0, BZ + 3.4, 1.0, 1);
    helm(-0.2, BZ + 1.9, 0.7, LINE);
    helm(4.9, -8.9, 2.1, LINE);
    helm(-2.6, -8.1, -0.6, KNIGHT);
    helm(-0.3, BZ + 4.0, 1.5, GLASS);
    helm(6.9, 1.2, 0.3, LINE);
    sword(-2.9, BZ + 2.2, 1.1);
    sword(2.1, BZ - 0.9, -0.5, false, 0.4);
    piece(2.8, BZ - 0.3, 1.2, false, 0.5);
    sword(0.2, -9.4, 2.4);
    sword(3.5, BZ + 1.9, 0.2, true);
    sword(-0.4, BZ + 2.4, -1.9, true, 0.4);
    piece(0.5, BZ + 2.9, 0.4, true, 0.5);
    sword(-7.0, -6.9, 0.8, true);
    sword(7.0, 2.9, -2.2);
    sword(1.2, -12.2, 1.0);
    spear(-5.6, BZ - 0.6, 1.2, 2.3);
    spear(1.2, BZ + 4.6, -0.3, 2.3);
    spear(-3.6, -11.2, 1.9, 1.1, false);
    spear(6.8, -5.9, 0.5, 2.3);
    spear(-7.6, 7.2, 2.2, 2.3);
    spear(0.9, 8.2, 0.1, 1.0, false);

    // ---- wear on the ground: soot round the fires, ash blown across the court, cracks, the tracks of the fight, blood dragged toward the doors
    {
      const dec = (map, color, op) => {
        const d = decals(map, color, op);
        return { at: (x, z, ...r) => d.at(X(x), Z(z), ...r), done: () => d.done(scene) };
      };
      const soot = dec(DECAL.soft, 0x0c0908, 0.82),
        ash = dec(DECAL.soft, 0x3c3431, 0.5),
        crack = dec(DECAL.crack, 0x0a0808, 0.85),
        prints = dec(DECAL.prints, 0x1c1614, 0.6),
        drag = dec(DECAL.soft, 0x2a0709, 0.7);
      soot.at(4.2, BZ + 0.3, 5.6, 5.0, 0.3);
      soot.at(-8.9, 9.2, 4.2, 4.0, 1.0);
      soot.at(8.6, -10.6, 2.2, 2.2, 0);
      soot.at(2.9, 11.5, 1.8, 1.6, 0.4);
      for (let i = 0; i < 16; i++) ash.at(Q(-10, 10), Q(-12, 13), Q(2.5, 5.5), Q(1.6, 3.4), Q(0, 6.3));
      for (let i = 0; i < 14; i++) {
        const s = Q(1.4, 3.2);
        crack.at(Q(-9.5, 9.5), Q(-12, 13), s, s, Q(0, 6.3), 0.034);
      }
      for (let i = 0; i < 12; i++) prints.at(Q(-6, 6), Q(-11, 12), 0.9, 3.4, Q(-0.5, 0.5) + (i % 3 ? 0 : PI), 0.036);
      drag.at(-2.9, -10.4, 0.7, 4.0, 0.05, 0.038);
      drag.at(4.25, -10.8, 0.6, 3.2, -0.08, 0.038);
      drag.at(-5.8, 9.2, 0.5, 2.0, 0.9, 0.038);
      for (const d of [soot, ash, crack, prints, drag]) d.done();
    }
    {
      const bits = [],
        W = work();
      for (let i = 0; i < 60; i++) {
        const s = Q(0.06, 0.26),
          edge = q() < 0.6,
          x = edge ? (q() < 0.5 ? -1 : 1) * Q(9.2, 10.7) : Q(-10, 10),
          z = edge ? Q(-12, 13.5) : Q(-12.5, 13.5);
        Q(0, 6); // (as above)
        Q(0, 6);
        if (Math.hypot(Math.abs(x) - 5.4, z - 5.2) > 1.6) bits.push([X(x), Z(z), s * 0.85]); // (none in the obelisks' steps)
      }
      rubble(W, bits, { tint: TRIM, seed: 6 });
      W.done(scene);
    }
    // on the road outside, the last of those who ran for the gate (placed after everything else that draws on the court's random numbers)
    for (const [look, pose, x, z, face] of [
      [LINE, D, -1.6, 23.2, 0.4],
      [KNIGHT, B, 2.7, 18.4, 1.9],
      [bare(LINE), PZ.crawl, 1.5, 30.5, 3.0],
    ])
      body(look, pose, x, z, face, { pool: 0.7 });
    shield(-0.9, 24.6, 1.1, 2);
    sword(2.2, 21.2, 0.7);
    helm(0.9, 27.3, 2.0, LINE);
    spear(-2.2, 19.4, 0.3, 2.3);
  });

  for (const [g, b] of bins)
    for (const [mat, gs] of b) {
      const m = new T.Mesh(mergeGeometries(gs), mat);
      m.castShadow = m.receiveShadow = !!mat.isMeshToonMaterial;
      (g || scene).add(m);
    }

  // ---- the air: smoke standing over the place beyond the walls, the sun low and red in it, sparks going up off the fires
  only(war, () => {
    const mSmoke = new T.SpriteMaterial({
      map: TEX.glow,
      color: 0x0e0909,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      fog: false,
    });
    for (const [x, z, s] of [
      [-34, -44, 1.2],
      [30, -52, 1.5],
      [44, 6, 1.0],
      [-46, 20, 1.1],
      [6, -70, 1.7],
    ])
      for (let k = 0; k < 4; k++) {
        const p = new T.Sprite(mSmoke);
        p.position.set(X(x + k * 5 * s), 9 + k * 13 * s, Z(z + k * 2));
        p.scale.set((18 + k * 12) * s, (20 + k * 10) * s, 1);
        scene.add(p);
      }
    {
      const p = new T.Sprite(
        new T.SpriteMaterial({
          map: TEX.glow,
          color: new T.Color(0.95, 0.3, 0.12),
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
          fog: false,
          blending: T.AdditiveBlending,
        }),
      );
      p.position.set(X(-190), 205, Z(120));
      p.scale.setScalar(260);
      p.renderOrder = -2;
      scene.add(p);
      const c = new T.Sprite(
        new T.SpriteMaterial({
          map: TEX.glow,
          color: new T.Color(1.3, 0.62, 0.3),
          transparent: true,
          opacity: 0.8,
          depthWrite: false,
          fog: false,
          blending: T.AdditiveBlending,
        }),
      );
      c.position.copy(p.position);
      c.scale.setScalar(70);
      c.renderOrder = -2;
      scene.add(c);
    }
  });
  const NE = 150,
    ep = new Float32Array(NE * 3),
    eb = new Float32Array(NE * 4);
  for (let i = 0; i < NE; i++) eb.set([Q(-11, 11), Q(0, 9), Q(-13, 14), Q(0, 6.3)], i * 4);
  const eg = new T.BufferGeometry();
  eg.setAttribute('position', new T.BufferAttribute(ep, 3));
  const embers = new T.Points(
    eg,
    new T.PointsMaterial({
      size: 0.07,
      map: TEX.glow,
      color: new T.Color(1.6, 0.6, 0.2),
      transparent: true,
      opacity: 0.8,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  embers.frustumCulled = false;
  war.add(embers);
  const update = (t) => {
    for (let i = 0; i < NE; i++) {
      const ph = eb[i * 4 + 3],
        y = (eb[i * 4 + 1] + t * (0.35 + (ph % 1) * 0.5)) % 9;
      ep[i * 3] = X(eb[i * 4] + Math.sin(t * 0.5 + ph) * 0.6 + y * 0.25);
      ep[i * 3 + 1] = 0.3 + y;
      ep[i * 3 + 2] = Z(eb[i * 4 + 2] + Math.cos(t * 0.4 + ph * 2) * 0.6);
    }
    eg.attributes.position.needsUpdate = true;
    lights.forEach((l, i) => {
      l.intensity = l.userData.base * (0.84 + Math.sin(t * 9 + i * 3) * 0.1 + Math.sin(t * 23 + i) * 0.06);
    });
    doorL.intensity = doorL.userData.base * (0.85 + Math.sin(t * 1.3) * 0.15);
  };
  update(0);
  scene.add(war, whole);
  return { obs, obsWhole, war, whole, update };
}
