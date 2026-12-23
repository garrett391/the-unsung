import * as T from 'three';
import { G } from '../core/game.js';
import { SFX } from '../core/audio.js';
import { rnd } from '../core/util.js';
import { toon } from '../gfx/materials.js';
import { FX } from '../gfx/fx.js';
import { javelinG, spearheadG } from './gear.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Javelins (owner, Nov 2026: the swarms needed something besides more blades; projectiles were on his list).
// A skirmisher (TYPES.skirmisher) throws one at the end of its wind-up; it flies on a real arc, led a little toward where
// the target is going, and can hit whoever is in its way: the captain or one of the line, never another raider.
// The captain stops it like any blow: a raised shield facing it blocks it (it costs stamina), a parry knocks it aside,
// a roll's invulnerability lets it pass. One that misses sticks in the ground for a while.
// `throwJavelin(from, target, dmg, speed)` launches one; `updateMissiles(dt)` runs them (main loop); `clearMissiles()` on a reset.
//
// Throwing them back (owner, 28 Nov 2026): a javelin lying on the ground near him (stuck in it, or knocked down flat) can be
// picked up and thrown, in one press and one motion (Player 'jav'). A prompt over it, and on a touch screen a THROW button,
// show only while one is in reach (hud.js). A parried javelin is knocked down at his feet point first, ready to throw: a good
// parry earns the throw. No catching in flight (his hands are full, and the timing would be hard to read on a phone).
// One he throws (`friendly`) hits raiders, never anyone on his side.
//   nearJavelin(p)              the nearest one lying within his reach of p, or null
//   takeJavelin(s)              lifts it off the ground: its mesh, now his to carry (the Player moves it with his hand)
//   loose(mesh, from, target)   lets it fly from the point `from` at a foe (or at a point, a Vector3)
//   drop(mesh)                  lets go of it unthrown (he was struck): it falls and lies there, and can be picked up again

const GRAV = 13,
  SPEED = 17.5,
  LIVE = [],
  STUCK = [],
  REACH = 2.1,
  LIE = 10;
G.missiles = LIVE;
G.stuck = STUCK; // (for the tests)
// His throw: it hits hard, breaks a guard and staggers anything, and usually kills a thrower outright.
export const JAV = { key: 'jav', dmg: 46, knock: 9, poise: 9, stop: 0.09, heavy: 1, missile: true };
let geo = null,
  mat = null,
  held = null;
// The same javelin a skirmisher has in his hand (gear.js), in one plain mesh: its colours are laid on its points (wood, hide, iron, and
// the rag at its tail). Its point is +z, its origin 40 cm behind the tip, and it is bound at its middle, where he takes hold of it (Player).
const COLOURS = { wood: 0x7a5634, hide: 0x3a2c22, iron: 0xc9ccd2, rag: 0x8a3226 };
const bare = (g, colours) => {
  const n = g.attributes.position.count,
    t = g.attributes.aTint,
    c = new Float32Array(n * 3),
    col = new T.Color(),
    b = new T.BufferGeometry();
  for (let i = 0; i < n; i++)
    col
      .set(colours[t ? t.getX(i) : 0])
      .multiplyScalar(t ? t.getW(i) / 200 : 1)
      .toArray(c, i * 3);
  b.setAttribute('position', g.attributes.position.clone());
  b.setAttribute('normal', g.attributes.normal.clone());
  b.setAttribute('color', new T.BufferAttribute(c, 3));
  b.setIndex([...g.index.array]);
  return b;
};
const shaftOf = ({ wood, hide }) => bare(javelinG(-0.88, 0.705), [wood, hide]),
  headOf = ({ iron }) => bare(spearheadG(0.705), [iron]),
  ragOf = ({ rag }) => {
    const g = new T.BoxGeometry(0.006, 0.05, 0.14).translate(0, 0, -0.8);
    return mergeGeometries([bare(g, [rag]), bare(g.clone().rotateZ(Math.PI / 2), [rag])]);
  };
const plain = (g) => {
  mat ??= toon(0xffffff, { vertexColors: true });
  const m = new T.Mesh(g, mat);
  m.castShadow = true;
  return m;
};
const make = () => {
  geo ??= mergeGeometries([shaftOf(COLOURS), headOf(COLOURS), ragOf(COLOURS)]).translate(0, 0, -0.5);
  const m = plain(geo);
  G.scene.add(m);
  return m;
};
export const javelinMesh = () => make(); // (a stage's own: one stuck in a man or in a wagon's side; its point is +z, its tip 40 cm from its origin)
// One snapped in two behind his hand, its halves lying as they were let fall (`blood`: it has been pulled out of somebody). The front half
// is at the origin with its point toward +z, and each half ends in a splinter.
export function brokenJavelin(blood) {
  const g = new T.Group(),
    colours = blood ? { ...COLOURS, iron: 0x5a201a } : COLOURS;
  const half = (side, ...more) => {
    const s = shaftOf(colours),
      p = s.attributes.position,
      at = -0.12,
      over = (i) => (at - p.getZ(i)) * side, // (how far past the break it is)
      past = Array.from({ length: p.count }, (_, i) => over(i)),
      first = Math.min(...past.filter((d) => d > 0)) + 1e-4;
    // (the first ring past the break is brought back to it, ragged; the rest of it goes to the end of a splinter)
    past.forEach((d, i) => {
      if (d <= 0) return;
      if (d < first) p.setZ(i, at - side * (0.012 + 0.012 * Math.sin(3 * Math.atan2(p.getY(i), p.getX(i)))));
      else p.setXYZ(i, 0.006 * side, 0.005, at - 0.055 * side);
    });
    s.computeVertexNormals();
    return plain(mergeGeometries([s, ...more]).translate(0, 0, -at));
  };
  const front = half(1, headOf(colours)),
    back = half(-1, ragOf(colours));
  back.position.set(0.2, 0, -0.12);
  back.rotation.y = -0.5;
  g.add(front, back);
  return g;
}
const tmp = new T.Vector3(),
  tmp2 = new T.Vector3(),
  tmp3 = new T.Vector3(),
  look = new T.Vector3();

// The velocity that carries a javelin from o to the point `up` above pos (led by `lead` of where vel will take it), at speed sp.
const aimAt = (o, pos, vel, sp, lead, up) => {
  const aim = tmp.set(pos.x, pos.y + up, pos.z);
  const dx = aim.x - o.x,
    dz = aim.z - o.z,
    D = Math.hypot(dx, dz) || 0.001,
    tf = D / sp;
  if (vel) {
    aim.x += vel.x * tf * lead;
    aim.z += vel.z * tf * lead;
  } // a little lead: running straight across him is not safe, rolling is
  const ax = aim.x - o.x,
    az = aim.z - o.z,
    D2 = Math.hypot(ax, az) || 0.001,
    t2 = D2 / sp;
  return new T.Vector3((ax / D2) * sp, (aim.y - o.y + 0.5 * GRAV * t2 * t2) / t2, (az / D2) * sp);
};

export function throwJavelin(from, target, dmg, sp = SPEED) {
  const o = from.rig.wTip.getWorldPosition(new T.Vector3());
  o.y = Math.max(o.y, from.pos.y + 1.6 * from.scale);
  const v = aimAt(o, target.pos, target.vel, sp, 0.55, 1.15);
  const mesh = make();
  mesh.position.copy(o);
  LIVE.push({ mesh, pos: o, vel: v, dmg, from, at: target, age: 0, spent: false });
  SFX.swing(1.15);
  G.emit('javelin', { from });
}

// Who a raider's javelin can hit: the captain and the soldiers of the line who are on their feet. Who his can: the raiders.
const targets = () => {
  const out = [];
  const P = G.player;
  if (P && !P.dead) out.push(P);
  for (const a of G.allies) if (a.soldier && !a.out && a.root.visible) out.push(a);
  return out;
};
const foes = () => G.enemies.filter((e) => !e.dead && e.root.visible && e.state !== 'spawn');
const near = (p, c) => {
  const b = c.pos.y + (c.yoff || 0),
    y0 = b + 0.35,
    y1 = b + 1.75 * c.scale,
    cy = Math.min(y1, Math.max(y0, p.y));
  return Math.hypot(p.x - c.pos.x, p.z - c.pos.z) < 0.48 * c.scale && Math.abs(p.y - cy) < 0.2;
};

export function nearJavelin(p, r = REACH) {
  let b = null,
    bd = r;
  for (const s of STUCK) {
    const d = Math.hypot(s.at.x - p.x, s.at.z - p.z);
    if (d < bd) {
      bd = d;
      b = s;
    }
  }
  return b;
}
export function takeJavelin(s) {
  const i = STUCK.indexOf(s);
  if (i >= 0) STUCK.splice(i, 1);
  if (!s.mesh.parent) G.scene.add(s.mesh);
  held = s.mesh;
  return s.mesh;
} // (put back if it ran out of time as his hand reached it)
export function loose(mesh, from, target, sp = 21) {
  held = null;
  const pt = !!target.isVector3,
    o = from.clone();
  const v = aimAt(o, pt ? target : target.pos, pt ? null : target.vel, sp, 0.45, pt ? 0 : 1.1 * target.scale);
  mesh.position.copy(o);
  LIVE.push({
    mesh,
    pos: o,
    vel: v,
    dmg: JAV.dmg,
    from: G.player,
    at: pt ? null : target,
    age: 0,
    spent: false,
    friendly: true,
  });
  SFX.swing(1.35);
  G.emit('throwback', { at: pt ? null : target });
}
export function drop(mesh) {
  held = null;
  LIVE.push({
    mesh,
    pos: mesh.position.clone(),
    vel: new T.Vector3(rnd(-1, 1), 1.2, rnd(-1, 1)),
    dmg: 0,
    from: null,
    at: null,
    age: 0,
    spent: true,
    friendly: true,
    spin: rnd(8, 12),
  });
}

export function updateMissiles(dt) {
  const P = G.player;
  for (let i = LIVE.length - 1; i >= 0; i--) {
    const j = LIVE[i];
    j.age += dt;
    let done = false;
    for (let s = 0, n = 3, h = dt / n; s < n && !done; s++) {
      // three small steps a frame: a javelin covers half a metre a frame on a slow phone
      j.vel.y -= GRAV * h;
      j.pos.addScaledVector(j.vel, h);
      if (!j.spent && j.friendly)
        for (const e of foes()) {
          // his: into a raider, who is his now
          if (!near(j.pos, e)) continue;
          const by = { pos: tmp2.copy(j.pos).addScaledVector(j.vel, -0.25), missile: true },
            r = e.takeHit(JAV, by, JAV.dmg);
          e.mark = null;
          e.mineT = G.time + 6;
          G.emit('landed', { enemy: e, atk: JAV, result: r });
          j.mesh.visible = false;
          done = true;
          break;
        }
      else if (!j.spent)
        for (const c of targets()) {
          if (!near(j.pos, c)) continue;
          // the thrower stands in for "who struck": its position gives the blow's direction, and a parry knocks the javelin aside instead of stunning him
          const by = {
            pos: tmp2.copy(j.pos).addScaledVector(j.vel, -0.25),
            parried: () => {},
            type: j.from.type,
            scale: j.from.scale,
            missile: true,
          };
          const r = c === G.player ? c.receive(by, j.dmg) : c.receive(by, j.dmg * 0.8);
          if (r === 'miss') continue; // rolled through it (or nothing lands while someone talks): it flies on
          if (r === 'hit') {
            j.mesh.visible = false;
            done = true;
            break;
          }
          j.spent = true;
          if (r === 'parry' && c === G.player) {
            // knocked down at his feet, point first, a little to one side: his to throw back
            const f = c.fwd(tmp3),
              sd = Math.random() < 0.5 ? -1 : 1,
              tx = c.pos.x + f.x * 1.0 - f.z * sd * 0.35,
              tz = c.pos.z + f.z * 1.0 + f.x * sd * 0.35,
              gy = G.level.height(tx, tz),
              t = 0.5;
            j.up = true;
            j.vel.set((tx - j.pos.x) / t, (gy - j.pos.y + 0.5 * GRAV * t * t) / t, (tz - j.pos.z) / t);
            G.emit('javParried', {});
            break;
          }
          // stopped by a shield: it glances off, end over end, and drops
          j.vel.set(-j.vel.x * 0.18 + rnd(-1.5, 1.5), 3.2, -j.vel.z * 0.18 + rnd(-1.5, 1.5));
          j.spin = rnd(10, 16) * (Math.random() < 0.5 ? -1 : 1);
          break;
        }
      const gy = G.level.height(j.pos.x, j.pos.z);
      if (!done && j.pos.y <= gy + 0.05) {
        // into the ground
        const flat = j.spent && !j.up;
        if (flat) {
          j.pos.y = gy + 0.03;
          j.mesh.position.copy(j.pos);
          j.mesh.rotation.set(0, Math.random() * 6.3, 0);
        } // (it lies along its own length)
        else {
          j.pos.y = gy + 0.05;
          j.mesh.position.copy(j.pos);
          look.copy(j.pos).add(j.vel);
          j.mesh.lookAt(look);
          j.mesh.translateZ(-0.35);
        } // sunk head first
        if (!flat) SFX.stick();
        FX.dust.emit(tmp.copy(j.pos).setY(gy + 0.05), 6, 1.4, 0xb8a37c, 0.5, { flat: 1, grav: -1, spread: 0.2 });
        j.mesh.updateMatrixWorld();
        const at = j.mesh.localToWorld(new T.Vector3(0, 0, -0.5));
        at.y = gy; // (where it is reached for: the middle of the shaft)
        STUCK.push({ mesh: j.mesh, t: LIE, at, glint: rnd(0, 0.5) });
        LIVE.splice(i, 1);
        done = 2;
        break;
      }
    }
    if (done === 2) continue; // lying on the ground now (moved to STUCK)
    if (done || j.age > 6) {
      G.scene.remove(j.mesh);
      LIVE.splice(i, 1);
      continue;
    }
    j.mesh.position.copy(j.pos);
    if (j.spent && !j.up) {
      j.mesh.rotation.x += j.spin * dt;
    } else {
      look.copy(j.pos).add(j.vel);
      j.mesh.lookAt(look);
    }
  }
  if (STUCK.length > 14) G.scene.remove(STUCK.shift().mesh); // (never too many lying about)
  for (let i = STUCK.length - 1; i >= 0; i--) {
    const s = STUCK[i];
    s.t -= dt;
    if (s.t <= 0) {
      G.scene.remove(s.mesh);
      STUCK.splice(i, 1);
      continue;
    }
    // one in reach of a few strides catches the light now and then at its butt, so it is seen lying there
    if (P && !P.dead && (s.glint -= dt) <= 0) {
      s.glint = rnd(0.5, 0.8);
      if (Math.hypot(s.at.x - P.pos.x, s.at.z - P.pos.z) < 9)
        FX.sparks.emit(s.mesh.localToWorld(tmp3.set(0, 0, -1.25)), 1, 0.2, 0xffe2a0, 0.5, { grav: 0, boost: 1.6 });
    }
  }
}

export function clearMissiles() {
  for (const j of LIVE) G.scene.remove(j.mesh);
  for (const s of STUCK) G.scene.remove(s.mesh);
  LIVE.length = 0;
  STUCK.length = 0;
  if (held) {
    G.scene.remove(held);
    held = null;
  }
}
