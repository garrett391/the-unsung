// The 'muster' chapter. Moved whole from mission.js; what several chapters share is in helpers.js.
import { G } from '../../core/game.js';
import { musicVol, playMusic, preloadMusic } from '../../core/audio.js';
import { PI, rnd } from '../../core/util.js';
import { ui } from '../../ui/hud.js';
import { cam } from '../../world/camera.js';
import { WAY } from '../../world/level.js';
import * as T from 'three';
import { CL, C, P as pose, eClip } from '../../actors/anim.js';
import { ready as readied } from '../../actors/char.js';
import { Extra } from '../../actors/extra.js';
import { LOOKS, TYPES } from '../../actors/data.js';
import {
  stage,
  wy,
  wy3,
  inHand,
  handOf,
  eyesOn,
  turnOver,
  glow,
  stroll,
  closeOn,
  pass,
  inYard,
  turnTo,
  march,
  settled,
  panting,
  SQ,
  SC,
  LF,
  hiltOf,
  sheathe,
} from '../helpers.js';

// Prologue 5: the muster, the next morning, in the same yard. He is brought out under guard: the officer
// holds him for a deserter, and the bout is how the sergeant means to find out: a man who runs once runs again, so he is
// tested by seeing whether he quits when it goes bad (review, 5 Dec 2026: the bout used to prove only that he could fight).
// It is fought with blunted steel (G.blunt): nothing bleeds, nobody dies, and a lost bout is simply fought
// again. Then he is put on the roll whether he likes it or not, and the clerk asks his name.
// On the bench with the shard up before him, his head bent to it; breathing in, and out as his hand shuts and goes down; and his head up.
const SIT = pose({
    pos: [0, 0.53 - 0.9, -0.04],
    spine: [0.36],
    chest: [0.14],
    neck: [0.26, -0.1, 0],
    thL: [-1.5, 0.18, 0.2],
    knL: [1.45],
    anL: [0.05],
    thR: [-1.46, -0.12, -0.12],
    knR: [1.4],
    anR: [0.05],
    shL: [-0.62, 0, 0.12],
    elL: [-1.0],
    shR: [-0.78, 0, 0.3],
    elR: [-1.72],
    haR: [0.2, -1.35, 0],
  }),
  SITIN = pose({ spine: [0.34], chest: [0.1], neck: [0.28, -0.1, 0], shR: [-0.77, 0, 0.29] }, SIT),
  SITOUT = pose(
    { spine: [0.4], chest: [0.18], neck: [0.3, -0.08, 0], shR: [-0.62, 0, 0.26], elR: [-1.45], haR: [0.1, -0.9, 0] },
    SIT,
  ),
  SITUP = pose({ spine: [0.2], chest: [0.02], neck: [-0.56, 0.42, 0] }, SITOUT),
  SITUPIN = pose({ spine: [0.185], chest: [-0.01], neck: [-0.54, 0.42, 0] }, SITUP);

// Where the lieutenant puts it to him (1 Jan 2027): him, the two who hold him, the lieutenant and the sergeant at his shoulder, in the yard's own
// measure; and the sergeant's mark by the ring, a few steps from there, which he keeps through the first bout.
const HELD = [3.0, -7.2],
  LT = [5.2, -6.2],
  TO_LT = Math.atan2(LT[0] - HELD[0], LT[1] - HELD[1]),
  from = (o, ahead, right) => [
    o[0] + Math.sin(TO_LT) * ahead - Math.cos(TO_LT) * right,
    o[1] + Math.cos(TO_LT) * ahead + Math.sin(TO_LT) * right,
  ], // (so far ahead of `o`, and to the right, as he sees it)
  BY_LT = from(LT, 0.85, 0.95),
  RINGSIDE = [6.5, -3.7];
// The shadow of somebody who steps up to him: the bench is in the shade of its own wall, where nobody casts one, and some phones draw none. A
// dark sheet stood before the camera, soft at its edge, that comes across from the right (`x`, in metres).
function cast() {
  const g = new T.PlaneGeometry(6, 4, 72, 1),
    at = g.attributes.position,
    col = new Float32Array(at.count * 4);
  for (let i = 0; i < at.count; i++) {
    const u = Math.min(1, Math.max(0, (at.getX(i) + 3) / 0.25));
    col[i * 4 + 3] = u * u * (3 - 2 * u);
    at.setX(i, at.getX(i) + 3 + at.getY(i) * 0.16); // (its edge at 0, and aslant)
  }
  g.setAttribute('color', new T.BufferAttribute(col, 4));
  const m = new T.Mesh(
    g,
    new T.MeshBasicMaterial({
      color: 0x0d0a10,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: false,
      fog: false,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 50;
  return m;
}

stage('muster', {
  checkpoint: true,
  async run(d) {
    ui.fade(1, 0);
    G.resetWorld({
      site: 'way',
      sky: 'morning',
      muster: true,
      look: 'captive',
      player: [...wy(1.5, -8.6), 0],
      corin: null,
    });
    const P = G.player,
      ring = wy(1.5, -1.5);
    G.cinematic = true;
    ui.cinematic(true);
    P.controlEnabled = false;
    P.calm = true;
    G.freezeAI = true;
    G.maxAtk = 1;
    G.blunt = true;
    playMusic('well', { cross: 2, fade: 3 });
    musicVol(1, 1); // (it goes down as the shard lights: a chapter begun again in the middle of that had it at half)
    preloadMusic('measure', 'flagstones'); // (it is already playing if he came here from the yard)
    // Two rounds (owner, Nov 2026: one bout was a few blows and over). First one of the line, then the sergeant
    // himself, who is harder and has a shield rush that a raised shield does not stop. Until his turn the sergeant
    // is an Extra at the ring's edge (an Enemy standing by could be locked on to and struck).
    const T1 = G.spawn('trooper', ...wy(1.5, 0.9), { spare: true, look: LF(1, TYPES.trooper.look) });
    T1.voice = 'Soldier';
    T1.face = PI; // (owner, 15 Dec 2026: he took the line's next face, and was sometimes a woman the sergeant then called "lad": now always the same young man)
    // (Owner, 8 Dec 2026: the first bout was a little too easy; and 1 Jan 2027: a little faster or harder, or both.) This one soldier is
    // quicker and keener than the line's usual (round three's two are left as they were: three at once is hard enough): more health, surer on
    // his feet, he closes in and gives less time between attacks, his cut winds up quicker and runs on into the thrust more often. And
    // light strikes don't stop a swing he has begun (`drives`, enemy.js): without that, striking without a pause beat him in three seconds
    // with no blow of his ever landing, whatever his other numbers. He stays well under the sergeant.
    {
      const t = T1.type,
        [m0, m1] = t.moves,
        move = (m, o) => ({ ...m, ...o, clip: eClip(m.style, o.wind, o.rec) }); // (the clip with it, or his sword comes after his blow)
      T1.type = {
        ...t,
        speed: 4,
        poise: 3,
        close: 0.3,
        press: 0.5,
        drives: 0.35,
        moves: [move(m0, { wind: 0.46, rec: 0.6, chain: 0.55, dmg: 13 }), move(m1, { wind: 0.4, rec: 0.85, dmg: 13 })],
      };
      T1.poise = 3;
      T1.hp = T1.maxHp = 160;
    }
    const sgt = new Extra(TYPES.sergeant.look, ...wy(...BY_LT), TO_LT + PI, { scale: TYPES.sergeant.scale });
    sgt.watch = P;
    const off = new Extra(LOOKS.officer, ...wy(...LT), TO_LT + PI),
      /* (owner, 6 Dec 2026: by the table from the start) */ clerk = new Extra(LOOKS.clerk, ...wy(7.6, -9.3), 0, {
        scale: 0.96,
      });
    clerk.watch = P;
    const co = [];
    for (const [a, r] of [
      [0.5, 6.8],
      [1.25, 6.8],
      [-0.6, 6.8],
      [-1.35, 5.6],
      [-2.3, 6.8],
    ]) {
      const i = co.length,
        who = i === 0 ? 'hale' : i === 2 ? 'brann' : null;
      /* the first and third are Hale and Brann, whom the sergeant calls into the ring */ const e = new Extra(
        who ? SQ(who, LOOKS.soldier) : LOOKS.soldier,
        ring[0] + Math.sin(a) * r,
        ring[1] + Math.cos(a) * r,
        a + PI,
        /* the company, standing well back from the ring */ { scale: who ? SC(who) : 0.97 + Math.abs(a) * 0.02 },
      );
      e.watch = P;
      co.push(e);
    }
    readied(LOOKS.drifter, handOf('captive')); // (his arms given back to him, at a cut; and the hand the shard is in)
    const guards = [
      new Extra(LF(3, LOOKS.soldier), ...wy(0.4, -9.5), 0),
      new Extra(LF(7, LOOKS.soldier), ...wy(2.6, -9.5), 0),
    ]; // his escort: the two who took his arms in the yard
    guards[0].voice = 'Guard';
    {
      const hilt = hiltOf(LOOKS.soldier);
      sheathe(guards[0], hilt);
      sheathe(guards[1], hilt.clone()); // (as they were when they took him; and a drawn blade went over his knees as the one of them turned to him)
      sheathe(off, hiltOf(LOOKS.officer));
      sheathe(sgt, hiltOf(TYPES.sergeant.look)); // (nobody holds a blade on him while he is asked)
    }
    // Before the lieutenant: where everybody stands, and the shots of it. From beyond the hero's shoulder on his left, so that the sergeant is
    // just off the lieutenant's (nearer behind him on an upright phone).
    const upright = innerWidth < innerHeight,
      setHeld = () => {
        P.place(...wy(...HELD), TO_LT);
        guards[0].place(...wy(...from(HELD, -0.75, -1.05)), TO_LT);
        guards[1].place(...wy(...from(HELD, -0.75, 1.05)), TO_LT);
      },
      askFrom = (k, y) => {
        const c = upright ? from(LT, 1.6 - 2 * (1 - k), -0.85) : from(HELD, 0.3, 4.1 * k),
          l = upright ? from(HELD, 0, -0.05) : from(HELD, 1.15, 0.1);
        return [wy3(c[0], y, c[1]), wy3(l[0], 1.25, l[1])];
      }, // (side on; an upright phone: from beyond the lieutenant, at him between the two)
      askWide = askFrom(1, 1.75),
      askWide2 = askFrom(0.93, 1.7),
      askNear = (ahead) => {
        const c = from(LT, ahead, upright ? -0.95 : -0.6),
          l = from(LT, 0.2, upright ? 0.22 : 0.42);
        return [wy3(c[0], 1.62, c[1]), wy3(l[0], 1.5, l[1])];
      },
      askClose = askNear(upright ? -2.3 : -2.1),
      askClose2 = askNear(upright ? -2.05 : -1.85),
      askLens = upright ? 0.75 : 0.72;
    // ---- The shard, the second time: before anyone speaks. He has been held the night, and sits on the bench by the west wall with one of
    // the two over him, who looks at the yard. He turns over in his fingers what he took off the dead man. It is dark. It lights, for a
    // moment, and he stops breathing; and it goes out. Then the guard's shadow falls across him, his hand shuts on it, and he looks up at
    // the man: "On your feet." (Staged 26 Dec 2026, by the director's plan. Its end is the owner's, 1 Jan 2027: he shut his hand on it by
    // himself and looked out past the gate, and it went through black to him standing in the yard; nothing ended it, or got him there.)
    {
      const tall = innerWidth < innerHeight,
        [g] = guards,
        [mx, , mz] = wy3(-5.85, 0, -11.62), // on the bench, his back to the wall
        at = (l, y, f) => [mx + l, y, mz + f]; // (to his left, up, ahead: he faces the yard)
      // First, under the black, two frames of the yard as it will be cut to: whatever is new to the graphics chip is sent there now.
      const dark = G.prop(cast());
      setHeld();
      cam.shot(...askWide, 0);
      {
        let n = 0;
        const count = d.every(() => {
          n++;
        });
        await d.until(() => n > 2);
        count();
      }
      P.place(mx, mz, 0);
      guards[1].setVisible(false);
      if (tall) g.setVisible(false); // (an upright phone has no room for him, and need not draw him)
      g.place(...wy(-4.2, -11.25), 0.12);
      g.unbound = true;
      const b = inHand(P, 0, { side: 'R' }),
        spot = new T.Vector3(),
        eyes = eyesOn(d, P, () => b.getWorldPosition(spot));
      P.state = 'cine';
      P.play(C(2.6, [0, SIT], [1.3, SITIN], [2.6, SIT]), 0.01);
      const S0 = tall ? [at(-0.7, 0.8, 2.6), at(-0.02, 1.02, 0.1)] : [at(-1.02, 0.9, 1.9), at(0.42, 0.98, 0)],
        S1 = tall ? [at(-0.64, 0.8, 2.35), at(-0.02, 1.02, 0.1)] : [at(-0.94, 0.9, 1.72), at(0.36, 0.99, 0)];
      cam.shot(...S0, 0, { lens: tall ? 0.55 : 0.65, hand: 0.002 });
      cam.shot(...S1, 6.9, { ease: 'out' });
      ui.fade(0, 1.4);
      await turnOver(d, b, 2.6);
      musicVol(0.5, 0.6);
      await glow(d, b, 1, 0.5); // (and nothing of him moves)
      await d.wait(1.3);
      await glow(d, b, 0, 1.2);
      await d.wait(0.15);
      // He steps over to him, and his shadow is there first.
      g.go(...wy(-4.85, -11.1), 1.5, -1.75);
      {
        const c = new T.Vector3(...S1[0]),
          l = new T.Vector3(...S1[1]),
          right = new T.Vector3();
        dark.position.lerpVectors(c, l, 0.5);
        dark.lookAt(c);
        right.set(1, 0, 0).applyQuaternion(dark.quaternion);
        const p0 = dark.position.clone();
        dark.material.opacity = 0.74;
        d.tween(0.75, (u) => {
          dark.position.copy(p0).addScaledVector(right, 0.8 - 1.5 * u);
        }).catch(() => {});
      }
      dark.position.y += 50; // (until the first step of that)
      await d.wait(0.42);
      P.play(C(0.5, [0, SIT], [0.5, SITOUT, 'o']), 0.05); // and his fingers shut
      await d.tween(0.32, (u) => b.grip('hold', 'shut', u * u * (3 - 2 * u)));
      await d.wait(0.2);
      eyes();
      const man = new T.Vector3(...at(0.95, 1.72, 0.75)), // (the guard's face)
        away = eyesOn(d, P, () => man); // his eyes go first,
      P.play(C(3.0, [0, SITOUT], [0.06, SITOUT], [0.5, SITUP, 'o'], [1.5, SITUPIN], [3.0, SITUP]), 0.05); // and his head comes up after them: the cut is on that
      await d.wait(0.14);
      musicVol(1, 2);
      cam.hold(at(-0.3, 0.98, tall ? 2.1 : 1.8), at(0.02, tall ? 1.29 : 1.25, 0.1), {
        lens: tall ? 0.32 : 0.34,
        hand: 0.002,
      });
      dark.material.opacity = 0.5; // (he is in it now, all of him)
      await d.wait(0.3);
      ui.say('Guard', 'On your feet.', 1.5);
      await d.wait(1.55);
      ui.hideDialogue();
      away();
      dark.removeFromParent();
      b.removeFromParent();
      G.beadOut = null;
      P.stop(0.001); // (on his feet in the first picture after the cut)
      P.state = 'loco';
      P.calm = true;
      g.to = null;
      g.unbound = false;
      for (const x of guards) x.setVisible(true);
    }
    // ---- What are you? A cut, and he stands between the two of them before the lieutenant, the sergeant at the lieutenant's shoulder. (Owner,
    // 1 Jan 2027: "a line or shot is missing": he sat looking at the glass, and the next thing was "Blunt steel, sir". The question had been
    // the lieutenant's all along, and nobody had asked it. His last word of the chapter, "Then he is a soldier", answers it.)
    // (Owner, 2 Dec 2026: the lines came up over a wide shot of everyone standing round the ring, and it was hard to tell who
    // was who.) Each line is on whoever says it, here and through the bout; then the yard, the ring and the walk to it.
    const on = (e, to, y) => () => closeOn(e, to, { inside: inYard, y, h: y && y < 1.3 ? y - 0.3 : undefined }); // (a kneeling man, head bowed, is shot from below his eyes, up under the brim: from standing height, and even from his eye level, it was the top of a helm)
    setHeld();
    cam.shot(...askWide);
    cam.shot(...askWide2, 4);
    await d.wait(1.3);
    const onBoth = () => {
      cam.shot(...askClose, 0, { lens: askLens });
      cam.shot(...askClose2, 9, { lens: askLens });
    };
    await pass(d, 'Lieutenant', 'I have asked every captain on this road. Not one of them is missing a man.', onBoth);
    await pass(d, 'Lieutenant', 'So what are you?');
    // He says nothing: his face alone, a little from the side. He holds the lieutenant's eye, and then looks down. (The two who hold him are left
    // out of it: with one at each edge of the picture it was a shot of three, and he stared out of the middle of it. Owner, 1 Jan 2027.)
    {
      const e = from(HELD, 1.8, 0.75), // (so far round that the broom by the door is behind his head)
        e2 = from(HELD, 1.69, 0.705),
        at = from(HELD, 0, upright ? -0.06 : -0.16), // (room before him, on the side he looks to)
        face = (y) => wy3(at[0], y, at[1]),
        lens = upright ? 0.34 : 0.36,
        his = new T.Vector3(...wy3(LT[0], 1.68, LT[1])),
        down = from(HELD, 0.9, -0.3),
        low = new T.Vector3(...wy3(down[0], 0.55, down[1]));
      let to = his;
      const done = eyesOn(d, P, () => to);
      for (const g of guards) g.setVisible(false);
      cam.shot(wy3(e[0], 1.56, e[1]), face(upright ? 1.6 : 1.56), 0, { lens, hand: 0.002 });
      cam.shot(wy3(e2[0], 1.56, e2[1]), face(upright ? 1.6 : 1.56), 3, { lens });
      await d.wait(1.0);
      to = low;
      P.lookP = 0.16;
      await d.wait(1.0);
      done();
      P.lookP = 0;
      for (const g of guards) g.setVisible(true);
    }
    // The test, made plain (review, 6 Dec 2026): the gate stands open behind the ring through every round, so "he never once
    // looked for the gate" at the end pays off something the player has seen. The lieutenant says yes to it (owner, 1 Jan 2027: a nod was lost, with the sergeant behind him).
    sgt.watch = off;
    sgt.face = sgt.angleTo(off); // (behind the cut)
    await pass(d, 'Sergeant', 'Let me ask him, sir. Blunt steel, and leave the gate open.', onBoth);
    sgt.watch = P;
    await pass(d, 'Sergeant', 'A man who runs once runs again.');
    // (his head goes round to the sergeant for it, and back to the man he means)
    const toSgt = (from, to, sec) =>
      d.tween(sec, (u) => {
        off.lookY = from + (to - from) * u * u * (3 - 2 * u);
      });
    sgt.watch = off;
    await Promise.all([
      pass(d, 'Lieutenant', 'Ask him, then.'),
      (async () => {
        await toSgt(0, 0.8, 0.4);
        await d.wait(0.6);
        await toSgt(0.8, 0, 0.5);
        sgt.watch = P;
      })(),
    ]);
    // (Owner, 6 Dec 2026: it cut from "Do it." straight to the soldier's line, already standing in the ring.) One high shot of the
    // yard: the soldier comes out of the company and walks into the ring from one side as the yard hand is walked to it from the
    // other; they stop a few paces apart; then his line, close.
    off.watch = P; // (through every round: he went on looking at the place the yard hand had been questioned in. Owner, 1 Jan 2027)
    sgt.go(...wy(...RINGSIDE), 1.5); // (to the ring's edge, a few steps from the lieutenant)
    T1.place(...wy(6.5, 2.5), -2.2);
    P.wear('drifter'); // (behind the cut: his arms given back to him, blunted)
    cam.shot(wy3(-7.0, 6.4, -10.5), wy3(2.0, 0.6, -1.2), 0, { lens: 1.0 });
    cam.shot(wy3(-5.6, 5.4, -9.2), wy3(2.0, 0.8, -1.4), 8, { lens: 1.0 });
    guards[0].go(...wy(3.6, -7.6), 1.8);
    guards[1].go(...wy(-0.6, -7.6), 1.8); // (each to his own side: the other way they went through him)
    for (const g of guards) {
      g.watch = P;
    } // they walk him to the ring and stand off behind it
    {
      const in1 = march(d, T1, ...wy(1.5, 0.9), 1.9).catch(() => {});
      await stroll(d, ...wy(1.5, -3.9), 2.0, 5);
      await in1;
      T1.vel.set(0, 0, 0);
      await turnTo(d, T1, T1.angleTo(P), 0.3);
      await d.wait(0.5);
    }
    await pass(d, 'Soldier', 'Whenever you like, yard hand.', on(T1, P));
    // (Owner, 6 Dec 2026: when he lost a bout nothing showed it; the fight just stopped.) Beaten, he goes down on one knee,
    // head down and heaving (the beaten soldiers' own `panting`, laid over his layer), seen low from his side with the man
    // who put him there standing over him; the line is said over his shoulder, up at that man; then he gets up.
    const floored = async (E, again, cover) => {
      G.freezeAI = true;
      P.controlEnabled = false;
      P.lock = null;
      G.boss = null;
      G.slow = 0.6;
      await settled(d, 0.6);
      P.state = 'cine';
      P.calm = true;
      P.vel.set(0, 0, 0);
      P.face = P.angleTo(E);
      P.play(CL.kneel, 0.15);
      P.lookP = 0.4;
      const base = Object.getPrototypeOf(P).layer;
      P.layer = (c) => panting.call(P, base.call(P, c));
      E.vel.set(0, 0, 0);
      E.face = E.angleTo(P);
      const a = P.face,
        fx = Math.sin(a),
        fz = Math.cos(a),
        dE = Math.max(1.2, P.dist(E)); // his facing, toward the man
      // low, off his sword side and a little behind: him on his knee in the near half, the man standing over him beyond
      const tall = innerWidth < innerHeight,
        lat = tall ? 1.15 : 2.9,
        bk = tall ? 2.3 : 0.9; // (an upright phone sees about 35° across: from the side he fell out of the frame, so there it is from behind him, the two in depth)
      const side = (k) => {
        const cx = P.pos.x + Math.cos(a) * k * lat - fx * bk,
          cz = P.pos.z - Math.sin(a) * k * lat - fz * bk;
        return [cx, cz];
      };
      const sd =
        [-1, 1]
          .map(side)
          .find(([x, z]) => G.level.height(x, z) < 0.5 && Math.abs(x - WAY[0]) < 10 && Math.abs(z - WAY[1]) < 11) ||
        side(-1);
      const mid = [P.pos.x + fx * dE * 0.45, 0.95, P.pos.z + fz * dE * 0.45];
      cam.shot([sd[0], 0.8, sd[1]], mid, 0, { lens: 0.9 });
      cam.shot([sd[0] + fx * 0.3, 0.76, sd[1] + fz * 0.3], mid, 2.2, { lens: 0.9 });
      await d.wait(1.5);
      // over his shoulder, from low behind him, up at the man who beat him
      const over = () => {
        const r = [Math.cos(a), -Math.sin(a)],
          k = (sd[0] - P.pos.x) * r[0] + (sd[1] - P.pos.z) * r[1] > 0 ? 0.7 : -0.7,
          bx = P.pos.x - fx * 1.7 + r[0] * k,
          bz = P.pos.z - fz * 1.7 + r[1] * k;
        cam.shot([bx, 1.15, bz], [E.pos.x, 1.45, E.pos.z], 0, { lens: 0.85 });
        cam.shot([bx + fx * 0.15, 1.12, bz + fz * 0.15], [E.pos.x, 1.5, E.pos.z], 3, { lens: 0.85 });
      };
      await pass(d, ...again, over);
      if (cover) await cover(); // (round three resets everyone behind a dip to black, with him still down)
      P.lookP = 0;
      delete P.layer;
      P.stop(0.9);
      await d.wait(cover ? 0.1 : 1.0);
      P.state = 'loco';
      P.calm = false;
      P.hp = 100;
      P.st = 100;
    };
    // A round: fought until the other yields. Beaten, he is put down, gets up, and they go again.
    const round = async (E, again) => {
      P.calm = false;
      P.face = P.angleTo(E);
      cam.behind();
      P.controlEnabled = true;
      G.freezeAI = false;
      G.boss = E;
      E.cd = 1.6;
      for (;;) {
        await d.until(() => E.hp <= 1 || P.hp <= 1);
        if (E.hp <= 1) break;
        await floored(E, again); // beaten: they go again (it goes by: no tap between tries)
        E.hp = E.maxHp;
        P.face = P.angleTo(E);
        cam.behind();
        P.controlEnabled = true;
        G.boss = E;
        G.freezeAI = false;
        E.cd = 1.6;
      }
    };
    G.cinematic = false;
    ui.cinematic(false);
    playMusic('measure', { cross: 1.5, fade: 2 }); // the bout's own music: a contest, not a battle
    ui.objective('Make the soldier yield');
    await round(T1, ['Soldier', 'Up. Again.']);
    // The soldier yields, and the sergeant takes the ring. The change-over is behind a short dip to black.
    ui.objective('');
    G.boss = null;
    G.slow = 0.8;
    await settled(d);
    P.controlEnabled = false;
    P.lock = null;
    P.calm = true;
    G.freezeAI = true;
    T1.stagDur = 1e9;
    T1.open = false;
    T1.set('stagger');
    T1.vel.set(0, 0, 0);
    T1.trailOn = false;
    T1.yoff = 0;
    T1.play(CL.kneel, 0.3);
    T1.layer = panting;
    await d.wait(1.2);
    await pass(d, 'Soldier', "I yield. ...Sergeant, he's more than he looks.", on(T1, P, 1.0));
    await pass(d, 'Sergeant', 'I have eyes. Out of the ring, lad.', on(sgt, T1));
    ui.fade(1, 0.5);
    await d.wait(0.7);
    T1.gone = true;
    sgt.setVisible(false);
    sgt.place(...wy(-9, 9.5), 0);
    /* out of everyone's way */ {
      const e = new Extra(LF(1, LOOKS.soldier), ...wy(-1.2, 3.6), 2.6);
      e.watch = P;
    } /* (the same man, back with the company) */
    const S = G.spawn('sergeant', ...wy(1.5, 0.9), { spare: true });
    S.face = PI;
    P.place(...wy(1.5, -3.9), 0);
    P.hp = 100;
    P.st = 100;
    cam.behind();
    ui.fade(0, 0.6);
    await d.wait(0.7);
    await pass(d, 'Sergeant', "Blunt steel. You'll still feel it tomorrow.", on(S, P));
    ui.objective('Make the sergeant yield');
    // His rush: called for here, every so often while he circles, and oftener once he is half beaten. The first
    // one comes with the one thing the player has not met before: a blow the shield will not stop.
    let rt = 5,
      told = false,
      pressed = false;
    const RUSH = TYPES.sergeant.moves[2];
    const offR = G.on((k) => {
      if (k === 'rush') rt = Math.max(rt, pressed ? 3 : 5);
      /* one he threw in answer to blows on his shield counts too */ if (k === 'rush' && !told) {
        told = true;
        const tip = 'His shield rush breaks a guard. Roll clear of it: a direction and {d}';
        ui.tip(tip, () => P.state === 'roll');
        d.wait(5).then(
          () => {
            if (ui._hint === tip) ui.hint('');
          },
          () => {},
        );
      }
    });
    const tick = d.every((dt) => {
      if (!pressed && S.hp < S.maxHp * 0.5) {
        pressed = true;
        S.phase2 = true;
        rt = Math.min(rt, 1.5); /* quicker on his feet, chains oftener, less time between attacks */
      }
      if (G.freezeAI || G.talking || S.hp <= 1 || P.dead) return;
      if ((rt -= dt) <= 0 && S.state === 'circle' && P.dist(S) < 5.5) {
        rt = pressed ? rnd(4, 6) : rnd(7, 10);
        S.startMove(RUSH);
      }
    });
    await round(S, ['Sergeant', 'Yield? No. Again.']);
    // Round three (owner, Nov 2026: the sergeant was too easy to put down). Beaten, he will not yield: he calls two of
    // the line into the ring and gets up again, short of breath. Three at once, two of them may swing together. Each
    // one beaten to 1 hp yields where he stands (`kneelDown`: out of the fight and no longer a target); the soldiers
    // then get up and walk back to the line, the sergeant stays on his knees. A lost round is fought again, all three.
    G.slow = 0.8;
    ui.objective('');
    ui.hint('');
    G.boss = null;
    await settled(d);
    P.controlEnabled = false;
    P.lock = null;
    P.calm = true;
    G.freezeAI = true;
    const kneelDown = (e) => {
      e.dead = true;
      e.speaks = true; // (talk.js: he has things to say from down there)
      e.solid = e.fixed = true;
      /* still in the way: he could be walked through */ e.hold = true;
      e.stagDur = 1e9;
      e.open = false;
      e.set('stagger');
      e.vel.set(0, 0, 0);
      e.trailOn = false;
      e.yoff = 0;
      e.play(CL.kneel, 0.3);
      e.yT = G.time;
      e.layer = panting; /* beaten and blown: he heaves for breath on his knees (owner, 6 Dec 2026) */
    };
    kneelDown(S);
    await d.wait(1.2);
    await pass(d, 'Sergeant', 'On my knees is not the same as yielding.', on(S, P, 1.0));
    await pass(d, 'Sergeant', 'Hale. Brann. In the ring.');
    const pair = [co[0], co[2]],
      spots = [wy(4.4, 0.2), wy(-1.4, 0.2)],
      /* each to the mark on his own side: they used to cross in front of the sergeant and bump */ home = pair.map(
        (e) => [e.pos.x, e.pos.z],
      );
    pair.forEach((e, i) => e.go(...spots[i], 2.2, PI));
    cam.shot(wy3(-5.5, 3.2, -9.5), wy3(1.5, 1.2, 0.5));
    cam.shot(wy3(-4.2, 2.6, -8.6), wy3(1.5, 1.2, 0.5), 5);
    await d.wait(2.2);
    // Three on one: the lieutenant asks it, the sergeant answers it (the one line of the round that is the test itself), and a nod.
    // (Owner, 6 Dec 2026: the silent look at the lieutenant read as a camera bug; he says it, and both lines go by on their own.)
    await pass(d, 'Sergeant', "He hasn't quit yet, sir. Let's see it go bad.", on(S, off, 1.0));
    {
      const t0 = G.time;
      await d.until(() => pair.every((e) => !e.to) || G.time - t0 > 4);
    }
    const HP3 = 0.55,
      TROOP = 72;
    let out = []; // he gets up with a little over half of himself; the two fresh ones are lighter than the first soldier
    const rise = (e) => {
      e.layer = null;
      e.dead = false;
      e.solid = e.fixed = false;
      e.hold = false;
      e.stagDur = 0.3;
      e.st = 0;
      e.stop(0.5);
      e.set('circle');
    };
    const ready = () => {
      // the two soldiers become foes where they stand; the sergeant gets up
      const T = pair.map((x, i) => {
        x.setVisible(false);
        x.place(-200, -200 - i * 3, 0);
        const who = i ? 'brann' : 'hale',
          e = G.spawn('trooper', ...spots[i], { spare: true, look: SQ(who, TYPES.trooper.look), scale: SC(who) });
        e.yoff = 0;
        e.set('circle');
        e.face = PI;
        e.hp = e.maxHp = TROOP;
        e.home = home[i];
        e.title = i ? 'BRANN' : 'HALE';
        /* the two he will go on patrol with: the bar says who */ return e;
      });
      rise(S);
      S.hp = Math.round(S.maxHp * HP3);
      return [S, ...T];
    };
    let foes = ready();
    await d.wait(0.6);
    playMusic('measure', { cross: 0.5, fade: 1 });
    const count = () => foes.filter((e) => e.dead).length;
    const obj = d.every(() => {
      if (!G.talking) ui.objective(`Make them yield (${count()}/3)`);
    });
    const walkOff = d.every(() => {
      for (const e of foes)
        if (e !== S && e.dead && !e.gone && G.time - e.yT > 1e9) {
          // (owner, 6 Dec 2026: nobody walks off now; a beaten man stays on his knees until all three have yielded, then they get up together: below) // a yielded soldier gets up and goes back to the line
          e.gone = true;
          const x = new Extra(e.type.look, e.pos.x, e.pos.z, e.face, { scale: e.type.scale });
          x.play(CL.kneel, 0, CL.kneel.dur);
          x.stop(0.6);
          x.go(...e.home, 1.8);
          x.watch = P;
          out.push(x);
        }
    });
    G.maxAtk = 2;
    for (;;) {
      P.calm = false;
      P.face = P.angleTo(S);
      cam.behind();
      P.controlEnabled = true;
      G.freezeAI = false;
      G.boss = S;
      foes.forEach((e, i) => {
        e.cd = 1.4 + i * 0.9;
      });
      ui.objective('Make them yield (0/3)');
      await d.until(() => {
        for (const e of foes)
          if (!e.dead && e.hp <= 1) {
            kneelDown(e);
            if (e === S) G.boss = null;
          }
        return foes.every((e) => e.dead) || P.hp <= 1;
      });
      if (foes.every((e) => e.dead)) break;
      {
        let near = S,
          nd = 1e9;
        for (const e of foes)
          if (!e.dead && P.dist(e) < nd) {
            nd = P.dist(e);
            near = e;
          } // the one standing over him
        await floored(near, ['Sergeant', 'Again. All of you.'], async () => {
          ui.fade(1, 0.5);
          await d.wait(0.6); // behind a dip to black, everyone back to their marks
          for (const e of foes) if (e !== S) e.gone = true;
          for (const x of out) {
            x.setVisible(false);
            x.place(-200, -220, 0);
          }
          out = [];
          foes = ready();
          S.place(...wy(1.5, 0.9), PI);
          P.place(...wy(1.5, -3.9), 0);
          P.lock = null;
        });
      }
      cam.behind();
      ui.fade(0, 0.6);
      await d.wait(0.6);
    }
    obj();
    walkOff();
    G.maxAtk = 1;
    // He yields. The clerk's table.
    tick();
    offR();
    G.slow = 0.8;
    ui.objective('');
    ui.hint('');
    G.boss = null;
    playMusic('well', { cross: 3, fade: 4 });
    await settled(d); // and the yard's again for the clerk's table; it runs on under the Act I cards
    P.controlEnabled = false;
    P.lock = null;
    P.calm = true;
    G.freezeAI = true;
    G.cinematic = true;
    ui.cinematic(true);
    if (!S.dead) kneelDown(S);
    // All three get up, one after another, and stand where they are, blown: heads down, heaving (the breath stays on them: `panting`).
    await d.wait(0.8);
    foes.forEach((e, i) =>
      d
        .wait(i * 0.45)
        .then(() => {
          e.stop(1.0);
          return turnTo(d, e, e.angleTo(P), 0.8);
        })
        .catch(() => {}),
    );
    await d.wait(2.0);
    if (innerWidth < innerHeight)
      on(S, P)(); // (an upright phone: the two-shot's middle is the empty ground between them, so it is his alone)
    else {
      const dx = P.pos.x - S.pos.x,
        dz = P.pos.z - S.pos.z,
        l = Math.hypot(dx, dz) || 1,
        mx = (P.pos.x + S.pos.x) / 2,
        mz = (P.pos.z + S.pos.z) / 2;
      cam.shot([mx - (dz / l) * 3.4, 1.5, mz + (dx / l) * 3.4], [mx, 1.1, mz]);
      cam.shot([mx - (dz / l) * 3.0, 1.4, mz + (dx / l) * 3.0], [mx, 1.1, mz], 5);
    }
    await d.wait(1.4);
    await pass(d, 'Sergeant', 'Enough. I yield. ...He never once looked for the gate, sir.');
    // Then on the officer for his answer: from the ring's side of him, picked clear of the fighters and the company,
    // since the fight can end anywhere in the ring.
    {
      const ax = (P.pos.x + S.pos.x) / 2 - off.pos.x,
        az = (P.pos.z + S.pos.z) / 2 - off.pos.z,
        a0 = Math.atan2(ax, az),
        at = (a, r) => [off.pos.x + Math.sin(a) * r, off.pos.z + Math.cos(a) * r];
      const ok = ([x, z]) =>
        Math.abs(x - WAY.x) < 10 &&
        Math.abs(z - WAY.z) < 11 &&
        [P, S, ...G.extras].every((e) => e === off || Math.hypot(e.pos.x - x, e.pos.z - z) > 1.3);
      const a = [0.45, -0.45, 0.85, -0.85, 0, 1.2, -1.2].map((k) => a0 + k).find((k) => ok(at(k, 3.0))) ?? a0 + 0.45;
      const [x0, z0] = at(a, 3.0),
        [x1, z1] = at(a, 2.6),
        look = [off.pos.x, 1.55, off.pos.z];
      cam.shot([x0, 1.7, z0], look);
      cam.shot([x1, 1.65, z1], look, 4);
    }
    await d.wait(0.4);
    await d.talk([['Lieutenant', "Then he is a soldier. ...And I'm short of soldiers. Put him on the roll."]]);
    // The clerk's table (owner, 2 Dec 2026: no walk over to it, and no "Name?" / "Write whatever you like": straight to the
    // clerk and "Posting, sir?"). Each line on whoever says it.
    clerk.watch = off;
    off.watch = clerk;
    await d.wait(0.3);
    // (Owner, 16 Dec 2026: in the last shots the three stood blown all round him, crowding him.) As the clerk speaks they step
    // out of the ring, still heaving: Hale and Brann back to their places in the company, the sergeant to his lieutenant's
    // shoulder, on the side away from the clerk's table. Until now they were foes (they had to be struck); they become Extras on
    // the cut to the clerk, who is shot from the ring's side, so the change is behind the camera. Their breath slows as they go.
    const stepOut = () => {
      const looks = [
          [TYPES.sergeant.look, TYPES.sergeant.scale],
          [SQ('hale', TYPES.trooper.look), SC('hale')],
          [SQ('brann', TYPES.trooper.look), SC('brann')],
        ],
        marks = [wy(5.6, -4.4), home[0], home[1]];
      foes.forEach((e, i) => {
        e.gone = true;
        e.setVisible(false);
        const x = new Extra(looks[i][0], e.pos.x, e.pos.z, e.face, { scale: looks[i][1] });
        x.watch = P;
        x.pant = 1;
        d.wait([0.9, 0.2, 0.5][i])
          .then(() => x.go(...marks[i], 1.3))
          .catch(() => {});
        d.tween(12, (u) => {
          x.pant = 1 - 0.45 * u;
        }).catch(() => {});
      });
    };
    await pass(d, 'Clerk', 'Posting, sir?', () => {
      on(clerk, off)();
      stepOut();
    });
    await pass(d, 'Lieutenant', 'With us. The Third Company, on the wells.', on(off, clerk));
    await pass(d, 'Clerk', '...Poor devil.', on(clerk, off)); // (muttered: it goes by)
    // (Review, 5 Dec 2026: from the kick to here everything was done to him, and the act ended on someone who had chosen
    // nothing since the yard.) The lieutenant looks round at him, and he meets it: he turns to him and gives one nod. He has
    // had the shard out this morning, so the player knows why he goes; this is him saying he will. No words.
    off.watch = P;
    clerk.watch = P;
    await d.wait(0.5);
    await turnTo(d, P, P.angleTo(off), 0.7);
    // Side on to him, a little toward the lieutenant, so his head and the nod are in profile (from the lieutenant's side the
    // lieutenant's own shoulder filled the frame); whichever side is inside the yard and clear of people.
    {
      const a = P.face,
        fx = Math.sin(a),
        fz = Math.cos(a),
        clear = ([x, z]) =>
          inYard(x, z) && [off, clerk, sgt, ...G.extras].every((e) => Math.hypot(e.pos.x - x, e.pos.z - z) > 1.4);
      const at = (sd, k) => [P.pos.x + fz * sd * k + fx * 0.9, P.pos.z - fx * sd * k + fz * 0.9],
        sd = [1, -1].find((v) => clear(at(v, 2.4))) ?? 1,
        look = [P.pos.x + fx * 0.3, 1.55, P.pos.z + fz * 0.3];
      cam.shot(
        [...at(sd, 2.4)].flatMap((v, i) => (i ? [1.65, v] : [v])),
        look,
        0,
        { lens: 0.9 },
      );
      cam.shot(
        [...at(sd, 2.1)].flatMap((v, i) => (i ? [1.62, v] : [v])),
        look,
        4,
        { lens: 0.9 },
      );
    }
    await d.wait(1.5);
    P.lookP = 0.32;
    await d.wait(0.45);
    P.lookP = 0;
    await d.wait(1.3); // (lookP is eased, so this is a nod and not a snap)
    // (Owner, 6 Dec 2026: the turn to look at the gate and the cut to black read as nothing.) The posting is the button; then the
    // camera draws slowly back and up from behind him, until he is one small figure in the ring of the company, and it fades.
    {
      const a = P.face,
        dx = Math.sin(a),
        dz = Math.cos(a),
        at = (k, y) => [P.pos.x - dx * k, y, P.pos.z - dz * k],
        look = [P.pos.x + dx * 1.5, 1.3, P.pos.z + dz * 1.5];
      cam.shot(at(2.4, 1.9), look, 0, { lens: 0.85 });
      cam.shot(at(7.5, 4.6), look, 8, { lens: 0.85, ease: 'io' });
      await d.wait(3.0);
      ui.fade(1, 3.2);
      await d.wait(3.4);
    }
  },
});
