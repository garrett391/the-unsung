import * as T from 'three';
import { softRamp } from '../actors/wraps.js';
import { FACE_KINDS, paintEye, paintFace, paintHair, paintSteel } from './faces.js';
import { clothTex, mailTex, plateTex, SHINE, shieldTex, skirtTex, tabardTex, tunicTex, wrapTex } from './materials.js';

// The one material everybody is drawn with (Dec 2026, the graphics audit: figures were 120 to 150 separate pieces each, in a dozen
// materials, and four in five of the draw calls of the whole game were pieces of people). A figure is joined into one shape
// (actors/join.js), and what used to be a material is now a few numbers on each point of it:
//   aTint  (a, b, k, shade): its colour is `a` of the figure's palette, or that much of the way (k, 0 to 255) from `a` to `b`, and
//          darkened or lit by `shade` (200 is as it is). A palette entry is a colour and how much it shines; a shine under zero is
//          something that is its own colour whatever the light: an eye that glows, glass.
//   aMap   which of the paintings below lies on it. Where a painting is not solid (a face's, faces.js) the colour is `b` instead, by that
//          much: hair, on skin.
// So one draw call does for all of him, and every figure in the game shares one shader.

// ==== the paintings: every texture a figure wears, as the layers of one (a figure can then wear all of them at once).
// The small ones are laid several times over in their layer; `coatOf` says how a shape's own coordinates come to that.
const N = 256,
  SHEETS = [
    null, // (plain white)
    plateTex,
    mailTex,
    clothTex,
    tunicTex,
    skirtTex,
    wrapTex,
    tabardTex('top'),
    tabardTex('mid'),
    tabardTex('low'),
    shieldTex(0),
    shieldTex(1),
    shieldTex(2),
  ];
export const TABARD = { top: SHEETS[7], mid: SHEETS[8], low: SHEETS[9] },
  SHIELDS = [SHEETS[10], SHEETS[11], SHEETS[12]];
// Faces, eyes and hair: painted the first time somebody wears one, since each is a fair piece of work. A face is two layers, the lower
// half of it and the upper: a shape says which each of its points is in (`aSheet`).
const PAINTED = [
  ...FACE_KINDS.flatMap((k) => [0, 1].map((half) => ({ name: 'face ' + k, paint: () => paintFace(k, half) }))),
  { name: 'eye', paint: paintEye },
  { name: 'hair', paint: paintHair },
  { name: 'steel', paint: paintSteel },
].map((p, i) => ({ ...p, layer: SHEETS.length + i }));
const COATS = new Map(
  SHEETS.map((t, i) => {
    if (!t) return [undefined, { layer: 0, u: 0, v: 0, du: 0, dv: 0 }];
    const k = t.image.width < N && t.wrapS === T.RepeatWrapping ? N / t.image.width : 1; // (one that is laid once fills its layer)
    return [t, { layer: i, u: t.repeat.x / k, v: t.repeat.y / k, du: t.offset.x / k, dv: t.offset.y / k }];
  }),
);
for (const t of Object.values(TABARD)) Object.assign(COATS.get(t), { u: 1, v: 1 });
// `tex`: one of the textures above, or a name: 'face lad', 'eye', 'hair', 'steel'
export const coatOf = (tex) => {
  if (typeof tex !== 'string') return COATS.get(tex || undefined);
  const all = PAINTED.filter((p) => p.name === tex);
  for (const p of all)
    if (!p.data) {
      p.data = p.paint();
      if (SHEET) {
        SHEET.image.data.set(p.data, p.layer * N * N * 4);
        SHEET.addLayerUpdate(p.layer);
        SHEET.needsUpdate = true;
      }
    }
  return { layer: all[0].layer, u: 1, v: 1, du: 0, dv: 0 };
};
let SHEET = null;
const sheets = () => {
  if (SHEET) return SHEET;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true }),
    data = new Uint8Array(N * N * 4 * (SHEETS.length + PAINTED.length));
  SHEETS.forEach((t, i) => {
    g.fillStyle = t === TABARD.low ? '#2f4f8f' : '#fff'; // (this one is cut to a point: its edge, not white, beyond it)
    g.fillRect(0, 0, N, N);
    if (t) {
      const w = N * COATS.get(t).u === N * t.repeat.x ? N : t.image.width;
      for (let y = 0; y < N; y += w) for (let x = 0; x < N; x += w) g.drawImage(t.image, x, y, w, w);
    }
    const d = g.getImageData(0, 0, N, N).data;
    for (let y = 0; y < N; y++) data.set(d.subarray((N - 1 - y) * N * 4, (N - y) * N * 4), (i * N + y) * N * 4); // (a canvas has its first row at the top)
  });
  for (const p of PAINTED) if (p.data) data.set(p.data, p.layer * N * N * 4);
  SHEET = new T.DataArrayTexture(data, N, N, SHEETS.length + PAINTED.length);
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
export const SLOTS = 32; // (how many colours a figure can have)
const HEAD = `
attribute vec4 aTint;
attribute float aMap;
uniform vec4 uPal[ ${SLOTS} ];
uniform float uLit;
varying vec4 vTone;
varying vec3 vOver;
varying vec4 vCoat;
`;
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
  }
  copy(m) {
    super.copy(m);
    this.pal = m.pal;
    this.uRim = { value: m.uRim.value.clone() };
    this.glow = m.glow.slice();
    this.lit = m.lit;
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
	vCoat = vec4( uv, aMap, abs( aTint.x - uLit ) < 0.5 ? 1.0 : 0.0 );`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <lights_toon_pars_fragment>',
        'uniform sampler2DArray uSheets;\nuniform vec3 uRim;\nuniform vec4 uGlow;\nvarying vec4 vTone;\nvarying vec3 vOver;\nvarying vec4 vCoat;\nfloat shineK = 1.0;\nfloat uShine = 0.0;\n' +
          SHINE,
      )
      .replace(
        '#include <map_fragment>',
        `vec4 coat = texture( uSheets, vec3( vCoat.xy, floor( vCoat.z + 0.5 ) ) );
	diffuseColor.rgb *= coat.rgb * mix( vOver, vTone.rgb, coat.a );
	shineK = smoothstep( 0.55, 0.95, coat.g );
	uShine = max( vTone.a, 0.0 );`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n if ( vCoat.w > 0.5 ) totalEmissiveRadiance = max( totalEmissiveRadiance, uGlow.rgb );\n totalEmissiveRadiance += uRim * pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.6);',
      )
      .replace(
        '#include <opaque_fragment>',
        'if ( vTone.a < 0.0 ) outgoingLight = diffuseColor.rgb;\n#include <opaque_fragment>',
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
