import * as T from 'three';
import { G } from '../core/game.js';
import { damp, clamp, wrap } from '../core/util.js';
import { JI } from './rig.js';
import { Char } from './char.js';
import { gowned } from './dress.js';

const tmp = new T.Vector3();
const add = (o, j, x, y = 0, z = 0) => {
  const i = JI[j] * 3;
  o[i] += x;
  o[i + 1] += y;
  o[i + 2] += z;
};
// (`k` of the way from how he has it to this)
const lay = (o, j, x, y, z, k) => {
  const i = JI[j] * 3;
  o[i] += (x - o[i]) * k;
  o[i + 1] += (y - o[i + 1]) * k;
  o[i + 2] += (z - o[i + 2]) * k;
};
// Slow wandering, the same for nobody: two sines at odd rates, so it never quite repeats.
const wob = (t, s, k) =>
  0.6 * Math.sin(t * (0.21 + 0.07 * k) + s * (1.7 + k)) + 0.4 * Math.sin(t * (0.53 + 0.11 * k) + s * (3.1 + 2 * k));
// The living layer (see `live` above), added over whatever pose he holds.
function alive(o, { k = 1, seed = 0 }) {
  const t = G.time,
    br = Math.sin(t * (1.55 + 0.1 * Math.sin(seed)) + seed * 5); // breathing, about every four seconds
  add(o, 'chest', -0.03 * br * k);
  add(o, 'spine', 0.012 * br * k);
  add(o, 'neck', 0.02 * br * k);
  add(o, 'shL', 0, 0, 0.025 * br * k);
  add(o, 'shR', 0, 0, -0.025 * br * k);
  // shifting: the trunk leans and turns a little, the head wanders, the arms resettle
  add(o, 'spine', 0.05 * wob(t, seed, 0) * k, 0.07 * wob(t, seed, 1) * k);
  add(o, 'neck', 0.06 * wob(t, seed, 2) * k, 0.16 * wob(t, seed, 3) * k);
  add(o, 'shL', 0.07 * wob(t, seed, 4) * k);
  add(o, 'elL', 0.1 * wob(t, seed, 5) * k);
  add(o, 'shR', 0.07 * wob(t, seed, 6) * k);
  add(o, 'elR', 0.1 * wob(t, seed, 7) * k);
}

// Chores (owner, 6 Dec 2026: at the waystation's opening the yard's people stood about; they should look busy). `work = { kind, t0 }`
// lays one over standing or walking; a change of kind crossfades. Kinds: crank (a windlass handle at shoulder height, the other
// hand on the post), lift (bend and gather an armful up off the ground, once), carry (an armful held against the chest), load (a heavy thing across both forearms), take and put (off a cart's bed into his arms, as `load` has it; down again, `deep` how far), toss
// (heave it forward and let go, once), reach (lean over a table and set things straight, over and over), press (kneeling, both hands on a wound: see below), cheer (his sword arm thrown up, once), beat (the flat of his sword on his shield), fist (bare-handed: pumped over his head, `deep` seconds a pump), jab (bare-handed: thrown out at the two in the ring, over and over), scoff (an arm flung away: no!), wince (somebody near him is struck), shake (kneeling, shoving at someone who has stopped, fading out), doze (on his feet: the head
// sinks, and jerks up), haul (a rope over his right shoulder, both hands on it, leaning into the pull, walking or standing).
const bump = (s, a, b, c, e) =>
    s < a
      ? 0
      : s < b
        ? Math.sin((((s - a) / (b - a)) * PI) / 2)
        : s < c
          ? 1
          : s < e
            ? Math.cos((((s - c) / (e - c)) * PI) / 2)
            : 0,
  PI = Math.PI;
// Both arms at a weight: `g` of the way to having it lie across them, palms up, over what they do besides (`sh`, `el`). Their own swing
// as he walks is taken out (his hands went up and down through what he carried).
const bears = (o, sh, el, g, k) => {
  for (const [S, m] of [
    ['L', 1],
    ['R', -1],
  ]) {
    lay(o, 'sh' + S, sh - 0.04 * g, 0, 0.05 * m * g, k);
    lay(o, 'el' + S, el - 1.32 * g, 0, 0, k);
    lay(o, 'ha' + S, 0, 1.35 * m * g, 0, k);
  }
};
function chore(o, kind, s, k, hy, deep = 1) {
  if (kind === 'crank') {
    const a = s * 4.4,
      c = Math.cos(a),
      n = Math.sin(a);
    add(o, 'shR', (-1.15 + 0.38 * n) * k, 0, -0.12 * k);
    add(o, 'elR', (-0.75 + 0.55 * c) * k);
    add(o, 'haR', 0.2 * c * k);
    add(o, 'shL', -0.85 * k, 0, 0.15 * k);
    add(o, 'elL', -0.7 * k);
    add(o, 'spine', (0.14 + 0.07 * n) * k, 0.12 * c * k);
    add(o, 'chest', 0.04 * n * k, 0.1 * c * k);
    add(o, 'neck', 0.18 * k);
    add(o, 'thL', -0.08 * k);
    add(o, 'knL', 0.16 * k);
  } else if (kind === 'lift') {
    const u = bump(s, 0, 0.6, 0.95, 1.5) * k,
      g = bump(s, 0.5, 0.95, 9, 9) * k; // down, gather, and come up holding it
    add(o, 'spine', 0.75 * u);
    add(o, 'chest', 0.2 * u);
    add(o, 'neck', -0.3 * u);
    add(o, 'thL', -0.6 * u);
    add(o, 'knL', 1.0 * u);
    add(o, 'anL', 0.2 * u);
    add(o, 'thR', -0.6 * u);
    add(o, 'knR', 1.0 * u);
    add(o, 'anR', 0.2 * u);
    o[hy] -= 0.22 * u;
    add(o, 'shL', -0.9 * u + 0.5 * g * (1 - u), 0, 0.15 * u);
    add(o, 'shR', -0.9 * u + 0.5 * g * (1 - u), 0, -0.15 * u);
    add(o, 'elL', -0.4 * u - 1.0 * g);
    add(o, 'elR', -0.4 * u - 1.0 * g);
  } else if (kind === 'haul') {
    const h = (0.85 + 0.15 * Math.sin(s * 5.2)) * k; // (a heave in it, over and over)
    add(o, 'spine', 0.36 * h);
    add(o, 'chest', 0.08 * h);
    add(o, 'neck', -0.34 * h);
    add(o, 'shR', -0.95 * k, 0, -0.1 * k);
    add(o, 'elR', -1.85 * k);
    add(o, 'haR', 0.3 * k);
    add(o, 'shL', -1.1 * k, 0, 0.42 * k);
    add(o, 'elL', -1.55 * k);
    add(o, 'thL', -0.1 * h);
    add(o, 'knL', 0.2 * h);
    add(o, 'thR', -0.1 * h);
    add(o, 'knR', 0.2 * h);
  } else if (kind === 'carry') {
    add(o, 'shL', -0.5 * k, 0, 0.1 * k);
    add(o, 'shR', -0.5 * k, 0, -0.1 * k);
    add(o, 'elL', -1.0 * k);
    add(o, 'elR', -1.0 * k);
    /* forearms under it, at the belly */ add(o, 'spine', -0.1 * k);
    add(o, 'neck', 0.12 * k);
  } else if (kind === 'load') {
    // something heavy, lying across both his forearms before his chest: his back goes against the weight
    add(o, 'spine', -0.2 * k);
    add(o, 'neck', 0.16 * k);
    bears(o, 0, 0, 1, k);
  } else if (kind === 'take') {
    // something heavy off a cart's bed, at his waist: he leans over it, pulls it to him, and has it in his arms, as in `load`
    const u = bump(s, 0, 0.5, 0.95, 1.5),
      g = bump(s, 0.95, 1.5, 9, 10);
    add(o, 'spine', (0.62 * u - 0.2 * g) * k);
    add(o, 'chest', 0.12 * u * k);
    add(o, 'neck', (0.16 * g - 0.05 * u) * k);
    for (const S of ['L', 'R']) {
      add(o, 'th' + S, -0.36 * u * k);
      add(o, 'kn' + S, 0.66 * u * k);
      add(o, 'an' + S, 0.16 * u * k);
    }
    o[hy] -= 0.08 * u * k;
    bears(o, -1.4 * u, -0.25 * u, g, k);
  } else if (kind === 'put') {
    // and down off his arms: to the ground, or (`deep` under 1) onto what is there already; his back bends and his knees, his arms let go, and he comes up
    const u = bump(s, 0, 0.7, 0.95, 1.7) * deep,
      g = 1 - bump(s, 0.5, 0.95, 99, 99);
    add(o, 'spine', (0.72 * u - 0.2 * g) * k);
    add(o, 'chest', 0.2 * u * k);
    add(o, 'neck', (-0.2 * u + 0.16 * g) * k);
    add(o, 'thL', -0.6 * u * k);
    add(o, 'knL', 1.0 * u * k);
    add(o, 'anL', 0.2 * u * k);
    add(o, 'thR', -0.6 * u * k);
    add(o, 'knR', 1.0 * u * k);
    add(o, 'anR', 0.2 * u * k);
    o[hy] -= 0.22 * u * k;
    bears(o, -0.7 * u, -0.25 * u, g, k);
  } else if (kind === 'toss') {
    const c = Math.max(0, 1 - s / 0.3),
      h = bump(s, 0, 0.3, 0.4, 0.9); // the elbows straighten as it goes up and out, then the arms drop
    add(o, 'shL', (-0.5 * c - 1.6 * h) * k, 0, 0.1 * c * k);
    add(o, 'shR', (-0.5 * c - 1.6 * h) * k, 0, -0.1 * c * k);
    add(o, 'elL', (-1.0 * c - 0.2 * h) * k);
    add(o, 'elR', (-1.0 * c - 0.2 * h) * k);
    add(o, 'spine', 0.28 * h * k);
    add(o, 'chest', 0.1 * h * k);
    add(o, 'thL', -0.15 * h * k);
    add(o, 'knL', 0.3 * h * k);
  } else if (kind === 'reach') {
    const p = s % 3.4,
      u = bump(p, 0.1, 0.75, 1.6, 2.2) * k,
      w = Math.sin(s * 5.1) * bump(p, 0.7, 0.9, 1.5, 1.7) * k; // lean over, shift something, straighten up, look it over
    add(o, 'spine', 0.42 * u);
    add(o, 'chest', 0.12 * u, 0.1 * w);
    add(o, 'neck', 0.2 * u + 0.12 * (1 - u) * k * bump(p, 2.2, 2.6, 3.1, 3.4), 0.25 * bump(p, 2.2, 2.6, 3.1, 3.4) * k);
    add(o, 'shR', -1.05 * u, 0, -0.1 * u);
    add(o, 'elR', -0.35 * u + 0.25 * w);
    add(o, 'shL', -0.7 * u, 0, 0.1 * u);
    add(o, 'elL', -0.6 * u - 0.2 * w);
    add(o, 'haR', 0.2 * w);
    add(o, 'thL', -0.12 * u);
    add(o, 'knL', 0.22 * u);
  } else if (kind === 'press') {
    // both hands on a wound (the beacon): a hard shove of his weight into it as it starts (restart t0 for another), then
    // he keeps it up, easing and leaning in again every few seconds, and now and then the left hand comes up and goes back down further over
    const hard = bump(s, 0, 0.16, 0.55, 1.4),
      beat = bump(s % 2.7, 0.3, 0.8, 1.2, 2.1),
      g = bump(s % 7.3, 4.6, 4.85, 5.2, 5.7),
      u = (0.7 * hard + 0.35 * beat) * k;
    add(o, 'spine', 0.16 * u);
    add(o, 'chest', 0.06 * u);
    add(o, 'neck', 0.1 * u);
    add(o, 'shL', -0.2 * u);
    add(o, 'shR', -0.2 * u);
    add(o, 'elL', 0.24 * u);
    add(o, 'elR', 0.24 * u);
    o[hy] -= 0.03 * u;
    add(o, 'shL', -0.3 * g * k, 0, 0.08 * g * k);
    add(o, 'elL', -0.4 * g * k);
  } else if (kind === 'shake') {
    // kneeling, hands on someone who has stopped: quick shoves at him, fading out over about three seconds
    const e = Math.max(0, 1 - s / 3.2),
      u = Math.abs(Math.sin(s * 6.5)) * e * e * k;
    add(o, 'spine', 0.14 * u);
    add(o, 'chest', 0.05 * u);
    add(o, 'neck', 0.16 * u);
    add(o, 'shL', -0.28 * u);
    add(o, 'shR', -0.28 * u);
    add(o, 'elL', 0.32 * u);
    add(o, 'elR', 0.32 * u);
    o[hy] -= 0.02 * u;
  } else if (kind === 'cheer') {
    // (the company round the ring, owner, 2 Jan 2027) his sword arm thrown up, twice, and the rest of him after it: up off his heels, his head back
    const up = bump(s, 0, 0.2, 1.05, 1.5) * k,
      p = (0.5 - 0.5 * Math.cos((Math.min(s, 1.05) / 0.525) * 2 * PI)) * up,
      dip = bump(s, 0, 0.1, 0.1, 0.24) * k; // (his knees give first)
    lay(o, 'shR', -2.5 - 0.3 * p, 0, -0.32, up);
    lay(o, 'elR', -0.85 + 0.6 * p, 0, 0, up);
    lay(o, 'haR', 1.7, 0, 0, up); // (his blade straight up)
    add(o, 'shL', -0.35 * up, 0, 0.12 * up);
    add(o, 'elL', -0.5 * up);
    add(o, 'spine', -0.08 * up + 0.1 * dip, 0.1 * up);
    add(o, 'chest', -0.07 * up, 0.08 * up);
    add(o, 'neck', -0.1 * up);
    for (const S of ['L', 'R']) {
      add(o, 'th' + S, -0.24 * dip);
      add(o, 'kn' + S, 0.48 * dip);
      add(o, 'an' + S, -0.24 * dip);
    }
    o[hy] += 0.025 * p - 0.03 * dip;
  } else if (kind === 'beat') {
    // his shield held before him and the flat of his sword knocked on it, over and over (`deep`: seconds from one knock to the next; it lands at
    // the end of each)
    const u = (s % deep) / deep,
      off = u < 0.72 ? Math.sin(Math.min(1, u / 0.5) * (PI / 2)) : 1 - ((u - 0.72) / 0.28) ** 2, // (drawn back slowly, and it falls)
      hit = bump(u, 0, 0.02, 0.05, 0.3);
    lay(o, 'shL', -0.72 - 0.06 * hit, -0.35, 0.1, k);
    lay(o, 'elL', -1.5, 0, -0.4, k);
    lay(o, 'shield', -0.15, 0, 0, k);
    lay(o, 'shR', -0.75 - 0.35 * off, 0.25 - 0.95 * off, -0.2 - 0.3 * off, k);
    lay(o, 'elR', -1.1 - 0.35 * off, 0, 0, k);
    lay(o, 'haR', 0.9 - 0.95 * off, 1.3 - 1.2 * off, 0, k); // (the flat across the shield's face)
    add(o, 'chest', 0.04 * hit * k, (0.09 - 0.16 * off) * k);
    add(o, 'neck', 0.05 * hit * k, (0.1 * off - 0.05) * k);
    add(o, 'shL', 0.05 * hit * k);
  } else if (kind === 'fist') {
    // (a brawl's onlookers, owner, 2 Jan 2027: "raising of fists, shouting, etc.") his fist over his head, and he goes up and down with it
    const p = 0.5 - 0.5 * Math.cos((s / deep) * 2 * PI),
      w = Math.sin((s / deep) * PI + deep * 9); // (from one foot to the other, slower)
    lay(o, 'shR', -2.5 - 0.45 * p, 0, -0.3 - 0.12 * w, k);
    lay(o, 'elR', -1.55 + 1.4 * p, 0, 0, k);
    lay(o, 'haR', 0, 0, 0, k);
    add(o, 'shL', -0.3 * k, 0, (0.1 + 0.08 * p) * k);
    add(o, 'elL', -0.45 * k);
    add(o, 'spine', 0.07 * k - 0.08 * p * k, 0.12 * k, 0.05 * w * k);
    add(o, 'chest', -0.06 * p * k, 0.08 * p * k, 0.04 * w * k);
    add(o, 'neck', -0.14 * k + 0.08 * p * k, -0.1 * k);
    for (const S of ['L', 'R']) {
      add(o, 'th' + S, -0.16 * (1 - p) * k);
      add(o, 'kn' + S, 0.32 * (1 - p) * k);
      add(o, 'an' + S, -0.16 * (1 - p) * k);
    }
    o[hy] += (0.02 * p - 0.02 * (1 - p)) * k;
  } else if (kind === 'jab') {
    // leaning in at the two in the ring, his fist thrown out at them as he shouts: drawn back slowly, out fast
    const u = (s % deep) / deep,
      out = u < 0.25 ? Math.sin((u / 0.25) * (PI / 2)) : 1 - ((u - 0.25) / 0.75) ** 1.5;
    lay(o, 'shR', -0.95 - 0.8 * out, -0.1, -0.4 + 0.35 * out, k);
    lay(o, 'elR', -1.75 + 1.5 * out, 0, 0, k);
    lay(o, 'haR', 0, 0, 0, k);
    add(o, 'shL', 0.15 * k, 0, 0.15 * k);
    add(o, 'spine', (0.14 + 0.1 * out) * k, (-0.1 + 0.26 * out) * k);
    add(o, 'chest', 0.06 * out * k, 0.12 * out * k);
    add(o, 'neck', (-0.16 - 0.1 * out) * k, -0.24 * out * k);
    for (const S of ['L', 'R']) {
      add(o, 'th' + S, -0.14 * k);
      add(o, 'kn' + S, 0.28 * k);
      add(o, 'an' + S, -0.14 * k);
    }
    o[hy] -= 0.015 * k;
  } else if (kind === 'scoff') {
    // no! his arm up and flung down and away from him, his head after it
    const up = bump(s, 0, 0.2, 0.3, 0.55) * k,
      off = bump(s, 0.3, 0.5, 0.8, 1.3) * k;
    lay(o, 'shR', -1.9, 0, -0.35, up);
    lay(o, 'elR', -1.3, 0, 0, up);
    lay(o, 'shR', -0.35, 0, -0.95, off);
    lay(o, 'elR', -0.25, 0, 0, off);
    add(o, 'spine', -0.08 * up + 0.06 * off, -0.18 * off);
    add(o, 'chest', -0.06 * up, -0.14 * off);
    add(o, 'neck', -0.14 * up + 0.2 * off, -0.4 * off);
  } else if (kind === 'wince') {
    // somebody of theirs is struck: his head goes back and aside, his shoulders come up, and he looks again
    const u = bump(s, 0, 0.14, 0.4, 1.1) * k;
    add(o, 'neck', -0.16 * u, 0.3 * u, 0.14 * u);
    add(o, 'chest', -0.1 * u, 0.08 * u);
    add(o, 'spine', -0.07 * u);
    add(o, 'shL', -0.12 * u, 0, 0.16 * u);
    add(o, 'shR', -0.12 * u, 0, -0.16 * u);
    add(o, 'elL', -0.35 * u);
    add(o, 'elR', -0.3 * u);
  } else if (kind === 'doze') {
    const p = s % 5.2,
      sink = p < 4.5 ? Math.sin(((p / 4.5) * PI) / 2) ** 1.6 : 1 - (p - 4.5) / 0.7,
      j = p > 4.5 && p < 4.75 ? Math.sin(((p - 4.5) / 0.25) * PI) : 0;
    add(o, 'neck', (0.1 + 0.55 * sink - 0.2 * j) * k);
    add(o, 'chest', 0.12 * sink * k);
    add(o, 'spine', 0.06 * sink * k);
    add(o, 'shL', 0.06 * sink * k, 0, -0.05 * sink * k);
    add(o, 'shR', 0.06 * sink * k, 0, 0.05 * sink * k);
  }
}

// A figure that a stage script places, walks about and poses: bystanders, officers, the fallen.
// Nobody's target, and it never fights. It lives in G.extras until the world is next reset.
//   go(x, z, sp, face)  walk to a point, then turn to `face` if given
//   watch = someone     keep turned toward them while standing
//   lie()               dead on the ground (and no longer in anyone's way)
//   lookP, lookY        tip the head up (negative) or down, turn it left or right
//   lids (0 to 1)       his eyes held shut, for one who sleeps or dies in view (eased; lie() shuts them, and he blinks by himself)
//   voice               the label his lines go under when he has no name over his head (he moves as he speaks: talk.js)
//   plead, point, pant  (0 to 1) gestures laid over whatever he is doing, walking included: forearms up and apart, palms up,
//                       begging; the right arm thrown out straight ahead at shoulder height (turn him with watch to aim it, and
//                       his head back with lookY); short fast breaths, shoulders heaving. Tween them: they are applied as set.
//   sneak (0 to 1)      crouched: bent over on bent knees, standing or walking (keep his speed down: about 1.5)
//   work = { kind, t0 } a chore laid over standing or walking (see chore() above; chores() in story/helpers.js runs a round of them)
//   idle                every Extra not lying dead breathes and shifts a little by default (owner, 6 Dec 2026: NPCs stood like
//                       statues as scenes opened); set idle = null for one who must stay stock-still, or live to override it
//   live = { k, seed }  someone sitting or standing about while a scene plays: he breathes, and shifts a little now and then
// Turning on the spot, the head goes first and the feet take steps (owner, Nov 2026: a half turn with still legs looked odd).
export class Extra extends Char {
  constructor(look, x, z, face, o = {}) {
    super(look, o.scale || 1);
    this.type = { name: o.name || '' };
    this.gown = gowned(look); // (he walks as one does in a long robe: gownPose, anim.js)
    this.satchel = !!look.strap;
    this.place(x, z, face || 0);
    this.to = null;
    this.watch = null;
    this.faceTo = null;
    this.gait = 1;
    this.lookP = 0;
    this.lookY = 0;
    this.headY = 0;
    this.stepK = 0;
    this.out = null;
    this.live = null;
    this.work = null;
    this.wCur = null;
    this.wPrev = null;
    this.wK = 0;
    this.wPrevK = 0;
    this.idle = { k: 0.8, seed: G.extras.length * 1.37 + x * 0.11 };
    G.extras.push(this);
    this.animate(0, G.time);
  }
  get fixed() {
    return !this.to;
  } // standing still, the others walk round it
  go(x, z, sp = 1.6, face = null) {
    this.to = { x, z, sp, face };
    return this;
  }
  lie(clip, done) {
    this.dead = true;
    this.lids = 1;
    this.to = null;
    this.vel.set(0, 0, 0);
    this.play(clip, 0.08);
    if (done) this.ct = clip.dur;
  }
  update(dt) {
    const t = this.to;
    if (t) {
      const dx = t.x - this.pos.x,
        dz = t.z - this.pos.z,
        l = Math.hypot(dx, dz);
      // Round anyone standing or kneeling in the way (owner, 2 Dec 2026: at the muster a soldier whose way lay through the
      // kneeling sergeant walked in place against him). He heads for a point beside the nearest such figure on his line,
      // keeping to the side he chose for a second; if the figure is on the very spot he is going to, he stops short of it.
      let a = Math.atan2(dx, dz),
        hit = null,
        hf = 1e9,
        hl = 0,
        hR = 0;
      const ux = dx / (l || 1),
        uz = dz / (l || 1);
      // The hero too, while he stands (owner, 16 Dec 2026: the muster's three walking out of the ring could brush him); but
      // one walking up to him (a mark beside him) goes straight there, as before.
      const me = G.player,
        still = me && Math.hypot(me.vel.x, me.vel.z) < 0.4;
      for (const o of still ? [...G.enemies, ...G.extras, me] : [...G.enemies, ...G.extras]) {
        if (
          o === this ||
          (o !== me && !o.fixed) ||
          (o.dead && !o.solid) ||
          o.gone ||
          (o.root && o.root.visible === false)
        )
          continue;
        const ox = o.pos.x - this.pos.x,
          oz = o.pos.z - this.pos.z,
          f = ox * ux + oz * uz,
          lat = ox * uz - oz * ux,
          R = this.radius + o.radius + 0.25;
        if (f > -0.15 && f < Math.min(l, 2.6) + R && Math.abs(lat) < R && f < hf) {
          hit = o;
          hf = f;
          hl = lat;
          hR = R;
        }
      }
      if (hit && Math.hypot(t.x - hit.pos.x, t.z - hit.pos.z) < hR) {
        if (hit !== me && l < hR + 0.5) {
          this.to = null;
          this.faceTo = t.face;
        }
        hit = null;
      }
      if (hit) {
        if (!(G.time < this.sideT)) this.side = hl > 0 ? -1 : 1;
        this.sideT = G.time + 1;
        a = Math.atan2(
          hit.pos.x + uz * this.side * (hR + 0.2) - this.pos.x,
          hit.pos.z - ux * this.side * (hR + 0.2) - this.pos.z,
        );
      }
      if (!this.to) {
        /* stopped short */
      } else if (l < 0.15) {
        this.to = null;
        this.faceTo = t.face;
      } else {
        this.turnTo(a, 7, dt);
        const f = this.fwd(tmp),
          sp = Math.min(t.sp, l * 3 + 0.3);
        this.vel.x = damp(this.vel.x, f.x * sp, 8, dt);
        this.vel.z = damp(this.vel.z, f.z * sp, 8, dt);
      }
      this.gait = t.sp < 2.5 ? 2.4 : 1; // a walk takes real steps (see Char.setLoco)
    }
    let turn = 0,
      wheel = false; // how far he still has to turn, standing; and whether the feet are stepping round
    if (!this.to) {
      this.vel.multiplyScalar(Math.exp(-8 * dt));
      if (this.faceTo != null) {
        turn = this.turnTo(this.faceTo, 4, dt);
        wheel = Math.abs(turn) > 0.3;
        if (Math.abs(turn) < 0.02) this.faceTo = null;
      } else if (this.watch && !this.dead) {
        // Following someone who moves (owner, Nov 2026: the company round the ring swivelled on still legs as he walked to
        // the table): the head keeps on him while the body stands; once he is well off to one side, the body comes round
        // after it in a few steps, a little past him if he is still going, and stands again.
        const w = this.watch,
          a = this.angleTo(w),
          off = wrap(a - this.face),
          moving = Math.hypot(w.vel.x, w.vel.z) > 0.5;
        if (!this.wheelT && Math.abs(off) > (moving ? 0.6 : 0.25)) {
          this.wheelT = G.time;
          this.wheelS = moving ? Math.sign(off) * 0.12 : 0;
        } // (squares up to someone standing still)
        if (this.wheelT) {
          const go = Math.abs(this.headY) > 0.25 || Math.abs(off) < 1.2 || G.time - this.wheelT > 0.35; // (a big turn waits a moment for the head)
          turn = go ? this.turnTo(a + this.wheelS, 1.7, dt) : off;
          wheel = go;
          if (go && Math.abs(turn) < 0.04) this.wheelT = 0;
        } else turn = off; // head only
      }
    }
    if (this.to || !this.watch) this.wheelT = 0;
    const big = !this.clip && !this.dead && wheel;
    this.headY = damp(this.headY, this.clip || this.dead ? 0 : clamp(turn, -0.9, 0.9), 7, dt);
    this.stepK = damp(this.stepK, big ? 1 : 0, big ? 10 : 6, dt);
    this.setLoco(4.6, dt);
    if (this.stepK > 0.02 && !this.to) {
      this.speedN = Math.max(this.speedN, 0.13 * this.stepK);
      this.phase += dt * 9.5 * this.stepK;
    } // short steps round, in place
    if (this.work !== this.wCur) {
      this.wPrev = this.wCur;
      this.wPrevK = this.wK;
      this.wCur = this.work;
      this.wK = 0;
    }
    this.wK = damp(this.wK, this.wCur && !this.dead ? 1 : 0, 6, dt);
    this.wPrevK = damp(this.wPrevK, 0, 6, dt);
    if (this.wPrevK < 0.01 || this.dead) this.wPrev = null;
    if (this.dead) this.wK = 0;
  }
  layer(c) {
    const y = this.lookY + this.headY,
      p = this.lookP,
      k = this.sneak || 0,
      pl = this.plead || 0,
      pt = this.point || 0,
      pa = this.pant || 0;
    const id = this.dead ? null : this.live || this.idle,
      wc = this.wCur && this.wK > 0.01,
      wp = this.wPrev;
    if (!y && !p && !id && !k && !pl && !pt && !pa && !wc && !wp) return c;
    const o = this.out || (this.out = new Float32Array(c.length));
    o.set(c);
    if (k) {
      // bent double and on bent knees, standing or walking (half of PZ.d1's crouch, laid over whatever the legs are doing), the head kept up to see
      const J = (n, a, v) => {
        o[JI[n] * 3 + a] += v * k;
      };
      J('hips', 0, 0.12);
      J('spine', 0, 0.42);
      J('chest', 0, 0.12);
      J('neck', 0, -0.38);
      J('thL', 0, -0.5);
      J('knL', 0, 0.95);
      J('anL', 0, 0.15);
      J('thR', 0, -0.5);
      J('knR', 0, 0.95);
      J('anR', 0, 0.15);
      J('shL', 0, -0.25);
      J('elL', 0, -0.5);
      J('shR', 0, -0.25);
      J('elR', 0, -0.5);
      o[c.length - 2] -= 0.24 * k;
    }
    if (pl) {
      // begging: his elbows at his sides, his forearms up before him and apart, the palms of his hands turned up and out to whoever he begs;
      // hunched toward him, his head pushed forward. (Until 30 Dec 2026 his arms were turned in, and not out: his two hands met
      // before his belt and hung there from the wrists.)
      add(o, 'spine', 0.18 * pl);
      add(o, 'chest', 0.08 * pl);
      add(o, 'neck', -0.16 * pl);
      // (He trembled too, six to nine times a second. Owner, 31 Dec 2026: his arms shook too much. What is left is slow.)
      const t = G.time;
      for (const [S, m] of [
        ['L', -1],
        ['R', 1],
      ]) {
        // (his hands go up and down as he pleads, each a little after the other)
        const beg = 0.1 * Math.sin(t * 2.1 + 0.5 * m) + 0.04 * Math.sin(t * 3.4 + m);
        lay(o, 'sh' + S, -0.48 - 0.35 * beg, -0.3 * m, -0.16 * m, pl);
        lay(o, 'el' + S, -1.45 + beg, 0, 0, pl);
        lay(o, 'ha' + S, -0.12, -1.05 * m, 0, pl);
      }
    }
    if (pt) {
      // the arm thrown out straight at whoever he faces, the body leaning after it
      lay(o, 'shR', -1.42, 0, 0.08, pt);
      lay(o, 'elR', -0.14, 0, 0, pt);
      lay(o, 'haR', -0.03, -0.35, 0, pt);
      add(o, 'spine', 0.08 * pt, 0.12 * pt);
      add(o, 'chest', 0, 0.1 * pt);
    }
    if (pa) {
      // (arms held out before him, begging or pointing, stay where he holds them: his chest heaves under them)
      const b = Math.sin(G.time * 9),
        out = Math.max(pl, pt),
        up = 0.05 * (1 - out);
      add(o, 'chest', -0.06 * pa * b);
      add(o, 'spine', 0.05 * pa + 0.02 * pa * b);
      add(o, 'shL', 0.035 * out * pa * b, 0, up * pa * b);
      add(o, 'shR', 0.035 * out * pa * b, 0, -up * pa * b);
      add(o, 'neck', 0.03 * pa * b);
    }
    o[JI.neck * 3 + 1] += y * 0.7;
    o[JI.chest * 3 + 1] += y * 0.3;
    o[JI.neck * 3] += p * 0.8;
    o[JI.chest * 3] += p * 0.2;
    if (wp) chore(o, wp.kind, G.time - wp.t0, this.wPrevK, c.length - 2, wp.deep);
    if (wc) chore(o, this.wCur.kind, G.time - this.wCur.t0, this.wK, c.length - 2, this.wCur.deep);
    if (id) alive(o, id);
    return o;
  }
}
