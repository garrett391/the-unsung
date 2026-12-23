import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI, clamp, lerp, rng } from '../core/util.js';
import { TEX, toon } from '../gfx/materials.js';

// Cloth that is looked at close to: a wound head-cloth, a veil, and what is left of it once it is cut, the loose turns of it round
// the neck, and a mantle (Dec 2026, for the one Veiled who is shown without his: actors/halfface.js). Sheets with their own folds,
// the shade of the folds in their vertex colours, and a weave of their own. Metres from the neck's joint, y up, +z the way he
// faces, +x his left.

export const sm = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// A smooth line through [x, y] pairs, in order of x
export const spline = (pts) => {
  const n = pts.length,
    m = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(n - 1, i + 1)];
      return (b[1] - a[1]) / (b[0] - a[0]);
    });
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 1;
    while (x > pts[i][0]) i++;
    const [x0, y0] = pts[i - 1],
      [x1, y1] = pts[i],
      h = x1 - x0,
      t = (x - x0) / h,
      t2 = t * t,
      t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m[i - 1] + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * m[i]
    );
  };
};

// A coarse homespun, 8 cm to a repeat: each thread its own tone, over and under.
const WEAVE = 0.08;
let WT = null;
const weave = () => {
  if (WT) return WT;
  const n = 256,
    th = 52,
    c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d'),
    r = rng(19),
    id = g.createImageData(n, n),
    across = Array.from({ length: th }, () => r()),
    down = Array.from({ length: th }, () => r());
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = (x / n) * th,
        v = (y / n) * th,
        over = (Math.floor(u) + Math.floor(v)) % 2,
        edge = Math.abs(((over ? v : u) % 1) - 0.5) * 2,
        k = 0.86 + 0.13 * (over ? across[Math.floor(v)] : down[Math.floor(u)]) - 0.2 * edge ** 3 - (over ? 0 : 0.035);
      const p = (y * n + x) * 4;
      id.data[p] = id.data[p + 1] = id.data[p + 2] = 255 * k;
      id.data[p + 3] = 255;
    }
  g.putImageData(id, 0, 0);
  WT = new T.CanvasTexture(c);
  WT.wrapS = WT.wrapT = T.RepeatWrapping;
  WT.colorSpace = T.SRGBColorSpace;
  WT.anisotropy = 4; // (8 looks no better, and took a tenth of his close-up to draw)
  return WT;
};

// The game's own four bands (gfx/materials.js) with their edges a little soft: this close, hard ones stair-step.
let RAMP = null;
export const softRamp = () => {
  if (RAMP) return RAMP;
  const n = 128,
    d = new Uint8Array(n),
    V = [70, 135, 205, 255];
  for (let i = 0; i < n; i++) {
    let v = V[0];
    for (let k = 1; k < 4; k++) v = lerp(v, V[k], sm(k / 4 - 0.022, k / 4 + 0.022, (i + 0.5) / n));
    d[i] = v;
  }
  RAMP = new T.DataTexture(d, n, 1, T.RedFormat);
  RAMP.minFilter = RAMP.magFilter = T.LinearFilter;
  RAMP.needsUpdate = true;
  return RAMP;
};
// A toon material whose shade is painted in its vertex colours; `back` is how much of the light its other side gets. (The colours
// are held above nothing: at the rim of a pixel they can run past the end of a thin triangle, and left black specks. And the other
// side is not dark where it is seen edge on: there a pixel of it shows past the back of every fold.)
export function shaded(color, o = {}) {
  const { back = 1, ...rest } = o,
    m = toon(color, { gradientMap: softRamp(), vertexColors: true, ...rest }),
    was = m.onBeforeCompile,
    key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + ' shaded ' + back;
  m.onBeforeCompile = (sh, r) => {
    was.call(m, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <color_fragment>',
      `diffuseColor.rgb *= clamp( vColor, 0.03, 1.0 );
      if ( ! gl_FrontFacing ) diffuseColor.rgb *= mix( 1.0, ${back.toFixed(2)}, smoothstep( 0.05, 0.3, abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ) ) );`,
    );
  };
  return m;
}
// `closed`: cloth whose other side is never seen (wound on him), which is then not drawn.
export const clothMat = (color, rim, closed) =>
  shaded(color, { map: weave(), side: closed ? T.FrontSide : T.DoubleSide, rim, back: 0.3 });

// Torn edges: a line of random heights, 0 to 1, by how far along it (0 to 1). `n`: how many; `soft`: it runs smoothly from each to the next.
const fray = (seed, n = 24, soft) => {
  const r = rng(seed),
    k = Array.from({ length: n }, () => r());
  return (u) => {
    const x = clamp(u, 0, 0.9999) * (n - 1),
      i = x | 0;
    return lerp(k[i], k[i + 1], soft ? sm(0, 1, x - i) : x - i);
  };
};
// A soft pleat, sharp where two meet: 1 on its back, 0 in the crease, one to every unit of x.
const pleat = (x) => Math.pow(Math.abs(Math.cos(PI * x)), 0.75);

// ==== near and far
// Each shape of his has a lighter self, a quarter of the triangles or fewer, on points of its own (`geometry.userData.far`, an index):
// what is drawn of it from a few metres off, and always for its shadow (halfface.js, `hanger`). Both are kept by name: which of the two
// a shape wears at any moment is only how it was last drawn.
export const twoWays = (g, near, far) => {
  g.setIndex(far);
  g.userData.far = g.index;
  g.setIndex(near);
  g.userData.near = g.index;
  return g;
};
// every line from 0 to n, or every `by`th of them and the last
export const lines = (n, by = 1) => [...Array(Math.ceil(n / by)).keys()].map((i) => i * by).concat(n);
// The triangles between the lines I one way and J the other, of points found by `at(i, j, end)` (`end`: on the far side of its strip).
export const quads = (I, J, at, up) => {
  const ix = [];
  for (let i = 1; i < I.length; i++)
    for (let j = 1; j < J.length; j++) {
      const a = at(I[i - 1], J[j - 1], false),
        b = at(I[i], J[j - 1], true),
        c = at(I[i], J[j], true),
        d = at(I[i - 1], J[j], false);
      if (up) ix.push(a, b, c, a, c, d);
      else ix.push(a, d, c, a, c, b);
    }
  return ix;
};
// a whole net of points, A by B
export const net = (g, A, B, up) => {
  const at = (i, j) => i * (B + 1) + j;
  return twoWays(g, quads(lines(A), lines(B), at, up), quads(lines(A, 2), lines(B, 2), at, up));
};
// several shapes as one, and their lighter selves as its lighter self
export const joined = (list) => {
  const g = mergeGeometries(list),
    far = [];
  let n = 0;
  for (const l of list) {
    for (const k of (l.userData.far || l.index).array) far.push(k + n);
    n += l.attributes.position.count;
  }
  return twoWays(g, g.index, far);
};
// a shape, and another, rougher one of the same thing for its lighter self
export const rougher = (near, far) => {
  const g = mergeGeometries([near, far]),
    ix = [...g.index.array],
    n = near.index.count;
  return twoWays(g, ix.slice(0, n), ix.slice(n));
};

// Cloth that bends where he does, as skin does: `of(x, y, z)` gives how much of a point goes with each of the joints it is hung on, in
// their order (halfface.js, `bent`: the first is the one its metres are from). No more than four of them at any one place.
const bends = (g, of) => {
  const p = g.attributes.position,
    ix = new Uint16Array(p.count * 4),
    w = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++)
    of(p.getX(i), p.getY(i), p.getZ(i))
      .map((k, j) => [k, j])
      .sort((a, b) => b[0] - a[0])
      .slice(0, 4)
      .forEach(([k, j], q) => {
        ix[i * 4 + q] = j;
        w[i * 4 + q] = k;
      });
  g.setAttribute('skinIndex', new T.BufferAttribute(ix, 4));
  g.setAttribute('skinWeight', new T.BufferAttribute(w, 4));
  return g;
};

// A sheet of cloth from f(across, down) = [x, y, z, shade, u, v], A by B. `loop`: its first and last lines are the same one. `up`: its
// second way runs up, not down (so its face is still its outside).
const sheet = (A, B, f, { loop, up } = {}) => {
  const pos = [],
    col = [],
    uv = [],
    W = B + 1;
  for (let i = 0; i <= A; i++)
    for (let j = 0; j <= B; j++) {
      const [x, y, z, c, u, v] = f(i / A, j / B),
        dust =
          0.5 +
          0.5 * Math.sin(x * 33 + 1.6 * Math.sin(z * 26 + 1)) * Math.sin(y * 29 + z * 11 + 1.8 * Math.sin(x * 21)); // (the road's, in patches)
      pos.push(x, y, z);
      col.push(
        c * (1 - 0.05 * dust),
        c * lerp(0.93, 1, c) * (1 - 0.1 * dust),
        c * lerp(0.84, 1, c) * (1 - 0.19 * dust),
      ); // (warmer in the folds)
      uv.push(u, v);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  net(g, A, B, up);
  g.computeVertexNormals();
  if (loop) {
    const n = g.attributes.normal,
      a = new T.Vector3(),
      b = new T.Vector3();
    for (let j = 0; j < W; j++) {
      a.fromBufferAttribute(n, j)
        .add(b.fromBufferAttribute(n, A * W + j))
        .normalize();
      n.setXYZ(j, a.x, a.y, a.z);
      n.setXYZ(A * W + j, a.x, a.y, a.z);
    }
  }
  return g;
};

// What it is wound on: his head, and the root of his neck (y, z the middle; rx, ry, rz how far out).
const HOOD = { y: 0.199, z: -0.004, rx: 0.106, ry: 0.108, rz: 0.12 },
  RUFF = { y: -0.05, z: -0.004, rx: 0.196, ry: 0.098, rz: 0.158 },
  THROAT = { y: -0.05, z: 0.005, rx: 0.19, ry: 0.115, rz: 0.166 }; // (the last turn of it: up to his chin)
// A turn of the winding: a strip laid round one of those like a line of latitude, the whole ring then tipped.
//   on (which shape), e (how far up it, radians), w (half its width, radians), t (how thick), lift (off what is under it),
//   tip [fore and aft, to the side], seed, loose (0 wound tight, 1 fallen in folds), seg (into how many it is cut, for a small one).
// `at(a, v, h)` is the place on it at angle a, v across it (-1 its lower edge, 1 its upper), h off the shape.
const strip = ({ on: S, e, w, tip, seed, loose = 0 }) => {
  const q = new T.Quaternion().setFromEuler(new T.Euler(tip[0], 0, tip[1], 'YXZ')),
    p = new T.Vector3();
  return (a, v, h) => {
    const wide = w * (1 + 0.16 * Math.sin(a + seed * 1.7) + 0.08 * Math.sin(a * 3 + seed)),
      la = e + v * wide + 0.03 * (1 + 1.6 * loose) * Math.sin(a * 2 + seed * 3.1),
      k = 1 + h / 0.115;
    p.set(Math.sin(a) * Math.cos(la), Math.sin(la), Math.cos(a) * Math.cos(la)).applyQuaternion(q);
    return [p.x * S.rx * k, S.y + p.y * S.ry * k, S.z + p.z * S.rz * k];
  };
};
// It swells between its edges, which go in under the turns beside it, and is gathered along its length in soft pleats.
const turn = (o) => {
  const { loose = 0 } = o,
    at = strip(o),
    nu = Math.round((PI * 2 * o.on.rx * Math.cos(o.e) * 1.08) / WEAVE),
    nv = (o.w * 2 * 0.12) / WEAVE;
  return sheet(
    o.seg || (loose ? 80 : 62),
    o.seg ? 6 : loose ? 14 : 9,
    (u, j) => {
      const a = u * PI * 2,
        v = j * 2 - 1,
        slip = 1 + 1.3 * loose, // (how far the pleats wander across it)
        fold = pleat(
          lerp(1.5, 2.2, loose) * v +
            Math.sin(a * 2 + o.seed) * 0.25 * slip +
            Math.sin(a * 5 + o.seed * 2.1) * 0.11 * slip +
            Math.sin(a * 3 + o.seed * 0.7) * v * 0.3 * loose,
        ),
        swell = Math.pow(Math.max(0, 1 - v * v), 0.42),
        deep = 0.3 + 0.3 * loose,
        h =
          o.lift +
          o.t * swell * (1 - deep + deep * fold) * (1 + 0.3 * loose * Math.sin(a * 3 + o.seed * 1.3)) -
          0.004 * (1 - swell),
        c = lerp(0.3, 1, Math.pow(swell, 0.8)) * lerp(0.72 - 0.26 * loose, 1, fold);
      return [...at(a, v, h), c, u * nu + o.seed * 0.37, j * nv + o.seed * 0.61];
    },
    { loop: true, up: true },
  );
};
// The dark inside it: from one edge of a turn (v: -1 its lower, looked at from below; 1 its upper, from above) in to a ring, `to(a)`.
const inside = (o, v, to) => {
  const at = strip(o);
  return sheet(
    36,
    2,
    (u, k) => {
      const a = u * PI * 2,
        p = at(a, v, o.lift - 0.005),
        q = to(a);
      return [
        lerp(p[0], q[0], k),
        lerp(p[1], q[1], k),
        lerp(p[2], q[2], k),
        lerp(0.2, 0.04, Math.sqrt(k)) * (v > 0 ? 0.3 : 1),
        u * 6,
        k * 0.4,
      ];
    },
    { up: v > 0 },
  );
};

// The head-cloth: six turns of it crossed over one another, and the crown, its folds drawn in to the middle.
export function turbanG() {
  const crown = sheet(
      42,
      8,
      (u, v) => {
        const a = u * PI * 2,
          la = lerp(PI / 2, -0.1, v),
          fold = pleat((a * 4.5 + 2.4 * v) / PI) * Math.sin(PI * Math.min(1, v * 1.4)),
          k = 1 + (0.004 * fold + 0.004) / 0.115;
        return [
          Math.sin(a) * Math.cos(la) * HOOD.rx * k,
          HOOD.y + Math.sin(la) * HOOD.ry * k,
          HOOD.z + Math.cos(a) * Math.cos(la) * HOOD.rz * k,
          0.5 + 0.45 * fold,
          u * 5,
          v * 2.3,
        ];
      },
      { loop: true },
    ),
    turns = [
      { e: -0.06, w: 0.2, t: 0.014, lift: 0.002, tip: [-0.02, 0.05], seed: 1 },
      { e: 0.2, w: 0.21, t: 0.015, lift: 0.004, tip: [0.02, -0.26], seed: 4 },
      { e: 0.3, w: 0.2, t: 0.015, lift: 0.007, tip: [-0.05, 0.3], seed: 9 },
      { e: 0.6, w: 0.23, t: 0.015, lift: 0.006, tip: [0.04, -0.18], seed: 12 },
      { e: 0.86, w: 0.24, t: 0.015, lift: 0.007, tip: [-0.1, 0.22], seed: 17 },
      { e: 1.14, w: 0.25, t: 0.013, lift: 0.007, tip: [0.1, -0.12], seed: 21 },
    ].map((o) => ({ on: HOOD, ...o }));
  return joined([
    crown,
    inside(turns[0], -1, (a) => [Math.sin(a) * 0.07, 0.212, Math.cos(a) * 0.088]),
    ...turns.map(turn),
  ]);
}

// The veil as he wears it: from under his eyes over the nose, up under the head-cloth at the temples and all the way round, and down
// into what is round his neck. How far out it hangs by height: to the side, before him and behind.
const VX = spline([
    [-0.03, 0.1],
    [0, 0.095],
    [0.05, 0.092],
    [0.09, 0.097],
    [0.125, 0.105],
    [0.155, 0.111],
    [0.21, 0.107],
  ]),
  VF = spline([
    [-0.03, 0.102],
    [0, 0.109],
    [0.05, 0.122],
    [0.09, 0.138],
    [0.121, 0.149],
    [0.14, 0.145],
    [0.16, 0.133],
    [0.21, 0.12],
  ]),
  VB = spline([
    [-0.03, 0.098],
    [0.05, 0.1],
    [0.11, 0.106],
    [0.16, 0.114],
    [0.21, 0.114],
  ]);
// a place on it, `a` round from the front and `s` down it (0 its upper hem, 1 the bottom; under 0 the hem turned in): [x, y, z, shade]
const veilAt = (a, s) => {
  const f = Math.abs(a),
    front = 1 - sm(0.9, 1.8, f),
    top = lerp(0.153, 0.196, sm(0.56, 1.08, f)) + 0.003 * Math.exp(-((a / 0.16) ** 2)),
    d = Math.max(0, s),
    y = lerp(top, -0.03, d) + Math.min(0, s) * 0.05,
    // (it hangs across his face from ear to ear in long folds, and straight down behind)
    across = pleat(4.4 * (d - 0.24 * Math.cos(a * 0.9) * sm(0, 0.5, d)) + 0.22 * Math.sin(a * 3 + 1)),
    fold = lerp(pleat((a * 4.5 + 0.7 * Math.sin(a * 2) + 0.5 * s) / PI), across, front),
    r = 1 / Math.hypot(Math.sin(a) / VX(y), Math.cos(a) / (f < PI / 2 ? VF(y) : VB(y))),
    nose = 0.005 * Math.exp(-((a / 0.2) ** 2)) * Math.exp(-(((y - 0.13) / 0.03) ** 2)),
    k = r + nose + 0.009 * fold * sm(0.02, 0.2, d) + 0.0035 * Math.exp(-((d / 0.05) ** 2)) + Math.min(0, s) * 0.2,
    c = lerp(0.42, 1, fold) * lerp(1, 0.35, sm(0.8, 1, d)) * lerp(1, 0.3, sm(0.168, 0.19, y)) * (s < 0 ? 0.5 : 1);
  return [Math.sin(a) * k, y, Math.cos(a) * k, c];
};
export const veilG = () =>
  sheet(
    64,
    18,
    (u, j) => {
      const a = u * PI * 2 - PI,
        s = j < 0.1 ? (j * 18 - 1.4) * 0.03 : (j * 18 - 2) / 16;
      return [...veilAt(a, s), u * 9, s * 2.5];
    },
    { loop: true },
  );
// The dark close under a thing that lies on the sand: the sun's own shadow falls to one side of it, and from near by it hung in the air.
export const shadeOf = (w, h) =>
  new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({
      map: TEX.shadow,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
    }),
  );
// The front of it, as the cut takes it off him: its own middle at the origin (`mid`: where that is from the joint of his neck while
// it is on him). `fly(k, t, w)`: k from 0, the shape it had on his face, to 1, a torn rag; its waves by the time t, w how strong.
export function scrapOf(mat) {
  const l = fray(51),
    r = fray(57),
    e = fray(63),
    A = 18,
    B = 20,
    g = sheet(A, B, (i, s) => [
      0,
      0,
      0,
      lerp(0.42, 0.95, pleat(i * 1.6 + s * 1.1 + 0.2 * Math.sin(s * 9))),
      i * 2.6,
      s * 2.6,
    ]),
    p = g.attributes.position,
    c = g.attributes.color,
    pale = c.array.slice(),
    m = new T.Mesh(g, mat),
    under = shadeOf(0.62, 0.74); // (once it is down)
  under.position.set(0.015, -0.02, -0.008);
  under.frustumCulled = false;
  m.add(under);
  m.castShadow = true;
  m.frustumCulled = false;
  m.mid = new T.Vector3(-0.02, 0.07, 0.1);
  m.fly = (k, t, w = 1) => {
    // (in the air it opens out, and is never flat: it bellies, whips from its free end, and turns a little round its length; and down,
    // the air gone out of it, it is a strip of cloth let fall: gathered at its middle, its folds running out from there to two ends that
    // lie open on the sand. It was a heap of ridges first, and a few metres off that was a pale stone)
    const down = k * sm(0.6, 0.3, w);
    under.visible = down > 0;
    under.material.opacity = 0.75 * down;
    for (let i = 0; i <= A; i++)
      for (let j = 0; j <= B; j++) {
        const u = (i / A) * 2 - 1,
          s = j / B,
          side = 0.8 + 0.4 * (u < 0 ? l(s) : r(s)),
          low = 0.86 + 0.28 * e(i / A) * (1 - 0.6 * down),
          [x, y, z] = veilAt(u * (u < 0 ? 1.05 : 0.75) * side, s * 0.68 * low),
          tie = Math.exp(-(((s - 0.42) / 0.22) ** 2)), // (how much it is gathered here)
          run = 0.5 + 0.5 * Math.cos(u * 8.5 + 1.3 * Math.sin(s * 4)), // (its folds)
          across = u * 0.15 * side * (1 - down * 0.55 * tie) + down * 0.07 * Math.sin(s * 4.6 + 0.6),
          air = 1 - down,
          wring = air * w * (0.7 * (s - 0.3) + 0.3 * Math.sin(t * 6 + s * 2)),
          heap = sm(1, 0.7, Math.abs(u)) * (0.005 + (0.012 + 0.036 * tie) * run),
          fold =
            air *
              ((0.014 + 0.012 * w) * pleat((i / A) * 1.6 + s * 1.1 + 0.2 * Math.sin(s * 9)) +
                w * 0.05 * Math.cos(u * 2 + s * 1.2 + t * 3)) +
            down * heap;
        // (darker down: with the whole sky on it, it was a white card. And darkest between its folds)
        for (let n = (i * (B + 1) + j) * 3, q = n; q < n + 3; q++)
          c.array[q] = pale[q] * lerp(1, 0.84 - 0.5 * (1 - run) * (0.35 + 0.65 * tie), down);
        p.setXYZ(
          i * (B + 1) + j,
          lerp(x - m.mid.x, across * Math.cos(wring) - fold * Math.sin(wring), k),
          lerp(y - m.mid.y, 0.25 - 0.56 * s * low * (1 - 0.14 * w) + w * 0.03 * Math.sin(u * 2.6 - t * 7), k),
          lerp(
            z - m.mid.z,
            across * Math.sin(wring) +
              fold * Math.cos(wring) +
              air * w * (0.02 + 0.05 * s) * Math.sin(s * 5.4 - t * 10),
            k,
          ),
        );
      }
    p.needsUpdate = c.needsUpdate = true;
    g.computeVertexNormals();
  };
  m.fly(0, 0);
  return m;
}

// What is left of that once it is cut: from in front of his left ear round behind him to his right, down to the nape and in under what
// is round his neck. Its two front edges are cut and torn, and curl out from his cheeks. `head(th, y)`: how far out the head comes
// there (0: nothing there), which it hangs clear of.
export function curtainG(head) {
  const tornL = fray(3, 6, true),
    tornR = fray(8, 6, true),
    thread = fray(21, 40),
    small = fray(33, 38, true),
    broad = fray(46, 15, true);
  return sheet(120, 34, (u, s) => {
    const L = Math.max(0, 1 - u / 0.24) ** 1.5,
      R = Math.max(0, 1 - (1 - u) / 0.16) ** 1.5,
      hang = sm(0.02, 0.35, s),
      rag = 0.05 * (thread(s) - 0.5) * hang, // (the threads along a cut)
      a =
        lerp(1.12, PI * 2 - 1.72, u) -
        L * (0.2 * s * s + 0.34 * (tornL(s) - 0.5) * hang + rag) +
        R * (0.1 * s + 0.26 * (tornR(s) - 0.5) * hang + rag),
      y = lerp(0.206, -0.03, s),
      // (small pleats where the head-cloth pinches it, running together lower down into a few broad folds, no two alike, that lean
      // back the way it was wound. Even ones, one beside another, were a row of pipes)
      way = u + 0.045 * s * s + 0.008 * Math.sin(s * 6 + u * 21),
      slack = sm(0, 0.62, s),
      fold = lerp(small(way), broad(way), slack),
      curl = Math.exp(-((u / 0.03) ** 2)) + Math.exp(-(((1 - u) / 0.025) ** 2)),
      nape = Math.exp(-(((s - 0.52) / 0.3) ** 2)),
      own =
        1 /
        Math.hypot(
          Math.sin(a) / (0.092 - 0.008 * nape + 0.02 * s * s),
          Math.cos(a) / (0.112 - 0.018 * nape + 0.004 * s * s),
        ),
      r =
        Math.max(own, head(a > PI ? a - PI * 2 : a, y) + 0.0045) +
        lerp(0.006, 0.024, slack) * fold +
        0.003 * small(way * 0.999) * slack +
        0.008 * (1 - sm(0.12, 0.5, s)) * Math.sin(a) ** 2 + // (out to the head-cloth at the sides, up inside it: there was a crack of light between them)
        0.012 * L * s +
        0.011 * curl * sm(0.24, 0.5, s) * (0.6 + 0.4 * Math.sin(s * 9)),
      c =
        lerp(0.42, 1, sm(0.05, 0.75, fold)) *
        lerp(0.86, 1, small(way * 0.999)) *
        lerp(0.3, 1, sm(0.05, 0.24, s)) *
        lerp(1, 0.4, sm(0.74, 1, s));
    return [Math.sin(a) * r, y, Math.cos(a) * r - 0.004 * nape, c, u * 6, s * 3];
  });
}

// His mantle, in the same cloth: closed at the throat and hanging over his shoulders in folds that open toward its hem. By how far down
// it (0 to 1): how far out, and how high it lies before and behind him, and over his shoulders.
const MR = spline([
    [0, 0.088],
    [0.15, 0.14],
    [0.4, 0.24],
    [0.62, 0.335],
    [0.8, 0.38],
    [1, 0.392],
  ]),
  MY = spline([
    [0, 0.018],
    [0.15, 0.004],
    [0.4, -0.028],
    [0.62, -0.09],
    [0.8, -0.19],
    [1, -0.285],
  ]),
  MS = spline([
    [0, 0.018],
    [0.15, 0.014],
    [0.4, 0.004],
    [0.62, -0.034],
    [0.8, -0.13],
    [1, -0.262],
  ]);
// a place on it, `a` round from the front, `v` down it, `h` off it: [x, y, z, shade]
const mantleAt = (a, v, h = 0) => {
  const side = Math.sin(a) ** 2,
    fold = pleat((a * 7.5 + 1.5 * Math.sin(a * 2 + 0.4) + 0.9 * Math.sin(a * 5 + 1.3) + 0.5 * v) / PI),
    deep = (0.6 + 0.4 * Math.sin(a * 3 + 2) * Math.sin(a * 2 + 0.7) + 0.25 * Math.sin(a * 7)) * sm(0.2, 0.9, v), // (some of them are hardly there)
    r = MR(v) + 0.05 * deep * v * (fold - 0.5),
    flat = 1 - sm(0.45, 0.85, v), // (1 where it lies on him, 0 where it hangs)
    y = lerp(MY(v), MS(v), side) - 0.02 * deep * fold * sm(0.7, 1, v) + h * flat,
    k = r + h * (1 - 0.75 * flat);
  return [Math.sin(a) * k, y, Math.cos(a) * k * 0.72, lerp(1, fold ** 0.7, 0.62 * deep)];
};
// How much of a place on it goes with his chest, with what hangs from that (its hem, halfface.js), and with his left and his right arm.
// (It was a stiff bell: it stood off his back when he stooped, his arms came out through it, and he lay under it like a tortoise.)
const onShoulders = (x, y, z) => {
  const k = Math.hypot(x, z / 0.72),
    arm = 0.65 * sm(0.2, 0.36, k) * sm(0.55, 0.95, Math.abs(x) / k),
    hem = clamp((-y - 0.03) / 0.22, 0, 1);
  return [(1 - arm) * (1 - hem), (1 - arm) * hem, x > 0 ? arm : 0, x > 0 ? 0 : arm];
};
export const mantleG = () =>
  bends(
    sheet(
      104,
      13,
      (u, j) => {
        const a = u * PI * 2,
          hem = j > 0.95, // (its last row is the hem, turned in)
          v = hem ? 0.985 : (j * 13) / 12,
          [x, y, z, c] = mantleAt(a, v, hem ? -0.012 : 0);
        return [x, y, z, hem ? c * 0.4 : c * lerp(1, 0.8, sm(0.9, 1, v)), u * 25, v * 5.4];
      },
      { loop: true },
    ),
    onShoulders,
  );
// One torn end of the veil, down his breast on the mantle.
export const tailG = () => {
  const torn = fray(14);
  return bends(
    sheet(12, 20, (i, s) => {
      const u = i * 2 - 1,
        v = lerp(0.2, 0.7 + 0.04 * u + 0.05 * (torn(i) - 0.5), s),
        a = 0.52 + 0.06 * Math.sin(s * 3) + (u * lerp(0.036, 0.06, s)) / MR(v),
        fold = pleat(1.5 * u + 0.3 * Math.sin(s * 5)),
        [x, y, z] = mantleAt(a, v, 0.008 + 0.011 * fold * lerp(0.6, 0.8, s));
      return [x, y, z, lerp(0.42, 1, fold) * lerp(0.35, 1, sm(0.04, 0.26, s)), i * 1.4, s * 3.1];
    }),
    onShoulders,
  );
};
// The loose turns of the veil round his neck, low at the front.
export function ruffG() {
  const turns = [
    { e: 0.52, w: 0.25, t: 0.017, lift: 0.004, tip: [0.12, 0.1], seed: 31 },
    { e: 0.74, w: 0.26, t: 0.02, lift: 0.007, tip: [0.24, -0.13], seed: 36 },
    { on: THROAT, e: 0.85, w: 0.26, t: 0.016, lift: 0.004, tip: [0.1, -0.05], seed: 43 },
  ].map((o) => ({ on: RUFF, loose: 1, ...o }));
  return joined([
    inside(turns[2], 1, (a) => [Math.sin(a) * 0.045, -0.035, Math.cos(a) * 0.045 - 0.014]),
    ...turns.map(turn),
  ]);
}

// A long loose sleeve, for either arm: metres from the shoulder's joint, down it. One piece of cloth past the elbow (`ELBOW` below the
// shoulder: rig.js) to a torn hem, and a hand's width up inside itself again, so that it is thick and there is dark in it. (It
// was two tubes with a gap at the elbow.)
export const ELBOW = 0.27;
const SLEEVE = spline([
  [0, 0.026],
  [0.05, 0.047],
  [0.14, 0.057],
  [0.35, 0.075],
  [0.6, 0.073],
  [0.78, 0.072],
  [0.92, 0.084],
  [1, 0.09],
]);
export function sleeveG() {
  const torn = fray(57, 26),
    A = 46,
    OUT = 34, // (rows down the outside; the rest go back up the inside)
    B = 40;
  const g = sheet(
    A,
    B,
    (u, j) => {
      const a = u * PI * 2,
        row = j * B,
        inn = Math.max(0, (row - OUT) / (B - OUT)),
        v = Math.min(1, row / OUT) - 0.16 * inn, // (how far down it; inside, back up it, under the same folds)
        hem = -0.466 - 0.02 * Math.cos(a - PI) - 0.022 * torn(u < 1 ? u : 0), // (longer behind)
        low = sm(0.5, 1, v),
        // gathers up from the hem, and the cloth bunched round the elbow, most on the inside of it
        up = pleat((9 * a) / (PI * 2) + 0.3 * Math.sin(a * 2 + 1) + 0.24 * Math.sin(v * 7 + a)),
        ring = pleat(v * 12 + 0.55 * Math.sin(a + 1) + 0.3 * Math.sin(a * 2 + 0.4)),
        near = Math.exp(-(((v - 0.66) / 0.2) ** 2)) * Math.max(0, 0.45 + 0.55 * Math.cos(a)),
        r =
          SLEEVE(v) +
          0.016 * low * (up - 0.62) +
          0.011 * near * (ring - 0.6) +
          0.0035 * Math.sin(a * 3 + v * 8) -
          0.011 * Math.min(1, inn * 4),
        y = lerp(0.05, hem, v), // (its top is a round one about the shoulder's joint, so that no swing of the arm puts it out through the mantle)
        c =
          lerp(1, up ** 0.7, 0.75 * low) *
          lerp(1, ring ** 0.7, 0.6 * near) *
          lerp(0.45, 1, sm(0, 0.2, v)) *
          (inn ? lerp(0.5, 0.06, Math.min(1, inn * 1.6)) : 1);
      return [Math.sin(a) * r * 0.95, y, Math.cos(a) * r * 1.05 - 0.014 * low, c, u * 6, (j * 0.62) / WEAVE];
    },
    { loop: true },
  );
  return bends(g, (x, y) => {
    const k = sm(ELBOW - 0.075, ELBOW + 0.075, -y);
    return [1 - k, k];
  });
}
// And inside it his forearm, bound to the wrist in one long strip, each turn of it lying over the last: metres from the elbow's joint.
export const boundG = () =>
  sheet(
    24,
    36,
    (u, j) => {
      const a = u * PI * 2,
        y = lerp(-0.13, -0.2465, j),
        t = -y / 0.0215 + u + 0.1 * Math.sin(a * 2 + 1) + 0.05 * Math.sin(a * 3),
        k = t - Math.floor(t), // (across one turn, from its upper edge, which is under the one before, to its lower)
        r = lerp(0.038, 0.0315, j) + 0.0042 * sm(0, 0.8, k) * (1 - sm(0.9, 1, k)) - 0.006 * sm(0.97, 1, j),
        c = lerp(0.42, 1, sm(0, 0.35, k)) * lerp(1, 0.55, sm(0.88, 1, k));
      return [Math.sin(a) * r * 0.86, y, Math.cos(a) * r, c * lerp(0.3, 1, sm(0.35, 0.7, j)), u * 3, y / -WEAVE];
    },
    { loop: true },
  );

// His robe: metres from the hips' joint. `robeAt(a, y, h)` is a place on it, `a` round from the front, `y` up, `h` off it: a shirt from
// the collar down, gathered in under the sash, and a long skirt below it in deep pleats.
export const SPINE = 0.07,
  CHEST = 0.27; // (the two joints up his back, from the hips: rig.js)
const SHIRT = spline([
    [-0.04, 0.196],
    [0.06, 0.2],
    [0.105, 0.219],
    [0.17, 0.207],
    [0.27, 0.193],
    [0.34, 0.197],
    [0.46, 0.22],
    [0.545, 0.234],
    [0.61, 0.21],
    [0.65, 0.14],
  ]),
  SKIRT = (y) => 0.2 + 0.125 * Math.sin((clamp((0.06 - y) / 0.77, 0, 1) * PI) / 2);
const creaseOf = (a, y) => pleat((11 * a) / (PI * 2) + 0.35 * Math.sin(a * 2 + 0.8) + 0.12 * Math.sin(y * 9 + a * 3));
const robeAt = (a, y, h = 0) => {
  const v = clamp((0.06 - y) / 0.77, 0, 1),
    deep = 0.008 + 0.034 * v ** 0.9,
    r = SKIRT(y) + deep * (creaseOf(a, y) - 0.6) + 0.008 * v * Math.sin(a * 3 + 1) + h;
  return [Math.sin(a) * r, y, Math.cos(a) * r * 0.9];
};
export const robeG = () => {
  const torn = fray(71, 60),
    A = 132,
    OUT = 17,
    B = 20;
  return bends(
    sheet(
      A,
      B,
      (u, j) => {
        const a = u * PI * 2,
          row = j * B,
          inn = Math.max(0, (row - OUT) / (B - OUT)),
          v = Math.min(1, row / OUT) - 0.12 * inn,
          hem = -0.7 - 0.03 * torn(u < 1 ? u : 0) - 0.012 * Math.sin(a * 2 + 0.6),
          y = lerp(0.06, hem, v),
          fold = creaseOf(a, y),
          [x, , z] = robeAt(a, y, -0.012 * Math.min(1, inn * 3)),
          c = lerp(1, fold ** 0.8, 0.35 + 0.3 * v) * lerp(1, 0.72, sm(0.86, 1, v)) * lerp(0.6, 1, sm(0, 0.12, v));
        return [x, y, z, inn ? c * lerp(0.4, 0.05, Math.min(1, inn * 1.5)) : c, u * 22, (v * 0.77) / WEAVE];
      },
      { loop: true },
    ),
    // each side of it goes with the leg on that side, from a hand's width below his hips, and with his shin from the knee (hips, left
    // thigh and shin, right thigh and shin): it was a stiff bell, and his legs came out through it
    (x, y) => {
      const leg = sm(0.02, 0.3, -y),
        l = leg * sm(-0.13, 0.13, x),
        r = leg - l,
        k = sm(0.36, 0.54, -y);
      return [1 - leg, l * (1 - k), l * k, r * (1 - k), r * k];
    },
  );
};
export const shirtG = () =>
  bends(
    sheet(
      84,
      22,
      (u, j) => {
        const a = u * PI * 2,
          y = lerp(-0.04, 0.65, j),
          low = 1 - sm(0.1, 0.34, y), // (gathered in at the waist, plain over the chest)
          fold = pleat((13 * a) / (PI * 2) + 0.4 * Math.sin(a * 2 + 2) + 0.3 * Math.sin(y * 11 + a)),
          drag = pleat((4 * a) / (PI * 2) + 2.6 * y + 0.3 * Math.sin(a * 3)),
          r = SHIRT(y) + 0.015 * low * (fold - 0.6) + 0.007 * (1 - low) * (drag - 0.6);
        return [
          Math.sin(a) * r,
          y,
          Math.cos(a) * r * 0.79,
          lerp(1, fold ** 0.7, 0.6 * low) * lerp(1, drag, 0.25 * (1 - low)),
          u * 16,
          y / WEAVE,
        ];
      },
      { loop: true, up: true },
    ),
    (x, y) => {
      const s = sm(SPINE - 0.06, SPINE + 0.06, y),
        c = sm(CHEST - 0.07, CHEST + 0.07, y);
      return [1 - s, s * (1 - c), s * c];
    },
  );

// The sash, wound three times round him over his robe and knotted on his left hip: metres from the hips' joint. (The others wear two
// plain hoops, a little shallower than the robe they are on, which comes through them before and behind.)
const WAIST = { y: 0.04, z: 0, rx: 0.213, ry: 0.12, rz: 0.19 };
export function sashG() {
  const at = 0.86, // (where the knot is, round from the front)
    turns = [
      { e: -0.2, w: 0.27, t: 0.013, lift: 0.001, tip: [0.02, 0.03], seed: 3 },
      { e: 0.24, w: 0.25, t: 0.013, lift: 0.002, tip: [-0.03, -0.05], seed: 8 },
      { e: 0.02, w: 0.2, t: 0.014, lift: 0.007, tip: [0.03, -0.11], seed: 12 },
    ].map((o) => turn({ on: WAIST, ...o })),
    end = (a0, w, len, seed, lift) => {
      const torn = fray(seed, 9);
      return sheet(8, 16, (i, s) => {
        const u = i * 2 - 1,
          y = lerp(0.045, 0.03 - len + 0.035 * u + 0.05 * (torn(i) - 0.5), s),
          fold = pleat(1.2 * u + 0.25 * Math.sin(s * 4 + seed)),
          [x, , z] = robeAt(
            a0 + 0.05 * Math.sin(s * 3 + seed) + (u * lerp(0.022, w, s ** 0.6)) / 0.23,
            y,
            0.006 + lift + 0.011 * fold,
          );
        return [x, y, z, lerp(0.42, 1, fold) * lerp(0.4, 1, sm(0, 0.2, s)), i * 1.2, s * len * 12];
      });
    },
    knot = turn({
      on: { y: 0, z: 0, rx: 0.036, ry: 0.034, rz: 0.03 },
      e: 0,
      w: 1.45,
      t: 0.008,
      lift: 0,
      tip: [0, 0],
      seed: 5,
      seg: 20,
    }),
    over = turn({
      on: { y: 0, z: 0, rx: 0.036, ry: 0.04, rz: 0.036 },
      e: 0,
      w: 0.4,
      t: 0.009,
      lift: 0.001,
      tip: [0.3, 1.2],
      seed: 6,
      seg: 20,
    });
  const [x, y, z] = robeAt(at, 0.04, 0.026);
  for (const g of [knot, over]) g.rotateY(at).translate(x, y, z);
  return joined([...turns, end(at - 0.09, 0.05, 0.34, 21, 0), end(at + 0.11, 0.042, 0.25, 27, 0.004), knot, over]);
}
