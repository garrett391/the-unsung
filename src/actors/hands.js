import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PI, clamp, lerp } from '../core/util.js';
import { keep, shapeOf } from './head.js';
import { at, even, fine, form, several } from './form.js';
import { joined, net, rougher, sm, spline } from './wraps.js';

// Hands that are looked at close to. First for the one Veiled who is shown without his veil (actors/halfface.js), with a boot and a sword
// of his own: an old man's, the right one shut round its grip, the left one loose. Then everybody's (`bareHandG`, `gauntletG`, at the end).
//
// One skin over the bones. Every bone is a capsule, thicker at one end; they are run together, and a skin is drawn round the lot
// (surface nets: one point to each small cube the surface goes through, joined to its neighbours'). So the fingers grow out of the
// palm, with a crease where two touch, and nothing is stuck on but the nails. Metres from the wrist's joint: the fingers down (-y),
// the thumb's side forward (+z), and `q` the way the palm looks along x (the right hand +1, the left -1).
const FINE = 0.0052; // (how fine a hand's skin is: half of this looks the same, and is four times the triangles)

export const bone = ([ax, ay, az, ra], [bx, by, bz, rb]) => {
  const dx = bx - ax,
    dy = by - ay,
    dz = bz - az;
  return [ax, ay, az, dx, dy, dz, 1 / Math.max(1e-9, dx * dx + dy * dy + dz * dz), ra, rb - ra];
};
export const from = (b, x, y, z) => {
  const px = x - b[0],
    py = y - b[1],
    pz = z - b[2];
  let t = (px * b[3] + py * b[4] + pz * b[5]) * b[6];
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = px - b[3] * t,
    qy = py - b[4] * t,
    qz = pz - b[5] * t;
  return Math.sqrt(qx * qx + qy * qy + qz * qz) - b[7] - b[8] * t;
};
// the two of them as one, run together within `k` of each other
export const join = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

// The skin round `far(x, y, z)` (how far out of it a place is) between two corners, by cubes of `CELL`: its points, moved onto it, which
// way each looks, and which three make each piece of it.
const skinOf = (far, lo, hi, CELL) => {
  const [nx, ny, nz] = lo.map((v, i) => Math.ceil((hi[i] - v) / CELL) + 1),
    D = new Float32Array(nx * ny * nz),
    at = (i, j, k) => i + nx * (j + ny * k),
    X = (i) => lo[0] + i * CELL,
    Y = (j) => lo[1] + j * CELL,
    Z = (k) => lo[2] + k * CELL,
    B = 4;
  for (let K = 0; K < nz; K += B)
    for (let J = 0; J < ny; J += B)
      for (let I = 0; I < nx; I += B) {
        const c = far(X(I + 1.5), Y(J + 1.5), Z(K + 1.5)),
          out = Math.abs(c) > B * CELL * 1.1; // (nowhere near the skin: no need to ask at each)
        for (let k = K; k < Math.min(nz, K + B); k++)
          for (let j = J; j < Math.min(ny, J + B); j++)
            for (let i = I; i < Math.min(nx, I + B); i++) D[at(i, j, k)] = out ? c : far(X(i), Y(j), Z(k));
      }
  const pos = [],
    ix = [],
    id = new Int32Array(nx * ny * nz).fill(-1);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let n = 0,
          x = 0,
          y = 0,
          z = 0;
        const cut = (a, b, i0, j0, k0, axis) => {
          if (a < 0 === b < 0) return;
          const t = a / (a - b);
          x += i0 + (axis === 0 ? t : 0);
          y += j0 + (axis === 1 ? t : 0);
          z += k0 + (axis === 2 ? t : 0);
          n++;
        };
        for (let p = 0; p < 2; p++)
          for (let q = 0; q < 2; q++) {
            cut(D[at(i, j + p, k + q)], D[at(i + 1, j + p, k + q)], 0, p, q, 0);
            cut(D[at(i + p, j, k + q)], D[at(i + p, j + 1, k + q)], p, 0, q, 1);
            cut(D[at(i + p, j + q, k)], D[at(i + p, j + q, k + 1)], p, q, 0, 2);
          }
        if (!n) continue;
        id[at(i, j, k)] = pos.length / 3;
        pos.push(X(i + x / n), Y(j + y / n), Z(k + z / n));
      }
  const quad = (a, b, c, d, turn) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (turn) ix.push(a, c, b, a, d, c);
    else ix.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const d = D[at(i, j, k)] < 0;
        if (d !== D[at(i + 1, j, k)] < 0)
          quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !d);
        if (d !== D[at(i, j + 1, k)] < 0)
          quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !d);
        if (d !== D[at(i, j, k + 1)] < 0)
          quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !d);
      }
  const nor = new Float32Array(pos.length),
    e = CELL * 0.23;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i],
      y = pos[i + 1],
      z = pos[i + 2],
      gx = far(x + e, y, z) - far(x - e, y, z),
      gy = far(x, y + e, z) - far(x, y - e, z),
      gz = far(x, y, z + e) - far(x, y, z - e),
      l = Math.hypot(gx, gy, gz) || 1,
      d = far(x, y, z) / l;
    nor.set([gx / l, gy / l, gz / l], i);
    pos[i] = x - gx * d;
    pos[i + 1] = y - gy * d;
    pos[i + 2] = z - gz * d;
  }
  return { pos, nor, ix };
};
// ...with a tone for each point of it: `tone(x, y, z, nx, ny, nz)`, a colour
const painted = ({ pos, nor, ix }, tone) => {
  const col = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    const c = tone(pos[i], pos[i + 1], pos[i + 2], nor[i], nor[i + 1], nor[i + 2]);
    col.set([c.r, c.g, c.b], i);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setIndex(ix);
  return g;
};

const rgb = (r, g, b) => new T.Color().setRGB(r / 255, g / 255, b / 255, T.SRGBColorSpace);
const SKIN = rgb(158, 116, 90), // (his face's own)
  RED = rgb(170, 98, 72),
  DEEP = rgb(74, 40, 30),
  SPOT = rgb(112, 72, 50),
  NAIL = rgb(186, 158, 122),
  IRON = rgb(112, 103, 88),
  HIDE = rgb(66, 54, 46),
  DUST = rgb(168, 138, 96);

// `palm`: bones; `fingers`: four lines of joints [x, y, z, thick]; `thumb`: one; `cords`: thin ones under the skin of its back;
// `back(i)`: which way the nail of finger i looks (4: the thumb's).
const boneHand = ({ palm, fingers, thumb, cords }) => {
  const chain = (P) => P.slice(1).map((p, i) => bone(P[i], p)),
    pb = palm.map(([a, b]) => bone(a, b)),
    fb = fingers.map(chain),
    tb = chain(thumb),
    cb = cords.map(([a, b]) => bone(a, b)),
    knuckles = fingers.flatMap((f) => f.slice(0, 3));
  const far = (x, y, z) => {
    let p = 1,
      near = 1,
      f = 1,
      t = 1;
    for (const b of pb) p = join(p, from(b, x, y, z), 0.011);
    for (const b of cb) p = join(p, from(b, x, y, z), 0.0035);
    for (const c of fb) {
      near = join(near, from(c[0], x, y, z), 0.0052);
      let e = 1;
      for (let i = 1; i < c.length; i++) e = Math.min(e, from(c[i], x, y, z));
      f = join(f, e, 0.0052); // (a soft crease between two of them: a sharp one came out as a row of teeth)
    }
    for (const b of tb) t = join(t, from(b, x, y, z), 0.004);
    p = join(p, near, 0.008); // (a finger grows out of the palm at its root, and only lies against it further on)
    return join(join(p, f, 0.0022), t, 0.003);
  };
  // how much of the light gets to a place on it: how soon the way straight out of it comes near something else
  const open = (x, y, z, nx, ny, nz) => {
    let k = 0;
    for (const [h, w] of [
      [0.003, 0.4],
      [0.008, 0.35],
      [0.016, 0.25],
    ])
      k += w * clamp(far(x + nx * h, y + ny * h, z + nz * h) / h, 0, 1);
    return k;
  };
  // and how near it is to a knuckle
  const red = (x, y, z) => {
    let k = 0;
    for (const j of knuckles)
      k = Math.max(k, Math.exp(-(((x - j[0]) ** 2 + (y - j[1]) ** 2 + (z - j[2]) ** 2) / (j[3] * 1.25) ** 2)));
    return k;
  };
  return { far, open, red };
};
const handG = (o) => {
  const { fingers, thumb, back, lo, hi } = o,
    { far, open, red } = boneHand(o),
    c = new T.Color();
  const tone = (x, y, z, nx, ny, nz) => {
    const mot = Math.sin(x * 170 + 2 * Math.sin(z * 120)) * Math.sin(y * 150 + z * 80 + 1.7 * Math.sin(x * 140));
    return c
      .copy(SKIN)
      .lerp(RED, 0.6 * red(x, y, z))
      .lerp(SPOT, 0.3 * sm(0.1, 0.9, mot))
      .lerp(DEEP, 0.85 * sm(0.12, 0.85, 1 - open(x, y, z, nx, ny, nz)));
  };
  // the nails, long and dull, laid into the last joint of each
  const nails = [...fingers, thumb].map((f, i) => {
    const a = new T.Vector3(...f[f.length - 2]),
      b = new T.Vector3(...f[f.length - 1]),
      r = f[f.length - 1][3],
      along = b.clone().sub(a).normalize(),
      up = new T.Vector3(...back(i));
    up.addScaledVector(along, -up.dot(along)).normalize();
    const m = new T.SphereGeometry(1, 10, 6),
      w = r * 0.72;
    m.deleteAttribute('uv');
    m.scale(w, r * 0.3, w * 1.45);
    m.applyMatrix4(new T.Matrix4().makeBasis(new T.Vector3().crossVectors(up, along), up, along));
    b.addScaledVector(up, r * 0.8).addScaledVector(along, r * 0.15);
    m.translate(b.x, b.y, b.z);
    const k = new Float32Array(m.attributes.position.count * 3);
    for (let j = 0; j < k.length; j += 3) k.set([NAIL.r, NAIL.g, NAIL.b], j);
    m.setAttribute('color', new T.BufferAttribute(k, 3));
    return m;
  });
  const skin = (cell) => painted(skinOf(far, lo, hi, cell), tone);
  return rougher(mergeGeometries([skin(FINE), ...nails]), skin(FINE * 2));
};

export const ACROSS = [0.0345, 0.0125, -0.0095, -0.03]; // the four fingers across the hand, the first by the thumb
export const wristOf = (x) => [
  [
    [x, 0.012, 0.009, 0.0185],
    [x, -0.004, 0.011, 0.0165],
  ],
  [
    [x, 0.012, -0.009, 0.0185],
    [x, -0.004, -0.011, 0.0165],
  ],
]; // (short, and round at the end: longer, a bent wrist came out through the binding on his forearm)

// Shut round a grip that runs along z, 5 cm below the wrist (rig.js: the weapon's joint).
const FIST = () => {
  const GY = -0.05,
    // a place round the grip: how far round (0 the palm's side of it, a quarter turn to straight above), and how far out
    round = (deg, r, z, thick) => [Math.cos((deg * PI) / 180) * r, GY + Math.sin((deg * PI) / 180) * r, z, thick],
    thick = [0.0108, 0.0114, 0.0107, 0.0094],
    knuckle = ACROSS.map((z, i) => round(174, 0.0385, z, thick[i] * 1.12)),
    fingers = ACROSS.map((z, i) => [
      knuckle[i],
      round(248, 0.036, z - 0.001, thick[i] * 1.02),
      round(312, 0.0335, z - 0.003, thick[i] * 0.94),
      round(358, 0.0315, z - 0.004, thick[i] * 0.84),
    ]);
  return {
    palm: [
      ...wristOf(0),
      ...knuckle.map((k) => [
        [-0.006, -0.004, k[2] * 0.55, 0.0135],
        [k[0] + 0.002, k[1] + 0.002, k[2], 0.0112],
      ]),
      [
        [0.006, -0.008, 0.014, 0.0155],
        [0.018, -0.02, 0.036, 0.0128],
      ], // the root of the thumb
      [
        [-0.02, -0.024, 0.033, 0.0095],
        [0.018, -0.02, 0.041, 0.0095],
      ], // the web between it and the first finger, over the top of the grip
      [
        [0.004, -0.006, -0.014, 0.0145],
        [0.017, -0.023, -0.024, 0.0105],
      ], // the heel of the hand
    ],
    fingers,
    thumb: [
      [0.018, -0.02, 0.036, 0.0125],
      [0.0335, -0.0325, 0.05, 0.0113],
      [0.0455, -0.054, 0.0475, 0.0104],
      [0.0445, -0.0765, 0.034, 0.0088],
    ],
    cords: knuckle.map((k) => [
      [-0.019, -0.008, k[2] * 0.5, 0.0026],
      [k[0] - 0.0085, k[1] + 0.007, k[2], 0.0032],
    ]),
    back: (i) => (i < 4 ? [1, 0.1, 0] : [1, 0.25, 0.35]),
    lo: [-0.062, -0.106, -0.055],
    hi: [0.072, 0.042, 0.07],
  };
};
export const fistG = () => handG(FIST());

// Loose, half open, the palm to -x (his left).
const OPEN = () => {
  const q = -1,
    root = [-0.086, -0.09, -0.085, -0.075],
    long = [
      [0.045, 0.028, 0.02],
      [0.049, 0.032, 0.021],
      [0.045, 0.03, 0.021],
      [0.036, 0.022, 0.018],
    ],
    bend = [
      [16, 24, 14],
      [21, 30, 17],
      [27, 34, 19],
      [32, 36, 22],
    ],
    fan = [0.1, 0.015, -0.075, -0.17],
    thick = [0.0106, 0.0112, 0.0105, 0.0092],
    fingers = ACROSS.map((z, i) => {
      let a = 0,
        x = 0.003,
        y = root[i],
        w = z;
      const F = [[x, y, w, thick[i] * 1.1]];
      long[i].forEach((l, k) => {
        a += (bend[i][k] * PI) / 180;
        x += q * Math.sin(a) * l;
        y -= Math.cos(a) * Math.cos(fan[i]) * l;
        w += Math.sin(fan[i]) * l;
        F.push([x, y, w, thick[i] * [1, 0.92, 0.8][k]]);
      });
      return F;
    });
  return {
    palm: [
      ...wristOf(0),
      ...fingers.map((f) => [
        [0.002, -0.004, f[0][2] * 0.55, 0.0135],
        [f[0][0], f[0][1] + 0.002, f[0][2], 0.0112],
      ]),
      [
        [-0.007, -0.012, 0.016, 0.0145],
        [-0.014, -0.046, 0.034, 0.0125],
      ],
      [
        [-0.007, -0.012, -0.014, 0.0135],
        [-0.008, -0.05, -0.024, 0.0115],
      ],
    ],
    fingers,
    thumb: [
      [-0.012, -0.034, 0.032, 0.0125],
      [-0.022, -0.056, 0.05, 0.0112],
      [-0.029, -0.083, 0.06, 0.01],
      [-0.033, -0.107, 0.0625, 0.0084],
    ],
    cords: fingers.map((f) => [
      [0.014, -0.012, f[0][2] * 0.5, 0.0024],
      [f[0][0] + 0.0098, f[0][1] + 0.006, f[0][2], 0.003],
    ]),
    back: (i) => (i < 4 ? [1, -0.5 - 0.1 * i, 0] : [0.35, 0, 1]),
    lo: [-0.095, -0.19, -0.065],
    hi: [0.034, 0.042, 0.085],
  };
};
export const openG = () => handG(OPEN());

// A soft boot, its foot and the foot of its leg, from the ankle's joint: leather drawn over the same kind of bones, on a flat sole.
export const bootG = () => {
  const B = [
      [
        [0, 0.21, -0.012, 0.051],
        [0, 0.03, -0.006, 0.043],
      ],
      [
        [0, 0.0, -0.012, 0.043],
        [0, -0.026, -0.03, 0.0425],
      ],
      [
        [0, -0.002, 0.012, 0.042],
        [0.002, -0.034, 0.1, 0.033],
      ],
      [
        [-0.012, -0.034, 0.09, 0.034],
        [-0.004, -0.046, 0.168, 0.027],
      ],
      [
        [0.014, -0.034, 0.09, 0.034],
        [0.016, -0.046, 0.152, 0.027],
      ],
    ].map(([a, b]) => bone(a, b)),
    foot = (x, y, z) => {
      let d = 1;
      for (const b of B) d = join(d, from(b, x, y, z), 0.026);
      return d;
    },
    SOLE = -0.069,
    far = (x, y, z) => {
      const up = Math.max(foot(x, y, z), SOLE + 0.004 - y),
        // the sole: the shape of it on the ground, a little wider than it all round
        sole = Math.max(foot(x, -0.044, z) - 0.0045, Math.abs(y - SOLE - 0.0065) - 0.0065);
      return Math.min(up, y < -0.04 ? sole : 1);
    },
    c = new T.Color(),
    boot = (cell) =>
      painted(skinOf(far, [-0.07, -0.08, -0.095], [0.07, 0.2, 0.215], cell), (x, y, z) =>
        c
          .copy(y < SOLE + 0.0145 ? IRON : HIDE)
          .multiplyScalar(0.92 + 0.16 * Math.sin(z * 70 + 2 * Math.sin(y * 60)) * Math.sin(x * 60 + y * 45))
          .lerp(DUST, 0.42 * sm(-0.01, -0.06, y)),
      );
  return rougher(boot(0.0105), boot(0.021));
};

// ==== and what the right hand holds. Both in the weapon's own space (rig.js): the grip along z through the middle of the fist, the
// blade ahead of it, its edges up and down (y).
// A thing turned round z from rings [z, half its width across (x), half its height (y), y of its middle, shade], `n` round.
const rings = (R, n, tone, twist) => {
  const pos = [],
    col = [];
  R.forEach(([z, rx, ry, y = 0, k = 1]) => {
    for (let j = 0; j <= n; j++) {
      const a = (j / n) * PI * 2,
        t = twist ? twist(z, j / n) : 0;
      pos.push(Math.cos(a) * (rx + t), y + Math.sin(a) * (ry + t), z);
      const c = k * (twist ? 0.5 + 0.5 * sm(-0.0006, 0.0013, t) : 1);
      col.push(tone.r * c, tone.g * c, tone.b * c);
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  net(g, R.length - 1, n);
  g.computeVertexNormals();
  return g;
};
export const hiltG = () => {
  // the grip, bound in a strip of hide that goes round and round it
  const grip = Array.from({ length: 74 }, (_, i) => {
    const z = -0.126 + (0.228 * i) / 73,
      r = 0.0172 + 0.0022 * Math.cos((z + 0.02) * 24);
    return [z, r * 0.9, r * 1.06];
  });
  const G = rings(grip, 14, HIDE, (z, u) => {
    const t = z / 0.0165 + u,
      k = t - Math.floor(t);
    return 0.0017 * sm(0, 0.3, k) * (1 - sm(0.82, 1, k)) - 0.0004;
  });
  // a pommel, waisted and flat behind
  const pommel = rings(
    [
      [-0.171, 0.0001, 0.0001, 0, 0.8],
      [-0.171, 0.014, 0.017, 0, 0.8],
      [-0.168, 0.021, 0.026, 0, 1.15],
      [-0.158, 0.026, 0.032, 0, 1],
      [-0.147, 0.0245, 0.029, 0, 0.92],
      [-0.136, 0.017, 0.0195, 0, 0.75],
      [-0.13, 0.0165, 0.0185, 0, 0.6],
      [-0.128, 0.0205, 0.0225, 0, 1.05],
      [-0.121, 0.0205, 0.0225, 0, 0.95],
      [-0.119, 0.014, 0.015, 0, 0.5],
    ],
    18,
    IRON,
  );
  // the guard: a bar across it, thick in the middle, drawn out thin, turned a little toward the blade, a knob at each end
  const thick = spline([
      [0, 0.0185],
      [0.14, 0.0165],
      [0.3, 0.0115],
      [0.78, 0.0078],
      [0.88, 0.0092],
      [0.94, 0.0118],
      [0.985, 0.0095],
      [1, 0.0005],
    ]),
    bar = rings(
      Array.from({ length: 41 }, (_, i) => {
        const y = i / 20 - 1,
          t = Math.abs(y),
          r = thick(t);
        return [y * 0.138, r * 0.95, r * 1.12, 0, lerp(0.8, 1.12, sm(0.05, 0.5, t))];
      }),
      12,
      IRON,
    ),
    p = bar.attributes.position,
    m = bar.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const y = p.getZ(i);
    p.setXYZ(i, p.getX(i), y, 0.112 - p.getY(i) + 0.02 * (y / 0.138) ** 2);
    m.setXYZ(i, m.getX(i), m.getZ(i), -m.getY(i));
  }
  return joined([G, pommel, bar]);
};
// A blade of glass in one piece, `len` to where its point begins: unlit, like all of them, so its shape is in the tone of its faces.
// Two edges, bright; a groove down each side of it from the guard, dark, that runs out before the point.
export const glassBladeG = (len) => {
  const N = 26,
    tip = 0.12,
    Z = (i) => (i < N ? (len * i) / (N - 1) : len + tip),
    pos = [],
    col = [];
  const at = (i) => {
    const z = Z(i),
      k = i < N ? 1 : 0,
      w = 0.033 * lerp(1, 0.7, z / len) * k,
      t = 0.013 * lerp(1, 0.75, z / len) * k,
      g = Math.min(w * 0.42, 0.0112 * (1 - sm(0.42, 0.84, z / len))) * k;
    return {
      z: 0.13 + z,
      edge: [0, w],
      lip: [t * (1 - g / Math.max(w, 1e-6)), g], // (where the groove begins, on the flat of it)
      floor: [t * (1 - g / Math.max(w, 1e-6)) - 0.22 * g, 0],
    };
  };
  const face = (a, b, c, d, k0, k1, kb0, kb1, sx, sy) => {
    // one strip of it between two stations: a, b the near end of its outer and inner line, c, d the far end
    const V = [
        [a, k0],
        [b, k1],
        [d, kb1],
        [a, k0],
        [d, kb1],
        [c, kb0],
      ],
      Q = sx * sy > 0 ? V : [V[0], V[2], V[1], V[3], V[5], V[4]];
    for (const [q, k] of Q) {
      pos.push(q[0] * sx, q[1] * sy, q[2]);
      col.push(k * lerp(1, 0.9, k), k, k * lerp(1.06, 1, k));
    }
  };
  for (let i = 0; i < N; i++) {
    const p = at(i),
      q = at(i + 1),
      P = (s, k) => [...s[k], s.z];
    for (const sx of [1, -1])
      for (const sy of [1, -1]) {
        const v = (j) => 1 + 0.09 * Math.sin(j * 2.3 + sx + 2 * sy) * Math.sin(j * 0.9 + sy), // (not the same all the way along)
          deep = (j) => 1 - sm(0.42, 0.84, Math.min(1, j / (N - 1))),
          flat = sy > 0 ? 0.92 : 0.7;
        face(P(p, 'edge'), P(p, 'lip'), P(q, 'edge'), P(q, 'lip'), 1.35, flat * v(i), 1.35, flat * v(i + 1), sx, sy);
        face(
          P(p, 'lip'),
          P(p, 'floor'),
          P(q, 'lip'),
          P(q, 'floor'),
          lerp(flat, 0.4, deep(i)),
          lerp(flat, 0.16, deep(i)),
          lerp(flat, 0.4, deep(i + 1)),
          lerp(flat, 0.16, deep(i + 1)),
          sx,
          sy,
        );
      }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(new Float32Array(pos.length), 3));
  return g;
};

// ==== everybody's (23 Dec 2026): the same bones with the same skin drawn over them, made as the rest of a figure is (join.js), with a middling
// self for play and a rough one from far off. `solid`: the skin round `far`, by cubes of each of three sizes; `tone(x, y, z, nx, ny, nz)`: what
// a point of it has (shapeOf, head.js; `rough`: from far off); `extra`: points and triangles only the close one has. The rough one is `SWELL`
// metres thicker: a finger thinner than its cubes came to pieces.
const SWELL = 0.0042;
export const solid = (key, cells, far, lo, hi, tone, extra) =>
  keep(key, () => {
    const P = [],
      nets = cells.map((cell, k) => {
        const { pos, nor, ix } = skinOf(
            k < 2 ? far : (x, y, z) => far(x, y, z) - SWELL,
            k < 2 ? lo : lo.map((x) => x - SWELL),
            k < 2 ? hi : hi.map((x) => x + SWELL),
            cell,
          ),
          n = P.length;
        for (let i = 0; i < pos.length; i += 3) {
          const p = [pos[i], pos[i + 1], pos[i + 2]],
            q = [nor[i], nor[i + 1], nor[i + 2]];
          P.push({ at: p, n: q, ...tone(...p, ...q, k > 1) });
        }
        return ix.map((i) => i + n);
      });
    if (extra) {
      const n = P.length;
      P.push(...extra.P);
      for (const i of extra.ix) nets[0].push(i + n);
    }
    return shapeOf(P, nets[0], { mid: nets[1], far: nets[2] });
  });
// the nails of a hand, as a few more points of it (their colour is its third)
export const nailsOf = ({ fingers, thumb, back }) => {
  const P = [],
    ix = [];
  [...fingers, thumb].forEach((f, i) => {
    const a = new T.Vector3(...f[f.length - 2]),
      b = new T.Vector3(...f[f.length - 1]),
      r = f[f.length - 1][3],
      along = b.clone().sub(a).normalize(),
      up = new T.Vector3(...back(i));
    up.addScaledVector(along, -up.dot(along)).normalize();
    const side = new T.Vector3().crossVectors(up, along),
      m = new T.Matrix4().makeBasis(side, up, along),
      g = new T.SphereGeometry(1, 8, 5)
        .applyMatrix4(new T.Matrix4().makeScale(r * 0.7, r * 0.3, r * 1.02))
        .applyMatrix4(m),
      n = P.length;
    b.addScaledVector(up, r * 0.8).addScaledVector(along, r * 0.12);
    for (let j = 0; j < g.attributes.position.count; j++) {
      const p = new T.Vector3().fromBufferAttribute(g.attributes.position, j),
        q = new T.Vector3().fromBufferAttribute(g.attributes.normal, j);
      P.push({ at: p.add(b).toArray(), n: q.toArray(), a: 2, c: 1 });
    }
    for (const j of g.index.array) ix.push(j + n);
  });
  return { P, ix };
};
const CELLS = [0.0062, 0.0115, 0.0215];
// A bare hand. `shut`: round a grip (the right one's), or loose (the left one's); the other of the two is it turned over. Its colours: the
// skin, the skin where no light gets to, the nails.
export const bareHandG = (shut) => {
  const o = shut ? FIST() : OPEN();
  return keep('bare hand' + !!shut, () => {
    const { far, open, red } = boneHand(o);
    return solid(
      'bare hand solid' + !!shut,
      CELLS,
      far,
      o.lo,
      o.hi,
      (x, y, z, a, b, c) => {
        const dark = 1 - open(x, y, z, a, b, c);
        return {
          a: 0,
          b: 1,
          // (at the wrist it is lit as his forearm is, which goes into it)
          k: clamp(0.9 * sm(0.12, 0.85, dark) + 0.2 * red(x, y, z), 0, 1) * sm(0.012, -0.012, y),
          c: lerp(1, lerp(1.03, 0.86, sm(0.2, 0.9, dark)), sm(0.012, -0.012, y)),
        };
      },
      nailsOf(o),
    );
  });
};
// A gauntlet: the hand in a glove, and plates of steel laid on it: two over the back of the hand, and down the outside of each finger one to
// a joint. Its colours are the leather's and the steel's. From far off it is the glove alone, steel on the outside of it.
const add = (p, q, k = 1) => p.map((x, i) => x + q[i] * k),
  dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2],
  cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
  unit = (p) => {
    const l = Math.hypot(...p) || 1;
    return p.map((x) => x / l);
  },
  mixed = (p, q, k) => p.map((x, i) => lerp(x, q[i], k));
// The steel on a glove: a plate to every bone of every finger and to the thumb's last two (`fingers`, `thumb`: the joints of each; `geo` the plate, `k` the
// bone it is on), and the one over the back of the hand. `far`: how far out of the glove a place is; `back`: which way the back of each finger looks.
export const platesOf = (name, { fingers, thumb, back: backs, far }, shut) => {
  // Down a finger (`F`, its joints; `outs`, which way each bone's outside looks; `from`: the first bone that is plated; `back`: which way the
  // plate before it looks): a plate to a bone. At a joint a plate stands square to the bend, so that the next lies close over its end.
  const fingerOf = (key, F, outs, from, back) => {
    const D = F.slice(1).map((B, k) => unit(add(B, F[k], -1).slice(0, 3))),
      U = outs.map((o_, k) => unit(add(o_, D[k], -dot(o_, D[k])))),
      at_ = F.map((_, k) => unit(add(k ? U[k - 1] : back || U[0], U[Math.min(k, U.length - 1)])));
    return U.slice(from).map((_, m) => {
      const k = m + from,
        A = F[k],
        B = F[k + 1],
        last = k === U.length - 1,
        side = cross(D[k], U[k]),
        rows = [
          [-0.2, 0.0036, 0.45],
          [-0.13, 0.0058, 1.14],
          [0.14, 0.0054, 1],
          [last ? 0.95 : 0.86, 0.0048, 0.98],
          ...(last ? [[1.45, 0.001, 0.8]] : [[1.06, 0.0036, 0.7]]),
        ];
      return form(`${name} ${key} ${k}`, even(6, 2, 3), at(rows, [0, 1, 3, 4], [0, 3, 4]), (u, [s, off, c]) => {
        const t = (u * 2 - 1) * 1.72,
          e = clamp(s, 0, 1),
          up = unit(mixed(at_[k], last ? U[k] : at_[k + 1], e)),
          r = lerp(A[3], B[3], Math.min(1, s)) * (s > 1.1 ? 0.55 : 1) + off,
          p = mixed(A, B, s).slice(0, 3);
        return {
          at: add(add(p, side, Math.sin(t) * r), up, (Math.cos(t) * r) / Math.max(0.8, dot(up, U[k]))),
          uv: [t * 0.05 + A[2] * 3, s * 0.1],
          a: 1,
          b: 1,
          c: c * lerp(1, 0.72, sm(0.9, 1.7, Math.abs(t))),
        };
      });
    });
  };
  // (away from the grip, or from the palm)
  const outOf = (A, B) => (shut ? [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 + 0.05, 0] : [1, 0, 0]),
    hand = shut ? unit([-0.06, 0.038, 0]) : [1, 0, 0],
    numbered = (list, first) => list.map((geo, i) => ({ geo, k: i + first })),
    plates = fingers.map((f, i) =>
      numbered(
        fingerOf(
          'finger ' + i,
          f,
          f.slice(1).map((B, k) => outOf(f[k], B)),
          0,
          hand,
        ),
        0,
      ),
    );
  plates.push(numbered(fingerOf('thumb', thumb, [backs(4), backs(4), backs(4)], 1), 1));
  // the back of the hand: dropped onto the glove from outside it, from his wrist to his knuckles
  const W = [0, 0.014, 0],
    K = shut ? [-0.038, -0.046, 0] : [0.003, -0.0885, 0],
    out = unit([-(K[1] - W[1]), K[0] - W[0], 0]).map((x) => (shut ? -x : x)),
    way = out[0] * (shut ? -1 : 1) > 0 ? 1 : -1,
    off = out.map((x) => x * way),
    ROWS = [
      [-0.04, 0.004, 1],
      [0.2, 0.0046, 1],
      [0.43, 0.0042, 0.66],
      [0.44, 0.0046, 0.4],
      [0.46, 0.0068, 1.15],
      [0.68, 0.0062, 1],
      [0.9, 0.0064, 1.04],
      [1.0, 0.0074, 1.14],
      [1.03, 0.003, 0.4],
    ];
  const over = form(
    `${name} back`,
    even(12, 2, 4),
    at(
      ROWS.map((_, j) => j),
      [0, 1, 3, 4, 6, 7, 8],
      [0, 4, 7],
    ),
    (u, j) => {
      const [s, h, c] = ROWS[j],
        e = shut ? 1 - u * 2 : u * 2 - 1,
        z = 0.001 + e * 0.0475 * lerp(0.74, 1, sm(0, 0.8, s)),
        from_ = add([lerp(W[0], K[0], s), lerp(W[1], K[1], s), z], off, 0.05);
      let d = 0;
      for (let i = 0; i < 24 && d < 0.062; i++) {
        const l = far(...add(from_, off, -d)) - h;
        if (l < 0.0002) break;
        d += l * 0.9;
      }
      return {
        at: add(from_, off, -Math.min(d, 0.062)),
        uv: [z * 3.2, s * 0.3],
        a: 1,
        b: 1,
        c: c * lerp(1, 0.75, sm(0.7, 1, Math.abs(e))),
      };
    },
  );
  return { fingers: plates, hand: over };
};
export const gauntletG = (shut) =>
  several('gauntlet' + !!shut, () => {
    const o = shut ? FIST() : OPEN(),
      { far, open } = boneHand(o),
      glove = solid(
        'glove' + !!shut,
        CELLS,
        (x, y, z) => far(x, y, z) - 0.0016,
        o.lo.map((x) => x - 0.006),
        [o.hi[0] + 0.006, o.hi[1], o.hi[2] + 0.006],
        (x, y, z, a, b, c, rough) => {
          // (away from the grip, or from the palm)
          const out = shut ? (a * x + b * (y + 0.05)) / (Math.hypot(x, y + 0.05) || 1) : a,
            steel = rough ? sm(-0.05, 0.3, out) * sm(0.01, -0.012, y) : 0;
          return {
            a: 0,
            b: 1,
            k: steel,
            uv: [z * 5, y * 5],
            c: lerp(lerp(1.05, 0.4, sm(0.1, 0.9, 1 - open(x, y, z, a, b, c))), 0.96, steel),
          };
        },
      );
    const steel = platesOf(`gauntlet ${!!shut}`, { ...o, far }, shut),
      plates = [...steel.fingers.flat().map((p) => p.geo), steel.hand];
    return [glove, ...plates.map((g) => fine(g, { mid: true }))];
  });
