// The campaign: each chapter is a file in chapters/, and registers its stage with stage() (helpers.js) as it loads.
// What chapters share is in helpers.js. The order of play is ORDER below, whatever order the files load in.
import * as T from 'three';
import { cord, loopOf, tally } from '../actors/snare.js';
import { G } from '../core/game.js';
import { SFX, stopMusic, playMusic, preloadMusic, forgetMusic } from '../core/audio.js';
import { PI, rnd, lerp, clamp, wrap } from '../core/util.js';
import { ui } from '../ui/hud.js';
import { cam } from '../world/camera.js';
import { MOUTH, RING, OBSTACLES } from '../world/level.js';
import { FRONT } from '../world/front.js';
import { HOLLOW, HAREA, HDOOR, glassMan, onTrack } from '../world/hollow.js';
import { TENTS, TFIRE, GFIRE, STAKE, RIM, SALT, mouth } from '../world/tents.js';
import { PZ, C, P as pose, eClip } from '../actors/anim.js';
import { FX, shock, blood, breakGlass, clearGlass } from '../gfx/fx.js';
import { makeStretchers } from './stretchers.js';
import { CL } from '../actors/anim.js';
import { Extra } from '../actors/extra.js';
import { JI } from '../actors/rig.js';
import { LOOKS, TYPES } from '../actors/data.js';
import {
  STAGES, stage, LATER, later, TAP, live, actOne, glance, stroll, pass, turnTo, march, layBlade, settled, fr, fr3, SQ, SC, rallyAll, OFF,
  SEAT, GSEAT, runTo, CPL, WREN, squad, te, te3, ho, ho3, deep,
} from './helpers.js';
import './chapters/forecourt.js';
import './chapters/halls.js';
import './chapters/door.js';
import './chapters/ascent.js';
import './chapters/road.js';
import './chapters/waystation.js';
import './chapters/muster.js';
import './chapters/patrol.js';
import './chapters/beacon.js';
import './chapters/picket.js';
import './chapters/lesson.js';
import './chapters/caravan.js';

const breach = () => [rnd(-2.6, 2.6), rnd(29, 36)]; // out on the raiders' road, beyond the wall
const east = () => [rnd(22, 26), rnd(-4, -2)];
stage('tents', {
  checkpoint: true, cards: true,
  async run(d) {
    const P = G.player, L = G.level, lvl = G.seenTents || 0, tall = innerWidth < innerHeight; // (a retry starts on the rim over the camp: G.seenTents 1)
    const take = () => { P.controlEnabled = false; P.lock = null; P.calm = true; G.cinematic = true; ui.cinematic(true); ui.objective(''); ui.hint(''); L.marker(null); ui.hideDialogue(); };
    const give = () => { G.cinematic = false; ui.cinematic(false); P.calm = false; cam.behind(); P.controlEnabled = true; G.freezeAI = false; };
    const eye = (c, h = 1.5) => [c.pos.x, L.height(c.pos.x, c.pos.z) + h, c.pos.z];
    const ease = (u) => u * u * (3 - 2 * u);
    // an Extra's head round to someone, eased (rule: their head turns are applied raw)
    const look = (e, to, dur = 0.5, p = 0) => { const y0 = e.lookY, p0 = e.lookP, y1 = to ? clamp(wrap(e.angleTo(to) - e.face), -0.9, 0.9) : 0; return d.tween(dur, (u) => { const k = ease(u); e.lookY = lerp(y0, y1, k); e.lookP = lerp(p0, p, k); }); };
    const SGT = TYPES.sergeant.look, SSC = TYPES.sergeant.scale;
    let gen = 0; // a few lines said in turn without stopping the game ([who, text, seconds])
    const say = (list) => { const g = gen; (async () => { for (const [who, text, dur] of list) { if (G.talking || g !== gen) return; ui.say(who, text, dur); await d.wait(dur + 0.4); } })().catch(() => {}); };

    if (!lvl) {
      // ---- the well picket, at dusk, the same day: the fire. Hale and Brann on the far log, the sergeant on his feet, Wren on
      // watch at the stakes; and the corporal standing over the near log, where the boy sat the night of the beacon, and nobody
      // sits now. He looks at it, and walks for the way out.
      const FIRE = [6.4, -38.2], toFire = (x, z) => Math.atan2(FIRE[0] - x, FIRE[1] - z), LOG = [5.6, -36.5], BY = [5.15, -35.55], HALT = [2.9, -34.5];
      ui.fade(1, 0); G.resetWorld({ site: 'front', sky: 'dusk', look: 'corporal', player: [...fr(...BY), toFire(...BY)], corin: null, amb: 'fire' }); L.front.light(true); G.carry = null;
      take(); G.freezeAI = true; L.front.camp({ grave: true, night: true }); preloadMusic('watch', 'granite');
      await d.chronicle('The black tents', ['<em>The well picket. Dusk, the same day.</em>']); ui.chronClose(); // (a place and a time: it goes by itself)
      const sit = (look, x, z, scale, name, kind, turn, seed) => { const e = new Extra(look, ...fr(x, z), toFire(x, z) + turn, { scale, name }); e.unbound = true; e.play(C(0.1, [0, SEAT(scale, kind)]), 0.01); e.live = { k: 1, seed }; return e; };
      const hale = sit(SQ('hale', OFF), 7.96, -37.2, SC('hale'), 'HALE', 'lean', 0.18, 1.3), brann = sit(SQ('brann', OFF), 8.24, -38.0, SC('brann'), 'BRANN', 'back', -0.22, 4.1);
      const wren = new Extra(SQ('wren', OFF), ...fr(4.5, -33.7), 0.2, { scale: SC('wren'), name: 'WREN' }); wren.live = { k: 0.5, seed: 3.4 };
      const sgt = new Extra(SGT, ...fr(3.7, -37.9), toFire(3.7, -37.9), { scale: SSC }); sgt.live = { k: 0.35, seed: 3.1 };
      const at = (e, who) => { e.lookY = clamp(wrap(e.angleTo(who) - e.face), -0.9, 0.9); }; // (a seated one turns his head, not his body: set before a cut)
      at(hale, P); at(brann, P); sgt.watch = P; P.lookP = 0.32;
      // 1. the near log, from low by the fire: the flame at the frame's edge, the log lit by it, nobody on it, and him standing behind it
      G.beat = 'log';
      { const a = tall ? fr3(7.75, 0.66, -38.75) : fr3(7.6, 0.6, -38.5), b = tall ? fr3(7.65, 0.68, -38.62) : fr3(7.48, 0.62, -38.4), to = fr3(LOG[0] - 0.1, tall ? 0.7 : 0.5, LOG[1] + 0.1);
        cam.hold(a, to, { lens: tall ? 1.0 : 0.8 }); cam.shot(b, to, 7, { lens: tall ? 1.0 : 0.8 }); }
      ui.fade(0, 1.8); await d.wait(4.4);
      P.stepRound = true; d.tween(0.5, (u) => { P.lookP = 0.32 * (1 - u); }).catch(() => {});
      await turnTo(d, P, Math.atan2(HALT[0] - BY[0], HALT[1] - BY[1]), 0.8); P.walk = { x: FRONT.x + HALT[0], z: FRONT.z + HALT[1], sp: 1.25 }; await d.wait(1.5);
      // 2. from behind the fire: him going, small, for the gap in the stakes and the last of the light; the sergeant standing, the
      // two on the log. The sergeant says it to his back, and he stops; Hale gets up, and then Brann.
      G.beat = 'going'; playMusic('watch', { cross: 3, fade: 5, over: true, vol: 0.5 }); // the picket's theme (the boy's brother's), quietly
      const WIDE = tall ? [fr3(6.3, 1.7, -43.6), fr3(4.2, 1.0, -35.0), { lens: 0.95 }] : [fr3(8.9, 1.55, -42.9), fr3(4.3, 1.0, -35.4), { lens: 0.8 }];
      cam.hold(...WIDE); await d.wait(1.0);
      ui.say('Sergeant', 'Going back for the boy. On your own, against my order.', 3.6); await d.wait(1.5); P.walk = null; await d.wait(2.6);
      const rise = (e, dur, x, z) => { e.live = null; e.stop(dur); e.watch = P; look(e, null, dur * 0.6).catch(() => {}); return d.wait(dur * 0.6).then(() => { e.unbound = false; e.go(...fr(x, z), 1.3); e.live = { k: 0.4, seed: 2 }; }); }; // (up off the log, and round the near one after him)
      await rise(hale, 0.9, 5.6, -34.7); await d.wait(0.5); await pass(d, 'Hale', 'Not on his own.');
      await rise(brann, 0.9, 6.9, -35.3); await d.wait(1.3);
      // 3. he turns; the sergeant comes up to him (over the corporal's shoulder, the fire and the two behind the sergeant)
      G.beat = 'sgt'; await turnTo(d, P, P.angleTo(sgt), 0.7); sgt.go(...fr(3.45, -36.3), 1.1); await d.wait(0.5);
      { const f = P.angleTo(sgt), bk = tall ? 1.7 : 1.3, sd = tall ? 0.78 : 0.85, x = P.pos.x - Math.sin(f) * bk - Math.cos(f) * sd, z = P.pos.z - Math.cos(f) * bk + Math.sin(f) * sd; cam.hold([x, L.height(x, z) + 1.72, z], fr3(3.45, 1.5, -36.3), { lens: tall ? 1.0 : 0.8 }); }
      await d.until(() => !sgt.to); await d.wait(0.3);
      await d.talk([
        ['Sergeant', "Twenty years I've bought salt off that clan. I know whose fire to look for."],
        ['Sergeant', "So it's my errand now. Out there you take my orders."],
      ]);
      // 4. and they go: the sergeant past him and out through the stakes first, and the rest after, into the last light. Held.
      G.beat = 'out'; cam.hold(...WIDE);
      sgt.watch = null; sgt.go(...fr(2.4, -26.5), 1.5); wren.go(...fr(4.2, -26.0), 1.4);
      await d.wait(1.1); await turnTo(d, P, 0, 0.6); P.walk = { x: FRONT.x + 3.2, z: FRONT.z - 26.0, sp: 1.5 };
      hale.watch = brann.watch = null; hale.go(...fr(4.0, -27.5), 1.5); await d.wait(0.5); brann.go(...fr(2.6, -28.4), 1.5);
      await d.wait(2.6); ui.fade(1, 1.8); stopMusic(3); await d.wait(2.0); P.walk = null; P.stepRound = false; P.lookP = 0; ui.hideDialogue();
      await d.chronicle('The mouth of the wash', ['<em>Before light.</em>']); ui.chronClose(); // (a place and a time: it goes by itself)
    }

    // ---- the black tents, before light, under the moon. On the rim of the gully over the bowl, the five of them, low: the corporal
    // and the sergeant in front. Below: the tents round their fire, men asleep at it, one walking the camp; the caravan's oxen, its
    // salt and its drivers' things; the guard's fire with a man asleep at it, and the boy at the stake beside him.
    G.seenTents = 1;
    ui.fade(1, 0); G.resetWorld({ site: 'tents', look: 'corporal', player: [...te(RIM[0] - 0.5, RIM[1] - 1.3), 0], corin: null, amb: 'wind' }); L.setDawn(0);
    take(); G.freezeAI = true; G.maxAtk = 2; G.snareMax = 1; preloadMusic('granite');
    // the sky greys as it goes on (the light stands where it is: only its colour and the stars change)
    let dawn = 0, dawnTo = 0, dawnT = 0;
    d.every((dt) => { if (dawn >= dawnTo) return; dawn = Math.min(dawnTo, dawn + dt * 0.012); if (G.time - dawnT > 0.3 || dawn === dawnTo) { dawnT = G.time; L.setDawn(dawn); } });
    const sgt = G.enlist({ soldier: true, name: 'SERGEANT', look: SGT, scale: SSC, slot: [2.0, -0.2], at: [...te(RIM[0] + 0.9, RIM[1] - 1.1), 0] }); sgt.hp = sgt.maxHp = 170;
    const hale = G.enlist({ soldier: true, name: 'HALE', look: SQ('hale'), scale: SC('hale'), slot: [3.4, 1.8], at: [...te(RIM[0] - 1.6, RIM[1] - 3.2), 0] });
    const brann = G.enlist({ soldier: true, name: 'BRANN', look: SQ('brann'), scale: SC('brann'), slot: [-3.0, 2.4], at: [...te(RIM[0] + 1.6, RIM[1] - 3.4), 0] });
    const wren = G.enlist({ soldier: true, name: 'WREN', look: WREN, scale: SC('wren'), slot: [0.9, 6.2], at: [...te(RIM[0] + 2.7, RIM[1] - 2.2), 0] });
    const four = [sgt, hale, brann, wren];
    const crouch = pose({ spine: [0.42], neck: [-0.38] }, PZ.kneelBy); // (low on the rim, looking down over it)
    for (const a of four) { a.setMode('cine'); a.guard = 0; a.play(C(0.1, [0, crouch]), 0.01); a.vel.set(0, 0, 0); }
    P.state = 'cine'; P.play(C(0.1, [0, crouch]), 0.01);
    // the boy at the stake: sat against it, knees up, his hands behind him round it
    const [sx, sz] = STAKE, [gx, gz] = GFIRE, sl = Math.hypot(gx - sx, gz - sz), su = [(gx - sx) / sl, (gz - sz) / sl];
    const corin = new Extra({ ...LOOKS.lad, shield: undefined }, ...te(sx + su[0] * 0.3, sz + su[1] * 0.3), Math.atan2(su[0], su[1]), { scale: 0.86 }); corin.unbound = true;
    const blade = corin.rig.wTip.parent; blade.visible = false; // (they took his sword off him: he has it back when he is loose)
    const BOUND = pose({ shL: [0.55, 0, -0.18], elL: [-0.75], shR: [0.55, 0, 0.18], elR: [-0.75], neck: [0.3] }, GSEAT(0.86, 'rest'));
    corin.play(C(0.1, [0, BOUND]), 0.01); corin.live = { k: 0.6, seed: 5.5 };
    // the man set to watch him (a Tallyman: the rope is his), asleep sitting up at the guard's fire
    const SENT = [gx + 1.0, gz - 0.9], sent = tally(new Extra(TYPES.tallyman.look, ...te(...SENT), Math.atan2(gx - SENT[0], gz - SENT[1]), { scale: TYPES.tallyman.scale })); sent.unbound = true;
    sent.play(C(0.1, [0, pose({ neck: [0.62], spine: [0.3] }, GSEAT(1, 'rest'))]), 0.01); sent.live = { k: 0.5, seed: 8.1 };
    // three asleep at the clan's fire, sitting or lying where they ate; and one awake, who walks from the fire to the oxen and back
    const [fx, fz] = TFIRE, ASLEEP = [['raider', -1.9, -1.0, 'hug', 0.5], ['raider', 1.9, -1.5, 'rest', 0.6], ['skirmisher', 0.9, 2.2, 'clasp', 0.45]];
    const sleepers = ASLEEP.map(([kind, dx, dz, seat, nod], i) => { const e = new Extra(TYPES[kind].look, ...te(fx + dx, fz + dz), Math.atan2(-dx, -dz), { scale: TYPES[kind].scale }); e.unbound = true; e.foe = kind;
      e.play(C(0.1, [0, pose({ neck: [nod], spine: [0.34] }, GSEAT(TYPES[kind].scale, seat))]), 0.01); e.live = { k: 0.45, seed: 2.2 + i * 3.1 }; return e; });
    const BEAT = [[-4.6, 6.6], [-7.4, -1.6]], sentry = new Extra(TYPES.raider.look, ...te(...BEAT[0]), PI, { scale: TYPES.raider.scale }); sentry.foe = 'raider';
    let leg = 1, restT = 0, alarm = null; sentry.go(...te(...BEAT[1]), 0.85);
    const walks = d.every(() => { if (alarm || sentry.to) return; if (!restT) { restT = G.time + 2.6; return; } if (G.time > restT) { restT = 0; leg = 1 - leg; sentry.go(...te(...BEAT[leg]), 0.85); } });
    // 1. over them on the rim, down into the bowl: the fires, the tents, the stake
    G.beat = 'rim'; cam.hold(te3(RIM[0] - 0.9, 2.3, RIM[1] - 4.4), te3(4.0, 0.2, 2.0), { lens: tall ? 0.95 : 0.8 });
    ui.fade(0, 2.0); SFX.amb('wind', 0.3, 2); await d.wait(lvl ? 1.6 : 3.8);
    if (!lvl) {
      // 2. long, from beside the sergeant: the boy at the stake, the sleeper at the fire, and what hangs on the rail behind them
      G.beat = 'stake'; cam.hold(te3(RIM[0] + 1.6, 1.5, RIM[1] - 0.6), te3(sx + (tall ? 0.3 : 0.2), 0.75, sz + (tall ? 0.6 : 0.4)), { lens: tall ? 0.36 : 0.3, hand: 0.003 }); await d.wait(3.4);
      // 3. the sergeant, low, to him
      G.beat = 'orders'; cam.hold(te3(RIM[0] + 0.2, 1.1, RIM[1] + 0.8), eye(sgt, 1.1), { lens: tall ? 1.0 : 0.8 });
      await d.talk([['Sergeant', "One man goes down quiet. Five don't. He's yours."], ['Sergeant', '...When they wake, we come.']]);
    }
    P.stop(0.4); P.state = 'loco'; await d.wait(0.5); give(); G.freezeAI = true; ui.objective('Get to the boy, quietly'); L.goal(...te(sx, sz)); // (freezeAI: nothing in the camp is an enemy yet, and the four stay on the rim)
    // ---- the way in is played, alone. The camp wakes when he comes up to the boy or his guard, when the one walking sees him
    // (in front of him and near, or very near), or when he all but treads on one asleep.
    const near = (c, x, z, r) => Math.hypot(c.pos.x - TENTS.x - x, c.pos.z - TENTS.z - z) < r;
    await d.until(() => { const dx = P.pos.x - sentry.pos.x, dz = P.pos.z - sentry.pos.z, l = Math.hypot(dx, dz) || 1, facing = (Math.sin(sentry.face) * dx + Math.cos(sentry.face) * dz) / l;
      if (l < 3.2 || (l < 7.5 && facing > 0.45)) alarm = sentry; else if (near(P, ...SENT, 2.7) || near(P, sx, sz, 2.2)) alarm = sent; else { const s = sleepers.find((e) => P.dist(e) < 2.0); if (s) alarm = s; }
      return !!alarm; });
    await settled(d, 1); take(); G.freezeAI = true; walks(); G.beat = 'alarm'; dawnTo = 0.35;
    // the one who saw him, close: his head comes up (or he flings an arm out at him), and he shouts
    { const e = alarm; e.to = null; e.vel.set(0, 0, 0); e.live = null; if (e === sentry) { e.watch = P; d.tween(0.3, (u) => { e.point = u; }).catch(() => {}); } else look(e, P, 0.25, -0.1).catch(() => {});
      const f = e.angleTo(P) + (tall ? 0.35 : 0.6), r = tall ? 2.9 : 2.5, x = e.pos.x + Math.sin(f) * r, z = e.pos.z + Math.cos(f) * r;
      cam.hold([x, L.height(x, z) + 1.15, z], eye(e, e === sentry ? 1.4 : 0.95), { lens: tall ? 1.0 : 0.75, hand: 0.004 }); }
    playMusic('granite', { cross: 0.2, fade: 0.4 }); SFX.amb('wind', 0.12, 2); SFX.tele(); ui.say(alarm === sent ? 'Tallyman' : 'Raider', 'Up! UP! The Watch!', 1.3); await d.wait(1.1);
    // and the fire: they are getting up from it, the one who walked running in
    cam.hold(te3(fx + 3.4, 1.35, fz - 5.4), te3(fx - 0.2, 0.9, fz - 0.2), { lens: tall ? 1.0 : 0.82 });
    for (const e of sleepers) { e.live = null; e.stop(0.6); e.watch = P; } sentry.point = 0; sentry.watch = null; if (!near(sentry, fx - 2.6, fz - 2.6, 1.0)) sentry.go(...te(fx - 2.6, fz - 2.6), 4.0);
    await d.wait(1.25); ui.hideDialogue();
    // (behind the cut back: the four at the fire are foes now, where they stand; the boy's guard has him on his feet and on the
    // rope, and is off with him for the big tent, round the east side of the fire)
    for (const e of [...sleepers, sentry]) { e.setVisible(false); e.to = null; const n = G.spawn(e.foe, e.pos.x, e.pos.z); n.face = n.angleTo(P); e.place(...te(0, 60), 0); e.unbound = true; }
    sent.setVisible(false); sent.place(...te(2, 60), 0);
    const WAYH = [[6.3, 3.4], [3.8, 8.6], mouth(1, 2.5)], hauler = G.spawn('tallyman', ...te(sx - 0.5, sz + 1.9)); hauler.haul = true; hauler.face = Math.atan2(WAYH[0][0] - sx + 0.5, WAYH[0][1] - sz - 1.9);
    corin.stop(0.01); corin.live = null; corin.place(...te(sx + 0.1, sz + 0.5), hauler.face); corin.unbound = true; corin.snared = 1;
    corin.layer = function (c) { const o = this._hl || (this._hl = new Float32Array(c.length)); o.set(c); o[JI.spine * 3] -= 0.2; return o; }; // (leaning back against it)
    const rope = G.prop(cord()), ring = loopOf(0.25, 0.03); ring.position.set(0, 0.04, 0); corin.rig.J.chest.add(ring);
    const ha = new T.Vector3(), hb = new T.Vector3(); let free = false, hl = 0;
    const loosed = () => { if (free) return; free = true; hauler.haul = false; rope.visible = false; ring.visible = false; corin.snared = 0; corin.layer = null; corin.vel.set(0, 0, 0); corin.unbound = false;
      corin.go(...te(SALT[0] + 1.6, SALT[1] - 0.6), 3.6); d.tween(0.6, (u) => { corin.sneak = u; }).catch(() => {}); corin.watch = P; // (down behind the salt, out of it)
      ui.objective('Break the clan'); L.goal(null); };
    const hauls = d.every((dt) => {
      if (free) return; if (hauler.dead || hauler.hp < hauler.maxHp) { loosed(); return; }
      const [tx, tz] = WAYH[hl], dx = TENTS.x + tx - hauler.pos.x, dz = TENTS.z + tz - hauler.pos.z, l = Math.hypot(dx, dz) || 1;
      if (l < 0.8 && hl < WAYH.length - 1) hl++;
      if (l > 0.5 && !G.cinematic) { hauler.face = Math.atan2(dx, dz); hauler.vel.set((dx / l) * 1.5, 0, (dz / l) * 1.5); } else if (!G.cinematic) hauler.face = hauler.angleTo(P); // (at the tent's mouth he stands, the boy behind him)
      const bx = hauler.pos.x - Math.sin(hauler.face) * 1.7, bz = hauler.pos.z - Math.cos(hauler.face) * 1.7, cx = bx - corin.pos.x, cz = bz - corin.pos.z, cl = Math.hypot(cx, cz), cs = Math.min(4, cl * 2.6);
      if (cl > 0.05) corin.vel.set((cx / cl) * cs, 0, (cz / cl) * cs); else corin.vel.set(0, 0, 0);
      corin.face = corin.angleTo(hauler); L.goal(hauler.pos.x, hauler.pos.z);
      hauler.root.updateMatrixWorld(true); corin.root.updateMatrixWorld(true); rope.span(hauler.rig.J.haR.getWorldPosition(ha), corin.rig.J.chest.getWorldPosition(hb));
    });
    for (const a of four) { a.stop(0.4); a.setMode('battle'); a.guard = 1; }
    // ---- the fight: no cut in it from here to the chief's knees
    G.beat = 'wake'; give(); G.maxAtk = 3; ui.objective('Stop them taking the boy');
    say([['Corin', 'Corporal!', 1.4]]);
    const out = (i, kind, o = {}) => { const [x, z, f] = mouth(i, rnd(1.0, 1.8)), e = G.spawn(kind, ...te(x + rnd(-0.6, 0.6), z + rnd(-0.4, 0.4)), o); e.face = f; return e; };
    const alive = () => G.enemies.filter((e) => !e.dead && !e.gone).length;
    await d.until(() => free && alive() <= 1);
    // more of them, out of the tents
    G.beat = 'more'; dawnTo = 0.5; for (const [i, k] of [[0, 'raider'], [1, 'bulwark'], [3, 'runner'], [2, 'skirmisher']]) { out(i, k); await d.wait(0.45); }
    await d.until(() => alive() <= 1);
    // the one who leads them, from the big tent. Whoever is left of his men gives way; his people come out to the tent mouths to
    // see it, and the Watch stands off on the other side: his and the corporal's, at the fire, with everyone looking on. When he is
    // beaten he goes down on his knees, and does not die (spare).
    G.beat = 'chief'; dawnTo = 0.68; for (const e of G.enemies) if (!e.dead && !e.gone) e.flee();
    const chief = out(1, 'chief', { spare: true }); chief.title = 'CLAN CHIEF'; chief.duel = true; G.boss = chief;
    const CLAN = [LOOKS.clanwoman, { ...LOOKS.clanwoman, skin: 0x6e4630, cloth: 0x2a2320 }, { ...LOOKS.clanwoman, skin: 0xb07a52, sash: 0x3a4a6a }]; // (three women of the clan, each her own face)
    const kin = [0, 2, 3].map((t, i) => { const [x, z, f] = mouth(t, 0.6), [x1, z1] = mouth(t, 1.9), e = new Extra(CLAN[i], ...te(x, z), f, { scale: 0.92 }); e.unbound = true; /* (she starts under the cloth, inside the tent's own obstacle) */ e.live = { k: 0.6, seed: i * 2.3 }; e.go(...te(x1, z1), 0.9); e.watch = chief; return e; });
    const child = new Extra(LOOKS.clanchild, ...te(mouth(1, 0.3)[0] + 1.3, mouth(1, 0.3)[1] + 0.2), mouth(1)[2], { scale: 0.58 }); child.unbound = true; child.live = { k: 0.7, seed: 9.2 }; child.watch = chief;
    const ARC = [[2.6, 1.4], [-3.6, 2.6], [-1.0, 0.6], [5.0, 2.4]];
    four.forEach((a, i) => { a.post = [...te(...ARC[i]), Math.atan2(fx - ARC[i][0], fz - ARC[i][1])]; a.postSp = 3.4; a.standBy = true; });
    say([['Sergeant', "Hold! That one's theirs.", 2.2], ['Sergeant', 'Put him down, Corporal, and it stops.', 2.8]]);
    await d.until(() => chief.hp <= 1 || chief.dead);
    // ---- it stops. (Behind the cut, everyone to a mark: the chief on his knees south of his fire, the corporal standing over him,
    // the four behind the corporal, the boy up from behind the salt with Wren.)
    G.beat = 'yield'; gen++; await settled(d, 0.6); take(); G.freezeAI = true; G.boss = null; stopMusic(3.5); dawnTo = 0.85;
    const CH = [3.2, 3.4], ME = [3.0, 0.7];
    for (const e of G.enemies) { if (e.dead || e.gone || e === chief) continue; e.hold = true; e.mark = null; e.stop(0.2); e.vel.set(0, 0, 0); const [x, z, f] = mouth(3, 0.9); march(d, e, ...te(x, z), 2.6).then(() => { e.face = f; }, () => {}); }
    chief.place(...te(...CH), 0); chief.face = Math.atan2(ME[0] - CH[0], ME[1] - CH[1]); chief.hold = true; chief.unbound = true;
    chief.open = false; chief.vel.set(0, 0, 0); chief.trailOn = false; chief.yoff = 0; chief.stagDur = 1e9; chief.set('stagger'); chief.hurtAmt = 0.3; chief.play(CL.kneel, 0.25);
    P.place(...te(...ME), 0); P.state = 'loco'; P.stop(0.1); P.vel.set(0, 0, 0); P.lookY = 0; P.lookP = 0.12; P.face = P.angleTo(chief);
    [[1.0, -1.0], [5.2, -1.4], [-0.4, 0.5], [6.4, 0.9]].forEach((m, i) => { const a = four[i]; a.standBy = false; a.post = null; a.postSp = null; a.setMode('cine'); a.place(...te(...m), 0); a.vel.set(0, 0, 0); a.stop(0.3); a.face = a.angleTo(chief); });
    if (!free) loosed(); hauls(); corin.to = null; corin.sneak = 0; corin.vel.set(0, 0, 0); corin.place(...te(7.3, 0.3), 0); corin.face = corin.angleTo(P); corin.watch = P; blade.visible = true;
    for (const e of [...kin, child]) e.watch = chief;
    // 1. from low behind the chief's shoulder: him on his knees in the near frame, the corporal standing over him, and behind the
    // corporal the Watch, the guard's fire, the gully they came down and the sky going grey over it
    cam.hold(te3(CH[0] - (tall ? 0.9 : 1.2), tall ? 1.65 : 1.55, CH[1] + (tall ? 2.6 : 2.5)), te3(ME[0] + (tall ? 0.0 : 0.3), 1.3, ME[1]), { lens: tall ? 1.0 : 0.82 }); SFX.amb('wind', 0.3, 2);
    await d.wait(1.6); d.tween(1.2, (u) => { chief.layer = function (c) { const o = this._bow || (this._bow = new Float32Array(c.length)); o.set(c); o[JI.neck * 3] += 0.45 * ease(u); o[JI.spine * 3] += 0.12 * ease(u); return o; }; }).catch(() => {}); // (his head goes down)
    await d.wait(2.6);
    // 2. the boy, loose, his sword back in his hand: he comes to the corporal. Past the corporal, at the boy; behind the boy the
    // stake, and the caravan's things on their rail.
    G.beat = 'loose'; const CO = [ME[0] + 1.5, ME[1] + 0.1];
    corin.watch = null; corin.go(...te(...CO), 1.3); turnTo(d, P, Math.atan2(CO[0] - ME[0], CO[1] - ME[1]), 0.7).catch(() => {}); P.stepRound = true;
    { const f = Math.atan2(CO[0] - ME[0], CO[1] - ME[1]), bk = tall ? 1.7 : 1.25, sd = tall ? 1.0 : 1.15, x = TENTS.x + ME[0] - Math.sin(f) * bk - Math.cos(f) * sd, z = TENTS.z + ME[1] - Math.cos(f) * bk + Math.sin(f) * sd;
      cam.hold([x, L.height(x, z) + 1.6, z], te3(CO[0] - (tall ? 0.1 : 0.5), 1.2, CO[1]), { lens: tall ? 1.0 : 0.8 }); }
    { const t0 = G.time; await d.until(() => !corin.to || G.time - t0 > 5); } corin.to = null; corin.vel.set(0, 0, 0); corin.watch = P; P.stepRound = false; P.lookP = 0.18;
    await d.wait(0.7); await d.talk([['Corin', '...You came back.']]); await d.wait(1.4);
    // 3. an old man has come out of the big tent to the clan's fire, the child with him, and sits. The sergeant goes over to him,
    // and the corporal after. Two set-ups: on the old man across his fire, and from behind him at the two standing.
    G.beat = 'elder'; const ELD = [fx + 1.8, fz + 1.6], SG = [fx - 1.7, fz - 1.6], PG = [fx - 0.2, fz - 2.5], [ex, ez] = mouth(1, 0.4);
    const elder = new Extra(LOOKS.elder, ...te(lerp(ELD[0], ex, 0.55), lerp(ELD[1], ez, 0.55)), mouth(1)[2], { scale: 0.96 }); elder.unbound = true; elder.voice = 'Elder';
    elder.go(...te(...ELD), 0.9, Math.atan2(fx - ELD[0], fz - ELD[1])); child.watch = null; child.place(elder.pos.x - 0.9, elder.pos.z + 0.5, elder.face); child.go(...te(ELD[0] - 0.7, ELD[1] + 1.0), 1.0, Math.atan2(fx - ELD[0], fz - ELD[1]));
    for (const e of kin) e.watch = elder;
    cam.hold(te3(fx + 4.6, 1.5, fz - 4.4), te3(fx + 0.5, 0.95, fz + 0.4), { lens: tall ? 1.05 : 0.85 }); P.lookP = 0;
    sgt.face = sgt.angleTo(elder); runTo(d, sgt, ...te(...SG), 1.5, 8).catch(() => {}); d.wait(0.9).then(() => stroll(d, ...te(...PG), 1.4, 7), () => {}).catch(() => {});
    await d.until(() => !elder.to); elder.unbound = true; elder.play(C(0.6, [0.6, GSEAT(0.96, 'clasp', 0.22)]), 0.3); elder.live = { k: 0.6, seed: 4.4 };
    await d.until(() => !child.to); child.unbound = true; child.stop(0.2); child.play(C(0.5, [0.5, GSEAT(0.58, 'hug')]), 0.3);
    { const t0 = G.time; await d.until(() => (!P.walk && near(sgt, ...SG, 0.4)) || G.time - t0 > 6); } P.walk = null; sgt.vel.set(0, 0, 0);
    P.face = P.angleTo(elder); sgt.face = sgt.angleTo(elder); await look(elder, sgt, 0.6, -0.15);
    const onElder = () => cam.hold(te3(fx + (tall ? 0.9 : -0.5), 1.15, fz - (tall ? 1.6 : 2.2)), te3(ELD[0] - (tall ? 0.15 : 0.45), 0.82, ELD[1] + 0.3), { lens: tall ? 0.8 : 0.62 }); // (across the fire, its flame low at the frame's edge)
    const onThem = () => cam.hold(te3(ELD[0] + (tall ? 1.3 : 1.6), 1.1, ELD[1] + (tall ? 1.3 : 1.1)), te3((SG[0] + PG[0]) / 2 + 0.3, 1.4, (SG[1] + PG[1]) / 2), { lens: tall ? 1.05 : 0.8 }); // (past his shoulder: the two of them, the gully and the grey behind)
    onThem(); await d.talk([['Sergeant', 'The twelve off the salt caravan. Where?']]);
    onElder(); await d.talk([
      ['Elder', 'North. Two days, to where the sand has gone to glass. We walk them to the ridge, and we come home another way.'],
      ['Elder', 'A clan that brings too few is walked north itself.'],
    ]);
    onThem(); await d.talk([[CPL, 'And the ones in veils?']]);
    // he looks at the child, and doesn't answer him
    onElder(); await look(elder, child, 0.9, 0.1); await d.wait(1.3);
    await d.talk([['Elder', '...Not in front of the child.']]); await d.wait(1.0);
    // 4. held: the old man near, with the child, at his fire; the six of them going up the gully out of the bowl, the boy last. He
    // looks back, once. Wind, and nothing else.
    G.beat = 'climb'; dawnTo = 1;
    const UPG = [[1.1, -12.0], [1.3, -17.5], [0.4, -22.8]];
    const walkers = [sgt, P, hale, brann, wren, corin], ups = walkers.map((w, k) => [UPG[0][0] + ((k % 2) ? 0.8 : -0.6), UPG[0][1] - (5 - k) * 1.4]);
    look(elder, null, 0.8, -0.1).catch(() => {}); corin.watch = null; // (he turns to go, and looks back once on his own)
    for (const a of four) { a.layer = null; a.post = null; }
    walkers.forEach((w, k) => { const [x, z] = ups[k]; d.wait(k * 0.45).then(() => { if (w === P) P.walk = { x: TENTS.x + x, z: TENTS.z + z, sp: 1.5 }; else if (w.go) w.go(...te(x, z), 1.5); else runTo(d, w, ...te(x, z), 1.5, 16).catch(() => {}); }, () => {}); });
    cam.hold(te3(ELD[0] - 1.6, 1.15, ELD[1] + 1.7), te3(1.0, 1.4, -13.5), { lens: tall ? 0.7 : 0.58 }); cam.shot(te3(ELD[0] - 1.6, 1.15, ELD[1] + 1.7), te3(1.1, 1.5, -15.5), 12, { lens: tall ? 0.5 : 0.4, ease: 'io' }); SFX.amb('wind', 0.34, 2); // (and in, slowly, on the gully: by the time the boy looks back he is not a speck)
    await d.wait(7.6); corin.go(...te(...UPG[1]), 1.5);
    await d.wait(2.2); corin.to = null; corin.vel.set(0, 0, 0); await look(corin, elder, 0.6); await d.wait(1.3); await look(corin, null, 0.5); corin.go(...te(...UPG[2]), 1.5);
    await d.wait(2.4); ui.fade(1, 2.4); await d.wait(2.8); P.walk = null; for (const a of G.allies) a.vel.set(0, 0, 0); chief.layer = null; G.snareMax = undefined; G.maxAtk = 2; SFX.amb(null, 0, 1.5); await d.wait(1.0);
  },
});
stage('tracks', {
  checkpoint: true, cards: true,
  async run(d) {
    const P = G.player, L = G.level, lvl = G.seenTracks || 0; let quiet = 0, gen = 0, S;
    const take = () => { P.controlEnabled = false; P.lock = null; P.calm = true; G.cinematic = true; ui.cinematic(true); ui.objective(''); ui.hint(''); L.marker(null); ui.hideDialogue(); };
    const give = () => { G.cinematic = false; ui.cinematic(false); P.calm = false; cam.behind(); P.controlEnabled = true; G.freezeAI = false; };
    const eye = (c, h = 1.5) => [c.pos.x, L.height(c.pos.x, c.pos.z) + h, c.pos.z];
    const lines = async (list) => { const g = gen; for (const [who, text, dur] of list) { if (G.talking || g !== gen) return; ui.say(who, text, dur); quiet = G.time + dur + 0.4; await d.wait(dur + 0.4); } };
    const say = (list) => { lines(list).catch(() => {}); };
    const hush = () => { gen++; quiet = 0; ui.hideDialogue(); };
    const SGT = TYPES.sergeant.look, SSC = TYPES.sergeant.scale;
    const five = (at) => { const s = squad(at); s.sgt = G.enlist({ soldier: true, name: 'SERGEANT', look: SGT, scale: SSC, slot: [2.0, -0.2], at: at && at[4] }); if (!at) s.sgt.fallIn(); s.sgt.hp = s.sgt.maxHp = 170; return s; };
    const who = () => [P, S.hale, S.brann, S.wren, S.corin, S.sgt];
    const clearAt = (x, z) => HAREA.some((c) => Math.hypot(x - c.x, z - c.z) < c.r - 1.4) && !OBSTACLES.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + 1.2) && !who().some((c) => Math.hypot(c.pos.x - x, c.pos.z - z) < 3.5);
    const ring = (cx, cz, n, r1, r0) => { const out = [], a0 = rnd(0, PI * 2);
      for (let i = 0; i < n; i++) { const a = a0 + (i / n) * PI * 2; for (let r = r1; r >= r0; r -= 0.6) { const [x, z] = ho(cx + Math.sin(a) * r, cz + Math.cos(a) * r); if (clearAt(x, z) && !out.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1.8)) { out.push([x, z]); break; } } }
      return out; };
    // where everyone stands before the door: the corporal nearest it, among the ones who kneel
    const MARKS = { hale: [-4.3, -3.2], brann: [3.9, -3.0], wren: [1.4, -4.2], corin: [-2.4, -0.7], sgt: [1.3, 0.3] }, HERE = [0, 2.9], [DX, DZ] = HDOOR;
    const toMarks = () => { P.place(...ho(...HERE), 0); P.state = 'loco'; P.stop(0.1);
      for (const k in MARKS) { const a = S[k]; a.rally(); a.place(...ho(...MARKS[k]), 0); a.face = Math.atan2(DX - MARKS[k][0], DZ - MARKS[k][1]); a.post = [...ho(...MARKS[k]), a.face]; a.set('loco'); a.stop(0.1); } };

    if (!lvl) {
      // (Owner, 17 Dec 2026: the fire, the sergeant taking it over and the drill are the black tents' now, the chapter before. This
      // one opens two days north of the tents, on the drivers' tracks, with the boy back among them.)
      ui.fade(1, 0); take(); G.freezeAI = true; preloadMusic('hollow', 'gait', 'sealed');
      deep('hollow'); // "Before the Ground Settles" from the card on (owner, 25 Nov 2026: no need to wait for the first driver)
      await d.chronicle('The tracks north', ['<em>Two days north of the black tents.</em>']); ui.chronClose(); // (a place and a time: it goes by itself)

      // ---- the tracks, round the dunes and over the crest (owner, 24 Nov 2026: longer, and winding, so the door is not in sight from the start)
      const [sx, sz, sf] = onTrack(7.5), [wx, wz, wf] = onTrack(17); // they come in over the sand at the valley's mouth and walk in along it, west
      G.resetWorld({ site: 'hollow', look: 'corporal', player: [...ho(sx, sz), sf], corin: null, quiet: true }); G.maxAtk = 2;
      S = five(); // each in his place
      for (const a of G.allies) a.fallIn(sf, rnd(0.9, 2.8)); P.vel.set(Math.sin(sf) * 2.2, 0, Math.cos(sf) * 2.2); take(); G.freezeAI = false; P.walk = { x: HOLLOW.x + wx, z: HOLLOW.z + wz, sp: 2.2 }; // (already walking, as at the wash)
      { const at = (s, side, y) => { const [x, z, f] = onTrack(s); return ho3(x - Math.cos(f) * side, y, z + Math.sin(f) * side); }; // (side: + to the right of the way)
        cam.shot(at(29, 2.0, 1.5), at(11, 0, 1.3)); cam.shot(at(28.5, 1.6, 1.7), at(15, 0, 1.4), 7); } // from the bend ahead, back down the valley at them as they come
      ui.fade(0, 1.6);
      await d.wait(5.0); P.walk = null; P.face = wf; give(); ui.objective('Follow the tracks'); L.goal(...ho(0, 1.5)); // (the pointer follows the track round the dunes)
      d.wait(2.5).then(() => say([['Hale', 'Two days, and no water. Nobody walks that.', 3.2], ['Sergeant', "They weren't walking. They were being walked.", 3.4]]), () => {});
      // the first of the drivers, on the crest: he had turned round
      await d.until(() => P.pos.z > HOLLOW.z - 40.5); hush(); G.freezeAI = true; stopMusic(3); // (audit item 12: from the first driver on there is only the wind, until the Veiled get up)
      await glance(d, ...ho(1.3, -33), { from: ho3(-1.6, 1.5, -37.6), y: 1.1, hold: 3.0 }); G.freezeAI = false;
      say([['Hale', "Who'd stand a statue out here?", 2.6], ['Wren', "It isn't one. Look at his face. That's a driver. It's halfway up him.", 4.2], ['Sergeant', 'Nobody touches him.', 2.4]]);
      // the hollow, from its rim
      await d.until(() => P.pos.z > HOLLOW.z - 26.5); hush(); G.freezeAI = true;
      await glance(d, ...ho(0, 1.5), { from: ho3(5.5, 5.2, -29), y: 1.0, hold: 3.6 }); G.freezeAI = false;
      ui.objective('Go down into the hollow');
      say([['Brann', "That's all of them. Every one.", 3.0], ['Corin', "What's that at the bottom?", 2.6]]);
      await d.until(() => Math.hypot(P.pos.x - HOLLOW.x, P.pos.z - HOLLOW.z - 1.5) < 4.2); hush();
      await settled(d, 1); take(); G.freezeAI = true; ui.fade(1, 0.5); await d.wait(0.6);
      G.seenTracks = 1; // (a retry starts before the door)
    } else {
      ui.fade(1, 0); G.resetWorld({ site: 'hollow', look: 'corporal', player: [...ho(...HERE), 0], corin: null, quiet: true }); G.maxAtk = 2; preloadMusic('hollow', 'gait', 'sealed'); stopMusic(1);
      S = five([0, 0, 0, 0, 0].map(() => [...ho(0, -4), 0])); take(); G.freezeAI = true;
    }

    // ---- before the door
    toMarks();
    cam.shot(ho3(-2.6, 2.3, -4.4), ho3(DX, 1.9, DZ)); cam.shot(ho3(-2.2, 2.1, -3.4), ho3(DX, 1.9, DZ), 10); ui.fade(0, 0.8); await d.wait(1.2);
    if (!lvl) {
      await d.wait(2.2); // (the thought "...A door." is cut: Corin says it)
      await d.talk([['Corin', "It's a door. Who builds a door with no wall?"]]);
      cam.shot(ho3(1.5, 1.5, 5.0), eye(P, 1.55)); cam.shot(ho3(1.3, 1.5, 5.1), eye(P, 1.55), 8); // from beside the door, at him
      await d.talk([['Sergeant', "You've seen one of these before."], [CPL, '...A bigger one. I thought it was shut.']]);
      await d.wait(0.5);
    }
    // ---- the Veiled, among the glass: all round, two to a man. Most have none or one life in their blades; on the corporal, one
    // with glass to the jaw and a lit blade (four lives: the most in the book). He is the one who kills the sergeant: he gets up
    // three times, and the fourth time he is cut down he stays down, his blade whole, with his last life in him, until the scene
    // after the fight gets him up (`stay`). (docs/story.md, the rules of glass; 15 Dec 2026)
    const pts = ring(0, -1.5, 10, 13.5, 6.5), fs = who(), cnt = fs.map(() => 0); let mine = 0, theirs = 0;
    const veiled = pts.map(([x, z]) => { let b = 0, bd = 1e9; fs.forEach((w, k) => { const l = Math.hypot(w.pos.x - x, w.pos.z - z); if (cnt[k] < 2 && l < bd) { bd = l; b = k; } }); cnt[b]++;
      const e = G.spawn('veiled', x, z, { rise: true, lives: b ? [0, 1, 0, 0, 1][theirs++ % 5] : [4, 1][mine++] ?? 0 }); if (b) e.mark = fs[b]; e.hold = true; return e; });
    const killer = veiled.find((e) => e.lives === 4), keep = d.every(() => { if (killer && killer.state === 'felled' && killer.lives === 0) killer.stay = 1e9; }); G.killer = killer; // (for tests)
    deep('gait'); await d.wait(0.8);
    { const v = veiled.reduce((a, b) => (b.pos.z < a.pos.z ? b : a)); cam.shot([v.pos.x + 2.4, v.pos.y + 1.7, v.pos.z - 4.6], [v.pos.x, v.pos.y + 1.4, v.pos.z + 2], 0.8); await d.wait(2.6); }
    for (const k in MARKS) S[k].post = null;
    give(); G.maxAtk = 3; ui.objective('Stand together'); say([['Sergeant', 'Close up! On me!', 2.4]]); // (draft: an order, not a slogan)
    d.wait(1.2).then(() => { for (const e of veiled) { e.hold = false; e.cd = rnd(0.3, 1.2); } }, () => {});
    await d.until(() => veiled.every((e) => (e.dead && !e.downed) || e.stay)); keep(); if (killer) killer.hold = true;
    G.maxAtk = 2; ui.objective(''); await d.wait(1.6); rallyAll(); await settled(d);

    // ---- one of them gets up once more
    take(); ui.letterbox(true); G.freezeAI = true; hush(); ui.fade(1, 0.5); await d.wait(0.6); stopMusic(2.5); // (audit item 12: no music tells it before it happens. "Beneath the Sealed Glass" comes after "It's just cold.")
    toMarks(); for (const e of G.enemies) if (Math.hypot(e.pos.x - HOLLOW.x, e.pos.z - HOLLOW.z - 1) < 4.5) e.setVisible(false); // (none lying on the marks)
    if (killer) { killer.setVisible(false); killer.gone = true; } // (the one lying on his mark below stands in for him: it is put there behind the fade)
    for (const g of [...FX.glass.children]) if (Math.hypot(g.position.x - HOLLOW.x + 0.5, g.position.z - HOLLOW.z) < 6.5) FX.glass.remove(g); // (and no pieces from the fight lying about the marks: close to, they read as scraps of paper)
    { const k = G.allies.indexOf(S.sgt); if (k >= 0) G.allies.splice(k, 1); S.sgt.dispose(); }
    const sg = new Extra(SGT, ...ho(...MARKS.sgt), 0, { scale: SSC }); sg.face = sg.angleTo(P); sg.watch = P;
    const V = new Extra(LOOKS.veiled, ...ho(-1.5, -2.2), 0.3, { scale: TYPES.veiled.scale }); V.dead = true; V.play(C(0.1, [0, PZ.prone]), 0.01);
    cam.shot(ho3(-5.0, 2.0, -1.6), ho3(0.2, 1.4, 4.6)); cam.shot(ho3(-4.6, 1.9, -1.2), ho3(0.2, 1.4, 4.6), 9); ui.fade(0, 0.8); await d.wait(1.4);
    // the cutaway (15 Dec 2026): close and low on the sand, his blade lying by his hand, whole, and the light comes up in it. The
    // player knows (a blade that hasn't broken is a man not finished, and lit glass is the one behind it watching) before anyone
    // in the scene does. Nothing is said over it. Lying face down his sword would be under him and in the sand, so it is laid
    // out flat beside his hand (a copy, sharing his blade's material, so it lights with it) and given back as he gets up.
    const { wj, sw, at, mid } = layBlade(V, [P, sg, ...G.allies]);
    {
      const to = [mid.x, mid.y, mid.z], away = at.clone().sub(mid).setY(0).normalize();
      cam.shot([at.x, at.y, at.z], to, 0, { lens: 0.75 }); cam.shot([at.x + away.x * 0.12, at.y + 0.03, at.z + away.z * 0.12], to, 5, { ease: 'out' }); G.beat = 'blade';
      const c0 = V.rig.bladeMat.color.clone(); await d.wait(0.9); await d.tween(2.0, (u) => V.rig.bladeMat.color.copy(c0).multiplyScalar(1 + 1.2 * u * u)); await d.wait(1.0);
      V.lit = d.every(() => V.rig.bladeMat.color.copy(c0).multiplyScalar(2.2 + 0.35 * Math.sin(G.time * 2.6))); // (and it beats, as his did in the fight, until it breaks)
      cam.shot(ho3(-5.0, 2.0, -1.6), ho3(0.2, 1.4, 4.6)); cam.shot(ho3(-4.6, 1.9, -1.2), ho3(0.2, 1.4, 4.6), 9); await d.wait(0.5); }
    await d.talk([['Sergeant', 'Corporal. Come away from it.']]); // (Hale's "Somebody tell me that's the last of them" told what was coming, and is cut: a plain order, the last thing he asks of him)
    await d.wait(1.0);
    cam.shot(ho3(-3.2, 0.45, -4.4), ho3(-0.6, 1.0, 1.4)); cam.shot(ho3(-3.0, 0.5, -4.0), ho3(-0.6, 1.0, 1.4), 5); // from the sand behind the dead one: his back, and the door
    await d.wait(0.9); SFX.tele(); V.dead = false; V.play(C(1.4, [0, PZ.prone], [0.55, PZ.kneel], [1.1, PZ.rise3, 'i'], [1.4, PZ.guard]), 0.2); wj.visible = true; sw.removeFromParent(); // (his sword back in his hand)
    { const p = V.pos.clone(); p.y += 0.3; FX.sparks.emit(p, 14, 2.2, 0x9ff0e0, 0.9, { up: 1.2 }); }
    await d.wait(1.5); ui.say('Corin', 'Corporal—!', 1.6); // (draft)
    // (Owner's thought, 6 Dec 2026: the shield rush is taught at the muster and never seen again.) It is how he gets there: the
    // same rush he put the yard hand on his back with in the ring, shield first, and this time it knocks the corporal out of the
    // blade's way and leaves the sergeant standing where he stood.
    V.stop(0.1); V.go(...ho(-0.75, 0.75), 4.4); sg.watch = null; sg.go(...ho(-0.3, 1.85), 5.6); sg.play(eClip('bash', 0.34, 0.5), 0.1); sg.flashCol = [1, 0.15, 0.1]; sg.flash = 0.5;
    { const t0 = G.time; await d.until(() => (!V.to && !sg.to) || sg.dist(P) < 1.25 || G.time - t0 > 1.3); } V.to = sg.to = null; V.vel.set(0, 0, 0); sg.vel.set(0, 0, 0);
    if (sg.dist(P) < 2.4) { const a = Math.atan2(P.pos.x - sg.pos.x, P.pos.z - sg.pos.z); SFX.clang(); P.state = 'cine'; P.play(CL.hit, 0.05); P.vel.set(Math.sin(a) * 5.5, 0, Math.cos(a) * 5.5); }
    sg.face = sg.angleTo(V); V.face = V.angleTo(sg);
    cam.shot(ho3(-3.3, 1.35, 2.9), ho3(-0.5, 1.15, 1.35)); cam.shot(ho3(-3.1, 1.35, 2.8), ho3(-0.5, 1.15, 1.35), 4); // side on: the two of them, the corporal just beyond
    V.play(eClip('thrust', 0.2, 2.2), 0.05); SFX.swing(0.5); await d.wait(0.31);
    { const dir = new T.Vector3(sg.pos.x - V.pos.x, 0, sg.pos.z - V.pos.z).normalize(), hp = sg.pos.clone().setY(sg.pos.y + 1.2); SFX.hit(); blood(hp, dir, 2, true); sg.flash = 0.35; G.beat = 'thrust'; /* (for the playtest: the blow has no hitstop to wait on any more) */ }
    sg.play(CL.hit, 0.05); P.state = 'cine'; turnTo(d, P, P.angleTo(sg), 0.35).catch(() => {});
    await d.wait(0.75);
    sg.play(eClip('slash', 0.28, 1.0), 0.08); SFX.swing(0.6); await d.wait(0.4); // run through, he cuts it down himself
    SFX.hit(); SFX.shatter();
    { const p = V.pos.clone(); p.y += 1.1; FX.sparks.emit(p, 26, 5, 0x9ff0e0, 0.9); FX.grit.emit(p, 20, 3.5, 0xbff5ea, 1.1); // the blade breaks off in him: his last life was spent getting up
      V.lit(); V.root.updateMatrixWorld(true); const a = V.rig.wBase.getWorldPosition(new T.Vector3()), b = V.rig.wTip.getWorldPosition(new T.Vector3()); for (const m of V.rig.blade) m.visible = false;
      breakGlass(a, b.sub(a), 0.45, { n: 4, scale: 0.9, kick: new T.Vector3(V.pos.x - sg.pos.x, 0.4, V.pos.z - sg.pos.z).normalize() }); }
    V.lie(C(0.8, [0, PZ.hit], [0.8, PZ.prone, 'i'])); await d.wait(1.1);
    turnTo(d, sg, sg.angleTo(P), 0.6).catch(() => {}); sg.play(C(1.0, [0.35, PZ.d1], [1.0, pose({ spine: [0.2], chest: [0.05], neck: [0.12] }, PZ.kneel)]), 0.3); // to his knees, but upright: he is still looking at him
    await d.wait(1.0); // (this wait and the one on the lifted face below had been swallowed by the comments before them: direction pass, P1)
    P.play(C(0.7, [0.7, PZ.kneelBy]), 0.3);
    { const f = sg.face, la = sg.lookP; sg.dress({ ...SGT, glass: 1, wound: 1 }); sg.face = f; sg.lookP = la; } // the glass is in the wound, and climbing
    const close = () => { cam.shot(ho3(2.3, 1.0, 3.0), eye(sg, 0.9)); cam.shot(ho3(2.15, 1.0, 2.9), eye(sg, 0.9), 9); }; close(); // from the side, between two who kneel: the pair of them, his face to us
    sg.lookP = -0.15; await d.wait(0.9);
    await d.talk([['Sergeant', "...Huh. Right through. It doesn't even hurt. It's just cold."]]); deep('sealed');
    await d.talk([['Sergeant', "Don't. I can feel it going up. ...Get them home, Corporal."]]);
    await d.wait(1.1); SFX.tele(); sg.dress({ ...SGT, glass: 1, wound: 1, eye: 0x3fd0bc, rim: 0x3c8f84 }); sg.lookP = -0.4; // the eyes light, and the head comes up
    { const p = sg.pos.clone(); p.y += 0.9; FX.sparks.emit(p, 18, 1.6, 0x9ff0e0, 1.4, { grav: -1.2, up: 0.8 }); }
    cam.shot(ho3(-1.45, 1.0, 2.9), eye(sg, 1.0)); cam.shot(ho3(-1.35, 1.0, 2.85), eye(sg, 1.0), 12); // close, from his open side (the shield is on the other): the lifted face
    await d.wait(1.2);
    await d.talk([['The glass', '...There you are.'], ['The glass', "A yard hand. A corporal. You do keep starting again, don't you?"], ['The glass', 'Nobody remembers you. ...Except me.']]); // (draft: the last line; the rule, said as a threat)
    await d.wait(1.8); // (owner, 16 Dec 2026: his thought "...Him." is cut, with every other thought; the lit face holds a beat)
    // and he is glass, like the rest
    { const p = sg.pos.clone(); p.y += 0.8; FX.sparks.emit(p, 40, 4, 0x9ff0e0, 1.0); SFX.shatter(); G.shake = Math.max(G.shake, 0.15);
      const st = glassMan({ ...SGT, glass: 1 }, pose({ spine: [0.2], chest: [0.05], neck: [-0.2] }, PZ.kneel), SSC); st.position.set(sg.pos.x, sg.pos.y, sg.pos.z); st.rotation.y = sg.face; L.hollow.temp.add(st); sg.setVisible(false); }
    P.state = 'loco'; P.stop(0.7); await d.wait(1.6);
    cam.shot(ho3(4.2, 1.6, -0.8), ho3(-0.4, 1.0, 2.2)); cam.shot(ho3(3.9, 1.6, -0.6), ho3(-0.4, 1.0, 2.2), 10);
    S.corin.post = [...ho(-1.5, 1.0), S.corin.angleTo(sg)]; S.corin.postSp = 2.6; G.freezeAI = false; for (const e of G.enemies) e.hold = true;
    await d.talk([['Corin', 'Sergeant? ...Sergeant!'], ['Wren', "Don't touch him. He's gone. He's like the rest of them now."], ['Brann', "That wasn't his voice. Corporal, who was he talking to?"], ['Corin', 'He was talking to you.']]);
    cam.shot(ho3(-2.4, 1.5, 0.9), eye(P, 1.55)); cam.shot(ho3(-2.2, 1.5, 1.1), eye(P, 1.55), 8); await d.wait(1.5);
    await d.talk([[CPL, 'Break it. The door. Every piece of it.'], [CPL, 'Then we carry him home.']]);
    // ---- Book One's last beat (director's audit, Dec 2026, item 4). Breaking it is his mistake, and this time it is seen: glass
    // can't be destroyed, only made into more pieces. The first blow is his own; the door goes over; the picture holds on what is
    // left. Then the pieces in the sand light, one by one, all round him: every one is an eye. Among them lies the point of a
    // sword's blade. A cut to the Door, far away, and the one behind it looking out. Black. Nothing is said, and he thinks nothing aloud.
    // (It used to fade to black on his order, with the sound of it breaking.)
    const RB = L.hollow.rubble, look = (y, p, dur) => { const y0 = P.lookY, p0 = P.lookP; return d.tween(dur, (u) => { const e = u * u * (3 - 2 * u); P.lookY = y0 + (y - y0) * e; P.lookP = p0 + (p - p0) * e; }); };
    await d.wait(0.6); hush(); for (const e of G.enemies) e.setVisible(false); stopMusic(4); // (and the ending has no music: the wind, the blow, the glass)
    cam.shot(ho3(DX + 1.5, 1.45, DZ - 7.4), ho3(DX, 1.75, DZ)); // from behind him, still: the door, and him going up to it
    P.state = 'loco'; await stroll(d, ...ho(DX, DZ - 1.75), 1.5, 6); await turnTo(d, P, 0, 0.3); await d.wait(0.7);
    P.state = 'cine'; P.cineTrail = true; P.play(CL.hw, 0.3); await d.wait(0.85); P.play(CL.hs, 0.03); SFX.swing(0.5); await d.wait(0.12);
    { const at = new T.Vector3(...ho3(DX, 1.7, DZ)), out = new T.Vector3(0, 0.5, -1.2);
      SFX.big(); SFX.shatter(true); G.shake = Math.max(G.shake, 0.3); L.hollow.door.visible = false; RB.show(true);
      cam.shot(ho3(7.4, 4.6, -4.4), ho3(DX - 0.4, 0.9, DZ - 1.5)); // and wide as it goes: the hollow, the ones who kneel, the five of them
      FX.sparks.emit(at, 70, 6, 0x9ff0e0, 0.9, { boost: 2 }); FX.grit.emit(at, 60, 5, 0xbff5ea, 1.4, { up: 1 });
      for (const [x, y] of [[-1.1, 0.4], [-1.2, 1.6], [-0.5, 2.9], [0, 3.4], [0.5, 2.9], [1.2, 1.6], [1.1, 0.4]]) breakGlass(new T.Vector3(...ho3(DX + x, y, DZ)), new T.Vector3(x * 0.2, 1, 0), 0.9, { n: 5, scale: 2.2, kick: out }); }
    await d.wait(0.7); P.cineTrail = false; P.stop(0.9); P.state = 'loco'; P.calm = true;
    await d.wait(3.2); clearGlass(); // held, on what is left of it (the pieces thrown lie lit, and what lies there must be dull: they go on the cut)
    cam.shot(ho3(DX - 2.9, 0.2, DZ - 4.4), ho3(DX + 0.6, 0.12, DZ - 1.2)); // down on the sand among the pieces: dull glass, and his boots beyond
    await d.wait(1.6); await d.tween(4.2, (u) => RB.light(0.035 * u * u)); // one. Then another. Then a few.
    cam.hold(ho3(DX + 2.1, 1.2, DZ + 1.5), eye(P, 1.5), { lens: 0.68, hand: 0.012 }); // on him, long lens, from where the door stood: the light comes up under his chin
    d.tween(2.2, (u) => RB.light(0.035 + 0.14 * u)).catch(() => {});
    await d.wait(0.5); await look(0.7, 0.25, 0.7); await d.wait(0.4); await look(-0.75, 0.2, 0.9); await d.wait(0.5);
    cam.hold(ho3(-8.6, 8.4, -8.2), ho3(0.4, 0, 3.4), { lens: 1.15 }); look(0, 0.1, 0.8).catch(() => {}); // from high on the rim: he stands in a field of them
    await d.tween(4.6, (u) => RB.light(0.175 + 0.825 * u * (2 - u))); await d.wait(2.4);
    { const [bx2, bz2] = RB.at; cam.shot(ho3(bx2 + 1.1, 1.35, bz2 - 1.0), ho3(bx2, 0.03, bz2), 0, { lens: 0.7 }); cam.shot(ho3(bx2 + 0.92, 1.15, bz2 - 0.85), ho3(bx2, 0.03, bz2), 6, { ease: 'out' }); } // at his feet: this one is not a splinter. The point of a blade
    await d.wait(1.5); await d.tween(1.3, (u) => RB.sword(u)); await d.wait(2.4);
    // the Door, far away: shut, sealed, and behind its glass, him, looking out
    G.resetWorld({ player: [0, -17, PI], corin: null, gate: 'door' }); P.setVisible(false); P.controlEnabled = false; G.cinematic = true; ui.cinematic(true); ui.letterbox(true);
    L.shade(1, 0); cam.hold([-0.45, 1.5, -22.6], [0.42, 1.98, -27.8], { lens: 0.6 }); if (G.warm) G.warm();
    await d.wait(0.9); await d.tween(1.1, (u) => L.shade(1, u)); await d.wait(2.3);
    ui.fade(1, 0); await d.wait(2.2); ui.letterbox(false); P.setVisible(true);
    // Book One ends here (director's audit, Dec 2026, item 5; it used to run on into the first night at the ruins). One card: the
    // official record, which is wrong, and the player knows it. That is what "unsung" means. (Drafts.)
    await d.chronicle('Report of the Western Watch', [
      'Sergeant of the well picket: killed by raiders.', // (draft)
      'Twelve drivers: not found.', // (draft)
      '<em>More to come.</em>',
    ], TAP);
    if (G.finish) G.finish(); // the game is done: the title offers a new game and the chapters
    location.reload();
  },
});

later('intro', {
  async run(d) {
    ui.fade(1, 0); G.resetWorld({ player: [0.6, 12.5, PI], corin: [RING.x, RING.z - 1.5, 0, 'guard'], spar: true }); // behind a black screen: the camp, and the captain in his guard armour
    G.cinematic = true; ui.cinematic(true); cam.shot([7, 5, 27], [0, 1.6, 8]);
    G.player.controlEnabled = false; // nothing moves until the cards are read and Corin has spoken
    await d.chronicle('The seasons after', [
      'He stayed with the Third Company through that season and the ones after it. In time they gave him the captain\'s red, because he was the one who kept people alive.',
      'The boy from the beacon grew into his squire, and into the one soldier in the company who would not leave him alone.',
      'The roll says the sergeant was killed by raiders. The five who saw the door in the sand told nobody, and he said least of all.',
      'The raids out of the dunes came oftener, and better led.',
      '<em>The first night at the ruins.</em>',
    ], TAP);
    ui.chronClose(); actOne(); ui.fade(0, 1.8); cam.shot([2.6, 3.2, 17.5], [0, 1.4, 8], 3.6); // the Act I music comes in once the cards are read, with the camp
    await d.wait(3.2);
  },
});

later('spar', {
  checkpoint: true,
  setup() { G.resetWorld({ player: [0.6, 12.5, PI], corin: [RING.x, RING.z - 1.5, 0, 'guard'], spar: true }); cam.behind(); ui.fade(0, 0.8); },
  async run(d) {
    const P = G.player, C = G.corin; let n = 0; const count = (kind) => G.on((k, e) => { if (k === 'spar' && e.kind === kind) n++; });
    const lesson = async (objective, hint, kind, need, mode, want) => {
      n = 0; C.setMode(mode, want); const off = count(kind); const tick = d.every(() => ui.objective(need > 1 ? `${objective} (${Math.min(n, need)}/${need})` : objective));
      ui.hint(hint); await d.until(() => n >= need); off(); tick(); ui.hint(''); await d.wait(0.7);
    };
    actOne(); forgetMusic(); preloadMusic('granite'); // the earlier tracks are no longer needed; the fighting's is on its way
    G.cinematic = false; ui.cinematic(false); cam.behind(); P.controlEnabled = true; // talk() holds him still, then hands control back
    await d.talk([
      ['Corin', 'Captain! You promised me one bout before the night watch.'],
      ['Corin', "I've been drilling everything you ever showed me. Try to get through it."],
    ]);
    // (Owner, Nov 2026: no tips here for moving, locking on or striking. The prologue has taught them.)
    // (Owner, 28 Nov 2026: the moves are taught earlier now, by teaching them to Corin at the well picket and the night before the
    // tracks north. So this is a bout, not a lesson: any way the player likes through the guard of the boy he taught.)
    await lesson("Strike Corin's shield", '', 'blocked', 3, 'guard');
    await d.talk([['Corin', 'Ha! Not a scratch on me. My turn.']]);
    await lesson("Block Corin's swings", '', 'playerBlocked', 2, 'attack');
    await d.talk([['Corin', 'Anyone can hide behind a shield.'], ['Captain', 'And anyone can get round one. Guard.']]);
    await lesson('Get through his guard', 'A shield bash, a roll to his side, a full heavy blow: any you taught him', 'through', 1, 'guard', 'any');
    ui.objective(''); C.setMode('idle'); P.lock = null;
    // (Owner, 28 Nov 2026: the lesson he won't teach, and the move Corin isn't ready for, were the proof of concept's: out of the story.)
    await d.talk([
      ['Corin', '...Captain. Where did you learn all this?'],
      ['Captain', "A long time ago. Somewhere that isn't there anymore."],
      ['Corin', "One day you'll tell me."],
      ['Captain', '...One day.'],
    ]);
    G.spar = false; G.shake = 0.12; ui.banner('Raiders in the dunes', 2.6); playMusic('granite', { cross: 1.5, fade: 2.5 });
    await d.wait(2.8);
  },
});

later('raid', {
  checkpoint: true,
  setup() { G.resetWorld({ player: [0.6, 8, 0], corin: [-1.4, 8.4, 0, 'battle'] }); cam.behind(); ui.fade(0, 0.6); },
  async run(d) {
    const C = G.corin; G.spar = false; G.maxAtk = 1; actOne(true);
    await d.talk([['Corin', 'Raiders at the breach!'], ['Captain', 'Corin. Guard my right side.'], ['Corin', 'Always, Captain.']]);
    C.setMode('battle'); ui.objective('Drive back the raiders'); // (no lock-on tip any more: the prologue teaches it)
    for (let i = 0; i < 3; i++) G.spawn('raider', ...breach());
    await glance(d, 0, 27);
    await d.until(() => live() === 0);
    await d.wait(0.8);
    await d.talk([['Corin', 'Bronze shields, coming through the gap!']]);
    G.maxAtk = 2; ui.hint('Shields stop light strikes from the front. Bash them ({l}, {h}), charge a heavy (hold {h}), or roll to their flank.');
    G.spawn('bulwark', ...breach()); G.spawn('raider', ...breach()); G.spawn('raider', ...breach());
    await glance(d, 0, 27);
    await d.wait(8); ui.hint('');
    await d.until(() => live() === 0);
    await d.wait(0.6);
  },
});

later('fallback', {
  setup() { G.resetWorld({ player: [0, 8, 0], corin: [-1.4, 8.4, 0, 'battle'] }); cam.behind(); ui.fade(0, 0.5); },
  async run(d) {
    await d.talk([
      ['Soldier', 'Captain! A second column broke the east wall. We cannot hold the camp.'],
      ['Soldier', 'And the wounded are still out here.'],
      ['Captain', 'Carry them through the Narrows to the sanctum. I will hold the mouth.'],
      ['Corin', 'We will hold it.'],
    ]);
    ui.objective('Get to the mouth of the Narrows'); G.level.marker(MOUTH.x, MOUTH.z + 1);
    await glance(d, MOUTH.x, MOUTH.z + 1, { back: 10, h: 3.6, y: 2.2 });
    await d.until(() => Math.hypot(G.player.pos.x - MOUTH.x, G.player.pos.z - MOUTH.z - 1) < 2.6);
    G.level.marker(null);
  },
});

later('hold', {
  checkpoint: true,
  setup() { G.resetWorld({ player: [0, MOUTH.z + 1.5, 0], corin: [-1.8, MOUTH.z + 1.8, 0, 'battle'] }); cam.behind(); ui.fade(0, 0.6); },
  async run(d) {
    const P = G.player; G.maxAtk = 2; P.hp = 100; actOne(true);
    const H = (G.hold = { progress: 0, far: false }); ui.holdBar(true); let spawnT = 0.5, brute = false, total = 8;
    const SX = (G.stretchers = makeStretchers(total));
    ui.hint('Stay close to the Narrows. No stretcher sets off without cover.'); let hintT = 6;
    const stop = d.every((dt) => {
      const far = Math.hypot(P.pos.x - MOUTH.x, P.pos.z - MOUTH.z) > 11;
      if (!far && !P.dead) H.progress = Math.min(1, H.progress + dt / 75); // 75 s of cover: also the stretchers' pace, below
      SX.update(H.progress, G.paused ? 0 : dt, total / 75);
      if (far !== H.far) { H.far = far; ui.hint(far ? 'Get back to the Narrows!' : ''); hintT = 0; }
      if (hintT > 0 && (hintT -= dt) <= 0 && !far) ui.hint('');
      ui.objective(`Hold the Narrows: ${Math.floor(H.progress * total)}/${total} stretchers through`);
      spawnT -= dt; const cap = 2 + Math.floor(H.progress * 3);
      if (spawnT <= 0 && live() < cap) {
        spawnT = lerp(4.5, 2.6, H.progress); const at = Math.random() < 0.5 ? breach() : east();
        if (H.progress > 0.55 && !brute) { brute = true; G.spawn('brute', ...at); }
        else G.spawn(H.progress > 0.25 && Math.random() < 0.3 ? 'bulwark' : 'raider', ...at);
      }
    });
    await d.until(() => H.progress >= 1);
    stop(); ui.holdBar(false); G.hold = null; ui.hint(''); SX.dispose(); G.stretchers = null;
  },
});

later('vessa', {
  checkpoint: true,
  setup() { G.resetWorld({ player: [0, MOUTH.z + 1.5, 0], corin: null }); cam.behind(); ui.fade(0, 0.6); },
  async run(d) {
    const P = G.player, C = G.corin; ui.objective(''); actOne(true);
    for (const e of G.enemies) e.flee();
    if (C.root.visible) {
      await d.talk([['Soldier', 'The last stretcher is through! Captain, fall back!'], ['Captain', 'Corin. Go with them. Bar the gate behind you.'], ['Corin', 'Captain, I...'], ['Captain', 'That was not a request.']]);
      C.setMode('idle'); C.setVisible(false);
    }
    // her entrance
    G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.lock = null; G.freezeAI = true;
    const vx = 0, vz = MOUTH.z + 12; SFX.flame(); cam.shot([2.8, 2.2, MOUTH.z + 3], [vx, 1.9, vz]);
    FX.sparks.emit(new T.Vector3(vx, 1.2, vz), 90, 7, 0xb46cff, 1.1, { grav: -1.5, spread: 0.8, boost: 2 }); shock(new T.Vector3(vx, 0, vz), 4, 0xc79bff); G.shake = 0.3;
    const V = G.spawn('vessa', vx, vz, { spare: true }); G.boss = V; V.face = V.angleTo(P); // spared: she is driven off, not killed, and comes back
    cam.shot([1.6, 1.8, MOUTH.z + 7.5], [vx, 2.0, vz], 3.2);
    await d.wait(1.6);
    await d.talk([
      ['Vessa', 'The quiet captain.'],
      ['Vessa', 'You hold a door for people who will never learn your name.'],
      ['Vessa', 'Step aside, and I will let you live long enough to be forgotten.'],
    ]);
    G.cinematic = false; ui.cinematic(false); cam.behind(); P.controlEnabled = true; G.freezeAI = false; G.maxAtk = 1; V.cd = 1.2;
    ui.objective("Drive off Vessa, the Witches' Hand"); ui.tip('Her glaive outreaches you. Parry it, or roll through and punish the recovery.');
    const t = d.every(() => { if (!V.phase2 && V.hp < V.maxHp * 0.5 && !V.dead) { V.phase2 = true; V.flash = 1; SFX.flame(); shock(V.pos, 3.4, 0xc79bff); ui.banner('SHE STOPS HOLDING BACK', 2); } });
    await d.wait(7); ui.hint('');
    await d.until(() => V.hp <= 1);
    // beaten, she withdraws with the night
    t(); G.slow = 1.2; G.shake = 0.5; ui.objective(''); ui.hint(''); P.controlEnabled = false; P.lock = null; G.freezeAI = true; G.cinematic = true; ui.cinematic(true);
    V.stagDur = 99; V.open = false; V.set('stagger'); V.play(CL.stun, 0.08); V.vel.set(0, 0, 0); V.trailOn = false; V.yoff = 0;
    const dx = P.pos.x - V.pos.x, dz = P.pos.z - V.pos.z, l = Math.hypot(dx, dz) || 1;
    cam.shot([V.pos.x + (dx / l) * 4.2 - (dz / l) * 1.6, 1.7, V.pos.z + (dz / l) * 4.2 + (dx / l) * 1.6], [V.pos.x, 1.9, V.pos.z], 1.2);
    await d.wait(1.6);
    await d.talk([['Vessa', 'Dawn. Keep your pass, captain.'], ['Vessa', 'The dunes are patient. We will come again.']]);
    SFX.flame(); shock(V.pos, 4, 0xc79bff); G.shake = 0.3;
    FX.sparks.emit(new T.Vector3(V.pos.x, 1.2, V.pos.z), 120, 8, 0xb46cff, 1.4, { grav: -1.5, spread: 0.8, boost: 2 });
    V.gone = true; G.boss = null;
    await d.wait(1.4); G.freezeAI = false;
  },
});

later('dawn', {
  setup() { G.resetWorld({ player: [0, MOUTH.z + 4, 0], corin: null }); },
  async run(d) {
    const P = G.player; G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.lock = null; G.boss = null; actOne(); // the fighting is over: the camp's quiet music again
    for (const e of G.enemies) e.flee();
    SFX.dawn(); cam.shot([P.pos.x + 3.5, 1.6, P.pos.z + 5], [P.pos.x, 1.5, P.pos.z]); cam.shot([P.pos.x + 5, 2.6, P.pos.z + 8], [P.pos.x, 2.4, P.pos.z - 6], 9);
    await d.tween(7, (u) => G.level.setDawn(u));
    await d.wait(1.5); ui.fade(1, 2); await d.wait(2.2);
    await d.chronicle('Report of the Western Watch, the morning after', [
      'The Narrows held. Every stretcher reached the sanctum.',
      "The Witches' Hand was driven off at the mouth of the pass, and withdrew into the dunes at first light.",
      'Credited: the Third Company.',
      'End of the first night. More to come.',
    ], TAP);
    if (G.finish) G.finish(); // the game is done: the title offers a new game and the chapters, not the last boss again
    location.reload();
  },
});
// The order the chapters are played in (saves store these names: never rename a checkpoint stage).
const ORDER = ['forecourt', 'halls', 'door', 'ascent', 'road', 'waystation', 'muster', 'patrol', 'beacon', 'picket', 'lesson', 'caravan', 'tents', 'tracks'];
STAGES.sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name));
export { STAGES, LATER };
