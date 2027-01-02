// Poses are flat Float32Arrays: three Euler angles per joint, then a hip offset.
// Clips are keyed poses; locomotion is generated from phase and speed.
import { PI, lerp, clamp, sstep } from '../core/util.js';
import { JI, NJ, PL } from './rig.js';

export function P(o, base) {
  const a = new Float32Array(PL);
  if (base) a.set(base);
  for (const k in o) {
    const v = o[k],
      i = (k === 'pos' ? NJ : JI[k]) * 3;
    a[i] = v[0] || 0;
    a[i + 1] = v[1] || 0;
    a[i + 2] = v[2] || 0;
  }
  return a;
}
function S(o, n, x, y, z) {
  const i = JI[n] * 3;
  o[i] = x || 0;
  o[i + 1] = y || 0;
  o[i + 2] = z || 0;
}
const UP = ['spine', 'chest', 'neck', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'shield'].map((n) => JI[n]);
const ARMS = ['shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'shield'].map((n) => JI[n]),
  TORSO = ['spine', 'chest', 'neck'].map((n) => JI[n]);
function addJ(o, p, w, list) {
  for (const j of list) {
    const i = j * 3;
    o[i] += p[i] * w;
    o[i + 1] += p[i + 1] * w;
    o[i + 2] += p[i + 2] * w;
  }
}
const UPB = ['shL', 'elL', 'haL', 'shield', 'spine', 'neck'].map((n) => JI[n]);
const LOW = ['hips', 'thL', 'knL', 'anL', 'thR', 'knR', 'anR'].map((n) => JI[n]).concat([NJ]);
function mix(o, p, w, list) {
  for (const j of list) {
    const i = j * 3;
    o[i] = lerp(o[i], p[i], w);
    o[i + 1] = lerp(o[i + 1], p[i + 1], w);
    o[i + 2] = lerp(o[i + 2], p[i + 2], w);
  }
}
export const PZ = {};
PZ.guard = P({
  hips: [0, -0.42, 0],
  pos: [0, -0.07, 0],
  spine: [0.1, 0.1, 0],
  chest: [0, 0.1, 0],
  neck: [-0.04, 0.26, 0],
  thL: [-0.5, 0.3, 0.1],
  knL: [0.55],
  anL: [-0.08],
  thR: [0.34, -0.1, -0.12],
  knR: [0.5],
  anR: [-0.5],
  shL: [-0.55, 0, 0.22],
  elL: [-1.25, 0, -0.5],
  haL: [0],
  shield: [0, -0.3, 0],
  shR: [0.3, 0, -0.42],
  elR: [-1.05],
  haR: [0.35],
});
const B = (o) => P(o, PZ.guard);
PZ.block = B({
  spine: [0.2, 0.3, 0],
  neck: [0.02, 0.1, 0],
  shL: [-1.15, 0, -0.1],
  elL: [-1.35, 0, -0.9],
  shield: [0, -0.2, 0],
});
// light 1: right-to-left cut
PZ.l1w = B({
  hips: [0, -0.75, 0],
  spine: [0.05, -0.35, 0],
  chest: [0, -0.35, 0],
  neck: [0, 0.95, 0],
  shR: [0.25, -0.75, -1.25],
  elR: [-0.75],
  haR: [0.8],
  shL: [-0.9, 0, 0.1],
  elL: [-1.0, 0, -0.5],
});
PZ.l1s = B({
  hips: [0.1, 0.1, 0],
  pos: [0, -0.14, 0],
  spine: [0.16, 0.45, 0],
  chest: [0, 0.45, 0],
  neck: [-0.05, -0.75, 0],
  shR: [0.15, 2.05, -1.2],
  elR: [-0.2],
  haR: [1.15],
  thL: [-0.85, 0.3, 0.1],
  knL: [0.95],
  thR: [0.5, -0.1, -0.12],
  knR: [0.25],
  shL: [0.3, 0, 0.5],
  elL: [-1.1],
});
PZ.l1f = P({ shR: [0.25, 2.45, -1.1], elR: [-0.5], haR: [1.3], spine: [0.16, 0.55, 0] }, PZ.l1s);
// light 2: backhand left-to-right
PZ.l2w = P({ shR: [-0.1, 2.55, -1.15], elR: [-0.9], haR: [1.9], spine: [0.12, 0.6, 0], chest: [0, 0.55, 0] }, PZ.l1s);
PZ.l2s = B({
  hips: [0.05, -0.7, 0],
  pos: [0, -0.12, 0],
  spine: [0.08, -0.45, 0],
  chest: [0, -0.45, 0],
  neck: [0, 1.0, 0],
  shR: [-0.25, -0.35, -1.45],
  elR: [-0.12],
  haR: [2.0],
  thL: [-0.75, 0.3, 0.1],
  knL: [0.85],
  thR: [0.45, -0.1, -0.12],
  knR: [0.3],
  shL: [-0.3, 0, 0.35],
  elL: [-1.3],
});
PZ.l2f = P({ shR: [-0.3, -0.75, -1.5], elR: [-0.3], haR: [2.15] }, PZ.l2s);
// thrust
PZ.thw = B({
  hips: [0, -0.85, 0],
  pos: [0, -0.12, 0],
  spine: [0.1, -0.3, 0],
  chest: [0, -0.2, 0],
  neck: [0, 1.1, 0],
  shR: [0.75, 0, -0.3],
  elR: [-2.2],
  haR: [1.05],
  shL: [-1.25, 0, -0.2],
  elL: [-0.5],
  shield: [0, -0.6, 0],
});
PZ.ths = B({
  hips: [0.3, 0.15, 0],
  pos: [0, -0.22, 0.1],
  spine: [0.22, 0.3, 0],
  chest: [0, 0.2, 0],
  neck: [-0.4, -0.4, 0],
  shR: [-2.02, 0, 0.2],
  elR: [-0.04],
  haR: [1.5],
  thL: [-1.2, 0.2, 0.1],
  knL: [1.15],
  anL: [-0.2],
  thR: [0.55, -0.1, -0.1],
  knR: [0.12],
  anR: [-0.6],
  shL: [0.6, 0, 0.4],
  elL: [-0.9],
});
// shield bash
PZ.bw = B({
  hips: [0, -0.1, 0],
  spine: [0.05, 0.5, 0],
  shL: [0.3, 0, 0.35],
  elL: [-1.7, 0, -0.3],
  shR: [0.5, 0, -0.5],
  elR: [-0.9],
});
PZ.bs = B({
  hips: [0.2, -0.95, 0],
  pos: [0, -0.16, 0.08],
  spine: [0.2, -0.2, 0],
  neck: [-0.1, 1.0, 0],
  shL: [-1.45, 0, -0.25],
  elL: [-0.75, 0, -0.9],
  shield: [0, -0.15, 0],
  thL: [-1.0, 0.3, 0.1],
  knL: [1.0],
  thR: [0.5, -0.1, -0.1],
  knR: [0.2],
  shR: [0.7, 0, -0.5],
  elR: [-0.7],
});
// rising cut (launcher)
PZ.uw = B({
  hips: [0.25, -0.6, 0],
  pos: [0, -0.32, 0],
  spine: [0.3, -0.3, 0],
  neck: [-0.3, 0.8, 0],
  thL: [-0.9, 0.3, 0.1],
  knL: [1.3],
  thR: [0.1, -0.1, -0.1],
  knR: [1.2],
  shR: [0.6, 0, -0.45],
  elR: [-0.25],
  haR: [1.2],
});
PZ.us = B({
  hips: [-0.12, 0.1, 0],
  pos: [0, 0.32, 0],
  spine: [-0.22, 0.25, 0],
  neck: [0.3, -0.2, 0],
  thL: [-0.25, 0, 0.08],
  knL: [0.5],
  thR: [0.35, 0, -0.08],
  knR: [0.9],
  shR: [-2.85, 0, -0.12],
  elR: [-0.05],
  haR: [1.15],
  shL: [0.5, 0, 0.6],
  elL: [-0.6],
});
// heavy overhead
PZ.hw = B({
  hips: [-0.12, -0.4, 0],
  pos: [0, 0.03, 0],
  spine: [-0.22, -0.15, 0],
  chest: [-0.1, 0, 0],
  neck: [0.25, 0.5, 0],
  shR: [-2.95, 0, -0.3],
  elR: [-1.25],
  haR: [0.5],
  shL: [-1.1, 0, 0.3],
  elL: [-0.7],
  thL: [-0.45, 0.3, 0.1],
  knL: [0.4],
});
PZ.hs = B({
  hips: [0.34, 0.05, 0],
  pos: [0, -0.3, 0.06],
  spine: [0.4, 0.2, 0],
  chest: [0.1, 0.1, 0],
  neck: [-0.5, -0.2, 0],
  shR: [-0.72, 0, 0.12],
  elR: [-0.05],
  haR: [1.3],
  thL: [-1.05, 0.3, 0.1],
  knL: [1.25],
  anL: [-0.2],
  thR: [0.5, -0.1, -0.1],
  knR: [0.5],
  anR: [-0.6],
  shL: [0.5, 0, 0.45],
  elL: [-1.0],
});
PZ.hs2 = P({ pos: [0, -0.36, 0.06], shR: [-0.55, 0, 0.12] }, PZ.hs);
// leap (sprint attack)
PZ.leap = B({
  hips: [0.15, 0, 0],
  pos: [0, 0.55, 0],
  spine: [-0.25, 0, 0],
  neck: [0.2, 0, 0],
  thL: [-1.5, 0, 0.1],
  knL: [1.7],
  thR: [0.2, 0, -0.1],
  knR: [1.5],
  shR: [-3.0, 0, -0.25],
  elR: [-0.9],
  haR: [0.6],
  shL: [-1.6, 0, 0.5],
  elL: [-0.6],
});
// a javelin off the ground and thrown (Player 'jav', owner 28 Nov 2026): a bend to take it, the arm cocked behind the head with
// the body turned away and the shield arm out at the mark, the throw as the hips come round, and the follow-through
PZ.jg = B({
  hips: [0.4, -0.3, 0],
  pos: [0, -0.28, 0],
  spine: [0.35, 0.15, 0],
  chest: [0.1, 0, 0],
  neck: [-0.4, -0.15, 0],
  thL: [-1.15, 0.3, 0.1],
  knL: [1.3],
  anL: [-0.2],
  thR: [-0.2, -0.1, -0.1],
  knR: [1.1],
  anR: [-0.45],
  shR: [-1.3, 0, -0.15],
  elR: [-0.3],
  haR: [0.4],
  shL: [-0.5, 0, 0.45],
  elL: [-1.0],
});
PZ.jw = B({
  hips: [-0.08, -0.8, 0],
  pos: [0, -0.04, 0],
  spine: [-0.18, -0.4, 0],
  chest: [-0.06, -0.35, 0],
  neck: [0.1, 1.05, 0],
  thL: [-0.7, 0.3, 0.1],
  knL: [0.35],
  anL: [-0.1],
  thR: [0.35, -0.1, -0.12],
  knR: [0.55],
  anR: [-0.5],
  shR: [-2.75, 0, -0.55],
  elR: [-1.35],
  haR: [0.2],
  shL: [-1.45, 0, 0.05],
  elL: [-0.35],
});
PZ.jr = B({
  hips: [0.2, 0.25, 0],
  pos: [0, -0.14, 0.05],
  spine: [0.25, 0.35, 0],
  chest: [0.05, 0.3, 0],
  neck: [-0.25, -0.6, 0],
  thL: [-1.0, 0.3, 0.1],
  knL: [0.75],
  anL: [-0.15],
  thR: [0.5, -0.1, -0.1],
  knR: [0.25],
  anR: [-0.6],
  shR: [-2.1, 0, -0.15],
  elR: [-0.25],
  haR: [0.6],
  shL: [0.35, 0, 0.5],
  elL: [-1.1],
});
PZ.jf = B({
  hips: [0.32, 0.3, 0],
  pos: [0, -0.22, 0.06],
  spine: [0.42, 0.3, 0],
  chest: [0.1, 0.2, 0],
  neck: [-0.45, -0.45, 0],
  thL: [-1.05, 0.3, 0.1],
  knL: [1.05],
  anL: [-0.2],
  thR: [0.55, -0.1, -0.1],
  knR: [0.35],
  anR: [-0.6],
  shR: [-0.9, 0, 0.1],
  elR: [-0.1],
  haR: [1.0],
  shL: [0.45, 0, 0.5],
  elL: [-1.0],
});
// roll
PZ.r0 = P({
  hips: [0.9, 0, 0],
  pos: [0, -0.42, 0],
  spine: [0.75],
  chest: [0.3],
  neck: [0.5],
  thL: [-1.7, 0, 0.1],
  knL: [2.1],
  thR: [-1.5, 0, -0.1],
  knR: [2.1],
  shL: [-0.7, 0, 0.25],
  elL: [-1.7],
  shR: [-0.5, 0, -0.35],
  elR: [-1.6],
  haR: [0.9],
});
PZ.r1 = P({ hips: [3.3, 0, 0], pos: [0, -0.28, 0] }, PZ.r0);
PZ.r2 = P({ hips: [5.6, 0, 0], pos: [0, -0.45, 0] }, PZ.r0);
PZ.r3 = B({
  hips: [6.55, -0.42, 0],
  pos: [0, -0.3, 0],
  thL: [-0.9, 0.3, 0.1],
  knL: [1.4],
  thR: [-0.2, -0.1, -0.1],
  knR: [1.5],
});
// backstep
PZ.bk = B({
  hips: [-0.2, -0.42, 0],
  pos: [0, 0.14, 0],
  spine: [0.3, 0.1, 0],
  thL: [-0.6, 0.3, 0.1],
  knL: [0.4],
  thR: [-0.35, -0.1, -0.1],
  knR: [0.5],
  shR: [0.5, 0, -0.6],
  elR: [-0.8],
});
PZ.bk2 = B({
  pos: [0, -0.2, 0],
  hips: [0.2, -0.42, 0],
  thL: [-0.7, 0.3, 0.1],
  knL: [0.95],
  thR: [0.5, -0.1, -0.12],
  knR: [0.9],
});
// reactions
PZ.hit = B({
  hips: [-0.3, -0.2, 0],
  pos: [0, -0.05, -0.05],
  spine: [-0.35, 0.2, 0],
  neck: [-0.45, 0, 0],
  shR: [0.4, 0, -0.9],
  elR: [-0.6],
  shL: [0.3, 0, 0.8],
  elL: [-0.7],
});
PZ.par = B({
  spine: [0.05, 0.75, 0],
  chest: [0, 0.3, 0],
  neck: [0, -0.6, 0],
  shL: [-1.2, 0, 0.9],
  elL: [-0.6, 0, -0.2],
  shield: [0, 0.3, 0],
});
PZ.stun = B({
  hips: [-0.15, -0.2, 0],
  pos: [0, -0.12, 0],
  spine: [-0.3, 0.3, 0],
  neck: [-0.35, 0.2, 0.2],
  shR: [0.5, 0, -0.9],
  elR: [-0.4],
  haR: [1.2],
  shL: [0.2, 0, 0.7],
  elL: [-0.5],
  thL: [-0.3, 0.2, 0.1],
  knL: [0.7],
  thR: [0.2, -0.1, -0.12],
  knR: [0.7],
});
PZ.d1 = P({
  hips: [0.25, 0, 0],
  pos: [0, -0.42, 0],
  spine: [0.5],
  neck: [0.5],
  thL: [-0.9, 0, 0.1],
  knL: [1.9],
  anL: [0.3],
  thR: [-0.4, 0, -0.1],
  knR: [1.8],
  anR: [0.3],
  shL: [0.2, 0, 0.3],
  elL: [-0.3],
  shR: [0.3, 0, -0.3],
  elR: [-0.3],
  haR: [1.3],
});
PZ.d2 = P({
  hips: [1.45, 0, 0],
  pos: [0, -0.74, 0.2],
  spine: [0.1],
  neck: [0.2],
  thL: [-0.1, 0, 0.15],
  knL: [0.15],
  thR: [-0.05, 0, -0.15],
  knR: [0.1],
  shL: [-1.9, 0, 0.7],
  elL: [-0.5],
  shR: [-1.2, 0, -0.9],
  elR: [-0.4],
  haR: [1.4],
});
PZ.air = P({
  hips: [-0.9, 0, 0],
  pos: [0, -0.1, 0],
  spine: [-0.3],
  neck: [-0.4],
  thL: [-0.7, 0, 0.3],
  knL: [0.8],
  thR: [-0.2, 0, -0.3],
  knR: [0.9],
  shL: [-0.5, 0, 1.3],
  elL: [-0.4],
  shR: [-0.3, 0, -1.4],
  elR: [-0.3],
  haR: [1],
});
PZ.down = P({
  hips: [-1.5, 0, 0],
  pos: [0, -0.72, -0.15],
  spine: [-0.05],
  neck: [-0.1],
  thL: [-0.25, 0, 0.2],
  knL: [0.3],
  thR: [-0.1, 0, -0.2],
  knR: [0.15],
  shL: [-0.2, 0, 1.1],
  elL: [-0.3],
  shR: [-0.1, 0, -1.2],
  elR: [-0.2],
  haR: [1],
});
// The false ending at the Glass Door (story/chapters/door.js): beaten to his knees, cut down, and hauled back up by the glass in him.
// Face down on the floor, his cheek on it: his chest and his toes touch it, the left arm is flung up beside his head with the back of the
// hand (and the face of a shield) upward, the right lies along him, and a sword in it lies flat.
PZ.prone = P({
  hips: [1.555, 0, 0],
  pos: [0, -0.712, 0.2],
  spine: [0.02],
  neck: [-0.1, 1.15, 0],
  shL: [-1.158, -0.773, 1.373],
  elL: [-0.364, -0.104, 0.531],
  haL: [0.1],
  shR: [-0.883, -0.434, -0.649],
  elR: [0.538, -0.505, -0.063],
  haR: [1.5],
  thL: [-0.17, 0, 0.14],
  knL: [0.14],
  anL: [1, 0, 0.35],
  thR: [-0.19, 0, -0.2],
  knR: [0.2],
  anR: [0.9, 0, -0.35],
});
PZ.kneel = P(
  {
    spine: [0.42],
    chest: [0.16],
    neck: [0.6],
    shR: [0.22, 0, -0.22],
    elR: [-0.12],
    haR: [1.45],
    shL: [0.15, 0, 0.3],
    elL: [-0.35],
  },
  PZ.d1,
);
PZ.kneelBy = P(
  {
    spine: [0.1],
    chest: [0.04],
    neck: [0.16],
    shR: [0.3, 0, -0.1],
    elR: [-0.75],
    haR: [0.3],
    shL: [0.3, 0, 0.1],
    elL: [-0.75],
  },
  PZ.kneel,
); // on his knees beside someone, back straight, looking at them, hands on his thighs (the boy by the corporal: PZ.kneel is a beaten man's)
PZ.kneelHit = P(
  { spine: [0.1, 0.25, 0], chest: [0, 0.2, 0], neck: [-0.25, 0.3, 0.2], shR: [0.3, 0, -0.6], shL: [0.2, 0, 0.6] },
  PZ.kneel,
);
PZ.exw = P({ shR: [-2.8, 0, -0.12], elR: [-0.75], haR: [0.25], spine: [-0.26, -0.1, 0], neck: [0.3, 0.4, 0] }, PZ.hw); // sword high, both eyes on the man at his feet
PZ.ex = P(
  { hips: [0.16, 0.05, 0], pos: [0, -0.2, 0.04], spine: [0.24, 0.2, 0], chest: [0.06, 0.1, 0], neck: [-0.3, -0.2, 0] },
  PZ.hs,
);
PZ.ex2 = P({ pos: [0, -0.24, 0.04], shR: [-0.55, 0, 0.12] }, PZ.ex); // the captain's last blow: the heavy cut, more upright
PZ.rise1 = P({
  hips: [-0.4, 0, 0],
  pos: [0, -0.36, 0],
  spine: [-0.45],
  chest: [-0.32],
  neck: [-0.75],
  thL: [0.55, 0, 0.1],
  knL: [1.0],
  anL: [0.5],
  thR: [0.4, 0, -0.1],
  knR: [1.25],
  anR: [0.5],
  shL: [0.55, 0, 0.5],
  elL: [-0.2],
  shR: [0.55, 0, -0.5],
  elR: [-0.2],
  haR: [1.2],
});
PZ.rise2 = P({
  hips: [-0.12, 0, 0],
  pos: [0, 0.06, 0],
  spine: [-0.26],
  chest: [-0.2],
  neck: [-0.55],
  thL: [0.16, 0, 0.06],
  knL: [0.35],
  anL: [0.55],
  thR: [0.05, 0, -0.06],
  knR: [0.5],
  anR: [0.55],
  shL: [0.22, 0, 0.42],
  elL: [-0.15],
  shR: [0.22, 0, -0.42],
  elR: [-0.15],
  haR: [1.2],
});
PZ.rise3 = B({ neck: [0.42, 0.26, 0], spine: [0.2, 0.1, 0] });
// The lone Veiled in the caravan's narrows (owner, 16 Dec 2026): his blade whipped across his front to turn a light strike aside
// (Enemy.ward; CL.ward), and springing back up off the sand, face down to his feet in under a second (CL.spring): up on his hands,
// his legs snapped in under him while Enemy.upHop lifts him off the ground, a low crouch, his guard. His sword lies ahead of him on the
// sand as he starts (sp0), and comes up with him, level, his left hand doing the pushing: keyed at his side, it went a metre down into
// the sand for half of the way up (22 Dec 2026).
PZ.ward = B({
  spine: [0.05, 0.32, 0],
  chest: [0, 0.22, 0],
  neck: [0, -0.5, 0],
  shR: [-1.45, 0.35, 0.55],
  elR: [-1.35],
  haR: [1.25],
  shL: [-0.4, 0, 0.3],
  elL: [-1.1],
});
PZ.sp0 = P({ shR: [-1.64, 1.11, -1.2], elR: [-0.82, 0.05, 0], haR: [1.14, -0.06, -0.14] }, PZ.d2);
PZ.sp1 = P(
  {
    hips: [1.2, 0, 0],
    pos: [0, -0.6, 0.15],
    spine: [-0.35],
    chest: [-0.2],
    neck: [-0.45],
    shL: [-0.25, 0, 0.3],
    elL: [-0.12],
    shR: [-0.99, 0.35, -0.16],
    elR: [-0.08],
    haR: [0.39],
    thL: [0.05, 0, 0.15],
    knL: [0.3],
    thR: [0.1, 0, -0.15],
    knR: [0.25],
  },
  PZ.d2,
);
PZ.sp2 = P(
  {
    hips: [0.75, 0, 0],
    pos: [0, -0.5, 0],
    spine: [0.35],
    chest: [0.1],
    neck: [-0.3],
    thL: [-2.1, 0.2, 0.15],
    knL: [2.3],
    anL: [0.4],
    thR: [-1.9, -0.1, -0.15],
    knR: [2.2],
    anR: [0.4],
    shL: [0.3, 0, 0.6],
    elL: [-0.5],
    shR: [-0.4, -0.1, -0.2],
    elR: [-1.3],
    haR: [0.6],
  },
  PZ.guard,
);
PZ.sp3 = B({
  hips: [0.3, -0.42, 0],
  pos: [0, -0.36, 0],
  spine: [0.32, 0.1, 0],
  neck: [-0.3, 0.26, 0],
  thL: [-1.05, 0.3, 0.1],
  knL: [1.55],
  anL: [-0.45],
  thR: [-0.15, -0.1, -0.12],
  knR: [1.35],
  anR: [-0.9],
  shL: [-0.7, 0, 0.4],
  elL: [-1.0],
});
// The kick that puts the Usurper through the Door (story/chapters/door.js, the sealing; owner, 3 Dec 2026): a skip in off the front
// foot, the rear (right) knee drawn up high with the toes pulled back, and the heel driven straight out at his middle, the
// trunk leaning away from it and both arms out for balance; held while he goes, then the foot comes down in front. Keyed to
// stand on its own: the stage turns the body layer off for it (Player.noLayer), since its wide base would bend the kicking knee.
// Feet flat where they bear weight (hips + thigh + knee + ankle pitch = 0), and the hip height set so the standing foot meets the floor.
PZ.k0 = B({
  hips: [0.1, 0, 0],
  pos: [0, -0.04, 0],
  spine: [0.08, 0, 0],
  chest: [0, 0, 0],
  neck: [-0.1, 0.05, 0],
  thL: [-0.35, 0.1, 0.06],
  knL: [0.6],
  anL: [-0.35],
  thR: [-0.5, -0.05, -0.06],
  knR: [1.3],
  anR: [0.3],
  shL: [-0.9, 0, 0.4],
  elL: [-1.1, 0, -0.4],
  shR: [0.5, 0, -0.5],
  elR: [-0.6],
  haR: [0.6],
}); // the skip: onto the front foot, the back knee coming through
PZ.kc = B({
  hips: [-0.22, 0.06, 0],
  pos: [0, -0.015, 0],
  spine: [-0.02, -0.03, 0],
  chest: [0, -0.03, 0],
  neck: [0.2, 0, 0],
  thL: [0.1, 0, 0.06],
  knL: [0.35],
  anL: [-0.23],
  thR: [-1.63, 0, -0.04],
  knR: [2.1],
  anR: [-0.6],
  shL: [-0.7, 0, 0.55],
  elL: [-1.2, 0, -0.3],
  shR: [0.75, 0, -0.55],
  elR: [-0.45],
  haR: [0.7],
}); // chambered: the knee at his chest
PZ.ks = B({
  hips: [-0.4, 0.1, 0],
  pos: [0, 0, 0],
  spine: [0.04, -0.05, 0],
  chest: [0.04, -0.04, 0],
  neck: [0.3, -0.02, 0],
  thL: [0.32, 0, 0.06],
  knL: [0.18],
  anL: [-0.1],
  thR: [-1.2, 0, -0.03],
  knR: [0.04],
  anR: [-0.25],
  shL: [-0.35, 0, 1.0],
  elL: [-0.7, 0, -0.2],
  shR: [1.0, 0, -0.75],
  elR: [-0.3],
  haR: [0.8],
}); // the heel home, leg straight and level with the hip (the foot lands on the line he faces: hips turned 0.1 bring the right hip's foot to the middle)
PZ.ks2 = P(
  {
    pos: [0, -0.02, 0],
    neck: [0.24, -0.02, 0],
    thR: [-1.12, 0, -0.03],
    knR: [0.1],
    shL: [-0.4, 0, 0.95],
    shR: [0.95, 0, -0.72],
  },
  PZ.ks,
); // and held, settling a little, while he goes
PZ.kf = B({
  hips: [0.05, 0.2, 0],
  pos: [0, -0.075, 0],
  spine: [0.1, -0.1, 0],
  chest: [0, -0.05, 0],
  neck: [-0.05, -0.05, 0],
  thL: [0.35, 0, 0.06],
  knL: [0.1],
  anL: [-0.2],
  thR: [-0.6, 0, -0.06],
  knR: [0.6],
  anR: [-0.05],
  shL: [-0.55, 0, 0.3],
  elL: [-1.1, 0, -0.4],
  shR: [0.35, 0, -0.35],
  elR: [-0.55],
  haR: [0.5],
}); // the foot down in front of him, the back heel up
// and the man it lands on: folded over the foot, then flung back with his arms and his sword reaching after the one who kicked him
PZ.uLast = P(
  {
    spine: [-0.3, -0.1, 0],
    chest: [-0.14, 0, 0],
    neck: [0.15, 0.3, 0],
    shR: [-2.8, 0, -0.2],
    elR: [-0.75],
    haR: [0.25],
  },
  PZ.hw,
); // the Usurper draws himself up, the glass sword high, for one more blow
PZ.kicked = P({
  hips: [0.25, 0, 0],
  spine: [0.4],
  chest: [0.2],
  neck: [-0.35],
  thL: [-0.95, 0, 0.15],
  knL: [0.7],
  anL: [0.3],
  thR: [-0.75, 0, -0.15],
  knR: [0.9],
  anR: [0.3],
  shL: [-1.25, 0, 0.35],
  elL: [-0.35],
  shR: [-1.35, 0, -0.4],
  elR: [-0.3],
  haR: [1.1],
});
PZ.flung = P({
  hips: [0.1, 0, 0],
  spine: [0.3],
  chest: [0.15],
  neck: [-0.55],
  thL: [-0.7, 0, 0.2],
  knL: [0.9],
  anL: [0.3],
  thR: [-0.4, 0, -0.2],
  knR: [1.1],
  anR: [0.3],
  shL: [-1.6, 0, 0.6],
  elL: [-0.2],
  shR: [-1.7, 0, -0.6],
  elR: [-0.2],
  haR: [1.3],
});
// He hangs in the doorway by his sword, its point in the stone to his right (door.js holds the point where it is, and moves him
// round it): `hang` as it catches him, `haul` as the light has him out level behind it. The sword arm of the two was worked out
// for one line of the blade, so it stays where it is from one to the other. `gone`: with nothing left to hold.
PZ.hang = P({
  hips: [0.7, 0, -0.45],
  spine: [-0.15, -0.15, -0.05],
  chest: [-0.1, -0.15, 0],
  neck: [-0.5, 0.25, 0.15],
  thL: [0.3, 0, 0.14],
  knL: [0.35],
  anL: [0.7],
  thR: [0, 0, -0.1],
  knR: [0.8],
  anR: [0.7],
  shL: [-1.75, 0, 0.7],
  elL: [-0.55],
  haL: [-0.5],
  shR: [-1.716, 0.267, -1.323],
  elR: [-0.113],
  haR: [1.761, 0.249, 0.584],
});
PZ.haul = P({
  hips: [1.05, 0, -0.35],
  spine: [-0.2, -0.15, -0.05],
  chest: [-0.18, -0.12, 0],
  neck: [-0.68, 0.22, 0.1],
  thL: [0.35, 0, 0.2],
  knL: [0.25],
  anL: [0.8],
  thR: [0.1, 0, -0.12],
  knR: [0.55],
  anR: [0.8],
  shL: [-2.3, 0, 0.35],
  elL: [-0.35],
  haL: [-0.4],
  shR: [-1.901, 0.344, -1.248],
  elR: [-0.106],
  haR: [1.739, 0.09, 0.577],
});
PZ.gone = P(
  {
    shR: [-2.3, 0.1, -0.55],
    elR: [-0.25],
    haR: [0.9, 0, 0.2],
    shL: [-2.5, 0, 0.3],
    elL: [-0.2],
    neck: [-0.8, 0.1, 0.1],
  },
  PZ.haul,
);
export const EASE = { o: (u) => 1 - Math.pow(1 - u, 3), i: (u) => u * u, l: (u) => u };
export function C(dur, ...keys) {
  return { dur, keys: keys.map((k) => ({ t: k[0], p: k[1], e: EASE[k[2]] || sstep })) };
}
export function sample(c, t, out) {
  const K = c.keys;
  if (t <= K[0].t) {
    out.set(K[0].p);
    return;
  }
  const n = K.length;
  if (t >= K[n - 1].t) {
    out.set(K[n - 1].p);
    return;
  }
  let i = 0;
  while (t >= K[i + 1].t) i++;
  const a = K[i],
    b = K[i + 1],
    u = b.e((t - a.t) / (b.t - a.t));
  for (let k = 0; k < PL; k++) out[k] = a.p[k] + (b.p[k] - a.p[k]) * u;
}
PZ.tow = P({
  spine: [-0.26],
  chest: [-0.06],
  neck: [0.18],
  shR: [-1, 0, -0.08],
  elR: [-0.45],
  shL: [-0.95, 0, 0.1],
  elL: [-0.55],
  thL: [-0.4],
  knL: [0.5],
  anL: [-0.1],
  thR: [0.2],
  knR: [0.15],
  pos: [0, -0.04, 0],
}); // a man leaning back on a line, both hands on it, a foot braced (the tallyman holding someone: actors/snare.js)
export const CL = {
  l1: C(0.48, [0.09, PZ.l1w], [0.19, PZ.l1s, 'o'], [0.3, PZ.l1f, 'l'], [0.48, PZ.guard]),
  l2: C(0.5, [0.09, PZ.l2w], [0.19, PZ.l2s, 'o'], [0.3, PZ.l2f, 'l'], [0.5, PZ.guard]),
  l3: C(0.68, [0.13, PZ.thw], [0.22, PZ.ths, 'o'], [0.4, PZ.ths], [0.68, PZ.guard]),
  f1: C(0.5, [0.08, PZ.bw], [0.17, PZ.bs, 'o'], [0.3, PZ.bs], [0.5, PZ.guard]),
  f2: C(0.7, [0.12, PZ.uw], [0.23, PZ.us, 'o'], [0.42, PZ.us], [0.7, PZ.guard]),
  hw: C(0.3, [0.3, PZ.hw]),
  hs: C(0.62, [0, PZ.hw], [0.11, PZ.hs, 'i'], [0.3, PZ.hs2, 'o'], [0.62, PZ.guard]),
  sa: C(0.72, [0.1, PZ.leap], [0.24, PZ.leap], [0.34, PZ.hs, 'i'], [0.5, PZ.hs2, 'o'], [0.72, PZ.guard]),
  rp: C(0.9, [0.14, PZ.thw], [0.22, PZ.ths, 'i'], [0.55, PZ.ths], [0.9, PZ.guard]),
  jt: C(0.84, [0.13, PZ.jg], [0.2, PZ.jg], [0.38, PZ.jw], [0.49, PZ.jr, 'o'], [0.62, PZ.jf], [0.84, PZ.guard]), // the hand closes on the javelin at .16 and lets it go at .47 (player.js: GRAB, LOOSE)
  roll: C(0.56, [0.06, PZ.r0], [0.24, PZ.r1, 'l'], [0.42, PZ.r2, 'l'], [0.56, PZ.r3, 'l']),
  back: C(0.36, [0.08, PZ.bk], [0.26, PZ.bk2], [0.36, PZ.guard]),
  hit: C(0.4, [0.06, PZ.hit, 'o'], [0.4, PZ.guard]),
  par: C(0.34, [0.07, PZ.par, 'o'], [0.34, PZ.guard]),
  stun: C(0.3, [0.14, PZ.stun, 'o']),
  tow: C(0.3, [0.3, PZ.tow]),
  death: C(1.1, [0.3, PZ.d1], [0.75, PZ.d2, 'i']),
  air: C(0.2, [0.12, PZ.air, 'o']),
  down: C(0.2, [0.14, PZ.down, 'i']),
  kneel: C(1.1, [0.4, PZ.d1], [1.1, PZ.kneel]),
  fall: C(0.85, [0, PZ.kneel], [0.1, PZ.kneelHit, 'o'], [0.85, PZ.prone, 'i']),
  rise: C(
    3.1,
    [0, PZ.prone],
    [1.15, PZ.rise1],
    [2.05, PZ.rise2],
    [2.4, PZ.rise2],
    [2.62, PZ.rise3, 'i'],
    [3.1, PZ.guard],
  ),
  raise: C(0.3, [0.3, PZ.exw]),
  exec: C(1.5, [0, PZ.exw], [0.11, PZ.ex, 'i'], [0.3, PZ.ex2, 'o'], [1.5, PZ.ex2]), // the heavy overhead, held where it lands
  kick: C(1.3, [0.1, PZ.k0], [0.2, PZ.kc, 'o'], [0.27, PZ.ks, 'o'], [0.8, PZ.ks2], [1.3, PZ.kf]), // the heel lands at .27 (KICK_AT in story/chapters/door.js)
  ulast: C(0.55, [0.55, PZ.uLast]),
  kicked: C(0.5, [0.07, PZ.kicked, 'o'], [0.5, PZ.flung]),
};
const sideRoll = (s) =>
  C(
    0.56,
    [0.06, P({ hips: [0.35, 0, s * 0.9], pos: [0, -0.42, 0] }, PZ.r0)],
    [0.24, P({ hips: [0.35, 0, s * 3.3], pos: [0, -0.3, 0] }, PZ.r0), 'l'],
    [0.42, P({ hips: [0.35, 0, s * 5.6], pos: [0, -0.45, 0] }, PZ.r0), 'l'],
    [
      0.56,
      B({
        hips: [0, -0.42, s * 6.283],
        pos: [0, -0.3, 0],
        thL: [-0.9, 0.3, 0.1],
        knL: [1.4],
        thR: [-0.2, -0.1, -0.1],
        knR: [1.5],
      }),
      'l',
    ],
  );
CL.sideL = sideRoll(-1);
CL.sideR = sideRoll(1);
CL.ward = C(0.34, [0.06, PZ.ward, 'o'], [0.34, PZ.guard]);
CL.spring = C(0.85, [0, PZ.sp0], [0.16, PZ.sp1, 'o'], [0.34, PZ.sp2], [0.52, PZ.sp3, 'o'], [0.85, PZ.guard]);
// Taken from behind, without a sound (owner, 1 Jan 2027: the raid on the black tents; who does it and to whom is in stealth.js). Two
// clips to a takedown, one for each of them, keyed to each other on two figures stood `TAKE` apart: his left hand over the man's mouth, the blade
// in through his back, and the man let down. `hush` and `hushed` are for one on his feet, `hushLow` and `hushedLow` for one sitting on the
// ground. His shield is on his back for it (`sling`), so that hand is free.
PZ.tk1 = B({
  hips: [0.12, -0.2, 0],
  pos: [0, -0.05, 0],
  spine: [0.12, 0.05, 0],
  neck: [-0.1, 0.1, 0],
  shL: [-2.203, -0.216, -0.12],
  elL: [-0.527, -0.207, -0.223],
  shR: [0.85, -0.051, -0.35],
  elR: [-0.529, 0.415, 0.246],
  haR: [-0.777, -0.186, -0.139],
});
PZ.tk2 = B({
  hips: [0.16, -0.1, 0],
  pos: [0, -0.07, 0.03],
  spine: [0.18, 0.12, 0],
  neck: [-0.15, 0.05, 0],
  shL: [-1.985, 0.282, -0.356],
  elL: [-1.268, 0.241, -0.647],
  shR: [0.769, 0.35, -0.161],
  elR: [-1.185, -0.2, 0.184],
  haR: [-0.069, -0.023, 1.692],
});
PZ.tk3 = B({
  hips: [0.3, -0.2, 0],
  pos: [0, -0.25, 0],
  spine: [0.35, 0.05, 0],
  neck: [-0.25, 0.1, 0],
  thL: [-0.9, 0.3, 0.1],
  knL: [1.2],
  anL: [-0.3],
  thR: [0.1, -0.1, -0.12],
  knR: [1.0],
  anR: [-0.7],
  shL: [-1.073, -0.59, -0.068],
  elL: [-1.34, -0.214, 0.429],
  shR: [1.178, -0.661, -0.277],
  elR: [-0.833, 0.068, 0.178],
  haR: [-0.592, -0.12, -0.124],
});
PZ.tk4 = B({
  hips: [0.4, -0.2, 0],
  pos: [0, -0.34, 0],
  spine: [0.4, 0.05, 0],
  neck: [-0.25, 0.1, 0],
  thL: [-1.15, 0.3, 0.1],
  knL: [1.45],
  anL: [-0.3],
  thR: [0, -0.1, -0.12],
  knR: [1.25],
  anR: [-0.8],
  shL: [-1.337, 0.178, -0.088],
  elL: [-0.03, -0.026, -0.016],
  shR: [0.968, -0.96, -0.472],
  elR: [-1.215, -0.305, 0.169],
  haR: [-0.194, 0.103, 0.67],
});
PZ.tl1 = B({
  hips: [0.5, -0.1, 0],
  pos: [0, -0.36, 0],
  spine: [0.45, 0.05, 0],
  chest: [0.1],
  neck: [-0.5, 0.05, 0],
  thL: [-1.3, 0.25, 0.1],
  knL: [1.5],
  anL: [-0.3],
  thR: [-0.1, -0.1, -0.12],
  knR: [1.35],
  anR: [-0.8],
  shL: [-1.432, 0.081, -0.453],
  elL: [-2.036, 0.176, -0.509],
  shR: [1.35, 0, -0.35],
  elR: [-0.9, 0.3, 0.1],
  haR: [-0.9, -0.05, 0],
});
PZ.tl2 = P({ shR: [0.877, 0.155, -0.218], elR: [-0.141, 0.474, 0.067], haR: [-1.079, -0.054, -0.013] }, PZ.tl1);
PZ.tl3 = P(
  {
    hips: [0.62, -0.1, 0],
    pos: [0, -0.45, 0],
    spine: [0.5, 0.05, 0],
    thL: [-1.5, 0.25, 0.1],
    knL: [1.75],
    anL: [-0.35],
    thR: [-0.2, -0.1, -0.12],
    knR: [1.55],
    anR: [-0.85],
    shL: [-0.904, 0.147, -0.099],
    elL: [-1.238, -0.118, -0.288],
    shR: [0.77, -0.588, -0.025],
    elR: [-0.737, -0.307, -0.353],
    haR: [-0.751, -0.054, -0.022],
  },
  PZ.tl1,
);
PZ.hu1 = P({
  spine: [-0.12],
  neck: [-0.35],
  thL: [-0.05],
  knL: [0.12],
  shL: [-0.9, 0, 0.15],
  elL: [-1.7],
  shR: [-0.35, 0, -0.5],
  elR: [-0.6],
});
PZ.hu2 = P({
  spine: [-0.3],
  chest: [-0.1],
  neck: [-0.5],
  thL: [-0.1],
  knL: [0.3],
  shL: [-1.5, 0, 0.1],
  elL: [-2],
  shR: [-0.1, 0, -0.38],
  elR: [-0.55],
  haR: [1],
});
PZ.hu3 = P({
  pos: [0, -0.35, 0],
  hips: [-0.2, 0, 0],
  spine: [0.1],
  neck: [-0.15, 0, 0.3],
  thL: [-0.9, 0, 0.08],
  knL: [1.6],
  thR: [-0.5, 0, -0.08],
  knR: [1.5],
  shL: [-0.2, 0, 0.3],
  elL: [-0.4],
  shR: [-0.2, 0, -0.3],
  elR: [-0.4],
  haR: [1.3],
});
PZ.hl2 = P({
  pos: [0, -0.7, -0.04],
  spine: [0.1],
  neck: [-0.4],
  thL: [-1.9, 0, 0.2],
  knL: [1.7],
  anL: [0.2],
  thR: [-1.6, 0, -0.2],
  knR: [1.1],
  anR: [0.2],
  shL: [-1.2, 0, 0.1],
  elL: [-2],
  shR: [-0.5, 0, -0.4],
  elR: [-0.7],
  haR: [1.3],
});
PZ.hl3 = P({
  hips: [-1.05, 0, 0],
  pos: [0, -0.72, -0.1],
  spine: [0.05],
  neck: [0.15, 0, 0.3],
  thL: [-0.8, 0, 0.2],
  knL: [1],
  thR: [-0.5, 0, -0.2],
  knR: [0.6],
  shL: [-0.3, 0, 0.7],
  elL: [-0.9],
  shR: [-0.2, 0, -0.8],
  elR: [-0.6],
  haR: [1.3],
});
// one who drags a dead man off by the shoulders, going backward
PZ.lug = P({
  hips: [0.35, 0, 0],
  pos: [0, -0.2, 0],
  spine: [0.55],
  chest: [0.15],
  neck: [-0.35],
  thL: [-0.75, 0, 0.1],
  knL: [0.95],
  anL: [-0.2],
  thR: [-0.35, 0, -0.1],
  knR: [0.95],
  anR: [-0.3],
  shL: [-1.1, 0, 0.08],
  elL: [-0.15],
  shR: [-1.1, 0, -0.08],
  elR: [-0.15],
});
CL.hush = C(1.2, [0.16, PZ.tk1, 'o'], [0.34, PZ.tk2, 'i'], [0.56, PZ.tk2], [0.92, PZ.tk3], [1.2, PZ.tk4]);
CL.hushed = C(1.2, [0.16, PZ.hu1, 'o'], [0.36, PZ.hu2, 'o'], [0.56, PZ.hu2], [0.9, PZ.hu3], [1.2, PZ.prone, 'i']);
CL.hushLow = C(1.2, [0.16, PZ.tl1, 'o'], [0.34, PZ.tl2, 'i'], [0.58, PZ.tl2], [1.05, PZ.tl3], [1.2, PZ.tl3]);
// The tallyman's throw: under the swing only how he stands (his arms are the swing's: lasso.js), then his whole side goes after the loop, his hand
// stays out after it, and if it has taken nobody he draws it in.
PZ.swings = P({
  hips: [-0.04, -0.34, 0],
  spine: [-0.07, 0.02, 0],
  chest: [-0.06, 0.04, 0],
  neck: [0.12, 0.28, 0],
  thL: [-0.42, 0.2, 0.1],
  knL: [0.38],
  thR: [0.24, -0.15, -0.12],
  knR: [0.34],
  anR: [-0.28],
  shR: [-1.9, 0, -0.5],
  elR: [-1.3],
  shL: [-0.28, 0, 0.2],
  elL: [-1.32],
});
PZ.casts = P({
  hips: [0.16, 0.34, 0],
  spine: [0.2, 0.22, -0.04],
  chest: [0.08, 0.16, 0],
  neck: [-0.34, -0.6, 0],
  shR: [-1.72, 0.1, 0.06],
  elR: [-0.12],
  haR: [0.3],
  shL: [0.12, 0, 0.34],
  elL: [-1.15],
  thL: [-0.85, 0.15, 0.08],
  knL: [0.72],
  anL: [-0.05],
  thR: [0.42, -0.15, -0.1],
  knR: [0.3],
  anR: [-0.6],
});
PZ.drawsIn = P({
  hips: [0.02, 0.1, 0],
  spine: [0.1, 0.05, 0],
  neck: [-0.02, -0.1, 0],
  shR: [-0.75, 0, -0.1],
  elR: [-1.15],
  shL: [-0.6, 0, 0.15],
  elL: [-1.2],
  thL: [-0.35, 0.1, 0.08],
  knL: [0.35],
  thR: [0.18, -0.1, -0.1],
  knR: [0.2],
  anR: [-0.2],
});
export const castClip = (w, rec) =>
  C(
    w + 0.3 + rec,
    [0.22, PZ.swings],
    [w, PZ.swings],
    [w + 0.1, PZ.casts, 'i'],
    [w + 0.42, PZ.casts],
    [w + 0.75, PZ.drawsIn],
    [w + 0.3 + rec * 0.85, PZ.drawsIn],
    [w + 0.3 + rec, PZ.guard],
  );
export function eClip(style, w, rec) {
  const W = style === 'bash' ? PZ.bw : style === 'over' ? PZ.hw : style === 'thrust' ? PZ.thw : PZ.l1w,
    Sx = style === 'bash' ? PZ.bs : style === 'over' ? PZ.hs : style === 'thrust' ? PZ.ths : PZ.l1s; // bash: the shield arm drives through (the captain's own bash poses)
  return C(w + 0.3 + rec, [w * 0.5, W], [w, W], [w + 0.1, Sx, 'i'], [w + 0.34, Sx], [w + 0.3 + rec * 0.8, PZ.guard]);
}

// How one who fights moves, enemy or ally (`steps`; owner, 23 Dec 2026: the glass army moved "top heavy", as if "their torso stays locked
// but their hips move". It did: a man going sideways round the captain was drawn running that way from the belt down, his hips turned the
// whole ninety degrees under a chest that faced ahead, and thrown over to the other side as he drifted back). `c.goX`, `c.goZ`: which way
// he goes, to his left and ahead (setLoco eases them). His hips turn only part of the way there and his chest a little after
// them, and his legs step the rest of it: out to that side and across, knees bent and the weight low between them. Ahead and straight
// back it is locoPose's own stride.
const TURNS = 0.62, // (how far the hips turn, going straight to one side)
  FOLLOW = 0.3; // (how much of that the chest goes with; his head stays on the man before him)
function stepPose(o, c, t) {
  const s = c.speedN,
    run = clamp(s, 0, 1),
    side = Math.abs(c.goX),
    A = stride(s) * (1 - 0.2 * side),
    idle = 1 - Math.min(1, s * 3),
    tk = -0.6,
    sn = Math.sin(c.phase),
    cs = Math.cos(c.phase),
    br = Math.sin(t * 1.9 + c.seed),
    c2 = Math.cos(c.phase * 2 + 0.6),
    sw = Math.sin(t * 0.8 + c.seed),
    sw2 = Math.sin(t * 1.15 + c.seed * 2),
    lean = 0.2 * run,
    h = TURNS * c.goX,
    // the way he goes, as his hips have it
    out = c.goX * Math.cos(h) - c.goZ * Math.sin(h),
    on = c.goX * Math.sin(h) + c.goZ * Math.cos(h),
    q = sn * A * tk * on, // (hips and shoulders turn against each other with the stride, less of it in a side step)
    yaw = 0.14 * q,
    tw = c.twist * 0.4,
    pi = NJ * 3;
  S(o, 'hips', lean * c.goZ, h + yaw, -lean * c.goX + c.turnLean - cs * 0.04 * A);
  o[pi + 1] = -0.02 + Math.cos(c.phase * 2) * 0.045 * A * (1 - 0.4 * side) + br * 0.012 * idle;
  S(
    o,
    'spine',
    0.05 + 0.06 * run - c.recoil * 0.35 + c.accF,
    -h * (1 - FOLLOW) * 0.55 - 0.3 * q + tw + sw * 0.05 * idle,
    cs * 0.06 * A - c.accS + sw2 * 0.03 * idle,
  );
  S(
    o,
    'chest',
    br * 0.045 * idle + c2 * 0.05 * A + c.accF * 0.5,
    -h * (1 - FOLLOW) * 0.45 - 0.22 * q + tw * 0.5,
    cs * 0.04 * A - c.accS * 0.5,
  );
  S(
    o,
    'neck',
    -0.14 * run + br * 0.015 - c2 * 0.04 * A,
    -h * FOLLOW + 0.16 * q - tw * 0.8 - sw * 0.04 * idle,
    -cs * 0.05 * A,
  );
  // (the low, wide base is for stepping round a man: straight ahead he walks upright, it goes as he runs, and where he stands his guard
  // has one of its own)
  const low = 0.24 * c.guard * Math.min(1, side * 1.3) * (1 - idle) * clamp(1.6 - 1.6 * run, 0, 1),
    drop = 0.8 * (1 - Math.cos(low));
  o[pi + 1] -= drop;
  const across = clamp((Math.abs(on) - 0.2) / 0.35, 0, 1); // (one foot goes across before the other: with no room for that, they only close up)
  for (const [th, kn, an, sd] of STEP) {
    const up = Math.max(0, sd * cs) * A, // (the foot that is off the ground: brought through under him, not kicked up behind, in a side step)
      roll = sd * sn * A * out * (sn * out < 0 ? lerp(0.1, 1, across) : 1),
      lift = 0.55 * up * side;
    S(o, th, -sd * sn * A * on - 0.14 * run - low - lift, 0, sd * (0.05 + 0.3 * low) + roll);
    S(o, kn, 0.08 + 1.6 * up * (1 - 0.35 * side) + 0.12 * run + 2 * low);
    S(o, an, -0.06 + sd * 0.28 * sn * A * on - low - 0.3 * lift, -yaw, -0.75 * roll);
  }
  arms(o, c, t, sn * on, A, run, idle);
}
const STEP = [
  ['thL', 'knL', 'anL', 1],
  ['thR', 'knR', 'anR', -1],
];

// Stride amplitude for a normalized speed.
export const stride = (s) => Math.min(1, s * 3.5) * (0.34 + 0.6 * clamp(s, 0, 1));
// The pelvis turns so each hip leads with its own leg, the shoulders turn against it, and the
// feet stay pointed down the line of travel.
export function locoPose(o, c, t) {
  o.fill(0);
  const s = c.speedN,
    run = clamp(s, 0, 1),
    A = stride(s),
    idle = 1 - Math.min(1, s * 3),
    tk = -0.6;
  const sn = Math.sin(c.phase),
    cs = Math.cos(c.phase),
    ly = c.strafeS,
    sa = c.strafe,
    br = Math.sin(t * 1.9 + c.seed),
    yaw = sn * 0.14 * A * tk;
  if (c.gown) return gownPose(o, c, t);
  if (c.steps) return stepPose(o, c, t);
  const lean = 0.2 * run,
    c2 = Math.cos(c.phase * 2 + 0.6),
    sw = Math.sin(t * 0.8 + c.seed),
    sw2 = Math.sin(t * 1.15 + c.seed * 2);
  S(o, 'hips', lean * Math.cos(sa), ly + yaw, -lean * Math.sin(sa) + c.turnLean - cs * 0.04 * A);
  const pi = NJ * 3;
  o[pi + 1] = -0.02 + Math.cos(c.phase * 2) * 0.045 * A + br * 0.012 * idle;
  S(
    o,
    'spine',
    0.05 + 0.06 * run - c.recoil * 0.35 + c.accF,
    -ly - sn * 0.3 * A * tk + c.twist + sw * 0.05 * idle,
    cs * 0.06 * A - c.accS + sw2 * 0.03 * idle,
  );
  S(
    o,
    'chest',
    br * 0.045 * idle + c2 * 0.05 * A + c.accF * 0.5,
    -sn * 0.22 * A * tk + c.twist * 0.5,
    cs * 0.04 * A - c.accS * 0.5,
  );
  S(
    o,
    'neck',
    -0.14 * run + br * 0.015 - c2 * 0.04 * A,
    sn * 0.16 * A * tk - c.twist * 0.8 - sw * 0.04 * idle,
    -cs * 0.05 * A,
  );
  S(o, 'thL', -sn * A - 0.14 * run, 0, 0.05);
  S(o, 'thR', sn * A - 0.14 * run, 0, -0.05);
  S(o, 'knL', 0.08 + A * 1.6 * Math.max(0, cs) + 0.12 * run);
  S(o, 'knR', 0.08 + A * 1.6 * Math.max(0, -cs) + 0.12 * run);
  S(o, 'anL', -0.06 + 0.28 * sn * A, -yaw);
  S(o, 'anR', -0.06 - 0.28 * sn * A, -yaw);
  arms(o, c, t, sn, A, run, idle);
  if (c.loose) loosen(o, c, A * run * (1 - 0.5 * c.guard));
}
// How somebody in a long gown walks (`gown`, extra.js; owner, 29 Dec 2026, from an audit of the clerk: he strode like a soldier in it, his
// arms held out stiff). Short steps, upright, the feet hardly off the ground and each going straight to its place: a foot that is down
// stays where it is on the ground (for the pose above only the pace is right), and his knee follows from where his foot and his hip are.
// His arms hang and swing, the one with the satchel under it hardly at all.
// `gownStep`: how long a step is, by how fast he goes, both as if he were of the usual size.
export const gownStep = (v) => Math.min(0.62, 0.3 + 0.2 * v);
const UPPER = 0.42,
  LOWER = 0.38,
  DOWN = 0.6; // (each foot is down for so much of the stride)
// where one foot is, `u` through the stride from when it comes down: how far before him, how high its ankle is, and how far the toes point down
const foot = { z: 0, y: 0, tip: 0 };
function treads(u, S, w) {
  const a = 0.52 * S, // (it comes down nearer him than it leaves the ground)
    b = a - 2 * S * DOWN,
    m = -2 * S * (1 - DOWN);
  if (u < DOWN) {
    const up = clamp((u - 0.36) / (DOWN - 0.36), 0, 1);
    foot.z = a - 2 * S * u;
    foot.tip = 0.5 * up * up - 0.2 * Math.max(0, 1 - u / 0.07);
    foot.y = 0;
  } else {
    const v = (u - DOWN) / (1 - DOWN),
      q = v * v,
      r = q * v;
    foot.z = (2 * r - 3 * q + 1) * b + (r - 2 * q + v) * m + (3 * q - 2 * r) * a + (r - q) * m;
    foot.tip = v < 0.5 ? lerp(0.5, 0.02, sstep(v * 2)) : lerp(0.02, -0.2, sstep(v * 2 - 1));
    foot.y = 0.035 * Math.sin(v * PI);
  }
  foot.tip *= w;
  foot.y = foot.y * w + (foot.tip > 0 ? 0.13 : -0.05) * Math.sin(foot.tip); // (he rolls over the ball of it, or his heel)
}
function gownPose(o, c, t) {
  const v = (c.speedN * 4.6) / c.scale,
    w = Math.min(1, v / 0.45), // (how much he is walking, and not standing)
    round = c.to ? 0 : c.stepK || 0, // (stepping round where he stands)
    step = lerp(gownStep(v), 0.1, round) * w,
    p = c.phase,
    sn = Math.sin(p),
    cs = Math.cos(p),
    ribs = Math.sin(p - 0.3),
    hand = Math.sin(p - 0.45),
    idle = 1 - w,
    br = Math.sin(t * 1.9 + c.seed),
    sw = Math.sin(t * 0.8 + c.seed),
    pi = NJ * 3,
    lean = 0.02 * w,
    yaw = -0.07 * sn * w,
    roll = -0.028 * cs * w,
    high = lerp(0.788, 0.766 + 0.012 * Math.cos(2 * p), w); // (his hip's joint over his ankles)
  S3(o, pi, -0.014 * cs * w, high - UPPER - LOWER + br * 0.004 * idle, 0);
  S(o, 'hips', lean, yaw, roll + c.turnLean);
  S(
    o,
    'spine',
    0.03 + c.accF * 0.6,
    -yaw * 0.5 + 0.05 * ribs * w + c.twist + sw * 0.04 * idle,
    -roll * 0.6 - c.accS * 0.6,
  );
  S(o, 'chest', br * 0.03 * idle, 0.06 * ribs * w + c.twist * 0.5, -roll * 0.5);
  S(o, 'neck', -0.05 + br * 0.012 * idle, -0.11 * ribs * w - yaw * 0.5 - c.twist * 0.8 - sw * 0.03 * idle, roll * 0.1);
  for (const [th, kn, an, sd] of STEP) {
    treads(((((p - (sd * PI) / 2) / (PI * 2)) % 1) + 1) % 1, step, w);
    const y = high - foot.y,
      d = Math.min(UPPER + LOWER - 0.001, Math.hypot(foot.z, y)),
      knee = PI - Math.acos((UPPER * UPPER + LOWER * LOWER - d * d) / (2 * UPPER * LOWER)),
      fore = Math.atan2(foot.z, y) + Math.acos((UPPER * UPPER + d * d - LOWER * LOWER) / (2 * UPPER * d));
    S(o, th, -fore - lean, -yaw, sd * 0.03 - roll);
    S(o, kn, knee);
    S(o, an, foot.tip + fore - knee, 0, -sd * 0.03);
  }
  const L = c.satchel ? 0.25 : 1;
  S(o, 'shL', 0.02 + 0.3 * hand * w * L + (c.satchel ? -0.02 : 0), 0, c.satchel ? 0.18 : 0.075);
  S(o, 'elL', -0.16 - 0.05 * w - 0.1 * w * L * (1 - hand) * 0.5);
  S(o, 'shR', 0.02 - 0.3 * hand * w, 0, -0.075);
  S(o, 'elR', -0.16 - 0.05 * w - 0.1 * w * (1 + hand) * 0.5);
  S(o, 'shield', -1.35);
}
function S3(o, i, x, y, z) {
  o[i] = x;
  o[i + 1] = y;
  o[i + 2] = z;
}
// The captain at a run (`loose`, player.js): his trunk is not a block that rides on his legs. Each part of him goes a little after the one
// under it: the pelvis with the legs, then the ribs, wound the other way, then the arms, which are thrown by the ribs. His shoulders dip
// over the foot he is on, and as it takes his weight he gives at the waist and comes up out of it. His head stays where it was.
function loosen(o, c, k) {
  if (k < 0.01) return;
  const p = c.phase,
    legs = Math.sin(p),
    ribs = Math.sin(p - 0.4),
    hands = Math.sin(p - 0.7),
    side = Math.cos(p - 0.25),
    give = Math.cos(p * 2 - 0.5),
    hp = NJ * 3,
    add = (j, x, y = 0, z = 0) => {
      const i = JI[j] * 3;
      o[i] += x * k;
      o[i + 1] += y * k;
      o[i + 2] += z * k;
    };
  o[hp] -= side * 0.014 * k; // (over the foot he is on)
  add('hips', 0, -legs * 0.055, -side * 0.026);
  for (const j of ['thL', 'thR']) add(j, 0, legs * 0.05);
  add('spine', give * 0.03, ribs * 0.12, side * 0.036);
  add('chest', give * 0.02, ribs * 0.12, side * 0.036);
  add('neck', -give * 0.04, -ribs * 0.2 + legs * 0.02, -side * 0.05);
  add('shR', -hands * 0.16, 0, -0.03 - give * 0.03);
  add('elR', hands * 0.16);
  add('shL', hands * 0.1, 0, 0.03 + give * 0.03);
  add('elL', -hands * 0.12);
}
// his arms as he goes, his guard laid over them, and over all of him where he stands, and his shield held up
function arms(o, c, t, sn, A, run, idle) {
  const pi = NJ * 3;
  S(o, 'shL', sn * 0.6 * A + 0.05, 0, 0.14);
  S(o, 'elL', -0.3 - 0.7 * run);
  S(o, 'shield', -1.35 - 0.3 * run);
  // (the shield hangs point-down at rest; guard poses zero this so it turns point-down across the raised forearm)
  S(o, 'shR', -sn * 0.42 * A + 0.1 + 0.2 * run, 0, -0.2 - 0.12 * run);
  S(o, 'elR', -0.4 - 0.5 * run);
  S(o, 'haR', 0.5 - 0.2 * run);
  const g = c.guard;
  if (g > 0) {
    const gw = g * (1 - 0.6 * run);
    mix(o, PZ.guard, gw, ARMS);
    addJ(o, PZ.guard, gw, TORSO);
    mix(o, PZ.guard, g * idle, LOW);
    const bb = Math.sin(t * 3.1 + c.seed);
    o[pi + 1] += bb * 0.014 * g * idle;
    o[JI.shR * 3] += bb * 0.04 * g * idle;
    o[JI.shL * 3] -= bb * 0.03 * g * idle;
    o[JI.spine * 3] += bb * 0.02 * g * idle;
  }
  if (c.blockW > 0) mix(o, PZ.block, c.blockW, UPB);
}
