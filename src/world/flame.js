import * as T from 'three';
import { PI, rng } from '../core/util.js';

// Fire (Dec 2026, the objects' audit, its second batch). It was six lathed drops and a glow, seven things to draw for each; now a fire is one:
// its embers, its tongues and the glow round it are one shape in one material that every fire shares, and the shader moves it.
//   embers   lumps of burnt wood heaped low, black on top and lit from inside in their cracks (`coals`: how far out they lie; none on a torch)
//   tongues  sheets that turn to face whoever looks, each with its own light, torn upward by a painted noise
//   (`uDraw`: which way, and how far, all of them are drawn out by a wind; nothing, but as the seal takes the court: taking.js)
//   glow     a sheet of light round it, added to what is behind (alpha 0 where the colours are already multiplied by it: see `blending`)
// The mesh's place is the foot of the fire, and its scale is the size of it (`userData.w`, `h`: W.update in level.js sets them, and the beacon
// grows by them). Nothing here casts light: that is a PointLight set beside it.

const noise = () => {
  // two slow clouds in one painting, a rough one and a fine one, that meet at its edges
  const n = 128,
    q = rng(61),
    d = new Uint8Array(n * n * 2),
    cloud = (cells) => {
      const g = cells.map(([c, a]) => [c, a, Float32Array.from({ length: c * c }, () => q())]);
      return (x, y) => {
        let s = 0,
          t = 0;
        for (const [c, a, v] of g) {
          const u = (x * c) / n,
            w = (y * c) / n,
            i = Math.floor(u),
            j = Math.floor(w),
            e = (f) => f * f * (3 - 2 * f),
            fu = e(u - i),
            fw = e(w - j),
            at = (a2, b2) => v[(b2 % c) * c + (a2 % c)];
          s +=
            a *
            ((at(i, j) * (1 - fu) + at(i + 1, j) * fu) * (1 - fw) +
              (at(i, j + 1) * (1 - fu) + at(i + 1, j + 1) * fu) * fw);
          t += a;
        }
        return s / t;
      };
    },
    A = cloud([
      [4, 1],
      [8, 0.55],
      [16, 0.25],
    ]),
    B = cloud([
      [8, 1],
      [16, 0.7],
      [32, 0.35],
    ]);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 2,
        f = (v) => 255 * Math.min(1, Math.max(0, (v - 0.5) * 1.9 + 0.5));
      d[i] = f(A(x, y));
      d[i + 1] = f(B(x, y));
    }
  const t = new T.DataTexture(d, n, n, T.RGFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
};

// `part`: x is what it is (0 an ember, 1 a tongue, 2 the glow), y its own number, z how fast it burns. An ember's place is its place; a sheet's
// is the middle of its foot, and `card` says where on the sheet a point is (x from -1 to 1, y from 0 to 1) and how wide and high the sheet is
const VERT = /* glsl */ `
uniform vec3 uDraw;
attribute vec3 part;
attribute vec4 card;
varying vec3 vPart;
varying vec2 vAt;
varying float vSeed;
varying float vHeat;
void main() {
  vec3 foot = modelMatrix[ 3 ].xyz;
  float sw = length( modelMatrix[ 0 ].xyz ), sh = length( modelMatrix[ 1 ].xyz );
  vPart = part;
  vAt = card.xy;
  vSeed = fract( foot.x * 0.137 + foot.z * 0.071 ) * 7.0 + part.y * 1.37;
  vHeat = card.z;
  vec4 w = modelMatrix * vec4( position, 1.0 );
  if ( part.x < 0.5 ) {
    gl_Position = projectionMatrix * viewMatrix * w;
    return;
  }
  vec3 to = cameraPosition - foot;
  vec3 side = normalize( vec3( to.z, 0.0, - to.x ) + vec3( 1e-5, 0.0, 0.0 ) );
  if ( part.x < 1.5 ) {
    // (it leans back a little from one who looks down on it, or it would be a line)
    vec3 up = normalize( vec3( 0.0, 1.0, 0.0 ) + 0.55 * clamp( to.y / length( to ), 0.0, 1.0 ) * normalize( vec3( - to.x, 0.0, - to.z ) ) );
    w.xyz += side * card.x * card.z * sw + up * card.y * card.w * sh + uDraw * card.y * card.y * card.w * sh;
    vec4 f = viewMatrix * w;
    gl_Position = projectionMatrix * f;
    // (as deep as something a hand nearer: what it burns against does not cut its edge off straight)
    // (not for a point beside whoever looks or behind him: there it would be cut away)
    if ( f.z < - 0.35 ) {
      vec4 by = projectionMatrix * vec4( f.xy, min( f.z + 0.11 * sw, - 0.2 ), 1.0 );
      gl_Position.z = by.z / by.w * gl_Position.w;
    }
    return;
  }
  vec4 v = viewMatrix * vec4( foot + vec3( 0.0, 0.3 * sh, 0.0 ), 1.0 );
  v.xy += card.xy * card.z * sw;
  gl_Position = projectionMatrix * v;
  // (as deep as something a little nearer: the ground it stands on does not cut it off)
  vec4 near = projectionMatrix * vec4( v.xy, min( v.z + 0.9 * sw, - 0.12 ), 1.0 );
  gl_Position.z = near.z / near.w * gl_Position.w;
}`;
const FRAG = /* glsl */ `
uniform sampler2D uN;
uniform float uT;
uniform float uGlow;
varying vec3 vPart;
varying vec2 vAt;
varying float vSeed;
varying float vHeat;
void main() {
  float t = uT * vPart.z;
  if ( vPart.x > 1.5 ) {
    float r = clamp( 1.0 - length( vAt ), 0.0, 1.0 );
    float beat = 0.93 + 0.07 * sin( t * 9.0 + vSeed ) + 0.05 * sin( t * 23.0 + vSeed * 2.0 );
    gl_FragColor = vec4( vec3( 1.0, 0.4, 0.1 ) * uGlow * beat * r * r * ( 0.35 + 0.65 * r ), 0.0 );
  } else if ( vPart.x > 0.5 ) {
    float x = vAt.x, y = vAt.y;
    // what bends it: slow, more the higher up; and what tears its edge: quick, running up it
    float sway = texture2D( uN, vec2( vSeed * 0.31 + y * 0.16, y * 0.22 - t * 0.33 ) ).r - 0.5;
    x += sway * ( 0.15 + 1.25 * y ) * y * 1.5;
    float tear = texture2D( uN, vec2( x * 0.17 + vSeed * 0.53, y * 0.3 - t * 0.62 ) ).g;
    float lick = texture2D( uN, vec2( x * 0.09 + vSeed * 0.19, y * 0.13 - t * 0.41 ) ).r;
    // a drop, wide low down and drawn out to a point: how far inside it we are
    float wide = 0.66 * pow( max( 1.0 - y, 0.0 ), 0.82 ) * smoothstep( - 0.16, 0.2, y );
    float in0 = 1.0 - abs( x ) / max( wide, 0.02 );
    float I = in0 * ( 1.0 - 0.35 * y ) + ( tear - 0.55 ) * ( 0.35 + 1.5 * y ) + ( lick - 0.5 ) * 1.15 * y - 0.28 * y * y;
    float a = smoothstep( 0.02, 0.2, I ) * smoothstep( 0.0, 0.07, y ) * smoothstep( 1.0, 0.86, abs( vAt.x ) ) * smoothstep( 1.0, 0.9, y );
    // hottest a little way up it, not at its foot (there the air comes in, and one sees through it to the wood)
    float heat = I * ( 1.1 - 0.6 * y ) * ( 0.62 + 0.38 * smoothstep( 0.02, 0.3, y ) );
    vec3 c = mix( vec3( 0.8, 0.085, 0.015 ), vec3( 1.45, 0.36, 0.05 ), smoothstep( 0.04, 0.24, heat ) );
    c = mix( c, vec3( 1.7, 0.78, 0.13 ), smoothstep( 0.24, 0.46, heat ) );
    c = mix( c, vec3( 1.85, 1.32, 0.5 ), smoothstep( 0.5, 0.8, heat ) );
    a *= ( 0.5 + 0.38 * smoothstep( 0.05, 0.45, heat ) ) * ( 0.45 + 0.55 * smoothstep( 0.0, 0.22, y ) );
    gl_FragColor = vec4( c * a, a );
  } else {
    // embers: black, grey where they are ash, and lit where the air gets at them
    float slow = texture2D( uN, vAt * 0.9 + vec2( vSeed, t * 0.018 ) ).r;
    float crack = texture2D( uN, vAt * 2.6 + vec2( 0.0, vSeed ) ).g;
    float lit = clamp( vHeat + ( slow - 0.5 ) * 1.1 + ( crack - 0.5 ) * 0.9, 0.0, 1.0 );
    vec3 c = mix( vec3( 0.022, 0.013, 0.011 ), vec3( 0.13, 0.1, 0.085 ), smoothstep( 0.45, 0.8, crack ) * ( 1.0 - lit ) );
    c = mix( c, vec3( 0.42, 0.035, 0.006 ), smoothstep( 0.25, 0.5, lit ) );
    c = mix( c, vec3( 1.15, 0.2, 0.025 ), smoothstep( 0.45, 0.72, lit ) );
    c = mix( c, vec3( 1.5, 0.52, 0.09 ), smoothstep( 0.78, 1.0, lit ) );
    gl_FragColor = vec4( c, 1.0 );
  }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

let mat;
export const flameMat = () =>
  (mat ||= new T.ShaderMaterial({
    uniforms: { uN: { value: noise() }, uT: { value: 0 }, uGlow: { value: 0.45 }, uDraw: { value: new T.Vector3() } },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true, // (or three.js draws a thing one sees both sides of twice)
    blending: T.CustomBlending,
    blendEquation: T.AddEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
  }));

// The tongues of one fire: [out to the side, x and z, how far up its foot is, how wide (half) and how high, its number]. The last drawn is in front
const TONGUES = [
  [-0.13, -0.1, 0, 0.2, 0.5, 3.1],
  [0.12, -0.06, 0, 0.23, 0.62, 1.3],
  [-0.02, 0.0, -0.01, 0.29, 0.8, 0],
  [0.15, 0.1, 0, 0.15, 0.36, 2.2],
  [-0.1, 0.12, -0.01, 0.18, 0.45, 4.7],
];
const made = new Map();
// `coals`: how far out its embers lie, as a share of its size (0: none). `rate`: how fast it burns (a big one is slower)
export const flameGeo = (coals = 0, rate = 1) => {
  const key = coals.toFixed(2) + ',' + rate;
  if (made.has(key)) return made.get(key);
  const pos = [],
    part = [],
    card = [],
    idx = [],
    put = (p, k, c) => {
      pos.push(...p);
      part.push(k[0], k[1], rate);
      card.push(...c);
      return pos.length / 3 - 1;
    };
  if (coals) {
    const q = rng(29),
      Q = (a, b) => a + q() * (b - a),
      v = new T.Vector3(),
      e = new T.Euler(),
      // the bed of it: a disc, lit through
      n = 12,
      m = put([0, 0.035, 0], [0, 0], [0, 0, 0.75, 0]);
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * PI * 2,
        r = coals * 1.02;
      put([Math.sin(a) * r, 0.0, Math.cos(a) * r], [0, 0], [Math.sin(a) * r, Math.cos(a) * r, 0.1, 0]);
      if (i) idx.push(m, m + i, m + i + 1);
    }
    const lump = new T.IcosahedronGeometry(1, 0).attributes.position;
    for (let k = 0; k < 15; k++) {
      const a = k * 2.4,
        d = coals * 0.88 * Math.sqrt((k + 0.3) / 15),
        s = Q(0.07, 0.115) * (0.6 + coals),
        x = Math.sin(a) * d,
        z = Math.cos(a) * d,
        y = 0.05 * (1 - d / coals) + s * 0.2;
      e.set(Q(0, 3), Q(0, 3), Q(0, 3));
      const long = Q(1, 1.7);
      for (let i = 0; i < lump.count; i++) {
        v.fromBufferAttribute(lump, i);
        const u = v.x * 0.5 + v.z * 0.3;
        v.x *= long;
        v.applyEuler(e).multiplyScalar(s);
        v.y *= 0.62;
        const p = put(
          [x + v.x, y + v.y, z + v.z],
          [0, k],
          [x + v.x + u * 0.1, z + v.z + v.y, 0.46 - (v.y / s) * 0.9 - (0.3 * d) / coals, 0],
        );
        idx.push(p);
      }
    }
  }
  const sheet = (p, k, w, h, foot, cols, rows) => {
    const s = pos.length / 3;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) put(p, k, [(i / cols) * 2 - 1, foot + (j / rows) * (1 - foot), w, h]);
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const a = s + j * (cols + 1) + i;
        idx.push(a, a + 1, a + cols + 2, a, a + cols + 2, a + cols + 1);
      }
  };
  sheet([0, 0, 0], [2, 0], 1.15, 1.15, -1, 1, 1); // (the glow first: the flames stand in it)
  for (const [x, z, y, w, h, k] of TONGUES) sheet([x, y, z], [1, k], w, h, 0, 1, 1);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('part', new T.Float32BufferAttribute(part, 3));
  g.setAttribute('card', new T.Float32BufferAttribute(card, 4));
  g.setIndex(idx);
  g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.3, 0), 1.4);
  made.set(key, g);
  return g;
};
// one fire: its foot at x, y, z, and `s` its size (at 1 it is some 70 cm high)
export const flame = (x, y, z, s, { coals = 0, rate = 1 } = {}) => {
  const f = new T.Mesh(flameGeo(coals / s, rate), flameMat());
  f.position.set(x, y, z);
  f.scale.setScalar(s);
  f.renderOrder = 1;
  f.userData = { w: s, h: s, spark: true };
  return f;
};
