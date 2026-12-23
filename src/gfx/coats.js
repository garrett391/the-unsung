import { clamp, lerp, rng } from '../core/util.js';

// The paintings of what people wear (Dec 2026, the graphics audit): a weave, strips of cloth wound on a limb, leather, mail, quilting and
// wood. All of them near white: the colour is the figure's own, and what is here is only how much darker or lighter a place is. Each is one
// layer of the figures' sheets (figure.js), painted the first time somebody wears it, and repeats without a seam.
export const N = 256;
const sm = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// `of(u, v)`: how light it is there (1: as the colour is), or that and how warm it is
const paint = (of) => {
  const out = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const c = of((x + 0.5) / N, (y + 0.5) / N),
        [k, warm] = Array.isArray(c) ? c : [c, 0],
        o = (y * N + x) * 4;
      out[o] = clamp(255 * k * (1 + warm), 0, 255);
      out[o + 1] = clamp(255 * k, 0, 255);
      out[o + 2] = clamp(255 * k * (1 - warm), 0, 255);
      out[o + 3] = 255;
    }
  return out;
};
// smooth noise that comes round again after `per` steps: -1 to 1
const noise = (seed, per) => {
  const r = rng(seed),
    k = Float32Array.from({ length: per * per }, () => r() * 2 - 1),
    q = (i, j) => k[(((j % per) + per) % per) * per + (((i % per) + per) % per)];
  return (u, v) => {
    const x = u * per,
      y = v * per,
      i = Math.floor(x),
      j = Math.floor(y),
      a = x - i,
      b = y - j,
      s = a * a * (3 - 2 * a),
      t = b * b * (3 - 2 * b);
    return lerp(lerp(q(i, j), q(i + 1, j), s), lerp(q(i, j + 1), q(i + 1, j + 1), s), t);
  };
};
// how light a homespun is: each thread its own tone, over and under (`th` threads to the repeat)
const homespun = (seed, th) => {
  const r = rng(seed),
    across = Array.from({ length: th }, () => r()),
    down = Array.from({ length: th }, () => r()),
    slub = noise(seed + 1, 9);
  return (u, v) => {
    const x = u * th,
      y = v * th,
      i = Math.floor(x) % th,
      j = Math.floor(y) % th,
      over = (i + j) % 2,
      edge = Math.abs(((over ? y : x) % 1) - 0.5) * 2;
    return 0.95 + 0.05 * (over ? across[j] : down[i]) - 0.2 * edge ** 3 - (over ? 0 : 0.035) + 0.02 * slub(u, v);
  };
};

// One drawn on a canvas, `f(g)`: then its cloth, wear and dirt over it, `of(u, v)` as above
const drawn = (f, of) => {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true });
  f(g);
  const d = g.getImageData(0, 0, N, N).data,
    out = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = ((N - 1 - y) * N + x) * 4, // (a canvas has its first row at the top)
        o = (y * N + x) * 4,
        [k, dirt] = of((x + 0.5) / N, (y + 0.5) / N);
      for (let j = 0; j < 3; j++) out[o + j] = clamp(lerp(d[i + j], [122, 98, 66][j], dirt) * k, 0, 255);
      out[o + 3] = 255;
    }
  return out;
};
// a lozenge: its middle, half its width and height
const lozenge = (g, x, y, w, h) => {
  g.beginPath();
  g.moveTo(x, y - h);
  g.lineTo(x + w, y);
  g.lineTo(x, y + h);
  g.lineTo(x - w, y);
  g.closePath();
};
const GOLD = '#cfa244',
  GILT = '#e8c877',
  RUST = '#8a4a2c';
// the company's tabard: undyed cloth bound in blue, and on the breast of it a red lozenge edged with gold over a gold bar, sewn on
const tabard = (low) => {
  const w = homespun(41, 84),
    soft = noise(43, 5),
    spots = noise(44, 14);
  return drawn(
    (g) => {
      g.fillStyle = '#e6dfcd';
      g.fillRect(0, 0, N, N);
      g.fillStyle = '#2f4f8f';
      g.fillRect(0, 0, 15, N);
      g.fillRect(N - 15, 0, 15, N);
      if (low) g.fillRect(0, N - 15, N, 15);
      // (sewn along the binding)
      g.strokeStyle = 'rgba(24,38,78,.55)';
      g.setLineDash([5, 4]);
      g.lineWidth = 1.4;
      g.strokeRect(12, -20, N - 24, low ? N + 8 : N + 60);
      g.setLineDash([]);
      if (low) return;
      const [x, y] = [N / 2, 98];
      g.shadowColor = 'rgba(40,28,20,.5)';
      g.shadowBlur = 5;
      g.fillStyle = GOLD;
      lozenge(g, x, y, 52, 60);
      g.fill();
      g.fillRect(x - 58, y + 72, 116, 13);
      g.shadowBlur = 0;
      g.fillStyle = '#a51f25';
      lozenge(g, x, y, 39, 45);
      g.fill();
      g.fillStyle = '#e6dfcd';
      g.fillRect(x - 5, y - 16, 10, 32);
      // (gold thread, laid side by side and caught down)
      g.lineWidth = 1;
      for (let i = 0; i < 15; i++) {
        g.strokeStyle = i % 2 ? 'rgba(255,232,160,.55)' : 'rgba(120,80,24,.5)';
        const k = 1 - i * 0.0175;
        lozenge(g, x, y, 52 * k, 60 * k);
        g.stroke();
      }
      for (let i = 0; i < 6; i++) {
        g.fillStyle = i % 2 ? 'rgba(255,232,160,.5)' : 'rgba(120,80,24,.4)';
        g.fillRect(x - 58, y + 73 + i * 2, 116, 1);
      }
    },
    (u, v) => {
      const s = soft(u, v) + 0.5 * spots(u, v);
      return [
        w((u * 1.5) % 1, (v * 2.4) % 1) * (1 + 0.05 * soft(v, u)),
        clamp((low ? 0.5 * (1 - v) ** 1.6 : 0.04) + 0.12 * sm(0.1, 1.1, s), 0, 0.7),
      ];
    },
  );
};
// the face of a shield: a field with a band down it, a gold lozenge on that, and gold round the edge; or bare iron with a cross daubed on it
const shield = (kind) => {
  const wear = noise(51 + kind, 6),
    chip = noise(53 + kind, 33),
    grain = noise(55, 90),
    r = rng(57 + kind);
  return drawn(
    (g) => {
      if (kind === 1) {
        g.fillStyle = '#5a5552';
        g.fillRect(0, 0, N, N);
        g.lineCap = 'round';
        for (let i = 0; i < 9; i++) {
          g.strokeStyle = i % 3 ? RUST : '#a25a34';
          g.globalAlpha = 0.5;
          g.lineWidth = 7 + r() * 9;
          for (const s of [1, -1]) {
            g.beginPath();
            g.moveTo(N / 2 - s * (92 + r() * 9), 30 + r() * 12);
            g.quadraticCurveTo(N / 2 + r() * 12 - 6, 112 + r() * 14, N / 2 + s * (74 + r() * 12), 196 + r() * 16);
            g.stroke();
          }
        }
        g.globalAlpha = 1;
        return;
      }
      g.fillStyle = kind ? '#c9d2e0' : '#e6dcc2';
      g.fillRect(0, 0, N, N);
      g.fillStyle = kind ? '#2f4a80' : '#a01f26';
      g.fillRect(N / 2 - 34, 0, 68, N);
      g.fillStyle = 'rgba(20,16,30,.35)';
      g.fillRect(N / 2 - 35, 0, 2, N);
      g.fillRect(N / 2 + 33, 0, 2, N);
      g.fillStyle = 'rgba(40,24,12,.55)';
      lozenge(g, N / 2 + 1, 118, 48, 66);
      g.fill();
      g.fillStyle = GOLD;
      lozenge(g, N / 2, 116, 46, 63);
      g.fill();
      g.strokeStyle = GILT;
      g.lineWidth = 3;
      lozenge(g, N / 2, 116, 37, 51);
      g.stroke();
    },
    (u, v) => {
      const e = wear(u, v) + 0.45 * chip(u, v),
        bare = sm(
          0.72,
          0.8,
          0.5 * wear(v, u) + 0.8 * chip(v, u) + 0.35 * sm(0.36, 0.5, Math.abs(u - 0.5)) + 0.25 * sm(0.3, 0, v),
        );
      return kind === 1
        ? [0.86 + 0.2 * e + 0.12 * grain(u, v), 0.1 * sm(0.2, 0.9, e)]
        : [
            (0.95 + 0.07 * e + 0.05 * grain(u, v * 0.3)) * lerp(1, 0.8, bare),
            clamp(0.08 + 0.1 * e + 0.5 * bare, 0, 0.75),
          ];
    },
  );
};

export const COATS = {
  'tabard up': () => tabard(false),
  'tabard low': () => tabard(true),
  'shield 0': () => shield(0),
  'shield 1': () => shield(1),
  'shield 2': () => shield(2),
  // eight centimetres of cloth
  weave: () => paint(homespun(19, 52)),
  // a strip of cloth round a limb, one turn of it up the painting: dark where it goes in under the turn above, its lower edge a little worn
  strips: () => {
    const w = homespun(23, 40),
      wave = noise(5, 6),
      crease = noise(8, 14);
    return paint((u, v) => {
      const e = v + 0.03 * wave(u, 0.3),
        along = crease(u * 0.5, v * 1.6);
      return (
        w(u, (v * 0.5) % 1) *
        lerp(0.5, 1, sm(0.02, 0.2, e)) *
        lerp(1, 0.72, sm(0.93, 0.99, e)) *
        (1 + 0.09 * along) *
        (1 + 0.05 * sm(0.75, 0.9, e))
      );
    });
  },
  // a hide's width of leather, some twenty-five centimetres: its grain, the creases of wear, and where it has been rubbed
  leather: () => {
    const big = noise(3, 5),
      mid = noise(4, 13),
      fine = noise(6, 47),
      grain = noise(7, 113),
      crease = noise(9, 21),
      bent = noise(10, 8);
    return paint((u, v) => {
      const c = Math.abs(crease(u + 0.03 * bent(u, v), v + 0.03 * bent(v, u))),
        rub = sm(0.25, 0.8, big(u, v) + 0.4 * mid(u, v)),
        k =
          0.8 +
          0.08 * big(v, u) +
          0.06 * mid(u, v) +
          0.055 * fine(u, v) +
          0.07 * grain(u, v) -
          0.17 * (1 - sm(0, 0.07, c)) * sm(-0.2, 0.5, mid(v, u)) +
          0.13 * rub;
      return [k, 0.03 * rub - 0.012];
    });
  },
  // eight centimetres of mail: nine rings across, each through the four round it
  mail: () => {
    const wear = noise(12, 6),
      R = 9;
    return paint((u, v) => {
      let k = 0.3;
      for (let row = 0; row < 2; row++) {
        // (two sets of rings: every other row lies the other way, half a ring along)
        const x = u * R + row * 0.5,
          y = v * R + row * 0.5,
          a = x - Math.floor(x) - 0.5,
          b = (y - Math.floor(y) - 0.5) * 1.12,
          d = Math.hypot(a, b),
          on = Math.exp(-(((d - 0.4) / 0.085) ** 2)),
          lit = 0.62 + 0.42 * ((b * (row ? 1 : -1) * 0.4 + b + a * 0.5) / 0.55);
        k = Math.max(k, lerp(0.3, clamp(lit, 0.42, 1.06), on));
      }
      return k * (0.94 + 0.08 * wear(u, v));
    });
  },
  // twelve centimetres of quilting: four channels of it, sewn, and stuffed between
  quilt: () => {
    const w = homespun(29, 66),
      pull = noise(14, 24),
      soft = noise(15, 7);
    return paint((u, v) => {
      const x = u * 4 + 0.03 * soft(u, v),
        e = Math.abs(x - Math.floor(x) - 0.5) * 2, // (0 along the middle of a channel, 1 at its stitches)
        stitch = (v * 28) % 1 < 0.62 ? 1 : 0;
      return (
        w(u, v) *
        lerp(1.05, 0.5, e ** 3.2) *
        (1 - 0.14 * sm(0.55, 1, e) * Math.abs(pull(u, v * 1.0))) *
        (1 - 0.3 * stitch * sm(0.93, 0.985, e))
      );
    });
  },
  // a rope: along it, one whole turn of its three strands, and round it; each strand of many fibres, some of them loose
  rope: () => {
    const fibre = noise(51, 64),
      loose = noise(53, 23);
    return paint((u, v) => {
      const p = u * 3 + v,
        s = p - Math.floor(p),
        e = Math.abs(s - 0.5) * 2, // (0 along the back of a strand, 1 in the groove between two)
        f = fibre((s * 0.5 + v * 0.02) % 1, (((u - v * 0.4) % 1) + 1) % 1);
      return [lerp(1.06, 0.36, e ** 2.6) * (1 + 0.16 * f) + 0.06 * sm(0.5, 0.9, loose(u, v)), 0.02];
    });
  },
  // wood, its grain up the painting
  wood: () => {
    const big = noise(31, 4),
      line = noise(33, 61),
      knot = noise(35, 7);
    return paint((u, v) => {
      const x = u + 0.05 * big(u, v * 1.0) + 0.015 * knot(u, v),
        g = line(((x % 1) + 1) % 1, v * 0.0 + 0.02 * Math.sin(v * Math.PI * 2)),
        f = line((((x * 2 + 0.3) % 1) + 1) % 1, 0.4 + 0.03 * Math.sin(v * Math.PI * 2));
      return [0.82 + 0.13 * g + 0.07 * f + 0.05 * big(v, u) - 0.16 * sm(0.55, 0.9, f), 0.02];
    });
  },
};
