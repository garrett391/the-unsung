// The 'tents' chapter. Moved whole from mission.js; what several chapters share is in helpers.js.
import * as T from 'three';
import { cord, loopOf, tally } from '../../actors/snare.js';
import { G } from '../../core/game.js';
import { SFX, stopMusic, playMusic, preloadMusic } from '../../core/audio.js';
import { PI, rnd, lerp, clamp, wrap } from '../../core/util.js';
import { ui } from '../../ui/hud.js';
import { cam } from '../../world/camera.js';
import { FRONT } from '../../world/front.js';
import { TENTS, TFIRE, GFIRE, STAKE, RIM, SALT, mouth } from '../../world/tents.js';
import { PZ, C, P as pose } from '../../actors/anim.js';
import { CL } from '../../actors/anim.js';
import { ready } from '../../actors/char.js';
import { lookOf } from '../../actors/enemy.js';
import { Extra } from '../../actors/extra.js';
import { JI } from '../../actors/rig.js';
import { CLAN, LOOKS, TYPES } from '../../actors/data.js';
import {
  stage,
  stroll,
  pass,
  turnTo,
  march,
  settled,
  fr,
  fr3,
  SQ,
  SC,
  GSEAT,
  BOY_SCALE,
  runTo,
  CPL,
  WREN,
  te,
  te3,
  makeBead,
} from '../helpers.js';

const CHILD = 0.66; // (how large the child is drawn, a small child's body at that: `child` in actors/build.js)
stage('tents', {
  checkpoint: true,
  cards: true,
  async run(d) {
    const P = G.player,
      L = G.level,
      lvl = G.seenTents || 0,
      tall = innerWidth < innerHeight; // (a retry starts on the rim over the camp: G.seenTents 1)
    const take = () => {
      P.controlEnabled = false;
      P.lock = null;
      P.calm = true;
      G.cinematic = true;
      ui.cinematic(true);
      ui.objective('');
      ui.hint('');
      L.marker(null);
      ui.hideDialogue();
    };
    const give = () => {
      G.cinematic = false;
      ui.cinematic(false);
      P.calm = false;
      cam.behind();
      P.controlEnabled = true;
      G.freezeAI = false;
    };
    const eye = (c, h = 1.5) => [c.pos.x, L.height(c.pos.x, c.pos.z) + h, c.pos.z];
    const ease = (u) => u * u * (3 - 2 * u);
    // an Extra's head round to someone, eased (rule: their head turns are applied raw)
    const look = (e, to, dur = 0.5, p = 0) => {
      const y0 = e.lookY,
        p0 = e.lookP,
        y1 = to ? clamp(wrap(e.angleTo(to) - e.face), -0.9, 0.9) : 0;
      return d.tween(dur, (u) => {
        const k = ease(u);
        e.lookY = lerp(y0, y1, k);
        e.lookP = lerp(p0, p, k);
      });
    };
    const SGT = TYPES.sergeant.look,
      SSC = TYPES.sergeant.scale;
    let gen = 0; // a few lines said in turn without stopping the game ([who, text, seconds])
    const say = (list) => {
      const g = gen;
      (async () => {
        for (const [who, text, dur] of list) {
          if (G.talking || g !== gen) return;
          ui.say(who, text, dur);
          await d.wait(dur + 0.4);
        }
      })().catch(() => {});
    };

    if (!lvl) {
      // ---- the well picket, at dusk, the same day. (Owner, 22 Dec 2026: "A lot of walking in place and sliding. Also the dialogue /
      // driving force is just bad. I don't like how the Sargent says against my orders. What orders? I'd rather they get to the
      // point quicker". Nobody sits, gets up or argues now: the squad is on its feet and armed, the sergeant knows the clan by its
      // cord, and Wren, in the gap in the stakes, has the piece she took up at the caravan.) The corporal standing over the near
      // log, where the boy sat the night of the beacon; he walks for the way out; the sergeant says where; Wren asks him what it is.
      const FIRE = [6.4, -38.2],
        toFire = (x, z) => Math.atan2(FIRE[0] - x, FIRE[1] - z),
        LOG = [5.6, -36.5],
        BY = [5.15, -35.55],
        HALT = [3.6, -34.6],
        WR = [2.5, -32.4];
      ui.fade(1, 0);
      G.resetWorld({
        site: 'front',
        sky: 'dusk',
        look: 'corporal',
        player: [...fr(...BY), toFire(...BY)],
        corin: null,
        amb: 'fire',
      });
      L.front.light(true);
      G.carry = null;
      take();
      G.freezeAI = true;
      L.front.camp({ grave: true, night: true });
      preloadMusic('watch', 'granite');
      await d.chronicle('The black tents', ['<em>The well picket. Dusk, the same day.</em>']);
      ui.chronClose(); // (a place and a time: it goes by itself)
      // The four are Extras, standing, armed, and unbound: they walk only over open ground, north through the gap.
      const stand = (look, x, z, face, scale, name, seed) => {
        const e = new Extra(look, ...fr(x, z), face, { scale, name });
        e.unbound = true;
        e.live = { k: 0.4, seed };
        e.root.visible = false; // (the first shot is his and the log's alone)
        return e;
      };
      const sgt = stand(SGT, 3.7, -37.9, 0, SSC, '', 3.1),
        brann = stand(SQ('brann'), 2.7, -39.4, 0.1, SC('brann'), 'BRANN', 4.1),
        hale = stand(SQ('hale'), 1.6, -38.6, 0.25, SC('hale'), 'HALE', 1.3),
        wren = stand(WREN, ...WR, Math.atan2(HALT[0] - WR[0], HALT[1] - WR[1]), SC('wren'), 'WREN', 3.4);
      sgt.voice = 'SERGEANT'; // (he gestures as he speaks)
      wren.rig.wTip.parent.visible = false; // (her sword put up, as at the caravan: the piece is in that hand)
      const piece = makeBead({ dull: 1 }); // (dull: it doesn't shine as the corporal's shard does)
      piece.scale.setScalar(3.0);
      piece.position.set(0, -0.05, 0.05);
      piece.rotation.set(1.57, 0, 0.5);
      wren.rig.J.haR.add(piece); // a hand's length of a Veiled's blade, dark
      const SHOW = pose({ shR: [-0.5, 0, 0.22], elR: [-1.5] }); // her hand up between them, the piece on it
      P.lookP = 0.32;
      // 1. the near log, from low by the fire: the flame at the frame's edge, the log lit by it, nobody on it, and him standing behind it
      G.beat = 'log';
      {
        const a = tall ? fr3(7.75, 0.66, -38.75) : fr3(7.6, 0.6, -38.5),
          b = tall ? fr3(7.65, 0.68, -38.62) : fr3(7.48, 0.62, -38.4),
          to = fr3(LOG[0] - 0.1, tall ? 0.7 : 0.5, LOG[1] + 0.1);
        cam.hold(a, to, { lens: tall ? 1.0 : 0.8 });
        cam.shot(b, to, 6, { lens: tall ? 1.0 : 0.8 });
      }
      ui.fade(0, 1.6);
      await d.wait(3.2);
      P.stepRound = true;
      d.tween(0.5, (u) => {
        P.lookP = 0.32 * (1 - u);
      }).catch(() => {});
      await turnTo(d, P, Math.atan2(HALT[0] - BY[0], HALT[1] - BY[1]), 0.7);
      P.walk = { x: FRONT.x + HALT[0], z: FRONT.z + HALT[1], sp: 1.3 };
      await d.wait(0.7);
      // 2. from the gap in the stakes, back at him coming: his face near, and behind him the fire, the sergeant and the two, on
      // their feet with their kit on, looking after him. The sergeant says where the boy is. Nobody walks but him.
      G.beat = 'sgt';
      for (const e of [sgt, brann, hale]) {
        e.root.visible = true;
        e.watch = P;
      }
      cam.hold(tall ? fr3(2.75, 1.7, -32.3) : fr3(2.4, 1.65, -32.7), fr3(tall ? 3.2 : 3.5, 1.4, -36.6), {
        lens: tall ? 1.05 : 1.0,
      });
      {
        const t0 = G.time;
        await d.until(
          () => G.time - t0 > 4 || Math.hypot(P.pos.x - FRONT.x - HALT[0], P.pos.z - FRONT.z - HALT[1]) < 0.25,
        );
      }
      P.walk = null;
      turnTo(d, P, 0, 0.5).catch(() => {});
      await pass(d, 'Sergeant', "Black cord, pale knots. I've bought salt off that clan for twenty years.");
      P.lookY = -1.0; // (his head part of the way back to him; his feet stay)
      playMusic('watch', { cross: 3, fade: 4, over: true, vol: 0.4 }); // the picket's theme (the boy's brother's), quietly
      await pass(d, 'Sergeant', 'I know where they pitch. We can be there before light.');
      P.lookY = 0;
      // 3. Wren, in his way out, with the piece: over his shoulder at her. The other three are through the stakes already, going
      // north, small behind her. She asks; he answers without telling her.
      G.beat = 'glass';
      {
        const [hx, hz] = fr(...HALT);
        P.pos.x = hx;
        P.pos.z = hz;
        P.vel.set(0, 0, 0);
        P.face = P.angleTo(wren);
      }
      wren.root.visible = true;
      wren.watch = P;
      wren.play(C(0.1, [0, SHOW]), 0.01);
      [
        [sgt, 1.0, -29.5, -0.8],
        [hale, 0.2, -30.3, -1.8],
        [brann, -0.6, -31.0, -2.8],
      ].forEach(([e, x, z, tx]) => {
        e.place(...fr(x, z), 0);
        e.go(...fr((x + tx) / 2, z + 3.2), 1.3); // (a little way out, and they stand and look back for the two of them)
      });
      const OTS = () => {
        const f = P.angleTo(wren),
          bk = tall ? 1.9 : 1.5,
          sd = tall ? 0.95 : 1.15,
          x = P.pos.x - Math.sin(f) * bk - Math.cos(f) * sd,
          z = P.pos.z - Math.cos(f) * bk + Math.sin(f) * sd;
        return [[x, L.height(x, z) + 1.75, z], eye(wren, 1.25)];
      };
      cam.hold(...OTS(), { lens: tall ? 1.0 : 0.8 });
      await d.wait(1.3);
      {
        // her glove and the piece, close: dull, the fire on one edge of it
        wren.root.updateMatrixWorld(true);
        const h = piece.getWorldPosition(new T.Vector3()),
          f = wren.face;
        cam.hold(
          [h.x + Math.sin(f) * 0.5 + Math.cos(f) * 0.3, h.y + 0.22, h.z + Math.cos(f) * 0.5 - Math.sin(f) * 0.3],
          [h.x, h.y, h.z],
          { lens: tall ? 0.8 : 0.65, hand: 0.002 },
        );
      }
      await d.wait(1.5);
      cam.hold(...OTS(), { lens: tall ? 1.0 : 0.8 });
      P.lookP = 0.22; // (he looks at it, not at her)
      await d.talk([
        ['Wren', "It's glass, Corporal. Right through."],
        ['Wren', 'You know what it is.'],
      ]);
      await d.wait(1.2);
      await d.talk([[CPL, "...Don't cut yourself on it."]]);
      // 4. and he goes, past her and out after the others; she stays a moment, with it. Held on her, and the fade.
      G.beat = 'out';
      P.lookP = 0;
      {
        const [a, b] = OTS(),
          k = tall ? 0.18 : 0.3;
        cam.shot([lerp(a[0], b[0], k), a[1] - 0.1, lerp(a[2], b[2], k)], b, 6, { lens: tall ? 1.0 : 0.8 });
      }
      await turnTo(d, P, Math.atan2(3.5 - HALT[0], -28 - HALT[1]), 0.5);
      P.walk = { x: FRONT.x + 3.5, z: FRONT.z - 22, sp: 1.5 };
      for (const e of [sgt, hale, brann]) {
        e.watch = null;
        e.go(e.pos.x, FRONT.z - 21.5, 1.15); // (and on, as he comes: still walking when the fade covers them)
      }
      await d.wait(0.8);
      wren.watch = null;
      wren.play(C(0.7, [0, SHOW], [0.7, pose({ shR: [-0.42, 0, 0.3], elR: [-1.7] })]), 0.1); // the hand comes in to her
      look(wren, null, 0.8, 0.3).catch(() => {});
      await d.wait(2.0);
      ui.fade(1, 1.8);
      stopMusic(3);
      await d.wait(2.0);
      P.walk = null;
      P.stepRound = false;
      P.lookP = 0;
      P.lookY = 0;
      ui.hideDialogue();
      await d.chronicle('The mouth of the wash', ['<em>Before light.</em>']);
      ui.chronClose(); // (a place and a time: it goes by itself)
    }

    // ---- the black tents, before light, under the moon. On the rim of the gully over the bowl, the five of them, low: the corporal
    // and the sergeant in front. Below: the tents round their fire, men asleep at it, one walking the camp; the caravan's oxen, its
    // salt and its drivers' things; the guard's fire with a man asleep at it, and the boy at the stake beside him.
    G.seenTents = 1;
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
    // (those who come out of the tents later: there is no black between here and the end)
    ready(...CLAN, LOOKS.clanchild, LOOKS.elder);
    ready(...['bulwark', 'runner', 'chief'].map((k) => lookOf(k)));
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
    const sgt = G.enlist({
      soldier: true,
      name: 'SERGEANT',
      look: SGT,
      scale: SSC,
      slot: [2.0, -0.2],
      at: [...te(RIM[0] + 0.9, RIM[1] - 1.1), 0],
    });
    sgt.hp = sgt.maxHp = 170;
    const hale = G.enlist({
      soldier: true,
      name: 'HALE',
      look: SQ('hale'),
      scale: SC('hale'),
      slot: [3.4, 1.8],
      at: [...te(RIM[0] - 1.6, RIM[1] - 3.2), 0],
    });
    const brann = G.enlist({
      soldier: true,
      name: 'BRANN',
      look: SQ('brann'),
      scale: SC('brann'),
      slot: [-3.0, 2.4],
      at: [...te(RIM[0] + 1.6, RIM[1] - 3.4), 0],
    });
    const wren = G.enlist({
      soldier: true,
      name: 'WREN',
      look: WREN,
      scale: SC('wren'),
      slot: [0.9, 6.2],
      at: [...te(RIM[0] + 2.7, RIM[1] - 2.2), 0],
    });
    const four = [sgt, hale, brann, wren];
    const crouch = pose({ spine: [0.42], neck: [-0.38] }, PZ.kneelBy); // (low on the rim, looking down over it)
    for (const a of four) {
      a.setMode('cine');
      a.guard = 0;
      a.play(C(0.1, [0, crouch]), 0.01);
      a.vel.set(0, 0, 0);
    }
    P.state = 'cine';
    P.play(C(0.1, [0, crouch]), 0.01);
    // the boy at the stake: sat against it, knees up, his hands behind him round it
    const [sx, sz] = STAKE,
      [gx, gz] = GFIRE,
      sl = Math.hypot(gx - sx, gz - sz),
      su = [(gx - sx) / sl, (gz - sz) / sl];
    const corin = new Extra(
      { ...LOOKS.lad, shield: undefined },
      ...te(sx + su[0] * 0.3, sz + su[1] * 0.3),
      Math.atan2(su[0], su[1]),
      { scale: BOY_SCALE },
    );
    corin.unbound = true;
    const blade = corin.rig.wTip.parent;
    blade.visible = false; // (they took his sword off him: he has it back when he is loose)
    const BOUND = pose(
      { shL: [0.55, 0, -0.18], elL: [-0.75], shR: [0.55, 0, 0.18], elR: [-0.75], neck: [0.3] },
      GSEAT(BOY_SCALE, 'rest'),
    );
    corin.play(C(0.1, [0, BOUND]), 0.01);
    corin.live = { k: 0.6, seed: 5.5 };
    // the man set to watch him (a Tallyman: the rope is his), asleep sitting up at the guard's fire
    const SENT = [gx + 1.0, gz - 0.9],
      sent = tally(
        new Extra(TYPES.tallyman.look, ...te(...SENT), Math.atan2(gx - SENT[0], gz - SENT[1]), {
          scale: TYPES.tallyman.scale,
        }),
      );
    sent.unbound = true;
    sent.play(C(0.1, [0, pose({ neck: [0.62], spine: [0.3] }, GSEAT(1, 'rest'))]), 0.01);
    sent.live = { k: 0.5, seed: 8.1 };
    // three asleep at the clan's fire, sitting or lying where they ate; and one awake, who walks from the fire to the oxen and back
    const [fx, fz] = TFIRE,
      ASLEEP = [
        ['raider', -1.9, -1.0, 'hug', 0.5],
        ['raider', 1.9, -1.5, 'rest', 0.6],
        ['skirmisher', 0.9, 2.2, 'clasp', 0.45],
      ];
    const sleepers = ASLEEP.map(([kind, dx, dz, seat, nod], i) => {
      const e = new Extra(TYPES[kind].look, ...te(fx + dx, fz + dz), Math.atan2(-dx, -dz), {
        scale: TYPES[kind].scale,
      });
      e.unbound = true;
      e.foe = kind;
      e.play(C(0.1, [0, pose({ neck: [nod], spine: [0.34] }, GSEAT(TYPES[kind].scale, seat))]), 0.01);
      e.live = { k: 0.45, seed: 2.2 + i * 3.1 };
      return e;
    });
    const BEAT = [
        [-4.6, 6.6],
        [-7.4, -1.6],
      ],
      sentry = new Extra(TYPES.raider.look, ...te(...BEAT[0]), PI, { scale: TYPES.raider.scale });
    sentry.foe = 'raider';
    let leg = 1,
      restT = 0,
      alarm = null;
    sentry.go(...te(...BEAT[1]), 0.85);
    const walks = d.every(() => {
      if (alarm || sentry.to) return;
      if (!restT) {
        restT = G.time + 2.6;
        return;
      }
      if (G.time > restT) {
        restT = 0;
        leg = 1 - leg;
        sentry.go(...te(...BEAT[leg]), 0.85);
      }
    });
    // 1. over them on the rim, down into the bowl: the fires, the tents, the stake
    G.beat = 'rim';
    cam.hold(te3(RIM[0] - 0.9, 2.3, RIM[1] - 4.4), te3(4.0, 0.2, 2.0), { lens: tall ? 0.95 : 0.8 });
    ui.fade(0, 2.0);
    SFX.amb('wind', 0.3, 2);
    await d.wait(lvl ? 1.6 : 3.8);
    if (!lvl) {
      // 2. long, from beside the sergeant: the boy at the stake, the sleeper at the fire, and what hangs on the rail behind them
      G.beat = 'stake';
      cam.hold(te3(RIM[0] + 1.6, 1.5, RIM[1] - 0.6), te3(sx + (tall ? 0.3 : 0.2), 0.75, sz + (tall ? 0.6 : 0.4)), {
        lens: tall ? 0.36 : 0.3,
        hand: 0.003,
      });
      await d.wait(3.4);
      // 3. the sergeant, low, to him
      G.beat = 'orders';
      cam.hold(te3(RIM[0] + 0.2, 1.1, RIM[1] + 0.8), eye(sgt, 1.1), { lens: tall ? 1.0 : 0.8 });
      await d.talk([
        ['Sergeant', "One man goes down quiet. Five don't. He's yours."],
        ['Sergeant', '...When they wake, we come.'],
      ]);
    }
    P.stop(0.4);
    P.state = 'loco';
    await d.wait(0.5);
    give();
    G.freezeAI = true;
    ui.objective('Get to the boy, quietly');
    L.goal(...te(sx, sz)); // (freezeAI: nothing in the camp is an enemy yet, and the four stay on the rim)
    // ---- the way in is played, alone. The camp wakes when he comes up to the boy or his guard, when the one walking sees him
    // (in front of him and near, or very near), or when he all but treads on one asleep.
    const near = (c, x, z, r) => Math.hypot(c.pos.x - TENTS.x - x, c.pos.z - TENTS.z - z) < r;
    await d.until(() => {
      const dx = P.pos.x - sentry.pos.x,
        dz = P.pos.z - sentry.pos.z,
        l = Math.hypot(dx, dz) || 1,
        facing = (Math.sin(sentry.face) * dx + Math.cos(sentry.face) * dz) / l;
      if (l < 3.2 || (l < 7.5 && facing > 0.45)) alarm = sentry;
      else if (near(P, ...SENT, 2.7) || near(P, sx, sz, 2.2)) alarm = sent;
      else {
        const s = sleepers.find((e) => P.dist(e) < 2.0);
        if (s) alarm = s;
      }
      return !!alarm;
    });
    await settled(d, 1);
    take();
    G.freezeAI = true;
    walks();
    G.beat = 'alarm';
    dawnTo = 0.35;
    // the one who saw him, close: his head comes up (or he flings an arm out at him), and he shouts
    {
      const e = alarm;
      e.to = null;
      e.vel.set(0, 0, 0);
      e.live = null;
      if (e === sentry) {
        e.watch = P;
        d.tween(0.3, (u) => {
          e.point = u;
        }).catch(() => {});
      } else look(e, P, 0.25, -0.1).catch(() => {});
      const f = e.angleTo(P) + (tall ? 0.35 : 0.6),
        r = tall ? 2.9 : 2.5,
        x = e.pos.x + Math.sin(f) * r,
        z = e.pos.z + Math.cos(f) * r;
      cam.hold([x, L.height(x, z) + 1.15, z], eye(e, e === sentry ? 1.4 : 0.95), {
        lens: tall ? 1.0 : 0.75,
        hand: 0.004,
      });
    }
    playMusic('granite', { cross: 0.2, fade: 0.4 });
    SFX.amb('wind', 0.12, 2);
    SFX.tele();
    ui.say(alarm === sent ? 'Tallyman' : 'Raider', 'Up! UP! The Watch!', 1.3);
    await d.wait(1.1);
    // and the fire: they are getting up from it, the one who walked running in
    cam.hold(te3(fx + 3.4, 1.35, fz - 5.4), te3(fx - 0.2, 0.9, fz - 0.2), { lens: tall ? 1.0 : 0.82 });
    for (const e of sleepers) {
      e.live = null;
      e.stop(0.6);
      e.watch = P;
    }
    sentry.point = 0;
    sentry.watch = null;
    if (!near(sentry, fx - 2.6, fz - 2.6, 1.0)) sentry.go(...te(fx - 2.6, fz - 2.6), 4.0);
    await d.wait(1.25);
    ui.hideDialogue();
    // (behind the cut back: the four at the fire are foes now, where they stand; the boy's guard has him on his feet and on the
    // rope, and is off with him for the big tent, round the east side of the fire; and nobody is asleep in the tents any more)
    L.tents.asleep(false);
    for (const e of [...sleepers, sentry]) {
      e.setVisible(false);
      e.to = null;
      const n = G.spawn(e.foe, e.pos.x, e.pos.z);
      n.face = n.angleTo(P);
      e.place(...te(0, 60), 0);
      e.unbound = true;
    }
    sent.setVisible(false);
    sent.place(...te(2, 60), 0);
    const WAYH = [[6.3, 3.4], [3.8, 8.6], mouth(1, 2.5)],
      hauler = G.spawn('tallyman', ...te(sx - 0.5, sz + 1.9));
    hauler.haul = true;
    hauler.face = Math.atan2(WAYH[0][0] - sx + 0.5, WAYH[0][1] - sz - 1.9);
    corin.stop(0.01);
    corin.live = null;
    corin.place(...te(sx + 0.1, sz + 0.5), hauler.face);
    corin.unbound = true;
    corin.snared = 1;
    corin.layer = function (c) {
      const o = this._hl || (this._hl = new Float32Array(c.length));
      o.set(c);
      o[JI.spine * 3] -= 0.2;
      return o;
    }; // (leaning back against it)
    const rope = G.prop(cord()),
      ring = loopOf(0.25, 0.03);
    ring.position.set(0, 0.04, 0);
    corin.rig.breast.add(ring);
    const ha = new T.Vector3(),
      hb = new T.Vector3();
    let free = false,
      hl = 0;
    const loosed = () => {
      if (free) return;
      free = true;
      hauler.haul = false;
      rope.visible = false;
      ring.visible = false;
      corin.snared = 0;
      corin.layer = null;
      corin.vel.set(0, 0, 0);
      corin.unbound = false;
      corin.go(...te(SALT[0] + 1.6, SALT[1] - 0.6), 3.6);
      d.tween(0.6, (u) => {
        corin.sneak = u;
      }).catch(() => {});
      corin.watch = P; // (down behind the salt, out of it)
      ui.objective('Break the clan');
      L.goal(null);
    };
    const hauls = d.every((dt) => {
      if (free) return;
      if (hauler.dead || hauler.hp < hauler.maxHp) {
        loosed();
        return;
      }
      const [tx, tz] = WAYH[hl],
        dx = TENTS.x + tx - hauler.pos.x,
        dz = TENTS.z + tz - hauler.pos.z,
        l = Math.hypot(dx, dz) || 1;
      if (l < 0.8 && hl < WAYH.length - 1) hl++;
      if (l > 0.5 && !G.cinematic) {
        hauler.face = Math.atan2(dx, dz);
        hauler.vel.set((dx / l) * 1.5, 0, (dz / l) * 1.5);
      } else if (!G.cinematic) hauler.face = hauler.angleTo(P); // (at the tent's mouth he stands, the boy behind him)
      const bx = hauler.pos.x - Math.sin(hauler.face) * 1.7,
        bz = hauler.pos.z - Math.cos(hauler.face) * 1.7,
        cx = bx - corin.pos.x,
        cz = bz - corin.pos.z,
        cl = Math.hypot(cx, cz),
        cs = Math.min(4, cl * 2.6);
      if (cl > 0.05) corin.vel.set((cx / cl) * cs, 0, (cz / cl) * cs);
      else corin.vel.set(0, 0, 0);
      corin.face = corin.angleTo(hauler);
      L.goal(hauler.pos.x, hauler.pos.z);
      hauler.root.updateMatrixWorld(true);
      corin.root.updateMatrixWorld(true);
      rope.span(hauler.rig.J.haR.getWorldPosition(ha), corin.rig.J.chest.getWorldPosition(hb));
    });
    for (const a of four) {
      a.stop(0.4);
      a.setMode('battle');
      a.guard = 1;
    }
    // ---- the fight: no cut in it from here to the chief's knees
    G.beat = 'wake';
    give();
    G.maxAtk = 3;
    ui.objective('Stop them taking the boy');
    say([['Corin', 'Corporal!', 1.4]]);
    const out = (i, kind, o = {}) => {
      const [x, z, f] = mouth(i, rnd(1.0, 1.8)),
        e = G.spawn(kind, ...te(x + rnd(-0.6, 0.6), z + rnd(-0.4, 0.4)), o);
      e.face = f;
      return e;
    };
    const alive = () => G.enemies.filter((e) => !e.dead && !e.gone).length;
    await d.until(() => free && alive() <= 1);
    // more of them, out of the tents
    G.beat = 'more';
    dawnTo = 0.5;
    for (const [i, k] of [
      [0, 'raider'],
      [1, 'bulwark'],
      [3, 'runner'],
      [2, 'skirmisher'],
    ]) {
      out(i, k);
      await d.wait(0.45);
    }
    await d.until(() => alive() <= 1);
    // the one who leads them, from the big tent. Whoever is left of his men gives way; his people come out to the tent mouths to
    // see it, and the Watch stands off on the other side: his and the corporal's, at the fire, with everyone looking on. When he is
    // beaten he goes down on his knees, and does not die (spare).
    G.beat = 'chief';
    dawnTo = 0.68;
    for (const e of G.enemies) if (!e.dead && !e.gone) e.flee();
    const chief = out(1, 'chief', { spare: true });
    chief.title = 'CLAN CHIEF';
    chief.duel = true;
    G.boss = chief;
    const kin = [0, 2, 3].map((t, i) => {
      const [x, z, f] = mouth(t, 0.6),
        [x1, z1] = mouth(t, 1.9),
        e = new Extra(CLAN[i], ...te(x, z), f, { scale: 0.92 });
      e.unbound = true;
      /* (she starts under the cloth, inside the tent's own obstacle) */ e.live = { k: 0.6, seed: i * 2.3 };
      e.go(...te(x1, z1), 0.9);
      e.watch = chief;
      return e;
    });
    const child = new Extra(LOOKS.clanchild, ...te(mouth(1, 0.3)[0] + 1.3, mouth(1, 0.3)[1] + 0.2), mouth(1)[2], {
      scale: CHILD,
    });
    child.unbound = true;
    child.live = { k: 0.7, seed: 9.2 };
    child.watch = chief;
    const ARC = [
      [2.6, 1.4],
      [-3.6, 2.6],
      [-1.0, 0.6],
      [5.0, 2.4],
    ];
    four.forEach((a, i) => {
      a.post = [...te(...ARC[i]), Math.atan2(fx - ARC[i][0], fz - ARC[i][1])];
      a.postSp = 3.4;
      a.standBy = true;
    });
    say([
      ['Sergeant', "Hold! That one's theirs.", 2.2],
      ['Sergeant', 'Put him down, Corporal, and it stops.', 2.8],
    ]);
    await d.until(() => chief.hp <= 1 || chief.dead);
    // ---- it stops. (Behind the cut, everyone to a mark: the chief on his knees south of his fire, the corporal standing over him,
    // the four behind the corporal, the boy up from behind the salt with Wren.)
    G.beat = 'yield';
    gen++;
    await settled(d, 0.6);
    take();
    G.freezeAI = true;
    G.boss = null;
    stopMusic(3.5);
    dawnTo = 0.85;
    const CH = [3.2, 3.4],
      ME = [3.0, 0.7];
    for (const e of G.enemies) {
      if (e.dead || e.gone || e === chief) continue;
      e.hold = true;
      e.mark = null;
      e.stop(0.2);
      e.vel.set(0, 0, 0);
      const [x, z, f] = mouth(3, 0.9);
      march(d, e, ...te(x, z), 2.6).then(
        () => {
          e.face = f;
        },
        () => {},
      );
    }
    chief.place(...te(...CH), 0);
    chief.face = Math.atan2(ME[0] - CH[0], ME[1] - CH[1]);
    chief.hold = true;
    chief.unbound = true;
    chief.open = false;
    chief.vel.set(0, 0, 0);
    chief.trailOn = false;
    chief.yoff = 0;
    chief.stagDur = 1e9;
    chief.set('stagger');
    chief.hurtAmt = 0.3;
    chief.play(CL.kneel, 0.25);
    P.place(...te(...ME), 0);
    P.state = 'loco';
    P.stop(0.1);
    P.vel.set(0, 0, 0);
    P.lookY = 0;
    P.lookP = 0.12;
    P.face = P.angleTo(chief);
    [
      [1.0, -1.0],
      [5.2, -1.4],
      [-0.4, 0.5],
      [6.4, 0.9],
    ].forEach((m, i) => {
      const a = four[i];
      a.standBy = false;
      a.post = null;
      a.postSp = null;
      a.setMode('cine');
      a.place(...te(...m), 0);
      a.vel.set(0, 0, 0);
      a.stop(0.3);
      a.face = a.angleTo(chief);
    });
    if (!free) loosed();
    hauls();
    corin.to = null;
    corin.sneak = 0;
    corin.vel.set(0, 0, 0);
    corin.place(...te(7.3, 0.3), 0);
    corin.face = corin.angleTo(P);
    corin.watch = P;
    blade.visible = true;
    for (const e of [...kin, child]) e.watch = chief;
    // 1. from low behind the chief's shoulder: him on his knees in the near frame, the corporal standing over him, and behind the
    // corporal the Watch, the guard's fire, the gully they came down and the sky going grey over it
    cam.hold(
      te3(CH[0] - (tall ? 0.9 : 1.2), tall ? 1.65 : 1.55, CH[1] + (tall ? 2.6 : 2.5)),
      te3(ME[0] + (tall ? 0.0 : 0.3), 1.3, ME[1]),
      { lens: tall ? 1.0 : 0.82 },
    );
    SFX.amb('wind', 0.3, 2);
    await d.wait(1.6);
    d.tween(1.2, (u) => {
      chief.layer = function (c) {
        const o = this._bow || (this._bow = new Float32Array(c.length));
        o.set(c);
        o[JI.neck * 3] += 0.45 * ease(u);
        o[JI.spine * 3] += 0.12 * ease(u);
        return o;
      };
    }).catch(() => {}); // (his head goes down)
    await d.wait(2.6);
    // 2. the boy, loose, his sword back in his hand: he comes to the corporal. Past the corporal, at the boy; behind the boy the
    // stake, and the caravan's things on their rail.
    G.beat = 'loose';
    const CO = [ME[0] + 1.5, ME[1] + 0.1];
    corin.watch = null;
    corin.go(...te(...CO), 1.3);
    turnTo(d, P, Math.atan2(CO[0] - ME[0], CO[1] - ME[1]), 0.7).catch(() => {});
    P.stepRound = true;
    {
      const f = Math.atan2(CO[0] - ME[0], CO[1] - ME[1]),
        bk = tall ? 1.7 : 1.25,
        sd = tall ? 1.0 : 1.15,
        x = TENTS.x + ME[0] - Math.sin(f) * bk - Math.cos(f) * sd,
        z = TENTS.z + ME[1] - Math.cos(f) * bk + Math.sin(f) * sd;
      cam.hold([x, L.height(x, z) + 1.6, z], te3(CO[0] - (tall ? 0.1 : 0.5), 1.2, CO[1]), { lens: tall ? 1.0 : 0.8 });
    }
    {
      const t0 = G.time;
      await d.until(() => !corin.to || G.time - t0 > 5);
    }
    corin.to = null;
    corin.vel.set(0, 0, 0);
    corin.watch = P;
    P.stepRound = false;
    P.lookP = 0.18;
    await d.wait(0.7);
    await d.talk([['Corin', '...You came back.']]);
    await d.wait(1.4);
    // 3. an old man has come out of the big tent to the clan's fire, the child with him, and sits. The sergeant goes over to him,
    // and the corporal after. Two set-ups: on the old man across his fire, and from behind him at the two standing.
    G.beat = 'elder';
    const ELD = [fx + 1.8, fz + 1.6],
      SG = [fx - 1.7, fz - 1.6],
      PG = [fx - 0.2, fz - 2.5],
      [ex, ez] = mouth(1, 0.4);
    const elder = new Extra(LOOKS.elder, ...te(lerp(ELD[0], ex, 0.55), lerp(ELD[1], ez, 0.55)), mouth(1)[2], {
      scale: 0.96,
    });
    elder.unbound = true;
    elder.voice = 'Elder';
    elder.go(...te(...ELD), 0.9, Math.atan2(fx - ELD[0], fz - ELD[1]));
    child.watch = null;
    child.place(elder.pos.x - 0.9, elder.pos.z + 0.5, elder.face);
    child.go(...te(ELD[0] - 0.7, ELD[1] + 1.0), 1.0, Math.atan2(fx - ELD[0], fz - ELD[1]));
    for (const e of kin) e.watch = elder;
    cam.hold(te3(fx + 4.6, 1.5, fz - 4.4), te3(fx + 0.5, 0.95, fz + 0.4), { lens: tall ? 1.05 : 0.85 });
    P.lookP = 0;
    sgt.face = sgt.angleTo(elder);
    runTo(d, sgt, ...te(...SG), 1.5, 8).catch(() => {});
    d.wait(0.9)
      .then(
        () => stroll(d, ...te(...PG), 1.4, 7),
        () => {},
      )
      .catch(() => {});
    await d.until(() => !elder.to);
    elder.unbound = true;
    // (his arms a little higher than the pose has them: his hands lie on his robe, over his knees, and not in it)
    elder.play(C(0.6, [0.6, pose({ shL: [-0.82, 0, -0.32], shR: [-0.82, 0, 0.32] }, GSEAT(0.96, 'clasp', 0.22))]), 0.3);
    elder.live = { k: 0.6, seed: 4.4 };
    await d.until(() => !child.to);
    child.unbound = true;
    child.stop(0.2);
    child.play(C(0.5, [0.5, GSEAT(CHILD, 'hug')]), 0.3);
    {
      const t0 = G.time;
      await d.until(() => (!P.walk && near(sgt, ...SG, 0.4)) || G.time - t0 > 6);
    }
    P.walk = null;
    sgt.vel.set(0, 0, 0);
    P.face = P.angleTo(elder);
    sgt.face = sgt.angleTo(elder);
    await look(elder, sgt, 0.6, -0.15);
    const onElder = () =>
      cam.hold(
        te3(fx + (tall ? 0.9 : -0.5), 1.15, fz - (tall ? 1.6 : 2.2)),
        te3(ELD[0] - (tall ? 0.15 : 0.45), 0.82, ELD[1] + 0.3),
        { lens: tall ? 0.8 : 0.62 },
      ); // (across the fire, its flame low at the frame's edge)
    const onThem = () =>
      cam.hold(
        te3(ELD[0] + (tall ? 1.3 : 1.6), 1.1, ELD[1] + (tall ? 1.3 : 1.1)),
        te3((SG[0] + PG[0]) / 2 + 0.3, 1.4, (SG[1] + PG[1]) / 2),
        { lens: tall ? 1.05 : 0.8 },
      ); // (past his shoulder: the two of them, the gully and the grey behind)
    onThem();
    await d.talk([['Sergeant', 'The twelve off the salt caravan. Where?']]);
    onElder();
    await d.talk([
      [
        'Elder',
        'North. Two days, to where the sand has gone to glass. We walk them to the ridge, and we come home another way.',
      ],
      ['Elder', 'A clan that brings too few is walked north itself.'],
    ]);
    onThem();
    await d.talk([[CPL, 'And the ones in veils?']]);
    // he looks at the child, and doesn't answer him
    onElder();
    await look(elder, child, 0.9, 0.1);
    await d.wait(1.3);
    await d.talk([['Elder', '...Not in front of the child.']]);
    await d.wait(1.0);
    // 4. held: the old man near, with the child, at his fire; the six of them going up the gully out of the bowl, the boy last. He
    // looks back, once. Wind, and nothing else.
    G.beat = 'climb';
    dawnTo = 1;
    const UPG = [
      [1.1, -12.0],
      [1.3, -17.5],
      [0.4, -22.8],
    ];
    const walkers = [sgt, P, hale, brann, wren, corin],
      ups = walkers.map((w, k) => [UPG[0][0] + (k % 2 ? 0.8 : -0.6), UPG[0][1] - (5 - k) * 1.4]);
    look(elder, null, 0.8, -0.1).catch(() => {});
    corin.watch = null; // (he turns to go, and looks back once on his own)
    for (const a of four) {
      a.layer = null;
      a.post = null;
    }
    walkers.forEach((w, k) => {
      const [x, z] = ups[k];
      d.wait(k * 0.45).then(
        () => {
          if (w === P) P.walk = { x: TENTS.x + x, z: TENTS.z + z, sp: 1.5 };
          else if (w.go) w.go(...te(x, z), 1.5);
          else runTo(d, w, ...te(x, z), 1.5, 16).catch(() => {});
        },
        () => {},
      );
    });
    cam.hold(te3(ELD[0] - 1.6, 1.15, ELD[1] + 1.7), te3(1.0, 1.4, -13.5), { lens: tall ? 0.7 : 0.58 });
    cam.shot(te3(ELD[0] - 1.6, 1.15, ELD[1] + 1.7), te3(1.1, 1.5, -15.5), 12, { lens: tall ? 0.5 : 0.4, ease: 'io' });
    SFX.amb('wind', 0.34, 2); // (and in, slowly, on the gully: by the time the boy looks back he is not a speck)
    await d.wait(7.6);
    corin.go(...te(...UPG[1]), 1.5);
    await d.wait(2.2);
    corin.to = null;
    corin.vel.set(0, 0, 0);
    await look(corin, elder, 0.6);
    await d.wait(1.3);
    await look(corin, null, 0.5);
    corin.go(...te(...UPG[2]), 1.5);
    await d.wait(2.4);
    ui.fade(1, 2.4);
    await d.wait(2.8);
    P.walk = null;
    for (const a of G.allies) a.vel.set(0, 0, 0);
    chief.layer = null;
    G.snareMax = undefined;
    G.maxAtk = 2;
    SFX.amb(null, 0, 1.5);
    await d.wait(1.0);
  },
});
