// The 'door' chapter. Moved whole from mission.js; what several chapters share is in helpers.js.
import * as T from 'three';
import { G } from '../../core/game.js';
import { SFX, stopMusic, playMusic, preloadMusic } from '../../core/audio.js';
import { PI, rnd, rng, lerp, clamp, wrap } from '../../core/util.js';
import { ui } from '../../ui/hud.js';
import { cam } from '../../world/camera.js';
import { FORE } from '../../world/forecourt.js';
import { PZ, C, P as pose } from '../../actors/anim.js';
import { FX, shock, clearBlood, blood, beam, breakGlass, glassPiece } from '../../gfx/fx.js';
import { TEX } from '../../gfx/materials.js';
import { taking, takes } from '../../gfx/taken.js';
import { draught } from '../../gfx/draught.js';
import { opts } from '../../core/input.js';
import { CL } from '../../actors/anim.js';
import { Extra } from '../../actors/extra.js';
import { drawOnce } from '../../actors/char.js';
import { buildHumanoid } from '../../actors/rig.js';
import { LOOKS } from '../../actors/data.js';
import { stage, turnTo, headTo, fx3 } from '../helpers.js';

// Prologue: the climax nobody saw. The Glass Door dressing turns the end of the Narrows into
// the vault. It opens on the end of the fight with a few cards of footing (owner's note: don't
// spell the theme out): the Usurper is cornered and already beaten (TYPES.usurper), and all that
// is left is to put him behind the glass. No cards any more (the opening has none). No hints here: the forecourt and the halls teach the basics.
const PALE = '#cfeee8'; // the Glass Door's light, as a wash over the screen (ui.fade's colour)
// Two things are shown and neither is said (docs/story.md, The Usurper and the Glass Door; director's audit, Dec 2026): he can't
// be killed (the captain cuts him down, takes it for the end and walks away; the vault shakes and
// he gets up), and the seal takes the years he took in with him: whatever was his doing is taken out of the world, not run
// backwards (the blood is drawn into the glass, the captain is unmarked, the court above stands whole at the same hour).
const VAULT = -14.5,
  DOOR = new T.Vector3(0, 0, -27.7), // the glass, shut
  KICK_AT = 0.27; // VAULT: the captain can't back out of the vault (its wall is at the canyon mouth); KICK_AT: when the heel lands in CL.kick (anim.js)
// A hole a point has made in dressed stone, on a wall that faces +x: a ragged dark star, a few uneven cracks running out of it, most of
// them up and down the wall, and light in the deepest part, from the glass driven into it.
function brokenStone() {
  const r = rng(41),
    dark = [],
    lit = [],
    tri = (out, x, ...p) => {
      for (const [z, y] of p) out.push(x, y, z);
    };
  const N = 13,
    ring = (k) =>
      Array.from({ length: N }, (_, i) => {
        const a = (i / N) * PI * 2,
          d = k * (0.06 + 0.08 * r());
        return [Math.cos(a) * d, Math.sin(a) * d];
      });
  const outer = ring(1),
    inner = ring(0.5);
  for (let i = 0; i < N; i++) {
    tri(dark, 0, [0, 0], outer[(i + 1) % N], outer[i]);
    tri(lit, 0.004, [0, 0], inner[(i + 1) % N], inner[i]);
  }
  const crack = (a, z, y, w, l, n) => {
    let bend = r() < 0.5 ? 1 : -1;
    for (let k = 0; k < n; k++) {
      const d = a + bend * (0.25 + 0.45 * r()),
        s = (l / n) * (0.6 + 0.8 * r()),
        w1 = k === n - 1 ? 0 : w * 0.72,
        z1 = z + Math.cos(d) * s,
        y1 = y + Math.sin(d) * s,
        nz = -Math.sin(d),
        ny = Math.cos(d),
        B = [z + nz * w, y + ny * w],
        D = [z1 - nz * w1, y1 - ny * w1];
      tri(dark, 0, [z - nz * w, y - ny * w], B, [z1 + nz * w1, y1 + ny * w1]);
      tri(dark, 0, [z - nz * w, y - ny * w], [z1 + nz * w1, y1 + ny * w1], D);
      if (k === 1 && n > 3) crack(d - bend * 0.9, z1, y1, w1 * 0.7, l * 0.35, 2); // (it forks)
      z = z1;
      y = y1;
      w = w1;
      bend = -bend;
    }
  };
  for (const [a, l, n] of [
    [1.25, 0.62, 6],
    [2.7, 0.24, 3],
    [3.75, 0.4, 5],
    [4.9, 0.7, 6],
    [5.35, 0.2, 3],
    [0.2, 0.3, 4],
  ])
    crack(a, Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.01, l, n);
  const g = new T.Group();
  for (const [p, color] of [
    [dark, 0x0a2026],
    [lit, 0xbffff2],
  ])
    g.add(
      new T.Mesh(
        new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(p, 3)),
        new T.MeshBasicMaterial({ color, side: T.DoubleSide }),
      ),
    );
  return g;
}

// The light closed round him where he goes into it.
function halo() {
  const o = new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([0, 0, 0], 3)),
    new T.PointsMaterial({
      size: 1.5,
      map: TEX.glow,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  o.frustumCulled = false;
  return o;
}

stage('door', {
  checkpoint: true,
  async run(d) {
    ui.fade(1, 0);
    G.resetWorld({ player: [0, -17, PI], corin: null, gate: 'door' }); // behind a black screen: he has come down the stair from the halls
    const P = G.player;
    G.cinematic = true;
    ui.cinematic(true);
    P.controlEnabled = false;
    G.freezeAI = true;
    G.maxAtk = 1;
    preloadMusic('blade', 'sealed');
    {
      // what the kick shows for the first time, drawn once now while the screen is black, or a phone stops for it there
      const chip = glassPiece(new T.Vector3(), new T.Vector3());
      drawOnce({ root: new T.Group().add(brokenStone(), halo(), chip) });
      // and the last of the knights as the seal takes her, and the air it draws
      const gone = buildHumanoid({ ...LOOKS.knight, weapon: undefined });
      takes(gone.root);
      drawOnce(gone);
      const some = draught().mesh;
      drawOnce({ root: new T.Group().add(some.clone()) });
      some.removeFromParent();
    }
    const U = G.spawn('usurper', 0.3, -23.2, { spare: true });
    U.hp = U.maxHp * 0.75; // some of the fight is behind them
    // (Owner, Nov 2026.) He is not alone when the captain comes off the stair: the last of the many who tried is on her knees
    // before him, and he cuts her down. Then he turns to the one who is left. (She lies where she fell through the fight, and the sealing takes her with the rest.)
    const last = new Extra({ ...LOOKS.knight, weapon: undefined }, -1.0, -22.0, 0);
    last.face = last.angleTo(U);
    U.face = U.angleTo(last);
    last.play(C(0.1, [0, PZ.kneel]), 0.01);
    cam.shot([1.9, 0.9, -19.9], [-0.5, 1.2, -22.9]); // from the foot of the stair, low: the two of them against the Door
    await d.wait(0.5);
    ui.fade(0, 2.2);
    cam.shot([1.5, 1.0, -20.5], [-0.5, 1.25, -22.9], 4);
    playMusic('blade', { cross: 2.5, fade: 3 }); // the title theme fades out, then the fight's own music fades in
    await d.wait(1.5);
    last.play(C(0.6, [0.6, pose({ neck: [-0.35, 0, 0], spine: [0.2], chest: [0.05] }, PZ.kneel)]), 0.2);
    await d.wait(0.7); // she lifts her head to him
    {
      const m = U.type.moves[0];
      U.play(m.clip, 0.2);
      SFX.tele();
      await d.wait(m.wind);
      SFX.swing(0.5);
      await d.wait(0.1);
      const dir = new T.Vector3(last.pos.x - U.pos.x, 0, last.pos.z - U.pos.z).normalize();
      SFX.big();
      SFX.die();
      last.flash = 1;
      blood(new T.Vector3(last.pos.x, 0.8, last.pos.z), dir, 2, true, U);
      last.lie(C(0.8, [0, PZ.kneel], [0.12, PZ.kneelHit, 'o'], [0.8, PZ.down, 'i']));
    } // over onto her back, away from him, at the foot of the wall
    await d.wait(1.6);
    U.stop(0.5);
    cam.shot([1.6, 1.9, -18.4], [0.1, 1.7, -23.4], 3.4);
    await turnTo(d, U, 0, 1.2); // and he turns from it: bent over, breathing hard, the Door at his back
    await d.wait(2.0);
    G.cinematic = false;
    ui.cinematic(false);
    cam.behind();
    P.controlEnabled = true;
    G.boss = U;
    U.cd = 2.0;
    ui.objective('Defeat the Usurper');
    let wall = VAULT;
    const keep = d.every(() => {
      if (P.pos.z > wall) P.pos.z = wall;
      if (U.pos.z > VAULT + 1) U.pos.z = VAULT + 1;
    });
    // No lessons here (owner, Nov 2026): lock, strike and the shield are taught in the forecourt and the halls, and one tutorial is enough.
    const beaten = () => U.hp <= 1;
    G.freezeAI = false;
    await d.until(beaten);

    // The false ending (owner, Nov 2026). He is beaten to his knees; the captain takes his time
    // over the last blow, because he thinks it is the last; he turns his back and walks away.
    // A few steps on, the vault shakes, and behind him the glass in the Usurper lights.
    // Nothing is said. Every wait on a position also has a time limit, so no shot can strand the scene.
    const hall = (x) => clamp(x, -2.25, 2.25),
      deep = (z) => clamp(z, -26.9, -11.9),
      flat = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
    const pick = (...cs) => {
      const c = cs.find((q) => Math.abs(q[0]) <= 2.3 && q[2] <= -11.9 && q[2] >= -26.9) || cs[cs.length - 1];
      return [hall(c[0]), c[1], deep(c[2])];
    }; // the first camera position that is inside the hall
    const side = (x, off) => (Math.abs(x + off) <= Math.abs(x - off) ? 1 : -1); // which way to step a camera off a line so it stays nearer the middle of the hall
    const go = async (x, z, sp, max) => {
      const w = (P.walk = { x, z, sp }),
        t0 = G.time;
      await d.until(() => P.walk !== w || Math.hypot(P.pos.x - x, P.pos.z - z) < 0.2 || G.time - t0 > max);
      if (P.walk === w) P.walk = null;
    };
    const turn = (c, to, dur) => {
      const f0 = c.face,
        df = wrap(to - f0);
      return d.tween(dur, (u) => {
        c.face = wrap(f0 + df * u * u * (3 - 2 * u));
      });
    };
    ui.objective('');
    P.controlEnabled = false;
    P.lock = null;
    P.inv = 1e6;
    P.buf.a = '';
    G.cinematic = true;
    ui.cinematic(true);
    ui.letterbox(true);
    G.freezeAI = true;
    G.slow = 0.8;
    G.shake = 0.15;
    wall = -12.2;
    stopMusic(2.5); // and the music stops with him
    U.open = false;
    U.vel.set(0, 0, 0);
    U.trailOn = false;
    U.yoff = 0;
    U.stagDur = 1e9;
    U.set('stagger');
    U.hurtAmt = 0.3;
    U.play(CL.kneel, 0.25); // to his knees, the sword hand on the floor
    {
      const nx = (P.pos.x - U.pos.x) / (flat(P, U) || 1),
        nz = (P.pos.z - U.pos.z) / (flat(P, U) || 1);
      const sd = side(U.pos.x + nx * 3.2, -nz * 2.6),
        at = (f, l) => [U.pos.x + nx * f - nz * l, 1.3, U.pos.z + nz * f + nx * l];
      cam.shot(
        pick(at(3.2, 2.6 * sd), at(3.2, -2.6 * sd), at(4.6, 1.7 * sd), at(4.6, -1.7 * sd), at(5.4, 0)),
        [U.pos.x, 0.95, U.pos.z],
        1.8,
      );
    }
    {
      const t0 = G.time;
      await d.until(() => P.state === 'loco' || G.time - t0 > 0.9);
    } // let the swing that did it play out
    P.state = 'loco';
    P.stop(0.2);
    P.charge = 0;
    P.vel.set(0, 0, 0);
    await d.wait(1.3);
    // He steps in beside the kneeling man, a little off his front, where a falling body won't land on him.
    let spot = null;
    for (const a of [0.95, -0.95, 1.5, -1.5]) {
      const x = U.pos.x + Math.sin(U.face + a) * 1.5,
        z = U.pos.z + Math.cos(U.face + a) * 1.5;
      if (
        Math.abs(x) < 2.2 &&
        z > -26.6 &&
        z < -12.6 &&
        (!spot || Math.hypot(x - P.pos.x, z - P.pos.z) < Math.hypot(spot[0] - P.pos.x, spot[1] - P.pos.z))
      )
        spot = [x, z];
    }
    if (!spot) spot = [hall(P.pos.x), deep(P.pos.z)];
    await go(spot[0], spot[1], 1.5, 3.5);
    await turn(P, P.angleTo(U), 0.45);
    await d.wait(0.8);
    // the blow, from low beside the Usurper, looking up at it
    {
      const ax = (P.pos.x - U.pos.x) / (flat(P, U) || 1),
        az = (P.pos.z - U.pos.z) / (flat(P, U) || 1),
        sd = side(U.pos.x - ax * 2.1, -az * 0.9);
      const at = (f, l) => [U.pos.x + ax * f - az * l, 0.55, U.pos.z + az * f + ax * l],
        c = pick(
          at(-2.1, 0.9 * sd),
          at(-2.1, -0.9 * sd),
          at(-0.6, 2.5 * sd),
          at(-0.6, -2.5 * sd),
          at(0.75, 3 * sd),
          at(0.75, -3 * sd),
          at(4.2, 1.0),
        );
      cam.shot(c, [P.pos.x, 1.6, P.pos.z]);
      cam.shot([c[0] + (P.pos.x - c[0]) * 0.1, 0.5, c[2] + (P.pos.z - c[2]) * 0.1], [P.pos.x, 1.8, P.pos.z], 2.4);
    }
    P.state = 'cine';
    P.play(CL.raise, 0.85);
    SFX.tele();
    SFX.gather(1.0);
    await d.tween(1.0, (u) => {
      P.charge = u * 0.8;
    });
    SFX.top();
    SFX.charged(); /* (owner, 2 Dec 2026: the recorded scrape of the full heavy blow belongs here too) */
    await d.wait(0.22); // a beat at the top, no more, and no gold on it (audit 13: gold is his strength coming back, and the held blade is the kick's)
    P.flashCol = [1, 0.15, 0.1];
    P.cineTrail = true;
    P.play(CL.exec, 0.03);
    SFX.swing(0.45);
    {
      const t0 = G.time;
      await d.until(() => P.ct >= 0.1 || G.time - t0 > 0.5);
    }
    {
      const dir = new T.Vector3(U.pos.x - P.pos.x, 0, U.pos.z - P.pos.z).normalize(),
        at = new T.Vector3(U.pos.x, 0.95, U.pos.z);
      SFX.big();
      SFX.boom();
      G.hitstop = 0.24;
      G.shake = 0.35;
      G.slow = 1.5;
      U.flash = 1;
      P.charge = 0;
      FX.sparks.emit(at, 40, 8, 0xffe890, 0.4, { vx: dir.x * 3, vz: dir.z * 3, up: 1, boost: 1.8 });
      FX.dust.emit(U.pos, 14, 2.4, 0x8a93a6, 0.7, { flat: 1, grav: -1 });
      blood(at, dir, 3, true, P);
      const mid = [(P.pos.x + U.pos.x) / 2, (P.pos.z + U.pos.z) / 2],
        sd = side(mid[0], -dir.z * 3.3);
      const off = (l) => [mid[0] - dir.z * l, 1.05, mid[1] + dir.x * l],
        past = (l) => [U.pos.x + dir.x * 2.4 - dir.z * l, 1.05, U.pos.z + dir.z * 2.4 + dir.x * l], // (from beyond the Usurper, if the captain has his back to the Door: there is no room behind him)
        c = pick(off(3.3 * sd), off(-3.3 * sd), off(2.4 * sd), off(-2.4 * sd), past(1.1 * sd), past(-1.1 * sd), [
          P.pos.x - dir.x * 2.8 - dir.z * 1.1,
          1.5,
          P.pos.z - dir.z * 2.8 + dir.x * 1.1,
        ]);
      cam.shot(c, [mid[0], 0.85, mid[1]]);
      cam.shot([c[0] + (mid[0] - c[0]) * 0.1, 0.95, c[2] + (mid[1] - c[2]) * 0.1], [mid[0], 0.7, mid[1]], 3.5);
    }
    U.set('down');
    U.st = -1e6;
    U.play(CL.fall, 0.04);
    G.boss = null; // he pitches forward and lies still
    d.tween(1.6, (u) => {
      U.eyeK = 1 - u;
    }).catch(() => {}); // and the light goes out of his eyes
    {
      const t0 = G.time;
      await d.until(() => P.ct >= 1.25 || G.time - t0 > 2);
    }
    P.cineTrail = false;
    P.calm = true;
    P.stop(1.0); // he straightens up over the body. It's done.
    cam.shot(cam.pos.toArray(), [lerp(U.pos.x, P.pos.x, 0.75), 1.15, lerp(U.pos.z, P.pos.z, 0.75)], 1.2); // (and the shot goes up with him, or he stands up out of the top of it)
    // He walks away from the body to the Door, seen from the floor behind the body. (Owner, Dec 2026: the knight in the halls told
    // him to put the Usurper through the Door and shut it; he goes to do it, and it is shut fast. It opens only when the glass gets
    // him up again, which is why bringing him down before it the first time could not finish it.) He used to walk off toward the stair.
    const tz = Math.max(-25.2, Math.min(P.pos.z - 2.5, -24.6));
    let tx = hall(P.pos.x * 0.5);
    if (U.pos.z < P.pos.z - 0.3 && Math.abs(U.pos.x - tx) < 1.4) {
      tx = hall(U.pos.x + (P.pos.x >= U.pos.x ? 1.5 : -1.5));
      if (Math.abs(tx - U.pos.x) < 1.2) tx = hall(U.pos.x - Math.sign(tx - U.pos.x || 1) * 1.5);
    } // round the body, if it lies across his way
    // (Owner, 29 Dec 2026: "if we're close to the glass door the hero just stands by the glass door waiting".) Beaten right before
    // the Door, he has a step to go and not a walk: the vault shakes as he comes to it, and does not wait out the time of a walk.
    const way = Math.hypot(P.pos.x - tx, P.pos.z - tz),
      close = way < 1.6;
    await d.wait(close ? 1.6 : 2.4);
    // (Owner, Nov 2026: the camera often sat at the body's feet, looking up between its legs.) He fell forward, along the way he
    // faced: the camera goes down on the floor at his flank, never the feet end, on whichever side leaves the captain walking away beyond him.
    const bf = [Math.sin(U.face), Math.cos(U.face)],
      body = [U.pos.x + bf[0] * 0.9 * U.scale, U.pos.z + bf[1] * 0.9 * U.scale];
    let floorCam = null,
      fs = -1e9;
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * PI * 2,
        x = hall(body[0] + Math.sin(a) * 2.5),
        z = deep(body[1] + Math.cos(a) * 2.5),
        dx = x - body[0],
        dz = z - body[1],
        l = Math.hypot(dx, dz);
      if (l < 1.5) continue;
      const along = (dx * bf[0] + dz * bf[1]) / l,
        sc =
          Math.min(dz / l, 0.5) -
          Math.max(0, -along - 0.3) * 3 -
          Math.max(0, along - 0.6) +
          l * 0.1 -
          (Math.hypot(x - tx, z - tz) < 2 ? 2 : 0);
      if (sc > fs) {
        fs = sc;
        floorCam = [x, 0.42, z];
      }
    }
    if (!floorCam) floorCam = [hall(body[0] + 2), 0.42, deep(body[1])];
    const floorLook = [lerp(body[0], tx, 0.4), 0.95, lerp(body[1], tz, 0.4)];
    if (close) {
      // (he and the Door he is before, not the wall beside it)
      const at = [lerp(tx, 0, innerWidth < innerHeight ? 0.2 : 0.45), 1.25, lerp(tz, -27.7, 0.6)];
      cam.shot(floorCam, at, 0, { lens: innerWidth < innerHeight ? 1.25 : 1 });
      cam.shot([lerp(floorCam[0], body[0], 0.05), 0.4, lerp(floorCam[2], body[1], 0.05)], at, 2.5);
    } else {
      cam.shot(floorCam, floorLook);
      cam.shot(
        [lerp(floorCam[0], body[0], 0.1), 0.4, lerp(floorCam[2], body[1], 0.1)],
        [lerp(body[0], tx, 0.5), 0.9, lerp(body[1], tz, 0.5)],
        5,
      );
    }
    P.state = 'loco';
    let there = false;
    go(tx, tz, 1.3, 6)
      .then(() => {
        if (P.calm && !P.walk) return turn(P, PI, 0.5);
      })
      .then(() => {
        there = true;
      })
      .catch(() => {}); // (and if he gets there, he stands facing it)
    {
      const t0 = G.time;
      await d.until(() => there || G.time - t0 > 2.7);
    } // a few steps (or till he is there and has turned to it: the next shots are laid from the way he faces)
    // The vault shakes: a tremor more than a jolt (owner: keep the camera steadier). He stops and
    // looks about him, at the wall beside him and then up into the roof, in two closer shots.
    let quake = 0.07,
      lit = false;
    const dustAt = new T.Vector3(),
      rumble = d.every((dt) => {
        if (lit && Math.random() < dt * 30)
          FX.sparks.emit(dustAt.set(U.pos.x + rnd(-0.7, 0.7), 0.25, U.pos.z + rnd(-0.7, 0.7)), 1, 0.5, 0x9ff0e0, 1.0, {
            grav: -2.6,
            spread: 0.1,
            boost: 1.6,
          });
        G.shake = Math.max(G.shake, quake);
        G.level.flare = Math.max(G.level.flare, quake * 3);
        if (Math.random() < dt * 30)
          FX.dust.emit(dustAt.set(rnd(-2.6, 2.6), rnd(6.5, 9), rnd(P.pos.z - 7, P.pos.z + 3)), 2, 0.5, 0x9aa3b6, 1.8, {
            grav: 6,
            spread: 0.25,
          }); // grit off the roof
      });
    const look = (y, p, dur) => {
      const y0 = P.lookY,
        p0 = P.lookP;
      return d.tween(dur, (u) => {
        const e = u * u * (3 - 2 * u);
        P.lookY = y0 + (y - y0) * e;
        P.lookP = p0 + (p - p0) * e;
      });
    };
    const fx = Math.sin(P.face),
      fz = Math.cos(P.face),
      rel = (f, r, y) => [P.pos.x + fx * f + fz * r, y, P.pos.z + fz * f - fx * r],
      head = [P.pos.x, 1.62, P.pos.z]; // rel: f metres ahead of him, r to his right
    SFX.boom();
    const hush = SFX.quake();
    P.walk = null; // he stops where he is; the rumble runs until the Usurper lands
    {
      const sd = side(P.pos.x + fx * 2.2, fz * 0.8),
        c = pick(rel(2.2, 0.8 * sd, 1.5), rel(2.2, -0.8 * sd, 1.5), rel(1.5, 0, 1.5));
      cam.shot(c, head);
      cam.shot([c[0] + (head[0] - c[0]) * 0.12, 1.52, c[2] + (head[2] - c[2]) * 0.12], head, 2.2);
      await d.wait(close ? 0.15 : 0.45);
      await look(0.8 * sd, 0.06, 0.45);
      await d.wait(close ? 0.55 : 0.75); // from in front: his head comes round to the wall
      SFX.boom();
      quake = 0.11;
      const c2 = pick(rel(1.0, -1.7 * sd, 0.75), rel(1.0, 1.7 * sd, 0.75), rel(1.9, 0, 0.75)),
        up = [P.pos.x, 2.2, P.pos.z];
      cam.shot(c2, up);
      cam.shot([c2[0], 0.7, c2[2]], [P.pos.x, 2.5, P.pos.z], 2.4);
      await look(-0.55 * sd, -0.5, 0.6);
      await d.wait(1.0);
    } // from low at his other side: up at the roof, grit coming down past him
    // The Door answers (owner, 2 Dec 2026: it wasn't clear why it opened, coming after he was already up). Now it is the Door
    // that gets him up, and is seen to: the seal strains and breaks in front of the captain, the leaves draw apart, and a
    // shaft of its light goes down the hall to the body. The glass in him lights where it touches; it hauls him up by it.
    // So what has to be done with him is plain: back through there. No swoosh or chime on any of it (owner): the vault's
    // rumble carries it, with a dull blow as the seal goes.
    const SEAL = new T.Vector3(0, 3.3, -27.55),
      chest = (v) => v.set(U.pos.x, U.pos.y + U.yoff + 1.15 * U.scale, U.pos.z);
    const doorFrom = (x) => new T.Vector3(clamp(x, -1.5, 1.5), 3.3, -27.9); // where in the doorway a shaft starts: on the body's side of the captain, and high, so it goes by him, not through him
    look(0, 0, 0.5).catch(() => {});
    turn(P, PI, 0.6).catch(() => {});
    {
      const sd = side(P.pos.x, 1.2),
        cz = deep(Math.min(P.pos.z + 3.4, -19.5));
      cam.shot([hall(P.pos.x + 1.2 * sd), 1.95, cz], [0, 2.9, -27.5]);
      cam.shot([hall(P.pos.x + 1.0 * sd), 2.0, cz - 0.7], [0, 3.2, -27.5], 3.4);
    }
    quake = 0.13;
    await d.tween(0.9, (u) => {
      G.level.flare = Math.max(G.level.flare, 0.25 + u * 0.5);
      if (Math.random() < 0.3 + u * 0.6) FX.sparks.emit(SEAL, 1, 1.5 + u * 2, 0xbff5ea, 0.5, { boost: 2 });
    }); // the seal strains
    SFX.boom();
    G.shake = 0.3;
    G.level.flare = 1;
    P.calm = false;
    FX.sparks.emit(SEAL, 60, 5, 0xbff5ea, 0.9, { boost: 2 });
    FX.grit.emit(SEAL, 30, 4, 0x9a8a58, 1.2); // and goes: the chains fall away
    d.tween(1.5, (u) => G.level.sealBreak(u * 1.5)).catch(() => {});
    await d.wait(0.25);
    await d.tween(1.7, (u) => {
      G.level.doorOpen(u);
      if (Math.random() < 0.6)
        FX.sparks.emit(new T.Vector3(rnd(-1.8, 1.8), rnd(0.3, 6), -27.5), 1, 0.5, 0x9ff0e0, 1.2, {
          grav: -0.5,
          vz: 1.5,
          spread: 0.3,
          boost: 2,
        });
    });
    await d.wait(0.35);
    // From the floor behind the body again: the light comes down the hall past him and finds it.
    const bx = body[0] + (body[0] - P.pos.x >= 0 ? 1.1 : -1.1),
      ray = beam(doorFrom(bx), new T.Vector3(body[0], 0.3, body[1])),
      tip = new T.Vector3();
    cam.shot(floorCam, [floorLook[0], 0.8, floorLook[2]]);
    cam.shot([floorCam[0], 0.46, floorCam[2] + 0.3], floorLook, 3);
    await d.tween(0.4, (u) => {
      ray.u = u * u;
    });
    SFX.top();
    lit = true;
    U.flash = 1;
    G.shake = Math.max(G.shake, 0.2);
    shock(U.pos, 2.6, 0x9ff0e0);
    FX.sparks.emit(new T.Vector3(U.pos.x, 0.4, U.pos.z), 50, 3, 0x9ff0e0, 1.3, { grav: -2, spread: 0.6, boost: 2 });
    d.tween(1.2, (u) => {
      U.eyeK = u * 2.4;
    }).catch(() => {});
    await d.wait(1.3);
    // He turns. Over his shoulder: the Usurper is hauled up off the floor on the light, hangs, and drops onto his feet.
    {
      const ax = (U.pos.x - P.pos.x) / (flat(P, U) || 1),
        az = (U.pos.z - P.pos.z) / (flat(P, U) || 1),
        sd = side(P.pos.x - ax * 2.1, -az * 0.9);
      const cx = hall(P.pos.x - ax * 2.1 - az * 0.9 * sd),
        cz = deep(P.pos.z - az * 2.1 + ax * 0.9 * sd);
      cam.shot([cx, 1.7, cz], [U.pos.x, 0.7, U.pos.z]);
      cam.shot([cx + ax * 0.5, 1.65, cz + az * 0.5], [U.pos.x, 1.7, U.pos.z], 3.2);
    }
    turn(P, P.angleTo(U), 0.8).catch(() => {});
    U.face = U.angleTo(P);
    U.play(CL.rise, 0.3);
    const t0y = ray.to.y;
    await d.tween(2.4, (u) => {
      U.yoff = 0.34 * U.scale * Math.sin((Math.min(1, u / 0.85) * PI) / 2);
      U.hp = Math.max(U.hp, U.maxHp * 0.6 * u);
      const e = Math.min(1, u / 0.6);
      chest(tip);
      ray.to.set(lerp(body[0], tip.x, e), lerp(t0y, tip.y, e), lerp(body[1], tip.z, e)); // the shaft comes up with him, to his breast
      if (Math.random() < 0.5)
        FX.sparks.emit(new T.Vector3(U.pos.x + rnd(-0.9, 0.9), 0.1, U.pos.z + rnd(-0.9, 0.9)), 1, 0.6, 0x9ff0e0, 0.9, {
          grav: -3.5,
          spread: 0.1,
        });
    });
    ray.end(0.5);
    await d.tween(0.2, (u) => {
      U.yoff = 0.34 * U.scale * (1 - u * u);
    }); // it lets him go, and he drops
    U.yoff = 0;
    quake = 0;
    G.shake = 0.3;
    SFX.boom();
    hush(1.2);
    playMusic('blade', { fade: 0.4, cross: 0.2 });
    shock(U.pos, 3.4, 0x9ff0e0);
    FX.dust.emit(U.pos, 16, 2.6, 0x8a93a6, 0.7, { flat: 1, grav: -1 });
    G.level.flare = 0.7; // he lands
    await d.wait(0.75);
    rumble();
    U.stop(0.3);
    U.set('circle');
    U.hurtAmt = 0.55;
    U.eyeK = 1.5;
    U.phase2 = true;
    U.cd = 1.3;
    U.hp = Math.max(U.hp, U.maxHp * 0.6); // up again, straighter, and angrier
    P.face = P.angleTo(U);
    wall = Math.max(VAULT, P.pos.z + 0.05);
    G.cinematic = false;
    ui.cinematic(false);
    ui.letterbox(false);
    cam.behind();
    P.controlEnabled = true;
    P.inv = 0;
    G.freezeAI = false;
    G.boss = U;
    // Round two (owner, Nov 2026): he gets up as often as he is cut down. The knight said what holds him:
    // it ends only if he is brought down on the ward before the Door. Anywhere else the glass has him up
    // again, in play, with less left in him. A thought says so, the objective names the Door and the ward pulses.
    // (Dec 2026) Now that it is open he keeps away from it: while he is not being pressed (no blow of the captain's reaching him for
    // 1.2 s) he steps back out of the ward, the deeper in the quicker, so he has to be driven onto it, not just fought where he stands.
    let hitT = -9;
    const offHit = G.on((k, e) => {
      if (k === 'landed' && e.enemy === U) hitT = G.time;
    });
    const shy = d.every((dt) => {
      if (G.freezeAI || (U.state !== 'circle' && U.state !== 'chase') || G.time - hitT < 1.2) return;
      const k = clamp((-19.6 - U.pos.z) / 2.2, 0, 1);
      if (k > 0) U.vel.z += dt * 6.6 * k;
    }); // (into his velocity, which his own footwork damps at 6 a second: about 1.1 m/s at the deepest, and he steps it, where moving him outright slid him)
    ui.objective('Drive him through the Door');
    let bt = 1.5;
    const beat = d.every((dt) => {
      if ((bt -= dt) <= 0) {
        bt = 2.6;
        shock(new T.Vector3(0, 0, -24), 2.0, 0x9ff0e0);
      }
    }); // a ring runs out over the ward every few seconds (the waypoint beam would hide him and the Door)
    for (let ups = 0; ; ups++) {
      await d.until(() => U.hp <= 1);
      if (U.pos.z < -20.8) break;
      U.open = false;
      U.vel.set(0, 0, 0);
      U.trailOn = false;
      U.yoff = 0;
      U.set('down');
      U.st = -1e6;
      U.hurtAmt = 0.3;
      U.play(CL.kneel, 0.25);
      G.slow = Math.max(G.slow, 0.5); // to his knees again
      await d.wait(1.4); // (the thought "Not here. Into the Door." is gone: the shaft of light finding him is the instruction)
      const again = beam(doorFrom(U.pos.x), chest(new T.Vector3()));
      await d.tween(0.3, (u) => {
        again.u = u * u;
      });
      d.wait(1.1)
        .then(() => again.end(0.5))
        .catch(() => again.end(0.1)); // the Door's light finds him again, wherever he is
      SFX.top();
      U.flash = 1;
      G.shake = Math.max(G.shake, 0.15);
      G.level.flare = Math.max(G.level.flare, 0.5);
      shock(U.pos, 2.6, 0x9ff0e0);
      FX.sparks.emit(new T.Vector3(U.pos.x, 0.4, U.pos.z), 36, 3, 0x9ff0e0, 1.1, { grav: -2, spread: 0.6, boost: 2 });
      U.stop(0.9);
      await d.tween(1.0, (u) => {
        U.hp = Math.max(U.hp, U.maxHp * 0.35 * u);
      }); // and the glass has him up
      U.set('circle');
      U.hurtAmt = 0.55;
      U.cd = 0.8;
    }
    // the sealing
    keep();
    beat();
    shy();
    offHit();
    ui.objective('');
    ui.thought('');
    P.controlEnabled = false;
    P.lock = null;
    P.inv = 1e6;
    G.freezeAI = true;
    G.cinematic = true;
    ui.cinematic(true);
    ui.letterbox(true);
    // (Owner, 3 Dec 2026: a kick into the Door, "something sick".) The last blow sends him reeling back onto the ward. He draws
    // himself up, the glass sword high, for one more blow, and the captain puts a running kick into his breastplate before it can
    // fall: he folds over the heel and goes back through the open Door in the air, and its light catches him and takes him in.
    // (He used to be drawn in off his heels by the light, with the captain standing by.) Three shots: close on him reeling (the
    // captain is put on his mark meanwhile, off camera, since the fight can end anywhere on the ward), the kick in profile (from
    // behind the captain on a phone held upright, which can't fit the two side by side), and from the floor behind the captain
    // as the Usurper goes into the light. The music stops on the blow; the sealing's comes in once the Door has him.
    U.stagDur = 99;
    U.open = false;
    U.set('stagger');
    U.play(CL.stun, 0.08);
    U.vel.set(0, 0, 0);
    U.trailOn = false;
    U.yoff = 0;
    G.slow = 0.6;
    G.shake = 0.25;
    const door = new T.Vector3(0.1, 0, -27.85); // where he goes in: a little to his left of the middle, with room for his sword on his right
    const nx = 0,
      nz = 1; // the kick goes straight down the hall at the Door, wherever on the ward he is: beaten in a corner, he is kicked at the Door and its light draws him across into the doorway (aimed at the doorway itself, the run-up and the cameras went out through the walls)
    const back = clamp(U.pos.z + 26.3, 0, 0.4),
      U1 = [U.pos.x - nx * back, U.pos.z - nz * back]; // he reels a step back toward it (never into the doorway)
    const along = (f, l, y) => [U1[0] + nx * f - nz * l, y, U1[1] + nz * f + nx * l]; // f metres out from him, away from the Door; l to one side
    const S = [clamp(U1[0] + nx * 2.4, -2.05, 2.05), U1[1] + nz * 2.4],
      K = [clamp(U1[0] + nx * 1.25, -2.1, 2.1), U1[1] + nz * 1.25]; // the captain's mark, and where he stands as the heel lands
    // Cameras here are taken from candidates in order: the first inside the hall with nothing close in front of it (the knight he cut
    // down as the captain came in lies where she fell, and filled a shot taken down on the floor beside her), else the first inside.
    const inside = (c) => Math.abs(c[0]) <= 2.3 && c[2] <= -11.9 && c[2] >= -26.9,
      best = (look, ...cs) => cs.find((c) => inside(c) && clearOf(c, look)) || cs.find(inside) || pick(...cs);
    const clearOf = (c, look) => {
      const vx = look[0] - c[0],
        vz = look[2] - c[2],
        lx = last.pos.x - c[0],
        lz = last.pos.z - c[2];
      return vx * lx + vz * lz < 0 || Math.hypot(lx, lz) > 2.6;
    };
    {
      const sd = side(U1[0] + nx * 1.5, -nz * 1.15),
        head = [U1[0], 1.55, U1[1]],
        c = best(head, along(1.5, 1.15 * sd, 0.7), along(1.5, -1.15 * sd, 0.7), along(1.9, 0.7 * sd, 0.75));
      cam.shot(c, head);
      cam.shot([lerp(c[0], head[0], 0.15), 0.72, lerp(c[2], head[2], 0.15)], [U1[0], 1.8, U1[1]], 1.4);
    } // close and low on him, looking up
    P.state = 'cine';
    P.walk = null;
    P.calm = false;
    P.charge = 0;
    P.cineTrail = false;
    P.lookY = P.lookP = 0;
    P.place(S[0], S[1], Math.atan2(U1[0] - S[0], U1[1] - S[1]));
    P.play(C(0.1, [0, PZ.guard]), 0.01);
    {
      const ux = U.pos.x,
        uz = U.pos.z;
      d.tween(0.45, (u) => {
        const e = 1 - (1 - u) * (1 - u);
        U.pos.x = lerp(ux, U1[0], e);
        U.pos.z = lerp(uz, U1[1], e);
      }).catch(() => {});
    }
    await d.wait(0.3);
    turn(U, Math.atan2(S[0] - U1[0], S[1] - U1[1]), 0.35).catch(() => {});
    await d.wait(0.15);
    U.hurtAmt = 0;
    U.play(CL.ulast, 0.3);
    SFX.tele();
    d.tween(0.55, (u) => {
      U.eyeK = 1.5 + u * 1.3;
    }).catch(() => {}); // he straightens out of his stoop as the sword goes up
    d.wait(0.35).then(
      () => {
        U.root.updateMatrixWorld(true);
        FX.sparks.emit(U.rig.wTip.getWorldPosition(new T.Vector3()), 12, 2, 0x9ff0e0, 0.5, { grav: 0, boost: 2 });
      },
      () => {},
    );
    await d.wait(0.3);
    // The kick, in profile: the camera as far out to the side as the hall allows. A phone held upright sees about 35° across, too
    // little for the two side by side in a hall this narrow (and from behind, his back hid the kick): there it looks back up the
    // hall from beside the Usurper, with the captain coming in at it, or, with no floor between the Usurper and the Door, from far
    // back and to one side, high enough to see past the captain.
    const portrait = innerWidth < innerHeight;
    {
      let c, look;
      if (portrait) {
        const sd = side(U1[0], -1.35),
          f = [along(-1.3, 1.35 * sd, 1.0), along(-1.3, -1.35 * sd, 1.0)].find(inside); // (from the Door's side; or, with no floor there, from high up behind, which sees the Usurper over the captain's head)
        if (f) {
          c = f;
          look = along(1.5, 0, 1.15);
        } else {
          look = along(0.9, 0, 0.9);
          const s2 = side(U1[0], -1.0);
          c = best(look, along(6.0, 1.0 * s2, 3.0), along(6.0, -1.0 * s2, 3.0));
        }
      } else {
        let b = null;
        for (const sd of [1, -1]) {
          const l = Math.min(2.7, 2.25 + sd * U1[0]);
          if (!b || l > b.l) b = { sd, l };
        } // (as far to the side as the walls let it: along() puts l to the west)
        look = along(1.0, 0, 1.05);
        c = best(look, along(1.2, b.l * b.sd, 0.95), along(1.2, -b.l * b.sd, 0.95));
      }
      cam.shot(c, look);
      cam.shot([lerp(c[0], look[0], 0.08), c[1], lerp(c[2], look[2], 0.08)], look, 1.2);
    }
    await d.wait(0.12); // he sets himself
    P.noLayer = true;
    P.play(CL.kick, 0.1);
    SFX.tele();
    await d.tween(KICK_AT, (u) => {
      const e = u * u * (3 - 2 * u);
      P.pos.x = lerp(S[0], K[0], e);
      P.pos.z = lerp(S[1], K[1], e);
      P.yoff = Math.sin(PI * Math.min(1, u / 0.8)) * 0.07;
    }); // a skip in, off the front foot
    P.yoff = 0;
    // the heel lands
    {
      const hitAt = new T.Vector3(lerp(U.pos.x, P.pos.x, 0.3), 1.0, lerp(U.pos.z, P.pos.z, 0.3));
      SFX.kick();
      SFX.boom();
      stopMusic(0.25);
      G.hitstop = 0.2;
      G.shake = 0.45;
      G.slow = 1.9;
      U.flashCol = [0.6, 1, 0.92];
      U.flash = 0.18;
      U.hurtW = 0;
      U.hurtAmt = 0;
      U.eyeK = 3;
      U.unbound = true;
      U.play(CL.kicked, 0.03);
      G.level.flare = Math.max(G.level.flare, 0.75);
      shock(new T.Vector3(U.pos.x, 0, U.pos.z), 3.2, 0xffe2a0);
      FX.dust.emit(U.pos, 18, 2.8, 0x8a93a6, 0.7, { flat: 1, grav: -1 });
      FX.sparks.emit(hitAt, 36, 6, 0xffe890, 0.4, { vx: -nx * 4, vz: -nz * 4, up: 1, boost: 1.8 });
      FX.sparks.emit(hitAt, 30, 3, 0x9ff0e0, 1.0, { vx: -nx * 2.5, vz: -nz * 2.5, grav: -1, spread: 0.4, boost: 2 });
    } // steel off the plate, and glass off him
    await d.wait(0.45); // (the freeze, and a breath of the slow motion, still in profile: the stage's waits and tweens run in real time)
    // From the floor behind the captain and off his kicking side, his leg still out: the Usurper goes back through the doorway, and the light reaches out and takes him.
    // (Upright, the captain is kept to the edge of the shot, his heel coming in from it, and the shot is the Usurper going.)
    let low;
    {
      const look = portrait
        ? [lerp(U1[0], door.x, 0.5), 1.25, lerp(U1[1], door.z, 0.5)]
        : [lerp(K[0], door.x, 0.45), 1.15, lerp(K[1], door.z, 0.45)];
      const cs = portrait
        ? [
            along(3.0, -1.6, 0.55),
            along(3.0, 1.6, 0.55),
            along(3.0, -1.0, 0.55),
            along(3.0, 1.0, 0.55),
            along(5.0, -0.9, 2.6),
            along(5.0, 0.9, 2.6),
          ]
        : [
            along(3.4, -2.0, 0.6),
            along(3.4, 2.0, 0.6),
            along(3.4, -1.2, 0.6),
            along(3.4, 1.2, 0.6),
            along(5.0, -1.0, 2.5),
            along(5.0, 1.0, 2.5),
          ]; // (l < 0 is his right, the leg he kicks with; well off the line, or his body hides the leg; last, from high up behind)
      low = best(look, ...cs);
      cam.shot(low, look);
      const ends = portrait ? [lerp(U1[0], -0.35, 0.9), 1.35, look[2]] : look; // (upright, it turns with him to where he will hang)
      cam.shot([lerp(low[0], look[0], 0.12), 0.62, lerp(low[2], look[2], 0.12)], ends, 2.4);
    }
    d.until(() => P.ct >= 1.4).then(
      () => {
        P.stop(0.9);
        P.state = 'loco';
        P.noLayer = false;
        P.calm = true;
      },
      () => {},
    ); // and he comes down off it and stands
    const fx0 = U.pos.x,
      fz0 = U.pos.z,
      hold = new T.Vector3(),
      pull = beam(new T.Vector3(door.x * 0.5, 2.6, -28.3), chest(hold)); // the Door's light reaches out for him
    const slowly = (dur, fn) => {
      const t0 = G.time;
      return d.until(() => {
        const u = Math.min(1, (G.time - t0) / dur);
        fn(u);
        return u >= 1;
      });
    }; // a tween in game time, so the slow motion slows it
    await slowly(0.7 + Math.hypot(door.x - fx0, door.z - fz0) * 0.07, (u) => {
      U.pos.x = lerp(fx0, door.x, u);
      U.pos.z = lerp(fz0, door.z, u);
      U.yoff = 0.45 * U.scale * Math.sin((Math.min(1, u / 0.4) * PI) / 2);
      pull.u = clamp((u - 0.1) / 0.3, 0, 1) ** 2;
      chest(pull.to);
      G.level.flare = Math.max(G.level.flare, 0.45 + 0.45 * u);
      if (Math.random() < 0.7)
        FX.sparks.emit(
          hold.set(U.pos.x + rnd(-0.4, 0.4), U.pos.y + U.yoff + rnd(0.3, 1.8), U.pos.z),
          1,
          0.5,
          0x9ff0e0,
          0.8,
          { grav: 0, vz: -4, spread: 0.2, boost: 2 },
        );
    });
    // His sword stays out (owner, 4 Dec 2026; docs/story.md, The books): the Door takes only what was his, and the sword never
    // was. (It used to be left in the air across the doorway with nobody holding it: owner, 28 Dec 2026, "his sword just floats
    // there".) At the last moment he drives its point into the stone on his right and hangs from it by one arm, the light hauling
    // at him, till the leaves shut on the blade and it breaks. With nothing left to hold he is gone, the hilt with him; the pieces
    // are thrown out and away up the hall, out into the world, where they will be found.
    const tipJ = U.rig.wTip,
      socket = new T.Vector3(-1.97, 2.95, -27.42), // (8 cm inside the doorway's edge, on the side of his sword hand, before the leaf that comes out there)
      point = new T.Vector3(),
      point0 = new T.Vector3(),
      own = new Float32Array(PZ.hang.length),
      bMat = U.rig.bladeMat,
      bCol0 = bMat.color.clone(),
      bLit = new T.Color(1.1, 3, 2.7); // (its glass lit from within, against the light behind it; twice what it is seen as, for all of him is darkened)
    // Where the point went in: a chipped hole in the side of the doorway and cracks running out of it, spreading as he is hauled at.
    const hole = G.prop(brokenStone());
    hole.position.set(-1.886, 2.906, -27.454); // (measured: where the blade meets the face of the stone)
    hole.visible = false;
    const round = G.prop(halo());
    const h = { in: 0, t: -1, off: -1, dark: 0 }; // how far the thrust has gone; seconds since it struck; since the blade broke; how dark he is against the light
    const sway = () => {
      // carried on by his own weight as it catches him, then back, then hauled out level, a little more all the time
      if (h.t < 0) return 0.6;
      const pulled = clamp(h.t / 1.15, 0, 1);
      return (
        0.1 +
        0.55 * pulled * pulled +
        0.5 * Math.exp(-7 * h.t) * Math.cos(15 * h.t) +
        0.035 * pulled * Math.sin(h.t * 49)
      );
    };
    U.layer = (cur) => {
      const s = sway(),
        g = h.off < 0 ? 0 : Math.min(1, h.off / 0.2);
      for (let i = 0; i < own.length; i++) {
        const v = lerp(PZ.hang[i], PZ.haul[i], s);
        own[i] = lerp(cur[i], lerp(v, PZ.gone[i], g), h.in);
      }
      return own;
    };
    U.root.updateMatrixWorld(true);
    tipJ.getWorldPosition(point0);
    const hung = d.every((dt) => {
      if (h.t >= 0) h.t += dt;
      if (h.t >= 0 && h.off < 0) {
        hole.scale.setScalar(0.55 + 0.45 * Math.min(1, h.t / 1.1));
        if (Math.random() < dt * 40) FX.grit.emit(hole.position, 1, 0.5, 0xaab4c4, 0.8, { vx: 0.5 });
      }
      if (h.off >= 0) {
        h.off += dt;
        U.pos.z -= (0.5 + h.off * 13) * dt;
      } else {
        // he hangs from the point: it is where it is, and all of him goes round it
        U.root.updateMatrixWorld(true);
        tipJ.getWorldPosition(point);
        hold.lerpVectors(point0, socket, h.in).sub(point);
        U.pos.x += hold.x;
        U.pos.z += hold.z;
        U.yoff += hold.y;
        G.level.flare += (0.35 - G.level.flare) * Math.min(1, dt * 7); // (the light behind him not so bright that he is lost in it)
      }
      U.root.position.set(U.pos.x, U.pos.y + U.yoff, U.pos.z);
      for (const m of U.rig.mats) m.color.setScalar(1 - 0.5 * h.dark);
      bMat.color.lerpColors(bCol0, bLit, h.dark);
      // the air of the ward going in past him
      hold.set(rnd(-1.8, 1.8), rnd(0.3, 4.6), rnd(-27.2, -26.2));
      FX.sparks.emit(hold, 1, 0.3, 0x9ff0e0, 0.5, { grav: 0, vz: -9, spread: 0.1, boost: 1.6 });
      // and the light closed round him where he goes into it: without this he is cut off there in a line
      U.rig.J.chest.getWorldPosition(hold);
      U.rig.J.hips.getWorldPosition(point);
      hold.lerp(point, clamp((-28.3 - hold.z) / Math.min(-0.05, point.z - hold.z), 0.15, 1));
      round.position.set(hold.x, hold.y - 0.12, hold.z + 0.3);
      round.material.color.setRGB(0.62, 1, 0.95).multiplyScalar((1.1 - 0.6 * h.dark) * h.in + 2.2 * Math.max(0, h.off));
    });
    pull.end(0.2);
    turn(U, -0.25, 0.2).catch(() => {});
    await slowly(0.17, (u) => {
      h.in = u * u;
    });
    h.in = 1;
    h.t = 0;
    // the point goes in, and he is brought up short
    SFX.bite();
    const draw = SFX.pull(); // the Door's whole force on him, from here till the leaves meet (his flight is silent: owner, 28 Dec 2026)
    G.hitstop = 0.07;
    G.shake = 0.3;
    hole.visible = true;
    FX.sparks.emit(hole.position, 34, 4, 0xffe890, 0.4, { vx: 2, boost: 1.8 });
    FX.grit.emit(hole.position, 26, 2.2, 0xaab4c4, 0.9, { vx: 1.2, up: 0.6 });
    d.tween(0.3, (u) => {
      h.dark = u;
    }).catch(() => {});
    const broken = () => {
      // where the leaf meets the blade; what is behind it goes in with him
      U.root.updateMatrixWorld(true);
      tipJ.getWorldPosition(point);
      const hilt = tipJ.parent.getWorldPosition(new T.Vector3()),
        dir = point.clone().sub(hilt).normalize(),
        b = hilt.clone().addScaledVector(dir, (-27.68 - hilt.z) / Math.max(0.1, dir.z));
      for (const m of U.rig.blade) m.visible = false;
      hole.children[1].visible = false; // (its light was the blade's)
      h.off = 0;
      breakGlass(b, dir, b.distanceTo(point), {
        n: 14,
        nAway: 6,
        scale: 1.6,
        kick: new T.Vector3(0.6, 0.8, 3.0),
        away: new T.Vector3(0, 0.12, 1),
      });
      FX.sparks.emit(b, 30, 1.2, 0xffffff, 0.25, { grav: 0, boost: 3 }); // (a white flash where it goes)
      FX.sparks.emit(b, 60, 4.5, 0x9ff0e0, 0.7, { vz: 2, boost: 2.2 });
      FX.grit.emit(b, 40, 3, 0xc8fff2, 1.0, { vz: 1.5, up: 1 });
      SFX.sunder();
      draw.to(0.65, 0.05); // (a little out of the way of the break, and then all of it as he goes; no leap from quiet to loud: owner, 29 Dec 2026)
      d.wait(0.14).then(
        () => draw.to(1.05, 0.4),
        () => {},
      );
      G.hitstop = Math.max(G.hitstop, 0.08);
      G.shake = Math.max(G.shake, 0.3);
      G.level.flare = 0.7;
    };
    const taken = () => {
      hung();
      U.layer = null;
      U.gone = true;
      G.boss = null;
      U.setVisible(false);
      round.visible = false;
      U.yoff = 0;
      G.level.flare = 1;
      FX.sparks.emit(new T.Vector3(0.2, 2, -28.1), 60, 5, 0x9ff0e0, 0.8, { grav: 0, vz: -3, spread: 0.8, boost: 2 });
      playMusic('sealed', { loop: false, cross: 0, fade: 1.5 }); // it opens very quietly and builds through the sealing and the cards that follow
    };
    // The leaves are coming already: seen from the floor behind the captain, then close, from the ward and from beyond the captain,
    // who can be anywhere on it (he is not drawn while this shot lasts).
    let broke = false,
      in_ = false;
    const shut = d.wait(0.12).then(() =>
      d.tween(1.75, (u) => {
        G.level.doorOpen(1 - u * u);
        if (!broke) {
          const e = G.level.doorU,
            hilt = tipJ.parent.getWorldPosition(new T.Vector3());
          tipJ.getWorldPosition(point);
          const cross = Math.abs(
            lerp(hilt.x, point.x, clamp((-27.68 - hilt.z) / Math.max(0.1, point.z - hilt.z), 0, 1)),
          );
          if (1.95 * e * e * (3 - 2 * e) < cross + 0.03) {
            broke = true;
            broken();
          }
        } else if (!in_ && h.off > 0.34) {
          in_ = true;
          taken();
        }
      }),
    );
    shut.catch(() => {});
    await d.wait(0.34);
    P.setVisible(false);
    {
      const c = portrait ? [0.4, 1.35, -24.2] : [1.0, 1.6, -24.95],
        look = portrait ? [-0.6, 2.05, -27.8] : [-0.62, 2.16, -27.8];
      cam.shot(c, look, 0, { lens: portrait ? 1.3 : 0.8 });
      cam.shot([lerp(c[0], look[0], 0.07), c[1], lerp(c[2], look[2], 0.07)], look, 1.7);
    }
    await shut;
    G.level.doorOpen(0);
    if (!broke) broken();
    if (!in_) taken();
    draw.end(0.07);
    SFX.slam();
    const wind = SFX.pull(0.42, 1.3, true); // the Door's force again, half as loud as it was on him: from here till the court is clear, unbroken
    G.shake = 0.3;
    G.level.flare = 1;
    FX.sparks.emit(SEAL, 50, 3, 0xbff5ea, 0.7, { boost: 2 });
    await d.wait(0.8); // (the pieces go by, up the hall)
    P.setVisible(true);
    // What the seal costs: everything of his goes in with him. It is not run backwards (owner, 30 Nov 2026: it must not read
    // as time rewinding): the blood is drawn out along the floor and into the glass, the one he cut down as the captain came in goes
    // to light where she lies, from the far end of her, and the captain's wounds, which were his doing, go too, so he is left clean and
    // unhurt. (Owner, 30 Dec 2026: "should we show things getting sucked in?" All of it was done before as well, below the picture:
    // the camera looked up at the Door. Now it looks down the floor at it, past her and past him.) The Door is shut: only light, blood
    // and dust go into it, and nothing that is solid.
    const air = draught(),
      hp0 = P.hp,
      from = new T.Vector3(),
      to = new T.Vector3(),
      far0 = Math.hypot(last.pos.x, last.pos.z - DOOR.z),
      asWas = takes(last.root);
    last.lie(C(0.1, [0, PZ.back])); // (out of the picture: as she fell, her sword stood up off the floor)
    let rt = 0;
    taking.door.copy(DOOR);
    taking.top = 99;
    taking.front = far0 + 3;
    if (opts.blood) {
      // what she bled dried long ago, and there is always some of it to go
      FX.stains.add(last.pos.x + 0.25, last.pos.z - 0.3, 0.5, 60, 0, null, 12);
      FX.stains.add(last.pos.x - 0.35, last.pos.z + 0.45, 0.36, 60, 0, null, 12);
      FX.stains.add(last.pos.x + 0.9, last.pos.z - 1.5, 0.3, 60, 0, null, 12);
    }
    const spots = FX.stains.spots();
    d.wait(0.35).then(
      () => FX.stains.take(2.3, DOOR),
      () => {},
    );
    const rev = d.every((dt) => {
      rt += dt;
      air.step(dt);
      P.hp = lerp(hp0, 100, Math.min(1, rt / 1.6));
      P.wet = Math.max(0, P.wet - dt);
      P.draft = Math.min(1, rt * 3);
      P.draftTo = Math.atan2(DOOR.x - P.pos.x, DOOR.z - P.pos.z);
      G.level.flare = Math.max(G.level.flare, 0.4 + 0.2 * Math.sin(rt * 9));
      taking.front = far0 + 3 - 4.6 * clamp((rt - 0.75) / 1.8, 0, 1);
      for (let i = 0; i < 2; i++) {
        // the air of the hall, low along the floor and up its walls
        if (Math.random() > dt * 50) continue;
        const down = Math.random() < 0.6;
        from.set(rnd(-2.2, 2.2), down ? rnd(0.05, 0.4) : rnd(0.4, 3.4), rnd(-23, Math.min(-19, cam.pos.z - 1.8)));
        to.set(from.x * 0.6, down ? rnd(0.3, 1.2) : rnd(1.2, 3.4), DOOR.z);
        air.add(from, to, { color: down && i ? 0xb8a88c : 0x9ff0e0, k: 0.55, w: 0.03, len: 1.9, sp: 1.5, acc: 15 });
        FX.sparks.emit(from, 1, 0.3, 0x9ff0e0, 1.1, { grav: 0, vz: -7, spread: 0.2, boost: 1.4 });
        if (down) FX.dust.emit(from, 1, 0.2, 0x6f7a86, 1, { grav: 0, vz: -5, spread: 0.2 });
      }
      if (opts.blood && rt > 0.3 && rt < 2 && spots.length)
        for (let i = 0; i < 2; i++) {
          const s = spots[(Math.random() * spots.length) | 0];
          from.set(s.x + rnd(-0.15, 0.15), 0.08, s.z + rnd(-0.15, 0.15));
          FX.blood.emit(from, 1, 0.15, 0x5e0a0e, 1.0, { grav: -0.8, vz: -6.5, spread: 0.05 });
        } // off the floor and away into the glass, not back up into the wounds
      if (rt > 1.1 && rt < 2.5)
        for (let i = 0; i < 3; i++) {
          // and she with it, off the edge of what is left of her
          const z = DOOR.z + taking.front - 0.8; // (the edge is ragged, and most of it nearer)
          from.set(last.pos.x + rnd(-0.5, 0.5), rnd(0.05, 0.35), clamp(z, last.pos.z - 1, last.pos.z + 1));
          FX.sparks.emit(from, 1, 0.5, 0x9ff0e0, 1.1, { grav: -0.8, vz: -6, spread: 0.1, boost: 2.2 });
          if (i === 0) air.add(from, to.set(rnd(-0.8, 0.8), rnd(0.5, 1.6), DOOR.z), { k: 0.9, w: 0.045, sp: 2 });
        }
    });
    {
      // Down the hall at the Door, past her on the floor and him on his feet, who can be anywhere: from where neither is before the other and
      // both are in the picture, the nearest such place (an upright phone sees half as far to the sides).
      const wide = portrait ? 0.46 : 0.85,
        yaw = (x, z, a, b) => Math.atan2(a - x, z - b);
      let at = null,
        least = 1e9;
      for (let back = portrait ? 4 : 3.2; back < 8.5; back += 0.4)
        for (let x = -1.9; x < 1.95; x += 0.2) {
          const z = Math.max(last.pos.z + 0.5, P.pos.z) + back;
          if (z > -12.6) continue;
          const him = yaw(x, z, P.pos.x + (last.pos.x < P.pos.x ? 0.45 : -0.45), P.pos.z), // (his far side, with room for him to turn)
            her = yaw(x, z, last.pos.x + (last.pos.x < P.pos.x ? -0.5 : 0.5), last.pos.z), // (the side of her away from him)
            to = yaw(x, z, 0, DOOR.z),
            lo = Math.min(him, her, to),
            hi = Math.max(him, her, to),
            bad =
              Math.max(0, hi - lo - wide) * 60 +
              Math.max(0, 0.26 - Math.abs(him - her)) * 40 +
              back +
              Math.abs(hi + lo - 2 * to);
          if (bad < least) {
            least = bad;
            at = [x, z, (hi + lo) / 2];
          }
        }
      const [x, z, a] = at,
        away = z + 25.6,
        on = portrait ? 0.25 : 0.7, // (how far it goes in: on an upright phone he is soon at the edge)
        look = [x + Math.tan(a) * away, portrait ? 0.95 : 0.8, -25.6];
      cam.shot([x, portrait ? 1.9 : 1.25, z], look);
      cam.shot([x + Math.tan(a) * on, portrait ? 1.8 : 1.05, z - on], look, 4.8);
    }
    // (Owner, 30 Dec 2026: "can we have the hero looking around like he doesn't know what's going on rather than just standing there".) He
    // turns to her as she goes, stepping; his head goes after the light, down the floor and up the Door; then to the wall on his other
    // side and up it; then down, tipped, to the bare stone where she lay.
    const turned = wrap(P.angleTo(last) - P.face),
      half = clamp(turned * 0.6, -1.2, 1.2), // (how much of it his feet do; his head has the rest)
      sd = Math.sign(turned) || 1,
      f0 = P.face,
      swing = (by, sec) => {
        // his feet go round with him
        P.stepRound = true;
        return turnTo(d, P, f0 + by, sec).then(() => {
          P.stepRound = false;
        });
      },
      about = async () => {
        const toHer = clamp(turned - half, -0.9, 0.9);
        await d.wait(0.1);
        headTo(d, toHer * 0.6 + half * 0.4, 0.35, 0, 0.4).catch(() => {});
        await swing(half, 0.7);
        await headTo(d, toHer, 0.62, 0, 0.3);
        await d.wait(0.5);
        const there = clamp(wrap(Math.atan2(-P.pos.x, DOOR.z - P.pos.z) - P.face), -0.9, 0.9);
        await headTo(d, there, -0.15, 0, 0.6);
        headTo(d, -0.8 * sd, -0.45, 0, 0.6).catch(() => {});
        await swing(-0.95 * sd, 0.75);
        await d.wait(0.35);
        headTo(d, 0.75 * sd, 0.6, 0.14 * sd, 0.65).catch(() => {});
        await swing(0.3 * sd, 0.75);
      };
    about().catch(() => {});
    await d.wait(2.75);
    clearBlood(); // there is nothing on the floor any more; the air goes on drawing, and so does the wind, into the court
    last.setVisible(false);
    asWas();
    P.hp = 100;
    P.wet = 0;
    await d.wait(1.85);
    // (Director's audit, Dec 2026, item 1: the twist used to be explained before it was shown.) He no longer says what the seal
    // takes, and nothing is said here at all: the player is to walk up into it knowing no more than he does. What the seal does is said
    // once, much later, by the voice in the sergeant (the tracks north).
    // (Owner, 5 Dec 2026.) Nobody is seen behind the glass: the shape with the lit eyes is kept for the end of the tracks north, so the
    // monster isn't shown the moment he is shut in. And the court is first seen as the war left it, with the war going out of it.
    // (Owner, 30 Dec 2026.) That is seen now: the seal's edge comes in over the court from its far end to the doors, and what the war left
    // goes to light as it passes, or flies (world/taking.js). Then nothing moves; the pieces of the sword come out, the one thing that
    // leaves (owner, 4 Dec 2026: off across the land; they are what the end of the tracks north finds); the court is seen bare; and a flash of
    // the glass's light has it whole. The washes were three seconds and more of nothing to see: they are flashes.
    ui.fade(1, 0.3, PALE);
    await d.wait(0.36);
    rev();
    G.resetWorld({
      site: 'fore',
      sky: ['ember', 'evening'],
      player: [FORE.x, FORE.z - 15.6, 0],
      corin: null,
      pull: true,
    });
    P.setVisible(false);
    P.controlEnabled = false;
    G.cinematic = true;
    ui.cinematic(true);
    ui.letterbox(true);
    const war = G.level.court,
      streaks = draught();
    war.begin();
    cam.shot(fx3(2.2, 5.4, 12.2), fx3(-0.4, 4.6, -13));
    cam.shot(fx3(1.2, 4.6, 7.4), fx3(-0.2, 4.2, -13), 13);
    ui.fade(0, 0.7, PALE);
    await d.wait(0.75);
    const sky = d.tween(7, (u) => G.level.setDawn(u * u * (3 - 2 * u)));
    let edge = war.far,
      drawn = 0;
    const lift = d.every((dt) => {
      streaks.step(dt);
      if (drawn >= 1) return war.fly(dt);
      drawn = Math.min(1, drawn + dt / 3.9);
      edge = lerp(war.far, -2, 0.55 * drawn + 0.45 * drawn * drawn); // (quicker as there is less of it)
      war.to(edge, dt);
      war.shed(edge, dt, streaks);
    });
    await d.until(() => drawn >= 1);
    // it is all in, and it stops
    wind.end(0.12);
    SFX.amb(null, 0, 0.6);
    FX.sparks.emit(new T.Vector3(FORE.x, 1.6, FORE.z - 13.6), 60, 4, 0x9ff0e0, 0.6, {
      grav: 0,
      spread: 0.7,
      boost: 2.2,
    });
    d.tween(0.5, (u) => war.dim(1 - u)).catch(() => {});
    await d.wait(0.75);
    [
      [-0.9, 0.45, 0.3],
      [0.85, 0.5, 0.25],
      [-0.3, 0.55, 0.8],
      [0.45, 0.4, 0.8],
      [0.1, 0.7, 0.6],
    ].forEach(([x, y, z], i) =>
      d.wait(i * 0.16).then(
        () => {
          const p = new T.Vector3(FORE.x + rnd(-0.6, 0.6), rnd(1.4, 2.8), FORE.z - 13),
            away = new T.Vector3(x, y, z);
          streaks.behind(glassPiece(p, new T.Vector3(0, 2, 2), { away, hang: 0, size: 0.3, speed: 22, life: 2.6 }), {
            k: 2,
            w: 0.2,
            len: 5,
          });
        },
        () => {},
      ),
    );
    await d.wait(2);
    ui.fade(1, 0.16, PALE);
    await d.wait(0.2);
    lift();
    G.level.setAfter(true);
    // somebody crossing before the doors, and one of the watch standing easy by them. Extras walk straight lines and don't
    // avoid obstacles, so the clerk's line runs between the cypress tubs (x ±3.5, z -9) and the braziers by the doors
    // (x ±2.9, z -12.3), along the runner's foot (owner, 1 Dec 2026: he used to walk through the tubs); the soldier stands clear of it.
    new Extra(LOOKS.scribe, FORE.x + 5.6, FORE.z - 10.7, -PI / 2).go(FORE.x - 6.6, FORE.z - 10.7, 1.25);
    new Extra(LOOKS.line, FORE.x - 1.9, FORE.z - 12.1, 0.5);
    ui.fade(0, 0.8, PALE); // (after them: they are made, and drawn once, while the screen is still pale)
    await sky;
    await d.wait(3.2);
    ui.fade(1, 1.8);
    await d.wait(1.5);
    stopMusic(3.5);
    await d.wait(0.5);
    ui.letterbox(false);
    P.setVisible(true); // (owner, 8 Dec 2026: the music winds down half a second sooner than at the cut to the halls; the halls' own call then does nothing)
  },
});
