import * as T from 'three';
import { PI, clamp, rng } from '../core/util.js';
import { toon, canvasTex } from '../gfx/materials.js';
import { ON_GROUND } from '../gfx/decals.js';

// What the land outside a gate is made of, the forecourt's (gateland.js) and the waystation's (wayland.js): sand heaped up, a road without an
// edge, dry grass and scrub. Each place has its own sheet of ground (`openSheet`, front.js), and lays these on it.

// Sand with the wind's ripples in it, five metres of it to a side: long crests that wander, join and die out, lit on one side
let RIPPLES = null;
export const rippled = () => {
  if (RIPPLES) return RIPPLES;
  RIPPLES = canvasTex(256, (g, n) => {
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
  RIPPLES.repeat.set(7 / 5, 7 / 5); // (on a sheet of openSheet's, whose painting is seven metres wide)
  return RIPPLES;
};

export const ACROSS = 7.2; // how wide a road's painting is, in metres (and it is twice as long)
const V = (x, y, z) => new T.Vector3(x, y, z);

// `hl(x, z)`: how high the ground is; `tint(x, z, c)`: its colour there, put into `c`; `q`: the place's own run of random numbers
export const landscape = (hl, tint, q) => {
  const Q = (a, b) => a + q() * (b - a),
    C = new T.Color(),
    UP = V(0, 1, 0);
  const shapeOf = (b, wide = 3) => {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3));
    if (b.nor.length) geo.setAttribute('normal', new T.Float32BufferAttribute(b.nor, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2));
    geo.setAttribute('color', new T.Float32BufferAttribute(b.col, wide));
    geo.setIndex(b.idx);
    if (!b.nor.length) geo.computeVertexNormals();
    return geo;
  };
  const bins = () => ({ pos: [], nor: [], uv: [], col: [], idx: [] });

  // ---- sand heaped up. `heap`: a sheet of it over the points `at(u, v)`: [x, how far above the ground, z]; its rim goes under
  const H = bins();
  const heap = (nu, nv, at) => {
    const s = H.pos.length / 3;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const [x, y, z] = at(i / nu, j / nv);
        H.pos.push(x, hl(x, z) + y, z);
        H.uv.push(x / 7, z / 7);
        tint(x, z, C);
        H.col.push(C.r, C.g, C.b);
        if (i < nu && j < nv) {
          const k = s + j * (nu + 1) + i;
          H.idx.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2);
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
  // (once, when all of it has been heaped: one thing to draw)
  const heaped = (to, mSand) => {
    const m = new T.Mesh(shapeOf(H), mSand);
    m.receiveShadow = true;
    to.add(m);
    return m;
  };

  // ---- a road along these points, of a painting `ACROSS` wide. Its outer edges are clear, so that it has none. It lies
  // level: the land is made level along it
  const road = (to, line, map, mSand, n = 120) => {
    const cv = new T.CatmullRomCurve3(line.map(([x, z]) => V(x, 0, z))),
      L = cv.getLength(),
      pts = cv.getSpacedPoints(n),
      ACR = [-3.6, -2.9, 0, 2.9, 3.6],
      b = bins();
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
        b.pos.push(x, 0.012, z);
        b.nor.push(0, 1, 0);
        b.uv.push(0.5 + s / ACROSS, ((i / n) * L) / (ACROSS * 2));
        tint(x, z, C).multiplyScalar(1.1);
        b.col.push(Math.min(C.r, 1), Math.min(C.g, 1), Math.min(C.b, 1), k % 4 ? 1 : 0);
        if (i < n && k < 4) {
          const j = i * 5 + k;
          b.idx.push(j, j + 5, j + 1, j + 1, j + 5, j + 6);
        }
      });
    }
    const mRoad = toon(0xffffff, {
      map,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    });
    mRoad.gradientMap = mSand.gradientMap;
    const m = new T.Mesh(shapeOf(b, 4), mRoad);
    m.receiveShadow = true;
    m.renderOrder = ON_GROUND.worn;
    to.add(m);
    return mRoad;
  };

  // ---- what grows: points gathered in a bin, and drawn as one thing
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
  // one blade: three narrow faces with no bottom. It takes the light as the ball of them does (`n`), dark at its root (`ROOT`, `TIP`: set first)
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
  const tuft = (b, x, z, s, [tip, root]) => {
    const y = hl(x, z) - 0.03,
      n = 5 + ((q() * 4) | 0);
    for (let k = 0; k < n; k++) {
      const d = tilt(UP, k * 2.4 + x, Q(0.12, 0.85));
      TIP.set(tip).multiplyScalar(Q(0.8, 1.05));
      ROOT.set(root);
      blade(b, V(x + Q(-0.12, 0.12) * s, y, z + Q(-0.12, 0.12) * s), d, Q(0.4, 0.75) * s, 0.028 * s, d);
    }
  };
  const grown = (b, mat, to, cast = false) => {
    const m = new T.Mesh(shapeOf(b), mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    to.add(m);
    return m;
  };
  return { UP, bins, into, tilt, blade, tuft, grown, ROOT, TIP, heap, mound, heaped, road };
};
