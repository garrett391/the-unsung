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
import { stage, camTip, stroll, turnTo, fx, fx3, hx, hx3 } from '../helpers.js';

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
        return e;
      };
    let left = false;
    const speak = async (f) => {
      for (const [who, text] of f.lines) {
        if (left) return;
        ui.say(who, text, lineT(text));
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
      person(new Extra(LOOKS.scribe, ...fx(7.4, -10.8), 0), [
        ['Clerk', 'You look a bit lost, friend.'],
        [HIM, 'The door down there. The glass one.'],
        ['Clerk', "That old thing? It's been shut as long as anyone remembers. Nobody even knows what it's for."],
      ]),
      [
        [7.0, 11.2, 5],
        [7.4, -10.8, 6],
      ],
      1.25,
    ).catch(() => {}); // a clerk between the east wing and the gate
    person(new Extra(LOOKS.carter, ...fx(8.2, -5.4), 0.6), [
      ['Carter', 'Mind the sacks. ...Rough night? Looks like you slept in all that.'],
    ]); // unloading the cart under the east wall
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
        if (dist < 2.7 && !e.stopped) {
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
        if (e.stopped && dist > 3.8) {
          e.stopped = false;
          e.watch = null;
          if (e.resume) e.to = e.resume;
          else e.faceTo = f.home;
          e.resume = null;
        }
      }
    });
    cam.shot(fx3(3.4, 1.3, -6.6), fx3(0, 2.4, -13.4));
    cam.shot(fx3(3.6, 1.5, -5.2), fx3(0.1, 1.75, -11.2), 4, { lens: 0.6 });
    ui.fade(0, 2.2); // on the doors: he comes out of the dark into the sun, walking as the picture comes up (owner, 29 Dec 2026: he stood there a second)
    // (Owner, 29 Dec 2026: have him look about him as he comes out, puzzled.) His helm is shut, so his head and his feet say it: it goes to one
    // side and the other as he walks, and he slows and stops. Near by: along the wall, and down, tipped to one side, to the bare stone where
    // a knight lay dead as he went in (`forecourt.js`, 1.9, -8.6); then he turns right round to the dark he has come out of. As he turns back
    // the camera is behind him, on the court, and goes from there to the play camera without a cut.
    const head = (y, p, r, dur) => {
      const [y0, p0, r0] = [P.lookY, P.lookP, P.lookR];
      return d.tween(dur, (u) => {
        const k = u * u * (3 - 2 * u);
        P.lookY = y0 + (y - y0) * k;
        P.lookP = p0 + (p - p0) * k;
        P.lookR = r0 + (r - r0) * k;
      });
    };
    const out = stroll(d, ...fx(0, -10.4), 1.4, 7);
    out.catch(() => {}); // (left while his head turns: it is waited for below)
    await d.wait(1.1);
    await head(0.6, -0.1, 0, 0.7);
    if (P.walk) P.walk.sp = 1.05;
    await head(-0.55, -0.05, 0, 0.95);
    await out;
    cam.hold(fx3(-1.25, 1.5, -7.9), fx3(-0.15, 1.45, -10.4), { lens: 0.8 });
    await d.wait(0.15);
    await head(0.95, -0.08, 0, 0.75);
    await d.wait(0.25);
    await head(0.8, 0.62, -0.16, 0.45);
    await d.wait(0.8);
    P.stepRound = true;
    head(0.8, 0, 0, 0.5).catch(() => {});
    await turnTo(d, P, 2.2, 1.05);
    P.stepRound = false;
    await d.wait(0.6);
    P.stepRound = true;
    head(0, 0, 0, 0.7).catch(() => {});
    const back = turnTo(d, P, 0, 1.1);
    back.catch(() => {});
    await d.wait(0.4);
    cam.hold(fx3(1.1, 1.65, -13.3), fx3(-0.25, 1.5, -8), { lens: 0.9 });
    await back;
    P.stepRound = false;
    await d.wait(0.1);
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
