// The 'picket' chapter. Moved whole from mission.js; what several chapters share is in helpers.js.
import * as T from 'three';
import { G } from '../../core/game.js';
import { stopMusic, playMusic, musicVol } from '../../core/audio.js';
import { PI, lerp, clamp, wrap } from '../../core/util.js';
import { ui } from '../../ui/hud.js';
import { cam } from '../../world/camera.js';
import { PZ, C, P as pose } from '../../actors/anim.js';
import { blood } from '../../gfx/fx.js';
import { Extra } from '../../actors/extra.js';
import { TYPES } from '../../actors/data.js';
import {
  stage,
  stroll,
  pass,
  turnTo,
  settled,
  fr,
  fr3,
  SQ,
  SC,
  BOY,
  BOY_SCALE,
  BRO,
  OFF,
  SEAT,
  GSEAT,
  PRESS,
  ME,
  camp,
  buckler,
  graveSword,
  snapped,
} from '../helpers.js';

// The corporal's last moments against the trough (the picket): his hand off the wound and out to the boy kneeling at his side.
const REACH = pose({ neck: [0.2, 0.45, 0.05], shL: [-0.75, 0, -0.35], elL: [-0.35], haL: [0.2] }, PZ.sit);
const BOWED = pose(
  {
    spine: [0.46],
    chest: [0.16],
    neck: [0.3],
    shR: [-0.82, 0, -0.26],
    elR: [-0.4],
    shL: [-0.82, 0, 0.26],
    elL: [-0.4],
  },
  PZ.kneelBy,
); // and bowed over him once he has gone, the hands left where they were

stage('picket', {
  checkpoint: true,
  async run(d) {
    const P = G.player,
      L = G.level,
      FIRE = [6.4, -38.2];
    const loc = (a, n) => [2.85 + 0.92 * a + 0.39 * n, -41.0 - 0.39 * a + 0.92 * n]; // from where the corporal sits: a along the trough, n out from it toward the fire
    const toFire = (x, z) => Math.atan2(FIRE[0] - x, FIRE[1] - z);
    // ---- Direction (owner, 4 Dec 2026: the picket was long, clicky and chattering, and didn't mourn; "say more with less").
    // Nobody passes a remark tonight or this morning: the company are people here by what they do (Hale's head follows him in,
    // Brann won't look up, Wren on her knees at her hands). The corporal says four things. He dies on screen, without a word: the
    // music goes out, there is only the fire, and the two standing over him bow their heads.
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
    const give = () => {
      G.cinematic = false;
      ui.cinematic(false);
      ui.letterbox(false);
      P.calm = false;
      cam.behind();
      P.controlEnabled = true;
    };
    const sit = (look, x, z, scale, name, kind, turn, seed) => {
      const e = new Extra(look, ...fr(x, z), toFire(x, z) + turn, { scale, name });
      e.unbound = true;
      e.play(C(0.1, [0, SEAT(scale, kind)]), 0.01);
      e.live = { k: 0.7, seed };
      return e;
    };
    const at = (e, who) => {
      e.lookY = clamp(wrap(e.angleTo(who) - e.face), -0.9, 0.9);
    }; // a seated one turns his head, not his body
    const eye = (c, h = 1.45) => [c.pos.x, c.pos.y + h, c.pos.z],
      c3 = (a, n, y) => {
        const [x, z] = loc(a, n);
        return fr3(x, y, z);
      };
    const tall = innerWidth < innerHeight; // (a phone held upright sees about 35° across: the night's set-ups and the grave's two-shot have their own framing there)

    // ---- the night
    ui.fade(1, 0);
    G.resetWorld({
      site: 'front',
      sky: 'night',
      look: 'ranker',
      player: [...fr(3.6, -23.5), PI],
      corin: null,
      quiet: true,
    });
    G.carry = null;
    G.freezeAI = true;
    take();
    ui.letterbox(true);
    L.front.light(true, 0.6); // the beacon they lit, still burning on its rock in the north
    playMusic('watch', { cross: 3, fade: 3 }); // (owner, Nov 2026) "A Brother's Final Watch", from the walk in to the corporal, through his death and the morning; loops
    const corp = new Extra({ ...OFF, ...BRO }, ...fr(...loc(0, 0)), 0.4);
    corp.unbound = true;
    corp.play(C(0.1, [0, PZ.sit]), 0.01); // against the trough, facing the fire
    blood(
      new T.Vector3(corp.pos.x, corp.pos.y + 0.25, corp.pos.z),
      new T.Vector3(Math.sin(0.4), 0, Math.cos(0.4)),
      1,
      true,
    ); // (owner left it to me, 6 Dec 2026: yes, a dark pool under him: the wound is why this scene exists)
    snapped(...fr(...loc(0.55, 0.8)), 1.4, true); // and the javelin that made it, snapped, by the pool
    const boy = new Extra(BOY, ...fr(...loc(0.95, 0.25)), 0, { scale: BOY_SCALE, name: 'CORIN' });
    boy.unbound = true;
    boy.face = boy.angleTo(corp);
    boy.mood = 0.65;
    boy.play(C(0.1, [0, PRESS]), 0.01);
    boy.work = { kind: 'press', t0: G.time - 3 };
    boy.lookP = 0.25; // (he has been pressing on the wound since the rock: the same hands as the beacon's)
    const sgt = new Extra(TYPES.sergeant.look, ...fr(...loc(-2.4, 2.1)), 0, { scale: TYPES.sergeant.scale });
    sgt.face = sgt.angleTo(corp);
    sgt.lookP = 0.2;
    camp(d, 'night'); // the lookout, and one who can't sleep; no lines tonight
    const fh = sit(SQ('hale', OFF), 7.96, -37.2, SC('hale'), 'HALE', 'lean', 0.18, 1.3),
      fb = sit(SQ('brann', OFF), 8.24, -38.0, SC('brann'), 'BRANN', 'clasp', -0.22, 4.1);
    fb.lookP = 0.3; // (he doesn't look up)
    const wren = new Extra(SQ('wren', OFF), ...fr(6.5, -40.0), toFire(6.5, -40.0) - 0.5, {
      scale: SC('wren'),
      name: 'WREN',
    }); // on her knees, apart, at her hands
    wren.unbound = true;
    wren.play(
      C(0.1, [
        0,
        pose(
          {
            spine: [0.3],
            neck: [0.3],
            shL: [-0.55, 0, -0.4],
            elL: [-1.3],
            shR: [-0.55, 0, 0.4],
            elR: [-1.3],
            haR: [0.6],
          },
          PZ.kneelBy,
        ),
      ]),
      0.01,
    );
    wren.live = { k: 1.2, seed: 3.4 };
    const heads = d.every(() => {
      if (P.dist(fh) < 6) at(fh, P);
      else fh.lookY *= 0.97;
    }); // Hale's head follows him as he goes by
    // One take: down out of the dark over the stakes, across the sleeping picket to the trough, and in behind him.
    cam.shot(fr3(1.4, 6.2, -14.0), fr3(3.0, 0.6, -41.0));
    cam.shot(fr3(3.9, 2.3, -20.6), fr3(3.0, 0.9, -41.0), 10);
    ui.fade(0, 3.0);
    await d.wait(9.4);
    give(); // the bars go as he is handed over
    ui.objective('Go to the corporal');
    L.goal(corp.pos.x, corp.pos.z); // (the HUD's pointer only; quiet: no flash)
    await d.until(() => P.dist(corp) < 2.6);
    L.marker(null);
    await settled(d, 1);
    take();
    ui.letterbox(true);
    heads();
    // (owner, 6 Dec 2026: the lines before the death were six taps, and the boy only knelt. Now they go by on their own, and the
    // boy is at the wound the whole time: he looks up at whoever comes or speaks, shakes his head at "fourteen", leans into the wound
    // when he talks back, and when his brother goes he shoves at him, and stops, and bows over him.)
    const turnHead = (e, to, dur = 0.5, p = e.lookP) => {
      const y0 = e.lookY,
        p0 = e.lookP,
        y1 = to == null ? 0 : clamp(wrap(e.angleTo(to) - e.face), -1.1, 1.1);
      return d
        .tween(dur, (u) => {
          const k = u * u * (3 - 2 * u);
          e.lookY = lerp(y0, y1, k);
          e.lookP = lerp(p0, p, k);
        })
        .catch(() => {});
    }; // (an Extra's head is applied as set: tween it)
    const shove = () => {
      boy.work = { kind: 'press', t0: G.time };
    };
    const no = (e, dur = 1.1) => {
      const y0 = e.lookY;
      return d
        .tween(dur, (u) => {
          e.lookY = y0 + 0.2 * Math.sin(u * PI * 4) * (1 - u);
        })
        .catch(() => {});
    };
    turnHead(boy, P, 0.7, -0.05);
    d.wait(2.2).then(
      () => turnHead(boy, null, 0.9, 0.25),
      () => {},
    ); // the boy looks up at who has come, and back down to his hands
    await stroll(d, ...fr(...loc(-0.85, 1.75)), 1.6, 5);
    await turnTo(d, P, P.angleTo(corp), 0.4); // (at his right hand: the boy is at his left, and the front is left open for the camera)
    // four set-ups, held: the three of them from along the trough; the corporal close; the boy; and up at him from the corporal
    P.state = 'cine';
    P.noLayer = true;
    P.play(C(0.1, [0, PZ.kneelBy]), 0.9);
    await d.wait(1.0); // down on one knee at his side, at his height
    const WIDE = () => {
      if (tall) {
        cam.shot(c3(-0.15, 4.6, 1.25), c3(-0.05, 0.6, 0.7), 0, { lens: 1.0 });
        cam.shot(c3(-0.15, 4.4, 1.22), c3(-0.05, 0.6, 0.7), 12, { lens: 0.96 });
        return;
      } // (upright: from out front, all three across it)
      cam.shot(c3(1.4, 3.4, 1.0), c3(-0.2, 0.6, 0.85), 0, { lens: 0.8 });
      cam.shot(c3(1.3, 3.1, 0.98), c3(-0.2, 0.6, 0.85), 12, { lens: 0.75 });
    };
    const CORP = () => {
      cam.shot(c3(0.9, 1.5, 0.85), eye(corp, 0.78), 0, { lens: 0.8 });
      cam.shot(c3(0.85, 1.4, 0.84), eye(corp, 0.78), 8, { lens: 0.76 });
    };
    const KID = () => {
      if (tall) {
        cam.shot(c3(0.3, 2.3, 0.85), c3(0.85, 0.3, 0.65), 0, { lens: 1.0 });
        cam.shot(c3(0.32, 2.2, 0.83), c3(0.85, 0.3, 0.65), 7, { lens: 0.96 });
        return;
      } // (upright: further out, from the open ground before them: the near one only had his arm)
      cam.shot(c3(-0.15, 1.35, 0.78), c3(0.95, 0.25, 0.74), 0, { lens: 0.8 });
      cam.shot(c3(-0.1, 1.3, 0.76), c3(0.95, 0.25, 0.74), 7, { lens: 0.76 });
    }; // (from his brother's open side, at the boy's eye level: from behind him all we had was his back)
    const HIM = () => {
      cam.shot(c3(0.05, 0.25, 0.7), eye(P, 1.0), 0, { lens: 0.8 });
      cam.shot(c3(0.08, 0.3, 0.68), eye(P, 1.0), 7, { lens: 0.76 });
    };
    WIDE();
    await d.wait(1.8);
    corp.play(C(0.1, [0, PZ.sitUp]), 1.2);
    await d.wait(1.0);
    await pass(d, 'Corporal', '...There he is.', () => turnHead(boy, corp, 0.6, -0.2)); // (the boy's head comes up at his brother's voice)
    CORP();
    turnHead(corp, boy, 0.9);
    turnHead(boy, null, 1.0, 0.2);
    await d.wait(1.4); // he looks at the boy before he says it
    await pass(d, 'Corporal', "He's fourteen. He told them sixteen to follow me out here.");
    KID();
    await turnHead(boy, corp, 0.4, -0.18);
    no(boy);
    await d.wait(0.7);
    shove(); // up at his brother's face, shaking his head
    await pass(d, 'Corin', "Don't. Don't say it like it's done.");
    CORP();
    turnHead(corp, P, 0.8);
    turnHead(boy, P, 0.7, -0.1);
    await d.wait(0.9); // and both of them look at him (owner: the line on the one who says it)
    await pass(d, 'Corporal', 'You kept us alive on that rock.');
    await d.wait(0.4);
    await pass(d, 'Corporal', 'Keep him alive.');
    HIM();
    await d.wait(1.6); // then on him, and nothing, then:
    await pass(d, ME, '...As long as I can.');
    KID();
    turnHead(boy, corp, 0.6, -0.15);
    await d.wait(0.5);
    shove();
    await d.wait(0.6); // back to his brother, his weight in his hands
    await pass(d, 'Corin', 'I want you to get up.');
    // the death, without a word: his hand finds the boy's, and lets go. One clip, one breath: no seam between the reach and the fall.
    if (tall) {
      cam.shot(c3(0.55, 3.0, 0.9), c3(0.45, 0.15, 0.6), 0, { lens: 1.0 });
      cam.shot(c3(0.55, 2.8, 0.86), c3(0.45, 0.15, 0.6), 10, { lens: 0.95 });
    } else
      // (upright: square on to the two of them, the hand between)
      cam.shot(c3(1.15, 2.7, 0.78), c3(0.5, 0.15, 0.62), 0, { lens: 0.8 });
    if (!tall) cam.shot(c3(1.1, 2.45, 0.74), c3(0.5, 0.15, 0.62), 10, { lens: 0.74 }); // from in front of the boy's side: the hero kneels just out of it
    {
      const sg = new Float32Array(REACH.length);
      for (let i = 0; i < sg.length; i++) sg[i] = (REACH[i] + PZ.sitDead[i]) / 2; // halfway down: he starts to go (easing in), then settles (easing out) at the same speed
      corp.play(C(8.2, [0, REACH], [3.4, REACH], [5.4, sg, 'i'], [8.2, PZ.sitDead, 'o']), 1.8);
    }
    turnHead(corp, boy, 1.6); // the head comes round to the boy with the hand
    boy.work = null;
    turnHead(boy, corp, 0.9, -0.28); // the boy goes still under it, and looks up at his face
    await d.wait(3.2);
    musicVol(0.07, 3.5); // and the music all but goes out with him: the fire, and almost nothing else
    turnHead(corp, null, 3.4); // and goes, as the body does
    d.wait(1.5)
      .then(() => {
        corp.lids = 1; // (and his eyes with it)
      })
      .catch(() => {});
    await d.wait(1.2);
    boy.mood = 1;
    boy.work = { kind: 'shake', t0: G.time }; // the boy shoves at him: get up
    await d.wait(3.6);
    boy.work = null;
    boy.play(C(0.1, [0, BOWED]), 2.2);
    turnHead(boy, null, 2.4, 0.5); // and stops, and bows over him, his hands still on the wound
    await d.wait(2.4);
    // (owner, 12 Dec 2026: the men getting up off the log one at a time held the scene long after the death.) Only the two who
    // stand over him: from behind the trough, high, over the boy and his brother, at the two of them facing it with the fire
    // beyond, the yard hand on his knee and the sergeant behind him bow their heads, the music starts back, and it fades. (From
    // the corporal's side the yard hand's helm filled the frame; from along the trough they were backs.) Upright, on the two.
    if (tall) {
      cam.shot(c3(-0.6, -2.2, 2.1), c3(-1.25, 1.9, 1.15), 0, { lens: 1.06 });
      cam.shot(c3(-0.6, -2.0, 2.05), c3(-1.25, 1.9, 1.15), 8, { lens: 1.03 });
    } else {
      cam.shot(c3(-0.4, -2.2, 2.2), c3(-0.3, 1.6, 0.95), 0, { lens: 0.8 });
      cam.shot(c3(-0.4, -2.0, 2.15), c3(-0.3, 1.6, 0.97), 8, { lens: 0.77 });
    }
    G.beat = 'bow';
    await d.wait(0.6);
    P.lookP = 0.5;
    await d.wait(0.5);
    turnHead(sgt, corp, 1.8, 0.6);
    musicVol(1, 9, true); // (it is still coming in under the fade, and runs on into the morning)
    await d.wait(3.0);
    ui.fade(1, 2.4);
    await d.wait(2.8);
    P.lookP = 0;
    P.noLayer = false;
    P.state = 'loco'; // "A Brother's Final Watch" runs on into the morning

    // ---- the morning: the grave, and the boy gone up the rise
    const GR = (lx, lz) => [
      -4.6 + lx * Math.cos(0.25) + lz * Math.sin(0.25),
      -52.4 - lx * Math.sin(0.25) + lz * Math.cos(0.25),
    ]; // the grave's own frame (front.js): along it, and out from its side
    G.resetWorld({
      site: 'front',
      sky: 'morning',
      look: 'ranker',
      player: [...fr(...GR(0.2, 1.45)), PI + 0.25],
      corin: null,
      quiet: true,
    });
    G.freezeAI = true;
    take();
    ui.letterbox(true);
    L.front.light(true, 0.16); // burnt low on its rock, still smoking
    // On the grave, his sword, and his buckler against the cairn (owner, 6 Dec 2026). The boy has both on the pan, after the crest:
    // that is where his come from (owner, 12 Dec 2026: the scene of him taking them up was cut for pace; the fade covers it).
    G.prop(graveSword());
    {
      const bk = G.prop(buckler()),
        [bx, bz] = GR(-1.08, -0.5),
        [tx, tz] = GR(0.9, -2.6);
      bk.position.set(...fr3(bx, 0.3, bz));
      bk.lookAt(...fr3(tx, 1.9, tz));
    }
    const sg = new Extra(TYPES.sergeant.look, ...fr(...GR(-1.25, 1.4)), PI + 0.4, { scale: TYPES.sergeant.scale });
    sg.lookP = 0.3;
    // (owner, 16 Nov 2026: he should be some way off, and found.) Out past the stakes, at the top of the rise, sitting, looking north to the beacon.
    const K = [9.0, -12.0],
      kid = new Extra(BOY, ...fr(...K), 0.17, { scale: BOY_SCALE, name: 'CORIN' });
    kid.unbound = true;
    kid.play(C(0.1, [0, GSEAT(BOY_SCALE, 'hug')]), 0.01);
    kid.mood = 0.65;
    kid.lookP = -0.15;
    kid.live = { k: 0.5, seed: 6.2 };
    L.front.camp({ grave: true });
    camp(d, 'day'); // the camp goes about its morning, and nobody says anything to him
    {
      const [a, b] = tall ? GR(-0.45, -2.2) : GR(0.5, -2.0),
        [c, e] = tall ? GR(-0.5, 1.35) : GR(-0.4, 1.2),
        k = tall ? 1.1 : 0.8;
      cam.shot(fr3(a, 0.5, b), fr3(c, 1.1, e), 0, { lens: k });
      cam.shot(fr3(a, 0.62, b), fr3(c, 1.15, e), 12, { lens: k * 0.95 });
    } // (upright: square on and wider, or the sergeant was cut in half) // low, past the cairn and his helm, up at the two of them
    ui.fade(0, 2.6);
    await d.wait(2.9); // (owner, 12 Dec 2026: the three lines stay; the air round them is cut)
    // (owner, 6 Dec 2026: nothing after the death waits for a tap, as nothing before it does)
    await pass(d, 'Sergeant', "The boy's yours now.");
    await d.wait(0.6);
    await pass(d, ME, "I don't know what I can give him.");
    await pass(d, 'Sergeant', "He isn't asking for anything.");
    // he doesn't say where: he looks, and we see
    await d.wait(0.4);
    sg.lookP = -0.05;
    sg.faceTo = sg.angleTo(kid);
    await d.wait(1.2);
    cam.shot(fr3(0.5, 4.2, -46.0), eye(kid, 0.5), 0, { lens: 0.26 });
    cam.shot(fr3(0.5, 4.2, -46.0), eye(kid, 0.6), 6, { lens: 0.24 }); // on the long lens, up through the camp to a small figure on the crest
    await d.wait(3.6);
    give();
    ui.objective('Find Corin');
    L.goal(...fr(...K)); // the HUD's pointer after 20 s, as everywhere (friends' note); the beam still waits 40
    {
      const t0 = G.time;
      let shown = false;
      const late = d.every(() => {
        if (!shown && G.time - t0 > 40) {
          shown = true;
          L.marker(...fr(...K));
        }
      });
      await d.until(() => P.dist(kid) < 3.2);
      late();
    }
    await settled(d, 1);
    take();
    ui.letterbox(true);
    // he sits down beside him, and they look at the beacon
    const kf = kid.face,
      sx = Math.sin(kf),
      cz = Math.cos(kf),
      SP = [kid.pos.x - cz * 1.15, kid.pos.z + sx * 1.15];
    await stroll(d, ...SP, 1.4, 5);
    await turnTo(d, P, kf, 0.5);
    P.state = 'cine';
    P.noLayer = true;
    P.play(C(0.1, [0, GSEAT(1, 'rest')]), 1.4);
    await d.wait(1.6);
    const BX = L.front.beacon[0],
      BZ = L.front.beacon[1],
      MX = (kid.pos.x + SP[0]) / 2,
      MZ = (kid.pos.z + SP[1]) / 2,
      MY = L.height(MX, MZ),
      bd = Math.hypot(BX - MX, BZ - MZ),
      ux = (BX - MX) / bd,
      uz = (BZ - MZ) / bd;
    const rear = () => [MX - ux * 6.5, Math.max(L.height(MX - ux * 6.5, MZ - uz * 6.5), MY) + 1.9, MZ - uz * 6.5],
      ahead = [MX + ux * 30, rear()[1] - 2.6, MZ + uz * 30]; // behind the two of them, along the line to the beacon
    cam.shot(rear(), ahead, 0, { lens: 1.0 });
    {
      const b = rear();
      cam.shot([b[0] - ux * 0.9, b[1] + 0.15, b[2] - uz * 0.9], ahead, 14, { lens: 1.0 });
    } // two small figures, and the fire his brother died to keep lit
    await d.wait(3.0);
    await pass(d, 'Corin', "I'll do what you tell me. Because he asked.");
    await d.wait(2.0);
    await pass(d, 'Corin', '...He was better than you.');
    await d.wait(0.8);
    await pass(d, ME, 'He was.');
    // (owner, 12 Dec 2026: from here the boy got up, gave him the water line and left him sitting; then a fade, the next sunrise at
    // the well, the kit laid down and taken up, and the walk out: minutes before anything happened. Now the crest goes straight into
    // it, on the same held shot: he answers the promise with the first thing he tells him, the boy asks for javelins without taking
    // his eyes off the beacon, and the man gets up and goes down the rise, and the boy after him. The first lesson opens on the pan.)
    await d.wait(1.6);
    P.lookY = clamp(wrap(P.angleTo(kid) - P.face), -0.9, 0.9);
    P.lookP = 0.15;
    await d.wait(0.7); // (his head comes round to the boy)
    await pass(d, ME, "If I'm going to keep you alive, you need to learn to defend yourself.");
    await d.wait(1.0);
    await pass(d, 'Corin', '...Then teach me javelins.');
    await d.wait(0.5);
    await pass(d, 'Corin', "That's what killed him.");
    await d.wait(0.8);
    P.lookY = 0;
    P.lookP = 0;
    P.stop(1.2);
    await d.wait(1.3);
    P.noLayer = false;
    P.state = 'loco'; // up
    {
      const a = P.angleTo(kid);
      P.lookY = clamp(wrap(a - P.face), -0.9, 0.9);
      P.lookP = 0.35;
    }
    await d.wait(0.5); // down at him
    await pass(d, ME, 'Follow me.');
    // He goes back down the rise past the lens on his own side, and the boy looks round after him, gets up and goes after him; the
    // camera gives ground ahead of them. (Owner, 12 Dec 2026: he stopped short before the fade: it should go with them walking.
    // His mark is well beyond where the fade ends, and the boy is on his way before it starts.)
    {
      const px = -uz,
        pz = ux,
        s = Math.sign((SP[0] - kid.pos.x) * px + (SP[1] - kid.pos.z) * pz) || 1,
        b = rear();
      P.lookY = 0;
      P.lookP = 0;
      stroll(d, SP[0] - ux * 14 + px * s * 2.4, SP[1] - uz * 14 + pz * s * 2.4, 1.4, 14).catch(() => {});
      cam.shot([b[0] - ux * 5.5, b[1] + 0.9, b[2] - uz * 5.5], ahead, 6.5, { lens: 1.0 }); // (3.5 m back, he was cropped at the frame's edge as it faded)
      await d.wait(0.9);
      turnHead(kid, P, 0.8, -0.05);
      await d.wait(0.9);
      kid.live = null;
      kid.stop(0.9);
      await d.wait(0.9);
      kid.lookY = 0;
      kid.lookP = 0;
      kid.go(kid.pos.x - ux * 13 + px * s * 1.2, kid.pos.z - uz * 13 + pz * s * 1.2, 1.5);
    }
    await d.wait(1.0);
    stopMusic(4);
    ui.fade(1, 2.2);
    await d.wait(2.6);
    P.walk = null; // (his brother's music goes out with the scene)
  },
});
