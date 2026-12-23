// The 'halls' chapter. Moved whole from mission.js; what several chapters share is in helpers.js.
import * as T from 'three';
import { G } from '../../core/game.js';
import { SFX, playMusic, preloadMusic } from '../../core/audio.js';
import { PI, rnd, clamp, wrap } from '../../core/util.js';
import { ui } from '../../ui/hud.js';
import { cam } from '../../world/camera.js';
import { HALLS } from '../../world/halls.js';
import { PZ, C, P as pose, eClip } from '../../actors/anim.js';
import { blood } from '../../gfx/fx.js';
import { ready } from '../../actors/char.js';
import { lookOf } from '../../actors/enemy.js';
import { Extra } from '../../actors/extra.js';
import { LOOKS } from '../../actors/data.js';
import { stage, live, glance, stroll, turnTo, settled, hx, hx3, learned } from '../helpers.js';

stage('halls', {
  checkpoint: true,
  async run(d) {
    ui.fade(1, 0);
    G.resetWorld({ site: 'halls', player: [...hx(0, -0.4), PI], corin: null, quiet: true }); // (quiet until the knight is dead: audit item 11)
    const P = G.player,
      L = G.level;
    G.cinematic = true;
    ui.cinematic(true);
    P.controlEnabled = false;
    P.calm = true;
    G.maxAtk = 1;
    preloadMusic('blade', 'sealed');
    ready(lookOf('glassshield')); // (he comes out into the rotunda, in view)
    const K = new Extra(LOOKS.knight, ...hx(-2.95, -25.2), PI / 2);
    K.play(C(0.1, [0, PZ.sit]), 0.01);
    const F = G.spawn('glassguard', ...hx(0.6, -13.4), { spare: true });
    F.hold = true; // the first of them, standing over a soldier who is down and not yet dead
    const V = new Extra(LOOKS.line, ...hx(1.25, -14.45), 2.4);
    V.dead = true;
    V.play(C(0.1, [0, PZ.down]), 0.01);
    F.face = F.angleTo(V);
    const plead = pose({ shL: [-1.25, 0, 0.45], elL: [-0.9], neck: [-0.35, 0.3, 0], chest: [-0.12] }, PZ.down),
      chop = eClip('over', 0.9, 1.3);
    const stair = [
      G.spawn('glasswarden', ...hx(0, -55.0)),
      G.spawn('glassguard', ...hx(-1.4, -53.4)),
      G.spawn('glassguard', ...hx(1.4, -53.7)),
    ];
    for (const e of stair) {
      e.hold = true;
      e.face = 0;
    } // and the last, at the head of the stair from the start: far off, against the Door's light
    const left = () => G.enemies.filter((e) => !e.dead && !e.hold).length,
      south = (z) => P.pos.z < HALLS.z + z;
    const loose = d.every(() => {
      if (stair[0].hold && south(-46.8)) {
        for (const e of stair) {
          e.hold = false;
          e.cd = rnd(1, 2);
        }
        G.boss = stair[0];
        G.maxAtk = 2;
      }
    });
    // He comes down into the gallery, seen from the floor among the dead.
    cam.shot(hx3(1.9, 0.55, -8.6), hx3(-0.2, 1.5, -1.5));
    cam.shot(hx3(1.5, 0.8, -7.6), hx3(-0.1, 1.45, -2.5), 6);
    ui.fade(0, 2.6);
    playMusic('blade', { cross: 2.5, fade: 3 }); // (owner, Nov 2026) the fight's music from the moment he is in the halls: it used to wait for the knight to die
    await d.wait(1.0);
    await stroll(d, ...hx(0, -3.8), 1.4, 6);
    // Down the gallery, one of the Usurper's guard is finishing a man off. (Shown, so the first foe is already someone to stop.)
    cam.shot(hx3(-1.9, 1.2, -9.4), hx3(0.9, 0.9, -14.0));
    cam.shot(hx3(-1.6, 1.1, -10.2), hx3(0.9, 0.8, -14.0), 4);
    V.play(C(0.7, [0.7, plead]), 0.2);
    await d.wait(0.6);
    F.play(chop, 0.2);
    SFX.tele();
    await d.wait(0.9);
    SFX.swing(0.5);
    await d.wait(0.12);
    {
      const at = new T.Vector3(V.pos.x, 0.35, V.pos.z),
        dir = new T.Vector3(V.pos.x - F.pos.x, 0, V.pos.z - F.pos.z).normalize();
      SFX.big();
      blood(at, dir, 2, true, F);
      V.flash = 0.8;
      V.play(C(0.5, [0.12, pose({ chest: [-0.3], neck: [-0.5] }, PZ.down), 'o'], [0.5, PZ.down]), 0.04);
    }
    await d.wait(1.5);
    F.stop(0.4);
    await d.wait(0.4);
    G.cinematic = false;
    ui.cinematic(false);
    P.calm = false;
    cam.behind();
    P.controlEnabled = true;
    ui.objective('Find the way down to the vault');
    L.goal(...hx(0, -56.3)); // (the pointer, no beam)
    // The first guard turns from his work and comes on. The shield, once (not again on a retry): he can't be killed until two of his
    // swings have been stopped, and then a tip says what stopping them costs.
    await d.until(() => P.dist(F) < 8.5 || F.hp < F.maxHp);
    turnTo(d, F, F.angleTo(P), 0.5).catch(() => {});
    const beaten = () => F.hp <= 1;
    if (!G.taughtDoor) {
      let n = 0;
      const off = G.on((k, e) => {
        if (k === 'struck' && (e.result === 'block' || e.result === 'parry')) n++;
      });
      F.hold = false;
      F.cd = 1.0; // the shield stops blows from the front only, so a player not yet locked is told to lock as well
      if (P.lock === F)
        ui.tip('Hold {b} to raise your shield', () => P.guarding, 2.6); // (2.6 s at the least: owner, 2 Dec 2026, it was gone the moment the shield came up and felt rushed)
      else ui.tip('Lock on ({k}) and hold {b} to raise your shield', () => P.guarding && P.lock === F, 2.6);
      await d.until(() => n >= 2 || beaten());
      off();
      G.taughtDoor = true;
      if (n >= 2 && !G.auto) learned(d, 'Shield');
      const tip = 'Every blow your shield stops costs stamina';
      if (n >= 2) ui.tip(tip);
      else ui.hint('');
      d.wait(6).then(
        () => {
          if (ui._hint === tip) ui.hint('');
        },
        () => {},
      ); // (not shown if he was beaten down without a block)
    }
    F.hold = false;
    F.spare = false;
    await d.until(() => F.dead);
    // Further down, someone is still alive.
    await d.until(() => south(-22.2));
    await settled(d);
    P.controlEnabled = false;
    P.lock = null;
    P.calm = true;
    G.cinematic = true;
    ui.cinematic(true);
    ui.objective('');
    K.play(C(1.0, [1.0, PZ.sitUp]), 0.2);
    const kz = -25.2,
      s = P.pos.z >= K.pos.z ? 1 : -1; // he goes straight to her and stops on the side he came from (he used to walk round to her far side); the camera takes the other side
    cam.shot(hx3(1.5, 1.5, kz - 2.8 * s), hx3(-2.4, 0.8, kz + 0.4 * s));
    cam.shot(hx3(0.7, 1.2, kz - 1.9 * s), hx3(-2.5, 0.8, kz + 0.5 * s), 7); // she is in the front of the shot, and he comes to stand beyond her
    await stroll(d, ...hx(-1.5, kz + 1.25 * s), 1.6, 5);
    await turnTo(d, P, P.angleTo(K), 0.4);
    await d.talk([
      ['Knight', 'You came. ...Then one of us can still reach him.'],
      ['Knight', 'We all cut him. He bled like a man, and got up again. Three times I watched him not die.'],
    ]);
    cam.shot(hx3(-0.5, 1.0, kz - 1.0 * s), hx3(-2.85, 0.9, kz));
    cam.shot(hx3(-0.8, 0.95, kz - 0.8 * s), hx3(-2.85, 0.9, kz), 6); // close on her
    await d.talk([
      ['Knight', '...The Door. Put him through it. ...Shut it.'], // (draft; audit: she is dying, not briefing him)
    ]);
    // Below them the glass answers, and the guard come back up.
    SFX.boom();
    G.shake = 0.2;
    L.flare = 0.55;
    // (Owner, 3 Dec 2026: sometimes they reached him while she was still talking.) They are held in the side passages, out of
    // sight, until the shot down to the rotunda, and come out into it there; he has control a few seconds before they reach him.
    const back = [
      [11.6, -38],
      [-11.6, -38.4],
      [11.0, -37.2],
    ].map(([x, z]) => {
      const e = G.spawn('glassguard', ...hx(x, z));
      e.hold = true;
      return e;
    });
    await d.wait(0.7);
    await d.talk([['Knight', 'Go. They are coming back up.']]);
    K.play(C(1.6, [1.6, PZ.sitDead]), 0.2);
    {
      const x = P.pos.x + 0.7,
        z = P.pos.z + 5.75;
      cam.shot([x, 3.3, z], hx3(0, 0.6, -33));
      cam.shot([x + 0.1, 3.25, z - 0.4], hx3(0, 0.6, -33), 2.5);
    } // from behind him and above, down to the rotunda: he is in the shot, low on the left, so the thought that follows is over his head (owner, 29 Nov 2026)
    // (Director's audit, Dec 2026, item 8: the thoughts are cut to four, and the rest are staged.) He used to think "Gone.
    // ...The Door, then." Now: his head stays bowed to her a beat too long; then it comes up, and he turns to the way down.
    P.lookY = clamp(wrap(P.angleTo(K) - P.face), -0.9, 0.9);
    P.lookP = 0.4;
    await d.wait(2.3);
    P.lookP = 0;
    P.lookY = 0;
    await d.wait(0.5);
    await d.wait(0.5);
    for (const e of back) {
      e.hold = false;
      e.cd = rnd(1.2, 2.0);
    }
    await turnTo(d, P, PI, 0.8);
    await d.wait(0.3); // (the guards are let go as his head comes up, so he still has control a few seconds before they reach him)
    G.cinematic = false;
    ui.cinematic(false);
    P.calm = false;
    P.face = PI;
    cam.behind();
    P.controlEnabled = true;
    G.quiet = false;
    ui.objective('Cut your way down to the vault');
    await d.until(() => left() === 0);
    // The rotunda: they come out of the side passages, twice.
    await d.until(() => south(-33.5));
    G.maxAtk = 2;
    G.spawn('glassguard', ...hx(11.6, -38));
    G.spawn('glassguard', ...hx(11.0, -37.2));
    G.spawn('glassshield', ...hx(-11.6, -38));
    if (stair[0].hold) await glance(d, ...hx(7.4, -38), { from: hx3(-3.5, 3.0, -33.5) });
    await d.until(() => left() === 0);
    await d.wait(0.8);
    G.spawn('glassguard', ...hx(-11.6, -38));
    G.spawn('glassguard', ...hx(-11.0, -38.8));
    G.spawn('glassshield', ...hx(11.6, -38));
    G.spawn('glassguard', ...hx(11.0, -37.2));
    // (owner, 6 Dec 2026: the camera turned to every wave; once is enough, and the second comes without it)
    await d.until(() => left() === 0);
    // The head of the stair.
    ui.objective('Go down to the vault');
    L.marker(...hx(0, -56.3));
    await d.until(() => live() === 0 && Math.hypot(P.pos.x - hx(0, -56.3)[0], P.pos.z - hx(0, -56.3)[1]) < 1.7);
    loose();
    L.marker(null);
    ui.objective('');
    G.boss = null;
    P.controlEnabled = false;
    ui.fade(1, 1.3);
    await d.wait(1.5);
  },
});
