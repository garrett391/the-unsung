import * as T from 'three';
import { G } from './core/game.js';
import { PI, $, wrap } from './core/util.js';
import { initAudio, playMusic, stopMusic, musicVol, forgetMusic, muteAll, hush, SFX, stopPull } from './core/audio.js';
import {
  I,
  keys,
  press,
  initInput,
  pollInput,
  coarse,
  showTouch,
  hideTouch,
  opts,
  setSens,
  setBlood,
  releaseAll,
} from './core/input.js';
import { initRenderer } from './gfx/renderer.js';
import { gfx, pickGfx, watchGfx, TIERS } from './gfx/quality.js';
import { initFx, updateFx, clearBlood, clearBeams, clearGlass, spareTrail, FX } from './gfx/fx.js';
import { buildLevel, confine } from './world/level.js';
import { updateMissiles, clearMissiles, throwJavelin, javelinMesh } from './actors/missile.js';
import { cord, updateSnares, drawSnares, clearSnares } from './actors/snare.js';
import { cam, updateCamera } from './world/camera.js';
import { drawOnce } from './actors/char.js';
import { unsaid } from './actors/talk.js';
import { kept } from './actors/head.js';
import { Player } from './actors/player.js';
import { Enemy } from './actors/enemy.js';
import { Ally } from './actors/ally.js';
import { ATK, LOOKS, FACES, SQUAD, TYPES } from './actors/data.js';
import { Extra } from './actors/extra.js';
import { trimFigures } from './actors/join.js';
import { CL, PZ, C } from './actors/anim.js';
import { sneaking } from './actors/stealth.js';
import { ui } from './ui/hud.js';
import { peopleSwitch } from './ui/people.js';
import { keepViewport } from './ui/viewport.js';
import { Director } from './story/director.js';
import { STAGES, LATER } from './story/mission.js';
import { makeBead, GSEAT } from './story/helpers.js';

let last = 0; // the time of the last frame (set again whenever a long pause should not count as one)
const canvas = $('c');
initRenderer(canvas);
keepViewport();
initFx();
const level = buildLevel();
const player = (G.player = new Player());
const corin = (G.corin = new Ally());
const director = new Director();
G.clock = 0;
initInput(canvas, cam);

// lock-on reticle on the ground under the target
const ringMat = new T.MeshBasicMaterial({
  color: new T.Color(2, 1.5, 0.5),
  transparent: true,
  opacity: 0.95,
  depthWrite: false,
  fog: false,
  side: T.DoubleSide,
});
const lockRing = new T.Mesh(new T.RingGeometry(0.78, 0.9, 4), ringMat),
  lockRing2 = new T.Mesh(new T.RingGeometry(0.52, 0.57, 28), ringMat);
for (const m of [lockRing, lockRing2]) {
  m.rotation.x = -PI / 2;
  m.visible = false;
  G.scene.add(m);
}
let lockSpin = 0;

G.spawn = (kind, x, z, o) => {
  const e = new Enemy(kind, x, z, o);
  G.enemies.push(e);
  return e;
};
G.clearEnemies = () => {
  clearMissiles();
  clearSnares();
  for (const e of G.enemies) e.dispose();
  G.enemies.length = 0;
  for (const e of G.extras) e.dispose();
  G.extras.length = 0;
  for (const e of G.allies) e.dispose();
  G.allies.length = 0;
};
// A thing a stage puts in the world for a scene (a shield on a grave, a broken javelin): removed by the next resetWorld.
G.props = [];
G.prop = (obj) => {
  G.scene.add(obj);
  G.props.push(obj);
  return obj;
};
G.enlist = (o) => {
  const a = new Ally(o);
  G.allies.push(a);
  return a;
}; // a soldier who fights beside him (actors/ally.js)
// Put the world in a known state for the start of a stage.
G.resetWorld = (o) => {
  if (!o.pull) stopPull(); // (pull: the wind of the seal goes on from one place into the next)
  for (const m of G.props) m.removeFromParent();
  G.props.length = 0;
  if (G.beadOut) {
    G.beadOut.removeFromParent();
    G.beadOut = null;
  } // (the shard in his hand, or on the ground, when a stage is ended in the middle of a beat: a retry, a chapter picked)
  G.clearEnemies();
  if (G.stretchers) {
    G.stretchers.dispose();
    G.stretchers = null;
  }
  player.wear(o.look || 'captain');
  player.reset(...o.player);
  player.setVisible(true);
  /* (a stage that hides him, the caravan's opening, left him hidden in the chapter picked next: owner, 18 Dec 2026) */ G.blunt = false;
  G.spar = !!o.spar;
  G.boss = null;
  G.sneak = null;
  G.hold = null;
  G.freezeAI = false;
  G.cinematic = false;
  G.hitstop = G.slow = G.hurt = 0;
  G.focus = 0;
  G.quiet = !!o.quiet;
  G.wantHeavy = G.wantRoll = false;
  clearBlood();
  clearBeams();
  clearGlass();
  {
    const night = o.sky === 'night',
      bed =
        o.amb !== undefined
          ? o.amb
          : {
              halls: 'room',
              fore: o.after ? null : 'fire',
              front: night ? 'fire' : 'wind',
              wash: 'wind',
              hollow: 'wind',
            }[o.site] || (o.gate === 'door' ? 'room' : null);
    SFX.amb(bed, bed === 'room' ? 0.24 : bed === 'fire' ? 0.3 : 0.26, 2.5);
  } /* the place's bed of sound (audio.js); a stage may ask for another after */
  ui.holdBar(false);
  ui.objective('');
  ui.hint('');
  ui.thought('');
  ui.hideDialogue();
  unsaid();
  player.tk = null;
  ui.cinematic(false);
  ui.letterbox(false);
  level.marker(null);
  level.setSite(o.site || 'ruins', o);
  level.setDawn(0);
  level.flare = 0;
  level.setGate(o.gate || 'sanctum');
  if (o.corin) {
    corin.setVisible(true);
    corin.wear(o.corinLook, o.corinScale);
    corin.place(o.corin[0], o.corin[1], o.corin[2]);
    corin.setMode(o.corin[3]);
  } else corin.setVisible(false); // (corinLook, corinScale: the boy he is in Act I; the squire of the first night otherwise)
  trimFigures();
};

// Saved progress: the latest checkpoint reached, kept in this browser under the stage's
// name, so adding or reordering stages never moves a save. (Saves from before the prologue
// existed were stage numbers: OLD maps them.) The first checkpoint is where a new game starts.
// (Dec 2026: the first night at the ruins is out of the campaign, which ends at the tracks north. A save from inside it continues at 'tracks'.)
// Testing aids (owner, 18 Dec 2026: to test the later chapters on the hosted build he had to sit through their scenes). They are
// off unless the page's address has `?dev` (remembered in this browser; `?dev=0` turns them off again). With them on: every
// chapter is open in the lists, the starts a retry already has inside a chapter (SCENES) are listed under it, SKIP (N) runs
// whatever is playing fast until he has control again, and END FIGHT (X) strikes down everyone he is fighting. See G.skip below.
const DEVKEY = 'the-unsung.dev';
const DEV = (() => {
  let q = null;
  try {
    q = new URLSearchParams(location.search).get('dev');
    if (q !== null) localStorage.setItem(DEVKEY, q === '0' ? '' : '1');
    return !!localStorage.getItem(DEVKEY);
  } catch (_) {
    return q !== null && q !== '0';
  }
})();
// The starts inside a chapter: the stage's own `seen*` level (what a retry there begins from), and what each is called in the list.
const SCENES = {
  caravan: ['seenCaravan', ['The raiders close', 'The one on the rocks', 'The duel', 'The boy is taken']],
  tents: ['seenTents', ['The rim over the camp', 'The camp awake', 'First light']],
  tracks: ['seenTracks', ['Before the door']],
};
let skipping = false;
const SAVE = 'the-unsung.checkpoint',
  OLD = { 2: 'raid', 4: 'hold', 5: 'vessa' };
const savedAt = (v) => {
  const n = OLD[v] || v;
  return STAGES.findIndex((s) => s.name === (LATER.some((s) => s.name === n) ? 'tracks' : n));
};
const loadSave = () => {
  try {
    const k = savedAt(localStorage.getItem(SAVE));
    return k > 0 && STAGES[k].checkpoint ? k : 0;
  } catch (_) {
    return 0;
  }
};
// Chapters reached, for replaying them (title and pause menu). Every checkpoint up to the saved one counts as reached, so
// saves from before this list existed open the chapters already played.
const REACHED = 'the-unsung.reached';
const loadReached = () => {
  const r = new Set([STAGES[0].name]);
  try {
    for (const n of JSON.parse(localStorage.getItem(REACHED) || '[]')) r.add(n);
    const k = savedAt(localStorage.getItem(SAVE));
    for (let i = 0; i <= k; i++) if (STAGES[i].checkpoint) r.add(STAGES[i].name);
  } catch (_) {
    /* storage blocked */
  }
  return r;
};
const reached = loadReached();
const writeSave = (k) => {
  reached.add(STAGES[k].name);
  try {
    localStorage.setItem(SAVE, STAGES[k].name);
    localStorage.setItem(REACHED, JSON.stringify([...reached]));
  } catch (_) {
    /* storage blocked: play on without saving */
  }
  if (G.drawChapters) G.drawChapters();
};
G.finish = () => {
  if (G.auto && !skipping) return;
  try {
    localStorage.removeItem(SAVE);
  } catch (_) {
    /* storage blocked */
  }
}; // chapters reached are kept
const LESSONS = {
  taughtStrike: 'forecourt',
  taughtCam: 'ascent',
  taughtDoor: 'halls',
  taughtWay: 'waystation',
  taughtJav: 'lesson',
  taughtSword: 'lesson',
  taughtCrowd: 'lesson',
}; // which chapter teaches what (the javelin, the sword and the crowd all by teaching Corin, in the one lesson: owner, 18 Dec 2026)
const LABEL = {
  forecourt: 'the forecourt',
  halls: 'the halls',
  door: 'the Glass Door',
  waystation: 'the waystation',
  muster: 'the muster',
  patrol: 'the patrol',
  beacon: 'the beacon',
  picket: 'the well picket',
  lesson: 'the first lesson',
  caravan: 'the lost caravan',
  tents: 'the black tents',
  tracks: 'the tracks north',
  spar: 'the ruins',
  raid: 'the raid',
  hold: 'the Narrows',
  vessa: 'Vessa',
};

// Play the stages in order starting at i. Retrying a checkpoint calls this again.
G.runFrom = async (i) => {
  director.abort();
  const id = ++G.runId;
  ending = 0;
  ui.chronClose(); // (a chapter picked while a card was up)
  for (const f in LESSONS) if (i > STAGES.findIndex((s) => s.name === LESSONS[f])) G[f] = true; // what an earlier chapter taught has been learned, wherever this run starts (a chapter picked from the list, or CONTINUE after a reload)
  for (let k = i; k < STAGES.length; k++) {
    const s = STAGES[k];
    G.stage = k;
    if (s.checkpoint) {
      G.checkpoint = k;
      if (k > 0 && (!G.auto || skipping)) writeSave(k);
    }
    if (k === i && s.setup) s.setup();
    if (s.checkpoint) G.drawChapters();
    try {
      await s.run(director);
    } catch (e) {
      if (e === 'abort') return;
      throw e;
    }
    if (id !== G.runId) return;
    // A stage's d.every loops end with it (owner, 12 Dec 2026: played on from the first lesson, the loop that kept the yard hand's
    // eyes on the boy ran on into the caravan and turned him away from the sergeant; only a retry or a chapter pick used to clear them).
    director.ticks.clear();
  }
};
G.on((kind) => {
  if (kind !== 'playerDead') return;
  const id = G.runId;
  setTimeout(() => {
    if (id === G.runId) ui.fade(1, 0.8);
  }, 1700);
  setTimeout(() => {
    if (id === G.runId) G.runFrom(G.checkpoint);
  }, 2700);
});

function step(rdt, noRender) {
  if (G.paused) {
    if (!noRender) G.composer.render();
    return;
  }
  G.rdt = rdt;
  G.clock += rdt;
  pollInput(cam);
  let dt = rdt * G.timeScale;
  if (G.hitstop > 0) {
    G.hitstop -= rdt;
    dt = 0;
  } else if (G.slow > 0) {
    G.slow -= rdt;
    dt *= 0.3;
  }
  // A tip that has to be read mid-fight (ui.tip): the fight runs at a tenth while the picture dims and goes soft.
  G.focusK += ((G.focus ? 1 : 0) - G.focusK) * Math.min(1, rdt * 7);
  if (G.focusK < 0.003) G.focusK = 0;
  G.grade.uniforms.uFocus.value = G.focusK;
  dt *= 1 - 0.9 * G.focusK;
  G.shake = Math.max(0, G.shake - rdt * 1.6) * Math.exp(-6 * rdt);
  G.hurt = Math.max(0, G.hurt - rdt * 1.5);
  G.grade.uniforms.uHurt.value = opts.blood ? G.hurt * G.hurt * (3 - 2 * G.hurt) : 0;
  G.grade.uniforms.uTime.value = G.clock % 64;
  if (dt > 0) {
    G.time += dt;
    if (G.running) {
      G.sneak?.update(dt);
      player.update(dt);
      if (corin.root.visible) corin.update(dt);
      for (const a of G.allies) a.update(dt);
      for (const e of G.enemies) e.update(dt);
      for (const e of G.extras) e.update(dt);
      updateMissiles(dt);
      updateSnares(dt);
      const all = [player, ...(corin.root.visible ? [corin] : []), ...G.allies, ...G.enemies, ...G.extras];
      for (const c of all) c.pos.addScaledVector(c.vel, dt);
      // bodies push each other apart; a rolling player slips through
      const ghost = player.state === 'roll' || (player.at === ATK.sa && player.state === 'atk');
      for (let i = 0; i < all.length; i++)
        for (let j = i + 1; j < all.length; j++) {
          const a = all[i],
            b = all[j];
          if (
            (a.dead && !a.solid) ||
            (b.dead && !b.solid) ||
            b.state === 'spawn' ||
            a.state === 'spawn' ||
            (a.fixed && b.fixed)
          )
            continue;
          if (i === 0 && ghost) continue;
          const dx = b.pos.x - a.pos.x,
            dz = b.pos.z - a.pos.z,
            d = Math.hypot(dx, dz) || 0.001,
            m = a.radius + b.radius + 0.12;
          if (d < m) {
            const o = m - d,
              wa = a.fixed ? 0 : b.fixed ? 1 : i === 0 ? 0.65 : 0.5;
            /* a bystander standing still (an Extra) is not shoved about */ a.pos.x -= (dx / d) * o * wa;
            a.pos.z -= (dz / d) * o * wa;
            b.pos.x += (dx / d) * o * (1 - wa);
            b.pos.z += (dz / d) * o * (1 - wa);
          }
        }
      for (let i = 0; i < all.length; i++)
        if (!all[i].unbound) confine(all[i].pos, all[i].radius, i === 0 || all[i] === corin || all[i].ally);
      for (const c of all) c.animate(dt, G.time);
      drawSnares();
      for (let i = G.enemies.length - 1; i >= 0; i--)
        if (G.enemies[i].gone) {
          G.enemies[i].dispose();
          G.enemies.splice(i, 1);
        }
    } else {
      player.animate(dt, G.time);
      if (corin.root.visible) corin.animate(dt, G.time);
    }
    updateFx(dt);
    level.update(dt, G.time);
  }
  if (G.running) director.update(rdt);
  const t = player.lock;
  lockRing.visible = lockRing2.visible = !!t;
  if (t) {
    lockSpin += rdt * 2.2;
    level.lay(lockRing, t.pos.x, t.pos.z, 0.08, lockSpin);
    level.lay(lockRing2, t.pos.x, t.pos.z, 0.08);
    const s = t.scale * (1 + Math.sin(G.time * 6) * 0.05);
    lockRing.scale.setScalar(s);
    lockRing2.scale.setScalar(s);
  }
  updateCamera(rdt, false);
  level.skyAt(G.camera.position);
  ui.frame();
  if (!noRender) G.composer.render();
}

// Draw the frame that is about to be shown, and wait for the graphics card to finish it, before a fade lifts (ui.fade
// calls this). The first time a place is seen its shaders are compiled and its textures sent to the card, which can take
// a second on a fresh browser; the fade is a CSS transition and does not wait, so it used to lift on the last frame
// drawn (the camera wherever it was before) and then jump (owner, Nov 2026, on the hosted build). After the world has
// changed (`stale`) everything showing is drawn whether or not it is in view, so turning round later finds it ready; and it is drawn
// twice, because three.js makes a shadow's shader for the lights of the frame before: made for the last place's, they were all made
// again on the first frame to be seen. With it goes what is not there yet, but comes into view sooner or later in nearly every place: the
// beam of a marker (in the first of the two frames only: at a cut, the second is seen), a shard of glass, a javelin in the air, a rope, the trail of a blade.
let stale = true;
for (const f of ['setSite', 'setAfter', 'setGate']) {
  const fn = level[f];
  level[f] = (...a) => {
    stale = true;
    return fn(...a);
  };
}
G.warm = () => {
  if (G.auto) return; // the playtest steps without drawing
  const off = [];
  let times = 1,
    beam = false;
  if (stale) {
    stale = false;
    times = 2;
    for (const root of [makeBead(), javelinMesh(), cord(), spareTrail()]) drawOnce({ root });
    beam = !level.mark.visible;
    if (beam) level.mark.visible = true;
    G.scene.traverseVisible((o) => {
      if (o.frustumCulled) {
        o.frustumCulled = false;
        off.push(o);
      }
    });
  }
  try {
    updateCamera(0, false);
    level.skyAt(G.camera.position);
    while (times--) {
      G.composer.render();
      if (beam) level.mark.visible = beam = false;
    }
    const gl = G.renderer.getContext();
    G.renderer.setRenderTarget(null);
    gl.readPixels(
      0,
      0,
      1,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array(4),
    ); /* reading a pixel back blocks until the frame is really done */
  } catch (_) {
    /* a lost context: carry on */
  }
  if (beam) level.mark.visible = false;
  for (const o of off) o.frustumCulled = true;
  last = performance.now();
};

// title screen
const rows = coarse
  ? [
      ['Left thumb', 'Move'],
      ['Drag right side', 'Camera'],
      ['STRIKE', 'Tap up to three times'],
      ['HEAVY', 'Hold to charge, or finish a combo'],
      ['GUARD', 'Hold to block; raise it at the last moment to parry'],
      ['DODGE', 'Roll, side roll, backstep'],
      ['LOCK', 'Target an enemy'],
      ['THROW', 'Shows by a javelin on the ground'],
    ]
  : [
      ['W A S D', 'Move'],
      ['J / Click', 'Strike, up to three'],
      ['K / Right-click', 'Heavy: hold to charge, or finish a combo'],
      ['L / Shift', 'Guard: hold to block; raise it at the last moment to parry'],
      ['Space', 'Dodge: roll, side roll, backstep'],
      ['F / Tab', 'Lock on'],
      ['R', 'Throw a javelin lying near you'],
      ['Q E / Mouse', 'Camera'],
    ];
const help =
  rows.map((r) => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('') + (coarse ? '' : '<dt>Esc / P</dt><dd>Pause</dd>');
$('phelp').innerHTML = help;
$('dmore').textContent = coarse ? 'TAP \u25B8' : 'SPACE / CLICK \u25B8';
function begin(from = 0, cut = false) {
  // (cut: it starts inside the chapter, past its cards)
  if (G.running) return;
  initAudio();
  if (from && (cut || !STAGES[from].cards)) stopMusic(4); // a new game keeps the title theme through the opening cards, and so does a chapter that opens on cards (owner, Nov 2026: no silence under them); the chapter's own music takes over from it
  $('title').style.display = 'none';
  menus(false);
  $('hud').style.visibility = 'visible';
  if (coarse) showTouch();
  player.setVisible(true);
  G.running = true;
  G.confirm = false;
  G.runFrom(from);
  if (!coarse) {
    try {
      const p = canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch (_) {
      /* refused */
    }
  }
}
// NEW GAME and CONTINUE fade the title out to black before the game starts, so the first
// card (or the checkpoint) comes up out of the dark instead of cutting in.
let leaving = false;
function leave(from, cut) {
  if (leaving || G.running) return;
  leaving = true;
  initAudio();
  const t = $('title');
  t.style.transition = 'opacity .9s';
  t.style.opacity = 0;
  t.style.pointerEvents = 'none';
  ui.fade(1, 0.9);
  if (!coarse) {
    try {
      const p = canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch (_) {
      /* refused */
    }
  } // asked for now, while the click still counts
  setTimeout(() => begin(from, cut), 1000);
}
// Replaying a chapter plays it as if for the first time: the cutscenes and lessons that a retry skips are shown again.
// (Its own lessons, that is: runFrom marks the earlier chapters' as learned. Picking the Glass Door used to teach lock, strike and shield over again.)
const fresh = () => {
  G.seenFore =
    G.seenHalls =
    G.seenWay =
    G.seenFront =
    G.seenJav =
    G.seenCaravan =
    G.seenRise =
    G.seenTents =
    G.seenTracks =
    G.seenSnare =
    G.taughtStrike =
    G.taughtCam =
    G.taughtDoor =
    G.taughtWay =
    G.taughtJav =
    G.taughtSword =
    G.taughtCrowd =
      false;
};
// The list is grouped by act, numbered, and quiet: rows of text, not a column of boxed buttons. A chapter not yet reached
// shows no name (some are spoilers); the one being played is marked (on the title, the one CONTINUE goes to).
const ACTS = [
    ['Prologue', ['forecourt', 'halls', 'door']],
    ['The years between', ['waystation', 'muster']],
    ['The Western Watch', ['patrol', 'beacon', 'picket', 'lesson', 'caravan', 'tents', 'tracks']],
  ],
  ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI'];
const CHAPTERS = STAGES.map((s, k) => [s, k]).filter(([s]) => s.checkpoint);
const chapName = (s) => {
  const l = LABEL[s.name] || s.name;
  return l[0].toUpperCase() + l.slice(1);
};
const actOf = (s) => (ACTS.find(([, names]) => names.includes(s.name)) || ['Later'])[0];
let saved = loadSave();
// Under the short fade that a pick, or a retry, cuts in by; not if he has gone back to the title meanwhile.
const soon = (fn) => {
  const id = G.runId;
  setTimeout(() => {
    if (id === G.runId && G.running) fn();
  }, 350);
};
// From the title a picked chapter fades in like NEW GAME; from the pause menu it cuts in under a short fade.
// (A chapter that opens on cards keeps whatever is playing under them: STAGES[k].cards.)
// (lvl, the testing aids: a start inside the chapter, SCENES.)
const pick = (k, lvl = 0) => {
  fresh();
  if (lvl) G[SCENES[STAGES[k].name][0]] = lvl;
  if (!G.running) {
    leave(k, !!lvl);
    return;
  }
  G.pause(false);
  ui.fade(1, 0.3);
  if (k === 0) playMusic('title', { cross: 1 });
  else if (lvl || !STAGES[k].cards) stopMusic(1.5);
  soon(() => G.runFrom(k));
};
G.drawChapters = () => {
  // the pause menu's list, and the title's under CONTINUE
  const here = G.running ? G.checkpoint : saved || -1;
  for (const id of ['pchap', 'tchap']) {
    const box = $(id);
    box.innerHTML = '';
    let act = null;
    CHAPTERS.forEach(([s, k], n) => {
      const a = actOf(s),
        open = DEV || reached.has(s.name);
      if (a !== act) {
        act = a;
        const h = document.createElement('div');
        h.className = 'act';
        h.textContent = a;
        box.appendChild(h);
      }
      const b = document.createElement('button'),
        num = document.createElement('i');
      b.className = 'chap' + (open && here === k ? ' now' : '');
      num.textContent = ROMAN[n] || n + 1;
      b.append(num, open ? chapName(s) : '\u00B7 \u00B7 \u00B7');
      b.disabled = !open;
      b.addEventListener('click', () => pick(k));
      box.appendChild(b);
      if (DEV && SCENES[s.name])
        SCENES[s.name][1].forEach((label, j) => {
          const c = document.createElement('button');
          c.className = 'chap scene';
          c.textContent = label;
          c.addEventListener('click', () => pick(k, j + 1));
          box.appendChild(c);
        });
    });
  }
};
G.drawChapters();
// The title (owner, 27 Nov 2026: it was crowded): three panels under the name, one at a time. The menu: CONTINUE and NEW GAME
// (gold-bordered buttons, CONTINUE the larger), then a quiet More. CONTINUE asks first, saying where it continues from, with
// the chapters under it for starting somewhere else (with no save but chapters reached, a quiet Chapters link opens only
// those). More borrows the pause menu's Options, Controls and Trials while it is open, so each control exists once; they go
// back when More is left or a game starts. The pause menu keeps its own Chapters. Esc goes back to the menu.
const menus = (title) => {
  const to = title ? $('tmorep') : $('pause');
  for (const g of document.querySelectorAll('#pause>details:not(#pchapg), #tmorep>details'))
    if (g.parentNode !== to) to.insertBefore(g, $(title ? 'tmback' : 'pchapg'));
};
const panel = (id, list) => {
  for (const p of ['tmenu', 'tconf', 'tmorep']) $(p).hidden = p !== id;
  menus(id === 'tmorep');
  for (const g of document.querySelectorAll('#tmorep details, #tconf details')) g.open = false;
  $('tfrom').hidden = !!list;
  $('tchapg').open = !!list;
  if (id === 'tconf' && !list) $('tgo').focus({ preventScroll: true });
  else document.activeElement?.blur?.(); // so Enter answers the question (Tab and Space are the game's)
};
// What the menu offers: set as the page loads, and again each time he comes back to the title, for the save has moved on.
const offer = () => {
  const more = !saved && (DEV || reached.size > 1); // the game finished (G.finish), or the save was lost
  if (saved) $('tcname').textContent = chapName(STAGES[saved]);
  $('tcont').style.display = saved ? '' : 'none';
  $('tplay').className = saved ? 'btn' : 'btn main';
  $('tplay').textContent = saved || reached.size > 1 ? 'NEW GAME' : 'PLAY';
  $('tchaps').style.display = more ? '' : 'none';
  $('tchapg').querySelector('summary').textContent = more ? 'Chapters' : 'Choose another chapter';
};
offer();
$('tcont').addEventListener('click', () => panel('tconf'));
$('tgo').addEventListener('click', () => leave(saved));
$('tchaps').addEventListener('click', () => panel('tconf', true));
$('tplay').addEventListener('click', () => leave(0));
$('tmore').addEventListener('click', () => panel('tmorep'));
for (const id of ['tback', 'tmback']) $(id).addEventListener('click', () => panel('tmenu'));
addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !G.running && !leaving) panel('tmenu');
});

// pause menu: RESUME, RESTART CHECKPOINT and QUIT TO TITLE stay in view; everything else is in groups that open one at a time
// (Options, Controls, Trials: index.html). A new setting goes in a group, not on the top level.
const bloodBtn = $('pblood'),
  bloodLabel = () => (bloodBtn.textContent = `BLOOD: ${opts.blood ? 'ON' : 'OFF'}`);
bloodLabel();
bloodBtn.addEventListener('click', () => {
  setBlood(!opts.blood);
  bloodLabel();
});
peopleSwitch($('ppeople'));
// Graphics tier (gfx/quality.js): AUTO, or one the player picks. The button steps through them and the pick takes effect
// half a second after the last press, so stepping past a tier doesn't run it. The note says what AUTO is running, and why if it is lower than usual.
const gfxBtn = $('pgfx'),
  gfxNote = $('pgfxn'),
  GFX = ['auto', ...TIERS];
let gfxWant = gfx.pick,
  gfxT = 0;
const WHY = {
  gpu: 'Shadows are off: this device’s graphics driver is known to stop the game with them on.',
  lost: 'Lowered because this device’s graphics driver stopped the game.',
  slow: 'Lowered to keep the game running smoothly.',
  url: 'Set by the page’s address.',
};
const gfxLabel = () => {
  const set = gfxWant === gfx.pick;
  gfxBtn.textContent = `GRAPHICS: ${gfxWant.toUpperCase()}`;
  gfxNote.textContent = set
    ? [gfx.pick === 'auto' && `Running at ${gfx.tier.toUpperCase()}.`, WHY[gfx.why]].filter(Boolean).join(' ')
    : '';
  gfxNote.style.display = gfxNote.textContent ? '' : 'none';
};
gfxLabel();
G.on((kind) => {
  if (kind === 'gfx') {
    if (!gfxT) gfxWant = gfx.pick;
    gfxLabel();
  }
});
gfxBtn.addEventListener('click', () => {
  gfxWant = GFX[(GFX.indexOf(gfxWant) + 1) % GFX.length];
  gfxLabel();
  clearTimeout(gfxT);
  gfxT = setTimeout(() => {
    gfxT = 0;
    pickGfx(gfxWant);
  }, 500);
});
const sens = $('psens');
sens.value = opts.sens;
sens.addEventListener('input', () => setSens(+sens.value));
G.pause = (on) => {
  if (!G.running || on === !!G.paused) return;
  G.paused = on;
  releaseAll();
  $('pause').style.display = on ? 'flex' : 'none';
  G.confirm = false;
  if (on) for (const g of document.querySelectorAll('#pause details')) g.open = false;
  if (on) {
    if (document.pointerLockElement) document.exitPointerLock();
  } else {
    last = performance.now();
    if (!I.touch && !coarse) {
      try {
        const p = canvas.requestPointerLock();
        if (p && p.catch) p.catch(() => {});
      } catch (_) {
        /* refused */
      }
    }
  }
};
G.togglePause = () => G.pause(!G.paused);
$('presume').addEventListener('click', () => G.pause(false));
$('pretry').addEventListener('click', () => {
  G.pause(false);
  ui.fade(1, 0.3);
  soon(() => G.runFrom(G.checkpoint));
});
$('pquit').addEventListener('click', () => G.toTitle());
// The title shows the Glass Door, drifting closer; nobody is on stage yet. (It borrows the
// archway at the end of the Narrows, which is the sanctum gate once the game starts.)
const titleScene = () => {
  G.resetWorld({ player: [0.6, 12.5, PI], corin: null, gate: 'door' });
  player.setVisible(false);
  player.shadow.visible = false;
  cam.shot([0.5, 1.5, -11.5], [0, 3.2, -27.8]);
  cam.shot([-0.3, 1.7, -18], [0, 3.3, -27.8], 70);
  ui.fade(0, 1.5);
};
// Back to the title, from the pause menu or at the end of the book. It used to load the page again, which cost as long as opening the
// game does (owner, 29 Dec 2026: "why it takes long to quit to title"): every place built once more, every shader made once more. All of
// it is still here, so only the game is put back to how it is on a page just opened. Its state is in `G`: what a stage has added there or
// changed goes back to what it was when the page had loaded (BLANK, taken at the foot of this file), and who listens goes with it. A
// chapter or a system that keeps something of its own outside `G` must set it at its start, as a chapter picked from the menu always needed.
let BLANK = null,
  EARS = null;
const STAYS = new Set(['time', 'clock', 'rdt', 'runId', 'auto', 'manual']); // (moments are measured by the first two all over the game)
const blank = () => {
  for (const k of Object.keys(G)) {
    if (STAYS.has(k)) continue;
    if (!(k in BLANK)) delete G[k];
    else if (Object(BLANK[k]) !== BLANK[k]) G[k] = BLANK[k];
  }
  for (const fn of [...G.listeners]) if (!EARS.has(fn)) G.listeners.delete(fn);
};
G.toTitle = () => {
  if (!G.running) return;
  const t = $('title');
  skipping = false;
  G.running = false;
  G.runId++; // (what waits on a run by its number lets go: his death, a stage that has just called this)
  director.abort();
  releaseAll();
  if (document.pointerLockElement) document.exitPointerLock();
  // The name, and a quiet LOADING, over black at once; the world is changed behind them when that has been drawn.
  ui.fade(1, 0);
  ui.banner('', 0);
  ui.chronClose();
  hideTouch();
  $('hud').style.visibility = 'hidden';
  $('pause').style.display = 'none';
  t.classList.add('loading');
  t.style.cssText = '';
  t.scrollTop = 0;
  hush();
  musicVol(1, 1);
  playMusic('title', { cross: 1 });
  forgetMusic();
  const back = () => {
    titleScene();
    blank(); // (after it: resetWorld takes what is in `G` out of the world)
    fresh();
    G.emit('title');
    saved = loadSave();
    leaving = false;
    offer();
    G.drawChapters();
    panel('tmenu');
    t.classList.remove('loading');
    last = performance.now();
  };
  requestAnimationFrame(() => setTimeout(back, 40));
};
titleScene();
// Title music. Browsers keep sound off until the player first taps, clicks or presses a
// key, so it is queued now and fades in on that first touch; PLAY / CONTINUE fade it out.
playMusic('title');
for (const ev of ['pointerdown', 'touchend', 'keydown'])
  window.addEventListener(ev, initAudio, { passive: true, capture: true }); // (capture: a control that stops the event still wakes the sound)

// rdt is clamped at zero: the first frame can carry a timestamp earlier than this one.
last = performance.now();
let drawn = 0; // (a skip, G.skip, is drawn five times a second: drawing every frame left a slow device little time to run it)
const watched = !navigator.webdriver; // (a browser driven by a test is no measure of a player's device)
function frame(now) {
  const rdt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  if (watched && G.running && !G.paused && !G.manual && !G.auto && document.visibilityState === 'visible')
    watchGfx((now - last) / 1000);
  last = now;
  if (G.manual) {
    if (!skipping || now - drawn > 200) {
      drawn = now;
      G.composer.render();
    }
  } else step(rdt);
  requestAnimationFrame(frame);
} // G.manual: the playtest steps the game itself, and this loop only draws
requestAnimationFrame(frame);
// Once the first frame is drawn and the title's typeface is in (or after 1.5 s without it), LOADING gives way to a prompt, and
// the title's buttons come up at the first tap, click or key: a browser plays no sound before one, so without it the title's
// music was first heard as PLAY was pressed, which fades it out. Only on a page just loaded: G.toTitle comes back with the
// sound awake. A browser driven by a test goes straight to the buttons, unless the address says `?gate`.
const gated = !navigator.webdriver || new URLSearchParams(location.search).has('gate');
Promise.race([document.fonts ? document.fonts.ready : null, new Promise((r) => setTimeout(r, 1500))]).then(() => {
  const t = $('title'),
    l = $('tload');
  if (!gated) return t.classList.remove('loading');
  // (`pointerup`, not `click`: on a phone a touch on the title is kept from becoming a click, in input.js; and for the same
  // reason no click follows it to fall on a button that has just come up under the finger)
  // A key the browser does not count as the player's own (Escape, a bare modifier, a shortcut) would bring the buttons up
  // with the sound still asleep.
  const idle = (e) =>
    e.type === 'keydown' &&
    (e.ctrlKey || e.metaKey || e.altKey || /^(Escape|Shift|Control|Alt|Meta|OS|CapsLock|Tab|F\d+)$/.test(e.key));
  const go = (e) => {
    if (idle(e)) return;
    t.removeEventListener('pointerup', go);
    window.removeEventListener('keydown', go);
    l.textContent = 'LOADING';
    t.classList.remove('wake', 'loading');
  };
  l.innerHTML = (coarse ? 'TAP TO CONTINUE' : 'CLICK OR PRESS ANY KEY') + '<small>Best with sound</small>';
  t.classList.add('wake');
  t.addEventListener('pointerup', go);
  window.addEventListener('keydown', go);
});

// The testing aids' two buttons (DEV, above). SKIP is the playtest's way through a scene: waits, lines and cards go by at once
// (G.auto) and the game is stepped without drawing as fast as the device allows, until he has had control for a moment, or SKIP
// is pressed again. The scene's script still runs, so the world is as it would have been. Sound is off while it runs.
const inPlay = () => player.controlEnabled && !G.cinematic && !G.talking;
G.skip = async () => {
  if (skipping) {
    skipping = false;
    return;
  }
  if (!DEV || !G.running || G.paused || G.auto || G.manual || inPlay() || player.dead) return;
  skipping = true;
  G.auto = G.manual = true;
  muteAll(true);
  let t = performance.now(),
    free = 0;
  try {
    for (let n = 0; skipping && !G.paused && !player.dead && n < 60 * 1200; n++) {
      step(1 / 60, true);
      for (let k = 0; k < 12; k++) await null; // (the awaits: what the director resolved goes on before the next frame, as it does in play)
      free = inPlay() ? free + 1 : 0;
      if (free > 12) break;
      if (performance.now() - t > 12) {
        await new Promise((r) => requestAnimationFrame(r));
        t = performance.now();
      }
    }
  } finally {
    skipping = false;
    G.auto = G.manual = false;
    muteAll(false);
    stale = true;
    last = performance.now();
  }
};
// END FIGHT strikes down everyone he is fighting, and goes on doing it for three seconds of the game's time: one in the air or getting up is missed by the first blow.
let ending = 0;
const strike = () => {
  if (!G.running || G.paused || !inPlay()) return;
  for (const e of G.enemies)
    if (!e.dead && !e.hold && !e.puppet && e.state !== 'spawn' && e.state !== 'rising')
      e.takeHit({ dmg: 999, heavy: true, poise: 9, stop: 0 }, player, 999);
}; // (poise: through a ward)
G.endFight = () => {
  if (!DEV || !G.running || G.paused || !inPlay()) return;
  ending = G.time + 3;
  strike();
};
if (DEV) {
  const bar = $('dev'),
    bs = $('dskip'),
    bf = $('dfight');
  bar.style.display = 'flex';
  bs.addEventListener('click', () => {
    bs.blur();
    G.skip();
  });
  bf.addEventListener('click', () => {
    bf.blur();
    G.endFight();
  });
  addEventListener('keydown', (e) => {
    if (e.repeat || !G.running || G.paused) return;
    if (e.code === 'KeyN') G.skip();
    else if (e.code === 'KeyX') G.endFight();
  });
  setInterval(() => {
    if (G.time < ending) strike();
    const on = G.running && !G.paused,
      play = on && inPlay();
    bs.hidden = !on || (play && !skipping);
    bs.textContent = skipping ? 'STOP' : coarse ? 'SKIP \u25B8\u25B8' : 'SKIP \u25B8\u25B8 (N)';
    bf.hidden = !play || skipping || !G.enemies.some((e) => !e.dead && !e.hold);
    bf.textContent = coarse ? 'END FIGHT' : 'END FIGHT (X)';
  }, 150);
}

// handles for the headless playtest and for poking at things in the console
Object.assign(G, {
  step,
  begin,
  I,
  keys,
  press,
  cam,
  CL,
  PZ,
  C,
  director,
  STAGES,
  opts,
  Extra,
  LOOKS,
  TYPES,
  FACES,
  SQUAD,
  throwJavelin,
  sneaking,
  GSEAT,
  wrap,
});
window.G = G;
G.ui = ui;
G.fx = FX;
G.sfx = SFX; // (FX and SFX for tests: stills of particles and stains, test/sfx.mjs)
G.shapes = kept; // (every shape that figures are made from, by name, for test/broken.mjs)
// (last of all: what the title goes back to, G.toTitle)
BLANK = { ...G };
EARS = new Set(G.listeners);
