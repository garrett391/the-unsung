import * as T from 'three';
import { G } from '../core/game.js';

// Air drawn to a place, seen by what light and dust it carries: thin streaks that start slowly and go quicker and quicker, longer as they
// do. One thing to draw for all of them (30 Dec 2026).
//   `const air = draught();`          the streaks (there is one lot in the game; whoever asks has it empty)
//   air.add(from, to, { color, k, w, len, sp, acc, end })   `sp`, `acc`: how fast it starts, and gains; `end`: how near `to` it stops
//   air.behind(piece, { ... })       one behind something that flies (`glassPiece`, fx.js), until it is gone
//   air.step(dt)                      each frame
const N = 110,
  X = new T.Vector3(),
  Y = new T.Vector3(),
  Zz = new T.Vector3(),
  P = new T.Vector3(),
  M = new T.Matrix4(),
  C = new T.Color(),
  NONE = new T.Matrix4().makeScale(0, 0, 0);
let one = null;
const make = () => {
  // a sheet from its tail (y 0) to its head (y 1), lit along the middle and most of all near the head
  const g = new T.BufferGeometry(),
    pos = [],
    col = [],
    idx = [],
    rows = [
      [0, 0],
      [0.45, 0.35],
      [0.9, 1],
      [1, 0],
    ];
  for (const [y, k] of rows)
    for (const x of [-0.5, 0, 0.5]) {
      pos.push(x, y, 0);
      const c = x ? 0 : k;
      col.push(c, c, c);
    }
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < 2; i++) {
      const a = j * 3 + i;
      idx.push(a, a + 1, a + 4, a, a + 4, a + 3);
    }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const mesh = new T.InstancedMesh(
    g,
    new T.MeshBasicMaterial({
      vertexColors: true,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      fog: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
    N,
  );
  mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  mesh.frustumCulled = false;
  const all = Array.from({ length: N }, () => ({
    on: false,
    p: new T.Vector3(),
    to: new T.Vector3(),
    c: new T.Color(),
  }));
  let at = 0;
  return {
    mesh,
    clear() {
      all.forEach((s, i) => {
        s.on = false;
        mesh.setMatrixAt(i, NONE);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    add(from, to, { color = 0x9ff0e0, k = 1, w = 0.03, len = 1.6, sp = 0.6, acc = 14, end = 0.2 } = {}) {
      const s = all[(at = (at + 1) % N)];
      s.on = true;
      s.p.copy(from);
      s.to.copy(to);
      s.c.set(color).multiplyScalar(k);
      Object.assign(s, { w, len, sp, acc, end, gone: 0, t: 0, piece: null });
    },
    behind(piece, o) {
      this.add(piece.position, piece.position, o);
      all[at].piece = piece;
    },
    step(dt) {
      const eye = G.camera.position;
      for (let i = 0; i < N; i++) {
        const s = all[i];
        if (!s.on) continue;
        s.t += dt;
        if (s.piece) {
          s.p.copy(s.piece.position);
          Y.copy(s.piece.userData.v);
          s.sp = Y.length();
          s.to.copy(s.p).add(Y);
        } else s.sp += s.acc * dt;
        Y.subVectors(s.to, s.p);
        const left = Y.length();
        if (s.piece ? !s.piece.parent || !left : left <= s.end + s.sp * dt) {
          s.on = false;
          mesh.setMatrixAt(i, NONE);
          continue;
        }
        Y.multiplyScalar(1 / left);
        if (!s.piece) s.p.addScaledVector(Y, s.sp * dt);
        s.gone += s.sp * dt;
        const l = Math.min(s.len, s.gone, 0.1 + s.sp * 0.13);
        X.crossVectors(Y, P.subVectors(eye, s.p)).normalize();
        Zz.crossVectors(X, Y);
        M.makeBasis(X.multiplyScalar(s.w), P.copy(Y).multiplyScalar(l), Zz);
        M.setPosition(s.p.x - Y.x * l, s.p.y - Y.y * l, s.p.z - Y.z * l);
        mesh.setMatrixAt(i, M);
        mesh.setColorAt(i, C.copy(s.c).multiplyScalar(Math.min(1, s.t * 5)));
      }
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    },
  };
};
export const draught = () => {
  one ||= make();
  one.clear();
  G.prop(one.mesh); // (resetWorld takes it out)
  return one;
};
