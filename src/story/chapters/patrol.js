// The 'patrol' chapter. Moved whole from mission.js; what several chapters share is in helpers.js.
import * as T from 'three';
import { G } from '../../core/game.js';
import { SFX, preloadMusic, forgetMusic } from '../../core/audio.js';
import { PI, rnd } from '../../core/util.js';
import { ui } from '../../ui/hud.js';
import { cam } from '../../world/camera.js';
import { FRONT } from '../../world/front.js';
import { PZ, C, P as pose } from '../../actors/anim.js';
import { ready } from '../../actors/char.js';
import { lookOf } from '../../actors/enemy.js';
import { Extra } from '../../actors/extra.js';
import { FACES, TYPES } from '../../actors/data.js';
import {
  stage,
  TAP,
  live,
  actOne,
  glance,
  closeOn,
  pass,
  march,
  settled,
  fr,
  fr3,
  LINE,
  BOY,
  BRO,
  OFF,
  SQ,
  SHOULDER,
  file,
  rallyAll,
  SEAT,
  ME,
  camp,
  km,
} from '../helpers.js';

// Raiders getting up out of the sand at these points; `marks` sets some of them on the soldiers instead of on him.
const ambush = (list, marks = []) =>
  list.map(([kind, x, z], i) => {
    const e = G.spawn(kind, ...fr(x, z), { rise: true });
    if (marks[i]) e.mark = marks[i];
    return e;
  });
const javelins = (d, who) =>
  d.every(() => {
    // (owner, 28 Nov 2026: it used to come up at the first javelin thrown at anyone, often while he was fighting someone else; now only as a thrower's arm goes back at him)
    const P = G.player;
    if (
      G.seenJav ||
      !P.controlEnabled ||
      G.cinematic ||
      G.talking ||
      !G.enemies.some((e) => !e.dead && !e.mark && e.state === 'wind' && e.mv && e.mv.throw)
    )
      return;
    // (owner, 6 Dec 2026: what to do about one is taught to Corin at the picket's sunrise; here, only how to see it coming)
    G.seenJav = true;
    const tip = 'Javelin! The red mark around you shows where the throw is coming from';
    ui.tip(tip, () => false)
      .then(() => {
        ui.say(who, 'Javelins! Shields up!', 2.6);
        return d.wait(5);
      })
      .then(
        () => {
          if (ui._hint === tip) ui.hint('');
        },
        () => {},
      );
  });
stage('patrol', {
  checkpoint: true,
  cards: true, // it opens on the Act I cards: main.js leaves the music playing under them
  async run(d) {
    ui.fade(1, 0);
    G.resetWorld({ site: 'front', look: 'ranker', player: [...fr(1.2, -43.2), 0.5], corin: null });
    G.carry = null;
    // (who he meets on the way, and at the beacon: that chapter runs straight on from this one, with no black between them)
    const FALLEN = {
      ...LINE,
      skin: 0xcf9d76,
      hair: 0x5a4030,
      face: {
        kind: 'man',
        iris: 0x5a4a32,
        size: 1.05,
        jaw: 0.97,
        chinW: 0.95,
        long: 0.003,
        hollow: 0.4,
        hump: 0.45,
        noseW: 0.96,
      },
    }; // (a face of his own: nobody at the picket has it)
    ready(FALLEN, { ...LINE, ...FACES[4] }, SQ('wren'), { ...OFF, ...BRO }, BOY);
    ready(...['raider', 'runner', 'skirmisher', 'bulwark'].map((k) => lookOf(k)));
    const P = G.player,
      L = G.level;
    G.cinematic = true;
    ui.cinematic(true);
    P.controlEnabled = false;
    P.calm = true;
    G.freezeAI = true;
    G.maxAtk = 2;
    preloadMusic('flagstones', 'granite');
    if (!G.seenFront) {
      G.seenFront = true;
      await d.chronicle(
        'The Western Watch',
        [
          'The Third Company held the last wells before the open dunes. Two years before, it was where a man was sent to grow old.', // (owner, 2 Dec 2026: what the sergeant used to tell him at the well, asked "Any theories?", is told here)
          'Then the desert people, who had traded at those wells for a hundred years, began to raid them. Caravans first. Then whole yards.',
          'They grew bolder every day, and nobody in the company knew what had angered them.',
          '<em>The well at the edge of the dunes.</em>',
        ],
        TAP,
      );
      ui.chronClose();
    }
    actOne();
    forgetMusic();
    // (owner, Nov 2026: the morning used to wear on as they went, in two ten-second runs of the sun after each fight, and every shadow
    // on the field swung round while he watched. The hour now only changes behind a black screen: at the beacon, before the corporal's scene.)
    const sgt = new Extra(TYPES.sergeant.look, ...fr(3.6, -39.4), 0, { scale: TYPES.sergeant.scale });
    sgt.watch = P;
    {
      const e = new Extra(
        { ...LINE, shield: undefined, weapon: 'none' },
        ...fr(7.96, -37.2),
        Math.atan2(6.4 - 7.96, -38.2 + 37.2) + 0.18,
        { scale: 0.98 },
      );
      e.unbound = true;
      e.play(C(0.1, [0, SEAT(0.98, 'lean')]), 0.01);
      e.live = { k: 0.8, seed: 8.2 };
    } // one of the picket, on a log at the fire (standing beside it, he and the fire made a pocket that Brann stuck in as he set out)
    const [hale, brann] = file([
      [...fr(-0.6, -40.6), 1.9],
      [...fr(0.4, -38.6), 2.3],
    ]);
    camp(d, 'day', {
      // (drafts) he has been here nine days
      cook: [
        ['Cook', "Up to the beacon? Take a heel of bread off the table. I'll not have it said I sent a man out empty."],
      ],
      dice: [['Soldier', 'In or out? ...Out, then. Mind my light.']],
      wheel: [
        ['Soldier', "The sand gets in the edge. You'll be doing this every night, same as me."],
        [ME, 'I know.'],
      ],
      lookout: [['Sentry', "Not a thing moving out there since first light. Three days of that now. I don't like it."]],
      water: [['Soldier', 'Twenty buckets for the trough, and the sun drinks half of it.']],
    });
    // The briefing (owner, 6 Dec 2026: it was five taps). Timed, three set-ups, and the problem is seen before it is explained:
    // first a long lens from the lookout's stones, over the rise, to the beacon standing on its rock with no smoke over it.
    const B = fr3(28, 13, 53);
    cam.shot(fr3(9.1, 2.05, -36.0), B, 0, { lens: 0.42 });
    cam.shot(fr3(9.1, 1.95, -35.5), B, 9, { lens: 0.38 });
    ui.fade(0, 2.4);
    await d.wait(2.6);
    P.face = P.angleTo(sgt);
    await pass(d, 'Sergeant', 'Dark three days now. I sent three men up there. None came back.');
    await d.wait(0.4);
    await pass(d, 'Sergeant', 'Hale. Brann. Find out why. Take the yard hand.', () => {
      cam.shot(fr3(0.9, 1.75, -44.9), [sgt.pos.x, sgt.pos.y + 1.55, sgt.pos.z]);
      cam.shot(fr3(1.0, 1.7, -44.5), [sgt.pos.x, sgt.pos.y + 1.55, sgt.pos.z], 6);
    }); // over his shoulder, at the sergeant
    await pass(d, 'Hale', "Him? He's been with us nine days.", () => {
      cam.shot(fr3(2.4, 1.6, -41.6), [hale.pos.x, hale.pos.y + 1.5, hale.pos.z]);
      cam.shot(fr3(2.2, 1.6, -41.9), [hale.pos.x, hale.pos.y + 1.5, hale.pos.z], 5);
    });
    await pass(d, 'Sergeant', 'And he put you both on your backs on the first. Go.');
    G.cinematic = false;
    ui.cinematic(false);
    P.calm = false;
    P.face = 0;
    cam.behind(null, 0.8);
    P.controlEnabled = true;
    G.freezeAI = false;
    // A place is reached inside its pillar of light (owner, 28 Nov 2026: the next thing used to start a few metres past it), or
    // on going by it (`past`).
    const reach = (x, z, past, r = 2.6) =>
      d.until(() => Math.hypot(P.pos.x - FRONT.x - x, P.pos.z - FRONT.z - z) < r || (past && past()));
    const GOAL = 'Find out why the beacon is dark'; // the mission is what he carries (owner, 6 Dec 2026); the ways to it are only steps
    ui.objective(GOAL);
    L.marker(...fr(8, -12.5));
    // The top of the rise, where the ways part: the riverbed north, the open shelf east. He won't take them into the riverbed
    // with the high ground unlooked at (owner's idea, 28 Nov 2026: use the side ground first, and meet the javelins there, alone,
    // so the tip about them comes when one is really aimed at him). Said in passing: nothing to tap.
    await reach(8, -12.5, () => P.pos.z > FRONT.z - 9);
    L.marker(null);
    ui.say(ME, "That riverbed's a trap waiting to happen. We go the long way, east.", 4.4); // (owner, 6 Dec 2026: his call alone; Hale's pushback was cut)
    ui.objective('Look over the high ground to the east');
    L.marker(...fr(30, -15.5));
    await glance(d, ...fr(30, -15.5), { hold: 1.5 }); // (owner, 2 Dec 2026: the objective changed while he was still looking north, and it wasn't clear the way had) the camera turns to the new way, and back
    await reach(30, -15.5, () => P.pos.x > FRONT.x + 33 || P.pos.z > FRONT.z - 1);
    L.marker(null); // (or he went down the riverbed anyway: they get up all the same, and come to him)
    // Nothing happens in sight of the picket (owner, 6 Dec 2026: the first ambush got up a few metres past the stakes, with a
    // dozen of the line looking on and nobody coming). Every point a raider gets up at below was checked by line of sight from
    // the lookout's stones, the gap in the stakes, the fire and the tents: the rise hides them all. The shelf east of the crest
    // and the low ground below it are out of view; the crest itself is not.
    // The trap: the two throwers on the shelf are the bait. When the second one goes down, the rest get up round the patrol, two of
    // them on the side toward the riverbed, so the way back west is shut. One fight that gets worse, where there were two.
    const offJ = javelins(d, 'Brann');
    const w0 = ambush([
      ['skirmisher', 44, -9],
      ['skirmisher', 41.5, -17.5],
    ]);
    actOne(true);
    SFX.tele();
    ui.say('Brann', 'Up there! In the sand!', 2.6);
    for (const e of w0) e.cd = rnd(1.2, 2); // (direction pass: no cut to them. Of the ambushes only the riverbed's, which needs its ground shown, keeps its glance)
    ui.objective('Run the throwers down');
    await d.until(() => w0.filter((e) => !e.dead).length <= 1);
    await d.until(() => live() === 0 || w0.some((e) => !e.dead && P.dist(e) < 3.5)); // as the last one is caught, or falls
    {
      const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]),
        me = [P.pos.x - FRONT.x, P.pos.z - FRONT.z];
      const pick = (pool, n, got) => {
        for (const p of pool) {
          if (got.length >= n) break;
          if (near(p, me) > 6.5 && got.every((q) => near(p, q) > 5)) got.push(p);
        }
        return got;
      }; // (out of his reach as they get up, and not in a clump)
      const west = pick(
          [
            [28, -12],
            [30, -17],
            [32, -8],
            [36, -12],
          ],
          2,
          [],
        ),
        all = pick(
          [
            [46, -14],
            [48, -8],
            [44, -4],
            [42, -13],
            [50, -12],
            [38, -16],
            [34, -19],
            [36, -12],
          ],
          5,
          west.slice(),
        );
      for (const p of [
        [28, -12],
        [30, -17],
        [32, -8],
        [36, -12],
        [46, -14],
        [48, -8],
        [44, -4],
        [42, -13],
        [50, -12],
        [38, -16],
        [34, -19],
      ])
        if (all.length < 5 && near(p, me) > 4 && all.every((q) => near(p, q) > 2.5)) all.push(p); // (never fewer than five)
      const kinds = ['raider', 'raider', 'runner', 'raider', 'raider'];
      const w1 = ambush(
        all.map((p, i) => [kinds[i], ...p]),
        [null, null, hale, brann],
      ); // (the rest find their own fights, Enemy.share)
      SFX.tele();
      ui.say('Hale', "It's a trap! They're all around us!", 2.6);
      for (const e of w1) e.cd = rnd(1.4, 2.4); // (no glance: the shout turns the player round)
    }
    ui.objective('Cut them down');
    await d.until(() => live() === 0);
    await d.wait(0.9);
    rallyAll();
    ui.objective('Follow the dry riverbed north');
    L.marker(...fr(-9, 4));
    // Why the riverbed after all (owner, 6 Dec 2026): they knew a patrol would keep out of it, so they waited up here; now the
    // high ground is spent and it is the only way left. Passing lines, as they walk (cut short by a fight or a scene).
    let chatEnd = G.time;
    {
      let t = 0;
      for (const [who, text] of [
        ['Hale', 'They knew we would keep out of the riverbed.'],
        ['Brann', "Then there'll be more of them waiting up this way."],
        [ME, 'Back down the riverbed, then. Watch the banks.'],
      ]) {
        const dur = 1.6 + text.length * 0.05;
        d.wait(t).then(
          () => {
            if (!G.talking && !G.cinematic && !live()) ui.say(who, text, dur);
          },
          () => {},
        );
        t += dur + 0.5;
      }
      chatEnd = G.time + t;
    }
    // At the riverbed's mouth, out of sight of the picket: one of the line, face down with a javelin in his back, his head toward
    // home. Nobody says who he was. Hale goes and kneels by him; the camera holds a beat, low, and they go on.
    const RUN = [-4, 2]; // (on the riverbed's level floor: on the slope above it he lay flat across a hill and seemed to float)
    const runner = new Extra(FALLEN, ...fr(...RUN), PI - 0.35, { scale: 0.98 });
    runner.idle = null;
    runner.lie(C(0.1, [0, PZ.prone]), true);
    {
      const g = new T.Group(),
        wood = km(0x6e4e30),
        sh = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 1.3, 6), wood);
      sh.position.y = 0.6;
      const fl = new T.Mesh(new T.BoxGeometry(0.006, 0.06, 0.16), km(0x8a3226));
      fl.position.set(0, 1.15, 0.04);
      g.add(sh, fl);
      const [jx, jz] = fr(RUN[0] + Math.sin(PI - 0.35) * 0.62, RUN[1] + Math.cos(PI - 0.35) * 0.62);
      g.position.set(jx, G.level.height(jx, jz) + 0.2, jz);
      g.rotation.set(-0.7, PI - 0.35, 0, 'YXZ');
      g.traverse((m) => {
        m.castShadow = true;
      });
      G.prop(g);
    } // in his back, leaning back the way it came
    await d.until(
      () =>
        (Math.hypot(P.pos.x - runner.pos.x, P.pos.z - runner.pos.z) < 6.5 && G.time > chatEnd) ||
        (P.pos.z > FRONT.z + 5.5 && P.pos.x < FRONT.x - 5),
    ); // (the talk on the way finishes first: the beat is silent)
    if (Math.hypot(P.pos.x - runner.pos.x, P.pos.z - runner.pos.z) < 7 && !live()) {
      await settled(d, 1);
      P.controlEnabled = false;
      P.calm = true;
      G.cinematic = true;
      ui.cinematic(true);
      G.freezeAI = true;
      L.marker(null);
      ui.hideDialogue();
      P.face = P.angleTo(runner);
      P.stop(0.4);
      const by = fr(RUN[0] + 1.0, RUN[1] + 0.35),
        hk = hale.dist(runner) < 30;
      const gy = G.level.height(runner.pos.x, runner.pos.z);
      cam.shot(fr3(RUN[0] - 2.75, 0.8, RUN[1] - 0.75), [runner.pos.x + 0.45, gy + 0.5, runner.pos.z - 0.05], 0, {
        lens: 0.8,
      });
      cam.shot(fr3(RUN[0] - 2.55, 0.72, RUN[1] - 0.95), [runner.pos.x + 0.5, gy + 0.55, runner.pos.z - 0.1], 6.5, {
        lens: 0.76,
      }); // low, side on to him (his head toward home), from the side Hale is not on
      if (hk) {
        hale.setMode('cine');
        await march(d, hale, ...by, hale.dist(runner) > 8 ? 5.2 : 2.8);
        hale.vel.set(0, 0, 0);
        /* (march leaves him moving, and in 'cine' nothing brakes him: he walked on up the riverbed) */ hale.stop(0.2);
        hale.face = hale.angleTo(runner);
        hale.play(
          C(0.1, [
            0,
            pose({ spine: [0.3], chest: [0.1], neck: [0.3], shR: [-0.95, 0, 0.15], elR: [-0.35] }, PZ.kneelBy),
          ]),
          0.6,
        );
      }
      if (hk) {
        await d.wait(1.2);
        const t = "He's one of the three the sergeant sent up.";
        ui.say('Hale', t, 1.6 + t.length * 0.05);
        await d.wait(1.6 + t.length * 0.05 + 0.4);
      } else await d.wait(3.2); // (owner, 6 Dec 2026: who he was, said by the one kneeling, in passing)
      if (hk) {
        hale.play(C(0.1, [0, PZ.guard]), 0.7);
        await d.wait(0.6);
        hale.setMode('battle');
      }
      G.freezeAI = false;
      G.cinematic = false;
      ui.cinematic(false);
      P.calm = false;
      cam.behind(null, 0.8);
      P.controlEnabled = true;
      L.marker(...fr(-9, 4));
    }
    // The riverbed. Both ends at once, and out of the pocket on its west bank.
    await reach(-9, 4, () => P.pos.z > FRONT.z + 5.5 && P.pos.x < FRONT.x - 5);
    L.marker(null);
    // Brann is the one the Breaker goes for (owner, 6 Dec 2026: "I'm sticking close to him" was said, not shown; it plants that
    // Brann dies close to him, Act II). Cut on the rise, he goes down to one knee under it; if the yard hand cuts down whoever is
    // over him, Brann gets up, looks at him, and from then on walks at his shoulder. Nothing is said.
    brann.hp = Math.min(brann.hp, brann.maxHp * 0.45);
    const w2 = ambush(
      [
        ['raider', -16.5, 19],
        ['bulwark', -14.5, 23.5],
        ['runner', -3, -1.5],
        ['runner', -24.5, 10],
        ['raider', -27, 8],
        ['raider', -5, -4],
        ['skirmisher', -22, 13],
        ['skirmisher', -12, 26],
      ],
      [hale, brann],
    );
    let over = [],
      saved = false;
    const offDown = G.on((k, e) => {
      if (k === 'allyDown' && e.ally === brann) over = G.enemies.filter((f) => !f.dead && f.dist(brann) < 4.5);
      else if (
        k === 'kill' &&
        brann.out &&
        over.includes(e.enemy) &&
        G.time < (e.enemy.mineT || 0) &&
        e.enemy.dist(brann) < 5 &&
        P.dist(brann) < 6
      )
        saved = true; // (mineT: the yard hand cut him in the last six seconds)
    });
    G.freezeAI = true;
    SFX.tele();
    ui.say('Hale', "They're at both ends! Back to back!", 3.5);
    await glance(d, ...fr(-15.5, 21), { hold: 1.7 });
    G.freezeAI = false;
    for (const e of w2) e.cd = rnd(0.8, 2.2);
    ui.objective('Cut your way out of the riverbed');
    await d.until(() => live() === 0);
    await d.wait(0.9);
    if (typeof offDown === 'function') offDown();
    if (saved && P.dist(brann) < 9) {
      // (owner, 6 Dec 2026: only if he is still near Brann when the fight ends; from across the riverbed the getting up and the nod read oddly) his look, and the nod; he walks in at the shoulder in play
      await settled(d, 1);
      P.controlEnabled = false;
      P.calm = true;
      G.cinematic = true;
      ui.cinematic(true);
      G.freezeAI = true;
      const down = brann.out;
      brann.setMode('cine');
      brann.out = false;
      brann.hp = brann.maxHp * 0.6;
      if (down) brann.play(C(0.1, [0, PZ.kneel]), 0.01);
      P.face = P.angleTo(brann);
      P.stop(0.3);
      brann.face = brann.angleTo(P);
      closeOn(brann, P, { r: 2.7, y: down ? 1.1 : 1.45, dur: 4 }); // on Brann, from in front: he gets up looking at the man who cut down the one over him
      await d.wait(0.5);
      if (down) {
        brann.play(C(1.3, [0, PZ.kneel], [1.3, PZ.guard, 'io']), 0.2);
        await d.wait(1.5);
      } else await d.wait(0.6);
      brann.play(
        C(1.1, [0, PZ.guard], [0.4, pose({ neck: [0.38], spine: [0.08] }, PZ.guard), 'io'], [1.1, PZ.guard, 'io']),
        0.2,
      );
      await d.wait(1.3);
      brann.setMode('battle');
      G.freezeAI = false;
      G.cinematic = false;
      ui.cinematic(false);
      P.calm = false;
      cam.behind(null, 0.8);
      P.controlEnabled = true;
    }
    brann.slot = SHOULDER;
    rallyAll();
    ui.objective(GOAL);
    L.marker(...fr(-6, 31));
    await reach(-6, 31, () => P.pos.z > FRONT.z + 31.5, 3);
    L.marker(null);
    offJ();
    G.carry = { hale, brann, run: G.runId };
  },
});
