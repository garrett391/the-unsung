// The play camera's heading round the waystation's well house, tried without the game: `src/world/sight.js` knows nothing
// of three.js or the page, so this stands the two men at every place of a grid over the yard, starts the camera at several
// headings, and runs the same two functions the game runs each frame (`round`, `turned`). It fails if anywhere the heading
// has not come to rest, turns back and forth on its way, or rests with the well house before him.
// (A first camera, never played, went on turning for good at one place in thirty; a test that looked at one frame at the
// end did not see it.)
//   node test/round.mjs        (about a minute; LIST=1 names the places that fail)
// Then men who move: his man going round him, and he running round the well. For those it says how fast the heading
// turned at most, and for how long at a stretch the well house was before him. And last a hand that holds the heading
// turned into the well house.
import { round, turned } from '../src/world/sight.js';
const wrap = (a) => {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
};
// the yard as `level.js` has it (`WAY.z = 120`; YARD and the gate's passage, a metre in from the walls) and the well house
const WELL = { x: -6.0, z: 125.4, r: 1.5, see: 1.9, tall: 3.3 },
  roomy = (x, z) =>
    (x >= -9.9 && x <= 9.9 && z >= 109 && z <= 131) || (x >= -1.95 && x <= 1.95 && z >= 130.5 && z <= 153),
  inYard = (x, z) => Math.abs(x) <= 10.5 && z >= 108.4 && z <= 131.6,
  clearOfWell = (x, z, m) => Math.hypot(x - WELL.x, z - WELL.z) > WELL.r + m;
const SCREENS = [
  ['wide', 4.6, 0.36, 0.55 * Math.tan((54 * Math.PI) / 360) * (960 / 560)],
  ['phone', 5.6, 0.18, 0.55 * Math.tan((66 * Math.PI) / 360) * (390 / 780)],
];
const DT = 1 / 60,
  LOCK_PITCH = 0.32,
  FREE_PITCH = 0.3;
const ASK = {
  things: [WELL],
  who: { x: 0, z: 0 },
  to: null,
  y: 0,
  reach: 0,
  rise: 0,
  yaw: 0,
  goal: null,
  rate: 0,
  cross: false,
  half: 1,
  roomy,
};
const foe = { x: 0, z: 0 };
// one frame of the camera, as `updateCamera` has it; gives back what `round` said
function frame(yaw, dist, off, locked, goal, rate, cross) {
  ASK.yaw = yaw;
  if (locked) {
    const dx = foe.x - ASK.who.x,
      dz = foe.z - ASK.who.z,
      d = Math.hypot(dx, dz),
      out = dist + Math.min(3.5, d * 0.42);
    ASK.to = foe;
    ASK.y = 1.25;
    ASK.reach = Math.cos(LOCK_PITCH) * out;
    ASK.rise = Math.sin(LOCK_PITCH) * out;
    ASK.goal = Math.atan2(-dx, -dz) + off;
    ASK.rate = d < 1.5 ? 1.5 : 5;
    ASK.cross = true;
  } else {
    ASK.to = null;
    ASK.y = 1.3;
    ASK.reach = Math.cos(FREE_PITCH) * dist;
    ASK.rise = Math.sin(FREE_PITCH) * dist;
    ASK.goal = goal;
    ASK.rate = rate;
    ASK.cross = cross;
  }
  return round(ASK);
}
// run until it rests (or `secs`); says how it went
function settle(yaw, secs, ...how) {
  let turns = 0,
    last = 0,
    still = 0;
  const n = Math.round(secs / DT);
  for (let i = 0; i < n; i++) {
    const r = frame(yaw, ...how),
      next = turned(yaw, r.goal, r.rate, DT, r.least, r.most),
      dy = wrap(next - yaw);
    if (Math.abs(dy) > 1e-5) {
      if (last && Math.sign(dy) !== last) turns++;
      last = Math.sign(dy);
      still = 0;
    } else if (++still > 40) break;
    yaw = next;
  }
  return { yaw, turns, moving: still <= 40, shut: frame(yaw, ...how).shut };
}
const bad = [];
let fails = 0;
const note = (s) => {
  fails++;
  if (bad.length < 40) bad.push(s);
};
const f1 = (v) => v.toFixed(1);

// 0. No time gone by (a cut: `updateCamera(0, true)`), nothing to go to, and nothing tall about: the heading stays a number.
for (const [what, v] of [
  ['no time gone by', turned(1, 2, 5, 0)],
  ['no time gone by, with the thing before him', turned(1, 2, 10, 0, 3.5, 16)],
  ['nothing to go to', turned(1, null, 0, DT)],
  ['a frame', turned(1, 2, 5, DT) - 1 - (1 - Math.exp(-5 * DT))],
])
  if (!Number.isFinite(v) || Math.abs(v - (what === 'a frame' ? 0 : 1)) > 1e-12)
    note(`the heading after ${what} is ${v}`);
// 1. Locked on a man, both standing: every place within nine metres of the well, his man anywhere in the yard.
for (const [name, dist, off, half] of SCREENS) {
  ASK.half = half;
  let n = 0,
    plain = 0;
  for (let x = -10.2; x <= 3; x += 0.8)
    for (let z = 116.6; z <= 131.5; z += 0.8) {
      if (!inYard(x, z) || !clearOfWell(x, z, 0.4)) continue;
      ASK.who.x = x;
      ASK.who.z = z;
      for (let fx = -10; fx <= 10; fx += 1.7)
        for (let fz = 109; fz <= 131; fz += 1.7) {
          if (!clearOfWell(fx, fz, 0.4) || Math.hypot(fx - x, fz - z) < 0.8) continue;
          foe.x = fx;
          foe.z = fz;
          const raw = Math.atan2(x - fx, z - fz) + off;
          if (frame(raw, dist, off, true).shut) plain++;
          for (const from of [0, 1.4, -1.4, 3.1]) {
            n++;
            const s = settle(raw + from, Math.hypot(fx - x, fz - z) < 1.5 ? 14 : 6, dist, off, true);
            if (s.moving || s.turns > 0 || s.shut)
              note(
                `${name}, locked: he at ${f1(x)}, ${f1(z - 120)}, his man at ${f1(fx)}, ${f1(fz - 120)}, the camera from ${from}: ${s.moving ? 'still turning' : ''}${s.turns ? ` turned back ${s.turns} times` : ''}${s.shut ? ' the well house before him' : ''}`,
              );
          }
        }
    }
  console.log(
    `${name}, locked and standing: ${n} tries; behind him the well house would be in the way at ${plain} of ${n / 4} places, and the camera rests aside there`,
  );
}
// 2. Nobody locked, he standing: left alone from sixteen headings; asked to come behind him; drifting behind him.
for (const [name, dist, , half] of SCREENS) {
  ASK.half = half;
  let n = 0;
  for (let x = -10.2; x <= 0; x += 0.5)
    for (let z = 119; z <= 131.5; z += 0.5) {
      if (!inYard(x, z) || !clearOfWell(x, z, 0.4)) continue;
      ASK.who.x = x;
      ASK.who.z = z;
      for (let h = 0; h < 16; h++) {
        const a = (h / 16) * Math.PI * 2;
        for (const [what, goal, rate, cross] of [
          ['left alone', null, 0, false],
          ['asked behind him', a + 2.2, 14, true],
          ['drifting', a + 1.7, 1.5, false],
        ]) {
          n++;
          const s = settle(a, 8, dist, 0, false, goal, rate, cross);
          if (s.moving || s.turns > 0 || s.shut)
            note(
              `${name}, ${what}: he at ${f1(x)}, ${f1(z - 120)}, the camera from ${f1(a)}: ${s.moving ? 'still turning' : ''}${s.turns ? ` turned back ${s.turns} times` : ''}${s.shut ? ' the well house before him' : ''}`,
            );
        }
      }
    }
  console.log(`${name}, nobody locked: ${n} tries`);
}
// 3. Men who move. His man walks round him; he runs round the well, locked on a man who stands; he runs round it alone.
for (const [name, dist, off, half] of SCREENS) {
  ASK.half = half;
  let fastest = 0,
    longest = 0,
    worst = '',
    back = 0,
    flutter = 0,
    secs = 0;
  const where = {};
  const run = (what, T, move, locked, drift) => {
    const backs = [];
    let yaw = null,
      shutFor = 0,
      hard = 0,
      last = 0;
    for (let i = 0; i < T / DT; i++) {
      const t = i * DT;
      move(t);
      let goal = null,
        rate = 0;
      if (!locked && drift) {
        goal = drift(t);
        rate = 1.5;
      }
      if (yaw === null) yaw = locked ? Math.atan2(ASK.who.x - foe.x, ASK.who.z - foe.z) + off : drift ? drift(0) : 0;
      if (!locked && goal !== null && Math.abs(wrap(goal - yaw)) >= 2.5) goal = null;
      const r = frame(yaw, dist, off, locked, goal, rate, false),
        next = turned(yaw, r.goal, r.rate, DT, r.least, r.most),
        dy = wrap(next - yaw);
      shutFor = r.shut && r.goal !== null && Math.abs(wrap(r.goal - yaw)) > 0.15 ? shutFor + DT : 0; // (a hair inside the edge as it sweeps by is not behind it)
      if (shutFor > longest) {
        longest = shutFor;
        worst = what;
      }
      fastest = Math.max(fastest, Math.abs(dy) / DT);
      if (Math.abs(dy) > 1e-4) {
        if (last && Math.sign(dy) !== last) back++;
        last = Math.sign(dy);
      }
      // Four times back within a quarter of a second, and each at more than a sixth of a radian a second: that is not the
      // men moving, it is the camera not knowing its mind. (Slower than that it is the edge of the well house going by.)
      if (Math.abs(dy) > 0.003) {
        if (hard && Math.sign(dy) !== hard) {
          backs.push(t);
          while (backs[0] < t - 0.25) backs.shift();
          if (backs.length >= 4) {
            flutter++;
            where[what] = (where[what] || 0) + 1;
          }
        }
        hard = Math.sign(dy);
      }
      yaw = next;
    }
    secs += T;
  };
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    for (const r of [2.2, 3.0, 4.5, 6.5]) {
      const hx = WELL.x + Math.sin(a) * r,
        hz = WELL.z + Math.cos(a) * r;
      if (!inYard(hx, hz)) continue;
      for (const w of [0.8, -0.8])
        run(
          `his man going round him, he ${f1(r)} m from the well`,
          16,
          (t) => {
            ASK.who.x = hx;
            ASK.who.z = hz;
            foe.x = hx + Math.sin(w * t) * 3.2;
            foe.z = hz + Math.cos(w * t) * 3.2;
          },
          true,
        );
    }
    for (const r of [2.3, 3.2, 4.4])
      for (const w of [1, -1]) {
        const sp = (6.3 / r) * w;
        const at = (t) => {
          ASK.who.x = WELL.x + Math.sin(a + sp * t) * r;
          ASK.who.z = WELL.z + Math.cos(a + sp * t) * r;
        };
        foe.x = 0;
        foe.z = 121;
        run(`he running round the well at ${f1(r)} m, locked on a man who stands`, 12, at, true);
        run(
          `he running round the well at ${f1(r)} m, nobody locked`,
          12,
          at,
          false,
          (t) => a + sp * t + (w * Math.PI) / 2 + Math.PI,
        );
      }
  }
  console.log(
    `${name}, moving (${Math.round(secs)} s): the heading turned at ${f1(fastest)} rad/s at most and turned back ${back} times (fluttering ${flutter} times); the well house was before him for ${longest.toFixed(2)} s at most at a stretch (${worst})`,
  );
  if (flutter) note(`${name}: the heading fluttered ${flutter} times as they moved: ${JSON.stringify(where)}`);
  if (longest > 0.8) note(`${name}: the well house before him for ${longest.toFixed(2)} s (${worst})`);
}
// 4. A hand on the camera, nobody locked: the heading turned into the well house and held there (the stick, a key, a slow
// thumb), at three speeds of the picture. It rests at the edge. (Pushed out 0.04 rad PAST the edge it was clear, was
// turned in again, and was pushed out again: a saw's edge of a fortieth of a radian, 28 Dec 2026.)
for (const [name, dist] of SCREENS) {
  let worst = 0;
  for (const hz of [30, 60, 144])
    for (const hand of [0.1, 0.3, 2, -0.1, -0.3, -2])
      for (const [x, z] of [
        [-6, 122],
        [-3, 127],
        [-8, 128.2],
      ]) {
        ASK.who.x = x;
        ASK.who.z = z;
        // (begun just to one side of the middle of the shut headings, and let go for two seconds: it is put out at
        // the edge on that side; then the hand turns it in again)
        let yaw = Math.atan2(WELL.x - x, WELL.z - z) - Math.sign(hand) * 0.01,
          lo = Infinity,
          hi = -Infinity;
        for (let i = 0; i < hz * 6; i++) {
          if (i > hz * 2) yaw += hand / hz;
          const r = frame(yaw, dist, 0, false, null, 0, false);
          yaw = turned(yaw, r.goal, r.rate, 1 / hz, r.least, r.most);
          if (i > hz * 4) {
            lo = Math.min(lo, yaw);
            hi = Math.max(hi, yaw);
          }
        }
        worst = Math.max(worst, hi - lo);
        if (hi - lo > 0.004)
          note(
            `${name}: held against the well at ${hand} rad/s, ${hz} Hz, he at ${f1(x)}, ${f1(z)}: the heading goes ${(hi - lo).toFixed(4)} rad back and forth`,
          );
      }
  console.log(`${name}, a hand holding the heading into the well house: it rests within ${worst.toFixed(4)} rad`);
}
if (process.env.LIST || fails) for (const s of bad) console.log('  ' + s);
console.log(fails ? `WRONG: ${fails} tries failed` : 'every try came to rest clear of the well house');
process.exit(fails ? 1 : 0);
