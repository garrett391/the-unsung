import * as T from 'three';
import { PI, clamp, lerp, sstep } from '../core/util.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { plateTex, mailTex, clothTex, tunicTex, skirtTex, wrapTex } from '../gfx/materials.js';
import { coatOf, SHIELDS, slotColor, SLOTS, TABARD } from '../gfx/figure.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { halfBody, halfHead } from './halfface.js';
import { CHEST, ELBOW, SPINE } from './wraps.js';
import { joinFigure, setStill } from './join.js';

// Procedural armored humanoid. Faces +Z; the sword hand is at -X.
// Joints are plain groups so the animation system only writes rotations.
export const HIP = 0.9;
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
// three.js's own shapes, each made once for the numbers it is asked for, and rougher with half as many sides
const fewer = (n, least) => Math.max(least, Math.ceil(n / 2)),
  box = (w, h, d) => memo(`B${w},${h},${d}`, () => new T.BoxGeometry(w, h, d)),
  cyl = (rt, rb, h, seg = 32, rows = 1, open = false, from = 0, arc = PI * 2) =>
    memo(
      `C${rt},${rb},${h},${seg},${rows},${open},${from},${arc}`,
      () => new T.CylinderGeometry(rt, rb, h, seg, rows, open, from, arc),
      () => new T.CylinderGeometry(rt, rb, h, fewer(seg, 4), 1, open, from, arc),
    ),
  cone = (r, h, seg) => memo(`V${r},${h},${seg}`, () => new T.ConeGeometry(r, h, seg)),
  sph = (r, seg, rows, from = 0, arc = PI * 2, top = 0, down = PI) =>
    memo(
      `D${r},${seg},${rows},${from},${arc},${top},${down}`,
      () => new T.SphereGeometry(r, seg, rows, from, arc, top, down),
      () => new T.SphereGeometry(r, fewer(seg, 8), fewer(rows, 4), from, arc, top, down),
    ),
  ring = (r, t, sides, seg, arc = PI * 2) =>
    memo(
      `O${r},${t},${sides},${seg},${arc}`,
      () => new T.TorusGeometry(r, t, sides, seg, arc),
      () => new T.TorusGeometry(r, t, fewer(sides, 3), fewer(seg, 6), arc),
    ),
  sheet = (w, h) => memo(`F${w},${h}`, () => new T.PlaneGeometry(w, h)),
  // (and one cut to a point at the foot, as the tabard's skirt is)
  pennon = (w, h) =>
    memo(`N${w},${h}`, () => {
      const g = new T.PlaneGeometry(w, h, 2, 1),
        p = g.attributes.position,
        uv = g.attributes.uv;
      for (const i of [3, 5]) {
        p.setY(i, h * -0.22);
        uv.setY(i, 0.28);
      }
      return g;
    });
// A box with its edges and corners rounded off: hands, feet, plates. `r` defaults to a third of the thinnest side.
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
// A flat plate with rounded corners and a soft edge (tassets, cheek plates, wings), centred.
const slab = (w, h, t, cr) => {
  const cut = (soft, turn) => {
    const sp = new T.Shape(),
      x = w / 2,
      y = h / 2,
      c = Math.min(cr == null ? Math.min(w, h) * 0.3 : cr, x, y);
    sp.moveTo(-x + c, -y);
    sp.lineTo(x - c, -y);
    sp.quadraticCurveTo(x, -y, x, -y + c);
    sp.lineTo(x, y - c);
    sp.quadraticCurveTo(x, y, x - c, y);
    sp.lineTo(-x + c, y);
    sp.quadraticCurveTo(-x, y, -x, y - c);
    sp.lineTo(-x, -y + c);
    sp.quadraticCurveTo(-x, -y, -x + c, -y);
    const b = Math.min(t * 0.3, 0.008),
      g = new T.ExtrudeGeometry(sp, {
        depth: t - 2 * b,
        bevelEnabled: true,
        bevelThickness: b,
        bevelSize: b,
        bevelSegments: soft,
        curveSegments: turn,
      });
    g.translate(0, 0, -t / 2 + b);
    return g;
  };
  return memo(
    `p${w},${h},${t},${cr}`,
    () => cut(2, 5),
    () => cut(1, 2),
  );
};
// Hanging cloth: a panel bowed across its width (edges curling toward the body), wider at the
// foot than the head, hung from its top edge. Smooth normals, so it shades as one soft sheet.
const drape = (w0, w1, h, bow) => {
  const hang = (across, down) => {
    const g = new T.PlaneGeometry(1, h, across, down),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2,
        v = 0.5 - p.getY(i) / h;
      p.setXYZ(i, p.getX(i) * (w0 + (w1 - w0) * v), p.getY(i) - h / 2, bow * u * u * (0.6 + 0.4 * v));
    }
    g.computeVertexNormals();
    return g;
  };
  return memo(
    `d${w0},${w1},${h},${bow}`,
    () => hang(8, 3),
    () => hang(4, 1),
  );
};
// A sword blade: diamond in section, tapering, with the point built in. Flat-shaded, as steel is.
function bladeGeo(len, w, t, tip, skew = 0) {
  // skew: the point off to one edge (a snapped blade's slanted break)
  const w1 = w * 0.7,
    t1 = t * 0.75,
    P = [
      [0, w / 2, 0],
      [t / 2, 0, 0],
      [0, -w / 2, 0],
      [-t / 2, 0, 0],
      [0, w1 / 2, len],
      [t1 / 2, 0, len],
      [0, -w1 / 2, len],
      [-t1 / 2, 0, len],
      [0, skew, len + tip],
    ],
    pos = [];
  const tri = (a, b, c) => {
    // wind each face outward from the blade's axis
    const A = new T.Vector3(...P[a]),
      B = new T.Vector3(...P[b]),
      C = new T.Vector3(...P[c]),
      n = B.clone().sub(A).cross(C.clone().sub(A)),
      m = A.clone()
        .add(B)
        .add(C)
        .multiplyScalar(1 / 3);
    m.z = 0;
    for (const q of n.dot(m) >= 0 ? [A, B, C] : [A, C, B]) pos.push(q.x, q.y, q.z);
  };
  for (let k = 0; k < 4; k++) {
    const a = k,
      b = (k + 1) % 4;
    tri(a, b, 4 + b);
    tri(a, 4 + b, 4 + a);
    tri(4 + a, 4 + b, 8);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
}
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
const ball = (r) =>
  memo(
    's' + r,
    () => new T.SphereGeometry(r, 16, 12),
    () => (r < 0.03 ? new T.SphereGeometry(r, 6, 4) : new T.SphereGeometry(r, 10, 7)),
  );
// The skirt of a tunic: it flares from the belt in soft pleats that deepen toward an uneven hem (a smooth cone read as a toy's).
const pleats = (r0, r1, len, n) => {
  const hang = (seg, rows) => {
    const g = new T.CylinderGeometry(1, 1, 1, seg, rows, true),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getX(i), p.getZ(i)),
        v = 0.5 - p.getY(i),
        f = Math.pow(v, 1.3),
        r =
          (r0 + (r1 - r0) * Math.sin((v * PI) / 2)) *
          (1 + 0.08 * f * Math.cos(a * n) + 0.035 * f * Math.sin(a * 3 + 1));
      p.setXYZ(
        i,
        Math.sin(a) * r,
        0.06 - v * len * (v > 0.99 ? 1 + 0.07 * Math.sin(a * 2 + 0.6) + 0.04 * Math.cos(a * n) : 1),
        Math.cos(a) * r,
      );
    }
    g.computeVertexNormals();
    return g;
  };
  return memo(
    `k${r0},${r1},${len},${n}`,
    () => hang(48, 6),
    () => hang(n * 3, 3),
  );
};
const ballS = (r) =>
  memo(
    'S' + r,
    () => new T.SphereGeometry(r, 28, 20),
    () => new T.SphereGeometry(r, 14, 10),
  ); // skin: enough segments that the toon bands don't follow the facets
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
let XM = null;
const crustMat = () => (XM ||= new T.MeshBasicMaterial({ vertexColors: true }));
const UPV = new T.Vector3(0, 1, 0),
  tv = new T.Vector3();
// Where the glass grows, tier by tier, on the sword arm (the right: -x is outward, +z the front, limbs hang down -y from each joint):
// 1 the hand, 2 the forearm, 3 the elbow and upper arm, 4 the shoulder and up the side of the neck to the jaw. Each row:
// joint, x, y, z, height, the way it points (dx, dy, dz), width.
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
// Cloth turned on a profile and then creased: `fold(a, v)` swells or draws in the radius at angle `a` round the body (0 is the
// front) and `v` along the profile (0 at its first point). The seam is at the back, so the front is the middle of the texture.
const folded = (k, pts, fold, seg = 36, n = 14) => {
  const turn = (seg, n) => {
    const g = new T.LatheGeometry(new T.SplineCurve(pts.map(([a, b]) => new T.Vector2(a, b))).getPoints(n), seg, PI),
      p = g.attributes.position,
      uv = g.attributes.uv,
      nm = g.attributes.normal,
      rows = n + 1;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        f = 1 + fold(Math.atan2(x, z), uv.getY(i));
      p.setX(i, x * f);
      p.setZ(i, z * f);
    }
    if (pts[0][1] > pts[pts.length - 1][1]) {
      const ix = g.index.array;
      for (let i = 0; i < ix.length; i += 3) {
        const t = ix[i + 1];
        ix[i + 1] = ix[i + 2];
        ix[i + 2] = t;
      }
    } // a profile drawn from the top down is turned inside out: face it outward again (the sleeves were, and under a one-sided cloth the near side of the upper arm was not drawn at all)
    g.computeVertexNormals();
    for (let j = 0; j < rows; j++) {
      const a = j,
        b = seg * rows + j,
        x = nm.getX(a) + nm.getX(b),
        y = nm.getY(a) + nm.getY(b),
        z = nm.getZ(a) + nm.getZ(b),
        l = Math.hypot(x, y, z) || 1;
      nm.setXYZ(a, x / l, y / l, z / l);
      nm.setXYZ(b, x / l, y / l, z / l);
    } // no crease down the seam
    return g;
  };
  return memo(
    k,
    () => turn(seg, n),
    () => turn(Math.round(seg * 0.67), Math.round(n * 0.4)),
  );
};
const GATHER = (a) => 0.022 * Math.cos(a * 6 + 0.6) + 0.009 * Math.cos(a * 3 + 1),
  sat = (x) => Math.max(0, Math.min(1, x)); // how a tunic bunches at the bottom of the ribs
const turned = (k, pts, n = 10) => {
  const turn = (n, seg) =>
    new T.LatheGeometry(new T.SplineCurve(pts.map(([a, b]) => new T.Vector2(a, b))).getPoints(n), seg);
  return memo(
    k,
    () => turn(n, SEG),
    () => turn(fewer(n, 4), SEG / 2),
  );
};
const band = (r, t) => ring(r, t, 6, SEG); // one turn of a wrapping

// A scabbard stands off the hip it hangs from. It goes on hanging as he stoops, its tip no lower than the ground (it stuck out level
// behind him), and lies down along the leg as he does (it stood up out of the backs of the dead). `tip`: how far his hips are tipped
// over, forward or back.
export function layScabbard(rig, tip) {
  const s = rig.scabbard;
  if (!s) return;
  const lie = sstep(clamp((1 - Math.cos(tip) - 0.25) / 0.5, 0, 1)),
    stoop = sstep(clamp((tip - 0.3) / 0.35, 0, 1)) * (1 - sstep(clamp((tip - 1.6) / 0.4, 0, 1))),
    hang = Math.asin(clamp((rig.J.hips.position.y - 0.05) / 0.64, 0, 0.58));
  s.rotation.x = lerp(lerp(-0.62, -PI / 2 - 0.3 * Math.sin(tip), lie), -hang - tip, stoop);
  s.rotation.y = lerp(0.1, s.userData.out ?? -0.2, Math.max(lie, stoop));
}

// A figure that will never move again (the dead in the halls): built, set in `pose`, and every point of it put where it lies.
export function bakeFigure(look, pose, scale = 1) {
  const rig = buildHumanoid(look),
    J = rig.J,
    out = new T.Group();
  for (let i = 0; i < NJ; i++) J[JN[i]].rotation.set(pose[i * 3], pose[i * 3 + 1], pose[i * 3 + 2]);
  J.hips.position.set(pose[NJ * 3], HIP + pose[NJ * 3 + 1], pose[NJ * 3 + 2]);
  layScabbard(rig, pose[0]);
  const at = new T.Group();
  at.add(rig.root);
  rig.root.scale.setScalar(scale);
  for (const mesh of setStill(at)) {
    mesh.castShadow = !!mesh.material.isMeshToonMaterial;
    mesh.receiveShadow = true;
    out.add(mesh);
  }
  rig.skel.dispose();
  return out;
}

// Glass a figure wears or carries: its own colour whatever the light, and just bright enough to bloom.
const GLASS = new T.Color(0.3, 0.82, 0.74);
export function buildHumanoid(o) {
  const mats = [],
    pal = new Float32Array(SLOTS * 4),
    parts = [];
  let slots = 0;
  // A colour of his: a slot of his palette, and how the shapes in it are drawn: `map` the painting on them, `side` whether both their
  // sides are seen, `shine` how far they catch the light, `flat` whether they are their own colour whatever the light.
  const M = (c, { map, side, shine = 0, flat } = {}) => {
    const slot = slots++;
    if (slot >= SLOTS) throw new Error('a figure of too many colours');
    new T.Color(c).toArray(pal, slot * 4);
    pal[slot * 4 + 3] = flat ? -1 : shine;
    return { slot, two: side === T.DoubleSide, coat: coatOf(map) };
  };
  const also = (m, { map, side } = {}) => ({ ...m, two: side === T.DoubleSide, coat: coatOf(map) }); // (a colour he has already, worn another way)
  // A piece of him, `x`, `y`, `z` from the joint it hangs on. What it returns is only its place, to be turned and stretched: the pieces
  // are joined at the end (join.js). `own`: the mesh of its own it goes in (`set`), and that mesh's material (`raw`).
  const mk = (geo, mat, parent, x = 0, y = 0, z = 0, own) => {
    const m = new T.Object3D();
    m.position.set(x, y, z);
    parts.push({ geo, o: m, on: parent, mat, ...own });
    return m;
  };
  const plate = o.plain ? clothTex : plateTex,
    mail = o.plain ? clothTex : mailTex; // o.plain: quilted cloth and leather, not plate over mail
  const SH = o.plain ? 0 : 0.55; // plate, trim and steel catch the light; cloth and leather don't
  const mA = M(o.armor, { map: o.plain ? tunicTex : plate, shine: SH }),
    mT = M(o.trim, { shine: SH }),
    mU = M(o.under, { map: mail }),
    mUF = also(mU, { map: mail, side: T.DoubleSide }),
    mD = M(o.dark || 0x24252d),
    mS = M(o.steel || 0xdfe3ea, { shine: 0.9 });
  const mEye = M(o.eye || 0x08080c, { flat: true });
  const PLN = !!o.plain,
    bare = PLN || o.helm === 'open' || o.helm === 'none' || o.helm === 'wrap',
    mSkin = bare ? M(o.skin || 0xd9a77e) : null,
    mHair = bare ? M(o.hair || 0x7a5228) : null;
  // The Usurper's glass (crown, growths, blade). What he strikes with has a colour of its own, because blood tints it.
  const glassy = o.glass || o.edge === 'glass', // (edge: 'glass' is the blade alone: the Veiled)
    mGl = o.glass ? M(GLASS, { flat: true }) : null,
    mEdge = glassy && !o.weapon ? M(GLASS, { flat: true }) : M(o.steel || 0xdfe3ea, { shine: 0.9 });
  // (the caravan's first Veiled: his eyes and his blade are lit by materials of their own, halfface.js)
  const light = o.half && new T.MeshBasicMaterial({ color: o.eye || 0x08080c }),
    edge = o.half && new T.MeshBasicMaterial({ color: GLASS, vertexColors: true });
  const root = new T.Group(),
    J = {};
  const hips = (J.hips = joint(root, 0, HIP, 0));
  mk(rbox(0.33, 0.18, 0.22, 0.06), mU, hips, 0, -0.03, 0);
  const mF = also(mA, { side: T.DoubleSide, map: PLN ? skirtTex : plate }),
    mB = PLN ? also(mA, { map: clothTex, side: T.DoubleSide }) : mA; // (plain) mA carries the tunic's front, mF its skirt, mB the rest of it
  if (o.half) {
    /* his robe and sash are his own: halfBody, below */
  } else if (PLN && o.robe)
    mk(pleats(0.2, 0.33, 0.77, 11), mF, hips, 0, 0, 0).scale.z = 0.9; // a robe to the shins
  else if (PLN)
    mk(pleats(0.2, 0.275, 0.35, 9), mF, hips, 0, 0, 0).scale.z = 0.8; // the skirt of a tunic, pleated, to just above the knee
  else mk(cyl(0.215, 0.3, 0.27, SEG, 1, true), mF, hips, 0, -0.1, 0).scale.z = 0.8;
  if (o.half) {
    /* (so) */
  } else if (o.sash) {
    // a cloth sash wound twice round the waist, knotted on the left hip, its ends hanging
    const mSa = M(o.sash, { map: clothTex, side: T.DoubleSide });
    mk(cyl(0.217, 0.222, 0.075, SEG), mSa, hips, 0, 0.035, 0).scale.z = 0.8;
    const up = mk(cyl(0.212, 0.219, 0.06, SEG), mSa, hips, 0, 0.085, 0);
    up.scale.z = 0.8;
    up.rotation.z = 0.07;
    mk(ball(0.042), mSa, hips, 0.15, 0.05, 0.13).scale.set(1.1, 0.9, 0.75);
    mk(drape(0.07, 0.1, 0.3, 0.012), mSa, hips, 0.165, 0.03, 0.142).rotation.set(-0.1, 0.5, 0.07);
    mk(drape(0.06, 0.08, 0.21, 0.012), mSa, hips, 0.19, 0.03, 0.118).rotation.set(-0.06, 0.95, -0.05);
  } else {
    mk(cyl(PLN ? 0.212 : 0.225, PLN ? 0.212 : 0.225, PLN ? 0.045 : 0.06, SEG), mT, hips, 0, 0.05, 0).scale.z = 0.8;
    mk(PLN ? rbox(0.05, 0.05, 0.02, 0.008) : box(0.08, 0.08, 0.04), PLN ? mD : mT, hips, 0, 0.05, PLN ? 0.172 : 0.18);
  }
  if (!PLN)
    for (const sd of [-1, 1]) {
      mk(slab(0.16, 0.24, 0.035, 0.05), mA, hips, sd * 0.125, -0.2, 0.185).rotation.x = -0.2; // tassets, rounded at the corners
      mk(slab(0.13, 0.03, 0.04, 0.012), mT, hips, sd * 0.125, -0.27, 0.203).rotation.x = -0.2;
      mk(slab(0.16, 0.22, 0.035, 0.05), mA, hips, sd * 0.125, -0.2, -0.185).rotation.x = 0.2;
    }
  const spine = (J.spine = joint(hips, 0, SPINE, 0));
  if (o.half) {
    /* (so) */
  } else if (PLN)
    mk(
      folded(
        'waistP',
        [
          [0.2, -0.012],
          [0.215, 0.03],
          [0.204, 0.1],
          [0.19, 0.205],
        ],
        (a, v) => (1 - v) * 0.032 * Math.cos(a * 8 + 0.6) + v * GATHER(a),
      ),
      mB,
      spine,
      0,
      0,
      0,
    ).scale.z = 0.76; // the tunic bloused over the belt, in gathers
  else mk(cyl(0.2, 0.2, 0.2, SEG), mU, spine, 0, 0.1, 0).scale.z = 0.74;
  const chest = (J.chest = joint(spine, 0, CHEST - SPINE, 0));
  // breastplate: turned on a curve, so it swells over the ribs and draws in to the waist and collar
  if (o.half) {
    /* (so) */
  } else if (PLN)
    mk(
      folded(
        'chestP',
        [
          [0.188, 0],
          [0.194, 0.07],
          [0.22, 0.19],
          [0.236, 0.275],
          [0.214, 0.335],
          [0.15, 0.376],
        ],
        (a, v) => (1 - v) * (1 - v) * GATHER(a),
      ),
      mA,
      chest,
      0,
      0,
      0,
    ).scale.z = 0.78; // a man's chest under cloth, not a breastplate: narrower, with the shoulders set in
  else
    mk(
      memo(
        'chest',
        () =>
          new T.LatheGeometry(
            new T.SplineCurve(
              [
                [0.196, 0],
                [0.214, 0.06],
                [0.262, 0.17],
                [0.288, 0.27],
                [0.268, 0.335],
                [0.2, 0.372],
              ].map(([a, b]) => new T.Vector2(a, b)),
            ).getPoints(12),
            SEG,
          ),
      ),
      mA,
      chest,
      0,
      0,
      0,
    ).scale.set(o.fem ? 0.9 : 1, 1, 0.8);
  mk(
    cyl(PLN ? 0.085 : 0.12, PLN ? 0.165 : 0.21, PLN ? 0.06 : 0.07, SEG),
    PLN ? mB : mT,
    chest,
    0,
    PLN ? 0.38 : 0.385,
    0,
  ).scale.z = 0.85; // the yoke: sloping shoulders up to the collar
  if (!PLN) mk(cyl(0.212, 0.203, 0.045, SEG), mT, chest, 0, 0.03, 0).scale.z = 0.8; // waist band of the breastplate
  if (!o.tabard && !o.cape && !o.plain) mk(box(0.03, 0.27, 0.03), mT, chest, 0, 0.18, -0.2).rotation.x = -0.18; // backplate ridge
  // belt pouch, and a scabbard on the left hip for sword-bearers
  mk(rbox(0.1, 0.1, 0.06, 0.02), mD, hips, -0.17, -0.05, -0.19);
  mk(rbox(0.105, 0.035, 0.065, 0.012), mT, hips, -0.17, -0.005, -0.19);
  let scabbard = null;
  if (!o.weapon) {
    scabbard = joint(hips, 0.255, 0.0, -0.02);
    scabbard.rotation.set(-0.62, 0.1, 0); // (as he stands: see layScabbard)
    if (o.half) scabbard.userData.out = -0.5; // (clear of his robe, which is wide at the foot and has his thighs under it)
    mk(box(0.03, 0.075, 0.66), mD, scabbard, 0, 0, -0.3);
    mk(box(0.036, 0.085, 0.07), mT, scabbard, 0, 0, 0.0);
    mk(box(0.036, 0.085, 0.08), mT, scabbard, 0, 0, -0.6);
  }
  if (!o.tabard && !o.plain) {
    mk(box(0.1, 0.1, 0.03), mT, chest, 0, 0.22, 0.215).rotation.z = PI / 4;
    mk(box(0.028, 0.28, 0.03), mT, chest, 0, 0.17, 0.2).rotation.x = 0.18;
  }
  if (o.tabard) {
    // White tabard front and back, a leather belt with a brass buckle, and a strap across the chest.
    const mTop = M(0xffffff, { map: TABARD.top, side: T.DoubleSide }),
      mLow = also(mTop, { map: TABARD.low, side: T.DoubleSide }),
      mMid = also(mTop, { map: TABARD.mid, side: T.DoubleSide });
    const mLeather = M(0x6a4428),
      mBrass = M(0xd9b24a);
    for (const sd of [1, -1]) {
      const tp = mk(sheet(0.3, 0.4), mTop, chest, 0, 0.17, sd * 0.214);
      tp.rotation.set(-sd * 0.19, sd < 0 ? PI : 0, 0);
      const lw = mk(pennon(0.3, 0.46), mLow, hips, 0, -0.19, sd * 0.248);
      lw.rotation.set(sd * 0.14, sd < 0 ? PI : 0, 0);
      const md = mk(sheet(0.3, 0.26), mMid, spine, 0, 0.1, sd * 0.172);
      md.rotation.y = sd < 0 ? PI : 0;
    }
    const belt = mk(cyl(0.236, 0.236, 0.055, SEG), mLeather, hips, 0, 0.055, 0);
    belt.scale.z = 0.82;
    mk(box(0.075, 0.06, 0.02), mBrass, hips, 0, 0.055, 0.2);
    const strap = mk(box(0.045, 0.56, 0.02), mLeather, chest, 0.01, 0.17, 0.226);
    strap.rotation.set(-0.19, 0, 0.62);
    const back = mk(box(0.045, 0.56, 0.02), mLeather, chest, 0.01, 0.17, -0.226);
    back.rotation.set(0.19, 0, -0.62);
  }
  if (o.rank) {
    // a sergeant's sash: a broad cloth band over the left shoulder, crossing the strap, knotted on the right hip with its ends hanging
    const mR = M(o.rank, { map: clothTex, side: T.DoubleSide });
    const fr = mk(rbox(0.085, 0.62, 0.018, 0.008), mR, chest, -0.005, 0.16, 0.236);
    fr.rotation.set(-0.19, 0, -0.66);
    const bk = mk(rbox(0.085, 0.62, 0.018, 0.008), mR, chest, -0.005, 0.16, -0.236);
    bk.rotation.set(0.19, 0, 0.66);
    mk(ball(0.045), mR, hips, 0.2, 0.06, 0.13).scale.set(1.1, 0.9, 0.75);
    mk(drape(0.07, 0.09, 0.3, 0.012), mR, hips, 0.215, 0.03, 0.14).rotation.set(-0.1, 0.55, 0.08);
    mk(drape(0.06, 0.08, 0.24, 0.012), mR, hips, 0.235, 0.03, 0.11).rotation.set(-0.06, 0.95, -0.04);
  }
  if (o.scarf) {
    // a long scarf bunched round the neck and shoulders, one end down the chest and one thrown back over the shoulder
    const mSc = M(o.scarf, { map: clothTex, side: T.DoubleSide });
    const roll = mk(
      turned('scarf', [
        [0.08, 0.475],
        [0.135, 0.462],
        [0.182, 0.42],
        [0.192, 0.372],
        [0.17, 0.336],
        [0.12, 0.326],
      ]),
      mSc,
      chest,
      0,
      0,
      0.012,
    );
    roll.scale.z = 0.92;
    roll.rotation.x = 0.1;
    const fold = mk(band(0.128, 0.036), mSc, chest, 0.01, 0.438, 0.006);
    fold.rotation.set(PI / 2 + 0.22, 0.2, 0);
    fold.scale.set(1, 0.92, 1);
    mk(drape(0.1, 0.13, 0.27, 0.02), mSc, chest, -0.075, 0.37, 0.178).rotation.set(-0.16, 0, 0.07);
    mk(drape(0.11, 0.14, 0.31, 0.02), mSc, chest, 0.1, 0.4, -0.165).rotation.set(0.12, PI, 0.05);
  }
  if (o.strap) {
    // a satchel on a strap across the body, the bag on the left hip
    const mL = M(0x5a3c24);
    mk(rbox(0.042, 0.5, 0.014, 0.005), mL, chest, 0, 0.17, 0.176).rotation.set(-0.2, 0, 0.6);
    mk(rbox(0.042, 0.5, 0.014, 0.005), mL, chest, 0, 0.17, -0.172).rotation.set(0.2, 0, -0.6);
    mk(rbox(0.075, 0.17, 0.2, 0.03), mL, hips, 0.232, -0.09, 0.02);
    mk(rbox(0.082, 0.085, 0.206, 0.02), mD, hips, 0.233, -0.04, 0.02);
    mk(ball(0.012), mT, hips, 0.276, -0.075, 0.02);
  }
  if (o.rope) {
    // a climbing rope, coiled and worn over the left shoulder and under the right arm (a proposal for Wren: see docs/director-audit.md, item 6)
    const mR = M(o.rope === true ? 0xb89a62 : o.rope),
      c = joint(chest, 0, 0.08, 0);
    c.rotation.set(0, 0, -0.62);
    for (const [dx, r, t] of [
      [-0.024, 0.262, 0.026],
      [0.012, 0.27, 0.026],
      [0.046, 0.26, 0.024],
      [0.0, 0.278, 0.022],
    ]) {
      const m = mk(ring(r, t, 7, 26), mR, c, dx, 0, 0);
      m.rotation.y = PI / 2;
      m.scale.set(1, 1.28, 1);
    }
    mk(cyl(0.034, 0.034, 0.09, 8), M(0x5a3c24), c, 0.01, 0.345, 0).rotation.z = PI / 2;
  }
  if (o.quiver) {
    // javelins slung on the back in a leather case, their heads up over the right shoulder, and the sling across the chest
    const mL = M(0x5a3c24),
      mW = M(0x7a5634),
      q = joint(chest, 0.04, 0.16, -0.21);
    q.rotation.set(0.14, 0, -0.42);
    mk(cyl(0.07, 0.055, 0.46, 10), mL, q, 0, 0, 0);
    for (const [x, z] of [
      [-0.022, 0.012],
      [0.026, 0.016],
      [0.002, -0.026],
    ]) {
      mk(cyl(0.012, 0.012, 1.0, 5), mW, q, x, 0.36, z);
      mk(cone(0.024, 0.13, 4), mS, q, x, 0.92, z);
    }
    mk(rbox(0.04, 0.54, 0.014, 0.005), mL, chest, 0, 0.17, 0.176).rotation.set(-0.2, 0, -0.6);
  }
  if (o.mantle && !o.half) {
    // a short shoulder cape, closed at the throat: it hangs over the shoulders in folds
    const mMn = M(o.mantle, { map: clothTex, side: T.DoubleSide });
    mk(
      folded(
        'mantle',
        [
          [0.088, 0.418],
          [0.14, 0.404],
          [0.24, 0.372],
          [0.335, 0.31],
          [0.378, 0.2],
          [0.384, 0.12],
        ],
        (a, v) => v * v * (0.05 * Math.cos(a * 9 + 0.4) + 0.02 * Math.cos(a * 4)),
      ),
      mMn,
      chest,
      0,
      0,
      0,
    ).scale.z = 0.72;
    mk(band(0.092, 0.016), mMn, chest, 0, 0.416, 0).rotation.x = PI / 2;
    mk(ball(0.016), mT, chest, 0, 0.4, 0.108);
  }
  const mJ = o.jack ? M(o.jack, { map: plateTex }) : null,
    mJd = o.jack ? M(new T.Color(o.jack).multiplyScalar(0.6)) : null; // o.jack: a studded leather jack over the tunic, with shoulder caps, bracers and a sword belt across the chest
  if (mJ) {
    mk(
      turned(
        'jack',
        [
          [0.206, -0.01],
          [0.212, 0.07],
          [0.237, 0.19],
          [0.252, 0.275],
          [0.232, 0.335],
          [0.172, 0.368],
        ],
        12,
      ),
      mJ,
      chest,
      0,
      0,
      0,
    ).scale.z = 0.8;
    mk(cyl(0.21, 0.224, 0.215, SEG, 1, true), mJ, spine, 0, 0.1, 0).scale.z = 0.78;
    const hem = mk(band(0.224, 0.009), mJd, spine, 0, -0.005, 0);
    hem.rotation.x = PI / 2;
    hem.scale.y = 0.78;
    const col = mk(band(0.17, 0.012), mJd, chest, 0, 0.366, 0);
    col.rotation.x = PI / 2;
    col.scale.y = 0.8;
    for (const [y, z] of [
      [0.3, 0.19],
      [0.22, 0.197],
      [0.14, 0.184],
      [0.06, 0.17],
    ]) {
      mk(rbox(0.07, 0.016, 0.012, 0.005), mJd, chest, 0, y, z);
      mk(ball(0.009), mT, chest, 0.03, y, z + 0.006);
    } // closed down the front with straps
    mk(rbox(0.05, 0.4, 0.014, 0.005), mJd, chest, 0.01, 0.15, 0.203).rotation.set(-0.19, 0, -0.62);
    mk(rbox(0.05, 0.4, 0.014, 0.005), mJd, chest, 0.01, 0.15, -0.203).rotation.set(0.19, 0, 0.62); // the sword belt, over the right shoulder to the scabbard
    mk(rbox(0.04, 0.045, 0.014, 0.006), mT, chest, 0.04, 0.19, 0.214).rotation.set(-0.19, 0, -0.62);
  }
  // helm
  const neck = (J.neck = joint(chest, 0, 0.4, 0));
  if (o.half) {
    /* the turns of cloth round his neck are his own: halfHead, below */
  } else if (PLN)
    mk(cyl(0.075, 0.13, 0.05, SEG, 1, true), mF, neck, 0, -0.01, 0).scale.z = 0.92; // a soft collar
  else mk(cyl(o.helm === 'open' ? 0.105 : 0.158, 0.2, 0.075, SEG, 1, true), mUF, neck, 0, 0.0, 0).scale.z = 0.92; // mail collar
  let half = null;
  if (o.half)
    half = halfHead(J, o, mats, light); // the caravan's first Veiled, who is seen without his veil: a head of his own (halfface.js)
  else if (o.helm === 'open' || o.helm === 'none' || o.helm === 'wrap') {
    // A head with a face: skull, cheeks drawing in to a chin, nose, ears, eyes set under a brow, on a neck narrower than the jaw.
    // 'open' puts a brimmed helm with cheek plates on it, 'none' leaves it bare, 'wrap' winds a desert head-wrap round it that leaves only the eyes.
    // o.fem (owner, 14 Dec 2026: Wren read as a man): a woman's face: a slimmer neck, a narrower, shorter jaw and a small chin, a finer
    // nose, fuller lips, larger eyes and thin arched brows. Nothing else about the figure changes with it but the chest (below).
    const FM = !!o.fem;
    mk(cyl(FM ? 0.043 : 0.05, FM ? 0.054 : 0.062, 0.13, 20), mSkin, neck, 0, 0.03, -0.008);
    mk(ballS(0.112), mSkin, neck, 0, 0.172, 0).scale.set(FM ? 0.88 : 0.9, 1.05, 1.04);
    if (FM) mk(ballS(0.09), mSkin, neck, 0, 0.12, 0.022).scale.set(0.78, 0.9, 0.96);
    else mk(ballS(0.09), mSkin, neck, 0, 0.112, 0.024).scale.set(0.86, 0.95, 0.98);
    if (FM) mk(ballS(0.03), mSkin, neck, 0, 0.064, 0.066).scale.set(1.0, 0.78, 0.86);
    else mk(ballS(0.036), mSkin, neck, 0, 0.05, 0.07).scale.set(1.15, 0.8, 0.9);
    if (FM) {
      mk(rbox(0.021, 0.044, 0.026, 0.01), mSkin, neck, 0, 0.144, 0.114).rotation.x = -0.32;
      mk(ball(0.012), mSkin, neck, 0, 0.127, 0.123).scale.set(1.15, 0.85, 1);
    } else {
      mk(rbox(0.026, 0.052, 0.03, 0.011), mSkin, neck, 0, 0.142, 0.116).rotation.x = -0.3;
      mk(ball(0.015), mSkin, neck, 0, 0.123, 0.126).scale.set(1.2, 0.85, 1);
    }
    const mLip = M(
      FM
        ? new T.Color(o.skin || 0xd9a77e).multiplyScalar(0.7).lerp(new T.Color(0x7a3236), 0.28)
        : new T.Color(o.skin || 0xd9a77e).multiplyScalar(0.62),
    );
    if (FM) {
      mk(rbox(0.036, 0.011, 0.014, 0.005), mLip, neck, 0, 0.1, 0.1);
      mk(rbox(0.03, 0.01, 0.013, 0.005), mLip, neck, 0, 0.09, 0.098);
    } else mk(rbox(0.042, 0.009, 0.012, 0.004), mLip, neck, 0, 0.09, 0.105);
    for (const sd of [-1, 1]) {
      mk(ball(0.014), mEye, neck, sd * 0.04, 0.168, o.paint ? 0.1036 : 0.1).scale.set(
        o.paint ? 1.45 : FM ? 1.4 : 1.3,
        FM ? 0.85 : 0.72,
        0.6,
      ); // (painted: a little proud of the paint)
      if (FM) {
        const b = mk(rbox(0.046, 0.007, 0.016, 0.003), mHair, neck, sd * 0.042, 0.192, 0.1);
        b.rotation.z = -sd * 0.22;
      } else mk(rbox(0.05, 0.012, 0.02, 0.005), mHair, neck, sd * 0.041, 0.189, 0.102).rotation.z = -sd * 0.1;
      mk(ball(0.022), mSkin, neck, sd * 0.1, 0.153, -0.006).scale.set(0.45, FM ? 0.9 : 1, 0.7);
    }
    const mBd = typeof o.beard === 'number' && o.beard > 1 ? M(o.beard) : mHair; // a beard can be its own colour (greying)
    if (o.beard) {
      // a short full beard and moustache
      mk(ball(0.08), mBd, neck, 0, 0.055, 0.034).scale.set(0.98, 0.95, 0.98);
      mk(ball(0.05), mBd, neck, 0, 0.018, 0.07).scale.set(1.1, 0.9, 0.8);
      for (const sd of [-1, 1]) {
        mk(rbox(0.045, 0.02, 0.022, 0.008), mBd, neck, sd * 0.021, 0.104, 0.109).rotation.z = -sd * 0.28;
      }
    } else if (o.tache) {
      // a moustache alone, its ends drooping past the corners of the mouth
      const mTc = typeof o.tache === 'number' && o.tache > 1 ? M(o.tache) : mHair;
      for (const sd of [-1, 1]) {
        mk(rbox(0.04, 0.016, 0.02, 0.007), mTc, neck, sd * 0.02, 0.103, 0.11).rotation.z = -sd * 0.3;
        mk(rbox(0.012, 0.03, 0.014, 0.005), mTc, neck, sd * 0.039, 0.085, 0.102).rotation.z = sd * 0.15;
      }
    }
    if (o.locks && o.helm === 'open' && !o.kettle) {
      // hair showing under the helm: at the temples, in front of the ears, and at the nape below the neck guard
      for (const sd of [-1, 1]) {
        mk(ball(0.03), mHair, neck, sd * 0.093, 0.19, 0.045).scale.set(0.5, 1.0, 0.75);
        mk(ball(0.022), mHair, neck, sd * 0.098, 0.16, 0.03).scale.set(0.42, 1.1, 0.6);
      }
      mk(ball(0.06), mHair, neck, 0, 0.1, -0.1).scale.set(1.2, 0.7, 0.75);
      if (o.fem) {
        const fr = mk(ballS(0.07), mHair, neck, 0.018, 0.205, 0.072);
        fr.scale.set(1.3, 0.3, 0.55);
        fr.rotation.set(-0.3, 0, -0.22);
      } // her hair swept across the brow under the brim
    }
    if (o.braid) {
      // a long braid down the back, from the nape to the shoulder blades: plaits laid alternately, a tie, and a tuft
      const mBr = typeof o.braid === 'number' && o.braid > 1 ? M(o.braid) : mHair;
      const top = o.helm === 'none' ? [0, 0.15, -0.1] : [0, 0.1, -0.112];
      const pts = new T.CatmullRomCurve3([
        new T.Vector3(...top),
        new T.Vector3(0, 0.03, -0.16),
        new T.Vector3(0.004, -0.09, -0.235),
        new T.Vector3(0.008, -0.26, -0.262),
        new T.Vector3(0.012, -0.46, -0.25),
      ]);
      if (o.helm === 'none') mk(ball(0.06), mHair, neck, 0, 0.13, -0.085).scale.set(1.1, 0.85, 0.85); // the hair gathered at the back of the head
      const N = 15,
        P0 = new T.Vector3(),
        P1 = new T.Vector3();
      for (let i = 0; i < N; i++) {
        const u = i / N;
        pts.getPoint(u, P0);
        pts.getPoint(Math.min(1, u + 0.04), P1);
        const r = 0.036 - 0.014 * u,
          sd = i % 2 ? 1 : -1;
        const m = mk(ball(r), mBr, neck, P0.x + sd * r * 0.35, P0.y, P0.z);
        m.scale.set(1.15, 1.5, 0.8);
        m.rotation.z = sd * 0.5;
        m.rotation.x = Math.atan2(P1.z - P0.z, P0.y - P1.y) * 0.8;
      }
      pts.getPoint(1, P0);
      mk(band(0.016, 0.008), mD, neck, P0.x, P0.y + 0.012, P0.z).rotation.x = PI / 2;
      mk(ball(0.022), mBr, neck, P0.x, P0.y - 0.03, P0.z).scale.set(0.8, 1.5, 0.7);
    }
    if (o.paint) {
      // painted eyes (the Veiled): a dark band across them, skin-close, and wings of the same paint out over the cloth at the temples
      const mP = M(o.paint);
      mk(cyl(0.1145, 0.1145, 0.03, 24, 1, true, -1.15, 2.3), mP, neck, 0, 0.169, 0).scale.set(0.9, 1, 1.04);
      for (const sd of [-1, 1]) {
        const w = mk(cyl(0.134, 0.13, 0.026, 12, 1, true, sd > 0 ? 0.42 : -1.62, 1.2), mP, neck, 0, 0.176, -0.004);
        w.scale.set(0.98, 1, 1.12);
        w.rotation.z = sd * 0.1;
      }
    }
    if (o.helm === 'wrap') {
      // cloth wound over the crown with a roll at the brow, a veil over nose and mouth, a turn round the neck and a tail down the back
      const mW = M(o.wrap || 0xcfc2a2, { map: clothTex, side: T.DoubleSide });
      const top = mk(sph(0.128, SEG, 8, 0, PI * 2, 0, PI / 2), mW, neck, 0, 0.196, -0.004);
      top.scale.set(1, 0.9, 1.08);
      top.rotation.x = -0.12;
      mk(band(0.116, 0.027), mW, neck, 0, 0.203, 0.0).rotation.x = PI / 2 - 0.12;
      for (const [y, r, t, rz, ry] of [
        [0.236, 0.108, 0.03, 0.3, 0.4],
        [0.252, 0.092, 0.03, -0.28, -0.3],
        [0.222, 0.118, 0.022, -0.16, 0.9],
      ])
        mk(band(r, t), mW, neck, 0, y, -0.006).rotation.set(PI / 2 - 0.1, rz, ry); // further turns of the cloth, each laid across the last
      // the veil follows the face: over the nose, in under the chin, and out onto the collar (it was a straight tube)
      mk(
        turned(
          'veil',
          [
            [0.106, 0.16],
            [0.116, 0.125],
            [0.113, 0.08],
            [0.098, 0.04],
            [0.096, 0.012],
            [0.124, -0.02],
            [0.168, -0.046],
          ],
          12,
        ),
        mW,
        neck,
        0,
        0,
        0.012,
      ).scale.z = 1.27;
      mk(drape(0.18, 0.25, 0.34, 0.05), mW, neck, 0, 0.12, -0.132).rotation.set(0.12, PI, 0);
      if (o.veil) {
        // (the Veiled) a long veil of its own over that one, hung from under the eyes to the middle of the chest, and a longer tail behind
        const mV = M(o.veil, { map: clothTex, side: T.DoubleSide });
        const v = mk(drape(0.17, 0.28, 0.5, 0.1), mV, neck, 0, 0.158, 0.126);
        v.rotation.x = -0.28;
        v.scale.z = -1;
        mk(drape(0.22, 0.32, 0.62, 0.06), mV, neck, 0, 0.2, -0.14).rotation.set(0.16, PI, 0);
      }
    } else if (o.helm === 'none' && o.cloth) {
      // a head-cloth held by a cord: over the crown and down round the neck to the shoulders
      const mW = M(o.cloth, { map: clothTex, side: T.DoubleSide });
      const top = mk(sph(0.127, SEG, 8, 0, PI * 2, 0, PI / 2), mW, neck, 0, 0.19, -0.006);
      top.scale.set(1, 0.95, 1.08);
      top.rotation.x = -0.14;
      mk(cyl(0.129, 0.19, 0.27, SEG, 3, true, 1.0, PI * 2 - 2.0), mW, neck, 0, 0.07, -0.012).scale.z = 1.02;
      mk(cyl(0.128, 0.132, 0.05, SEG, 1, true), mW, neck, 0, 0.212, -0.004).rotation.x = -0.14;
      for (const y of [0.222, 0.238]) mk(band(0.127, 0.011), mD, neck, 0, y, -0.006).rotation.x = PI / 2 - 0.14;
    } else if (o.helm === 'none') {
      const cap = mk(sph(0.119, 16, 8, 0, PI * 2, 0, PI * 0.56), mHair, neck, 0, 0.178, -0.008);
      cap.scale.set(0.94, 1.05, 1.07);
      cap.rotation.x = o.fem ? -0.5 : -0.34; // hair: higher at the brow, down to the nape behind
      mk(ball(0.085), mHair, neck, 0, 0.128, -0.042).scale.set(1.02, 1, 0.8);
      if (o.fem) {
        // parted in the middle and drawn back over the ears, with a lock either side framing the face down to the jaw
        for (const sd of [-1, 1]) {
          const w = mk(ballS(0.07), mHair, neck, sd * 0.05, 0.226, 0.05);
          w.scale.set(0.95, 0.42, 0.9);
          w.rotation.set(-0.35, 0, -sd * 0.32);
          const lk = mk(ballS(0.04), mHair, neck, sd * 0.094, 0.15, 0.05);
          lk.scale.set(0.42, 1.6, 0.7);
          lk.rotation.z = sd * 0.12;
        }
      }
      if (o.hat) {
        // a soft felt cap: a band round the brow and a full crown pushed back and to one side
        const mHt = M(o.hat, { map: clothTex });
        const dome = mk(sph(0.126, SEG, 8, 0, PI * 2, 0, PI / 2), mHt, neck, 0, 0.2, -0.004);
        dome.scale.set(0.98, 0.7, 1.08);
        dome.rotation.x = -0.16;
        const crown = mk(ballS(0.135), mHt, neck, 0.012, 0.268, -0.03);
        crown.scale.set(1.08, 0.42, 1.16);
        crown.rotation.set(-0.22, 0, 0.14);
        mk(band(0.121, 0.017), mHt, neck, 0, 0.212, -0.004).rotation.x = PI / 2 - 0.16;
      }
      if (o.bandage) {
        const bd = mk(cyl(0.122, 0.122, 0.05, SEG), M(0xd8d0bc), neck, 0, 0.222, 0.004);
        bd.rotation.set(0.1, 0, 0.16);
      }
    } else if (o.kettle) {
      // an iron kettle hat over a padded coif: a turned bowl and a wide sloping brim with a rolled edge, rivets round the band, the coif's skirt on the shoulders
      const mI = M(o.kettle, { map: plateTex, shine: 0.5, side: T.DoubleSide }),
        mIt = M(new T.Color(o.kettle).multiplyScalar(0.7), { shine: 0.4 }),
        mCf = M(o.coif || o.under, { map: clothTex, side: T.DoubleSide });
      const cap = mk(sph(0.121, SEG, 8, 0, PI * 2, 0, PI * 0.56), mCf, neck, 0, 0.176, -0.006);
      cap.scale.set(0.96, 1.04, 1.08);
      cap.rotation.x = -0.3;
      mk(cyl(0.117, 0.124, 0.2, SEG, 2, true, 0.8, PI * 2 - 1.6), mCf, neck, 0, 0.1, -0.004).scale.z = 1.06; // down over the ears and round the jaw, open at the face
      mk(
        turned(
          'coifskirt',
          [
            [0.19, -0.04],
            [0.15, -0.012],
            [0.118, 0.012],
            [0.106, 0.04],
          ],
          6,
        ),
        mCf,
        neck,
        0,
        0,
        -0.004,
      ); // and out onto the shoulders
      const tie = mk(ring(0.1, 0.008, 5, 12, PI), mCf, neck, 0, 0.1, 0.012);
      tie.rotation.set(0.5, 0, PI);
      tie.scale.set(1, 0.72, 1); // tied under the chin
      const hat = joint(neck, 0, 0, -0.008);
      hat.rotation.set(-0.1, 0, 0.05); // worn pushed back a little, and not quite straight
      mk(
        turned(
          'kettle',
          [
            [0.25, 0.2],
            [0.215, 0.214],
            [0.172, 0.226],
            [0.15, 0.238],
            [0.146, 0.27],
            [0.126, 0.312],
            [0.076, 0.342],
            [0.003, 0.352],
          ],
          16,
        ),
        mI,
        hat,
        0,
        0,
        0,
      ).scale.z = 1.07;
      const rim = mk(band(0.25, 0.008), mIt, hat, 0, 0.2, 0);
      rim.rotation.x = PI / 2;
      rim.scale.y = 1.07;
      const bd = mk(cyl(0.15, 0.154, 0.026, SEG, 1, true), mIt, hat, 0, 0.243, 0);
      bd.scale.z = 1.07;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * PI * 2 + 0.3;
        mk(ball(0.008), mI, hat, Math.sin(a) * 0.154, 0.243, Math.cos(a) * 0.165);
      }
      const cb = mk(ring(0.146, 0.007, 4, 12, PI), mIt, hat, 0, 0.212, 0);
      cb.rotation.y = PI / 2;
      cb.scale.set(1.07, 0.97, 1); // a low ridge over the crown
    } else {
      const dome = mk(sph(0.168, SEG, 8, 0, PI * 2, 0, PI / 2), mA, neck, 0, 0.215, -0.01);
      dome.scale.y = 0.85;
      const brim = mk(cyl(0.2, 0.235, 0.025, SEG), mA, neck, 0, 0.215, 0.015);
      brim.rotation.x = 0.16;
      mk(cyl(0.172, 0.172, 0.03, SEG), mT, neck, 0, 0.235, -0.01);
      mk(box(0.02, 0.06, 0.24), mT, neck, 0, 0.36, -0.01);
      for (const sd of [-1, 1]) {
        const ck = mk(box(0.03, 0.15, 0.13), mA, neck, sd * 0.155, 0.12, 0.02);
        ck.rotation.z = sd * 0.12;
      }
      mk(box(0.26, 0.12, 0.05), mA, neck, 0, 0.13, -0.135);
    }
  } else {
    mk(cyl(0.15, 0.16, 0.24, SEG), mA, neck, 0, 0.135, 0);
    const dome = mk(sph(0.15, SEG, 8, 0, PI * 2, 0, PI / 2), mA, neck, 0, 0.255, 0);
    dome.scale.y = 0.75;
    mk(cyl(0.156, 0.156, 0.03, SEG), mT, neck, 0, 0.25, 0);
    mk(cyl(0.157, 0.157, 0.042, 10, 1, true, -0.95, 1.9), mEye, neck, 0, 0.165, 0);
    mk(box(0.036, 0.19, 0.03), mT, neck, 0, 0.11, 0.15);
    mk(box(0.22, 0.09, 0.04), mA, neck, 0, 0.03, -0.125);
    // a comb over the crown, a brow plate above the slit and breaths cut in the cheeks
    const comb = mk(ring(0.152, 0.013, 4, 10, PI), mT, neck, 0, 0.255, 0);
    comb.rotation.y = PI / 2;
    comb.scale.y = 0.78;
    mk(cyl(0.168, 0.162, 0.03, 10, 1, true, -1.05, 2.1), mF, neck, 0, 0.2, 0);
    for (const sd of [-1, 1])
      for (let k = 0; k < 2; k++)
        mk(box(0.012, 0.05, 0.014), mD, neck, sd * (0.075 + k * 0.035), 0.075, 0.14 - k * 0.022);
  }
  if (o.plume && o.helm === 'open') {
    // a tall feathered crest rising from the crown and sweeping back
    const mP = M(o.plume);
    mk(cyl(0.03, 0.04, 0.08, 8), mT, neck, 0, 0.39, -0.03);
    const tuft = (y, z, rx, w, h) => {
      const m = mk(ball(1), mP, neck, 0, y, z);
      m.scale.set(w, h, 0.07);
      m.rotation.x = rx;
    };
    tuft(0.47, 0.0, -0.3, 0.085, 0.1);
    tuft(0.5, -0.1, -0.8, 0.1, 0.12);
    tuft(0.46, -0.21, -1.2, 0.09, 0.11);
    tuft(0.39, -0.29, -1.5, 0.07, 0.09);
  } else if (o.plume) {
    const mP = M(o.plume);
    // a horsehair crest: one swept shape that rises off the brow, arcs over the crown and falls behind in a tail
    mk(
      memo('crest', () => {
        const sp = new T.Shape();
        sp.moveTo(0.13, 0.3);
        sp.quadraticCurveTo(0.16, 0.42, 0.06, 0.46);
        sp.quadraticCurveTo(-0.1, 0.52, -0.24, 0.4);
        sp.quadraticCurveTo(-0.37, 0.27, -0.33, 0.02);
        sp.quadraticCurveTo(-0.27, 0.14, -0.21, 0.22);
        sp.quadraticCurveTo(-0.15, 0.3, -0.06, 0.34);
        sp.quadraticCurveTo(0.04, 0.36, 0.13, 0.3);
        const cut = (soft, turn) => {
          const g = new T.ExtrudeGeometry(sp, {
            depth: 0.03,
            bevelEnabled: true,
            bevelThickness: 0.022,
            bevelSize: 0.014,
            bevelSegments: soft,
            curveSegments: turn,
          });
          g.translate(0, 0, -0.015);
          return g.rotateY(-PI / 2);
        };
        const g = cut(3, 10);
        g.userData.rough = cut(1, 4);
        return g;
      }),
      mP,
      neck,
      0,
      0,
      0,
    );
  }
  if (o.rank && o.helm === 'open') {
    // and his crest: horsehair set across the helm from ear to ear, so he can be found in a line of crests that run front to back
    const mR = M(o.rank, { map: clothTex });
    mk(rbox(0.26, 0.03, 0.045, 0.012), mT, neck, 0, 0.345, -0.012);
    mk(
      memo('xcrest', () => {
        const sp = new T.Shape();
        sp.moveTo(-0.12, 0.335);
        sp.quadraticCurveTo(-0.195, 0.36, -0.185, 0.425);
        sp.quadraticCurveTo(-0.12, 0.5, 0, 0.505);
        sp.quadraticCurveTo(0.12, 0.5, 0.185, 0.425);
        sp.quadraticCurveTo(0.195, 0.36, 0.12, 0.335);
        sp.quadraticCurveTo(0, 0.35, -0.12, 0.335);
        const cut = (soft, turn) =>
          new T.ExtrudeGeometry(sp, {
            depth: 0.035,
            bevelEnabled: true,
            bevelThickness: 0.02,
            bevelSize: 0.012,
            bevelSegments: soft,
            curveSegments: turn,
          }).translate(0, 0, -0.0175);
        const g = cut(3, 10);
        g.userData.rough = cut(1, 4);
        return g;
      }),
      mR,
      neck,
      0,
      0,
      -0.012,
    );
  }
  if (o.horns) for (const s of [-1, 1]) mk(cone(0.045, 0.26, 8), mT, neck, s * 0.2, 0.3, 0).rotation.z = -s * 1.0;
  if (o.crown === 'glass') {
    // a ring of glass shards on an iron band, some broken short
    mk(cyl(0.164, 0.164, 0.045, SEG), mT, neck, 0, 0.3, 0);
    [0.3, 0.1, 0.22, 0.16, 0.06, 0.2, 0.26, 0.12, 0.34].forEach((h, i, hs) => {
      const a = (i / hs.length) * PI * 2 - 0.35,
        m = mk(cone(0.024, h * 1.15, 4), mGl, neck, Math.sin(a) * 0.155, 0.31 + h / 2, Math.cos(a) * 0.155);
      m.rotation.set(Math.cos(a) * 0.07, 0, -Math.sin(a) * 0.07);
    });
  } else if (o.crown)
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.5;
      mk(cone(0.03, 0.16 + (i === 2 ? 0.08 : 0), 6), mT, neck, Math.sin(a) * 0.15, 0.36, Math.cos(a) * 0.15);
    }
  // o.legs thickens the leg armor and o.pads scales the pauldrons: proportions that put the
  // visual weight lower on the body.
  const LG = o.legs || 1,
    PD = o.pads || 1,
    mWr = PLN && o.wraps ? M(o.wraps, { map: wrapTex }) : null,
    mWd = mWr ? M(new T.Color(o.wraps).multiplyScalar(0.66)) : null; // o.wraps: forearms and shins bound in cloth strips
  const arm = (s, a, b, c) => {
    const sh = (J[a] = joint(chest, s * (PLN ? 0.255 : 0.3), PLN ? 0.292 : 0.3, 0));
    if (o.half) {
      /* his sleeves, hands and sword are his own: halfBody, below */
    } else if (PLN)
      mk(
        folded(
          'sleeve',
          [
            [0.004, 0.08],
            [0.052, 0.07],
            [0.084, 0.034],
            [0.091, -0.03],
            [0.084, -0.12],
            [0.079, -0.21],
            [0.084, -0.258],
            [0.064, -0.274],
          ],
          (a, v) =>
            v < 0.93
              ? 0.05 *
                sat((v - 0.25) / 0.35) *
                (0.45 + 0.55 * Math.cos(a - 0.6)) *
                Math.sin(v * 22 + 1.8 * Math.sin(a + 1))
              : 0,
          24,
          18,
        ),
        o.robe ? mB : mU,
        sh,
        -s * 0.012,
        0,
        0,
      ).scale.z = 1.06; // a loose sleeve set into the shoulder, creasing toward a rolled cuff at the elbow
    else {
      mk(ball(0.135), mA, sh, s * 0.02, 0.03, 0).scale.set(1.12 * PD, 0.85 * PD, 1.15 * PD);
      mk(ball(0.1), mA, sh, s * 0.05, -0.07, 0).scale.set(PD, 0.7 * PD, 1.15 * PD);
    }
    if (mJ) {
      // a leather cap on the shoulder, close over the sleeve, with a stitched edge
      mk(sph(0.106, SEG, 8, 0, PI * 2, 0, PI * 0.62), mJ, sh, s * 0.004, -0.005, 0).scale.set(1.0, 1.0, 1.12);
      const e = mk(band(0.099, 0.007), mJd, sh, s * 0.004, -0.044, 0);
      e.rotation.x = PI / 2;
      e.scale.y = 1.12;
    }
    if (o.lames) {
      // stacked plates stepping down the upper arm
      mk(sph(0.15, SEG, 6, 0, PI * 2, 0, PI / 2.4), mA, sh, s * 0.035, 0.0, 0).scale.set(1.15, 0.8, 1.2);
      mk(cyl(0.105, 0.125, 0.06, SEG, 1, true), mA, sh, s * 0.03, -0.08, 0).scale.z = 1.15;
      mk(cyl(0.095, 0.112, 0.05, SEG, 1, true), mA, sh, s * 0.025, -0.13, 0).scale.z = 1.1;
    }
    if (!PLN) mk(limb(0.07, 0.06, 0.27), mU, sh);
    if (!PLN) mk(cyl(0.078, 0.078, 0.03, SEG), mT, sh, 0, -0.15, 0);
    if (o.stripe && s === -1)
      mk(cyl(0.088, 0.08, 0.09, SEG, 1, true), M(o.stripe, { map: clothTex, side: T.DoubleSide }), sh, 0, -0.215, 0); // a corporal's stripe: a band of cloth round the sword arm (the shield hides the other)
    const el = (J[b] = joint(sh, 0, -ELBOW, 0));
    if (o.half) {
      /* (so) */
    } else if (PLN && o.robe)
      mk(
        folded(
          'cuff',
          [
            [0.064, 0.012],
            [0.066, -0.08],
            [0.072, -0.2],
            [0.088, -0.264],
            [0.07, -0.27],
          ],
          (a, v) =>
            0.045 *
            sat(1 - Math.abs(v - 0.45) / 0.4) *
            (0.45 + 0.55 * Math.cos(a + 0.8)) *
            Math.sin(v * 19 + 1.8 * Math.sin(a + 2)),
          24,
          14,
        ),
        mB,
        el,
      ); // a long sleeve, widening to the wrist
    else if (PLN && mWr) {
      mk(limb(0.056, 0.044, 0.25), mWr, el);
      mk(band(0.058, 0.02), mU, el, 0, 0.005, 0).rotation.x = PI / 2;
      mk(band(0.047, 0.007), mWd, el, 0, -0.236, 0).rotation.set(PI / 2 + 0.3, 0, 0);
    } // a rolled sleeve, and the forearm bound in cloth strips
    else if (PLN) {
      mk(limb(0.055, 0.043, 0.25), mSkin, el);
      mk(cyl(0.064, 0.06, 0.04, SEG), mU, el, 0, 0.0, 0);
      mk(cyl(0.049, 0.047, 0.05, SEG), mD, el, 0, -0.215, 0);
    } // a bare forearm below a rolled sleeve, and a leather wrist wrap
    else {
      mk(limb(0.062, 0.088, 0.25), mA, el);
      mk(ball(0.066), mT, el, 0, 0, -0.015);
      mk(cyl(0.098, 0.098, 0.03, SEG), mT, el, 0, -0.235, 0);
    }
    if (mJ) {
      mk(limb(0.063, 0.052, 0.19), mJ, el, 0, -0.035, 0);
      for (const y of [-0.075, -0.175])
        mk(band(0.06 - (y < -0.1 ? 0.006 : 0), 0.006), mJd, el, 0, y, 0).rotation.x = PI / 2;
    } // a bracer, buckled twice
    if (!PLN) {
      const cw = mk(slab(0.1, 0.12, 0.02, 0.04), mA, el, s * 0.072, 0.0, -0.02);
      cw.rotation.order = 'XZY';
      cw.rotation.set(0, PI / 2, s * 0.22);
    } // couter wing
    if (!PLN) mk(cyl(0.112, 0.092, 0.085, SEG, 1, true), mF, el, 0, -0.175, 0); // flared gauntlet cuff
    const ha = (J[c] = joint(el, 0, -0.25, 0));
    // a closed gauntlet: wrist, palm, curled fingers and a thumb (it used to be one block)
    const mH = PLN ? mSkin : mD; // a bare hand, or a gauntlet
    if (o.half) {
      /* (so) */
    } else if (PLN) {
      // a bare hand, rounded: wrist, palm, the fingers curled in, the thumb forward
      mk(cyl(0.04, 0.037, 0.035, 10), mH, ha, 0, -0.012, 0);
      mk(ball(0.05), mH, ha, 0, -0.052, 0.002).scale.set(0.62, 0.92, 0.95);
      const fg = mk(ball(0.046), mH, ha, -s * 0.013, -0.094, 0.004);
      fg.scale.set(0.56, 0.78, 0.95);
      fg.rotation.z = -s * 0.45;
      const tb = mk(ball(0.02), mH, ha, -s * 0.018, -0.062, 0.052);
      tb.scale.set(0.85, 1.7, 0.85);
      tb.rotation.x = -0.5;
    } else {
      mk(cyl(0.05, 0.046, 0.03, 10), mH, ha, 0, -0.012, 0);
      mk(rbox(0.07, 0.06, 0.092, 0.024), mH, ha, 0, -0.05, 0);
      mk(rbox(0.066, 0.05, 0.088, 0.022), mH, ha, -s * 0.012, -0.088, 0.004).rotation.z = -s * 0.45;
      mk(rbox(0.03, 0.055, 0.032, 0.013), mH, ha, -s * 0.02, -0.06, 0.058).rotation.x = -0.5;
    }
    if (!PLN) {
      mk(rbox(0.024, 0.085, 0.108, 0.011), mA, ha, s * 0.05, -0.04, 0);
      mk(rbox(0.03, 0.022, 0.11, 0.01), mT, ha, s * 0.05, -0.085, 0);
    } // back-of-hand plate and knuckles
    return ha;
  };
  arm(1, 'shL', 'elL', 'haL');
  const haR = arm(-1, 'shR', 'elR', 'haR');
  if (o.glass) {
    // glass growing out of the left shoulder and the back, and (o.wound) a wound across the breastplate
    for (const [x, y, z, h, rx, rz] of [
      [0.05, 0.17, 0, 0.3, 0, -0.3],
      [0.1, 0.1, 0.04, 0.17, 0.3, -0.75],
      [0.03, 0.12, -0.07, 0.2, -0.45, -0.15],
    ])
      mk(cone(h * 0.16, h, 4), mGl, J.shL, x, y, z).rotation.set(rx, 0, rz);
    const mW = M(0x3d0a0d);
    if (o.wound) mk(box(0.26, 0.035, 0.02), mW, chest, -0.02, 0.2, 0.222).rotation.set(0.18, 0, 0.75);
    if (o.wound) mk(box(0.05, 0.12, 0.02), mW, chest, -0.09, 0.08, 0.2).rotation.z = 0.2;
  }
  // o.crust (1..4): glass grown over a Veiled's sword arm, a tier for each life in his blade (docs/story.md, the rules of glass).
  // Each tier is a mesh of its own (crust[i].mesh), so a life spent breaks the outermost off him (Enemy.spend) with no rebuild; `at` is
  // where its pieces grow, for the glass that flies.
  const crust = [];
  for (let i = 0; i < Math.min(4, o.crust || 0); i++) {
    const own = { set: 'crust' + i, raw: crustMat() },
      at = [];
    for (const [j, x, y, z, h, dx, dy, dz, w] of CRUST[i]) {
      const m = mk(xtalG(), {}, J[j], x, y, z, own);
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
  if (o.skirt) {
    // long cloth panels hanging from the belt, front and back
    const mK = M(o.skirt, { side: T.DoubleSide, map: clothTex });
    for (const sd of [1, -1]) {
      const pn = mk(drape(0.25, 0.3, 0.52, -0.035), mK, hips, 0, -0.12, sd * 0.222);
      pn.rotation.set(-sd * 0.1, sd < 0 ? PI : 0, 0);
      mk(rbox(0.3, 0.03, 0.02, 0.008), mT, hips, 0, -0.63, sd * 0.266);
    }
  }
  const leg = (s, a, b, c) => {
    const th = (J[a] = joint(hips, s * 0.105, -0.03, 0));
    if (o.half) {
      /* (so: under the robe, but for his boots) */
    } else if (mWr) {
      mk(limb(0.104 * LG, 0.086 * LG, 0.42), mU, th);
      mk(ball(0.088 * LG), mU, th, 0, -0.37, 0.004).scale.set(1, 0.72, 1.02);
    } // loose trousers, gathered below the knee
    else mk(limb(0.095 * LG, 0.075 * LG, 0.42), mU, th);
    if (!PLN) mk(rbox(0.14 * LG, 0.23, 0.075 * LG, 0.034 * LG), mA, th, 0, -0.16, 0.058 * LG);
    const kn = (J[b] = joint(th, 0, -0.42, 0));
    if (o.half)
      mk(limb(0.05 * LG, 0.056 * LG, 0.25), mD, kn, 0, -0.13, 0); // (from well below the knee: its top came out through his robe in a lunge)
    else if (mWr) {
      // the shin bound in cloth strips down to a low shoe
      mk(ball(0.068 * LG), mU, kn, 0, 0, 0.012 * LG);
      mk(limb(0.071 * LG, 0.05 * LG, 0.38), mWr, kn);
      mk(ball(0.062 * LG), mWr, kn, 0, -0.13, -0.022 * LG).scale.set(0.95, 1.6, 0.85);
      mk(band(0.054 * LG, 0.007), mWd, kn, 0, -0.33, -0.004).rotation.set(PI / 2 + 0.28, 0, 0);
      mk(band(0.074 * LG, 0.007), mWd, kn, 0, -0.045, -0.004).rotation.set(PI / 2 + 0.2, 0, 0);
    } else if (PLN) {
      // trousers into a tall soft boot with a turned-down top
      mk(ball(0.07 * LG), mU, kn, 0, 0, 0.012 * LG);
      mk(limb(0.074 * LG, 0.056 * LG, 0.38), mD, kn);
      mk(cyl(0.083 * LG, 0.078 * LG, 0.05, SEG), mT, kn, 0, -0.06, 0);
      mk(ball(0.066 * LG), mD, kn, 0, -0.14, -0.024 * LG).scale.set(0.95, 1.6, 0.85);
    } else {
      mk(ball(0.072 * LG), mT, kn, 0, 0, 0.035 * LG);
      mk(limb(0.078 * LG, 0.06 * LG, 0.38), mA, kn);
      mk(rbox(0.03, 0.3, 0.03, 0.013), mT, kn, 0, -0.2, 0.062 * LG);
      mk(ball(0.07 * LG), mA, kn, 0, -0.13, -0.028 * LG).scale.set(0.95, 1.6, 0.85); // calf
      mk(cyl(0.1 * LG, 0.1 * LG, 0.028, SEG), mT, th, 0, -0.05, 0);
      mk(rbox(0.146 * LG, 0.03, 0.08 * LG, 0.012), mT, th, 0, -0.265, 0.058 * LG); // thigh strap, cuisse edge
    }
    if (mJ) {
      mk(limb(0.082 * LG, 0.064 * LG, 0.3), mJ, kn, 0, -0.07, 0);
      for (const y of [-0.11, -0.3])
        mk(band((y < -0.2 ? 0.068 : 0.08) * LG, 0.006), mJd, kn, 0, y, 0).rotation.x = PI / 2;
      mk(ball(0.074 * LG), mJ, kn, 0, 0.0, 0.03 * LG).scale.set(1, 1.05, 0.7);
    } // leather greaves strapped over the boots, and a knee cap
    if (o.knees) {
      // a knee cop with a swept wing on the outside, over a tall greave
      mk(ball(0.085 * LG), mA, kn, 0, 0.01, 0.05).scale.set(1.15, 1.05, 0.8);
      const wg = mk(slab(0.11, 0.17, 0.02, 0.045), mA, kn, s * 0.085 * LG, 0.05, 0.02);
      wg.rotation.order = 'XZY';
      wg.rotation.set(-0.15, PI / 2, -s * 0.45);
      mk(cyl(0.095 * LG, 0.088 * LG, 0.12, SEG, 1, true), mA, kn, 0, -0.08, 0.008);
    }
    const an = (J[c] = joint(kn, 0, -0.38, 0));
    if (o.knees) mk(cyl(0.085 * LG, 0.095 * LG, 0.05, SEG), mA, an, 0, 0.03, 0.01);
    if (o.half) {
      /* (so) */
    } else if (PLN) {
      mk(ball(0.06 * LG), mD, an, 0, -0.02, 0.012).scale.set(0.95, 0.8, 1.2);
      mk(ball(0.06 * LG), mD, an, 0, -0.034, 0.118).scale.set(0.92, 0.58, 1.5);
      mk(rbox(0.1 * LG, 0.018, 0.27 * LG, 0.008), mT, an, 0, -0.06, 0.058);
    } // a soft shoe on a leather sole, not a block
    else mk(rbox(0.115 * LG, 0.09 * LG, 0.27 * LG, 0.04 * LG), mD, an, 0, -0.025, 0.055);
    if (!PLN) mk(rbox(0.1 * LG, 0.03, 0.15 * LG, 0.013), mA, an, 0, 0.022 * LG, 0.06).rotation.x = 0.2; // sabaton plate
  };
  leg(1, 'thL', 'knL', 'anL');
  leg(-1, 'thR', 'knR', 'anR');
  // weapon: blade along +Z of the hand, edge in the YZ plane
  const w = joint(haR, 0, -0.05, 0),
    len = o.blade || 0.92,
    blade = []; // blade: a glass sword's blade and fuller, a mesh of their own, which its breaking hides (Enemy.breakBlade)
  if (o.half)
    blade.push(halfBody(J, w, o, mats, edge, half)); // the caravan's first Veiled again: his robe, his hands and his sword
  else if (o.weapon !== 'none') {
    mk(cyl(0.02, 0.02, 0.24, 8), mD, w, 0, 0, -0.01).rotation.x = PI / 2;
    mk(ball(0.036), mT, w, 0, 0, -0.14);
    for (const z of [-0.07, 0.0]) mk(cyl(0.024, 0.024, 0.012, 8), mT, w, 0, 0, z).rotation.x = PI / 2; // grip bindings
  }
  if (o.weapon === 'none' || o.half) {
    /* unarmed, or armed already */
  } else if (o.weapon === 'maul') {
    mk(cyl(0.028, 0.028, len, 8), mD, w, 0, 0, len / 2).rotation.x = PI / 2;
    mk(box(0.12, 0.46, 0.3), mEdge, w, 0, 0, len);
    mk(box(0.14, 0.1, 0.34), mT, w, 0, 0, len);
  } else if (o.weapon === 'javelin') {
    // a light throwing spear held at its middle: ash shaft, small iron head
    const mW = M(0x7a5634);
    mk(cyl(0.015, 0.015, 1.6, 6), mW, w, 0, 0, len / 2 - 0.25).rotation.x = PI / 2;
    const hd = mk(cone(0.032, 0.2, 4), mEdge, w, 0, 0, len / 2 + 0.65);
    hd.rotation.x = PI / 2; // (at the shaft's far end)
  } else if (o.weapon === 'glaive') {
    mk(cyl(0.022, 0.022, len, 8), mD, w, 0, 0, len / 2 - 0.25).rotation.x = PI / 2;
    mk(box(0.02, 0.16, 0.7), mEdge, w, 0, 0.03, len + 0.05);
    const tp = mk(cyl(0, 0.08, 0.26, 4), mEdge, w, 0, 0.03, len + 0.53);
    tp.rotation.x = PI / 2;
    tp.scale.set(0.14, 1, 1);
    mk(ball(0.05), mT, w, 0, 0, len - 0.3);
  } else {
    mk(rbox(0.04, 0.26, 0.045, 0.016), mT, w, 0, 0, 0.115);
    mk(ball(0.032), mT, w, 0, 0.14, 0.115);
    mk(ball(0.032), mT, w, 0, -0.14, 0.115);
    // snap: the blade snapped off that far from the guard, with no point (a glass soldier lying dead: his blade broke as he fell)
    const bl = o.snap ? o.snap : len;
    const own = glassy ? { set: 'blade' } : null;
    mk(
      memo((o.snap ? 'snap' : 'blade') + bl, () =>
        o.snap ? bladeGeo(bl, 0.066, 0.026, 0.07, 0.024) : bladeGeo(bl, 0.066, 0.026, 0.12),
      ),
      mEdge,
      w,
      0,
      0,
      0.13,
      own,
    );
    if (!o.snap) mk(rbox(0.028, 0.016, len * 0.6, 0.007), mD, w, 0, 0, 0.15 + len * 0.3, own); // fuller
  }
  const reach = o.weapon === 'glaive' ? len + 0.7 : 0.13 + len + 0.1;
  const wBase = joint(w, 0, 0, o.weapon === 'glaive' ? len - 0.3 : 0.2),
    wTip = joint(w, 0, 0, reach);
  // shield
  J.shield = joint(J.elL, 0.075, -0.11, 0);
  let mShield = null; // (its painted face)
  if (o.shield != null) {
    // Face out from the forearm, with the point running across the arm (not along it), so a
    // raised guard holds the shield point-down in front of the body.
    const heater = (k, up, deep, z) =>
      memo(`h${k}`, () => {
        const sp = new T.Shape();
        sp.moveTo(-0.22 * k, 0.27 * k + up);
        sp.lineTo(0.22 * k, 0.27 * k + up);
        sp.lineTo(0.22 * k, -0.04 * k);
        sp.lineTo(0, -0.35 * k);
        sp.lineTo(-0.22 * k, -0.04 * k);
        sp.closePath();
        return new T.ExtrudeGeometry(sp, { depth: deep, bevelEnabled: false })
          .translate(0, 0, z)
          .rotateY(PI / 2)
          .rotateX(PI / 2);
      });
    const face = heater(1, 0, 0.035, 0);
    mShield = M(0xffffff, { map: SHIELDS[o.shield] });
    mk(face, mShield, J.shield);
    // a metal rim behind the face, and a boss on the plain iron shield
    mk(heater(1.09, 0.004, 0.021, 0.007), o.shield === 1 ? mD : mT, J.shield);
    if (o.shield === 1) {
      const c = new T.Box3().setFromBufferAttribute(face.attributes.position).getCenter(new T.Vector3());
      mk(ball(0.065), mS, J.shield, c.x, c.y, c.z).scale.x = 0.55;
    }
  }
  // cape: a short chain that swings with speed
  let cape = null;
  if (o.cape) {
    const mC = M(o.cape, { side: T.DoubleSide, map: clothTex });
    cape = [];
    const mH = M(o.trim, { side: T.DoubleSide });
    let p = joint(chest, 0, 0.35, -0.212); // hung clear of the backplate
    const n = o.capeLen || 3; // o.tatter: the last length hangs in torn strips, with no hem
    for (let i = 0; i < n; i++) {
      const wd = 0.44 + Math.min(i, 3) * 0.04,
        last = i === n - 1;
      cape.push(p);
      const w1 = 0.44 + Math.min(i + 1, 3) * 0.04,
        BOW = 0.07; // each length widens into the next and overlaps it a little, so the hinges don't show as steps
      if (last && o.tatter)
        [0.3, 0.12, 0.24, 0.07, 0.2].forEach((h, k) => {
          const x = (k - 2) * (wd / 5),
            u = (x / wd) * 2;
          mk(drape(wd / 5 - 0.01, wd / 5 - 0.03, h, 0), mC, p, x, 0, BOW * u * u * 0.8).rotation.y = -u * 0.3;
        });
      else mk(drape(wd, last ? wd : w1, last ? 0.3 : 0.33, BOW), mC, p, 0, 0, 0);
      if (last) {
        if (!o.tatter) mk(drape(wd + 0.004, wd + 0.004, 0.035, BOW), mH, p, 0, -0.27, -0.003);
      } else p = joint(p, 0, -0.3, 0);
    }
  }
  const joined = joinFigure({
      root,
      bones: [...JN.map((n) => J[n]), scabbard, ...(cape || [])].filter(Boolean),
      held: { sword: w, shield: J.shield },
      parts,
      pal,
      rim: o.rim == null ? 0x1c2a55 : o.rim,
      lit: { sword: mEdge.slot, shield: mShield?.slot },
    }),
    { meshes } = joined;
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
    skel: {
      dispose() {
        joined.skel.dispose();
        half?.skel.dispose();
      },
    },
    unveil: half?.unveil,
    update: half?.update,
  };
}
