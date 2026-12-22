import * as T from 'three';
import { G } from '../core/game.js';
import { SFX } from '../core/audio.js';
import { PI, clamp, lerp, rnd } from '../core/util.js';
import { toon } from '../gfx/materials.js';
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
  mCord = null,
  mKnot = null;
const mats = () => {
  if (!mCord) {
    mCord = toon(0xffffff, { vertexColors: true });
    mKnot = toon(0xd9cfb4);
  }
};
const band = (g, f) => {
  const p = g.attributes.position,
    n = p.count,
    a = new Float32Array(n * 3),
    c = new T.Color();
  for (let i = 0; i < n; i++) {
    c.set(f(p.getX(i), p.getY(i), p.getZ(i)) ? 0x4a3524 : 0x17130f).toArray(a, i * 3);
  }
  g.setAttribute('color', new T.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
};
// A length of it between two points: one unit long along +y, scaled to the span (its bands stretch with it, as a rope's lay does)
// with a pale knot at each third.
export function cord(r = 0.026) {
  mats();
  gLine ||= band(
    new T.CylinderGeometry(1, 1, 1, 6, 16).translate(0, 0.5, 0),
    (x, y) => Math.floor(y * 16 + 0.5) % 2 === 0,
  );
  gKnot ||= new T.IcosahedronGeometry(1, 0);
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
// The loop at its end: a ring of the same cord with the weighted knot on it. Lying flat it is in the xz plane.
export function loopOf(R = 0.3, r = 0.026) {
  mats();
  gLoop ||= band(
    new T.TorusGeometry(1, 0.085, 6, 22).rotateX(PI / 2),
    (x, y, z) => Math.floor((Math.atan2(z, x) / PI + 1) * 9) % 2 === 0,
  );
  gKnot ||= new T.IcosahedronGeometry(1, 0);
  const g = new T.Group(),
    m = new T.Mesh(gLoop, mCord);
  m.scale.setScalar(R);
  m.castShadow = true;
  g.add(m);
  const w = new T.Mesh(gKnot, mKnot);
  w.scale.setScalar(r * 2.6);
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
// he has taken. Nobody says what it is. (Any figure: an Enemy of the type gets it as he is built, a stage's Extra by hand.)
export function tally(c) {
  mats();
  const J = c.rig.J,
    hank = new T.Group();
  for (let i = 0; i < 4; i++) {
    const l = loopOf(0.15, 0.022);
    l.children[1].visible = i === 3;
    l.rotation.set(PI / 2 + rnd(-0.12, 0.12), 0, rnd(-0.1, 0.1));
    l.position.set(0, -0.02 * i, 0.012 * i);
    hank.add(l);
  }
  hank.position.set(0.21, -0.1, 0.04);
  hank.rotation.y = PI / 2;
  J.hips.add(hank);
  const a = new T.Vector3(0.17, 0.22, 0.13),
    b = new T.Vector3(-0.16, -0.12, 0.15),
    s = cord(0.014);
  s.span(a, b);
  s.children[1].visible = s.children[2].visible = false;
  J.chest.add(s);
  gKnot ||= new T.IcosahedronGeometry(1, 0);
  for (let i = 0; i < 7; i++) {
    const k = new T.Mesh(gKnot, mKnot);
    k.scale.setScalar(0.026);
    k.position.lerpVectors(a, b, (i + 0.6) / 7.4);
    k.position.z += 0.012;
    J.chest.add(k);
  }
  c.hank = hank;
  return c;
}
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
  tC = new T.Vector3();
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
  victim.rig.J.chest.add(ring);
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
