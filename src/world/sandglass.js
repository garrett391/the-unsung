import * as T from 'three';
import { PI, clamp, lerp, rng } from '../core/util.js';
import { HEART, areaOf, came, clip, inGlass, inset, shattered } from './glassdoor.js';
import { block, nail, noise, sm } from './craft.js';
import { ON_GROUND } from '../gfx/decals.js';

// The door of glass that stands in the sand with no wall round it (the hollow, world/hollow.js), what grows about its foot, the sand run
// to glass before it, and what is left when it is broken. Made again in Dec 2026 (the objects' audit): it was thirteen of the vault's crystals
// leaning together with a flat pale sheet between them, and the pieces of it were flat white triangles.
//   the jambs   two sheaves of glass grown up out of the sand and over to one another, tier on tier, to a point
//   the pane    the Glass Door's own glass, broken from its heart and leaded together again, with the same light a long way behind it
//   the pan     the sand before it, melted and set: dark, sheeny, cracked, and it holds the door's light as still water does
//   the pieces  what it breaks into: bits of the pane, splinters of the jambs, and the point of a glass sword
// Lit glass is the Usurper watching (docs/bible.md), so the pane is lit, and nothing else is until the pieces are.

// how wide the pane is at a height, from its middle to its side: [height, half its width]
const SIDE = [
  [0, 1.1],
  [0.75, 1.08],
  [1.45, 0.98],
  [2.1, 0.8],
  [2.7, 0.55],
  [3.25, 0.26],
  [3.6, 0],
];
export const TOP = 3.6;
const wide = (y) => {
  for (let i = 1; i < SIDE.length; i++)
    if (y <= SIDE[i][0]) {
      const [a, b] = [SIDE[i - 1], SIDE[i]];
      return lerp(a[1], b[1], (y - a[0]) / (b[0] - a[0]));
    }
  return 0;
};

// ---- glass that grows: prisms of it, six-sided or so and no two sides alike, each flat grown in steps, its edges taken off. All that are put
// into one `sheaf` are one shape
export const sheaf = (seed) => {
  const q = rng(seed),
    Q = (a, b) => a + q() * (b - a),
    pos = [],
    nor = [],
    col = [],
    uv = [],
    idx = [],
    V = (x, y, z) => new T.Vector3(x, y, z),
    vert = (p, n, k, u, v) => {
      pos.push(p.x, p.y, p.z);
      nor.push(n.x, n.y, n.z);
      col.push(k * 0.96, k, k * 0.97);
      uv.push(u, v);
      return pos.length / 3 - 1;
    };
  const out = {
    // one, from its foot (a place) to its point: `r` how thick, `lit(p)`: how much light falls on a place of it, `snap`: broken off, at that
    // much of its length, `dark`: how far up it the dark of its root goes (metres), `steps`: how many to a side
    grow(foot, tip, r, { n = 6, lit = () => 1, snap = 0, dark = 0.7, steps = 4, edge = 0.011, cap = false } = {}) {
      const axis = tip.clone().sub(foot),
        L = axis.length();
      axis.divideScalar(L);
      const a1 = Math.abs(axis.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0),
        ex = a1.clone().addScaledVector(axis, -a1.dot(axis)).normalize(),
        ez = V(0, 0, 0).crossVectors(axis, ex),
        thin = Q(0.74, 1),
        turn = Q(0, PI),
        at = (a, rr, h) =>
          foot
            .clone()
            .addScaledVector(axis, h * L)
            .addScaledVector(ex, Math.cos(a) * rr * Math.cos(turn) - Math.sin(a) * rr * thin * Math.sin(turn))
            .addScaledVector(ez, Math.cos(a) * rr * Math.sin(turn) + Math.sin(a) * rr * thin * Math.cos(turn)),
        ang = Array.from({ length: n }, (_, i) => ((i + Q(-0.25, 0.25)) / n) * PI * 2),
        // (how long its point is goes with how thick it is, not with how tall)
        neckAt = 1 - clamp((r * Q(1.5, 2.2)) / L, 0.1, 0.42),
        low = ang.map((a) => at(a, r * Q(0.97, 1.08), 0)),
        high = ang.map((a) =>
          at(a, r * Q(0.84, 0.94), snap ? snap + (Q(-0.55, 0.55) * r) / L : neckAt + (Q(-0.4, 0.4) * r) / L),
        ),
        end = snap
          ? at(Q(0, 6.3), r * 0.45, snap - (0.35 * r) / L)
          : foot
              .clone()
              .addScaledVector(axis, L)
              .addScaledVector(ex, r * Q(-0.3, 0.3))
              .addScaledVector(ez, r * Q(-0.3, 0.3)),
        normal = (a, b, c) => V(0, 0, 0).crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize(),
        j1 = (i) => (i + 1) % n,
        side = low.map((p, i) => normal(p, low[j1(i)], high[i])),
        top = low.map((_, i) => normal(high[i], high[j1(i)], end)),
        // (`cap`: its foot is seen too, and is broken like its other end)
        under = cap ? at(Q(0, 6.3), r * 0.45, (0.3 * r) / L) : foot,
        base = cap ? low.map((_, i) => normal(low[j1(i)], low[i], under)) : [],
        u0 = Q(0, 9),
        v0 = Q(0, 9),
        shade = (p, k) => {
          const y = p.y - foot.y + 0.1;
          return k * (0.26 + 0.74 * sm(0, dark, y)) * lit(p);
        };
      // a flat of it: its corners, the way it faces, and the ways the flats past each of its edges face (`rough`: of a break, where only
      // the first of its edges, the outer one, is an edge)
      const flat = (poly, nm, past, tone, bands, w0, rough) => {
        const m = poly.length,
          mid = poly.reduce((s, p) => s.add(p), V(0, 0, 0)).divideScalar(m),
          inn = poly.map((p, i) => {
            if (rough) return i > 1 ? p : p.clone().lerp(poly[2], Math.min(0.3, edge / p.distanceTo(poly[2])));
            // drawn in by `edge` from both of its sides there
            const a = poly[(i + m - 1) % m],
              b = poly[(i + 1) % m],
              da = a.clone().sub(p).normalize(),
              db = b.clone().sub(p).normalize(),
              sin = Math.max(0.35, V(0, 0, 0).crossVectors(da, db).length());
            return p.clone().addScaledVector(da.add(db), Math.min(edge / sin, p.distanceTo(mid) * 0.3));
          }),
          ue = poly[1].clone().sub(poly[0]).normalize(),
          place = (p) => [u0 + w0 + p.clone().sub(poly[0]).dot(ue) / 0.7, v0 + p.clone().sub(foot).dot(axis) / 0.9];
        for (let i = 0; i < (rough ? 1 : m); i++) {
          const k = (i + 1) % m,
            nn = nm.clone().add(past[i]).normalize(),
            a = vert(poly[i], nn, shade(poly[i], 1.4), ...place(poly[i])),
            b = vert(poly[k], nn, shade(poly[k], 1.4), ...place(poly[k])),
            c = vert(inn[k], nm, shade(inn[k], 1.12), ...place(inn[k])),
            d = vert(inn[i], nm, shade(inn[i], 1.12), ...place(inn[i]));
          idx.push(a, b, c, a, c, d);
        }
        if (m === 3) {
          idx.push(...inn.map((p) => vert(p, nm, shade(p, tone), ...place(p))));
          return;
        }
        // (it grew in steps: each lies a little off the next, and takes the light its own way)
        const cuts = [0, ...Array.from({ length: bands - 1 }, () => Q(0.08, 0.95)).sort((a, b) => a - b), 1],
          far = cuts.map((k, i) => (i && i < bands ? clamp(k + Q(-0.02, 0.02), 0, 1) : k)); // (each step a little aslant)
        for (let s = 0; s < bands; s++) {
          const nb = nm.clone().addScaledVector(axis, Q(-0.055, 0.055)).addScaledVector(ue, Q(-0.05, 0.05)).normalize(),
            t = tone * Q(0.86, 1.12),
            pt = (f, l) => (l ? inn[1].clone().lerp(inn[2], f) : inn[0].clone().lerp(inn[3], f)),
            ids = [pt(cuts[s], 0), pt(far[s], 1), pt(far[s + 1], 1), pt(cuts[s + 1], 0)].map((p) =>
              vert(p, nb, shade(p, t), ...place(p)),
            );
          idx.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
        }
      };
      let round = 0;
      for (let i = 0; i < n; i++) {
        const k = j1(i),
          p = (i + n - 1) % n;
        flat(
          [low[i], low[k], high[k], high[i]],
          side[i],
          [side[i], side[k], top[i], side[p]],
          Q(0.6, 1),
          Math.max(1, steps + (q() < 0.4 ? 1 : 0)),
          round,
        );
        flat(
          [high[i], high[k], end],
          top[i],
          [side[i], top[k], top[p]],
          snap ? Q(0.7, 1.3) : Q(0.8, 1.2),
          1,
          round,
          !!snap,
        );
        if (cap) flat([low[k], low[i], under], base[i], [side[i], base[p], base[k]], Q(0.7, 1.3), 1, round, true);
        round += low[i].distanceTo(low[k]) / 0.7;
      }
      return out;
    },
    Q,
    shape() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      return g;
    },
  };
  return out;
};

// How glass that has set in the open is cracked: plates of it, no two quite level. Red: a crack; green: specks and bubbles near the face of
// it; blue and alpha: which way each plate leans
let plates;
const cracked = () => {
  if (plates) return plates;
  const n = 256,
    K = 5,
    q = rng(97),
    cell = Array.from({ length: K * K }, () => [q(), q(), q() * 2 - 1, q() * 2 - 1, q()]),
    wob = noise(91, 9),
    big = noise(95, 5),
    d = new Uint8Array(n * n * 4),
    // bubbles, in clouds
    pop = new Float32Array(n * n);
  for (let k = 0; k < 420; k++) {
    const x = q() * n,
      y = q() * n,
      R = 0.7 + 1.5 * q() ** 3,
      a = (0.35 + 0.65 * q()) * sm(-0.25, 0.4, big(x / n, y / n));
    for (let j = Math.floor(y - 4); j <= y + 4; j++)
      for (let i = Math.floor(x - 4); i <= x + 4; i++) {
        const o = ((j + n) % n) * n + ((i + n) % n);
        pop[o] = Math.max(pop[o], a * sm(R + 0.8, R - 0.6, Math.hypot(i + 0.5 - x, j + 0.5 - y)));
      }
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n,
        v = (j + 0.5) / n,
        x = u * K + 0.06 * wob(u, v),
        y = v * K + 0.06 * wob(v, u);
      let a = 9,
        b = 9,
        ca = cell[0],
        cb = cell[0];
      for (let f = -1; f <= 1; f++)
        for (let e = -1; e <= 1; e++) {
          const X = Math.floor(x) + e,
            Y = Math.floor(y) + f,
            c = cell[(((Y % K) + K) % K) * K + (((X % K) + K) % K)],
            r = Math.hypot(X + c[0] - x, Y + c[1] - y);
          if (r < a) {
            b = a;
            cb = ca;
            a = r;
            ca = c;
          } else if (r < b) {
            b = r;
            cb = c;
          }
        }
      // (some have hardly parted)
      const open = clamp(1.7 * Math.abs(((ca[4] + cb[4]) * 7.3) % 1) - 0.62, 0, 1),
        o = (j * n + i) * 4;
      d[o] = 255 * open * sm(0.055 + 0.03 * open, 0.004, b - a);
      d[o + 1] = clamp(255 * (pop[j * n + i] + 0.22 * sm(0.25, 0.02, b - a) * open), 0, 255);
      d[o + 2] = clamp(127.5 + 105 * ca[2] + 17 * big(v, u), 0, 255);
      d[o + 3] = clamp(127.5 + 105 * ca[3] + 17 * big(u + 0.5, v), 0, 255);
    }
  plates = new T.DataTexture(d, n, n, T.RGBAFormat);
  plates.wrapS = plates.wrapT = T.RepeatWrapping;
  plates.minFilter = T.LinearMipmapLinearFilter;
  plates.magFilter = T.LinearFilter;
  plates.generateMipmaps = true;
  plates.anisotropy = 4;
  plates.needsUpdate = true;
  return plates;
};

// What is inside glass that grew: flaws near the face of it and more farther in, that slide behind one another as one goes by. (Put into the metal-
// ball material all the crystals in the open have; a place on them, `uv`, is 0.7 m across and 0.9 up to the painting.)
export const deepen = (mat) => {
  mat.map = cracked();
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '').replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      {
        vec3 p0 = dFdx( vViewPosition ), p1 = dFdy( vViewPosition );
        vec2 t0 = dFdx( vMapUv ), t1 = dFdy( vMapUv );
        vec3 a1 = cross( p1, normal ), a0 = cross( normal, p0 );
        float area = dot( p0, a1 );
        vec3 eye = normalize( vViewPosition );
        float nv = max( dot( normal, eye ), 0.25 );
        vec2 slide = vec2( 0.0 );
        if ( abs( area ) > 1e-12 ) slide = vec2( dot( a1 * t0.x + a0 * t1.x, eye ), dot( a1 * t0.y + a0 * t1.y, eye ) ) / area / nv;
        slide = clamp( slide, vec2( - 3.0 ), vec2( 3.0 ) );
        // (vViewPosition runs from the point to the eye, so what is deeper lies this way)
        // flaws near the face of it, and flat veils of them farther in, each with its own share of the light
        vec4 near0 = texture2D( map, vMapUv * 0.8 + slide * 0.03 );
        vec4 far0 = texture2D( map, vMapUv * 0.5 + slide * 0.12 + 0.37 );
        diffuseColor.rgb *= 0.86 + 0.34 * ( far0.b - 0.5 ) + 0.16 * ( near0.a - 0.5 ) + 0.5 * far0.r + 0.75 * near0.r + 0.25 * near0.g;
        diffuseColor.rgb += vec3( 0.02, 0.06, 0.055 ) * smoothstep( 0.55, 0.95, far0.a );
      }`,
    );
  };
  mat.customProgramCacheKey = () => 'deepglass';
  return mat;
};

// ---- the two sheaves. `broken`: only what is left of them. In the door's own measure: its middle is 0, 0, 0, and it faces -z
export const jambs = (broken) => {
  const S = sheaf(broken ? 311 : 307),
    { Q } = S,
    V = (x, y, z) => new T.Vector3(x, y, z),
    // the pane lights what stands by it
    lit = broken
      ? () => 1
      : (p) => 1 + 0.75 * Math.exp(-Math.max(0, Math.abs(p.x) - wide(p.y) + 0.02) * 5) * sm(4.2, 2.6, p.y);
  for (const s of [-1, 1]) {
    // [how far out its foot is, how high, how far its foot is before or behind, its length, lean toward the other side, thickness]
    const tiers = [
      // the tall ones from the ground, thickest in the middle of the sheaf
      [1.3, -0.15, 0, 2.55, 0.21, 0.2],
      [1.5, -0.15, 0.15, 2.05, 0.13, 0.185],
      [1.46, -0.15, -0.16, 1.7, 0.17, 0.165],
      [1.27, -0.15, 0.22, 2.2, 0.17, 0.13],
      [1.25, -0.15, -0.2, 1.36, 0.1, 0.115],
      [1.72, -0.12, 0.02, 1.4, 0.04, 0.16],
      [1.7, -0.12, 0.24, 0.95, -0.14, 0.12],
      [1.78, -0.12, -0.2, 0.8, -0.22, 0.115],
      [1.95, -0.1, 0.06, 0.66, -0.4, 0.1],
      [1.42, -0.1, -0.32, 0.62, -0.06, 0.085],
      [1.98, -0.1, -0.12, 0.42, -0.62, 0.07],
      [1.3, -0.1, 0.36, 0.7, 0.02, 0.08],
      // the ones that go over
      [1.16, 1.0, 0.03, 2.2, 0.35, 0.165],
      [1.2, 0.9, 0.17, 1.95, 0.29, 0.12],
      [1.2, 0.85, -0.15, 1.75, 0.31, 0.115],
      [0.9, 2.0, -0.02, 1.95, 0.45, 0.125],
      [0.98, 1.8, 0.13, 1.55, 0.38, 0.1],
      [0.96, 1.8, -0.12, 1.45, 0.41, 0.095],
    ];
    for (const [x, y, z, l, lean, r] of tiers) {
      if (broken && y > 0) continue;
      const a = s * -(lean + Q(-0.025, 0.025)),
        f = Q(-0.05, 0.05) - z * 0.06,
        foot = V(s * (x + Q(-0.02, 0.02)), y, z),
        dir = V(Math.sin(a), Math.cos(a), f).normalize();
      S.grow(foot, foot.clone().addScaledVector(dir, l * Q(0.97, 1.03)), r * Q(0.94, 1.06), {
        lit,
        dark: y > 0 ? 0.35 : 0.8,
        n: r > 0.11 ? (q7(S) ? 7 : 6) : 5,
        steps: l > 1.4 ? 5 : 3,
        edge: r > 0.11 ? 0.011 : 0.008,
        snap: broken && l > 0.75 ? clamp((Q(0.16, 0.5) + (r > 0.15 ? 0.1 : 0)) / l, 0.12, 0.8) : 0,
      });
    }
  }
  if (!broken) {
    // where the two lock together, and what stands on that
    S.grow(V(0.03, 3.42, 0.02), V(-0.04, 5.0, 0.03), 0.12, { lit, dark: 0.3, steps: 4 });
    S.grow(V(-0.08, 3.4, 0.08), V(-0.3, 4.35, 0.16), 0.085, { lit, dark: 0.3, steps: 3 });
    S.grow(V(0.1, 3.4, -0.06), V(0.27, 4.2, -0.12), 0.08, { lit, dark: 0.3, steps: 3 });
    S.grow(V(0.05, 3.42, 0.1), V(0.12, 4.0, 0.2), 0.06, { lit, dark: 0.25, n: 5, steps: 2, edge: 0.007 });
  }
  return S.shape();
};
const q7 = (S) => S.Q(0, 1) < 0.35;

// ---- the pane, and the lead in it. One shape: a point of the lead has `pane.w` under nothing
const PANE_V = /* glsl */ `
attribute vec4 pane;
varying vec3 vP;
varying vec3 vW;
varying vec3 vN;
varying vec4 vPane;
void main() {
  vP = position;
  vN = normal;
  vPane = pane;
  vec4 w = modelMatrix * vec4( position, 1.0 );
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const PANE_F = /* glsl */ `
uniform sampler2D uIn;
uniform float uT;
uniform float uLight;
varying vec3 vP;
varying vec3 vW;
varying vec3 vN;
varying vec4 vPane;
void main() {
  vec3 V = normalize( cameraPosition - vW );
  float s = V.z < 0.0 ? - 1.0 : 1.0;
  vec2 slope = V.xy / max( abs( V.z ), 0.3 );
  vec3 c;
  if ( vPane.w < - 1.5 ) {
    c = vec3( 0.95, 1.7, 1.58 ) * uLight; // the light between the leaves
  } else if ( vPane.w < - 0.5 ) {
    // lead: dark, with the glass's light along its edges and the sky's on its back
    float up = vN.y * 0.5 + 0.5, flat0 = abs( vN.z );
    c = mix( vec3( 0.1, 0.42, 0.4 ), vec3( 0.055, 0.075, 0.085 ), smoothstep( 0.55, 0.95, flat0 ) ) * ( 0.7 + 0.6 * up );
  } else {
    vec2 p = vP.xy;
    // the light is a long way in: it slides behind the glass as one goes by
    vec2 far = p - slope * 0.9 + vPane.xy * 1.6;
    float deep = texture2D( uIn, far * 0.2 + vec2( 0.0, uT * 0.008 ) ).r;
    float ta = vPane.x * 57.0, tc = cos( ta ), ts = sin( ta );
    vec2 cutp = mat2( tc, - ts, ts, tc ) * p;
    vec3 in1 = texture2D( uIn, cutp * vec2( 0.42, 0.6 ) + vPane.xy * 7.0 - slope * 0.03 ).rgb;
    float r = length( ( far - vec2( 0.0, 1.75 ) ) * vec2( 1.0, 0.62 ) );
    float I = 0.2 + 0.78 * exp( - r * r * 0.62 );
    I *= vPane.z * ( 0.62 + 0.66 * deep );
    I += ( 0.05 + 0.15 * I ) * ( in1.g - 0.5 ) * 2.0;
    I *= 0.55 + 0.45 * smoothstep( 0.0, 1.0, vPane.w );
    float glint = 0.6 + 0.4 * sin( dot( slope, vec2( 5.0, 3.0 ) ) + vPane.x * 60.0 );
    I += vN.x * ( vN.x > 0.0 ? 0.42 * glint : 0.3 );
    // sand blown against the foot of it, and scoured into it there
    float scour = smoothstep( 0.6, 0.0, p.y ) * smoothstep( 0.1, 1.1, in1.b + 0.5 * smoothstep( 0.4, 0.0, p.y ) );
    I = max( I, 0.0 ) * uLight;
    c = mix( vec3( 0.006, 0.07, 0.085 ), vec3( 0.035, 0.36, 0.345 ), smoothstep( 0.02, 0.34, I ) );
    c = mix( c, vec3( 0.29, 0.88, 0.81 ), smoothstep( 0.26, 0.74, I ) );
    c = mix( c, vec3( 1.0, 1.2, 1.13 ), smoothstep( 0.68, 1.2, I ) );
    c = mix( c, vec3( 0.42, 0.52, 0.42 ), 0.6 * scour );
    // the sky on the face of it, thin, and only from aslant
    float F = pow( 1.0 - abs( V.z ), 4.0 );
    c = mix( c, vec3( 0.62, 0.74, 0.86 ), 0.55 * F );
  }
  gl_FragColor = vec4( c, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export const pane = () => {
  const q = rng(131),
    Q = (a, b) => a + q() * (b - a),
    K = 0.62,
    H = [0.3, 1.28], // where it was broken from
    pos = [],
    nor = [],
    own = [],
    idx = [],
    done = new Set(),
    put = (x, y, z, n, p) => {
      pos.push(x, y, z);
      nor.push(...n);
      own.push(...p);
      return pos.length / 3 - 1;
    },
    // its outline, and a little more of it than is seen: its edge is in the jambs
    edge = [
      ...SIDE.map(([y, x]) => [x + 0.1, y]),
      ...SIDE.slice(0, -1)
        .reverse()
        .map(([y, x]) => [-x - 0.1, y]),
    ];
  edge[SIDE.length - 1] = [0, TOP + 0.18];
  edge[0][1] = edge[edge.length - 1][1] = -0.12;
  // (a strip of lead, or a knot of solder, on both faces)
  const lead = (g, x, y, turn) => {
    const p = g.attributes.position,
      n = g.attributes.normal,
      c = Math.cos(turn),
      s = Math.sin(turn);
    for (const f of [1, -1]) {
      const o = pos.length / 3;
      for (let i = 0; i < p.count; i++)
        put(
          x + p.getX(i) * c - p.getY(i) * s,
          y + p.getX(i) * s + p.getY(i) * c,
          f * (0.004 + p.getZ(i)),
          [n.getX(i) * c - n.getY(i) * s, n.getX(i) * s + n.getY(i) * c, n.getZ(i)],
          [0, 0, 1, -1],
        );
      const at = (i) => o + (g.index ? g.index.array[i] : i),
        m = g.index ? g.index.count : p.count;
      for (let i = 0; i < m; i += 3) idx.push(at(i), at(i + (f > 0 ? 1 : 2)), at(i + (f > 0 ? 2 : 1)));
    }
  };
  const RAIL = 1.86, // how high the rail across it is
    SEAM = 0.013, // half the gap between its two leaves
    broke = shattered({ seed: 431, rays: 11, rings: [0, 0.5, 1.15, 1.95, 2.95, 4.6], whole: true });
  for (const [s, whole] of [-1, 1].flatMap((k) => broke.map((b) => [k, b]))) {
    let p = whole.map(([x, y]) => [(x - HEART[0]) * K + H[0], (y - HEART[1]) * K + H[1]]);
    p = clip(p, s, 0, SEAM + 0.02);
    for (let i = 0; i < edge.length && p.length; i++) {
      const a = edge[i],
        b = edge[(i + 1) % edge.length],
        nx = -(b[1] - a[1]),
        ny = b[0] - a[0];
      p = clip(p, nx, ny, nx * a[0] + ny * a[1]);
    }
    p = p.filter((a, i) => {
      const b = p[(i + 1) % p.length];
      return Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.012;
    });
    if (p.length < 3 || areaOf(p) < 0.003) continue;
    const d = Math.min(0.09, Math.sqrt(areaOf(p)) * 0.24),
      rows = [p, inset(p, Math.min(0.024, d * 0.45)), inset(p, d)],
      bend = [Q(-0.055, 0.055), Q(-0.055, 0.055)],
      tone = q() < 0.2 ? Q(0.45, 0.65) : Q(0.8, 1.2),
      n = p.length,
      at = (e, w, f) => put(e[0], e[1], 0, [f, 0, 1], [...bend, tone, w]);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        l = Math.hypot(p[j][0] - p[i][0], p[j][1] - p[i][1]) || 1,
        f = clamp((-(p[j][1] - p[i][1]) / l) * -0.45 + ((p[j][0] - p[i][0]) / l) * -0.8, -1, 1),
        a = [at(rows[0][i], 0, f), at(rows[0][j], 0, f), at(rows[1][j], 0.34, f), at(rows[1][i], 0.34, f)],
        b = [at(rows[1][i], 0.34, 0), at(rows[1][j], 0.34, 0), at(rows[2][j], 1, 0), at(rows[2][i], 1, 0)];
      for (const [e, g, h, k] of [a, b]) idx.push(e, g, h, e, h, k);
    }
    const mid = rows[2].map((e) => at(e, 1, 0));
    for (let i = 1; i < n - 1; i++) idx.push(mid[0], mid[i], mid[i + 1]);
    for (let i = 0; i < n; i++) {
      const [x0, y0] = p[i],
        [x1, y1] = p[(i + 1) % n],
        mx = (x0 + x1) / 2,
        my = (y0 + y1) / 2,
        key = `${mx.toFixed(2)},${my.toFixed(2)}`;
      if (my < 0.02 || Math.abs(mx) > wide(my) + 0.08 || Math.abs(mx) < SEAM + 0.03 || done.has(key)) continue;
      done.add(key);
      lead(came(Math.hypot(x1 - x0, y1 - y0), 0.014, 0.008), mx, my, Math.atan2(y1 - y0, x1 - x0));
      for (const [x, y] of [p[i], p[(i + 1) % n]]) {
        const k = `n${x.toFixed(2)},${y.toFixed(2)}`;
        if (y < 0 || Math.abs(x) < SEAM + 0.03 || done.has(k)) continue;
        done.add(k);
        lead(nail(Q(0.02, 0.026), 0.013, 6), x, y, Q(0, 3));
      }
    }
  }
  // its leaves: a stile either side of the gap they meet at, with the light coming through it; and a rail across, and one at the foot
  const bar = (x0, x1, y0, y1, d) => lead(block(x1 - x0, y1 - y0, d, 0.009), (x0 + x1) / 2, (y0 + y1) / 2, 0);
  for (const s of [-1, 1]) {
    const x0 = s * SEAM,
      x1 = s * (SEAM + 0.046);
    bar(Math.min(x0, x1), Math.max(x0, x1), 0.02, TOP - 0.06, 0.05);
    for (const [y, h] of [
      [RAIL, 0.05],
      [0.07, 0.1],
    ])
      bar(...[s * (SEAM + 0.04), s * (wide(y) + 0.06)].sort((a, b) => a - b), y - h / 2, y + h / 2, 0.036);
    for (const y of [0.07, 0.96, RAIL, 2.72])
      lead(nail(0.017, 0.012, 6).clone().translate(0, 0, 0.021), s * (SEAM + 0.023), y, 0);
  }
  {
    // (what is between the leaves: `pane.w` two under nothing)
    const a = [
      [-SEAM, 0.02],
      [SEAM, 0.02],
      [SEAM, TOP - 0.06],
      [-SEAM, TOP - 0.06],
    ].map(([x, y]) => put(x, y, 0, [0, 0, 1], [0, 0, 1, -2]));
    idx.push(a[0], a[1], a[2], a[0], a[2], a[3]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('pane', new T.Float32BufferAttribute(own, 4));
  g.setIndex(idx);
  const uni = { uIn: { value: inGlass() }, uT: { value: 0 }, uLight: { value: 1 } },
    m = new T.Mesh(
      g,
      new T.ShaderMaterial({ uniforms: uni, vertexShader: PANE_V, fragmentShader: PANE_F, side: T.DoubleSide }),
    );
  m.update = (t) => {
    uni.uT.value = t;
    uni.uLight.value = 0.96 + 0.07 * Math.sin(t * 1.7) + 0.03 * Math.sin(t * 4.3);
  };
  return m;
};

// ---- the pan: the sand before the door run to glass. `hl`: how high the ground is (local); it is `r` from its middle (x, z) to its edge, more
// or less; the door stands at `door` ([x, y, z] in the world) and its light lies in the pan while `set.door` is 1
export const pan = (hl, [cx, cz], r, door) => {
  const NA = 72,
    NR = 15,
    lump = noise(83, 6),
    fine = noise(85, 23),
    rag = noise(87, 11, 1),
    rag2 = noise(89, 31, 1),
    pos = [],
    uv = [],
    col = [],
    idx = [],
    rim = (a) => r * (1 + 0.13 * rag(a, 0) + 0.05 * rag2(a, 0));
  for (let j = 0; j <= NR; j++)
    for (let i = 0; i <= NA; i++) {
      const u = i / NA,
        f = 1 - (1 - j / NR) ** 1.35,
        R = rim(u) * f,
        x = cx + Math.sin(u * PI * 2) * R,
        z = cz + Math.cos(u * PI * 2) * R,
        w = lump(x * 0.13 + 7, z * 0.13 + 7),
        w2 = fine(x * 0.13 + 7, z * 0.13 + 7);
      pos.push(x, hl(x, z) + 0.019 + 0.006 * w * sm(1, 0.7, f), z);
      uv.push(x * 0.42, z * 0.42);
      // how much sand lies on it, from its edge in (at its edge there is nothing else to be seen)
      const dust = j === NR ? 1.3 : clamp(sm(0.62, 1, f + 0.1 * w + 0.06 * w2), 0, 1);
      col.push(dust, 0.8 + 0.4 * w2, 0);
      if (j < NR && i < NA) {
        const p = j * (NA + 1) + i;
        idx.push(p, p + NA + 1, p + NA + 2, p, p + NA + 2, p + 1);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('pan', new T.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const set = { uDoor: { value: 1 }, uIn: { value: inGlass() }, uPlates: { value: cracked() } },
    mat = new T.MeshLambertMaterial({
      color: 0xffffff,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, set, { uAt: { value: new T.Vector3(...door) } });
    s.vertexShader = s.vertexShader
      .replace(
        'void main() {',
        'attribute vec3 pan;\nvarying vec3 vPan;\nvarying vec2 vOn;\nvarying vec3 vAt;\nvoid main() {',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvPan = pan;\nvOn = uv;\nvAt = ( modelMatrix * vec4( position, 1.0 ) ).xyz;',
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        'void main() {',
        `uniform sampler2D uIn;
        uniform sampler2D uPlates;
        uniform float uDoor;
        uniform vec3 uAt;
        varying vec3 vPan;
        varying vec2 vOn;
        varying vec3 vAt;
        vec4 in0;
        vec4 crk;
        void main() {`,
      )
      .replace(
        '#include <map_fragment>',
        `vec3 eye0 = normalize( cameraPosition - vAt );
        vec2 slide = eye0.xz / max( eye0.y, 0.22 ) * 0.16;
        crk = texture2D( uPlates, vOn );
        in0 = texture2D( uIn, vOn * 0.9 + 0.3 );
        // the same cracks where they go down into it, fainter: it is as thick as a hand is long
        float below = texture2D( uPlates, vOn - slide * 0.42 ).r;
        float cloud = texture2D( uIn, vOn * 0.4 - slide * 0.3 ).b;
        // bottle glass, all but black where it is deep
        vec3 body = mix( vec3( 0.008, 0.026, 0.024 ), vec3( 0.03, 0.105, 0.088 ), cloud * vPan.y );
        body += vec3( 0.07, 0.15, 0.13 ) * below * 0.55 + vec3( 0.2, 0.31, 0.27 ) * crk.r + vec3( 0.09, 0.14, 0.12 ) * crk.g;
        diffuseColor.rgb = body;
        // sand blown over it: thick at its edge, in along the cracks
        float over0 = vPan.x * 0.86 + 0.3 * ( in0.a - 0.5 ) - 0.2 * ( in0.b - 0.5 ) + 0.22 * crk.r * smoothstep( 0.05, 0.4, vPan.x );
        diffuseColor.a = 1.0 - smoothstep( 0.42, 0.62, over0 );`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          // what lies in it as in still water: the sky, the sun's path, and the door
          vec2 lean = ( crk.ba - 0.5 ) * 0.085 + ( in0.ag - 0.5 ) * 0.03;
          vec3 up = normalize( vec3( lean.x, 1.0, lean.y ) );
          vec3 R = reflect( - eye0, up );
          float nv = max( dot( up, eye0 ), 0.0 ), F = 0.045 + 0.8 * pow( 1.0 - nv, 4.0 ), F0 = F;
          vec3 sky = vec3( 0.5 );
          #if NUM_HEMI_LIGHTS > 0
            sky = hemisphereLights[ 0 ].skyColor * RECIPROCAL_PI;
          #endif
          sky = mix( sky * vec3( 1.25, 1.05, 0.85 ), sky * 0.7, smoothstep( 0.02, 0.5, R.y ) );
          float lum = dot( reflectedLight.directDiffuse, vec3( 0.33 ) ) / max( dot( diffuseColor.rgb, vec3( 0.33 ) ), 0.01 );
          #if NUM_DIR_LIGHTS > 0
            float g0 = max( dot( normalize( ( viewMatrix * vec4( R, 0.0 ) ).xyz ), directionalLights[ 0 ].direction ), 0.0 );
            sky += directionalLights[ 0 ].color * ( 0.35 * pow( g0, 10.0 ) + 1.6 * pow( g0, 160.0 ) ) * smoothstep( 0.05, 0.4, lum );
            // and low down, all round, the sides of the hollow: seen from near the ground it is these that lie in it, not the sky
            vec3 dune = vec3( 0.56, 0.35, 0.14 ) * directionalLights[ 0 ].color * RECIPROCAL_PI * ( 0.62 + 0.3 * in0.a );
            float side = atan( R.x, R.z ), ridge = 0.2 + 0.035 * sin( side * 3.0 + 0.7 ) + 0.02 * sin( side * 7.0 );
            float open = smoothstep( - 0.012, 0.03, R.y - ridge );
            sky = mix( dune, sky, open );
            F *= mix( 0.42, 1.0, open ); // (it is dark glass still, and not a sheet of sand)
          #endif
          float t0 = ( uAt.z - vAt.z ) / ( abs( R.z ) < 1e-3 ? 1e-3 : R.z );
          if ( uDoor > 0.0 && t0 > 0.0 ) {
            vec3 h = vAt + R * t0 - uAt;
            float w = 1.13 - 0.1 * h.y - 0.06 * h.y * h.y, soft = 0.03 + 0.05 * t0, x = abs( h.x );
            float up1 = step( 0.0, h.y );
            float glassy = smoothstep( soft, - soft, x - w ) * up1;
            float jamb = smoothstep( soft, - soft, x - w - 0.62 * smoothstep( 4.4, 1.0, h.y ) ) * up1 * ( 1.0 - glassy );
            float heart = exp( - ( h.x * h.x + ( h.y - 1.75 ) * ( h.y - 1.75 ) * 0.4 ) * 0.6 );
            sky = mix( sky, vec3( 0.05, 0.3, 0.29 ), jamb * uDoor );
            sky = mix( sky, mix( vec3( 0.06, 0.46, 0.43 ), vec3( 0.62, 1.12, 1.04 ), heart ), glassy * uDoor );
            F = mix( F, min( 1.0, F0 * 1.4 + 0.1 ), glassy * uDoor ); // (its light is stronger than the day's)
          }
          outgoingLight = mix( outgoingLight, sky, F * ( 1.0 - 0.7 * crk.r ) );
        }
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'pan';
  const m = new T.Mesh(g, mat);
  m.receiveShadow = true;
  m.renderOrder = ON_GROUND.glass; // (before the prints and the blood that lie on it)
  m.door = (k) => {
    set.uDoor.value = k;
  };
  return m;
};

// ---- the pieces. Every bit of glass on the ground is of one stuff: those that lie there from the first, and those the door breaks into. A
// piece says of itself which it is (`bit.x`: how late it lights, 0 to 1; 2: never; 3: the sword) and where on it a place is (`bit.yzw`)
const BIT_V = /* glsl */ `
attribute vec4 bit;
uniform float uLit;
uniform float uSword;
varying vec3 vN;
varying vec3 vW;
varying vec3 vOn;
varying float vLit;
void main() {
  vN = mat3( modelMatrix ) * normal;
  vOn = bit.yzw;
  vLit = bit.x > 2.5 ? uSword : bit.x > 1.5 ? 0.0 : smoothstep( bit.x - 0.002, bit.x + 0.002, uLit * 1.004 - 0.002 );
  vec4 w = modelMatrix * vec4( position, 1.0 );
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const BIT_F = /* glsl */ `
uniform sampler2D uIn;
uniform vec3 uSky;
uniform vec3 uLow;
uniform vec3 uSun;
varying vec3 vN;
varying vec3 vW;
varying vec3 vOn;
varying float vLit;
void main() {
  vec3 N = normalize( vN ), V = normalize( cameraPosition - vW );
  if ( dot( N, V ) < 0.0 ) N = - N;
  float nv = max( dot( N, V ), 0.0 );
  vec3 R = reflect( - V, N );
  vec3 lie = abs( N );
  vec4 in0 = texture2D( uIn, ( lie.y > 0.6 ? vW.xz : lie.x > lie.z ? vW.yz : vW.xy ) * 0.9 );
  // (drawn glass: it is not quite flat, and there are streaks along it; and from near by, the ripples it broke with and what is caught in it)
  vec4 in1 = texture2D( uIn, vOn.xy * vec2( 0.21, 0.13 ) + vW.xz * 0.7 );
  float by = smoothstep( 4.0, 1.2, distance( cameraPosition, vW ) );
  vec3 T0 = normalize( cross( N, vec3( 0.31, 0.2, 0.93 ) ) );
  N = normalize( N + T0 * ( ( in0.a - 0.5 ) * 0.16 + ( in1.a - 0.5 ) * 0.5 * by ) );
  R = reflect( - V, N );
  // dull: one sees down through it to the dark of what it lies on, greener the farther in, and its broken edges are pale
  float F = 0.07 + 0.85 * pow( 1.0 - nv, 3.5 ), edge = vOn.z;
  vec3 sky = mix( uLow, uSky, smoothstep( 0.05, 0.6, R.y ) );
  float sun = max( dot( R, normalize( uSun ) ), 0.0 );
  vec3 c = mix( vec3( 0.012, 0.07, 0.068 ), vec3( 0.04, 0.2, 0.18 ), in0.g );
  c += vec3( 0.03, 0.12, 0.11 ) * smoothstep( 0.55, 0.95, in0.r );
  c *= 1.0 + by * ( 1.3 * in1.g - 0.65 );
  c += vec3( 0.06, 0.2, 0.18 ) * smoothstep( 0.5, 0.9, in1.r ) * by;
  c = mix( c, vec3( 0.2, 0.5, 0.45 ) * ( 0.6 + 0.6 * in0.a ), edge * edge * 0.85 );
  c = mix( c, sky, F );
  c += vec3( 1.0, 0.86, 0.66 ) * ( 0.1 * pow( sun, 8.0 ) + 1.6 * pow( sun, 120.0 ) );
  // lit: from its middle, a slit of it first, and out to its edges
  float slit = exp( - pow( abs( vOn.x ) * 5.5, 2.0 ) - pow( vOn.y * 1.15, 4.0 ) ), wide0 = smoothstep( 0.25, 1.0, vLit );
  vec3 glow = vec3( 0.06, 0.52, 0.47 ) * wide0 * ( 0.75 + 0.35 * in0.r ) + vec3( 0.7, 1.85, 1.68 ) * slit * smoothstep( 0.0, 0.5, vLit );
  glow += vec3( 0.25, 0.75, 0.68 ) * edge * wide0;
  c = mix( c, c * 0.5, wide0 ) + glow;
  gl_FragColor = vec4( c, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
let bitMat;
export const bitMaterial = () => {
  if (bitMat) return bitMat;
  bitMat = new T.ShaderMaterial({
    uniforms: {
      uIn: { value: inGlass() },
      uLit: { value: 0 },
      uSword: { value: 0 },
      uSky: { value: new T.Color(0x6f86b4) },
      uLow: { value: new T.Color(0x7a6249) },
      uSun: { value: new T.Vector3(-6, 15, 40) },
    },
    vertexShader: BIT_V,
    fragmentShader: BIT_F,
    side: T.DoubleSide,
  });
  return bitMat;
};
// a heap of them that will be one shape
export const bits = () => {
  const pos = [],
    nor = [],
    own = [],
    idx = [],
    p3 = new T.Vector3(),
    n3 = new T.Vector3(),
    N3 = new T.Matrix3(),
    v = (m, x, y, z, nx, ny, nz, b) => {
      p3.set(x, y, z).applyMatrix4(m).toArray(pos, pos.length);
      n3.set(nx, ny, nz).applyMatrix3(N3).normalize().toArray(nor, nor.length);
      own.push(...b);
      return pos.length / 3 - 1;
    };
  const B = {
    // a flat piece cut to an outline (x, y, in metres; its face toward z), `d` thick, broken all round; `m` puts it where it lies;
    // `when`: bit.x
    flat(m, line, d, when, bevel = 0.35) {
      N3.setFromMatrix4(m);
      const n = line.length,
        b = Math.min(d * 0.8, Math.sqrt(Math.abs(areaOf(line))) * 0.13),
        inn = inset(line, b),
        ry = Math.max(...line.map((e) => Math.abs(e[1]))) || 1,
        rx = Math.max(...line.map((e) => Math.abs(e[0]))) || 1,
        w = (e, k) => [when, e[0] / rx, e[1] / ry, k],
        face = inn.map((e) => v(m, e[0], e[1], d, 0, 0, 1, w(e, 0)));
      for (let i = 1; i < n - 1; i++) idx.push(face[0], face[i], face[i + 1]);
      for (let i = 0; i < n; i++) {
        const e = line[i],
          f = line[(i + 1) % n],
          l = Math.hypot(f[0] - e[0], f[1] - e[1]) || 1,
          nx = (f[1] - e[1]) / l,
          ny = -(f[0] - e[0]) / l,
          a = v(m, e[0], e[1], d * bevel, nx, ny, 0.9, w(e, 1)),
          c = v(m, f[0], f[1], d * bevel, nx, ny, 0.9, w(f, 1)),
          g = v(m, ...inn[(i + 1) % n], d, nx, ny, 0.9, w(inn[(i + 1) % n], 0.7)),
          h = v(m, ...inn[i], d, nx, ny, 0.9, w(inn[i], 0.7)),
          s = v(m, e[0], e[1], d * bevel, nx, ny, 0, w(e, 0.4)),
          t = v(m, f[0], f[1], d * bevel, nx, ny, 0, w(f, 0.4)),
          y = v(m, f[0], f[1], -d * 0.6, nx, ny, 0, w(f, 0)),
          z = v(m, e[0], e[1], -d * 0.6, nx, ny, 0, w(e, 0));
        idx.push(a, c, g, a, g, h, z, y, t, z, t, s);
      }
      return B;
    },
    // a length of a jamb, `l` long and `r` through, broken at both ends; it lies along y
    lump(m, l, r, when, q) {
      N3.setFromMatrix4(m);
      const g = sheaf((q() * 1e6) | 0)
          .grow(new T.Vector3(0, -l / 2, 0), new T.Vector3(0, l / 2, 0), r, {
            n: q() < 0.5 ? 5 : 6,
            snap: 0.85 + 0.1 * q(),
            cap: true,
            steps: 1,
            edge: Math.min(0.006, r * 0.14),
            dark: 0.001,
          })
          .shape(),
        { position: p, normal: n, color: c } = g.attributes,
        o = pos.length / 3;
      for (let i = 0; i < p.count; i++) {
        const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
        v(m, x, y, z, n.getX(i), n.getY(i), n.getZ(i), [when, x / r, (2 * y) / l, sm(1.05, 1.4, c.getY(i))]);
      }
      idx.push(...Array.from(g.index.array, (i) => i + o));
      return B;
    },
    // the last of a glass sword, from where it broke to its point: `l` long, `w` across at the break; it lies along y, its point up it
    point(m, l, w) {
      N3.setFromMatrix4(m);
      const rows = 9,
        // across it: edge, the ground flat, the ridge beside the hollow, the hollow, and so back
        sec = [
          [-1, 0, 1],
          [-0.86, 0.34, 0.5],
          [-0.3, 0.86, 0.6],
          [0, 0.5, 0],
          [0.3, 0.86, 0.6],
          [0.86, 0.34, 0.5],
          [1, 0, 1],
        ],
        t = 0.0145,
        P = [];
      for (let j = 0; j <= rows; j++) {
        const u = j / rows,
          y0 = -l / 2,
          // (it keeps its width, and comes to its point over the last third)
          k = u < 0.62 ? lerp(1, 0.86, u / 0.62) : 0.86 * Math.sqrt(Math.max(0, 1 - ((u - 0.62) / 0.38) ** 1.7));
        P.push(
          sec.map(([x, z, e], i) => {
            const jag = j ? 0 : 0.011 * Math.sin(i * 2.3 + 0.6) - 0.05 * x, // (it broke aslant, and not clean)
              hollow = i === 3 ? lerp(z, 1, sm(0.5, 0.72, u)) : z;
            return { p: [x * w * k, y0 + u * l + jag, hollow * t * (0.35 + 0.65 * k)], e: Math.max(e, j ? 0 : 0.9) };
          }),
        );
      }
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < sec.length - 1; i++) {
          const c = [P[j][i], P[j][i + 1], P[j + 1][i + 1], P[j + 1][i]],
            u = c[1].p.map((k, e) => k - c[0].p[e] + (c[2].p[e] - c[3].p[e])),
            f = c[3].p.map((k, e) => k - c[0].p[e] + (c[2].p[e] - c[1].p[e])),
            nm = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]],
            ids = c.map((o) => v(m, ...o.p, ...nm, [3, o.p[0] / w, (2 * o.p[1]) / l, o.e]));
          idx.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
        }
      return B;
    },
    done() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      g.setAttribute('bit', new T.Float32BufferAttribute(own, 4));
      g.setIndex(idx);
      return new T.Mesh(g, bitMaterial());
    },
  };
  return B;
};
// outlines for bits of a pane: what the Glass Door's own glass broke into, each about its middle and a measure of 1 across
let lines;
export const outline = (i) => {
  lines ||= shattered().map((p) => {
    const x = p.reduce((s, e) => s + e[0], 0) / p.length,
      y = p.reduce((s, e) => s + e[1], 0) / p.length,
      k = 1 / Math.sqrt(areaOf(p));
    return p.map((e) => [(e[0] - x) * k, (e[1] - y) * k]);
  });
  return lines[i % lines.length];
};
