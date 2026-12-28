import * as T from 'three';
import { clamp, rng } from '../core/util.js';
import { SHARDLIGHT } from './figure.js';

// The shard he carries, and the piece of a Veiled's blade that Wren picks up (Dec 2026, the objects' audit, its second batch). It was a hull of
// flat faces with a thin white line along every edge and a bright hull inside it: three things to draw, and from near by a paper crystal.
// Now it is a splinter of a glass blade, one thing to draw. One side is the blade's own: ground flat, and sharp. The other is where it broke:
// scooped out in shells, as glass breaks, with fine ribs in them. Both faces are worked out as heights (`high`), and from those come its shape
// (coarse) and a painting of how each spot of it lies, how thick it is and where its edges are (fine). The shader looks through the near face
// at the far one, a little aside of where the eye points, which is what makes it glass. Lit, it lights from its middle and along its edges.
// Long axis y, wide in x, thin in z; its measure is the old one's, so it sits in the hand as that did.
const X0 = -0.017,
  XW = 0.034,
  Y0 = -0.04,
  YH = 0.095,
  THICK = 0.0125;
const line = (pts, y) => {
  if (y <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++)
    if (y <= pts[i][0]) {
      const [a, b] = [pts[i - 1], pts[i]];
      return a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]);
    }
  return pts[pts.length - 1][1];
};
// what is on either side of it, [y, x], from the snapped foot to the point
const SPLINTER = {
  l: [
    [-0.036, -0.0118],
    [-0.0345, -0.0136],
    [-0.02, -0.0133],
    [-0.0112, -0.0128],
    [-0.0098, -0.0116],
    [-0.006, -0.0119],
    [0.008, -0.0099],
    [0.0195, -0.0074],
    [0.0215, -0.0061],
    [0.024, -0.0062],
    [0.036, -0.0025],
    [0.046, 0.0021],
    [0.0525, 0.0056],
  ],
  r: [
    [-0.036, -0.0075],
    [-0.0325, 0.0015],
    [-0.0275, 0.0118],
    [-0.0245, 0.0137],
    [-0.016, 0.0131],
    [-0.004, 0.0148],
    [0.0035, 0.0147],
    [0.0062, 0.0119],
    [0.014, 0.0111],
    [0.0235, 0.0113],
    [0.0275, 0.0093],
    [0.039, 0.0079],
    [0.0525, 0.0061],
  ],
  tip: 0.0525,
  foot: -0.036,
  // shells struck out of it: [x, y, how far over the face the middle of the ball is, its radius, how strong its ribs]
  front: [
    [0.0225, 0.021, 0.018, 0.0236, 1],
    [0.0235, -0.013, 0.0185, 0.0222, 0.9],
    [0.007, -0.044, 0.0152, 0.0187, 1],
    [-0.0215, -0.013, 0.0175, 0.0196, 0.5],
    [-0.0195, 0.0245, 0.0205, 0.0232, 0.5],
  ],
  back: [
    [0.0245, 0.004, 0.02, 0.0243, 1],
    [0.0175, 0.0345, 0.0165, 0.0199, 0.9],
    [0.011, -0.042, 0.0168, 0.0207, 1],
    [-0.0225, 0.0045, 0.0185, 0.0205, 0.5],
    [-0.0205, -0.026, 0.0175, 0.0197, 0.5],
  ],
};
// how high a face stands over the middle of the thing at a place
const high = (o, back, x, y, xl = line(o.l, y), xr = line(o.r, y)) => {
  // the blade's own bevel, up from its edge; the flat of it; the break, steep
  const bevel = 0.0004 + (x - xl) * (back ? 0.5 : 0.44),
    flat = (back ? 0.0047 : 0.0058) + (back ? -0.05 : 0.06) * (x - 0.002) - 0.018 * Math.abs(y),
    broke = 0.0005 + (xr - x) * (back ? 1.35 : 1.0),
    tip = 0.0005 + (o.tip - y) * 0.36,
    foot = 0.0006 + (y - o.foot - 0.42 * clamp(x + 0.008, 0, 1)) * (back ? 1.7 : 1.15); // (snapped across aslant)
  let h = Math.min(bevel, flat, broke, tip, foot) - 0.000035 * Math.sin(y * 420 + 5 * Math.sin(x * 210 + 1)); // (no face of it is quite flat)
  for (const [cx, cy, up, r, rib] of back ? o.back : o.front) {
    const d2 = (x - cx) ** 2 + (y - cy) ** 2;
    if (d2 >= r * r) continue;
    // (ribs run round where it was struck, closer together the farther they are from there)
    const d = Math.sqrt(d2),
      ribs = rib * 0.00014 * Math.sin((d * d * 9000 + d * 900) / (r * 60)) * clamp((d / r - 0.25) * 2, 0, 1);
    h = Math.min(h, 0.0042 + up - Math.sqrt(r * r - d2) - 0.004 + ribs);
  }
  return Math.max(h, 0.00035);
};
const PW = 96,
  PH = 192;
// The painting: its left half the front, its right half the back, each over the whole of x and y. Red and green: how the face leans there;
// blue: how thick the glass is; alpha: an edge between two faces
const paint = (o) => {
  const d = new Uint8Array(PW * 2 * PH * 4),
    q = rng(17),
    F = [0, 1].map((back) => {
      const a = new Float32Array(PW * PH);
      for (let j = 0; j < PH; j++) {
        const y = Y0 + ((j + 0.5) / PH) * YH,
          xl = line(o.l, y),
          xr = line(o.r, y);
        for (let i = 0; i < PW; i++) a[j * PW + i] = high(o, back, X0 + ((i + 0.5) / PW) * XW, y, xl, xr);
      }
      return a;
    }),
    ex = XW / PW,
    ey = YH / PH;
  for (let back = 0; back < 2; back++) {
    const a = F[back],
      b = F[1 - back];
    for (let j = 0; j < PH; j++)
      for (let i = 0; i < PW; i++) {
        const c = j * PW + i,
          h = a[c],
          e = a[i < PW - 1 ? c + 1 : c],
          w = a[i ? c - 1 : c],
          n = a[j < PH - 1 ? c + PW : c],
          z = a[j ? c - PW : c],
          sx = (e - w) / (2 * ex),
          sy = (n - z) / (2 * ey),
          bend = Math.abs(e + w - 2 * h) / ex + Math.abs(n + z - 2 * h) / ey,
          l = 1 / Math.sqrt(sx * sx + sy * sy + 1),
          p = (j * PW * 2 + back * PW + i) * 4;
        d[p] = 127.5 - 127.5 * sx * l;
        d[p + 1] = 127.5 - 127.5 * sy * l;
        d[p + 2] = 255 * clamp((h + b[c]) / THICK, 0, 1);
        const spark = 0.5 + 0.5 * Math.sin(i * 0.41 + 2.1 * Math.sin(j * 0.11 + back)) * Math.sin(j * 0.23 + i * 0.07);
        d[p + 3] = 255 * clamp((bend - 0.2) * 1.4, 0, 1) * (0.12 + 0.88 * spark * spark) * (0.6 + 0.4 * q()); // (an edge of glass is chipped all along: it sparkles, it is not a line)
      }
  }
  const t = new T.DataTexture(d, PW * 2, PH, T.RGBAFormat);
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
};
const shape = (o) => {
  const nu = 14,
    nv = 30,
    pos = [],
    uv = [],
    nor = [],
    idx = [];
  for (const back of [0, 1])
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        // (more of its points toward its sides, where it turns)
        const v = j / nv,
          y = o.foot + (o.tip - o.foot) * v,
          u = 0.5 - 0.5 * Math.cos((i / nu) * Math.PI),
          x = line(o.l, y) + (line(o.r, y) - line(o.l, y)) * (0.65 * u + (0.35 * i) / nu),
          s = back ? -1 : 1;
        pos.push(x, y, s * (i && i < nu && j && j < nv ? high(o, back, x, y) : 0.0002));
        nor.push(0, 0, s);
        uv.push((back + (x - X0) / XW) / 2, (y - Y0) / YH);
        if (i < nu && j < nv) {
          const a = back * (nu + 1) * (nv + 1) + j * (nu + 1) + i,
            c = a + nu + 1;
          if (back) idx.push(a, c + 1, a + 1, a, c, c + 1);
          else idx.push(a, a + 1, c + 1, a, c + 1, c);
        }
      }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
};
let geo, map;
// Made ahead of time, where nothing moves (a phone takes a few hundredths of a second over it)
export const readyShard = () => {
  geo ||= shape(SPLINTER);
  map ||= paint(SPLINTER);
};
const num = (v) => v.toFixed(5);
const PARS = /* glsl */ `
uniform sampler2D uFace;
uniform vec3 uGlowing;
uniform float uDull;
uniform mat4 modelMatrix;
uniform mat3 normalMatrix;
varying vec2 vFace;
varying vec3 vEye;
varying float vSide;
vec3 lean( vec4 t, float s ) {
  vec2 a = t.xy * 2.0 - 1.0;
  return vec3( a, s * sqrt( max( 1.0 - dot( a, a ), 0.02 ) ) );
}
// what there is to see that way, in the light of the place: sky over ground, and the sun
vec3 seen( vec3 d ) {
  vec3 up = vec3( 0.5 ), down = vec3( 0.2 );
  #if NUM_HEMI_LIGHTS > 0
    up = hemisphereLights[ 0 ].skyColor;
    down = hemisphereLights[ 0 ].groundColor;
  #endif
  // (more unlike one another than they are: glass gathers them)
  vec3 c = mix( down * 0.45, up * 1.9, smoothstep( - 0.12, 0.2, d.y ) ) * ( 1.0 - 0.55 * smoothstep( 0.35, 0.9, d.y ) );
  #if NUM_DIR_LIGHTS > 0
    float s = max( dot( normalize( ( viewMatrix * vec4( d, 0.0 ) ).xyz ), directionalLights[ 0 ].direction ), 0.0 );
    c += directionalLights[ 0 ].color * ( 0.3 * s * s * s + 3.0 * pow( s, 30.0 ) );
  #endif
  return c * RECIPROCAL_PI;
}
`;
const BODY = /* glsl */ `
vec4 near0 = texture2D( uFace, vFace );
vec3 eye = normalize( vEye );
vec3 n0 = lean( near0, vSide );
float nv = max( dot( n0, eye ), 0.04 );
// through the near face, bent, to the far one
vec3 in0 = refract( - eye, n0, 0.66 );
vec2 off = in0.xy / max( abs( in0.z ), 0.35 ) * near0.z * ${num(THICK)};
vec2 at0 = vFace + vec2( vSide * 0.5, 0.0 ) + off / vec2( ${num(XW * 2)}, ${num(YH)} );
at0.x = clamp( at0.x, vSide > 0.0 ? 0.502 : 0.002, vSide > 0.0 ? 0.998 : 0.498 );
vec4 far0 = texture2D( uFace, at0 );
vec3 n1 = lean( far0, - vSide );
mat3 toWorld = mat3( modelMatrix );
// out of the far face, bent the other way; or thrown back by it, where it is steep
vec3 on0 = refract( in0, - n1, 1.4 );
float back0 = step( dot( on0, on0 ), 0.01 );
on0 = mix( on0, reflect( in0, n1 ), back0 );
float thick = near0.z;
vec3 clear = mix( vec3( 0.9, 1.08, 1.02 ), vec3( 0.24, 0.72, 0.64 ), smoothstep( 0.05, 0.85, thick ) );
vec3 through = seen( normalize( toWorld * on0 ) );
float F = 0.05 + 0.85 * pow( 1.0 - nv, 4.0 );
vec3 thrown = seen( normalize( toWorld * reflect( - eye, n0 ) ) );
vec3 round0 = seen( vec3( 0.0, 1.0, 0.0 ) );
vec3 pale = vec3( 0.82, 1.0, 0.95 );
float edge = near0.a, deep = far0.a;
vec3 c = through * clear * ( 1.0 + 0.6 * back0 ) + thrown * F * 1.8;
c += pale * round0 * ( edge * 1.1 + deep * 0.4 ) + vec3( 0.02, 0.055, 0.048 );
c = mix( c, c * vec3( 0.42, 0.56, 0.54 ), uDull );
// its light: from its middle, and along every edge, where the glass lets it out
float mid = exp( - pow( ( at0.x * 2.0 - ( vSide > 0.0 ? 1.0 : 0.0 ) - 0.515 ) * 5.2, 2.0 ) - pow( ( at0.y - 0.42 ) * 2.3, 2.0 ) );
c += uGlowing * ( 0.26 + 0.75 * mid * ( 0.4 + 0.6 * thick ) + 0.9 * edge + 0.6 * deep + 0.4 * pow( 1.0 - nv, 2.0 ) );
outgoingLight = c;
diffuseColor.a = clamp( 0.74 + 0.2 * thick + F * 0.5 + edge * 0.4 + 0.5 * uGlowing.g, 0.0, 1.0 );
#include <opaque_fragment>
`;
const DARK = new T.Color(0.012, 0.028, 0.025),
  LIGHT = new T.Color(0.75, 2.1, 1.9),
  SHINES = 1.5; // (how strongly it lights who holds it)
// One shard. `lit(k)`: how much light is in it, 0 to 1. `dull`: a dead piece, that nothing has looked out of for a while.
export const shard = ({ dull = 0 } = {}) => {
  readyShard();
  const glowing = { value: DARK.clone() },
    mat = new T.MeshPhongMaterial({ transparent: true, side: T.FrontSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uFace: { value: map }, uGlowing: glowing, uDull: { value: dull } });
    s.vertexShader = s.vertexShader
      .replace('void main() {', 'varying vec2 vFace;\nvarying vec3 vEye;\nvarying float vSide;\nvoid main() {')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vFace = uv;
        vSide = normal.z;
        vEye = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz - position;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', PARS + 'void main() {')
      .replace('#include <opaque_fragment>', BODY);
  };
  mat.customProgramCacheKey = () => 'shard';
  const m = new T.Mesh(geo, mat);
  m.renderOrder = 2;
  m.k = 0;
  m.lit = (k) => {
    m.k = k;
    glowing.value.copy(DARK).lerp(LIGHT, clamp(k, 0, 1));
    return m;
  };
  // Its light on whoever is near it (figure.js): told where it is as each frame is drawn, and forgotten once it has been (renderer.js), so
  // that nothing is left of a shard that has gone. Of all there are, the brightest gives it.
  const upd = m.updateMatrixWorld;
  m.updateMatrixWorld = function (force) {
    upd.call(this, force);
    const k = m.k * m.k * SHINES,
      e = m.matrixWorld.elements;
    if (k > 0 && k >= SHARDLIGHT.value.w) SHARDLIGHT.value.set(e[12], e[13], e[14], k);
  };
  return m.lit(0);
};
