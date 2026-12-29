import * as T from 'three';
import { PI, clamp, lerp } from '../core/util.js';
import { keep, shapeOf } from './head.js';
import { sm, spline } from './wraps.js';

// What a body is made with (Dec 2026, the graphics audit: the faces had been made again, and under them were the old bodies, balls and
// tubes). Everything anybody wears is now a sheet laid on the shape of a man, and bends with him: the cloth in cloth.js, the armour in
// plate.js, the hands and boots in hands.js, and what they carry in gear.js. Here is what those share: the sheet itself, the shape of the
// trunk under it all, and the joints between the joints.
export const TURN = PI * 2;

// ==== a sheet
// The lines of a net one way: `at`, where each lies (0 to 1), and which of them its lighter selves keep (`near`, in play; `far`, from a
// long way off, and for the shadow): one in so many, or a list of them. Or `rough`, where the lines of the last lie, if it is to have
// points of its own: a shape with fine work along its edges shows only the shade in the grooves of it if some of those points are taken.
// While they are worked out `OFF.far` is true, and whatever is too small to be seen from there is to be left out.
export const OFF = { far: false };
const every = (n, by) =>
  Array.isArray(by) ? by : Array.from({ length: Math.ceil(n / by) }, (_, i) => i * by).concat(n);
const fewer = (near) => (Array.isArray(near) ? near : near * 2);
// `n` steps from `a` to `b`
export const parts = (n, a = 0, b = 1) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
export const even = (n, near = 2, far = fewer(near), rough) => ({
  at: parts(n),
  near: every(n, near),
  far: every(n, far),
  rough: typeof rough === 'number' ? parts(rough) : rough, // (in so many, or where they are)
});
// (round something square with its corners rounded, from a long way off: by its four corners)
export const SQUARE = [0.125, 0.375, 0.625, 0.875, 1.125];
// ...at places given by hand
export const at = (list, near = 2, far = fewer(near), rough) => ({
  at: list,
  near: every(list.length - 1, near),
  far: every(list.length - 1, far),
  rough,
});
// ...or across a plate `len` metres wide, close together at an edge that is rolled (`from`, `to`: which of the two are), with `n` squares
// between. From a long way off it is in `rough` pieces, and at the edges `trim` names ('from', 'to', 'both') there are two lines more, so
// that the band of another colour along it does not run.
const LIP = [0, 0.0022, 0.005, 0.0082, 0.0125];
export const EDGE = 0.0098; // (so far in from it, a plate is trimmed)
export const edged = (len, n, { from = true, to = true, near = 2, far = n, rough, trim } = {}) => {
  const a = from ? LIP.map((x) => x / len) : [0],
    b = to ? LIP.map((x) => 1 - x / len).reverse() : [1],
    lo = a[a.length - 1],
    hi = b[0],
    list = [...a, ...Array.from({ length: n - 1 }, (_, i) => lerp(lo, hi, (i + 1) / n)), ...b],
    N = list.length - 1,
    // (a lighter self keeps the edge, the top of its roll and the foot of it)
    ends = (from ? [0, 2] : [0]).concat(to ? [N - 2, N] : [N]),
    inner = every(n, near).map((i) => i + a.length - 1),
    keepers = (l) => [...new Set(l)].sort((x, y) => x - y);
  return {
    at: list,
    near: keepers([...ends, ...inner]),
    far: keepers([0, N, ...every(n, far).map((i) => i + a.length - 1)]),
    rough: rough && [
      ...(trim === 'from' || trim === 'both' ? [0, (EDGE - 0.0004) / len, (EDGE + 0.0004) / len] : [0]),
      ...parts(rough).slice(1, -1),
      ...(trim === 'to' || trim === 'both' ? [1 - (EDGE + 0.0004) / len, 1 - (EDGE - 0.0004) / len, 1] : [1]),
    ],
  };
};
// `f(u, v, i, j)`: a point of it (shapeOf, head.js): `u` goes round toward his left and `v` up, and then it faces outward (`down`: `v` goes
// down). Where its two ends meet they are lit as one.
export const form = (key, U, V, f, { down, wound } = {}) =>
  keep('form ' + key, () => {
    const A = U.at.length,
      B = V.at.length,
      P = [],
      // (`from`: the first of the points it is a net of, which are in rows of `n`)
      net = (I, J, from = 0, n = B) => {
        const ix = [];
        for (let i = 1; i < I.length; i++)
          for (let j = 1; j < J.length; j++) {
            const a = from + I[i - 1] * n + J[j - 1],
              b = from + I[i] * n + J[j - 1],
              c = from + I[i] * n + J[j],
              d = from + I[i - 1] * n + J[j];
            // (cut the shorter way across)
            const p = (k) => P[k].at,
              gap = (m, n) => Math.hypot(p(m)[0] - p(n)[0], p(m)[1] - p(n)[1], p(m)[2] - p(n)[2]),
              ways =
                gap(a, c) < gap(b, d)
                  ? [
                      [a, b, c],
                      [a, c, d],
                    ]
                  : [
                      [a, b, d],
                      [b, c, d],
                    ];
            for (const [x, y, z] of ways) {
              if (gap(x, y) < 1e-6 || gap(y, z) < 1e-6 || gap(x, z) < 1e-6) continue; // (drawn together to a point)
              if (down) ix.push(x, z, y);
              else ix.push(x, y, z);
            }
          }
        return ix;
      },
      whole = (n) => Array.from({ length: n }, (_, i) => i);
    for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) P.push(f(U.at[i], V.at[j], i, j));
    const own = U.rough || V.rough,
      I = U.rough || U.far.map((i) => U.at[i]),
      J = V.rough || V.far.map((j) => V.at[j]);
    if (own) {
      // (each is told the line it is nearest to, for those that go by the number of it)
      const by = (list, x) => list.reduce((b, y, i) => (Math.abs(y - x) < Math.abs(list[b] - x) ? i : b), 0);
      OFF.far = true;
      for (const u of I) for (const v of J) P.push(f(u, v, by(U.at, u), by(V.at, v)));
      OFF.far = false;
    }
    const g = shapeOf(P, net(whole(A), whole(B)), {
      mid: net(U.near, V.near),
      far: own ? net(whole(I.length), whole(J.length), A * B, J.length) : net(U.far, V.far),
    });
    if (own) seamless(g, I.length, J.length, A * B);
    return wound ? together(g) : seamless(g, A, B);
  });
// (`wound`: its lines climb as they go round, and end a turn higher than they began: all the points that lie in one place are lit as one)
const together = (g) => {
  const { position: p, normal: n } = g.attributes,
    at = {};
  for (let i = 0; i < p.count; i++)
    (at[[p.getX(i), p.getY(i), p.getZ(i)].map((x) => (x + 1).toFixed(4))] ||= []).push(i);
  for (const all of Object.values(at)) {
    const [x, y, z] = ['getX', 'getY', 'getZ'].map((get) => all.reduce((s, i) => s + n[get](i), 0)),
      l = Math.hypot(x, y, z) || 1;
    for (const i of all) n.setXYZ(i, x / l, y / l, z / l);
  }
  return g;
};
const seamless = (g, A, B, from = 0) => {
  const { position: p, normal: n } = g.attributes,
    meet = (i, k) => {
      if (Math.hypot(p.getX(i) - p.getX(k), p.getY(i) - p.getY(k), p.getZ(i) - p.getZ(k)) > 1e-5) return;
      const x = n.getX(i) + n.getX(k),
        y = n.getY(i) + n.getY(k),
        z = n.getZ(i) + n.getZ(k),
        l = Math.hypot(x, y, z) || 1;
      for (const m of [i, k]) n.setXYZ(m, x / l, y / l, z / l);
    };
  for (let j = 0; j < B; j++) meet(from + j, from + (A - 1) * B + j);
  for (let i = 0; i < A; i++) meet(from + i * B, from + i * B + B - 1);
  return g;
};
// Several shapes as one, each with its own lighter selves
export const several = (key, list) =>
  keep('forms ' + key, () => {
    const L = list(),
      g = new T.BufferGeometry(),
      n = L.reduce((s, l) => s + l.attributes.position.count, 0),
      add = (of) => {
        const out = [];
        let k = 0;
        for (const l of L) {
          for (const i of of(l) || []) out.push(i + k);
          k += l.attributes.position.count;
        }
        return out;
      };
    for (const [name, a] of Object.entries(L[0].attributes)) {
      const to = new a.array.constructor(n * a.itemSize);
      let k = 0;
      for (const l of L) {
        const b = l.attributes[name];
        if (b) to.set(b.array, k);
        k += l.attributes.position.count * a.itemSize;
      }
      g.setAttribute(name, new T.BufferAttribute(to, a.itemSize, a.normalized));
    }
    g.setIndex(add((l) => l.index.array));
    g.userData.mid = add((l) => l.userData.mid || l.index.array);
    g.userData.far = add((l) => l.userData.far || l.index.array);
    g.userData.fine = L.every((l) => l.userData.fine);
    return g;
  });
// A shape that is only there close to: a rivet, a stitch, a buckle's tongue (`mid`: in play too, and not from a long way off)
export const fine = (g, { mid } = {}) => {
  if (!mid) g.userData.mid = [];
  g.userData.far = [];
  g.userData.fine = true;
  return g;
};

// ==== the shape of a man
// how far out an oval is at angle `a` (0 the front, a quarter turn his left): half its width, how far it comes forward and goes back, and
// how square it is
export const oval = (a, w, f, b, n = 2.3) =>
  1 /
  Math.pow(
    Math.pow(Math.abs(Math.sin(a)) / w, n) + Math.pow(Math.abs(Math.cos(a)) / (Math.cos(a) > 0 ? f : b), n),
    1 / n,
  );
// places given as numbers, by the first of them, to a curve for each of the others
export const curves = (rows) => rows[0].slice(1).map((_, c) => spline(rows.map((r) => [r[0], r[c + 1]])));

// The trunk: metres from the hips' joint. By height: half its width, how far it comes forward, how far back. (The rig's joints are the
// spine's at 0.07, the chest's at 0.27 and the neck's at 0.67; a shoulder is at 0.562.)
export const SPINE = 0.07,
  CHEST = 0.27,
  NECK = 0.67;
const MAN = curves([
    [-0.2, 0.166, 0.1, 0.118],
    [-0.14, 0.174, 0.108, 0.13],
    [-0.08, 0.182, 0.117, 0.14],
    [-0.02, 0.179, 0.12, 0.136],
    [0.05, 0.167, 0.119, 0.118],
    [0.12, 0.157, 0.117, 0.105],
    [0.19, 0.156, 0.119, 0.104],
    [0.27, 0.164, 0.127, 0.114],
    [0.34, 0.175, 0.138, 0.127],
    [0.41, 0.183, 0.146, 0.136],
    [0.47, 0.186, 0.144, 0.139],
    [0.52, 0.184, 0.132, 0.137],
    [0.56, 0.175, 0.115, 0.129],
    [0.595, 0.155, 0.094, 0.114],
    [0.625, 0.121, 0.074, 0.097],
    [0.65, 0.087, 0.061, 0.085],
    [0.67, 0.067, 0.055, 0.078],
    [0.7, 0.062, 0.052, 0.076],
  ]),
  WOMAN = curves([
    [-0.2, 0.17, 0.1, 0.122],
    [-0.14, 0.18, 0.108, 0.135],
    [-0.08, 0.185, 0.114, 0.144],
    [-0.02, 0.177, 0.114, 0.137],
    [0.05, 0.156, 0.11, 0.113],
    [0.12, 0.139, 0.104, 0.097],
    [0.19, 0.136, 0.104, 0.095],
    [0.27, 0.143, 0.113, 0.103],
    [0.34, 0.151, 0.133, 0.113],
    [0.41, 0.156, 0.147, 0.12],
    [0.47, 0.158, 0.138, 0.123],
    [0.52, 0.157, 0.118, 0.122],
    [0.56, 0.15, 0.1, 0.115],
    [0.595, 0.133, 0.084, 0.103],
    [0.625, 0.105, 0.067, 0.088],
    [0.65, 0.075, 0.055, 0.077],
    [0.67, 0.057, 0.048, 0.07],
    [0.7, 0.052, 0.045, 0.068],
  ]);
// how far out he is at angle `a` and height `y`, with `h` of cloth on him
export const trunkR = (fem, a, y, h = 0) => {
  const [w, f, b] = fem ? WOMAN : MAN;
  return oval(a, w(y) + h, f(y) + h, b(y) + h);
};
export const onTrunk = (fem, a, y, h = 0) => {
  const r = trunkR(fem, a, y, h);
  return [Math.sin(a) * r, y, Math.cos(a) * r];
};
// How much of a place on it goes with his hips, his spine and his chest
export const bendsTrunk = (y) => {
  const s = sm(-0.02, 0.16, y),
    c = sm(0.17, 0.37, y);
  return [1 - s, s * (1 - c), s * c];
};

// ==== joints between the joints
// One that goes `k` of the way with another: the cop of an elbow, a knee's, the plate over a shoulder, the cloth round any of them. It
// follows by itself, whenever the figure's places are worked out.
class Between extends T.Object3D {
  constructor(of, k) {
    super();
    this.isBetween = true;
    this.of = of;
    this.k = k;
    this.position.copy(of.position);
    of.parent.add(this);
  }
  updateMatrix() {
    const r = this.of.rotation;
    this.rotation.set(r.x * this.k, r.y * this.k, r.z * this.k, r.order);
    super.updateMatrix();
  }
}
export const between = (of, k = 0.5) => new Between(of, k);
// The loose of a cloth: a joint at `on` that goes `by` metres toward the ground as `on` lies level, and nowhere as it stands: so a skirt lies
// on his back and hangs from his front as he stoops, and lies flat on him when he is down. `prone`: how far if it lies with its front down.
// `lap`: he sits on the ground with a knee drawn up, and it has slipped down off that leg into his lap: how far forward it still goes there.
class Loose extends T.Object3D {
  constructor(on, by, prone, lap) {
    super();
    this.isBetween = true;
    this.by = by;
    this.prone = prone;
    this.lap = lap;
    on.add(this);
  }
  updateMatrix() {
    const e = this.parent.matrixWorld.elements,
      k = -1 / (Math.hypot(e[4], e[5], e[6]) || 1),
      by = lerp(this.by, this.prone, 0.5 + 0.5 * e[9] * k);
    this.position.x = e[1] * k * by;
    this.position.z = e[9] * k * by;
    if (this.lap) {
      const hips = this.parent.parent,
        h = hips.matrixWorld.elements,
        up = h[5] / (Math.hypot(h[4], h[5], h[6]) || 1),
        a = -this.parent.rotation.x;
      this.rotation.x = (a - this.lap) * sm(1.3, 1.9, a) * sm(0.5, 0.2, hips.position.y) * sm(0.6, 0.9, up);
    }
    super.updateMatrix();
  }
}
export const loose = (on, by, { prone = by, lap = 0 } = {}) => new Loose(on, by, prone, lap);

// The front and the back of a long robe (owner, 29 Dec 2026, from an audit of how the clerk walks: his hem flew up behind him at every
// step). Cloth hangs between his legs and does not go with either: before him it is pushed out by whichever leg is foremost, and behind
// him by whichever is hindmost, thigh and shin each by itself. So each has two joints of its own, hung from his hips, that turn as those
// legs do; with his legs side by side (he stands, kneels, sits) they turn as both. Only of those who do not fight (`gowned`, dress.js): the
// Veiled run, and there both boots showed under it. `way`: 1 the front, -1 the back.
const THIGH = 0.42,
  SHIN = 0.38,
  more = (d, e) => 0.5 + (0.5 * d) / Math.hypot(d, e); // (how much of the first of two, by how far it is before the other: no jump as they pass)
class Panel extends T.Object3D {
  constructor(J, way) {
    super();
    this.isBetween = true;
    this.J = J;
    this.way = way;
    this.low = new T.Object3D();
    this.low.isBetween = true;
    this.position.set(0, J.thL.position.y, 0);
    this.low.position.set(0, J.knL.position.y, 0);
    this.add(this.low);
    J.hips.add(this);
  }
  updateMatrix() {
    const { thL, thR, knL, knR } = this.J,
      a = -thL.rotation.x, // (how far forward each thigh is, and each shin)
      b = -thR.rotation.x,
      sa = a - knL.rotation.x,
      sb = b - knR.rotation.x,
      // (there is room in it: it is not pushed all the way out by his knee. Behind him his boot needs all of that)
      room = (this.way > 0 ? 0.28 : 0.03) * (Math.hypot(a - b, 0.1) - 0.1),
      up = lerp(b, a, more(this.way * (a - b), 0.08)) - this.way * room,
      foot = THIGH * (Math.sin(a) - Math.sin(b)) + SHIN * (Math.sin(sa) - Math.sin(sb)),
      down = lerp(sb, sa, more(this.way * foot, 0.05));
    this.rotation.set(-up, (thL.rotation.y + thR.rotation.y) / 2, (thL.rotation.z + thR.rotation.z) / 2);
    this.low.rotation.x = up - down;
    super.updateMatrix();
  }
}
export const panel = (J, way) => new Panel(J, way);

// ==== small things about a surface
// a soft pleat, sharp where two meet: 1 on its back, 0 in the crease, one to every unit of x
export const pleat = (x) => Math.pow(Math.abs(Math.cos(PI * x)), 0.75);
// the road's dust, in patches: 0 to 1 by place
export const dust = (x, y, z) =>
  0.5 + 0.5 * Math.sin(x * 33 + 1.6 * Math.sin(z * 26 + 1)) * Math.sin(y * 29 + z * 11 + 1.8 * Math.sin(x * 21));
export const bell = (x, w) => Math.exp(-((x / w) ** 2));
export { PI, clamp, lerp, sm, spline, keep, shapeOf };
