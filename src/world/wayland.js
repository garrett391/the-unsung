import * as T from 'three';
import { PI, clamp, lerp, rng } from '../core/util.js';
import { canvasTex, toon } from '../gfx/materials.js';
import { ON_GROUND } from '../gfx/decals.js';
import { openSheet, rockSet } from './front.js';
import { ACROSS, landscape, rippled } from './land.js';
import { pole, ring, sm } from './craft.js';
import { straw, sherd } from './fittings.js';
import { wheel } from './joinery.js';
import { billet, bucket, cobble, hearth, jar, trough } from './wares.js';
import { lineOff } from './waystation.js';

// The land outside the waystation's gate (30 Dec 2026, from an audit: the road was a flat ribbon with ruled edges, the sand one sheet, and
// nothing stood out there but seven cairns). He never leaves the yard, so it is seen in two ways: through the arch, a slice some ten metres
// wide at thirty metres off, and over the walls. The yard's own coordinates (x east, z north). Raiders and the guard do walk on it: from x -14 to 14
// as far as z = 21, and up the road (3 m either side of its middle) to z = 34. Nothing stands there, and it is level.
const yard = (x, z) => Math.hypot(Math.max(Math.abs(x) - 12.7, 0), Math.max(-18 - z, 0, z - 13.2)), // metres outside the walls
  trodden = (x, z) => Math.hypot(Math.max(Math.abs(x) - 15, 0), Math.max(-18 - z, 0, z - 22)); // and outside what is walked on

export function buildWayland(g, bench, ROAD) {
  const q = rng(5209),
    Q = (a, b) => a + q() * (b - a),
    V = (x, y, z) => new T.Vector3(x, y, z),
    off = (x, z) => lineOff(ROAD, x, z);
  const land = (x, z) => {
    const o = off(x, z),
      b = trodden(x, z),
      k = sm(7, 26, o) * sm(5, 26, b),
      w = x * 0.058 - z * 0.034 + 0.9 * Math.sin(z * 0.05 + 1.1) + 0.5 * Math.sin(x * 0.033 + z * 0.02);
    return (
      -0.01 -
      0.08 * (1 - sm(0, 1, yard(x, z))) + // (under the yard's floor)
      sm(3.4, 9, o) *
        sm(0, 7, b) *
        (0.14 + 0.17 * Math.sin(x * 0.29 - z * 0.15) + 0.13 * Math.sin(z * 0.35 + x * 0.2 + 1)) +
      k * (3.9 * Math.max(0, 1 - Math.hypot(Math.sin(w), 0.2)) ** 1.5 + 1.0 * Math.sin(x * 0.026 + 0.7) + 0.6)
    );
  };
  // the sand's colour: greyer in the hollows, pale on the crests, trodden brown before the gate and along the road
  const LOW = new T.Color(0xd0b49c),
    MID = new T.Color(0xf0dfca),
    HIGH = new T.Color(0xfff3de),
    TROD = new T.Color(0xbf9f80),
    tint = (x, z, c) => {
      const blot =
          0.5 + 0.5 * Math.sin(x * 0.21 + Math.sin(z * 0.15) * 2) * Math.cos(z * 0.18 - Math.sin(x * 0.12) * 2),
        up = clamp(land(x, z) / 2.8, 0, 1);
      c.copy(LOW)
        .lerp(MID, 0.25 + 0.75 * blot)
        .lerp(HIGH, 0.8 * up);
      const by = Math.min(off(x, z), Math.hypot(x * 0.6, Math.max(0, z - 17)) + 1);
      return c.lerp(TROD, 0.7 * (1 - sm(2.2, 5.4 + blot * 2.4, by)));
    };
  const hl = openSheet(g, land, (x, z, sl, c) => tint(x, z, c), { n: 96, c: [4, 34] }),
    mSand = g.userData.sand,
    L = landscape(hl, tint, q);
  mSand.map = rippled();

  // ---- sand: along the edges of the road (clear of where anybody walks), and banked against the foot of the walls on this side of them
  for (const [x, z, a, b, h] of [
    [-4.2, 22.8, 1.0, 2.2, 0.12],
    [4.1, 21.6, 0.9, 1.7, 0.1],
    [4.5, 29.8, 1.2, 2.6, 0.16],
    [-4.7, 33.0, 1.4, 2.6, 0.17],
    [3.6, 38.6, 1.4, 2.4, 0.2],
    [-0.9, 42.4, 1.5, 2.8, 0.2],
    [5.8, 48.4, 1.6, 2.6, 0.22],
    [3.4, 57.0, 1.8, 3.0, 0.24],
    [14.2, 64.0, 2.0, 2.8, 0.24],
  ])
    L.mound(x, z, a, b, h, Q(-0.3, 0.2));
  const bank = (at, n) =>
    L.heap(n, 5, (u, v) => {
      const [x, z, nx, nz, end] = at(u),
        s = x + z,
        k = (0.6 + 0.25 * Math.sin(s * 0.8) + 0.2 * Math.sin(s * 1.9 + 1)) * end,
        room = nz ? 15 - z : 9, // (on the north they walk past, from z = 15)
        far = Math.min(room, 0.8 + 1.7 * k) * v;
      return [x + nx * far, (1 - v) ** 1.7 * Math.min(0.85, room * 0.6) * k - 0.05 * v ** 4, z + nz * far];
    });
  for (const s of [-1, 1]) {
    // (each runs so that its upper side is up)
    bank((u) => {
      const x = s * lerp(s > 0 ? 3.7 : 13, s > 0 ? 13 : 3.7, u),
        out = Math.abs(x) < 5.7; // (the gate's towers stand out from the wall)
      return [x, out ? 14.1 : 13.1, 0, 1, sm(3.6, 5.2, Math.abs(x))];
    }, 20);
    bank((u) => [s * 12.5, lerp(s > 0 ? 13 : -13, s > 0 ? -13 : 13, u), s, 0, 1], 18);
  }

  // ---- the road
  L.road(g, [[0, 14.95], ...ROAD.slice(1)], track(), mSand);

  // ---- sand blown in through the gate, thin over its flags, in tongues that point the way the wind came
  {
    const t = canvasTex(
        256,
        (c, n) => {
          const r = rng(613),
            soft = (x, y, a, b, k) => {
              c.save();
              c.translate(x, y);
              c.scale(a, b);
              const gr = c.createRadialGradient(0, 0, 0, 0, 0, 1);
              gr.addColorStop(0, `rgba(255,255,255,${k})`);
              gr.addColorStop(0.55, `rgba(255,255,255,${k * 0.6})`);
              gr.addColorStop(1, 'rgba(255,255,255,0)');
              c.fillStyle = gr;
              c.fillRect(-1, -1, 2, 2);
              c.restore();
            };
          c.clearRect(0, 0, n, n);
          // (the top of it is the yard's side; from the foot it lies in under both walls, and thins toward the middle, where they walk)
          for (let i = 0; i < 260; i++) {
            const s = r() < 0.5 ? -1 : 1,
              e = 1 - r() ** 1.6 * 0.95,
              far = r() ** 1.5 * (0.35 + 0.6 * e);
            soft(
              n * (0.5 + s * e * 0.42),
              n * (0.96 - far * 0.86),
              n * (0.02 + r() * 0.05),
              n * (0.05 + r() * 0.13),
              0.2,
            );
          }
          for (let i = 0; i < 60; i++) soft(n * (0.1 + 0.8 * r()), n * (0.86 + 0.1 * r()), n * 0.07, n * 0.05, 0.22);
          // (and its foot fades out over the sand of the road)
          c.globalCompositeOperation = 'destination-in';
          const gr = c.createLinearGradient(0, n * 0.84, 0, n);
          gr.addColorStop(0, '#000');
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = gr;
          c.fillRect(0, 0, n, n);
        },
        0,
        0,
        255,
      ),
      m = new T.Mesh(
        new T.PlaneGeometry(6.2, 5.4).rotateX(-PI / 2),
        toon(0xc99f74, {
          map: t,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
      );
    t.wrapS = t.wrapT = T.ClampToEdgeWrapping;
    m.position.set(0, 0.034, 12.6);
    m.receiveShadow = true;
    m.renderOrder = ON_GROUND.grime;
    g.add(m);
  }

  // ---- where the caravans stop. A rail to tie beasts to on the west of the road, a trough on the east of it, straw, a cold hearth, an odd wheel
  const on = (x, z, ry, fn) => bench.at(x, hl(x, z), z, ry, fn);
  on(-4.9, 27.2, 0, () => {
    const at = [-2.5, 0, 2.4].map((z, i) => [0.05 * (i - 1), z, 1.16 + 0.05 * i]);
    at.forEach(([x, z, h], i) =>
      bench.put('wood', pole(V(x, -0.4, z), V(x + 0.03, h, z + 0.02), 0.085, 0.07, 8), {
        tint: 0x7d6449 + i * 0x020202,
      }),
    );
    bench.put('wood', pole(V(0.02, 1.06, -2.95), V(0.0, 1.14, 2.9), 0.062, 0.05, 8), { tint: 0x8a6f52 });
    for (const [x, z] of at)
      for (const e of [-0.035, 0.035])
        bench.put('hemp', ring(0.1, 0.018, { n: 9, m: 4 }), {
          at: [x, 1.09, z + e],
          turn: [0.25, 0, 0],
          tint: 0xb09468,
        });
    // (a halter somebody left tied to it, its end on the ground)
    bench.put('hemp', ring(0.075, 0.016, { n: 9, m: 4 }), { at: [0.01, 1.08, 1.2], tint: 0xb09468 });
    bench.put('hemp', pole(V(0.08, 1.06, 1.2), V(0.16, 0.42, 1.24), 0.014, 0.014, 5), { tint: 0xb09468 });
    bench.put('hemp', pole(V(0.16, 0.42, 1.24), V(0.34, 0.03, 1.4), 0.014, 0.014, 5), { tint: 0xa88c62 });
  });
  on(4.95, 26.4, PI / 2 + 0.06, () => trough(bench, { seed: 11 }));
  on(4.3, 28.3, 0.7, () => bucket(bench, { r: 0.17, h: 0.32, seed: 8 }));
  on(-5.7, 24.1, 0.3, () => straw(bench, 1.1, 0.27, { seed: 21 }));
  on(-5.9, 24.8, 1.2, () => straw(bench, 1.05, 0.25, { seed: 22 }));
  on(6.9, 33.4, 0, () => {
    hearth(
      bench,
      0.56,
      Array.from({ length: 9 }, (_, i) => [(i / 9) * 6.28 + Q(-0.15, 0.15), Q(0.13, 0.2)]),
      { cold: true, sticks: 4, long: 0.5, seed: 9 },
    );
    billet(bench, V(1.0, 0.16, -0.9), V(1.3, 0.17, 0.7), 0.17, 0.15, { seed: 14, tint: 0x6a5138 });
  });
  on(-4.7, 35.6, 0.5, () => bench.at(0, 0.42, 0, 0, () => wheel(bench, 0.66, { seed: 5, gone: 3 }), -0.42, 0.1));
  on(-5.6, 35.0, 0.4, () => jar(bench, 0.8, { rough: true, lying: true }));
  for (let k = 0; k < 4; k++)
    on(6 + Q(-0.5, 0.5), 35.4 + Q(-0.5, 0.5), Q(0, 3), () => sherd(bench, Q(0.12, 0.2), { seed: k, tint: 0xa8623c }));
  // the way-marks: cairns, and at the first bend a post with a rag on it to be seen from farther off
  for (const [x, z, n, s0] of [
    [4.7, 40.6, 4, 0.46],
    [-2.3, 48.5, 3, 0.42],
    [12.9, 57.6, 5, 0.5],
    [13, 73, 3, 0.44],
    [36, 79.5, 4, 0.5],
  ]) {
    let y = hl(x, z) - s0 * 0.2;
    for (let k = 0; k < n; k++) {
      const s = s0 * (1 - k * 0.19) * Q(0.92, 1.08);
      y += s * 0.52;
      cobble(bench, k + Math.round(z), s, {
        at: [x + Q(-0.05, 0.05), y, z + Q(-0.05, 0.05)],
        ry: Q(0, 3),
        tint: 0xc4a884,
        size: [s * 1.15, s * 0.68, s * 1.05],
      });
      y += s * 0.5;
    }
  }

  // ---- what grows: dry grass in clumps, thick in the hollows and along the road where water runs off it, and grey bushes of tamarisk
  const HAY = [0xd2b87c, 0x8a7048],
    GREEN = [0xa0a262, 0x5f623c],
    GREY = [0x9c9a74, 0x5c5340],
    BIN = L.bins(),
    clear = (x, z, r) => off(x, z) > r && trodden(x, z) > 0.3;
  const bush = (x, z, s) => {
    for (let k = 0; k < 4; k++)
      L.tuft(BIN, x + Q(-0.35, 0.35) * s, z + Q(-0.35, 0.35) * s, s * Q(1.0, 1.7), k % 3 ? GREY : GREEN);
  };
  for (let i = 0; i < 24; i++) {
    const cx = Q(-20, 26),
      cz = Q(23, 62);
    for (let k = 0, n = 3 + q() * 7; k < n; k++) {
      const x = cx + Q(-2.2, 2.2),
        z = cz + Q(-1.6, 1.6);
      if (clear(x, z, 3.4)) L.tuft(BIN, x, z, Q(0.5, 1.25), q() < 0.3 ? GREEN : HAY);
    }
  }
  // (what the arch frames is put there, not thrown)
  for (const [x, z, s] of [
    [-4.2, 30.8, 0.9],
    [-4.0, 31.6, 0.6],
    [5.5, 24.6, 0.7],
    [4.2, 31.0, 0.9],
    [4.9, 31.7, 1.1],
    [4.4, 36.4, 0.8],
    [-3.6, 38.8, 1.0],
    [-4.3, 39.6, 0.7],
    [-3.2, 45.4, 0.9],
    [7.0, 46.0, 1.0],
    [-4.4, 23.4, 0.6],
    [5.6, 40.0, 0.8],
  ])
    L.tuft(BIN, x, z, s, q() < 0.4 ? GREEN : HAY);
  for (const [x, z, s] of [
    [6.8, 28.8, 1.0],
    [-7.6, 32.4, 1.2],
    [-6.6, 41.0, 1.3],
    [9.4, 40.6, 1.4],
    [1.2, 56.5, 1.3],
    [-1.8, 60.5, 1.5],
    [-9.8, 47.0, 1.4],
    [12.8, 47.4, 1.2],
    [6.4, 68.0, 1.6],
    [20.5, 63.0, 1.4],
  ])
    bush(x, z, s);
  L.grown(BIN, toon(0xffffff, { vertexColors: true }), g);

  // ---- rock, half buried, and loose stones: the other deserts' (front.js)
  {
    const rock = rockSet(g, hl, q, () => {}),
      M4 = new T.Matrix4(),
      qt = new T.Quaternion(),
      eu = new T.Euler(),
      afar = [];
    for (const [x, z, r, sy, kind] of [
      [7.8, 30.6, 0.8, 0.7, 1],
      [8.8, 31.6, 0.45, 0.8, 1],
      [-7.2, 38.4, 1.3, 0.75, 2],
      [-9.2, 39.4, 0.7, 0.9, 1],
      [-5.9, 37.2, 0.4, 0.8, 1],
      [8.0, 43.6, 1.1, 0.8, 1],
      [10.2, 44.8, 1.7, 0.9, 2],
      [-5.8, 50.6, 1.5, 0.9, 1],
      [-8.4, 52.0, 2.2, 0.8, 2],
      [2.6, 62.4, 1.2, 0.8, 2],
      [0.2, 64.4, 2.0, 0.9, 1],
      [-3.8, 66.0, 1.4, 0.9, 1],
      [18.6, 57.4, 1.8, 0.9, 1],
      [21.6, 55.0, 2.8, 0.8, 2],
      [9.6, 74.6, 1.8, 0.9, 1],
      [-15, 34, 1.6, 0.8, 1],
      [-18, 43, 2.4, 0.9, 2],
      [18, 36, 1.5, 0.8, 2],
      [22, 43, 2.2, 0.9, 1],
      [-14, 24.5, 1.0, 0.8, 1],
    ]) {
      if (z < 41) rock(x, z, r, { kind, sy, bed: r > 1 });
      else {
        // (farther off a plainer one does, and all of them are one thing to draw)
        eu.set(Q(-0.12, 0.12), Q(0, 6.3), Q(-0.12, 0.12));
        M4.compose(V(x, hl(x, z) - r * 0.12, z), qt.setFromEuler(eu), V(r * Q(0.85, 1.2), r * sy, r * Q(0.85, 1.2)));
        afar.push([M4.clone(), kind > 1]);
      }
    }
    g.add(rock.afar(afar));
    rock.done();
    const list = [];
    for (let i = 0; i < 190; i++) {
      const x = Q(-18, 24),
        z = Q(22, 60),
        s = Q(0.04, 0.125); // (a bigger one has four times the faces)
      if (!clear(x, z, i % 5 ? 3.0 : 2.2)) continue;
      qt.setFromEuler(eu.set(Q(-0.25, 0.25), Q(0, 6.3), Q(-0.25, 0.25)));
      list.push(M4.compose(V(x, hl(x, z) - s * 0.12, z), qt, V(s, s * Q(0.55, 0.85), s * Q(0.7, 1.2))).clone());
    }
    rock.stones(list);
  }
  L.heaped(g, mSand);
  return hl;
}

// The road's painting, `ACROSS` wide and twice as long: earth beaten hard by wheels and feet, darker than the sand. Two ruts that wander, an older
// pair that leaves them and comes back, the prints of beasts between, stones thrown out to its sides, and sand in over all of it
const track = () => {
  const c = document.createElement('canvas'),
    w = (c.width = 512),
    h = (c.height = 1024),
    g = c.getContext('2d'),
    r = rng(1409),
    Q = (a, b) => a + r() * (b - a),
    m = w / ACROSS, // a metre of it
    SAND = (a) => `rgba(198,176,144,${a})`;
  g.fillStyle = SAND(1);
  g.fillRect(0, 0, w, h);
  // (all of it comes round again at its ends)
  const blot = (x, y, a, b, fill) => {
    g.fillStyle = fill;
    for (const dy of [-h, 0, h]) {
      if (y + dy < -b || y + dy > h + b) continue;
      g.beginPath();
      g.ellipse(x, y + dy, a, b, 0, 0, 7);
      g.fill();
    }
  };
  // the bed: many soft patches of it, thinning to its sides, so that it ends nowhere
  for (let i = 0; i < 900; i++) {
    const e = (r() + r() + r() - 1.5) * 1.75;
    blot(
      w / 2 + e * m,
      Q(0, h),
      m * Q(0.15, 0.5),
      m * Q(0.2, 0.8),
      r() < 0.7 ? 'rgba(134,102,70,.085)' : 'rgba(222,196,156,.07)',
    );
  }
  // ruts. `way(v)`: how far to the side the pair of them is at v (0 to 1 along): nothing at the ends, where they go in at the gate
  const W = 2 * PI,
    rut = (way, deep, wide) => {
      for (const s of [-1, 1])
        for (const [dx, lw, fill] of [
          [0, wide * 2.3, `rgba(104,74,50,${0.16 * deep})`],
          [0, wide * 1.4, `rgba(86,60,40,${0.24 * deep})`],
          [-0.035 * s, wide * 0.6, `rgba(66,45,31,${0.3 * deep})`],
          [wide * 0.95 * s, 0.05, `rgba(238,212,170,${0.34 * deep})`],
        ]) {
          // (in short lengths, some of them faint: a rut is deep where the ground was soft)
          g.lineCap = 'butt';
          g.strokeStyle = fill;
          for (let i = 0; i < 128; i++) {
            const v0 = i / 128,
              v1 = (i + 1.06) / 128,
              k = 0.62 + 0.38 * Math.sin(W * 3 * v0 + s + 1) * Math.sin(W * 5 * v0 + 2 * s);
            g.globalAlpha = clamp(k + 0.12, 0.2, 1);
            g.lineWidth = lw * m * (0.86 + 0.2 * Math.sin(W * 7 * v0 + s));
            g.beginPath();
            g.moveTo(w / 2 + (s * 0.93 + dx + way(v0) + 0.025 * Math.sin(W * 9 * v0 + s * 2)) * m, h * (1 - v0));
            g.lineTo(w / 2 + (s * 0.93 + dx + way(v1) + 0.025 * Math.sin(W * 9 * v1 + s * 2)) * m, h * (1 - v1));
            g.stroke();
          }
          g.globalAlpha = 1;
        }
    };
  const main = (v) => 0.17 * Math.sin(W * v) + 0.07 * Math.sin(W * 2 * v) - 0.03 * Math.sin(W * 3 * v);
  rut((v) => main(v) + 0.62 * sm(0.12, 0.36, v) * sm(0.92, 0.6, v), 0.4, 0.13);
  rut(main, 0.72, 0.13);
  // prints: a beast's hooves down the middle and by the side, two and two, and men's between
  for (let i = 0; i < 170; i++) {
    const v = r(),
      x = main(v) + (r() < 0.65 ? Q(-0.55, 0.55) : Q(-2.0, 2.0)),
      y = (1 - v) * h,
      k = Q(0.7, 1.0);
    for (const s of [-1, 1]) blot(w / 2 + (x + s * 0.032 * k) * m, y, 0.03 * k * m, 0.07 * k * m, 'rgba(74,50,34,.3)');
    blot(w / 2 + x * m, y + 0.1 * k * m, 0.06 * k * m, 0.022 * m, 'rgba(240,216,176,.35)');
  }
  // stones, most of them out at the sides where the wheels have thrown them
  for (let i = 0; i < 420; i++) {
    const s = r() < 0.5 ? -1 : 1,
      e = r() < 0.25 ? Q(-0.6, 0.6) : s * Q(1.25, 2.7),
      a = Q(0.012, 0.045) * m,
      x = w / 2 + e * m,
      y = Q(0, h);
    blot(x + 0.8, y + 1.1, a * 1.15, a * 0.95, 'rgba(70,48,34,.5)');
    blot(x, y, a, a * 0.8, r() < 0.5 ? 'rgb(206,184,152)' : 'rgb(172,146,116)');
  }
  // sand: in tongues over both sides, lying the way the wind goes, and in one place thin over the whole of it
  for (let i = 0; i < 420; i++) {
    const s = r() < 0.5 ? -1 : 1,
      e = 2.95 - 1.3 * r() ** 2 - 0.3 * (1 + Math.sin(i * 0.9)) * r();
    blot(w / 2 + s * e * m, Q(0, h), m * Q(0.12, 0.42), m * Q(0.1, 0.5), SAND(Q(0.14, 0.42)));
  }
  for (let i = 0; i < 34; i++) {
    const y = Q(0, h),
      s = r() < 0.7 ? -1 : 1;
    for (let k = 0; k < 10; k++)
      blot(
        w / 2 + s * m * (2.5 - k * 0.2),
        y + k * Q(-2, 7),
        m * 0.36 * (1 - k / 14),
        m * 0.17 * (1 - k / 13),
        SAND(0.24),
      );
  }
  for (let i = 0; i < 90; i++) {
    const x = Q(0.1, 0.9);
    blot(
      x * w,
      h * (0.62 + 0.03 * Math.sin(x * 9)) + m * Q(-0.8, 0.8),
      m * Q(0.3, 0.8),
      m * Q(0.08, 0.26),
      SAND(Q(0.1, 0.24)),
    );
  }
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
