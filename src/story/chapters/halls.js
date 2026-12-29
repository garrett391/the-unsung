// The 'halls' chapter. Moved whole from mission.js; what several chapters share is in helpers.js.
import * as T from 'three';
import { G } from '../../core/game.js';
import { SFX, playMusic, preloadMusic } from '../../core/audio.js';
import { PI, rnd, clamp, wrap } from '../../core/util.js';
import { ui } from '../../ui/hud.js';
import { cam } from '../../world/camera.js';
import { HALLS } from '../../world/halls.js';
import { PZ, C, P as pose, eClip } from '../../actors/anim.js';
import { FX, blood } from '../../gfx/fx.js';
import { toon } from '../../gfx/materials.js';
import { ready } from '../../actors/char.js';
import { lookOf } from '../../actors/enemy.js';
import { Extra } from '../../actors/extra.js';
import { LOOKS } from '../../actors/data.js';
import { stage, live, faceTo, march, stroll, turnTo, settled, hx, hx3, learned } from '../helpers.js';

// ---- The dying knight. (Owner, 27 Dec 2026: "have some way of showing the hallway soldier as wounded so it makes sense they die right
// after", and her lines in two and not three.) Blood on red armour is not seen from where we stand, so what is seen is the end of a guard's
// blade, broken off in her side, her hand shut on the root of it; and she dies in the shot, not after it.
// How she sits: her weight on the wall, her head hung; lifted to him, which she cannot keep up; sunk between two breaths; and gone.
const HURT = pose(
  {
    neck: [0.62, -0.05, 0.2],
    spine: [0.24, 0, 0.07],
    chest: [0.16, 0, 0.05],
    shL: [-0.12, -0.35, 0.12],
    elL: [-1.32],
    haL: [0.15],
    shR: [0.28, 0, -0.36],
    elR: [-0.12],
  },
  PZ.sit,
);
const LIFTED = pose({ neck: [-0.16, -0.14, 0.06], spine: [0.06, 0, 0.05], chest: [0.02, 0, 0.03] }, HURT),
  SUNK = pose({ neck: [0.72, -0.04, 0.12], spine: [0.32, 0, 0.09], chest: [0.24, 0, 0.06] }, HURT),
  HALF = pose({ neck: [0.22, -0.12, 0.16], spine: [0.24, 0, 0.09], chest: [0.16, 0, 0.05] }, HURT),
  SLIPPED = pose({ neck: [0.45, -0.05, 0.14], shL: [0.2, -0.05, 0.2], elL: [-0.12], haL: [0.1] }, SUNK), // (the hand off the glass, and down on the stone)
  GONE = pose(
    { neck: [0.98, 0.04, 0.12], spine: [0.42, 0, 0.12], chest: [0.3, 0, 0.08], shL: [-0.3, -0.05, 0.2] },
    SLIPPED,
  ); // (her chin on her breastplate)
// A hand and a half of a guard's blade, snapped, bloody at the root. Its glass is dull: lit glass is somebody watching.
let STUCK = null; // (made once: a chapter begun again wears the same one)
const stuckBlade = () => {
  if (STUCK) return new T.Mesh(...STUCK);
  const pos = [],
    col = [],
    ix = [],
    GLASS = new T.Color(0xb4d6cd),
    BLOOD = new T.Color(0x3a090b),
    c = new T.Color();
  // rings along it: how far out, half its width, half its thickness, how bloody
  const rows = [
    [-0.05, 0.028, 0.01, 1],
    [0.0, 0.028, 0.01, 1],
    [0.12, 0.028, 0.009, 0.85],
    [0.18, 0.027, 0.009, 0.1],
    [0.34, 0.025, 0.008, 0],
  ];
  const quad = (a, b, u, v) => {
    const n = pos.length / 3;
    for (const [p, k] of [
      [a, u],
      [b, u],
      [a, v],
      [b, v],
    ]) {
      pos.push(...p[k === u ? 0 : 1]);
      c.copy(GLASS).lerp(BLOOD, k);
      col.push(c.r, c.g, c.b);
    }
    ix.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  };
  // its four faces, each flat, from ring to ring; the break runs across it aslant, one edge longer
  const at = ([z, w, t], k) => {
    const last = z > 0.3;
    return [
      [w, 0, z + (last ? 0.05 : 0)],
      [0, t, z + (last ? 0.01 : 0)],
      [-w, 0, z - (last ? 0.045 : 0)],
      [0, -t, z + (last ? 0.01 : 0)],
    ][k % 4];
  };
  for (let i = 0; i + 1 < rows.length; i++)
    for (let k = 0; k < 4; k++)
      quad(
        [at(rows[i], k), at(rows[i + 1], k)],
        [at(rows[i], k + 1), at(rows[i + 1], k + 1)],
        rows[i][3],
        rows[i + 1][3] - 1e-4,
      );
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  STUCK = [g, toon(0xffffff, { vertexColors: true, side: T.DoubleSide, emissive: 0x1c2b29 })];
  return new T.Mesh(...STUCK);
};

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
    K.play(C(0.1, [0, HURT]), 0.01);
    const stuck = stuckBlade();
    stuck.frustumCulled = false; // (drawn under the first black, wherever he looks: no shader of its own loads in view)
    stuck.position.set(0.09, 0.01, 0.17);
    stuck.rotation.set(-0.72, 0.1, 0.5);
    K.rig.breast.add(stuck);
    const torch = (k) => L.torchUp(...hx(-2.6, -22.5), k); // (the one by her)
    torch(1);
    let breath = 1; // short, and never two alike; none once she is dead
    d.every(() => {
      K.pant = breath * (0.75 + 0.35 * Math.sin(G.time * 1.3) + 0.25 * Math.sin(G.time * 2.9));
      K.idle.k = 0.8 * breath;
    });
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
    const kz = -25.2,
      s = P.pos.z >= K.pos.z ? 1 : -1; // he goes straight to her and stops on the side he came from (he used to walk round to her far side); the camera takes the other side
    FX.stains.add(...hx(-2.72, kz - 0.1), 0.6, 900, 0, null, 60);
    FX.stains.add(...hx(-2.45, kz - 0.22 * s), 0.34, 900, 14, null, 5); // (and some of it fresh, still spreading)
    const tall = innerWidth < innerHeight,
      by = tall ? 0.6 : 0; // (an upright phone looks a little to his side, or he is cut in half by its edge)
    cam.shot(hx3(1.5, 1.5, kz - 2.8 * s), hx3(-2.4, 0.8, kz + (0.4 + by) * s));
    cam.shot(hx3(0.7, 1.2, kz - 1.9 * s), hx3(-2.5, 0.8, kz + (0.5 + by) * s), 7); // she is in the front of the shot, and he comes to stand beyond her
    await stroll(d, ...hx(-1.5, kz + 1.25 * s), 1.6, 5);
    await turnTo(d, P, P.angleTo(K), 0.4);
    // Close, from her side: her helm, and the glass standing out of her below it. Her head comes up at the second try.
    // On a wide screen the blood under her too.
    const lens = tall ? 1 : 0.92,
      at = hx3(-2.8, 0.62, kz + 0.05 * s);
    torch(2.6);
    cam.shot(hx3(-1.35, 0.98, kz - 1.3 * s), at, 0, { lens });
    cam.shot(hx3(-1.55, 0.92, kz - 1.12 * s), at, 15, { lens, ease: 'linear' });
    K.play(C(1.5, [0.45, HALF], [0.75, SUNK], [1.5, LIFTED]), 0.2);
    await d.wait(1.5);
    await d.talk([
      ['Knight', 'You came. ...We all cut him. Three times I watched him get up again.'], // (draft)
    ]);
    K.play(C(1.9, [0.8, SUNK], [1.2, SUNK], [1.9, HALF]), 0.2);
    await d.wait(1.7);
    await d.talk([
      ['Knight', '...The Door. Put him through it. ...Shut it.'], // (draft; audit: she is dying, not briefing him)
    ]);
    // Her hand comes off the glass, and her head goes down.
    K.play(C(2.4, [0.9, SLIPPED], [1.1, SLIPPED], [2.2, GONE, 'i']), 0.2);
    await d.wait(1.0);
    await d.tween(1.0, (u) => (breath = 1 - u));
    await d.wait(1.2);
    // Below them the guard come back up. (Owner, 28 Dec 2026: there was a boom here, with a shake, "to indicate that a door closed or
    // something?". It was the cue they rose at, from when nobody saw them. Now it is quiet, and then there are feet on the stone, off to
    // both sides and coming nearer; the next shot shows whose.)
    // (Owner, 3 Dec 2026: sometimes they reached him while she was still talking.) They are held in the side passages, out of
    // sight, until the shot down to the rotunda, and come out into it there; he has control a few seconds before they reach him.
    const back = [
      [9.0, -38],
      [-9.4, -38.4],
      [10.4, -37.2],
    ].map(([x, z]) => {
      const e = G.spawn('glassguard', ...hx(x, z));
      e.hold = true;
      return e;
    });
    for (const [t, v] of [
      [0.2, 0.05],
      [0.34, 0.07],
      [0.2, 0.09],
      [0.34, 0.12],
      [0.22, 0.14],
    ]) {
      await d.wait(t);
      SFX.step('gravel', v, 0.8);
    }
    torch(1);
    // They come out into it as he bows to her: no line says so any more.
    back.forEach((e, i) => {
      march(d, e, ...hx([3.2, -3.4, 5.4][i], [-37.4, -37.8, -36.4][i]), 2.6).catch(() => {});
    });
    {
      const x = P.pos.x + (tall ? 0.35 : 0.7),
        z = P.pos.z + 5.75,
        to = hx3(tall ? -0.9 : 0, 0.6, -33); // (an upright phone: he and she are both in it, on the left)
      cam.shot([x, 3.3, z], to);
      cam.shot([x + 0.1, 3.25, z - 0.4], to, 2.5);
    } // from behind him and above, down to the rotunda: he is in the shot, low on the left, so the thought that follows is over his head (owner, 29 Nov 2026)
    // (Director's audit, Dec 2026, item 8: the thoughts are cut to four, and the rest are staged.) He used to think "Gone.
    // ...The Door, then." Now: his head stays bowed to her a beat too long; then it comes up, and he turns to the way down.
    P.lookY = clamp(wrap(P.angleTo(K) - P.face), -0.9, 0.9);
    P.lookP = 0.6;
    await d.wait(2.3);
    P.lookP = 0;
    P.lookY = 0;
    await d.wait(0.5);
    await d.wait(0.5);
    await turnTo(d, P, PI, 0.8);
    await d.wait(0.3);
    G.cinematic = false;
    ui.cinematic(false);
    P.calm = false;
    P.face = PI;
    cam.behind();
    P.controlEnabled = true;
    G.quiet = false;
    // (let go only now: he has a few seconds before they reach him)
    for (const e of back) {
      e.hold = false;
      e.cd = rnd(1.2, 2.0);
    }
    ui.objective('Cut your way down to the vault');
    await d.until(() => left() === 0);
    // The rotunda: they come out of the side passages, twice.
    await d.until(() => south(-33.5));
    G.maxAtk = 2;
    // The camera shows it once, and by the shortest way (owner, 29 Dec 2026: "a little dizzying ... it should take into account the
    // direction the hero is standing so it focus on the nearest door"). It used to fly to one spot by the west wall and look at the
    // east passage wherever he stood, and back again: as much as 300 degrees, past his head. Now the two of them come out of the
    // passage that is nearest to where he is looking, the play camera comes round him to it, once, and stays there.
    // (If he has followed the last of them into a passage, they wait till he is out of it: they would come out on top of him, and a
    // camera can't turn in there.)
    const out = () => d.until(() => Math.abs(P.pos.x - HALLS.x) < 6.2 || Math.abs(P.pos.z - HALLS.z + 38) > 2.6);
    await d.wait(0.35);
    await out();
    const show = stair[0].hold;
    if (show) await settled(d);
    const mouth = (s) => hx(7.4 * s, -38),
      off = (s) => Math.abs(wrap(cam.yaw - Math.atan2(P.pos.x - mouth(s)[0], P.pos.z - mouth(s)[1]))),
      s1 = off(1) <= off(-1) ? 1 : -1;
    G.spawn('glassguard', ...hx(11.6 * s1, -38));
    G.spawn('glassguard', ...hx(11.0 * s1, -37.2));
    G.spawn('glassshield', ...hx(-11.6 * s1, -38));
    if (show) await faceTo(d, ...mouth(s1));
    await d.until(() => left() === 0);
    await d.wait(0.8);
    await out();
    G.spawn('glassguard', ...hx(-11.6 * s1, -38));
    G.spawn('glassguard', ...hx(-11.0 * s1, -38.8));
    G.spawn('glassshield', ...hx(11.6 * s1, -38));
    G.spawn('glassguard', ...hx(11.0 * s1, -37.2));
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
