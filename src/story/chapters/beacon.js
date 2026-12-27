// The 'beacon' chapter. Moved whole from mission.js; what several chapters share is in helpers.js.
import * as T from 'three';
import { G } from '../../core/game.js';
import { SFX, preloadMusic } from '../../core/audio.js';
import { rnd, lerp, clamp, wrap } from '../../core/util.js';
import { ui } from '../../ui/hud.js';
import { cam } from '../../world/camera.js';
import { OBSTACLES } from '../../world/level.js';
import { PZ, C, P as pose } from '../../actors/anim.js';
import { FX } from '../../gfx/fx.js';
import { ready } from '../../actors/char.js';
import { lookOf } from '../../actors/enemy.js';
import { Extra } from '../../actors/extra.js';
import { SQUAD, FACES } from '../../actors/data.js';
import {
  stage,
  live,
  actOne,
  glance,
  inHand,
  putAway,
  handOf,
  turnOver,
  glow,
  pass,
  settled,
  fr,
  fr3,
  LINE,
  SC,
  SQ,
  file,
  rallyAll,
  BOY,
  BOY_SCALE,
  BRO,
  PRESS,
  ME,
  snapped,
} from '../helpers.js';

const HAUL = pose(
  { spine: [0.3], chest: [0.08], neck: [-0.15], shR: [-0.75, 0, -1.15], elR: [-0.35], haR: [0.2] },
  PZ.sit,
); // (the beacon) leaning forward off the rock, his right arm out for the boy at his side to get under (for a right arm, out is -z)

// The shard at the beacon: his right hand at his belt, where he keeps it; up before his breast with it; and his head up, to where they come from.
const RAISED = pose({
    spine: [0.03, 0.05, 0],
    chest: [0.05, 0.05, 0],
    neck: [0.48, -0.08, 0],
    shR: [-0.36, 0, 0.33],
    elR: [-1.5],
    haR: [0.12, -1.35, 0],
    shL: [0.25, 0, -0.02],
    elL: [-0.15],
  }),
  ATBELT = pose({ neck: [0.2, -0.05, 0], shR: [0.05, 0, 0.3], elR: [-1.15], haR: [0, -0.4, 0] }, RAISED),
  HEARD = pose({ neck: [-0.1, 0.6, 0], shR: [-0.32, 0, 0.34], elR: [-1.6], haR: [0.1, -0.9, 0] }, RAISED);

stage('beacon', {
  checkpoint: true,
  async run(d) {
    const P = G.player,
      L = G.level;
    let hale, brann;
    if (G.carry && G.carry.run === G.runId && L.site === 'front') {
      ({ hale, brann } = G.carry);
    } // straight on from the riverbed, still under the morning's sky
    else {
      ui.fade(1, 0);
      G.resetWorld({
        site: 'front',
        sky: ['day', 'dusk'],
        look: 'ranker',
        player: [...fr(-8.5, 29.5), 0.7],
        corin: null,
      });
      [hale, brann] = file(
        [
          [...fr(-10.5, 28), 0.7],
          [...fr(-9, 27), 0.7],
        ],
        true,
      );
      cam.behind();
      ui.fade(0, 0.8);
    }
    G.carry = null;
    G.maxAtk = 2;
    actOne(true);
    ui.objective('');
    ui.hint('');
    // Under the rock: what is left of the patrol. Two on their feet with their backs to it, the corporal down, one more who can climb.
    const foot = fr(18.4, 42.8),
      post = (name, x, z, f, o, sc = 0.98) => {
        const a = G.enlist({ soldier: true, name, look: { ...LINE, ...o }, scale: sc, at: [...fr(x, z), f] });
        a.post = [...fr(x, z), f];
        a.hp = a.maxHp = 150;
        return a;
      };
    const p1 = post('SOLDIER', 15.4, 41.6, -2.2, FACES[4]),
      wren = post('WREN', 19.6, 40.2, 2.8, SQUAD.wren, SC('wren'));
    const corp = new Extra({ ...LINE, weapon: 'none', shield: undefined, ...BRO }, ...fr(18.2, 44.0), -2.6);
    corp.play(C(0.1, [0, PZ.sit]), 0.01);
    // Corin (story, 16 Nov 2026): the corporal's kid brother and his runner, a boy, on his knees beside him. Nobody's target.
    // Everything in the scenes here is placed from where the corporal sits (owner, 6 Dec 2026: the shots wanted revisiting): `a` across
    // his front (+ is the boy's side), `n` out from him, away from the rock. The rock is behind him, so no camera has n < 0.
    const CF = -2.6,
      ux = Math.sin(CF),
      uz = Math.cos(CF),
      at = (a, n) => [corp.pos.x - uz * a + ux * n, corp.pos.z + ux * a + uz * n],
      c3 = (a, n, y) => {
        const [x, z] = at(a, n);
        return [x, L.height(x, z) + y, z];
      };
    const eye = (c, h) => [c.pos.x, L.height(c.pos.x, c.pos.z) + h, c.pos.z];
    // Corin (story, 16 Nov 2026): the corporal's kid brother and his runner, a boy, on his knees at his side with both hands on the wound,
    // leaning his weight into it (owner, 6 Dec 2026: more physically animated; he used to kneel behind him against the rock, still)
    const boy = new Extra(BOY, ...at(0.85, 0.3), 0, { scale: BOY_SCALE, name: 'CORIN' });
    boy.face = boy.angleTo(corp);
    boy.play(C(0.1, [0, PRESS]), 0.01);
    boy.work = { kind: 'press', t0: G.time + 1.4 };
    const shove = () => {
      boy.work = { kind: 'press', t0: G.time };
    }; // (a hard push, then on as before)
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
    snapped(...at(-0.75, 0.75), 0.9, true); // the javelin they pulled out of him, broken, beside him (owner, 6 Dec 2026: so the boy's "that's what killed him" at the picket has been seen)
    corp.unbound = boy.unbound = true; // (they sit inside the obstacle below: confined, the boy was pushed out to its edge, a metre off his brother)
    OBSTACLES.push({ x: (corp.pos.x + boy.pos.x) / 2, z: (corp.pos.z + boy.pos.z) / 2, r: 1.15 }); // (owner, 6 Dec 2026: raiders stuck on the wounded man and the boy; walkers steer round them now. setSite lays the list afresh)
    G.spawn('raider', ...fr(11.5, 39.5)).mark = p1;
    G.spawn('raider', ...fr(14, 36.5)).mark = p1;
    G.spawn('raider', ...fr(21, 35.5)).mark = wren;
    G.spawn('bulwark', ...fr(24, 38.5)).mark = wren;
    G.spawn('runner', ...fr(9, 44));
    G.spawn('raider', ...fr(4, 38));
    G.spawn('runner', ...fr(26, 34));
    G.spawn('skirmisher', ...fr(8, 52));
    G.spawn('skirmisher', ...fr(31, 37));
    await settled(d, 1);
    ui.say('Hale', "There, under the rock! They're still standing.", 4);
    await glance(d, ...foot, { from: fr3(1.5, 2.6, 34.5), y: 1.6, hold: 2.4 });
    ui.objective('Reach the patrol under the beacon');
    await d.until(() => live() === 0);
    await d.wait(0.8);
    rallyAll();
    await settled(d);
    // The corporal. They cut the stair; he could not get anyone up to light it.
    P.controlEnabled = false;
    P.lock = null;
    P.calm = true;
    G.cinematic = true;
    ui.cinematic(true);
    G.freezeAI = true;
    ui.objective('');
    ui.fade(1, 0.5);
    await d.wait(0.6); // (wherever the fight ended, they would be standing in the shot)
    ready({ ...SQ('wren'), weapon: 'none', shield: undefined }, lookOf('brute'), handOf('ranker')); // (as she goes up to the fire, and the hand the shard is in, and who comes in the hold)
    L.setSky('day', 'dusk');
    L.setDawn(0); // the day has gone on (unseen: the sun is never moved in view, except slowly through the hold)
    // Marks (owner, 6 Dec 2026: the shots revisited). He stands out in front of the corporal, a little to the side away from the boy;
    // Wren is on the boy's side, Hale and Brann behind him, the other soldier at the rock's edge on watch, looking out.
    const MARKS = [
      [hale, -2.7, 3.7],
      [brann, -1.8, 5.0],
      [p1, -3.2, -0.3, CF],
      [wren, 1.7, 2.4],
    ];
    const toMarks = () => {
      P.place(...at(-0.4, 2.6), 0);
      P.face = P.angleTo(corp);
      P.state = 'loco';
      P.stop(0.1);
      for (const [a, x, n, f] of MARKS) {
        if (!G.allies.includes(a)) continue;
        a.rally();
        a.place(...at(x, n), 0);
        a.face = f ?? a.angleTo(corp);
        a.post = [...at(x, n), a.face];
        a.set('loco');
        a.stop(0.1);
      }
    };
    // Four held set-ups, as at the picket. CORP: the corporal close from his open side, the boy beyond him at his wound, facing us;
    // KID: nearer the boy, the corporal's shoulder at the edge; HIM: up at the yard hand from beside the corporal; WREN: her, from by him.
    const hold = (p0, p1_, look, secs, lens = 0.8) => {
      cam.shot(p0, look, 0, { lens });
      cam.shot(p1_, look, secs, { lens: lens * 0.96 });
    };
    const WIDE = () => {
      const [bx, bz] = L.front.beacon,
        bd = Math.hypot(bx - corp.pos.x, bz - corp.pos.z),
        ex = (bx - corp.pos.x) / bd,
        ez = (bz - corp.pos.z) / bd; // from out beyond them, looking toward the beacon: the group small under the butte, the tower over it
      const pt = (k, s, y) => {
        const x = corp.pos.x - ex * k + ez * s,
          z = corp.pos.z - ez * k - ex * s;
        return [x, L.height(x, z) + y, z];
      };
      hold(pt(9, 2.4, 1.6), pt(8.4, 2.2, 1.55), [corp.pos.x + ex * 2, corp.pos.y + 2.6, corp.pos.z + ez * 2], 10, 1.1);
    };
    const CORP = () => hold(c3(-2.3, 1.75, 0.95), c3(-2.15, 1.65, 0.93), eye(corp, 0.75), 8);
    const KID = () => hold(c3(-0.95, 1.25, 0.6), c3(-0.9, 1.18, 0.6), eye(boy, 0.69), 7, 0.78); // (at his eye level: from above, the hat's brim hid his face)
    const HIM = () => hold(c3(0.25, 0.45, 0.72), c3(0.28, 0.5, 0.74), eye(P, 1.5), 7);
    const WREN = () => hold(c3(-0.1, 1.0, 1.15), c3(-0.05, 1.05, 1.15), eye(wren, 1.5), 7);
    toMarks();
    WIDE();
    ui.fade(0, 0.7);
    await d.wait(2.4);
    // Most of it goes by on its own (owner, 6 Dec 2026: as at the muster). One line waits: the question put to him.
    CORP();
    turnHead(corp, P, 0.6);
    turnHead(boy, P, 0.4, -0.15);
    await d.wait(0.5);
    await pass(d, 'Corporal', "Three of you? I'd have sent for thirty, if anyone could've got out.");
    KID();
    shove();
    turnHead(boy, corp, 0.35, -0.2);
    await d.wait(0.3);
    await pass(d, 'Corin', "Stop talking. You're bleeding through it again.");
    CORP();
    turnHead(boy, null, 0.6, 0.25);
    turnHead(corp, boy, 0.8);
    await d.wait(0.9);
    await pass(d, 'Corporal', 'My runner. ...And my brother.');
    turnHead(corp, P, 0.6);
    turnHead(boy, P, 0.7, -0.1);
    await d.wait(0.7);
    turnHead(boy, null, 0.5, 0.25); // he looks up at the stranger for that, and back down
    // the stair they broke, up the rock to the tower: from low by the boy, looking up it, as the corporal's head goes up
    {
      const [bx, bz] = L.front.beacon;
      cam.shot(c3(1.6, 1.4, 0.55), [bx, L.front.top + 7, bz], 0, { lens: 0.85 });
      cam.shot(c3(1.55, 1.3, 0.6), [bx, L.front.top + 9, bz], 7, { lens: 0.85 });
      turnHead(corp, null, 0.8, -0.35);
    }
    await pass(
      d,
      'Corporal',
      "They broke the stair the first night. We can't get up to light it, and they won't let us leave.",
    );
    CORP();
    turnHead(corp, P, 0.6, 0);
    await pass(
      d,
      'Corporal',
      "Dark, the company takes this rock for lost. Lit, they know we're still holding it, and they come.",
    );
    WREN();
    turnHead(boy, wren, 0.5, -0.1);
    await pass(d, 'Wren', 'I can climb it.');
    // (owner, 14 Dec 2026: the corporal's "And yesterday there was no one to keep them off you" was cut as bicker; he turns
    // straight to the yard hand)
    HIM();
    turnHead(corp, P, 0.7);
    turnHead(boy, null, 0.6, 0.25);
    shove();
    await d.wait(0.5);
    await d.talk([['Corporal', 'You. Can you watch our backs while she climbs?']], { duck: false }); // (owner, 6 Dec 2026: the music dipping for it alone read oddly)
    await d.wait(0.6);
    await pass(d, ME, "Climb. I'll keep them off you.");
    CORP();
    turnHead(boy, P, 0.5, -0.12);
    await pass(d, 'Corporal', '...Well. You heard him, Wren. Go.');
    // She goes round the rock to climb it (an Extra from here: she is out of the fight). The boy watches her go, then back to the wound.
    {
      const i = G.allies.indexOf(wren);
      G.allies.splice(i, 1);
      wren.dispose();
      const w = new Extra({ ...SQ('wren'), weapon: 'none', shield: undefined }, wren.pos.x, wren.pos.z, wren.face, {
        scale: SC('wren'),
      });
      w.go(...at(2.9, 0.6), 3.4);
      d.until(() => w.fixed)
        .then(() => {
          w.go(...fr(20.6, 45.4), 3.4);
          return d.until(() => w.fixed);
        })
        .then(
          () => w.setVisible(false),
          () => {},
        );
      turnHead(boy, w, 0.5, -0.2);
      d.wait(1.8).then(
        () => {
          turnHead(boy, null, 0.6, 0.25);
          shove();
        },
        () => {},
      );
    }
    cam.shot(fr3(12, 2.4, 36), [L.front.beacon[0], L.front.top + 6, L.front.beacon[1]], 2.5);
    await d.wait(2.6);
    // The shard: his hand has gone to it, and it is lit. They are coming. (One shot of him, 26 Dec 2026, by the director's plan: it was of his
    // hand, and ended on his cloak. His own right hand, his sword put up for it; and he looks where they will come from.)
    {
      const tall = innerWidth < innerHeight,
        [mx, mz] = fr(15.2, 38.6), // out in the open of the basin, clear of them all
        face = 0.9,
        s = Math.sin(face),
        k = Math.cos(face),
        gy = L.height(mx, mz),
        by = (l, y, f) => [mx + k * l + s * f, gy + y, mz - s * l + k * f];
      P.place(mx, mz, face);
      P.rig.wTip.parent.visible = false;
      P.state = 'cine';
      const b = inHand(P, 0, { side: 'R', grip: 'shut' });
      P.play(C(1.0, [0, ATBELT], [1.0, RAISED]), 0.01);
      cam.hold(...(tall ? [by(-0.6, 1.22, 2.3), by(-0.02, 1.4, 0)] : [by(-0.95, 1.22, 1.6), by(0.04, 1.38, 0)]), {
        lens: tall ? 0.52 : 0.62,
        hand: 0.002,
      });
      await d.wait(0.25);
      await d.tween(0.7, (u) => b.grip('shut', 'hold', u * u * (3 - 2 * u)));
      await turnOver(d, b, 1.0);
      SFX.amb('wind', 0.4, 0.8);
      await glow(d, b, 1, 0.45);
      await d.wait(1.0);
      P.play(C(0.7, [0, RAISED], [0.15, RAISED], [0.7, HEARD, 'o']), 0.05);
      d.tween(0.55, (u) => {
        b.grip('hold', 'shut', u * u * (3 - 2 * u));
        b.lit(1 - 0.35 * u);
      }).catch(() => {});
      await d.wait(1.5);
      putAway(P, b, 0.01);
      P.rig.wTip.parent.visible = true;
      SFX.amb('wind', 0.26, 3); // (as the place has it)
      P.face = P.pface = face + 0.5; // (and play begins looking where he looked)
    }
    G.cinematic = false;
    ui.cinematic(false);
    P.calm = false;
    cam.behind();
    P.controlEnabled = true;
    G.freezeAI = false;
    hale.post = [...fr(13.6, 43.6), -1.6];
    brann.post = [...fr(21.4, 39.4), 2.4];
    // The hold: about seventy seconds of it, as the light goes. They come out of the sand north and east of the basin, more of
    // them as it goes on, and some go for the soldiers. Nothing counts while he is away from the rock.
    const H = (G.hold = { progress: 0, far: false });
    ui.holdBar(true);
    let spawnT = 1.2,
      brutes = 0;
    const SECS = 70;
    const from = () => (Math.random() < 0.5 ? [rnd(3, 14), rnd(60, 72)] : [rnd(34, 45), rnd(33, 41)]);
    const stop = d.every((dt) => {
      const far = Math.hypot(P.pos.x - foot[0], P.pos.z - foot[1]) > 17;
      if (!far && !P.dead) H.progress = Math.min(1, H.progress + dt / SECS);
      L.setDawn(H.progress);
      if (far !== H.far) {
        H.far = far;
        ui.hint(far ? 'Get back to the rock!' : '');
      }
      ui.objective('Hold the rock until the beacon is lit');
      // (owner, Nov 2026: with three of the line beside him it was too easy: more at once, sooner, javelin throwers from a
      // fifth of the way in, and a second Breaker near the end)
      spawnT -= dt;
      const cap = 5 + Math.floor(H.progress * 4);
      if (spawnT <= 0 && live() < cap && H.progress < 0.97) {
        spawnT = lerp(3.2, 1.7, H.progress);
        const u = H.progress,
          r = Math.random(),
          jav = G.enemies.filter((e) => !e.dead && e.kind === 'skirmisher').length;
        const kind =
          (u > 0.5 && brutes < 1) || (u > 0.82 && brutes < 2)
            ? (brutes++, 'brute')
            : u > 0.18 && r < 0.22 && jav < 2
              ? 'skirmisher'
              : u > 0.3 && r < 0.42
                ? 'bulwark'
                : u > 0.12 && r < 0.7
                  ? 'runner'
                  : 'raider';
        const e = G.spawn(kind, ...fr(...from()), { rise: true }),
          up = G.allies.filter((a) => !a.out);
        if (kind !== 'brute' && kind !== 'skirmisher' && up.length && Math.random() < 0.35)
          e.mark = up[(Math.random() * up.length) | 0]; // some are sent at the line; the rest pick their own fights (Enemy.share)
      }
    });
    await d.until(() => H.progress >= 1);
    stop();
    ui.holdBar(false);
    G.hold = null;
    ui.hint('');
    ui.objective('');
    // It burns. Out in the dunes they see it too, and break off; and the company, to the south, will have seen it.
    await settled(d, 1);
    P.controlEnabled = false;
    P.lock = null;
    P.calm = true;
    P.inv = 1e6;
    G.cinematic = true;
    ui.cinematic(true);
    ui.letterbox(true);
    // (Owner, 6 Dec 2026: show it being lit.) Close under the head of the tower: sparks in the iron basket, a small flame, and it
    // climbs to the full fire in a couple of seconds. Then the wide.
    {
      const [bx, bz] = L.front.beacon,
        y = L.front.top + 9.45,
        p = new T.Vector3(bx, y + 0.3, bz);
      cam.shot([bx + 6.0, y - 2.2, bz + 7.0], [bx, y + 0.9, bz], 0, { lens: 0.75 });
      cam.shot([bx + 5.4, y - 2.0, bz + 6.3], [bx, y + 1.3, bz], 5, { lens: 0.75 });
      await d.wait(0.9);
      for (let i = 0; i < 3; i++) {
        FX.sparks.emit(p, 7, 2.2, 0xffb060, 0.7, { up: 1.5 });
        await d.wait(0.28);
      }
      L.front.light(true, 0.06);
      SFX.flame();
      await d.tween(2.4, (u) => L.front.light(true, 0.06 + 0.94 * u * u));
      await d.wait(0.6);
    }
    SFX.boom();
    G.shake = 0.2;
    for (const e of G.enemies) e.flee();
    actOne();
    preloadMusic('watch'); // the picket's track, for the night that follows
    // (audit) one wide, low and well back: the fire catching against the dusk at the top of the frame, and across the bottom of it the raiders running
    {
      const [bx, bz] = L.front.beacon,
        mx = (P.pos.x + bx) / 2,
        mz = (P.pos.z + bz) / 2,
        a = Math.atan2(bx - P.pos.x, bz - P.pos.z),
        dx = Math.sin(a),
        dz = Math.cos(a),
        at = (k, y) => {
          const x = P.pos.x - dx * k + dz * 3,
            z = P.pos.z - dz * k - dx * 3;
          let h = L.height(x, z);
          for (let i = 1; i <= 12; i++)
            h = Math.max(h, L.height(x + ((P.pos.x - x) * i) / 12, z + ((P.pos.z - z) * i) / 12));
          return [x, h + y, z];
        };
      cam.shot(at(15, 1.5), [mx, L.front.top * 0.55, mz], 0, { lens: 1.25 });
      cam.shot(at(13.5, 1.5), [mx, L.front.top * 0.6, mz], 7, { lens: 1.25 });
    }
    await d.wait(4.2);
    rallyAll();
    G.freezeAI = true;
    ui.fade(1, 0.6);
    await d.wait(0.7);
    ui.letterbox(false);
    MARKS[0] = [hale, 1.8, 2.9];
    MARKS[1] = [brann, 2.9, 4.0]; // (after the fire Hale and Brann stand where Wren was)
    toMarks();
    boy.lookY = 0;
    boy.lookP = -0.5;
    corp.lookY = 0;
    corp.lookP = -0.3; // (both looking up at it)
    // from low beside the boy, up the rock to the fire on the tower
    {
      const [bx, bz] = L.front.beacon;
      cam.shot(c3(1.9, 1.5, 0.5), [bx, L.front.top + 8, bz], 0, { lens: 0.85 });
      cam.shot(c3(1.85, 1.45, 0.55), [bx, L.front.top + 8.5, bz], 8, { lens: 0.85 });
    }
    ui.fade(0, 0.8);
    await d.wait(1.6);
    await pass(d, 'Corporal', "It's burning. The company will have seen it.");
    CORP();
    turnHead(corp, P, 0.8, 0);
    turnHead(boy, corp, 0.7, -0.1);
    await d.wait(0.4);
    // (Owner, 15 Dec 2026: the credit after the fire, Hale's "That was him, Corporal", the shot of him turned from it and "I'll be
    // telling the captain about you", talked like a win while the man saying it is bleeding to death; cut. The corporal says only that
    // they are all going home, to him, and the boy, pressing the wound, says what everyone can see: not him. The thanks is at the trough.)
    await pass(d, 'Corporal', 'Everyone under this rock is walking home.');
    await d.wait(0.7);
    KID();
    shove();
    turnHead(boy, corp, 0.35, -0.15);
    await pass(d, 'Corin', "You're not walking anywhere. You've bled through it again.");
    // he has the boy get him up: the boy lets go, stands, gets in under his arm and takes the weight; the corporal leans forward off the rock
    CORP();
    turnHead(corp, boy, 0.6, 0.1);
    pass(d, 'Corporal', "Help me up, runner. ...Slowly. It's a long walk to the well.").catch(() => {});
    await d.wait(1.0);
    boy.work = null;
    boy.lookY = 0;
    boy.lookP = 0;
    boy.stop(0.9);
    await d.wait(1.0);
    corp.play(C(0.1, [0, HAUL]), 1.4);
    await d.wait(1.4); // he puts his arm out to the boy
    boy.work = { kind: 'lift', t0: G.time };
    await d.wait(0.8); // who bends in under it, and heaves as it goes dark
    ui.fade(1, 1.8);
    await d.wait(2.0);
    P.inv = 0;
  },
});
