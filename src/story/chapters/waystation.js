// The 'waystation' chapter. Moved whole from mission.js; what several chapters share is in helpers.js.
import * as T from 'three';
import { G } from '../../core/game.js';
import { SFX, stopMusic, playMusic, preloadMusic } from '../../core/audio.js';
import { PI, rnd, lerp, clamp, wrap } from '../../core/util.js';
import { ui } from '../../ui/hud.js';
import { cam } from '../../world/camera.js';
import { OBSTACLES } from '../../world/level.js';
import { work } from '../../world/craft.js';
import { straw } from '../../world/fittings.js';
import { PZ, C, P as pose } from '../../actors/anim.js';
import { JI, bakeGear, jointedHand } from '../../actors/rig.js';
import { GRIP } from '../../actors/fingers.js';
import { FX, shock, blood } from '../../gfx/fx.js';
import { CL } from '../../actors/anim.js';
import { ready } from '../../actors/char.js';
import { lookOf } from '../../actors/enemy.js';
import { Extra } from '../../actors/extra.js';
import { LOOKS, ATK } from '../../actors/data.js';
import { coilOn, woundOn } from '../../actors/snare.js';
import {
  stage,
  live,
  glance,
  wy,
  wy3,
  makeBead,
  handOf,
  KNEE,
  findShard,
  chores,
  unchore,
  stroll,
  closeOn,
  pass,
  finger,
  inYard,
  turnTo,
  march,
  settled,
  LF,
  km,
  hiltOf,
  sheathe,
} from '../helpers.js';

const flank = (s) => wy(s * rnd(8, 13), rnd(15.6, 19.6)); // outside the north wall, east (1) or west (-1) of the gate: out of sight from the yard, and they come round to the gate (route() in level.js)
// The waystation's raiders take more cutting than elsewhere (owner, 19 Nov 2026: the fights there were over too quickly).
const TOUGH = { hpMul: 1.3 };
// One raider over the yard's north wall, east (1) or west (-1) of the gate: on its top, then down into the yard.
const overWall = (s, kind = 'raider') =>
  G.spawn(kind, ...wy(s * rnd(8, 10), 12.6), { ...TOUGH, vault: { to: wy(s * rnd(7.5, 9), 10.4), h: 4.6 } });

// The waystation's people and the kick (owner, 5 Dec 2026). KEEPER: the man who keeps the stable. BOUND: on his knees,
// wrists together before him, and roped (woundOn, actors/snare.js: they are 8 cm apart, as in WRISTS). TIE: the raider bent
// to a kneeling man's wrists. HOLD: the yard hand's hands taken and held out. RKICK: up off his knee into a front kick, the
// heel driven into the chest of the man tying him (the Door's chamber and extension, PZ.kc / PZ.ks, risen into from a
// crouch instead of skipped into: an echo of that kick, not the kick itself).
const KEEPER = LOOKS.keeper;
// The two who take his arms at the end, and walk him out at the muster: the same faces. (`rests`: their right hands are made open too.)
const TAKERS = [3, 7].map((i) => ({ ...LF(i, LOOKS.soldier), rests: true }));
const BOUND = pose(
  {
    spine: [0.2],
    chest: [0.06],
    neck: [0.34],
    shL: [-0.5, -0.3, -0.3],
    elL: [-1.25],
    haL: [0],
    shR: [-0.5, 0.3, 0.3],
    elR: [-1.25],
    haR: [0],
  },
  PZ.kneel,
);
const HOLD = pose(
  {
    spine: [0.08],
    neck: [0.12],
    shL: [-0.7, 0, -0.32],
    elL: [-0.95],
    haL: [0],
    shR: [-0.7, 0, 0.32],
    elR: [-0.95],
    haR: [0],
  },
  PZ.kneelBy,
);
const TIE = pose({
  pos: [0, -0.14, 0.16],
  spine: [0.72],
  chest: [0.24],
  neck: [0.2],
  shL: [-1.2, 0, -0.22],
  elL: [-0.45],
  shR: [-1.2, 0, 0.22],
  elR: [-0.45],
  thL: [-0.4],
  knL: [0.6],
  anL: [-0.2],
  thR: [-0.2],
  knR: [0.45],
  anR: [-0.25],
});
// KNELT: on his knees, hands on his thighs, not yet tied. TYING: the raider really ties a man's wrists: bends, winds the rope
// hand over hand, and pulls the knot tight (owner, 6 Dec 2026: he only held his hands there, and the kneelers had theirs out already).
const KNELT = pose(
  {
    spine: [0.24],
    chest: [0.08],
    neck: [0.42],
    shL: [-0.22, 0, -0.1],
    elL: [-0.75],
    haL: [0],
    shR: [-0.22, 0, 0.1],
    elR: [-0.75],
    haR: [0],
  },
  PZ.kneel,
);
const WRISTS = pose(
  { shL: [-0.95, -0.3, -0.29], elL: [-0.5], shR: [-0.95, 0.3, 0.29], elR: [-0.5], spine: [0.3], chest: [0.12] },
  BOUND,
); // the kneeler's hands pulled out to the man tying them
const TIE_A = pose(
    { shL: [-1.2, 0, -0.18], elL: [-0.3], haL: [0.45], shR: [-1.05, 0, 0.3], elR: [-0.75], haR: [-0.4] },
    TIE,
  ),
  TIE_B = pose(
    { shL: [-1.05, 0, -0.3], elL: [-0.75], haL: [-0.4], shR: [-1.2, 0, 0.18], elR: [-0.3], haR: [0.45] },
    TIE,
  );
// The one he kicked, getting up (owner, 1 Jan 2027): sitting up off his back on one hand, onto a knee, and to his feet with his eyes on him.
const SAT = pose({
    hips: [-0.6, 0, 0],
    pos: [0, -0.76, -0.1],
    spine: [0.3],
    chest: [0.12],
    neck: [0.2],
    thL: [-1.65, 0, 0.16],
    knL: [1.55],
    anL: [0.5],
    thR: [-1.05, 0, -0.18],
    knR: [0.25],
    anR: [0.3],
    shL: [0.9, 0, 0.4],
    elL: [-0.1],
    shR: [0.1, 0, -0.55],
    elR: [-0.5],
    haR: [1],
  }),
  // (on both feet, his sword down before him: in the guard he fights in, his other hand lies along the blade)
  UPRIGHT = pose(
    { spine: [0.1], neck: [-0.06, 0.1, 0], shR: [-0.3, 0, -0.25], elR: [-0.55], shL: [0.1, 0, 0.3], elL: [-0.45] },
    PZ.rise3,
  ),
  ONKNEE = pose({ spine: [0.3], neck: [-0.42], shR: [-0.2, 0, -0.35], elR: [-0.6] }, PZ.d1);
// The yard hand before the raised blade (owner, 2 Jan 2027: he only stood there): one foot goes back, and he is in the captain's own
// guard with nothing in his hands, the left forearm higher than it goes with a shield on it, or it is lost against him. SETS: into it,
// and breathing there until he is stopped. His front foot stays where it is, so his body goes GIVES back with the one behind, and comes
// up again as his hands go down.
const BACKSTEP = pose(
    {
      pos: [0, -0.05, 0],
      spine: [0.1],
      thL: [-0.26, 0.12, 0.06],
      knL: [0.4],
      anL: [-0.14],
      thR: [0.12, 0, -0.06],
      knR: [0.85],
      anR: [0.1],
      shL: [-0.9, 0, 0.25],
      elL: [-1.35, 0, -0.35],
    },
    PZ.guard,
  ),
  SET = pose(
    { spine: [0.06, 0.1, 0], shL: [-1.0, 0, 0.1], elL: [-1.4, 0, -0.75], shR: [0.1, 0, -0.34], elR: [-1.3] },
    PZ.guard,
  ),
  SET2 = pose(
    { spine: [0.09, 0.1, 0], chest: [0.03, 0.1, 0], shL: [-0.95, 0, 0.1], shR: [0.14, 0, -0.36], pos: [0, -0.082, 0] },
    SET,
  ),
  SETS = C(
    30,
    [0.16, BACKSTEP],
    [0.46, SET, 'o'],
    ...Array.from({ length: 20 }, (_, i) => [1.9 + i * 1.4, i % 2 ? SET : SET2]),
  ),
  GIVES = 0.28;
const GETUP = C(2.6, [0, SAT], [0.3, SAT], [0.9, ONKNEE], [1.2, ONKNEE], [1.95, UPRIGHT], [2.6, UPRIGHT]);
const TIE_Y = pose({ spine: [0.42], shL: [-0.75, 0, -0.5], elL: [-1.25], shR: [-0.75, 0, 0.5], elR: [-1.25] }, TIE);
const TYING = C(
  2.4,
  [0.3, TIE],
  [0.58, TIE_A],
  [0.84, TIE_B],
  [1.1, TIE_A],
  [1.36, TIE_B],
  [1.6, TIE],
  [1.8, TIE_Y, 'o'],
  [2.4, TIE_Y],
);
// SLAIN: how the gate's guard lies (owner, 25 Dec 2026: he went through the floor): face down on it, his shield on its back, and his sword
// arm flung out ahead of him, the way he turned as he fell (FELL): toward the place his sword is shown at and taken from (SW).
const SLAIN = C(1.1, [0.3, PZ.d1], [0.75, PZ.prone2, 'i']),
  FELL = PI + 0.67;
// He looks at the man he stands over, and holds his blade down and away from him: laid over whatever he does until it is let go. (Owner,
// 25 Dec 2026: the raider who says "Hands." looked straight ahead, over the yard hand; and his blade lay across the yard hand's face.)
// `on.look` and `on.low`: how much of each, 0 to 1.
const standsOver = (c, who) => {
  const own = c.layer,
    o = new Float32Array(c.cur.length),
    at = new T.Vector3(),
    on = {
      look: 0,
      low: 0,
      off: () => {
        c.layer = own;
        c.gaze = null;
        c.lids = 0;
      },
    };
  c.layer = function (q) {
    o.set(own ? own.call(c, q) : q);
    who.rig.J.neck.getWorldPosition(at);
    const down = Math.atan2(c.pos.y + 1.56 * c.scale - at.y, Math.max(0.5, Math.hypot(at.x - c.pos.x, at.z - c.pos.z))),
      side = clamp(wrap(c.angleTo(who) - c.face), -1.1, 1.1),
      put = (j, x, y, z, k) =>
        [x, y, z].forEach((v, i) => {
          o[JI[j] * 3 + i] = lerp(o[JI[j] * 3 + i], v, k);
        });
    // (his trunk leans already: his neck has the rest of the way to go)
    put('neck', down * 1.05 - o[JI.spine * 3] - o[JI.chest * 3], side, 0, on.look);
    c.gaze = [0.2 * on.look, clamp(side, -0.12, 0.12) * on.look]; // (and his eyes go down with it, and their lids)
    c.lids = 0.22 * on.look;
    put('shR', 0.16, 0, -0.34, on.low);
    put('elR', -0.16, 0, 0, on.low);
    put('haR', 1.32, 0, 0, on.low);
    return o;
  };
  return on;
};
// "Put it down.", and he does (owner, 30 Dec 2026: he only crouched, and his sword was on the ground; no close shot of it; and both at once,
// one after the other took too long): down on one knee, his shield slipping off his arm into his hand on the way, the blade laid flat in the
// dirt and the shield on its face in one movement; his fingers off both, and up with nothing in his hands. As they are keyed (`noLayer`), on
// the knee he takes the shard on (KNEE). TO: on his way down. OVER, LAID: both of them a hand's length over the ground, and on it: the sword
// 57 cm before him, its blade out across him to his left; the shield by his left foot, its point toward him (the soldier who takes that arm
// trod on it when it lay the other way).
const DOWNWARD = pose({ hips: [0.401], neck: [-0.35], thL: [-1.892, -0.12, -0.02], thR: [-0.069, 0, -0.1] }, KNEE),
  TO = pose(
    {
      hips: [0.2],
      spine: [0.3, 0.1, 0],
      chest: [0.2],
      neck: [-0.1],
      shL: [-0.7, 0.2, 0.25],
      elL: [-0.9],
      shR: [-0.5, -0.35, -0.2],
      elR: [-0.5],
      haR: [0.2, 0.8, -0.2],
    },
    DOWNWARD,
  ),
  OVER = pose(
    {
      spine: [0.3, 0.033, 0],
      chest: [0.511, 0.209, 0],
      shL: [-1.82, 1.628, 0.522],
      elL: [-0.15],
      haL: [0.135, -1.507, 1.662],
      shR: [-1.193, -0.799, 0.038],
      elR: [-0.215],
      haR: [-1.129, 1.977, -0.393],
    },
    DOWNWARD,
  ),
  LAID = pose(
    {
      spine: [0.7, 0.141, 0],
      chest: [0.555, 0.17, 0],
      shL: [-1.505, 1.037, -0.141],
      elL: [-0.15],
      haL: [0.187, -0.814, 1.374],
      shR: [-1.587, -0.805, -0.023],
      elR: [-0.317],
      haR: [-0.58, 1.824, -0.92],
    },
    DOWNWARD,
  );
// He is seen from before him, and some way off, from here to the end of it. What it returns is what lies there.
async function laysDown(d) {
  const P = G.player,
    rig = P.rig,
    { x, z } = P.pos,
    a = P.face,
    from = (y, f) => [x + Math.sin(a) * f, y, z + Math.cos(a) * f],
    eased = (u) => u * u * (3 - 2 * u),
    m = new T.Matrix4(),
    p = new T.Vector3(),
    q = new T.Quaternion(),
    s = new T.Vector3();
  // At this cut he has hands whose fingers move, the hilt in one of them; and a shield that can leave his arm is there, out of sight.
  const own = rig.wTip.parent,
    sword = new T.Group(),
    lid = G.prop(bakeGear(LOOKS.drifter, 'shield')),
    [r, l] = ['R', 'L'].map((side) => jointedHand(rig, LOOKS.drifter, side));
  for (const c of own.children)
    if (c.isMesh) {
      const o = c.clone();
      o.material = c.material.clone();
      sword.add(o);
    }
  own.visible = lid.visible = false;
  sword.scale.setScalar(1 / r.size);
  r.thing.add(sword);
  r.hold(GRIP.haft);
  l.hold(GRIP.haft);
  G.prop(new T.Group()).addEventListener('removed', () => {
    r.away();
    l.away();
    P.look = ''; // (he is dressed anew wherever he is next)
  });
  // square in front of him, between the two soldiers at his shoulders (from off to one side, one of their helms filled the frame)
  cam.shot(from(1.7, 3.85), from(0.9, 0));
  cam.shot(from(1.65, 3.45), from(1.0, 0), 4.5);
  await d.wait(0.15);
  P.state = 'cine';
  P.noLayer = true;
  P.play(C(1.25, [0, TO], [0.25, TO], [0.85, OVER], [1.25, LAID, 'o']), 0.4);
  await d.wait(0.2);
  // The shield slips down his arm, out of the strap, into his hand, which has it by the lower of the two loops behind it.
  rig.unshield();
  lid.visible = true;
  const held = new T.Matrix4().makeRotationZ(PI).setPosition(-0.085, -0.065, 0),
    p1 = new T.Vector3(),
    q1 = new T.Quaternion();
  await d.tween(0.5, (u) => {
    const k = eased(u);
    P.root.updateMatrixWorld(true);
    rig.J.shield.matrixWorld.decompose(p, q, s);
    m.multiplyMatrices(l.thing.matrixWorld, held).decompose(p1, q1, s);
    lid.position.lerpVectors(p, p1, k);
    lid.quaternion.slerpQuaternions(q, q1, k);
  });
  l.thing.add(lid);
  held.decompose(lid.position, lid.quaternion, lid.scale);
  lid.scale.setScalar(1 / l.size);
  await d.wait(0.58);
  SFX.top();
  // Both are on the ground, and he lets go of both. The sword goes off his fingers on to its pommel (and level, or its point went into the
  // ground); the shield lies on its boss, and goes over on to its point.
  P.root.updateMatrixWorld(true);
  G.scene.attach(sword);
  G.prop(sword);
  const y0 = sword.position.y,
    was = sword.quaternion.clone(),
    way = new T.Vector3(0, 0, 1).applyQuaternion(was),
    flat = new T.Quaternion().setFromUnitVectors(way, way.clone().setY(-0.008).normalize()).multiply(was),
    rock = G.prop(new T.Group());
  rock.position.copy(lid.localToWorld(new T.Vector3(0.086, 0, 0.02)));
  lid.getWorldQuaternion(rock.quaternion);
  rock.updateMatrixWorld(true);
  rock.attach(lid);
  const q0 = rock.quaternion.clone(),
    UP = new T.Vector3(0, 1, 0);
  d.tween(0.55, (u) => {
    const k = u < 0.55 ? (u / 0.55) ** 2 : 1 - 0.16 * Math.sin(((u - 0.55) / 0.45) * PI);
    rock.quaternion.copy(q0).multiply(q.setFromAxisAngle(UP, 0.115 * k));
  }).catch(() => {});
  await d.tween(0.32, (u) => {
    for (const h of [r, l]) h.hold(GRIP.haft, GRIP.leave, eased(u));
    const k = Math.min(1, u * 3);
    sword.position.y = lerp(y0, 0.025, k);
    sword.quaternion.slerpQuaternions(was, flat, k);
  });
  P.stop(0.75);
  P.noLayer = false;
  P.state = 'loco';
  await d.tween(0.6, (u) => {
    for (const h of [r, l]) h.hold(GRIP.leave, GRIP.haft, 0.45 * eased(u)); // (and hang as hands do)
  });
  await d.wait(0.45);
  return [sword, rock];
}
const RKICK_AT = 0.3,
  RKICK = C(1.25, [0.13, PZ.d1, 'o'], [0.23, PZ.kc, 'o'], [RKICK_AT, PZ.ks, 'o'], [0.75, PZ.ks2], [1.25, PZ.kf]);

// Prologue 4: the waystation. Years on, he is a yard hand. One raider comes in quietly behind the gate's
// one guard and cuts him down, and the rest come in off the road at once. They rope the yard's people to take with them, and
// mean to kill the yard hand until one of them looks him over and says they can use him (owner, 5 Dec 2026: they were collecting him;
// later the story shows for what). As he is being tied he kicks the man down and takes up the dead man's sword and shield. The first open fight of the game, in three waves, as the light goes:
// raiders, then quicker ones (the roll is taught), then the one who leads them (the heavy blow).
// A guard officer comes up the road behind them, in at the end, to see what he did.
// He wears a head-wrap (LOOKS.labourer / drifter): nobody here knows his face either.
stage('waystation', {
  checkpoint: true,
  async run(d) {
    ui.fade(1, 0);
    G.resetWorld({ site: 'way', look: 'labourer', player: [...wy(-2.4, -9.6), 0.75], corin: null });
    const P = G.player,
      L = G.level,
      R = [];
    G.cinematic = true;
    ui.cinematic(true);
    P.controlEnabled = false;
    P.calm = true;
    G.freezeAI = true;
    G.maxAtk = 1;
    preloadMusic('granite');
    // (everybody who comes in later, in view: the raiders, the two of them once the sword is his, the column)
    ready(
      ...['raider', 'runner', 'chief'].map((k) => lookOf(k)),
      LOOKS.drifter,
      handOf('drifter'),
      handOf('drover'),
      LOOKS.wayguardBare,
    );
    ready(LOOKS.officer, TAKERS[0], TAKERS[1]);
    const guard = new Extra(LOOKS.wayguard, ...wy(1.7, 9.4), PI),
      drover = new Extra(LOOKS.drover, ...wy(6.3, 2.4), 1.2);
    guard.play(C(0.1, [0, pose({ neck: [0.05, 0.15, 0], chest: [0.06], spine: [0.08] }, guard.cur)]), 0.01);
    guard.work = { kind: 'doze', t0: G.time }; // the one man on the gate: his back to the road, dozing on his feet (his head sinks, and jerks up)
    const loot = [
      [6.2, 4.3, 1.45],
      [5.6, -1.2, 1.8],
      [-6.6, 9.3, -0.9],
    ]; // at the stall, the cart and the carter's load // where the first three stand over the goods, and which way they face
    // The yard's other two (owner, 5 Dec 2026): a carter at the well and the stable's keeper. When the raiders come they are
    // roped and put on their knees by the west gate tower (LINE), to be led out to the beasts on the road; the yard hand was
    // to kneel beside them (ME_AT). SW: where the dead guard's sword lies, by his hand.
    const DUCK = [7.3, 1.1],
      SPY = [10.0, -1.2],
      ROUND = [
        [8.2, 1.45],
        [10.1, 0.9],
      ]; // the drover: where he goes down when the raiders come in (behind the sacks off the cart), the way round (over the low ends of the cart's shafts: the cart, its shafts and the stall are one ring of obstacles, so he goes unbound), and where he watches from, the cart between him and them
    let camYaw = -PI / 2;
    const LINE = [
        [-3.7, 9.2],
        [-4.9, 9.1],
      ],
      ME_AT = [
        -2.5, 9.2,
      ] /* (owner, 5 Dec 2026: at 10.1 their knees and feet went into the tower's footing, which comes out to 10.8) */,
      SW = wy(0.9, 8.4);
    let dropped = null;
    const caught = [new Extra(LOOKS.carter, ...wy(-4.7, 4.6), -PI / 2), new Extra(KEEPER, ...wy(-6.0, -2.4), -PI / 2)];
    // knelt: put on his knees at the line, hands on his thighs, not yet tied. bind: his wrists roped before him. tie: a raider
    // bends to him and does it, in view: the hands are pulled out, the rope wound on and the knot yanked tight.
    const knelt = (c, at) => {
      if (c.knelt) return;
      c.knelt = true;
      c.unbound = true;
      /* (inside the obstacle laid for him: bound, he was pushed out of it, most of a metre north into the tower's footing, and the man tying him then stood where he should have knelt) */ if (
        at
      )
        c.place(...wy(...at), PI);
      c.to = null;
      c.face = PI;
      c.watch = null;
      c.play(at ? C(0.1, [0, KNELT]) : C(1.0, [0.4, PZ.d1], [1.0, KNELT]), at ? 0.01 : 0.3);
      OBSTACLES.push({ x: c.pos.x, z: c.pos.z, r: 0.5 });
    };
    const bind = (c, dur = 0.01) => {
      if (c.bound) return;
      c.bound = true;
      c.rope = woundOn(c);
      c.play(C(0.1, [0, BOUND]), dur);
    };
    const roped = (c, at) => {
      knelt(c, at);
      bind(c);
    };
    const tie = async (r, c) => {
      if (c.bound || r.dead) return;
      const blade = r.rig.wTip.parent;
      r.vel.set(0, 0, 0);
      r.face = r.angleTo(c);
      r.unbound = true;
      /* (he walks up to a mark well clear of the kneeler's obstacle, and takes the last step in free of it: with his mark on its edge he was squeezed through the line and stuck behind it) */ blade.visible = false;
      r.play(TYING, 0.3); // (his blade is put away while both hands work: a cheat)
      {
        const x0 = r.pos.x,
          z0 = r.pos.z,
          l = Math.hypot(x0 - c.pos.x, z0 - c.pos.z) || 1,
          x1 = c.pos.x + ((x0 - c.pos.x) / l) * 1.02,
          z1 = c.pos.z + ((z0 - c.pos.z) / l) * 1.02;
        /* (no nearer: the kneeler is an obstacle half a metre round, and at 0.74 he stood in it and could not walk away) */ d.tween(
          0.3,
          (u) => {
            r.pos.x = lerp(x0, x1, u);
            r.pos.z = lerp(z0, z1, u);
          },
        ).catch(() => {});
      } // a last half step in, so his hands are at the wrists
      try {
        await d.wait(0.3);
        bind(c, 0.45);
        c.play(C(0.1, [0, WRISTS]), 0.45);
        c.rope.visible = false;
        await d.wait(0.5);
        c.rope.visible = true;
        await d.wait(1.0);
        c.play(C(0.1, [0, BOUND]), 0.5); // the hands are pulled out to him; the rope goes on; and the knot is yanked tight
        await d.tween(0.3, (u) => {
          c.lookP = 0.22 * Math.sin(u * PI);
        });
        await d.wait(0.35);
      } finally {
        c.lookP = 0;
        blade.visible = true;
        if (!r.dead && r.clip === TYING) r.stop(0.4);
        const x0 = r.pos.x,
          z0 = r.pos.z,
          l = Math.hypot(x0 - c.pos.x, z0 - c.pos.z) || 1,
          k = Math.max(0, 1.45 - l) / l;
        d.tween(0.4, (u) => {
          r.pos.x = x0 + (x0 - c.pos.x) * k * u;
          r.pos.z = z0 + (z0 - c.pos.z) * k * u;
        }).then(
          () => {
            r.unbound = false;
          },
          () => {
            r.unbound = false;
          },
        );
        await d.wait(0.4).catch(() => {});
      }
    }; // and a step back out before he walks on
    if (!G.seenWay) {
      G.seenWay = true;
      ui.letterbox(true); // (a turning point: the bars, as in the opening)
      // The end of a working day, and everyone at it: the carter winds up a bucket at the well, the keeper carries hay from the
      // bales to the trough, the drover sets his stall straight (owner, 6 Dec 2026: they stood about like statues).
      {
        const [c0, k0] = caught;
        c0.place(...wy(-4.25, 5.35), -PI / 2);
        chores(d, c0, [
          ['do', 'crank', 3.6],
          ['do', null, 1.1],
          ['do', 'crank', 2.8],
          ['do', 'reach', 1.8],
        ]).catch(() => {});
        const hay = new T.Group(),
          W = work();
        W.at(0, -0.16, 0, 0, () => straw(W, 0.62, 0.17, { seed: 4 }));
        W.done(hay);
        hay.position.set(0, -0.06, 0.4);
        hay.visible = false;
        k0.rig.breast.add(hay);
        k0.held = hay;
        k0.place(...wy(-7.2, -6.0), -PI / 2);
        chores(d, k0, [
          ['do', 'lift', 1.4],
          () => {
            hay.visible = true;
          },
          ['go', ...wy(-6.5, -4.4), 1.2, null, 'carry'],
          ['go', ...wy(-7.35, -2.5), 1.2, -PI / 2, 'carry'],
          ['do', 'toss', 0.4],
          () => {
            hay.visible = false;
          },
          ['do', 'toss', 0.6],
          ['do', null, 0.5],
          ['go', ...wy(-6.5, -4.4), 1.4],
          ['go', ...wy(-7.2, -6.0), 1.4, -PI / 2],
        ]).catch(() => {});
        drover.unbound = true;
        drover.place(...wy(8.8, 3.3), PI / 2);
        /* (up against his trestle: the stall's obstacles held him a metre and a half off it, among the bowls) */ chores(
          d,
          drover,
          [
            ['do', 'reach', 3.4],
            ['go', ...wy(8.8, 4.4), 1.0, PI / 2],
            ['do', 'reach', 3.4],
            ['go', ...wy(8.8, 3.3), 1.0, PI / 2],
          ],
        ).catch(() => {});
      }
      // The end of a working day. He crosses the yard, and nobody looks at him.
      cam.shot(wy3(-6.4, 2.3, -10.4), wy3(0.6, 1.5, -2));
      cam.shot(wy3(-5.6, 2.0, -8.8), wy3(1.2, 1.5, 0), 7);
      ui.fade(0, 2.4);
      playMusic('well', { cross: 2, fade: 2.5 }); // the yard's own quiet theme // from beside the house door, past the awning post, up the yard to the gate
      stroll(d, ...wy(2.4, -2.2), 1.25, 9).catch(() => {});
      await d.wait(4.6);
      // (Owner, Nov 2026: it used to be a horn and a guard standing ready.) A raider comes in under the arch behind the
      // guard, alone and quietly. The yard hand sees him; the guard does not.
      R.push(G.spawn('raider', ...wy(1.4, 16.5)));
      const creep = march(d, R[0], ...wy(1.75, 10.8), 1.7);
      creep.catch(() => {});
      cam.shot(wy3(-2.8, 1.5, 4.2), wy3(1.5, 1.4, 10.6));
      cam.shot(wy3(-2.3, 1.45, 5.6), wy3(1.6, 1.35, 10.8), 5);
      await d.wait(1.9);
      // On him: he stops in his stride, and his head comes round to the gate.
      P.walk = null;
      {
        const x = P.pos.x,
          z = P.pos.z;
        cam.shot([x - 0.5, 1.5, z + 2.3], [x, 1.5, z]);
        cam.shot([x - 0.4, 1.52, z + 1.9], [x, 1.52, z], 2);
      }
      turnTo(d, P, P.angleTo(guard), 0.35).catch(() => {});
      await d.wait(1.1);
      // The blow, from behind. Nothing announces it.
      cam.shot(wy3(-0.9, 1.3, 7.2), wy3(1.7, 1.3, 10.4));
      cam.shot(wy3(-0.7, 1.25, 7.6), wy3(1.7, 1.2, 10.2), 3);
      await creep;
      const m = R[0].type.moves[0];
      R[0].face = R[0].angleTo(guard);
      R[0].play(m.clip, 0.12);
      await d.wait(m.wind);
      SFX.swing(0.8);
      await d.wait(0.1);
      {
        const dir = new T.Vector3(guard.pos.x - R[0].pos.x, 0, guard.pos.z - R[0].pos.z).normalize();
        SFX.big();
        SFX.die();
        guard.flash = 1; // (owner, 5 Dec 2026: the yard's theme plays on through the killing; it goes out as he is put on his knees, and the fighting's comes in on the kick)
        blood(new T.Vector3(guard.pos.x, 1.15, guard.pos.z), dir, 2, true, R[0]);
        guard.lie(SLAIN);
        {
          const f0 = guard.face,
            df = wrap(FELL - f0);
          d.tween(0.7, (u) => {
            guard.face = f0 + df * u;
          }).catch(() => {});
        }
        guard.vel.copy(dir).multiplyScalar(2.5);
      }
      // He starts back from it: his hands come up and his weight goes onto his heels. (His face is wrapped: the body has to say it.)
      {
        const x = P.pos.x,
          z = P.pos.z,
          a = P.face + 0.5;
        cam.shot([x + Math.sin(a) * 2.1, 1.45, z + Math.cos(a) * 2.1], [x, 1.42, z]);
        cam.shot([x + Math.sin(a) * 2.6, 1.5, z + Math.cos(a) * 2.6], [x, 1.42, z], 1.8);
        const idle = new Float32Array(P.cur),
          start = pose(
            {
              spine: [-0.22, 0, 0],
              chest: [-0.14, 0, 0],
              neck: [0.14, 0, 0],
              shL: [-0.8, 0, 0.5],
              elL: [-1.5, 0, -0.3],
              shR: [-0.65, 0, -0.5],
              elR: [-1.4, 0, 0],
              pos: [0, -0.05, -0.1],
            },
            idle,
          );
        P.state = 'cine';
        P.play(
          C(
            1.4,
            [0.12, start, 'o'],
            [0.6, start],
            [
              1.4,
              pose(
                {
                  spine: [-0.08, 0, 0],
                  chest: [-0.05, 0, 0],
                  shL: [-0.3, 0, 0.3],
                  elL: [-0.9, 0, 0],
                  shR: [-0.25, 0, -0.3],
                  elR: [-0.8, 0, 0],
                },
                idle,
              ),
            ],
          ),
          0.06,
        );
        P.vel.set(-Math.sin(P.face) * 2.4, 0, -Math.cos(P.face) * 2.4);
      }
      await d.wait(1.4);
      // Then the rest of them come running in off the road.
      // (Owner, 5 Dec 2026: they come for people as well as goods. The clans pay the Witches in strangers (docs/story.md, "Why
      // the clans raid"), and this is the first time the game shows it. Nothing says so: the carter and the keeper are roped and
      // put on their knees by the gate tower, and the yard hand is spared to be the third. He will not be tied.)
      // The yard's own theme plays on through the killing and his walk to the line, and drains away as he kneels; then only the wind, until the kick.
      for (const [x, z] of [
        [-1.4, 19],
        [0.5, 21.5],
      ])
        R.push(G.spawn('raider', ...wy(x, z)));
      cam.shot(wy3(-3.2, 1.5, 3.6), wy3(0.9, 1.5, 10.5));
      cam.shot(wy3(-2.6, 1.4, 5), wy3(1.2, 1.3, 10.5), 3.5);
      unchore(drover);
      drover.sneak = 1;
      drover.go(...wy(...DUCK), 2.3, -1.85); // bent double, down by the cart's shafts: nobody has looked his way yet (owner, 5 Dec 2026: he is seen hiding, not found standing)
      // the second one in goes for the carter and the keeper, and drives them to the gate tower ahead of him
      for (const [i, c] of caught.entries()) {
        c.watch = null;
        unchore(c);
        d.wait(0.5 + i * 0.6).then(
          () => c.go(...wy(...LINE[i]), 2.7, PI),
          () => {},
        );
        {
          const t0 = G.time;
          d.until(
            () =>
              (c.fixed &&
                G.time - t0 > 1.5 &&
                Math.hypot(c.pos.x - wy(...LINE[i])[0], c.pos.z - wy(...LINE[i])[1]) < 0.7) ||
              G.time - t0 > 9,
          ).then(
            () => knelt(c, Math.hypot(c.pos.x - wy(...LINE[i])[0], c.pos.z - wy(...LINE[i])[1]) > 0.7 ? LINE[i] : null),
            () => {},
          );
        }
      }
      march(d, R[2], ...wy(-1.6, 9.0), 5)
        .then(() => march(d, R[2], ...wy(-6.1, 8.2), 2.4))
        .then(() => {
          R[2].stop(0.3);
          R[2].face = Math.atan2(1.6, 1.6);
          const t0 = G.time;
          return d.until(() => caught[1].knelt || G.time - t0 > 8);
        })
        .then(() => march(d, R[2], ...wy(LINE[1][0], LINE[1][1] - 1.45), 2.0))
        .then(() => tie(R[2], caught[1])) // he ties the keeper's wrists there and then; the carter's are tied later, in view, as the yard hand watches
        .then(() => march(d, R[2], ...wy(-6.1, 8.2), 1.8))
        .then(() => {
          R[2].stop(0.3);
          R[2].face = Math.atan2(1.6, 1.6);
        })
        .catch(() => {}); // (then he stands off to their side, clear of the shot of the line)
      // (Owner, Nov 2026: it went straight from the kill to "leave that one"; then, that the walk up took too long.) The one who
      // killed the guard does not look round: he is already walking at the yard hand, at a stride, while the others
      // run in behind him, so he is nearly there when the camera comes back. The yard hand does not back away.
      R[0].voice = 'Raider';
      R[1].voice = 'Second raider';
      const k = R[0],
        dx = k.pos.x - P.pos.x,
        dz = k.pos.z - P.pos.z,
        l = Math.hypot(dx, dz) || 1,
        kx = P.pos.x + (dx / l) * 2.1,
        kz = P.pos.z + (dz / l) * 2.1,
        a = Math.atan2(dx, dz);
      {
        k.stop(0.3);
        /* out of the cut he killed the guard with: he was held in its last pose and slid across the yard */ const near =
          march(d, k, ...wy(0.0, 9.2), 3.1).then(() => march(d, k, kx, kz, 3.1)); // (round the man he has killed, and not over him)
        near.catch(() => {});
        march(d, R[1], ...wy(-1.6, 9.8), 5)
          .then(
            () => march(d, R[1], kx + (dx / l) * 1.6 - (dz / l) * 1.3, kz + (dz / l) * 1.6 + (dx / l) * 1.3, 5),
            () => {},
          )
          .then(
            () => {
              R[1].stop(0.3);
              R[1].face = R[1].angleTo(P);
            },
            () => {},
          ); // the second, a step behind him and to one side
        await d.wait(1.7);
        P.stop(0.5);
        P.state = 'loco';
        turnTo(d, P, a, 0.4).catch(() => {});
        cam.shot(
          [P.pos.x - Math.sin(a) * 1.6 + Math.cos(a) * 0.7, 1.6, P.pos.z - Math.cos(a) * 1.6 - Math.sin(a) * 0.7],
          [kx, 1.4, kz],
        );
        cam.shot(
          [P.pos.x - Math.sin(a) * 1.2 + Math.cos(a) * 0.6, 1.6, P.pos.z - Math.cos(a) * 1.2 - Math.sin(a) * 0.6],
          [kx, 1.45, kz],
          3,
        ); // over his shoulder for the last few strides
        await near;
        k.stop(0.3);
        k.face = k.angleTo(P);
        await d.wait(0.3);
      }
      // He means to finish it: the blade goes up over his head, and he holds it there.
      const mx = (kx + P.pos.x) / 2,
        mz = (kz + P.pos.z) / 2,
        // (side on; an upright phone had half the raider and the yard hand's back: it looks from farther round behind the raider)
        [sa, s0, s1, to] = innerWidth < innerHeight ? [a + PI / 2 - 0.95, 4.9, 4.5, 0.25] : [a + PI / 2, 3.4, 3.0, 0],
        on = [mx + Math.sin(a) * to, 1.45, mz + Math.cos(a) * to],
        two = () => {
          cam.shot([mx + Math.sin(sa) * s0, 1.6, mz + Math.cos(sa) * s0], on);
          cam.shot([mx + Math.sin(sa) * s1, 1.6, mz + Math.cos(sa) * s1], on, 6);
        };
      // one foot back, or up again: his body goes with it
      const gives = (by, sec) => {
        let was = 0;
        d.tween(sec, (u) => {
          P.pos.x -= Math.sin(a) * by * (u - was);
          P.pos.z -= Math.cos(a) * by * (u - was);
          was = u;
        }).catch(() => {});
      };
      two();
      k.play(CL.raise, 0.35);
      await d.wait(0.25);
      // And the yard hand does not run, or put up his hands. He sets himself for it, as he was taught to long ago: one foot back, his
      // left arm up where the shield would be. (It is what the second raider sees: "Leave him.", "We can use him.")
      P.state = 'cine';
      P.play(SETS, 0.4);
      gives(GIVES, 0.36);
      await d.wait(1.0);
      // The second stops him, and comes round the yard hand, looking him over as a man looks over a beast at market.
      // (Owner, 6 Dec 2026: the raiders' three lines go by on a timer, not a tap: smoother.)
      const line = async (who, text, f) => {
        if (f) f();
        const dur = 1.5 + text.length * 0.05;
        ui.say(who, text, dur);
        await d.wait(dur + 0.3);
      };
      await line('Second raider', 'Leave him.', () => closeOn(R[1], P, { inside: inYard }));
      {
        const s = Math.sign((R[1].pos.x - P.pos.x) * Math.cos(a) - (R[1].pos.z - P.pos.z) * Math.sin(a)) || 1,
          ra = a + s * 1.55; // round to his side, away from the raised blade
        march(d, R[1], P.pos.x + Math.sin(ra) * 1.25, P.pos.z + Math.cos(ra) * 1.25, 1.3).then(
          () => {
            R[1].stop(0.3);
            R[1].face = R[1].angleTo(P);
          },
          () => {},
        );
        const ca = a + s * 0.75;
        cam.shot([P.pos.x + Math.sin(ca) * 2.5, 1.55, P.pos.z + Math.cos(ca) * 2.5], [P.pos.x, 1.45, P.pos.z]);
        cam.shot([P.pos.x + Math.sin(ca) * 2.2, 1.55, P.pos.z + Math.cos(ca) * 2.2], [P.pos.x, 1.47, P.pos.z], 4);
        const eye = d.every(() => {
          R[1].face = R[1].angleTo(P);
          P.lookY = clamp(wrap(P.angleTo(R[1]) - P.face), -0.8, 0.8); // (his guard stays on the blade; his eyes go with the one walking round him)
        });
        await d.wait(1.3);
        // (Owner, 5 Dec 2026: show the drover hiding and spying, and the scene as he sees it.) Over his back, crouched by the
        // cart's shafts: the three of them a few strides off, the blade still up, the second walking round the yard hand.
        // Every eye is on the yard hand, and he takes his chance.
        {
          drover.to = null;
          drover.place(...wy(...DUCK), drover.angleTo(P));
          drover.sneak = 1;
          await d.wait(0.05);
          const b = drover.angleTo(P),
            bx = Math.sin(b),
            bz = Math.cos(b),
            dx0 = drover.pos.x,
            dz0 = drover.pos.z;
          cam.shot([dx0 - bx * 0.85 + bz * 0.42, 1.22, dz0 - bz * 0.85 - bx * 0.42], [P.pos.x, 1.25, P.pos.z], 0, {
            lens: 0.8,
            hand: 0.015,
          });
          cam.shot([dx0 - bx * 0.75 + bz * 0.38, 1.2, dz0 - bz * 0.75 - bx * 0.38], [P.pos.x, 1.25, P.pos.z], 2.4);
          await d.wait(2.1);
          eye();
          // He goes, bent double, round the far side of the cart: from the stall's corner, the yard behind him.
          const [hx, hz] = wy(...SPY);
          drover.unbound = true;
          const t0 = G.time;
          cam.pan(wy3(10.4, 1.05, -3.6), [dx0, 0.75, dz0], [hx, 0.8, hz], 3.4, { lens: 0.85 });
          for (const w of [...ROUND.map((q) => wy(...q)), [hx, hz]]) {
            const last = w[0] === hx;
            drover.go(w[0], w[1], 1.6, last ? Math.atan2(P.pos.x - hx, P.pos.z - hz) : null);
            await d.until(
              () =>
                (last ? drover.fixed : Math.hypot(drover.pos.x - w[0], drover.pos.z - w[1]) < 0.4) || G.time - t0 > 7,
            );
          }
          if (G.time - t0 > 7) drover.place(hx, hz, Math.atan2(P.pos.x - hx, P.pos.z - hz));
          drover.to = null;
          drover.unbound = false;
          await d.wait(0.35);
          // and comes up just far enough to see over the load. What he hears is what he tells the lieutenant at the end.
          d.tween(0.5, (u) => {
            drover.sneak = 1 - 0.55 * u;
          }).catch(() => {});
          // (Owner, 6 Dec 2026: "He'll do" wasn't plain enough; they are taking him. And the music goes out here again, slowly,
          // so the wind is heard under the walk to the line: bringing it in only at the line was tried and undone.)
          await line('Second raider', '...We can use him.', () => {
            const c = drover.angleTo(P),
              cx = Math.sin(c),
              cz = Math.cos(c);
            cam.shot([hx - cx * 0.8 + cz * 0.35, 1.72, hz - cz * 0.8 - cx * 0.35], [P.pos.x, 1.3, P.pos.z], 0, {
              lens: 0.75,
              hand: 0.012,
            });
            stopMusic(7);
            SFX.amb('wind', 0.6, 6);
          });
          // Side on, low, off the cart's tail: he sinks back down out of sight and keeps still.
          cam.shot([hx - 0.25, 0.98, hz - 2.0], [hx - 0.3, 1.0, hz]);
          cam.shot([hx - 0.25, 0.95, hz - 1.8], [hx - 0.3, 0.95, hz], 2.2);
          await d.tween(0.6, (u) => {
            drover.sneak = 0.45 + 0.55 * u;
            drover.lookP = 0.15 * u;
          });
          await d.wait(1.5);
          drover.setVisible(false);
        }
      }
      two();
      k.stop(0.6); // the blade comes down
      // and, when it is down, his hands: there are three of them, and the other two people of the yard are on their knees already
      d.wait(1.1).then(
        () => {
          P.lookY = 0;
          P.stop(0.5);
          P.state = 'loco';
          gives(-GIVES, 0.5);
        },
        () => {},
      );
      await line('Second raider', 'Rope him with the others.');
      march(d, R[1], ...wy(loot[0][0], loot[0][1]), 3.2).then(
        () => {
          R[1].face = loot[0][2];
        },
        () => {},
      ); // and goes to the stall: the goods are going too
      // He is walked up the yard to the gate tower, where the other two kneel with their hands tied. From inside the gate,
      // the line in the foreground and the yard hand coming up the yard at them, the one with the rope behind him.
      {
        // (Owner, 1 Jan 2027: "It's unnecessary watching him walk all the way over". It was seven seconds, and he was out of the
        // picture for the first four. The cut takes the yard with it: he comes into the frame as it opens, the man at his heels.)
        const [ex, ez] = wy(...ME_AT),
          [ox, oz] = innerWidth < innerHeight ? wy(-1.6, 6.75) : wy(-1.12, 5.45), // (an upright phone sees less to that side)
          wa1 = Math.atan2(ex - ox, ez - oz);
        for (const [c, back] of [
          [P, 0],
          [k, 1.75],
        ]) {
          c.place(ox - Math.sin(wa1) * back, oz - Math.cos(wa1) * back, wa1);
          c.vel.set(Math.sin(wa1) * 1.9, 0, Math.cos(wa1) * 1.9);
        }
        cam.shot(wy3(-3.0, 1.4, 4.4), wy3(-3.4, 0.9, 9.3));
        cam.shot(wy3(-3.05, 1.35, 4.7), wy3(-3.3, 0.9, 9.3), 2.6); // the two on their knees against the gate tower, facing us; he is brought up the yard into the frame and put on his knees beside them
        const herd = d.every(() => {
          if (P.walk && !k.dead) {
            const l2 = Math.hypot(P.pos.x - k.pos.x, P.pos.z - k.pos.z),
              sp = clamp(1.9 + (l2 - 1.7) * 2.2, 0, 2.6);
            k.face = k.angleTo(P);
            k.vel.set(((P.pos.x - k.pos.x) / l2) * sp, 0, ((P.pos.z - k.pos.z) / l2) * sp);
          }
        }); // (a steady pace at his heels: it used to stop dead inside 1.5 m and lunge again past it, so his stride, and the sword in his hand, throbbed)
        await stroll(d, ex, ez, 1.9, 8);
        herd();
        if (Math.hypot(P.pos.x - ex, P.pos.z - ez) > 0.5) P.place(ex, ez, P.face);
        await turnTo(d, P, PI, 0.5);
        P.state = 'cine';
        P.play(CL.kneel, 0.3);
        await d.wait(0.9);
        // the rope: a coil in the raider's off hand
        const coil = coilOn(k);
        // He comes round in front of him and bends to his wrists. Side on, low: the kneeling man, the one bending over him.
        // His eyes are on him from here on, and his blade comes down out of the way.
        const over = standsOver(k, P);
        d.tween(0.6, (u) => {
          over.look = over.low = u * u * (3 - 2 * u);
        }).catch(() => {});
        const fx2 = P.pos.x,
          fz2 = P.pos.z - 1.05;
        const into = march(d, k, fx2 + 0.5, fz2 - 0.3, 2.2);
        into.catch(() => {});
        cam.shot([P.pos.x + 2.6, 0.95, P.pos.z - 0.45], [P.pos.x, 0.85, P.pos.z - 0.5]);
        cam.shot([P.pos.x + 2.3, 0.92, P.pos.z - 0.5], [P.pos.x, 0.85, P.pos.z - 0.5], 3);
        await into;
        await march(d, k, fx2, fz2, 1.2);
        k.face = 0;
        k.vel.set(0, 0, 0);
        k.stop(0.4); // stands over him with the rope, and waits
        // (Owner, 5 Dec 2026: a few seconds here, the wind, and him on his knees taking it in until he decides.) The man in
        // front of him stands over him with the rope and waits for his hands. He doesn't give them. He looks at the rope; along the line
        // at the other two, where the third raider is pulling the carter's knot tight; across at the dead man's sword. The man
        // says "Hands." His hands come forward, slowly. A breath of stillness; his eyes come up to the man's face. Then the kick.
        // No music: only the wind. Shots: off his right front at his eye height, the man standing to one side of the frame (WHO; while the man is bent to his wrists, his back and arms cover him from in front and side on, so the man waits upright until the hands come); over each shoulder for
        // what he sees.
        {
          const px = P.pos.x,
            pz = P.pos.z,
            r2 = R[2],
            WHO = (k2) => {
              cam.shot([px + 2.35, 1.05, pz - 1.45], [px - 0.1, 1.0, pz - 0.35]);
              cam.shot([px + 2.1, 1.05, pz - 1.3], [px - 0.1, 1.0, pz - 0.35], k2);
            };
          if (!r2.dead)
            march(d, r2, ...wy(LINE[0][0], LINE[0][1] - 1.45), 2.0)
              .then(() => tie(r2, caught[0]))
              .then(() => march(d, r2, ...wy(loot[1][0], loot[1][1]), 2.6))
              .then(() => {
                r2.stop(0.3);
                r2.face = loot[1][2];
              })
              .catch(() => {}); // the carter's wrists, in the shot along the line; then he goes back to the goods at the cart, out of the way of what follows
          P.play(C(0.8, [0.8, PZ.kneelBy]), 0.7); // up off his heels, back straight: not beaten, taking it in
          WHO(4);
          P.lookP = 0.22;
          await d.wait(1.1); // down at the rope in the man's hands
          P.lookY = 1.15;
          P.lookP = 0.06;
          await d.wait(0.55); // along the line
          cam.shot([px + 0.55, 1.45, pz + 1.5], [px - 1.9, 0.75, pz - 0.2]);
          cam.shot([px + 0.5, 1.42, pz + 1.35], [px - 1.9, 0.75, pz - 0.2], 1.8);
          await d.wait(1.6);
          WHO(3);
          P.lookY = -1.15;
          P.lookP = 0.12;
          await d.wait(0.8); // and the other way, past the man, to the gate
          cam.shot([px + 0.22, 1.2, pz + 0.6], [SW[0], 0.15, SW[1]], 0, { lens: 0.55 });
          cam.shot([px + 0.22, 1.18, pz + 0.5], [SW[0], 0.12, SW[1]], 1.6);
          await d.wait(1.4); // the sword, by the dead man's hand
          P.lookY = 0;
          P.lookP = 0.18;
          cam.shot([px + 0.55, 1.15, pz + 0.75], [k.pos.x, 1.0, k.pos.z]);
          await d.wait(0.35);
          ui.say('Raider', 'Hands.', 2.0);
          await d.wait(1.2);
          WHO(3);
          P.play(C(0.1, [0, HOLD]), 1.3);
          await d.wait(1.5); // they come forward, slowly
          await d.wait(0.4);
          P.lookP = -0.14;
          await d.wait(0.75); // and he looks up at him
          P.lookP = 0;
          P.lookY = 0;
          ui.hideDialogue();
          cam.shot([px + 2.6, 0.95, pz - 0.45], [px, 0.85, pz - 0.5]);
          cam.shot([px + 2.4, 0.93, pz - 0.48], [px, 0.85, pz - 0.5], 2); // cut to side on: the man bends to the wrists with the rope, and the kick takes him bent over
          over.look = over.low = 0;
          k.rig.wTip.parent.visible = false; // (put away over the cut, while both his hands work: as in tie())
          k.play(C(0.1, [0, TIE]), 0.55);
          await d.wait(0.6);
        }
        // ---- The kick. Up off his knee and straight into the man's chest, the heel driven through him. The music comes in on it.
        P.noLayer = true;
        P.play(RKICK, 0.05);
        SFX.tele();
        await d.wait(RKICK_AT);
        const hitAt = new T.Vector3(lerp(k.pos.x, P.pos.x, 0.35), 1.0, lerp(k.pos.z, P.pos.z, 0.35));
        SFX.kick();
        playMusic('granite', { cross: 0.1, fade: 0.25 });
        SFX.amb(null, 0, 4);
        G.hitstop = 0.14;
        G.shake = 0.35;
        G.slow = 1.2;
        k.flash = 0.6;
        k.play(CL.kicked, 0.03);
        k.set('air');
        k.yv = 3.4;
        k.yoff = 0.02;
        k.vel.set(0, 0, -7.2);
        dropped = coil.put(k.pos.x + 0.3, k.pos.z + 0.2); // the rope falls where he stood
        FX.dust.emit(hitAt, 10, 1.6, 0xb8a37c, 0.5, { grav: -1 });
        FX.dust.emit(new T.Vector3(P.pos.x, 0.05, P.pos.z), 8, 1.6, 0xb8a37c, 0.5, { flat: 1, grav: -1 });
        over.off();
        await d.until(() => k.state === 'down');
        k.st = -3.5; // and he stays down a while
        await d.wait(0.55);
        P.stop(0.35);
        P.state = 'loco';
        await d.wait(0.2);
        P.noLayer = false;
        // He goes for the sword (owner, 5 Dec 2026: the run is part of the scene; play is handed over with it in his hand). From
        // beyond the sword, low and long, looking back along his run: the dead man's hand in the foreground and him coming at it.
        {
          const dx = SW[0] - P.pos.x,
            dz = SW[1] - P.pos.z,
            l = Math.hypot(dx, dz) || 1,
            ux = dx / l,
            uz = dz / l;
          const c0 = [SW[0] + ux * 2.6 - uz * 0.9, 0.55, SW[1] + uz * 2.6 + ux * 0.9],
            lk = [SW[0] - ux * 1.2, 0.7, SW[1] - uz * 1.2];
          cam.shot(c0, lk, 0, { lens: 0.7 });
          k.rig.wTip.parent.visible = true;
          cam.shot([c0[0] + ux * 0.3, 0.5, c0[2] + uz * 0.3], [SW[0], 0.55, SW[1]], 1.8);
          await d.wait(0.25);
          await stroll(d, SW[0] - ux * 0.55, SW[1] - uz * 0.55, 5.6, 4);
        }
      }
      P.controlEnabled = false;
      ui.objective('');
      G.level.marker(null);
      P.walk = null;
      G.cinematic = true;
      ui.cinematic(true);
      P.vel.set(0, 0, 0);
      await turnTo(d, P, Math.atan2(guard.pos.x - P.pos.x, guard.pos.z - P.pos.z), 0.2);
      P.state = 'cine';
      P.play(
        C(0.42, [0.32, pose({ spine: [0.5], chest: [0.2], neck: [0.25], shR: [-0.9, 0, -0.1], elR: [-0.2] }, PZ.d1)]),
        0.12,
      );
      await d.wait(0.4);
      // His hand closes on the grip.
      P.wear('drifter');
      guard.dress(LOOKS.wayguardBare);
      SFX.learn();
      G.slow = 0.7;
      P.flashCol = [1, 0.8, 0.3];
      P.flash = 1;
      shock(P.pos, 2.4, 0xffe2a0);
      FX.sparks.emit(new T.Vector3(P.pos.x, 0.5, P.pos.z), 40, 3, 0xffe2a0, 1.1, {
        grav: -2.2,
        spread: 0.5,
        boost: 1.6,
      }); // and something he had put down years ago is in his hand again
      cam.shot([P.pos.x - 1.5, 0.6, P.pos.z + 1.9], [P.pos.x, 0.9, P.pos.z]);
      cam.shot([P.pos.x - 1.8, 1.1, P.pos.z + 2.3], [P.pos.x, 1.45, P.pos.z], 2.4);
      await d.wait(0.5);
      P.stop(0.6);
      P.state = 'loco';
      P.calm = false; // he stands, and the guard comes up as it always did
      await d.wait(0.75);
      // (Owner, 6 Dec 2026: the lesson was fought by the well and the gate tower, with a held raider standing in it.) The fight
      // is taken out into the open yard before it is handed over: the one he kicked gets up there, the yard hand stands
      // ready for him, and the other two are across the yard at the goods, told to stay there.
      caught.forEach((c, i) => roped(c, c.knelt ? null : LINE[i]));
      if (!R[2].dead) {
        R[2].place(...wy(loot[1][0], loot[1][1]), loot[1][2]);
      }
      {
        // (Owner, 1 Jan 2027: no walk out to it at all. The cut has both of them on their marks: the man he kicked getting up
        // off the ground, and saying it, in a picture of his own; then play, with the yard hand standing ready before him.)
        const [fx, fz] = wy(-1.5, -2.8),
          [hx, hz] = wy(-1.5, 1.8);
        // (Three metres farther up the yard than it was before the fiftieth batch: the duel begins with a roll, and one
        // straight back from the blade left him in the mouth of the gate.)
        k.place(fx, fz, Math.atan2(hx - fx, hz - fz));
        k.vel.set(0, 0, 0);
        k.yoff = 0;
        k.set('circle');
        k.play(GETUP, 0.45); // (from flat on his back, as he was left)
        P.place(hx, hz, Math.atan2(fx - hx, fz - hz));
        P.vel.set(0, 0, 0);
        cam.shot(wy3(-2.55, 0.85, -0.35), wy3(-1.45, 0.72, -2.8));
        cam.shot(wy3(-2.45, 1.15, -0.55), wy3(-1.45, 1.25, -2.8), 2.4);
        await d.wait(0.4);
        ui.say('Raider', 'You should have stayed on your knees.', 2.4); // (draft; owner, 6 Dec 2026: the one he kicked says it as he gets up, not the second raider)
        await d.wait(2.1);
        ui.hideDialogue();
        k.stop(0.2);
      }
      camYaw = undefined; // behind him, down the yard at the man (he is out in the open now, the gate well behind the camera)
    } else {
      // a retry starts with the sword already in his hand
      P.wear('drifter');
      P.place(...wy(0.3, 7.8), 1.6); // (clear of the dead man's hand)
      guard.face = FELL;
      guard.lie(SLAIN, true);
      guard.dress(LOOKS.wayguardBare);
      drover.setVisible(false);
      caught.forEach((c, i) => roped(c, LINE[i]));
      for (const [x, z, f] of loot) {
        const e = G.spawn('raider', ...wy(x, z));
        e.face = f;
        R.push(e);
      }
      playMusic('granite', { cross: 1, fade: 2 });
      ui.fade(0, 0.8);
    }
    P.flashCol = [1, 0.15, 0.1];
    G.cinematic = false;
    ui.cinematic(false);
    ui.letterbox(false);
    P.calm = false;
    P.face = P.angleTo(R[0]);
    cam.behind(camYaw);
    P.controlEnabled = true;
    G.freezeAI = false;
    for (const e of R) e.cd = rnd(1.4, 2.6); // from the west, looking across him to the stall: straight behind him is the gate's leaf, which filled a phone's screen (owner, Nov 2026)
    // It comes back to him (owner, Nov 2026: the sword in his hand is where the roll and the heavy blow
    // are taught, as things remembered). One raider comes for him while the others are still at the
    // goods; each skill, the first time he uses it, returns with the gold flash and the ring. Once, not on a retry.
    // (Owner, 28 Dec 2026: "the roll and heavy tutorial are still odd. I think it should be like the opening where it happens
    // right away and once it's done the text goes away": the roll's tip as the duel begins, the heavy blow's after it.) So the
    // duel opens on the raider's blow: he runs in the moment play is handed over and winds up as he comes in reach, and the
    // roll's tip comes with it, about half a second in. No objective stands over it ("Remember how to..." did, alone, for some
    // seconds before anything was asked), and no banner follows: the move's name heads its tip, as in the lessons with the boy,
    // and goes with it when the move is done.
    if (!G.taughtWay) {
      const foe = R[0];
      for (const e of R) e.hold = e !== foe;
      foe.spare = true;
      foe.turns = true;
      foe.cd = 9;
      if (foe.state === 'circle') foe.set('chase');
      P.lock = foe;
      // (Owner, 6 Dec 2026: striking forever was awkward, he was shoved into a corner, and a held raider got cut down where he
      // stood.) The lesson's man turns every strike aside on his blade (`turns`): sparks, no wound, hardly a shove; so the roll
      // and the heavy blow are what the fight asks for, and the heavy blow, once it is being taught, ends him. The two at the
      // goods watch him (they turn as he moves), and one he walks up to stops waiting and fights.
      const idle = d.every((dt) => {
        for (const e of R)
          if (e.hold && !e.dead) {
            e.turnTo(e.angleTo(P), 4, dt);
            if (e.hp < e.maxHp)
              e.hold = false; /* (only one he cuts: at 2.8 m a roll carried him into one, owner, 6 Dec 2026) */
          }
      }); // (locked on to him for the player, this once: owner, 5 Dec 2026, the lock kept finding a raider the other way) (`cd` 9: his first swing is the script's, below, from where it reaches) (he can't be cut down until the roll has come back)
      const back = () => {
        SFX.learn();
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
      };
      // (Owner, 29 Nov 2026: a slowed tip with nobody swinging read as being told to roll before the fight had started.) The
      // roll's tip still comes on a wind-up, the fight slowed as the blade comes and let go when he rolls; it is the wind-up
      // that comes at once now. A plain hint if he has kept clear of the man for six seconds. Doing the thing untold passes too.
      // (Owner, Nov 2026.) Only a roll counts: a step back used to pass for one. A step back gets a nudge instead.
      const ROLL = '<span class="mv">THE ROLL</span>Hold a direction and press {d}',
        rolled = () => P.state === 'roll';
      G.wantRoll = true;
      let swung = false,
        rHint = false,
        stepped = false;
      const t0 = G.time;
      const rollWatch = d.every(() => {
        if (!swung && (foe.state === 'chase' || foe.state === 'circle') && P.dist(foe) < 3.3)
          foe.startMove(foe.type.moves[0]); // (from 3.3 m the cut reaches him; the raider's own choice, from farther off, fell short)
        if (!swung && foe.state === 'wind' && P.state !== 'roll') {
          swung = true;
          ui.tip(ROLL, rolled);
        } // the blade is coming
        else if (!swung && !rHint && G.time - t0 > 6) {
          rHint = true;
          ui.hint(ROLL);
        } // (he has kept away from the raider altogether)
        if (P.state === 'back' && !stepped) {
          stepped = true;
          const s = 'That was a step back. To roll, hold a direction and press {d}';
          if (G.focus) ui.tip(s, rolled);
          else ui.hint(s);
        } // (still slowed, if the blade is still coming)
      });
      await d.until(rolled);
      rollWatch();
      G.wantRoll = false;
      // The blade he went under does not find him, wherever the roll took him (rolled at the raider, he came up with his back
      // to a man still turning after him), and no second cut is chained to it.
      if (foe.state === 'wind' || foe.state === 'strike') {
        foe.hitDone = true;
        foe.mv = { ...foe.mv, chain: 0 };
      }
      back(); // (owner, 16 Dec 2026: no thoughts any more, here or anywhere; owner, 28 Dec 2026: nor its name on a banner: the gold flash says it has come back to him)
      const HEAVY =
          '<span class="mv">THE HEAVY BLOW</span>Hold {h} to wind up, then let go. Held longer, it lands harder.',
        blow = () => P.state === 'atk' && (P.at === ATK.hs || P.at === ATK.hc),
        heaving = () => P.state === 'wind' || blow(); // (the fight comes back to speed as he starts it, so it lands in the opening; the text stays, as a plain hint, until it has landed) (draft; owner, 28 Dec 2026: "we can add that small note for holding too")
      // (Owner, 30 Nov 2026: the tip often came up mid-combo, so in the slow motion he was still swinging strikes and holding
      // Heavy did nothing.) The tip waits until he has stopped striking for a moment, drops any strike still queued, and for
      // the length of the lesson (G.wantHeavy, player.js) Heavy pressed mid-combo is not turned into the bash and a Heavy
      // held as a strike ends starts the wind-up.
      let held = 0,
        opened = false,
        hHint = false,
        struck = -9,
        gone = 0;
      const t1 = G.time;
      G.wantHeavy = true;
      const mercy = d.every(() => {
        foe.spare = !heaving();
      }); // (from here the heavy blow kills him, and nothing else: the cut out of a run counts as heavy too, `sa`, and one made on the way back to him ended the lesson with the move never done)
      const inReach = (r) => {
        const ax = P.pos.x,
          az = P.pos.z,
          bx = foe.pos.x - ax,
          bz = foe.pos.z - az,
          l2 = bx * bx + bz * bz;
        if (l2 > r * r) return false;
        return !OBSTACLES.some((o) => {
          const u = clamp(((o.x - ax) * bx + (o.z - az) * bz) / (l2 || 1), 0, 1);
          return Math.hypot(ax + bx * u - o.x, az + bz * u - o.z) < o.r;
        });
      }; // (within `r` of him, and nothing standing between them: across the well he was "in reach", and the blow stopped at its stones)
      const tell = () => {
        opened = true;
        if (P.buf.a === 'l') P.buf.a = '';
        held = G.time + 2.4;
        foe.cd = 2.4;
        ui.tip(HEAVY, heaving);
      }; // (`held`: he holds his next cut long enough for the tip to be read and a full blow wound up, and then fights on; kept in the watch below, for the end of his recovery gives him a new `cd`)
      // (Owner, 6 Dec 2026: after the roll the heavy blow should come at once.) The raider comes straight on after the swing
      // he rolled under, and the heavy blow's tip comes the moment the captain is on his feet within its reach of him: as the
      // man comes in at him, or, after a roll past him, while he is still gathering himself from his miss. The slowed fight
      // is the opening. (Owner, 28 Dec 2026: "I don't like how after the roll the guy is stunned. Seems odd to me": since
      // 6 Dec he had been left reeling, bent over, for three seconds, for the blow to be tried on; nobody is stunned any more.)
      // If the captain keeps away for three seconds the fight goes on, and the tip comes the first time the man is in reach
      // and not swinging (3.6 m: it was 6, and 4.5).
      await d.until(() => foe.dead || (foe.state !== 'wind' && foe.state !== 'strike') || G.time - t1 > 1.2);
      if (!foe.dead) {
        const press = d.every(() => {
          foe.cd = 9;
          if (foe.state === 'recover' && P.state !== 'roll' && P.dist(foe) > 3.4) {
            foe.set('chase');
            foe.stop(0.2);
          }
        }); // (held every frame: the end of his recovery gives him a new `cd`, and a cut of his own came between the roll and the tip)
        await d.until(() => foe.dead || heaving() || (P.state === 'loco' && inReach(3.4)) || G.time - t1 > 3);
        press();
        if (!foe.dead && !heaving() && G.time - t1 <= 3) tell();
        else foe.cd = 0.6; // (he has kept away, or is at it untold: the fight goes on, and the watch below tells him when the man is in reach)
      }
      const openWatch = d.every(() => {
        if (P.state === 'atk' || (P.buf.a === 'l' && G.time - P.buf.t < 0.3)) struck = G.time;
        const open =
          (foe.state === 'recover' || foe.state === 'parried') &&
          (P.state === 'loco' || P.state === 'parry' || G.time - t1 > 5) &&
          inReach(3.6) &&
          (G.time - struck > 0.35 || G.time - t1 > 5); // (after 5 s it comes mid-combo too: a player who never stops striking never got it; G.wantHeavy turns a held Heavy into the wind-up as the strike ends)
        if (opened || heaving()) {
          // told already, or doing it untold
        } else if (open && G.time - t1 > 2) tell();
        else if (G.time - t1 > 3 && inReach(3.6) && foe.state !== 'wind' && foe.state !== 'strike')
          tell(); // (owner, 8 Dec 2026: struck a dozen times and the tip never came: strikes turned on his blade never leave him open. Three seconds in, the tip comes whatever he is at, short of a swing)
        else if (!hHint && G.time - t1 > 12) {
          hHint = true;
          ui.hint(HEAVY);
        }
        // Once he is doing it the text goes (owner, 28 Dec 2026), as soon as the slowed tip has had its moment; if the blow
        // did not land, it is said again four seconds on, plainly.
        if (G.time < held) foe.cd = Math.max(foe.cd, held - G.time);
        if (heaving()) foe.cd = Math.max(foe.cd, 0.5); // (and he does not cut into a blow being wound up, in the lesson)
        if (!G.focus && heaving() && ui._hint) {
          ui.hint('');
          gone = G.time;
        } else if ((opened || hHint) && !ui._hint && P.state === 'loco' && G.time - gone > 4) ui.hint(HEAVY);
      });
      await d.until(() => foe.dead || (blow() && P.hitSet.size > 0));
      openWatch();
      mercy();
      G.wantHeavy = false;
      back();
      G.slow = Math.max(G.slow, 0.5);
      G.taughtWay = true;
      foe.spare = false;
      foe.turns = false;
      idle();
      for (const e of R) e.hold = false;
      await d.wait(0.9); // (a breath, and the yard's objective comes when there is nothing else to read)
    }
    ui.objective('Drive the raiders out of the yard');
    await d.until(() => live() === 0);
    await d.wait(0.9);
    // More of them, and quicker, with the light going.
    d.tween(8, (u) => L.setDawn(u * 0.45)).catch(() => {});
    // (Owner, 19 Nov 2026: they came in as one clump, and a few swings put the lot down.) They are tougher in the yard
    // (`TOUGH`), and come in twos, from both sides, a few seconds apart, with one over the wall.
    G.maxAtk = 2;
    G.spawn('runner', ...flank(1), TOUGH);
    G.spawn('raider', ...flank(1), TOUGH);
    await d.wait(1.6);
    await glance(d, ...wy(0, 14), { from: wy3(-5.5, 3.4, 2.5) }); // they are at the gate by the time the camera is
    await d.wait(4.5);
    G.spawn('raider', ...flank(-1), TOUGH);
    overWall(1);
    await d.wait(5);
    G.spawn('runner', ...flank(-1), TOUGH);
    await d.until(() => live() === 0);
    await d.wait(0.9);
    // The one who leads them.
    d.tween(8, (u) => L.setDawn(0.45 + u * 0.55)).catch(() => {});
    // (Owner, Nov 2026: the yard was a little easy.) Three may swing at once now, not two, and the leader is a fight
    // of his own: beaten to half he roars (`phase2`: quicker, chains oftener, less wait between blows) and calls two
    // more over the wall. No rush: that is the sergeant's, and the muster teaches it.
    const chief = G.spawn('chief', ...wy(-8.5, 17.5), TOUGH);
    G.spawn('raider', ...flank(-1), TOUGH);
    G.spawn('runner', ...flank(-1), TOUGH);
    chief.keep = true;
    const worn = makeBead().lit(0.35);
    worn.position.set(0, 0.313, 0.153);
    worn.rotation.set(-0.6, 0, PI);
    // the cord it hangs on, round his neck: over the edge of his breastplate and in under his helm
    const half = [
        [0.024, 0.357, 0.126],
        [0.072, 0.366, 0.097],
        [0.106, 0.38, 0.032],
        [0.106, 0.392, -0.032],
        [0.072, 0.4, -0.094],
      ],
      round = [[0, 0.351, 0.131], ...half, [0, 0.402, -0.116], ...half.map(([x, y, z]) => [-x, y, z]).reverse()],
      cord = new T.Mesh(
        new T.TubeGeometry(
          new T.CatmullRomCurve3(
            round.map((q) => new T.Vector3(...q)),
            true,
          ),
          36,
          0.0036,
          5,
          true,
        ),
        km(0x2a1f18),
      );
    chief.rig.breast.add(worn, cord); // at his throat, a bead of pale glass, faintly lit (see makeBead). His body is left lying, for what follows
    worn.attach(cord); // (it goes when the shard is taken from him: findShard)
    await d.wait(1.6);
    G.boss = chief;
    G.maxAtk = 3; // (no second look at the gate: owner, 2 Dec 2026, once is enough to know where they come from)
    d.wait(5).then(
      () => {
        if (!chief.dead) {
          G.spawn('raider', ...flank(1), TOUGH);
          G.spawn('runner', ...flank(1), TOUGH);
        }
      },
      () => {},
    );
    const rage = d.every(() => {
      if (chief.phase2 || chief.dead || chief.hp > chief.maxHp * 0.5 || G.freezeAI) return;
      chief.phase2 = true;
      chief.flash = 0.8;
      chief.cd = Math.min(chief.cd, 0.6);
      SFX.tele();
      ui.say('Raid leader', 'To me! Over the wall, all of you!', 3.2);
      overWall(-1);
      d.wait(0.7).then(
        () => overWall(1),
        () => {},
      );
    });
    await d.until(() => live() === 0);
    rage();
    G.maxAtk = 2;

    // The yard is quiet. A guard column comes in at the gate: an officer and two soldiers, who stop at what they see.
    ui.objective('');
    ui.hint('');
    G.boss = null;
    playMusic('well', { cross: 5, fade: 4 });
    G.slow = 0.9; // the fighting's music goes out, and the yard's comes back under the officer
    await d.wait(2.2);
    await settled(d);
    P.controlEnabled = false;
    P.lock = null;
    P.calm = true;
    G.cinematic = true;
    ui.cinematic(true);
    G.freezeAI = true;
    // ---- The bead. The cord broke as the leader fell, and it stands in the dirt by him, faintly lit. Only the yard hand sees
    // it. He goes to it, kneels, and takes it; in his hand it goes dark. He looks about him: nobody saw. No words.
    if (!chief.gone) await findShard(d, chief, worn);
    // ---- The column (owner, 5 Dec 2026: it was choppy, and the talk jumped to conclusions). In his order, and held, not cut
    // line by line: they come in at the gate and stop at what they see, a man standing among the dead with a bloody blade;
    // "Hold"; what happened here; the drover, the one of them not tied, comes out from behind the cart and tells it; the
    // lieutenant has two stations raided this month and nobody who could stop them; a yard hand can't have done all this, so he is a deserter.
    // (Owner, 31 Dec 2026: the stations are raided, not "opened from the inside": this one's gate stood open. That charge gone, the carter
    // and the keeper had nothing to answer, and their two lines and their shot went with it.)
    // (Owner, 1 Jan 2027: "have the soldiers walk up a second or two earlier": they came from five metres farther out on the road,
    // and he stood in the middle of the yard some four seconds till they stopped. They are at the gate as the shot opens, the officer in its mouth.)
    const off = new Extra(LOOKS.officer, ...wy(-0.15, 13.8), PI),
      s1 = new Extra(TAKERS[0], ...wy(-1.95, 15.8), PI),
      s2 = new Extra(TAKERS[1], ...wy(1.7, 16.2), PI); // (the two who take his arms here walk him out at the muster: the same faces, LF(3) and LF(7))
    const hilt = hiltOf(LOOKS.soldier); // (for when they put their swords up, at the end: made here, where nobody waits for it)
    P.wet = 1; // the blade is red
    for (const c of caught) c.watch = null; // still on their knees, roped, by the tower
    drover.place(...wy(7.3, -4.6), -0.9);
    drover.stop(0.01);
    drover.watch = null;
    drover.lookP = 0.2;
    drover.sneak = 1;
    drover.setVisible(true); // down behind the cart's load, where he hid
    // 1. Wide, from the back of the yard: the dead, the yard hand walking out into the middle of it, and the column coming in at the arch.
    cam.shot(wy3(6.5, 4.4, -9.5), wy3(0, 1, 5));
    cam.shot(wy3(5.5, 3.6, -7.5), wy3(0, 1.2, 6), 4.5);
    off.go(...wy(-0.5, 8.2), 2.0, PI);
    s1.go(...wy(-2.7, 10.2), 2.0, PI);
    s2.go(...wy(2.2, 10.6), 2.0, PI); // (wide of him, clear of the shot over his shoulder)
    await stroll(d, ...wy(0.4, 2.8), 2.2, 6);
    if (Math.hypot(P.pos.x - wy(0.4, 2.8)[0], P.pos.z - wy(0.4, 2.8)[1]) > 1) P.place(...wy(0.4, 2.8), 0); // something was in his way: the next cut covers it
    await turnTo(d, P, 0, 0.5);
    {
      const t0 = G.time;
      await d.until(() => off.fixed || G.time - t0 > 8);
    }
    off.watch = P;
    s1.watch = P;
    s2.watch = P;
    // 2. What they see: over the lieutenant's shoulder, down the yard at him, the bodies about him and the blade in his hand.
    {
      const dx = P.pos.x - off.pos.x,
        dz = P.pos.z - off.pos.z,
        l = Math.hypot(dx, dz) || 1,
        ux = dx / l,
        uz = dz / l,
        sx = -uz,
        sz = ux;
      const look = [P.pos.x, 1.15, P.pos.z];
      cam.shot([off.pos.x - ux * 2.4 + sx * 1.0, 1.75, off.pos.z - uz * 2.4 + sz * 1.0], look, 0, { lens: 0.85 });
      cam.shot([off.pos.x - ux * 2.1 + sx * 0.95, 1.72, off.pos.z - uz * 2.1 + sz * 0.95], look, 6, { lens: 0.85 });
    } // (his shoulder at the edge of frame, not filling it)
    await d.wait(1.2);
    // "Hold!" goes by: the soldiers' hands go to their swords, which says it. Nobody asks what happened; the drover can't wait to be asked.
    await pass(d, 'Lieutenant', 'Hold! Stay where you are!');
    // 3. The drover: one held two-shot from the yard's west side, the cart and the yard hand both in it. He is up from behind the
    // load before anyone speaks to him and comes round the cart at a stumbling run, hands up and open (begging them not to cut
    // him down too), and pours it out to the lieutenant the moment he stops; on "the yard hand took up the guard's sword" his arm goes out
    // at the yard hand, his face still on the officer. (Owner, 6 Dec 2026: desperate, and he should point.)
    // On a phone held upright the two of them are too far apart for one frame (owner, 6 Dec 2026: the drover was cut off at
    // the edge): there the shot is his alone, from the same side, a longer lens on where he comes to stand.
    if (innerWidth < innerHeight) {
      const look = wy3(4.9, 1.3, -1.9);
      cam.shot(wy3(-1.6, 1.7, -5.0), look, 0, { lens: 0.75 });
      cam.shot(wy3(-1.1, 1.65, -4.6), look, 9, { lens: 0.75, ease: 'io' });
    } else {
      const mx = (P.pos.x + wy(4.9, -1.9)[0]) / 2,
        mz = (P.pos.z + wy(4.9, -1.9)[1]) / 2,
        look = [mx, 1.25, mz];
      cam.shot(wy3(-3.6, 1.75, -4.2), look, 0, { lens: 0.8 });
      cam.shot(wy3(-3.0, 1.7, -3.4), look, 9, { lens: 0.72, ease: 'io' });
    } // (it closes in as he comes, to his face and his arm when he points)
    await d.wait(0.3);
    await d.tween(0.45, (u) => {
      drover.sneak = 1 - u;
      drover.lookP = 0.2 * (1 - u);
      drover.plead = u;
    });
    drover.unbound = true;
    drover.go(...wy(5.6, -2.8), 2.4);
    await d.wait(0.45);
    drover.go(...wy(4.9, -1.9), 2.6);
    drover.watch = off;
    {
      const t0 = G.time;
      await d.until(() => drover.fixed || G.time - t0 > 4);
    }
    drover.unbound = false;
    drover.pant = 1;
    let own = null; // (gives him back the hand he has, for the one he points with)
    const aim = () => wrap(drover.angleTo(off) - drover.angleTo(P)); // how far his head turns back to the officer while he points
    // the arm comes down, and he stands there heaving
    let down = false;
    const lower = () => {
      if (down) return;
      down = true;
      const p0 = drover.point || 0,
        b0 = drover.plead || 0,
        y0 = drover.lookY || 0;
      d.tween(0.6, (u) => {
        const e = 1 - u * u * (3 - 2 * u);
        drover.point = p0 * e;
        drover.plead = b0 * e;
        drover.lookY = y0 * e;
        if (u > 0.45) own?.();
      }).catch(() => {});
    };
    // (Owner, 30 Dec 2026: two lines of it, where it was one of 28 words. The arm goes out on the second.)
    await d.talk([
      ['Drover', 'Raiders, sir! They cut the guard down and roped the others.'],
      [
        'Drover',
        "Then the yard hand took up the guard's sword, and... I don't know what I saw.",
        () => {
          d.wait(0.15)
            .then(() => {
              if (down) return null; // (the line skipped before he had begun)
              drover.watch = P;
              own = finger(drover, 'drover');
              return d.tween(0.35, (u) => {
                if (down) return;
                const e = u * u * (3 - 2 * u);
                drover.plead = 1 - e;
                drover.point = e;
                drover.lookY = aim() * 0.75 * e;
              });
            })
            .then(() => d.wait(1.9))
            .then(lower) // (at "and...": he has no more to tell)
            .catch(() => {});
        },
      ],
    ]);
    drover.watch = off;
    lower();
    // 4. The lieutenant: one shot for all he says.
    cam.shot(wy3(1.5, 1.55, 5.4), [off.pos.x, 1.5, off.pos.z]);
    cam.shot(wy3(1.3, 1.55, 5.8), [off.pos.x, 1.5, off.pos.z], 8);
    s1.go(...wy(-4.3, 7.9), 1.6, 0); // and behind him the soldier cuts the two by the tower loose: one, then the other; he bends to each, the rope comes away, and the man gets up off his knees in his own time
    const freed = (async () => {
      const t0 = G.time;
      await d.until(() => s1.fixed || G.time - t0 > 4);
      s1.watch = null;
      for (const c of caught) {
        await turnTo(d, s1, s1.angleTo(c), 0.3);
        await d.tween(0.35, (u) => {
          s1.sneak = 0.5 * u;
        });
        await d.wait(0.3);
        if (c.rope) c.rope.removeFromParent();
        c.play(C(0.9, [0.3, KNELT], [0.9, PZ.d1]), 0.25);
        d.wait(0.9)
          .then(() => {
            c.stop(0.7);
            return d.wait(0.9);
          })
          .then(() => {
            c.watch = off;
          })
          .catch(() => {});
        await d.tween(0.3, (u) => {
          s1.sneak = 0.5 * (1 - u);
        });
      }
    })().catch(() => {
      s1.sneak = 0;
    });
    await d.talk([
      ['Lieutenant', 'Raiders hit two stations this month and nobody could stop them.'],
      [
        'Lieutenant',
        "And I'm supposed to believe a yard hand did all this? You must be a soldier who's deserted his post.",
      ],
    ]); // (the owner's, 31 Dec 2026; the second is the charge the muster answers)
    await freed;
    for (const [c, side] of [
      [s1, -1],
      [s2, 1],
    ]) {
      const x = P.pos.x + side * 1.55,
        z = P.pos.z + 0.8, // (a blade's length off: at 1.3 and 0.9 a point was in his leg)
        l = Math.hypot(c.pos.x - x, c.pos.z - z),
        near = Math.min(1, 2.6 / (l || 1));
      c.place(x + (c.pos.x - x) * near, z + (c.pos.z - z) * near, Math.atan2(x - c.pos.x, z - c.pos.z)); // (the last steps of it only, since 1 Jan 2027: the cut covers the rest)
      c.go(x, z, 2.0);
    }
    s1.watch = P;
    s2.watch = P; // the two soldiers close in on either side of him
    cam.shot(wy3(-3.2, 2.2, 0.2), [P.pos.x, 1.3, P.pos.z + 1]);
    cam.shot(wy3(-3.0, 2.0, 0.6), [P.pos.x, 1.3, P.pos.z + 1], 5);
    {
      const t0 = G.time;
      await d.until(() => (s1.fixed && s2.fixed) || G.time - t0 > 5);
    }
    await d.wait(0.2); // let them reach him
    await pass(d, 'Lieutenant', 'Put it down.');
    // (audit) and he does
    const laid = await laysDown(d);
    await d.talk([['Yard hand', 'There is no army I ran from.']]); // (true, and he can't say why: his war never happened)
    // No answer: the two soldiers take him by the arms. (The order to find out what he is was given here and again at the muster;
    // it is said once, there. A shot of the lieutenant looking at him stood between, just under two seconds of it, till 1 Jan 2027:
    // the owner, "him just standing there".)
    sheathe(s1, hilt);
    sheathe(s2, hilt.clone()); // (under the cut: they need a hand each for his arms. Owner, 25 Dec 2026: they reached for him with their swords in their hands, and one went through him)
    {
      const a = P.face,
        rx = Math.cos(a),
        rz = -Math.sin(a),
        fx = Math.sin(a),
        fz = Math.cos(a);
      const k = (s1.pos.x - P.pos.x) * rx + (s1.pos.z - P.pos.z) * rz > 0 ? 1 : -1;
      /* each on the side he is already on */ P.fixed = true;
      /* (owner, 6 Dec 2026: coming in to take his arms they shouldered him back a step) */ const gap =
        P.radius + s1.radius + 0.2;
      /* (just outside where the figures are pushed apart: nearer, they could never reach the mark and walked on the spot beside him) */ s1.go(
        P.pos.x + k * rx * gap + k * fx * 0.2,
        P.pos.z + k * rz * gap + k * fz * 0.2,
        1.4,
        Math.atan2(-k * rx, -k * rz),
      );
      s2.go(
        P.pos.x - k * rx * gap - k * fx * 0.2,
        P.pos.z - k * rz * gap - k * fz * 0.2,
        1.4,
        Math.atan2(k * rx, k * rz),
      ); // (a little to one side: it is the right hand that takes his arm)
    }
    // From behind him: the two of them coming in to his arms, the lieutenant beyond, and the gate they will take him out by. (It was from
    // in front, as his line is: one cut straight to the other was a jump, and their swords were gone in it.)
    cam.shot(wy3(0.1, 1.95, -1.1), wy3(0.2, 1.25, 3.6));
    cam.shot(wy3(0.1, 2.15, -1.6), wy3(0.2, 1.25, 3.6), 4);
    {
      const t0 = G.time;
      await d.until(() => (s1.fixed && s2.fixed) || G.time - t0 > 3);
    }
    for (const sx of [s1, s2]) {
      sx.watch = null;
      // the last of it: half a step in, and his right hand on the arm nearest him
      const f0 = sx.face,
        x0 = sx.pos.x,
        z0 = sx.pos.z,
        side = (x0 - P.pos.x) * Math.cos(P.face) - (z0 - P.pos.z) * Math.sin(P.face) > 0 ? 1 : -1,
        df = wrap(Math.atan2(-side * Math.cos(P.face), side * Math.sin(P.face)) - f0);
      sx.to = null;
      sx.stepK = 1;
      d.tween(0.45, (u) => {
        const e = u * u * (3 - 2 * u);
        sx.face = f0 + df * e;
        sx.pos.x = x0 - side * Math.cos(P.face) * 0.3 * e;
        sx.pos.z = z0 + side * Math.sin(P.face) * 0.3 * e;
        sx.point = 0.72 * e;
      }).catch(() => {});
    } // a hand on each arm
    await d.wait(0.6);
    ui.fade(1, 1.6);
    await d.wait(1.8);
    P.fixed = false;
    for (const o of laid) o.removeFromParent();
    if (dropped) G.scene.remove(dropped);
  },
});
