// The campaign: each chapter is a file in chapters/, and registers its stage with stage() (helpers.js) as it loads.
// What chapters share is in helpers.js. The order of play is ORDER below, whatever order the files load in.
import * as T from 'three';
import { cord, loopOf, tally } from '../actors/snare.js';
import { G } from '../core/game.js';
import { SFX, stopMusic, playMusic, preloadMusic, forgetMusic, musicVol } from '../core/audio.js';
import { PI, rnd, lerp, clamp, wrap } from '../core/util.js';
import { ui } from '../ui/hud.js';
import { cam } from '../world/camera.js';
import { MOUTH, RING, WAY, OBSTACLES } from '../world/level.js';
import { FRONT } from '../world/front.js';
import { HOLLOW, HAREA, HDOOR, glassMan, onTrack } from '../world/hollow.js';
import { TENTS, TFIRE, GFIRE, STAKE, RIM, SALT, mouth } from '../world/tents.js';
import { PZ, C, P as pose, eClip } from '../actors/anim.js';
import { FX, shock, blood, breakGlass, clearGlass } from '../gfx/fx.js';
import { makeStretchers } from './stretchers.js';
import { CL } from '../actors/anim.js';
import { Extra } from '../actors/extra.js';
import { JI } from '../actors/rig.js';
import { LOOKS, TYPES, SQUAD, FACES } from '../actors/data.js';
import {
  STAGES, stage, LATER, later, TAP, live, actOne, glance, wy, wy3, takeOut, putAway, glow, beadShot, stroll, closeOn, pass, inYard, turnTo,
  march, layBlade, settled, panting, fr, fr3, LINE, SQ, SC, LF, SHOULDER, file, rallyAll, BOY, BOY_SCALE, BRO, OFF, SEAT, GSEAT, PRESS,
  ME, camp, drillWith, learned, teach, runTo, beside, km, buckler, graveSword, snapped, CPL, WREN, squad, te, te3, ho, ho3, deep,
} from './helpers.js';
import './chapters/forecourt.js';
import './chapters/halls.js';
import './chapters/door.js';
import './chapters/ascent.js';
import './chapters/road.js';
import './chapters/waystation.js';
import './chapters/caravan.js';

const breach = () => [rnd(-2.6, 2.6), rnd(29, 36)]; // out on the raiders' road, beyond the wall
const east = () => [rnd(22, 26), rnd(-4, -2)];

// Prologue 5: the muster, the next morning, in the same yard. He is brought out under guard: the officer
// holds him for a deserter, and the bout is how the sergeant means to find out: a man who runs once runs again, so he is
// tested by seeing whether he quits when it goes bad (review, 5 Dec 2026: the bout used to prove only that he could fight).
// It is fought with blunted steel (G.blunt): nothing bleeds, nobody dies, and a lost bout is simply fought
// again. Then he is put on the roll whether he likes it or not, and the clerk asks his name.
stage('muster', {
  checkpoint: true,
  async run(d) {
    ui.fade(1, 0); G.resetWorld({ site: 'way', sky: 'morning', muster: true, look: 'drifter', player: [...wy(1.5, -8.6), 0], corin: null });
    const P = G.player, ring = wy(1.5, -1.5); G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.calm = true; G.freezeAI = true; G.maxAtk = 1; G.blunt = true; playMusic('well', { cross: 2, fade: 3 }); preloadMusic('measure', 'flagstones'); // (it is already playing if he came here from the yard)
    // Two rounds (owner, Nov 2026: one bout was a few blows and over). First one of the line, then the sergeant
    // himself, who is harder and has a shield rush that a raised shield does not stop. Until his turn the sergeant
    // is an Extra at the ring's edge (an Enemy standing by could be locked on to and struck).
    const T1 = G.spawn('trooper', ...wy(1.5, 0.9), { spare: true, look: LF(1, TYPES.trooper.look) }); T1.face = PI; // (owner, 15 Dec 2026: he took the line's next face, and was sometimes a woman the sergeant then called "lad": now always the same young man)
    // (Owner, 8 Dec 2026: the first bout was a little too easy.) This one soldier is quicker and keener than the line's usual
    // (round three's two are left as they were: three at once is hard enough): more health, he closes in and gives less time
    // between attacks, his cut winds up quicker and runs on into the thrust more often.
    { const t = T1.type, [m0, m1] = t.moves; T1.type = { ...t, speed: 3.7, close: 0.3, press: 0.65, moves: [{ ...m0, wind: 0.5, rec: 0.6, chain: 0.5 }, { ...m1, wind: 0.42 }] }; T1.hp = T1.maxHp = 125; }
    const sgt = new Extra(TYPES.sergeant.look, ...wy(-1.2, 3.6), 2.6, { scale: TYPES.sergeant.scale }); sgt.watch = P;
    const off = new Extra(LOOKS.officer, ...wy(5.2, -6.2), 0.4), /* (owner, 6 Dec 2026: by the table from the start, turned to the ring and his sergeant; he used to stand before the yard hand with his back to the man asking his leave, then walk here) */ clerk = new Extra(LOOKS.clerk, ...wy(7.6, -9.3), 0, { scale: 0.96 }); clerk.watch = P;
    const co = []; for (const [a, r] of [[0.5, 6.8], [1.25, 6.8], [-0.6, 6.8], [-1.35, 5.6], [-2.3, 6.8]]) { const i = co.length, who = i === 0 ? 'hale' : i === 2 ? 'brann' : null; /* the first and third are Hale and Brann, whom the sergeant calls into the ring */ const e = new Extra(who ? SQ(who, LOOKS.soldier) : LOOKS.soldier, ring[0] + Math.sin(a) * r, ring[1] + Math.cos(a) * r, a + PI, /* the company, standing well back from the ring */ { scale: who ? SC(who) : 0.97 + Math.abs(a) * 0.02 }); e.watch = P; co.push(e); }
    const guards = [new Extra(LF(3, LOOKS.soldier), ...wy(0.4, -9.5), 0), new Extra(LF(7, LOOKS.soldier), ...wy(2.6, -9.5), 0)]; // his escort: the two who took his arms in the yard
    // The officer stands in front of him to put it to him (owner, Nov 2026: he used to speak from behind the camera, and on a
    // phone was never seen at all), so the first shot is the two of them side on, the guards behind, the clerk's table beyond.
    // ---- The bead, the second time (see takeOut): before anyone speaks. He has been held the night; he has it out, turning to
    // the light what he took off the dead man. It is dark. It lights, for a moment. He shuts his hand on it and looks up, out
    // past the gate: that is where it came from. So he goes where they send him, and "deserter" is his cover and not his cage.
    { P.place(...wy(-5.6, -8.4), 0); for (const g of guards) g.setVisible(false); const b = takeOut(P, 0, 0.01); beadShot(P, 9); ui.fade(0, 2.0); await d.wait(3.4); // (off by the west wall, on his own: the escort comes for him after)
      await glow(d, b, 1, 0.5); await d.wait(1.1); await glow(d, b, 0, 1.3); await d.wait(1.0);
      putAway(P, b, 0.6); P.lookY = -0.5; P.lookP = -0.12; await d.wait(1.5); ui.fade(1, 0.5); await d.wait(0.7); P.lookY = 0; P.lookP = 0; P.calm = true; P.place(...wy(1.5, -8.6), 0); for (const g of guards) g.setVisible(true); }
    off.watch = sgt; cam.shot(wy3(-4.2, 1.9, -8.9), wy3(1.75, 1.35, -7.4)); cam.shot(wy3(-3.6, 1.85, -8.7), wy3(1.75, 1.35, -7.4), 7); ui.fade(0, 1.2);
    await d.wait(1.8);
    // (Owner, 2 Dec 2026: the lines came up over a wide shot of everyone standing round the ring, and it was hard to tell who
    // was who.) Each line is on whoever says it, here and through the bout; then the yard, the ring and the walk to it.
    const on = (e, to, y) => () => closeOn(e, to, { inside: inYard, y, h: y && y < 1.3 ? y - 0.3 : undefined }); // (a kneeling man, head bowed, is shot from below his eyes, up under the brim: from standing height, and even from his eye level, it was the top of a helm)
    // The test, made plain (review, 6 Dec 2026): the gate stands open behind the ring through every round, so "he never once
    // looked for the gate" at the end pays off something the player has seen. The lieutenant's answer is a nod.
    await pass(d, 'Sergeant', "With your leave, sir: blunt steel, and leave the gate open. A man who runs once runs again.", on(sgt, off)); // (owner, 6 Dec 2026: the muster's talk goes by on its own; only the verdict waits for a tap)
    on(off, sgt)(); await d.wait(0.9); await d.tween(0.35, (u) => { off.lookP = 0.3 * Math.sin(u * PI / 2); }); await d.wait(0.15); await d.tween(0.45, (u) => { off.lookP = 0.3 * Math.cos(u * PI / 2); }); await d.wait(0.5);
    // (Owner, 6 Dec 2026: it cut from "Do it." straight to the soldier's line, already standing in the ring.) One high shot of the
    // yard: the soldier comes out of the company and walks into the ring from one side as the yard hand is walked to it from the
    // other; they stop a few paces apart; then his line, close.
    off.watch = P;
    T1.place(...wy(6.5, 2.5), -2.2);
    cam.shot(wy3(-7.0, 6.4, -10.5), wy3(2.0, 0.6, -1.2), 0, { lens: 1.0 }); cam.shot(wy3(-5.6, 5.4, -9.2), wy3(2.0, 0.8, -1.4), 8, { lens: 1.0 });
    guards[0].go(...wy(-0.6, -7.6), 1.8); guards[1].go(...wy(3.6, -7.6), 1.8); for (const g of guards) { g.watch = P; } // they walk him to the ring and stand off behind it
    { const in1 = march(d, T1, ...wy(1.5, 0.9), 1.9).catch(() => {}); await stroll(d, ...wy(1.5, -3.9), 2.0, 5); await in1; T1.vel.set(0, 0, 0); await turnTo(d, T1, T1.angleTo(P), 0.3); await d.wait(0.5); }
    await pass(d, 'Soldier', 'Whenever you like, yard hand.', on(T1, P));
    // (Owner, 6 Dec 2026: when he lost a bout nothing showed it; the fight just stopped.) Beaten, he goes down on one knee,
    // head down and heaving (the beaten soldiers' own `panting`, laid over his layer), seen low from his side with the man
    // who put him there standing over him; the line is said over his shoulder, up at that man; then he gets up.
    const floored = async (E, again, cover) => {
      G.freezeAI = true; P.controlEnabled = false; P.lock = null; G.boss = null; G.slow = 0.6; await settled(d, 0.6);
      P.state = 'cine'; P.calm = true; P.vel.set(0, 0, 0); P.face = P.angleTo(E); P.play(CL.kneel, 0.15); P.lookP = 0.4;
      const base = Object.getPrototypeOf(P).layer; P.layer = (c) => panting.call(P, base.call(P, c));
      E.vel.set(0, 0, 0); E.face = E.angleTo(P);
      const a = P.face, fx = Math.sin(a), fz = Math.cos(a), dE = Math.max(1.2, P.dist(E)); // his facing, toward the man
      // low, off his sword side and a little behind: him on his knee in the near half, the man standing over him beyond
      const tall = innerWidth < innerHeight, lat = tall ? 1.15 : 2.9, bk = tall ? 2.3 : 0.9; // (an upright phone sees about 35° across: from the side he fell out of the frame, so there it is from behind him, the two in depth)
      const side = (k) => { const cx = P.pos.x + Math.cos(a) * k * lat - fx * bk, cz = P.pos.z - Math.sin(a) * k * lat - fz * bk; return [cx, cz]; };
      const sd = [-1, 1].map(side).find(([x, z]) => G.level.height(x, z) < 0.5 && Math.abs(x - WAY[0]) < 10 && Math.abs(z - WAY[1]) < 11) || side(-1);
      const mid = [P.pos.x + fx * dE * 0.45, 0.95, P.pos.z + fz * dE * 0.45];
      cam.shot([sd[0], 0.8, sd[1]], mid, 0, { lens: 0.9 }); cam.shot([sd[0] + fx * 0.3, 0.76, sd[1] + fz * 0.3], mid, 2.2, { lens: 0.9 });
      await d.wait(1.5);
      // over his shoulder, from low behind him, up at the man who beat him
      const over = () => { const r = [Math.cos(a), -Math.sin(a)], k = ((sd[0] - P.pos.x) * r[0] + (sd[1] - P.pos.z) * r[1]) > 0 ? 0.7 : -0.7, bx = P.pos.x - fx * 1.7 + r[0] * k, bz = P.pos.z - fz * 1.7 + r[1] * k;
        cam.shot([bx, 1.15, bz], [E.pos.x, 1.45, E.pos.z], 0, { lens: 0.85 }); cam.shot([bx + fx * 0.15, 1.12, bz + fz * 0.15], [E.pos.x, 1.5, E.pos.z], 3, { lens: 0.85 }); };
      await pass(d, ...again, over);
      if (cover) await cover(); // (round three resets everyone behind a dip to black, with him still down)
      P.lookP = 0; delete P.layer; P.stop(0.9); await d.wait(cover ? 0.1 : 1.0);
      P.state = 'loco'; P.calm = false; P.hp = 100; P.st = 100;
    };
    // A round: fought until the other yields. Beaten, he is put down, gets up, and they go again.
    const round = async (E, again) => {
      P.calm = false; P.face = P.angleTo(E); cam.behind(); P.controlEnabled = true; G.freezeAI = false; G.boss = E; E.cd = 1.6;
      for (;;) {
        await d.until(() => E.hp <= 1 || P.hp <= 1); if (E.hp <= 1) break;
        await floored(E, again); // beaten: they go again (it goes by: no tap between tries)
        E.hp = E.maxHp; P.face = P.angleTo(E); cam.behind(); P.controlEnabled = true; G.boss = E; G.freezeAI = false; E.cd = 1.6;
      }
    };
    G.cinematic = false; ui.cinematic(false); playMusic('measure', { cross: 1.5, fade: 2 }); // the bout's own music: a contest, not a battle
    ui.objective('Make the soldier yield');
    await round(T1, ['Soldier', 'Up. Again.']);
    // The soldier yields, and the sergeant takes the ring. The change-over is behind a short dip to black.
    ui.objective(''); G.boss = null; G.slow = 0.8; await settled(d); P.controlEnabled = false; P.lock = null; P.calm = true; G.freezeAI = true;
    T1.stagDur = 1e9; T1.open = false; T1.set('stagger'); T1.vel.set(0, 0, 0); T1.trailOn = false; T1.yoff = 0; T1.play(CL.kneel, 0.3); T1.layer = panting;
    await d.wait(1.2);
    await pass(d, 'Soldier', "I yield. ...Sergeant, he's more than he looks.", on(T1, P, 1.0)); await pass(d, 'Sergeant', 'I have eyes. Out of the ring, lad.', on(sgt, T1));
    ui.fade(1, 0.5); await d.wait(0.7);
    T1.gone = true; sgt.setVisible(false); sgt.place(...wy(-9, 9.5), 0); /* out of everyone's way */ { const e = new Extra(LF(1, LOOKS.soldier), ...wy(-1.2, 3.6), 2.6); e.watch = P; } /* (the same man, back with the company) */
    const S = G.spawn('sergeant', ...wy(1.5, 0.9), { spare: true }); S.face = PI;
    P.place(...wy(1.5, -3.9), 0); P.hp = 100; P.st = 100; cam.behind(); ui.fade(0, 0.6); await d.wait(0.7);
    await pass(d, 'Sergeant', "Blunt steel. You'll still feel it tomorrow.", on(S, P));
    ui.objective('Make the sergeant yield');
    // His rush: called for here, every so often while he circles, and oftener once he is half beaten. The first
    // one comes with the one thing the player has not met before: a blow the shield will not stop.
    let rt = 5, told = false, pressed = false; const RUSH = TYPES.sergeant.moves[2];
    const offR = G.on((k) => { if (k === 'rush') rt = Math.max(rt, pressed ? 3 : 5); /* one he threw in answer to blows on his shield counts too */ if (k === 'rush' && !told) { told = true; const tip = 'His shield rush breaks a guard. Roll clear of it: a direction and {d}'; ui.tip(tip, () => P.state === 'roll'); d.wait(5).then(() => { if (ui._hint === tip) ui.hint(''); }, () => {}); } });
    const tick = d.every((dt) => {
      if (!pressed && S.hp < S.maxHp * 0.5) { pressed = true; S.phase2 = true; rt = Math.min(rt, 1.5); /* quicker on his feet, chains oftener, less time between attacks */ }
      if (G.freezeAI || G.talking || S.hp <= 1 || P.dead) return;
      if ((rt -= dt) <= 0 && S.state === 'circle' && P.dist(S) < 5.5) { rt = pressed ? rnd(4, 6) : rnd(7, 10); S.startMove(RUSH); }
    });
    await round(S, ['Sergeant', 'Yield? No. Again.']);
    // Round three (owner, Nov 2026: the sergeant was too easy to put down). Beaten, he will not yield: he calls two of
    // the line into the ring and gets up again, short of breath. Three at once, two of them may swing together. Each
    // one beaten to 1 hp yields where he stands (`kneelDown`: out of the fight and no longer a target); the soldiers
    // then get up and walk back to the line, the sergeant stays on his knees. A lost round is fought again, all three.
    G.slow = 0.8; ui.objective(''); ui.hint(''); G.boss = null; await settled(d);
    P.controlEnabled = false; P.lock = null; P.calm = true; G.freezeAI = true;
    const kneelDown = (e) => { e.dead = true; e.solid = e.fixed = true; /* still in the way: he could be walked through */ e.hold = true; e.stagDur = 1e9; e.open = false; e.set('stagger'); e.vel.set(0, 0, 0); e.trailOn = false; e.yoff = 0; e.play(CL.kneel, 0.3); e.yT = G.time; e.layer = panting; /* beaten and blown: he heaves for breath on his knees (owner, 6 Dec 2026) */ };
    kneelDown(S);
    await d.wait(1.2);
    await pass(d, 'Sergeant', 'On my knees is not the same as yielding.', on(S, P, 1.0)); await pass(d, 'Sergeant', 'Hale. Brann. In the ring.');
    const pair = [co[0], co[2]], spots = [wy(4.4, 0.2), wy(-1.4, 0.2)], /* each to the mark on his own side: they used to cross in front of the sergeant and bump */ home = pair.map((e) => [e.pos.x, e.pos.z]);
    pair.forEach((e, i) => e.go(...spots[i], 2.2, PI));
    cam.shot(wy3(-5.5, 3.2, -9.5), wy3(1.5, 1.2, 0.5)); cam.shot(wy3(-4.2, 2.6, -8.6), wy3(1.5, 1.2, 0.5), 5);
    await d.wait(2.2);
    // Three on one: the lieutenant asks it, the sergeant answers it (the one line of the round that is the test itself), and a nod.
    // (Owner, 6 Dec 2026: the silent look at the lieutenant read as a camera bug; he says it, and both lines go by on their own.)
    await pass(d, 'Sergeant', "He hasn't quit yet, sir. Let's see it go bad.", on(S, off, 1.0));
    { const t0 = G.time; await d.until(() => pair.every((e) => !e.to) || G.time - t0 > 4); }
    const HP3 = 0.55, TROOP = 72; let out = []; // he gets up with a little over half of himself; the two fresh ones are lighter than the first soldier
    const rise = (e) => { e.layer = null; e.dead = false; e.solid = e.fixed = false; e.hold = false; e.stagDur = 0.3; e.st = 0; e.stop(0.5); e.set('circle'); };
    const ready = () => { // the two soldiers become foes where they stand; the sergeant gets up
      const T = pair.map((x, i) => { x.setVisible(false); x.place(-200, -200 - i * 3, 0); const who = i ? 'brann' : 'hale', e = G.spawn('trooper', ...spots[i], { spare: true, look: SQ(who, TYPES.trooper.look), scale: SC(who) }); e.yoff = 0; e.set('circle'); e.face = PI; e.hp = e.maxHp = TROOP; e.home = home[i]; e.title = i ? 'BRANN' : 'HALE'; /* the two he will go on patrol with: the bar says who */ return e; });
      rise(S); S.hp = Math.round(S.maxHp * HP3); return [S, ...T];
    };
    let foes = ready(); await d.wait(0.6);
    playMusic('measure', { cross: 0.5, fade: 1 });
    const count = () => foes.filter((e) => e.dead).length;
    const obj = d.every(() => { if (!G.talking) ui.objective(`Make them yield (${count()}/3)`); });
    const walkOff = d.every(() => { for (const e of foes) if (e !== S && e.dead && !e.gone && G.time - e.yT > 1e9) { // (owner, 6 Dec 2026: nobody walks off now; a beaten man stays on his knees until all three have yielded, then they get up together: below) // a yielded soldier gets up and goes back to the line
      e.gone = true; const x = new Extra(e.type.look, e.pos.x, e.pos.z, e.face, { scale: e.type.scale }); x.play(CL.kneel, 0, CL.kneel.dur); x.stop(0.6); x.go(...e.home, 1.8); x.watch = P; out.push(x); } });
    G.maxAtk = 2;
    for (;;) {
      P.calm = false; P.face = P.angleTo(S); cam.behind(); P.controlEnabled = true; G.freezeAI = false; G.boss = S; foes.forEach((e, i) => { e.cd = 1.4 + i * 0.9; });
      ui.objective('Make them yield (0/3)');
      await d.until(() => { for (const e of foes) if (!e.dead && e.hp <= 1) { kneelDown(e); if (e === S) G.boss = null; } return foes.every((e) => e.dead) || P.hp <= 1; });
      if (foes.every((e) => e.dead)) break;
      { let near = S, nd = 1e9; for (const e of foes) if (!e.dead && P.dist(e) < nd) { nd = P.dist(e); near = e; } // the one standing over him
        await floored(near, ['Sergeant', 'Again. All of you.'], async () => {
          ui.fade(1, 0.5); await d.wait(0.6); // behind a dip to black, everyone back to their marks
          for (const e of foes) if (e !== S) e.gone = true;
          for (const x of out) { x.setVisible(false); x.place(-200, -220, 0); } out = [];
          foes = ready(); S.place(...wy(1.5, 0.9), PI); P.place(...wy(1.5, -3.9), 0); P.lock = null; }); }
      cam.behind(); ui.fade(0, 0.6); await d.wait(0.6);
    }
    obj(); walkOff(); G.maxAtk = 1;
    // He yields. The clerk's table.
    tick(); offR(); G.slow = 0.8; ui.objective(''); ui.hint(''); G.boss = null; playMusic('well', { cross: 3, fade: 4 }); await settled(d); // and the yard's again for the clerk's table; it runs on under the Act I cards
    P.controlEnabled = false; P.lock = null; P.calm = true; G.freezeAI = true; G.cinematic = true; ui.cinematic(true);
    if (!S.dead) kneelDown(S);
    // All three get up, one after another, and stand where they are, blown: heads down, heaving (the breath stays on them: `panting`).
    await d.wait(0.8); foes.forEach((e, i) => d.wait(i * 0.45).then(() => { e.stop(1.0); return turnTo(d, e, e.angleTo(P), 0.8); }).catch(() => {})); await d.wait(2.0);
    if (innerWidth < innerHeight) on(S, P)(); // (an upright phone: the two-shot's middle is the empty ground between them, so it is his alone)
    else { const dx = P.pos.x - S.pos.x, dz = P.pos.z - S.pos.z, l = Math.hypot(dx, dz) || 1, mx = (P.pos.x + S.pos.x) / 2, mz = (P.pos.z + S.pos.z) / 2;
      cam.shot([mx - (dz / l) * 3.4, 1.5, mz + (dx / l) * 3.4], [mx, 1.1, mz]); cam.shot([mx - (dz / l) * 3.0, 1.4, mz + (dx / l) * 3.0], [mx, 1.1, mz], 5); }
    await d.wait(1.4);
    await pass(d, 'Sergeant', 'Enough. I yield. ...He never once looked for the gate, sir.');
    // Then on the officer for his answer: from the ring's side of him, picked clear of the fighters and the company,
    // since the fight can end anywhere in the ring.
    { const ax = (P.pos.x + S.pos.x) / 2 - off.pos.x, az = (P.pos.z + S.pos.z) / 2 - off.pos.z, a0 = Math.atan2(ax, az), at = (a, r) => [off.pos.x + Math.sin(a) * r, off.pos.z + Math.cos(a) * r];
      const ok = ([x, z]) => Math.abs(x - WAY.x) < 10 && Math.abs(z - WAY.z) < 11 && [P, S, ...G.extras].every((e) => e === off || Math.hypot(e.pos.x - x, e.pos.z - z) > 1.3);
      const a = [0.45, -0.45, 0.85, -0.85, 0, 1.2, -1.2].map((k) => a0 + k).find((k) => ok(at(k, 3.0))) ?? a0 + 0.45;
      const [x0, z0] = at(a, 3.0), [x1, z1] = at(a, 2.6), look = [off.pos.x, 1.55, off.pos.z];
      cam.shot([x0, 1.7, z0], look); cam.shot([x1, 1.65, z1], look, 4); }
    await d.wait(0.4);
    await d.talk([['Lieutenant', "Then he is a soldier. ...And I'm short of soldiers. Put him on the roll."]]);
    // The clerk's table (owner, 2 Dec 2026: no walk over to it, and no "Name?" / "Write whatever you like": straight to the
    // clerk and "Posting, sir?"). Each line on whoever says it.
    clerk.watch = off; off.watch = clerk; await d.wait(0.3);
    // (Owner, 16 Dec 2026: in the last shots the three stood blown all round him, crowding him.) As the clerk speaks they step
    // out of the ring, still heaving: Hale and Brann back to their places in the company, the sergeant to his lieutenant's
    // shoulder, on the side away from the clerk's table. Until now they were foes (they had to be struck); they become Extras on
    // the cut to the clerk, who is shot from the ring's side, so the change is behind the camera. Their breath slows as they go.
    const stepOut = () => {
      const looks = [[TYPES.sergeant.look, TYPES.sergeant.scale], [SQ('hale', TYPES.trooper.look), SC('hale')], [SQ('brann', TYPES.trooper.look), SC('brann')]], marks = [wy(5.6, -4.4), home[0], home[1]];
      foes.forEach((e, i) => { e.gone = true; e.setVisible(false); const x = new Extra(looks[i][0], e.pos.x, e.pos.z, e.face, { scale: looks[i][1] }); x.watch = P; x.pant = 1;
        d.wait([0.9, 0.2, 0.5][i]).then(() => x.go(...marks[i], 1.3)).catch(() => {}); d.tween(12, (u) => { x.pant = 1 - 0.45 * u; }).catch(() => {}); });
    };
    await pass(d, 'Clerk', 'Posting, sir?', () => { on(clerk, off)(); stepOut(); }); await pass(d, 'Lieutenant', 'With us. The Third Company, on the wells.', on(off, clerk)); await pass(d, 'Clerk', '...Poor devil.', on(clerk, off)); // (muttered: it goes by)
    // (Review, 5 Dec 2026: from the kick to here everything was done to him, and the act ended on someone who had chosen
    // nothing since the yard.) The lieutenant looks round at him, and he meets it: he turns to him and gives one nod. He has
    // had the shard out this morning, so the player knows why he goes; this is him saying he will. No words.
    off.watch = P; clerk.watch = P; await d.wait(0.5);
    await turnTo(d, P, P.angleTo(off), 0.7);
    // Side on to him, a little toward the lieutenant, so his head and the nod are in profile (from the lieutenant's side the
    // lieutenant's own shoulder filled the frame); whichever side is inside the yard and clear of people.
    { const a = P.face, fx = Math.sin(a), fz = Math.cos(a), clear = ([x, z]) => inYard(x, z) && [off, clerk, sgt, ...G.extras].every((e) => Math.hypot(e.pos.x - x, e.pos.z - z) > 1.4);
      const at = (sd, k) => [P.pos.x + fz * sd * k + fx * 0.9, P.pos.z - fx * sd * k + fz * 0.9], sd = [1, -1].find((v) => clear(at(v, 2.4))) ?? 1, look = [P.pos.x + fx * 0.3, 1.55, P.pos.z + fz * 0.3];
      cam.shot([...at(sd, 2.4)].flatMap((v, i) => i ? [1.65, v] : [v]), look, 0, { lens: 0.9 }); cam.shot([...at(sd, 2.1)].flatMap((v, i) => i ? [1.62, v] : [v]), look, 4, { lens: 0.9 }); }
    await d.wait(1.5);
    P.lookP = 0.32; await d.wait(0.45); P.lookP = 0; await d.wait(1.3); // (lookP is eased, so this is a nod and not a snap)
    // (Owner, 6 Dec 2026: the turn to look at the gate and the cut to black read as nothing.) The posting is the button; then the
    // camera draws slowly back and up from behind him, until he is one small figure in the ring of the company, and it fades.
    { const a = P.face, dx = Math.sin(a), dz = Math.cos(a), at = (k, y) => [P.pos.x - dx * k, y, P.pos.z - dz * k], look = [P.pos.x + dx * 1.5, 1.3, P.pos.z + dz * 1.5];
      cam.shot(at(2.4, 1.9), look, 0, { lens: 0.85 }); cam.shot(at(7.5, 4.6), look, 8, { lens: 0.85, ease: 'io' }); await d.wait(3.0); ui.fade(1, 3.2); await d.wait(3.4); }
  },
});
// Raiders getting up out of the sand at these points; `marks` sets some of them on the soldiers instead of on him.
const ambush = (list, marks = []) => list.map(([kind, x, z], i) => { const e = G.spawn(kind, ...fr(x, z), { rise: true }); if (marks[i]) e.mark = marks[i]; return e; });
// The corporal's last moments against the trough (the picket): his hand off the wound and out to the boy kneeling at his side.
const REACH = pose({ neck: [0.2, 0.45, 0.05], shL: [-0.75, 0, -0.35], elL: [-0.35], haL: [0.2] }, PZ.sit);
const BOWED = pose({ spine: [0.46], chest: [0.16], neck: [0.3], shR: [-0.82, 0, -0.26], elR: [-0.4], shL: [-0.82, 0, 0.26], elL: [-0.4] }, PZ.kneelBy); // and bowed over him once he has gone, the hands left where they were
const HAUL = pose({ spine: [0.3], chest: [0.08], neck: [-0.15], shR: [-0.75, 0, -1.15], elR: [-0.35], haR: [0.2] }, PZ.sit); // (the beacon) leaning forward off the rock, his right arm out for the boy at his side to get under (for a right arm, out is -z)
const javelins = (d, who) => d.every(() => { // (owner, 28 Nov 2026: it used to come up at the first javelin thrown at anyone, often while he was fighting someone else; now only as a thrower's arm goes back at him)
  const P = G.player; if (G.seenJav || !P.controlEnabled || G.cinematic || G.talking || !G.enemies.some((e) => !e.dead && !e.mark && e.state === 'wind' && e.mv && e.mv.throw)) return;
  // (owner, 6 Dec 2026: what to do about one is taught to Corin at the picket's sunrise; here, only how to see it coming)
  G.seenJav = true; const tip = 'Javelin! The red mark around you shows where the throw is coming from';
  ui.tip(tip, () => false).then(() => { ui.say(who, 'Javelins! Shields up!', 2.6); return d.wait(5); }).then(() => { if (ui._hint === tip) ui.hint(''); }, () => {});
});
stage('patrol', {
  checkpoint: true, cards: true, // it opens on the Act I cards: main.js leaves the music playing under them
  async run(d) {
    ui.fade(1, 0); G.resetWorld({ site: 'front', look: 'ranker', player: [...fr(1.2, -43.2), 0.5], corin: null }); G.carry = null;
    const P = G.player, L = G.level; G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.calm = true; G.freezeAI = true; G.maxAtk = 2; preloadMusic('flagstones', 'granite');
    if (!G.seenFront) { G.seenFront = true; await d.chronicle('The Western Watch', [
      'The Third Company held the last wells before the open dunes. Two years before, it was where a man was sent to grow old.', // (owner, 2 Dec 2026: what the sergeant used to tell him at the well, asked "Any theories?", is told here)
      'Then the desert people, who had traded at those wells for a hundred years, began to raid them. Caravans first. Then whole yards.',
      'They grew bolder every day, and nobody in the company knew what had angered them.',
      '<em>The well at the edge of the dunes.</em>',
    ], TAP); ui.chronClose(); }
    actOne(); forgetMusic();
    // (owner, Nov 2026: the morning used to wear on as they went, in two ten-second runs of the sun after each fight, and every shadow
    // on the field swung round while he watched. The hour now only changes behind a black screen: at the beacon, before the corporal's scene.)
    const sgt = new Extra(TYPES.sergeant.look, ...fr(3.6, -39.4), 0, { scale: TYPES.sergeant.scale }); sgt.watch = P;
    { const e = new Extra({ ...LINE, shield: undefined, weapon: 'none' }, ...fr(7.96, -37.2), Math.atan2(6.4 - 7.96, -38.2 + 37.2) + 0.18, { scale: 0.98 }); e.unbound = true; e.play(C(0.1, [0, SEAT(0.98, 'lean')]), 0.01); e.live = { k: 0.8, seed: 8.2 }; } // one of the picket, on a log at the fire (standing beside it, he and the fire made a pocket that Brann stuck in as he set out)
    const [hale, brann] = file([[...fr(-0.6, -40.6), 1.9], [...fr(0.4, -38.6), 2.3]]);
    camp(d, 'day', { // (drafts) he has been here nine days
      cook: [['Cook', "Up to the beacon? Take a heel of bread off the table. I'll not have it said I sent a man out empty."]],
      dice: [['Soldier', 'In or out? ...Out, then. Mind my light.']],
      wheel: [['Soldier', "The sand gets in the edge. You'll be doing this every night, same as me."], [ME, 'I know.']],
      lookout: [['Sentry', "Not a thing moving out there since first light. Three days of that now. I don't like it."]],
      water: [['Soldier', 'Twenty buckets for the trough, and the sun drinks half of it.']],
    });
    // The briefing (owner, 6 Dec 2026: it was five taps). Timed, three set-ups, and the problem is seen before it is explained:
    // first a long lens from the lookout's stones, over the rise, to the beacon standing on its rock with no smoke over it.
    const B = fr3(28, 13, 53);
    cam.shot(fr3(9.1, 2.05, -36.0), B, 0, { lens: 0.42 }); cam.shot(fr3(9.1, 1.95, -35.5), B, 9, { lens: 0.38 }); ui.fade(0, 2.4);
    await d.wait(2.6); P.face = P.angleTo(sgt);
    await pass(d, 'Sergeant', "Dark three days now. I sent three men up there. None came back.");
    await d.wait(0.4);
    await pass(d, 'Sergeant', 'Hale. Brann. Find out why. Take the yard hand.', () => { cam.shot(fr3(0.9, 1.75, -44.9), [sgt.pos.x, sgt.pos.y + 1.55, sgt.pos.z]); cam.shot(fr3(1.0, 1.7, -44.5), [sgt.pos.x, sgt.pos.y + 1.55, sgt.pos.z], 6); }); // over his shoulder, at the sergeant
    await pass(d, 'Hale', "Him? He's been with us nine days.", () => { cam.shot(fr3(2.4, 1.6, -41.6), [hale.pos.x, hale.pos.y + 1.5, hale.pos.z]); cam.shot(fr3(2.2, 1.6, -41.9), [hale.pos.x, hale.pos.y + 1.5, hale.pos.z], 5); });
    await pass(d, 'Sergeant', 'And he put you both on your backs on the first. Go.');
    G.cinematic = false; ui.cinematic(false); P.calm = false; P.face = 0; cam.behind(null, 0.8); P.controlEnabled = true; G.freezeAI = false;
    // A place is reached inside its pillar of light (owner, 28 Nov 2026: the next thing used to start a few metres past it), or
    // on going by it (`past`).
    const reach = (x, z, past, r = 2.6) => d.until(() => Math.hypot(P.pos.x - FRONT.x - x, P.pos.z - FRONT.z - z) < r || (past && past()));
    const GOAL = 'Find out why the beacon is dark'; // the mission is what he carries (owner, 6 Dec 2026); the ways to it are only steps
    ui.objective(GOAL); L.marker(...fr(8, -12.5));
    // The top of the rise, where the ways part: the riverbed north, the open shelf east. He won't take them into the riverbed
    // with the high ground unlooked at (owner's idea, 28 Nov 2026: use the side ground first, and meet the javelins there, alone,
    // so the tip about them comes when one is really aimed at him). Said in passing: nothing to tap.
    await reach(8, -12.5, () => P.pos.z > FRONT.z - 9); L.marker(null);
    ui.say(ME, "That riverbed's a trap waiting to happen. We go the long way, east.", 4.4); // (owner, 6 Dec 2026: his call alone; Hale's pushback was cut)
    ui.objective('Look over the high ground to the east'); L.marker(...fr(30, -15.5));
    await glance(d, ...fr(30, -15.5), { hold: 1.5 }); // (owner, 2 Dec 2026: the objective changed while he was still looking north, and it wasn't clear the way had) the camera turns to the new way, and back
    await reach(30, -15.5, () => P.pos.x > FRONT.x + 33 || P.pos.z > FRONT.z - 1); L.marker(null); // (or he went down the riverbed anyway: they get up all the same, and come to him)
    // Nothing happens in sight of the picket (owner, 6 Dec 2026: the first ambush got up a few metres past the stakes, with a
    // dozen of the line looking on and nobody coming). Every point a raider gets up at below was checked by line of sight from
    // the lookout's stones, the gap in the stakes, the fire and the tents: the rise hides them all. The shelf east of the crest
    // and the low ground below it are out of view; the crest itself is not.
    // The trap: the two throwers on the shelf are the bait. When the second one goes down, the rest get up round the patrol, two of
    // them on the side toward the riverbed, so the way back west is shut. One fight that gets worse, where there were two.
    const offJ = javelins(d, 'Brann');
    const w0 = ambush([['skirmisher', 44, -9], ['skirmisher', 41.5, -17.5]]);
    actOne(true); SFX.tele(); ui.say('Brann', 'Up there! In the sand!', 2.6); for (const e of w0) e.cd = rnd(1.2, 2); // (direction pass: no cut to them. Of the ambushes only the riverbed's, which needs its ground shown, keeps its glance)
    ui.objective('Run the throwers down');
    await d.until(() => w0.filter((e) => !e.dead).length <= 1);
    await d.until(() => live() === 0 || w0.some((e) => !e.dead && P.dist(e) < 3.5)); // as the last one is caught, or falls
    {
      const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), me = [P.pos.x - FRONT.x, P.pos.z - FRONT.z];
      const pick = (pool, n, got) => { for (const p of pool) { if (got.length >= n) break; if (near(p, me) > 6.5 && got.every((q) => near(p, q) > 5)) got.push(p); } return got; }; // (out of his reach as they get up, and not in a clump)
      const west = pick([[28, -12], [30, -17], [32, -8], [36, -12]], 2, []), all = pick([[46, -14], [48, -8], [44, -4], [42, -13], [50, -12], [38, -16], [34, -19], [36, -12]], 5, west.slice());
      for (const p of [[28, -12], [30, -17], [32, -8], [36, -12], [46, -14], [48, -8], [44, -4], [42, -13], [50, -12], [38, -16], [34, -19]]) if (all.length < 5 && near(p, me) > 4 && all.every((q) => near(p, q) > 2.5)) all.push(p); // (never fewer than five)
      const kinds = ['raider', 'raider', 'runner', 'raider', 'raider'];
      const w1 = ambush(all.map((p, i) => [kinds[i], ...p]), [null, null, hale, brann]); // (the rest find their own fights, Enemy.share)
      SFX.tele(); ui.say('Hale', "It's a trap! They're all around us!", 2.6); for (const e of w1) e.cd = rnd(1.4, 2.4); // (no glance: the shout turns the player round)
    }
    ui.objective('Cut them down');
    await d.until(() => live() === 0); await d.wait(0.9); rallyAll();
    ui.objective('Follow the dry riverbed north'); L.marker(...fr(-9, 4));
    // Why the riverbed after all (owner, 6 Dec 2026): they knew a patrol would keep out of it, so they waited up here; now the
    // high ground is spent and it is the only way left. Passing lines, as they walk (cut short by a fight or a scene).
    let chatEnd = G.time; { let t = 0; for (const [who, text] of [['Hale', 'They knew we would keep out of the riverbed.'], ['Brann', "Then there'll be more of them waiting up this way."], [ME, 'Back down the riverbed, then. Watch the banks.']]) { const dur = 1.6 + text.length * 0.05; d.wait(t).then(() => { if (!G.talking && !G.cinematic && !live()) ui.say(who, text, dur); }, () => {}); t += dur + 0.5; } chatEnd = G.time + t; }
    // At the riverbed's mouth, out of sight of the picket: one of the line, face down with a javelin in his back, his head toward
    // home. Nobody says who he was. Hale goes and kneels by him; the camera holds a beat, low, and they go on.
    const RUN = [-4, 2]; // (on the riverbed's level floor: on the slope above it he lay flat across a hill and seemed to float)
    const runner = new Extra({ ...LINE, hair: 0x5a4030 }, ...fr(...RUN), PI - 0.35, { scale: 0.98 }); runner.idle = null; runner.lie(C(0.1, [0, PZ.prone]), true);
    { const g = new T.Group(), wood = km(0x6e4e30), sh = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 1.3, 6), wood); sh.position.y = 0.6; const fl = new T.Mesh(new T.BoxGeometry(0.006, 0.06, 0.16), km(0x8a3226)); fl.position.set(0, 1.15, 0.04); g.add(sh, fl);
      const [jx, jz] = fr(RUN[0] + Math.sin(PI - 0.35) * 0.62, RUN[1] + Math.cos(PI - 0.35) * 0.62); g.position.set(jx, G.level.height(jx, jz) + 0.2, jz); g.rotation.set(-0.7, PI - 0.35, 0, 'YXZ'); g.traverse((m) => { m.castShadow = true; }); G.prop(g); } // in his back, leaning back the way it came
    await d.until(() => (Math.hypot(P.pos.x - runner.pos.x, P.pos.z - runner.pos.z) < 6.5 && G.time > chatEnd) || (P.pos.z > FRONT.z + 5.5 && P.pos.x < FRONT.x - 5)); // (the talk on the way finishes first: the beat is silent)
    if (Math.hypot(P.pos.x - runner.pos.x, P.pos.z - runner.pos.z) < 7 && !live()) {
      await settled(d, 1); P.controlEnabled = false; P.calm = true; G.cinematic = true; ui.cinematic(true); G.freezeAI = true; L.marker(null); ui.hideDialogue();
      P.face = P.angleTo(runner); P.stop(0.4);
      const by = fr(RUN[0] + 1.0, RUN[1] + 0.35), hk = hale.dist(runner) < 30;
      const gy = G.level.height(runner.pos.x, runner.pos.z);
      cam.shot(fr3(RUN[0] - 2.75, 0.8, RUN[1] - 0.75), [runner.pos.x + 0.45, gy + 0.5, runner.pos.z - 0.05], 0, { lens: 0.8 }); cam.shot(fr3(RUN[0] - 2.55, 0.72, RUN[1] - 0.95), [runner.pos.x + 0.5, gy + 0.55, runner.pos.z - 0.1], 6.5, { lens: 0.76 }); // low, side on to him (his head toward home), from the side Hale is not on
      if (hk) { hale.setMode('cine'); await march(d, hale, ...by, hale.dist(runner) > 8 ? 5.2 : 2.8); hale.vel.set(0, 0, 0); /* (march leaves him moving, and in 'cine' nothing brakes him: he walked on up the riverbed) */ hale.stop(0.2); hale.face = hale.angleTo(runner); hale.play(C(0.1, [0, pose({ spine: [0.3], chest: [0.1], neck: [0.3], shR: [-0.95, 0, 0.15], elR: [-0.35] }, PZ.kneelBy)]), 0.6); }
      if (hk) { await d.wait(1.2); const t = "He's one of the three the sergeant sent up."; ui.say('Hale', t, 1.6 + t.length * 0.05); await d.wait(1.6 + t.length * 0.05 + 0.4); } else await d.wait(3.2); // (owner, 6 Dec 2026: who he was, said by the one kneeling, in passing)
      if (hk) { hale.play(C(0.1, [0, PZ.guard]), 0.7); await d.wait(0.6); hale.setMode('battle'); }
      G.freezeAI = false; G.cinematic = false; ui.cinematic(false); P.calm = false; cam.behind(null, 0.8); P.controlEnabled = true;
      L.marker(...fr(-9, 4));
    }
    // The riverbed. Both ends at once, and out of the pocket on its west bank.
    await reach(-9, 4, () => P.pos.z > FRONT.z + 5.5 && P.pos.x < FRONT.x - 5); L.marker(null);
    // Brann is the one the Breaker goes for (owner, 6 Dec 2026: "I'm sticking close to him" was said, not shown; it plants that
    // Brann dies close to him, Act II). Cut on the rise, he goes down to one knee under it; if the yard hand cuts down whoever is
    // over him, Brann gets up, looks at him, and from then on walks at his shoulder. Nothing is said.
    brann.hp = Math.min(brann.hp, brann.maxHp * 0.45);
    const w2 = ambush([['raider', -16.5, 19], ['bulwark', -14.5, 23.5], ['runner', -3, -1.5], ['runner', -24.5, 10], ['raider', -27, 8], ['raider', -5, -4], ['skirmisher', -22, 13], ['skirmisher', -12, 26]], [hale, brann]);
    let over = [], saved = false;
    const offDown = G.on((k, e) => {
      if (k === 'allyDown' && e.ally === brann) over = G.enemies.filter((f) => !f.dead && f.dist(brann) < 4.5);
      else if (k === 'kill' && brann.out && over.includes(e.enemy) && G.time < (e.enemy.mineT || 0) && e.enemy.dist(brann) < 5 && P.dist(brann) < 6) saved = true; // (mineT: the yard hand cut him in the last six seconds)
    });
    G.freezeAI = true; SFX.tele(); ui.say('Hale', "They're at both ends! Back to back!", 3.5);
    await glance(d, ...fr(-15.5, 21), { hold: 1.7 }); G.freezeAI = false; for (const e of w2) e.cd = rnd(0.8, 2.2);
    ui.objective('Cut your way out of the riverbed');
    await d.until(() => live() === 0); await d.wait(0.9);
    if (typeof offDown === 'function') offDown();
    if (saved && P.dist(brann) < 9) { // (owner, 6 Dec 2026: only if he is still near Brann when the fight ends; from across the riverbed the getting up and the nod read oddly) his look, and the nod; he walks in at the shoulder in play
      await settled(d, 1); P.controlEnabled = false; P.calm = true; G.cinematic = true; ui.cinematic(true); G.freezeAI = true;
      const down = brann.out; brann.setMode('cine'); brann.out = false; brann.hp = brann.maxHp * 0.6; if (down) brann.play(C(0.1, [0, PZ.kneel]), 0.01); P.face = P.angleTo(brann); P.stop(0.3);
      brann.face = brann.angleTo(P); closeOn(brann, P, { r: 2.7, y: down ? 1.1 : 1.45, dur: 4 }); // on Brann, from in front: he gets up looking at the man who cut down the one over him
      await d.wait(0.5); if (down) { brann.play(C(1.3, [0, PZ.kneel], [1.3, PZ.guard, 'io']), 0.2); await d.wait(1.5); } else await d.wait(0.6);
      brann.play(C(1.1, [0, PZ.guard], [0.4, pose({ neck: [0.38], spine: [0.08] }, PZ.guard), 'io'], [1.1, PZ.guard, 'io']), 0.2); await d.wait(1.3);
      brann.setMode('battle'); G.freezeAI = false; G.cinematic = false; ui.cinematic(false); P.calm = false; cam.behind(null, 0.8); P.controlEnabled = true;
    }
    brann.slot = SHOULDER; rallyAll();
    ui.objective(GOAL); L.marker(...fr(-6, 31));
    await reach(-6, 31, () => P.pos.z > FRONT.z + 31.5, 3); L.marker(null);
    offJ(); G.carry = { hale, brann, run: G.runId };
  },
});

stage('beacon', {
  checkpoint: true,
  async run(d) {
    const P = G.player, L = G.level; let hale, brann;
    if (G.carry && G.carry.run === G.runId && L.site === 'front') { ({ hale, brann } = G.carry); } // straight on from the riverbed, still under the morning's sky
    else { ui.fade(1, 0); G.resetWorld({ site: 'front', sky: ['day', 'dusk'], look: 'ranker', player: [...fr(-8.5, 29.5), 0.7], corin: null }); [hale, brann] = file([[...fr(-10.5, 28), 0.7], [...fr(-9, 27), 0.7]], true); cam.behind(); ui.fade(0, 0.8); }
    G.carry = null; G.maxAtk = 2; actOne(true); ui.objective(''); ui.hint('');
    // Under the rock: what is left of the patrol. Two on their feet with their backs to it, the corporal down, one more who can climb.
    const foot = fr(18.4, 42.8), post = (name, x, z, f, o, sc = 0.98) => { const a = G.enlist({ soldier: true, name, look: { ...LINE, ...o }, scale: sc, at: [...fr(x, z), f] }); a.post = [...fr(x, z), f]; a.hp = a.maxHp = 150; return a; };
    const p1 = post('SOLDIER', 15.4, 41.6, -2.2, FACES[4]), wren = post('WREN', 19.6, 40.2, 2.8, SQUAD.wren, SC('wren'));
    const corp = new Extra({ ...LINE, weapon: 'none', shield: undefined, ...BRO }, ...fr(18.2, 44.0), -2.6); corp.play(C(0.1, [0, PZ.sit]), 0.01);
    // Corin (story, 16 Nov 2026): the corporal's kid brother and his runner, a boy, on his knees beside him. Nobody's target.
    // Everything in the scenes here is placed from where the corporal sits (owner, 6 Dec 2026: the shots wanted revisiting): `a` across
    // his front (+ is the boy's side), `n` out from him, away from the rock. The rock is behind him, so no camera has n < 0.
    const CF = -2.6, ux = Math.sin(CF), uz = Math.cos(CF), at = (a, n) => [corp.pos.x - uz * a + ux * n, corp.pos.z + ux * a + uz * n], c3 = (a, n, y) => { const [x, z] = at(a, n); return [x, L.height(x, z) + y, z]; };
    const eye = (c, h) => [c.pos.x, L.height(c.pos.x, c.pos.z) + h, c.pos.z];
    // Corin (story, 16 Nov 2026): the corporal's kid brother and his runner, a boy, on his knees at his side with both hands on the wound,
    // leaning his weight into it (owner, 6 Dec 2026: more physically animated; he used to kneel behind him against the rock, still)
    const boy = new Extra(BOY, ...at(0.85, 0.3), 0, { scale: BOY_SCALE, name: 'CORIN' }); boy.face = boy.angleTo(corp); boy.play(C(0.1, [0, PRESS]), 0.01); boy.work = { kind: 'press', t0: G.time + 1.4 };
    const shove = () => { boy.work = { kind: 'press', t0: G.time }; }; // (a hard push, then on as before)
    const turnHead = (e, to, dur = 0.5, p = e.lookP) => { const y0 = e.lookY, p0 = e.lookP, y1 = to == null ? 0 : clamp(wrap(e.angleTo(to) - e.face), -1.1, 1.1); return d.tween(dur, (u) => { const k = u * u * (3 - 2 * u); e.lookY = lerp(y0, y1, k); e.lookP = lerp(p0, p, k); }).catch(() => {}); }; // (an Extra's head is applied as set: tween it)
    snapped(...at(-0.75, 0.75), 0.9, true); // the javelin they pulled out of him, broken, beside him (owner, 6 Dec 2026: so the boy's "that's what killed him" at the picket has been seen)
    corp.unbound = boy.unbound = true; // (they sit inside the obstacle below: confined, the boy was pushed out to its edge, a metre off his brother)
    OBSTACLES.push({ x: (corp.pos.x + boy.pos.x) / 2, z: (corp.pos.z + boy.pos.z) / 2, r: 1.15 }); // (owner, 6 Dec 2026: raiders stuck on the wounded man and the boy; walkers steer round them now. setSite lays the list afresh)
    G.spawn('raider', ...fr(11.5, 39.5)).mark = p1; G.spawn('raider', ...fr(14, 36.5)).mark = p1; G.spawn('raider', ...fr(21, 35.5)).mark = wren; G.spawn('bulwark', ...fr(24, 38.5)).mark = wren; G.spawn('runner', ...fr(9, 44));
    G.spawn('raider', ...fr(4, 38)); G.spawn('runner', ...fr(26, 34)); G.spawn('skirmisher', ...fr(8, 52)); G.spawn('skirmisher', ...fr(31, 37));
    await settled(d, 1); ui.say('Hale', "There, under the rock! They're still standing.", 4);
    await glance(d, ...foot, { from: fr3(1.5, 2.6, 34.5), y: 1.6, hold: 2.4 });
    ui.objective('Reach the patrol under the beacon');
    await d.until(() => live() === 0); await d.wait(0.8); rallyAll(); await settled(d);
    // The corporal. They cut the stair; he could not get anyone up to light it.
    P.controlEnabled = false; P.lock = null; P.calm = true; G.cinematic = true; ui.cinematic(true); G.freezeAI = true; ui.objective('');
    ui.fade(1, 0.5); await d.wait(0.6); // (wherever the fight ended, they would be standing in the shot)
    L.setSky('day', 'dusk'); L.setDawn(0); // the day has gone on (unseen: the sun is never moved in view, except slowly through the hold)
    // Marks (owner, 6 Dec 2026: the shots revisited). He stands out in front of the corporal, a little to the side away from the boy;
    // Wren is on the boy's side, Hale and Brann behind him, the other soldier at the rock's edge on watch, looking out.
    const MARKS = [[hale, -2.7, 3.7], [brann, -1.8, 5.0], [p1, -3.2, -0.3, CF], [wren, 1.7, 2.4]];
    const toMarks = () => { P.place(...at(-0.4, 2.6), 0); P.face = P.angleTo(corp); P.state = 'loco'; P.stop(0.1);
      for (const [a, x, n, f] of MARKS) { if (!G.allies.includes(a)) continue; a.rally(); a.place(...at(x, n), 0); a.face = f ?? a.angleTo(corp); a.post = [...at(x, n), a.face]; a.set('loco'); a.stop(0.1); } };
    // Four held set-ups, as at the picket. CORP: the corporal close from his open side, the boy beyond him at his wound, facing us;
    // KID: nearer the boy, the corporal's shoulder at the edge; HIM: up at the yard hand from beside the corporal; WREN: her, from by him.
    const hold = (p0, p1_, look, secs, lens = 0.8) => { cam.shot(p0, look, 0, { lens }); cam.shot(p1_, look, secs, { lens: lens * 0.96 }); };
    const WIDE = () => { const [bx, bz] = L.front.beacon, bd = Math.hypot(bx - corp.pos.x, bz - corp.pos.z), ex = (bx - corp.pos.x) / bd, ez = (bz - corp.pos.z) / bd; // from out beyond them, looking toward the beacon: the group small under the butte, the tower over it
      const pt = (k, s, y) => { const x = corp.pos.x - ex * k + ez * s, z = corp.pos.z - ez * k - ex * s; return [x, L.height(x, z) + y, z]; };
      hold(pt(9, 2.4, 1.6), pt(8.4, 2.2, 1.55), [corp.pos.x + ex * 2, corp.pos.y + 2.6, corp.pos.z + ez * 2], 10, 1.1); };
    const CORP = () => hold(c3(-2.3, 1.75, 0.95), c3(-2.15, 1.65, 0.93), eye(corp, 0.75), 8);
    const KID = () => hold(c3(-0.95, 1.25, 0.6), c3(-0.9, 1.18, 0.6), eye(boy, 0.66), 7, 0.78); // (at his eye level: from above, the hat's brim hid his face)
    const HIM = () => hold(c3(0.25, 0.45, 0.72), c3(0.28, 0.5, 0.74), eye(P, 1.5), 7);
    const WREN = () => hold(c3(-0.1, 1.0, 1.15), c3(-0.05, 1.05, 1.15), eye(wren, 1.5), 7);
    toMarks(); WIDE(); ui.fade(0, 0.7); await d.wait(2.4);
    // Most of it goes by on its own (owner, 6 Dec 2026: as at the muster). One line waits: the question put to him.
    CORP(); turnHead(corp, P, 0.6); turnHead(boy, P, 0.4, -0.15); await d.wait(0.5);
    await pass(d, 'Corporal', "Three of you? I'd have sent for thirty, if anyone could've got out.");
    KID(); shove(); turnHead(boy, corp, 0.35, -0.2); await d.wait(0.3);
    await pass(d, 'Corin', "Stop talking. You're bleeding through it again.");
    CORP(); turnHead(boy, null, 0.6, 0.25); turnHead(corp, boy, 0.8); await d.wait(0.9);
    await pass(d, 'Corporal', 'My runner. ...And my brother.');
    turnHead(corp, P, 0.6); turnHead(boy, P, 0.7, -0.1); await d.wait(0.7); turnHead(boy, null, 0.5, 0.25); // he looks up at the stranger for that, and back down
    // the stair they broke, up the rock to the tower: from low by the boy, looking up it, as the corporal's head goes up
    { const [bx, bz] = L.front.beacon; cam.shot(c3(1.6, 1.4, 0.55), [bx, L.front.top + 7, bz], 0, { lens: 0.85 }); cam.shot(c3(1.55, 1.3, 0.6), [bx, L.front.top + 9, bz], 7, { lens: 0.85 }); turnHead(corp, null, 0.8, -0.35); }
    await pass(d, 'Corporal', "They broke the stair the first night. We can't get up to light it, and they won't let us leave.");
    CORP(); turnHead(corp, P, 0.6, 0);
    await pass(d, 'Corporal', "Dark, the company takes this rock for lost. Lit, they know we're still holding it, and they come.");
    WREN(); turnHead(boy, wren, 0.5, -0.1);
    await pass(d, 'Wren', 'I can climb it.');
    // (owner, 14 Dec 2026: the corporal's "And yesterday there was no one to keep them off you" was cut as bicker; he turns
    // straight to the yard hand)
    HIM(); turnHead(corp, P, 0.7); turnHead(boy, null, 0.6, 0.25); shove(); await d.wait(0.5);
    await d.talk([['Corporal', 'You. Can you watch our backs while she climbs?']], { duck: false }); // (owner, 6 Dec 2026: the music dipping for it alone read oddly)
    await d.wait(0.6);
    await pass(d, ME, "Climb. I'll keep them off you.");
    CORP(); turnHead(boy, P, 0.5, -0.12);
    await pass(d, 'Corporal', '...Well. You heard him, Wren. Go.');
    // She goes round the rock to climb it (an Extra from here: she is out of the fight). The boy watches her go, then back to the wound.
    { const i = G.allies.indexOf(wren); G.allies.splice(i, 1); wren.dispose(); const w = new Extra({ ...SQ('wren'), weapon: 'none', shield: undefined }, wren.pos.x, wren.pos.z, wren.face, { scale: SC('wren') }); w.go(...at(2.9, 0.6), 3.4);
      d.until(() => w.fixed).then(() => { w.go(...fr(20.6, 45.4), 3.4); return d.until(() => w.fixed); }).then(() => w.setVisible(false), () => {}); turnHead(boy, w, 0.5, -0.2); d.wait(1.8).then(() => { turnHead(boy, null, 0.6, 0.25); shove(); }, () => {}); }
    cam.shot(fr3(12, 2.4, 36), [L.front.beacon[0], L.front.top + 6, L.front.beacon[1]], 2.5); await d.wait(2.6);
    { const b = takeOut(P, 0, 0.5); beadShot(P, 5); await d.wait(0.9); await glow(d, b, 1, 0.6); await d.wait(1.3); putAway(P, b, 0.4); await d.wait(0.4); } // the bead (see takeOut): his hand has gone to it, and it is lit. They are coming
    G.cinematic = false; ui.cinematic(false); P.calm = false; cam.behind(); P.controlEnabled = true; G.freezeAI = false; hale.post = [...fr(13.6, 43.6), -1.6]; brann.post = [...fr(21.4, 39.4), 2.4];
    // The hold: about seventy seconds of it, as the light goes. They come out of the sand north and east of the basin, more of
    // them as it goes on, and some go for the soldiers. Nothing counts while he is away from the rock.
    const H = (G.hold = { progress: 0, far: false }); ui.holdBar(true); let spawnT = 1.2, brutes = 0; const SECS = 70;
    const from = () => (Math.random() < 0.5 ? [rnd(3, 14), rnd(60, 72)] : [rnd(34, 45), rnd(33, 41)]);
    const stop = d.every((dt) => {
      const far = Math.hypot(P.pos.x - foot[0], P.pos.z - foot[1]) > 17;
      if (!far && !P.dead) H.progress = Math.min(1, H.progress + dt / SECS); L.setDawn(H.progress);
      if (far !== H.far) { H.far = far; ui.hint(far ? 'Get back to the rock!' : ''); }
      ui.objective('Hold the rock until the beacon is lit');
      // (owner, Nov 2026: with three of the line beside him it was too easy: more at once, sooner, javelin throwers from a
      // fifth of the way in, and a second Breaker near the end)
      spawnT -= dt; const cap = 5 + Math.floor(H.progress * 4);
      if (spawnT <= 0 && live() < cap && H.progress < 0.97) {
        spawnT = lerp(3.2, 1.7, H.progress); const u = H.progress, r = Math.random(), jav = G.enemies.filter((e) => !e.dead && e.kind === 'skirmisher').length;
        const kind = (u > 0.5 && brutes < 1) || (u > 0.82 && brutes < 2) ? (brutes++, 'brute') : u > 0.18 && r < 0.22 && jav < 2 ? 'skirmisher' : u > 0.3 && r < 0.42 ? 'bulwark' : u > 0.12 && r < 0.7 ? 'runner' : 'raider';
        const e = G.spawn(kind, ...fr(...from()), { rise: true }), up = G.allies.filter((a) => !a.out);
        if (kind !== 'brute' && kind !== 'skirmisher' && up.length && Math.random() < 0.35) e.mark = up[(Math.random() * up.length) | 0]; // some are sent at the line; the rest pick their own fights (Enemy.share)
      }
    });
    await d.until(() => H.progress >= 1);
    stop(); ui.holdBar(false); G.hold = null; ui.hint(''); ui.objective('');
    // It burns. Out in the dunes they see it too, and break off; and the company, to the south, will have seen it.
    await settled(d, 1); P.controlEnabled = false; P.lock = null; P.calm = true; P.inv = 1e6; G.cinematic = true; ui.cinematic(true); ui.letterbox(true);
    // (Owner, 6 Dec 2026: show it being lit.) Close under the head of the tower: sparks in the iron basket, a small flame, and it
    // climbs to the full fire in a couple of seconds. Then the wide.
    { const [bx, bz] = L.front.beacon, y = L.front.top + 9.45, p = new T.Vector3(bx, y + 0.3, bz); cam.shot([bx + 6.0, y - 2.2, bz + 7.0], [bx, y + 0.9, bz], 0, { lens: 0.75 }); cam.shot([bx + 5.4, y - 2.0, bz + 6.3], [bx, y + 1.3, bz], 5, { lens: 0.75 });
      await d.wait(0.9); for (let i = 0; i < 3; i++) { FX.sparks.emit(p, 7, 2.2, 0xffb060, 0.7, { up: 1.5 }); await d.wait(0.28); }
      L.front.light(true, 0.06); SFX.flame(); await d.tween(2.4, (u) => L.front.light(true, 0.06 + 0.94 * u * u)); await d.wait(0.6); }
    SFX.boom(); G.shake = 0.2; for (const e of G.enemies) e.flee(); actOne(); preloadMusic('watch'); // the picket's track, for the night that follows
    // (audit) one wide, low and well back: the fire catching against the dusk at the top of the frame, and across the bottom of it the raiders running
    { const [bx, bz] = L.front.beacon, mx = (P.pos.x + bx) / 2, mz = (P.pos.z + bz) / 2, a = Math.atan2(bx - P.pos.x, bz - P.pos.z), dx = Math.sin(a), dz = Math.cos(a), at = (k, y) => { const x = P.pos.x - dx * k + dz * 3, z = P.pos.z - dz * k - dx * 3; let h = L.height(x, z); for (let i = 1; i <= 12; i++) h = Math.max(h, L.height(x + (P.pos.x - x) * i / 12, z + (P.pos.z - z) * i / 12)); return [x, h + y, z]; };
      cam.shot(at(15, 1.5), [mx, L.front.top * 0.55, mz], 0, { lens: 1.25 }); cam.shot(at(13.5, 1.5), [mx, L.front.top * 0.6, mz], 7, { lens: 1.25 }); }
    await d.wait(4.2); rallyAll(); G.freezeAI = true;
    ui.fade(1, 0.6); await d.wait(0.7); ui.letterbox(false);
    MARKS[0] = [hale, 1.8, 2.9]; MARKS[1] = [brann, 2.9, 4.0]; // (after the fire Hale and Brann stand where Wren was)
    toMarks(); boy.lookY = 0; boy.lookP = -0.5; corp.lookY = 0; corp.lookP = -0.3; // (both looking up at it)
    // from low beside the boy, up the rock to the fire on the tower
    { const [bx, bz] = L.front.beacon; cam.shot(c3(1.9, 1.5, 0.5), [bx, L.front.top + 8, bz], 0, { lens: 0.85 }); cam.shot(c3(1.85, 1.45, 0.55), [bx, L.front.top + 8.5, bz], 8, { lens: 0.85 }); }
    ui.fade(0, 0.8); await d.wait(1.6);
    await pass(d, 'Corporal', "It's burning. The company will have seen it.");
    CORP(); turnHead(corp, P, 0.8, 0); turnHead(boy, corp, 0.7, -0.1); await d.wait(0.4);
    // (Owner, 15 Dec 2026: the credit after the fire, Hale's "That was him, Corporal", the shot of him turned from it and "I'll be
    // telling the captain about you", talked like a win while the man saying it is bleeding to death; cut. The corporal says only that
    // they are all going home, to him, and the boy, pressing the wound, says what everyone can see: not him. The thanks is at the trough.)
    await pass(d, 'Corporal', 'Everyone under this rock is walking home.');
    await d.wait(0.7);
    KID(); shove(); turnHead(boy, corp, 0.35, -0.15);
    await pass(d, 'Corin', "You're not walking anywhere. You've bled through it again.");
    // he has the boy get him up: the boy lets go, stands, gets in under his arm and takes the weight; the corporal leans forward off the rock
    CORP(); turnHead(corp, boy, 0.6, 0.1);
    pass(d, 'Corporal', "Help me up, runner. ...Slowly. It's a long walk to the well.").catch(() => {});
    await d.wait(1.0); boy.work = null; boy.lookY = 0; boy.lookP = 0; boy.stop(0.9); await d.wait(1.0);
    corp.play(C(0.1, [0, HAUL]), 1.4); await d.wait(1.4); // he puts his arm out to the boy
    boy.work = { kind: 'lift', t0: G.time }; await d.wait(0.8); // who bends in under it, and heaves as it goes dark
    ui.fade(1, 1.8); await d.wait(2.0); P.inv = 0;
  },
});

stage('picket', {
  checkpoint: true,
  async run(d) {
    const P = G.player, L = G.level, FIRE = [6.4, -38.2];
    const loc = (a, n) => [2.85 + 0.92 * a + 0.39 * n, -41.0 - 0.39 * a + 0.92 * n]; // from where the corporal sits: a along the trough, n out from it toward the fire
    const toFire = (x, z) => Math.atan2(FIRE[0] - x, FIRE[1] - z);
    // ---- Direction (owner, 4 Dec 2026: the picket was long, clicky and chattering, and didn't mourn; "say more with less").
    // Nobody passes a remark tonight or this morning: the company are people here by what they do (Hale's head follows him in,
    // Brann won't look up, Wren on her knees at her hands). The corporal says four things. He dies on screen, without a word: the
    // music goes out, there is only the fire, and the two standing over him bow their heads.
    const take = () => { P.controlEnabled = false; P.lock = null; P.calm = true; G.cinematic = true; ui.cinematic(true); ui.objective(''); L.marker(null); ui.hideDialogue(); };
    const give = () => { G.cinematic = false; ui.cinematic(false); ui.letterbox(false); P.calm = false; cam.behind(); P.controlEnabled = true; };
    const sit = (look, x, z, scale, name, kind, turn, seed) => { const e = new Extra(look, ...fr(x, z), toFire(x, z) + turn, { scale, name }); e.unbound = true; e.play(C(0.1, [0, SEAT(scale, kind)]), 0.01); e.live = { k: 0.7, seed }; return e; };
    const at = (e, who) => { e.lookY = clamp(wrap(e.angleTo(who) - e.face), -0.9, 0.9); }; // a seated one turns his head, not his body
    const eye = (c, h = 1.45) => [c.pos.x, c.pos.y + h, c.pos.z], c3 = (a, n, y) => { const [x, z] = loc(a, n); return fr3(x, y, z); };
    const tall = innerWidth < innerHeight; // (a phone held upright sees about 35° across: the night's set-ups and the grave's two-shot have their own framing there)

    // ---- the night
    ui.fade(1, 0); G.resetWorld({ site: 'front', sky: 'night', look: 'ranker', player: [...fr(3.6, -23.5), PI], corin: null, quiet: true }); G.carry = null; G.freezeAI = true; take(); ui.letterbox(true);
    L.front.light(true, 0.6); // the beacon they lit, still burning on its rock in the north
    playMusic('watch', { cross: 3, fade: 3 }); // (owner, Nov 2026) "A Brother's Final Watch", from the walk in to the corporal, through his death and the morning; loops
    const corp = new Extra({ ...OFF, ...BRO }, ...fr(...loc(0, 0)), 0.4); corp.unbound = true; corp.play(C(0.1, [0, PZ.sit]), 0.01); // against the trough, facing the fire
    blood(new T.Vector3(corp.pos.x, corp.pos.y + 0.25, corp.pos.z), new T.Vector3(Math.sin(0.4), 0, Math.cos(0.4)), 1, true); // (owner left it to me, 6 Dec 2026: yes, a dark pool under him: the wound is why this scene exists)
    snapped(...fr(...loc(0.55, 0.8)), 1.4, true); // and the javelin that made it, snapped, by the pool
    const boy = new Extra(BOY, ...fr(...loc(0.95, 0.25)), 0, { scale: BOY_SCALE, name: 'CORIN' }); boy.unbound = true; boy.face = boy.angleTo(corp); boy.play(C(0.1, [0, PRESS]), 0.01);
    boy.work = { kind: 'press', t0: G.time - 3 }; boy.lookP = 0.25; // (he has been pressing on the wound since the rock: the same hands as the beacon's)
    const sgt = new Extra(TYPES.sergeant.look, ...fr(...loc(-2.4, 2.1)), 0, { scale: TYPES.sergeant.scale }); sgt.face = sgt.angleTo(corp); sgt.lookP = 0.2;
    camp(d, 'night'); // the lookout, and one who can't sleep; no lines tonight
    const fh = sit(SQ('hale', OFF), 7.96, -37.2, SC('hale'), 'HALE', 'lean', 0.18, 1.3), fb = sit(SQ('brann', OFF), 8.24, -38.0, SC('brann'), 'BRANN', 'clasp', -0.22, 4.1);
    fb.lookP = 0.3; // (he doesn't look up)
    const wren = new Extra(SQ('wren', OFF), ...fr(6.5, -40.0), toFire(6.5, -40.0) - 0.5, { scale: SC('wren'), name: 'WREN' }); // on her knees, apart, at her hands
    wren.unbound = true; wren.play(C(0.1, [0, pose({ spine: [0.3], neck: [0.3], shL: [-0.55, 0, -0.4], elL: [-1.3], shR: [-0.55, 0, 0.4], elR: [-1.3], haR: [0.6] }, PZ.kneelBy)]), 0.01); wren.live = { k: 1.2, seed: 3.4 };
    const heads = d.every(() => { if (P.dist(fh) < 6) at(fh, P); else fh.lookY *= 0.97; }); // Hale's head follows him as he goes by
    // One take: down out of the dark over the stakes, across the sleeping picket to the trough, and in behind him.
    cam.shot(fr3(1.4, 6.2, -14.0), fr3(3.0, 0.6, -41.0)); cam.shot(fr3(3.9, 2.3, -20.6), fr3(3.0, 0.9, -41.0), 10); ui.fade(0, 3.0);
    await d.wait(9.4); give(); // the bars go as he is handed over
    ui.objective('Go to the corporal'); L.goal(corp.pos.x, corp.pos.z); // (the HUD's pointer only; quiet: no flash)
    await d.until(() => P.dist(corp) < 2.6);
    L.marker(null); await settled(d, 1); take(); ui.letterbox(true); heads();
    // (owner, 6 Dec 2026: the lines before the death were six taps, and the boy only knelt. Now they go by on their own, and the
    // boy is at the wound the whole time: he looks up at whoever comes or speaks, shakes his head at "fourteen", leans into the wound
    // when he talks back, and when his brother goes he shoves at him, and stops, and bows over him.)
    const turnHead = (e, to, dur = 0.5, p = e.lookP) => { const y0 = e.lookY, p0 = e.lookP, y1 = to == null ? 0 : clamp(wrap(e.angleTo(to) - e.face), -1.1, 1.1); return d.tween(dur, (u) => { const k = u * u * (3 - 2 * u); e.lookY = lerp(y0, y1, k); e.lookP = lerp(p0, p, k); }).catch(() => {}); }; // (an Extra's head is applied as set: tween it)
    const shove = () => { boy.work = { kind: 'press', t0: G.time }; };
    const no = (e, dur = 1.1) => { const y0 = e.lookY; return d.tween(dur, (u) => { e.lookY = y0 + 0.2 * Math.sin(u * PI * 4) * (1 - u); }).catch(() => {}); };
    turnHead(boy, P, 0.7, -0.05); d.wait(2.2).then(() => turnHead(boy, null, 0.9, 0.25), () => {}); // the boy looks up at who has come, and back down to his hands
    await stroll(d, ...fr(...loc(-0.85, 1.75)), 1.6, 5); await turnTo(d, P, P.angleTo(corp), 0.4); // (at his right hand: the boy is at his left, and the front is left open for the camera)
    // four set-ups, held: the three of them from along the trough; the corporal close; the boy; and up at him from the corporal
    P.state = 'cine'; P.noLayer = true; P.play(C(0.1, [0, PZ.kneelBy]), 0.9); await d.wait(1.0); // down on one knee at his side, at his height
    const WIDE = () => { if (tall) { cam.shot(c3(-0.15, 4.6, 1.25), c3(-0.05, 0.6, 0.7), 0, { lens: 1.0 }); cam.shot(c3(-0.15, 4.4, 1.22), c3(-0.05, 0.6, 0.7), 12, { lens: 0.96 }); return; } // (upright: from out front, all three across it)
      cam.shot(c3(1.4, 3.4, 1.0), c3(-0.2, 0.6, 0.85), 0, { lens: 0.8 }); cam.shot(c3(1.3, 3.1, 0.98), c3(-0.2, 0.6, 0.85), 12, { lens: 0.75 }); };
    const CORP = () => { cam.shot(c3(0.9, 1.5, 0.85), eye(corp, 0.78), 0, { lens: 0.8 }); cam.shot(c3(0.85, 1.4, 0.84), eye(corp, 0.78), 8, { lens: 0.76 }); };
    const KID = () => { if (tall) { cam.shot(c3(0.3, 2.3, 0.85), c3(0.85, 0.3, 0.65), 0, { lens: 1.0 }); cam.shot(c3(0.32, 2.2, 0.83), c3(0.85, 0.3, 0.65), 7, { lens: 0.96 }); return; } // (upright: further out, from the open ground before them: the near one only had his arm)
      cam.shot(c3(-0.15, 1.35, 0.78), c3(0.95, 0.25, 0.74), 0, { lens: 0.8 }); cam.shot(c3(-0.1, 1.3, 0.76), c3(0.95, 0.25, 0.74), 7, { lens: 0.76 }); }; // (from his brother's open side, at the boy's eye level: from behind him all we had was his back)
    const HIM = () => { cam.shot(c3(0.05, 0.25, 0.7), eye(P, 1.0), 0, { lens: 0.8 }); cam.shot(c3(0.08, 0.3, 0.68), eye(P, 1.0), 7, { lens: 0.76 }); };
    WIDE(); await d.wait(1.8);
    corp.play(C(0.1, [0, PZ.sitUp]), 1.2); await d.wait(1.0);
    await pass(d, 'Corporal', '...There he is.', () => turnHead(boy, corp, 0.6, -0.2)); // (the boy's head comes up at his brother's voice)
    CORP(); turnHead(corp, boy, 0.9); turnHead(boy, null, 1.0, 0.2); await d.wait(1.4); // he looks at the boy before he says it
    await pass(d, 'Corporal', "He's fourteen. He told them sixteen to follow me out here.");
    KID(); await turnHead(boy, corp, 0.4, -0.18); no(boy); await d.wait(0.7); shove(); // up at his brother's face, shaking his head
    await pass(d, 'Corin', "Don't. Don't say it like it's done.");
    CORP(); turnHead(corp, P, 0.8); turnHead(boy, P, 0.7, -0.1); await d.wait(0.9); // and both of them look at him (owner: the line on the one who says it)
    await pass(d, 'Corporal', 'You kept us alive on that rock.');
    await d.wait(0.4);
    await pass(d, 'Corporal', 'Keep him alive.');
    HIM(); await d.wait(1.6); // then on him, and nothing, then:
    await pass(d, ME, '...As long as I can.');
    KID(); turnHead(boy, corp, 0.6, -0.15); await d.wait(0.5); shove(); await d.wait(0.6); // back to his brother, his weight in his hands
    await pass(d, 'Corin', 'I want you to get up.');
    // the death, without a word: his hand finds the boy's, and lets go. One clip, one breath: no seam between the reach and the fall.
    if (tall) { cam.shot(c3(0.55, 3.0, 0.9), c3(0.45, 0.15, 0.6), 0, { lens: 1.0 }); cam.shot(c3(0.55, 2.8, 0.86), c3(0.45, 0.15, 0.6), 10, { lens: 0.95 }); } else // (upright: square on to the two of them, the hand between)
    cam.shot(c3(1.15, 2.7, 0.78), c3(0.5, 0.15, 0.62), 0, { lens: 0.8 }); if (!tall) cam.shot(c3(1.1, 2.45, 0.74), c3(0.5, 0.15, 0.62), 10, { lens: 0.74 }); // from in front of the boy's side: the hero kneels just out of it
    { const sg = new Float32Array(REACH.length); for (let i = 0; i < sg.length; i++) sg[i] = (REACH[i] + PZ.sitDead[i]) / 2; // halfway down: he starts to go (easing in), then settles (easing out) at the same speed
      corp.play(C(8.2, [0, REACH], [3.4, REACH], [5.4, sg, 'i'], [8.2, PZ.sitDead, 'o']), 1.8); }
    turnHead(corp, boy, 1.6); // the head comes round to the boy with the hand
    boy.work = null; turnHead(boy, corp, 0.9, -0.28); // the boy goes still under it, and looks up at his face
    await d.wait(3.2);
    musicVol(0.07, 3.5); // and the music all but goes out with him: the fire, and almost nothing else
    turnHead(corp, null, 3.4); // and goes, as the body does
    await d.wait(1.2); boy.work = { kind: 'shake', t0: G.time }; // the boy shoves at him: get up
    await d.wait(3.6); boy.work = null; boy.play(C(0.1, [0, BOWED]), 2.2); turnHead(boy, null, 2.4, 0.5); // and stops, and bows over him, his hands still on the wound
    await d.wait(2.4);
    // (owner, 12 Dec 2026: the men getting up off the log one at a time held the scene long after the death.) Only the two who
    // stand over him: from behind the trough, high, over the boy and his brother, at the two of them facing it with the fire
    // beyond, the yard hand on his knee and the sergeant behind him bow their heads, the music starts back, and it fades. (From
    // the corporal's side the yard hand's helm filled the frame; from along the trough they were backs.) Upright, on the two.
    if (tall) { cam.shot(c3(-0.6, -2.2, 2.1), c3(-1.25, 1.9, 1.15), 0, { lens: 1.06 }); cam.shot(c3(-0.6, -2.0, 2.05), c3(-1.25, 1.9, 1.15), 8, { lens: 1.03 }); }
    else { cam.shot(c3(-0.4, -2.2, 2.2), c3(-0.3, 1.6, 0.95), 0, { lens: 0.8 }); cam.shot(c3(-0.4, -2.0, 2.15), c3(-0.3, 1.6, 0.97), 8, { lens: 0.77 }); }
    G.beat = 'bow'; await d.wait(0.6);
    P.lookP = 0.5; await d.wait(0.5); turnHead(sgt, corp, 1.8, 0.6); musicVol(1, 9, true); // (it is still coming in under the fade, and runs on into the morning)
    await d.wait(3.0); ui.fade(1, 2.4); await d.wait(2.8); P.lookP = 0; P.noLayer = false; P.state = 'loco'; // "A Brother's Final Watch" runs on into the morning

    // ---- the morning: the grave, and the boy gone up the rise
    const GR = (lx, lz) => [-4.6 + lx * Math.cos(0.25) + lz * Math.sin(0.25), -52.4 - lx * Math.sin(0.25) + lz * Math.cos(0.25)]; // the grave's own frame (front.js): along it, and out from its side
    G.resetWorld({ site: 'front', sky: 'morning', look: 'ranker', player: [...fr(...GR(0.2, 1.45)), PI + 0.25], corin: null, quiet: true }); G.freezeAI = true; take(); ui.letterbox(true);
    L.front.light(true, 0.16); // burnt low on its rock, still smoking
    // On the grave, his sword, and his buckler against the cairn (owner, 6 Dec 2026). The boy has both on the pan, after the crest:
    // that is where his come from (owner, 12 Dec 2026: the scene of him taking them up was cut for pace; the fade covers it).
    G.prop(graveSword()); { const bk = G.prop(buckler()), [bx, bz] = GR(-1.08, -0.5), [tx, tz] = GR(0.9, -2.6); bk.position.set(...fr3(bx, 0.3, bz)); bk.lookAt(...fr3(tx, 1.9, tz)); }
    const sg = new Extra(TYPES.sergeant.look, ...fr(...GR(-1.25, 1.4)), PI + 0.4, { scale: TYPES.sergeant.scale }); sg.lookP = 0.3;
    // (owner, 16 Nov 2026: he should be some way off, and found.) Out past the stakes, at the top of the rise, sitting, looking north to the beacon.
    const K = [9.0, -12.0], kid = new Extra(BOY, ...fr(...K), 0.17, { scale: BOY_SCALE, name: 'CORIN' }); kid.unbound = true; kid.play(C(0.1, [0, GSEAT(BOY_SCALE, 'hug')]), 0.01); kid.lookP = -0.15; kid.live = { k: 0.5, seed: 6.2 };
    L.front.camp({ grave: true }); camp(d, 'day'); // the camp goes about its morning, and nobody says anything to him
    { const [a, b] = tall ? GR(-0.45, -2.2) : GR(0.5, -2.0), [c, e] = tall ? GR(-0.5, 1.35) : GR(-0.4, 1.2), k = tall ? 1.1 : 0.8; cam.shot(fr3(a, 0.5, b), fr3(c, 1.1, e), 0, { lens: k }); cam.shot(fr3(a, 0.62, b), fr3(c, 1.15, e), 12, { lens: k * 0.95 }); } // (upright: square on and wider, or the sergeant was cut in half) // low, past the cairn and his helm, up at the two of them
    ui.fade(0, 2.6); await d.wait(2.9); // (owner, 12 Dec 2026: the three lines stay; the air round them is cut)
    // (owner, 6 Dec 2026: nothing after the death waits for a tap, as nothing before it does)
    await pass(d, 'Sergeant', "The boy's yours now."); await d.wait(0.6); await pass(d, ME, "I don't know what I can give him."); await pass(d, 'Sergeant', "He isn't asking for anything.");
    // he doesn't say where: he looks, and we see
    await d.wait(0.4); sg.lookP = -0.05; sg.faceTo = sg.angleTo(kid); await d.wait(1.2);
    cam.shot(fr3(0.5, 4.2, -46.0), eye(kid, 0.5), 0, { lens: 0.26 }); cam.shot(fr3(0.5, 4.2, -46.0), eye(kid, 0.6), 6, { lens: 0.24 }); // on the long lens, up through the camp to a small figure on the crest
    await d.wait(3.6);
    give(); ui.objective('Find Corin'); L.goal(...fr(...K)); // the HUD's pointer after 20 s, as everywhere (friends' note); the beam still waits 40
    { const t0 = G.time; let shown = false; const late = d.every(() => { if (!shown && G.time - t0 > 40) { shown = true; L.marker(...fr(...K)); } });
      await d.until(() => P.dist(kid) < 3.2); late(); }
    await settled(d, 1); take(); ui.letterbox(true);
    // he sits down beside him, and they look at the beacon
    const kf = kid.face, sx = Math.sin(kf), cz = Math.cos(kf), SP = [kid.pos.x - cz * 1.15, kid.pos.z + sx * 1.15];
    await stroll(d, ...SP, 1.4, 5); await turnTo(d, P, kf, 0.5);
    P.state = 'cine'; P.noLayer = true; P.play(C(0.1, [0, GSEAT(1, 'rest')]), 1.4); await d.wait(1.6);
    const BX = L.front.beacon[0], BZ = L.front.beacon[1], MX = (kid.pos.x + SP[0]) / 2, MZ = (kid.pos.z + SP[1]) / 2, MY = L.height(MX, MZ), bd = Math.hypot(BX - MX, BZ - MZ), ux = (BX - MX) / bd, uz = (BZ - MZ) / bd;
    const rear = () => [MX - ux * 6.5, Math.max(L.height(MX - ux * 6.5, MZ - uz * 6.5), MY) + 1.9, MZ - uz * 6.5], ahead = [MX + ux * 30, rear()[1] - 2.6, MZ + uz * 30]; // behind the two of them, along the line to the beacon
    cam.shot(rear(), ahead, 0, { lens: 1.0 }); { const b = rear(); cam.shot([b[0] - ux * 0.9, b[1] + 0.15, b[2] - uz * 0.9], ahead, 14, { lens: 1.0 }); } // two small figures, and the fire his brother died to keep lit
    await d.wait(3.0);
    await pass(d, 'Corin', "I'll do what you tell me. Because he asked.");
    await d.wait(2.0);
    await pass(d, 'Corin', '...He was better than you.'); await d.wait(0.8); await pass(d, ME, 'He was.');
    // (owner, 12 Dec 2026: from here the boy got up, gave him the water line and left him sitting; then a fade, the next sunrise at
    // the well, the kit laid down and taken up, and the walk out: minutes before anything happened. Now the crest goes straight into
    // it, on the same held shot: he answers the promise with the first thing he tells him, the boy asks for javelins without taking
    // his eyes off the beacon, and the man gets up and goes down the rise, and the boy after him. The first lesson opens on the pan.)
    await d.wait(1.6); P.lookY = clamp(wrap(P.angleTo(kid) - P.face), -0.9, 0.9); P.lookP = 0.15; await d.wait(0.7); // (his head comes round to the boy)
    await pass(d, ME, "If I'm going to keep you alive, you need to learn to defend yourself.");
    await d.wait(1.0); await pass(d, 'Corin', '...Then teach me javelins.'); await d.wait(0.5); await pass(d, 'Corin', "That's what killed him.");
    await d.wait(0.8); P.lookY = 0; P.lookP = 0; P.stop(1.2); await d.wait(1.3); P.noLayer = false; P.state = 'loco'; // up
    { const a = P.angleTo(kid); P.lookY = clamp(wrap(a - P.face), -0.9, 0.9); P.lookP = 0.35; } await d.wait(0.5); // down at him
    await pass(d, ME, 'Follow me.');
    // He goes back down the rise past the lens on his own side, and the boy looks round after him, gets up and goes after him; the
    // camera gives ground ahead of them. (Owner, 12 Dec 2026: he stopped short before the fade: it should go with them walking.
    // His mark is well beyond where the fade ends, and the boy is on his way before it starts.)
    { const px = -uz, pz = ux, s = Math.sign((SP[0] - kid.pos.x) * px + (SP[1] - kid.pos.z) * pz) || 1, b = rear(); P.lookY = 0; P.lookP = 0;
      stroll(d, SP[0] - ux * 14 + px * s * 2.4, SP[1] - uz * 14 + pz * s * 2.4, 1.4, 14).catch(() => {});
      cam.shot([b[0] - ux * 5.5, b[1] + 0.9, b[2] - uz * 5.5], ahead, 6.5, { lens: 1.0 }); // (3.5 m back, he was cropped at the frame's edge as it faded)
      await d.wait(0.9); turnHead(kid, P, 0.8, -0.05); await d.wait(0.9); kid.live = null; kid.stop(0.9); await d.wait(0.9);
      kid.lookY = 0; kid.lookP = 0; kid.go(kid.pos.x - ux * 13 + px * s * 1.2, kid.pos.z - uz * 13 + pz * s * 1.2, 1.5); }
    await d.wait(1.0); stopMusic(4); ui.fade(1, 2.2); await d.wait(2.6); P.walk = null; // (his brother's music goes out with the scene)
  },
});

// 'lesson' ("the first lesson"; split off the picket, owner, 6 Dec 2026: the picket was getting long). The javelin drill on the
// pan, the morning of the burial, straight on from the crest. Its own chapter: the grief ends with the picket, this is the boy
// starting to learn, and a retry or a chapter pick starts here instead of replaying the corporal's death.
stage('lesson', {
  checkpoint: true,
  async run(d) {
    const P = G.player, L = G.level, tall = innerWidth < innerHeight; ui.fade(1, 0);
    const take = () => { P.controlEnabled = false; P.lock = null; P.calm = true; G.cinematic = true; ui.cinematic(true); ui.objective(''); L.marker(null); ui.hideDialogue(); };

    // ---- the same morning, out on the pan past the stakes (owner, 28 Nov 2026: the player learns by teaching Corin). Until 12 Dec
    // 2026 it opened on the next sunrise at the well: he laid the corporal's buckler and a short sword on its stones, the boy came for
    // water and found them, and they walked out past the stakes in play (owner: from the corporal's death it was minutes before
    // anything happened). Now the crest ends on "Follow me.", and this opens on the two of them coming out to Hale and Brann, the boy
    // with his brother's buckler and sword from the grave (the fade covers where he got them). He tells them what the boy wants; they
    // look at each other, and nod. Then every lesson there is, one after another (owner, 18 Dec 2026): three with javelins, on Hale;
    // two with the sword, on Hale's cut and round Brann's shield; two for a crowd, through that shield and, with both of them coming at him, one off his feet. The player does each; the boy looks
    // on, and has no go of his own. Whenever the two of them are in a scene the man's eyes are on the boy. It ends on the one
    // laugh of the morning, the boy's, "Go fetch the water.", and the boy's nod. All lines are drafts.
    G.resetWorld({ site: 'front', sky: 'morning', look: 'ranker', player: [...fr(4.6, -29.4), -0.55], corin: null, quiet: true }); G.freezeAI = true; take();
    L.front.light(true, 0.16); // (the beacon burnt low on its rock, still smoking, as from the crest)
    L.front.camp({ grave: true }); camp(d, 'day'); // the camp about its morning behind them
    const giveS = (yaw) => { G.cinematic = false; ui.cinematic(false); ui.letterbox(false); P.calm = false; cam.behind(yaw ?? null, 0.9); P.controlEnabled = true; }; // (eased: a hand-over in this scene never jumps)
    // the boy at his shoulder, his brother's buckler on his arm and the short sword at his side
    const lad = new Extra(LOOKS.lad, ...fr(3.4, -30.0), -0.55, { scale: BOY_SCALE, name: 'CORIN' });
    // Hale and Brann, already out on the pan (Hale as he will stand there: the drill's look, his javelins)
    const HALE = SQ('hale', TYPES.drill.look), hl = new Extra(HALE, ...fr(2.4, -23.6), PI + 0.25, { scale: SC('hale'), name: 'HALE' }), bn = new Extra(SQ('brann', OFF), ...fr(0.1, -23.3), PI - 0.25, { scale: SC('brann'), name: 'BRANN' }); // (together, waiting for them: owner, 10 Dec 2026, the meet is back)
    hl.watch = P; bn.watch = P; // (they have turned to watch the two of them come out)

    // His eyes on whoever `eyes` is (owner, 10 Dec 2026: the yard hand was often not looking at Corin, and it hurt the scene). As an
    // Extra's `watch`: the head keeps on him, and once he is well off to one side (or a little off and standing still) the body comes
    // round after the head, stepping (P.stepRound), a little past him if he is still going. Only while nothing else has the man: no
    // clip, not the player's; walking, only the head, and only when the boy is that way.
    let eyes = null, wheel = false, lead = 0;
    d.every((dt) => {
      if (eyes && P.controlEnabled) look(null); // (his head is his own again when the player has him)
      if (!eyes || P.state !== 'loco') { if (wheel) { wheel = false; P.stepRound = false; } return; }
      const a = P.angleTo(eyes), off = wrap(a - P.face), moving = Math.hypot(eyes.vel.x, eyes.vel.z) > 0.5;
      if (P.walk) { wheel = false; P.stepRound = false; P.lookY = Math.abs(off) < 1.3 ? clamp(off, -0.9, 0.9) : 0; return; }
      if (!wheel && Math.abs(off) > (moving ? 0.6 : 0.3)) { wheel = true; lead = moving ? Math.sign(off) * 0.12 : 0; }
      if (wheel && Math.abs(P.turnTo(a + lead, 2.0, dt)) < 0.04) wheel = false;
      P.stepRound = wheel; P.lookY = clamp(wrap(a - P.face), -0.9, 0.9);
    });
    const look = (who) => { eyes = who; if (!who) { wheel = false; P.stepRound = false; P.lookY = 0; } };
    const pivot = async (to, dur) => { P.stepRound = true; await turnTo(d, P, to, dur); P.stepRound = false; }; // (a turn on the spot, stepping)

    // ---- the two of them waiting. He tells them what the boy wants; they look at each other, and nod. (Owner, 10 Dec 2026: put back.
    // Cut on 8 Dec for length, it left the lesson starting out of nowhere; it is the way into it.) The two come in side on, from the
    // east (only while walking: from there each pair stands one behind the other), already walking as the picture comes up.
    playMusic('well', { cross: 3, fade: 6, over: true, vol: 0.5 }); // quietly; it comes up at the laugh
    G.beat = 'meet'; cam.hold(tall ? fr3(10.5, 1.8, -25.0) : fr3(7.4, 1.6, -25.0), fr3(1.2, 1.1, -25.0), { lens: tall ? 1.1 : 0.85 }); ui.fade(0, 1.8);
    const mid = fr(1.25, -23.45), toMid = (x, z) => Math.atan2(mid[0] - x, mid[1] - z); P.lookY = 0; P.lookP = 0;
    await Promise.all([stroll(d, ...fr(2.9, -26.6), 1.5, 6), (lad.go(...fr(-0.4, -26.8), 1.6, toMid(...fr(-0.4, -26.8))), d.until(() => !lad.to))]);
    await pivot(Math.atan2(mid[0] - P.pos.x, mid[1] - P.pos.z), 0.5);
    // then from behind the two of them, low between their shoulders: Hale and Brann facing the camera, so the look between them reads
    cam.hold(tall ? fr3(1.2, 1.7, -30.2) : fr3(1.2, 1.7, -29.0), fr3(1.25, 1.3, -23.45), { lens: tall ? 0.95 : 0.85 }); await d.wait(0.6); // (the two of them wide apart at the frame's edges, Hale and Brann between)
    await pass(d, ME, 'He wants to learn javelins.');
    // They look at each other: they know what killed his brother. (Owner, 10 Dec 2026: turning only their heads, a quarter turn
    // each, it looked odd.) Each comes most of the way round to the other, stepping (`faceTo`), and the head takes the rest; the
    // head is set against what the turn is still owed (`headY`, which leads it), so it never swings past him.
    hl.watch = null; bn.watch = null;
    const eyeK = { v: 0 }, f0h = hl.face, f0b = bn.face;
    const eyeOn = d.every(() => { for (const [e, o] of [[hl, bn], [bn, hl]]) e.lookY = eyeK.v * (clamp(wrap(e.angleTo(o) - e.face), -1.1, 1.1) - e.headY); });
    hl.faceTo = wrap(f0h + wrap(hl.angleTo(bn) - f0h) * 0.6); await d.wait(0.15); bn.faceTo = wrap(f0b + wrap(bn.angleTo(hl) - f0b) * 0.6);
    await d.tween(0.6, (u) => { eyeK.v = u * u * (3 - 2 * u); }); await d.wait(0.9);
    const nod = (e) => d.tween(0.7, (u) => { e.lookP = 0.3 * Math.sin(PI * u); }); // a nod each
    await Promise.all([nod(hl), d.wait(0.25).then(() => nod(bn))]);
    await d.wait(0.3); hl.faceTo = f0h; bn.faceTo = f0b; await d.tween(0.6, (u) => { eyeK.v = 1 - u * u * (3 - 2 * u); }); eyeOn(); hl.lookY = 0; bn.lookY = 0; await d.wait(0.3);

    // ---- on the pan. The two who will be partners swap for the drill's figures behind the cut (the same looks, standing where they stood).
    const HM = fr(4.6, -19.0), MK = fr(2.2, -26.6);
    const H = drillWith('drill', 'HALE', HALE, SC('hale'), [hl.pos.x, hl.pos.z], hl.face); H.jSp = 13.5; H.hold = true; hl.ok = false; hl.disposed = true; hl.dispose(); G.extras.splice(G.extras.indexOf(hl), 1);
    const Co = G.corin; Co.setVisible(true); Co.wear('lad', BOY_SCALE); Co.place(lad.pos.x, lad.pos.z, lad.face); Co.setMode('cine'); Co.animate(0, G.time); G.spar = true; lad.dispose(); G.extras.splice(G.extras.indexOf(lad), 1);
    bn.watch = null; bn.live = { k: 0.6, seed: 2.2 }; G.blunt = true;
    // (Owner, 18 Dec 2026: Brann paced about at the back all through the first lines until he found his footing. He walked to his
    // place as the others took their marks, and then, watching the corporal, stepped round after him.) He is in his place on the
    // cut, and stands: only his head follows the corporal, eased.
    let bnOn = true; d.every((dt) => { if (bnOn) bn.lookY += (clamp(wrap(bn.angleTo(P) - bn.face), -0.8, 0.8) - bn.lookY) * Math.min(1, 3 * dt); });
    const MSH = beside({ pos: { x: MK[0], z: MK[1] } }, { pos: { x: HM[0], z: HM[1] } }, 9.5, 2.4), MS = MSH.s; // the master: side on to the boy's mark and Hale's, and every shot of the boy's tries on that side
    // Two spots, the same for every lesson (owner, 7 Dec 2026: keep it contained): MK, on the line to Hale, for the corporal, showing
    // the move; WAIT, a little back from it on the far side of the line from the camera, for the boy, watching.
    const WAIT = (() => { const lx = HM[0] - MK[0], lz = HM[1] - MK[1], l = Math.hypot(lx, lz), ux = lx / l, uz = lz / l; return [MK[0] - uz * MS * 2.6 - ux * 0.6, MK[1] + ux * MS * 2.6 - uz * 0.6]; })();
    // Cut on it: Hale walks out to his mark toward the lens, and turns round on it; the camera is over his shoulder there, at the
    // man taking his mark and the boy taking his, both of them coming round to face him. (Owner, 10 Dec 2026: from behind the two of
    // them, Hale walked away from the lens all through the line, his back to us until he got there.) The camera is on the boy's side
    // of the line, so Hale's back never covers him. Brann goes off to the side to watch.
    // (well out to the side: 0.7 m off his line, he stood in the middle of the frame and hid the man; upright, a little nearer the
    // line, so his shoulder is still at the frame's edge)
    // (Owner, 18 Dec 2026: the angle over Hale's shoulder was odd.) Now the master: side on to the line, Hale walking out across
    // the frame to his mark at one end, the two of them taking theirs at the other.
    // (The camera is on the side of the line where the pan is level: on the other the ground climbs a dune, and from up there
    // it looked down on their heads.)
    { const l = Math.hypot(HM[0] - MK[0], HM[1] - MK[1]), ux = (HM[0] - MK[0]) / l, uz = (HM[1] - MK[1]) / l, mx = (MK[0] + HM[0]) / 2, mz = (MK[1] + HM[1]) / 2, ax = (MK[0] + WAIT[0]) / 2, az = (MK[1] + WAIT[1]) / 2;
      const lvl = (g) => L.height(mx - uz * g * 9, mz + ux * g * 9), SD = lvl(1) < lvl(-1) ? 1 : -1; // (the level side, by the ground itself: `MS` is not the same side on an upright screen)
      const at = (bx, bz, dd, al, y) => { const x = bx - uz * SD * dd + ux * al, z = bz + ux * SD * dd + uz * al; return [x, L.height(x, z) + y, z]; };
      if (tall) cam.hold(at(MK[0], MK[1], 5.0, 6.5, 1.8), [ax, L.height(ax, az) + 1.0, az]); // (upright there is no room for the whole line: the two of them taking their marks, from up the line so the boy shows past the man and their faces are to the lens; Hale walks out behind the camera)
      else cam.hold(at(mx, mz, 7.4, 0, 1.6), [mx, L.height(mx, mz) + 1.0, mz]);
      // Brann, in his place on the cut: across the line from the camera and back from the marks, clear of the two of them on either screen
      { const [x, , z] = at(MK[0], MK[1], -5.2, -2.6, 0); bn.to = null; bn.faceTo = null; bn.place(x, z, 0); bn.face = Math.atan2(mx - x, mz - z); bn.vel.set(0, 0, 0); } }
    G.beat = 'why';
    const toHM = (c) => Math.atan2(HM[0] - c.pos.x, HM[1] - c.pos.z), toMK = (c) => Math.atan2(MK[0] - c.pos.x, MK[1] - c.pos.z);
    const onMark = march(d, H, ...HM, 2.3).catch(() => {});
    const hTurn = onMark.then(async () => { H.vel.set(0, 0, 0); H.stepRound = true; await turnTo(d, H, toMK(H), 0.8); H.stepRound = false; });
    await Promise.all([
      stroll(d, ...MK, 1.6, 4).then(() => onMark).then(() => pivot(toHM(P), 0.6)),
      runTo(d, Co, ...WAIT, 2.0, 5).then(async () => { Co.stepRound = true; await turnTo(d, Co, toHM(Co), 0.5); Co.stepRound = false; }),
      onMark.then(() => d.wait(0.5))]);
    // he says what the move is for to the boy, half turned to him, his eyes on him (one line, going by: owner, 7 Dec 2026)
    { const a = toHM(P), off = wrap(P.angleTo(Co) - a); await pivot(wrap(a + off * 0.45), 0.5); P.lookY = clamp(wrap(P.angleTo(Co) - P.face), -0.9, 0.9); }
    await pass(d, ME, "If you're facing a man with a javelin, keep him in front of you. When his arm goes back, move.");
    P.lookY = 0; await Promise.all([hTurn, pivot(toHM(P), 0.5)]); H.vel.set(0, 0, 0); H.home = [...HM];
    Co.setMode('idle'); await d.wait(0.3);
    G.quiet = false; H.hold = false;
    const THROW = TYPES.drill.moves[1];
    let hold = true, gap = 3.0, next = 0, wait = () => false;
    // Hale throws at him every few seconds while a lesson wants it (not while anyone is talking, and not, when `wait` says so)
    d.every(() => { if (hold || G.talking || G.cinematic || !P.controlEnabled || wait()) { next = Math.max(next, G.time + 1.0); return; } if (G.time > next && (H.state === 'chase' || H.state === 'circle')) { H.startMove(THROW); next = G.time + gap; } });
    const javAt = (c) => G.missiles.find((j) => !j.spent && j.at === c);
    const sweep = () => { for (const s of G.stuck) s.t = 0; }; // javelins left lying from the lesson before are gone before the next (owner, 7 Dec 2026: one was still there to throw)
    // (Owner, 18 Dec 2026: the boy's own go after each move is cut, and the sword lessons that for a day were Hale's and Brann's at
    // the black tents are here, shown to the boy: every move, one after another, done by the player with the boy looking on. What
    // a move is for is one line going by, with the corporal still in the player's hands; nobody changes places. The full heavy
    // blow is not taught: the waystation taught the heavy blow.)
    const tell = async (line) => { hold = true; sweep(); await pass(d, ME, line); }; // (Hale throws nothing while it is said)

    // 1. the side roll: out of a javelin's way, keeping the thrower in front of him
    G.freezeAI = false; giveS(); P.lock = H; hold = false; next = G.time + 1.4;
    let rolled = false, plain = false;
    const rollWatch = d.every(() => { if (P.state !== 'roll' || P.aT > 0.05) return; const live = javAt(P) || (H.state === 'wind' && H.mv.throw);
      if (G.time - P.sideT < 0.1) { if (live) rolled = true; } else if (!plain) { plain = true; ui.hint('Stay locked on and roll sideways: hold left or right, then {d}'); } });
    await teach(d, 'SIDE ROLL', "Show Corin: roll out of a javelin's way", 'As his arm goes back, hold left or right and press {d}', () => rolled && (hold = true));
    rollWatch(); hold = true; await d.until(() => !javAt(P) && H.state !== 'wind' && H.state !== 'strike'); await settled(d, 1.2);

    // 2. the parry: knocked down at his feet, and thrown back
    await tell("Sometimes there's nowhere to go. ...Then knock it down, and it's yours."); P.lock = H; gap = 3.4;
    hold = false; next = G.time + 1.0;
    let parried = false, thrown = false, laidT = 0;
    wait = () => { const s = G.stuck.some((x) => Math.hypot(x.at.x - P.pos.x, x.at.z - P.pos.z) < 2.4); if (!s) laidT = 0; else if (!laidT) laidT = G.time; return thrown || P.state === 'jav' || (s && G.time - laidT < 7); }; // (he waits while a javelin lies at the corporal's feet, so there is time to pick it up, and while it is being picked up and thrown: owner, 7 Dec 2026, he wound up one more as it came back at him)
    const offP = G.on((k, e) => { if (k === 'javParried') parried = true; else if (k === 'throwback' && parried) thrown = true; });
    const H2 = 'Now pick it up and throw it back: {t}';
    const pHint = d.every(() => { if (parried && !thrown && ui._hint !== H2) ui.hint(H2); });
    // (owner, 12 Dec 2026: PARRY came up only after the throw back, which was confusing) its banner comes on the parry itself; the
    // throw back is a step of its own, with its own objective and banner
    await teach(d, 'PARRY', 'Show Corin: knock a javelin down', 'When it is a step away, press and hold {b} to knock it down at your feet', () => parried);
    ui.objective('Show Corin: throw it back'); await d.until(() => thrown); hold = true; learned(d, 'THROW BACK'); await d.wait(1.0); ui.objective('');
    pHint(); hold = true; wait = () => false; await d.until(() => !G.missiles.some((j) => j.friendly && !j.spent)); offP(); await settled(d, 1.2);

    // 3. the leaping cut: running a thrower down, who gives ground (he backs off within his ring as the corporal comes)
    let leapt = false; const offL = G.on((k, e) => { if (k === 'landed' && e.enemy === H && e.atk.key === 'sa') leapt = true; });
    await tell('A thrower wants distance. Never give him any.'); P.lock = null; H.puppet = 'back'; H.home = [...HM];
    await teach(d, 'LEAPING CUT', "Show Corin: run a thrower down before he's ready", 'Without locking on, run straight at him and strike ({l}) on the run', () => leapt);
    offL(); H.puppet = 'stand'; G.taughtJav = true; await settled(d, 1.2);

    // ---- the sword. Out to black for a second and back (owner, 18 Dec 2026: a reset, not a cut straight to it): the corporal back
    // on his mark, and Hale and Brann side by side in front of him, facing him, Hale with his javelins put down and Brann with a
    // shield. The boy stays where he has watched from all along (owner, 18 Dec 2026: he only watches; every move is shown on Hale
    // or Brann). First the two of them as themselves (Ally sparring): Hale's cut turned, and round Brann's shield.
    await d.wait(1.4); take(); ui.letterbox(false); hold = true; ui.fade(1, 0.5); await d.wait(0.9); sweep(); // (the wait: the move's banner has faded first)
    const LN = Math.hypot(HM[0] - MK[0], HM[1] - MK[1]), UX = (HM[0] - MK[0]) / LN, UZ = (HM[1] - MK[1]) / LN, NX = -UZ * MS, NZ = UX * MS; // (U: up the line to Hale's old mark; N: across it, away from the master's side)
    const onPan = (u, n) => [MK[0] + UX * u + NX * n, MK[1] + UZ * u + NZ * n], pan3 = (u, n, y) => { const [x, z] = onPan(u, n); return [x, L.height(x, z) + y, z]; };
    const HA = onPan(3.6, -1.1), BA = onPan(3.6, 1.1), back = Math.atan2(-UX, -UZ); // their two marks: side by side, a sword's reach and a half in front of his
    const onMarks = () => { P.place(...MK, Math.atan2(UX, UZ)); P.state = 'loco'; P.stop(0.1); P.lookY = P.lookP = 0; P.vel.set(0, 0, 0); P.pos.y = L.height(P.pos.x, P.pos.z); };
    // the shot for both resets: from behind the corporal's shoulder on the master's side, the two of them facing the lens, the boy beyond
    const both = () => { if (tall) cam.shot(pan3(-3.6, -2.6, 2.3), pan3(3.6, 0, 1.0), 0, { lens: 1.15 }); else cam.shot(pan3(-2.8, -2.4, 1.9), pan3(3.6, 0.2, 1.1)); };
    onMarks();
    H.hold = true; H.setVisible(false); H.gone = true; bnOn = false; bn.dispose(); G.extras.splice(G.extras.indexOf(bn), 1);
    const Ha = G.enlist({ soldier: true, name: 'HALE', look: SQ('hale', TYPES.drillman.look), scale: SC('hale'), slot: [0, 0], at: [...HA, back] });
    const Ba = G.enlist({ soldier: true, name: 'BRANN', look: SQ('brann', TYPES.drillshield.look), scale: SC('brann'), slot: [0, 0], at: [...BA, back] });
    for (const a of [Ha, Ba]) { a.setMode('idle'); a.face = a.angleTo(P); a.animate(0, G.time); }
    G.beat = 'sword'; both(); await d.wait(0.3); ui.fade(0, 0.6); await d.wait(0.7);
    await pass(d, ME, "That's javelins. Now the sword. ...Hale. Come at me, like you mean it.");
    // 4. the riposte, on Hale: he cuts, and it is turned
    Ha.setMode('attack'); giveS(); P.lock = Ha;
    let rip = false; const offR = G.on((k, e) => { if (k === 'spar' && e.kind === 'riposte') rip = true; });
    await teach(d, 'RIPOSTE', 'Show Corin: turn a cut, and strike back', 'Press and hold {b} as his sword comes down, then strike ({l}) while he reels', () => rip);
    offR(); Ha.setMode('idle'); await settled(d, 1.2);
    // 5. the rolling cut, on Brann behind his shield
    // (Owner, 18 Dec 2026: Brann was still more or less behind Hale, and had to be walked up to.) While it is said Hale falls
    // back up the line out of the way, and Brann comes up to stand a sword's reach in front of the corporal, wherever he is.
    P.lock = null;
    { const said = pass(d, ME, 'Brann. Shield up, and keep me off you.'); Ha.setMode('cine'); Ba.setMode('cine');
      const t0 = G.time, r = 2.4; let there = false; // (toward him as he is now, not as he was when the line began: the player has him all through it)
      const up = d.every(() => { const dx = P.pos.x - Ba.pos.x, dz = P.pos.z - Ba.pos.z, l = Math.hypot(dx, dz) || 1; Ba.face = Math.atan2(dx, dz); if (l < r + 0.2 || G.time - t0 > 4) { there = true; Ba.vel.set(0, 0, 0); } else Ba.vel.set((dx / l) * 2.4, 0, (dz / l) * 2.4); });
      await Promise.all([said, runTo(d, Ha, ...onPan(6.2, -2.2), 2.4, 4).then(() => { Ha.vel.set(0, 0, 0); Ha.setMode('idle'); }), d.until(() => there)]); up(); // (Hale comes round to them as soon as he is there: 'idle' turns him. Owner, 18 Dec 2026: he stood with his back to them until the bout)
      Ba.vel.set(0, 0, 0); }
    Ba.setMode('guard', 'rollcut'); P.lock = Ba;
    let rc = false; const offC = G.on((k, e) => { if (k === 'spar' && e.kind === 'rollcut') rc = true; });
    await teach(d, 'ROLLING CUT', 'Show Corin: get round a raised shield', 'Roll ({d}) past his shield, and strike ({l}) as you come up', () => rc);
    offC(); G.taughtSword = true; Ba.setMode('idle'); await settled(d, 1.2);
    // Then the two of them as a crowd. Behind a quick dip to black they are the drill's figures (TYPES.drillman, TYPES.drillshield),
    // the same men: these can be shoved through a shield and thrown off their feet. (Owner, 18 Dec 2026: cut to where the bout
    // had left them, Brann stood in an awkward spot to be called out.) All three are back on their marks, as at the first reset.
    await d.wait(0.6); take(); ui.letterbox(false); ui.fade(1, 0.35); await d.wait(0.5);
    onMarks();
    const Hm = drillWith('drillman', 'HALE', SQ('hale', TYPES.drillman.look), SC('hale'), HA, back), Bp = drillWith('drillshield', 'BRANN', SQ('brann', TYPES.drillshield.look), SC('brann'), BA, back);
    for (const a of [Ha, Ba]) { const k = G.allies.indexOf(a); if (k >= 0) G.allies.splice(k, 1); a.dispose(); }
    for (const e of [Hm, Bp]) { e.face = e.angleTo(P); e.hold = true; e.animate(0, G.time); }
    G.beat = 'crowd'; both(); ui.fade(0, 0.45); await d.wait(0.5);
    let bashed = false, launched = null;
    const offD = G.on((k, e) => { if (k !== 'landed') return; if (e.enemy === Bp && e.atk.bash && e.result !== 'block') bashed = true; if ((e.enemy === Hm || e.enemy === Bp) && e.atk.launch && e.enemy.state === 'air') launched = e.enemy; });
    let lie = false; d.every(() => { if (lie && launched && launched.state === 'down') launched.st = Math.min(launched.st, 0.5); }); // (the man thrown lies where he fell until his line is said: owner, 18 Dec 2026)
    // 6. the shield bash, on Brann (owner, 18 Dec 2026: "Now there are more of them." wanted a better way in, and "A fight is never one man at a time." had nothing to do with a shield)
    await pass(d, ME, "A shield will stop your sword. ...So don't use your sword. Brann. I'm coming through it.");
    Bp.hold = false; giveS(); P.lock = Bp;
    await teach(d, 'SHIELD BASH', 'Show Corin: go through a shield', 'Strike ({l}), then heavy ({h}) straight after', () => bashed);
    await settled(d, 1.2); { const t1 = G.time; await d.until(() => Bp.state === 'chase' || Bp.state === 'circle' || G.time - t1 > 3); }
    // 7. the rising cut: the two of them come at him together, and one is thrown off his feet. (Owner, 18 Dec 2026: have them both
    // come after the yard hand, and when he does it the boy laughs.) A puppet keeps to its `home`: theirs are two places a step
    // apart in front of him, wherever he goes, and they cut at him in turn.
    P.lock = null; launched = null; lie = true; Bp.hold = false; Hm.hold = false; // (they close on him while it is said)
    { const sd = Math.sign(wrap(P.angleTo(Bp) - P.angleTo(Hm))) || 1; let turn = 0, nextS = G.time + 1.8, said = false; // (said: nobody cuts at him until the line is over)
      const press = d.every(() => {
        const base = Math.atan2((Bp.pos.x + Hm.pos.x) / 2 - P.pos.x, (Bp.pos.z + Hm.pos.z) / 2 - P.pos.z);
        Bp.home = [P.pos.x + Math.sin(base + sd * 0.6) * 2.0, P.pos.z + Math.cos(base + sd * 0.6) * 2.0]; Hm.home = [P.pos.x + Math.sin(base - sd * 0.6) * 2.0, P.pos.z + Math.cos(base - sd * 0.6) * 2.0];
        if (!said || G.time < nextS || G.talking || !P.controlEnabled) return;
        const e = turn % 2 ? Bp : Hm; if ((e.state === 'chase' || e.state === 'circle') && Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) < 3.0) { e.startMove(e.type.moves[0]); turn++; nextS = G.time + 2.4; } else if (G.time > nextS + 1.5) { turn++; nextS = G.time; }
      });
      await pass(d, ME, 'Both of you, now. ...Watch, Corin. When they crowd you, put one on his back.'); P.lock = Hm; nextS = G.time + 1.2; said = true;
      await teach(d, 'RISING CUT', 'Show Corin: lift one out of the crowd', 'Strike twice ({l}), then heavy ({h}), to throw him off his feet', () => !!launched);
      press(); for (const e of [Bp, Hm]) { e.hold = true; e.home = [e.pos.x, e.pos.z]; } }
    offD(); G.taughtCrowd = true; await settled(d, 1.2);
    // One of them on his back, and the one laugh of the morning: the boy's. (Until 18 Dec 2026 it was Brann's, at Hale.)
    const down = launched, other = down === Hm ? Bp : Hm;
    take(); ui.letterbox(false); P.inv = 30; Co.setMode('cine'); Co.face = Co.angleTo(down);
    // (Thrown against a rock he lay half under it: the rocks out on the pan are drawn but are not obstacles.) On the cut, if
    // anything stands over where he lies, he lies instead on the clear sand between the two marks they started from.
    { const ray = new T.Raycaster(), dn = new T.Vector3(0, -1, 0), set = []; G.scene.traverse((o) => { if (o.isInstancedMesh) set.push(o); });
      const under = (x, z) => { const gy = L.height(x, z); ray.set(new T.Vector3(x, gy + 8, z), dn); ray.far = 7.5; return ray.intersectObjects(set, false).some((h) => h.point.y > gy + 0.4); };
      const f = down.face, fx = Math.sin(f), fz = Math.cos(f);
      if ([-1.2, -0.6, 0, 0.6, 1.2].some((k) => under(down.pos.x + fx * k, down.pos.z + fz * k))) { const [x, z] = onPan(3.6, 0); down.pos.x = x; down.pos.z = z; down.vel.set(0, 0, 0); down.home = [x, z]; } }
    // (Shot review, 18 Dec 2026: from the master's side of the pan neither the fall nor the laugh read, on either screen.) On the
    // man down, lying where he fell, looked down on from the corporal's side (from low, a rock or the other man's legs were in the way); then on the boy, laughing; and back on the man for his answer.
    closeOn(down, P, { r: 2.8, y: 0.3, h: 2.5, dur: 4 }); pivot(P.angleTo(Co), 0.5).then(() => look(Co), () => {}); // (his eyes go to the boy, and stay on him)
    await d.wait(0.9); musicVol(1, 5, true); // the music comes up with it
    { let k = 0, ph = 0; Co.layer = function (c) { if (!k) return c; const o = this._nod || (this._nod = new Float32Array(c.length)); o.set(c); o[JI.chest * 3] += k * 0.07 * Math.sin(ph); o[JI.neck * 3] -= k * 0.2; return o; }; // his head back and his shoulders going
      G.beat = 'laugh'; const shake = d.tween(1.6, (u) => { k = Math.sin(PI * u); ph = u * 50; });
      await pass(d, 'Corin', 'Ha!', () => closeOn(Co, down, { r: 2.6, y: 1.2, h: 1.35 })); await shake; Co.layer = null; }
    await pass(d, down === Hm ? 'Hale' : 'Brann', "...I didn't ask for this.", () => closeOn(down, P, { r: 2.4, y: 0.3, h: 2.3 })); lie = false; // (said from the sand; then he gets up)
    // ---- and the day's end. (Owner, 18 Dec 2026: the boy no longer turns to look back at his brother's grave; he is told, and
    // nods.)
    hold = true;
    Co.stepRound = true; await turnTo(d, Co, Co.angleTo(P), 0.5); Co.stepRound = false; Co.vel.set(0, 0, 0);
    // (Owner, 18 Dec 2026: the line is said with the camera on the yard hand; then the boy, for his nod.)
    G.beat = 'enough'; await pass(d, ME, "That's enough for the day. Go fetch the water.", () => closeOn(P, Co, { r: 2.8, y: 1.5, dur: 5 })); // (his eyes have been on the boy since the laugh)
    G.beat = 'nod'; closeOn(Co, P, { r: 2.6, y: 1.2, h: 1.35, dur: 6 }); await d.wait(0.5);
    { let nk = 0; Co.layer = function (c) { if (!nk) return c; const o = this._nod || (this._nod = new Float32Array(c.length)); o.set(c); o[JI.neck * 3] += nk; return o; };
      await d.tween(0.5, (u) => { nk = 0.3 * Math.sin(PI * u); }); await d.wait(0.4); Co.layer = null; } // one nod
    G.beat = 'down'; ui.fade(1, 1.8); await d.wait(2.2);
  },
});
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
