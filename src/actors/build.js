import { JN } from './rig.js';
import { clamp, lerp } from '../core/util.js';
import { sm } from './wraps.js';

// How somebody is built (23 Dec 2026, from stills the owner picked from: he had found the captain thin in some places and long in others,
// and his head too long). Everything people are made of is made to the measure of one man (form.js); here he is made broader, or not so
// long in the head, as his kind has it. Each point of him, and each joint, is moved once, as his pieces are joined (join.js): so whatever
// he wears goes with it, no clip or pose knows of it, and there is nothing more of him to draw.
//   sh     how much farther out each shoulder is (m)       legs    ...and each leg
//   chest, waist, hips     so many times as broad (and seven tenths of that deeper)
//   upper, fore, hand, thigh, calf      so many times as thick
//   foot   [broad, high, long]              neck  how much lower his head sits (m)
//   tall   how much longer his legs are (m), and his trunk shorter by as much      skull   so many times as large a head
// The bones of his arms stay as long as they were, and he as tall to the shoulder; and from shoulders set farther out his arms come in to
// the wrist again. So a blow and a grip land where they did, and two hands that meet (bound, clasped) still meet.
//   `tall` (24 Dec 2026): the usual man was made with his hip's joint at 47% of his height, where a real one has it at 52: legs nine
// centimetres short under a long box of a trunk, and beside a real face he read as a toy soldier. Every pose is still keyed on the short
// legs, and `stand` in rig.js puts his hips where the long ones have his feet, or his knee, on the ground (and setLoco, char.js, has him
// take as many steps fewer). His elbow and his hand hang where a real man's do, so his arms are left alone.
const BUILD = {
  // the line, and most men
  man: {
    tall: 0.07,
    sh: 0.021,
    chest: 1.08,
    waist: 1.048,
    hips: 1.048,
    upper: 1.145,
    fore: 1.155,
    hand: 1.06,
    thigh: 1.13,
    calf: 1.155,
    foot: [1.15, 1.06, 1.1],
    legs: 0.009,
    neck: -0.022,
  },
  // a knight of the realm: broad in the shoulder, and narrower under it
  elite: {
    tall: 0.07,
    sh: 0.033,
    chest: 1.12,
    waist: 1.048,
    hips: 1.06,
    upper: 1.19,
    fore: 1.19,
    hand: 1.084,
    thigh: 1.144,
    calf: 1.168,
    foot: [1.168, 1.06, 1.108],
    legs: 0.012,
    neck: -0.027,
  },
  // the Usurper (owner: the big ones may have more of it, "in moderation": at the fullest of the stills they looked blown up)
  great: {
    tall: 0.07,
    sh: 0.056,
    chest: 1.19,
    waist: 1.07,
    hips: 1.09,
    upper: 1.24,
    fore: 1.26,
    hand: 1.12,
    thigh: 1.17,
    calf: 1.195,
    foot: [1.2, 1.07, 1.13],
    legs: 0.016,
    neck: -0.033,
  },
  // ...and those who are big all the way down
  heavy: {
    tall: 0.07,
    sh: 0.048,
    chest: 1.18,
    waist: 1.14,
    hips: 1.11,
    upper: 1.24,
    fore: 1.26,
    hand: 1.14,
    thigh: 1.2,
    calf: 1.2,
    foot: [1.2, 1.07, 1.13],
    legs: 0.018,
    neck: -0.032,
  },
  // the desert's fighters, and old men
  lean: {
    tall: 0.07,
    sh: 0.011,
    chest: 1.03,
    waist: 0.99,
    hips: 1.012,
    upper: 1.096,
    fore: 1.144,
    hand: 1.06,
    thigh: 1.096,
    calf: 1.084,
    foot: [1.12, 1.03, 1.072],
    legs: 0.007,
    neck: -0.018,
  },
  woman: {
    tall: 0.07,
    sh: 0.009,
    chest: 1.03,
    waist: 1.012,
    hips: 1.048,
    upper: 1.09,
    fore: 1.12,
    hand: 1.024,
    thigh: 1.12,
    calf: 1.12,
    foot: [1.096, 1.03, 1.06],
    legs: 0.007,
    neck: -0.015,
  },
  // the women of the black tents: no broader than they need be, under all that cloth
  slight: {
    tall: 0.07,
    skull: 1.03,
    sh: -0.014,
    chest: 0.95,
    waist: 0.94,
    hips: 0.98,
    upper: 0.98,
    fore: 1.03,
    hand: 0.97,
    thigh: 1.05,
    calf: 1.05,
    foot: [1.03, 1, 1],
    legs: 0,
    neck: -0.015,
  },
  // a clerk, who has never carried more than his satchel: narrow in the shoulder, thin in the arm, and his head not so small on it
  clerk: {
    tall: 0.07,
    skull: 1.04,
    sh: -0.024,
    chest: 0.965,
    waist: 1,
    hips: 1,
    upper: 0.94,
    fore: 1,
    hand: 1,
    thigh: 1.05,
    calf: 1.05,
    foot: [1.08, 1.02, 1.04],
    legs: 0,
    neck: -0.034,
  },
  // Corin, at fourteen: all leg, and narrow in the shoulder yet
  boy: {
    tall: 0.08,
    sh: -0.022,
    chest: 0.93,
    waist: 0.94,
    hips: 0.94,
    upper: 0.96,
    fore: 1,
    hand: 1.036,
    thigh: 1,
    calf: 1,
    foot: [1.09, 1.03, 1.06],
    legs: -0.004,
    neck: -0.018,
  },
  // ...and a child of six or seven: a large head, hardly any neck, small hands
  child: {
    tall: 0.02,
    skull: 1.24,
    sh: -0.034,
    chest: 0.9,
    waist: 0.98,
    hips: 0.95,
    upper: 1,
    fore: 1,
    hand: 0.96,
    thigh: 1.02,
    calf: 1,
    foot: [1.06, 1, 0.98],
    legs: -0.006,
    neck: -0.05,
  },
};
// His head, so many times as broad and as high: a closed helm was a tall narrow pipe; a face is let nearly be. (Not deeper: his eyes lie
// just behind their lids, and how far is counted in metres, head.js.)
const HELMED = [1.045, 0.915],
  GREAT = [1.055, 0.905],
  FACED = [1.022, 0.972];
const NONE = {
  tall: 0,
  skull: 1,
  ...Object.fromEntries(['chest', 'waist', 'hips', 'upper', 'fore', 'hand', 'thigh', 'calf'].map((k) => [k, 1])),
  sh: 0,
  legs: 0,
  neck: 0,
  foot: [1, 1, 1],
};
// Of a look: `build` in it, or what goes with the rest of it
export const buildOf = (o) => {
  if (o.half) return null; // (the bare Veiled is made to a measure of his own: halfface.js)
  const kind = kindOf(o),
    bare = o.helm === 'open' || o.helm === 'none' || o.helm === 'wrap',
    B = { ...NONE, ...BUILD[kind], ...(o.skull && { skull: o.skull }) };
  return {
    ...(o.bed || o.only === 'boots' ? { ...NONE, skull: B.skull } : B), // (asleep under a blanket, that is his head; and see `bootOf`)
    head: bare ? FACED : kind === 'great' ? GREAT : HELMED,
  };
};
const kindOf = (o) => o.build || (o.fem ? 'woman' : o.plain ? 'lean' : 'man');
// ...how large his boots are, for a pair he has taken off (bed.js)
export const bootOf = (o) => BUILD[kindOf(o)].foot;
// ...as a list of numbers (two of one build are one shape, `joinFigure`)
export const measures = (B) => Object.values(B).flat();

const TRUNK = 0,
  HEAD = 1,
  ARM = 2,
  HAND = 3,
  LEG = 4,
  FOOT = 5,
  STIFF = 6;
const PART = { ne: HEAD, sh: ARM, el: ARM, ha: HAND, th: LEG, kn: LEG, an: FOOT };
const out = [0, 0, 0];
// How `bones` (the first of them those of `JN`) and the shapes that go with them are to be moved. `geos`: those shapes, moved here (none,
// if somebody of his build has been made before him); the bones are moved by `place`, which this returns.
export function refit(B, bones, stiff, geos) {
  const at = (n) => bones[JN.indexOf(n)].matrixWorld.elements,
    [, hipY] = at('hips').slice(12),
    neckY = at('neck')[13],
    shX = at('shL')[12],
    shY = at('shL')[13],
    elY = at('elL')[13],
    haY = at('haL')[13],
    thX = at('thL')[12],
    knY = at('knL')[13],
    anY = at('anL')[13],
    [wide, high] = B.head,
    [fw, fh, fl] = B.foot,
    thY = at('thL')[13],
    legK = 1 + B.tall / (thY - anY),
    trunkK = 1 - B.tall / (shY - thY);
  // how high a place of his legs or his trunk goes: his legs longer by `tall` from the ankle up, and his trunk shorter by as much
  const up = (y) => (y < anY ? y : y < thY ? anY + (y - anY) * legK : y < shY ? shY - (shY - y) * trunkK : y);
  // where a place of his goes that is of such a part of him, on side `s` (1 his left)
  const move = (part, s, x, y, z) => {
    if (part === TRUNK) {
      const h = y - hipY,
        low = h < 0.13 ? lerp(B.hips, B.waist, sm(-0.02, 0.13, h)) : lerp(B.waist, B.chest, sm(0.16, 0.4, h)),
        k = h > 0.57 ? lerp(low, 1, sm(0.57, 0.66, h)) : low; // (his neck stays as it is, for his collar)
      out[0] = x * k;
      out[1] = up(y);
      out[2] = z * (1 + (k - 1) * 0.7);
    } else if (part === HEAD) {
      out[0] = x * wide;
      out[1] = neckY + B.neck + (y - neckY) * high;
      out[2] = z;
    } else if (part === ARM) {
      const g =
        y > elY + 0.05
          ? B.upper
          : lerp(B.upper, lerp(B.fore, B.hand, sm(haY + 0.05, haY - 0.01, y)), sm(elY + 0.05, elY - 0.05, y));
      out[0] = s * (shX + B.sh * clamp((y - haY) / (shY - haY), 0, 1)) + (x - s * shX) * g;
      out[1] = y;
      out[2] = z * g;
    } else if (part === HAND) {
      out[0] = s * shX + (x - s * shX) * B.hand;
      out[1] = haY + (y - haY) * B.hand;
      out[2] = z * B.hand;
    } else if (part === LEG) {
      const g =
        y > knY + 0.06
          ? B.thigh
          : lerp(B.thigh, lerp(B.calf, fw, sm(anY + 0.08, anY, y)), sm(knY + 0.06, knY - 0.06, y));
      out[0] = s * (thX + B.legs) + (x - s * thX) * g;
      out[1] = up(y);
      out[2] = z * g;
    } else {
      out[0] = s * (thX + B.legs) + (x - s * thX) * fw;
      out[1] = y < anY ? y : anY + (up(y) - anY) * fh; // (the sole stays on the ground)
      out[2] = z * fl;
    }
  };
  // each bone: the part it is of, or for one that carries something stiff how far that goes
  const n = bones.length,
    part = new Uint8Array(n),
    side = new Int8Array(n),
    by = new Float32Array(n * 3),
    named = new Map(JN.map((k, i) => [bones[i], k]));
  bones.forEach((b, i) => {
    let j = b.of || b;
    while (j && (!named.has(j) || named.get(j) === 'shield')) j = j.parent;
    const k = named.get(j) || 'hips',
      e = b.matrixWorld.elements;
    part[i] = PART[k.slice(0, 2)] || TRUNK;
    side[i] = k.endsWith('R') ? -1 : 1;
    move(part[i], side[i], e[12], e[13], e[14]);
    for (let c = 0; c < 3; c++) by[i * 3 + c] = out[c] - e[12 + c];
    if (stiff.includes(b)) part[i] = STIFF;
  });
  for (const { attributes: a } of geos) {
    const p = a.position.array,
      bone = a.skinIndex.array,
      much = a.skinWeight.array;
    for (let i = 0; i < a.position.count; i++) {
      const o = i * 3,
        x = p[o],
        y = p[o + 1],
        z = p[o + 2];
      let X = 0,
        Y = 0,
        Z = 0;
      for (let q = i * 4; q < i * 4 + 4; q++) {
        if (!much[q]) continue;
        const w = much[q] / 255,
          b = bone[q];
        if (part[b] === STIFF) {
          out[0] = x + by[b * 3];
          out[1] = y + by[b * 3 + 1];
          out[2] = z + by[b * 3 + 2];
        } else move(part[b], side[b], x, y, z);
        X += w * out[0];
        Y += w * out[1];
        Z += w * out[2];
      }
      p[o] = X;
      p[o + 1] = Y;
      p[o + 2] = Z;
    }
  }
  // Each is moved by as much as is not done already by the one it hangs from; which need not be its parent (his eyes and lids hang from his
  // neck by way of a joint that only makes them larger). None is turned as he is made but his scabbard, from which nothing hangs.
  const index = new Map(bones.map((b, i) => [b, i]));
  return bones.map((b, i) => {
    let a = b.parent;
    while (a && !index.has(a)) a = a.parent;
    const q = a ? index.get(a) * 3 : -1,
      size = b.parent ? b.parent.matrixWorld.elements[0] : 1;
    return [0, 1, 2].map((c) => (by[i * 3 + c] - (q < 0 ? 0 : by[q + c])) / size);
  });
}
export const place = (bones, moves) =>
  bones.forEach((b, i) => {
    const [x, y, z] = moves[i];
    b.position.x += x;
    b.position.y += y;
    b.position.z += z;
  });
