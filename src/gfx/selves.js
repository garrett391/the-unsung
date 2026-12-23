import * as T from 'three';
import { G } from '../core/game.js';

// Which self of a figure is drawn (Dec 2026; the selves are made in actors/join.js, and in actors/halfface.js for the bare Veiled).
// People are drawn from fewer points the smaller they are in the picture. How small: how far off, by how long the lens is (`off`, below);
// a man of 1.8 m takes 0.9 / off of the picture's height.
// (Owner, 23 Dec 2026: people changed their detail as he looked at them, "like something isn't properly loading right". It went by where he
// was in each frame and nothing else: a camera that breathes on the line changed a man many times a second, one that drew back past it took
// the stripes off his head-wrap in the middle of a shot, and the line lay where he was still over a quarter of the picture high.) So now:
//   as a shot begins, or a move of the camera in it, everybody gets the self he will need at its nearest, where the camera is or is going;
//   while it lasts nobody gets a rougher one in a cutscene, and in play only when he is well past the line (`BACK`); nor the finest, in a
//   cutscene, until he fills the picture (`FACE`: one who only walks nearer stays as he was);
//   and in a cutscene the lines lie farther off.
// `test/swaps.mjs` counts who is still seen to change, over the whole game.
const CLOSE = 1.3; // (the first self gives way to the second: under three metres in play)
// The second to the third (its value is G.gfx.far: quality.js). It is what the shader goes by too (figure.js): from here on what is worn over
// a thing is drawn over it, so nobody is ever in his third self nearer than this.
export const FAR = { value: 3.4 };
// The two of them, for anybody made in join.js.
export const LINES = [CLOSE, FAR.value];
// The same for what lies on the ground (the dead, people asleep, a helm; `userData.low` of its shape): it is less than half as tall in the
// picture as somebody who stands there.
export const LOW = { value: 2, k: 0.6 };
const SCENE = 1.3, // (how much farther off the lines lie in a cutscene,
  FINEST = 1.15, // and the first of them, which is the dear one)
  BACK = 1.35, // (how far past a line one must be, in play, to go back over it: more than SCENE, or a scene that begins and ends without a cut would change him and change him back)
  GONE = 2.2, // (and in a cutscene past the last of them: he is a dot by then)
  FACE = 0.8;

const here = new T.Vector3(),
  look = new T.Vector3(),
  was = new T.Vector3(1e9, 0, 0),
  wasLook = new T.Vector3(),
  at = new T.Vector3();
let shot = 0,
  moves = 0,
  move = null,
  lens = 0;

// A new shot: the camera has jumped, or has turned or changed its lens as no camera that moves would. A new move: a script has sent it on its
// way from where it is (cam.shot with a time to it; cam.behind with one, back to play), in the middle of a shot.
function watch(cam) {
  const e = cam.matrixWorld.elements,
    k = cam.projectionMatrix.elements[5];
  const m = G.cam.cine || G.cam.blend;
  if (m !== move) {
    move = m;
    moves++;
  }
  here.set(e[12], e[13], e[14]);
  look.set(e[8], e[9], e[10]);
  if (here.equals(was) && look.equals(wasLook) && k === lens) return;
  if (here.distanceToSquared(was) > 1 || look.dot(wasLook) < 0.94 || Math.abs(k / lens - 1) > 0.1) shot++;
  was.copy(here);
  wasLook.copy(look);
  lens = k;
  LINES[1] = FAR.value = G.gfx.far;
  LOW.value = FAR.value * LOW.k;
}

// The self mesh `m` is to be drawn in (0 the finest), as seen by `cam`; `lines`: how far off each gives way to the next.
export function selfOf(m, cam, lines) {
  watch(cam);
  at.setFromMatrixPosition(m.matrixWorld);
  const scene = G.cinematic,
    k = (scene ? SCENE : 1) * (m.geometry.userData.low ? LOW.k : 1),
    first = scene ? FINEST : 1,
    d = at.distanceTo(here) / lens,
    want = (off, k, first) => {
      let i = 0;
      while (i < lines.length && off > lines[i] * (i ? k : first)) i++;
      return i;
    };
  if (m.shot === shot && m.moves === moves) {
    const finer = want(d, k, scene ? FACE : 1),
      rougher = !scene ? want(d, k * BACK, BACK) : d > lines[lines.length - 1] * k * GONE ? lines.length : 0;
    return (m.self = finer < m.self ? finer : Math.max(m.self, rougher));
  }
  // (how far off he will be when it is there; a lens twice as wide makes him about half as big)
  const { cine: c, blend: b, pos, lens: now } = G.cam,
    to = c ? (c.t < c.dur ? (at.distanceTo(c.p1) * c.k1) / now : Infinity) : b ? at.distanceTo(pos) / b.k0 : Infinity,
    self = want(Math.min(d, to / lens), k, first);
  m.self = m.shot === shot ? Math.min(m.self, self) : self; // (as a move begins, and not as it goes by: he is smallest then)
  m.shot = shot;
  m.moves = moves;
  return m.self;
}
