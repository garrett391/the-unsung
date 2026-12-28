import * as T from 'three';
import { rng } from '../core/util.js';
import { toon } from '../gfx/materials.js';
import { noise, shape, sm } from './craft.js';

// The runner laid out from the doors of the court (28 Dec 2026, the objects' audit; owner: it looked "like the blocky old art style": it was a red
// sheet with two yellow ones on it). A woven thing now: a field of the colours' damask, a border of lozenges between two braids, a fringe at each
// end, the pile worn along the middle where people walk, and it does not lie quite flat. One shape, one material.
const PX = 188; // (to the metre)
const RED = '#651a24',
  DEEP = '#5c141d',
  GOLD = '#94702f',
  GILT = '#bd9a55',
  NIGHT = '#1d2439';
const painting = (w, l) => {
  const c = document.createElement('canvas'),
    W = (c.width = Math.round(w * PX)),
    H = (c.height = Math.round(l * PX)),
    g = c.getContext('2d', { willReadFrequently: true }),
    q = rng(419);
  const loz = (x, y, a, b) => {
    g.beginPath();
    g.moveTo(x, y - b);
    g.lineTo(x + a, y);
    g.lineTo(x, y + b);
    g.lineTo(x - a, y);
    g.closePath();
  };
  const frame = (m) => g.strokeRect(m, m, W - m * 2, H - m * 2);
  g.fillStyle = RED;
  g.fillRect(0, 0, W, H);
  // the field
  for (let j = 0, y = 78; y < H - 50; j++, y += 39)
    for (let i = -2; i < 3; i++) {
      const x = W / 2 + i * 62 + (j % 2 ? 31 : 0);
      if (x < 74 || x > W - 74) continue;
      g.strokeStyle = 'rgba(255,170,140,.2)';
      g.lineWidth = 2.5;
      loz(x, y, 23, 31);
      g.stroke();
      g.fillStyle = 'rgba(196,150,80,.42)';
      loz(x, y, 6, 9);
      g.fill();
    }
  // the border: dark blue, lozenges down it, a braid on either side
  g.strokeStyle = NIGHT;
  g.lineWidth = 32;
  frame(34);
  const along = (x0, y0, x1, y1) => {
    const d = Math.hypot(x1 - x0, y1 - y0),
      n = Math.round(d / 30);
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n,
        y = y0 + ((y1 - y0) * i) / n;
      g.fillStyle = i % 2 ? '#a83a34' : GOLD;
      loz(x, y, 8.5, 8.5);
      g.fill();
      g.fillStyle = NIGHT;
      loz(x, y, 3, 3);
      g.fill();
    }
  };
  along(34, 34, W - 34, 34);
  along(34, H - 34, W - 34, H - 34);
  along(34, 34, 34, H - 34);
  along(W - 34, 34, W - 34, H - 34);
  for (const m of [13, 54]) {
    g.setLineDash([]);
    g.strokeStyle = GOLD;
    g.lineWidth = 8;
    frame(m);
    g.setLineDash([4, 4]);
    g.strokeStyle = GILT;
    g.lineWidth = 4;
    frame(m);
  }
  g.setLineDash([]);
  g.strokeStyle = DEEP;
  g.lineWidth = 8;
  frame(4);
  // the weave, thread by thread, and where it has been trodden: paler, its pattern going
  const im = g.getImageData(0, 0, W, H),
    d = im.data,
    big = noise(71, 5, 9),
    mid = noise(73, 13, 31);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4,
        u = x / W,
        v = y / H,
        trod =
          Math.exp(-(((u - 0.5 - 0.05 * Math.sin(v * 9)) / 0.2) ** 2)) *
          (0.55 + 0.45 * big(u, v)) *
          sm(-0.6, 0.5, mid(u, v)),
        k =
          (0.92 +
            (y % 3 ? 0.05 : -0.13) +
            ((x + (y / 3) * 2) % 4 < 2 ? 0.05 : -0.05) +
            0.08 * big(v, u) +
            (q() - 0.5) * 0.12) *
          (1 - 0.12 * sm(0.2, 0.8, mid(v, u))),
        dust = 0.34 * Math.max(0, trod);
      for (let e = 0; e < 3; e++) d[o + e] = Math.min(255, (d[o + e] * (1 - dust) + [128, 100, 88][e] * dust) * k);
    }
  g.putImageData(im, 0, 0);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

// `w` across x and `l` along z, its middle at 0, laid on y = 0
export const runner = (w, l) => {
  const nx = 10,
    nz = 44,
    lift = noise(87, 3, 9),
    q = rng(421),
    pos = [],
    nor = [],
    uv = [],
    col = [],
    idx = [],
    // it lies a finger thick, ruckled a little, most toward its foot; its hems are down on the stone
    high = (u, v) => {
      const hem = Math.min(1, Math.min(u, 1 - u) * 9) * Math.min(1, Math.min(v, 1 - v) * 24);
      return (
        0.02 +
        hem * (0.012 + 0.009 * lift(u, v) + 0.02 * Math.exp(-(((v - 0.79 - 0.03 * u) / 0.016) ** 2)) * sm(0.05, 0.6, u))
      );
    },
    off = (v) => 0.012 * Math.sin(v * 7.3) + 0.006 * Math.sin(v * 19 + 1),
    e = 0.004;
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const u = i / nx,
        // (its rows closer together over the ruck in it)
        t = j / nz,
        v = t < 0.6 ? t * 1.2 : t < 0.9 ? 0.72 + (t - 0.6) * 0.5 : 0.87 + (t - 0.9) * 1.3,
        y = high(u, v),
        a = (high(u + e, v) - high(u - e, v)) / (2 * e * w),
        b = (high(u, v + e) - high(u, v - e)) / (2 * e * l),
        n = Math.hypot(a, 1, b);
      pos.push((u - 0.5) * w + off(v), y, (v - 0.5) * l);
      nor.push(-a / n, 1 / n, -b / n);
      uv.push(u, 1 - v);
      const k = 1 - Math.min(0.25, Math.abs(b) * 1.6);
      col.push(k, k, k);
      if (i < nx && j < nz) {
        const p = j * (nx + 1) + i;
        idx.push(p, p + nx + 1, p + nx + 2, p, p + nx + 2, p + 1);
      }
    }
  // the fringe: knotted cords, no two lying the same way
  for (const s of [-1, 1])
    for (let i = 0, n = 46; i < n; i++) {
      const u = (i + 0.5) / n,
        x = (u - 0.5) * w * 0.985 + off(s < 0 ? 0 : 1),
        z = (s * l) / 2,
        lean = (q() - 0.5) * 0.03,
        len = 0.075 + q() * 0.03,
        t = 0.0085,
        o = pos.length / 3,
        k = 0.8 + q() * 0.4;
      for (const [a, b, c] of [
        [-t, 0, 0.022],
        [t, 0, 0.022],
        [t * 1.5 + lean, len, 0.014],
        [-t * 1.5 + lean, len, 0.014],
      ]) {
        pos.push(x + a, c, z + s * b);
        nor.push(0, 1, 0);
        uv.push(13 / (w * PX), 0.5);
        col.push(k, k, k);
      }
      idx.push(...(s > 0 ? [o, o + 2, o + 1, o, o + 3, o + 2] : [o, o + 1, o + 2, o, o + 2, o + 3]));
    }
  const g = shape(pos, nor, uv, idx);
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  const m = new T.Mesh(g, toon(0xffffff, { map: painting(w, l), vertexColors: true }));
  m.receiveShadow = true;
  return m;
};
