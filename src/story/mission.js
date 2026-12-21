import * as T from 'three';
import { cord, loopOf, tally, whirlOf } from '../actors/snare.js';
import { G } from '../core/game.js';
import { SFX, stopMusic, playMusic, preloadMusic, forgetMusic, musicVol } from '../core/audio.js';
import { PI, rnd, lerp, clamp, wrap } from '../core/util.js';
import { ui } from '../ui/hud.js';
import { cam } from '../world/camera.js';
import { MOUTH, RING, WAY, OBSTACLES, steer } from '../world/level.js';
import { HALLS } from '../world/halls.js';
import { FORE } from '../world/forecourt.js';
import { FRONT } from '../world/front.js';
import { WASH, WAGONS, CASKS, WAREA, JUMP } from '../world/wash.js';
import { HOLLOW, HAREA, HDOOR, glassMan, glassClimb, onTrack } from '../world/hollow.js';
import { TENTS, TFIRE, GFIRE, STAKE, RIM, SALT, mouth } from '../world/tents.js';
import { PZ, C, P as pose, eClip } from '../actors/anim.js';
import { FX, shock, clearBlood, blood, beam, breakGlass, glassPiece, clearGlass, poof } from '../gfx/fx.js';
import { coarse, opts } from '../core/input.js';
import { makeStretchers } from './stretchers.js';
import { CL } from '../actors/anim.js';
import { Extra } from '../actors/extra.js';
import { JI, JN } from '../actors/rig.js';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { javelinMesh } from '../actors/missile.js';
import { toon } from '../gfx/materials.js';
import { LOOKS, TYPES, ATK, SQUAD, FACES } from '../actors/data.js';

// The campaign, as a list of stages: the prologue (the forecourt, the halls, the Glass Door, the walk back up, the road,
// the waystation, the muster), then the frontier (patrol, beacon, picket), the lost caravan and the tracks north, where Book One ends. Stage names are what saves store, so don't rename a checkpoint. A stage's run() is its script. setup() puts
// the world in the state the stage expects and is only used when starting there
// (first load, or retrying from a checkpoint).
export const STAGES = [];
const stage = (name, o) => STAGES.push({ name, ...o });
// The first night at the ruins ('intro' to 'dawn', the old proof of concept) is out of the campaign (director's audit, Dec 2026,
// item 5): Book One ends at the tracks north. Its stages are kept here, unplayed, for Book Two to rewrite (the Narrows, the
// stretchers, the hold). A save that points into one of them continues at 'tracks' (main.js).
export const LATER = [];
const later = (name, o) => LATER.push({ name, ...o });
const TAP = coarse ? 'TAP TO CONTINUE' : 'CLICK OR PRESS SPACE';
const live = () => G.enemies.filter((e) => !e.dead).length;
const breach = () => [rnd(-2.6, 2.6), rnd(29, 36)]; // out on the raiders' road, beyond the wall
const east = () => [rnd(22, 26), rnd(-4, -2)];
// Act I's music ("Beneath the Flagstones"): whatever is playing fades out, then it fades in and loops
// through the night. Every Act I stage asks for it, so a retry or CONTINUE has it too; asking while it plays does nothing.
// The lost caravan's own pair (owner, 21 Nov 2026): "Midday Vigil" from the picket through the search and the drover, then
// "The Unceasing Gait" from the first fight at the bend to the end of the chapter. Nothing from the Act I pair.
const wash = (fight) => playMusic(fight ? 'gait' : 'vigil', { cross: 3, fade: 4, over: true });
const actOne = (fight) => playMusic(fight ? 'granite' : 'flagstones', { cross: 3, fade: 4, over: true }); // the camp's music, or (fight) the night's fighting: from the first raiders until Vessa is driven off
// Turn the camera to something the player needs to know about (a wave coming in, where to go),
// hold on it for a moment, then hand it back. The captain can't act or be hurt meanwhile.
async function glance(d, x, z, o = {}) {
  const P = G.player, was = P.controlEnabled, dx = P.pos.x - x, dz = P.pos.z - z, l = Math.hypot(dx, dz) || 1, back = Math.min(o.back || 9, l * 0.8);
  const p0 = cam.pos.toArray(), l0 = cam.look.toArray();
  P.controlEnabled = false; P.inv = Math.max(P.inv, 3.8); G.cinematic = true; ui.cinematic(true);
  const cx = x + (dx / l) * back - (dz / l) * 2.2, cz = z + (dz / l) * back + (dx / l) * 2.2, gh = G.level.height; // (heights are above the ground there: it is not flat everywhere)
  cam.shot(o.from || [cx, (o.h || 3.2) + Math.max(gh(cx, cz), gh(x, z)), cz], [x, (o.y || 1.3) + gh(x, z), z], 0.9); // o.from: a fixed camera position, where the usual one could land inside something
  await d.wait(o.hold || 1.9);
  cam.shot(p0, l0, 0.6); await d.wait(0.6);
  cam.release(); G.cinematic = false; ui.cinematic(false); P.controlEnabled = was; P.buf.a = '';
}

// The waystation and the muster (docs/story.md, prologue 4 and 5) are played at the second site
// (world/waystation.js). Yard coordinates: x east, z north, from the middle of the yard.
const wy = (x, z) => [WAY.x + x, WAY.z + z], wy3 = (x, y, z) => [WAY.x + x, y, WAY.z + z];
const flank = (s) => wy(s * rnd(8, 13), rnd(15.6, 19.6)); // outside the north wall, east (1) or west (-1) of the gate: out of sight from the yard, and they come round to the gate (route() in level.js)
// The waystation's raiders take more cutting than elsewhere (owner, 19 Nov 2026: the fights there were over too quickly).
const TOUGH = { hpMul: 1.3 };
// One raider over the yard's north wall, east (1) or west (-1) of the gate: on its top, then down into the yard.
const overWall = (s, kind = 'raider') => G.spawn(kind, ...wy(s * rnd(8, 10), 12.6), { ...TOUGH, vault: { to: wy(s * rnd(7.5, 9), 10.4), h: 4.6 } });
// Walk the captain to a point under a script, and wait until he is there (or `max` seconds have gone).
// ---- The bead (director's audit, Dec 2026, item 3): the hero's want. One piece of the Usurper's sword reaches him long
// before the hollow: a bead of pale glass the raid leader wore at his throat. He takes it at the waystation, and nobody sees
// him do it; at the muster it lights for a moment in his hand; on the frontier it is his secret, and it lights when they come
// (the beacon) and when the Veiled stand (the caravan). Nobody speaks of it and it has no name. If it is lit, he is watching.
// For now it is a plain bead: what it looks like up close, and whether anyone names it, is the owner's to say.
const BEAD0 = new T.Color(0.05, 0.11, 0.1), BEAD1 = new T.Color(0.75, 2.1, 1.9);
// The shard's shape, made once: a convex hull round a sliver of broken glass. Its point is off to one side, as a break leaves it;
// its base is snapped across unevenly; its faces are wider than they are thick, with a ridge down one face. Long axis is y.
let BEAD_G = null, BEAD_E = null, BEAD_C = null;
function beadGeo() {
  if (BEAD_G) return;
  const v = (x, y, z) => new T.Vector3(x, y, z), pts = [
    v(0.006, 0.05, 0.001), v(-0.002, 0.043, 0.004), // the point, off centre, and a nick just under it
    v(0.014, 0.012, 0.0), v(0.011, 0.016, 0.007), v(-0.012, 0.006, 0.006), v(-0.014, 0.01, -0.004), v(0.002, 0.02, -0.007), // the widest part, with a ridge down the front face
    v(0.013, -0.026, 0.002), v(0.006, -0.032, 0.006), v(-0.004, -0.036, 0.004), v(-0.011, -0.024, -0.001), v(-0.003, -0.029, -0.005), v(0.009, -0.03, -0.004), // the snapped base, uneven
  ];
  BEAD_G = new ConvexGeometry(pts); BEAD_E = new T.EdgesGeometry(BEAD_G, 12);
  BEAD_C = BEAD_G.clone(); BEAD_C.scale(0.45, 0.62, 0.4);
}
function makeBead() {
  // (Owner, 6 Dec 2026: it is a shard of glass, not a bead. Then, 5 Dec 2026: the flat diamond it was read as a rectangle, worse
  // than the ball before it.) A broken sliver of pale sea-glass, about 13 cm long (17 in his hand, where it must clear his fingers): faceted faces that take the light, thin bright
  // edges that say "cut glass" from a distance, and a core inside that the glow comes up from when lit. The helpers keep the name "bead".
  beadGeo();
  const m = new T.Mesh(BEAD_G, new T.MeshPhongMaterial({ color: 0x9fd0c8, emissive: BEAD0.clone(), specular: 0xffffff, shininess: 160, flatShading: true, transparent: true, opacity: 0.78, depthWrite: false }));
  const core = new T.Mesh(BEAD_C, new T.MeshBasicMaterial({ color: BEAD0.clone() })), edge = new T.LineSegments(BEAD_E, new T.LineBasicMaterial({ color: 0xdffaf4, transparent: true, opacity: 0.85 }));
  m.add(core, edge); m.renderOrder = 2; m.scale.setScalar(1.5); m.rotation.set(0.35, 0.5, 1.25); // (a holder sets its own turn: upright out of the top of the fist in takeOut, flat on the ground by the raid leader)
  m.k = 0; m.lit = (k) => { m.k = k; k = clamp(k, 0, 1); m.material.emissive.copy(BEAD0).lerp(BEAD1, k * 0.55); core.material.color.copy(BEAD0).lerp(BEAD1, k); edge.material.color.setRGB(0.87 + k * 0.4, 0.98 + k * 1.1, 0.95 + k); return m; };
  return m;
}
const BHOLD = pose({ shL: [-0.55, 0, -0.3], elL: [-1.75], neck: [0.42], chest: [0.1] }); // the off hand up before him, palm up, and his head bent to it
const TOHIP = pose({ shL: [-0.1, 0, -0.5], elL: [-1.05], neck: [0.3] }); // the off hand in to the front of his belt, where he keeps the shard, his head bent to it (the caravan's 'hold': he is seen taking it out)
// He has it out: the bead on his lifted palm (lit by k), and he looks down at it. `putAway` closes the hand and it is gone.
function inHand(c, k = 0) { const b = makeBead().lit(k); b.position.set(0, -0.04, 0.035); b.rotation.set(1.57, 0, 0.3); b.scale.setScalar(2); c.rig.J.haL.add(b); G.beadOut = b; return b; } // (the shard in his left hand, upright out of the top of the fist; a script that plays its own reach for it puts it there with this)
function takeOut(c, k = 0, t = 0.7) { const b = inHand(c, k); if (c === G.player) { c.state = 'cine'; c.calm = true; } c.play(C(0.1, [0, BHOLD], [1, BHOLD]), t); return b; }
function putAway(c, b, t = 0.6) { G.beadOut = null; b.removeFromParent(); c.stop(t); if (c === G.player) c.state = 'loco'; }
const kindle = (u) => 0.1 * Math.min(1, u * 6) + 0.9 * u ** 2.2; // a blade's light coming up (litK, 0 to 1): quickly through the first tenth, which doesn't show on pale glass, then slowly, where the eye sees every step, swelling at the end (owner, 20 Dec 2026: the pale one's went on "like a light switch": the bloom takes it to white by a fifth of the way)
let glintTex = null; // a soft dot of light for a lit blade seen from far off (the caravan's crest: at forty metres the blade itself is a few pixels)
function bladeGlint(e) { if (!glintTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); glintTex = new T.CanvasTexture(c); }
  const sp = new T.Sprite(new T.SpriteMaterial({ map: glintTex, color: 0xcdeeff, blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })); sp.scale.setScalar(0.95); sp.position.copy(e.rig.wTip.position).multiplyScalar(0.55); e.rig.wTip.parent.add(sp); return sp; }
const glow = (d, b, k, dur) => { const k0 = b.k; return d.tween(dur, (u) => b.lit(k0 + (k - k0) * u * u * (3 - 2 * u))); };
// A close shot of it in his hand, from in front of him, drifting in.
function beadShot(c, dur = 6) {
  const s = Math.sin(c.face), k = Math.cos(c.face), gy = G.level.height(c.pos.x, c.pos.z), sc = c.scale || 1, at = (f, l, y) => [c.pos.x + s * f + k * l, gy + y * sc, c.pos.z + k * f - s * l];
  // (5 Dec 2026: aimed at the shard itself when it is out, and nearer, so the shard is what the shot is of; it read as a speck.)
  // (The hand's pose under BHOLD is fixed, so the shard's place is fixed against him; the hand's world position can't be read
  // here, since takeOut and this are called in the same frame, before the hold is drawn.)
  const L = at(0.26, 0.15, 1.3), off = (f, l, y) => [L[0] + s * f + k * l, L[1] + y, L[2] + k * f - s * l];
  cam.shot(off(1.05, -0.62, 0.22), L, 0, { lens: 0.62 }); cam.shot(off(0.88, -0.52, 0.18), L, dur, { ease: 'out' }); // an insert: a long lens from further off, so the hand and the bead fill the frame and the rest falls away; one slow push // (from his sword side: the shield hangs on the other arm, and would hide the hand)
}
G.bead = { takeOut, putAway, beadShot, make: makeBead, find: (...a) => findShard(...a) }; // (for tests)
// ---- Finding the shard at the waystation (owner, 5 Dec 2026: it was hard to follow; he seemed to walk to nothing and have it
// in his hand). The cord broke as the leader fell, and it lies in the dirt by him. The yard is quiet and he is winded where the
// fight ended, bent over his knees; something in the dirt some way off is pulsing with light. He looks up at it, goes to it,
// kneels and takes it, and in his hand it goes dark. He looks about him: nobody saw. No words.
const WIND = (k) => pose({ hips: [0.12 + 0.04 * k], pos: [0, -0.1 - 0.02 * k, 0], spine: [0.42 + 0.08 * k], chest: [0.16 + 0.05 * k], neck: [-0.28 - 0.06 * k],
  thL: [-0.42, 0.12], knL: [0.62], anL: [-0.2], thR: [-0.2, -0.12], knR: [0.5], anR: [-0.3],
  shL: [-0.42, 0, 0.18], elL: [-0.35], shield: [0, -0.2, 0], shR: [-0.18, 0, -0.28], elR: [-0.4], haR: [0.5] }); // bent over his knees, the off hand on his thigh, the sword hanging; k: breathing out
const WINDED = C(12, ...Array.from({ length: 14 }, (_, i) => [i * 0.85, WIND(i % 2)]));
async function findShard(d, chief, worn) {
  const P = G.player; ui.hideDialogue(); if (worn) worn.removeFromParent();
  // Staged in the middle of the yard, whatever corner the fight ended in (owner, 5 Dec 2026: a leader beaten against a wall put
  // the shard out of the shots). Behind the first cut his body is laid out mid-yard, with one of his men dead near him.
  chief.pos.x = wy(-2.2, 2.6)[0]; chief.pos.z = wy(-2.2, 2.6)[1]; chief.face = PI / 2; chief.vel.set(0, 0, 0);
  { const r = new Extra(TYPES.raider.look, ...wy(2.1, 2.4), -2.3); r.lie(CL.death, true); }
  const [bx, bz] = wy(-0.6, 4.2); // the shard: fallen from his throat as he went down, the body lying off to the south-west of it
  const B = makeBead().lit(0.3); B.position.set(bx, 0.04, bz); B.rotation.set(-0.75, 0.9, 0.5); B.scale.setScalar(1.9); // (propped, one edge in the dirt and the face tipped up to a low camera: lying flat it was seen edge-on)
  G.scene.add(B); G.beadOut = B;
  let lo = 0.12, hi = 0.5; const pulse = d.every(() => B.lit(lo + (hi - lo) * (0.5 - 0.5 * Math.cos(G.time * 3.4)))); // a slow beat of light, about two seconds
  const free = (x, z, m = 0.35) => inYard(x, z) && OBSTACLES.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + m) && Math.hypot(chief.pos.x - x, chief.pos.z - z) > 0.9;
  const lineFree = (x, z) => { const n = Math.ceil(Math.hypot(bx - x, bz - z) / 0.4); for (let i = 1; i < n - 1; i++) { const u = i / n; if (!free(x + (bx - x) * u, z + (bz - z) * u, 0.3)) return false; } return true; };
  // Where he stands winded: six metres south of it, so he walks in square to the body and the low camera beyond the shard
  // never looks across it (else the nearest clear place round it).
  { let at = null; for (const a of [0, 0.4, -0.4, 0.8, -0.8]) for (const r of [6, 5, 7]) { const x = bx - Math.sin(a) * r, z = bz - Math.cos(a) * r; if (!at && free(x, z, 0.6) && lineFree(x, z)) at = [x, z]; }
    at = at || [bx, bz - 6]; P.place(at[0], at[1], Math.atan2(bx - at[0], bz - at[1]) + 1.2); }
  const toB = () => Math.atan2(bx - P.pos.x, bz - P.pos.z);
  const segOff = (x, z, px, pz, qx, qz) => { const vx = qx - px, vz = qz - pz, u = clamp(((x - px) * vx + (z - pz) * vz) / (vx * vx + vz * vz || 1), 0, 1); return Math.hypot(px + vx * u - x, pz + vz * u - z); }; // how near the line from p to q passes (x, z)
  P.walk = null; P.state = 'cine'; P.calm = true; P.noLayer = true; P.play(WINDED, 0.6);
  // 1. Winded: from in front of him and a little low, close; the shard is not in it.
  { let at = null; for (const a of [0.45, -0.45, 0.9, -0.9, 0, 1.4, -1.4]) { const f = P.face + a, x = P.pos.x + Math.sin(f) * 2.5, z = P.pos.z + Math.cos(f) * 2.5; if (inYard(x, z) && OBSTACLES.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 0.3)) { at = [x, z]; break; } }
    at = at || [P.pos.x + Math.sin(P.face) * 2.5, P.pos.z + Math.cos(P.face) * 2.5];
    cam.shot([at[0], 1.0, at[1]], [P.pos.x, 1.05, P.pos.z], 0, { lens: 0.8 }); cam.shot([at[0] + (P.pos.x - at[0]) * 0.12, 0.95, at[1] + (P.pos.z - at[1]) * 0.12], [P.pos.x, 1.05, P.pos.z], 3.2, { lens: 0.8, ease: 'out' }); }
  await d.wait(2.6);
  // 2. Something catches his eye: his head comes up and round to it, still in the close. Then what he sees, on a very long lens
  // from his eye line: the shard in the dirt by the body, beating with light.
  lo = 0.2; hi = 0.85; P.lookY = clamp(wrap(toB() - P.face), -1.1, 1.1); P.lookP = -0.35; await d.wait(1.3);
  { const a = toB(), ux = Math.sin(a), uz = Math.cos(a), dd = Math.hypot(bx - P.pos.x, bz - P.pos.z), L = [bx, 0.1, bz], lens = clamp(1.6 / dd, 0.16, 0.5);
    cam.shot([P.pos.x + ux * 0.35, 1.45, P.pos.z + uz * 0.35], L, 0, { lens }); cam.shot([P.pos.x + ux * 0.6, 1.4, P.pos.z + uz * 0.6], L, 3.0, { lens, ease: 'out' }); }
  await d.wait(2.8);
  // 3. He straightens and goes to it. A low lock-off from just beyond the shard: it beats in the foreground, and he walks into it.
  P.lookY = 0; P.lookP = 0; P.stop(0.7); P.noLayer = false; P.state = 'loco'; await turnTo(d, P, toB(), 0.6);
  const ux = (P.pos.x - bx) / (Math.hypot(P.pos.x - bx, P.pos.z - bz) || 1), uz = (P.pos.z - bz) / (Math.hypot(P.pos.x - bx, P.pos.z - bz) || 1);
  { let at = null; for (const k of [0.6, -0.6, 1.0, -1.0, 1.4, -1.4, 0.3, -0.3]) { const x = bx - ux * 1.4 + uz * k, z = bz - uz * 1.4 - ux * k; if (inYard(x, z) && OBSTACLES.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 0.4) && Math.hypot(x - chief.pos.x, z - chief.pos.z) > 1.9 && segOff(chief.pos.x, chief.pos.z, x, z, P.pos.x, P.pos.z) > 1.1) { at = [x, z]; break; } } // (clear of the body and what he dropped, and not looking across it)
    at = at || [bx - ux * 1.4, bz - uz * 1.4]; cam.hold([at[0], 0.42, at[1]], [bx + ux * 2.4, 0.8, bz + uz * 2.4], { lens: 0.72 }); }
  const [sx, sz] = free(bx + ux * 0.62, bz + uz * 0.62, 0.15) ? [bx + ux * 0.62, bz + uz * 0.62] : [bx + ux * 0.9, bz + uz * 0.9]; // where he kneels: by it, on his own side
  await stroll(d, sx, sz, 1.4, 9); if (Math.hypot(P.pos.x - sx, P.pos.z - sz) > 0.8) P.place(sx, sz, P.face);
  await turnTo(d, P, toB(), 0.3); hi = 0.9;
  // 4. He kneels and takes it, from the side.
  { const f = P.face, fx = Math.sin(f), fz = Math.cos(f), rx = -Math.cos(f), rz = Math.sin(f); // (from his sword side: the shard is taken in the shield hand, which the shield hides from the other)
    const cands = [[1.4, 2.4], [0.8, 2.7], [2.0, 2.0], [0.2, 2.9], [2.5, 1.2], [-0.6, 2.8], [-1.2, 2.4], [2.8, 0.2], [2.6, -0.8]].map(([a, b]) => [P.pos.x + fx * a + rx * b, P.pos.z + fz * a + rz * b]).filter(([x, z]) => inYard(x, z) && OBSTACLES.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 0.3));
    const clr = ([x, z]) => segOff(chief.pos.x, chief.pos.z, x, z, P.pos.x, P.pos.z);
    const [x, z] = cands.find((c) => clr(c) > 1.0) || cands.sort((p, q) => clr(q) - clr(p))[0] || [P.pos.x + fx * 1.4 + rx * 2.4, P.pos.z + fz * 1.4 + rz * 2.4]; // (the sword side first; else whichever looks least across the body)
    cam.shot([x, 1.1, z], [P.pos.x + fx * 0.35, 0.55, P.pos.z + fz * 0.35], 0, { lens: 0.8 }); }
  P.state = 'cine'; P.play(C(0.1, [0, pose({ spine: [0.34], chest: [0.12], neck: [0.3], shL: [-0.85, 0, -0.1], elL: [-0.45], shR: [0.25, 0, -0.2], elR: [-0.5] }, PZ.kneelBy)]), 0.7); await d.wait(1.0);
  pulse(); B.lit(hi); B.removeFromParent(); B.position.set(0, -0.12, 0.07); P.rig.J.haL.add(B); // it is in his hand
  P.play(C(0.1, [0, pose({ neck: [0.45], shL: [-0.45, 0, -0.3], elL: [-1.6], shR: [0.25, 0, -0.2], elR: [-0.5] }, PZ.kneelBy)]), 0.7); await d.wait(0.5); await glow(d, B, 0, 0.8); await d.wait(0.9); // and dark
  P.lookY = 0.75; await d.wait(0.9); P.lookY = -0.6; await d.wait(0.9); P.lookY = 0; B.removeFromParent(); G.beadOut = null; // nobody saw
  P.stop(0.7); P.state = 'loco'; await d.wait(0.9);
}
// An insert (direction pass, 2.3): cut to a detail and hold it. While it holds, `o.during` may move figures who are out of the
// shot, which is what a dip to black used to be for. `o` also takes the camera's lens and hand.
async function insert(d, pos, look, secs, o = {}) { cam.hold(pos, look, o); if (o.during) o.during(); await d.wait(secs); }
// The lock button with nobody to lock on to brings the camera round behind him (cam.recenter; owner, 30 Nov 2026). Said once,
// a beat after control, somewhere nothing is going to hurt him; it goes when he tries it, after twelve seconds, or when
// `gone()` says the walk is over. It was in the walk back up, the most wordless scene of the prologue (audit item 14), and is
// in the patrol's first walk until the waystation has a free walk of its own (the road montage, audit item 10).
const CAMTIP = 'With nobody to lock on to, {k} brings the camera round behind you';
function camTip(d, gone = () => false) {
  if (G.taughtCam || G.auto) return; G.taughtCam = true;
  d.wait(1.6).then(() => { if (gone()) return; ui.hint(CAMTIP); const t0 = G.time; return d.until(() => cam.swing || gone() || G.time - t0 > 12); }).then(() => d.wait(cam.swing ? 1.2 : 0)).then(() => { if (ui._hint === CAMTIP) ui.hint(''); }, () => {});
}
// Somebody about his work while a scene opens (owner, 6 Dec 2026: the yard's people stood like statues). The steps go round
// until something else is wanted of him: unchore(e) stops it at once, before the stage gives him new orders. A step is
// ['go', x, z, sp, face, kind] (walk there, with a chore such as 'carry' laid over the walk), ['do', kind, secs] (a chore from
// extra.js, or null to stand), or a function (show or hide what he carries). Extras walk straight: lay the points round props.
async function chores(d, e, steps) { const me = (e.chore = {});
  while (e.chore === me && !e.dead) for (const s of steps) { if (e.chore !== me || e.dead) return;
    if (typeof s === 'function') { s(); continue; }
    if (s[0] === 'go') { e.work = s[5] ? { kind: s[5], t0: G.time } : null; e.go(s[1], s[2], s[3] || 1.3, s[4] ?? null); const t0 = G.time; await d.until(() => e.chore !== me || (e.fixed && e.faceTo == null) || G.time - t0 > 9); }
    else { e.work = s[1] ? { kind: s[1], t0: G.time } : null; await d.wait(s[2]); } } }
const unchore = (e) => { e.chore = null; e.work = null; e.unbound = false; if (e.held) e.held.visible = false; };
async function stroll(d, x, z, sp, max = 8) { const P = G.player, w = (P.walk = { x, z, sp }), t0 = G.time; await d.until(() => P.walk !== w || Math.hypot(P.pos.x - x, P.pos.z - z) < 0.2 || G.time - t0 > max); if (P.walk === w) P.walk = null; }
// The same along a line of points [[x, z], ...], in one smooth walk: he heads for a point `ahead` metres on along the line from
// wherever he is on it, so he rounds its corners in a curve and never stops at one (owner, 6 Dec 2026: two strolls in a row
// made a square turn halfway).
async function strollPath(d, pts, sp, max = 12, ahead = 1.3) {
  const P = G.player, w = (P.walk = { x: pts[0][0], z: pts[0][1], sp }), t0 = G.time, [ex, ez] = pts[pts.length - 1];
  const carrot = () => { let bi = 0, bt = 0, bd = Infinity; // the nearest point on the line to him
    for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz || 1, t = clamp(((P.pos.x - ax) * vx + (P.pos.z - az) * vz) / l2, 0, 1), dd = Math.hypot(ax + vx * t - P.pos.x, az + vz * t - P.pos.z); if (dd < bd) { bd = dd; bi = i; bt = t; } }
    let left = ahead, i = bi, t = bt; // then on along it
    while (i < pts.length - 1) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az), r = (1 - t) * l; if (r >= left) { const u = t + left / l; w.x = ax + (bx - ax) * u; w.z = az + (bz - az) * u; return; } left -= r; i++; t = 0; }
    w.x = ex; w.z = ez; };
  await d.until(() => { if (P.walk !== w) return true; carrot(); return Math.hypot(P.pos.x - ex, P.pos.z - ez) < 0.2 || G.time - t0 > max; }); if (P.walk === w) P.walk = null;
}
// A close shot of whoever is speaking (owner, 2 Dec 2026: at the muster everyone stands round a ring, and the box's label was
// all there was to say who spoke). From about three metres, on the side of whoever he is speaking to (`to`), from a spot
// that has a clear line to him past the other figures and the props; it drifts in. o.y: how high to look (a kneeling man),
// o.inside(x, z): where the camera may stand. Use it as a line's third field in d.talk, so the cut comes with the line.
function closeOn(e, to, o = {}) {
  // (From his front: if the one he speaks to is behind him, the camera goes where he is facing, or will be once he has turned to whoever he watches.)
  const f = e.watch && !e.dead ? e.angleTo(e.watch) : e.face, ta = to && to !== e ? Math.atan2(to.pos.x - e.pos.x, to.pos.z - e.pos.z) : f, a0 = Math.abs(wrap(ta - f)) > 1.3 ? f : ta;
  const r = o.r || 3.0, at = (a, k) => [e.pos.x + Math.sin(a) * k, e.pos.z + Math.cos(a) * k];
  const figs = [G.player, ...G.enemies.filter((f) => !f.gone), ...[...G.extras, ...(G.allies || [])].filter((f) => !f.root || f.root.visible !== false)].filter((f) => f !== e); // (soldiers on his side too: Hale's shot at the picket must clear the others)
  const near = (x, z, px, pz, m, top = 1) => { const dx = e.pos.x - x, dz = e.pos.z - z, u = clamp(((px - x) * dx + (pz - z) * dz) / (dx * dx + dz * dz), 0, top); return Math.hypot(px - x - dx * u, pz - z - dz * u) < m; };
  const ok = ([x, z]) => (!o.inside || o.inside(x, z)) && figs.every((g) => !near(x, z, g.pos.x, g.pos.z, 1.0) && Math.hypot(g.pos.x - x, g.pos.z - z) > 1.6) && OBSTACLES.every((b) => !near(x, z, b.x, b.z, b.r + 0.15, 0.7)); // (a prop right by him, a table, is looked over)
  const a = [0.5, -0.5, 0.9, -0.9, 0.15, 1.3, -1.3, 1.8, -1.8].map((k) => a0 + k).find((k) => ok(at(k, r))) ?? a0 + 0.5;
  const [x0, z0] = at(a, r), [x1, z1] = at(a, r - 0.35), gy = G.level.height(e.pos.x, e.pos.z), look = [e.pos.x, gy + (o.y || 1.5), e.pos.z], h = gy + (o.h || 1.65);
  cam.shot([x0, h, z0], look); cam.shot([x1, h - 0.04, z1], look, o.dur || 5);
}
// A line that goes by on its own (ui.say, timed to be read): for what the picture already says, or flavour. A tap is kept for
// the lines that move the story (review, 6 Dec 2026: from the column to the muster's end it was 32 taps).
async function pass(d, who, text, f) { if (f) f(); const dur = 1.5 + text.length * 0.05; ui.say(who, text, dur); await d.wait(dur + 0.3); }
async function passes(d, lines) { for (const [who, text, f] of lines) await pass(d, who, text, f); } // a run of passing lines, in turn (where a scene of tapped lines became timed)
const inYard = (x, z) => Math.abs(x - WAY.x) < 10 && Math.abs(z - WAY.z) < 11;
const turnTo = (d, c, to, dur) => { const f0 = c.face, df = wrap(to - f0); return d.tween(dur, (u) => { c.face = wrap(f0 + df * u * u * (3 - 2 * u)); }); };
// Walk a foe to a point under a script. G.freezeAI holds its own mind still meanwhile (and
// brakes it a little every frame, which the speed here allows for).
function march(d, e, x, z, sp = 4.2) {
  const t0 = G.time, far = () => Math.hypot(x - e.pos.x, z - e.pos.z);
  const stop = d.every(() => { const l = far(); if (l < 0.3 || e.dead) return; e.face = Math.atan2(x - e.pos.x, z - e.pos.z); e.vel.set(((x - e.pos.x) / l) * sp * 1.14, 0, ((z - e.pos.z) / l) * sp * 1.14); });
  return d.until(() => far() < 0.4 || e.dead || G.time - t0 > 10).then(stop, (err) => { stop(); throw err; });
}
// A man lying face down has his sword under him and in the sand: lay a copy of it out flat by his hand (sharing his blade's
// material, so it lights with it), along whichever way lies clearest of everyone in `who`, and find a low camera side on to
// it with nobody's boots in the frame. Give it back with wj.visible = true; sw.removeFromParent().
const layBlade = (V, who) => {
  const wj = V.rig.wTip.parent, sw = new T.Group(), L = G.level;
  { V.root.updateMatrixWorld(true); const hand = V.rig.J.haR.getWorldPosition(new T.Vector3()), f = V.face, k = V.scale;
      // which way it lies from his hand: out from his side, turned whichever way keeps it clearest of everyone (it lay under Corin's feet)
      const figs = who.filter((o) => o && o.root.visible), segD = (q, ax, az, bx, bz) => { const vx = bx - ax, vz = bz - az, t = Math.max(0, Math.min(1, ((q.x - ax) * vx + (q.z - az) * vz) / (vx * vx + vz * vz))); return Math.hypot(q.x - ax - vx * t, q.z - az - vz * t); };
      let dir = null, bd = -1e9; for (let i = -7; i <= 7; i++) { const a = i * 0.21, rx = -Math.cos(f), rz = Math.sin(f), c = new T.Vector3(rx * Math.cos(a) + rz * Math.sin(a), 0, -rx * Math.sin(a) + rz * Math.cos(a));
        let m = segD(V.pos, hand.x + c.x * 0.5, hand.z + c.z * 0.5, hand.x + c.x * 1.6, hand.z + c.z * 1.6) + 0.5; for (const o of figs) m = Math.min(m, segD(o.pos, hand.x, hand.z, hand.x + c.x * 1.6, hand.z + c.z * 1.6));
        if (m - Math.abs(a) * 0.15 > bd) { bd = m - Math.abs(a) * 0.15; dir = c; } }
      const up = new T.Vector3(0, 1, 0);
      for (const ch of wj.children) if (ch.isMesh) sw.add(ch.clone()); wj.visible = false; sw.scale.setScalar(k);
      sw.setRotationFromMatrix(new T.Matrix4().makeBasis(up, new T.Vector3().crossVectors(dir, up), dir)); sw.position.set(hand.x + dir.x * 0.1, L.height(hand.x, hand.z) + 0.03, hand.z + dir.z * 0.1); G.prop(sw);
      const tall = innerWidth < innerHeight, R = tall ? 1.9 : 1.55, mid = sw.position.clone().addScaledVector(dir, (tall ? 0.42 : 0.6) * k); mid.y = L.height(mid.x, mid.z) + 0.05; // (an upright phone sees the hilt end and his hand)
      // from the side of it (it reads side on) and clear of everyone standing about (a boot filled the first try)
      let at = null, bs = 1e9; for (let i = 0; i < 16; i++) { const a = (i / 16) * PI * 2, c = new T.Vector3(mid.x + Math.sin(a) * R, 0, mid.z + Math.cos(a) * R); c.y = L.height(c.x, c.z) + 0.4;
        const v = mid.clone().sub(c).setY(0).normalize(); let sc = Math.abs(v.x * dir.x + v.z * dir.z) * 2;
        for (const u of [-0.95, -0.3, 0.35, 0.95]) if (Math.hypot(c.x - V.pos.x - Math.sin(f) * u, c.z - V.pos.z - Math.cos(f) * u) < 1.15) sc += 10; // (not inside the lying man himself: his feet filled a phone's frame)
        for (const o of who) { if (!o || !o.root.visible) continue; const w = new T.Vector3(o.pos.x - c.x, 0, o.pos.z - c.z), l = w.length(), ang = Math.acos(Math.max(-1, Math.min(1, w.dot(v) / (l || 1))));
          if (l < 1.3) sc += 10; else if (ang < 0.7 && l < R + 3.4) sc += R + 4.9 - l; }
        if (sc < bs) { bs = sc; at = c; } }
    return { wj, sw, at, mid }; }
};
const settled = async (d, max = 1.5) => { const P = G.player, t0 = G.time; await d.until(() => P.state === 'loco' || G.time - t0 > max); P.state = 'loco'; P.stop(0.2); P.charge = 0; }; // let a swing play out before a scene takes him over

// The forecourt (owner, Nov 2026): the game opens here, outside, before the building the halls are under.
// The realm's last stand was made in this court and lost; the dead and the wreck of it are all that is
// there, with one of the Usurper's sentries standing among them. Lock on and strike are taught on him,
// and nothing else: he holds the breach in the barricade, so there is no way to the doors but through him, and
// swings while he is taught on, but lightly. Two more come out of the doors, easy ones, and then he goes in. (A cutscene of him
// fighting his way to the gate could open it; tabled.)
const fx = (x, z) => [FORE.x + x, FORE.z + z], fx3 = (x, y, z) => [FORE.x + x, y, FORE.z + z];
stage('forecourt', {
  checkpoint: true,
  async run(d) {
    ui.fade(1, 0); G.resetWorld({ site: 'fore', player: [...fx(0, 17.6), PI], corin: null });
    const P = G.player, L = G.level; G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.calm = true; G.maxAtk = 1; preloadMusic('blade', 'sealed');
    const S = G.spawn('glasssentry', ...fx(0.3, -3.1), { spare: true }); S.hold = true; S.face = PI; // in the breach of the barricade, his back to the gate
    // (Owner, 5 Dec 2026: he liked the two opening cards, and they are back; the title's music runs on under them and through the court.)
    if (!G.seenHalls) { G.seenHalls = true; await d.chronicle('Prologue', ['At the end of the war, the Usurper nearly took the realm.', 'Many tried to intervene, but only one succeeded.'], TAP); ui.chronClose(); } // two lines of footing, once; not again on a retry
    // (Owner, 5 Dec 2026: the run up the road at the gate was sped up and cheesy.) After the cards it fades in on a fight already
    // going on and nearly over, just inside the gate: one of the realm's knights is down, a glass sentry standing over him, and
    // the hero is mid-fight with another. He cuts that one down with the three strokes the player is about to be taught, at the
    // speed they are played at; the second leaves the body and comes at him and gets the heavy blow; then the camera comes round
    // behind him and he is the player's. Not on a retry (G.seenFore).
    if (!G.seenFore) {
      // (Owner, 6 Dec 2026: on a phone the fight was diluted by the controls on screen and was over too quickly.) Four beats, each
      // a move he has in play, at the speed it is played: the parry and riposte, the three strokes, the roll, the heavy blow. Letterboxed,
      // the buttons put away (hud.js), cut on action. The opening shot comes down out of the smoke off the doors onto the fight, so the
      // place and its one cold light are seen before anything else. Game-time waits throughout (gw): the director's wait is real time,
      // and the riposte's slow motion would leave the script ahead of the clips.
      G.seenFore = true; ui.letterbox(true);
      const gw = (s) => { const t0 = G.time; return d.until(() => G.time - t0 >= s); };
      const hold = (...es) => es.forEach((e) => { e.hold = true; e.cd = 99; }), loose = (e) => { e.hold = false; e.cd = 99; }; // loosed only to swing: a move started by the script runs as in play
      const swing = async (k, e, kill, o = {}) => { // one of his strokes, stepping in as it does in play
        P.face = P.angleTo(e); const gap = P.dist(e) - (o.gap || 1.5); if (gap > 0) P.vel.set(Math.sin(P.face) * gap * 7, 0, Math.cos(P.face) * gap * 7);
        P.play(CL[ATK[k].clip], 0.05); SFX.swing(ATK[k].snd); await gw(ATK[k].act[0] + 0.03); e.takeHit(kill ? ATK[k] : { ...ATK[k], knock: 1.2 }, P, kill ? 999 : ATK[k].dmg);
      };
      P.place(...fx(0.5, 11.4), PI); P.calm = false; P.inv = 99; P.state = 'cine'; P.cineTrail = true; // (inv: nothing of theirs lands; the script decides every exchange)
      const a = G.spawn('glasssentry', ...fx(0.1, 9.3)), b = G.spawn('glasssentry', ...fx(4.3, 7.3)), e1 = G.spawn('glasssentry', ...fx(-1.8, 19.4)), e2 = G.spawn('glasssentry', ...fx(1.6, 20.2)), e3 = G.spawn('glasssentry', ...fx(-0.2, 21.0)); hold(a, b, e1, e2, e3);
      const kn = new Extra(LOOKS.captain, ...fx(4.9, 6.2), 2.2); kn.lie(CL.fall, true); a.face = a.angleTo(P); b.face = b.angleTo(kn); e1.face = e2.face = e3.face = PI; P.face = P.angleTo(a);
      G.freezeAI = false; // (each foe is held, or loosed, by the script)
      // 1. The court. High on the north wall, looking at the doors through the smoke; the camera comes down onto the two of them squared off.
      cam.shot(fx3(-7.4, 8.6, 14.0), fx3(0, 5.5, -13), 0, { lens: 0.85 }); cam.shot(fx3(-4.7, 2.0, 11.7), fx3(0.3, 1.25, 9.9), 4.8, { lens: 0.85, ease: 'smooth' }); // (it ends inside the court: from by the wall the gate's jamb stood in front of them)
      ui.fade(0, 1.6); await gw(3.5);
      loose(a); a.startMove(a.type.moves[0], 0.12); // the blade comes up as the camera arrives
      await d.until(() => a.state === 'strike' || a.dead);
      // 2. The parry: cut in close and low on the stroke, as his shield meets it. Then the riposte, which is his in play too.
      { const s = Math.sin(P.face), k = Math.cos(P.face), m = [(P.pos.x + a.pos.x) / 2, (P.pos.z + a.pos.z) / 2];
        cam.hold([m[0] + k * 3.0 - s * 0.5, P.pos.y + 1.0, m[1] - s * 3.0 - k * 0.5], [m[0], P.pos.y + 1.35, m[1]], { lens: 0.8 }); cam.shot([m[0] + k * 2.7 - s * 0.4, P.pos.y + 0.95, m[1] - s * 2.7 - k * 0.4], [m[0], P.pos.y + 1.3, m[1]], 2.4); }
      P.play(CL.par, 0.04); SFX.parry(); FX.sparks.emit(new T.Vector3((P.pos.x + a.pos.x) / 2, P.pos.y + 1.3, (P.pos.z + a.pos.z) / 2), 26, 6, 0xfff0b0, 0.4, { up: 1, boost: 2 }); G.hitstop = 0.13; G.slow = 0.28; G.shake = 0.25; P.shPop = 1.6; a.parried();
      await gw(0.3);
      { const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, l = Math.hypot(dx, dz) || 1; if (l > 2.1) P.pos.set(a.pos.x - (dx / l) * 2.0, P.pos.y, a.pos.z - (dz / l) * 2.0); }
      await swing('rp', a, true, { gap: 9 }); await gw(0.75);
      // 3. One take (owner's idea, Dec 2026, after The Book of Eli): no cuts while he goes through four of them. The camera is low
      // in the court and drifts round him; the gate and the red sky are behind them, so they come at him out of the light. Each
      // is a move he has in play: the three strokes, the bash and the launch, the roll and the cut out of it, the heavy blow.
      // Each bleeds and falls, and his glass blade breaks in his hand (Enemy.breakBlade): the rule of glass the player learns here.
      const kill = (k, e, o = {}) => swing(k, e, true, o);
      const take = (() => { // the camera: a fixed distance off the fight, from the court's side of it, turning slowly round it the whole time
        const at = new T.Vector3(P.pos.x, 0, P.pos.z), t0 = G.time; let foe = b;
        const stop = d.every((dt) => {
          const f = foe && !foe.dead ? foe : null, tx = f ? (P.pos.x * 0.6 + f.pos.x * 0.4) : P.pos.x, tz = f ? (P.pos.z * 0.6 + f.pos.z * 0.4) : P.pos.z, k = 1 - Math.exp(-dt * 1.6);
          at.x += (tx - at.x) * k; at.z += (tz - at.z) * k; const u = Math.min(1, (G.time - t0) / 13), yaw = lerp(-2.55, -1.75, u * u * (3 - 2 * u)); // from south-south-west round to the west
          cam.hold([at.x + Math.sin(yaw) * 6.2, P.pos.y + 1.05, at.z + Math.cos(yaw) * 6.2], [at.x, P.pos.y + 1.45, at.z], { lens: 0.92, hand: 0.01 });
        });
        return { set: (e) => { foe = e; }, stop };
      })();
      // (i) the one at the knight: the three strokes, cutting into his swing
      turnTo(d, b, b.angleTo(P), 0.4).catch(() => {}); turnTo(d, P, P.angleTo(b), 0.4).catch(() => {});
      march(d, e1, ...fx(-1.2, 15.4), 4.4).catch(() => {}); // the next already in under the arch
      await march(d, b, P.pos.x + (b.pos.x - P.pos.x) * 0.45, P.pos.z + (b.pos.z - P.pos.z) * 0.45, 3.4);
      loose(b); b.startMove(b.type.moves[0], 0.1); await gw(0.28);
      await swing('l1', b, 0); await gw(0.22); await swing('l2', b, 0); await gw(0.22); await kill('l3', b); await gw(0.35);
      // (ii) out of the gate on his left: the shield into its face, then the cut that lifts it off its feet
      take.set(e1); march(d, e2, ...fx(1.4, 16.0), 4.4).catch(() => {});
      await march(d, e1, P.pos.x + (e1.pos.x - P.pos.x) * 0.3, P.pos.z + (e1.pos.z - P.pos.z) * 0.3, 4.6); turnTo(d, P, P.angleTo(e1), 0.15).catch(() => {});
      await swing('f1', e1, 0, { gap: 1.2 }); SFX.clang && SFX.clang(); G.shake = Math.max(G.shake, 0.2); await gw(0.32); await kill('f2', e1, { gap: 1.7 }); await gw(0.4);
      // (iii) the next comes in swinging: he goes under it, and comes up cutting
      take.set(e2); march(d, e3, ...fx(-0.3, 17.0), 4.4).catch(() => {});
      await march(d, e2, P.pos.x + (e2.pos.x - P.pos.x) * 0.25, P.pos.z + (e2.pos.z - P.pos.z) * 0.25, 4.8); loose(e2); e2.face = e2.angleTo(P); e2.startMove(e2.type.moves[0], 0.1);
      await d.until(() => e2.st > e2.mv.wind - 0.25 || e2.dead);
      { const dx = e2.pos.x - P.pos.x, dz = e2.pos.z - P.pos.z, l = Math.hypot(dx, dz) || 1, sg = (P.pos.x - FORE.x) > 0 ? -1 : 1, rx = (-dz / l) * sg, rz = (dx / l) * sg; // past its shoulder, toward the middle of the court
        P.face = Math.atan2(rx * 0.8 + (dx / l) * 0.6, rz * 0.8 + (dz / l) * 0.6); P.play(CL.roll, 0.06); SFX.roll(); FX.dust.emit(P.pos, 5, 1.2, 0xb8a37c, 0.4, { flat: 1, grav: -1, up: 0.4 });
        const t0 = G.time, f = P.face, run = d.every(() => { const u = G.time - t0, sp = u < 0.36 ? 8.6 : lerp(8.6, 2.5, Math.min(1, (u - 0.36) / 0.2)); P.vel.set(Math.sin(f) * sp, 0, Math.cos(f) * sp); });
        await gw(0.56); run(); }
      await turnTo(d, P, P.angleTo(e2), 0.14); await kill('ra', e2, { gap: 1.6 }); await gw(0.35);
      // (iv) the last, at a run: he lets it come, and meets it with the heavy blow
      take.set(e3); turnTo(d, P, P.angleTo(e3), 0.3).catch(() => {});
      await march(d, e3, P.pos.x + (e3.pos.x - P.pos.x) * 0.5, P.pos.z + (e3.pos.z - P.pos.z) * 0.5, 5.2);
      loose(e3); e3.face = e3.angleTo(P); e3.startMove(e3.type.moves[0], 0.1); await d.until(() => e3.st > e3.mv.wind - 0.45 || e3.dead); P.face = P.angleTo(e3);
      P.play(CL.hs, 0.03); SFX.swing(ATK.hs.snd); await gw(ATK.hs.act[0] + 0.04);
      e3.takeHit(ATK.hs, P, 999); G.hitstop = Math.max(G.hitstop, 0.12); G.slow = Math.max(G.slow, 0.7);
      await gw(1.1); take.stop();
      // 5. Alone in the court. Behind him, rising, as he turns to the doors and the one cold light, and the last of them in the breach.
      // He walks out into the middle of the court, toward them, so the camera that is handed over has open court behind him (by the gate it stood in the wall).
      P.cineTrail = false; P.stop(0.25); P.state = 'loco'; P.calm = true; const go = stroll(d, ...fx(0, 8.4), 2.2, 5.5);
      cam.shot([P.pos.x + 1.0, P.pos.y + 1.2, P.pos.z + 2.4], [P.pos.x, P.pos.y + 1.5, P.pos.z - 4], 0, { lens: 0.9 }); cam.shot(fx3(0.3, 3.4, 12.0), fx3(0, 1.8, -10), 4.2, { ease: 'smooth' });
      await go; await turnTo(d, P, PI, 0.5); await gw(0.6); P.calm = false; P.inv = 0; G.freezeAI = false; ui.letterbox(false);
    } else { P.place(...fx(0, 12.4), PI); ui.fade(0, 0.8); }
    G.cinematic = false; ui.cinematic(false); P.calm = false; cam.behind(); P.controlEnabled = true; ui.objective('Reach the doors');
    // The sentry turns when he is near. Two lessons, once (not again on a retry): he only stands there for them.
    await d.until(() => P.dist(S) < 8 || S.hp < S.maxHp); turnTo(d, S, S.angleTo(P), 0.6).catch(() => {});
    if (!G.taughtStrike) {
      // (Owner, Nov 2026.) He keeps the breach (Enemy.post) and his blows are pulled (dmgK): it looks like a fight and costs
      // little. The captain can't get by him: the barricade closes the rest of the court, and `bar` holds its line in the
      // breach, a pace in front of him. So the lock has to be found; it is no longer skipped by landing blows without it.
      const beaten = () => S.hp <= 1, line = FORE.z - 2.2; let n = 0, hp = S.hp; const hits = d.every(() => { if (S.hp < hp) n++; hp = S.hp; });
      S.post = { z: FORE.z - 3.1, x0: FORE.x - 1.5, x1: FORE.x + 2.2 }; S.dmgK = 0.4; S.hold = false; S.cd = 1.0;
      const bar = d.every(() => { if (P.pos.z < line) { P.pos.z = line; if (P.vel.z < 0) P.vel.z = 0; } });
      // (Audit item 2: the lesson happens in a fight.) The lock is taught on his first wind-up, with the fight slowed for it, as
      // the waystation's tips are: the blade is coming, and facing it is what the lock is for. If the captain stands off and
      // nothing has swung in eight seconds, it is a plain hint. His blows are still pulled (dmgK): whether the first sentry
      // should hit at full strength changes how the first fight plays, and is the owner's to say.
      const LOCK = 'Lock on to the sentry with {k}', locked = () => P.lock === S; { const t0 = G.time; await d.until(() => S.state === 'wind' || locked() || beaten() || G.time - t0 > 8); }
      if (!locked() && !beaten()) { if (S.state === 'wind') ui.tip(LOCK, locked); else ui.hint(LOCK); }
      await d.until(() => locked() || beaten());
      if (!beaten()) { n = 0; ui.tip('Strike: {l}. Tap up to three times for a combo.', () => n >= 1); await d.until(() => n >= 3 || beaten()); } // (owner, 5 Dec 2026: slowed like the lock's tip before it; one without the other was odd; owner, Dec 2026: no gap between the two, the strike's tip takes the lock's place at once so the slowed fight never lets up between them; and no banner or flash for it: too early in the game to make an achievement of)
      hits(); bar(); ui.hint(''); G.taughtStrike = true;
    }
    S.post = null; S.dmgK = 1; S.spare = false; S.hold = false; if (S.state === 'chase' || S.state === 'circle') S.cd = 1.4;
    await d.until(() => S.dead); await d.wait(0.9);
    // Two more, out of the doors.
    G.spawn('glasssentry', ...fx(-0.4, -15.2), { hpMul: 0.75 }); G.spawn('glasssentry', ...fx(0.4, -16.1), { hpMul: 0.75 });
    await glance(d, ...fx(0, -13.2), { from: fx3(3.4, 2.3, -5.6), y: 1.5, hold: 2.3 });
    await d.until(() => live() === 0);
    ui.objective('Go in through the doors'); L.marker(...fx(0, -12.2));
    await d.until(() => P.pos.z < FORE.z - 12.0 && Math.abs(P.pos.x - FORE.x) < 1.6); // at the pillar of light, in the mouth of the doorway (it used to wait until he was well inside the passage)
    L.marker(null); ui.objective(''); P.controlEnabled = false; ui.fade(1, 1.3); await d.wait(1.5);
  },
});

// The halls above the vault (owner, Nov 2026). He comes down the stair from the forecourt into a gallery
// lined with the dead of both sides, the many who tried. The shield is taught on the first of
// the Usurper's guard he meets there (lock on and strike were taught outside; all three used to be taught at the Door).
// One of the realm's knights is still alive, and tells him what they learned: the Usurper bleeds
// and does not die, and the Door below is what he came for. Then the guard come up from the
// rotunda in waves, and the last of them hold the head of the stair. Her lines are a draft.
const hx = (x, z) => [HALLS.x + x, HALLS.z + z], hx3 = (x, y, z) => [HALLS.x + x, y, HALLS.z + z];
stage('halls', {
  checkpoint: true,
  async run(d) {
    ui.fade(1, 0); G.resetWorld({ site: 'halls', player: [...hx(0, -0.4), PI], corin: null, quiet: true }); // (quiet until the knight is dead: audit item 11)
    const P = G.player, L = G.level; G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.calm = true; G.maxAtk = 1; preloadMusic('blade', 'sealed');
    const K = new Extra(LOOKS.knight, ...hx(-2.95, -25.2), PI / 2); K.play(C(0.1, [0, PZ.sit]), 0.01);
    const F = G.spawn('glassguard', ...hx(0.6, -13.4), { spare: true }); F.hold = true; // the first of them, standing over a soldier who is down and not yet dead
    const V = new Extra(LOOKS.line, ...hx(1.25, -14.45), 2.4); V.dead = true; V.play(C(0.1, [0, PZ.down]), 0.01); F.face = F.angleTo(V);
    const plead = pose({ shL: [-1.25, 0, 0.45], elL: [-0.9], neck: [-0.35, 0.3, 0], chest: [-0.12] }, PZ.down), chop = eClip('over', 0.9, 1.3);
    const stair = [G.spawn('glasswarden', ...hx(0, -55.0)), G.spawn('glassguard', ...hx(-1.4, -53.4)), G.spawn('glassguard', ...hx(1.4, -53.7))]; for (const e of stair) { e.hold = true; e.face = 0; } // and the last, at the head of the stair from the start: far off, against the Door's light
    const left = () => G.enemies.filter((e) => !e.dead && !e.hold).length, south = (z) => P.pos.z < HALLS.z + z;
    const loose = d.every(() => { if (stair[0].hold && south(-46.8)) { for (const e of stair) { e.hold = false; e.cd = rnd(1, 2); } G.boss = stair[0]; G.maxAtk = 2; } });
    // He comes down into the gallery, seen from the floor among the dead.
    cam.shot(hx3(1.9, 0.55, -8.6), hx3(-0.2, 1.5, -1.5)); cam.shot(hx3(1.5, 0.8, -7.6), hx3(-0.1, 1.45, -2.5), 6); ui.fade(0, 2.6);
    playMusic('blade', { cross: 2.5, fade: 3 }); // (owner, Nov 2026) the fight's music from the moment he is in the halls: it used to wait for the knight to die
    await d.wait(1.0); await stroll(d, ...hx(0, -3.8), 1.4, 6);
    // Down the gallery, one of the Usurper's guard is finishing a man off. (Shown, so the first foe is already someone to stop.)
    cam.shot(hx3(-1.9, 1.2, -9.4), hx3(0.9, 0.9, -14.0)); cam.shot(hx3(-1.6, 1.1, -10.2), hx3(0.9, 0.8, -14.0), 4);
    V.play(C(0.7, [0.7, plead]), 0.2); await d.wait(0.6);
    F.play(chop, 0.2); SFX.tele(); await d.wait(0.9); SFX.swing(0.5); await d.wait(0.12);
    { const at = new T.Vector3(V.pos.x, 0.35, V.pos.z), dir = new T.Vector3(V.pos.x - F.pos.x, 0, V.pos.z - F.pos.z).normalize(); SFX.big(); blood(at, dir, 2, true, F); V.flash = 0.8; V.play(C(0.5, [0.12, pose({ chest: [-0.3], neck: [-0.5] }, PZ.down), 'o'], [0.5, PZ.down]), 0.04); }
    await d.wait(1.5); F.stop(0.4); await d.wait(0.4);
    G.cinematic = false; ui.cinematic(false); P.calm = false; cam.behind(); P.controlEnabled = true; ui.objective('Find the way down to the vault'); L.goal(...hx(0, -56.3)); // (the pointer, no beam)
    // The first guard turns from his work and comes on. The shield, once (not again on a retry): he can't be killed until two of his
    // swings have been stopped, and then a tip says what stopping them costs.
    await d.until(() => P.dist(F) < 8.5 || F.hp < F.maxHp); turnTo(d, F, F.angleTo(P), 0.5).catch(() => {});
    const beaten = () => F.hp <= 1;
    if (!G.taughtDoor) {
      let n = 0; const off = G.on((k, e) => { if (k === 'struck' && (e.result === 'block' || e.result === 'parry')) n++; });
      F.hold = false; F.cd = 1.0; // the shield stops blows from the front only, so a player not yet locked is told to lock as well
      if (P.lock === F) ui.tip('Hold {b} to raise your shield', () => P.guarding, 2.6); // (2.6 s at the least: owner, 2 Dec 2026, it was gone the moment the shield came up and felt rushed)
      else ui.tip('Lock on ({k}) and hold {b} to raise your shield', () => P.guarding && P.lock === F, 2.6);
      await d.until(() => n >= 2 || beaten()); off(); G.taughtDoor = true; if (n >= 2 && !G.auto) learned(d, 'Shield');
      const tip = 'Every blow your shield stops costs stamina'; if (n >= 2) ui.tip(tip); else ui.hint(''); d.wait(6).then(() => { if (ui._hint === tip) ui.hint(''); }, () => {}); // (not shown if he was beaten down without a block)
    }
    F.hold = false; F.spare = false;
    await d.until(() => F.dead);
    // Further down, someone is still alive.
    await d.until(() => south(-22.2)); await settled(d);
    P.controlEnabled = false; P.lock = null; P.calm = true; G.cinematic = true; ui.cinematic(true); ui.objective('');
    K.play(C(1.0, [1.0, PZ.sitUp]), 0.2);
    const kz = -25.2, s = P.pos.z >= K.pos.z ? 1 : -1; // he goes straight to her and stops on the side he came from (he used to walk round to her far side); the camera takes the other side
    cam.shot(hx3(1.5, 1.5, kz - 2.8 * s), hx3(-2.4, 0.8, kz + 0.4 * s)); cam.shot(hx3(0.7, 1.2, kz - 1.9 * s), hx3(-2.5, 0.8, kz + 0.5 * s), 7); // she is in the front of the shot, and he comes to stand beyond her
    await stroll(d, ...hx(-1.5, kz + 1.25 * s), 1.6, 5); await turnTo(d, P, P.angleTo(K), 0.4);
    await d.talk([
      ['Knight', 'You came. ...Then one of us can still reach him.'],
      ['Knight', 'We all cut him. He bled like a man, and got up again. Three times I watched him not die.'],
    ]);
    cam.shot(hx3(-0.5, 1.0, kz - 1.0 * s), hx3(-2.85, 0.9, kz)); cam.shot(hx3(-0.8, 0.95, kz - 0.8 * s), hx3(-2.85, 0.9, kz), 6); // close on her
    await d.talk([
      ['Knight', '...The Door. Put him through it. ...Shut it.'], // (draft; audit: she is dying, not briefing him)
    ]);
    // Below them the glass answers, and the guard come back up.
    SFX.boom(); G.shake = 0.2; L.flare = 0.55;
    // (Owner, 3 Dec 2026: sometimes they reached him while she was still talking.) They are held in the side passages, out of
    // sight, until the shot down to the rotunda, and come out into it there; he has control a few seconds before they reach him.
    const back = [[11.6, -38], [-11.6, -38.4], [11.0, -37.2]].map(([x, z]) => { const e = G.spawn('glassguard', ...hx(x, z)); e.hold = true; return e; });
    await d.wait(0.7);
    await d.talk([['Knight', 'Go. They are coming back up.']]);
    K.play(C(1.6, [1.6, PZ.sitDead]), 0.2);
    { const x = P.pos.x + 0.7, z = P.pos.z + 5.75; cam.shot([x, 3.3, z], hx3(0, 0.6, -33)); cam.shot([x + 0.1, 3.25, z - 0.4], hx3(0, 0.6, -33), 2.5); } // from behind him and above, down to the rotunda: he is in the shot, low on the left, so the thought that follows is over his head (owner, 29 Nov 2026)
    // (Director's audit, Dec 2026, item 8: the thoughts are cut to four, and the rest are staged.) He used to think "Gone.
    // ...The Door, then." Now: his head stays bowed to her a beat too long; then it comes up, and he turns to the way down.
    P.lookY = clamp(wrap(P.angleTo(K) - P.face), -0.9, 0.9); P.lookP = 0.4; await d.wait(2.3); P.lookP = 0; P.lookY = 0; await d.wait(0.5); await d.wait(0.5); for (const e of back) { e.hold = false; e.cd = rnd(1.2, 2.0); } await turnTo(d, P, PI, 0.8); await d.wait(0.3); // (the guards are let go as his head comes up, so he still has control a few seconds before they reach him)
    G.cinematic = false; ui.cinematic(false); P.calm = false; P.face = PI; cam.behind(); P.controlEnabled = true; G.quiet = false; ui.objective('Cut your way down to the vault');
    await d.until(() => left() === 0);
    // The rotunda: they come out of the side passages, twice.
    await d.until(() => south(-33.5));
    G.maxAtk = 2; G.spawn('glassguard', ...hx(11.6, -38)); G.spawn('glassguard', ...hx(11.0, -37.2)); G.spawn('glassshield', ...hx(-11.6, -38));
    if (stair[0].hold) await glance(d, ...hx(7.4, -38), { from: hx3(-3.5, 3.0, -33.5) });
    await d.until(() => left() === 0); await d.wait(0.8);
    G.spawn('glassguard', ...hx(-11.6, -38)); G.spawn('glassguard', ...hx(-11.0, -38.8)); G.spawn('glassshield', ...hx(11.6, -38)); G.spawn('glassguard', ...hx(11.0, -37.2));
    // (owner, 6 Dec 2026: the camera turned to every wave; once is enough, and the second comes without it)
    await d.until(() => left() === 0);
    // The head of the stair.
    ui.objective('Go down to the vault'); L.marker(...hx(0, -56.3));
    await d.until(() => live() === 0 && Math.hypot(P.pos.x - hx(0, -56.3)[0], P.pos.z - hx(0, -56.3)[1]) < 1.7);
    loose(); L.marker(null); ui.objective(''); G.boss = null; P.controlEnabled = false; ui.fade(1, 1.3); await d.wait(1.5);
  },
});

// Prologue: the climax nobody saw. The Glass Door dressing turns the end of the Narrows into
// the vault. It opens on the end of the fight with a few cards of footing (owner's note: don't
// spell the theme out): the Usurper is cornered and already beaten (TYPES.usurper), and all that
// is left is to put him behind the glass. No cards any more (the opening has none). No hints here: the forecourt and the halls teach the basics.
const PALE = '#cfeee8'; // the Glass Door's light, as a wash over the screen (ui.fade's colour)
// Two things are shown and neither is said (docs/story.md, The Usurper and the Glass Door; director's audit, Dec 2026): he can't
// be killed (the captain cuts him down, takes it for the end and walks away; the vault shakes and
// he gets up), and the seal takes the years he took in with him: whatever was his doing is taken out of the world, not run
// backwards (the blood is drawn into the glass, the captain is unmarked, the court above stands whole at the same hour).
const VAULT = -14.5, KICK_AT = 0.27; // VAULT: the captain can't back out of the vault (its wall is at the canyon mouth); KICK_AT: when the heel lands in CL.kick (anim.js)
stage('door', {
  checkpoint: true,
  async run(d) {
    ui.fade(1, 0); G.resetWorld({ player: [0, -17, PI], corin: null, gate: 'door' }); // behind a black screen: he has come down the stair from the halls
    const P = G.player; G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; G.freezeAI = true; G.maxAtk = 1;
    preloadMusic('blade', 'sealed');
    const U = G.spawn('usurper', 0.3, -23.2, { spare: true }); U.hp = U.maxHp * 0.75; // some of the fight is behind them
    // (Owner, Nov 2026.) He is not alone when the captain comes off the stair: the last of the many who tried is on her knees
    // before him, and he cuts her down. Then he turns to the one who is left. (She lies where she fell through the fight, and the sealing takes her with the rest.)
    const last = new Extra({ ...LOOKS.knight, weapon: undefined }, -1.0, -22.0, 0); last.face = last.angleTo(U); U.face = U.angleTo(last); last.play(C(0.1, [0, PZ.kneel]), 0.01);
    cam.shot([1.9, 0.9, -19.9], [-0.5, 1.2, -22.9]); // from the foot of the stair, low: the two of them against the Door
    await d.wait(0.5); ui.fade(0, 2.2); cam.shot([1.5, 1.0, -20.5], [-0.5, 1.25, -22.9], 4);
    playMusic('blade', { cross: 2.5, fade: 3 }); // the title theme fades out, then the fight's own music fades in
    await d.wait(1.5); last.play(C(0.6, [0.6, pose({ neck: [-0.35, 0, 0], spine: [0.2], chest: [0.05] }, PZ.kneel)]), 0.2); await d.wait(0.7); // she lifts her head to him
    { const m = U.type.moves[0]; U.play(m.clip, 0.2); SFX.tele(); await d.wait(m.wind); SFX.swing(0.5); await d.wait(0.1);
      const dir = new T.Vector3(last.pos.x - U.pos.x, 0, last.pos.z - U.pos.z).normalize(); SFX.big(); SFX.die(); last.flash = 1; blood(new T.Vector3(last.pos.x, 0.8, last.pos.z), dir, 2, true, U);
      last.lie(C(0.8, [0, PZ.kneel], [0.12, PZ.kneelHit, 'o'], [0.8, PZ.down, 'i'])); } // over onto her back, away from him, at the foot of the wall
    await d.wait(1.6); U.stop(0.5); cam.shot([1.6, 1.9, -18.4], [0.1, 1.7, -23.4], 3.4); await turnTo(d, U, 0, 1.2); // and he turns from it: bent over, breathing hard, the Door at his back
    await d.wait(2.0);
    G.cinematic = false; ui.cinematic(false); cam.behind(); P.controlEnabled = true; G.boss = U; U.cd = 2.0; ui.objective('Defeat the Usurper');
    let wall = VAULT; const keep = d.every(() => { if (P.pos.z > wall) P.pos.z = wall; if (U.pos.z > VAULT + 1) U.pos.z = VAULT + 1; });
    // No lessons here (owner, Nov 2026): lock, strike and the shield are taught in the forecourt and the halls, and one tutorial is enough.
    const beaten = () => U.hp <= 1;
    G.freezeAI = false;
    await d.until(beaten);

    // The false ending (owner, Nov 2026). He is beaten to his knees; the captain takes his time
    // over the last blow, because he thinks it is the last; he turns his back and walks away.
    // A few steps on, the vault shakes, and behind him the glass in the Usurper lights.
    // Nothing is said. Every wait on a position also has a time limit, so no shot can strand the scene.
    const hall = (x) => clamp(x, -2.25, 2.25), deep = (z) => clamp(z, -26.9, -11.9), flat = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
    const pick = (...cs) => { const c = cs.find((q) => Math.abs(q[0]) <= 2.3 && q[2] <= -11.9 && q[2] >= -26.9) || cs[cs.length - 1]; return [hall(c[0]), c[1], deep(c[2])]; }; // the first camera position that is inside the hall
    const side = (x, off) => (Math.abs(x + off) <= Math.abs(x - off) ? 1 : -1); // which way to step a camera off a line so it stays nearer the middle of the hall
    const go = async (x, z, sp, max) => { const w = (P.walk = { x, z, sp }), t0 = G.time; await d.until(() => P.walk !== w || Math.hypot(P.pos.x - x, P.pos.z - z) < 0.2 || G.time - t0 > max); if (P.walk === w) P.walk = null; };
    const turn = (c, to, dur) => { const f0 = c.face, df = wrap(to - f0); return d.tween(dur, (u) => { c.face = wrap(f0 + df * u * u * (3 - 2 * u)); }); };
    ui.objective(''); P.controlEnabled = false; P.lock = null; P.inv = 1e6; P.buf.a = ''; G.cinematic = true; ui.cinematic(true); ui.letterbox(true); G.freezeAI = true; G.slow = 0.8; G.shake = 0.15; wall = -12.2; stopMusic(2.5); // and the music stops with him
    U.open = false; U.vel.set(0, 0, 0); U.trailOn = false; U.yoff = 0; U.stagDur = 1e9; U.set('stagger'); U.hurtAmt = 0.3; U.play(CL.kneel, 0.25); // to his knees, the sword hand on the floor
    { const nx = (P.pos.x - U.pos.x) / (flat(P, U) || 1), nz = (P.pos.z - U.pos.z) / (flat(P, U) || 1); const sd = side(U.pos.x + nx * 3.2, -nz * 2.6), at = (f, l) => [U.pos.x + nx * f - nz * l, 1.3, U.pos.z + nz * f + nx * l];
      cam.shot(pick(at(3.2, 2.6 * sd), at(3.2, -2.6 * sd), at(4.6, 1.7 * sd), at(4.6, -1.7 * sd), at(5.4, 0)), [U.pos.x, 0.95, U.pos.z], 1.8); }
    { const t0 = G.time; await d.until(() => P.state === 'loco' || G.time - t0 > 0.9); } // let the swing that did it play out
    P.state = 'loco'; P.stop(0.2); P.charge = 0; P.vel.set(0, 0, 0);
    await d.wait(1.3);
    // He steps in beside the kneeling man, a little off his front, where a falling body won't land on him.
    let spot = null; for (const a of [0.95, -0.95, 1.5, -1.5]) { const x = U.pos.x + Math.sin(U.face + a) * 1.5, z = U.pos.z + Math.cos(U.face + a) * 1.5; if (Math.abs(x) < 2.2 && z > -26.6 && z < -12.6 && (!spot || Math.hypot(x - P.pos.x, z - P.pos.z) < Math.hypot(spot[0] - P.pos.x, spot[1] - P.pos.z))) spot = [x, z]; }
    if (!spot) spot = [hall(P.pos.x), deep(P.pos.z)];
    await go(spot[0], spot[1], 1.5, 3.5);
    await turn(P, P.angleTo(U), 0.45);
    await d.wait(0.8);
    // the blow, from low beside the Usurper, looking up at it
    { const ax = (P.pos.x - U.pos.x) / (flat(P, U) || 1), az = (P.pos.z - U.pos.z) / (flat(P, U) || 1), sd = side(U.pos.x - ax * 2.1, -az * 0.9);
      const at = (f, l) => [U.pos.x + ax * f - az * l, 0.55, U.pos.z + az * f + ax * l], c = pick(at(-2.1, 0.9 * sd), at(-2.1, -0.9 * sd), at(-0.6, 2.5 * sd), at(-0.6, -2.5 * sd), at(0.75, 3 * sd), at(0.75, -3 * sd), at(4.2, 1.0));
      cam.shot(c, [P.pos.x, 1.6, P.pos.z]); cam.shot([c[0] + (P.pos.x - c[0]) * 0.1, 0.5, c[2] + (P.pos.z - c[2]) * 0.1], [P.pos.x, 1.8, P.pos.z], 2.4); }
    P.state = 'cine'; P.play(CL.raise, 0.85); SFX.tele(); SFX.gather(1.0);
    await d.tween(1.0, (u) => { P.charge = u * 0.8; });
    SFX.top(); SFX.charged(); /* (owner, 2 Dec 2026: the recorded scrape of the full heavy blow belongs here too) */ 
    await d.wait(0.22); // a beat at the top, no more, and no gold on it (audit 13: gold is his strength coming back, and the held blade is the kick's)
    P.flashCol = [1, 0.15, 0.1]; P.cineTrail = true; P.play(CL.exec, 0.03); SFX.swing(0.45);
    { const t0 = G.time; await d.until(() => P.ct >= 0.1 || G.time - t0 > 0.5); }
    { const dir = new T.Vector3(U.pos.x - P.pos.x, 0, U.pos.z - P.pos.z).normalize(), at = new T.Vector3(U.pos.x, 0.95, U.pos.z);
      SFX.big(); SFX.boom(); G.hitstop = 0.24; G.shake = 0.35; G.slow = 1.5; U.flash = 1; P.charge = 0;
      FX.sparks.emit(at, 40, 8, 0xffe890, 0.4, { vx: dir.x * 3, vz: dir.z * 3, up: 1, boost: 1.8 }); FX.dust.emit(U.pos, 14, 2.4, 0x8a93a6, 0.7, { flat: 1, grav: -1 }); blood(at, dir, 3, true, P);
      const mid = [(P.pos.x + U.pos.x) / 2, (P.pos.z + U.pos.z) / 2], sd = side(mid[0], -dir.z * 3.3);
      const off = (l) => [mid[0] - dir.z * l, 1.05, mid[1] + dir.x * l], c = pick(off(3.3 * sd), off(-3.3 * sd), off(2.4 * sd), off(-2.4 * sd), [P.pos.x - dir.x * 2.8 - dir.z * 1.1, 1.5, P.pos.z - dir.z * 2.8 + dir.x * 1.1]);
      cam.shot(c, [mid[0], 0.85, mid[1]]); cam.shot([c[0] + (mid[0] - c[0]) * 0.1, 0.95, c[2] + (mid[1] - c[2]) * 0.1], [mid[0], 0.7, mid[1]], 3.5); }
    U.set('down'); U.st = -1e6; U.play(CL.fall, 0.04); G.boss = null; // he pitches forward and lies still
    d.tween(1.6, (u) => { U.eyeK = 1 - u; }).catch(() => {}); // and the light goes out of his eyes
    { const t0 = G.time; await d.until(() => P.ct >= 1.25 || G.time - t0 > 2); }
    P.cineTrail = false; P.calm = true; P.stop(1.0); // he straightens up over the body. It's done.
    await d.wait(2.4);
    // He walks away from the body to the Door, seen from the floor behind the body. (Owner, Dec 2026: the knight in the halls told
    // him to put the Usurper through the Door and shut it; he goes to do it, and it is shut fast. It opens only when the glass gets
    // him up again, which is why bringing him down before it the first time could not finish it.) He used to walk off toward the stair.
    const tz = Math.max(-25.2, Math.min(P.pos.z - 2.5, -24.6)); let tx = hall(P.pos.x * 0.5);
    if (U.pos.z < P.pos.z - 0.3 && Math.abs(U.pos.x - tx) < 1.4) { tx = hall(U.pos.x + (P.pos.x >= U.pos.x ? 1.5 : -1.5)); if (Math.abs(tx - U.pos.x) < 1.2) tx = hall(U.pos.x - Math.sign(tx - U.pos.x || 1) * 1.5); } // round the body, if it lies across his way
    // (Owner, Nov 2026: the camera often sat at the body's feet, looking up between its legs.) He fell forward, along the way he
    // faced: the camera goes down on the floor at his flank, never the feet end, on whichever side leaves the captain walking away beyond him.
    const bf = [Math.sin(U.face), Math.cos(U.face)], body = [U.pos.x + bf[0] * 0.9 * U.scale, U.pos.z + bf[1] * 0.9 * U.scale]; let floorCam = null, fs = -1e9;
    for (let k = 0; k < 24; k++) { const a = (k / 24) * PI * 2, x = hall(body[0] + Math.sin(a) * 2.5), z = deep(body[1] + Math.cos(a) * 2.5), dx = x - body[0], dz = z - body[1], l = Math.hypot(dx, dz); if (l < 1.5) continue;
      const along = (dx * bf[0] + dz * bf[1]) / l, sc = Math.min(dz / l, 0.5) - Math.max(0, -along - 0.3) * 3 - Math.max(0, along - 0.6) + l * 0.1 - (Math.hypot(x - tx, z - tz) < 2 ? 2 : 0); if (sc > fs) { fs = sc; floorCam = [x, 0.42, z]; } }
    if (!floorCam) floorCam = [hall(body[0] + 2), 0.42, deep(body[1])];
    const floorLook = [lerp(body[0], tx, 0.4), 0.95, lerp(body[1], tz, 0.4)];
    cam.shot(floorCam, floorLook); cam.shot([lerp(floorCam[0], body[0], 0.1), 0.4, lerp(floorCam[2], body[1], 0.1)], [lerp(body[0], tx, 0.5), 0.9, lerp(body[1], tz, 0.5)], 5);
    P.state = 'loco'; go(tx, tz, 1.3, 6).then(() => { if (P.calm && !P.walk) return turn(P, PI, 0.5); }).catch(() => {}); // (and if he gets there, he stands facing it)
    await d.wait(2.7); // a few steps
    // The vault shakes: a tremor more than a jolt (owner: keep the camera steadier). He stops and
    // looks about him, at the wall beside him and then up into the roof, in two closer shots.
    let quake = 0.07, lit = false; const dustAt = new T.Vector3(), rumble = d.every((dt) => {
      if (lit && Math.random() < dt * 30) FX.sparks.emit(dustAt.set(U.pos.x + rnd(-0.7, 0.7), 0.25, U.pos.z + rnd(-0.7, 0.7)), 1, 0.5, 0x9ff0e0, 1.0, { grav: -2.6, spread: 0.1, boost: 1.6 });
      G.shake = Math.max(G.shake, quake); G.level.flare = Math.max(G.level.flare, quake * 3);
      if (Math.random() < dt * 30) FX.dust.emit(dustAt.set(rnd(-2.6, 2.6), rnd(6.5, 9), rnd(P.pos.z - 7, P.pos.z + 3)), 2, 0.5, 0x9aa3b6, 1.8, { grav: 6, spread: 0.25 }); // grit off the roof
    });
    const look = (y, p, dur) => { const y0 = P.lookY, p0 = P.lookP; return d.tween(dur, (u) => { const e = u * u * (3 - 2 * u); P.lookY = y0 + (y - y0) * e; P.lookP = p0 + (p - p0) * e; }); };
    const fx = Math.sin(P.face), fz = Math.cos(P.face), rel = (f, r, y) => [P.pos.x + fx * f + fz * r, y, P.pos.z + fz * f - fx * r], head = [P.pos.x, 1.62, P.pos.z]; // rel: f metres ahead of him, r to his right
    SFX.boom(); const hush = SFX.quake(); P.walk = null; // he stops where he is; the rumble runs until the Usurper lands
    { const sd = side(P.pos.x + fx * 2.2, fz * 0.8), c = pick(rel(2.2, 0.8 * sd, 1.5), rel(2.2, -0.8 * sd, 1.5), rel(1.5, 0, 1.5)); cam.shot(c, head); cam.shot([c[0] + (head[0] - c[0]) * 0.12, 1.52, c[2] + (head[2] - c[2]) * 0.12], head, 2.2);
      await d.wait(0.45); await look(0.8 * sd, 0.06, 0.45); await d.wait(0.75); // from in front: his head comes round to the wall
      SFX.boom(); quake = 0.11;
      const c2 = pick(rel(1.0, -1.7 * sd, 0.75), rel(1.0, 1.7 * sd, 0.75), rel(1.9, 0, 0.75)), up = [P.pos.x, 2.2, P.pos.z]; cam.shot(c2, up); cam.shot([c2[0], 0.7, c2[2]], [P.pos.x, 2.5, P.pos.z], 2.4);
      await look(-0.55 * sd, -0.5, 0.6); await d.wait(1.0); } // from low at his other side: up at the roof, grit coming down past him
    // The Door answers (owner, 2 Dec 2026: it wasn't clear why it opened, coming after he was already up). Now it is the Door
    // that gets him up, and is seen to: the seal strains and breaks in front of the captain, the leaves draw apart, and a
    // shaft of its light goes down the hall to the body. The glass in him lights where it touches; it hauls him up by it.
    // So what has to be done with him is plain: back through there. No swoosh or chime on any of it (owner): the vault's
    // rumble carries it, with a dull blow as the seal goes.
    const SEAL = new T.Vector3(0, 3.3, -27.55), chest = (v) => v.set(U.pos.x, U.pos.y + U.yoff + 1.15 * U.scale, U.pos.z);
    const doorFrom = (x) => new T.Vector3(clamp(x, -1.5, 1.5), 3.3, -27.9); // where in the doorway a shaft starts: on the body's side of the captain, and high, so it goes by him, not through him
    look(0, 0, 0.5).catch(() => {}); turn(P, PI, 0.6).catch(() => {});
    { const sd = side(P.pos.x, 1.2), cz = deep(Math.min(P.pos.z + 3.4, -19.5)); cam.shot([hall(P.pos.x + 1.2 * sd), 1.95, cz], [0, 2.9, -27.5]); cam.shot([hall(P.pos.x + 1.0 * sd), 2.0, cz - 0.7], [0, 3.2, -27.5], 3.4); }
    quake = 0.13; await d.tween(0.9, (u) => { G.level.flare = Math.max(G.level.flare, 0.25 + u * 0.5); if (Math.random() < 0.3 + u * 0.6) FX.sparks.emit(SEAL, 1, 1.5 + u * 2, 0xbff5ea, 0.5, { boost: 2 }); }); // the seal strains
    SFX.boom(); G.shake = 0.3; G.level.flare = 1; P.calm = false; FX.sparks.emit(SEAL, 60, 5, 0xbff5ea, 0.9, { boost: 2 }); FX.grit.emit(SEAL, 30, 4, 0x9a8a58, 1.2); // and goes: the chains fall away
    d.tween(1.5, (u) => G.level.sealBreak(u * 1.5)).catch(() => {});
    await d.wait(0.25);
    await d.tween(1.7, (u) => { G.level.doorOpen(u); if (Math.random() < 0.6) FX.sparks.emit(new T.Vector3(rnd(-1.8, 1.8), rnd(0.3, 6), -27.5), 1, 0.5, 0x9ff0e0, 1.2, { grav: -0.5, vz: 1.5, spread: 0.3, boost: 2 }); });
    await d.wait(0.35);
    // From the floor behind the body again: the light comes down the hall past him and finds it.
    const bx = body[0] + (body[0] - P.pos.x >= 0 ? 1.1 : -1.1), ray = beam(doorFrom(bx), new T.Vector3(body[0], 0.3, body[1])), tip = new T.Vector3();
    cam.shot(floorCam, [floorLook[0], 0.8, floorLook[2]]); cam.shot([floorCam[0], 0.46, floorCam[2] + 0.3], floorLook, 3);
    await d.tween(0.4, (u) => { ray.u = u * u; });
    SFX.top(); lit = true; U.flash = 1; G.shake = Math.max(G.shake, 0.2); shock(U.pos, 2.6, 0x9ff0e0); FX.sparks.emit(new T.Vector3(U.pos.x, 0.4, U.pos.z), 50, 3, 0x9ff0e0, 1.3, { grav: -2, spread: 0.6, boost: 2 });
    d.tween(1.2, (u) => { U.eyeK = u * 2.4; }).catch(() => {});
    await d.wait(1.3);
    // He turns. Over his shoulder: the Usurper is hauled up off the floor on the light, hangs, and drops onto his feet.
    { const ax = (U.pos.x - P.pos.x) / (flat(P, U) || 1), az = (U.pos.z - P.pos.z) / (flat(P, U) || 1), sd = side(P.pos.x - ax * 2.1, -az * 0.9);
      const cx = hall(P.pos.x - ax * 2.1 - az * 0.9 * sd), cz = deep(P.pos.z - az * 2.1 + ax * 0.9 * sd); cam.shot([cx, 1.7, cz], [U.pos.x, 0.7, U.pos.z]); cam.shot([cx + ax * 0.5, 1.65, cz + az * 0.5], [U.pos.x, 1.7, U.pos.z], 3.2); }
    turn(P, P.angleTo(U), 0.8).catch(() => {});
    U.face = U.angleTo(P); U.play(CL.rise, 0.3); const t0y = ray.to.y;
    await d.tween(2.4, (u) => { U.yoff = 0.34 * U.scale * Math.sin(Math.min(1, u / 0.85) * PI / 2); U.hp = Math.max(U.hp, U.maxHp * 0.6 * u); const e = Math.min(1, u / 0.6); chest(tip); ray.to.set(lerp(body[0], tip.x, e), lerp(t0y, tip.y, e), lerp(body[1], tip.z, e)); // the shaft comes up with him, to his breast
      if (Math.random() < 0.5) FX.sparks.emit(new T.Vector3(U.pos.x + rnd(-0.9, 0.9), 0.1, U.pos.z + rnd(-0.9, 0.9)), 1, 0.6, 0x9ff0e0, 0.9, { grav: -3.5, spread: 0.1 }); });
    ray.end(0.5); await d.tween(0.2, (u) => { U.yoff = 0.34 * U.scale * (1 - u * u); }); // it lets him go, and he drops
    U.yoff = 0; quake = 0; G.shake = 0.3; SFX.boom(); hush(1.2); playMusic('blade', { fade: 0.4, cross: 0.2 }); shock(U.pos, 3.4, 0x9ff0e0); FX.dust.emit(U.pos, 16, 2.6, 0x8a93a6, 0.7, { flat: 1, grav: -1 }); G.level.flare = 0.7; // he lands
    await d.wait(0.75); rumble();
    U.stop(0.3); U.set('circle'); U.hurtAmt = 0.55; U.eyeK = 1.5; U.phase2 = true; U.cd = 1.3; U.hp = Math.max(U.hp, U.maxHp * 0.6); // up again, straighter, and angrier
    P.face = P.angleTo(U); wall = Math.max(VAULT, P.pos.z + 0.05);
    G.cinematic = false; ui.cinematic(false); ui.letterbox(false); cam.behind(); P.controlEnabled = true; P.inv = 0; G.freezeAI = false; G.boss = U;
    // Round two (owner, Nov 2026): he gets up as often as he is cut down. The knight said what holds him:
    // it ends only if he is brought down on the ward before the Door. Anywhere else the glass has him up
    // again, in play, with less left in him. A thought says so, the objective names the Door and the ward pulses.
    // (Dec 2026) Now that it is open he keeps away from it: while he is not being pressed (no blow of the captain's reaching him for
    // 1.2 s) he steps back out of the ward, the deeper in the quicker, so he has to be driven onto it, not just fought where he stands.
    let hitT = -9; const offHit = G.on((k, e) => { if (k === 'landed' && e.enemy === U) hitT = G.time; });
    const shy = d.every((dt) => { if (G.freezeAI || (U.state !== 'circle' && U.state !== 'chase') || G.time - hitT < 1.2) return; const k = clamp((-19.6 - U.pos.z) / 2.2, 0, 1); if (k > 0) U.vel.z += dt * 6.6 * k; }); // (into his velocity, which his own footwork damps at 6 a second: about 1.1 m/s at the deepest, and he steps it, where moving him outright slid him)
    ui.objective('Drive him through the Door'); let bt = 1.5; const beat = d.every((dt) => { if ((bt -= dt) <= 0) { bt = 2.6; shock(new T.Vector3(0, 0, -24), 2.0, 0x9ff0e0); } }); // a ring runs out over the ward every few seconds (the waypoint beam would hide him and the Door)
    for (let ups = 0; ; ups++) {
      await d.until(() => U.hp <= 1); if (U.pos.z < -20.8) break;
      U.open = false; U.vel.set(0, 0, 0); U.trailOn = false; U.yoff = 0; U.set('down'); U.st = -1e6; U.hurtAmt = 0.3; U.play(CL.kneel, 0.25); G.slow = Math.max(G.slow, 0.5); // to his knees again
      await d.wait(1.4); // (the thought "Not here. Into the Door." is gone: the shaft of light finding him is the instruction)
      const again = beam(doorFrom(U.pos.x), chest(new T.Vector3())); await d.tween(0.3, (u) => { again.u = u * u; }); d.wait(1.1).then(() => again.end(0.5)).catch(() => again.end(0.1)); // the Door's light finds him again, wherever he is
      SFX.top(); U.flash = 1; G.shake = Math.max(G.shake, 0.15); G.level.flare = Math.max(G.level.flare, 0.5); shock(U.pos, 2.6, 0x9ff0e0); FX.sparks.emit(new T.Vector3(U.pos.x, 0.4, U.pos.z), 36, 3, 0x9ff0e0, 1.1, { grav: -2, spread: 0.6, boost: 2 });
      U.stop(0.9); await d.tween(1.0, (u) => { U.hp = Math.max(U.hp, U.maxHp * 0.35 * u); }); // and the glass has him up
      U.set('circle'); U.hurtAmt = 0.55; U.cd = 0.8;
    }
    // the sealing
    keep(); beat(); shy(); offHit(); ui.objective(''); ui.thought(''); P.controlEnabled = false; P.lock = null; P.inv = 1e6; G.freezeAI = true; G.cinematic = true; ui.cinematic(true); ui.letterbox(true);
    // (Owner, 3 Dec 2026: a kick into the Door, "something sick".) The last blow sends him reeling back onto the ward. He draws
    // himself up, the glass sword high, for one more blow, and the captain puts a running kick into his breastplate before it can
    // fall: he folds over the heel and goes back through the open Door in the air, and its light catches him and takes him in.
    // (He used to be drawn in off his heels by the light, with the captain standing by.) Three shots: close on him reeling (the
    // captain is put on his mark meanwhile, off camera, since the fight can end anywhere on the ward), the kick in profile (from
    // behind the captain on a phone held upright, which can't fit the two side by side), and from the floor behind the captain
    // as the Usurper goes into the light. The music stops on the blow; the sealing's comes in once the Door has him.
    U.stagDur = 99; U.open = false; U.set('stagger'); U.play(CL.stun, 0.08); U.vel.set(0, 0, 0); U.trailOn = false; U.yoff = 0; G.slow = 0.6; G.shake = 0.25;
    const door = new T.Vector3(clamp(U.pos.x, -1.3, 1.3), 0, -28.05); // where he goes in (the doorway's opening is about ±1.9, less his breadth)
    const nx = 0, nz = 1; // the kick goes straight down the hall at the Door, wherever on the ward he is: beaten in a corner, he is kicked at the Door and its light draws him across into the doorway (aimed at the doorway itself, the run-up and the cameras went out through the walls)
    const back = clamp(U.pos.z + 26.3, 0, 0.4), U1 = [U.pos.x - nx * back, U.pos.z - nz * back]; // he reels a step back toward it (never into the doorway)
    const along = (f, l, y) => [U1[0] + nx * f - nz * l, y, U1[1] + nz * f + nx * l]; // f metres out from him, away from the Door; l to one side
    const S = [clamp(U1[0] + nx * 2.4, -2.05, 2.05), U1[1] + nz * 2.4], K = [clamp(U1[0] + nx * 1.25, -2.1, 2.1), U1[1] + nz * 1.25]; // the captain's mark, and where he stands as the heel lands
    // Cameras here are taken from candidates in order: the first inside the hall with nothing close in front of it (the knight he cut
    // down as the captain came in lies where she fell, and filled a shot taken down on the floor beside her), else the first inside.
    const inside = (c) => Math.abs(c[0]) <= 2.3 && c[2] <= -11.9 && c[2] >= -26.9, best = (look, ...cs) => cs.find((c) => inside(c) && clearOf(c, look)) || cs.find(inside) || pick(...cs);
    const clearOf = (c, look) => { const vx = look[0] - c[0], vz = look[2] - c[2], lx = last.pos.x - c[0], lz = last.pos.z - c[2]; return (vx * lx + vz * lz) < 0 || Math.hypot(lx, lz) > 2.6; };
    { const sd = side(U1[0] + nx * 1.5, -nz * 1.15), head = [U1[0], 1.55, U1[1]], c = best(head, along(1.5, 1.15 * sd, 0.7), along(1.5, -1.15 * sd, 0.7), along(1.9, 0.7 * sd, 0.75));
      cam.shot(c, head); cam.shot([lerp(c[0], head[0], 0.15), 0.72, lerp(c[2], head[2], 0.15)], [U1[0], 1.8, U1[1]], 1.4); } // close and low on him, looking up
    P.state = 'cine'; P.walk = null; P.calm = false; P.charge = 0; P.cineTrail = false; P.lookY = P.lookP = 0; P.place(S[0], S[1], Math.atan2(U1[0] - S[0], U1[1] - S[1])); P.play(C(0.1, [0, PZ.guard]), 0.01);
    { const ux = U.pos.x, uz = U.pos.z; d.tween(0.45, (u) => { const e = 1 - (1 - u) * (1 - u); U.pos.x = lerp(ux, U1[0], e); U.pos.z = lerp(uz, U1[1], e); }).catch(() => {}); }
    await d.wait(0.3); turn(U, Math.atan2(S[0] - U1[0], S[1] - U1[1]), 0.35).catch(() => {});
    await d.wait(0.15);
    U.hurtAmt = 0; U.play(CL.ulast, 0.3); SFX.tele(); d.tween(0.55, (u) => { U.eyeK = 1.5 + u * 1.3; }).catch(() => {}); // he straightens out of his stoop as the sword goes up
    d.wait(0.35).then(() => { U.root.updateMatrixWorld(true); FX.sparks.emit(U.rig.wTip.getWorldPosition(new T.Vector3()), 12, 2, 0x9ff0e0, 0.5, { grav: 0, boost: 2 }); }, () => {});
    await d.wait(0.3);
    // The kick, in profile: the camera as far out to the side as the hall allows. A phone held upright sees about 35° across, too
    // little for the two side by side in a hall this narrow (and from behind, his back hid the kick): there it looks back up the
    // hall from beside the Usurper, with the captain coming in at it, or, with no floor between the Usurper and the Door, from far
    // back and to one side, high enough to see past the captain.
    const portrait = innerWidth < innerHeight;
    { let c, look;
      if (portrait) { const sd = side(U1[0], -1.35), f = [along(-1.3, 1.35 * sd, 1.0), along(-1.3, -1.35 * sd, 1.0)].find(inside); // (from the Door's side; or, with no floor there, from high up behind, which sees the Usurper over the captain's head)
        if (f) { c = f; look = along(1.5, 0, 1.15); } else { look = along(0.9, 0, 0.9); const s2 = side(U1[0], -1.0); c = best(look, along(6.0, 1.0 * s2, 3.0), along(6.0, -1.0 * s2, 3.0)); } }
      else { let b = null; for (const sd of [1, -1]) { const l = Math.min(2.7, 2.25 + sd * U1[0]); if (!b || l > b.l) b = { sd, l }; } // (as far to the side as the walls let it: along() puts l to the west)
        look = along(1.0, 0, 1.05); c = best(look, along(1.2, b.l * b.sd, 0.95), along(1.2, -b.l * b.sd, 0.95)); }
      cam.shot(c, look); cam.shot([lerp(c[0], look[0], 0.08), c[1], lerp(c[2], look[2], 0.08)], look, 1.2); }
    await d.wait(0.12); // he sets himself
    P.noLayer = true; P.play(CL.kick, 0.1); SFX.tele();
    await d.tween(KICK_AT, (u) => { const e = u * u * (3 - 2 * u); P.pos.x = lerp(S[0], K[0], e); P.pos.z = lerp(S[1], K[1], e); P.yoff = Math.sin(PI * Math.min(1, u / 0.8)) * 0.07; }); // a skip in, off the front foot
    P.yoff = 0;
    // the heel lands
    { const hitAt = new T.Vector3(lerp(U.pos.x, P.pos.x, 0.3), 1.0, lerp(U.pos.z, P.pos.z, 0.3));
      SFX.kick(); SFX.boom(); stopMusic(0.25); G.hitstop = 0.2; G.shake = 0.45; G.slow = 1.9; U.flashCol = [0.6, 1, 0.92]; U.flash = 0.18; U.hurtW = 0; U.hurtAmt = 0; U.eyeK = 3; U.unbound = true; U.play(CL.kicked, 0.03);
      G.level.flare = Math.max(G.level.flare, 0.75); shock(new T.Vector3(U.pos.x, 0, U.pos.z), 3.2, 0xffe2a0); FX.dust.emit(U.pos, 18, 2.8, 0x8a93a6, 0.7, { flat: 1, grav: -1 });
      FX.sparks.emit(hitAt, 36, 6, 0xffe890, 0.4, { vx: -nx * 4, vz: -nz * 4, up: 1, boost: 1.8 }); FX.sparks.emit(hitAt, 30, 3, 0x9ff0e0, 1.0, { vx: -nx * 2.5, vz: -nz * 2.5, grav: -1, spread: 0.4, boost: 2 }); } // steel off the plate, and glass off him
    await d.wait(0.45); // (the freeze, and a breath of the slow motion, still in profile: the stage's waits and tweens run in real time)
    // From the floor behind the captain and off his kicking side, his leg still out: the Usurper goes back through the doorway, and the light reaches out and takes him.
    // (Upright, the captain is kept to the edge of the shot, his heel coming in from it, and the shot is the Usurper going.)
    let low; { const look = portrait ? [lerp(U1[0], door.x, 0.5), 1.25, lerp(U1[1], door.z, 0.5)] : [lerp(K[0], door.x, 0.45), 1.15, lerp(K[1], door.z, 0.45)];
      const cs = portrait ? [along(3.0, -1.6, 0.55), along(3.0, 1.6, 0.55), along(3.0, -1.0, 0.55), along(3.0, 1.0, 0.55), along(5.0, -0.9, 2.6), along(5.0, 0.9, 2.6)] : [along(3.4, -2.0, 0.6), along(3.4, 2.0, 0.6), along(3.4, -1.2, 0.6), along(3.4, 1.2, 0.6), along(5.0, -1.0, 2.5), along(5.0, 1.0, 2.5)]; // (l < 0 is his right, the leg he kicks with; well off the line, or his body hides the leg; last, from high up behind)
      low = best(look, ...cs);
      cam.shot(low, look); cam.shot([lerp(low[0], look[0], 0.12), 0.62, lerp(low[2], look[2], 0.12)], look, 2.4); }
    d.until(() => P.ct >= 1.4).then(() => { P.stop(0.9); P.state = 'loco'; P.noLayer = false; P.calm = true; }, () => {}); // and he comes down off it and stands
    const fx0 = U.pos.x, fz0 = U.pos.z, hold = new T.Vector3(), pull = beam(new T.Vector3(door.x * 0.5, 2.6, -28.3), chest(hold)); // the Door's light reaches out for him
    const slowly = (dur, fn) => { const t0 = G.time; return d.until(() => { const u = Math.min(1, (G.time - t0) / dur); fn(u); return u >= 1; }); }; // a tween in game time, so the slow motion slows it
    await slowly(0.7 + Math.hypot(door.x - fx0, door.z - fz0) * 0.07, (u) => {
      U.pos.x = lerp(fx0, door.x, u); U.pos.z = lerp(fz0, door.z, u); U.yoff = 0.45 * U.scale * Math.sin(Math.min(1, u / 0.4) * PI / 2);
      pull.u = clamp((u - 0.1) / 0.3, 0, 1) ** 2; chest(pull.to); G.level.flare = Math.max(G.level.flare, 0.45 + 0.45 * u);
      if (Math.random() < 0.7) FX.sparks.emit(hold.set(U.pos.x + rnd(-0.4, 0.4), U.pos.y + U.yoff + rnd(0.3, 1.8), U.pos.z), 1, 0.5, 0x9ff0e0, 0.8, { grav: 0, vz: -4, spread: 0.2, boost: 2 }); });
    const at = new T.Vector3(door.x, 2.6, -27.6);
    SFX.boom(); G.shake = 0.4; G.level.flare = 1; shock(new T.Vector3(door.x, 0, -26.4), 4.5, 0x9ff0e0);
    FX.sparks.emit(at, 140, 8, 0x9ff0e0, 1.4, { grav: -1, spread: 1.2, boost: 2 });
    // His sword stays out (owner, 4 Dec 2026; docs/story.md, The books): the Door takes only what was his, and the sword never
    // was. He goes into the light with it still raised, so it is left jutting out of the doorway, the hilt in the light and the
    // blade out over the ward. The leaves shut on the blade and it breaks: the hilt goes in with him, and the pieces are thrown
    // out and away up the hall, out into the world, where they will be found.
    U.root.updateMatrixWorld(true); const sw = U.rig.wTip.parent, tipJ = U.rig.wTip; FX.glass.attach(sw); // (the joint the whole sword hangs from, out of his hand and into the world)
    U.gone = true; G.boss = null; U.setVisible(false); U.yoff = 0; pull.end(0.25);
    playMusic('sealed', { loop: false, cross: 0, fade: 1.5 }); // it opens very quietly and builds through the sealing and the cards that follow
    // It is shot from the ward, from the side of the hall the captain isn't on, and it lies across the doorway away from the
    // camera, so it is seen side on (straight out at the camera it was a line lost in the light), the far leaf shutting on it.
    const sideX = P.pos.x > 0 ? -1.9 : 1.9, cam1 = best([0, 2.45, -27.5], [sideX * 0.8, 2.15, -24.9], [-sideX * 0.8, 2.15, -24.9]), sd0 = cam1[0] > 0 ? -1 : 1;
    const sp0 = sw.position.clone(), sq0 = sw.quaternion.clone(), ss0 = sw.scale.clone(), bd = new T.Vector3(sd0 * 0.8, 0.35, 0.5).normalize(), hiltAt = new T.Vector3(-sd0 * 0.25, 2.1, -28.05);
    const hiltQ = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), bd), cross = Math.abs(hiltAt.x + bd.x * (-27.7 - hiltAt.z) / bd.z); // (the hilt in the light; where the blade crosses the Door)
    const bMat = U.rig.bladeMat, bCol0 = bMat.color.clone(), bLit = new T.Color(0.55, 1.5, 1.35); // (and its glass lit from within, against the light behind it)
    let heldT = 0; const held = d.every((dt) => { heldT += dt; const e = Math.min(1, heldT / 0.5), k = e * e * (3 - 2 * e);
      sw.position.lerpVectors(sp0, hiltAt, k); sw.quaternion.slerpQuaternions(sq0, hiltQ, k); sw.scale.copy(ss0).multiplyScalar(1 + 0.3 * k); sw.position.x += Math.sin(heldT * 53) * 0.006 * k; sw.position.y += Math.sin(heldT * 41) * 0.006 * k; bMat.color.lerpColors(bCol0, bLit, k); }); // and it shivers there
    const snap = () => { held(); sw.updateMatrixWorld(true); const tip = tipJ.getWorldPosition(new T.Vector3()), hilt = sw.getWorldPosition(new T.Vector3()), dir = tip.clone().sub(hilt).normalize();
      const b = hilt.clone().addScaledVector(dir, (-27.7 - hilt.z) / Math.max(0.2, dir.z)); FX.glass.remove(sw); // where the blade crosses the Door; the rest is behind the shut leaves
      breakGlass(b, dir, b.distanceTo(tip), { n: 14, nAway: 6, scale: 1.6, kick: new T.Vector3(0, 0.8, 3.0), away: new T.Vector3(0, 0.12, 1) }); FX.sparks.emit(b, 30, 1.2, 0xffffff, 0.25, { grav: 0, boost: 3 }); // (a white flash where it goes)
      FX.sparks.emit(b, 60, 4.5, 0x9ff0e0, 0.7, { vz: 2, boost: 2.2 }); FX.grit.emit(b, 40, 3, 0xc8fff2, 1.0, { vz: 1.5, up: 1 });
      SFX.shatter(); G.hitstop = Math.max(G.hitstop, 0.08); G.shake = Math.max(G.shake, 0.3); G.level.flare = 1; };
    await d.wait(0.4);
    { const look = [sd0 * 0.45, 2.4, -27.5]; cam.shot(cam1, look); cam.shot([cam1[0] * 0.92, 2.1, cam1[2] - 0.3], look, 1.8); } // closer, on the blade in the doorway
    await d.wait(0.35); // and it shuts on him: the leaves slide back together on the blade, and the seal is whole again
    let broke = false; await d.tween(1.0, (u) => { G.level.doorOpen(1 - u * u); const e = G.level.doorU, w = 1.95 * e * e * (3 - 2 * e); if (!broke && w < cross + 0.05) { broke = true; snap(); } });
    G.level.doorOpen(0); if (!broke) snap();
    SFX.boom(); G.shake = 0.3; G.level.flare = 1; FX.sparks.emit(SEAL, 50, 3, 0xbff5ea, 0.7, { boost: 2 });
    await d.wait(0.8); // (the pieces go by, up the hall)
    cam.shot([low[0], 1.35, low[2] - 0.3], [0, 3.1, -27.8], 4); // up a little from the floor, over him, to the shut Door (a fixed spot here could be where he stands)
    // What the seal costs: everything of his goes in with him. It is not run backwards (owner, 30 Nov 2026: it must not read
    // as time rewinding): motes stream into the glass, the blood is drawn off the floor into it and the stains fade where
    // they lie, and the captain's wounds, which were his doing, go too, so he is left clean and unhurt.
    let rt = 0; const hp0 = P.hp, spots = FX.stains.spots(), from = new T.Vector3(); FX.stains.take(1.6); const rev = d.every((dt) => {
      rt += dt; P.hp = lerp(hp0, 100, Math.min(1, rt / 1.6)); P.wet = Math.max(0, P.wet - dt);
      FX.sparks.emit(new T.Vector3(rnd(-2.6, 2.6), rnd(0.2, 4), rnd(-25, -17)), 2, 0.4, 0x9ff0e0, 0.9, { grav: 0, vz: -7, spread: 0.1 });
      if (opts.blood && rt < 1.5 && spots.length) for (let i = 0; i < 3; i++) { const s = spots[(Math.random() * spots.length) | 0]; from.set(s.x + rnd(-0.15, 0.15), 0.08, s.z + rnd(-0.15, 0.15));
        FX.blood.emit(from, 1, 0.15, 0x5e0a0e, 1.0, { grav: -0.8, vz: -6.5, spread: 0.05 }); FX.sparks.emit(from, 1, 0.2, 0x9ff0e0, 1.1, { grav: -0.6, vz: -6.5, spread: 0.05 }); } // off the floor and away into the glass, not back up into the wounds
    });
    await d.wait(1.7); clearBlood();
    FX.sparks.emit(new T.Vector3(last.pos.x, 0.4, last.pos.z), 70, 1.2, 0x9ff0e0, 1.5, { grav: -1.2, vz: -3, spread: 0.7, boost: 1.8 }); last.setVisible(false); // and the one he cut down as the captain came in goes with the rest: motes, into the glass
    await d.wait(0.5); rev(); P.hp = 100; P.wet = 0;
    // (Director's audit, Dec 2026, item 1: the twist used to be explained before it was shown.) He no longer says what the seal
    // takes. One line from behind the glass that explains nothing, and then a hard cut, no wash, to the court above: whole, at the
    // same evening hour, people about their day. Nothing lifts off it and nothing is said: the player is to walk up into it knowing
    // no more than he does. What the seal does is said once, much later, by the voice in the sergeant (the tracks north).
    // Against the quiet, a few bright things come out of the doors and away over the walls: the pieces of his sword, off across
    // the land (owner, 4 Dec 2026). Nobody says so; they are what the end of the tracks north finds.
    { const free = Math.hypot(P.pos.x - 0.3, P.pos.z + 22.2) > 1.6, sd = side(P.pos.x, 0.9); cam.shot(free ? [0.3, 1.5, -22.2] : [hall(P.pos.x + 0.9 * sd), 1.55, P.pos.z + 1.3], [0, 2.9, -27.8], 9); } // (over his shoulder, if he stands where the camera would)
    // (Owner, 5 Dec 2026.) Nothing is said from behind the glass ("...You'll see." alone only confused), and nobody is seen behind
    // it: the shape with the lit eyes is kept for the end of the tracks north, so the monster isn't shown the moment he is shut in.
    // And the hard cut to a clean court is gone, because it showed no magic: as before the audit, the court is first seen as the
    // war left it, the war lifts off it in motes that go in at the doors, the smoke drains from the same evening sky, and under a
    // wash of the glass's light it stands whole. A few bright pieces of his sword come out of the doors and away over the walls.
    await d.wait(2.4); ui.fade(1, 1.4, PALE); await d.wait(1.5);
    G.resetWorld({ site: 'fore', sky: ['ember', 'evening'], player: [FORE.x, FORE.z - 15.6, 0], corin: null }); P.setVisible(false); P.controlEnabled = false; G.cinematic = true; ui.cinematic(true); ui.letterbox(true);
    cam.shot(fx3(2.2, 5.4, 12.2), fx3(-0.4, 4.6, -13)); cam.shot(fx3(1.2, 4.6, 7.4), fx3(-0.2, 4.2, -13), 13); ui.fade(0, 1.6, PALE);
    const mote = new T.Vector3(), lift = d.every((dt) => { for (let i = 0; i < 7; i++) if (Math.random() < dt * 60) FX.sparks.emit(mote.set(FORE.x + rnd(-10, 10), rnd(0.1, 1.4), FORE.z + rnd(-12, 13)), 1, 0.4, 0x9ff0e0, 1.9, { grav: -1.6, vz: -5.5, spread: 0.1, boost: 2.6 }); });
    await d.wait(1.8); shock(new T.Vector3(FORE.x, 0, FORE.z - 11.5), 5, 0x9ff0e0);
    [[-0.9, 0.45, 0.3], [0.85, 0.5, 0.25], [-0.3, 0.55, 0.8], [0.45, 0.4, 0.8], [0.1, 0.7, 0.6]].forEach(([x, y, z], i) => d.wait(0.15 + i * 0.22).then(() =>
      glassPiece(new T.Vector3(FORE.x + rnd(-0.8, 0.8), rnd(2.5, 4), FORE.z - 12.2), new T.Vector3(0, 2, 2), { away: new T.Vector3(x, y, z), hang: 0, size: 0.15, speed: 22, life: 2.6 }), () => {}));
    const sky = d.tween(7, (u) => G.level.setDawn(u * u * (3 - 2 * u)));
    await d.wait(2.9); ui.fade(1, 0.5, PALE); await d.wait(0.55);
    G.level.setAfter(true); lift(); SFX.amb(null, 0, 1.5); ui.fade(0, 1.6, PALE);
    // somebody crossing before the doors, and one of the watch standing easy by them. Extras walk straight lines and don't
    // avoid obstacles, so the clerk's line runs between the cypress tubs (x ±3.5, z -9) and the braziers by the doors
    // (x ±2.9, z -12.3), along the runner's foot (owner, 1 Dec 2026: he used to walk through the tubs); the soldier stands clear of it.
    new Extra(LOOKS.scribe, FORE.x + 6.2, FORE.z - 10.7, -PI / 2).go(FORE.x - 6.6, FORE.z - 10.7, 1.4); new Extra(LOOKS.line, FORE.x - 1.9, FORE.z - 12.1, 0.5);
    await sky; await d.wait(3.2);
    ui.fade(1, 1.8); await d.wait(1.5); stopMusic(3.5); await d.wait(0.5); ui.letterbox(false); P.setVisible(true); // (owner, 8 Dec 2026: the music winds down half a second sooner than at the cut to the halls; the halls' own call then does nothing)
  },
});

// Back up through the halls (owner, Nov 2026: "we walk back out the hallway and everything is
// different"). The seal has taken the Usurper's years with it, so none of it happened: no dead,
// no glass, no blood, no torches, the Door's light gone, and daylight coming down the stair he
// came in by. He says nothing. He walks out; the camera looks once at the column where the knight died.
// Then the doors, and the same court he fought across (owner, Nov 2026): whole, in daylight, the gate
// open, the watch standing easy at it and people about their day. He crosses it and goes out by the gate.
stage('ascent', {
  async run(d) {
    ui.fade(1, 0); G.resetWorld({ site: 'halls', after: true, player: [...hx(0, -52.6), 0], corin: null, quiet: true }); stopMusic(3.5); // (audit item 12: no music on the walk back up; the halls' own air, and then the court's birds. "Beneath the Sealed Glass" ends with the cut from the vault)
    preloadMusic('well'); // the yard's theme, for the road cards
    const P = G.player; G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.calm = true;
    const motes = d.every((dt) => { if (Math.random() < dt * 14) FX.dust.emit(new T.Vector3(P.pos.x + rnd(-3, 3), rnd(0.4, 4.5), P.pos.z + rnd(-2, 12)), 1, 0.12, 0xd8c8a8, 3.2, { grav: 0.05, spread: 0.3 }); }); // dust hanging in the light
    cam.shot(hx3(0.9, 1.5, -49.6), hx3(0, 1.4, -57)); cam.shot(hx3(1.4, 1.7, -48.2), hx3(-0.3, 2.2, -36), 6.5); ui.fade(0, 3); // from the dark stair where the light was, round to the empty halls
    await d.wait(1.6); P.face = 0; await d.wait(4.4);
    G.cinematic = false; ui.cinematic(false); cam.behind(); P.controlEnabled = true;
    // (Audit item 8: no thoughts on the walk back up. The empty rotunda says the first; for the second, his head turns to the
    // column where she sat as he comes by it, and stays on it until he is well past.)
    { const [kx, kz] = hx(-2.95, -25.2); let ly = 0; const seat = d.every((dt) => { const dd = Math.hypot(kx - P.pos.x, kz - P.pos.z), want = dd < 6.5 && P.controlEnabled ? clamp(wrap(Math.atan2(kx - P.pos.x, kz - P.pos.z) - P.face), -1.15, 1.15) : 0; ly += (want - ly) * Math.min(1, dt * 3.5); P.lookY = ly; P.lookP = Math.abs(ly) * 0.22; });
      await d.until(() => P.pos.z > HALLS.z - 1.4); seat(); P.lookY = 0; P.lookP = 0; }
    P.controlEnabled = false; ui.fade(1, 2.2); await d.wait(2.4); motes();
    G.resetWorld({ site: 'fore', after: true, sky: 'evening', player: [...fx(0, -15.4), 0], corin: null, quiet: true });
    SFX.amb('birds', 0.4, 5); // (owner, 2 Dec 2026) birds in the restored court: a recording. (No music under them now: audit item 12)
    G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.calm = true;
    // (Owner, Nov 2026.) He can walk up to them. Nobody looks at him until he does; then they turn to him and go back to
    // their day. Second pass (owner, 17 Nov 2026): not "sir". Nobody knows his badge (the order was born in the taken
    // years), so he is a stranger in odd armour, and they are puzzled by him, casually, the way anyone would be. He asks
    // a few short, stunned things and gets blank looks back. Drafts. His lines are labelled with what he is to them,
    // a stranger (owner, 17 Nov 2026: an empty label read as the last speaker going on); later he is the yard hand.
    const HIM = 'Stranger', lineT = (text) => Math.max(2.4, 1.2 + text.length * 0.05);
    const folk = [], person = (e, lines) => { folk.push({ e, lines, home: e.face }); return e; };
    let left = false; const speak = async (f) => { for (const [who, text] of f.lines) { if (left) return; ui.say(who, text, lineT(text)); const t0 = G.time, len = lineT(text) + 0.5, gone = () => P.dist(f.e) > 4.6; await d.until(() => G.time - t0 > len || gone() || left); if (gone() && !left) { ui.hideDialogue(); quiet = G.time + 0.3; return; } } }; // (owner, 5 Dec 2026: walk away mid-talk and it stops, so the next person can be heard at once) // a clear beat between speakers, so a new line reads as a new card
    for (const sd of [-1, 1]) person(new Extra(LOOKS.line, ...fx(sd * 1.95, 12.7), -sd * PI / 2), sd < 0 // the gate's watch, facing each other across the way out
      ? [['Gate watch', "Hang on. Where'd you come from? I've had this gate since sunrise."], [HIM, 'From below.'], ['Gate watch', "...Huh. Could've sworn nobody went in."]]
      : [['Gate watch', "That's a lot of steel for a day this warm."], [HIM, "Where's the glass army?"], ['Gate watch', "The what? Glass army? ...You feeling all right?"]]);
    const walk = async (e, pts, sp) => { for (;;) for (const [x, z, rest] of pts) { e.go(...fx(x, z), sp); await d.until(() => e.fixed && !e.stopped); await d.wait(rest); } }; // someone going to and fro on an errand
    walk(person(new Extra(LOOKS.line, ...fx(-9.4, 8.6), 2.2), [['Sentry', "Don't know that badge. Whose are you?"], [HIM, 'The knights. We held this court.'], ['Sentry', "Knights? Never heard of them. ...Mind how you go."]]), [[-9.2, -8.5, 3.5], [-9.4, 8.6, 3.5]], 1.3).catch(() => {}); // a sentry pacing the west wall
    walk(person(new Extra(LOOKS.scribe, ...fx(7.4, -10.8), 0), [['Clerk', 'You look a bit lost, friend.'], [HIM, 'The door down there. The glass one.'], ['Clerk', "That old thing? It's been shut as long as anyone remembers. Nobody even knows what it's for."]]), [[7.0, 11.2, 5], [7.4, -10.8, 6]], 1.5).catch(() => {}); // a clerk between the east wing and the gate
    person(new Extra(LOOKS.carter, ...fx(8.2, -5.4), 0.6), [['Carter', "Mind the sacks. ...Rough night? Looks like you slept in all that."]]); // unloading the cart under the east wall
    { const off = { ...LOOKS.line, shield: undefined, weapon: 'none' }; // two of the watch off duty, talking
      person(new Extra(off, ...fx(-7.4, -1.3), 0), [['Soldier', "...and she says the wells are good right out to the dunes this year. Oh. Can we help you?"], [HIM, 'There was a barricade. Right here.'], ['Soldier', "Here? There's never been anything here but carts."]]);
      person(new Extra(off, ...fx(-7.4, -0.1), PI, { scale: 1.03 }), null); }
    let quiet = 0; const chat = d.every(() => { if (!P.controlEnabled) return; for (const f of folk) { const e = f.e, dist = P.dist(e); // (one speaks at a time: the next waits until the one before has finished)
      if (dist < 2.7 && !e.stopped) { e.stopped = true; e.faceTo = null; e.watch = P; }
      if (e.stopped && !f.said && f.lines && G.time > quiet) { f.said = true; quiet = G.time + f.lines.reduce((s, [, t]) => s + lineT(t) + 0.5, 0.4); speak(f).catch(() => {}); }
      if (e.stopped && e.to) { e.resume = e.to; e.to = null; } // whatever errand it was on waits
      if (e.stopped && dist > 3.8) { e.stopped = false; e.watch = null; if (e.resume) e.to = e.resume; else e.faceTo = f.home; e.resume = null; } } });
    cam.shot(fx3(3.4, 1.3, -6.6), fx3(0, 2.4, -13.4)); cam.shot(fx3(4.4, 1.5, -4.4), fx3(0, 2.2, -12.4), 7); ui.fade(0, 3); // on the doors: he comes out of the dark into the sun
    await d.wait(1.4); await stroll(d, ...fx(0, -10.6), 1.4, 7); await d.wait(1.2);
    G.cinematic = false; ui.cinematic(false); cam.behind(); P.controlEnabled = true;
    // (Owner, 30 Nov 2026.) The lock button with nobody to lock on to brings the camera round behind him (cam.recenter): said
    // once, here, in the restored court after the Usurper, where nothing is going to hurt him and he can try it and look about.
    // (It was first put in the forecourt's opening by mistake.) A beat after control, so the shot settles first; it goes when
    // he tries it, after twelve seconds, or as he leaves by the gate.
    camTip(d, () => left); // (owner, 5 Dec 2026: back here, where it was: he can look about with nothing to hurt him)
    await d.until(() => P.pos.z > FORE.z + 16.2); // out under the gate, onto the road
    left = true; chat(); ui.hideDialogue(); P.controlEnabled = false; ui.fade(1, 2.2); SFX.amb(null, 0, 2.4); await d.wait(2.4);
  },
});

// The years between, as cards, down to the day the waystation is raided.
// (Owner, 5 Dec 2026: the three small scenes the director's audit put here (a well, a trader's table, a bucket carried to the
// stable) were more confusing than the cards and gave the player an errand with no point. The cards are back as they were.)
stage('road', {
  async run(d) {
    G.cinematic = true; ui.cinematic(true); ui.fade(1, 0); G.player.controlEnabled = false;
    playMusic('well', { cross: 3, fade: 3 }); // (owner, Nov 2026) the yard's theme comes in with the road cards and runs on into the waystation
    // (Owner, Nov 2026: tell it better.) Two pages: what he found, then the years. Things that happened, not a summary of
    // them: the armour he sells explains the yard hand's clothes, and the caravans that stop coming are the war beginning. (Owner, Nov 2026) He comes to doubt it ever happened, and his hands forget the sword: what the waystation's lessons bring back. Drafts.
    await d.chronicle('The road', [
      'At the first well he asked for news of the war. They laughed, and asked him which war.',
      'He asked again in the next town, and the next. Then he stopped asking.',
      'There is no place for a soldier of a war that never happened. He sold the armour a piece at a time, and the sword last.',
    ], TAP);
    await d.chronicle('The years', [
      "He mended walls. He dug wells. He loaded other men's carts, and moved on before anyone thought to ask his name.",
      'The realm had its peace, and never knew what it had been spared.',
      'In time even he began to doubt it. Nobody else remembered the war; perhaps there had been nothing to remember. The Door came to him only in dreams, and less often.',
      'His hands forgot the weight of a sword. He let them.',
      'Then, out past the last wells, the caravans began to come in late. Some did not come in at all.',
      '<em>A waystation on the caravan road.</em>',
    ], TAP);
    ui.chronClose();
  },
});

// The waystation's people and the kick (owner, 5 Dec 2026). KEEPER: the man who keeps the stable. BOUND: on his knees, wrists
// roped together before him. TIE: the raider bent to a kneeling man's wrists. HOLD: the yard hand's hands taken and held out.
// RKICK: up off his knee into a front kick, the heel driven into the chest of the man tying him (the Door's chamber and
// extension, PZ.kc / PZ.ks, risen into from a crouch instead of skipped into: an echo of that kick, not the kick itself).
const KEEPER = LOOKS.keeper;
const ROPE = new T.MeshToonMaterial({ color: 0x8a7550 });
const BOUND = pose({ spine: [0.2], chest: [0.06], neck: [0.34], shL: [-0.5, 0, -0.3], elL: [-1.25], haL: [0], shR: [-0.5, 0, 0.3], elR: [-1.25], haR: [0] }, PZ.kneel);
const HOLD = pose({ spine: [0.08], neck: [0.12], shL: [-0.7, 0, -0.32], elL: [-0.95], haL: [0], shR: [-0.7, 0, 0.32], elR: [-0.95], haR: [0] }, PZ.kneelBy);
const TIE = pose({ pos: [0, -0.14, 0.16], spine: [0.72], chest: [0.24], neck: [0.2], shL: [-1.2, 0, -0.22], elL: [-0.45], shR: [-1.2, 0, 0.22], elR: [-0.45], thL: [-0.4], knL: [0.6], anL: [-0.2], thR: [-0.2], knR: [0.45], anR: [-0.25] });
// KNELT: on his knees, hands on his thighs, not yet tied. TYING: the raider really ties a man's wrists: bends, winds the rope
// hand over hand, and pulls the knot tight (owner, 6 Dec 2026: he only held his hands there, and the kneelers had theirs out already).
const KNELT = pose({ spine: [0.24], chest: [0.08], neck: [0.42], shL: [-0.22, 0, -0.1], elL: [-0.75], haL: [0], shR: [-0.22, 0, 0.1], elR: [-0.75], haR: [0] }, PZ.kneel);
const WRISTS = pose({ shL: [-0.95, 0, -0.26], elL: [-0.5], shR: [-0.95, 0, 0.26], elR: [-0.5], spine: [0.3], chest: [0.12] }, BOUND); // the kneeler's hands pulled out to the man tying them
const TIE_A = pose({ shL: [-1.2, 0, -0.18], elL: [-0.3], haL: [0.45], shR: [-1.05, 0, 0.3], elR: [-0.75], haR: [-0.4] }, TIE), TIE_B = pose({ shL: [-1.05, 0, -0.3], elL: [-0.75], haL: [-0.4], shR: [-1.2, 0, 0.18], elR: [-0.3], haR: [0.45] }, TIE);
const TIE_Y = pose({ spine: [0.42], shL: [-0.75, 0, -0.5], elL: [-1.25], shR: [-0.75, 0, 0.5], elR: [-1.25] }, TIE);
const TYING = C(2.4, [0.3, TIE], [0.58, TIE_A], [0.84, TIE_B], [1.1, TIE_A], [1.36, TIE_B], [1.6, TIE], [1.8, TIE_Y, 'o'], [2.4, TIE_Y]);
// Out of breath: a heave of the chest and shoulders laid over whatever pose an enemy is in (a beaten man on his knees).
const panting = function (c) { const o = this._pant || (this._pant = new Float32Array(c.length)); o.set(c); const b = Math.sin(G.time * 7.2), j = (n, a, v) => { o[JI[n] * 3 + a] += v; };
  j('chest', 0, -0.1 * b); j('spine', 0, 0.07 + 0.04 * b); j('neck', 0, 0.06 * b); j('shL', 2, 0.07 * b); j('shR', 2, -0.07 * b); j('shL', 0, 0.04 * b); j('shR', 0, 0.04 * b); o[c.length - 2] += 0.012 * b; return o; };
const RKICK_AT = 0.3, RKICK = C(1.25, [0.13, PZ.d1, 'o'], [0.23, PZ.kc, 'o'], [RKICK_AT, PZ.ks, 'o'], [0.75, PZ.ks2], [1.25, PZ.kf]);

// Prologue 4: the waystation. Years on, he is a yard hand. One raider comes in quietly behind the gate's
// one guard and cuts him down, and the rest come in off the road at once. They rope the yard's people to take with them, and
// mean to kill the yard hand until one of them looks him over and says they can use him (owner, 5 Dec 2026: they were collecting him;
// later the story shows for what). As he is being tied he kicks the man down and takes up the dead man's sword and shield. The first open fight of the game, in three waves, as the light goes:
// raiders, then quicker ones (the roll is taught), then the one who leads them (the heavy blow).
// A guard officer comes up the road behind them, in at the end, to see what he did.
// He wears a head-wrap (LOOKS.labourer / drifter): nobody here knows his face either.
stage('waystation', {
  checkpoint: true,
  async run(d) {
    ui.fade(1, 0); G.resetWorld({ site: 'way', look: 'labourer', player: [...wy(-2.4, -9.6), 0.75], corin: null });
    const P = G.player, L = G.level, R = []; G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.calm = true; G.freezeAI = true; G.maxAtk = 1; preloadMusic('granite');
    const guard = new Extra(LOOKS.wayguard, ...wy(1.7, 9.4), PI), drover = new Extra(LOOKS.drover, ...wy(6.3, 2.4), 1.2);
    guard.play(C(0.1, [0, pose({ neck: [0.05, 0.15, 0], chest: [0.06], spine: [0.08] }, guard.cur)]), 0.01); guard.work = { kind: 'doze', t0: G.time }; // the one man on the gate: his back to the road, dozing on his feet (his head sinks, and jerks up)
    const loot = [[6.2, 4.3, 1.45], [5.6, -1.2, 1.8], [-6.6, 9.3, -0.9]]; // at the stall, the cart and the carter's load // where the first three stand over the goods, and which way they face
    // The yard's other two (owner, 5 Dec 2026): a carter at the well and the stable's keeper. When the raiders come they are
    // roped and put on their knees by the west gate tower (LINE), to be led out to the beasts on the road; the yard hand was
    // to kneel beside them (ME_AT). SW: where the dead guard's sword lies, by his hand.
    const DUCK = [7.3, 1.1], SPY = [10.0, -1.2], ROUND = [[8.2, 1.45], [10.1, 0.9]]; // the drover: where he goes down when the raiders come in (behind the sacks off the cart), the way round (over the low ends of the cart's shafts: the cart, its shafts and the stall are one ring of obstacles, so he goes unbound), and where he watches from, the cart between him and them
    let camYaw = -PI / 2; const LINE = [[-3.7, 9.2], [-4.9, 9.1]], ME_AT = [-2.5, 9.2] /* (owner, 5 Dec 2026: at 10.1 their knees and feet went into the tower's footing, which comes out to 10.8) */, SW = wy(0.9, 8.4); let dropped = null;
    const caught = [new Extra(LOOKS.carter, ...wy(-4.7, 4.6), -PI / 2), new Extra(KEEPER, ...wy(-6.0, -2.4), -PI / 2)];
    // knelt: put on his knees at the line, hands on his thighs, not yet tied. bind: his wrists roped before him. tie: a raider
    // bends to him and does it, in view: the hands are pulled out, the rope wound on and the knot yanked tight.
    const knelt = (c, at) => { if (c.knelt) return; c.knelt = true; c.unbound = true; /* (inside the obstacle laid for him: bound, he was pushed out of it, most of a metre north into the tower's footing, and the man tying him then stood where he should have knelt) */ if (at) c.place(...wy(...at), PI); c.to = null; c.face = PI; c.watch = null;
      c.play(at ? C(0.1, [0, KNELT]) : C(1.0, [0.4, PZ.d1], [1.0, KNELT]), at ? 0.01 : 0.3); OBSTACLES.push({ x: c.pos.x, z: c.pos.z, r: 0.5 }); };
    const bind = (c, dur = 0.01) => { if (c.bound) return; c.bound = true;
      const r = new T.Mesh(new T.TorusGeometry(0.07, 0.016, 5, 12), ROPE); r.position.set(0.04, -0.04, 0.02); r.rotation.y = PI / 2; c.rig.J.haL.add(r); c.rope = r;
      c.play(C(0.1, [0, BOUND]), dur); };
    const roped = (c, at) => { knelt(c, at); bind(c); };
    const tie = async (r, c) => { if (c.bound || r.dead) return; const blade = r.rig.wTip.parent; r.vel.set(0, 0, 0); r.face = r.angleTo(c); r.unbound = true; /* (he walks up to a mark well clear of the kneeler's obstacle, and takes the last step in free of it: with his mark on its edge he was squeezed through the line and stuck behind it) */ blade.visible = false; r.play(TYING, 0.3); // (his blade is put away while both hands work: a cheat)
      { const x0 = r.pos.x, z0 = r.pos.z, l = Math.hypot(x0 - c.pos.x, z0 - c.pos.z) || 1, x1 = c.pos.x + ((x0 - c.pos.x) / l) * 1.02, z1 = c.pos.z + ((z0 - c.pos.z) / l) * 1.02; /* (no nearer: the kneeler is an obstacle half a metre round, and at 0.74 he stood in it and could not walk away) */ d.tween(0.3, (u) => { r.pos.x = lerp(x0, x1, u); r.pos.z = lerp(z0, z1, u); }).catch(() => {}); } // a last half step in, so his hands are at the wrists
      try { await d.wait(0.3); bind(c, 0.45); c.play(C(0.1, [0, WRISTS]), 0.45); c.rope.visible = false; await d.wait(0.5); c.rope.visible = true; await d.wait(1.0); c.play(C(0.1, [0, BOUND]), 0.5); // the hands are pulled out to him; the rope goes on; and the knot is yanked tight
        await d.tween(0.3, (u) => { c.lookP = 0.22 * Math.sin(u * PI); }); await d.wait(0.35); } finally { c.lookP = 0; blade.visible = true; if (!r.dead && r.clip === TYING) r.stop(0.4); const x0 = r.pos.x, z0 = r.pos.z, l = Math.hypot(x0 - c.pos.x, z0 - c.pos.z) || 1, k = Math.max(0, 1.45 - l) / l; d.tween(0.4, (u) => { r.pos.x = x0 + (x0 - c.pos.x) * k * u; r.pos.z = z0 + (z0 - c.pos.z) * k * u; }).then(() => { r.unbound = false; }, () => { r.unbound = false; }); await d.wait(0.4).catch(() => {}); } }; // and a step back out before he walks on
    if (!G.seenWay) {
      G.seenWay = true; ui.letterbox(true); // (a turning point: the bars, as in the opening)
      // The end of a working day, and everyone at it: the carter winds up a bucket at the well, the keeper carries hay from the
      // bales to the trough, the drover sets his stall straight (owner, 6 Dec 2026: they stood about like statues).
      { const [c0, k0] = caught; c0.place(...wy(-4.25, 5.35), -PI / 2); chores(d, c0, [['do', 'crank', 3.6], ['do', null, 1.1], ['do', 'crank', 2.8], ['do', 'reach', 1.8]]).catch(() => {});
        const hay = new T.Mesh(new T.BoxGeometry(0.5, 0.28, 0.34), km(0xc2a55e)); hay.position.set(0, -0.06, 0.4); hay.visible = false; k0.rig.J.chest.add(hay); k0.held = hay;
        k0.place(...wy(-7.2, -6.0), -PI / 2);
        chores(d, k0, [['do', 'lift', 1.4], () => { hay.visible = true; }, ['go', ...wy(-6.5, -4.4), 1.2, null, 'carry'], ['go', ...wy(-7.35, -2.5), 1.2, -PI / 2, 'carry'], ['do', 'toss', 0.4], () => { hay.visible = false; }, ['do', 'toss', 0.6], ['do', null, 0.5],
          ['go', ...wy(-6.5, -4.4), 1.4], ['go', ...wy(-7.2, -6.0), 1.4, -PI / 2]]).catch(() => {});
        drover.unbound = true; drover.place(...wy(8.8, 3.3), PI / 2); /* (up against his trestle: the stall's obstacles held him a metre and a half off it, among the bowls) */ chores(d, drover, [['do', 'reach', 3.4], ['go', ...wy(8.8, 4.4), 1.0, PI / 2], ['do', 'reach', 3.4], ['go', ...wy(8.8, 3.3), 1.0, PI / 2]]).catch(() => {}); }
      // The end of a working day. He crosses the yard, and nobody looks at him.
      cam.shot(wy3(-6.4, 2.3, -10.4), wy3(0.6, 1.5, -2)); cam.shot(wy3(-5.6, 2.0, -8.8), wy3(1.2, 1.5, 0), 7); ui.fade(0, 2.4); playMusic('well', { cross: 2, fade: 2.5 }); // the yard's own quiet theme // from beside the house door, past the awning post, up the yard to the gate
      stroll(d, ...wy(2.4, -2.2), 1.25, 9).catch(() => {});
      await d.wait(4.6);
      // (Owner, Nov 2026: it used to be a horn and a guard standing ready.) A raider comes in under the arch behind the
      // guard, alone and quietly. The yard hand sees him; the guard does not.
      R.push(G.spawn('raider', ...wy(1.4, 16.5))); const creep = march(d, R[0], ...wy(1.75, 10.8), 1.7); creep.catch(() => {});
      cam.shot(wy3(-2.8, 1.5, 4.2), wy3(1.5, 1.4, 10.6)); cam.shot(wy3(-2.3, 1.45, 5.6), wy3(1.6, 1.35, 10.8), 5);
      await d.wait(1.9);
      // On him: he stops in his stride, and his head comes round to the gate.
      P.walk = null;
      { const x = P.pos.x, z = P.pos.z; cam.shot([x - 0.5, 1.5, z + 2.3], [x, 1.5, z]); cam.shot([x - 0.4, 1.52, z + 1.9], [x, 1.52, z], 2); }
      turnTo(d, P, P.angleTo(guard), 0.35).catch(() => {}); await d.wait(1.1);
      // The blow, from behind. Nothing announces it.
      cam.shot(wy3(-0.9, 1.3, 7.2), wy3(1.7, 1.3, 10.4)); cam.shot(wy3(-0.7, 1.25, 7.6), wy3(1.7, 1.2, 10.2), 3);
      await creep;
      const m = R[0].type.moves[0]; R[0].face = R[0].angleTo(guard); R[0].play(m.clip, 0.12);
      await d.wait(m.wind); SFX.swing(0.8); await d.wait(0.1);
      { const dir = new T.Vector3(guard.pos.x - R[0].pos.x, 0, guard.pos.z - R[0].pos.z).normalize(); SFX.big(); SFX.die(); guard.flash = 1; // (owner, 5 Dec 2026: the yard's theme plays on through the killing; it goes out as he is put on his knees, and the fighting's comes in on the kick)
        blood(new T.Vector3(guard.pos.x, 1.15, guard.pos.z), dir, 2, true, R[0]); guard.lie(CL.death); guard.vel.copy(dir).multiplyScalar(2.5); }
      // He starts back from it: his hands come up and his weight goes onto his heels. (His face is wrapped: the body has to say it.)
      { const x = P.pos.x, z = P.pos.z, a = P.face + 0.5; cam.shot([x + Math.sin(a) * 2.1, 1.45, z + Math.cos(a) * 2.1], [x, 1.42, z]); cam.shot([x + Math.sin(a) * 2.6, 1.5, z + Math.cos(a) * 2.6], [x, 1.42, z], 1.8);
        const idle = new Float32Array(P.cur), start = pose({ spine: [-0.22, 0, 0], chest: [-0.14, 0, 0], neck: [0.14, 0, 0], shL: [-0.8, 0, 0.5], elL: [-1.5, 0, -0.3], shR: [-0.65, 0, -0.5], elR: [-1.4, 0, 0], pos: [0, -0.05, -0.1] }, idle);
        P.state = 'cine'; P.play(C(1.4, [0.12, start, 'o'], [0.6, start], [1.4, pose({ spine: [-0.08, 0, 0], chest: [-0.05, 0, 0], shL: [-0.3, 0, 0.3], elL: [-0.9, 0, 0], shR: [-0.25, 0, -0.3], elR: [-0.8, 0, 0] }, idle)]), 0.06); P.vel.set(-Math.sin(P.face) * 2.4, 0, -Math.cos(P.face) * 2.4); }
      await d.wait(1.4);
      // Then the rest of them come running in off the road.
      // (Owner, 5 Dec 2026: they come for people as well as goods. The clans pay the Witches in strangers (docs/story.md, "Why
      // the clans raid"), and this is the first time the game shows it. Nothing says so: the carter and the keeper are roped and
      // put on their knees by the gate tower, and the yard hand is spared to be the third. He will not be tied.)
      // The yard's own theme plays on through the killing and his walk to the line, and drains away as he kneels; then only the wind, until the kick.
      for (const [x, z] of [[-1.4, 19], [0.5, 21.5]]) R.push(G.spawn('raider', ...wy(x, z)));
      cam.shot(wy3(-3.2, 1.5, 3.6), wy3(0.9, 1.5, 10.5)); cam.shot(wy3(-2.6, 1.4, 5), wy3(1.2, 1.3, 10.5), 3.5);
unchore(drover);       drover.sneak = 1; drover.go(...wy(...DUCK), 2.3, -1.85); // bent double, down by the cart's shafts: nobody has looked his way yet (owner, 5 Dec 2026: he is seen hiding, not found standing)
      // the second one in goes for the carter and the keeper, and drives them to the gate tower ahead of him
      for (const [i, c] of caught.entries()) { c.watch = null; unchore(c); d.wait(0.5 + i * 0.6).then(() => c.go(...wy(...LINE[i]), 2.7, PI), () => {}); { const t0 = G.time; d.until(() => (c.fixed && G.time - t0 > 1.5 && Math.hypot(c.pos.x - wy(...LINE[i])[0], c.pos.z - wy(...LINE[i])[1]) < 0.7) || G.time - t0 > 9).then(() => knelt(c, Math.hypot(c.pos.x - wy(...LINE[i])[0], c.pos.z - wy(...LINE[i])[1]) > 0.7 ? LINE[i] : null), () => {}); } }
      march(d, R[2], ...wy(-1.6, 9.0), 5).then(() => march(d, R[2], ...wy(-6.1, 8.2), 2.4)).then(() => { R[2].stop(0.3); R[2].face = Math.atan2(1.6, 1.6); const t0 = G.time; return d.until(() => caught[1].knelt || G.time - t0 > 8); })
        .then(() => march(d, R[2], ...wy(LINE[1][0], LINE[1][1] - 1.45), 2.0)).then(() => tie(R[2], caught[1])) // he ties the keeper's wrists there and then; the carter's are tied later, in view, as the yard hand watches
        .then(() => march(d, R[2], ...wy(-6.1, 8.2), 1.8)).then(() => { R[2].stop(0.3); R[2].face = Math.atan2(1.6, 1.6); }).catch(() => {}); // (then he stands off to their side, clear of the shot of the line)
      // (Owner, Nov 2026: it went straight from the kill to "leave that one"; then, that the walk up took too long.) The one who
      // killed the guard does not look round: he is already walking at the yard hand, at a stride, while the others
      // run in behind him, so he is nearly there when the camera comes back. The yard hand does not back away.
      const k = R[0], dx = k.pos.x - P.pos.x, dz = k.pos.z - P.pos.z, l = Math.hypot(dx, dz) || 1, kx = P.pos.x + (dx / l) * 2.1, kz = P.pos.z + (dz / l) * 2.1, a = Math.atan2(dx, dz);
      { k.stop(0.3); /* out of the cut he killed the guard with: he was held in its last pose and slid across the yard */ const near = march(d, k, kx, kz, 3.1); near.catch(() => {});
        march(d, R[1], ...wy(-1.6, 9.8), 5).then(() => march(d, R[1], kx + (dx / l) * 1.6 - (dz / l) * 1.3, kz + (dz / l) * 1.6 + (dx / l) * 1.3, 5), () => {}).then(() => { R[1].stop(0.3); R[1].face = R[1].angleTo(P); }, () => {}); // the second, a step behind him and to one side
        await d.wait(1.7); P.stop(0.5); P.state = 'loco';
        turnTo(d, P, a, 0.4).catch(() => {});
        cam.shot([P.pos.x - Math.sin(a) * 1.6 + Math.cos(a) * 0.7, 1.6, P.pos.z - Math.cos(a) * 1.6 - Math.sin(a) * 0.7], [kx, 1.4, kz]); cam.shot([P.pos.x - Math.sin(a) * 1.2 + Math.cos(a) * 0.6, 1.6, P.pos.z - Math.cos(a) * 1.2 - Math.sin(a) * 0.6], [kx, 1.45, kz], 3); // over his shoulder for the last few strides
        await near; k.stop(0.3); k.face = k.angleTo(P); await d.wait(0.3); }
      // He means to finish it: the blade goes up over his head, and he holds it there.
      const mx = (kx + P.pos.x) / 2, mz = (kz + P.pos.z) / 2, two = () => { cam.shot([mx + Math.cos(a) * 3.4, 1.6, mz - Math.sin(a) * 3.4], [mx, 1.45, mz]); cam.shot([mx + Math.cos(a) * 3.0, 1.6, mz - Math.sin(a) * 3.0], [mx, 1.45, mz], 6); };
      two(); k.play(CL.raise, 0.35); await d.wait(1.0);
      // The second stops him, and comes round the yard hand, looking him over as a man looks over a beast at market.
      // (Owner, 6 Dec 2026: the raiders' three lines go by on a timer, not a tap: smoother.)
      const line = async (who, text, f) => { if (f) f(); const dur = 1.5 + text.length * 0.05; ui.say(who, text, dur); await d.wait(dur + 0.3); };
      await line('Second raider', 'Leave him.', () => closeOn(R[1], P, { inside: inYard }));
      { const s = Math.sign((R[1].pos.x - P.pos.x) * Math.cos(a) - (R[1].pos.z - P.pos.z) * Math.sin(a)) || 1, ra = a + s * 1.55; // round to his side, away from the raised blade
        march(d, R[1], P.pos.x + Math.sin(ra) * 1.25, P.pos.z + Math.cos(ra) * 1.25, 1.3).then(() => { R[1].stop(0.3); R[1].face = R[1].angleTo(P); }, () => {});
        const ca = a + s * 0.75; cam.shot([P.pos.x + Math.sin(ca) * 2.5, 1.55, P.pos.z + Math.cos(ca) * 2.5], [P.pos.x, 1.45, P.pos.z]); cam.shot([P.pos.x + Math.sin(ca) * 2.2, 1.55, P.pos.z + Math.cos(ca) * 2.2], [P.pos.x, 1.47, P.pos.z], 4);
        const eye = d.every(() => { R[1].face = R[1].angleTo(P); }); await d.wait(1.3);
        // (Owner, 5 Dec 2026: show the drover hiding and spying, and the scene as he sees it.) Over his back, crouched by the
        // cart's shafts: the three of them a few strides off, the blade still up, the second walking round the yard hand.
        // Every eye is on the yard hand, and he takes his chance.
        { drover.to = null; drover.place(...wy(...DUCK), drover.angleTo(P)); drover.sneak = 1; await d.wait(0.05);
          const b = drover.angleTo(P), bx = Math.sin(b), bz = Math.cos(b), dx0 = drover.pos.x, dz0 = drover.pos.z;
          cam.shot([dx0 - bx * 0.85 + bz * 0.42, 1.22, dz0 - bz * 0.85 - bx * 0.42], [P.pos.x, 1.25, P.pos.z], 0, { lens: 0.8, hand: 0.015 });
          cam.shot([dx0 - bx * 0.75 + bz * 0.38, 1.2, dz0 - bz * 0.75 - bx * 0.38], [P.pos.x, 1.25, P.pos.z], 2.4); await d.wait(2.1); eye();
          // He goes, bent double, round the far side of the cart: from the stall's corner, the yard behind him.
          const [hx, hz] = wy(...SPY); drover.unbound = true; const t0 = G.time;
          cam.pan(wy3(10.4, 1.05, -3.6), [dx0, 0.75, dz0], [hx, 0.8, hz], 3.4, { lens: 0.85 });
          for (const w of [...ROUND.map((q) => wy(...q)), [hx, hz]]) { const last = w[0] === hx; drover.go(w[0], w[1], 1.6, last ? Math.atan2(P.pos.x - hx, P.pos.z - hz) : null);
            await d.until(() => (last ? drover.fixed : Math.hypot(drover.pos.x - w[0], drover.pos.z - w[1]) < 0.4) || G.time - t0 > 7); }
          if (G.time - t0 > 7) drover.place(hx, hz, Math.atan2(P.pos.x - hx, P.pos.z - hz)); drover.to = null; drover.unbound = false; await d.wait(0.35);
          // and comes up just far enough to see over the load. What he hears is what he tells the lieutenant at the end.
          d.tween(0.5, (u) => { drover.sneak = 1 - 0.55 * u; }).catch(() => {});
      // (Owner, 6 Dec 2026: "He'll do" wasn't plain enough; they are taking him. And the music goes out here again, slowly,
      // so the wind is heard under the walk to the line: bringing it in only at the line was tried and undone.)
      await line('Second raider', "...We can use him.", () => { const c = drover.angleTo(P), cx = Math.sin(c), cz = Math.cos(c); cam.shot([hx - cx * 0.8 + cz * 0.35, 1.72, hz - cz * 0.8 - cx * 0.35], [P.pos.x, 1.3, P.pos.z], 0, { lens: 0.75, hand: 0.012 }); stopMusic(7); SFX.amb('wind', 0.6, 6); });
          // Side on, low, off the cart's tail: he sinks back down out of sight and keeps still.
          cam.shot([hx - 0.25, 0.98, hz - 2.0], [hx - 0.3, 1.0, hz]); cam.shot([hx - 0.25, 0.95, hz - 1.8], [hx - 0.3, 0.95, hz], 2.2);
          await d.tween(0.6, (u) => { drover.sneak = 0.45 + 0.55 * u; drover.lookP = 0.15 * u; }); await d.wait(1.5); drover.setVisible(false); } }
      two(); k.stop(0.6); // the blade comes down
      await line('Second raider', 'Rope him with the others.');
      march(d, R[1], ...wy(loot[0][0], loot[0][1]), 3.2).then(() => { R[1].face = loot[0][2]; }, () => {}); // and goes to the stall: the goods are going too
      // He is walked up the yard to the gate tower, where the other two kneel with their hands tied. From inside the gate,
      // the line in the foreground and the yard hand coming up the yard at them, the one with the rope behind him.
      { const [ex, ez] = wy(...ME_AT); cam.shot(wy3(-3.0, 1.4, 4.3), wy3(-3.4, 0.9, 9.3)); cam.shot(wy3(-3.05, 1.35, 4.7), wy3(-3.3, 0.9, 9.3), 6); // the two on their knees against the gate tower, facing us; he is brought up the yard into the frame and put on his knees beside them
        const herd = d.every(() => { if (P.walk && !k.dead) { const l2 = Math.hypot(P.pos.x - k.pos.x, P.pos.z - k.pos.z), sp = clamp(1.9 + (l2 - 1.7) * 2.2, 0, 2.6); k.face = k.angleTo(P); k.vel.set(((P.pos.x - k.pos.x) / l2) * sp, 0, ((P.pos.z - k.pos.z) / l2) * sp); } }); // (a steady pace at his heels: it used to stop dead inside 1.5 m and lunge again past it, so his stride, and the sword in his hand, throbbed)
        await stroll(d, ex, ez, 1.9, 8); herd(); if (Math.hypot(P.pos.x - ex, P.pos.z - ez) > 0.5) P.place(ex, ez, P.face);
        await turnTo(d, P, PI, 0.5); P.state = 'cine'; P.play(CL.kneel, 0.3); await d.wait(0.9);
        // the rope: a coil in the raider's off hand
        const coil = new T.Mesh(new T.TorusGeometry(0.11, 0.022, 5, 14), ROPE); coil.position.set(0, -0.08, 0.02); k.rig.J.haL.add(coil);
        // He comes round in front of him and bends to his wrists. Side on, low: the kneeling man, the one bending over him.
        const fx2 = P.pos.x, fz2 = P.pos.z - 1.05; const into = march(d, k, fx2 + 0.5, fz2 - 0.3, 2.2); into.catch(() => {});
        cam.shot([P.pos.x + 2.6, 0.95, P.pos.z - 0.45], [P.pos.x, 0.85, P.pos.z - 0.5]); cam.shot([P.pos.x + 2.3, 0.92, P.pos.z - 0.5], [P.pos.x, 0.85, P.pos.z - 0.5], 3);
        await into; await march(d, k, fx2, fz2, 1.2); k.face = 0; k.vel.set(0, 0, 0); k.stop(0.4); // stands over him with the rope, and waits
        // (Owner, 5 Dec 2026: a few seconds here, the wind, and him on his knees taking it in until he decides.) The man in
        // front of him stands over him with the rope and waits for his hands. He doesn't give them. He looks at the rope; along the line
        // at the other two, where the third raider is pulling the carter's knot tight; across at the dead man's sword. The man
        // says "Hands." His hands come forward, slowly. A breath of stillness; his eyes come up to the man's face. Then the kick.
        // No music: only the wind. Shots: off his right front at his eye height, the man standing to one side of the frame (WHO; while the man is bent to his wrists, his back and arms cover him from in front and side on, so the man waits upright until the hands come); over each shoulder for
        // what he sees.
        { const px = P.pos.x, pz = P.pos.z, r2 = R[2], WHO = (k2) => { cam.shot([px + 2.35, 1.05, pz - 1.45], [px - 0.1, 1.0, pz - 0.35]); cam.shot([px + 2.1, 1.05, pz - 1.3], [px - 0.1, 1.0, pz - 0.35], k2); };
          if (!r2.dead) march(d, r2, ...wy(LINE[0][0], LINE[0][1] - 1.45), 2.0).then(() => tie(r2, caught[0])).then(() => march(d, r2, ...wy(loot[1][0], loot[1][1]), 2.6)).then(() => { r2.stop(0.3); r2.face = loot[1][2]; }).catch(() => {}); // the carter's wrists, in the shot along the line; then he goes back to the goods at the cart, out of the way of what follows
          P.play(C(0.8, [0.8, PZ.kneelBy]), 0.7); // up off his heels, back straight: not beaten, taking it in
          WHO(4); P.lookP = 0.22; await d.wait(1.1); // down at the rope in the man's hands
          P.lookY = 1.15; P.lookP = 0.06; await d.wait(0.55); // along the line
          cam.shot([px + 0.55, 1.45, pz + 1.5], [px - 1.9, 0.75, pz - 0.2]); cam.shot([px + 0.5, 1.42, pz + 1.35], [px - 1.9, 0.75, pz - 0.2], 1.8); await d.wait(1.6);
          WHO(3); P.lookY = -1.15; P.lookP = 0.12; await d.wait(0.8); // and the other way, past the man, to the gate
          cam.shot([px + 0.22, 1.2, pz + 0.6], [SW[0], 0.15, SW[1]], 0, { lens: 0.55 }); cam.shot([px + 0.22, 1.18, pz + 0.5], [SW[0], 0.12, SW[1]], 1.6); await d.wait(1.4); // the sword, by the dead man's hand
          P.lookY = 0; P.lookP = 0.18; cam.shot([px + 0.55, 1.15, pz + 0.75], [k.pos.x, 1.0, k.pos.z]); await d.wait(0.35);
          ui.say('Raider', 'Hands.', 2.0); await d.wait(1.2);
          WHO(3); P.play(C(0.1, [0, HOLD]), 1.3); await d.wait(1.5); // they come forward, slowly
          await d.wait(0.4); P.lookP = -0.14; await d.wait(0.75); // and he looks up at him
          P.lookP = 0; P.lookY = 0; ui.hideDialogue();
          cam.shot([px + 2.6, 0.95, pz - 0.45], [px, 0.85, pz - 0.5]); cam.shot([px + 2.4, 0.93, pz - 0.48], [px, 0.85, pz - 0.5], 2); // cut to side on: the man bends to the wrists with the rope, and the kick takes him bent over
          k.play(C(0.1, [0, TIE]), 0.55); await d.wait(0.6); }
        // ---- The kick. Up off his knee and straight into the man's chest, the heel driven through him. The music comes in on it.
        P.noLayer = true; P.play(RKICK, 0.05); SFX.tele(); await d.wait(RKICK_AT);
        const hitAt = new T.Vector3(lerp(k.pos.x, P.pos.x, 0.35), 1.0, lerp(k.pos.z, P.pos.z, 0.35));
        SFX.kick(); playMusic('granite', { cross: 0.1, fade: 0.25 }); SFX.amb(null, 0, 4); G.hitstop = 0.14; G.shake = 0.35; G.slow = 1.2;
        k.flash = 0.6; k.play(CL.kicked, 0.03); k.set('air'); k.yv = 3.4; k.yoff = 0.02; k.vel.set(0, 0, -7.2);
        coil.removeFromParent(); coil.position.set(k.pos.x + 0.3, 0.03, k.pos.z + 0.2); coil.rotation.x = PI / 2; G.scene.add(coil); dropped = coil; // the rope falls where he stood
        FX.dust.emit(hitAt, 10, 1.6, 0xb8a37c, 0.5, { grav: -1 }); FX.dust.emit(new T.Vector3(P.pos.x, 0.05, P.pos.z), 8, 1.6, 0xb8a37c, 0.5, { flat: 1, grav: -1 });
        await d.until(() => k.state === 'down'); k.st = -3.5; // and he stays down a while
        await d.wait(0.55); P.stop(0.35); P.state = 'loco'; await d.wait(0.2); P.noLayer = false;
        // He goes for the sword (owner, 5 Dec 2026: the run is part of the scene; play is handed over with it in his hand). From
        // beyond the sword, low and long, looking back along his run: the dead man's hand in the foreground and him coming at it.
        { const dx = SW[0] - P.pos.x, dz = SW[1] - P.pos.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
          const c0 = [SW[0] + ux * 2.6 - uz * 0.9, 0.55, SW[1] + uz * 2.6 + ux * 0.9], lk = [SW[0] - ux * 1.2, 0.7, SW[1] - uz * 1.2];
          cam.shot(c0, lk, 0, { lens: 0.7 }); cam.shot([c0[0] + ux * 0.3, 0.5, c0[2] + uz * 0.3], [SW[0], 0.55, SW[1]], 1.8);
          await d.wait(0.25); await stroll(d, SW[0] - ux * 0.55, SW[1] - uz * 0.55, 5.6, 4); }
      }
      P.controlEnabled = false; ui.objective(''); G.level.marker(null); P.walk = null; G.cinematic = true; ui.cinematic(true); P.vel.set(0, 0, 0);
      await turnTo(d, P, Math.atan2(guard.pos.x - P.pos.x, guard.pos.z - P.pos.z), 0.2);
      P.state = 'cine'; P.play(C(0.42, [0.32, pose({ spine: [0.5], chest: [0.2], neck: [0.25], shR: [-0.9, 0, -0.1], elR: [-0.2] }, PZ.d1)]), 0.12); await d.wait(0.4);
      // His hand closes on the grip.
      P.wear('drifter'); guard.dress(LOOKS.wayguardBare); SFX.learn();
      G.slow = 0.7; P.flashCol = [1, 0.8, 0.3]; P.flash = 1; shock(P.pos, 2.4, 0xffe2a0); FX.sparks.emit(new T.Vector3(P.pos.x, 0.5, P.pos.z), 40, 3, 0xffe2a0, 1.1, { grav: -2.2, spread: 0.5, boost: 1.6 }); // and something he had put down years ago is in his hand again
      cam.shot([P.pos.x - 1.5, 0.6, P.pos.z + 1.9], [P.pos.x, 0.9, P.pos.z]); cam.shot([P.pos.x - 1.8, 1.1, P.pos.z + 2.3], [P.pos.x, 1.45, P.pos.z], 2.4);
      if (k.state === 'down') k.st = Math.max(k.st, 0.4); // the one he kicked is getting up
      await d.wait(0.5); P.stop(0.6); P.state = 'loco'; P.calm = false; // he stands, and the guard comes up as it always did
      await d.wait(0.9);
      // (Owner, 6 Dec 2026: the lesson was fought by the well and the gate tower, with a held raider standing in it.) The fight
      // is taken out into the open yard before it is handed over: the one he kicked gets up and backs off to find room, the
      // yard hand walks out from under the gate at him, and the other two are across the yard at the goods, told to stay there.
      caught.forEach((c, i) => roped(c, c.knelt ? null : LINE[i])); if (!R[2].dead) { R[2].place(...wy(loot[1][0], loot[1][1]), loot[1][2]); }
      ui.say('Raider', 'You should have stayed on your knees.', 2.6); // (draft; owner, 6 Dec 2026: the one he kicked says it as he gets up, not the second raider)
      { const [fx, fz] = wy(-1.5, 0.2), [hx, hz] = wy(-1.5, 4.8), t0 = G.time; await d.until(() => !['air', 'down', 'getup'].includes(k.state) || G.time - t0 > 3);
        cam.shot(wy3(2.9, 2.0, 9.4), wy3(-1.5, 1.1, 2.0)); cam.shot(wy3(2.3, 1.8, 8.4), wy3(-1.5, 1.15, 1.8), 3.2);
        const off0 = march(d, k, fx, fz, 3.2).catch(() => {}); await stroll(d, hx, hz, 1.9, 4); await off0; k.vel.set(0, 0, 0); await turnTo(d, k, k.angleTo(P), 0.3); }
      camYaw = undefined; // behind him, down the yard at the man (he is out in the open now, the gate well behind the camera)
    } else { // a retry starts with the sword already in his hand
      P.wear('drifter'); P.place(...wy(0.8, 8.3), 1.6); guard.lie(CL.death, true); guard.dress(LOOKS.wayguardBare); drover.setVisible(false); caught.forEach((c, i) => roped(c, LINE[i]));
      for (const [x, z, f] of loot) { const e = G.spawn('raider', ...wy(x, z)); e.face = f; R.push(e); }
      playMusic('granite', { cross: 1, fade: 2 }); ui.fade(0, 0.8);
    }
    P.flashCol = [1, 0.15, 0.1]; G.cinematic = false; ui.cinematic(false); ui.letterbox(false); P.calm = false; P.face = P.angleTo(R[0]); cam.behind(camYaw); P.controlEnabled = true; G.freezeAI = false; for (const e of R) e.cd = rnd(1.4, 2.6); // from the west, looking across him to the stall: straight behind him is the gate's leaf, which filled a phone's screen (owner, Nov 2026)
    // It comes back to him (owner, Nov 2026: the sword in his hand is where the roll and the heavy blow
    // are taught, as things remembered). One raider comes for him while the others are still at the
    // goods; each skill, the first time he uses it, returns with a flash and its name. Once, not on a retry.
    if (!G.taughtWay) {
      const foe = R[0]; for (const e of R) e.hold = e !== foe; foe.spare = true; foe.turns = true; foe.cd = 2.6; P.lock = foe;
      // (Owner, 6 Dec 2026: striking forever was awkward, he was shoved into a corner, and a held raider got cut down where he
      // stood.) The lesson's man turns every strike aside on his blade (`turns`): sparks, no wound, hardly a shove; so the roll
      // and the heavy blow are what the fight asks for, and the heavy blow, once it is being taught, ends him. The two at the
      // goods watch him (they turn as he moves), and one he walks up to stops waiting and fights.
      const idle = d.every((dt) => { for (const e of R) if (e.hold && !e.dead) { e.turnTo(e.angleTo(P), 4, dt); if (e.hp < e.maxHp) e.hold = false; /* (only one he cuts: at 2.8 m a roll carried him into one, owner, 6 Dec 2026) */ } }); // (locked on to him for the player, this once: owner, 5 Dec 2026, the lock kept finding a raider the other way) // (2.6 s: the objective gets a moment to itself before his first swing brings the roll's tip; owner, 30 Nov 2026) (he can't be cut down until both have come back, so each is the objective in its turn)
      const back = async (name) => { SFX.learn(); ui.objective(''); ui.banner(name, 2.2); ui.hint(''); P.flashCol = [1, 0.8, 0.3]; P.flash = 0.9; G.slow = Math.max(G.slow, 0.5); shock(P.pos, 2, 0xffe2a0); await d.wait(1.1); P.flashCol = [1, 0.15, 0.1]; };
      // (Owner, 29 Nov 2026: the slowed tip came up the moment the sword was in his hand, before anyone had swung, so it read
      // as being told to roll before the fight had started.) Each tip now waits for the moment it is about. The objective
      // comes first and alone; the roll's tip comes as the raider winds up his first swing at him (the fight slows as the
      // blade comes, and lifts when he rolls); the heavy blow's as the raider is left open after a swing (recovering, or
      // parried). Either is a plain hint if its moment has not come in 12 s. Doing the thing untold passes too.
      // (Owner, Nov 2026.) Only a roll counts: a step back used to pass for one. A step back gets a nudge instead.
      const ROLL = 'Roll: hold a direction and press {d}', rolled = () => P.state === 'roll';
      G.wantRoll = true; ui.objective('Remember how to get clear of a blade'); let swung = false, rHint = false, stepped = false; const t0 = G.time;
      const rollWatch = d.every(() => {
        if (!swung && foe.state === 'wind' && P.state !== 'roll') { swung = true; ui.tip(ROLL, rolled); } // the blade is coming
        else if (!swung && foe.state !== 'wind' && foe.state !== 'strike' && G.time - t0 > 6 && P.dist(foe) < 3.2 && foe.cd > 0.3) foe.cd = 0.3; // close and nothing coming yet: he swings now, so the tip's moment always comes
        else if (!swung && !rHint && G.time - t0 > 12) { rHint = true; ui.hint(ROLL); } // (he has kept away from the raider altogether)
        if (P.state === 'back' && !stepped) { stepped = true; const s = 'That was a step back. To roll, hold a direction and press {d}'; if (G.focus) ui.tip(s, rolled); else ui.hint(s); } // (still slowed, if the blade is still coming)
      });
      await d.until(rolled); rollWatch(); G.wantRoll = false; await back('THE ROLL'); // (owner, 6 Dec 2026: the gap before the heavy blow was odd; it now follows at once, below) (owner, 16 Dec 2026: no thoughts any more, here or anywhere; the name and the gold flash say it has come back to him)
      const HEAVY = 'Hold {h} to wind up a heavy blow, then let go', heaving = () => P.state === 'wind' || (P.state === 'atk' && P.at && P.at.heavy); // (the fight comes back to speed as he starts it, so it lands in the opening)
      // (Owner, 30 Nov 2026: the tip often came up mid-combo, so in the slow motion he was still swinging strikes and holding
      // Heavy did nothing.) The tip waits until he has stopped striking for a moment, drops any strike still queued, and for
      // the length of the lesson (G.wantHeavy, player.js) Heavy pressed mid-combo is not turned into the bash and a Heavy
      // held as a strike ends starts the wind-up.
      ui.objective('Remember how to end it in one blow'); let opened = false, hHint = false, struck = -9; const t1 = G.time; G.wantHeavy = true; foe.spare = false; // (from here the heavy blow kills him)
      // (Owner, 6 Dec 2026: after the roll the heavy blow should come at once.) The swing he rolled under has left the raider
      // reeling: he is held off balance, and the heavy blow's tip comes right on the roll's name, while the opening is there.
      // (Half a second for the roll's name first, so the two are not on top of each other.)
      if (!foe.dead && P.dist(foe) < 7.5) { foe.stagDur = 3.2; foe.set('stagger'); foe.play(CL.stun, 0.12); foe.cd = 3.5; await d.wait(0.5);
        if (!foe.dead) { if (P.buf.a === 'l') P.buf.a = ''; opened = true; ui.tip(HEAVY, heaving); } }
      const openWatch = d.every(() => {
        if (P.state === 'atk' || (P.buf.a === 'l' && G.time - P.buf.t < 0.3)) struck = G.time;
        const open = (foe.state === 'recover' || foe.state === 'parried') && (P.state === 'loco' || P.state === 'parry' || G.time - t1 > 5) && P.dist(foe) < 4.5 && (G.time - struck > 0.35 || G.time - t1 > 5); // (after 5 s it comes mid-combo too: a player who never stops striking never got it; G.wantHeavy turns a held Heavy into the wind-up as the strike ends)
        if (!opened && open && G.time - t1 > 2) { opened = true; if (P.buf.a === 'l') P.buf.a = ''; ui.tip(HEAVY, heaving); } // (not on top of the roll's banner)
        else if (!opened && G.time - t1 > 3 && P.dist(foe) < 6 && foe.state !== 'wind' && foe.state !== 'strike') { opened = true; foe.stagDur = 3.2; foe.set('stagger'); foe.play(CL.stun, 0.12); foe.cd = 3.5; if (P.buf.a === 'l') P.buf.a = ''; ui.tip(HEAVY, heaving); } // (owner, 8 Dec 2026: struck a dozen times and the tip never came: strikes turned on his blade never leave him open. Three seconds in, he is left reeling and the tip comes)
        else if (!opened && !hHint && G.time - t1 > 12) { hHint = true; ui.hint(HEAVY); }
      });
      await d.until(() => foe.dead || (P.state === 'atk' && P.at && P.at.heavy && P.hitSet.size > 0)); openWatch(); G.wantHeavy = false; await back('THE HEAVY BLOW');
      G.taughtWay = true; foe.spare = false; foe.turns = false; idle(); for (const e of R) e.hold = false; await d.wait(1.6); // (as above)
    }
    ui.objective('Drive the raiders out of the yard');
    await d.until(() => live() === 0); await d.wait(0.9);
    // More of them, and quicker, with the light going.
    d.tween(8, (u) => L.setDawn(u * 0.45)).catch(() => {});
    // (Owner, 19 Nov 2026: they came in as one clump, and a few swings put the lot down.) They are tougher in the yard
    // (`TOUGH`), and come in twos, from both sides, a few seconds apart, with one over the wall.
    G.maxAtk = 2; G.spawn('runner', ...flank(1), TOUGH); G.spawn('raider', ...flank(1), TOUGH);
    await d.wait(1.6); await glance(d, ...wy(0, 14), { from: wy3(-5.5, 3.4, 2.5) }); // they are at the gate by the time the camera is
    await d.wait(4.5); G.spawn('raider', ...flank(-1), TOUGH); overWall(1);
    await d.wait(5); G.spawn('runner', ...flank(-1), TOUGH);
    await d.until(() => live() === 0); await d.wait(0.9);
    // The one who leads them.
    d.tween(8, (u) => L.setDawn(0.45 + u * 0.55)).catch(() => {});
    // (Owner, Nov 2026: the yard was a little easy.) Three may swing at once now, not two, and the leader is a fight
    // of his own: beaten to half he roars (`phase2`: quicker, chains oftener, less wait between blows) and calls two
    // more over the wall. No rush: that is the sergeant's, and the muster teaches it.
    const chief = G.spawn('chief', ...wy(-8.5, 17.5), TOUGH); G.spawn('raider', ...flank(-1), TOUGH); G.spawn('runner', ...flank(-1), TOUGH);
    chief.keep = true; const worn = makeBead().lit(0.35); worn.position.set(0, 0.3, 0.17); chief.rig.J.chest.add(worn); // at his throat, a bead of pale glass, faintly lit (the bead: see takeOut). His body is left lying, for what follows
    await d.wait(1.6); G.boss = chief; G.maxAtk = 3; // (no second look at the gate: owner, 2 Dec 2026, once is enough to know where they come from)
    d.wait(5).then(() => { if (!chief.dead) { G.spawn('raider', ...flank(1), TOUGH); G.spawn('runner', ...flank(1), TOUGH); } }, () => {});
    const rage = d.every(() => {
      if (chief.phase2 || chief.dead || chief.hp > chief.maxHp * 0.5 || G.freezeAI) return;
      chief.phase2 = true; chief.flash = 0.8; chief.cd = Math.min(chief.cd, 0.6); SFX.tele();
      ui.say('Raid leader', 'To me! Over the wall, all of you!', 3.2);
      overWall(-1); d.wait(0.7).then(() => overWall(1), () => {});
    });
    await d.until(() => live() === 0); rage(); G.maxAtk = 2;

    // The yard is quiet. A guard column comes in at the gate: an officer and two soldiers, who stop at what they see.
    ui.objective(''); ui.hint(''); G.boss = null; playMusic('well', { cross: 5, fade: 4 }); G.slow = 0.9; // the fighting's music goes out, and the yard's comes back under the officer
    await d.wait(2.2); await settled(d);
    P.controlEnabled = false; P.lock = null; P.calm = true; G.cinematic = true; ui.cinematic(true); G.freezeAI = true;
    // ---- The bead. The cord broke as the leader fell, and it lies in the dirt by him, faintly lit. Only the yard hand sees
    // it. He goes to it, kneels, and takes it; in his hand it goes dark. He looks about him: nobody saw. No words.
    if (!chief.gone) await findShard(d, chief, worn);
    // ---- The column (owner, 5 Dec 2026: it was choppy, and the talk jumped to conclusions). In his order, and held, not cut
    // line by line: they come in at the gate and stop at what they see, a man standing among the dead with a bloody blade;
    // "Hold"; what happened here; the drover, the one of them not tied, comes out from behind the cart and tells it; the
    // lieutenant puts it to him that stations have been opened from inside; the two still roped by the tower say he was
    // roped with them; and the lieutenant jumps to the one answer left: no yard hand fights like that, so he is a deserter.
    const off = new Extra(LOOKS.officer, ...wy(0.2, 19), PI), s1 = new Extra(LF(3, LOOKS.soldier), ...wy(-1.3, 21), PI), s2 = new Extra(LF(7, LOOKS.soldier), ...wy(1.2, 21.6), PI); // (the two who take his arms here walk him out at the muster: the same faces, LF(3) and LF(7))
    P.wet = 1; // the blade is red
    for (const c of caught) c.watch = null; // still on their knees, roped, by the tower
    drover.place(...wy(7.3, -4.6), -0.9); drover.stop(0.01); drover.watch = null; drover.lookP = 0.2; drover.sneak = 1; drover.setVisible(true); // down behind the cart's load, where he hid
    // 1. Wide, from the back of the yard: the dead, the yard hand walking out into the middle of it, and the column coming in at the arch.
    cam.shot(wy3(6.5, 4.4, -9.5), wy3(0, 1, 5)); cam.shot(wy3(5.5, 3.6, -7.5), wy3(0, 1.2, 6), 7);
    off.go(...wy(-0.5, 8.2), 2.0, PI); s1.go(...wy(-2.7, 10.2), 2.0, PI); s2.go(...wy(2.2, 10.6), 2.0, PI); // (wide of him, clear of the shot over his shoulder)
    await stroll(d, ...wy(0.4, 2.8), 2.2, 6);
    if (Math.hypot(P.pos.x - wy(0.4, 2.8)[0], P.pos.z - wy(0.4, 2.8)[1]) > 1) P.place(...wy(0.4, 2.8), 0); // something was in his way: the next cut covers it
    await turnTo(d, P, 0, 0.5);
    { const t0 = G.time; await d.until(() => off.fixed || G.time - t0 > 8); }
    off.watch = P; s1.watch = P; s2.watch = P;
    // 2. What they see: over the lieutenant's shoulder, down the yard at him, the bodies about him and the blade in his hand.
    { const dx = P.pos.x - off.pos.x, dz = P.pos.z - off.pos.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, sx = -uz, sz = ux;
      const look = [P.pos.x, 1.15, P.pos.z]; cam.shot([off.pos.x - ux * 2.4 + sx * 1.0, 1.75, off.pos.z - uz * 2.4 + sz * 1.0], look, 0, { lens: 0.85 }); cam.shot([off.pos.x - ux * 2.1 + sx * 0.95, 1.72, off.pos.z - uz * 2.1 + sz * 0.95], look, 6, { lens: 0.85 }); } // (his shoulder at the edge of frame, not filling it)
    await d.wait(1.2);
    // "Hold!" goes by: the soldiers' hands go to their swords, which says it. Nobody asks what happened; the drover can't wait to be asked.
    await pass(d, 'Lieutenant', 'Hold! Stay where you are!');
    // 3. The drover: one held two-shot from the yard's west side, the cart and the yard hand both in it. He is up from behind the
    // load before anyone speaks to him and comes round the cart at a stumbling run, hands up and open (begging them not to cut
    // him down too), and pours it out to the lieutenant the moment he stops; on "he took up the guard's sword" his arm goes out
    // at the yard hand, his face still on the officer. (Owner, 6 Dec 2026: desperate, and he should point.)
    // On a phone held upright the two of them are too far apart for one frame (owner, 6 Dec 2026: the drover was cut off at
    // the edge): there the shot is his alone, from the same side, a longer lens on where he comes to stand.
    if (innerWidth < innerHeight) { const look = wy3(4.9, 1.3, -1.9);
      cam.shot(wy3(-1.6, 1.7, -5.0), look, 0, { lens: 0.75 }); cam.shot(wy3(-1.1, 1.65, -4.6), look, 9, { lens: 0.75, ease: 'io' }); }
    else { const mx = (P.pos.x + wy(4.9, -1.9)[0]) / 2, mz = (P.pos.z + wy(4.9, -1.9)[1]) / 2, look = [mx, 1.25, mz];
      cam.shot(wy3(-3.6, 1.75, -4.2), look, 0, { lens: 0.8 }); cam.shot(wy3(-3.0, 1.7, -3.4), look, 9, { lens: 0.72, ease: 'io' }); } // (it closes in as he comes, to his face and his arm when he points)
    await d.wait(0.3);
    await d.tween(0.45, (u) => { drover.sneak = 1 - u; drover.lookP = 0.2 * (1 - u); drover.plead = u; });
    drover.unbound = true; drover.go(...wy(5.6, -2.8), 2.4); await d.wait(0.45); drover.go(...wy(4.9, -1.9), 2.6); drover.watch = off;
    { const t0 = G.time; await d.until(() => drover.fixed || G.time - t0 > 4); } drover.unbound = false; drover.pant = 1;
    const aim = () => wrap(drover.angleTo(off) - drover.angleTo(P)); // how far his head turns back to the officer while he points
    await d.talk([['Drover', "Raiders, sir! They cut the guard down and roped the others, to take them. Then he took up the guard's sword, and... I don't know what I saw.", () => {
      d.wait(1.3).then(() => { drover.watch = P; return d.tween(0.35, (u) => { const e = u * u * (3 - 2 * u); drover.plead = 1 - e; drover.point = e; drover.lookY = aim() * 0.75 * e; }); }).catch(() => {}); }]]);
    drover.watch = off; d.tween(0.6, (u) => { drover.point = Math.max(0, drover.point - u); drover.plead = Math.min(drover.plead, 1 - u); drover.lookY *= 1 - u; }).catch(() => {}); // the arm comes down; he stands there heaving
    // 4. The challenge, on the lieutenant: one shot for everything he says until somebody else speaks.
    const onOfficer = (dur) => { cam.shot(wy3(1.5, 1.55, 5.4), [off.pos.x, 1.5, off.pos.z]); cam.shot(wy3(1.3, 1.55, 5.8), [off.pos.x, 1.5, off.pos.z], dur); };
    onOfficer(7);
    await d.talk([['Lieutenant', "Two stations were opened from the inside this month. And here's the yard hand: the last man standing, with a sword in his hand."]]);
    // 5. The two still roped by the tower: a two-shot of them from in front, on their knees, the soldier standing over them.
    { const a = caught[0].pos, b = caught[1].pos, mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, look = [mx, 0.95, mz];
      // (Owner, 6 Dec 2026: the two of them swivelled round on their knees together.) Kneeling, only their heads come round to him, one after the other.
      caught.forEach((c, i) => d.wait(i * 0.55).then(() => { const y = clamp(wrap(c.angleTo(off) - c.face), -1.1, 1.1); return d.tween(0.55, (u) => { const e = u * u * (3 - 2 * u); c.lookY = y * e; c.lookP = -0.1 * e; }); }).catch(() => {}));
      const k = innerWidth < innerHeight ? 1.45 : 1; // (further back on an upright phone, so both of them are in it)
      cam.shot([mx + 2.3 * k, 1.35, mz - 2.3 * k], look, 0, { lens: 0.9 }); cam.shot([mx + 2.1 * k, 1.3, mz - 2.0 * k], look, 7, { lens: 0.9 }); }
    await d.wait(0.5);
    await d.talk([['Carter', 'He was roped with us, sir! They were taking him too.']]);
    await pass(d, 'Keeper', "He was on his knees right here. ...Then he wasn't.");
    // 6. The conclusion, on the lieutenant: the alibi only makes it worse.
    onOfficer(6);
    s1.go(...wy(-4.3, 7.9), 1.6, 0); // and the soldier cuts them loose, under this shot (in theirs he walked across the lens): one, then the other; he bends to each, the rope comes away, and the man gets up off his knees in his own time
    const freed = (async () => { const t0 = G.time; await d.until(() => s1.fixed || G.time - t0 > 4); s1.watch = null;
      for (const c of caught) { await turnTo(d, s1, s1.angleTo(c), 0.3); await d.tween(0.35, (u) => { s1.sneak = 0.5 * u; }); await d.wait(0.3);
        if (c.rope) c.rope.removeFromParent(); const y0 = c.lookY || 0; c.play(C(0.9, [0.3, KNELT], [0.9, PZ.d1]), 0.25); d.tween(0.6, (u) => { c.lookY = y0 * (1 - u); c.lookP = -0.1 * (1 - u); }).catch(() => {});
        d.wait(0.9).then(() => { c.stop(0.7); return d.wait(0.9); }).then(() => { c.watch = off; }).catch(() => {});
        await d.tween(0.3, (u) => { s1.sneak = 0.5 * (1 - u); }); }
    })().catch(() => { s1.sneak = 0; });
    await d.talk([['Lieutenant', "Then no yard hand fights like that. You're a soldier, and you've run from somewhere."]]); // (draft: the charge the muster answers)
    await freed; s1.go(P.pos.x - 1.3, P.pos.z + 0.9, 2.0); s2.go(P.pos.x + 1.3, P.pos.z + 0.9, 2.0); s1.watch = P; s2.watch = P; // the two soldiers close in on either side of him
    cam.shot(wy3(-3.2, 2.2, 0.2), [P.pos.x, 1.3, P.pos.z + 1]); cam.shot(wy3(-3.0, 2.0, 0.6), [P.pos.x, 1.3, P.pos.z + 1], 5);
    { const t0 = G.time; await d.until(() => (s1.fixed && s2.fixed) || G.time - t0 > 5); } await d.wait(0.2); // let them reach him
    await pass(d, 'Lieutenant', 'Put it down.');
    { const fx = Math.sin(P.face), fz = Math.cos(P.face); // square in front of him, between the two soldiers at his shoulders (from off to one side, one of their helms filled the frame)
      cam.shot([P.pos.x + fx * 3.3, 1.7, P.pos.z + fz * 3.3], [P.pos.x, 0.95, P.pos.z]); cam.shot([P.pos.x + fx * 3.0, 1.65, P.pos.z + fz * 3.0], [P.pos.x, 1.0, P.pos.z], 4); }
    await d.wait(0.3);
    // (audit) and he does: down on a bend, the dead guard's sword and shield laid on the ground at his feet, and up again with empty hands
    let laid = null;
    { P.state = 'cine'; P.play(C(0.1, [0, pose({ spine: [0.75], chest: [0.25], neck: [0.2], shR: [-0.8, 0, 0.1], elR: [-0.25], thR: [-0.5], thL: [-0.5], knR: [0.7], knL: [0.7] })]), 0.5); await d.wait(0.65);
      // (Owner, 6 Dec 2026: what lay on the ground was not what he had carried.) The sword and shield laid down are copies of the ones in his hands, made before he is re-dressed.
      const g = new T.Group(), flat = (src, x, y, z, ry) => { const h = new T.Group(), inner = new T.Group(); for (const ch of src.children) if (ch.isMesh) { const c = ch.clone(); c.traverse((q) => { if (q.isMesh) { q.material = q.material.clone(); q.castShadow = true; } }); inner.add(c); }
        inner.rotation.z = PI / 2; h.add(inner); h.position.set(x, y, z); h.rotation.y = ry; g.add(h); }; // (on its flat: the blade's edge and the shield's face are along x in their joints)
      flat(P.rig.wTip.parent, 0, 0.02, 0, 0); flat(P.rig.J.shield, -0.5, 0.04, 0.2, 0.5); g.position.set(P.pos.x + Math.sin(P.face) * 0.55, 0.02, P.pos.z + Math.cos(P.face) * 0.55); g.rotation.y = P.face + 1.2; G.scene.add(g); laid = g;
      P.wear('labourer'); SFX.top(); P.play(C(0.1, [0, pose({ spine: [0.75], chest: [0.25], neck: [0.2], thR: [-0.5], thL: [-0.5], knR: [0.7], knL: [0.7] })]), 0.05); await d.wait(0.5); P.stop(0.6); await d.wait(0.9); P.state = 'loco'; }
    await d.talk([['Yard hand', 'There is no army I ran from.']]); // (true, and he can't say why: his war never happened)
    // No answer. The lieutenant looks at him a long moment, and the two soldiers take him by the arms: that is "hold him".
    // (The order to find out what he is was given here and again at the muster; it is said once, there.)
    onOfficer(5); await d.wait(1.8);
    { const a = P.face, rx = Math.cos(a), rz = -Math.sin(a); const k = (s1.pos.x - P.pos.x) * rx + (s1.pos.z - P.pos.z) * rz > 0 ? 1 : -1; /* each on the side he is already on */ P.fixed = true; /* (owner, 6 Dec 2026: coming in to take his arms they shouldered him back a step) */ const gap = P.radius + s1.radius + 0.2; /* (just outside where the figures are pushed apart: nearer, they could never reach the mark and walked on the spot beside him) */ s1.go(P.pos.x + k * rx * gap, P.pos.z + k * rz * gap, 1.4); s2.go(P.pos.x - k * rx * gap, P.pos.z - k * rz * gap, 1.4); }
    cam.shot(wy3(-0.6, 2.0, 6.4), [P.pos.x, 1.2, P.pos.z]); cam.shot(wy3(-0.5, 2.3, 6.9), [P.pos.x, 1.2, P.pos.z], 4);
    { const t0 = G.time; await d.until(() => (s1.fixed && s2.fixed) || G.time - t0 > 3); }
    for (const sx of [s1, s2]) { sx.watch = null; d.tween(0.4, (u) => { sx.face = sx.angleTo(P); sx.point = 0.5 * u; }).catch(() => {}); } // a hand on each arm
    await d.wait(0.6); ui.fade(1, 1.6); await d.wait(1.8); P.fixed = false; if (laid) G.scene.remove(laid); if (dropped) G.scene.remove(dropped);
  },
});

// Prologue 5: the muster, the next morning, in the same yard. He is brought out under guard: the officer
// holds him for a deserter, and the bout is how the sergeant means to find out: a man who runs once runs again, so he is
// tested by seeing whether he quits when it goes bad (review, 5 Dec 2026: the bout used to prove only that he could fight).
// It is fought with blunted steel (G.blunt): nothing bleeds, nobody dies, and a lost bout is simply fought
// again. Then he is put on the roll whether he likes it or not, and the clerk asks his name.
stage('muster', {
  checkpoint: true,
  async run(d) {
    ui.fade(1, 0); G.resetWorld({ site: 'way', sky: 'morning', muster: true, look: 'drifter', player: [...wy(1.5, -8.6), 0], corin: null });
    const P = G.player, ring = wy(1.5, -1.5); G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.calm = true; G.freezeAI = true; G.maxAtk = 1; G.blunt = true; playMusic('well', { cross: 2, fade: 3 }); preloadMusic('measure', 'flagstones'); // (it is already playing if he came here from the yard)
    // Two rounds (owner, Nov 2026: one bout was a few blows and over). First one of the line, then the sergeant
    // himself, who is harder and has a shield rush that a raised shield does not stop. Until his turn the sergeant
    // is an Extra at the ring's edge (an Enemy standing by could be locked on to and struck).
    const T1 = G.spawn('trooper', ...wy(1.5, 0.9), { spare: true, look: LF(1, TYPES.trooper.look) }); T1.face = PI; // (owner, 15 Dec 2026: he took the line's next face, and was sometimes a woman the sergeant then called "lad": now always the same young man)
    // (Owner, 8 Dec 2026: the first bout was a little too easy.) This one soldier is quicker and keener than the line's usual
    // (round three's two are left as they were: three at once is hard enough): more health, he closes in and gives less time
    // between attacks, his cut winds up quicker and runs on into the thrust more often.
    { const t = T1.type, [m0, m1] = t.moves; T1.type = { ...t, speed: 3.7, close: 0.3, press: 0.65, moves: [{ ...m0, wind: 0.5, rec: 0.6, chain: 0.5 }, { ...m1, wind: 0.42 }] }; T1.hp = T1.maxHp = 125; }
    const sgt = new Extra(TYPES.sergeant.look, ...wy(-1.2, 3.6), 2.6, { scale: TYPES.sergeant.scale }); sgt.watch = P;
    const off = new Extra(LOOKS.officer, ...wy(5.2, -6.2), 0.4), /* (owner, 6 Dec 2026: by the table from the start, turned to the ring and his sergeant; he used to stand before the yard hand with his back to the man asking his leave, then walk here) */ clerk = new Extra(LOOKS.clerk, ...wy(7.6, -9.3), 0, { scale: 0.96 }); clerk.watch = P;
    const co = []; for (const [a, r] of [[0.5, 6.8], [1.25, 6.8], [-0.6, 6.8], [-1.35, 5.6], [-2.3, 6.8]]) { const i = co.length, who = i === 0 ? 'hale' : i === 2 ? 'brann' : null; /* the first and third are Hale and Brann, whom the sergeant calls into the ring */ const e = new Extra(who ? SQ(who, LOOKS.soldier) : LOOKS.soldier, ring[0] + Math.sin(a) * r, ring[1] + Math.cos(a) * r, a + PI, /* the company, standing well back from the ring */ { scale: who ? SC(who) : 0.97 + Math.abs(a) * 0.02 }); e.watch = P; co.push(e); }
    const guards = [new Extra(LF(3, LOOKS.soldier), ...wy(0.4, -9.5), 0), new Extra(LF(7, LOOKS.soldier), ...wy(2.6, -9.5), 0)]; // his escort: the two who took his arms in the yard
    // The officer stands in front of him to put it to him (owner, Nov 2026: he used to speak from behind the camera, and on a
    // phone was never seen at all), so the first shot is the two of them side on, the guards behind, the clerk's table beyond.
    // ---- The bead, the second time (see takeOut): before anyone speaks. He has been held the night; he has it out, turning to
    // the light what he took off the dead man. It is dark. It lights, for a moment. He shuts his hand on it and looks up, out
    // past the gate: that is where it came from. So he goes where they send him, and "deserter" is his cover and not his cage.
    { P.place(...wy(-5.6, -8.4), 0); for (const g of guards) g.setVisible(false); const b = takeOut(P, 0, 0.01); beadShot(P, 9); ui.fade(0, 2.0); await d.wait(3.4); // (off by the west wall, on his own: the escort comes for him after)
      await glow(d, b, 1, 0.5); await d.wait(1.1); await glow(d, b, 0, 1.3); await d.wait(1.0);
      putAway(P, b, 0.6); P.lookY = -0.5; P.lookP = -0.12; await d.wait(1.5); ui.fade(1, 0.5); await d.wait(0.7); P.lookY = 0; P.lookP = 0; P.calm = true; P.place(...wy(1.5, -8.6), 0); for (const g of guards) g.setVisible(true); }
    off.watch = sgt; cam.shot(wy3(-4.2, 1.9, -8.9), wy3(1.75, 1.35, -7.4)); cam.shot(wy3(-3.6, 1.85, -8.7), wy3(1.75, 1.35, -7.4), 7); ui.fade(0, 1.2);
    await d.wait(1.8);
    // (Owner, 2 Dec 2026: the lines came up over a wide shot of everyone standing round the ring, and it was hard to tell who
    // was who.) Each line is on whoever says it, here and through the bout; then the yard, the ring and the walk to it.
    const on = (e, to, y) => () => closeOn(e, to, { inside: inYard, y, h: y && y < 1.3 ? y - 0.3 : undefined }); // (a kneeling man, head bowed, is shot from below his eyes, up under the brim: from standing height, and even from his eye level, it was the top of a helm)
    // The test, made plain (review, 6 Dec 2026): the gate stands open behind the ring through every round, so "he never once
    // looked for the gate" at the end pays off something the player has seen. The lieutenant's answer is a nod.
    await pass(d, 'Sergeant', "With your leave, sir: blunt steel, and leave the gate open. A man who runs once runs again.", on(sgt, off)); // (owner, 6 Dec 2026: the muster's talk goes by on its own; only the verdict waits for a tap)
    on(off, sgt)(); await d.wait(0.9); await d.tween(0.35, (u) => { off.lookP = 0.3 * Math.sin(u * PI / 2); }); await d.wait(0.15); await d.tween(0.45, (u) => { off.lookP = 0.3 * Math.cos(u * PI / 2); }); await d.wait(0.5);
    // (Owner, 6 Dec 2026: it cut from "Do it." straight to the soldier's line, already standing in the ring.) One high shot of the
    // yard: the soldier comes out of the company and walks into the ring from one side as the yard hand is walked to it from the
    // other; they stop a few paces apart; then his line, close.
    off.watch = P;
    T1.place(...wy(6.5, 2.5), -2.2);
    cam.shot(wy3(-7.0, 6.4, -10.5), wy3(2.0, 0.6, -1.2), 0, { lens: 1.0 }); cam.shot(wy3(-5.6, 5.4, -9.2), wy3(2.0, 0.8, -1.4), 8, { lens: 1.0 });
    guards[0].go(...wy(-0.6, -7.6), 1.8); guards[1].go(...wy(3.6, -7.6), 1.8); for (const g of guards) { g.watch = P; } // they walk him to the ring and stand off behind it
    { const in1 = march(d, T1, ...wy(1.5, 0.9), 1.9).catch(() => {}); await stroll(d, ...wy(1.5, -3.9), 2.0, 5); await in1; T1.vel.set(0, 0, 0); await turnTo(d, T1, T1.angleTo(P), 0.3); await d.wait(0.5); }
    await pass(d, 'Soldier', 'Whenever you like, yard hand.', on(T1, P));
    // (Owner, 6 Dec 2026: when he lost a bout nothing showed it; the fight just stopped.) Beaten, he goes down on one knee,
    // head down and heaving (the beaten soldiers' own `panting`, laid over his layer), seen low from his side with the man
    // who put him there standing over him; the line is said over his shoulder, up at that man; then he gets up.
    const floored = async (E, again, cover) => {
      G.freezeAI = true; P.controlEnabled = false; P.lock = null; G.boss = null; G.slow = 0.6; await settled(d, 0.6);
      P.state = 'cine'; P.calm = true; P.vel.set(0, 0, 0); P.face = P.angleTo(E); P.play(CL.kneel, 0.15); P.lookP = 0.4;
      const base = Object.getPrototypeOf(P).layer; P.layer = (c) => panting.call(P, base.call(P, c));
      E.vel.set(0, 0, 0); E.face = E.angleTo(P);
      const a = P.face, fx = Math.sin(a), fz = Math.cos(a), dE = Math.max(1.2, P.dist(E)); // his facing, toward the man
      // low, off his sword side and a little behind: him on his knee in the near half, the man standing over him beyond
      const tall = innerWidth < innerHeight, lat = tall ? 1.15 : 2.9, bk = tall ? 2.3 : 0.9; // (an upright phone sees about 35° across: from the side he fell out of the frame, so there it is from behind him, the two in depth)
      const side = (k) => { const cx = P.pos.x + Math.cos(a) * k * lat - fx * bk, cz = P.pos.z - Math.sin(a) * k * lat - fz * bk; return [cx, cz]; };
      const sd = [-1, 1].map(side).find(([x, z]) => G.level.height(x, z) < 0.5 && Math.abs(x - WAY[0]) < 10 && Math.abs(z - WAY[1]) < 11) || side(-1);
      const mid = [P.pos.x + fx * dE * 0.45, 0.95, P.pos.z + fz * dE * 0.45];
      cam.shot([sd[0], 0.8, sd[1]], mid, 0, { lens: 0.9 }); cam.shot([sd[0] + fx * 0.3, 0.76, sd[1] + fz * 0.3], mid, 2.2, { lens: 0.9 });
      await d.wait(1.5);
      // over his shoulder, from low behind him, up at the man who beat him
      const over = () => { const r = [Math.cos(a), -Math.sin(a)], k = ((sd[0] - P.pos.x) * r[0] + (sd[1] - P.pos.z) * r[1]) > 0 ? 0.7 : -0.7, bx = P.pos.x - fx * 1.7 + r[0] * k, bz = P.pos.z - fz * 1.7 + r[1] * k;
        cam.shot([bx, 1.15, bz], [E.pos.x, 1.45, E.pos.z], 0, { lens: 0.85 }); cam.shot([bx + fx * 0.15, 1.12, bz + fz * 0.15], [E.pos.x, 1.5, E.pos.z], 3, { lens: 0.85 }); };
      await pass(d, ...again, over);
      if (cover) await cover(); // (round three resets everyone behind a dip to black, with him still down)
      P.lookP = 0; delete P.layer; P.stop(0.9); await d.wait(cover ? 0.1 : 1.0);
      P.state = 'loco'; P.calm = false; P.hp = 100; P.st = 100;
    };
    // A round: fought until the other yields. Beaten, he is put down, gets up, and they go again.
    const round = async (E, again) => {
      P.calm = false; P.face = P.angleTo(E); cam.behind(); P.controlEnabled = true; G.freezeAI = false; G.boss = E; E.cd = 1.6;
      for (;;) {
        await d.until(() => E.hp <= 1 || P.hp <= 1); if (E.hp <= 1) break;
        await floored(E, again); // beaten: they go again (it goes by: no tap between tries)
        E.hp = E.maxHp; P.face = P.angleTo(E); cam.behind(); P.controlEnabled = true; G.boss = E; G.freezeAI = false; E.cd = 1.6;
      }
    };
    G.cinematic = false; ui.cinematic(false); playMusic('measure', { cross: 1.5, fade: 2 }); // the bout's own music: a contest, not a battle
    ui.objective('Make the soldier yield');
    await round(T1, ['Soldier', 'Up. Again.']);
    // The soldier yields, and the sergeant takes the ring. The change-over is behind a short dip to black.
    ui.objective(''); G.boss = null; G.slow = 0.8; await settled(d); P.controlEnabled = false; P.lock = null; P.calm = true; G.freezeAI = true;
    T1.stagDur = 1e9; T1.open = false; T1.set('stagger'); T1.vel.set(0, 0, 0); T1.trailOn = false; T1.yoff = 0; T1.play(CL.kneel, 0.3); T1.layer = panting;
    await d.wait(1.2);
    await pass(d, 'Soldier', "I yield. ...Sergeant, he's more than he looks.", on(T1, P, 1.0)); await pass(d, 'Sergeant', 'I have eyes. Out of the ring, lad.', on(sgt, T1));
    ui.fade(1, 0.5); await d.wait(0.7);
    T1.gone = true; sgt.setVisible(false); sgt.place(...wy(-9, 9.5), 0); /* out of everyone's way */ { const e = new Extra(LF(1, LOOKS.soldier), ...wy(-1.2, 3.6), 2.6); e.watch = P; } /* (the same man, back with the company) */
    const S = G.spawn('sergeant', ...wy(1.5, 0.9), { spare: true }); S.face = PI;
    P.place(...wy(1.5, -3.9), 0); P.hp = 100; P.st = 100; cam.behind(); ui.fade(0, 0.6); await d.wait(0.7);
    await pass(d, 'Sergeant', "Blunt steel. You'll still feel it tomorrow.", on(S, P));
    ui.objective('Make the sergeant yield');
    // His rush: called for here, every so often while he circles, and oftener once he is half beaten. The first
    // one comes with the one thing the player has not met before: a blow the shield will not stop.
    let rt = 5, told = false, pressed = false; const RUSH = TYPES.sergeant.moves[2];
    const offR = G.on((k) => { if (k === 'rush') rt = Math.max(rt, pressed ? 3 : 5); /* one he threw in answer to blows on his shield counts too */ if (k === 'rush' && !told) { told = true; const tip = 'His shield rush breaks a guard. Roll clear of it: a direction and {d}'; ui.tip(tip, () => P.state === 'roll'); d.wait(5).then(() => { if (ui._hint === tip) ui.hint(''); }, () => {}); } });
    const tick = d.every((dt) => {
      if (!pressed && S.hp < S.maxHp * 0.5) { pressed = true; S.phase2 = true; rt = Math.min(rt, 1.5); /* quicker on his feet, chains oftener, less time between attacks */ }
      if (G.freezeAI || G.talking || S.hp <= 1 || P.dead) return;
      if ((rt -= dt) <= 0 && S.state === 'circle' && P.dist(S) < 5.5) { rt = pressed ? rnd(4, 6) : rnd(7, 10); S.startMove(RUSH); }
    });
    await round(S, ['Sergeant', 'Yield? No. Again.']);
    // Round three (owner, Nov 2026: the sergeant was too easy to put down). Beaten, he will not yield: he calls two of
    // the line into the ring and gets up again, short of breath. Three at once, two of them may swing together. Each
    // one beaten to 1 hp yields where he stands (`kneelDown`: out of the fight and no longer a target); the soldiers
    // then get up and walk back to the line, the sergeant stays on his knees. A lost round is fought again, all three.
    G.slow = 0.8; ui.objective(''); ui.hint(''); G.boss = null; await settled(d);
    P.controlEnabled = false; P.lock = null; P.calm = true; G.freezeAI = true;
    const kneelDown = (e) => { e.dead = true; e.solid = e.fixed = true; /* still in the way: he could be walked through */ e.hold = true; e.stagDur = 1e9; e.open = false; e.set('stagger'); e.vel.set(0, 0, 0); e.trailOn = false; e.yoff = 0; e.play(CL.kneel, 0.3); e.yT = G.time; e.layer = panting; /* beaten and blown: he heaves for breath on his knees (owner, 6 Dec 2026) */ };
    kneelDown(S);
    await d.wait(1.2);
    await pass(d, 'Sergeant', 'On my knees is not the same as yielding.', on(S, P, 1.0)); await pass(d, 'Sergeant', 'Hale. Brann. In the ring.');
    const pair = [co[0], co[2]], spots = [wy(4.4, 0.2), wy(-1.4, 0.2)], /* each to the mark on his own side: they used to cross in front of the sergeant and bump */ home = pair.map((e) => [e.pos.x, e.pos.z]);
    pair.forEach((e, i) => e.go(...spots[i], 2.2, PI));
    cam.shot(wy3(-5.5, 3.2, -9.5), wy3(1.5, 1.2, 0.5)); cam.shot(wy3(-4.2, 2.6, -8.6), wy3(1.5, 1.2, 0.5), 5);
    await d.wait(2.2);
    // Three on one: the lieutenant asks it, the sergeant answers it (the one line of the round that is the test itself), and a nod.
    // (Owner, 6 Dec 2026: the silent look at the lieutenant read as a camera bug; he says it, and both lines go by on their own.)
    await pass(d, 'Sergeant', "He hasn't quit yet, sir. Let's see it go bad.", on(S, off, 1.0));
    { const t0 = G.time; await d.until(() => pair.every((e) => !e.to) || G.time - t0 > 4); }
    const HP3 = 0.55, TROOP = 72; let out = []; // he gets up with a little over half of himself; the two fresh ones are lighter than the first soldier
    const rise = (e) => { e.layer = null; e.dead = false; e.solid = e.fixed = false; e.hold = false; e.stagDur = 0.3; e.st = 0; e.stop(0.5); e.set('circle'); };
    const ready = () => { // the two soldiers become foes where they stand; the sergeant gets up
      const T = pair.map((x, i) => { x.setVisible(false); x.place(-200, -200 - i * 3, 0); const who = i ? 'brann' : 'hale', e = G.spawn('trooper', ...spots[i], { spare: true, look: SQ(who, TYPES.trooper.look), scale: SC(who) }); e.yoff = 0; e.set('circle'); e.face = PI; e.hp = e.maxHp = TROOP; e.home = home[i]; e.title = i ? 'BRANN' : 'HALE'; /* the two he will go on patrol with: the bar says who */ return e; });
      rise(S); S.hp = Math.round(S.maxHp * HP3); return [S, ...T];
    };
    let foes = ready(); await d.wait(0.6);
    playMusic('measure', { cross: 0.5, fade: 1 });
    const count = () => foes.filter((e) => e.dead).length;
    const obj = d.every(() => { if (!G.talking) ui.objective(`Make them yield (${count()}/3)`); });
    const walkOff = d.every(() => { for (const e of foes) if (e !== S && e.dead && !e.gone && G.time - e.yT > 1e9) { // (owner, 6 Dec 2026: nobody walks off now; a beaten man stays on his knees until all three have yielded, then they get up together: below) // a yielded soldier gets up and goes back to the line
      e.gone = true; const x = new Extra(e.type.look, e.pos.x, e.pos.z, e.face, { scale: e.type.scale }); x.play(CL.kneel, 0, CL.kneel.dur); x.stop(0.6); x.go(...e.home, 1.8); x.watch = P; out.push(x); } });
    G.maxAtk = 2;
    for (;;) {
      P.calm = false; P.face = P.angleTo(S); cam.behind(); P.controlEnabled = true; G.freezeAI = false; G.boss = S; foes.forEach((e, i) => { e.cd = 1.4 + i * 0.9; });
      ui.objective('Make them yield (0/3)');
      await d.until(() => { for (const e of foes) if (!e.dead && e.hp <= 1) { kneelDown(e); if (e === S) G.boss = null; } return foes.every((e) => e.dead) || P.hp <= 1; });
      if (foes.every((e) => e.dead)) break;
      { let near = S, nd = 1e9; for (const e of foes) if (!e.dead && P.dist(e) < nd) { nd = P.dist(e); near = e; } // the one standing over him
        await floored(near, ['Sergeant', 'Again. All of you.'], async () => {
          ui.fade(1, 0.5); await d.wait(0.6); // behind a dip to black, everyone back to their marks
          for (const e of foes) if (e !== S) e.gone = true;
          for (const x of out) { x.setVisible(false); x.place(-200, -220, 0); } out = [];
          foes = ready(); S.place(...wy(1.5, 0.9), PI); P.place(...wy(1.5, -3.9), 0); P.lock = null; }); }
      cam.behind(); ui.fade(0, 0.6); await d.wait(0.6);
    }
    obj(); walkOff(); G.maxAtk = 1;
    // He yields. The clerk's table.
    tick(); offR(); G.slow = 0.8; ui.objective(''); ui.hint(''); G.boss = null; playMusic('well', { cross: 3, fade: 4 }); await settled(d); // and the yard's again for the clerk's table; it runs on under the Act I cards
    P.controlEnabled = false; P.lock = null; P.calm = true; G.freezeAI = true; G.cinematic = true; ui.cinematic(true);
    if (!S.dead) kneelDown(S);
    // All three get up, one after another, and stand where they are, blown: heads down, heaving (the breath stays on them: `panting`).
    await d.wait(0.8); foes.forEach((e, i) => d.wait(i * 0.45).then(() => { e.stop(1.0); return turnTo(d, e, e.angleTo(P), 0.8); }).catch(() => {})); await d.wait(2.0);
    if (innerWidth < innerHeight) on(S, P)(); // (an upright phone: the two-shot's middle is the empty ground between them, so it is his alone)
    else { const dx = P.pos.x - S.pos.x, dz = P.pos.z - S.pos.z, l = Math.hypot(dx, dz) || 1, mx = (P.pos.x + S.pos.x) / 2, mz = (P.pos.z + S.pos.z) / 2;
      cam.shot([mx - (dz / l) * 3.4, 1.5, mz + (dx / l) * 3.4], [mx, 1.1, mz]); cam.shot([mx - (dz / l) * 3.0, 1.4, mz + (dx / l) * 3.0], [mx, 1.1, mz], 5); }
    await d.wait(1.4);
    await pass(d, 'Sergeant', 'Enough. I yield. ...He never once looked for the gate, sir.');
    // Then on the officer for his answer: from the ring's side of him, picked clear of the fighters and the company,
    // since the fight can end anywhere in the ring.
    { const ax = (P.pos.x + S.pos.x) / 2 - off.pos.x, az = (P.pos.z + S.pos.z) / 2 - off.pos.z, a0 = Math.atan2(ax, az), at = (a, r) => [off.pos.x + Math.sin(a) * r, off.pos.z + Math.cos(a) * r];
      const ok = ([x, z]) => Math.abs(x - WAY.x) < 10 && Math.abs(z - WAY.z) < 11 && [P, S, ...G.extras].every((e) => e === off || Math.hypot(e.pos.x - x, e.pos.z - z) > 1.3);
      const a = [0.45, -0.45, 0.85, -0.85, 0, 1.2, -1.2].map((k) => a0 + k).find((k) => ok(at(k, 3.0))) ?? a0 + 0.45;
      const [x0, z0] = at(a, 3.0), [x1, z1] = at(a, 2.6), look = [off.pos.x, 1.55, off.pos.z];
      cam.shot([x0, 1.7, z0], look); cam.shot([x1, 1.65, z1], look, 4); }
    await d.wait(0.4);
    await d.talk([['Lieutenant', "Then he is a soldier. ...And I'm short of soldiers. Put him on the roll."]]);
    // The clerk's table (owner, 2 Dec 2026: no walk over to it, and no "Name?" / "Write whatever you like": straight to the
    // clerk and "Posting, sir?"). Each line on whoever says it.
    clerk.watch = off; off.watch = clerk; await d.wait(0.3);
    // (Owner, 16 Dec 2026: in the last shots the three stood blown all round him, crowding him.) As the clerk speaks they step
    // out of the ring, still heaving: Hale and Brann back to their places in the company, the sergeant to his lieutenant's
    // shoulder, on the side away from the clerk's table. Until now they were foes (they had to be struck); they become Extras on
    // the cut to the clerk, who is shot from the ring's side, so the change is behind the camera. Their breath slows as they go.
    const stepOut = () => {
      const looks = [[TYPES.sergeant.look, TYPES.sergeant.scale], [SQ('hale', TYPES.trooper.look), SC('hale')], [SQ('brann', TYPES.trooper.look), SC('brann')]], marks = [wy(5.6, -4.4), home[0], home[1]];
      foes.forEach((e, i) => { e.gone = true; e.setVisible(false); const x = new Extra(looks[i][0], e.pos.x, e.pos.z, e.face, { scale: looks[i][1] }); x.watch = P; x.pant = 1;
        d.wait([0.9, 0.2, 0.5][i]).then(() => x.go(...marks[i], 1.3)).catch(() => {}); d.tween(12, (u) => { x.pant = 1 - 0.45 * u; }).catch(() => {}); });
    };
    await pass(d, 'Clerk', 'Posting, sir?', () => { on(clerk, off)(); stepOut(); }); await pass(d, 'Lieutenant', 'With us. The Third Company, on the wells.', on(off, clerk)); await pass(d, 'Clerk', '...Poor devil.', on(clerk, off)); // (muttered: it goes by)
    // (Review, 5 Dec 2026: from the kick to here everything was done to him, and the act ended on someone who had chosen
    // nothing since the yard.) The lieutenant looks round at him, and he meets it: he turns to him and gives one nod. He has
    // had the shard out this morning, so the player knows why he goes; this is him saying he will. No words.
    off.watch = P; clerk.watch = P; await d.wait(0.5);
    await turnTo(d, P, P.angleTo(off), 0.7);
    // Side on to him, a little toward the lieutenant, so his head and the nod are in profile (from the lieutenant's side the
    // lieutenant's own shoulder filled the frame); whichever side is inside the yard and clear of people.
    { const a = P.face, fx = Math.sin(a), fz = Math.cos(a), clear = ([x, z]) => inYard(x, z) && [off, clerk, sgt, ...G.extras].every((e) => Math.hypot(e.pos.x - x, e.pos.z - z) > 1.4);
      const at = (sd, k) => [P.pos.x + fz * sd * k + fx * 0.9, P.pos.z - fx * sd * k + fz * 0.9], sd = [1, -1].find((v) => clear(at(v, 2.4))) ?? 1, look = [P.pos.x + fx * 0.3, 1.55, P.pos.z + fz * 0.3];
      cam.shot([...at(sd, 2.4)].flatMap((v, i) => i ? [1.65, v] : [v]), look, 0, { lens: 0.9 }); cam.shot([...at(sd, 2.1)].flatMap((v, i) => i ? [1.62, v] : [v]), look, 4, { lens: 0.9 }); }
    await d.wait(1.5);
    P.lookP = 0.32; await d.wait(0.45); P.lookP = 0; await d.wait(1.3); // (lookP is eased, so this is a nod and not a snap)
    // (Owner, 6 Dec 2026: the turn to look at the gate and the cut to black read as nothing.) The posting is the button; then the
    // camera draws slowly back and up from behind him, until he is one small figure in the ring of the company, and it fades.
    { const a = P.face, dx = Math.sin(a), dz = Math.cos(a), at = (k, y) => [P.pos.x - dx * k, y, P.pos.z - dz * k], look = [P.pos.x + dx * 1.5, 1.3, P.pos.z + dz * 1.5];
      cam.shot(at(2.4, 1.9), look, 0, { lens: 0.85 }); cam.shot(at(7.5, 4.6), look, 8, { lens: 0.85, ease: 'io' }); await d.wait(3.0); ui.fade(1, 3.2); await d.wait(3.4); }
  },
});

// Act I opens on the frontier (owner, Nov 2026): he is a soldier of the line, before the captain's red, and the country is
// open: the site 'front' (world/front.js), where the ground has height and there are no walls. Two chapters on it.
// 'patrol': from the well picket, over the rise and up the dry riverbed, with two of the line (Hale and Brann, the two the
// sergeant called into the ring at the muster), who fight beside him (Ally; G.enlist). Raiders here lie under the sand and get
// up out of it (`rise`), so nothing has to come in by a gate. 'beacon': the patrol that went quiet is pinned under the
// beacon's rock; he gets to them, and holds the rock while one of them climbs to light it. All lines are drafts.
const fr = (x, z) => [FRONT.x + x, FRONT.z + z], fr3 = (x, y, z) => [FRONT.x + x, y + G.level.height(FRONT.x + x, FRONT.z + z), FRONT.z + z]; // (fr3: y is above the ground at that point)
const LINE = { ...LOOKS.soldier, eye: undefined };
// Hale, Brann and Wren as themselves over any kit (the line's, off duty, the drill's): SQUAD in data.js. SC is each one's size.
const SQ = (who, base = LINE) => ({ ...base, ...SQUAD[who] }), SC = (who) => SQUAD[who].sc;
// one of the line with a fixed face (the camp's people, who are the same men from one chapter to the next)
const LF = (i, base) => ({ ...base, ...FACES[i % FACES.length] });
// Brann's place from the riverbed on (owner, 6 Dec 2026): at the yard hand's shoulder, where the flank was. Kept in every chapter after.
const SHOULDER = [-1.9, 1.3]; // (his right; with the squad, where Corin has the right, the left: SHOULDER_L)
const SHOULDER_L = [1.9, 1.3];
const file = (at, shoulder = false) => [ // the two who go with him: each has his own place behind the captain's shoulder
  G.enlist({ soldier: true, name: 'HALE', look: SQ('hale'), scale: SC('hale'), slot: [3.4, 1.8], at: at[0] }),
  G.enlist({ soldier: true, name: 'BRANN', look: SQ('brann'), scale: SC('brann'), slot: shoulder ? SHOULDER : [-3.6, 3.0], at: at[1] })];
// Raiders getting up out of the sand at these points; `marks` sets some of them on the soldiers instead of on him.
const ambush = (list, marks = []) => list.map(([kind, x, z], i) => { const e = G.spawn(kind, ...fr(x, z), { rise: true }); if (marks[i]) e.mark = marks[i]; return e; });
const rallyAll = () => { for (const a of G.allies) a.rally(); };
// Corin at the beacon: a runner too young for the line, years before he is the squire of the first night. No plate: the company's
// navy under a leather jack and an iron hat, and a crimson neckcloth (the colour of the crest he wears later), so he is not one more steel figure.
const BOY = LOOKS.boy, BOY_SCALE = 0.8;
// The corporal, Corin's brother (owner, 15 Dec 2026: his face changed every scene: with none of his own he took the line's next one):
// the boy's skin and hair, and a short beard, the same at the beacon and the picket.
const BRO = { skin: BOY.skin, hair: BOY.hair, beard: 1, locks: 1 };
const OFF = { ...LINE, shield: undefined, weapon: 'none' }; // one of the line off duty, arms laid by
// Sitting on a log by the fire. The hips are put at the same height whatever the figure's scale (the logs are 0.43 m high).
// Each sits his own way (owner, 22 Nov 2026: all of them square on the log with their arms bent read as dolls):
//   lean   forearms on the knees, leaning in to the warmth, feet apart
//   back   leaning back on his hands on the log behind him, one leg out toward the fire
//   clasp  hunched, hands clasped between his knees (the drover: cold, and older)
//   hug    knees drawn up, arms round them (the boy)
const SEATS = {
  lean: { spine: [0.32, 0.08, 0], chest: [0.08], neck: [-0.16], thL: [-1.5, 0.18, 0.2], knL: [1.45], anL: [0.05], thR: [-1.42, -0.12, -0.12], knR: [1.25], anR: [-0.1], shL: [-0.62, 0, 0.2], elL: [-1.2], shR: [-0.5, 0, -0.16], elR: [-1.05], haR: [0.3] },
  back: { spine: [-0.16, -0.1, 0], chest: [-0.04], neck: [0.12], thL: [-1.22, 0.2, 0.18], knL: [0.45], anL: [-0.25], thR: [-1.55, -0.1, -0.16], knR: [1.6], anR: [0.05], shL: [0.42, 0, 0.32], elL: [-0.2], shR: [0.4, 0, -0.32], elR: [-0.2], haR: [0.5] },
  clasp: { spine: [0.42, 0, 0], chest: [0.14], neck: [-0.3], thL: [-1.48, 0.1, 0.06], knL: [1.65], anL: [0.15], thR: [-1.48, -0.1, -0.06], knR: [1.62], anR: [0.15], shL: [-0.7, 0, -0.32], elL: [-0.85], shR: [-0.7, 0, 0.32], elR: [-0.85], haR: [0.2] },
  hug: { spine: [0.28, 0, 0], chest: [0.1], neck: [-0.25], thL: [-1.85, 0.06, 0.1], knL: [2.25], anL: [0.35], thR: [-1.82, -0.06, -0.1], knR: [2.2], anR: [0.35], shL: [-0.95, 0, -0.28], elL: [-1.0], shR: [-0.95, 0, 0.28], elR: [-1.0], haR: [0.3] },
};
const SEAT = (scale = 1, kind = 'lean') => pose({ pos: [0, 0.53 / scale - 0.9, -0.04], ...SEATS[kind] });
// Sitting on the ground (the picket's morning: the boy on the crest, and him beside him). `rest`: knees up, forearms laid on them.
SEATS.rest = { spine: [0.22], chest: [0.06], neck: [-0.12], thL: [-1.9, 0.15, 0.18], knL: [1.25], anL: [0.3], thR: [-1.75, -0.12, -0.15], knR: [1.1], anR: [0.2], shL: [-0.85, 0, 0.2], elL: [-0.7], shR: [-0.8, 0, -0.2], elR: [-0.75], haR: [0.3] };
// Sat up straight on the seat, hands on his thighs: someone by a fire who has heard something (the drover, the night the caravan is taken).
SEATS.up = { spine: [0.04, 0, 0], chest: [0.0], neck: [-0.04], thL: [-1.5, 0.18, 0.2], knL: [1.45], anL: [0.05], thR: [-1.42, -0.12, -0.12], knR: [1.25], anR: [-0.1], shL: [-0.32, 0, 0.16], elL: [-0.95], shR: [-0.28, 0, -0.14], elR: [-0.9], haR: [0.3] };
const GSEAT = (scale = 1, kind = 'hug', h = 0.2) => pose({ pos: [0, h / scale - 0.9, -0.04], ...SEATS[kind] });
// The corporal's last moments against the trough (the picket): his hand off the wound and out to the boy kneeling at his side.
const REACH = pose({ neck: [0.2, 0.45, 0.05], shL: [-0.75, 0, -0.35], elL: [-0.35], haL: [0.2] }, PZ.sit);
const PRESS = pose({ spine: [0.34], chest: [0.1], neck: [0.12], shR: [-0.95, 0, -0.28], elR: [-0.45], shL: [-0.95, 0, 0.28], elL: [-0.45] }, PZ.kneelBy); // both hands pressed on his brother's wound (the beacon, and the picket)
const BOWED = pose({ spine: [0.46], chest: [0.16], neck: [0.3], shR: [-0.82, 0, -0.26], elR: [-0.4], shL: [-0.82, 0, 0.26], elL: [-0.4] }, PZ.kneelBy); // and bowed over him once he has gone, the hands left where they were
const HAUL = pose({ spine: [0.3], chest: [0.08], neck: [-0.15], shR: [-0.75, 0, -1.15], elR: [-0.35], haR: [0.2] }, PZ.sit); // (the beacon) leaning forward off the rock, his right arm out for the boy at his side to get under (for a right arm, out is -z)
// What he goes by on the frontier (owner, 16 Nov 2026: he answers his own people; asked his name, he gives his old job). His speaker label too, until he is made captain.
const ME = 'Yard hand';
// The first javelin on the frontier: a slowed tip, then one of the line shouts it, in the patrol only (owner, 23 Nov 2026: it was shouted again in later chapters). Returns its stop. (Defined after the lock reminder, below.)
// A reminder to lock on, for the player who fights without it (a non-gamer playtester hardly locked at all). A plain hint, never a
// slowed tip: the first time a blow comes round his raised shield while he isn't locked, or when he takes three blows unlocked within
// 15 s. At most twice a chapter, 40 s apart, only when no other hint is up; it clears once he is locked on with his guard up, or after 6 s. Only in
// the prologue's fights, soon after the lock is taught: by the frontier a player fights the way he fights, and it would only nag.
// Javelins don't bring it up: the thrower stands off while others close, so locking on him is not the habit to teach mid-melee,
// and the javelin tip already says to face them. Not under G.auto (the playtest's hints stay the stages' own).
{
  const NUDGE = 'Lock on ({k}) to face the enemy. Hold {b} to raise your shield.', IN = ['halls', 'waystation', 'muster'];
  let chap = -1, shown = 0, last = -1e9, hits = [], until = 0;
  const nudge = () => {
    const P = G.player, s = STAGES[G.stage]; if (!P || !s || !IN.includes(s.name)) return;
    if (G.stage !== chap) { chap = G.stage; shown = 0; last = -1e9; }
    if (G.auto || G.talking || G.cinematic || G.focus || G.spar || P.dead || P.lock || !P.controlEnabled || ui._hint || shown >= 2 || G.time - last < 40) return;
    shown++; last = G.time; until = G.time + 6; hits = []; ui.hint(NUDGE);
  };
  G.on((k, e) => {
    if (k === 'flanked') nudge();
    else if (k === 'struck' && e.result === 'hit' && G.player && !G.player.lock) { const t = G.time; hits = hits.filter((h) => t - h < 15); hits.push(t); if (hits.length >= 3) nudge(); }
  });
  setInterval(() => { if (ui._hint === NUDGE && ((G.player.lock && G.player.guarding) || G.time > until || G.talking || G.cinematic)) ui.hint(''); }, 100); // it asks for two things: it goes once both are done (locked, guard up), not at the lock alone
}
const javelins = (d, who) => d.every(() => { // (owner, 28 Nov 2026: it used to come up at the first javelin thrown at anyone, often while he was fighting someone else; now only as a thrower's arm goes back at him)
  const P = G.player; if (G.seenJav || !P.controlEnabled || G.cinematic || G.talking || !G.enemies.some((e) => !e.dead && !e.mark && e.state === 'wind' && e.mv && e.mv.throw)) return;
  // (owner, 6 Dec 2026: what to do about one is taught to Corin at the picket's sunrise; here, only how to see it coming)
  G.seenJav = true; const tip = 'Javelin! The red mark around you shows where the throw is coming from';
  ui.tip(tip, () => false).then(() => { ui.say(who, 'Javelins! Shields up!', 2.6); return d.wait(5); }).then(() => { if (ui._hint === tip) ui.hint(''); }, () => {});
});
// The picket's people (owner, 23 Nov 2026: the camp he keeps coming back to should be lived in; the tents and the rest are in
// front.js). Who is about depends on the hour:
//   'day'    the cook at his hearth, two at dice between the tents, one at the whetstone, the lookout at his stones, and one
//            carrying water from the well to the hearth (he only walks while the captain is free to, so nobody crosses a scene)
//   'night'  the lookout, and one who can't sleep, on a keg by the hearth; three asleep at their doors (front.camp({ night }))
// Nobody is named (no plate over them: they are the rest of the post). `said` gives some of them something to say in this
// chapter, once, when he comes within 2.6 m: { cook, dice, wheel, lookout, water, awake } each a run of [who, text] (his own
// replies are in it under his label). One passing line at a time, shared with the picket's own bystanders (`campHush`).
// Returns the folk by role. They are Extras, so resetWorld clears them.
const campHush = { t: 0, e: null, gen: 0, cutAt: -9 }; // e: who is speaking in passing; walk 4.6 m off and he is cut short (owner, 6 Dec 2026, as in the restored court)
const COOK = { ...LOOKS.carter, armor: 0xb3a385, under: 0x6b5a44, hat: 0x4e3e2c, beard: 1, hair: 0x7a7068, skin: 0xc4926c, sash: 0xe2d8c0 }; // an older man past the line: linen shirt, a sacking apron, a felt cap and a grey beard (owner, 23 Nov 2026: in a kettle hat and neckcloth he looked like Corin)
function camp(d, mode, said = {}) {
  const P = G.player, L = G.level, at = L.front.lines, W = (p) => fr(...p), folk = {};
  L.front.camp({ night: mode === 'night' });
  const put = (role, look, p, face, o = {}) => { const e = new Extra(look, ...W(p), face, { scale: o.scale || 0.98 }); e.voice = o.voice; e.home = face; e.sits = !!o.pose; if (o.pose) { e.unbound = true; e.play(C(0.1, [0, o.pose]), 0.01); } e.live = { k: o.k || 0.8, seed: o.seed || 0 }; folk[role] = e; return e; };
  const face = (p, q) => Math.atan2(q[0] - p[0], q[1] - p[1]);
  const hearth = at.hearth, look = LF(9, LINE); // (the lookout is the same man in every chapter: with no face of his own he took the line's next one)
  put('lookout', look, at.lookout, 0.15, { voice: 'SENTRY', k: 0.5, seed: 1.1 }); // facing north, over the stones
  if (mode === 'day') {
    const cp = [hearth[0] - 0.75, hearth[1]]; put('cook', COOK, cp, face(cp, hearth), { voice: 'COOK', pose: pose({ spine: [0.3], neck: [0.15], shR: [-0.95, 0, 0.12], elR: [-0.7], haR: [0.3], shL: [-0.45, 0, -0.1], elL: [-0.9] }, PZ.kneelBy), seed: 2.2 });
    const [dx, dz] = at.dice; for (const [k, p, o, seed, kind] of [['dice', [12.55, -41.85], FACES[0], 3.3, 'lean'], ['dice2', [14.3, -41.15], FACES[5], 4.7, 'back']]) put(k, { ...OFF, ...o }, p, face(p, [dx, dz]) + (kind === 'back' ? 0.25 : -0.1), { voice: 'SOLDIER', pose: SEAT(0.98, kind), seed });
    put('wheel', LF(6, OFF), at.wheel, 0, { voice: 'SOLDIER', pose: pose({ shR: [-1.1, 0, 0.1], elR: [-0.5], shL: [-1.0, 0, -0.1], elL: [-0.55] }, SEAT(0.98, 'lean')), seed: 5.1 });
    // the water: from the well round the palm to the hearth, and back; he stands at each end a while
    const route = [[-11.4, -38.0], [-10.2, -41.3], [-7.6, -41.6], [-4.0, -45.4]], w = put('water', { ...OFF, hair: 0x3a2c22, skin: 0xd0a07c }, route[0], face(route[0], hearth), { voice: 'SOLDIER', k: 0.5, seed: 6.6 });
    { const b = new T.Mesh(new T.CylinderGeometry(0.15, 0.12, 0.26, 10), new T.MeshToonMaterial({ color: 0x5c4028 })); b.position.set(0, -0.2, 0.02); b.castShadow = true; w.rig.J.haR.add(b); }
    let i = 0, dir = 1, wait = 0;
    d.every((dt) => { if (w.stopT > G.time || w.watch || !P.controlEnabled || G.cinematic || G.talking) return; if (w.to) return; if ((wait -= dt) > 0) return;
      const n = i + dir; if (n < 0 || n >= route.length) { dir = -dir; wait = dir < 0 ? 3.2 : 2.6; w.faceTo = dir < 0 ? face(route[i], [-1.5, -45.5]) : face(route[i], hearth); return; } i = n; w.go(...W(route[i]), 1.25); });
  } else {
    const sp = at.seat; put('awake', LF(7, OFF), sp, face(sp, hearth) + 0.2, { voice: 'SOLDIER', pose: SEAT(0.98, 'clasp'), seed: 7.4 });
  }
  // a line, once each, as he comes near; they look round at him while it is said, and go back to what they were doing after
  const near = Object.entries(folk).filter(([k]) => said[k.replace(/2$/, '')]);
  d.every(() => {
    for (const [, e] of Object.entries(folk)) if (e.turned && P.dist(e) > 4.5) { e.turned = false; if (e.sits) e.lookY = 0; else { e.watch = null; e.faceTo = e.home; } }
    if (campHush.e && G.time < campHush.t && P.controlEnabled && P.dist(campHush.e) > 4.6) { campHush.e = null; campHush.gen++; campHush.cutAt = G.time; campHush.t = G.time + 0.3; ui.hideDialogue(); }
    if (!P.controlEnabled || G.talking || G.cinematic || G.time < campHush.t) return;
    for (const [k, e] of near) { const key = k.replace(/2$/, ''); if (said[key].done || P.dist(e) > 2.6) continue;
      const run = said[key]; run.done = true; let t = 0;
      for (const [k2, e2] of Object.entries(folk)) if (k2.replace(/2$/, '') === key) { e2.turned = true; if (e2.sits) e2.lookY = clamp(wrap(e2.angleTo(P) - e2.face), -0.9, 0.9); else { e2.watch = P; e2.stopT = G.time + 6; } }
      const gen = ++campHush.gen; campHush.e = e;
      for (const [who, text] of run) { const dur = 1.6 + text.length * 0.05; d.wait(t).then(() => { if (!G.talking && campHush.gen === gen) ui.say(who, text, dur); }, () => {}); t += dur + 0.5; }
      campHush.t = G.time + t; break; }
  });
  return folk;
}
stage('patrol', {
  checkpoint: true, cards: true, // it opens on the Act I cards: main.js leaves the music playing under them
  async run(d) {
    ui.fade(1, 0); G.resetWorld({ site: 'front', look: 'ranker', player: [...fr(1.2, -43.2), 0.5], corin: null }); G.carry = null;
    const P = G.player, L = G.level; G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.calm = true; G.freezeAI = true; G.maxAtk = 2; preloadMusic('flagstones', 'granite');
    if (!G.seenFront) { G.seenFront = true; await d.chronicle('The Western Watch', [
      'The Third Company held the last wells before the open dunes. Two years before, it was where a man was sent to grow old.', // (owner, 2 Dec 2026: what the sergeant used to tell him at the well, asked "Any theories?", is told here)
      'Then the desert people, who had traded at those wells for a hundred years, began to raid them. Caravans first. Then whole yards.',
      'They grew bolder every day, and nobody in the company knew what had angered them.',
      '<em>The well at the edge of the dunes.</em>',
    ], TAP); ui.chronClose(); }
    actOne(); forgetMusic();
    // (owner, Nov 2026: the morning used to wear on as they went, in two ten-second runs of the sun after each fight, and every shadow
    // on the field swung round while he watched. The hour now only changes behind a black screen: at the beacon, before the corporal's scene.)
    const sgt = new Extra(TYPES.sergeant.look, ...fr(3.6, -39.4), 0, { scale: TYPES.sergeant.scale }); sgt.watch = P;
    { const e = new Extra({ ...LINE, shield: undefined, weapon: 'none' }, ...fr(7.96, -37.2), Math.atan2(6.4 - 7.96, -38.2 + 37.2) + 0.18, { scale: 0.98 }); e.unbound = true; e.play(C(0.1, [0, SEAT(0.98, 'lean')]), 0.01); e.live = { k: 0.8, seed: 8.2 }; } // one of the picket, on a log at the fire (standing beside it, he and the fire made a pocket that Brann stuck in as he set out)
    const [hale, brann] = file([[...fr(-0.6, -40.6), 1.9], [...fr(0.4, -38.6), 2.3]]);
    camp(d, 'day', { // (drafts) he has been here nine days
      cook: [['Cook', "Up to the beacon? Take a heel of bread off the table. I'll not have it said I sent a man out empty."]],
      dice: [['Soldier', 'In or out? ...Out, then. Mind my light.']],
      wheel: [['Soldier', "The sand gets in the edge. You'll be doing this every night, same as me."], [ME, 'I know.']],
      lookout: [['Sentry', "Not a thing moving out there since first light. Three days of that now. I don't like it."]],
      water: [['Soldier', 'Twenty buckets for the trough, and the sun drinks half of it.']],
    });
    // The briefing (owner, 6 Dec 2026: it was five taps). Timed, three set-ups, and the problem is seen before it is explained:
    // first a long lens from the lookout's stones, over the rise, to the beacon standing on its rock with no smoke over it.
    const B = fr3(28, 13, 53);
    cam.shot(fr3(9.1, 2.05, -36.0), B, 0, { lens: 0.42 }); cam.shot(fr3(9.1, 1.95, -35.5), B, 9, { lens: 0.38 }); ui.fade(0, 2.4);
    await d.wait(2.6); P.face = P.angleTo(sgt);
    await pass(d, 'Sergeant', "Dark three days now. I sent three men up there. None came back.");
    await d.wait(0.4);
    await pass(d, 'Sergeant', 'Hale. Brann. Find out why. Take the yard hand.', () => { cam.shot(fr3(0.9, 1.75, -44.9), [sgt.pos.x, sgt.pos.y + 1.55, sgt.pos.z]); cam.shot(fr3(1.0, 1.7, -44.5), [sgt.pos.x, sgt.pos.y + 1.55, sgt.pos.z], 6); }); // over his shoulder, at the sergeant
    await pass(d, 'Hale', "Him? He's been with us nine days.", () => { cam.shot(fr3(2.4, 1.6, -41.6), [hale.pos.x, hale.pos.y + 1.5, hale.pos.z]); cam.shot(fr3(2.2, 1.6, -41.9), [hale.pos.x, hale.pos.y + 1.5, hale.pos.z], 5); });
    await pass(d, 'Sergeant', 'And he put you both on your backs on the first. Go.');
    G.cinematic = false; ui.cinematic(false); P.calm = false; P.face = 0; cam.behind(null, 0.8); P.controlEnabled = true; G.freezeAI = false;
    // A place is reached inside its pillar of light (owner, 28 Nov 2026: the next thing used to start a few metres past it), or
    // on going by it (`past`).
    const reach = (x, z, past, r = 2.6) => d.until(() => Math.hypot(P.pos.x - FRONT.x - x, P.pos.z - FRONT.z - z) < r || (past && past()));
    const GOAL = 'Find out why the beacon is dark'; // the mission is what he carries (owner, 6 Dec 2026); the ways to it are only steps
    ui.objective(GOAL); L.marker(...fr(8, -12.5));
    // The top of the rise, where the ways part: the riverbed north, the open shelf east. He won't take them into the riverbed
    // with the high ground unlooked at (owner's idea, 28 Nov 2026: use the side ground first, and meet the javelins there, alone,
    // so the tip about them comes when one is really aimed at him). Said in passing: nothing to tap.
    await reach(8, -12.5, () => P.pos.z > FRONT.z - 9); L.marker(null);
    ui.say(ME, "That riverbed's a trap waiting to happen. We go the long way, east.", 4.4); // (owner, 6 Dec 2026: his call alone; Hale's pushback was cut)
    ui.objective('Look over the high ground to the east'); L.marker(...fr(30, -15.5));
    await glance(d, ...fr(30, -15.5), { hold: 1.5 }); // (owner, 2 Dec 2026: the objective changed while he was still looking north, and it wasn't clear the way had) the camera turns to the new way, and back
    await reach(30, -15.5, () => P.pos.x > FRONT.x + 33 || P.pos.z > FRONT.z - 1); L.marker(null); // (or he went down the riverbed anyway: they get up all the same, and come to him)
    // Nothing happens in sight of the picket (owner, 6 Dec 2026: the first ambush got up a few metres past the stakes, with a
    // dozen of the line looking on and nobody coming). Every point a raider gets up at below was checked by line of sight from
    // the lookout's stones, the gap in the stakes, the fire and the tents: the rise hides them all. The shelf east of the crest
    // and the low ground below it are out of view; the crest itself is not.
    // The trap: the two throwers on the shelf are the bait. When the second one goes down, the rest get up round the patrol, two of
    // them on the side toward the riverbed, so the way back west is shut. One fight that gets worse, where there were two.
    const offJ = javelins(d, 'Brann');
    const w0 = ambush([['skirmisher', 44, -9], ['skirmisher', 41.5, -17.5]]);
    actOne(true); SFX.tele(); ui.say('Brann', 'Up there! In the sand!', 2.6); for (const e of w0) e.cd = rnd(1.2, 2); // (direction pass: no cut to them. Of the ambushes only the riverbed's, which needs its ground shown, keeps its glance)
    ui.objective('Run the throwers down');
    await d.until(() => w0.filter((e) => !e.dead).length <= 1);
    await d.until(() => live() === 0 || w0.some((e) => !e.dead && P.dist(e) < 3.5)); // as the last one is caught, or falls
    {
      const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), me = [P.pos.x - FRONT.x, P.pos.z - FRONT.z];
      const pick = (pool, n, got) => { for (const p of pool) { if (got.length >= n) break; if (near(p, me) > 6.5 && got.every((q) => near(p, q) > 5)) got.push(p); } return got; }; // (out of his reach as they get up, and not in a clump)
      const west = pick([[28, -12], [30, -17], [32, -8], [36, -12]], 2, []), all = pick([[46, -14], [48, -8], [44, -4], [42, -13], [50, -12], [38, -16], [34, -19], [36, -12]], 5, west.slice());
      for (const p of [[28, -12], [30, -17], [32, -8], [36, -12], [46, -14], [48, -8], [44, -4], [42, -13], [50, -12], [38, -16], [34, -19]]) if (all.length < 5 && near(p, me) > 4 && all.every((q) => near(p, q) > 2.5)) all.push(p); // (never fewer than five)
      const kinds = ['raider', 'raider', 'runner', 'raider', 'raider'];
      const w1 = ambush(all.map((p, i) => [kinds[i], ...p]), [null, null, hale, brann]); // (the rest find their own fights, Enemy.share)
      SFX.tele(); ui.say('Hale', "It's a trap! They're all around us!", 2.6); for (const e of w1) e.cd = rnd(1.4, 2.4); // (no glance: the shout turns the player round)
    }
    ui.objective('Cut them down');
    await d.until(() => live() === 0); await d.wait(0.9); rallyAll();
    ui.objective('Follow the dry riverbed north'); L.marker(...fr(-9, 4));
    // Why the riverbed after all (owner, 6 Dec 2026): they knew a patrol would keep out of it, so they waited up here; now the
    // high ground is spent and it is the only way left. Passing lines, as they walk (cut short by a fight or a scene).
    let chatEnd = G.time; { let t = 0; for (const [who, text] of [['Hale', 'They knew we would keep out of the riverbed.'], ['Brann', "Then there'll be more of them waiting up this way."], [ME, 'Back down the riverbed, then. Watch the banks.']]) { const dur = 1.6 + text.length * 0.05; d.wait(t).then(() => { if (!G.talking && !G.cinematic && !live()) ui.say(who, text, dur); }, () => {}); t += dur + 0.5; } chatEnd = G.time + t; }
    // At the riverbed's mouth, out of sight of the picket: one of the line, face down with a javelin in his back, his head toward
    // home. Nobody says who he was. Hale goes and kneels by him; the camera holds a beat, low, and they go on.
    const RUN = [-4, 2]; // (on the riverbed's level floor: on the slope above it he lay flat across a hill and seemed to float)
    const runner = new Extra({ ...LINE, hair: 0x5a4030 }, ...fr(...RUN), PI - 0.35, { scale: 0.98 }); runner.idle = null; runner.lie(C(0.1, [0, PZ.prone]), true);
    { const g = new T.Group(), wood = km(0x6e4e30), sh = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 1.3, 6), wood); sh.position.y = 0.6; const fl = new T.Mesh(new T.BoxGeometry(0.006, 0.06, 0.16), km(0x8a3226)); fl.position.set(0, 1.15, 0.04); g.add(sh, fl);
      const [jx, jz] = fr(RUN[0] + Math.sin(PI - 0.35) * 0.62, RUN[1] + Math.cos(PI - 0.35) * 0.62); g.position.set(jx, G.level.height(jx, jz) + 0.2, jz); g.rotation.set(-0.7, PI - 0.35, 0, 'YXZ'); g.traverse((m) => { m.castShadow = true; }); G.prop(g); } // in his back, leaning back the way it came
    await d.until(() => (Math.hypot(P.pos.x - runner.pos.x, P.pos.z - runner.pos.z) < 6.5 && G.time > chatEnd) || (P.pos.z > FRONT.z + 5.5 && P.pos.x < FRONT.x - 5)); // (the talk on the way finishes first: the beat is silent)
    if (Math.hypot(P.pos.x - runner.pos.x, P.pos.z - runner.pos.z) < 7 && !live()) {
      await settled(d, 1); P.controlEnabled = false; P.calm = true; G.cinematic = true; ui.cinematic(true); G.freezeAI = true; L.marker(null); ui.hideDialogue();
      P.face = P.angleTo(runner); P.stop(0.4);
      const by = fr(RUN[0] + 1.0, RUN[1] + 0.35), hk = hale.dist(runner) < 30;
      const gy = G.level.height(runner.pos.x, runner.pos.z);
      cam.shot(fr3(RUN[0] - 2.75, 0.8, RUN[1] - 0.75), [runner.pos.x + 0.45, gy + 0.5, runner.pos.z - 0.05], 0, { lens: 0.8 }); cam.shot(fr3(RUN[0] - 2.55, 0.72, RUN[1] - 0.95), [runner.pos.x + 0.5, gy + 0.55, runner.pos.z - 0.1], 6.5, { lens: 0.76 }); // low, side on to him (his head toward home), from the side Hale is not on
      if (hk) { hale.setMode('cine'); await march(d, hale, ...by, hale.dist(runner) > 8 ? 5.2 : 2.8); hale.vel.set(0, 0, 0); /* (march leaves him moving, and in 'cine' nothing brakes him: he walked on up the riverbed) */ hale.stop(0.2); hale.face = hale.angleTo(runner); hale.play(C(0.1, [0, pose({ spine: [0.3], chest: [0.1], neck: [0.3], shR: [-0.95, 0, 0.15], elR: [-0.35] }, PZ.kneelBy)]), 0.6); }
      if (hk) { await d.wait(1.2); const t = "He's one of the three the sergeant sent up."; ui.say('Hale', t, 1.6 + t.length * 0.05); await d.wait(1.6 + t.length * 0.05 + 0.4); } else await d.wait(3.2); // (owner, 6 Dec 2026: who he was, said by the one kneeling, in passing)
      if (hk) { hale.play(C(0.1, [0, PZ.guard]), 0.7); await d.wait(0.6); hale.setMode('battle'); }
      G.freezeAI = false; G.cinematic = false; ui.cinematic(false); P.calm = false; cam.behind(null, 0.8); P.controlEnabled = true;
      L.marker(...fr(-9, 4));
    }
    // The riverbed. Both ends at once, and out of the pocket on its west bank.
    await reach(-9, 4, () => P.pos.z > FRONT.z + 5.5 && P.pos.x < FRONT.x - 5); L.marker(null);
    // Brann is the one the Breaker goes for (owner, 6 Dec 2026: "I'm sticking close to him" was said, not shown; it plants that
    // Brann dies close to him, Act II). Cut on the rise, he goes down to one knee under it; if the yard hand cuts down whoever is
    // over him, Brann gets up, looks at him, and from then on walks at his shoulder. Nothing is said.
    brann.hp = Math.min(brann.hp, brann.maxHp * 0.45);
    const w2 = ambush([['raider', -16.5, 19], ['bulwark', -14.5, 23.5], ['runner', -3, -1.5], ['runner', -24.5, 10], ['raider', -27, 8], ['raider', -5, -4], ['skirmisher', -22, 13], ['skirmisher', -12, 26]], [hale, brann]);
    let over = [], saved = false;
    const offDown = G.on((k, e) => {
      if (k === 'allyDown' && e.ally === brann) over = G.enemies.filter((f) => !f.dead && f.dist(brann) < 4.5);
      else if (k === 'kill' && brann.out && over.includes(e.enemy) && G.time < (e.enemy.mineT || 0) && e.enemy.dist(brann) < 5 && P.dist(brann) < 6) saved = true; // (mineT: the yard hand cut him in the last six seconds)
    });
    G.freezeAI = true; SFX.tele(); ui.say('Hale', "They're at both ends! Back to back!", 3.5);
    await glance(d, ...fr(-15.5, 21), { hold: 1.7 }); G.freezeAI = false; for (const e of w2) e.cd = rnd(0.8, 2.2);
    ui.objective('Cut your way out of the riverbed');
    await d.until(() => live() === 0); await d.wait(0.9);
    if (typeof offDown === 'function') offDown();
    if (saved && P.dist(brann) < 9) { // (owner, 6 Dec 2026: only if he is still near Brann when the fight ends; from across the riverbed the getting up and the nod read oddly) his look, and the nod; he walks in at the shoulder in play
      await settled(d, 1); P.controlEnabled = false; P.calm = true; G.cinematic = true; ui.cinematic(true); G.freezeAI = true;
      const down = brann.out; brann.setMode('cine'); brann.out = false; brann.hp = brann.maxHp * 0.6; if (down) brann.play(C(0.1, [0, PZ.kneel]), 0.01); P.face = P.angleTo(brann); P.stop(0.3);
      brann.face = brann.angleTo(P); closeOn(brann, P, { r: 2.7, y: down ? 1.1 : 1.45, dur: 4 }); // on Brann, from in front: he gets up looking at the man who cut down the one over him
      await d.wait(0.5); if (down) { brann.play(C(1.3, [0, PZ.kneel], [1.3, PZ.guard, 'io']), 0.2); await d.wait(1.5); } else await d.wait(0.6);
      brann.play(C(1.1, [0, PZ.guard], [0.4, pose({ neck: [0.38], spine: [0.08] }, PZ.guard), 'io'], [1.1, PZ.guard, 'io']), 0.2); await d.wait(1.3);
      brann.setMode('battle'); G.freezeAI = false; G.cinematic = false; ui.cinematic(false); P.calm = false; cam.behind(null, 0.8); P.controlEnabled = true;
    }
    brann.slot = SHOULDER; rallyAll();
    ui.objective(GOAL); L.marker(...fr(-6, 31));
    await reach(-6, 31, () => P.pos.z > FRONT.z + 31.5, 3); L.marker(null);
    offJ(); G.carry = { hale, brann, run: G.runId };
  },
});

stage('beacon', {
  checkpoint: true,
  async run(d) {
    const P = G.player, L = G.level; let hale, brann;
    if (G.carry && G.carry.run === G.runId && L.site === 'front') { ({ hale, brann } = G.carry); } // straight on from the riverbed, still under the morning's sky
    else { ui.fade(1, 0); G.resetWorld({ site: 'front', sky: ['day', 'dusk'], look: 'ranker', player: [...fr(-8.5, 29.5), 0.7], corin: null }); [hale, brann] = file([[...fr(-10.5, 28), 0.7], [...fr(-9, 27), 0.7]], true); cam.behind(); ui.fade(0, 0.8); }
    G.carry = null; G.maxAtk = 2; actOne(true); ui.objective(''); ui.hint('');
    // Under the rock: what is left of the patrol. Two on their feet with their backs to it, the corporal down, one more who can climb.
    const foot = fr(18.4, 42.8), post = (name, x, z, f, o, sc = 0.98) => { const a = G.enlist({ soldier: true, name, look: { ...LINE, ...o }, scale: sc, at: [...fr(x, z), f] }); a.post = [...fr(x, z), f]; a.hp = a.maxHp = 150; return a; };
    const p1 = post('SOLDIER', 15.4, 41.6, -2.2, FACES[4]), wren = post('WREN', 19.6, 40.2, 2.8, SQUAD.wren, SC('wren'));
    const corp = new Extra({ ...LINE, weapon: 'none', shield: undefined, ...BRO }, ...fr(18.2, 44.0), -2.6); corp.play(C(0.1, [0, PZ.sit]), 0.01);
    // Corin (story, 16 Nov 2026): the corporal's kid brother and his runner, a boy, on his knees beside him. Nobody's target.
    // Everything in the scenes here is placed from where the corporal sits (owner, 6 Dec 2026: the shots wanted revisiting): `a` across
    // his front (+ is the boy's side), `n` out from him, away from the rock. The rock is behind him, so no camera has n < 0.
    const CF = -2.6, ux = Math.sin(CF), uz = Math.cos(CF), at = (a, n) => [corp.pos.x - uz * a + ux * n, corp.pos.z + ux * a + uz * n], c3 = (a, n, y) => { const [x, z] = at(a, n); return [x, L.height(x, z) + y, z]; };
    const eye = (c, h) => [c.pos.x, L.height(c.pos.x, c.pos.z) + h, c.pos.z];
    // Corin (story, 16 Nov 2026): the corporal's kid brother and his runner, a boy, on his knees at his side with both hands on the wound,
    // leaning his weight into it (owner, 6 Dec 2026: more physically animated; he used to kneel behind him against the rock, still)
    const boy = new Extra(BOY, ...at(0.85, 0.3), 0, { scale: BOY_SCALE, name: 'CORIN' }); boy.face = boy.angleTo(corp); boy.play(C(0.1, [0, PRESS]), 0.01); boy.work = { kind: 'press', t0: G.time + 1.4 };
    const shove = () => { boy.work = { kind: 'press', t0: G.time }; }; // (a hard push, then on as before)
    const turnHead = (e, to, dur = 0.5, p = e.lookP) => { const y0 = e.lookY, p0 = e.lookP, y1 = to == null ? 0 : clamp(wrap(e.angleTo(to) - e.face), -1.1, 1.1); return d.tween(dur, (u) => { const k = u * u * (3 - 2 * u); e.lookY = lerp(y0, y1, k); e.lookP = lerp(p0, p, k); }).catch(() => {}); }; // (an Extra's head is applied as set: tween it)
    snapped(...at(-0.75, 0.75), 0.9, true); // the javelin they pulled out of him, broken, beside him (owner, 6 Dec 2026: so the boy's "that's what killed him" at the picket has been seen)
    corp.unbound = boy.unbound = true; // (they sit inside the obstacle below: confined, the boy was pushed out to its edge, a metre off his brother)
    OBSTACLES.push({ x: (corp.pos.x + boy.pos.x) / 2, z: (corp.pos.z + boy.pos.z) / 2, r: 1.15 }); // (owner, 6 Dec 2026: raiders stuck on the wounded man and the boy; walkers steer round them now. setSite lays the list afresh)
    G.spawn('raider', ...fr(11.5, 39.5)).mark = p1; G.spawn('raider', ...fr(14, 36.5)).mark = p1; G.spawn('raider', ...fr(21, 35.5)).mark = wren; G.spawn('bulwark', ...fr(24, 38.5)).mark = wren; G.spawn('runner', ...fr(9, 44));
    G.spawn('raider', ...fr(4, 38)); G.spawn('runner', ...fr(26, 34)); G.spawn('skirmisher', ...fr(8, 52)); G.spawn('skirmisher', ...fr(31, 37));
    await settled(d, 1); ui.say('Hale', "There, under the rock! They're still standing.", 4);
    await glance(d, ...foot, { from: fr3(1.5, 2.6, 34.5), y: 1.6, hold: 2.4 });
    ui.objective('Reach the patrol under the beacon');
    await d.until(() => live() === 0); await d.wait(0.8); rallyAll(); await settled(d);
    // The corporal. They cut the stair; he could not get anyone up to light it.
    P.controlEnabled = false; P.lock = null; P.calm = true; G.cinematic = true; ui.cinematic(true); G.freezeAI = true; ui.objective('');
    ui.fade(1, 0.5); await d.wait(0.6); // (wherever the fight ended, they would be standing in the shot)
    L.setSky('day', 'dusk'); L.setDawn(0); // the day has gone on (unseen: the sun is never moved in view, except slowly through the hold)
    // Marks (owner, 6 Dec 2026: the shots revisited). He stands out in front of the corporal, a little to the side away from the boy;
    // Wren is on the boy's side, Hale and Brann behind him, the other soldier at the rock's edge on watch, looking out.
    const MARKS = [[hale, -2.7, 3.7], [brann, -1.8, 5.0], [p1, -3.2, -0.3, CF], [wren, 1.7, 2.4]];
    const toMarks = () => { P.place(...at(-0.4, 2.6), 0); P.face = P.angleTo(corp); P.state = 'loco'; P.stop(0.1);
      for (const [a, x, n, f] of MARKS) { if (!G.allies.includes(a)) continue; a.rally(); a.place(...at(x, n), 0); a.face = f ?? a.angleTo(corp); a.post = [...at(x, n), a.face]; a.set('loco'); a.stop(0.1); } };
    // Four held set-ups, as at the picket. CORP: the corporal close from his open side, the boy beyond him at his wound, facing us;
    // KID: nearer the boy, the corporal's shoulder at the edge; HIM: up at the yard hand from beside the corporal; WREN: her, from by him.
    const hold = (p0, p1_, look, secs, lens = 0.8) => { cam.shot(p0, look, 0, { lens }); cam.shot(p1_, look, secs, { lens: lens * 0.96 }); };
    const WIDE = () => { const [bx, bz] = L.front.beacon, bd = Math.hypot(bx - corp.pos.x, bz - corp.pos.z), ex = (bx - corp.pos.x) / bd, ez = (bz - corp.pos.z) / bd; // from out beyond them, looking toward the beacon: the group small under the butte, the tower over it
      const pt = (k, s, y) => { const x = corp.pos.x - ex * k + ez * s, z = corp.pos.z - ez * k - ex * s; return [x, L.height(x, z) + y, z]; };
      hold(pt(9, 2.4, 1.6), pt(8.4, 2.2, 1.55), [corp.pos.x + ex * 2, corp.pos.y + 2.6, corp.pos.z + ez * 2], 10, 1.1); };
    const CORP = () => hold(c3(-2.3, 1.75, 0.95), c3(-2.15, 1.65, 0.93), eye(corp, 0.75), 8);
    const KID = () => hold(c3(-0.95, 1.25, 0.6), c3(-0.9, 1.18, 0.6), eye(boy, 0.66), 7, 0.78); // (at his eye level: from above, the hat's brim hid his face)
    const HIM = () => hold(c3(0.25, 0.45, 0.72), c3(0.28, 0.5, 0.74), eye(P, 1.5), 7);
    const WREN = () => hold(c3(-0.1, 1.0, 1.15), c3(-0.05, 1.05, 1.15), eye(wren, 1.5), 7);
    toMarks(); WIDE(); ui.fade(0, 0.7); await d.wait(2.4);
    // Most of it goes by on its own (owner, 6 Dec 2026: as at the muster). One line waits: the question put to him.
    CORP(); turnHead(corp, P, 0.6); turnHead(boy, P, 0.4, -0.15); await d.wait(0.5);
    await pass(d, 'Corporal', "Three of you? I'd have sent for thirty, if anyone could've got out.");
    KID(); shove(); turnHead(boy, corp, 0.35, -0.2); await d.wait(0.3);
    await pass(d, 'Corin', "Stop talking. You're bleeding through it again.");
    CORP(); turnHead(boy, null, 0.6, 0.25); turnHead(corp, boy, 0.8); await d.wait(0.9);
    await pass(d, 'Corporal', 'My runner. ...And my brother.');
    turnHead(corp, P, 0.6); turnHead(boy, P, 0.7, -0.1); await d.wait(0.7); turnHead(boy, null, 0.5, 0.25); // he looks up at the stranger for that, and back down
    // the stair they broke, up the rock to the tower: from low by the boy, looking up it, as the corporal's head goes up
    { const [bx, bz] = L.front.beacon; cam.shot(c3(1.6, 1.4, 0.55), [bx, L.front.top + 7, bz], 0, { lens: 0.85 }); cam.shot(c3(1.55, 1.3, 0.6), [bx, L.front.top + 9, bz], 7, { lens: 0.85 }); turnHead(corp, null, 0.8, -0.35); }
    await pass(d, 'Corporal', "They broke the stair the first night. We can't get up to light it, and they won't let us leave.");
    CORP(); turnHead(corp, P, 0.6, 0);
    await pass(d, 'Corporal', "Dark, the company takes this rock for lost. Lit, they know we're still holding it, and they come.");
    WREN(); turnHead(boy, wren, 0.5, -0.1);
    await pass(d, 'Wren', 'I can climb it.');
    // (owner, 14 Dec 2026: the corporal's "And yesterday there was no one to keep them off you" was cut as bicker; he turns
    // straight to the yard hand)
    HIM(); turnHead(corp, P, 0.7); turnHead(boy, null, 0.6, 0.25); shove(); await d.wait(0.5);
    await d.talk([['Corporal', 'You. Can you watch our backs while she climbs?']], { duck: false }); // (owner, 6 Dec 2026: the music dipping for it alone read oddly)
    await d.wait(0.6);
    await pass(d, ME, "Climb. I'll keep them off you.");
    CORP(); turnHead(boy, P, 0.5, -0.12);
    await pass(d, 'Corporal', '...Well. You heard him, Wren. Go.');
    // She goes round the rock to climb it (an Extra from here: she is out of the fight). The boy watches her go, then back to the wound.
    { const i = G.allies.indexOf(wren); G.allies.splice(i, 1); wren.dispose(); const w = new Extra({ ...SQ('wren'), weapon: 'none', shield: undefined }, wren.pos.x, wren.pos.z, wren.face, { scale: SC('wren') }); w.go(...at(2.9, 0.6), 3.4);
      d.until(() => w.fixed).then(() => { w.go(...fr(20.6, 45.4), 3.4); return d.until(() => w.fixed); }).then(() => w.setVisible(false), () => {}); turnHead(boy, w, 0.5, -0.2); d.wait(1.8).then(() => { turnHead(boy, null, 0.6, 0.25); shove(); }, () => {}); }
    cam.shot(fr3(12, 2.4, 36), [L.front.beacon[0], L.front.top + 6, L.front.beacon[1]], 2.5); await d.wait(2.6);
    { const b = takeOut(P, 0, 0.5); beadShot(P, 5); await d.wait(0.9); await glow(d, b, 1, 0.6); await d.wait(1.3); putAway(P, b, 0.4); await d.wait(0.4); } // the bead (see takeOut): his hand has gone to it, and it is lit. They are coming
    G.cinematic = false; ui.cinematic(false); P.calm = false; cam.behind(); P.controlEnabled = true; G.freezeAI = false; hale.post = [...fr(13.6, 43.6), -1.6]; brann.post = [...fr(21.4, 39.4), 2.4];
    // The hold: about seventy seconds of it, as the light goes. They come out of the sand north and east of the basin, more of
    // them as it goes on, and some go for the soldiers. Nothing counts while he is away from the rock.
    const H = (G.hold = { progress: 0, far: false }); ui.holdBar(true); let spawnT = 1.2, brutes = 0; const SECS = 70;
    const from = () => (Math.random() < 0.5 ? [rnd(3, 14), rnd(60, 72)] : [rnd(34, 45), rnd(33, 41)]);
    const stop = d.every((dt) => {
      const far = Math.hypot(P.pos.x - foot[0], P.pos.z - foot[1]) > 17;
      if (!far && !P.dead) H.progress = Math.min(1, H.progress + dt / SECS); L.setDawn(H.progress);
      if (far !== H.far) { H.far = far; ui.hint(far ? 'Get back to the rock!' : ''); }
      ui.objective('Hold the rock until the beacon is lit');
      // (owner, Nov 2026: with three of the line beside him it was too easy: more at once, sooner, javelin throwers from a
      // fifth of the way in, and a second Breaker near the end)
      spawnT -= dt; const cap = 5 + Math.floor(H.progress * 4);
      if (spawnT <= 0 && live() < cap && H.progress < 0.97) {
        spawnT = lerp(3.2, 1.7, H.progress); const u = H.progress, r = Math.random(), jav = G.enemies.filter((e) => !e.dead && e.kind === 'skirmisher').length;
        const kind = (u > 0.5 && brutes < 1) || (u > 0.82 && brutes < 2) ? (brutes++, 'brute') : u > 0.18 && r < 0.22 && jav < 2 ? 'skirmisher' : u > 0.3 && r < 0.42 ? 'bulwark' : u > 0.12 && r < 0.7 ? 'runner' : 'raider';
        const e = G.spawn(kind, ...fr(...from()), { rise: true }), up = G.allies.filter((a) => !a.out);
        if (kind !== 'brute' && kind !== 'skirmisher' && up.length && Math.random() < 0.35) e.mark = up[(Math.random() * up.length) | 0]; // some are sent at the line; the rest pick their own fights (Enemy.share)
      }
    });
    await d.until(() => H.progress >= 1);
    stop(); ui.holdBar(false); G.hold = null; ui.hint(''); ui.objective('');
    // It burns. Out in the dunes they see it too, and break off; and the company, to the south, will have seen it.
    await settled(d, 1); P.controlEnabled = false; P.lock = null; P.calm = true; P.inv = 1e6; G.cinematic = true; ui.cinematic(true); ui.letterbox(true);
    // (Owner, 6 Dec 2026: show it being lit.) Close under the head of the tower: sparks in the iron basket, a small flame, and it
    // climbs to the full fire in a couple of seconds. Then the wide.
    { const [bx, bz] = L.front.beacon, y = L.front.top + 9.45, p = new T.Vector3(bx, y + 0.3, bz); cam.shot([bx + 6.0, y - 2.2, bz + 7.0], [bx, y + 0.9, bz], 0, { lens: 0.75 }); cam.shot([bx + 5.4, y - 2.0, bz + 6.3], [bx, y + 1.3, bz], 5, { lens: 0.75 });
      await d.wait(0.9); for (let i = 0; i < 3; i++) { FX.sparks.emit(p, 7, 2.2, 0xffb060, 0.7, { up: 1.5 }); await d.wait(0.28); }
      L.front.light(true, 0.06); SFX.flame(); await d.tween(2.4, (u) => L.front.light(true, 0.06 + 0.94 * u * u)); await d.wait(0.6); }
    SFX.boom(); G.shake = 0.2; for (const e of G.enemies) e.flee(); actOne(); preloadMusic('watch'); // the picket's track, for the night that follows
    // (audit) one wide, low and well back: the fire catching against the dusk at the top of the frame, and across the bottom of it the raiders running
    { const [bx, bz] = L.front.beacon, mx = (P.pos.x + bx) / 2, mz = (P.pos.z + bz) / 2, a = Math.atan2(bx - P.pos.x, bz - P.pos.z), dx = Math.sin(a), dz = Math.cos(a), at = (k, y) => { const x = P.pos.x - dx * k + dz * 3, z = P.pos.z - dz * k - dx * 3; let h = L.height(x, z); for (let i = 1; i <= 12; i++) h = Math.max(h, L.height(x + (P.pos.x - x) * i / 12, z + (P.pos.z - z) * i / 12)); return [x, h + y, z]; };
      cam.shot(at(15, 1.5), [mx, L.front.top * 0.55, mz], 0, { lens: 1.25 }); cam.shot(at(13.5, 1.5), [mx, L.front.top * 0.6, mz], 7, { lens: 1.25 }); }
    await d.wait(4.2); rallyAll(); G.freezeAI = true;
    ui.fade(1, 0.6); await d.wait(0.7); ui.letterbox(false);
    MARKS[0] = [hale, 1.8, 2.9]; MARKS[1] = [brann, 2.9, 4.0]; // (after the fire Hale and Brann stand where Wren was)
    toMarks(); boy.lookY = 0; boy.lookP = -0.5; corp.lookY = 0; corp.lookP = -0.3; // (both looking up at it)
    // from low beside the boy, up the rock to the fire on the tower
    { const [bx, bz] = L.front.beacon; cam.shot(c3(1.9, 1.5, 0.5), [bx, L.front.top + 8, bz], 0, { lens: 0.85 }); cam.shot(c3(1.85, 1.45, 0.55), [bx, L.front.top + 8.5, bz], 8, { lens: 0.85 }); }
    ui.fade(0, 0.8); await d.wait(1.6);
    await pass(d, 'Corporal', "It's burning. The company will have seen it.");
    CORP(); turnHead(corp, P, 0.8, 0); turnHead(boy, corp, 0.7, -0.1); await d.wait(0.4);
    // (Owner, 15 Dec 2026: the credit after the fire, Hale's "That was him, Corporal", the shot of him turned from it and "I'll be
    // telling the captain about you", talked like a win while the man saying it is bleeding to death; cut. The corporal says only that
    // they are all going home, to him, and the boy, pressing the wound, says what everyone can see: not him. The thanks is at the trough.)
    await pass(d, 'Corporal', 'Everyone under this rock is walking home.');
    await d.wait(0.7);
    KID(); shove(); turnHead(boy, corp, 0.35, -0.15);
    await pass(d, 'Corin', "You're not walking anywhere. You've bled through it again.");
    // he has the boy get him up: the boy lets go, stands, gets in under his arm and takes the weight; the corporal leans forward off the rock
    CORP(); turnHead(corp, boy, 0.6, 0.1);
    pass(d, 'Corporal', "Help me up, runner. ...Slowly. It's a long walk to the well.").catch(() => {});
    await d.wait(1.0); boy.work = null; boy.lookY = 0; boy.lookP = 0; boy.stop(0.9); await d.wait(1.0);
    corp.play(C(0.1, [0, HAUL]), 1.4); await d.wait(1.4); // he puts his arm out to the boy
    boy.work = { kind: 'lift', t0: G.time }; await d.wait(0.8); // who bends in under it, and heaves as it goes dark
    ui.fade(1, 1.8); await d.wait(2.0); P.inv = 0;
  },
});

// 'picket' (story, 16 Nov 2026; docs/story.md, "After the beacon"): the night after, back at the well. The corporal is dying
// of the beacon wound, propped against the trough in the fire's light; he gives his kid brother to the man who held the rock.
// Then the morning: the boy at the stakes, looking north, and neither of them wanting the other. No fighting. He can walk up
// to Hale, Brann and Wren, who each say a line (this is where they start to be people to him). All lines are drafts.
// ---- Teaching Corin (owner, 28 Nov 2026: the player learns a move by teaching it to Corin, which builds the mentorship, so that
// losing him costs more). A lesson: the move's name, an objective that says what to show him, a hint with the buttons, and the
// player does it on a drill partner, one of the line with blunted steel (TYPES.drill*, Enemy.puppet, G.blunt), or on Corin himself
// (the same Ally as the squire of the first night, dressed as the boy he is: Ally.wear). After some of them Corin has a go of his
// own, scripted (Ally 'cine'): wrong the first time, now and then, and right in the end. Moves are taught, never unlocked: all of
// them work from the start. The picket's sunrise teaches the javelin lessons, the night before the tracks north the ones for a crowd.
const drillWith = (kind, title, look, scale, at, face) => { const e = G.spawn(kind, ...at, { spare: true, look, scale }); e.title = title; e.puppet = 'stand'; e.face = face; e.animate(0, G.time); return e; };
// Every lesson opens the same way (owner, 28 Nov 2026: they felt rushed, and unlike each other): the move's name and how it is done,
// held up as a tip with the drill slowed behind it until it has been read (ui.tip); then a breath after it is done.
// The name heads the tip itself (`.mv` in index.html): as a banner it lay behind the tip's own box.
// The flourish on a move the first time it is done (owner, 6 Dec 2026: the waystation's roll and heavy blow had it, the move's name
// in bold white with a gold flash, and no other lesson did): its name as a banner, the gold flash on him, the ring at his feet.
function learned(d, name) { const P = G.player; ui.banner(name, 2.0); ui.hint(''); P.flashCol = [1, 0.8, 0.3]; P.flash = 0.9; shock(P.pos, 2, 0xffe2a0); d.wait(1.1).then(() => { P.flashCol = [1, 0.15, 0.1]; }, () => {}); }
async function teach(d, name, objective, hint, done) { SFX.learn(); ui.objective(objective); ui.tip(`<span class="mv">${name}</span>${hint}`, done); await d.until(done); learned(d, name); await d.wait(1.0); ui.objective(''); }
// Lines that go by themselves, one after another (the banter of a drill: testers skipped it when each line had to be tapped through).
async function banter(d, run) { for (const [who, text, hold] of run) { const dur = hold || 1.3 + text.length * 0.05; ui.say(who, text, dur); await d.wait(dur + 0.25); } ui.hideDialogue(); }
// Run a figure to a point under a script (it sets his velocity, so his legs take real steps), at most `max` seconds.
function runTo(d, c, x, z, sp = 4.2, max = 4) {
  const t0 = G.time, stop = d.every(() => { const dx = x - c.pos.x, dz = z - c.pos.z, l = Math.hypot(dx, dz); if (l < 0.2) { c.vel.set(0, 0, 0); return; } c.face = Math.atan2(dx, dz); c.vel.set((dx / l) * sp, 0, (dz / l) * sp); });
  return d.until(() => Math.hypot(x - c.pos.x, z - c.pos.z) < 0.3 || G.time - t0 > max).then(() => { stop(); c.vel.set(0, 0, 0); }, (e) => { stop(); throw e; });
}
// A shot from beside the line between two figures, with both in it: from whichever side (and at whichever of two distances) has
// the ground clear between the camera and them (on a slope a dune filled the frame) and nothing standing where the camera goes.
// `only` (1 or -1) keeps to one side of the line, so that a run of shots never crosses it; the side picked is returned as `best.s`.
// On a phone held upright (about 35° across) two figures far apart don't fit side by side: the middle of the frame was the empty
// ground between them. There the camera goes behind `a` and a little to the side, and looks down the line past him at `b`, the two
// in depth (owner, 6 Dec 2026: people cut off on phones).
const beside = (a, b, dist = 6.5, h = 2.0, only = 0) => {
  const L = G.level, dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, deep = innerWidth < innerHeight && l / 2 > dist * 0.2;
  const mx = deep ? a.pos.x + ux * l * 0.3 : (a.pos.x + b.pos.x) / 2, mz = deep ? a.pos.z + uz * l * 0.3 : (a.pos.z + b.pos.z) / 2, my = L.height(mx, mz) + 1.0;
  let best = null, bs = -1e9;
  for (const s of only ? [only] : [1, -1]) for (const k of [1, 0.72]) {
    const x = deep ? a.pos.x - ux * 5.0 * k + uz * 1.8 * s : mx + uz * dist * k * s, z = deep ? a.pos.z - uz * 5.0 * k - ux * 1.8 * s : mz - ux * dist * k * s, y = Math.max(L.height(x, z) + (deep ? Math.min(h, 1.8) : h), my + 0.4);
    let clear = 9; for (let u = 0.1; u < 0.95; u += 0.1) clear = Math.min(clear, y + (my - y) * u - L.height(x + (mx - x) * u, z + (mz - z) * u)); // the line of sight over the ground
    const room = OBSTACLES.reduce((m, o) => Math.min(m, Math.hypot(x - o.x, z - o.z) - o.r), 9), sc = Math.min(clear, 1.2) * 4 + Math.min(room, 2.5) + k;
    if (sc > bs) { bs = sc; best = [[x, y, z], [mx, my, mz]]; best.s = s; }
  }
  return best;
};
// Over one figure's shoulder at another (a, b: who; ha: the camera's height above a's ground; hb: the height looked at on b).
// Well back and out to the side, so a big man in armour doesn't fill the frame and hide a boy behind him.
const ots = (a, b, ha = 1.7, hb = 1.5, side = 1) => { // (side -1: over the other shoulder)
  const L = G.level, dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, x = a.pos.x - ux * 2.2 - uz * 1.5 * side, z = a.pos.z - uz * 2.2 + ux * 1.5 * side;
  return [[x, L.height(x, z) + ha, z], [b.pos.x, L.height(b.pos.x, b.pos.z) + hb, b.pos.z]];
};
// ---- Things the picket's story is told with (owner, 6 Dec 2026: show where the boy's shield came from, and what killed his brother).
// Each is a group made in its own frame; G.prop puts it in the world until the next resetWorld.
const KMAT = {}, km = (c) => KMAT[c] || (KMAT[c] = new T.MeshToonMaterial({ color: c }));
// The corporal's buckler and a short sword: copies of the boy's own (LOOKS.lad, on G.corin, who is out of sight in these scenes or
// already wearing it), so that what lies on the grave is what the boy carries from then on. The buckler's face is along +z, its
// top up (so lookAt turns the face to a point); the sword's point is along +y from the grip.
const copyOf = (src, rx, basis) => { const C = G.corin; if (C.lookName !== 'lad') C.wear('lad', BOY_SCALE); const g = new T.Group(), inner = new T.Group();
  for (const ch of src(C.rig).children) if (ch.isMesh) { const m = ch.clone(); m.castShadow = true; inner.add(m); }
  if (basis) inner.setRotationFromMatrix(new T.Matrix4().makeBasis(...basis)); else inner.rotation.x = rx; g.add(inner); return g; };
const buckler = () => copyOf((r) => r.J.shield, 0, [new T.Vector3(0, 0, 1), new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0)]); // (in its joint it faces along x and is long along z)
const shortSword = () => copyOf((r) => r.wTip.parent, -PI / 2); // (in his hand the blade runs along z)
// The corporal's sword, lying along the top of his grave's mound, hilt at the foot and point to the cairn. It is the same short
// sword the boy carries from then on (owner, 6 Dec 2026: the grave's sword looked unlike the one picked up a scene later, and
// went into the dirt): the boy has it, with the buckler, on the pan the same morning.
function graveSword() {
  const f = 0.25, c = Math.cos(f), sn = Math.sin(f), lx = 0.42, x = -4.6 + lx * c, z = -52.4 - lx * sn, g = new T.Group(), s = shortSword();
  s.rotation.x = PI / 2; const flat = new T.Group(); flat.rotation.z = PI / 2; flat.add(s); g.add(flat); /* (turned on its flat: it lay on its edge with the guard standing up) */ const [wx, , wz] = fr3(x, 0, z), [mx, , mz] = fr3(-4.6, 0, -52.4);
  g.position.set(wx, Math.max(G.level.height(mx, mz), G.level.height(wx, wz)) + 0.37, wz); g.rotation.y = Math.atan2(-c, sn); return g;
}
// A prop moved, eased, from where it stands to a place that may move as it goes (a hand, a joint): `to(p, q, s)` fills the place
// each frame. The prop must hang in the scene (its transform is the world's).
const glide = (d, o, to, dur) => { const p0 = o.position.clone(), q0 = o.quaternion.clone(), s0 = o.scale.clone(), p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3(1, 1, 1);
  return d.tween(dur, (u) => { const k = u * u * (3 - 2 * u); to(p, q, s); o.position.lerpVectors(p0, p, k); o.quaternion.slerpQuaternions(q0, q, k); o.scale.lerpVectors(s0, s, k); }).catch(() => {}); };
// a place that stays put
const rest = (pos, quat) => (p, q, s) => { p.copy(pos); q.copy(quat); s.set(1, 1, 1); };
// where a copyOf() prop must be for its meshes to lie exactly on the rig's own in joint j (the copy's inner group undoes the joint's basis)
const onJoint = (j, o) => { const inv = new T.Matrix4(), m = new T.Matrix4(); o.children[0].updateMatrix(); inv.copy(o.children[0].matrix).invert();
  return (p, q, s) => { j.updateWorldMatrix(true, false); m.multiplyMatrices(j.matrixWorld, inv).decompose(p, q, s); }; };
// A javelin snapped in two, lying where it was pulled out of him (the beacon, and by the trough the night he dies).
function snapped(x, z, yaw, blood = false) {
  const g = new T.Group(), wood = km(0x6e4e30), y = G.level.height(x, z) + 0.025;
  const a = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 0.62, 6), wood); a.rotation.x = PI / 2; a.position.z = 0.31;
  const head = new T.Mesh(new T.ConeGeometry(0.034, 0.2, 4), km(blood ? 0x4a1a16 : 0x8a8c92)); head.rotation.x = PI / 2; head.position.z = 0.72;
  const b = new T.Mesh(new T.CylinderGeometry(0.016, 0.016, 0.9, 6), wood); b.rotation.x = PI / 2; b.position.set(0.16, 0, -0.62); b.rotation.y = 0.5;
  const fl = new T.Mesh(new T.BoxGeometry(0.006, 0.05, 0.14), km(0x8a3226)); fl.position.set(0.39, 0, -0.99); fl.rotation.y = 0.5;
  g.add(a, head, b, fl); g.position.set(x, y, z); g.rotation.y = yaw; g.traverse((m) => { m.castShadow = true; }); return G.prop(g);
}

stage('picket', {
  checkpoint: true,
  async run(d) {
    const P = G.player, L = G.level, FIRE = [6.4, -38.2];
    const loc = (a, n) => [2.85 + 0.92 * a + 0.39 * n, -41.0 - 0.39 * a + 0.92 * n]; // from where the corporal sits: a along the trough, n out from it toward the fire
    const toFire = (x, z) => Math.atan2(FIRE[0] - x, FIRE[1] - z);
    // ---- Direction (owner, 4 Dec 2026: the picket was long, clicky and chattering, and didn't mourn; "say more with less").
    // Nobody passes a remark tonight or this morning: the company are people here by what they do (Hale's head follows him in,
    // Brann won't look up, Wren on her knees at her hands). The corporal says four things. He dies on screen, without a word: the
    // music goes out, there is only the fire, and the two standing over him bow their heads.
    const take = () => { P.controlEnabled = false; P.lock = null; P.calm = true; G.cinematic = true; ui.cinematic(true); ui.objective(''); L.marker(null); ui.hideDialogue(); };
    const give = () => { G.cinematic = false; ui.cinematic(false); ui.letterbox(false); P.calm = false; cam.behind(); P.controlEnabled = true; };
    const sit = (look, x, z, scale, name, kind, turn, seed) => { const e = new Extra(look, ...fr(x, z), toFire(x, z) + turn, { scale, name }); e.unbound = true; e.play(C(0.1, [0, SEAT(scale, kind)]), 0.01); e.live = { k: 0.7, seed }; return e; };
    const at = (e, who) => { e.lookY = clamp(wrap(e.angleTo(who) - e.face), -0.9, 0.9); }; // a seated one turns his head, not his body
    const eye = (c, h = 1.45) => [c.pos.x, c.pos.y + h, c.pos.z], c3 = (a, n, y) => { const [x, z] = loc(a, n); return fr3(x, y, z); };
    const tall = innerWidth < innerHeight; // (a phone held upright sees about 35° across: the night's set-ups and the grave's two-shot have their own framing there)

    // ---- the night
    ui.fade(1, 0); G.resetWorld({ site: 'front', sky: 'night', look: 'ranker', player: [...fr(3.6, -23.5), PI], corin: null, quiet: true }); G.carry = null; G.freezeAI = true; take(); ui.letterbox(true);
    L.front.light(true, 0.6); // the beacon they lit, still burning on its rock in the north
    playMusic('watch', { cross: 3, fade: 3 }); // (owner, Nov 2026) "A Brother's Final Watch", from the walk in to the corporal, through his death and the morning; loops
    const corp = new Extra({ ...OFF, ...BRO }, ...fr(...loc(0, 0)), 0.4); corp.unbound = true; corp.play(C(0.1, [0, PZ.sit]), 0.01); // against the trough, facing the fire
    blood(new T.Vector3(corp.pos.x, corp.pos.y + 0.25, corp.pos.z), new T.Vector3(Math.sin(0.4), 0, Math.cos(0.4)), 1, true); // (owner left it to me, 6 Dec 2026: yes, a dark pool under him: the wound is why this scene exists)
    snapped(...fr(...loc(0.55, 0.8)), 1.4, true); // and the javelin that made it, snapped, by the pool
    const boy = new Extra(BOY, ...fr(...loc(0.95, 0.25)), 0, { scale: BOY_SCALE, name: 'CORIN' }); boy.unbound = true; boy.face = boy.angleTo(corp); boy.play(C(0.1, [0, PRESS]), 0.01);
    boy.work = { kind: 'press', t0: G.time - 3 }; boy.lookP = 0.25; // (he has been pressing on the wound since the rock: the same hands as the beacon's)
    const sgt = new Extra(TYPES.sergeant.look, ...fr(...loc(-2.4, 2.1)), 0, { scale: TYPES.sergeant.scale }); sgt.face = sgt.angleTo(corp); sgt.lookP = 0.2;
    camp(d, 'night'); // the lookout, and one who can't sleep; no lines tonight
    const fh = sit(SQ('hale', OFF), 7.96, -37.2, SC('hale'), 'HALE', 'lean', 0.18, 1.3), fb = sit(SQ('brann', OFF), 8.24, -38.0, SC('brann'), 'BRANN', 'clasp', -0.22, 4.1);
    fb.lookP = 0.3; // (he doesn't look up)
    const wren = new Extra(SQ('wren', OFF), ...fr(6.5, -40.0), toFire(6.5, -40.0) - 0.5, { scale: SC('wren'), name: 'WREN' }); // on her knees, apart, at her hands
    wren.unbound = true; wren.play(C(0.1, [0, pose({ spine: [0.3], neck: [0.3], shL: [-0.55, 0, -0.4], elL: [-1.3], shR: [-0.55, 0, 0.4], elR: [-1.3], haR: [0.6] }, PZ.kneelBy)]), 0.01); wren.live = { k: 1.2, seed: 3.4 };
    const heads = d.every(() => { if (P.dist(fh) < 6) at(fh, P); else fh.lookY *= 0.97; }); // Hale's head follows him as he goes by
    // One take: down out of the dark over the stakes, across the sleeping picket to the trough, and in behind him.
    cam.shot(fr3(1.4, 6.2, -14.0), fr3(3.0, 0.6, -41.0)); cam.shot(fr3(3.9, 2.3, -20.6), fr3(3.0, 0.9, -41.0), 10); ui.fade(0, 3.0);
    await d.wait(9.4); give(); // the bars go as he is handed over
    ui.objective('Go to the corporal'); L.goal(corp.pos.x, corp.pos.z); // (the HUD's pointer only; quiet: no flash)
    await d.until(() => P.dist(corp) < 2.6);
    L.marker(null); await settled(d, 1); take(); ui.letterbox(true); heads();
    // (owner, 6 Dec 2026: the lines before the death were six taps, and the boy only knelt. Now they go by on their own, and the
    // boy is at the wound the whole time: he looks up at whoever comes or speaks, shakes his head at "fourteen", leans into the wound
    // when he talks back, and when his brother goes he shoves at him, and stops, and bows over him.)
    const turnHead = (e, to, dur = 0.5, p = e.lookP) => { const y0 = e.lookY, p0 = e.lookP, y1 = to == null ? 0 : clamp(wrap(e.angleTo(to) - e.face), -1.1, 1.1); return d.tween(dur, (u) => { const k = u * u * (3 - 2 * u); e.lookY = lerp(y0, y1, k); e.lookP = lerp(p0, p, k); }).catch(() => {}); }; // (an Extra's head is applied as set: tween it)
    const shove = () => { boy.work = { kind: 'press', t0: G.time }; };
    const no = (e, dur = 1.1) => { const y0 = e.lookY; return d.tween(dur, (u) => { e.lookY = y0 + 0.2 * Math.sin(u * PI * 4) * (1 - u); }).catch(() => {}); };
    turnHead(boy, P, 0.7, -0.05); d.wait(2.2).then(() => turnHead(boy, null, 0.9, 0.25), () => {}); // the boy looks up at who has come, and back down to his hands
    await stroll(d, ...fr(...loc(-0.85, 1.75)), 1.6, 5); await turnTo(d, P, P.angleTo(corp), 0.4); // (at his right hand: the boy is at his left, and the front is left open for the camera)
    // four set-ups, held: the three of them from along the trough; the corporal close; the boy; and up at him from the corporal
    P.state = 'cine'; P.noLayer = true; P.play(C(0.1, [0, PZ.kneelBy]), 0.9); await d.wait(1.0); // down on one knee at his side, at his height
    const WIDE = () => { if (tall) { cam.shot(c3(-0.15, 4.6, 1.25), c3(-0.05, 0.6, 0.7), 0, { lens: 1.0 }); cam.shot(c3(-0.15, 4.4, 1.22), c3(-0.05, 0.6, 0.7), 12, { lens: 0.96 }); return; } // (upright: from out front, all three across it)
      cam.shot(c3(1.4, 3.4, 1.0), c3(-0.2, 0.6, 0.85), 0, { lens: 0.8 }); cam.shot(c3(1.3, 3.1, 0.98), c3(-0.2, 0.6, 0.85), 12, { lens: 0.75 }); };
    const CORP = () => { cam.shot(c3(0.9, 1.5, 0.85), eye(corp, 0.78), 0, { lens: 0.8 }); cam.shot(c3(0.85, 1.4, 0.84), eye(corp, 0.78), 8, { lens: 0.76 }); };
    const KID = () => { if (tall) { cam.shot(c3(0.3, 2.3, 0.85), c3(0.85, 0.3, 0.65), 0, { lens: 1.0 }); cam.shot(c3(0.32, 2.2, 0.83), c3(0.85, 0.3, 0.65), 7, { lens: 0.96 }); return; } // (upright: further out, from the open ground before them: the near one only had his arm)
      cam.shot(c3(-0.15, 1.35, 0.78), c3(0.95, 0.25, 0.74), 0, { lens: 0.8 }); cam.shot(c3(-0.1, 1.3, 0.76), c3(0.95, 0.25, 0.74), 7, { lens: 0.76 }); }; // (from his brother's open side, at the boy's eye level: from behind him all we had was his back)
    const HIM = () => { cam.shot(c3(0.05, 0.25, 0.7), eye(P, 1.0), 0, { lens: 0.8 }); cam.shot(c3(0.08, 0.3, 0.68), eye(P, 1.0), 7, { lens: 0.76 }); };
    WIDE(); await d.wait(1.8);
    corp.play(C(0.1, [0, PZ.sitUp]), 1.2); await d.wait(1.0);
    await pass(d, 'Corporal', '...There he is.', () => turnHead(boy, corp, 0.6, -0.2)); // (the boy's head comes up at his brother's voice)
    CORP(); turnHead(corp, boy, 0.9); turnHead(boy, null, 1.0, 0.2); await d.wait(1.4); // he looks at the boy before he says it
    await pass(d, 'Corporal', "He's fourteen. He told them sixteen to follow me out here.");
    KID(); await turnHead(boy, corp, 0.4, -0.18); no(boy); await d.wait(0.7); shove(); // up at his brother's face, shaking his head
    await pass(d, 'Corin', "Don't. Don't say it like it's done.");
    CORP(); turnHead(corp, P, 0.8); turnHead(boy, P, 0.7, -0.1); await d.wait(0.9); // and both of them look at him (owner: the line on the one who says it)
    await pass(d, 'Corporal', 'You kept us alive on that rock.');
    await d.wait(0.4);
    await pass(d, 'Corporal', 'Keep him alive.');
    HIM(); await d.wait(1.6); // then on him, and nothing, then:
    await pass(d, ME, '...As long as I can.');
    KID(); turnHead(boy, corp, 0.6, -0.15); await d.wait(0.5); shove(); await d.wait(0.6); // back to his brother, his weight in his hands
    await pass(d, 'Corin', 'I want you to get up.');
    // the death, without a word: his hand finds the boy's, and lets go. One clip, one breath: no seam between the reach and the fall.
    if (tall) { cam.shot(c3(0.55, 3.0, 0.9), c3(0.45, 0.15, 0.6), 0, { lens: 1.0 }); cam.shot(c3(0.55, 2.8, 0.86), c3(0.45, 0.15, 0.6), 10, { lens: 0.95 }); } else // (upright: square on to the two of them, the hand between)
    cam.shot(c3(1.15, 2.7, 0.78), c3(0.5, 0.15, 0.62), 0, { lens: 0.8 }); if (!tall) cam.shot(c3(1.1, 2.45, 0.74), c3(0.5, 0.15, 0.62), 10, { lens: 0.74 }); // from in front of the boy's side: the hero kneels just out of it
    { const sg = new Float32Array(REACH.length); for (let i = 0; i < sg.length; i++) sg[i] = (REACH[i] + PZ.sitDead[i]) / 2; // halfway down: he starts to go (easing in), then settles (easing out) at the same speed
      corp.play(C(8.2, [0, REACH], [3.4, REACH], [5.4, sg, 'i'], [8.2, PZ.sitDead, 'o']), 1.8); }
    turnHead(corp, boy, 1.6); // the head comes round to the boy with the hand
    boy.work = null; turnHead(boy, corp, 0.9, -0.28); // the boy goes still under it, and looks up at his face
    await d.wait(3.2);
    musicVol(0.07, 3.5); // and the music all but goes out with him: the fire, and almost nothing else
    turnHead(corp, null, 3.4); // and goes, as the body does
    await d.wait(1.2); boy.work = { kind: 'shake', t0: G.time }; // the boy shoves at him: get up
    await d.wait(3.6); boy.work = null; boy.play(C(0.1, [0, BOWED]), 2.2); turnHead(boy, null, 2.4, 0.5); // and stops, and bows over him, his hands still on the wound
    await d.wait(2.4);
    // (owner, 12 Dec 2026: the men getting up off the log one at a time held the scene long after the death.) Only the two who
    // stand over him: from behind the trough, high, over the boy and his brother, at the two of them facing it with the fire
    // beyond, the yard hand on his knee and the sergeant behind him bow their heads, the music starts back, and it fades. (From
    // the corporal's side the yard hand's helm filled the frame; from along the trough they were backs.) Upright, on the two.
    if (tall) { cam.shot(c3(-0.6, -2.2, 2.1), c3(-1.25, 1.9, 1.15), 0, { lens: 1.06 }); cam.shot(c3(-0.6, -2.0, 2.05), c3(-1.25, 1.9, 1.15), 8, { lens: 1.03 }); }
    else { cam.shot(c3(-0.4, -2.2, 2.2), c3(-0.3, 1.6, 0.95), 0, { lens: 0.8 }); cam.shot(c3(-0.4, -2.0, 2.15), c3(-0.3, 1.6, 0.97), 8, { lens: 0.77 }); }
    G.beat = 'bow'; await d.wait(0.6);
    P.lookP = 0.5; await d.wait(0.5); turnHead(sgt, corp, 1.8, 0.6); musicVol(1, 9, true); // (it is still coming in under the fade, and runs on into the morning)
    await d.wait(3.0); ui.fade(1, 2.4); await d.wait(2.8); P.lookP = 0; P.noLayer = false; P.state = 'loco'; // "A Brother's Final Watch" runs on into the morning

    // ---- the morning: the grave, and the boy gone up the rise
    const GR = (lx, lz) => [-4.6 + lx * Math.cos(0.25) + lz * Math.sin(0.25), -52.4 - lx * Math.sin(0.25) + lz * Math.cos(0.25)]; // the grave's own frame (front.js): along it, and out from its side
    G.resetWorld({ site: 'front', sky: 'morning', look: 'ranker', player: [...fr(...GR(0.2, 1.45)), PI + 0.25], corin: null, quiet: true }); G.freezeAI = true; take(); ui.letterbox(true);
    L.front.light(true, 0.16); // burnt low on its rock, still smoking
    // On the grave, his sword, and his buckler against the cairn (owner, 6 Dec 2026). The boy has both on the pan, after the crest:
    // that is where his come from (owner, 12 Dec 2026: the scene of him taking them up was cut for pace; the fade covers it).
    G.prop(graveSword()); { const bk = G.prop(buckler()), [bx, bz] = GR(-1.08, -0.5), [tx, tz] = GR(0.9, -2.6); bk.position.set(...fr3(bx, 0.3, bz)); bk.lookAt(...fr3(tx, 1.9, tz)); }
    const sg = new Extra(TYPES.sergeant.look, ...fr(...GR(-1.25, 1.4)), PI + 0.4, { scale: TYPES.sergeant.scale }); sg.lookP = 0.3;
    // (owner, 16 Nov 2026: he should be some way off, and found.) Out past the stakes, at the top of the rise, sitting, looking north to the beacon.
    const K = [9.0, -12.0], kid = new Extra(BOY, ...fr(...K), 0.17, { scale: BOY_SCALE, name: 'CORIN' }); kid.unbound = true; kid.play(C(0.1, [0, GSEAT(BOY_SCALE, 'hug')]), 0.01); kid.lookP = -0.15; kid.live = { k: 0.5, seed: 6.2 };
    L.front.camp({ grave: true }); camp(d, 'day'); // the camp goes about its morning, and nobody says anything to him
    { const [a, b] = tall ? GR(-0.45, -2.2) : GR(0.5, -2.0), [c, e] = tall ? GR(-0.5, 1.35) : GR(-0.4, 1.2), k = tall ? 1.1 : 0.8; cam.shot(fr3(a, 0.5, b), fr3(c, 1.1, e), 0, { lens: k }); cam.shot(fr3(a, 0.62, b), fr3(c, 1.15, e), 12, { lens: k * 0.95 }); } // (upright: square on and wider, or the sergeant was cut in half) // low, past the cairn and his helm, up at the two of them
    ui.fade(0, 2.6); await d.wait(2.9); // (owner, 12 Dec 2026: the three lines stay; the air round them is cut)
    // (owner, 6 Dec 2026: nothing after the death waits for a tap, as nothing before it does)
    await pass(d, 'Sergeant', "The boy's yours now."); await d.wait(0.6); await pass(d, ME, "I don't know what I can give him."); await pass(d, 'Sergeant', "He isn't asking for anything.");
    // he doesn't say where: he looks, and we see
    await d.wait(0.4); sg.lookP = -0.05; sg.faceTo = sg.angleTo(kid); await d.wait(1.2);
    cam.shot(fr3(0.5, 4.2, -46.0), eye(kid, 0.5), 0, { lens: 0.26 }); cam.shot(fr3(0.5, 4.2, -46.0), eye(kid, 0.6), 6, { lens: 0.24 }); // on the long lens, up through the camp to a small figure on the crest
    await d.wait(3.6);
    give(); ui.objective('Find Corin'); L.goal(...fr(...K)); // the HUD's pointer after 20 s, as everywhere (friends' note); the beam still waits 40
    { const t0 = G.time; let shown = false; const late = d.every(() => { if (!shown && G.time - t0 > 40) { shown = true; L.marker(...fr(...K)); } });
      await d.until(() => P.dist(kid) < 3.2); late(); }
    await settled(d, 1); take(); ui.letterbox(true);
    // he sits down beside him, and they look at the beacon
    const kf = kid.face, sx = Math.sin(kf), cz = Math.cos(kf), SP = [kid.pos.x - cz * 1.15, kid.pos.z + sx * 1.15];
    await stroll(d, ...SP, 1.4, 5); await turnTo(d, P, kf, 0.5);
    P.state = 'cine'; P.noLayer = true; P.play(C(0.1, [0, GSEAT(1, 'rest')]), 1.4); await d.wait(1.6);
    const BX = L.front.beacon[0], BZ = L.front.beacon[1], MX = (kid.pos.x + SP[0]) / 2, MZ = (kid.pos.z + SP[1]) / 2, MY = L.height(MX, MZ), bd = Math.hypot(BX - MX, BZ - MZ), ux = (BX - MX) / bd, uz = (BZ - MZ) / bd;
    const rear = () => [MX - ux * 6.5, Math.max(L.height(MX - ux * 6.5, MZ - uz * 6.5), MY) + 1.9, MZ - uz * 6.5], ahead = [MX + ux * 30, rear()[1] - 2.6, MZ + uz * 30]; // behind the two of them, along the line to the beacon
    cam.shot(rear(), ahead, 0, { lens: 1.0 }); { const b = rear(); cam.shot([b[0] - ux * 0.9, b[1] + 0.15, b[2] - uz * 0.9], ahead, 14, { lens: 1.0 }); } // two small figures, and the fire his brother died to keep lit
    await d.wait(3.0);
    await pass(d, 'Corin', "I'll do what you tell me. Because he asked.");
    await d.wait(2.0);
    await pass(d, 'Corin', '...He was better than you.'); await d.wait(0.8); await pass(d, ME, 'He was.');
    // (owner, 12 Dec 2026: from here the boy got up, gave him the water line and left him sitting; then a fade, the next sunrise at
    // the well, the kit laid down and taken up, and the walk out: minutes before anything happened. Now the crest goes straight into
    // it, on the same held shot: he answers the promise with the first thing he tells him, the boy asks for javelins without taking
    // his eyes off the beacon, and the man gets up and goes down the rise, and the boy after him. The first lesson opens on the pan.)
    await d.wait(1.6); P.lookY = clamp(wrap(P.angleTo(kid) - P.face), -0.9, 0.9); P.lookP = 0.15; await d.wait(0.7); // (his head comes round to the boy)
    await pass(d, ME, "If I'm going to keep you alive, you need to learn to defend yourself.");
    await d.wait(1.0); await pass(d, 'Corin', '...Then teach me javelins.'); await d.wait(0.5); await pass(d, 'Corin', "That's what killed him.");
    await d.wait(0.8); P.lookY = 0; P.lookP = 0; P.stop(1.2); await d.wait(1.3); P.noLayer = false; P.state = 'loco'; // up
    { const a = P.angleTo(kid); P.lookY = clamp(wrap(a - P.face), -0.9, 0.9); P.lookP = 0.35; } await d.wait(0.5); // down at him
    await pass(d, ME, 'Follow me.');
    // He goes back down the rise past the lens on his own side, and the boy looks round after him, gets up and goes after him; the
    // camera gives ground ahead of them. (Owner, 12 Dec 2026: he stopped short before the fade: it should go with them walking.
    // His mark is well beyond where the fade ends, and the boy is on his way before it starts.)
    { const px = -uz, pz = ux, s = Math.sign((SP[0] - kid.pos.x) * px + (SP[1] - kid.pos.z) * pz) || 1, b = rear(); P.lookY = 0; P.lookP = 0;
      stroll(d, SP[0] - ux * 14 + px * s * 2.4, SP[1] - uz * 14 + pz * s * 2.4, 1.4, 14).catch(() => {});
      cam.shot([b[0] - ux * 5.5, b[1] + 0.9, b[2] - uz * 5.5], ahead, 6.5, { lens: 1.0 }); // (3.5 m back, he was cropped at the frame's edge as it faded)
      await d.wait(0.9); turnHead(kid, P, 0.8, -0.05); await d.wait(0.9); kid.live = null; kid.stop(0.9); await d.wait(0.9);
      kid.lookY = 0; kid.lookP = 0; kid.go(kid.pos.x - ux * 13 + px * s * 1.2, kid.pos.z - uz * 13 + pz * s * 1.2, 1.5); }
    await d.wait(1.0); stopMusic(4); ui.fade(1, 2.2); await d.wait(2.6); P.walk = null; // (his brother's music goes out with the scene)
  },
});

// 'lesson' ("the first lesson"; split off the picket, owner, 6 Dec 2026: the picket was getting long). The javelin drill on the
// pan, the morning of the burial, straight on from the crest. Its own chapter: the grief ends with the picket, this is the boy
// starting to learn, and a retry or a chapter pick starts here instead of replaying the corporal's death.
stage('lesson', {
  checkpoint: true,
  async run(d) {
    const P = G.player, L = G.level, tall = innerWidth < innerHeight; ui.fade(1, 0);
    const take = () => { P.controlEnabled = false; P.lock = null; P.calm = true; G.cinematic = true; ui.cinematic(true); ui.objective(''); L.marker(null); ui.hideDialogue(); };

    // ---- the same morning, out on the pan past the stakes (owner, 28 Nov 2026: the player learns by teaching Corin). Until 12 Dec
    // 2026 it opened on the next sunrise at the well: he laid the corporal's buckler and a short sword on its stones, the boy came for
    // water and found them, and they walked out past the stakes in play (owner: from the corporal's death it was minutes before
    // anything happened). Now the crest ends on "Follow me.", and this opens on the two of them coming out to Hale and Brann, the boy
    // with his brother's buckler and sword from the grave (the fade covers where he got them). He tells them what the boy wants; they
    // look at each other, and nod. Then every lesson there is, one after another (owner, 18 Dec 2026): three with javelins, on Hale;
    // two with the sword, on Hale's cut and round Brann's shield; two for a crowd, through that shield and, with both of them coming at him, one off his feet. The player does each; the boy looks
    // on, and has no go of his own. Whenever the two of them are in a scene the man's eyes are on the boy. It ends on the one
    // laugh of the morning, the boy's, "Go fetch the water.", and the boy's nod. All lines are drafts.
    G.resetWorld({ site: 'front', sky: 'morning', look: 'ranker', player: [...fr(4.6, -29.4), -0.55], corin: null, quiet: true }); G.freezeAI = true; take();
    L.front.light(true, 0.16); // (the beacon burnt low on its rock, still smoking, as from the crest)
    L.front.camp({ grave: true }); camp(d, 'day'); // the camp about its morning behind them
    const giveS = (yaw) => { G.cinematic = false; ui.cinematic(false); ui.letterbox(false); P.calm = false; cam.behind(yaw ?? null, 0.9); P.controlEnabled = true; }; // (eased: a hand-over in this scene never jumps)
    // the boy at his shoulder, his brother's buckler on his arm and the short sword at his side
    const lad = new Extra(LOOKS.lad, ...fr(3.4, -30.0), -0.55, { scale: BOY_SCALE, name: 'CORIN' });
    // Hale and Brann, already out on the pan (Hale as he will stand there: the drill's look, his javelins)
    const HALE = SQ('hale', TYPES.drill.look), hl = new Extra(HALE, ...fr(2.4, -23.6), PI + 0.25, { scale: SC('hale'), name: 'HALE' }), bn = new Extra(SQ('brann', OFF), ...fr(0.1, -23.3), PI - 0.25, { scale: SC('brann'), name: 'BRANN' }); // (together, waiting for them: owner, 10 Dec 2026, the meet is back)
    hl.watch = P; bn.watch = P; // (they have turned to watch the two of them come out)

    // His eyes on whoever `eyes` is (owner, 10 Dec 2026: the yard hand was often not looking at Corin, and it hurt the scene). As an
    // Extra's `watch`: the head keeps on him, and once he is well off to one side (or a little off and standing still) the body comes
    // round after the head, stepping (P.stepRound), a little past him if he is still going. Only while nothing else has the man: no
    // clip, not the player's; walking, only the head, and only when the boy is that way.
    let eyes = null, wheel = false, lead = 0;
    d.every((dt) => {
      if (eyes && P.controlEnabled) look(null); // (his head is his own again when the player has him)
      if (!eyes || P.state !== 'loco') { if (wheel) { wheel = false; P.stepRound = false; } return; }
      const a = P.angleTo(eyes), off = wrap(a - P.face), moving = Math.hypot(eyes.vel.x, eyes.vel.z) > 0.5;
      if (P.walk) { wheel = false; P.stepRound = false; P.lookY = Math.abs(off) < 1.3 ? clamp(off, -0.9, 0.9) : 0; return; }
      if (!wheel && Math.abs(off) > (moving ? 0.6 : 0.3)) { wheel = true; lead = moving ? Math.sign(off) * 0.12 : 0; }
      if (wheel && Math.abs(P.turnTo(a + lead, 2.0, dt)) < 0.04) wheel = false;
      P.stepRound = wheel; P.lookY = clamp(wrap(a - P.face), -0.9, 0.9);
    });
    const look = (who) => { eyes = who; if (!who) { wheel = false; P.stepRound = false; P.lookY = 0; } };
    const pivot = async (to, dur) => { P.stepRound = true; await turnTo(d, P, to, dur); P.stepRound = false; }; // (a turn on the spot, stepping)

    // ---- the two of them waiting. He tells them what the boy wants; they look at each other, and nod. (Owner, 10 Dec 2026: put back.
    // Cut on 8 Dec for length, it left the lesson starting out of nowhere; it is the way into it.) The two come in side on, from the
    // east (only while walking: from there each pair stands one behind the other), already walking as the picture comes up.
    playMusic('well', { cross: 3, fade: 6, over: true, vol: 0.5 }); // quietly; it comes up at the laugh
    G.beat = 'meet'; cam.hold(tall ? fr3(10.5, 1.8, -25.0) : fr3(7.4, 1.6, -25.0), fr3(1.2, 1.1, -25.0), { lens: tall ? 1.1 : 0.85 }); ui.fade(0, 1.8);
    const mid = fr(1.25, -23.45), toMid = (x, z) => Math.atan2(mid[0] - x, mid[1] - z); P.lookY = 0; P.lookP = 0;
    await Promise.all([stroll(d, ...fr(2.9, -26.6), 1.5, 6), (lad.go(...fr(-0.4, -26.8), 1.6, toMid(...fr(-0.4, -26.8))), d.until(() => !lad.to))]);
    await pivot(Math.atan2(mid[0] - P.pos.x, mid[1] - P.pos.z), 0.5);
    // then from behind the two of them, low between their shoulders: Hale and Brann facing the camera, so the look between them reads
    cam.hold(tall ? fr3(1.2, 1.7, -30.2) : fr3(1.2, 1.7, -29.0), fr3(1.25, 1.3, -23.45), { lens: tall ? 0.95 : 0.85 }); await d.wait(0.6); // (the two of them wide apart at the frame's edges, Hale and Brann between)
    await pass(d, ME, 'He wants to learn javelins.');
    // They look at each other: they know what killed his brother. (Owner, 10 Dec 2026: turning only their heads, a quarter turn
    // each, it looked odd.) Each comes most of the way round to the other, stepping (`faceTo`), and the head takes the rest; the
    // head is set against what the turn is still owed (`headY`, which leads it), so it never swings past him.
    hl.watch = null; bn.watch = null;
    const eyeK = { v: 0 }, f0h = hl.face, f0b = bn.face;
    const eyeOn = d.every(() => { for (const [e, o] of [[hl, bn], [bn, hl]]) e.lookY = eyeK.v * (clamp(wrap(e.angleTo(o) - e.face), -1.1, 1.1) - e.headY); });
    hl.faceTo = wrap(f0h + wrap(hl.angleTo(bn) - f0h) * 0.6); await d.wait(0.15); bn.faceTo = wrap(f0b + wrap(bn.angleTo(hl) - f0b) * 0.6);
    await d.tween(0.6, (u) => { eyeK.v = u * u * (3 - 2 * u); }); await d.wait(0.9);
    const nod = (e) => d.tween(0.7, (u) => { e.lookP = 0.3 * Math.sin(PI * u); }); // a nod each
    await Promise.all([nod(hl), d.wait(0.25).then(() => nod(bn))]);
    await d.wait(0.3); hl.faceTo = f0h; bn.faceTo = f0b; await d.tween(0.6, (u) => { eyeK.v = 1 - u * u * (3 - 2 * u); }); eyeOn(); hl.lookY = 0; bn.lookY = 0; await d.wait(0.3);

    // ---- on the pan. The two who will be partners swap for the drill's figures behind the cut (the same looks, standing where they stood).
    const HM = fr(4.6, -19.0), MK = fr(2.2, -26.6);
    const H = drillWith('drill', 'HALE', HALE, SC('hale'), [hl.pos.x, hl.pos.z], hl.face); H.jSp = 13.5; H.hold = true; hl.ok = false; hl.disposed = true; hl.dispose(); G.extras.splice(G.extras.indexOf(hl), 1);
    const Co = G.corin; Co.setVisible(true); Co.wear('lad', BOY_SCALE); Co.place(lad.pos.x, lad.pos.z, lad.face); Co.setMode('cine'); Co.animate(0, G.time); G.spar = true; lad.dispose(); G.extras.splice(G.extras.indexOf(lad), 1);
    bn.watch = null; bn.live = { k: 0.6, seed: 2.2 }; G.blunt = true;
    // (Owner, 18 Dec 2026: Brann paced about at the back all through the first lines until he found his footing. He walked to his
    // place as the others took their marks, and then, watching the corporal, stepped round after him.) He is in his place on the
    // cut, and stands: only his head follows the corporal, eased.
    let bnOn = true; d.every((dt) => { if (bnOn) bn.lookY += (clamp(wrap(bn.angleTo(P) - bn.face), -0.8, 0.8) - bn.lookY) * Math.min(1, 3 * dt); });
    const MSH = beside({ pos: { x: MK[0], z: MK[1] } }, { pos: { x: HM[0], z: HM[1] } }, 9.5, 2.4), MS = MSH.s; // the master: side on to the boy's mark and Hale's, and every shot of the boy's tries on that side
    // Two spots, the same for every lesson (owner, 7 Dec 2026: keep it contained): MK, on the line to Hale, for the corporal, showing
    // the move; WAIT, a little back from it on the far side of the line from the camera, for the boy, watching.
    const WAIT = (() => { const lx = HM[0] - MK[0], lz = HM[1] - MK[1], l = Math.hypot(lx, lz), ux = lx / l, uz = lz / l; return [MK[0] - uz * MS * 2.6 - ux * 0.6, MK[1] + ux * MS * 2.6 - uz * 0.6]; })();
    // Cut on it: Hale walks out to his mark toward the lens, and turns round on it; the camera is over his shoulder there, at the
    // man taking his mark and the boy taking his, both of them coming round to face him. (Owner, 10 Dec 2026: from behind the two of
    // them, Hale walked away from the lens all through the line, his back to us until he got there.) The camera is on the boy's side
    // of the line, so Hale's back never covers him. Brann goes off to the side to watch.
    // (well out to the side: 0.7 m off his line, he stood in the middle of the frame and hid the man; upright, a little nearer the
    // line, so his shoulder is still at the frame's edge)
    // (Owner, 18 Dec 2026: the angle over Hale's shoulder was odd.) Now the master: side on to the line, Hale walking out across
    // the frame to his mark at one end, the two of them taking theirs at the other.
    // (The camera is on the side of the line where the pan is level: on the other the ground climbs a dune, and from up there
    // it looked down on their heads.)
    { const l = Math.hypot(HM[0] - MK[0], HM[1] - MK[1]), ux = (HM[0] - MK[0]) / l, uz = (HM[1] - MK[1]) / l, mx = (MK[0] + HM[0]) / 2, mz = (MK[1] + HM[1]) / 2, ax = (MK[0] + WAIT[0]) / 2, az = (MK[1] + WAIT[1]) / 2;
      const lvl = (g) => L.height(mx - uz * g * 9, mz + ux * g * 9), SD = lvl(1) < lvl(-1) ? 1 : -1; // (the level side, by the ground itself: `MS` is not the same side on an upright screen)
      const at = (bx, bz, dd, al, y) => { const x = bx - uz * SD * dd + ux * al, z = bz + ux * SD * dd + uz * al; return [x, L.height(x, z) + y, z]; };
      if (tall) cam.hold(at(MK[0], MK[1], 5.0, 6.5, 1.8), [ax, L.height(ax, az) + 1.0, az]); // (upright there is no room for the whole line: the two of them taking their marks, from up the line so the boy shows past the man and their faces are to the lens; Hale walks out behind the camera)
      else cam.hold(at(mx, mz, 7.4, 0, 1.6), [mx, L.height(mx, mz) + 1.0, mz]);
      // Brann, in his place on the cut: across the line from the camera and back from the marks, clear of the two of them on either screen
      { const [x, , z] = at(MK[0], MK[1], -5.2, -2.6, 0); bn.to = null; bn.faceTo = null; bn.place(x, z, 0); bn.face = Math.atan2(mx - x, mz - z); bn.vel.set(0, 0, 0); } }
    G.beat = 'why';
    const toHM = (c) => Math.atan2(HM[0] - c.pos.x, HM[1] - c.pos.z), toMK = (c) => Math.atan2(MK[0] - c.pos.x, MK[1] - c.pos.z);
    const onMark = march(d, H, ...HM, 2.3).catch(() => {});
    const hTurn = onMark.then(async () => { H.vel.set(0, 0, 0); H.stepRound = true; await turnTo(d, H, toMK(H), 0.8); H.stepRound = false; });
    await Promise.all([
      stroll(d, ...MK, 1.6, 4).then(() => onMark).then(() => pivot(toHM(P), 0.6)),
      runTo(d, Co, ...WAIT, 2.0, 5).then(async () => { Co.stepRound = true; await turnTo(d, Co, toHM(Co), 0.5); Co.stepRound = false; }),
      onMark.then(() => d.wait(0.5))]);
    // he says what the move is for to the boy, half turned to him, his eyes on him (one line, going by: owner, 7 Dec 2026)
    { const a = toHM(P), off = wrap(P.angleTo(Co) - a); await pivot(wrap(a + off * 0.45), 0.5); P.lookY = clamp(wrap(P.angleTo(Co) - P.face), -0.9, 0.9); }
    await pass(d, ME, "If you're facing a man with a javelin, keep him in front of you. When his arm goes back, move.");
    P.lookY = 0; await Promise.all([hTurn, pivot(toHM(P), 0.5)]); H.vel.set(0, 0, 0); H.home = [...HM];
    Co.setMode('idle'); await d.wait(0.3);
    G.quiet = false; H.hold = false;
    const THROW = TYPES.drill.moves[1];
    let hold = true, gap = 3.0, next = 0, wait = () => false;
    // Hale throws at him every few seconds while a lesson wants it (not while anyone is talking, and not, when `wait` says so)
    d.every(() => { if (hold || G.talking || G.cinematic || !P.controlEnabled || wait()) { next = Math.max(next, G.time + 1.0); return; } if (G.time > next && (H.state === 'chase' || H.state === 'circle')) { H.startMove(THROW); next = G.time + gap; } });
    const javAt = (c) => G.missiles.find((j) => !j.spent && j.at === c);
    const sweep = () => { for (const s of G.stuck) s.t = 0; }; // javelins left lying from the lesson before are gone before the next (owner, 7 Dec 2026: one was still there to throw)
    // (Owner, 18 Dec 2026: the boy's own go after each move is cut, and the sword lessons that for a day were Hale's and Brann's at
    // the black tents are here, shown to the boy: every move, one after another, done by the player with the boy looking on. What
    // a move is for is one line going by, with the corporal still in the player's hands; nobody changes places. The full heavy
    // blow is not taught: the waystation taught the heavy blow.)
    const tell = async (line) => { hold = true; sweep(); await pass(d, ME, line); }; // (Hale throws nothing while it is said)

    // 1. the side roll: out of a javelin's way, keeping the thrower in front of him
    G.freezeAI = false; giveS(); P.lock = H; hold = false; next = G.time + 1.4;
    let rolled = false, plain = false;
    const rollWatch = d.every(() => { if (P.state !== 'roll' || P.aT > 0.05) return; const live = javAt(P) || (H.state === 'wind' && H.mv.throw);
      if (G.time - P.sideT < 0.1) { if (live) rolled = true; } else if (!plain) { plain = true; ui.hint('Stay locked on and roll sideways: hold left or right, then {d}'); } });
    await teach(d, 'SIDE ROLL', "Show Corin: roll out of a javelin's way", 'As his arm goes back, hold left or right and press {d}', () => rolled && (hold = true));
    rollWatch(); hold = true; await d.until(() => !javAt(P) && H.state !== 'wind' && H.state !== 'strike'); await settled(d, 1.2);

    // 2. the parry: knocked down at his feet, and thrown back
    await tell("Sometimes there's nowhere to go. ...Then knock it down, and it's yours."); P.lock = H; gap = 3.4;
    hold = false; next = G.time + 1.0;
    let parried = false, thrown = false, laidT = 0;
    wait = () => { const s = G.stuck.some((x) => Math.hypot(x.at.x - P.pos.x, x.at.z - P.pos.z) < 2.4); if (!s) laidT = 0; else if (!laidT) laidT = G.time; return thrown || P.state === 'jav' || (s && G.time - laidT < 7); }; // (he waits while a javelin lies at the corporal's feet, so there is time to pick it up, and while it is being picked up and thrown: owner, 7 Dec 2026, he wound up one more as it came back at him)
    const offP = G.on((k, e) => { if (k === 'javParried') parried = true; else if (k === 'throwback' && parried) thrown = true; });
    const H2 = 'Now pick it up and throw it back: {t}';
    const pHint = d.every(() => { if (parried && !thrown && ui._hint !== H2) ui.hint(H2); });
    // (owner, 12 Dec 2026: PARRY came up only after the throw back, which was confusing) its banner comes on the parry itself; the
    // throw back is a step of its own, with its own objective and banner
    await teach(d, 'PARRY', 'Show Corin: knock a javelin down', 'When it is a step away, press and hold {b} to knock it down at your feet', () => parried);
    ui.objective('Show Corin: throw it back'); await d.until(() => thrown); hold = true; learned(d, 'THROW BACK'); await d.wait(1.0); ui.objective('');
    pHint(); hold = true; wait = () => false; await d.until(() => !G.missiles.some((j) => j.friendly && !j.spent)); offP(); await settled(d, 1.2);

    // 3. the leaping cut: running a thrower down, who gives ground (he backs off within his ring as the corporal comes)
    let leapt = false; const offL = G.on((k, e) => { if (k === 'landed' && e.enemy === H && e.atk.key === 'sa') leapt = true; });
    await tell('A thrower wants distance. Never give him any.'); P.lock = null; H.puppet = 'back'; H.home = [...HM];
    await teach(d, 'LEAPING CUT', "Show Corin: run a thrower down before he's ready", 'Without locking on, run straight at him and strike ({l}) on the run', () => leapt);
    offL(); H.puppet = 'stand'; G.taughtJav = true; await settled(d, 1.2);

    // ---- the sword. Out to black for a second and back (owner, 18 Dec 2026: a reset, not a cut straight to it): the corporal back
    // on his mark, and Hale and Brann side by side in front of him, facing him, Hale with his javelins put down and Brann with a
    // shield. The boy stays where he has watched from all along (owner, 18 Dec 2026: he only watches; every move is shown on Hale
    // or Brann). First the two of them as themselves (Ally sparring): Hale's cut turned, and round Brann's shield.
    await d.wait(1.4); take(); ui.letterbox(false); hold = true; ui.fade(1, 0.5); await d.wait(0.9); sweep(); // (the wait: the move's banner has faded first)
    const LN = Math.hypot(HM[0] - MK[0], HM[1] - MK[1]), UX = (HM[0] - MK[0]) / LN, UZ = (HM[1] - MK[1]) / LN, NX = -UZ * MS, NZ = UX * MS; // (U: up the line to Hale's old mark; N: across it, away from the master's side)
    const onPan = (u, n) => [MK[0] + UX * u + NX * n, MK[1] + UZ * u + NZ * n], pan3 = (u, n, y) => { const [x, z] = onPan(u, n); return [x, L.height(x, z) + y, z]; };
    const HA = onPan(3.6, -1.1), BA = onPan(3.6, 1.1), back = Math.atan2(-UX, -UZ); // their two marks: side by side, a sword's reach and a half in front of his
    const onMarks = () => { P.place(...MK, Math.atan2(UX, UZ)); P.state = 'loco'; P.stop(0.1); P.lookY = P.lookP = 0; P.vel.set(0, 0, 0); P.pos.y = L.height(P.pos.x, P.pos.z); };
    // the shot for both resets: from behind the corporal's shoulder on the master's side, the two of them facing the lens, the boy beyond
    const both = () => { if (tall) cam.shot(pan3(-3.6, -2.6, 2.3), pan3(3.6, 0, 1.0), 0, { lens: 1.15 }); else cam.shot(pan3(-2.8, -2.4, 1.9), pan3(3.6, 0.2, 1.1)); };
    onMarks();
    H.hold = true; H.setVisible(false); H.gone = true; bnOn = false; bn.dispose(); G.extras.splice(G.extras.indexOf(bn), 1);
    const Ha = G.enlist({ soldier: true, name: 'HALE', look: SQ('hale', TYPES.drillman.look), scale: SC('hale'), slot: [0, 0], at: [...HA, back] });
    const Ba = G.enlist({ soldier: true, name: 'BRANN', look: SQ('brann', TYPES.drillshield.look), scale: SC('brann'), slot: [0, 0], at: [...BA, back] });
    for (const a of [Ha, Ba]) { a.setMode('idle'); a.face = a.angleTo(P); a.animate(0, G.time); }
    G.beat = 'sword'; both(); await d.wait(0.3); ui.fade(0, 0.6); await d.wait(0.7);
    await pass(d, ME, "That's javelins. Now the sword. ...Hale. Come at me, like you mean it.");
    // 4. the riposte, on Hale: he cuts, and it is turned
    Ha.setMode('attack'); giveS(); P.lock = Ha;
    let rip = false; const offR = G.on((k, e) => { if (k === 'spar' && e.kind === 'riposte') rip = true; });
    await teach(d, 'RIPOSTE', 'Show Corin: turn a cut, and strike back', 'Press and hold {b} as his sword comes down, then strike ({l}) while he reels', () => rip);
    offR(); Ha.setMode('idle'); await settled(d, 1.2);
    // 5. the rolling cut, on Brann behind his shield
    // (Owner, 18 Dec 2026: Brann was still more or less behind Hale, and had to be walked up to.) While it is said Hale falls
    // back up the line out of the way, and Brann comes up to stand a sword's reach in front of the corporal, wherever he is.
    P.lock = null;
    { const said = pass(d, ME, 'Brann. Shield up, and keep me off you.'); Ha.setMode('cine'); Ba.setMode('cine');
      const t0 = G.time, r = 2.4; let there = false; // (toward him as he is now, not as he was when the line began: the player has him all through it)
      const up = d.every(() => { const dx = P.pos.x - Ba.pos.x, dz = P.pos.z - Ba.pos.z, l = Math.hypot(dx, dz) || 1; Ba.face = Math.atan2(dx, dz); if (l < r + 0.2 || G.time - t0 > 4) { there = true; Ba.vel.set(0, 0, 0); } else Ba.vel.set((dx / l) * 2.4, 0, (dz / l) * 2.4); });
      await Promise.all([said, runTo(d, Ha, ...onPan(6.2, -2.2), 2.4, 4).then(() => { Ha.vel.set(0, 0, 0); Ha.setMode('idle'); }), d.until(() => there)]); up(); // (Hale comes round to them as soon as he is there: 'idle' turns him. Owner, 18 Dec 2026: he stood with his back to them until the bout)
      Ba.vel.set(0, 0, 0); }
    Ba.setMode('guard', 'rollcut'); P.lock = Ba;
    let rc = false; const offC = G.on((k, e) => { if (k === 'spar' && e.kind === 'rollcut') rc = true; });
    await teach(d, 'ROLLING CUT', 'Show Corin: get round a raised shield', 'Roll ({d}) past his shield, and strike ({l}) as you come up', () => rc);
    offC(); G.taughtSword = true; Ba.setMode('idle'); await settled(d, 1.2);
    // Then the two of them as a crowd. Behind a quick dip to black they are the drill's figures (TYPES.drillman, TYPES.drillshield),
    // the same men: these can be shoved through a shield and thrown off their feet. (Owner, 18 Dec 2026: cut to where the bout
    // had left them, Brann stood in an awkward spot to be called out.) All three are back on their marks, as at the first reset.
    await d.wait(0.6); take(); ui.letterbox(false); ui.fade(1, 0.35); await d.wait(0.5);
    onMarks();
    const Hm = drillWith('drillman', 'HALE', SQ('hale', TYPES.drillman.look), SC('hale'), HA, back), Bp = drillWith('drillshield', 'BRANN', SQ('brann', TYPES.drillshield.look), SC('brann'), BA, back);
    for (const a of [Ha, Ba]) { const k = G.allies.indexOf(a); if (k >= 0) G.allies.splice(k, 1); a.dispose(); }
    for (const e of [Hm, Bp]) { e.face = e.angleTo(P); e.hold = true; e.animate(0, G.time); }
    G.beat = 'crowd'; both(); ui.fade(0, 0.45); await d.wait(0.5);
    let bashed = false, launched = null;
    const offD = G.on((k, e) => { if (k !== 'landed') return; if (e.enemy === Bp && e.atk.bash && e.result !== 'block') bashed = true; if ((e.enemy === Hm || e.enemy === Bp) && e.atk.launch && e.enemy.state === 'air') launched = e.enemy; });
    let lie = false; d.every(() => { if (lie && launched && launched.state === 'down') launched.st = Math.min(launched.st, 0.5); }); // (the man thrown lies where he fell until his line is said: owner, 18 Dec 2026)
    // 6. the shield bash, on Brann (owner, 18 Dec 2026: "Now there are more of them." wanted a better way in, and "A fight is never one man at a time." had nothing to do with a shield)
    await pass(d, ME, "A shield will stop your sword. ...So don't use your sword. Brann. I'm coming through it.");
    Bp.hold = false; giveS(); P.lock = Bp;
    await teach(d, 'SHIELD BASH', 'Show Corin: go through a shield', 'Strike ({l}), then heavy ({h}) straight after', () => bashed);
    await settled(d, 1.2); { const t1 = G.time; await d.until(() => Bp.state === 'chase' || Bp.state === 'circle' || G.time - t1 > 3); }
    // 7. the rising cut: the two of them come at him together, and one is thrown off his feet. (Owner, 18 Dec 2026: have them both
    // come after the yard hand, and when he does it the boy laughs.) A puppet keeps to its `home`: theirs are two places a step
    // apart in front of him, wherever he goes, and they cut at him in turn.
    P.lock = null; launched = null; lie = true; Bp.hold = false; Hm.hold = false; // (they close on him while it is said)
    { const sd = Math.sign(wrap(P.angleTo(Bp) - P.angleTo(Hm))) || 1; let turn = 0, nextS = G.time + 1.8, said = false; // (said: nobody cuts at him until the line is over)
      const press = d.every(() => {
        const base = Math.atan2((Bp.pos.x + Hm.pos.x) / 2 - P.pos.x, (Bp.pos.z + Hm.pos.z) / 2 - P.pos.z);
        Bp.home = [P.pos.x + Math.sin(base + sd * 0.6) * 2.0, P.pos.z + Math.cos(base + sd * 0.6) * 2.0]; Hm.home = [P.pos.x + Math.sin(base - sd * 0.6) * 2.0, P.pos.z + Math.cos(base - sd * 0.6) * 2.0];
        if (!said || G.time < nextS || G.talking || !P.controlEnabled) return;
        const e = turn % 2 ? Bp : Hm; if ((e.state === 'chase' || e.state === 'circle') && Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) < 3.0) { e.startMove(e.type.moves[0]); turn++; nextS = G.time + 2.4; } else if (G.time > nextS + 1.5) { turn++; nextS = G.time; }
      });
      await pass(d, ME, 'Both of you, now. ...Watch, Corin. When they crowd you, put one on his back.'); P.lock = Hm; nextS = G.time + 1.2; said = true;
      await teach(d, 'RISING CUT', 'Show Corin: lift one out of the crowd', 'Strike twice ({l}), then heavy ({h}), to throw him off his feet', () => !!launched);
      press(); for (const e of [Bp, Hm]) { e.hold = true; e.home = [e.pos.x, e.pos.z]; } }
    offD(); G.taughtCrowd = true; await settled(d, 1.2);
    // One of them on his back, and the one laugh of the morning: the boy's. (Until 18 Dec 2026 it was Brann's, at Hale.)
    const down = launched, other = down === Hm ? Bp : Hm;
    take(); ui.letterbox(false); P.inv = 30; Co.setMode('cine'); Co.face = Co.angleTo(down);
    // (Thrown against a rock he lay half under it: the rocks out on the pan are drawn but are not obstacles.) On the cut, if
    // anything stands over where he lies, he lies instead on the clear sand between the two marks they started from.
    { const ray = new T.Raycaster(), dn = new T.Vector3(0, -1, 0), set = []; G.scene.traverse((o) => { if (o.isInstancedMesh) set.push(o); });
      const under = (x, z) => { const gy = L.height(x, z); ray.set(new T.Vector3(x, gy + 8, z), dn); ray.far = 7.5; return ray.intersectObjects(set, false).some((h) => h.point.y > gy + 0.4); };
      const f = down.face, fx = Math.sin(f), fz = Math.cos(f);
      if ([-1.2, -0.6, 0, 0.6, 1.2].some((k) => under(down.pos.x + fx * k, down.pos.z + fz * k))) { const [x, z] = onPan(3.6, 0); down.pos.x = x; down.pos.z = z; down.vel.set(0, 0, 0); down.home = [x, z]; } }
    // (Shot review, 18 Dec 2026: from the master's side of the pan neither the fall nor the laugh read, on either screen.) On the
    // man down, lying where he fell, looked down on from the corporal's side (from low, a rock or the other man's legs were in the way); then on the boy, laughing; and back on the man for his answer.
    closeOn(down, P, { r: 2.8, y: 0.3, h: 2.5, dur: 4 }); pivot(P.angleTo(Co), 0.5).then(() => look(Co), () => {}); // (his eyes go to the boy, and stay on him)
    await d.wait(0.9); musicVol(1, 5, true); // the music comes up with it
    { let k = 0, ph = 0; Co.layer = function (c) { if (!k) return c; const o = this._nod || (this._nod = new Float32Array(c.length)); o.set(c); o[JI.chest * 3] += k * 0.07 * Math.sin(ph); o[JI.neck * 3] -= k * 0.2; return o; }; // his head back and his shoulders going
      G.beat = 'laugh'; const shake = d.tween(1.6, (u) => { k = Math.sin(PI * u); ph = u * 50; });
      await pass(d, 'Corin', 'Ha!', () => closeOn(Co, down, { r: 2.6, y: 1.2, h: 1.35 })); await shake; Co.layer = null; }
    await pass(d, down === Hm ? 'Hale' : 'Brann', "...I didn't ask for this.", () => closeOn(down, P, { r: 2.4, y: 0.3, h: 2.3 })); lie = false; // (said from the sand; then he gets up)
    // ---- and the day's end. (Owner, 18 Dec 2026: the boy no longer turns to look back at his brother's grave; he is told, and
    // nods.)
    hold = true;
    Co.stepRound = true; await turnTo(d, Co, Co.angleTo(P), 0.5); Co.stepRound = false; Co.vel.set(0, 0, 0);
    // (Owner, 18 Dec 2026: the line is said with the camera on the yard hand; then the boy, for his nod.)
    G.beat = 'enough'; await pass(d, ME, "That's enough for the day. Go fetch the water.", () => closeOn(P, Co, { r: 2.8, y: 1.5, dur: 5 })); // (his eyes have been on the boy since the laugh)
    G.beat = 'nod'; closeOn(Co, P, { r: 2.6, y: 1.2, h: 1.35, dur: 6 }); await d.wait(0.5);
    { let nk = 0; Co.layer = function (c) { if (!nk) return c; const o = this._nod || (this._nod = new Float32Array(c.length)); o.set(c); o[JI.neck * 3] += nk; return o; };
      await d.tween(0.5, (u) => { nk = 0.3 * Math.sin(PI * u); }); await d.wait(0.4); Co.layer = null; } // one nod
    G.beat = 'down'; ui.fade(1, 1.8); await d.wait(2.2);
  },
});

// 'caravan' (Act I, excursion 1, "the lost caravan"; docs/story.md, "The excursions"): a few weeks after the picket. The sergeant gives
// him the dead corporal's stripe, and the corporal's runner with it, and sends him with Hale, Brann, Wren and Corin out along
// the old road to find a caravan that is overdue from the deep desert. They find it stopped in a dry wash (world/wash.js):
// no beasts, no drivers, the goods untouched, the water casks stove in, and the tracks of everyone walked off north, deeper in.
// Under a wagon, the drover from the waystation, who knew one of the pale ones, and is killed by a javelin before he can finish
// saying it (owner, 16 Dec 2026). Raiders walk in from both ends of the bend with ropes; Corin goes after the one who threw it and is
// roped and hauled off, and the corporal gets him back. On the way home the first of the Veiled (TYPES.lone) is up on the rocks, and
// jumps down to the corporal alone; he gets up again; more come down off both banks. All lines are drafts.
// (Glass blades are the only hint: no Vessa, no word of the Usurper. That is for the midpoint.)
const CPL = 'Corporal'; // his speaker label from here on, until he is made captain
const wa = (x, z) => [WASH.x + x, WASH.z + z], wa3 = (x, y, z) => [WASH.x + x, y + G.level.height(WASH.x + x, WASH.z + z), WASH.z + z]; // (wa3: y is above the ground there)
const WREN = SQ('wren');
// the four who go with him: each with his own place behind the corporal's shoulder. Corin a few weeks on: a short sword and a buckler now, and still small for the line.
// With no `at`, each is put in his place for the way the corporal faces (Ally.fallIn), ready to march.
const squad = (at) => {
  const mk = (name, look, scale, slot, i) => { const a = G.enlist({ soldier: true, name, look, scale, slot, at: at && at[i] }); if (!at) a.fallIn(); return a; };
  const S = { hale: mk('HALE', SQ('hale'), SC('hale'), [4.2, 2.6], 0), brann: mk('BRANN', SQ('brann'), SC('brann'), SHOULDER_L, 1), wren: mk('WREN', WREN, SC('wren'), [0.9, 6.2], 2), corin: mk('CORIN', LOOKS.lad, 0.86, [-1.6, 1.5], 3) };
  S.corin.hp = S.corin.maxHp = 150; return S;
};
stage('caravan', {
  checkpoint: true, // (no cards now: it opens in the black, on the night the caravan was taken)
  async run(d) {
    const P = G.player, L = G.level, lvl = G.seenCaravan || 0, first = !lvl; let quiet = 0, gen = 0; // (a retry starts with the raiders closing, as they get their breath after it, at the duel, or as the Veiled come down across the narrows' mouth: G.seenCaravan 1, 2, 3 or 4)
    const take = () => { P.controlEnabled = false; P.lock = null; P.calm = true; G.cinematic = true; ui.cinematic(true); ui.objective(''); ui.hint(''); L.marker(null); ui.hideDialogue(); };
    const give = () => { G.cinematic = false; ui.cinematic(false); P.calm = false; cam.behind(); P.controlEnabled = true; G.freezeAI = false; };
    const eye = (c, h = 1.5) => [c.pos.x, L.height(c.pos.x, c.pos.z) + h, c.pos.z]; // (from the ground there: a figure just placed has no height yet)
    // a few lines said in turn without stopping the game ([who, text, seconds]); returns when they are said
    const lines = async (list) => { const g = gen; for (const [who, text, dur] of list) { if (G.talking || g !== gen) return; ui.say(who, text, dur); quiet = G.time + dur + 0.4; await d.wait(dur + 0.4); } };
    const say = (list) => { lines(list).catch(() => {}); };
    const hush = () => { gen++; quiet = 0; ui.hideDialogue(); }; // cut off whatever is being said in passing
    let S, drover, tk = null, endHaul = () => {}, setHaul = () => {}; const haul = { sp: 4.6 }; // (tk: the two who run the boy off; endHaul: the boy and the two out of sight, if they are not yet; setHaul(m): the three put down `m` metres up their way, behind a cut; haul.sp: how fast they go)
    // The way the two drag the boy off (local): from where they stood up, round the overturned wagon, and north up the drivers' own
    // tracks (world/wash.js TRACKS, kept clear of the rock that stands in them) and over the big dune. (19 Dec 2026: it was south, down the narrows.)
    const FROM = [[5.4, 20.6], [7.9, 22.3]], WAYL = [[4.2, 21.6], [2.6, 24.2], [1.9, 28.0], [1.4, 31.8], [-1.0, 35.5], [-3.4, 39.5], [-5.5, 44.0], [-7.5, 49.0], [-9.5, 54.0], [-11.0, 58.0], [-12.5, 63.0], [-14.0, 68.0]];
    // The boy, gone from the squad (owner, 17 Dec 2026: taken at the bend, and got back from the black tents in the next chapter).
    const lose = () => { const Co = S && S.corin; if (!Co) return; const k = G.allies.indexOf(Co); if (k >= 0) G.allies.splice(k, 1); Co.dispose(); S.corin = null; };
    // Rope (owner, 19 Dec 2026: the pale coils on every chest were shown, dropped on the sand and never used, "and I don't really
    // like the way they look"; before that, 17 Dec: "it should be clearly highlighted that some of them have rope to take them").
    // Only a tallyman carries it now (TYPES.tallyman; actors/snare.js: the black cord, the hank at his hip, the knots across his
    // chest), and he uses it: in the bend's fight on the corporal and the squad, and after it on the boy. `fist`: the loop hanging
    // from a tallyman's left hand with its end trailing, for the terms' close shot ("On the rope.").
    const fist = (e) => { const g = new T.Group(), r = loopOf(0.24), t = cord(0.024); r.rotation.z = PI / 2; r.position.set(0, -0.32, 0.02); t.span(new T.Vector3(0, -0.06, 0.02), new T.Vector3(0.02, -0.74, 0.12)); g.add(r, t); e.rig.J.haL.add(g); e.loop = g; };
    // The first time a line takes the corporal, the fight slows on how to get out of it; the first time it takes one of the squad,
    // somebody calls it (drafts). One listener for the chapter, replaced if the chapter is started again.
    let called = false; if (G.offSnare) G.offSnare();
    G.offSnare = G.on((k, ev) => { if (k !== 'snared' || G.level.site !== 'wash') return;
      if (ev.victim === P) { if (!G.seenSnare) { G.seenSnare = true; ui.tip('Roped. Hammer {l} to break loose', () => !P.snared, 1.0).then(() => ui.hint(''), () => {}); } }
      else if (!called && S && ev.victim !== S.corin && !G.cinematic && ev.victim.dist(P) < 16) { called = true; /* (16 m: not from the bend, while he is at the duel far down the narrows) */ ui.say(ev.victim === S.hale ? 'Brann' : 'Hale', 'Corporal! The one on the rope!', 2.4); quiet = G.time + 2.8; } });
    // The first of the Veiled stands up on the rocks over the south end of the narrows, still and unlit, from the moment they set off
    // from the bend, and nothing points to him (owner, 16 Dec 2026: further back, so that he is seen in the distance only by someone
    // looking, or up on a cliff side, and jumps down when you come close). Of the places one can stand up there (L.wash.rims) he has
    // the one most often in plain sight from the way down to him. He is the corporal's (mineT), and once down he lies where he falls
    // until the scene gets him up (stay).
    const NARROW = [-2.6, -21.0]; let one = null;
    const sees = (ax, ay, az, bx, by, bz) => { for (let k = 0.06; k < 0.95; k += 0.04) if (L.wash.top(lerp(ax, bx, k), lerp(az, bz, k)) > lerp(ay, by, k)) return false; return true; }; // (local x and z)
    const perch = () => { let b = null, bs = -1e9;
      for (const r of L.wash.rims) { if (r.at[1] > -19 || r.at[1] < -30) continue; const y = L.wash.hl(...r.at) + r.h; let n = 0;
        for (const [x, z] of [[4, -2], [2.6, -5], [1.2, -8], [0, -10.5], [5.5, 6], [7.5, 13], [6, 20], [9.5, 16]]) if (sees(x, L.wash.hl(x, z) + 2.2, z, r.at[0], y + 1.2, r.at[1])) n++;
        const ky = L.wash.hl(...KN) + 1.15, seen = (sees(KN[0], ky, KN[1], r.at[0], y + 1.2, r.at[1]) ? 40 : 0) + (sees(KN[0], ky, KN[1], r.to[0], L.wash.hl(...r.to) + 1.2, r.to[1]) ? 10 : 0); // (19 Dec 2026: the boy points him out from where he kneels by the old man, and he is seen to come down)
        const sc = n * 4 + seen + Math.min(r.drop, 5) - Math.abs(r.at[1] + 25) * 0.3 - Math.max(0, Math.abs(r.to[1] + 22) - 4); if (sc > bs) { bs = sc; b = r; } }
      return b || L.wash.rims[0]; };
    const standing = (down) => { if (one) return; const r = perch(); one = G.spawn('lone', ...wa(...(down ? r.to : r.at)), down ? { lives: 1 } : { lives: 1, vault: { to: wa(...r.to), h: r.h, dur: 0.85, arc: JUMP, stand: true } }); // (down: already in the bed where he lands, a retry of the duel)
      one.hold = true; one.stay = 1e9; one.mineT = 1e9; one.ward = true; one.duel = true; }; // (duel: the squad leaves him to the corporal, Ally.pickFoe. The copper cup on his belt is gone: owner, 19 Dec 2026, "just corny")
    const oneAt = (h) => [one.pos.x, L.height(one.pos.x, one.pos.z) + one.yoff + h, one.pos.z];
    // A camera low on the sand by one of them lying felled: three-quarters from behind the way he will face as he gets up (f; by
    // default the way he fell) and to one side, so he comes up across the frame toward whoever is beyond him. Clear of the banks, of
    // everyone, and of his own body as it lies (his feet to his head). Returns where it stands, how high, and what it looks at.
    const lowCam = (V, f = V.face) => {
      V.root.updateMatrixWorld(true); const jw = (n) => V.rig.J[n].getWorldPosition(new T.Vector3()), hd = jw('neck'), hn = jw('haR'), ft = jw('anL').add(jw('anR')).multiplyScalar(0.5), gy = L.height(V.pos.x, V.pos.z);
      const mid = [(hd.x + hd.x + hn.x) / 3, gy + 0.3, (hd.z + hd.z + hn.z) / 3], tall = innerWidth < innerHeight, figs = [P, ...G.allies, ...G.enemies.filter((o) => o !== V && !o.gone)];
      const seg = (x, z) => { const vx = hd.x - ft.x, vz = hd.z - ft.z, t = clamp(((x - ft.x) * vx + (z - ft.z) * vz) / (vx * vx + vz * vz || 1), 0, 1); return Math.hypot(x - ft.x - vx * t, z - ft.z - vz * t); };
      const clear = (x, z) => WAREA.some((c) => Math.hypot(x - c.x, z - c.z) < c.r - 0.9) && !OBSTACLES.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.5) && seg(x, z) > 1.15 &&
        figs.every((o) => { const wx = o.pos.x - x, wz = o.pos.z - z, vx = V.pos.x - x, vz = V.pos.z - z, l = Math.hypot(wx, wz), vl = Math.hypot(vx, vz); const cs = (wx * vx + wz * vz) / (l * vl); return l > 1.3 && !(cs > 0.9 && l < vl) && !(cs > 0.72 && l < 2.6); }); // (nobody between, and nobody's back filling the near frame)
      let at = null; for (const R of tall ? [3.4, 2.9, 4.0] : [2.9, 2.5, 3.5]) { for (const th of [0.95, -0.95, 0.7, -0.7, 1.25, -1.25, 0.45, -0.45, 1.6, -1.6, 2.0, -2.0]) { const a = f + PI + th, x = V.pos.x + Math.sin(a) * R, z = V.pos.z + Math.cos(a) * R; if (clear(x, z)) { at = [x, z]; break; } } if (at) break; }
      if (!at) at = [V.pos.x - Math.cos(f) * 3, V.pos.z + Math.sin(f) * 3];
      const ax = at[0] - V.pos.x, az = at[1] - V.pos.z, al = Math.hypot(ax, az) || 1;
      return { at, cy: Math.max(L.height(at[0], at[1]), gy) + 0.5, mid, gy, ax: ax / al, az: az / al };
    };
    // Whether a rock stands up in the near part of a shot from (x, z) toward `to`, within `near` metres and inside the frame's width:
    // the bed's rocks are not all obstacles, and one a metre from the lens fills a corner of it (on a phone held upright most of all).
    const rockIn = (x, z, to, near = 3.4) => { const vx = to[0] - x, vz = to[1] - z, l = Math.hypot(vx, vz) || 1, fx = vx / l, fz = vz / l, th = innerWidth < innerHeight ? 0.36 : 0.62;
      for (let t = 0.5; t < near; t += 0.35) for (let k = -1; k <= 1.01; k += 0.25) { const lx = x + fx * t - fz * k * t * th - WASH.x, lz = z + fz * t + fx * k * t * th - WASH.z; if (L.wash.top(lx, lz) - L.wash.hl(lx, lz) > 0.3) return true; }
      return false; };
    const [Bx, Bz, Br] = WAGONS[1], bx = Math.cos(Br), bz = -Math.sin(Br), SIT = [Bx + bx * 1.75, Bz + bz * 1.75], sitF = Math.atan2(bx, bz); // the drover, sitting against the second wagon's side
    // The bend, seen from down the wash: the frame the chapter opens on, the night the caravan was taken, and the squad's first
    // look at it by day, the same picture empty. On a phone held upright (about 35 degrees across) it turns in toward the fire,
    // or the fire is at the frame's edge.
    const bend = () => { const x = innerWidth < innerHeight ? 5.4 : 7.5, z = 15.5; return { x: WASH.x + x, z: WASH.z + z, y: 0.9, from: wa3(3.4, 2.4, 2.5), look: wa3(x, 0.9, z) }; };

    if (first) {
      // ---- the night it was taken (owner, 9 Dec 2026: the chapter opens on the caravan, before the squad gets there, in place of
      // the walk out from the picket at dusk). The bend before first light: the caravan camped, the drivers asleep, the team lying
      // down, the drover up keeping the fire in. Then out on the sand north of the camp the ground begins to stir, and the drover
      // lifts his head from the fire and looks straight at us. Black, and silence. (Owner, 9 Dec 2026, from his phone: nothing is
      // seen getting up, and it is not through anyone's eyes: the stirring sand says something is coming, and his look says the
      // rest. A first cut had the Veiled rising round the eye, and a wash of sand-brown that read as a fault on a phone.) The
      // attack is never shown: the drover tells it, and the squad finds what it left. The first shot comes to rest on the frame
      // the squad's look at the bend is taken from (the `glance` below), so by day the same picture is there, empty. No words, no
      // music, letterboxed. Seen only in stills.
      ui.fade(1, 0); G.resetWorld({ site: 'wash', sky: ['night', 'dawn'], before: true, amb: 'fire', look: 'corporal', player: [...wa(0.5, -63), 0], corin: null, quiet: true }); G.carry = null;
      take(); G.freezeAI = true; G.maxAtk = 2; P.setVisible(false); P.shadow.visible = false; preloadMusic('vigil', 'gait');
      // (Owner, 9 Dec 2026: the "Weeks later" card here, with its summary and its tap, broke the run from the lesson into the night.)
      // A place and a time on a card that goes by itself: the lesson's theme goes out under it and the fire comes up (resetWorld's
      // bed), so the camp is heard before it is seen.
      stopMusic(3.5); L.setDawn(0.08); ui.letterbox(true); G.beat = 'card'; // (a breath of dawn on the horizon behind the dark)
      await d.chronicle('The old road', ['<em>Weeks later, before first light.</em>']); ui.chronClose(); G.beat = 'camp';
      const FIRE = [3.4, 15.2], dv = new Extra(LOOKS.drover, ...wa(FIRE[0], FIRE[1] - 1.3), 0); dv.unbound = true; dv.play(C(0.1, [0, SEAT(1, 'lean')]), 0.01); dv.live = { k: 0.55, seed: 2 }; dv.lookP = 0.3; // on a bale, leaning in to the warmth
      const B = bend(), GL = [B.from, B.look]; // the glance's frame
      await d.wait(0.6); // a beat of the fire in the dark
      cam.shot([GL[0][0] - 0.7, GL[0][1] - 0.2, GL[0][2] - 1.4], GL[1]); cam.shot(GL[0], GL[1], 7.0, { ease: 'o' }); ui.fade(0, 2.6); await d.wait(6.4);
      // Low on the sand north of the camp, the fire small beyond. A rumble comes up under the fire, the grains on the ground begin
      // to dance, and a few steps off the ground swells, sand running off it; a second further back. Nothing breaks the surface.
      // A swell is a patch of the wash's own sheet (its material, its texture by the same uv, its colour where it lies) on a finer
      // grid, laid just under the ground; lifting it brings its middle up out of the ground, and the edge where it comes out
      // spreads as it rises.
      const swell = (x, z, R) => {
        const sh = L.wash.sheet, sp = sh.geometry.attributes.position, sc = sh.geometry.attributes.color; let bi = 0, bd = 1e9; // (the sheet is in the wash's own frame)
        for (let i = 0; i < sp.count; i++) { const dd = (sp.getX(i) + WASH.x - x) ** 2 + (sp.getZ(i) + WASH.z - z) ** 2; if (dd < bd) { bd = dd; bi = i; } }
        const N = 24, n = (N + 1) * (N + 1), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), base = new Float32Array(n), shp = new Float32Array(n), idx = [];
        for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
          const k = j * (N + 1) + i, px = x + ((i / N) * 2 - 1) * R, pz = z + ((j / N) * 2 - 1) * R, a = Math.atan2(pz - z, px - x), r = (Math.hypot(px - x, pz - z) / R) * (1 + 0.16 * Math.sin(a * 3 + x) + 0.09 * Math.sin(a * 5 + z)); // (not quite round)
          pos[k * 3] = px; pos[k * 3 + 2] = pz; base[k] = L.height(px, pz); shp[k] = r < 1 ? (1 - r * r) ** 2 : 0; uv[k * 2] = (px - WASH.x) / 7; uv[k * 2 + 1] = (pz - WASH.z) / 7;
          col[k * 3] = sc.getX(bi); col[k * 3 + 1] = sc.getY(bi); col[k * 3 + 2] = sc.getZ(bi);
          if (i < N && j < N) idx.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2);
        }
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setAttribute('color', new T.BufferAttribute(col, 3)); geo.setIndex(idx);
        const m = new T.Mesh(geo, sh.material); m.receiveShadow = true; G.prop(m);
        const sw = { x, z, R, h: 0,
          set(h, t) { sw.h = h; const q = (h + 0.03) * (1 + 0.06 * Math.sin(t * 37)); for (let k = 0; k < n; k++) pos[k * 3 + 1] = base[k] - 0.03 + q * shp[k]; geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere(); } };
        sw.set(0, 0); return sw;
      };
      const S0 = wa3(1.3, 0.32, 27.2), LOOK = wa3(2.9, 0.3, 16.0), sw1 = swell(...wa(1.75, 24.0), 1.0), sw2 = swell(...wa(0.2, 20.6), 0.8), tmp = new T.Vector3();
      cam.hold(S0, LOOK, { lens: 0.9, hand: 0.003 }); SFX.amb('fire', 0.07, 0.4); G.beat = 'sand'; // (a hard cut: the fire is further off now)
      const rum = SFX.quake(0.9, { at: 1.6, in: 2.8, lp: 220 }); // (the vault's shaking, from after its first blow, low and coming up slowly: felt more than heard)
      let st = 0; const ez = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
      const stir = d.every((dt) => {
        st += dt; const I = ez((st - 0.7) / 3.4); G.shake = Math.max(G.shake, 0.022 * I);
        const fx = cam.look.x - cam.pos.x, fz = cam.look.z - cam.pos.z, fl = Math.hypot(fx, fz) || 1;
        for (let q = Math.random() * 55 * I * dt; q > 0; q -= 1) { if (q < 1 && Math.random() > q) break; // grains hopping on the ground, all over, near and far
          const dd = rnd(0.9, 8), lat = rnd(-0.5, 0.5) * dd, gx = cam.pos.x + (fx / fl) * dd - (fz / fl) * lat, gz = cam.pos.z + (fz / fl) * dd + (fx / fl) * lat;
          FX.grit.emit(tmp.set(gx, L.height(gx, gz) + 0.03, gz), 1, 0.12, 0x76664f, 0.4, { up: rnd(0.5, 1.3) * (0.4 + I * 0.6), spread: 0.02 }); }
        if (Math.random() < 3 * I * dt) { const a = rnd(0, PI * 2), dd = rnd(1.5, 6); FX.dust.emit(tmp.set(cam.pos.x + (fx / fl) * dd + Math.cos(a), L.height(cam.pos.x, cam.pos.z) + 0.05, cam.pos.z + (fz / fl) * dd + Math.sin(a)), 1, 0.15, 0x3a3229, 1.6, { flat: 1, grav: -0.05, spread: 0.3 }); } // a low haze lifting
        for (const [w, t0, dur, h] of [[sw1, 1.5, 3.3, 0.27], [sw2, 2.4, 2.6, 0.17]]) {
          const u = (st - t0) / dur; if (u <= 0) continue; w.set(h * ez(u) ** 1.4, st);
          if (Math.random() < 26 * ez(u) * dt) { const a = rnd(0, PI * 2), r = w.R * rnd(0.35, 0.8), px = w.x + Math.cos(a) * r, pz = w.z + Math.sin(a) * r; // sand running off it
            FX.grit.emit(tmp.set(px, L.height(px, pz) + w.h * (1 - (r / w.R) ** 2) ** 2 + 0.02, pz), 2, 0.1, 0x66574a, 0.55, { vx: Math.cos(a) * 0.45, vz: Math.sin(a) * 0.45, up: 0.15, spread: 0.04 }); }
        }
      });
      await d.wait(4.7);
      // and the drover, from out there, on a long lens over the fire: he lifts his head, sits up, and looks at it.
      stir(); G.shake = 0; SFX.amb('fire', 0.2, 0.3); G.beat = 'drover';
      const HEAD = [dv.pos.x, dv.pos.y + 1.08, dv.pos.z], E2 = wa3(2.9, 1.6, 19.9);
      cam.hold(E2, HEAD, { lens: 0.24, hand: 0.006 }); await d.wait(1.2);
      const y0 = dv.lookY, p0 = dv.lookP, y1 = clamp(wrap(Math.atan2(E2[0] - dv.pos.x, E2[2] - dv.pos.z) - dv.face), -1.1, 1.1);
      dv.live = { k: 0.15, seed: 2 }; dv.play(C(1.2, [0, SEAT(1, 'lean')], [1.2, SEAT(1, 'up')]), 0.2);
      await d.tween(1.3, (u) => { const k = u * u * (3 - 2 * u); dv.lookY = lerp(y0, y1, k); dv.lookP = lerp(p0, -0.12, k); });
      await d.wait(2.2);
      ui.fade(1, 0); rum(0.04); SFX.amb(null, 0, 0.05); await d.wait(1.4); // cut: black, and nothing to hear
      // ---- the well picket, four days on: the caravan is late. The dead corporal's stripe. (Owner, 9 Dec 2026: from the night it
      // jumped straight to what read as the next morning.) The place and the time on a card that goes by itself, in the silence;
      // the wind comes up as the picture does.
      G.beat = 'later'; await d.chronicle('The well picket', ['<em>Four days later.</em>']); ui.chronClose();
      G.resetWorld({ site: 'front', sky: 'morning', look: 'ranker', player: [...fr(2.2, -36.0), 0], corin: null }); P.setVisible(true); P.shadow.visible = true;
      take(); G.freezeAI = true; G.maxAtk = 2;
      // (owner, 7 Dec 2026: the sword lessons that were here, weeks on at the same place, broke the story up; they are taught at
      // first light before the tracks north now, after the caravan, as the end of Corin's training)
      wash(); forgetMusic(); preloadMusic('vigil', 'gait');
      // (Owner, 7 Dec 2026: the sergeant at his whetstone and the grave was cut. The boy took the sword at the first lesson, so the
      // line about it was old news, and it put two "it was his" beats back to back with the stripe. The stripe and "get them home"
      // are his scene now, and the night at the picket before the tracks north is his own.)
      const sgt = new Extra(TYPES.sergeant.look, ...fr(0.9, -38.4), 0, { scale: TYPES.sergeant.scale }); sgt.watch = P; P.face = P.angleTo(sgt);
      S = squad([[...fr(4.6, -35.6), -2.4], [...fr(-0.8, -35.0), 2.6], [...fr(3.8, -33.8), -2.8], [...fr(3.7, -42.9), 2.6]]);
      L.front.camp({ grave: true }); camp(d, 'day'); // the post goes on about its morning behind them
      S.corin.face = Math.atan2(2.6 - 3.7, -41.6 + 42.9) + PI * 0.15; // by the trough, where his brother died: not with the others
      cam.shot(fr3(-5.5, 2.4, -30.5), fr3(2.0, 1.2, -38.5)); cam.shot(fr3(-4.2, 2.0, -31.6), fr3(2.0, 1.2, -38.5), 9); ui.fade(0, 2.4); await d.wait(3.0);
      const dir = [-0.476, -0.879], perp = [0.879, -0.476];
      cam.shot(fr3(2.2 - dir[0] * 2.3 + perp[0] * 1.0, 1.8, -36.0 - dir[1] * 2.3 + perp[1] * 1.0), eye(sgt, 1.45)); cam.shot(fr3(2.2 - dir[0] * 2.1 + perp[0] * 0.95, 1.8, -36.0 - dir[1] * 2.1 + perp[1] * 0.95), eye(sgt, 1.45), 9); // over his shoulder, at the sergeant
      await passes(d, [
        ['Sergeant', "The salt caravan's four days late on the old road. Nobody's seen it."],
        ['Sergeant', 'Give me your arm.'],
      ]);
      P.wear('corporal'); SFX.cue && SFX.cue(); // (owner, 21 Nov 2026: it wasn't clear what he was given) the stripe, close, on his sword arm
      { const f = P.face, fw = [Math.sin(f), Math.cos(f)], rt = [-Math.cos(f), Math.sin(f)], ax = P.pos.x + rt[0] * 0.3, az = P.pos.z + rt[1] * 0.3, y = L.height(P.pos.x, P.pos.z);
        cam.shot([ax + fw[0] * 0.75 + rt[0] * 0.95, y + 1.0, az + fw[1] * 0.75 + rt[1] * 0.95], [ax, y + 1.2, az]); cam.shot([ax + fw[0] * 0.65 + rt[0] * 0.8, y + 1.02, az + fw[1] * 0.65 + rt[1] * 0.8], [ax, y + 1.2, az], 7); }
      // (Owner, 14 Dec 2026: tightened. Whose stripe it was is left to the place: the grave behind them, the boy at the trough where
      // his brother died. "It was his. It's yours now.", "That was my brother's." and "...Then I'll run." are cut; the rank is given in
      // one word, and the boy answers the stripe with a nod. "Corin. You run for him now." was cut too: the grave's "The boy's yours now"
      // already gave him over, and the orders name him with the squad.) The stripe going on in silence, then the word to his face.
      await d.wait(2.2);
      cam.shot(fr3(0.9 + dir[0] * 1.6 - perp[0] * 1.15, 1.7, -38.4 + dir[1] * 1.6 - perp[1] * 1.15), eye(P, 1.4)); cam.shot(fr3(0.9 + dir[0] * 1.5 - perp[0] * 1.1, 1.7, -38.4 + dir[1] * 1.5 - perp[1] * 1.1), eye(P, 1.45), 8); // past the sergeant's other shoulder, at him
      await d.wait(0.5); await passes(d, [['Sergeant', 'Corporal.']]);
      { const f = S.corin.face, cx = 3.7 + Math.sin(f) * 2.3 + Math.cos(f) * 0.9, cz = -42.9 + Math.cos(f) * 2.3 - Math.sin(f) * 0.9; cam.shot(fr3(cx, 1.25, cz), eye(S.corin, 1.0)); cam.shot(fr3(cx - Math.sin(f) * 0.2, 1.2, cz - Math.cos(f) * 0.2), eye(S.corin, 1.0), 6); } // the boy, by the trough, from in front of him
      { const Co = S.corin; let nk = 0; Co.layer = function (c) { if (!nk) return c; const o = this._nod || (this._nod = new Float32Array(c.length)); o.set(c); o[JI.neck * 3] += nk; return o; };
        await d.wait(0.9); await d.tween(0.5, (u) => { nk = 0.3 * Math.sin(PI * u); }); await d.wait(0.5); Co.layer = null; } // he looks at it a beat, then one nod, and nothing said (owner, 14 Dec 2026: quicker)
      // (Owner, 14 Dec 2026: the camera stayed on a wide of the group through both lines. Each speaker has his shot now.
      // 16 Dec 2026: Hale's "Corporal. ...That'll take some getting used to." is cut; the nod goes straight to the orders.)
      await passes(d, [
        ['Sergeant', "Hale, Brann, Wren, the boy. Find the caravan and come back. Don't chase anything into the deep desert. ...And get them home.", () => { // on the sergeant, over the corporal's other shoulder: the opening's side had Hale's helm in the lens, and from in front of him the sergeant was in profile, looking off at him (draft: the order he dies repeating, planted as an ordinary one)
          cam.shot(fr3(2.2 - dir[0] * 1.6 - perp[0] * 0.9, 1.75, -36.0 - dir[1] * 1.6 - perp[1] * 0.9), eye(sgt, 1.5), 0, { lens: 0.8 }); cam.shot(fr3(2.2 - dir[0] * 1.45 - perp[0] * 0.85, 1.74, -36.0 - dir[1] * 1.45 - perp[1] * 0.85), eye(sgt, 1.5), 8); }],
      ]);
      await d.wait(0.6); ui.fade(1, 1.4); await d.wait(1.6); ui.hideDialogue();
      // (Owner, 8 Dec 2026: a walk out at dusk stood here; 9 Dec 2026: it was the chapter's second shot of the five walking, and
      // the night at the caravan that opens the chapter does its work. From the orders straight to the wash.)
      wash(); // the wash has its own music from here
      // (Owner, 14 Dec 2026: the black after the orders said nothing.) A place and a time, going by itself like the chapter's other
      // two; its heading is the opening night's, so the squad is seen coming to the place the night was.
      G.beat = 'card2'; await d.chronicle('The old road', ['<em>The next day.</em>']); ui.chronClose();
      // ---- the old road, the next day, and down into the wash
      G.resetWorld({ site: 'wash', sky: 'day', look: 'corporal', player: [...wa(0.5, -63), 0], corin: null }); G.beat = 'road';
      S = squad(); G.maxAtk = 2; // each already in his place, so they set off as he does instead of running out to it
      for (const a of G.allies) a.fallIn(0, rnd(0.9, 2.8)); P.vel.set(0, 0, 2.2); take(); G.freezeAI = false; P.walk = { x: WASH.x + 0.5, z: WASH.z - 55, sp: 2.2 }; // (already walking as it fades up, each a little short of his place) // they walk in; the camera watches them come
      cam.shot(wa3(4.2, 1.5, -46.5), wa3(0.4, 1.3, -61)); cam.shot(wa3(3.6, 1.7, -46.0), wa3(0.4, 1.4, -57), 7); ui.fade(0, 1.6); // out in front of them, as they come up the track
      await d.wait(5.5); P.walk = null; P.face = 0; give(); ui.objective('Follow the road north'); L.goal(...wa(6, 12)); // (the pointer only: no beam, as the owner asked)
      // (Owner, 21 Nov 2026: no beam of light on the way down: the track and the wash lead him, and the beam took his eye off the
      // place. And less talk: someone walking quickly ran into a queue of lines, and the arrival waited for them.) Two short things
      // are said on the way; reaching the bend cuts off whatever is being said.
      const talkAt = []; // (owner, 19 Dec 2026, sixth batch: the talk on the way in and round the wagons "is too distracting". Nothing is said on the road now: Brann's broken wheel and the boy's answer are gone)
      const chat = d.every(() => { for (const t of talkAt) if (!t.done && P.pos.z > WASH.z + t[0] && G.time > quiet) { t.done = true; say(t[1]); } });
      await d.until(() => P.pos.z > WASH.z - 27); ui.objective('Follow the wash');
      await d.until(() => P.pos.z > WASH.z + 1.5); chat(); hush(); ui.objective(''); L.marker(null);
      // the bend, and in it the caravan, stopped
      G.freezeAI = true; { const B = bend(); await glance(d, B.x, B.z, { from: B.from, y: B.y, hold: 3.4 }); } G.freezeAI = false; // (the frame the chapter opened on, the night it was taken: the same picture, empty)
      say([['Hale', 'No beasts.', 2.0]]); // (the corporal's orders to each of them are gone: the objective says to search it, and each goes to his own thing)
      // ---- what is there to see: three things, each looked at by one of them, who goes to it as he comes near. (Owner, 21 Nov
      // 2026: it took several times round to get all three. A find used to wait until nobody was speaking, so walking past one
      // during a line missed it. Now it counts the moment he is near, from further off, and what is said about it waits its turn.)
      const finds = [
        { at: CASKS, r: 4.6, post: [8.8, 13.6], who: S.wren, act: 'stoop', lines: [['Wren', 'Poured out. So nobody walks back.', 2.8]], // (draft; the boy's question before it is cut: the two shots of the stain ask it)
          // (Owner, 16 Dec 2026: the others went on walking about through the shots of him kneeling, and anyone on his way to the
          // casks walked through them.) A short scene: behind the first cut everyone is put where they were going, Wren at the casks,
          // and he is on his knee at the edge of the stain; nobody moves until it is over.
          pic: async () => { const [cx, cz] = wa(...CASKS), y = L.height(cx, cz); hold = true;
            P.controlEnabled = false; G.cinematic = true; ui.cinematic(true); P.lock = null;
            for (const a of G.allies) { a.vel.set(0, 0, 0); const at = a === S.wren ? [...wa(8.8, 13.6), Math.atan2(CASKS[0] - 8.8, CASKS[1] - 13.6)] : a.post; if (at) { a.place(at[0], at[1], at[2]); a.post = at; } a.postSp = null; a.stop(0.05); }
            let a = Math.atan2(cx - P.pos.x, cz - P.pos.z); const mk = [cx - Math.sin(a) * 1.7, cz - Math.cos(a) * 1.7]; // his mark: on his side of it, at the stain's edge
            if (G.allies.some((o) => Math.hypot(o.pos.x - mk[0], o.pos.z - mk[1]) < 1.2)) { a += 0.9; mk[0] = cx - Math.sin(a) * 1.7; mk[1] = cz - Math.cos(a) * 1.7; }
            const dx = Math.sin(a), dz = Math.cos(a);
            cam.hold([cx - dz * 3.0 - dx * 1.4, y + 2.6, cz + dx * 3.0 - dz * 1.4], [cx + 0.2, y, cz + 0.3], { lens: 1.0 }); // the wet sand under the broken casks, going dark
            P.place(mk[0], mk[1], a); P.state = 'cine'; P.play(C(0.1, [0, PZ.kneelBy]), 0.01); await d.wait(2.2);
            cam.hold([cx + dx * 2.4 + dz * 1.5, y + 1.0, cz + dz * 2.4 - dx * 1.5], [P.pos.x, P.pos.y + 0.75, P.pos.z], { lens: 0.8 }); await d.wait(1.9); // and him, down on a knee, looking at it across the stain
            P.stop(0.3); P.state = 'loco'; G.cinematic = false; ui.cinematic(false); P.controlEnabled = true; cam.behind();
            hold = false; for (const o of G.allies) { o.postSp = 1.5; if (o !== S.wren) o.roamT = G.time + rnd(1.5, 3.5); } } },
        { at: [8.1, 10.4], r: 4.6, post: [8.6, 11.3], who: S.brann, act: 'reach', lines: [['Brann', 'Not a sack opened.', 2.2]] }, // (draft: the drover says the rest of it, "they never looked at the salt")
        { at: [3.0, 27.0], r: 6.5, post: [2.0, 27.9], who: S.hale, act: 'kneel', lines: [['Hale', 'On foot, all of them. North.', 2.6]] },
      ];
      let found = 0, telling = 0, picking = 0, told = Promise.resolve(); ui.objective('Search the caravan (0/3)');
      // While he looks, so do they (owner, 19 Nov 2026: they trailed him round the wagons like dogs on a leash): each walks from
      // one thing to the next about the bend and stands looking at it, [x, z, what he looks at]. The one a find belongs to goes to it.
      // (Owner, 18 Dec 2026: "a lot of them go to different spots, but then they just stand there.") Each has more places to go, stays
      // at one a few seconds only, counted from when he gets there, and does something at it (the fifth of a spot): down on a knee at
      // the ground, bent to look under a wagon's bed, a hand up into its load, or looking about him, his head going one way and the other.
      const ROUNDS = [[S.hale, [[4.0, 6.6, 5.2, 6.1, 'kneel'], [3.0, 12.6, 3.4, 15.2, 'scan'], [6.4, 20.6, 6.2, 24.0, 'stoop'], [1.4, 22.5, -1, 30, 'far']]], [S.brann, [[9.8, 9.4, 6.2, 10.6, 'reach'], [14.8, 13.4, 12.4, 16.6, 'stoop'], [10.2, 21.0, 7.5, 22.2, 'scan'], [9.6, 6.4, 8.1, 10.4, 'kneel']]],
        [S.wren, [[9.9, 14.6, 7.6, 15.0, 'kneel'], [4.8, 19.0, 5.4, 18.2, 'scan'], [14.6, 20.8, 12.4, 16.6, 'reach'], [12.6, 11.6, 12.4, 16.6, 'far']]], [S.corin, [[4.4, 16.6, 3.4, 15.2, 'stoop'], [10.6, 19.6, 6.2, 24.0, 'scan'], [7.2, 6.6, 5.2, 6.1, 'kneel'], [2.4, 9.6, 6.2, 10.6, 'reach']]]];
      const NK = JI.neck * 3, HP = JN.length * 3, add = (o, j, x, k) => { o[JI[j] * 3] += x * k; };
      const looking = function (c) { const k0 = this.actK || 0; if (k0 < 0.01) return c; const o = this._lk || (this._lk = new Float32Array(c.length)), k = k0 * k0 * (3 - 2 * k0), t = G.time * 0.8 + this.seed, sw = Math.tanh(2 * Math.sin(t)); o.set(c);
        if (this.act === 'kneel') { for (let i = 0; i < o.length; i++) o[i] = lerp(o[i], PZ.kneelBy[i], k); o[NK] += 0.22 * k; o[NK + 1] += 0.4 * k * sw; }
        else if (this.act === 'stoop') { add(o, 'spine', 0.55, k); add(o, 'chest', 0.22, k); add(o, 'neck', -0.1, k); for (const j of ['thL', 'thR']) add(o, j, -0.32, k); for (const j of ['knL', 'knR']) add(o, j, 0.6, k); o[HP + 1] -= 0.07 * k; o[NK + 1] += 0.3 * k * sw; }
        else if (this.act === 'reach') { add(o, 'spine', 0.2, k); add(o, 'shL', -1.25 + 0.16 * Math.sin(t * 2.3), k); add(o, 'elL', -0.45, k); add(o, 'neck', 0.12, k); o[NK + 1] += 0.2 * k * sw; }
        else if (this.act === 'far') { add(o, 'spine', -0.06, k); add(o, 'neck', -0.1, k); o[NK + 1] += 0.55 * k * Math.sin(t * 0.7); }
        else if (this.act === 'scan') { o[JI.spine * 3 + 1] += 0.22 * k * sw; o[NK + 1] += 0.6 * k * sw; }
        return o; };
      const busy = new Set(); let nextT = 0, hold = false; for (const [a] of ROUNDS) { a.postSp = 1.7; a.roamT = G.time + rnd(0, 2.5); a.layer = looking; a.actK = 0; a.act = null; } // (hold: the casks' scene, nobody sets off)
      const there = (a) => a.post && Math.hypot(a.pos.x - a.post[0], a.pos.z - a.post[1]) < 1.15 && Math.hypot(a.vel.x, a.vel.z) < 0.4;
      const roam = d.every((dt) => {
        // (None of them walks through the corporal: one who comes up against him stops, and after a couple of seconds goes somewhere else.
        // In the first playtest of this, Wren on her round pushed him three metres off the wagon he had been sent to.)
        for (const [a] of ROUNDS) { if (busy.has(a)) continue; const dx = P.pos.x - a.pos.x, dz = P.pos.z - a.pos.z, near = !there(a) && Math.hypot(dx, dz) < 1.7 && dx * Math.sin(a.face) + dz * Math.cos(a.face) > 0; a.postSp = near ? 0.01 : 1.7; a.waitT = near ? (a.waitT || 0) + dt : 0; if (a.waitT > 2) { a.waitT = 0; a.giveT = 0; } }
        for (const [a] of ROUNDS) { const at = !hold && there(a); if (at && a.roamT > 1e8) a.roamT = G.time + rnd(3.2, 5); const to = at && a.act && (busy.has(a) || G.time < a.roamT - 0.7) ? 1 : 0; a.actK = clamp(a.actK + clamp(to - a.actK, -dt * 1.7, dt * 1.7), 0, 1); }
        if (G.time < nextT || hold) return; nextT = G.time + 0.3;
        for (const [a, spots] of ROUNDS) { if (busy.has(a) || G.time < Math.min(a.roamT, a.giveT || 0)) continue; const k = (a.roamK = ((a.roamK == null ? -1 : a.roamK) + 1) % spots.length), [x, z, lx, lz, act] = spots[k]; a.post = [...wa(x, z), Math.atan2(lx - x, lz - z)]; a.act = act; a.roamT = 1e9; a.giveT = G.time + 16; } }); // (roamT is set when he gets there; giveT: a place he cannot get to is given up)
      let seekT = G.time, marked = null; // nothing found for 20 s: the nearest thing not yet looked at is marked
      const look = d.every(() => {
        const far = (f) => Math.hypot(P.pos.x - WASH.x - f.at[0], P.pos.z - WASH.z - f.at[1]);
        if (!marked && found < 3 && G.time - seekT > 20) { marked = finds.filter((f) => !f.done).sort((a, b) => far(a) - far(b))[0]; L.marker(...wa(...marked.at)); }
        for (const f of finds) if (!f.done && far(f) < f.r) {
          f.done = true; found++; seekT = G.time; if (marked) { marked = null; L.marker(null); } ui.objective(`Search the caravan (${found}/3)`); busy.add(f.who); f.who.act = f.act; f.who.postSp = 3.5; f.who.post = [...wa(...f.post), Math.atan2(f.at[0] - f.post[0], f.at[1] - f.post[1])];
          // (Owner, 16 Dec 2026: the kneel at the casks waited in the queue behind what was being said, so it came after he had
          // walked on to the far wagon, and he knelt there, looking back at nothing.) A find with a picture plays it the moment he
          // is there, cutting off any passing line; a line it cut is said again after it (`picking` holds the queue meanwhile).
          const pic = f.pic ? (hush(), picking++, f.pic().finally(() => { picking--; })) : null; if (pic) pic.catch(() => {});
          telling++; told = told.then(async () => { if (pic) await pic; for (;;) { await d.until(() => G.time > quiet && !picking); const g = gen; await lines(f.lines); if (g === gen) break; } })
            .then(() => { telling--; busy.delete(f.who); f.who.postSp = 1.7; f.who.roamT = G.time + 2; }, () => {});
        }
      });
      await d.until(() => found === 3 && !telling); look();
      busy.add(S.corin); S.corin.act = 'stoop'; S.corin.postSp = 3.5; S.corin.post = [...wa(SIT[0] + bx * 1.2 - bz * 1.1, SIT[1] + bz * 1.2 + bx * 1.1), sitF + PI]; await d.wait(0.8); // the boy, by the second wagon, looking under it
      // (owner, 21 Nov 2026: at the boy's shout the rest dropped what they were doing and fell in behind the corporal.) Hale and Brann
      // come over to the wagon, one after the other; Wren goes on looking about the bend.
      const toWagon = (a, x, z, t) => d.wait(t).then(() => { busy.add(a); a.act = null; a.postSp = 2.4; a.post = [...wa(x, z), Math.atan2(Bx - x, Bz - z)]; }, () => {});
      toWagon(S.hale, 7.9, 16.6, 1.2); toWagon(S.brann, 8.6, 12.2, 2.6);
      // under the second wagon: someone
      drover = new Extra(LOOKS.drover, ...wa(Bx + bx * 0.3, Bz + bz * 0.3), sitF); drover.unbound = true; drover.play(C(0.1, [0, PZ.crawl]), 0.01);
      say([['Corin', "There's someone under that wagon!", 3.0]]); ui.objective('Look under the wagon'); L.marker(...wa(SIT[0] + bx * 0.6, SIT[1] + bz * 0.6));
      await d.until(() => Math.hypot(P.pos.x - WASH.x - SIT[0], P.pos.z - WASH.z - SIT[1]) < 3.6);
      await settled(d, 1); take(); G.freezeAI = true; hush(); roam(); for (const [a] of ROUNDS) { a.postSp = null; a.post = null; a.layer = null; a.actK = 0; }
      cam.shot(wa3(Bx + bx * 2.6 - bz * 0.4, 0.4, Bz + bz * 2.6 + bx * 0.4), wa3(Bx + bx * 0.3, 0.25, Bz + bz * 0.3)); cam.shot(wa3(Bx + bx * 2.4 - bz * 0.4, 0.38, Bz + bz * 2.4 + bx * 0.4), wa3(Bx + bx * 0.3, 0.25, Bz + bz * 0.3), 6); // low, under the bed
      await d.wait(0.6);
      await passes(d, [['Drover', "Don't— there's nobody left—"]]); // (owner, 16 Dec 2026: the scene ran long. Hale's "Easy, now. We're the Watch." is cut)
      ui.fade(1, 0.5); await d.wait(0.6);
    } else { // (a retry: 1, the raiders closing; 2, getting their breath after it; 3, the duel; 4, the Veiled coming down across the mouth. Each puts its own people where they are, below; the old man is alive until 4, and the boy is by him)
      ui.fade(1, 0); G.resetWorld({ site: 'wash', sky: 'day', look: 'corporal', player: [...wa(SIT[0] + bx * 1.9, SIT[1] + bz * 1.9), PI], corin: null }); G.maxAtk = 2; preloadMusic('vigil', 'gait'); stopMusic(0.5);
      S = squad([[7.9, 16.6], [8.6, 12.2], [10.0, 18.6], [9.97, 16.4]].map(([x, z]) => [...wa(x, z), PI])); take(); G.freezeAI = true;
      drover = new Extra(LOOKS.drover, ...wa(...SIT), sitF);
    }
    // ---- the drover, against the wagon's side: he knows him
    const H = [SIT[0] + bx * 1.9, SIT[1] + bz * 1.9], over = () => wa3(H[0] + bx * 0.9 - bz * 1.45, 2.0, H[1] + bz * 0.9 + bx * 1.45), p = [-bz, bx], tall = innerWidth < innerHeight; // (p: along the wagon's side, toward its front: the side every shot of him is from)
    drover.unbound = true; drover.place(...wa(...SIT), sitF); drover.play(C(0.1, [0, PZ.sitUp]), 0.01); drover.voice = 'Drover';
    P.place(...wa(...H), 0); P.face = P.angleTo(drover); P.state = 'loco'; P.stop(0.1);
    for (const [a, x, z] of [[S.hale, 7.9, 16.6], [S.brann, 8.6, 12.2], [S.wren, 10.0, 18.6], [S.corin, SIT[0] + bx * 0.35 - p[0] * 1.25, SIT[1] + bz * 0.35 - p[1] * 1.25]]) { a.rally(); a.post = null; a.postSp = null; a.place(...wa(x, z), 0); a.face = a.pface = a.angleTo(drover); a.setMode('cine'); a.stop(0.1); a.guard = 0; if (lvl < 2 && a !== S.corin) a.rig.wTip.parent.visible = false; } /* (swords down by the old man, and the three's put up: owner, 20 Dec 2026, an audit of stances. Hale's, in his fighting crouch behind him, lay across the old man's chest in the close shot of him, and lowered it still did. They are drawn again at the cut where they walk out to the raiders, below, with their guard up.) (The boy's: his sword down from here on, set behind this cut: owner, 19 Dec 2026, it dropped in view as the raiders were heard, and he "jerkily changes body positions") */
    // The boy's sword, down by the old man, hangs point to the ground from his hand: at rest (guard 0) it lay forward across the old
    // man's chest in the close shot of him, and at his beard as the raiders closed (owner, 20 Dec 2026, an audit of stances). It
    // comes up as his guard does, when he turns to the south end ('calls').
    const HANG = 1.3, hang = function (c) { const o = this._hw || (this._hw = new Float32Array(c.length)); o.set(c); o[JI.haR * 3] += HANG; return o; }; if (lvl < 2) S.corin.layer = hang;
    // Where the boy kneels to him after the fight: at his left shoulder, by the wagon, on the far side of him from the shot along the
    // wagon's side, and a little off the javelin's line (it goes by in front of his face). That shot: the old man near, the boy beyond him
    // (in depth: an upright phone has them both). It is the frame the drover's last lines and the javelin are held in.
    const KN = [SIT[0] + bx * 0.2 - p[0] * 0.85, SIT[1] + bz * 0.2 - p[1] * 0.85], Co = S.corin;
    const witness = () => { const gy = L.height(...wa(...SIT)), a = wa(SIT[0] + bx * 0.8 + p[0] * 1.9, SIT[1] + bz * 0.8 + p[1] * 1.9), t = wa(SIT[0] - p[0] * 0.5 + bx * 0.22, SIT[1] - p[1] * 0.5 + bz * 0.22); cam.hold([a[0], gy + 0.98, a[1]], [t[0], gy + 0.86, t[1]], { lens: 0.85 }); };
    const KNEEL = pose({ spine: [0.16], neck: [0.1], shR: [-0.7, 0, 0.12], elR: [-0.55], haR: [0.2] }, PZ.kneelBy); // on his knees by him, a hand going to his arm to get him up
    const HAND = pose({ shL: [-0.62, 0, -0.78], elL: [-0.6], haL: [0.2] }, PZ.sitUp); // and the old man's hand on the boy's arm
    const HURT = pose({ neck: [0.5, 0.1, 0.1], spine: [0.24], chest: [0.1] }, PZ.sitUp); // speared, and not dead yet: bent over it, his head down at the shaft, his hand to the wound (PZ.sit's)
    // ---- the javelin (owner, 16 Dec 2026: it flew into the wagon over his head, "cool but has no meaning really": if they want
    // people, why throw? "Lets say it kills the drover." Director's version. Owner, 17 Dec 2026: it came before the raiders, and nothing
    // followed from it; now it comes after the fight, when it is over and he has been kept alive.) They came for people, and this one
    // was telling who took them. He has just said he knew one of the pale ones when it stops him, in the middle of a word, on a shot
    // that does not cut. Then who threw it, up on the bank, stepping back out of sight.
    const jDir = new T.Vector3(), chest = () => { drover.animate(0.02, G.time); drover.root.updateMatrixWorld(true); return drover.rig.J.chest.getWorldPosition(new T.Vector3()); };
    const strike = (j, from) => { const c = chest(); jDir.copy(c).sub(from).setY(0).normalize().setY(-0.14).normalize(); j.visible = true; j.position.copy(c).addScaledVector(jDir, -0.5); j.lookAt(c.clone().addScaledVector(jDir, 2)); j.updateMatrixWorld(true); drover.rig.J.chest.attach(j); // in him, to stay
      drover.live = null; drover.idle = null; drover.watch = null; drover.lookP = drover.lookY = 0; drover.dead = true; return c; };
    // Where he threw it from: up on the bend's west bank, on the ground or a level rock, in plain sight of the wagon; as high as there is.
    const lip = (() => { const [tx, tz] = SIT, ty = L.wash.hl(tx, tz) + 1.2; let b = null, bs = -1e9;
      for (let x = 0.5; x > -8; x -= 0.4) for (let z = 13; z < 21; z += 0.4) { if (WAREA.some((c) => Math.hypot(WASH.x + x - c.x, WASH.z + z - c.z) < c.r + 0.4)) continue; const y = L.wash.top(x, z);
        if (Math.max(...[[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].map(([u, v]) => Math.abs(L.wash.top(x + u, z + v) - y))) > 0.25 || !sees(tx, ty, tz, x, y + 1.0, z)) continue;
        const sc = y - Math.abs(z - 16.5) * 0.12 + x * 0.1; if (sc > bs) { bs = sc; b = { at: [x, z], h: y - L.wash.hl(x, z) }; } }
      return b || { at: [-1.5, 16.5], h: 0 }; })();
    const from = new T.Vector3(...wa3(lip.at[0], lip.h + 1.7, lip.at[1]));
    if (first) {
      const gy = L.height(...wa(...SIT));
      cam.shot(over(), eye(drover, 0.85)); cam.shot(wa3(H[0] + bx * 0.85 - bz * 1.35, 1.95, H[1] + bz * 0.85 + bx * 1.35), eye(drover, 0.85), 9); ui.fade(0, 0.7); await d.wait(0.9);
      await passes(d, [['Drover', "...I know you. You're the yard hand."]]);
      // (Owner, 19 Dec 2026: how would a raider know him? "One of them has heard it when the driver says it.") Up on the lip of the bank
      // over the wagon, where the javelin comes from later: the one in red, who leads them, looking down at the two of them. He has
      // heard it; he draws back out of sight. It is he who says it back to the corporal when they have closed.
      { G.beat = 'heard'; const sp = new Extra(TYPES.skirmisher.look, ...wa(...lip.at), 0, { scale: 0.96 }); sp.unbound = true; sp.yoff = lip.h; sp.face = sp.angleTo(drover); sp.watch = null; sp.animate(0.02, G.time);
        const dx = from.x - P.pos.x, dz = from.z - P.pos.z, l = Math.hypot(dx, dz), c = [P.pos.x + (dx / l) * 2.6 - (dz / l) * 0.8, P.pos.z + (dz / l) * 2.6 + (dx / l) * 0.8]; cam.hold([c[0], L.height(...c) + 1.9, c[1]], [from.x, from.y - 0.55, from.z], { lens: 0.45, hand: 0.003 });
        await d.wait(1.5); { const b = sp.angleTo(drover) + PI, x0 = sp.pos.x, z0 = sp.pos.z; await d.tween(0.9, (u) => { sp.pos.x = x0 + Math.sin(b) * 1.6 * u; sp.pos.z = z0 + Math.cos(b) * 1.6 * u; sp.yoff = lip.h * (1 - u * 0.2) - u * u * 1.9; }); } sp.setVisible(false); }
      const up = () => { cam.shot(wa3(SIT[0] - bz * 0.6 + bx * 0.25, 0.95, SIT[1] + bx * 0.6 + bz * 0.25), eye(P, 1.55)); cam.shot(wa3(SIT[0] - bz * 0.62 + bx * 0.3, 0.98, SIT[1] + bx * 0.62 + bz * 0.3), eye(P, 1.6), 6); }; // from beside him, up at the corporal
      up(); await d.wait(0.4); await passes(d, [[CPL, 'I was. Who did this?']]);
      await passes(d, [['Drover', 'Raiders. They never looked at the salt. They tied everyone up and walked them off.', () => { // closer, at his eye level, from the same side
        const at = wa(SIT[0] + bx * 1.25 + p[0] * 0.95, SIT[1] + bz * 1.25 + p[1] * 0.95), at2 = wa(SIT[0] + bx * 1.12 + p[0] * 0.88, SIT[1] + bz * 1.12 + p[1] * 0.88);
        cam.shot([at[0], gy + 0.95, at[1]], eye(drover, 0.82), 0, { lens: 0.85 }); cam.shot([at2[0], gy + 0.94, at2[1]], eye(drover, 0.82), 6); }]]);
      // ("Corin. Stay with him." was said here; owner, 19 Dec 2026: it is said when both ends have closed and stopped, below.)
      // A breath on the two of them in the frame the end of it is held in, the boy at his shoulder; and then they come.
      G.beat = 'witness'; P.place(...wa(H[0] + bx * 0.7, H[1] + bz * 0.7), P.face); witness(); drover.live = { k: 0.8, seed: 2 }; await d.wait(1.4);
    }

    if (lvl < 2) {
      G.seenCaravan = 1; // (a retry starts here, as they close)
      // ---- they walk in (owner, 16 Dec 2026: springing up out of the sand has been done "a few times now, it doesn't feel new or high
      // stakes"). Nobody hides. The old man was left under the wagon to be found, and the wash has two ends: eight come down it by the
      // drivers' own tracks and seven up the bed behind, at a walk. None of them throws: they have been sent for living people. (Owner,
      // 17 Dec 2026: none of them had a rope you could see, and then some had ropes and nothing came of it.) Most of them carry rope now,
      // three turns of pale hemp slung across the chest, and the first two from the south an open noose in the hand with its end trailing;
      // nobody is roped in the fight ("too awkward in that small space"). (18 Dec 2026: the old man no longer says what it is for; the
      // front man does, in the terms, below, and the two nooses are for the boy.)
      // (Owner, 18 Dec 2026: this section "needs work in every aspect". Director's version.) What it lacked was anyone being come for:
      // the squad stood about, the old man and the boy were never seen, and fifteen men arrived on him in one clump. Now the two ends are
      // seen closing on people. The old man hears it first, and the boy looks where he looks. North: the corporal, Hale and Wren walk out
      // into a line across the bed, with the eight coming down it beyond them. South: Brann alone, turning, and the seven coming up it
      // ("Behind us too, Corporal."). The noose in the first one's hand, on a locked camera he walks toward. The old man and the boy
      // again for "Rope.", and the boy turns south with his buckler up. Then all of it from over the heads of the south end: both lines
      // have stopped, eight metres off, and nobody moves. No music until it is given back: the wind and their feet.
      // The fight has two ends as well. The north comes at the line at once. The south stands, then comes on at a walk, and runs when it
      // is close: the two with nooses go for the boy (their `mark`). (His shout for the corporal then, and the
      // objective that sent him back, are gone: see the fight.) Nobody is roped. The boy's health stops at a floor here: he has to be on his feet after.
      // (Owner, 18 Dec 2026, on that: the horde "walking up like zombies feels kinda odd", and the shot from above "is cool but it feels
      // kinda quickly and out of no where".) They were fifteen men in two clumps at one pace, arms down, looking at nothing, all stopping
      // at once. Now each end has a man in front: it comes in at a trot behind him, strung out, drops to a walk as it nears, and fans out
      // across the bed, every man looking about him; where he stops he puts a hand up and they stop on it, one after another. The north
      // halts well short, in the first shot, and comes in the last few metres when the south has shut the other end. And the high shot is
      // come to: a cut on the boy's look to the backs of the south end, low, still walking in, and the camera goes up over their heads as
      // they spread and stop, the leader's blade up, the north closing beyond; held there until the blades come up.
      G.beat = 'walk'; const NORTH = [[-0.4, 37.0], [-2.4, 37.8], [0.8, 38.5], [-1.2, 39.5], [-3.4, 40.1], [-0.2, 41.1], [-2.6, 42.1], [-4.4, 43.1]], SOUTH = [[1.4, -12.5], [-0.2, -13.2], [2.4, -13.8], [-1.2, -14.4], [1.0, -15.0], [2.8, -15.6], [-0.4, -16.4]];
      const N2 = [[2.2, 28.4], [0.4, 29.1], [4.6, 29.0], [1.0, 30.2], [-2.6, 30.2], [3.2, 30.8], [5.4, 30.2], [-2.0, 31.8]], N1 = N2.map(([x, z]) => [1.5 + (x - 1.5) * 0.75 - 0.5, z + 3.4]), S1 = [[4.2, -0.6], [2.6, -1.6], [6.2, -1.2], [0.8, -2.4], [4.8, -2.8], [7.6, -2.6], [3.0, -3.8]]; // (where each stops: the north twice, N1 and then N2; the first of each list is the man in front. Owner, 19 Dec 2026: the last of the north end walked in place against a rock: his N2 was [-1.2, 31.6], inside it)
      const MARK = { p: [4.0, 20.5], hale: [6.4, 20.0], wren: [1.8, 21.5], brann: [4.3, 6.4] }, es = (u) => u * u * (3 - 2 * u);
      const NAT = N2[0], SAT = S1[0], fN = Math.atan2(NAT[0] - MARK.p[0], NAT[1] - MARK.p[1]), cAt = [SIT[0] + bx * 0.35 - p[0] * 1.25, SIT[1] + bz * 0.35 - p[1] * 1.25];
      const w1 = [], gang = (list, to, south) => list.map(([x, z], i) => { const e = G.spawn((south ? i === 0 || i === 3 : i === 4 || i === 6) ? 'tallyman' : i % 3 === 2 ? 'runner' : 'raider', ...wa(x, z), i ? undefined : south ? { scale: 1.08 } : { look: TYPES.skirmisher.look, scale: 0.96 }); e.guard = 0; e.gait = 1; e.to = [...to[i]]; e.face = Math.atan2(to[i][0] - x, to[i][1] - z); e.pace = i ? rnd(0.95, 1.1) : 1; e.inAt = 1e9; e.trotT = 0; e.hailK = 0; e.fixK = 0; e.aimK = 0;
        if (south && !i) fist(e); w1.push(e); // (four of them are tallymen, two at each end: the south's front man has his cord in his fist; nobody else has rope. Owner, 19 Dec 2026: two were too few, and the fight "went by really easy")
        // he looks about him as he comes, one side and then the other, each in his own time; and the hand that goes up to stop them (the sword arm: `hailK`)
        const w = rnd(0.45, 0.8), ph = rnd(0, 6.28), s = JI.shR * 3, l = JI.elR * 3;
        e.layer = function (c) { const o = this._cl || (this._cl = new Float32Array(c.length)), k = this.hailK, a = this.aimK; o.set(c); o[JI.neck * 3 + 1] += 0.5 * (1 - k) * (1 - this.fixK) * Math.tanh(2 * Math.sin(G.time * w + ph)); if (k) { o[s] = lerp(o[s], -2.7, k); o[s + 2] = lerp(o[s + 2], -0.25, k); o[l] = lerp(o[l], -0.25, k); }
          if (a) { o[s] = lerp(o[s], -1.42, a); o[s + 1] = lerp(o[s + 1], 0, a); o[s + 2] = lerp(o[s + 2], 0.05, a); o[l] = lerp(o[l], -0.08, a); o[JI.haR * 3] = lerp(o[JI.haR * 3], 1.5, a); } return o; }; // (fixK: his eyes on one man, the looking about stopped; aimK: the sword arm out straight at him)
        return e; });
      const north = gang(NORTH, N1), south = gang(SOUTH, S1, true), going = new Set();
      // each walks to his own place in the line his end stops in, and stands there
      const tread = (e, sp) => { const x = e.to[0] - (e.pos.x - WASH.x), z = e.to[1] - (e.pos.z - WASH.z), l = Math.hypot(x, z); if (l < 0.25) { e.vel.set(0, 0, 0); return; } const v = Math.min(sp * e.pace, l * 3); e.face = Math.atan2(x, z); e.vel.set((x / l) * v, 0, (z / l) * v); };
      // An end sets out behind its first man, each a little after the one before: at a trot for `trot` seconds, and then at a walk.
      const off = (e) => Math.hypot(e.to[0] - (e.pos.x - WASH.x), e.to[1] - (e.pos.z - WASH.z)), setOut = (list, trot) => list.forEach((e, i) => { e.inAt = G.time + (i ? 0.25 + i * 0.22 + rnd(0, 0.2) : 0); e.trotT = trot; going.add(e); });
      const hail = (e, hold) => d.tween(0.35, (u) => { e.hailK = es(u); }).then(() => d.wait(hold)).then(() => d.tween(0.45, (u) => { e.hailK = 1 - es(u); })).catch(() => {});
      const walk = d.every(() => { for (const e of going) { const t = G.time - e.inAt; if (t < 0) { e.vel.set(0, 0, 0); continue; } tread(e, t < e.trotT ? 2.5 : lerp(2.5, 1.15, clamp((t - e.trotT) / 0.8, 0, 1))); e.gait = Math.hypot(e.vel.x, e.vel.z) > 1.8 ? 1 : 2.1;
        if (e.hails && off(e) < 0.7) { hail(e, e.hails); e.hails = 0; } } });
      if (!first) { P.place(...wa(H[0] + bx * 0.7, H[1] + bz * 0.7), 0); P.face = P.pface = P.angleTo(drover); P.state = 'loco'; P.stop(0.05); } P.lookY = 0; drover.lookY = 0;
      for (const [a, x, z] of [[S.hale, 7.9, 16.6], [S.brann, 8.6, 12.2], [S.wren, 10.0, 18.6], [Co, ...cAt]]) { a.post = null; a.vel.set(0, 0, 0); if (first) continue; /* (owner, 19 Dec 2026, sixth batch: "a slight jerk of his body before he smoothly turns to look". On a first play they are already here, in the frame this opens on, and putting them here again snapped the boy's arms in view: it is done behind the fade, above) */ a.place(...wa(x, z), 0); a.face = a.pface = a.angleTo(drover); a.setMode('cine'); a.stop(0.05); } Co.guard = 0; // (his sword down by the old man: up, it was at his face)
      // 1. the frame the scene before ends in: the old man's head comes round to the north, and the boy looks where he looks
      const heed = (to, dur) => { const y0 = drover.lookY, y1 = to ? clamp(wrap(Math.atan2(WASH.x + to[0] - drover.pos.x, WASH.z + to[1] - drover.pos.z) - drover.face), -0.9, 0.9) : 0; return d.tween(dur, (u) => { drover.lookY = lerp(y0, y1, es(u)); }); };
      let hy = 0; Co.layer = function (c) { const o = this._hw || (this._hw = new Float32Array(c.length)); o.set(c); o[JI.neck * 3 + 1] += hy; o[JI.haR * 3] += HANG; return o; };
      witness(); drover.live = { k: 0.8, seed: 2 }; if (!first) ui.fade(0, 0.7); stopMusic(11); SFX.amb('wind', 0.32, 6); await d.wait(first ? 0.4 : 1.1); // (owner, 19 Dec 2026: the music went "right away", and it jarred. It goes down under the two shots of them coming in, eleven seconds, and the wind comes up as slowly)
      await heed(NORTH[0], 0.6); { const y1 = clamp(wrap(Math.atan2(WASH.x + NORTH[0][0] - Co.pos.x, WASH.z + NORTH[0][1] - Co.pos.z) - Co.face), -1.1, 1.1); await d.tween(0.5, (u) => { hy = y1 * es(u); }); } await d.wait(0.7);
      // 2. north, from behind the line on a long lens: the three walk out to their marks across the bed, and beyond them the eight come down it
      Co.layer = hang; north[0].hails = 1.3; setOut(north, 1.2);
      const form = (a, from, to, f) => { a.place(...wa(...from), f); a.stop(0.05); a.guard = 1; a.rig.wTip.parent.visible = true; return runTo(d, a, ...wa(...to), 2.0, 5).then(() => { a.vel.set(0, 0, 0); return turnTo(d, a, f, 0.3); }).catch(() => {}); };
      P.place(...wa(4.6, 16.6), fN); P.stop(0.05); stroll(d, ...wa(...MARK.p), 1.7, 6).then(() => turnTo(d, P, fN, 0.3)).catch(() => {});
      form(S.hale, [6.6, 17.2], MARK.hale, fN); form(S.wren, [2.6, 17.6], MARK.wren, fN); form(S.brann, [4.9, 8.4], MARK.brann, 0.5);
      cam.hold(wa3(3.6, 2.3, 11.5), wa3(2.4, 1.2, 30), { lens: tall ? 0.55 : 0.45, hand: 0.003 }); await d.wait(3.6); // (owner, 19 Dec 2026, sixth batch: the walk-up "takes a little too long": 4.5 s here, and the two waits under the rising shot were 1.6 and 3.0) (longer on a wide screen: the eight were a thin strip beyond them)
      // 3. south: Brann, who was looking after them, turns; down the bed beyond him the seven come up it, the first two with nooses (draft)
      G.beat = 'south'; south[0].hails = 2.6; setOut(south, 3.2);
      cam.hold(wa3(tall ? 3.9 : 3.4, 1.65, 11.6), wa3(tall ? 3.4 : 3.9, 1.0, -3), { lens: tall ? 0.6 : 0.45, hand: 0.003 }); await d.wait(0.5); // (upright, Brann was half out of the frame's edge: the line is brought over toward him)
      S.brann.stepRound = true; turnTo(d, S.brann, Math.atan2(SAT[0] - MARK.brann[0], SAT[1] - MARK.brann[1]), 0.5).then(() => { S.brann.stepRound = false; }, () => {}); await d.wait(0.4);
      ui.say('Brann', 'Behind us too, Corporal.', 2.0); await d.wait(2.1);
      // 4. the old man, from where he sits, looking the other way now; and the boy turns to the south end and his buckler comes up
      // (the close shot of the noose that stood here, and the old man's "Rope. ...That's how they took my drivers.", are gone: the
      // front man says what the rope is for now, and the noose is cut to on his word)
      G.beat = 'calls'; witness(); heed(SAT, 0.5).catch(() => {}); await d.wait(0.8);
      { const f0 = Co.face, df = wrap(Math.atan2(WASH.x + SAT[0] - Co.pos.x, WASH.z + SAT[1] - Co.pos.z) - f0), y1 = clamp(df, -1, 1); let hy = 0; // (owner, 19 Dec 2026: he snapped round into his guard in half a second. His head goes first; then he steps round after it, and the sword and the buckler come up as he turns)
        Co.layer = function (c) { const o = this._hw || (this._hw = new Float32Array(c.length)); o.set(c); o[JI.neck * 3 + 1] += hy; o[JI.chest * 3 + 1] += hy * 0.25; o[JI.haR * 3] += HANG * (1 - this.guard); return o; };
        await d.tween(0.45, (u) => { hy = y1 * es(u); }); await d.wait(0.3); Co.stepRound = true; Co.blockRate = 3.5;
        await d.tween(1.1, (u) => { const k = es(u); Co.face = wrap(f0 + df * k); hy = y1 * (1 - k); Co.guard = es(clamp((u - 0.25) / 0.75, 0, 1)); if (u > 0.5) Co.cineBlock = true; });
        Co.stepRound = false; Co.layer = null; Co.guard = 1; await d.wait(0.9); Co.blockRate = 0; }
      // 6. what the boy is looking at, from behind it: low at the backs of the south end, still walking in, and the camera goes up over
      // their heads as they spread across the bed and stop on the first one's raised blade: Brann alone in front of them, the wagons,
      // the line, and beyond it the north end coming in its last few metres. Held at the top until the blades come up. (The picture
      // from high over the bend showed ants; and cut to cold and held 3.4 s, this one came "out of no where".)
      G.beat = 'closed'; heed(null, 0.5).catch(() => {});
      cam.hold(wa3(tall ? 2.6 : 2.2, 1.5, -9.8), wa3(4.3, 1.1, 10), { lens: tall ? 0.75 : 0.6, hand: 0.003 }); cam.shot(wa3(tall ? 1.8 : 0.8, 6.6, -12.0), wa3(4.3, 0.9, 9), 4.0, { lens: tall ? 0.9 : 0.75 }); // (higher than first built: at 4.8 m Brann was lost between their shoulders)
      await d.wait(1.2); north.forEach((e, i) => { e.to = [...N2[i]]; e.inAt = G.time + i * 0.18 + rnd(0, 0.2); e.trotT = 0; }); await d.wait(2.4);
      { const t = G.time + 2.5; await d.until(() => G.time > t || south.every((e) => off(e) < 0.6)); } await d.wait(0.7);
      // ---- the terms (owner, 18 Dec 2026: "if they're trying to kidnap them, why they would all start fighting them with the ropes...
      // why kill the things that you're trying to catch?"; his idea: they offer terms, one of them knows the yard hand from the
      // waystation, and the one in front says he dies and the rest come. Director's version of it; every line a draft.) They stopped
      // eight metres off to talk. The one in front of the north end gives the terms over the corporal's shoulder: blades down, and they
      // walk. (19 Dec 2026: the one in front is in red, and heard the old man call him the yard hand; he says it back to him, and the
      // man beside him puts his sword out at the corporal: he fought back, he killed a dozen of theirs.) So
      // the terms change: he dies here, the rest walk, on the rope (the noose, on the word). The answer is a picture: Hale and
      // Wren step up level with him, and Hale says the one thing. Then the order that the fight and the next scene both come from:
      // the boy, alive. It is why most of them come with blades and two with nooses, and why it is the boy the nooses go to.
      // "Corin. Stay with him.": the corporal, from in front, his head coming round to where the boy is; and the boy over the old man, who looks to him and back
      G.beat = 'stay'; { const fx = Math.sin(P.face), fz = Math.cos(P.face), py = L.height(P.pos.x, P.pos.z), y1 = clamp(wrap(P.angleTo(Co) - P.face), -1.1, 1.1) * 0.85, sd = y1 > 0 ? 1 : -1;
        cam.hold([P.pos.x + fx * 1.9 + fz * 0.9 * sd, py + 1.55, P.pos.z + fz * 1.9 - fx * 0.9 * sd], [P.pos.x, py + 1.5, P.pos.z], { lens: tall ? 0.8 : 0.6, hand: 0.003 }); await d.wait(0.5); P.lookY = y1; await d.wait(0.4);
        ui.say(CPL, 'Corin. Stay with him.', 2.2); await d.wait(1.3); witness();
        let hy = 0; const y2 = clamp(wrap(Co.angleTo(P) - Co.face), -1.1, 1.1); Co.layer = function (c) { const o = this._hw || (this._hw = new Float32Array(c.length)); o.set(c); o[JI.neck * 3 + 1] += hy; return o; };
        await d.tween(0.4, (u) => { hy = y2 * es(u); }); await d.wait(0.9); await d.tween(0.4, (u) => { hy = y2 * (1 - es(u)); }); Co.layer = null; P.lookY = 0; ui.hideDialogue(); }
      G.beat = 'terms'; const lead = north[0], knows = north[1], eyes = (e, dur) => d.tween(dur, (u) => { e.fixK = es(u); }).catch(() => {});
      for (const e of [lead, knows]) { turnTo(d, e, e.angleTo(P), 0.4).catch(() => {}); eyes(e, 0.4); }
      const fx = Math.sin(P.face), fz = Math.cos(P.face), py = L.height(P.pos.x, P.pos.z), ly = L.height(lead.pos.x, lead.pos.z);
      const ob = tall ? 2.1 : 1.5, overP = () => cam.hold([P.pos.x - fx * ob - fz * 0.55, py + 1.72, P.pos.z - fz * ob + fx * 0.55], [lead.pos.x - fz * 0.6, ly + 1.3, lead.pos.z + fx * 0.6], { lens: tall ? 0.52 : 0.45, hand: 0.003 }); // (behind his right shoulder, the side away from the third wagon: his helm and shoulder near, the front man small beyond him)
      overP(); await d.wait(0.9); ui.say('Raider', 'Blades in the sand. You walk with us, and you live.', 3.0); await d.wait(4.2);
      // the two of them, from the line's side: the second one's blade comes out at him
      G.beat = 'knows'; { const w = 0.5, mx = lerp(lead.pos.x, knows.pos.x, w), mz = lerp(lead.pos.z, knows.pos.z, w); cam.hold([P.pos.x + fx * 2.6 - fz * 0.9, py + 1.5, P.pos.z + fz * 2.6 + fx * 0.9], [mx, ly + 1.25, mz], { lens: tall ? 0.68 : 0.38, hand: 0.003 }); } // (upright, wider: both of them speak in it now)
      await d.wait(0.5); ui.say('Raider', 'Yard hand, the old man called you. ...There was a yard hand at the waystation.', 4.0); await d.wait(4.4);
      d.tween(0.4, (u) => { knows.aimK = es(u); }).catch(() => {}); await d.wait(0.3);
      ui.say('Second raider', "That's him. He fought back. Killed a dozen of ours.", 3.2); await d.wait(3.6);
      { const y0 = clamp(wrap(lead.angleTo(knows) - lead.face), -0.9, 0.9); let y = 0; const base = lead.layer; lead.layer = function (c) { const o = base.call(this, c); o[JI.neck * 3 + 1] += y; return o; }; // (the front man looks at him, and back)
        await d.tween(0.35, (u) => { y = y0 * es(u); }); await d.wait(0.5); await d.tween(0.35, (u) => { y = y0 * (1 - es(u)); }); lead.layer = base; }
      ui.say('Raider', 'Then that one dies here. The rest walk. On the rope.', 3.2); await d.wait(3.5);
      // (Owner, 19 Dec 2026, third batch: "I don't know if I like the exchange of you'll need more rope and just the boy then. Maybe they
      // should just try to kidnap as many as possible, except for the yard hand." Hale's "You'll want more rope than that." and the
      // front man's "...The boy, then. Alive." are gone. The answer is the picture alone; the order is for all of them, and the rope
      // comes up on it: the first loop to go round, with the sound the player will learn to listen for.)
      // the answer, from in front of the line: Hale and Wren step up level with him, and nobody says anything
      G.beat = 'answer'; d.tween(0.4, (u) => { knows.aimK = 1 - es(u); }).catch(() => {});
      { const k = tall ? 6.4 : 4.4; cam.hold([P.pos.x + fx * k - fz * 0.5, py + 1.4, P.pos.z + fz * k + fx * 0.5], [P.pos.x + fz * 0.2, py + 1.3, P.pos.z - fx * 0.2], { lens: tall ? 0.95 : 0.74, hand: 0.003 }); cam.shot([P.pos.x + fx * (k - 0.5) - fz * 0.5, py + 1.4, P.pos.z + fz * (k - 0.5) + fx * 0.5], [P.pos.x + fz * 0.2, py + 1.35, P.pos.z - fx * 0.2], 5); }
      await d.wait(0.6); const up = (a, s, t) => d.wait(t).then(() => runTo(d, a, P.pos.x + fz * s + fx * 0.15, P.pos.z - fx * s + fz * 0.15, 1.9, 3)).then(() => { a.vel.set(0, 0, 0); a.cineBlock = true; a.stepRound = true; return turnTo(d, a, P.face, 0.3); }).then(() => { a.stepRound = false; }, () => {}); // (turned to face them when he is there: owner, 19 Dec 2026, Wren stood in her guard facing the way she had walked)
      up(S.hale, tall ? 1.15 : 1.5, 0); up(S.wren, tall ? -1.15 : -1.5, 0.2); await d.wait(3.3); // (closer in on an upright phone: at 1.5 m the frame's edges cut them)
      // and the order: all of them, on the rope; and him dead
      G.beat = 'order'; overP(); await d.wait(0.5); ui.say('Raider', 'Rope them. ...Kill the yard hand.', 2.6); hail(lead, 0.7); await d.wait(2.0); // (a draft)
      // on the word: the first one at the south end, close: the loop comes up off his fist and goes round over his head
      G.beat = 'rope'; { const e = south[0], f = e.face, dx = Math.sin(f), dz = Math.cos(f), lx = Math.cos(f), lz = -Math.sin(f); let n = 0;
        const c = [e.pos.x + dx * 3.3 + lx * 1.3, e.pos.z + dz * 3.3 + lz * 1.3], gy = L.height(e.pos.x, e.pos.z);
        cam.hold([c[0], L.height(...c) + 0.8, c[1]], [e.pos.x + lx * 0.1, gy + 1.78, e.pos.z + lz * 0.1], { lens: tall ? 0.85 : 0.72, hand: 0.003 }); await d.wait(0.5);
        if (e.loop) { e.loop.removeFromParent(); e.loop = null; } e.keepWhirl = true; e.whirl.visible = true; e.hank.visible = false; d.tween(0.3, (u) => { e.hailK = es(u); }).catch(() => {});
        const sw = d.every((dt) => { e.whirl.spin(dt, 22); if (G.time > n) { n = G.time + 0.22; SFX.swing(0.42); } });
        await d.wait(1.7); sw(); e.keepWhirl = false; e.whirl.visible = false; }
      cam.hold(wa3(tall ? 1.8 : 0.8, 6.6, -12.0), wa3(4.3, 0.9, 9), { lens: tall ? 0.9 : 0.75 }); // back over the south end's heads, for the blades
      for (const e of w1) d.wait(rnd(0, 0.6)).then(() => { e.guard = 1; }, () => {}); await d.wait(1.4); ui.hideDialogue();
      for (const e of w1) { e.layer = null; e.hailK = 0; e.hails = 0; e.fixK = 0; e.aimK = 0; if (e.loop) { e.loop.removeFromParent(); e.loop = null; } }
      // The one in red gives the order and does not stay for it: he goes back up the wash through his own, and is gone. He is the one
      // on the bank with the javelin after, and at the mouth of the narrows. (Owner, 19 Dec 2026: "maybe a group leader for each raid
      // group. One of them could be the javelin thrower who comes later?") Nothing done to him here puts him down (`spare`).
      w1.splice(w1.indexOf(lead), 1); lead.hold = true; lead.spare = true; lead.guard = 0; lead.gait = 1; lead.pace = 1; lead.to = [lead.pos.x - WASH.x - 1.0, 39.5];
      const tL = G.time, goes = d.every(() => { if (lead.gone) return; tread(lead, 3.4); if (lead.pos.z - WASH.z > 37 || G.time - tL > 8) { lead.vel.set(0, 0, 0); lead.setVisible(false); lead.gone = true; } });
      walk(); going.clear(); north.forEach((e, i) => { if (e === lead) return; e.gait = 1; e.guard = 1; e.cd = rnd(0.8, 2.5); if (i % 4 === 1) e.mark = S.hale; else if (i % 4 === 3) e.mark = S.wren; }); // (the rest are the corporal's, or whoever they pick: Enemy.share)
      south.forEach((e, i) => { e.hold = true; e.gait = 2.1; e.vel.set(0, 0, 0); e.mark = i < 2 ? Co : i < 4 ? S.brann : null; }); // (the two with the nooses are the boy's, two are Brann's, and three come on past him)
      for (const a of [S.hale, S.wren, S.brann, Co]) { a.vel.set(0, 0, 0); a.cineBlock = false; a.stepRound = false; a.setMode('battle'); }
      Co.post = [...wa(...cAt), sitF]; Co.postR = 4.5; S.brann.post = [...wa(...MARK.brann), PI]; S.brann.standBy = true; // (the boy over the old man, as he was told; Brann holds the south end, and picks no fight until it comes)
      // (What a tallyman carried lies by him when he is down: Enemy.die. The pale coils that every raider dropped are gone.)
      SFX.amb('wind', 0.26, 3); L.wash.still(false); playMusic('gait', { cross: 1, fade: 0.8, over: true }); standing(); G.snareMax = 3; give(); G.beat = 'bend'; G.maxAtk = 2; ui.objective('Hold the bend'); // (standing: from now on one of the Veiled is up on the high rocks over the narrows, far down the wash, and nothing points at him) // (the music comes in with the first of them, and not before)
      // The south end: it stands a while, comes on at a walk, and is let go when it is close to anyone (or struck, or after nine seconds).
      const tG = G.time; let out = 0; const loose = () => { if (out) return; out = 1; come(); for (const e of south) { e.hold = false; e.gait = 1; e.guard = 1; e.cd = rnd(0.5, 1.8); } S.brann.standBy = false; };
      const come = d.every(() => { const t = G.time - tG; if (t > 9 || south.some((e) => !e.dead && (e.hp < e.maxHp || e.dist(P) < 6 || e.dist(S.brann) < 4.5))) { loose(); return; }
        if (t > 3.5) for (const e of south) { if (!e.dead) tread(e, 1.5); } }); for (const e of south) e.to[1] += 6;
      // The boy has a floor under his health here: he has to be on his feet after. (Owner, 18 Dec 2026: "Corin yells corporal in the
      // middle of the fight but I don't know why". His shout when the two with nooses got to him, and the objective that sent the
      // corporal back to him, are gone: the order says who they are for, and they can be seen going to him.)
      const FLOOR = 45, boy = d.every(() => { if (Co.hp < FLOOR) Co.hp = FLOOR; });
      const left = () => w1.filter((e) => !e.dead).length, t0 = G.time;
      // (Owner, 19 Dec 2026, third batch: "the first fight goes by really quick. Maybe we need more ropers, and they don't have to break
      // and run necessarily." They do not break at three left now. When five are left a second lot comes up out of the narrows at a
      // run, three of the five with rope; and it is only the last two of all of them who run.)
      await d.until(() => left() <= 5 || G.time - t0 > 150); loose();
      if (G.time - t0 <= 150) { say([['Brann', 'More of them! More rope!', 2.4]]); // (a draft)
        for (const [k, x, z] of [['tallyman', 1.4, -12.5], ['raider', -0.2, -13.2], ['tallyman', 2.4, -13.8], ['runner', -1.2, -14.4], ['tallyman', 1.0, -15.0]]) { const e = G.spawn(k, ...wa(x, z)); e.cd = rnd(1.5, 3.2); w1.push(e); }
        await d.until(() => left() <= 2 || G.time - t0 > 260); }
      boy(); Co.postR = null; Co.hp = Math.max(Co.hp, Co.maxHp * 0.6);
      for (const e of w1) e.flee();
      if (left()) say([['Hale', "They're breaking! Look at them run!", 2.6]]);
      await d.until(() => !G.enemies.some((e) => !e.dead && e !== lead && e !== one) && G.time > quiet); goes(); if (!lead.gone) { lead.setVisible(false); lead.gone = true; }
      rallyAll(); ui.objective(''); await d.wait(0.8); await settled(d, 1); take(); G.freezeAI = true; ui.fade(1, 0.35); await d.wait(0.45); hush(); // (the music goes out under the next shot, slowly)
    }

    // ======== From the end of the bend's fight, in order. (Owner, 19 Dec 2026, on the third and fourth batches: "Something just feels
    // off. Too many moving pieces happening at once. I liked the focus duel with the yard hand and the veiled." His order: they beat
    // them; everybody pants; Corin points out a lone Veiled; Corin starts to move and the yard hand says no, stay with the drover; the
    // yard hand and the squad go out, and it is a duel; he pants and walks slowly back to the group; a javelin is thrown at the drover
    // and Corin is taken; then the rumbling, the one he killed stands up, and more jump down, between them and the boy. Director's
    // version; every line a draft.) Two climaxes were stacked in one scene: the taking and the duel ran at once, and the camera cut
    // between the boy, the squad at the bend and the corporal. In order, the duel is the stillness and the taking is its price: the one
    // on the rocks was the lure, and nobody says so. "Stay with him" is the line that loses the boy; and it is Hale's loyalty ("Not
    // alone, you don't.") that leaves the wagons open.
    // Cut with it: the five who came on after the taking and the squad holding the bend against them, "Go! We have these!", the shots
    // 'under', 'drop' and 'between', the haul south and the haul during the duel, the squad's run up behind the risen man, Wren's
    // "Corporal! Up on the banks!", the fork south of the narrows and the watchers on its rims.
    const sm = (u) => u * u * (3 - 2 * u), three = () => [S.hale, S.brann, S.wren], LN = [[-36, 0], [-24, -3], [-12, -1], [-2, 4], [8, 8], [19, 7], [29, 2], [38, -3]];
    // the middle of the bed at z, and which way it runs north there (local; world/wash.js LINE)
    const bedX = (z) => { for (let i = 1; i < LN.length; i++) if (z <= LN[i][0] || i === LN.length - 1) return lerp(LN[i - 1][1], LN[i][1], clamp((z - LN[i - 1][0]) / (LN[i][0] - LN[i - 1][0]), 0, 1)); return 0; };
    const bedT = (z) => { const x = bedX(z + 0.5) - bedX(z - 0.5), l = Math.hypot(x, 1); return [x / l, 1 / l]; };
    const freeAt = (x, z, m = 0.7) => WAREA.some((c) => Math.hypot(x - c.x, z - c.z) < c.r - m) && !OBSTACLES.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.55); // (world: on the sand, and off the rocks)
    // Places in a line across the bed (world): through (cx, cz), square to the way `t`; `offs` are tried in turn, and the first `n`
    // that are clear ground with nobody on them are taken.
    const across = (cx, cz, t, offs, who = [P, one], n = 3) => { const out = [];
      for (const o of offs) { if (out.length >= n) break; const x = cx + t[1] * o, z = cz - t[0] * o; if (freeAt(x, z) && who.every((f) => !f || Math.hypot(f.pos.x - x, f.pos.z - z) > 1.3)) out.push([x, z]); }
      while (out.length < n) out.push([cx + t[1] * (out.length - 1) * 1.7, cz - t[0] * (out.length - 1) * 1.7]);
      return out; };
    // A soldier's head goes after someone (and his chest a little), eased; `pant`: and he is out of breath. Cleared with layer = null.
    const eyesOn = (a, who, pant) => { let y = 0; a.layer = function (c) { const src = pant ? panting.call(this, c) : c, o = this._ey || (this._ey = new Float32Array(c.length)); o.set(src); const f = who();
      if (f) y += (clamp(wrap(Math.atan2(f.pos.x - this.pos.x, f.pos.z - this.pos.z) - this.face), -1.15, 1.15) - y) * 0.07; o[JI.neck * 3 + 1] += y * 0.75; o[JI.chest * 3 + 1] += y * 0.2; return o; }; };
    const pbase = Object.getPrototypeOf(P).layer, winded = () => { P.layer = (c) => panting.call(P, pbase.call(P, c)); }; // (the corporal out of breath; `delete P.layer` when he has it back)
    // The boy's buckler, off his arm as he is pulled away, lying where he knelt (it is what the corporal stops at, at the end).
    const BK = (() => { const mx = (FROM[0][0] + FROM[1][0]) / 2 - KN[0], mz = (FROM[0][1] + FROM[1][1]) / 2 - KN[1], l = Math.hypot(mx, mz); return [KN[0] + (mx / l) * 1.15, KN[1] + (mz / l) * 1.15]; })();
    let bkl = null; const dropBuckler = () => { if (bkl) return; bkl = G.prop(buckler()); const [x, z] = wa(...BK), y = L.height(x, z); bkl.position.set(x, y + 0.04, z); bkl.lookAt(x + 0.25, y + 1, z - 0.15); };
    const Q0 = [7.6, 18.4], Q1 = [9.0, 13.4], AN = wa(H[0] + bx * 0.7, H[1] + bz * 0.7); // (Q0: where the corporal gets his breath, beyond the two by the wagon; Q1: where he stops when the boy gets up to follow; AN: where he stood by the old man, which the shot of the bank is taken from)
    const MK = [bedX(-14.0), -14.0], RUN = 3.6; // (MK: his mark in the narrows as the boy is taken; RUN: how far he gets after him before the ground shakes)
    // where the three stand behind him on that mark (world)
    const behind = () => { const t = bedT(MK[1]); return across(...wa(MK[0] - t[0] * 2.7, MK[1] - t[1] * 2.7), t, [-2.2, 0.7, 2.6, -3.6, -0.8, 3.8], [one]); };

    if (lvl < 3) {
      // ---- 'spent': it is over, and nobody says so. Low in the bed south of the old man's wagon, held: Brann near, bent over with
      // his hands on his knees; Hale back against a wheel; Wren; the corporal furthest off; all of them heaving. The boy is down
      // by the old man already, out of this frame (he walked over to him here until 19 Dec 2026). The music goes out under it, slowly, and there is the wind. (A retry starts here.)
      G.beat = 'spent'; G.seenCaravan = 2; standing(); one.guard = 0;
      for (const e of G.enemies) if (e.dead && Math.hypot(e.pos.x - WASH.x - SIT[0], e.pos.z - WASH.z - SIT[1]) < 7) e.setVisible(false); // (none lying where they stand)
      const HA = [SIT[0] - bx * 0.2 + p[0] * 2.25, SIT[1] - bz * 0.2 + p[1] * 2.25];
      Co.rally(); Co.post = null; Co.postR = null; Co.setMode('cine'); Co.vel.set(0, 0, 0); Co.guard = 0; Co.cineBlock = false; Co.layer = null; Co.rig.wTip.parent.visible = false; // (his sword put up: he has the old man to lift)
      Co.place(...wa(...KN), 0); Co.face = Co.pface = Co.angleTo(drover); Co.play(C(0.1, [0, PZ.kneelBy]), 0.01); // (owner, 19 Dec 2026, seventh batch: his walk over to the old man was long, and he slid: "just move to him being by the driver". He is down by him from the first frame)
      P.place(...wa(...Q0), PI - 0.3); P.state = 'loco'; P.stop(0.05); P.lock = null; P.walk = null; P.lookY = 0; P.lookP = 0.3; winded();
      for (const [a, x, z, f] of [[S.hale, ...HA, sitF], [S.brann, 10.6, 11.2, 2.3], [S.wren, 6.2, 15.4, 2.6]]) { a.rally(); a.setMode('cine'); a.post = null; a.postSp = null; a.postR = null; a.standBy = false; a.guard = 0; a.cineBlock = false; a.place(...wa(x, z), f); a.stop(0.05); }
      S.hale.unbound = true; // (against the wheel: inside the wagon's own obstacle)
      S.hale.layer = function (c) { const o = panting.call(this, c); o[JI.spine * 3] -= 0.14; o[JI.neck * 3] += 0.3; return o; };
      S.brann.rig.wTip.parent.visible = false;
      S.brann.layer = function (c) { const o = panting.call(this, c), j = (n, v) => { o[JI[n] * 3] += v; }; j('spine', 0.62); j('chest', 0.2); j('neck', -0.05); j('thL', -0.3); j('thR', -0.3); j('knL', 0.5); j('knR', 0.5);
        for (const n of ['shL', 'shR']) { const i = JI[n] * 3; o[i] = -0.62; o[i + 1] = 0; o[i + 2] = 0; } o[JI.elL * 3] = -0.12; o[JI.elR * 3] = -0.12; o[JN.length * 3 + 1] -= 0.06; return o; };
      S.wren.layer = function (c) { const o = panting.call(this, c); o[JI.neck * 3] += 0.22; return o; };
      cam.hold(wa3(tall ? 9.5 : 10.4, 0.8, tall ? 6.4 : 6.8), wa3(10.0, 1.0, 16.0), { lens: tall ? 1.4 : 1, hand: 0.003 });
      SFX.amb('wind', 0.3, 2.5); L.wash.still(false); stopMusic(8); drover.live = { k: 0.8, seed: 2 }; ui.fade(0, 0.9); await d.wait(2.8);

      // ---- 'quiet' (owner, 17 Dec 2026): on the held shot along the wagon's side. The boy gets down by the old man and means to get
      // him up, and is thanked. The old man does not go on. The boy's head comes up, and round to the south.
      G.beat = 'quiet'; witness();
      Co.play(C(0.8, [0.8, KNEEL]), 0.45); await d.wait(0.9);
      await passes(d, [['Corin', "Come on. Let's get you up."]]);
      drover.play(C(0.7, [0, PZ.sitUp], [0.7, HAND]), 0.2); { const y1 = clamp(wrap(drover.angleTo(Co) - drover.face), -0.9, 0.9); await d.tween(0.6, (u) => { drover.lookY = y1 * sm(u); }); }
      await passes(d, [['Drover', 'Thank you, boy. You stood over me the whole time.']]);
      { const y0 = drover.lookY; d.tween(0.6, (u) => { drover.lookY = y0 * (1 - sm(u)); }).catch(() => {}); } drover.play(C(0.6, [0.6, PZ.sitUp]), 0.3); await d.wait(0.7);
      let hy = 0, hp = 0, arm = 0; Co.layer = function (c) { const o = this._hl || (this._hl = new Float32Array(c.length)); o.set(c); o[JI.neck * 3 + 1] += hy; o[JI.neck * 3] += hp;
        if (arm) { const j = (n, x, y, z) => { const i = JI[n] * 3; o[i] = lerp(o[i], x, arm); o[i + 1] = lerp(o[i + 1], y, arm); o[i + 2] = lerp(o[i + 2], z, arm); }; j('shR', -1.5, 0, 0.04); j('elR', -0.06, 0, 0); j('haR', 0, 0, 0); } return o; }; // (arm: his right arm out straight before him)
      { const y1 = clamp(wrap(Co.angleTo(one) - Co.face), -1.1, 1.1); await d.tween(0.6, (u) => { hy = y1 * sm(u); hp = -0.12 * sm(u); }); } await d.wait(0.6);

      // ---- 'far': over the boy's shoulder, on a long lens, down the wash into the narrows: the pale one on his rock against the sky,
      // where he has stood since the fight began. "Corporal." His arm comes up. Then the pale one alone, from where the boy is, on a
      // longer lens still (over the shoulder he is a speck at fifty metres, and the boy's hat is half the frame): he steps off, comes
      // down into the bed, and stands there with his blade low. Nobody says what he is.
      G.beat = 'far';
      { const vx = one.pos.x - Co.pos.x, vz = one.pos.z - Co.pos.z, l = Math.hypot(vx, vz) || 1, ux = vx / l, uz = vz / l, [wx, wz] = wa(...WAGONS[1]), gy = L.height(Co.pos.x, Co.pos.z);
        const f1 = Math.atan2(ux, uz) + 0.3; Co.face = f1; Co.pface = f1; hy = -0.3; hp = -0.1; // (behind the cut he has turned on his knees to look; his head the rest of the way)
        const c = [1, -1].map((s) => [Co.pos.x - ux * 1.5 + uz * 0.55 * s, Co.pos.z - uz * 1.5 - ux * 0.55 * s]).sort((a, b) => Math.hypot(b[0] - wx, b[1] - wz) - Math.hypot(a[0] - wx, a[1] - wz))[0], to = one.vault ? one.vault.to : [one.pos.x, one.pos.z];
        const oy = L.height(one.pos.x, one.pos.z) + one.yoff; cam.hold([c[0], gy + 1.12, c[1]], [lerp(one.pos.x, to[0], 0.35), oy + (tall ? -1.2 : -0.7), lerp(one.pos.z, to[1], 0.35)], { lens: tall ? 0.6 : 0.42, hand: 0.004 }); } // (aimed under him: he is in the top of the frame, and where he lands is in it)
      await d.wait(0.7); ui.say('Corin', 'Corporal.', 1.8); await d.wait(0.4); await d.tween(0.45, (u) => { arm = sm(u); }); await d.wait(1.0);
      { const gy = L.height(Co.pos.x, Co.pos.z) + 1.5, oy = L.height(one.pos.x, one.pos.z), to = one.vault ? one.vault.to : [one.pos.x, one.pos.z], ty = (oy + one.yoff + 1.9 + L.height(...to)) / 2; // (and him, alone, from where the boy is: the rock he stands on and the sand he comes down to)
        cam.hold([Co.pos.x, gy, Co.pos.z], [lerp(one.pos.x, to[0], 0.5), ty, lerp(one.pos.z, to[1], 0.5)], { lens: tall ? 0.26 : 0.2, hand: 0.002 }); } await d.wait(1.3);
      one.hold = false; { const t1 = G.time; await d.until(() => !one.vault || G.time - t1 > 4); } one.hold = true; one.guard = 0; one.vel.set(0, 0, 0); await d.wait(1.3); ui.hideDialogue(); // (he steps off: his built jump, and stands where he lands)

      // ---- 'stay': the corporal, low from in front, the boy beyond him. He has started off, and the three get up and come with him
      // (owner, 19 Dec 2026, eighth batch: "him and the posse start walking to the single veiled"; Hale's "Not alone, you don't." and
      // its scene are cut). The boy gets up to follow; he stops, his head half round. "No, Corin. Stay with him." The boy goes back down by the old man.
      G.beat = 'stay'; arm = 0; hy = hp = 0; Co.layer = null; { const pb = Object.getPrototypeOf(P).layer; P.layer = (c) => { const o = pb.call(P, c); o[JI.haR * 3] += HANG; return o; }; } P.lookP = 0; // (his sword point-down, as the boy's by the old man, until it is given back: down at rest it lay across the old man beyond him in the frame of "No, Corin. Stay with him.", owner, 20 Dec 2026, an audit of stances)
      P.place(...wa(9.0, 17.4), PI); P.stop(0.05); P.walk = { x: WASH.x + Q1[0], z: WASH.z + Q1[1], sp: 1.7 };
      Co.face = Co.angleTo(drover);
      { const c = wa(8.2, 10.4), gy = L.height(...wa(...Q1)); cam.hold([c[0], L.height(...c) + 0.95, c[1]], [WASH.x + Q1[0] + 0.25, gy + 1.3, WASH.z + Q1[1]], { lens: tall ? 0.85 : 0.7, hand: 0.003 }); }
      // Where each comes to by him: beside him, clear of each other, of the casks, and of the boy's way to him and back (owner, 20 Dec
      // 2026, a look for anyone walking strangely: marks worked out from their places in the file put Brann's on Hale's,
      // so he walked into him, shoved him back and walked in place against him; and Wren's in front of where the boy kneels, so the
      // boy shoved her coming back). Brann, coming up from in front, at his right shoulder; Hale, from the wheel, behind Brann; Wren on his left. Nobody's way crosses another's.
      const [qx, qz] = wa(...Q1), qf = Math.atan2(one.pos.x - qx, one.pos.z - qz);
      const marks = [[S.hale, wa(11.2, 14.6), 1.5, 0.5], [S.brann, wa(10.5, 13.1), 1.5, 0.9], [S.wren, wa(7.5, 13.4), 1.7, 0.3]];
      const ran = marks.map(([a, [x, z], sp, t]) => d.wait(t).then(() => { a.layer = null; a.stop(0.3); return runTo(d, a, x, z, sp, 5); }).then(() => { a.vel.set(0, 0, 0); a.unbound = false; return turnTo(d, a, qf, 0.3); }).catch(() => {}));
      await d.wait(0.9); Co.stop(0.4); { const kx = WASH.x + KN[0], kz = WASH.z + KN[1], vx = qx - kx, vz = qz - kz, l = Math.hypot(vx, vz) || 1; runTo(d, Co, kx + (vx / l) * 0.9, kz + (vz / l) * 0.9, 1.6, 2).then(() => { Co.vel.set(0, 0, 0); }, () => {}); }
      { const t1 = G.time; await d.until(() => !P.walk || Math.hypot(P.pos.x - qx, P.pos.z - qz) < 0.3 || G.time - t1 > 3); } P.walk = null; P.stop(0.15); await d.wait(0.25);
      P.lookY = clamp(wrap(P.angleTo(Co) - P.face), -1.1, 1.1) * 0.85; await d.wait(0.4); ui.say(CPL, 'No, Corin. Stay with him.', 2.4); await d.wait(1.2); // (his name in it: owner, 20 Dec 2026)
      await runTo(d, Co, ...wa(...KN), 1.2, 3); Co.vel.set(0, 0, 0); await turnTo(d, Co, Co.angleTo(drover), 0.3); Co.play(C(0.7, [0.7, PZ.kneelBy]), 0.4); await d.wait(0.5); P.lookY = 0;
      await Promise.all(ran); ui.hideDialogue(); // (each run is bounded by its own timeout: none is still driving him when he goes to 'battle')
      for (const a of three()) { a.vel.set(0, 0, 0); a.layer = null; a.unbound = false; a.stepRound = false; a.setMode('battle'); a.rig.wTip.parent.visible = true; } // (Brann's sword, put up as he got his breath, back in his hand at the cut that gives it back: drawn as he straightened, it came into his hand in view)
      // They stand where they are until he has gone a couple of steps; then they come after him as ever.
      const q0 = [P.pos.x, P.pos.z]; for (const a of three()) { a.post = [a.pos.x, a.pos.z, a.face]; a.post.wait = true; a.postSp = null; a.hd = P.angleTo(one); a.tailing = false; }
      const go = d.every(() => { if (Math.hypot(P.pos.x - q0[0], P.pos.z - q0[1]) < 2.4 && G.beat === 'out') return; for (const a of three()) if (a.post && a.post.wait) a.post = null; go(); });
      SFX.amb('wind', 0.45, 2.5); delete P.layer; give(); cam.behind(P.angleTo(one) + PI, 0); G.beat = 'out'; L.goal(one.pos.x, one.pos.z); // (no objective: the pointer finds him, after its twenty seconds, for whoever has not)
    }

    if (lvl < 4) {
      // ---- 'out' and the duel (played). No music; the wind. The squad keeps pace with him down the wash and into the narrows. When
      // he is within nine metres of the pale one they stop, in a line across the bed seven metres short of him, and stand: the banks
      // are the ring's walls and they are its fourth side. The pale one waits. When the corporal comes within six metres (or strikes
      // him, or has stood off twenty-two seconds) he brings his blade up and goes round him, sidelong, at a few metres, for a few
      // seconds or until he is struck; and then he fights. (TYPES.lone, his ward, his one life and the lying still after it are as they
      // were: this is only where everyone stands.) Nobody speaks, and their heads follow it. A retry starts as they stop.
      const lineUp = (put, here) => { const t = bedT(one.pos.z - WASH.z), pts = across(one.pos.x + t[0] * 7, one.pos.z + t[1] * 7, t, [0, -2.3, 2.3, -3.7, 3.7, -1.2, 1.2]);
        three().forEach((a, i) => { const [x, z] = here ? [a.pos.x, a.pos.z] : pts[i], f = Math.atan2(one.pos.x - x, one.pos.z - z); if (put) { a.place(x, z, f); a.stop(0.05); } a.post = [x, z, f]; a.postSp = 3.2; a.postR = null; a.standBy = true; eyesOn(a, () => one); }); };
      if (lvl === 3) {
        standing(true); one.guard = 0; { const t = bedT(one.pos.z - WASH.z); P.place(one.pos.x + t[0] * 9.2, one.pos.z + t[1] * 9.2, 0); P.face = P.pface = P.angleTo(one); P.state = 'loco'; P.stop(0.05); }
        lineUp(true); one.litK = 1; Co.setMode('cine'); Co.post = null; Co.guard = 0; Co.rig.wTip.parent.visible = false; Co.place(...wa(...KN), 0); Co.face = Co.angleTo(drover); Co.play(C(0.1, [0, PZ.kneelBy]), 0.01);
        SFX.amb('wind', 0.45, 0.5); L.wash.still(false); cam.behind(P.face + PI, 0); ui.fade(0, 0.6); await d.wait(0.8); give(); cam.behind(P.face + PI, 0);
      } else { await d.until(() => P.dist(one) < 13);
        // ---- 'hold' (owner, 19 Dec 2026, eighth batch: Hale's "Hold." "doesn't make sense". His version.) Close to him, the corporal
        // sees the glass: the pale one's blade lights. His hand goes to the shard, and it is lit too: he has seen this before, and
        // they have not. He turns his head to the three behind him: stay back. (He doesn't say "I've got this".) The line is a draft.
        // (It spends a lit shard before Wren's piece lights at the wagon: the owner's call. The pale one's light goes out when he falls,
        // and is what lights again before he gets up.)
        // (Owner, 20 Dec 2026, thirteenth batch: "The shot of the glowing sword and him looking at the shard come out of no where a
        // little too early though. We should have a full clip of the hero pulling out the shard to look, not just a cut to him already
        // looking." Director's version.) Play runs into it: at 13 m the camera stops where it is and he walks on, slowing, to a stop
        // 10.5 m off, and stands: the stop is him seeing it. Then the blade, from where he stands, lighting. Then him from behind and
        // to his sword side, the lit blade beyond him: his left hand goes to his hip, where the shard is, and comes up with it as his
        // head bends to it; and on that rise the cut to his fist, the shard coming up into the frame unlit. It lights a beat behind the blade.
        await settled(d, 1); take(); G.beat = 'hold'; P.lookY = 0; cam.hold(cam.pos.toArray(), cam.look.toArray()); // (the play camera, held where it is)
        for (const a of three()) { a.post = [a.pos.x, a.pos.z, a.face]; a.postSp = null; a.postR = null; } // (the three stop where they are, about the camera, as he walks on: following, one walked past the lens. Placed behind the cut to the blade)
        { const l0 = P.dist(one) || 1, R = Math.min(10.5, l0), tx = one.pos.x + ((P.pos.x - one.pos.x) / l0) * R, tz = one.pos.z + ((P.pos.z - one.pos.z) / l0) * R, sp0 = clamp(Math.hypot(P.vel.x, P.vel.z), 1.6, 4.5);
          const slow = d.every(() => { if (P.walk) P.walk.sp = clamp(Math.hypot(P.pos.x - tx, P.pos.z - tz) * 1.3, 0.9, sp0); }); // (easing down into the stop)
          // the camera stays with the three and rises slowly as he goes on, its eye on where he stops: the edge of one of them, stopped, is in the corner of the frame as he goes on alone
          { const c0 = cam.pos.clone(), hx = c0.x - cam.look.x, hz = c0.z - cam.look.z, hl = Math.hypot(hx, hz) || 1; cam.shot([c0.x + (hx / hl) * 0.4, c0.y + 1.1, c0.z + (hz / hl) * 0.4], [tx, L.height(tx, tz) + 1.2, tz], 2.4); }
          await stroll(d, tx, tz, sp0, 3); slow(); P.walk = null; P.face = P.angleTo(one); }
        SFX.amb('wind', 0.15, 1.0); await d.wait(1.2); G.freezeAI = true; P.vel.set(0, 0, 0); P.face = P.pface = P.angleTo(one);
        // (Owner, 20 Dec 2026: "things jump around a bit, I think there is a leftover artifact shot". It was: the shot from behind the
        // three, their backs and the corporal and the pale one beyond, was the set-up for Hale's "Hold." and was held 0.8 s and never
        // come back to once the line was gone. It was cut (and the beat now opens on him walking into a stop, above). And the three, who stood two metres behind him and a metre
        // to the side, were in the lens when it was given back: they stand wider now, out of the frame behind him, in the front shot's.)
        // The three behind him (put there behind the cut: none of the shots before the front one sees them), three metres back and
        // wide of him, the third a pace further; on a screen held upright, which sees about 35 degrees across, closer in, and the front
        // shot is taken from further off on a longer lens, so that it holds them beside him.
        { const l = P.dist(one) || 1, u = [(P.pos.x - one.pos.x) / l, (P.pos.z - one.pos.z) / l], pts = across(P.pos.x + u[0] * 3.0, P.pos.z + u[1] * 3.0, u, tall ? [1.2, -1.2, 1.7, -1.7, 0.6] : [2.0, -2.0, -3.2, 3.2, 1.3, -1.3]);
          three().forEach((a, i) => { const k = i === 2 ? (tall ? 1.6 : 0.9) : 0; a.rally(); a.setMode('cine'); a.post = null; a.postSp = null; a.guard = 0; a.cineBlock = false; a.place(pts[i][0] + u[0] * k, pts[i][1] + u[1] * k, 0); a.face = a.pface = a.angleTo(one); a.stop(0.05); eyesOn(a, () => one); });
          const py = L.height(P.pos.x, P.pos.z);
          one.root.updateMatrixWorld(true); { const tip = one.rig.wTip.getWorldPosition(new T.Vector3()), hd = one.rig.J.haR.getWorldPosition(new T.Vector3()), m = tip.clone().lerp(hd, 0.5); // the blade, from where the corporal stands, on a long lens: him from the chest down, and the blade low at his side
            if (tall) { m.x = lerp(m.x, one.pos.x, 0.45); m.z = lerp(m.z, one.pos.z, 0.45); } // (upright, aimed between the blade and his middle: on the blade alone he was at the frame's edge, an arm cut off)
            cam.hold([P.pos.x - u[0] * 0.4, py + 1.5, P.pos.z - u[1] * 0.4], [m.x, m.y + (tall ? 0.35 : 0.5), m.z], { lens: tall ? 0.26 : 0.17, hand: 0.002 }); }
          // (Owner, 20 Dec 2026, sixteenth batch: the blade, the shard and Wren's piece "happen in very quick succession... this feels
          // jumpy". Director's version: the beats stay, each is held until it lands. The blade is seen dark a moment before it lights,
          // and held lit; he is seen standing a moment before his hand goes to the shard; his head comes up from the lit shard to the
          // pale one, and it goes back to his hip in the shot: the cut is on that, not on the frame it vanished in. About 3 s more.)
          await d.wait(0.8); await d.tween(2.4, (v) => { one.litK = kindle(v); }); await d.wait(1.2);
          // His hand to the shard, all in one shot: from in front of him and above, his helm to his hips (from in front and level the
          // shield on that arm hid the hand; from over his shoulder his helm did; from behind or from his sword side, his body or the
          // shield did, and it read as him standing still). His left hand goes down to his hip, comes up with the shard as his head bends
          // to it, and as it lights the camera comes slowly in to the hand. His sword hangs point-down for it (at rest it stood out at the lens).
          const fx = Math.sin(P.face), fz = Math.cos(P.face), rx = -fz, rz = fx, sc = P.scale || 1; // (forward, and his right: +x is a figure's left)
          const h = [P.pos.x + fx * 0.26 - rx * 0.15, py + 1.3 * sc, P.pos.z + fz * 0.26 - rz * 0.15]; // (where the hand comes to rest under BHOLD, fixed against him, as beadShot)
          { const pb = Object.getPrototypeOf(P).layer; P.layer = (c) => { const o = pb.call(P, c); o[JI.haR * 3] += HANG; return o; }; }
          { const sw = tall ? 0.15 : 0.45; cam.hold([h[0] + fx * 1.7 + rx * sw, h[1] + 0.7, h[2] + fz * 1.7 + rz * sw], [h[0], h[1] - 0.2, h[2]], { lens: tall ? 0.9 : 0.85, hand: 0.002 }); } // (upright, nearer square on: from further to his right one of the three stood straight up out of his helm. Not much above him: from higher his cape hid the arm going down)
          await d.wait(0.8); // (he stands a moment, facing us and the blade beyond us, before his hand moves)
          P.state = 'cine'; P.play(C(1.6, [0, TOHIP], [0.6, TOHIP], [1.6, BHOLD]), 0.35); await d.wait(0.6);
          const b = inHand(P, 0); b.scale.setScalar(0.01); d.tween(0.25, (v) => { b.scale.setScalar(0.01 + 1.99 * v); }).catch(() => {}); // (drawn out at the hip: it grows into his fingers as the hand comes away)
          await d.wait(1.15);
          { const bk = tall ? 1.15 : 0.95, up = tall ? 0.75 : 0.6, cx = tall ? 0.07 : 0.03; cam.shot([h[0] + fx * bk, h[1] + up, h[2] + fz * bk], [h[0] - fx * 0.1 + rx * cx, h[1] + 0.22, h[2] - fz * 0.1 + rz * cx], 2.4, { lens: tall ? 0.7 : 0.65, ease: 'out' }); } // (in to it, as it lights: aimed above his fist and in toward his middle, his head bent to it in the frame; from higher his helm was a dome)
          await d.wait(0.3); await glow(d, b, 1, 0.6); await d.wait(1.0);
          // his head comes up from it, to the pale one (the reverse of the blade's shot: he looks past us at him), the shard still lit in his fist;
          // and the fist goes back down to his hip with it, out of the bottom of the frame, where it is put away: the cut is on that
          { const BUP = pose({ neck: [-0.08] }, BHOLD), HIPUP = pose({ neck: [0] }, TOHIP); // (BHOLD and TOHIP with his head level)
            P.play(C(0.6, [0, BHOLD], [0.6, BUP]), 0.05); await d.wait(0.9);
            P.play(C(0.6, [0, BUP], [0.6, HIPUP]), 0.05); await d.wait(0.35); await d.tween(0.25, (v) => { b.scale.setScalar(2 - 1.99 * v); }); }
          putAway(P, b, 0.4); P.state = 'cine'; P.stop(0.3);
          // from in front of him, low, the three behind him: his head comes half round to them
          { const sd = (S.hale.pos.x - P.pos.x) * u[1] - (S.hale.pos.z - P.pos.z) * u[0] > 0 ? 1 : -1, fx = -u[0], fz = -u[1], f0 = tall ? 4.0 : 2.3, s0 = tall ? 0.35 : 0.7, at = [P.pos.x + fx * f0 + fz * s0 * sd, P.pos.z + fz * f0 - fx * s0 * sd];
            cam.hold([at[0], py + 1.45, at[1]], [P.pos.x - fx * 1.2, py + 1.35, P.pos.z - fz * 1.2], { lens: tall ? 0.8 : 0.68, hand: 0.003 });
            const y1 = clamp(wrap(P.angleTo(S.hale) - P.face), -1.1, 1.1); await d.wait(0.4); P.lookY = y1; await d.wait(0.5);
            await passes(d, [[CPL, "Stay back. He's not like the others."]]); P.lookY = 0; await d.wait(0.9); } // (0.9: held a moment after the line, as his head comes back round, before play)
          P.state = 'loco'; for (const a of three()) { a.layer = null; a.vel.set(0, 0, 0); a.setMode('battle'); }
          // Behind the cut back to play, the nearer two a pace wider of him: where the front shot holds them, at his shoulders three
          // metres back, they were in the corners of the play frame (on a phone, a helm and a shield). Neither shot sees them move.
          for (const a of three()) { const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, o = dx * u[1] - dz * u[0], bk = dx * u[0] + dz * u[1], w = tall ? 2.4 : 2.7;
            if (bk < 4.2 && Math.abs(o) < w) { const s = (o < 0 ? -1 : 1) * (w - Math.abs(o)), x = a.pos.x + u[1] * s, z = a.pos.z - u[0] * s; if (freeAt(x, z)) a.place(x, z, a.angleTo(one)); } }
          lineUp(false, true); SFX.amb('wind', 0.45, 2.5); delete P.layer; give(); cam.behind(P.angleTo(one) + PI, 0); } }
      G.seenCaravan = 3; G.beat = 'out'; L.goal(null); ui.objective('');
      { const t0 = G.time, hp0 = one.hp; one.hold = true; one.guard = 0;
        await d.until(() => P.dist(one) < 6 || one.hp < hp0 || G.time - t0 > 22);
        if (one.hp >= hp0) { // he goes round him
          one.guard = 1; let th = Math.atan2(one.pos.x - P.pos.x, one.pos.z - P.pos.z); const t1 = G.time, r0 = clamp(P.dist(one), 3.8, 6);
          const dir = freeAt(P.pos.x + Math.sin(th + 0.8) * r0, P.pos.z + Math.cos(th + 0.8) * r0, 1.2) ? 1 : -1;
          const round = d.every((dt) => { const r = clamp(P.dist(one), 3.8, 6); th += dir * dt * (1.3 / r); const vx = P.pos.x + Math.sin(th) * r - one.pos.x, vz = P.pos.z + Math.cos(th) * r - one.pos.z, l = Math.hypot(vx, vz) || 1, sp = Math.min(1.7, l * 4) * 1.14;
            one.face = one.angleTo(P); one.vel.set((vx / l) * sp, 0, (vz / l) * sp); }); // (1.14: the hold's brake, as march)
          await d.until(() => one.hp < hp0 || G.time - t1 > 3); round(); }
        one.hold = false; one.guard = 1; one.cd = 0.9; }
      G.beat = 'duel'; G.snareMax = 1;
      await d.until(() => one.state === 'felled');

      // ---- 'back'. (Owner, 16 Dec 2026: he used to be turned where he lay to face the corporal, which jumped, and the corporal stood
      // in him.) Nothing turns the body. The corporal stands over it getting his breath (his health comes back with it: the rest
      // is next); the corporal turns from him and walks back north, slowly, toward
      // the wagons; the three have not moved, and he goes through their line; their heads go with him, and they turn and come after.
      // This is his breath alone: the first was everyone's.
      d.tween(1.1, (u) => { one.litK = 1 - sm(u); }).catch(() => {}); // (his blade's light goes out as he falls)
      await d.wait(1.3); await settled(d, 1); take(); G.freezeAI = true; one.hold = true; one.duel = false; G.beat = 'back';
      const V = one;
      // (If the fight was carried up the wash to the squad's line or past it, he and the body are put back down it together, behind
      // this cut to a new angle: what follows needs the narrows north of the body clear for the corporal, the squad and the landings.)
      { const lz = V.pos.z - WASH.z, ZB = -18.5; if (lz > ZB) { const sx = WASH.x + bedX(ZB) + clamp(V.pos.x - WASH.x - bedX(lz), -2.2, 2.2) - V.pos.x, sz = WASH.z + ZB - V.pos.z; for (const o of [V, P]) { o.pos.x += sx; o.pos.z += sz; o.root.position.x += sx; o.root.position.z += sz; } } }
      V.root.updateMatrixWorld(true);
      const jw = (n) => V.rig.J[n].getWorldPosition(new T.Vector3()), hd = jw('neck'), ft = jw('anL').add(jw('anR')).multiplyScalar(0.5); // the body on the sand, from his feet to his head
      const onHim = (x, z) => { const vx = hd.x - ft.x, vz = hd.z - ft.z, t = clamp(((x - ft.x) * vx + (z - ft.z) * vz) / (vx * vx + vz * vz || 1), 0, 1); return [ft.x + vx * t, ft.z + vz * t]; }; // the nearest point of him to (x, z)
      const offHim = (x, z) => { const [px, pz] = onHim(x, z); return Math.hypot(x - px, z - pz); };
      const [mx, mz] = [(hd.x + ft.x) / 2, (hd.z + ft.z) / 2], [ux, uz] = bedT(mz - WASH.z); // his middle; and the way back, north up the bed (19 Dec 2026: it was on south, after the boy)
      // Where the corporal stands: where the fight left him, if that is clear of the body and on the wagons' side of it (so that his
      // way back does not go over it); else the nearest place that is (a step or two, behind the cut out of play).
      const free = (x, z, m = 0.6) => WAREA.some((c) => Math.hypot(x - c.x, z - c.z) < c.r - m) && !OBSTACLES.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.4);
      const okAt = (x, z) => offHim(x, z) >= 1.3 && (x - mx) * ux + (z - mz) * uz >= -0.2 && free(x, z);
      let M0 = [P.pos.x, P.pos.z];
      if (!okAt(...M0)) { let bd = 1e9, b = null; for (let i = 0; i < 36; i++) { const a = (i / 36) * PI * 2; for (const r of [1.8, 2.3, 2.9]) { const x = mx + Math.sin(a) * r, z = mz + Math.cos(a) * r, l = Math.hypot(x - P.pos.x, z - P.pos.z); if (l < bd && okAt(x, z)) { bd = l; b = [x, z]; } } }
        M0 = b || [mx + ux * 2.3, mz + uz * 2.3]; }
      const toBody = () => Math.atan2(mx - P.pos.x, mz - P.pos.z);
      P.place(M0[0], M0[1], Math.atan2(mx - M0[0], mz - M0[1])); P.state = 'loco'; P.stop(0.1); P.lock = null; P.calm = true; P.walk = null; P.lookY = 0; P.lookP = 0.38; winded();
      { const h0 = P.hp; P.st = 100; d.tween(6, (u) => { if (!P.dead) P.hp = lerp(h0, 100, sm(u)); }).catch(() => {}); } // (his health back by the time the rest come)
      // The three, on a line across the bed a few steps up it from him, a gap in it where he will go through; they have watched it all.
      const LC = [M0[0] + ux * 3.2, M0[1] + uz * 3.2], line = across(...LC, [ux, uz], [-2.0, 2.0, -3.5, 3.5, -5.0, 5.0]);
      three().forEach((a, i) => { a.rally(); a.setMode('cine'); a.post = null; a.postSp = null; a.standBy = false; a.guard = 0; a.place(...line[i], 0); a.face = a.pface = Math.atan2(mx - a.pos.x, mz - a.pos.z); a.stop(0.05); eyesOn(a, () => P); });
      // A place for a camera: on the sand, off the rocks and the body, and with nobody standing in it or in front of it on the way to `to` (bar `skip`).
      const camOk = (x, z, to, skip = []) => free(x, z, 0.8) && offHim(x, z) > 1.0 &&
        [P, ...G.allies].every((o) => { if (skip.includes(o)) return true; const px = o.pos.x, pz = o.pos.z; if (Math.hypot(px - x, pz - z) < 1.2) return false;
          const vx = to[0] - x, vz = to[1] - z, l2 = vx * vx + vz * vz || 1, t = ((px - x) * vx + (pz - z) * vz) / l2; return t <= 0.05 || t >= 0.85 || Math.abs((px - x) * vz - (pz - z) * vx) / Math.sqrt(l2) > 0.7; });
      // 1. From the side: him standing over it, heaving for breath, looking down at it.
      // (On a phone held upright the frame is narrow: it is aimed nearer him, so that he is all in it and the body runs off the far side.)
      { const w = tall ? 0.46 : 0.5, cx = lerp(M0[0], mx, w), cz = lerp(M0[1], mz, w), vx = mx - M0[0], vz = mz - M0[1], vl = Math.hypot(vx, vz) || 1, px = -vz / vl, pz = vx / vl, lens = tall ? 1.3 : 0.85; let c = null;
        for (const rk of [true, false]) { for (const R of tall ? [5.0, 4.4, 5.8] : [4.2, 3.6, 5.0]) { for (const s of [1, -1]) for (const k of [0, 0.6, -0.6, 1.2, -1.2]) { const x = cx + px * R * s + (vx / vl) * k, z = cz + pz * R * s + (vz / vl) * k; if (!c && camOk(x, z, [cx, cz], [P]) && !(rk && rockIn(x, z, [cx, cz]))) c = [x, z]; } if (c) break; } if (c) break; }
        c ||= [cx + px * 4.2, cz + pz * 4.2]; const look = [cx, L.height(cx, cz) + 0.72, cz], cy = Math.max(L.height(...c), look[1] - 0.72) + 1.2;
        cam.shot([c[0], cy, c[1]], look, 0, { lens }); cam.shot([c[0] + (cx - c[0]) * 0.07, cy - 0.03, c[1] + (cz - c[1]) * 0.07], look, 6, { lens }); }
      await d.wait(2.8);
      // 2. (Owner, 19 Dec 2026, sixth batch: the close shot of a copper cup on the sand by the blade stood here; "just cheesy, cut that".
      // It is gone, and the cup with it; then the one on his belt too, 19 Dec 2026, "just corny".) The blade lies whole by him.
      const lb = layBlade(V, [P, ...G.allies]); await d.wait(0.6);
      // 3. From ahead of him, on his way back: he turns from the body and walks, slowly, the camera going before him and the body on
      // the sand behind him. (The camera keeps its place from him in the world, not from his facing, so it stands still while he turns.)
      const way = Math.atan2(ux, uz), lx = Math.cos(way), lz = -Math.sin(way), past = () => (P.pos.x - LC[0]) * ux + (P.pos.z - LC[1]) * uz; // (past: how far he is beyond their line)
      G.beat = 'walks'; { let side = 1; for (const s of [1, -1]) if ([0, 2].every((k) => camOk(M0[0] + ux * (k + 3.4) + lx * 1.1 * s, M0[1] + uz * (k + 3.4) + lz * 1.1 * s, [M0[0] + ux * k, M0[1] + uz * k], [P]))) { side = s; break; }
        cam.follow(P, [ux * 3.4 + lx * 1.1 * side, 1.5, uz * 3.4 + lz * 1.1 * side], [lx * 0.3 * side - ux * 1.3, 1.05, lz * 0.3 * side - uz * 1.3], { lens: 0.8 }); }
      await d.wait(0.6); P.lookP = 0.15; P.stepRound = true; await turnTo(d, P, way, 0.9); P.stepRound = false; P.lookP = 0.08;
      P.walk = { x: M0[0] + ux * 9, z: M0[1] + uz * 9, sp: 1.1 };
      { const tw = G.time; await d.until(() => G.time - tw > 2.4 || past() > -1.3); }
      // 4. From up the bed beyond their line, low: he comes on through it toward us, the body small on the sand behind him; their
      // heads go round with him as he passes, and then they turn and come after, a few steps behind.
      G.beat = 'passes'; { let c = null; for (const s of [1.3, -1.3, 2.2, -2.2, 0.5]) { const x = LC[0] + ux * 4.8 + lx * s, z = LC[1] + uz * 4.8 + lz * s; if (!c && free(x, z, 0.8)) c = [x, z]; } c ||= [LC[0] + ux * 4.8 + lx * 1.3, LC[1] + uz * 4.8 + lz * 1.3];
        cam.hold([c[0], L.height(...c) + 1.1, c[1]], [LC[0], L.height(...LC) + 1.15, LC[1]], { lens: tall ? 0.95 : 0.8, hand: 0.003 }); }
      { const tw = G.time; await d.until(() => past() > 0.9 || G.time - tw > 4); }
      three().forEach((a, i) => { const k = [-1.4, 1.3, 0.2][i]; d.wait(0.25 + i * 0.3).then(() => { a.stepRound = true; return turnTo(d, a, way, 0.6); }).then(() => { a.stepRound = false; a.layer = null; return runTo(d, a, LC[0] + ux * (0.6 - i * 0.5) + lx * k, LC[1] + uz * (0.6 - i * 0.5) + lz * k, 1.15, 5); }).then(() => { a.vel.set(0, 0, 0); }, () => {}); });
      { const tw = G.time; await d.until(() => past() > 2.7 || G.time - tw > 2.6); }

      // ---- 'walkback': at the wagons. Past the boy's shoulder and the old man, far down the bed and small, the corporal coming with
      // the three behind him. The old man, to the boy: he knew that one. The wind drops. And on the shot along the wagon's side he
      // goes on, and is stopped in the middle of a word. (The director wrote all of it for the frame along the wagon's side; that
      // frame looks north, away from the narrows, so the first line has a frame of its own that looks south.)
      G.beat = 'walkback'; for (const a of three()) { a.stepRound = false; a.layer = null; }
      delete P.layer; P.lookP = P.lookY = 0; P.walk = null;
      { const W0 = [bedX(MK[1] - 4.4), MK[1] - 4.4]; P.place(...wa(...W0), Math.atan2(MK[0] - W0[0], 4.4)); P.state = 'loco'; P.stop(0.05); P.walk = { x: WASH.x + MK[0], z: WASH.z + MK[1], sp: 1.1 };
        behind().forEach(([x, z], i) => { const a = three()[i]; a.place(x - 0.25, z - 2.5, 0); a.stop(0.05); runTo(d, a, x, z, 0.72, 8).then(() => { a.vel.set(0, 0, 0); }, () => {}); }); }
      Co.setMode('cine'); Co.layer = null; Co.place(...wa(...KN), 0); Co.face = Co.angleTo(drover); Co.play(C(0.1, [0, PZ.kneelBy]), 0.01);
      for (const e of G.enemies) if (e.dead && e !== one) e.setVisible(false); // (the bend's dead are not in this one's way)
      { const c = wa(tall ? 10.3 : 9.6, tall ? 19.6 : 19.4), cy = L.height(...c) + 1.25, [px, pz] = wa(bedX(MK[1] - 2.2), MK[1] - 2.2), bP = Math.atan2(px - c[0], pz - c[1]), bC = Math.atan2(Co.pos.x - c[0], Co.pos.z - c[1]), b = bP + wrap(bC - bP) * (tall ? 0.3 : 0.5), far = Math.hypot(px - c[0], pz - c[1]);
        cam.hold([c[0], cy, c[1]], [c[0] + Math.sin(b) * 20, cy + (L.height(px, pz) + 1.1 - cy) * (20 / far) - (tall ? 0.9 : 0.35), c[1] + Math.cos(b) * 20], { lens: tall ? 0.6 : 0.45, hand: 0.003 }); }
      let dlk = true; // (his head's turn to the boy stops writing when the next one starts)
      drover.live = { k: 0.8, seed: 2 }; { const y1 = clamp(wrap(drover.angleTo(P) - drover.face), -0.9, 0.9); drover.lookY = y1 * 0.6; /* (behind the cut: his head is already round to them) */ d.wait(2.2).then(() => { const y0 = drover.lookY, y2 = clamp(wrap(drover.angleTo(Co) - drover.face), -0.9, 0.9); return d.tween(0.7, (u) => { if (dlk) drover.lookY = lerp(y0, y2, sm(u)); }); }).catch(() => {}); }
      await d.wait(1.2); await passes(d, [['Drover', 'That one. ...I knew him. He sold water at the far wells.']]);
      SFX.amb('wind', 0.1, 2.5); L.wash.still(true); // the wind drops, and nobody remarks on it (owner, 19 Dec 2026: with it out altogether "it feels like something's broken". Down to a third, over a couple of seconds, and never to nothing)
      witness(); P.walk = null; P.place(...wa(...MK), Math.atan2(...bedT(MK[1]))); P.stop(0.05); behind().forEach(([x, z], i) => { const a = three()[i]; a.place(x, z, P.face); a.stop(0.05); }); // (behind the cut: on their marks, out of this frame)
      dlk = false; { const y0 = drover.lookY; d.tween(0.5, (u) => { drover.lookY = y0 * (1 - sm(u)); }).catch(() => {}); }
      ui.say('Drover', "In the spring he was dying. Now he—", 9); await d.wait(3.0); // (owner, 19 Dec 2026: "He couldn't lift his own cup." cut with the cup; draft)
      { const j = G.prop(javelinMesh()), end = chest(), pv = new T.Vector3(), nx = new T.Vector3(), at = (u, v) => v.lerpVectors(from, end, u).setY(lerp(from.y, end.y, u) + Math.sin(PI * u) * 0.4);
        at(0, j.position); G.beat = 'throw'; SFX.swing(1.15); await d.tween(from.distanceTo(end) / 19, (u) => { at(u, pv); at(u + 0.02, nx); j.position.copy(pv); j.lookAt(nx); });
        ui.hideDialogue(); G.beat = 'hit'; SFX.pierce(); G.shake = Math.max(G.shake, 0.12); const c = strike(j, from); blood(c, jDir, 3, true);
        // (owner, 16 Dec 2026: blood spray on the hit) a spray back out of the wound toward the thrower, and then a few weakening spurts
        // that follow his chest down as he slumps
        // (more, 16 Dec 2026, owner: "more blood for that scene") a second burst out the back, longer spurts, and a pool spreading under him
        if (opts.blood) { const out = jDir.clone().negate(); FX.blood.emit(c, 48, 3.0, 0x5e0a0e, 1.2, { vx: out.x * 2.4, vz: out.z * 2.4, up: 1.8, spread: 0.06 }); FX.gouts.emit(c, 12, 1.9, 0x5e0a0e, 1.2, { vx: out.x * 1.9, vz: out.z * 1.9, up: 1.6, spread: 0.05 });
          FX.blood.emit(c, 30, 2.4, 0x5e0a0e, 1.0, { vx: jDir.x * 2.6, vz: jDir.z * 2.6, up: 1.2, spread: 0.05 }); FX.gouts.emit(c, 6, 1.6, 0x5e0a0e, 1.0, { vx: jDir.x * 2.0, vz: jDir.z * 2.0, up: 1.0, spread: 0.04 });
          FX.stains.add(drover.pos.x + out.x * 0.35, drover.pos.z + out.z * 0.35, 0.62, 600, 6); FX.stains.add(drover.pos.x + out.x * 0.75 + out.z * 0.2, drover.pos.z + out.z * 0.75 - out.x * 0.2, 0.34, 600, 4.5);
          let t = 0, n = 0; const wound = new T.Vector3(), spurt = d.every((dt) => { t += dt; if (t < 0.24 + n * 0.32) return; if (++n > 7) { spurt(); return; }
            drover.rig.J.chest.getWorldPosition(wound); const k = 1 - n * 0.11; FX.blood.emit(wound, Math.round(16 * k), 1.2, 0x5e0a0e, 0.9, { vx: out.x * 1.8 * k, vz: out.z * 1.8 * k, up: 1.4 * k, spread: 0.03 }); FX.gouts.emit(wound, 3, 0.7, 0x5e0a0e, 0.9, { vx: out.x * 1.3 * k, vz: out.z * 1.3 * k, up: 1.1 * k, spread: 0.02 }); }); }
        drover.play(C(1.5, [0.07, pose({ spine: [-0.22], chest: [-0.14], neck: [-0.42], shL: [-0.5, 0, 0.5], shR: [-0.5, 0, -0.5] }, PZ.sitUp), 'o'], [0.3, pose({ spine: [-0.1], neck: [-0.15] }, PZ.sitUp)], [1.5, HURT]), 0.04);
        // (owner, 20 Dec 2026: "ideally the driver doesn't just die right away when he's speared... have him looking down and make him pant
        // or subtle movements in the moments after but by the time we're fighting the veiled he can go still". He slumped dead in a second
        // and a half. Now he is bent over the shaft, breathing hard; his head comes up a little to the boy when the boy kneels by him; and
        // as the boy is dragged off he sags, and is still: before the rumble.)
        d.wait(0.3).then(() => d.tween(0.8, (u) => { drover.pant = 0.85 * sm(u); })).catch(() => {}); }
      { let k = 0; Co.layer = function (c) { const o = this._flinch || (this._flinch = new Float32Array(c.length)); o.set(c); o[JI.spine * 3] -= 0.16 * k; o[JI.neck * 3] -= 0.12 * k; o[JI.shL * 3] -= 0.5 * k; return o; };
        await d.tween(0.16, (u) => { k = u; }); await d.tween(0.9, (u) => { k = 1 - 0.6 * sm(u); }); await d.wait(1.84); Co.layer = null; } // held: the boy starts back, and nobody else moves
      // Who threw it: up on the lip of the bank, in red, his arm still out after it. He looks at what he did, and steps back out of sight.
      G.beat = 'thrower'; const th = new Extra(TYPES.skirmisher.look, ...wa(...lip.at), 0, { scale: 0.96 }); th.unbound = true; th.yoff = lip.h; th.rig.wTip.parent.visible = false; th.face = th.angleTo(drover); th.play(C(1.2, [0, PZ.jf], [0.35, PZ.jf], [1.2, pose({ shR: [0.1, 0, -0.2], elR: [-0.3] }, PZ.jf)]), 0.001); th.animate(0.02, G.time);
      { const dx = from.x - AN[0], dz = from.z - AN[1], l = Math.hypot(dx, dz), c = [AN[0] + (dx / l) * 2.6 - (dz / l) * 0.8, AN[1] + (dz / l) * 2.6 + (dx / l) * 0.8]; cam.hold([c[0], L.height(...c) + 1.9, c[1]], [from.x, from.y - 0.55, from.z], { lens: 0.45, hand: 0.003 }); }
      await d.wait(1.3); th.stop(0.35); await d.wait(0.35);
      { const b = th.angleTo(drover) + PI, x0 = th.pos.x, z0 = th.pos.z; await d.tween(1.1, (u) => { th.pos.x = x0 + Math.sin(b) * 1.6 * u; th.pos.z = z0 + Math.cos(b) * 1.6 * u; th.yoff = lip.h * (1 - u * 0.2) - u * u * 1.9; }); } th.setVisible(false);

      // ---- the boy is taken (owner, 19 Dec 2026: the ropes "should be a Chekhov's gun where they actually get used"). By now the rope
      // has been on the corporal and the squad all through the bend's fight, and has been broken every time. On his knees by the old
      // man the boy hears it before anyone sees it: a whirring. Up the wash behind him, by the overturned wagon where the drivers'
      // tracks go out, two tallymen have stood up from the low rocks with their loops going round over their heads. The loops drop
      // over him, his buckler comes off his arm, and he is pulled off his knees. And the corporal and the three are thirty metres
      // off down the narrows, where the pale one took them.
      G.beat = 'kneels';
      tk = FROM.map(([x, z]) => { const e = tally(new Extra(TYPES.tallyman.look, ...wa(x, z), 0, { scale: 1 })); e.unbound = true; e.face = Math.atan2(KN[0] - x, KN[1] - z); e.watch = null; e.lookY = 0;
        e.whirl = whirlOf(e); e.whirl.visible = true; e.hank.visible = false; e.play(C(0.1, [0, PZ.hw]), 0.01); e.setVisible(false); return e; });
      const whirl = d.every((dt) => { for (const e of tk) if (e.whirl.visible) e.whirl.spin(dt, 24); });
      Co.place(...wa(...KN), 0); Co.face = Co.angleTo(drover); Co.play(C(0.1, [0, KNEEL]), 0.01);
      { const y1 = clamp(wrap(drover.angleTo(Co) - drover.face), -0.9, 0.9) * 0.5; d.tween(1.4, (u) => { const k = sm(u); drover.lookY = y1 * k; drover.lookP = -0.22 * k; drover.pant = 0.85 - 0.25 * k; }).catch(() => {}); } // (the old man's head comes up a little, to him; his breath is going)
      let hy = 0, hp = 0.25, lean = 0; Co.layer = function (c) { const o = this._hl || (this._hl = new Float32Array(c.length)); o.set(c); o[JI.neck * 3 + 1] += hy; o[JI.neck * 3] += hp; o[JI.spine * 3] += lean; return o; };
      const mid = () => [(tk[0].pos.x + tk[1].pos.x) / 2, (tk[0].pos.z + tk[1].pos.z) / 2], whir = () => { let n = 0; return d.every(() => { if (G.time > n) { n = G.time + 0.21; SFX.swing(0.42); } }); };
      // 1. from the old man's other side and in front of him: the boy's face, the dead man low in the near frame. Held. A whirring comes
      // in over it, and the boy's head comes up, and round to the north.
      { const gy = L.height(...wa(...KN)), c = wa(SIT[0] + p[0] * 1.3 + bx * 1.9, SIT[1] + p[1] * 1.3 + bz * 1.9); cam.hold([c[0], gy + 1.15, c[1]], eye(Co, 0.85), { lens: tall ? 1.05 : 0.8 }); }
      SFX.amb('wind', 0.4, 2); await d.wait(1.6);
      const wh = whir(); await d.wait(0.9);
      { const [mx2, mz2] = wa((FROM[0][0] + FROM[1][0]) / 2, (FROM[0][1] + FROM[1][1]) / 2), y1 = clamp(wrap(Math.atan2(mx2 - Co.pos.x, mz2 - Co.pos.z) - Co.face), -1.1, 1.1); await d.tween(0.5, (u) => { const k = sm(u); hy = y1 * k; hp = lerp(0.25, -0.1, k); }); } await d.wait(0.3);
      // 2. past his head, up the wash, on a long lens: the two of them standing up out of the rocks with their loops going round.
      G.beat = 'whirl'; for (const e of tk) { e.setVisible(true); e.play(C(0.45, [0, PZ.kneel], [0.45, PZ.hw]), 0.01); }
      { const [mx2, mz2] = mid(), vx0 = mx2 - Co.pos.x, vz0 = mz2 - Co.pos.z, l = Math.hypot(vx0, vz0), vx = vx0 / l, vz = vz0 / l, [wx, wz] = wa(...WAGONS[1]);
        const c = [1, -1].map((s) => [Co.pos.x - vx * 0.75 + vz * 0.34 * s, Co.pos.z - vz * 0.75 - vx * 0.34 * s]).sort((a, b) => Math.hypot(b[0] - wx, b[1] - wz) - Math.hypot(a[0] - wx, a[1] - wz))[0]; // (the side away from the wagon, close behind his head: it is in the near frame)
        cam.hold([c[0], L.height(...c) + 1.0, c[1]], [mx2, L.height(mx2, mz2) + (tall ? 1.9 : 1.5), mz2], { lens: tall ? 0.62 : 0.48, hand: 0.004 }); }
      await d.wait(1.9);
      // 3. low on the sand beside the boy: the loops come down over him, draw tight round his arms, and he is pulled off his knees and out of the frame
      G.beat = 'roped'; wh(); for (const e of tk) { e.whirl.visible = false; e.play(C(0.3, [0.12, PZ.hs], [0.3, PZ.tow]), 0.02); }
      const ha = new T.Vector3(), hb = new T.Vector3(), hc = new T.Vector3(), hand = (c, v) => { c.root.updateMatrixWorld(true); return c.rig.J.haR.getWorldPosition(v); }, chestOf = (c, v) => { c.root.updateMatrixWorld(true); return c.rig.J.chest.getWorldPosition(v); };
      const rope = tk.map(() => G.prop(cord())), fly = tk.map(() => G.prop(loopOf(0.34))), ring = loopOf(0.25, 0.03); ring.position.set(0, 0.04, 0); ring.visible = false; Co.rig.J.chest.add(ring); // (the loop round him, over his arms)
      const tie = (i, u = 1) => { hand(tk[i], ha); chestOf(Co, hb); hc.lerpVectors(ha, hb, u); if (u < 1) hc.y += Math.sin(PI * u) * 1.6; rope[i].span(ha, hc); fly[i].visible = u < 1; fly[i].position.copy(hc); fly[i].rotation.set(0.3, u * 9 + i, 0); };
      const WAYS = WAYL.map(([x, z]) => wa(x, z)); let leg = 0, gone = false; const trail = []; // (trail: the way their middle has gone; the boy is dragged along it)
      let slack = 0;
      { const [mx2, mz2] = mid(), vx0 = mx2 - Co.pos.x, vz0 = mz2 - Co.pos.z, l = Math.hypot(vx0, vz0), vx = vx0 / l, vz = vz0 / l, gy = L.height(Co.pos.x, Co.pos.z), [wx, wz] = wa(...WAGONS[1]);
        const c = [1, -1].map((s) => [Co.pos.x + vz * 2.1 * s + vx * 2.6, Co.pos.z - vx * 2.1 * s + vz * 2.6]).sort((a, b) => Math.hypot(b[0] - wx, b[1] - wz) - Math.hypot(a[0] - wx, a[1] - wz))[0]; // (side on to the pull, from the side away from the wagon)
        cam.hold([c[0], Math.max(L.height(...c), gy) + 1.8, c[1]], [Co.pos.x + vx * 0.5, gy + 0.72, Co.pos.z + vz * 0.5], { lens: tall ? 1.15 : 0.9 }); // (and from above head height: the two lines are seen running out from him across the sand; from low they crossed his chest like a pole)
        // (from down the pull, three-quarters on to him: side on and low, a barrel filled a third of an upright frame and his face was not seen)
        SFX.swing(0.6); await d.tween(0.5, (u) => { tie(0, u); tie(1, Math.max(0, u * 1.15 - 0.15)); }); tie(0); tie(1);
        SFX.stick(); G.shake = Math.max(G.shake, 0.12); ring.visible = true; Co.snared = 1; hy = 0; hp = -0.2; // (snared: his arms pinned under it, Char.apply)
        const s = d.every(() => { tie(0); tie(1); }); await d.wait(0.5); ui.say('Corin', 'Corp—', 0.9);
        Co.rig.J.shield.visible = false; dropBuckler(); // (his buckler off his arm, and on the sand where he knelt)
        Co.stop(0.12); await d.tween(0.55, (u) => { lean = -0.35 * u; const k = 7.5 * u * (2 - u); Co.vel.set(vx * k, 0, vz * k); }); s();
        for (let i = 0, n = Math.ceil(Math.hypot(mx2 - Co.pos.x, mz2 - Co.pos.z) / 0.25); i <= n; i++) trail.push([lerp(Co.pos.x, mx2, i / n), lerp(Co.pos.z, mz2, i / n)]);
        slack = Math.hypot(mx2 - Co.pos.x, mz2 - Co.pos.z); }
      ui.hideDialogue();
      // And off with him: the two turn, the lines over their shoulders, and go north up the drivers' tracks; he is dragged along the
      // way their middle has gone (`trail`), hauled in hand over hand at first.
      // a place on their way, `m` metres along it from its start, and which way it runs there
      const onWay = (m) => { let i = 0, x = WAYS[0][0], z = WAYS[0][1], left = m, wx = WAYS[1][0] - x, wz = WAYS[1][1] - z; { const l = Math.hypot(wx, wz) || 1; wx /= l; wz /= l; }
        while (left > 0 && WAYS[i + 1]) { const q = WAYS[i + 1], l = Math.hypot(q[0] - x, q[1] - z) || 1; wx = (q[0] - x) / l; wz = (q[1] - z) / l; if (l >= left) { x += wx * left; z += wz * left; left = 0; } else { left -= l; x = q[0]; z = q[1]; i++; } }
        return { x, z, ux: wx, uz: wz, leg: Math.min(i + 1, WAYS.length - 1) }; };
      setHaul = (m) => { if (gone) return; const o = onWay(m), f = Math.atan2(o.ux, o.uz); tk.forEach((e, k) => { const s = k ? 0.65 : -0.65; e.place(o.x - o.uz * s, o.z + o.ux * s, f); e.to = null; });
        Co.place(o.x - o.ux * 2.6, o.z - o.uz * 2.6, f); trail.length = 0; for (let q = 0; q <= 10; q++) trail.push([lerp(Co.pos.x, o.x, q / 10), lerp(Co.pos.z, o.z, q / 10)]); slack = 2.6; leg = o.leg; };
      whirl(); Co.unbound = true; Co.layer = function (c) { const o = this._hl || (this._hl = new Float32Array(c.length)); o.set(c); o[JI.spine * 3] -= 0.2; return o; }; // (unbound: the dune is off the walkable bed)
      for (const e of tk) { e.stop(0.3); e.work = { kind: 'haul', t0: G.time }; } // (round, the line over the shoulder, and off with him)
      const tick = d.every((dt) => {
        if (gone) return;
        const [hx, hz] = mid(), [tx, tz] = WAYS[leg];
        let vx = tx - hx, vz = tz - hz; const l = Math.hypot(vx, vz) || 1; vx /= l; vz /= l;
        if (l < 1.2 && leg < WAYS.length - 1) leg++;
        tk.forEach((e, i) => { const s = i ? 0.65 : -0.65; e.go(tx - vz * s, tz + vx * s, haul.sp); });
        { const q = trail[trail.length - 1]; if (Math.hypot(hx - q[0], hz - q[1]) > 0.25) trail.push([hx, hz]); }
        slack = Math.max(2.6, slack - dt * 2.4); // (hauled in hand over hand at first: they roped him from well off)
        let px = hx, pz = hz, back = slack; for (let i = trail.length - 1; i >= 0 && back > 0; i--) { const sl = Math.hypot(trail[i][0] - px, trail[i][1] - pz); if (sl >= back) { const q = back / sl; px += (trail[i][0] - px) * q; pz += (trail[i][1] - pz) * q; back = 0; } else { back -= sl; px = trail[i][0]; pz = trail[i][1]; } }
        const cx = px - Co.pos.x, cz = pz - Co.pos.z, cl = Math.hypot(cx, cz), cs = Math.min(haul.sp + 2.6, cl * 2.4);
        if (cl > 0.05) Co.vel.set((cx / cl) * cs, 0, (cz / cl) * cs); else Co.vel.set(0, 0, 0);
        Co.face = Math.atan2(hx - Co.pos.x, hz - Co.pos.z); tie(0); tie(1);
        if (hz - WASH.z > 64) endHaul(); // over the dune, and gone
      });
      endHaul = () => { if (gone) return; gone = true; tick(); for (const e of tk) { e.to = null; e.vel.set(0, 0, 0); e.setVisible(false); } for (const r of [...rope, ...fly]) r.visible = false; Co.vel.set(0, 0, 0); lose(); };
      haul.sp = 2.6;

      // ---- 'dragged': from behind the corporal, far down the narrows, on a long lens: the wagons, small, and the boy going away
      // north between the two. "Corporal!" He runs, and the three after him.
      G.beat = 'dragged'; { const f = Math.atan2(Co.pos.x - P.pos.x, Co.pos.z - P.pos.z), fx = Math.sin(f), fz = Math.cos(f), gy = L.height(P.pos.x, P.pos.z), bk = 4.5, sd = tall ? 0.36 : 0.95; P.face = f; P.pface = f; P.lookY = P.lookP = 0;
        for (const a of three()) a.face = a.pface = a.angleTo(Co);
        let c = null; for (const s of [1, -1]) { const x = P.pos.x - fx * bk + fz * sd * s, z = P.pos.z - fz * bk - fx * sd * s; if (!c && !rockIn(x, z, [Co.pos.x, Co.pos.z]) && three().every((a) => Math.hypot(a.pos.x - x, a.pos.z - z) > 0.9)) c = [x, z]; } c ||= [P.pos.x - fx * bk + fz * sd, P.pos.z - fz * bk - fx * sd];
        const [hx, hz] = mid(), ln = tall ? 0.35 : 0.28; cam.hold([c[0], gy + 2.1, c[1]], [Co.pos.x, L.height(Co.pos.x, Co.pos.z) + 0.9, Co.pos.z], { lens: ln, hand: 0.005 }); cam.shot([c[0], gy + 2.1, c[1]], [lerp(Co.pos.x, hx, 0.6), L.height(hx, hz) + 1.0, lerp(Co.pos.z, hz, 0.6)], 2.6, { lens: ln, hand: 0.005 }); }
      { const y0 = drover.lookY, p0 = drover.lookP, a0 = drover.pant || 0; drover.play(C(3.2, [0, HURT], [3.2, PZ.sitDead, 'i']), 0.4); // the old man, small by the wagons: his hand falls from the wound, his head goes down, and he is still
        d.tween(3.2, (u) => { const k = sm(u); drover.lookY = y0 * (1 - k); drover.lookP = p0 * (1 - k); drover.pant = a0 * (1 - k); }).then(() => { drover.pant = 0; drover.lookY = drover.lookP = 0; }, () => {}); }
      await d.wait(0.6); ui.say('Corin', 'Corporal!', 1.4); await d.wait(1.3);
      const tR = bedT(MK[1]), RT = wa(MK[0] + tR[0] * RUN, MK[1] + tR[1] * RUN), wayN = Math.atan2(tR[0], tR[1]);
      P.walk = { x: RT[0], z: RT[1], sp: 5.4 }; three().forEach((a) => { runTo(d, a, a.pos.x + tR[0] * RUN, a.pos.z + tR[1] * RUN, 5.0, 3).then(() => { a.vel.set(0, 0, 0); }, () => {}); });
      await d.wait(0.5); ui.hideDialogue();
      // ---- 'rumble': from up the bed ahead of him: he comes on at a run, the three behind him; and the ground shakes (grains hopping
      // on the sand, a rumble under it). He slows, and stops; his head goes round, and he turns. Behind them all, down the narrows,
      // the one he killed.
      G.beat = 'rumble'; { let c = null; for (const s of [1.0, -1.0, 1.8, -1.8]) { const x = RT[0] + tR[0] * 3.6 + tR[1] * s, z = RT[1] + tR[1] * 3.6 - tR[0] * s; if (!c && free(x, z, 0.8)) c = [x, z]; } c ||= [RT[0] + tR[0] * 3.6, RT[1] + tR[1] * 3.6];
        cam.hold([c[0], L.height(...c) + 1.15, c[1]], [RT[0], L.height(...RT) + 1.2, RT[1]], { lens: tall ? 0.95 : 0.8, hand: 0.006 }); }
      const rum = SFX.quake(0.85, { at: 1.6, in: 1.1, lp: 240 }), tmp = new T.Vector3(); let st = 0;
      const tremor = d.every((dt) => { st += dt; const I = clamp(st / 1.4, 0, 1); G.shake = Math.max(G.shake, 0.018 * I);
        for (let q = 55 * I * dt; q > 0; q -= 1) { if (q < 1 && Math.random() > q) break;
          const c = Math.random() < 0.5 ? [mx, mz, 2.6] : [lerp(cam.pos.x, cam.look.x, 0.3), lerp(cam.pos.z, cam.look.z, 0.3), 3.0], a = rnd(0, PI * 2), r = Math.sqrt(Math.random()) * c[2], gx = c[0] + Math.cos(a) * r, gz = c[1] + Math.sin(a) * r;
          FX.grit.emit(tmp.set(gx, L.height(gx, gz) + 0.03, gz), 1, 0.12, 0x76664f, 0.4, { up: rnd(0.5, 1.3) * (0.4 + I * 0.6), spread: 0.02 }); } });
      { const t1 = G.time; await d.until(() => !P.walk || Math.hypot(P.pos.x - RT[0], P.pos.z - RT[1]) < 0.4 || G.time - t1 > 2); } P.walk = null; P.stop(0.2); await d.wait(0.5); // he stops
      P.lookY = clamp(wrap(toBody() - P.face), -1.2, 1.2); await d.wait(0.7); // his head goes round to it
      P.stepRound = true; await turnTo(d, P, toBody(), 0.8); P.stepRound = false; P.lookY = 0; P.lookP = 0.05;
      for (const a of three()) { a.vel.set(0, 0, 0); a.stepRound = true; turnTo(d, a, Math.atan2(mx - a.pos.x, mz - a.pos.z), 0.6).then(() => { a.stepRound = false; }, () => {}); } await d.wait(0.6);
      // His hand, and the blade lying by it: whole, and the light coming up in it (lying face down his blade is under him: a copy laid flat by his hand).
      G.beat = 'hand';
      { const to = [lb.mid.x, lb.mid.y, lb.mid.z], away = lb.at.clone().sub(lb.mid).setY(0).normalize();
        cam.shot([lb.at.x, lb.at.y, lb.at.z], to, 0, { lens: 0.75 }); cam.shot([lb.at.x + away.x * 0.12, lb.at.y + 0.03, lb.at.z + away.z * 0.12], to, 3, { ease: 'out' }); }
      await d.tween(1.5, (u) => { V.litK = kindle(u); });
      // And he is up: off his hands and onto his feet in a breath, in a burst of sand, turning to them as he comes.
      G.beat = 'rise'; lb.wj.visible = true; lb.sw.removeFromParent(); V.ward = false; V.maxHp = TYPES.veiled.hp * 1.2; // (he gets up as one of the rest: no ward, and RISE of this)
      { const c = lowCam(V, V.angleTo(P)); cam.shot([c.at[0], c.cy, c.at[1]], c.mid, 0, { lens: 0.85 }); cam.shot([c.at[0] + c.ax * 0.7, c.cy + 0.55, c.at[1] + c.az * 0.7], [V.pos.x, c.gy + 1.05 * V.scale, V.pos.z], 0.9, { ease: 'out' }); } // low on the sand by him, giving ground and rising with him
      V.upClip = CL.spring; V.upHop = 0.4; V.stay = 0.01; await d.until(() => V.state === 'rising');
      tremor(); rum(0.35); G.shake = Math.max(G.shake, 0.15); poof(V.pos, 0.75); FX.grit.emit(tmp.set(V.pos.x, V.pos.y + 0.2, V.pos.z), 16, 2.4, 0x8a6f4a, 0.9, { spread: 0.6, up: 1.6 }); // (a bigger cloud hid him)
      { const f0 = V.face, df = wrap(V.angleTo(P) - f0); d.wait(0.12).then(() => d.tween(0.36, (u) => { V.face = wrap(f0 + df * sm(u)); })).catch(() => {}); }
      d.wait(0.48).then(() => SFX.stick(), () => {});
      await d.until(() => V.state !== 'rising'); d.tween(1.2, (u) => { V.litK = 1 - u; }).catch(() => {});
      await d.wait(0.9); P.lookP = 0; P.calm = false;
      // (Behind the cut to the banks: he is turned north again, to the boy; the three stay turned to the one who got up.)
      P.face = P.pface = wayN;
    } else { // (a retry: the old man dead and the boy gone; the corporal where the ground stopped him, the three behind him, and behind them the one he cut down, on his feet)
      strike(G.prop(javelinMesh()), from); drover.play(C(0.1, [0, PZ.sitDead]), 0.01); if (opts.blood) { FX.stains.add(drover.pos.x, drover.pos.z, 0.7, 600); FX.stains.add(drover.pos.x + bx * 0.5, drover.pos.z + bz * 0.5, 0.36, 600); }
      dropBuckler(); lose(); G.quiet = true; SFX.amb('wind', 0.5, 0.5); L.wash.still(false);
      const tR = bedT(MK[1]); P.place(...wa(MK[0] + tR[0] * RUN, MK[1] + tR[1] * RUN), Math.atan2(tR[0], tR[1])); P.state = 'loco'; P.stop(0.05);
      one = G.spawn('lone', ...wa(bedX(-21.5), -21.5), { lives: 0 }); one.maxHp = TYPES.veiled.hp * 1.2; one.hp = one.maxHp * 0.62; one.hold = true; one.mineT = 1e9; one.face = one.angleTo(P); one.root.rotation.y = one.face;
      behind().forEach(([x, z], i) => { const a = three()[i]; a.rally(); a.setMode('cine'); a.post = null; a.place(x + tR[0] * RUN, z + tR[1] * RUN, 0); a.face = a.pface = a.angleTo(one); a.stop(0.05); });
      { const t = wa(MK[0] + tR[0] * (RUN + 3.4) + tR[1] * 1.0, MK[1] + tR[1] * (RUN + 3.4) - tR[0] * 1.0); cam.shot([t[0], L.height(...t) + 1.5, t[1]], eye(one, 1.2), 0, { lens: 0.8 }); } // (from ahead of them, back down the narrows: the corporal near, the three, and him beyond)
      ui.fade(0, 0.7); await d.wait(1.2);
    }

    // ---- 'wall': and the rest come down. Up at one of them on a rock of the bank against the sky; then, from high behind the
    // squad looking north: six of them drop into the bed in a line across the narrows' mouth, shutting it; and beyond them, small,
    // on the face of the big dune, the boy going up the drivers' tracks between the two. The music comes in on the first shot of them.
    // (L.wash.rims: where one can stand up there. The west bank's places are the built ones; the east's are rocks on its face,
    // `east`. Each jumps to his own place in the line, if the jump is one of theirs: nine metres and a half at most, clear of the
    // rocks.) Most have nothing in their blades and fall once, a couple get up, and one has glass to the forearm. It can be won: the
    // boy is lost all the same. A retry starts here.
    G.beat = 'wall'; G.seenCaravan = 4; G.freezeAI = true; one.hold = true;
    for (const a of three()) { a.vel.set(0, 0, 0); a.layer = null; a.stepRound = false; a.standBy = false; a.post = null; a.postSp = null; a.unbound = false; a.guard = 0; a.rig.wTip.parent.visible = true; if (a.mode === 'cine') a.setMode('battle'); }
    const WL = [bedX(-5.9), -5.9], wt = bedT(WL[1]), RL = [0, 1, 0, 2, 0, 1], banks = [];
    { const used = new Set(), rims = L.wash.rims.filter((r) => r.at[1] > -11.5), JD = 9.6;
      const arc = (r, to) => { for (let k = 0.1; k < 0.95; k += 0.1) { const px = lerp(r.at[0], to[0], k), pz = lerp(r.at[1], to[1], k); if (L.wash.hl(px, pz) + r.h * (1 - k * k) + Math.sin(PI * k) * JUMP < L.wash.top(px, pz) + 0.15) return false; } return true; }; // (local; as wash.js tries its own)
      // Each place in the line gets a rock of its own: as many filled as can be, and then the shortest jumps. (Taking the nearest in
      // turn left one place with nothing; and the place nearest the east bank is under its rocks, too close for any of them, so the
      // line is tried a little further west until all six have one.)
      let got = null;
      for (const sh of [0, -0.5, -1.0, -1.5, 0.5]) { const tos = [-4.2, -2.5, -0.8, 0.8, 2.5, 4.2].map((s) => [WL[0] + wt[1] * (s + sh), WL[1] - wt[0] * (s + sh)]), ok = tos.map((to) => { const w = wa(...to); return freeAt(...w, 0.5) && ![P, one, ...G.allies].some((f) => Math.hypot(f.pos.x - w[0], f.pos.z - w[1]) < 2.2); });
        const cost = tos.map((to, i) => rims.map((r) => { const l = Math.hypot(r.at[0] - to[0], r.at[1] - to[1]); return ok[i] && l > 2.5 && l < JD && arc(r, to) ? l : 0; })); // (0: not a jump of theirs)
        let best = null, bn = -1, bl = 1e9; const pick = [], go = (i, n, l) => { if (i === tos.length) { if (n > bn || (n === bn && l < bl)) { bn = n; bl = l; best = pick.slice(); } return; }
          if (n + tos.length - i < bn) return; for (let k = 0; k < rims.length; k++) if (cost[i][k] && !used.has(k)) { used.add(k); pick[i] = k; go(i + 1, n + 1, l + cost[i][k]); used.delete(k); } pick[i] = -1; go(i + 1, n, l); }; go(0, 0, 0);
        if (!got || bn > got.bn) got = { tos, cost, best, bn }; if (bn === tos.length) break; }
      got.tos.forEach((to, i) => { const k = got.best[i]; if (k < 0) return; const r = rims[k], w = wa(...to), l = got.cost[i][k];
        const e = G.spawn('veiled', ...wa(...r.at), { lives: RL[i], vault: { to: w, h: r.h, dur: l > 7 ? 0.9 : 0.78, arc: JUMP, stand: true } }); e.hold = true; e.rim = { h: r.h, at: wa(...r.at), to: w, side: r.side }; banks.push(e); }); }
    const veiled = [one, ...banks];
    { const who = [P, ...three()], n = who.map(() => 0); // each goes for the nearest of the four to where he lands, two to a man at most
      for (const e of banks) { let b = 0, bd = 1e9; who.forEach((w, k) => { const l = Math.hypot(w.pos.x - e.rim.to[0], w.pos.z - e.rim.to[1]); if (n[k] < 2 && l < bd) { bd = l; b = k; } }); n[b]++; if (b) e.mark = who[b]; } }
    { const up = (e) => { const dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, l = Math.hypot(dx, dz) || 1, ty = L.height(e.pos.x, e.pos.z) + e.rim.h + 1.2; // from down in the bed beside him, up at one of them against the sky
          let cx0 = 0, cz0 = 0, bs = -1e9; for (const k of [1.6, 3.0, 4.4]) for (const m of [0.9, -0.9, 2.0, -2.0]) { const cx = P.pos.x + (dx / l) * k - (dz / l) * m, cz = P.pos.z + (dz / l) * k + (dx / l) * m, vx = e.pos.x - cx, vz = e.pos.z - cz, vl = Math.hypot(vx, vz) || 1; // clear of everyone standing in the bed
            let sc = -k * 0.3 - Math.abs(m) * 0.2; for (const o of [P, one, ...G.allies]) { const wx = o.pos.x - cx, wz = o.pos.z - cz, f = (wx * vx + wz * vz) / vl, side = Math.abs(wx * vz - wz * vx) / vl; if (Math.hypot(wx, wz) < 1.0) sc -= 20; else if (f > 0 && f < 7 && side < 1.3 + f * 0.25) sc -= 10 - f; }
            if (sc > bs) { bs = sc; cx0 = cx; cz0 = cz; } }
          cam.shot([cx0, L.height(cx0, cz0) + 1.0, cz0], [e.pos.x, ty, e.pos.z], 0, { lens: 0.75, hand: 0.004 }); };
      const a = [...banks].sort((x, y) => y.rim.h + L.height(...y.rim.at) - x.rim.h - L.height(...x.rim.at))[0]; playMusic('gait', { cross: 2, fade: 2.5, over: true }); if (a) { up(a); await d.wait(1.5); } } // (the music on the first sight of them: owner, 20 Dec 2026, "showing them is justification for music". It came in as the first one landed)
    { let m = 0; for (let i = 1; i < WAYL.length && WAYL[i][1] < 50.5; i++) m += Math.hypot(WAYL[i][0] - WAYL[i - 1][0], WAYL[i][1] - WAYL[i - 1][1]); setHaul(m); haul.sp = 1.7; } // (behind the cut: the boy and the two on the dune's face, where the high shot has them; and slowly from here, the boy fighting it)
    { const c = wa(bedX(MK[1] - 7.5) - wt[1] * 0.6, MK[1] - 7.5), ly = L.height(...wa(...WL)), [tx, tz] = wa(WL[0] + wt[0] * 9, WL[1] + wt[1] * 9); cam.shot([c[0], ly + 7.2, c[1]], [tx, ly + 0.6, tz], 0, { lens: tall ? 1.0 : 0.9, hand: 0.003 }); }
    banks.forEach((e, i) => d.wait(0.5 + i * 0.22).then(() => { e.hold = false; }, () => {}));
    await d.wait(3.3);
    give(); cam.behind(Math.atan2(wt[0], wt[1]) + PI, 0); G.quiet = false; G.maxAtk = 3; one.hold = false; for (const e of veiled) e.cd = rnd(0.4, 1.4); ui.objective('Get Corin back');
    // The boy goes on up the dune and over it, in sight for ten seconds or so (sooner if the corporal could get near: he cannot be reached).
    { const tH = G.time, goes = d.every(() => { if (!S.corin) { goes(); return; } haul.sp = S.corin.dist(P) < 9 ? 4.6 : 1.7; if (G.time - tH > 10) { endHaul(); goes(); } }); }
    // The first of them to die for good: his blade breaks as he falls (Enemy.die), and the fight slows on it for a breath.
    let fallen = null, broke = false; const offK = G.on((k, e) => { if (k !== 'kill' || !veiled.includes(e.enemy)) return; e.enemy.keep = true; fallen = e.enemy; if (!broke) { broke = true; G.slow = Math.max(G.slow, 0.55); } });
    await d.until(() => veiled.every((e) => e.dead && !e.downed)); offK(); endHaul(); // (one lying still is not finished with)
    G.maxAtk = 2; ui.objective(''); stopMusic(2.5); SFX.amb('wind', 0.5, 2); await d.wait(1.2); rallyAll(); await settled(d); hush(); // (the music goes with the last of them: a few seconds of nothing but the wind, and his)

    // ---- the piece, in passing. They go on up the wash at once, after the boy. Something in the sand catches the sun; Wren breaks
    // her stride, goes down at it and takes it up: a piece of one of their blades. The others go by her. Nobody says what it is.
    // (What they make of it is said at the fire, in 'tracks'.) At the narrows' north mouth, going north.
    take(); G.freezeAI = true; G.beat = 'glass'; // (a cut, not a fade: everyone is put on his mark and the camera set before the next frame is drawn)
    // Runs under these scenes (as runTo, but one loop, and stopped by `halt`: a cut puts a runner somewhere else while he is still going).
    const legs = new Map(), dash = (a, x, z, sp) => { legs.set(a, [x, z, sp]); }, halt = (a) => { if (a) { legs.delete(a); a.vel.set(0, 0, 0); return; } for (const k of legs.keys()) k.vel.set(0, 0, 0); legs.clear(); };
    const legging = d.every(() => { for (const [a, [x, z, sp]] of legs) { const vx = x - a.pos.x, vz = z - a.pos.z, l = Math.hypot(vx, vz); if (l < 0.25) { a.vel.set(0, 0, 0); legs.delete(a); continue; } a.face = Math.atan2(vx, vz); a.vel.set((vx / l) * sp, 0, (vz / l) * sp); } });
    const [ex, ez] = [2.9, -3.4], [kx, kz] = wa(ex, ez);
    // Four of the fallen lie down the wash behind them, where they came from; the rest are out of sight.
    { const fell = G.enemies.filter((e) => e.dead), BODY = [[-1.9, -6.4], [1.3, -7.2], [-0.6, -9.2], [1.6, -10.4]]; fell.forEach((e, i) => { if (i >= BODY.length) { e.setVisible(false); return; } e.pos.x = kx + BODY[i][0]; e.pos.z = kz + BODY[i][1]; e.face = 0.8 + i * 1.9; e.yoff = 0; e.vel.set(0, 0, 0); e.setVisible(true); FX.stains.add(e.pos.x + 0.2, e.pos.z + 0.1, 0.42, 60, 3, null, 12); }); } // (12: lain a while. It is cut to with no fade now, and a new pool is seen to spread)
    clearGlass(); // (the bits of their blades lying about: the piece she finds is laid down for her, with its own bits round it)
    // Where she will kneel (on the mark, facing north, the way they are going, and the camera); where the piece lies (under her right
    // hand as she reaches for it: found by putting her in the reach for a moment); and the four of them down the wash of it, walking.
    // (Her own sword is put up from here to the chapter's end: the piece is in that hand.)
    const W = S.wren; W.rally(); W.setMode('cine'); W.post = null; W.rig.wTip.parent.visible = false; W.guard = 0;
    const kf = 0, fs = Math.sin(kf), fc = Math.cos(kf); // (her way: forward (fs, fc))
    const REACH = pose({ spine: [0.62], chest: [0.24], neck: [0.42], shR: [-0.7, 0, 0.18], elR: [-0.2], haR: [0.25], shL: [0.15, 0, 0.32], elL: [-0.7] }, PZ.kneelBy); // down on her knees, the right hand at the sand before her
    W.place(kx, kz, kf); W.play(C(0.1, [0, REACH]), 0.001); W.animate(0.05, G.time); W.root.updateMatrixWorld(true);
    const hand = W.rig.J.haR.getWorldPosition(new T.Vector3()), gy = L.height(hand.x, hand.z);
    W.stop(0.001); W.place(kx + 0.5, kz - 8.6, kf); W.set('loco'); W.vel.set(0, 0, 0); W.gait = 1; /* (in 'cine' an Ally keeps the gait of its last frame of the fight: a walk's quick steps, at a run) */ W.animate(0.05, G.time);
    const piece = makeBead().lit(0); piece.rotation.order = 'YXZ'; piece.rotation.set(-1.25, kf + PI / 2, 0.3); piece.scale.setScalar(3.0); piece.position.set(hand.x, gy + 0.03, hand.z); G.prop(piece); // a hand's length of a blade, on its side in the sand, a face tipped up to the sun
    { const q = new T.Vector3(); for (let k = 0; k < 6; k++) { const f = rnd(-0.4, 0.9), r = rnd(-0.8, 0.8); glassPiece(q.set(hand.x + fs * f + fc * r, gy + 0.25, hand.z + fc * f - fs * r), new T.Vector3(rnd(-0.3, 0.3), 0.3, rnd(-0.3, 0.3)), { size: rnd(0.05, 0.09) }); } } // the rest of it, in bits about it
    // (where she looks, and the arm the piece is in: an Ally has no lookY of its own. up: the piece held up before her.)
    let hy = 0, hp = 0, up = 0; const carry = function (c) { if (!hy && !hp && !up) return c; const o = this._hl || (this._hl = new Float32Array(c.length)); o.set(c); o[JI.neck * 3 + 1] += hy; o[JI.neck * 3] += hp;
      if (up) { const j = (n, x, y, z) => { const i = JI[n] * 3; o[i] = lerp(o[i], x, up); o[i + 1] = lerp(o[i + 1], y, up); o[i + 2] = lerp(o[i + 2], z, up); }; j('shR', -0.85, 0, 0.3); j('elR', -1.4, 0, 0); j('haR', 0.4, 0, 0); } return o; }; W.layer = carry;
    const gl = new T.Vector3(), glint = (n = 4, at) => { FX.sparks.emit(at ? gl.copy(at) : gl.set(hand.x, gy + 0.07, hand.z), n, 0.2, 0xffffff, 0.22, { grav: 0, boost: 1.6 }); }; // the sun off it (at: where it is, once it is in her hand)
    P.place(...wa(4.2, -9.0), kf); P.state = 'loco'; P.stop(0.1); P.lock = null; P.lookY = 0; P.lookP = 0; delete P.layer; P.calm = true;
    for (const [a, x, z] of [[S.hale, -0.4, -9.4], [S.brann, -2.0, -10.6]]) { a.rally(); a.setMode('cine'); a.post = null; a.layer = null; a.place(...wa(x, z), kf); a.set('loco'); a.stop(0.1); a.gait = 1; }
    // One shot, low on the sand beyond it, back down the wash: the piece in the near ground, the four of them coming on at a walk.
    // It catches the sun, and her eye; she comes in to it and goes down, and it comes up in her hand, and the others go by.
    { const R = tall ? 3.0 : 1.6; let c = null; /* (upright, further back: at a run three of the four were out of the sides of the frame at once) */
      for (const s of [0.3, -0.3, 0.7, -0.7, 0]) { const x = hand.x + s, z = hand.z + R; if (!c && freeAt(x, z, 0.6)) c = [x, z]; } c ||= [hand.x + 0.3, hand.z + R];
      const cy = Math.max(L.height(...c), gy) + 0.4, look = [kx, L.height(kx, kz) + 0.62, kz - 0.2]; cam.shot([c[0], cy, c[1]], look, 0, { lens: 0.9 }); cam.shot([c[0], cy + 0.05, c[1] - 0.12], look, 7, { lens: 0.9 }); }
    // (Owner, 21 Dec 2026, twentieth batch: "the corporal moves too slow for the urgency... he should sprint over to where Corin
    // was". Director's version: no rest between the fight and the bend. It is cut to from the fight with no fade, they run, and she
    // takes the piece up on the run: down on a knee, it is in her hand, and she is up and after them. The slow look at it that the
    // sixteenth batch gave it is gone on purpose; its own moment is when it lights, at the bend.)
    P.walk = { x: WASH.x + 7.0, z: WASH.z + 6.6, sp: 5.4 }; dash(S.hale, ...wa(3.2, 6.4), 5.0); dash(S.brann, ...wa(1.4, 6.4), 5.0); dash(W, kx, kz, 4.8);
    const nearW = (r, max) => { const t1 = G.time; return d.until(() => Math.hypot(W.pos.x - kx, W.pos.z - kz) < r || !legs.has(W) || G.time - t1 > max); };
    await d.wait(0.4); glint(); d.tween(0.4, (u) => { hp = 0.3 * sm(u); }).catch(() => {}); // her head down to it as she comes
    await nearW(2.0, 3); glint(6); dash(W, kx, kz, 2.5); await nearW(0.3, 2); halt(W); // (slowed over the last of it: from a run she slid into the kneel)
    G.beat = 'kneel';
    { const x0 = W.pos.x, z0 = W.pos.z; d.tween(0.2, (u) => { W.pos.x = lerp(x0, kx, u); W.pos.z = lerp(z0, kz, u); }).catch(() => {}); turnTo(d, W, kf, 0.2).catch(() => {}); } // (the last few centimetres, in her stride)
    W.play(C(0.4, [0.4, REACH]), 0.12); d.tween(0.3, (u) => { hp = 0.3 * (1 - u); }).catch(() => {}); await d.wait(0.45);
    G.beat = 'take'; { W.root.updateMatrixWorld(true); W.rig.J.haR.attach(piece); const p0 = piece.position.clone(), q0 = piece.quaternion.clone(), s0 = piece.scale.x, q1 = new T.Quaternion().setFromEuler(new T.Euler(1.57, 0, 0.5)), p1 = new T.Vector3(0, -0.05, 0.05); // it is in her hand
      glint(); await d.tween(0.3, (u) => { const k = sm(u); piece.position.lerpVectors(p0, p1, k); piece.quaternion.slerpQuaternions(q0, q1, k); piece.scale.setScalar(lerp(s0, 3.0, k)); }); }
    // and up, and after them: round the lens on the side away from it, and on north
    { const sd = cam.pos.x > kx ? -1 : 1; W.stop(0.25); dash(W, kx + sd * 1.7, kz + 2.2, 4.8); await d.wait(0.6); dash(W, kx + sd * 1.7, kz + 9, 4.8); }
    await d.wait(0.6); halt(); P.walk = null; hy = hp = 0; // (held a moment on the bits of it left in the sand, and cut)

    // ---- the end, at the bend (owner, 17 Dec 2026: the yard hand "is forced to abandon Corin to keep everyone else safe"; 19 Dec
    // 2026, director: it was a fork south of the narrows, and is here now, where he was taken). The wagons again: the old man
    // dead against his, the boy's buckler on the sand where he knelt, and from it the drag of his heels between two men's tracks,
    // round the overturned wagon, north up the drivers' own tracks and over the big dune. The corporal comes to the buckler and
    // stops; he turns up the drag and takes a step.
    // And it lights. Pale lit glass is the Usurper looking (see takeOut). The wind dies, as it did before the javelin: the player
    // knows it now. (The piece lit in Wren's hand here, until 22 Dec 2026.) Up the dune, along its crest against the sky where the drag goes over, the
    // rest of them stand, every blade lit: far more than the four of them could fight. They start down. He goes for the drag all the
    // same, and Hale has his arm and Brann stands in his way. He goes with the others, south, his head turned back. And black.
    G.beat = 'drag'; for (const e of G.enemies) if (e.dead) e.setVisible(false);
    SFX.amb('wind', 0.55, 0.6); L.wash.still(false); clearBlood(); if (opts.blood) { FX.stains.add(drover.pos.x, drover.pos.z, 0.7, 600, 0, null, 30); FX.stains.add(drover.pos.x + bx * 0.5, drover.pos.z + bz * 0.5, 0.36, 600, 0, null, 30); } // (the old man's is still under him: laid as old blood, dried and at its full size. Owner, 22 Dec 2026: with no fade over it now, it "renders all at once around him" as the corporal ran by)
    for (const a of [S.hale, S.brann, W]) { a.stop(0.01); a.layer = null; a.gait = 1; a.setMode('cine'); a.guard = 0; a.unbound = false; a.rig.wTip.parent.visible = a !== W; a.vel.set(0, 0, 0); a.post = null; a.postSp = null; }
    W.layer = carry; hy = hp = up = 0; P.state = 'loco'; P.stop(0.05); P.walk = null; P.lock = null; P.lookY = P.lookP = 0; delete P.layer;
    // the drag: two heel lines, a hand apart, and the two men's feet either side of them; from where he knelt, to where they stood, and away
    const DRAG = [[BK[0], BK[1]], [(FROM[0][0] + FROM[1][0]) / 2, (FROM[0][1] + FROM[1][1]) / 2], ...WAYL], drag = [];
    { let acc = 0; for (let i = 0; i < DRAG.length; i++) { if (i) acc += Math.hypot(DRAG[i][0] - DRAG[i - 1][0], DRAG[i][1] - DRAG[i - 1][1]); drag.push([...DRAG[i], acc]); } }
    const along = (s) => { for (let i = 1; i < drag.length; i++) if (s <= drag[i][2] || i === drag.length - 1) { const a = drag[i - 1], b = drag[i], k = clamp((s - a[2]) / (b[2] - a[2]), 0, 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), (b[0] - a[0]) / l, (b[1] - a[1]) / l]; } };
    { const pos = [], idx = [], quad = (x, z, tx, tz, w, h) => { const nx = -tz, nz = tx, n = pos.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const px = x + nx * w * u + tx * h * v, pz = z + nz * w * u + tz * h * v, [gx, gz] = wa(px, pz); pos.push(gx, L.height(gx, gz) + 0.014, gz); } idx.push(n, n + 2, n + 1, n, n + 3, n + 2); };
      const len = drag[drag.length - 1][2]; for (let s = 0.3; s < len; s += 0.3) { const [x, z, tx, tz] = along(s); for (const o of [-0.1, 0.1]) quad(x - tz * o, z + tx * o, tx, tz, 0.035, 0.17); } // the heels, the whole way
      for (let s = drag[1][2] + 0.4, k = 0; s < len; s += 0.62, k++) { const [x, z, tx, tz] = along(s); for (const o of [-0.85, 0.85]) { const q = o + (k % 2 ? 0.12 : -0.12); quad(x - tz * q, z + tx * q, tx, tz, 0.06, 0.13); } } // and their feet, from where they stood
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new T.Mesh(g, toon(0x8e6e4a)); m.receiveShadow = true; G.prop(m); }
    dropBuckler();
    const toDrag = Math.atan2(DRAG[1][0] - BK[0], DRAG[1][1] - BK[1]), dx = Math.sin(toDrag), dz = Math.cos(toDrag), qx = -dz, qz = dx; // (the way the drag goes from the buckler; his right: (qx, qz))
    const PT = [BK[0] - dx * 0.95 + qx * 0.5, BK[1] - dz * 0.95 + qz * 0.5]; // where he stops, short of it
    const UP = 1.5; // (how far up the drag he runs before the wind goes)
    P.place(...wa(PT[0] - 0.45, PT[1] - 4.4), 0); P.face = P.pface = Math.atan2(0.45, 4.4); S.hale.place(...wa(8.6, 6.0), 0); S.brann.place(...wa(9.9, 5.0), 0); W.place(...wa(9.0, 4.0), 0); // (far enough back to come in at a run)
    // The rest of them, on the dune's skyline as it is seen from behind the corporal at the buckler: put there now, behind the fade,
    // and hidden until he looks up the drag. How much glass is on each says how many lives are in his blade. They are off the walkable
    // ground (unbound), and are never fought.
    const ovr = (() => { const [px, pz] = wa(PT[0] + dx * UP, PT[1] + dz * UP), [cx, cz] = wa(WAYL[8][0], WAYL[8][1]), b = Math.atan2(cx - px, cz - pz), ox = Math.sin(b), oz = Math.cos(b), [wx, wz] = wa(...WAGONS[1]);
      for (const s of [-0.75, 0.75, -1.2, 1.2]) { const x = px - ox * 2.5 + oz * s, z = pz - oz * 2.5 - ox * s; if (Math.hypot(x - wx, z - wz) > 2.5 && Math.hypot(x - drover.pos.x, z - drover.pos.z) > 1.0) return { at: [x, L.height(px, pz) + 2.05, z], b, ox, oz }; }
      return { at: [px - ox * 2.5 - oz * 0.75, L.height(px, pz) + 2.05, pz - oz * 2.5 + ox * 0.75], b, ox, oz }; })();
    // (Owner, 21 Dec 2026: "The final scene with all the veiled standing in a line needs serious work". Director's version. They were
    // fourteen at even spaces along the crest, all shown at one cut: a fence. Now they stand in clumps and gaps, the drag's own line
    // left empty, each a little off square; and each waits out of sight 2.4 m down the far side, his blade dark, until 'watch' brings
    // him up over the crest (`spot`: where he comes to stand).)
    const watch = []; { const LV = [0, 2, 1, 0, 3, 1, 4, 2, 0, 0, 1, 2, 0, 1], FR = [-0.5, -0.44, -0.36, -0.22, -0.17, -0.1, -0.05, 0.06, 0.1, 0.17, 0.24, 0.33, 0.38, 0.5], ARC = tall ? 0.27 : 0.44, FWD = [0, 5.0, 0, 0, 3.0, 0, 0, 5.5, 0, 4.0, 0, 0, 6.0, 2.0], [ax, ay, az] = ovr.at; // (FWD: how far down the near face of the crest each comes to stand: on one line along it they were a fence still)
      FR.forEach((f0, n) => { const b = ovr.b + f0 * ARC, sx = Math.sin(b), sz = Math.cos(b); let bt = 0, be = -1e9; // on each bearing, the place that stands highest against the sky
        for (let t = 30; t < 52; t += 0.5) { const e = (L.height(ax + sx * t, az + sz * t) + 1.0 - ay) / t; if (e > be) { be = e; bt = t; } }
        const t1 = bt + rnd(-0.4, 0.8) - FWD[n], e = G.spawn('veiled', ax + sx * (t1 + FWD[n] + 2.4), az + sz * (t1 + FWD[n] + 2.4), { lives: LV[n] }); e.downK = FWD[n]; e.unbound = true; e.hold = true; e.litK = 0; e.fc = b + PI + rnd(-0.2, 0.2); e.face = e.fc; e.root.rotation.y = e.face; e.yoff = -1.9; e.spot = [ax + sx * t1, az + sz * t1]; e.gait = 2.1; /* (owner, 21 Dec 2026: "they just slide down the dune". At a slow walk the stride was too long for the ground covered: more steps to it, as the raiders' walk in) */ e.glint = bladeGlint(e); e.setVisible(false); watch.push(e); }); }
    // 1. Along the wagon's side, the frame the old man died in: he is in the near ground, the buckler beyond him on the sand, the drag
    // going away from it. The corporal comes in to the buckler, and stops, and looks down at it.
    { const gy = L.height(...wa(...SIT)), a = wa(SIT[0] + bx * 0.8 + p[0] * 1.9, SIT[1] + bz * 0.8 + p[1] * 1.9), t = wa(SIT[0] - p[0] * 0.5 + bx * 0.22, SIT[1] - p[1] * 0.5 + bz * 0.22), [kx2, kz2] = wa(...BK), w = tall ? 0.6 : 0.4;
      cam.hold([a[0], gy + 0.98, a[1]], [lerp(t[0], kx2, w), gy + lerp(0.86, 0.5, w), lerp(t[1], kz2, w)], { lens: tall ? 1.0 : 0.85 }); }
    // (Owner, 21 Dec 2026, twentieth batch: "he kinda walks over". He comes in at a run, the three behind him, and it is cut to from
    // the run before, with no black between.)
    P.walk = { x: WASH.x + PT[0], z: WASH.z + PT[1], sp: 5.4 }; for (const [a, x, z] of [[S.hale, 8.5, 13.6], [S.brann, 9.9, 12.9], [W, 9.0, 14.6]]) dash(a, ...wa(x, z), 5.0);
    { const t1 = G.time, far = () => Math.hypot(P.pos.x - WASH.x - PT[0], P.pos.z - WASH.z - PT[1]); await d.until(() => far() < 1.6 || G.time - t1 > 3); P.walk.sp = 2.2; await d.until(() => far() < 0.25 || G.time - t1 > 4.5); } P.walk = null; P.stop(0.15); // (braked over the last of it: at a run he went onto the buckler)
    P.lookY = clamp(wrap(Math.atan2(BK[0] - PT[0], BK[1] - PT[1]) - P.face), -1.1, 1.1); P.lookP = 0.35; await d.wait(0.7);
    // 2. He turns up the drag and takes a step. The wind goes out.
    const gy0 = L.height(P.pos.x, P.pos.z);
    P.lookY = 0; P.lookP = 0.1; P.stepRound = true; await turnTo(d, P, toDrag, 0.35); P.stepRound = false; P.walk = { x: P.pos.x + dx * UP + qx * 0.4, z: P.pos.z + dz * UP + qz * 0.4, sp: 5.4 }; // (a little to the side of it: not onto the buckler)
    SFX.amb('wind', 0.1, 1.0); L.wash.still(true); await d.wait(0.4); if (P.walk) P.walk.sp = 2.2; await d.wait(0.4); P.walk = null; P.stop(0.15); halt(); // (it is the wind going that stops him)
    // (3. The close shot of the piece lighting in Wren's hand was here. Owner, 22 Dec 2026: it "feels a little too rushed. Maybe better
    // to cut it and we can have her bring it up later in another scene". Cut: the piece is in her hand, unlit, and nothing is made of it here.)
    // 4. Over his shoulder, up the drag: the dune, and all along its crest against the sky, the rest.
    G.beat = 'watch';
    const ncx = watch.reduce((a, e) => a + e.spot[0], 0) / watch.length, ncz = watch.reduce((a, e) => a + e.spot[1], 0) / watch.length, ncy = watch.reduce((a, e) => a + L.height(...e.spot), 0) / watch.length + 0.9 - (tall ? 2.5 : 1.6), LA = tall ? 0.8 : 0.55; // (21 Dec 2026: 0.62 and 1.05 at first, where they were specks; then 0.45 and 0.7, which brought them too near: see below) // (aimed under them: they are along the top of the frame, and his helm is in the bottom of it)
    P.face = P.pface = ovr.b; P.lookP = -0.2; for (const a of [S.hale, S.brann, W]) a.face = a.pface = Math.atan2(ncx - a.pos.x, ncz - a.pos.z); hp = -0.2; // (behind the cut: all of them turned to it)
    cam.shot(ovr.at, [ncx, ncy, ncz], 0, { lens: LA, hand: 0.003 }); cam.shot([ovr.at[0] + ovr.ox * 0.25, ovr.at[1], ovr.at[2] + ovr.oz * 0.25], [ncx, ncy + 0.2, ncz], 8, { lens: LA, hand: 0.003 });
    // The crest is empty. One comes up over it, by the drag's line, and stands; and his blade lights. Two more. Then the rest, along
    // the whole crest, one after another, each blade lighting as he stands: the number grows while we look. The sound comes in with the rest.
    const rising = new Set(), comeUp = (e, lit = 1.0) => { e.setVisible(true); e.kin = lit; rising.add(e); };
    const rise = d.every(() => { for (const e of rising) { const vx = e.spot[0] - e.pos.x, vz = e.spot[1] - e.pos.z, l = Math.hypot(vx, vz); e.face = e.fc;
      if (l < 0.12) { e.vel.set(0, 0, 0); e.yoff = 0; rising.delete(e); d.tween(e.kin, (u) => { e.litK = kindle(u); }).catch(() => {}); continue; }
      e.vel.set((vx / l) * 1.5 * 1.14, 0, (vz / l) * 1.5 * 1.14); e.yoff = -1.9 * clamp((l - e.downK) / 2.4, 0, 1); } }); // (out of sight until he is over the crest; then down its face to his place) // (1.14: the hold's brake, as march)
    const shine = d.every(() => { for (const e of watch) e.glint.material.opacity = Math.min(1, e.litK) * (0.5 + 0.12 * Math.sin(G.time * 2.6 + e.dir)); }); // (the light of each blade, seen from here)
    const lone = watch[6], rest = watch.filter((e, i) => i !== 6 && i !== 4 && i !== 9);
    // (Owner, 21 Dec 2026, twentieth batch: they looked "15-20 feet away". They are thirty metres and more off; the long lenses and
    // the shot up the dune's face ('come', cut) brought them near. A lens less long here, the timings shorter, and nobody is moved
    // down the dune behind a cut. Under the end of it a few start down, at a walk; and he runs for the drag all the same.)
    await d.wait(0.4); comeUp(lone, 1.0); await d.wait(1.8); comeUp(watch[4], 0.8); await d.wait(0.25); comeUp(watch[9], 0.8); await d.wait(0.5);
    const rum = SFX.quake(0.55, { at: 0.6, in: 1.4, lp: 170 });
    rest.forEach((e, i) => { d.wait(i * 0.08).then(() => comeUp(e, 0.8)).catch(() => {}); });
    await d.wait(rest.length * 0.08 + 1.8);
    // `off`: the ones who have started down; `seen`: a shot has the dune in it (they stand still while none does).
    let seen = true; const off = new Set(), [bkx, bkz] = wa(...BK), gt = new T.Vector3();
    const down = d.every((dt) => { for (const e of watch) { if (rising.has(e)) continue; if (!seen || !off.has(e) || G.time < e.goT) { e.vel.set(0, 0, 0); continue; } const vx = bkx - e.pos.x, vz = bkz - e.pos.z, l = Math.hypot(vx, vz) || 1, sp = 1.5 * 1.14; e.face = Math.atan2(vx, vz); e.vel.set((vx / l) * sp, 0, (vz / l) * sp); // (1.14: the hold's brake, as march)
      if (Math.random() < dt * 2.5) FX.grit.emit(gt.set(e.pos.x + (vx / l) * 0.4, L.height(e.pos.x, e.pos.z) + 0.05, e.pos.z + (vz / l) * 0.4), 3, 0.9, 0x8a6f4a, 0.6, { spread: 0.4, up: 0.2 }); } });
    for (const i of [6, 4, 9, 1, 12]) { watch[i].goT = G.time + rnd(0, 0.5); off.add(watch[i]); }
    await d.wait(0.9);
    P.walk = { x: P.pos.x + dx * 5, z: P.pos.z + dz * 5, sp: 5.4 }; await d.wait(0.5); // (and he goes for it: the cut is on his first strides)
    // 6. He goes for the drag; they have him. Over Brann's shoulder, in his way, at the corporal: Hale at his arm, Wren by him with the piece.
    // (Owner, 22 Dec 2026: it "happens really quick, which is totally fine, but it's not very smooth. Revisit that frame by frame."
    // Frame by frame (test/held.mjs) it was a cut from his run to the four of them already standing, and then nothing moved for two
    // and a half seconds. Now the stop is in the shot: he comes on at his run toward the lens, Brann steps across into his way with
    // an arm out, Hale comes up at his shoulder and his hand goes onto his arm as he pulls up, Wren a stride behind. About a second.)
    G.beat = 'held'; seen = false; /* (they wait where they are while nobody sees the dune, and come on again under the last shot) */ d.tween(0.4, (u) => { hp = -0.2 * (1 - u); }).catch(() => {}); P.face = P.pface = toDrag; P.lookP = 0;
    rise(); for (const e of watch) { e.setVisible(true); if (rising.has(e)) { e.pos.x = e.spot[0]; e.pos.z = e.spot[1]; e.yoff = 0; e.vel.set(0, 0, 0); } if (rising.has(e) || e.litK < 0.05) e.litK = 1; } rising.clear(); // (whoever was not at his place yet, behind the cut)
    const pf = [P.pos.x + dx * 1.5, P.pos.z + dz * 1.5], at = (k, s) => [pf[0] + dx * k + qx * s, pf[1] + dz * k + qz * s]; // (pf: where he is stopped)
    let gH = 0, gB = 0; const grip = (s, w) => function (c) { const k = w(); if (!k) return c; const o = this._gr || (this._gr = new Float32Array(c.length)); o.set(c); const sh = s > 0 ? 'shL' : 'shR', el = s > 0 ? 'elL' : 'elR', i = JI[sh] * 3, j = JI[el] * 3; o[i] = lerp(o[i], -1.1, k); o[i + 1] = lerp(o[i + 1], 0, k); o[i + 2] = lerp(o[i + 2], 0.35 * s, k); o[j] = lerp(o[j], -0.5, k); o[JI.spine * 3] -= 0.08 * k; return o; }; // (an arm out to him, coming up as `w` goes to 1)
    S.hale.layer = grip(1, () => gH); S.brann.layer = grip(1, () => gB); /* (his shield arm: with the other, his sword stood up in the shot) */ S.hale.rig.wTip.parent.visible = false; S.brann.rig.wTip.parent.visible = false; // (their swords put up while they have him: Hale's lay across the corporal's middle in the shot, Brann's across his shins)
    for (const [a, k0, s0, k1, s1, sp] of [[S.brann, 1.25, -1.5, 1.25, 0.05, 5.0], [S.hale, -2.5, tall ? 0.6 : 0.85, -0.3, tall ? 0.55 : 0.75, 5.6], [W, -3.6, -0.8, -0.6, -0.8, 5.0]]) { a.place(...at(k0, s0), 0); a.stop(0.05); a.face = a.pface = Math.atan2(at(k1, s1)[0] - a.pos.x, at(k1, s1)[1] - a.pos.z); dash(a, ...at(k1, s1), sp); }
    P.walk = { x: pf[0], z: pf[1], sp: 5.4 };
    { const c = at(1.25 + 1.5, tall ? 0.95 : 1.3); cam.hold([c[0], L.height(...c) + 1.6, c[1]], [pf[0], L.height(...pf) + 1.45, pf[1]], { lens: tall ? 1.0 : 0.78 }); } // (from up the drag, wide of Brann's shoulder: the corporal comes at it)
    { const t1 = G.time, here = (a, r) => !legs.has(a) || G.time - t1 > r;
      d.tween(0.3, (u) => { gB = 0.6 * sm(u); }).catch(() => {}); // (Brann is across, his shield coming up, before the corporal brakes: it is he who stops him)
      await d.until(() => here(S.brann, 0.9)); halt(S.brann); S.brann.stepRound = true; turnTo(d, S.brann, wrap(toDrag + PI), 0.22).then(() => { S.brann.stepRound = false; }, () => {});
      await d.until(() => Math.hypot(P.pos.x - pf[0], P.pos.z - pf[1]) < 0.6 || G.time - t1 > 0.8); P.walk = null; P.stop(0.15); // he pulls up
      d.tween(0.4, (u) => { gH = sm(u); }).catch(() => {}); // (Hale's arm comes up over his last stride, and he turns in to him as he arrives: in one frame it was a snap)
      await d.until(() => here(S.hale, 1.0)); halt(S.hale); S.hale.stepRound = true; turnTo(d, S.hale, S.hale.angleTo(P), 0.4).then(() => { S.hale.stepRound = false; }, () => {});
      await d.until(() => here(W, 1.3)); halt(W); W.stepRound = true; turnTo(d, W, W.angleTo(P), 0.3).then(() => { W.stepRound = false; }, () => {}); }
    await d.wait(0.35); halt();
    P.lookP = -0.22; await passes(d, [['Hale', 'We go now, or none of us goes.']]); P.lookP = 0; // (a draft. His eyes over Brann's shoulder, up the dune, as it is said)
    // 7. He goes with them, last, his head turned back to the drag. From low by the old man: they come by the lens and are gone,
    // south; the buckler, the drag, and on the dune the lit ones coming down.
    G.beat = 'away'; S.hale.layer = null; S.brann.layer = null; S.hale.rig.wTip.parent.visible = true; S.brann.rig.wTip.parent.visible = true;
    const awayC = wa(SIT[0] + bx * 1.0 + p[0] * 2.9, SIT[1] + bz * 1.0 + p[1] * 2.9), awayY = L.height(...awayC) + 0.55;
    const awayT = (() => { const [kx2, kz2] = wa(...BK); return [kx2 + 0.3, L.height(kx2, kz2) + 1.0, kz2]; })(), awayL = { lens: tall ? 1.0 : 0.82 };
    cam.hold([awayC[0], awayY, awayC[1]], tall ? [lerp(awayT[0], P.pos.x, 0.6), awayT[1], lerp(awayT[2], P.pos.z, 0.6)] : awayT, awayL); // (upright, it opens turned toward him and comes back to the buckler as he goes: he and his look back were out of the side of the frame)
    // (Owner, 21 Dec 2026, twentieth batch: "the group just walks away really fast" from men who looked twenty feet off. They run now,
    // and the corporal last, with one look back over his shoulder; the rise to the dune is cut: the last picture is what he leaves,
    // the buckler and the drag and the old man, with the lit ones small on the dune beyond, far off and walking.)
    for (const [a, x, z, k] of [[S.hale, 8.9, 0.8, 0], [W, 10.2, 2.0, 0.2], [S.brann, 9.4, 3.0, 0.4]]) d.wait(k).then(() => { a.stepRound = true; return turnTo(d, a, PI, 0.4); }).then(() => { a.stepRound = false; dash(a, ...wa(x, z), 5.0); }).catch(() => {});
    seen = true; for (const e of watch) { e.goT = G.time + rnd(0, 1.0); off.add(e); } // (they come on again, all of them, at their walk)
    await d.wait(1.4); P.stepRound = true; await turnTo(d, P, PI - 0.12, 0.4); P.stepRound = false; P.walk = { x: WASH.x + 9.0, z: WASH.z + 1.5, sp: 5.4 }; if (tall) cam.shot([awayC[0], awayY, awayC[1]], awayT, 1.8, awayL); // (the last to turn)
    await d.wait(0.1); d.tween(0.75, (u) => { P.lookY = Math.sin(PI * u); }).then(() => { P.lookY = 0; }, () => {}); // (one look back, in his first strides: later, he was out of the frame before his head had turned)
    { const [kx2, kz2] = wa(...BK), vx = kx2 - awayC[0], vz = kz2 - awayC[1], t1 = G.time; await d.until(() => (P.pos.x - awayC[0]) * vx + (P.pos.z - awayC[1]) * vz < 0 || G.time - t1 > 3.5); } // (he is by the lens)
    await d.wait(2.0); rum(1.5); ui.fade(1, 1.6); await d.wait(1.8); down(); shine(); legging(); halt(); for (const e of watch) { e.vel.set(0, 0, 0); e.setVisible(false); } P.walk = null; P.lookY = 0; P.calm = false;
    for (const a of G.allies) { a.vel.set(0, 0, 0); a.layer = null; a.stepRound = false; } W.stepRound = false; ui.hideDialogue(); SFX.amb(null, 0, 1.2); await d.wait(1.0);

    // ---- home (owner, 17 Dec 2026: "a shot of the sergeant waiting and all of them essentially limping back to camp"). The well picket
    // at dusk, the fire lit behind him: the sergeant at the edge of its light, looking north, big in the near frame. Out of the dark the
    // four come in to him, slowly: Hale holding Brann up, Wren with the piece, the corporal last. He counts them. He looks past them, for
    // the fifth. Nobody says anything. Held, and black: the end of the chapter.
    if (G.offSnare) { G.offSnare(); G.offSnare = null; } G.snareMax = undefined; /* (the rope's listener and limit end with the wash) */
    G.beat = 'picket'; G.resetWorld({ site: 'front', sky: 'dusk', look: 'corporal', player: [...fr(3.6, -16.4), PI], corin: null, amb: 'fire' }); L.front.light(true); G.carry = null;
    take(); G.freezeAI = true; L.front.camp({ grave: true, night: true });
    const sgt = new Extra(TYPES.sergeant.look, ...fr(4.6, -32.4), 0.12, { scale: TYPES.sergeant.scale }); sgt.live = { k: 0.35, seed: 3.1 };
    // (owner, 21 Dec 2026: the walk back "needs work". Director's version: they came as an upright clump straight at a lens that the
    // sergeant's back half filled. Now the four are small on a long road, strung out, each walking his own way; and the last picture
    // is taken from behind the corporal, of where they stand, with a place among them empty.)
    const START = { hale: [5.9, -18.5], brann: [6.45, -18.6], wren: [8.0, -21.6], me: [3.2, -14.4] }, STOP = { hale: [6.0, -27.8], brann: [6.55, -27.9], wren: [8.0, -28.6], me: [3.2, -24.2] };
    P.place(...fr(...START.me), PI);
    const H2 = squad([[...fr(...START.hale), PI], [...fr(...START.brann), PI], [...fr(...START.wren), PI], [...fr(9, -9), PI]]); { const k = G.allies.indexOf(H2.corin); if (k >= 0) G.allies.splice(k, 1); H2.corin.dispose(); }
    for (const a of [H2.hale, H2.brann, H2.wren]) { a.setMode('cine'); a.guard = 0; a.rig.wTip.parent.visible = false; a.stop(0.01); }
    H2.hale.radius = H2.brann.radius = 0.22; // (close enough for the one to hold the other up: bodies keep their radii apart)
    // Brann's left arm over Hale's shoulders (Hale is on his left as they come south), Hale's right round him; Brann's head down, and
    // his left leg held stiff, so it trails. Wren and the corporal each alone, heads down.
    const lain = (f) => function (c) { const o = this._lm || (this._lm = new Float32Array(c.length)); o.set(c); f(o, (n, x, y, z) => { const i = JI[n] * 3; o[i] = x; o[i + 1] = y; o[i + 2] = z; }); return o; };
    H2.brann.layer = lain((o, j) => { j('shL', -0.3, 0, -1.6); j('elL', -0.7, 0, 0); o[JI.spine * 3] += 0.2; o[JI.neck * 3] += 0.32; o[JI.thL * 3] = o[JI.thL * 3] * 0.35 + 0.16; o[JI.knL * 3] *= 0.3; });
    H2.hale.layer = lain((o, j) => { j('shR', 0.25, 0, 1.2); j('elR', -0.9, 0, 0); o[JI.spine * 3] += 0.1; });
    H2.wren.layer = lain((o) => { o[JI.spine * 3] += 0.1; o[JI.neck * 3] += 0.34; });
    { const pb = Object.getPrototypeOf(P).layer; P.layer = (c) => { const o = pb.call(P, c); o[JI.spine * 3] += 0.08; o[JI.neck * 3] += 0.3; return o; }; }
    { const pc = makeBead().lit(0.25); pc.scale.setScalar(3.0); pc.position.set(0, -0.05, 0.05); pc.rotation.set(1.57, 0, 0.5); H2.wren.rig.J.haR.add(pc); } // (the piece, in her hand)
    const walkIn = [[H2.hale, STOP.hale, 0.6], [H2.brann, STOP.brann, 0.6], [H2.wren, STOP.wren, 0.72]];
    const limp = d.every(() => { for (const [a, to, sp] of walkIn) { const [tx, tz] = fr(...to), vx = tx - a.pos.x, vz = tz - a.pos.z, l = Math.hypot(vx, vz); a.gait = 2.4; /* (short steps: at this pace a full stride slides) */ if (l < 0.2) { a.vel.set(0, 0, 0); a.face = PI; continue; } const s = sp * (a === H2.wren ? 1 : 0.82 + 0.3 * Math.abs(Math.sin(G.time * 2.1))); a.face = Math.atan2(vx, vz); a.vel.set((vx / l) * s, 0, (vz / l) * s); } });
    const [mx, mz] = fr(...STOP.me), on = () => { P.walk = { x: mx, z: mz, sp: 0.85 }; }; on();
    // 1. The road. From off to the east of it, into the low sun: the four far up the road and small, one behind another, dark against
    // the light with their shadows long toward the lens, and it turns with them as they come. (An upright phone sees them from nearer
    // head on, so they stack in its narrow frame.) Half way, the corporal stops and looks back the way they came; then comes on.
    { const at = tall ? fr3(7.6, 2.6, -35.8) : fr3(13.8, 2.1, -27.0), l0 = tall ? fr3(5.2, 0.9, -20.0) : fr3(5.0, 0.9, -18.8), l1 = tall ? fr3(5.4, 0.9, -24.0) : fr3(5.4, 0.9, -24.4), lens = tall ? 0.8 : 0.72;
      cam.hold(at, l0, { lens }); cam.shot(at, l1, 9.4, { lens, ease: 'io' }); }
    SFX.amb('fire', 0.22, 2); ui.fade(0, 2.2); await d.wait(4.2);
    P.walk = null; P.stepRound = true; await turnTo(d, P, 0.25, 0.9); P.stepRound = false; await d.wait(1.7); P.stepRound = true; await turnTo(d, P, PI, 0.8); P.stepRound = false; on(); await d.wait(1.6);
    // 2. Him, from in front: he looks from one to the next as they come up, stays on the last, and then looks past them, into the north.
    G.beat = 'counts'; sgt.watch = null;
    { const [sx, sz] = [sgt.pos.x, sgt.pos.z]; cam.hold([sx - 0.5, L.height(sx, sz) + 1.6, sz + 2.4], eye(sgt, 1.62), { lens: tall ? 0.9 : 0.7 }); }
    const look = (to, dur) => { const y0 = sgt.lookY, y1 = clamp(wrap(Math.atan2(to.pos.x - sgt.pos.x, to.pos.z - sgt.pos.z) - sgt.face), -0.9, 0.9); return d.tween(dur, (u) => { sgt.lookY = lerp(y0, y1, u * u * (3 - 2 * u)); }); };
    for (const a of [H2.wren, H2.hale, H2.brann, P]) { await look(a, 0.4); await d.wait(0.35); } await d.wait(1.1);
    { const y0 = sgt.lookY; await d.tween(0.9, (u) => { const k = u * u * (3 - 2 * u); sgt.lookY = lerp(y0, 0.12, k); sgt.lookP = lerp(0, -0.2, k); }); } await d.wait(2.4); // (past them, into the dark north: for the boy)
    // 3. The gap. From behind the corporal: the four stopped where they came to, apart, the sergeant small beyond them, and nobody
    // says anything. (Behind the cut, whoever is not at his place yet is put there.)
    G.beat = 'five'; limp(); for (const [a, to] of walkIn) { a.place(...fr(...to), PI); a.vel.set(0, 0, 0); a.gait = 1; } P.walk = null; P.place(mx, mz, PI); P.vel.set(0, 0, 0);
    // Across the frame: the corporal's back, near; then nobody, and the sergeant far off in that space, facing it; then the pair, and Wren.
    { const [cx, cz] = fr(STOP.me[0] + 0.2, STOP.me[1] + (tall ? 5.5 : 3.8)), y = L.height(cx, cz), [sx, sz] = [sgt.pos.x, sgt.pos.z], to = [sx + (tall ? 0.9 : 0.8), L.height(sx, sz) + 1.0, sz], k = 0.4 / Math.hypot(to[0] - cx, to[2] - cz), lens = tall ? 1.05 : 0.62;
      cam.hold([cx, y + 1.6, cz], to, { lens }); await d.wait(5.5);
      cam.shot([lerp(cx, to[0], k), y + 1.6, lerp(cz, to[2], k)], to, 5.0, { lens, ease: 'io' }); }
    await d.wait(2.2); ui.fade(1, 2.5); await d.wait(2.9); for (const a of G.allies) { a.vel.set(0, 0, 0); a.layer = null; } delete P.layer; SFX.amb(null, 0, 1.5); await d.wait(1.2);
  },
});

// The black tents (owner, 17 Dec 2026: a chapter before the last. Back at the picket the corporal goes back out for Corin; the
// sergeant, Hale, Brann and Wren go with him; they fall on the clan's camp before light and get the boy back, and an old man of
// the clan tells them a little of the taking and the glass, and not much). Reworked whole (owner, 21 Dec 2026: "the entire
// nighttime camp chapter needs work", with leave to change story and picture; the director's version). The fire no longer
// re-tells the caravan: the empty log, he walks for the stakes, and they get up and go with him. The camp is asleep under a
// moon, and he goes down into it alone for the boy; when it wakes, the man who watched the boy ropes him and hauls him for the
// big tent, and the corporal has to get to him through the rest. Then the clan's chief, with his people watching from the tent
// mouths; he yields; the boy; the old man at his fire, briefly; and out up the gully as the sky greys. All lines are drafts.
const te = (x, z) => [TENTS.x + x, TENTS.z + z], te3 = (x, y, z) => [TENTS.x + x, y + G.level.height(TENTS.x + x, TENTS.z + z), TENTS.z + z];
stage('tents', {
  checkpoint: true, cards: true,
  async run(d) {
    const P = G.player, L = G.level, lvl = G.seenTents || 0, tall = innerWidth < innerHeight; // (a retry starts on the rim over the camp: G.seenTents 1)
    const take = () => { P.controlEnabled = false; P.lock = null; P.calm = true; G.cinematic = true; ui.cinematic(true); ui.objective(''); ui.hint(''); L.marker(null); ui.hideDialogue(); };
    const give = () => { G.cinematic = false; ui.cinematic(false); P.calm = false; cam.behind(); P.controlEnabled = true; G.freezeAI = false; };
    const eye = (c, h = 1.5) => [c.pos.x, L.height(c.pos.x, c.pos.z) + h, c.pos.z];
    const ease = (u) => u * u * (3 - 2 * u);
    // an Extra's head round to someone, eased (rule: their head turns are applied raw)
    const look = (e, to, dur = 0.5, p = 0) => { const y0 = e.lookY, p0 = e.lookP, y1 = to ? clamp(wrap(e.angleTo(to) - e.face), -0.9, 0.9) : 0; return d.tween(dur, (u) => { const k = ease(u); e.lookY = lerp(y0, y1, k); e.lookP = lerp(p0, p, k); }); };
    const SGT = TYPES.sergeant.look, SSC = TYPES.sergeant.scale;
    let gen = 0; // a few lines said in turn without stopping the game ([who, text, seconds])
    const say = (list) => { const g = gen; (async () => { for (const [who, text, dur] of list) { if (G.talking || g !== gen) return; ui.say(who, text, dur); await d.wait(dur + 0.4); } })().catch(() => {}); };

    if (!lvl) {
      // ---- the well picket, at dusk, the same day: the fire. Hale and Brann on the far log, the sergeant on his feet, Wren on
      // watch at the stakes; and the corporal standing over the near log, where the boy sat the night of the beacon, and nobody
      // sits now. He looks at it, and walks for the way out.
      const FIRE = [6.4, -38.2], toFire = (x, z) => Math.atan2(FIRE[0] - x, FIRE[1] - z), LOG = [5.6, -36.5], BY = [5.15, -35.55], HALT = [2.9, -34.5];
      ui.fade(1, 0); G.resetWorld({ site: 'front', sky: 'dusk', look: 'corporal', player: [...fr(...BY), toFire(...BY)], corin: null, amb: 'fire' }); L.front.light(true); G.carry = null;
      take(); G.freezeAI = true; L.front.camp({ grave: true, night: true }); preloadMusic('watch', 'granite');
      await d.chronicle('The black tents', ['<em>The well picket. Dusk, the same day.</em>']); ui.chronClose(); // (a place and a time: it goes by itself)
      const sit = (look, x, z, scale, name, kind, turn, seed) => { const e = new Extra(look, ...fr(x, z), toFire(x, z) + turn, { scale, name }); e.unbound = true; e.play(C(0.1, [0, SEAT(scale, kind)]), 0.01); e.live = { k: 1, seed }; return e; };
      const hale = sit(SQ('hale', OFF), 7.96, -37.2, SC('hale'), 'HALE', 'lean', 0.18, 1.3), brann = sit(SQ('brann', OFF), 8.24, -38.0, SC('brann'), 'BRANN', 'back', -0.22, 4.1);
      const wren = new Extra(SQ('wren', OFF), ...fr(4.5, -33.7), 0.2, { scale: SC('wren'), name: 'WREN' }); wren.live = { k: 0.5, seed: 3.4 };
      const sgt = new Extra(SGT, ...fr(3.7, -37.9), toFire(3.7, -37.9), { scale: SSC }); sgt.live = { k: 0.35, seed: 3.1 };
      const at = (e, who) => { e.lookY = clamp(wrap(e.angleTo(who) - e.face), -0.9, 0.9); }; // (a seated one turns his head, not his body: set before a cut)
      at(hale, P); at(brann, P); sgt.watch = P; P.lookP = 0.32;
      // 1. the near log, from low by the fire: the flame at the frame's edge, the log lit by it, nobody on it, and him standing behind it
      G.beat = 'log';
      { const a = tall ? fr3(7.75, 0.66, -38.75) : fr3(7.6, 0.6, -38.5), b = tall ? fr3(7.65, 0.68, -38.62) : fr3(7.48, 0.62, -38.4), to = fr3(LOG[0] - 0.1, tall ? 0.7 : 0.5, LOG[1] + 0.1);
        cam.hold(a, to, { lens: tall ? 1.0 : 0.8 }); cam.shot(b, to, 7, { lens: tall ? 1.0 : 0.8 }); }
      ui.fade(0, 1.8); await d.wait(4.4);
      P.stepRound = true; d.tween(0.5, (u) => { P.lookP = 0.32 * (1 - u); }).catch(() => {});
      await turnTo(d, P, Math.atan2(HALT[0] - BY[0], HALT[1] - BY[1]), 0.8); P.walk = { x: FRONT.x + HALT[0], z: FRONT.z + HALT[1], sp: 1.25 }; await d.wait(1.5);
      // 2. from behind the fire: him going, small, for the gap in the stakes and the last of the light; the sergeant standing, the
      // two on the log. The sergeant says it to his back, and he stops; Hale gets up, and then Brann.
      G.beat = 'going'; playMusic('watch', { cross: 3, fade: 5, over: true, vol: 0.5 }); // the picket's theme (the boy's brother's), quietly
      const WIDE = tall ? [fr3(6.3, 1.7, -43.6), fr3(4.2, 1.0, -35.0), { lens: 0.95 }] : [fr3(8.9, 1.55, -42.9), fr3(4.3, 1.0, -35.4), { lens: 0.8 }];
      cam.hold(...WIDE); await d.wait(1.0);
      ui.say('Sergeant', 'Going back for the boy. On your own, against my order.', 3.6); await d.wait(1.5); P.walk = null; await d.wait(2.6);
      const rise = (e, dur, x, z) => { e.live = null; e.stop(dur); e.watch = P; look(e, null, dur * 0.6).catch(() => {}); return d.wait(dur * 0.6).then(() => { e.unbound = false; e.go(...fr(x, z), 1.3); e.live = { k: 0.4, seed: 2 }; }); }; // (up off the log, and round the near one after him)
      await rise(hale, 0.9, 5.6, -34.7); await d.wait(0.5); await pass(d, 'Hale', 'Not on his own.');
      await rise(brann, 0.9, 6.9, -35.3); await d.wait(1.3);
      // 3. he turns; the sergeant comes up to him (over the corporal's shoulder, the fire and the two behind the sergeant)
      G.beat = 'sgt'; await turnTo(d, P, P.angleTo(sgt), 0.7); sgt.go(...fr(3.45, -36.3), 1.1); await d.wait(0.5);
      { const f = P.angleTo(sgt), bk = tall ? 1.7 : 1.3, sd = tall ? 0.78 : 0.85, x = P.pos.x - Math.sin(f) * bk - Math.cos(f) * sd, z = P.pos.z - Math.cos(f) * bk + Math.sin(f) * sd; cam.hold([x, L.height(x, z) + 1.72, z], fr3(3.45, 1.5, -36.3), { lens: tall ? 1.0 : 0.8 }); }
      await d.until(() => !sgt.to); await d.wait(0.3);
      await d.talk([
        ['Sergeant', "Twenty years I've bought salt off that clan. I know whose fire to look for."],
        ['Sergeant', "So it's my errand now. Out there you take my orders."],
      ]);
      // 4. and they go: the sergeant past him and out through the stakes first, and the rest after, into the last light. Held.
      G.beat = 'out'; cam.hold(...WIDE);
      sgt.watch = null; sgt.go(...fr(2.4, -26.5), 1.5); wren.go(...fr(4.2, -26.0), 1.4);
      await d.wait(1.1); await turnTo(d, P, 0, 0.6); P.walk = { x: FRONT.x + 3.2, z: FRONT.z - 26.0, sp: 1.5 };
      hale.watch = brann.watch = null; hale.go(...fr(4.0, -27.5), 1.5); await d.wait(0.5); brann.go(...fr(2.6, -28.4), 1.5);
      await d.wait(2.6); ui.fade(1, 1.8); stopMusic(3); await d.wait(2.0); P.walk = null; P.stepRound = false; P.lookP = 0; ui.hideDialogue();
      await d.chronicle('The mouth of the wash', ['<em>Before light.</em>']); ui.chronClose(); // (a place and a time: it goes by itself)
    }

    // ---- the black tents, before light, under the moon. On the rim of the gully over the bowl, the five of them, low: the corporal
    // and the sergeant in front. Below: the tents round their fire, men asleep at it, one walking the camp; the caravan's oxen, its
    // salt and its drivers' things; the guard's fire with a man asleep at it, and the boy at the stake beside him.
    G.seenTents = 1;
    ui.fade(1, 0); G.resetWorld({ site: 'tents', look: 'corporal', player: [...te(RIM[0] - 0.5, RIM[1] - 1.3), 0], corin: null, amb: 'wind' }); L.setDawn(0);
    take(); G.freezeAI = true; G.maxAtk = 2; G.snareMax = 1; preloadMusic('granite');
    // the sky greys as it goes on (the light stands where it is: only its colour and the stars change)
    let dawn = 0, dawnTo = 0, dawnT = 0;
    d.every((dt) => { if (dawn >= dawnTo) return; dawn = Math.min(dawnTo, dawn + dt * 0.012); if (G.time - dawnT > 0.3 || dawn === dawnTo) { dawnT = G.time; L.setDawn(dawn); } });
    const sgt = G.enlist({ soldier: true, name: 'SERGEANT', look: SGT, scale: SSC, slot: [2.0, -0.2], at: [...te(RIM[0] + 0.9, RIM[1] - 1.1), 0] }); sgt.hp = sgt.maxHp = 170;
    const hale = G.enlist({ soldier: true, name: 'HALE', look: SQ('hale'), scale: SC('hale'), slot: [3.4, 1.8], at: [...te(RIM[0] - 1.6, RIM[1] - 3.2), 0] });
    const brann = G.enlist({ soldier: true, name: 'BRANN', look: SQ('brann'), scale: SC('brann'), slot: [-3.0, 2.4], at: [...te(RIM[0] + 1.6, RIM[1] - 3.4), 0] });
    const wren = G.enlist({ soldier: true, name: 'WREN', look: WREN, scale: SC('wren'), slot: [0.9, 6.2], at: [...te(RIM[0] + 2.7, RIM[1] - 2.2), 0] });
    const four = [sgt, hale, brann, wren];
    const crouch = pose({ spine: [0.42], neck: [-0.38] }, PZ.kneelBy); // (low on the rim, looking down over it)
    for (const a of four) { a.setMode('cine'); a.guard = 0; a.play(C(0.1, [0, crouch]), 0.01); a.vel.set(0, 0, 0); }
    P.state = 'cine'; P.play(C(0.1, [0, crouch]), 0.01);
    // the boy at the stake: sat against it, knees up, his hands behind him round it
    const [sx, sz] = STAKE, [gx, gz] = GFIRE, sl = Math.hypot(gx - sx, gz - sz), su = [(gx - sx) / sl, (gz - sz) / sl];
    const corin = new Extra({ ...LOOKS.lad, shield: undefined }, ...te(sx + su[0] * 0.3, sz + su[1] * 0.3), Math.atan2(su[0], su[1]), { scale: 0.86 }); corin.unbound = true;
    const blade = corin.rig.wTip.parent; blade.visible = false; // (they took his sword off him: he has it back when he is loose)
    const BOUND = pose({ shL: [0.55, 0, -0.18], elL: [-0.75], shR: [0.55, 0, 0.18], elR: [-0.75], neck: [0.3] }, GSEAT(0.86, 'rest'));
    corin.play(C(0.1, [0, BOUND]), 0.01); corin.live = { k: 0.6, seed: 5.5 };
    // the man set to watch him (a Tallyman: the rope is his), asleep sitting up at the guard's fire
    const SENT = [gx + 1.0, gz - 0.9], sent = tally(new Extra(TYPES.tallyman.look, ...te(...SENT), Math.atan2(gx - SENT[0], gz - SENT[1]), { scale: TYPES.tallyman.scale })); sent.unbound = true;
    sent.play(C(0.1, [0, pose({ neck: [0.62], spine: [0.3] }, GSEAT(1, 'rest'))]), 0.01); sent.live = { k: 0.5, seed: 8.1 };
    // three asleep at the clan's fire, sitting or lying where they ate; and one awake, who walks from the fire to the oxen and back
    const [fx, fz] = TFIRE, ASLEEP = [['raider', -1.9, -1.0, 'hug', 0.5], ['raider', 1.9, -1.5, 'rest', 0.6], ['skirmisher', 0.9, 2.2, 'clasp', 0.45]];
    const sleepers = ASLEEP.map(([kind, dx, dz, seat, nod], i) => { const e = new Extra(TYPES[kind].look, ...te(fx + dx, fz + dz), Math.atan2(-dx, -dz), { scale: TYPES[kind].scale }); e.unbound = true; e.foe = kind;
      e.play(C(0.1, [0, pose({ neck: [nod], spine: [0.34] }, GSEAT(TYPES[kind].scale, seat))]), 0.01); e.live = { k: 0.45, seed: 2.2 + i * 3.1 }; return e; });
    const BEAT = [[-4.6, 6.6], [-7.4, -1.6]], sentry = new Extra(TYPES.raider.look, ...te(...BEAT[0]), PI, { scale: TYPES.raider.scale }); sentry.foe = 'raider';
    let leg = 1, restT = 0, alarm = null; sentry.go(...te(...BEAT[1]), 0.85);
    const walks = d.every(() => { if (alarm || sentry.to) return; if (!restT) { restT = G.time + 2.6; return; } if (G.time > restT) { restT = 0; leg = 1 - leg; sentry.go(...te(...BEAT[leg]), 0.85); } });
    // 1. over them on the rim, down into the bowl: the fires, the tents, the stake
    G.beat = 'rim'; cam.hold(te3(RIM[0] - 0.9, 2.3, RIM[1] - 4.4), te3(4.0, 0.2, 2.0), { lens: tall ? 0.95 : 0.8 });
    ui.fade(0, 2.0); SFX.amb('wind', 0.3, 2); await d.wait(lvl ? 1.6 : 3.8);
    if (!lvl) {
      // 2. long, from beside the sergeant: the boy at the stake, the sleeper at the fire, and what hangs on the rail behind them
      G.beat = 'stake'; cam.hold(te3(RIM[0] + 1.6, 1.5, RIM[1] - 0.6), te3(sx + (tall ? 0.3 : 0.2), 0.75, sz + (tall ? 0.6 : 0.4)), { lens: tall ? 0.36 : 0.3, hand: 0.003 }); await d.wait(3.4);
      // 3. the sergeant, low, to him
      G.beat = 'orders'; cam.hold(te3(RIM[0] + 0.2, 1.1, RIM[1] + 0.8), eye(sgt, 1.1), { lens: tall ? 1.0 : 0.8 });
      await d.talk([['Sergeant', "One man goes down quiet. Five don't. He's yours."], ['Sergeant', '...When they wake, we come.']]);
    }
    P.stop(0.4); P.state = 'loco'; await d.wait(0.5); give(); G.freezeAI = true; ui.objective('Get to the boy, quietly'); L.goal(...te(sx, sz)); // (freezeAI: nothing in the camp is an enemy yet, and the four stay on the rim)
    // ---- the way in is played, alone. The camp wakes when he comes up to the boy or his guard, when the one walking sees him
    // (in front of him and near, or very near), or when he all but treads on one asleep.
    const near = (c, x, z, r) => Math.hypot(c.pos.x - TENTS.x - x, c.pos.z - TENTS.z - z) < r;
    await d.until(() => { const dx = P.pos.x - sentry.pos.x, dz = P.pos.z - sentry.pos.z, l = Math.hypot(dx, dz) || 1, facing = (Math.sin(sentry.face) * dx + Math.cos(sentry.face) * dz) / l;
      if (l < 3.2 || (l < 7.5 && facing > 0.45)) alarm = sentry; else if (near(P, ...SENT, 2.7) || near(P, sx, sz, 2.2)) alarm = sent; else { const s = sleepers.find((e) => P.dist(e) < 2.0); if (s) alarm = s; }
      return !!alarm; });
    await settled(d, 1); take(); G.freezeAI = true; walks(); G.beat = 'alarm'; dawnTo = 0.35;
    // the one who saw him, close: his head comes up (or he flings an arm out at him), and he shouts
    { const e = alarm; e.to = null; e.vel.set(0, 0, 0); e.live = null; if (e === sentry) { e.watch = P; d.tween(0.3, (u) => { e.point = u; }).catch(() => {}); } else look(e, P, 0.25, -0.1).catch(() => {});
      const f = e.angleTo(P) + (tall ? 0.35 : 0.6), r = tall ? 2.9 : 2.5, x = e.pos.x + Math.sin(f) * r, z = e.pos.z + Math.cos(f) * r;
      cam.hold([x, L.height(x, z) + 1.15, z], eye(e, e === sentry ? 1.4 : 0.95), { lens: tall ? 1.0 : 0.75, hand: 0.004 }); }
    playMusic('granite', { cross: 0.2, fade: 0.4 }); SFX.amb('wind', 0.12, 2); SFX.tele(); ui.say(alarm === sent ? 'Tallyman' : 'Raider', 'Up! UP! The Watch!', 1.3); await d.wait(1.1);
    // and the fire: they are getting up from it, the one who walked running in
    cam.hold(te3(fx + 3.4, 1.35, fz - 5.4), te3(fx - 0.2, 0.9, fz - 0.2), { lens: tall ? 1.0 : 0.82 });
    for (const e of sleepers) { e.live = null; e.stop(0.6); e.watch = P; } sentry.point = 0; sentry.watch = null; if (!near(sentry, fx - 2.6, fz - 2.6, 1.0)) sentry.go(...te(fx - 2.6, fz - 2.6), 4.0);
    await d.wait(1.25); ui.hideDialogue();
    // (behind the cut back: the four at the fire are foes now, where they stand; the boy's guard has him on his feet and on the
    // rope, and is off with him for the big tent, round the east side of the fire)
    for (const e of [...sleepers, sentry]) { e.setVisible(false); e.to = null; const n = G.spawn(e.foe, e.pos.x, e.pos.z); n.face = n.angleTo(P); e.place(...te(0, 60), 0); e.unbound = true; }
    sent.setVisible(false); sent.place(...te(2, 60), 0);
    const WAYH = [[6.3, 3.4], [3.8, 8.6], mouth(1, 2.5)], hauler = G.spawn('tallyman', ...te(sx - 0.5, sz + 1.9)); hauler.haul = true; hauler.face = Math.atan2(WAYH[0][0] - sx + 0.5, WAYH[0][1] - sz - 1.9);
    corin.stop(0.01); corin.live = null; corin.place(...te(sx + 0.1, sz + 0.5), hauler.face); corin.unbound = true; corin.snared = 1;
    corin.layer = function (c) { const o = this._hl || (this._hl = new Float32Array(c.length)); o.set(c); o[JI.spine * 3] -= 0.2; return o; }; // (leaning back against it)
    const rope = G.prop(cord()), ring = loopOf(0.25, 0.03); ring.position.set(0, 0.04, 0); corin.rig.J.chest.add(ring);
    const ha = new T.Vector3(), hb = new T.Vector3(); let free = false, hl = 0;
    const loosed = () => { if (free) return; free = true; hauler.haul = false; rope.visible = false; ring.visible = false; corin.snared = 0; corin.layer = null; corin.vel.set(0, 0, 0); corin.unbound = false;
      corin.go(...te(SALT[0] + 1.6, SALT[1] - 0.6), 3.6); d.tween(0.6, (u) => { corin.sneak = u; }).catch(() => {}); corin.watch = P; // (down behind the salt, out of it)
      ui.objective('Break the clan'); L.goal(null); };
    const hauls = d.every((dt) => {
      if (free) return; if (hauler.dead || hauler.hp < hauler.maxHp) { loosed(); return; }
      const [tx, tz] = WAYH[hl], dx = TENTS.x + tx - hauler.pos.x, dz = TENTS.z + tz - hauler.pos.z, l = Math.hypot(dx, dz) || 1;
      if (l < 0.8 && hl < WAYH.length - 1) hl++;
      if (l > 0.5 && !G.cinematic) { hauler.face = Math.atan2(dx, dz); hauler.vel.set((dx / l) * 1.5, 0, (dz / l) * 1.5); } else if (!G.cinematic) hauler.face = hauler.angleTo(P); // (at the tent's mouth he stands, the boy behind him)
      const bx = hauler.pos.x - Math.sin(hauler.face) * 1.7, bz = hauler.pos.z - Math.cos(hauler.face) * 1.7, cx = bx - corin.pos.x, cz = bz - corin.pos.z, cl = Math.hypot(cx, cz), cs = Math.min(4, cl * 2.6);
      if (cl > 0.05) corin.vel.set((cx / cl) * cs, 0, (cz / cl) * cs); else corin.vel.set(0, 0, 0);
      corin.face = corin.angleTo(hauler); L.goal(hauler.pos.x, hauler.pos.z);
      hauler.root.updateMatrixWorld(true); corin.root.updateMatrixWorld(true); rope.span(hauler.rig.J.haR.getWorldPosition(ha), corin.rig.J.chest.getWorldPosition(hb));
    });
    for (const a of four) { a.stop(0.4); a.setMode('battle'); a.guard = 1; }
    // ---- the fight: no cut in it from here to the chief's knees
    G.beat = 'wake'; give(); G.maxAtk = 3; ui.objective('Stop them taking the boy');
    say([['Corin', 'Corporal!', 1.4]]);
    const out = (i, kind, o = {}) => { const [x, z, f] = mouth(i, rnd(1.0, 1.8)), e = G.spawn(kind, ...te(x + rnd(-0.6, 0.6), z + rnd(-0.4, 0.4)), o); e.face = f; return e; };
    const alive = () => G.enemies.filter((e) => !e.dead && !e.gone).length;
    await d.until(() => free && alive() <= 1);
    // more of them, out of the tents
    G.beat = 'more'; dawnTo = 0.5; for (const [i, k] of [[0, 'raider'], [1, 'bulwark'], [3, 'runner'], [2, 'skirmisher']]) { out(i, k); await d.wait(0.45); }
    await d.until(() => alive() <= 1);
    // the one who leads them, from the big tent. Whoever is left of his men gives way; his people come out to the tent mouths to
    // see it, and the Watch stands off on the other side: his and the corporal's, at the fire, with everyone looking on. When he is
    // beaten he goes down on his knees, and does not die (spare).
    G.beat = 'chief'; dawnTo = 0.68; for (const e of G.enemies) if (!e.dead && !e.gone) e.flee();
    const chief = out(1, 'chief', { spare: true }); chief.title = 'CLAN CHIEF'; chief.duel = true; G.boss = chief;
    const CLAN = [LOOKS.clanwoman, { ...LOOKS.clanwoman, skin: 0x6e4630, cloth: 0x2a2320 }, { ...LOOKS.clanwoman, skin: 0xb07a52, sash: 0x3a4a6a }]; // (three women of the clan, each her own face)
    const kin = [0, 2, 3].map((t, i) => { const [x, z, f] = mouth(t, 0.6), [x1, z1] = mouth(t, 1.9), e = new Extra(CLAN[i], ...te(x, z), f, { scale: 0.92 }); e.unbound = true; /* (she starts under the cloth, inside the tent's own obstacle) */ e.live = { k: 0.6, seed: i * 2.3 }; e.go(...te(x1, z1), 0.9); e.watch = chief; return e; });
    const child = new Extra(LOOKS.clanchild, ...te(mouth(1, 0.3)[0] + 1.3, mouth(1, 0.3)[1] + 0.2), mouth(1)[2], { scale: 0.58 }); child.unbound = true; child.live = { k: 0.7, seed: 9.2 }; child.watch = chief;
    const ARC = [[2.6, 1.4], [-3.6, 2.6], [-1.0, 0.6], [5.0, 2.4]];
    four.forEach((a, i) => { a.post = [...te(...ARC[i]), Math.atan2(fx - ARC[i][0], fz - ARC[i][1])]; a.postSp = 3.4; a.standBy = true; });
    say([['Sergeant', "Hold! That one's theirs.", 2.2], ['Sergeant', 'Put him down, Corporal, and it stops.', 2.8]]);
    await d.until(() => chief.hp <= 1 || chief.dead);
    // ---- it stops. (Behind the cut, everyone to a mark: the chief on his knees south of his fire, the corporal standing over him,
    // the four behind the corporal, the boy up from behind the salt with Wren.)
    G.beat = 'yield'; gen++; await settled(d, 0.6); take(); G.freezeAI = true; G.boss = null; stopMusic(3.5); dawnTo = 0.85;
    const CH = [3.2, 3.4], ME = [3.0, 0.7];
    for (const e of G.enemies) { if (e.dead || e.gone || e === chief) continue; e.hold = true; e.mark = null; e.stop(0.2); e.vel.set(0, 0, 0); const [x, z, f] = mouth(3, 0.9); march(d, e, ...te(x, z), 2.6).then(() => { e.face = f; }, () => {}); }
    chief.place(...te(...CH), 0); chief.face = Math.atan2(ME[0] - CH[0], ME[1] - CH[1]); chief.hold = true; chief.unbound = true;
    chief.open = false; chief.vel.set(0, 0, 0); chief.trailOn = false; chief.yoff = 0; chief.stagDur = 1e9; chief.set('stagger'); chief.hurtAmt = 0.3; chief.play(CL.kneel, 0.25);
    P.place(...te(...ME), 0); P.state = 'loco'; P.stop(0.1); P.vel.set(0, 0, 0); P.lookY = 0; P.lookP = 0.12; P.face = P.angleTo(chief);
    [[1.0, -1.0], [5.2, -1.4], [-0.4, 0.5], [6.4, 0.9]].forEach((m, i) => { const a = four[i]; a.standBy = false; a.post = null; a.postSp = null; a.setMode('cine'); a.place(...te(...m), 0); a.vel.set(0, 0, 0); a.stop(0.3); a.face = a.angleTo(chief); });
    if (!free) loosed(); hauls(); corin.to = null; corin.sneak = 0; corin.vel.set(0, 0, 0); corin.place(...te(7.3, 0.3), 0); corin.face = corin.angleTo(P); corin.watch = P; blade.visible = true;
    for (const e of [...kin, child]) e.watch = chief;
    // 1. from low behind the chief's shoulder: him on his knees in the near frame, the corporal standing over him, and behind the
    // corporal the Watch, the guard's fire, the gully they came down and the sky going grey over it
    cam.hold(te3(CH[0] - (tall ? 0.9 : 1.2), tall ? 1.65 : 1.55, CH[1] + (tall ? 2.6 : 2.5)), te3(ME[0] + (tall ? 0.0 : 0.3), 1.3, ME[1]), { lens: tall ? 1.0 : 0.82 }); SFX.amb('wind', 0.3, 2);
    await d.wait(1.6); d.tween(1.2, (u) => { chief.layer = function (c) { const o = this._bow || (this._bow = new Float32Array(c.length)); o.set(c); o[JI.neck * 3] += 0.45 * ease(u); o[JI.spine * 3] += 0.12 * ease(u); return o; }; }).catch(() => {}); // (his head goes down)
    await d.wait(2.6);
    // 2. the boy, loose, his sword back in his hand: he comes to the corporal. Past the corporal, at the boy; behind the boy the
    // stake, and the caravan's things on their rail.
    G.beat = 'loose'; const CO = [ME[0] + 1.5, ME[1] + 0.1];
    corin.watch = null; corin.go(...te(...CO), 1.3); turnTo(d, P, Math.atan2(CO[0] - ME[0], CO[1] - ME[1]), 0.7).catch(() => {}); P.stepRound = true;
    { const f = Math.atan2(CO[0] - ME[0], CO[1] - ME[1]), bk = tall ? 1.7 : 1.25, sd = tall ? 1.0 : 1.15, x = TENTS.x + ME[0] - Math.sin(f) * bk - Math.cos(f) * sd, z = TENTS.z + ME[1] - Math.cos(f) * bk + Math.sin(f) * sd;
      cam.hold([x, L.height(x, z) + 1.6, z], te3(CO[0] - (tall ? 0.1 : 0.5), 1.2, CO[1]), { lens: tall ? 1.0 : 0.8 }); }
    { const t0 = G.time; await d.until(() => !corin.to || G.time - t0 > 5); } corin.to = null; corin.vel.set(0, 0, 0); corin.watch = P; P.stepRound = false; P.lookP = 0.18;
    await d.wait(0.7); await d.talk([['Corin', '...You came back.']]); await d.wait(1.4);
    // 3. an old man has come out of the big tent to the clan's fire, the child with him, and sits. The sergeant goes over to him,
    // and the corporal after. Two set-ups: on the old man across his fire, and from behind him at the two standing.
    G.beat = 'elder'; const ELD = [fx + 1.8, fz + 1.6], SG = [fx - 1.7, fz - 1.6], PG = [fx - 0.2, fz - 2.5], [ex, ez] = mouth(1, 0.4);
    const elder = new Extra(LOOKS.elder, ...te(lerp(ELD[0], ex, 0.55), lerp(ELD[1], ez, 0.55)), mouth(1)[2], { scale: 0.96 }); elder.unbound = true; elder.voice = 'Elder';
    elder.go(...te(...ELD), 0.9, Math.atan2(fx - ELD[0], fz - ELD[1])); child.watch = null; child.place(elder.pos.x - 0.9, elder.pos.z + 0.5, elder.face); child.go(...te(ELD[0] - 0.7, ELD[1] + 1.0), 1.0, Math.atan2(fx - ELD[0], fz - ELD[1]));
    for (const e of kin) e.watch = elder;
    cam.hold(te3(fx + 4.6, 1.5, fz - 4.4), te3(fx + 0.5, 0.95, fz + 0.4), { lens: tall ? 1.05 : 0.85 }); P.lookP = 0;
    sgt.face = sgt.angleTo(elder); runTo(d, sgt, ...te(...SG), 1.5, 8).catch(() => {}); d.wait(0.9).then(() => stroll(d, ...te(...PG), 1.4, 7), () => {}).catch(() => {});
    await d.until(() => !elder.to); elder.unbound = true; elder.play(C(0.6, [0.6, GSEAT(0.96, 'clasp', 0.22)]), 0.3); elder.live = { k: 0.6, seed: 4.4 };
    await d.until(() => !child.to); child.unbound = true; child.stop(0.2); child.play(C(0.5, [0.5, GSEAT(0.58, 'hug')]), 0.3);
    { const t0 = G.time; await d.until(() => (!P.walk && near(sgt, ...SG, 0.4)) || G.time - t0 > 6); } P.walk = null; sgt.vel.set(0, 0, 0);
    P.face = P.angleTo(elder); sgt.face = sgt.angleTo(elder); await look(elder, sgt, 0.6, -0.15);
    const onElder = () => cam.hold(te3(fx + (tall ? 0.9 : -0.5), 1.15, fz - (tall ? 1.6 : 2.2)), te3(ELD[0] - (tall ? 0.15 : 0.45), 0.82, ELD[1] + 0.3), { lens: tall ? 0.8 : 0.62 }); // (across the fire, its flame low at the frame's edge)
    const onThem = () => cam.hold(te3(ELD[0] + (tall ? 1.3 : 1.6), 1.1, ELD[1] + (tall ? 1.3 : 1.1)), te3((SG[0] + PG[0]) / 2 + 0.3, 1.4, (SG[1] + PG[1]) / 2), { lens: tall ? 1.05 : 0.8 }); // (past his shoulder: the two of them, the gully and the grey behind)
    onThem(); await d.talk([['Sergeant', 'The twelve off the salt caravan. Where?']]);
    onElder(); await d.talk([
      ['Elder', 'North. Two days, to where the sand has gone to glass. We walk them to the ridge, and we come home another way.'],
      ['Elder', 'A clan that brings too few is walked north itself.'],
    ]);
    onThem(); await d.talk([[CPL, 'And the ones in veils?']]);
    // he looks at the child, and doesn't answer him
    onElder(); await look(elder, child, 0.9, 0.1); await d.wait(1.3);
    await d.talk([['Elder', '...Not in front of the child.']]); await d.wait(1.0);
    // 4. held: the old man near, with the child, at his fire; the six of them going up the gully out of the bowl, the boy last. He
    // looks back, once. Wind, and nothing else.
    G.beat = 'climb'; dawnTo = 1;
    const UPG = [[1.1, -12.0], [1.3, -17.5], [0.4, -22.8]];
    const walkers = [sgt, P, hale, brann, wren, corin], ups = walkers.map((w, k) => [UPG[0][0] + ((k % 2) ? 0.8 : -0.6), UPG[0][1] - (5 - k) * 1.4]);
    look(elder, null, 0.8, -0.1).catch(() => {}); corin.watch = null; // (he turns to go, and looks back once on his own)
    for (const a of four) { a.layer = null; a.post = null; }
    walkers.forEach((w, k) => { const [x, z] = ups[k]; d.wait(k * 0.45).then(() => { if (w === P) P.walk = { x: TENTS.x + x, z: TENTS.z + z, sp: 1.5 }; else if (w.go) w.go(...te(x, z), 1.5); else runTo(d, w, ...te(x, z), 1.5, 16).catch(() => {}); }, () => {}); });
    cam.hold(te3(ELD[0] - 1.6, 1.15, ELD[1] + 1.7), te3(1.0, 1.4, -13.5), { lens: tall ? 0.7 : 0.58 }); cam.shot(te3(ELD[0] - 1.6, 1.15, ELD[1] + 1.7), te3(1.1, 1.5, -15.5), 12, { lens: tall ? 0.5 : 0.4, ease: 'io' }); SFX.amb('wind', 0.34, 2); // (and in, slowly, on the gully: by the time the boy looks back he is not a speck)
    await d.wait(7.6); corin.go(...te(...UPG[1]), 1.5);
    await d.wait(2.2); corin.to = null; corin.vel.set(0, 0, 0); await look(corin, elder, 0.6); await d.wait(1.3); await look(corin, null, 0.5); corin.go(...te(...UPG[2]), 1.5);
    await d.wait(2.4); ui.fade(1, 2.4); await d.wait(2.8); P.walk = null; for (const a of G.allies) a.vel.set(0, 0, 0); chief.layer = null; G.snareMax = undefined; G.maxAtk = 2; SFX.amb(null, 0, 1.5); await d.wait(1.0);
  },
});

// The tracks north (owner, 22 Nov 2026: he knows the glass, thinks his nightmare is coming back, and has to go and look; by
// the end he has seen it and knows whose it is; and someone dies). He goes back out along the drivers' tracks, and the
// sergeant, who will not send five again, comes with them. A new site, 'hollow' (world/hollow.js): the drivers stand in it,
// turned to glass, before a door of glass with no wall. The Veiled get up among them. When it is over one of them gets up
// once more behind the corporal, and the sergeant takes the blade meant for him. Dying, with the glass going up through him,
// he speaks in a voice that is not his: the Usurper's, who says again what he said at the sealing. All lines are drafts.
const ho = (x, z) => [HOLLOW.x + x, HOLLOW.z + z], ho3 = (x, y, z) => [HOLLOW.x + x, y + G.level.height(HOLLOW.x + x, HOLLOW.z + z), HOLLOW.z + z];
const deep = (k) => playMusic(k, { cross: 3, fade: 4, over: true }); // the chapter's music: the waystation's theme at the picket (owner, 22 Nov 2026: not the corporal's), its own from the first driver to the door, the caravan's for the fight, and the sealing's for the sergeant's death
stage('tracks', {
  checkpoint: true, cards: true,
  async run(d) {
    const P = G.player, L = G.level, lvl = G.seenTracks || 0; let quiet = 0, gen = 0, S;
    const take = () => { P.controlEnabled = false; P.lock = null; P.calm = true; G.cinematic = true; ui.cinematic(true); ui.objective(''); ui.hint(''); L.marker(null); ui.hideDialogue(); };
    const give = () => { G.cinematic = false; ui.cinematic(false); P.calm = false; cam.behind(); P.controlEnabled = true; G.freezeAI = false; };
    const eye = (c, h = 1.5) => [c.pos.x, L.height(c.pos.x, c.pos.z) + h, c.pos.z];
    const lines = async (list) => { const g = gen; for (const [who, text, dur] of list) { if (G.talking || g !== gen) return; ui.say(who, text, dur); quiet = G.time + dur + 0.4; await d.wait(dur + 0.4); } };
    const say = (list) => { lines(list).catch(() => {}); };
    const hush = () => { gen++; quiet = 0; ui.hideDialogue(); };
    const SGT = TYPES.sergeant.look, SSC = TYPES.sergeant.scale;
    const five = (at) => { const s = squad(at); s.sgt = G.enlist({ soldier: true, name: 'SERGEANT', look: SGT, scale: SSC, slot: [2.0, -0.2], at: at && at[4] }); if (!at) s.sgt.fallIn(); s.sgt.hp = s.sgt.maxHp = 170; return s; };
    const who = () => [P, S.hale, S.brann, S.wren, S.corin, S.sgt];
    const clearAt = (x, z) => HAREA.some((c) => Math.hypot(x - c.x, z - c.z) < c.r - 1.4) && !OBSTACLES.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + 1.2) && !who().some((c) => Math.hypot(c.pos.x - x, c.pos.z - z) < 3.5);
    const ring = (cx, cz, n, r1, r0) => { const out = [], a0 = rnd(0, PI * 2);
      for (let i = 0; i < n; i++) { const a = a0 + (i / n) * PI * 2; for (let r = r1; r >= r0; r -= 0.6) { const [x, z] = ho(cx + Math.sin(a) * r, cz + Math.cos(a) * r); if (clearAt(x, z) && !out.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1.8)) { out.push([x, z]); break; } } }
      return out; };
    // where everyone stands before the door: the corporal nearest it, among the ones who kneel
    const MARKS = { hale: [-4.3, -3.2], brann: [3.9, -3.0], wren: [1.4, -4.2], corin: [-2.4, -0.7], sgt: [1.3, 0.3] }, HERE = [0, 2.9], [DX, DZ] = HDOOR;
    const toMarks = () => { P.place(...ho(...HERE), 0); P.state = 'loco'; P.stop(0.1);
      for (const k in MARKS) { const a = S[k]; a.rally(); a.place(...ho(...MARKS[k]), 0); a.face = Math.atan2(DX - MARKS[k][0], DZ - MARKS[k][1]); a.post = [...ho(...MARKS[k]), a.face]; a.set('loco'); a.stop(0.1); } };

    if (!lvl) {
      // (Owner, 17 Dec 2026: the fire, the sergeant taking it over and the drill are the black tents' now, the chapter before. This
      // one opens two days north of the tents, on the drivers' tracks, with the boy back among them.)
      ui.fade(1, 0); take(); G.freezeAI = true; preloadMusic('hollow', 'gait', 'sealed');
      deep('hollow'); // "Before the Ground Settles" from the card on (owner, 25 Nov 2026: no need to wait for the first driver)
      await d.chronicle('The tracks north', ['<em>Two days north of the black tents.</em>']); ui.chronClose(); // (a place and a time: it goes by itself)

      // ---- the tracks, round the dunes and over the crest (owner, 24 Nov 2026: longer, and winding, so the door is not in sight from the start)
      const [sx, sz, sf] = onTrack(7.5), [wx, wz, wf] = onTrack(17); // they come in over the sand at the valley's mouth and walk in along it, west
      G.resetWorld({ site: 'hollow', look: 'corporal', player: [...ho(sx, sz), sf], corin: null, quiet: true }); G.maxAtk = 2;
      S = five(); // each in his place
      for (const a of G.allies) a.fallIn(sf, rnd(0.9, 2.8)); P.vel.set(Math.sin(sf) * 2.2, 0, Math.cos(sf) * 2.2); take(); G.freezeAI = false; P.walk = { x: HOLLOW.x + wx, z: HOLLOW.z + wz, sp: 2.2 }; // (already walking, as at the wash)
      { const at = (s, side, y) => { const [x, z, f] = onTrack(s); return ho3(x - Math.cos(f) * side, y, z + Math.sin(f) * side); }; // (side: + to the right of the way)
        cam.shot(at(29, 2.0, 1.5), at(11, 0, 1.3)); cam.shot(at(28.5, 1.6, 1.7), at(15, 0, 1.4), 7); } // from the bend ahead, back down the valley at them as they come
      ui.fade(0, 1.6);
      await d.wait(5.0); P.walk = null; P.face = wf; give(); ui.objective('Follow the tracks'); L.goal(...ho(0, 1.5)); // (the pointer follows the track round the dunes)
      d.wait(2.5).then(() => say([['Hale', 'Two days, and no water. Nobody walks that.', 3.2], ['Sergeant', "They weren't walking. They were being walked.", 3.4]]), () => {});
      // the first of the drivers, on the crest: he had turned round
      await d.until(() => P.pos.z > HOLLOW.z - 40.5); hush(); G.freezeAI = true; stopMusic(3); // (audit item 12: from the first driver on there is only the wind, until the Veiled get up)
      await glance(d, ...ho(1.3, -33), { from: ho3(-1.6, 1.5, -37.6), y: 1.1, hold: 3.0 }); G.freezeAI = false;
      say([['Hale', "Who'd stand a statue out here?", 2.6], ['Wren', "It isn't one. Look at his face. That's a driver. It's halfway up him.", 4.2], ['Sergeant', 'Nobody touches him.', 2.4]]);
      // the hollow, from its rim
      await d.until(() => P.pos.z > HOLLOW.z - 26.5); hush(); G.freezeAI = true;
      await glance(d, ...ho(0, 1.5), { from: ho3(5.5, 5.2, -29), y: 1.0, hold: 3.6 }); G.freezeAI = false;
      ui.objective('Go down into the hollow');
      say([['Brann', "That's all of them. Every one.", 3.0], ['Corin', "What's that at the bottom?", 2.6]]);
      await d.until(() => Math.hypot(P.pos.x - HOLLOW.x, P.pos.z - HOLLOW.z - 1.5) < 4.2); hush();
      await settled(d, 1); take(); G.freezeAI = true; ui.fade(1, 0.5); await d.wait(0.6);
      G.seenTracks = 1; // (a retry starts before the door)
    } else {
      ui.fade(1, 0); G.resetWorld({ site: 'hollow', look: 'corporal', player: [...ho(...HERE), 0], corin: null, quiet: true }); G.maxAtk = 2; preloadMusic('hollow', 'gait', 'sealed'); stopMusic(1);
      S = five([0, 0, 0, 0, 0].map(() => [...ho(0, -4), 0])); take(); G.freezeAI = true;
    }

    // ---- before the door
    toMarks();
    cam.shot(ho3(-2.6, 2.3, -4.4), ho3(DX, 1.9, DZ)); cam.shot(ho3(-2.2, 2.1, -3.4), ho3(DX, 1.9, DZ), 10); ui.fade(0, 0.8); await d.wait(1.2);
    if (!lvl) {
      await d.wait(2.2); // (the thought "...A door." is cut: Corin says it)
      await d.talk([['Corin', "It's a door. Who builds a door with no wall?"]]);
      cam.shot(ho3(1.5, 1.5, 5.0), eye(P, 1.55)); cam.shot(ho3(1.3, 1.5, 5.1), eye(P, 1.55), 8); // from beside the door, at him
      await d.talk([['Sergeant', "You've seen one of these before."], [CPL, '...A bigger one. I thought it was shut.']]);
      await d.wait(0.5);
    }
    // ---- the Veiled, among the glass: all round, two to a man. Most have none or one life in their blades; on the corporal, one
    // with glass to the jaw and a lit blade (four lives: the most in the book). He is the one who kills the sergeant: he gets up
    // three times, and the fourth time he is cut down he stays down, his blade whole, with his last life in him, until the scene
    // after the fight gets him up (`stay`). (docs/story.md, the rules of glass; 15 Dec 2026)
    const pts = ring(0, -1.5, 10, 13.5, 6.5), fs = who(), cnt = fs.map(() => 0); let mine = 0, theirs = 0;
    const veiled = pts.map(([x, z]) => { let b = 0, bd = 1e9; fs.forEach((w, k) => { const l = Math.hypot(w.pos.x - x, w.pos.z - z); if (cnt[k] < 2 && l < bd) { bd = l; b = k; } }); cnt[b]++;
      const e = G.spawn('veiled', x, z, { rise: true, lives: b ? [0, 1, 0, 0, 1][theirs++ % 5] : [4, 1][mine++] ?? 0 }); if (b) e.mark = fs[b]; e.hold = true; return e; });
    const killer = veiled.find((e) => e.lives === 4), keep = d.every(() => { if (killer && killer.state === 'felled' && killer.lives === 0) killer.stay = 1e9; }); G.killer = killer; // (for tests)
    deep('gait'); await d.wait(0.8);
    { const v = veiled.reduce((a, b) => (b.pos.z < a.pos.z ? b : a)); cam.shot([v.pos.x + 2.4, v.pos.y + 1.7, v.pos.z - 4.6], [v.pos.x, v.pos.y + 1.4, v.pos.z + 2], 0.8); await d.wait(2.6); }
    for (const k in MARKS) S[k].post = null;
    give(); G.maxAtk = 3; ui.objective('Stand together'); say([['Sergeant', 'Close up! On me!', 2.4]]); // (draft: an order, not a slogan)
    d.wait(1.2).then(() => { for (const e of veiled) { e.hold = false; e.cd = rnd(0.3, 1.2); } }, () => {});
    await d.until(() => veiled.every((e) => (e.dead && !e.downed) || e.stay)); keep(); if (killer) killer.hold = true;
    G.maxAtk = 2; ui.objective(''); await d.wait(1.6); rallyAll(); await settled(d);

    // ---- one of them gets up once more
    take(); ui.letterbox(true); G.freezeAI = true; hush(); ui.fade(1, 0.5); await d.wait(0.6); stopMusic(2.5); // (audit item 12: no music tells it before it happens. "Beneath the Sealed Glass" comes after "It's just cold.")
    toMarks(); for (const e of G.enemies) if (Math.hypot(e.pos.x - HOLLOW.x, e.pos.z - HOLLOW.z - 1) < 4.5) e.setVisible(false); // (none lying on the marks)
    if (killer) { killer.setVisible(false); killer.gone = true; } // (the one lying on his mark below stands in for him: it is put there behind the fade)
    for (const g of [...FX.glass.children]) if (Math.hypot(g.position.x - HOLLOW.x + 0.5, g.position.z - HOLLOW.z) < 6.5) FX.glass.remove(g); // (and no pieces from the fight lying about the marks: close to, they read as scraps of paper)
    { const k = G.allies.indexOf(S.sgt); if (k >= 0) G.allies.splice(k, 1); S.sgt.dispose(); }
    const sg = new Extra(SGT, ...ho(...MARKS.sgt), 0, { scale: SSC }); sg.face = sg.angleTo(P); sg.watch = P;
    const V = new Extra(LOOKS.veiled, ...ho(-1.5, -2.2), 0.3, { scale: TYPES.veiled.scale }); V.dead = true; V.play(C(0.1, [0, PZ.prone]), 0.01);
    cam.shot(ho3(-5.0, 2.0, -1.6), ho3(0.2, 1.4, 4.6)); cam.shot(ho3(-4.6, 1.9, -1.2), ho3(0.2, 1.4, 4.6), 9); ui.fade(0, 0.8); await d.wait(1.4);
    // the cutaway (15 Dec 2026): close and low on the sand, his blade lying by his hand, whole, and the light comes up in it. The
    // player knows (a blade that hasn't broken is a man not finished, and lit glass is the one behind it watching) before anyone
    // in the scene does. Nothing is said over it. Lying face down his sword would be under him and in the sand, so it is laid
    // out flat beside his hand (a copy, sharing his blade's material, so it lights with it) and given back as he gets up.
    const { wj, sw, at, mid } = layBlade(V, [P, sg, ...G.allies]);
    {
      const to = [mid.x, mid.y, mid.z], away = at.clone().sub(mid).setY(0).normalize();
      cam.shot([at.x, at.y, at.z], to, 0, { lens: 0.75 }); cam.shot([at.x + away.x * 0.12, at.y + 0.03, at.z + away.z * 0.12], to, 5, { ease: 'out' }); G.beat = 'blade';
      const c0 = V.rig.bladeMat.color.clone(); await d.wait(0.9); await d.tween(2.0, (u) => V.rig.bladeMat.color.copy(c0).multiplyScalar(1 + 1.2 * u * u)); await d.wait(1.0);
      V.lit = d.every(() => V.rig.bladeMat.color.copy(c0).multiplyScalar(2.2 + 0.35 * Math.sin(G.time * 2.6))); // (and it beats, as his did in the fight, until it breaks)
      cam.shot(ho3(-5.0, 2.0, -1.6), ho3(0.2, 1.4, 4.6)); cam.shot(ho3(-4.6, 1.9, -1.2), ho3(0.2, 1.4, 4.6), 9); await d.wait(0.5); }
    await d.talk([['Sergeant', 'Corporal. Come away from it.']]); // (Hale's "Somebody tell me that's the last of them" told what was coming, and is cut: a plain order, the last thing he asks of him)
    await d.wait(1.0);
    cam.shot(ho3(-3.2, 0.45, -4.4), ho3(-0.6, 1.0, 1.4)); cam.shot(ho3(-3.0, 0.5, -4.0), ho3(-0.6, 1.0, 1.4), 5); // from the sand behind the dead one: his back, and the door
    await d.wait(0.9); SFX.tele(); V.dead = false; V.play(C(1.4, [0, PZ.prone], [0.55, PZ.kneel], [1.1, PZ.rise3, 'i'], [1.4, PZ.guard]), 0.2); wj.visible = true; sw.removeFromParent(); // (his sword back in his hand)
    { const p = V.pos.clone(); p.y += 0.3; FX.sparks.emit(p, 14, 2.2, 0x9ff0e0, 0.9, { up: 1.2 }); }
    await d.wait(1.5); ui.say('Corin', 'Corporal—!', 1.6); // (draft)
    // (Owner's thought, 6 Dec 2026: the shield rush is taught at the muster and never seen again.) It is how he gets there: the
    // same rush he put the yard hand on his back with in the ring, shield first, and this time it knocks the corporal out of the
    // blade's way and leaves the sergeant standing where he stood.
    V.stop(0.1); V.go(...ho(-0.75, 0.75), 4.4); sg.watch = null; sg.go(...ho(-0.3, 1.85), 5.6); sg.play(eClip('bash', 0.34, 0.5), 0.1); sg.flashCol = [1, 0.15, 0.1]; sg.flash = 0.5;
    { const t0 = G.time; await d.until(() => (!V.to && !sg.to) || sg.dist(P) < 1.25 || G.time - t0 > 1.3); } V.to = sg.to = null; V.vel.set(0, 0, 0); sg.vel.set(0, 0, 0);
    if (sg.dist(P) < 2.4) { const a = Math.atan2(P.pos.x - sg.pos.x, P.pos.z - sg.pos.z); SFX.clang(); P.state = 'cine'; P.play(CL.hit, 0.05); P.vel.set(Math.sin(a) * 5.5, 0, Math.cos(a) * 5.5); }
    sg.face = sg.angleTo(V); V.face = V.angleTo(sg);
    cam.shot(ho3(-3.3, 1.35, 2.9), ho3(-0.5, 1.15, 1.35)); cam.shot(ho3(-3.1, 1.35, 2.8), ho3(-0.5, 1.15, 1.35), 4); // side on: the two of them, the corporal just beyond
    V.play(eClip('thrust', 0.2, 2.2), 0.05); SFX.swing(0.5); await d.wait(0.31);
    { const dir = new T.Vector3(sg.pos.x - V.pos.x, 0, sg.pos.z - V.pos.z).normalize(), hp = sg.pos.clone().setY(sg.pos.y + 1.2); SFX.hit(); blood(hp, dir, 2, true); sg.flash = 0.35; G.beat = 'thrust'; /* (for the playtest: the blow has no hitstop to wait on any more) */ }
    sg.play(CL.hit, 0.05); P.state = 'cine'; turnTo(d, P, P.angleTo(sg), 0.35).catch(() => {});
    await d.wait(0.75);
    sg.play(eClip('slash', 0.28, 1.0), 0.08); SFX.swing(0.6); await d.wait(0.4); // run through, he cuts it down himself
    SFX.hit(); SFX.shatter();
    { const p = V.pos.clone(); p.y += 1.1; FX.sparks.emit(p, 26, 5, 0x9ff0e0, 0.9); FX.grit.emit(p, 20, 3.5, 0xbff5ea, 1.1); // the blade breaks off in him: his last life was spent getting up
      V.lit(); V.root.updateMatrixWorld(true); const a = V.rig.wBase.getWorldPosition(new T.Vector3()), b = V.rig.wTip.getWorldPosition(new T.Vector3()); for (const m of V.rig.blade) m.visible = false;
      breakGlass(a, b.sub(a), 0.45, { n: 4, scale: 0.9, kick: new T.Vector3(V.pos.x - sg.pos.x, 0.4, V.pos.z - sg.pos.z).normalize() }); }
    V.lie(C(0.8, [0, PZ.hit], [0.8, PZ.prone, 'i'])); await d.wait(1.1);
    turnTo(d, sg, sg.angleTo(P), 0.6).catch(() => {}); sg.play(C(1.0, [0.35, PZ.d1], [1.0, pose({ spine: [0.2], chest: [0.05], neck: [0.12] }, PZ.kneel)]), 0.3); // to his knees, but upright: he is still looking at him
    await d.wait(1.0); // (this wait and the one on the lifted face below had been swallowed by the comments before them: direction pass, P1)
    P.play(C(0.7, [0.7, PZ.kneelBy]), 0.3);
    { const f = sg.face, la = sg.lookP; sg.dress({ ...SGT, glass: 1, wound: 1 }); sg.face = f; sg.lookP = la; } // the glass is in the wound, and climbing
    const close = () => { cam.shot(ho3(2.3, 1.0, 3.0), eye(sg, 0.9)); cam.shot(ho3(2.15, 1.0, 2.9), eye(sg, 0.9), 9); }; close(); // from the side, between two who kneel: the pair of them, his face to us
    sg.lookP = -0.15; await d.wait(0.9);
    await d.talk([['Sergeant', "...Huh. Right through. It doesn't even hurt. It's just cold."]]); deep('sealed');
    await d.talk([['Sergeant', "Don't. I can feel it going up. ...Get them home, Corporal."]]);
    await d.wait(1.1); SFX.tele(); sg.dress({ ...SGT, glass: 1, wound: 1, eye: 0x3fd0bc, rim: 0x3c8f84 }); sg.lookP = -0.4; // the eyes light, and the head comes up
    { const p = sg.pos.clone(); p.y += 0.9; FX.sparks.emit(p, 18, 1.6, 0x9ff0e0, 1.4, { grav: -1.2, up: 0.8 }); }
    cam.shot(ho3(-1.45, 1.0, 2.9), eye(sg, 1.0)); cam.shot(ho3(-1.35, 1.0, 2.85), eye(sg, 1.0), 12); // close, from his open side (the shield is on the other): the lifted face
    await d.wait(1.2);
    await d.talk([['The glass', '...There you are.'], ['The glass', "A yard hand. A corporal. You do keep starting again, don't you?"], ['The glass', 'Nobody remembers you. ...Except me.']]); // (draft: the last line; the rule, said as a threat)
    await d.wait(1.8); // (owner, 16 Dec 2026: his thought "...Him." is cut, with every other thought; the lit face holds a beat)
    // and he is glass, like the rest
    { const p = sg.pos.clone(); p.y += 0.8; FX.sparks.emit(p, 40, 4, 0x9ff0e0, 1.0); SFX.shatter(); G.shake = Math.max(G.shake, 0.15);
      const st = glassMan({ ...SGT, glass: 1 }, pose({ spine: [0.2], chest: [0.05], neck: [-0.2] }, PZ.kneel), SSC); st.position.set(sg.pos.x, sg.pos.y, sg.pos.z); st.rotation.y = sg.face; L.hollow.temp.add(st); sg.setVisible(false); }
    P.state = 'loco'; P.stop(0.7); await d.wait(1.6);
    cam.shot(ho3(4.2, 1.6, -0.8), ho3(-0.4, 1.0, 2.2)); cam.shot(ho3(3.9, 1.6, -0.6), ho3(-0.4, 1.0, 2.2), 10);
    S.corin.post = [...ho(-1.5, 1.0), S.corin.angleTo(sg)]; S.corin.postSp = 2.6; G.freezeAI = false; for (const e of G.enemies) e.hold = true;
    await d.talk([['Corin', 'Sergeant? ...Sergeant!'], ['Wren', "Don't touch him. He's gone. He's like the rest of them now."], ['Brann', "That wasn't his voice. Corporal, who was he talking to?"], ['Corin', 'He was talking to you.']]);
    cam.shot(ho3(-2.4, 1.5, 0.9), eye(P, 1.55)); cam.shot(ho3(-2.2, 1.5, 1.1), eye(P, 1.55), 8); await d.wait(1.5);
    await d.talk([[CPL, 'Break it. The door. Every piece of it.'], [CPL, 'Then we carry him home.']]);
    // ---- Book One's last beat (director's audit, Dec 2026, item 4). Breaking it is his mistake, and this time it is seen: glass
    // can't be destroyed, only made into more pieces. The first blow is his own; the door goes over; the picture holds on what is
    // left. Then the pieces in the sand light, one by one, all round him: every one is an eye. Among them lies the point of a
    // sword's blade. A cut to the Door, far away, and the one behind it looking out. Black. Nothing is said, and he thinks nothing aloud.
    // (It used to fade to black on his order, with the sound of it breaking.)
    const RB = L.hollow.rubble, look = (y, p, dur) => { const y0 = P.lookY, p0 = P.lookP; return d.tween(dur, (u) => { const e = u * u * (3 - 2 * u); P.lookY = y0 + (y - y0) * e; P.lookP = p0 + (p - p0) * e; }); };
    await d.wait(0.6); hush(); for (const e of G.enemies) e.setVisible(false); stopMusic(4); // (and the ending has no music: the wind, the blow, the glass)
    cam.shot(ho3(DX + 1.5, 1.45, DZ - 7.4), ho3(DX, 1.75, DZ)); // from behind him, still: the door, and him going up to it
    P.state = 'loco'; await stroll(d, ...ho(DX, DZ - 1.75), 1.5, 6); await turnTo(d, P, 0, 0.3); await d.wait(0.7);
    P.state = 'cine'; P.cineTrail = true; P.play(CL.hw, 0.3); await d.wait(0.85); P.play(CL.hs, 0.03); SFX.swing(0.5); await d.wait(0.12);
    { const at = new T.Vector3(...ho3(DX, 1.7, DZ)), out = new T.Vector3(0, 0.5, -1.2);
      SFX.big(); SFX.shatter(true); G.shake = Math.max(G.shake, 0.3); L.hollow.door.visible = false; RB.show(true);
      cam.shot(ho3(7.4, 4.6, -4.4), ho3(DX - 0.4, 0.9, DZ - 1.5)); // and wide as it goes: the hollow, the ones who kneel, the five of them
      FX.sparks.emit(at, 70, 6, 0x9ff0e0, 0.9, { boost: 2 }); FX.grit.emit(at, 60, 5, 0xbff5ea, 1.4, { up: 1 });
      for (const [x, y] of [[-1.1, 0.4], [-1.2, 1.6], [-0.5, 2.9], [0, 3.4], [0.5, 2.9], [1.2, 1.6], [1.1, 0.4]]) breakGlass(new T.Vector3(...ho3(DX + x, y, DZ)), new T.Vector3(x * 0.2, 1, 0), 0.9, { n: 5, scale: 2.2, kick: out }); }
    await d.wait(0.7); P.cineTrail = false; P.stop(0.9); P.state = 'loco'; P.calm = true;
    await d.wait(3.2); clearGlass(); // held, on what is left of it (the pieces thrown lie lit, and what lies there must be dull: they go on the cut)
    cam.shot(ho3(DX - 2.9, 0.2, DZ - 4.4), ho3(DX + 0.6, 0.12, DZ - 1.2)); // down on the sand among the pieces: dull glass, and his boots beyond
    await d.wait(1.6); await d.tween(4.2, (u) => RB.light(0.035 * u * u)); // one. Then another. Then a few.
    cam.hold(ho3(DX + 2.1, 1.2, DZ + 1.5), eye(P, 1.5), { lens: 0.68, hand: 0.012 }); // on him, long lens, from where the door stood: the light comes up under his chin
    d.tween(2.2, (u) => RB.light(0.035 + 0.14 * u)).catch(() => {});
    await d.wait(0.5); await look(0.7, 0.25, 0.7); await d.wait(0.4); await look(-0.75, 0.2, 0.9); await d.wait(0.5);
    cam.hold(ho3(-8.6, 8.4, -8.2), ho3(0.4, 0, 3.4), { lens: 1.15 }); look(0, 0.1, 0.8).catch(() => {}); // from high on the rim: he stands in a field of them
    await d.tween(4.6, (u) => RB.light(0.175 + 0.825 * u * (2 - u))); await d.wait(2.4);
    { const [bx2, bz2] = RB.at; cam.shot(ho3(bx2 + 1.1, 1.35, bz2 - 1.0), ho3(bx2, 0.03, bz2), 0, { lens: 0.7 }); cam.shot(ho3(bx2 + 0.92, 1.15, bz2 - 0.85), ho3(bx2, 0.03, bz2), 6, { ease: 'out' }); } // at his feet: this one is not a splinter. The point of a blade
    await d.wait(1.5); await d.tween(1.3, (u) => RB.sword(u)); await d.wait(2.4);
    // the Door, far away: shut, sealed, and behind its glass, him, looking out
    G.resetWorld({ player: [0, -17, PI], corin: null, gate: 'door' }); P.setVisible(false); P.controlEnabled = false; G.cinematic = true; ui.cinematic(true); ui.letterbox(true);
    L.shade(1, 0); cam.hold([-0.45, 1.5, -22.6], [0.42, 1.98, -27.8], { lens: 0.6 }); if (G.warm) G.warm();
    await d.wait(0.9); await d.tween(1.1, (u) => L.shade(1, u)); await d.wait(2.3);
    ui.fade(1, 0); await d.wait(2.2); ui.letterbox(false); P.setVisible(true);
    // Book One ends here (director's audit, Dec 2026, item 5; it used to run on into the first night at the ruins). One card: the
    // official record, which is wrong, and the player knows it. That is what "unsung" means. (Drafts.)
    await d.chronicle('Report of the Western Watch', [
      'Sergeant of the well picket: killed by raiders.', // (draft)
      'Twelve drivers: not found.', // (draft)
      '<em>More to come.</em>',
    ], TAP);
    if (G.finish) G.finish(); // the game is done: the title offers a new game and the chapters
    location.reload();
  },
});

later('intro', {
  async run(d) {
    ui.fade(1, 0); G.resetWorld({ player: [0.6, 12.5, PI], corin: [RING.x, RING.z - 1.5, 0, 'guard'], spar: true }); // behind a black screen: the camp, and the captain in his guard armour
    G.cinematic = true; ui.cinematic(true); cam.shot([7, 5, 27], [0, 1.6, 8]);
    G.player.controlEnabled = false; // nothing moves until the cards are read and Corin has spoken
    await d.chronicle('The seasons after', [
      'He stayed with the Third Company through that season and the ones after it. In time they gave him the captain\'s red, because he was the one who kept people alive.',
      'The boy from the beacon grew into his squire, and into the one soldier in the company who would not leave him alone.',
      'The roll says the sergeant was killed by raiders. The five who saw the door in the sand told nobody, and he said least of all.',
      'The raids out of the dunes came oftener, and better led.',
      '<em>The first night at the ruins.</em>',
    ], TAP);
    ui.chronClose(); actOne(); ui.fade(0, 1.8); cam.shot([2.6, 3.2, 17.5], [0, 1.4, 8], 3.6); // the Act I music comes in once the cards are read, with the camp
    await d.wait(3.2);
  },
});

later('spar', {
  checkpoint: true,
  setup() { G.resetWorld({ player: [0.6, 12.5, PI], corin: [RING.x, RING.z - 1.5, 0, 'guard'], spar: true }); cam.behind(); ui.fade(0, 0.8); },
  async run(d) {
    const P = G.player, C = G.corin; let n = 0; const count = (kind) => G.on((k, e) => { if (k === 'spar' && e.kind === kind) n++; });
    const lesson = async (objective, hint, kind, need, mode, want) => {
      n = 0; C.setMode(mode, want); const off = count(kind); const tick = d.every(() => ui.objective(need > 1 ? `${objective} (${Math.min(n, need)}/${need})` : objective));
      ui.hint(hint); await d.until(() => n >= need); off(); tick(); ui.hint(''); await d.wait(0.7);
    };
    actOne(); forgetMusic(); preloadMusic('granite'); // the earlier tracks are no longer needed; the fighting's is on its way
    G.cinematic = false; ui.cinematic(false); cam.behind(); P.controlEnabled = true; // talk() holds him still, then hands control back
    await d.talk([
      ['Corin', 'Captain! You promised me one bout before the night watch.'],
      ['Corin', "I've been drilling everything you ever showed me. Try to get through it."],
    ]);
    // (Owner, Nov 2026: no tips here for moving, locking on or striking. The prologue has taught them.)
    // (Owner, 28 Nov 2026: the moves are taught earlier now, by teaching them to Corin at the well picket and the night before the
    // tracks north. So this is a bout, not a lesson: any way the player likes through the guard of the boy he taught.)
    await lesson("Strike Corin's shield", '', 'blocked', 3, 'guard');
    await d.talk([['Corin', 'Ha! Not a scratch on me. My turn.']]);
    await lesson("Block Corin's swings", '', 'playerBlocked', 2, 'attack');
    await d.talk([['Corin', 'Anyone can hide behind a shield.'], ['Captain', 'And anyone can get round one. Guard.']]);
    await lesson('Get through his guard', 'A shield bash, a roll to his side, a full heavy blow: any you taught him', 'through', 1, 'guard', 'any');
    ui.objective(''); C.setMode('idle'); P.lock = null;
    // (Owner, 28 Nov 2026: the lesson he won't teach, and the move Corin isn't ready for, were the proof of concept's: out of the story.)
    await d.talk([
      ['Corin', '...Captain. Where did you learn all this?'],
      ['Captain', "A long time ago. Somewhere that isn't there anymore."],
      ['Corin', "One day you'll tell me."],
      ['Captain', '...One day.'],
    ]);
    G.spar = false; G.shake = 0.12; ui.banner('Raiders in the dunes', 2.6); playMusic('granite', { cross: 1.5, fade: 2.5 });
    await d.wait(2.8);
  },
});

later('raid', {
  checkpoint: true,
  setup() { G.resetWorld({ player: [0.6, 8, 0], corin: [-1.4, 8.4, 0, 'battle'] }); cam.behind(); ui.fade(0, 0.6); },
  async run(d) {
    const C = G.corin; G.spar = false; G.maxAtk = 1; actOne(true);
    await d.talk([['Corin', 'Raiders at the breach!'], ['Captain', 'Corin. Guard my right side.'], ['Corin', 'Always, Captain.']]);
    C.setMode('battle'); ui.objective('Drive back the raiders'); // (no lock-on tip any more: the prologue teaches it)
    for (let i = 0; i < 3; i++) G.spawn('raider', ...breach());
    await glance(d, 0, 27);
    await d.until(() => live() === 0);
    await d.wait(0.8);
    await d.talk([['Corin', 'Bronze shields, coming through the gap!']]);
    G.maxAtk = 2; ui.hint('Shields stop light strikes from the front. Bash them ({l}, {h}), charge a heavy (hold {h}), or roll to their flank.');
    G.spawn('bulwark', ...breach()); G.spawn('raider', ...breach()); G.spawn('raider', ...breach());
    await glance(d, 0, 27);
    await d.wait(8); ui.hint('');
    await d.until(() => live() === 0);
    await d.wait(0.6);
  },
});

later('fallback', {
  setup() { G.resetWorld({ player: [0, 8, 0], corin: [-1.4, 8.4, 0, 'battle'] }); cam.behind(); ui.fade(0, 0.5); },
  async run(d) {
    await d.talk([
      ['Soldier', 'Captain! A second column broke the east wall. We cannot hold the camp.'],
      ['Soldier', 'And the wounded are still out here.'],
      ['Captain', 'Carry them through the Narrows to the sanctum. I will hold the mouth.'],
      ['Corin', 'We will hold it.'],
    ]);
    ui.objective('Get to the mouth of the Narrows'); G.level.marker(MOUTH.x, MOUTH.z + 1);
    await glance(d, MOUTH.x, MOUTH.z + 1, { back: 10, h: 3.6, y: 2.2 });
    await d.until(() => Math.hypot(G.player.pos.x - MOUTH.x, G.player.pos.z - MOUTH.z - 1) < 2.6);
    G.level.marker(null);
  },
});

later('hold', {
  checkpoint: true,
  setup() { G.resetWorld({ player: [0, MOUTH.z + 1.5, 0], corin: [-1.8, MOUTH.z + 1.8, 0, 'battle'] }); cam.behind(); ui.fade(0, 0.6); },
  async run(d) {
    const P = G.player; G.maxAtk = 2; P.hp = 100; actOne(true);
    const H = (G.hold = { progress: 0, far: false }); ui.holdBar(true); let spawnT = 0.5, brute = false, total = 8;
    const SX = (G.stretchers = makeStretchers(total));
    ui.hint('Stay close to the Narrows. No stretcher sets off without cover.'); let hintT = 6;
    const stop = d.every((dt) => {
      const far = Math.hypot(P.pos.x - MOUTH.x, P.pos.z - MOUTH.z) > 11;
      if (!far && !P.dead) H.progress = Math.min(1, H.progress + dt / 75); // 75 s of cover: also the stretchers' pace, below
      SX.update(H.progress, G.paused ? 0 : dt, total / 75);
      if (far !== H.far) { H.far = far; ui.hint(far ? 'Get back to the Narrows!' : ''); hintT = 0; }
      if (hintT > 0 && (hintT -= dt) <= 0 && !far) ui.hint('');
      ui.objective(`Hold the Narrows: ${Math.floor(H.progress * total)}/${total} stretchers through`);
      spawnT -= dt; const cap = 2 + Math.floor(H.progress * 3);
      if (spawnT <= 0 && live() < cap) {
        spawnT = lerp(4.5, 2.6, H.progress); const at = Math.random() < 0.5 ? breach() : east();
        if (H.progress > 0.55 && !brute) { brute = true; G.spawn('brute', ...at); }
        else G.spawn(H.progress > 0.25 && Math.random() < 0.3 ? 'bulwark' : 'raider', ...at);
      }
    });
    await d.until(() => H.progress >= 1);
    stop(); ui.holdBar(false); G.hold = null; ui.hint(''); SX.dispose(); G.stretchers = null;
  },
});

later('vessa', {
  checkpoint: true,
  setup() { G.resetWorld({ player: [0, MOUTH.z + 1.5, 0], corin: null }); cam.behind(); ui.fade(0, 0.6); },
  async run(d) {
    const P = G.player, C = G.corin; ui.objective(''); actOne(true);
    for (const e of G.enemies) e.flee();
    if (C.root.visible) {
      await d.talk([['Soldier', 'The last stretcher is through! Captain, fall back!'], ['Captain', 'Corin. Go with them. Bar the gate behind you.'], ['Corin', 'Captain, I...'], ['Captain', 'That was not a request.']]);
      C.setMode('idle'); C.setVisible(false);
    }
    // her entrance
    G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.lock = null; G.freezeAI = true;
    const vx = 0, vz = MOUTH.z + 12; SFX.flame(); cam.shot([2.8, 2.2, MOUTH.z + 3], [vx, 1.9, vz]);
    FX.sparks.emit(new T.Vector3(vx, 1.2, vz), 90, 7, 0xb46cff, 1.1, { grav: -1.5, spread: 0.8, boost: 2 }); shock(new T.Vector3(vx, 0, vz), 4, 0xc79bff); G.shake = 0.3;
    const V = G.spawn('vessa', vx, vz, { spare: true }); G.boss = V; V.face = V.angleTo(P); // spared: she is driven off, not killed, and comes back
    cam.shot([1.6, 1.8, MOUTH.z + 7.5], [vx, 2.0, vz], 3.2);
    await d.wait(1.6);
    await d.talk([
      ['Vessa', 'The quiet captain.'],
      ['Vessa', 'You hold a door for people who will never learn your name.'],
      ['Vessa', 'Step aside, and I will let you live long enough to be forgotten.'],
    ]);
    G.cinematic = false; ui.cinematic(false); cam.behind(); P.controlEnabled = true; G.freezeAI = false; G.maxAtk = 1; V.cd = 1.2;
    ui.objective("Drive off Vessa, the Witches' Hand"); ui.tip('Her glaive outreaches you. Parry it, or roll through and punish the recovery.');
    const t = d.every(() => { if (!V.phase2 && V.hp < V.maxHp * 0.5 && !V.dead) { V.phase2 = true; V.flash = 1; SFX.flame(); shock(V.pos, 3.4, 0xc79bff); ui.banner('SHE STOPS HOLDING BACK', 2); } });
    await d.wait(7); ui.hint('');
    await d.until(() => V.hp <= 1);
    // beaten, she withdraws with the night
    t(); G.slow = 1.2; G.shake = 0.5; ui.objective(''); ui.hint(''); P.controlEnabled = false; P.lock = null; G.freezeAI = true; G.cinematic = true; ui.cinematic(true);
    V.stagDur = 99; V.open = false; V.set('stagger'); V.play(CL.stun, 0.08); V.vel.set(0, 0, 0); V.trailOn = false; V.yoff = 0;
    const dx = P.pos.x - V.pos.x, dz = P.pos.z - V.pos.z, l = Math.hypot(dx, dz) || 1;
    cam.shot([V.pos.x + (dx / l) * 4.2 - (dz / l) * 1.6, 1.7, V.pos.z + (dz / l) * 4.2 + (dx / l) * 1.6], [V.pos.x, 1.9, V.pos.z], 1.2);
    await d.wait(1.6);
    await d.talk([['Vessa', 'Dawn. Keep your pass, captain.'], ['Vessa', 'The dunes are patient. We will come again.']]);
    SFX.flame(); shock(V.pos, 4, 0xc79bff); G.shake = 0.3;
    FX.sparks.emit(new T.Vector3(V.pos.x, 1.2, V.pos.z), 120, 8, 0xb46cff, 1.4, { grav: -1.5, spread: 0.8, boost: 2 });
    V.gone = true; G.boss = null;
    await d.wait(1.4); G.freezeAI = false;
  },
});

later('dawn', {
  setup() { G.resetWorld({ player: [0, MOUTH.z + 4, 0], corin: null }); },
  async run(d) {
    const P = G.player; G.cinematic = true; ui.cinematic(true); P.controlEnabled = false; P.lock = null; G.boss = null; actOne(); // the fighting is over: the camp's quiet music again
    for (const e of G.enemies) e.flee();
    SFX.dawn(); cam.shot([P.pos.x + 3.5, 1.6, P.pos.z + 5], [P.pos.x, 1.5, P.pos.z]); cam.shot([P.pos.x + 5, 2.6, P.pos.z + 8], [P.pos.x, 2.4, P.pos.z - 6], 9);
    await d.tween(7, (u) => G.level.setDawn(u));
    await d.wait(1.5); ui.fade(1, 2); await d.wait(2.2);
    await d.chronicle('Report of the Western Watch, the morning after', [
      'The Narrows held. Every stretcher reached the sanctum.',
      "The Witches' Hand was driven off at the mouth of the pass, and withdrew into the dunes at first light.",
      'Credited: the Third Company.',
      'End of the first night. More to come.',
    ], TAP);
    if (G.finish) G.finish(); // the game is done: the title offers a new game and the chapters, not the last boss again
    location.reload();
  },
});
