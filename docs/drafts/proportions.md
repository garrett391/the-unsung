# Proportions: a draft, for the owner to pick from (23 Dec 2026)

Not in the game. The owner: the captain is thin in some places and long in others, his head perhaps too long or thin, his crest should be thicker; and, from a second reader, thicker limbs, bigger boots, broad knights and bosses, and each kind of person its own build. He asked for stills to pick from first. Five sheets were sent to him: bodies A (as now), B (limbs +10% only), C (`k` 0.6 below), D (`k` 1); crests 1 (as now), 2 (`brush: [0.031]`), 3 (`brush: [0.044, 1.08]`).

How: `refit` moves every point and joint of a figure once, as his pieces are joined (`joinFigure`), so no clip is touched and nothing more is drawn. Made against commit `3f7d657`. To delete once built.

## The builds

```js
window.FIT = {
  now: null,
  B: { upper: 1.1, fore: 1.1, thigh: 1.1, calf: 1.1, foot: [1.1, 1, 1.08] },
  C: { head: [1.05, 0.9, 1.0], neck: -0.03, sh: 0.03, chest: 1.1, waist: 1.03, hips: 1.05, upper: 1.18, fore: 1.2, hand: 1.08, thigh: 1.14, calf: 1.16, foot: [1.18, 1.05, 1.12], legs: 0.01 },
  D: { head: [1.07, 0.88, 1.0], neck: -0.045, sh: 0.055, chest: 1.2, waist: 1.08, hips: 1.1, upper: 1.32, fore: 1.32, hand: 1.14, thigh: 1.24, calf: 1.28, foot: [1.28, 1.1, 1.18], legs: 0.02 },
};
const X = (d, k) => { const f = {}; for (const [n, v] of Object.entries(d)) f[n] = ['neck', 'sh', 'legs', 'arm'].includes(n) ? v * k : Array.isArray(v) ? v.map((x) => 1 + (x - 1) * k) : 1 + (v - 1) * k; return f; };
// what each kind of person is at its fullest (k = 1); C is about six tenths of it
const FULLBUILD = window.FULLBUILD = {
  elite: { head: [1.08, 0.855, 1], neck: -0.045, sh: 0.055, chest: 1.2, waist: 1.08, hips: 1.1, upper: 1.32, fore: 1.32, hand: 1.14, thigh: 1.24, calf: 1.28, foot: [1.28, 1.1, 1.18], legs: 0.02 },
  boss: { head: [1.09, 0.86, 1.02], neck: -0.05, sh: 0.085, chest: 1.32, waist: 1.1, hips: 1.14, upper: 1.4, fore: 1.42, hand: 1.2, thigh: 1.26, calf: 1.3, foot: [1.3, 1.1, 1.2], legs: 0.025 },
  line: { head: [1.07, 0.87, 1], neck: -0.04, sh: 0.035, chest: 1.13, waist: 1.08, hips: 1.08, upper: 1.24, fore: 1.26, hand: 1.1, thigh: 1.22, calf: 1.26, foot: [1.25, 1.1, 1.16], legs: 0.015 },
  bare: { head: [1.04, 0.95, 1], neck: -0.035, sh: 0.035, chest: 1.13, waist: 1.08, hips: 1.08, upper: 1.24, fore: 1.26, hand: 1.1, thigh: 1.22, calf: 1.26, foot: [1.25, 1.1, 1.16], legs: 0.015 },
  woman: { head: [1.02, 0.96, 1], neck: -0.025, sh: 0.015, chest: 1.05, waist: 1.02, hips: 1.08, upper: 1.15, fore: 1.2, hand: 1.04, thigh: 1.2, calf: 1.2, foot: [1.16, 1.05, 1.1], legs: 0.012 },
  lean: { head: [1.02, 0.94, 1], neck: -0.03, sh: 0.018, chest: 1.05, waist: 0.98, hips: 1.02, upper: 1.16, fore: 1.24, hand: 1.1, thigh: 1.16, calf: 1.14, foot: [1.2, 1.05, 1.12], legs: 0.012 },
  heavy: { head: [1.07, 0.88, 1], neck: -0.05, sh: 0.075, chest: 1.3, waist: 1.24, hips: 1.18, upper: 1.4, fore: 1.42, hand: 1.24, thigh: 1.32, calf: 1.32, foot: [1.32, 1.1, 1.2], legs: 0.03 },
  boy: { head: [1.03, 0.99, 1], neck: -0.025, sh: 0.005, chest: 1.0, waist: 1.0, hips: 1.0, upper: 1.1, fore: 1.12, hand: 1.06, thigh: 1.1, calf: 1.1, foot: [1.15, 1.05, 1.1], legs: 0.005 },
};
window.fitOf = (kind, k) => (k ? X(FULLBUILD[kind], k) : null);

// a look at strength k: his build, and for the great ones a fuller plate on the shoulder
window.at = (who, kind, k, more) => { const l = typeof who === 'string' ? WHO[who]() : who; return { ...l, ...(k ? { fit: fitOf(kind, k), pads: (l.pads || 1) * (kind === 'elite' ? 1 + 0.18 * k : kind === 'boss' ? 1 + 0.26 * k : kind === 'heavy' ? 1 + 0.1 * k : 1) } : {}), ...more }; };
```

## The change

```diff
diff --git a/src/actors/dress.js bsrc/actors/dress.js
index e93b914..fa23357 100644
--- a/src/actors/dress.js
+++ bsrc/actors/dress.js
@@ -515,7 +515,7 @@ export function closedHelm(k, { mEye }) {
   if (!o.only && new T.Color(o.eye || 0).getHSL({}).l > 0.12) mk(eyesG(), { ...mEye, up: 6 }, neck);
   if (o.plume)
     mk(
-      crestG(),
+      crestG(...(o.brush || [])),
       { ...worn('hair', slot(new T.Color(o.plume).multiplyScalar(1.5))), two: true, up: 4 },
       neck,
       0,
diff --git a/src/actors/headwear.js bsrc/actors/headwear.js
index e6018db..cf1a700 100644
--- a/src/actors/headwear.js
+++ bsrc/actors/headwear.js
@@ -361,9 +361,11 @@ const fanG = () =>
       c: lerp(0.56, 1.1, sm(-0.06, 1, k)) * (0.84 + 0.26 * rag(u * 1.7)),
     };
   });
-export const crestG = () =>
-  sheet('crest', [34, 6], [12, 2], (u, v) => {
-    const [d, k] = BRUSH[Math.round(v * 6)],
+const FULL = (w) => [[w * 0.62, -0.06], [w * 0.95, 0.42], [w * 0.8, 0.86], [0, 1], [-w * 0.8, 0.86], [-w * 0.95, 0.42], [-w * 0.62, -0.06]];
+export const crestG = (w = 0, hi = 1) =>
+  sheet('crest' + w + hi, [34, 6], [12, 2], (u, v) => {
+    const [d0, k] = (w ? FULL(w) : BRUSH)[Math.round(v * 6)],
+      d = d0 * (w ? lerp(0.72, 1, sm(0, 0.25, u)) * (1 + 0.1 * (rag(u * 1.3 + (v > 0.5 ? 0.37 : 0)) - 0.5)) : 1),
       q = Math.min(u * 1.12 + 0.1, 0.93), // (along the bowl from over the brow, and what is past its end hangs)
       on = Math.max(0, u * 1.12 + 0.1 - 0.93) / 0.29,
       [z, y] = crest(q),
@@ -372,7 +374,7 @@ export const crestG = () =>
       l = Math.hypot(z1 - z0, y1 - y0),
       h =
         k *
-        lerp(0.046, 0.088, sm(0, 0.42, u)) *
+        hi * lerp(0.046, 0.088, sm(0, 0.42, u)) *
         lerp(1, 0.7, sm(0.75, 1, u)) *
         lerp(1, 0.9 + 0.17 * rag(u), sm(0.6, 1, k)),
       back = Math.max(0, k) ** 1.6 * 0.03 * sm(0, 0.3, u); // (swept back)
@@ -778,5 +780,5 @@ export function headwear(o, { mk: put, M, also, neck, chest, mA, mT, mD, mHair }
     }
   }
   if (o.rank) mk(fanG(), on(M(o.rank, { map: 'hair', side: two }), 4), all);
-  if (o.plume) mk(crestG(), on(M(o.plume, { map: 'hair', side: two }), 4), all);
+  if (o.plume) mk(crestG(...(o.brush || [])), on(M(o.plume, { map: 'hair', side: two }), 4), all);
 }
diff --git a/src/actors/join.js bsrc/actors/join.js
index c3d9384..39a31f9 100644
--- a/src/actors/join.js
+++ bsrc/actors/join.js
@@ -1,4 +1,5 @@
 import * as T from 'three';
+import { refit } from './refit.js';
 import { FAR, FigureMaterial, figureShadow } from '../gfx/figure.js';
 
 // One figure, one shape (Dec 2026, the graphics audit). The rig (rig.js) still says what somebody is made of piece by piece: a shape, a
@@ -230,7 +231,7 @@ const mixer = () => {
 //   set        (or none) the name of a mesh of its own to be in; `raw` the material of that mesh, if it has one
 // `lit`: for a mesh, by name, the one colour of it that can be lit by itself (figure.js).
 // Returns the meshes by name (`body` is the one he wears) and what frees them.
-export function joinFigure({ root, bones, held, parts, pal, rim, lit = {} }) {
+export function joinFigure({ root, bones, held, parts, pal, rim, lit = {}, fit }) {
   root.updateMatrixWorld(true);
   const index = new Map(bones.map((b, i) => [b, i])),
     hands = new Map(Object.entries(held).map(([name, j]) => [j, name])),
@@ -263,7 +264,7 @@ export function joinFigure({ root, bones, held, parts, pal, rim, lit = {} }) {
     for (const x of slots || []) mix.in(x);
     for (const x of p.bones || []) mix.in(x);
   }
-  const key = mix.out;
+  const key = mix.out + JSON.stringify(fit || 0);
   let plan = PLANS.get(key);
   if (plan) PLANS.delete(key);
   else {
@@ -278,6 +279,12 @@ export function joinFigure({ root, bones, held, parts, pal, rim, lit = {} }) {
   }
   PLANS.set(key, plan); // (last used, last in the list)
   plan.worn++;
+  if (fit) {
+    const go = refit(root, bones, fit, plan.fitted ? [] : [...sets.values()].filter((s) => !s.on).map((s) => plan.geo.get(s.name)));
+    go();
+    plan.fitted = true;
+    plan.inv = bones.map((b) => b.matrixWorld.clone().invert());
+  }
   const skel = new T.Skeleton(bones, plan.inv),
     meshes = {};
   for (const { name, on, raw } of sets.values()) {
diff --git asrc/actors/refit.js bsrc/actors/refit.js
new file mode 100644
index 0000000..1f2bbfc
--- /dev/null
+++ bsrc/actors/refit.js
@@ -0,0 +1,51 @@
+import { JN } from './rig.js';
+// Proportions, laid over a figure as his pieces are joined: where every point and joint of him goes, by which joint it is of.
+const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
+const lerp = (a, b, k) => a + (b - a) * k;
+const NONE = { head: [1, 1, 1], neck: 0, sh: 0, chest: 1, waist: 1, hips: 1, upper: 1, fore: 1, hand: 1, thigh: 1, calf: 1, foot: [1, 1, 1], legs: 0, arm: 0 };
+export function refit(root, bones, fit, geos) {
+  const F = { ...NONE, ...fit }, name = new Map(), at = new Map();
+  root.updateMatrixWorld(true);
+  bones.forEach((b, i) => { if (i < JN.length && JN[i] !== 'shield') name.set(b, JN[i]); });
+  const of = (b) => { let j = b.isBetween && b.of ? b.of : b; while (j && !name.has(j)) j = j.parent; return j ? name.get(j) : 'hips'; };
+  const J = {};
+  for (const [b, n] of name) { const e = b.matrixWorld.elements; J[n] = [e[12], e[13], e[14]]; }
+  const trunk = (y) => { const h = y - J.hips[1], k = h < 0.13 ? lerp(F.hips, F.waist, sm(-0.02, 0.13, h)) : lerp(F.waist, F.chest, sm(0.16, 0.4, h)); return lerp(k, 1, sm(0.57, 0.66, h)); };
+  const map = (n, [x, y, z]) => {
+    const s = n.endsWith('L') ? 1 : -1, part = n.slice(0, 2);
+    if (n === 'neck') { const N = J.neck; return [N[0] + (x - N[0]) * F.head[0], N[1] + F.neck + (y - N[1]) * F.head[1], N[2] + (z - N[2]) * F.head[2]]; }
+    if (part === 'sh' || part === 'el' || part === 'ha') {
+      const X = J['sh' + n.slice(-1)][0], e = J['el' + n.slice(-1)][1], w = J['ha' + n.slice(-1)][1], top = J['sh' + n.slice(-1)][1];
+      const dn = -F.arm * Math.min(1, Math.max(0, (top - y) / (top - w)));
+      if (part === 'ha') return [X + s * F.sh + (x - X) * F.hand, w - F.arm + (y - w) * F.hand, z * F.hand];
+      const g = lerp(F.upper, lerp(F.fore, F.hand, sm(w + 0.05, w - 0.01, y)), sm(e + 0.05, e - 0.05, y));
+      return [X + s * F.sh + (x - X) * g, y + dn, z * g];
+    }
+    if (part === 'th' || part === 'kn' || part === 'an') {
+      const X = J['th' + n.slice(-1)][0], k = J['kn' + n.slice(-1)][1], a = J['an' + n.slice(-1)][1];
+      if (part === 'an') return [X + s * F.legs + (x - X) * F.foot[0], a + (y - a) * (y < a ? 1 : F.foot[1]), J['an' + n.slice(-1)][2] + (z - J['an' + n.slice(-1)][2]) * F.foot[2]];
+      const g = lerp(F.thigh, lerp(F.calf, F.foot[0], sm(a + 0.08, a, y)), sm(k + 0.06, k - 0.06, y));
+      return [X + s * F.legs + (x - X) * g, y, z * g];
+    }
+    const k = trunk(y);
+    return [x * k, y, z * (1 + (k - 1) * 0.7)];
+  };
+  const names = bones.map(of);
+  bones.forEach((b, i) => { const e = b.matrixWorld.elements; at.set(b, map(names[i], [e[12], e[13], e[14]])); });
+  for (const g of geos) {
+    const p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
+    for (let i = 0; i < p.count; i++) {
+      const q = [p.getX(i), p.getY(i), p.getZ(i)], r = [0, 0, 0];
+      for (let j = 0; j < 4; j++) { const w = sw.array[i * 4 + j] / 255; if (!w) continue; const m = map(names[si.array[i * 4 + j]], q); r[0] += w * m[0]; r[1] += w * m[1]; r[2] += w * m[2]; }
+      p.setXYZ(i, ...r);
+    }
+  }
+  return () => {
+    // the joints to their new places (none is turned as he is made but the scabbard, which nothing hangs from)
+    const v = (b) => at.get(b) || [b.matrixWorld.elements[12], b.matrixWorld.elements[13], b.matrixWorld.elements[14]];
+    const old = new Map(bones.map((b) => [b, b.matrixWorld.elements.slice(12, 15)]));
+    for (const b of bones) { const q = at.get(b), P = b.parent, pn = at.get(P) || [P.matrixWorld.elements[12], P.matrixWorld.elements[13], P.matrixWorld.elements[14]]; b.userData.to = [q[0] - pn[0], q[1] - pn[1], q[2] - pn[2]]; }
+    for (const b of bones) b.position.set(...b.userData.to);
+    root.updateMatrixWorld(true);
+  };
+}
diff --git a/src/actors/rig.js bsrc/actors/rig.js
index 1e75498..81e50d1 100644
--- a/src/actors/rig.js
+++ bsrc/actors/rig.js
@@ -484,6 +484,7 @@ export function buildHumanoid(o) {
       pal,
       rim: o.rim == null ? 0x1c2a55 : o.rim,
       lit: { sword: mEdge.slot, shield: worn?.shield?.slot },
+      fit: o.fit,
     }),
     { meshes } = joined;
   for (const m of Object.values(meshes)) if (m.material.emissive) mats.push(m.material);
```
