import * as T from 'three';
import { PI, clamp, lerp, rng } from '../core/util.js';
import { toon, TEX, canvasTex, speck } from '../gfx/materials.js';
import { ON_GROUND } from '../gfx/decals.js';
import { FORE, FROAD } from './forecourt.js';
import { lineOff } from './waystation.js';
import { openSheet, rockSet } from './front.js';
import { block as hewn, cut, noise, pole, skin, sm, work } from './craft.js';
import { cart } from './joinery.js';
import { flame } from './flame.js';
import { pennant } from './banner.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The land outside the forecourt's gate (29 Dec 2026, from an audit of it: the road was a black strip, the sand one flat yellow, the trees
// one tree eighteen times, the mesas cut-outs, and nobody lived there). It is seen through the arch of the gate, and from the first steps
// outside it: in the war, and the same evening without it. Nobody walks here: he is stopped at the gate's foot, and the chapter fades.
// The court's own coordinates (x east, z north). What the arch frames is a small farm, whole or burnt, with a butte behind it.
const FARM = [-5.5, 57],
  WAR = 0xdcc8c0; // (what the sand is multiplied by under the smoke: yellow sand under a red sky looked lit from somewhere else)

const bump = (x, z, cx, cz, r) => Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (2 * r * r));
const walls = (x, z) => Math.hypot(Math.max(Math.abs(x) - 13, 0), Math.max(-20 - z, 0, z - 16)); // metres outside the court's walls
const farm = (x, z) => 1 - bump(x, z, FARM[0] - 1, FARM[1] - 4, 8);
const land = (x, z) => {
  const o = lineOff(FROAD, x, z),
    b = walls(x, z),
    k = sm(7, 30, o) * sm(8, 28, b) * sm(6, 28, z) * farm(x, z),
    w = x * 0.062 + z * 0.03 + 0.9 * Math.sin(z * 0.047 + 0.6) + 0.5 * Math.sin(x * 0.031 - z * 0.022);
  return (
    -0.01 -
    0.07 * (1 - sm(0, 1.2, b)) + // (under the court's paving)
    sm(3.4, 9, o) *
      sm(1, 9, b) *
      (0.12 + 0.17 * Math.sin(x * 0.31 + z * 0.13) + 0.12 * Math.sin(z * 0.37 - x * 0.21 + 1)) +
    k * (3.4 * (1 - Math.abs(Math.sin(w))) ** 1.6 + 0.9 * Math.sin(x * 0.024 + 1.2) + 0.5)
  );
};

// The sand's colour at a place, white being the painting's own: greyer in the hollows and by the road, where it is trodden, pale on the crests
const LOW = new T.Color(0xc4ada4),
  MID = new T.Color(0xe9d9d2),
  HIGH = new T.Color(0xfff1e2),
  TROD = new T.Color(0xb7a195),
  tint = (x, z, c) => {
    const blot = 0.5 + 0.5 * Math.sin(x * 0.23 + Math.sin(z * 0.14) * 2) * Math.cos(z * 0.19 - Math.sin(x * 0.11) * 2),
      up = clamp(land(x, z) / 2.6, 0, 1),
      o = lineOff(FROAD, x, z);
    c.copy(LOW)
      .lerp(MID, 0.25 + 0.75 * blot)
      .lerp(HIGH, 0.75 * up);
    return c.lerp(TROD, 0.65 * (1 - sm(2.4, 5.2 + blot * 2, o)));
  };

// Sand with the wind's ripples in it, five metres of it to a side: long crests that wander, join and die out, lit on one side
const rippled = () =>
  canvasTex(256, (g, n) => {
    const r = rng(431),
      W = 2 * PI,
      id = g.createImageData(n, n),
      d = id.data;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const u = i / n,
          v = j / n,
          a =
            0.75 * Math.sin(W * (2 * u + v) + 1) +
            0.5 * Math.sin(W * (3 * u - 2 * v) + 2) +
            0.3 * Math.sin(W * (5 * u + 3 * v)),
          s = Math.sin(W * 17 * v + a * 2.6),
          c = Math.cos(W * 17 * v + a * 2.6),
          m = clamp(0.62 + 0.5 * Math.sin(W * (u - v) + 4) + 0.3 * Math.sin(W * (2 * u + 3 * v)), 0.12, 1), // (where there are any)
          k = 1 + m * (0.085 * c - 0.05 * Math.max(0, -s) ** 3) + (r() - 0.5) * 0.05,
          p = (j * n + i) * 4;
        d[p] = 206 * k;
        d[p + 1] = 182 * k;
        d[p + 2] = 148 * k * (1 - 0.03 * m * c);
        d[p + 3] = 255;
      }
    g.putImageData(id, 0, 0);
    for (let i = 0; i < 90; i++) {
      const x = r() * n,
        y = r() * n,
        s = 0.5 + r() * 1.1;
      g.fillStyle = 'rgba(112,86,62,.4)';
      g.fillRect(x, y, s * 1.6, s);
      g.fillStyle = 'rgba(250,232,198,.4)';
      g.fillRect(x, y - 0.7, s * 1.2, 0.7);
    }
  });

// The road's painting: 7.2 m across and 14.4 along. A causeway of pale stone, laid well and long ago, two ruts worn down it, stones gone from
// its edges, and the sand come in over both sides of it
const ACROSS = 7.2;
const causeway = () => {
  const c = document.createElement('canvas'),
    w = (c.width = 512),
    h = (c.height = 1024),
    g = c.getContext('2d'),
    r = rng(977),
    Q = (a, b) => a + r() * (b - a),
    m = w / ACROSS, // a metre of it
    SAND = (a) => `rgba(192,170,138,${a})`;
  g.fillStyle = 'rgb(192,170,138)';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(128,106,86,.45)';
  g.fillRect(m * 1.75, 0, w - m * 3.5, h); // (the bed the stones lie in)
  const rows = 21,
    dh = h / rows;
  for (let j = 0; j < rows; j++) {
    let x = m * Q(1.15, 1.6);
    const end = w - m * Q(1.15, 1.6);
    while (x < end - m * 0.3) {
      const l = Math.min(m * Q(0.55, 1.05), end - x),
        rim = x < m * 1.9 || x + l > w - m * 1.9;
      if (r() > (rim ? 0.3 : 0.035)) {
        const k = Q(0.82, 1.1),
          q = [
            [x + 3 + Q(0, 3), j * dh + 3 + Q(0, 3)],
            [x + l - 3 - Q(0, 3), j * dh + 3 + Q(0, 3)],
            [x + l - 3 - Q(0, 3), (j + 1) * dh - 3 - Q(0, 3)],
            [x + 3 + Q(0, 3), (j + 1) * dh - 3 - Q(0, 3)],
          ];
        const lay = (dx, dy, fill, grow = 0) => {
          g.fillStyle = g.strokeStyle = fill;
          g.lineJoin = 'round';
          g.lineWidth = 5 + grow;
          g.beginPath();
          q.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](a + dx, b + dy));
          g.closePath();
          g.fill();
          g.stroke();
        };
        lay(1.2, 1.6, 'rgba(84,68,58,.45)');
        lay(-0.8, -1, `rgb(${222 * k},${208 * k},${186 * k})`);
        lay(0.6, 0.8, `rgb(${198 * k},${184 * k},${166 * k})`, -2);
        // (its face: worn hollows, and now and then a crack)
        for (let i = 0; i < 5; i++) {
          g.fillStyle = i % 2 ? 'rgba(96,74,58,.09)' : 'rgba(246,228,196,.12)';
          g.beginPath();
          g.ellipse(x + l * Q(0.2, 0.8), (j + Q(0.25, 0.75)) * dh, l * Q(0.08, 0.26), dh * Q(0.08, 0.22), 0, 0, 7);
          g.fill();
        }
        if (r() < 0.2) {
          g.strokeStyle = 'rgba(78,58,46,.5)';
          g.lineWidth = 1.2;
          g.beginPath();
          g.moveTo(x + l * Q(0.2, 0.8), j * dh + 4);
          g.lineTo(x + l * Q(0.3, 0.7), (j + 0.5) * dh);
          g.lineTo(x + l * Q(0.2, 0.8), (j + 1) * dh - 4);
          g.stroke();
        }
      }
      x += l;
    }
  }
  // the ruts, at a cart's width: darker, and polished down the middle
  for (const s of [-1, 1])
    for (const [wide, fill] of [
      [0.34, 'rgba(84,62,48,.13)'],
      [0.2, 'rgba(84,62,48,.16)'],
      [0.06, 'rgba(244,224,190,.13)'],
    ])
      ((g.fillStyle = fill), g.fillRect(w / 2 + (s * 0.72 - wide / 2) * m, 0, wide * m, h));
  // sand: thick along both edges, in tongues over the stones, and a little of it everywhere
  const drift = (x, y, a, b, k) => {
    g.fillStyle = SAND(k);
    for (const dy of [-h, 0, h]) {
      g.beginPath();
      g.ellipse(x, y + dy, a, b, 0, 0, 7);
      g.fill();
    }
  };
  for (let i = 0; i < 520; i++) {
    const s = r() < 0.5 ? -1 : 1,
      e = 2.75 - 1.15 * r() ** 2.2 - 0.25 * (1 + Math.sin(i * 0.9)) * r();
    drift(w / 2 + s * e * m, Q(0, h), m * Q(0.12, 0.42), m * Q(0.1, 0.55), Q(0.16, 0.5));
  }
  for (let i = 0; i < 44; i++) {
    const y = Q(0, h),
      s = r() < 0.6 ? -1 : 1;
    for (let k = 0; k < 9; k++)
      drift(w / 2 + s * m * (2.2 - k * 0.17), y + k * Q(-3, 5), m * 0.36 * (1 - k / 13), m * 0.2 * (1 - k / 12), 0.22);
  }
  for (let i = 0; i < 170; i++) drift(Q(m, w - m), Q(0, h), m * Q(0.05, 0.3), m * Q(0.03, 0.14), Q(0.1, 0.26));
  // (and in two places it lies right across)
  for (const at of [0.22, 0.71])
    for (let i = 0; i < 70; i++) {
      const x = Q(0.1, 0.9);
      drift(
        x * w,
        h * (at + 0.03 * Math.sin(x * 9)) + m * Q(-0.75, 0.75),
        m * Q(0.3, 0.8),
        m * Q(0.1, 0.34),
        Q(0.1, 0.26),
      );
    }
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

export function buildGateland(kit) {
  const g = new T.Group(),
    war = new T.Group(),
    whole = new T.Group();
  g.position.set(FORE.x, 0, FORE.z);
  g.add(war, whole);
  const q = rng(4177),
    Q = (a, b) => a + q() * (b - a),
    V = (x, y, z) => new T.Vector3(x, y, z),
    UP = V(0, 1, 0),
    C = new T.Color();
  const tinted = (x, z, k = 1) => tint(x, z, C).multiplyScalar(k);

  // ---- the ground, and what is heaped up of it. (It has its own, in place of the sheet the camp and the waystation share.)
  const hl = openSheet(g, land, (x, z, sl, c) => tint(x, z, c), { n: 126, c: [4, 40] }),
    mSand = g.userData.sand;
  mSand.map = rippled();
  mSand.map.repeat.set(7 / 5, 7 / 5);
  {
    const pos = [],
      uv = [],
      col = [],
      idx = [];
    // a sheet of sand over the points `at(u, v)`: [x, how far above the ground, z]; its rim goes under
    const heap = (nu, nv, at) => {
      const s = pos.length / 3;
      for (let j = 0; j <= nv; j++)
        for (let i = 0; i <= nu; i++) {
          const [x, y, z] = at(i / nu, j / nv);
          pos.push(x, hl(x, z) + y, z);
          uv.push(x / 7, z / 7);
          tinted(x, z);
          col.push(C.r, C.g, C.b);
          if (i < nu && j < nv) {
            const k = s + j * (nu + 1) + i;
            idx.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2);
          }
        }
    };
    const mound = (x, z, a, b, h, ry = 0) => {
      const c = Math.cos(ry),
        s = Math.sin(ry),
        p = Q(0, 6);
      heap(9, 4, (u, v) => {
        const t = -u * 2 * PI,
          e = v * (1 + 0.14 * Math.sin(3 * t + p) + 0.1 * Math.sin(5 * t + 2 * p)),
          lx = Math.cos(t) * e * a,
          lz = Math.sin(t) * e * b;
        return [x + lx * c + lz * s, h * (1 - v * v) ** 1.4 - 0.05 * v ** 4, z - lx * s + lz * c];
      });
    };
    // over the edges of the road: longer than they are wide, and lying the way the wind goes, a little across it
    for (const [x, z, a, b, h] of [
      [-2.7, 22.4, 1.0, 2.0, 0.12],
      [2.9, 25.6, 1.2, 2.6, 0.16],
      [-2.3, 28.8, 1.5, 2.4, 0.15],
      [3.3, 33.4, 1.3, 2.2, 0.17],
      [-1.8, 37.4, 1.7, 2.8, 0.2],
      [4.7, 41.4, 1.4, 2.4, 0.18],
      [0.4, 45.4, 1.5, 2.9, 0.2],
      [8.6, 51.4, 1.7, 2.6, 0.2],
      [8.2, 57.6, 1.6, 2.8, 0.22],
    ])
      mound(x, z, a, b, h, Q(-0.15, 0.35));
    g.userData.mound = mound;
    // banked against the foot of the walls, either side of the gate
    for (const s of [-1, 1])
      heap(18, 5, (u, v) => {
        const x = s * lerp(s > 0 ? 4.4 : 13.6, s > 0 ? 13.6 : 4.4, u),
          k = 0.55 + 0.25 * Math.sin(x * 0.9) + 0.2 * Math.sin(x * 2.1 + 1),
          far = 0.9 + 1.5 * k;
        return [x, (1 - v) ** 1.7 * 0.62 * k * sm(4.3, 5.8, Math.abs(x)) - 0.05 * v ** 4, 15.4 + v * far];
      });
    g.userData.heaped = () => {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const m = new T.Mesh(geo, mSand);
      m.receiveShadow = true;
      g.add(m);
    };
  }

  // ---- the road: a ribbon along FROAD that starts where the court's paving ends. Its outer edges are clear, so that it has none
  let mRoad;
  {
    const cv = new T.CatmullRomCurve3(FROAD.map(([x, z]) => V(x, 0, z))),
      n = 120,
      L = cv.getLength(),
      pts = cv.getSpacedPoints(n),
      ACR = [-3.6, -2.9, 0, 2.9, 3.6],
      pos = [],
      nor = [],
      uv = [],
      col = [],
      idx = [];
    for (let i = 0; i <= n; i++) {
      const p = pts[i],
        a = pts[Math.max(0, i - 1)],
        c = pts[Math.min(n, i + 1)],
        l = Math.hypot(c.x - a.x, c.z - a.z),
        rx = (c.z - a.z) / l,
        rz = -(c.x - a.x) / l;
      ACR.forEach((s, k) => {
        const x = p.x + rx * s,
          z = p.z + rz * s;
        pos.push(x, 0.012, z);
        nor.push(0, 1, 0);
        uv.push(0.5 + s / ACROSS, ((i / n) * L) / (ACROSS * 2));
        tinted(x, z, 1.1);
        col.push(Math.min(C.r, 1), Math.min(C.g, 1), Math.min(C.b, 1), k % 4 ? 1 : 0);
        if (i < n && k < 4) {
          const j = i * 5 + k;
          idx.push(j, j + 5, j + 1, j + 1, j + 5, j + 6);
        }
      });
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 4));
    geo.setIndex(idx);
    mRoad = toon(0xffffff, {
      map: causeway(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    mRoad.gradientMap = mSand.gradientMap;
    const m = new T.Mesh(geo, mRoad);
    m.receiveShadow = true;
    m.renderOrder = ON_GROUND.worn;
    g.add(m);
  }

  // ---- Joshua trees and dry scrub. Two shapes near the gate (bark, leaves), which cast, and two farther off, plainer, which do not.
  const bins = () => ({ pos: [], nor: [], uv: [], col: [], idx: [] }),
    NEAR = { bark: bins(), leaf: bins() },
    FAR = { bark: bins(), leaf: bins() },
    CROP = bins(), // (the farm's field, and what the war left of it)
    STUBBLE = bins();
  const into = (b, p, n, u, v, c) => {
    b.pos.push(p.x, p.y, p.z);
    b.nor.push(n.x, n.y, n.z);
    b.uv.push(u, v);
    b.col.push(c.r, c.g, c.b);
  };
  const tilt = (dir, az, ang) => {
    const u = V(dir.z, 0, -dir.x);
    if (u.lengthSq() < 1e-4) u.set(1, 0, 0);
    u.normalize();
    const v = V(0, 0, 0).crossVectors(dir, u);
    return dir
      .clone()
      .multiplyScalar(Math.cos(ang))
      .addScaledVector(u, Math.cos(az) * Math.sin(ang))
      .addScaledVector(v, Math.sin(az) * Math.sin(ang));
  }; // `ang` off `dir`, round it by `az`
  // one blade: three narrow faces with no bottom. It takes the light as the ball of them does (`n`), dark at its root
  const ROOT = new T.Color(),
    TIP = new T.Color();
  const blade = (b, p, dir, len, w, n) => {
    const s = b.pos.length / 3,
      side = tilt(dir, q() * 6.3, PI / 2),
      over = V(0, 0, 0).crossVectors(dir, side);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * 2 * PI,
        o = side
          .clone()
          .multiplyScalar(Math.cos(a) * w)
          .addScaledVector(over, Math.sin(a) * w * 0.55);
      into(b, p.clone().add(o), n, 0, 0, ROOT);
    }
    into(b, p.clone().addScaledVector(dir, len), n, 0, 0, TIP);
    b.idx.push(s, s + 1, s + 3, s + 1, s + 2, s + 3, s + 2, s, s + 3);
  };
  const BARK = new T.Color(0x9a8672),
    SHAG = new T.Color(0xb39a6e),
    GREY = new T.Color(0xa79c90),
    GREENS = [0x6b7b46, 0x7d8a4c, 0x59704a, 0x8a9152];
  const joshua = (x, z, h, o = {}) => {
    const { to = FAR, forks = 2, lean = 0.1, dead = false, wide = 1 } = o,
      fine = to === NEAR,
      sides = fine ? 9 : 5,
      steps = fine ? 5 : 3,
      green = new T.Color(GREENS[(q() * 4) | 0]);
    const limb = (p, dir, len, rad, depth, foot) => {
      const b = to.bark,
        s = b.pos.length / 3,
        rise = dead ? 0.1 : foot ? 0.05 : 0.3,
        ph = q() * 6;
      const place = (t) =>
          p
            .clone()
            .addScaledVector(dir, len * t)
            .addScaledVector(UP, rise * len * t * t),
        way = (t) =>
          dir
            .clone()
            .addScaledVector(UP, 2 * rise * t)
            .normalize();
      for (let i = 0; i <= steps; i++) {
        const t = i / steps,
          c = place(t),
          d = way(t),
          u = tilt(d, 0, PI / 2),
          v = V(0, 0, 0).crossVectors(d, u),
          r =
            rad *
            (1 - 0.2 * t) *
            (foot ? 1 + 0.9 * Math.exp(-t * 7) : 1) *
            (1 + 0.07 * Math.sin(i * 2.6 + ph)) *
            (dead && !depth && i === steps ? 0.3 : 1);
        C.copy(BARK).lerp(
          dead ? GREY : SHAG,
          dead ? 0.9 : clamp((foot ? 0 : 0.45) + (depth ? 0 : 0.35) + 0.2 * t, 0, 1),
        );
        C.multiplyScalar(foot ? 0.72 + 0.28 * sm(0, 0.5, t) : 1);
        for (let j = 0; j <= sides; j++) {
          const a = (j / sides) * 2 * PI,
            k = r * (1 + 0.08 * Math.sin(a * 3 + ph + i)),
            n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
          into(b, c.clone().addScaledVector(n, k), n, (j / sides) * 2, t * len * 0.8 + ph, C);
          if (i < steps && j < sides) {
            const m = s + i * (sides + 1) + j;
            b.idx.push(m, m + 1, m + sides + 1, m + 1, m + sides + 2, m + sides + 1);
          }
        }
      }
      const e = place(1),
        d = way(1);
      if (!depth) {
        if (dead) return;
        // a ball of blades, and under it the dead ones, hanging back along the arm
        const many = fine ? 40 : 20,
          w = fine ? 0.036 : 0.06,
          size = lerp(0.8, 1.1, q()) * (0.8 + h * 0.05);
        for (let i = 0; i < many; i++) {
          const o2 = tilt(d, i * 2.4, Math.acos(1 - 1.35 * ((i + 0.5) / many)));
          C.copy(green).lerp(HIGH, 0.12 + 0.3 * q());
          TIP.copy(C);
          ROOT.copy(green).multiplyScalar(0.45);
          blade(to.leaf, e, o2, Q(0.4, 0.66) * size, w, o2.clone().addScaledVector(UP, 0.35).normalize());
        }
        for (let i = 0, k = fine ? 18 : 8; i < k; i++) {
          const o2 = tilt(d, i * 2.4 + 1, Q(2.1, 2.7));
          TIP.copy(SHAG).multiplyScalar(Q(0.7, 1));
          ROOT.copy(SHAG).multiplyScalar(0.5);
          blade(
            to.leaf,
            place(Q(0.72, 1)),
            o2,
            Q(0.26, 0.42) * size,
            w,
            o2.clone().addScaledVector(UP, 0.6).normalize(),
          );
        }
        return;
      }
      const n = q() < 0.28 ? 3 : 2,
        a0 = Q(0, 6.3);
      for (let k = 0; k < n; k++) {
        const d2 = tilt(d, a0 + (k / n) * 2 * PI + Q(-0.5, 0.5), Q(0.45, 0.95) * wide);
        d2.y += 0.15;
        // (an arm forks again, or it does not: no two sides of a tree are alike)
        limb(e, d2.normalize(), len * Q(0.5, 0.85) * (foot ? 0.9 : 1), rad * Q(0.66, 0.8), q() < 0.24 ? 0 : depth - 1);
      }
    };
    const a = Q(0, 6.3);
    limb(
      V(x, hl(x, z) - 0.12, z),
      V(Math.sin(a) * lean, 1, Math.cos(a) * lean).normalize(),
      h * (forks ? Q(0.32, 0.42) : 0.8),
      forks ? h * 0.044 + 0.03 : 0.1,
      forks,
      true,
    );
    if (!o.bare) g.userData.mound(x, z, 0.5 + h * 0.16, 0.45 + h * 0.12, 0.1 + h * 0.025, a);
  };
  // in families, the old one and what has come up round it, with open sand between them
  const near = { to: NEAR };
  joshua(12.2, 25.4, 6.0, { ...near, forks: 3, lean: 0.12 });
  joshua(14.6, 28.4, 2.9, { ...near, forks: 1 });
  joshua(11.2, 29.4, 1.3, { ...near, forks: 0 });
  joshua(-10.4, 23.4, 4.9, { ...near, forks: 2, lean: 0.22, wide: 1.2 });
  joshua(-12.4, 25.8, 1.6, { ...near, forks: 0, lean: 0.2 });
  joshua(17.5, 23.5, 3.6, { ...near, forks: 2, dead: true, lean: 0.2 });
  for (const [x, z, h, forks, o] of [
    [-19, 38, 6.4, 3, { wide: 1.15 }],
    [-21.6, 40.2, 3.4, 1],
    [-16.8, 41.4, 1.5, 0],
    [13.4, 42.6, 5.6, 2, { lean: 0.2 }],
    [15.4, 40.4, 2.2, 1],
    [16.8, 44.4, 1.2, 0],
    [27, 38, 4.4, 2, { dead: true, lean: 0.25 }],
    [3, 69.5, 5.4, 3],
    [6, 71.5, 3.0, 1],
    [25, 58, 6.6, 3, { wide: 1.2 }],
    [28.4, 56.2, 3.6, 2],
    [23.2, 55, 1.6, 0],
    [-30, 27, 5.2, 2],
    [-32.5, 29.5, 2.6, 1],
    [-27, 62, 5.6, 3],
    [44, 63, 5.4, 2],
    [47, 60, 2.8, 1],
    [30, 84, 6.0, 3],
    [34, 27, 5.0, 2],
    [37, 29.5, 1.8, 0],
  ])
    joshua(x, z, h, { forks, bare: z > 50, ...o });
  // scrub: thick in the hollows and at the foot of things, thin elsewhere; and the farm's field, in rows
  const HAY = [0xcdb47c, 0x7e6a48],
    GREEN = [0x9aa05c, 0x59603a],
    BURNT = [0x4a3a30, 0x1c1512];
  const tuft = (x, z, s, [tip, root], to = FAR.leaf) => {
    const y = hl(x, z) - 0.03,
      n = 5 + ((q() * 4) | 0);
    for (let k = 0; k < n; k++) {
      const d = tilt(UP, k * 2.4 + x, Q(0.12, 0.85));
      TIP.set(tip).multiplyScalar(Q(0.8, 1.05));
      ROOT.set(root);
      blade(to, V(x + Q(-0.12, 0.12) * s, y, z + Q(-0.12, 0.12) * s), d, Q(0.4, 0.75) * s, 0.028 * s, d);
    }
  };
  const clear = (x, z, r) => lineOff(FROAD, x, z) > r && walls(x, z) > 1.4;
  for (let i = 0; i < 26; i++) {
    const cx = Q(-34, 42),
      cz = Q(19, 66);
    for (let k = 0, n = 3 + q() * 7; k < n; k++) {
      const x = cx + Q(-2.2, 2.2),
        z = cz + Q(-1.6, 1.6);
      if (clear(x, z, 3.3) && bump(x, z, FARM[0] - 1, FARM[1] - 6, 6) < 0.4)
        tuft(x, z, Q(0.5, 1.25), q() < 0.3 ? GREEN : HAY);
    }
  }
  for (const [x, z] of [
    [-3.6, 21.6],
    [-4.1, 22.3],
    [3.5, 23.2],
    [4.3, 24.0],
    [-3.4, 33.6],
    [4.4, 35.2],
    [5.2, 17.0],
    [-5.6, 17.2],
    [8.2, 16.9],
  ])
    tuft(x, z, Q(0.5, 0.9), q() < 0.4 ? GREEN : HAY);
  for (let r = 0; r < 6; r++)
    for (let x = FARM[0] - 6.4; x < FARM[0] + 3.6; x += 0.62) {
      const z = FARM[1] - 11.8 + r * 1.15;
      tuft(x, z, Q(0.75, 1.05), GREEN, CROP);
      if (q() < 0.6) tuft(x, z, Q(0.3, 0.6), BURNT, STUBBLE);
    }
  {
    const shag = canvasTex(128, (c, n) => {
        const t = rng(771);
        speck(c, n, [214, 206, 192], 26, t);
        for (let i = 0; i < 260; i++) {
          c.fillStyle = `rgba(0,0,0,${0.1 + t() * 0.3})`;
          c.fillRect(t() * n, t() * n, 1 + t() * 1.6, 8 + t() * 26);
        }
        for (let i = 0; i < 60; i++) {
          c.fillStyle = 'rgba(255,255,255,.25)';
          c.fillRect(t() * n, t() * n, 1, 6 + t() * 14);
        }
      }),
      mBark = toon(0xffffff, { map: shag, vertexColors: true }),
      mLeaf = toon(0xffffff, { vertexColors: true });
    for (const [b, mat, cast, to] of [
      [NEAR.bark, mBark, true, g],
      [NEAR.leaf, mLeaf, true, g],
      [FAR.bark, mBark, false, g],
      [FAR.leaf, mLeaf, false, g],
      [CROP, mLeaf, false, whole],
      [STUBBLE, mLeaf, false, war],
    ]) {
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(b.nor, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2));
      geo.setAttribute('color', new T.Float32BufferAttribute(b.col, 3));
      geo.setIndex(b.idx);
      const m = new T.Mesh(geo, mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      to.add(m);
    }
  }

  // ---- rock, half buried, and loose stones: the other deserts' (front.js). Two shapes of it only: each is another thing to draw
  {
    const rock = rockSet(g, hl, q, () => {}),
      M4 = new T.Matrix4(),
      qt = new T.Quaternion(),
      eu = new T.Euler();
    for (const [x, z, r, sy, kind] of [
      [6.2, 30.2, 0.75, 0.7, 1],
      [7.2, 31.4, 0.4, 0.8, 1],
      [-7.6, 31.0, 1.1, 0.75, 2],
      [-9.4, 32.0, 0.6, 0.9, 1],
      [-6.6, 32.4, 0.35, 0.8, 1],
      [14.6, 32.8, 1.7, 0.8, 2],
      [16.8, 34.0, 1.0, 1.0, 1],
      [9.4, 38.6, 0.6, 0.8, 1],
      [-15.6, 29.6, 1.5, 0.7, 2],
      [-25, 34, 2.4, 0.9, 1],
      [-28, 36, 1.4, 0.8, 2],
      [21, 48, 2.2, 0.9, 1],
      [23.6, 50, 1.3, 0.8, 2],
      [31, 47, 3.0, 0.8, 2],
      [-22, 53, 2.6, 0.9, 2],
      [-24, 56, 1.6, 1.0, 1],
      [14, 66, 2.0, 0.9, 1],
      [-14, 70, 3.2, 0.9, 1],
      [-10, 73, 2.0, 0.8, 2],
      [24, 20.5, 1.2, 0.8, 1],
      [-20, 20, 0.9, 0.7, 2],
      [38, 52, 2.6, 1.0, 1],
    ])
      rock(x, z, r, { kind, sy, bed: r > 1, shade: z < 36 });
    rock.done();
    const list = [];
    for (let i = 0; i < 210; i++) {
      const x = Q(-30, 34),
        z = Q(17, 56),
        s = Q(0.04, 0.2) * (q() < 0.15 ? 1.6 : 1);
      if (!clear(x, z, i % 5 ? 3.0 : 2.2)) continue;
      qt.setFromEuler(eu.set(Q(-0.25, 0.25), Q(0, 6.3), Q(-0.25, 0.25)));
      list.push(M4.compose(V(x, hl(x, z) - s * 0.12, z), qt, V(s, s * Q(0.55, 0.85), s * Q(0.7, 1.2))).clone());
    }
    rock.stones(list);
  }

  // ---- mesas (waystation.js): near enough to be seen through the haze, and a low ridge before them. Two things to draw, north and south
  for (const list of [
    [
      [-23, 80, 6, 18, { sx: 0.85, ry: 1.1 }],
      // (the ridge: four of them run together, or its top is one ruled line across the arch)
      [-15, 100, 6, 5.5, { sx: 1.7, ry: 0.2 }],
      [-3, 97, 4.6, 8.6, { sx: 1.3, ry: 0.5, tilt: 0.22, ta: 4.6 }],
      [7, 99, 5.5, 6.4, { sx: 1.5, ry: -0.2 }],
      [17, 98, 3.2, 9.6, { ry: 0.9 }],
      [34, 98, 13, 17, { sx: 1.5, ry: -0.3, tilt: 0.2, ta: 2 }],
      [-46, 62, 9, 14, { sx: 1.3, ry: 0.5 }],
      [-58, 38, 6, 11, { sx: 0.9 }],
      [68, 50, 11, 17, { sx: 1.3, ry: 0.4 }],
      [60, 22, 5, 9, { sx: 1.2, ry: 2 }],
    ],
    [
      [-74, 0, 12, 15, { sx: 1.4, ry: 1.4 }],
      [80, -14, 12, 18, { sx: 1.2 }],
      [-34, -86, 14, 19, { sx: 1.5, ry: 0.6 }],
      [44, -88, 13, 16, { sx: 1.7, tilt: 0.2, ta: 0.5 }],
    ],
  ]) {
    const made = new T.Group();
    kit.into(made, () => list.forEach((l) => kit.mesa(...l)));
    const m = new T.Mesh(
      mergeGeometries(
        made.children.map((c) => {
          c.updateMatrix();
          return c.geometry.applyMatrix4(c.matrix);
        }),
      ),
      made.children[0].material,
    );
    g.add(m);
  }

  // ---- those who live by the road. The farm: a mud house and its yard wall, a field before it, two cypresses
  const [fx, fz] = FARM,
    fy = hl(fx, fz) - 0.08;
  const MUD = 0xd9bd97,
    STONE = 0xcdb89c;
  // a dry wall along a line of points: heaped stones, no two lengths of it alike; `gone` where it has been thrown down
  const dry = (W, pts, { h = 0.85, seed = 1, gone = () => 0 } = {}) => {
    const n1 = noise(seed * 7 + 1, 11),
      cv = new T.CatmullRomCurve3(
        pts.map(([x, z]) => V(x, 0, z)),
        false,
        'catmullrom',
        0.05,
      ),
      L = cv.getLength(),
      n = Math.round(L / 0.36);
    const P = cv.getSpacedPoints(n);
    const PROF = [
      [-0.34, -0.15, 0.6],
      [-0.27, 0.5, 0.9],
      [-0.17, 0.97, 1.1],
      [0.17, 0.97, 1.1],
      [0.27, 0.5, 0.9],
      [0.34, -0.15, 0.6],
    ];
    W.put(
      'stone',
      skin(n, 5, (u, v, i, j) => {
        const p = P[i],
          a = P[Math.max(0, i - 1)],
          c = P[Math.min(n, i + 1)],
          l = Math.hypot(c.x - a.x, c.z - a.z),
          [s, y, k] = PROF[j],
          r = n1(i * 0.9, j * 1.7),
          lie = gone(i / n),
          o = (s + 0.08 * r) * (1 + 0.6 * lie),
          x = p.x + (-(c.z - a.z) / l) * o,
          z = p.z + ((c.x - a.x) / l) * o;
        return [
          x,
          hl(p.x, p.z) + y * h * (1 - 0.75 * lie) * (1 + 0.28 * n1(i * 0.7 + 9, 3)),
          z,
          i * 0.36,
          j * 0.3,
          k * (0.86 + 0.24 * (0.5 + 0.5 * n1(i * 1.9, j * 2.3 + 5))),
        ];
      }),
      { tint: STONE },
    );
  };
  const field = [
    [fx + 4.6, fz - 4.4],
    [fx + 4.9, fz - 12.6],
    [fx - 7.4, fz - 13.2],
    [fx - 7.6, fz - 4.2],
  ];
  const milestone = (W, x, z, ry, lean = 0) =>
    W.at(
      x,
      hl(x, z) - 0.15,
      z,
      ry,
      () => {
        const o = [
          [-0.24, 0],
          [0.24, 0],
          [0.22, 0.85],
          [0.15, 1.04],
          [0, 1.12],
          [-0.15, 1.04],
          [-0.22, 0.85],
        ];
        W.put('stone', cut(o, 0.2, 0.02), { at: [0, 0, -0.1], tint: 0xa8957c });
        for (const [y, w] of [
          [0.84, 0.2],
          [0.74, 0.26],
          [0.64, 0.14],
        ])
          W.seen(() => W.put('stone', hewn(w, 0.035, 0.012, 0.002), { at: [0, y, 0.104], tint: 0x5e4c40 })); // (cut in it: how far it is)
      },
      0,
      lean,
    );
  // a house of mud: its walls lean in, its beams stick out of them, and there is a parapet round the roof
  const wallOf = (W, w, h, d, o) => W.put('stone', hewn(w, h, d, 0.07, 1.4), { tint: MUD, ...o });
  const soot = (from) => (p, c) => c.multiplyScalar(lerp(1, 0.2, sm(from, from + 1.6, p.y - fy)));
  {
    const W = work();
    // evening: whole, somebody at home
    W.at(fx, fy, fz, 0.22, () => {
      wallOf(W, 6.4, 3.0, 4.2, { at: [0, 1.5, 0] });
      wallOf(W, 6.6, 0.3, 4.4, { at: [0, 3.05, 0], tint: 0xe4cba6 });
      wallOf(W, 3.2, 4.5, 3.2, { at: [-2.2, 2.25, 0.9] });
      wallOf(W, 3.4, 0.3, 3.4, { at: [-2.2, 4.55, 0.9], tint: 0xe4cba6 });
      for (let i = 0; i < 6; i++)
        W.put('wood', pole(V(-0.2 + i * 0.62, 2.72, -2.4), V(-0.2 + i * 0.62, 2.72, -2.0), 0.07, 0.07, 6), {
          tint: 0x7a5b3f,
        });
      W.seen(() => {
        W.put('wood', hewn(0.95, 1.9, 0.08, 0.01), { at: [1.1, 0.98, -2.1], tint: 0x5c7a7c }); // a blue door
        W.put('stone', hewn(0.6, 0.7, 0.06, 0.01), { at: [2.4, 1.6, -2.1], tint: 0x33241c });
      });
      // a shelter of poles and brush on its east side, and the cart left standing by it
      for (const [x, z] of [
        [3.9, -1.6],
        [6.0, -1.7],
        [6.0, 1.4],
      ])
        W.put('wood', pole(V(x, 0, z), V(x, 2.2, z), 0.08, 0.06, 6), { tint: 0x8a6c4c });
      W.put('hemp', hewn(3.2, 0.16, 3.8, 0.05), { at: [4.7, 2.28, -0.1], turn: [0, 0, -0.05], tint: 0xb79a62 });
    });
    W.at(fx + 7.4, hl(fx + 7.4, fz - 1.4), fz - 1.4, 1.2, () => cart(W, { seed: 7 }));
    dry(W, field, { seed: 3 });
    milestone(W, 3.5, 23.4, -PI / 2 + 0.6);
    g.userData.mound(3.5, 23.4, 0.62, 0.5, 0.16); // (sand at their feet)
    g.userData.mound(7.9, 47.8, 0.62, 0.5, 0.16);
    milestone(W, 7.9, 47.8, -PI / 2 + 0.2);
    W.done(whole, { cast: false });
    // a light in the window
    const lamp = new T.Mesh(
      new T.PlaneGeometry(0.46, 0.56),
      new T.MeshBasicMaterial({ color: new T.Color(1.15, 0.56, 0.2) }),
    );
    const out = V(2.4, 1.6, -2.14).applyAxisAngle(UP, 0.22);
    lamp.position.set(fx + out.x, fy + out.y, fz + out.z);
    lamp.rotation.y = PI + 0.22;
    whole.add(lamp);
  }
  {
    const W = work(),
      B = 0x2a211d;
    // the war: burnt out and burning yet, the roof gone in, the upper room down. (Its front is one wall with the doorway and the broken
    // window in it, dark before the fire: as a row of blocks it was anything but a house)
    const CHAR = 0x8f7660;
    W.at(fx, fy, fz, 0.22, () => {
      const front = [
        [-3.2, -0.3],
        [-1.5, -0.3],
        [-1.5, 2.0],
        [-0.45, 2.0],
        [-0.45, -0.3],
        [3.2, -0.3],
        [3.2, 3.5],
        [2.7, 4.1],
        [2.2, 3.6],
        [1.6, 3.8],
        [1.25, 2.95],
        [0.6, 2.6],
        [0.1, 2.85],
        [-0.5, 2.45],
        [-1.2, 2.6],
        [-1.9, 2.3],
        [-2.05, 1.2],
        [-2.7, 1.2],
        [-2.8, 2.45],
        [-3.2, 2.1],
      ];
      W.put('stone', cut(front, 0.4, 0.05), { at: [0, 0, -1.7], turn: [0, PI, 0], tint: CHAR, paint: soot(0.6) });
      for (const [w, h, d, x, z] of [
        [0.4, 3.0, 1.9, -3.0, -0.8],
        [0.4, 3.9, 2.0, -3.0, 1.3],
        [1.6, 4.3, 0.4, -2.2, 2.1],
        [2.2, 2.4, 0.4, -0.3, 2.0],
        [2.0, 1.5, 0.4, 2.2, 2.0],
        [0.4, 2.1, 2.2, 3.0, -0.7],
        [0.4, 1.0, 1.6, 3.0, 1.2],
      ])
        wallOf(W, w, h, d, { at: [x, h / 2, z], tint: CHAR, paint: soot(h * 0.2) });
      for (const [a, b] of [
        [V(-2.6, 0.2, -1.2), V(0.6, 3.1, 1.6)],
        [V(1.6, 0.1, -1.4), V(0.4, 2.7, 1.8)],
        [V(2.8, 2.3, -1.6), V(1.2, 0.2, 1.0)],
        [V(-1.2, 0.2, 0.4), V(-1.9, 4.4, 1.6)],
      ])
        W.put('wood', pole(a, b, 0.1, 0.06, 6), { tint: B });
      for (const [x, z, h] of [
        [3.9, -1.6, 1.5],
        [6.0, -1.7, 0.8],
        [6.0, 1.4, 2.0],
      ])
        W.put('wood', pole(V(x, 0, z), V(x + 0.15, h, z), 0.08, 0.04, 6), { tint: B });
    });
    dry(W, field, {
      seed: 3,
      gone: (u) => Math.max(sm(0.04, 0.0, Math.abs(u - 0.18) - 0.05), sm(0.04, 0.0, Math.abs(u - 0.52) - 0.07)),
    });
    milestone(W, 3.5, 23.4, -PI / 2 + 0.6, 0.35);
    milestone(W, 7.9, 47.8, -PI / 2 + 0.2);
    W.done(war, { cast: false });
    const glow = new T.Sprite(
      new T.SpriteMaterial({
        map: TEX.glow,
        color: new T.Color(1.2, 0.4, 0.1),
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
        fog: false,
        blending: T.AdditiveBlending,
      }),
    );
    glow.position.set(fx + 0.2, fy + 1.8, fz + 3.4); // (behind the smoke, or it burns the foot of it away)
    glow.scale.set(12, 7.5, 1);
    war.add(glow);
    for (const [x, y, z, h] of [
      [-0.9, 0.3, 0.3, 4.4],
      [1.9, 0.2, 0.2, 3.2],
      [-2.2, 2.6, 0.9, 2.6],
    ])
      war.add(flame(fx + x, fy + y, fz + z, h));
    // its smoke, one painting: a rope of it that leans with the wind, and widens and thins as it goes up
    const plume = canvasTex(
      256,
      (c, n) => {
        const r = rng(58);
        c.clearRect(0, 0, n, n);
        for (let i = 0; i < 150; i++) {
          const u = i / 150,
            wide = n * (0.026 + 0.13 * u),
            x = n * (0.86 - 0.5 * u ** 1.5 + 0.02 * Math.sin(u * 19)) + (r() - 0.5) * wide * 1.7,
            y = n * (0.97 - 0.82 * u),
            gr = c.createRadialGradient(x, y, 0, x, y, wide),
            a = 0.34 * (1 - u) ** 0.8 * Math.min(1, 0.3 + u * 12);
          gr.addColorStop(0, `rgba(255,255,255,${a})`);
          gr.addColorStop(1, 'rgba(255,255,255,0)');
          c.fillStyle = gr;
          c.fillRect(x - wide, y - wide, wide * 2, wide * 2);
        }
      },
      0,
      0,
      255,
    );
    const up = new T.Mesh(
      new T.PlaneGeometry(40, 40),
      new T.MeshBasicMaterial({
        map: plume,
        color: 0x0d0807,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        fog: false,
        side: T.DoubleSide,
      }),
    );
    up.rotation.y = PI;
    up.position.set(fx + 14.6, fy + 20.5, fz + 2.6);
    war.add(up);
  }
  // cypresses by it; the war has left the poles of them
  {
    const mYew = toon(0xffffff, { vertexColors: true }),
      one = (x, z, h) => {
        const geo = new T.LatheGeometry(
            [0.02, 0.5, 0.62, 0.6, 0.48, 0.3, 0.02].map((r, i) => new T.Vector2(r * (h / 6), (i / 6) ** 0.9 * h)),
            9,
          ),
          p = geo.attributes.position,
          col = [];
        for (let i = 0; i < p.count; i++) {
          const y = p.getY(i),
            k = 1 + 0.16 * Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 3 + y * 2.3 + x);
          p.setXYZ(i, x + p.getX(i) * k, hl(x, z) + 0.3 + y, z + p.getZ(i) * k);
          C.set(0x4a5f3c).multiplyScalar(0.7 + 0.5 * (y / h));
          col.push(C.r, C.g, C.b);
        }
        geo.computeVertexNormals();
        geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
        // (and its trunk, down into the ground)
        const foot = new T.CylinderGeometry(0.09, 0.12, 1.5, 6).translate(x, hl(x, z) + 0.55, z),
          brown = new Float32Array(foot.attributes.position.count * 3);
        C.set(0x5c4636);
        for (let i = 0; i < brown.length; i += 3) C.toArray(brown, i);
        foot.setAttribute('color', new T.BufferAttribute(brown, 3));
        return mergeGeometries([geo, foot]);
      },
      stand = [
        [fx - 5.6, fz + 1.2, 7.4],
        [fx - 7.0, fz + 2.6, 5.8],
      ];
    whole.add(new T.Mesh(mergeGeometries(stand.map((s) => one(...s))), mYew));
    const W = work();
    for (const [x, z, h] of stand)
      W.put('wood', pole(V(x, hl(x, z) - 0.1, z), V(x + 0.3, hl(x, z) + h * 0.75, z), 0.13, 0.03, 6), {
        tint: 0x2a211d,
      });
    W.done(war, { cast: false });
  }
  // the realm's pennants, either side of the road before the gate; in the war one is cut down and the other hangs askew
  {
    const poleOf = (W, x, z, h, lx = 0) =>
      W.put('wood', pole(V(x, hl(x, z) - 0.2, z), V(x + lx, hl(x, z) + h, z), 0.07, 0.045, 7), { tint: 0x8a6a48 });
    const A = work(),
      B = work(),
      at = [
        [-3.7, 31],
        [4.5, 29.6],
      ];
    for (const [i, [x, z]] of at.entries()) {
      poleOf(A, x, z, 5.4);
      const f = pennant(2.1, 0.62, { seed: i + 2, wind: 1 });
      f.position.set(x + 0.05, hl(x, z) + 4.95, z);
      f.rotation.y = 0.25;
      whole.add(f);
    }
    A.done(whole);
    poleOf(B, ...at[0], 1.5, 0.1);
    B.put('wood', pole(V(-4.0, 0.1, 31.6), V(-7.2, 0.35, 33.4), 0.06, 0.045, 7), { tint: 0x8a6a48 });
    poleOf(B, ...at[1], 4.9, 1.1);
    const f = pennant(1.5, 0.6, { seed: 5, wind: 0.6 });
    f.position.set(at[1][0] + 1.05, 4.5, at[1][1]);
    f.rotation.z = -0.85;
    war.add(f);
    B.done(war);
  }
  g.userData.heaped();

  // which of the two it is: the sand's colour goes with the light it lies in
  const look = (after) => {
    war.visible = !after;
    whole.visible = !!after;
    for (const m of [mSand, mRoad]) m.color.setHex(after ? 0xffffff : WAR);
  };
  look(false);
  return { group: g, look };
}
