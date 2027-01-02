import * as T from 'three';
import { G } from '../core/game.js';
import { SFX } from '../core/audio.js';
import { PI, clamp, lerp, rnd } from '../core/util.js';
import { toon } from '../gfx/materials.js';
import { outermost, paintingOf } from '../gfx/figure.js';
import { FX } from '../gfx/fx.js';
import { CL } from './anim.js';
import { OBSTACLES } from '../world/level.js';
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
//   cord(), loopOf(), tally(c) the pieces, for a stage's own roping (the boy hauled off) and for dressing a figure as a tallyman
// Held (`snared` on the victim, the Player or an Ally): the arms are pinned (Char.apply, `pinK`), he can't strike, guard or roll,
// and he is drawn slowly toward the man on the other end (`tow` on the holder, an Enemy state). It ends when the player breaks it
// (the holder is jerked off balance and stands open), when anyone lands a blow on the holder, when the holder falls, or, for a
// soldier, when he has worked loose by himself (a soldier is never held for good). Emits 'snared' and 'loosed'.
const LIVE = [],
  HELD = [];
G.snares = HELD;
G.casts = LIVE; // (for the tests)
export const NEED = 6; // Strike presses to break one line (owner's to tune)
const SPEED = 15,
  REACH = 1.15,
  PULL = 1.0,
  KEEP = 2.6;
let gLine = null,
  gLoop = null,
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
  gLine = turned(new T.CylinderGeometry(1, 1, 1, 7, 1, true).translate(0, 0.5, 0), (u, v) => [v * 22, u]);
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
// A length of it between two points: one unit long along +y, scaled to the span (its turns stretch with it), with a pale knot at each third.
export function cord(r = 0.026) {
  mats();
  const g = new T.Group(),
    m = new T.Mesh(gLine, mCord);
  m.scale.set(r, 1, r);
  m.castShadow = true;
  g.add(m);
  const kn = [1 / 3, 2 / 3].map(() => {
    const k = new T.Mesh(gKnot, mKnot);
    k.scale.setScalar(r * 1.9);
    g.add(k);
    return k;
  });
  const up = new T.Vector3(0, 1, 0),
    v = new T.Vector3();
  g.span = (a, b) => {
    const l = v.subVectors(b, a).length() || 0.001;
    g.position.copy(a);
    g.quaternion.setFromUnitVectors(up, v.multiplyScalar(1 / l));
    m.scale.y = l;
    kn.forEach((k, i) => {
      k.position.y = (l * (i + 1)) / 3;
    });
    g.visible = l > 0.05;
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
// The loop going round over a man's head (owner, 19 Dec 2026: it was "just a spinning circle above their head with no rope"): the
// ring, the cord from it down to the hand that swings it, and the rest of the cord from that hand to the hank at his hip.
// `spin(dt, rate)` turns it and lays the two cords again. Hidden as it is built.
export function whirlOf(c, R = 0.52) {
  const w = new T.Group(),
    ring = loopOf(R),
    lead = [0, 1, 2, 3].map(() => cord(0.019)),
    tail = cord(0.017),
    J = c.rig.J;
  for (const s of [...lead, tail]) s.children[1].visible = s.children[2].visible = false;
  w.add(ring, ...lead, tail);
  w.position.set(0.12, 2.28, 0.05);
  w.visible = false;
  c.root.add(w);
  const a = new T.Vector3(),
    b = new T.Vector3(),
    h = new T.Vector3(),
    k = new T.Vector3(),
    p = new T.Vector3(),
    q = new T.Vector3();
  w.spin = (dt, rate) => {
    J.hips.updateWorldMatrix(true, true);
    w.updateWorldMatrix(true, false);
    h.set(0, -0.09, 0).applyMatrix4(J.haR.matrixWorld);
    w.worldToLocal(h);
    ring.position.set(h.x * 0.8, Math.max(0, h.y + 0.34), h.z * 0.8);
    ring.rotation.y += dt * rate;
    ring.rotation.x = 0.16 * Math.sin(G.time * 7);
    ring.updateMatrix();
    a.set(R, 0, 0).applyMatrix4(ring.matrix);
    k.set(R * 0.2, -0.16, R * 0.62).applyMatrix4(ring.matrix);
    p.copy(h);
    for (let i = 1; i <= 4; i++) {
      const t = i / 4,
        s = 1 - t;
      q.set(
        s * s * h.x + 2 * s * t * k.x + t * t * a.x,
        s * s * h.y + 2 * s * t * k.y + t * t * a.y,
        s * s * h.z + 2 * s * t * k.z + t * t * a.z,
      );
      lead[i - 1].span(p, q);
      p.copy(q);
    } // (a rope, not a stick: it bows out behind the knot it is dragging round, and comes to the rim along it) /* (the ring goes round over the hand, not over the head: the cord runs up from the fist to its rim) */
    b.set(0.21, -0.1, 0.04).applyMatrix4(J.hips.matrixWorld);
    w.worldToLocal(b);
    tail.span(h, b);
  };
  w.spin(0, 0);
  return w;
}
// What marks a tallyman: a hank of the cord at his hip, and across his chest a cord strung with pale knots, one for each person
// he has taken (that one is part of what he wears: `tally` in his look, straps.js). Nobody says what it is. (Any figure: an Enemy of the
// type gets the hank as he is built, a stage's Extra by hand.)
export function tally(c) {
  mats();
  const hank = new T.Group(),
    m = new T.Mesh(gHank, mCord),
    w = new T.Mesh(gKnot, mKnot);
  m.castShadow = true;
  w.scale.setScalar(0.042);
  w.position.set(0.035, -0.2, 0.03);
  hank.add(m, w);
  hank.position.set(0.205, -0.1, 0.035);
  hank.rotation.set(0, PI / 2, 0);
  c.rig.J.hips.add(hank);
  c.hank = hank;
  return c;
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
  const loop = loopOf(0.34),
    line = cord();
  G.scene.add(loop, line);
  LIVE.push({
    from,
    at: target,
    o,
    aim: new T.Vector3(target.pos.x, 0, target.pos.z),
    u: 0,
    dur: clamp(from.dist(target) / SPEED, 0.28, 0.8),
    loop,
    line,
    spin: rnd(0, 6),
  });
  SFX.swing(0.6);
  G.emit('cast', { from, at: target });
}
const drop = (m) => {
  m.removeFromParent();
};
// The line takes: he is held.
function take(holder, victim) {
  const ring = loopOf(0.27),
    line = cord();
  ring.position.set(0, 0.04, 0);
  victim.rig.breast.add(ring);
  G.scene.add(line);
  const s = { holder, victim, ring, line, got: 0, t: 0, max: victim === G.player ? 12 : rnd(5.5, 8.5), jerk: 0 };
  HELD.push(s);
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
    const u = Math.min(1, c.u),
      gy = G.level.height(c.aim.x, c.aim.z) + 1.15 * (t.scale || 1);
    tA.set(lerp(c.o.x, c.aim.x, u), lerp(c.o.y, gy, u) + Math.sin(PI * u) * 0.9, lerp(c.o.z, c.aim.z, u));
    c.loop.position.copy(tA);
    c.loop.rotation.set(0.35 * Math.sin(c.spin + c.u * 9), c.spin + c.u * 14, 0);
    c.line.span(c.from.dead ? c.o : handOf(c.from, tB), tA);
    if (c.u < 1) continue;
    LIVE.splice(i, 1);
    drop(c.loop);
    drop(c.line);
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
    if (hit) take(c.from, t);
    else
      FX.dust.emit(tC.set(c.aim.x, G.level.height(c.aim.x, c.aim.z) + 0.05, c.aim.z), 5, 1.2, 0xb8a37c, 0.4, {
        flat: 1,
        grav: -1,
        spread: 0.2,
      });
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
    chestOf(v, tA);
    handOf(h, tB);
    if (s.jerk) tA.y += 0.05 * s.jerk;
    s.line.span(tB, tA);
  }
  for (const c of [G.player, ...G.allies]) if (c && !c.snared && c.pinK > 0.001 && !c.root.visible) c.pinK = 0;
}
export function clearSnares() {
  for (const c of LIVE) {
    drop(c.loop);
    drop(c.line);
  }
  LIVE.length = 0;
  for (const s of HELD) {
    drop(s.ring);
    drop(s.line);
    s.victim.snared = 0;
    if (s.holder.tow === s) s.holder.tow = null;
  }
  HELD.length = 0;
}
