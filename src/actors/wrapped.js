import { Color } from 'three';
import { capeletR, WEAVE } from './cloth.js';
import { at, bell, curves, even, form, lerp, loose, NECK, oval, PI, pleat, sm, TURN } from './form.js';
import { wrapTail } from './headwear.js';
import { ring } from './skull.js';

// A head wound in a desert cloth, with only the eyes showing (Dec 2026, the graphics audit): the raiders, and the Veiled. A roll of it
// round the brow, turned on itself up to the crown; a veil from under the eyes, over the nose and mouth and in round the neck; and the
// end of it down his back. The eyes in it are a face's like any other (head.js: only the part that shows is made). Metres from the
// neck's joint, on the head they are cut to (skull.js). Colours: the cloth, and the dust in it.

const SUN = new Color(0xb8966a);
// how far a point goes with his chest and not his head (`much`): what lies on his shoulders stays there as he turns
const rests = (y, from = 0.05, to = -0.03) => sm(from, to, y);

const [W, F, B, Y] = curves([
  // (the roll and the crown, from its lower edge to the top: half its width, how far it comes forward, and goes back, and how high)
  [0, 0.083, 0.106, 0.116, 0.1925],
  [0.04, 0.0945, 0.1175, 0.127, 0.1875],
  [0.12, 0.1065, 0.1295, 0.139, 0.192],
  [0.28, 0.114, 0.137, 0.147, 0.2135],
  [0.45, 0.111, 0.1325, 0.1445, 0.241],
  [0.6, 0.0955, 0.1135, 0.1265, 0.267],
  [0.75, 0.067, 0.079, 0.09, 0.289],
  [0.9, 0.032, 0.036, 0.042, 0.3025],
  [1, 0.001, 0.001, 0.001, 0.306],
]);
export const turbanG = () =>
  form('turban', even(60, 2, 4), even(20, 2, 5), (u, v) => {
    const a = (u - 0.5) * TURN,
      back = lerp(0.5 - 0.5 * Math.cos(a), 0.5, sm(0.7, 1, v)),
      // (which turn of the cloth this is: they climb as they go round, each laid a little across the last)
      way = v * 3.4 + u + 0.26 * Math.sin(a + 0.7) + 0.07 * Math.sin(a * 2 + 2),
      turn = Math.abs(Math.sin(PI * way)) ** 0.5,
      full = Math.sin(PI * Math.min(1, 0.06 + v * 1.12)) ** 0.7,
      crease = Math.sin(a * 6 + way * PI * 4 + 1.4 * Math.sin(a * 2)) + 0.5 * Math.sin(a * 13 - way * PI * 2),
      r = oval(a, W(v), F(v), B(v), 2.1) + full * (0.013 * (turn - 0.72) + 0.0016 * crease);
    return {
      at: [Math.sin(a) * r, Y(v) - 0.05 * back * (1 - 0.75 * v) + 0.004 * Math.sin(a + 0.5) * (1 - v), Math.cos(a) * r],
      uv: [u * 9, v * 2.6 + u],
      c: lerp(0.46, 1.06, turn) * lerp(1, 0.94 + 0.06 * crease, full) * lerp(0.4, 1, sm(0, 0.07, v)),
      b: 1,
      k: 0.22 * (1 - turn) + 0.1 * back,
    };
  });

// how far out the cloth is over his face, at angle `a` and height `y`: stretched from the tip of his nose to each cheek
const NOSE = curves([
    [-0.08, 0.082],
    [-0.03, 0.079],
    [0.0, 0.083],
    [0.02, 0.098],
    [0.04, 0.115],
    [0.06, 0.1225],
    [0.09, 0.1285],
    [0.115, 0.1345],
    [0.125, 0.1335],
    [0.14, 0.1255],
    [0.155, 0.1165],
    [0.175, 0.109],
  ])[0],
  CHEEK = 1.12;
const over = (a, y) => {
  const k = Math.abs(a),
    low = sm(0.075, 0.0, y),
    side = lerp(ring(k, Math.max(y, 0.075)) + 0.0055, 0.074, low);
  if (k > CHEEK) return side;
  const r1 = NOSE(y),
    r2 = lerp(ring(CHEEK, Math.max(y, 0.075)) + 0.0055, 0.074, low),
    chord = (r1 * r2 * Math.sin(CHEEK)) / (r1 * Math.sin(k) + r2 * Math.sin(CHEEK - k));
  // (rounded over the ridge of it, and clear of the bones of his cheeks)
  return (
    Math.max(side, lerp(chord, r1 * Math.cos(k) ** 0.6, 0.35 * bell(k, 0.35))) +
    0.0042 * bell(k - 0.8, 0.5) * bell(y - 0.146, 0.026)
  );
};
const TOP = (a) => 0.1465 + 0.034 * sm(0.3, 1.25, Math.abs(a)) - 0.004 * bell(Math.abs(a) - 0.55, 0.2);
export const veilG = () =>
  form(
    'veil',
    even(48, 2, 4),
    at(
      [-0.045, -0.02, 0.01, 0.035, 0.055, 0.075, 0.095, 0.115, 0.135, 0.155, 0.17, 0.1765, 0.178, 0.17].map((y) => y),
      [0, 2, 4, 6, 8, 10, 12, 13],
      [0, 3, 7, 12],
    ),
    (u, y0, i, j) => {
      const a = (u - 0.5) * TURN,
        top = TOP(a),
        // (its last rows: the edge of it, doubled over and turned in)
        y = j > 9 ? top + [-0.007, -0.0012, 0, -0.006][j - 10] : lerp(-0.045, top - 0.012, (y0 + 0.045) / 0.2),
        k = Math.abs(a),
        front = sm(1.7, 0.9, k),
        fold = pleat(y * 21 - k * 1.35 + 0.35 * Math.sin(a * 2 + 0.6) + 0.12 * Math.sin(a * 5)),
        deep = front * sm(0.165, 0.1, y) * sm(-0.03, 0.03, y),
        h = 0.0075 * deep * (fold - 0.6) + (j === 11 ? 0.0022 : j === 12 ? 0.0008 : j === 13 ? -0.007 : 0),
        r = over(a, y) + h + 0.004 * (1 - front);
      return {
        at: [Math.sin(a) * r, y, Math.cos(a) * r - 0.004 * sm(0.02, -0.03, y)],
        uv: [u * 8, y / WEAVE],
        c:
          lerp(1, fold ** 0.8, 0.5 * deep + 0.1) *
          [1, 1.12, 0.9, 0.4][Math.max(0, j - 10)] *
          lerp(0.6, 1, sm(-0.03, 0.03, y)),
        b: 1,
        k: 0.16 * (1 - fold),
        much: rests(y),
      };
    },
  );
// The Veiled: another over that one, long, from under the eyes to the middle of his chest
const CHEST = curves([
  // (how far forward it hangs; by height)
  [-0.42, 0.219],
  [-0.33, 0.216],
  [-0.24, 0.206],
  [-0.16, 0.19],
  [-0.1, 0.174],
  [-0.05, 0.157],
  [0, 0.145],
  [0.06, 0.1385],
  [0.115, 0.1405],
  [0.125, 0.1395],
  [0.14, 0.1315],
  [0.155, 0.1225],
])[0];
const longVeilG = () =>
  form(
    'long veil',
    even(28, 2, 4),
    at(
      [0, 0.012, 0.02, 0.05, 0.09, 0.14, 0.2, 0.27, 0.35, 0.43, 0.52, 0.61, 0.7, 0.79, 0.88, 0.955, 0.985, 1, 1.0001],
      [0, 1, 3, 5, 7, 9, 11, 13, 15, 17, 18],
      [1, 5, 9, 13, 17],
    ),
    (u, v0, i, j) => {
      const v = Math.min(1, v0),
        e = u * 2 - 1,
        k = Math.abs(e),
        s = sm(0, 0.75, v),
        A = lerp(1.3, 0.86, s),
        a = e * A,
        top = TOP(a) + 0.002,
        foot = -0.355 + 0.06 * k ** 1.6 + 0.01 * Math.sin(e * 5 + 1),
        y = lerp(top, foot, v),
        r1 = CHEST(y),
        r2 = lerp(over(A, Math.max(y, 0.06)) + 0.0075, 0.212, sm(0.06, -0.16, y)),
        chord = (r1 * r2 * Math.sin(A)) / (r1 * Math.sin(Math.abs(a)) + r2 * Math.sin(A - Math.abs(a)) || 1),
        round = lerp(r1, r2, k * k),
        sag = pleat(y * 19 - Math.abs(a) * 1.3 + 0.3 * Math.sin(a * 2 + 0.6)),
        hang = pleat(e * 2.7 + 0.3 * Math.sin(e * 4 + 1) + 0.16 * Math.sin(v * 7 + e * 3) + 0.4),
        fold = lerp(sag, hang, sm(0.12, 0.42, v)),
        deep = lerp(0.006, 0.02, sm(0.2, 1, v)) * sm(0, 0.12, v),
        // (over the other one, and over the mantle he has on his shoulders)
        under =
          y > 0.04
            ? over(a, y) + 0.0055 * sm(0, 0.05, v)
            : lerp(0, capeletR(a, y + NECK) + 0.008, sm(-0.02, -0.07, y)) + 0.6 * deep * fold,
        r =
          Math.max(lerp(chord, round, 0.55 * sm(0.02, 0.3, v)) + deep * (fold - 0.45), under) +
          (j === 1 ? 0.0024 : j === 0 || j === 18 ? -0.005 : 0);
      return {
        at: [Math.sin(a) * r, y, Math.cos(a) * r],
        uv: [(Math.sin(a) * r) / WEAVE, y / WEAVE],
        c: lerp(1, fold ** 0.8, 0.44) * (j === 0 || j === 18 ? 0.45 : j === 1 ? 1.1 : j === 16 ? 0.78 : 1),
        b: 1,
        k: 0.1 + 0.3 * sm(0.5, 1, v) * (1 - fold),
        much: rests(y, 0.09, -0.06),
      };
    },
    { down: true },
  );

// all of it, on a head (`face`: what headOf made), over whatever is round his neck
export function wrappedHead(k, face) {
  const { o, mk, cloth, J } = k,
    m = cloth(new Color(o.wrap || 0xcfc2a2).lerp(SUN, 0.05)), // (black cloth that has been in the sun)
    bones = [J.neck, J.chest],
    tail = [...bones, loose(J.neck, 0.065), loose(J.chest, o.veil ? 0.162 : 0.09)],
    all = face.all;
  mk(turbanG(), m, all);
  mk(veilG(), { ...m, bones }, all);
  if (o.veil) {
    const v = { ...cloth(o.veil), two: true, bones };
    mk(longVeilG(), v, all);
    mk(wrapTail(true), { ...v, bones: tail }, all);
  } else mk(wrapTail(), { ...m, two: true, bones: tail }, all);
}
