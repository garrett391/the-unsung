import * as T from 'three';
import { G } from '../core/game.js';
import { SFX } from '../core/audio.js';
import { PI, clamp, lerp, rnd, sstep } from '../core/util.js';
import { toon } from '../gfx/materials.js';
import { outermost, paintingOf } from '../gfx/figure.js';
import { FX } from '../gfx/fx.js';
import { CL } from './anim.js';
import { OBSTACLES } from '../world/level.js';
import { strand, lasso, whirling } from './lasso.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The tallyman's cord (owner, 19 Dec 2026: the ropes were shown, dropped as things on the sand and never used: "they should be a
// Chekhov's gun"; "a new unit type... you and other players are constantly getting roped... spamming strike or something to break
// loose"). Director's version: only a TALLYMAN (TYPES.tallyman) carries rope, so wherever rope is seen, one of them is.
// The cord is black goat hair, twisted (dark brown and black in bands), with a pale knot every so often and a weighted knot at
// its end: a dark line on pale sand, thick enough to read on a phone.
//   castLine(from, target)     he lets it go at someone (Enemy 'strike', a move with `snare`); a roll goes through it
//   updateSnares(dt)           runs the loops in the air and the lines that hold (main loop)
//   clearSnares()              on a reset, and whenever a scene takes over
//   strain(P)                  the player pulls against it (a Strike press while held): enough of them and it parts
//   drawSnares(dt)             lays all of them out again once everybody has moved (main loop); how a line moves is in lasso.js
//   cord(), loopOf(), tally(c) the pieces, for a stage's own roping (the boy hauled off) and for dressing a figure as a tallyman
// Held (`snared` on the victim, the Player or an Ally): the arms are pinned (Char.apply, `pinK`), he can't strike, guard or roll,
// and he is drawn slowly toward the man on the other end (`tow` on the holder, an Enemy state). It ends when the player breaks it
// (the holder is jerked off balance and stands open), when anyone lands a blow on the holder, when the holder falls, or, for a
// soldier, when he has worked loose by himself (a soldier is never held for good). Emits 'snared' and 'loosed'.
const LIVE = [],
  SPENT = [],
  HELD = [];
G.snares = HELD;
G.casts = LIVE; // (for the tests)
export const NEED = 6; // Strike presses to break one line (owner's to tune)
const SPEED = 15,
  REACH = 1.15,
  PULL = 1.0,
  KEEP = 2.6;
let gLoop = null,
  gKnot = null,
  gTied = null,
  gHank = null,
  gCoil = null,
  gWound = null,
  lay = null,
  mCord = null,
  mKnot = null,
  mHemp = null;
// (round it, and along it)
const turned = (g, f) => {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ...f(uv.getX(i), uv.getY(i)));
  return g;
};
// one turn of a rope `r` thick, `R` round, its lay `turns` times along it: where it is, how it is turned, how it is drawn out
const ring = (R, r, turns, at, n = 20) =>
  turned(new T.TorusGeometry(1, r / R, 6, n), (u, v) => [u * turns, v]).applyMatrix4(
    new T.Matrix4().compose(
      new T.Vector3(...at[0]),
      new T.Quaternion().setFromEuler(new T.Euler(...at[1])),
      new T.Vector3(...at[2]).multiplyScalar(R),
    ),
  );
// It is a black goat-hair cord, and its knots are pale: both are the painting of a rope that the figures have (gfx/coats.js), which has the lay
// of it, one turn to each time it is laid along.
const mats = () => {
  if (mCord) return;
  const n = 256;
  lay = new T.DataTexture(paintingOf('rope'), n, n);
  lay.wrapS = lay.wrapT = T.RepeatWrapping;
  lay.magFilter = T.LinearFilter;
  lay.minFilter = T.LinearMipmapLinearFilter;
  lay.generateMipmaps = true;
  lay.anisotropy = 4;
  lay.colorSpace = T.SRGBColorSpace;
  lay.needsUpdate = true;
  mCord = outermost(toon(0x40332a, { map: lay })); // (round somebody, it is over all he wears: gfx/figure.js)
  mKnot = outermost(toon(0xe0d6ba, { map: lay }));
  gLoop = turned(new T.TorusGeometry(1, 0.085, 7, 28).rotateX(PI / 2), (u, v) => [u * 14, v]);
  // (seen close: the cord itself, gone round and through itself and drawn tight)
  gTied = turned(new T.TorusKnotGeometry(1, 0.66, 34, 6, 2, 3).rotateX(PI / 2), (u, v) => [u * 6, v]);
  gKnot = turned(new T.SphereGeometry(1, 12, 8).scale(1, 1.12, 0.94), (u, v) => [u * 3 + v * 2, v * 3]);
  // a hank of it: four long turns side by side, and the last of it wound round them near the top
  gHank = mergeGeometries([
    ...[0, 1, 2, 3].map((i) =>
      ring(0.15, 0.0125, 11, [
        [0.006 * Math.sin(i * 2.1), -0.012 * i, 0.017 * i],
        [0.05 * Math.sin(i * 1.7), 0, 0.09 * Math.sin(i * 2.6 + 1)],
        [0.66 + 0.05 * Math.sin(i * 1.3), 1.06, 1],
      ]),
    ),
    ...[0, 1, 2].map((i) =>
      ring(0.034, 0.0125, 3, [
        [0, 0.112 - 0.024 * i, 0.026],
        [PI / 2, 0.12, 0],
        [1.9 - 0.25 * i, 1.15, 1.05],
      ]),
    ),
  ]);
};
// A length of it between two points, hanging `sag` metres under the straight, with a pale knot at each third.
export function cord(r = 0.026) {
  mats();
  const g = new T.Group(),
    n = 12,
    m = strand(n, r, mCord),
    v = new T.Vector3();
  g.add(m);
  g.addEventListener('removed', () => m.geometry.dispose());
  const kn = [1 / 3, 2 / 3].map(() => {
    const k = new T.Mesh(gKnot, mKnot);
    k.scale.setScalar(r * 1.9);
    g.add(k);
    return k;
  });
  const at = (a, b, t, sag) => {
    v.lerpVectors(a, b, t);
    v.y -= 4 * sag * t * (1 - t);
    return v;
  };
  g.span = (a, b, sag = 0) => {
    for (let i = 0; i < n; i++) m.set(i, at(a, b, i / (n - 1), sag));
    m.draw();
    kn.forEach((k, i) => k.position.copy(at(a, b, (i + 1) / 3, sag)));
    g.visible = a.distanceTo(b) > 0.05;
  };
  return g;
}
// A tallyman's count: a length of it loose, with a pale knot for each he has taken and the end of it still bare (the caravan's end, and the
// picket after). It lies, hangs and swings by itself. `o.lay(points)` puts it along a line, `o.pin(i, () => place)` has its i-th point held
// there (null: let go), `o.at(k)` says which point is so far along it (0 to 1), `o.floor(x, z)` is what it lies on, `o.step(dt)` moves it: each frame, by the
// stage. Two things to draw, in the materials of every other cord, so it makes no shader where it is first seen.
export function knotted({ knots = 12, len = 0.78, bare = 0.3, r = 0.0076 } = {}) {
  mats();
  const N = 34,
    SIDES = 6,
    seg = len / (N - 1),
    o = new T.Group(),
    p = new Float32Array(N * 3),
    q = new Float32Array(N * 3),
    pins = new Map(),
    line = new T.BufferGeometry(),
    beads = new T.BufferGeometry(),
    unit = gTied.attributes.position,
    U = unit.count;
  const put = (g, n, uv, idx) => {
    for (const k of ['position', 'normal'])
      g.setAttribute(k, new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(idx);
  };
  {
    const uv = [],
      idx = [];
    for (let i = 0; i < N; i++) for (let j = 0; j <= SIDES; j++) uv.push((i / (N - 1)) * 34, j / SIDES);
    for (let i = 0; i < N - 1; i++)
      for (let j = 0; j < SIDES; j++) {
        const a = i * (SIDES + 1) + j,
          b = a + SIDES + 1;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    put(line, N * (SIDES + 1), uv, idx);
  }
  {
    const uv = [],
      idx = [],
      src = gTied.index.array;
    for (let k = 0; k < knots; k++) {
      uv.push(...gTied.attributes.uv.array);
      for (const i of src) idx.push(i + k * U);
    }
    put(beads, knots * U, uv, idx);
  }
  for (const [g, m] of [
    [line, mCord],
    [beads, mKnot],
  ]) {
    const w = new T.Mesh(g, m);
    w.castShadow = true;
    w.frustumCulled = false;
    o.add(w);
  }
  o.addEventListener('removed', () => {
    line.dispose();
    beads.dispose();
  });
  const t = new T.Vector3(),
    n = new T.Vector3(),
    b = new T.Vector3(),
    v = new T.Vector3(),
    up = new T.Vector3(0, 1, 0),
    turn = new T.Quaternion();
  const along = (i) => {
    const a = Math.max(0, i - 1) * 3,
      c = Math.min(N - 1, i + 1) * 3;
    return t.set(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]).normalize();
  };
  const draw = () => {
    const P = line.attributes.position,
      M = line.attributes.normal;
    n.set(0.3, 0.2, 1);
    for (let i = 0; i < N; i++) {
      along(i);
      n.addScaledVector(t, -n.dot(t)).normalize(); // (carried along it, so that it is not wrung)
      b.crossVectors(t, n);
      for (let j = 0; j <= SIDES; j++) {
        const a = (j / SIDES) * PI * 2;
        v.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a));
        const k = i * (SIDES + 1) + j;
        M.setXYZ(k, v.x, v.y, v.z);
        P.setXYZ(k, p[i * 3] + v.x * r, p[i * 3 + 1] + v.y * r, p[i * 3 + 2] + v.z * r);
      }
    }
    P.needsUpdate = M.needsUpdate = true;
    const K = beads.attributes.position,
      D = beads.attributes.normal,
      un = gTied.attributes.normal;
    for (let k = 0; k < knots; k++) {
      const f = (0.04 + (1 - bare - 0.04) * (k / (knots - 1))) * (N - 1),
        i = Math.floor(f),
        u = f - i,
        big = r * (0.98 + 0.1 * Math.sin(k * 2.7));
      turn.setFromUnitVectors(up, along(i));
      for (let j = 0; j < U; j++) {
        v.fromBufferAttribute(unit, j).multiplyScalar(big);
        v.y *= 1.35; // (drawn tight: longer than it is thick)
        v.applyQuaternion(turn);
        K.setXYZ(
          k * U + j,
          v.x + lerp(p[i * 3], p[i * 3 + 3], u),
          v.y + lerp(p[i * 3 + 1], p[i * 3 + 4], u),
          v.z + lerp(p[i * 3 + 2], p[i * 3 + 5], u),
        );
        v.fromBufferAttribute(un, j).applyQuaternion(turn);
        D.setXYZ(k * U + j, v.x, v.y, v.z);
      }
    }
    K.needsUpdate = D.needsUpdate = true;
  };
  o.floor = (x, z) => G.level.height(x, z);
  o.at = (k) => Math.round(k * (N - 1));
  o.pin = (i, f) => (f ? pins.set(i, f) : pins.delete(i));
  o.free = () => pins.clear();
  o.place = (i) => v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).clone();
  o.lay = (pts) => {
    const c = new T.CatmullRomCurve3(pts.map((a) => new T.Vector3(...a))).getSpacedPoints(N - 1);
    c.forEach((a, i) => a.toArray(p, i * 3));
    q.set(p);
    draw();
  };
  o.still = true; // (it lies as it was laid until somebody takes hold of it)
  let left = 0;
  o.step = (dt) => {
    if (o.still && !pins.size) return;
    o.still = false;
    left = Math.min(left + dt, 0.05);
    const held = [...pins].map(([i, f]) => [i, f()]);
    for (; left >= 1 / 180; left -= 1 / 180) {
      for (let i = 0; i < N * 3; i++) {
        const d = (p[i] - q[i]) * 0.985;
        q[i] = p[i];
        p[i] += d - (i % 3 === 1 ? 9.8 / 32400 : 0);
      }
      for (let k = 0; k < 14; k++) {
        for (const [i, at] of held) at.toArray(p, i * 3);
        for (let i = 0; i < N - 1; i++) {
          const a = i * 3,
            dx = p[a + 3] - p[a],
            dy = p[a + 4] - p[a + 1],
            dz = p[a + 5] - p[a + 2],
            l = Math.hypot(dx, dy, dz) || 1e-6,
            e = ((l - seg) / l) * 0.5,
            wa = pins.has(i) ? 0 : pins.has(i + 1) ? 2 : 1,
            wb = pins.has(i + 1) ? 0 : pins.has(i) ? 2 : 1;
          p[a] += dx * e * wa;
          p[a + 1] += dy * e * wa;
          p[a + 2] += dz * e * wa;
          p[a + 3] -= dx * e * wb;
          p[a + 4] -= dy * e * wb;
          p[a + 5] -= dz * e * wb;
        }
      }
      for (let i = 0; i < N; i++) {
        const y = o.floor(p[i * 3], p[i * 3 + 2]) + r;
        if (p[i * 3 + 1] < y) {
          p[i * 3 + 1] = y;
          q[i * 3] = lerp(q[i * 3], p[i * 3], 0.6); // (it drags on the sand)
          q[i * 3 + 2] = lerp(q[i * 3 + 2], p[i * 3 + 2], 0.6);
        }
      }
    }
    draw();
  };
  return o;
}
// The loop at its end: a ring of the same cord with the weighted knot on it. Lying flat it is in the xz plane.
export function loopOf(R = 0.3, r = 0.026) {
  mats();
  const g = new T.Group(),
    m = new T.Mesh(gLoop, mCord);
  m.scale.setScalar(R);
  m.castShadow = true;
  g.add(m);
  const w = new T.Mesh(gKnot, mKnot);
  w.scale.setScalar(r * 2.1);
  w.position.set(R, 0, 0);
  g.add(w);
  return g;
}
// A line of his with its loop and its knots: one he swings, or one he has let go (lasso.js). `knots`: the pale ones along it, for one that is out.
export function lineOf(c, knots = 2) {
  mats();
  const g = new T.Group(),
    line = lasso(c, mCord),
    tie = new T.Mesh(gTied, mKnot),
    kn = Array.from({ length: knots }, () => new T.Mesh(gKnot, mKnot));
  tie.castShadow = true;
  tie.scale.set(0.024, 0.034, 0.024);
  for (const k of kn) k.scale.setScalar(0.04);
  g.add(line, tie, ...kn);
  g.addEventListener('removed', () => line.geometry.dispose());
  for (const k of ['swing', 'fly', 'lies', 'taut'])
    g[k] = (...a) => {
      line[k](...a);
      tie.position.copy(line.knot);
      tie.quaternion.setFromUnitVectors(Y, line.way);
      kn.forEach((m, i) => m.position.fromArray(line.p, (11 + 5 * i) * 3)); // (along what is out of his hand)
    };
  g.line = line;
  // it is the line he was swinging, let go: `o` is given where that one's loop was
  g.after = (whirl, o) => {
    line.was = whirl.line.p.slice();
    whirl.at(o);
    whirl.visible = false;
  };
  return g;
}
const Y = new T.Vector3(0, 1, 0);
// The loop hanging from his left hand, ready, with the end of the cord trailing under it: for one who stands and is looked at.
export function nooseOn(c) {
  mats();
  const g = new T.Group(),
    n = 40,
    line = strand(n, 0.022, mCord),
    tie = new T.Mesh(gTied, mKnot);
  for (let i = 0; i < n; i++) {
    // (out of his fist to the knot, round the loop and through the knot again, over his hand, and down)
    const t = i / (n - 1);
    if (t < 0.72) {
      const a = (t / 0.72) * PI * 2,
        far = (1 - Math.cos(a)) / 2;
      line.set(i, tC.set(0.012 * Math.sin(a * 2), -0.1 - 0.56 * far, 0.02 + Math.sin(a) * Math.pow(far, 0.45) * 0.17));
    } else {
      const s = (t - 0.72) / 0.28;
      line.set(
        i,
        tC.set(
          0.05 * Math.sin(s * PI),
          -0.1 + 0.16 * Math.sin(Math.min(1, s * 3) * PI) - 0.86 * s * s,
          0.02 - 0.09 * s,
        ),
      );
    }
  }
  line.draw();
  tie.scale.set(0.024, 0.034, 0.024);
  tie.position.set(0, -0.11, 0.02);
  g.add(line, tie);
  g.addEventListener('removed', () => line.geometry.dispose());
  c.rig.J.haL.add(g);
  return (c.noose = g);
}
// The loop he swings over his head (owner, 2 Jan 2027: it was "a straight arm, straight rope and a spinning circle"; lasso.js). Hidden as
// it is built. `begin(sec)` as he starts, to be let go after so long; `spin(dt)` each frame (true once a turn: it is heard then); while it is up
// his pose comes from it (`over`) and it is laid out from his hands (`lay`), both from Char.
export function whirlOf(c) {
  const w = lineOf(c, 0),
    how = whirling(c);
  w.visible = false;
  w.updateMatrixWorld = () => {
    // (it hangs on him to be seen when he is, and its places are the world's)
    w.matrixWorld.identity();
    for (const m of w.children) {
      m.updateMatrix();
      m.matrixWorld.copy(m.matrix);
    }
  };
  w.begin = how.begin;
  w.spin = how.step;
  w.over = how.over;
  w.lay = () => w.swing(how);
  w.at = (v) =>
    v
      .fromArray(w.line.p, (w.line.p.length / 3 - 13) * 3)
      .add(w.line.knot)
      .multiplyScalar(0.5); // the middle of the loop
  c.root.add(w);
  return w;
}
// What marks a tallyman: a hank of the cord at his hip, and across his chest a cord strung with pale knots, one for each person
// he has taken (that one is part of what he wears: `tally` in his look, straps.js). Nobody says what it is. (Any figure: an Enemy of the
// type gets the hank as he is built, a stage's Extra by hand.)
export function tally(c) {
  c.hank = new Hank(c);
  return c;
}
// (`held`: it is in his left hand, to be paid out from, and hangs straight down from there)
class Hank extends T.Group {
  constructor(c) {
    super();
    mats();
    this.of = c;
    this.held = false;
    const m = new T.Mesh(gHank, mCord),
      w = new T.Mesh(gKnot, mKnot);
    m.castShadow = true;
    w.scale.setScalar(0.042);
    w.position.set(0.035, -0.2, 0.03);
    this.add(m, w);
    this.position.set(0.205, -0.1, 0.035);
    this.rotation.set(0, PI / 2, 0);
    c.rig.J.hips.add(this);
  }
  updateMatrixWorld(force) {
    if (!this.held) return super.updateMatrixWorld(force);
    const { rig, face, scale } = this.of,
      e = rig.J.haL.matrixWorld.elements;
    rig.J.haL.updateWorldMatrix(true, false);
    this.matrixWorld.makeRotationY(face + 0.5).scale(tE.setScalar(scale));
    this.matrixWorld.setPosition(e[12] - 0.06 * e[4], e[13] - 0.06 * e[5] - 0.13 * scale, e[14] - 0.06 * e[6]);
    for (const m of this.children) m.updateMatrixWorld(true);
  }
}
// ==== plain rope, of hemp: what raiders tie people with who are no tallymen (the waystation)
const hemp = () => {
  if (mHemp) return;
  mats();
  mHemp = outermost(toon(0xc4a56c, { map: lay }));
  // a coil of it, its top at the origin, hanging: six long turns, together where the hand is and apart below
  gCoil = mergeGeometries(
    Array.from({ length: 6 }, (_, i) => {
      const long = 1.04 + 0.1 * Math.sin(i * 2.3 + 0.6);
      return ring(
        0.14,
        0.0115,
        11,
        [
          [0.005 * Math.sin(i * 2.1), -0.14 * long + 0.004 * Math.sin(i * 1.3), (i - 2.5) * 0.0165],
          [0.035 * (i - 2.5), 0.07 * Math.sin(i * 1.7), 0.05 * Math.sin(i * 2.6)],
          [0.66 + 0.07 * Math.sin(i * 1.9 + 1), long, 1],
        ],
        26,
      );
    }),
  );
  // turns of it round two wrists held together, side by side along his arms (z), a knot on top and the two ends of it
  const r = 0.0098,
    round = (z, lean) => {
      const g = new T.TorusGeometry(1, 0.5, 6, 24),
        p = g.attributes.position,
        n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) {
        // (where it is round them, and how far it faces out from them and how far along)
        const t = Math.atan2(p.getY(i), p.getX(i)),
          out = (Math.hypot(p.getX(i), p.getY(i)) - 1) * 2,
          along = p.getZ(i) * 2,
          c = Math.cos(t),
          s = Math.sin(t),
          l = Math.hypot(c * WRIST[1], s * WRIST[0]),
          x = ((c * WRIST[1]) / l) * out,
          y = ((s * WRIST[0]) / l) * out,
          sq = (k) => Math.sign(k) * Math.abs(k) ** 0.8;
        p.setXYZ(i, sq(c) * WRIST[0] + x * r, sq(s) * WRIST[1] + y * r, z + lean * c + along * r);
        n.setXYZ(i, x, y, along);
      }
      return turned(g, (u, v) => [u * 4, v]);
    },
    end = (x, z, turn) =>
      turned(new T.CylinderGeometry(r * 0.9, r * 0.8, 0.07, 6, 1).translate(0, -0.035, 0), (u, v) => [v * 1.2, u])
        .rotateX(-1.15)
        .rotateY(turn)
        .translate(x, WRIST[1] + 0.02, z);
  gWound = mergeGeometries([
    round(-0.029, 0.004),
    round(-0.0095, -0.005),
    round(0.0095, 0.004),
    round(0.028, -0.003),
    gKnot
      .clone()
      .scale(0.017, 0.015, 0.019)
      .translate(0.006, WRIST[1] + 0.014, 0),
    end(0.012, 0.01, 0.7),
    end(-0.004, 0.008, -0.6),
  ]);
};
const WRIST = [0.078, 0.044]; // (half as wide, and as high, as the two together)
// A coil over his left hand: it hangs straight down, whatever the hand does. `put(x, z)`: he has let go of it, and there it lies.
class Coil extends T.Group {
  constructor(c) {
    super();
    hemp();
    this.of = c;
    this.turns = new T.Mesh(gCoil, mHemp);
    this.turns.castShadow = true;
    this.add(this.turns);
    c.rig.J.haL.add(this);
  }
  updateMatrixWorld(force) {
    if (!this.of) return super.updateMatrixWorld(force);
    const e = this.parent.matrixWorld.elements,
      f = this.of.face,
      // (the way his hand points, level: the coil is across that; and a little of the way to his left, for a hand that hangs straight down)
      x = -e[4] + 0.3 * Math.cos(f),
      z = -e[6] - 0.3 * Math.sin(f);
    this.matrixWorld.makeRotationY(Math.atan2(x, z));
    this.matrixWorld.setPosition(e[12] - 0.05 * e[4], e[13] - 0.05 * e[5] + 0.024, e[14] - 0.05 * e[6]);
    this.turns.updateMatrixWorld(true);
  }
  put(x, z) {
    this.of = null;
    this.removeFromParent();
    this.position.set(x, G.level.height(x, z) + 0.03, z);
    this.rotation.y = 0.7;
    this.turns.position.z = -0.14;
    this.turns.rotation.x = -PI / 2;
    this.turns.scale.set(1.15, 1, 0.42);
    return G.prop(this);
  }
}
export const coilOn = (c) => new Coil(c);
// It wound round both his wrists, wherever he holds them together: it is placed from the two hands, so it hangs on his chest, after his arms.
class Wound extends T.Group {
  constructor(c) {
    super();
    hemp();
    this.J = c.rig.J;
    const m = new T.Mesh(gWound, mHemp);
    m.castShadow = true;
    this.add(m);
    this.J.chest.add(this);
  }
  updateMatrixWorld() {
    const { haL, haR, elL, elR } = this.J;
    tA.setFromMatrixPosition(haL.matrixWorld);
    tB.setFromMatrixPosition(haR.matrixWorld);
    // (along his two arms, and across from one wrist to the other)
    const a = elL.matrixWorld.elements,
      b = elR.matrixWorld.elements,
      along = tC.set(-a[4] - b[4], -a[5] - b[5], -a[6] - b[6]),
      across = tD.subVectors(tA, tB).normalize();
    along.addScaledVector(across, -along.dot(across)).normalize();
    const up = tE.crossVectors(along, across);
    this.matrixWorld.makeBasis(across, up, along);
    tA.add(tB).multiplyScalar(0.5).addScaledVector(along, -0.028);
    this.matrixWorld.setPosition(tA);
    this.children[0].updateMatrixWorld(true);
  }
}
export const woundOn = (c) => new Wound(c);

// His cord on the sand by him when he is down: a few dark turns of it, lying where it fell (a G.prop: gone at the next reset).
export function lying(c) {
  const g = G.prop(new T.Group()),
    a = rnd(0, PI * 2),
    x = c.pos.x + Math.sin(a) * 0.7,
    z = c.pos.z + Math.cos(a) * 0.7;
  for (let i = 0; i < 3; i++) {
    const l = loopOf(0.2 - i * 0.02, 0.022);
    l.children[1].visible = !i;
    l.rotation.set(rnd(-0.06, 0.06), rnd(0, 6), rnd(-0.06, 0.06));
    l.position.set(i * 0.05, 0.03 + i * 0.03, i * 0.04);
    g.add(l);
  }
  g.position.set(x, G.level.height(x, z), z);
  return g;
}
const tA = new T.Vector3(),
  tB = new T.Vector3(),
  tC = new T.Vector3(),
  tD = new T.Vector3(),
  tE = new T.Vector3();
const handOf = (c, v) => {
  c.root.updateMatrixWorld(true);
  return c.rig.J.haR.getWorldPosition(v);
};
const chestOf = (c, v) => {
  c.root.updateMatrixWorld(true);
  return c.rig.J.chest.getWorldPosition(v);
};
// Whether a line from one figure to another would pass through something standing (a wagon, a rock): he does not throw then.
export function clearWay(a, b) {
  const dx = b.pos.x - a.pos.x,
    dz = b.pos.z - a.pos.z,
    l2 = dx * dx + dz * dz || 1;
  for (const o of OBSTACLES) {
    const t = clamp(((o.x - a.pos.x) * dx + (o.z - a.pos.z) * dz) / l2, 0, 1);
    if (Math.hypot(a.pos.x + dx * t - o.x, a.pos.z + dz * t - o.z) < o.r * 0.85) return false;
  }
  return true;
}

export function castLine(from, target) {
  const o = handOf(from, new T.Vector3());
  o.y = Math.max(o.y, from.pos.y + 1.9 * from.scale);
  const line = lineOf(from);
  if (from.whirl?.visible) line.after(from.whirl, o); // (out of the swing, from where its loop has got to)
  G.scene.add(line);
  const c = {
    from,
    at: target,
    o,
    aim: new T.Vector3(target.pos.x, 0, target.pos.z),
    u: 0,
    dur: clamp(from.dist(target) / SPEED, 0.28, 0.8),
    line,
  };
  LIVE.push(c);
  lays(c);
  SFX.swing(0.6);
  G.emit('cast', { from, at: target });
}
const lays = ({ line, at, aim, o, u }) =>
  line.fly(Math.min(1, u), o, aim.x, G.level.height(aim.x, aim.z) + 1.15 * (at.scale || 1), aim.z);
const drop = (m) => {
  m.removeFromParent();
};
// The line takes: he is held.
function take(holder, victim, line) {
  const ring = loopOf(0.27);
  victim.rig.breast.add(ring);
  const s = { holder, victim, ring, line, got: 0, t: 0, max: victim === G.player ? 12 : rnd(5.5, 8.5), jerk: 0 };
  HELD.push(s);
  tighten(s);
  victim.snared = (victim.snared || 0) + 1;
  holder.tow = s;
  holder.set('tow');
  holder.play(CL.tow, 0.15);
  holder.trailOn = false;
  SFX.stick();
  victim.flashCol = [0.9, 0.8, 0.6];
  victim.flash = 0.7;
  if (victim === G.player) {
    G.shake = Math.max(G.shake, 0.2);
    victim.charge = 0;
    if (!victim.lock) {
      victim.lock = holder;
      s.locked = true;
    }
  } /* (locked: the hold set his lock, and letting go clears it again) */
  G.emit('snared', { victim, holder });
}
// The loop comes down round him and is drawn close, its knot to the man who pulls on it.
function tighten({ ring, holder, victim, t }) {
  const k = clamp(t / 0.14, 0, 1);
  ring.scale.setScalar(lerp(1.55, 1, k));
  ring.position.set(0, lerp(0.3, 0.04, k), 0);
  ring.rotation.y = Math.atan2(holder.pos.x - victim.pos.x, holder.pos.z - victim.pos.z) - victim.face - PI / 2;
}
// It lets go. how: 'broke' (the player's own doing: the holder is thrown off balance and stands open), 'cut' (somebody struck the
// holder, or he fell), 'slipped' (a soldier worked loose, or a scene took over).
export function loose(s, how) {
  if (s.locked && how !== 'broke' && s.victim.lock === s.holder) s.victim.lock = null; // (broke: the holder is thrown open, and the lock is his to keep for the answer)
  const i = HELD.indexOf(s);
  if (i < 0) return;
  HELD.splice(i, 1);
  const { holder: h, victim: v } = s;
  v.snared = Math.max(0, (v.snared || 0) - 1);
  drop(s.ring);
  drop(s.line);
  if (h.tow === s) h.tow = null;
  if (how !== 'slipped') {
    chestOf(v, tA);
    FX.sparks.emit(tA, 10, 3, 0xd9cfb4, 0.3, { up: 1 });
    SFX.roll();
  }
  if (!h.dead && h.state === 'tow') {
    if (how === 'broke') {
      h.open = true;
      h.stagDur = 1.5;
      h.set('stagger');
      h.play(CL.stun, 0.08);
      h.vel.set(Math.sin(h.face) * -3.5, 0, Math.cos(h.face) * -3.5);
    } else {
      h.set('circle');
      h.stop(0.25);
    }
    h.cd = rnd(3.2, 5.5);
  }
  if (v === G.player && how === 'broke') {
    v.inv = Math.max(v.inv, 0.45);
    G.shake = Math.max(G.shake, 0.22);
    G.hitstop = Math.max(G.hitstop, 0.05);
  }
  G.emit('loosed', { victim: v, holder: h, how });
}
// The player hauls against it: one Strike press. Each line on him takes NEED of them.
export function strain(P) {
  const s = HELD.find((x) => x.victim === P);
  if (!s) return;
  s.got++;
  s.jerk = 1;
  P.strainK = 1;
  G.shake = Math.max(G.shake, 0.07);
  SFX.tele();
  if (s.got >= NEED) loose(s, 'broke');
}
export const holdOn = (c) => HELD.find((x) => x.victim === c) || null; // the line on him, if any (the HUD's meter reads `got`)

export function updateSnares(dt) {
  for (let i = LIVE.length - 1; i >= 0; i--) {
    const c = LIVE[i],
      t = c.at;
    c.u += dt / c.dur;
    if (c.u < 0.55) c.aim.set(t.pos.x, 0, t.pos.z); // it is thrown at where he is, and for the first half of its flight it can still find him
    if (c.u < 1) continue;
    LIVE.splice(i, 1);
    const hit =
      !c.from.dead &&
      c.from.state !== 'stagger' &&
      c.from.state !== 'parried' &&
      !t.dead &&
      !t.out &&
      t.root.visible &&
      !(t.inv > 0) &&
      !G.cinematic &&
      !t.snared &&
      Math.hypot(t.pos.x - c.aim.x, t.pos.z - c.aim.z) < REACH &&
      (t !== G.player || t.controlEnabled);
    if (hit) {
      take(c.from, t, c.line);
      continue;
    }
    c.u = 0;
    SPENT.push(c);
    FX.dust.emit(tC.set(c.aim.x, G.level.height(c.aim.x, c.aim.z) + 0.05, c.aim.z), 5, 1.2, 0xb8a37c, 0.4, {
      flat: 1,
      grav: -1,
      spread: 0.2,
    });
  }
  // (one that took nobody lies a moment where it fell, and is drawn home over the sand)
  for (let i = SPENT.length - 1; i >= 0; i--) {
    const c = SPENT[i];
    c.u += dt / 0.95;
    if (c.u < 1 && !c.from.dead && !c.from.gone && !G.cinematic) continue;
    SPENT.splice(i, 1);
    drop(c.line);
  }
  for (let i = HELD.length - 1; i >= 0; i--) {
    const s = HELD[i],
      h = s.holder,
      v = s.victim;
    s.t += dt;
    s.jerk = Math.max(0, s.jerk - dt * 5);
    if (h.dead || h.gone || h.state !== 'tow') {
      loose(s, 'cut');
      continue;
    }
    if (G.cinematic || v.dead || v.out || !v.root.visible || s.t > s.max) {
      loose(s, 'slipped');
      continue;
    }
    const dx = h.pos.x - v.pos.x,
      dz = h.pos.z - v.pos.z,
      d = Math.hypot(dx, dz) || 1;
    if (d > KEEP) {
      const k = PULL * dt * (d > 9 ? 2.2 : 1);
      v.pos.x += (dx / d) * k;
      v.pos.z += (dz / d) * k;
    } // drawn in toward him, hand over hand
  }
  for (const c of [G.player, ...G.allies]) if (c && !c.snared && c.pinK > 0.001 && !c.root.visible) c.pinK = 0;
}
// Where every line goes, from the hands it is in as they are in this frame.
export function drawSnares() {
  for (const c of LIVE) lays(c);
  for (const c of SPENT) c.line.lies(c.u < 0.16 ? 0 : sstep((c.u - 0.16) / 0.84), c.aim.x, c.aim.z);
  for (const s of HELD) {
    tighten(s);
    s.ring.updateWorldMatrix(true, false);
    tA.set(0.27, 0, 0).applyMatrix4(s.ring.matrixWorld);
    s.line.taut(tA, 0.06 + 0.3 * clamp(1 - s.t / 0.3, 0, 1) * (1 - s.jerk), s.jerk);
  }
}
export function clearSnares() {
  for (const c of [...LIVE, ...SPENT]) drop(c.line);
  LIVE.length = SPENT.length = 0;
  for (const s of HELD) {
    drop(s.ring);
    drop(s.line);
    s.victim.snared = 0;
    if (s.holder.tow === s) s.holder.tow = null;
  }
  HELD.length = 0;
}
