// The 'tents' chapter: the black tents, and the raid on them. Made again on 1 Jan 2027 (owner: "from that point through the night raid chapter it
// feels like AI slop"; and his own idea, the sergeant's whole troop "sneaking up and stabbing in the back, almost like assassins creed").
//   dusk     the corporal is already going; the sergeant falls in beside him with the cord he brought back, and counts it
//   camp     before light: the camp asleep, played quietly (actors/stealth.js). Everybody he takes is one fewer in the fight, and the troop
//            takes somebody of its own as he does. Seen, or the boy's rope cut and a child awake to see it: the fight, once, with their chief
//   morning  what it cost, laid in a row; and the old man, who does not explain it but asks him something
import * as T from 'three';
import { tally } from '../../actors/snare.js';
import { G } from '../../core/game.js';
import { SFX, stopMusic, playMusic, preloadMusic } from '../../core/audio.js';
import { PI, rnd, lerp, clamp, wrap } from '../../core/util.js';
import { ui } from '../../ui/hud.js';
import { cam } from '../../world/camera.js';
import { FRONT } from '../../world/front.js';
import { TFIRE, GFIRE, STAKE, RIM, SALT, mouth } from '../../world/tents.js';
import { PZ, C, P as pose } from '../../actors/anim.js';

import { ready } from '../../actors/char.js';
import { lookOf } from '../../actors/enemy.js';
import { Extra } from '../../actors/extra.js';
import { JI } from '../../actors/rig.js';
import { crouch, sling, sneaking, takeDown } from '../../actors/stealth.js';
import { CLAN, LOOKS, TYPES } from '../../actors/data.js';
import {
  stage,
  pass,
  turnTo,
  settled,
  fr,
  fr3,
  LF,
  LINE,
  SQ,
  SC,
  SEAT,
  GSEAT,
  BOY_SCALE,
  CPL,
  WREN,
  te,
  te3,
  makeBead,
  cordIn,
} from '../helpers.js';

const CHILD = 0.66; // (how large the child is drawn, a small child's body at that: `child` in actors/build.js)
const SGT = { ...TYPES.sergeant.look, fists: true },
  SSC = TYPES.sergeant.scale,
  // four of the picket, each with his own face, the same in every scene of it
  TROOP = [1, 4, 6, 7].map((i) => LF(i, LINE));
// Who was left standing when the camp woke, and how many of the clan were dead by then (a fight begun again after he falls in it has them as they
// were; picked from the list of chapters, it has two left of them), and how many were when it was over: as many lie in the row in the morning.
let stood = [2, 3],
  quiet = 6,
  cost = 0;
const ease = (u) => u * u * (3 - 2 * u);

stage('tents', {
  checkpoint: true,
  cards: true,
  async run(d) {
    const P = G.player,
      L = G.level,
      lvl = G.seenTents || 0, // (1: the rim over the camp; 2: the camp awake; 3: the morning)
      tall = innerWidth < innerHeight;
    const take = () => {
      P.controlEnabled = false;
      P.lock = null;
      P.calm = true;
      P.walk = null;
      G.cinematic = true;
      ui.cinematic(true);
      ui.objective('');
      ui.hint('');
      L.marker(null);
      ui.hideDialogue();
    };
    const give = (yaw) => {
      G.cinematic = false;
      ui.cinematic(false);
      P.calm = false;
      cam.behind(yaw);
      P.controlEnabled = true;
    };
    const eye = (c, h = 1.5) => [c.pos.x, L.height(c.pos.x, c.pos.z) + h * (c.scale || 1), c.pos.z];
    // somebody's head round to someone, eased (rule: an Extra's head turns are applied raw)
    const look = (e, to, dur = 0.5, p = 0) => {
      const y0 = e.lookY,
        p0 = e.lookP,
        y1 = to ? clamp(wrap(e.angleTo(to) - e.face), -0.9, 0.9) : 0;
      return d.tween(dur, (u) => {
        e.lookY = lerp(y0, y1, ease(u));
        e.lookP = lerp(p0, p, ease(u));
      });
    };
    // a pose laid over whatever an Extra does, `w()` of it
    const over = (e, o, w = () => 1) => {
      const own = Object.getPrototypeOf(e).layer;
      e.layer = function (c) {
        const k = w(),
          s = own ? own.call(this, c) : c;
        if (!k) return s;
        const q = this._ov || (this._ov = new Float32Array(c.length));
        q.set(s);
        for (const n in o) for (let i = 0; i < 3; i++) q[JI[n] * 3 + i] = lerp(q[JI[n] * 3 + i], o[n][i] || 0, k);
        return q;
      };
    };

    if (!lvl) {
      // ---- the well picket, that night. He has not sat down: he is on his way out through the stakes when the sergeant falls in beside him with
      // the cord in his hand. It is a tallyman's count. Twelve knots on it, and the end of it still bare.
      const OUT = [3.3, -31.2],
        IN = [2.5, -40.0],
        SIDE = 0.95,
        STOP = 3.9; // (how long they walk)
      ui.fade(1, 0);
      G.resetWorld({
        site: 'front',
        sky: 'night',
        look: 'corporal',
        player: [...fr(...IN), 0],
        corin: null,
        amb: 'fire',
      });
      L.front.light(true);
      G.carry = null;
      take();
      G.freezeAI = true;
      L.front.camp({ grave: true, night: true });
      preloadMusic('watch', 'granite');
      await d.chronicle('The black tents', ['<em>The well picket. Nightfall.</em>']);
      ui.chronClose(); // (a place and a time: it goes by itself)
      const stand = (l, x, z, face, scale, o = {}) => {
        const e = new Extra(l, ...fr(x, z), face, { scale });
        e.unbound = true;
        if (o.sits) e.play(C(0.1, [0, o.sits]), 0.01);
        e.live = { k: 0.45, seed: o.seed || x * 1.7 };
        return e;
      };
      // round the near fire, as it was that evening: Hale, and four of the picket with him; Brann on the log with his leg out straight, and Wren by him
      const FIRE = [6.4, -38.2],
        at = (x, z) => Math.atan2(FIRE[0] - x, FIRE[1] - z),
        LEG = pose({ thL: [-1.5, 0, 0.14], knL: [0.12], anL: [-0.1] }, SEAT(SC('brann'), 'lean'));
      const brann = stand(SQ('brann'), 5.55, -36.5, at(5.55, -36.5), SC('brann'), { sits: LEG }),
        wren = stand(WREN, 4.9, -36.2, at(4.9, -36.2), SC('wren'), { sits: GSEAT(SC('wren'), 'rest') }),
        hale = stand(SQ('hale'), 8.2, -37.3, at(8.2, -37.3), SC('hale'), { sits: GSEAT(SC('hale'), 'rest') }),
        four = [
          [7.9, -39.2, 'hug'],
          [6.9, -40.1, 'rest'],
          [5.2, -39.9, 'clasp'],
          [8.9, -38.3, 'hug'],
        ].map(([x, z, k], i) => stand(TROOP[i], x, z, at(x, z), 0.98, { sits: GSEAT(0.98, k), seed: 3 * i }));
      for (const e of [wren, brann, hale, ...four]) e.rig.wTip.parent.visible = false;
      const sgt = stand(SGT, IN[0] + SIDE + 0.3, IN[1] - 1.7, 0.08, SSC, { seed: 3.1 });
      sgt.rig.wTip.parent.visible = false;
      let up = 1; // (the hand with the cord in it, held up before him)
      over(sgt, { shR: [-0.55, 0, 0.1], elR: [-1.25], haR: [-0.2, -0.9, 0], neck: [0.16] }, () => up);
      sgt.animate(0, G.time);
      const K = cordIn(d, sgt, SGT, 'R', { at: 0.3 });
      sgt.arms = 0; // (he talks with his head: his hands have the cord)
      // 1. going: before them, and back as they come. Behind them the fire and the men round it, looking after him.
      G.beat = 'dusk';
      const dir = Math.atan2(OUT[0] - IN[0], OUT[1] - IN[1]);
      P.face = P.pface = dir;
      P.walk = { x: FRONT.x + OUT[0], z: FRONT.z + OUT[1], sp: 1.3 };
      P.rig.wTip.parent.visible = true;

      {
        const a = fr3(tall ? 2.9 : 2.3, 1.55, IN[1] + (tall ? 4.6 : 4.0)),
          b = fr3(tall ? 3.3 : 2.7, 1.55, IN[1] + STOP * 1.3 + (tall ? 4.3 : 3.5)),
          l = (z) => fr3(tall ? 3.3 : 3.4, 1.25, IN[1] + z);
        cam.hold(a, l(-0.6), { lens: tall ? 1.0 : 0.82 });
        cam.shot(b, l(STOP * 1.3 - 0.4), STOP + 0.6, { lens: tall ? 1.0 : 0.82, ease: 'linear' });
      }
      ui.fade(0, 1.2);
      // (beside him from his second stride on: he keeps the corporal's pace, not a mark of his own)
      let beside = true;
      const along = d.every(() => {
        if (!beside) return;
        const x = P.pos.x + Math.cos(dir) * SIDE,
          z = P.pos.z - Math.sin(dir) * SIDE;
        if (Math.hypot(sgt.pos.x - x, sgt.pos.z - z) > 0.25 || P.walk)
          sgt.go(x + Math.sin(dir) * 0.9, z + Math.cos(dir) * 0.9, sgt.pos.z < z - 0.35 ? 2.3 : 1.32);
      });
      await d.wait(0.7);
      P.lookY = 0.3;
      await pass(d, 'Sergeant', 'A tallyman ties these. A knot for every man he takes.');
      // 2. They have stopped. Close on his hand: the knots, one under another, and below the last of them a hand's length with nothing on it.
      beside = false;
      along();
      sgt.to = null;
      sgt.vel.set(0, 0, 0);
      P.walk = null;
      P.vel.set(0, 0, 0);
      P.lookY = 0.75;
      P.lookP = 0.2;
      G.beat = 'count';
      for (const e of [hale, brann, wren, ...four]) e.setVisible(false); // (none of them is in it, and a phone would draw them all the same)
      {
        sgt.root.updateMatrixWorld(true);
        const h = K.h.thing.getWorldPosition(new T.Vector3()),
          f = dir,
          n = [
            h.x + Math.sin(f) * 0.85 + Math.cos(f) * 0.22,
            h.y + 0.05,
            h.z + Math.cos(f) * 0.85 - Math.sin(f) * 0.22,
          ];
        cam.hold(n, [h.x, h.y - 0.1, h.z], { lens: tall ? 0.8 : 0.55, hand: 0.002 });
        cam.shot([n[0], n[1] - 0.22, n[2]], [h.x, h.y - 0.34, h.z], 4.6, { lens: tall ? 0.8 : 0.55, ease: 'smooth' });
      }
      await pass(d, 'Sergeant', 'Twelve. That was the drivers.');
      await pass(d, 'Sergeant', "...There's cord left.");
      P.lookP = 0;
      // 3. from among them at the fire: the two stopped over there in the dark, and he says it from where he is. They get up, all but one who can't
      G.beat = 'up';
      for (const e of [hale, brann, wren, ...four]) e.setVisible(!tall || ![hale, four[0], four[3]].includes(e)); // (those three are off the side of an upright phone)
      playMusic('watch', { cross: 3, fade: 3, over: true, vol: 0.4 }); // the picket's theme (the boy's brother's), quietly
      up = 0;
      sgt.faceTo = Math.atan2(FIRE[0] + FRONT.x - sgt.pos.x, FIRE[1] + FRONT.z - sgt.pos.z);
      sgt.face = sgt.faceTo - 0.9;
      P.lookY = 0;
      P.face = P.pface = P.angleTo({ pos: { x: FRONT.x + FIRE[0], z: FRONT.z + FIRE[1] } }) - 0.3;
      cam.hold(fr3(tall ? 6.6 : 6.3, 1.5, tall ? -42.2 : -41.5), fr3(tall ? 4.75 : 4.7, 0.95, -35.6), {
        lens: tall ? 0.84 : 0.68,
      });
      await d.wait(0.35);
      ui.say('Sergeant', 'On your feet. All of you.', 2.4, sgt);
      await d.wait(0.9);
      for (const [i, e] of [hale, ...four].entries())
        // (the one nearest the lens last: on his feet he is a third of the picture, and Brann is behind him)
        d.wait(e === four[2] ? 2.6 : i * 0.22 + 0.1).then(
          () => {
            e.stop(0.75);
            e.rig.wTip.parent.visible = true;
            e.faceTo = e.angleTo(sgt);
          },
          () => {},
        );
      await d.wait(0.55);
      // (Brann is half off the log; Wren's hand is on his shoulder, and he is down again)
      const HALF = pose(
        { pos: [0, -0.3, 0.1], hips: [0.2], spine: [0.5], thL: [-0.9, 0, 0.14], knL: [0.25], thR: [-1.0], knR: [1.15] },
        LEG,
      );
      wren.stop(0.6);
      wren.faceTo = wren.angleTo(brann);
      brann.play(C(1.9, [0, LEG], [0.6, HALF, 'o'], [1.0, HALF], [1.7, LEG]), 0.1);
      let hand = 0;
      over(wren, { shL: [-0.85, 0, 0.1], elL: [-0.35], spine: [0.3] }, () => hand);
      d.tween(0.5, (u) => {
        hand = ease(u);
      }).catch(() => {});
      await d.wait(2.0);
      ui.fade(1, 1.5);
      stopMusic(3);
      await d.wait(1.7);
      K.stop();
      P.lookP = P.lookY = 0;
      ui.hideDialogue();
      await d.chronicle('The mouth of the wash', ['<em>Before light.</em>']);
      ui.chronClose(); // (a place and a time: it goes by itself)
    }

    const [sx, sz] = STAKE,
      [gx, gz] = GFIRE,
      [fx, fz] = TFIRE;
    if (lvl < 3) await night();
    await morning();

    async function night() {
      G.seenTents = Math.max(1, lvl);
      ui.fade(1, 0);
      G.resetWorld({
        site: 'tents',
        look: 'corporal',
        player: [...te(RIM[0] - 0.5, RIM[1] - 1.3), 0],
        corin: null,
        amb: 'wind',
      });
      L.setDawn(0);
      take();
      G.freezeAI = true;
      G.maxAtk = 2;
      G.snareMax = 1;
      preloadMusic('granite');
      // (those who come out of the tents: there is no black between here and the end of the fight)
      ready(LOOKS.clanchild, LOOKS.clanchief, ...['bulwark', 'skirmisher', 'raider'].map((k) => lookOf(k)));
      // the sky greys as it goes on (the light stands where it is: only its colour and the stars change)
      let dawn = 0,
        dawnTo = 0,
        dawnT = 0;
      d.every((dt) => {
        if (dawn >= dawnTo) return;
        dawn = Math.min(dawnTo, dawn + dt * 0.012);
        if (G.time - dawnT > 0.3 || dawn === dawnTo) {
          dawnT = G.time;
          L.setDawn(dawn);
        }
      });
      // The troop: the sergeant, Hale, and four of the picket. On the rim beside him; then out of sight, each by the man he has come for.
      const enlist = (name, l, scale, slot, x, z) => {
        const a = G.enlist({ soldier: true, name, look: l, scale, slot, at: [...te(RIM[0] + x, RIM[1] + z), 0] });
        a.setMode('cine');
        a.guard = 0;
        a.vel.set(0, 0, 0);
        return a;
      };
      const sgt = enlist('SERGEANT', SGT, SSC, [2.0, -0.2], 0.9, -1.1),
        hale = enlist('HALE', SQ('hale'), SC('hale'), [3.4, 1.8], -1.7, -2.6),
        four = TROOP.map((l, i) =>
          enlist(
            '',
            l,
            0.98,
            [
              [-3.0, 2.4],
              [-1.6, 3.8],
              [4.8, 3.6],
              [1.2, 5.0],
            ][i],
            [2.3, -2.9, 3.4, 0.6][i],
            [-2.0, -1.5, -3.2, -3.4][i],
          ),
        ),
        troop = [sgt, hale, ...four];
      sgt.hp = sgt.maxHp = 170;
      const DOWN = pose({ spine: [0.42], neck: [-0.38] }, PZ.kneelBy); // (low on the rim, looking down over it)
      for (const a of troop) a.play(C(0.1, [0, DOWN]), 0.01);

      // the boy at the stake: sat against it, knees up, his hands behind him round it
      const sl = Math.hypot(gx - sx, gz - sz),
        su = [(gx - sx) / sl, (gz - sz) / sl];
      const corin = new Extra(
        { ...LOOKS.lad, shield: undefined },
        ...te(sx + su[0] * 0.3, sz + su[1] * 0.3),
        Math.atan2(su[0], su[1]),
        { scale: BOY_SCALE },
      );
      corin.unbound = true;
      corin.mood = 0.75;
      corin.rig.wTip.parent.visible = false; // (they took his sword off him)
      const BOUND = pose(
        { shL: [0.55, 0, -0.18], elL: [-0.75], shR: [0.55, 0, 0.18], elR: [-0.75], neck: [0.3] },
        GSEAT(BOY_SCALE, 'rest'),
      );
      corin.play(C(0.1, [0, BOUND]), 0.01);
      corin.live = { k: 0.6, seed: 5.5 };

      // ---- who is awake, and who is not. `kind`: what he is when he fights.
      const man = (kind, x, z, face, o = {}) => {
        const ty = TYPES[kind],
          e = new Extra(ty.look, ...te(x, z), face, { scale: ty.scale });
        e.unbound = true;
        e.foe = kind;
        e.radius = 0.3;
        if (o.seat) {
          const s = pose({ neck: [o.asleep ? 0.6 : 0.22], spine: [o.asleep ? 0.32 : 0.2] }, GSEAT(ty.scale, o.seat));
          e.play(C(0.1, [0, s]), 0.01);
        }
        e.live = { k: 0.5, seed: x * 2.3 + z };
        if (o.doze) e.work = { kind: 'doze', t0: G.time - x * 3 };
        return { c: e, sees: o.sees ?? 7, asleep: !!(o.asleep || o.doze), seat: !!o.seat };
      };
      const to = (x, z, a, b) => Math.atan2(a - x, b - z);
      const BEAT = [
        [-4.6, 6.6],
        [-7.3, 0.9],
      ];
      const SENT = [gx + 1.0, gz - 0.9];
      const guard = man('raider', 1.5, -10.4, to(1.5, -10.4, gx, gz)), // where the gully comes out, his back to it
        rock = man('skirmisher', -4.1, -4.6, to(-4.1, -4.6, -9.4, -2.6)), // by the rock, looking over the oxen
        walker = man('raider', ...BEAT[0], PI, { sees: 6 }),
        sitter = man('bulwark', -1.5, 6.9, to(-1.5, 6.9, fx, fz), { seat: 'rest', sees: 6 }), // awake at the clan's fire, looking into it
        keeper = man('tallyman', ...SENT, to(...SENT, sx, sz), { seat: 'rest', asleep: true }), // the boy's, and it is his rope
        // and the three the troop has come for, unless he gets to one of them himself
        east = man('raider', 6.6, -7.6, to(6.6, -7.6, 3, 2), { doze: true }),
        ox = man('skirmisher', -8.6, 2.2, to(-8.6, 2.2, -4, 6), { seat: 'hug', asleep: true }),
        far = man('raider', 2.3, 9.9, to(2.3, 9.9, fx, fz), { seat: 'hug', asleep: true });
      tally(keeper.c);
      const marks = [guard, rock, walker, sitter, keeper, east, ox, far],
        // who takes whom, and which way he is pulled out of the light (from the man, a way to go)
        theirs = [
          { m: east, who: sgt, way: 0.9 },
          { m: ox, who: four[0], way: 0.6 },
          { m: far, who: hale, way: 0.5 },
        ];
      let leg = 1,
        restT = 0;
      walker.c.go(...te(...BEAT[1]), 0.85);
      const walks = d.every(() => {
        const e = walker.c;
        if (walker.down || walker.sus > 0.2) {
          if (!walker.down && e.to) e.to = null; // (he has stopped, and is looking)
          return;
        }
        if (e.to) return;
        if (!restT) {
          restT = G.time + 2.6;
          return;
        }
        if (G.time > restT) {
          restT = 0;
          leg = 1 - leg;
          e.go(...te(...BEAT[leg]), 0.85);
        }
      });

      let S = null,
        loosed = false;
      if (lvl < 2) {
        P.state = 'cine';
        P.play(C(0.1, [0, DOWN]), 0.01);
        // 1. over them on the rim, down into the bowl: the drag of a boy's heels going down it, the fires, the tents, the stake
        G.beat = 'rim';
        sling(P.rig, true); // (behind the cut: `sneaking` would do it in view)
        cam.hold(te3(RIM[0] - 0.9, 2.3, RIM[1] - 4.4), te3(4.0, 0.2, 2.0), { lens: tall ? 0.95 : 0.8 });
        ui.fade(0, 1.8);
        SFX.amb('wind', 0.3, 2);
        await d.wait(lvl ? 1.4 : 3.2);
        if (!lvl) {
          // 2. long, from beside the sergeant: the boy at the stake, and the one asleep at the fire by him
          G.beat = 'stake';
          cam.hold(te3(RIM[0] - 1.9, 1.6, RIM[1] - 0.2), te3(sx + (tall ? 0.3 : 0.2), 0.75, sz + (tall ? 0.6 : 0.4)), {
            lens: tall ? 0.36 : 0.3,
            hand: 0.003,
          });
          await d.wait(2.8);
          // 3. and they go: the sergeant to one side, the rest to the other, low, and the dark has them
          G.beat = 'go';
          cam.hold(te3(RIM[0] + 0.3, 1.15, RIM[1] + 2.0), te3(RIM[0] + 0.2, 1.0, RIM[1] - 2.0), {
            lens: tall ? 1.05 : 0.85,
          });
          await pass(d, 'Sergeant', 'No noise. Go.');
        }
        for (const [i, a] of troop.entries()) {
          const s = i % 2 ? -1 : 1;
          a.stop(0.35);
          a.layer = function (c) {
            const o = this._cr || (this._cr = new Float32Array(c.length));
            o.set(c);
            return crouch(o, 1.15);
          };
          d.wait(i * 0.12)
            .then(() => turnTo(d, a, s * 1.1, 0.35))
            .then(
              () => {
                a.gait = 2.4;
                a.vel.set(Math.sin(a.face) * 2.4, 0, Math.cos(a.face) * 2.4);
              },
              () => {},
            );
        }
        await d.wait(lvl ? 1.15 : 1.5);
        for (const a of troop) {
          a.vel.set(0, 0, 0);
          a.gait = 1;
          a.setVisible(false);
          a.unbound = true;
          a.place(...te(0, 60), 0);
        }
        P.stop(0.3);
        P.state = 'loco';
        // ---- down into it, and everything is played. Nobody in the camp is an enemy yet.
        G.beat = 'quiet';
        const fell = d.every((dt) => {
          for (const t of theirs) t.run?.(dt);
        });
        let took = 0;
        // one of the troop's own, as the corporal has his: whoever of them is best seen from here, and not under his feet
        const second = () => {
          let best = null,
            bs = -9;
          const fw = new T.Vector3();
          G.camera.getWorldDirection(fw);
          for (const t of theirs) {
            if (t.run || t.m.down) continue;
            const dx = t.m.c.pos.x - G.camera.position.x,
              dz = t.m.c.pos.z - G.camera.position.z,
              l = Math.hypot(dx, dz) || 1,
              s = (dx * fw.x + dz * fw.z) / l - l * 0.02 - (P.dist(t.m.c) < 3 ? 2 : 0);
            if (s > bs) {
              bs = s;
              best = t;
            }
          }
          if (!best) return;
          const { m, who } = best,
            f = m.c.face;
          m.down = true;
          m.theirs = true;
          delete who.layer; // (the low walk he left the rim in)
          who.setVisible(true);
          who.stop(0.01);
          who.place(m.c.pos.x - Math.sin(f) * 0.95, m.c.pos.z - Math.cos(f) * 0.95, f);
          who.animate(0, G.time);
          const go = takeDown(who, m.c, m.seat);
          let t = 0;
          best.run = (dt) => {
            if (!dt) return;
            t += dt;
            if (go(dt)) return;
            // and drawn off backward out of the light, and left there; and whoever did it is down beside him, looking on into the camp
            if (t < 1.35 + 1.9 && t > 1.35) {
              if (!best.lug) {
                best.lug = true;
                who.play(C(0.3, [0.3, PZ.lug]), 0.25);
              }
              const v = best.way * dt * ease(clamp((t - 1.35) / 0.4, 0, 1));
              for (const c of [who, m.c]) {
                c.pos.x -= Math.sin(f) * v;
                c.pos.z -= Math.cos(f) * v;
              }
            } else if (t >= 3.25 && !best.still) {
              best.still = true;
              who.play(C(0.6, [0.6, DOWN]), 0.4);
            }
          };
        };
        let near = false;
        S = G.sneak = sneaking(
          [
            ...marks,
            {
              c: corin,
              does: () => {
                near = true;
              },
              when: () => keeper.down,
              seat: true,
              word: 'CUT HIM LOOSE',
            },
          ],
          {
            screens: [[...te(...SALT), 1.1]],
            down: () => {
              took++;
              if (took === 1) ui.hint('');
              if (took <= 3) d.wait(0.3).then(second, () => {});
            },
          },
        );
        give();
        ui.objective('Get to the boy. Wake nobody');
        ui.hint("{l} behind a man who hasn't seen you");
        L.goal(...te(sx, sz));
        // the corporal's own light step: nothing to run to, and the wind over it
        await d.until(() => near || S.seen);
        await d.until(() => !S.busy);
        loosed = near;
        quiet = marks.filter((m) => m.down).length;
        stood = marks.flatMap((m, i) => (m.down ? [] : [i]));
        fell();
        const who = S.seen;
        take();
        G.sneak = null;
        walks();
        walker.c.to = null;
        dawnTo = 0.3;
        if (loosed) await cut();
        else await alarm(who);
      } else {
        walks();
        walker.c.to = null;
        for (const [i, m] of marks.entries()) m.down = !stood.includes(i);
        ui.fade(0, 1.0);
      }
      G.seenTents = 2;
      await fight();

      // the boy loose: from before him, low. Behind him the corporal, on a knee, and the rope goes; the boy's hands come round to the front of him,
      // and he looks up; and then past him, at the tents. Somebody is standing there.
      async function cut() {
        G.beat = 'loose';
        SFX.amb('wind', 0.16, 1.5);
        const f = corin.face,
          by = (l, h, a) => {
            const x = corin.pos.x + Math.cos(f) * l + Math.sin(f) * a,
              z = corin.pos.z - Math.sin(f) * l + Math.cos(f) * a;
            return [x, L.height(x, z) + h, z];
          };
        const [px, , pz] = by(-0.42, 0, -0.82);
        P.state = 'cine';
        P.noLayer = true;
        P.place(px, pz, Math.atan2(corin.pos.x - px, corin.pos.z - pz));
        P.play(C(0.1, [0, PZ.tl1]), 0.001);
        cam.hold(by(tall ? 0.5 : 0.95, 0.85, tall ? 1.9 : 1.55), by(tall ? -0.05 : -0.1, 0.72, -0.2), {
          lens: tall ? 0.85 : 0.72,
        });
        await d.wait(0.55);
        SFX.hush(0.6);
        P.play(C(0.5, [0, PZ.tl1], [0.22, PZ.tl2, 'i'], [0.5, PZ.tl2]), 0.01);
        await d.wait(0.35);
        corin.play(C(0.7, [0.25, BOUND], [0.7, pose({ neck: [-0.1, -0.7, 0] }, GSEAT(BOY_SCALE, 'clasp')), 'o']), 0.1);
        await d.wait(1.25);
        // (his head comes round)
        corin.play(C(0.5, [0.5, pose({ neck: [-0.05, 0.75, 0], spine: [0.1] }, GSEAT(BOY_SCALE, 'clasp'))]), 0.3);
        await d.wait(0.75);
        // the child of the clan, out of the tent in the night, with the fire behind: looking straight at them
        G.beat = 'child';
        const CH = [5.0, 7.4],
          child = (night.child = new Extra(LOOKS.clanchild, ...te(...CH), to(...CH, sx, sz), { scale: CHILD }));
        child.unbound = true;
        child.voice = 'Child';
        child.live = { k: 0.5, seed: 9.2 };
        cam.hold(te3(sx - 0.8, 1.05, sz - 1.0), te3(CH[0] + 0.05, 0.62, CH[1]), {
          lens: tall ? 0.5 : 0.4,
          hand: 0.003,
        });
        await d.wait(1.7);
        ui.say('Child', '...Da?', 1.5, child);
        await d.wait(1.9);
        playMusic('granite', { cross: 0.2, fade: 0.3 });
        SFX.tele();
        ui.say('Child', 'DA!', 1.2, child);
        await d.wait(0.9);
      }

      // or he was seen: the one who saw him, close; an arm out at him, and he shouts
      async function alarm(m) {
        G.beat = 'alarm';
        const e = m.c;
        e.to = null;
        e.voice = 'Raider';
        e.vel.set(0, 0, 0);
        e.live = e.work = null;
        if (m.seat) look(e, P, 0.25, -0.1).catch(() => {});
        else {
          e.lookY = 0;
          e.watch = P;
          e.faceTo = null;
          d.tween(0.3, (u) => {
            e.point = u;
          }).catch(() => {});
        }
        const f = e.angleTo(P) + (tall ? 0.35 : 0.6),
          r = tall ? 2.9 : 2.5,
          x = e.pos.x + Math.sin(f) * r,
          z = e.pos.z + Math.cos(f) * r;
        cam.hold([x, L.height(x, z) + 1.15, z], eye(e, m.seat ? 0.95 : 1.4), { lens: tall ? 1.0 : 0.75, hand: 0.004 });
        playMusic('granite', { cross: 0.2, fade: 0.4 });
        SFX.amb('wind', 0.12, 2);
        SFX.tele();
        ui.say('Raider', 'The Watch! Up! UP!', 1.3, e);
        await d.wait(1.3);
      }

      // ---- the fight, and there is one. Whoever was left standing, and three out of the tents; the troop has those. And the child's father, who
      // leads them: he comes for the corporal, and nobody else is to have him.
      async function fight() {
        G.beat = 'wake';
        L.tents.asleep(false);
        sling(P.rig, false);
        for (const t of theirs) t.run = null;
        let lost = 0;
        P.stop(0.01);
        P.noLayer = false;
        P.state = 'loco';
        // (behind the cut: everyone where he will be. The three the troop came for are dead, if they were not before)
        for (const [i, m] of marks.entries()) {
          const e = m.c;
          if (m.down) {
            if (lvl === 2) {
              e.setVisible(false);
              e.place(...te(0, 60), 0);
            }
            continue;
          }
          e.setVisible(false);
          if (i >= 5) lost++;
          else {
            const n = G.spawn(e.foe, e.pos.x, e.pos.z);
            n.face = n.angleTo(P);
          }
          e.place(...te(0, 60), 0);
        }
        for (const n of G.enemies) n.killT = null;
        if (loosed || lvl === 2) P.place(...te(sx - 1.1, sz + 0.9), to(sx - 1.1, sz + 0.9, 3.6, 7.0));
        const AT = [
          [3.6, -4.8],
          [3.4, 11.2],
          [-4.6, 7.2],
          [1.2, 0.6],
        ];
        for (const [i, a] of [sgt, hale, four[0], four[1]].entries()) {
          delete a.layer;
          a.setVisible(true);
          a.unbound = false;
          a.stop(0.01);
          a.place(...te(...AT[i]), to(...AT[i], fx, fz));
          a.setMode('battle');
          a.guard = 1;
        }
        corin.stop(0.01);
        corin.live = null;
        corin.place(...te(SALT[0] + 1.6, SALT[1] - 0.6), PI);
        corin.sneak = 1;
        corin.watch = P; // (down behind the salt, out of it)
        const out = (i, kind, k = 1, o = {}) => {
          const [x, z, f] = mouth(i, rnd(0.9, 1.5)),
            e = G.spawn(kind, ...te(x + rnd(-0.5, 0.5) * k, z + rnd(-0.3, 0.3)), o);
          e.face = f;
          return e;
        };
        out(0, 'raider');
        out(2, 'bulwark');
        out(1, 'skirmisher', 2);
        const chief = out(3, 'clanchief', 0, { spare: true });
        chief.duel = true;
        chief.mineT = Infinity; // (and he picks nobody else)
        G.boss = chief;
        const child = night.child;
        if (child) child.go(...te(...mouth(3, 0.9).slice(0, 2)), 2.2);
        give(loosed || lvl === 2 ? P.face + PI : undefined);
        G.freezeAI = false;
        G.maxAtk = 3;
        ui.objective('Put the chief down');
        let n = 0;
        const counted = new Set();
        const tolls = d.every(() => {
          for (const e of G.enemies)
            if (e.dead && !counted.has(e)) {
              counted.add(e);
              n++;
            }
        });
        d.wait(1.0).then(
          () => ui.say('Sergeant', 'We have the rest! He wants you!', 2.4),
          () => {},
        );
        await d.until(() => chief.hp <= 1 || chief.dead);
        dawnTo = 0.5;
        tolls();
        cost = quiet + lost + n;
        await settled(d, 0.5);
        take();
        G.freezeAI = true;
        G.boss = null;
        stopMusic(2.5);
        SFX.amb('wind', 0.3, 2);

        // ---- it stops. The chief on his knees, the corporal's point at his neck; and the child walks in between. Nobody speaks. The sword goes down.
        G.beat = 'yield';
        const CH = [3.4, 4.8],
          ME = [3.1, 2.75];
        for (const e of [...G.enemies]) {
          if (e === chief) continue;
          e.setVisible(false);
          e.hold = true;
          e.place(...te(0, 60), 0);
          e.unbound = true;
        } // (they ran, when he went down)
        chief.place(...te(...CH), to(...CH, ...ME));
        chief.hold = true;
        chief.unbound = true;
        chief.open = false;
        chief.vel.set(0, 0, 0);
        chief.trailOn = false;
        chief.yoff = 0;
        chief.stagDur = 1e9;
        chief.set('stagger');
        chief.hurtAmt = 0.3;
        chief.play(
          C(0.1, [0, pose({ spine: [0.3], chest: [0.1], neck: [-0.28], shR: [0.1, 0, -0.3] }, PZ.kneelBy)]),
          0.01,
        );
        chief.rig.wTip.parent.visible = false;
        const POINT = pose({ shR: [-0.95, 0, 0.1], elR: [-0.35], haR: [1.42, 0, 0], neck: [0.22] }, PZ.guard),
          LOW = pose({ shR: [-0.1, 0, -0.12], elR: [-0.2], haR: [0.75], neck: [0.36] });
        P.place(...te(...ME), to(...ME, ...CH));
        P.vel.set(0, 0, 0);
        P.state = 'cine';
        P.noLayer = true;
        P.play(C(0.1, [0, POINT]), 0.01);
        [
          [0.6, 0.8],
          [6.3, 1.6],
          [-1.6, 3.2],
          [7.2, 3.6],
        ].forEach((m, i) => {
          const a = [sgt, hale, four[0], four[1]][i];
          a.setMode('cine');
          a.place(...te(...m), to(...m, ...CH));
          a.vel.set(0, 0, 0);
          a.stop(0.01);
          a.guard = 0;
        });
        corin.sneak = 0;
        const c2 = child || new Extra(LOOKS.clanchild, ...te(...mouth(3, 1).slice(0, 2)), 0, { scale: CHILD }),
          IN = [(CH[0] + ME[0]) / 2 + 0.05, CH[1] - 0.72];
        c2.unbound = true;
        c2.live = { k: 0.7, seed: 9.2 };
        c2.place(...te(CH[0] + 2.7, CH[1] + 1.5), 0);
        // past the corporal's sword arm, low: the chief's face over the point of it
        cam.hold(
          te3(ME[0] - (tall ? 1.95 : 1.35), 1.42, ME[1] - (tall ? 1.5 : 1.35)),
          te3(CH[0] + (tall ? 0.15 : -0.2), 0.95, CH[1]),
          { lens: tall ? 0.95 : 0.8 },
        );
        await d.wait(1.0);
        c2.go(...te(...IN), 1.9, to(...IN, ...ME));
        {
          const t0 = G.time;
          await d.until(() => !c2.to || G.time - t0 > 4);
        }
        c2.to = null;
        c2.vel.set(0, 0, 0);
        c2.watch = P;
        await d.wait(1.1);
        // from behind the chief's shoulder, up past the child's head at him; and his arm goes down
        cam.hold(
          te3(CH[0] + (tall ? 0.7 : 0.95), tall ? 1.5 : 0.85, CH[1] + (tall ? 1.35 : 0.95)),
          te3(ME[0] + (tall ? -0.1 : 0.15), tall ? 1.05 : 1.25, ME[1]),
          { lens: tall ? 1.05 : 0.9 },
        );
        await d.wait(0.9);
        P.play(C(1.3, [0, POINT], [1.3, LOW, 'io']), 0.01);
        await d.wait(2.3);
        ui.fade(1, 1.6);
        await d.wait(1.9);
        P.noLayer = false;
        P.state = 'loco';
      }
    }

    // ---- first light. What it cost, laid in a row between the fire and the gully, under their own blankets.
    async function morning() {
      G.seenTents = 3;
      const many = clamp(cost || 8, 4, 12);
      ui.fade(1, 0);
      const PG = [fx + 0.3, fz - 2.2],
        GAP = 0.94,
        ROW = [lerp(-0.6, -3.0, (many - 4) / 8), 4.1];
      G.resetWorld({
        site: 'tents',
        look: 'corporal',
        player: [...te(3.6, 1.2), 0],
        corin: null,
        amb: 'wind',
      });
      L.setDawn(1);
      L.tents.asleep(false); // (they are up)
      take();
      G.freezeAI = true;
      ui.letterbox?.(false);
      G.prop(
        L.tents.row(
          Array.from({ length: many }, (_, i) => [
            ROW[0] + i * GAP,
            ROW[1] + 0.07 * Math.sin(i * 2.4),
            PI / 2 + 0.05 * Math.sin(i * 1.9),
          ]),
        ),
      );
      const LAST = ROW[0] + (many - 1) * GAP;
      const put = (l, x, z, face, scale, seed, seat) => {
        const e = new Extra(l, ...te(x, z), face, { scale });
        e.unbound = true;
        e.live = { k: 0.55, seed };
        if (seat) e.play(C(0.1, [0, seat]), 0.01);
        return e;
      };
      const at = (x, z, a, b) => Math.atan2(a - x, b - z);
      const sheath = (e) => {
        e.rig.wTip.parent.visible = false;
        return e;
      };
      const ELD = [fx + 1.8, fz + 1.6],
        SG = [fx - 1.7, fz - 1.6];
      const sgt = sheath(put(SGT, ...SG, at(...SG, ...ELD), SSC, 3.1)),
        hale = put(SQ('hale'), 8.4, 0.9, at(8.4, 0.9, 2, 4), SC('hale'), 1.3),
        corin = put({ ...LOOKS.lad, shield: undefined }, 7.3, 0.9, -1.4, BOY_SCALE, 5.5),
        // the women of the clan by their own, and him who led them
        kin = [
          [CLAN[0], ROW[0] + 0.1, ROW[1] - 1.45, 0.92, 1.1],
          [CLAN[1], LAST - GAP * 0.8, ROW[1] - 1.45, 0.92, 4.3],
        ].map(([l, x, z, s, k]) => put(l, x, z, 0, s, k, GSEAT(s, 'clasp', 0.22))),
        SIZE = TYPES.clanchief.scale;
      sheath(
        put(
          LOOKS.clanchief,
          LAST + 1.15,
          ROW[1] + 0.2,
          -PI / 2,
          SIZE,
          7.7,
          pose({ neck: [0.55], spine: [0.34] }, GSEAT(SIZE, 'rest')),
        ),
      );
      for (const e of kin) over(e, { neck: [0.5] });
      // the old man at his fire, with the child by him
      // (the child at his left hand)
      const ELF = at(...ELD, fx, fz),
        elder = put(
          LOOKS.elder,
          ...ELD,
          at(...ELD, fx, fz),
          0.96,
          4.4,
          pose({ shL: [-0.82, 0, -0.32], shR: [-0.82, 0, 0.32] }, GSEAT(0.96, 'clasp', 0.22)),
        ),
        child = put(
          LOOKS.clanchild,
          ELD[0] + Math.cos(ELF) * 0.58 + Math.sin(ELF) * 0.1,
          ELD[1] - Math.sin(ELF) * 0.58 + Math.cos(ELF) * 0.1,
          ELF - 0.1,
          CHILD,
          9.2,
          GSEAT(CHILD, 'hug'),
        );
      const POST = [
          [-6.6, 12.9],
          [-2.0, 14.2],
          [0.3, 15.2],
          [1.9, 13.6],
        ],
        four = TROOP.map((l, i) => put(l, 0, 60, 0, 0.98, i * 2.7));
      for (const e of four) e.setVisible(false);
      P.face = P.pface = -0.5;
      // 1. from beyond the row, low: the dead near, a woman at their feet; the boy comes to the corporal, with his sword back in his hand, and goes by
      // him, and stops, and looks at them. He does not look at the corporal.
      G.beat = 'dead';
      corin.mood = 0.65;
      const STOOD = [ROW[0] + 1.75, ROW[1] - 1.75];
      P.place(...te(ROW[0] + 3.1, ROW[1] - 3.4), at(ROW[0] + 3.1, ROW[1] - 3.4, ROW[0] + 2.6, ROW[1]));
      corin.place(...te(ROW[0] + 6.0, ROW[1] - 1.9), -PI / 2);
      cam.hold(
        te3(ROW[0] + (tall ? 0.9 : 0.5), 1.75, ROW[1] + (tall ? 3.0 : 2.7)),
        te3(ROW[0] + (tall ? 2.1 : 2.4), 0.5, ROW[1] - 1.5),
        { lens: tall ? 0.9 : 0.72 },
      );
      SFX.amb('wind', 0.34, 2);
      corin.go(...te(...STOOD), 1.25, at(...STOOD, ROW[0] + 1.6, ROW[1]));
      ui.fade(0, 2.2);
      await d.wait(3.0);
      look(corin, null, 0.9, 0.62).catch(() => {});
      {
        const t0 = G.time;
        await d.until(() => !corin.to || G.time - t0 > 5);
      }
      P.lookY = clamp(wrap(P.angleTo(corin) - P.face), -0.9, 0.9);
      await d.wait(1.6);
      P.lookY = 0;
      P.lookP = 0.3;
      await d.wait(2.2);
      P.lookP = 0;

      // 2. The old man, across his fire; and from behind him, the two of them, and past them the row.
      G.beat = 'elder';
      P.place(...te(...PG), at(...PG, ...ELD));
      const onElder = () =>
        cam.hold(
          te3(fx + (tall ? 0.9 : 0.1), 1.0, fz - (tall ? 1.6 : 2.0)),
          te3(ELD[0] + Math.cos(ELF) * 0.26, tall ? 0.62 : 0.5, ELD[1] - Math.sin(ELF) * 0.26),
          { lens: tall ? 0.62 : 0.46 },
        ); // (across the fire, its flame low at the frame's edge)
      const onThem = () =>
        cam.hold(
          te3(ELD[0] + (tall ? 1.3 : 1.5), 1.3, ELD[1] + (tall ? 1.3 : 1.2)),
          te3((SG[0] + PG[0]) / 2 + (tall ? 0.3 : 0.45), tall ? 1.1 : 0.98, (SG[1] + PG[1]) / 2),
          { lens: tall ? 1.0 : 0.72 },
        ); // (past his shoulder)
      onThem();
      await d.wait(0.5);
      await d.talk([['Sergeant', 'Twelve drivers. Where did you take them?']]);
      onElder();
      elder.lookP = -0.1;
      await d.talk([
        ['Elder', 'The pale ones come down every moon, and they count. Strangers, or our own.'],
        ['Elder', 'The men who went out and found them strangers are lying there.', onThem],
      ]);
      onElder();
      // (his hand goes to the child)
      let hand = 0;
      over(elder, { shL: [-0.45, 0, 0.62], elL: [-0.75] }, () => hand);
      d.tween(1.0, (u) => {
        hand = ease(u);
      }).catch(() => {});
      await look(elder, child, 0.7, 0.1);
      await d.wait(0.3);
      await d.talk([['Elder', 'So tell me. Which of these do I give them?']]);
      onThem();
      P.lookP = 0.22;
      await d.wait(2.6);
      await d.talk([[CPL, '...None of them.']]);
      P.lookP = 0;
      onElder();
      await look(elder, P, 0.6, -0.1);
      await d.wait(0.5);
      await d.talk([['Elder', 'North. Two days. Where the sand has gone to glass.']]);
      await d.wait(0.7);

      // 3. So nobody will: four of the picket stay. Past the sergeant, at them, between the tents; and they turn round.
      G.beat = 'guard';
      four.forEach((e, i) => {
        e.setVisible(true);
        e.place(...te([-4.4, -3.3, -2.0, -0.9][i], [12.7, 13.3, 13.2, 12.6][i]), PI);
      });
      sgt.place(...te(tall ? -1.3 : -2.4, 10.7), 0);
      cam.hold(te3(tall ? -2.3 : -3.3, 1.7, tall ? 8.0 : 8.8), te3(tall ? -2.7 : -2.6, 1.25, 13.0), {
        lens: tall ? 1.0 : 0.85,
      });
      await pass(d, 'Sergeant', 'You four stay. Nobody walks north from here.');
      four.forEach((e, i) => e.go(...te(...POST[i]), 1.5, [-0.4, 0, 0.1, 0.4][i]));
      await d.wait(2.4);

      // 4. Down the gully, in the grey: Brann on his own two feet, more or less, and Wren. She has the piece of the blade she took up at the caravan.
      G.beat = 'glass';
      const ME = [1.3, 1.5],
        WR = [1.15, -0.35];
      P.place(...te(...ME), PI);
      hale.place(...te(6.4, 5.9), -1.2);
      corin.place(...te(...STOOD), 0);
      sgt.place(...te(-3.2, 9.4), 0.1);
      const wren = sheath(put(WREN, 1.1, -5.4, 0, SC('wren'), 3.4)),
        brann = put(SQ('brann'), 2.5, -6.6, 0, SC('brann'), 4.1);
      let lame = 1;
      {
        const own = Object.getPrototypeOf(brann).layer;
        brann.layer = function (c) {
          const s = own.call(this, c),
            o = this._lm || (this._lm = new Float32Array(c.length));
          o.set(s);
          o[JI.thL * 3] = lerp(o[JI.thL * 3], o[JI.thL * 3] * 0.35 + 0.1, lame);
          o[JI.knL * 3] = lerp(o[JI.knL * 3], o[JI.knL * 3] * 0.3, lame);
          o[JI.spine * 3] += 0.12 * lame;
          return o;
        };
      }
      const piece = makeBead({ dull: 1 }); // (dull: it doesn't shine as the corporal's shard does)
      piece.scale.setScalar(3.0);
      piece.position.set(0, -0.05, 0.05);
      piece.rotation.set(1.57, 0, 0.5);
      wren.rig.J.haR.add(piece); // a hand's length of a Veiled's blade, dark
      let show = 0;
      over(wren, { shR: [-0.5, 0, 0.22], elR: [-1.5] }, () => show);
      wren.go(...te(...WR), 1.35, 0);
      brann.go(...te(...(tall ? [1.9, -2.4] : [2.7, -1.5])), 0.95, -0.3);
      cam.hold(te3(ME[0] + (tall ? 0.7 : 1.15), 1.75, ME[1] + (tall ? 2.1 : 1.75)), te3(tall ? 1.3 : 0.9, 1.0, -5.0), {
        lens: tall ? 1.0 : 0.8,
      });
      {
        const t0 = G.time;
        await d.until(() => !wren.to || G.time - t0 > 6);
      }
      wren.to = null;
      wren.vel.set(0, 0, 0);
      await d.tween(0.6, (u) => {
        show = ease(u);
      });
      {
        // her glove and the piece, close: dull, and the grey on one edge of it
        wren.root.updateMatrixWorld(true);
        const h = piece.getWorldPosition(new T.Vector3()),
          f = wren.face;
        cam.hold(
          [h.x + Math.sin(f) * 0.5 + Math.cos(f) * 0.3, h.y + 0.22, h.z + Math.cos(f) * 0.5 - Math.sin(f) * 0.3],
          [h.x, h.y, h.z],
          { lens: tall ? 0.8 : 0.65, hand: 0.002 },
        );
      }
      await d.wait(1.3);
      {
        const f = P.angleTo(wren),
          bk = tall ? 1.9 : 1.5,
          sd = tall ? 0.95 : 1.15,
          x = P.pos.x - Math.sin(f) * bk - Math.cos(f) * sd,
          z = P.pos.z - Math.cos(f) * bk + Math.sin(f) * sd;
        cam.hold([x, L.height(x, z) + 1.75, z], eye(wren, 1.3), { lens: tall ? 1.0 : 0.8 });
      }
      P.lookP = 0.22; // (he looks at it, not at her)
      await d.talk([
        ['Wren', "It's glass, Corporal. Right through."],
        ['Wren', '...You know what it is.'],
      ]);
      await d.wait(0.9);
      // 5. He doesn't answer. From behind him, as he turns to it: the row, the tents, the four standing with their backs to it all, and the north.
      G.beat = 'north';
      P.lookP = 0;
      wren.watch = P;
      P.stepRound = true;
      turnTo(d, P, 0, 1.1).then(
        () => {
          P.stepRound = false;
        },
        () => {},
      );
      cam.hold(te3(ME[0] + (tall ? 0.35 : 0.9), 2.0, ME[1] - (tall ? 3.0 : 2.5)), te3(0.0, 1.3, 12.0), {
        lens: tall ? 1.0 : 0.82,
      });
      cam.shot(te3(ME[0] + (tall ? 0.35 : 0.9), 2.35, ME[1] - (tall ? 2.6 : 2.0)), te3(0.2, 2.2, 14.0), 7, {
        lens: tall ? 1.0 : 0.82,
        ease: 'io',
      });
      SFX.amb('wind', 0.42, 3);
      await d.wait(5.0);
      ui.fade(1, 2.4);
      await d.wait(2.8);
      P.stepRound = false;
      G.snareMax = undefined;
      G.maxAtk = 2;
      SFX.amb(null, 0, 1.5);
      await d.wait(1.0);
    }
  },
});
