import * as T from 'three';
import { G } from '../core/game.js';
import { I } from '../core/input.js';
import { SFX } from '../core/audio.js';
import { PI, clamp, lerp, wrap, damp, sstep } from '../core/util.js';
import { JI, NJ, PL } from './rig.js';
import { Char } from './char.js';
import { CL, stride } from './anim.js';
import { ATK, LOOKS } from './data.js';
import { FX, Trail, shock, blood } from '../gfx/fx.js';
import { cam } from '../world/camera.js';
import { nearJavelin, takeJavelin, loose, drop } from './missile.js';
import { holdOn, strain } from './snare.js';
import { crouch, sling } from './stealth.js';

const tmpA = new T.Vector3(),
  tmpB = new T.Vector3(),
  tmpC = new T.Vector3(),
  aimer = new T.Object3D();
// Picking up a javelin and throwing it (CL.jt): his hand closes on it at GRAB, and it leaves his hand at LOOSE.
const GRAB = 0.16,
  LOOSE = 0.47;
const LEGS = [
  [JI.thL, JI.knL, JI.anL, 1],
  [JI.thR, JI.knR, JI.anR, -1],
];
const RUN = 6.3,
  LOW = 2.7; // (going quietly, while a stage has G.sneak: actors/stealth.js)

export class Player extends Char {
  constructor() {
    super(LOOKS.captain);
    this.look = 'captain';
    this.trail = new Trail(0xffe9b0);
    this.flashCol = [1, 0.15, 0.1];
    this.rollDir = new T.Vector3();
    this.reset(0, 0, 0);
  }
  reset(x, z, face) {
    this.hp = 100;
    this.st = 100;
    this.stDelay = 0;
    this.state = 'loco';
    this.aT = 0;
    this.at = null;
    this.hitSet = new Set();
    this.buf = { a: '', t: -9 };
    this.inv = 0;
    this.lock = null;
    this.blockT = -9;
    this.charge = 0;
    this.runT = 0;
    this.dead = false;
    this.clip = null;
    this.blend = 1;
    this.hitDur = 0.4;
    this.wasBlock = false;
    this.sideT = -9;
    this.controlEnabled = true;
    this.place(x, z, face);
    this.stW = 1;
    this.leadW = 0;
    this.low = 0;
    sling(this.rig, false);
    this.wet = 0;
    this._wet = true;
    this.walk = null;
    this.calm = false;
    this.noLayer = false;
    this.loose = true; // (his trunk gives at a run: anim.js, loosen)
    this.stepRound = false;
    this.fixed = false; // (held by the guards, and the chapter left there)
    this.cineTrail = false;
    this.trail.film = false;
    this.flashCol = [1, 0.15, 0.1];
    this.lookY = 0;
    this.lookP = 0;
    this.lookR = 0;
    this.draft = 0;
    this.gaze = null; // (where a script has turned his eyes, and how far it has shut them)
    this.lids = 0;
    this.gait = 1;
    delete this.layer; // cutscene hooks, see stick() and update() (a stage's own layer on him, his panting or the caravan's sword hung point-down, goes with the reset: a chapter left mid-beat kept it)
    this.jav = null;
    this.rig.wTip.parent.visible = true; // (a javelin in his hand goes with the reset: clearMissiles takes it out of the scene)
  }
  // Who a javelin he picks up is for: the foe he is locked on to, or else the one nearest the middle of the view within 24 m
  // (a thrower before anyone else). With nobody there it goes the way the camera looks.
  javAim() {
    const yaw = wrap(cam.yaw + PI);
    if (this.lock && !this.lock.dead && !this.lock.ally) return { target: this.lock, dir: this.angleTo(this.lock) };
    let best = null,
      bs = 1e9;
    for (const e of G.enemies) {
      if (e.dead || !e.root.visible || e.state === 'spawn' || e.state === 'flee') continue;
      const d = this.dist(e);
      if (d > 24 || d < 0.8) continue;
      const da = Math.abs(wrap(this.angleTo(e) - yaw));
      if (da > 1.1) continue;
      const sc = da * 5 + d * 0.12 - (e.type.ranged ? 2.5 : 0);
      if (sc < bs) {
        bs = sc;
        best = e;
      }
    }
    return { target: best, dir: best ? this.angleTo(best) : yaw };
  }
  // One press: a step to the javelin, a bend for it, a turn to the mark and the throw (owner, 28 Nov 2026). His sword is put out of
  // sight while the javelin is in his hand: a cheat, but it is over in under a second.
  startJav(s) {
    this.state = 'jav';
    this.aT = 0;
    this.charge = 0;
    this.trailOn = false;
    this.jav = {
      s,
      at: s.at.clone(),
      mesh: null,
      from: new T.Vector3(),
      q0: new T.Quaternion(),
      target: null,
      dir: this.face,
      thrown: false,
    };
    this.play(CL.jt, 0.07);
  }
  // After the pose is set each frame: the javelin in his fist, held at its middle, turning from how it lay to point a little above
  // whoever it is for, and kept pointing there as his arm comes through.
  animate(dt, time) {
    {
      const k = Math.min(1, dt * 6.5);
      this.lkY = (this.lkY || 0) + (this.lookY - (this.lkY || 0)) * k;
      this.lkP = (this.lkP || 0) + (this.lookP - (this.lkP || 0)) * k;
      this.lkR = (this.lkR || 0) + (this.lookR - (this.lkR || 0)) * k;
    } // a script's head turn is eased (owner, 6 Dec 2026: his head snapped round)
    super.animate(dt, time);
    const J = this.jav;
    if (!J || !J.mesh) return;
    this.root.updateMatrixWorld(true);
    const h = this.rig.wTip.parent.getWorldPosition(tmpA),
      t = J.target && !J.target.dead ? J.target : null;
    if (t) tmpB.set(t.pos.x, t.pos.y + 1.2 * t.scale + 0.5, t.pos.z);
    else tmpB.set(this.pos.x + Math.sin(J.dir) * 16, this.pos.y + 2.0, this.pos.z + Math.cos(J.dir) * 16);
    const k = sstep(clamp((this.aT - GRAB) / 0.18, 0, 1)),
      m = J.mesh; // (the way it points is blended, not its rotation: a blended rotation swung it across his body on the way)
    tmpB
      .sub(h)
      .normalize()
      .multiplyScalar(k)
      .add(
        tmpC
          .set(0, 0, 1)
          .applyQuaternion(J.q0)
          .multiplyScalar(1 - k),
      );
    if (tmpB.lengthSq() < 1e-4) tmpB.set(Math.sin(this.face), 0.3, Math.cos(this.face));
    aimer.position.copy(h);
    aimer.lookAt(tmpB.add(h));
    m.quaternion.copy(aimer.quaternion);
    tmpC.set(0, 0, 0.5).applyQuaternion(m.quaternion).add(h);
    m.position.lerpVectors(J.from, tmpC, sstep(clamp((this.aT - GRAB) / 0.08, 0, 1))); // (the middle of the shaft in his hand)
  }
  wear(name) {
    if (this.look !== name) {
      this.look = name;
      this.dress(LOOKS[name]);
    }
  } // 'captain', or one of the prologue's looks (LOOKS in data.js)
  // Body layer over every pose (clips and locomotion), so the weight sits in the legs and hips:
  // a lower, wider base; swings that turn from the hips with the torso following; and more
  // pelvis turn and contact dip when running.
  layer(src) {
    const o = this._lay || (this._lay = new Float32Array(PL));
    o.set(src);
    const w = this.stW,
      hp = NJ * 3;
    if (w > 0.001) {
      let drop = 0;
      // The wide, low base is for standing and stepping; it fades out at a run, where a spread
      // stance bows the knees out and turns the toes in.
      const rk = this.clip ? 0 : clamp((this.speedN - 0.25) / 0.6, 0, 1);
      for (const [th, kn, an, sd] of LEGS) {
        // Bend less where the pose already bends deep, so lunges don't fold in half.
        const a = 0.33 * w * (1 - 0.6 * rk) * clamp(1 - o[kn * 3] / 1.5, 0.25, 1);
        o[th * 3] -= a;
        o[kn * 3] += 2 * a;
        o[an * 3] -= a;
        o[th * 3 + 2] += sd * 0.08 * w * (1 - rk);
        drop = Math.max(drop, 0.8 * (1 - Math.cos(a)));
      }
      o[hp + 1] -= drop + 0.012 * w;
      o[JI.spine * 3] += 0.07 * w;
      o[JI.neck * 3] -= 0.05 * w;
    }
    // Swings: move a share of the torso's yaw down into the hips; the legs counter-turn so the feet stay put.
    const lw = this.leadW;
    if (lw > 0.001) {
      const ty = o[JI.spine * 3 + 1] + o[JI.chest * 3 + 1],
        d = 0.38 * ty * lw;
      o[JI.hips * 3 + 1] += d;
      o[JI.spine * 3 + 1] -= d * 0.6;
      o[JI.chest * 3 + 1] -= d * 0.4;
      o[JI.thL * 3 + 1] -= d;
      o[JI.thR * 3 + 1] -= d;
    }
    // Going quietly (G.sneak): bent over on bent knees, his blade held down and back, the left hand out before him
    if (this.low > 0.002) {
      crouch(o, this.low);
    }
    // Running, over the shared locomotion:
    if (!this.clip && w > 0.001) {
      const s = this.speedN,
        run = clamp(s, 0, 1) * w,
        A = stride(s),
        sn = Math.sin(this.phase),
        cs = Math.cos(this.phase);
      // a run is lowest over the planted foot and highest in flight (the walk bob is the reverse),
      o[hp + 1] -= Math.cos(this.phase * 2) * (0.045 * A + 0.028) * run;
      // a more upright trunk, with the head held steady against the shoulder turn,
      o[JI.hips * 3] -= 0.06 * run;
      o[JI.spine * 3] -= 0.04 * run;
      o[JI.neck * 3 + 1] -= sn * 0.1 * A * run;
      // the sword arm pumps a little less now that the shoulders carry part of the swing,
      o[JI.shR * 3] += sn * 0.14 * A * run;
      for (const [th, kn, an, sd] of LEGS) {
        // the planted leg gives at the knee to take the weight, its foot flat and close under the body,
        const st = run * Math.max(0, -sd * cs),
          a = 0.19 * st;
        o[th * 3] -= a;
        o[kn * 3] += 2 * a;
        o[an * 3] -= a + 0.12 * st;
        o[th * 3 + 2] -= sd * 0.04 * run;
        // and the feet turn a touch toe-out.
        o[an * 3 + 1] += sd * 0.07 * run;
      }
    }
    if (Math.abs(this.lkY || 0) > 0.002 || Math.abs(this.lkP || 0) > 0.002) {
      o[JI.neck * 3 + 1] += this.lkY * 0.7;
      o[JI.chest * 3 + 1] += this.lkY * 0.3;
      o[JI.neck * 3] += this.lkP * 0.8;
      o[JI.chest * 3] += this.lkP * 0.2;
    } // a script turns his head: lookY left/right, lookP up (negative) or down
    if (Math.abs(this.lkR || 0) > 0.002) o[JI.neck * 3 + 2] += this.lkR; // and tips it to one side (lookR: over 0, toward his right shoulder)
    return o;
  }
  take(a, win) {
    if (this.buf.a === a && G.time - this.buf.t < (win || 0.3)) {
      this.buf.a = '';
      return true;
    }
    return false;
  }
  // Camera-relative stick as a world direction; returns its strength.
  stick(out) {
    // A stage script can walk him somewhere: walk = { x, z, sp } steers straight at the point at sp m/s, as if the stick were held.
    if (this.walk) {
      const dx = this.walk.x - this.pos.x,
        dz = this.walk.z - this.pos.z,
        l = Math.hypot(dx, dz),
        m = Math.min(1, this.walk.sp / RUN) * Math.min(1, l / 0.35);
      if (l < 0.12) {
        out.set(0, 0, 0);
        return 0;
      }
      out.set((dx / l) * m, 0, (dz / l) * m);
      return m;
    }
    if (!this.controlEnabled) {
      out.set(0, 0, 0);
      return 0;
    }
    const m = Math.hypot(I.mx, I.my);
    if (m < 0.18) {
      out.set(0, 0, 0);
      return 0;
    }
    const k = Math.min(1, (m - 0.18) / 0.72) / m,
      sy = Math.sin(cam.yaw),
      cy = Math.cos(cam.yaw);
    out.set(cy * I.mx * k - sy * I.my * k, 0, -sy * I.mx * k - cy * I.my * k);
    return Math.min(1, (m - 0.18) / 0.72);
  }
  toggleLock() {
    if (this.lock) {
      this.lock = null;
      return;
    }
    this.lock = pickLock(false);
    if (!this.lock) cam.recenter();
  }
  // Snap toward the lock target, or the best enemy near where the stick points.
  aim() {
    if (this.lock) {
      this.face = this.angleTo(this.lock);
      return;
    }
    const d = tmpA,
      m = this.stick(d);
    const dir = m > 0.3 ? Math.atan2(d.x, d.z) : this.face;
    let best = null,
      bs = 1.15;
    for (const e of G.targets()) {
      if (e.dead) continue;
      const ds = this.dist(e);
      if (ds > 5) continue;
      const an = Math.abs(wrap(this.angleTo(e) - dir)) + ds * 0.06;
      if (an < bs) {
        bs = an;
        best = e;
      }
    }
    this.face = best ? this.angleTo(best) : dir;
  }
  startAtk(k) {
    const a = ATK[k];
    if (a.st) {
      if (this.st < a.st * 0.5 && k !== 'hs' && k !== 'hc') return this.startAtk('l1');
      this.st = Math.max(0, this.st - a.st);
      this.stDelay = 0.7;
    }
    this.aim();
    this.at = a;
    this.state = 'atk';
    this.aT = a.t0 || 0;
    this.hitSet.clear();
    this.aoeDone = false;
    this.sw = false;
    const c = CL[a.clip];
    this.play(c, k === 'hs' || k === 'hc' ? 0.03 : Math.max(0.05, c.keys[0].t - (a.t0 || 0)), a.t0 || 0);
    if (a.crit) {
      this.inv = a.dur;
      cam.zoomT = 0.75;
    }
  }
  ripTarget() {
    let b = null,
      bd = 4.2;
    for (const e of G.targets()) {
      if (e.dead || !e.open) continue;
      const d = this.dist(e);
      if (d < bd) {
        bd = d;
        b = e;
      }
    }
    return b;
  }
  riposte(e) {
    const d = tmpA.subVectors(e.pos, this.pos).setY(0),
      l = d.length() || 1;
    d.multiplyScalar(1 / l);
    if (l > 2.1) this.pos.copy(e.pos).addScaledVector(d, -2.0);
    const lk = this.lock;
    this.lock = e;
    this.startAtk('rp');
    this.lock = lk;
  }
  startDodge() {
    const d = tmpA,
      m = this.stick(d);
    this.st -= 20;
    this.stDelay = 0.6;
    this.aT = 0;
    this.charge = 0;
    SFX.roll();
    if (m > 0.3) {
      this.rollDir.copy(d).normalize();
      const la = wrap(Math.atan2(d.x, d.z) - this.face);
      this.state = 'roll';
      this.inv = Math.max(this.inv, 0.4);
      // Sideways while locked or guarding: tumble across without turning away.
      if ((this.lock || I.block) && Math.abs(la) > 0.7 && Math.abs(la) < 2.45) {
        this.play(la > 0 ? CL.sideL : CL.sideR, 0.06);
        this.sideT = G.time;
      } else {
        this.face = Math.atan2(d.x, d.z);
        this.play(CL.roll, 0.06);
      }
    } else {
      this.state = 'back';
      this.play(CL.back, 0.05);
      this.inv = Math.max(this.inv, 0.26);
    }
    FX.dust.emit(this.pos, 5, 1.2, 0xb8a37c, 0.4, { flat: 1, grav: -1, up: 0.4 });
  }
  // An enemy's blow arrives. Returns 'miss' | 'parry' | 'block' | 'hit'.
  // `through`: a blow a raised shield can't stop (a shield rush). It breaks the guard; a parry still turns it.
  receive(e, dmg, through) {
    if (this.dead || this.inv > 0 || G.talking) return 'miss'; // nothing lands while a line of dialogue holds him still
    const dir = tmpA.subVectors(this.pos, e.pos).setY(0).normalize(),
      ang = Math.abs(wrap(Math.atan2(-dir.x, -dir.z) - this.face));
    const hp = tmpB
      .copy(this.pos)
      .addScaledVector(dir, -0.5)
      .setY(this.pos.y + 1.15);
    if (
      this.state === 'loco' &&
      I.block &&
      !this.snared &&
      this.controlEnabled &&
      ang >= 1.7 &&
      !this.lock &&
      !e.missile
    )
      G.emit('flanked', { enemy: e }); // a blow came round a raised shield: he wasn't facing it (the lock would have kept him square). Not a javelin: its thrower stands off while others close, and the javelin tip covers it
    if (this.state === 'loco' && I.block && !this.snared && this.controlEnabled && ang < 1.7) {
      if (G.time - this.blockT < 0.24) {
        SFX.parry();
        FX.sparks.emit(hp, 26, 6, 0xfff0b0, 0.4, { up: 1, boost: 2 });
        G.hitstop = 0.13;
        G.slow = 0.28;
        G.shake = 0.25;
        this.parryAt = G.time;
        this.shPop = 1.6;
        e.parried();
        this.state = 'parry';
        this.aT = 0;
        this.play(CL.par, 0.04);
        this.inv = 0.5;
        this.st = Math.min(100, this.st + 25);
        return 'parry';
      }
      const cost = dmg * 1.35;
      if (this.st >= cost && !through) {
        this.st -= cost;
        this.stDelay = 0.9;
        this.blockAt = G.time;
        this.shPop = 1.1;
        SFX.clang();
        FX.sparks.emit(hp, 10, 4, 0xffd890, 0.25, { boost: 1.5 });
        this.vel.addScaledVector(dir, 4.5 + dmg * 0.12);
        this.recoil = 1;
        G.shake = 0.12;
        G.hitstop = 0.04;
        return 'block';
      }
      this.st = 0;
      this.stDelay = 1.4;
      this.breakAt = G.time;
      dmg *= 0.5;
      this.hitDur = 0.95;
      SFX.clang();
    } else this.hitDur = 0.42;
    this.hp -= dmg;
    if (G.blunt && this.hp < 1) this.hp = 1;
    /* a bout with blunted steel: nothing bleeds and nobody dies */ this.flash = 1;
    if (dmg > 0 || !G.spar)
      SFX.hurt(this.hp < 35, dmg > 20); /* (the grunt only when he is low; a light blow is quieter) */
    else SFX.hit();
    /* a sparring touch (no damage): the plain recorded hit, not the synthesized grunt */ if (dmg > 0) {
      (e.missile ? SFX.pierce : dmg > 20 ? SFX.big : SFX.hit)();
      /* a javelin is not a sword's cut */ if (!G.blunt) blood(hp, dir, dmg > 20 ? 2 : 1, this.hp <= 0, e);
      G.hurt = Math.min(1, 0.5 + dmg * 0.02);
    } // sparring blows (no damage) draw none
    FX.sparks.emit(hp, 12, 4, 0xff5040, 0.3);
    G.shake = 0.3 + dmg * 0.01;
    G.hitstop = 0.07;
    this.vel.copy(dir).multiplyScalar(6 + dmg * 0.15);
    this.charge = 0;
    this.trailOn = false;
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.state = 'dead';
      this.aT = 0;
      this.play(CL.death, 0.1);
      this.lock = null;
      SFX.fall();
      G.emit('playerDead');
      return 'hit';
    }
    this.state = 'hit';
    this.aT = 0;
    this.inv = 0.7;
    this.play(this.hitDur > 0.6 ? CL.stun : CL.hit, 0.05);
    return 'hit';
  }
  doHits(a) {
    for (const e of G.targets()) {
      if (e.dead || e.state === 'spawn' || this.hitSet.has(e)) continue;
      const d = this.dist(e);
      if (d > a.range + e.radius) continue;
      if (d > 1 && Math.abs(wrap(this.angleTo(e) - this.face)) > a.arc) continue;
      this.hitSet.add(e);
      const r = e.takeHit(a, this, a.dmg * (a === ATK.hs ? 1 + (this.lastCharge || 0) * 0.3 : 1));
      G.emit('landed', { enemy: e, atk: a, result: r }); // ('landed': what reached whom, for a lesson to watch)
    }
  }
  update(dt) {
    const now = G.time;
    this.inv -= dt;
    this.aT += dt;
    this.gait = (this.walk && this.walk.sp < RUN * 0.75) || (G.sneak && this.controlEnabled) ? 2.9 : 1; // a walked-to-a-point pace takes real steps: about 0.65 m each (a scripted run keeps the running stride)
    const blockHeld = I.block && this.controlEnabled && !this.snared && !G.sneak; // (snared: held on a tallyman's line, actors/snare.js: no guard, no strike, no roll, a slow step, and Strike heaves against it)
    // The shield's glow (Char.animate draws it): a flash as it comes up, a faint light while it is up, a flare when it stops a blow. `guarding` is what the HUD's ring shows.
    this.guarding = blockHeld && this.state === 'loco' && !this.dead;
    if (this.guarding && !this.wasGuard) this.shPop = Math.max(this.shPop || 0, 0.75);
    this.wasGuard = this.guarding;
    this.shPop = Math.max(0, (this.shPop || 0) - dt * 3.2);
    this.shGlow = this.shPop + (this.guarding ? 0.07 + Math.sin(now * 5) * 0.02 : 0);
    if (this.stDelay > 0) this.stDelay -= dt;
    else this.st = Math.min(100, this.st + (blockHeld && this.state === 'loco' ? 12 : 30) * dt);
    if (this.lock && (this.lock.dead || this.lock.gone || this.dist(this.lock) > 24 || !this.lock.root.visible))
      this.lock = pickLock(true);
    if (!this.controlEnabled) this.buf.a = '';
    const sd = tmpB,
      mag = this.stick(sd);
    this.trailOn = false;
    let near = false;
    if (!this.calm)
      for (const e of G.targets())
        if (!e.dead && this.dist(e) < 9) {
          near = true;
          break;
        } // calm: a script has him lower his guard with a foe still on stage
    if (this.jav && this.state !== 'jav') {
      if (this.jav.mesh) drop(this.jav.mesh);
      this.jav = null;
      this.rig.wTip.parent.visible = true;
    } // struck (or taken over by a scene) with a javelin in his hand: he lets it fall
    const S_ = this.state;
    this.low = damp(this.low, G.sneak && S_ === 'loco' ? 1 : 0, S_ === 'loco' ? 6 : 12, dt);
    this.stW = damp(this.stW, S_ === 'roll' || S_ === 'back' || S_ === 'dead' || this.noLayer ? 0 : 1, 14, dt);
    this.leadW = damp(
      this.leadW,
      !this.noLayer && (S_ === 'atk' || S_ === 'wind' || S_ === 'parry' || S_ === 'jav' || (S_ === 'cine' && this.clip))
        ? 1
        : 0,
      10,
      dt,
    ); // noLayer: a script's clip drawn as it is keyed (the kick at the Door: the wide base would bend the kicking knee)
    if (S_ === 'loco') {
      if (blockHeld && !this.wasBlock) this.blockT = now;
      this.wasBlock = blockHeld;
      const maxSp = this.snared ? 1.3 : G.sneak && this.controlEnabled ? LOW : blockHeld ? 2.4 : this.lock ? 4.7 : RUN;
      const k = 1 - Math.exp(-(mag > 0 ? 11 : 14) * dt);
      this.vel.x = lerp(this.vel.x, sd.x * maxSp, k);
      this.vel.z = lerp(this.vel.z, sd.z * maxSp, k);
      let d = 0;
      const held = this.snared ? holdOn(this) : null;
      if (held) d = this.turnTo(this.angleTo(held.holder), 8, dt);
      else if (this.lock) d = this.turnTo(this.angleTo(this.lock), 11, dt);
      else if (blockHeld && near) {
        const e = nearest();
        if (e) d = this.turnTo(this.angleTo(e), 9, dt);
      } else if (mag > 0.05) d = this.turnTo(Math.atan2(sd.x, sd.z), 13, dt);
      this.turnLean = damp(
        this.turnLean,
        this.lock ? 0 : clamp(-d * 0.45, -0.3, 0.3) * Math.min(1, this.speedN),
        9,
        dt,
      );
      this.setLoco(RUN, dt);
      // stepRound: a script turning him on the spot sets it, so his feet step round with him instead of the body swivelling on still legs (as an Ally's; owner, 10 Dec 2026)
      this.stepK = damp(this.stepK || 0, this.stepRound && !this.controlEnabled ? 1 : 0, this.stepRound ? 10 : 6, dt);
      if (this.stepK > 0.02) {
        this.speedN = Math.max(this.speedN, 0.13 * this.stepK);
        this.phase += dt * 9.5 * this.stepK;
      }
      this.runT = this.speedN > 0.9 && !this.lock && !blockHeld ? this.runT + dt : 0;
      this.guard = damp(this.guard, this.lock || blockHeld || near ? 1 : 0, 7, dt);
      this.blockW = damp(this.blockW, blockHeld ? 1 : 0, 24, dt);
      if (this.speedN > 0.75 && Math.sin(this.phase) * Math.sin(this.phase - dt * 11) < 0)
        FX.dust.emit(this.pos, 1, 0.5, 0xb8a37c, 0.35, { flat: 1, grav: -1.2, up: 0.3 });
      if (this.snared) {
        if (this.take('l', 0.5)) strain(this);
        else if (this.buf.a !== 'l') this.buf.a = '';
      } else if (G.sneak) {
        // one press, behind a man who has not seen him; nothing else of his is quiet
        if (this.take('l') && G.sneak.at) {
          if (G.sneak.take(this, G.sneak.at)) {
            this.state = 'hush';
            this.aT = 0;
            this.noLayer = true;
            this.inv = CL.hush.dur;
            cam.zoomT = 0.95;
          }
        } else if (this.buf.a !== 'l') this.buf.a = '';
      } else if (this.take('d')) {
        if (this.st >= 12) this.startDodge();
        else G.emit('tired');
      } else if (this.take('l')) {
        const r = this.ripTarget();
        if (r) this.riposte(r);
        else this.startAtk(this.runT > 0.5 && this.st >= 10 ? 'sa' : 'l1');
      } else if (this.take('h') || (G.wantHeavy && I.heavy && this.controlEnabled)) {
        if (this.st < 8) G.emit('tired');
        else {
          this.state = 'wind';
          this.aT = 0;
          this.charge = 0;
          this.fullCue = false;
          this.aim();
          this.play(CL.hw, 0.22);
        }
      } else if (this.buf.a === 't' && now - this.buf.t < 0.7) {
        const s = nearJavelin(this.pos);
        if (s) {
          this.buf.a = '';
          this.startJav(s);
        }
      } // (kept a moment: pressed as a parried javelin is still falling, it is taken as it lands)
    } else if (S_ === 'hush') {
      // (where he is, and the man with him, is G.sneak's until it is over: takeDown, stealth.js)
      this.speedN = 0;
      if (this.aT >= CL.hush.dur || !G.sneak) {
        this.state = 'loco';
        this.noLayer = false;
        this.stop(0.25);
      }
    } else if (S_ === 'jav') {
      // a javelin off the ground and thrown (startJav)
      const J = this.jav;
      this.speedN = 0;
      if (this.aT < GRAB) {
        // a step to it, if it is not right at his feet, while he reaches down
        const dx = J.at.x - this.pos.x,
          dz = J.at.z - this.pos.z,
          l = Math.hypot(dx, dz) || 0.001,
          sp = l > 0.7 ? Math.min(7, (l - 0.6) / Math.max(0.04, GRAB - this.aT)) : 0;
        this.vel.set((dx / l) * sp, 0, (dz / l) * sp);
        this.turnTo(Math.atan2(dx, dz), 16, dt);
      } else {
        this.vel.multiplyScalar(Math.exp(-14 * dt));
        if (!J.mesh && !J.thrown) {
          J.mesh = takeJavelin(J.s);
          J.from.copy(J.mesh.position);
          J.q0.copy(J.mesh.quaternion);
          const a = this.javAim();
          J.target = a.target;
          J.dir = a.dir;
          this.rig.wTip.parent.visible = false;
          SFX.stick();
        }
        const t = J.target && !J.target.dead && J.target.root.visible ? J.target : null;
        if (!J.thrown) this.turnTo(t ? this.angleTo(t) : J.dir, 12, dt);
        if (!J.thrown && this.aT >= LOOSE) {
          J.thrown = true;
          const m = J.mesh;
          J.mesh = null;
          loose(
            m,
            m.position,
            t || tmpB.set(this.pos.x + Math.sin(J.dir) * 16, this.pos.y + 1.3, this.pos.z + Math.cos(J.dir) * 16),
          );
        }
      }
      if (this.aT >= 0.64) this.rig.wTip.parent.visible = true; // (his sword back in his hand as the arm comes down)
      if (this.aT >= CL.jt.dur) {
        this.state = 'loco';
        this.stop(0.14);
        this.jav = null;
      }
    } else if (S_ === 'atk') {
      const a = this.at,
        f = this.fwd(tmpA);
      let sp = this.aT >= a.move[0] && this.aT < a.move[1] ? a.move[2] : 0;
      // Don't drive through whoever is directly ahead.
      if (sp > 0 && a !== ATK.sa)
        for (const e of G.targets()) {
          if (e.dead) continue;
          const dx = e.pos.x - this.pos.x,
            dz = e.pos.z - this.pos.z;
          if (dx * f.x + dz * f.z > 0 && Math.hypot(dx, dz) < 1.35 + e.radius) {
            sp = 0;
            break;
          }
        }
      const k = 1 - Math.exp(-30 * dt);
      this.vel.x = lerp(this.vel.x, f.x * sp, k);
      this.vel.z = lerp(this.vel.z, f.z * sp, k);
      this.trailOn = this.aT >= a.act[0] - 0.06 && this.aT <= a.act[1] + 0.05;
      if (!this.sw && this.aT >= a.act[0] - 0.04) {
        this.sw = true;
        SFX.swing(a.snd);
      }
      if (this.aT >= a.act[0] && this.aT <= a.act[1]) this.doHits(a);
      if (a.aoe && !this.aoeDone && this.aT >= a.act[0] + 0.06) {
        this.aoeDone = true;
        const c = tmpB.copy(this.pos).addScaledVector(f, 1.7);
        shock(c, a.aoe);
        SFX.boom();
        G.shake = 0.55;
        for (const e of G.targets()) {
          if (e.dead || this.hitSet.has(e) || e.state === 'spawn') continue;
          if (e.pos.distanceTo(c) < a.aoe + e.radius) {
            this.hitSet.add(e);
            const r = e.takeHit(a, this, a.dmg * 0.6);
            G.emit('landed', { enemy: e, atk: a, result: r, wave: true });
          }
        }
      }
      if (this.aT >= a.cancel) {
        if (a.next.l && this.take('l', 0.45)) this.startAtk(a.next.l);
        else if (a.next.h && !G.wantHeavy && this.take('h', 0.45))
          this.startAtk(a.next.h); // (while the heavy blow is being taught, G.wantHeavy, Heavy pressed mid-combo is kept for the wind instead of the bash: see the waystation stage)
        else if (this.take('d', 0.3)) {
          if (this.st >= 12) this.startDodge();
          else G.emit('tired');
        } else if (this.take('l', 0.2) && this.aT >= a.dur - 0.12) this.startAtk('l1');
      }
      if (this.state === 'atk' && this.aT >= a.dur) {
        this.state = 'loco';
        this.stop(0.14);
      }
      // (Owner, 6 Dec 2026: mid-combo when the heavy blow's tip came up, holding Heavy did nothing until the strike played out,
      // which in the tip's slow motion was a long time.) While it is being taught, a held Heavy cuts a light strike off at once.
      if (this.state === 'atk' && G.wantRoll && this.controlEnabled && this.take('d')) {
        if (this.st >= 12) {
          this.trailOn = false;
          this.startDodge();
        } else G.emit('tired');
      } // (owner, 6 Dec 2026: likewise the roll, while it is being taught: Dodge cuts a strike off at once)
      if (this.state === 'atk' && G.wantHeavy && I.heavy && this.controlEnabled && !a.heavy && this.st >= 8) {
        this.state = 'wind';
        this.aT = 0;
        this.charge = 0;
        this.fullCue = false;
        this.trailOn = false;
        this.buf.a = '';
        this.aim();
        this.play(CL.hw, 0.12);
      }
      this.speedN = 0;
    } else if (S_ === 'wind') {
      this.vel.multiplyScalar(Math.exp(-12 * dt));
      this.speedN = 0;
      if (this.lock) this.turnTo(this.angleTo(this.lock), 6, dt);
      else if (mag > 0.3) this.turnTo(Math.atan2(sd.x, sd.z), 5, dt);
      this.charge = clamp((this.aT - 0.32) / 0.62, 0, 1);
      if (this.charge > 0 && Math.random() < 0.5)
        FX.sparks.emit(this.rig.wTip.getWorldPosition(tmpA), 1, 1.2, 0xffd070, 0.3, { grav: -2 });
      if (this.charge >= 1 && !this.fullCue) {
        this.fullCue = true;
        SFX.charged();
        this.flashCol = [1, 0.8, 0.3];
        this.flash = 0.7;
        FX.sparks.emit(this.rig.wTip.getWorldPosition(tmpA), 14, 3, 0xfff0b0, 0.35, { boost: 2 });
      }
      const held = I.heavy && this.controlEnabled;
      if (this.take('d')) {
        if (this.st >= 12) {
          this.flashCol = [1, 0.15, 0.1];
          this.startDodge();
        } else G.emit('tired');
      } else if ((!held && this.aT >= 0.3) || this.aT > 2.2) {
        this.lastCharge = this.charge;
        this.flashCol = [1, 0.15, 0.1];
        this.startAtk(this.charge >= 1 ? 'hc' : 'hs');
        this.charge = 0;
      }
    } else if (S_ === 'roll') {
      const sp = this.aT < 0.36 ? 9.4 : lerp(9.4, 3, (this.aT - 0.36) / 0.2);
      this.vel.copy(this.rollDir).multiplyScalar(sp);
      this.speedN = 0;
      if (this.aT > 0.3 && this.take('l', 0.4)) this.startAtk('ra');
      else if (this.aT >= 0.56) {
        this.state = 'loco';
        this.stop(0.1);
      }
    } else if (S_ === 'back') {
      const f = this.fwd(tmpA),
        sp = this.aT < 0.2 ? -8.5 : -1.5;
      this.vel.set(f.x * sp, 0, f.z * sp);
      this.speedN = 0;
      if (this.aT > 0.2 && this.take('l', 0.4)) this.startAtk('ra');
      else if (this.aT >= 0.36) {
        this.state = 'loco';
        this.stop(0.1);
      }
    } else if (S_ === 'hit') {
      this.vel.multiplyScalar(Math.exp(-7 * dt));
      this.speedN = 0;
      if (this.aT >= this.hitDur) {
        this.state = 'loco';
        this.stop(0.16);
      }
    } else if (S_ === 'parry') {
      this.vel.multiplyScalar(Math.exp(-10 * dt));
      this.speedN = 0;
      if (this.take('l', 0.5)) {
        const r = this.ripTarget();
        if (r) this.riposte(r);
        else this.startAtk('l1');
      } else if (this.aT >= 0.34) {
        this.state = 'loco';
        this.stop(0.12);
      }
    } else if (S_ === 'dead') {
      this.vel.multiplyScalar(Math.exp(-6 * dt));
      this.speedN = 0;
    } else if (S_ === 'cine') {
      this.vel.multiplyScalar(Math.exp(-10 * dt));
      this.speedN = 0;
      this.trailOn = this.cineTrail;
      this.guard = damp(this.guard, this.calm ? 0 : 1, 5, dt);
      this.blockW = damp(this.blockW, 0, 24, dt);
    } // a stage script is playing clips on him
    const gl = this.charge * 2.5;
    this.rig.bladeMat.emissive.setRGB(gl, gl * 0.7, gl * 0.2);
  }
}

export function nearest() {
  const p = G.player;
  let b = null,
    bd = 1e9;
  for (const e of G.targets()) {
    if (e.dead) continue;
    const d = e.pos.distanceToSquared(p.pos);
    if (d < bd) {
      bd = d;
      b = e;
    }
  }
  return b;
}
export function pickLock(auto) {
  const p = G.player;
  let b = null,
    bs = 1e9;
  const fy = cam.yaw + PI;
  for (const e of G.targets()) {
    if (e.dead || !e.root.visible) continue;
    const d = p.dist(e);
    if (d > (auto ? 12 : 18)) continue;
    const s = d + (auto ? 0 : Math.abs(wrap(p.angleTo(e) - fy)) * 5) + (e.hold ? 30 : 0);
    if (s < bs) {
      bs = s;
      b = e;
    } // (a foe held out of the fight, e.g. the waystation's raiders at the goods during the lessons, is chosen only when nobody else is in range)
  }
  return b;
}
