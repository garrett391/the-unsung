// What the chapters share: the stage list, shots, lines, moving people, props, the shard, the squad and its looks.
// Moved whole from mission.js. A helper only one chapter uses lives in that chapter's file.
import * as T from 'three';
import { G } from '../core/game.js';
import { SFX, playMusic } from '../core/audio.js';
import { PI, clamp, lerp, wrap } from '../core/util.js';
import { ui } from '../ui/hud.js';
import { cam } from '../world/camera.js';
import { WAY, OBSTACLES } from '../world/level.js';
import { HALLS } from '../world/halls.js';
import { FORE } from '../world/forecourt.js';
import { FRONT } from '../world/front.js';
import { WASH } from '../world/wash.js';
import { HOLLOW } from '../world/hollow.js';
import { TENTS } from '../world/tents.js';
import { PZ, C, P as pose } from '../actors/anim.js';
import { shock } from '../gfx/fx.js';
import { shard } from '../gfx/shard.js';
import { coarse } from '../core/input.js';
import { CL } from '../actors/anim.js';
import { Extra } from '../actors/extra.js';
import { brokenJavelin } from '../actors/missile.js';
import { JI, bakeGear, jointedHand } from '../actors/rig.js';
import { deal } from '../actors/join.js';
import { knotted } from '../actors/snare.js';
import { GRIP } from '../actors/fingers.js';
import { shadeOf } from '../actors/wraps.js';
import { ON_GROUND } from '../gfx/decals.js';
import { LOOKS, TYPES, SQUAD, FACES, FACE } from '../actors/data.js';

// The campaign, as a list of stages: the prologue (the forecourt, the halls, the Glass Door, the walk back up, the road,
// the waystation, the muster), then the frontier (patrol, beacon, picket), the lost caravan and the tracks north, where Book One ends. Stage names are what saves store, so don't rename a checkpoint. A stage's run() is its script. setup() puts
// the world in the state the stage expects and is only used when starting there
// (first load, or retrying from a checkpoint).
export const STAGES = [];
export const stage = (name, o) => STAGES.push({ name, ...o });
// The first night at the ruins ('intro' to 'dawn', the old proof of concept) is out of the campaign (director's audit, Dec 2026,
// item 5): Book One ends at the tracks north. Its stages are kept here, unplayed, for Book Two to rewrite (the Narrows, the
// stretchers, the hold). A save that points into one of them continues at 'tracks' (main.js).
export const LATER = [];
export const later = (name, o) => LATER.push({ name, ...o });
export const TAP = coarse ? 'TAP TO CONTINUE' : 'CLICK OR PRESS SPACE';
export const live = () => G.enemies.filter((e) => !e.dead).length;
// Act I's music ("Beneath the Flagstones"): whatever is playing fades out, then it fades in and loops
// through the night. Every Act I stage asks for it, so a retry or CONTINUE has it too; asking while it plays does nothing.
// The lost caravan's own pair (owner, 21 Nov 2026): "Midday Vigil" from the picket through the search and the drover, then
// "The Unceasing Gait" from the first fight at the bend to the end of the chapter. Nothing from the Act I pair.
export const wash = (fight) => playMusic(fight ? 'gait' : 'vigil', { cross: 3, fade: 4, over: true });
export const actOne = (fight) => playMusic(fight ? 'granite' : 'flagstones', { cross: 3, fade: 4, over: true }); // the camp's music, or (fight) the night's fighting: from the first raiders until Vessa is driven off
// Turn the camera to something the player needs to know about (a wave coming in, where to go),
// hold on it for a moment, then hand it back. The captain can't act or be hurt meanwhile.
export async function glance(d, x, z, o = {}) {
  const P = G.player,
    was = P.controlEnabled,
    dx = P.pos.x - x,
    dz = P.pos.z - z,
    l = Math.hypot(dx, dz) || 1,
    back = Math.min(o.back || 9, l * 0.8);
  const p0 = cam.pos.toArray(),
    l0 = cam.look.toArray();
  P.controlEnabled = false;
  P.inv = Math.max(P.inv, 3.8);
  G.cinematic = true;
  ui.cinematic(true);
  const cx = x + (dx / l) * back - (dz / l) * 2.2,
    cz = z + (dz / l) * back + (dx / l) * 2.2,
    gh = G.level.height; // (heights are above the ground there: it is not flat everywhere)
  cam.shot(o.from || [cx, (o.h || 3.2) + Math.max(gh(cx, cz), gh(x, z)), cz], [x, (o.y || 1.3) + gh(x, z), z], 0.9); // o.from: a fixed camera position, where the usual one could land inside something
  await d.wait(o.hold || 1.9);
  cam.shot(p0, l0, 0.6);
  await d.wait(0.6);
  cam.release();
  G.cinematic = false;
  ui.cinematic(false);
  P.controlEnabled = was;
  P.buf.a = '';
}

// The lighter way to show him something, for where he stands in the same room with it: the play camera itself comes round him
// until the place is before him, he turns to it, and control comes back with the camera there. One turn and no flight, the
// shorter way round, and slow enough to follow (at most about 100 degrees a second). `hold`: how long it rests before he has control.
export async function faceTo(d, x, z, o = {}) {
  const P = G.player,
    was = P.controlEnabled,
    to = Math.atan2(P.pos.x - x, P.pos.z - z),
    aside = innerWidth < innerHeight ? 0.2 : 0.34, // (a little to one side of him, or he stands before what is to be seen)
    y0 = cam.yaw,
    [a, b] = [wrap(to + aside - y0), wrap(to - aside - y0)],
    turn = Math.abs(a) < Math.abs(b) ? a : b,
    dur = 0.45 + Math.abs(turn) * 0.72,
    p0 = cam.pitch;
  P.controlEnabled = false;
  P.lock = null;
  P.inv = Math.max(P.inv, dur + (o.hold || 0.7) + 1.2);
  G.cinematic = true;
  ui.cinematic(true);
  cam.swing = null;
  P.stepRound = true;
  turnTo(d, P, wrap(to + PI), dur).catch(() => {});
  await d.tween(dur, (u) => {
    cam.yaw = y0 + turn * u * u * (3 - 2 * u);
    cam.pitch = lerp(p0, 0.3, u);
  });
  await d.wait(o.hold || 0.7);
  P.stepRound = false;
  G.cinematic = false;
  ui.cinematic(false);
  P.controlEnabled = was;
  P.buf.a = '';
}

// The waystation and the muster (docs/story.md, prologue 4 and 5) are played at the second site
// (world/waystation.js). Yard coordinates: x east, z north, from the middle of the yard.
export const wy = (x, z) => [WAY.x + x, WAY.z + z],
  wy3 = (x, y, z) => [WAY.x + x, y, WAY.z + z];
// Walk the captain to a point under a script, and wait until he is there (or `max` seconds have gone).
// ---- The bead (director's audit, Dec 2026, item 3): the hero's want. One piece of the Usurper's sword reaches him long
// before the hollow: a bead of pale glass the raid leader wore at his throat. He takes it at the waystation, and nobody sees
// him do it; at the muster it lights for a moment in his hand; on the frontier it is his secret, and it lights when they come
// (the beacon) and when the Veiled stand (the caravan). Nobody speaks of it and it has no name. If it is lit, he is watching.
// For now it is a plain bead: what it looks like up close, and whether anyone names it, is the owner's to say.
// What it looks like is in gfx/shard.js: a splinter of a glass blade, some 13 cm long. The helpers
// keep the name "bead" (owner, 6 Dec 2026: it is a shard of glass, not a bead). `dull`: a dead piece, as Wren's is.
export function makeBead(o) {
  const m = shard(o);
  m.scale.setScalar(1.5);
  m.rotation.set(0.35, 0.5, 1.25); // (a holder sets its own turn: `inHand`, or flat on the ground by the raid leader)
  return m;
}
// How he holds it (Dec 2026; until then his hand was a shut fist, and the shard stood out of the top of it like a dagger): in a hand whose
// fingers move (`jointedHand`, rig.js), which he has in place of his own only while it is out, palm up, the shard between the thumb and two
// fingers. BHOLD: the hand up before him, and his head bent to it.
export const BHOLD = pose({ shL: [-0.55, 0, -0.3], elL: [-1.75], haL: [0.2, 1.35, 0], neck: [0.42], chest: [0.1] });
export const SHARD = 1.4; // (how large it is in his fingers: some 12 cm)
// The shard put in his hand: `side` 'L' or 'R', `grip` as it begins (`GRIP` in fingers.js), `b` a shard there is already. `b.grip(a, to, u)`
// goes from one grip to another. Whoever takes the shard out again (`removeFromParent`) has his own hand back. `h`: the hand, if he has it
// already (`openHand`).
export function inHand(
  c,
  k = 0,
  { side = 'L', grip = 'hold', b = makeBead(), h = jointedHand(c.rig, LOOKS[c.look], side) } = {},
) {
  b.removeFromParent();
  b.lit(k);
  b.position.set(0, 0, 0);
  b.rotation.set(0, 0, 0);
  b.scale.setScalar(SHARD);
  b.grip = (from, to = from, u = 0) => h.hold(GRIP[from], GRIP[to], u);
  b.grip(grip);
  b.hand = h;
  h.thing.add(b);
  const back = () => {
    b.removeEventListener('removed', back);
    h.away();
  };
  b.addEventListener('removed', back);
  G.beadOut = b;
  return b;
}
// That hand with nothing in it yet, open: he reaches for something.
export function openHand(c, side = 'L') {
  const h = jointedHand(c.rig, LOOKS[c.look], side);
  h.hold(GRIP.reach);
  G.prop(new T.Group()).addEventListener('removed', h.away); // (the stage left while he reaches: a retry, or the title)
  return h;
}
// The hand it is held in, by the name of his look: for `ready`, where the screen is black (its making is some hundredths of a second on a phone).
export const handOf = (look) => ({ ...LOOKS[look], only: 'hand' });
// His right hand with its first finger out, for one who points at somebody (`point`, extra.js; his look has `fists`), in place of his own until
// what it returns is called.
export const finger = (c, look) => {
  const h = jointedHand(c.rig, LOOKS[look], 'R');
  h.hold(GRIP.point);
  G.prop(new T.Group()).addEventListener('removed', h.away); // (the stage left while he points: a retry, or the title)
  return h.away;
};
// The tallyman's count (`knotted`, snare.js) in somebody's hand: it goes through his fist across the palm, `at` (0 to 1) of the way along it,
// and hangs by itself. `grip` as the hand begins; `k.h` is the hand, `k.take(h, i)` another hand that has it from now on (none: it falls).
export function cordIn(
  d,
  c,
  look,
  side = 'L',
  { at = 0.3, grip = 'haft', K = G.prop(knotted()), fall = true, h = jointedHand(c.rig, look, side) } = {},
) {
  const i = K.at(at),
    v = new T.Vector3();
  h.hold(GRIP[grip]);
  K.h = h;
  const pinned = (hand) => (z) => () => hand.thing.localToWorld(v.set(0, 0, z)).clone();
  K.take = (hand, n = i) => {
    K.free();
    if (!hand) return;
    const p = pinned(hand);
    K.pin(n - 1, p(0.024));
    K.pin(n, p(0));
    K.pin(n + 1, p(-0.024));
  };
  if (!K.stop) {
    K.stop = d.every((dt) => {
      if (dt) K.step(Math.min(dt, 0.05));
    });
  }
  if (fall) {
    // (hung from the hand as it is: straight down both ways, and let settle before it is seen)
    const a = h.thing.getWorldPosition(new T.Vector3()),
      l = 0.78;
    K.lay([
      [a.x + 0.02, a.y - l * at, a.z],
      [a.x + 0.01, a.y - l * at * 0.4, a.z],
      [a.x, a.y, a.z],
      [a.x - 0.01, a.y - l * (1 - at) * 0.4, a.z],
      [a.x - 0.02, a.y - l * (1 - at), a.z],
    ]);
    K.take(h);
    for (let n = 0; n < 14; n++) K.step(0.05);
  }
  G.prop(new T.Group()).addEventListener('removed', h.away); // (the stage left while it is out)
  return K;
}
// His eyes on something, however his head is turned: in his head, with his lids after them. `what()` gives a place, or null for straight ahead.
// Runs until what it returns is called, and is the stage's own.
export const eyesOn = (d, c, what) => {
  const v = new T.Vector3(),
    at = [0, 0],
    stop = d.every((dt) => {
      const e = c.rig.face?.eyes?.[0],
        to = what();
      let x = 0,
        y = 0;
      if (e && to) {
        e.parent.worldToLocal(v.copy(to)).sub(e.position);
        x = clamp(Math.atan2(-v.y, Math.hypot(v.x, v.z)), -0.3, 0.5);
        y = clamp(Math.atan2(v.x, v.z), -0.45, 0.45);
      }
      const k = 1 - Math.exp(-dt * 14);
      at[0] += (x - at[0]) * k;
      at[1] += (y - at[1]) * k;
      c.gaze = at;
      c.lids = clamp(at[0] * 0.8, 0, 0.34);
    });
  return () => {
    stop();
    c.gaze = null;
    c.lids = 0;
  };
};
// His sword put up: out of his hand, and its hilt at the mouth of his scabbard. (The hilt alone: a blade is longer than the scabbard.)
export const hiltOf = (look) => {
  const g = bakeGear(look, 'sword');
  for (const m of g.children) {
    const p = m.geometry.attributes.position;
    m.geometry = deal(m.geometry, (i, j, k) => p.getZ(i) + p.getZ(j) + p.getZ(k) < 0.24)[0];
  }
  return g;
};
export const sheathe = (c, hilt) => {
  c.rig.wTip.parent.visible = false;
  hilt.rotation.set(0, PI, 0);
  hilt.position.set(0, 0, 0.08);
  c.rig.scabbard.add(hilt);
};
// He puts it away: it is gone, and his own hand is back.
export function putAway(c, b, t = 0.6) {
  G.beadOut = null;
  b.removeFromParent();
  c.stop(t);
  if (c === G.player) c.state = 'loco';
}
export const glow = (d, b, k, dur) => {
  const k0 = b.k;
  return d.tween(dur, (u) => b.lit(k0 + (k - k0) * u * u * (3 - 2 * u)));
};
// Turned slowly between his fingers, half round and back, over `dur` seconds.
export const turnOver = (d, b, dur) =>
  d.tween(dur, (u) => {
    b.rotation.y = 1.1 * Math.sin(u * PI * 2) * Math.sin(u * PI);
  });
G.bead = { inHand, putAway, held: C(1, [0, BHOLD]), make: makeBead, find: (...a) => findShard(...a) }; // (for tests)
// ---- Finding the shard at the waystation (owner, 5 Dec 2026: it was hard to follow; he seemed to walk to nothing and have it
// in his hand). The cord broke as the leader fell, and it lies in the dirt by him. The yard is quiet and he is winded where the
// fight ended, bent over his knees; something in the dirt some way off is pulsing with light. He looks up at it, goes to it,
// kneels and takes it, and in his hand it goes dark. He looks about him: nobody saw. No words.
// He takes it with his fingers (owner, 30 Dec 2026: he only crouched, and it popped into his hand). It stands in the dirt on its point, leaning
// away from him, so that its thick end is held out to a hand that comes down on it: the way he holds it is the way it stands. DOWN: on one
// knee, his open hand to the ground, 66 cm before him (worked out for the hand to be there, in that turn). OVER: the same, a hand's breadth
// above it. LOOK: up again on that knee, and it before his face. All as they are keyed (`noLayer`).
export const KNEE = pose({
    pos: [0, -0.403, 0.029],
    knL: [1.92],
    anL: [-0.44],
    knR: [1.275],
    anR: [0.5],
  }),
  DOWN = pose(
    {
      hips: [0.401],
      spine: [0.6, -0.32, 0],
      chest: [0.412, -0.15, 0],
      neck: [0.05, 0.2, 0],
      thL: [-1.892, -0.12, -0.02],
      thR: [-0.069, 0, -0.1],
      shL: [-1.321, 0.221, 0.237],
      elL: [-0.793],
      haL: [-0.4, -1.412, 0.093],
      shield: [0, -0.4, 0], // (clear of his own knee and boot)
      shR: [-0.6, 0, -0.4],
      elR: [-0.7],
      haR: [0.6, -0.5, 0],
    },
    KNEE,
  ),
  OVER = pose({ shL: [-1.221, 0.259, 0.249], elL: [-1.332], haL: [-0.188, -1.379, -0.12] }, DOWN),
  LOOK = pose(
    {
      hips: [0.1],
      spine: [0.3],
      chest: [0.1],
      neck: [0.3, 0.22, 0],
      thL: [-1.591, -0.12, -0.02],
      thR: [0.232, 0, -0.1],
      shL: [-0.85, 0, -0.4],
      elL: [-1.72],
      haL: [0.1, 1.35, 0],
      shR: [0.1, 0, -0.3],
      elR: [-0.55],
      haR: [0.55, -0.4, 0],
    },
    KNEE,
  ),
  AHEAD = 0.665, // (where the shard is under DOWN: so far before him, and to his left)
  ASIDE = 0.016;
// how it stands there, [to his left, up, ahead]
const STUCK = [-0.295, -0.863, -0.409];
const WIND = (k) =>
  pose({
    hips: [0.12 + 0.04 * k],
    pos: [0, -0.1 - 0.02 * k, 0],
    spine: [0.42 + 0.08 * k],
    chest: [0.16 + 0.05 * k],
    neck: [-0.28 - 0.06 * k],
    thL: [-0.42, 0.12],
    knL: [0.62],
    anL: [-0.2],
    thR: [-0.2, -0.12],
    knR: [0.5],
    anR: [-0.3],
    shL: [-0.42, 0, 0.18],
    elL: [-0.35],
    shield: [0, -0.2, 0],
    shR: [-0.18, 0, -0.28],
    elR: [-0.4],
    haR: [0.5],
  }); // bent over his knees, the off hand on his thigh, the sword hanging; k: breathing out
const WINDED = C(12, ...Array.from({ length: 14 }, (_, i) => [i * 0.85, WIND(i % 2)]));
export async function findShard(d, chief, worn) {
  const P = G.player;
  ui.hideDialogue();
  if (worn) worn.removeFromParent();
  // Staged in the middle of the yard, whatever corner the fight ended in (owner, 5 Dec 2026: a leader beaten against a wall put
  // the shard out of the shots). Behind the first cut his body is laid out mid-yard, with one of his men dead near him.
  chief.pos.x = wy(-2.2, 2.6)[0];
  chief.pos.z = wy(-2.2, 2.6)[1];
  chief.face = PI / 2;
  chief.vel.set(0, 0, 0);
  {
    const r = new Extra(TYPES.raider.look, ...wy(2.1, 2.4), -2.3);
    r.lie(CL.death, true);
  }
  const [bx, bz] = wy(-0.6, 4.2); // the shard: fallen from his throat as he went down, the body lying off to the south-west of it
  const B = makeBead().lit(0.3);
  B.position.set(bx, 0.085, bz);
  B.scale.setScalar(1.9); // (larger than in his hand: it is seen from far off)
  G.scene.add(B);
  G.beadOut = B;
  let lo = 0.12,
    hi = 0.5;
  const pulse = d.every(() => B.lit(lo + (hi - lo) * (0.5 - 0.5 * Math.cos(G.time * 3.4)))); // a slow beat of light, about two seconds
  const free = (x, z, m = 0.35) =>
    inYard(x, z) &&
    OBSTACLES.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + m) &&
    Math.hypot(chief.pos.x - x, chief.pos.z - z) > 0.9;
  const lineFree = (x, z) => {
    const n = Math.ceil(Math.hypot(bx - x, bz - z) / 0.4);
    for (let i = 1; i < n - 1; i++) {
      const u = i / n;
      if (!free(x + (bx - x) * u, z + (bz - z) * u, 0.3)) return false;
    }
    return true;
  };
  // Where he stands winded: six metres south of it, so he walks in square to the body and the low camera beyond the shard
  // never looks across it (else the nearest clear place round it).
  {
    let at = null;
    for (const a of [0, 0.4, -0.4, 0.8, -0.8])
      for (const r of [6, 5, 7]) {
        const x = bx - Math.sin(a) * r,
          z = bz - Math.cos(a) * r;
        if (!at && free(x, z, 0.6) && lineFree(x, z)) at = [x, z];
      }
    at = at || [bx, bz - 6];
    P.place(at[0], at[1], Math.atan2(bx - at[0], bz - at[1]) + 1.2);
    const f = P.face - 1.2,
      [l, u, a] = STUCK,
      y = new T.Vector3(Math.cos(f) * l + Math.sin(f) * a, u, Math.cos(f) * a - Math.sin(f) * l).normalize(),
      z = new T.Vector3(Math.sin(f - 0.95), 0, Math.cos(f - 0.95)).cross(y).cross(y).normalize(); // (as he will find it, coming from there, but turned about its own length: with its flat face to the camera it was a stub)
    B.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(y.clone().cross(z), y, z));
  }
  const toB = () => Math.atan2(bx - P.pos.x, bz - P.pos.z);
  const segOff = (x, z, px, pz, qx, qz) => {
    const vx = qx - px,
      vz = qz - pz,
      u = clamp(((x - px) * vx + (z - pz) * vz) / (vx * vx + vz * vz || 1), 0, 1);
    return Math.hypot(px + vx * u - x, pz + vz * u - z);
  }; // how near the line from p to q passes (x, z)
  P.walk = null;
  P.state = 'cine';
  P.calm = true;
  P.noLayer = true;
  P.play(WINDED, 0.6);
  // 1. Winded: from in front of him and a little low, close; the shard is not in it.
  {
    let at = null;
    for (const a of [0.45, -0.45, 0.9, -0.9, 0, 1.4, -1.4]) {
      const f = P.face + a,
        x = P.pos.x + Math.sin(f) * 2.5,
        z = P.pos.z + Math.cos(f) * 2.5;
      if (inYard(x, z) && OBSTACLES.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 0.3)) {
        at = [x, z];
        break;
      }
    }
    at = at || [P.pos.x + Math.sin(P.face) * 2.5, P.pos.z + Math.cos(P.face) * 2.5];
    cam.shot([at[0], 1.0, at[1]], [P.pos.x, 1.05, P.pos.z], 0, { lens: 0.8 });
    cam.shot(
      [at[0] + (P.pos.x - at[0]) * 0.12, 0.95, at[1] + (P.pos.z - at[1]) * 0.12],
      [P.pos.x, 1.05, P.pos.z],
      3.2,
      { lens: 0.8, ease: 'out' },
    );
  }
  await d.wait(2.6);
  // 2. Something catches his eye: his head comes up and round to it, still in the close. Then what he sees, on a very long lens
  // from his eye line: the shard in the dirt by the body, beating with light.
  lo = 0.2;
  hi = 0.85;
  P.lookY = clamp(wrap(toB() - P.face), -1.1, 1.1);
  P.lookP = -0.35;
  await d.wait(1.3);
  {
    const a = toB(),
      ux = Math.sin(a),
      uz = Math.cos(a),
      dd = Math.hypot(bx - P.pos.x, bz - P.pos.z),
      L = [bx, 0.1, bz],
      lens = clamp(1.6 / dd, 0.16, 0.5);
    cam.shot([P.pos.x + ux * 0.35, 1.45, P.pos.z + uz * 0.35], L, 0, { lens });
    cam.shot([P.pos.x + ux * 0.6, 1.4, P.pos.z + uz * 0.6], L, 3.0, { lens, ease: 'out' });
  }
  await d.wait(2.8);
  // 3. He straightens and goes to it. A low lock-off from just beyond the shard: it beats in the foreground, and he walks into it.
  P.lookY = 0;
  P.lookP = 0;
  P.stop(0.7);
  P.noLayer = false;
  P.state = 'loco';
  await turnTo(d, P, toB(), 0.6);
  const ux = (P.pos.x - bx) / (Math.hypot(P.pos.x - bx, P.pos.z - bz) || 1),
    uz = (P.pos.z - bz) / (Math.hypot(P.pos.x - bx, P.pos.z - bz) || 1);
  {
    let at = null;
    for (const k of [0.6, -0.6, 1.0, -1.0, 1.4, -1.4, 0.3, -0.3]) {
      const x = bx - ux * 1.4 + uz * k,
        z = bz - uz * 1.4 - ux * k;
      if (
        inYard(x, z) &&
        OBSTACLES.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 0.4) &&
        Math.hypot(x - chief.pos.x, z - chief.pos.z) > 1.9 &&
        segOff(chief.pos.x, chief.pos.z, x, z, P.pos.x, P.pos.z) > 1.1
      ) {
        at = [x, z];
        break;
      }
    } // (clear of the body and what he dropped, and not looking across it)
    at = at || [bx - ux * 1.4, bz - uz * 1.4];
    cam.hold([at[0], 0.42, at[1]], [bx + ux * 2.4, 0.8, bz + uz * 2.4], { lens: 0.72 });
  }
  // where he kneels: by it, on his own side, where his hand comes down on it
  const [sx, sz] = [bx + ux * AHEAD + uz * ASIDE, bz + uz * AHEAD - ux * ASIDE],
    to = Math.atan2(-ux, -uz);
  await stroll(d, sx, sz, 1.4, 9);
  if (Math.hypot(P.pos.x - sx, P.pos.z - sz) > 0.8) P.place(sx, sz, P.face);
  await turnTo(d, P, to, 0.3);
  // 4. He goes down on one knee by it, his open hand toward it: from the side.
  const at = (l, y, a) => [sx + Math.cos(to) * l + Math.sin(to) * a, y, sz - Math.sin(to) * l + Math.cos(to) * a]; // (a place by him: to his left, up, ahead)
  let side;
  {
    // (from his sword side: the shard is taken in the shield hand, which the shield hides from the other)
    const cands = [
      [1.4, 2.4],
      [0.8, 2.7],
      [2.0, 2.0],
      [0.2, 2.9],
      [2.5, 1.2],
      [-0.6, 2.8],
      [-1.2, 2.4],
      [2.8, 0.2],
      [2.6, -0.8],
    ]
      .map(([a, b]) => at(-b, 1.1, a))
      .filter(([x, , z]) => inYard(x, z) && OBSTACLES.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 0.3));
    const clr = ([x, , z]) => segOff(chief.pos.x, chief.pos.z, x, z, P.pos.x, P.pos.z);
    side = cands.find((c) => clr(c) > 1.0) || cands.sort((p, q) => clr(q) - clr(p))[0] || at(-2.4, 1.1, 1.4); // (the sword side first; else whichever looks least across the body)
    cam.shot(side, at(0, 0.55, 0.35), 0, { lens: 0.8 });
  }
  const h = openHand(P),
    tall = innerWidth < innerHeight;
  P.state = 'cine';
  P.noLayer = true;
  P.play(C(1.1, [0, pose({ neck: [0.5] }, LOOK)], [0.35, pose({ neck: [0.5] }, LOOK)], [1.1, OVER]), 0.6);
  await d.wait(0.95);
  // 5. Close, from beside it and low: his hand comes down to it, his fingers close on it, and it is drawn up out of the dirt. At the cut he is
  // put into DOWN for an instant, and the shard into the hand he has there: so it is where his fingers will be, to the millimetre.
  P.place(sx, sz, to);
  P.stW = 0;
  P.play(C(0.1, [0, DOWN]), 0.001);
  P.animate(1 / 60, G.time);
  h.thing.add(B);
  B.position.set(0, 0, 0);
  B.rotation.set(0, 0, 0);
  B.scale.setScalar(SHARD);
  P.root.updateMatrixWorld(true);
  G.scene.attach(B);
  lo = 0.1;
  hi = 0.4;
  const [cx, cz] = [B.position.x, B.position.z],
    by = (l, y, a) => [cx + Math.cos(to) * l + Math.sin(to) * a, y, cz - Math.sin(to) * l + Math.cos(to) * a];
  const dark = G.prop(shadeOf(0.1, 0.075)); // (where it stands in the dirt: with nothing under it, it hung there)
  dark.rotation.x = -PI / 2;
  dark.position.set(...by(-0.02, 0.012, -0.03));
  dark.renderOrder = ON_GROUND.shade;
  cam.shot(by(-0.4, 0.24, 0.32), by(0, 0.09, 0), 0, { lens: tall ? 0.72 : 0.66 });
  cam.shot(by(-0.38, 0.23, 0.3), by(0, 0.1, 0), 2.2, { lens: tall ? 0.69 : 0.63, ease: 'out' });
  P.play(C(0.48, [0, OVER], [0.48, DOWN, 'o']), 0.001); // (he is there a little before his fingers close, however slow the frames)
  await d.wait(0.6);
  await d.tween(0.35, (u) => h.hold(GRIP.reach, GRIP.hold, u * u * (3 - 2 * u)));
  await d.wait(0.2);
  pulse();
  const k = B.k;
  inHand(P, k, { b: B, h }); // it is in his hand
  P.play(C(1.3, [0, DOWN], [1.3, LOOK]), 0.001);
  await d.wait(0.45);
  // 6. From the side again, close: he has it before his eyes, and it goes dark. He shuts his hand on it, and his head comes up and round.
  dark.removeFromParent();
  {
    const near = (k) => side.map((v, i) => v + (at(0.03, 1.1, 0.35)[i] - v) * k);
    cam.shot(near(0.24), at(0.04, 0.96, tall ? 0.42 : 0.35), 0, { lens: tall ? 0.68 : 0.54 });
    cam.shot(near(0.34), at(0.04, 1.02, tall ? 0.42 : 0.35), 4.5, { lens: tall ? 0.68 : 0.54, ease: 'out' });
  }
  await d.wait(1.25);
  await glow(d, B, 0, 0.8);
  await d.wait(0.9); // and dark
  await d.tween(0.4, (u) => B.grip('hold', 'shut', u * u * (3 - 2 * u))); // (his hand shuts on it before he looks about him)
  P.lookP = -0.5;
  P.lookY = 0.55;
  await d.wait(0.95);
  P.lookY = -1.05;
  await d.wait(1.0);
  P.lookY = P.lookP = 0;
  G.beadOut = null; // nobody saw
  cam.shot(side, at(0, 1.05, 0.2), 1.1, { lens: tall ? 0.85 : 0.95 }); // (back from him as he stands, or his head goes out of the top of it)
  P.stop(0.7);
  P.noLayer = false;
  P.state = 'loco';
  await d.wait(0.35);
  B.removeFromParent(); // (his own hand back, shut on the grip of his shield, as his arm goes down: while it was still before him that was seen)
  await d.wait(0.55);
}
// An insert (direction pass, 2.3): cut to a detail and hold it. While it holds, `o.during` may move figures who are out of the
// shot, which is what a dip to black used to be for. `o` also takes the camera's lens and hand.
async function insert(d, pos, look, secs, o = {}) {
  cam.hold(pos, look, o);
  if (o.during) o.during();
  await d.wait(secs);
}
// The lock button with nobody to lock on to brings the camera round behind him (cam.recenter; owner, 30 Nov 2026). Said once,
// a beat after control, somewhere nothing is going to hurt him; it goes when he tries it, after twelve seconds, or when
// `gone()` says the walk is over. It was in the walk back up, the most wordless scene of the prologue (audit item 14), and is
// in the patrol's first walk until the waystation has a free walk of its own (the road montage, audit item 10).
const CAMTIP = 'With nobody to lock on to, {k} brings the camera round behind you';
export function camTip(d, gone = () => false) {
  if (G.taughtCam || G.auto) return;
  G.taughtCam = true;
  d.wait(1.6)
    .then(() => {
      if (gone()) return;
      ui.hint(CAMTIP);
      const t0 = G.time;
      return d.until(() => cam.swing || gone() || G.time - t0 > 12);
    })
    .then(() => d.wait(cam.swing ? 1.2 : 0))
    .then(
      () => {
        if (ui._hint === CAMTIP) ui.hint('');
      },
      () => {},
    );
}
// Somebody about his work while a scene opens (owner, 6 Dec 2026: the yard's people stood like statues). The steps go round
// until something else is wanted of him: unchore(e) stops it at once, before the stage gives him new orders. A step is
// ['go', x, z, sp, face, kind] (walk there, with a chore such as 'carry' laid over the walk), ['do', kind, secs] (a chore from
// extra.js, or null to stand), or a function (show or hide what he carries). Extras walk straight: lay the points round props.
export async function chores(d, e, steps) {
  const me = (e.chore = {});
  while (e.chore === me && !e.dead)
    for (const s of steps) {
      if (e.chore !== me || e.dead) return;
      if (typeof s === 'function') {
        s();
        continue;
      }
      if (s[0] === 'go') {
        e.work = s[5] ? { kind: s[5], t0: G.time } : null;
        e.go(s[1], s[2], s[3] || 1.3, s[4] ?? null);
        const t0 = G.time;
        await d.until(() => e.chore !== me || (e.fixed && e.faceTo == null) || G.time - t0 > 9);
      } else {
        e.work = s[1] ? { kind: s[1], t0: G.time } : null;
        await d.wait(s[2]);
      }
    }
}
export const unchore = (e) => {
  e.chore = null;
  e.work = null;
  e.unbound = false;
  if (e.held) e.held.visible = false;
};
export async function stroll(d, x, z, sp, max = 8) {
  const P = G.player,
    w = (P.walk = { x, z, sp }),
    t0 = G.time;
  await d.until(() => P.walk !== w || Math.hypot(P.pos.x - x, P.pos.z - z) < 0.2 || G.time - t0 > max);
  if (P.walk === w) P.walk = null;
}
// The same along a line of points [[x, z], ...], in one smooth walk: he heads for a point `ahead` metres on along the line from
// wherever he is on it, so he rounds its corners in a curve and never stops at one (owner, 6 Dec 2026: two strolls in a row
// made a square turn halfway).
async function strollPath(d, pts, sp, max = 12, ahead = 1.3) {
  const P = G.player,
    w = (P.walk = { x: pts[0][0], z: pts[0][1], sp }),
    t0 = G.time,
    [ex, ez] = pts[pts.length - 1];
  const carrot = () => {
    let bi = 0,
      bt = 0,
      bd = Infinity; // the nearest point on the line to him
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i],
        [bx, bz] = pts[i + 1],
        vx = bx - ax,
        vz = bz - az,
        l2 = vx * vx + vz * vz || 1,
        t = clamp(((P.pos.x - ax) * vx + (P.pos.z - az) * vz) / l2, 0, 1),
        dd = Math.hypot(ax + vx * t - P.pos.x, az + vz * t - P.pos.z);
      if (dd < bd) {
        bd = dd;
        bi = i;
        bt = t;
      }
    }
    let left = ahead,
      i = bi,
      t = bt; // then on along it
    while (i < pts.length - 1) {
      const [ax, az] = pts[i],
        [bx, bz] = pts[i + 1],
        l = Math.hypot(bx - ax, bz - az),
        r = (1 - t) * l;
      if (r >= left) {
        const u = t + left / l;
        w.x = ax + (bx - ax) * u;
        w.z = az + (bz - az) * u;
        return;
      }
      left -= r;
      i++;
      t = 0;
    }
    w.x = ex;
    w.z = ez;
  };
  await d.until(() => {
    if (P.walk !== w) return true;
    carrot();
    return Math.hypot(P.pos.x - ex, P.pos.z - ez) < 0.2 || G.time - t0 > max;
  });
  if (P.walk === w) P.walk = null;
}
// A close shot of whoever is speaking (owner, 2 Dec 2026: at the muster everyone stands round a ring, and the box's label was
// all there was to say who spoke). From about three metres, on the side of whoever he is speaking to (`to`), from a spot
// that has a clear line to him past the other figures and the props; it drifts in. o.y: how high to look (a kneeling man),
// o.inside(x, z): where the camera may stand. Use it as a line's third field in d.talk, so the cut comes with the line.
export function closeOn(e, to, o = {}) {
  // (From his front: if the one he speaks to is behind him, the camera goes where he is facing, or will be once he has turned to whoever he watches.)
  const f = e.watch && !e.dead ? e.angleTo(e.watch) : e.face,
    ta = to && to !== e ? Math.atan2(to.pos.x - e.pos.x, to.pos.z - e.pos.z) : f,
    a0 = Math.abs(wrap(ta - f)) > 1.3 ? f : ta;
  const r = o.r || 3.0,
    at = (a, k) => [e.pos.x + Math.sin(a) * k, e.pos.z + Math.cos(a) * k];
  const figs = [
    G.player,
    ...G.enemies.filter((f) => !f.gone),
    ...[...G.extras, ...(G.allies || [])].filter((f) => !f.root || f.root.visible !== false),
  ].filter((f) => f !== e); // (soldiers on his side too: Hale's shot at the picket must clear the others)
  const near = (x, z, px, pz, m, top = 1) => {
    const dx = e.pos.x - x,
      dz = e.pos.z - z,
      u = clamp(((px - x) * dx + (pz - z) * dz) / (dx * dx + dz * dz), 0, top);
    return Math.hypot(px - x - dx * u, pz - z - dz * u) < m;
  };
  const ok = ([x, z]) =>
    (!o.inside || o.inside(x, z)) &&
    figs.every((g) => !near(x, z, g.pos.x, g.pos.z, 1.0) && Math.hypot(g.pos.x - x, g.pos.z - z) > 1.6) &&
    OBSTACLES.every((b) => !near(x, z, b.x, b.z, b.r + 0.15, 0.7)); // (a prop right by him, a table, is looked over)
  const a = [0.5, -0.5, 0.9, -0.9, 0.15, 1.3, -1.3, 1.8, -1.8].map((k) => a0 + k).find((k) => ok(at(k, r))) ?? a0 + 0.5;
  const [x0, z0] = at(a, r),
    [x1, z1] = at(a, r - 0.35),
    gy = G.level.height(e.pos.x, e.pos.z),
    look = [e.pos.x, gy + (o.y || 1.5), e.pos.z],
    h = gy + (o.h || 1.65);
  cam.shot([x0, h, z0], look);
  cam.shot([x1, h - 0.04, z1], look, o.dur || 5);
}
// A line that goes by on its own (ui.say, timed to be read): for what the picture already says, or flavour. A tap is kept for
// the lines that move the story (review, 6 Dec 2026: from the column to the muster's end it was 32 taps).
export async function pass(d, who, text, f) {
  if (f) f();
  const dur = 1.5 + text.length * 0.05;
  ui.say(who, text, dur);
  await d.wait(dur + 0.3);
}
export async function passes(d, lines) {
  for (const [who, text, f] of lines) await pass(d, who, text, f);
} // a run of passing lines, in turn (where a scene of tapped lines became timed)
export const inYard = (x, z) => Math.abs(x - WAY.x) < 10 && Math.abs(z - WAY.z) < 11;
export const turnTo = (d, c, to, dur) => {
  const f0 = c.face,
    df = wrap(to - f0);
  return d.tween(dur, (u) => {
    c.face = wrap(f0 + df * u * u * (3 - 2 * u));
  });
};
// The player's head, eased: to a side, up (under 0) or down, and tipped (`lookY`, `lookP`, `lookR`, player.js).
export const headTo = (d, y, p, r, dur) => {
  const P = G.player,
    [y0, p0, r0] = [P.lookY, P.lookP, P.lookR];
  return d.tween(dur, (u) => {
    const k = u * u * (3 - 2 * u);
    P.lookY = y0 + (y - y0) * k;
    P.lookP = p0 + (p - p0) * k;
    P.lookR = r0 + (r - r0) * k;
  });
};
// Walk a foe to a point under a script. G.freezeAI holds its own mind still meanwhile (and
// brakes it a little every frame, which the speed here allows for).
export function march(d, e, x, z, sp = 4.2) {
  const t0 = G.time,
    far = () => Math.hypot(x - e.pos.x, z - e.pos.z);
  const stop = d.every(() => {
    const l = far();
    if (l < 0.3 || e.dead) return;
    e.face = Math.atan2(x - e.pos.x, z - e.pos.z);
    e.vel.set(((x - e.pos.x) / l) * sp * 1.14, 0, ((z - e.pos.z) / l) * sp * 1.14);
  });
  return d
    .until(() => far() < 0.4 || e.dead || G.time - t0 > 10)
    .then(stop, (err) => {
      stop();
      throw err;
    });
}
// One who lies on open ground laid along the slope of it: `k` from 0 (level, as everybody stands) to 1. Level on a slope he has one side in
// the sand and the other in the air. (Nothing sets him level again by itself: whoever gets up is set level as he does.)
export const lieOn = (c, k = 1) => {
  const s = Math.sin(c.face),
    q = Math.cos(c.face),
    h = (left, ahead) => G.level.height(c.pos.x + q * left + s * ahead, c.pos.z - s * left + q * ahead);
  c.root.rotation.order = 'YXZ';
  c.root.rotation.x = -k * Math.atan((h(0, 0.9) - h(0, -0.9)) / 1.8);
  c.root.rotation.z = k * Math.atan((h(0.4, 0) - h(-0.4, 0)) / 0.8);
};
// A man lying face down has his sword under him and in the sand: lay a copy of it out flat by his hand (sharing his blade's
// material, so it lights with it), along whichever way lies clearest of everyone in `who`, and find a low camera side on to
// it with nobody's boots in the frame. Give it back with `wj.visible = true; sw.removeFromParent()`.
export const layBlade = (V, who, grown = []) => {
  const wj = V.rig.wTip.parent,
    sw = new T.Group(),
    L = G.level;
  {
    V.root.updateMatrixWorld(true);
    const hand = V.rig.J.haR.getWorldPosition(new T.Vector3()),
      f = V.face,
      k = V.scale;
    // which way it lies from his hand: out from his side, turned whichever way keeps it clearest of everyone (it lay under Corin's feet)
    const figs = who.filter((o) => o && o.root.visible),
      segD = (q, ax, az, bx, bz) => {
        const vx = bx - ax,
          vz = bz - az,
          t = Math.max(0, Math.min(1, ((q.x - ax) * vx + (q.z - az) * vz) / (vx * vx + vz * vz)));
        return Math.hypot(q.x - ax - vx * t, q.z - az - vz * t);
      };
    let dir = null,
      bd = -1e9;
    for (let i = -7; i <= 7; i++) {
      const a = i * 0.21,
        rx = -Math.cos(f),
        rz = Math.sin(f),
        c = new T.Vector3(rx * Math.cos(a) + rz * Math.sin(a), 0, -rx * Math.sin(a) + rz * Math.cos(a));
      let m = segD(V.pos, hand.x + c.x * 0.5, hand.z + c.z * 0.5, hand.x + c.x * 1.6, hand.z + c.z * 1.6) + 0.5;
      for (const o of figs) m = Math.min(m, segD(o.pos, hand.x, hand.z, hand.x + c.x * 1.6, hand.z + c.z * 1.6));
      if (m - Math.abs(a) * 0.15 > bd) {
        bd = m - Math.abs(a) * 0.15;
        dir = c;
      }
    }
    const run = 1.4 * k, // (along the slope of the ground from there)
      rise = L.height(hand.x + dir.x * run, hand.z + dir.z * run) - L.height(hand.x, hand.z),
      lie = dir
        .clone()
        .setY(rise / run)
        .normalize(),
      up = new T.Vector3(0, 1, 0).addScaledVector(lie, -lie.y).normalize();
    for (const ch of wj.children) if (ch.isMesh) sw.add(ch.clone());
    wj.visible = false;
    sw.scale.setScalar(k);
    sw.setRotationFromMatrix(new T.Matrix4().makeBasis(up, new T.Vector3().crossVectors(lie, up), lie));
    sw.position.set(hand.x + dir.x * 0.1, L.height(hand.x, hand.z) + 0.03, hand.z + dir.z * 0.1);
    G.prop(sw);
    const tall = innerWidth < innerHeight,
      R = tall ? 1.9 : 1.55,
      mid = sw.position.clone().addScaledVector(dir, (tall ? 0.42 : 0.6) * k);
    mid.y = L.height(mid.x, mid.z) + 0.05; // (an upright phone sees the hilt end and his hand)
    // from the side of it (it reads side on) and clear of everyone standing about (a boot filled the first try)
    let at = null,
      bs = 1e9;
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * PI * 2,
        c = new T.Vector3(mid.x + Math.sin(a) * R, 0, mid.z + Math.cos(a) * R);
      c.y = L.height(c.x, c.z) + 0.4;
      const v = mid.clone().sub(c).setY(0).normalize();
      let sc = Math.abs(v.x * dir.x + v.z * dir.z) * 2;
      for (const u of [-0.95, -0.3, 0.35, 0.95])
        if (Math.hypot(c.x - V.pos.x - Math.sin(f) * u, c.z - V.pos.z - Math.cos(f) * u) < 1.15) sc += 10; // (not inside the lying man himself: his feet filled a phone's frame)
      for (const o of who) {
        if (!o || !o.root.visible) continue;
        const w = new T.Vector3(o.pos.x - c.x, 0, o.pos.z - c.z),
          l = w.length(),
          ang = Math.acos(Math.max(-1, Math.min(1, w.dot(v) / (l || 1))));
        if (l < 1.3) sc += 10;
        else if (ang < 0.7 && l < R + 3.4) sc += R + 4.9 - l;
      }
      // (and nothing stands between it and the blade: not a leg, nor a crystal; `grown`, places that stand up out of the ground)
      for (const u of [0, 0.35, 0.7, 1.05]) {
        const x = sw.position.x + dir.x * u * k,
          z = sw.position.z + dir.z * u * k;
        for (const o of figs) if (segD(o.pos, c.x, c.z, x, z) < 0.4) sc += 4;
        for (const g of grown) if (segD(g, c.x, c.z, x, z) < 0.22) sc += 3;
      }
      if (sc < bs) {
        bs = sc;
        at = c;
      }
    }
    return { wj, sw, at, mid };
  }
};
export const settled = async (d, max = 1.5) => {
  const P = G.player,
    t0 = G.time;
  await d.until(() => P.state === 'loco' || G.time - t0 > max);
  P.state = 'loco';
  P.stop(0.2);
  P.charge = 0;
}; // let a swing play out before a scene takes him over

// The forecourt (owner, Nov 2026): the game opens here, outside, before the building the halls are under.
// The realm's last stand was made in this court and lost; the dead and the wreck of it are all that is
// there, with one of the Usurper's sentries standing among them. Lock on and strike are taught on him,
// and nothing else: he holds the breach in the barricade, so there is no way to the doors but through him, and
// swings while he is taught on, but lightly. Two more come out of the doors, easy ones, and then he goes in. (A cutscene of him
// fighting his way to the gate could open it; tabled.)
export const fx = (x, z) => [FORE.x + x, FORE.z + z],
  fx3 = (x, y, z) => [FORE.x + x, y, FORE.z + z];

// The halls above the vault (owner, Nov 2026). He comes down the stair from the forecourt into a gallery
// lined with the dead of both sides, the many who tried. The shield is taught on the first of
// the Usurper's guard he meets there (lock on and strike were taught outside; all three used to be taught at the Door).
// One of the realm's knights is still alive, and tells him what they learned: the Usurper bleeds
// and does not die, and the Door below is what he came for. Then the guard come up from the
// rotunda in waves, and the last of them hold the head of the stair. Her lines are a draft.
export const hx = (x, z) => [HALLS.x + x, HALLS.z + z],
  hx3 = (x, y, z) => [HALLS.x + x, y, HALLS.z + z];
// Out of breath: a heave of the chest and shoulders laid over whatever pose an enemy is in (a beaten man on his knees).
// (`blown`, 1 if it is not set: how badly. Less of it while he speaks: his breath goes into the words)
export const panting = function (c) {
  const o = this._pant || (this._pant = new Float32Array(c.length));
  o.set(c);
  const b = Math.sin(G.time * 7.2) * (this.blown ?? 1) * (1 - 0.6 * (this.tk ? this.tk.k : 0)),
    j = (n, a, v) => {
      o[JI[n] * 3 + a] += v;
    };
  j('chest', 0, -0.1 * b);
  j('spine', 0, 0.07 + 0.04 * b);
  j('neck', 0, 0.06 * b);
  j('shL', 2, 0.07 * b);
  j('shR', 2, -0.07 * b);
  j('shL', 0, 0.04 * b);
  j('shR', 0, 0.04 * b);
  o[c.length - 2] += 0.012 * b;
  return o;
};

// Act I opens on the frontier (owner, Nov 2026): he is a soldier of the line, before the captain's red, and the country is
// open: the site 'front' (world/front.js), where the ground has height and there are no walls. Two chapters on it.
// 'patrol': from the well picket, over the rise and up the dry riverbed, with two of the line (Hale and Brann, the two the
// sergeant called into the ring at the muster), who fight beside him (Ally; G.enlist). Raiders here lie under the sand and get
// up out of it (`rise`), so nothing has to come in by a gate. 'beacon': the patrol that went quiet is pinned under the
// beacon's rock; he gets to them, and holds the rock while one of them climbs to light it. All lines are drafts.
export const fr = (x, z) => [FRONT.x + x, FRONT.z + z],
  fr3 = (x, y, z) => [FRONT.x + x, y + G.level.height(FRONT.x + x, FRONT.z + z), FRONT.z + z]; // (fr3: y is above the ground at that point)
export const LINE = { ...LOOKS.soldier, eye: undefined };
// Hale, Brann and Wren as themselves over any kit (the line's, off duty, the drill's): SQUAD in data.js. SC is each one's size.
export const SQ = (who, base = LINE) => ({ ...base, ...SQUAD[who] }),
  SC = (who) => SQUAD[who].sc;
// one of the line with a fixed face (the camp's people, who are the same men from one chapter to the next)
export const LF = (i, base) => ({ ...base, ...FACES[i % FACES.length] });
// Brann's place from the riverbed on (owner, 6 Dec 2026): at the yard hand's shoulder, where the flank was. Kept in every chapter after.
export const SHOULDER = [-1.9, 1.3]; // (his right; with the squad, where Corin has the right, the left: SHOULDER_L)
const SHOULDER_L = [1.9, 1.3];
export const file = (at, shoulder = false) => [
  // the two who go with him: each has his own place behind the captain's shoulder
  G.enlist({ soldier: true, name: 'HALE', look: SQ('hale'), scale: SC('hale'), slot: [3.4, 1.8], at: at[0] }),
  G.enlist({
    soldier: true,
    name: 'BRANN',
    look: SQ('brann'),
    scale: SC('brann'),
    slot: shoulder ? SHOULDER : [-3.6, 3.0],
    at: at[1],
  }),
];
export const rallyAll = () => {
  for (const a of G.allies) a.rally();
};
// Corin at the beacon: a runner too young for the line, years before he is the squire of the first night. No plate: the company's
// navy under a leather jack and an iron hat, and a crimson neckcloth (the colour of the crest he wears later), so he is not one more steel figure.
export const BOY = LOOKS.boy,
  BOY_SCALE = 0.84; // (in every chapter: until 24 Dec 2026 he was 0.8 up to the lesson and 0.86 from the caravan on, some weeks later)
// The corporal, Corin's brother (owner, 15 Dec 2026: his face changed every scene: with none of his own he took the line's next one):
// the boy's skin and hair, and a short beard, the same at the beacon and the picket.
export const BRO = { voice: 'Corporal', skin: BOY.skin, hair: BOY.hair, beard: 1, locks: 1, face: FACE.brother };
export const OFF = { ...LINE, shield: undefined, weapon: 'none' }; // one of the line off duty, arms laid by
// Sitting on a log by the fire. The hips are put at the same height whatever the figure's scale (the logs are 0.43 m high).
// Each sits his own way (owner, 22 Nov 2026: all of them square on the log with their arms bent read as dolls):
//   lean   forearms on the knees, leaning in to the warmth, feet apart
//   back   leaning back on his hands on the log behind him, one leg out toward the fire
//   clasp  hunched, hands clasped between his knees (the drover: cold, and older)
//   hug    knees drawn up, arms round them (the boy)
const SEATS = {
  lean: {
    spine: [0.32, 0.08, 0],
    chest: [0.08],
    neck: [-0.16],
    thL: [-1.5, 0.18, 0.2],
    knL: [1.45],
    anL: [0.05],
    thR: [-1.42, -0.12, -0.12],
    knR: [1.25],
    anR: [-0.1],
    shL: [-0.62, 0, 0.2],
    elL: [-1.2],
    shR: [-0.5, 0, -0.16],
    elR: [-1.05],
    haR: [0.3],
  },
  back: {
    spine: [-0.16, -0.1, 0],
    chest: [-0.04],
    neck: [0.12],
    thL: [-1.22, 0.2, 0.18],
    knL: [0.45],
    anL: [-0.25],
    thR: [-1.55, -0.1, -0.16],
    knR: [1.6],
    anR: [0.05],
    shL: [0.42, 0, 0.32],
    elL: [-0.2],
    shR: [0.4, 0, -0.32],
    elR: [-0.2],
    haR: [0.5],
  },
  clasp: {
    spine: [0.42, 0, 0],
    chest: [0.14],
    neck: [-0.3],
    thL: [-1.48, 0.1, 0.06],
    knL: [1.65],
    anL: [0.15],
    thR: [-1.48, -0.1, -0.06],
    knR: [1.62],
    anR: [0.15],
    shL: [-0.7, 0, -0.32],
    elL: [-0.85],
    shR: [-0.7, 0, 0.32],
    elR: [-0.85],
    haR: [0.2],
  },
  hug: {
    spine: [0.28, 0, 0],
    chest: [0.1],
    neck: [-0.25],
    thL: [-1.85, 0.06, 0.1],
    knL: [2.25],
    anL: [0.35],
    thR: [-1.82, -0.06, -0.1],
    knR: [2.2],
    anR: [0.35],
    shL: [-0.95, 0, -0.28],
    elL: [-1.0],
    shR: [-0.95, 0, 0.28],
    elR: [-1.0],
    haR: [0.3],
  },
};
export const SEAT = (scale = 1, kind = 'lean') => pose({ pos: [0, 0.53 / scale - 0.9, -0.04], ...SEATS[kind] });
// Sitting on the ground (the picket's morning: the boy on the crest, and him beside him). `rest`: knees up, forearms laid on them.
SEATS.rest = {
  spine: [0.22],
  chest: [0.06],
  neck: [-0.12],
  thL: [-1.9, 0.15, 0.18],
  knL: [1.25],
  anL: [0.3],
  thR: [-1.75, -0.12, -0.15],
  knR: [1.1],
  anR: [0.2],
  shL: [-0.85, 0, 0.2],
  elL: [-0.7],
  shR: [-0.8, 0, -0.2],
  elR: [-0.75],
  haR: [0.3],
};
// Sat up straight on the seat, hands on his thighs: someone by a fire who has heard something (the drover, the night the caravan is taken).
SEATS.up = {
  spine: [0.04, 0, 0],
  chest: [0.0],
  neck: [-0.04],
  thL: [-1.5, 0.18, 0.2],
  knL: [1.45],
  anL: [0.05],
  thR: [-1.42, -0.12, -0.12],
  knR: [1.25],
  anR: [-0.1],
  shL: [-0.32, 0, 0.16],
  elL: [-0.95],
  shR: [-0.28, 0, -0.14],
  elR: [-0.9],
  haR: [0.3],
};
export const GSEAT = (scale = 1, kind = 'hug', h = 0.2) => pose({ pos: [0, h / scale - 0.9, -0.04], ...SEATS[kind] });
export const PRESS = pose(
  {
    spine: [0.34],
    chest: [0.1],
    neck: [0.12],
    shR: [-0.95, 0, -0.28],
    elR: [-0.45],
    shL: [-0.95, 0, 0.28],
    elL: [-0.45],
  },
  PZ.kneelBy,
); // both hands pressed on his brother's wound (the beacon, and the picket)
// What he goes by on the frontier (owner, 16 Nov 2026: he answers his own people; asked his name, he gives his old job). His speaker label too, until he is made captain.
export const ME = 'Yard hand';
// The first javelin on the frontier: a slowed tip, then one of the line shouts it, in the patrol only (owner, 23 Nov 2026: it was shouted again in later chapters). Returns its stop. (Defined after the lock reminder, below.)
// A reminder to lock on, for the player who fights without it (a non-gamer playtester hardly locked at all). A plain hint, never a
// slowed tip: the first time a blow comes round his raised shield while he isn't locked, or when he takes three blows unlocked within
// 15 s. At most twice a chapter, 40 s apart, only when no other hint is up; it clears once he is locked on with his guard up, or after 6 s. Only in
// the prologue's fights, soon after the lock is taught: by the frontier a player fights the way he fights, and it would only nag.
// Javelins don't bring it up: the thrower stands off while others close, so locking on him is not the habit to teach mid-melee,
// and the javelin tip already says to face them. Not under G.auto (the playtest's hints stay the stages' own).
{
  const NUDGE = 'Lock on ({k}) to face the enemy. Hold {b} to raise your shield.',
    IN = ['halls', 'waystation', 'muster'];
  let chap = -1,
    shown = 0,
    last = -1e9,
    hits = [],
    until = 0;
  const nudge = () => {
    const P = G.player,
      s = STAGES[G.stage];
    if (!P || !s || !IN.includes(s.name)) return;
    if (G.stage !== chap) {
      chap = G.stage;
      shown = 0;
      last = -1e9;
    }
    if (
      G.auto ||
      G.talking ||
      G.cinematic ||
      G.focus ||
      G.spar ||
      P.dead ||
      P.lock ||
      !P.controlEnabled ||
      ui._hint ||
      shown >= 2 ||
      G.time - last < 40
    )
      return;
    shown++;
    last = G.time;
    until = G.time + 6;
    hits = [];
    ui.hint(NUDGE);
  };
  G.on((k, e) => {
    if (k === 'title')
      chap = -1; // (he has gone back to the title: a game begun from it is told again)
    else if (k === 'flanked') nudge();
    else if (k === 'struck' && e.result === 'hit' && G.player && !G.player.lock) {
      const t = G.time;
      hits = hits.filter((h) => t - h < 15);
      hits.push(t);
      if (hits.length >= 3) nudge();
    }
  });
  setInterval(() => {
    if (ui._hint === NUDGE && ((G.player.lock && G.player.guarding) || G.time > until || G.talking || G.cinematic))
      ui.hint('');
  }, 100); // it asks for two things: it goes once both are done (locked, guard up), not at the lock alone
}
// The picket's people (owner, 23 Nov 2026: the camp he keeps coming back to should be lived in; the tents and the rest are in
// front.js). Who is about depends on the hour:
//   'day'    the cook at his hearth, two at dice between the tents, one at the whetstone, the lookout at his stones, and one
//            carrying water from the well to the hearth (he only walks while the captain is free to, so nobody crosses a scene)
//   'night'  the lookout, and one who can't sleep, on a keg by the hearth; three asleep at their doors (front.camp({ night }))
// Nobody is named (no plate over them: they are the rest of the post). `said` gives some of them something to say in this
// chapter, once, when he comes within 2.6 m: { cook, dice, wheel, lookout, water, awake } each a run of [who, text] (his own
// replies are in it under his label). One passing line at a time, shared with the picket's own bystanders (`campHush`).
// Returns the folk by role. They are Extras, so resetWorld clears them.
const campHush = { t: 0, e: null, gen: 0, cutAt: -9 }; // e: who is speaking in passing; walk 4.6 m off and he is cut short (owner, 6 Dec 2026, as in the restored court)
const COOK = {
  ...LOOKS.carter,
  armor: 0xb3a385,
  under: 0x6b5a44,
  hat: 0x4e3e2c,
  beard: 1,
  hair: 0x7a7068,
  skin: 0xc4926c,
  face: FACE.cook,
  sash: 0xe2d8c0,
}; // an older man past the line: linen shirt, a sacking apron, a felt cap and a grey beard (owner, 23 Nov 2026: in a kettle hat and neckcloth he looked like Corin)
export function camp(d, mode, said = {}) {
  const P = G.player,
    L = G.level,
    at = L.front.lines,
    W = (p) => fr(...p),
    folk = {};
  L.front.camp({ night: mode === 'night' });
  const put = (role, look, p, face, o = {}) => {
    const e = new Extra(look, ...W(p), face, { scale: o.scale || 0.98 });
    e.voice = o.voice;
    e.home = face;
    e.sits = !!o.pose;
    if (o.pose) {
      e.unbound = true;
      e.play(C(0.1, [0, o.pose]), 0.01);
    }
    e.live = { k: o.k || 0.8, seed: o.seed || 0 };
    folk[role] = e;
    return e;
  };
  const face = (p, q) => Math.atan2(q[0] - p[0], q[1] - p[1]);
  const hearth = at.hearth,
    look = LF(9, LINE); // (the lookout is the same man in every chapter: with no face of his own he took the line's next one)
  put('lookout', look, at.lookout, 0.15, { voice: 'SENTRY', k: 0.5, seed: 1.1 }); // facing north, over the stones
  if (mode === 'day') {
    const cp = [hearth[0] - 0.75, hearth[1]];
    put('cook', COOK, cp, face(cp, hearth), {
      voice: 'COOK',
      pose: pose(
        {
          spine: [0.3],
          neck: [0.15],
          shR: [-0.95, 0, 0.12],
          elR: [-0.7],
          haR: [0.3],
          shL: [-0.45, 0, -0.1],
          elL: [-0.9],
        },
        PZ.kneelBy,
      ),
      seed: 2.2,
    });
    const [dx, dz] = at.dice;
    for (const [k, p, o, seed, kind] of [
      ['dice', [12.55, -41.85], FACES[0], 3.3, 'lean'],
      ['dice2', [14.3, -41.15], FACES[5], 4.7, 'back'],
    ])
      put(k, { ...OFF, ...o }, p, face(p, [dx, dz]) + (kind === 'back' ? 0.25 : -0.1), {
        voice: 'SOLDIER',
        pose: SEAT(0.98, kind),
        seed,
      });
    put('wheel', LF(6, OFF), at.wheel, 0, {
      voice: 'SOLDIER',
      pose: pose({ shR: [-1.1, 0, 0.1], elR: [-0.5], shL: [-1.0, 0, -0.1], elL: [-0.55] }, SEAT(0.98, 'lean')),
      seed: 5.1,
    });
    // the water: from the well round the palm to the hearth, and back; he stands at each end a while
    const route = [
        [-11.4, -38.0],
        [-10.2, -41.3],
        [-7.6, -41.6],
        [-4.0, -45.4],
      ],
      w = put(
        'water',
        { ...OFF, hair: 0x3a2c22, skin: 0xd0a07c, face: FACE.carrier },
        route[0],
        face(route[0], hearth),
        {
          voice: 'SOLDIER',
          k: 0.5,
          seed: 6.6,
        },
      );
    {
      const b = new T.Mesh(new T.CylinderGeometry(0.15, 0.12, 0.26, 10), new T.MeshToonMaterial({ color: 0x5c4028 }));
      b.position.set(0, -0.2, 0.02);
      b.castShadow = true;
      w.rig.J.haR.add(b);
    }
    let i = 0,
      dir = 1,
      wait = 0;
    d.every((dt) => {
      if (w.stopT > G.time || w.watch || !P.controlEnabled || G.cinematic || G.talking) return;
      if (w.to) return;
      if ((wait -= dt) > 0) return;
      const n = i + dir;
      if (n < 0 || n >= route.length) {
        dir = -dir;
        wait = dir < 0 ? 3.2 : 2.6;
        w.faceTo = dir < 0 ? face(route[i], [-1.5, -45.5]) : face(route[i], hearth);
        return;
      }
      i = n;
      w.go(...W(route[i]), 1.25);
    });
  } else {
    const sp = at.seat;
    put('awake', LF(7, OFF), sp, face(sp, hearth) + 0.2, { voice: 'SOLDIER', pose: SEAT(0.98, 'clasp'), seed: 7.4 });
  }
  // a line, once each, as he comes near; they look round at him while it is said, and go back to what they were doing after
  const near = Object.entries(folk).filter(([k]) => said[k.replace(/2$/, '')]);
  d.every(() => {
    for (const [, e] of Object.entries(folk))
      if (e.turned && P.dist(e) > 4.5) {
        e.turned = false;
        if (e.sits) e.lookY = 0;
        else {
          e.watch = null;
          e.faceTo = e.home;
        }
      }
    if (campHush.e && G.time < campHush.t && P.controlEnabled && P.dist(campHush.e) > 4.6) {
      campHush.e = null;
      campHush.gen++;
      campHush.cutAt = G.time;
      campHush.t = G.time + 0.3;
      ui.hideDialogue();
    }
    if (!P.controlEnabled || G.talking || G.cinematic || G.time < campHush.t) return;
    for (const [k, e] of near) {
      const key = k.replace(/2$/, '');
      if (said[key].done || P.dist(e) > 2.6) continue;
      const run = said[key];
      run.done = true;
      let t = 0;
      for (const [k2, e2] of Object.entries(folk))
        if (k2.replace(/2$/, '') === key) {
          e2.turned = true;
          if (e2.sits) e2.lookY = clamp(wrap(e2.angleTo(P) - e2.face), -0.9, 0.9);
          else {
            e2.watch = P;
            e2.stopT = G.time + 6;
          }
        }
      const gen = ++campHush.gen;
      campHush.e = e;
      for (const [who, text] of run) {
        const dur = 1.6 + text.length * 0.05;
        d.wait(t).then(
          () => {
            if (!G.talking && campHush.gen === gen)
              ui.say(who, text, dur, who.toUpperCase() === e.voice?.toUpperCase() ? e : null);
          },
          () => {},
        );
        t += dur + 0.5;
      }
      campHush.t = G.time + t;
      break;
    }
  });
  return folk;
}

// 'picket' (story, 16 Nov 2026; docs/story.md, "After the beacon"): the night after, back at the well. The corporal is dying
// of the beacon wound, propped against the trough in the fire's light; he gives his kid brother to the man who held the rock.
// Then the morning: the boy at the stakes, looking north, and neither of them wanting the other. No fighting. He can walk up
// to Hale, Brann and Wren, who each say a line (this is where they start to be people to him). All lines are drafts.
// ---- Teaching Corin (owner, 28 Nov 2026: the player learns a move by teaching it to Corin, which builds the mentorship, so that
// losing him costs more). A lesson: the move's name, an objective that says what to show him, a hint with the buttons, and the
// player does it on a drill partner, one of the line with blunted steel (TYPES.drill*, Enemy.puppet, G.blunt), or on Corin himself
// (the same Ally as the squire of the first night, dressed as the boy he is: Ally.wear). After some of them Corin has a go of his
// own, scripted (Ally 'cine'): wrong the first time, now and then, and right in the end. Moves are taught, never unlocked: all of
// them work from the start. The picket's sunrise teaches the javelin lessons, the night before the tracks north the ones for a crowd.
export const drillWith = (kind, title, look, scale, at, face) => {
  const e = G.spawn(kind, ...at, { spare: true, look, scale });
  e.title = title;
  e.puppet = 'stand';
  e.face = face;
  e.animate(0, G.time);
  return e;
};
// Every lesson opens the same way (owner, 28 Nov 2026: they felt rushed, and unlike each other): the move's name and how it is done,
// held up as a tip with the drill slowed behind it until it has been read (ui.tip); then a breath after it is done.
// The name heads the tip itself (`.mv` in index.html): as a banner it lay behind the tip's own box.
// The flourish on a move the first time it is done (owner, 6 Dec 2026: the waystation's roll and heavy blow had it, the move's name
// in bold white with a gold flash, and no other lesson did): its name as a banner, the gold flash on him, the ring at his feet.
export function learned(d, name) {
  const P = G.player;
  ui.banner(name, 2.0);
  ui.hint('');
  P.flashCol = [1, 0.8, 0.3];
  P.flash = 0.9;
  shock(P.pos, 2, 0xffe2a0);
  d.wait(1.1).then(
    () => {
      P.flashCol = [1, 0.15, 0.1];
    },
    () => {},
  );
}
export async function teach(d, name, objective, hint, done) {
  SFX.learn();
  ui.objective(objective);
  ui.tip(`<span class="mv">${name}</span>${hint}`, done);
  await d.until(done);
  learned(d, name);
  await d.wait(1.0);
  ui.objective('');
}
// Lines that go by themselves, one after another (the banter of a drill: testers skipped it when each line had to be tapped through).
async function banter(d, run) {
  for (const [who, text, hold] of run) {
    const dur = hold || 1.3 + text.length * 0.05;
    ui.say(who, text, dur);
    await d.wait(dur + 0.25);
  }
  ui.hideDialogue();
}
// Run a figure to a point under a script (it sets his velocity, so his legs take real steps), at most `max` seconds.
export function runTo(d, c, x, z, sp = 4.2, max = 4) {
  const t0 = G.time,
    stop = d.every(() => {
      const dx = x - c.pos.x,
        dz = z - c.pos.z,
        l = Math.hypot(dx, dz);
      if (l < 0.2) {
        c.vel.set(0, 0, 0);
        return;
      }
      c.face = Math.atan2(dx, dz);
      c.vel.set((dx / l) * sp, 0, (dz / l) * sp);
    });
  return d
    .until(() => Math.hypot(x - c.pos.x, z - c.pos.z) < 0.3 || G.time - t0 > max)
    .then(
      () => {
        stop();
        c.vel.set(0, 0, 0);
      },
      (e) => {
        stop();
        throw e;
      },
    );
}
// One frame of a walk as a man walks (owner, 2 Jan 2027: the raiders at the caravan's bend were "jerky"; `runTo` and `march` are at their
// whole speed in the first frame, still in the last, and turned in one): he comes up to `sp`, turns as he goes, slows to his place, and
// one who has it behind him steps round first. Returns how far he still has to go.
export function strides(c, x, z, sp, dt) {
  const dx = x - c.pos.x,
    dz = z - c.pos.z,
    l = Math.hypot(dx, dz);
  // (`wentV`: how fast he was going the frame before, if this was moving him then)
  let v = c.wentT != null && G.time - c.wentT < 0.1 ? c.wentV : Math.hypot(c.vel.x, c.vel.z),
    want = l < 0.015 ? 0 : Math.min(sp, Math.sqrt(5 * l), l * 8);
  if (l > 0.25) {
    const a = Math.atan2(dx, dz),
      off = wrap(a - c.face),
      r = Math.min(5.5, Math.abs(off) * 7 + 0.3) * dt;
    c.face = wrap(c.face + clamp(off, -r, r));
    want *= clamp(1.25 * Math.cos(off), 0, 1);
    c.stepRound = Math.abs(off) > 0.35 && v < 0.5;
  } else c.stepRound = false;
  v += clamp(want - v, -8 * dt, 4.5 * dt);
  c.wentV = v;
  c.wentT = G.time;
  if (l > 0.001) c.vel.set((dx / l) * v, 0, (dz / l) * v);
  else c.vel.set(0, 0, 0);
  return l;
}
// ... and the whole of it, to a place.
export function strideTo(d, c, x, z, sp, max = 4) {
  const t0 = G.time;
  let l = 1e9;
  const stop = d.every((dt) => {
      l = strides(c, x, z, sp, dt);
    }),
    end = () => {
      stop();
      c.vel.set(0, 0, 0);
      c.stepRound = false;
    };
  return d
    .until(() => l < 0.02 || G.time - t0 > max)
    .then(end, (e) => {
      end();
      throw e;
    });
}
// His guard coming up, or going down, in `sec` seconds. (Set to 1 or 0 at once, his arms, his shield and his legs are in the new place in
// the very next frame.) A later one takes over from an earlier.
export function raise(d, c, to, sec = 0.5) {
  const from = c.guard,
    me = (c.raising = {});
  return d.tween(sec, (u) => {
    if (c.raising === me) c.guard = lerp(from, to, u * u * (3 - 2 * u));
  });
}
// A shot from beside the line between two figures, with both in it: from whichever side (and at whichever of two distances) has
// the ground clear between the camera and them (on a slope a dune filled the frame) and nothing standing where the camera goes.
// `only` (1 or -1) keeps to one side of the line, so that a run of shots never crosses it; the side picked is returned as `best.s`.
// On a phone held upright (about 35° across) two figures far apart don't fit side by side: the middle of the frame was the empty
// ground between them. There the camera goes behind `a` and a little to the side, and looks down the line past him at `b`, the two
// in depth (owner, 6 Dec 2026: people cut off on phones).
export const beside = (a, b, dist = 6.5, h = 2.0, only = 0) => {
  const L = G.level,
    dx = b.pos.x - a.pos.x,
    dz = b.pos.z - a.pos.z,
    l = Math.hypot(dx, dz) || 1,
    ux = dx / l,
    uz = dz / l,
    deep = innerWidth < innerHeight && l / 2 > dist * 0.2;
  const mx = deep ? a.pos.x + ux * l * 0.3 : (a.pos.x + b.pos.x) / 2,
    mz = deep ? a.pos.z + uz * l * 0.3 : (a.pos.z + b.pos.z) / 2,
    my = L.height(mx, mz) + 1.0;
  let best = null,
    bs = -1e9;
  for (const s of only ? [only] : [1, -1])
    for (const k of [1, 0.72]) {
      const x = deep ? a.pos.x - ux * 5.0 * k + uz * 1.8 * s : mx + uz * dist * k * s,
        z = deep ? a.pos.z - uz * 5.0 * k - ux * 1.8 * s : mz - ux * dist * k * s,
        y = Math.max(L.height(x, z) + (deep ? Math.min(h, 1.8) : h), my + 0.4);
      let clear = 9;
      for (let u = 0.1; u < 0.95; u += 0.1)
        clear = Math.min(clear, y + (my - y) * u - L.height(x + (mx - x) * u, z + (mz - z) * u)); // the line of sight over the ground
      const room = OBSTACLES.reduce((m, o) => Math.min(m, Math.hypot(x - o.x, z - o.z) - o.r), 9),
        sc = Math.min(clear, 1.2) * 4 + Math.min(room, 2.5) + k;
      if (sc > bs) {
        bs = sc;
        best = [
          [x, y, z],
          [mx, my, mz],
        ];
        best.s = s;
      }
    }
  return best;
};
// Over one figure's shoulder at another (a, b: who; ha: the camera's height above a's ground; hb: the height looked at on b).
// Well back and out to the side, so a big man in armour doesn't fill the frame and hide a boy behind him.
const ots = (a, b, ha = 1.7, hb = 1.5, side = 1) => {
  // (side -1: over the other shoulder)
  const L = G.level,
    dx = b.pos.x - a.pos.x,
    dz = b.pos.z - a.pos.z,
    l = Math.hypot(dx, dz) || 1,
    ux = dx / l,
    uz = dz / l,
    x = a.pos.x - ux * 2.2 - uz * 1.5 * side,
    z = a.pos.z - uz * 2.2 + ux * 1.5 * side;
  return [
    [x, L.height(x, z) + ha, z],
    [b.pos.x, L.height(b.pos.x, b.pos.z) + hb, b.pos.z],
  ];
};
// ---- Things the picket's story is told with (owner, 6 Dec 2026: show where the boy's shield came from, and what killed his brother).
// Each is a group made in its own frame; G.prop puts it in the world until the next resetWorld.
export const KMAT = {},
  km = (c) => KMAT[c] || (KMAT[c] = new T.MeshToonMaterial({ color: c }));
// The corporal's buckler and a short sword: copies of the boy's own (LOOKS.lad, on G.corin, who is out of sight in these scenes or
// already wearing it), so that what lies on the grave is what the boy carries from then on. The buckler's face is along +z, its
// top up (so lookAt turns the face to a point); the sword's point is along +y from the grip.
const copyOf = (src, rx, basis) => {
  const C = G.corin;
  if (C.lookName !== 'lad') C.wear('lad', BOY_SCALE);
  const g = new T.Group(),
    inner = new T.Group();
  for (const ch of src(C.rig).children)
    if (ch.isMesh) {
      const m = ch.clone();
      m.castShadow = true;
      inner.add(m);
    }
  if (basis) inner.setRotationFromMatrix(new T.Matrix4().makeBasis(...basis));
  else inner.rotation.x = rx;
  g.add(inner);
  return g;
};
export const buckler = () =>
  copyOf((r) => r.J.shield, 0, [new T.Vector3(0, 0, 1), new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0)]); // (in its joint it faces along x and is long along z)
const shortSword = () => copyOf((r) => r.wTip.parent, -PI / 2); // (in his hand the blade runs along z)
// The corporal's sword, lying along the top of his grave's mound, hilt at the foot and point to the cairn. It is the same short
// sword the boy carries from then on (owner, 6 Dec 2026: the grave's sword looked unlike the one picked up a scene later, and
// went into the dirt): the boy has it, with the buckler, on the pan the same morning.
export function graveSword() {
  const f = 0.25,
    c = Math.cos(f),
    sn = Math.sin(f),
    lx = 0.42,
    x = -4.6 + lx * c,
    z = -52.4 - lx * sn,
    g = new T.Group(),
    s = shortSword();
  s.rotation.x = PI / 2;
  const flat = new T.Group();
  flat.rotation.z = PI / 2;
  flat.add(s);
  g.add(flat);
  /* (turned on its flat: it lay on its edge with the guard standing up) */ const [wx, , wz] = fr3(x, 0, z),
    [mx, , mz] = fr3(-4.6, 0, -52.4);
  g.position.set(wx, Math.max(G.level.height(mx, mz), G.level.height(wx, wz)) + 0.37, wz);
  g.rotation.y = Math.atan2(-c, sn);
  return g;
}
// A prop moved, eased, from where it stands to a place that may move as it goes (a hand, a joint): `to(p, q, s)` fills the place
// each frame. The prop must hang in the scene (its transform is the world's).
const glide = (d, o, to, dur) => {
  const p0 = o.position.clone(),
    q0 = o.quaternion.clone(),
    s0 = o.scale.clone(),
    p = new T.Vector3(),
    q = new T.Quaternion(),
    s = new T.Vector3(1, 1, 1);
  return d
    .tween(dur, (u) => {
      const k = u * u * (3 - 2 * u);
      to(p, q, s);
      o.position.lerpVectors(p0, p, k);
      o.quaternion.slerpQuaternions(q0, q, k);
      o.scale.lerpVectors(s0, s, k);
    })
    .catch(() => {});
};
// a place that stays put
const rest = (pos, quat) => (p, q, s) => {
  p.copy(pos);
  q.copy(quat);
  s.set(1, 1, 1);
};
// where a copyOf() prop must be for its meshes to lie exactly on the rig's own in joint j (the copy's inner group undoes the joint's basis)
const onJoint = (j, o) => {
  const inv = new T.Matrix4(),
    m = new T.Matrix4();
  o.children[0].updateMatrix();
  inv.copy(o.children[0].matrix).invert();
  return (p, q, s) => {
    j.updateWorldMatrix(true, false);
    m.multiplyMatrices(j.matrixWorld, inv).decompose(p, q, s);
  };
};
// A javelin snapped in two, lying where it was pulled out of him (the beacon, and by the trough the night he dies).
export function snapped(x, z, yaw, blood = false) {
  const g = brokenJavelin(blood);
  g.position.set(x, G.level.height(x, z) + 0.022, z);
  g.rotation.y = yaw;
  return G.prop(g);
}

// 'caravan' (Act I, excursion 1, "the lost caravan"; docs/story.md, "The excursions"): a few weeks after the picket. The sergeant gives
// him the dead corporal's stripe, and the corporal's runner with it, and sends him with Hale, Brann, Wren and Corin out along
// the old road to find a caravan that is overdue from the deep desert. They find it stopped in a dry wash (world/wash.js):
// no beasts, no drivers, the goods untouched, the water casks stove in, and the tracks of everyone walked off north, deeper in.
// Under a wagon, the drover from the waystation, who knew one of the pale ones, and is killed by a javelin before he can finish
// saying it (owner, 16 Dec 2026). Raiders walk in from both ends of the bend with ropes; Corin goes after the one who threw it and is
// roped and hauled off, and the corporal gets him back. On the way home the first of the Veiled (TYPES.lone) is up on the rocks, and
// jumps down to the corporal alone; he gets up again; more come down off both banks. All lines are drafts.
// (Glass blades are the only hint: no Vessa, no word of the Usurper. That is for the midpoint.)
export const CPL = 'Corporal'; // his speaker label from here on, until he is made captain
export const wa = (x, z) => [WASH.x + x, WASH.z + z],
  wa3 = (x, y, z) => [WASH.x + x, y + G.level.height(WASH.x + x, WASH.z + z), WASH.z + z]; // (wa3: y is above the ground there)
export const WREN = SQ('wren');
// the four who go with him: each with his own place behind the corporal's shoulder. Corin a few weeks on: a short sword and a buckler now, and still small for the line.
// With no `at`, each is put in his place for the way the corporal faces (Ally.fallIn), ready to march.
export const squad = (at) => {
  const mk = (name, look, scale, slot, i) => {
    const a = G.enlist({ soldier: true, name, look, scale, slot, at: at && at[i] });
    if (!at) a.fallIn();
    return a;
  };
  const S = {
    hale: mk('HALE', SQ('hale'), SC('hale'), [4.2, 2.6], 0),
    brann: mk('BRANN', SQ('brann'), SC('brann'), SHOULDER_L, 1),
    wren: mk('WREN', WREN, SC('wren'), [0.9, 6.2], 2),
    corin: mk('CORIN', LOOKS.lad, BOY_SCALE, [-1.6, 1.5], 3),
  };
  S.corin.hp = S.corin.maxHp = 150;
  return S;
};

// The black tents (chapters/tents.js; places in the camp's own numbers). Made again on 1 Jan 2027: the notes log's eighty-first batch.
export const te = (x, z) => [TENTS.x + x, TENTS.z + z],
  te3 = (x, y, z) => [TENTS.x + x, y + G.level.height(TENTS.x + x, TENTS.z + z), TENTS.z + z];

// The tracks north (owner, 22 Nov 2026: he knows the glass, thinks his nightmare is coming back, and has to go and look; by
// the end he has seen it and knows whose it is; and someone dies). He goes back out along the drivers' tracks, and the
// sergeant, who will not send five again, comes with them. A new site, 'hollow' (world/hollow.js): the drivers stand in it,
// turned to glass, before a door of glass with no wall. The Veiled get up among them. When it is over one of them gets up
// once more behind the corporal, and the sergeant takes the blade meant for him. Dying, with the glass going up through him,
// he speaks in a voice that is not his: the Usurper's, who says again what he said at the sealing. All lines are drafts.
export const ho = (x, z) => [HOLLOW.x + x, HOLLOW.z + z],
  ho3 = (x, y, z) => [HOLLOW.x + x, y + G.level.height(HOLLOW.x + x, HOLLOW.z + z), HOLLOW.z + z];
export const deep = (k) => playMusic(k, { cross: 3, fade: 4, over: true }); // the chapter's music: the waystation's theme at the picket (owner, 22 Nov 2026: not the corporal's), its own from the first driver to the door, the caravan's for the fight, and the sealing's for the sergeant's death
