import * as T from 'three';
import { G } from '../core/game.js';
import { SFX } from '../core/audio.js';
import { PI, clamp, damp, lerp, sstep, wrap } from '../core/util.js';
import { blood } from '../gfx/fx.js';
import { OBSTACLES } from '../world/level.js';
import { C, CL, PZ } from './anim.js';
import { JI, NJ } from './rig.js';

// Going quietly (owner, 1 Jan 2027: the black tents, "almost like assassins creed"). While a stage has `G.sneak` set the hero goes low and
// slowly (Player, `low`), his shield on his back; whoever he comes up behind without being seen he can take with one press of Strike, and
// without a sound. No new button. Nobody he could be seen by is an enemy yet: they are Extras, which the stage swaps for enemies when it
// is over (`seen`, or the silence broken some other way).
//
//   const S = G.sneak = sneaking([{ c, sees, asleep, seat }, ...], { down(mark) {}, screens: [[x, z, r], ...] });
//
//   c        the Extra           sees     how far he sees (m), in front of him; 0: he looks at nothing
//   asleep   he is, and only wakes if somebody dawdles beside him
//   seat     he sits on the ground (another pair of clips)
//   does     not a man to be silenced but something to do there (`word`, its prompt), once `when()` says so: the boy's rope
//   screens  what hides the hero besides the obstacles of the place (a rack, a rail)
//
// `S.at` is who he could take now, `S.wary` whoever is nearest to seeing him (how near: his `sus`, 0 to 1), `S.seen` who has, which ends it.
// Any chapter can use it; only the black tents do. `resetWorld` clears it.
const REACH = 1.9, // (from how far he can take somebody: a step and an arm)
  WIDE = Math.cos(1.05), // (how far to either side a man sees)
  NEAR = 0.32, // (how long it takes him to be sure, close to; and how much longer for each metre)
  FAR = 0.13,
  WAKES = 3.4; // (how long one may stand by a sleeper)
export const TAKE = 0.52, // (how far behind him one stands: the clips are keyed to it)
  HOME = 0.34; // (when the blade goes in)

const v1 = new T.Vector3(),
  v2 = new T.Vector3();
// (made when it is first asked for: the pose is the halls')
const low = () => (CL.hushedLow ||= C(1.2, [0.16, PZ.hl2, 'o'], [0.58, PZ.hl2], [0.95, PZ.hl3], [1.2, PZ.back, 'i']));

const CROUCH = [
  ['hips', 0.1],
  ['spine', 0.34],
  ['chest', 0.1],
  ['neck', -0.34],
  ['thL', -0.42],
  ['knL', 0.78],
  ['anL', -0.1],
  ['thR', -0.42],
  ['knR', 0.78],
  ['anR', -0.1],
  ['shL', -0.5, 0, -0.06],
  ['elL', -0.35],
  ['shR', 0.45, 0, -0.1],
  ['elR', -0.3],
  ['haR', -0.35],
];
// Bent over on bent knees, his blade held down and back: laid over whatever his legs are doing, `k` of it.
export const crouch = (o, k) => {
  for (const [n, x, y = 0, z = 0] of CROUCH) {
    o[JI[n] * 3] += x * k;
    o[JI[n] * 3 + 1] += y * k;
    o[JI[n] * 3 + 2] += z * k;
  }
  o[NJ * 3 + 1] -= 0.19 * k;
  return o;
};
// His shield on his back, or on his arm again.
export function sling(rig, on) {
  const s = rig.J.shield;
  if (!!rig.slung === !!on) return;
  if (on) {
    const g = new T.Group();
    g.position.set(0.02, 0.02, -0.27);
    g.rotation.set(0.12, PI, 0.35);
    rig.breast.add(g);
    rig.slung = { g, at: s.position.clone(), from: s.parent };
    g.add(s);
    s.position.set(0, 0, 0);
  } else {
    const { g, at, from } = rig.slung;
    from.add(s);
    s.position.copy(at);
    g.removeFromParent();
    rig.slung = null;
  }
  for (const k of [rig.grip, rig.strap]) k?.scale.setScalar(on ? 0.001 : 1);
}

// `who` takes `c` from behind: both are in it from now until it is over. Call what this returns every frame with the time since the last;
// it says whether it goes on.
export function takeDown(who, c, seat) {
  const from = who.pos.clone(),
    f0 = who.face,
    fx = Math.sin(c.face),
    fz = Math.cos(c.face),
    x0 = c.pos.x,
    z0 = c.pos.z;
  let t = 0,
    struck = false,
    laid = false;
  for (const k of ['to', 'watch', 'faceTo', 'work', 'live', 'idle']) c[k] = null;
  c.vel.set(0, 0, 0);
  c.lookY = c.lookP = 0;
  c.unbound = true;
  c.dead = true; // (out of everybody's way, and seen by nobody)
  c.hushed = true;
  c.play(seat ? low() : CL.hushed, 0.1);
  who.play(seat ? CL.hushLow : CL.hush, 0.1);
  SFX.roll();
  return (dt) => {
    t += dt;
    const k = sstep(clamp(t / 0.15, 0, 1)),
      // (let down on his back he goes a little away from whoever has him, or his head would be under his feet)
      on = seat ? 0.55 * sstep(clamp((t - 0.55) / 0.6, 0, 1)) : 0;
    c.pos.x = x0 + fx * on;
    c.pos.z = z0 + fz * on;
    who.pos.x = lerp(from.x, x0 - fx * TAKE, k);
    who.pos.z = lerp(from.z, z0 - fz * TAKE, k);
    who.vel.set(0, 0, 0);
    who.face = wrap(f0 + wrap(c.face - f0) * k);
    who.pface = who.face;
    c.lids = t > 0.7 ? 1 : 0;
    if (!struck && t >= HOME) {
      struck = true;
      const near = who === G.player ? 1 : clamp(1 - who.dist(G.player) / 22, 0.12, 0.6);
      SFX.hush(near);
      if (c.root.visible)
        blood(v1.set(c.pos.x, c.pos.y + (seat ? 0.55 : 1.1) * c.scale, c.pos.z), v2.set(fx, 0, fz), 0.6, false, who);
    }
    if (!laid && t >= 1.12) {
      laid = true;
      SFX.lay(who === G.player ? 1 : clamp(1 - who.dist(G.player) / 16, 0, 0.5));
    }
    return t < CL.hush.dur;
  };
}

// Is there anything between two places that one cannot see over from behind?
const hidden = (a, b, screens) => {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    l = dx * dx + dz * dz || 1;
  const stops = (x, z, r) => {
    const t = ((x - a.x) * dx + (z - a.z) * dz) / l;
    return t > 0.02 && t < 0.98 && Math.hypot(a.x + dx * t - x, a.z + dz * t - z) < r;
  };
  for (const o of OBSTACLES) if (o.r >= 0.7 && !o.low && stops(o.x, o.z, o.r * 0.9)) return true;
  return screens.some((s) => stops(...s));
};

export function sneaking(marks, { down, screens = [] } = {}) {
  const S = {
    marks,
    at: null,
    wary: null,
    seen: null,
    busy: null,
    left: () => marks.filter((m) => !m.down && !m.does),
  };
  sling(G.player.rig, true); // (so set it behind a cut; it is back on his arm with `sling(rig, false)`, or the next reset)
  for (const m of marks) {
    m.sus = 0;
    m.sees ??= 7;
  }
  // whom he could take: the nearest he is behind and turned to
  S.reach = (P) => {
    let b = null,
      bd = REACH;
    for (const m of marks) {
      if (m.down) continue;
      const d = P.dist(m.c);
      if (d > bd || Math.abs(wrap(P.angleTo(m.c) - P.face)) > 1.5) continue;
      const off = Math.abs(wrap(m.c.angleTo(P) - m.c.face));
      if (!m.does && off < (m.asleep ? 1.0 : 1.5)) continue;
      if (m.when && !m.when()) continue;
      bd = d;
      b = m;
    }
    return b;
  };
  S.take = (P, m) => {
    m.down = true;
    m.sus = 0;
    if (m.does) {
      m.does();
      return false;
    }
    S.busy = takeDown(P, m.c, m.seat);
    down?.(m);
    return true;
  };
  S.update = (dt) => {
    const P = G.player;
    if (S.busy && !S.busy(dt)) S.busy = null;
    S.at = P.state === 'loco' && P.controlEnabled ? S.reach(P) : null;
    S.wary = null;
    if (S.seen) return;
    for (const m of marks) {
      if (m.down || m.does) continue;
      const c = m.c,
        l = P.dist(c),
        off = wrap(c.angleTo(P) - c.face);
      if (m.asleep) m.sus = clamp(m.sus + (l < 2.1 && !S.busy ? dt / WAKES : -dt * 0.4), 0, 1);
      else {
        const sees = l < m.sees && Math.cos(off) > WIDE && !hidden(c.pos, P.pos, screens);
        m.sus = clamp(m.sus + (sees ? dt / (NEAR + FAR * l) : -dt * 0.55), 0, 1);
        // (his head comes round to what he thinks he saw: the warning)
        const k = m.sus > 0.12 ? sstep(clamp((m.sus - 0.12) / 0.3, 0, 1)) : 0;
        c.lookY = damp(c.lookY, clamp(off, -0.9, 0.9) * k, 7, dt);
        if (m.nod != null) c.lookP = damp(c.lookP, m.nod * (1 - k), 5, dt);
      }
      if (m.sus > 0.06 && (!S.wary || m.sus > S.wary.sus)) S.wary = m;
      if (m.sus >= 1) {
        S.seen = m;
        return;
      }
    }
  };
  return S;
}
