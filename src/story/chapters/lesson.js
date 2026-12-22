// The 'lesson' chapter. Moved whole from mission.js; what several chapters share is in helpers.js.
import * as T from 'three';
import { G } from '../../core/game.js';
import { playMusic, musicVol } from '../../core/audio.js';
import { PI, clamp, wrap } from '../../core/util.js';
import { ui } from '../../ui/hud.js';
import { cam } from '../../world/camera.js';
import { Extra } from '../../actors/extra.js';
import { JI } from '../../actors/rig.js';
import { LOOKS, TYPES } from '../../actors/data.js';
import {
  stage,
  stroll,
  closeOn,
  pass,
  turnTo,
  march,
  settled,
  fr,
  fr3,
  SQ,
  SC,
  BOY_SCALE,
  OFF,
  ME,
  camp,
  drillWith,
  learned,
  teach,
  runTo,
  beside,
} from '../helpers.js';

// 'lesson' ("the first lesson"; split off the picket, owner, 6 Dec 2026: the picket was getting long). The javelin drill on the
// pan, the morning of the burial, straight on from the crest. Its own chapter: the grief ends with the picket, this is the boy
// starting to learn, and a retry or a chapter pick starts here instead of replaying the corporal's death.
stage('lesson', {
  checkpoint: true,
  async run(d) {
    const P = G.player,
      L = G.level,
      tall = innerWidth < innerHeight;
    ui.fade(1, 0);
    const take = () => {
      P.controlEnabled = false;
      P.lock = null;
      P.calm = true;
      G.cinematic = true;
      ui.cinematic(true);
      ui.objective('');
      L.marker(null);
      ui.hideDialogue();
    };

    // ---- the same morning, out on the pan past the stakes (owner, 28 Nov 2026: the player learns by teaching Corin). Until 12 Dec
    // 2026 it opened on the next sunrise at the well: he laid the corporal's buckler and a short sword on its stones, the boy came for
    // water and found them, and they walked out past the stakes in play (owner: from the corporal's death it was minutes before
    // anything happened). Now the crest ends on "Follow me.", and this opens on the two of them coming out to Hale and Brann, the boy
    // with his brother's buckler and sword from the grave (the fade covers where he got them). He tells them what the boy wants; they
    // look at each other, and nod. Then every lesson there is, one after another (owner, 18 Dec 2026): three with javelins, on Hale;
    // two with the sword, on Hale's cut and round Brann's shield; two for a crowd, through that shield and, with both of them coming at him, one off his feet. The player does each; the boy looks
    // on, and has no go of his own. Whenever the two of them are in a scene the man's eyes are on the boy. It ends on the one
    // laugh of the morning, the boy's, "Go fetch the water.", and the boy's nod. All lines are drafts.
    G.resetWorld({
      site: 'front',
      sky: 'morning',
      look: 'ranker',
      player: [...fr(4.6, -29.4), -0.55],
      corin: null,
      quiet: true,
    });
    G.freezeAI = true;
    take();
    L.front.light(true, 0.16); // (the beacon burnt low on its rock, still smoking, as from the crest)
    L.front.camp({ grave: true });
    camp(d, 'day'); // the camp about its morning behind them
    const giveS = (yaw) => {
      G.cinematic = false;
      ui.cinematic(false);
      ui.letterbox(false);
      P.calm = false;
      cam.behind(yaw ?? null, 0.9);
      P.controlEnabled = true;
    }; // (eased: a hand-over in this scene never jumps)
    // the boy at his shoulder, his brother's buckler on his arm and the short sword at his side
    const lad = new Extra(LOOKS.lad, ...fr(3.4, -30.0), -0.55, { scale: BOY_SCALE, name: 'CORIN' });
    // Hale and Brann, already out on the pan (Hale as he will stand there: the drill's look, his javelins)
    const HALE = SQ('hale', TYPES.drill.look),
      hl = new Extra(HALE, ...fr(2.4, -23.6), PI + 0.25, { scale: SC('hale'), name: 'HALE' }),
      bn = new Extra(SQ('brann', OFF), ...fr(0.1, -23.3), PI - 0.25, { scale: SC('brann'), name: 'BRANN' }); // (together, waiting for them: owner, 10 Dec 2026, the meet is back)
    hl.watch = P;
    bn.watch = P; // (they have turned to watch the two of them come out)

    // His eyes on whoever `eyes` is (owner, 10 Dec 2026: the yard hand was often not looking at Corin, and it hurt the scene). As an
    // Extra's `watch`: the head keeps on him, and once he is well off to one side (or a little off and standing still) the body comes
    // round after the head, stepping (P.stepRound), a little past him if he is still going. Only while nothing else has the man: no
    // clip, not the player's; walking, only the head, and only when the boy is that way.
    let eyes = null,
      wheel = false,
      lead = 0;
    d.every((dt) => {
      if (eyes && P.controlEnabled) look(null); // (his head is his own again when the player has him)
      if (!eyes || P.state !== 'loco') {
        if (wheel) {
          wheel = false;
          P.stepRound = false;
        }
        return;
      }
      const a = P.angleTo(eyes),
        off = wrap(a - P.face),
        moving = Math.hypot(eyes.vel.x, eyes.vel.z) > 0.5;
      if (P.walk) {
        wheel = false;
        P.stepRound = false;
        P.lookY = Math.abs(off) < 1.3 ? clamp(off, -0.9, 0.9) : 0;
        return;
      }
      if (!wheel && Math.abs(off) > (moving ? 0.6 : 0.3)) {
        wheel = true;
        lead = moving ? Math.sign(off) * 0.12 : 0;
      }
      if (wheel && Math.abs(P.turnTo(a + lead, 2.0, dt)) < 0.04) wheel = false;
      P.stepRound = wheel;
      P.lookY = clamp(wrap(a - P.face), -0.9, 0.9);
    });
    const look = (who) => {
      eyes = who;
      if (!who) {
        wheel = false;
        P.stepRound = false;
        P.lookY = 0;
      }
    };
    const pivot = async (to, dur) => {
      P.stepRound = true;
      await turnTo(d, P, to, dur);
      P.stepRound = false;
    }; // (a turn on the spot, stepping)

    // ---- the two of them waiting. He tells them what the boy wants; they look at each other, and nod. (Owner, 10 Dec 2026: put back.
    // Cut on 8 Dec for length, it left the lesson starting out of nowhere; it is the way into it.) The two come in side on, from the
    // east (only while walking: from there each pair stands one behind the other), already walking as the picture comes up.
    playMusic('well', { cross: 3, fade: 6, over: true, vol: 0.5 }); // quietly; it comes up at the laugh
    G.beat = 'meet';
    cam.hold(tall ? fr3(10.5, 1.8, -25.0) : fr3(7.4, 1.6, -25.0), fr3(1.2, 1.1, -25.0), { lens: tall ? 1.1 : 0.85 });
    ui.fade(0, 1.8);
    const mid = fr(1.25, -23.45),
      toMid = (x, z) => Math.atan2(mid[0] - x, mid[1] - z);
    P.lookY = 0;
    P.lookP = 0;
    await Promise.all([
      stroll(d, ...fr(2.9, -26.6), 1.5, 6),
      (lad.go(...fr(-0.4, -26.8), 1.6, toMid(...fr(-0.4, -26.8))), d.until(() => !lad.to)),
    ]);
    await pivot(Math.atan2(mid[0] - P.pos.x, mid[1] - P.pos.z), 0.5);
    // then from behind the two of them, low between their shoulders: Hale and Brann facing the camera, so the look between them reads
    cam.hold(tall ? fr3(1.2, 1.7, -30.2) : fr3(1.2, 1.7, -29.0), fr3(1.25, 1.3, -23.45), { lens: tall ? 0.95 : 0.85 });
    await d.wait(0.6); // (the two of them wide apart at the frame's edges, Hale and Brann between)
    await pass(d, ME, 'He wants to learn javelins.');
    // They look at each other: they know what killed his brother. (Owner, 10 Dec 2026: turning only their heads, a quarter turn
    // each, it looked odd.) Each comes most of the way round to the other, stepping (`faceTo`), and the head takes the rest; the
    // head is set against what the turn is still owed (`headY`, which leads it), so it never swings past him.
    hl.watch = null;
    bn.watch = null;
    const eyeK = { v: 0 },
      f0h = hl.face,
      f0b = bn.face;
    const eyeOn = d.every(() => {
      for (const [e, o] of [
        [hl, bn],
        [bn, hl],
      ])
        e.lookY = eyeK.v * (clamp(wrap(e.angleTo(o) - e.face), -1.1, 1.1) - e.headY);
    });
    hl.faceTo = wrap(f0h + wrap(hl.angleTo(bn) - f0h) * 0.6);
    await d.wait(0.15);
    bn.faceTo = wrap(f0b + wrap(bn.angleTo(hl) - f0b) * 0.6);
    await d.tween(0.6, (u) => {
      eyeK.v = u * u * (3 - 2 * u);
    });
    await d.wait(0.9);
    const nod = (e) =>
      d.tween(0.7, (u) => {
        e.lookP = 0.3 * Math.sin(PI * u);
      }); // a nod each
    await Promise.all([nod(hl), d.wait(0.25).then(() => nod(bn))]);
    await d.wait(0.3);
    hl.faceTo = f0h;
    bn.faceTo = f0b;
    await d.tween(0.6, (u) => {
      eyeK.v = 1 - u * u * (3 - 2 * u);
    });
    eyeOn();
    hl.lookY = 0;
    bn.lookY = 0;
    await d.wait(0.3);

    // ---- on the pan. The two who will be partners swap for the drill's figures behind the cut (the same looks, standing where they stood).
    const HM = fr(4.6, -19.0),
      MK = fr(2.2, -26.6);
    const H = drillWith('drill', 'HALE', HALE, SC('hale'), [hl.pos.x, hl.pos.z], hl.face);
    H.jSp = 13.5;
    H.hold = true;
    hl.ok = false;
    hl.disposed = true;
    hl.dispose();
    G.extras.splice(G.extras.indexOf(hl), 1);
    const Co = G.corin;
    Co.setVisible(true);
    Co.wear('lad', BOY_SCALE);
    Co.place(lad.pos.x, lad.pos.z, lad.face);
    Co.setMode('cine');
    Co.animate(0, G.time);
    G.spar = true;
    lad.dispose();
    G.extras.splice(G.extras.indexOf(lad), 1);
    bn.watch = null;
    bn.live = { k: 0.6, seed: 2.2 };
    G.blunt = true;
    // (Owner, 18 Dec 2026: Brann paced about at the back all through the first lines until he found his footing. He walked to his
    // place as the others took their marks, and then, watching the corporal, stepped round after him.) He is in his place on the
    // cut, and stands: only his head follows the corporal, eased.
    let bnOn = true;
    d.every((dt) => {
      if (bnOn) bn.lookY += (clamp(wrap(bn.angleTo(P) - bn.face), -0.8, 0.8) - bn.lookY) * Math.min(1, 3 * dt);
    });
    const MSH = beside({ pos: { x: MK[0], z: MK[1] } }, { pos: { x: HM[0], z: HM[1] } }, 9.5, 2.4),
      MS = MSH.s; // the master: side on to the boy's mark and Hale's, and every shot of the boy's tries on that side
    // Two spots, the same for every lesson (owner, 7 Dec 2026: keep it contained): MK, on the line to Hale, for the corporal, showing
    // the move; WAIT, a little back from it on the far side of the line from the camera, for the boy, watching.
    const WAIT = (() => {
      const lx = HM[0] - MK[0],
        lz = HM[1] - MK[1],
        l = Math.hypot(lx, lz),
        ux = lx / l,
        uz = lz / l;
      return [MK[0] - uz * MS * 2.6 - ux * 0.6, MK[1] + ux * MS * 2.6 - uz * 0.6];
    })();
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
    {
      const l = Math.hypot(HM[0] - MK[0], HM[1] - MK[1]),
        ux = (HM[0] - MK[0]) / l,
        uz = (HM[1] - MK[1]) / l,
        mx = (MK[0] + HM[0]) / 2,
        mz = (MK[1] + HM[1]) / 2,
        ax = (MK[0] + WAIT[0]) / 2,
        az = (MK[1] + WAIT[1]) / 2;
      const lvl = (g) => L.height(mx - uz * g * 9, mz + ux * g * 9),
        SD = lvl(1) < lvl(-1) ? 1 : -1; // (the level side, by the ground itself: `MS` is not the same side on an upright screen)
      const at = (bx, bz, dd, al, y) => {
        const x = bx - uz * SD * dd + ux * al,
          z = bz + ux * SD * dd + uz * al;
        return [x, L.height(x, z) + y, z];
      };
      if (tall)
        cam.hold(at(MK[0], MK[1], 5.0, 6.5, 1.8), [ax, L.height(ax, az) + 1.0, az]); // (upright there is no room for the whole line: the two of them taking their marks, from up the line so the boy shows past the man and their faces are to the lens; Hale walks out behind the camera)
      else cam.hold(at(mx, mz, 7.4, 0, 1.6), [mx, L.height(mx, mz) + 1.0, mz]);
      // Brann, in his place on the cut: across the line from the camera and back from the marks, clear of the two of them on either screen
      {
        const [x, , z] = at(MK[0], MK[1], -5.2, -2.6, 0);
        bn.to = null;
        bn.faceTo = null;
        bn.place(x, z, 0);
        bn.face = Math.atan2(mx - x, mz - z);
        bn.vel.set(0, 0, 0);
      }
    }
    G.beat = 'why';
    const toHM = (c) => Math.atan2(HM[0] - c.pos.x, HM[1] - c.pos.z),
      toMK = (c) => Math.atan2(MK[0] - c.pos.x, MK[1] - c.pos.z);
    const onMark = march(d, H, ...HM, 2.3).catch(() => {});
    const hTurn = onMark.then(async () => {
      H.vel.set(0, 0, 0);
      H.stepRound = true;
      await turnTo(d, H, toMK(H), 0.8);
      H.stepRound = false;
    });
    await Promise.all([
      stroll(d, ...MK, 1.6, 4)
        .then(() => onMark)
        .then(() => pivot(toHM(P), 0.6)),
      runTo(d, Co, ...WAIT, 2.0, 5).then(async () => {
        Co.stepRound = true;
        await turnTo(d, Co, toHM(Co), 0.5);
        Co.stepRound = false;
      }),
      onMark.then(() => d.wait(0.5)),
    ]);
    // he says what the move is for to the boy, half turned to him, his eyes on him (one line, going by: owner, 7 Dec 2026)
    {
      const a = toHM(P),
        off = wrap(P.angleTo(Co) - a);
      await pivot(wrap(a + off * 0.45), 0.5);
      P.lookY = clamp(wrap(P.angleTo(Co) - P.face), -0.9, 0.9);
    }
    await pass(d, ME, "If you're facing a man with a javelin, keep him in front of you. When his arm goes back, move.");
    P.lookY = 0;
    await Promise.all([hTurn, pivot(toHM(P), 0.5)]);
    H.vel.set(0, 0, 0);
    H.home = [...HM];
    Co.setMode('idle');
    await d.wait(0.3);
    G.quiet = false;
    H.hold = false;
    const THROW = TYPES.drill.moves[1];
    let hold = true,
      gap = 3.0,
      next = 0,
      wait = () => false;
    // Hale throws at him every few seconds while a lesson wants it (not while anyone is talking, and not, when `wait` says so)
    d.every(() => {
      if (hold || G.talking || G.cinematic || !P.controlEnabled || wait()) {
        next = Math.max(next, G.time + 1.0);
        return;
      }
      if (G.time > next && (H.state === 'chase' || H.state === 'circle')) {
        H.startMove(THROW);
        next = G.time + gap;
      }
    });
    const javAt = (c) => G.missiles.find((j) => !j.spent && j.at === c);
    const sweep = () => {
      for (const s of G.stuck) s.t = 0;
    }; // javelins left lying from the lesson before are gone before the next (owner, 7 Dec 2026: one was still there to throw)
    // (Owner, 18 Dec 2026: the boy's own go after each move is cut, and the sword lessons that for a day were Hale's and Brann's at
    // the black tents are here, shown to the boy: every move, one after another, done by the player with the boy looking on. What
    // a move is for is one line going by, with the corporal still in the player's hands; nobody changes places. The full heavy
    // blow is not taught: the waystation taught the heavy blow.)
    const tell = async (line) => {
      hold = true;
      sweep();
      await pass(d, ME, line);
    }; // (Hale throws nothing while it is said)

    // 1. the side roll: out of a javelin's way, keeping the thrower in front of him
    G.freezeAI = false;
    giveS();
    P.lock = H;
    hold = false;
    next = G.time + 1.4;
    let rolled = false,
      plain = false;
    const rollWatch = d.every(() => {
      if (P.state !== 'roll' || P.aT > 0.05) return;
      const live = javAt(P) || (H.state === 'wind' && H.mv.throw);
      if (G.time - P.sideT < 0.1) {
        if (live) rolled = true;
      } else if (!plain) {
        plain = true;
        ui.hint('Stay locked on and roll sideways: hold left or right, then {d}');
      }
    });
    await teach(
      d,
      'SIDE ROLL',
      "Show Corin: roll out of a javelin's way",
      'As his arm goes back, hold left or right and press {d}',
      () => rolled && (hold = true),
    );
    rollWatch();
    hold = true;
    await d.until(() => !javAt(P) && H.state !== 'wind' && H.state !== 'strike');
    await settled(d, 1.2);

    // 2. the parry: knocked down at his feet, and thrown back
    await tell("Sometimes there's nowhere to go. ...Then knock it down, and it's yours.");
    P.lock = H;
    gap = 3.4;
    hold = false;
    next = G.time + 1.0;
    let parried = false,
      thrown = false,
      laidT = 0;
    wait = () => {
      const s = G.stuck.some((x) => Math.hypot(x.at.x - P.pos.x, x.at.z - P.pos.z) < 2.4);
      if (!s) laidT = 0;
      else if (!laidT) laidT = G.time;
      return thrown || P.state === 'jav' || (s && G.time - laidT < 7);
    }; // (he waits while a javelin lies at the corporal's feet, so there is time to pick it up, and while it is being picked up and thrown: owner, 7 Dec 2026, he wound up one more as it came back at him)
    const offP = G.on((k, e) => {
      if (k === 'javParried') parried = true;
      else if (k === 'throwback' && parried) thrown = true;
    });
    const H2 = 'Now pick it up and throw it back: {t}';
    const pHint = d.every(() => {
      if (parried && !thrown && ui._hint !== H2) ui.hint(H2);
    });
    // (owner, 12 Dec 2026: PARRY came up only after the throw back, which was confusing) its banner comes on the parry itself; the
    // throw back is a step of its own, with its own objective and banner
    await teach(
      d,
      'PARRY',
      'Show Corin: knock a javelin down',
      'When it is a step away, press and hold {b} to knock it down at your feet',
      () => parried,
    );
    ui.objective('Show Corin: throw it back');
    await d.until(() => thrown);
    hold = true;
    learned(d, 'THROW BACK');
    await d.wait(1.0);
    ui.objective('');
    pHint();
    hold = true;
    wait = () => false;
    await d.until(() => !G.missiles.some((j) => j.friendly && !j.spent));
    offP();
    await settled(d, 1.2);

    // 3. the leaping cut: running a thrower down, who gives ground (he backs off within his ring as the corporal comes)
    let leapt = false;
    const offL = G.on((k, e) => {
      if (k === 'landed' && e.enemy === H && e.atk.key === 'sa') leapt = true;
    });
    await tell('A thrower wants distance. Never give him any.');
    P.lock = null;
    H.puppet = 'back';
    H.home = [...HM];
    await teach(
      d,
      'LEAPING CUT',
      "Show Corin: run a thrower down before he's ready",
      'Without locking on, run straight at him and strike ({l}) on the run',
      () => leapt,
    );
    offL();
    H.puppet = 'stand';
    G.taughtJav = true;
    await settled(d, 1.2);

    // ---- the sword. Out to black for a second and back (owner, 18 Dec 2026: a reset, not a cut straight to it): the corporal back
    // on his mark, and Hale and Brann side by side in front of him, facing him, Hale with his javelins put down and Brann with a
    // shield. The boy stays where he has watched from all along (owner, 18 Dec 2026: he only watches; every move is shown on Hale
    // or Brann). First the two of them as themselves (Ally sparring): Hale's cut turned, and round Brann's shield.
    await d.wait(1.4);
    take();
    ui.letterbox(false);
    hold = true;
    ui.fade(1, 0.5);
    await d.wait(0.9);
    sweep(); // (the wait: the move's banner has faded first)
    const LN = Math.hypot(HM[0] - MK[0], HM[1] - MK[1]),
      UX = (HM[0] - MK[0]) / LN,
      UZ = (HM[1] - MK[1]) / LN,
      NX = -UZ * MS,
      NZ = UX * MS; // (U: up the line to Hale's old mark; N: across it, away from the master's side)
    const onPan = (u, n) => [MK[0] + UX * u + NX * n, MK[1] + UZ * u + NZ * n],
      pan3 = (u, n, y) => {
        const [x, z] = onPan(u, n);
        return [x, L.height(x, z) + y, z];
      };
    const HA = onPan(3.6, -1.1),
      BA = onPan(3.6, 1.1),
      back = Math.atan2(-UX, -UZ); // their two marks: side by side, a sword's reach and a half in front of his
    const onMarks = () => {
      P.place(...MK, Math.atan2(UX, UZ));
      P.state = 'loco';
      P.stop(0.1);
      P.lookY = P.lookP = 0;
      P.vel.set(0, 0, 0);
      P.pos.y = L.height(P.pos.x, P.pos.z);
    };
    // the shot for both resets: from behind the corporal's shoulder on the master's side, the two of them facing the lens, the boy beyond
    const both = () => {
      if (tall) cam.shot(pan3(-3.6, -2.6, 2.3), pan3(3.6, 0, 1.0), 0, { lens: 1.15 });
      else cam.shot(pan3(-2.8, -2.4, 1.9), pan3(3.6, 0.2, 1.1));
    };
    onMarks();
    H.hold = true;
    H.setVisible(false);
    H.gone = true;
    bnOn = false;
    bn.dispose();
    G.extras.splice(G.extras.indexOf(bn), 1);
    const Ha = G.enlist({
      soldier: true,
      name: 'HALE',
      look: SQ('hale', TYPES.drillman.look),
      scale: SC('hale'),
      slot: [0, 0],
      at: [...HA, back],
    });
    const Ba = G.enlist({
      soldier: true,
      name: 'BRANN',
      look: SQ('brann', TYPES.drillshield.look),
      scale: SC('brann'),
      slot: [0, 0],
      at: [...BA, back],
    });
    for (const a of [Ha, Ba]) {
      a.setMode('idle');
      a.face = a.angleTo(P);
      a.animate(0, G.time);
    }
    G.beat = 'sword';
    both();
    await d.wait(0.3);
    ui.fade(0, 0.6);
    await d.wait(0.7);
    await pass(d, ME, "That's javelins. Now the sword. ...Hale. Come at me, like you mean it.");
    // 4. the riposte, on Hale: he cuts, and it is turned
    Ha.setMode('attack');
    giveS();
    P.lock = Ha;
    let rip = false;
    const offR = G.on((k, e) => {
      if (k === 'spar' && e.kind === 'riposte') rip = true;
    });
    await teach(
      d,
      'RIPOSTE',
      'Show Corin: turn a cut, and strike back',
      'Press and hold {b} as his sword comes down, then strike ({l}) while he reels',
      () => rip,
    );
    offR();
    Ha.setMode('idle');
    await settled(d, 1.2);
    // 5. the rolling cut, on Brann behind his shield
    // (Owner, 18 Dec 2026: Brann was still more or less behind Hale, and had to be walked up to.) While it is said Hale falls
    // back up the line out of the way, and Brann comes up to stand a sword's reach in front of the corporal, wherever he is.
    P.lock = null;
    {
      const said = pass(d, ME, 'Brann. Shield up, and keep me off you.');
      Ha.setMode('cine');
      Ba.setMode('cine');
      const t0 = G.time,
        r = 2.4;
      let there = false; // (toward him as he is now, not as he was when the line began: the player has him all through it)
      const up = d.every(() => {
        const dx = P.pos.x - Ba.pos.x,
          dz = P.pos.z - Ba.pos.z,
          l = Math.hypot(dx, dz) || 1;
        Ba.face = Math.atan2(dx, dz);
        if (l < r + 0.2 || G.time - t0 > 4) {
          there = true;
          Ba.vel.set(0, 0, 0);
        } else Ba.vel.set((dx / l) * 2.4, 0, (dz / l) * 2.4);
      });
      await Promise.all([
        said,
        runTo(d, Ha, ...onPan(6.2, -2.2), 2.4, 4).then(() => {
          Ha.vel.set(0, 0, 0);
          Ha.setMode('idle');
        }),
        d.until(() => there),
      ]);
      up(); // (Hale comes round to them as soon as he is there: 'idle' turns him. Owner, 18 Dec 2026: he stood with his back to them until the bout)
      Ba.vel.set(0, 0, 0);
    }
    Ba.setMode('guard', 'rollcut');
    P.lock = Ba;
    let rc = false;
    const offC = G.on((k, e) => {
      if (k === 'spar' && e.kind === 'rollcut') rc = true;
    });
    await teach(
      d,
      'ROLLING CUT',
      'Show Corin: get round a raised shield',
      'Roll ({d}) past his shield, and strike ({l}) as you come up',
      () => rc,
    );
    offC();
    G.taughtSword = true;
    Ba.setMode('idle');
    await settled(d, 1.2);
    // Then the two of them as a crowd. Behind a quick dip to black they are the drill's figures (TYPES.drillman, TYPES.drillshield),
    // the same men: these can be shoved through a shield and thrown off their feet. (Owner, 18 Dec 2026: cut to where the bout
    // had left them, Brann stood in an awkward spot to be called out.) All three are back on their marks, as at the first reset.
    await d.wait(0.6);
    take();
    ui.letterbox(false);
    ui.fade(1, 0.35);
    await d.wait(0.5);
    onMarks();
    const Hm = drillWith('drillman', 'HALE', SQ('hale', TYPES.drillman.look), SC('hale'), HA, back),
      Bp = drillWith('drillshield', 'BRANN', SQ('brann', TYPES.drillshield.look), SC('brann'), BA, back);
    for (const a of [Ha, Ba]) {
      const k = G.allies.indexOf(a);
      if (k >= 0) G.allies.splice(k, 1);
      a.dispose();
    }
    for (const e of [Hm, Bp]) {
      e.face = e.angleTo(P);
      e.hold = true;
      e.animate(0, G.time);
    }
    G.beat = 'crowd';
    both();
    ui.fade(0, 0.45);
    await d.wait(0.5);
    let bashed = false,
      launched = null;
    const offD = G.on((k, e) => {
      if (k !== 'landed') return;
      if (e.enemy === Bp && e.atk.bash && e.result !== 'block') bashed = true;
      if ((e.enemy === Hm || e.enemy === Bp) && e.atk.launch && e.enemy.state === 'air') launched = e.enemy;
    });
    let lie = false;
    d.every(() => {
      if (lie && launched && launched.state === 'down') launched.st = Math.min(launched.st, 0.5);
    }); // (the man thrown lies where he fell until his line is said: owner, 18 Dec 2026)
    // 6. the shield bash, on Brann (owner, 18 Dec 2026: "Now there are more of them." wanted a better way in, and "A fight is never one man at a time." had nothing to do with a shield)
    await pass(d, ME, "A shield will stop your sword. ...So don't use your sword. Brann. I'm coming through it.");
    Bp.hold = false;
    giveS();
    P.lock = Bp;
    await teach(
      d,
      'SHIELD BASH',
      'Show Corin: go through a shield',
      'Strike ({l}), then heavy ({h}) straight after',
      () => bashed,
    );
    await settled(d, 1.2);
    {
      const t1 = G.time;
      await d.until(() => Bp.state === 'chase' || Bp.state === 'circle' || G.time - t1 > 3);
    }
    // 7. the rising cut: the two of them come at him together, and one is thrown off his feet. (Owner, 18 Dec 2026: have them both
    // come after the yard hand, and when he does it the boy laughs.) A puppet keeps to its `home`: theirs are two places a step
    // apart in front of him, wherever he goes, and they cut at him in turn.
    P.lock = null;
    launched = null;
    lie = true;
    Bp.hold = false;
    Hm.hold = false; // (they close on him while it is said)
    {
      const sd = Math.sign(wrap(P.angleTo(Bp) - P.angleTo(Hm))) || 1;
      let turn = 0,
        nextS = G.time + 1.8,
        said = false; // (said: nobody cuts at him until the line is over)
      const press = d.every(() => {
        const base = Math.atan2((Bp.pos.x + Hm.pos.x) / 2 - P.pos.x, (Bp.pos.z + Hm.pos.z) / 2 - P.pos.z);
        Bp.home = [P.pos.x + Math.sin(base + sd * 0.6) * 2.0, P.pos.z + Math.cos(base + sd * 0.6) * 2.0];
        Hm.home = [P.pos.x + Math.sin(base - sd * 0.6) * 2.0, P.pos.z + Math.cos(base - sd * 0.6) * 2.0];
        if (!said || G.time < nextS || G.talking || !P.controlEnabled) return;
        const e = turn % 2 ? Bp : Hm;
        if ((e.state === 'chase' || e.state === 'circle') && Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) < 3.0) {
          e.startMove(e.type.moves[0]);
          turn++;
          nextS = G.time + 2.4;
        } else if (G.time > nextS + 1.5) {
          turn++;
          nextS = G.time;
        }
      });
      await pass(d, ME, 'Both of you, now. ...Watch, Corin. When they crowd you, put one on his back.');
      P.lock = Hm;
      nextS = G.time + 1.2;
      said = true;
      await teach(
        d,
        'RISING CUT',
        'Show Corin: lift one out of the crowd',
        'Strike twice ({l}), then heavy ({h}), to throw him off his feet',
        () => !!launched,
      );
      press();
      for (const e of [Bp, Hm]) {
        e.hold = true;
        e.home = [e.pos.x, e.pos.z];
      }
    }
    offD();
    G.taughtCrowd = true;
    await settled(d, 1.2);
    // One of them on his back, and the one laugh of the morning: the boy's. (Until 18 Dec 2026 it was Brann's, at Hale.)
    const down = launched,
      other = down === Hm ? Bp : Hm;
    take();
    ui.letterbox(false);
    P.inv = 30;
    Co.setMode('cine');
    Co.face = Co.angleTo(down);
    // (Thrown against a rock he lay half under it: the rocks out on the pan are drawn but are not obstacles.) On the cut, if
    // anything stands over where he lies, he lies instead on the clear sand between the two marks they started from.
    {
      const ray = new T.Raycaster(),
        dn = new T.Vector3(0, -1, 0),
        set = [];
      G.scene.traverse((o) => {
        if (o.isInstancedMesh) set.push(o);
      });
      const under = (x, z) => {
        const gy = L.height(x, z);
        ray.set(new T.Vector3(x, gy + 8, z), dn);
        ray.far = 7.5;
        return ray.intersectObjects(set, false).some((h) => h.point.y > gy + 0.4);
      };
      const f = down.face,
        fx = Math.sin(f),
        fz = Math.cos(f);
      if ([-1.2, -0.6, 0, 0.6, 1.2].some((k) => under(down.pos.x + fx * k, down.pos.z + fz * k))) {
        const [x, z] = onPan(3.6, 0);
        down.pos.x = x;
        down.pos.z = z;
        down.vel.set(0, 0, 0);
        down.home = [x, z];
      }
    }
    // (Shot review, 18 Dec 2026: from the master's side of the pan neither the fall nor the laugh read, on either screen.) On the
    // man down, lying where he fell, looked down on from the corporal's side (from low, a rock or the other man's legs were in the way); then on the boy, laughing; and back on the man for his answer.
    closeOn(down, P, { r: 2.8, y: 0.3, h: 2.5, dur: 4 });
    pivot(P.angleTo(Co), 0.5).then(
      () => look(Co),
      () => {},
    ); // (his eyes go to the boy, and stay on him)
    await d.wait(0.9);
    musicVol(1, 5, true); // the music comes up with it
    {
      let k = 0,
        ph = 0;
      Co.layer = function (c) {
        if (!k) return c;
        const o = this._nod || (this._nod = new Float32Array(c.length));
        o.set(c);
        o[JI.chest * 3] += k * 0.07 * Math.sin(ph);
        o[JI.neck * 3] -= k * 0.2;
        return o;
      }; // his head back and his shoulders going
      G.beat = 'laugh';
      const shake = d.tween(1.6, (u) => {
        k = Math.sin(PI * u);
        ph = u * 50;
      });
      await pass(d, 'Corin', 'Ha!', () => closeOn(Co, down, { r: 2.6, y: 1.2, h: 1.35 }));
      await shake;
      Co.layer = null;
    }
    await pass(d, down === Hm ? 'Hale' : 'Brann', "...I didn't ask for this.", () =>
      closeOn(down, P, { r: 2.4, y: 0.3, h: 2.3 }),
    );
    lie = false; // (said from the sand; then he gets up)
    // ---- and the day's end. (Owner, 18 Dec 2026: the boy no longer turns to look back at his brother's grave; he is told, and
    // nods.)
    hold = true;
    Co.stepRound = true;
    await turnTo(d, Co, Co.angleTo(P), 0.5);
    Co.stepRound = false;
    Co.vel.set(0, 0, 0);
    // (Owner, 18 Dec 2026: the line is said with the camera on the yard hand; then the boy, for his nod.)
    G.beat = 'enough';
    await pass(d, ME, "That's enough for the day. Go fetch the water.", () =>
      closeOn(P, Co, { r: 2.8, y: 1.5, dur: 5 }),
    ); // (his eyes have been on the boy since the laugh)
    G.beat = 'nod';
    closeOn(Co, P, { r: 2.6, y: 1.2, h: 1.35, dur: 6 });
    await d.wait(0.5);
    {
      let nk = 0;
      Co.layer = function (c) {
        if (!nk) return c;
        const o = this._nod || (this._nod = new Float32Array(c.length));
        o.set(c);
        o[JI.neck * 3] += nk;
        return o;
      };
      await d.tween(0.5, (u) => {
        nk = 0.3 * Math.sin(PI * u);
      });
      await d.wait(0.4);
      Co.layer = null;
    } // one nod
    G.beat = 'down';
    ui.fade(1, 1.8);
    await d.wait(2.2);
  },
});
