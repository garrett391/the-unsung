import * as T from 'three';
import { PI, clamp, lerp, rng } from '../core/util.js';

// Light that lies in stone: the veins of glass that run out from the Door through the joints of the vault and the halls, and the ward cut
// into the floor before it. Each is a strip with an edge that fades, laid on what it is in.

// ---- veins of glass in a wall or a floor (the vault, the halls that lead to it). `list` is of flat sheets (a PlaneGeometry in its place)
// with the runs that were painted on it as a glow (`runs`: points from 0 to 1 across the sheet and up it, and how thick): each is laid on
// it here as a strip with an edge to it, broken at every joint, so it is sharp from near by however large the wall. One shape for all.
// `dim`: how bright those of one sheet are.
const ACROSS = [
    [-2.6, 0],
    [-0.95, 0.3],
    [0, 1],
    [0.95, 0.3],
    [2.6, 0],
  ],
  THIN = [
    [-2, 0],
    [0, 1],
    [2, 0],
  ]; // (and across a hair of it)
export const veinwork = (list, mat) => {
  const pos = [],
    col = [],
    idx = [],
    off = [],
    v = new T.Vector3(),
    o3 = new T.Vector3(),
    q = rng(303);
  for (const { sheet, runs, dim = 1 } of list) {
    const { width: w, height: h } = sheet.geometry.parameters,
      turned = sheet.geometry.attributes.uv.getX(0) > 0.5;
    sheet.updateMatrix();
    for (const { pts, wd } of runs) {
      const across = wd > 1.5 ? ACROSS : THIN,
        n = across.length;
      // twice as many points as were painted, the new ones off the line
      const p = [];
      pts.forEach(([a, b], i) => {
        const x = ((turned ? 1 - a : a) - 0.5) * w,
          y = (b - 0.5) * h;
        if (i && wd > 1.5) {
          const o = p[p.length - 1],
            k = 0.35 + q() * 0.3,
            aside = (q() - 0.5) * 0.18;
          p.push([lerp(o[0], x, k) - (y - o[1]) * aside, lerp(o[1], y, k) + (x - o[0]) * aside]);
        }
        p.push([x, y]);
      });
      const s = pos.length / 3;
      p.forEach(([x, y], i) => {
        const a = p[Math.max(0, i - 1)],
          b = p[Math.min(p.length - 1, i + 1)],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
          t = wd * 0.0125 * Math.pow(1 - i / p.length, 0.55) * (0.7 + q() * 0.6),
          inside = Math.abs(x) < w / 2 && Math.abs(y) < h / 2 ? 1 : 0,
          gl = (0.75 + q() * 0.4) * inside * dim;
        // (across it: nothing, a glow, the glass, a glow, nothing. An edge that fades does not crawl when it is far off)
        for (const [e, c] of across) {
          v.set(clamp(x, -w / 2, w / 2), clamp(y, -h / 2, h / 2), 0.009);
          o3.set((-(b[1] - a[1]) / l) * t * e, ((b[0] - a[0]) / l) * t * e, 0);
          // (no farther out than the sheet's own edge)
          o3.x = clamp(v.x + o3.x, -w / 2, w / 2) - v.x;
          o3.y = clamp(v.y + o3.y, -h / 2, h / 2) - v.y;
          v.add(o3).applyMatrix4(sheet.matrix);
          const far = Math.max(1e-4, o3.length()); // (the middle has a way across too, though it is no way off)
          if (far === 1e-4) o3.set(-(b[1] - a[1]) / l, (b[0] - a[0]) / l, 0);
          o3.transformDirection(sheet.matrix).multiplyScalar(far);
          pos.push(v.x, v.y, v.z);
          off.push(o3.x, o3.y, o3.z, t * 2.6);
          col.push((0.08 + 0.4 * c * c) * c * gl, c * gl, 0.92 * c * gl);
        }
        if (i)
          for (let k = 0; k < n - 1; k++) {
            const m = s + (i - 1) * n + k;
            idx.push(m, m + n, m + n + 1, m, m + n + 1, m + 1);
          }
      });
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setAttribute('off', new T.Float32BufferAttribute(off, 4));
  g.setIndex(idx);
  return new T.Mesh(g, mat);
};

// ---- a ward cut into a floor: two rings, marks between them, darts, and a square of light in the middle, all of it one shape that lies on
// y = 0 with its middle at 0. Its light is strongest at the bottom of each cut. `gone(a, r)`: where it has been broken away.
export const wardwork = (mat, { gone = () => false, seed = 7 } = {}) => {
  const pos = [],
    col = [],
    idx = [],
    off = [],
    q = rng(seed),
    // a stroke along points ([x, z]), `t` half as wide
    stroke = (pts, t, k = 1, shut = false) => {
      const s = pos.length / 3,
        n = pts.length,
        across = t > 0.02 ? ACROSS : THIN,
        w = across.length;
      pts.forEach(([x, z], i) => {
        const a = pts[shut ? (i + n - 1) % n : Math.max(0, i - 1)],
          b = pts[shut ? (i + 1) % n : Math.min(n - 1, i + 1)],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
          out = gone(Math.atan2(x, z), Math.hypot(x, z)) ? 0 : k * (0.85 + q() * 0.25);
        for (const [e, c] of across) {
          const ox = (-(b[1] - a[1]) / l) * t * (e || 1e-3),
            oz = ((b[0] - a[0]) / l) * t * (e || 1e-3);
          pos.push(x + ox, 0, z + oz);
          off.push(ox, 0, oz, t * 2.6);
          col.push((0.12 + 0.5 * c * c) * c * out, c * out, 0.93 * c * out);
        }
        if (i || shut)
          for (let m = 0; m < w - 1; m++) {
            const o = s + ((i + n - 1) % n) * w + m,
              u = s + i * w + m;
            idx.push(o, u, u + 1, o, u + 1, o + 1);
          }
      });
    },
    ringAt = (r, t, k, n = 72) =>
      stroke(
        Array.from({ length: n }, (_, i) => [Math.sin((i / n) * PI * 2) * r, Math.cos((i / n) * PI * 2) * r]),
        t,
        k,
        true,
      ),
    at = (a, r) => [Math.sin(a) * r, Math.cos(a) * r];
  ringAt(1.93, 0.028, 1);
  ringAt(1.84, 0.011, 0.7);
  ringAt(1.28, 0.011, 0.7, 60);
  ringAt(1.21, 0.022, 1, 60);
  for (let i = 0; i < 8; i++) {
    // a long dart, and between two of them three marks
    const a = (i / 8) * PI * 2;
    stroke([at(a, 1.36), at(a - 0.035, 1.5), at(a, 1.77), at(a + 0.035, 1.5)], 0.014, 1, true);
    for (const o of [0.21, 0.39, 0.575]) {
      const m = a + o,
        r = 1.56,
        up = q() < 0.5;
      stroke([at(m, r - 0.1), at(m, r + 0.1)], 0.011, 0.85);
      if (up) stroke([at(m, r + 0.1), at(m + 0.05, r + 0.03)], 0.01, 0.8);
      else stroke([at(m - 0.045, r - 0.02), at(m + 0.045, r + 0.02)], 0.01, 0.8);
      if (q() < 0.5) stroke([at(m, r - 0.1), at(m - 0.05, r - 0.05)], 0.01, 0.8);
    }
  }
  const sq = (r) => [0, 1, 2, 3].map((i) => at((i * PI) / 2, r));
  stroke(sq(0.5), 0.022, 1, true);
  stroke(sq(0.34), 0.011, 0.75, true);
  for (let i = 0; i < 4; i++) stroke([at((i * PI) / 2, 0.52), at((i * PI) / 2, 1.2)], 0.012, 0.75);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setAttribute('off', new T.Float32BufferAttribute(off, 4));
  g.setIndex(idx);
  return new T.Mesh(g, mat);
};
// What light lying in stone is made of: it is added to what is under it. A strip of it that would be thinner than a dot of the screen from
// where we stand is drawn that wide, and as much fainter: else it comes and goes in pieces as we walk. (`off`: how far a point is
// from the middle of its strip, and how wide the strip is.)
export const lightwork = () => {
  const m = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    fog: false,
  });
  m.customProgramCacheKey = () => 'lightwork';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute vec4 off;\nvoid main() {').replace(
      '#include <begin_vertex>',
      `vec3 transformed = position - off.xyz;
      vec3 to = cameraPosition - ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
      float seen = length( cross( normalize( ( modelMatrix * vec4( off.xyz, 0.0 ) ).xyz ), normalize( to ) ) );
      float wide = max( 1.0, 0.0024 * length( to ) / ( off.w * max( seen, 0.12 ) ) );
      transformed += off.xyz * wide;
      vColor.rgb /= wide;`,
    );
  };
  return m;
};
