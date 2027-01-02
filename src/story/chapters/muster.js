// The 'muster' chapter. Moved whole from mission.js; what several chapters share is in helpers.js.
import { G } from '../../core/game.js';
import { SFX, musicVol, playMusic, preloadMusic } from '../../core/audio.js';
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
  headTo,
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
// again. Then he has his choice: a cellar till the war is over, or the wells with the sergeant; and goes after the sergeant.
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
  RINGSIDE = [6.5, -3.7],
  // (the two ends of the ring, for the first bout: room for a man to come at a run)
  FAR1 = [1.5, 2.6],
  NEAR1 = [1.5, -3.9];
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
    // with no blow of his ever landing, whatever his other numbers.
    // (Owner, 2 Jan 2027: "still easy to spam strike and defeat. I think we should have his opening move be a charge".) He begins with one
    // (`opens`, below), and makes another whenever he is given the room; and thrown off his balance once, light strikes alone do not do it
    // again for a while: he turns them on his blade and answers at once (`braces`, enemy.js). A heavy blow, a parry and a strike into his swing get through.
    const CHARGE = {
      run: 7.4,
      near: 3.0,
      minD: 4.2,
      cut: {
        style: 'over',
        wind: 0.22,
        rec: 0.95,
        dmg: 20,
        range: 2.7,
        lunge: 8,
        ran: 5,
        clip: eClip('over', 0.22, 0.95),
      },
    };
    {
      const t = T1.type,
        [m0, m1] = t.moves,
        move = (m, o) => ({ ...m, ...o, clip: eClip(m.style, o.wind, o.rec) }); // (the clip with it, or his sword comes after his blow)
      T1.type = {
        ...t,
        speed: 4,
        poise: 3,
        braces: 4,
        charges: true,
        close: 0.3,
        press: 0.5,
        drives: 0.35,
        moves: [
          move(m0, { wind: 0.46, rec: 0.6, chain: 0.55, dmg: 16 }),
          move(m1, { wind: 0.4, rec: 0.85, dmg: 16 }),
          CHARGE,
        ],
      };
      T1.poise = 3;
      T1.hp = T1.maxHp = 180;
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
    // The company takes sides (owner, 2 Jan 2027: "some movement for the watching soldiers?", and then "more unsynchronized raising of fists,
    // shouting, etc. Like a brawl"). Each man is at it by himself: a fist pumped over his head or thrown out at the ring, a sword knocked on a
    // shield or waved, each for as long as he likes and out of time with the next. `heat` says how much of it there is. They are his
    // opponents' mates to begin with: they go up at every blow that reaches the yard hand, and fling their arms at his. By the third round it is
    // him they shout for. Nobody says so. The lieutenant and the clerk never stir. At the very end they stand still, and watch him go without a word.
    const rowdy = new Map(); // what each of them is at: until when, and when he next takes something up
    let side = 0, // (the round being fought, 0 between them)
      heat = 0,
      held = 0, // (a roar: till then they do not quieten)
      loud = -9,
      rapT = -9,
      sour = -9,
      bed = 0,
      bedT = -9;
    const apart = new Set([sgt, off, clerk]),
      crowd = () => G.extras.filter((e) => !apart.has(e) && !e.to && !e.dead && e.root.visible),
      bare = (e) => !e.rig.wTip.parent.visible,
      put = (e, kind, sec, late = 0) => {
        const q = rowdy.get(e) || {};
        q.at = G.time + late;
        q.end = q.at + sec;
        q.w = {
          kind,
          deep: kind === 'beat' ? rnd(0.3, 0.52) : kind === 'jab' ? rnd(0.5, 0.75) : rnd(0.42, 0.62),
          t0: q.at,
        };
        q.hits = 1;
        rowdy.set(e, q);
      },
      // something for one of them to do, by what is in his hand
      up = (e, late) => {
        const r = Math.random();
        if (bare(e)) put(e, r < 0.62 ? 'fist' : 'jab', rnd(1.1, 2.6), late);
        else if (r < 0.45) put(e, 'cheer', 1.5, late);
        else put(e, 'beat', rnd(1.2, 2.6), late);
      },
      // a blow has landed: most of them go up, each in his own time
      cheer = (roar) => {
        heat = Math.min(1.2, heat + (roar ? 1.2 : 0.45));
        if (roar) held = G.time + 1.5;
        for (const e of crowd()) if (Math.random() < (roar ? 1 : 0.7)) up(e, rnd(0, roar ? 0.5 : 0.7));
        if (roar) SFX.roar();
        else if (G.time - loud > 1.1) {
          loud = G.time;
          SFX.cheer();
        }
      },
      // and one they did not want to see
      groan = (share = 0.5) => {
        if (G.time - sour < 1.6) return; // (a run of light strikes is one thing to groan at, and not six)
        sour = G.time;
        for (const e of crowd())
          if (Math.random() < share) put(e, bare(e) && Math.random() < 0.6 ? 'scoff' : 'wince', 1.3, rnd(0, 0.35));
      },
      hushed = () => {
        heat = held = 0;
        sour = -9;
        for (const e of crowd()) e.work = null;
        rowdy.clear();
      };
    SFX.amb('brawl', 0, 0.1); // (fetched, and not heard till they begin)
    d.every((dt) => {
      const low = side ? [0, 0.5, 0.6, 0.8][side] : 0; // (they do not fall quiet while a round lasts)
      if (G.time > held) heat = low + (heat - low) * Math.exp(-dt / (side ? 1.8 : 0.35));
      for (const e of crowd()) {
        let q = rowdy.get(e);
        if (!q) rowdy.set(e, (q = { at: 0, end: 0, w: null, next: G.time + rnd(0, 0.8) }));
        if (q.w) {
          if (G.time >= q.end) {
            if (e.work === q.w) e.work = null;
            q.w = null;
            q.next = G.time + rnd(0.2, 2.2) * (1.3 - Math.min(1, heat));
          } else if (G.time >= q.at) {
            e.work = q.w;
            if (q.w.kind === 'beat' && G.time >= q.at + q.hits * q.w.deep) {
              q.hits++;
              if (G.time - rapT > 0.06) {
                rapT = G.time;
                SFX.rap(rnd(0.3, 0.55));
              }
            }
          }
        } else if (heat > 0.3 && G.time >= q.next) up(e, 0);
      }
      if (heat > 0.45 && G.time - loud > 1.6 && Math.random() < dt * 0.55 * heat) {
        loud = G.time;
        SFX.cheer(rnd(0.4, 0.7)); // (somebody shouting for no blow in particular)
      }
      const want = Math.min(1, heat) * 0.34;
      if (Math.abs(want - bed) > 0.02 && G.time - bedT > 0.25) {
        SFX.amb('brawl', want, want > bed ? 0.25 : 0.6);
        bed = want;
        bedT = G.time;
      }
    });
    const run = G.runId; // (a listener is not let go of by a restart from the pause menu: each looks whether this is still his run of it)
    const offC = G.on((k, v) => {
      if (G.runId !== run) return offC();
      if (!side) return;
      const his = side > 2;
      if (k === 'struck' && v.result === 'parry')
        cheer(); // (whoever's man it is)
      else if (k === 'struck' && v.result === 'hit') {
        if (his) groan(0.7);
        else cheer();
      } else if (k === 'landed' && v.result === 'hit') {
        if (!his) groan(0.35);
        else if (v.atk.heavy || v.atk.crit) cheer();
      }
    });
    readied(LOOKS.drifter, handOf('captive')); // (his arms given back to him, at a cut; and the hand the shard is in)
    const guards = [
      new Extra({ ...LF(3, LOOKS.soldier), rests: true }, ...wy(0.4, -9.5), 0),
      new Extra({ ...LF(7, LOOKS.soldier), rests: true }, ...wy(2.6, -9.5), 0),
    ]; // his escort: the two who took his arms in the yard
    guards[0].voice = 'Guard';
    let sgtHilt;
    const hilts = new Map(),
      putUp = (e, hilt) => {
        sheathe(e, hilt);
        hilts.set(e, hilt);
      };
    {
      const hilt = hiltOf(LOOKS.soldier);
      sgtHilt = hiltOf(TYPES.sergeant.look);
      sheathe(guards[0], hilt);
      sheathe(guards[1], hilt.clone()); // (as they were when they took him; and a drawn blade went over his knees as the one of them turned to him)
      for (const e of [co[1], co[4]]) putUp(e, hilt.clone()); // (some of the company have theirs put up too, and shake their fists)
      sheathe(off, hiltOf(LOOKS.officer));
      sheathe(sgt, sgtHilt); // (nobody holds a blade on him while he is asked)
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
    // ---- Who are you? A cut, and he stands between the two of them before the lieutenant, the sergeant at the lieutenant's shoulder. (Owner,
    // 1 Jan 2027: "a line or shot is missing": he sat looking at the glass, and the next thing was "Blunt steel, sir". The question had been
    // the lieutenant's all along, and nobody had asked it. At the end he still has no answer, and makes do without one.)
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
    await pass(d, 'Lieutenant', 'So who are you?'); // (his word, 2 Jan 2027; it was "what". It is a question about a deserter, and nobody waits for a name)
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
    await pass(d, 'Sergeant', 'Let me find out, sir. Blunt steel, and leave the gate open.', onBoth);
    sgt.watch = P;
    await pass(d, 'Sergeant', 'A man who runs once runs again.');
    // (his head goes round to the sergeant for it, and back to the man he means)
    const toSgt = (from, to, sec) =>
      d.tween(sec, (u) => {
        off.lookY = from + (to - from) * u * u * (3 - 2 * u);
      });
    sgt.watch = off;
    await Promise.all([
      pass(d, 'Lieutenant', 'Find out, then.'),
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
    // (and the company has come up to the line, behind the same cut, in two knots with the open gate between them: back at the walls they were
    // men looking on, and one at a time of them in an upright phone's picture)
    const close = (list) => {
      for (const [e, a, r] of list) {
        e.to = null;
        e.place(ring[0] + Math.sin(a) * r, ring[1] + Math.cos(a) * r, a + PI);
        e.watch = P;
      }
    };
    close([
      [co[0], 0.4, 5.5],
      [co[1], 0.64, 5.9],
      [co[2], -0.4, 5.5],
      [co[4], -0.62, 5.9],
      [co[3], -0.9, 5.4],
    ]);
    P.wear('drifter'); // (behind the cut: his arms given back to him, blunted)
    cam.shot(wy3(-7.0, 6.4, -10.5), wy3(2.0, 0.6, -1.2), 0, { lens: 1.0 });
    cam.shot(wy3(-5.6, 5.4, -9.2), wy3(2.0, 0.8, -1.4), 8, { lens: 1.0 });
    guards[0].go(...wy(4.5, -7.5), 1.9);
    guards[1].go(...wy(-1.6, -7.5), 1.9); // (each to his own side: the other way they went through him)
    for (const g of guards) {
      g.watch = P;
    } // they walk him to the ring and stand off behind it
    {
      const in1 = march(d, T1, ...wy(...FAR1), 1.9).catch(() => {});
      await stroll(d, ...wy(...NEAR1), 2.0, 5);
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
          .find(([x, z]) => G.level.height(x, z) < 0.5 && Math.abs(x - WAY.x) < 10 && Math.abs(z - WAY.z) < 11) ||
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
    // The soldier's opening: his mates begin to shout, and he comes, at a run.
    const opens = (E) => {
      const t0 = G.time;
      E.hold = true;
      d.until(() => G.time - t0 > 0.95 || E.hp < E.maxHp)
        .then(() => {
          E.hold = false;
          if (!G.freezeAI && (E.state === 'chase' || E.state === 'circle')) E.startMove(CHARGE);
        })
        .catch(() => {});
    };
    // A round: fought until the other yields. Beaten, he is put down, gets up, and they go again.
    const round = async (E, again, n, cover) => {
      const begin = () => {
        P.calm = false;
        P.face = P.angleTo(E);
        cam.behind(n === 1 ? P.face + PI + (innerWidth < innerHeight ? 0.24 : 0.36) : undefined); // (a little round him in the first, or his own back hides the man who comes at him)
        P.controlEnabled = true;
        G.freezeAI = false;
        G.boss = E;
        E.cd = 1.6;
        side = n;
        heat = 1; // (a din goes up, and out of it he comes)
        if (n === 1) opens(E);
      };
      begin();
      for (;;) {
        await d.until(() => E.hp <= 1 || P.hp <= 1);
        side = 0;
        if (E.hp <= 1) break;
        cheer(true);
        await floored(E, again, cover); // beaten: they go again (it goes by: no tap between tries)
        E.hp = E.maxHp;
        begin();
        if (cover) ui.fade(0, 0.5);
      }
      hushed();
      groan(1); // (theirs is down: not a shout from them)
    };
    G.cinematic = false;
    ui.cinematic(false);
    playMusic('measure', { cross: 1.5, fade: 2 }); // the bout's own music: a contest, not a battle
    ui.objective('Make the soldier yield');
    await round(T1, ['Soldier', 'Up. Again.'], 1, async () => {
      ui.fade(1, 0.4); // (behind a dip to black the two of them go back to the ends of the ring: he opens with his charge again)
      await d.wait(0.5);
      T1.stop(0.01);
      T1.braceT = 0;
      T1.set('chase');
      T1.trailOn = false;
      T1.place(...wy(...FAR1), PI);
      P.place(...wy(...NEAR1), 0);
      P.lock = null;
    });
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
    T1.hold = false;
    T1.speaks = true;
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
      const e = new Extra(LF(1, LOOKS.soldier), ...wy(5.9, 1.8), 2.6);
      e.watch = P;
      e.voice = 'Lad';
      putUp(e, hilts.get(co[1]).clone());
      close([
        [e, 0.92, 5.4],
        [guards[0], 1.16, 5.9],
        [guards[1], -1.17, 5.8],
      ]); // (and the two who brought him, come round to see)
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
      if (G.runId !== run) return offR();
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
    await round(S, ['Sergeant', 'Yield? No. Again.'], 2);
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
      e.speaks = false; // (he is on his feet: his head is not to be lifted as he speaks)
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
      side = 3;
      heat = 1;
      await d.until(() => {
        for (const e of foes)
          if (!e.dead && e.hp <= 1) {
            kneelDown(e);
            cheer(foes.every((f) => f.dead)); // (for him, now)
            if (e === S) G.boss = null;
          }
        return foes.every((e) => e.dead) || P.hp <= 1;
      });
      side = 0;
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
    // All three get up, blown: heads down, heaving. They were foes as long as they had to be struck; from the cut to the two of them they are
    // Extras, who stand as men do when it is over and not on their guard (the sergeant said he yielded with his point at the man's chest).
    await d.wait(0.6);
    offC();
    // the company, shouting for a man they came to see beaten: brought together for it behind the cut, by the stall
    {
      const they = [...co.filter((e) => !pair.includes(e)), G.extras.find((e) => e.voice === 'Lad'), ...guards];
      hushed();
      cheer(true);
      // (no two alike, none beginning with another, and one or two of them turned to the next man)
      [
        [-0.55, 3.5, 0.1, 'fist'],
        [-2.75, 3.2, 0.45, 'cheer'],
        [-1.6, 4.15, -0.1, 'jab'],
        [-3.75, 4.3, 0.35, 'fist'],
        [-0.35, 4.9, -0.3, 'fist'],
        [-2.55, 5.1, 0, 'jab'],
      ].forEach(([x0, z0, turn, kind], i) => {
        const e = they[i],
          [x, z] =
            innerWidth < innerHeight // (an upright phone: in depth)
              ? [
                  [-1.15, 3.7],
                  [-2.3, 3.5],
                  [-1.75, 4.6],
                  [-2.9, 4.9],
                  [-0.95, 5.1],
                  [-2.35, 5.7],
                ][i]
              : [x0, z0];
        e.to = null;
        e.place(...wy(x, z), 0);
        e.watch = null;
        e.face = e.angleTo(P) + turn;
        put(e, kind, 3.5);
        rowdy.get(e).w.t0 -= [0.5, 0, 0.3, 0.75, 0.15, 0.6][i];
      });
      cam.shot(wy3(-0.1, 1.35, 0.3), wy3(-1.7, 1.6, 4), 0, { lens: innerWidth < innerHeight ? 1.1 : 0.9 });
      cam.shot(wy3(-0.2, 1.35, 0.6), wy3(-1.7, 1.65, 4), 2, { lens: innerWidth < innerHeight ? 1.1 : 0.9 });
      await d.wait(1.5);
    }
    const SGT = sgt,
      [HALE, BRANN] = pair;
    for (const e of pair) apart.add(e); // (on their knees, and then on their way out)
    for (const e of G.extras) if (!apart.has(e)) e.watch = P;
    // (on marks of their own at the cut, or whoever the fight left near the lens has his back in it)
    P.place(...wy(1.5, -3.5), 0);
    P.calm = true;
    const MARK = [
      [1.5, -1.1],
      [-0.3, 0.5],
      [-0.7, -1.6],
    ];
    [SGT, HALE, BRANN].forEach((x, i) => {
      const e = foes[i];
      e.gone = true;
      e.setVisible(false);
      x.place(...wy(...MARK[i]), 0);
      x.face = x.angleTo(P);
      x.setVisible(true);
      x.watch = P;
      x.work = null;
      x.blown = 1;
      // (his breath over whatever he does; it slows as the scene goes on)
      const base = Object.getPrototypeOf(x).layer;
      x.layer = (c) => panting.call(x, base.call(x, c));
      d.tween(16, (u) => {
        x.blown = 1 - 0.75 * u;
      }).catch(() => {});
      x.play(CL.kneel, 0, CL.kneel.dur);
      d.wait(0.15 + i * 0.4)
        .then(() => x.stop(1.0))
        .catch(() => {});
    });
    SGT.rig.wTip.parent.visible = true;
    sgtHilt.removeFromParent();
    if (innerWidth < innerHeight) {
      // (an upright phone: in depth, past the yard hand on his sword's side: on the other his shield hid the man on his knees)
      cam.shot(wy3(0.45, 1.66, -5.7), wy3(1.14, 1.2, -1.4));
      cam.shot(wy3(0.5, 1.64, -5.4), wy3(1.14, 1.2, -1.4), 5);
    } else {
      cam.shot(wy3(4.9, 1.5, -2.5), wy3(1.5, 1.1, -2.3));
      cam.shot(wy3(4.5, 1.4, -2.5), wy3(1.5, 1.1, -2.3), 5);
    }
    await d.wait(1.2);
    d.wait(2.0)
      .then(() => {
        SGT.watch = off; // (the second half of it is for the lieutenant)
      })
      .catch(() => {});
    hushed(); // (at his word)
    await pass(d, 'Sergeant', 'Enough. I yield. ...He never once looked for the gate, sir.');
    // ---- The choice (owner, 2 Jan 2027: "the LTs conclusion of him being a solider because he beat everyone is a little loose. Should we have
    // LT kind of give an ultimatum": he killed a dozen raiders in this yard, he is dangerous, and it is a war; he can wait in a cellar till it is
    // over, or join them). They stand as they stood when he was asked who he is, and he has still not said. The two guards take his arms at
    // the word, for the cellar; the sergeant has another use for him (his own word, the same day: "if the SR initiates his posting"); and he
    // answers by walking out of their hands, to the gate, after the three. Nobody nods. ("raiders": they had killed the guard and roped the
    // yard's people, and a fair man would not say murdered. There were fifteen; he says a dozen.)
    // (In place of "Then he is a soldier. Put him on the roll.", "Posting, sir?" and "Take him.")
    for (const e of G.extras) e.work = null;
    setHeld();
    P.fixed = true;
    off.place(...wy(...LT), TO_LT + PI);
    SGT.place(...wy(...BY_LT), TO_LT + PI);
    SGT.stop(0.01);
    SGT.blend = 1; // (off his knees, however quickly his line was tapped away)
    sheathe(SGT, sgtHilt); // (and his sword is put up: drawn, it lay across the lieutenant)
    // (the two who hold him are left out of the shots past his shoulder: on a phone the near one's armour filled the foot of it)
    const see = (on) => guards.forEach((g) => g.setVisible(on)),
      onLt = () => {
        see(false);
        onBoth();
      };
    // One at each of his arms, and then (`k` 1) a hand on it: each reaches with his right, so the one a little before him and the other behind.
    let grip = 0; // (never back again, if the lines are tapped away)
    const arms = (k) => {
      k = grip = Math.max(grip, k);
      guards.forEach((g, i) => {
        const side = i ? 1 : -1,
          f = P.face,
          lat = P.radius + g.radius + 0.2 - 0.3 * k;
        g.pos.x = P.pos.x - side * (Math.cos(f) * lat + Math.sin(f) * 0.2);
        g.pos.z = P.pos.z + side * (Math.sin(f) * lat - Math.cos(f) * 0.2);
        g.face = Math.atan2(P.pos.x - side * Math.sin(f) * 0.2 - g.pos.x, P.pos.z - side * Math.cos(f) * 0.2 - g.pos.z);
        g.point = 0.72 * k;
      });
    };
    for (const g of guards) g.watch = null;
    arms(0);
    off.watch = P;
    SGT.watch = P;
    await pass(d, 'Lieutenant', "A dozen raiders, and now four of my men. Whoever you are, you're dangerous.", onLt);
    d.wait(2.4)
      .then(() => {
        for (const g of guards) g.stepK = 1;
        return d.tween(0.45, (u) => arms(u * u * (3 - 2 * u)));
      })
      .catch(() => {});
    await pass(d, 'Lieutenant', "I can't let you go, not in a war. You can wait it out in my cellar.", () => {
      see(true);
      const at = ([x, z], y) => wy3(x, y, z);
      if (upright) {
        // (from beside the lieutenant, who is out of it: over his shoulder there was room for one of the two)
        cam.shot(at(from(LT, 1.0, -0.95), 1.7), at(from(HELD, 0, -0.12), 1.2));
        cam.shot(at(from(LT, 0.8, -0.9), 1.68), at(from(HELD, 0, -0.12), 1.2), 6);
        return;
      }
      // (past the lieutenant's shoulder: side on, as when he was asked, the near one of the two hid him)
      const look = at(from(HELD, 0, 0.35), 1.25);
      cam.shot(at(from(LT, 1.5, -1.15), 1.75), look, 0, { lens: 0.8 });
      cam.shot(at(from(LT, 1.25, -1.05), 1.72), look, 6, { lens: 0.8 });
    });
    arms(1);
    // One shot for the two of them: he turns his head to the sergeant, and back to the man he means.
    SGT.watch = off;
    await Promise.all([
      pass(d, 'Sergeant', 'Sir, if I may. We could use a man like him, out past the wells.', onLt),
      d.wait(0.7).then(() => toSgt(0, 0.8, 0.45)),
    ]);
    SGT.watch = P;
    toSgt(0.8, 0, 0.5).catch(() => {});
    await d.wait(0.25);
    await pass(d, 'Lieutenant', 'The cellar, or the wells. Choose.');
    off.lookY = 0;
    see(true);
    // His answer (owner, 2 Jan 2027, of the first way it was done, where he walked out of the guards' hands after three men already on their
    // way: "It looks almost comical"). He stands where he is, held, and looks past the lieutenant at the open gate, for the first time since he was brought out.
    // The lieutenant sees it, and it is on his word that the two let go.
    {
      const e = from(HELD, 2.25, 0.85),
        e2 = from(HELD, 2.1, 0.8),
        look = from(HELD, 0, upright ? 0.02 : 0.12),
        his = new T.Vector3(...wy3(LT[0], 1.68, LT[1])),
        gate = new T.Vector3(...wy3(0.3, 1.6, 12)),
        lens = upright ? 0.72 : 0.5;
      let to = his,
        over = false;
      const done = eyesOn(d, P, () => to);
      cam.shot(wy3(e[0], 1.56, e[1]), wy3(look[0], 1.42, look[1]), 0, { lens });
      cam.shot(wy3(e2[0], 1.56, e2[1]), wy3(look[0], 1.42, look[1]), 6, { lens });
      await d.wait(0.7);
      to = gate;
      await headTo(d, -1.1, 0, 0, 0.8);
      await d.wait(0.7);
      d.wait(0.9)
        .then(() => {
          const at = guards.map((g) => [g.pos.x, g.pos.z]);
          return d.tween(0.6, (u) => {
            if (over) return;
            const k = u * u * (3 - 2 * u);
            guards.forEach((g, i) => {
              g.stepK = 1;
              g.point = 0.72 * (1 - k);
              g.pos.x = at[i][0] + (at[i][0] - P.pos.x) * 0.3 * k;
              g.pos.z = at[i][1] + (at[i][1] - P.pos.z) * 0.3 * k;
            });
          });
        })
        .catch(() => {});
      await pass(d, 'Lieutenant', 'Put him on the roll.');
      over = true;
      done();
      P.lookY = P.lkY = 0; // (behind the cut: not turning back in the next shot)
      P.fixed = false;
      for (const g of guards) g.point = 0;
    }
    // The gate. From behind him, low: the white of the desert in the arch, and the sergeant before it with the two who go with him, who have
    // waited. As he comes up to them they turn, and the four of them go out.
    {
      const two = co.filter((e) => !pair.includes(e)),
        lad = G.extras.find((e) => e.voice === 'Lad');
      const wide = upright ? 0.82 : 1; // (how far apart they go: a man's width between each two)
      P.place(...wy(0.62 * wide, -0.4), 0);
      SGT.place(...wy(-0.5 * wide, 4.0), 0);
      HALE.place(...wy(1.75 * wide, 5.0), 0);
      BRANN.place(...wy(-1.65 * wide, 4.9), 0);
      for (const e of [SGT, HALE, BRANN]) {
        delete e.layer; // (he has his breath back)
        e.blend = 1;
        e.face = e.angleTo(P);
        e.watch = P;
      }
      // the rest of them stand back to either side of the way
      [
        [two[0], ...(upright ? [2.75, 5.6] : [4.2, 4.4])],
        [two[1], ...(upright ? [-2.5, 5.4] : [-3.5, 3.4])],
        [two[2], ...(upright ? [2.9, 7.2] : [4.3, 6.4])],
        [lad, ...(upright ? [-2.65, 7.0] : [-3.4, 5.4])],
        [guards[0], 3.5, 8.2],
        [guards[1], -3.4, 8.2],
      ].forEach(([e, x, z]) => {
        e.place(...wy(x, z), 0);
        e.face = e.angleTo(P);
        e.watch = P;
      });
      const eye = upright ? wy3(0.15, 1.5, -4.7) : wy3(0.2, 1.45, -4.0);
      cam.shot(eye, wy3(0.05, 1.55, 6), 0, { lens: upright ? 0.8 : 0.72 });
      cam.shot([eye[0], eye[1] - 0.05, eye[2] + 0.5], wy3(0.05, 1.6, 6), 7, { lens: upright ? 0.8 : 0.72 });
      // (Nobody knocks and nobody waves a sword: they have shouted all morning, and they watch him go without a word.)
      P.walk = { x: wy(0.5 * wide, 12)[0], z: wy(0.5 * wide, 12)[1], sp: 1.7 };
      await d.wait(1.5);
      // (the two behind first, and then the sergeant, beside him)
      HALE.go(...wy(1.4 * wide, 14), 1.7);
      BRANN.go(...wy(-1.35 * wide, 14), 1.7);
      await d.wait(0.35);
      SGT.go(...wy(-0.45 * wide, 15), 1.7);
      await d.wait(3.3);
      ui.fade(1, 0.3); // (on the last of them)
      await d.wait(1.3);
      P.walk = null;
    }
  },
});
