import { G } from '../core/game.js';
import { clamp, damp, lerp, sstep, wrap } from '../core/util.js';
import { JI, PL } from './rig.js';

// What a body does while somebody speaks (Dec 2026; owner: "everyone is standing pretty still"). Laid over whatever pose he has, by
// `Char.apply`: whoever says the line that is up (`G.line`, set by the dialogue box) moves with his words, and in a scene the others turn
// their heads to him. Nobody's lips move (owner, 30 Dec 2026).
//
//   who speaks   the one in view whose `voice` is the label on the box, or his name, or his title over the health bar; with nobody of that
//                name, the hero, if it is one of HIS. A stage gives a `voice` to whoever has no name.
//   his words    each sentence is a beat: his weight goes to the other foot and his head comes over, and he nods on its first word of any
//                weight. A sentence of three words or more has a gesture of a free hand too, by what it says (`gestureOf`), not every one.
//   his hands    only a free one: not one with a sword or a shield in it, or up in a guard, or at a chore, or held by a clip. `arms`: 0
//                keeps them down for a scene, whatever is free.
//   speaks       true on a man beaten to his knees, who is `dead` as the fight has it: he moves too, and lifts his head to say it
//   still        true on somebody whom none of this is to touch (a scene has him exactly as he is to be)
const HIS = new Set(['YARD HAND', 'CORPORAL', 'CAPTAIN', 'STRANGER']);
const FAR = 11; // (metres: whoever stands farther off than that does not turn to look)

const J = (o, n, a) => o[JI[n] * 3 + a];
const add = (o, n, x, y = 0, z = 0) => {
  const i = JI[n] * 3;
  o[i] += x;
  o[i + 1] += y;
  o[i + 2] += z;
};
const to = (o, n, v, k) => {
  const i = JI[n] * 3;
  for (let a = 0; a < 3; a++) o[i + a] = lerp(o[i + a], v[a] || 0, k);
};

// Where a gesture has his right arm (the left is the same turned over): upper arm, elbow, hand. `beat`: how far the forearm goes down on
// a word he leans on.
const GESTURE = {
  // the open hand held out, palm up: here it is; well?
  offer: { sh: [-0.42, -0.34, -0.1], el: [-1.12], ha: [0.08, -1.2, 0], beat: 0.16 },
  // the forearm up and the hand on edge: he counts it out
  tell: { sh: [-0.34, -0.3, -0.13], el: [-1.38], ha: [0.05, -0.3, 0], beat: 0.34 },
  // out to the side and away: over there, all that
  away: { sh: [-0.62, -0.62, -0.34], el: [-0.62], ha: [-0.05, -0.5, 0], beat: 0.1 },
  // to his own chest
  self: { sh: [-0.18, 1, -0.3], el: [-2.02], ha: [0.3, 0.1, 0], beat: 0.06 },
  // both of them open and low
  both: { sh: [-0.3, -0.42, -0.14], el: [-1.02], ha: [0.08, -1.15, 0], beat: 0.12, two: true },
};
const gestureOf = (s, i) => {
  const t = s.toLowerCase();
  if (/\b(there|north|east|out|away|gate|road|door|riverbed|ridge|dunes)\b/.test(t)) return 'away';
  if (/\?$/.test(t)) return i % 2 ? 'both' : 'offer';
  if (/^(i|i'm|i've|i'll|my|me)\b/.test(t) && !/!$/.test(t)) return 'self';
  if (/\b(nobody|never|none|nothing|anyone)\b/.test(t)) return 'both';
  return i % 2 ? 'offer' : 'tell';
};

// A line as he says it: its sentences, each from when to when (seconds from the line's start), where in it he nods, and its gesture.
const EACH = 0.055, // (seconds a letter: the box gives a line 50 ms a letter and a second and a half over)
  REST = 0.22; // (between two sentences)
function plan(line) {
  const parts = line.text.match(/[^.!?—]+[.!?—"']*/g) || [line.text],
    out = [];
  let t = /^(\.\.\.|…)/.test(line.text) ? 0.5 : 0.12, // (one that begins with a pause)
    last = -9;
  parts.forEach((raw) => {
    const s = raw.trim(),
      words = s.split(/\s+/).filter((w) => /\w/.test(w));
    if (!words.length) return;
    const from = t,
      long = Math.max(
        0,
        words.findIndex((w) => w.replace(/\W/g, '').length > 3),
      ),
      at = (n) => from + EACH * words.slice(0, n).join(' ').length;
    t += EACH * s.length;
    // (a second nod in a long one, on a word toward its end)
    const nods = [at(long) + 0.08];
    if (words.length > 7) nods.push(at(words.length - 2));
    // (his hand comes down between two of them: a gesture for every sentence is a windmill)
    const has = words.length > 2 && from - last > 1.7;
    if (has) last = from;
    out.push({
      from,
      to: t,
      nods,
      loud: /!/.test(s) ? 1.35 : 1,
      asks: /\?/.test(s),
      does: has ? gestureOf(s, out.length + line.text.length) : null,
    });
    t += REST;
  });
  return out;
}

const called = (c) => (c.voice || c.title || (c.type && c.type.name) || '').toUpperCase();
function speakerOf(who) {
  let by = null,
    bd = 1e9;
  const P = G.player;
  for (const list of [G.extras, G.allies || [], G.enemies, G.corin ? [G.corin] : []])
    for (const c of list) {
      if ((c.dead && !c.speaks) || !c.root.visible || called(c) !== who) continue;
      const d = (P ? c.dist(P) : 0) + (c.voice ? 0 : 100); // (somebody given the name comes before one of his kind)
      if (d < bd) {
        bd = d;
        by = c;
      }
    }
  return by || (HIS.has(who) ? P : null);
}
// The line that is up, with who says it and how; the last one for a moment after it has gone, so that nobody looks away between two.
let last = null;
function lineNow() {
  const l = G.line;
  if (l) {
    if (!l.by && G.clock - l.at < 0.6) l.by = speakerOf(l.who);
    l.plan ||= plan(l);
    l.seen = G.clock;
    last = l;
    return l;
  }
  if (last && (G.clock - last.seen > 0.9 || G.clock < last.seen)) last = null;
  return last;
}
// (a place is built anew: nobody has said anything there)
export const unsaid = () => {
  last = null;
};

const headY = (c) => c.rig.J.neck.matrixWorld.elements[13];
// how far a hand of his is free to talk with: 0 none, 1 all of it
const busyArms = (c) =>
  c.arms === 0 ||
  !!c.clip ||
  c.snared ||
  c.work ||
  c.plead > 0.05 ||
  c.point > 0.05 ||
  c.sneak > 0.2 ||
  G.beadOut ||
  c.guard > 0.25 ||
  c.blockW > 0.1 ||
  c.speedN > 0.45;
const handsOf = (c) => {
  if (busyArms(c)) return [0, 0];
  const { J, armed, wTip } = c.rig;
  return [armed.L && J.shield.visible ? 0 : 1, armed.R && wTip.parent.visible ? 0 : 1];
};
// Somebody stands within reach before him: a hand held out would go into the man.
const crowded = (c) => {
  for (const list of [[G.player], G.extras, G.allies || [], G.enemies])
    for (const e of list)
      if (e && e !== c && e.root.visible && c.dist(e) < 1.25 && Math.abs(wrap(c.angleTo(e) - c.face)) < 1.2)
        return true;
  return false;
};
const pulse = (t, at) => {
  const u = (t - at) / 0.46;
  return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * Math.pow(u, 0.7));
};

// `c`: who; `p`: his pose. Returns it, or another with this laid over it.
export function talkOver(c, p) {
  const l = lineNow();
  if (!l && !c.tk) return p;
  const mine = l && l.by === c;
  // (`noLayer`: a clip drawn exactly as it is keyed. His head alone moves in it, and only for words of his own)
  if ((c.dead && !c.speaks) || c.still || (c.noLayer && !mine) || !c.root.visible) {
    c.tk = null;
    return p;
  }
  const up = mine && l === G.line;
  if (!c.tk) {
    if (!mine && !(G.cinematic || G.talking)) return p;
    c.tk = {
      t: G.clock,
      k: 0,
      head: 0,
      tilt: 0,
      side: 0,
      way: 1,
      y: 0,
      x: 0,
      heed: 0,
      rise: 0,
      arm: 0,
      does: null,
      hand: 0,
      from: 0,
      o: new Float32Array(PL),
    };
  }
  const s = c.tk,
    dt = clamp(G.clock - s.t, 0, 0.1);
  s.t = G.clock;
  s.rise = damp(s.rise, c.speaks && c.clip && mine ? 1 : 0, 3.5, dt); // (on his knees: it stays up between two lines of his)
  s.k = damp(s.k, up ? 1 : 0, up ? 6 : 3, dt);

  // ---- the others look at him, each in his own time; not one whom a script has looking somewhere, or who is busy
  let y = 0,
    x = 0,
    want = 0;
  if (
    l &&
    l.by &&
    !mine &&
    (G.cinematic || G.talking) &&
    !c.clip &&
    !c.work &&
    !c.lookY &&
    !c.lookP &&
    c.speedN < 0.3
  ) {
    const by = l.by,
      d = c.dist(by),
      off = wrap(c.angleTo(by) - c.face),
      slow = 0.12 + 0.5 * ((c.seed * 7.3) % 1);
    if (d > 0.6 && d < FAR && Math.abs(off) < 1.7 && l.seen - l.at > slow) {
      want = 1;
      y = clamp(off, -0.95, 0.95) - (J(p, 'hips', 1) + J(p, 'spine', 1) + J(p, 'chest', 1) + J(p, 'neck', 1));
      x = clamp(Math.atan2(headY(c) - headY(by), d), -0.35, 0.45);
    }
  }
  s.heed = damp(s.heed, want, want ? 4 : 2.2, dt);
  if (want) {
    s.y = damp(s.y, y, s.heed < 0.1 ? 60 : 6, dt);
    s.x = damp(s.x, x, s.heed < 0.1 ? 60 : 6, dt);
  }

  // ---- his own words
  let nod = 0,
    does = null;
  if (up) {
    const t = G.clock - l.at,
      i = l.plan.findIndex((q) => t < q.to + REST),
      q = l.plan[i];
    if (q && t > q.from - 0.15) {
      for (const at of q.nods) nod = Math.max(nod, pulse(t, at) * q.loud);
      if (s.said !== q) {
        s.said = q;
        s.way = -s.way; // (his weight goes over, and his head with it)
        s.toTilt = (q.asks ? 0.085 : 0.045) * s.way;
      }
      if (q.does && t < q.to + 0.1) does = q.does;
    } else if (!q) s.toTilt = 0;
  } else s.said = null;
  s.nod = damp(s.nod || 0, nod, 16, dt);
  s.tilt = damp(s.tilt, up ? s.toTilt || 0 : 0, 3.2, dt);
  s.side = damp(s.side, up ? s.way : 0, 2.6, dt);

  const free = handsOf(c);
  if (does && s.does !== does && s.arm < 0.12 && !crowded(c)) {
    s.does = does;
    s.hand = free[1] && (!free[0] || (c.seed * 3.7) % 1 < 0.7) ? 1 : 0;
  }
  const g = s.does && GESTURE[s.does],
    go = does && s.does === does && free[s.hand];
  s.arm = clamp(s.arm + (go ? dt / 0.42 : -dt / 0.55), 0, 1);
  if (!s.arm) s.does = null;

  if (!l && s.k < 0.004 && s.heed < 0.004 && s.rise < 0.004 && !s.arm) {
    c.tk = null;
    return p;
  }
  const o = s.o;
  o.set(p);
  if (s.heed > 0.002) {
    // (his shoulders go with his head, but not when a scene has him at something: a blade held out at one man would swing to another)
    const k = sstep(s.heed),
      sh = c.layer ? 0 : 0.28;
    add(o, 'neck', s.x * 0.8 * k, s.y * (1 - sh) * k);
    if (sh) add(o, 'chest', s.x * 0.2 * k, s.y * sh * k);
  }
  const k = s.k,
    busy = c.clip ? 0.35 : 1; // (sitting, or on his knees: a clip has him, and as a rule somebody close by)
  add(o, 'neck', ((c.clip ? (c.speaks ? 0.06 : 0.1) : 0.17) * s.nod - 0.03) * k, 0.05 * s.side * k, s.tilt * k * 1.4);
  if (c.noLayer) return o;
  add(o, 'chest', 0.05 * s.nod * k * busy, 0.05 * s.side * k * busy);
  add(o, 'spine', (0.05 + 0.03 * s.nod) * k * busy, 0.04 * s.side * k * busy, -0.022 * s.side * k * busy);
  if (s.rise > 0.004) {
    // beaten to his knees: he lifts his head and has his eyes on whoever he speaks to. (Owner, 2 Jan 2027: "his chatter head movement is off". He
    // spoke at the ground, his head going down between two lines and up again; and on his feet it was still held up so, and thrown back.)
    add(o, 'neck', -0.78 * s.rise);
    add(o, 'chest', -0.14 * s.rise);
    add(o, 'spine', -0.2 * s.rise);
  }
  if (!c.clip && c.speedN < 0.15) {
    // his weight over one foot: his hips go that way and the other knee gives, both feet where they were
    const w = s.side * k,
      dx = 0.034 * w,
      a = Math.atan2(dx, 0.8);
    o[PL - 3] += dx;
    for (const [L, sd] of [
      ['L', 1],
      ['R', -1],
    ]) {
      const b = 0.09 * Math.max(0, -sd * w);
      add(o, 'th' + L, -b, 0, -a);
      add(o, 'kn' + L, 2 * b);
      add(o, 'an' + L, -b, 0, a);
    }
  }
  if (g && s.arm) {
    const e = sstep(s.arm);
    for (const h of g.two && free[0] && free[1] ? [1, 0] : [s.hand]) {
      const S = h ? 'R' : 'L',
        m = h ? 1 : -1,
        q = ([a, b = 0, d = 0]) => [a, b * m, d * m];
      to(o, 'sh' + S, q(g.sh), e);
      to(o, 'el' + S, q([g.el[0] + g.beat * s.nod]), e);
      to(o, 'ha' + S, q(g.ha), e);
      add(o, 'chest', 0, -0.07 * m * e);
    }
  }
  // a hand with a sword in it only comes up a little, its point kept low, and stirs on a word
  if (k > 0.01 && !free[1] && !busyArms(c)) {
    const e = k * (0.55 + 0.45 * s.nod);
    add(o, 'shR', -0.14 * e);
    add(o, 'elR', -0.34 * e);
    add(o, 'haR', 0.36 * e);
  }
  return o;
}
