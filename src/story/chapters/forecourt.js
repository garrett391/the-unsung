// The 'forecourt' chapter. Moved whole from mission.js; what several chapters share is in helpers.js.
import * as T from 'three';
import { G } from '../../core/game.js';
import { SFX, preloadMusic } from '../../core/audio.js';
import { PI, clamp, damp, lerp, wrap } from '../../core/util.js';
import { ui } from '../../ui/hud.js';
import { cam } from '../../world/camera.js';
import { FORE } from '../../world/forecourt.js';
import { confine } from '../../world/level.js';
import { FX, Trail, blood } from '../../gfx/fx.js';
import { CL, PZ, C, eClip } from '../../actors/anim.js';
import { Extra } from '../../actors/extra.js';
import { ready } from '../../actors/char.js';
import { LOOKS, ATK } from '../../actors/data.js';
import { stage, TAP, live, glance, stroll, turnTo, march, fx, fx3 } from '../helpers.js';

// The last two of the realm's line in the court fall in the opening, and lie there afterwards (on a retry too): where, and facing which way.
const FELL = [
  [1.6, 11.8, -0.17],
  [3.65, 10.2, 2.37],
];
// The knight who fell before either of them came.
const KNIGHT = [7.0, 6.9, 2.2];
// Whoever lies on his face, as five points along him from his feet to his head (metres before where he stands), and how far the middle of one
// must be from the middle of another for neither to lie on the other's arms or shield.
const LONG = [-0.85, -0.4, 0.05, 0.5, 0.95],
  CLEAR = 1.1;
// The leaf of the gate that still hangs, as if somebody lay along the foot of it.
const HUNG = { pos: { x: fx(-3.33, 0)[0], z: fx(0, 12.88)[1] }, face: 1.05, clear: 0.55 };
// Where he can fall and lie clear of all of them (`lying`), of the walls and of what stands about: the nearest such place to `x`, `z`,
// and one the blow carries him to (`vel`), if there is any: a man struck does not come down behind whoever struck him, or slide across
// the feet of the next.
const clearOf = (lying, { face, vel }, x, z) => {
  const at = { x, z },
    along = (o, f, k) => [o.x + Math.sin(f) * k, o.z + Math.cos(f) * k],
    free = () => {
      const mine = LONG.map((k) => along(at, face, k));
      for (const [px, pz] of mine) {
        const p = { x: px, z: pz };
        confine(p, 0.25);
        if (Math.hypot(p.x - px, p.z - pz) > 0.02) return false;
      }
      return lying.every((o) => {
        const his = LONG.map((k) => along(o.pos, o.face, k));
        return mine.every((a) => his.every((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) > (o.clear || CLEAR)));
      });
    };
  const blow = Math.atan2(vel.x, vel.z);
  // (1.4: at 1.2 the place where the last of ours has always come to lie was just on the edge, and a hair's breadth in the fight threw him
  // three metres off it, before the captain's feet)
  for (const wide of [1.4, PI])
    for (let r = 0; r < 2.2; r += 0.1)
      for (let i = 0; i < 16; i++) {
        const a = (i * PI) / 8;
        if (r && Math.abs(wrap(a - blow)) > wide) continue;
        at.x = x + Math.sin(a) * r;
        at.z = z + Math.cos(a) * r;
        if (free()) return at;
      }
  return { x, z };
};
// How one of them goes down: the blow takes him in the chest, he sinks to his knees, and falls on his face.
const DROPS = C(
  1.7,
  [0, PZ.guard],
  [0.09, PZ.hit, 'o'],
  [0.55, PZ.d1],
  [0.85, PZ.kneel],
  [0.95, PZ.kneelHit],
  [1.6, PZ.prone, 'i'],
);
// What the sentries strike at them with: the swings of play, but quick. (The slow one they have in play is for a player to read: two men
// some way off, one with his blade drawn back for a second and the other before him, look as if they wait.)
const QUICK = { w: 0.4, slash: eClip('slash', 0.4, 0.4), over: eClip('over', 0.4, 0.4) };

// The opening fight. (Owner, 24 Dec 2026, once everybody looked real: "weird with them all standing and waiting for their turn to get
// slashed". They did: each stood frozen in his guard, up to thirteen seconds in full view, until the one before him was dead.) Now nobody
// in it waits. Two soldiers of the realm's line are still on their feet as it opens, each at swords with one of the glass sentries; a sentry
// comes at the captain only when he has cut his own man down, or runs in from the road, or was flung aside and is back; each is on him
// before the last is done with; and at the end he is the only one standing, which is what the card before it says.
// What it keeps (owner, 5 and 6 Dec 2026): a fight already going on, not a run up the road; the parry and riposte; after it one take with
// no cut, low in the court, the gate and the red sky behind; every blow of his one he has in play, at the speed it is played at. The
// letterbox, and the buttons put away. The take no longer ends with the last kill: it goes on round behind him to where he is the player's.
// Since 28 Dec 2026 it is one take from the first frame, begun on the fight and not on the doors, and nearer him.
// Whoever is not in a move of his own from play (startMove) is in the state 'cine', which his own mind knows nothing of: `mind` turns him
// to whoever he fights and moves him, and the script plays his clips. Waits are in game time (gw): the director's are real time, and the
// riposte's slow motion would leave the script ahead of the clips.
async function lastStand(d, S, knight) {
  const P = G.player,
    tall = innerWidth < innerHeight, // an upright phone sees half as far to the sides: it stands farther off
    gw = (s) => {
      const t0 = G.time;
      return d.until(() => G.time - t0 >= s);
    },
    by = (max, fn) => {
      // (nothing here is waited for longer than `max`: a scene must not hang on one who stops a hand's breadth short)
      const t0 = G.time;
      return d.until(() => fn() || G.time - t0 > max);
    },
    away = (p) => p.catch(() => {}), // (one that runs on beside the others; the stage's end stops it)
    toward = (a, b) => {
      const l = a.dist(b) || 1;
      return [(b.pos.x - a.pos.x) / l, (b.pos.z - a.pos.z) / l];
    };
  ui.letterbox(true);
  G.freezeAI = false; // (each foe's mind is the script's; what he swings is his own)
  ready(LOOKS.line);
  P.place(...fx(-0.9, 10.2), 0);
  P.calm = false;
  P.inv = 99; // (nothing of theirs lands; the script decides every exchange)
  P.state = 'cine';
  S.root.visible = false; // the last of them is still inside the doors

  // ---- who is in it, and what moves them
  // each one: `foe` whoever he faces; `to` where he runs, `sp` how fast; `round` how fast he steps round his foe, his shield up (+ or -),
  // and `off` how far from him
  const cast = new Map();
  const put = (c, foe) => {
    c.state = 'cine';
    c.keep = true; // (he lies where he falls, for as long as the scene is on)
    cast.set(c, { foe, to: null, sp: 0, round: 0, off: 1.75 });
    c.face = c.angleTo(foe);
    // In this scene a blade leaves a line and not a sheet of light, and a man struck does not turn white: with people who look real the
    // one hid the blow and the other looked like a fault. (Fable's audit, which the owner passed on, 28 Dec 2026. In play both are as they
    // were: they are how a blow feels, and the owner's to change.)
    c.trail.film = true;
    c.flashK = 0.015;
    return c;
  };
  const sentry = (x, z, foe) => put(G.spawn('glasssentry', ...fx(x, z)), foe);
  const ours = (x, z) => {
    const k = new Extra(LOOKS.line, ...fx(x, z), 0);
    k.steps = true;
    k.trail = new Trail(0x7d8896);
    k.trail.life = 0.12;
    return k;
  };
  const k1 = ours(1.2, 12.3),
    k2 = ours(4.5, 7.9), // (he and his are side-on to the camera all through, or he is a back that hides whoever he fights)
    s1 = sentry(1.5, 9.8, P),
    s2 = sentry(1.6, 14.1, k1),
    s5 = sentry(5.2, 6.4, k2),
    s3 = sentry(6.6, 20.6, P), // (behind the wall beside the gate until they run in)
    s4 = sentry(7.8, 21.4, P);
  put(k1, s2);
  put(k2, s5);
  P.face = P.angleTo(s1);
  P.trail.film = true;
  for (const e of [s3, s4]) {
    e.unbound = true; // (the road they come up is past where anybody may walk)
    e.root.visible = false;
  }
  let was = G.time,
    cut = 0, // his blade leaves its streak only while it is cutting
    faces = null; // the way he turns to, quickly but never in one frame: a figure he keeps his eyes on, or an angle
  const lying = [HUNG, knight];
  const mind = d.every(() => {
    P.cineTrail = G.time < cut;
    const dt = G.time - was;
    was = G.time;
    if (dt <= 0) return;
    if (faces !== null && P.state === 'cine') {
      const a = wrap((faces.pos ? P.angleTo(faces) : faces) - P.face);
      P.face = wrap(P.face + clamp(a, -15 * dt, 15 * dt));
    }
    for (const [c, m] of cast) {
      if (c.dead) {
        // Nobody comes down on one who lies there already: the blow carries him to where he is clear of him. (Owner, 26 Dec 2026: the
        // bodies by the gate's door lay in each other. Where they fall is never twice quite the same: it goes by the fight.)
        if (!m.fall) {
          const { x, z } = c.pos;
          m.fall = { t: 0, x, z, to: clearOf(lying, c, x + c.vel.x * 0.2, z + c.vel.z * 0.2) };
          lying.push(c);
        }
        const u = 1 - Math.min(1, (m.fall.t += dt) / 0.9),
          k = 1 - u * u;
        c.vel.set(0, 0, 0);
        c.pos.x = lerp(m.fall.x, m.fall.to.x, k);
        c.pos.z = lerp(m.fall.z, m.fall.to.z, k);
      }
      if (c.dead || c.state !== 'cine') continue;
      let a = c.angleTo(m.foe);
      const slow = Math.exp(-7 * dt);
      if (m.to) {
        const [tx, tz] = m.to(),
          dx = tx - c.pos.x,
          dz = tz - c.pos.z,
          l = Math.hypot(dx, dz);
        if (l < 0.3) m.to = null;
        else {
          c.vel.x = damp(c.vel.x, (dx / l) * m.sp, 8, dt);
          c.vel.z = damp(c.vel.z, (dz / l) * m.sp, 8, dt);
          if (l > 1.2) a = Math.atan2(dx, dz);
        }
      } else if (m.round) {
        const [x, z] = toward(c, m.foe),
          off = clamp((c.dist(m.foe) - m.off) * 1.5, -0.7, 0.7);
        c.vel.x = damp(c.vel.x, z * m.round + x * off, 6, dt);
        c.vel.z = damp(c.vel.z, -x * m.round + z * off, 6, dt);
      } else c.vel.multiplyScalar(slow);
      c.turnTo(a, 9, dt);
    }
  });
  const run = (c, to, sp) => {
    const m = cast.get(c);
    c.state = 'cine';
    c.stop(0.2);
    m.to = to;
    m.sp = sp;
    m.round = 0;
    return by(6, () => !m.to || c.dead);
  };

  // ---- blows between the others
  const steel = (a, b, k) => {
    const at = new T.Vector3((a.pos.x + b.pos.x) / 2, P.pos.y + 1.3, (a.pos.z + b.pos.z) / 2);
    FX.sparks.emit(at, 12, 4.5, 0xffe0a0, 0.28, { up: 0.6, boost: 1.6 });
    SFX.clang(k);
  };
  const shove = (a, b, v) => {
    const [x, z] = toward(a, b);
    b.vel.x += x * v;
    b.vel.z += z * v;
  };
  // e at k, with one of the QUICK ones, up to where it lands
  const cutAt = async (e, k, clip) => {
    e.play(QUICK[clip], 0.1);
    await gw(QUICK.w);
    SFX.swing(0.7);
    e.trailOn = true;
    const [x, z] = toward(e, k),
      gap = Math.max(0.15, e.dist(k) - 1.45);
    e.vel.set(x * gap * 7, 0, z * gap * 7);
    away(gw(0.2).then(() => (e.trailOn = false)));
    await gw(0.09);
  };
  // k at e, whose blade turns it
  const chop = async (k, e, clip, reach) => {
    k.play(CL[clip], 0.06);
    k.trailOn = true;
    const [x, z] = toward(k, e),
      gap = k.dist(e) - reach;
    if (gap > 0) k.vel.set(x * gap * 9, 0, z * gap * 9);
    away(gw(0.24).then(() => (k.trailOn = false)));
    await gw(0.13);
    e.play(CL.ward, 0.04);
    steel(k, e, 0.45);
    shove(k, e, reach < 1.6 ? 1.4 : 0.4);
  };
  // One of ours, k, and a sentry, e, blow for blow, and round each other between the blows, until `end.at` (game time): the sentry's blow
  // that lands then is one his shield does not stop. (reach: how near he steps in to strike; one who stays farther off is driven back, blow
  // by blow.) They are told some way ahead, and go round each other that much longer between the blows, so that it falls just then. (Owner,
  // 29 Dec 2026: "Sometimes the two glass guard who run around the corner come early and they just stand there." They were on time: he
  // was late. The pair used to be asked once a round whether it was over, and about one time in six the answer came just too late for one
  // round and the man fell 1.2 s after his time, with everybody else there waiting for it.)
  const ROUND = 1.16,
    LANDS = QUICK.w + 0.09;
  const bout = async (k, e, end, reach = 1.5) => {
    const mk = cast.get(k),
      me = cast.get(e);
    for (let i = 0; ; i++) {
      const side = i % 4 < 2 ? 1.2 : -1.2;
      me.round = 0;
      await chop(k, e, i % 2 ? 'l2' : 'l1', reach);
      await gw(0.14);
      k.stop(0.16);
      mk.round = side;
      const left = end.at - G.time - LANDS, // (what there is until the last blow has to start, and how many whole rounds go into it)
        more = Math.max(0, Math.floor((left + 0.2) / ROUND)), // (rather a fifth of a second late than a long way round)
        last = !more,
        rest = left < 9 ? (left - more * ROUND) / (more + 1) : 0;
      if (rest > 0.03) {
        me.round = side;
        await gw(Math.min(rest, 0.2));
        if (rest > 0.2) {
          e.stop(0.16);
          let still = rest - 0.2;
          if (rest > 0.6) {
            // (that is long to go round without a blow: he gets one in)
            me.round = mk.round = 0;
            await chop(k, e, i % 2 ? 'l1' : 'l2', reach);
            await gw(0.14);
            k.stop(0.16);
            me.round = mk.round = side;
            still -= 0.27;
          }
          await gw(still);
        }
        me.round = 0;
      }
      await cutAt(e, k, last || i % 2 ? 'over' : 'slash');
      mk.round = 0;
      if (last) break;
      k.play(CL.par, 0.04);
      steel(e, k, 0.5);
      shove(e, k, reach < 1.6 ? 3 : 1.6);
      await gw(0.24);
      e.stop(0.16);
      me.round = side;
      await gw(0.16);
    }
    const [x, z] = toward(e, k);
    SFX.hit();
    blood(new T.Vector3(k.pos.x, k.pos.y + 1.2, k.pos.z), new T.Vector3(x, 0, z), 2, true, e);
    k.lie(DROPS);
    k.vel.set(x * 2.5, 0, z * 2.5);
  };

  // ---- his own: the strokes he has in play, stepping in as they do there
  const swing = async (k, e, kill, o = {}) => {
    P.state = 'cine';
    P.walk = null;
    faces = e;
    const gap = P.dist(e) - (o.gap || 1.5),
      [x, z] = toward(P, e);
    if (gap > 0) P.vel.set(x * gap * 7, 0, z * gap * 7);
    P.play(CL[ATK[k].clip], 0.05);
    SFX.swing(ATK[k].snd);
    cut = G.time + ATK[k].act[1] + 0.12;
    await gw(ATK[k].act[0] + 0.03);
    if (o.turned) {
      e.play(CL.ward, 0.04);
      steel(P, e, 1);
      shove(P, e, 2.6);
      G.hitstop = Math.max(G.hitstop, 0.04);
    } else e.takeHit(kill ? ATK[k] : { ...ATK[k], knock: 1.2 }, P, kill ? 999 : ATK[k].dmg);
  };
  // A sentry's swing at him: the one he has in play, with its glint and its sound.
  const strikes = (e, blend = 0.12) => {
    e.cd = 99;
    e.startMove(e.type.moves[0], blend);
  };
  const walk = (x, z, sp) => {
    P.stop(0.16);
    P.state = 'loco';
    P.walk = { x, z, sp };
  };

  // a place r metres from him on that side of him (x, z: which side), wherever he is by then
  const near = (r, x, z) => () => {
    const l = Math.hypot(x, z);
    return [P.pos.x + (x / l) * r, P.pos.z + (z / l) * r];
  };

  // ---- 1. From high over the court, all three fights at once and the red gate behind them; and down, and in, to the parry.
  // (It opened on the doors and an empty court, and came round to the fight from behind his back: 1.75 s before anybody was seen.)
  // The camera goes round him, a fixed way off the fight: from the north, with the gate behind them; by the west, where the strokes at whoever
  // comes in at the gate are seen from the side; back for the run to the last; and in the end to the north again, behind his back.
  const ease = (u) => ((u = clamp(u, 0, 1)), u * u * (3 - 2 * u)),
    up = G.time,
    eye = {
      yaw: 0,
      v: 0,
      yawTo: -2.72,
      sp: 0.1,
      D: 0,
      DTo: 4.2,
      h: 0,
      hTo: 1.05,
      foe: s1,
      w: 0.46,
      lim: tall ? 0.7 : 1.5,
      k: 2,
      down: true, // still on its way down
      home: null, // the last move, to where the play camera stands
    };
  const at = new T.Vector3((P.pos.x + s1.pos.x) / 2, 0, (P.pos.z + s1.pos.z) / 2);
  const drift = { x: 0, z: 0 };
  let seen = G.time,
    aside = 0;
  // How far off it may stand on the side it is on: the broken obelisk is there, and it must not look at him from behind it.
  const [bx, bz] = fx(-5.4, 5.2);
  const room = (yaw = eye.yaw) => {
    const s = Math.sin(yaw),
      c = Math.cos(yaw),
      half = 1.45, // (its foot is 1 m each way)
      a = [(bx - half - at.x) / s, (bx + half - at.x) / s].sort((p, q) => p - q),
      b = [(bz - half - at.z) / c, (bz + half - at.z) / c].sort((p, q) => p - q),
      into = Math.max(a[0], b[0]);
    return into > 0 && into < Math.min(a[1], b[1]) ? into : 99;
  };
  // The end of the take: round behind him and down into the play camera's own place (`updateCamera`: 0.3 up, looking 1.3 m off the ground,
  // 4.6 m off or 5.6), all of it on one curve, so that there is nothing left to put right as he is handed over. (Owner, 28 Dec 2026: "It
  // shifts up very briefly and then shifts back down." It went up to look at the doors first.)
  const homeward = (o, dt) => {
    const u = ease((G.time - o.t) / o.dur),
      far = tall ? 5.6 : 4.6;
    o.x = damp(o.x, P.pos.x, 4, dt);
    o.z = damp(o.z, P.pos.z, 4, dt);
    // (what way the look still had on it runs out)
    const s = G.time - o.t,
      way = s * Math.exp(-3 * s);
    at.x = o.x + o.dx * (1 - u) + o.vx * way;
    at.z = o.z + o.dz * (1 - u) + o.vz * way;
    eye.yaw = lerp(o.yaw, 0, u);
    // Nearer on the way, for the obelisk. If the fight ended where that is not enough, it draws in before it comes to the corner.
    const want = lerp(o.D, far * Math.cos(0.3), u) - o.dip * 4 * u * (1 - u),
      ahead = Math.min(...[0, 0.15, 0.3, 0.45, 0.6].map((a) => room(Math.min(0, eye.yaw + a))));
    o.near = damp(o.near, Math.max(0, want - ahead + 0.15), 4, dt);
    const D = want - o.near,
      h = lerp(o.h, 1.3 + far * Math.sin(0.3), u);
    cam.hold(
      [at.x + Math.sin(eye.yaw) * D, P.pos.y + h, at.z + Math.cos(eye.yaw) * D],
      [at.x, P.pos.y + lerp(1.4, 1.3, u), at.z],
      { lens: lerp(0.92, 1, u), hand: 0.01 * (1 - u) },
    );
  };
  const film = () => {
    const dt = G.time - seen;
    seen = G.time;
    if (eye.home) return homeward(eye.home, dt);
    // between him and the one he fights, nearer him; never so far off him that he is at the edge of the picture
    const f = eye.foe,
      w = f ? Math.min(eye.w, eye.lim / (P.dist(f) || 1)) : 0,
      k = eye.k * (tall ? 3.4 : 2);
    // (it gathers way and loses it: when he turned from one man to the next it used to be off at once at nine metres a second)
    for (const [c, to] of [
      ['x', lerp(P.pos.x, f ? f.pos.x : 0, w)],
      ['z', lerp(P.pos.z, f ? f.pos.z : 0, w)],
    ]) {
      const off = at[c] - to,
        t = (drift[c] + k * off) * dt,
        e = Math.exp(-k * dt);
      drift[c] = (drift[c] - k * t) * e;
      at[c] = to + (off + t) * e;
    }
    if (eye.down) {
      const q = ease((G.time - up) / 3.3);
      eye.yaw = lerp(-3.1, -2.85, q);
      eye.D = lerp(tall ? 7.8 : 9.4, 3.7, q); // (any farther on a phone, and he is drawn as people far off are, and changes as it comes in)
      aside = tall ? 0 : 1.6 * (1 - q); // (it looks toward the pair on the left, or they are out of the picture)
      eye.h = lerp(tall ? 4.4 : 5, 1.1, q);
    }
    eye.v = damp(eye.v, clamp((eye.yawTo - eye.yaw) * 1.4, -eye.sp, eye.sp), 2.5, dt);
    eye.yaw += eye.v * dt;
    const far = room() / (tall ? 1.14 : 1);
    eye.D = damp(eye.D, Math.min(eye.DTo, far), far < eye.D ? 5 : 1.3, dt);
    eye.h = damp(eye.h, eye.hTo, 1.1, dt);
    const D = eye.D * (tall ? 1.14 : 1);
    cam.hold(
      [at.x + Math.sin(eye.yaw) * D, P.pos.y + eye.h, at.z + Math.cos(eye.yaw) * D],
      [at.x + aside, P.pos.y + 1.4, at.z],
      { lens: 0.92, hand: 0.01 },
    );
  };
  film();
  const take = d.every(film);
  ui.fade(0, 1.0);
  const end1 = { at: G.time + 3.25 }, // (as the captain parries: he is down before the riposte goes home)
    end2 = { at: Infinity }; // (told in time for two or three rounds, and again as the captain gets nearer to him)
  const first = bout(k1, s2, end1),
    second = bout(k2, s5, end2, 1.75);
  away(first.then(() => run(s2, near(1.9, -0.85, 0.5), 5.2))); // (he comes on over the body, whatever the captain is at)
  away(second);
  await gw(0.45);
  strikes(s1);
  await by(1.5, () => s1.state === 'strike');
  await gw(0.05);
  P.play(CL.par, 0.04);
  steel(s1, P, 0.9);
  shove(s1, P, 3);
  await gw(0.4);
  await swing('l1', s1, 0, { turned: 1 });
  await gw(0.26);
  await swing('l2', s1, 0, { turned: 1 });
  await gw(0.15);
  strikes(s1);
  s1.st = s1.ct = 0.12;
  await gw(0.15);
  await by(1.5, () => s1.state === 'strike');

  // ---- 2. The parry, as the camera comes to them.
  eye.down = false;
  P.play(CL.par, 0.04);
  SFX.parry();
  FX.sparks.emit(
    new T.Vector3((P.pos.x + s1.pos.x) / 2, P.pos.y + 1.3, (P.pos.z + s1.pos.z) / 2),
    26,
    6,
    0xfff0b0,
    0.4,
    { up: 1, boost: 2 },
  );
  G.hitstop = 0.13;
  G.slow = 0.28;
  G.shake = 0.25;
  P.shPop = 0.7;
  s1.parried();
  let theirs = false; // (their turn has come: beat 4 moves them from there on)
  for (const [e, x] of [
    [s3, -0.9],
    [s4, 0.3],
  ]) {
    e.root.visible = true;
    // (two more, round the wall and in at a run; and should he not be done with the one before them, they go round him, and do not stand)
    away(
      run(e, () => (e.pos.z > fx(0, 17)[1] ? fx(x + 0.9, 16.6) : fx(x, 13.4)), 4.8).then(() => {
        const m = cast.get(e);
        if (theirs || m.to || e.state !== 'cine') return;
        m.off = e.dist(P);
        m.round = x < 0 ? 0.9 : -0.9;
      }),
    );
  }
  await gw(0.3);
  {
    const [x, z] = toward(P, s1);
    if (P.dist(s1) > 2.1) P.pos.set(s1.pos.x - x * 2.0, P.pos.y, s1.pos.z - z * 2.0);
  }
  await swing('rp', s1, true, { gap: 9 });
  s1.vel.multiplyScalar(0.55);

  // ---- 3. Behind them the first of ours goes down; the one who killed him comes over the body at the captain. Three strokes, into his swing.
  await first;
  eye.foe = s2;
  if (tall) eye.lim = 1.5; // (both of them in it)
  eye.DTo = tall ? 4.9 : 4.7;
  eye.yawTo = -2.5;
  eye.sp = 0.16;
  await gw(0.12);
  faces = s2;
  await by(1.5, () => P.dist(s2) < 2.5 && s2.pos.x < P.pos.x - 1.2); // (beside him, clear of the gate's leaf)
  strikes(s2, 0.1);
  await gw(0.26);
  await swing('l1', s2, 0);
  await gw(0.22);
  await swing('l2', s2, 0);
  await gw(0.22);
  await swing('l3', s2, true);
  faces = s3;
  end2.at = G.time + 3.9;

  // ---- 4. The two from the road, one on the other's heels: the shield puts the first into the second, and the rising cut lifts him off his feet.
  theirs = true;
  eye.foe = s3;
  eye.yawTo = -2.1; // (from the side: he has his face to the gate now, and from the north there was his cape)
  eye.sp = 0.6;
  eye.DTo = tall ? 4.8 : 4.5;
  if (tall) eye.lim = 0.7;
  away(run(s3, near(1.3, -0.62, 0.78), 4.6));
  away(
    run(
      s4,
      () => {
        const [x, z] = toward(P, s3);
        return [s3.pos.x + x * 1.1 + z * 0.55, s3.pos.z + z * 1.1 - x * 0.55]; // at his shoulder, not in a line behind him
      },
      4.6,
    ),
  );
  await by(2, () => P.dist(s3) < 2.3);
  await swing('f1', s3, 0, { gap: 1.2 });
  SFX.clang();
  G.shake = Math.max(G.shake, 0.2);
  shove(P, s3, 7);
  const reel = d
    .until(() => s3.dist(s4) < 1.2 || s3.dead)
    .then(() => {
      shove(s3, s4, 4);
      cast.get(s4).to = null;
      s4.stagDur = 0.55;
      s4.set('stagger');
      s4.play(CL.hit, 0.05);
      SFX.clang(0.7);
    });
  away(reel);
  await gw(0.34);
  await swing('f2', s3, true, { gap: 1.6 });
  end2.at = G.time + 2.7;

  // ---- 5. The other is up again before the first is down, and he has his eyes on him: he meets him, goes in under the blade as it comes
  // round, past his sword arm, and up cutting. (Owner, 28 Dec 2026: he used to walk off from this one, his back to him, to have him behind
  // him for the roll. "Why are you shuffling away when you know there is another enemy right there.")
  faces = s4;
  eye.foe = s4;
  eye.w = 0.35;
  if (tall) eye.lim = 0.4;
  await reel;
  await by(0.6, () => s4.state !== 'stagger');
  s4.cd = 99;
  away(run(s4, near(1.8, 0.15, 1), 4.8)); // (round the one who has just gone down)
  await by(0.5, () => P.dist(s4) < 2.1);
  strikes(s4, 0.1);
  s4.st = s4.ct = 0.4; // (he comes with it drawn back already)
  await by(1, () => s4.st > s4.mv.wind - 0.05); // (so that it goes over him as he is lowest)
  // The last of ours falls when the captain has set out for him and is a few steps short: after the roll, the cut, a breath, and most of the run.
  end2.at = G.time + 0.62 + (ATK.ra.act[0] + 0.03) + 0.3 + 0.72;
  {
    P.walk = null;
    P.state = 'cine';
    const f = (faces = P.angleTo(s4) + 0.8);
    P.play(CL.roll, 0.06);
    SFX.roll();
    FX.dust.emit(P.pos, 5, 1.2, 0xb8a37c, 0.4, { flat: 1, grav: -1, up: 0.4 });
    const t0 = G.time,
      go = d.every(() => {
        const u = G.time - t0,
          sp = u < 0.32 ? 5.6 : lerp(5.6, 1.2, Math.min(1, (u - 0.32) / 0.2));
        P.vel.set(Math.sin(f) * sp, 0, Math.cos(f) * sp);
      });
    eye.k = 5; // (the camera keeps up with him, and comes round to have them side by side as he is up: he goes round behind the sentry)
    eye.yawTo = -2.85;
    eye.sp = 1.1;
    await gw(0.42);
    faces = s4; // up and round
    await gw(0.14);
    go();
    eye.k = 2;
  }
  if (tall) eye.lim = 0.85;
  await gw(0.06);
  await swing('ra', s4, true, { gap: 1.5 });

  // ---- 6. Now for the last of ours, at a run, and he is a few steps short of him: the man falls (`end2`), and the one who killed him comes
  // on over him into the heavy blow.
  await gw(0.3);
  eye.foe = s5;
  eye.w = 0.45;
  eye.lim = tall ? 1.4 : 2.3; // (whoever he runs to is in the picture with him)
  eye.yawTo = -2.6;
  eye.sp = 0.3;
  eye.DTo = tall ? 5.7 : 5;
  eye.k = 2;
  walk(...fx(0.2, 9.2), 5); // (round the first sentry's head, where he lies, and then straight at them; under 4.8 he has a walk's short steps)
  await by(2, () => P.pos.z < fx(0, 9.8)[1]);
  walk(...fx(0.8, 8.5), 5);
  await second;
  away(run(s5, near(1.9, s5.pos.x - P.pos.x, s5.pos.z - P.pos.z), 4.6));
  await by(2, () => P.dist(s5) < 3.9);
  P.walk = null;
  P.state = 'cine';
  faces = s5;
  await by(1, () => P.dist(s5) < 3.0);
  strikes(s5, 0.12);
  await by(1, () => s5.st > s5.mv.wind - 0.42);
  P.play(CL.hs, 0.03);
  SFX.swing(ATK.hs.snd);
  cut = G.time + ATK.hs.act[1] + 0.12;
  {
    const gap = P.dist(s5) - 1.7,
      [x, z] = toward(P, s5);
    if (gap > 0) P.vel.set(x * gap * 9, 0, z * gap * 9);
  }
  await gw(ATK.hs.act[0] + 0.04);
  s5.takeHit(ATK.hs, P, 999);
  G.shake = Math.min(G.shake, 0.11); // (as the blows before it: the camera is near, and hopped 30 cm up and down)
  G.hitstop = Math.max(G.hitstop, 0.12);
  G.slow = Math.max(G.slow, 0.7);

  // ---- 7. The only one standing. He looks down at the man, then to the doors and the one cold light, and walks out toward them; the
  // camera goes on round behind him as he does, and the last of them steps up into the breach.
  {
    const [x, z] = fx(0.1, -6.4);
    S.pos.set(x, 0, z);
  }
  await gw(0.45);
  eye.home = {
    t: G.time,
    dur: 4.6,
    x: P.pos.x,
    z: P.pos.z,
    dx: at.x - P.pos.x,
    dz: at.z - P.pos.z,
    yaw: eye.yaw,
    D: eye.D * (tall ? 1.14 : 1),
    h: eye.h,
    dip: tall ? 1 : 0.3,
    vx: drift.x,
    vz: drift.z,
    near: 0,
  };
  await gw(0.35);
  P.stop(0.35);
  P.state = 'loco';
  P.calm = true;
  P.lookY = clamp(wrap(P.angleTo(k2) - P.face), -0.9, 0.9);
  P.lookP = 0.35;
  await gw(1.5);
  P.lookY = P.lookP = 0;
  const go = stroll(d, ...fx(0, 5.9), 1.7, 5.5);
  S.root.visible = true;
  away(march(d, S, ...fx(0.3, -3.1), 1.5).then(() => (S.face = 0)));
  await go;
  await turnTo(d, P, PI, 0.4);
  await by(3, () => G.time - eye.home.t >= eye.home.dur);
  take();
  mind();
  P.cineTrail = false;
  P.trail.film = false;
  // They go as the fallen do in play (a phone has the less to draw), but each only once he is behind the camera.
  const see = new T.Vector3();
  const clear = d.every(() => {
    let left = 0;
    for (const e of [s1, s2, s3, s4, s5]) {
      if (!e.keep) continue;
      G.camera.getWorldDirection(see);
      if ((e.pos.x - G.camera.position.x) * see.x + (e.pos.z - G.camera.position.z) * see.z < -1.5) e.keep = false;
      else left++;
    }
    if (!left) clear();
  });
  P.calm = false;
  P.inv = 0;
  ui.letterbox(false);
}

stage('forecourt', {
  checkpoint: true,
  async run(d) {
    ui.fade(1, 0);
    G.resetWorld({ site: 'fore', player: [...fx(0, 17.6), PI], corin: null });
    const P = G.player,
      L = G.level;
    G.cinematic = true;
    ui.cinematic(true);
    P.controlEnabled = false;
    P.calm = true;
    G.maxAtk = 1;
    preloadMusic('blade', 'sealed');
    const S = G.spawn('glasssentry', ...fx(0.3, -3.1), { spare: true });
    S.hold = true;
    S.face = 0; // in the breach of the barricade, facing the gate
    // (Owner, 5 Dec 2026: he liked the two opening cards, and they are back; the title's music runs on under them and through the court.)
    if (!G.seenHalls) {
      G.seenHalls = true;
      await d.chronicle(
        'Prologue',
        [
          'At the end of the war, the Usurper nearly took the realm.',
          'Many tried to intervene, but only one succeeded.',
        ],
        TAP,
      );
      ui.chronClose();
    } // two lines of footing, once; not again on a retry
    const knight = new Extra(LOOKS.captain, ...fx(KNIGHT[0], KNIGHT[1]), KNIGHT[2]);
    knight.lie(CL.fall, true);
    // A fight already going on just inside the gate, and he ends it (lastStand, above). Not on a retry (G.seenFore).
    let glide = 0; // out of the scene the camera is behind him already, and settles into its own place without a cut
    if (!G.seenFore) {
      G.seenFore = true;
      await lastStand(d, S, knight);
      glide = 0.9;
    } else {
      P.place(...fx(0, 10.6), PI);
      for (const [x, z, face] of FELL) {
        const k = new Extra(LOOKS.line, ...fx(x, z), face);
        k.lie(CL.fall, true);
      }
      ui.fade(0, 0.8);
    }
    G.cinematic = false;
    ui.cinematic(false);
    P.calm = false;
    cam.behind(null, glide);
    P.controlEnabled = true;
    ui.objective('Reach the doors');
    // The sentry turns when he is near. Two lessons, once (not again on a retry): he only stands there for them.
    await d.until(() => P.dist(S) < 8 || S.hp < S.maxHp);
    turnTo(d, S, S.angleTo(P), 0.6).catch(() => {});
    if (!G.taughtStrike) {
      // (Owner, Nov 2026.) He keeps the breach (Enemy.post) and his blows are pulled (dmgK): it looks like a fight and costs
      // little. The captain can't get by him: the barricade closes the rest of the court, and `bar` holds its line in the
      // breach, a pace in front of him. So the lock has to be found; it is no longer skipped by landing blows without it.
      const beaten = () => S.hp <= 1,
        line = FORE.z - 2.2;
      let n = 0,
        hp = S.hp;
      const hits = d.every(() => {
        if (S.hp < hp) n++;
        hp = S.hp;
      });
      S.post = { z: FORE.z - 3.1, x0: FORE.x - 1.5, x1: FORE.x + 2.2 };
      S.dmgK = 0.4;
      S.hold = false;
      S.cd = 1.0;
      const bar = d.every(() => {
        if (P.pos.z < line) {
          P.pos.z = line;
          if (P.vel.z < 0) P.vel.z = 0;
        }
      });
      // (Audit item 2: the lesson happens in a fight.) The lock is taught on his first wind-up, with the fight slowed for it, as
      // the waystation's tips are: the blade is coming, and facing it is what the lock is for. If the captain stands off and
      // nothing has swung in eight seconds, it is a plain hint. His blows are still pulled (dmgK): whether the first sentry
      // should hit at full strength changes how the first fight plays, and is the owner's to say.
      const LOCK = 'Lock on to the sentry with {k}',
        locked = () => P.lock === S;
      {
        const t0 = G.time;
        await d.until(() => S.state === 'wind' || locked() || beaten() || G.time - t0 > 8);
      }
      if (!locked() && !beaten()) {
        if (S.state === 'wind') ui.tip(LOCK, locked);
        else ui.hint(LOCK);
      }
      await d.until(() => locked() || beaten());
      if (!beaten()) {
        n = 0;
        ui.tip('Strike: {l}. Tap up to three times for a combo.', () => n >= 1);
        await d.until(() => n >= 3 || beaten());
      } // (owner, 5 Dec 2026: slowed like the lock's tip before it; one without the other was odd; owner, Dec 2026: no gap between the two, the strike's tip takes the lock's place at once so the slowed fight never lets up between them; and no banner or flash for it: too early in the game to make an achievement of)
      hits();
      bar();
      ui.hint('');
      G.taughtStrike = true;
    }
    S.post = null;
    S.dmgK = 1;
    S.spare = false;
    S.hold = false;
    if (S.state === 'chase' || S.state === 'circle') S.cd = 1.4;
    await d.until(() => S.dead);
    await d.wait(0.9);
    // Two more, out of the doors.
    G.spawn('glasssentry', ...fx(-0.4, -15.2), { hpMul: 0.75 });
    G.spawn('glasssentry', ...fx(0.4, -16.1), { hpMul: 0.75 });
    await glance(d, ...fx(0, -13.2), { from: fx3(3.4, 2.3, -5.6), y: 1.5, hold: 2.3 });
    await d.until(() => live() === 0);
    ui.objective('Go in through the doors');
    L.marker(...fx(0, -12.2));
    await d.until(() => P.pos.z < FORE.z - 12.0 && Math.abs(P.pos.x - FORE.x) < 1.6); // at the pillar of light, in the mouth of the doorway (it used to wait until he was well inside the passage)
    L.marker(null);
    ui.objective('');
    P.controlEnabled = false;
    ui.fade(1, 1.3);
    await d.wait(1.5);
  },
});
