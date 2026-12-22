// The first night at the ruins ('intro' to 'dawn'): out of the campaign, kept for Book Two. Moved whole from mission.js.
import * as T from 'three';
import { G } from '../../core/game.js';
import { SFX, playMusic, preloadMusic, forgetMusic } from '../../core/audio.js';
import { PI, rnd, lerp } from '../../core/util.js';
import { ui } from '../../ui/hud.js';
import { cam } from '../../world/camera.js';
import { MOUTH, RING } from '../../world/level.js';
import { FX, shock } from '../../gfx/fx.js';
import { makeStretchers } from '../stretchers.js';
import { CL } from '../../actors/anim.js';
import { later, TAP, live, actOne, glance } from '../helpers.js';

const breach = () => [rnd(-2.6, 2.6), rnd(29, 36)]; // out on the raiders' road, beyond the wall
const east = () => [rnd(22, 26), rnd(-4, -2)];

later('intro', {
  async run(d) {
    ui.fade(1, 0);
    G.resetWorld({ player: [0.6, 12.5, PI], corin: [RING.x, RING.z - 1.5, 0, 'guard'], spar: true }); // behind a black screen: the camp, and the captain in his guard armour
    G.cinematic = true;
    ui.cinematic(true);
    cam.shot([7, 5, 27], [0, 1.6, 8]);
    G.player.controlEnabled = false; // nothing moves until the cards are read and Corin has spoken
    await d.chronicle(
      'The seasons after',
      [
        "He stayed with the Third Company through that season and the ones after it. In time they gave him the captain's red, because he was the one who kept people alive.",
        'The boy from the beacon grew into his squire, and into the one soldier in the company who would not leave him alone.',
        'The roll says the sergeant was killed by raiders. The five who saw the door in the sand told nobody, and he said least of all.',
        'The raids out of the dunes came oftener, and better led.',
        '<em>The first night at the ruins.</em>',
      ],
      TAP,
    );
    ui.chronClose();
    actOne();
    ui.fade(0, 1.8);
    cam.shot([2.6, 3.2, 17.5], [0, 1.4, 8], 3.6); // the Act I music comes in once the cards are read, with the camp
    await d.wait(3.2);
  },
});

later('spar', {
  checkpoint: true,
  setup() {
    G.resetWorld({ player: [0.6, 12.5, PI], corin: [RING.x, RING.z - 1.5, 0, 'guard'], spar: true });
    cam.behind();
    ui.fade(0, 0.8);
  },
  async run(d) {
    const P = G.player,
      C = G.corin;
    let n = 0;
    const count = (kind) =>
      G.on((k, e) => {
        if (k === 'spar' && e.kind === kind) n++;
      });
    const lesson = async (objective, hint, kind, need, mode, want) => {
      n = 0;
      C.setMode(mode, want);
      const off = count(kind);
      const tick = d.every(() => ui.objective(need > 1 ? `${objective} (${Math.min(n, need)}/${need})` : objective));
      ui.hint(hint);
      await d.until(() => n >= need);
      off();
      tick();
      ui.hint('');
      await d.wait(0.7);
    };
    actOne();
    forgetMusic();
    preloadMusic('granite'); // the earlier tracks are no longer needed; the fighting's is on its way
    G.cinematic = false;
    ui.cinematic(false);
    cam.behind();
    P.controlEnabled = true; // talk() holds him still, then hands control back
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
    await d.talk([
      ['Corin', 'Anyone can hide behind a shield.'],
      ['Captain', 'And anyone can get round one. Guard.'],
    ]);
    await lesson(
      'Get through his guard',
      'A shield bash, a roll to his side, a full heavy blow: any you taught him',
      'through',
      1,
      'guard',
      'any',
    );
    ui.objective('');
    C.setMode('idle');
    P.lock = null;
    // (Owner, 28 Nov 2026: the lesson he won't teach, and the move Corin isn't ready for, were the proof of concept's: out of the story.)
    await d.talk([
      ['Corin', '...Captain. Where did you learn all this?'],
      ['Captain', "A long time ago. Somewhere that isn't there anymore."],
      ['Corin', "One day you'll tell me."],
      ['Captain', '...One day.'],
    ]);
    G.spar = false;
    G.shake = 0.12;
    ui.banner('Raiders in the dunes', 2.6);
    playMusic('granite', { cross: 1.5, fade: 2.5 });
    await d.wait(2.8);
  },
});

later('raid', {
  checkpoint: true,
  setup() {
    G.resetWorld({ player: [0.6, 8, 0], corin: [-1.4, 8.4, 0, 'battle'] });
    cam.behind();
    ui.fade(0, 0.6);
  },
  async run(d) {
    const C = G.corin;
    G.spar = false;
    G.maxAtk = 1;
    actOne(true);
    await d.talk([
      ['Corin', 'Raiders at the breach!'],
      ['Captain', 'Corin. Guard my right side.'],
      ['Corin', 'Always, Captain.'],
    ]);
    C.setMode('battle');
    ui.objective('Drive back the raiders'); // (no lock-on tip any more: the prologue teaches it)
    for (let i = 0; i < 3; i++) G.spawn('raider', ...breach());
    await glance(d, 0, 27);
    await d.until(() => live() === 0);
    await d.wait(0.8);
    await d.talk([['Corin', 'Bronze shields, coming through the gap!']]);
    G.maxAtk = 2;
    ui.hint(
      'Shields stop light strikes from the front. Bash them ({l}, {h}), charge a heavy (hold {h}), or roll to their flank.',
    );
    G.spawn('bulwark', ...breach());
    G.spawn('raider', ...breach());
    G.spawn('raider', ...breach());
    await glance(d, 0, 27);
    await d.wait(8);
    ui.hint('');
    await d.until(() => live() === 0);
    await d.wait(0.6);
  },
});

later('fallback', {
  setup() {
    G.resetWorld({ player: [0, 8, 0], corin: [-1.4, 8.4, 0, 'battle'] });
    cam.behind();
    ui.fade(0, 0.5);
  },
  async run(d) {
    await d.talk([
      ['Soldier', 'Captain! A second column broke the east wall. We cannot hold the camp.'],
      ['Soldier', 'And the wounded are still out here.'],
      ['Captain', 'Carry them through the Narrows to the sanctum. I will hold the mouth.'],
      ['Corin', 'We will hold it.'],
    ]);
    ui.objective('Get to the mouth of the Narrows');
    G.level.marker(MOUTH.x, MOUTH.z + 1);
    await glance(d, MOUTH.x, MOUTH.z + 1, { back: 10, h: 3.6, y: 2.2 });
    await d.until(() => Math.hypot(G.player.pos.x - MOUTH.x, G.player.pos.z - MOUTH.z - 1) < 2.6);
    G.level.marker(null);
  },
});

later('hold', {
  checkpoint: true,
  setup() {
    G.resetWorld({ player: [0, MOUTH.z + 1.5, 0], corin: [-1.8, MOUTH.z + 1.8, 0, 'battle'] });
    cam.behind();
    ui.fade(0, 0.6);
  },
  async run(d) {
    const P = G.player;
    G.maxAtk = 2;
    P.hp = 100;
    actOne(true);
    const H = (G.hold = { progress: 0, far: false });
    ui.holdBar(true);
    let spawnT = 0.5,
      brute = false,
      total = 8;
    const SX = (G.stretchers = makeStretchers(total));
    ui.hint('Stay close to the Narrows. No stretcher sets off without cover.');
    let hintT = 6;
    const stop = d.every((dt) => {
      const far = Math.hypot(P.pos.x - MOUTH.x, P.pos.z - MOUTH.z) > 11;
      if (!far && !P.dead) H.progress = Math.min(1, H.progress + dt / 75); // 75 s of cover: also the stretchers' pace, below
      SX.update(H.progress, G.paused ? 0 : dt, total / 75);
      if (far !== H.far) {
        H.far = far;
        ui.hint(far ? 'Get back to the Narrows!' : '');
        hintT = 0;
      }
      if (hintT > 0 && (hintT -= dt) <= 0 && !far) ui.hint('');
      ui.objective(`Hold the Narrows: ${Math.floor(H.progress * total)}/${total} stretchers through`);
      spawnT -= dt;
      const cap = 2 + Math.floor(H.progress * 3);
      if (spawnT <= 0 && live() < cap) {
        spawnT = lerp(4.5, 2.6, H.progress);
        const at = Math.random() < 0.5 ? breach() : east();
        if (H.progress > 0.55 && !brute) {
          brute = true;
          G.spawn('brute', ...at);
        } else G.spawn(H.progress > 0.25 && Math.random() < 0.3 ? 'bulwark' : 'raider', ...at);
      }
    });
    await d.until(() => H.progress >= 1);
    stop();
    ui.holdBar(false);
    G.hold = null;
    ui.hint('');
    SX.dispose();
    G.stretchers = null;
  },
});

later('vessa', {
  checkpoint: true,
  setup() {
    G.resetWorld({ player: [0, MOUTH.z + 1.5, 0], corin: null });
    cam.behind();
    ui.fade(0, 0.6);
  },
  async run(d) {
    const P = G.player,
      C = G.corin;
    ui.objective('');
    actOne(true);
    for (const e of G.enemies) e.flee();
    if (C.root.visible) {
      await d.talk([
        ['Soldier', 'The last stretcher is through! Captain, fall back!'],
        ['Captain', 'Corin. Go with them. Bar the gate behind you.'],
        ['Corin', 'Captain, I...'],
        ['Captain', 'That was not a request.'],
      ]);
      C.setMode('idle');
      C.setVisible(false);
    }
    // her entrance
    G.cinematic = true;
    ui.cinematic(true);
    P.controlEnabled = false;
    P.lock = null;
    G.freezeAI = true;
    const vx = 0,
      vz = MOUTH.z + 12;
    SFX.flame();
    cam.shot([2.8, 2.2, MOUTH.z + 3], [vx, 1.9, vz]);
    FX.sparks.emit(new T.Vector3(vx, 1.2, vz), 90, 7, 0xb46cff, 1.1, { grav: -1.5, spread: 0.8, boost: 2 });
    shock(new T.Vector3(vx, 0, vz), 4, 0xc79bff);
    G.shake = 0.3;
    const V = G.spawn('vessa', vx, vz, { spare: true });
    G.boss = V;
    V.face = V.angleTo(P); // spared: she is driven off, not killed, and comes back
    cam.shot([1.6, 1.8, MOUTH.z + 7.5], [vx, 2.0, vz], 3.2);
    await d.wait(1.6);
    await d.talk([
      ['Vessa', 'The quiet captain.'],
      ['Vessa', 'You hold a door for people who will never learn your name.'],
      ['Vessa', 'Step aside, and I will let you live long enough to be forgotten.'],
    ]);
    G.cinematic = false;
    ui.cinematic(false);
    cam.behind();
    P.controlEnabled = true;
    G.freezeAI = false;
    G.maxAtk = 1;
    V.cd = 1.2;
    ui.objective("Drive off Vessa, the Witches' Hand");
    ui.tip('Her glaive outreaches you. Parry it, or roll through and punish the recovery.');
    const t = d.every(() => {
      if (!V.phase2 && V.hp < V.maxHp * 0.5 && !V.dead) {
        V.phase2 = true;
        V.flash = 1;
        SFX.flame();
        shock(V.pos, 3.4, 0xc79bff);
        ui.banner('SHE STOPS HOLDING BACK', 2);
      }
    });
    await d.wait(7);
    ui.hint('');
    await d.until(() => V.hp <= 1);
    // beaten, she withdraws with the night
    t();
    G.slow = 1.2;
    G.shake = 0.5;
    ui.objective('');
    ui.hint('');
    P.controlEnabled = false;
    P.lock = null;
    G.freezeAI = true;
    G.cinematic = true;
    ui.cinematic(true);
    V.stagDur = 99;
    V.open = false;
    V.set('stagger');
    V.play(CL.stun, 0.08);
    V.vel.set(0, 0, 0);
    V.trailOn = false;
    V.yoff = 0;
    const dx = P.pos.x - V.pos.x,
      dz = P.pos.z - V.pos.z,
      l = Math.hypot(dx, dz) || 1;
    cam.shot(
      [V.pos.x + (dx / l) * 4.2 - (dz / l) * 1.6, 1.7, V.pos.z + (dz / l) * 4.2 + (dx / l) * 1.6],
      [V.pos.x, 1.9, V.pos.z],
      1.2,
    );
    await d.wait(1.6);
    await d.talk([
      ['Vessa', 'Dawn. Keep your pass, captain.'],
      ['Vessa', 'The dunes are patient. We will come again.'],
    ]);
    SFX.flame();
    shock(V.pos, 4, 0xc79bff);
    G.shake = 0.3;
    FX.sparks.emit(new T.Vector3(V.pos.x, 1.2, V.pos.z), 120, 8, 0xb46cff, 1.4, { grav: -1.5, spread: 0.8, boost: 2 });
    V.gone = true;
    G.boss = null;
    await d.wait(1.4);
    G.freezeAI = false;
  },
});

later('dawn', {
  setup() {
    G.resetWorld({ player: [0, MOUTH.z + 4, 0], corin: null });
  },
  async run(d) {
    const P = G.player;
    G.cinematic = true;
    ui.cinematic(true);
    P.controlEnabled = false;
    P.lock = null;
    G.boss = null;
    actOne(); // the fighting is over: the camp's quiet music again
    for (const e of G.enemies) e.flee();
    SFX.dawn();
    cam.shot([P.pos.x + 3.5, 1.6, P.pos.z + 5], [P.pos.x, 1.5, P.pos.z]);
    cam.shot([P.pos.x + 5, 2.6, P.pos.z + 8], [P.pos.x, 2.4, P.pos.z - 6], 9);
    await d.tween(7, (u) => G.level.setDawn(u));
    await d.wait(1.5);
    ui.fade(1, 2);
    await d.wait(2.2);
    await d.chronicle(
      'Report of the Western Watch, the morning after',
      [
        'The Narrows held. Every stretcher reached the sanctum.',
        "The Witches' Hand was driven off at the mouth of the pass, and withdrew into the dunes at first light.",
        'Credited: the Third Company.',
        'End of the first night. More to come.',
      ],
      TAP,
    );
    if (G.finish) G.finish(); // the game is done: the title offers a new game and the chapters, not the last boss again
    location.reload();
  },
});
