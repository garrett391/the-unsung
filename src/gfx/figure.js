import * as T from 'three';
import { softRamp } from '../actors/wraps.js';
import { COATS as WORN } from './coats.js';
import { FACE_KINDS, paintEye, paintFace, paintHair, paintSteel } from './faces.js';
import { SHINE } from './materials.js';
import { FAR } from './selves.js';

// The one material everybody is drawn with (Dec 2026, the graphics audit: figures were 120 to 150 separate pieces each, in a dozen
// materials, and four in five of the draw calls of the whole game were pieces of people). A figure is joined into one shape
// (actors/join.js), and what used to be a material is now a few numbers on each point of it:
//   aTint  (a, b, k, shade): its colour is `a` of the figure's palette, or that much of the way (k, 0 to 255) from `a` to `b`, and
//          darkened or lit by `shade` (200 is as it is). A palette entry is a colour and how much it shines; a shine of -1 is
//          something that is its own colour whatever the light: an eye that glows, glass; and `SKINNED` is skin (below).
//   aMap   which of the paintings below lies on it. Where a painting is not solid (a face's, faces.js) the colour is `b` instead, by that
//          much: hair, on skin. And how far out it lies on him (`ON`), for when he is a long way off.
// So one draw call does for all of him, and every figure in the game shares one shader.

// ==== the paintings: every texture a figure wears, as the layers of one (a figure can then wear all of them at once). The first is plain
// white; each of the others is painted the first time somebody wears it, since a face is a fair piece of work. A face is two layers, the
// lower half of it and the upper: a shape says which each of its points is in (`aSheet`).
const N = 256,
  PAINTED = [
    { name: undefined, paint: () => new Uint8Array(N * N * 4).fill(255) },
    ...FACE_KINDS.flatMap((k) => [0, 1].map((half) => ({ name: 'face ' + k, paint: () => paintFace(k, half) }))),
    { name: 'eye', paint: paintEye },
    { name: 'hair', paint: paintHair },
    { name: 'steel', paint: paintSteel },
    ...Object.entries(WORN).map(([name, paint]) => ({ name, paint })),
  ].map((p, layer) => ({ ...p, layer })),
  ONE = N * N * 4,
  DOTS = new Uint8Array(ONE * PAINTED.length); // (all of them, one after another: `data`, on each that is painted, is its part of it)
// `name`: 'face lad', 'eye', 'hair', 'steel', or one of what is worn (coats.js): which layer it is (none: the white one)
export const coatOf = (name) => {
  const all = PAINTED.filter((p) => p.name === name);
  for (const p of all)
    if (!p.data) {
      p.data = DOTS.subarray(p.layer * ONE, (p.layer + 1) * ONE);
      p.data.set(p.paint());
      if (SHEET) {
        SHEET.addLayerUpdate(p.layer);
        SHEET.needsUpdate = true;
      }
    }
  return { layer: all[0].layer };
};
// one of the named ones as it was painted, for something nobody wears (four numbers to a dot, `N` dots each way)
export const paintingOf = (name) => (coatOf(name), PAINTED.find((p) => p.name === name).data);
let SHEET = null;
const sheets = () => {
  if (SHEET) return SHEET;
  SHEET = new T.DataArrayTexture(DOTS, N, N, PAINTED.length);
  SHEET.wrapS = SHEET.wrapT = T.RepeatWrapping;
  SHEET.magFilter = T.LinearFilter;
  SHEET.minFilter = T.LinearMipmapLinearFilter;
  SHEET.generateMipmaps = true;
  SHEET.anisotropy = 4;
  SHEET.colorSpace = T.SRGBColorSpace;
  SHEET.needsUpdate = true;
  return SHEET;
};

// ==== the material
export const SLOTS = 40; // (how many colours a figure can have)
// From a long way off he is drawn from rougher shapes (join.js), and two rough shapes laid one on the other go through each other: the
// sleeve came out through the plate on it. So there each thing counts as some millimetres nearer than it is, more the farther out it lies
// on him, and the outer of two is the one that is seen. Where that begins: `FAR` (selves.js).
// ...and how far out things lie, in millimetres (`over` in what a piece is worn in, rig.js; his skin is 0)
export const ON = {
  cloth: 8, // his shirt, his sleeves, his hose
  skirt: 14, // of a tunic, or of mail
  plate: 24, // and a leather coat, boots, bindings
  joint: 32, // what lies on a plate: an elbow, a knee, a gorget
  tabard: 34, // or a cloth that hangs over his legs
  strap: 42, // a belt, a sash, whatever goes across him
  held: 44, // a sword, a shield
  hand: 48,
  buckle: 52, // a pouch, the cuff of a glove
  face: 58,
  hair: 60, // and a hood of mail or cloth, which lies on his shoulders
  cloak: 64,
  helm: 68, // and a beard, or a cloth on his head
  glass: 74, // that grows on him, and a rope that is round him
  scarf: 78,
};
// (`by`: how much nearer, in metres; `from`: where it begins)
const over = (by, from = 'uFar') => `#include <project_vertex>
	if ( ${by} > 0.0 && length( modelViewMatrix[ 3 ].xyz ) > ${from} * projectionMatrix[ 1 ][ 1 ] ) {
		float zOver = mvPosition.z + ${by};
		gl_Position.z = ( projectionMatrix[ 2 ][ 2 ] * zOver + projectionMatrix[ 3 ][ 2 ] ) / - zOver * gl_Position.w;
	}`;
// The same for something that is on him but not drawn with him, in a material of its own (the glass on a Veiled's arm, the rope round a
// captive's wrists): all of it, by `mm`. Without it, it goes in under what it is on. (It begins a little nearer, so as not to be the later.)
export const outermost = (m, mm = ON.glass) => {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uFar = FAR;
    sh.uniforms.uOut = { value: mm / 1000 };
    sh.vertexShader =
      'uniform float uFar;\nuniform float uOut;\n' +
      sh.vertexShader.replace('#include <project_vertex>', over('uOut', '0.9 * uFar'));
  };
  m.customProgramCacheKey = () => 'outermost';
  return m;
};
const HEAD = `
attribute vec4 aTint;
attribute vec2 aMap;
uniform vec4 uPal[ ${SLOTS} ];
uniform float uLit;
uniform float uFar;
centroid varying vec4 vTone;
centroid varying vec3 vOver;
varying vec4 vCoat;
`;
// What steel shows of the place it is in: the sky over it, the ground under it, and the bright line between them. No picture of the place is
// kept for it: the two colours are those of the light that comes from everywhere (HemisphereLight), so it is right at noon and in a cellar.
const AIR = `#if NUM_HEMI_LIGHTS > 0
	if ( uShine > 0.0 ) {
		float up = dot( reflect( - normalize( vViewPosition ), normal ), hemisphereLights[ 0 ].direction );
		vec3 air = mix( hemisphereLights[ 0 ].groundColor * ( 0.2 + 0.6 * smoothstep( - 0.9, 0.0, up ) ), hemisphereLights[ 0 ].skyColor * ( 1.4 - 1.0 * smoothstep( 0.05, 0.75, up ) ), smoothstep( - 0.08, 0.12, up ) );
		outgoingLight = mix( outgoingLight, outgoingLight * 0.45 + air * diffuseColor.rgb * 0.5, min( uShine * 1.6, 1.0 ) );
	}
	if ( uSkin > 0.5 ) {
		// (and skin a little of the sky, where it is turned up to it: in the shade of a helm it is all the shape he has)
		float up = dot( normal, hemisphereLights[ 0 ].direction );
		outgoingLight += hemisphereLights[ 0 ].skyColor * 0.032 * shineK * smoothstep( 0.0, 0.9, min( up, 0.35 ) + 0.6 * pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 3.0 ) );
	}
#endif
`;
// Skin is not lit in the four bands everything else is (Dec 2026: across a face they were wedges with straight edges, and a stripe down the
// nose; owner: "some of the faces feel uncanny"). Light goes round it softly, the red of it farthest, as it does through flesh, and it has a
// faint sheen, which is most of what gives a dark face its shape. As light over all, at each turn from the light, as the bands are.
export const SKINNED = -0.25;
// (The colour asked for, and what he is given: the darker the skin the redder a light through it leaves it, so some of the red is taken out
// of a dark one beforehand, and a little light put in.)
export const flesh = (c = 0xd9a77e) => {
  const o = new T.Color(c),
    grey = 0.2126 * o.r + 0.7152 * o.g + 0.0722 * o.b,
    k = 1 - Math.min(1, grey / 0.3);
  return o.lerp(new T.Color(grey * 1.15, grey * 1.02, grey * 0.62), 0.32 * k).multiplyScalar(1 + 0.22 * k * k);
};
const FLESH = `vec3 fleshLight( float d ) {
	return mix( vec3( 0.3, 0.27, 0.27 ), vec3( 1.0 ), smoothstep( vec3( -0.72, -0.56, -0.5 ), vec3( 0.7, 0.8, 0.84 ), vec3( d ) ) );
}
`;
const LIT = SHINE.replace(
  'vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;',
  `float turned = dot( geometryNormal, directLight.direction );
	vec3 irradiance = ( uSkin > 0.5 ? fleshLight( turned ) : getGradientIrradiance( geometryNormal, directLight.direction ) ) * directLight.color;
	if ( uSkin > 0.5 ) reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * 0.1 * shineK * saturate( turned * 1.6 ) * pow( saturate( dot( geometryNormal, normalize( directLight.direction + geometryViewDir ) ) ), 11.0 );`,
);
// The light of a lit shard on whoever is near it (gfx/shard.js says where it is, and how bright): the place, and how strong, 0 when there is
// none. It is worked out for figures alone, and not as a light of the place: one light more there and every shader of the game is made again,
// in view.
export const SHARDLIGHT = { value: new T.Vector4(0, 0, 0, 0) };
const FROMSHARD = `
	if ( uShard.w > 0.0 ) {
		vec3 toIt = ( viewMatrix * vec4( uShard.xyz, 1.0 ) ).xyz + vViewPosition;
		float away = length( toIt );
		totalEmissiveRadiance += diffuseColor.rgb * vec3( 0.3, 1.05, 0.92 ) * uShard.w * smoothstep( - 0.35, 0.85, dot( normal, toIt / max( away, 0.0001 ) ) ) / ( 1.0 + away * away * 20.0 );
	}`;
// Most of a figure goes with one joint only: read no more of them than a point needs.
const SKIN = `#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = skinWeight.y > 0.0 ? getBoneMatrix( skinIndex.y ) : mat4( 0.0 );
	mat4 boneMatZ = skinWeight.z > 0.0 ? getBoneMatrix( skinIndex.z ) : mat4( 0.0 );
	mat4 boneMatW = skinWeight.w > 0.0 ? getBoneMatrix( skinIndex.w ) : mat4( 0.0 );
#endif`;
// `pal`: the figure's palette (a Float32Array, four numbers to a slot: a colour, and its shine); `rim`: the light round his edge.
// `lit`: a slot that can be lit by itself (`glow`: the blade of a sword that is being charged, the face of a shield as it comes up), where
// `emissive` lights all of it at once (a hit): whichever of the two is the brighter is what shows.
export class FigureMaterial extends T.MeshToonMaterial {
  constructor(pal, rim, lit = -1) {
    super({ color: 0xffffff, gradientMap: softRamp() });
    this.pal = pal;
    this.uRim = { value: new T.Color(rim || 0) };
    this.glow = new Float32Array(4);
    this.lit = lit;
    this.far = FAR; // (where his third self begins)
  }
  copy(m) {
    super.copy(m);
    this.pal = m.pal;
    this.uRim = { value: m.uRim.value.clone() };
    this.glow = m.glow.slice();
    this.lit = m.lit;
    this.far = m.far;
    return this;
  }
  // (Never thrown away: when the last material that uses a shader is, the shader goes with it, and the next figure stops the game while
  // it is made again.)
  dispose() {}
  customProgramCacheKey() {
    return 'figure';
  }
  onBeforeCompile(sh) {
    sh.uniforms.uRim = this.uRim;
    sh.uniforms.uPal = { value: this.pal };
    sh.uniforms.uGlow = { value: this.glow };
    sh.uniforms.uLit = { value: this.lit };
    sh.uniforms.uFar = this.far;
    sh.uniforms.uShard = SHARDLIGHT;
    sh.uniforms.uSheets = { value: sheets() };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>' + HEAD)
      .replace('#include <skinbase_vertex>', SKIN)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
	vTone = mix( uPal[ int( aTint.x + 0.5 ) ], uPal[ int( aTint.y + 0.5 ) ], aTint.z / 255.0 );
	vOver = uPal[ int( aTint.y + 0.5 ) ].rgb * min( aTint.w / 200.0, 1.0 );
	vTone.rgb *= aTint.w / 200.0;
	vCoat = vec4( uv, aMap.x, abs( aTint.x - uLit ) < 0.5 ? 1.0 : 0.0 );`,
      )
      .replace('#include <project_vertex>', over('aMap.y * 0.002'));
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <lights_toon_pars_fragment>',
        'uniform sampler2DArray uSheets;\nuniform vec3 uRim;\nuniform vec4 uGlow;\nuniform vec4 uShard;\ncentroid varying vec4 vTone;\ncentroid varying vec3 vOver;\nvarying vec4 vCoat;\nfloat shineK = 1.0;\nfloat uShine = 0.0;\nfloat uSkin = 0.0;\n' +
          FLESH +
          LIT,
      )
      .replace(
        '#include <map_fragment>',
        `vec4 coat = texture( uSheets, vec3( vCoat.xy, floor( vCoat.z + 0.5 ) ) );
	diffuseColor.rgb *= coat.rgb * mix( vOver, vTone.rgb, coat.a );
	shineK = smoothstep( 0.55, 0.95, coat.g );
	uShine = max( vTone.a, 0.0 );
	uSkin = vTone.a < -0.1 && vTone.a > -0.6 ? 1.0 : 0.0;
	// (a painted face says where it shines; skin with no painting shines a little: at the collar it lay pale beside the neck)
	if ( uSkin > 0.5 && vCoat.z < 0.5 ) shineK = 0.25;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>' +
          FROMSHARD +
          '\n if ( vCoat.w > 0.5 ) totalEmissiveRadiance = max( totalEmissiveRadiance, uGlow.rgb );\n totalEmissiveRadiance += uRim * ( 1.0 - 0.7 * uSkin ) * pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.6);',
      )
      .replace(
        '#include <opaque_fragment>',
        AIR + '\tif ( vTone.a < -0.6 ) outgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>',
      );
  }
}
// What a figure's shadow is drawn with: one for everybody.
let DEPTH = null;
export const figureShadow = () => {
  if (DEPTH) return DEPTH;
  DEPTH = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  DEPTH.customProgramCacheKey = () => 'figure shadow';
  DEPTH.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <skinbase_vertex>', SKIN);
  };
  return DEPTH;
};

// A colour that is a slot of a palette: whatever a script does to it (`copy`, `lerp`, `setHex`) is done to the figure.
export const slotColor = (pal, i) =>
  Object.defineProperties(Object.create(T.Color.prototype), {
    isColor: { value: true },
    ...Object.fromEntries(
      ['r', 'g', 'b'].map((c, k) => [
        c,
        {
          enumerable: true,
          get: () => pal[i * 4 + k],
          set: (x) => {
            pal[i * 4 + k] = x;
          },
        },
      ]),
    ),
  });
