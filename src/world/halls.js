import * as T from 'three';
import { block as hewnBlock, turned, work } from './craft.js';
import { rod, sconce } from './fittings.js';
import { arms, colours } from './banner.js';
import { capital, pillar } from './joinery.js';
import {
  CORNICE,
  DARK,
  PALE,
  SKIRTING,
  course,
  drum,
  flight,
  rib,
  rubble,
  stump,
  surround,
  voussoirs,
} from './masonry.js';
import { lightwork, wardwork } from './veins.js';
import { PI, rng } from '../core/util.js';
import { toon, TEX, canvasTex, offLens } from '../gfx/materials.js';
import { ON_GROUND } from '../gfx/decals.js';
import { bakeFigure, bakeGear } from '../actors/rig.js';
import { PZ, P } from '../actors/anim.js';
import { LOOKS } from '../actors/data.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The halls above the vault (prologue; docs/story.md): the way down to the Glass Door, where
// the many who tried made their stand. Three spaces on one axis, walked from north to south:
//   the gallery   a long barrel-vaulted hall, lined with the dead of both sides
//   the rotunda   a domed chamber with a side passage east and west, where the Usurper's guard come from
//   the descent   a narrower hall, thick with glass, ending at the head of the stair to the vault
// It is built from the vault's own kit (level.js: dressed stone, paving, glass veins and crystals),
// so it reads as the same building, and the glass thickens the nearer the Door. Local coordinates:
// x east, z north, the gallery's entrance at 0; everything is placed in the world at HALLS.
export const HALLS = { x: -110, z: 0 };
const R = (x0, x1, z0, z1) => ({ x0: HALLS.x + x0, x1: HALLS.x + x1, z0: HALLS.z + z0, z1: HALLS.z + z1 });
export const GALLERY = R(-3.6, 3.6, -31.3, 1.4),
  ROTUNDA = R(-8, 8, -46, -30),
  DESCENT = R(-2.6, 2.6, -57.6, -44.7),
  PASS_E = R(6.7, 12.4, -39.8, -36.2),
  PASS_W = R(-12.4, -6.7, -39.8, -36.2);

PZ.sit = P({
  hips: [-0.32, 0, 0],
  pos: [0, -0.77, 0],
  spine: [0.2],
  chest: [0.12],
  neck: [0.5, 0.25, 0.1],
  thL: [-1.22, 0, 0.12],
  knL: [0.1],
  anL: [0.35],
  thR: [-2.05, 0, -0.2],
  knR: [1.8],
  anR: [0.3], // the right knee drawn up, its foot on the floor (it used to hang through it)
  shL: [-0.27, -1.0, 0], // (over his breastplate and the strap across it: any closer, his forearm was in them)
  elL: [-1.5],
  shR: [0.2, 0, -0.32],
  elR: [-0.25],
  haR: [0.9],
  shield: [-1.3],
}); // slumped against a column, a hand pressed to the wound
PZ.sitUp = P({ neck: [-0.12, 0.5, 0], spine: [0.1], chest: [0.05] }, PZ.sit); // the head lifted to speak
// Ways to lie dead, so the fallen don't all look alike (PZ.prone is another). Each lies on the floor, not over it or in it, and his sword
// lies flat. (PZ.down and PZ.d2, which people fall into in a fight, have the blade in the air and an arm in the stone.)
PZ.back = P(
  {
    hips: [-1.565, 0, 0],
    pos: [0, -0.7, -0.15],
    spine: [0],
    neck: [-0.02, 0.35, 0],
    thL: [0.1, 0, 0.2],
    knL: [0.04],
    anL: [0.35, 0, 0.3],
    thR: [0.12, 0, -0.2],
    knR: [0],
    anR: [0.4, 0, -0.35],
    shL: [0.05, 0, 1.1],
    elL: [-0.2],
    shR: [0.2, 0, -1.2],
    elR: [-0.02],
    haR: [1.5],
  },
  PZ.down,
); // flat on his back, his sword arm thrown wide
PZ.prone2 = P(
  {
    neck: [-0.1, -1.15, 0],
    shR: [-1.158, 0.773, -1.373],
    elR: [-0.364, 0.104, -0.531],
    shL: [-0.883, 0.434, 0.649],
    elL: [0.538, 0.505, 0.063],
    thL: [-0.3, 0, 0.6],
    knL: [0.85],
  },
  PZ.prone,
); // face down the other way about: the sword arm up beside his head, a knee out
PZ.side = P({
  hips: [0.2, 0, 1.5],
  pos: [0, -0.675, 0],
  spine: [0.38, 0, -0.1],
  chest: [0.12, 0, -0.08],
  neck: [0.3, 0.1, 0.4],
  thL: [-1.05, 0, -0.12],
  knL: [1.45],
  thR: [-0.4, 0, 0.1],
  knR: [0.75],
  anR: [0.4],
  shL: [-1.05, 0, -0.35],
  elL: [-0.75, 0, -0.35],
  shR: [-1.15, 0, 0.12],
  elR: [-0.55, 0, 0.1],
  haR: [1.45],
}); // curled on his sword side
PZ.back2 = P(
  {
    neck: [-0.02, 0.8, 0],
    thL: [-1.05, 0, 0.2],
    knL: [1.9],
    anL: [-0.1],
    shL: [-0.35, 0, 0.2],
    elL: [-1.95],
    shR: [0.2, 0, -0.5],
  },
  PZ.back,
); // on his back, a knee up and a hand on his chest
PZ.crawl = P(
  {
    hips: [1.44, 0, 0],
    pos: [0, -0.68, 0.2],
    neck: [-0.5, -0.5, 0],
    shL: [-1.989, -0.533, 0.243],
    elL: [-0.47, -0.378, 0.486],
    haL: [-0.171],
    shR: [-1.496, -0.579, -0.631],
    elR: [-1.591, 0.43, 0.104],
    haR: [0.772, 0.373, -0.192],
    thL: [-0.12, 0, 0.2],
    thR: [-1.652, 0.301, -1.15],
    knR: [1.993],
    anR: [0.58, -0.162, 0],
  },
  PZ.prone,
); // face down, up on one forearm, the other arm reaching ahead and a knee drawn up: he was still going
PZ.sitDead = P({ neck: [0.75, -0.2, 0.25], spine: [0.3], shL: [0.25, 0, 0.3], elL: [-0.3] }, PZ.sit); // and gone: the head down, the hand fallen from the wound

// A pool of blood a metre from its middle to its edge, more or less, and a few drops thrown clear of it, flat on the ground. Its last few
// centimetres thin out to nothing (a hard edge crawls as one walks by; so does a drop too small to fill a dot of the screen: there is none).
const blot = () => {
  const pos = [],
    col = [],
    ix = [],
    { r: cr, g: cg, b: cb } = new T.Color(0x2a0709),
    put = (x, z, a) => {
      col.push(cr, cg, cb, a);
      return pos.push(x, 0, z) / 3 - 1;
    },
    // (`rim`: how much of it, from the outside in, is thinning)
    disc = (x, z, n, r, rim) => {
      const c = put(x, z, 1);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * PI * 2,
          s = Math.sin(a) * r(a),
          k = Math.cos(a) * r(a);
        put(x + s * (1 - rim), z + k * (1 - rim), 1);
        put(x + s, z + k, 0);
        const p = c + 1 + i * 2,
          q = c + 1 + ((i + 1) % n) * 2;
        ix.push(c, p, q, p, p + 1, q + 1, p, q + 1, q);
      }
    };
  disc(
    0,
    0,
    36,
    (a) =>
      1.01 +
      0.1 * Math.sin(a * 2 + 0.7) +
      0.08 * Math.sin(a * 3 + 2.1) +
      0.06 * Math.sin(a * 5 + 0.3) +
      0.035 * Math.sin(a * 9 + 1.3),
    0.05,
  );
  for (const [a, d, r] of [
    [0.5, 1.24, 0.065],
    [2.3, 1.2, 0.055],
    [3.9, 1.3, 0.07],
  ])
    disc(Math.sin(a) * d, Math.cos(a) * d, 7, () => r, 0.35);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 4));
  g.setIndex(ix);
  return g;
};

// What a fight leaves on a floor: dropped arms, helms knocked off, blood, and the dead (figures posed once and
// baked). Placed in a site's own coordinates through X and Z; `Q` is the site's dressing rng. Shared with the
// forecourt (world/forecourt.js).
export function wreckage(scene, X, Z, Q) {
  // Glass: a glass blade with nothing left in it breaks as its man dies (the rules of glass, docs/story.md, 15 Dec 2026), so no
  // dead glass soldier holds a whole one, and none lies whole on the floor. What is left in his hand is snapped short, and the
  // rest lies about him in shards, as the pieces of a blade broken in play lie (fx.js glassPiece). The shards draw on their own
  // numbers (`sr`), so the site's dressing (`Q`) is where it was, and are one instanced mesh.
  const sr = rng(733),
    S = (a, b) => a + sr() * (b - a);
  let shardM = null;
  const SH = new T.Object3D();
  const shards = (x, z, n, r0, r1) => {
    if (!shardM) {
      shardM = new T.InstancedMesh(
        new T.ConeGeometry(1, 1, 3).scale(1, 1, 0.32),
        new T.MeshBasicMaterial({ color: new T.Color(0.3, 0.82, 0.74).multiplyScalar(1.1) }),
        240,
      );
      shardM.count = 0;
      shardM.frustumCulled = false;
      scene.add(shardM);
    }
    for (let k = 0; k < n && shardM.count < 240; k++) {
      const a = S(0, 6.3),
        r = S(r0, r1),
        sz = S(0.06, 0.16);
      SH.position.set(X(x + Math.sin(a) * r), 0.02, Z(z + Math.cos(a) * r));
      SH.rotation.set(PI / 2 + S(-0.15, 0.15), 0, S(0, 6.3));
      SH.scale.set(sz * 0.32, sz, sz * 0.32);
      SH.updateMatrix();
      shardM.setMatrixAt(shardM.count++, SH.matrix);
    }
    shardM.instanceMatrix.needsUpdate = true;
  };
  // What they had, lying about: the very helms, shields and swords people wear (bakeGear), turned to lie as they fell. Those alike share
  // their shapes.
  const made = new Map(),
    turn = new T.Matrix4();
  const lay = (look, what, lie, x, y, z, ry, tip = 0) => {
    const key = [what, look.armor, look.shield, look.snap, look.blade, look.weapon, look.edge].join(' ');
    if (!made.has(key)) {
      const g = bakeGear(look, what);
      for (const m of g.children) m.geometry.applyMatrix4(lie);
      made.set(key, g);
    }
    const g = made.get(key).clone();
    g.position.set(X(x), y, Z(z));
    g.rotation.set(tip, ry, 0);
    scene.add(g);
  };
  const FLAT = new T.Matrix4().makeRotationZ(PI / 2), // (a blade on its side)
    FACE_UP = new T.Matrix4().makeBasis(new T.Vector3(0, 1, 0), new T.Vector3(1, 0, 0), new T.Vector3(0, 0, -1)), // (a shield on its back)
    OVER = new T.Matrix4() // (a helm on one cheek)
      .makeRotationFromEuler(new T.Euler(-0.7, 0, PI / 2))
      .multiply(turn.makeTranslation(0, -0.15, 0));
  const STEEL = LOOKS.line,
    LIT = LOOKS.glass,
    r2 = (v) => Math.round(v * 20) / 20;
  const sword = (x, z, ry, glass, len = 0.95) => {
    // len < 0.95: snapped; the rest of the blade lies somewhere near (`piece`)
    if (glass && len >= 0.95) {
      len = S(0.26, 0.42);
      shards(x + Math.sin(ry) * 0.75, z + Math.cos(ry) * 0.75, 5, 0.05, 0.45);
    } // (a glass blade is never whole on the floor)
    const look = glass ? LIT : STEEL;
    lay(len < 0.95 ? { ...look, snap: r2(len) } : look, 'sword', FLAT, x, 0.022, z, ry);
  };
  const piece = (x, z, ry, glass, len) =>
    lay(
      { ...(glass ? LIT : STEEL), blade: r2(len - 0.12) },
      'blade',
      FLAT,
      x - Math.sin(ry) * (0.126 + len / 2),
      0.012,
      z - Math.cos(ry) * (0.126 + len / 2),
      ry,
    );
  const spear = (x, z, ry, len, head = true) =>
    lay({ ...STEEL, weapon: 'spear', blade: len, snap: head ? 0 : 1 }, 'sword', FLAT, x, 0.022, z, ry);
  // (`kind`: 0 the knights', 1 the guard's iron, 2 the line's blue; `tip` props one end on something)
  const shield = (x, z, ry, kind, tip = 0) =>
    lay(
      { ...[LOOKS.captain, LIT, STEEL][kind], shield: kind },
      'shield',
      FACE_UP,
      x,
      0.016 + 0.36 * Math.sin(Math.abs(tip)),
      z,
      ry,
      tip,
    );
  const helm = (x, z, ry, look) => lay(look, 'helm', OVER, x, 0.122, z, ry);
  // The blood under each of the dead: three pools run together, each the one uneven shape (`blot`), turned and drawn out. All of a place's
  // are one instanced mesh.
  let blood = null;
  const pool = (x, z, s) => {
    if (!blood) {
      blood = new T.InstancedMesh(
        blot(),
        new T.MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: 0.93,
          depthWrite: false,
          polygonOffset: true, // (nearer the eye than the floor a finger's breadth under it, however coarsely a phone measures depth)
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
        120,
      );
      blood.count = 0;
      blood.frustumCulled = false;
      blood.renderOrder = ON_GROUND.pool;
      scene.add(blood);
    }
    for (let k = 0; k < 3; k++) {
      const r = s * Q(0.35, 0.7),
        slim = Q(0.6, 1);
      SH.rotation.set(0, Q(0, 3), 0);
      SH.scale.set(r, 1, r * slim);
      SH.position.set(X(x + (k ? Q(-0.5, 0.5) * s : 0)), 0.02 + k * 0.001, Z(z + (k ? Q(-0.5, 0.5) * s : 0)));
      SH.updateMatrix();
      if (blood.count < 120) blood.setMatrixAt(blood.count++, SH.matrix);
    }
    blood.instanceMatrix.needsUpdate = true;
  };
  const body = (look, pose, x, z, face, o = {}) => {
    if (look.glass && look.weapon !== 'none') {
      look = { ...look, snap: S(0.14, 0.32) };
      shards(x, z, 5, 0.35, 1.1);
    } // a dead glass soldier: his blade broke as he fell
    const f = bakeFigure(look, pose, { scale: o.scale, shut: 1, afar: true });
    f.position.set(X(x), 0, Z(z));
    f.rotation.y = face;
    scene.add(f);
    if (!o.dry) pool(x + Math.sin(face) * 0.5, z + Math.cos(face) * 0.5, o.pool || 0.9);
  };
  return { sword, piece, spear, shield, helm, pool, body };
}

export function buildHalls(scene, kit) {
  const obs = [],
    q = rng(57),
    Q = (a, b) => a + q() * (b - a),
    X = (x) => HALLS.x + x,
    Z = (z) => HALLS.z + z;
  const { tex, ashlar, paving, veinTex, floorVein, veins, vmat, cluster, shard, mInside, still } = kit;
  const add = (geo, mat, x, y, z, ry) => {
    const m = new T.Mesh(geo, mat);
    m.position.set(X(x), y, Z(z));
    if (ry) m.rotation.y = ry;
    m.castShadow = m.receiveShadow = !!mat.isMeshToonMaterial;
    scene.add(m);
    return m;
  };
  const block = (x, z, r) => obs.push({ x: X(x), z: Z(z), r });
  const V2 = (a, b) => new T.Vector2(a, b),
    mStoneD = toon(0x4f5666, { map: tex(ashlar, 1.2, 1.2) });
  // A barrel-vaulted hall running from z0 (north) to z1 (south): paved floor, dressed walls, half-columns
  // carrying ribs. The veins are painted to run out from the south end, where the Door is.
  const hall = (z0, z1, hw, spr, o) => {
    const len = z0 - z1,
      zc = (z0 + z1) / 2;
    const fl = add(
      new T.PlaneGeometry(hw * 2, len),
      vmat(tex(paving, hw / 1.45, len / 2.9), floorVein(o.veins, o.seed)),
      0,
      0.012,
      zc,
    );
    fl.rotation.x = -PI / 2;
    still(fl);
    const sheets = [fl],
      M = work();
    for (const sd of [-1, 1]) {
      const g = new T.PlaneGeometry(len, spr + 0.3);
      if (sd > 0) {
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
      }
      sheets.push(
        still(
          add(
            g,
            vmat(tex(ashlar, len / 3.9, (spr + 0.3) / 2.6), veinTex(1024, 256, o.veins, o.seed + 1 + sd)),
            sd * hw,
            (spr + 0.3) / 2,
            zc,
            (-sd * PI) / 2,
          ),
        ),
      );
      // the cornice the vault springs from, and the skirting
      M.at(X(sd * hw), 0, Z(sd < 0 ? z0 : z1), (-sd * PI) / 2, () => {
        M.at(0, spr, 0, 0, () => course(M, len, CORNICE, { seed: o.seed + sd }));
        course(M, len, SKIRTING, { tint: DARK, seed: o.seed + sd * 2, each: 2.4 });
      });
    }
    {
      const g = new T.CylinderGeometry(hw + 0.05, hw + 0.05, len, 28, 1, true, 0, PI);
      g.rotateZ(PI / 2);
      g.rotateY(PI / 2);
      still(add(g, vmat(tex(ashlar, len / 3.9, 2.4), null, { side: T.BackSide }), 0, spr, zc));
    }
    veins(sheets);
    const cols = work();
    for (const z of o.bays) {
      for (const sd of [-1, 1]) cols.at(X(sd * hw), 0, Z(z), (-sd * PI) / 2, () => pillar(cols, spr, { half: true }));
      M.at(X(0), spr, Z(z), 0, () => rib(M, hw + 0.03, 0.2, hw > 3 ? 13 : 11, { seed: z * 2 }));
    }
    if (o.bays.length) cols.done(scene);
    M.done(scene, { cast: false });
  };
  // A flat wall `w` wide and `h` high with an arched opening cut in it (half-width hw, springing spr), standing at (x, z) and turned by ry.
  const wall = (w, h, hw, spr, x, z, ry, mat, key = false) => {
    const s = new T.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(w / 2, h);
    s.lineTo(-w / 2, h);
    s.lineTo(-w / 2, 0);
    if (hw) {
      const hl = new T.Path();
      hl.moveTo(-hw, 0);
      hl.lineTo(hw, 0);
      hl.lineTo(hw, spr);
      hl.absarc(0, spr, hw, 0, PI, false);
      hl.lineTo(-hw, 0);
      s.holes.push(hl);
    }
    const m = still(add(new T.ShapeGeometry(s, 20), mat, x, 0, z, ry));
    if (hw) {
      // its stones: down to the floor, unless there are half-columns under it
      const M = work();
      M.at(X(x), 0.012, Z(z), ry || 0, () =>
        hw > 2
          ? M.at(0, spr, 0, 0, () => surround(M, hw, 0, { w: 0.34, d: 0.2, seed: spr * 7 + z }))
          : surround(M, hw, spr, { w: 0.3, d: 0.17, key, seed: spr * 7 + z }),
      );
      M.done(scene, { cast: false });
    } // a moulding round the arch
    return m;
  };
  const mWall = () => toon(0xffffff, { map: tex(ashlar, 1 / 3.9, 1 / 2.6) }); // for shape walls, whose texture coordinates are in metres

  let day, glow; // the stair he came down by (dark; daylight once the war is undone) and the stair to the vault (the Door's light; dark afterwards)
  // ---- the gallery
  const GH = 3.6,
    GS = 4.6;
  hall(1.4, -30, GH, GS, { veins: 7, seed: 31, bays: [-2.5, -7.5, -12.5, -17.5, -22.5, -27.5] });
  let stairL;
  {
    // the north end: the stair he came down. The arch opens on a flight of steps climbing to the forecourt, lit from the top:
    // by the fires outside while the war is on, by daylight afterwards (`day` is the opening at the head of it, `stairL` its light).
    wall(GH * 2, GS + GH + 0.4, 1.1, 2.4, 0, 1.4, PI, mWall());
    const N = 13,
      RISE = 0.22,
      RUN = 0.5,
      top = N * RISE,
      z1 = 1.4 + N * RUN;
    {
      const M = work();
      M.at(X(0), 0, Z(1.4), 0, () => flight(M, 2.3, N, RISE, RUN, { seed: 1 }));
      M.done(scene, { cast: false });
    }
    for (const sd of [-1, 1])
      still(
        add(
          new T.PlaneGeometry(N * RUN, top + 3.6),
          mStoneD,
          sd * 1.12,
          (top + 3.6) / 2,
          (1.4 + z1) / 2,
          (-sd * PI) / 2,
        ),
      );
    {
      const l = Math.hypot(N * RUN, top),
        c = still(add(new T.PlaneGeometry(2.3, l), mStoneD, 0, top / 2 + 3.3, (1.4 + z1) / 2));
      c.rotation.x = PI / 2 - Math.atan2(top, N * RUN);
    } // the roof of the flight, sloping with it
    const sky = canvasTex(32, (g, n) => {
      const gr = g.createLinearGradient(0, 0, 0, n);
      gr.addColorStop(0, '#3a3a3a');
      gr.addColorStop(0.55, '#c8c8c8');
      gr.addColorStop(1, '#ffffff');
      g.fillStyle = gr;
      g.fillRect(0, 0, n, n);
    }); // brightest low down, as a sky is
    day = new T.Mesh(new T.PlaneGeometry(2.3, 3.5), new T.MeshBasicMaterial({ color: 0x0c0a09, map: sky, fog: false }));
    day.position.set(X(0), top + 1.7, Z(z1));
    day.rotation.y = PI;
    scene.add(day);
    stairL = new T.PointLight(0xff7a40, 5, 12, 2);
    stairL.position.set(X(0), top * 0.6 + 2.2, Z(1.4 + N * RUN * 0.6));
    scene.add(stairL);
  }
  // ---- the rotunda: four walls with their openings, a ceiling with a dome let into it, four standing columns
  const RW = 8,
    RH = 8.9,
    RC = -38;
  {
    const fl = add(new T.PlaneGeometry(RW * 2, 16), vmat(tex(paving, 5.5, 5.5), floorVein(16, 44)), 0, 0.012, RC);
    fl.rotation.x = -PI / 2;
    veins([fl]);
    still(fl);
  }
  wall(RW * 2, RH, GH, GS, 0, -30, PI, mWall());
  wall(RW * 2, RH, 2.6, 4.0, 0, -46, 0, mWall());
  wall(16, RH, 1.6, 2.5, RW, RC, -PI / 2, mWall());
  wall(16, RH, 1.6, 2.5, -RW, RC, PI / 2, mWall());
  {
    const s = new T.Shape();
    s.moveTo(-RW, -8);
    s.lineTo(RW, -8);
    s.lineTo(RW, 8);
    s.lineTo(-RW, 8);
    s.lineTo(-RW, -8);
    const h = new T.Path();
    h.absarc(0, 0, 6.2, 0, PI * 2, true);
    s.holes.push(h);
    const c = still(add(new T.ShapeGeometry(s, 40), mWall(), 0, RH, RC));
    c.rotation.x = PI / 2;
    const dome = still(
      add(
        new T.SphereGeometry(6.2, 36, 12, 0, PI * 2, 0, PI / 2),
        vmat(tex(ashlar, 6, 2), null, { side: T.BackSide }),
        0,
        RH,
        RC,
      ),
    );
    dome.scale.y = 0.62;
    // the ring the dome stands on, its ribs, and the boss they meet at
    const M = work();
    M.at(
      X(0),
      RH,
      Z(RC),
      0,
      () =>
        voussoirs(
          M,
          [
            [5.98, -0.1],
            [5.98, 0.1],
            [6.05, 0.2],
            [6.16, 0.22],
            [6.24, 0.13],
            [6.42, 0.11],
            [6.46, 0],
          ],
          24,
          { a: 0, l: PI * 2, m: 2, seed: 12 },
        ),
      PI / 2,
    );
    for (let i = 0; i < 4; i++)
      M.within(
        new T.Matrix4()
          .makeRotationY((i * PI) / 4)
          .setPosition(X(0), RH, Z(RC))
          .scale(new T.Vector3(1, 0.62, 1)),
        () => rib(M, 6.22, 0.14, 15, { m: 2, seed: 20 + i }),
      );
    M.put(
      'fair',
      turned(
        [
          [0.02, -0.3],
          [0.16, -0.27],
          [0.2, -0.18],
          [0.34, -0.15],
          [0.42, -0.04],
          [0.58, 0],
          [0.66, 0.1],
          [0.66, 0.2],
        ],
        16,
      ),
      { at: [X(0), RH + 6.2 * 0.62 - 0.22, Z(RC)], tint: DARK },
    );
    const cols = work();
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const x = sx * 4.7,
          z = RC + sz * 4.7,
          broken = sx > 0 && sz > 0,
          h = broken ? 2.6 : RH - 1.0;
        cols.at(X(x), 0, Z(z), 0, () => pillar(cols, RH, { r: 0.45, short: broken ? h : 0 }));
        if (broken) {
          // what fell of it: two lengths of its shaft, and its capital in the corner
          cols.at(X(x), 0, Z(z), 0.4, () => stump(cols, h, { r: 0.4, seed: 3 }));
          cols.at(X(x - 1.9), 0.41, Z(z + 1.5), 0.5, () =>
            cols.at(1.3, 0, 0, 0, () => drum(cols, 2.6, { seed: 4 }), 0, PI / 2),
          );
          block(x - 1.9, z + 1.5, 1.0);
          cols.at(X(x + 1.85), 0.4, Z(z - 1.7), 2.1, () =>
            cols.at(0.65, 0, 0, 0, () => drum(cols, 1.3, { r: 0.41, seed: 5, foot: 0.08 }), 0, PI / 2),
          );
          cols.at(X(x + 2.35), 0.4, Z(z + 2.4), -0.46, () =>
            cols.at(
              0,
              0,
              0,
              0,
              () => {
                capital(cols, 0, { r: 0.45 });
                cols.put('stone', hewnBlock(1.18, 0.14, 1.18, 0.03), { at: [0, 0.71, 0], tint: PALE });
                cols.at(0, -0.12, 0, 0, () => drum(cols, 0.15, { r: 0.39, foot: 0.07, head: null, seed: 6 }));
              },
              0,
              -PI / 2 + 0.24,
            ),
          );
          block(x + 2.65, z + 2.55, 0.62);
          block(x + 1.85, z - 1.7, 0.6);
        }
        block(x, z, 0.72);
      }
    cols.done(scene);
    for (const sd of [-1, 1])
      for (const e of [-1, 1])
        // (not across the way into the passages)
        M.at(X(sd * RW), 0, Z(RC + (sd < 0 ? (e > 0 ? 8 : -1.95) : e > 0 ? 1.95 : -8)), (-sd * PI) / 2, () =>
          course(M, 6.05, SKIRTING, { tint: DARK, seed: 30 + sd + e * 3, each: 2.4 }),
        );
    M.at(X(-RW), RH - 0.14, Z(-30.0), PI, () => M.at(-16, 0, 0, 0, () => course(M, 16, CORNICE, { seed: 41 })));
    M.at(X(-RW), RH - 0.14, Z(-46.0), 0, () => course(M, 16, CORNICE, { seed: 42 }));
    M.done(scene, { cast: false });
  }
  // the side passages: short, unlit, ending in the dark
  for (const sd of [-1, 1]) {
    const x0 = sd * RW,
      x1 = sd * 12.6,
      xc = (x0 + x1) / 2,
      len = Math.abs(x1 - x0);
    const fl = still(add(new T.PlaneGeometry(len, 3.6), toon(0x70788a, { map: tex(paving, 1.6, 1.2) }), xc, 0.012, RC));
    fl.rotation.x = -PI / 2;
    for (const k of [-1, 1]) still(add(new T.PlaneGeometry(len, 4.4), mStoneD, xc, 2.2, RC + k * 1.8, k > 0 ? PI : 0));
    const cl = still(add(new T.PlaneGeometry(len, 3.6), mStoneD, xc, 4.25, RC));
    cl.rotation.x = PI / 2;
    const end = new T.Mesh(new T.PlaneGeometry(3.6, 4.4), mInside);
    end.position.set(X(x1 - sd * 0.02), 2.2, Z(RC));
    end.rotation.y = (-sd * PI) / 2;
    scene.add(end);
  }
  // ---- the descent, and the head of the stair
  hall(-46, -58, 2.6, 4.0, { veins: 30, seed: 71, bays: [-48.5, -52.5, -56.2] });
  let deepZ, deepY;
  {
    // the head of the stair to the vault: an arch cut through the end wall, and a flight going down out of sight into the dark.
    // (It used to be a flat arch painted on the wall, which read as a plain colour once the war's light was gone.)
    const A = 1.25,
      SP = 2.5,
      N = 14,
      RISE = 0.2,
      RUN = 0.42,
      z0 = -58,
      z1 = z0 - N * RUN,
      drop = N * RISE;
    wall(5.2, 7, A, SP, 0, z0, 0, mWall(), true);
    {
      const M = work();
      M.at(X(0), 0.012, Z(z0), PI, () => flight(M, A * 2, N, -RISE, RUN, { seed: 2 }));
      M.done(scene, { cast: false });
    }
    for (const sd of [-1, 1])
      still(
        add(
          new T.PlaneGeometry(N * RUN + 0.1, drop + SP + A + 0.4),
          mStoneD,
          sd * A,
          (SP + A + 0.4 - drop) / 2,
          (z0 + z1) / 2,
          (-sd * PI) / 2,
        ),
      );
    {
      const l = Math.hypot(N * RUN, drop),
        c = still(add(new T.PlaneGeometry(A * 2, l), mStoneD, 0, SP + A - drop / 2 + 0.02, (z0 + z1) / 2));
      c.rotation.x = PI / 2 - Math.atan2(drop, N * RUN);
    } // the roof, falling with the steps
    {
      const M = work();
      for (let k = 1; k < 4; k++)
        M.at(X(0), SP - (drop * k) / 4, Z(z0 - (N * RUN * k) / 4), 0, () =>
          rib(M, A + 0.06, 0.13, 7, { tint: 0x242936, seed: k }),
        );
      M.done(scene, { cast: false });
    } // arches over the flight
    // at the foot, the flight turns away: a wall lit from round the corner, by the Door's light while the war is on, dark afterwards (`glow`; level.setSite sets its colour)
    const fade = canvasTex(64, (g, n) => {
      const gr = g.createLinearGradient(0, 0, 0, n);
      gr.addColorStop(0, '#0a0a0a');
      gr.addColorStop(0.45, '#4a4a4a');
      gr.addColorStop(0.85, '#e0e0e0');
      gr.addColorStop(1, '#ffffff');
      g.fillStyle = gr;
      g.fillRect(0, 0, n, n);
    });
    glow = new T.Mesh(
      new T.PlaneGeometry(A * 2, SP + A + 0.6),
      new T.MeshBasicMaterial({ color: new T.Color(0.2, 0.62, 0.56), map: fade, fog: false }),
    );
    glow.position.set(X(0), -drop + (SP + A + 0.6) / 2, Z(z1 + 0.01));
    scene.add(glow);
    deepZ = z1 + 1.1;
    deepY = -drop + 1.2;
  }

  // ---- age: damp and dirt on the stone, cracks in it, and dust hanging in the air. Painted patches, merged into one mesh per kind.
  const dq = rng(91),
    DQ = (a, b) => a + dq() * (b - a); // its own numbers, so the layout below stays where it was
  const dtex = (draw) => {
    const t = canvasTex(
      128,
      (g, n) => {
        g.clearRect(0, 0, n, n);
        draw(g, n);
      },
      0,
      0,
      255,
    );
    t.wrapS = t.wrapT = T.ClampToEdgeWrapping;
    return t;
  };
  const grimeT = dtex((g) => {
    for (let i = 0; i < 18; i++) {
      const x = DQ(36, 92),
        y = DQ(36, 92),
        r = DQ(14, 34),
        gr = g.createRadialGradient(x, y, 0, x, y, r),
        a = DQ(0.4, 0.75);
      gr.addColorStop(0, `rgba(255,255,255,${a.toFixed(2)})`);
      gr.addColorStop(0.55, `rgba(255,255,255,${(a * 0.7).toFixed(2)})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
    }
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 60; i++) {
      g.fillStyle = 'rgba(0,0,0,.35)';
      g.beginPath();
      g.arc(DQ(10, 118), DQ(10, 118), DQ(1, 5), 0, 7);
      g.fill();
    }
  }); // worn through in spots
  const crackT = dtex((g) => {
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = 'rgba(255,255,255,.9)';
    const run = (x, y, a, n, w) => {
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < n; k++) {
        a += DQ(-0.7, 0.7);
        x = Math.max(8, Math.min(120, x + Math.cos(a) * 11));
        y = Math.max(8, Math.min(120, y + Math.sin(a) * 11));
        g.lineTo(x, y);
        if (w > 1 && dq() < 0.3) {
          g.stroke();
          run(x, y, a + (dq() < 0.5 ? 1 : -1), (n / 2) | 0, w * 0.6);
          g.lineWidth = w;
          g.beginPath();
          g.moveTo(x, y);
        }
      }
      g.stroke();
    };
    for (let i = 0; i < 3; i++) run(DQ(50, 78), DQ(50, 78), DQ(0, 6.3), 6, 2);
  });
  const smearT = dtex((g) => {
    // blood dragged down a wall or along a floor: where it began at the top, thinning as it goes
    for (let i = 0; i < 5; i++) {
      g.fillStyle = 'rgba(255,255,255,.75)';
      g.beginPath();
      g.ellipse(DQ(46, 82), DQ(16, 30), DQ(8, 18), DQ(5, 10), DQ(0, 3), 0, 7);
      g.fill();
    }
    for (let i = 0; i < 9; i++) {
      const x = DQ(34, 94),
        w = DQ(3, 11),
        l = DQ(50, 98),
        gr = g.createLinearGradient(0, 20, 0, 20 + l);
      gr.addColorStop(0, 'rgba(255,255,255,.8)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x - w / 2, 20);
      g.lineTo(x + w / 2, 20);
      g.lineTo(x + w / 4 + DQ(-5, 5), 20 + l);
      g.closePath();
      g.fill();
    }
  });
  const decal = (map, color, opacity, order) => {
    const parts = [],
      put = (g, x, y, z) => {
        g.translate(X(x), y, Z(z));
        parts.push(g);
      };
    return {
      floor: (x, z, w, h, ry, y = 0.024) => {
        const g = new T.PlaneGeometry(w, h);
        g.rotateX(-PI / 2);
        g.rotateY(ry);
        put(g, x, y, z);
      },
      wall: (sd, hw, y, z, w, h, rz = 0) => {
        const g = new T.PlaneGeometry(w, h);
        g.rotateZ(rz);
        g.rotateY((-sd * PI) / 2);
        put(g, sd * (hw - 0.012), y, z);
      },
      done: () => {
        const m = new T.Mesh(
          mergeGeometries(parts),
          new T.MeshBasicMaterial({ map, color, transparent: true, opacity, depthWrite: false }),
        );
        m.renderOrder = order;
        scene.add(m);
      },
    };
  };
  const hwAt = (z) => (z > -30 ? GH : z > -46 ? RW : 2.6),
    wallOK = (z) => !(z < -29 && z > -31) && !(z < -35.6 && z > -40.4) && !(z < -45 && z > -47); // not across an arch
  {
    const grime = decal(grimeT, 0x07090d, 0.5, ON_GROUND.grime),
      crack = decal(crackT, 0x040507, 0.8, ON_GROUND.grime);
    for (let i = 0; i < 44; i++) {
      const z = -DQ(-1, 57.4),
        hw = hwAt(z) - 0.2,
        x = dq() < 0.65 ? (dq() < 0.5 ? -1 : 1) * (hw - DQ(0.3, 1.1)) : DQ(-hw, hw),
        s = DQ(1.3, 3.4);
      grime.floor(x, z, s, s * DQ(0.6, 1), DQ(0, 6.3));
    } // thickest along the walls, where nobody walks
    for (let i = 0; i < 20; i++) {
      const z = -DQ(0, 57),
        sd = i % 2 ? 1 : -1;
      if (!wallOK(z)) continue;
      const h = DQ(1.2, 2.6);
      grime.wall(sd, hwAt(z), h * 0.42, z, DQ(1.6, 3.4), h, DQ(-0.2, 0.2));
    } // damp rising from the skirting
    for (let i = 0; i < 18; i++) {
      const z = -DQ(0, 57.4),
        hw = hwAt(z) - 0.8,
        s = DQ(1.1, 2.6);
      crack.floor(DQ(-hw, hw), z, s, s, DQ(0, 6.3), 0.026);
    }
    for (let i = 0; i < 10; i++) {
      const z = -DQ(1, 57),
        sd = i % 2 ? 1 : -1;
      if (!wallOK(z)) continue;
      const s = DQ(1.2, 2.4);
      crack.wall(sd, hwAt(z), DQ(1.0, 3.4), z, s, s, DQ(0, 6.3));
    }
    grime.done();
    crack.done();
  }
  const NM = 280,
    mp = new Float32Array(NM * 3),
    mb = new Float32Array(NM * 4),
    mc = new Float32Array(NM * 3);
  for (let i = 0; i < NM; i++) {
    const z = -DQ(-1, 57.5),
      hw = hwAt(z) - 0.4,
      x = DQ(-hw, hw),
      y = DQ(0.3, z > -30 ? 4.6 : z > -46 ? 7 : 4);
    mb.set([X(x), y, Z(z), DQ(0, 6.3)], i * 4);
    const warm = Math.max(
      0,
      ...[
        [-3.3, -2.5],
        [3.3, -12.5],
        [-3.3, -22.5],
      ].map(([tx, tz]) => 1 - Math.hypot(x - tx, z - tz) / 6),
    );
    mc.set([0.5 + warm * 0.9, 0.62 + warm * 0.1, 0.66 - warm * 0.4], i * 3);
  } // gold in the torchlight, pale in the Door's
  const moteG = new T.BufferGeometry();
  moteG.setAttribute('position', new T.BufferAttribute(mp, 3));
  moteG.setAttribute('color', new T.BufferAttribute(mc, 3));
  const motes = new T.Points(
    moteG,
    offLens(
      new T.PointsMaterial({
        size: 0.055,
        map: TEX.glow,
        vertexColors: true,
        transparent: true,
        opacity: 0.5,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  motes.frustumCulled = false;
  scene.add(motes);
  const update = (t) => {
    for (let i = 0; i < NM; i++) {
      const ph = mb[i * 4 + 3];
      mp[i * 3] = mb[i * 4] + Math.sin(t * 0.13 + ph) * 0.4;
      mp[i * 3 + 1] = mb[i * 4 + 1] + Math.sin(t * 0.09 + ph * 1.7) * 0.35;
      mp[i * 3 + 2] = mb[i * 4 + 2] + Math.cos(t * 0.11 + ph * 2.3) * 0.4;
    }
    moteG.attributes.position.needsUpdate = true;
  };
  update(0);

  // Everything from here on is the war: glass, light, wreckage and the dead. It is all gone when he walks back up (`war`, hidden by level.setSite's `after`).
  const w0 = scene.children.length;
  // ---- glass: almost none at the entrance, thick by the stair
  const glassAt = (z) => Math.max(0, Math.min(1, (-z - 6) / 50));
  for (let i = 0; i < 26; i++) {
    const z = -Q(8, 57),
      k = glassAt(z),
      sd = i % 2 ? 1 : -1,
      hw = z > -30 ? GH : z > -46 ? RW : 2.6;
    if (q() > 0.25 + k) continue;
    const clear = sd < 0 && Math.abs(z + 25.2) < 1.8 ? (z > -25.2 ? -21.6 : -27.3) : z; // (none about the dying knight: the glass in her was lost before it)
    cluster(X(sd * (hw - 0.4)), 0.02, Z(clear), (0.3 + k * 0.9) * Q(0.7, 1.2), -sd * Q(0.15, 0.5));
  }
  for (let i = 0; i < 22; i++) {
    const z = -Q(20, 57.5),
      k = glassAt(z),
      sd = i % 2 ? 1 : -1,
      hw = z > -30 ? GH : z > -46 ? RW : 2.6,
      y = Q(1.2, 4),
      h = (0.25 + k * 0.5) * Q(0.8, 1.2);
    for (let n = 0; n < 3; n++)
      shard(
        X(sd * (hw + 0.06)),
        y + Q(-0.1, 0.1),
        Z(z + Q(-0.12, 0.12)),
        h * (n ? Q(0.45, 0.8) : 1),
        Q(-0.7, 0.7),
        sd * Q(0.95, 1.5),
        0,
      );
  }
  cluster(X(-4.4), 0.02, Z(-45.2), 1.5, 0.25);
  cluster(X(4.6), 0.02, Z(-45.3), 1.2, -0.3);
  block(-4.4, -45.2, 0.7);
  block(4.6, -45.3, 0.6); // either side of the way down
  cluster(X(-1.9), 0.02, Z(-55.5), 1.1, 0.4);
  cluster(X(2.0), 0.02, Z(-53.8), 0.9, -0.4);
  // a ward cut into the rotunda floor, like the one before the Door, and broken
  const mWard = lightwork();
  mWard.opacity = 0.6;
  const ward = wardwork(mWard, {
    seed: 12,
    gone: (a, r) => (r > 1.4 ? a > 1.35 && a < 2.45 : r > 0.6 && a > -2.6 && a < -1.9), // broken through here, and here
  });
  ward.scale.setScalar(1.6);
  ward.position.set(X(0), 0.035, Z(RC));
  ward.renderOrder = ON_GROUND.light;
  scene.add(ward);

  // ---- light: torches still burning on the gallery's columns, colder the further in; the stair's own glow
  const irons = work();
  const torch = (x, z, lit) => {
    const sd = Math.sign(x);
    irons.at(X(x), 2.62, Z(z), sd > 0 ? PI : 0, () => sconce(irons, 0.36, { seed: z, burnt: lit ? 1 : 0.7 }));
    if (!lit) return;
    kit.fire(X(x - sd * 0.36), 2.74, Z(z), 0.55);
    const l = new T.PointLight(0xff8a3c, 9, 13, 2);
    l.position.set(X(x - sd * 0.7), 3.0, Z(z));
    l.userData.base = 9;
    scene.add(l);
    lights.push(l);
  };
  const lights = [];
  torch(-3.3, -2.5, true);
  torch(3.3, -7.5, false);
  torch(3.3, -12.5, true);
  torch(-3.3, -17.5, false);
  torch(-3.3, -22.5, true);
  torch(3.3, -27.5, false);
  irons.done(scene);
  {
    const l = new T.PointLight(0x8fdcd0, 7, 9, 2);
    l.position.set(X(0), deepY, Z(deepZ));
    scene.add(l);
  } // the Door's light, coming up the flight
  const cold = [
    [RC, 6.5, 7, 22],
    [-52, 3.2, 8, 14],
    [-57, 2.4, 8, 16],
  ].map(([z, y, i, d]) => {
    const l = new T.PointLight(0x8fdcd0, i, d, 2);
    l.position.set(X(0), y, Z(z));
    l.userData.base = i;
    scene.add(l);
    return l;
  });

  // ---- what the fight left: banners, rubble, dropped arms, blood, and the dead of both sides
  for (const [x, z, tilt] of [
    [-3.5, -5, 0],
    [3.5, -15, 0.5],
    [-3.5, -20, 0],
  ]) {
    const sd = Math.sign(x),
      b = colours(1.0, 2.6, { seed: Math.round(-z), wind: 0.25, torn: 0.35 + tilt }),
      r = work();
    b.position.set(X(x - sd * 0.12), 4.92 - tilt * 0.3, Z(z));
    b.rotation.set(0, (-sd * PI) / 2, tilt * 0.3);
    scene.add(b);
    b.updateMatrix();
    r.within(b.matrix, () => {
      rod(r, 1.24);
      arms(r, 1.24, 0.12);
    });
    r.done(scene);
  } // (nothing stirs much down here)
  {
    const b = colours(1.0, 2.6, { seed: 31, torn: 1, flat: true });
    b.position.set(X(1.6), 0.015, Z(-23.4));
    b.rotation.set(-PI / 2, 0.0, 0.7);
    b.castShadow = false;
    scene.add(b);
  } // one torn down and trodden on
  {
    const bits = [],
      M = work();
    for (let i = 0; i < 46; i++) {
      const z = -Q(1, 57),
        hw = (z > -30 ? GH : z > -46 ? RW : 2.6) - 0.3,
        x = q() < 0.7 ? (q() < 0.5 ? -1 : 1) * (hw - Q(0, 0.8)) : Q(-hw, hw),
        s = Q(0.06, 0.24);
      Q(0, 6); // (two draws, so that what is laid after them lands where it did)
      Q(0, 6);
      bits.push([X(x), Z(z), s * 0.85]);
    }
    rubble(M, bits, { seed: 7, tint: 0x6d7688 });
    M.done(scene);
  }
  const { sword, piece, spear, shield, helm, body } = wreckage(scene, X, Z, Q);
  // Looks: the realm's knights wear what he wears (he is one of them); its line soldiers are in plain steel; the Usurper's guard in pale plate with glass in it.
  const KNIGHT = LOOKS.captain,
    LINE = LOOKS.line,
    GLASS = LOOKS.glass;
  const D = PZ.prone2,
    B = PZ.back,
    PR = PZ.prone;
  [
    [KNIGHT, D, -2.3, -3.6, 2.2],
    [GLASS, B, 1.9, -5.2, 0.6],
    [LINE, D, 2.6, -9.4, -1.9],
    [LINE, B, -2.6, -10.6, 1.1],
    [GLASS, PR, 0.9, -11.8, 2.8],
    [GLASS, D, -1.4, -15.8, -0.5],
    [KNIGHT, B, 2.5, -17.2, -2.4],
    [LINE, D, -2.7, -19.6, 0.4],
    [GLASS, B, 2.4, -22.0, 1.9],
    [GLASS, D, 0.4, -20.6, -2.9],
    [KNIGHT, PR, 1.7, -27.3, 3.0],
    [GLASS, D, -1.6, -28.8, 1.4],
    [GLASS, B, -4.6, -33.2, 0.9],
    [LINE, D, 5.4, -34.6, -2.2],
    [KNIGHT, D, -5.6, -41.5, 2.6],
    [GLASS, PR, 3.1, -42.6, -0.8],
    [GLASS, B, -1.2, -36.2, 2.0],
    [KNIGHT, B, 1.5, -49.5, 3.0],
    [LINE, PR, -1.5, -53.2, 2.9],
  ].forEach(([look, pose, x, z, face]) => body(look, pose, x, z, face));
  // and more of them, lying as they fell: slid down a wall, curled up, crawling for the way out; some with empty hands
  const bare = (l) => ({ ...l, shield: undefined, weapon: 'none' }),
    blood = decal(smearT, 0x2a0709, 0.8, ON_GROUND.smear);
  [
    [bare(LINE), PZ.sitDead, -3.2, -6.3, PI / 2],
    [GLASS, PZ.sitDead, 3.2, -24.7, -PI / 2],
    [bare(KNIGHT), PZ.side, -0.9, -8.0, 1.0],
    [GLASS, PZ.side, -2.3, -13.0, -2.0],
    [LINE, PZ.side, 2.2, -33.6, 0.5],
    [bare(GLASS), PZ.back2, -3.0, -43.6, -0.6],
    [KNIGHT, PZ.back2, -6.3, -34.2, 2.2],
    [bare(LINE), PZ.crawl, 6.3, -42.9, -0.5],
  ].forEach(([look, pose, x, z, face]) =>
    body(look, pose, x, z, face, { scale: Q(0.96, 1.04), pool: pose === PZ.crawl ? 0.5 : 0.8 }),
  );
  for (const [sd, z] of [
    [-1, -6.3],
    [1, -24.7],
    [-1, -25.2],
  ])
    blood.wall(sd, GH, 0.95, z, 0.8, 1.7, Q(-0.12, 0.12)); // where they slid down the wall (the last is the dying knight's)
  blood.floor(7.35, -44.75, 0.8, 2.6, -0.5, 0.028);
  blood.floor(-0.2, -9.6, 0.7, 1.8, 1.0 + PI, 0.028);
  blood.floor(-1.35, -25.3, 0.75, 2.6, PI / 2 + 0.06, 0.028); // where the dying knight dragged herself to the wall
  blood.wall(1, RW, 1.3, -43.2, 1.1, 1.5, 0.4);
  blood.wall(-1, 2.6, 1.2, -50.6, 0.9, 1.4, -0.2);
  blood.done();
  shield(-1.9, -7.2, 0.7, 0);
  shield(-1.2, -5.9, 2.5, 2, 0.16);
  shield(2.9, -19.0, -0.9, 0);
  shield(-1.0, -26.2, 1.9, 2);
  shield(5.2, -41.0, 0.4, 2);
  shield(-5.0, -35.6, -2.2, 0, 0.14);
  shield(0.9, -47.9, 3.0, 2);
  shield(-0.8, -18.6, 1.2, 1);
  shield(4.0, -34.4, 2.0, 1, 0.12);
  helm(0.2, -7.3, 0.6, LINE);
  helm(-2.6, -22.6, 2.3, GLASS);
  helm(6.9, -41.2, -0.8, LINE);
  helm(-2.2, -44.9, 1.4, GLASS);
  helm(1.7, -52.2, 0.2, KNIGHT);
  sword(-1.6, -9.3, 2.0, false, 0.4);
  piece(-0.8, -10.2, 0.5, false, 0.5);
  sword(2.6, -25.6, -0.7, true, 0.35);
  piece(1.9, -26.3, 1.9, true, 0.55);
  sword(5.6, -43.9, 1.2, false, 0.45);
  piece(4.7, -44.5, -0.4, false, 0.45);
  sword(-4.2, -42.9, 2.8, true);
  spear(-2.9, -12.0, 0.2, 2.3);
  spear(2.2, -30.2, 1.3, 1.0, false);
  spear(3.1, -31.2, 2.4, 1.1);
  spear(-6.6, -36.0, -0.3, 2.3);
  spear(1.6, -50.3, 0.15, 2.3);
  sword(-0.9, -4.6, 0.8);
  sword(2.1, -13.3, 2.6);
  sword(1.0, -6.6, 1.7, true);
  sword(-2.0, -17.0, -1.2, true);
  sword(-0.6, -24.6, 2.2);
  sword(3.4, -37.6, 0.3, true);
  sword(-3.9, -39.7, -2.0);
  sword(0.8, -51.0, 1.1);
  return { obs, lights, cold, day, glow, stairL, update, war: scene.children.slice(w0) };
}
