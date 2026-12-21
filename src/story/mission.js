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
import { HALLS } from '../world/halls.js';
import { FORE } from '../world/forecourt.js';
import { FRONT } from '../world/front.js';
import { HOLLOW, HAREA, HDOOR, glassMan, onTrack } from '../world/hollow.js';
import { TENTS, TFIRE, GFIRE, STAKE, RIM, SALT, mouth } from '../world/tents.js';
import { PZ, C, P as pose, eClip } from '../actors/anim.js';
import { FX, shock, clearBlood, blood, beam, breakGlass, glassPiece, clearGlass } from '../gfx/fx.js';
import { opts } from '../core/input.js';
import { makeStretchers } from './stretchers.js';
import { CL } from '../actors/anim.js';
import { Extra } from '../actors/extra.js';
import { JI } from '../actors/rig.js';
import { LOOKS, TYPES, ATK, SQUAD, FACES } from '../actors/data.js';
import {
  STAGES, stage, LATER, later, TAP, live, actOne, glance, wy, wy3, makeBead, takeOut, putAway, glow, beadShot, findShard, camTip, chores,
  unchore, stroll, closeOn, pass, inYard, turnTo, march, layBlade, settled, fx, fx3, hx, hx3, panting, fr, fr3, LINE, SQ, SC, LF, SHOULDER,
  file, rallyAll, BOY, BOY_SCALE, BRO, OFF, SEAT, GSEAT, PRESS, ME, camp, drillWith, learned, teach, runTo, beside, km, buckler, graveSword,
  snapped, CPL, WREN, squad, te, te3, ho, ho3, deep,
} from './helpers.js';
import './chapters/caravan.js';

const breach = () => [rnd(-2.6, 2.6), rnd(29, 36)]; // out on the raiders' road, beyond the wall
const east = () => [rnd(22, 26), rnd(-4, -2)];
const flank = (s) => wy(s * rnd(8, 13), rnd(15.6, 19.6)); // outside the north wall, east (1) or west (-1) of the gate: out of sight from the yard, and they come round to the gate (route() in level.js)
// The waystation's raiders take more cutting than elsewhere (owner, 19 Nov 2026: the fights there were over too quickly).
const TOUGH = { hpMul: 1.3 };
// One raider over the yard's north wall, east (1) or west (-1) of the gate: on its top, then down into the yard.
const overWall = (s, kind = 'raider') => G.spawn(kind, ...wy(s * rnd(8, 10), 12.6), { ...TOUGH, vault: { to: wy(s * rnd(7.5, 9), 10.4), h: 4.6 } });
stage('forecourt', {
  checkpoint: true,
  async run(d) {
    ui.fade(1, 0); G.resetWorld({ site: 'fore', player: [...fx(0, 17.6), PI], corin: null });
    const P = G.player, L = G.level; G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.calm = true; G.maxAtk = 1; preloadMusic('blade', 'sealed');
    const S = G.spawn('glasssentry', ...fx(0.3, -3.1), { spare: true }); S.hold = true; S.face = PI; // in the breach of the barricade, his back to the gate
    // (Owner, 5 Dec 2026: he liked the two opening cards, and they are back; the title's music runs on under them and through the court.)
    if (!G.seenHalls) { G.seenHalls = true; await d.chronicle('Prologue', ['At the end of the war, the Usurper nearly took the realm.', 'Many tried to intervene, but only one succeeded.'], TAP); ui.chronClose(); } // two lines of footing, once; not again on a retry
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
      G.seenFore = true; ui.letterbox(true);
      const gw = (s) => { const t0 = G.time; return d.until(() => G.time - t0 >= s); };
      const hold = (...es) => es.forEach((e) => { e.hold = true; e.cd = 99; }), loose = (e) => { e.hold = false; e.cd = 99; }; // loosed only to swing: a move started by the script runs as in play
      const swing = async (k, e, kill, o = {}) => { // one of his strokes, stepping in as it does in play
        P.face = P.angleTo(e); const gap = P.dist(e) - (o.gap || 1.5); if (gap > 0) P.vel.set(Math.sin(P.face) * gap * 7, 0, Math.cos(P.face) * gap * 7);
        P.play(CL[ATK[k].clip], 0.05); SFX.swing(ATK[k].snd); await gw(ATK[k].act[0] + 0.03); e.takeHit(kill ? ATK[k] : { ...ATK[k], knock: 1.2 }, P, kill ? 999 : ATK[k].dmg);
      };
      P.place(...fx(0.5, 11.4), PI); P.calm = false; P.inv = 99; P.state = 'cine'; P.cineTrail = true; // (inv: nothing of theirs lands; the script decides every exchange)
      const a = G.spawn('glasssentry', ...fx(0.1, 9.3)), b = G.spawn('glasssentry', ...fx(4.3, 7.3)), e1 = G.spawn('glasssentry', ...fx(-1.8, 19.4)), e2 = G.spawn('glasssentry', ...fx(1.6, 20.2)), e3 = G.spawn('glasssentry', ...fx(-0.2, 21.0)); hold(a, b, e1, e2, e3);
      const kn = new Extra(LOOKS.captain, ...fx(4.9, 6.2), 2.2); kn.lie(CL.fall, true); a.face = a.angleTo(P); b.face = b.angleTo(kn); e1.face = e2.face = e3.face = PI; P.face = P.angleTo(a);
      G.freezeAI = false; // (each foe is held, or loosed, by the script)
      // 1. The court. High on the north wall, looking at the doors through the smoke; the camera comes down onto the two of them squared off.
      cam.shot(fx3(-7.4, 8.6, 14.0), fx3(0, 5.5, -13), 0, { lens: 0.85 }); cam.shot(fx3(-4.7, 2.0, 11.7), fx3(0.3, 1.25, 9.9), 4.8, { lens: 0.85, ease: 'smooth' }); // (it ends inside the court: from by the wall the gate's jamb stood in front of them)
      ui.fade(0, 1.6); await gw(3.5);
      loose(a); a.startMove(a.type.moves[0], 0.12); // the blade comes up as the camera arrives
      await d.until(() => a.state === 'strike' || a.dead);
      // 2. The parry: cut in close and low on the stroke, as his shield meets it. Then the riposte, which is his in play too.
      { const s = Math.sin(P.face), k = Math.cos(P.face), m = [(P.pos.x + a.pos.x) / 2, (P.pos.z + a.pos.z) / 2];
        cam.hold([m[0] + k * 3.0 - s * 0.5, P.pos.y + 1.0, m[1] - s * 3.0 - k * 0.5], [m[0], P.pos.y + 1.35, m[1]], { lens: 0.8 }); cam.shot([m[0] + k * 2.7 - s * 0.4, P.pos.y + 0.95, m[1] - s * 2.7 - k * 0.4], [m[0], P.pos.y + 1.3, m[1]], 2.4); }
      P.play(CL.par, 0.04); SFX.parry(); FX.sparks.emit(new T.Vector3((P.pos.x + a.pos.x) / 2, P.pos.y + 1.3, (P.pos.z + a.pos.z) / 2), 26, 6, 0xfff0b0, 0.4, { up: 1, boost: 2 }); G.hitstop = 0.13; G.slow = 0.28; G.shake = 0.25; P.shPop = 1.6; a.parried();
      await gw(0.3);
      { const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, l = Math.hypot(dx, dz) || 1; if (l > 2.1) P.pos.set(a.pos.x - (dx / l) * 2.0, P.pos.y, a.pos.z - (dz / l) * 2.0); }
      await swing('rp', a, true, { gap: 9 }); await gw(0.75);
      // 3. One take (owner's idea, Dec 2026, after The Book of Eli): no cuts while he goes through four of them. The camera is low
      // in the court and drifts round him; the gate and the red sky are behind them, so they come at him out of the light. Each
      // is a move he has in play: the three strokes, the bash and the launch, the roll and the cut out of it, the heavy blow.
      // Each bleeds and falls, and his glass blade breaks in his hand (Enemy.breakBlade): the rule of glass the player learns here.
      const kill = (k, e, o = {}) => swing(k, e, true, o);
      const take = (() => { // the camera: a fixed distance off the fight, from the court's side of it, turning slowly round it the whole time
        const at = new T.Vector3(P.pos.x, 0, P.pos.z), t0 = G.time; let foe = b;
        const stop = d.every((dt) => {
          const f = foe && !foe.dead ? foe : null, tx = f ? (P.pos.x * 0.6 + f.pos.x * 0.4) : P.pos.x, tz = f ? (P.pos.z * 0.6 + f.pos.z * 0.4) : P.pos.z, k = 1 - Math.exp(-dt * 1.6);
          at.x += (tx - at.x) * k; at.z += (tz - at.z) * k; const u = Math.min(1, (G.time - t0) / 13), yaw = lerp(-2.55, -1.75, u * u * (3 - 2 * u)); // from south-south-west round to the west
          cam.hold([at.x + Math.sin(yaw) * 6.2, P.pos.y + 1.05, at.z + Math.cos(yaw) * 6.2], [at.x, P.pos.y + 1.45, at.z], { lens: 0.92, hand: 0.01 });
        });
        return { set: (e) => { foe = e; }, stop };
      })();
      // (i) the one at the knight: the three strokes, cutting into his swing
      turnTo(d, b, b.angleTo(P), 0.4).catch(() => {}); turnTo(d, P, P.angleTo(b), 0.4).catch(() => {});
      march(d, e1, ...fx(-1.2, 15.4), 4.4).catch(() => {}); // the next already in under the arch
      await march(d, b, P.pos.x + (b.pos.x - P.pos.x) * 0.45, P.pos.z + (b.pos.z - P.pos.z) * 0.45, 3.4);
      loose(b); b.startMove(b.type.moves[0], 0.1); await gw(0.28);
      await swing('l1', b, 0); await gw(0.22); await swing('l2', b, 0); await gw(0.22); await kill('l3', b); await gw(0.35);
      // (ii) out of the gate on his left: the shield into its face, then the cut that lifts it off its feet
      take.set(e1); march(d, e2, ...fx(1.4, 16.0), 4.4).catch(() => {});
      await march(d, e1, P.pos.x + (e1.pos.x - P.pos.x) * 0.3, P.pos.z + (e1.pos.z - P.pos.z) * 0.3, 4.6); turnTo(d, P, P.angleTo(e1), 0.15).catch(() => {});
      await swing('f1', e1, 0, { gap: 1.2 }); SFX.clang && SFX.clang(); G.shake = Math.max(G.shake, 0.2); await gw(0.32); await kill('f2', e1, { gap: 1.7 }); await gw(0.4);
      // (iii) the next comes in swinging: he goes under it, and comes up cutting
      take.set(e2); march(d, e3, ...fx(-0.3, 17.0), 4.4).catch(() => {});
      await march(d, e2, P.pos.x + (e2.pos.x - P.pos.x) * 0.25, P.pos.z + (e2.pos.z - P.pos.z) * 0.25, 4.8); loose(e2); e2.face = e2.angleTo(P); e2.startMove(e2.type.moves[0], 0.1);
      await d.until(() => e2.st > e2.mv.wind - 0.25 || e2.dead);
      { const dx = e2.pos.x - P.pos.x, dz = e2.pos.z - P.pos.z, l = Math.hypot(dx, dz) || 1, sg = (P.pos.x - FORE.x) > 0 ? -1 : 1, rx = (-dz / l) * sg, rz = (dx / l) * sg; // past its shoulder, toward the middle of the court
        P.face = Math.atan2(rx * 0.8 + (dx / l) * 0.6, rz * 0.8 + (dz / l) * 0.6); P.play(CL.roll, 0.06); SFX.roll(); FX.dust.emit(P.pos, 5, 1.2, 0xb8a37c, 0.4, { flat: 1, grav: -1, up: 0.4 });
        const t0 = G.time, f = P.face, run = d.every(() => { const u = G.time - t0, sp = u < 0.36 ? 8.6 : lerp(8.6, 2.5, Math.min(1, (u - 0.36) / 0.2)); P.vel.set(Math.sin(f) * sp, 0, Math.cos(f) * sp); });
        await gw(0.56); run(); }
      await turnTo(d, P, P.angleTo(e2), 0.14); await kill('ra', e2, { gap: 1.6 }); await gw(0.35);
      // (iv) the last, at a run: he lets it come, and meets it with the heavy blow
      take.set(e3); turnTo(d, P, P.angleTo(e3), 0.3).catch(() => {});
      await march(d, e3, P.pos.x + (e3.pos.x - P.pos.x) * 0.5, P.pos.z + (e3.pos.z - P.pos.z) * 0.5, 5.2);
      loose(e3); e3.face = e3.angleTo(P); e3.startMove(e3.type.moves[0], 0.1); await d.until(() => e3.st > e3.mv.wind - 0.45 || e3.dead); P.face = P.angleTo(e3);
      P.play(CL.hs, 0.03); SFX.swing(ATK.hs.snd); await gw(ATK.hs.act[0] + 0.04);
      e3.takeHit(ATK.hs, P, 999); G.hitstop = Math.max(G.hitstop, 0.12); G.slow = Math.max(G.slow, 0.7);
      await gw(1.1); take.stop();
      // 5. Alone in the court. Behind him, rising, as he turns to the doors and the one cold light, and the last of them in the breach.
      // He walks out into the middle of the court, toward them, so the camera that is handed over has open court behind him (by the gate it stood in the wall).
      P.cineTrail = false; P.stop(0.25); P.state = 'loco'; P.calm = true; const go = stroll(d, ...fx(0, 8.4), 2.2, 5.5);
      cam.shot([P.pos.x + 1.0, P.pos.y + 1.2, P.pos.z + 2.4], [P.pos.x, P.pos.y + 1.5, P.pos.z - 4], 0, { lens: 0.9 }); cam.shot(fx3(0.3, 3.4, 12.0), fx3(0, 1.8, -10), 4.2, { ease: 'smooth' });
      await go; await turnTo(d, P, PI, 0.5); await gw(0.6); P.calm = false; P.inv = 0; G.freezeAI = false; ui.letterbox(false);
    } else { P.place(...fx(0, 12.4), PI); ui.fade(0, 0.8); }
    G.cinematic = false; ui.cinematic(false); P.calm = false; cam.behind(); P.controlEnabled = true; ui.objective('Reach the doors');
    // The sentry turns when he is near. Two lessons, once (not again on a retry): he only stands there for them.
    await d.until(() => P.dist(S) < 8 || S.hp < S.maxHp); turnTo(d, S, S.angleTo(P), 0.6).catch(() => {});
    if (!G.taughtStrike) {
      // (Owner, Nov 2026.) He keeps the breach (Enemy.post) and his blows are pulled (dmgK): it looks like a fight and costs
      // little. The captain can't get by him: the barricade closes the rest of the court, and `bar` holds its line in the
      // breach, a pace in front of him. So the lock has to be found; it is no longer skipped by landing blows without it.
      const beaten = () => S.hp <= 1, line = FORE.z - 2.2; let n = 0, hp = S.hp; const hits = d.every(() => { if (S.hp < hp) n++; hp = S.hp; });
      S.post = { z: FORE.z - 3.1, x0: FORE.x - 1.5, x1: FORE.x + 2.2 }; S.dmgK = 0.4; S.hold = false; S.cd = 1.0;
      const bar = d.every(() => { if (P.pos.z < line) { P.pos.z = line; if (P.vel.z < 0) P.vel.z = 0; } });
      // (Audit item 2: the lesson happens in a fight.) The lock is taught on his first wind-up, with the fight slowed for it, as
      // the waystation's tips are: the blade is coming, and facing it is what the lock is for. If the captain stands off and
      // nothing has swung in eight seconds, it is a plain hint. His blows are still pulled (dmgK): whether the first sentry
      // should hit at full strength changes how the first fight plays, and is the owner's to say.
      const LOCK = 'Lock on to the sentry with {k}', locked = () => P.lock === S; { const t0 = G.time; await d.until(() => S.state === 'wind' || locked() || beaten() || G.time - t0 > 8); }
      if (!locked() && !beaten()) { if (S.state === 'wind') ui.tip(LOCK, locked); else ui.hint(LOCK); }
      await d.until(() => locked() || beaten());
      if (!beaten()) { n = 0; ui.tip('Strike: {l}. Tap up to three times for a combo.', () => n >= 1); await d.until(() => n >= 3 || beaten()); } // (owner, 5 Dec 2026: slowed like the lock's tip before it; one without the other was odd; owner, Dec 2026: no gap between the two, the strike's tip takes the lock's place at once so the slowed fight never lets up between them; and no banner or flash for it: too early in the game to make an achievement of)
      hits(); bar(); ui.hint(''); G.taughtStrike = true;
    }
    S.post = null; S.dmgK = 1; S.spare = false; S.hold = false; if (S.state === 'chase' || S.state === 'circle') S.cd = 1.4;
    await d.until(() => S.dead); await d.wait(0.9);
    // Two more, out of the doors.
    G.spawn('glasssentry', ...fx(-0.4, -15.2), { hpMul: 0.75 }); G.spawn('glasssentry', ...fx(0.4, -16.1), { hpMul: 0.75 });
    await glance(d, ...fx(0, -13.2), { from: fx3(3.4, 2.3, -5.6), y: 1.5, hold: 2.3 });
    await d.until(() => live() === 0);
    ui.objective('Go in through the doors'); L.marker(...fx(0, -12.2));
    await d.until(() => P.pos.z < FORE.z - 12.0 && Math.abs(P.pos.x - FORE.x) < 1.6); // at the pillar of light, in the mouth of the doorway (it used to wait until he was well inside the passage)
    L.marker(null); ui.objective(''); P.controlEnabled = false; ui.fade(1, 1.3); await d.wait(1.5);
  },
});
stage('halls', {
  checkpoint: true,
  async run(d) {
    ui.fade(1, 0); G.resetWorld({ site: 'halls', player: [...hx(0, -0.4), PI], corin: null, quiet: true }); // (quiet until the knight is dead: audit item 11)
    const P = G.player, L = G.level; G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.calm = true; G.maxAtk = 1; preloadMusic('blade', 'sealed');
    const K = new Extra(LOOKS.knight, ...hx(-2.95, -25.2), PI / 2); K.play(C(0.1, [0, PZ.sit]), 0.01);
    const F = G.spawn('glassguard', ...hx(0.6, -13.4), { spare: true }); F.hold = true; // the first of them, standing over a soldier who is down and not yet dead
    const V = new Extra(LOOKS.line, ...hx(1.25, -14.45), 2.4); V.dead = true; V.play(C(0.1, [0, PZ.down]), 0.01); F.face = F.angleTo(V);
    const plead = pose({ shL: [-1.25, 0, 0.45], elL: [-0.9], neck: [-0.35, 0.3, 0], chest: [-0.12] }, PZ.down), chop = eClip('over', 0.9, 1.3);
    const stair = [G.spawn('glasswarden', ...hx(0, -55.0)), G.spawn('glassguard', ...hx(-1.4, -53.4)), G.spawn('glassguard', ...hx(1.4, -53.7))]; for (const e of stair) { e.hold = true; e.face = 0; } // and the last, at the head of the stair from the start: far off, against the Door's light
    const left = () => G.enemies.filter((e) => !e.dead && !e.hold).length, south = (z) => P.pos.z < HALLS.z + z;
    const loose = d.every(() => { if (stair[0].hold && south(-46.8)) { for (const e of stair) { e.hold = false; e.cd = rnd(1, 2); } G.boss = stair[0]; G.maxAtk = 2; } });
    // He comes down into the gallery, seen from the floor among the dead.
    cam.shot(hx3(1.9, 0.55, -8.6), hx3(-0.2, 1.5, -1.5)); cam.shot(hx3(1.5, 0.8, -7.6), hx3(-0.1, 1.45, -2.5), 6); ui.fade(0, 2.6);
    playMusic('blade', { cross: 2.5, fade: 3 }); // (owner, Nov 2026) the fight's music from the moment he is in the halls: it used to wait for the knight to die
    await d.wait(1.0); await stroll(d, ...hx(0, -3.8), 1.4, 6);
    // Down the gallery, one of the Usurper's guard is finishing a man off. (Shown, so the first foe is already someone to stop.)
    cam.shot(hx3(-1.9, 1.2, -9.4), hx3(0.9, 0.9, -14.0)); cam.shot(hx3(-1.6, 1.1, -10.2), hx3(0.9, 0.8, -14.0), 4);
    V.play(C(0.7, [0.7, plead]), 0.2); await d.wait(0.6);
    F.play(chop, 0.2); SFX.tele(); await d.wait(0.9); SFX.swing(0.5); await d.wait(0.12);
    { const at = new T.Vector3(V.pos.x, 0.35, V.pos.z), dir = new T.Vector3(V.pos.x - F.pos.x, 0, V.pos.z - F.pos.z).normalize(); SFX.big(); blood(at, dir, 2, true, F); V.flash = 0.8; V.play(C(0.5, [0.12, pose({ chest: [-0.3], neck: [-0.5] }, PZ.down), 'o'], [0.5, PZ.down]), 0.04); }
    await d.wait(1.5); F.stop(0.4); await d.wait(0.4);
    G.cinematic = false; ui.cinematic(false); P.calm = false; cam.behind(); P.controlEnabled = true; ui.objective('Find the way down to the vault'); L.goal(...hx(0, -56.3)); // (the pointer, no beam)
    // The first guard turns from his work and comes on. The shield, once (not again on a retry): he can't be killed until two of his
    // swings have been stopped, and then a tip says what stopping them costs.
    await d.until(() => P.dist(F) < 8.5 || F.hp < F.maxHp); turnTo(d, F, F.angleTo(P), 0.5).catch(() => {});
    const beaten = () => F.hp <= 1;
    if (!G.taughtDoor) {
      let n = 0; const off = G.on((k, e) => { if (k === 'struck' && (e.result === 'block' || e.result === 'parry')) n++; });
      F.hold = false; F.cd = 1.0; // the shield stops blows from the front only, so a player not yet locked is told to lock as well
      if (P.lock === F) ui.tip('Hold {b} to raise your shield', () => P.guarding, 2.6); // (2.6 s at the least: owner, 2 Dec 2026, it was gone the moment the shield came up and felt rushed)
      else ui.tip('Lock on ({k}) and hold {b} to raise your shield', () => P.guarding && P.lock === F, 2.6);
      await d.until(() => n >= 2 || beaten()); off(); G.taughtDoor = true; if (n >= 2 && !G.auto) learned(d, 'Shield');
      const tip = 'Every blow your shield stops costs stamina'; if (n >= 2) ui.tip(tip); else ui.hint(''); d.wait(6).then(() => { if (ui._hint === tip) ui.hint(''); }, () => {}); // (not shown if he was beaten down without a block)
    }
    F.hold = false; F.spare = false;
    await d.until(() => F.dead);
    // Further down, someone is still alive.
    await d.until(() => south(-22.2)); await settled(d);
    P.controlEnabled = false; P.lock = null; P.calm = true; G.cinematic = true; ui.cinematic(true); ui.objective('');
    K.play(C(1.0, [1.0, PZ.sitUp]), 0.2);
    const kz = -25.2, s = P.pos.z >= K.pos.z ? 1 : -1; // he goes straight to her and stops on the side he came from (he used to walk round to her far side); the camera takes the other side
    cam.shot(hx3(1.5, 1.5, kz - 2.8 * s), hx3(-2.4, 0.8, kz + 0.4 * s)); cam.shot(hx3(0.7, 1.2, kz - 1.9 * s), hx3(-2.5, 0.8, kz + 0.5 * s), 7); // she is in the front of the shot, and he comes to stand beyond her
    await stroll(d, ...hx(-1.5, kz + 1.25 * s), 1.6, 5); await turnTo(d, P, P.angleTo(K), 0.4);
    await d.talk([
      ['Knight', 'You came. ...Then one of us can still reach him.'],
      ['Knight', 'We all cut him. He bled like a man, and got up again. Three times I watched him not die.'],
    ]);
    cam.shot(hx3(-0.5, 1.0, kz - 1.0 * s), hx3(-2.85, 0.9, kz)); cam.shot(hx3(-0.8, 0.95, kz - 0.8 * s), hx3(-2.85, 0.9, kz), 6); // close on her
    await d.talk([
      ['Knight', '...The Door. Put him through it. ...Shut it.'], // (draft; audit: she is dying, not briefing him)
    ]);
    // Below them the glass answers, and the guard come back up.
    SFX.boom(); G.shake = 0.2; L.flare = 0.55;
    // (Owner, 3 Dec 2026: sometimes they reached him while she was still talking.) They are held in the side passages, out of
    // sight, until the shot down to the rotunda, and come out into it there; he has control a few seconds before they reach him.
    const back = [[11.6, -38], [-11.6, -38.4], [11.0, -37.2]].map(([x, z]) => { const e = G.spawn('glassguard', ...hx(x, z)); e.hold = true; return e; });
    await d.wait(0.7);
    await d.talk([['Knight', 'Go. They are coming back up.']]);
    K.play(C(1.6, [1.6, PZ.sitDead]), 0.2);
    { const x = P.pos.x + 0.7, z = P.pos.z + 5.75; cam.shot([x, 3.3, z], hx3(0, 0.6, -33)); cam.shot([x + 0.1, 3.25, z - 0.4], hx3(0, 0.6, -33), 2.5); } // from behind him and above, down to the rotunda: he is in the shot, low on the left, so the thought that follows is over his head (owner, 29 Nov 2026)
    // (Director's audit, Dec 2026, item 8: the thoughts are cut to four, and the rest are staged.) He used to think "Gone.
    // ...The Door, then." Now: his head stays bowed to her a beat too long; then it comes up, and he turns to the way down.
    P.lookY = clamp(wrap(P.angleTo(K) - P.face), -0.9, 0.9); P.lookP = 0.4; await d.wait(2.3); P.lookP = 0; P.lookY = 0; await d.wait(0.5); await d.wait(0.5); for (const e of back) { e.hold = false; e.cd = rnd(1.2, 2.0); } await turnTo(d, P, PI, 0.8); await d.wait(0.3); // (the guards are let go as his head comes up, so he still has control a few seconds before they reach him)
    G.cinematic = false; ui.cinematic(false); P.calm = false; P.face = PI; cam.behind(); P.controlEnabled = true; G.quiet = false; ui.objective('Cut your way down to the vault');
    await d.until(() => left() === 0);
    // The rotunda: they come out of the side passages, twice.
    await d.until(() => south(-33.5));
    G.maxAtk = 2; G.spawn('glassguard', ...hx(11.6, -38)); G.spawn('glassguard', ...hx(11.0, -37.2)); G.spawn('glassshield', ...hx(-11.6, -38));
    if (stair[0].hold) await glance(d, ...hx(7.4, -38), { from: hx3(-3.5, 3.0, -33.5) });
    await d.until(() => left() === 0); await d.wait(0.8);
    G.spawn('glassguard', ...hx(-11.6, -38)); G.spawn('glassguard', ...hx(-11.0, -38.8)); G.spawn('glassshield', ...hx(11.6, -38)); G.spawn('glassguard', ...hx(11.0, -37.2));
    // (owner, 6 Dec 2026: the camera turned to every wave; once is enough, and the second comes without it)
    await d.until(() => left() === 0);
    // The head of the stair.
    ui.objective('Go down to the vault'); L.marker(...hx(0, -56.3));
    await d.until(() => live() === 0 && Math.hypot(P.pos.x - hx(0, -56.3)[0], P.pos.z - hx(0, -56.3)[1]) < 1.7);
    loose(); L.marker(null); ui.objective(''); G.boss = null; P.controlEnabled = false; ui.fade(1, 1.3); await d.wait(1.5);
  },
});

// Prologue: the climax nobody saw. The Glass Door dressing turns the end of the Narrows into
// the vault. It opens on the end of the fight with a few cards of footing (owner's note: don't
// spell the theme out): the Usurper is cornered and already beaten (TYPES.usurper), and all that
// is left is to put him behind the glass. No cards any more (the opening has none). No hints here: the forecourt and the halls teach the basics.
const PALE = '#cfeee8'; // the Glass Door's light, as a wash over the screen (ui.fade's colour)
// Two things are shown and neither is said (docs/story.md, The Usurper and the Glass Door; director's audit, Dec 2026): he can't
// be killed (the captain cuts him down, takes it for the end and walks away; the vault shakes and
// he gets up), and the seal takes the years he took in with him: whatever was his doing is taken out of the world, not run
// backwards (the blood is drawn into the glass, the captain is unmarked, the court above stands whole at the same hour).
const VAULT = -14.5, KICK_AT = 0.27; // VAULT: the captain can't back out of the vault (its wall is at the canyon mouth); KICK_AT: when the heel lands in CL.kick (anim.js)
stage('door', {
  checkpoint: true,
  async run(d) {
    ui.fade(1, 0); G.resetWorld({ player: [0, -17, PI], corin: null, gate: 'door' }); // behind a black screen: he has come down the stair from the halls
    const P = G.player; G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; G.freezeAI = true; G.maxAtk = 1;
    preloadMusic('blade', 'sealed');
    const U = G.spawn('usurper', 0.3, -23.2, { spare: true }); U.hp = U.maxHp * 0.75; // some of the fight is behind them
    // (Owner, Nov 2026.) He is not alone when the captain comes off the stair: the last of the many who tried is on her knees
    // before him, and he cuts her down. Then he turns to the one who is left. (She lies where she fell through the fight, and the sealing takes her with the rest.)
    const last = new Extra({ ...LOOKS.knight, weapon: undefined }, -1.0, -22.0, 0); last.face = last.angleTo(U); U.face = U.angleTo(last); last.play(C(0.1, [0, PZ.kneel]), 0.01);
    cam.shot([1.9, 0.9, -19.9], [-0.5, 1.2, -22.9]); // from the foot of the stair, low: the two of them against the Door
    await d.wait(0.5); ui.fade(0, 2.2); cam.shot([1.5, 1.0, -20.5], [-0.5, 1.25, -22.9], 4);
    playMusic('blade', { cross: 2.5, fade: 3 }); // the title theme fades out, then the fight's own music fades in
    await d.wait(1.5); last.play(C(0.6, [0.6, pose({ neck: [-0.35, 0, 0], spine: [0.2], chest: [0.05] }, PZ.kneel)]), 0.2); await d.wait(0.7); // she lifts her head to him
    { const m = U.type.moves[0]; U.play(m.clip, 0.2); SFX.tele(); await d.wait(m.wind); SFX.swing(0.5); await d.wait(0.1);
      const dir = new T.Vector3(last.pos.x - U.pos.x, 0, last.pos.z - U.pos.z).normalize(); SFX.big(); SFX.die(); last.flash = 1; blood(new T.Vector3(last.pos.x, 0.8, last.pos.z), dir, 2, true, U);
      last.lie(C(0.8, [0, PZ.kneel], [0.12, PZ.kneelHit, 'o'], [0.8, PZ.down, 'i'])); } // over onto her back, away from him, at the foot of the wall
    await d.wait(1.6); U.stop(0.5); cam.shot([1.6, 1.9, -18.4], [0.1, 1.7, -23.4], 3.4); await turnTo(d, U, 0, 1.2); // and he turns from it: bent over, breathing hard, the Door at his back
    await d.wait(2.0);
    G.cinematic = false; ui.cinematic(false); cam.behind(); P.controlEnabled = true; G.boss = U; U.cd = 2.0; ui.objective('Defeat the Usurper');
    let wall = VAULT; const keep = d.every(() => { if (P.pos.z > wall) P.pos.z = wall; if (U.pos.z > VAULT + 1) U.pos.z = VAULT + 1; });
    // No lessons here (owner, Nov 2026): lock, strike and the shield are taught in the forecourt and the halls, and one tutorial is enough.
    const beaten = () => U.hp <= 1;
    G.freezeAI = false;
    await d.until(beaten);

    // The false ending (owner, Nov 2026). He is beaten to his knees; the captain takes his time
    // over the last blow, because he thinks it is the last; he turns his back and walks away.
    // A few steps on, the vault shakes, and behind him the glass in the Usurper lights.
    // Nothing is said. Every wait on a position also has a time limit, so no shot can strand the scene.
    const hall = (x) => clamp(x, -2.25, 2.25), deep = (z) => clamp(z, -26.9, -11.9), flat = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
    const pick = (...cs) => { const c = cs.find((q) => Math.abs(q[0]) <= 2.3 && q[2] <= -11.9 && q[2] >= -26.9) || cs[cs.length - 1]; return [hall(c[0]), c[1], deep(c[2])]; }; // the first camera position that is inside the hall
    const side = (x, off) => (Math.abs(x + off) <= Math.abs(x - off) ? 1 : -1); // which way to step a camera off a line so it stays nearer the middle of the hall
    const go = async (x, z, sp, max) => { const w = (P.walk = { x, z, sp }), t0 = G.time; await d.until(() => P.walk !== w || Math.hypot(P.pos.x - x, P.pos.z - z) < 0.2 || G.time - t0 > max); if (P.walk === w) P.walk = null; };
    const turn = (c, to, dur) => { const f0 = c.face, df = wrap(to - f0); return d.tween(dur, (u) => { c.face = wrap(f0 + df * u * u * (3 - 2 * u)); }); };
    ui.objective(''); P.controlEnabled = false; P.lock = null; P.inv = 1e6; P.buf.a = ''; G.cinematic = true; ui.cinematic(true); ui.letterbox(true); G.freezeAI = true; G.slow = 0.8; G.shake = 0.15; wall = -12.2; stopMusic(2.5); // and the music stops with him
    U.open = false; U.vel.set(0, 0, 0); U.trailOn = false; U.yoff = 0; U.stagDur = 1e9; U.set('stagger'); U.hurtAmt = 0.3; U.play(CL.kneel, 0.25); // to his knees, the sword hand on the floor
    { const nx = (P.pos.x - U.pos.x) / (flat(P, U) || 1), nz = (P.pos.z - U.pos.z) / (flat(P, U) || 1); const sd = side(U.pos.x + nx * 3.2, -nz * 2.6), at = (f, l) => [U.pos.x + nx * f - nz * l, 1.3, U.pos.z + nz * f + nx * l];
      cam.shot(pick(at(3.2, 2.6 * sd), at(3.2, -2.6 * sd), at(4.6, 1.7 * sd), at(4.6, -1.7 * sd), at(5.4, 0)), [U.pos.x, 0.95, U.pos.z], 1.8); }
    { const t0 = G.time; await d.until(() => P.state === 'loco' || G.time - t0 > 0.9); } // let the swing that did it play out
    P.state = 'loco'; P.stop(0.2); P.charge = 0; P.vel.set(0, 0, 0);
    await d.wait(1.3);
    // He steps in beside the kneeling man, a little off his front, where a falling body won't land on him.
    let spot = null; for (const a of [0.95, -0.95, 1.5, -1.5]) { const x = U.pos.x + Math.sin(U.face + a) * 1.5, z = U.pos.z + Math.cos(U.face + a) * 1.5; if (Math.abs(x) < 2.2 && z > -26.6 && z < -12.6 && (!spot || Math.hypot(x - P.pos.x, z - P.pos.z) < Math.hypot(spot[0] - P.pos.x, spot[1] - P.pos.z))) spot = [x, z]; }
    if (!spot) spot = [hall(P.pos.x), deep(P.pos.z)];
    await go(spot[0], spot[1], 1.5, 3.5);
    await turn(P, P.angleTo(U), 0.45);
    await d.wait(0.8);
    // the blow, from low beside the Usurper, looking up at it
    { const ax = (P.pos.x - U.pos.x) / (flat(P, U) || 1), az = (P.pos.z - U.pos.z) / (flat(P, U) || 1), sd = side(U.pos.x - ax * 2.1, -az * 0.9);
      const at = (f, l) => [U.pos.x + ax * f - az * l, 0.55, U.pos.z + az * f + ax * l], c = pick(at(-2.1, 0.9 * sd), at(-2.1, -0.9 * sd), at(-0.6, 2.5 * sd), at(-0.6, -2.5 * sd), at(0.75, 3 * sd), at(0.75, -3 * sd), at(4.2, 1.0));
      cam.shot(c, [P.pos.x, 1.6, P.pos.z]); cam.shot([c[0] + (P.pos.x - c[0]) * 0.1, 0.5, c[2] + (P.pos.z - c[2]) * 0.1], [P.pos.x, 1.8, P.pos.z], 2.4); }
    P.state = 'cine'; P.play(CL.raise, 0.85); SFX.tele(); SFX.gather(1.0);
    await d.tween(1.0, (u) => { P.charge = u * 0.8; });
    SFX.top(); SFX.charged(); /* (owner, 2 Dec 2026: the recorded scrape of the full heavy blow belongs here too) */ 
    await d.wait(0.22); // a beat at the top, no more, and no gold on it (audit 13: gold is his strength coming back, and the held blade is the kick's)
    P.flashCol = [1, 0.15, 0.1]; P.cineTrail = true; P.play(CL.exec, 0.03); SFX.swing(0.45);
    { const t0 = G.time; await d.until(() => P.ct >= 0.1 || G.time - t0 > 0.5); }
    { const dir = new T.Vector3(U.pos.x - P.pos.x, 0, U.pos.z - P.pos.z).normalize(), at = new T.Vector3(U.pos.x, 0.95, U.pos.z);
      SFX.big(); SFX.boom(); G.hitstop = 0.24; G.shake = 0.35; G.slow = 1.5; U.flash = 1; P.charge = 0;
      FX.sparks.emit(at, 40, 8, 0xffe890, 0.4, { vx: dir.x * 3, vz: dir.z * 3, up: 1, boost: 1.8 }); FX.dust.emit(U.pos, 14, 2.4, 0x8a93a6, 0.7, { flat: 1, grav: -1 }); blood(at, dir, 3, true, P);
      const mid = [(P.pos.x + U.pos.x) / 2, (P.pos.z + U.pos.z) / 2], sd = side(mid[0], -dir.z * 3.3);
      const off = (l) => [mid[0] - dir.z * l, 1.05, mid[1] + dir.x * l], c = pick(off(3.3 * sd), off(-3.3 * sd), off(2.4 * sd), off(-2.4 * sd), [P.pos.x - dir.x * 2.8 - dir.z * 1.1, 1.5, P.pos.z - dir.z * 2.8 + dir.x * 1.1]);
      cam.shot(c, [mid[0], 0.85, mid[1]]); cam.shot([c[0] + (mid[0] - c[0]) * 0.1, 0.95, c[2] + (mid[1] - c[2]) * 0.1], [mid[0], 0.7, mid[1]], 3.5); }
    U.set('down'); U.st = -1e6; U.play(CL.fall, 0.04); G.boss = null; // he pitches forward and lies still
    d.tween(1.6, (u) => { U.eyeK = 1 - u; }).catch(() => {}); // and the light goes out of his eyes
    { const t0 = G.time; await d.until(() => P.ct >= 1.25 || G.time - t0 > 2); }
    P.cineTrail = false; P.calm = true; P.stop(1.0); // he straightens up over the body. It's done.
    await d.wait(2.4);
    // He walks away from the body to the Door, seen from the floor behind the body. (Owner, Dec 2026: the knight in the halls told
    // him to put the Usurper through the Door and shut it; he goes to do it, and it is shut fast. It opens only when the glass gets
    // him up again, which is why bringing him down before it the first time could not finish it.) He used to walk off toward the stair.
    const tz = Math.max(-25.2, Math.min(P.pos.z - 2.5, -24.6)); let tx = hall(P.pos.x * 0.5);
    if (U.pos.z < P.pos.z - 0.3 && Math.abs(U.pos.x - tx) < 1.4) { tx = hall(U.pos.x + (P.pos.x >= U.pos.x ? 1.5 : -1.5)); if (Math.abs(tx - U.pos.x) < 1.2) tx = hall(U.pos.x - Math.sign(tx - U.pos.x || 1) * 1.5); } // round the body, if it lies across his way
    // (Owner, Nov 2026: the camera often sat at the body's feet, looking up between its legs.) He fell forward, along the way he
    // faced: the camera goes down on the floor at his flank, never the feet end, on whichever side leaves the captain walking away beyond him.
    const bf = [Math.sin(U.face), Math.cos(U.face)], body = [U.pos.x + bf[0] * 0.9 * U.scale, U.pos.z + bf[1] * 0.9 * U.scale]; let floorCam = null, fs = -1e9;
    for (let k = 0; k < 24; k++) { const a = (k / 24) * PI * 2, x = hall(body[0] + Math.sin(a) * 2.5), z = deep(body[1] + Math.cos(a) * 2.5), dx = x - body[0], dz = z - body[1], l = Math.hypot(dx, dz); if (l < 1.5) continue;
      const along = (dx * bf[0] + dz * bf[1]) / l, sc = Math.min(dz / l, 0.5) - Math.max(0, -along - 0.3) * 3 - Math.max(0, along - 0.6) + l * 0.1 - (Math.hypot(x - tx, z - tz) < 2 ? 2 : 0); if (sc > fs) { fs = sc; floorCam = [x, 0.42, z]; } }
    if (!floorCam) floorCam = [hall(body[0] + 2), 0.42, deep(body[1])];
    const floorLook = [lerp(body[0], tx, 0.4), 0.95, lerp(body[1], tz, 0.4)];
    cam.shot(floorCam, floorLook); cam.shot([lerp(floorCam[0], body[0], 0.1), 0.4, lerp(floorCam[2], body[1], 0.1)], [lerp(body[0], tx, 0.5), 0.9, lerp(body[1], tz, 0.5)], 5);
    P.state = 'loco'; go(tx, tz, 1.3, 6).then(() => { if (P.calm && !P.walk) return turn(P, PI, 0.5); }).catch(() => {}); // (and if he gets there, he stands facing it)
    await d.wait(2.7); // a few steps
    // The vault shakes: a tremor more than a jolt (owner: keep the camera steadier). He stops and
    // looks about him, at the wall beside him and then up into the roof, in two closer shots.
    let quake = 0.07, lit = false; const dustAt = new T.Vector3(), rumble = d.every((dt) => {
      if (lit && Math.random() < dt * 30) FX.sparks.emit(dustAt.set(U.pos.x + rnd(-0.7, 0.7), 0.25, U.pos.z + rnd(-0.7, 0.7)), 1, 0.5, 0x9ff0e0, 1.0, { grav: -2.6, spread: 0.1, boost: 1.6 });
      G.shake = Math.max(G.shake, quake); G.level.flare = Math.max(G.level.flare, quake * 3);
      if (Math.random() < dt * 30) FX.dust.emit(dustAt.set(rnd(-2.6, 2.6), rnd(6.5, 9), rnd(P.pos.z - 7, P.pos.z + 3)), 2, 0.5, 0x9aa3b6, 1.8, { grav: 6, spread: 0.25 }); // grit off the roof
    });
    const look = (y, p, dur) => { const y0 = P.lookY, p0 = P.lookP; return d.tween(dur, (u) => { const e = u * u * (3 - 2 * u); P.lookY = y0 + (y - y0) * e; P.lookP = p0 + (p - p0) * e; }); };
    const fx = Math.sin(P.face), fz = Math.cos(P.face), rel = (f, r, y) => [P.pos.x + fx * f + fz * r, y, P.pos.z + fz * f - fx * r], head = [P.pos.x, 1.62, P.pos.z]; // rel: f metres ahead of him, r to his right
    SFX.boom(); const hush = SFX.quake(); P.walk = null; // he stops where he is; the rumble runs until the Usurper lands
    { const sd = side(P.pos.x + fx * 2.2, fz * 0.8), c = pick(rel(2.2, 0.8 * sd, 1.5), rel(2.2, -0.8 * sd, 1.5), rel(1.5, 0, 1.5)); cam.shot(c, head); cam.shot([c[0] + (head[0] - c[0]) * 0.12, 1.52, c[2] + (head[2] - c[2]) * 0.12], head, 2.2);
      await d.wait(0.45); await look(0.8 * sd, 0.06, 0.45); await d.wait(0.75); // from in front: his head comes round to the wall
      SFX.boom(); quake = 0.11;
      const c2 = pick(rel(1.0, -1.7 * sd, 0.75), rel(1.0, 1.7 * sd, 0.75), rel(1.9, 0, 0.75)), up = [P.pos.x, 2.2, P.pos.z]; cam.shot(c2, up); cam.shot([c2[0], 0.7, c2[2]], [P.pos.x, 2.5, P.pos.z], 2.4);
      await look(-0.55 * sd, -0.5, 0.6); await d.wait(1.0); } // from low at his other side: up at the roof, grit coming down past him
    // The Door answers (owner, 2 Dec 2026: it wasn't clear why it opened, coming after he was already up). Now it is the Door
    // that gets him up, and is seen to: the seal strains and breaks in front of the captain, the leaves draw apart, and a
    // shaft of its light goes down the hall to the body. The glass in him lights where it touches; it hauls him up by it.
    // So what has to be done with him is plain: back through there. No swoosh or chime on any of it (owner): the vault's
    // rumble carries it, with a dull blow as the seal goes.
    const SEAL = new T.Vector3(0, 3.3, -27.55), chest = (v) => v.set(U.pos.x, U.pos.y + U.yoff + 1.15 * U.scale, U.pos.z);
    const doorFrom = (x) => new T.Vector3(clamp(x, -1.5, 1.5), 3.3, -27.9); // where in the doorway a shaft starts: on the body's side of the captain, and high, so it goes by him, not through him
    look(0, 0, 0.5).catch(() => {}); turn(P, PI, 0.6).catch(() => {});
    { const sd = side(P.pos.x, 1.2), cz = deep(Math.min(P.pos.z + 3.4, -19.5)); cam.shot([hall(P.pos.x + 1.2 * sd), 1.95, cz], [0, 2.9, -27.5]); cam.shot([hall(P.pos.x + 1.0 * sd), 2.0, cz - 0.7], [0, 3.2, -27.5], 3.4); }
    quake = 0.13; await d.tween(0.9, (u) => { G.level.flare = Math.max(G.level.flare, 0.25 + u * 0.5); if (Math.random() < 0.3 + u * 0.6) FX.sparks.emit(SEAL, 1, 1.5 + u * 2, 0xbff5ea, 0.5, { boost: 2 }); }); // the seal strains
    SFX.boom(); G.shake = 0.3; G.level.flare = 1; P.calm = false; FX.sparks.emit(SEAL, 60, 5, 0xbff5ea, 0.9, { boost: 2 }); FX.grit.emit(SEAL, 30, 4, 0x9a8a58, 1.2); // and goes: the chains fall away
    d.tween(1.5, (u) => G.level.sealBreak(u * 1.5)).catch(() => {});
    await d.wait(0.25);
    await d.tween(1.7, (u) => { G.level.doorOpen(u); if (Math.random() < 0.6) FX.sparks.emit(new T.Vector3(rnd(-1.8, 1.8), rnd(0.3, 6), -27.5), 1, 0.5, 0x9ff0e0, 1.2, { grav: -0.5, vz: 1.5, spread: 0.3, boost: 2 }); });
    await d.wait(0.35);
    // From the floor behind the body again: the light comes down the hall past him and finds it.
    const bx = body[0] + (body[0] - P.pos.x >= 0 ? 1.1 : -1.1), ray = beam(doorFrom(bx), new T.Vector3(body[0], 0.3, body[1])), tip = new T.Vector3();
    cam.shot(floorCam, [floorLook[0], 0.8, floorLook[2]]); cam.shot([floorCam[0], 0.46, floorCam[2] + 0.3], floorLook, 3);
    await d.tween(0.4, (u) => { ray.u = u * u; });
    SFX.top(); lit = true; U.flash = 1; G.shake = Math.max(G.shake, 0.2); shock(U.pos, 2.6, 0x9ff0e0); FX.sparks.emit(new T.Vector3(U.pos.x, 0.4, U.pos.z), 50, 3, 0x9ff0e0, 1.3, { grav: -2, spread: 0.6, boost: 2 });
    d.tween(1.2, (u) => { U.eyeK = u * 2.4; }).catch(() => {});
    await d.wait(1.3);
    // He turns. Over his shoulder: the Usurper is hauled up off the floor on the light, hangs, and drops onto his feet.
    { const ax = (U.pos.x - P.pos.x) / (flat(P, U) || 1), az = (U.pos.z - P.pos.z) / (flat(P, U) || 1), sd = side(P.pos.x - ax * 2.1, -az * 0.9);
      const cx = hall(P.pos.x - ax * 2.1 - az * 0.9 * sd), cz = deep(P.pos.z - az * 2.1 + ax * 0.9 * sd); cam.shot([cx, 1.7, cz], [U.pos.x, 0.7, U.pos.z]); cam.shot([cx + ax * 0.5, 1.65, cz + az * 0.5], [U.pos.x, 1.7, U.pos.z], 3.2); }
    turn(P, P.angleTo(U), 0.8).catch(() => {});
    U.face = U.angleTo(P); U.play(CL.rise, 0.3); const t0y = ray.to.y;
    await d.tween(2.4, (u) => { U.yoff = 0.34 * U.scale * Math.sin(Math.min(1, u / 0.85) * PI / 2); U.hp = Math.max(U.hp, U.maxHp * 0.6 * u); const e = Math.min(1, u / 0.6); chest(tip); ray.to.set(lerp(body[0], tip.x, e), lerp(t0y, tip.y, e), lerp(body[1], tip.z, e)); // the shaft comes up with him, to his breast
      if (Math.random() < 0.5) FX.sparks.emit(new T.Vector3(U.pos.x + rnd(-0.9, 0.9), 0.1, U.pos.z + rnd(-0.9, 0.9)), 1, 0.6, 0x9ff0e0, 0.9, { grav: -3.5, spread: 0.1 }); });
    ray.end(0.5); await d.tween(0.2, (u) => { U.yoff = 0.34 * U.scale * (1 - u * u); }); // it lets him go, and he drops
    U.yoff = 0; quake = 0; G.shake = 0.3; SFX.boom(); hush(1.2); playMusic('blade', { fade: 0.4, cross: 0.2 }); shock(U.pos, 3.4, 0x9ff0e0); FX.dust.emit(U.pos, 16, 2.6, 0x8a93a6, 0.7, { flat: 1, grav: -1 }); G.level.flare = 0.7; // he lands
    await d.wait(0.75); rumble();
    U.stop(0.3); U.set('circle'); U.hurtAmt = 0.55; U.eyeK = 1.5; U.phase2 = true; U.cd = 1.3; U.hp = Math.max(U.hp, U.maxHp * 0.6); // up again, straighter, and angrier
    P.face = P.angleTo(U); wall = Math.max(VAULT, P.pos.z + 0.05);
    G.cinematic = false; ui.cinematic(false); ui.letterbox(false); cam.behind(); P.controlEnabled = true; P.inv = 0; G.freezeAI = false; G.boss = U;
    // Round two (owner, Nov 2026): he gets up as often as he is cut down. The knight said what holds him:
    // it ends only if he is brought down on the ward before the Door. Anywhere else the glass has him up
    // again, in play, with less left in him. A thought says so, the objective names the Door and the ward pulses.
    // (Dec 2026) Now that it is open he keeps away from it: while he is not being pressed (no blow of the captain's reaching him for
    // 1.2 s) he steps back out of the ward, the deeper in the quicker, so he has to be driven onto it, not just fought where he stands.
    let hitT = -9; const offHit = G.on((k, e) => { if (k === 'landed' && e.enemy === U) hitT = G.time; });
    const shy = d.every((dt) => { if (G.freezeAI || (U.state !== 'circle' && U.state !== 'chase') || G.time - hitT < 1.2) return; const k = clamp((-19.6 - U.pos.z) / 2.2, 0, 1); if (k > 0) U.vel.z += dt * 6.6 * k; }); // (into his velocity, which his own footwork damps at 6 a second: about 1.1 m/s at the deepest, and he steps it, where moving him outright slid him)
    ui.objective('Drive him through the Door'); let bt = 1.5; const beat = d.every((dt) => { if ((bt -= dt) <= 0) { bt = 2.6; shock(new T.Vector3(0, 0, -24), 2.0, 0x9ff0e0); } }); // a ring runs out over the ward every few seconds (the waypoint beam would hide him and the Door)
    for (let ups = 0; ; ups++) {
      await d.until(() => U.hp <= 1); if (U.pos.z < -20.8) break;
      U.open = false; U.vel.set(0, 0, 0); U.trailOn = false; U.yoff = 0; U.set('down'); U.st = -1e6; U.hurtAmt = 0.3; U.play(CL.kneel, 0.25); G.slow = Math.max(G.slow, 0.5); // to his knees again
      await d.wait(1.4); // (the thought "Not here. Into the Door." is gone: the shaft of light finding him is the instruction)
      const again = beam(doorFrom(U.pos.x), chest(new T.Vector3())); await d.tween(0.3, (u) => { again.u = u * u; }); d.wait(1.1).then(() => again.end(0.5)).catch(() => again.end(0.1)); // the Door's light finds him again, wherever he is
      SFX.top(); U.flash = 1; G.shake = Math.max(G.shake, 0.15); G.level.flare = Math.max(G.level.flare, 0.5); shock(U.pos, 2.6, 0x9ff0e0); FX.sparks.emit(new T.Vector3(U.pos.x, 0.4, U.pos.z), 36, 3, 0x9ff0e0, 1.1, { grav: -2, spread: 0.6, boost: 2 });
      U.stop(0.9); await d.tween(1.0, (u) => { U.hp = Math.max(U.hp, U.maxHp * 0.35 * u); }); // and the glass has him up
      U.set('circle'); U.hurtAmt = 0.55; U.cd = 0.8;
    }
    // the sealing
    keep(); beat(); shy(); offHit(); ui.objective(''); ui.thought(''); P.controlEnabled = false; P.lock = null; P.inv = 1e6; G.freezeAI = true; G.cinematic = true; ui.cinematic(true); ui.letterbox(true);
    // (Owner, 3 Dec 2026: a kick into the Door, "something sick".) The last blow sends him reeling back onto the ward. He draws
    // himself up, the glass sword high, for one more blow, and the captain puts a running kick into his breastplate before it can
    // fall: he folds over the heel and goes back through the open Door in the air, and its light catches him and takes him in.
    // (He used to be drawn in off his heels by the light, with the captain standing by.) Three shots: close on him reeling (the
    // captain is put on his mark meanwhile, off camera, since the fight can end anywhere on the ward), the kick in profile (from
    // behind the captain on a phone held upright, which can't fit the two side by side), and from the floor behind the captain
    // as the Usurper goes into the light. The music stops on the blow; the sealing's comes in once the Door has him.
    U.stagDur = 99; U.open = false; U.set('stagger'); U.play(CL.stun, 0.08); U.vel.set(0, 0, 0); U.trailOn = false; U.yoff = 0; G.slow = 0.6; G.shake = 0.25;
    const door = new T.Vector3(clamp(U.pos.x, -1.3, 1.3), 0, -28.05); // where he goes in (the doorway's opening is about ±1.9, less his breadth)
    const nx = 0, nz = 1; // the kick goes straight down the hall at the Door, wherever on the ward he is: beaten in a corner, he is kicked at the Door and its light draws him across into the doorway (aimed at the doorway itself, the run-up and the cameras went out through the walls)
    const back = clamp(U.pos.z + 26.3, 0, 0.4), U1 = [U.pos.x - nx * back, U.pos.z - nz * back]; // he reels a step back toward it (never into the doorway)
    const along = (f, l, y) => [U1[0] + nx * f - nz * l, y, U1[1] + nz * f + nx * l]; // f metres out from him, away from the Door; l to one side
    const S = [clamp(U1[0] + nx * 2.4, -2.05, 2.05), U1[1] + nz * 2.4], K = [clamp(U1[0] + nx * 1.25, -2.1, 2.1), U1[1] + nz * 1.25]; // the captain's mark, and where he stands as the heel lands
    // Cameras here are taken from candidates in order: the first inside the hall with nothing close in front of it (the knight he cut
    // down as the captain came in lies where she fell, and filled a shot taken down on the floor beside her), else the first inside.
    const inside = (c) => Math.abs(c[0]) <= 2.3 && c[2] <= -11.9 && c[2] >= -26.9, best = (look, ...cs) => cs.find((c) => inside(c) && clearOf(c, look)) || cs.find(inside) || pick(...cs);
    const clearOf = (c, look) => { const vx = look[0] - c[0], vz = look[2] - c[2], lx = last.pos.x - c[0], lz = last.pos.z - c[2]; return (vx * lx + vz * lz) < 0 || Math.hypot(lx, lz) > 2.6; };
    { const sd = side(U1[0] + nx * 1.5, -nz * 1.15), head = [U1[0], 1.55, U1[1]], c = best(head, along(1.5, 1.15 * sd, 0.7), along(1.5, -1.15 * sd, 0.7), along(1.9, 0.7 * sd, 0.75));
      cam.shot(c, head); cam.shot([lerp(c[0], head[0], 0.15), 0.72, lerp(c[2], head[2], 0.15)], [U1[0], 1.8, U1[1]], 1.4); } // close and low on him, looking up
    P.state = 'cine'; P.walk = null; P.calm = false; P.charge = 0; P.cineTrail = false; P.lookY = P.lookP = 0; P.place(S[0], S[1], Math.atan2(U1[0] - S[0], U1[1] - S[1])); P.play(C(0.1, [0, PZ.guard]), 0.01);
    { const ux = U.pos.x, uz = U.pos.z; d.tween(0.45, (u) => { const e = 1 - (1 - u) * (1 - u); U.pos.x = lerp(ux, U1[0], e); U.pos.z = lerp(uz, U1[1], e); }).catch(() => {}); }
    await d.wait(0.3); turn(U, Math.atan2(S[0] - U1[0], S[1] - U1[1]), 0.35).catch(() => {});
    await d.wait(0.15);
    U.hurtAmt = 0; U.play(CL.ulast, 0.3); SFX.tele(); d.tween(0.55, (u) => { U.eyeK = 1.5 + u * 1.3; }).catch(() => {}); // he straightens out of his stoop as the sword goes up
    d.wait(0.35).then(() => { U.root.updateMatrixWorld(true); FX.sparks.emit(U.rig.wTip.getWorldPosition(new T.Vector3()), 12, 2, 0x9ff0e0, 0.5, { grav: 0, boost: 2 }); }, () => {});
    await d.wait(0.3);
    // The kick, in profile: the camera as far out to the side as the hall allows. A phone held upright sees about 35° across, too
    // little for the two side by side in a hall this narrow (and from behind, his back hid the kick): there it looks back up the
    // hall from beside the Usurper, with the captain coming in at it, or, with no floor between the Usurper and the Door, from far
    // back and to one side, high enough to see past the captain.
    const portrait = innerWidth < innerHeight;
    { let c, look;
      if (portrait) { const sd = side(U1[0], -1.35), f = [along(-1.3, 1.35 * sd, 1.0), along(-1.3, -1.35 * sd, 1.0)].find(inside); // (from the Door's side; or, with no floor there, from high up behind, which sees the Usurper over the captain's head)
        if (f) { c = f; look = along(1.5, 0, 1.15); } else { look = along(0.9, 0, 0.9); const s2 = side(U1[0], -1.0); c = best(look, along(6.0, 1.0 * s2, 3.0), along(6.0, -1.0 * s2, 3.0)); } }
      else { let b = null; for (const sd of [1, -1]) { const l = Math.min(2.7, 2.25 + sd * U1[0]); if (!b || l > b.l) b = { sd, l }; } // (as far to the side as the walls let it: along() puts l to the west)
        look = along(1.0, 0, 1.05); c = best(look, along(1.2, b.l * b.sd, 0.95), along(1.2, -b.l * b.sd, 0.95)); }
      cam.shot(c, look); cam.shot([lerp(c[0], look[0], 0.08), c[1], lerp(c[2], look[2], 0.08)], look, 1.2); }
    await d.wait(0.12); // he sets himself
    P.noLayer = true; P.play(CL.kick, 0.1); SFX.tele();
    await d.tween(KICK_AT, (u) => { const e = u * u * (3 - 2 * u); P.pos.x = lerp(S[0], K[0], e); P.pos.z = lerp(S[1], K[1], e); P.yoff = Math.sin(PI * Math.min(1, u / 0.8)) * 0.07; }); // a skip in, off the front foot
    P.yoff = 0;
    // the heel lands
    { const hitAt = new T.Vector3(lerp(U.pos.x, P.pos.x, 0.3), 1.0, lerp(U.pos.z, P.pos.z, 0.3));
      SFX.kick(); SFX.boom(); stopMusic(0.25); G.hitstop = 0.2; G.shake = 0.45; G.slow = 1.9; U.flashCol = [0.6, 1, 0.92]; U.flash = 0.18; U.hurtW = 0; U.hurtAmt = 0; U.eyeK = 3; U.unbound = true; U.play(CL.kicked, 0.03);
      G.level.flare = Math.max(G.level.flare, 0.75); shock(new T.Vector3(U.pos.x, 0, U.pos.z), 3.2, 0xffe2a0); FX.dust.emit(U.pos, 18, 2.8, 0x8a93a6, 0.7, { flat: 1, grav: -1 });
      FX.sparks.emit(hitAt, 36, 6, 0xffe890, 0.4, { vx: -nx * 4, vz: -nz * 4, up: 1, boost: 1.8 }); FX.sparks.emit(hitAt, 30, 3, 0x9ff0e0, 1.0, { vx: -nx * 2.5, vz: -nz * 2.5, grav: -1, spread: 0.4, boost: 2 }); } // steel off the plate, and glass off him
    await d.wait(0.45); // (the freeze, and a breath of the slow motion, still in profile: the stage's waits and tweens run in real time)
    // From the floor behind the captain and off his kicking side, his leg still out: the Usurper goes back through the doorway, and the light reaches out and takes him.
    // (Upright, the captain is kept to the edge of the shot, his heel coming in from it, and the shot is the Usurper going.)
    let low; { const look = portrait ? [lerp(U1[0], door.x, 0.5), 1.25, lerp(U1[1], door.z, 0.5)] : [lerp(K[0], door.x, 0.45), 1.15, lerp(K[1], door.z, 0.45)];
      const cs = portrait ? [along(3.0, -1.6, 0.55), along(3.0, 1.6, 0.55), along(3.0, -1.0, 0.55), along(3.0, 1.0, 0.55), along(5.0, -0.9, 2.6), along(5.0, 0.9, 2.6)] : [along(3.4, -2.0, 0.6), along(3.4, 2.0, 0.6), along(3.4, -1.2, 0.6), along(3.4, 1.2, 0.6), along(5.0, -1.0, 2.5), along(5.0, 1.0, 2.5)]; // (l < 0 is his right, the leg he kicks with; well off the line, or his body hides the leg; last, from high up behind)
      low = best(look, ...cs);
      cam.shot(low, look); cam.shot([lerp(low[0], look[0], 0.12), 0.62, lerp(low[2], look[2], 0.12)], look, 2.4); }
    d.until(() => P.ct >= 1.4).then(() => { P.stop(0.9); P.state = 'loco'; P.noLayer = false; P.calm = true; }, () => {}); // and he comes down off it and stands
    const fx0 = U.pos.x, fz0 = U.pos.z, hold = new T.Vector3(), pull = beam(new T.Vector3(door.x * 0.5, 2.6, -28.3), chest(hold)); // the Door's light reaches out for him
    const slowly = (dur, fn) => { const t0 = G.time; return d.until(() => { const u = Math.min(1, (G.time - t0) / dur); fn(u); return u >= 1; }); }; // a tween in game time, so the slow motion slows it
    await slowly(0.7 + Math.hypot(door.x - fx0, door.z - fz0) * 0.07, (u) => {
      U.pos.x = lerp(fx0, door.x, u); U.pos.z = lerp(fz0, door.z, u); U.yoff = 0.45 * U.scale * Math.sin(Math.min(1, u / 0.4) * PI / 2);
      pull.u = clamp((u - 0.1) / 0.3, 0, 1) ** 2; chest(pull.to); G.level.flare = Math.max(G.level.flare, 0.45 + 0.45 * u);
      if (Math.random() < 0.7) FX.sparks.emit(hold.set(U.pos.x + rnd(-0.4, 0.4), U.pos.y + U.yoff + rnd(0.3, 1.8), U.pos.z), 1, 0.5, 0x9ff0e0, 0.8, { grav: 0, vz: -4, spread: 0.2, boost: 2 }); });
    const at = new T.Vector3(door.x, 2.6, -27.6);
    SFX.boom(); G.shake = 0.4; G.level.flare = 1; shock(new T.Vector3(door.x, 0, -26.4), 4.5, 0x9ff0e0);
    FX.sparks.emit(at, 140, 8, 0x9ff0e0, 1.4, { grav: -1, spread: 1.2, boost: 2 });
    // His sword stays out (owner, 4 Dec 2026; docs/story.md, The books): the Door takes only what was his, and the sword never
    // was. He goes into the light with it still raised, so it is left jutting out of the doorway, the hilt in the light and the
    // blade out over the ward. The leaves shut on the blade and it breaks: the hilt goes in with him, and the pieces are thrown
    // out and away up the hall, out into the world, where they will be found.
    U.root.updateMatrixWorld(true); const sw = U.rig.wTip.parent, tipJ = U.rig.wTip; FX.glass.attach(sw); // (the joint the whole sword hangs from, out of his hand and into the world)
    U.gone = true; G.boss = null; U.setVisible(false); U.yoff = 0; pull.end(0.25);
    playMusic('sealed', { loop: false, cross: 0, fade: 1.5 }); // it opens very quietly and builds through the sealing and the cards that follow
    // It is shot from the ward, from the side of the hall the captain isn't on, and it lies across the doorway away from the
    // camera, so it is seen side on (straight out at the camera it was a line lost in the light), the far leaf shutting on it.
    const sideX = P.pos.x > 0 ? -1.9 : 1.9, cam1 = best([0, 2.45, -27.5], [sideX * 0.8, 2.15, -24.9], [-sideX * 0.8, 2.15, -24.9]), sd0 = cam1[0] > 0 ? -1 : 1;
    const sp0 = sw.position.clone(), sq0 = sw.quaternion.clone(), ss0 = sw.scale.clone(), bd = new T.Vector3(sd0 * 0.8, 0.35, 0.5).normalize(), hiltAt = new T.Vector3(-sd0 * 0.25, 2.1, -28.05);
    const hiltQ = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), bd), cross = Math.abs(hiltAt.x + bd.x * (-27.7 - hiltAt.z) / bd.z); // (the hilt in the light; where the blade crosses the Door)
    const bMat = U.rig.bladeMat, bCol0 = bMat.color.clone(), bLit = new T.Color(0.55, 1.5, 1.35); // (and its glass lit from within, against the light behind it)
    let heldT = 0; const held = d.every((dt) => { heldT += dt; const e = Math.min(1, heldT / 0.5), k = e * e * (3 - 2 * e);
      sw.position.lerpVectors(sp0, hiltAt, k); sw.quaternion.slerpQuaternions(sq0, hiltQ, k); sw.scale.copy(ss0).multiplyScalar(1 + 0.3 * k); sw.position.x += Math.sin(heldT * 53) * 0.006 * k; sw.position.y += Math.sin(heldT * 41) * 0.006 * k; bMat.color.lerpColors(bCol0, bLit, k); }); // and it shivers there
    const snap = () => { held(); sw.updateMatrixWorld(true); const tip = tipJ.getWorldPosition(new T.Vector3()), hilt = sw.getWorldPosition(new T.Vector3()), dir = tip.clone().sub(hilt).normalize();
      const b = hilt.clone().addScaledVector(dir, (-27.7 - hilt.z) / Math.max(0.2, dir.z)); FX.glass.remove(sw); // where the blade crosses the Door; the rest is behind the shut leaves
      breakGlass(b, dir, b.distanceTo(tip), { n: 14, nAway: 6, scale: 1.6, kick: new T.Vector3(0, 0.8, 3.0), away: new T.Vector3(0, 0.12, 1) }); FX.sparks.emit(b, 30, 1.2, 0xffffff, 0.25, { grav: 0, boost: 3 }); // (a white flash where it goes)
      FX.sparks.emit(b, 60, 4.5, 0x9ff0e0, 0.7, { vz: 2, boost: 2.2 }); FX.grit.emit(b, 40, 3, 0xc8fff2, 1.0, { vz: 1.5, up: 1 });
      SFX.shatter(); G.hitstop = Math.max(G.hitstop, 0.08); G.shake = Math.max(G.shake, 0.3); G.level.flare = 1; };
    await d.wait(0.4);
    { const look = [sd0 * 0.45, 2.4, -27.5]; cam.shot(cam1, look); cam.shot([cam1[0] * 0.92, 2.1, cam1[2] - 0.3], look, 1.8); } // closer, on the blade in the doorway
    await d.wait(0.35); // and it shuts on him: the leaves slide back together on the blade, and the seal is whole again
    let broke = false; await d.tween(1.0, (u) => { G.level.doorOpen(1 - u * u); const e = G.level.doorU, w = 1.95 * e * e * (3 - 2 * e); if (!broke && w < cross + 0.05) { broke = true; snap(); } });
    G.level.doorOpen(0); if (!broke) snap();
    SFX.boom(); G.shake = 0.3; G.level.flare = 1; FX.sparks.emit(SEAL, 50, 3, 0xbff5ea, 0.7, { boost: 2 });
    await d.wait(0.8); // (the pieces go by, up the hall)
    cam.shot([low[0], 1.35, low[2] - 0.3], [0, 3.1, -27.8], 4); // up a little from the floor, over him, to the shut Door (a fixed spot here could be where he stands)
    // What the seal costs: everything of his goes in with him. It is not run backwards (owner, 30 Nov 2026: it must not read
    // as time rewinding): motes stream into the glass, the blood is drawn off the floor into it and the stains fade where
    // they lie, and the captain's wounds, which were his doing, go too, so he is left clean and unhurt.
    let rt = 0; const hp0 = P.hp, spots = FX.stains.spots(), from = new T.Vector3(); FX.stains.take(1.6); const rev = d.every((dt) => {
      rt += dt; P.hp = lerp(hp0, 100, Math.min(1, rt / 1.6)); P.wet = Math.max(0, P.wet - dt);
      FX.sparks.emit(new T.Vector3(rnd(-2.6, 2.6), rnd(0.2, 4), rnd(-25, -17)), 2, 0.4, 0x9ff0e0, 0.9, { grav: 0, vz: -7, spread: 0.1 });
      if (opts.blood && rt < 1.5 && spots.length) for (let i = 0; i < 3; i++) { const s = spots[(Math.random() * spots.length) | 0]; from.set(s.x + rnd(-0.15, 0.15), 0.08, s.z + rnd(-0.15, 0.15));
        FX.blood.emit(from, 1, 0.15, 0x5e0a0e, 1.0, { grav: -0.8, vz: -6.5, spread: 0.05 }); FX.sparks.emit(from, 1, 0.2, 0x9ff0e0, 1.1, { grav: -0.6, vz: -6.5, spread: 0.05 }); } // off the floor and away into the glass, not back up into the wounds
    });
    await d.wait(1.7); clearBlood();
    FX.sparks.emit(new T.Vector3(last.pos.x, 0.4, last.pos.z), 70, 1.2, 0x9ff0e0, 1.5, { grav: -1.2, vz: -3, spread: 0.7, boost: 1.8 }); last.setVisible(false); // and the one he cut down as the captain came in goes with the rest: motes, into the glass
    await d.wait(0.5); rev(); P.hp = 100; P.wet = 0;
    // (Director's audit, Dec 2026, item 1: the twist used to be explained before it was shown.) He no longer says what the seal
    // takes. One line from behind the glass that explains nothing, and then a hard cut, no wash, to the court above: whole, at the
    // same evening hour, people about their day. Nothing lifts off it and nothing is said: the player is to walk up into it knowing
    // no more than he does. What the seal does is said once, much later, by the voice in the sergeant (the tracks north).
    // Against the quiet, a few bright things come out of the doors and away over the walls: the pieces of his sword, off across
    // the land (owner, 4 Dec 2026). Nobody says so; they are what the end of the tracks north finds.
    { const free = Math.hypot(P.pos.x - 0.3, P.pos.z + 22.2) > 1.6, sd = side(P.pos.x, 0.9); cam.shot(free ? [0.3, 1.5, -22.2] : [hall(P.pos.x + 0.9 * sd), 1.55, P.pos.z + 1.3], [0, 2.9, -27.8], 9); } // (over his shoulder, if he stands where the camera would)
    // (Owner, 5 Dec 2026.) Nothing is said from behind the glass ("...You'll see." alone only confused), and nobody is seen behind
    // it: the shape with the lit eyes is kept for the end of the tracks north, so the monster isn't shown the moment he is shut in.
    // And the hard cut to a clean court is gone, because it showed no magic: as before the audit, the court is first seen as the
    // war left it, the war lifts off it in motes that go in at the doors, the smoke drains from the same evening sky, and under a
    // wash of the glass's light it stands whole. A few bright pieces of his sword come out of the doors and away over the walls.
    await d.wait(2.4); ui.fade(1, 1.4, PALE); await d.wait(1.5);
    G.resetWorld({ site: 'fore', sky: ['ember', 'evening'], player: [FORE.x, FORE.z - 15.6, 0], corin: null }); P.setVisible(false); P.controlEnabled = false; G.cinematic = true; ui.cinematic(true); ui.letterbox(true);
    cam.shot(fx3(2.2, 5.4, 12.2), fx3(-0.4, 4.6, -13)); cam.shot(fx3(1.2, 4.6, 7.4), fx3(-0.2, 4.2, -13), 13); ui.fade(0, 1.6, PALE);
    const mote = new T.Vector3(), lift = d.every((dt) => { for (let i = 0; i < 7; i++) if (Math.random() < dt * 60) FX.sparks.emit(mote.set(FORE.x + rnd(-10, 10), rnd(0.1, 1.4), FORE.z + rnd(-12, 13)), 1, 0.4, 0x9ff0e0, 1.9, { grav: -1.6, vz: -5.5, spread: 0.1, boost: 2.6 }); });
    await d.wait(1.8); shock(new T.Vector3(FORE.x, 0, FORE.z - 11.5), 5, 0x9ff0e0);
    [[-0.9, 0.45, 0.3], [0.85, 0.5, 0.25], [-0.3, 0.55, 0.8], [0.45, 0.4, 0.8], [0.1, 0.7, 0.6]].forEach(([x, y, z], i) => d.wait(0.15 + i * 0.22).then(() =>
      glassPiece(new T.Vector3(FORE.x + rnd(-0.8, 0.8), rnd(2.5, 4), FORE.z - 12.2), new T.Vector3(0, 2, 2), { away: new T.Vector3(x, y, z), hang: 0, size: 0.15, speed: 22, life: 2.6 }), () => {}));
    const sky = d.tween(7, (u) => G.level.setDawn(u * u * (3 - 2 * u)));
    await d.wait(2.9); ui.fade(1, 0.5, PALE); await d.wait(0.55);
    G.level.setAfter(true); lift(); SFX.amb(null, 0, 1.5); ui.fade(0, 1.6, PALE);
    // somebody crossing before the doors, and one of the watch standing easy by them. Extras walk straight lines and don't
    // avoid obstacles, so the clerk's line runs between the cypress tubs (x ±3.5, z -9) and the braziers by the doors
    // (x ±2.9, z -12.3), along the runner's foot (owner, 1 Dec 2026: he used to walk through the tubs); the soldier stands clear of it.
    new Extra(LOOKS.scribe, FORE.x + 6.2, FORE.z - 10.7, -PI / 2).go(FORE.x - 6.6, FORE.z - 10.7, 1.4); new Extra(LOOKS.line, FORE.x - 1.9, FORE.z - 12.1, 0.5);
    await sky; await d.wait(3.2);
    ui.fade(1, 1.8); await d.wait(1.5); stopMusic(3.5); await d.wait(0.5); ui.letterbox(false); P.setVisible(true); // (owner, 8 Dec 2026: the music winds down half a second sooner than at the cut to the halls; the halls' own call then does nothing)
  },
});

// Back up through the halls (owner, Nov 2026: "we walk back out the hallway and everything is
// different"). The seal has taken the Usurper's years with it, so none of it happened: no dead,
// no glass, no blood, no torches, the Door's light gone, and daylight coming down the stair he
// came in by. He says nothing. He walks out; the camera looks once at the column where the knight died.
// Then the doors, and the same court he fought across (owner, Nov 2026): whole, in daylight, the gate
// open, the watch standing easy at it and people about their day. He crosses it and goes out by the gate.
stage('ascent', {
  async run(d) {
    ui.fade(1, 0); G.resetWorld({ site: 'halls', after: true, player: [...hx(0, -52.6), 0], corin: null, quiet: true }); stopMusic(3.5); // (audit item 12: no music on the walk back up; the halls' own air, and then the court's birds. "Beneath the Sealed Glass" ends with the cut from the vault)
    preloadMusic('well'); // the yard's theme, for the road cards
    const P = G.player; G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.calm = true;
    const motes = d.every((dt) => { if (Math.random() < dt * 14) FX.dust.emit(new T.Vector3(P.pos.x + rnd(-3, 3), rnd(0.4, 4.5), P.pos.z + rnd(-2, 12)), 1, 0.12, 0xd8c8a8, 3.2, { grav: 0.05, spread: 0.3 }); }); // dust hanging in the light
    cam.shot(hx3(0.9, 1.5, -49.6), hx3(0, 1.4, -57)); cam.shot(hx3(1.4, 1.7, -48.2), hx3(-0.3, 2.2, -36), 6.5); ui.fade(0, 3); // from the dark stair where the light was, round to the empty halls
    await d.wait(1.6); P.face = 0; await d.wait(4.4);
    G.cinematic = false; ui.cinematic(false); cam.behind(); P.controlEnabled = true;
    // (Audit item 8: no thoughts on the walk back up. The empty rotunda says the first; for the second, his head turns to the
    // column where she sat as he comes by it, and stays on it until he is well past.)
    { const [kx, kz] = hx(-2.95, -25.2); let ly = 0; const seat = d.every((dt) => { const dd = Math.hypot(kx - P.pos.x, kz - P.pos.z), want = dd < 6.5 && P.controlEnabled ? clamp(wrap(Math.atan2(kx - P.pos.x, kz - P.pos.z) - P.face), -1.15, 1.15) : 0; ly += (want - ly) * Math.min(1, dt * 3.5); P.lookY = ly; P.lookP = Math.abs(ly) * 0.22; });
      await d.until(() => P.pos.z > HALLS.z - 1.4); seat(); P.lookY = 0; P.lookP = 0; }
    P.controlEnabled = false; ui.fade(1, 2.2); await d.wait(2.4); motes();
    G.resetWorld({ site: 'fore', after: true, sky: 'evening', player: [...fx(0, -15.4), 0], corin: null, quiet: true });
    SFX.amb('birds', 0.4, 5); // (owner, 2 Dec 2026) birds in the restored court: a recording. (No music under them now: audit item 12)
    G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.calm = true;
    // (Owner, Nov 2026.) He can walk up to them. Nobody looks at him until he does; then they turn to him and go back to
    // their day. Second pass (owner, 17 Nov 2026): not "sir". Nobody knows his badge (the order was born in the taken
    // years), so he is a stranger in odd armour, and they are puzzled by him, casually, the way anyone would be. He asks
    // a few short, stunned things and gets blank looks back. Drafts. His lines are labelled with what he is to them,
    // a stranger (owner, 17 Nov 2026: an empty label read as the last speaker going on); later he is the yard hand.
    const HIM = 'Stranger', lineT = (text) => Math.max(2.4, 1.2 + text.length * 0.05);
    const folk = [], person = (e, lines) => { folk.push({ e, lines, home: e.face }); return e; };
    let left = false; const speak = async (f) => { for (const [who, text] of f.lines) { if (left) return; ui.say(who, text, lineT(text)); const t0 = G.time, len = lineT(text) + 0.5, gone = () => P.dist(f.e) > 4.6; await d.until(() => G.time - t0 > len || gone() || left); if (gone() && !left) { ui.hideDialogue(); quiet = G.time + 0.3; return; } } }; // (owner, 5 Dec 2026: walk away mid-talk and it stops, so the next person can be heard at once) // a clear beat between speakers, so a new line reads as a new card
    for (const sd of [-1, 1]) person(new Extra(LOOKS.line, ...fx(sd * 1.95, 12.7), -sd * PI / 2), sd < 0 // the gate's watch, facing each other across the way out
      ? [['Gate watch', "Hang on. Where'd you come from? I've had this gate since sunrise."], [HIM, 'From below.'], ['Gate watch', "...Huh. Could've sworn nobody went in."]]
      : [['Gate watch', "That's a lot of steel for a day this warm."], [HIM, "Where's the glass army?"], ['Gate watch', "The what? Glass army? ...You feeling all right?"]]);
    const walk = async (e, pts, sp) => { for (;;) for (const [x, z, rest] of pts) { e.go(...fx(x, z), sp); await d.until(() => e.fixed && !e.stopped); await d.wait(rest); } }; // someone going to and fro on an errand
    walk(person(new Extra(LOOKS.line, ...fx(-9.4, 8.6), 2.2), [['Sentry', "Don't know that badge. Whose are you?"], [HIM, 'The knights. We held this court.'], ['Sentry', "Knights? Never heard of them. ...Mind how you go."]]), [[-9.2, -8.5, 3.5], [-9.4, 8.6, 3.5]], 1.3).catch(() => {}); // a sentry pacing the west wall
    walk(person(new Extra(LOOKS.scribe, ...fx(7.4, -10.8), 0), [['Clerk', 'You look a bit lost, friend.'], [HIM, 'The door down there. The glass one.'], ['Clerk', "That old thing? It's been shut as long as anyone remembers. Nobody even knows what it's for."]]), [[7.0, 11.2, 5], [7.4, -10.8, 6]], 1.5).catch(() => {}); // a clerk between the east wing and the gate
    person(new Extra(LOOKS.carter, ...fx(8.2, -5.4), 0.6), [['Carter', "Mind the sacks. ...Rough night? Looks like you slept in all that."]]); // unloading the cart under the east wall
    { const off = { ...LOOKS.line, shield: undefined, weapon: 'none' }; // two of the watch off duty, talking
      person(new Extra(off, ...fx(-7.4, -1.3), 0), [['Soldier', "...and she says the wells are good right out to the dunes this year. Oh. Can we help you?"], [HIM, 'There was a barricade. Right here.'], ['Soldier', "Here? There's never been anything here but carts."]]);
      person(new Extra(off, ...fx(-7.4, -0.1), PI, { scale: 1.03 }), null); }
    let quiet = 0; const chat = d.every(() => { if (!P.controlEnabled) return; for (const f of folk) { const e = f.e, dist = P.dist(e); // (one speaks at a time: the next waits until the one before has finished)
      if (dist < 2.7 && !e.stopped) { e.stopped = true; e.faceTo = null; e.watch = P; }
      if (e.stopped && !f.said && f.lines && G.time > quiet) { f.said = true; quiet = G.time + f.lines.reduce((s, [, t]) => s + lineT(t) + 0.5, 0.4); speak(f).catch(() => {}); }
      if (e.stopped && e.to) { e.resume = e.to; e.to = null; } // whatever errand it was on waits
      if (e.stopped && dist > 3.8) { e.stopped = false; e.watch = null; if (e.resume) e.to = e.resume; else e.faceTo = f.home; e.resume = null; } } });
    cam.shot(fx3(3.4, 1.3, -6.6), fx3(0, 2.4, -13.4)); cam.shot(fx3(4.4, 1.5, -4.4), fx3(0, 2.2, -12.4), 7); ui.fade(0, 3); // on the doors: he comes out of the dark into the sun
    await d.wait(1.4); await stroll(d, ...fx(0, -10.6), 1.4, 7); await d.wait(1.2);
    G.cinematic = false; ui.cinematic(false); cam.behind(); P.controlEnabled = true;
    // (Owner, 30 Nov 2026.) The lock button with nobody to lock on to brings the camera round behind him (cam.recenter): said
    // once, here, in the restored court after the Usurper, where nothing is going to hurt him and he can try it and look about.
    // (It was first put in the forecourt's opening by mistake.) A beat after control, so the shot settles first; it goes when
    // he tries it, after twelve seconds, or as he leaves by the gate.
    camTip(d, () => left); // (owner, 5 Dec 2026: back here, where it was: he can look about with nothing to hurt him)
    await d.until(() => P.pos.z > FORE.z + 16.2); // out under the gate, onto the road
    left = true; chat(); ui.hideDialogue(); P.controlEnabled = false; ui.fade(1, 2.2); SFX.amb(null, 0, 2.4); await d.wait(2.4);
  },
});

// The years between, as cards, down to the day the waystation is raided.
// (Owner, 5 Dec 2026: the three small scenes the director's audit put here (a well, a trader's table, a bucket carried to the
// stable) were more confusing than the cards and gave the player an errand with no point. The cards are back as they were.)
stage('road', {
  async run(d) {
    G.cinematic = true; ui.cinematic(true); ui.fade(1, 0); G.player.controlEnabled = false;
    playMusic('well', { cross: 3, fade: 3 }); // (owner, Nov 2026) the yard's theme comes in with the road cards and runs on into the waystation
    // (Owner, Nov 2026: tell it better.) Two pages: what he found, then the years. Things that happened, not a summary of
    // them: the armour he sells explains the yard hand's clothes, and the caravans that stop coming are the war beginning. (Owner, Nov 2026) He comes to doubt it ever happened, and his hands forget the sword: what the waystation's lessons bring back. Drafts.
    await d.chronicle('The road', [
      'At the first well he asked for news of the war. They laughed, and asked him which war.',
      'He asked again in the next town, and the next. Then he stopped asking.',
      'There is no place for a soldier of a war that never happened. He sold the armour a piece at a time, and the sword last.',
    ], TAP);
    await d.chronicle('The years', [
      "He mended walls. He dug wells. He loaded other men's carts, and moved on before anyone thought to ask his name.",
      'The realm had its peace, and never knew what it had been spared.',
      'In time even he began to doubt it. Nobody else remembered the war; perhaps there had been nothing to remember. The Door came to him only in dreams, and less often.',
      'His hands forgot the weight of a sword. He let them.',
      'Then, out past the last wells, the caravans began to come in late. Some did not come in at all.',
      '<em>A waystation on the caravan road.</em>',
    ], TAP);
    ui.chronClose();
  },
});

// The waystation's people and the kick (owner, 5 Dec 2026). KEEPER: the man who keeps the stable. BOUND: on his knees, wrists
// roped together before him. TIE: the raider bent to a kneeling man's wrists. HOLD: the yard hand's hands taken and held out.
// RKICK: up off his knee into a front kick, the heel driven into the chest of the man tying him (the Door's chamber and
// extension, PZ.kc / PZ.ks, risen into from a crouch instead of skipped into: an echo of that kick, not the kick itself).
const KEEPER = LOOKS.keeper;
const ROPE = new T.MeshToonMaterial({ color: 0x8a7550 });
const BOUND = pose({ spine: [0.2], chest: [0.06], neck: [0.34], shL: [-0.5, 0, -0.3], elL: [-1.25], haL: [0], shR: [-0.5, 0, 0.3], elR: [-1.25], haR: [0] }, PZ.kneel);
const HOLD = pose({ spine: [0.08], neck: [0.12], shL: [-0.7, 0, -0.32], elL: [-0.95], haL: [0], shR: [-0.7, 0, 0.32], elR: [-0.95], haR: [0] }, PZ.kneelBy);
const TIE = pose({ pos: [0, -0.14, 0.16], spine: [0.72], chest: [0.24], neck: [0.2], shL: [-1.2, 0, -0.22], elL: [-0.45], shR: [-1.2, 0, 0.22], elR: [-0.45], thL: [-0.4], knL: [0.6], anL: [-0.2], thR: [-0.2], knR: [0.45], anR: [-0.25] });
// KNELT: on his knees, hands on his thighs, not yet tied. TYING: the raider really ties a man's wrists: bends, winds the rope
// hand over hand, and pulls the knot tight (owner, 6 Dec 2026: he only held his hands there, and the kneelers had theirs out already).
const KNELT = pose({ spine: [0.24], chest: [0.08], neck: [0.42], shL: [-0.22, 0, -0.1], elL: [-0.75], haL: [0], shR: [-0.22, 0, 0.1], elR: [-0.75], haR: [0] }, PZ.kneel);
const WRISTS = pose({ shL: [-0.95, 0, -0.26], elL: [-0.5], shR: [-0.95, 0, 0.26], elR: [-0.5], spine: [0.3], chest: [0.12] }, BOUND); // the kneeler's hands pulled out to the man tying them
const TIE_A = pose({ shL: [-1.2, 0, -0.18], elL: [-0.3], haL: [0.45], shR: [-1.05, 0, 0.3], elR: [-0.75], haR: [-0.4] }, TIE), TIE_B = pose({ shL: [-1.05, 0, -0.3], elL: [-0.75], haL: [-0.4], shR: [-1.2, 0, 0.18], elR: [-0.3], haR: [0.45] }, TIE);
const TIE_Y = pose({ spine: [0.42], shL: [-0.75, 0, -0.5], elL: [-1.25], shR: [-0.75, 0, 0.5], elR: [-1.25] }, TIE);
const TYING = C(2.4, [0.3, TIE], [0.58, TIE_A], [0.84, TIE_B], [1.1, TIE_A], [1.36, TIE_B], [1.6, TIE], [1.8, TIE_Y, 'o'], [2.4, TIE_Y]);
const RKICK_AT = 0.3, RKICK = C(1.25, [0.13, PZ.d1, 'o'], [0.23, PZ.kc, 'o'], [RKICK_AT, PZ.ks, 'o'], [0.75, PZ.ks2], [1.25, PZ.kf]);

// Prologue 4: the waystation. Years on, he is a yard hand. One raider comes in quietly behind the gate's
// one guard and cuts him down, and the rest come in off the road at once. They rope the yard's people to take with them, and
// mean to kill the yard hand until one of them looks him over and says they can use him (owner, 5 Dec 2026: they were collecting him;
// later the story shows for what). As he is being tied he kicks the man down and takes up the dead man's sword and shield. The first open fight of the game, in three waves, as the light goes:
// raiders, then quicker ones (the roll is taught), then the one who leads them (the heavy blow).
// A guard officer comes up the road behind them, in at the end, to see what he did.
// He wears a head-wrap (LOOKS.labourer / drifter): nobody here knows his face either.
stage('waystation', {
  checkpoint: true,
  async run(d) {
    ui.fade(1, 0); G.resetWorld({ site: 'way', look: 'labourer', player: [...wy(-2.4, -9.6), 0.75], corin: null });
    const P = G.player, L = G.level, R = []; G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.calm = true; G.freezeAI = true; G.maxAtk = 1; preloadMusic('granite');
    const guard = new Extra(LOOKS.wayguard, ...wy(1.7, 9.4), PI), drover = new Extra(LOOKS.drover, ...wy(6.3, 2.4), 1.2);
    guard.play(C(0.1, [0, pose({ neck: [0.05, 0.15, 0], chest: [0.06], spine: [0.08] }, guard.cur)]), 0.01); guard.work = { kind: 'doze', t0: G.time }; // the one man on the gate: his back to the road, dozing on his feet (his head sinks, and jerks up)
    const loot = [[6.2, 4.3, 1.45], [5.6, -1.2, 1.8], [-6.6, 9.3, -0.9]]; // at the stall, the cart and the carter's load // where the first three stand over the goods, and which way they face
    // The yard's other two (owner, 5 Dec 2026): a carter at the well and the stable's keeper. When the raiders come they are
    // roped and put on their knees by the west gate tower (LINE), to be led out to the beasts on the road; the yard hand was
    // to kneel beside them (ME_AT). SW: where the dead guard's sword lies, by his hand.
    const DUCK = [7.3, 1.1], SPY = [10.0, -1.2], ROUND = [[8.2, 1.45], [10.1, 0.9]]; // the drover: where he goes down when the raiders come in (behind the sacks off the cart), the way round (over the low ends of the cart's shafts: the cart, its shafts and the stall are one ring of obstacles, so he goes unbound), and where he watches from, the cart between him and them
    let camYaw = -PI / 2; const LINE = [[-3.7, 9.2], [-4.9, 9.1]], ME_AT = [-2.5, 9.2] /* (owner, 5 Dec 2026: at 10.1 their knees and feet went into the tower's footing, which comes out to 10.8) */, SW = wy(0.9, 8.4); let dropped = null;
    const caught = [new Extra(LOOKS.carter, ...wy(-4.7, 4.6), -PI / 2), new Extra(KEEPER, ...wy(-6.0, -2.4), -PI / 2)];
    // knelt: put on his knees at the line, hands on his thighs, not yet tied. bind: his wrists roped before him. tie: a raider
    // bends to him and does it, in view: the hands are pulled out, the rope wound on and the knot yanked tight.
    const knelt = (c, at) => { if (c.knelt) return; c.knelt = true; c.unbound = true; /* (inside the obstacle laid for him: bound, he was pushed out of it, most of a metre north into the tower's footing, and the man tying him then stood where he should have knelt) */ if (at) c.place(...wy(...at), PI); c.to = null; c.face = PI; c.watch = null;
      c.play(at ? C(0.1, [0, KNELT]) : C(1.0, [0.4, PZ.d1], [1.0, KNELT]), at ? 0.01 : 0.3); OBSTACLES.push({ x: c.pos.x, z: c.pos.z, r: 0.5 }); };
    const bind = (c, dur = 0.01) => { if (c.bound) return; c.bound = true;
      const r = new T.Mesh(new T.TorusGeometry(0.07, 0.016, 5, 12), ROPE); r.position.set(0.04, -0.04, 0.02); r.rotation.y = PI / 2; c.rig.J.haL.add(r); c.rope = r;
      c.play(C(0.1, [0, BOUND]), dur); };
    const roped = (c, at) => { knelt(c, at); bind(c); };
    const tie = async (r, c) => { if (c.bound || r.dead) return; const blade = r.rig.wTip.parent; r.vel.set(0, 0, 0); r.face = r.angleTo(c); r.unbound = true; /* (he walks up to a mark well clear of the kneeler's obstacle, and takes the last step in free of it: with his mark on its edge he was squeezed through the line and stuck behind it) */ blade.visible = false; r.play(TYING, 0.3); // (his blade is put away while both hands work: a cheat)
      { const x0 = r.pos.x, z0 = r.pos.z, l = Math.hypot(x0 - c.pos.x, z0 - c.pos.z) || 1, x1 = c.pos.x + ((x0 - c.pos.x) / l) * 1.02, z1 = c.pos.z + ((z0 - c.pos.z) / l) * 1.02; /* (no nearer: the kneeler is an obstacle half a metre round, and at 0.74 he stood in it and could not walk away) */ d.tween(0.3, (u) => { r.pos.x = lerp(x0, x1, u); r.pos.z = lerp(z0, z1, u); }).catch(() => {}); } // a last half step in, so his hands are at the wrists
      try { await d.wait(0.3); bind(c, 0.45); c.play(C(0.1, [0, WRISTS]), 0.45); c.rope.visible = false; await d.wait(0.5); c.rope.visible = true; await d.wait(1.0); c.play(C(0.1, [0, BOUND]), 0.5); // the hands are pulled out to him; the rope goes on; and the knot is yanked tight
        await d.tween(0.3, (u) => { c.lookP = 0.22 * Math.sin(u * PI); }); await d.wait(0.35); } finally { c.lookP = 0; blade.visible = true; if (!r.dead && r.clip === TYING) r.stop(0.4); const x0 = r.pos.x, z0 = r.pos.z, l = Math.hypot(x0 - c.pos.x, z0 - c.pos.z) || 1, k = Math.max(0, 1.45 - l) / l; d.tween(0.4, (u) => { r.pos.x = x0 + (x0 - c.pos.x) * k * u; r.pos.z = z0 + (z0 - c.pos.z) * k * u; }).then(() => { r.unbound = false; }, () => { r.unbound = false; }); await d.wait(0.4).catch(() => {}); } }; // and a step back out before he walks on
    if (!G.seenWay) {
      G.seenWay = true; ui.letterbox(true); // (a turning point: the bars, as in the opening)
      // The end of a working day, and everyone at it: the carter winds up a bucket at the well, the keeper carries hay from the
      // bales to the trough, the drover sets his stall straight (owner, 6 Dec 2026: they stood about like statues).
      { const [c0, k0] = caught; c0.place(...wy(-4.25, 5.35), -PI / 2); chores(d, c0, [['do', 'crank', 3.6], ['do', null, 1.1], ['do', 'crank', 2.8], ['do', 'reach', 1.8]]).catch(() => {});
        const hay = new T.Mesh(new T.BoxGeometry(0.5, 0.28, 0.34), km(0xc2a55e)); hay.position.set(0, -0.06, 0.4); hay.visible = false; k0.rig.J.chest.add(hay); k0.held = hay;
        k0.place(...wy(-7.2, -6.0), -PI / 2);
        chores(d, k0, [['do', 'lift', 1.4], () => { hay.visible = true; }, ['go', ...wy(-6.5, -4.4), 1.2, null, 'carry'], ['go', ...wy(-7.35, -2.5), 1.2, -PI / 2, 'carry'], ['do', 'toss', 0.4], () => { hay.visible = false; }, ['do', 'toss', 0.6], ['do', null, 0.5],
          ['go', ...wy(-6.5, -4.4), 1.4], ['go', ...wy(-7.2, -6.0), 1.4, -PI / 2]]).catch(() => {});
        drover.unbound = true; drover.place(...wy(8.8, 3.3), PI / 2); /* (up against his trestle: the stall's obstacles held him a metre and a half off it, among the bowls) */ chores(d, drover, [['do', 'reach', 3.4], ['go', ...wy(8.8, 4.4), 1.0, PI / 2], ['do', 'reach', 3.4], ['go', ...wy(8.8, 3.3), 1.0, PI / 2]]).catch(() => {}); }
      // The end of a working day. He crosses the yard, and nobody looks at him.
      cam.shot(wy3(-6.4, 2.3, -10.4), wy3(0.6, 1.5, -2)); cam.shot(wy3(-5.6, 2.0, -8.8), wy3(1.2, 1.5, 0), 7); ui.fade(0, 2.4); playMusic('well', { cross: 2, fade: 2.5 }); // the yard's own quiet theme // from beside the house door, past the awning post, up the yard to the gate
      stroll(d, ...wy(2.4, -2.2), 1.25, 9).catch(() => {});
      await d.wait(4.6);
      // (Owner, Nov 2026: it used to be a horn and a guard standing ready.) A raider comes in under the arch behind the
      // guard, alone and quietly. The yard hand sees him; the guard does not.
      R.push(G.spawn('raider', ...wy(1.4, 16.5))); const creep = march(d, R[0], ...wy(1.75, 10.8), 1.7); creep.catch(() => {});
      cam.shot(wy3(-2.8, 1.5, 4.2), wy3(1.5, 1.4, 10.6)); cam.shot(wy3(-2.3, 1.45, 5.6), wy3(1.6, 1.35, 10.8), 5);
      await d.wait(1.9);
      // On him: he stops in his stride, and his head comes round to the gate.
      P.walk = null;
      { const x = P.pos.x, z = P.pos.z; cam.shot([x - 0.5, 1.5, z + 2.3], [x, 1.5, z]); cam.shot([x - 0.4, 1.52, z + 1.9], [x, 1.52, z], 2); }
      turnTo(d, P, P.angleTo(guard), 0.35).catch(() => {}); await d.wait(1.1);
      // The blow, from behind. Nothing announces it.
      cam.shot(wy3(-0.9, 1.3, 7.2), wy3(1.7, 1.3, 10.4)); cam.shot(wy3(-0.7, 1.25, 7.6), wy3(1.7, 1.2, 10.2), 3);
      await creep;
      const m = R[0].type.moves[0]; R[0].face = R[0].angleTo(guard); R[0].play(m.clip, 0.12);
      await d.wait(m.wind); SFX.swing(0.8); await d.wait(0.1);
      { const dir = new T.Vector3(guard.pos.x - R[0].pos.x, 0, guard.pos.z - R[0].pos.z).normalize(); SFX.big(); SFX.die(); guard.flash = 1; // (owner, 5 Dec 2026: the yard's theme plays on through the killing; it goes out as he is put on his knees, and the fighting's comes in on the kick)
        blood(new T.Vector3(guard.pos.x, 1.15, guard.pos.z), dir, 2, true, R[0]); guard.lie(CL.death); guard.vel.copy(dir).multiplyScalar(2.5); }
      // He starts back from it: his hands come up and his weight goes onto his heels. (His face is wrapped: the body has to say it.)
      { const x = P.pos.x, z = P.pos.z, a = P.face + 0.5; cam.shot([x + Math.sin(a) * 2.1, 1.45, z + Math.cos(a) * 2.1], [x, 1.42, z]); cam.shot([x + Math.sin(a) * 2.6, 1.5, z + Math.cos(a) * 2.6], [x, 1.42, z], 1.8);
        const idle = new Float32Array(P.cur), start = pose({ spine: [-0.22, 0, 0], chest: [-0.14, 0, 0], neck: [0.14, 0, 0], shL: [-0.8, 0, 0.5], elL: [-1.5, 0, -0.3], shR: [-0.65, 0, -0.5], elR: [-1.4, 0, 0], pos: [0, -0.05, -0.1] }, idle);
        P.state = 'cine'; P.play(C(1.4, [0.12, start, 'o'], [0.6, start], [1.4, pose({ spine: [-0.08, 0, 0], chest: [-0.05, 0, 0], shL: [-0.3, 0, 0.3], elL: [-0.9, 0, 0], shR: [-0.25, 0, -0.3], elR: [-0.8, 0, 0] }, idle)]), 0.06); P.vel.set(-Math.sin(P.face) * 2.4, 0, -Math.cos(P.face) * 2.4); }
      await d.wait(1.4);
      // Then the rest of them come running in off the road.
      // (Owner, 5 Dec 2026: they come for people as well as goods. The clans pay the Witches in strangers (docs/story.md, "Why
      // the clans raid"), and this is the first time the game shows it. Nothing says so: the carter and the keeper are roped and
      // put on their knees by the gate tower, and the yard hand is spared to be the third. He will not be tied.)
      // The yard's own theme plays on through the killing and his walk to the line, and drains away as he kneels; then only the wind, until the kick.
      for (const [x, z] of [[-1.4, 19], [0.5, 21.5]]) R.push(G.spawn('raider', ...wy(x, z)));
      cam.shot(wy3(-3.2, 1.5, 3.6), wy3(0.9, 1.5, 10.5)); cam.shot(wy3(-2.6, 1.4, 5), wy3(1.2, 1.3, 10.5), 3.5);
unchore(drover);       drover.sneak = 1; drover.go(...wy(...DUCK), 2.3, -1.85); // bent double, down by the cart's shafts: nobody has looked his way yet (owner, 5 Dec 2026: he is seen hiding, not found standing)
      // the second one in goes for the carter and the keeper, and drives them to the gate tower ahead of him
      for (const [i, c] of caught.entries()) { c.watch = null; unchore(c); d.wait(0.5 + i * 0.6).then(() => c.go(...wy(...LINE[i]), 2.7, PI), () => {}); { const t0 = G.time; d.until(() => (c.fixed && G.time - t0 > 1.5 && Math.hypot(c.pos.x - wy(...LINE[i])[0], c.pos.z - wy(...LINE[i])[1]) < 0.7) || G.time - t0 > 9).then(() => knelt(c, Math.hypot(c.pos.x - wy(...LINE[i])[0], c.pos.z - wy(...LINE[i])[1]) > 0.7 ? LINE[i] : null), () => {}); } }
      march(d, R[2], ...wy(-1.6, 9.0), 5).then(() => march(d, R[2], ...wy(-6.1, 8.2), 2.4)).then(() => { R[2].stop(0.3); R[2].face = Math.atan2(1.6, 1.6); const t0 = G.time; return d.until(() => caught[1].knelt || G.time - t0 > 8); })
        .then(() => march(d, R[2], ...wy(LINE[1][0], LINE[1][1] - 1.45), 2.0)).then(() => tie(R[2], caught[1])) // he ties the keeper's wrists there and then; the carter's are tied later, in view, as the yard hand watches
        .then(() => march(d, R[2], ...wy(-6.1, 8.2), 1.8)).then(() => { R[2].stop(0.3); R[2].face = Math.atan2(1.6, 1.6); }).catch(() => {}); // (then he stands off to their side, clear of the shot of the line)
      // (Owner, Nov 2026: it went straight from the kill to "leave that one"; then, that the walk up took too long.) The one who
      // killed the guard does not look round: he is already walking at the yard hand, at a stride, while the others
      // run in behind him, so he is nearly there when the camera comes back. The yard hand does not back away.
      const k = R[0], dx = k.pos.x - P.pos.x, dz = k.pos.z - P.pos.z, l = Math.hypot(dx, dz) || 1, kx = P.pos.x + (dx / l) * 2.1, kz = P.pos.z + (dz / l) * 2.1, a = Math.atan2(dx, dz);
      { k.stop(0.3); /* out of the cut he killed the guard with: he was held in its last pose and slid across the yard */ const near = march(d, k, kx, kz, 3.1); near.catch(() => {});
        march(d, R[1], ...wy(-1.6, 9.8), 5).then(() => march(d, R[1], kx + (dx / l) * 1.6 - (dz / l) * 1.3, kz + (dz / l) * 1.6 + (dx / l) * 1.3, 5), () => {}).then(() => { R[1].stop(0.3); R[1].face = R[1].angleTo(P); }, () => {}); // the second, a step behind him and to one side
        await d.wait(1.7); P.stop(0.5); P.state = 'loco';
        turnTo(d, P, a, 0.4).catch(() => {});
        cam.shot([P.pos.x - Math.sin(a) * 1.6 + Math.cos(a) * 0.7, 1.6, P.pos.z - Math.cos(a) * 1.6 - Math.sin(a) * 0.7], [kx, 1.4, kz]); cam.shot([P.pos.x - Math.sin(a) * 1.2 + Math.cos(a) * 0.6, 1.6, P.pos.z - Math.cos(a) * 1.2 - Math.sin(a) * 0.6], [kx, 1.45, kz], 3); // over his shoulder for the last few strides
        await near; k.stop(0.3); k.face = k.angleTo(P); await d.wait(0.3); }
      // He means to finish it: the blade goes up over his head, and he holds it there.
      const mx = (kx + P.pos.x) / 2, mz = (kz + P.pos.z) / 2, two = () => { cam.shot([mx + Math.cos(a) * 3.4, 1.6, mz - Math.sin(a) * 3.4], [mx, 1.45, mz]); cam.shot([mx + Math.cos(a) * 3.0, 1.6, mz - Math.sin(a) * 3.0], [mx, 1.45, mz], 6); };
      two(); k.play(CL.raise, 0.35); await d.wait(1.0);
      // The second stops him, and comes round the yard hand, looking him over as a man looks over a beast at market.
      // (Owner, 6 Dec 2026: the raiders' three lines go by on a timer, not a tap: smoother.)
      const line = async (who, text, f) => { if (f) f(); const dur = 1.5 + text.length * 0.05; ui.say(who, text, dur); await d.wait(dur + 0.3); };
      await line('Second raider', 'Leave him.', () => closeOn(R[1], P, { inside: inYard }));
      { const s = Math.sign((R[1].pos.x - P.pos.x) * Math.cos(a) - (R[1].pos.z - P.pos.z) * Math.sin(a)) || 1, ra = a + s * 1.55; // round to his side, away from the raised blade
        march(d, R[1], P.pos.x + Math.sin(ra) * 1.25, P.pos.z + Math.cos(ra) * 1.25, 1.3).then(() => { R[1].stop(0.3); R[1].face = R[1].angleTo(P); }, () => {});
        const ca = a + s * 0.75; cam.shot([P.pos.x + Math.sin(ca) * 2.5, 1.55, P.pos.z + Math.cos(ca) * 2.5], [P.pos.x, 1.45, P.pos.z]); cam.shot([P.pos.x + Math.sin(ca) * 2.2, 1.55, P.pos.z + Math.cos(ca) * 2.2], [P.pos.x, 1.47, P.pos.z], 4);
        const eye = d.every(() => { R[1].face = R[1].angleTo(P); }); await d.wait(1.3);
        // (Owner, 5 Dec 2026: show the drover hiding and spying, and the scene as he sees it.) Over his back, crouched by the
        // cart's shafts: the three of them a few strides off, the blade still up, the second walking round the yard hand.
        // Every eye is on the yard hand, and he takes his chance.
        { drover.to = null; drover.place(...wy(...DUCK), drover.angleTo(P)); drover.sneak = 1; await d.wait(0.05);
          const b = drover.angleTo(P), bx = Math.sin(b), bz = Math.cos(b), dx0 = drover.pos.x, dz0 = drover.pos.z;
          cam.shot([dx0 - bx * 0.85 + bz * 0.42, 1.22, dz0 - bz * 0.85 - bx * 0.42], [P.pos.x, 1.25, P.pos.z], 0, { lens: 0.8, hand: 0.015 });
          cam.shot([dx0 - bx * 0.75 + bz * 0.38, 1.2, dz0 - bz * 0.75 - bx * 0.38], [P.pos.x, 1.25, P.pos.z], 2.4); await d.wait(2.1); eye();
          // He goes, bent double, round the far side of the cart: from the stall's corner, the yard behind him.
          const [hx, hz] = wy(...SPY); drover.unbound = true; const t0 = G.time;
          cam.pan(wy3(10.4, 1.05, -3.6), [dx0, 0.75, dz0], [hx, 0.8, hz], 3.4, { lens: 0.85 });
          for (const w of [...ROUND.map((q) => wy(...q)), [hx, hz]]) { const last = w[0] === hx; drover.go(w[0], w[1], 1.6, last ? Math.atan2(P.pos.x - hx, P.pos.z - hz) : null);
            await d.until(() => (last ? drover.fixed : Math.hypot(drover.pos.x - w[0], drover.pos.z - w[1]) < 0.4) || G.time - t0 > 7); }
          if (G.time - t0 > 7) drover.place(hx, hz, Math.atan2(P.pos.x - hx, P.pos.z - hz)); drover.to = null; drover.unbound = false; await d.wait(0.35);
          // and comes up just far enough to see over the load. What he hears is what he tells the lieutenant at the end.
          d.tween(0.5, (u) => { drover.sneak = 1 - 0.55 * u; }).catch(() => {});
      // (Owner, 6 Dec 2026: "He'll do" wasn't plain enough; they are taking him. And the music goes out here again, slowly,
      // so the wind is heard under the walk to the line: bringing it in only at the line was tried and undone.)
      await line('Second raider', "...We can use him.", () => { const c = drover.angleTo(P), cx = Math.sin(c), cz = Math.cos(c); cam.shot([hx - cx * 0.8 + cz * 0.35, 1.72, hz - cz * 0.8 - cx * 0.35], [P.pos.x, 1.3, P.pos.z], 0, { lens: 0.75, hand: 0.012 }); stopMusic(7); SFX.amb('wind', 0.6, 6); });
          // Side on, low, off the cart's tail: he sinks back down out of sight and keeps still.
          cam.shot([hx - 0.25, 0.98, hz - 2.0], [hx - 0.3, 1.0, hz]); cam.shot([hx - 0.25, 0.95, hz - 1.8], [hx - 0.3, 0.95, hz], 2.2);
          await d.tween(0.6, (u) => { drover.sneak = 0.45 + 0.55 * u; drover.lookP = 0.15 * u; }); await d.wait(1.5); drover.setVisible(false); } }
      two(); k.stop(0.6); // the blade comes down
      await line('Second raider', 'Rope him with the others.');
      march(d, R[1], ...wy(loot[0][0], loot[0][1]), 3.2).then(() => { R[1].face = loot[0][2]; }, () => {}); // and goes to the stall: the goods are going too
      // He is walked up the yard to the gate tower, where the other two kneel with their hands tied. From inside the gate,
      // the line in the foreground and the yard hand coming up the yard at them, the one with the rope behind him.
      { const [ex, ez] = wy(...ME_AT); cam.shot(wy3(-3.0, 1.4, 4.3), wy3(-3.4, 0.9, 9.3)); cam.shot(wy3(-3.05, 1.35, 4.7), wy3(-3.3, 0.9, 9.3), 6); // the two on their knees against the gate tower, facing us; he is brought up the yard into the frame and put on his knees beside them
        const herd = d.every(() => { if (P.walk && !k.dead) { const l2 = Math.hypot(P.pos.x - k.pos.x, P.pos.z - k.pos.z), sp = clamp(1.9 + (l2 - 1.7) * 2.2, 0, 2.6); k.face = k.angleTo(P); k.vel.set(((P.pos.x - k.pos.x) / l2) * sp, 0, ((P.pos.z - k.pos.z) / l2) * sp); } }); // (a steady pace at his heels: it used to stop dead inside 1.5 m and lunge again past it, so his stride, and the sword in his hand, throbbed)
        await stroll(d, ex, ez, 1.9, 8); herd(); if (Math.hypot(P.pos.x - ex, P.pos.z - ez) > 0.5) P.place(ex, ez, P.face);
        await turnTo(d, P, PI, 0.5); P.state = 'cine'; P.play(CL.kneel, 0.3); await d.wait(0.9);
        // the rope: a coil in the raider's off hand
        const coil = new T.Mesh(new T.TorusGeometry(0.11, 0.022, 5, 14), ROPE); coil.position.set(0, -0.08, 0.02); k.rig.J.haL.add(coil);
        // He comes round in front of him and bends to his wrists. Side on, low: the kneeling man, the one bending over him.
        const fx2 = P.pos.x, fz2 = P.pos.z - 1.05; const into = march(d, k, fx2 + 0.5, fz2 - 0.3, 2.2); into.catch(() => {});
        cam.shot([P.pos.x + 2.6, 0.95, P.pos.z - 0.45], [P.pos.x, 0.85, P.pos.z - 0.5]); cam.shot([P.pos.x + 2.3, 0.92, P.pos.z - 0.5], [P.pos.x, 0.85, P.pos.z - 0.5], 3);
        await into; await march(d, k, fx2, fz2, 1.2); k.face = 0; k.vel.set(0, 0, 0); k.stop(0.4); // stands over him with the rope, and waits
        // (Owner, 5 Dec 2026: a few seconds here, the wind, and him on his knees taking it in until he decides.) The man in
        // front of him stands over him with the rope and waits for his hands. He doesn't give them. He looks at the rope; along the line
        // at the other two, where the third raider is pulling the carter's knot tight; across at the dead man's sword. The man
        // says "Hands." His hands come forward, slowly. A breath of stillness; his eyes come up to the man's face. Then the kick.
        // No music: only the wind. Shots: off his right front at his eye height, the man standing to one side of the frame (WHO; while the man is bent to his wrists, his back and arms cover him from in front and side on, so the man waits upright until the hands come); over each shoulder for
        // what he sees.
        { const px = P.pos.x, pz = P.pos.z, r2 = R[2], WHO = (k2) => { cam.shot([px + 2.35, 1.05, pz - 1.45], [px - 0.1, 1.0, pz - 0.35]); cam.shot([px + 2.1, 1.05, pz - 1.3], [px - 0.1, 1.0, pz - 0.35], k2); };
          if (!r2.dead) march(d, r2, ...wy(LINE[0][0], LINE[0][1] - 1.45), 2.0).then(() => tie(r2, caught[0])).then(() => march(d, r2, ...wy(loot[1][0], loot[1][1]), 2.6)).then(() => { r2.stop(0.3); r2.face = loot[1][2]; }).catch(() => {}); // the carter's wrists, in the shot along the line; then he goes back to the goods at the cart, out of the way of what follows
          P.play(C(0.8, [0.8, PZ.kneelBy]), 0.7); // up off his heels, back straight: not beaten, taking it in
          WHO(4); P.lookP = 0.22; await d.wait(1.1); // down at the rope in the man's hands
          P.lookY = 1.15; P.lookP = 0.06; await d.wait(0.55); // along the line
          cam.shot([px + 0.55, 1.45, pz + 1.5], [px - 1.9, 0.75, pz - 0.2]); cam.shot([px + 0.5, 1.42, pz + 1.35], [px - 1.9, 0.75, pz - 0.2], 1.8); await d.wait(1.6);
          WHO(3); P.lookY = -1.15; P.lookP = 0.12; await d.wait(0.8); // and the other way, past the man, to the gate
          cam.shot([px + 0.22, 1.2, pz + 0.6], [SW[0], 0.15, SW[1]], 0, { lens: 0.55 }); cam.shot([px + 0.22, 1.18, pz + 0.5], [SW[0], 0.12, SW[1]], 1.6); await d.wait(1.4); // the sword, by the dead man's hand
          P.lookY = 0; P.lookP = 0.18; cam.shot([px + 0.55, 1.15, pz + 0.75], [k.pos.x, 1.0, k.pos.z]); await d.wait(0.35);
          ui.say('Raider', 'Hands.', 2.0); await d.wait(1.2);
          WHO(3); P.play(C(0.1, [0, HOLD]), 1.3); await d.wait(1.5); // they come forward, slowly
          await d.wait(0.4); P.lookP = -0.14; await d.wait(0.75); // and he looks up at him
          P.lookP = 0; P.lookY = 0; ui.hideDialogue();
          cam.shot([px + 2.6, 0.95, pz - 0.45], [px, 0.85, pz - 0.5]); cam.shot([px + 2.4, 0.93, pz - 0.48], [px, 0.85, pz - 0.5], 2); // cut to side on: the man bends to the wrists with the rope, and the kick takes him bent over
          k.play(C(0.1, [0, TIE]), 0.55); await d.wait(0.6); }
        // ---- The kick. Up off his knee and straight into the man's chest, the heel driven through him. The music comes in on it.
        P.noLayer = true; P.play(RKICK, 0.05); SFX.tele(); await d.wait(RKICK_AT);
        const hitAt = new T.Vector3(lerp(k.pos.x, P.pos.x, 0.35), 1.0, lerp(k.pos.z, P.pos.z, 0.35));
        SFX.kick(); playMusic('granite', { cross: 0.1, fade: 0.25 }); SFX.amb(null, 0, 4); G.hitstop = 0.14; G.shake = 0.35; G.slow = 1.2;
        k.flash = 0.6; k.play(CL.kicked, 0.03); k.set('air'); k.yv = 3.4; k.yoff = 0.02; k.vel.set(0, 0, -7.2);
        coil.removeFromParent(); coil.position.set(k.pos.x + 0.3, 0.03, k.pos.z + 0.2); coil.rotation.x = PI / 2; G.scene.add(coil); dropped = coil; // the rope falls where he stood
        FX.dust.emit(hitAt, 10, 1.6, 0xb8a37c, 0.5, { grav: -1 }); FX.dust.emit(new T.Vector3(P.pos.x, 0.05, P.pos.z), 8, 1.6, 0xb8a37c, 0.5, { flat: 1, grav: -1 });
        await d.until(() => k.state === 'down'); k.st = -3.5; // and he stays down a while
        await d.wait(0.55); P.stop(0.35); P.state = 'loco'; await d.wait(0.2); P.noLayer = false;
        // He goes for the sword (owner, 5 Dec 2026: the run is part of the scene; play is handed over with it in his hand). From
        // beyond the sword, low and long, looking back along his run: the dead man's hand in the foreground and him coming at it.
        { const dx = SW[0] - P.pos.x, dz = SW[1] - P.pos.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
          const c0 = [SW[0] + ux * 2.6 - uz * 0.9, 0.55, SW[1] + uz * 2.6 + ux * 0.9], lk = [SW[0] - ux * 1.2, 0.7, SW[1] - uz * 1.2];
          cam.shot(c0, lk, 0, { lens: 0.7 }); cam.shot([c0[0] + ux * 0.3, 0.5, c0[2] + uz * 0.3], [SW[0], 0.55, SW[1]], 1.8);
          await d.wait(0.25); await stroll(d, SW[0] - ux * 0.55, SW[1] - uz * 0.55, 5.6, 4); }
      }
      P.controlEnabled = false; ui.objective(''); G.level.marker(null); P.walk = null; G.cinematic = true; ui.cinematic(true); P.vel.set(0, 0, 0);
      await turnTo(d, P, Math.atan2(guard.pos.x - P.pos.x, guard.pos.z - P.pos.z), 0.2);
      P.state = 'cine'; P.play(C(0.42, [0.32, pose({ spine: [0.5], chest: [0.2], neck: [0.25], shR: [-0.9, 0, -0.1], elR: [-0.2] }, PZ.d1)]), 0.12); await d.wait(0.4);
      // His hand closes on the grip.
      P.wear('drifter'); guard.dress(LOOKS.wayguardBare); SFX.learn();
      G.slow = 0.7; P.flashCol = [1, 0.8, 0.3]; P.flash = 1; shock(P.pos, 2.4, 0xffe2a0); FX.sparks.emit(new T.Vector3(P.pos.x, 0.5, P.pos.z), 40, 3, 0xffe2a0, 1.1, { grav: -2.2, spread: 0.5, boost: 1.6 }); // and something he had put down years ago is in his hand again
      cam.shot([P.pos.x - 1.5, 0.6, P.pos.z + 1.9], [P.pos.x, 0.9, P.pos.z]); cam.shot([P.pos.x - 1.8, 1.1, P.pos.z + 2.3], [P.pos.x, 1.45, P.pos.z], 2.4);
      if (k.state === 'down') k.st = Math.max(k.st, 0.4); // the one he kicked is getting up
      await d.wait(0.5); P.stop(0.6); P.state = 'loco'; P.calm = false; // he stands, and the guard comes up as it always did
      await d.wait(0.9);
      // (Owner, 6 Dec 2026: the lesson was fought by the well and the gate tower, with a held raider standing in it.) The fight
      // is taken out into the open yard before it is handed over: the one he kicked gets up and backs off to find room, the
      // yard hand walks out from under the gate at him, and the other two are across the yard at the goods, told to stay there.
      caught.forEach((c, i) => roped(c, c.knelt ? null : LINE[i])); if (!R[2].dead) { R[2].place(...wy(loot[1][0], loot[1][1]), loot[1][2]); }
      ui.say('Raider', 'You should have stayed on your knees.', 2.6); // (draft; owner, 6 Dec 2026: the one he kicked says it as he gets up, not the second raider)
      { const [fx, fz] = wy(-1.5, 0.2), [hx, hz] = wy(-1.5, 4.8), t0 = G.time; await d.until(() => !['air', 'down', 'getup'].includes(k.state) || G.time - t0 > 3);
        cam.shot(wy3(2.9, 2.0, 9.4), wy3(-1.5, 1.1, 2.0)); cam.shot(wy3(2.3, 1.8, 8.4), wy3(-1.5, 1.15, 1.8), 3.2);
        const off0 = march(d, k, fx, fz, 3.2).catch(() => {}); await stroll(d, hx, hz, 1.9, 4); await off0; k.vel.set(0, 0, 0); await turnTo(d, k, k.angleTo(P), 0.3); }
      camYaw = undefined; // behind him, down the yard at the man (he is out in the open now, the gate well behind the camera)
    } else { // a retry starts with the sword already in his hand
      P.wear('drifter'); P.place(...wy(0.8, 8.3), 1.6); guard.lie(CL.death, true); guard.dress(LOOKS.wayguardBare); drover.setVisible(false); caught.forEach((c, i) => roped(c, LINE[i]));
      for (const [x, z, f] of loot) { const e = G.spawn('raider', ...wy(x, z)); e.face = f; R.push(e); }
      playMusic('granite', { cross: 1, fade: 2 }); ui.fade(0, 0.8);
    }
    P.flashCol = [1, 0.15, 0.1]; G.cinematic = false; ui.cinematic(false); ui.letterbox(false); P.calm = false; P.face = P.angleTo(R[0]); cam.behind(camYaw); P.controlEnabled = true; G.freezeAI = false; for (const e of R) e.cd = rnd(1.4, 2.6); // from the west, looking across him to the stall: straight behind him is the gate's leaf, which filled a phone's screen (owner, Nov 2026)
    // It comes back to him (owner, Nov 2026: the sword in his hand is where the roll and the heavy blow
    // are taught, as things remembered). One raider comes for him while the others are still at the
    // goods; each skill, the first time he uses it, returns with a flash and its name. Once, not on a retry.
    if (!G.taughtWay) {
      const foe = R[0]; for (const e of R) e.hold = e !== foe; foe.spare = true; foe.turns = true; foe.cd = 2.6; P.lock = foe;
      // (Owner, 6 Dec 2026: striking forever was awkward, he was shoved into a corner, and a held raider got cut down where he
      // stood.) The lesson's man turns every strike aside on his blade (`turns`): sparks, no wound, hardly a shove; so the roll
      // and the heavy blow are what the fight asks for, and the heavy blow, once it is being taught, ends him. The two at the
      // goods watch him (they turn as he moves), and one he walks up to stops waiting and fights.
      const idle = d.every((dt) => { for (const e of R) if (e.hold && !e.dead) { e.turnTo(e.angleTo(P), 4, dt); if (e.hp < e.maxHp) e.hold = false; /* (only one he cuts: at 2.8 m a roll carried him into one, owner, 6 Dec 2026) */ } }); // (locked on to him for the player, this once: owner, 5 Dec 2026, the lock kept finding a raider the other way) // (2.6 s: the objective gets a moment to itself before his first swing brings the roll's tip; owner, 30 Nov 2026) (he can't be cut down until both have come back, so each is the objective in its turn)
      const back = async (name) => { SFX.learn(); ui.objective(''); ui.banner(name, 2.2); ui.hint(''); P.flashCol = [1, 0.8, 0.3]; P.flash = 0.9; G.slow = Math.max(G.slow, 0.5); shock(P.pos, 2, 0xffe2a0); await d.wait(1.1); P.flashCol = [1, 0.15, 0.1]; };
      // (Owner, 29 Nov 2026: the slowed tip came up the moment the sword was in his hand, before anyone had swung, so it read
      // as being told to roll before the fight had started.) Each tip now waits for the moment it is about. The objective
      // comes first and alone; the roll's tip comes as the raider winds up his first swing at him (the fight slows as the
      // blade comes, and lifts when he rolls); the heavy blow's as the raider is left open after a swing (recovering, or
      // parried). Either is a plain hint if its moment has not come in 12 s. Doing the thing untold passes too.
      // (Owner, Nov 2026.) Only a roll counts: a step back used to pass for one. A step back gets a nudge instead.
      const ROLL = 'Roll: hold a direction and press {d}', rolled = () => P.state === 'roll';
      G.wantRoll = true; ui.objective('Remember how to get clear of a blade'); let swung = false, rHint = false, stepped = false; const t0 = G.time;
      const rollWatch = d.every(() => {
        if (!swung && foe.state === 'wind' && P.state !== 'roll') { swung = true; ui.tip(ROLL, rolled); } // the blade is coming
        else if (!swung && foe.state !== 'wind' && foe.state !== 'strike' && G.time - t0 > 6 && P.dist(foe) < 3.2 && foe.cd > 0.3) foe.cd = 0.3; // close and nothing coming yet: he swings now, so the tip's moment always comes
        else if (!swung && !rHint && G.time - t0 > 12) { rHint = true; ui.hint(ROLL); } // (he has kept away from the raider altogether)
        if (P.state === 'back' && !stepped) { stepped = true; const s = 'That was a step back. To roll, hold a direction and press {d}'; if (G.focus) ui.tip(s, rolled); else ui.hint(s); } // (still slowed, if the blade is still coming)
      });
      await d.until(rolled); rollWatch(); G.wantRoll = false; await back('THE ROLL'); // (owner, 6 Dec 2026: the gap before the heavy blow was odd; it now follows at once, below) (owner, 16 Dec 2026: no thoughts any more, here or anywhere; the name and the gold flash say it has come back to him)
      const HEAVY = 'Hold {h} to wind up a heavy blow, then let go', heaving = () => P.state === 'wind' || (P.state === 'atk' && P.at && P.at.heavy); // (the fight comes back to speed as he starts it, so it lands in the opening)
      // (Owner, 30 Nov 2026: the tip often came up mid-combo, so in the slow motion he was still swinging strikes and holding
      // Heavy did nothing.) The tip waits until he has stopped striking for a moment, drops any strike still queued, and for
      // the length of the lesson (G.wantHeavy, player.js) Heavy pressed mid-combo is not turned into the bash and a Heavy
      // held as a strike ends starts the wind-up.
      ui.objective('Remember how to end it in one blow'); let opened = false, hHint = false, struck = -9; const t1 = G.time; G.wantHeavy = true; foe.spare = false; // (from here the heavy blow kills him)
      // (Owner, 6 Dec 2026: after the roll the heavy blow should come at once.) The swing he rolled under has left the raider
      // reeling: he is held off balance, and the heavy blow's tip comes right on the roll's name, while the opening is there.
      // (Half a second for the roll's name first, so the two are not on top of each other.)
      if (!foe.dead && P.dist(foe) < 7.5) { foe.stagDur = 3.2; foe.set('stagger'); foe.play(CL.stun, 0.12); foe.cd = 3.5; await d.wait(0.5);
        if (!foe.dead) { if (P.buf.a === 'l') P.buf.a = ''; opened = true; ui.tip(HEAVY, heaving); } }
      const openWatch = d.every(() => {
        if (P.state === 'atk' || (P.buf.a === 'l' && G.time - P.buf.t < 0.3)) struck = G.time;
        const open = (foe.state === 'recover' || foe.state === 'parried') && (P.state === 'loco' || P.state === 'parry' || G.time - t1 > 5) && P.dist(foe) < 4.5 && (G.time - struck > 0.35 || G.time - t1 > 5); // (after 5 s it comes mid-combo too: a player who never stops striking never got it; G.wantHeavy turns a held Heavy into the wind-up as the strike ends)
        if (!opened && open && G.time - t1 > 2) { opened = true; if (P.buf.a === 'l') P.buf.a = ''; ui.tip(HEAVY, heaving); } // (not on top of the roll's banner)
        else if (!opened && G.time - t1 > 3 && P.dist(foe) < 6 && foe.state !== 'wind' && foe.state !== 'strike') { opened = true; foe.stagDur = 3.2; foe.set('stagger'); foe.play(CL.stun, 0.12); foe.cd = 3.5; if (P.buf.a === 'l') P.buf.a = ''; ui.tip(HEAVY, heaving); } // (owner, 8 Dec 2026: struck a dozen times and the tip never came: strikes turned on his blade never leave him open. Three seconds in, he is left reeling and the tip comes)
        else if (!opened && !hHint && G.time - t1 > 12) { hHint = true; ui.hint(HEAVY); }
      });
      await d.until(() => foe.dead || (P.state === 'atk' && P.at && P.at.heavy && P.hitSet.size > 0)); openWatch(); G.wantHeavy = false; await back('THE HEAVY BLOW');
      G.taughtWay = true; foe.spare = false; foe.turns = false; idle(); for (const e of R) e.hold = false; await d.wait(1.6); // (as above)
    }
    ui.objective('Drive the raiders out of the yard');
    await d.until(() => live() === 0); await d.wait(0.9);
    // More of them, and quicker, with the light going.
    d.tween(8, (u) => L.setDawn(u * 0.45)).catch(() => {});
    // (Owner, 19 Nov 2026: they came in as one clump, and a few swings put the lot down.) They are tougher in the yard
    // (`TOUGH`), and come in twos, from both sides, a few seconds apart, with one over the wall.
    G.maxAtk = 2; G.spawn('runner', ...flank(1), TOUGH); G.spawn('raider', ...flank(1), TOUGH);
    await d.wait(1.6); await glance(d, ...wy(0, 14), { from: wy3(-5.5, 3.4, 2.5) }); // they are at the gate by the time the camera is
    await d.wait(4.5); G.spawn('raider', ...flank(-1), TOUGH); overWall(1);
    await d.wait(5); G.spawn('runner', ...flank(-1), TOUGH);
    await d.until(() => live() === 0); await d.wait(0.9);
    // The one who leads them.
    d.tween(8, (u) => L.setDawn(0.45 + u * 0.55)).catch(() => {});
    // (Owner, Nov 2026: the yard was a little easy.) Three may swing at once now, not two, and the leader is a fight
    // of his own: beaten to half he roars (`phase2`: quicker, chains oftener, less wait between blows) and calls two
    // more over the wall. No rush: that is the sergeant's, and the muster teaches it.
    const chief = G.spawn('chief', ...wy(-8.5, 17.5), TOUGH); G.spawn('raider', ...flank(-1), TOUGH); G.spawn('runner', ...flank(-1), TOUGH);
    chief.keep = true; const worn = makeBead().lit(0.35); worn.position.set(0, 0.3, 0.17); chief.rig.J.chest.add(worn); // at his throat, a bead of pale glass, faintly lit (the bead: see takeOut). His body is left lying, for what follows
    await d.wait(1.6); G.boss = chief; G.maxAtk = 3; // (no second look at the gate: owner, 2 Dec 2026, once is enough to know where they come from)
    d.wait(5).then(() => { if (!chief.dead) { G.spawn('raider', ...flank(1), TOUGH); G.spawn('runner', ...flank(1), TOUGH); } }, () => {});
    const rage = d.every(() => {
      if (chief.phase2 || chief.dead || chief.hp > chief.maxHp * 0.5 || G.freezeAI) return;
      chief.phase2 = true; chief.flash = 0.8; chief.cd = Math.min(chief.cd, 0.6); SFX.tele();
      ui.say('Raid leader', 'To me! Over the wall, all of you!', 3.2);
      overWall(-1); d.wait(0.7).then(() => overWall(1), () => {});
    });
    await d.until(() => live() === 0); rage(); G.maxAtk = 2;

    // The yard is quiet. A guard column comes in at the gate: an officer and two soldiers, who stop at what they see.
    ui.objective(''); ui.hint(''); G.boss = null; playMusic('well', { cross: 5, fade: 4 }); G.slow = 0.9; // the fighting's music goes out, and the yard's comes back under the officer
    await d.wait(2.2); await settled(d);
    P.controlEnabled = false; P.lock = null; P.calm = true; G.cinematic = true; ui.cinematic(true); G.freezeAI = true;
    // ---- The bead. The cord broke as the leader fell, and it lies in the dirt by him, faintly lit. Only the yard hand sees
    // it. He goes to it, kneels, and takes it; in his hand it goes dark. He looks about him: nobody saw. No words.
    if (!chief.gone) await findShard(d, chief, worn);
    // ---- The column (owner, 5 Dec 2026: it was choppy, and the talk jumped to conclusions). In his order, and held, not cut
    // line by line: they come in at the gate and stop at what they see, a man standing among the dead with a bloody blade;
    // "Hold"; what happened here; the drover, the one of them not tied, comes out from behind the cart and tells it; the
    // lieutenant puts it to him that stations have been opened from inside; the two still roped by the tower say he was
    // roped with them; and the lieutenant jumps to the one answer left: no yard hand fights like that, so he is a deserter.
    const off = new Extra(LOOKS.officer, ...wy(0.2, 19), PI), s1 = new Extra(LF(3, LOOKS.soldier), ...wy(-1.3, 21), PI), s2 = new Extra(LF(7, LOOKS.soldier), ...wy(1.2, 21.6), PI); // (the two who take his arms here walk him out at the muster: the same faces, LF(3) and LF(7))
    P.wet = 1; // the blade is red
    for (const c of caught) c.watch = null; // still on their knees, roped, by the tower
    drover.place(...wy(7.3, -4.6), -0.9); drover.stop(0.01); drover.watch = null; drover.lookP = 0.2; drover.sneak = 1; drover.setVisible(true); // down behind the cart's load, where he hid
    // 1. Wide, from the back of the yard: the dead, the yard hand walking out into the middle of it, and the column coming in at the arch.
    cam.shot(wy3(6.5, 4.4, -9.5), wy3(0, 1, 5)); cam.shot(wy3(5.5, 3.6, -7.5), wy3(0, 1.2, 6), 7);
    off.go(...wy(-0.5, 8.2), 2.0, PI); s1.go(...wy(-2.7, 10.2), 2.0, PI); s2.go(...wy(2.2, 10.6), 2.0, PI); // (wide of him, clear of the shot over his shoulder)
    await stroll(d, ...wy(0.4, 2.8), 2.2, 6);
    if (Math.hypot(P.pos.x - wy(0.4, 2.8)[0], P.pos.z - wy(0.4, 2.8)[1]) > 1) P.place(...wy(0.4, 2.8), 0); // something was in his way: the next cut covers it
    await turnTo(d, P, 0, 0.5);
    { const t0 = G.time; await d.until(() => off.fixed || G.time - t0 > 8); }
    off.watch = P; s1.watch = P; s2.watch = P;
    // 2. What they see: over the lieutenant's shoulder, down the yard at him, the bodies about him and the blade in his hand.
    { const dx = P.pos.x - off.pos.x, dz = P.pos.z - off.pos.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, sx = -uz, sz = ux;
      const look = [P.pos.x, 1.15, P.pos.z]; cam.shot([off.pos.x - ux * 2.4 + sx * 1.0, 1.75, off.pos.z - uz * 2.4 + sz * 1.0], look, 0, { lens: 0.85 }); cam.shot([off.pos.x - ux * 2.1 + sx * 0.95, 1.72, off.pos.z - uz * 2.1 + sz * 0.95], look, 6, { lens: 0.85 }); } // (his shoulder at the edge of frame, not filling it)
    await d.wait(1.2);
    // "Hold!" goes by: the soldiers' hands go to their swords, which says it. Nobody asks what happened; the drover can't wait to be asked.
    await pass(d, 'Lieutenant', 'Hold! Stay where you are!');
    // 3. The drover: one held two-shot from the yard's west side, the cart and the yard hand both in it. He is up from behind the
    // load before anyone speaks to him and comes round the cart at a stumbling run, hands up and open (begging them not to cut
    // him down too), and pours it out to the lieutenant the moment he stops; on "he took up the guard's sword" his arm goes out
    // at the yard hand, his face still on the officer. (Owner, 6 Dec 2026: desperate, and he should point.)
    // On a phone held upright the two of them are too far apart for one frame (owner, 6 Dec 2026: the drover was cut off at
    // the edge): there the shot is his alone, from the same side, a longer lens on where he comes to stand.
    if (innerWidth < innerHeight) { const look = wy3(4.9, 1.3, -1.9);
      cam.shot(wy3(-1.6, 1.7, -5.0), look, 0, { lens: 0.75 }); cam.shot(wy3(-1.1, 1.65, -4.6), look, 9, { lens: 0.75, ease: 'io' }); }
    else { const mx = (P.pos.x + wy(4.9, -1.9)[0]) / 2, mz = (P.pos.z + wy(4.9, -1.9)[1]) / 2, look = [mx, 1.25, mz];
      cam.shot(wy3(-3.6, 1.75, -4.2), look, 0, { lens: 0.8 }); cam.shot(wy3(-3.0, 1.7, -3.4), look, 9, { lens: 0.72, ease: 'io' }); } // (it closes in as he comes, to his face and his arm when he points)
    await d.wait(0.3);
    await d.tween(0.45, (u) => { drover.sneak = 1 - u; drover.lookP = 0.2 * (1 - u); drover.plead = u; });
    drover.unbound = true; drover.go(...wy(5.6, -2.8), 2.4); await d.wait(0.45); drover.go(...wy(4.9, -1.9), 2.6); drover.watch = off;
    { const t0 = G.time; await d.until(() => drover.fixed || G.time - t0 > 4); } drover.unbound = false; drover.pant = 1;
    const aim = () => wrap(drover.angleTo(off) - drover.angleTo(P)); // how far his head turns back to the officer while he points
    await d.talk([['Drover', "Raiders, sir! They cut the guard down and roped the others, to take them. Then he took up the guard's sword, and... I don't know what I saw.", () => {
      d.wait(1.3).then(() => { drover.watch = P; return d.tween(0.35, (u) => { const e = u * u * (3 - 2 * u); drover.plead = 1 - e; drover.point = e; drover.lookY = aim() * 0.75 * e; }); }).catch(() => {}); }]]);
    drover.watch = off; d.tween(0.6, (u) => { drover.point = Math.max(0, drover.point - u); drover.plead = Math.min(drover.plead, 1 - u); drover.lookY *= 1 - u; }).catch(() => {}); // the arm comes down; he stands there heaving
    // 4. The challenge, on the lieutenant: one shot for everything he says until somebody else speaks.
    const onOfficer = (dur) => { cam.shot(wy3(1.5, 1.55, 5.4), [off.pos.x, 1.5, off.pos.z]); cam.shot(wy3(1.3, 1.55, 5.8), [off.pos.x, 1.5, off.pos.z], dur); };
    onOfficer(7);
    await d.talk([['Lieutenant', "Two stations were opened from the inside this month. And here's the yard hand: the last man standing, with a sword in his hand."]]);
    // 5. The two still roped by the tower: a two-shot of them from in front, on their knees, the soldier standing over them.
    { const a = caught[0].pos, b = caught[1].pos, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, look = [mx, 0.95, mz];
      // (Owner, 6 Dec 2026: the two of them swivelled round on their knees together.) Kneeling, only their heads come round to him, one after the other.
      caught.forEach((c, i) => d.wait(i * 0.55).then(() => { const y = clamp(wrap(c.angleTo(off) - c.face), -1.1, 1.1); return d.tween(0.55, (u) => { const e = u * u * (3 - 2 * u); c.lookY = y * e; c.lookP = -0.1 * e; }); }).catch(() => {}));
      const k = innerWidth < innerHeight ? 1.45 : 1; // (further back on an upright phone, so both of them are in it)
      cam.shot([mx + 2.3 * k, 1.35, mz - 2.3 * k], look, 0, { lens: 0.9 }); cam.shot([mx + 2.1 * k, 1.3, mz - 2.0 * k], look, 7, { lens: 0.9 }); }
    await d.wait(0.5);
    await d.talk([['Carter', 'He was roped with us, sir! They were taking him too.']]);
    await pass(d, 'Keeper', "He was on his knees right here. ...Then he wasn't.");
    // 6. The conclusion, on the lieutenant: the alibi only makes it worse.
    onOfficer(6);
    s1.go(...wy(-4.3, 7.9), 1.6, 0); // and the soldier cuts them loose, under this shot (in theirs he walked across the lens): one, then the other; he bends to each, the rope comes away, and the man gets up off his knees in his own time
    const freed = (async () => { const t0 = G.time; await d.until(() => s1.fixed || G.time - t0 > 4); s1.watch = null;
      for (const c of caught) { await turnTo(d, s1, s1.angleTo(c), 0.3); await d.tween(0.35, (u) => { s1.sneak = 0.5 * u; }); await d.wait(0.3);
        if (c.rope) c.rope.removeFromParent(); const y0 = c.lookY || 0; c.play(C(0.9, [0.3, KNELT], [0.9, PZ.d1]), 0.25); d.tween(0.6, (u) => { c.lookY = y0 * (1 - u); c.lookP = -0.1 * (1 - u); }).catch(() => {});
        d.wait(0.9).then(() => { c.stop(0.7); return d.wait(0.9); }).then(() => { c.watch = off; }).catch(() => {});
        await d.tween(0.3, (u) => { s1.sneak = 0.5 * (1 - u); }); }
    })().catch(() => { s1.sneak = 0; });
    await d.talk([['Lieutenant', "Then no yard hand fights like that. You're a soldier, and you've run from somewhere."]]); // (draft: the charge the muster answers)
    await freed; s1.go(P.pos.x - 1.3, P.pos.z + 0.9, 2.0); s2.go(P.pos.x + 1.3, P.pos.z + 0.9, 2.0); s1.watch = P; s2.watch = P; // the two soldiers close in on either side of him
    cam.shot(wy3(-3.2, 2.2, 0.2), [P.pos.x, 1.3, P.pos.z + 1]); cam.shot(wy3(-3.0, 2.0, 0.6), [P.pos.x, 1.3, P.pos.z + 1], 5);
    { const t0 = G.time; await d.until(() => (s1.fixed && s2.fixed) || G.time - t0 > 5); } await d.wait(0.2); // let them reach him
    await pass(d, 'Lieutenant', 'Put it down.');
    { const fx = Math.sin(P.face), fz = Math.cos(P.face); // square in front of him, between the two soldiers at his shoulders (from off to one side, one of their helms filled the frame)
      cam.shot([P.pos.x + fx * 3.3, 1.7, P.pos.z + fz * 3.3], [P.pos.x, 0.95, P.pos.z]); cam.shot([P.pos.x + fx * 3.0, 1.65, P.pos.z + fz * 3.0], [P.pos.x, 1.0, P.pos.z], 4); }
    await d.wait(0.3);
    // (audit) and he does: down on a bend, the dead guard's sword and shield laid on the ground at his feet, and up again with empty hands
    let laid = null;
    { P.state = 'cine'; P.play(C(0.1, [0, pose({ spine: [0.75], chest: [0.25], neck: [0.2], shR: [-0.8, 0, 0.1], elR: [-0.25], thR: [-0.5], thL: [-0.5], knR: [0.7], knL: [0.7] })]), 0.5); await d.wait(0.65);
      // (Owner, 6 Dec 2026: what lay on the ground was not what he had carried.) The sword and shield laid down are copies of the ones in his hands, made before he is re-dressed.
      const g = new T.Group(), flat = (src, x, y, z, ry) => { const h = new T.Group(), inner = new T.Group(); for (const ch of src.children) if (ch.isMesh) { const c = ch.clone(); c.traverse((q) => { if (q.isMesh) { q.material = q.material.clone(); q.castShadow = true; } }); inner.add(c); }
        inner.rotation.z = PI / 2; h.add(inner); h.position.set(x, y, z); h.rotation.y = ry; g.add(h); }; // (on its flat: the blade's edge and the shield's face are along x in their joints)
      flat(P.rig.wTip.parent, 0, 0.02, 0, 0); flat(P.rig.J.shield, -0.5, 0.04, 0.2, 0.5); g.position.set(P.pos.x + Math.sin(P.face) * 0.55, 0.02, P.pos.z + Math.cos(P.face) * 0.55); g.rotation.y = P.face + 1.2; G.scene.add(g); laid = g;
      P.wear('labourer'); SFX.top(); P.play(C(0.1, [0, pose({ spine: [0.75], chest: [0.25], neck: [0.2], thR: [-0.5], thL: [-0.5], knR: [0.7], knL: [0.7] })]), 0.05); await d.wait(0.5); P.stop(0.6); await d.wait(0.9); P.state = 'loco'; }
    await d.talk([['Yard hand', 'There is no army I ran from.']]); // (true, and he can't say why: his war never happened)
    // No answer. The lieutenant looks at him a long moment, and the two soldiers take him by the arms: that is "hold him".
    // (The order to find out what he is was given here and again at the muster; it is said once, there.)
    onOfficer(5); await d.wait(1.8);
    { const a = P.face, rx = Math.cos(a), rz = -Math.sin(a); const k = (s1.pos.x - P.pos.x) * rx + (s1.pos.z - P.pos.z) * rz > 0 ? 1 : -1; /* each on the side he is already on */ P.fixed = true; /* (owner, 6 Dec 2026: coming in to take his arms they shouldered him back a step) */ const gap = P.radius + s1.radius + 0.2; /* (just outside where the figures are pushed apart: nearer, they could never reach the mark and walked on the spot beside him) */ s1.go(P.pos.x + k * rx * gap, P.pos.z + k * rz * gap, 1.4); s2.go(P.pos.x - k * rx * gap, P.pos.z - k * rz * gap, 1.4); }
    cam.shot(wy3(-0.6, 2.0, 6.4), [P.pos.x, 1.2, P.pos.z]); cam.shot(wy3(-0.5, 2.3, 6.9), [P.pos.x, 1.2, P.pos.z], 4);
    { const t0 = G.time; await d.until(() => (s1.fixed && s2.fixed) || G.time - t0 > 3); }
    for (const sx of [s1, s2]) { sx.watch = null; d.tween(0.4, (u) => { sx.face = sx.angleTo(P); sx.point = 0.5 * u; }).catch(() => {}); } // a hand on each arm
    await d.wait(0.6); ui.fade(1, 1.6); await d.wait(1.8); P.fixed = false; if (laid) G.scene.remove(laid); if (dropped) G.scene.remove(dropped);
  },
});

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
