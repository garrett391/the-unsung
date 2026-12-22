// The 'forecourt' chapter. Moved whole from mission.js; what several chapters share is in helpers.js.
import * as T from 'three';
import { G } from '../../core/game.js';
import { SFX, preloadMusic } from '../../core/audio.js';
import { PI, lerp } from '../../core/util.js';
import { ui } from '../../ui/hud.js';
import { cam } from '../../world/camera.js';
import { FORE } from '../../world/forecourt.js';
import { FX } from '../../gfx/fx.js';
import { CL } from '../../actors/anim.js';
import { Extra } from '../../actors/extra.js';
import { LOOKS, ATK } from '../../actors/data.js';
import { stage, TAP, live, glance, stroll, turnTo, march, fx, fx3 } from '../helpers.js';

stage('forecourt', {
  checkpoint: true,
  async run(d) {
    ui.fade(1, 0);
    G.resetWorld({ site: 'fore', player: [...fx(0, 17.6), PI], corin: null });
    const P = G.player,
      L = G.level;
    G.cinematic = true;
    ui.cinematic(true);
    P.controlEnabled = false;
    P.calm = true;
    G.maxAtk = 1;
    preloadMusic('blade', 'sealed');
    const S = G.spawn('glasssentry', ...fx(0.3, -3.1), { spare: true });
    S.hold = true;
    S.face = PI; // in the breach of the barricade, his back to the gate
    // (Owner, 5 Dec 2026: he liked the two opening cards, and they are back; the title's music runs on under them and through the court.)
    if (!G.seenHalls) {
      G.seenHalls = true;
      await d.chronicle(
        'Prologue',
        [
          'At the end of the war, the Usurper nearly took the realm.',
          'Many tried to intervene, but only one succeeded.',
        ],
        TAP,
      );
      ui.chronClose();
    } // two lines of footing, once; not again on a retry
    // (Owner, 5 Dec 2026: the run up the road at the gate was sped up and cheesy.) After the cards it fades in on a fight already
    // going on and nearly over, just inside the gate: one of the realm's knights is down, a glass sentry standing over him, and
    // the hero is mid-fight with another. He cuts that one down with the three strokes the player is about to be taught, at the
    // speed they are played at; the second leaves the body and comes at him and gets the heavy blow; then the camera comes round
    // behind him and he is the player's. Not on a retry (G.seenFore).
    if (!G.seenFore) {
      // (Owner, 6 Dec 2026: on a phone the fight was diluted by the controls on screen and was over too quickly.) Four beats, each
      // a move he has in play, at the speed it is played: the parry and riposte, the three strokes, the roll, the heavy blow. Letterboxed,
      // the buttons put away (hud.js), cut on action. The opening shot comes down out of the smoke off the doors onto the fight, so the
      // place and its one cold light are seen before anything else. Game-time waits throughout (gw): the director's wait is real time,
      // and the riposte's slow motion would leave the script ahead of the clips.
      G.seenFore = true;
      ui.letterbox(true);
      const gw = (s) => {
        const t0 = G.time;
        return d.until(() => G.time - t0 >= s);
      };
      const hold = (...es) =>
          es.forEach((e) => {
            e.hold = true;
            e.cd = 99;
          }),
        loose = (e) => {
          e.hold = false;
          e.cd = 99;
        }; // loosed only to swing: a move started by the script runs as in play
      const swing = async (k, e, kill, o = {}) => {
        // one of his strokes, stepping in as it does in play
        P.face = P.angleTo(e);
        const gap = P.dist(e) - (o.gap || 1.5);
        if (gap > 0) P.vel.set(Math.sin(P.face) * gap * 7, 0, Math.cos(P.face) * gap * 7);
        P.play(CL[ATK[k].clip], 0.05);
        SFX.swing(ATK[k].snd);
        await gw(ATK[k].act[0] + 0.03);
        e.takeHit(kill ? ATK[k] : { ...ATK[k], knock: 1.2 }, P, kill ? 999 : ATK[k].dmg);
      };
      P.place(...fx(0.5, 11.4), PI);
      P.calm = false;
      P.inv = 99;
      P.state = 'cine';
      P.cineTrail = true; // (inv: nothing of theirs lands; the script decides every exchange)
      const a = G.spawn('glasssentry', ...fx(0.1, 9.3)),
        b = G.spawn('glasssentry', ...fx(4.3, 7.3)),
        e1 = G.spawn('glasssentry', ...fx(-1.8, 19.4)),
        e2 = G.spawn('glasssentry', ...fx(1.6, 20.2)),
        e3 = G.spawn('glasssentry', ...fx(-0.2, 21.0));
      hold(a, b, e1, e2, e3);
      const kn = new Extra(LOOKS.captain, ...fx(4.9, 6.2), 2.2);
      kn.lie(CL.fall, true);
      a.face = a.angleTo(P);
      b.face = b.angleTo(kn);
      e1.face = e2.face = e3.face = PI;
      P.face = P.angleTo(a);
      G.freezeAI = false; // (each foe is held, or loosed, by the script)
      // 1. The court. High on the north wall, looking at the doors through the smoke; the camera comes down onto the two of them squared off.
      cam.shot(fx3(-7.4, 8.6, 14.0), fx3(0, 5.5, -13), 0, { lens: 0.85 });
      cam.shot(fx3(-4.7, 2.0, 11.7), fx3(0.3, 1.25, 9.9), 4.8, { lens: 0.85, ease: 'smooth' }); // (it ends inside the court: from by the wall the gate's jamb stood in front of them)
      ui.fade(0, 1.6);
      await gw(3.5);
      loose(a);
      a.startMove(a.type.moves[0], 0.12); // the blade comes up as the camera arrives
      await d.until(() => a.state === 'strike' || a.dead);
      // 2. The parry: cut in close and low on the stroke, as his shield meets it. Then the riposte, which is his in play too.
      {
        const s = Math.sin(P.face),
          k = Math.cos(P.face),
          m = [(P.pos.x + a.pos.x) / 2, (P.pos.z + a.pos.z) / 2];
        cam.hold([m[0] + k * 3.0 - s * 0.5, P.pos.y + 1.0, m[1] - s * 3.0 - k * 0.5], [m[0], P.pos.y + 1.35, m[1]], {
          lens: 0.8,
        });
        cam.shot(
          [m[0] + k * 2.7 - s * 0.4, P.pos.y + 0.95, m[1] - s * 2.7 - k * 0.4],
          [m[0], P.pos.y + 1.3, m[1]],
          2.4,
        );
      }
      P.play(CL.par, 0.04);
      SFX.parry();
      FX.sparks.emit(
        new T.Vector3((P.pos.x + a.pos.x) / 2, P.pos.y + 1.3, (P.pos.z + a.pos.z) / 2),
        26,
        6,
        0xfff0b0,
        0.4,
        { up: 1, boost: 2 },
      );
      G.hitstop = 0.13;
      G.slow = 0.28;
      G.shake = 0.25;
      P.shPop = 1.6;
      a.parried();
      await gw(0.3);
      {
        const dx = a.pos.x - P.pos.x,
          dz = a.pos.z - P.pos.z,
          l = Math.hypot(dx, dz) || 1;
        if (l > 2.1) P.pos.set(a.pos.x - (dx / l) * 2.0, P.pos.y, a.pos.z - (dz / l) * 2.0);
      }
      await swing('rp', a, true, { gap: 9 });
      await gw(0.75);
      // 3. One take (owner's idea, Dec 2026, after The Book of Eli): no cuts while he goes through four of them. The camera is low
      // in the court and drifts round him; the gate and the red sky are behind them, so they come at him out of the light. Each
      // is a move he has in play: the three strokes, the bash and the launch, the roll and the cut out of it, the heavy blow.
      // Each bleeds and falls, and his glass blade breaks in his hand (Enemy.breakBlade): the rule of glass the player learns here.
      const kill = (k, e, o = {}) => swing(k, e, true, o);
      const take = (() => {
        // the camera: a fixed distance off the fight, from the court's side of it, turning slowly round it the whole time
        const at = new T.Vector3(P.pos.x, 0, P.pos.z),
          t0 = G.time;
        let foe = b;
        const stop = d.every((dt) => {
          const f = foe && !foe.dead ? foe : null,
            tx = f ? P.pos.x * 0.6 + f.pos.x * 0.4 : P.pos.x,
            tz = f ? P.pos.z * 0.6 + f.pos.z * 0.4 : P.pos.z,
            k = 1 - Math.exp(-dt * 1.6);
          at.x += (tx - at.x) * k;
          at.z += (tz - at.z) * k;
          const u = Math.min(1, (G.time - t0) / 13),
            yaw = lerp(-2.55, -1.75, u * u * (3 - 2 * u)); // from south-south-west round to the west
          cam.hold(
            [at.x + Math.sin(yaw) * 6.2, P.pos.y + 1.05, at.z + Math.cos(yaw) * 6.2],
            [at.x, P.pos.y + 1.45, at.z],
            { lens: 0.92, hand: 0.01 },
          );
        });
        return {
          set: (e) => {
            foe = e;
          },
          stop,
        };
      })();
      // (i) the one at the knight: the three strokes, cutting into his swing
      turnTo(d, b, b.angleTo(P), 0.4).catch(() => {});
      turnTo(d, P, P.angleTo(b), 0.4).catch(() => {});
      march(d, e1, ...fx(-1.2, 15.4), 4.4).catch(() => {}); // the next already in under the arch
      await march(d, b, P.pos.x + (b.pos.x - P.pos.x) * 0.45, P.pos.z + (b.pos.z - P.pos.z) * 0.45, 3.4);
      loose(b);
      b.startMove(b.type.moves[0], 0.1);
      await gw(0.28);
      await swing('l1', b, 0);
      await gw(0.22);
      await swing('l2', b, 0);
      await gw(0.22);
      await kill('l3', b);
      await gw(0.35);
      // (ii) out of the gate on his left: the shield into its face, then the cut that lifts it off its feet
      take.set(e1);
      march(d, e2, ...fx(1.4, 16.0), 4.4).catch(() => {});
      await march(d, e1, P.pos.x + (e1.pos.x - P.pos.x) * 0.3, P.pos.z + (e1.pos.z - P.pos.z) * 0.3, 4.6);
      turnTo(d, P, P.angleTo(e1), 0.15).catch(() => {});
      await swing('f1', e1, 0, { gap: 1.2 });
      SFX.clang && SFX.clang();
      G.shake = Math.max(G.shake, 0.2);
      await gw(0.32);
      await kill('f2', e1, { gap: 1.7 });
      await gw(0.4);
      // (iii) the next comes in swinging: he goes under it, and comes up cutting
      take.set(e2);
      march(d, e3, ...fx(-0.3, 17.0), 4.4).catch(() => {});
      await march(d, e2, P.pos.x + (e2.pos.x - P.pos.x) * 0.25, P.pos.z + (e2.pos.z - P.pos.z) * 0.25, 4.8);
      loose(e2);
      e2.face = e2.angleTo(P);
      e2.startMove(e2.type.moves[0], 0.1);
      await d.until(() => e2.st > e2.mv.wind - 0.25 || e2.dead);
      {
        const dx = e2.pos.x - P.pos.x,
          dz = e2.pos.z - P.pos.z,
          l = Math.hypot(dx, dz) || 1,
          sg = P.pos.x - FORE.x > 0 ? -1 : 1,
          rx = (-dz / l) * sg,
          rz = (dx / l) * sg; // past its shoulder, toward the middle of the court
        P.face = Math.atan2(rx * 0.8 + (dx / l) * 0.6, rz * 0.8 + (dz / l) * 0.6);
        P.play(CL.roll, 0.06);
        SFX.roll();
        FX.dust.emit(P.pos, 5, 1.2, 0xb8a37c, 0.4, { flat: 1, grav: -1, up: 0.4 });
        const t0 = G.time,
          f = P.face,
          run = d.every(() => {
            const u = G.time - t0,
              sp = u < 0.36 ? 8.6 : lerp(8.6, 2.5, Math.min(1, (u - 0.36) / 0.2));
            P.vel.set(Math.sin(f) * sp, 0, Math.cos(f) * sp);
          });
        await gw(0.56);
        run();
      }
      await turnTo(d, P, P.angleTo(e2), 0.14);
      await kill('ra', e2, { gap: 1.6 });
      await gw(0.35);
      // (iv) the last, at a run: he lets it come, and meets it with the heavy blow
      take.set(e3);
      turnTo(d, P, P.angleTo(e3), 0.3).catch(() => {});
      await march(d, e3, P.pos.x + (e3.pos.x - P.pos.x) * 0.5, P.pos.z + (e3.pos.z - P.pos.z) * 0.5, 5.2);
      loose(e3);
      e3.face = e3.angleTo(P);
      e3.startMove(e3.type.moves[0], 0.1);
      await d.until(() => e3.st > e3.mv.wind - 0.45 || e3.dead);
      P.face = P.angleTo(e3);
      P.play(CL.hs, 0.03);
      SFX.swing(ATK.hs.snd);
      await gw(ATK.hs.act[0] + 0.04);
      e3.takeHit(ATK.hs, P, 999);
      G.hitstop = Math.max(G.hitstop, 0.12);
      G.slow = Math.max(G.slow, 0.7);
      await gw(1.1);
      take.stop();
      // 5. Alone in the court. Behind him, rising, as he turns to the doors and the one cold light, and the last of them in the breach.
      // He walks out into the middle of the court, toward them, so the camera that is handed over has open court behind him (by the gate it stood in the wall).
      P.cineTrail = false;
      P.stop(0.25);
      P.state = 'loco';
      P.calm = true;
      const go = stroll(d, ...fx(0, 8.4), 2.2, 5.5);
      cam.shot([P.pos.x + 1.0, P.pos.y + 1.2, P.pos.z + 2.4], [P.pos.x, P.pos.y + 1.5, P.pos.z - 4], 0, { lens: 0.9 });
      cam.shot(fx3(0.3, 3.4, 12.0), fx3(0, 1.8, -10), 4.2, { ease: 'smooth' });
      await go;
      await turnTo(d, P, PI, 0.5);
      await gw(0.6);
      P.calm = false;
      P.inv = 0;
      G.freezeAI = false;
      ui.letterbox(false);
    } else {
      P.place(...fx(0, 12.4), PI);
      ui.fade(0, 0.8);
    }
    G.cinematic = false;
    ui.cinematic(false);
    P.calm = false;
    cam.behind();
    P.controlEnabled = true;
    ui.objective('Reach the doors');
    // The sentry turns when he is near. Two lessons, once (not again on a retry): he only stands there for them.
    await d.until(() => P.dist(S) < 8 || S.hp < S.maxHp);
    turnTo(d, S, S.angleTo(P), 0.6).catch(() => {});
    if (!G.taughtStrike) {
      // (Owner, Nov 2026.) He keeps the breach (Enemy.post) and his blows are pulled (dmgK): it looks like a fight and costs
      // little. The captain can't get by him: the barricade closes the rest of the court, and `bar` holds its line in the
      // breach, a pace in front of him. So the lock has to be found; it is no longer skipped by landing blows without it.
      const beaten = () => S.hp <= 1,
        line = FORE.z - 2.2;
      let n = 0,
        hp = S.hp;
      const hits = d.every(() => {
        if (S.hp < hp) n++;
        hp = S.hp;
      });
      S.post = { z: FORE.z - 3.1, x0: FORE.x - 1.5, x1: FORE.x + 2.2 };
      S.dmgK = 0.4;
      S.hold = false;
      S.cd = 1.0;
      const bar = d.every(() => {
        if (P.pos.z < line) {
          P.pos.z = line;
          if (P.vel.z < 0) P.vel.z = 0;
        }
      });
      // (Audit item 2: the lesson happens in a fight.) The lock is taught on his first wind-up, with the fight slowed for it, as
      // the waystation's tips are: the blade is coming, and facing it is what the lock is for. If the captain stands off and
      // nothing has swung in eight seconds, it is a plain hint. His blows are still pulled (dmgK): whether the first sentry
      // should hit at full strength changes how the first fight plays, and is the owner's to say.
      const LOCK = 'Lock on to the sentry with {k}',
        locked = () => P.lock === S;
      {
        const t0 = G.time;
        await d.until(() => S.state === 'wind' || locked() || beaten() || G.time - t0 > 8);
      }
      if (!locked() && !beaten()) {
        if (S.state === 'wind') ui.tip(LOCK, locked);
        else ui.hint(LOCK);
      }
      await d.until(() => locked() || beaten());
      if (!beaten()) {
        n = 0;
        ui.tip('Strike: {l}. Tap up to three times for a combo.', () => n >= 1);
        await d.until(() => n >= 3 || beaten());
      } // (owner, 5 Dec 2026: slowed like the lock's tip before it; one without the other was odd; owner, Dec 2026: no gap between the two, the strike's tip takes the lock's place at once so the slowed fight never lets up between them; and no banner or flash for it: too early in the game to make an achievement of)
      hits();
      bar();
      ui.hint('');
      G.taughtStrike = true;
    }
    S.post = null;
    S.dmgK = 1;
    S.spare = false;
    S.hold = false;
    if (S.state === 'chase' || S.state === 'circle') S.cd = 1.4;
    await d.until(() => S.dead);
    await d.wait(0.9);
    // Two more, out of the doors.
    G.spawn('glasssentry', ...fx(-0.4, -15.2), { hpMul: 0.75 });
    G.spawn('glasssentry', ...fx(0.4, -16.1), { hpMul: 0.75 });
    await glance(d, ...fx(0, -13.2), { from: fx3(3.4, 2.3, -5.6), y: 1.5, hold: 2.3 });
    await d.until(() => live() === 0);
    ui.objective('Go in through the doors');
    L.marker(...fx(0, -12.2));
    await d.until(() => P.pos.z < FORE.z - 12.0 && Math.abs(P.pos.x - FORE.x) < 1.6); // at the pillar of light, in the mouth of the doorway (it used to wait until he was well inside the passage)
    L.marker(null);
    ui.objective('');
    P.controlEnabled = false;
    ui.fade(1, 1.3);
    await d.wait(1.5);
  },
});
