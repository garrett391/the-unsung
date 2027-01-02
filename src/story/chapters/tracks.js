// The 'tracks' chapter. Moved whole from mission.js; what several chapters share is in helpers.js.
import * as T from 'three';
import { G } from '../../core/game.js';
import { SFX, stopMusic, preloadMusic } from '../../core/audio.js';
import { PI, rnd } from '../../core/util.js';
import { ui } from '../../ui/hud.js';
import { cam } from '../../world/camera.js';
import { OBSTACLES } from '../../world/level.js';
import { HOLLOW, HAREA, HDOOR, glassMan, onTrack } from '../../world/hollow.js';
import { PZ, C, P as pose, eClip } from '../../actors/anim.js';
import { FX, blood, breakGlass, clearGlass } from '../../gfx/fx.js';
import { CL } from '../../actors/anim.js';
import { ready } from '../../actors/char.js';
import { lookOf } from '../../actors/enemy.js';
import { Extra } from '../../actors/extra.js';
import { LOOKS, TYPES } from '../../actors/data.js';
import {
  stage,
  TAP,
  glance,
  stroll,
  turnTo,
  layBlade,
  lieOn,
  settled,
  rallyAll,
  CPL,
  squad,
  ho,
  ho3,
  deep,
} from '../helpers.js';

stage('tracks', {
  checkpoint: true,
  cards: true,
  async run(d) {
    const P = G.player,
      L = G.level,
      lvl = G.seenTracks || 0;
    let quiet = 0,
      gen = 0,
      S;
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
    const lines = async (list) => {
      const g = gen;
      for (const [who, text, dur] of list) {
        if (G.talking || g !== gen) return;
        ui.say(who, text, dur);
        quiet = G.time + dur + 0.4;
        await d.wait(dur + 0.4);
      }
    };
    const say = (list) => {
      lines(list).catch(() => {});
    };
    const hush = () => {
      gen++;
      quiet = 0;
      ui.hideDialogue();
    };
    const SGT = TYPES.sergeant.look,
      SSC = TYPES.sergeant.scale;
    const five = (at) => {
      const s = squad(at);
      s.corin.mood = 0.4;
      s.sgt = G.enlist({ soldier: true, name: 'SERGEANT', look: SGT, scale: SSC, slot: [2.0, -0.2], at: at && at[4] });
      if (!at) s.sgt.fallIn();
      s.sgt.hp = s.sgt.maxHp = 170;
      return s;
    };
    const who = () => [P, S.hale, S.brann, S.wren, S.corin, S.sgt];
    const clearAt = (x, z) =>
      HAREA.some((c) => Math.hypot(x - c.x, z - c.z) < c.r - 1.4) &&
      !OBSTACLES.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + 1.2) &&
      !who().some((c) => Math.hypot(c.pos.x - x, c.pos.z - z) < 3.5);
    const ring = (cx, cz, n, r1, r0) => {
      const out = [],
        a0 = rnd(0, PI * 2);
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * PI * 2;
        for (let r = r1; r >= r0; r -= 0.6) {
          const [x, z] = ho(cx + Math.sin(a) * r, cz + Math.cos(a) * r);
          if (clearAt(x, z) && !out.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1.8)) {
            out.push([x, z]);
            break;
          }
        }
      }
      return out;
    };
    // where everyone stands before the door: the corporal nearest it, among the ones who kneel
    const MARKS = { hale: [-4.3, -3.2], brann: [3.9, -3.0], wren: [1.4, -4.2], corin: [-2.4, -0.7], sgt: [1.3, 0.3] },
      HERE = [0, 2.9],
      [DX, DZ] = HDOOR;
    const toMarks = () => {
      P.place(...ho(...HERE), 0);
      P.state = 'loco';
      P.stop(0.1);
      for (const k in MARKS) {
        const a = S[k];
        a.rally();
        a.place(...ho(...MARKS[k]), 0);
        a.face = Math.atan2(DX - MARKS[k][0], DZ - MARKS[k][1]);
        a.post = [...ho(...MARKS[k]), a.face];
        a.set('loco');
        a.stop(0.1);
      }
    };

    if (!lvl) {
      // (Owner, 17 Dec 2026: the fire, the sergeant taking it over and the drill are the black tents' now, the chapter before. This
      // one opens two days north of the tents, on the drivers' tracks, with the boy back among them.)
      ui.fade(1, 0);
      take();
      G.freezeAI = true;
      preloadMusic('hollow', 'gait', 'sealed');
      deep('hollow'); // "Before the Ground Settles" from the card on (owner, 25 Nov 2026: no need to wait for the first driver)
      await d.chronicle('The tracks north', ['<em>Two days north of the black tents.</em>']);
      ui.chronClose(); // (a place and a time: it goes by itself)

      // ---- the tracks, round the dunes and over the crest (owner, 24 Nov 2026: longer, and winding, so the door is not in sight from the start)
      const [sx, sz, sf] = onTrack(7.5),
        [wx, wz, wf] = onTrack(17); // they come in over the sand at the valley's mouth and walk in along it, west
      G.resetWorld({ site: 'hollow', look: 'corporal', player: [...ho(sx, sz), sf], corin: null, quiet: true });
      G.maxAtk = 2;
      S = five(); // each in his place
      for (const a of G.allies) a.fallIn(sf, rnd(0.9, 2.8));
      P.vel.set(Math.sin(sf) * 2.2, 0, Math.cos(sf) * 2.2);
      take();
      G.freezeAI = false;
      P.walk = { x: HOLLOW.x + wx, z: HOLLOW.z + wz, sp: 2.2 }; // (already walking, as at the wash)
      {
        const at = (s, side, y) => {
          const [x, z, f] = onTrack(s);
          return ho3(x - Math.cos(f) * side, y, z + Math.sin(f) * side);
        }; // (side: + to the right of the way)
        cam.shot(at(29, 2.0, 1.5), at(11, 0, 1.3));
        cam.shot(at(28.5, 1.6, 1.7), at(15, 0, 1.4), 7);
      } // from the bend ahead, back down the valley at them as they come
      ui.fade(0, 1.6);
      await d.wait(5.0);
      P.walk = null;
      P.face = wf;
      give();
      ui.objective('Follow the tracks');
      L.goal(...ho(0, 1.5)); // (the pointer follows the track round the dunes)
      d.wait(2.5).then(
        () =>
          say([
            ['Hale', 'Two days, and no water. Nobody walks that.', 3.2],
            ['Sergeant', "They weren't walking. They were being walked.", 3.4],
          ]),
        () => {},
      );
      // the first of the drivers, on the crest: he had turned round
      await d.until(() => P.pos.z > HOLLOW.z - 40.5);
      hush();
      G.freezeAI = true;
      stopMusic(3); // (audit item 12: from the first driver on there is only the wind, until the Veiled get up)
      await glance(d, ...ho(1.3, -33), { from: ho3(-1.6, 1.5, -37.6), y: 1.1, hold: 3.0 });
      G.freezeAI = false;
      say([
        ['Hale', "Who'd stand a statue out here?", 2.6],
        ['Wren', "It isn't one. Look at his face. That's a driver. It's halfway up him.", 4.2],
        ['Sergeant', 'Nobody touches him.', 2.4],
      ]);
      // the hollow, from its rim
      await d.until(() => P.pos.z > HOLLOW.z - 26.5);
      hush();
      G.freezeAI = true;
      await glance(d, ...ho(0, 1.5), { from: ho3(5.5, 5.2, -29), y: 1.0, hold: 3.6 });
      G.freezeAI = false;
      ui.objective('Go down into the hollow');
      say([
        ['Brann', "That's all of them. Every one.", 3.0],
        ['Corin', "What's that at the bottom?", 2.6],
      ]);
      await d.until(() => Math.hypot(P.pos.x - HOLLOW.x, P.pos.z - HOLLOW.z - 1.5) < 4.2);
      hush();
      await settled(d, 1);
      take();
      G.freezeAI = true;
      ui.fade(1, 0.5);
      await d.wait(0.6);
      G.seenTracks = 1; // (a retry starts before the door)
    } else {
      ui.fade(1, 0);
      G.resetWorld({ site: 'hollow', look: 'corporal', player: [...ho(...HERE), 0], corin: null, quiet: true });
      G.maxAtk = 2;
      preloadMusic('hollow', 'gait', 'sealed');
      stopMusic(1);
      S = five([0, 0, 0, 0, 0].map(() => [...ho(0, -4), 0]));
      take();
      G.freezeAI = true;
    }

    // ---- before the door
    toMarks();
    ready(...[0, 1, 4].map((n) => lookOf('veiled', n))); // (those who get up there)
    cam.shot(ho3(-2.6, 2.3, -4.4), ho3(DX, 1.9, DZ));
    cam.shot(ho3(-2.2, 2.1, -3.4), ho3(DX, 1.9, DZ), 10);
    ui.fade(0, 0.8);
    await d.wait(1.2);
    if (!lvl) {
      await d.wait(2.2); // (the thought "...A door." is cut: Corin says it)
      await d.talk([['Corin', "It's a door. Who builds a door with no wall?"]]);
      cam.shot(ho3(1.5, 1.5, 5.0), eye(P, 1.55));
      cam.shot(ho3(1.3, 1.5, 5.1), eye(P, 1.55), 8); // from beside the door, at him
      await d.talk([
        ['Sergeant', "You've seen one of these before."],
        [CPL, '...A bigger one. I thought it was shut.'],
      ]);
      await d.wait(0.5);
    }
    // ---- the Veiled, among the glass: all round, two to a man. Most have none or one life in their blades; on the corporal, one
    // with glass to the jaw and a lit blade (four lives: the most in the book). He is the one who kills the sergeant: he gets up
    // three times, and the fourth time he is cut down he stays down, his blade whole, with his last life in him, until the scene
    // after the fight gets him up (`stay`). (docs/story.md, the rules of glass; 15 Dec 2026)
    const pts = ring(0, -1.5, 10, 13.5, 6.5),
      fs = who(),
      cnt = fs.map(() => 0);
    let mine = 0,
      theirs = 0;
    const veiled = pts.map(([x, z]) => {
      let b = 0,
        bd = 1e9;
      fs.forEach((w, k) => {
        const l = Math.hypot(w.pos.x - x, w.pos.z - z);
        if (cnt[k] < 2 && l < bd) {
          bd = l;
          b = k;
        }
      });
      cnt[b]++;
      const e = G.spawn('veiled', x, z, {
        rise: true,
        lives: b ? [0, 1, 0, 0, 1][theirs++ % 5] : ([4, 1][mine++] ?? 0),
      });
      if (b) e.mark = fs[b];
      e.hold = true;
      return e;
    });
    const killer = veiled.find((e) => e.lives === 4),
      keep = d.every(() => {
        if (killer && killer.state === 'felled' && killer.lives === 0) killer.stay = 1e9;
      });
    G.killer = killer; // (for tests)
    deep('gait');
    await d.wait(0.8);
    {
      const v = veiled.reduce((a, b) => (b.pos.z < a.pos.z ? b : a));
      cam.shot([v.pos.x + 2.4, v.pos.y + 1.7, v.pos.z - 4.6], [v.pos.x, v.pos.y + 1.4, v.pos.z + 2], 0.8);
      await d.wait(2.6);
    }
    for (const k in MARKS) S[k].post = null;
    give();
    G.maxAtk = 3;
    ui.objective('Stand together');
    say([['Sergeant', 'Close up! On me!', 2.4]]); // (draft: an order, not a slogan)
    d.wait(1.2).then(
      () => {
        for (const e of veiled) {
          e.hold = false;
          e.cd = rnd(0.3, 1.2);
        }
      },
      () => {},
    );
    await d.until(() => veiled.every((e) => (e.dead && !e.downed) || e.stay));
    keep();
    if (killer) killer.hold = true;
    G.maxAtk = 2;
    ui.objective('');
    await d.wait(1.6);
    rallyAll();
    await settled(d);

    // ---- one of them gets up once more
    take();
    ui.letterbox(true);
    G.freezeAI = true;
    hush();
    ui.fade(1, 0.5);
    await d.wait(0.6);
    stopMusic(2.5); // (audit item 12: no music tells it before it happens. "Beneath the Sealed Glass" comes after "It's just cold.")
    toMarks();
    for (const e of G.enemies) if (Math.hypot(e.pos.x - HOLLOW.x, e.pos.z - HOLLOW.z - 1) < 4.5) e.setVisible(false); // (none lying on the marks)
    if (killer) {
      killer.setVisible(false);
      killer.gone = true;
    } // (the one lying on his mark below stands in for him: it is put there behind the fade)
    for (const g of [...FX.glass.children])
      if (Math.hypot(g.position.x - HOLLOW.x + 0.5, g.position.z - HOLLOW.z) < 6.5) FX.glass.remove(g); // (and no pieces from the fight lying about the marks: close to, they read as scraps of paper)
    {
      const k = G.allies.indexOf(S.sgt);
      if (k >= 0) G.allies.splice(k, 1);
      S.sgt.dispose();
    }
    const sg = new Extra(SGT, ...ho(...MARKS.sgt), 0, { scale: SSC });
    sg.face = sg.angleTo(P);
    sg.watch = P;
    const V = new Extra(LOOKS.veiled, ...ho(-1.5, -2.2), 0.3, { scale: TYPES.veiled.scale });
    V.dead = true;
    V.play(C(0.1, [0, PZ.prone]), 0.01);
    lieOn(V);
    // (what he is by the end of it, made now, behind the black: the glass in his wound, and then all of him glass)
    ready({ ...SGT, glass: 1, wound: 1 });
    const st = glassMan({ ...SGT, glass: 1 }, pose({ spine: [0.2], chest: [0.05], neck: [-0.2] }, PZ.kneel), SSC);
    st.visible = false;
    L.hollow.temp.add(st);
    cam.shot(ho3(-5.0, 2.0, -1.6), ho3(0.2, 1.4, 4.6));
    cam.shot(ho3(-4.6, 1.9, -1.2), ho3(0.2, 1.4, 4.6), 9);
    ui.fade(0, 0.8);
    await d.wait(1.4);
    // the cutaway (15 Dec 2026): close and low on the sand, his blade lying by his hand, whole, and the light comes up in it. The
    // player knows (a blade that hasn't broken is a man not finished, and lit glass is the one behind it watching) before anyone
    // in the scene does. Nothing is said over it. Lying face down his sword would be under him and in the sand, so it is laid
    // out flat beside his hand (a copy, sharing his blade's material, so it lights with it) and given back as he gets up.
    const { wj, sw, at, mid } = layBlade(V, [P, sg, ...G.allies], L.hollow.grownAt);
    {
      const to = [mid.x, mid.y, mid.z],
        away = at.clone().sub(mid).setY(0).normalize();
      cam.shot([at.x, at.y, at.z], to, 0, { lens: 0.75 });
      cam.shot([at.x + away.x * 0.12, at.y + 0.03, at.z + away.z * 0.12], to, 5, { ease: 'out' });
      G.beat = 'blade';
      const c0 = V.rig.bladeMat.color.clone();
      await d.wait(0.9);
      await d.tween(2.0, (u) => V.rig.bladeMat.color.copy(c0).multiplyScalar(1 + 1.2 * u * u));
      await d.wait(1.0);
      V.lit = d.every(() => V.rig.bladeMat.color.copy(c0).multiplyScalar(2.2 + 0.35 * Math.sin(G.time * 2.6))); // (and it beats, as his did in the fight, until it breaks)
      cam.shot(ho3(-5.0, 2.0, -1.6), ho3(0.2, 1.4, 4.6));
      cam.shot(ho3(-4.6, 1.9, -1.2), ho3(0.2, 1.4, 4.6), 9);
      await d.wait(0.5);
    }
    await d.talk([['Sergeant', 'Corporal. Come away from it.']]); // (Hale's "Somebody tell me that's the last of them" told what was coming, and is cut: a plain order, the last thing he asks of him)
    await d.wait(1.0);
    cam.shot(ho3(-3.2, 0.45, -4.4), ho3(-0.6, 1.0, 1.4));
    cam.shot(ho3(-3.0, 0.5, -4.0), ho3(-0.6, 1.0, 1.4), 5); // from the sand behind the dead one: his back, and the door
    await d.wait(0.9);
    SFX.tele();
    V.dead = false;
    V.play(C(1.4, [0, PZ.prone], [0.55, PZ.kneel], [1.1, PZ.rise3, 'i'], [1.4, PZ.guard]), 0.2);
    d.tween(0.5, (u) => lieOn(V, 1 - u)).catch(() => {});
    wj.visible = true;
    sw.removeFromParent(); // (his sword back in his hand)
    {
      const p = V.pos.clone();
      p.y += 0.3;
      FX.sparks.emit(p, 14, 2.2, 0x9ff0e0, 0.9, { up: 1.2 });
    }
    await d.wait(1.5);
    S.corin.mood = 1;
    ui.say('Corin', 'Corporal—!', 1.6); // (draft)
    // (Owner's thought, 6 Dec 2026: the shield rush is taught at the muster and never seen again.) It is how he gets there: the
    // same rush he put the yard hand on his back with in the ring, shield first, and this time it knocks the corporal out of the
    // blade's way and leaves the sergeant standing where he stood.
    V.stop(0.1);
    V.go(...ho(-0.75, 0.75), 4.4);
    sg.watch = null;
    sg.go(...ho(-0.3, 1.85), 5.6);
    sg.play(eClip('bash', 0.34, 0.5), 0.1);
    sg.flashCol = [1, 0.15, 0.1];
    sg.flash = 0.5;
    {
      const t0 = G.time;
      await d.until(() => (!V.to && !sg.to) || sg.dist(P) < 1.25 || G.time - t0 > 1.3);
    }
    V.to = sg.to = null;
    V.vel.set(0, 0, 0);
    sg.vel.set(0, 0, 0);
    if (sg.dist(P) < 2.4) {
      const a = Math.atan2(P.pos.x - sg.pos.x, P.pos.z - sg.pos.z);
      SFX.clang();
      P.state = 'cine';
      P.play(CL.hit, 0.05);
      P.vel.set(Math.sin(a) * 5.5, 0, Math.cos(a) * 5.5);
    }
    sg.face = sg.angleTo(V);
    V.face = V.angleTo(sg);
    cam.shot(ho3(-3.3, 1.35, 2.9), ho3(-0.5, 1.15, 1.35));
    cam.shot(ho3(-3.1, 1.35, 2.8), ho3(-0.5, 1.15, 1.35), 4); // side on: the two of them, the corporal just beyond
    V.play(eClip('thrust', 0.2, 2.2), 0.05);
    SFX.swing(0.5);
    await d.wait(0.31);
    {
      const dir = new T.Vector3(sg.pos.x - V.pos.x, 0, sg.pos.z - V.pos.z).normalize(),
        hp = sg.pos.clone().setY(sg.pos.y + 1.2);
      SFX.hit();
      blood(hp, dir, 2, true);
      sg.flash = 0.35;
      G.beat = 'thrust'; /* (for the playtest: the blow has no hitstop to wait on any more) */
    }
    sg.play(CL.hit, 0.05);
    P.state = 'cine';
    turnTo(d, P, P.angleTo(sg), 0.35).catch(() => {});
    await d.wait(0.75);
    sg.play(eClip('slash', 0.28, 1.0), 0.08);
    SFX.swing(0.6);
    await d.wait(0.4); // run through, he cuts it down himself
    SFX.hit();
    SFX.shatter();
    {
      const p = V.pos.clone();
      p.y += 1.1;
      FX.sparks.emit(p, 26, 5, 0x9ff0e0, 0.9);
      FX.grit.emit(p, 20, 3.5, 0xbff5ea, 1.1); // the blade breaks off in him: his last life was spent getting up
      V.lit();
      V.root.updateMatrixWorld(true);
      const a = V.rig.wBase.getWorldPosition(new T.Vector3()),
        b = V.rig.wTip.getWorldPosition(new T.Vector3());
      for (const m of V.rig.blade) m.visible = false;
      breakGlass(a, b.sub(a), 0.45, {
        n: 4,
        scale: 0.9,
        kick: new T.Vector3(V.pos.x - sg.pos.x, 0.4, V.pos.z - sg.pos.z).normalize(),
      });
    }
    V.lie(C(0.8, [0, PZ.hit], [0.8, PZ.prone, 'i']));
    d.tween(0.8, (u) => lieOn(V, u * u)).catch(() => {});
    await d.wait(1.1);
    turnTo(d, sg, sg.angleTo(P), 0.6).catch(() => {});
    sg.play(C(1.0, [0.35, PZ.d1], [1.0, pose({ spine: [0.2], chest: [0.05], neck: [0.12] }, PZ.kneel)]), 0.3); // to his knees, but upright: he is still looking at him
    await d.wait(1.0); // (this wait and the one on the lifted face below had been swallowed by the comments before them: direction pass, P1)
    P.play(C(0.7, [0.7, PZ.kneelBy]), 0.3);
    {
      const f = sg.face,
        la = sg.lookP;
      sg.dress({ ...SGT, glass: 1, wound: 1 });
      sg.face = f;
      sg.lookP = la;
    } // the glass is in the wound, and climbing
    const close = () => {
      cam.shot(ho3(2.3, 1.0, 3.0), eye(sg, 0.9));
      cam.shot(ho3(2.15, 1.0, 2.9), eye(sg, 0.9), 9);
    };
    close(); // from the side, between two who kneel: the pair of them, his face to us
    sg.lookP = -0.15;
    await d.wait(0.9);
    await d.talk([['Sergeant', "...Huh. Right through. It doesn't even hurt. It's just cold."]]);
    deep('sealed');
    await d.talk([['Sergeant', "Don't. I can feel it going up. ...Get them home, Corporal."]]);
    await d.wait(1.1);
    SFX.tele();
    sg.dress({ ...SGT, glass: 1, wound: 1, eye: 0x3fd0bc, rim: 0x3c8f84 });
    sg.lookP = -0.4; // the eyes light, and the head comes up
    {
      const p = sg.pos.clone();
      p.y += 0.9;
      FX.sparks.emit(p, 18, 1.6, 0x9ff0e0, 1.4, { grav: -1.2, up: 0.8 });
    }
    cam.shot(ho3(-1.45, 1.0, 2.9), eye(sg, 1.0));
    cam.shot(ho3(-1.35, 1.0, 2.85), eye(sg, 1.0), 12); // close, from his open side (the shield is on the other): the lifted face
    await d.wait(1.2);
    await d.talk([
      ['The glass', '...There you are.'],
      ['The glass', "A yard hand. A corporal. You do keep starting again, don't you?"],
      ['The glass', 'Nobody remembers you. ...Except me.'],
    ]); // (draft: the last line; the rule, said as a threat)
    await d.wait(1.8); // (owner, 16 Dec 2026: his thought "...Him." is cut, with every other thought; the lit face holds a beat)
    // and he is glass, like the rest
    {
      const p = sg.pos.clone();
      p.y += 0.8;
      FX.sparks.emit(p, 40, 4, 0x9ff0e0, 1.0);
      SFX.shatter();
      G.shake = Math.max(G.shake, 0.15);
      st.position.set(sg.pos.x, sg.pos.y, sg.pos.z);
      st.rotation.y = sg.face;
      st.visible = true;
      sg.setVisible(false);
    }
    P.state = 'loco';
    P.stop(0.7);
    await d.wait(1.6);
    cam.shot(ho3(4.2, 1.6, -0.8), ho3(-0.4, 1.0, 2.2));
    cam.shot(ho3(3.9, 1.6, -0.6), ho3(-0.4, 1.0, 2.2), 10);
    S.corin.post = [...ho(-1.5, 1.0), S.corin.angleTo(sg)];
    S.corin.postSp = 2.6;
    S.corin.mood = 0.7;
    G.freezeAI = false;
    for (const e of G.enemies) e.hold = true;
    await d.talk([
      ['Corin', 'Sergeant? ...Sergeant!'],
      ['Wren', "Don't touch him. He's gone. He's like the rest of them now."],
      ['Brann', "That wasn't his voice. Corporal, who was he talking to?"],
      ['Corin', 'He was talking to you.'],
    ]);
    cam.shot(ho3(-2.4, 2.05, 0.9), eye(P, 1.45)); // (over the bowed head of the driver who kneels there, not through it)
    cam.shot(ho3(-2.2, 2.05, 1.1), eye(P, 1.45), 8);
    await d.wait(1.5);
    await d.talk([
      [CPL, 'Break it. The door. Every piece of it.'],
      [CPL, 'Then we carry him home.'],
    ]);
    // ---- Book One's last beat (director's audit, Dec 2026, item 4). Breaking it is his mistake, and this time it is seen: glass
    // can't be destroyed, only made into more pieces. The first blow is his own; the door goes over; the picture holds on what is
    // left. Then the pieces in the sand light, one by one, all round him: every one is an eye. Among them lies the point of a
    // sword's blade. A cut to the Door, far away, and the one behind it looking out. Black. Nothing is said, and he thinks nothing aloud.
    // (It used to fade to black on his order, with the sound of it breaking.)
    const RB = L.hollow.rubble,
      look = (y, p, dur) => {
        const y0 = P.lookY,
          p0 = P.lookP;
        return d.tween(dur, (u) => {
          const e = u * u * (3 - 2 * u);
          P.lookY = y0 + (y - y0) * e;
          P.lookP = p0 + (p - p0) * e;
        });
      };
    await d.wait(0.6);
    hush();
    for (const e of G.enemies) e.setVisible(false);
    stopMusic(4); // (and the ending has no music: the wind, the blow, the glass)
    cam.shot(ho3(DX + 1.5, 1.45, DZ - 7.4), ho3(DX, 1.75, DZ)); // from behind him, still: the door, and him going up to it
    P.state = 'loco';
    await stroll(d, ...ho(DX, DZ - 1.75), 1.5, 6);
    await turnTo(d, P, 0, 0.3);
    await d.wait(0.7);
    P.state = 'cine';
    P.cineTrail = true;
    P.play(CL.hw, 0.3);
    await d.wait(0.85);
    P.play(CL.hs, 0.03);
    SFX.swing(0.5);
    await d.wait(0.12);
    {
      const at = new T.Vector3(...ho3(DX, 1.7, DZ)),
        out = new T.Vector3(0, 0.5, -1.2);
      SFX.big();
      SFX.shatter(true);
      G.shake = Math.max(G.shake, 0.3);
      L.hollow.door.visible = false;
      RB.show(true);
      cam.shot(ho3(7.4, 4.6, -4.4), ho3(DX - 0.4, 0.9, DZ - 1.5)); // and wide as it goes: the hollow, the ones who kneel, the five of them
      FX.sparks.emit(at, 70, 6, 0x9ff0e0, 0.9, { boost: 2 });
      FX.grit.emit(at, 60, 5, 0xbff5ea, 1.4, { up: 1 });
      for (const [x, y] of [
        [-1.1, 0.4],
        [-1.2, 1.6],
        [-0.5, 2.9],
        [0, 3.4],
        [0.5, 2.9],
        [1.2, 1.6],
        [1.1, 0.4],
      ])
        breakGlass(new T.Vector3(...ho3(DX + x, y, DZ)), new T.Vector3(x * 0.2, 1, 0), 0.9, {
          n: 5,
          scale: 2.2,
          kick: out,
        });
    }
    await d.wait(0.7);
    P.cineTrail = false;
    P.stop(0.9);
    P.state = 'loco';
    P.calm = true;
    await d.wait(3.2);
    clearGlass(); // held, on what is left of it (the pieces thrown lie lit, and what lies there must be dull: they go on the cut)
    cam.shot(ho3(DX - 2.9, 0.2, DZ - 4.4), ho3(DX + 0.6, 0.12, DZ - 1.2)); // down on the sand among the pieces: dull glass, and his boots beyond
    await d.wait(1.6);
    await d.tween(4.2, (u) => RB.light(0.035 * u * u)); // one. Then another. Then a few.
    cam.hold(ho3(DX + 2.1, 1.2, DZ + 1.5), eye(P, 1.5), { lens: 0.68, hand: 0.012 }); // on him, long lens, from where the door stood: the light comes up under his chin
    d.tween(2.2, (u) => RB.light(0.035 + 0.14 * u)).catch(() => {});
    await d.wait(0.5);
    await look(0.7, 0.25, 0.7);
    await d.wait(0.4);
    await look(-0.75, 0.2, 0.9);
    await d.wait(0.5);
    cam.hold(ho3(-8.6, 8.4, -8.2), ho3(0.4, 0, 3.4), { lens: 1.15 });
    look(0, 0.1, 0.8).catch(() => {}); // from high on the rim: he stands in a field of them
    await d.tween(4.6, (u) => RB.light(0.175 + 0.825 * u * (2 - u)));
    await d.wait(2.4);
    {
      const [bx2, bz2] = RB.at;
      cam.shot(ho3(bx2 + 1.1, 1.35, bz2 - 1.0), ho3(bx2, 0.03, bz2), 0, { lens: 0.7 });
      cam.shot(ho3(bx2 + 0.92, 1.15, bz2 - 0.85), ho3(bx2, 0.03, bz2), 6, { ease: 'out' });
    } // at his feet: this one is not a splinter. The point of a blade
    await d.wait(1.5);
    await d.tween(1.3, (u) => RB.sword(u));
    await d.wait(2.4);
    // the Door, far away: shut, sealed, and behind its glass, him, looking out (the corporal is not in it, and is not changed for it)
    G.resetWorld({ player: [0, -17, PI], look: 'corporal', corin: null, gate: 'door' });
    P.setVisible(false);
    P.controlEnabled = false;
    G.cinematic = true;
    ui.cinematic(true);
    ui.letterbox(true);
    L.shade(1, 0);
    cam.hold([-0.45, 1.5, -22.6], [0.42, 1.98, -27.8], { lens: 0.6 });
    if (G.warm) G.warm();
    await d.wait(0.9);
    await d.tween(1.1, (u) => L.shade(1, u));
    await d.wait(2.3);
    ui.fade(1, 0);
    await d.wait(2.2);
    ui.letterbox(false);
    P.setVisible(true);
    // Book One ends here (director's audit, Dec 2026, item 5; it used to run on into the first night at the ruins). One card: the
    // official record, which is wrong, and the player knows it. That is what "unsung" means. (Drafts.)
    await d.chronicle(
      'Report of the Western Watch',
      [
        'Sergeant of the well picket: killed by raiders.', // (draft)
        'Twelve drivers: not found.', // (draft)
        '<em>More to come.</em>',
      ],
      TAP,
    );
    if (G.finish) G.finish(); // the game is done: the title offers a new game and the chapters
    G.toTitle();
  },
});
