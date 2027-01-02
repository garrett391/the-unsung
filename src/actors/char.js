import * as T from 'three';
import { G } from '../core/game.js';
import { PI, clamp, lerp, sstep, wrap, damp } from '../core/util.js';
import { buildHumanoid, layScabbard, JN, NJ, PL, JI as PIN } from './rig.js';
import { gownStep, sample, locoPose } from './anim.js';
import { TEX } from '../gfx/materials.js';
import { drip } from '../gfx/fx.js';
import { SFX } from '../core/audio.js';
import { nextFace } from './data.js';
import { talkOver } from './talk.js';
import { ropeWork } from './lasso.js';
let toneN = 0;

const tmpA = new T.Vector3(),
  tmpB = new T.Vector3(),
  GORE = new T.Color(0x470a0d);
// The soft dark under everybody's feet: one shape and one material for all of them. (Each had his own, and they were never let go: ten
// shapes more on the graphics card at every retry of a chapter.)
let BLOB = null;
const blob = () =>
  new T.Mesh(
    ...(BLOB ||= [
      new T.PlaneGeometry(1.5, 1.5),
      new T.MeshBasicMaterial({ map: TEX.shadow, transparent: true, depthWrite: false, opacity: 0.5 }),
    ]),
  );
// Drawn while the screen is black, and gone: a phone stops for whatever is new to its graphics card the first time it is drawn (his
// shapes, and the shader of anything on him that nobody has worn yet). He stands deep under the ground, all of him showing, for the two
// frames that a fade up draws before it begins (G.warm). The playtest steps without drawing, and has no need of it.
export const drawOnce = ({ root, skel }) => {
  if (G.auto) return void skel?.dispose();
  const pieces = [];
  let drawn = 0; // (how many of them have been, twice)
  root.traverse((o) => {
    o.visible = true;
    o.frustumCulled = false;
    if (!o.isMesh) return;
    pieces.push(o);
    let left = 2;
    o.onAfterRender = () => {
      o.visible = --left > 0;
      if (left || ++drawn < pieces.length) return;
      root.removeFromParent();
      skel?.dispose(); // (each has a picture of its joints on the graphics card, and there would be more at every retry)
    };
  });
  root.position.y = -60;
  G.prop(root);
};
// People who come in later, in view, made ahead of time: a stage calls this with their looks while its screen is black, before it fades
// up. A face, its painting and all of somebody joined into one shape are 30 to 60 ms of work, four times that on a phone, and are kept
// once made.
export const ready = (...looks) => {
  for (const l of looks) drawOnce(buildHumanoid(l));
};

// (chores done with a hand that is shut, on something or on nothing)
const FISTS = new Set(['fist', 'jab', 'beat', 'crank', 'lift', 'carry', 'press', 'load', 'shake']);

// Footsteps. Every figure's steps sound, the captain's at full level, anyone else's falling away with distance from him and
// not at all past STEP_FAR, and only so many at once (a crowd on a phone). Levels are first guesses: the owner's ear decides.
const STEP_VOL = 0.2,
  STEP_RUN = 0.27,
  STEP_OTHER = 0.7,
  STEP_FAR = 12; // (owner, 30 Nov 2026: the first levels, 0.5 / 0.68 / 0.55 / 16, were too loud and distracting; then others' at 0.4 / 10 m could not be heard)
let stepBusy = 0,
  stepT = 0;
function footstep(c) {
  if (!c.root.visible || G.paused || c.quietFeet) return;
  const L = G.level,
    site = L && L.site,
    hard = site === 'way' || site === 'halls' || site === 'fore' || (site === 'ruins' && L.doorMode); // packed earth and stone (gravel stands in for stone)
  const run = c.speedN > 0.72,
    kind = hard ? 'gravel' : run ? 'run' : 'sand';
  let vol = (run ? STEP_RUN : STEP_VOL) * Math.min(1, 0.45 + c.speedN * 0.7);
  if (c !== G.player) {
    const p = G.player;
    if (!p) return;
    const d = Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z);
    if (d > STEP_FAR) return;
    if (G.time - stepT > 0.2) {
      stepT = G.time;
      stepBusy = 0;
    }
    if (++stepBusy > 2) return; // at most two others' steps in a fifth of a second
    vol *= STEP_OTHER * (1 - d / STEP_FAR);
  }
  if (hard && run) vol *= 1.1;
  SFX.step(kind, vol, 1 / Math.sqrt(c.scale || 1)); // big figures a little lower, small ones (the boy) a little higher
}

// Shared body: transform, pose blending, locomotion phase, trail and hit flash.
export class Char {
  constructor(look, scale) {
    this.rig = buildHumanoid(this._crowd(look));
    this.root = this.rig.root;
    this.scale = scale || 1;
    this.root.scale.setScalar(this.scale);
    G.scene.add(this.root);
    this.pos = new T.Vector3();
    this.vel = new T.Vector3();
    this.face = 0;
    this.yoff = 0;
    this.radius = 0.44 * this.scale;
    this.cur = new Float32Array(PL);
    this.snap = new Float32Array(PL);
    this.tgt = new Float32Array(PL);
    this.blend = 1;
    this.blendDur = 0.1;
    this.clip = null;
    this.ct = 0;
    this.phase = Math.random() * 6;
    this.speedN = 0;
    this.strafe = 0;
    this.strafeS = 0;
    this.guard = 0;
    this.blockW = 0;
    this.recoil = 0;
    this.turnLean = 0;
    this.steps = false; // how he goes sideways: an Enemy and an Ally step (anim.js, stepPose)
    this.goX = 0;
    this.goZ = 1;
    this.seed = Math.random() * 9;
    this.pvx = 0;
    this.pvz = 0;
    this.pface = 0;
    this.accF = 0;
    this.accS = 0;
    this.twist = 0;
    this.flash = 0;
    this.flashCol = [1, 1, 1];
    this.flashK = 1; // how much of that flash is seen (a staged fight has less: he is a white cut-out in a still camera)
    this.trail = null;
    this.trailOn = false;
    this.dead = false;
    this.voice = look?.voice; // the label his lines go under, if it is not his name (talk.js)
    this.open = false;
    this.state = 'loco';
    this.shadow = blob();
    this.shadow.rotation.x = -PI / 2;
    G.scene.add(this.shadow);
    this.lids = 0; // how far something holds his eyes shut (1: asleep, or dead); he blinks by himself
    this.mood = 0; // what a face that `feels` shows (data.js, FACE): 0.6 troubled, 1 horror. A scene sets it, and sets it back
    this.wet = 0;
    this._wet = false;
    this.bladeBase = this.rig.bladeMat.color.clone(); // wet: blood on the blade, 0..1, set by blood() in fx.js
    locoPose(this.cur, this, 0);
  }
  // Change what the figure wears: a new rig in the same place and pose.
  dress(look) {
    const vis = this.root.visible;
    G.scene.remove(this.root);
    for (const m of this.rig.mats) m.dispose();
    if (this.rig.skel) this.rig.skel.dispose();
    this.rig = buildHumanoid(this._crowd(look));
    this.root = this.rig.root;
    this.root.scale.setScalar(this.scale);
    this.root.visible = vis;
    G.scene.add(this.root);
    this.bladeBase = this.rig.bladeMat.color.clone();
    this._wet = this._fl = true;
    this.apply(G.time);
    this.root.position.set(this.pos.x, this.pos.y + this.yoff, this.pos.z);
    this.root.rotation.y = this.face;
  }
  // A soldier of the line with no face of his own gets the next of FACES, and keeps it if he is dressed again.
  _crowd(look) {
    if (look && look.tones) {
      if (this._tone == null) this._tone = look.tones[toneN++ % look.tones.length];
      return { ...look, skin: this._tone };
    } // (a raider: see RAIDER)
    if (!look || !look.crowd || look.skin != null) return look;
    if (!this._faceL) this._faceL = nextFace();
    return { ...look, ...this._faceL };
  }
  _snap() {
    for (let i = 0; i < PL; i++) {
      let v = this.cur[i];
      if (i < NJ * 3) v = wrap(v);
      this.snap[i] = v;
    }
    this.blend = 0;
  }
  play(clip, blend, t0) {
    this._snap();
    this.blendDur = blend == null ? clip.keys[0].t || 0.08 : blend;
    this.clip = clip;
    this.ct = t0 || 0;
  }
  stop(blend) {
    if (!this.clip) return;
    this._snap();
    this.blendDur = blend || 0.16;
    this.clip = null;
  }
  // Feed locomotion from current velocity: stride phase, strafe angle, inertia leans.
  setLoco(maxSp, dt) {
    const sp = Math.hypot(this.vel.x, this.vel.z);
    this.speedN = sp / maxSp;
    const sa = sp > 0.4 ? wrap(Math.atan2(this.vel.x, this.vel.z) - this.face) : 0;
    let f = sa,
      bk = 1,
      gait = this.gait || 1;
    if (this.steps) {
      // (stepPose: eased as a direction, so there is no angle at which his hips are thrown over to the other side. It is let grow short on
      // the way: turned straight about, his stride goes down to nothing and comes up again the other way)
      this.goX = damp(this.goX, Math.sin(sa), 9, dt);
      this.goZ = damp(this.goZ, Math.cos(sa), 9, dt);
      gait = Math.max(gait, lerp(1, 2.7, Math.abs(this.goX)) * clamp(1.6 - this.speedN, 0.4, 1)); // (a side step is short: about two of them a second)
    } else if (Math.abs(sa) > 1.9) {
      f = wrap(sa - PI);
      bk = -1;
    }
    if (dt > 0) {
      const sf = Math.sin(this.face),
        cf = Math.cos(this.face),
        ax = (this.vel.x - this.pvx) / dt,
        az = (this.vel.z - this.pvz) / dt;
      this.accF = damp(this.accF, clamp((ax * sf + az * cf) * 0.007, -0.2, 0.2), 8, dt);
      this.accS = damp(this.accS, clamp((ax * cf - az * sf) * 0.007, -0.16, 0.16), 8, dt);
      this.twist = damp(this.twist, clamp((-wrap(this.face - this.pface) / dt) * 0.04, -0.32, 0.32), 10, dt);
      this.pvx = this.vel.x;
      this.pvz = this.vel.z;
      this.pface = this.face;
    }
    this.strafe = sa;
    this.strafeS = damp(this.strafeS, f, 12, dt);
    if (this.gown) this.phase += (PI * sp * dt) / (gownStep(sp / this.scale) * this.scale * this.rig.tall);
    // (his step is as long as his feet are put apart)
    else this.phase += (sp * 1.72 * dt * bk * gait) / (this.scale * this.rig.tall); // gait > 1: more steps for the ground covered (a slow scripted walk, which otherwise glides)
    // A foot lands at each end of the stride (sin(phase) at +1 or -1): that is when a step sounds.
    const k = Math.floor((this.phase - PI / 2) / PI);
    if (k !== this.footK && this.footK != null && this.speedN > 0.12) footstep(this); // (footK, not stepK: Extra has a stepK of its own)
    this.footK = k;
  }
  animate(dt, time) {
    this.pos.y = G.level && G.level.ground ? G.level.ground(this.pos.x, this.pos.z) : 0; // pos.y is the ground under him: zero everywhere but in open country
    this.root.position.set(this.pos.x, this.pos.y + this.yoff, this.pos.z);
    this.root.rotation.y = this.face;
    const r = this.rig;
    if (r.rest) {
      // (his sword put up: his hand hangs open, unless he makes a fist of it)
      const open = !r.wTip.parent.visible && !FISTS.has(this.work?.kind);
      if (open !== r.resting) r.rest(open);
    }
    const n = this.trailOn && this.trail && this.clip ? (this.trail.film ? Math.max(1, Math.ceil(dt * 290)) : 3) : 1,
      t0 = this.ct;
    this.blend = Math.min(1, this.blend + dt / this.blendDur);
    const w = sstep(this.blend);
    for (let k = 1; k <= n; k++) {
      if (this.clip) sample(this.clip, t0 + (dt * k) / n, this.tgt);
      else locoPose(this.tgt, this, time);
      for (let i = 0; i < PL; i++) this.cur[i] = w >= 1 ? this.tgt[i] : lerp(this.snap[i], this.tgt[i], w);
      this.apply(time);
      if (this.trailOn && this.trail && (dt > 0 || !this.trail.film)) {
        this.root.updateMatrixWorld(true);
        this.trail.add(this.rig.wBase.getWorldPosition(tmpA), this.rig.wTip.getWorldPosition(tmpB));
      }
    }
    this.ct += dt;
    if (this.whirl?.visible) this.whirl.lay(); // (a tallyman's loop, from his hands as they are now: lasso.js)
    if (this.trail) this.trail.update(dt);
    this.recoil = damp(this.recoil, 0, 9, dt);
    this.pinK = damp(this.pinK || 0, this.snared ? 1 : 0, 12, dt);
    this.strainK = Math.max(0, (this.strainK || 0) - dt * 4.5); // (pinK: held on a tallyman's line, his arms pinned; strainK: a heave against it)
    if (this.flash > 0 || this._fl) {
      this.flash = Math.max(0, this.flash - dt * 7);
      this._fl = this.flash > 0;
      const f = this.flash * 1.4 * this.flashK;
      for (const m of this.rig.mats)
        m.emissive.setRGB(f * this.flashCol[0], f * this.flashCol[1], f * this.flashCol[2]);
    }
    // A raised shield catches the light (Player.update sets shGlow): a flash as it comes up, a faint glow while it is held, a flare when it stops a blow.
    if ((this.shGlow > 0.004 || this._sg) && this.rig.shieldMat) {
      const g = this.shGlow > 0.004 ? this.shGlow : 0;
      this._sg = g > 0;
      if (g > this.flash * 1.4) this.rig.shieldMat.emissive.setRGB(g, g * 0.84, g * 0.5);
      else if (!this._fl) this.rig.shieldMat.emissive.setRGB(0, 0, 0);
    }
    if (this.wet > 0 || this._wet) {
      // a blade that has cut stays red for a while and drips
      this.wet = Math.max(0, this.wet - dt / 16);
      this._wet = this.wet > 0;
      this.rig.bladeMat.color.copy(this.bladeBase).lerp(GORE, Math.min(1, this.wet * 1.6) * 0.78);
      if (this.wet > 0.25 && !this.dead && Math.random() < dt * this.wet * 5)
        drip(
          this.rig.wBase.getWorldPosition(tmpA).lerp(this.rig.wTip.getWorldPosition(tmpB), 0.3 + Math.random() * 0.7),
        );
    }
    const ss = clamp(1 - this.yoff * 0.25, 0.3, 1) * this.scale;
    if (G.level) G.level.lay(this.shadow, this.pos.x, this.pos.z, 0.045);
    else this.shadow.position.set(this.pos.x, 0.045, this.pos.z); // flat on the ground, along its slope
    this.shadow.scale.setScalar(ss);
    this.shadow.visible = this.yoff > -0.5 && this.root.visible;
  }
  apply(time) {
    const J = this.rig.J;
    let c = talkOver(this, this.layer ? this.layer(this.cur) : this.cur);
    c = ropeWork(this, c, time); // (swinging his cord, or leaning on it: lasso.js)
    if (this.pinK > 0.004) {
      // held on a line (actors/snare.js): the upper arms clamped to his sides under the loop, the forearms across him, leaning back against it; a heave twists him
      const o = this._pin || (this._pin = new Float32Array(PL)),
        k = this.pinK,
        s = this.strainK || 0,
        w = Math.sin(time * 26) * s;
      o.set(c);
      c = o;
      const st = (n, x, y, z) => {
        const i = PIN[n] * 3;
        o[i] = lerp(o[i], x, k);
        o[i + 1] = lerp(o[i + 1], y, k);
        o[i + 2] = lerp(o[i + 2], z, k);
      };
      st('shR', -0.3, 0, 0.3);
      st('elR', -0.55, 0, 0);
      st('shL', -0.3, 0, -0.3);
      st('elL', -0.55, 0, 0);
      o[PIN.spine * 3] -= (0.14 + 0.16 * s) * k;
      o[PIN.spine * 3 + 1] += 0.22 * w * k;
      o[PIN.chest * 3 + 1] += 0.3 * w * k;
      o[PIN.neck * 3] += 0.1 * k;
    }
    for (let i = 0; i < NJ; i++) J[JN[i]].rotation.set(c[i * 3], c[i * 3 + 1], c[i * 3 + 2]);
    this.rig.stand(c[NJ * 3], c[NJ * 3 + 1], c[NJ * 3 + 2]);
    layScabbard(this.rig, c[0]);
    if (this.rig.update) this.rig.update(); // what follows no joint, or one only in part: a bare face's eye
    if (this.rig.face) this.rig.face.live(time, this.work?.kind === 'doze' ? 0.8 : this.lids, this.gaze, this.mood);
    const cp = this.rig.cape;
    if (cp) {
      const s = Math.min(1.2, this.speedN),
        lean = c[0],
        long = cp.length > 3,
        pitch = c[0] + c[3] + c[6];
      const lie = long ? clamp((pitch - 0.9) / 0.5, 0, 1) : 0,
        blow = this.draft || 0, // (a wind in it, toward `draftTo`: it beats, outward only, or it goes in at his back; and it is drawn to that side)
        aside = blow ? Math.sin(wrap((this.draftTo || 0) - this.face)) : 0,
        up = 1 - lie; // face down on the floor: a long cape settles along the back and legs, and stops stirring
      cp[0].rotation.x = clamp(
        0.1 * up + s * 0.6 - lean * 0.6 + Math.sin(time * 3.1) * 0.04 * (1 + s * 2) * up,
        -0.2 * up,
        1.4,
      );
      cp[1].rotation.x = 0.08 * up + s * 0.3 + Math.sin(time * 3.1 - 1.1) * 0.06 * (1 + s * 2) * up;
      const droop = long ? Math.max(0, pitch) * 0.55 * up : 0; // a long cape on a bent back lies along it, then falls from the hips
      for (let k = 2; k < cp.length; k++)
        cp[k].rotation.x =
          0.06 * up +
          s * 0.22 +
          Math.sin(time * 3.1 - 1.1 * k) * 0.08 * (1 + s * 2) * up -
          (k > 2 ? droop + lie * 0.12 : 0);
      for (let k = 0; k < cp.length; k++) {
        const beat = 0.5 + 0.5 * Math.sin(time * 17 - 1.5 * k);
        if (blow) cp[k].rotation.x += blow * (0.03 + (0.03 + 0.11 * k) * beat) * (1 - 0.7 * Math.abs(aside));
        cp[k].rotation.z = blow * aside * (0.12 + 0.07 * beat);
      }
      if (long) {
        // and it is kept off the floor: a length that would dip under it is bent back to trail along it (higher when he is down, over his own legs)
        const ch = cp[0].parent,
          q = cp[0].position;
        ch.updateWorldMatrix(true, false);
        const e = ch.matrixWorld.elements,
          uy = e[5],
          uz = e[9],
          R = Math.hypot(uy, uz),
          ph = Math.atan2(uz, uy),
          L = 0.3;
        const fl = (0.05 + 0.15 * clamp(-c[NJ * 3 + 1] / 0.4, 0, 1)) * this.scale + this.pos.y;
        let h = e[1] * q.x + uy * q.y + uz * q.z + e[13],
          a = 0;
        if (h > fl)
          for (let k = 0; k < cp.length; k++) {
            a += cp[k].rotation.x;
            let dy = -(Math.cos(a) * uy + Math.sin(a) * uz) * L;
            if (h + dy < fl) {
              let a2 = ph + Math.acos(clamp((h - fl) / (L * R), -1, 1));
              a2 += PI * 2 * Math.ceil((a - a2) / (PI * 2));
              cp[k].rotation.x += a2 - a;
              a = a2;
              dy = fl - h;
            }
            h += dy;
          }
      }
    }
  }
  fwd(v) {
    return (v || new T.Vector3()).set(Math.sin(this.face), 0, Math.cos(this.face));
  }
  turnTo(a, rate, dt) {
    const d = wrap(a - this.face);
    this.face = wrap(this.face + clamp(d, -rate * dt, rate * dt));
    return d;
  }
  angleTo(o) {
    return Math.atan2(o.pos.x - this.pos.x, o.pos.z - this.pos.z);
  }
  dist(o) {
    return Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z);
  }
  place(x, z, face) {
    this.pos.set(x, 0, z);
    this.vel.set(0, 0, 0);
    if (face != null) this.face = this.pface = face;
    this.yoff = 0;
  }
  setVisible(v) {
    this.root.visible = v;
  }
  dispose() {
    G.scene.remove(this.root);
    G.scene.remove(this.shadow);
    if (this.trail) this.trail.dispose();
    for (const o of [this.whirl, this.noose]) o?.removeFromParent(); // (each lets go of its shape as it goes: snare.js)
    if (this.rig.skel) this.rig.skel.dispose();
  }
}
