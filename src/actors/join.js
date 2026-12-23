import * as T from 'three';
import { measures, place, refit } from './build.js';
import { FigureMaterial, figureShadow } from '../gfx/figure.js';
import { CLOSE, FAR, LOW, selfOf } from '../gfx/selves.js';

// One figure, one shape (Dec 2026, the graphics audit). The rig (rig.js) still says what somebody is made of piece by piece: a shape, a
// colour, a joint, a place on it. Here the pieces are joined: everything he wears becomes one skinned mesh that goes with all his joints
// at once, in one material (gfx/figure.js), and what he holds one small mesh in each hand. Drawn: three calls, and three for the shadow,
// where it was 120 to 150 and as many again.
//
// A joined shape has four selves in one index, and a mesh draws a range of it:
//   close  as it was made: for a face that fills a good part of the picture;
//   near   the same, but for the few shapes that have a middling self (`geometry.userData.mid`, an index into their own points): a head;
//   far    from rougher shapes (`userData.rough`, a shape, or `userData.far`, an index), without what is too small to see from there;
//   cast   what its shadow is drawn from: the rougher shapes again, the big ones only.
// Joined shapes are kept by what they are made of (`PLANS`): ten raiders in ten skins share one, since a colour is only a number into the
// figure's own palette. So a raider who jumps down in the middle of a fight costs next to nothing to make.
const PLANS = new Map(),
  KEEP = 14; // (how many that nobody is wearing are held on to, between one place and the next)
const TINY = 0.014,
  SMALL = 0.045; // (how big across, in metres, a piece must be to be seen from afar, and to matter to a shadow)

const I = new T.Matrix4(),
  m4 = new T.Matrix4(),
  n3 = new T.Matrix3(),
  v = new T.Vector3();

// A mesh that draws the right self of its shape: by how big it is in the picture (gfx/selves.js); and for its shadow always the third.
// (Two classes and not two functions put on a mesh, so that a copy of a sword, laid on a grave, does the same.)
const lines = [CLOSE, FAR.value];
export class Held extends T.Mesh {}
export class Worn extends T.SkinnedMesh {}
for (const { prototype: p } of [Held, Worn]) {
  p.onBeforeShadow = function () {
    this.geometry.setDrawRange(...this.geometry.userData.range.cast);
  };
  p.onBeforeRender = function (_r, _s, cam) {
    const g = this.geometry,
      { close, near, far } = g.userData.range;
    lines[1] = FAR.value;
    g.setDrawRange(...[close, near, far][selfOf(this, cam, lines)]);
  };
}

// A shape's numbers, laid out once
const plain = (g) =>
  (g.userData.plain ||= (() => {
    const p = g.attributes.position;
    if (!g.attributes.normal) g.computeVertexNormals();
    g.computeBoundingSphere();
    return {
      n: p.count,
      pos: p.array,
      nor: g.attributes.normal.array,
      uv: g.attributes.uv?.array,
      col: g.attributes.color?.array,
      tint: g.attributes.aTint?.array,
      sheet: g.attributes.aSheet?.array,
      low: g.attributes.aLow?.array,
      bone: g.attributes.skinIndex?.array,
      much: g.attributes.skinWeight?.array,
      ix: g.index ? g.index.array : Uint32Array.from({ length: p.count }, (_, i) => i),
      r: g.boundingSphere.radius,
    };
  })());

// Joined, from a list of parts (their `m`: where each lies) into one BufferGeometry. `skin`: it goes with joints; `raw`: it has a
// material of its own, and only its vertex colours are kept.
function weld(list, skin, raw) {
  // (counted first, the points and the corners of each self's triangles, so that every one of them is written straight to its place: put
  // in lists and joined afterwards, this was a third of the time it takes to make somebody)
  let n = 0;
  const many = { close: 0, near: 0, mid: 0, far: 0, cast: 0 };
  for (const q of list) {
    const a = plain(q.geo),
      { mid: m, far: f, rough } = q.geo.userData,
      b = rough && plain(rough),
      { two } = q.mat,
      r = a.r * q.m.getMaxScaleOnAxis(),
      both = two && two !== 'in' ? 2 : 1, // (the sides of it that are seen from far off too)
      sides = two ? 2 : 1,
      rougher = (b ? b.ix : f || a.ix).length;
    n += (a.n + (b ? b.n : 0)) * both + (two === 'in' ? a.n : 0);
    many[m ? 'close' : 'near'] += a.ix.length * sides;
    if (m) many.mid += m.length * sides;
    if (r > TINY) many.far += rougher * both;
    if (r > SMALL) many.cast += rougher * both;
  }
  const pos = new Float32Array(n * 3),
    nor = new Int16Array(n * 4),
    uv = raw ? null : new Float32Array(n * 2),
    tint = raw ? null : new Uint8Array(n * 4),
    map = raw ? null : new Uint8Array(n * 4),
    col = raw ? new Uint8Array(n * 4).fill(255) : null,
    bone = skin ? new Uint8Array(n * 4) : null,
    much = skin ? new Uint8Array(n * 4) : null,
    // one after another: what only the first self has, what it and the second share, what only the second has, the third, the shadow's
    c = many.close,
    e = c + many.near + many.mid,
    all = new (n > 65535 ? Uint32Array : Uint16Array)(e + many.far + many.cast),
    next = { close: 0, near: c, mid: c + many.near, far: e, cast: e + many.far }; // (where each goes on from)
  let k = 0;
  // the points of shape `s`, as part `q` has them; `back`: facing the other way, and `dim`: so much in shade
  const lay = (s, q, back, dim = 1) => {
    const e = q.m.elements,
      f = n3.getNormalMatrix(q.m).elements,
      from = k,
      sg = back ? -32767 : 32767,
      { slot, slots = [slot], coat, over = 0 } = q.mat;
    for (let i = 0; i < s.n; i++, k++) {
      const x = s.pos[i * 3],
        y = s.pos[i * 3 + 1],
        z = s.pos[i * 3 + 2];
      pos[k * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
      pos[k * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      pos[k * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const a = s.nor[i * 3],
        b = s.nor[i * 3 + 1],
        c = s.nor[i * 3 + 2];
      v.set(f[0] * a + f[3] * b + f[6] * c, f[1] * a + f[4] * b + f[7] * c, f[2] * a + f[5] * b + f[8] * c).normalize();
      if (!(v.lengthSq() > 0.5)) v.set(0, 1, 0); // (a point that faces no way at all is a broken pixel, and the glow makes a black block of it, right across the picture)
      v.multiplyScalar(sg);
      nor[k * 4] = v.x;
      nor[k * 4 + 1] = v.y;
      nor[k * 4 + 2] = v.z;
      if (raw) {
        if (s.col) for (let j = 0; j < 3; j++) col[k * 4 + j] = Math.min(255, Math.round(s.col[i * 3 + j] * 255));
      } else {
        if (s.uv && coat.layer) {
          uv[k * 2] = s.uv[i * 2];
          uv[k * 2 + 1] = s.uv[i * 2 + 1];
        }
        map[k * 4] = coat.layer + (s.sheet ? s.sheet[i] : 0);
        map[k * 4 + 1] = s.low?.[i] ? 0 : Math.min(255, over / 2);
        if (s.tint) {
          tint[k * 4] = slots[s.tint[i * 4]];
          tint[k * 4 + 1] = slots[s.tint[i * 4 + 1]];
          tint[k * 4 + 2] = s.tint[i * 4 + 2];
          tint[k * 4 + 3] = s.tint[i * 4 + 3] * dim;
        } else {
          tint[k * 4] = tint[k * 4 + 1] = slot;
          tint[k * 4 + 3] = 200 * dim;
        }
      }
      if (!skin) continue;
      if (s.bone) {
        let most = 0,
          left = 255;
        for (let j = 0; j < 4; j++) {
          bone[k * 4 + j] = q.bones[s.bone[i * 4 + j]];
          left -= much[k * 4 + j] = Math.round(s.much[i * 4 + j] * 255);
          if (s.much[i * 4 + j] > s.much[i * 4 + most]) most = j;
        }
        much[k * 4 + most] += left; // (they come to one exactly: a point a two-hundredth short is half a centimetre out of its place)
      } else {
        bone[k * 4] = q.bone;
        much[k * 4] = 255;
      }
    }
    return from;
  };
  const tris = (self, ix, from, turn) => {
    let o = next[self];
    for (let i = 0; i < ix.length; i += 3, o += 3) {
      all[o] = ix[i] + from;
      all[o + 1] = ix[i + (turn ? 2 : 1)] + from;
      all[o + 2] = ix[i + (turn ? 1 : 2)] + from;
    }
    next[self] = o;
  };
  for (const q of list) {
    const a = plain(q.geo),
      { mid: m, far: f, rough: o } = q.geo.userData,
      b = o && plain(o),
      r = a.r * q.m.getMaxScaleOnAxis(),
      turned = q.m.determinant() < 0; // (a piece mirrored is turned inside out: face it outward again)
    for (const back of q.mat.two ? [false, true] : [false]) {
      // (cloth is seen from both sides: a second one, facing the other way, so that all of him can be drawn one-sided; and the inside of a
      // plate, which stands in shade, from near by only)
      const inner = back && q.mat.two === 'in',
        from = lay(a, q, back, inner ? 0.42 : 1),
        rough = b && !inner ? lay(b, q, back) : from,
        ix = b ? b.ix : f || a.ix,
        turn = back !== turned;
      tris(m ? 'close' : 'near', a.ix, from, turn);
      if (m) tris('mid', m, from, turn);
      if (inner) continue;
      if (r > TINY) tris('far', ix, rough, turn);
      if (r > SMALL) tris('cast', ix, rough, turn);
    }
  }
  const g = new T.BufferGeometry(),
    set = (name, a, size, norm) => a && g.setAttribute(name, new T.BufferAttribute(a, size, norm));
  set('position', pos, 3);
  set('normal', nor, 4, true);
  set('uv', uv, 2);
  set('aTint', tint, 4);
  set('aMap', map, 4);
  set('color', col, 4, true);
  set('skinIndex', bone, 4);
  set('skinWeight', much, 4, true);
  g.setIndex(new T.BufferAttribute(all, 1));
  g.userData.range = {
    close: [0, c + many.near],
    near: [c, many.near + many.mid],
    far: [e, many.far],
    cast: [e + many.far, many.cast],
  };
  g.setDrawRange(...g.userData.range.near);
  if (skin)
    g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.95, 0), 2.1); // (a man in any pose, wherever a clip takes his hips)
  else g.computeBoundingSphere();
  return g;
}

// What a figure is made of, as one number: the same pieces in the same places are the same shape.
const mixer = () => {
  let a = 2166136261,
    b = 5381;
  return {
    in(x) {
      const n = Math.round(x * 8192) | 0;
      a = Math.imul(a ^ n, 16777619);
      b = (Math.imul(b, 33) + n) | 0;
      b ^= b >>> 13;
    },
    get out() {
      return a + ':' + b;
    },
  };
};

// `bones`: what moves; `held`: the joints a sword and a shield hang from, by name (each is a mesh of its own: scripts take them out of
// his hands and copy them). `parts`: the pieces, in order:
//   geo, o     the shape, and where it lies on the joint it hangs from: an Object3D, `on` that joint
//   mat        its colour: { slot, two (both its sides are seen; 'in': its inside is, from near by), coat (its painting) }; `slots` for a shape that says which of several
//              each point is (one shaded point by point, in one colour, needs none), `bones` for one that bends with several joints, and
//              `over`: how far out on him it lies, in millimetres (figure.js, OVER)
//   set        (or none) the name of a mesh of its own to be in; `raw` the material of that mesh, if it has one
// `lit`: for a mesh, by name, the one colour of it that can be lit by itself (figure.js).
// `build`: how he is built (build.js); `stiff`: the bones that carry what does not stretch with him.
// Returns the meshes by name (`body` is the one he wears) and what frees them.
export function joinFigure({ root, bones, held, parts, pal, rim, lit = {}, build, stiff = [] }) {
  root.updateMatrixWorld(true);
  const index = new Map(bones.map((b, i) => [b, i])),
    hands = new Map(Object.entries(held).map(([name, j]) => [j, name])),
    sets = new Map(),
    mix = mixer();
  for (const b of bones) for (const i of [12, 13, 14]) mix.in(b.matrixWorld.elements[i]);
  for (const p of parts) {
    let j = p.on;
    while (!index.has(j) && !hands.has(j)) j = j.parent;
    const hand = hands.get(j),
      name = p.set || hand || 'body',
      { slot = 0, slots, two, coat, over = 0, bones: with_ } = p.mat;
    p.bone = hand ? -1 : index.get(j);
    p.bones = with_?.map((b) => index.get(b));
    p.o.updateMatrix();
    p.m = new T.Matrix4().multiplyMatrices(p.on.matrixWorld, p.o.matrix);
    if (!sets.has(name)) sets.set(name, { name, on: hand ? j : null, raw: p.raw, list: [], n: sets.size });
    sets.get(name).list.push(p);
    for (const x of [
      p.geo.id,
      p.bone,
      sets.get(name).n,
      slot,
      two === 'in' ? 2 : two ? 1 : 0,
      coat ? coat.layer : -1,
      over,
    ])
      mix.in(x);
    for (let i = 0; i < 16; i++) if ((i & 3) !== 3) mix.in(p.m.elements[i]);
    for (const x of slots || []) mix.in(x);
    for (const x of p.bones || []) mix.in(x);
  }
  for (const x of build ? measures(build) : []) mix.in(x);
  const key = mix.out;
  let plan = PLANS.get(key);
  if (plan) PLANS.delete(key);
  else {
    plan = { key, worn: 0, inv: null, moves: null, geo: new Map() };
    for (const { name, on, raw, list } of sets.values()) {
      if (on) {
        m4.copy(on.matrixWorld).invert();
        for (const p of list) p.m.premultiply(m4);
      }
      plan.geo.set(name, weld(list, !on, !!raw));
    }
    if (build) {
      const worn = [...sets.values()].filter((s) => !s.on).map((s) => plan.geo.get(s.name));
      plan.moves = refit(build, bones, stiff, worn);
    }
  }
  if (plan.moves) {
    place(bones, plan.moves);
    root.updateMatrixWorld(true);
  }
  plan.inv ||= bones.map((b) => b.matrixWorld.clone().invert());
  PLANS.set(key, plan); // (last used, last in the list)
  plan.worn++;
  const skel = new T.Skeleton(bones, plan.inv),
    meshes = {};
  for (const { name, on, raw } of sets.values()) {
    const g = plan.geo.get(name),
      mat = raw || new FigureMaterial(pal, rim, lit[name]),
      m = (meshes[name] = on ? new Held(g, mat) : new Worn(g, mat));
    if (!on) {
      m.bind(skel, I);
      m.boundingSphere = g.boundingSphere;
      m.customDepthMaterial = figureShadow();
    }
    m.castShadow = !!mat.isMeshToonMaterial;
    m.renderOrder = -1; // (before the land: what he covers of it is then never worked out)
    (on || root).add(m);
  }
  return {
    meshes,
    skel: {
      dispose() {
        skel.dispose();
        if (plan) plan.worn--;
        plan = null;
      },
    },
  };
}

// Forget the shapes nobody wears any more, but for the last few (between one place and the next: resetWorld in main.js).
export function trimFigures() {
  const idle = [...PLANS.values()].filter((p) => p.worn <= 0);
  for (const p of idle.slice(0, Math.max(0, idle.length - KEEP))) {
    PLANS.delete(p.key);
    for (const g of p.geo.values()) g.dispose();
  }
}

// A joined shape without its first self, nor the points that only that one has: about a third of the whole.
const lean = (g) => {
  const { near, far, cast } = g.userData.range,
    from = near[0], // (the triangles that only the first self has lie before all the others: `weld`)
    ix = g.index.array.subarray(from),
    to = new Int32Array(g.attributes.position.count).fill(-1),
    used = [],
    out = new T.BufferGeometry();
  for (const i of ix) if (to[i] < 0) to[i] = used.push(i) - 1;
  for (const [name, { array, itemSize: n, normalized }] of Object.entries(g.attributes)) {
    const a = new array.constructor(used.length * n);
    used.forEach((i, k) => {
      for (let j = 0; j < n; j++) a[k * n + j] = array[i * n + j];
    });
    out.setAttribute(name, new T.BufferAttribute(a, n, normalized));
  }
  out.setIndex(
    new T.BufferAttribute(
      (used.length > 65535 ? Uint32Array : Uint16Array).from(ix, (i) => to[i]),
      1,
    ),
  );
  out.userData.range = Object.fromEntries(
    Object.entries({ close: near, near, far, cast }).map(([self, [at, n]]) => [self, [at - from, n]]),
  );
  return out;
};

// A joined figure as it stands now, as shapes that will never move again: every point put where its joints have it. One mesh to each of
// his, in the space of `root`. `afar`: he is only ever seen from as far as people are in play, or farther (the dead on a floor): he has no
// self for a close shot, which is most of what there is to hold of him. `stands`: he is on his feet, and does not lie on the ground.
export function setStill(root, afar, stands) {
  root.updateMatrixWorld(true);
  const out = [],
    inv = new T.Matrix4().copy(root.matrixWorld).invert(),
    a = new T.Vector3(),
    c = new T.Vector3();
  root.traverse((m) => {
    if (!m.isMesh) return;
    const g = afar && m.geometry.userData.range ? lean(m.geometry) : m.geometry.clone(),
      { position: p, normal: n, skinIndex: si, skinWeight: sw } = g.attributes;
    if (m.isSkinnedMesh) {
      const B = m.skeleton.bones.map((b, i) =>
          new T.Matrix4().multiplyMatrices(inv, b.matrixWorld).multiply(m.skeleton.boneInverses[i]),
        ),
        N = B.map((b) => new T.Matrix3().getNormalMatrix(b));
      for (let i = 0; i < p.count; i++) {
        a.set(0, 0, 0);
        c.set(0, 0, 0);
        for (let k = 0; k < 4; k++) {
          const w = sw.getComponent(i, k),
            j = si.getComponent(i, k);
          if (!w) continue;
          a.addScaledVector(v.fromBufferAttribute(p, i).applyMatrix4(B[j]), w);
          c.addScaledVector(v.fromBufferAttribute(n, i).applyMatrix3(N[j]), w);
        }
        c.normalize();
        p.setXYZ(i, a.x, a.y, a.z);
        n.setXYZ(i, c.x, c.y, c.z);
      }
      g.deleteAttribute('skinIndex');
      g.deleteAttribute('skinWeight');
    } else g.applyMatrix4(m4.multiplyMatrices(inv, m.matrixWorld));
    g.computeBoundingSphere();
    if (!stands) {
      g.userData = { ...g.userData, low: true }; // (its own: a shape that is cloned shares what it notes with the first, who may be up and about)
      m.material.far = LOW; // (gfx/selves.js)
    }
    out.push(new (g.userData.range ? Held : T.Mesh)(g, m.material));
  });
  return out;
}

// The triangles of a still shape dealt out into two, which share its points: those for which `first(i, j, k)` holds (its three points), and the rest.
export function deal(g, first) {
  const ix = g.index.array,
    out = [0, 1].map(() => ({ ix: [], range: {} }));
  for (const [self, [from, n]] of Object.entries(g.userData.range)) {
    for (const o of out) o.range[self] = [o.ix.length, 0];
    for (let i = from; i < from + n; i += 3)
      out[first(ix[i], ix[i + 1], ix[i + 2]) ? 0 : 1].ix.push(ix[i], ix[i + 1], ix[i + 2]);
    for (const o of out) o.range[self][1] = o.ix.length - o.range[self][0];
  }
  return out.map((o) => {
    const b = new T.BufferGeometry();
    for (const [k, a] of Object.entries(g.attributes)) b.setAttribute(k, a);
    b.setIndex(new T.BufferAttribute(ix instanceof Uint32Array ? new Uint32Array(o.ix) : new Uint16Array(o.ix), 1));
    b.userData.range = o.range;
    b.boundingSphere = g.boundingSphere;
    return b;
  });
}
