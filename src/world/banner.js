import * as T from 'three';
import { PI, clamp, rng } from '../core/util.js';
import { toon } from '../gfx/materials.js';
import { noise, pole, sm, work } from './craft.js';
import { rod } from './fittings.js';

// The company's colours (Dec 2026, the objects' audit; owner: "the red banners still look like the earlier block style"). Each was a flat
// sheet with a small painting, cut out by its alpha, and it swung like a board. Now it is a cloth: loops over the rod, folds that fall from
// them, two tails with a tassel to each, and a ripple that runs down it. All of them, in every place, are one material and one painting; the
// folds' light and shade, the soot and the wear are on the points. The ripple is the shader's (`stir` in banner time, W.update in level.js).

// how far up the notch between the tails goes, as a share of its height
const NOTCH = 0.13;
const foot = (u) => 1 - NOTCH * (1 - Math.abs(u * 2 - 1)); // (where the cloth ends, u from 0 to 1 across it)

const RED = '#8e1c24',
  GOLD = '#c99a3c',
  GILT = '#ecca7a',
  SHADE = 'rgba(52,8,14,.55)';
const W = 320,
  H = 832;
const lozenge = (g, x, y, w, h) => {
  g.beginPath();
  g.moveTo(x, y - h);
  g.lineTo(x + w, y);
  g.lineTo(x, y + h);
  g.lineTo(x - w, y);
  g.closePath();
};
const painting = () => {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  // an outline as far in from the edge as `m`: straight sides, two tails
  const edge = (m, top = m) => {
    g.beginPath();
    g.moveTo(m, top);
    g.lineTo(W - m, top);
    g.lineTo(W - m, H - m * 1.35);
    g.lineTo(W / 2, H * (1 - NOTCH) - m * 1.2);
    g.lineTo(m, H - m * 1.35);
    g.closePath();
  };
  g.fillStyle = RED;
  g.fillRect(0, 0, W, H);
  // the damask: the same red, woven the other way, so that it only shows as a sheen: lozenges with a leaf in each corner
  for (let j = -1; j < 16; j++)
    for (let i = -1; i < 6; i++) {
      const x = i * 64 + (j % 2 ? 32 : 0),
        y = j * 56;
      g.strokeStyle = 'rgba(255,150,130,.15)';
      g.lineWidth = 3;
      lozenge(g, x, y, 27, 47);
      g.stroke();
      g.fillStyle = 'rgba(255,150,130,.13)';
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(x, y + s * 15, 5.5, 13, 0, 0, 7);
        g.fill();
        g.beginPath();
        g.ellipse(x + s * 10, y, 8, 4.5, 0, 0, 7);
        g.fill();
      }
    }
  // the braid, laid on a finger in from the hem, and a cord inside it
  g.save();
  edge(16, 20);
  g.shadowColor = SHADE;
  g.shadowBlur = 7;
  g.lineJoin = 'miter';
  g.strokeStyle = GOLD;
  g.lineWidth = 17;
  g.stroke();
  g.shadowBlur = 0;
  for (const [w, col, dash] of [
    [15, 'rgba(92,56,16,.6)', [2.5, 6]],
    [6, GILT, [6, 2.5]],
  ]) {
    g.lineWidth = w;
    g.strokeStyle = col;
    g.setLineDash(dash);
    g.stroke();
  }
  g.setLineDash([]);
  edge(35, 40);
  g.strokeStyle = GOLD;
  g.lineWidth = 3.5;
  g.stroke();
  g.setLineDash([4, 3]);
  g.strokeStyle = 'rgba(80,44,14,.55)';
  g.lineWidth = 2;
  g.stroke();
  g.restore();
  // the device, as on the company's tabards: a lozenge edged with gold, a pale bar in it, and a gold bar under it. Sewn on
  const x = W / 2,
    y = 268;
  g.save();
  g.shadowColor = SHADE;
  g.shadowBlur = 12;
  g.shadowOffsetY = 4;
  g.fillStyle = GOLD;
  lozenge(g, x, y, 92, 122);
  g.fill();
  g.fillRect(x - 84, y + 158, 168, 22);
  g.restore();
  // (gold thread, laid side by side)
  g.lineWidth = 1.6;
  for (let i = 0; i < 11; i++) {
    const k = 1 - i * 0.0215;
    g.strokeStyle = i % 2 ? 'rgba(255,234,168,.6)' : 'rgba(112,72,20,.5)';
    lozenge(g, x, y, 91 * k, 121 * k);
    g.stroke();
  }
  for (let i = 0; i < 84; i++) {
    g.strokeStyle = i % 2 ? 'rgba(255,234,168,.5)' : 'rgba(112,72,20,.45)';
    g.beginPath();
    g.moveTo(x - 83 + i * 2, y + 159);
    g.lineTo(x - 83 + i * 2, y + 179);
    g.stroke();
  }
  g.fillStyle = '#6f131c';
  lozenge(g, x, y, 69, 91.5);
  g.fill();
  g.strokeStyle = 'rgba(255,150,130,.14)';
  g.lineWidth = 2;
  for (let i = 1; i < 5; i++) {
    lozenge(g, x, y, 69 - i * 13, 91.5 - i * 17);
    g.stroke();
  }
  g.fillStyle = '#e6dac0';
  g.shadowColor = SHADE;
  g.shadowBlur = 5;
  g.fillRect(x - 9, y - 36, 18, 72);
  g.shadowBlur = 0;
  g.fillStyle = 'rgba(120,96,60,.4)';
  for (let i = 0; i < 18; i++) g.fillRect(x - 9, y - 36 + i * 4, 18, 1.4);

  // then the cloth of it all: its threads, where it has faded, and the dust that has climbed it from the foot
  const im = g.getImageData(0, 0, W, H),
    d = im.data,
    big = noise(71, 3, 7),
    mid = noise(73, 11, 29),
    slub = noise(75, 5, 120),
    fine = noise(77, 90, 220);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const u = i / W,
        v = j / H,
        o = (j * W + i) * 4,
        k =
          0.95 +
          0.05 * (((i >> 1) + (j >> 1)) % 2) +
          0.09 * big(u, v) +
          0.05 * mid(u, v) +
          0.05 * slub(u, v) +
          0.06 * fine(u, v),
        dust = clamp(0.2 * sm(0.55, 1, v) + 0.12 * sm(0.1, 0.8, big(v, u)) + 0.08 * mid(v, u), 0, 0.32),
        by = [126, 92, 62];
      for (let e = 0; e < 3; e++) d[o + e] = clamp((d[o + e] * (1 - dust) + by[e] * dust) * k, 0, 255);
    }
  g.putImageData(im, 0, 0);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

const time = { value: 0 };
export const stir = (t) => (time.value = t);
let mat;
const cloth = () => {
  if (mat) return mat;
  mat = toon(0xffffff, { map: painting(), vertexColors: true, side: T.DoubleSide });
  mat.customProgramCacheKey = () => 'colours';
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uStir = time;
    // `sway`: x how far this point is moved (metres), y how far along the cloth it is (the ripple runs along it), z which cloth
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'attribute vec3 sway;\nuniform float uStir;\nvoid main() {')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
	float rip = sway.y * 4.2 - uStir * 2.3 + sway.z;
	transformed += objectNormal * sway.x * ( 0.7 * sin( rip ) + 0.3 * sin( rip * 2.3 + uStir * 0.7 ) );
	vColor.rgb *= 1.0 + 2.6 * sway.x * cos( rip );`,
      );
  };
  return mat;
};

// a shape laid sheet by sheet: `sheet(nu, nv, f)`, f(u, v) giving [x, y, z, across and down the painting, how light, how far it stirs, how far along]
const sheets = (seed) => {
  const pos = [],
    uv = [],
    col = [],
    sway = [],
    idx = [];
  return {
    sheet(nu, nv, f) {
      const s = pos.length / 3,
        m = nu + 1;
      for (let j = 0; j <= nv; j++)
        for (let i = 0; i <= nu; i++) {
          const [x, y, z, a, b, k, w = 0, l = 0] = f(i / nu, j / nv, i, j);
          pos.push(x, y, z);
          uv.push(a, 1 - b);
          col.push(...(Array.isArray(k) ? k : [k, k, k]).map((e) => clamp(e, 0, 1)));
          sway.push(w, l, seed * 1.9);
          if (i < nu && j < nv) {
            const p = s + j * m + i;
            idx.push(p, p + m, p + 1 + m, p, p + 1 + m, p + 1);
          }
        }
    },
    done() {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      g.setAttribute('sway', new T.Float32BufferAttribute(sway, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new T.Mesh(g, cloth());
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    },
  };
};
// a place on the painting that is all gold: the bar under the device
const AT_GOLD = [0.5, (268 + 169) / H];

// One of them, w by h, its rod's middle at 0, 0, 0 and its face to +z. `wind`: how much it stirs (1 out of doors); `torn`: 0 to 1, its foot in
// rags and the soot of a fight on it; `flat`: it has come down and lies on the ground (its middle at 0, 0, 0 then, and no loops)
export const colours = (w = 1, h = 2.6, { seed = 1, wind = 1, torn = 0, flat = false } = {}) => {
  const S = sheets(seed),
    q = rng(seed * 101 + 7),
    nu = 16,
    nv = 12,
    LOOPS = 5,
    rags = Array.from({ length: nu + 1 }, (_, i) => torn * (i % 2 ? 0.02 + 0.05 * q() : 0.05 + 0.2 * q() ** 2)),
    off = q() * 6,
    crease = noise(seed + 11, 4, 5),
    top = flat ? h / 2 : -0.05;
  S.sheet(nu, nv, (u, v, i) => {
    const b = v * (foot(u) - rags[i]), // (how far down the painting)
      x = u - 0.5,
      // folds: they fall from between the loops, and run together lower down into fewer and deeper ones
      a = Math.cos(u * PI * 2 * LOOPS),
      c = Math.sin(u * PI * 2 * 2.3 + off + b * 1.1),
      up = 1 - sm(0, 0.45, b),
      low = sm(0.05, 0.8, b),
      z = flat ? 0.02 + 0.045 * Math.max(0, crease(u, v) + 0.25 * a) : 0.014 * a * up + 0.075 * c * low + 0.03 * low,
      soot = 1 - torn * (0.45 * sm(0.55, 1, b) + 0.2 * sm(0.2, 0.7, crease(u, v))),
      k =
        (flat ? 0.8 + 3 * (z - 0.03) : 0.8 + 0.14 * a * up + 0.24 * c * low) *
        soot *
        (flat ? 1 : 0.72 + 0.28 * sm(0, 0.05, b)); // (dark close under the rod)
    return [
      x * w * (1 - (flat ? 0 : 0.045 * low * (0.6 + 0.4 * c))),
      top - b * h - (flat ? 0 : 0.012 * (1 - a) * up),
      z,
      u,
      b,
      k,
      flat ? 0 : 0.028 * wind * sm(0.05, 1, b),
      b * h + x * 0.8,
    ];
  });
  if (flat) return S.done();
  // the loops, over the rod
  for (let i = 0; i < LOOPS; i++) {
    const m = (i + 0.5) / LOOPS - 0.5 + (i - 2) * 0.026;
    if (torn && q() < torn * 0.4) continue;
    S.sheet(1, 6, (u, v) => {
      const t = v * PI * 1.5 - PI * 0.25; // (from in front, over the top, and down behind)
      const r = 0.042,
        end = v === 0 || v === 1;
      return [
        m * w + (u - 0.5) * 0.085,
        end ? -0.075 : Math.sin(t) * r + 0.002,
        end ? (v ? -0.004 : 0.022) : Math.cos(t) * r,
        0.42 + u * 0.16,
        0.62 + v * 0.05,
        0.62 + 0.36 * Math.max(0, Math.sin(t)),
      ];
    });
  }
  // a tassel at the end of each tail
  if (!torn)
    for (const s of [0, 1]) {
      const R = [
        [0, 0.004],
        [0.022, 0.017],
        [0.044, 0.011],
        [0.06, 0.021],
        [0.15, 0.026],
      ];
      S.sheet(6, R.length - 1, (u, v, i, j) => {
        const t = u * PI * 2;
        return [
          (s - 0.5) * w * 0.95 + (s ? -0.012 : 0.012) - Math.sin(t) * R[j][1],
          top - h * 0.995 - R[j][0],
          0.03 + 0.075 * Math.sin(s * PI * 2 * 2.3 + off + 1.1) + Math.cos(t) * R[j][1],
          AT_GOLD[0] + u * 0.1,
          AT_GOLD[1],
          j === 2 ? 0.45 : 0.72 + 0.28 * Math.cos(t * 3),
          0.028 * wind,
          h + (s - 0.5) * 0.8,
        ];
      });
    }
  return S.done();
};
// two iron arms that hold its rod out from the wall behind it, `out` metres
export const arms = (W, w, out) =>
  W.seen(() => {
    for (const s of [-1, 1]) {
      const x = s * w * 0.43;
      W.put('iron', pole(new T.Vector3(x, 0, -out), new T.Vector3(x, 0, 0.02), 0.014, 0.014, 5), { tint: 0x4a4038 });
      W.put('iron', pole(new T.Vector3(x, -0.13, -out), new T.Vector3(x, -0.02, -out * 0.3), 0.011, 0.011, 5), {
        tint: 0x4a4038,
      });
      W.put('iron', new T.TorusGeometry(0.046, 0.012, 5, 10), { turn: [0, PI / 2, 0], at: [x, 0, 0], tint: 0x4a4038 });
    }
  });
// a cloth on a rod with gilt knobs, in one group: what W.banners swings
export const hungColours = (w = 1, h = 2.6, o = {}) => {
  const g = new T.Group(),
    r = work();
  rod(r, w + 0.24);
  r.done(g);
  g.add(colours(w, h, o));
  g.userData.behind = true;
  return g;
};
// and flown from a pole, streaming out along +x from 0, 0, 0: l long, h high at the pole. Old, and bleached by the sun
export const pennant = (l = 2.2, h = 0.5, { seed = 1, wind = 1 } = {}) => {
  const S = sheets(seed);
  S.sheet(6, 16, (u, v) => {
    const b = v * foot(u),
      c = Math.sin(b * 11 + seed) * sm(0, 0.3, b),
      tall = h * (1 - 0.42 * b);
    return [
      b * l,
      (0.5 - u) * tall - b * b * 0.5 - 0.02 * c,
      0.07 * c + 0.03 * (u - 0.5) * c,
      u,
      b,
      [0.98 * (0.88 + 0.12 * c), 0.94 * (0.88 + 0.12 * c), 0.86 * (0.88 + 0.12 * c)],
      0.06 * wind * sm(0, 0.7, b),
      b * l * 1.3,
    ];
  });
  return S.done();
};
