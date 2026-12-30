import * as T from 'three';
import { G } from '../core/game.js';
import { PI, rnd, rng, clamp, lerp } from '../core/util.js';
import { TEX, canvasTex } from './materials.js';
import { opts } from '../core/input.js';
import { ON_GROUND } from './decals.js';

const V3 = T.Vector3;
let GY = null; // the ground's height at (x, z) in open country, or null where the ground is flat (level.js sets it with the site)
export const setGround = (fn) => {
  GY = fn;
};
const EASE_OUT = (u) => 1 - Math.pow(1 - u, 3);

// Pooled point sprites. Additive ones fade by dimming; with `fade` the rest thin out as they go (through a per-point alpha);
// otherwise they just expire.
export class Parts {
  constructor(n, size, add, opacity = 0.5, map = TEX.glow, { fade = false, mixed = false } = {}) {
    this.n = n;
    this.add = add;
    this.i = 0;
    this.fade = fade;
    this.alpha = fade ? new Float32Array(n).fill(0) : null;
    this.onLand = null; // onLand(x, z): called once when a falling particle reaches the ground, which then ends it
    this.pos = new Float32Array(n * 3).fill(-999);
    this.col = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.base = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.grav = new Float32Array(n);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new T.BufferAttribute(this.col, 3));
    if (fade) {
      this.rgba = new Float32Array(n * 4);
      g.setAttribute('color', new T.BufferAttribute(this.rgba, 4));
      this.low = new Float32Array(n);
      g.setAttribute('low', new T.BufferAttribute(this.low, 1));
    } // (a four-part colour: three draws it with alpha; and the height of the ground each one stands on)
    this.pts = new T.Points(
      g,
      new T.PointsMaterial({
        size,
        map,
        vertexColors: true,
        blending: add ? T.AdditiveBlending : T.NormalBlending,
        transparent: true,
        depthWrite: false,
        fog: !add,
        opacity: add ? 1 : opacity,
      }),
    );
    // A billow thins out toward the ground: the ground cut it off in a straight line, plain to see from low down (22 Dec 2026).
    if (fade)
      this.pts.material.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader.replace(
          'void main() {',
          'attribute float low;\nvarying float vUp;\nvoid main() {\nvUp = position.y - low;',
        );
        s.fragmentShader = s.fragmentShader
          .replace('void main() {', 'varying float vUp;\nvoid main() {')
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>\ndiffuseColor.a *= smoothstep(0.0, 0.35, vUp + (0.5 - gl_PointCoord.y) * ${size.toFixed(2)});`,
          );
      };
    // `mixed`: no two of them are of one size, nor lie the same way round. (Thrown grit was all alike, and close to it was polka dots.)
    if (mixed) {
      const own = new Float32Array(n * 2).map((_, i) => (i % 2 ? rnd(0, PI * 2) : 0.3 + 0.7 * Math.random() ** 2));
      g.setAttribute('own', new T.BufferAttribute(own, 2));
      this.pts.material.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader
          .replace('void main() {', 'attribute vec2 own;\nvarying float vTurn;\nvoid main() {\nvTurn = own.y;')
          .replace('gl_PointSize = size;', 'gl_PointSize = size * own.x;');
        s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vTurn;\nvoid main() {').replace(
          '#include <map_particle_fragment>',
          `vec2 q = gl_PointCoord - 0.5;
            if (dot(q, q) > 0.25) discard;
            float c = cos(vTurn), s = sin(vTurn);
            diffuseColor *= texture2D(map, vec2(c * q.x - s * q.y, s * q.x + c * q.y) + 0.5);`,
        );
      };
    }
    this.pts.frustumCulled = false;
    G.scene.add(this.pts);
  }
  emit(p, n, sp, color, life, o = {}) {
    const c = new T.Color(color);
    for (let k = 0; k < n; k++) {
      const i = (this.i = (this.i + 1) % this.n),
        a = Math.random() * PI * 2,
        e = (Math.random() - 0.5) * PI * (o.flat ? 0.25 : 1),
        s = sp * (0.35 + Math.random() * 0.65);
      const sx = o.spread || 0;
      this.pos[i * 3] = p.x + rnd(-sx, sx);
      this.pos[i * 3 + 1] = p.y + rnd(-sx, sx) * (o.flat ? 0 : 1);
      this.pos[i * 3 + 2] = p.z + rnd(-sx, sx);
      this.vel[i * 3] = Math.cos(a) * Math.cos(e) * s + (o.vx || 0);
      this.vel[i * 3 + 1] = Math.abs(Math.sin(e)) * s + (o.up || 0);
      this.vel[i * 3 + 2] = Math.sin(a) * Math.cos(e) * s + (o.vz || 0);
      const v = 0.7 + Math.random() * 0.3,
        b = o.boost || 1;
      this.base[i * 3] = c.r * v * b;
      this.base[i * 3 + 1] = c.g * v * b;
      this.base[i * 3 + 2] = c.b * v * b;
      this.life[i] = this.max[i] = life * (0.6 + Math.random() * 0.4);
      this.grav[i] = o.grav == null ? 9 : o.grav;
      if (this.fade) this.low[i] = o.low ?? (GY ? GY(p.x, p.z) : 0);
    }
    if (this.fade) this.pts.geometry.attributes.low.needsUpdate = true;
  }
  // All of them gone, at a cut to a shot that comes close to where they are.
  clear() {
    this.life.fill(1e-6);
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      if (this.life[i] <= 0) {
        this.pos[j + 1] = -999;
        continue;
      }
      this.vel[j + 1] -= this.grav[i] * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      if (this.grav[i] > 0) {
        const fl = (GY ? GY(this.pos[j], this.pos[j + 2]) : 0) + 0.03;
        if (this.pos[j + 1] < fl) {
          if (this.onLand) {
            this.onLand(this.pos[j], this.pos[j + 2]);
            this.life[i] = 0;
            this.pos[j + 1] = -999;
            continue;
          }
          this.pos[j + 1] = fl;
          this.vel[j + 1] *= -0.3;
        }
      }
      const f = this.add ? this.life[i] / this.max[i] : 1;
      this.col[j] = this.base[j] * f;
      this.col[j + 1] = this.base[j + 1] * f;
      this.col[j + 2] = this.base[j + 2] * f;
      if (this.fade) {
        const u = 1 - this.life[i] / this.max[i],
          k = i * 4;
        this.rgba[k] = this.col[j];
        this.rgba[k + 1] = this.col[j + 1];
        this.rgba[k + 2] = this.col[j + 2];
        this.rgba[k + 3] = Math.min(1, u * 10) * Math.pow(1 - u, 1.4);
      } // in quickly, then thinning away
    }
    this.pts.geometry.attributes.position.needsUpdate = true;
    this.pts.geometry.attributes.color.needsUpdate = true;
  }
}

// Ribbon that follows the blade through a swing.
export class Trail {
  constructor(color) {
    this.N = 30;
    this.life = 0.16;
    this.film = false; // thin, faint and soon gone, for a staged fight (update, below); never in play
    this.pts = [];
    this.c = new T.Color(color);
    const g = new T.BufferGeometry();
    this.p = new Float32Array(this.N * 6);
    this.cl = new Float32Array(this.N * 6);
    g.setAttribute('position', new T.BufferAttribute(this.p, 3));
    g.setAttribute('color', new T.BufferAttribute(this.cl, 3));
    const ix = [];
    for (let i = 0; i < this.N - 1; i++) {
      const a = i * 2;
      ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    g.setIndex(ix);
    this.mesh = new T.Mesh(
      g,
      new T.MeshBasicMaterial({
        vertexColors: true,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        fog: false,
        forceSinglePass: true, // (light added to light: back and front in one go is the same picture, in one draw call for two)
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    G.scene.add(this.mesh);
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
  add(a, b) {
    this.pts.unshift({ a: a.clone(), b: b.clone(), age: 0 });
    if (this.pts.length > this.N) this.pts.pop();
  }
  update(dt) {
    for (const q of this.pts) q.age += dt;
    const life = this.film ? 0.06 : this.life;
    while (this.pts.length && this.pts[this.pts.length - 1].age > life) this.pts.pop();
    const n = this.pts.length;
    // Nothing of it in the air, nothing to draw: everybody who has a sword has one of these, and with none of its triangles showing each
    // was still two draw calls a frame (forty of some two hundred, in the caravan's fight).
    this.mesh.visible = n > 1;
    if (n < 2) return;
    for (let i = 0; i < n; i++) {
      const q = this.pts[i],
        k = 1 - q.age / life,
        f = Math.pow(k, 1.4) * 1.6 * (this.film ? 0.32 : 1),
        j = i * 6;
      this.p[j] = q.a.x;
      this.p[j + 1] = q.a.y;
      this.p[j + 2] = q.a.z;
      this.p[j + 3] = q.b.x;
      this.p[j + 4] = q.b.y;
      this.p[j + 5] = q.b.z;
      if (this.film) {
        // only what the last quarter of the blade leaves, and narrower as it fades: a line drawn through the air, with the men to be seen past it
        const w = 0.26 * k;
        for (let c = 0; c < 3; c++) this.p[j + c] = lerp(this.p[j + 3 + c], this.p[j + c], w);
      }
      this.cl[j] = this.c.r * f * 0.1;
      this.cl[j + 1] = this.c.g * f * 0.1;
      this.cl[j + 2] = this.c.b * f * 0.1;
      this.cl[j + 3] = this.c.r * f;
      this.cl[j + 4] = this.c.g * f;
      this.cl[j + 5] = this.c.b * f;
    }
    const g = this.mesh.geometry;
    g.setDrawRange(0, (n - 1) * 6);
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
  }
}
// One that nobody swings, to be drawn under a black screen (G.warm, main.js): a trail is not drawn until there is something of it in the air,
// and a phone would stop to make its shader at the first blow of a fight.
let SPARE = null;
export const spareTrail = () => {
  SPARE ||= new Trail(0);
  return new T.Group().add(SPARE.mesh);
};

// Painted blood shapes, white on clear so the instance tint colours them. Three splats (a
// ragged pool with fingers and satellite drops) and one streak (cast-off: a thin tail that
// fattens to a head, drawn head-down so it lies along +Z).
const BR = rng(41);
function splatTex() {
  return canvasTex(
    128,
    (g, n) => {
      g.clearRect(0, 0, n, n);
      g.fillStyle = '#fff';
      const c = n / 2,
        dot = (x, y, r) => {
          g.beginPath();
          g.arc(x, y, r, 0, 7);
          g.fill();
        };
      for (let i = 0; i < 12; i++) {
        const a = BR() * 7,
          d = BR() * 20;
        dot(c + Math.cos(a) * d, c + Math.sin(a) * d, 9 + BR() * 13);
      } // an uneven pool, not a starburst
      for (let i = 0, k = 2 + ((BR() * 3) | 0); i < k; i++) {
        // fingers thrown out of the pool, each ending in a bead
        const a = BR() * PI * 2,
          l = 28 + BR() * 14,
          w = 2 + BR() * 2.5,
          x = c + Math.cos(a) * l,
          y = c + Math.sin(a) * l,
          px = -Math.sin(a) * w,
          py = Math.cos(a) * w;
        g.beginPath();
        g.moveTo(c + px * 2.4, c + py * 2.4);
        g.lineTo(x + px * 0.3, y + py * 0.3);
        g.lineTo(x - px * 0.3, y - py * 0.3);
        g.lineTo(c - px * 2.4, c - py * 2.4);
        g.fill();
        dot(x, y, w * (0.5 + BR() * 0.5));
      }
      for (let i = 0; i < 7; i++) {
        const a = BR() * 7,
          d = 38 + BR() * 22;
        dot(c + Math.cos(a) * d, c + Math.sin(a) * d, 0.7 + BR() * 1.8);
      }
    },
    0,
    0,
    255,
  );
}
function streakTex() {
  return canvasTex(
    128,
    (g, n) => {
      g.clearRect(0, 0, n, n);
      g.fillStyle = '#fff';
      const c = n / 2,
        dot = (x, y, r) => {
          g.beginPath();
          g.arc(x, y, r, 0, 7);
          g.fill();
        };
      g.beginPath();
      g.moveTo(c - 1, 6);
      g.quadraticCurveTo(c - 22, 84, c - 15, 104);
      g.quadraticCurveTo(c, 124, c + 15, 104);
      g.quadraticCurveTo(c + 22, 84, c + 1, 6);
      g.fill();
      for (let i = 0; i < 9; i++) dot(c + (BR() - 0.5) * 60, 30 + BR() * 92, 1.5 + BR() * 4.5);
    },
    0,
    0,
    255,
  );
}
const FRESH = new T.Color(0x54080b),
  DRIED = new T.Color(0x1e0607);
// Blood on the ground: pooled flat decals. Each lands fresh and bright, darkens as it dries,
// then fades out. A pool with `grow` spreads to its size over that many seconds.
class Stains {
  constructor(per) {
    this.sets = [splatTex(), splatTex(), splatTex(), streakTex()].map((map, v) => {
      const n = v === 3 ? Math.round(per * 0.75) : per,
        g = new T.PlaneGeometry(2, 2);
      g.rotateX(-PI / 2);
      const tint = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4);
      g.setAttribute('aTint', tint);
      const mat = new T.MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      mat.onBeforeCompile = (sh) => {
        // per-instance colour and opacity
        sh.vertexShader =
          'attribute vec4 aTint;varying vec4 vTint;\n' +
          sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint=aTint;');
        sh.fragmentShader =
          'varying vec4 vTint;\n' +
          sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor*=vTint;');
      };
      const mesh = new T.InstancedMesh(g, mat, n);
      mesh.frustumCulled = false;
      mesh.renderOrder = ON_GROUND.stain;
      G.scene.add(mesh);
      const d = [];
      for (let k = 0; k < n; k++) {
        d.push({ x: 0, z: 0, sx: 0, sz: 0, r: 0, age: 1e9, life: 0, grow: 0 });
        mesh.setMatrixAt(k, ZERO);
      }
      return { mesh, tint, d, n, i: 0, y: 0.046 + v * 0.004 };
    });
  }
  // `dir` (optional) lays a streak along the way the blood was thrown.
  // `age`: how long it has lain already (a scene cut to with blood in it: a new stain is seen to spread and is fresh red).
  add(x, z, size, life = 20, grow = 0, dir = null, age = 0) {
    const s = this.sets[dir ? 3 : (Math.random() * 3) | 0],
      k = (s.i = (s.i + 1) % s.n),
      d = s.d[k];
    d.x = x;
    d.z = z;
    d.age = age;
    d.life = life;
    d.grow = grow;
    d.y = 0;
    d.q = null;
    d.take = 0;
    if (GY) {
      d.y = GY(x, z);
      d.q = new T.Quaternion().setFromUnitVectors(
        UPV,
        tmpS.set(GY(x - 0.3, z) - GY(x + 0.3, z), 0.6, GY(x, z - 0.3) - GY(x, z + 0.3)).normalize(),
      );
    } // on a slope it lies along the slope
    if (dir) {
      d.sx = size * rnd(0.3, 0.5);
      d.sz = size * rnd(0.9, 1.4);
      d.r = Math.atan2(dir.x, dir.z) + rnd(-0.35, 0.35);
    } else {
      d.sx = size * rnd(1.3, 1.9);
      d.sz = size * rnd(1.3, 1.9);
      d.r = rnd(0, PI * 2);
    }
  }
  clear() {
    for (const s of this.sets) for (const d of s.d) if (d.age <= d.life) d.age = d.life;
  }
  // Take away what reaches within `r` of a place where something flat is to lie (out of sight: it is gone at once). Stains lie a
  // few centimetres up, so one shows over a rag thrown down on it.
  wipe(x, z, r) {
    for (const s of this.sets)
      for (const d of s.d) {
        if (d.age > d.life) continue;
        const c = Math.cos(d.r),
          n = Math.sin(d.r),
          dx = x - d.x,
          dz = z - d.z,
          u = Math.max(0, Math.abs(dx * c - dz * n) - d.sx),
          v = Math.max(0, Math.abs(dx * n + dz * c) - d.sz);
        if (Math.hypot(u, v) < r) d.age = d.life;
      }
  }
  // Where the blood lies now, and fading it all out over `sec` (the seal draws it into the Door: taken, not run backwards).
  spots() {
    const o = [];
    for (const s of this.sets) for (const d of s.d) if (d.age <= d.life) o.push(d);
    return o;
  }
  // `to` ({ x, z }): each is drawn out into a smear and slides there as it goes, the farthest first.
  take(sec, to = null) {
    for (const s of this.sets)
      for (const d of s.d)
        if (d.age <= d.life) {
          d.take = sec;
          d.takeT = 0;
          d.to = to;
        }
  }
  update(dt) {
    for (const s of this.sets) {
      let any = false;
      const t = s.tint.array;
      for (let k = 0; k < s.n; k++) {
        const d = s.d[k];
        if (d.age > d.life) continue;
        any = true;
        d.age += dt;
        const a = d.age,
          L = d.life,
          j = k * 4;
        if (a > L) {
          s.mesh.setMatrixAt(k, ZERO);
          t[j + 3] = 0;
          continue;
        }
        const f = d.grow
          ? 0.25 + 0.75 * EASE_OUT(Math.min(1, a / d.grow))
          : 0.5 + 0.5 * EASE_OUT(Math.min(1, a / 0.14));
        tmpM.makeRotationY(d.r).scale(tmpS.set(d.sx * f, 1, d.sz * f));
        if (d.q) tmpM.premultiply(tmpN.makeRotationFromQuaternion(d.q));
        tmpM.setPosition(d.x, d.y + s.y + k * 0.0002, d.z);
        s.mesh.setMatrixAt(k, tmpM);
        const dry = Math.min(1, a / (7 + d.grow * 2));
        tmpC.copy(FRESH).lerp(DRIED, dry * dry * (3 - 2 * dry));
        let k2 = 1;
        if (d.take) {
          d.takeT += dt;
          k2 = 1 - d.takeT / d.take;
          if (d.to) {
            const dx = d.to.x - d.x,
              dz = d.to.z - d.z,
              far = Math.hypot(dx, dz),
              u = Math.max(0, Math.min(1, (d.takeT / d.take) * 1.5 - 0.5 * (1 - Math.min(1, far / 9)))),
              e = u * u,
              long = Math.min(1, u * 1.6),
              was = d.r + Math.PI * Math.round((Math.atan2(dx, dz) - d.r) / Math.PI); // (a pool lies as well one way round as the other)
            tmpM
              .makeRotationY(lerp(d.r, d.r + Math.atan2(dx, dz) - was, long))
              .scale(tmpS.set(d.sx * f * (1 - 0.72 * long), 1, d.sz * f + Math.min(far * 0.3, 1.5) * long));
            tmpM.setPosition(d.x + dx * e, d.y + s.y + k * 0.0002, d.z + dz * e);
            s.mesh.setMatrixAt(k, tmpM);
            k2 = Math.min(1, k2 * 3) * (1 - e * e);
          }
          if (k2 <= 0) {
            d.age = L + 1;
            d.take = 0;
            s.mesh.setMatrixAt(k, ZERO);
            t[j + 3] = 0;
            continue;
          }
        }
        t[j] = tmpC.r;
        t[j + 1] = tmpC.g;
        t[j + 2] = tmpC.b;
        t[j + 3] = 0.86 * Math.min(1, (L - a) / 4) * k2;
      }
      if (any) {
        s.mesh.instanceMatrix.needsUpdate = true;
        s.tint.needsUpdate = true;
      }
    }
  }
}
const ZERO = new T.Matrix4().makeScale(0, 0, 0),
  tmpM = new T.Matrix4(),
  tmpN = new T.Matrix4(),
  tmpC = new T.Color(),
  UPV = new V3(0, 1, 0);
const tmpS = new V3();
export const FX = {
  sparks: null,
  dust: null,
  blood: null,
  gouts: null,
  stains: null,
  puff: null,
  grit: null,
  shocks: [],
  beams: [],
  glass: null,
};
export function initFx() {
  FX.glass = new T.Group();
  G.scene.add(FX.glass);
  FX.sparks = new Parts(500, 0.22, true);
  FX.dust = new Parts(320, 0.5, false);
  FX.puff = new Parts(200, 2.5, false, 0.9, TEX.glow, { fade: true }); // big soft billows that thin out (a raider bursting up out of the sand)
  // drops are small hard-edged beads, not soft glows, so they read as paint with the cel look
  const drop = canvasTex(
    32,
    (g, n) => {
      g.clearRect(0, 0, n, n);
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(16, 16, 13, 0, 7);
      g.fill();
    },
    0,
    0,
    255,
  );
  FX.blood = new Parts(360, 0.065, false, 1, drop);
  FX.blood.pts.material.alphaTest = 0.5;
  FX.gouts = new Parts(90, 0.11, false, 1, drop);
  FX.gouts.pts.material.alphaTest = 0.5;
  // (a clod of sand, no two edges of it alike)
  const clod = canvasTex(
    32,
    (g, n) => {
      g.clearRect(0, 0, n, n);
      g.fillStyle = '#fff';
      g.beginPath();
      [14, 9.5, 12.5, 8, 13.5, 10, 12].forEach((r, i) => {
        const a = (i / 7) * PI * 2;
        g.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r);
      });
      g.fill();
    },
    0,
    0,
    255,
  );
  FX.grit = new Parts(260, 0.1, false, 1, clod, { mixed: true });
  FX.grit.pts.material.alphaTest = 0.5;
  FX.grit.onLand = () => {}; // thrown sand: hard grains that fall and are gone
  FX.stains = new Stains(40);
  FX.blood.onLand = (x, z) => {
    if (Math.random() < 0.7) FX.stains.add(x, z, rnd(0.04, 0.1));
  };
  FX.gouts.onLand = (x, z) => FX.stains.add(x, z, rnd(0.1, 0.19), 26);
}
const BLOOD = 0x5e0a0e,
  tmpD = new V3();
// A cut that lands. `dir` is the way the blow travelled; `k` scales it (1 light, 2 heavy, 3
// riposte or killing blow); `by` is whoever struck, whose blade comes away wet. Stylised:
// flat dark red beads thrown along the cut, a few heavier gouts, splats where they land
// that dry and fade, and cast-off streaks on the ground from heavy blows. A kill throws a
// wider burst and leaves a pool that spreads where the body falls. Off when opts.blood is false.
export function blood(p, dir, k = 1, kill = false, by = null) {
  if (!opts.blood) return;
  const v = 1.7 + k * 0.7;
  FX.blood.emit(p, 7 + Math.round(k * 6), 1.5 + k * 0.6, BLOOD, 0.9, {
    vx: dir.x * v,
    vz: dir.z * v,
    up: 0.7 + k * 0.3,
    spread: 0.06,
  });
  FX.gouts.emit(p, 1 + Math.round(k), 1.0 + k * 0.4, BLOOD, 1.0, {
    vx: dir.x * v * 0.8,
    vz: dir.z * v * 0.8,
    up: 1.0 + k * 0.25,
    spread: 0.05,
  });
  if (k >= 2 || kill)
    for (let i = 0, n = kill ? 3 : 1; i < n; i++) {
      // cast-off along the cut
      const r = rnd(0.7, 1.9),
        side = rnd(-0.35, 0.35);
      tmpD.set(dir.x - dir.z * side, 0, dir.z + dir.x * side);
      FX.stains.add(p.x + tmpD.x * r, p.z + tmpD.z * r, rnd(0.22, 0.4) * (kill ? 1.2 : 1), 26, 0, tmpD);
    }
  if (kill) {
    FX.blood.emit(p, 16, 3.4, BLOOD, 1.0, { vx: dir.x * 2.4, vz: dir.z * 2.4, up: 1.9, spread: 0.1 });
    FX.gouts.emit(p, 4, 2.2, BLOOD, 1.0, { vx: dir.x * 1.6, vz: dir.z * 1.6, up: 1.6, spread: 0.08 });
    FX.stains.add(p.x + dir.x * 0.75, p.z + dir.z * 0.75, rnd(0.34, 0.46), 38, 3.2); // the pool under the body
    FX.stains.add(
      p.x + dir.x * rnd(0.3, 1.1) + rnd(-0.4, 0.4),
      p.z + dir.z * rnd(0.3, 1.1) + rnd(-0.4, 0.4),
      rnd(0.14, 0.22),
      30,
    );
  }
  if (by) by.wet = Math.min(1, (by.wet || 0) + 0.2 + k * 0.12);
}
// A bead running off a wet blade.
export function drip(p) {
  if (opts.blood) FX.blood.emit(p, 1, 0.15, BLOOD, 1.2, { spread: 0.01 });
}
export const clearBlood = () => FX.stains.clear();
export function shock(p, r, color = 0xffe2a0) {
  const m = new T.Mesh(
    new T.RingGeometry(0.72, 1, 40),
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      fog: false,
      side: T.DoubleSide,
    }),
  );
  const gy = GY ? GY(p.x, p.z) : 0;
  if (G.level) G.level.lay(m, p.x, p.z, 0.07);
  else {
    m.position.set(p.x, 0.07, p.z);
    m.rotation.x = -PI / 2;
  }
  G.scene.add(m);
  FX.shocks.push({ m, r, t: 0 });
  FX.sparks.emit(new V3(p.x, gy + 0.15, p.z), 26, r * 2.2, color, 0.45, { flat: 1, up: 2 });
  FX.dust.emit(new V3(p.x, gy + 0.1, p.z), 12, r * 1.2, 0xb8a37c, 0.5, { flat: 1, grav: -1, up: 0.5 });
}
// Sand bursting up where something gets up out of it (owner, Nov 2026: so the player sees where a raider is rising). A ring
// of dust rolling out low, a column of billows, and grains thrown up that fall back. `k` scales it (the figure's size); `up`: how much
// of a column there is.
const SAND = [0xf0e2c4, 0xd6c19a], // lit and deep (paler than the ground, or it does not read against it)
  GRIT = 0x8a6f4a,
  tmpP = new V3();
// What a place throws up, where it is not the pale sand of the frontier (level.js, with the site).
export const setSand = (c) => {
  FX.sand = c || SAND;
};
setSand();
// Sand thrown up is drawn unlit, so under a night sky (FX.dark, from level.js's setDawn: the sky's stars) it is dimmed toward the
// dark ground; at full brightness it glowed like fog lamps.
const NSAND = new T.Color(),
  NSAND_D = new T.Color(),
  NGRIT = new T.Color(),
  NIGHT_SAND = new T.Color(0x3a3a48);
export function poof(p, k = 1, up = 1) {
  const gy = GY ? GY(p.x, p.z) : p.y,
    n = clamp(FX.dark || 0, 0, 1) * 0.8;
  NSAND.setHex(FX.sand[0]).lerp(NIGHT_SAND, n);
  NSAND_D.setHex(FX.sand[1]).lerp(NIGHT_SAND, n);
  NGRIT.setHex(GRIT).lerp(NIGHT_SAND, n * 0.6);
  FX.puff.emit(tmpP.set(p.x, gy + 0.35, p.z), Math.round(12 * k), 2.2 * k, NSAND.getHex(), 1.6, {
    flat: 1,
    grav: -0.2,
    up: 0.3,
    spread: 0.4,
    low: gy,
  }); // rolling out along the ground
  FX.puff.emit(tmpP.set(p.x, gy + 0.8, p.z), Math.round(8 * k * up), 0.9 * k, NSAND_D.getHex(), 1.9, {
    grav: -0.6,
    up: 1.5,
    spread: 0.35,
    low: gy,
  }); // and up
  FX.dust.emit(tmpP.set(p.x, gy + 0.1, p.z), Math.round(16 * k), 3.4 * k, NSAND.getHex(), 0.7, {
    flat: 1,
    grav: -1,
    up: 0.4,
    spread: 0.3,
  });
  FX.grit.emit(tmpP.set(p.x, gy + 0.2, p.z), Math.round(30 * k), 2.8 * k, NGRIT.getHex(), 1.1, {
    up: 3.6 * k,
    spread: 0.3,
  });
}
// A shaft of light from one point to another (the Glass Door reaching for what is its own): a thin hot core in two soft
// sleeves, additive, shivering a little. `b.u` is how far along it has reached (0 to 1), `b.k` how bright; move `b.to`
// to keep it on something. `b.end(sec)` fades it out and removes it. clearBeams() drops any left (resetWorld).
const BEAM_G = new T.CylinderGeometry(1, 1, 1, 10, 1, true).translate(0, 0.5, 0),
  tmpQ = new T.Quaternion();
export function beam(from, to, color = 0x9ff0e0) {
  const g = new T.Group(),
    c = new T.Color(color),
    mats = [
      [0.035, 2.2, 1],
      [0.13, 0.8, 0.45],
      [0.42, 0.5, 0.2],
    ].map(([r, gain, op]) => {
      const m = new T.MeshBasicMaterial({
        color: c
          .clone()
          .lerp(new T.Color(1, 1, 1), r < 0.05 ? 0.6 : 0)
          .multiplyScalar(gain),
        transparent: true,
        opacity: op,
        blending: T.AdditiveBlending,
        depthWrite: false,
        fog: false,
        side: T.DoubleSide,
      });
      const mesh = new T.Mesh(BEAM_G, m);
      mesh.scale.set(r, 1, r);
      mesh.userData = { r, op };
      mesh.frustumCulled = false;
      g.add(mesh);
      return m;
    });
  const b = {
    g,
    mats,
    from: from.clone(),
    to: to.clone(),
    u: 0,
    k: 1,
    t: 0,
    out: 0,
    end(sec = 0.5) {
      b.out = Math.max(0.01, sec);
      b.k0 = b.k;
    },
  };
  G.scene.add(g);
  FX.beams.push(b);
  return b;
}
// Glass that breaks and flies (the Usurper's sword, shut in the Door, Dec 2026). A piece is a small hard shard lit from within,
// spinning as it goes. One that falls lies where it lands, still faintly lit. One sent `away` is thrown out, hangs a moment
// (`hang`), and is then drawn off that way, quicker and quicker, trailing light, until it is gone (`life`). `breakGlass`
// breaks a blade from `from` along `dir` for `len` metres into such pieces. Everything in FX.glass, including anything a stage
// hands to it (`FX.glass.attach(obj)`: the sword itself, until it breaks), is cleared by clearGlass() (resetWorld).
// A piece: a flat three-sided splinter, each face its own tone of glass from dark to pale (15 Dec 2026: one flat bright colour,
// lying on the ground they read as white scraps of paper; shaded this way they read as glass, and lying ones don't bloom).
const SHARD_G = (() => {
    const g = new T.ConeGeometry(1, 1, 3).scale(1, 1, 0.32).toNonIndexed();
    g.computeVertexNormals();
    const p = g.attributes.position,
      n = g.attributes.normal,
      c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + 0.5,
        f = (0.35 + 0.65 * y) * (0.5 + 0.6 * Math.abs(n.getX(i) * -0.45 + n.getY(i) * 0.5 + n.getZ(i) * 0.74));
      c[i * 3] = 0.26 * f + 0.25 * y ** 4;
      c[i * 3 + 1] = 0.9 * f;
      c[i * 3 + 2] = 0.84 * f;
    }
    g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    return g;
  })(),
  tmpG = new V3(),
  tmpH = new V3();
const glassMat = (k) => new T.MeshBasicMaterial({ color: new T.Color(0.3, 0.82, 0.74).multiplyScalar(k) });
let GM_LIE = null,
  GM_FLY = null;
export function glassPiece(p, v, o = {}) {
  GM_LIE ||= new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(0.95, 0.95, 0.95) });
  GM_FLY ||= glassMat(2.4); // (flying: lit, trailing light)
  if (FX.glass.children.length > 150) {
    const old = FX.glass.children.find((c) => c.userData.rest);
    if (old) FX.glass.remove(old);
  } // (each a draw: every glass soldier's blade leaves pieces, so the oldest lying ones go first)
  const m = new T.Mesh(SHARD_G, o.away ? GM_FLY : GM_LIE),
    sz = o.size || 0.1;
  m.scale.set(sz * 0.32, sz, sz * 0.32);
  m.position.copy(p);
  m.rotation.set(rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3));
  FX.glass.add(m);
  m.userData = {
    v: v.clone(),
    spin: new V3(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14)),
    age: 0,
    away: o.away ? o.away.clone().normalize() : null,
    hang: o.hang ?? 0.35,
    life: o.life || 2.6,
    sp: 0,
    top: o.speed || 26,
    trail: o.trail || 0x9ff0e0,
    rest: false,
  };
  return m;
}
export function breakGlass(from, dir, len, o = {}) {
  const n = o.n || 10,
    away = o.away ? (o.nAway ?? 4) : 0,
    kick = o.kick || new V3(),
    d = dir.clone().normalize();
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n,
      flies = i >= n - away; // (the last pieces, toward the point, are the ones that go)
    tmpH.copy(from).addScaledVector(d, t * len);
    tmpH.x += rnd(-0.03, 0.03);
    tmpH.y += rnd(-0.03, 0.03);
    tmpG
      .copy(kick)
      .multiplyScalar(rnd(0.6, 1.2))
      .addScaledVector(d, rnd(0.5, 2) * t)
      .add(new V3(rnd(-1.6, 1.6), rnd(0.4, 2.4), rnd(-0.6, 0.6)));
    glassPiece(tmpH, tmpG, {
      size: rnd(0.07, 0.17) * (o.scale || 1),
      away: flies ? new V3(o.away.x + rnd(-0.12, 0.12), o.away.y + rnd(-0.05, 0.1), o.away.z) : null,
      hang: 0.3 + (i % 3) * 0.12,
    });
  }
}
export const clearGlass = () => {
  for (const c of [...FX.glass.children]) FX.glass.remove(c);
};
function updateGlass(dt) {
  for (const m of [...FX.glass.children]) {
    const u = m.userData;
    if (!u.v || u.rest) continue;
    u.age += dt;
    if (u.away && u.age > u.hang) {
      // drawn off: speeding up along its way, trailing light
      u.sp = Math.min(u.top, u.sp + 34 * dt);
      u.v.multiplyScalar(Math.exp(-6 * dt)).addScaledVector(u.away, u.sp * dt * 6);
      const n = 1 + Math.min(3, Math.floor((u.v.length() * dt) / 0.12));
      tmpG.copy(u.v).multiplyScalar(dt / n);
      for (let k = 0; k < n; k++) {
        tmpH.copy(m.position).addScaledVector(tmpG, -k);
        FX.sparks.emit(tmpH, 1, 0.05, u.trail, 0.45, { grav: 0, boost: 2.4 });
      }
      if (u.age > u.life) {
        FX.glass.remove(m);
        continue;
      }
    } else if (u.away)
      u.v.multiplyScalar(Math.exp(-5 * dt)); // thrown out, and hanging
    else u.v.y -= 9.8 * dt; // falling
    m.position.addScaledVector(u.v, dt);
    m.rotation.x += u.spin.x * dt;
    m.rotation.y += u.spin.y * dt;
    m.rotation.z += u.spin.z * dt;
    if (!u.away) {
      const fl = (GY ? GY(m.position.x, m.position.z) : 0) + 0.015;
      if (m.position.y < fl) {
        m.position.y = fl;
        if (Math.abs(u.v.y) < 1.2) {
          u.rest = true;
          m.rotation.set(PI / 2 + rnd(-0.15, 0.15), 0, rnd(0, 6.3));
        } // lying flat where it came down
        else {
          u.v.y *= -0.25;
          u.v.x *= 0.45;
          u.v.z *= 0.45;
          u.spin.multiplyScalar(0.4);
        }
      }
    }
  }
}
export const clearBeams = () => {
  for (const b of FX.beams) {
    G.scene.remove(b.g);
    for (const m of b.mats) m.dispose();
  }
  FX.beams.length = 0;
};
export function updateFx(dt) {
  for (let i = FX.beams.length - 1; i >= 0; i--) {
    const b = FX.beams[i];
    b.t += dt;
    if (b.out) {
      b.k -= (b.k0 / b.out) * dt;
      if (b.k <= 0) {
        G.scene.remove(b.g);
        for (const m of b.mats) m.dispose();
        FX.beams.splice(i, 1);
        continue;
      }
    }
    tmpD.subVectors(b.to, b.from);
    const len = tmpD.length() * b.u;
    b.g.visible = len > 0.01;
    if (!b.g.visible) continue;
    b.g.position.copy(b.from);
    b.g.quaternion.copy(tmpQ.setFromUnitVectors(UPV, tmpD.normalize()));
    const fl = 0.85 + 0.1 * Math.sin(b.t * 31) + 0.05 * Math.sin(b.t * 67 + 1);
    for (const m of b.g.children) {
      const w = m.userData.r * (0.9 + 0.1 * Math.sin(b.t * 9 + m.userData.r * 40));
      m.scale.set(w, len, w);
      m.material.opacity = m.userData.op * b.k * fl;
    }
  }
  updateGlass(dt);
  FX.sparks.update(dt);
  FX.dust.update(dt);
  FX.puff.update(dt);
  FX.grit.update(dt);
  FX.blood.update(dt);
  FX.gouts.update(dt);
  FX.stains.update(dt);
  for (let i = FX.shocks.length - 1; i >= 0; i--) {
    const s = FX.shocks[i];
    s.t += dt;
    const u = s.t / 0.45;
    s.m.scale.setScalar(s.r * EASE_OUT(Math.min(1, u)));
    s.m.material.opacity = 1 - u;
    if (u >= 1) {
      G.scene.remove(s.m);
      FX.shocks.splice(i, 1);
    }
  }
}
