import * as T from 'three';
import { PI, clamp, lerp, sstep } from '../core/util.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { coatOf, flesh, ON, outermost, SKINNED, slotColor, SLOTS } from '../gfx/figure.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { halfBody, halfHead } from './halfface.js';
import { buildOf } from './build.js';
import { CHEST, ELBOW, SPINE } from './wraps.js';
import { headOf } from './head.js';
import { bedOf, bootsOff, PILLOW } from './bed.js';
import { headwear } from './headwear.js';
import { wrappedHead } from './wrapped.js';
import { joinFigure, setStill } from './join.js';
import { fingersOf } from './fingers.js';
import { capeOf, carry, closedHelm, dress, hang, wardrobe } from './dress.js';
import { between, NECK } from './form.js';

// Procedural armored humanoid. Faces +Z; the sword hand is at -X.
// Joints are plain groups so the animation system only writes rotations.
export const HIP = 0.9;
const LEG = 0.8; // (from the joint of a hip to that of an ankle)
export const JN = [
  'hips',
  'spine',
  'chest',
  'neck',
  'shL',
  'elL',
  'haL',
  'shR',
  'elR',
  'haR',
  'thL',
  'knL',
  'anL',
  'thR',
  'knR',
  'anR',
  'shield',
];
export const JI = {};
JN.forEach((n, i) => (JI[n] = i));
export const NJ = JN.length,
  PL = NJ * 3 + 3;

const SEG = 20;
// Shapes are shared between figures, and kept: what is drawn is one shape joined from them (join.js). `f` makes one, and `r` the
// rougher one that stands for it from some way off and in its shadow.
const GC = new Map(),
  memo = (k, f, r) => {
    let g = GC.get(k);
    if (!g) {
      GC.set(k, (g = f()));
      if (r) g.userData.rough = r();
    }
    return g;
  };
// A box with its edges and corners rounded off, and below it a limb: the bare Veiled's hips and shins, under his robe, are what is left of
// how everybody was made. `r` defaults to a third of the thinnest side.
const rounded = (w, h, d, n, r) => {
  // (three.js leaves every triangle its own three points: put them back to one for each corner of the grid)
  const g = new RoundedBoxGeometry(w, h, d, n, r),
    ix = new T.BoxGeometry(1, 1, 1, n * 2 + 1, n * 2 + 1, n * 2 + 1).index,
    out = new T.BufferGeometry(),
    many = 6 * (n * 2 + 2) ** 2;
  for (const [k, size] of [
    ['position', 3],
    ['normal', 3],
    ['uv', 2],
  ]) {
    const from = g.attributes[k].array,
      to = new Float32Array(many * size);
    for (let i = 0; i < ix.count; i++) for (let j = 0; j < size; j++) to[ix.array[i] * size + j] = from[i * size + j];
    out.setAttribute(k, new T.BufferAttribute(to, size));
  }
  return out.setIndex(ix);
};
const rbox = (w, h, d, r) =>
  memo(
    `b${w},${h},${d},${r}`,
    () => rounded(w, h, d, 2, r == null ? Math.min(w, h, d) * 0.33 : r),
    () =>
      Math.max(w, h, d) < 0.07 || Math.min(w, h, d) < 0.022
        ? new T.BoxGeometry(w, h, d)
        : rounded(w, h, d, 1, r == null ? Math.min(w, h, d) * 0.33 : r),
  );
function joint(parent, x, y, z) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
// An arm or leg segment hanging from its joint: a slight swell along its length and rounded ends, not a straight tube.
function limb(rt, rb, h) {
  const turn = (us, seg) =>
    new T.LatheGeometry(
      us.map((u) => {
        const e = Math.min(u, 1 - u) / 0.1,
          cap = e < 1 ? 0.55 + 0.45 * Math.sqrt(1 - (1 - e) * (1 - e)) : 1;
        return new T.Vector2((rb + (rt - rb) * u) * (1 + 0.1 * Math.sin(PI * u)) * cap, -h + h * u);
      }),
      seg,
    );
  return memo(
    `l${rt},${rb},${h}`,
    () =>
      turn(
        Array.from({ length: 13 }, (_, i) => i / 12),
        SEG,
      ),
    () => turn([0, 0.06, 0.5, 0.94, 1], 10),
  );
}
// Glass grown over a body (o.crust, the Veiled): flat-faceted shapes shaded in their vertex colours, dark at the root and pale at
// the point, each face its own tone (the vault's crystals, made small). Unlit, so they read as glass on cloth in any light; one
// material for every figure, never flashed or disposed with a rig.
const glassify = (g, h) => {
  g = g.toNonIndexed();
  g.computeVertexNormals();
  const p = g.attributes.position,
    nm = g.attributes.normal,
    c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const y = Math.min(1, Math.max(0, h ? p.getY(i) / h : 0.55 + p.getY(i) * 8)),
      f = (0.3 + 0.7 * y * y) * (0.55 + 0.6 * Math.max(0, nm.getX(i) * -0.45 + nm.getY(i) * 0.5 + nm.getZ(i) * 0.74));
    c[i * 3] = 0.24 * f + 0.3 * y ** 4;
    c[i * 3 + 1] = 0.9 * f;
    c[i * 3 + 2] = 0.82 * f;
  }
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  return g;
};
const xtalG = () =>
  memo('xtal', () => {
    const sh = new T.CylinderGeometry(0.13, 0.16, 0.62, 6, 1, true);
    sh.translate(0, 0.31, 0);
    const tp = new T.ConeGeometry(0.13, 0.38, 6, 1, true);
    tp.translate(0, 0.81, 0);
    return glassify(mergeGeometries([sh.toNonIndexed(), tp.toNonIndexed()]), 1);
  }); // a six-sided crystal standing on its root, 1 tall
const shellG = () => memo('gshell', () => glassify(new T.IcosahedronGeometry(1, 1))); // a faceted glass casing (the hand)
const XM = [];
// (`half`: the bare Veiled's, whose body is not drawn the way everybody else's is: halfface.js)
const crustMat = (half) =>
  (XM[+!!half] ||= outermost(new T.MeshBasicMaterial({ vertexColors: true }), half ? 0 : ON.glass));
const UPV = new T.Vector3(0, 1, 0),
  tv = new T.Vector3();
// Where the glass grows, tier by tier, on the sword arm (the right: -x is outward, +z the front, limbs hang down -y from each joint):
// 1 the hand, 2 the forearm, 3 the elbow and upper arm, 4 the shoulder and up the side of the neck to the jaw. Each row:
// joint, x, y, z, height, the way it points (dx, dy, dz), width. They are the places on the wide sleeves of the one who is unveiled
// (halfface.js); anyone else's arm is slimmer, and there they stand in by `CLOSER`.
const CLOSER = { elR: 0.76, shR: 0.8 };
const CRUST = [
  [
    ['haR', -0.034, -0.05, 0.0, 0.09, -1, -0.15, 0.25, 1],
    ['haR', -0.03, -0.018, -0.024, 0.08, -1, 0.35, -0.45, 1],
    ['haR', -0.022, -0.088, 0.034, 0.05, -0.8, -0.5, 0.6, 1],
    ['elR', -0.07, -0.215, 0.02, 0.085, -1, -0.3, 0.2, 1],
    ['elR', -0.05, -0.232, 0.05, 0.1, -0.7, -0.3, 0.8, 1],
    ['haR', -0.02, -0.03, 0.045, 0.085, -0.5, 0.2, 1, 1],
  ], // (the last two to the front, so one life shows from in front)
  [
    ['elR', -0.076, -0.17, 0.012, 0.13, -1, -0.2, 0.15, 1],
    ['elR', -0.062, -0.11, 0.048, 0.1, -0.8, 0.1, 0.7, 1],
    ['elR', -0.07, -0.07, -0.034, 0.11, -0.9, 0.3, -0.5, 1],
    ['elR', -0.024, -0.2, 0.074, 0.085, -0.3, -0.2, 1, 1],
    ['elR', -0.032, -0.14, -0.072, 0.08, -0.4, 0.1, -1, 1],
  ],
  [
    ['elR', -0.06, 0.0, -0.045, 0.14, -0.7, 0.2, -0.8, 1.1],
    ['elR', 0.0, -0.02, -0.078, 0.12, 0, 0.1, -1, 1],
    ['elR', -0.072, -0.03, 0.022, 0.1, -1, 0, 0.3, 1],
    ['shR', -0.086, -0.15, 0.0, 0.15, -1, 0.15, 0.05, 1.1],
    ['shR', -0.07, -0.22, 0.05, 0.11, -0.8, -0.1, 0.6, 1],
    ['shR', -0.062, -0.1, -0.06, 0.12, -0.7, 0.3, -0.7, 1],
    ['shR', -0.03, -0.2, -0.08, 0.1, -0.3, 0, -1, 1],
  ],
  [
    ['shR', -0.05, 0.06, 0.0, 0.17, -0.5, 1, 0.1, 1.15],
    ['shR', -0.085, 0.0, 0.04, 0.14, -1, 0.6, 0.4, 1],
    ['shR', -0.03, 0.07, -0.05, 0.13, -0.2, 1, -0.6, 1],
    ['neck', -0.082, 0.03, 0.0, 0.12, -1, 0.25, 0.1, 1],
    ['neck', -0.062, -0.015, 0.06, 0.1, -0.6, 0.3, 0.8, 1],
    ['neck', -0.09, 0.105, 0.045, 0.11, -1, 0.35, 0.45, 1],
    ['neck', -0.1, 0.135, -0.012, 0.1, -1, 0.45, 0, 1],
    ['neck', -0.07, 0.09, 0.085, 0.08, -0.5, 0.1, 1, 1],
  ],
];
// A scabbard stands off the hip it hangs from. It goes on hanging as he stoops, its tip no lower than the ground (it stuck out level
// behind him), and lies down along the leg as he does (it stood up out of the backs of the dead). `tip`: how far his hips are tipped
// over, forward or back.
export function layScabbard(rig, tip) {
  const s = rig.scabbard;
  if (!s) return;
  const lie = sstep(clamp((1 - Math.cos(tip) - 0.25) / 0.5, 0, 1)),
    stoop = sstep(clamp((tip - 0.3) / 0.35, 0, 1)) * (1 - sstep(clamp((tip - 1.6) / 0.4, 0, 1))),
    hang = Math.asin(clamp((rig.J.hips.position.y - 0.05) / 0.64, 0, 0.58));
  s.rotation.x = lerp(lerp(s.userData.hang, -PI / 2 - 0.3 * Math.sin(tip), lie), -hang - tip, stoop);
  s.rotation.y = lerp(s.userData.turn, s.userData.out, Math.max(lie, stoop));
}

// A figure that will never move again (the dead in the halls; a man turned to glass): built, set in `pose`, and every point of it put
// where it lies. `shut`: how far his eyes are. `afar`: no camera comes near him (`setStill`, join.js).
export function bakeFigure(look, pose, { scale = 1, shut = 0, afar } = {}) {
  const rig = buildHumanoid(look),
    J = rig.J,
    out = new T.Group();
  for (let i = 0; i < NJ; i++) J[JN[i]].rotation.set(pose[i * 3], pose[i * 3 + 1], pose[i * 3 + 2]);
  rig.stand(pose[NJ * 3], pose[NJ * 3 + 1], pose[NJ * 3 + 2]);
  layScabbard(rig, pose[0]);
  rig.face?.live(0, shut);
  const at = new T.Group();
  at.add(rig.root);
  rig.root.scale.setScalar(scale);
  for (const mesh of setStill(at, afar, !afar)) {
    mesh.castShadow = !!mesh.material.isMeshToonMaterial;
    mesh.receiveShadow = true;
    out.add(mesh);
  }
  rig.skel.dispose();
  return out;
}

// Somebody asleep on the ground under a blanket, his head on a pack (bed.js: the bed's own place, and what `bed` can say). `tip`: how far
// his face is turned up from the side he lies on.
export function bakeSleeper(look, bed, tip = 0.2) {
  // (wool does not catch the light along its edge as steel does: `rim`)
  const rig = buildHumanoid({
      ...look,
      helm: 'none',
      cloth: undefined,
      weapon: 'none',
      shield: undefined,
      rim: 0x10151f,
      bed,
    }),
    { hips, spine, chest, neck } = rig.J,
    s = bed.turn || 1,
    out = new T.Group();
  for (const j of [hips, spine, chest]) j.position.set(0, 0, 0);
  neck.position.set(PILLOW[0], PILLOW[1], PILLOW[2] * s);
  neck.quaternion
    .setFromRotationMatrix(new T.Matrix4().makeBasis(tv.set(0, s, 0), new T.Vector3(-1, 0, 0), new T.Vector3(0, 0, s)))
    .multiply(new T.Quaternion().setFromEuler(new T.Euler(0.16, -tip * s, 0, 'YXZ')));
  rig.face.live(0, 1);
  for (const mesh of setStill(rig.root)) {
    mesh.castShadow = mesh.receiveShadow = true;
    out.add(mesh);
  }
  rig.skel.dispose();
  return out;
}

// A thing of his by itself, with nobody to it (what lies about on a floor, world/halls.js): his 'helm' with the mail that hangs from it, or
// an open one alone (his 'hat': a 'helm' has his head in it), his 'shield', his 'sword', or the 'blade' alone; or his 'boots', stood side by
// side on the ground. As he has it, with the joint it hangs from at the origin. It never moves; a copy of it (clone) shares its shapes.
export function bakeGear(look, what) {
  const rig = buildHumanoid({ ...look, only: what, empty: what === 'hat' }),
    { neck, shield, hips } = rig.J,
    from = { helm: neck, hat: neck, shield, boots: hips }[what] || rig.wTip.parent,
    out = new T.Group();
  rig.root.updateMatrixWorld(true);
  const back = from.matrixWorld.clone().invert();
  for (const mesh of setStill(rig.root)) {
    mesh.geometry.applyMatrix4(back);
    mesh.castShadow = !!mesh.material.isMeshToonMaterial;
    mesh.receiveShadow = true;
    out.add(mesh);
  }
  rig.skel.dispose();
  return out;
}

// A hand of his whose fingers move (fingers.js), in place of his own for as long as it is out: `side` 'L' or 'R'. It hangs on his wrist, and
// `hold(a, b, k)` closes it; what he has in it hangs on `thing`. `away()` puts his own back.
export function jointedHand(rig, look, side) {
  const hand = buildHumanoid({ ...look, only: 'hand' }),
    own = [rig.fists[side], side === 'L' && rig.grip].filter(Boolean),
    s = hand.size;
  hand.root.scale.set(side === 'L' ? s : -s, s, s);
  rig.J['ha' + side].add(hand.root);
  if (side === 'R' && rig.rest) {
    rig.rest(false);
    rig.lent = true;
  }
  for (const j of own) j.scale.setScalar(0.001);
  hand.away = () => {
    if (!hand.root.parent) return;
    hand.root.removeFromParent();
    for (const j of own) j.scale.setScalar(1);
    if (side === 'R') rig.lent = false;
    hand.skel.dispose();
  };
  return hand;
}

// Glass a figure wears or carries: its own colour whatever the light, and just bright enough to bloom.
const GLASS = new T.Color(0.3, 0.82, 0.74),
  SOFT = new T.Color(0x7a685c);
export function buildHumanoid(look) {
  const o = { ...look, skin: flesh(look.skin) };
  const mats = [],
    pal = new Float32Array(SLOTS * 4),
    parts = [];
  let slots = 0,
    over = 0;
  const had = new Map();
  // A colour of his: a slot of his palette, and how the shapes in it are drawn: `map` the painting on them, `side` whether both their
  // sides are seen, `shine` how far they catch the light, `flat` whether they are their own colour whatever the light, `skin` whether they are lit as
  // skin is. The same colour asked for twice is the same slot, unless it is to change by itself (`own`: his eyes, his hair, his blade, the
  // face of his shield), and a slot is taken only when something is made in it. (Out of slots, he makes do with the nearest colour he has: a figure that could not
  // be made stopped its whole chapter. `node test/broken.mjs` counts them.)
  const M = (c, { map, side, shine = 0, flat, skin, own } = {}) => {
    const col = new T.Color(c),
      as = flat ? -1 : skin ? SKINNED : shine,
      key = [col.r, col.g, col.b, as].map((x) => x.toFixed(3)).join(' ');
    let mine;
    const slotOf = () => {
      if (mine === undefined && !own) mine = had.get(key);
      if (mine !== undefined) return mine;
      if (slots < SLOTS) {
        mine = slots++;
        col.toArray(pal, mine * 4);
        pal[mine * 4 + 3] = as;
      } else {
        const far = (i) => [col.r, col.g, col.b, as].reduce((s, x, j) => s + (x - pal[i * 4 + j]) ** 2, 0);
        mine = Array.from(had.values()).reduce((a, b) => (far(b) < far(a) ? b : a));
        over++;
      }
      if (!own) had.set(key, mine);
      return mine;
    };
    return {
      get slot() {
        return slotOf();
      },
      two: side === T.DoubleSide,
      coat: coatOf(map),
    };
  };
  const also = (m, { map, side } = {}) => ({ ...m, two: side === T.DoubleSide, coat: coatOf(map) }); // (a colour of his, worn another way)
  // A piece of him, `x`, `y`, `z` from the joint it hangs on. What it returns is only its place, to be turned and stretched: the pieces
  // are joined at the end (join.js). `own`: the mesh of its own it goes in (`set`), and that mesh's material (`raw`).
  const mk = (geo, mat, parent, x = 0, y = 0, z = 0, own) => {
    const m = new T.Object3D();
    m.position.set(x, y, z);
    parts.push({ geo, o: m, on: parent, mat, ...own });
    return m;
  };
  const hairOf = (c) => M(new T.Color(c).lerp(SOFT, 0.09), { shine: 0.3, own: true }); // (black hair is not black where the light is on it)
  const PLN = !!o.plain, // (o.plain: cloth and leather, not plate over mail)
    fem = !!o.fem,
    bare = PLN || o.helm === 'open' || o.helm === 'none' || o.helm === 'wrap',
    mSkin = bare ? M(o.skin, { skin: true }) : null,
    mHair = bare ? hairOf(o.hair || 0x7a5228) : null,
    mEye = M(o.eye || 0x08080c, { flat: true, own: true });
  // The Usurper's glass (crown, growths, blade). What he strikes with has a colour of its own, because blood tints it.
  const glassy = o.glass || o.edge === 'glass', // (edge: 'glass' is the blade alone: the Veiled)
    mGl = o.glass ? M(GLASS, { flat: true }) : null,
    mEdge =
      glassy && !o.weapon ? M(GLASS, { flat: true, own: true }) : M(o.steel || 0xdfe3ea, { shine: 0.9, own: true });
  // (the caravan's first Veiled: his eyes and his blade are lit by materials of their own, halfface.js)
  const light = o.half && new T.MeshBasicMaterial({ color: o.eye || 0x08080c }),
    edge = o.half && new T.MeshBasicMaterial({ color: GLASS, vertexColors: true });
  // ---- his joints, and those between them (form.js)
  const root = new T.Group(),
    J = {},
    H = {},
    hips = (J.hips = joint(root, 0, HIP, 0)),
    spine = (J.spine = joint(hips, 0, SPINE, 0)),
    chest = (J.chest = joint(spine, 0, CHEST - SPINE, 0)),
    neck = (J.neck = joint(chest, 0, NECK - CHEST, 0)),
    [wide, high] = o.half ? [0.255, 0.292] : PLN ? [fem ? 0.185 : 0.206, 0.292] : [fem ? 0.2 : 0.222, 0.296];
  for (const [S, s] of [
    ['L', 1],
    ['R', -1],
  ]) {
    J['sh' + S] = joint(chest, s * wide, high, 0);
    J['el' + S] = joint(J['sh' + S], 0, -ELBOW, 0);
    J['ha' + S] = joint(J['el' + S], 0, -0.25, 0);
    J['th' + S] = joint(hips, s * 0.105, -0.03, 0);
    J['kn' + S] = joint(J['th' + S], 0, -0.42, 0);
    J['an' + S] = joint(J['kn' + S], 0, -0.38, 0);
    if (!o.half) for (const k of ['sh', 'el', 'kn']) H[k + S] = between(J[k + S]);
  }
  const build = buildOf(o),
    w = joint(J.haR, 0, -0.05 * (build?.hand || 1), 0), // what he holds: its blade along +Z of the hand, edge in the YZ plane
    len = o.blade || 0.92,
    blade = []; // a glass sword's blade, a mesh of its own, which its breaking hides (Enemy.breakBlade)
  J.shield = joint(J.elL, 0.075, -0.11, 0);
  // (the strap it is on his arm by, and the grip in his hand, are part of him, each on a joint of its own: they go when it does, `unshield`)
  if (o.shield != null && !o.only) {
    H.strap = joint(J.elL, 0, 0, 0);
    H.grip = joint(J.haL, 0, -0.05, 0);
  }
  // a scabbard on the left hip, for sword-bearers
  let scabbard = null;
  if (!o.weapon) {
    scabbard = joint(hips, o.half ? 0.255 : PLN ? 0.205 : 0.235, 0.03, -0.02);
    // How it hangs as he stands, how it is turned, and how it is turned when he is down (layScabbard): beside a cape, and not through it;
    // and clear of a robe, which is wide at the foot and has his thighs under it.
    const at = (scabbard.userData = o.cape
      ? { hang: -1.02, turn: -0.42, out: -0.42 }
      : { hang: -0.72, turn: o.robe && !o.half ? -0.16 : 0.06, out: o.half ? -0.5 : -0.2 });
    scabbard.rotation.set(at.hang, at.turn, 0);
  }
  // (his hands each on a joint of its own, for one who has another in place of it for a while: `jointedHand`)
  if (o.fists && !o.only) for (const s of ['L', 'R']) H['fist' + s] = joint(J['ha' + s], 0, 0, 0);
  // (`rests`: his right hand made twice over, shut round his sword's grip and hanging open, one of them always as good as gone: `rest` below.
  // Owner, 2 Jan 2027: the sergeant's "is still shaped like hes holding a sword even when hes not")
  if (o.rests && !o.only) {
    H.fistR ||= joint(J.haR, 0, 0, 0);
    H.restR = joint(J.haR, 0, 0, 0);
    H.restR.scale.setScalar(0.001);
  }
  const kit = { mk, M, also, joint, J, H, neck, chest, mSkin, mHair, mEye, hairOf, glass: mGl };
  if (o.only === 'hand') {
    // one hand of his with fingers that move, and nothing else of him (`jointedHand`, below)
    const at = new T.Group(),
      k = wardrobe(o, kit),
      hand = fingersOf(kit, at, k.skin, PLN || o.helm === 'wrap' ? null : k.glove),
      { meshes, skel } = joinFigure({
        root: at,
        bones: hand.bones,
        held: {},
        parts,
        pal,
        rim: o.rim == null ? 0x1c2a55 : o.rim,
      });
    return { ...hand, root: at, meshes, skel, size: build?.hand || 1 };
  }

  // ---- what he wears
  let half = null,
    face = null,
    worn = null;
  if (o.half) {
    // the caravan's first Veiled, who is seen without his veil: a head and a body of his own (halfface.js)
    const mU = M(o.under),
      mD = M(o.dark);
    mk(rbox(0.33, 0.18, 0.22, 0.06), mU, hips, 0, -0.03, 0);
    for (const k of ['knL', 'knR']) mk(limb(0.05, 0.056, 0.25), mD, J[k], 0, -0.13, 0); // (from well below the knee: its top came out through his robe in a lunge)
    half = halfHead(J, o, mats, light);
    blade.push(halfBody(J, w, o, mats, edge, half));
    hang(wardrobe(o, kit), scabbard);
  } else if (!o.bed) {
    worn = dress(wardrobe(o, kit));
    hang(worn, scabbard);
    carry(worn, { w, len, mEdge, glassy });
  } // (`o.bed`: he is asleep under a blanket, and nobody sees what he has on)

  // ---- his head
  const helmed = !half && o.helm !== 'open' && o.helm !== 'none' && o.helm !== 'wrap',
    mT = M(o.trim, { shine: PLN ? 0 : 0.55 }),
    mD = M(o.dark || 0x24252d);
  let hat = 0; // (where what he has on his head begins, in the list of his parts)
  if (half) {
    /* he has it already */
  } else if (o.helm === 'open' || o.helm === 'none') {
    const its = {
      ...kit,
      mA: M(o.armor, { map: PLN ? 'weave' : 'steel', shine: PLN ? 0 : 0.55 }),
      mT,
      mD,
    };
    face = headOf(o, its);
    hat = parts.length;
    if (o.bed) bedOf(o, its, face.H, hips);
    else headwear(o, its, face);
  } else if (helmed) closedHelm(worn, { mEye });
  else {
    face = headOf(o, kit);
    wrappedHead(worn, face);
  }
  // o.crust (1..4): glass grown over a Veiled's sword arm, a tier for each life in his blade (docs/story.md, the rules of glass).
  // Each tier is a mesh of its own (crust[i].mesh), so a life spent breaks the outermost off him (Enemy.spend) with no rebuild; `at` is
  // where its pieces grow, for the glass that flies.
  const crust = [];
  for (let i = 0; i < Math.min(4, o.crust || 0); i++) {
    const own = { set: 'crust' + i, raw: crustMat(o.half) },
      at = [];
    for (const [j, x, y, z, h, dx, dy, dz, w] of CRUST[i]) {
      const k = (!o.half && CLOSER[j]) || 1,
        m = mk(xtalG(), {}, J[j], x * k, y, z * k, own);
      m.quaternion.setFromUnitVectors(UPV, tv.set(dx, dy, dz).normalize());
      m.scale.set(h * w * 1.45, h * 0.85, h * w * 1.45);
      m.rotateY(x * 40 + y * 17);
      at.push([J[j], m.position]);
    } // (chunky, so it reads as glass grown over him, not spines)
    if (!i) {
      const sh = mk(shellG(), {}, J.haR, -0.003, -0.058, 0.006, own);
      sh.scale.set(0.044, 0.06, 0.06);
      at.push([J.haR, sh.position]);
    } // the hand in a casing of it
    crust.push({ mesh: null, at });
  }
  // ---- his cape, on a short chain of joints that swings as he moves (Char.animate)
  const cape = o.cape && worn ? capeOf(worn, joint) : null;

  // ---- joined
  const reach = o.weapon === 'glaive' ? len + 0.7 : 0.13 + len + 0.1,
    wBase = joint(w, 0, 0, o.weapon === 'glaive' ? len - 0.3 : 0.2),
    wTip = joint(w, 0, 0, reach),
    between_ = [];
  root.traverse((b) => b.isBetween && between_.push(b));
  if (o.only) {
    if (o.only === 'boots') {
      hat = parts.length;
      bootsOff(hips, o, kit, [
        [-0.075, 0.066, 0, -0.1, 0.03],
        [0.085, 0.066, 0.03, 0.26, 0.02],
      ]);
    }
    const on = { helm: neck, shield: J.shield }[o.only] || w,
      kept =
        {
          hat: () => parts.slice(hat).filter((p) => !p.mat.bones), // (and not the mail that lies on his shoulders)
          boots: () => parts.slice(hat),
          blade: () => parts.filter((p) => p.on === on && p.mat.slot === mEdge.slot),
        }[o.only] || (() => parts.filter((p) => p.on === on));
    parts.splice(0, Infinity, ...kept()); // (bakeGear: that and nothing else of him)
  }
  const joined = joinFigure({
      root,
      bones: [
        ...JN.map((n) => J[n]),
        scabbard,
        ...(cape || []),
        ...(face ? [face.lids, ...face.eyes, ...(face.moves || [])] : []),
        ...between_,
        H.strap,
        H.grip,
        H.fistL,
        H.fistR,
        H.restR,
      ].filter(Boolean),
      held: { sword: w, shield: J.shield },
      parts,
      pal,
      rim: o.rim == null ? 0x1c2a55 : o.rim,
      lit: { sword: mEdge.slot, shield: worn?.shield?.slot },
      build,
      stiff: [scabbard],
    }),
    { meshes } = joined,
    tall = 1 + (build?.tall || 0) / LEG, // (how many times as long as the usual his legs are)
    hipY = hips.position.y,
    breast = joint(chest, 0, J.shL.position.y - high, 0);
  if (build && build.skull !== 1) neck.scale.setScalar(build.skull);
  for (const m of Object.values(meshes)) if (m.material.emissive) mats.push(m.material);
  crust.forEach((c, i) => {
    c.mesh = meshes['crust' + i];
  });
  if (meshes.blade) {
    meshes.blade.castShadow = false; // (glass)
    blade.push(meshes.blade);
  }
  const tone = (m) => m && slotColor(pal, m.slot),
    glow = (m) => m?.material.glow && slotColor(m.material.glow, 0); // (of the blade alone, or the face of the shield)
  return {
    root,
    J,
    // where a script hangs what lies against his chest: his chest's joint is nearer his shoulders the longer his legs are (build.js), and
    // this is as far under them as it was made to be
    breast,
    tall,
    // Where his hips are, as a pose has it: made for legs of the usual length, and his are `tall` times as long. So his feet are on the
    // ground in any pose, and a knee or a hip that rests on it does.
    stand: (x, y, z) => hips.position.set(x * tall, hipY + y * tall, z * tall),
    mats,
    shieldMat: meshes.shield ? { emissive: glow(meshes.shield) } : null,
    wBase,
    wTip,
    bladeMat: edge || { color: tone(mEdge), emissive: glow(meshes.sword) || new T.Color() },
    blade,
    crust,
    cape,
    scabbard,
    eye: light || { color: tone(mEye) },
    hair: tone(mHair), // (a colour that can be changed: one casualty after another on the same litter, stretchers.js)
    half,
    face,
    colours: [slots, over], // (how many he has, and how many more he would have had: for the test)
    skel: {
      dispose() {
        joined.skel.dispose();
        half?.skel.dispose();
      },
    },
    unveil: half?.unveil,
    update: half?.update,
    fists: { L: H.fistL, R: H.fistR },
    // his right hand open (true) or shut; nothing while he has one whose fingers move in place of it
    rest:
      H.restR &&
      function (open) {
        if (this.lent) return;
        this.resting = open;
        H.restR.scale.setScalar(open ? 1 : 0.001);
        H.fistR.scale.setScalar(open ? 0.001 : 1);
      },
    lent: false,
    resting: false,
    armed: { L: o.shield != null, R: o.weapon !== 'none' }, // (what he was made with in his hands: talk.js)
    strap: H.strap,
    grip: H.grip, // (what his shield hand is shut on: gone from it while there is something else in that fist, `inFist` in helpers.js)
    // his shield off his arm, and what held it there
    unshield() {
      J.shield.visible = false;
      for (const j of [H.strap, H.grip]) j?.scale.setScalar(0.001);
    },
  };
}
