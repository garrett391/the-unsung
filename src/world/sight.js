import { clamp, wrap } from '../core/util.js';

// The play camera goes round a tall thing that stands in the open (28 Dec 2026: the waystation's well house; its roof is
// as high as the camera, and filled the picture when he fought on the far side of it). A tall thing is an obstacle with
// `tall` (how high it shuts off the view) and `see` (how wide). Nothing here knows the game: it is given numbers and gives
// back a heading, so `node test/round.mjs` can try every place round the well in about a minute.
//
// One hand on the heading (a first try, taken out again before it was played, had two: the lock drew the camera to the
// heading it wanted, a push drove it out from behind the well, and the two went on against each other for good). So:
// `round` says where the heading should go and how fast, and the camera eases to that and does nothing else to it.
//  - Locked on a man, the heading asked for is behind the hero. If the thing is in the way there, it is the nearest heading
//    to either side that is clear. Of the two it takes the one nearer what was asked, but stays on the camera's own side
//    until the other is better by `STAY`: so the way round is not chosen again as the camera goes.
//  - Turned aside like that the camera is no longer behind him but beside the two of them, and a look at a place between
//    them can leave him off the side of an upright phone. So it looks only as far toward his man as keeps him well inside
//    the picture (`k`: 0.4 of the way when nothing is in the way, as it has always been, and on a wide screen nearly
//    always; `half` is how much of the picture's half width he may be from its middle, for the camera's distance).
//  - Nobody locked: a heading the camera drifts to (behind him as he runs) stops short of the thing; one that the player
//    asked for (the camera behind him, at once) goes to the nearer clear side of it; and a heading that is behind the thing
//    as it stands (he turned it there by hand, or walked so that the thing came between) is pushed out the nearer way, a
//    soft wall, as a wall of the halls is.
const STEP = 0.05,
  FINE = 0.025,
  NEAR = 0.012,
  PAST = 0.04,
  LOOK = 0.4,
  STAY = 0.6,
  SHUT = 1,
  OUT = 10,
  LEAST = 3.5,
  MOST = 16;

// the query being answered (kept here, so that nothing is made anew each frame)
let things = null,
  wx = 0,
  wz = 0,
  tx = 0,
  tz = 0,
  locked = false,
  raw = 0,
  back = 0,
  apart = 0,
  half = 1,
  eyeY = 0,
  reach = 0,
  rise = 0,
  roomy = null;

// Is `o` between a camera at cx, cz and him, at px, pz? Him it must see whole, so the thing counts as wider than it is
// (`more`). If he stands at it, it shuts off only the headings that go deeper into it than he is. And the camera is over
// the thing where its line first comes over it, or not at all: one just over the roof's far edge had the roof for its
// picture. (Only he counts. A first form also kept the thing from between the camera and the place it looks at, between
// the two men: but with the well between him and his man that is where the well is, and the camera went looking for a
// way round what was simply in front of him.)
function between(o, px, pz, cx, cz, more) {
  const r = Math.min(o.see + more, Math.hypot(px - o.x, pz - o.z) - 0.05);
  if (r < 0.8) return false;
  const dx = cx - px,
    dz = cz - pz,
    l2 = dx * dx + dz * dz || 1,
    u = clamp(((o.x - px) * dx + (o.z - pz) * dz) / l2, 0, 1),
    d = Math.hypot(px + dx * u - o.x, pz + dz * u - o.z);
  return d < r && eyeY + rise * Math.max(0, u - Math.sqrt(r * r - d * d) / Math.sqrt(l2)) < o.tall + 0.5;
}
// How far toward his man the camera looks from heading `a`: as ever at the heading the lock asks for, and from any other
// no farther than leaves him `half` of the way from the middle of the picture to its side.
function lookOf(a) {
  if (!locked) return 0;
  if (Math.abs(wrap(a - raw)) < 1e-9) return LOOK;
  const across = Math.abs(Math.sin(a - back)) * apart;
  return across < 1e-6 ? LOOK : Math.min(LOOK, (half * reach) / across);
}
// with the camera at heading `a`, looking `k` of the way toward his man: is anything between it and him?
function shut(a, k) {
  const lx = wx + (tx - wx) * k,
    lz = wz + (tz - wz) * k,
    cx = lx + Math.sin(a) * reach,
    cz = lz + Math.cos(a) * reach;
  for (const o of things) if (between(o, wx, wz, cx, cz, 0.4)) return true;
  return false;
}
const shutAt = (a) => shut(a, lookOf(a));
// The first clear heading from `from`, going the way of `sd` (null: none within three radians): a little past where
// three samples running are clear (the look moves as the heading does, so a sliver of clear headings can lie inside the
// shut ones: a camera sent to one rested with the roof still before him). The edge is then found to a fifth of a
// thousandth: by steps alone the heading came in jumps as the two men moved, and went back and forth by a hair.
function first(from, sd) {
  let run = 0;
  for (let i = 1; i <= 120; i++) {
    run = shutAt(from + sd * i * FINE) ? 0 : run + 1;
    if (run < 3) continue;
    let a = (i - 3) * FINE,
      b = (i - 2) * FINE;
    for (let j = 0; j < 7; j++) {
      const m = (a + b) / 2;
      if (shutAt(from + sd * m)) a = m;
      else b = m;
    }
    const to = from + sd * (b + PAST);
    if (!shutAt(to) && !shutAt(to - sd * NEAR) && !shutAt(to + sd * NEAR)) return to;
    run = 0; // (a sliver of shut headings narrower than a step, just where it would have rested: on to the next clear ones)
  }
  return null;
}
// is there room for the camera at heading `a`? (Outside the yard it is pulled in along its line, on top of him.)
function room(a) {
  if (!roomy) return true;
  const k = lookOf(a);
  return roomy(wx + (tx - wx) * k + Math.sin(a) * reach, wz + (tz - wz) * k + Math.cos(a) * reach);
}
// Of the two ways round, `l` and `r`: the one nearer `want`, but the one on the camera's side (nearer `yaw`) unless the
// other is better by STAY; and one with no room for the camera counts as a radian (`SHUT`) farther off than it is.
function pick(l, r, want, yaw) {
  if (l === null || r === null) return l === null ? r : l;
  const dl = Math.abs(wrap(l - yaw)),
    dr = Math.abs(wrap(r - yaw)),
    cl = Math.abs(wrap(l - want)) + (dl <= dr ? 0 : STAY) + (room(l) ? 0 : SHUT),
    cr = Math.abs(wrap(r - want)) + (dr < dl ? 0 : STAY) + (room(r) ? 0 : SHUT);
  return cl <= cr ? l : r;
}
// From `yaw` toward `to`, the last heading before anything is in the way (`to` itself, if nothing is).
function short(yaw, to) {
  const df = wrap(to - yaw),
    sd = df < 0 ? -1 : 1,
    n = Math.ceil(Math.abs(df) / STEP);
  for (let i = 1; i <= n; i++)
    if (shutAt(i === n ? to : yaw + sd * i * STEP)) return yaw + sd * Math.max(0, (i - 1) * STEP - PAST);
  return to;
}

const ANS = { goal: null, rate: 0, least: 0, most: Infinity, k: LOOK, shut: false };
// What is asked (`q`):
//   things   the tall things of the place
//   who      { x, z } the hero;  to: { x, z } the one he is locked on, or null
//   y        how high the place looked at is above the ground the things stand on
//   reach, rise   how far out on the ground, and how far up, the camera is from what it looks at
//   yaw      the camera's heading now
//   goal     the heading it is drawn to (locked: the one the lock asks for; else one or null), at `rate`
//   cross    nobody locked: may it go to `goal` across the thing? (asked for by the player: yes; a drift: no)
//   half     locked: the tangent of half the picture's width, times how far out toward its side he may stand (0.55)
//   roomy    (x, z) => is there room for the camera there
// What is said (the same object each time): `goal` (null: leave the heading alone) and `rate` to ease to it, `k` (how far
// toward his man to look), and `shut` (the thing is before him as the camera stands: a cut goes to `goal` at once).
export function round(q) {
  things = q.things;
  wx = q.who.x;
  wz = q.who.z;
  locked = !!q.to;
  tx = locked ? q.to.x : wx;
  tz = locked ? q.to.z : wz;
  raw = locked ? q.goal : 0;
  back = Math.atan2(wx - tx, wz - tz);
  apart = Math.hypot(tx - wx, tz - wz);
  half = q.half || 1;
  eyeY = q.y;
  reach = q.reach;
  rise = q.rise;
  roomy = q.roomy || null;
  let goal = q.goal,
    rate = q.rate,
    k = 0;
  if (locked) {
    if (shutAt(raw)) {
      const to = pick(first(raw, -1), first(raw, 1), raw, q.yaw);
      if (to !== null) goal = to;
    }
    k = lookOf(goal);
    ANS.shut = shut(q.yaw, k);
    if (ANS.shut) rate = Math.max(rate, OUT);
  } else {
    ANS.shut = shut(q.yaw, 0);
    if (goal !== null && q.cross) {
      if (shutAt(goal)) {
        const to = pick(first(goal, -1), first(goal, 1), goal, q.yaw);
        if (to !== null) goal = to;
      }
    } else if (goal !== null) goal = ANS.shut ? null : short(q.yaw, goal);
    if (goal === null && ANS.shut) {
      goal = pick(first(q.yaw, -1), first(q.yaw, 1), q.yaw, q.yaw);
      // (to the edge itself, and not PAST it: a hand that held the heading turned into the thing had it thrown clear in
      // one frame, come in again, and thrown clear again, a saw's edge of a hundredth of a radian)
      if (goal !== null) goal -= Math.sign(wrap(goal - q.yaw)) * PAST;
      rate = 14;
    }
    if (ANS.shut) rate = Math.max(rate, OUT);
  }
  ANS.goal = goal;
  ANS.rate = rate;
  ANS.least = ANS.shut ? LEAST : 0;
  ANS.most = ANS.shut ? MOST : Infinity;
  ANS.k = k;
  return ANS;
}
// The heading, a frame on: eased to `goal`. With the thing before him, by no less than `least` radians a second (he can
// run round it faster than an ease alone follows, and then its roof stayed in the picture all the way round) and by no
// more than `most` (from far behind it, an ease that quick begins as a jump).
export function turned(yaw, goal, rate, dt, least = 0, most = Infinity) {
  if (goal === null || !(dt > 0)) return yaw; // (no time gone by: a cut, which sets the heading itself; and infinity times nothing is not a number)
  const df = wrap(goal - yaw),
    by = Math.min(Math.max(Math.abs(df) * (1 - Math.exp(-rate * dt)), Math.min(Math.abs(df), least * dt)), most * dt);
  return yaw + Math.sign(df) * by;
}
