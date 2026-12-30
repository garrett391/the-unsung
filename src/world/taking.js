import * as T from 'three';
import { G } from '../core/game.js';
import { clamp, rng } from '../core/util.js';
import { toon } from '../gfx/materials.js';
import { FX } from '../gfx/fx.js';
import { taking, takes } from '../gfx/taken.js';
import { flameMat } from './flame.js';

// The seal takes the war out of the court, by its doors (30 Dec 2026; owner: "should we show things getting sucked in?"). The edge of it
// comes in from the farthest things to the doorway (gfx/taken.js): what lies there goes to light where it lies, a fire is drawn out
// toward the doors and is out as the edge comes to it, the embers in the air and the smoke over the walls are drawn in, and rags,
// splinters and bits of glass, light enough to fly, do. It is not time run back: nothing goes to where it was, and the court is left bare.
//   `const war = G.level.court;`
//   war.begin()           under a covered screen: the shaders are made there
//   war.to(front, dt)     each frame: how far from the doors the edge is
//   war.fly(dt)           after that: what is still in the air goes on in
//   war.dim(u)            the light down in the doorway: 1 as it was, 0 out
//   war.end()             all as it was before (setSite calls it as well: a chapter may be left in the middle)
const FAR = 21.5, // (nothing farther is in the picture)
  LOOSE = 38,
  TOP = 3.9; // (the hangings and the windows over the doors stay till the court is whole)
export function takingOf(war, { X, Z, ZF, lights, doorL, pane, smoke, air }) {
  const door = new T.Vector3(X(0), 0, Z(ZF - 0.4)),
    fires = [],
    lamps = lights.map((l) => ({ l, base: l.userData.base })),
    glow = { base: doorL.userData.base, pane: pane.color.clone() },
    puffs = smoke.map((p) => ({ p, was: p.position.clone() })),
    fumes = smoke[0].material,
    thick = fumes.opacity,
    far = (p) => Math.hypot(p.x - door.x, p.z - door.z);
  war.traverse((o) => {
    if (o.material === flameMat()) fires.push({ o, w: o.userData.w, h: o.userData.h });
  });

  // what is light enough to fly: a bent rag, and the same shape drawn narrow for a splinter or a sliver of glass
  const r = rng(1207),
    R = (a, b) => a + r() * (b - a),
    g = new T.PlaneGeometry(1, 1, 3, 2),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i);
    p.setXYZ(i, x + R(-0.07, 0.07), y + R(-0.1, 0.1), 0.06 * Math.sin(x * 5 + y * 3));
  }
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  const loose = new T.InstancedMesh(g, toon(0xffffff, { side: T.DoubleSide }), LOOSE),
    KINDS = [
      [0x701a1f, 0.3, 0.42],
      [0x54141a, 0.22, 0.4],
      [0x3a2a1e, 0.05, 0.62],
      [0x1f1917, 0.07, 0.44],
      [0x5fc9b8, 0.06, 0.22],
      [0x5e5344, 0.2, 0.3],
    ],
    bits = Array.from({ length: LOOSE }, (_, i) => {
      const [color, w, l] = KINDS[i % KINDS.length],
        s = R(0.8, 1.35);
      loose.setColorAt(i, new T.Color(color));
      return {
        from: new T.Vector3(X(R(-8.5, 8.5)), R(0.05, 0.12), Z(R(-10, 9))),
        turn: [R(-0.15, 0.15), R(0, 6.3), R(-0.15, 0.15)],
        spin: [R(-9, 9), R(-5, 5), R(-9, 9)],
        size: [w * s, l * s],
        up: R(0.5, 2.1),
        in: [R(-0.7, 0.7), R(0.7, 2.3)],
        early: R(2.4, 5.5),
        sp: 0,
        gone: 0,
      };
    });
  loose.frustumCulled = false;
  loose.visible = false;
  war.add(loose);
  const O = new T.Object3D(),
    to = new T.Vector3();
  const lay = (dt, front) => {
    bits.forEach((b, i) => {
      to.set(door.x + b.in[0], b.in[1], door.z - 1.6);
      const all = b.from.distanceTo(to),
        near = front - far(b.from);
      if (near < b.early) {
        b.sp += (5 + b.sp * 1.9) * dt;
        b.gone += b.sp * dt;
      }
      const u = clamp(b.gone / all, 0, 1),
        stir = b.gone ? 0 : clamp(1 - (near - b.early) / 3, 0, 1) * 0.12; // (it shivers before it goes)
      O.position.lerpVectors(b.from, to, u);
      O.position.y += b.up * Math.sin(Math.PI * Math.pow(u, 0.7)) + stir * 0.3 * r();
      O.rotation.set(
        b.turn[0] + b.spin[0] * b.gone * 0.22 + stir * (r() - 0.5) * 3,
        b.turn[1] + b.spin[1] * b.gone * 0.2,
        b.turn[2] + b.spin[2] * b.gone * 0.22 + stir * (r() - 0.5) * 3,
      );
      const k = clamp((1 - u) * 7, 0, 1);
      O.scale.set(b.size[0] * k, k, b.size[1] * k);
      O.updateMatrix();
      loose.setMatrixAt(i, O.matrix);
    });
    loose.instanceMatrix.needsUpdate = true;
  };

  let back = null,
    haze = 0;
  const me = {
    war,
    far: FAR,
    door,
    begin() {
      me.end();
      taking.door.copy(door);
      taking.front = FAR + 9;
      taking.top = TOP;
      loose.visible = true;
      haze = G.scene.fog.near;
      for (const b of bits) b.sp = b.gone = 0;
      lay(0, FAR + 9);
      back = takes(war, (o) => o.material !== pane && o !== loose); // (the dark in the doorway stays: `dim`; and what flies goes ahead of the edge, whole)
    },
    to(front, dt) {
      taking.front = front;
      const u = clamp(1 - front / FAR, 0, 1), // how much of it is done
        wind = Math.sin(Math.min(1, u * 1.25) * Math.PI) ** 0.6 || 0;
      lay(dt, front);
      for (const f of fires) {
        const near = front - far(f.o.position),
          k = clamp(near / 2.6, 0, 1);
        f.o.userData.w = Math.max(1e-3, f.w * k);
        f.o.userData.h = Math.max(1e-3, f.h * k * (1 + 0.35 * wind));
        f.o.userData.spark = near > 1;
      }
      // (the way to the doors is much the same for all of them from the middle of the court: one wind for every fire)
      flameMat().uniforms.uDraw.value.set(0, -0.25 * wind, -1.5 * wind);
      for (const { l, base } of lamps) l.userData.base = base * clamp((front - far(l.position)) / 3.5, 0, 1);
      doorL.userData.base = glow.base * (1 + 2.2 * wind);
      air.pull = u;
      if (haze) G.scene.fog.near = haze + (26 - haze) * u; // (as it is once the court is whole: level.js, applyGate)
      fumes.opacity = thick * (1 - u);
      for (const { p, was } of puffs) {
        p.position.lerpVectors(was, to.set(door.x, 6, door.z - 6), u * u * 0.8);
      }
    },
    // what is still in the air when the edge has come in
    fly(dt) {
      lay(dt, -9);
    },
    dim(u) {
      doorL.userData.base = glow.base * u;
      pane.color.copy(glow.pane).multiplyScalar(u);
    },
    end() {
      if (!back) return;
      back();
      back = null;
      loose.visible = false;
      for (const f of fires) Object.assign(f.o.userData, { w: f.w, h: f.h, spark: true });
      flameMat().uniforms.uDraw.value.set(0, 0, 0);
      for (const { l, base } of lamps) l.userData.base = base;
      me.dim(1);
      air.pull = 0;
      fumes.opacity = thick;
      for (const { p, was } of puffs) p.position.copy(was);
      taking.front = 999;
      taking.top = 99;
    },
    // light and dust off the edge as it comes in, and streaks of the air it draws with it
    shed(front, dt, streaks) {
      for (let i = 0; i < 9; i++) {
        if (Math.random() > dt * 60) continue;
        const a = (Math.random() - 0.5) * 2.9,
          d = front + Math.random() * 1.6 - 0.4,
          x = Math.sin(a) * d,
          z = Math.cos(a) * d;
        if (Math.abs(x) > 10.8 || z > 27 || d < 0.6) continue;
        const sp = 6 + Math.random() * 5,
          life = Math.min(1.5, d / sp);
        O.position.set(door.x + x, 0.1 + Math.random() * 0.9, door.z + z);
        FX.sparks.emit(O.position, 1, 0.5, i % 4 ? 0x9ff0e0 : 0xffb066, life / 0.8, {
          grav: -0.6,
          vx: (-x / d) * sp,
          vz: (-z / d) * sp,
          boost: 2.4,
        });
        if (i % 3 === 0)
          FX.dust.emit(O.position, 1, 0.3, 0x5a4a42, 0.9, { grav: -0.4, vx: (-x / d) * 5, vz: (-z / d) * 5 });
        if (i % 3 === 1)
          streaks.add(O.position, to.set(door.x + (Math.random() - 0.5), 0.6 + Math.random() * 1.8, door.z - 1), {
            color: i % 2 ? 0x9ff0e0 : 0xd8b490,
            k: 0.8,
            w: 0.05,
            len: 2.6,
            sp: 3,
            acc: 16,
          });
      }
    },
  };
  return me;
}
