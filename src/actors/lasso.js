import * as T from 'three';
import { G } from '../core/game.js';
import { PI, clamp, lerp, sstep } from '../core/util.js';
import { JI } from './rig.js';

// A rope that is swung, thrown and hauled on, and the man who does it (owner, 2 Jan 2027: "Right now it's a straight arm, straight rope and a
// spinning circle"). The cord itself, what it is made of and whom it takes, is in snare.js; here is only how it moves.
//   strand(n, r, mat)   a cord through `n` points, one thing to draw: fill `p`, and `draw()`
//   lasso(c, mat)       his whole line, from the coil in his left hand through his right, out to the knot, and round the loop:
//                       `swing(w)`, `fly(...)`, `lies(...)`, `taut(...)` lay it out, each frame, from where his hands are
//   whirling(c)         the swing: where the loop has got to, and his body under it (`over`, laid on his pose by Char.apply)
//   ropeWork(c, pose, t) whichever of the two he is at, on his pose: the swing, or `hauling`, leaning on a line somebody is on the end of
// Nothing here is a simulation: every point is worked out from where the swing has got to, so it is the same at any frame rate.

const LAY = 6, // (turns of its lay to a metre)
  SIDES = 6,
  UP = new T.Vector3(0, 1, 0);
export function strand(n, r, mat) {
  const g = new T.BufferGeometry(),
    m = new T.Mesh(g, mat),
    p = (m.p = new Float32Array(n * 3)),
    idx = [];
  for (const [k, size] of [
    ['position', 3],
    ['normal', 3],
    ['uv', 2],
  ])
    g.setAttribute(
      k,
      new T.BufferAttribute(new Float32Array(n * (SIDES + 1) * size), size).setUsage(T.DynamicDrawUsage),
    );
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < SIDES; j++) {
      const a = i * (SIDES + 1) + j,
        b = a + SIDES + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  g.setIndex(idx);
  m.castShadow = true;
  m.frustumCulled = false;
  m.addEventListener('removed', () => g.dispose());
  const t = new T.Vector3(),
    u = new T.Vector3(),
    b = new T.Vector3(),
    v = new T.Vector3();
  m.set = (i, a) => a.toArray(p, i * 3);
  m.draw = (count = n) => {
    const { position: P, normal: N, uv: V } = g.attributes;
    let long = 0;
    u.set(0.3, 0.2, 1);
    for (let i = 0; i < count; i++) {
      const a = Math.max(0, i - 1) * 3,
        c = Math.min(count - 1, i + 1) * 3,
        o = i * 3;
      t.set(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]);
      if (t.lengthSq() < 1e-10) t.copy(UP);
      t.normalize();
      // (carried along it, so that it is not wrung)
      u.addScaledVector(t, -u.dot(t));
      if (u.lengthSq() < 1e-4) u.set(t.y, t.z, t.x).addScaledVector(t, -(t.x * t.y + t.y * t.z + t.z * t.x));
      u.normalize();
      b.crossVectors(t, u);
      if (i) long += Math.hypot(p[o] - p[o - 3], p[o + 1] - p[o - 2], p[o + 2] - p[o - 1]);
      for (let j = 0; j <= SIDES; j++) {
        const f = (j / SIDES) * PI * 2,
          k = i * (SIDES + 1) + j;
        v.copy(u).multiplyScalar(Math.cos(f)).addScaledVector(b, Math.sin(f));
        N.setXYZ(k, v.x, v.y, v.z);
        P.setXYZ(k, p[o] + v.x * r, p[o + 1] + v.y * r, p[o + 2] + v.z * r);
        V.setXY(k, long * LAY, j / SIDES);
      }
    }
    P.needsUpdate = N.needsUpdate = V.needsUpdate = true;
    g.setDrawRange(0, (count - 1) * SIDES * 6);
  };
  return m;
}

// ---- the swing
const FAST = 13.5, // (radians a second at its full speed: about two turns)
  LEAD = 0.85, // how far round his hand is ahead of the rope it pulls
  ROUND = 0.12, // how wide his hand goes round (m)
  SPOKE = 0.34, // from his fist to the knot
  LONG = 1.02, // the loop, from the knot to its far end
  WIDE = 0.74;
const q0 = new T.Quaternion(),
  m0 = new T.Matrix4(),
  m1 = new T.Matrix4(),
  e0 = new T.Euler(),
  a0 = new T.Vector3(),
  a1 = new T.Vector3(),
  b0 = new T.Vector3(),
  b1 = new T.Vector3(),
  c0 = new T.Vector3();
// His right arm so that the hand is at `to` (from his shoulder, as his chest has it) and the elbow toward `pole`: into the pose `o`, `k` of the way.
function reach(o, J, to, pole, k) {
  const up = -J.elR.position.y,
    fore = -J.haR.position.y,
    d = clamp(to.length(), 0.12, (up + fore) * 0.985),
    bend = PI - Math.acos(clamp((up * up + fore * fore - d * d) / (2 * up * fore), -1, 1));
  a0.set(0, -up - fore * Math.cos(bend), fore * Math.sin(bend)).normalize();
  b0.set(0, -1, 0);
  b0.addScaledVector(a0, -b0.dot(a0)).normalize();
  a1.copy(to).normalize();
  b1.copy(pole).addScaledVector(a1, -pole.dot(a1)).normalize();
  m0.makeBasis(a0, b0, c0.crossVectors(a0, b0)).transpose();
  m1.makeBasis(a1, b1, c0.crossVectors(a1, b1)).multiply(m0);
  q0.setFromRotationMatrix(m1);
  // (blended as turns and not as angles: from hanging to over his head there is no short way in angles)
  const s = JI.shR * 3;
  qa.setFromEuler(e0.set(o[s], o[s + 1], o[s + 2])).slerp(q0, k);
  e0.setFromQuaternion(qa);
  o[s] = e0.x;
  o[s + 1] = e0.y;
  o[s + 2] = e0.z;
  o[JI.elR * 3] = lerp(o[JI.elR * 3], -bend, k);
}
const qa = new T.Quaternion(),
  to = new T.Vector3(),
  pole = new T.Vector3();
const toward = (o, j, x, y, z, k) => {
  const i = JI[j] * 3;
  o[i] = lerp(o[i], x, k);
  o[i + 1] = lerp(o[i + 1], y, k);
  o[i + 2] = lerp(o[i + 2], z, k);
};
export function whirling(c) {
  let out = null;
  const w = {
    at: 0, // where the loop has got to: 0 ahead of him, a quarter turn on it is to his left
    k: 0, // how far it is up off his side and out flat
    t: 0,
    turns: 0,
    // It begins so that, let go after `sec` seconds, it is coming forward past his right shoulder.
    begin(sec = 1) {
      w.k = w.t = 0;
      w.at = PI * 1.9;
      for (let t = 0; t < sec; t += 0.01) w.at -= 0.01 * w.rate(t);
      w.turns = Math.floor(w.at / (PI * 2));
    },
    rate: (t) => FAST * lerp(0.42, 1, sstep(clamp(t / 0.55, 0, 1))),
    // (true once in each turn, as it comes past: that is when it is heard)
    step(dt) {
      w.at += dt * w.rate(w.t + dt / 2);
      w.t += dt;
      w.k = clamp(w.t / 0.42, 0, 1);
      const n = Math.floor(w.at / (PI * 2)),
        past = n !== w.turns;
      w.turns = n;
      return past;
    },
    // His body under it: his fist goes round over his right shoulder, a little ahead of the rope; the elbow goes out and in with it; his weight and his
    // chest go round against it; and in his left hand, at his belt, is the rest of the cord.
    over(pose) {
      out ||= new Float32Array(pose.length);
      out.set(pose);
      const k = sstep(clamp(w.k * 1.25, 0, 1)),
        f = w.at + LEAD,
        s = Math.sin(f),
        z = Math.cos(f),
        wide = ROUND * (0.5 + 0.5 * k);
      to.set(-0.03 + wide * s, 0.4 + 0.025 * Math.sin(f - 0.7), 0.07 + wide * z);
      pole.set(-1, -0.25 + 0.2 * s, 0.45 + 0.35 * z);
      reach(out, c.rig.J, to, pole, k);
      toward(out, 'haR', -0.28 * z, 0, 0.34 * s, k);
      toward(out, 'shL', -0.28 + 0.05 * s, 0, 0.2 + 0.04 * z, k);
      toward(out, 'elL', -1.32 + 0.07 * z, 0, 0, k);
      toward(out, 'haL', 0, 0, 0, k);
      const add = (j, x, y, e) => {
        const i = JI[j] * 3;
        out[i] += x * k;
        out[i + 1] += y * k;
        out[i + 2] += e * k;
      };
      add('spine', -0.055 * z, 0.06 * s, 0.06 * s);
      add('chest', -0.05 * z, 0.11 * s, 0.055 * s);
      add('hips', 0, -0.03 * s, -0.025 * s);
      add('neck', 0.095 * z, -0.13 * s, -0.1 * s);
      const P = out.length - 3; // (his hips: over one foot and then the other, and down a little as it comes round before him)
      out[P] += -0.022 * s * k;
      out[P + 1] += (-0.012 + 0.012 * z) * k;
      return out;
    },
  };
  w.begin();
  return w;
}

// He leans on a line with somebody at the other end: a long pull, and his hands forward again along it.
function hauling(c, pose, time) {
  const o = c._haul || (c._haul = new Float32Array(pose.length)),
    k = clamp((c.tow?.t || 0) / 0.35, 0, 1),
    u = (time * 1.15 + c.seed) % 1,
    pull = (u < 0.62 ? sstep(u / 0.62) : 1 - sstep((u - 0.62) / 0.38)) * k;
  o.set(pose);
  const add = (j, x, y = 0) => {
    o[JI[j] * 3] += x * pull;
    o[JI[j] * 3 + 1] += y * pull;
  };
  add('spine', -0.13, -0.1);
  add('chest', -0.05, -0.08);
  add('neck', 0.14, 0.16);
  add('shR', 0.34);
  add('elR', -0.72);
  add('shL', 0.3);
  add('elL', -0.62);
  add('knL', 0.12);
  add('thL', -0.1);
  o[o.length - 2] -= 0.025 * pull;
  return o;
}

// (and out of either by degrees: a line is cut, or he is struck in the middle of his swing, from one frame to the next)
const OUT = 0.14;
export function ropeWork(c, pose, time) {
  if (c.whirl?.visible || c.tow) {
    const o = c.whirl?.visible ? c.whirl.over(pose) : hauling(c, pose, time);
    (c._rope ||= new Float32Array(pose.length)).set(o);
    c.ropeT = time;
    return o;
  }
  const k = c.ropeT == null ? 0 : 1 - (time - c.ropeT) / OUT;
  if (k <= 0) return pose;
  const o = (c._haul ||= new Float32Array(pose.length)),
    w = sstep(Math.min(1, k)),
    s = JI.shR * 3;
  for (let i = 0; i < o.length; i++) o[i] = lerp(pose[i], c._rope[i], w);
  qa.setFromEuler(e0.set(pose[s], pose[s + 1], pose[s + 2]));
  q0.setFromEuler(e0.set(c._rope[s], c._rope[s + 1], c._rope[s + 2]));
  e0.setFromQuaternion(qa.slerp(q0, w));
  o[s] = e0.x;
  o[s + 1] = e0.y;
  o[s + 2] = e0.z;
  return o;
}

// ---- the line
const TAIL = 7,
  LINE = 15,
  LOOP = 25,
  ALL = TAIL + LINE + LOOP;
const fistOf = (c, S, v) => v.set(0, -0.072 * (c.rig.size || 1), 0.012).applyMatrix4(c.rig.J['ha' + S].matrixWorld);
const L = new T.Vector3(),
  R = new T.Vector3(),
  K = new T.Vector3(),
  D = new T.Vector3(),
  S = new T.Vector3(),
  N = new T.Vector3(),
  v = new T.Vector3(),
  w0 = new T.Vector3(),
  w1 = new T.Vector3();
export function lasso(c, mat, r = 0.026) {
  const line = strand(ALL, r, mat);
  // (its points are places in the world, whatever it hangs on)
  line.matrixAutoUpdate = false;
  line.updateMatrixWorld = line.updateWorldMatrix = () => line.matrixWorld.identity();
  // `knot`: where its knot is, and `way`: the way the line comes into it
  line.knot = new T.Vector3();
  line.way = new T.Vector3(0, 0, 1);
  const hands = () => {
    c.root.updateWorldMatrix(true, false);
    c.rig.J.hips.updateWorldMatrix(false, true);
    fistOf(c, 'L', L);
    fistOf(c, 'R', R);
  };
  // from the coil in his left hand up to his right, slack, and swung out a little by it
  const tail = (x = 0, z = 0) => {
    const d = L.distanceTo(R),
      sag = clamp(1.05 - d, 0.1, 0.45) * c.scale;
    D.set(Math.sin(c.face), 0, Math.cos(c.face));
    w0.lerpVectors(L, R, 0.35);
    w0.y -= sag;
    w0.addScaledVector(D, 0.12 + z);
    w0.x += -D.z * (0.1 + x);
    w0.z += D.x * (0.1 + x);
    for (let i = 0; i < TAIL; i++) {
      const t = i / (TAIL - 1),
        s = 1 - t;
      v.copy(L)
        .multiplyScalar(s * s)
        .addScaledVector(w0, 2 * s * t)
        .addScaledVector(R, t * t);
      line.set(i, v);
    }
  };
  // From his right hand to the knot K. `sag`: how far its middle hangs under the straight (less than nothing: it bows up); `wave`: how far a
  // wave runs in it, `on` where it has got to
  const run = (sag, wave = 0, on = 0) => {
    S.subVectors(K, R).cross(UP).normalize();
    for (let i = 0; i < LINE; i++) {
      const t = (i + 1) / LINE,
        b = 4 * t * (1 - t);
      v.lerpVectors(R, K, t);
      v.y -= sag * b;
      if (wave) {
        const a = Math.sin(t * 11 - on) * wave * b;
        v.y += a;
        v.addScaledVector(S, a * 0.7);
      }
      line.set(TAIL + i, v);
    }
    line.knot.copy(K);
    line.way.subVectors(K, R).normalize();
  };
  // the loop, out from K along D: `long` and `wide`, S across it. Narrow where the knot is and round at its far end, and never quite flat (N)
  const loop = (long, wide, on, f) => {
    for (let i = 0; i < LOOP; i++) {
      const a = ((i + 1) / (LOOP + 1)) * PI * 2,
        far = (1 - Math.cos(a)) / 2,
        side = Math.sin(a) * Math.pow(far, 0.35) * 1.12;
      v.copy(K)
        .addScaledVector(D, far * long)
        .addScaledVector(S, (side * wide) / 2)
        .addScaledVector(N, 0.035 * Math.sin(a * 2 + on) * far);
      if (f) f(v, far, side);
      line.set(TAIL + LINE + i, v);
    }
  };
  // Over his head. Each place of it is as far round as the one before it, less what it trails; it goes up from his fist over his own head,
  // and its far end sinks; the loop stands a little on edge, so that it is seen to be open from beside. While he brings it up (`k`) it hangs from
  // his hand and is drawn out into the turn from there, the near end first.
  line.swing = (w) => {
    hands();
    const s0 = c.scale,
      face = c.face,
      place = (out, s, q) => {
        const k = sstep(clamp(w.k * 1.7 - 0.55 * s, 0, 1)),
          a = face + w.at - 0.62 * s - 0.16 * Math.sin(w.at * 1 + s * 2.4) * s,
          x = Math.sin(a),
          z = Math.cos(a),
          bank = 0.42 + 0.2 * Math.sin(w.at + 0.9),
          high =
            0.3 * s -
            0.13 * s * s -
            0.13 * s * Math.cos(w.at - 0.62 * s - 0.5) +
            0.035 * s * Math.sin(w.at * 2 - s * 5);
        out.set(
          R.x + (x * s + z * q * Math.cos(bank)) * s0,
          R.y + (high + q * Math.sin(bank)) * s0,
          R.z + (z * s - x * q * Math.cos(bank)) * s0,
        );
        if (k < 1) {
          w1.set(
            R.x - Math.cos(face) * (0.1 * s + q * 0.5),
            R.y - s * 0.86 * s0,
            R.z + Math.sin(face) * (0.1 * s + q * 0.5),
          );
          w1.x += Math.sin(a) * 0.22 * s;
          w1.z += Math.cos(a) * 0.22 * s;
          // (from a hand held low it is too long: it bends, and what there is too much of lies out before him on the sand)
          const up = w1.y - c.pos.y - r,
            over = (Math.hypot(up, 0.14) - up) / 2;
          w1.y += over;
          w1.x += Math.sin(face) * over * 1.3;
          w1.z += Math.cos(face) * over * 1.3;
          out.lerpVectors(w1, out, k);
          out.y = Math.max(out.y, c.pos.y + r);
        }
        return out;
      };
    tail(0.06 * Math.sin(w.at), 0.05 * Math.cos(w.at));
    for (let i = 0; i < LINE; i++) line.set(TAIL + i, place(v, (SPOKE * (i + 1)) / LINE, 0));
    line.knot.copy(v);
    line.way.copy(v).sub(R).normalize();
    for (let i = 0; i < LOOP; i++) {
      const a = ((i + 1) / (LOOP + 1)) * PI * 2,
        far = (1 - Math.cos(a)) / 2;
      place(v, SPOKE + far * LONG, (Math.sin(a) * Math.pow(far, 0.35) * 1.12 * WIDE) / 2);
      line.set(TAIL + LINE + i, v);
    }
    line.draw();
  };
  // Through the air, `u` of its way from `from` to over somebody who stands at x, z, his chest at y: its near end up at first and the line bowed
  // after it, then level over his head, and down round him.
  line.fly = (u, from, x, y, z) => {
    hands();
    tail();
    const go = Math.min(1, u / 0.86),
      fall = sstep(clamp((u - 0.84) / 0.16, 0, 1)),
      far = Math.hypot(x - from.x, z - from.z);
    D.set(x - from.x, 0, z - from.z).normalize();
    S.set(D.z, 0, -D.x);
    const long = lerp(1.05, 0.86, go) * c.scale,
      wide = lerp(0.6, 0.84, go) * c.scale,
      tip = lerp(0.42, -0.12, go) + 0.12 * Math.sin(u * 11);
    // (the middle of it)
    w0.set(
      lerp(from.x, x, go),
      lerp(from.y, y + 0.86, go) + Math.sin(PI * go) * (0.16 + 0.05 * far) - fall * 0.72,
      lerp(from.z, z, go),
    );
    D.y = Math.sin(tip);
    D.normalize();
    K.copy(w0).addScaledVector(D, -long / 2);
    N.crossVectors(S, D).negate();
    // (it turns over a little to one side and back as it goes)
    S.applyAxisAngle(D, 0.3 * Math.sin(u * 8 + 0.6) * (1 - go));
    run(lerp(-0.1, 0.22, go) * Math.min(1, R.distanceTo(K) / 3), 0.11 * (1 - 0.6 * go), u * 13);
    loop(long, wide, u * 9);
    // (for the first of it, out of the shape it was swung in, `was`)
    const k = sstep(clamp(u / 0.34, 0, 1));
    if (line.was && k < 1) {
      for (let i = TAIL * 3; i < ALL * 3; i++)
        line.p[i] = lerp(line.was[i] + (w0.getComponent(i % 3) - from.getComponent(i % 3)) * 0.8, line.p[i], k);
      line.knot.fromArray(line.p, (TAIL + LINE - 1) * 3);
      line.way
        .fromArray(line.p, (TAIL + LINE - 3) * 3)
        .sub(line.knot)
        .negate()
        .normalize();
    }
    line.draw();
  };
  // Fallen short on the sand, and drawn home over it: `u` of the way.
  line.lies = (u, x, z) => {
    hands();
    tail();
    const h = (a, b) => G.level.height(a, b) + r;
    D.set(x - R.x, 0, z - R.z);
    const far = D.length() || 1;
    D.multiplyScalar(1 / far);
    S.set(D.z, 0, -D.x);
    N.set(0, 0, 0);
    const d = Math.max(0.35, far * (1 - u) - 0.3),
      wide = lerp(0.8, 0.2, sstep(clamp(u * 2.2, 0, 1)));
    K.set(R.x + D.x * d, 0, R.z + D.z * d);
    K.y = h(K.x, K.z);
    for (let i = 0; i < LINE; i++) {
      const t = (i + 1) / LINE;
      v.lerpVectors(R, K, t);
      v.addScaledVector(S, 0.1 * Math.sin(t * 7 + 1) * (1 - t) * Math.min(1, far / 3));
      v.y = Math.max(h(v.x, v.z), lerp(R.y, K.y, 1 - (1 - t) * (1 - t) * (1 - t)));
      line.set(TAIL + i, v);
    }
    line.knot.copy(K);
    line.way.copy(D);
    loop(lerp(0.86, 1.15, u), wide, 0, (v) => {
      v.y = h(v.x, v.z);
    });
    line.draw();
  };
  // Taken, and pulled on: from his hands to a knot at `a`. `slack` (m): how far it hangs; `jerk` (0 to 1): somebody heaves against it, and it shivers.
  line.taut = (a, slack = 0, jerk = 0) => {
    hands();
    tail();
    K.copy(a);
    run(slack, 0.05 * jerk, G.time * 70);
    line.draw(TAIL + LINE);
  };
  return line;
}
