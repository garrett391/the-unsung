import * as T from 'three';

// What the seal takes (30 Dec 2026): a thing goes to light where it lies, from the end farthest from a door to the nearest, as the edge of
// it (`front`: metres from the door) comes in. The edge is ragged, burns with the glass's light for a hand's breadth, and what is about
// to go leans to the door. Only what is given to `takes` is drawn this way, and only until its `back()`: the rest of the game has none
// of it to pay for. One door at a time.
//   door   where all of it goes (world)
//   front  how far from it, over the ground, the edge is: what is farther is gone
//   top    what is higher than this stays
const U = {
  uDoor: { value: new T.Vector3() },
  uFront: { value: 999 },
  uTop: { value: 99 },
};
export const taking = {
  door: U.uDoor.value,
  set front(v) {
    U.uFront.value = v;
  },
  get front() {
    return U.uFront.value;
  },
  set top(v) {
    U.uTop.value = v;
  },
};
const VERT = /* glsl */ `#include <project_vertex>
	{
		vec4 tk = vec4( transformed, 1.0 );
		#ifdef USE_INSTANCING
			tk = instanceMatrix * tk;
		#endif
		tk = modelMatrix * tk;
		vTaken = tk.xyz - uDoor;
		float far = length( vTaken.xz );
		float lean = tk.y < uTop ? 1.0 - smoothstep( 0.0, 1.6, uFront - far ) : 0.0;
		if ( lean > 0.0 ) {
			vec4 off = viewMatrix * vec4( - vTaken.x / far, 0.28, - vTaken.z / far, 0.0 );
			gl_Position += projectionMatrix * ( off * lean * lean * 0.42 );
		}
		// (long gone, farther than any one triangle is long: not in the picture at all, and none of it is worked out)
		if ( tk.y < uTop && far > uFront + 7.0 ) gl_Position = vec4( 0.0, 0.0, 9.0, 1.0 );
	}`,
  // (how much farther out the edge has come here than in the middle of it: lumps a hand across, and finer ones on them)
  PARS = /* glsl */ `
varying vec3 vTaken;
uniform vec3 uDoor;
uniform float uFront;
uniform float uTop;
float tkHash( vec3 p ) {
	p = fract( p * 0.3183 + 0.1 );
	p *= 17.0;
	return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
}
float tkNoise( vec3 x ) {
	vec3 i = floor( x ), f = fract( x );
	f = f * f * ( 3.0 - 2.0 * f );
	return mix( mix( mix( tkHash( i ), tkHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( tkHash( i + vec3( 0, 1, 0 ) ), tkHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
		mix( mix( tkHash( i + vec3( 0, 0, 1 ) ), tkHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( tkHash( i + vec3( 0, 1, 1 ) ), tkHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
float tkLeft() {
	if ( vTaken.y + uDoor.y > uTop ) return 9.0;
	float left = uFront - length( vTaken.xz );
	if ( left < 0.0 ) return left;
	if ( left < 1.8 ) left -= 1.5 * tkNoise( vTaken * 5.0 ) + 0.3 * tkNoise( vTaken * 17.0 );
	return left;
}
`,
  CUT = 'void main() {\n\tfloat tkl = tkLeft();\n\tif ( tkl < 0.0 ) discard;',
  EDGE =
    '#include <opaque_fragment>\n\tgl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( 0.75, 1.9, 1.75 ), 1.0 - smoothstep( 0.0, 0.34, tkl ) );';

const worn = new WeakMap();
// the same material, but that it can be taken (kept: its shader is made once)
const takenOf = (m) => {
  if (worn.has(m)) return worn.get(m);
  const c = m.clone();
  c.customProgramCacheKey = () => m.customProgramCacheKey() + ' taken';
  c.onBeforeCompile = (sh, r) => {
    m.onBeforeCompile(sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace(
        'void main() {',
        'varying vec3 vTaken;\nuniform vec3 uDoor;\nuniform float uFront;\nuniform float uTop;\nvoid main() {',
      )
      .replace('#include <project_vertex>', VERT);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', PARS + CUT)
      .replace('#include <opaque_fragment>', EDGE);
  };
  worn.set(m, c);
  return c;
};
const DEPTH = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
// Everything in `root` (that `of` says yes to) can be taken, until what is given back is called. (Not fires, points or smoke: they have shaders of their own.)
export const takes = (root, of = () => true) => {
  const was = [];
  root.traverse((o) => {
    if (!o.isMesh || o.material.isShaderMaterial || Array.isArray(o.material) || !of(o)) return;
    was.push([o, o.material, o.customDepthMaterial]);
    if (o.castShadow) o.customDepthMaterial = takenOf(o.customDepthMaterial || DEPTH);
    o.material = takenOf(o.material);
  });
  return () => {
    for (const [o, m, d] of was) {
      o.material = m;
      o.customDepthMaterial = d;
    }
    was.length = 0;
  };
};
