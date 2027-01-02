import * as T from 'three';
import { G } from '../core/game.js';
import { SFX } from '../core/audio.js';
import { PI, clamp, lerp, sstep, wrap, damp, rnd } from '../core/util.js';
import { Char } from './char.js';
import { NJ, PL, JI } from './rig.js';
import { drip } from '../gfx/fx.js';
import { CL, PZ, C } from './anim.js';
import { TYPES } from './data.js';
import { FX, Trail, shock, blood, poof, breakGlass, glassPiece } from '../gfx/fx.js';
import { pickLock } from './player.js';
import { steer, route } from '../world/level.js';
import { throwJavelin } from './missile.js';
import { castLine, tally, clearWay, whirlOf, lying } from './snare.js';

const tmpA = new T.Vector3(),
  tmpB = new T.Vector3(),
  tmpR = new T.Vector3();
// A die-hard getting up off the ground (`again`): the fall run backwards, through a knee, to his guard.
const UP = C(1.5, [0, PZ.d2], [0.5, PZ.d1], [0.95, PZ.kneel], [1.25, PZ.rise3, 'i'], [1.5, PZ.guard]);
// How much of his health a Veiled gets up with, the first time, the second, the third and after: less each time (owner, 15 Dec 2026).
const RISE = [0.62, 0.48, 0.36, 0.26];
const RED = [1, 0.12, 0.06],
  WHITE = [1, 1, 1];
export const attackers = () =>
  G.enemies.reduce(
    (n, e) =>
      n + ((e.state === 'wind' || e.state === 'strike' || e.state === 'charge') && !e.marked() && !e.mv.throw ? 1 : 0),
    0,
  ); // those swinging at him (one set on a soldier is not his to worry about, and a javelin is not a blade at his shoulder)
const throwing = () =>
  G.enemies.reduce((n, e) => n + ((e.state === 'wind' || e.state === 'strike') && e.mv.throw ? 1 : 0), 0);
// Who is fighting whom: how many raiders are on the captain, or on one soldier (not counting `self`).
const load = (who, self) => {
  let n = 0;
  for (const e of G.enemies)
    if (
      e !== self &&
      !e.dead &&
      !e.hold &&
      e.state !== 'spawn' &&
      e.state !== 'flee' &&
      (e.marked() || G.player) === who
    )
      n++;
  return n;
};

// What one of a kind wears. The glass on a Veiled's sword arm shows how many lives are in his blade (rig option `crust`).
export const lookOf = (kind, lives = TYPES[kind].lives) =>
  TYPES[kind].lives != null && lives ? { ...TYPES[kind].look, crust: Math.min(4, lives) } : TYPES[kind].look;

export class Enemy extends Char {
  constructor(kind, x, z, o = {}) {
    // lives: how many lives are in a Veiled's blade (o.lives, else the type's), so how many times he gets up, and what he wears for it
    // (lookOf), unless a stage dresses him itself (o.look).
    const t = TYPES[kind],
      lives = o.lives ?? t.lives ?? 0,
      look = o.look || lookOf(kind, lives);
    super(look, o.scale || t.scale); // (o.look, o.scale: one of a kind dressed as himself, e.g. Hale in a drill)
    this.lives = lives;
    this.rises = 0;
    this.bladeCol = this.bladeBase.clone();
    this.litK = !o.look && look.crust >= 4 ? 1 : 0; // (lit: a blade with many lives in it)
    this.kind = kind;
    this.type = t;
    this.hp = this.maxHp = t.hp * (o.hpMul || 1);
    this.pos.set(x, 0, z);
    this.guard = 1;
    this.steps = true;
    this.state = o.rise || o.vault ? 'spawn' : 'chase';
    this.yoff = o.rise ? -2 : 0;
    this.st = 0;
    // vault: { to: [x, z], h }: he crouches on a wall top (x, z, at height h), then jumps down to `to` and comes on (the waystation's wall)
    // (dur: how long the jump takes, 0.55 s; arc: how high it arcs, 0.6 m; stand: he stands up there, still, for as long as a stage keeps him on `hold`: the Veiled on the banks of the wash)
    if (o.vault) {
      this.vault = {
        from: [x, z],
        to: o.vault.to,
        h: o.vault.h,
        dur: o.vault.dur || 0.55,
        arc: o.vault.arc || 0.6,
        stand: !!o.vault.stand,
      };
      this.yoff = o.vault.h;
      this.unbound = true;
    }
    this.cd = rnd(0.8, 2.2);
    this.dir = Math.random() < 0.5 ? 1 : -1;
    this.poise = t.poise;
    this.gp = t.guard || 3;
    this.blk = 0;
    this.blkT = -9;
    this.yv = 0;
    this.hitDone = false;
    this.stagDur = 0.45;
    this.mv = t.moves[0];
    this.phase2 = false;
    this.spare = !!o.spare; // a spared foe can't be killed: the stage script ends the fight when hp reaches 1
    this.trail = new Trail(t.trail ? t.trail : t.boss ? 0xb48cff : t.heavy ? 0xff6a40 : 0xffb070);
    this.trail.life = 0.12;
    this.face = Math.atan2(G.player.pos.x - x, G.player.pos.z - z);
    this.eyeBase = new T.Color((o.look || t.look).eye);
    if (t.hurt) this.layer = this.hurtLayer;
    if (t.snare) {
      tally(this);
      this.whirl = whirlOf(this);
    } // a tallyman: his cord on him, and the loop he whirls over his head before he throws
    this.animate(0, G.time); // place the figure now: it is created after this frame's animation pass, and would be drawn once at the world origin
  }
  // afraid: he has broken (flee) but was down, in the air or on a wall top; when he would come back into the fight he runs instead
  set(s) {
    if (this.afraid && (s === 'chase' || s === 'circle')) {
      s = 'flee';
      this.stop(0.25);
    }
    this.state = s;
    this.st = 0;
  }
  // `mark`: one of the soldiers beside him (an Ally) that this one fights instead of the captain, for as long as that soldier is on his feet
  // and the captain has not cut it: then it turns on him.
  marked() {
    const m = this.mark;
    return m && !m.out && m.root.visible ? m : null;
  }
  // Set on a soldier, he does not walk past the hero's elbow to get there (owner, 6 Dec 2026, at the beacon: raiders getting up
  // went by him and by the line without a look): close by the hero, with the soldier still well off, he takes the hero.
  passing() {
    const m = this.marked(),
      P = G.player;
    if (!m || m === P || this.state !== 'chase' || P.dead || !P.controlEnabled) return;
    const dp = this.dist(P);
    if (dp < 3.4 && this.dist(m) > dp + 2.5) {
      this.mark = null;
      this.mineT = G.time + 6;
    }
  }
  // A raider that nobody set on anyone picks his own fight when there are soldiers on the field (owner, Nov 2026: they all
  // came for him). He goes for a soldier when the captain already has two on him, or when a soldier is much nearer; a
  // soldier takes at most two. He asks again every few seconds while he is circling or closing; one the captain has just
  // cut stays on the captain for a while (`mineT`). The captain always keeps the first two: the fight is still his.
  share() {
    if (this.marked() || this.post || this.puppet || this.type.heavy || this.type.boss || G.time < (this.mineT || 0))
      return; // (the big ones are his)
    const P = G.player;
    let best = null,
      bs = 1e9;
    const onP = load(P, this),
      dP = this.dist(P);
    for (const a of G.allies) {
      if (!a.soldier || a.out || !a.root.visible) continue;
      const n = load(a, this),
        da = this.dist(a);
      if (n >= 2) continue;
      if (onP < 2 && da + 6 > dP) continue; // he is free and as near: go for him
      const sc = n * 8 + da;
      if (sc < bs) {
        bs = sc;
        best = a;
      }
    }
    if (best) this.mark = best;
  }
  // A beaten fighter, laid over every pose: bent over a wound with the off hand pressed to it,
  // head hanging, knees soft, the whole trunk heaving with each breath. It eases off while he swings.
  hurtLayer(src) {
    const o = this._lay || (this._lay = new Float32Array(PL));
    o.set(src);
    const sw = this.state === 'wind' || this.state === 'strike';
    this.hurtW =
      this.hurtW == null
        ? 1
        : this.hurtW +
          ((this.state === 'down' || this.state === 'getup'
            ? 0
            : (sw ? 0.35 : 1) * (this.hurtAmt == null ? 1 : this.hurtAmt)) -
            this.hurtW) *
            0.08; // hurtAmt: a stage script can ease the stoop (on his knees; risen again)
    const w = this.hurtW,
      b = Math.sin(G.time * 4.6),
      b2 = Math.sin(G.time * 4.6 - 0.9),
      J = (n) => JI[n] * 3,
      hp = NJ * 3;
    o[J('hips')] += 0.05 * w;
    o[hp + 1] -= (0.1 + 0.012 * b) * w;
    o[J('spine')] += (0.15 + 0.04 * b) * w;
    o[J('spine') + 2] += 0.1 * w;
    o[J('chest')] += (0.12 + 0.06 * b2) * w;
    o[J('neck')] += (0.16 - 0.05 * b2) * w;
    o[J('shL')] = lerp(o[J('shL')], -0.2, w);
    o[J('shL') + 1] = lerp(o[J('shL') + 1], -1.05, w);
    o[J('shL') + 2] = lerp(o[J('shL') + 2], 0.03 * b, w);
    o[J('elL')] = lerp(o[J('elL')], -1.5, w);
    o[J('elL') + 1] = lerp(o[J('elL') + 1], 0, w);
    o[J('elL') + 2] = lerp(o[J('elL') + 2], 0, w);
    if (!sw) {
      o[J('shR')] = lerp(o[J('shR')], 0.15, w * 0.8);
      o[J('shR') + 2] = lerp(o[J('shR') + 2], -0.12 - 0.03 * b, w * 0.8);
      o[J('elR')] = lerp(o[J('elR')], -0.25, w * 0.8);
    } // sword arm hangs
    for (const s of ['L', 'R']) {
      o[J('th' + s)] -= 0.16 * w;
      o[J('kn' + s)] += 0.34 * w;
      o[J('an' + s)] -= 0.16 * w;
    }
    return o;
  }
  parried() {
    this.set('parried');
    this.open = true;
    this.play(CL.stun, 0.06);
    this.vel.set(0, 0, 0);
    this.trailOn = false;
    this.yoff = 0;
  }
  die(from) {
    this.dead = true;
    this.open = false;
    this.set('dead');
    this.play(CL.death, 0.08);
    this.trailOn = false;
    G.kills++;
    if (!this.type.silent) SFX.die(); // (silent: the Veiled make no sound, falling or striking; only their steel is heard)
    const lk = this.type.look;
    if (lk && (lk.glass || lk.edge === 'glass')) this.breakBlade(from); // a glass blade with nothing left in it breaks as its man falls for good: the Usurper's soldiers (theirs never held anything) and a Veiled on his last life
    if (G.player.lock === this) G.player.lock = pickLock(true);
    if (this.type.snare && this.hank && this.hank.visible) {
      this.hank.visible = false;
      lying(this);
    } // a tallyman's cord lies on the sand by him
    G.emit('kill', { enemy: this });
  }
  // Breaking off and running (fearless: never; the Veiled). (Owner, 16 Dec 2026: as the beacon burned some of the raiders slid
  // away.) It used to switch the state and leave whatever clip was playing, so one caught mid-swing or reeling slid off in the
  // last pose of it. Now one on his feet lets the clip go and runs; one who is down, in the air, mid-leap or on a wall top gets
  // up or lands first and then runs (`afraid`, read by set); one still coming up out of the sand goes back under it where he is.
  flee() {
    if (this.dead || this.type.fearless || this.state === 'flee') return;
    this.afraid = true;
    this.open = false;
    const s = this.state;
    if (s === 'spawn' && !this.vault) {
      this.set('flee');
      this.under = true;
      this.sank = true;
      this.trailOn = false;
      poof(this.pos, this.scale * 0.6);
      return;
    }
    if (s === 'spawn' || s === 'air' || s === 'down' || s === 'getup' || this.yoff > 0.05) return;
    this.trailOn = false;
    this.yoff = 0;
    this.set('flee');
    this.stop(0.25);
  }
  // A Veiled with a life left in his blade (`lives`) is cut down: one is spent. The outermost glass on his arm breaks off him, he
  // falls as the dead fall and lies still for the type's `again` seconds, out of reach (`dead`, so nothing can strike or lock on to
  // him; `downed` marks that he is not finished), then gets up with less health than the time before (RISE). With none left he
  // dies, and his blade breaks (die).
  fell(from) {
    this.lives--;
    this.downed = true;
    this.dead = true;
    this.hp = 0;
    this.open = false;
    this.set('felled');
    this.play(CL.death, 0.08);
    this.trailOn = false;
    this.mark = null;
    this.spend(from);
    if (G.player.lock === this) G.player.lock = pickLock(true);
    G.emit('felled', { enemy: this });
  }
  // The life spent: the outermost tier of glass on him breaks off and falls (a small break, not the blade's), and a lit blade dims
  // once he carries fewer than four.
  spend(from) {
    const cr = this.rig.crust,
      tier = cr && cr[Math.min(this.lives, cr.length - 1)];
    if (cr && cr.length > this.lives && tier && tier.mesh.visible) {
      this.root.updateMatrixWorld(true);
      const f = from || G.player,
        ox = this.pos.x - f.pos.x,
        oz = this.pos.z - f.pos.z,
        ol = Math.hypot(ox, oz) || 1;
      tier.mesh.visible = false;
      for (const [on, at] of tier.at) {
        const p = on.localToWorld(tmpR.copy(at)),
          k = this.scale || 1;
        glassPiece(
          p,
          new T.Vector3(
            (ox / ol) * rnd(0.6, 1.6) + rnd(-0.8, 0.8),
            rnd(0.6, 2.2),
            (oz / ol) * rnd(0.6, 1.6) + rnd(-0.8, 0.8),
          ),
          { size: rnd(0.045, 0.08) * k },
        );
        FX.sparks.emit(p, 3, 1.6, 0x9ff0e0, 0.4, { up: 0.6 });
      }
      SFX.chip();
    }
    if (this.lives < 4) this.litK = 0;
  }
  // Returns 'block' | 'hit' | 'kill'.
  takeHit(a, from, dmg) {
    const t_counter = (e) => e.type.counter && Math.random() < e.type.counter;
    const dir = tmpA.subVectors(this.pos, from.pos).setY(0).normalize(),
      hp = new T.Vector3()
        .copy(this.pos)
        .addScaledVector(dir, -0.4)
        .setY(this.pos.y + 1.1 * this.scale + this.yoff);
    const facing = Math.abs(wrap(Math.atan2(-dir.x, -dir.z) - this.face)) < 1.25;
    // turns: a lesson's foe (the waystation, owner, 6 Dec 2026) who turns every strike aside on his blade, so mashing strikes
    // neither wears him down nor shoves him into a corner; a heavy blow goes through, and ends him unless he is `spare`.
    if (this.turns && !a.crit && !a.missile) {
      if (!a.heavy) {
        SFX.clang();
        FX.sparks.emit(hp, 9, 4, 0xffe0a0, 0.25, { boost: 1.5 });
        this.flashCol = WHITE;
        this.flash = 0.35;
        this.vel.addScaledVector(dir, 1.2);
        if (!a.quiet) {
          G.hitstop = Math.max(G.hitstop, 0.04);
          G.shake = Math.max(G.shake, 0.08);
        }
        return 'block';
      }
      if (!this.spare) dmg = Math.max(dmg, this.hp);
    }
    // ward (a stage sets it: the lone Veiled in the caravan's narrows, owner, 16 Dec 2026: the duel needed to be much harder): a
    // swordsman on his feet and not swinging (closing or circling) turns a light strike from in front aside on his blade, and
    // answers it at once. A strike into his swing or his recovery lands, and so does one from behind him; the shield bash, the
    // rising cut, the running strike, the heavy blow and the riposte go through (poise 3 or more).
    // `braces` (seconds, in his type): he does the same for so long after light strikes have put him off his balance, so that they cannot do it
    // again and again. (The muster's first bout, owner, 2 Jan 2027: "still easy to spam strike and defeat".)
    if (
      (this.ward || G.time < (this.braceT || 0)) &&
      facing &&
      !a.crit &&
      !a.missile &&
      (a.poise || 1) < 3 &&
      (this.state === 'circle' || this.state === 'chase') &&
      !G.freezeAI &&
      !this.hold
    ) {
      SFX.clang();
      FX.sparks.emit(hp, 10, 4.5, 0xffe0a0, 0.25, { boost: 1.6 });
      this.flashCol = WHITE;
      this.flash = 0.35;
      this.vel.addScaledVector(dir, 1.0);
      this.play(CL.ward, 0.05);
      if (!a.quiet) {
        G.hitstop = Math.max(G.hitstop, 0.045);
        G.shake = Math.max(G.shake, 0.08);
      }
      if (from === G.player) {
        this.mark = null;
        this.mineT = G.time + 6;
        this.cd = Math.min(this.cd, rnd(0.08, 0.28));
      }
      return 'block';
    }
    if (
      this.type.shield &&
      facing &&
      !this.open &&
      (this.state === 'chase' || this.state === 'circle' || this.state === 'wind') &&
      !a.crit
    ) {
      if (a.poise < 3) {
        // A type with `guard` has a guard that takes that many light blows (3 otherwise) and is whole again once it has been left
        // alone for 2.5 s; with `steady`, blows on the shield while he winds up do not count against it, so mashing can't stop
        // his attack; with `shove` (a move's index), the third light blow in a row on his shield is answered with that move.
        const full = this.type.guard || 3;
        if (this.type.guard && G.time - this.blkT > 2.5) {
          this.gp = full;
          this.blk = 0;
        }
        this.blkT = G.time;
        if (!(this.type.steady && this.state === 'wind')) this.gp--;
        SFX.clang();
        FX.sparks.emit(hp, 9, 4, 0xffe0a0, 0.25, { boost: 1.5 });
        if (!a.quiet) {
          G.hitstop = Math.max(G.hitstop, 0.05);
          G.shake = Math.max(G.shake, 0.1);
        }
        this.vel.addScaledVector(dir, 3);
        this.recoil = 1;
        if (t_counter(this)) this.cd = Math.min(this.cd, 0.15); // counter: a foe who answers a blow on his shield at once
        if (this.gp <= 0) {
          this.gp = full;
          this.blk = 0;
          this.stagDur = 1.3;
          this.open = true;
          this.set('stagger');
          this.play(CL.stun, 0.08);
        } else if (
          this.type.shove != null &&
          this.state !== 'wind' &&
          from === G.player &&
          ++this.blk >= 3 &&
          !G.freezeAI
        ) {
          this.blk = 0;
          this.startMove(this.type.moves[this.type.shove], 0.1);
        }
        return 'block';
      }
      this.gp = this.type.guard || 3;
      this.blk = 0;
      this.stagDur = 1.4;
      this.open = true;
      SFX.clang(); // guard broken: this hit lands
    }
    if (from === G.player) {
      this.mark = null;
      this.mineT = G.time + 6;
    }
    const wasOpen = this.open;
    dmg *= wasOpen && !a.crit ? 1.5 : 1;
    this.hp -= dmg;
    if (this.spare && this.hp < 1) this.hp = 1;
    this.flashCol = WHITE;
    this.flash = 1;
    (a.missile ? SFX.pierce : a.heavy || a.crit ? SFX.big : SFX.hit)(); // (a javelin he threw is not a sword's cut)
    FX.sparks.emit(hp, a.crit ? 34 : a.heavy ? 20 : 11, a.crit ? 8 : 5.5, a.crit ? 0xffe890 : 0xfff4d0, 0.32, {
      vx: dir.x * 3,
      vz: dir.z * 3,
      up: 1,
      boost: 1.6,
    });
    if (!a.quiet) {
      G.hitstop = Math.max(G.hitstop, a.stop || 0.05);
      G.shake = Math.max(G.shake, a.crit ? 0.5 : a.heavy ? 0.35 : 0.16);
    }
    if (a.crit) G.slow = 0.4; // quiet: a soldier's blow beside him, which must not stop the game's clock or shake his camera
    this.vel.copy(dir).multiplyScalar((a.knock || 2) / (this.scale * this.scale));
    if (!G.blunt) blood(hp, dir, a.crit ? 3 : a.heavy ? 2 : 1, this.hp <= 0, from); // (everyone bleeds, the glass soldiers too: owner, 15 Dec 2026)
    if (this.hp <= 0) {
      if (this.lives > 0) {
        this.fell(from);
        return 'kill';
      }
      this.die(from);
      if (a.launch) {
        this.yv = a.launch * 0.7;
        this.yoff = 0.01;
      }
      return 'kill';
    }
    if (a.launch && !this.type.heavy) {
      this.set('air');
      this.yv = a.launch;
      this.yoff = 0.02;
      this.play(CL.air, 0.08);
      this.open = false;
      this.trailOn = false;
      return 'hit';
    }
    if (this.state === 'air') {
      this.yv = Math.max(this.yv, 3.5);
      return 'hit';
    }
    if (this.state === 'down') return 'hit';
    if (this.state === 'flee') return 'hit'; // one who has broken keeps running, cut or not
    if (this.firm && this.state !== 'parried' && !a.crit) return 'hit'; // a lesson's foe (`firm`): strikes cut him but don't stop him, so his swing still comes (the waystation, owner, 6 Dec 2026)
    // `drives`: a swing he has begun comes, whatever light strikes land on him meanwhile; a heavy blow, the bash or a rising cut (poise 3) still
    // stops it. (The muster's first bout, owner, 1 Jan 2027: striking without a pause beat him in three seconds, and no swing of his ever came.)
    if (
      this.type.drives &&
      (this.state === 'wind' || this.state === 'strike' || this.state === 'charge') &&
      !a.crit &&
      (a.poise || 1) < 3
    )
      return 'hit';

    if (G.time < (this.braceT || 0) && this.state === 'recover' && !a.crit && (a.poise || 1) < 3) return 'hit'; // (`braces`, above: it cuts him, and no more)
    if (this.state === 'tow') this.poise = 0; // (any blow that lands on a man holding a line breaks his hold)
    this.poise -= a.poise || 1;
    // A boss that was just staggered can't be chained into another one.
    if (this.type.boss && G.time < (this.armorT || 0) && this.state !== 'parried') {
      this.poise = Math.max(this.poise, 1);
      return 'hit';
    }
    if (this.type.boss) this.armorT = G.time + 4;
    if (
      this.poise <= 0 ||
      this.state === 'parried' ||
      this.state === 'stagger' ||
      (this.state === 'recover' && this.type.poise < 4)
    ) {
      this.poise = this.type.poise;
      if (this.type.braces) this.braceT = G.time + this.type.braces;
      if ((this.state !== 'parried' && this.state !== 'stagger') || a.crit) {
        this.stagDur = wasOpen && !a.crit ? this.stagDur : 0.5;
        this.set('stagger');
        this.open = false;
      }
      this.clip = null;
      this.play(CL.hit, 0.05);
      this.trailOn = false;
      this.yoff = 0;
    }
    return 'hit';
  }
  // A glass blade with nothing left in it breaks (the rules of glass, docs/story.md, 15 Dec 2026): as its man dies for good it
  // breaks in his hand, the pieces thrown away from whoever struck him, to lie where they fall until resetWorld. A small white
  // flash and the recorded break. The man himself bleeds and falls like anyone (the whole-body shatter tried in the opening is gone).
  breakBlade(from) {
    const bl = this.rig.blade;
    if (!bl || !bl.length || !bl[0].visible) return;
    this.root.updateMatrixWorld(true);
    const a = this.rig.wBase.getWorldPosition(new T.Vector3()),
      b = this.rig.wTip.getWorldPosition(new T.Vector3()),
      dir = b.clone().sub(a),
      len = dir.length() * 0.92;
    for (const m of bl) m.visible = false;
    const f = from || G.player,
      ox = this.pos.x - f.pos.x,
      oz = this.pos.z - f.pos.z,
      ol = Math.hypot(ox, oz) || 1,
      kick = new T.Vector3((ox / ol) * 1.4, 0.4, (oz / ol) * 1.4),
      mid = a.clone().addScaledVector(dir, 0.5);
    breakGlass(a, dir, len, { n: 7, scale: 0.9 * (this.scale || 1), kick });
    FX.sparks.emit(mid, 16, 1.4, 0xffffff, 0.18, { grav: 0, boost: 2.6 });
    FX.sparks.emit(mid, 12, 3.2, 0x9ff0e0, 0.6, { up: 1 });
    SFX.shatter();
  }
  pickMove(d) {
    const ms = this.type.moves;
    if (ms.length === 1) return ms[0];
    const far = ms.filter((m) => m.minD && d >= m.minD);
    if (far.length && (far[0].run || Math.random() < 0.75)) return far[0]; // (given the room he charges: a cut from there falls on nothing)
    const near = ms.filter((m) => !m.minD && !m.follow);
    return near[(Math.random() * near.length) | 0];
  }
  // A charge: his sword up over his shoulder as he runs at his man, laid over the run (`run`, startMove).
  runLayer(c) {
    const on = this.state === 'charge' || (this.state === 'wind' && this.mv.ran);
    this.runK = damp(this.runK || 0, on ? 1 : 0, on ? 11 : 16, clamp(G.time - (this.runAt ?? G.time), 0, 0.05));
    this.runAt = G.time;
    if (this.runK < 0.01) return c;
    const o = this._run || (this._run = new Float32Array(PL)),
      k = this.runK;
    o.set(c);
    for (const n of ['shL', 'elL', 'haL', 'shR', 'elR', 'haR'])
      for (let i = JI[n] * 3; i < JI[n] * 3 + 3; i++) o[i] = lerp(o[i], PZ.hw[i], k);
    o[JI.spine * 3] += 0.14 * k;
    o[JI.neck * 3] -= 0.1 * k;
    return o;
  }
  startMove(m, blend) {
    // `run` (metres a second): a charge. He runs at his man with his sword up and cuts as he comes within `near` of him (`cut`, a move of its own).
    if (m.run) {
      this.mv = m;
      this.set('charge');
      this.stop(0.14);
      if (!this.layer) this.layer = this.runLayer;
      SFX.tele();
      this.flashCol = WHITE;
      this.flash = 0.7;
      G.emit('charge', { enemy: this });
      return;
    }
    this.mv = m;
    this.set('wind');
    this.hitDone = false;
    this.thrown = false;
    this.slam = false;
    this.play(m.clip, blend || 0.14);
    if (!this.type.silent) SFX.tele();
    this.flashCol = m.throw ? RED : WHITE;
    if (m.throw) {
      this.flash = 1;
      this.root.updateMatrixWorld(true);
      FX.sparks.emit(this.rig.wTip.getWorldPosition(tmpB), 14, 2.6, 0xff4a30, 0.45, { grav: 0, boost: 2.2 });
    } // a javelin about to come: he flashes red and the point glints
    if (m.rush) {
      this.flash = 0.8;
      FX.sparks.emit(
        tmpB
          .copy(this.pos)
          .addScaledVector(this.fwd(tmpA), 0.5)
          .setY(this.pos.y + 1.2 * this.scale),
        18,
        3,
        0xff6a3c,
        0.5,
        { grav: 0, boost: 2 },
      );
      G.emit('rush', { enemy: this });
    } // a rush is its own warning: red, off the shield
    else
      FX.sparks.emit(this.rig.wTip.getWorldPosition(tmpB), 8, 2, this.type.tele || this.type.look.eye, 0.4, {
        grav: 0,
        boost: 2,
      });
  }
  update(dt) {
    this.passing();
    this.st += dt;
    const t = this.type,
      mk = this.marked(),
      P_ = mk || G.player,
      m = this.mv;
    if (this.clip === CL.ward && this.ct >= CL.ward.dur && (this.state === 'circle' || this.state === 'chase'))
      this.stop(0.15); // (the ward's flick played out: back to his feet)
    const dx = P_.pos.x - this.pos.x,
      dz = P_.pos.z - this.pos.z,
      d = Math.hypot(dx, dz) || 0.001,
      ang = Math.atan2(dx, dz),
      f = this.fwd(tmpA);
    const brake = (k) => this.vel.multiplyScalar(Math.exp(-k * dt));
    let eye = 1;
    if (t.hurt && this.state !== 'down' && Math.random() < dt * 2.2)
      drip(tmpB.set(this.pos.x + rnd(-0.12, 0.12), this.pos.y + 1.1 * this.scale, this.pos.z + rnd(-0.12, 0.12)));
    const speed = t.speed + (this.phase2 ? 0.8 : 0);
    if (this.litK || this.wasLit) {
      // a blade with many lives in it is lit, and beats slowly; it dims when he carries fewer (spend)
      this.wasLit = this.litK > 0;
      this.bladeBase
        .copy(this.bladeCol)
        .multiplyScalar(1 + this.litK * (1.1 + 0.45 * Math.sin(G.time * 2.6 + this.dir)));
      if (!this._wet) this.rig.bladeMat.color.copy(this.bladeBase);
    }
    if (this.whirl && !this.keepWhirl && (this.dead || G.freezeAI || this.hold)) {
      this.whirl.visible = this.hank.held = false;
      if (this.dead) this.hank.visible = false;
    } /* (a loop left up over a man frozen in his wind; the hank back on a dead man whose cord lies by him) */
    if (
      (G.freezeAI || this.hold || this.haul) &&
      ['chase', 'circle', 'wind', 'strike', 'recover', 'charge'].includes(this.state)
    ) // hold: a stage script keeps this one out of the fight for now (haul: so does a script walking him, as hold does, but he is still in the fight for everything else: the lock, the bot)
    {
      brake(8);
      this.trailOn = false;
      this.setLoco(4, dt);
      // stepRound: a script turning him on the spot sets it, so his feet step round with him (as the player's and an Ally's; owner, 10 Dec 2026)
      this.stepK = damp(this.stepK || 0, this.stepRound ? 1 : 0, this.stepRound ? 10 : 6, dt);
      if (this.stepK > 0.02) {
        this.speedN = Math.max(this.speedN, 0.13 * this.stepK);
        this.phase += dt * 9.5 * this.stepK;
      }
      return;
    }
    if (this.post && (this.state === 'chase' || this.state === 'circle')) {
      // post: a stage script stands him in a gap ({ z, x0, x1 }). He keeps himself between it and the captain and swings when the captain comes in reach, but does not follow him.
      const o = this.post,
        tx = clamp(P_.pos.x, o.x0, o.x1) - this.pos.x,
        tz = o.z - this.pos.z,
        l = Math.hypot(tx, tz) || 0.001,
        sp = Math.min(speed * 1.9, l * 5);
      this.turnTo(ang, 7, dt);
      this.vel.x = damp(this.vel.x, (tx / l) * sp, 8, dt);
      this.vel.z = damp(this.vel.z, (tz / l) * sp, 8, dt);
      this.cd -= dt;
      if (this.cd <= 0 && d < 3.3 * this.scale && !P_.dead && attackers() < G.maxAtk) this.startMove(this.pickMove(d));
      this.setLoco(4, dt);
      return;
    }
    if ((this.state === 'chase' || this.state === 'circle') && G.time > (this.shareT || 0)) {
      this.shareT = G.time + rnd(1.6, 3);
      this.share();
    }
    if (this.whirl) {
      // (up from when he begins until it has left his hand; what is left of the cord is in his other hand until he is done with it)
      const at = m.snare ? this.state : '',
        on = at === 'wind' || (at === 'strike' && !this.thrown);
      if (on && !this.whirl.visible) this.whirl.begin(m.wind + 0.05);
      this.whirl.visible = on;
      this.hank.visible = !this.dead;
      this.hank.held = on || at === 'strike' || at === 'recover' || this.state === 'tow';
      if (on && this.whirl.spin(dt)) SFX.swing(0.42);
    }
    if (t.ranged && !this.dead)
      this.rig.wTip.parent.visible = !(this.thrown && (this.state === 'strike' || this.state === 'recover')); // the javelin leaves his hand; he draws another from his back
    // A puppet (a soldier of the line standing in for a foe in a drill: Corin's lessons) moves and strikes only as the stage
    // script says: he stands facing whoever he is set on ('stand'), or gives ground as that one comes at him ('back', staying
    // within about 7 m of `home`), and swings or throws when the script starts a move (startMove). His moves run as anyone's.
    if (this.puppet && (this.state === 'chase' || this.state === 'circle')) {
      this.turnTo(ang, 7, dt);
      if (!this.home) this.home = [this.pos.x, this.pos.z];
      if (this.puppet === 'back' && d < 8) {
        const ox = this.pos.x - this.home[0],
          oz = this.pos.z - this.home[1],
          out = Math.hypot(ox, oz),
          sp = speed * 0.8 * clamp((8 - d) / 2, 0, 1);
        let vx = -dx / d,
          vz = -dz / d;
        if (out > 7) {
          vx -= (ox / out) * (out - 7);
          vz -= (oz / out) * (out - 7);
        }
        const l = Math.hypot(vx, vz) || 1; // (away from him, but held inside his ring)
        this.vel.x = damp(this.vel.x, (vx / l) * sp, 6, dt);
        this.vel.z = damp(this.vel.z, (vz / l) * sp, 6, dt);
      } else {
        const hx = this.home[0] - this.pos.x,
          hz = this.home[1] - this.pos.z,
          hl = Math.hypot(hx, hz); // 'stand': back to his mark (each throw carries him a step toward whoever he throws at: over a long lesson he ended up beside them)
        if (hl > 0.25) {
          const sp = Math.min(1.8, hl * 3);
          this.vel.x = damp(this.vel.x, (hx / hl) * sp, 6, dt);
          this.vel.z = damp(this.vel.z, (hz / hl) * sp, 6, dt);
        } else brake(8);
      }
      this.setLoco(4, dt);
      return;
    }
    switch (
      t.ranged && (this.state === 'chase' || this.state === 'circle') && G.time > (this.standT || 0)
        ? 'skirmish'
        : this.state
    ) {
      // A thrower (`ranged`) keeps his distance: he closes to throwing range, drifts sideways in it, gives ground when
      // the target comes in, and throws when his wait runs out (no more than two javelins in the air's wind-up at once).
      // Given ground too long, or caught close, he stands and fights for a few seconds (`standT`) with the plain moves.
      case 'skirmish': {
        const r = t.ranged,
          nx = dx / d,
          nz = dz / d;
        this.thrown = false;
        if (d > r.max) {
          const via = route(this.pos, P_.pos);
          this.turnTo(
            steer(this.pos, this.radius, via ? Math.atan2(via[0] - this.pos.x, via[1] - this.pos.z) : ang, d, this),
            6,
            dt,
          );
          this.vel.x = damp(this.vel.x, f.x * speed, 6, dt);
          this.vel.z = damp(this.vel.z, f.z * speed, 6, dt);
        } else {
          this.turnTo(ang, 7, dt);
          let rad;
          if (d < r.min) {
            rad = -speed * 0.75;
            this.backT = (this.backT || 0) + dt;
          } else {
            rad = clamp((d - (r.min + r.max) / 2) * 0.5, -1, 1.5);
            this.backT = Math.max(0, (this.backT || 0) - dt * 0.6);
          }
          const tan = this.dir * 1.5;
          this.vel.x = damp(this.vel.x, nx * rad + nz * tan, 6, dt);
          this.vel.z = damp(this.vel.z, nz * rad - nx * tan, 6, dt);
          if (Math.random() < dt * 0.3) this.dir *= -1;
        }
        if (this.backT > 2.2 || d < 2.8) {
          this.standT = G.time + rnd(3.5, 5);
          this.backT = 0;
          this.set('circle');
          this.cd = Math.min(this.cd, 0.6);
          break;
        }
        this.cd -= dt;
        if (
          this.cd <= 0 &&
          d >= r.min - 1.5 &&
          d <= r.max + 2 &&
          !P_.dead &&
          throwing() < 2 &&
          (!t.snare ||
            (!P_.snared &&
              !P_.out &&
              (P_ !== G.player || P_.controlEnabled) &&
              G.snares.length < (G.snareMax ?? 2) &&
              clearWay(this, P_)))
        ) {
          /* (a tallyman throws only at someone free, with nothing standing between, and no more than two are held at once: G.snareMax) */ this.thrown = false;
          this.startMove(t.moves.find((x) => x.throw));
        }
        break;
      }
      case 'spawn':
        if (this.vault) {
          // over a wall: a crouch on its top, a jump down into the yard, a landing in a puff of dust
          const v = this.vault,
            u = this.st;
          this.face =
            this.standFace != null
              ? this.standFace
              : Math.atan2(G.player.pos.x - this.pos.x, G.player.pos.z - this.pos.z); // (standFace: a script turns him away)
          if (v.stand && this.hold) {
            this.st = 0;
            this.yoff = v.h;
            this.vel.set(0, 0, 0);
            this.setLoco(4, dt);
            break;
          } // standing up there, looking down at him
          if (!v.p) {
            v.p = 1;
            this.play(C(0.3, [0.3, PZ.kneel]), 0.2);
          }
          if (u < 0.6) {
            this.yoff = v.h;
            break;
          }
          const k = Math.min(1, (u - 0.6) / v.dur);
          if (v.p === 1) {
            v.p = 2;
            this.play(C(0.3, [0.3, PZ.guard]), 0.15);
          }
          this.pos.x = lerp(v.from[0], v.to[0], k);
          this.pos.z = lerp(v.from[1], v.to[1], k);
          this.yoff = v.h * (1 - k * k) + Math.sin(PI * k) * v.arc;
          if (k >= 1 && v.p === 2) {
            v.p = 3;
            this.yoff = 0;
            poof(this.pos, this.scale * 0.5);
            G.shake = Math.max(G.shake, 0.12);
            this.play(C(0.35, [0.12, PZ.kneel], [0.35, PZ.guard]), 0.05);
          }
          if (v.p === 3 && u > 0.95 + v.dur) {
            this.unbound = false;
            this.vault = null;
            this.stop(0.2);
            this.set('chase');
          } // (release the landing clip, or it holds and he slides in it)
          break;
        }
        // getting up out of the sand: it bursts up round him as he starts, streams off him as he rises, and puffs again as he steps clear
        if (!this.poofed) {
          this.poofed = true;
          poof(this.pos, this.scale);
        }
        this.yoff = lerp(-1.9 * this.scale, 0, sstep(Math.min(1, this.st / 0.9)));
        if (Math.random() < 0.8) FX.dust.emit(this.pos, 2, 1.5, FX.sand[0], 0.5, { flat: 1, spread: 0.45, grav: -1 });
        if (Math.random() < 0.35)
          FX.grit.emit(
            tmpR.set(this.pos.x, this.pos.y + 0.3 + this.yoff * 0.3 + 1.2 * this.scale, this.pos.z),
            2,
            0.6,
            0x8a6f4a,
            0.9,
            { spread: 0.3, up: 0.4 },
          ); // sand running off his shoulders
        if (this.st >= 0.9) {
          this.yoff = 0;
          poof(this.pos, this.scale * 0.45);
          this.set('chase');
        }
        break;
      case 'chase': {
        const via = route(this.pos, P_.pos); // round by the gate, if a wall stands between
        this.turnTo(
          steer(this.pos, this.radius, via ? Math.atan2(via[0] - this.pos.x, via[1] - this.pos.z) : ang, d, this),
          6,
          dt,
        );
        this.vel.x = damp(this.vel.x, f.x * speed, 6, dt);
        this.vel.z = damp(this.vel.z, f.z * speed, 6, dt);
        if (d < 3.6 * this.scale && !via) this.set('circle');
        break;
      }
      case 'circle': {
        this.turnTo(ang, 7, dt);
        const want = 2.7 + this.radius - (t.close || 0),
          rad = clamp((d - want) * 2.2, -1.6, speed),
          tan = this.dir * 1.35,
          nx = dx / d,
          nz = dz / d;
        this.vel.x = damp(this.vel.x, nx * rad + nz * tan, 6, dt);
        this.vel.z = damp(this.vel.z, nz * rad - nx * tan, 6, dt);
        if (Math.random() < dt * 0.25) this.dir *= -1;
        if (d > 6.5 && !t.boss) this.set('chase');
        this.cd -= dt;
        const reach = t.boss ? 12 : t.charges ? 8 : 4.4 * this.scale;
        if (this.cd <= 0 && d < reach && !P_.dead && (mk || attackers() < G.maxAtk)) this.startMove(this.pickMove(d));
        break;
      }
      case 'charge': {
        // a moment to raise his sword, and he comes; he turns a little after his man as he runs, not enough for one who steps well aside
        const off = Math.abs(wrap(ang - this.face));
        eye = 2.6;
        this.turnTo(ang, this.st < 0.4 ? 7 : 1.5, dt);
        if (this.st < 0.4) brake(7);
        else {
          this.vel.x = damp(this.vel.x, f.x * m.run, 7, dt);
          this.vel.z = damp(this.vel.z, f.z * m.run, 7, dt);
        }
        if (this.st > 0.4 && (d < m.near || off > 1.1 || this.st > 2.2)) this.startMove(m.cut, 0.1);
        break;
      }
      case 'wind': {
        this.turnTo(ang, this.st < m.wind * 0.72 ? 6 : 0.8, dt);
        eye = 2.6;
        let sp = 0.7;
        if (m.leap) {
          const u = (this.st - (m.wind - 0.2)) / 0.42;
          if (u > 0) {
            this.yoff = Math.sin(PI * clamp(u, 0, 1)) * 1.5;
            sp = m.lunge;
          }
        }
        if (m.ran) sp = m.ran; // (he comes in at a run)
        this.vel.x = damp(this.vel.x, f.x * sp, 8, dt);
        this.vel.z = damp(this.vel.z, f.z * sp, 8, dt);
        if (this.st >= m.wind) {
          this.set('strike');
          SFX.swing(t.heavy ? 0.45 : 0.8);
        }
        break;
      }
      case 'strike': {
        const sp = this.st < 0.15 ? m.lunge : 0;
        this.vel.x = damp(this.vel.x, f.x * sp, 25, dt);
        this.vel.z = damp(this.vel.z, f.z * sp, 25, dt);
        this.trailOn = this.st < 0.2 && !m.throw;
        eye = 2.6;
        if (m.leap) this.yoff = Math.sin(PI * clamp((0.2 + this.st) / 0.42, 0, 1)) * 1.5;
        if (m.throw) {
          if (!this.hitDone && this.st > 0.05) {
            this.hitDone = true;
            this.thrown = true;
            this.trailOn = false;
            if (!P_.dead) {
              if (m.snare) castLine(this, P_);
              else throwJavelin(this, P_, t.ranged.dmg, this.jSp);
            }
          }
        } // (jSp: a softer throw, in a drill)
        else if (
          !this.hitDone &&
          this.st > 0.04 &&
          this.st < 0.17 &&
          d < m.range &&
          Math.abs(wrap(ang - this.face)) < 0.95
        ) {
          this.hitDone = true;
          G.emit('struck', {
            enemy: this,
            result: P_.receive(this, m.dmg * (this.dmgK == null ? 1 : this.dmgK), m.rush),
          });
        } // dmgK: a stage script can pull his blows (a lesson)
        if (m.slam && !this.slam && this.st > 0.1) {
          this.slam = true;
          const c = tmpB.copy(this.pos).addScaledVector(f, 1.6 * this.scale);
          shock(c, m.slam, t.boss ? 0xc79bff : 0xe6d6b4);
          /* (audit 13) a slam's ring is dust, not gold: gold is the hero's alone */ SFX.boom();
          G.shake = Math.max(G.shake, 0.3);
          if (!this.hitDone && P_.pos.distanceTo(c) < m.slam + 0.3) {
            this.hitDone = true;
            P_.receive(this, m.dmg * 0.7);
          }
        }
        if (this.st >= 0.3 && this.state === 'strike') {
          this.trailOn = false;
          this.yoff = 0;
          if (m.chain && Math.random() < m.chain + (this.phase2 ? 0.2 : 0) && !P_.dead)
            this.startMove(t.moves[m.then], 0.1);
          else this.set('recover');
        }
        break;
      }
      case 'tow': {
        brake(8);
        const s = this.tow;
        if (s) this.turnTo(this.angleTo(s.victim), 8, dt);
        eye = 1.8;
        break;
      } // holding someone on his line (actors/snare.js lets go of it when he is struck, falls or is thrown off balance)
      case 'recover':
        brake(8);
        if (this.st >= m.rec) {
          this.set('circle');
          this.stop(0.2);
          this.cd = m.throw ? rnd(2.4, 4.2) : rnd(0.9, 2.3) * (this.phase2 ? 0.45 : t.boss ? 0.7 : 1) * (t.press || 1);
        }
        break; // press: a foe who gives less time between attacks
      case 'stagger':
        brake(6);
        if (this.st >= this.stagDur) {
          this.open = false;
          this.set('circle');
          this.stop(0.2);
          this.cd = rnd(0.5, 1.4) * (t.drives || 1); // (drives: how much of the usual wait he takes, back on his feet)
        }
        break;
      case 'parried':
        brake(8);
        if (Math.random() < 0.3)
          FX.sparks.emit(tmpB.copy(this.pos).setY(this.pos.y + 2 * this.scale), 1, 0.8, 0xfff0b0, 0.4, { grav: -1 });
        if (this.st >= (t.boss ? 1.5 : 1.9)) {
          this.open = false;
          this.set('circle');
          this.stop(0.25);
          this.cd = rnd(0.6, 1.4);
        }
        break;
      case 'air':
        this.yv -= 20 * dt;
        this.yoff += this.yv * dt;
        this.vel.multiplyScalar(Math.exp(-1 * dt));
        if (this.yoff <= 0 && this.yv < 0) {
          this.yoff = 0;
          this.set('down');
          this.play(CL.down, 0.06);
          FX.dust.emit(this.pos, 8, 2, 0xb8a37c, 0.4, { flat: 1, grav: -1 });
          G.shake = Math.max(G.shake, 0.15);
        }
        break;
      case 'down':
        brake(8);
        if (this.st >= 1.0) {
          this.set('getup');
          this.stop(0.4);
        }
        break;
      case 'getup':
        brake(8);
        if (this.st >= 0.4) {
          this.set('circle');
          this.cd = rnd(0.4, 1.2);
        }
        break;
      case 'flee': {
        if (this.under) {
          brake(8);
          this.yoff -= dt * 2.6;
          if (Math.random() < 0.6) FX.dust.emit(this.pos, 2, 1.4, FX.sand[0], 0.45, { flat: 1, spread: 0.4, grav: -1 });
          if (this.yoff < -2.1 * this.scale || this.st > 1.6) this.gone = true;
          break;
        } // (back under the sand he was coming out of)
        // (Owner, 16 Dec 2026: at the caravan's bend some ran into a rock or the bank and ran on the spot there until they went.)
        // Every half second his ground made is measured: one who has made almost none is stuck. In open country he goes under
        // the sand there and then; elsewhere he turns a quarter off the way he was running and tries that.
        const open = G.level.ground;
        if (this.sinkAt == null) {
          const fp = this.fleeP || (this.fleeP = [this.pos.x, this.pos.z, this.st]);
          if (this.st - fp[2] >= 0.5) {
            const made = Math.hypot(this.pos.x - fp[0], this.pos.z - fp[1]),
              stuck = this.st > 0.7 && made < 0.9;
            fp[0] = this.pos.x;
            fp[1] = this.pos.z;
            fp[2] = this.st;
            if (stuck && !open) this.fleeOff = (this.fleeOff || 0) + ((this.dir || 1) * PI) / 2;
            if (stuck && open) this.sinkAt = this.st;
          }
          if (this.sinkAt == null && open && this.st > 3.3) this.sinkAt = this.st; // in open country they go back under the sand they came out of, instead of vanishing on the run
        }
        if (this.sinkAt == null) {
          this.turnTo(steer(this.pos, this.radius, Math.atan2(-dx, -dz) + (this.fleeOff || 0), 6, this), 8, dt);
          this.vel.x = damp(this.vel.x, f.x * 5.5, 6, dt);
          this.vel.z = damp(this.vel.z, f.z * 5.5, 6, dt);
        } else {
          if (!this.sank) {
            this.sank = true;
            poof(this.pos, this.scale * 0.8);
          }
          this.yoff -= dt * 3.2;
          brake(6);
        }
        if (this.st > (this.sinkAt != null ? this.sinkAt + 0.7 : 4)) this.gone = true;
        break;
      }
      case 'felled':
        brake(5);
        eye = 0;
        this.yoff = 0; // lying as the dead lie; then the light comes back into his eyes, and he gets up
        // (stay: a stage keeps him lying there that long, e.g. until a cutscene gets him up)
        // (upClip: a stage gets him up another way, e.g. CL.spring, a spring back up off his hands, with upHop metres of lift in the middle of it)
        if (this.st >= (this.stay || t.again)) {
          this.set('rising');
          this.play(this.upClip || UP, this.upClip ? 0.06 : 0.35);
          poof(this.pos, this.scale * 0.55);
          G.emit('rising', { enemy: this });
          if (!G.cinematic && !this.upClip) SFX.rumble(clamp(1.25 - this.pos.distanceTo(G.player.pos) / 24, 0.45, 1));
        }
        break; // (a low rumble as he gets up in a fight, softer further off: owner, 20 Dec 2026. A scene that gets him up makes its own)
      case 'rising': {
        brake(8);
        eye = Math.min(3, this.st * 3.5);
        const up = this.upClip || UP;
        if (this.upHop) this.yoff = this.upHop * Math.sin(PI * clamp((this.st - 0.15) / 0.36, 0, 1));
        if (this.st >= up.dur) {
          this.dead = false;
          this.downed = false;
          this.risen = true;
          this.yoff = 0;
          this.upClip = null;
          this.upHop = 0;
          this.hp = this.maxHp * RISE[Math.min(this.rises++, RISE.length - 1)];
          this.poise = t.poise;
          this.set('circle');
          this.stop(0.2);
          this.cd = rnd(0.2, 0.7);
        }
        break;
      }
      case 'dead':
        brake(5);
        eye = Math.max(0, 1 - this.st);
        if (this.yoff > 0 || this.yv > 0) {
          this.yv -= 20 * dt;
          this.yoff = Math.max(0, this.yoff + this.yv * dt);
        } else if (this.st > 1.0 && !this.keep) {
          this.yoff -= dt * 0.9;
          if (Math.random() < 0.6)
            FX.sparks.emit(tmpB.copy(this.pos).setY(this.pos.y + 0.2), 1, 1, t.look.eye, 0.7, {
              spread: 0.5,
              grav: -2.5,
            });
        }
        if (this.st > 2.3 && !this.keep) this.gone = true;
        break; // (keep: a script wants the body left lying where it fell)
    }
    if (this.open) eye = 0.3 + 0.3 * Math.sin(G.time * 20);
    this.rig.eye.color.copy(this.eyeBase).multiplyScalar(Math.min(3, eye * 1.6) * (this.eyeK == null ? 1 : this.eyeK)); // eyeK: a stage script can put the light in his eyes out, or stoke it
    this.setLoco(4, dt);
  }
}
