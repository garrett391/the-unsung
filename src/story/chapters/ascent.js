// The 'ascent' chapter. Moved whole from mission.js; what several chapters share is in helpers.js.
import * as T from 'three';
import { G } from '../../core/game.js';
import { SFX, stopMusic, preloadMusic } from '../../core/audio.js';
import { PI, rnd, clamp, wrap } from '../../core/util.js';
import { ui } from '../../ui/hud.js';
import { cam } from '../../world/camera.js';
import { HALLS } from '../../world/halls.js';
import { FORE } from '../../world/forecourt.js';
import { FX } from '../../gfx/fx.js';
import { Extra } from '../../actors/extra.js';
import { LOOKS } from '../../actors/data.js';
import { OBSTACLES } from '../../world/level.js';
import { work } from '../../world/craft.js';
import { sack } from '../../world/joinery.js';
import { stage, headTo, camTip, stroll, fx, fx3, hx, hx3 } from '../helpers.js';

// The carter in the restored court (owner, 1 Jan 2027: "can we have the guy by the sacks doing something rather than standing
// there"). He unloads his cart: a sack off its tail, over to the awning by the wall, down on the pile, and back for the next.
// SACKS: where each lies on the cart, and where it goes (x, height, z in the court, and how it is turned), in the order he takes them.
const TAIL = [9.3, -4.85],
  CART = [9.3, -3.2],
  SACKS = [
    [-0.03, 1.07, -0.34, 3.26, 8.96, 0.01, 3.2, 1.65],
    [0.04, 1.07, 0.3, 3.04, 8.98, 0.01, 4.15, 1.5],
    [0.05, 0.765, -0.68, 3.2, 8.95, 0.01, 5.1, 1.62],
    [-0.04, 0.765, -0.04, 3.06, 8.97, 0.32, 3.68, 1.52],
    [0.02, 0.765, 0.6, 3.24, 8.96, 0.32, 4.62, 1.63],
  ],
  HELD = new T.Vector3(0, -0.09, 0.31),
  ROUND = new T.Quaternion(0, 1, 0, 0); // (in his arms its neck is to his right, clear of the cart as he goes by it)
async function unload(d, e) {
  const P = G.player,
    load = SACKS.map(([x, y, z, r], i) => {
      const g = new T.Group(),
        W = work();
      sack(W, 0.31, { seed: 3 + i * 5, tint: 0xbaa47c });
      W.done(g);
      g.position.set(...fx3(CART[0] + x, y, CART[1] + z));
      g.rotation.y = r;
      return G.prop(g);
    });
  e.works = true;
  e.unbound = true; // (at the cart's tail and at the pile he stands nearer than what is laid round them lets anybody)
  // (What is waited for goes on past the end of a stage: he stops for good once the court has been left.)
  const here = () => {
    if (!G.extras.includes(e)) throw new Error('left');
  };
  // He goes along `way`, waits while he is spoken to or somebody stands where he is going, and ends facing `face`.
  const go = async (way, face) => {
    for (const [i, [x, z]] of way.entries()) {
      const [wx, wz] = fx(x, z),
        end = i === way.length - 1;
      while (Math.hypot(e.pos.x - wx, e.pos.z - wz) > (end ? 0.2 : 0.5) || e.stopped) {
        await d.until(() => !e.stopped && Math.hypot(P.pos.x - wx, P.pos.z - wz) > 0.9);
        e.go(wx, wz, e.work ? 1.15 : 1.35);
        await d.until(
          () =>
            e.stopped ||
            e.fixed ||
            Math.hypot(P.pos.x - wx, P.pos.z - wz) < 0.8 ||
            Math.hypot(e.pos.x - wx, e.pos.z - wz) < (end ? 0.15 : 0.5),
        );
        if (!e.stopped) e.to = null;
        if (e.fixed && Math.hypot(e.pos.x - wx, e.pos.z - wz) > (end ? 0.2 : 0.5)) await d.wait(0.1); // (somebody in his way)
      }
    }
    // (Spoken to as he turns, he looks at whoever it is, and turns back after.)
    do {
      await d.until(() => !e.stopped);
      e.faceTo = face;
      await d.until(() => e.stopped || e.faceTo == null);
    } while (e.stopped);
    here();
  };
  const at = new T.Vector3(),
    q = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0);
  for (const [i, [, , , , x, y, z, r]] of SACKS.entries()) {
    const g = load[i];
    await go(i ? [[7.75, 3.1], [7.75, -4.5], TAIL] : [TAIL], 0);
    // off the cart: pulled to its tail, then up over the board and into his arms
    e.busy = true;
    e.work = { kind: 'take', t0: G.time };
    await d.wait(0.5);
    const from = g.position.clone(),
      turn = g.quaternion.clone(),
      lip = from.clone();
    lip.z = Math.min(from.z, fx(0, CART[1] - 0.66)[1]);
    await d.tween(0.15 + (from.z - lip.z) * 0.35, (u) => g.position.lerpVectors(from, lip, u));
    await d.tween(0.6, (u) => {
      const s = u * u * (3 - 2 * u);
      e.rig.breast.localToWorld(at.copy(HELD));
      e.rig.breast.getWorldQuaternion(q);
      g.position.lerpVectors(lip, at, s);
      g.position.y += 0.16 * Math.sin(Math.PI * u);
      g.quaternion.slerpQuaternions(turn, q.multiply(ROUND), s);
    });
    e.rig.breast.add(g);
    g.position.copy(HELD);
    g.quaternion.copy(ROUND);
    await d.wait(0.25);
    e.work = { kind: 'load', t0: G.time };
    e.busy = false;
    await go(
      [
        [7.75, -4.5],
        [7.75, 3.1],
        [8.3, z],
      ],
      PI / 2,
    );
    // and down on the pile
    e.busy = true;
    e.work = { kind: 'put', t0: G.time, deep: y > 0.1 ? 0.7 : 1 };
    await d.wait(0.35);
    here();
    G.scene.attach(g);
    from.copy(g.position);
    turn.copy(g.quaternion);
    const to = new T.Vector3(...fx3(x, y, z)),
      lie = new T.Quaternion().setFromAxisAngle(up, r);
    if (turn.dot(lie) < 0) lie.set(-lie.x, -lie.y, -lie.z, -lie.w);
    await d.tween(0.5, (u) => {
      const s = u * u * (3 - 2 * u);
      g.position.lerpVectors(from, to, s);
      g.quaternion.slerpQuaternions(turn, lie, s);
    });
    here();
    if (y < 0.1) OBSTACLES.push({ x: to.x, z: to.z, r: 0.45 });
    await d.wait(0.8);
    e.work = null;
    e.busy = false;
  }
  // The cart is empty: he sees to the pile.
  for (;;) {
    await go([[8.3, 3.4 + rnd(0, 1.5)]], PI / 2);
    e.busy = true;
    e.work = { kind: 'reach', t0: G.time };
    await d.wait(3.4);
    e.work = null;
    e.busy = false;
    await d.wait(rnd(2, 4));
  }
}

// Back up through the halls (owner, Nov 2026: "we walk back out the hallway and everything is
// different"). The seal has taken the Usurper's years with it, so none of it happened: no dead,
// no glass, no blood, no torches, the Door's light gone, and daylight coming down the stair he
// came in by. He says nothing. He walks out; the camera looks once at the column where the knight died.
// Then the doors, and the same court he fought across (owner, Nov 2026): whole, in daylight, the gate
// open, the watch standing easy at it and people about their day. He crosses it and goes out by the gate.
stage('ascent', {
  async run(d) {
    ui.fade(1, 0);
    G.resetWorld({ site: 'halls', after: true, player: [...hx(0, -52.6), 0], corin: null, quiet: true });
    stopMusic(3.5); // (audit item 12: no music on the walk back up; the halls' own air, and then the court's birds. "Beneath the Sealed Glass" ends with the cut from the vault)
    preloadMusic('well'); // the yard's theme, for the road cards
    const P = G.player;
    G.cinematic = true;
    ui.cinematic(true);
    P.controlEnabled = false;
    P.calm = true;
    const motes = d.every((dt) => {
      if (Math.random() < dt * 14)
        FX.dust.emit(
          new T.Vector3(P.pos.x + rnd(-3, 3), rnd(0.4, 4.5), P.pos.z + rnd(-2, 12)),
          1,
          0.12,
          0xd8c8a8,
          3.2,
          { grav: 0.05, spread: 0.3 },
        );
    }); // dust hanging in the light
    cam.shot(hx3(0.9, 1.5, -49.6), hx3(0, 1.4, -57));
    cam.shot(hx3(1.4, 1.7, -48.2), hx3(-0.3, 2.2, -36), 6.5);
    ui.fade(0, 3); // from the dark stair where the light was, round to the empty halls
    await d.wait(1.6);
    P.face = 0;
    await d.wait(4.4);
    G.cinematic = false;
    ui.cinematic(false);
    cam.behind();
    P.controlEnabled = true;
    // (Audit item 8: no thoughts on the walk back up. The empty rotunda says the first; for the second, his head turns to the
    // column where she sat as he comes by it, and stays on it until he is well past.)
    {
      const [kx, kz] = hx(-2.95, -25.2);
      let ly = 0;
      const seat = d.every((dt) => {
        const dd = Math.hypot(kx - P.pos.x, kz - P.pos.z),
          want =
            dd < 6.5 && P.controlEnabled
              ? clamp(wrap(Math.atan2(kx - P.pos.x, kz - P.pos.z) - P.face), -1.15, 1.15)
              : 0;
        ly += (want - ly) * Math.min(1, dt * 3.5);
        P.lookY = ly;
        P.lookP = Math.abs(ly) * 0.22;
      });
      await d.until(() => P.pos.z > HALLS.z - 1.4);
      seat();
      P.lookY = 0;
      P.lookP = 0;
    }
    P.controlEnabled = false;
    ui.fade(1, 2.2);
    await d.wait(2.4);
    motes();
    G.resetWorld({ site: 'fore', after: true, sky: 'evening', player: [...fx(0, -15.4), 0], corin: null, quiet: true });
    SFX.amb('birds', 0.4, 5); // (owner, 2 Dec 2026) birds in the restored court: a recording. (No music under them now: audit item 12)
    G.cinematic = true;
    ui.cinematic(true);
    P.controlEnabled = false;
    P.calm = true;
    // (Owner, Nov 2026.) He can walk up to them. Nobody looks at him until he does; then they turn to him and go back to
    // their day. Second pass (owner, 17 Nov 2026): not "sir". Nobody knows his badge (the order was born in the taken
    // years), so he is a stranger in odd armour, and they are puzzled by him, casually, the way anyone would be. He asks
    // a few short, stunned things and gets blank looks back. Drafts. His lines are labelled with what he is to them,
    // a stranger (owner, 17 Nov 2026: an empty label read as the last speaker going on); later he is the yard hand.
    const HIM = 'Stranger',
      lineT = (text) => Math.max(2.4, 1.2 + text.length * 0.05);
    const folk = [],
      person = (e, lines) => {
        folk.push({ e, lines, home: e.face });
        e.voice = lines?.find(([who]) => who !== HIM)[0];
        return e;
      };
    let left = false;
    const speak = async (f) => {
      for (const [who, text] of f.lines) {
        if (left) return;
        ui.say(who, text, lineT(text), who === HIM ? P : f.e);
        const t0 = G.time,
          len = lineT(text) + 0.5,
          gone = () => P.dist(f.e) > 4.6;
        await d.until(() => G.time - t0 > len || gone() || left);
        if (gone() && !left) {
          ui.hideDialogue();
          quiet = G.time + 0.3;
          return;
        }
      }
      f.over = true;
    }; // (owner, 5 Dec 2026: walk away mid-talk and it stops, so the next person can be heard at once) // a clear beat between speakers, so a new line reads as a new card
    for (const sd of [-1, 1])
      person(
        new Extra(LOOKS.line, ...fx(sd * 1.95, 12.7), (-sd * PI) / 2),
        sd < 0 // the gate's watch, facing each other across the way out
          ? [
              ['Gate watch', "Hang on. Where'd you come from? I've had this gate since sunrise."],
              [HIM, 'From below.'],
              ['Gate watch', "...Huh. Could've sworn nobody went in."],
            ]
          : [
              ['Gate watch', "That's a lot of steel for a day this warm."],
              [HIM, "Where's the glass army?"],
              ['Gate watch', 'The what? Glass army? ...You feeling all right?'],
            ],
      );
    const walk = async (e, pts, sp) => {
      for (;;)
        for (const [x, z, rest] of pts) {
          e.go(...fx(x, z), sp);
          await d.until(() => e.fixed && !e.stopped);
          await d.wait(rest);
        }
    }; // someone going to and fro on an errand
    walk(
      person(new Extra(LOOKS.line, ...fx(-9.4, 8.6), 2.2), [
        ['Sentry', "Don't know that badge. Whose are you?"],
        [HIM, 'The knights. We held this court.'],
        ['Sentry', 'Knights? Never heard of them. ...Mind how you go.'],
      ]),
      [
        [-9.2, -8.5, 3.5],
        [-9.4, 8.6, 3.5],
      ],
      1.3,
    ).catch(() => {}); // a sentry pacing the west wall
    walk(
      person(new Extra(LOOKS.scribe, ...fx(6.25, -10.8), 0), [
        // (Owner, 1 Jan 2027: "improve the dialogue". He asks the one thing he would want to know, and the answer undoes the war.)
        ['Clerk', 'You look lost, friend.'],
        [HIM, 'The glass door, down below. Is it still shut?'],
        ['Clerk', "Still? It's never been open."],
      ]),
      [
        [7.45, 11.2, 5],
        [6.25, -10.8, 6],
      ],
      1.25,
    ).catch(() => {}); // a clerk between the east wing and the gate
    unload(
      d,
      person(new Extra(LOOKS.carter, ...fx(...TAIL), 0), [
        ['Carter', 'Mind the sacks. ...Rough night? Looks like you slept in all that.'],
      ]),
    ).catch(() => {}); // unloading the cart under the east wall
    {
      const off = { ...LOOKS.line, shield: undefined, weapon: 'none' }; // two of the watch off duty, talking
      person(new Extra(off, ...fx(-7.4, -1.3), 0), [
        ['Soldier', '...and she says the wells are good right out to the dunes this year. Oh. Can we help you?'],
        [HIM, 'There was a barricade. Right here.'],
        ['Soldier', "Here? There's never been anything here but carts."],
      ]);
      person(new Extra(off, ...fx(-7.4, -0.1), PI, { scale: 1.03 }), null);
    }
    let quiet = 0;
    const chat = d.every(() => {
      if (!P.controlEnabled) return;
      for (const f of folk) {
        const e = f.e,
          dist = P.dist(e); // (one speaks at a time: the next waits until the one before has finished)
        const on = e.works && f.over; // (he has said what he had to say, and gets on with it, whoever is standing there)
        if (dist < 2.7 && !e.stopped && !e.busy && !on) {
          e.stopped = true;
          e.faceTo = null;
          e.watch = P;
        }
        if (e.stopped && !f.said && f.lines && G.time > quiet) {
          f.said = true;
          quiet = G.time + f.lines.reduce((s, [, t]) => s + lineT(t) + 0.5, 0.4);
          speak(f).catch(() => {});
        }
        if (e.stopped && e.to) {
          e.resume = e.to;
          e.to = null;
        } // whatever errand it was on waits
        if (e.stopped && (dist > 3.8 || on)) {
          e.stopped = false;
          e.watch = null;
          if (e.resume) e.to = e.resume;
          else if (!e.works) e.faceTo = f.home;
          e.resume = null;
        }
      }
    });
    cam.shot(fx3(3.4, 1.3, -6.6), fx3(0, 2.4, -13.4));
    cam.shot(fx3(3.6, 1.5, -5.2), fx3(0.1, 1.75, -11.2), 4, { lens: 0.6 });
    ui.fade(0, 2.2); // on the doors: he comes out of the dark into the sun, walking as the picture comes up (owner, 29 Dec 2026: he stood there a second)
    // (Owner, 29 Dec 2026: have him look about him as he comes out, puzzled.) His helm is shut, so his head and his feet say it: it goes to one
    // side and the other as he walks, and he slows and stops. Near by: along the wall, and down, tipped to one side, to the bare stone where
    // a knight lay dead as he went in (`forecourt.js`, 1.9, -8.6). As his head comes up the camera is behind him, on the court, and goes from
    // there to the play camera without a cut. (He turned right round to the dark he had come out of, and back: cut, owner, 30 Dec 2026.)
    const out = stroll(d, ...fx(0, -10.4), 1.4, 7);
    out.catch(() => {}); // (left while his head turns: it is waited for below)
    await d.wait(1.1);
    await headTo(d, 0.6, -0.1, 0, 0.7);
    if (P.walk) P.walk.sp = 1.05;
    await headTo(d, -0.55, -0.05, 0, 0.95);
    await out;
    cam.hold(fx3(-1.25, 1.5, -7.9), fx3(-0.15, 1.45, -10.4), { lens: 0.8 });
    await d.wait(0.15);
    await headTo(d, 0.95, -0.08, 0, 0.75);
    await d.wait(0.25);
    await headTo(d, 0.8, 0.62, -0.16, 0.45);
    await d.wait(0.8);
    const up = headTo(d, 0, 0, 0, 0.75);
    up.catch(() => {});
    await d.wait(0.2);
    cam.hold(fx3(0.7, 1.65, -13.3), fx3(0.1, 1.5, -8), { lens: 0.9 });
    await up;
    await d.wait(0.15);
    P.lookY = P.lookP = P.lookR = 0;
    G.cinematic = false;
    ui.cinematic(false);
    cam.behind(null, 1.2);
    P.controlEnabled = true;
    // (Owner, 30 Nov 2026.) The lock button with nobody to lock on to brings the camera round behind him (cam.recenter): said
    // once, here, in the restored court after the Usurper, where nothing is going to hurt him and he can try it and look about.
    // (It was first put in the forecourt's opening by mistake.) A beat after control, so the shot settles first; it goes when
    // he tries it, after twelve seconds, or as he leaves by the gate.
    camTip(d, () => left); // (owner, 5 Dec 2026: back here, where it was: he can look about with nothing to hurt him)
    await d.until(() => P.pos.z > FORE.z + 16.2); // out under the gate, onto the road
    left = true;
    chat();
    ui.hideDialogue();
    P.controlEnabled = false;
    ui.fade(1, 2.2);
    SFX.amb(null, 0, 2.4);
    await d.wait(2.4);
  },
});
