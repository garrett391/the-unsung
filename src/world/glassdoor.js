import * as T from 'three';
import { PI, clamp, lerp, rng } from '../core/util.js';
import { arc, block, cut, nail, noise, ring, sm, turned, work } from './craft.js';

// The Glass Door, at the end of the vault (level.js puts it there; docs/story.md says what it is). Made again in Dec 2026: the owner
// found it blobby from near by, and it is looked at longer than anything else in the prologue.
//   the glass   panes of old thick glass, cut like a pane that was once shattered from its heart and leaded together again. Each is
//               its own shape with a cut edge, and bends what is behind it its own way. The light is in the glass, not in a painting.
//   the iron    a heavy grid before it on each leaf, riveted, and a boss at each corner that a chain is made fast to
//   the seal    gold: a broad ring with beaded edges and marks nobody reads, a smaller one, and the lozenge between them
//   the chains  links, each of which falls by itself when the seal goes
//   the stone   a doorway in two orders with a carved head
// Whatever glows here is lit by itself, and what stands before it (iron, gold, lead) is painted as it would be by that light: dark,
// with the glass's own light along its edges (`metal`). None of it asks anything of the lamps, so it is cheaper than what it replaced.
const Z = -27.75, // the glass
  ZF = -27.68, // the iron before it
  HEART = [0, 3.3], // the middle of the seal, and of the breaks in the glass
  W2 = 1.9, // half as wide as the doorway
  Y0 = 0.1,
  Y1 = 6.5;
export { HEART };

// ---- the metals: how one looks from each side of a ball of it, standing before the Door
const metal = (of) => {
  const n = 128,
    d = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let x = ((i + 0.5) / n) * 2 - 1,
        y = ((j + 0.5) / n) * 2 - 1;
      const l = Math.hypot(x, y);
      if (l > 0.995) {
        x *= 0.995 / l;
        y *= 0.995 / l;
      }
      const c = of(x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))),
        o = (j * n + i) * 4;
      for (let k = 0; k < 3; k++) d[o + k] = clamp(255 * c[k], 0, 255);
      d[o + 3] = 255;
    }
  const t = new T.DataTexture(d, n, n, T.RGBAFormat);
  t.colorSpace = T.SRGBColorSpace;
  t.minFilter = t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return new T.MeshMatcapMaterial({ matcap: t, vertexColors: true, fog: false });
};
const mix = (a, b, t) => a.map((k, i) => lerp(k, b[i], t));
// the hall's light from before it and above, in two steps, and the Door's own round the edges
const lit = (low, mid, high, edge) => (x, y, z) => {
  const a = x * -0.35 + y * 0.62 + z * 0.7,
    b = x * 0.42 + y * 0.3 + z * 0.86;
  let c = mix(low, mid, 0.55 * sm(0.1, 0.24, a) + 0.45 * sm(0.42, 0.6, a));
  c = mix(c, high, 0.75 * sm(0.9, 0.95, a) + 0.3 * sm(0.965, 0.985, b));
  return mix(c, edge, sm(0.5, 0.16, z) * (0.55 + 0.45 * sm(-0.6, 0.5, y)));
};

// ---- the glass
// What is in it, painted once (four things, a colour each): light moving deep in it; the streaks it was drawn with, and bubbles; frost;
// and the streaks alone, wide.
let within;
export const inGlass = () => (within ||= paintGlass());
const paintGlass = () => {
  const n = 256,
    a = noise(61, 4),
    b = noise(63, 9),
    s = noise(65, 5, 31),
    s2 = noise(67, 11, 90),
    f = noise(69, 13),
    f2 = noise(71, 47),
    q = rng(73),
    bub = Array.from({ length: 46 }, () => [q(), q(), 0.003 + q() * q() * 0.007]),
    d = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n,
        v = (j + 0.5) / n,
        w = 0.06 * a(v, u),
        deep = Math.abs(a(u + w, v) + 0.5 * b(u, v + w)),
        o = (j * n + i) * 4,
        ice = Math.abs(f(u + 0.03 * b(v, u), v)) + 0.45 * Math.abs(f2(u, v));
      let k = 0.5 + 0.3 * s((u + 0.05 * a(u, v) + 1) % 1, v) + 0.2 * s2((u + 0.04 * b(u, v) + 1) % 1, v);
      for (const [x, y, r] of bub) {
        // a bubble: a bright ring, brighter on the side the light is
        const dx = u - x - Math.round(u - x),
          dy = v - y - Math.round(v - y),
          e = Math.hypot(dx, dy) / r;
        if (e < 1.5) k += 0.34 * Math.exp(-(((e - 1) / 0.28) ** 2)) * (0.7 + 0.5 * (dy / r));
      }
      d[o] = clamp(255 * (1 - 1.25 * deep), 0, 255);
      d[o + 1] = clamp(255 * k, 0, 255);
      d[o + 2] = clamp(255 * (1 - 2.1 * ice), 0, 255);
      d[o + 3] = clamp(255 * (0.5 + 0.34 * s((u + 0.05 * a(u, v) + 1) % 1, v) + 0.2 * b(u, v)), 0, 255);
    }
  const t = new T.DataTexture(d, n, n, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
};

// Him, shut in: his helm and the glass grown out of it, his shoulders, his arms hanging, his cloak (his own look in data.js, stood up
// straight). A shade two metres and seven tenths high, in metres from his feet, a little soft: he is a pace behind the glass.
const SHADE = [1.9, 2.75];
const hisShade = () => {
  const w = 132,
    h = 192,
    c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#fff';
  const X = (x) => (x / SHADE[0] + 0.5) * w,
    Y = (y) => (1 - y / SHADE[1]) * h,
    area = (pts, both) => {
      for (const s of both ? [1, -1] : [1]) {
        g.beginPath();
        pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](X(x * s), Y(y)));
        g.closePath();
        g.fill();
      }
    },
    spike = (x, y, l, lean, b) => {
      const dx = Math.sin(lean),
        dy = Math.cos(lean);
      area([
        [x - dy * b, y + dx * b],
        [x - dy * b * 0.8 + dx * l * 0.66, y + dx * b * 0.8 + dy * l * 0.66],
        [x + dx * l, y + dy * l],
        [x + dy * b * 0.9 + dx * l * 0.58, y - dx * b * 0.9 + dy * l * 0.58],
        [x + dy * b, y - dx * b],
      ]);
    };
  // the helm
  area([
    [0, 1.76],
    [0.1, 1.79],
    [0.142, 1.88],
    [0.15, 2.06],
    [0.128, 2.13],
    [0.07, 2.175],
    [-0.07, 2.175],
    [-0.128, 2.13],
    [-0.15, 2.06],
    [-0.142, 1.88],
    [-0.1, 1.79],
  ]);
  for (const [x, l, a, b] of [
    [-0.135, 0.3, -0.3, 0.026],
    [-0.085, 0.47, -0.17, 0.032],
    [-0.03, 0.36, -0.05, 0.026],
    [0.025, 0.54, 0.04, 0.034],
    [0.08, 0.38, 0.16, 0.028],
    [0.13, 0.43, 0.29, 0.03],
  ])
    spike(x, 2.08, l, a, b);
  // gorget, shoulders, arms with the hands hanging
  area([
    [0.2, 1.7],
    [0.09, 1.83],
    [-0.09, 1.83],
    [-0.2, 1.7],
  ]);
  area(
    [
      [0.0, 1.76],
      [0.19, 1.74],
      [0.3, 1.765],
      [0.415, 1.72],
      [0.475, 1.62],
      [0.485, 1.5],
      [0.445, 1.42],
      [0.44, 1.27],
      [0.465, 1.21],
      [0.455, 1.03],
      [0.475, 0.97],
      [0.455, 0.86],
      [0.415, 0.74],
      [0.37, 0.77],
      [0.36, 0.95],
      [0.335, 1.2],
      [0.31, 1.42],
      [0.245, 1.32],
      [0.215, 1.08],
      [0.265, 0.86],
      [0.24, 0.42],
      [0.2, 0.0],
      [0.04, 0.0],
      [0.02, 0.6],
      [0.0, 0.7],
    ],
    true,
  );
  for (const [x, l, a, b] of [
    [0.27, 0.4, 0.02, 0.05],
    [0.355, 0.5, 0.24, 0.055],
    [0.42, 0.28, 0.52, 0.045],
  ])
    spike(x, 1.68, l, a, b);
  // the cloak behind him, ragged at the hem (thinner: some light comes through it)
  const px = g.getImageData(0, 0, w, h).data;
  g.fillStyle = '#fff';
  area([
    [-0.3, 1.7],
    [0.3, 1.7],
    [0.4, 1.2],
    [0.56, 0.6],
    [0.7, 0.16],
    [0.62, 0.22],
    [0.55, 0.05],
    [0.42, 0.17],
    [0.3, 0.02],
    [-0.28, 0.02],
    [-0.36, 0.16],
    [-0.5, 0.06],
    [-0.57, 0.24],
    [-0.66, 0.13],
    [-0.52, 0.62],
    [-0.4, 1.2],
  ]);
  const all = g.getImageData(0, 0, w, h).data;
  let a = Float32Array.from({ length: w * h }, (_, i) => Math.max(px[i * 4] / 255, (0.8 * all[i * 4]) / 255));
  for (let pass = 0; pass < 2; pass++) {
    const b = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let s = 0;
        for (let j = -1; j <= 1; j++)
          for (let i = -1; i <= 1; i++) s += a[clamp(y + j, 0, h - 1) * w + clamp(x + i, 0, w - 1)];
        b[y * w + x] = s / 9;
      }
    a = b;
  }
  const d = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const e = Math.min(x, w - 1 - x, y); // (nothing at the painting's own edges, or they would be drawn out over the glass)
      d[(h - 1 - y) * w + x] = e < 1 ? 0 : 255 * a[y * w + x];
    }
  const t = new T.DataTexture(d, w, h, T.RedFormat);
  t.unpackAlignment = 1;
  t.minFilter = t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
};

const VERT = /* glsl */ `
attribute vec4 pane;
varying vec3 vP;
varying vec3 vW;
varying vec4 vPane;
varying float vCut;
void main() {
  vP = position;
  vPane = pane;
  vCut = normal.x;
  vec4 w = modelMatrix * vec4( position, 1.0 );
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
// `pane`: which way it bends what is behind it (x, y), how light a piece of glass it is (z), how far in from its lead (w: 0 to 1).
// `vCut`: how much the cut edge there throws the light at us, or away.
const FRAG = /* glsl */ `
uniform sampler2D uIn;
uniform sampler2D uHim;
uniform float uT;
uniform float uLight;
uniform float uFlare;
uniform float uShade;
uniform float uEyes;
varying vec3 vP;
varying vec3 vW;
varying vec4 vPane;
varying float vCut;
void main() {
  vec3 V = normalize( cameraPosition - vW );
  vec2 slope = V.xy / max( V.z, 0.3 );
  vec2 p = vP.xy;
  vec2 far = p - slope * 0.5 + vPane.xy * 1.6;
  float deep = texture2D( uIn, far * 0.17 + vec2( 0.0, uT * 0.006 ) ).r;
  // (the streaks run each pane's own way: it was cut from the sheet as it came)
  float ta = vPane.x * 57.0, tc = cos( ta ), ts = sin( ta );
  vec2 cutp = mat2( tc, - ts, ts, tc ) * p;
  vec3 in1 = texture2D( uIn, cutp * vec2( 0.3, 0.42 ) + vPane.xy * 7.0 - slope * 0.03 ).rgb;
  float frost = texture2D( uIn, p * 0.9 + vPane.yx * 5.0 ).b;
  // the light: strongest at its heart, behind the seal, and going down into the dark at the corners
  float r = length( ( far - vec2( ${HEART[0].toFixed(2)}, ${HEART[1].toFixed(2)} ) ) * vec2( 1.0, 0.72 ) );
  float I = 0.1 + 0.74 * exp( - r * r * 0.3 );
  I *= vPane.z * ( 0.66 + 0.62 * deep );
  I += ( 0.05 + 0.13 * I ) * ( in1.g - 0.5 ) * 2.0;
  float in0 = smoothstep( 0.0, 1.0, vPane.w );
  I *= 0.5 + 0.5 * in0;
  // the cut edge of each pane
  float glint = 0.6 + 0.4 * sin( dot( slope, vec2( 5.0, 3.0 ) ) + vPane.x * 60.0 );
  I += vCut * ( vCut > 0.0 ? 0.42 * glint : 0.3 );
  // frost, in from the lead and thick at the foot of the Door
  float rime = smoothstep( 0.62, 0.0, vPane.w ) * 0.5 + smoothstep( 1.5, 0.1, vP.y ) * 0.75 + smoothstep( 1.25, 1.9, abs( vP.x ) ) * 0.4;
  float ice = smoothstep( 0.42, 0.95, frost ) * clamp( rime, 0.0, 1.0 );
  I += 0.24 * ice;
  // him
  vec2 him = p - slope * 0.3 + vPane.xy * 0.3 - vec2( 0.45, 0.0 );
  float dark = 0.0;
  if ( uShade > 0.0 ) {
    dark = texture2D( uHim, him / vec2( ${SHADE[0].toFixed(2)}, ${SHADE[1].toFixed(2)} ) + vec2( 0.5, 0.0 ) ).r;
    dark *= step( abs( him.x ), ${(SHADE[0] / 2).toFixed(3)} ) * step( him.y, ${SHADE[1].toFixed(2)} ) * uShade;
    I *= 1.0 - 0.94 * dark * ( 1.0 - 0.25 * ice );
  }
  I = max( I, 0.0 ) * uLight + uFlare * ( 0.25 + 0.75 * I );
  vec3 c = mix( vec3( 0.004, 0.05, 0.062 ), vec3( 0.03, 0.34, 0.325 ), smoothstep( 0.02, 0.34, I ) );
  c = mix( c, vec3( 0.27, 0.86, 0.79 ), smoothstep( 0.26, 0.74, I ) );
  c = mix( c, vec3( 0.98, 1.16, 1.1 ), smoothstep( 0.68, 1.2, I ) );
  c += vec3( 0.2, 0.3, 0.28 ) * ice * 0.35 * uLight * ( 1.0 - 0.7 * dark );
  c *= 1.0 - 0.72 * dark; // (he is the darkest thing in the glass)
  if ( uEyes > 0.0 ) {
    // two slits with a light in them, and what it does to the glass
    vec2 e = vec2( abs( him.x ) - 0.064, him.y - 1.975 - abs( him.x ) * 0.3 );
    float open = 0.015 * ( 1.0 - e.x * e.x / 0.0014 );
    float slit = smoothstep( 0.0035, - 0.003, abs( e.y ) - open );
    float glow = exp( - dot( e, e ) * 300.0 );
    c = mix( c, vec3( 0.75, 1.9, 1.75 ), uEyes * slit );
    c += uEyes * glow * vec3( 0.05, 0.36, 0.33 );
  }
  gl_FragColor = vec4( c, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// What stands open behind the leaves: light, with depth to it, and nothing to be seen in it.
const FRAG_BEYOND = /* glsl */ `
uniform sampler2D uIn;
uniform float uT;
uniform float uOpen;
uniform float uFlare;
varying vec3 vP;
varying vec3 vW;
varying float vCut;
void main() {
  if ( vCut > 0.5 ) {
    // what falls on the sides of the doorway: strong at the back, gone at its front edge
    float k = clamp( vCut - 1.0, 0.0, 1.0 );
    vec3 m = mix( vec3( 0.08, 0.5, 0.48 ), vec3( 0.42, 0.95, 0.88 ), k );
    gl_FragColor = vec4( m * ( 1.0 + 0.2 * uFlare ), uOpen * k * ( 0.25 + 0.6 * k ) );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
  vec3 V = normalize( cameraPosition - vW );
  vec2 slope = V.xy / max( V.z, 0.3 );
  vec2 q = vP.xy - vec2( ${HEART[0].toFixed(2)}, 2.7 );
  float I = 0.0;
  for ( int i = 1; i <= 3; i ++ ) {
    float d = float( i );
    vec2 s = ( q - slope * d * 1.1 ) / ( 0.7 + d * 0.55 );
    float a = atan( s.y, s.x ), l = length( s );
    I += texture2D( uIn, vec2( l * 0.09 - uT * ( 0.03 - d * 0.005 ), a * 0.4775 + d * 0.31 ) ).a * 0.333;
  }
  float r = length( ( q - slope * 1.6 ) * vec2( 1.0, 0.55 ) );
  float g = exp( - r * r * 0.42 ) + ( I - 0.5 ) * 0.9;
  vec3 c = mix( vec3( 0.05, 0.42, 0.42 ), vec3( 0.3, 0.84, 0.78 ), smoothstep( - 0.1, 0.55, g ) );
  c = mix( c, vec3( 0.84, 1.12, 1.06 ), smoothstep( 0.5, 1.2, g ) ); // (white only at its heart: whoever stands before it is seen against it)
  gl_FragColor = vec4( c * ( 1.0 + 0.2 * uFlare ), uOpen );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---- how it broke: rays out from the heart, and between each two of them breaks across, no two alike
export const clip = (poly, ax, ay, c) => {
  // the part of it where ax * x + ay * y >= c
  const out = [];
  poly.forEach((p, i) => {
    const r = poly[(i + 1) % poly.length],
      a = ax * p[0] + ay * p[1] - c,
      b = ax * r[0] + ay * r[1] - c;
    if (a >= 0) out.push(p);
    if (a >= 0 !== b >= 0) {
      const t = a / (a - b);
      out.push([lerp(p[0], r[0], t), lerp(p[1], r[1], t)]);
    }
  });
  return out;
};
export const inset = (poly, d) =>
  poly.map((p, i) => {
    const n = poly.length,
      a = poly[(i + n - 1) % n],
      b = poly[(i + 1) % n],
      side = (u, v) => {
        const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1;
        return [-(v[1] - u[1]) / l, (v[0] - u[0]) / l];
      },
      s = side(a, p),
      t = side(p, b),
      k = Math.max(0.3, 1 + s[0] * t[0] + s[1] * t[1]);
    return [p[0] + ((s[0] + t[0]) / k) * d, p[1] + ((s[1] + t[1]) / k) * d];
  });
export const areaOf = (poly) =>
  poly.reduce((s, p, i) => {
    const r = poly[(i + 1) % poly.length];
    return s + (p[0] * r[1] - r[0] * p[1]) / 2;
  }, 0);
const RINGS = [0, 0.62, 1.12, 1.72, 2.45, 3.25, 4.6];
// (`whole`: at its heart one piece is left, of five corners or so, in place of a star of thin ones)
export const shattered = ({ seed = 417, rays: RAYS = 17, rings = RINGS, whole = false } = {}) => {
  const q = rng(seed),
    Q = (a, b) => a + q() * (b - a),
    rays = Array.from({ length: RAYS }, (_, i) => ((i + Q(-0.24, 0.24)) / RAYS) * PI * 2 + 0.11),
    last = rings.length - 1,
    knot = rays.map((a) =>
      rings.map((r, j) => {
        const R = r * (j && j < last ? Q(0.88, 1.13) : 1),
          A = a + (j > 1 ? Q(-0.035, 0.035) : 0);
        return [HEART[0] + Math.sin(A) * R, HEART[1] + Math.cos(A) * R];
      }),
    ),
    panes = [];
  for (let i = 0; i < RAYS; i++) {
    const a = knot[i],
      b = knot[(i + 1) % RAYS];
    let j = whole ? 1 : 0;
    while (j < last) {
      // (some breaks are missing, so the panes are not all of a size)
      const s = j > 0 && j < last - 1 && q() < 0.26 ? 2 : 1,
        e = Math.min(last, j + s),
        poly = j ? [a[j], a[e], b[e], b[j]] : [a[0], a[e], b[e]];
      // now and then one is cracked across once more
      const clear = Math.hypot((poly[0][0] + poly[2][0]) / 2 - 0.5, (poly[0][1] + poly[2][1]) / 2 - 2) < 0.75; // (his face is seen there)
      if (j > 1 && q() < 0.3 && !clear) {
        const m = lerp(0.3, 0.7, q()),
          u = [lerp(poly[0][0], poly[1][0], m), lerp(poly[0][1], poly[1][1], m)],
          k = 1 - m * 0.8,
          v = [lerp(poly[3][0], poly[2][0], k), lerp(poly[3][1], poly[2][1], k)];
        panes.push([poly[0], u, v, poly[3]], [u, poly[1], poly[2], v]);
      } else panes.push(poly);
      j = e;
    }
  }
  if (whole) panes.push(knot.map((k) => k[1]));
  return panes.map((p) => (areaOf(p) < 0 ? [...p].reverse() : p));
};

// `stone`: the vault's dressed stone, for the doorway
export const glassDoor = (stone) => {
  const root = new T.Group(),
    mIron = metal(lit([0.022, 0.03, 0.038], [0.085, 0.115, 0.135], [0.36, 0.44, 0.47], [0.1, 0.5, 0.47])),
    mGold = metal(lit([0.13, 0.066, 0.018], [0.5, 0.31, 0.088], [1.0, 0.85, 0.5], [0.42, 0.72, 0.5])),
    uni = {
      uIn: { value: inGlass() },
      uHim: { value: hisShade() },
      uT: { value: 0 },
      uLight: { value: 1 },
      uFlare: { value: 0 },
      uShade: { value: 0 },
      uEyes: { value: 0 },
      uOpen: { value: 0 },
    },
    mGlass = new T.ShaderMaterial({ uniforms: uni, vertexShader: VERT, fragmentShader: FRAG }),
    q = rng(97),
    Q = (a, b) => a + q() * (b - a),
    panes = shattered(),
    LEAD = 0x9aa6ac;

  // ---- the two leaves: glass, and the lead and iron on it
  const leaves = [-1, 1].map((s) => {
    const lf = new T.Group(),
      pos = [],
      nor = [],
      pane = [],
      idx = [],
      W = work(),
      done = new Set();
    lf.userData.s = s;
    for (const whole of panes) {
      let p = clip(whole, s, 0, 0);
      p = clip(p, -s, 0, -W2);
      p = clip(p, 0, 1, Y0);
      p = clip(p, 0, -1, -Y1);
      p = p.filter((a, i) => {
        const b = p[(i + 1) % p.length];
        return Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.012;
      });
      if (p.length < 3 || areaOf(p) < 0.004) continue;
      // three outlines, one inside another: under the lead, the foot of the cut, and well in
      const d = Math.min(0.13, Math.sqrt(areaOf(p)) * 0.24),
        rows = [p, inset(p, Math.min(0.034, d * 0.45)), inset(p, d)],
        bend = [Q(-0.055, 0.055), Q(-0.055, 0.055)],
        tone = q() < 0.2 ? Q(0.42, 0.62) : Q(0.78, 1.2),
        // (and it is thicker at one side than the other, so darker there)
        lean = Q(0, 6.3),
        cx = p.reduce((s, a) => s + a[0], 0) / p.length,
        cy = p.reduce((s, a) => s + a[1], 0) / p.length,
        n = p.length,
        at = (x, y, w, e) => {
          pos.push(x, y, Z);
          nor.push(e, 0, 1);
          pane.push(bend[0], bend[1], tone * (1 + 0.42 * ((x - cx) * Math.cos(lean) + (y - cy) * Math.sin(lean))), w);
          return pos.length / 3 - 1;
        };
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n,
          l = Math.hypot(p[j][0] - p[i][0], p[j][1] - p[i][1]) || 1,
          // the way that edge faces, and so whether it catches the light
          f = clamp((-(p[j][1] - p[i][1]) / l) * -0.45 + ((p[j][0] - p[i][0]) / l) * -0.8, -1, 1),
          a = at(...rows[0][i], 0, f),
          b = at(...rows[0][j], 0, f),
          c = at(...rows[1][j], 0.34, f),
          e = at(...rows[1][i], 0.34, f);
        idx.push(a, b, c, a, c, e);
        const g = at(...rows[1][i], 0.34, 0),
          h = at(...rows[1][j], 0.34, 0),
          k = at(...rows[2][j], 1, 0),
          m = at(...rows[2][i], 1, 0);
        idx.push(g, h, k, g, k, m);
      }
      const mid = rows[2].map(([x, y]) => at(x, y, 1, 0));
      for (let i = 1; i < n - 1; i++) idx.push(mid[0], mid[i], mid[i + 1]);
      // the lead round it (each strip once, though two panes share it)
      for (let i = 0; i < n; i++) {
        const [x0, y0] = p[i],
          [x1, y1] = p[(i + 1) % n],
          mx = (x0 + x1) / 2,
          my = (y0 + y1) / 2,
          key = `${mx.toFixed(2)},${my.toFixed(2)}`,
          l = Math.hypot(x1 - x0, y1 - y0);
        if (Math.abs(mx) < 0.02 || Math.abs(mx) > W2 - 0.02 || my < Y0 + 0.02 || my > Y1 - 0.02) continue;
        if (done.has(key)) continue;
        done.add(key);
        const a = 0.017,
          b = 0.008;
        W.put('iron', came(l, a, b), {
          at: [mx, my, Z + 0.004],
          turn: [0, 0, Math.atan2(y1 - y0, x1 - x0)],
          tint: LEAD,
          paint: (o, c) => c.multiplyScalar(0.82),
        });
        for (const [x, y] of [p[i], p[(i + 1) % n]]) {
          const k = `n${x.toFixed(2)},${y.toFixed(2)}`;
          if (done.has(k)) continue;
          done.add(k);
          W.put('iron', nail(Q(0.024, 0.03), 0.014, 7), { at: [x, y, Z + 0.006], turn: [0, 0, Q(0, 3)], tint: LEAD });
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('pane', new T.Float32BufferAttribute(pane, 4));
    g.setIndex(idx);
    lf.add(new T.Mesh(g, mGlass));

    // the iron
    const bar = (w, h, x, y, d = 0.05, z = 0, b = 0.012) =>
        W.put('iron', block(w, h, d, b), { at: [x, y, ZF + z], tint: 0xffffff }),
      rivet = (x, y, r = 0.02, z = 0.026) =>
        W.put('iron', nail(r, r * 0.62, 7), { at: [x, y, ZF + z], turn: [0, 0, Q(0, 3)], tint: 0xffffff });
    const H = Y1 - Y0,
      ym = (Y0 + Y1) / 2;
    bar(0.075, H, s * 0.64, ym, 0.05, 0.004);
    bar(0.13, H, s * (W2 - 0.065), ym, 0.05);
    bar(0.075, H, s * 0.0395, ym, 0.07, 0.006, 0.018); // the meeting stile
    for (const y of [1.55, 5.05]) bar(W2 - 0.08, 0.085, s * (W2 / 2 + 0.02), y, 0.046);
    bar(W2, 0.18, s * (W2 / 2), Y0 + 0.09, 0.056);
    bar(W2, 0.16, s * (W2 / 2), Y1 - 0.08, 0.056);
    for (const y of [1.55, 5.05]) {
      // where two bars cross: a forged flower, and a rivet through it
      W.put('iron', cut(flower(0.105), 0.016, 0.006), { at: [s * 0.64, y, ZF + 0.028], tint: 0xffffff });
      rivet(s * 0.64, y, 0.03, 0.043);
      W.put('iron', cut(flower(0.08), 0.014, 0.005), { at: [s * (W2 - 0.065), y, ZF + 0.024], tint: 0xffffff });
      rivet(s * (W2 - 0.065), y, 0.022, 0.037);
      rivet(s * 0.0395, y, 0.022, 0.041);
    }
    for (let y = Y0 + 0.32; y < Y1 - 0.2; y += 0.3) rivet(s * (W2 - 0.065), y, 0.016);
    for (let x = 0.2; x < W2 - 0.2; x += 0.24) {
      rivet(s * x, Y0 + 0.09, 0.018, 0.028);
      rivet(s * x, Y1 - 0.08, 0.018, 0.028);
    }
    // the bosses the chains are made fast to
    for (const y of [Y0 + 0.24, Y1 - 0.24]) {
      const o = { at: [s * (W2 - 0.11), y, ZF + 0.024], turn: [PI / 2, 0, 0], tint: 0xffffff };
      W.put(
        'iron',
        turned(
          [
            [0.13, 0],
            [0.125, 0.014],
            [0.095, 0.02],
            [0.085, 0.04],
            [0.045, 0.05],
            [0.035, 0.07],
            [0, 0.075],
          ],
          12,
        ),
        o,
      );
      for (let k = 0; k < 6; k++)
        rivet(s * (W2 - 0.11) + Math.sin(k * 1.047) * 0.109, y + Math.cos(k * 1.047) * 0.109, 0.011, 0.036);
      W.put('iron', ring(0.05, 0.013, { n: 12 }), {
        at: [s * (W2 - 0.15), y + (y > 3 ? -0.03 : 0.03), ZF + 0.075],
        turn: [0, 0.5 * s, 0],
        tint: 0xffffff,
      });
    }
    W.done(lf, { stuffs: { iron: mIron }, receive: false });
    root.add(lf);
    return lf;
  });

  // ---- the seal, in the pieces it breaks into: three of the great ring, the lesser ring with its darts, and the lozenge
  const sealG = new T.Group();
  root.add(sealG);
  {
    const T3 = PI * 2 * (1 / 3),
      cutAt = [0.35, 0.35 + T3 * 1.12, 0.35 + T3 * 2.05],
      piece = (fn, x = 0, y = 0) => {
        const W = work();
        fn(W);
        const g = W.shapes().gold,
          m = new T.Mesh(g, mGold);
        g.translate(-x, -y, 0);
        m.position.set(HEART[0] + x, HEART[1] + y, ZF + 0.05);
        m.castShadow = true;
        sealG.add(m);
        return m;
      },
      round = (W, rows, a, l, n) =>
        // (turned on y, then stood up to face the hall; `a` runs from the top toward his right)
        W.put('gold', arc(rows, a, l, n), { tint: 0xffffff }),
      marks = rng(29);
    cutAt.forEach((a, i) => {
      const l = (i < 2 ? cutAt[i + 1] : cutAt[0] + PI * 2) - a,
        n = Math.round(l * 11),
        m = a + l / 2;
      piece(
        (W) => {
          round(
            W,
            [
              [0.735, -0.02],
              [0.735, 0.02],
              [0.75, 0.034],
              [0.768, 0.034],
              [0.78, 0.016],
              [0.905, 0.016],
              [0.917, 0.036],
              [0.94, 0.036],
              [0.952, 0.02],
              [0.952, -0.02],
            ],
            a,
            l,
            n,
          );
          // beads along both edges
          for (const [r, b, k] of [
            [0.929, 0.0135, 0.052],
            [0.759, 0.01, 0.048],
          ])
            for (let t = a + k / 2; t < a + l - k / 3; t += k)
              W.put('gold', nail(b * 1.25, b * 1.1, 6), {
                at: [Math.sin(t) * r, Math.cos(t) * r, 0.034],
                tint: 0xffffff,
              });
          // the marks: strokes, in the way of writing, and none of it writing
          for (let t = a + 0.12; t < a + l - 0.08; t += 0.205) {
            const st = 2 + ((marks() * 3) | 0);
            for (let k = 0; k < st; k++) {
              const o = marks() * 0.09 - 0.045,
                r = 0.842 + (marks() - 0.5) * 0.05,
                up = marks() < 0.6;
              W.put('gold', cut(stroke(up ? 0.012 : 0.034, up ? 0.036 : 0.011), 0.012, 0.005), {
                at: [Math.sin(t + o) * r, Math.cos(t + o) * r, 0.015],
                turn: [0, 0, -t - o + (marks() < 0.25 ? 0.6 : 0)],
                tint: 0xffffff,
              });
            }
          }
        },
        Math.sin(m) * 0.72,
        Math.cos(m) * 0.72,
      );
    });
    piece((W) => {
      round(
        W,
        [
          [0.475, -0.02],
          [0.475, 0.022],
          [0.49, 0.036],
          [0.515, 0.036],
          [0.53, 0.02],
          [0.545, 0.028],
          [0.56, 0.02],
          [0.56, -0.02],
        ],
        0,
        PI * 2,
        48,
      );
      for (let k = 0; k < 16; k++) {
        // darts out to the great ring, long and short by turns
        const a = (k / 16) * PI * 2,
          l = k % 2 ? 0.1 : 0.185,
          w = k % 2 ? 0.026 : 0.034;
        W.put(
          'gold',
          cut(
            [
              [-w * 0.45, 0],
              [w * 0.45, 0],
              [w, l * 0.42],
              [0, l],
              [-w, l * 0.42],
            ],
            0.024,
            0.011,
          ),
          {
            at: [Math.sin(a) * 0.553, Math.cos(a) * 0.553, -0.008],
            turn: [0, 0, -a],
            tint: k % 2 ? 0xc8c8c8 : 0xffffff,
          },
        );
      }
    });
    piece((W) => {
      const loz = (a, b) => [
        [0, -b],
        [a, 0],
        [0, b],
        [-a, 0],
      ];
      // four arms to the lesser ring
      for (let k = 0; k < 4; k++)
        W.put('gold', cut(stroke(0.024, 0.09), 0.03, 0.01), {
          at: [Math.sin((k * PI) / 2) * 0.41, Math.cos((k * PI) / 2) * 0.41, -0.01],
          turn: [0, 0, (-k * PI) / 2],
          tint: 0xd8d8d8,
        });
      W.put('gold', cut(loz(0.35, 0.35), 0.034, 0.016), { at: [0, 0, -0.01], tint: 0xffffff });
      W.put('gold', cut(loz(0.272, 0.272), 0.03, 0.026), { at: [0, 0, 0.02], tint: 0xffffff });
      for (let k = 0; k < 4; k++) {
        const a = (k * PI) / 2 + PI / 4;
        for (const e of [-0.13, -0.065, 0, 0.065, 0.13])
          W.put('gold', nail(0.0115, 0.011, 6), {
            at: [Math.sin(a) * 0.219 + Math.cos(a) * e, Math.cos(a) * 0.219 - Math.sin(a) * e, 0.024],
            tint: 0xffffff,
          });
      }
      // the stone at its heart, cut in four: dark
      const gem = new T.ConeGeometry(0.17, 0.045, 4, 1, true).toNonIndexed();
      gem.rotateX(PI / 2);
      gem.computeVertexNormals();
      W.put('gold', cut(loz(0.188, 0.188), 0.014, 0.006), { at: [0, 0, 0.046], tint: 0x9a8a66 });
      W.put('gold', gem, { at: [0, 0, 0.078], tint: 0x16343a });
    });
  }

  // ---- the chains: four, from the lesser ring to the bosses; every link its own
  const LINK = { r: 0.04, bar: 0.0125, long: 0.027 },
    PITCH = 2 * (LINK.r + LINK.long) - 2.3 * LINK.bar,
    links = [];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const a = new T.Vector3(sx * 0.66, HEART[1] + sy * 0.68, ZF + 0.085),
        b = new T.Vector3(sx * (W2 - 0.17), sy > 0 ? Y1 - 0.3 : Y0 + 0.3, ZF + 0.085),
        l = a.distanceTo(b),
        n = Math.round(l / PITCH),
        dir = b.clone().sub(a).normalize(),
        phase = Q(0, 6);
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n,
          p = a.clone().lerp(b, u);
        p.y -= Math.sin(PI * u) * 0.05; // (its own weight)
        // where it comes to rest: the chain lies in a loose line across the sill and the paving
        const s = k * PITCH,
          fall = (t) => [
            sx * (0.45 + t * 0.52 + 0.1 * Math.sin(t * 6 + phase)),
            -26.75 + (sy > 0 ? 0.55 : 0) + 0.2 * Math.sin(t * 4.1 + phase * 2),
          ],
          [x0, z0] = fall(s),
          [x1, z1] = fall(s + 0.05);
        links.push({
          p,
          q: new T.Quaternion()
            .setFromUnitVectors(new T.Vector3(0, 1, 0), dir)
            .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), k % 2 ? 1.35 : 0.2)),
          to: new T.Vector3(x0, 0.045 + (k % 2) * 0.018, z0),
          tq: new T.Quaternion()
            .setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(x1 - x0, 0, z1 - z0).normalize())
            .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), k % 2 ? 1.1 : -0.3)),
          wait: k * 0.013,
          out: Q(0.25, 0.7),
        });
      }
    }
  const chain = new T.InstancedMesh(
    tinted(ring(LINK.r, LINK.bar, { n: 8, m: 4, long: LINK.long })),
    mIron,
    links.length,
  );
  chain.castShadow = true;
  chain.frustumCulled = false;
  root.add(chain);
  const M = new T.Matrix4(),
    P = new T.Vector3(),
    K = new T.Quaternion(),
    ONE = new T.Vector3(1, 1, 1);
  const hang = (t) => {
    links.forEach((l, i) => {
      const s = t == null ? 0 : Math.max(0, t - l.wait),
        tl = Math.sqrt((2 * (l.p.y - l.to.y)) / 9.8),
        u = Math.min(1, s / tl);
      P.lerpVectors(l.p, l.to, u);
      P.y = Math.max(l.to.y, l.p.y - 4.9 * s * s);
      P.z += Math.sin(u * PI) * l.out;
      K.slerpQuaternions(l.q, l.tq, u * u);
      chain.setMatrixAt(i, M.compose(P, K, ONE));
    });
    chain.instanceMatrix.needsUpdate = true;
  };
  hang(null);

  // ---- what is behind, when it stands open
  const beyond = new T.Mesh(
    new T.PlaneGeometry(3.8, 6.4),
    new T.ShaderMaterial({
      uniforms: uni,
      vertexShader: VERT.replace('attribute vec4 pane;', 'const vec4 pane = vec4( 0.0 );'),
      fragmentShader: FRAG_BEYOND,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  beyond.geometry.translate(0, 3.3, 0);
  {
    // and its light on the doorway's sides, its head and its sill (which of them a point is, and how far back, goes in its normal: `vCut`)
    const g = beyond.geometry,
      ps = [...g.attributes.position.array],
      ns = ps.map(() => 0),
      ix = [...g.index.array],
      e = [
        [-1.884, 0.086],
        [1.884, 0.086],
        [1.884, 6.494],
        [-1.884, 6.494],
      ];
    for (let i = 0; i < 4; i++) {
      const a = e[i],
        b = e[(i + 1) % 4],
        o = ps.length / 3;
      ps.push(...a, 0, ...b, 0, ...b, 1.15, ...a, 1.15);
      ns.push(2, 0, 0, 2, 0, 0, 1, 0, 0, 1, 0, 0);
      ix.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    beyond.geometry = new T.BufferGeometry();
    beyond.geometry.setAttribute('position', new T.Float32BufferAttribute(ps, 3));
    beyond.geometry.setAttribute('normal', new T.Float32BufferAttribute(ns, 3));
    beyond.geometry.setIndex(ix);
  }
  beyond.position.z = -28.38;
  beyond.visible = false;
  root.add(beyond);

  // ---- the doorway
  {
    const W = work(),
      dim = (p, c, n) => {
        // (dark in the corners, and under the head)
        const in0 = sm(0, 0.55, p.z + 27.75);
        c.multiplyScalar((0.5 + 0.5 * in0) * (0.86 + 0.14 * sm(0, 1.2, p.y)) * (n.y < -0.5 ? 0.6 : 1));
      },
      st = (w, h, d, x, y, z, tint = 0xffffff, b = 0.02) =>
        W.put('stone', block(w, h, d, b, 3.9), { at: [x, y, z], tint, paint: dim });
    for (const s of [-1, 1]) {
      const x = (k) => s * k;
      st(0.24, 6.5, 0.55, x(2.01), 3.25, -27.5, 0xf2f4f8); // the inner order: its edge is the doorway's
      st(0.88, 6.5, 0.5, x(2.56), 3.25, -27.42, 0xd6dbe4);
      st(0.42, 6.5, 0.9, x(2.79), 3.25, -27.25, 0xe8ecf2);
      // a shaft in the angle of the two, on a foot, with a ring half way and a carved head
      W.put(
        'stone',
        turned(
          [
            [0.125, 0.86],
            [0.118, 3.3],
            [0.112, 5.86],
          ],
          14,
        ),
        { at: [x(2.36), 0, -27.08], tint: 0xffffff, paint: dim },
      );
      const mould = (rows, y) =>
        W.put('stone', turned(rows, 16), { at: [x(2.36), y, -27.08], tint: 0xeef1f6, paint: dim });
      mould(
        [
          [0.21, 0],
          [0.21, 0.1],
          [0.185, 0.13],
          [0.2, 0.17],
          [0.185, 0.21],
          [0.15, 0.24],
          [0.158, 0.28],
          [0.125, 0.32],
        ],
        0.56,
      );
      mould(
        [
          [0.12, -0.07],
          [0.15, -0.05],
          [0.135, -0.02],
          [0.17, 0],
          [0.135, 0.02],
          [0.15, 0.05],
          [0.12, 0.07],
        ],
        3.25,
      );
      mould(
        [
          [0.112, 0],
          [0.14, 0.02],
          [0.115, 0.05],
          [0.13, 0.2],
          [0.19, 0.36],
          [0.225, 0.4],
          [0.225, 0.47],
          [0, 0.47],
        ],
        5.84,
      );
      for (let k = 0; k < 8; k++) {
        // leaves of glass and stone round the head: a dart to each eighth of it
        const a = (k / 8) * PI * 2;
        W.put(
          'stone',
          cut(
            [
              [-0.03, 0],
              [0.03, 0],
              [0.045, 0.17],
              [0, 0.3],
              [-0.045, 0.17],
            ],
            0.03,
            0.014,
          ),
          {
            at: [x(2.36) + Math.sin(a) * 0.118, 5.9, -27.08 + Math.cos(a) * 0.118],
            turn: [0.2, a, 0],
            tint: 0xffffff,
            paint: dim,
          },
        );
      }
      // the foot of it all
      st(1.12, 0.5, 1.02, x(2.45), 0.25, -27.26, 0xdfe4ec, 0.03);
      st(1.06, 0.09, 0.96, x(2.45), 0.535, -27.26, 0xf4f6fa, 0.03);
    }
    // the head: a beam of stone, a run of lozenges cut in it between two rolls, a course above, and the keystone with the crest
    st(5.9, 0.86, 0.75, 0, 6.93, -27.4, 0xe2e6ee);
    for (const [y, r, z] of [
      [6.55, 0.045, -27.02],
      [7.31, 0.055, -27.0],
    ]) {
      const g = new T.CylinderGeometry(r, r, 5.9, 8, 1);
      W.put('stone', g, { at: [0, y, z], turn: [0, 0, PI / 2], tint: 0xffffff, paint: dim });
    }
    st(5.9, 0.2, 0.95, 0, 7.46, -27.33, 0xf0f2f7);
    st(5.9, 0.12, 1.1, 0, 7.62, -27.28, 0xffffff, 0.03);
    for (let i = 1; i <= 7; i++)
      for (const s of [-1, 1]) {
        const x = s * (0.34 + i * 0.33);
        W.put(
          'stone',
          cut(
            [
              [0, -0.23],
              [0.135, 0],
              [0, 0.23],
              [-0.135, 0],
            ],
            0.05,
            0.035,
          ),
          { at: [x, 6.93, -27.03], tint: 0xffffff, paint: dim },
        );
      }
    W.put(
      'stone',
      cut(
        [
          [-0.3, -0.5],
          [0.3, -0.5],
          [0.42, 0.5],
          [-0.42, 0.5],
        ],
        0.16,
        0.04,
      ),
      { at: [0, 6.98, -27.03], tint: 0xffffff, paint: dim },
    );
    W.put(
      'gold',
      cut(
        [
          [0, -0.28],
          [0.21, 0],
          [0, 0.28],
          [-0.21, 0],
        ],
        0.03,
        0.018,
      ),
      { at: [0, 6.98, -26.875], tint: 0xd8ccaa },
    );
    W.put(
      'gold',
      cut(
        [
          [0, -0.17],
          [0.125, 0],
          [0, 0.17],
          [-0.125, 0],
        ],
        0.024,
        0.02,
      ),
      { at: [0, 6.98, -26.848], tint: 0x5a4a30 },
    );
    // the sill, worn hollow where people have stood
    st(4.1, 0.1, 1.1, 0, 0.03, -27.3, 0xf2f4f8, 0.03);
    st(4.5, 0.05, 0.4, 0, 0.012, -26.62, 0xc4cad6, 0.02);
    const frame = W.done(root, { stuffs: { stone, gold: mGold } });
    frame.gold.castShadow = false;
  }

  // ---- what it does
  const D = { root, u: 0, sealT: null, seal: sealG };
  {
    const g71 = rng(71),
      R = (a, b) => a + g71() * (b - a);
    sealG.children.forEach((c, i) => {
      const h = c.position.clone(),
        dx = h.x,
        dy = h.y - HEART[1],
        l = Math.hypot(dx, dy) || 1,
        v = [(dx / l) * 1.0 + R(-0.35, 0.35), (dy / l) * 1.0 + R(0.5, 1.5), R(0.9, 1.9)],
        rest = 0.05 + (i % 3) * 0.03;
      c.userData = { h, v, spin: R(-2.4, 2.4), rest, tl: (v[1] + Math.sqrt(v[1] * v[1] + 19.6 * (h.y - rest))) / 9.8 };
    });
  }
  // the seal breaking: its pieces out from the middle and down, `t` seconds on; they lie before the Door until it shuts. null undoes it.
  D.sealBreak = (t) => {
    if (t == null && D.sealT == null) return;
    D.sealT = t;
    for (const c of sealG.children) {
      const d = c.userData;
      if (t == null) {
        c.position.copy(d.h);
        c.rotation.set(0, 0, 0);
        continue;
      }
      const s = Math.min(t, d.tl),
        k = s / d.tl;
      c.position.set(d.h.x + d.v[0] * s, Math.max(d.rest, d.h.y + d.v[1] * s - 4.9 * s * s), d.h.z + d.v[2] * s);
      c.rotation.set((-PI / 2) * k * k, 0, d.spin * s);
    }
    hang(t);
  };
  // how far open (0 shut, 1 open): the leaves go back into the stone
  D.open = (u) => {
    D.u = u = clamp(u, 0, 1);
    const e = u * u * (3 - 2 * u);
    for (const lf of leaves) lf.position.x = lf.userData.s * 1.95 * e;
    if (u <= 0) D.sealBreak(null);
    sealG.visible = chain.visible = u <= 0 || D.sealT != null;
    beyond.visible = u > 0;
    uni.uOpen.value = Math.min(1, u * 3);
  };
  // somebody shut in behind it (the end of the tracks north): how dark, and how lit his eyes
  D.shade = (u, eyes = u) => {
    D.eyes = eyes;
    uni.uShade.value = clamp(u, 0, 1);
    uni.uEyes.value = clamp(eyes, 0, 1);
  };
  D.update = (t, flare) => {
    uni.uT.value = t;
    uni.uLight.value = 0.92 + Math.sin(t * 2.2) * 0.08;
    uni.uFlare.value = flare;
    mIron.color.setScalar(1 + flare * 0.6);
    mGold.color.setScalar(1 + flare * 0.5);
  };
  return D;
};

// a strip of lead, seen from before it: two slopes and a flat between
export const came = (l, a, b) => {
  const x = l / 2,
    s = [
      [-a, 0, -0.8],
      [-a * 0.42, b, -0.35],
      [a * 0.42, b, 0.35],
      [a, 0, 0.8],
    ],
    pos = [],
    nor = [],
    uv = [],
    idx = [];
  for (const e of [-x, x])
    for (const [y, z, n] of s) {
      pos.push(e, y, z);
      nor.push(0, n, Math.sqrt(1 - n * n));
      uv.push(e, y);
    }
  for (let i = 0; i < 3; i++) idx.push(i, i + 4, i + 5, i, i + 5, i + 1);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
};
// an outline of four petals
const flower = (r) =>
  Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * PI * 2,
      k = r * (0.62 + 0.38 * Math.abs(Math.cos(a * 2)));
    return [Math.cos(a) * k, Math.sin(a) * k];
  });
const stroke = (w, h) => [
  [-w / 2, -h / 2],
  [w / 2, -h / 2],
  [w / 2, h / 2],
  [-w / 2, h / 2],
];
const tinted = (g) => {
  g.setAttribute('color', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
  return g;
};

// ---- glass that grows out of stone: six-sided, no two sides alike, its point off to one side, its edges bright and its root dark. A few
// cuts of it, each a metre long with its root at 0; `mGlass` is what all of it in the game is made of (level.js burns it with `flare`).
export const crystals = () => {
  const make = (seed, plain) => {
    const q = rng(seed),
      Q = (a, b) => a + q() * (b - a),
      N = 6,
      ang = Array.from({ length: N }, (_, i) => ((i + Q(-0.26, 0.26)) / N) * PI * 2),
      foot = ang.map((a) => [Math.sin(a) * 0.135, 0, Math.cos(a) * 0.135].map((k) => k * Q(0.86, 1.1))),
      neck = ang.map((a) => {
        const r = Q(0.088, 0.118);
        return [Math.sin(a) * r, Q(0.6, 0.78), Math.cos(a) * r];
      }),
      tip = [Q(-0.035, 0.035), 1, Q(-0.035, 0.035)],
      pos = [],
      nor = [],
      col = [],
      uv = [],
      idx = [],
      sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
      face = (poly, tone) => {
        const u = sub(poly[1], poly[0]),
          v = sub(poly[2], poly[0]),
          n = new T.Vector3(...u).cross(new T.Vector3(...v)).normalize(),
          mid = [0, 1, 2].map((k) => poly.reduce((s, p) => s + p[k], 0) / poly.length),
          s = pos.length / 3,
          m = poly.length,
          k0 = plain ? 0 : 2 * m;
        for (const t of plain ? [0.1] : [0, 0.17, 0.2])
          for (const p of poly) {
            const o = p.map((k, i) => lerp(k, mid[i], plain ? 0 : t)),
              y = o[1],
              deep = 0.16 + 0.84 * sm(-0.05, 0.85, y), // (dark at the root)
              e = t ? 0 : 1;
            pos.push(...o);
            nor.push(n.x, n.y, n.z);
            uv.push(seed * 0.13 + (o[0] * n.z - o[2] * n.x), y * 0.8);
            const k = deep * (e ? 1.5 : tone);
            col.push(k * (0.62 + 0.38 * y * y + e * 0.25), k, k * 0.96);
          }
        for (const r of plain ? [] : [0, m])
          for (let i = 0; i < m; i++) {
            const a = s + r + i,
              b = s + r + ((i + 1) % m);
            idx.push(a, b, b + m, a, b + m, a + m);
          }
        for (let i = 1; i < m - 1; i++) idx.push(s + k0, s + k0 + i, s + k0 + i + 1);
      };
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      face([foot[i], foot[j], neck[j], neck[i]], Q(0.62, 0.95));
      face([neck[i], neck[j], tip], Q(0.75, 1.15));
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  };
  // (the small ones, and those high in a wall, have no edges to them: `plain`)
  const seeds = [5, 23, 41, 77],
    cuts = seeds.map((k) => make(k)),
    plain = seeds.map((k) => make(k, true));
  // by the way a side faces: deep where it faces us, light where it turns away, and one hard gleam
  const mGlass = metal((x, y, z) => {
    const e = 1 - z,
      gleam = sm(0.93, 0.975, x * -0.4 + y * 0.42 + z * 0.815) + 0.6 * sm(0.96, 0.985, x * 0.62 + y * 0.05 + z * 0.78);
    let c = mix([0.03, 0.27, 0.27], [0.1, 0.56, 0.52], sm(0.02, 0.3, e + 0.18 * y));
    c = mix(c, [0.36, 0.86, 0.79], sm(0.34, 0.75, e + 0.12 * y));
    return mix(c, [0.93, 1, 0.98], clamp(gleam, 0, 1));
  });
  // the same glass out of doors, under a sky: it takes the light of all that is round it, pale from above and sand-coloured from below
  const mDay = metal((x, y, z) => {
    const e = 1 - z,
      gleam = sm(0.93, 0.975, x * -0.4 + y * 0.42 + z * 0.815) + 0.6 * sm(0.96, 0.985, x * 0.62 + y * 0.05 + z * 0.78);
    let c = mix([0.16, 0.5, 0.52], [0.36, 0.74, 0.76], sm(0.02, 0.3, e + 0.18 * y));
    c = mix(c, [0.68, 0.94, 0.95], sm(0.3, 0.72, e + 0.25 * y));
    c = mix(c, [0.74, 0.72, 0.56], 0.5 * sm(0.1, 0.8, -y));
    return mix(c, [1, 1, 1], clamp(gleam, 0, 1));
  });
  mDay.color.setScalar(1.12);
  return { cuts, plain, mGlass, mDay };
};
