import * as T from 'three';
import { G } from '../core/game.js';
import { PI, wrap, damp, rnd, sstep, lerp } from '../core/util.js';
import { clampCamera, indoors, TALL, roomFor } from './level.js';
import { round, turned } from './sight.js';

// Third-person camera: free orbit that drifts behind the runner, a lock-on
// framing that keeps both fighters in view, and fixed shots for cutscenes.
export const cam = {
  yaw: PI,
  pitch: 0.3,
  pos: new T.Vector3(0, 3, -8),
  look: new T.Vector3(0, 1.2, 0),
  manualT: -9,
  zoom: 1,
  zoomT: 0,
  cine: null,
};
const cDes = new T.Vector3(),
  cLook = new T.Vector3();

// Hold a fixed shot; with dur > 0 it eases there from wherever the camera is.
// The grammar for cutscenes (direction pass, Dec 2026, section 2.1). `o` is optional, and the old two-call idiom
// (`shot(a, b); shot(c, d, secs)`: a cut, then a drift) works as it did.
//   o.ease: 'smooth' (the default), 'in', 'out', 'linear'. A push-in eases out; a reveal eases in and out.
//   o.lens: a multiplier on the screen's own field of view (54 wide, 66 upright): 0.6 to 0.75 a long lens, 1.2 a wide one.
//   o.hand: handheld drift, 0.01 to 0.04: slow sines on position and look, never per-frame noise. For tense scenes only.
// A cut (dur 0) with no lens or hand given has neither; a move (dur > 0) keeps what the shot before it had.
//   cam.hold(pos, look, o): a lock-off. The default for dialogue.
//   cam.pan(pos, look0, look1, dur, o): the camera stays and the look turns: a reveal.
//   cam.follow(fig, off, lookOff, o): worked out each frame from a figure: off and lookOff are [x, y, z] from its feet in the
//     world, or with o.facing [to its left, up, ahead]; o.dur eases in from the shot before.
// Rules: lock off unless something motivates a move; one push-in a scene at most; cut on action; consequence wide, intent
// close; hold 1.5 to 3 s after the last line before a fade.
const EASES = { smooth: sstep, in: (u) => u * u, out: (u) => 1 - (1 - u) * (1 - u), linear: (u) => u };
cam.lens = 1;
cam.hand = 0;
cam.shot = (pos, look, dur = 0, o = {}) => {
  cam.swing = null;
  cam.cine = {
    p0: cam.pos.clone(),
    l0: cam.look.clone(),
    p1: new T.Vector3(...pos),
    l1: new T.Vector3(...look),
    t: 0,
    dur,
    ease: EASES[o.ease] || sstep,
    k0: cam.lens,
    k1: o.lens ?? (dur ? cam.lens : 1),
    h0: cam.hand,
    h1: o.hand ?? (dur ? cam.hand : 0),
  };
  if (!dur) {
    cam.pos.copy(cam.cine.p1);
    cam.look.copy(cam.cine.l1);
    cam.lens = cam.cine.k1;
    cam.hand = cam.cine.h1;
  }
};
cam.hold = (pos, look, o) => cam.shot(pos, look, 0, o);
cam.pan = (pos, look0, look1, dur, o) => {
  cam.shot(pos, look0, 0, o);
  cam.shot(pos, look1, dur, o);
};
cam.follow = (fig, off, lookOff, o = {}) => {
  cam.shot(cam.pos.toArray(), cam.look.toArray(), o.dur || 0, o);
  cam.cine.follow = { fig, off, lookOff, facing: !!o.facing };
  if (!o.dur) {
    cam.cine.dur = 0;
    followTo(cam.cine);
    cam.pos.copy(cam.cine.p1);
    cam.look.copy(cam.cine.l1);
  }
};
function followTo(c) {
  const { fig, off, lookOff, facing } = c.follow,
    s = facing ? Math.sin(fig.face) : 0,
    k = facing ? Math.cos(fig.face) : 1,
    at = (v, [x, y, z]) =>
      v.set(fig.pos.x + (facing ? k * x + s * z : x), fig.pos.y + y, fig.pos.z + (facing ? -s * x + k * z : z));
  at(c.p1, off);
  at(c.l1, lookOff);
}
const fovOf = (k) => (innerWidth < innerHeight ? 66 : 54) * k,
  setLens = (k) => {
    const f = fovOf(k),
      c = G.camera;
    if (c && Math.abs(c.fov - f) > 0.01) {
      c.fov = f;
      c.updateProjectionMatrix();
    }
  };
let ct = 0;
const wob = (a, b, ph) => Math.sin(ct * 6.283 * a + ph) + 0.6 * Math.sin(ct * 6.283 * b + ph * 2.3);
cam.release = () => {
  cam.cine = null;
  cam.lens = 1;
  cam.hand = 0;
};
// The lock button with nothing to lock on to (owner, 30 Nov 2026): swing round behind him, to the way his body faces, in about a
// quarter of a second. Moving the camera by hand calls it off.
cam.recenter = () => {
  cam.swing = { yaw: G.player.face + PI, t: G.time };
};
// Behind him, or (yaw) on a given side of him, for when what is behind him is a wall or a gate leaf.
// dur: ease there from the shot on screen instead of cutting (a hand-over that should not jump: the picket's drill).
cam.behind = (yaw, dur = 0) => {
  const p0 = cam.pos.clone(),
    l0 = cam.look.clone(),
    k0 = cam.lens;
  cam.cine = null;
  cam.lens = 1;
  cam.hand = 0;
  cam.swing = null;
  cam.blend = null;
  cam.yaw = yaw == null ? G.player.face + PI : yaw;
  cam.pitch = 0.3;
  updateCamera(0, true);
  if (dur > 0) cam.blend = { p0, l0, k0, t: 0, dur };
};
const bP = new T.Vector3(),
  bL = new T.Vector3();
// what `round` is asked each frame where a tall thing stands (the waystation's well house)
const ASK = {
  things: TALL,
  who: null,
  to: null,
  y: 0,
  reach: 0,
  rise: 0,
  yaw: 0,
  goal: null,
  rate: 0,
  cross: false,
  half: 1,
  roomy: roomFor,
};
function clearOf(p, to, y, out, goal, rate, cross, snap) {
  ASK.who = p.pos;
  ASK.to = to;
  ASK.y = y;
  ASK.reach = Math.cos(cam.pitch) * out;
  ASK.rise = Math.sin(cam.pitch) * out;
  ASK.yaw = cam.yaw;
  ASK.goal = goal;
  ASK.rate = rate;
  ASK.cross = cross;
  ASK.half = 0.55 * Math.tan((fovOf(1) * PI) / 360) * (innerWidth / innerHeight);
  const r = round(ASK);
  if (snap && r.shut && r.goal !== null) cam.yaw = r.goal;
  return r;
}

export function updateCamera(dt, snap) {
  const camera = G.camera,
    sh = G.shake;
  if (cam.cine) {
    cam.blend = null;
    const c = cam.cine;
    c.t += dt;
    ct += dt;
    const u = c.dur ? c.ease(Math.min(1, c.t / c.dur)) : 1;
    if (c.follow) followTo(c);
    cam.pos.lerpVectors(c.p0, c.p1, u);
    cam.look.lerpVectors(c.l0, c.l1, u);
    cam.lens = lerp(c.k0, c.k1, u);
    cam.hand = lerp(c.h0, c.h1, u);
    setLens(cam.lens);
    // Shake in a scene is weight, not video jitter: a few quick sines under the same G.shake (play's own shake, below, is untouched).
    // Handheld is slower and stays: the camera breathes, and the look wanders a little more than the body.
    const h = cam.hand,
      sx = sh * 0.8 * wob(9.1, 13.3, 0.4) + h * wob(0.37, 0.83, 1.1),
      sy = sh * 0.8 * wob(11.2, 8.3, 2.0) + h * wob(0.53, 1.07, 2.9),
      sz = sh * 0.8 * wob(10.3, 13.9, 4.1) + h * wob(0.31, 0.71, 4.4);
    camera.position.set(cam.pos.x + sx, cam.pos.y + sy, cam.pos.z + sz);
    if (h) {
      cLook.set(
        cam.look.x + h * 1.6 * wob(0.43, 0.97, 5.2),
        cam.look.y + h * 1.6 * wob(0.61, 1.13, 0.7),
        cam.look.z + h * 1.6 * wob(0.29, 0.89, 3.3),
      );
      camera.lookAt(cLook);
    } else camera.lookAt(cam.look);
    return;
  }
  setLens(1);
  const p = G.player,
    portrait = innerWidth < innerHeight;
  let dist = portrait ? 5.6 : 4.6;
  cam.zoomT -= dt;
  cam.zoom = damp(cam.zoom, cam.zoomT > 0 ? 0.68 : 1, cam.zoomT > 0 ? 10 : 4, dt);
  if (p.lock) {
    cam.swing = null;
    const dx = p.lock.pos.x - p.pos.x,
      dz = p.lock.pos.z - p.pos.z,
      d = Math.hypot(dx, dz);
    // Behind him and a little to one side. Where a tall thing stands (the waystation's well house) the heading goes round
    // it, and looks nearer to him the farther aside it is: `round` says where and how fast, and nothing else turns it.
    let goal = Math.atan2(-dx, -dz) + 0.36 * (portrait ? 0.5 : 1),
      rate = d < 1.5 ? 1.5 : 5,
      k = 0.4,
      near = null;
    if (TALL.length) {
      const r = clearOf(p, p.lock.pos, 1.25, (dist + Math.min(3.5, d * 0.42)) * cam.zoom, goal, rate, true, snap);
      goal = r.goal;
      rate = r.rate;
      k = r.k;
      near = r;
    }
    cam.yaw = near ? turned(cam.yaw, goal, rate, dt, near.least, near.most) : turned(cam.yaw, goal, rate, dt);
    cam.pitch = damp(cam.pitch, 0.32, 4, dt);
    dist += Math.min(3.5, d * 0.42);
    cLook.set(p.pos.x + dx * k, 1.25 + lerp(p.pos.y, p.lock.pos.y, k), p.pos.z + dz * k);
  } else {
    const sp = Math.hypot(p.vel.x, p.vel.z),
      sw = cam.swing;
    // a heading it is drawn to (`goal`, at `rate`): behind him at once when the player asks, or slowly as he runs
    let goal = null,
      rate = 0,
      near = null;
    if (sw && cam.manualT > sw.t) cam.swing = null;
    else if (sw && G.time - sw.t > 0.8)
      cam.swing = null; // (against a wall it can't get all the way round)
    else if (sw) {
      goal = sw.yaw;
      rate = 14;
    } else if (p.state === 'hush' && G.time - cam.manualT > 0.5) {
      // a man taken from behind (stealth.js): a little way round to his sword side, or his own back hides it. It stays there.
      const off = wrap(cam.yaw - p.face - PI);
      if (Math.abs(off) < 0.8) {
        goal = p.face + PI + (off < -0.3 ? -0.8 : 0.8);
        rate = 3.2;
      }
    } else if (sp > 1.5 && G.time - cam.manualT > 1.1 && p.state === 'loco') {
      const to = Math.atan2(p.vel.x, p.vel.z) + PI;
      if (Math.abs(wrap(to - cam.yaw)) < 2.5) {
        goal = to;
        rate = 1.5;
      }
    }
    if (TALL.length) {
      const r = clearOf(p, null, 1.3, dist * cam.zoom, goal, rate, !!cam.swing, snap);
      goal = r.goal;
      rate = r.rate;
      near = r;
    }
    const df = goal === null ? 0 : wrap(goal - cam.yaw);
    cam.yaw = near ? turned(cam.yaw, goal, rate, dt, near.least, near.most) : turned(cam.yaw, goal, rate, dt);
    if (cam.swing) {
      cam.pitch = damp(cam.pitch, 0.3, 14, dt);
      if (Math.abs(df) < 0.01) cam.swing = null;
    }
    cLook.set(p.pos.x, 1.3 + p.pos.y, p.pos.z);
  }
  dist *= cam.zoom;
  const cp = Math.cos(cam.pitch);
  cDes.set(
    cLook.x + Math.sin(cam.yaw) * cp * dist,
    cLook.y + Math.sin(cam.pitch) * dist,
    cLook.z + Math.cos(cam.yaw) * cp * dist,
  );
  const ax = cDes.x - cLook.x,
    az = cDes.z - cLook.z;
  clampCamera(cDes, cLook, snap);
  // Indoors a wall may have turned the camera aside (hallCam). The yaw follows where it really is, so the mouse always starts
  // from what is on screen: turning away from the wall moves the camera at once, and turning into it is a soft stop.
  if (indoors() && !p.lock && !cam.swing && (cDes.x - cLook.x !== ax || cDes.z - cLook.z !== az)) {
    const df = wrap(Math.atan2(cDes.x - cLook.x, cDes.z - cLook.z) - cam.yaw);
    cam.yaw += df * (snap ? 1 : 1 - Math.exp(-6 * dt));
  }
  // Indoors the camera sometimes has to cross over to his other side (his back to a wall, and the spot it held no longer
  // fits): it goes over his head, and a little slower, instead of whipping through him in a tenth of a second.
  let rate = 11;
  if (indoors() && !snap) {
    const gap = Math.hypot(cDes.x - cam.pos.x, cDes.z - cam.pos.z);
    if (gap > 2.5) {
      cDes.y += Math.min(1.2, (gap - 2.5) * 0.25);
      rate = 6;
    }
  }
  cam.pos.lerp(cDes, snap ? 1 : 1 - Math.exp(-rate * dt));
  cam.look.lerp(cLook, snap ? 1 : 1 - Math.exp(-13 * dt));
  const b = cam.blend;
  bP.copy(cam.pos);
  bL.copy(cam.look);
  if (b) {
    b.t += dt;
    const u = sstep(Math.min(1, b.t / b.dur));
    bP.lerpVectors(b.p0, cam.pos, u);
    bL.lerpVectors(b.l0, cam.look, u);
    setLens(lerp(b.k0, 1, u));
    if (u >= 1) cam.blend = null;
  } // (cam.behind with a duration: from the last shot to the chase camera, which goes on following him meanwhile)
  camera.position.set(
    bP.x + rnd(-sh, sh),
    Math.max(0.35 + (G.level ? G.level.height(bP.x, bP.z) : 0), bP.y + rnd(-sh, sh)),
    bP.z + rnd(-sh, sh),
  );
  camera.lookAt(bL);
}
