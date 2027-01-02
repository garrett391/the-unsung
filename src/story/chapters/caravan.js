// The 'caravan' chapter. Moved whole from mission.js; what several chapters share is in helpers.js.
import * as T from 'three';
import { knotted, lineOf, loopOf, nooseOn, tally, whirlOf } from '../../actors/snare.js';
import { readyHalf } from '../../actors/halfface.js';
import { clothMat, scrapOf, shadeOf } from '../../actors/wraps.js';
import { G } from '../../core/game.js';
import { SFX, stopMusic, playMusic, preloadMusic, forgetMusic } from '../../core/audio.js';
import { PI, rnd, lerp, clamp, wrap } from '../../core/util.js';
import { ui } from '../../ui/hud.js';
import { cam } from '../../world/camera.js';
import { OBSTACLES } from '../../world/level.js';
import { WASH, WAGONS, CASKS, WAREA, JUMP } from '../../world/wash.js';
import { PZ, C, P as pose } from '../../actors/anim.js';
import { FX, clearBlood, blood, glassPiece, clearGlass, poof } from '../../gfx/fx.js';
import { opts } from '../../core/input.js';
import { CL } from '../../actors/anim.js';
import { drawOnce, ready } from '../../actors/char.js';
import { lookOf } from '../../actors/enemy.js';
import { Extra } from '../../actors/extra.js';
import { JI, JN, buildHumanoid, jointedHand } from '../../actors/rig.js';
import { GRIP } from '../../actors/fingers.js';
import { javelinMesh } from '../../actors/missile.js';
import { toon } from '../../gfx/materials.js';
import { LOOKS, TYPES } from '../../actors/data.js';
import {
  stage,
  wash,
  glance,
  makeBead,
  BHOLD,
  inHand,
  SHARD,
  handOf,
  putAway,
  glow,
  stroll,
  passes,
  lieOn,
  turnTo,
  settled,
  panting,
  fr,
  fr3,
  rallyAll,
  SEAT,
  camp,
  raise,
  runTo,
  strides,
  strideTo,
  buckler,
  CPL,
  wa,
  wa3,
  squad,
  openHand,
  cordIn,
  DOWN,
  OVER,
  KNEE,
  AHEAD,
  ASIDE,
} from '../helpers.js';

const TOHIP = pose({ shL: [-0.1, 0, -0.5], elL: [-1.05], neck: [0.3] }); // the off hand in to the front of his belt, where he keeps the shard, his head bent to it (the caravan's 'hold': he is seen taking it out)
const kindle = (u) => 0.1 * Math.min(1, u * 6) + 0.9 * u ** 2.2; // a blade's light coming up (litK, 0 to 1): quickly through the first tenth, which doesn't show on pale glass, then slowly, where the eye sees every step, swelling at the end (owner, 20 Dec 2026: the pale one's went on "like a light switch": the bloom takes it to white by a fifth of the way)
// The front of the first Veiled's veil, once it is cut from him.
const cutVeil = (e) => {
  const m = G.prop(scrapOf(clothMat(LOOKS.veiled.veil, LOOKS.veiled.rim)));
  m.scale.setScalar(e.scale);
  return m;
};
// The first Veiled, made and drawn once while the screen is black (`drawOnce`): his shapes take some making. All of him: his veil and what
// is under it, the veil cut from him, the glass on his hand.
const readyLone = () => {
  ready(handOf('corporal')); // (and the hand the corporal holds the shard in)
  readyHalf();
  const lone = buildHumanoid({ ...TYPES.lone.look, crust: 1 });
  lone.root.add(cutVeil(TYPES.lone));
  drawOnce(lone);
};
let glintTex = null; // a soft dot of light for a lit blade seen from far off (the caravan's crest: at forty metres the blade itself is a few pixels)
function bladeGlint(e) {
  if (!glintTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d'),
      g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    glintTex = new T.CanvasTexture(c);
  }
  const sp = new T.Sprite(
    new T.SpriteMaterial({
      map: glintTex,
      color: 0xcdeeff,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    }),
  );
  sp.scale.setScalar(0.95);
  sp.position.copy(e.rig.wTip.position).multiplyScalar(0.55);
  e.rig.wTip.parent.add(sp);
  return sp;
}

// The drover sitting by the wheel, a hand to his side: in on his tunic, where a man in plate has it out over his breast (PZ.sit).
const SITS = pose({ shL: [-0.2, -1.05, 0] }, PZ.sitUp);

stage('caravan', {
  checkpoint: true, // (no cards now: it opens in the black, on the night the caravan was taken)
  async run(d) {
    const P = G.player,
      L = G.level,
      lvl = G.seenCaravan || 0,
      first = !lvl;
    let quiet = 0,
      gen = 0; // (a retry starts with the raiders closing, as they get their breath after it, at the duel, or as the Veiled come down across the narrows' mouth: G.seenCaravan 1, 2, 3 or 4)
    const take = () => {
      P.controlEnabled = false;
      P.lock = null;
      P.calm = true;
      G.cinematic = true;
      ui.cinematic(true);
      ui.objective('');
      ui.hint('');
      L.marker(null);
      ui.hideDialogue();
    };
    const give = () => {
      G.cinematic = false;
      ui.cinematic(false);
      P.calm = false;
      cam.behind();
      P.controlEnabled = true;
      G.freezeAI = false;
    };
    const eye = (c, h = 1.5) => [c.pos.x, L.height(c.pos.x, c.pos.z) + h, c.pos.z]; // (from the ground there: a figure just placed has no height yet)
    // a few lines said in turn without stopping the game ([who, text, seconds]); returns when they are said
    const lines = async (list) => {
      const g = gen;
      for (const [who, text, dur] of list) {
        if (G.talking || g !== gen) return;
        ui.say(who, text, dur);
        quiet = G.time + dur + 0.4;
        await d.wait(dur + 0.4);
      }
    };
    const say = (list) => {
      lines(list).catch(() => {});
    };
    const hush = () => {
      gen++;
      quiet = 0;
      ui.hideDialogue();
    }; // cut off whatever is being said in passing
    let S,
      drover,
      tk = null,
      endHaul = () => {},
      setHaul = () => {};
    const haul = { sp: 4.6 }; // (tk: the two who run the boy off; endHaul: the boy and the two out of sight, if they are not yet; setHaul(m): the three put down `m` metres up their way, behind a cut; haul.sp: how fast they go)
    // The way the two drag the boy off (local): from where they stood up, round the overturned wagon, and north up the drivers' own
    // tracks (world/wash.js TRACKS, kept clear of the rock that stands in them) and over the big dune. (19 Dec 2026: it was south, down the narrows.)
    const FROM = [
        [5.4, 20.6],
        [7.9, 22.3],
      ],
      WAYL = [
        [4.2, 21.6],
        [2.6, 24.2],
        [1.9, 28.0],
        [1.4, 31.8],
        [-1.0, 35.5],
        [-3.4, 39.5],
        [-5.5, 44.0],
        [-7.5, 49.0],
        [-9.5, 54.0],
        [-11.0, 58.0],
        [-12.5, 63.0],
        [-14.0, 68.0],
      ];
    // The boy, gone from the squad (owner, 17 Dec 2026: taken at the bend, and got back from the black tents in the next chapter).
    const lose = () => {
      const Co = S && S.corin;
      if (!Co) return;
      const k = G.allies.indexOf(Co);
      if (k >= 0) G.allies.splice(k, 1);
      Co.dispose();
      S.corin = null;
    };
    // Rope (owner, 19 Dec 2026: the pale coils on every chest were shown, dropped on the sand and never used, "and I don't really
    // like the way they look"; before that, 17 Dec: "it should be clearly highlighted that some of them have rope to take them").
    // Only a tallyman carries it now (TYPES.tallyman; actors/snare.js: the black cord, the hank at his hip, the knots across his
    // chest), and he uses it: in the bend's fight on the corporal and the squad, and after it on the boy. `fist`: the loop hanging
    // from a tallyman's left hand with its end trailing, for the terms' close shot ("On the rope.").
    const fist = (e) => {
      e.loop = nooseOn(e);
    };
    // The first time a line takes the corporal, the fight slows on how to get out of it. One listener for the chapter, replaced if
    // the chapter is started again. (Owner, 22 Dec 2026: "let's cut the mid fight chatter". The call when a line took one of the
    // squad, Brann's shout at the second lot and Hale's as they broke are gone: nobody speaks in the first fight.)
    if (G.offSnare) G.offSnare();
    G.offSnare = G.on((k, ev) => {
      if (k !== 'snared' || G.level.site !== 'wash') return;
      if (ev.victim === P) {
        if (!G.seenSnare) {
          G.seenSnare = true;
          ui.tip('Roped. Hammer {l} to break loose', () => !P.snared, 1.0).then(
            () => ui.hint(''),
            () => {},
          );
        }
      }
    });
    // The first of the Veiled stands up on the rocks over the south end of the narrows, still and unlit, from the moment they set off
    // from the bend, and nothing points to him (owner, 16 Dec 2026: further back, so that he is seen in the distance only by someone
    // looking, or up on a cliff side, and jumps down when you come close). Of the places one can stand up there (L.wash.rims) he has
    // the one most often in plain sight from the way down to him. He is the corporal's (mineT), and once down he lies where he falls
    // until the scene gets him up (stay).
    const NARROW = [-2.6, -21.0];
    let one = null;
    const sees = (ax, ay, az, bx, by, bz) => {
      for (let k = 0.06; k < 0.95; k += 0.04)
        if (L.wash.top(lerp(ax, bx, k), lerp(az, bz, k)) > lerp(ay, by, k)) return false;
      return true;
    }; // (local x and z)
    const perch = () => {
      let b = null,
        bs = -1e9;
      for (const r of L.wash.rims) {
        if (r.at[1] > -19 || r.at[1] < -30) continue;
        const y = L.wash.hl(...r.at) + r.h;
        let n = 0;
        for (const [x, z] of [
          [4, -2],
          [2.6, -5],
          [1.2, -8],
          [0, -10.5],
          [5.5, 6],
          [7.5, 13],
          [6, 20],
          [9.5, 16],
        ])
          if (sees(x, L.wash.hl(x, z) + 2.2, z, r.at[0], y + 1.2, r.at[1])) n++;
        const ky = L.wash.hl(...KN) + 1.15,
          seen =
            (sees(KN[0], ky, KN[1], r.at[0], y + 1.2, r.at[1]) ? 40 : 0) +
            (sees(KN[0], ky, KN[1], r.to[0], L.wash.hl(...r.to) + 1.2, r.to[1]) ? 10 : 0); // (19 Dec 2026: the boy points him out from where he kneels by the old man, and he is seen to come down)
        const sc =
          n * 4 + seen + Math.min(r.drop, 5) - Math.abs(r.at[1] + 25) * 0.3 - Math.max(0, Math.abs(r.to[1] + 22) - 4);
        if (sc > bs) {
          bs = sc;
          b = r;
        }
      }
      return b || L.wash.rims[0];
    };
    const standing = (down) => {
      if (one) return;
      const r = perch();
      one = G.spawn(
        'lone',
        ...wa(...(down ? r.to : r.at)),
        down ? { lives: 1 } : { lives: 1, vault: { to: wa(...r.to), h: r.h, dur: 0.85, arc: JUMP, stand: true } },
      ); // (down: already in the bed where he lands, a retry of the duel)
      one.hold = true;
      one.stay = 1e9;
      one.mineT = 1e9;
      one.ward = true;
      one.duel = true;
      one.spare = true;
    }; // (duel: the squad leaves him to the corporal, Ally.pickFoe. The copper cup on his belt is gone: owner, 19 Dec 2026, "just corny")
    const oneAt = (h) => [one.pos.x, L.height(one.pos.x, one.pos.z) + one.yoff + h, one.pos.z];
    // The pale one lying as he falls in the duel (LAID), laid along the slope of the sand: `k` from 0 (level) to 1. Level, on the side of
    // a bank, his hand and his sword were in the air. It is his hand and his blade's point that are set on the sand (`at`: how far each is
    // to his left and ahead of him), since they show it soonest. (Nothing else tips a figure: a stage that does sets it level again.)
    const lieAlong = (V, k) => {
      const s = Math.sin(V.face),
        c = Math.cos(V.face),
        y0 = L.height(V.pos.x, V.pos.z),
        up = ([l, a]) => L.height(V.pos.x + c * l + s * a, V.pos.z - s * l + c * a) + 0.03 - y0,
        at = [
          [-0.27, 1.22],
          [0.66, 2.2],
        ],
        [h, t] = at.map(up),
        det = at[0][0] * at[1][1] - at[0][1] * at[1][0];
      V.root.rotation.order = 'YXZ';
      V.root.rotation.x = -k * Math.atan((at[0][0] * t - at[1][0] * h) / det);
      V.root.rotation.z = k * Math.atan((at[1][1] * h - at[0][1] * t) / det);
    };
    // A camera low on the sand by one of them lying felled: three-quarters from behind the way he will face as he gets up (f; by
    // default the way he fell) and to one side, so he comes up across the frame toward whoever is beyond him. Clear of the banks, of
    // everyone, and of his own body as it lies (his feet to his head). Returns where it stands, how high, and what it looks at. `round`:
    // how far round from behind him it may stand, the first tried first.
    const lowCam = (V, f = V.face, round = [0.95, 0.7, 1.25, 0.45, 1.6, 2.0]) => {
      V.root.updateMatrixWorld(true);
      const jw = (n) => V.rig.J[n].getWorldPosition(new T.Vector3()),
        hd = jw('neck'),
        hn = jw('haR'),
        ft = jw('anL').add(jw('anR')).multiplyScalar(0.5),
        gy = L.height(V.pos.x, V.pos.z);
      const mid = [(hd.x + hd.x + hn.x) / 3, gy + 0.3, (hd.z + hd.z + hn.z) / 3],
        tall = innerWidth < innerHeight,
        figs = [P, ...G.allies, ...G.enemies.filter((o) => o !== V && !o.gone)];
      const seg = (x, z) => {
        const vx = hd.x - ft.x,
          vz = hd.z - ft.z,
          t = clamp(((x - ft.x) * vx + (z - ft.z) * vz) / (vx * vx + vz * vz || 1), 0, 1);
        return Math.hypot(x - ft.x - vx * t, z - ft.z - vz * t);
      };
      const clear = (x, z) =>
        WAREA.some((c) => Math.hypot(x - c.x, z - c.z) < c.r - 0.9) &&
        !OBSTACLES.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.5) &&
        seg(x, z) > 1.15 &&
        figs.every((o) => {
          const wx = o.pos.x - x,
            wz = o.pos.z - z,
            vx = V.pos.x - x,
            vz = V.pos.z - z,
            l = Math.hypot(wx, wz),
            vl = Math.hypot(vx, vz);
          const cs = (wx * vx + wz * vz) / (l * vl);
          return l > 1.3 && !(cs > 0.9 && l < vl) && !(cs > 0.72 && l < 2.6);
        }); // (nobody between, and nobody's back filling the near frame)
      let at = null;
      for (const st of [true, false])
        for (const R of tall ? [3.4, 2.9, 4.0] : [2.9, 2.5, 3.5])
          for (const th of round.flatMap((r) => [r, -r])) {
            const a = f + PI + th,
              x = V.pos.x + Math.sin(a) * R,
              z = V.pos.z + Math.cos(a) * R;
            if (!at && clear(x, z) && !(st && stoneIn(x, z, [V.pos.x, V.pos.z]))) at = [x, z];
          }
      if (!at) at = [V.pos.x - Math.cos(f) * 3, V.pos.z + Math.sin(f) * 3];
      const ax = at[0] - V.pos.x,
        az = at[1] - V.pos.z,
        al = Math.hypot(ax, az) || 1;
      return { at, cy: Math.max(L.height(at[0], at[1]), gy) + 0.5, mid, gy, ax: ax / al, az: az / al };
    };
    // Whether a rock stands up in the near part of a shot from (x, z) toward `to`, within `near` metres and inside the frame's width:
    // the bed's rocks are not all obstacles, and one a metre from the lens fills a corner of it (on a phone held upright most of all).
    const rockIn = (x, z, to, near = 3.4) => {
      const vx = to[0] - x,
        vz = to[1] - z,
        l = Math.hypot(vx, vz) || 1,
        fx = vx / l,
        fz = vz / l,
        th = innerWidth < innerHeight ? 0.36 : 0.62;
      for (let t = 0.5; t < near; t += 0.35)
        for (let k = -1; k <= 1.01; k += 0.25) {
          const lx = x + fx * t - fz * k * t * th - WASH.x,
            lz = z + fz * t + fx * k * t * th - WASH.z;
          if (L.wash.top(lx, lz) - L.wash.hl(lx, lz) > 0.3) return true;
        }
      return false;
    };
    // And whether one of the bed's loose stones lies close before a lens low down at (x, z) looking toward `to`: from half a metre up, one
    // the size of a head was a hill in the foot of the picture.
    const stoneIn = (x, z, to, near = 1.8) => {
      const vx = to[0] - x,
        vz = to[1] - z,
        l = Math.hypot(vx, vz) || 1,
        w = innerWidth < innerHeight ? 0.36 : 0.62;
      return L.wash.loose.some(([sx, sz, s]) => {
        const ox = WASH.x + sx - x,
          oz = WASH.z + sz - z,
          t = (ox * vx + oz * vz) / l;
        return t > -0.2 && t < near && Math.abs(ox * vz - oz * vx) / l < Math.max(0, t) * w + s + 0.05;
      });
    };
    const [Bx, Bz, Br] = WAGONS[1],
      bx = Math.cos(Br),
      bz = -Math.sin(Br),
      SIT = [Bx + bx * 1.75, Bz + bz * 1.75],
      sitF = Math.atan2(bx, bz); // the drover, sitting against the second wagon's side
    // The bend, seen from down the wash: the frame the chapter opens on, the night the caravan was taken, and the squad's first
    // look at it by day, the same picture empty. On a phone held upright (about 35 degrees across) it turns in toward the fire,
    // or the fire is at the frame's edge.
    const bend = () => {
      const x = innerWidth < innerHeight ? 5.4 : 7.5,
        z = 15.5;
      return { x: WASH.x + x, z: WASH.z + z, y: 0.9, from: wa3(3.4, 2.4, 2.5), look: wa3(x, 0.9, z) };
    };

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
      ui.fade(1, 0);
      G.resetWorld({
        site: 'wash',
        sky: ['night', 'dawn'],
        before: true,
        amb: 'fire',
        look: 'corporal',
        player: [...wa(0.5, -63), 0],
        corin: null,
        quiet: true,
      });
      G.carry = null;
      take();
      G.freezeAI = true;
      G.maxAtk = 2;
      P.setVisible(false);
      P.shadow.visible = false;
      preloadMusic('vigil', 'gait');
      // (Owner, 9 Dec 2026: the "Weeks later" card here, with its summary and its tap, broke the run from the lesson into the night.)
      // A place and a time on a card that goes by itself: the lesson's theme goes out under it and the fire comes up (resetWorld's
      // bed), so the camp is heard before it is seen.
      stopMusic(3.5);
      L.setDawn(0.08);
      ui.letterbox(true);
      G.beat = 'card'; // (a breath of dawn on the horizon behind the dark)
      await d.chronicle('The old road', ['<em>Weeks later, before first light.</em>']);
      ui.chronClose();
      G.beat = 'camp';
      const FIRE = [3.4, 15.2],
        dv = new Extra(LOOKS.drover, ...wa(FIRE[0], FIRE[1] - 1.3), 0);
      dv.unbound = true;
      dv.play(C(0.1, [0, SEAT(1, 'lean')]), 0.01);
      dv.live = { k: 0.55, seed: 2 };
      dv.lookP = 0.3; // on a bale, leaning in to the warmth
      const B = bend(),
        GL = [B.from, B.look]; // the glance's frame
      await d.wait(0.6); // a beat of the fire in the dark
      cam.shot([GL[0][0] - 0.7, GL[0][1] - 0.2, GL[0][2] - 1.4], GL[1]);
      cam.shot(GL[0], GL[1], 7.0, { ease: 'o' });
      ui.fade(0, 2.6);
      await d.wait(6.4);
      // Low on the sand north of the camp, the fire small beyond. A rumble comes up under the fire, the grains on the ground begin
      // to dance, and a few steps off the ground swells, sand running off it; a second further back. Nothing breaks the surface.
      // A swell is a patch of the wash's own sheet (its material, its texture by the same uv, its colour where it lies) on a finer
      // grid, laid just under the ground; lifting it brings its middle up out of the ground, and the edge where it comes out
      // spreads as it rises.
      const swell = (x, z, R) => {
        const sh = L.wash.sheet,
          sp = sh.geometry.attributes.position,
          sc = sh.geometry.attributes.color;
        let bi = 0,
          bd = 1e9; // (the sheet is in the wash's own frame)
        for (let i = 0; i < sp.count; i++) {
          const dd = (sp.getX(i) + WASH.x - x) ** 2 + (sp.getZ(i) + WASH.z - z) ** 2;
          if (dd < bd) {
            bd = dd;
            bi = i;
          }
        }
        const N = 24,
          n = (N + 1) * (N + 1),
          pos = new Float32Array(n * 3),
          uv = new Float32Array(n * 2),
          col = new Float32Array(n * 3),
          base = new Float32Array(n),
          shp = new Float32Array(n),
          idx = [];
        for (let j = 0; j <= N; j++)
          for (let i = 0; i <= N; i++) {
            const k = j * (N + 1) + i,
              px = x + ((i / N) * 2 - 1) * R,
              pz = z + ((j / N) * 2 - 1) * R,
              a = Math.atan2(pz - z, px - x),
              r = (Math.hypot(px - x, pz - z) / R) * (1 + 0.16 * Math.sin(a * 3 + x) + 0.09 * Math.sin(a * 5 + z)); // (not quite round)
            pos[k * 3] = px;
            pos[k * 3 + 2] = pz;
            base[k] = L.height(px, pz);
            shp[k] = r < 1 ? (1 - r * r) ** 2 : 0;
            uv[k * 2] = (px - WASH.x) / 7;
            uv[k * 2 + 1] = (pz - WASH.z) / 7;
            col[k * 3] = sc.getX(bi);
            col[k * 3 + 1] = sc.getY(bi);
            col[k * 3 + 2] = sc.getZ(bi);
            if (i < N && j < N) idx.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2);
          }
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.BufferAttribute(pos, 3));
        geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
        geo.setAttribute('color', new T.BufferAttribute(col, 3));
        geo.setIndex(idx);
        const m = new T.Mesh(geo, sh.material);
        m.receiveShadow = true;
        G.prop(m);
        const sw = {
          x,
          z,
          R,
          h: 0,
          set(h, t) {
            sw.h = h;
            const q = (h + 0.03) * (1 + 0.06 * Math.sin(t * 37));
            for (let k = 0; k < n; k++) pos[k * 3 + 1] = base[k] - 0.03 + q * shp[k];
            geo.attributes.position.needsUpdate = true;
            geo.computeVertexNormals();
            geo.computeBoundingSphere();
          },
        };
        sw.set(0, 0);
        return sw;
      };
      const S0 = wa3(1.3, 0.32, 27.2),
        LOOK = wa3(2.9, 0.3, 16.0),
        sw1 = swell(...wa(1.75, 24.0), 1.0),
        sw2 = swell(...wa(0.2, 20.6), 0.8),
        tmp = new T.Vector3();
      cam.hold(S0, LOOK, { lens: 0.9, hand: 0.003 });
      SFX.amb('fire', 0.07, 0.4);
      G.beat = 'sand'; // (a hard cut: the fire is further off now)
      const rum = SFX.quake(0.9, { at: 1.6, in: 2.8, lp: 220 }); // (the vault's shaking, from after its first blow, low and coming up slowly: felt more than heard)
      let st = 0;
      const ez = (u) => {
        u = clamp(u, 0, 1);
        return u * u * (3 - 2 * u);
      };
      const stir = d.every((dt) => {
        st += dt;
        const I = ez((st - 0.7) / 3.4);
        G.shake = Math.max(G.shake, 0.022 * I);
        const fx = cam.look.x - cam.pos.x,
          fz = cam.look.z - cam.pos.z,
          fl = Math.hypot(fx, fz) || 1;
        for (let q = Math.random() * 55 * I * dt; q > 0; q -= 1) {
          if (q < 1 && Math.random() > q) break; // grains hopping on the ground, all over, near and far
          const dd = rnd(0.9, 8),
            lat = rnd(-0.5, 0.5) * dd,
            gx = cam.pos.x + (fx / fl) * dd - (fz / fl) * lat,
            gz = cam.pos.z + (fz / fl) * dd + (fx / fl) * lat;
          FX.grit.emit(tmp.set(gx, L.height(gx, gz) + 0.03, gz), 1, 0.12, 0x76664f, 0.4, {
            up: rnd(0.5, 1.3) * (0.4 + I * 0.6),
            spread: 0.02,
          });
        }
        if (Math.random() < 3 * I * dt) {
          const a = rnd(0, PI * 2),
            dd = rnd(1.5, 6);
          FX.dust.emit(
            tmp.set(
              cam.pos.x + (fx / fl) * dd + Math.cos(a),
              L.height(cam.pos.x, cam.pos.z) + 0.05,
              cam.pos.z + (fz / fl) * dd + Math.sin(a),
            ),
            1,
            0.15,
            0x3a3229,
            1.6,
            { flat: 1, grav: -0.05, spread: 0.3 },
          );
        } // a low haze lifting
        for (const [w, t0, dur, h] of [
          [sw1, 1.5, 3.3, 0.27],
          [sw2, 2.4, 2.6, 0.17],
        ]) {
          const u = (st - t0) / dur;
          if (u <= 0) continue;
          w.set(h * ez(u) ** 1.4, st);
          if (Math.random() < 26 * ez(u) * dt) {
            const a = rnd(0, PI * 2),
              r = w.R * rnd(0.35, 0.8),
              px = w.x + Math.cos(a) * r,
              pz = w.z + Math.sin(a) * r; // sand running off it
            FX.grit.emit(
              tmp.set(px, L.height(px, pz) + w.h * (1 - (r / w.R) ** 2) ** 2 + 0.02, pz),
              2,
              0.1,
              0x66574a,
              0.55,
              { vx: Math.cos(a) * 0.45, vz: Math.sin(a) * 0.45, up: 0.15, spread: 0.04 },
            );
          }
        }
      });
      await d.wait(4.7);
      // and the drover, from out there, on a long lens over the fire: he lifts his head, sits up, and looks at it.
      stir();
      G.shake = 0;
      SFX.amb('fire', 0.2, 0.3);
      G.beat = 'drover';
      const HEAD = [dv.pos.x, dv.pos.y + 1.08, dv.pos.z],
        E2 = wa3(2.9, 1.6, 19.9);
      cam.hold(E2, HEAD, { lens: 0.24, hand: 0.006 });
      await d.wait(1.2);
      const y0 = dv.lookY,
        p0 = dv.lookP,
        y1 = clamp(wrap(Math.atan2(E2[0] - dv.pos.x, E2[2] - dv.pos.z) - dv.face), -1.1, 1.1);
      dv.live = { k: 0.15, seed: 2 };
      dv.play(C(1.2, [0, SEAT(1, 'lean')], [1.2, SEAT(1, 'up')]), 0.2);
      await d.tween(1.3, (u) => {
        const k = u * u * (3 - 2 * u);
        dv.lookY = lerp(y0, y1, k);
        dv.lookP = lerp(p0, -0.12, k);
      });
      await d.wait(2.2);
      ui.fade(1, 0);
      rum(0.04);
      SFX.amb(null, 0, 0.05);
      await d.wait(1.4); // cut: black, and nothing to hear
      // ---- the well picket, four days on: the caravan is late. The dead corporal's stripe. (Owner, 9 Dec 2026: from the night it
      // jumped straight to what read as the next morning.) The place and the time on a card that goes by itself, in the silence;
      // the wind comes up as the picture does.
      G.beat = 'later';
      await d.chronicle('The well picket', ['<em>Four days later.</em>']);
      ui.chronClose();
      G.resetWorld({ site: 'front', sky: 'morning', look: 'ranker', player: [...fr(2.2, -36.0), 0], corin: null });
      P.setVisible(true);
      P.shadow.visible = true;
      take();
      G.freezeAI = true;
      G.maxAtk = 2;
      // (owner, 7 Dec 2026: the sword lessons that were here, weeks on at the same place, broke the story up; they are taught at
      // first light before the tracks north now, after the caravan, as the end of Corin's training)
      wash();
      forgetMusic();
      preloadMusic('vigil', 'gait');
      // (Owner, 7 Dec 2026: the sergeant at his whetstone and the grave was cut. The boy took the sword at the first lesson, so the
      // line about it was old news, and it put two "it was his" beats back to back with the stripe. The stripe and "get them home"
      // are his scene now, and the night at the picket before the tracks north is his own.)
      const sgt = new Extra(TYPES.sergeant.look, ...fr(0.9, -38.4), 0, { scale: TYPES.sergeant.scale });
      sgt.watch = P;
      P.face = P.angleTo(sgt);
      S = squad([
        [...fr(4.6, -35.6), -2.4],
        [...fr(-0.8, -35.0), 2.6],
        [...fr(3.8, -33.8), -2.8],
        [...fr(3.7, -42.9), 2.6],
      ]);
      L.front.camp({ grave: true });
      camp(d, 'day'); // the post goes on about its morning behind them
      S.corin.face = Math.atan2(2.6 - 3.7, -41.6 + 42.9) + PI * 0.15; // by the trough, where his brother died: not with the others
      S.corin.mood = 0.5;
      cam.shot(fr3(-5.5, 2.4, -30.5), fr3(2.0, 1.2, -38.5));
      cam.shot(fr3(-4.2, 2.0, -31.6), fr3(2.0, 1.2, -38.5), 9);
      ui.fade(0, 2.4);
      await d.wait(3.0);
      const dir = [-0.476, -0.879],
        perp = [0.879, -0.476];
      cam.shot(fr3(2.2 - dir[0] * 2.3 + perp[0] * 1.0, 1.8, -36.0 - dir[1] * 2.3 + perp[1] * 1.0), eye(sgt, 1.45));
      cam.shot(fr3(2.2 - dir[0] * 2.1 + perp[0] * 0.95, 1.8, -36.0 - dir[1] * 2.1 + perp[1] * 0.95), eye(sgt, 1.45), 9); // over his shoulder, at the sergeant
      await passes(d, [
        ['Sergeant', "The salt caravan's four days late on the old road. Nobody's seen it."],
        ['Sergeant', 'Give me your arm.'],
      ]);
      P.wear('corporal');
      SFX.cue && SFX.cue(); // (owner, 21 Nov 2026: it wasn't clear what he was given) the stripe, close, on his sword arm
      {
        const f = P.face,
          fw = [Math.sin(f), Math.cos(f)],
          rt = [-Math.cos(f), Math.sin(f)],
          ax = P.pos.x + rt[0] * 0.3,
          az = P.pos.z + rt[1] * 0.3,
          y = L.height(P.pos.x, P.pos.z);
        cam.shot([ax + fw[0] * 0.75 + rt[0] * 0.95, y + 1.0, az + fw[1] * 0.75 + rt[1] * 0.95], [ax, y + 1.2, az]);
        cam.shot([ax + fw[0] * 0.65 + rt[0] * 0.8, y + 1.02, az + fw[1] * 0.65 + rt[1] * 0.8], [ax, y + 1.2, az], 7);
      }
      // (Owner, 14 Dec 2026: tightened. Whose stripe it was is left to the place: the grave behind them, the boy at the trough where
      // his brother died. "It was his. It's yours now.", "That was my brother's." and "...Then I'll run." are cut; the rank is given in
      // one word, and the boy answers the stripe with a nod. "Corin. You run for him now." was cut too: the grave's "The boy's yours now"
      // already gave him over, and the orders name him with the squad.) The stripe going on in silence, then the word to his face.
      await d.wait(2.2);
      cam.shot(fr3(0.9 + dir[0] * 1.6 - perp[0] * 1.15, 1.7, -38.4 + dir[1] * 1.6 - perp[1] * 1.15), eye(P, 1.4));
      cam.shot(fr3(0.9 + dir[0] * 1.5 - perp[0] * 1.1, 1.7, -38.4 + dir[1] * 1.5 - perp[1] * 1.1), eye(P, 1.45), 8); // past the sergeant's other shoulder, at him
      await d.wait(0.5);
      await passes(d, [['Sergeant', 'Corporal.']]);
      {
        const f = S.corin.face,
          cx = 3.7 + Math.sin(f) * 2.3 + Math.cos(f) * 0.9,
          cz = -42.9 + Math.cos(f) * 2.3 - Math.sin(f) * 0.9;
        cam.shot(fr3(cx, 1.25, cz), eye(S.corin, 1.0));
        cam.shot(fr3(cx - Math.sin(f) * 0.2, 1.2, cz - Math.cos(f) * 0.2), eye(S.corin, 1.0), 6);
      } // the boy, by the trough, from in front of him
      {
        const Co = S.corin;
        let nk = 0;
        Co.layer = function (c) {
          if (!nk) return c;
          const o = this._nod || (this._nod = new Float32Array(c.length));
          o.set(c);
          o[JI.neck * 3] += nk;
          return o;
        };
        await d.wait(0.9);
        await d.tween(0.5, (u) => {
          nk = 0.3 * Math.sin(PI * u);
        });
        await d.wait(0.5);
        Co.layer = null;
      } // he looks at it a beat, then one nod, and nothing said (owner, 14 Dec 2026: quicker)
      // (Owner, 14 Dec 2026: the camera stayed on a wide of the group through both lines. Each speaker has his shot now.
      // 16 Dec 2026: Hale's "Corporal. ...That'll take some getting used to." is cut; the nod goes straight to the orders.)
      await passes(d, [
        [
          'Sergeant',
          'Hale, Brann, Wren, the boy. Find the caravan. ...And get them home.',
          () => {
            // on the sergeant, over the corporal's other shoulder: the opening's side had Hale's helm in the lens, and from in front of him the sergeant was in profile, looking off at him (draft: the order he dies repeating, planted as an ordinary one)
            cam.shot(
              fr3(2.2 - dir[0] * 1.6 - perp[0] * 0.9, 1.75, -36.0 - dir[1] * 1.6 - perp[1] * 0.9),
              eye(sgt, 1.5),
              0,
              { lens: 0.8 },
            );
            cam.shot(
              fr3(2.2 - dir[0] * 1.45 - perp[0] * 0.85, 1.74, -36.0 - dir[1] * 1.45 - perp[1] * 0.85),
              eye(sgt, 1.5),
              8,
            );
          },
        ],
      ]);
      await d.wait(0.6);
      ui.fade(1, 1.4);
      await d.wait(1.6);
      ui.hideDialogue();
      // (Owner, 8 Dec 2026: a walk out at dusk stood here; 9 Dec 2026: it was the chapter's second shot of the five walking, and
      // the night at the caravan that opens the chapter does its work. From the orders straight to the wash.)
      wash(); // the wash has its own music from here
      // (Owner, 14 Dec 2026: the black after the orders said nothing.) A place and a time, going by itself like the chapter's other
      // two; its heading is the opening night's, so the squad is seen coming to the place the night was.
      G.beat = 'card2';
      // (the first Veiled's shapes take some making, up to a second or more on a phone: done while the card is read, when nothing moves)
      d.wait(2)
        .then(readyHalf)
        .catch(() => {});
      await d.chronicle('The old road', ['<em>The next day.</em>']);
      ui.chronClose();
      // ---- the old road, the next day, and down into the wash
      G.resetWorld({ site: 'wash', sky: 'day', look: 'corporal', player: [...wa(0.5, -63), 0], corin: null });
      readyLone(); // (drawn here, in the black, not when he steps out)
      ready(LOOKS.drover); // (nor the old man, when the boy finds him under the wagon)
      G.beat = 'road';
      S = squad();
      G.maxAtk = 2; // each already in his place, so they set off as he does instead of running out to it
      for (const a of G.allies) a.fallIn(0, rnd(0.9, 2.8));
      P.vel.set(0, 0, 2.2);
      take();
      G.freezeAI = false;
      P.walk = { x: WASH.x + 0.5, z: WASH.z - 55, sp: 2.2 }; // (already walking as it fades up, each a little short of his place) // they walk in; the camera watches them come
      cam.shot(wa3(4.2, 1.5, -46.5), wa3(0.4, 1.3, -61));
      cam.shot(wa3(3.6, 1.7, -46.0), wa3(0.4, 1.4, -57), 7);
      ui.fade(0, 1.6); // out in front of them, as they come up the track
      await d.wait(5.5);
      P.walk = null;
      P.face = 0;
      give();
      ui.objective('Follow the road north');
      L.goal(...wa(6, 12)); // (the pointer only: no beam, as the owner asked)
      // (Owner, 21 Nov 2026: no beam of light on the way down: the track and the wash lead him, and the beam took his eye off the
      // place. And less talk: someone walking quickly ran into a queue of lines, and the arrival waited for them.) Two short things
      // are said on the way; reaching the bend cuts off whatever is being said.
      const talkAt = []; // (owner, 19 Dec 2026, sixth batch: the talk on the way in and round the wagons "is too distracting". Nothing is said on the road now: Brann's broken wheel and the boy's answer are gone)
      const chat = d.every(() => {
        for (const t of talkAt)
          if (!t.done && P.pos.z > WASH.z + t[0] && G.time > quiet) {
            t.done = true;
            say(t[1]);
          }
      });
      await d.until(() => P.pos.z > WASH.z - 27);
      ui.objective('Follow the wash');
      await d.until(() => P.pos.z > WASH.z + 1.5);
      chat();
      hush();
      ui.objective('');
      L.marker(null);
      // the bend, and in it the caravan, stopped
      G.freezeAI = true;
      {
        const B = bend();
        await glance(d, B.x, B.z, { from: B.from, y: B.y, hold: 3.4 });
      }
      G.freezeAI = false; // (the frame the chapter opened on, the night it was taken: the same picture, empty)
      say([['Hale', 'No beasts.', 2.0]]); // (the corporal's orders to each of them are gone: the objective says to search it, and each goes to his own thing)
      // ---- what is there to see: three things, each looked at by one of them, who goes to it as he comes near. (Owner, 21 Nov
      // 2026: it took several times round to get all three. A find used to wait until nobody was speaking, so walking past one
      // during a line missed it. Now it counts the moment he is near, from further off, and what is said about it waits its turn.)
      const finds = [
        {
          at: CASKS,
          r: 4.6,
          post: [8.8, 13.6],
          who: S.wren,
          act: 'stoop',
          lines: [['Wren', 'Poured out. So nobody walks back.', 2.8]], // (draft; the boy's question before it is cut: the two shots of the stain ask it)
          // (Owner, 16 Dec 2026: the others went on walking about through the shots of him kneeling, and anyone on his way to the
          // casks walked through them.) A short scene: behind the first cut everyone is put where they were going, Wren at the casks,
          // and he is on his knee at the edge of the stain; nobody moves until it is over.
          pic: async () => {
            const [cx, cz] = wa(...CASKS),
              y = L.height(cx, cz);
            hold = true;
            P.controlEnabled = false;
            G.cinematic = true;
            ui.cinematic(true);
            P.lock = null;
            for (const a of G.allies) {
              a.vel.set(0, 0, 0);
              const at = a === S.wren ? [...wa(8.8, 13.6), Math.atan2(CASKS[0] - 8.8, CASKS[1] - 13.6)] : a.post;
              if (at) {
                a.place(at[0], at[1], at[2]);
                a.post = at;
              }
              a.postSp = null;
              a.stop(0.05);
            }
            let a = Math.atan2(cx - P.pos.x, cz - P.pos.z);
            const mk = [cx - Math.sin(a) * 1.7, cz - Math.cos(a) * 1.7]; // his mark: on his side of it, at the stain's edge
            if (G.allies.some((o) => Math.hypot(o.pos.x - mk[0], o.pos.z - mk[1]) < 1.2)) {
              a += 0.9;
              mk[0] = cx - Math.sin(a) * 1.7;
              mk[1] = cz - Math.cos(a) * 1.7;
            }
            const dx = Math.sin(a),
              dz = Math.cos(a);
            cam.hold([cx - dz * 3.0 - dx * 1.4, y + 2.6, cz + dx * 3.0 - dz * 1.4], [cx + 0.2, y, cz + 0.3], {
              lens: 1.0,
            }); // the wet sand under the broken casks, going dark
            P.place(mk[0], mk[1], a);
            P.state = 'cine';
            P.play(C(0.1, [0, PZ.kneelBy]), 0.01);
            await d.wait(2.2);
            cam.hold(
              [cx + dx * 2.4 + dz * 1.5, y + 1.0, cz + dz * 2.4 - dx * 1.5],
              [P.pos.x, P.pos.y + 0.75, P.pos.z],
              { lens: 0.8 },
            );
            await d.wait(1.9); // and him, down on a knee, looking at it across the stain
            P.stop(0.3);
            P.state = 'loco';
            G.cinematic = false;
            ui.cinematic(false);
            P.controlEnabled = true;
            cam.behind();
            hold = false;
            for (const o of G.allies) {
              o.postSp = 1.5;
              if (o !== S.wren) o.roamT = G.time + rnd(1.5, 3.5);
            }
          },
        },
        {
          at: [8.1, 10.4],
          r: 4.6,
          post: [8.6, 11.3],
          who: S.brann,
          act: 'reach',
          lines: [['Brann', 'Not a sack opened.', 2.2]],
        }, // (draft: the drover says the rest of it, "they never looked at the salt")
        {
          at: [3.0, 27.0],
          r: 6.5,
          post: [2.0, 27.9],
          who: S.hale,
          act: 'kneel',
          lines: [['Hale', 'On foot, all of them. North.', 2.6]],
        },
      ];
      let found = 0,
        telling = 0,
        picking = 0,
        told = Promise.resolve();
      ui.objective('Search the caravan (0/3)');
      // While he looks, so do they (owner, 19 Nov 2026: they trailed him round the wagons like dogs on a leash): each walks from
      // one thing to the next about the bend and stands looking at it, [x, z, what he looks at]. The one a find belongs to goes to it.
      // (Owner, 18 Dec 2026: "a lot of them go to different spots, but then they just stand there.") Each has more places to go, stays
      // at one a few seconds only, counted from when he gets there, and does something at it (the fifth of a spot): down on a knee at
      // the ground, bent to look under a wagon's bed, a hand up into its load, or looking about him, his head going one way and the other.
      const ROUNDS = [
        [
          S.hale,
          [
            [4.0, 6.6, 5.2, 6.1, 'kneel'],
            [3.0, 12.6, 3.4, 15.2, 'scan'],
            [6.4, 20.6, 6.2, 24.0, 'stoop'],
            [1.4, 22.5, -1, 30, 'far'],
          ],
        ],
        [
          S.brann,
          [
            [9.8, 9.4, 6.2, 10.6, 'reach'],
            [14.8, 13.4, 12.4, 16.6, 'stoop'],
            [10.2, 21.0, 7.5, 22.2, 'scan'],
            [9.6, 6.4, 8.1, 10.4, 'kneel'],
          ],
        ],
        [
          S.wren,
          [
            [9.9, 14.6, 7.6, 15.0, 'kneel'],
            [4.8, 19.0, 5.4, 18.2, 'scan'],
            [14.6, 20.8, 12.4, 16.6, 'reach'],
            [12.6, 11.6, 12.4, 16.6, 'far'],
          ],
        ],
        [
          S.corin,
          [
            [4.4, 16.6, 3.4, 15.2, 'stoop'],
            [10.6, 19.6, 6.2, 24.0, 'scan'],
            [7.2, 6.6, 5.2, 6.1, 'kneel'],
            [2.4, 9.6, 6.2, 10.6, 'reach'],
          ],
        ],
      ];
      const NK = JI.neck * 3,
        HP = JN.length * 3,
        add = (o, j, x, k) => {
          o[JI[j] * 3] += x * k;
        };
      const looking = function (c) {
        const k0 = this.actK || 0;
        if (k0 < 0.01) return c;
        const o = this._lk || (this._lk = new Float32Array(c.length)),
          k = k0 * k0 * (3 - 2 * k0),
          t = G.time * 0.8 + this.seed,
          sw = Math.tanh(2 * Math.sin(t));
        o.set(c);
        if (this.act === 'kneel') {
          for (let i = 0; i < o.length; i++) o[i] = lerp(o[i], PZ.kneelBy[i], k);
          o[NK] += 0.22 * k;
          o[NK + 1] += 0.4 * k * sw;
        } else if (this.act === 'stoop') {
          add(o, 'spine', 0.55, k);
          add(o, 'chest', 0.22, k);
          add(o, 'neck', -0.1, k);
          for (const j of ['thL', 'thR']) add(o, j, -0.32, k);
          for (const j of ['knL', 'knR']) add(o, j, 0.6, k);
          o[HP + 1] -= 0.07 * k;
          o[NK + 1] += 0.3 * k * sw;
        } else if (this.act === 'reach') {
          add(o, 'spine', 0.2, k);
          add(o, 'shL', -1.25 + 0.16 * Math.sin(t * 2.3), k);
          add(o, 'elL', -0.45, k);
          add(o, 'neck', 0.12, k);
          o[NK + 1] += 0.2 * k * sw;
        } else if (this.act === 'far') {
          add(o, 'spine', -0.06, k);
          add(o, 'neck', -0.1, k);
          o[NK + 1] += 0.55 * k * Math.sin(t * 0.7);
        } else if (this.act === 'scan') {
          o[JI.spine * 3 + 1] += 0.22 * k * sw;
          o[NK + 1] += 0.6 * k * sw;
        }
        return o;
      };
      const busy = new Set();
      let nextT = 0,
        hold = false;
      for (const [a] of ROUNDS) {
        a.postSp = 1.7;
        a.roamT = G.time + rnd(0, 2.5);
        a.layer = looking;
        a.actK = 0;
        a.act = null;
      } // (hold: the casks' scene, nobody sets off)
      const there = (a) =>
        a.post && Math.hypot(a.pos.x - a.post[0], a.pos.z - a.post[1]) < 1.15 && Math.hypot(a.vel.x, a.vel.z) < 0.4;
      const roam = d.every((dt) => {
        // (None of them walks through the corporal: one who comes up against him stops, and after a couple of seconds goes somewhere else.
        // In the first playtest of this, Wren on her round pushed him three metres off the wagon he had been sent to.)
        for (const [a] of ROUNDS) {
          if (busy.has(a)) continue;
          const dx = P.pos.x - a.pos.x,
            dz = P.pos.z - a.pos.z,
            near = !there(a) && Math.hypot(dx, dz) < 1.7 && dx * Math.sin(a.face) + dz * Math.cos(a.face) > 0;
          a.postSp = near ? 0.01 : 1.7;
          a.waitT = near ? (a.waitT || 0) + dt : 0;
          if (a.waitT > 2) {
            a.waitT = 0;
            a.giveT = 0;
          }
        }
        for (const [a] of ROUNDS) {
          const at = !hold && there(a);
          if (at && a.roamT > 1e8) a.roamT = G.time + rnd(3.2, 5);
          const to = at && a.act && (busy.has(a) || G.time < a.roamT - 0.7) ? 1 : 0;
          a.actK = clamp(a.actK + clamp(to - a.actK, -dt * 1.7, dt * 1.7), 0, 1);
        }
        if (G.time < nextT || hold) return;
        nextT = G.time + 0.3;
        for (const [a, spots] of ROUNDS) {
          if (busy.has(a) || G.time < Math.min(a.roamT, a.giveT || 0)) continue;
          const k = (a.roamK = ((a.roamK == null ? -1 : a.roamK) + 1) % spots.length),
            [x, z, lx, lz, act] = spots[k];
          a.post = [...wa(x, z), Math.atan2(lx - x, lz - z)];
          a.act = act;
          a.roamT = 1e9;
          a.giveT = G.time + 16;
        }
      }); // (roamT is set when he gets there; giveT: a place he cannot get to is given up)
      let seekT = G.time,
        marked = null; // nothing found for 20 s: the nearest thing not yet looked at is marked
      const look = d.every(() => {
        const far = (f) => Math.hypot(P.pos.x - WASH.x - f.at[0], P.pos.z - WASH.z - f.at[1]);
        if (!marked && found < 3 && G.time - seekT > 20) {
          marked = finds.filter((f) => !f.done).sort((a, b) => far(a) - far(b))[0];
          L.marker(...wa(...marked.at));
        }
        for (const f of finds)
          if (!f.done && far(f) < f.r) {
            f.done = true;
            found++;
            seekT = G.time;
            if (marked) {
              marked = null;
              L.marker(null);
            }
            ui.objective(`Search the caravan (${found}/3)`);
            busy.add(f.who);
            f.who.act = f.act;
            f.who.postSp = 3.5;
            f.who.post = [...wa(...f.post), Math.atan2(f.at[0] - f.post[0], f.at[1] - f.post[1])];
            // (Owner, 16 Dec 2026: the kneel at the casks waited in the queue behind what was being said, so it came after he had
            // walked on to the far wagon, and he knelt there, looking back at nothing.) A find with a picture plays it the moment he
            // is there, cutting off any passing line; a line it cut is said again after it (`picking` holds the queue meanwhile).
            const pic = f.pic
              ? (hush(),
                picking++,
                f.pic().finally(() => {
                  picking--;
                }))
              : null;
            if (pic) pic.catch(() => {});
            telling++;
            told = told
              .then(async () => {
                if (pic) await pic;
                for (;;) {
                  await d.until(() => G.time > quiet && !picking);
                  const g = gen;
                  await lines(f.lines);
                  if (g === gen) break;
                }
              })
              .then(
                () => {
                  telling--;
                  busy.delete(f.who);
                  f.who.postSp = 1.7;
                  f.who.roamT = G.time + 2;
                },
                () => {},
              );
          }
      });
      await d.until(() => found === 3 && !telling);
      look();
      busy.add(S.corin);
      S.corin.act = 'stoop';
      S.corin.mood = 0.55;
      S.corin.postSp = 3.5;
      S.corin.post = [...wa(SIT[0] + bx * 1.2 - bz * 1.1, SIT[1] + bz * 1.2 + bx * 1.1), sitF + PI];
      await d.wait(0.8); // the boy, by the second wagon, looking under it
      // (owner, 21 Nov 2026: at the boy's shout the rest dropped what they were doing and fell in behind the corporal.) Hale and Brann
      // come over to the wagon, one after the other; Wren goes on looking about the bend.
      const toWagon = (a, x, z, t) =>
        d.wait(t).then(
          () => {
            busy.add(a);
            a.act = null;
            a.postSp = 2.4;
            a.post = [...wa(x, z), Math.atan2(Bx - x, Bz - z)];
          },
          () => {},
        );
      toWagon(S.hale, 7.9, 16.6, 1.2);
      toWagon(S.brann, 8.6, 12.2, 2.6);
      // under the second wagon: someone
      drover = new Extra(LOOKS.drover, ...wa(Bx + bx * 0.3, Bz + bz * 0.3), sitF);
      drover.unbound = true;
      drover.play(C(0.1, [0, PZ.crawl]), 0.01);
      lieOn(drover);
      say([['Corin', "There's someone under that wagon!", 3.0]]);
      ui.objective('Look under the wagon');
      L.marker(...wa(SIT[0] + bx * 0.6, SIT[1] + bz * 0.6));
      await d.until(() => Math.hypot(P.pos.x - WASH.x - SIT[0], P.pos.z - WASH.z - SIT[1]) < 3.6);
      await settled(d, 1);
      take();
      G.freezeAI = true;
      hush();
      roam();
      for (const [a] of ROUNDS) {
        a.postSp = null;
        a.post = null;
        a.layer = null;
        a.actK = 0;
      }
      cam.shot(wa3(Bx + bx * 2.6 - bz * 0.4, 0.4, Bz + bz * 2.6 + bx * 0.4), wa3(Bx + bx * 0.3, 0.25, Bz + bz * 0.3));
      cam.shot(
        wa3(Bx + bx * 2.4 - bz * 0.4, 0.38, Bz + bz * 2.4 + bx * 0.4),
        wa3(Bx + bx * 0.3, 0.25, Bz + bz * 0.3),
        6,
      ); // low, under the bed
      await d.wait(0.6);
      await passes(d, [['Drover', "Don't— there's nobody left—"]]); // (owner, 16 Dec 2026: the scene ran long. Hale's "Easy, now. We're the Watch." is cut)
      ui.fade(1, 0.5);
      await d.wait(0.6);
    } else {
      // (a retry: 1, the raiders closing; 2, getting their breath after it; 3, the duel; 4, the Veiled coming down across the mouth. Each puts its own people where they are, below; the old man is alive until 4, and the boy is by him)
      ui.fade(1, 0);
      G.resetWorld({
        site: 'wash',
        sky: 'day',
        look: 'corporal',
        player: [...wa(SIT[0] + bx * 1.9, SIT[1] + bz * 1.9), PI],
        corin: null,
      });
      readyLone();
      G.maxAtk = 2;
      preloadMusic('vigil', 'gait');
      stopMusic(0.5);
      S = squad(
        [
          [7.9, 16.6],
          [8.6, 12.2],
          [10.0, 18.6],
          [9.97, 16.4],
        ].map(([x, z]) => [...wa(x, z), PI]),
      );
      take();
      G.freezeAI = true;
      drover = new Extra(LOOKS.drover, ...wa(...SIT), sitF);
    }
    // (everybody who comes at them from here on, in view)
    ready(...['raider', 'runner', 'skirmisher', 'tallyman'].map((k) => lookOf(k)));
    ready(...[0, 1, 2, 3, 4].map((n) => lookOf('veiled', n)));
    // ---- the drover, against the wagon's side: he knows him
    const H = [SIT[0] + bx * 1.9, SIT[1] + bz * 1.9],
      over = () => wa3(H[0] + bx * 0.9 - bz * 1.45, 2.0, H[1] + bz * 0.9 + bx * 1.45),
      p = [-bz, bx],
      tall = innerWidth < innerHeight; // (p: along the wagon's side, toward its front: the side every shot of him is from)
    drover.unbound = true;
    drover.place(...wa(...SIT), sitF);
    lieOn(drover, 0);
    drover.play(C(0.1, [0, SITS]), 0.01);
    P.place(...wa(...H), 0);
    P.face = P.angleTo(drover);
    P.state = 'loco';
    P.stop(0.1);
    for (const [a, x, z] of [
      [S.hale, 7.9, 16.6],
      [S.brann, 8.6, 12.2],
      [S.wren, 10.0, 18.6],
      [S.corin, SIT[0] + bx * 0.35 - p[0] * 1.25, SIT[1] + bz * 0.35 - p[1] * 1.25],
    ]) {
      a.rally();
      a.post = null;
      a.postSp = null;
      a.place(...wa(x, z), 0);
      a.face = a.pface = a.angleTo(drover);
      a.setMode('cine');
      a.stop(0.1);
      a.guard = 0;
      if (lvl < 2 && a !== S.corin) a.rig.wTip.parent.visible = false;
    } /* (swords down by the old man, and the three's put up: owner, 20 Dec 2026, an audit of stances. Hale's, in his fighting crouch behind him, lay across the old man's chest in the close shot of him, and lowered it still did. They are drawn again at the cut where they walk out to the raiders, below, with their guard up.) (The boy's: his sword down from here on, set behind this cut: owner, 19 Dec 2026, it dropped in view as the raiders were heard, and he "jerkily changes body positions") */
    // The boy's sword, down by the old man, hangs point to the ground from his hand: at rest (guard 0) it lay forward across the old
    // man's chest in the close shot of him, and at his beard as the raiders closed (owner, 20 Dec 2026, an audit of stances). It
    // comes up as his guard does, when he turns to the south end ('calls').
    const HANG = 1.3,
      hang = function (c) {
        const o = this._hw || (this._hw = new Float32Array(c.length));
        o.set(c);
        o[JI.haR * 3] += HANG;
        return o;
      };
    if (lvl < 2) S.corin.layer = hang;
    // Where the boy kneels to him after the fight: at his left shoulder, by the wagon, on the far side of him from the shot along the
    // wagon's side, and a little off the javelin's line (it goes by in front of his face). That shot: the old man near, the boy beyond him
    // (in depth: an upright phone has them both). It is the frame the drover's last lines and the javelin are held in.
    const KN = [SIT[0] + bx * 0.2 - p[0] * 0.85, SIT[1] + bz * 0.2 - p[1] * 0.85],
      Co = S.corin;
    Co.mood = 0.55; // (owner, 2 Jan 2027: he was "still smiling when the driver gets speared". His face was cut near a smile, and had only that)
    const witness = () => {
      const gy = L.height(...wa(...SIT)),
        a = wa(SIT[0] + bx * 0.8 + p[0] * 1.9, SIT[1] + bz * 0.8 + p[1] * 1.9),
        t = wa(SIT[0] - p[0] * 0.5 + bx * 0.22, SIT[1] - p[1] * 0.5 + bz * 0.22);
      cam.hold([a[0], gy + 0.98, a[1]], [t[0], gy + 0.86, t[1]], { lens: 0.85 });
    };
    const KNEEL = pose({ spine: [0.16], neck: [0.1], shR: [-0.7, 0, 0.12], elR: [-0.55], haR: [0.2] }, PZ.kneelBy); // on his knees by him, a hand going to his arm to get him up
    const HAND = pose({ shL: [-0.62, 0, -0.78], elL: [-0.6], haL: [0.2] }, SITS); // and the old man's hand on the boy's arm
    const HURT = pose({ neck: [0.5, 0.1, 0.1], spine: [0.24], chest: [0.1] }, SITS); // speared, and not dead yet: bent over it, his head down at the shaft, his hand to the wound (PZ.sit's)
    // ---- the javelin (owner, 16 Dec 2026: it flew into the wagon over his head, "cool but has no meaning really": if they want
    // people, why throw? "Lets say it kills the drover." Director's version. Owner, 17 Dec 2026: it came before the raiders, and nothing
    // followed from it; now it comes after the fight, when it is over and he has been kept alive.) They came for people, and this one
    // was telling who took them. He has just said he knew one of the pale ones when it stops him, in the middle of a word, on a shot
    // that does not cut. Then who threw it, up on the bank, stepping back out of sight.
    const jDir = new T.Vector3(),
      chest = () => {
        drover.animate(0.02, G.time);
        drover.root.updateMatrixWorld(true);
        return drover.rig.J.chest.getWorldPosition(new T.Vector3());
      };
    // where the javelin comes to rest: its head all in him (its tip is 40 cm before its origin)
    const restOf = (c, from) => {
      jDir.copy(c).sub(from).setY(0).normalize().setY(-0.14).normalize();
      return c.clone().addScaledVector(jDir, -0.34);
    };
    const strike = (j, from) => {
      const c = chest();
      j.visible = true;
      j.position.copy(restOf(c, from));
      j.lookAt(c.clone().addScaledVector(jDir, 2));
      j.updateMatrixWorld(true);
      drover.rig.J.chest.attach(j); // in him, to stay
      drover.live = null;
      drover.idle = null;
      drover.watch = null;
      drover.lookP = drover.lookY = 0;
      drover.dead = true;
      return c;
    };
    // Where he threw it from: up on the bend's west bank, on the ground or a level rock, in plain sight of the wagon; as high as there is.
    const lip = (() => {
      const [tx, tz] = SIT,
        ty = L.wash.hl(tx, tz) + 1.2;
      let b = null,
        bs = -1e9;
      for (let x = 0.5; x > -8; x -= 0.4)
        for (let z = 13; z < 21; z += 0.4) {
          if (WAREA.some((c) => Math.hypot(WASH.x + x - c.x, WASH.z + z - c.z) < c.r + 0.4)) continue;
          const y = L.wash.top(x, z);
          if (
            Math.max(
              ...[
                [0.3, 0],
                [-0.3, 0],
                [0, 0.3],
                [0, -0.3],
              ].map(([u, v]) => Math.abs(L.wash.top(x + u, z + v) - y)),
            ) > 0.25 ||
            !sees(tx, ty, tz, x, y + 1.0, z)
          )
            continue;
          const sc = y - Math.abs(z - 16.5) * 0.12 + x * 0.1;
          if (sc > bs) {
            bs = sc;
            b = { at: [x, z], h: y - L.wash.hl(x, z) };
          }
        }
      return b || { at: [-1.5, 16.5], h: 0 };
    })();
    const from = new T.Vector3(...wa3(lip.at[0], lip.h + 1.7, lip.at[1]));
    if (first) {
      const gy = L.height(...wa(...SIT));
      cam.shot(over(), eye(drover, 0.85));
      cam.shot(wa3(H[0] + bx * 0.85 - bz * 1.35, 1.95, H[1] + bz * 0.85 + bx * 1.35), eye(drover, 0.85), 9);
      ui.fade(0, 0.7);
      await d.wait(0.9);
      await passes(d, [['Drover', "...I know you. You're the yard hand."]]);
      // (Owner, 19 Dec 2026: how would a raider know him? "One of them has heard it when the driver says it.") Up on the lip of the bank
      // over the wagon, where the javelin comes from later: the one in red, who leads them, looking down at the two of them. He has
      // heard it; he draws back out of sight. It is he who says it back to the corporal when they have closed.
      {
        G.beat = 'heard';
        const sp = new Extra(TYPES.skirmisher.look, ...wa(...lip.at), 0, { scale: 0.96 });
        sp.unbound = true;
        sp.yoff = lip.h;
        sp.face = sp.angleTo(drover);
        sp.watch = null;
        sp.animate(0.02, G.time);
        const dx = from.x - P.pos.x,
          dz = from.z - P.pos.z,
          l = Math.hypot(dx, dz),
          c = [P.pos.x + (dx / l) * 2.6 - (dz / l) * 0.8, P.pos.z + (dz / l) * 2.6 + (dx / l) * 0.8];
        cam.hold([c[0], L.height(...c) + 1.9, c[1]], [from.x, from.y - 0.55, from.z], { lens: 0.45, hand: 0.003 });
        await d.wait(1.5);
        {
          const b = sp.angleTo(drover) + PI,
            x0 = sp.pos.x,
            z0 = sp.pos.z;
          await d.tween(0.9, (u) => {
            sp.pos.x = x0 + Math.sin(b) * 1.6 * u;
            sp.pos.z = z0 + Math.cos(b) * 1.6 * u;
            sp.yoff = lip.h * (1 - u * 0.2) - u * u * 1.9;
          });
        }
        sp.setVisible(false);
      }
      const up = () => {
        cam.shot(wa3(SIT[0] - bz * 0.6 + bx * 0.25, 0.95, SIT[1] + bx * 0.6 + bz * 0.25), eye(P, 1.55));
        cam.shot(wa3(SIT[0] - bz * 0.62 + bx * 0.3, 0.98, SIT[1] + bx * 0.62 + bz * 0.3), eye(P, 1.6), 6);
      }; // from beside him, up at the corporal
      up();
      await d.wait(0.4);
      await passes(d, [[CPL, 'I was. Who did this?']]);
      await passes(d, [
        [
          'Drover',
          'Raiders. They never looked at the salt. They tied everyone up and walked them off.',
          () => {
            // closer, at his eye level, from the same side
            const at = wa(SIT[0] + bx * 1.25 + p[0] * 0.95, SIT[1] + bz * 1.25 + p[1] * 0.95),
              at2 = wa(SIT[0] + bx * 1.12 + p[0] * 0.88, SIT[1] + bz * 1.12 + p[1] * 0.88);
            cam.shot([at[0], gy + 0.95, at[1]], eye(drover, 0.82), 0, { lens: 0.85 });
            cam.shot([at2[0], gy + 0.94, at2[1]], eye(drover, 0.82), 6);
          },
        ],
      ]);
      // ("Corin. Stay with him." was said here; owner, 19 Dec 2026: it is said when both ends have closed and stopped, below.)
      // A breath on the two of them in the frame the end of it is held in, the boy at his shoulder; and then they come.
      G.beat = 'witness';
      P.place(...wa(H[0] + bx * 0.7, H[1] + bz * 0.7), P.face);
      witness();
      drover.live = { k: 0.8, seed: 2 };
      await d.wait(1.4);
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
      G.beat = 'walk';
      const NORTH = [
          [-0.4, 37.0],
          [-2.4, 37.8],
          [0.8, 38.5],
          [-1.2, 39.5],
          [-3.4, 40.1],
          [-0.2, 41.1],
          [-2.6, 42.1],
          [-4.4, 43.1],
        ],
        SOUTH = [
          [1.4, -12.5],
          [-0.2, -13.2],
          [2.4, -13.8],
          [-1.2, -14.4],
          [1.0, -15.0],
          [2.8, -15.6],
          [-0.4, -16.4],
        ];
      const N2 = [
          [2.2, 28.4],
          [0.4, 29.1],
          [4.6, 29.0],
          [1.0, 30.2],
          [-2.6, 30.2],
          [3.2, 30.8],
          [5.4, 30.2],
          [-2.0, 31.8],
        ],
        N1 = N2.map(([x, z]) => [1.5 + (x - 1.5) * 0.75 - 0.5, z + 3.4]),
        S1 = [
          [4.2, -0.6],
          [2.6, -1.6],
          [6.2, -1.2],
          [0.8, -2.4],
          [4.8, -2.8],
          [7.6, -2.6],
          [3.0, -3.8],
        ]; // (where each stops: the north twice, N1 and then N2; the first of each list is the man in front. Owner, 19 Dec 2026: the last of the north end walked in place against a rock: his N2 was [-1.2, 31.6], inside it)
      const MARK = { p: [4.0, 20.5], hale: [6.4, 20.0], wren: [1.8, 21.5], brann: [4.3, 6.4] },
        es = (u) => u * u * (3 - 2 * u);
      const NAT = N2[0],
        SAT = S1[0],
        fN = Math.atan2(NAT[0] - MARK.p[0], NAT[1] - MARK.p[1]),
        cAt = [SIT[0] + bx * 0.35 - p[0] * 1.25, SIT[1] + bz * 0.35 - p[1] * 1.25];
      const w1 = [],
        gang = (list, to, south) =>
          list.map(([x, z], i) => {
            const e = G.spawn(
              (south ? i === 0 || i === 3 : i === 4 || i === 6) ? 'tallyman' : i % 3 === 2 ? 'runner' : 'raider',
              ...wa(x, z),
              i ? undefined : south ? { scale: 1.08 } : { look: TYPES.skirmisher.look, scale: 0.96 },
            );
            e.guard = 0;
            e.gait = 1;
            e.to = [...to[i]];
            e.face = Math.atan2(to[i][0] - x, to[i][1] - z);
            e.pace = i ? rnd(0.95, 1.1) : 1;
            e.inAt = 1e9;
            e.trotT = 0;
            e.hailK = 0;
            e.fixK = 0;
            e.aimK = 0;
            if (south && !i) fist(e);
            w1.push(e); // (four of them are tallymen, two at each end: the south's front man has his cord in his fist; nobody else has rope. Owner, 19 Dec 2026: two were too few, and the fight "went by really easy")
            // he looks about him as he comes, one side and then the other, each in his own time; and the hand that goes up to stop them (the sword arm: `hailK`)
            const w = rnd(0.45, 0.8),
              ph = rnd(0, 6.28),
              s = JI.shR * 3,
              l = JI.elR * 3;
            e.layer = function (c) {
              const o = this._cl || (this._cl = new Float32Array(c.length)),
                k = this.hailK,
                a = this.aimK;
              o.set(c);
              o[JI.neck * 3 + 1] += 0.5 * (1 - k) * (1 - this.fixK) * Math.tanh(2 * Math.sin(G.time * w + ph));
              if (k) {
                o[s] = lerp(o[s], -2.7, k);
                o[s + 2] = lerp(o[s + 2], -0.25, k);
                o[l] = lerp(o[l], -0.25, k);
              }
              if (a) {
                o[s] = lerp(o[s], -1.42, a);
                o[s + 1] = lerp(o[s + 1], 0, a);
                o[s + 2] = lerp(o[s + 2], 0.05, a);
                o[l] = lerp(o[l], -0.08, a);
                o[JI.haR * 3] = lerp(o[JI.haR * 3], 1.5, a);
              }
              return o;
            }; // (fixK: his eyes on one man, the looking about stopped; aimK: the sword arm out straight at him)
            return e;
          });
      const north = gang(NORTH, N1),
        south = gang(SOUTH, S1, true),
        going = new Set();
      // each walks to his own place in the line his end stops in, and stands there
      const tread = (e, sp, dt) => {
        strides(e, WASH.x + e.to[0], WASH.z + e.to[1], sp * e.pace, dt);
        e.vel.multiplyScalar(0.875 * Math.exp(8 * dt)); // (held, he is braked every frame, more in a long one: the same ground a second at any rate of frames)
      };
      // An end sets out behind its first man, each a little after the one before: at a trot for `trot` seconds, and then at a walk.
      const off = (e) => Math.hypot(e.to[0] - (e.pos.x - WASH.x), e.to[1] - (e.pos.z - WASH.z)),
        setOut = (list, trot) =>
          list.forEach((e, i) => {
            e.inAt = G.time + (i ? 0.25 + i * 0.22 + rnd(0, 0.2) : 0);
            e.trotT = trot;
            going.add(e);
          });
      const hail = (e, hold) =>
        d
          .tween(0.35, (u) => {
            e.hailK = es(u);
          })
          .then(() => d.wait(hold))
          .then(() =>
            d.tween(0.45, (u) => {
              e.hailK = 1 - es(u);
            }),
          )
          .catch(() => {});
      const walk = d.every((dt) => {
        for (const e of going) {
          const t = G.time - e.inAt;
          if (t < 0) {
            e.vel.set(0, 0, 0);
            continue;
          }
          tread(e, t < e.trotT ? 2.5 : lerp(2.5, 1.15, clamp((t - e.trotT) / 0.8, 0, 1)), dt);
          e.gait = lerp(2.1, 1, clamp((Math.hypot(e.vel.x, e.vel.z) - 1.2) / 1.0, 0, 1));
          if (e.hails && off(e) < 0.7) {
            hail(e, e.hails);
            e.hails = 0;
          }
        }
      });
      if (!first) {
        P.place(...wa(H[0] + bx * 0.7, H[1] + bz * 0.7), 0);
        P.face = P.pface = P.angleTo(drover);
        P.state = 'loco';
        P.stop(0.05);
      }
      P.lookY = 0;
      drover.lookY = 0;
      for (const [a, x, z] of [
        [S.hale, 7.9, 16.6],
        [S.brann, 8.6, 12.2],
        [S.wren, 10.0, 18.6],
        [Co, ...cAt],
      ]) {
        a.post = null;
        a.vel.set(0, 0, 0);
        if (first) continue;
        /* (owner, 19 Dec 2026, sixth batch: "a slight jerk of his body before he smoothly turns to look". On a first play they are already here, in the frame this opens on, and putting them here again snapped the boy's arms in view: it is done behind the fade, above) */ a.place(
          ...wa(x, z),
          0,
        );
        a.face = a.pface = a.angleTo(drover);
        a.setMode('cine');
        a.stop(0.05);
      }
      Co.guard = 0; // (his sword down by the old man: up, it was at his face)
      // 1. the frame the scene before ends in: the old man's head comes round to the north, and the boy looks where he looks
      const heed = (to, dur) => {
        const y0 = drover.lookY,
          y1 = to
            ? clamp(
                wrap(Math.atan2(WASH.x + to[0] - drover.pos.x, WASH.z + to[1] - drover.pos.z) - drover.face),
                -0.9,
                0.9,
              )
            : 0;
        return d.tween(dur, (u) => {
          drover.lookY = lerp(y0, y1, es(u));
        });
      };
      let hy = 0;
      Co.layer = function (c) {
        const o = this._hw || (this._hw = new Float32Array(c.length));
        o.set(c);
        o[JI.neck * 3 + 1] += hy;
        o[JI.haR * 3] += HANG;
        return o;
      };
      witness();
      drover.live = { k: 0.8, seed: 2 };
      if (!first) ui.fade(0, 0.7);
      stopMusic(11);
      SFX.amb('wind', 0.32, 6);
      await d.wait(first ? 0.4 : 1.1); // (owner, 19 Dec 2026: the music went "right away", and it jarred. It goes down under the two shots of them coming in, eleven seconds, and the wind comes up as slowly)
      await heed(NORTH[0], 0.6);
      {
        const y1 = clamp(
          wrap(Math.atan2(WASH.x + NORTH[0][0] - Co.pos.x, WASH.z + NORTH[0][1] - Co.pos.z) - Co.face),
          -1.1,
          1.1,
        );
        await d.tween(0.5, (u) => {
          hy = y1 * es(u);
        });
      }
      await d.wait(0.7);
      // 2. north, from behind the line on a long lens: the three walk out to their marks across the bed, and beyond them the eight come down it
      Co.layer = hang;
      north[0].hails = 1.3;
      setOut(north, 1.2);
      const form = (a, from, to, f) => {
        a.place(...wa(...from), f);
        a.stop(0.05);
        a.guard = 1;
        a.rig.wTip.parent.visible = true;
        return strideTo(d, a, ...wa(...to), 2.0, 5)
          .then(() => turnTo(d, a, f, 0.3))
          .catch(() => {});
      };
      P.place(...wa(4.6, 16.6), fN);
      P.stop(0.05);
      stroll(d, ...wa(...MARK.p), 1.7, 6)
        .then(() => turnTo(d, P, fN, 0.3))
        .catch(() => {});
      form(S.hale, [6.6, 17.2], MARK.hale, fN);
      form(S.wren, [2.6, 17.6], MARK.wren, fN);
      form(S.brann, [4.9, 8.4], MARK.brann, 0.5);
      cam.hold(wa3(3.6, 2.3, 11.5), wa3(2.4, 1.2, 30), { lens: tall ? 0.55 : 0.45, hand: 0.003 });
      await d.wait(3.6); // (owner, 19 Dec 2026, sixth batch: the walk-up "takes a little too long": 4.5 s here, and the two waits under the rising shot were 1.6 and 3.0) (longer on a wide screen: the eight were a thin strip beyond them)
      // 3. south: Brann, who was looking after them, turns; down the bed beyond him the seven come up it, the first two with nooses (draft)
      G.beat = 'south';
      south[0].hails = 2.6;
      setOut(south, 3.2);
      cam.hold(wa3(tall ? 3.9 : 3.4, 1.65, 11.6), wa3(tall ? 3.4 : 3.9, 1.0, -3), {
        lens: tall ? 0.6 : 0.45,
        hand: 0.003,
      });
      await d.wait(0.5); // (upright, Brann was half out of the frame's edge: the line is brought over toward him)
      S.brann.stepRound = true;
      turnTo(d, S.brann, Math.atan2(SAT[0] - MARK.brann[0], SAT[1] - MARK.brann[1]), 0.75).then(
        () => {
          S.brann.stepRound = false;
        },
        () => {},
      );
      await d.wait(0.4);
      ui.say('Brann', 'Behind us too, Corporal.', 2.0);
      await d.wait(2.1);
      // 4. the old man, from where he sits, looking the other way now; and the boy turns to the south end and his buckler comes up
      // (the close shot of the noose that stood here, and the old man's "Rope. ...That's how they took my drivers.", are gone: the
      // front man says what the rope is for now, and the noose is cut to on his word)
      G.beat = 'calls';
      witness();
      heed(SAT, 0.5).catch(() => {});
      await d.wait(0.8);
      {
        const f0 = Co.face,
          df = wrap(Math.atan2(WASH.x + SAT[0] - Co.pos.x, WASH.z + SAT[1] - Co.pos.z) - f0),
          y1 = clamp(df, -1, 1);
        let hy = 0; // (owner, 19 Dec 2026: he snapped round into his guard in half a second. His head goes first; then he steps round after it, and the sword and the buckler come up as he turns)
        Co.layer = function (c) {
          const o = this._hw || (this._hw = new Float32Array(c.length));
          o.set(c);
          o[JI.neck * 3 + 1] += hy;
          o[JI.chest * 3 + 1] += hy * 0.25;
          o[JI.haR * 3] += HANG * (1 - this.guard);
          return o;
        };
        await d.tween(0.45, (u) => {
          hy = y1 * es(u);
        });
        await d.wait(0.3);
        Co.stepRound = true;
        Co.blockRate = 3.5;
        await d.tween(1.1, (u) => {
          const k = es(u);
          Co.face = wrap(f0 + df * k);
          hy = y1 * (1 - k);
          Co.guard = es(clamp((u - 0.25) / 0.75, 0, 1));
          if (u > 0.5) Co.cineBlock = true;
        });
        Co.stepRound = false;
        Co.layer = null;
        Co.guard = 1;
        await d.wait(0.9);
        Co.blockRate = 0;
      }
      // 6. what the boy is looking at, from behind it: low at the backs of the south end, still walking in, and the camera goes up over
      // their heads as they spread across the bed and stop on the first one's raised blade: Brann alone in front of them, the wagons,
      // the line, and beyond it the north end coming in its last few metres. Held at the top until the blades come up. (The picture
      // from high over the bend showed ants; and cut to cold and held 3.4 s, this one came "out of no where".)
      G.beat = 'closed';
      heed(null, 0.5).catch(() => {});
      cam.hold(wa3(tall ? 2.6 : 2.2, 1.5, -9.8), wa3(4.3, 1.1, 10), { lens: tall ? 0.75 : 0.6, hand: 0.003 });
      cam.shot(wa3(tall ? 1.8 : 0.8, 6.6, -12.0), wa3(4.3, 0.9, 9), 4.0, { lens: tall ? 0.9 : 0.75 }); // (higher than first built: at 4.8 m Brann was lost between their shoulders)
      await d.wait(1.2);
      north.forEach((e, i) => {
        e.to = [...N2[i]];
        e.inAt = G.time + i * 0.18 + rnd(0, 0.2);
        e.trotT = 0;
      });
      await d.wait(2.4);
      {
        const t = G.time + 2.5;
        await d.until(() => G.time > t || south.every((e) => off(e) < 0.6));
      }
      await d.wait(0.7);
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
      G.beat = 'stay';
      {
        const fx = Math.sin(P.face),
          fz = Math.cos(P.face),
          py = L.height(P.pos.x, P.pos.z),
          y1 = clamp(wrap(P.angleTo(Co) - P.face), -1.1, 1.1) * 0.85,
          sd = y1 > 0 ? 1 : -1;
        cam.hold(
          [P.pos.x + fx * 1.9 + fz * 0.9 * sd, py + 1.55, P.pos.z + fz * 1.9 - fx * 0.9 * sd],
          [P.pos.x, py + 1.5, P.pos.z],
          { lens: tall ? 0.8 : 0.6, hand: 0.003 },
        );
        await d.wait(0.5);
        P.lookY = y1;
        await d.wait(0.4);
        ui.say(CPL, 'Corin. Stay with him.', 2.2);
        await d.wait(1.3);
        witness();
        let hy = 0;
        const y2 = clamp(wrap(Co.angleTo(P) - Co.face), -1.1, 1.1);
        Co.layer = function (c) {
          const o = this._hw || (this._hw = new Float32Array(c.length));
          o.set(c);
          o[JI.neck * 3 + 1] += hy;
          return o;
        };
        await d.tween(0.4, (u) => {
          hy = y2 * es(u);
        });
        await d.wait(0.9);
        await d.tween(0.4, (u) => {
          hy = y2 * (1 - es(u));
        });
        Co.layer = null;
        P.lookY = 0;
        ui.hideDialogue();
      }
      G.beat = 'terms';
      const lead = north[0],
        knows = north[1],
        eyes = (e, dur) =>
          d
            .tween(dur, (u) => {
              e.fixK = es(u);
            })
            .catch(() => {});
      lead.voice = 'Raider';
      knows.voice = 'Second raider';
      for (const e of [lead, knows]) {
        turnTo(d, e, e.angleTo(P), 0.4).catch(() => {});
        eyes(e, 0.4);
      }
      const fx = Math.sin(P.face),
        fz = Math.cos(P.face),
        py = L.height(P.pos.x, P.pos.z),
        ly = L.height(lead.pos.x, lead.pos.z);
      const ob = tall ? 2.1 : 1.5,
        overP = () =>
          cam.hold(
            [P.pos.x - fx * ob - fz * 0.55, py + 1.72, P.pos.z - fz * ob + fx * 0.55],
            [lead.pos.x - fz * 0.6, ly + 1.3, lead.pos.z + fx * 0.6],
            { lens: tall ? 0.52 : 0.45, hand: 0.003 },
          ); // (behind his right shoulder, the side away from the third wagon: his helm and shoulder near, the front man small beyond him)
      overP();
      await d.wait(0.9);
      ui.say('Raider', 'Blades in the sand. You walk with us, and you live.', 3.0);
      await d.wait(4.2);
      // the two of them, from the line's side: the second one's blade comes out at him
      G.beat = 'knows';
      {
        const w = 0.5,
          mx = lerp(lead.pos.x, knows.pos.x, w),
          mz = lerp(lead.pos.z, knows.pos.z, w);
        cam.hold([P.pos.x + fx * 2.6 - fz * 0.9, py + 1.5, P.pos.z + fz * 2.6 + fx * 0.9], [mx, ly + 1.25, mz], {
          lens: tall ? 0.68 : 0.38,
          hand: 0.003,
        });
      } // (upright, wider: both of them speak in it now)
      await d.wait(0.5);
      ui.say('Raider', 'Yard hand, the old man called you. ...There was a yard hand at the waystation.', 4.0);
      await d.wait(4.4);
      d.tween(0.4, (u) => {
        knows.aimK = es(u);
      }).catch(() => {});
      await d.wait(0.3);
      ui.say('Second raider', "That's him. He fought back. Killed a dozen of ours.", 3.2);
      await d.wait(3.6);
      {
        const y0 = clamp(wrap(lead.angleTo(knows) - lead.face), -0.9, 0.9);
        let y = 0;
        const base = lead.layer;
        lead.layer = function (c) {
          const o = base.call(this, c);
          o[JI.neck * 3 + 1] += y;
          return o;
        }; // (the front man looks at him, and back)
        await d.tween(0.35, (u) => {
          y = y0 * es(u);
        });
        await d.wait(0.5);
        await d.tween(0.35, (u) => {
          y = y0 * (1 - es(u));
        });
        lead.layer = base;
      }
      ui.say('Raider', 'Then that one dies here. The rest walk. On the rope.', 3.2);
      await d.wait(3.5);
      // (Owner, 19 Dec 2026, third batch: "I don't know if I like the exchange of you'll need more rope and just the boy then. Maybe they
      // should just try to kidnap as many as possible, except for the yard hand." Hale's "You'll want more rope than that." and the
      // front man's "...The boy, then. Alive." are gone. The answer is the picture alone; the order is for all of them, and the rope
      // comes up on it: the first loop to go round, with the sound the player will learn to listen for.)
      // the answer, from in front of the line: Hale and Wren step up level with him, and nobody says anything
      G.beat = 'answer';
      d.tween(0.4, (u) => {
        knows.aimK = 1 - es(u);
      }).catch(() => {});
      {
        const k = tall ? 6.4 : 4.4;
        cam.hold(
          [P.pos.x + fx * k - fz * 0.5, py + 1.4, P.pos.z + fz * k + fx * 0.5],
          [P.pos.x + fz * 0.2, py + 1.3, P.pos.z - fx * 0.2],
          { lens: tall ? 0.95 : 0.74, hand: 0.003 },
        );
        cam.shot(
          [P.pos.x + fx * (k - 0.5) - fz * 0.5, py + 1.4, P.pos.z + fz * (k - 0.5) + fx * 0.5],
          [P.pos.x + fz * 0.2, py + 1.35, P.pos.z - fx * 0.2],
          5,
        );
      }
      await d.wait(0.6);
      let fights = false; // (play has begun: what is still running of this scene keeps off them)
      const up = (a, s, t) =>
        d
          .wait(t)
          .then(() => strideTo(d, a, P.pos.x + fz * s + fx * 0.15, P.pos.z - fx * s + fz * 0.15, 1.9, 3))
          .then(() => {
            if (fights) return;
            a.cineBlock = true;
            a.stepRound = true;
            return turnTo(d, a, P.face, 0.55);
          })
          .then(
            () => {
              a.stepRound = false;
            },
            () => {},
          ); // (turned to face them when he is there: owner, 19 Dec 2026, Wren stood in her guard facing the way she had walked)
      up(S.hale, tall ? 1.15 : 1.5, 0);
      up(S.wren, tall ? -1.15 : -1.5, 0.2);
      await d.wait(3.3); // (closer in on an upright phone: at 1.5 m the frame's edges cut them)
      // and the order: all of them, on the rope; and him dead
      G.beat = 'order';
      overP();
      await d.wait(0.5);
      ui.say('Raider', 'Rope them. ...Kill the yard hand.', 2.6);
      hail(lead, 0.7);
      await d.wait(2.0); // (a draft)
      // on the word: the first one at the south end, close: the loop comes up off his fist and goes round over his head
      G.beat = 'rope';
      {
        const e = south[0],
          f = e.face,
          dx = Math.sin(f),
          dz = Math.cos(f),
          lx = Math.cos(f),
          lz = -Math.sin(f);
        // (farther off on an upright phone: the loop goes round a metre and more to either side of him)
        const far = tall ? 5 : 4.1,
          c = [e.pos.x + dx * far + lx * 1.3, e.pos.z + dz * far + lz * 1.3],
          gy = L.height(e.pos.x, e.pos.z);
        cam.hold([c[0], L.height(...c) + 0.8, c[1]], [e.pos.x + lx * 0.1, gy + 1.78, e.pos.z + lz * 0.1], {
          lens: tall ? 1.05 : 0.72,
          hand: 0.003,
        });
        // (at the cut he has it ready: the loop hanging from his right hand, the coil in his left)
        if (e.loop) {
          e.loop.removeFromParent();
          e.loop = null;
        }
        e.keepWhirl = e.whirl.visible = e.hank.held = true;
        e.whirl.begin(1.7);
        await d.wait(0.5);
        e.play(C(0.4, [0.4, PZ.swings]), 0.3);
        const sw = d.every((dt) => {
          if (e.whirl.spin(dt)) SFX.swing(0.42);
        });
        await d.wait(1.7);
        sw();
        e.keepWhirl = e.whirl.visible = e.hank.held = false;
        e.clip = e.ropeT = null; // (all of it at the cut: his arms came down out of the swing in the first frames of the next shot)
        e.blend = 1;
      }
      cam.hold(wa3(tall ? 1.8 : 0.8, 6.6, -12.0), wa3(4.3, 0.9, 9), { lens: tall ? 0.9 : 0.75 }); // back over the south end's heads, for the blades
      // The one in red gives the order and does not stay for it: he goes back up the wash through his own, and is gone. He is the one
      // on the bank with the javelin after, and at the mouth of the narrows. (Owner, 19 Dec 2026: "maybe a group leader for each raid
      // group. One of them could be the javelin thrower who comes later?") Nothing done to him here puts him down (`spare`).
      w1.splice(w1.indexOf(lead), 1);
      lead.hold = true;
      lead.spare = true;
      lead.to = [lead.pos.x - WASH.x - 1.0, 39.5];
      lead.pace = 1;
      const tL = G.time,
        goes = d.every((dt) => {
          if (lead.gone) return;
          tread(lead, 3.4, dt);
          lead.gait = 1;
          if (lead.pos.z - WASH.z > 37 || G.time - tL > 8) {
            lead.vel.set(0, 0, 0);
            lead.setVisible(false);
            lead.gone = true;
          }
        });
      walk();
      going.clear();
      // And the rest make ready, each in his own time: his head comes round to the man he will go for, he steps round after it, and his
      // blade and his arm come up as he turns. (Owner, 2 Jan 2027: "some jerky movements when they ready their positions to fight":
      // each of them was in his guard from one frame to the next.)
      north.forEach((e, i) => {
        if (i % 4 === 1) e.mark = S.hale;
        else if (i % 4 === 3) e.mark = S.wren;
      }); // (the rest are the corporal's, or whoever they pick: Enemy.share)
      south.forEach((e, i) => {
        e.mark = i < 2 ? Co : i < 4 ? S.brann : null;
      }); // (the two with the nooses are the boy's, two are Brann's, and three come on past him)
      for (const e of w1) {
        const late = rnd(0, 0.6),
          sec = rnd(0.55, 0.75),
          fix = e.fixK;
        d.wait(late)
          .then(() => {
            if (fights) return;
            const f0 = e.face,
              turn = wrap(e.angleTo(e.mark || (south.includes(e) ? S.brann : P)) - f0);
            e.vel.set(0, 0, 0);
            e.stepRound = true;
            raise(d, e, 1, sec).catch(() => {});
            return d.tween(sec, (u) => {
              if (fights) return;
              e.fixK = lerp(fix, 1, es(Math.min(1, u * 1.6)));
              e.face = wrap(f0 + turn * es(u));
              if (u === 1) e.stepRound = false;
            });
          })
          .catch(() => {});
      }
      await d.wait(1.5);
      fights = true;
      ui.hideDialogue();
      for (const e of [lead, ...w1]) {
        e.layer = null;
        e.hailK = 0;
        e.hails = 0;
        e.fixK = 0;
        e.aimK = 0;
        if (e.loop) {
          e.loop.removeFromParent();
          e.loop = null;
        }
      }
      for (const e of w1) {
        e.stepRound = false;
        e.raising = null;
        e.guard = 1;
      }
      for (const e of north) {
        if (e === lead) continue;
        e.gait = 1;
        e.cd = rnd(0.8, 2.5);
      }
      for (const e of south) {
        e.hold = true;
        e.gait = 2.1;
        e.vel.set(0, 0, 0);
      }
      for (const a of [S.hale, S.wren, S.brann, Co]) {
        a.vel.set(0, 0, 0);
        a.cineBlock = false;
        a.stepRound = false;
        a.setMode('battle');
      }
      Co.post = [...wa(...cAt), sitF];
      Co.postR = 4.5;
      S.brann.post = [...wa(...MARK.brann), PI];
      S.brann.standBy = true; // (the boy over the old man, as he was told; Brann holds the south end, and picks no fight until it comes)
      // (What a tallyman carried lies by him when he is down: Enemy.die. The pale coils that every raider dropped are gone.)
      SFX.amb('wind', 0.26, 3);
      L.wash.still(false);
      playMusic('gait', { cross: 1, fade: 0.8, over: true });
      standing();
      G.snareMax = 3;
      give();
      G.beat = 'bend';
      G.maxAtk = 2;
      ui.objective('Hold the bend'); // (standing: from now on one of the Veiled is up on the high rocks over the narrows, far down the wash, and nothing points at him) // (the music comes in with the first of them, and not before)
      // The south end: it stands a while, comes on at a walk, and is let go when it is close to anyone (or struck, or after nine seconds).
      const tG = G.time;
      let out = 0;
      const loose = () => {
        if (out) return;
        out = 1;
        come();
        for (const e of south) {
          e.hold = false;
          e.stepRound = false;
          e.gait = 1;
          e.cd = rnd(0.5, 1.8);
        }
        S.brann.standBy = false;
      };
      const come = d.every((dt) => {
        const t = G.time - tG;
        if (t > 9 || south.some((e) => !e.dead && (e.hp < e.maxHp || e.dist(P) < 6 || e.dist(S.brann) < 4.5))) {
          loose();
          return;
        }
        if (t > 3.5)
          for (const e of south) {
            if (!e.dead) tread(e, 1.5, dt);
          }
      });
      for (const e of south) e.to[1] += 6;
      // The boy has a floor under his health here: he has to be on his feet after. (Owner, 18 Dec 2026: "Corin yells corporal in the
      // middle of the fight but I don't know why". His shout when the two with nooses got to him, and the objective that sent the
      // corporal back to him, are gone: the order says who they are for, and they can be seen going to him.)
      const FLOOR = 45,
        boy = d.every(() => {
          if (Co.hp < FLOOR) Co.hp = FLOOR;
        });
      const left = () => w1.filter((e) => !e.dead).length,
        t0 = G.time;
      // (Owner, 19 Dec 2026, third batch: "the first fight goes by really quick. Maybe we need more ropers, and they don't have to break
      // and run necessarily." They do not break at three left now. When five are left a second lot comes up out of the narrows at a
      // run, three of the five with rope; and it is only the last two of all of them who run.)
      await d.until(() => left() <= 5 || G.time - t0 > 150);
      loose();
      if (G.time - t0 <= 150) {
        for (const [k, x, z] of [
          ['tallyman', 1.4, -12.5],
          ['raider', -0.2, -13.2],
          ['tallyman', 2.4, -13.8],
          ['runner', -1.2, -14.4],
          ['tallyman', 1.0, -15.0],
        ]) {
          const e = G.spawn(k, ...wa(x, z));
          e.cd = rnd(1.5, 3.2);
          w1.push(e);
        }
        await d.until(() => left() <= 2 || G.time - t0 > 260);
      }
      boy();
      Co.postR = null;
      Co.hp = Math.max(Co.hp, Co.maxHp * 0.6);
      for (const e of w1) e.flee();
      await d.until(() => !G.enemies.some((e) => !e.dead && e !== lead && e !== one) && G.time > quiet);
      goes();
      if (!lead.gone) {
        lead.setVisible(false);
        lead.gone = true;
      }
      rallyAll();
      ui.objective('');
      await d.wait(0.8);
      await settled(d, 1);
      take();
      G.freezeAI = true;
      ui.fade(1, 0.35);
      await d.wait(0.45);
      hush(); // (the music goes out under the next shot, slowly)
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
    const sm = (u) => u * u * (3 - 2 * u),
      three = () => [S.hale, S.brann, S.wren],
      LN = [
        [-36, 0],
        [-24, -3],
        [-12, -1],
        [-2, 4],
        [8, 8],
        [19, 7],
        [29, 2],
        [38, -3],
      ];
    // the middle of the bed at z, and which way it runs north there (local; world/wash.js LINE)
    const bedX = (z) => {
      for (let i = 1; i < LN.length; i++)
        if (z <= LN[i][0] || i === LN.length - 1)
          return lerp(LN[i - 1][1], LN[i][1], clamp((z - LN[i - 1][0]) / (LN[i][0] - LN[i - 1][0]), 0, 1));
      return 0;
    };
    const bedT = (z) => {
      const x = bedX(z + 0.5) - bedX(z - 0.5),
        l = Math.hypot(x, 1);
      return [x / l, 1 / l];
    };
    const freeAt = (x, z, m = 0.7) =>
      WAREA.some((c) => Math.hypot(x - c.x, z - c.z) < c.r - m) &&
      !OBSTACLES.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.55); // (world: on the sand, and off the rocks)
    // Places in a line across the bed (world): through (cx, cz), square to the way `t`; `offs` are tried in turn, and the first `n`
    // that are clear ground with nobody on them are taken.
    const across = (cx, cz, t, offs, who = [P, one], n = 3) => {
      const out = [];
      for (const o of offs) {
        if (out.length >= n) break;
        const x = cx + t[1] * o,
          z = cz - t[0] * o;
        if (freeAt(x, z) && who.every((f) => !f || Math.hypot(f.pos.x - x, f.pos.z - z) > 1.3)) out.push([x, z]);
      }
      while (out.length < n) out.push([cx + t[1] * (out.length - 1) * 1.7, cz - t[0] * (out.length - 1) * 1.7]);
      return out;
    };
    // A soldier's head goes after someone (and his chest a little), eased; `pant`: and he is out of breath. Cleared with layer = null.
    const eyesOn = (a, who, pant) => {
      let y = 0;
      a.layer = function (c) {
        const src = pant ? panting.call(this, c) : c,
          o = this._ey || (this._ey = new Float32Array(c.length));
        o.set(src);
        const f = who();
        if (f)
          y +=
            (clamp(wrap(Math.atan2(f.pos.x - this.pos.x, f.pos.z - this.pos.z) - this.face), -1.15, 1.15) - y) * 0.07;
        o[JI.neck * 3 + 1] += y * 0.75;
        o[JI.chest * 3 + 1] += y * 0.2;
        return o;
      };
    };
    const pbase = Object.getPrototypeOf(P).layer,
      winded = (hang = 0) => {
        P.layer = (c) => {
          const o = panting.call(P, pbase.call(P, c));
          o[JI.haR * 3] += hang;
          return o;
        };
      }; // (the corporal out of breath, his sword hanging point-down from his hand with HANG; `delete P.layer` when he has it back)
    // The boy's buckler, off his arm as he is pulled away, lying where he knelt (it is what the corporal stops at, at the end).
    const BK = (() => {
      const mx = (FROM[0][0] + FROM[1][0]) / 2 - KN[0],
        mz = (FROM[0][1] + FROM[1][1]) / 2 - KN[1],
        l = Math.hypot(mx, mz);
      return [KN[0] + (mx / l) * 1.15, KN[1] + (mz / l) * 1.15];
    })();
    let bkl = null;
    const dropBuckler = () => {
      if (bkl) return;
      bkl = G.prop(buckler());
      const [x, z] = wa(...BK),
        y = L.height(x, z);
      bkl.position.set(x, y + 0.04, z);
      bkl.lookAt(x + 0.25, y + 1, z - 0.15);
    };
    // A tallyman's count across it, black on the pale wood of it (`knotted`, snare.js).
    let knot = null;
    const dropCord = () => {
      if (knot) return;
      const [x, z] = wa(...BK),
        y = L.height(x, z),
        a = Math.atan2(DRAG[1][0] - BK[0], DRAG[1][1] - BK[1]), // (the way the drag goes; the cord lies across that)
        at = (r, f) => {
          const px = x - Math.cos(a) * r + Math.sin(a) * f,
            pz = z + Math.sin(a) * r + Math.cos(a) * f;
          return [px, knot.floor(px, pz) + 0.007, pz];
        };
      knot = G.prop(knotted());
      knot.floor = (px, pz) => L.height(px, pz) + (Math.hypot(px - x, pz - z) < 0.2 ? y + 0.1 - L.height(px, pz) : 0);
      knot.lay([
        at(-0.36, 0.1),
        at(-0.22, 0),
        at(-0.1, -0.03),
        at(0.02, 0),
        at(0.14, 0.03),
        at(0.26, -0.04),
        at(0.34, 0.06),
      ]);
    };
    const Q0 = [7.6, 18.4],
      Q1 = [9.0, 13.4],
      AN = wa(H[0] + bx * 0.7, H[1] + bz * 0.7); // (Q0: where the corporal gets his breath, beyond the two by the wagon; Q1: where he stops when the boy gets up to follow; AN: where he stood by the old man, which the shot of the bank is taken from)
    const MK = [bedX(-14.0), -14.0],
      RUN = 3.6; // (MK: his mark in the narrows as the boy is taken; RUN: how far he gets after him before the ground shakes)
    // where the three stand behind him on that mark (world)
    const behind = () => {
      const t = bedT(MK[1]);
      return across(...wa(MK[0] - t[0] * 2.7, MK[1] - t[1] * 2.7), t, [-2.2, 0.7, 2.6, -3.6, -0.8, 3.8], [one]);
    };

    if (lvl < 3) {
      // ---- 'spent': it is over, and nobody says so. Low in the bed south of the old man's wagon, held: Brann near, bent over with
      // his hands on his knees; Hale back against a wheel; Wren; the corporal furthest off; all of them heaving. The boy is down
      // by the old man already, out of this frame (he walked over to him here until 19 Dec 2026). The music goes out under it, slowly, and there is the wind. (A retry starts here.)
      G.beat = 'spent';
      G.seenCaravan = 2;
      standing();
      one.guard = 0;
      for (const e of G.enemies)
        if (e.dead && Math.hypot(e.pos.x - WASH.x - SIT[0], e.pos.z - WASH.z - SIT[1]) < 7) e.setVisible(false); // (none lying where they stand)
      const HA = [SIT[0] - bx * 0.2 + p[0] * 2.25, SIT[1] - bz * 0.2 + p[1] * 2.25];
      Co.rally();
      Co.post = null;
      Co.postR = null;
      Co.setMode('cine');
      Co.vel.set(0, 0, 0);
      Co.guard = 0;
      Co.cineBlock = false;
      Co.layer = null;
      Co.rig.wTip.parent.visible = false; // (his sword put up: he has the old man to lift)
      Co.place(...wa(...KN), 0);
      Co.face = Co.pface = Co.angleTo(drover);
      Co.play(C(0.1, [0, PZ.kneelBy]), 0.01); // (owner, 19 Dec 2026, seventh batch: his walk over to the old man was long, and he slid: "just move to him being by the driver". He is down by him from the first frame)
      P.place(...wa(...Q0), PI - 0.3);
      P.state = 'loco';
      P.stop(0.05);
      P.lock = null;
      P.walk = null;
      P.lookY = 0;
      P.lookP = 0.3;
      winded();
      for (const [a, x, z, f] of [
        [S.hale, ...HA, sitF],
        [S.brann, 10.6, 11.2, 2.3],
        [S.wren, 6.2, 15.4, 2.6],
      ]) {
        a.rally();
        a.setMode('cine');
        a.post = null;
        a.postSp = null;
        a.postR = null;
        a.standBy = false;
        a.guard = 0;
        a.cineBlock = false;
        a.place(...wa(x, z), f);
        a.stop(0.05);
      }
      S.hale.unbound = true; // (against the wheel: inside the wagon's own obstacle)
      S.hale.layer = function (c) {
        const o = panting.call(this, c);
        o[JI.spine * 3] -= 0.14;
        o[JI.neck * 3] += 0.3;
        return o;
      };
      S.brann.rig.wTip.parent.visible = false;
      S.brann.layer = function (c) {
        const o = panting.call(this, c),
          j = (n, v) => {
            o[JI[n] * 3] += v;
          };
        j('spine', 0.62);
        j('chest', 0.2);
        j('neck', -0.05);
        j('thL', -0.3);
        j('thR', -0.3);
        j('knL', 0.5);
        j('knR', 0.5);
        for (const n of ['shL', 'shR']) {
          const i = JI[n] * 3;
          o[i] = -0.62;
          o[i + 1] = 0;
          o[i + 2] = 0;
        }
        o[JI.elL * 3] = -0.12;
        o[JI.elR * 3] = -0.12;
        o[JN.length * 3 + 1] -= 0.06;
        return o;
      };
      S.wren.layer = function (c) {
        const o = panting.call(this, c);
        o[JI.neck * 3] += 0.22;
        return o;
      };
      cam.hold(wa3(tall ? 9.5 : 10.4, 0.8, tall ? 6.4 : 6.8), wa3(10.0, 1.0, 16.0), {
        lens: tall ? 1.4 : 1,
        hand: 0.003,
      });
      SFX.amb('wind', 0.3, 2.5);
      L.wash.still(false);
      stopMusic(8);
      drover.live = { k: 0.8, seed: 2 };
      ui.fade(0, 0.9);
      await d.wait(2.8);

      // ---- 'quiet' (owner, 17 Dec 2026): on the held shot along the wagon's side. The boy gets down by the old man and means to get
      // him up, and is thanked. The old man does not go on. The boy's head comes up, and round to the south.
      G.beat = 'quiet';
      witness();
      Co.play(C(0.8, [0.8, KNEEL]), 0.45);
      await d.wait(0.9);
      await passes(d, [['Corin', "Come on. Let's get you up."]]);
      drover.play(C(0.7, [0, SITS], [0.7, HAND]), 0.2);
      {
        const y1 = clamp(wrap(drover.angleTo(Co) - drover.face), -0.9, 0.9);
        await d.tween(0.6, (u) => {
          drover.lookY = y1 * sm(u);
        });
      }
      await passes(d, [['Drover', 'Thank you, boy. You stood over me the whole time.']]);
      {
        const y0 = drover.lookY;
        d.tween(0.6, (u) => {
          drover.lookY = y0 * (1 - sm(u));
        }).catch(() => {});
      }
      drover.play(C(0.6, [0.6, SITS]), 0.3);
      await d.wait(0.7);
      let hy = 0,
        hp = 0,
        arm = 0;
      Co.layer = function (c) {
        const o = this._hl || (this._hl = new Float32Array(c.length));
        o.set(c);
        o[JI.neck * 3 + 1] += hy;
        o[JI.neck * 3] += hp;
        if (arm) {
          const j = (n, x, y, z) => {
            const i = JI[n] * 3;
            o[i] = lerp(o[i], x, arm);
            o[i + 1] = lerp(o[i + 1], y, arm);
            o[i + 2] = lerp(o[i + 2], z, arm);
          };
          j('shR', -1.5, 0, 0.04);
          j('elR', -0.06, 0, 0);
          j('haR', 0, 0, 0);
        }
        return o;
      }; // (arm: his right arm out straight before him)
      {
        const y1 = clamp(wrap(Co.angleTo(one) - Co.face), -1.1, 1.1);
        await d.tween(0.6, (u) => {
          hy = y1 * sm(u);
          hp = -0.12 * sm(u);
        });
      }
      await d.wait(0.6);

      // ---- 'far': over the boy's shoulder, on a long lens, down the wash into the narrows: the pale one on his rock against the sky,
      // where he has stood since the fight began. "Corporal." His arm comes up. Then the pale one alone, from where the boy is, on a
      // longer lens still (over the shoulder he is a speck at fifty metres, and the boy's hat is half the frame): he steps off, comes
      // down into the bed, and stands there with his blade low. Nobody says what he is.
      G.beat = 'far';
      Co.mood = 0.75;
      {
        const vx = one.pos.x - Co.pos.x,
          vz = one.pos.z - Co.pos.z,
          l = Math.hypot(vx, vz) || 1,
          ux = vx / l,
          uz = vz / l,
          [wx, wz] = wa(...WAGONS[1]),
          gy = L.height(Co.pos.x, Co.pos.z);
        const f1 = Math.atan2(ux, uz) + 0.3;
        Co.face = f1;
        Co.pface = f1;
        hy = -0.3;
        hp = -0.1; // (behind the cut he has turned on his knees to look; his head the rest of the way)
        const c = [1, -1]
            .map((s) => [Co.pos.x - ux * 1.5 + uz * 0.55 * s, Co.pos.z - uz * 1.5 - ux * 0.55 * s])
            .sort((a, b) => Math.hypot(b[0] - wx, b[1] - wz) - Math.hypot(a[0] - wx, a[1] - wz))[0],
          to = one.vault ? one.vault.to : [one.pos.x, one.pos.z];
        const oy = L.height(one.pos.x, one.pos.z) + one.yoff;
        cam.hold(
          [c[0], gy + 1.12, c[1]],
          [lerp(one.pos.x, to[0], 0.35), oy + (tall ? -1.2 : -0.7), lerp(one.pos.z, to[1], 0.35)],
          { lens: tall ? 0.6 : 0.42, hand: 0.004 },
        );
      } // (aimed under him: he is in the top of the frame, and where he lands is in it)
      await d.wait(0.7);
      ui.say('Corin', 'Corporal.', 1.8);
      await d.wait(0.4);
      await d.tween(0.45, (u) => {
        arm = sm(u);
      });
      await d.wait(1.0);
      {
        const gy = L.height(Co.pos.x, Co.pos.z) + 1.5,
          oy = L.height(one.pos.x, one.pos.z),
          to = one.vault ? one.vault.to : [one.pos.x, one.pos.z],
          ty = (oy + one.yoff + 1.9 + L.height(...to)) / 2; // (and him, alone, from where the boy is: the rock he stands on and the sand he comes down to)
        cam.hold([Co.pos.x, gy, Co.pos.z], [lerp(one.pos.x, to[0], 0.5), ty, lerp(one.pos.z, to[1], 0.5)], {
          lens: tall ? 0.26 : 0.2,
          hand: 0.002,
        });
      }
      await d.wait(1.3);
      one.hold = false;
      {
        const t1 = G.time;
        await d.until(() => !one.vault || G.time - t1 > 4);
      }
      one.hold = true;
      one.guard = 0;
      one.vel.set(0, 0, 0);
      await d.wait(1.3);
      ui.hideDialogue(); // (he steps off: his built jump, and stands where he lands)

      // ---- 'stay': the corporal, low from in front, the boy beyond him. He has started off, and the three get up and come with him
      // (owner, 19 Dec 2026, eighth batch: "him and the posse start walking to the single veiled"; Hale's "Not alone, you don't." and
      // its scene are cut). The boy gets up to follow; he stops, his head half round. "No, Corin. Stay with him." The boy goes back down by the old man.
      G.beat = 'stay';
      arm = 0;
      hy = hp = 0;
      Co.layer = null;
      {
        const pb = Object.getPrototypeOf(P).layer;
        P.layer = (c) => {
          const o = pb.call(P, c);
          o[JI.haR * 3] += HANG;
          return o;
        };
      }
      P.lookP = 0; // (his sword point-down, as the boy's by the old man, until it is given back: down at rest it lay across the old man beyond him in the frame of "No, Corin. Stay with him.", owner, 20 Dec 2026, an audit of stances)
      P.place(...wa(9.0, 17.4), PI);
      P.stop(0.05);
      P.walk = { x: WASH.x + Q1[0], z: WASH.z + Q1[1], sp: 1.7 };
      Co.face = Co.angleTo(drover);
      {
        const c = wa(8.2, 10.4),
          gy = L.height(...wa(...Q1));
        cam.hold([c[0], L.height(...c) + 0.95, c[1]], [WASH.x + Q1[0] + 0.25, gy + 1.3, WASH.z + Q1[1]], {
          lens: tall ? 0.85 : 0.7,
          hand: 0.003,
        });
      }
      // Where each comes to by him: beside him, clear of each other, of the casks, and of the boy's way to him and back (owner, 20 Dec
      // 2026, a look for anyone walking strangely: marks worked out from their places in the file put Brann's on Hale's,
      // so he walked into him, shoved him back and walked in place against him; and Wren's in front of where the boy kneels, so the
      // boy shoved her coming back). Brann, coming up from in front, at his right shoulder; Hale, from the wheel, behind Brann; Wren on his left. Nobody's way crosses another's.
      const [qx, qz] = wa(...Q1),
        qf = Math.atan2(one.pos.x - qx, one.pos.z - qz);
      const marks = [
        [S.hale, wa(11.2, 14.6), 1.5, 0.5],
        [S.brann, wa(10.5, 13.1), 1.5, 0.9],
        [S.wren, wa(7.5, 13.4), 1.7, 0.3],
      ];
      const ran = marks.map(([a, [x, z], sp, t]) =>
        d
          .wait(t)
          .then(() => {
            a.layer = null;
            a.stop(0.3);
            return runTo(d, a, x, z, sp, 5);
          })
          .then(() => {
            a.vel.set(0, 0, 0);
            a.unbound = false;
            return turnTo(d, a, qf, 0.3);
          })
          .catch(() => {}),
      );
      await d.wait(0.9);
      Co.stop(0.4);
      {
        const kx = WASH.x + KN[0],
          kz = WASH.z + KN[1],
          vx = qx - kx,
          vz = qz - kz,
          l = Math.hypot(vx, vz) || 1;
        runTo(d, Co, kx + (vx / l) * 0.9, kz + (vz / l) * 0.9, 1.6, 2).then(
          () => {
            Co.vel.set(0, 0, 0);
          },
          () => {},
        );
      }
      {
        const t1 = G.time;
        await d.until(() => !P.walk || Math.hypot(P.pos.x - qx, P.pos.z - qz) < 0.3 || G.time - t1 > 3);
      }
      P.walk = null;
      P.stop(0.15);
      await d.wait(0.25);
      P.lookY = clamp(wrap(P.angleTo(Co) - P.face), -1.1, 1.1) * 0.85;
      await d.wait(0.4);
      ui.say(CPL, 'No, Corin. Stay with him.', 2.4);
      await d.wait(1.2); // (his name in it: owner, 20 Dec 2026)
      await runTo(d, Co, ...wa(...KN), 1.2, 3);
      Co.vel.set(0, 0, 0);
      await turnTo(d, Co, Co.angleTo(drover), 0.3);
      Co.play(C(0.7, [0.7, PZ.kneelBy]), 0.4);
      await d.wait(0.5);
      P.lookY = 0;
      await Promise.all(ran);
      ui.hideDialogue(); // (each run is bounded by its own timeout: none is still driving him when he goes to 'battle')
      for (const a of three()) {
        a.vel.set(0, 0, 0);
        a.layer = null;
        a.unbound = false;
        a.stepRound = false;
        a.setMode('battle');
        a.rig.wTip.parent.visible = true;
      } // (Brann's sword, put up as he got his breath, back in his hand at the cut that gives it back: drawn as he straightened, it came into his hand in view)
      // They stand where they are until he has gone a couple of steps; then they come after him as ever.
      const q0 = [P.pos.x, P.pos.z];
      for (const a of three()) {
        a.post = [a.pos.x, a.pos.z, a.face];
        a.post.wait = true;
        a.postSp = null;
        a.hd = P.angleTo(one);
        a.tailing = false;
      }
      const go = d.every(() => {
        if (Math.hypot(P.pos.x - q0[0], P.pos.z - q0[1]) < 2.4 && G.beat === 'out') return;
        for (const a of three()) if (a.post && a.post.wait) a.post = null;
        go();
      });
      SFX.amb('wind', 0.45, 2.5);
      delete P.layer;
      give();
      cam.behind(P.angleTo(one) + PI, 0);
      G.beat = 'out';
      L.goal(one.pos.x, one.pos.z); // (no objective: the pointer finds him, after its twenty seconds, for whoever has not)
    }

    if (lvl < 4) {
      // ---- 'out' and the duel (played). No music; the wind. The squad keeps pace with him down the wash and into the narrows. When
      // he is within nine metres of the pale one they stop, in a line across the bed seven metres short of him, and stand: the banks
      // are the ring's walls and they are its fourth side. The pale one waits. When the corporal comes within six metres (or strikes
      // him, or has stood off twenty-two seconds) he brings his blade up and goes round him, sidelong, at a few metres, for a few
      // seconds or until he is struck; and then he fights. (TYPES.lone, his ward, his one life and the lying still after it are as they
      // were: this is only where everyone stands.) Nobody speaks, and their heads follow it. A retry starts as they stop.
      const lineUp = (put, here) => {
        const t = bedT(one.pos.z - WASH.z),
          pts = across(one.pos.x + t[0] * 7, one.pos.z + t[1] * 7, t, [0, -2.3, 2.3, -3.7, 3.7, -1.2, 1.2]);
        three().forEach((a, i) => {
          const [x, z] = here ? [a.pos.x, a.pos.z] : pts[i],
            f = Math.atan2(one.pos.x - x, one.pos.z - z);
          if (put) {
            a.place(x, z, f);
            a.stop(0.05);
          }
          a.post = [x, z, f];
          a.postSp = 3.2;
          a.postR = null;
          a.standBy = true;
          eyesOn(a, () => one);
        });
      };
      if (lvl === 3) {
        Co.mood = 0.75;
        standing(true);
        one.guard = 0;
        {
          const t = bedT(one.pos.z - WASH.z);
          P.place(one.pos.x + t[0] * 9.2, one.pos.z + t[1] * 9.2, 0);
          P.face = P.pface = P.angleTo(one);
          P.state = 'loco';
          P.stop(0.05);
        }
        lineUp(true);
        one.litK = 1;
        Co.setMode('cine');
        Co.post = null;
        Co.guard = 0;
        Co.rig.wTip.parent.visible = false;
        Co.place(...wa(...KN), 0);
        Co.face = Co.angleTo(drover);
        Co.play(C(0.1, [0, PZ.kneelBy]), 0.01);
        SFX.amb('wind', 0.45, 0.5);
        L.wash.still(false);
        cam.behind(P.face + PI, 0);
        ui.fade(0, 0.6);
        await d.wait(0.8);
        give();
        cam.behind(P.face + PI, 0);
      } else {
        await d.until(() => P.dist(one) < 13);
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
        await settled(d, 1);
        take();
        G.beat = 'hold';
        P.lookY = 0;
        cam.hold(cam.pos.toArray(), cam.look.toArray()); // (the play camera, held where it is)
        for (const a of three()) {
          a.post = [a.pos.x, a.pos.z, a.face];
          a.postSp = null;
          a.postR = null;
        } // (the three stop where they are, about the camera, as he walks on: following, one walked past the lens. Placed behind the cut to the blade)
        {
          const l0 = P.dist(one) || 1,
            R = Math.min(10.5, l0),
            tx = one.pos.x + ((P.pos.x - one.pos.x) / l0) * R,
            tz = one.pos.z + ((P.pos.z - one.pos.z) / l0) * R,
            sp0 = clamp(Math.hypot(P.vel.x, P.vel.z), 1.6, 4.5);
          const slow = d.every(() => {
            if (P.walk) P.walk.sp = clamp(Math.hypot(P.pos.x - tx, P.pos.z - tz) * 1.3, 0.9, sp0);
          }); // (easing down into the stop)
          // the camera stays with the three and rises slowly as he goes on, its eye on where he stops: the edge of one of them, stopped, is in the corner of the frame as he goes on alone
          {
            const c0 = cam.pos.clone(),
              hx = c0.x - cam.look.x,
              hz = c0.z - cam.look.z,
              hl = Math.hypot(hx, hz) || 1;
            cam.shot(
              [c0.x + (hx / hl) * 0.4, c0.y + 1.1, c0.z + (hz / hl) * 0.4],
              [tx, L.height(tx, tz) + 1.2, tz],
              2.4,
            );
          }
          await stroll(d, tx, tz, sp0, 3);
          slow();
          P.walk = null;
          P.face = P.angleTo(one);
        }
        SFX.amb('wind', 0.15, 1.0);
        await d.wait(1.2);
        G.freezeAI = true;
        P.vel.set(0, 0, 0);
        P.face = P.pface = P.angleTo(one);
        // (Owner, 20 Dec 2026: "things jump around a bit, I think there is a leftover artifact shot". It was: the shot from behind the
        // three, their backs and the corporal and the pale one beyond, was the set-up for Hale's "Hold." and was held 0.8 s and never
        // come back to once the line was gone. It was cut (and the beat now opens on him walking into a stop, above). And the three, who stood two metres behind him and a metre
        // to the side, were in the lens when it was given back: they stand wider now, out of the frame behind him, in the front shot's.)
        // The three behind him (put there behind the cut: none of the shots before the front one sees them), three metres back and
        // wide of him, the third a pace further; on a screen held upright, which sees about 35 degrees across, closer in, and the front
        // shot is taken from further off on a longer lens, so that it holds them beside him.
        {
          const l = P.dist(one) || 1,
            u = [(P.pos.x - one.pos.x) / l, (P.pos.z - one.pos.z) / l],
            pts = across(
              P.pos.x + u[0] * 3.0,
              P.pos.z + u[1] * 3.0,
              u,
              tall ? [1.2, -1.2, 1.7, -1.7, 0.6] : [2.0, -2.0, -3.2, 3.2, 1.3, -1.3],
            );
          three().forEach((a, i) => {
            const k = i === 2 ? (tall ? 1.6 : 0.9) : 0;
            a.rally();
            a.setMode('cine');
            a.post = null;
            a.postSp = null;
            a.guard = 0;
            a.cineBlock = false;
            a.place(pts[i][0] + u[0] * k, pts[i][1] + u[1] * k, 0);
            a.face = a.pface = a.angleTo(one);
            a.stop(0.05);
            eyesOn(a, () => one);
          });
          const py = L.height(P.pos.x, P.pos.z);
          one.root.updateMatrixWorld(true);
          {
            const tip = one.rig.wTip.getWorldPosition(new T.Vector3()),
              hd = one.rig.J.haR.getWorldPosition(new T.Vector3()),
              m = tip.clone().lerp(hd, 0.5); // the blade, from where the corporal stands, on a long lens: him from the chest down, and the blade low at his side
            if (tall) {
              m.x = lerp(m.x, one.pos.x, 0.45);
              m.z = lerp(m.z, one.pos.z, 0.45);
            } // (upright, aimed between the blade and his middle: on the blade alone he was at the frame's edge, an arm cut off)
            cam.hold([P.pos.x - u[0] * 0.4, py + 1.5, P.pos.z - u[1] * 0.4], [m.x, m.y + (tall ? 0.35 : 0.5), m.z], {
              lens: tall ? 0.26 : 0.17,
              hand: 0.002,
            });
          }
          // (Owner, 20 Dec 2026, sixteenth batch: the blade, the shard and Wren's piece "happen in very quick succession... this feels
          // jumpy". Director's version: the beats stay, each is held until it lands. The blade is seen dark a moment before it lights,
          // and held lit; he is seen standing a moment before his hand goes to the shard; his head comes up from the lit shard to the
          // pale one, and it goes back to his hip in the shot: the cut is on that, not on the frame it vanished in. About 3 s more.)
          await d.wait(0.8);
          await d.tween(2.4, (v) => {
            one.litK = kindle(v);
          });
          await d.wait(1.2);
          // His hand to the shard, all in one shot: from in front of him and above, his helm to his hips (from in front and level the
          // shield on that arm hid the hand; from over his shoulder his helm did; from behind or from his sword side, his body or the
          // shield did, and it read as him standing still). His left hand goes down to his hip, comes up with the shard as his head bends
          // to it, and as it lights the camera comes slowly in to the hand. His sword hangs point-down for it (at rest it stood out at the lens).
          const fx = Math.sin(P.face),
            fz = Math.cos(P.face),
            rx = -fz,
            rz = fx,
            sc = P.scale || 1; // (forward, and his right: +x is a figure's left)
          const h = [P.pos.x + fx * 0.26 - rx * 0.15, py + 1.3 * sc, P.pos.z + fz * 0.26 - rz * 0.15]; // (where the hand comes to rest under BHOLD, fixed against him)
          {
            const pb = Object.getPrototypeOf(P).layer;
            P.layer = (c) => {
              const o = pb.call(P, c);
              o[JI.haR * 3] += HANG;
              return o;
            };
          }
          {
            const sw = tall ? 0.15 : 0.45;
            cam.hold([h[0] + fx * 1.7 + rx * sw, h[1] + 0.7, h[2] + fz * 1.7 + rz * sw], [h[0], h[1] - 0.2, h[2]], {
              lens: tall ? 0.9 : 0.85,
              hand: 0.002,
            });
          } // (upright, nearer square on: from further to his right one of the three stood straight up out of his helm. Not much above him: from higher his cape hid the arm going down)
          await d.wait(0.8); // (he stands a moment, facing us and the blade beyond us, before his hand moves)
          P.state = 'cine';
          P.play(C(1.6, [0, TOHIP], [0.6, TOHIP], [1.6, BHOLD]), 0.35);
          await d.wait(0.6);
          const b = inHand(P, 0, { grip: 'shut' });
          b.scale.setScalar(0.01);
          d.tween(0.25, (v) => {
            b.scale.setScalar(0.01 + (SHARD - 0.01) * v);
          })
            .then(() => d.tween(0.7, (v) => b.grip('shut', 'hold', v * v * (3 - 2 * v))))
            .catch(() => {}); // (drawn out at the hip: it grows in his fist as the hand comes away, and his fingers open under it)
          await d.wait(1.15);
          {
            const bk = tall ? 1.15 : 0.95,
              up = tall ? 0.75 : 0.6,
              cx = tall ? 0.07 : 0.03;
            cam.shot(
              [h[0] + fx * bk, h[1] + up, h[2] + fz * bk],
              [h[0] - fx * 0.1 + rx * cx, h[1] + 0.22, h[2] - fz * 0.1 + rz * cx],
              2.4,
              { lens: tall ? 0.7 : 0.65, ease: 'out' },
            );
          } // (in to it, as it lights: aimed above his fist and in toward his middle, his head bent to it in the frame; from higher his helm was a dome)
          await d.wait(0.3);
          await glow(d, b, 1, 0.6);
          await d.wait(1.0);
          // his head comes up from it, to the pale one (the reverse of the blade's shot: he looks past us at him), the shard still lit in his fist;
          // and the fist goes back down to his hip with it, out of the bottom of the frame, where it is put away: the cut is on that
          {
            const BUP = pose({ neck: [-0.08] }, BHOLD),
              HIPUP = pose({ neck: [0] }, TOHIP); // (BHOLD and TOHIP with his head level)
            P.play(C(0.6, [0, BHOLD], [0.6, BUP]), 0.05);
            await d.wait(0.9);
            P.play(C(0.6, [0, BUP], [0.6, HIPUP]), 0.05);
            await d.tween(0.35, (v) => b.grip('hold', 'shut', v * v * (3 - 2 * v)));
            await d.tween(0.25, (v) => {
              b.scale.setScalar(SHARD - (SHARD - 0.01) * v);
            });
          }
          putAway(P, b, 0.4);
          P.state = 'cine';
          P.stop(0.3);
          // from in front of him, low, the three behind him: his head comes half round to them
          {
            const sd = (S.hale.pos.x - P.pos.x) * u[1] - (S.hale.pos.z - P.pos.z) * u[0] > 0 ? 1 : -1,
              fx = -u[0],
              fz = -u[1],
              f0 = tall ? 4.0 : 2.3,
              s0 = tall ? 0.35 : 0.7,
              at = [P.pos.x + fx * f0 + fz * s0 * sd, P.pos.z + fz * f0 - fx * s0 * sd];
            cam.hold([at[0], py + 1.45, at[1]], [P.pos.x - fx * 1.2, py + 1.35, P.pos.z - fz * 1.2], {
              lens: tall ? 0.8 : 0.68,
              hand: 0.003,
            });
            const y1 = clamp(wrap(P.angleTo(S.hale) - P.face), -1.1, 1.1);
            await d.wait(0.4);
            P.lookY = y1;
            await d.wait(0.5);
            await passes(d, [[CPL, "Stay back. He's not like the others."]]);
            P.lookY = 0;
            await d.wait(0.9);
          } // (0.9: held a moment after the line, as his head comes back round, before play)
          P.state = 'loco';
          for (const a of three()) {
            a.layer = null;
            a.vel.set(0, 0, 0);
            a.setMode('battle');
          }
          // Behind the cut back to play, the nearer two a pace wider of him: where the front shot holds them, at his shoulders three
          // metres back, they were in the corners of the play frame (on a phone, a helm and a shield). Neither shot sees them move.
          for (const a of three()) {
            const dx = a.pos.x - P.pos.x,
              dz = a.pos.z - P.pos.z,
              o = dx * u[1] - dz * u[0],
              bk = dx * u[0] + dz * u[1],
              w = tall ? 2.4 : 2.7;
            if (bk < 4.2 && Math.abs(o) < w) {
              const s = (o < 0 ? -1 : 1) * (w - Math.abs(o)),
                x = a.pos.x + u[1] * s,
                z = a.pos.z - u[0] * s;
              if (freeAt(x, z)) a.place(x, z, a.angleTo(one));
            }
          }
          lineUp(false, true);
          SFX.amb('wind', 0.45, 2.5);
          delete P.layer;
          give();
          cam.behind(P.angleTo(one) + PI, 0);
        }
      }
      G.seenCaravan = 3;
      G.beat = 'out';
      L.goal(null);
      ui.objective('');
      {
        const t0 = G.time,
          hp0 = one.hp;
        one.hold = true;
        raise(d, one, 0).catch(() => {});
        await d.until(() => P.dist(one) < 6 || one.hp < hp0 || G.time - t0 > 22);
        if (one.hp >= hp0) {
          // he goes round him
          raise(d, one, 1).catch(() => {});
          let th = Math.atan2(one.pos.x - P.pos.x, one.pos.z - P.pos.z);
          const t1 = G.time,
            r0 = clamp(P.dist(one), 3.8, 6);
          const dir = freeAt(P.pos.x + Math.sin(th + 0.8) * r0, P.pos.z + Math.cos(th + 0.8) * r0, 1.2) ? 1 : -1;
          const round = d.every((dt) => {
            const r = clamp(P.dist(one), 3.8, 6);
            th += dir * dt * (1.3 / r);
            const vx = P.pos.x + Math.sin(th) * r - one.pos.x,
              vz = P.pos.z + Math.cos(th) * r - one.pos.z,
              l = Math.hypot(vx, vz) || 1,
              sp = Math.min(1.7, l * 4) * 1.14;
            one.face = one.angleTo(P);
            one.vel.set((vx / l) * sp, 0, (vz / l) * sp);
          }); // (1.14: the hold's brake, as march)
          await d.until(() => one.hp < hp0 || G.time - t1 > 3);
          round();
        }
        one.hold = false;
        if (one.guard < 1) raise(d, one, 1, 0.2).catch(() => {}); // (struck before it was up)
        one.cd = 0.9;
      }
      G.beat = 'duel';
      G.snareMax = 1;
      // (If the fight was carried up the wash to the squad's line or past it, he and the body are put back down it together, behind
      // a cut: what follows needs the narrows north of the body clear for the corporal, the squad and the landings. `off`: and off the
      // banks, wherever they are down it.)
      const downWash = (V, off) => {
        const lz = V.pos.z - WASH.z,
          z = Math.min(lz, -18.5);
        if (z === lz && !off) return;
        const sx = WASH.x + bedX(z) + clamp(V.pos.x - WASH.x - bedX(lz), -1.5, 1.5) - V.pos.x,
          sz = WASH.z + z - V.pos.z;
        for (const o of [V, P]) {
          o.pos.x += sx;
          o.pos.z += sz;
          o.root.position.x += sx;
          o.root.position.z += sz;
        }
      };
      // ---- 'bare' (owner, 22 Dec 2026: "rather than the player finishing the duel, the player gets him down to like 1%. And then
      // the cinematic, very, very short cinematic plays": the yard hand swings once more and knocks off part of his veil, "we see his
      // glassy face, and then the yard hand gives the killing blow". Director's shots.) Nothing done to him in the duel puts him down
      // (`spare`); with nothing left in him the picture is taken behind a quick fade. Three shots, nobody speaks: he reels, and the
      // corporal's cut takes the veil off him, his head knocked away; his head comes back, close, half of it glass; the heavy blow,
      // from low on the sand, and he falls with his blade whole. From there it is as it was.
      let onSide = -1; // (the side the last blow is seen from: 1 the corporal's left, -1 his right. The picture after it keeps to it)
      await d.until(() => one.hp <= 1);
      {
        const V = one,
          tall = innerWidth < innerHeight;
        G.beat = 'bare';
        hush();
        take();
        G.freezeAI = true;
        P.inv = Math.max(P.inv, 0.6); // (a swing of his already on its way does not land behind the fade)
        ui.fade(1, 0.18);
        await d.wait(0.22);
        downWash(V, true); // (up against a bank there was a rock before the lens, or the lens was up on the slope)
        L.wash.still(true);
        FX.dust.clear(); // (the sand on the wind: this near, each puff of it was a pale ball in the air. It blows again at 'walks')
        V.vel.set(0, 0, 0);
        V.yoff = 0;
        V.open = false;
        V.trailOn = false;
        V.guard = 0;
        V.set('down');
        V.st = -1e6;
        // The corporal a sword's length up the bed from him (the wagons' side, where 'back' wants him), and the three on their line
        // behind the corporal, as 'back' will have them: every shot here looks down the bed or across it, and none has them in its way.
        const [ux, uz] = bedT(V.pos.z - WASH.z);
        {
          const a0 = Math.atan2(ux, uz);
          let at = null;
          for (const da of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) {
            const x = V.pos.x + Math.sin(a0 + da) * 1.75,
              z = V.pos.z + Math.cos(a0 + da) * 1.75;
            if (!at && freeAt(x, z, 0.9)) at = [x, z];
          }
          at ||= [V.pos.x + ux * 1.75, V.pos.z + uz * 1.75];
          P.place(at[0], at[1], Math.atan2(V.pos.x - at[0], V.pos.z - at[1]));
          const line = across(at[0] + ux * 3.2, at[1] + uz * 3.2, [ux, uz], [-2.0, 2.0, -3.5, 3.5, -5.0, 5.0]);
          three().forEach((a, i) => {
            a.rally();
            a.setMode('cine');
            a.post = null;
            a.postSp = null;
            a.standBy = false;
            a.guard = 0;
            a.place(...line[i], 0);
            a.face = a.pface = a.angleTo(V);
            a.vel.set(0, 0, 0);
            a.stop(0.05);
            eyesOn(a, () => V);
          });
        }
        P.state = 'cine';
        P.stop(0.05);
        P.walk = null;
        P.lookY = 0;
        P.lookP = 0;
        V.face = V.angleTo(P);
        V.root.rotation.y = V.face;
        V.stop(0.05);
        SFX.amb('wind', 0.15, 0.3);
        // how he stands for the close shot of his face: upright, his blade hanging
        const SAG = pose({
          spine: [-0.08, 0, 0],
          shR: [0.22, 0, -0.32],
          elR: [-0.18],
          haR: [0.9],
          shL: [0.1, 0, 0.26],
          elL: [-0.3],
          thL: [-0.06, 0, 0.06],
          thR: [0.04, 0, -0.06],
        });
        // how he is found: with nothing left in him, bent over, one hand to where he was cut and his blade hanging from the other
        const BENT = pose({
          pos: [0, -0.03, 0],
          hips: [0.06, 0.12, 0],
          spine: [0.32, 0.05, 0.09],
          chest: [0.2, 0.08, 0.08],
          neck: [0.05, 0.05, -0.06],
          shR: [-0.5, 0, -0.3],
          elR: [-0.2],
          haR: [0.75],
          shL: [-0.3, 0, 0.18],
          elL: [-1.5, 0, -0.75],
          thL: [-0.2, 0, 0.07],
          knL: [0.16],
          thR: [0, 0, -0.07],
          knR: [0.1],
        });
        // how he takes the cut that bares him: thrown back off his heels by it, both his arms flung out and low, clear of his head; then
        // a step back, bent, turned from us, his hand up over his face. (He was straightened by it and stood so, as if he had only
        // turned away; and with his blade up he seemed to be about to strike.)
        const THROWN = pose({
          pos: [0, -0.02, -0.12],
          hips: [-0.26, -0.14, 0.03],
          spine: [-0.26, -0.12, 0.05],
          chest: [-0.18, -0.14, 0.06],
          neck: [-0.02, 0, 0.1],
          shR: [0.1, 0, -1.1],
          elR: [-0.15],
          haR: [1.3],
          shL: [0.75, 0, 0.9],
          elL: [-0.25],
          haL: [-0.35],
          thL: [0.08, 0, 0.08],
          knL: [0.16],
          thR: [0.42, 0, -0.1],
          knR: [0.3],
          anR: [-0.15],
        });
        const HIDES = pose({
          pos: [0, -0.1, -0.06],
          hips: [0.06, -0.34, 0.04],
          spine: [0.22, -0.18, 0.1],
          chest: [0.16, -0.18, 0.1],
          neck: [0.2, -0.05, 0.08],
          shR: [0.2, 0, -0.4],
          elR: [-0.3],
          haR: [0.95],
          shL: [-1.25, 0.1, 0.1],
          elL: [-1.95, 0, -0.35],
          thL: [-0.2, 0, 0.1],
          knL: [0.2],
          thR: [0.1, 0, -0.1],
          knR: [0.24],
          anR: [-0.1],
        });
        // and at the last, after he has looked at us: bent low, propped on his sword, its point in the sand out to his right (straight
        // before him it went into the corporal's boots), his other hand to his wound and his head up
        const PROP = pose({
          pos: [0, -0.07, -0.02],
          hips: [0.16, 0.1, 0],
          spine: [0.38, 0.04, 0.06],
          chest: [0.26, 0.06, 0.05],
          neck: [-0.42, 0, -0.05],
          shR: [0.7, -0.67, 0.04],
          elR: [-1.19],
          haR: [0.72],
          shL: [-0.35, 0, 0.16],
          elL: [-1.55, 0, -0.75],
          thL: [-0.26, 0, 0.08],
          knL: [0.22],
          anL: [-0.06],
          thR: [-0.12, 0, -0.08],
          knR: [0.3],
          anR: [-0.2],
        });
        // and how he goes down: onto his knees, his hand sinking with his sword till it is on the sand beside him, and forward on his
        // face, his head to the side the last blow is seen from; so that his hand, his blade and his face are on the sand in plain sight,
        // the blade whole, its point away from the corporal's boots (he fell as they all fall, and it was gone under him; and on his
        // knees he held it out before him, as if to run the corporal through)
        const KNEES = pose({
          pos: [0, -0.42, 0],
          hips: [0.25, 0.06, 0],
          spine: [0.45, 0, 0.05],
          chest: [0.12, 0, 0.05],
          neck: [0.35, 0.25, 0.05],
          shR: [-0.54, -0.39, -0.15],
          elR: [-0.49, -0.06, 0],
          haR: [0.43, 0.05, -0.21],
          shL: [-0.35, 0, 0.2],
          elL: [-1.3, 0, -0.7],
          thL: [-0.9, 0, 0.1],
          knL: [1.9],
          anL: [0.3],
          thR: [-0.4, 0, -0.1],
          knR: [1.8],
          anR: [0.3],
        });
        const LAID = pose({
          pos: [0, -0.74, 0.2],
          hips: [1.45, 0, 0],
          spine: [0.1, 0, 0],
          neck: [0.35, 1.3, 0],
          shR: [-1.64, 1.11, -1.2],
          elR: [-0.82, 0.05, 0],
          haR: [1.14, -0.06, -0.14],
          shL: [-1.14, 1.18, 0.94],
          elL: [-0.82, 0.03, 0],
          haL: [-0.82, -0.24, 0.06],
          thL: [-0.22, 0, 0.2],
          knL: [0.4],
          thR: [-0.05, 0, -0.15],
          knR: [0.1],
        });
        V.play(C(0.1, [0.1, BENT]), 0.05);
        const HUNG = 0.25; // (how far his head hangs at first, past that)
        let hy = 0, // (his head round, and down; and his shoulders round with it)
          hp = HUNG,
          cy = 0;
        const base = V.layer;
        V.layer = function (c) {
          const o = base ? base.call(this, c) : c.slice();
          o[JI.neck * 3] += hp;
          o[JI.neck * 3 + 1] += hy;
          o[JI.chest * 3 + 1] += cy;
          return o;
        };
        const f = P.face,
          fx = Math.sin(f),
          fz = Math.cos(f),
          lx = Math.cos(f),
          lz = -Math.sin(f),
          gy = L.height(V.pos.x, V.pos.z),
          py = L.height(P.pos.x, P.pos.z); // (f: the way the corporal faces, at him; l: the corporal's left, the side his glass is on)
        // driven back by a blow, `m` metres along the way the corporal faces, if there is ground for it
        const driven = (m, secs) => {
          const x = V.pos.x,
            z = V.pos.z;
          if (!freeAt(x + fx * m, z + fz * m, 0.3)) return;
          d.tween(secs, (u) => {
            const k = m * (1 - (1 - u) ** 2);
            V.pos.x = x + fx * k;
            V.pos.z = z + fz * k;
          }).catch(() => {});
        };
        // 1. From well round the corporal's right shoulder, the side of the pale one's face that is still a face: he stands bent over,
        // his eyes up under his brow; the cut comes up across them and stops in the cloth; he is thrown back, his head round to his
        // right, away from this lens, and the veil tears off it as it goes, so that what was under it is not seen yet; and his hand
        // goes to his face. (From close behind the shoulder the corporal's own arm hid the blade meeting him. Each place: how far
        // behind the corporal, how far out to his right, and how far toward him it looks. The first with no rock on it.)
        {
          const at = (
              tall
                ? [
                    [2.0, 2.9, 0.5],
                    [2.6, 2.2, 0.3],
                    [3.0, 1.7, 0],
                    [1.2, 2.6, 0.5],
                  ]
                : [
                    [1.0, 2.6, 0.35],
                    [1.5, 2.2, 0.2],
                    [1.9, 1.75, 0],
                    [0.5, 2.1, 0.35],
                  ]
            ).map(([bk, sd, sh]) => [P.pos.x - fx * bk - lx * sd, P.pos.z - fz * bk - lz * sd, sh]),
            [x, z, sh] = at.find(([x, z]) => freeAt(x, z, 0.4)) || at[0],
            o = tall ? 0.25 : -0.1;
          cam.hold(
            [x, Math.max(py + 1.68, L.height(x, z) + 1.3), z],
            [V.pos.x + lx * o - fx * sh, gy + 1.38, V.pos.z + lz * o - fz * sh],
            { lens: tall ? 0.9 : 0.72, hand: 0.003 },
          );
        }
        // (a fade up draws one frame first, under the black: his face is bare for that one, since it is new to the graphics card, and a
        // slow phone would have stopped on the cut to load it)
        V.rig.unveil();
        ui.fade(0, 0.18);
        V.rig.unveil(false);
        await d.wait(0.7);
        P.play(CL.f2, 0.06);
        SFX.swing();
        await d.wait(0.14); // (as the blade comes up to his face. It was later, and the sword was over his head before he felt it)
        SFX.hit();
        V.flash = 0.12; // (less than in a fight: so close, it made a white shape of him)
        V.play(
          C(
            1.1,
            [0.07, THROWN, 'o'],
            [0.17, THROWN],
            [0.52, HIDES],
            [1.1, pose({ pos: [0, -0.12, -0.06], neck: [0.32, -0.05, 0.08] }, HIDES)],
          ),
          0.03,
        );
        G.hitstop = Math.max(G.hitstop, 0.12);
        G.shake = Math.max(G.shake, 0.12);
        await d.wait(0.12);
        await d.tween(0.07, (u) => {
          hy = -0.85 * u;
          hp = lerp(HUNG, 0, u);
        });
        V.rig.unveil();
        const half = V.rig.half;
        half.sunk = 1; // (none of his glass past the edge of him, seen from this side, till he turns)
        const sc = cutVeil(V);
        {
          // the front of it comes away in the shape it had on his face, and goes to a rag in the air, up and over with the blade and
          // down onto the sand on his left, where it lies along the ground
          const nk = V.rig.J.neck;
          V.root.updateMatrixWorld(true);
          const p0 = nk.localToWorld(sc.mid.clone()),
            q0 = nk.getWorldQuaternion(new T.Quaternion()),
            [a, b] = tall ? [0.92, 0.35] : [1.05, 0.55], // (nearer him on an upright phone: it went out of the picture. Off the sand his arm and his blood come to, and where the lens will be when his eye lights)
            ex = V.pos.x - lx * a + fx * b,
            ez = V.pos.z - lz * a + fz * b,
            to = Math.atan2(cam.pos.x - V.pos.x, cam.pos.z - V.pos.z);
          L.lay(sc, ex, ez, 0.014, 0.7);
          const p1 = sc.position.clone(),
            q1 = sc.quaternion.clone(),
            e = new T.Euler(0, 0, 0, 'YXZ'),
            q = new T.Quaternion();
          sc.position.copy(p0);
          sc.quaternion.copy(q0);
          d.tween(1.5, (u) => {
            const k = 1 - (1 - u) ** 5; // (off him at once, and out to the side more than up: going slower it was a tuft on his head, and going up a feather in his head-cloth)
            sc.position.set(
              lerp(p0.x, p1.x, k),
              Math.max(p1.y, lerp(p0.y, p1.y, u * u) + Math.sin(u * PI) * 0.5),
              lerp(p0.z, p1.z, k),
            );
            // (its broad side to the lens: turning over, it went by as a sliver)
            q.setFromEuler(e.set(-1.3 * u * u, to + 0.35 * Math.sin(u * 6), Math.sin(u * 7) * 0.6 * (1 - u)));
            sc.quaternion.copy(q0).slerp(q, sm(Math.min(1, u * 7)));
            if (u > 0.7) sc.quaternion.slerp(q1, sm((u - 0.7) / 0.3));
            sc.fly(sm(Math.min(1, u * 7)), u * 1.5, 1.3 - 1.05 * u);
          }).then(
            () => FX.stains.wipe(ex, ez, 0.28), // (it is down while the lens is on his face: the fight's blood under it showed through)
            () => {},
          );
        }
        driven(0.35, 0.5);
        await d.wait(0.1);
        await d.tween(0.35, (u) => {
          hy = lerp(-0.85, -0.5, sm(u));
          hp = 0.1 * sm(u);
        });
        await d.wait(0.45);
        // 2. His face, close, from where the corporal stands. An old man, turned from us and looking off down the bed with his eye half
        // shut, and nothing wrong with him. Then he finds us: his eye first, his head and his shoulders after it, and half of him is
        // glass. The camera goes slowly in and round him through it all, from the side that is a man's to the other. (It stood on the glass
        // side from the start, and a line of glass down the edge of his face gave it away.)
        const HY = -0.94; // (any more to us, and there is glass at his brow already)
        hy = HY;
        hp = 0.22;
        cy = -0.34;
        V.play(C(0.1, [0.1, SAG]), 0.01);
        V.animate(0.02, G.time); // (upright again, behind the cut)
        G.beat = 'face';
        {
          V.root.updateMatrixWorld(true);
          const D = tall ? 2.0 : 2.3,
            h = V.rig.J.neck.getWorldPosition(new T.Vector3()),
            from = (r, a) => [
              h.x + (-fx * Math.cos(a) + lx * Math.sin(a)) * r,
              h.y + 0.2,
              h.z + (-fz * Math.cos(a) + lz * Math.sin(a)) * r,
            ],
            at = [h.x, h.y + (tall ? 0.19 : 0.15), h.z];
          cam.hold(from(D, -0.24), at, { lens: tall ? 0.33 : 0.24 });
          cam.shot(from(D * 0.86, 0.36), at, 3.1);
          // (no loose stone in the picture behind him: through a lens this long, one far off was as big as his fist, and hung beside his face)
          const ends = [-0.24, 0.06, 0.36].map((a) => from(D, a));
          L.wash.sweep((x, z) =>
            ends.some(([cx, , cz]) => {
              const vx = h.x - cx,
                vz = h.z - cz,
                l = Math.hypot(vx, vz),
                t = ((x - cx) * vx + (z - cz) * vz) / l;
              return t > 0 && Math.abs((x - cx) * vz - (z - cz) * vx) / l < 0.3 * t + 0.4;
            }),
          );
          const off = V.face + hy + cy;
          half.at = new T.Vector3(h.x + Math.sin(off) * 3, h.y - 0.6, h.z + Math.cos(off) * 3);
          half.lids = 0.5;
        }
        P.root.visible = false; // (the lens looks from where he stands)
        sc.visible = false; // (still in the air, at the edge of this shot)
        await d.wait(0.3);
        half.at = cam.pos;
        half.lids = 0;
        await d.wait(0.2);
        await d.tween(1.1, (u) => {
          hy = lerp(HY, -0.24, sm(u));
          hp = lerp(0.22, -0.06, sm(u));
          cy = -0.34 * (1 - sm(u));
          half.sunk = 1 - sm(Math.min(1, u * 3.5));
        }); // (round to the lens, which is a little to his right, and from under his brow)
        await d.wait(1.6);
        P.root.visible = true;
        half.at = null;
        // 3. Low on the sand, from the side: he is propped on his sword; the heavy blow, and he falls. (The three stand out of the picture
        // for it, and are not drawn: only the ends of their swords came into it.)
        G.beat = 'blow';
        for (const a of three()) a.root.visible = false;
        sc.visible = true;
        L.wash.sweep();
        // (in reach of him, the last hand's breadth or two of the blade: any nearer and it came a long way out behind his neck, further
        // off and it went down into the sand between them)
        P.place(V.pos.x - fx * 1.9, V.pos.z - fz * 1.9, f);
        V.play(C(0.1, [0.1, PROP]), 0.01);
        V.animate(0.02, G.time);
        let follow = null;
        {
          const mx = (P.pos.x + V.pos.x) / 2,
            mz = (P.pos.z + V.pos.z) / 2,
            R = tall ? 4.2 : 3.8,
            w = tall ? 0.18 : 0.34,
            o = tall ? -0.2 : 0.45; // (room for the sword drawn back at one side, and for him when he is down at the other)
          // (on open sand, none of it standing up before the lens, and the lens not up on a bank itself: the slope filled the foot of an
          // upright phone's picture. The nearer a rise, the more of the picture it takes. The side the corporal's sword is on if there is
          // a place there: the blade goes in on that side of his neck, and from the other it was behind him and nothing was seen to land;
          // and the two of them keep the sides of the picture they had in the first shot. Of the places, the one that costs least of
          // those with no rock between it and them)
          const list = [];
          for (const s of [-1, 1])
            for (const k of [0.9, 0, 1.8, -0.9])
              for (const r of [R, R * 0.88]) {
                const x = mx + lx * r * s - fx * k,
                  z = mz + lz * r * s - fz * k;
                if (!freeAt(x, z, 0.5)) continue;
                const foot = Math.max(L.height(x, z), gy),
                  to = Math.atan2(mx - x, mz - z);
                let bank = 1.2 * Math.max(0, foot - gy - 0.25);
                for (let i = -2; i <= 2; i++)
                  for (const q of [0.35, 0.6, 1, 1.6, 2.4]) {
                    const h = L.height(x + Math.sin(to + i * w) * q, z + Math.cos(to + i * w) * q);
                    bank += Math.max(0, h - foot - 0.03) / q;
                  }
                list.push({
                  s,
                  at: [x, foot + 0.45, z],
                  cost:
                    bank +
                    (s > 0 ? 1 : 0) +
                    (stoneIn(x, z, [mx, mz]) ? 0.4 : 0) +
                    (r < R ? 0.05 : 0) +
                    Math.abs(k - 0.9) * 0.06,
                });
              }
          if (!list.length)
            list.push({ s: -1, at: [mx - lx * R - fx * 0.9, gy + 0.45, mz - lz * R - fz * 0.9], cost: 0 });
          list.sort((a, b) => a.cost - b.cost);
          const seen = ({ at: [x, y, z] }) =>
            [V, P].every((o) => sees(x - WASH.x, y, z - WASH.z, o.pos.x - WASH.x, gy + 1.5, o.pos.z - WASH.z));
          const best = list.find(seen) || list[0];
          onSide = best.s;
          const look = (o) => [mx + fx * o, gy + (tall ? 1.0 : 0.85), mz + fz * o];
          cam.hold(best.at, look(o), { lens: tall ? 1.22 : 0.9, hand: 0.003 });
          // (an upright phone is too narrow for both, at this size: it goes with him as he falls)
          if (tall) follow = () => cam.shot(best.at, look(0.18), 1.0, { lens: 1.34 });
        }
        P.play(CL.hw, 0.1);
        await d.tween(0.45, (u) => {
          hy = -0.24 * (1 - sm(u)); // (from the lens to him)
          hp = -0.06 * (1 - sm(u));
        });
        P.play(CL.hs, 0.02);
        SFX.swing(0.8);
        await d.wait(0.08);
        // (as the blade comes down into him. The clip is put to that instant: it is past his neck and in the sand within three hundredths
        // of a second, and the frame it stopped on was a different one from one screen to the next)
        P.ct = 0.088;
        P.blend = 1;
        P.animate(0, G.time);
        V.layer = base;
        V.spare = false;
        V.fell(P);
        FX.sparks.clear(); // (the light that goes with the glass off his arm: from this near, dim blue balls round his head)
        V.play(C(1.1, [0.3, KNEES], [0.72, LAID, 'i']), 0.08);
        V.litK = 1;
        d.tween(1.1, (u) => {
          V.litK = 1 - sm(u);
        }).catch(() => {}); // (his blade's light goes out as he falls)
        d.wait(0.45)
          .then(() => d.tween(0.4, (u) => lieAlong(V, sm(u))))
          .catch(() => {});
        SFX.big();
        G.hitstop = Math.max(G.hitstop, 0.12);
        G.shake = Math.max(G.shake, 0.2);
        V.flash = 0.1;
        SFX.amb('wind', 0.45, 2.5); // (as it was through the duel, for what follows)
        await d.wait(0.12);
        driven(0.4, 0.3);
        // (his blood runs from his neck all the way down, and sinks as fast as he does, so that it is always by the wound: a killing
        // blow's burst, and its sparks, hung over his head after he had dropped, beads and white balls seen from down here)
        if (opts.blood && !G.blunt) {
          const nk = V.rig.J.neck.getWorldPosition(new T.Vector3());
          let shed = 0,
            was = nk.y,
            when = G.time;
          P.wet = Math.min(1, (P.wet || 0) + 0.35);
          d.tween(0.5, (u) => {
            V.rig.J.neck.getWorldPosition(nk);
            const sink = Math.min(0, (nk.y - was) / Math.max(0.001, G.time - when)),
              v = 1.5 * (1 - u);
            was = nk.y;
            when = G.time;
            for (; shed < 30 * u; shed++)
              FX.blood.emit(nk, 1, 0.4, 0x5e0a0e, 0.6, { vx: fx * v, vz: fz * v, up: sink, spread: 0.05 });
          }).catch(() => {});
        }
        {
          // and he turns a little to his left as he topples: straight on, his point was at the corporal's boots when he was down
          const a = V.face;
          d.wait(0.18)
            .then(() => d.tween(0.45, (u) => (V.face = wrap(a + 0.24 * sm(u)))))
            .catch(() => {});
        }
        follow?.();
        await d.wait(0.56);
        if (opts.blood && !G.blunt)
          FX.stains.add(V.pos.x - fx * 0.75 + lx * 0.12, V.pos.z - fz * 0.75 + lz * 0.12, tall ? 0.3 : 0.4, 38, 3.2); // (and what is under him comes from his neck)
        await d.wait(0.15);
        P.state = 'loco';
      }
      await d.until(() => one.state === 'felled');

      // ---- 'back'. (Owner, 16 Dec 2026: he used to be turned where he lay to face the corporal, which jumped, and the corporal stood
      // in him.) Nothing turns the body. The corporal stands over it getting his breath (his health comes back with it: the rest
      // is next); the corporal turns from him and walks back north, slowly, toward
      // the wagons; the three have not moved, and he goes through their line; their heads go with him, and they turn and come after.
      // This is his breath alone: the first was everyone's.
      await d.wait(1.3);
      await settled(d, 1);
      take();
      G.freezeAI = true;
      one.hold = true;
      one.duel = false;
      G.beat = 'back';
      const V = one;
      // (If the fight was carried up the wash to the squad's line or past it, he and the body are put back down it together, behind
      // this cut to a new angle: what follows needs the narrows north of the body clear for the corporal, the squad and the landings.)
      downWash(V);
      V.root.updateMatrixWorld(true);
      const jw = (n) => V.rig.J[n].getWorldPosition(new T.Vector3()),
        hd = jw('neck'),
        ft = jw('anL').add(jw('anR')).multiplyScalar(0.5); // the body on the sand, from his feet to his head
      const onHim = (x, z) => {
        const vx = hd.x - ft.x,
          vz = hd.z - ft.z,
          t = clamp(((x - ft.x) * vx + (z - ft.z) * vz) / (vx * vx + vz * vz || 1), 0, 1);
        return [ft.x + vx * t, ft.z + vz * t];
      }; // the nearest point of him to (x, z)
      const offHim = (x, z) => {
        const [px, pz] = onHim(x, z);
        return Math.hypot(x - px, z - pz);
      };
      const [mx, mz] = [(hd.x + ft.x) / 2, (hd.z + ft.z) / 2],
        [ux, uz] = bedT(mz - WASH.z); // his middle; and the way back, north up the bed (19 Dec 2026: it was on south, after the boy)
      // Where the corporal stands: where the fight left him, if that is clear of the body and on the wagons' side of it (so that his
      // way back does not go over it); else the nearest place that is (a step or two, behind the cut out of play).
      const free = (x, z, m = 0.6) =>
        WAREA.some((c) => Math.hypot(x - c.x, z - c.z) < c.r - m) &&
        !OBSTACLES.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.4);
      const okAt = (x, z) => offHim(x, z) >= 1.3 && (x - mx) * ux + (z - mz) * uz >= -0.2 && free(x, z);
      let M0 = [P.pos.x, P.pos.z];
      if (!okAt(...M0)) {
        let bd = 1e9,
          b = null;
        for (let i = 0; i < 36; i++) {
          const a = (i / 36) * PI * 2;
          for (const r of [1.8, 2.3, 2.9]) {
            const x = mx + Math.sin(a) * r,
              z = mz + Math.cos(a) * r,
              l = Math.hypot(x - P.pos.x, z - P.pos.z);
            if (l < bd && okAt(x, z)) {
              bd = l;
              b = [x, z];
            }
          }
        }
        M0 = b || [mx + ux * 2.3, mz + uz * 2.3];
      }
      const toBody = () => Math.atan2(mx - P.pos.x, mz - P.pos.z);
      P.place(M0[0], M0[1], Math.atan2(mx - M0[0], mz - M0[1]));
      P.state = 'loco';
      P.stop(0.1);
      P.lock = null;
      P.calm = true;
      P.walk = null;
      P.lookY = 0;
      P.lookP = 0.38;
      winded(1); // (level, as he holds it at rest, its point was on the dead man's head; and straight down it was a white strip hung from his belt)
      {
        const h0 = P.hp;
        P.st = 100;
        d.tween(6, (u) => {
          if (!P.dead) P.hp = lerp(h0, 100, sm(u));
        }).catch(() => {});
      } // (his health back by the time the rest come)
      // The three, on a line across the bed a few steps up it from him, a gap in it where he will go through; they have watched it all.
      const LC = [M0[0] + ux * 3.2, M0[1] + uz * 3.2],
        line = across(...LC, [ux, uz], [-2.0, 2.0, -3.5, 3.5, -5.0, 5.0]);
      three().forEach((a, i) => {
        a.rally();
        a.setMode('cine');
        a.post = null;
        a.postSp = null;
        a.standBy = false;
        a.guard = 0;
        a.place(...line[i], 0);
        a.face = a.pface = Math.atan2(mx - a.pos.x, mz - a.pos.z);
        a.root.visible = true;
        a.stop(0.05);
        eyesOn(a, () => P);
      });
      // A place for a camera: on the sand, off the rocks and the body, and with nobody standing in it or in front of it on the way to `to` (bar `skip`).
      const camOk = (x, z, to, skip = []) =>
        free(x, z, 0.8) &&
        offHim(x, z) > 1.0 &&
        [P, ...G.allies].every((o) => {
          if (skip.includes(o)) return true;
          const px = o.pos.x,
            pz = o.pos.z;
          if (Math.hypot(px - x, pz - z) < 1.2) return false;
          const vx = to[0] - x,
            vz = to[1] - z,
            l2 = vx * vx + vz * vz || 1,
            t = ((px - x) * vx + (pz - z) * vz) / l2;
          return t <= 0.05 || t >= 0.85 || Math.abs((px - x) * vz - (pz - z) * vx) / Math.sqrt(l2) > 0.7;
        });
      // 1. From beyond the body, to one side of it: him standing over it, heaving for breath, looking down at it, and the three behind him.
      // (On a phone held upright the frame is narrow: it is aimed nearer him, so that he is all in it and the body runs off the far side.
      // It was from square to the side, and since the last blow is seen from there too, the cut was a jump.)
      {
        const w = tall ? 0.46 : 0.5,
          cx = lerp(M0[0], mx, w),
          cz = lerp(M0[1], mz, w),
          vx = mx - M0[0],
          vz = mz - M0[1],
          vl = Math.hypot(vx, vz) || 1,
          px = -vz / vl,
          pz = vx / vl,
          lens = tall ? 1.3 : 0.85;
        // (none of the three straight behind him, where the two of them made one figure)
        const apart = (x, z) => {
          const a = Math.atan2(M0[0] - x, M0[1] - z);
          return three().every((o) => Math.abs(wrap(Math.atan2(o.pos.x - x, o.pos.z - z) - a)) > 0.15);
        };
        // (nor one of them cut in half by the edge of the picture, on an upright phone, and nobody else in it)
        const edge = Math.atan(Math.tan(((tall ? 66 : 54) * lens * PI) / 360) * (innerWidth / innerHeight)),
          cutOff = (x, z) => {
            const a = Math.atan2(cx - x, cz - z);
            let whole = 0,
              cut = 0;
            for (const o of three()) {
              const q = Math.abs(wrap(Math.atan2(o.pos.x - x, o.pos.z - z) - a));
              if (q < edge - 0.1) whole++;
              else if (q < edge + 0.1) cut++;
            }
            return cut * 0.5 + (whole ? 0 : 0.4);
          };
        // (the side the last blow was seen from, so that the two of them do not change places; then clear of the three; then no rock before it)
        const list = [];
        for (const s of [-onSide, onSide])
          (tall ? [4.0, 3.4, 4.8] : [3.4, 2.8, 4.2]).forEach((R, i) =>
            [2.4, 1.8, 3, 1.2, 0.6, 0, -0.6, -1.2].forEach((k, j) => {
              const x = cx + px * R * s + (vx / vl) * k,
                z = cz + pz * R * s + (vz / vl) * k;
              if (camOk(x, z, [cx, cz], [P]))
                list.push({
                  at: [x, z],
                  cost: (s === onSide ? 2 : 0) + (apart(x, z) ? 0 : 1) + cutOff(x, z) + i * 0.1 + j * 0.03,
                });
            }),
          ); // (p: to the corporal's right as he faces the body)
        list.sort((a, b) => a.cost - b.cost);
        const c = (list.find(({ at }) => !rockIn(...at, [cx, cz])) || list[0])?.at || [
          cx - onSide * px * 4.2,
          cz - onSide * pz * 4.2,
        ];
        const look = [cx, L.height(cx, cz) + 0.72, cz],
          cy = Math.max(L.height(...c), look[1] - 0.72) + 1.2;
        cam.shot([c[0], cy, c[1]], look, 0, { lens });
        cam.shot([c[0] + (cx - c[0]) * 0.07, cy - 0.03, c[1] + (cz - c[1]) * 0.07], look, 6, { lens });
      }
      await d.wait(3.4);
      // 2. (Owner, 19 Dec 2026, sixth batch: the close shot of a copper cup on the sand by the blade stood here; "just cheesy, cut that".
      // It is gone, and the cup with it; then the one on his belt too, 19 Dec 2026, "just corny".)
      // 3. From ahead of him, on his way back: he turns from the body and walks, slowly, the camera going before him and the body on
      // the sand behind him. (The camera keeps its place from him in the world, not from his facing, so it stands still while he turns.)
      const way = Math.atan2(ux, uz),
        lx = Math.cos(way),
        lz = -Math.sin(way),
        past = () => (P.pos.x - LC[0]) * ux + (P.pos.z - LC[1]) * uz; // (past: how far he is beyond their line)
      G.beat = 'walks';
      L.wash.still(false);
      {
        let side = 1;
        for (const s of [1, -1])
          if (
            [0, 2].every((k) =>
              camOk(
                M0[0] + ux * (k + 3.4) + lx * 1.1 * s,
                M0[1] + uz * (k + 3.4) + lz * 1.1 * s,
                [M0[0] + ux * k, M0[1] + uz * k],
                [P],
              ),
            )
          ) {
            side = s;
            break;
          }
        cam.follow(
          P,
          [ux * 3.4 + lx * 1.1 * side, 1.5, uz * 3.4 + lz * 1.1 * side],
          [lx * 0.3 * side - ux * 1.3, 1.05, lz * 0.3 * side - uz * 1.3],
          { lens: 0.8 },
        );
      }
      await d.wait(0.6);
      P.lookP = 0.15;
      P.stepRound = true;
      await turnTo(d, P, way, 0.9);
      P.stepRound = false;
      P.lookP = 0.08;
      P.walk = { x: M0[0] + ux * 9, z: M0[1] + uz * 9, sp: 1.1 };
      {
        const tw = G.time;
        await d.until(() => G.time - tw > 2.4 || past() > -1.3);
      }
      // 4. From up the bed beyond their line, low: he comes on through it toward us, the body small on the sand behind him; their
      // heads go round with him as he passes, and then they turn and come after, a few steps behind.
      G.beat = 'passes';
      {
        let c = null;
        for (const s of [1.3, -1.3, 2.2, -2.2, 0.5]) {
          const x = LC[0] + ux * 4.8 + lx * s,
            z = LC[1] + uz * 4.8 + lz * s;
          if (!c && free(x, z, 0.8)) c = [x, z];
        }
        c ||= [LC[0] + ux * 4.8 + lx * 1.3, LC[1] + uz * 4.8 + lz * 1.3];
        cam.hold([c[0], L.height(...c) + 1.1, c[1]], [LC[0], L.height(...LC) + 1.15, LC[1]], {
          lens: tall ? 0.95 : 0.8,
          hand: 0.003,
        });
      }
      {
        const tw = G.time;
        await d.until(() => past() > 0.9 || G.time - tw > 4);
      }
      three().forEach((a, i) => {
        const k = [-1.4, 1.3, 0.2][i];
        d.wait(0.25 + i * 0.3)
          .then(() => {
            a.stepRound = true;
            return turnTo(d, a, way, 0.6);
          })
          .then(() => {
            a.stepRound = false;
            a.layer = null;
            return runTo(d, a, LC[0] + ux * (0.6 - i * 0.5) + lx * k, LC[1] + uz * (0.6 - i * 0.5) + lz * k, 1.15, 5);
          })
          .then(
            () => {
              a.vel.set(0, 0, 0);
            },
            () => {},
          );
      });
      {
        const tw = G.time;
        await d.until(() => past() > 2.7 || G.time - tw > 2.6);
      }

      // ---- 'walkback': at the wagons. Past the boy's shoulder and the old man, far down the bed and small, the corporal coming with
      // the three behind him. The old man, to the boy: he knew that one. The wind drops. And on the shot along the wagon's side he
      // goes on, and is stopped in the middle of a word. (The director wrote all of it for the frame along the wagon's side; that
      // frame looks north, away from the narrows, so the first line has a frame of its own that looks south.)
      G.beat = 'walkback';
      for (const a of three()) {
        a.stepRound = false;
        a.layer = null;
      }
      delete P.layer;
      P.lookP = P.lookY = 0;
      P.walk = null;
      {
        const W0 = [bedX(MK[1] - 4.4), MK[1] - 4.4];
        P.place(...wa(...W0), Math.atan2(MK[0] - W0[0], 4.4));
        P.state = 'loco';
        P.stop(0.05);
        P.walk = { x: WASH.x + MK[0], z: WASH.z + MK[1], sp: 1.1 };
        behind().forEach(([x, z], i) => {
          const a = three()[i];
          a.place(x - 0.25, z - 2.5, 0);
          a.stop(0.05);
          runTo(d, a, x, z, 0.72, 8).then(
            () => {
              a.vel.set(0, 0, 0);
            },
            () => {},
          );
        });
      }
      Co.setMode('cine');
      Co.layer = null;
      Co.mood = 0.55;
      Co.place(...wa(...KN), 0);
      Co.face = Co.angleTo(drover);
      Co.play(C(0.1, [0, PZ.kneelBy]), 0.01);
      for (const e of G.enemies) if (e.dead && e !== one) e.setVisible(false); // (the bend's dead are not in this one's way)
      {
        const c = wa(tall ? 10.3 : 9.6, tall ? 19.6 : 19.4),
          cy = L.height(...c) + 1.25,
          [px, pz] = wa(bedX(MK[1] - 2.2), MK[1] - 2.2),
          bP = Math.atan2(px - c[0], pz - c[1]),
          bC = Math.atan2(Co.pos.x - c[0], Co.pos.z - c[1]),
          b = bP + wrap(bC - bP) * (tall ? 0.3 : 0.5),
          far = Math.hypot(px - c[0], pz - c[1]);
        cam.hold(
          [c[0], cy, c[1]],
          [
            c[0] + Math.sin(b) * 20,
            cy + (L.height(px, pz) + 1.1 - cy) * (20 / far) - (tall ? 0.9 : 0.35),
            c[1] + Math.cos(b) * 20,
          ],
          { lens: tall ? 0.6 : 0.45, hand: 0.003 },
        );
      }
      let dlk = true; // (his head's turn to the boy stops writing when the next one starts)
      drover.live = { k: 0.8, seed: 2 };
      {
        const y1 = clamp(wrap(drover.angleTo(P) - drover.face), -0.9, 0.9);
        drover.lookY = y1 * 0.6;
        /* (behind the cut: his head is already round to them) */ d.wait(2.2)
          .then(() => {
            const y0 = drover.lookY,
              y2 = clamp(wrap(drover.angleTo(Co) - drover.face), -0.9, 0.9);
            return d.tween(0.7, (u) => {
              if (dlk) drover.lookY = lerp(y0, y2, sm(u));
            });
          })
          .catch(() => {});
      }
      await d.wait(1.2);
      await passes(d, [['Drover', 'That one. ...I knew him. He sold water at the far wells.']]);
      SFX.amb('wind', 0.1, 2.5);
      L.wash.still(true); // the wind drops, and nobody remarks on it (owner, 19 Dec 2026: with it out altogether "it feels like something's broken". Down to a third, over a couple of seconds, and never to nothing)
      witness();
      P.walk = null;
      P.place(...wa(...MK), Math.atan2(...bedT(MK[1])));
      P.stop(0.05);
      behind().forEach(([x, z], i) => {
        const a = three()[i];
        a.place(x, z, P.face);
        a.stop(0.05);
      }); // (behind the cut: on their marks, out of this frame)
      dlk = false;
      {
        const y0 = drover.lookY;
        d.tween(0.5, (u) => {
          drover.lookY = y0 * (1 - sm(u));
        }).catch(() => {});
      }
      ui.say('Drover', 'In the spring he was dying. Now he—', 9);
      await d.wait(3.0); // (owner, 19 Dec 2026: "He couldn't lift his own cup." cut with the cup; draft)
      {
        const j = G.prop(javelinMesh()),
          end = restOf(chest(), from),
          pv = new T.Vector3(),
          nx = new T.Vector3(),
          at = (u, v) => v.lerpVectors(from, end, u).setY(lerp(from.y, end.y, u) + Math.sin(PI * u) * 0.4);
        at(0, j.position);
        G.beat = 'throw';
        SFX.swing(1.15);
        await d.tween(from.distanceTo(end) / 19, (u) => {
          at(u, pv);
          at(u + 0.02, nx);
          j.position.copy(pv);
          j.lookAt(nx);
        });
        ui.hideDialogue();
        G.beat = 'hit';
        Co.mood = 1; // (and so it stays, till they have him over the dune)
        SFX.pierce();
        G.shake = Math.max(G.shake, 0.12);
        const c = strike(j, from);
        blood(c, jDir, 3, true);
        // (owner, 16 Dec 2026: blood spray on the hit) a spray back out of the wound toward the thrower, and then a few weakening spurts
        // that follow his chest down as he slumps
        // (more, 16 Dec 2026, owner: "more blood for that scene") a second burst out the back, longer spurts, and a pool spreading under him
        if (opts.blood) {
          const out = jDir.clone().negate();
          FX.blood.emit(c, 48, 3.0, 0x5e0a0e, 1.2, { vx: out.x * 2.4, vz: out.z * 2.4, up: 1.8, spread: 0.06 });
          FX.gouts.emit(c, 12, 1.9, 0x5e0a0e, 1.2, { vx: out.x * 1.9, vz: out.z * 1.9, up: 1.6, spread: 0.05 });
          FX.blood.emit(c, 30, 2.4, 0x5e0a0e, 1.0, { vx: jDir.x * 2.6, vz: jDir.z * 2.6, up: 1.2, spread: 0.05 });
          FX.gouts.emit(c, 6, 1.6, 0x5e0a0e, 1.0, { vx: jDir.x * 2.0, vz: jDir.z * 2.0, up: 1.0, spread: 0.04 });
          FX.stains.add(drover.pos.x + out.x * 0.35, drover.pos.z + out.z * 0.35, 0.62, 600, 6);
          FX.stains.add(
            drover.pos.x + out.x * 0.75 + out.z * 0.2,
            drover.pos.z + out.z * 0.75 - out.x * 0.2,
            0.34,
            600,
            4.5,
          );
          let t = 0,
            n = 0;
          const wound = new T.Vector3(),
            spurt = d.every((dt) => {
              t += dt;
              if (t < 0.24 + n * 0.32) return;
              if (++n > 7) {
                spurt();
                return;
              }
              drover.rig.J.chest.getWorldPosition(wound);
              const k = 1 - n * 0.11;
              FX.blood.emit(wound, Math.round(16 * k), 1.2, 0x5e0a0e, 0.9, {
                vx: out.x * 1.8 * k,
                vz: out.z * 1.8 * k,
                up: 1.4 * k,
                spread: 0.03,
              });
              FX.gouts.emit(wound, 3, 0.7, 0x5e0a0e, 0.9, {
                vx: out.x * 1.3 * k,
                vz: out.z * 1.3 * k,
                up: 1.1 * k,
                spread: 0.02,
              });
            });
        }
        drover.play(
          C(
            1.5,
            [
              0.07,
              pose({ spine: [-0.22], chest: [-0.14], neck: [-0.42], shL: [-0.5, 0, 0.5], shR: [-0.5, 0, -0.5] }, SITS),
              'o',
            ],
            [0.3, pose({ spine: [-0.1], neck: [-0.15] }, SITS)],
            [1.5, HURT],
          ),
          0.04,
        );
        // (owner, 20 Dec 2026: "ideally the driver doesn't just die right away when he's speared... have him looking down and make him pant
        // or subtle movements in the moments after but by the time we're fighting the veiled he can go still". He slumped dead in a second
        // and a half. Now he is bent over the shaft, breathing hard; his head comes up a little to the boy when the boy kneels by him; and
        // as the boy is dragged off he sags, and is still: before the rumble.)
        d.wait(0.3)
          .then(() =>
            d.tween(0.8, (u) => {
              drover.pant = 0.85 * sm(u);
            }),
          )
          .catch(() => {});
      }
      {
        let k = 0;
        Co.layer = function (c) {
          const o = this._flinch || (this._flinch = new Float32Array(c.length));
          o.set(c);
          o[JI.spine * 3] -= 0.16 * k;
          o[JI.neck * 3] -= 0.12 * k;
          o[JI.shL * 3] -= 0.5 * k;
          return o;
        };
        await d.tween(0.16, (u) => {
          k = u;
        });
        await d.tween(0.9, (u) => {
          k = 1 - 0.6 * sm(u);
        });
        await d.wait(1.84);
        Co.layer = null;
      } // held: the boy starts back, and nobody else moves
      // Who threw it: up on the lip of the bank, in red, his arm still out after it. He looks at what he did, and steps back out of sight.
      G.beat = 'thrower';
      const th = new Extra(TYPES.skirmisher.look, ...wa(...lip.at), 0, { scale: 0.96 });
      th.unbound = true;
      th.yoff = lip.h;
      th.rig.wTip.parent.visible = false;
      th.face = th.angleTo(drover);
      th.play(C(1.2, [0, PZ.jf], [0.35, PZ.jf], [1.2, pose({ shR: [0.1, 0, -0.2], elR: [-0.3] }, PZ.jf)]), 0.001);
      th.animate(0.02, G.time);
      {
        const dx = from.x - AN[0],
          dz = from.z - AN[1],
          l = Math.hypot(dx, dz),
          c = [AN[0] + (dx / l) * 2.6 - (dz / l) * 0.8, AN[1] + (dz / l) * 2.6 + (dx / l) * 0.8];
        cam.hold([c[0], L.height(...c) + 1.9, c[1]], [from.x, from.y - 0.55, from.z], { lens: 0.45, hand: 0.003 });
      }
      await d.wait(1.3);
      th.stop(0.35);
      await d.wait(0.35);
      {
        const b = th.angleTo(drover) + PI,
          x0 = th.pos.x,
          z0 = th.pos.z;
        await d.tween(1.1, (u) => {
          th.pos.x = x0 + Math.sin(b) * 1.6 * u;
          th.pos.z = z0 + Math.cos(b) * 1.6 * u;
          th.yoff = lip.h * (1 - u * 0.2) - u * u * 1.9;
        });
      }
      th.setVisible(false);

      // ---- the boy is taken (owner, 19 Dec 2026: the ropes "should be a Chekhov's gun where they actually get used"). By now the rope
      // has been on the corporal and the squad all through the bend's fight, and has been broken every time. On his knees by the old
      // man the boy hears it before anyone sees it: a whirring. Up the wash behind him, by the overturned wagon where the drivers'
      // tracks go out, two tallymen have stood up from the low rocks with their loops going round over their heads. The loops drop
      // over him, his buckler comes off his arm, and he is pulled off his knees. And the corporal and the three are thirty metres
      // off down the narrows, where the pale one took them.
      G.beat = 'kneels';
      tk = FROM.map(([x, z], i) => {
        const e = tally(new Extra(TYPES.tallyman.look, ...wa(x, z), 0, { scale: 1 }));
        e.unbound = true;
        e.face = Math.atan2(KN[0] - x, KN[1] - z);
        e.watch = null;
        e.lookY = 0;
        e.whirl = whirlOf(e);
        e.whirl.visible = e.hank.held = true;
        e.whirl.begin(i ? 1.23 : 1); // (the one of them half a turn after the other)
        e.play(C(0.1, [0, PZ.swings]), 0.01);
        e.setVisible(false);
        return e;
      });
      const whirl = d.every((dt) => {
        for (const e of tk) if (e.whirl.visible) e.whirl.spin(dt);
      });
      Co.place(...wa(...KN), 0);
      Co.face = Co.angleTo(drover);
      Co.play(C(0.1, [0, KNEEL]), 0.01);
      {
        const y1 = clamp(wrap(drover.angleTo(Co) - drover.face), -0.9, 0.9) * 0.5;
        d.tween(1.4, (u) => {
          const k = sm(u);
          drover.lookY = y1 * k;
          drover.lookP = -0.22 * k;
          drover.pant = 0.85 - 0.25 * k;
        }).catch(() => {});
      } // (the old man's head comes up a little, to him; his breath is going)
      let hy = 0,
        hp = 0.25,
        lean = 0;
      Co.layer = function (c) {
        const o = this._hl || (this._hl = new Float32Array(c.length));
        o.set(c);
        o[JI.neck * 3 + 1] += hy;
        o[JI.neck * 3] += hp;
        o[JI.spine * 3] += lean;
        return o;
      };
      const mid = () => [(tk[0].pos.x + tk[1].pos.x) / 2, (tk[0].pos.z + tk[1].pos.z) / 2],
        whir = () => {
          let n = 0;
          return d.every(() => {
            if (G.time > n) {
              n = G.time + 0.21;
              SFX.swing(0.42);
            }
          });
        };
      // 1. from the old man's other side and in front of him: the boy's face, the dead man low in the near frame. Held. A whirring comes
      // in over it, and the boy's head comes up, and round to the north.
      {
        const gy = L.height(...wa(...KN)),
          c = wa(SIT[0] + p[0] * 1.3 + bx * 1.9, SIT[1] + p[1] * 1.3 + bz * 1.9);
        cam.hold([c[0], gy + 1.15, c[1]], eye(Co, 0.85), { lens: tall ? 1.05 : 0.8 });
      }
      SFX.amb('wind', 0.4, 2);
      await d.wait(1.6);
      const wh = whir();
      await d.wait(0.9);
      {
        const [mx2, mz2] = wa((FROM[0][0] + FROM[1][0]) / 2, (FROM[0][1] + FROM[1][1]) / 2),
          y1 = clamp(wrap(Math.atan2(mx2 - Co.pos.x, mz2 - Co.pos.z) - Co.face), -1.1, 1.1);
        await d.tween(0.5, (u) => {
          const k = sm(u);
          hy = y1 * k;
          hp = lerp(0.25, -0.1, k);
        });
      }
      await d.wait(0.3);
      // 2. past his head, up the wash, on a long lens: the two of them standing up out of the rocks with their loops going round.
      G.beat = 'whirl';
      for (const e of tk) {
        e.setVisible(true);
        e.play(C(0.45, [0, pose({ spine: [0.3], neck: [-0.3] }, PZ.kneel)], [0.45, PZ.swings]), 0.01); // (their eyes on the boy from the first)
      }
      {
        const [mx2, mz2] = mid(),
          vx0 = mx2 - Co.pos.x,
          vz0 = mz2 - Co.pos.z,
          l = Math.hypot(vx0, vz0),
          vx = vx0 / l,
          vz = vz0 / l,
          [wx, wz] = wa(...WAGONS[1]);
        const c = [1, -1]
          .map((s) => [Co.pos.x - vx * 0.75 + vz * 0.34 * s, Co.pos.z - vz * 0.75 - vx * 0.34 * s])
          .sort((a, b) => Math.hypot(b[0] - wx, b[1] - wz) - Math.hypot(a[0] - wx, a[1] - wz))[0]; // (the side away from the wagon, close behind his head: it is in the near frame)
        cam.hold([c[0], L.height(...c) + 1.0, c[1]], [mx2, L.height(mx2, mz2) + (tall ? 1.9 : 1.5), mz2], {
          lens: tall ? 1.15 : 0.48,
          hand: 0.004,
        });
      }
      await d.wait(1.9);
      // 3. low on the sand beside the boy: the loops come down over him, draw tight round his arms, and he is pulled off his knees and out of the frame
      G.beat = 'roped';
      wh();
      for (const e of tk) {
        e.play(C(0.8, [0.1, PZ.casts], [0.42, PZ.casts], [0.8, PZ.tow]), 0.02);
      }
      const hb = new T.Vector3(),
        chestOf = (c, v) => {
          c.root.updateMatrixWorld(true);
          return c.rig.J.chest.getWorldPosition(v);
        };
      const upAt = tk.map(() => new T.Vector3()),
        rope = tk.map((e) => G.prop(lineOf(e))),
        ring = loopOf(0.25, 0.03);
      ring.position.set(0, 0.04, 0);
      rope.forEach((r, i) => r.after(tk[i].whirl, upAt[i]));
      ring.visible = false;
      Co.rig.breast.add(ring); // (the loop round him, over his arms)
      const tie = (i, u = 1) => {
        chestOf(Co, hb);
        if (u < 1) {
          rope[i].fly(u, upAt[i], hb.x, hb.y, hb.z);
          return;
        }
        const a = Math.atan2(tk[i].pos.x - hb.x, tk[i].pos.z - hb.z);
        hb.x += Math.sin(a) * 0.25;
        hb.z += Math.cos(a) * 0.25;
        rope[i].taut(hb, 0.13);
      }; // (from the hand it is in to the ring round him, on the side he is pulled from)
      const WAYS = WAYL.map(([x, z]) => wa(x, z));
      let leg = 0,
        gone = false;
      const trail = []; // (trail: the way their middle has gone; the boy is dragged along it)
      let slack = 0;
      {
        const [mx2, mz2] = mid(),
          vx0 = mx2 - Co.pos.x,
          vz0 = mz2 - Co.pos.z,
          l = Math.hypot(vx0, vz0),
          vx = vx0 / l,
          vz = vz0 / l,
          gy = L.height(Co.pos.x, Co.pos.z),
          [wx, wz] = wa(...WAGONS[1]);
        const c = [1, -1]
          .map((s) => [Co.pos.x + vz * 2.1 * s + vx * 2.6, Co.pos.z - vx * 2.1 * s + vz * 2.6])
          .sort((a, b) => Math.hypot(b[0] - wx, b[1] - wz) - Math.hypot(a[0] - wx, a[1] - wz))[0]; // (side on to the pull, from the side away from the wagon)
        cam.hold(
          [c[0], Math.max(L.height(...c), gy) + 1.8, c[1]],
          [Co.pos.x + vx * 0.5, gy + 0.72, Co.pos.z + vz * 0.5],
          { lens: tall ? 1.15 : 0.9 },
        ); // (and from above head height: the two lines are seen running out from him across the sand; from low they crossed his chest like a pole)
        // (from down the pull, three-quarters on to him: side on and low, a barrel filled a third of an upright frame and his face was not seen)
        SFX.swing(0.6);
        await d.tween(0.5, (u) => {
          tie(0, u);
          tie(1, Math.max(0, u * 1.15 - 0.15));
        });
        tie(0);
        tie(1);
        SFX.stick();
        G.shake = Math.max(G.shake, 0.12);
        ring.visible = true;
        Co.snared = 1;
        hy = 0;
        hp = -0.2; // (snared: his arms pinned under it, Char.apply)
        const s = d.every(() => {
          tie(0);
          tie(1);
        });
        await d.wait(0.5);
        ui.say('Corin', 'Corp—', 0.9);
        Co.rig.unshield();
        dropBuckler(); // (his buckler off his arm, and on the sand where he knelt)
        Co.stop(0.12);
        await d.tween(0.55, (u) => {
          lean = -0.35 * u;
          const k = 7.5 * u * (2 - u);
          Co.vel.set(vx * k, 0, vz * k);
        });
        s();
        for (let i = 0, n = Math.ceil(Math.hypot(mx2 - Co.pos.x, mz2 - Co.pos.z) / 0.25); i <= n; i++)
          trail.push([lerp(Co.pos.x, mx2, i / n), lerp(Co.pos.z, mz2, i / n)]);
        slack = Math.hypot(mx2 - Co.pos.x, mz2 - Co.pos.z);
      }
      ui.hideDialogue();
      // And off with him: the two turn, the lines over their shoulders, and go north up the drivers' tracks; he is dragged along the
      // way their middle has gone (`trail`), hauled in hand over hand at first.
      // a place on their way, `m` metres along it from its start, and which way it runs there
      const onWay = (m) => {
        let i = 0,
          x = WAYS[0][0],
          z = WAYS[0][1],
          left = m,
          wx = WAYS[1][0] - x,
          wz = WAYS[1][1] - z;
        {
          const l = Math.hypot(wx, wz) || 1;
          wx /= l;
          wz /= l;
        }
        while (left > 0 && WAYS[i + 1]) {
          const q = WAYS[i + 1],
            l = Math.hypot(q[0] - x, q[1] - z) || 1;
          wx = (q[0] - x) / l;
          wz = (q[1] - z) / l;
          if (l >= left) {
            x += wx * left;
            z += wz * left;
            left = 0;
          } else {
            left -= l;
            x = q[0];
            z = q[1];
            i++;
          }
        }
        return { x, z, ux: wx, uz: wz, leg: Math.min(i + 1, WAYS.length - 1) };
      };
      setHaul = (m) => {
        if (gone) return;
        const o = onWay(m),
          f = Math.atan2(o.ux, o.uz);
        tk.forEach((e, k) => {
          const s = k ? 0.65 : -0.65;
          e.place(o.x - o.uz * s, o.z + o.ux * s, f);
          e.to = null;
        });
        Co.place(o.x - o.ux * 2.6, o.z - o.uz * 2.6, f);
        trail.length = 0;
        for (let q = 0; q <= 10; q++) trail.push([lerp(Co.pos.x, o.x, q / 10), lerp(Co.pos.z, o.z, q / 10)]);
        slack = 2.6;
        leg = o.leg;
      };
      whirl();
      Co.unbound = true;
      Co.layer = function (c) {
        const o = this._hl || (this._hl = new Float32Array(c.length));
        o.set(c);
        o[JI.spine * 3] -= 0.2;
        return o;
      }; // (unbound: the dune is off the walkable bed)
      for (const e of tk) {
        e.stop(0.3);
        e.hank.held = false;
        e.work = { kind: 'haul', t0: G.time };
      } // (round, the line over the shoulder, and off with him)
      const tick = d.every((dt) => {
        if (gone) return;
        const [hx, hz] = mid(),
          [tx, tz] = WAYS[leg];
        let vx = tx - hx,
          vz = tz - hz;
        const l = Math.hypot(vx, vz) || 1;
        vx /= l;
        vz /= l;
        if (l < 1.2 && leg < WAYS.length - 1) leg++;
        tk.forEach((e, i) => {
          const s = i ? 0.65 : -0.65;
          e.go(tx - vz * s, tz + vx * s, haul.sp);
        });
        {
          const q = trail[trail.length - 1];
          if (Math.hypot(hx - q[0], hz - q[1]) > 0.25) trail.push([hx, hz]);
        }
        slack = Math.max(2.6, slack - dt * 2.4); // (hauled in hand over hand at first: they roped him from well off)
        let px = hx,
          pz = hz,
          back = slack;
        for (let i = trail.length - 1; i >= 0 && back > 0; i--) {
          const sl = Math.hypot(trail[i][0] - px, trail[i][1] - pz);
          if (sl >= back) {
            const q = back / sl;
            px += (trail[i][0] - px) * q;
            pz += (trail[i][1] - pz) * q;
            back = 0;
          } else {
            back -= sl;
            px = trail[i][0];
            pz = trail[i][1];
          }
        }
        const cx = px - Co.pos.x,
          cz = pz - Co.pos.z,
          cl = Math.hypot(cx, cz),
          cs = Math.min(haul.sp + 2.6, cl * 2.4);
        if (cl > 0.05) Co.vel.set((cx / cl) * cs, 0, (cz / cl) * cs);
        else Co.vel.set(0, 0, 0);
        Co.face = Math.atan2(hx - Co.pos.x, hz - Co.pos.z);
        tie(0);
        tie(1);
        if (hz - WASH.z > 64) endHaul(); // over the dune, and gone
      });
      endHaul = () => {
        if (gone) return;
        gone = true;
        tick();
        for (const e of tk) {
          e.to = null;
          e.vel.set(0, 0, 0);
          e.setVisible(false);
        }
        for (const r of rope) r.visible = false;
        Co.vel.set(0, 0, 0);
        lose();
      };
      haul.sp = 2.6;

      // ---- 'dragged': from behind the corporal, far down the narrows, on a long lens: the wagons, small, and the boy going away
      // north between the two. "Corporal!" He runs, and the three after him.
      G.beat = 'dragged';
      {
        const f = Math.atan2(Co.pos.x - P.pos.x, Co.pos.z - P.pos.z),
          fx = Math.sin(f),
          fz = Math.cos(f),
          gy = L.height(P.pos.x, P.pos.z),
          bk = 4.5,
          sd = tall ? 0.36 : 0.95;
        P.face = f;
        P.pface = f;
        P.lookY = P.lookP = 0;
        for (const a of three()) a.face = a.pface = a.angleTo(Co);
        let c = null;
        for (const s of [1, -1]) {
          const x = P.pos.x - fx * bk + fz * sd * s,
            z = P.pos.z - fz * bk - fx * sd * s;
          if (
            !c &&
            !rockIn(x, z, [Co.pos.x, Co.pos.z]) &&
            three().every((a) => Math.hypot(a.pos.x - x, a.pos.z - z) > 0.9)
          )
            c = [x, z];
        }
        c ||= [P.pos.x - fx * bk + fz * sd, P.pos.z - fz * bk - fx * sd];
        const [hx, hz] = mid(),
          ln = tall ? 0.35 : 0.28;
        cam.hold([c[0], gy + 2.1, c[1]], [Co.pos.x, L.height(Co.pos.x, Co.pos.z) + 0.9, Co.pos.z], {
          lens: ln,
          hand: 0.005,
        });
        cam.shot(
          [c[0], gy + 2.1, c[1]],
          [lerp(Co.pos.x, hx, 0.6), L.height(hx, hz) + 1.0, lerp(Co.pos.z, hz, 0.6)],
          2.6,
          { lens: ln, hand: 0.005 },
        );
      }
      {
        const y0 = drover.lookY,
          p0 = drover.lookP,
          a0 = drover.pant || 0;
        drover.play(C(3.2, [0, HURT], [3.2, PZ.sitDead, 'i']), 0.4); // the old man, small by the wagons: his hand falls from the wound, his head goes down, and he is still
        d.tween(3.2, (u) => {
          const k = sm(u);
          drover.lookY = y0 * (1 - k);
          drover.lookP = p0 * (1 - k);
          drover.pant = a0 * (1 - k);
          if (u > 0.45) drover.lids = 1;
        }).then(
          () => {
            drover.pant = 0;
            drover.lookY = drover.lookP = 0;
          },
          () => {},
        );
      }
      await d.wait(0.6);
      ui.say('Corin', 'Corporal!', 1.4);
      await d.wait(1.3);
      const tR = bedT(MK[1]),
        RT = wa(MK[0] + tR[0] * RUN, MK[1] + tR[1] * RUN),
        wayN = Math.atan2(tR[0], tR[1]);
      P.walk = { x: RT[0], z: RT[1], sp: 5.4 };
      three().forEach((a) => {
        runTo(d, a, a.pos.x + tR[0] * RUN, a.pos.z + tR[1] * RUN, 5.0, 3).then(
          () => {
            a.vel.set(0, 0, 0);
          },
          () => {},
        );
      });
      await d.wait(0.5);
      ui.hideDialogue();
      // ---- 'rumble': from up the bed ahead of him: he comes on at a run, the three behind him; and the ground shakes (grains hopping
      // on the sand, a rumble under it). He slows, and stops; his head goes round, and he turns. Behind them all, down the narrows,
      // the one he killed.
      G.beat = 'rumble';
      {
        let c = null;
        for (const s of [1.0, -1.0, 1.8, -1.8]) {
          const x = RT[0] + tR[0] * 3.6 + tR[1] * s,
            z = RT[1] + tR[1] * 3.6 - tR[0] * s;
          if (!c && free(x, z, 0.8)) c = [x, z];
        }
        c ||= [RT[0] + tR[0] * 3.6, RT[1] + tR[1] * 3.6];
        cam.hold([c[0], L.height(...c) + 1.15, c[1]], [RT[0], L.height(...RT) + 1.2, RT[1]], {
          lens: tall ? 0.95 : 0.8,
          hand: 0.006,
        });
      }
      const rum = SFX.quake(0.85, { at: 1.6, in: 1.1, lp: 240 }),
        tmp = new T.Vector3();
      let st = 0;
      const tremor = d.every((dt) => {
        st += dt;
        const I = clamp(st / 1.4, 0, 1);
        G.shake = Math.max(G.shake, 0.018 * I);
        for (let q = 55 * I * dt; q > 0; q -= 1) {
          if (q < 1 && Math.random() > q) break;
          const c =
              Math.random() < 0.5
                ? [mx, mz, 2.6]
                : [lerp(cam.pos.x, cam.look.x, 0.3), lerp(cam.pos.z, cam.look.z, 0.3), 3.0],
            a = rnd(0, PI * 2),
            r = Math.sqrt(Math.random()) * c[2],
            gx = c[0] + Math.cos(a) * r,
            gz = c[1] + Math.sin(a) * r;
          if (Math.hypot(gx - cam.pos.x, gz - cam.pos.z) < (G.beat === 'hand' ? 3 : 1.5)) continue; // (near the lens a grain was a black ball, as big as his fist)
          FX.grit.emit(tmp.set(gx, L.height(gx, gz) + 0.03, gz), 1, 0.12, 0x76664f, 0.4, {
            up: rnd(0.5, 1.3) * (0.4 + I * 0.6),
            spread: 0.02,
          });
        }
      });
      {
        const t1 = G.time;
        await d.until(() => !P.walk || Math.hypot(P.pos.x - RT[0], P.pos.z - RT[1]) < 0.4 || G.time - t1 > 2);
      }
      P.walk = null;
      P.stop(0.2);
      await d.wait(0.5); // he stops
      P.lookY = clamp(wrap(toBody() - P.face), -1.2, 1.2);
      await d.wait(0.7); // his head goes round to it
      P.stepRound = true;
      await turnTo(d, P, toBody(), 0.8);
      P.stepRound = false;
      P.lookY = 0;
      P.lookP = 0.05;
      for (const a of three()) {
        a.vel.set(0, 0, 0);
        a.stepRound = true;
        turnTo(d, a, Math.atan2(mx - a.pos.x, mz - a.pos.z), 0.6).then(
          () => {
            a.stepRound = false;
          },
          () => {},
        );
      }
      await d.wait(0.6);
      // His hand, his blade and his bare face, on the sand: the blade is whole, and the light comes up in it; and as the lens goes from the
      // one to the other his eye opens. (From before his face, low; each place is how far to his left and ahead of him, and the best of
      // them is the one with no rock or loose stone before it, and not up on a bank. From further round it was the top of his head. His
      // own blade: a copy of it was laid by his hand, when it was under him.)
      G.beat = 'hand';
      const half = V.rig.half;
      {
        const sf = Math.sin(V.face),
          cf = Math.cos(V.face),
          at = (l, a) => [V.pos.x + cf * l + sf * a, V.pos.z - sf * l + cf * a],
          to = at(0.03, tall ? 1.26 : 1.24),
          end = at(0.04, tall ? 1.2 : 1.14),
          gy = L.height(...to),
          up = tall ? 0.16 : 0.1;
        let c = null,
          bs = 1e9;
        (tall
          ? [
              [1.1, 1.6],
              [1.25, 1.4],
              [0.9, 1.8],
              [1.3, 1.2],
            ]
          : [
              [1.15, 1.5],
              [1.3, 1.42],
              [1.05, 1.75],
              [1.35, 1.25],
              [0.95, 1.85],
            ]
        ).forEach((q, i) => {
          const [x, z] = at(...q),
            sc =
              i * 0.1 +
              (free(x, z, 0.3) ? 0 : 4) +
              (stoneIn(x, z, to, 1.4) ? 1.5 : 0) +
              (rockIn(x, z, to, 1.2) ? 2 : 0) +
              Math.max(0, Math.abs(L.height(x, z) - gy) - 0.1) * 4;
          if (sc < bs) {
            bs = sc;
            c = [x, z];
          }
        });
        const y = Math.max(L.height(...c), gy) + (tall ? 0.5 : 0.33);
        // (an upright phone starts wide enough for all three: closer, his blade was out of the picture before it lit)
        cam.shot([c[0], y, c[1]], [to[0], gy + up, to[1]], 0, { lens: tall ? 0.98 : 0.63 });
        cam.shot([lerp(c[0], end[0], 0.08), y - 0.03, lerp(c[1], end[1], 0.08)], [end[0], gy + up, end[1]], 1.5, {
          lens: tall ? 0.9 : 0.5,
        });
        half.at = cam.pos;
        half.life = 0;
        FX.grit.clear();
      }
      // (his head and his sword hand are on the sand: this near, in soft sun, they did not look it)
      V.root.updateMatrixWorld(true);
      const under = [
        ['neck', 0.17, 0.8, 0.7],
        ['haR', -0.04, 0.42, 0.42],
      ].map(([j, y, w, h]) => {
        const m = G.prop(shadeOf(w, h)),
          at = V.rig.J[j].localToWorld(new T.Vector3(0, y, 0));
        L.lay(m, at.x, at.z, 0.012, V.face);
        m.material.opacity = 1.5;
        return m;
      });
      const held = V.rig.wTip.parent;
      held.rotation.z = -1.2; // (his sword turned over in his hand, its guard up off the sand: flat, the guard and the blade were one line from down here)
      await d.tween(1.5, (u) => {
        V.litK = kindle(Math.min(1, u * 1.3));
        half.life = 2.2 * sm(clamp((u - 0.45) / 0.35, 0, 1));
      });
      // And he is up: off his hands and onto his feet in a breath, in a burst of sand, turning to them as he comes.
      G.beat = 'rise';
      for (const m of under) m.visible = false;
      V.ward = false;
      V.maxHp = TYPES.veiled.hp * 1.2; // (he gets up as one of the rest: no ward, and RISE of this)
      const dust = V.pos.clone();
      {
        const c = lowCam(V, V.angleTo(P), [2.1, 1.9, 2.3, 1.65, 1.45, 1.25]); // (well round before him, on the side that is glass: from his side his face was an edge, and from further behind it looked up into his robe)
        // (an upright phone wider, and more on the middle of him: his legs were out of the picture)
        const on = tall ? [lerp(c.mid[0], V.pos.x, 0.5), c.gy + 0.45, lerp(c.mid[2], V.pos.z, 0.5)] : c.mid;
        cam.shot([c.at[0], c.cy, c.at[1]], on, 0, { lens: tall ? 1.02 : 0.85 });
        cam.shot(
          [c.at[0] + c.ax * 0.7, c.cy + 0.55, c.at[1] + c.az * 0.7],
          [V.pos.x, c.gy + 1.05 * V.scale, V.pos.z],
          0.9,
          { ease: 'out' },
        );
        dust.x -= c.ax * 0.7;
        dust.z -= c.az * 0.7;
      } // low on the sand by him, giving ground and rising with him
      V.upClip = CL.spring;
      V.upHop = 0.4;
      V.stay = 0.01;
      await d.until(() => V.state === 'rising');
      half.at = null;
      half.life = null;
      d.tween(0.25, (u) => {
        lieAlong(V, 1 - sm(u));
        held.rotation.z = -1.2 * (1 - sm(u));
      }).catch(() => {});
      tremor();
      rum(0.35);
      G.shake = Math.max(G.shake, 0.15);
      poof(dust, 0.75, 0.35); // (from behind him, and low: on an upright phone there was nothing to see but the cloud)
      FX.grit.emit(tmp.set(V.pos.x, V.pos.y + 0.2, V.pos.z), 16, 2.4, 0x8a6f4a, 0.9, { spread: 0.6, up: 1.6 }); // (a bigger cloud hid him)
      {
        const f0 = V.face,
          df = wrap(V.angleTo(P) - f0);
        d.wait(0.12)
          .then(() =>
            d.tween(0.36, (u) => {
              V.face = wrap(f0 + df * sm(u));
            }),
          )
          .catch(() => {});
      }
      d.wait(0.48).then(
        () => SFX.stick(),
        () => {},
      );
      await d.until(() => V.state !== 'rising');
      d.tween(1.2, (u) => {
        V.litK = 1 - u;
      }).catch(() => {});
      await d.wait(0.9);
      P.lookP = 0;
      P.calm = false;
      // (Behind the cut to the banks: he is turned north again, to the boy; the three stay turned to the one who got up.)
      P.face = P.pface = wayN;
    } else {
      // (a retry: the old man dead and the boy gone; the corporal where the ground stopped him, the three behind him, and behind them the one he cut down, on his feet)
      strike(G.prop(javelinMesh()), from);
      drover.play(C(0.1, [0, PZ.sitDead]), 0.01);
      drover.lids = 1;
      if (opts.blood) {
        FX.stains.add(drover.pos.x, drover.pos.z, 0.7, 600);
        FX.stains.add(drover.pos.x + bx * 0.5, drover.pos.z + bz * 0.5, 0.36, 600);
      }
      dropBuckler();
      lose();
      G.quiet = true;
      SFX.amb('wind', 0.5, 0.5);
      L.wash.still(false);
      const tR = bedT(MK[1]);
      P.place(...wa(MK[0] + tR[0] * RUN, MK[1] + tR[1] * RUN), Math.atan2(tR[0], tR[1]));
      P.state = 'loco';
      P.stop(0.05);
      one = G.spawn('lone', ...wa(bedX(-21.5), -21.5), { lives: 0 });
      one.rig.unveil();
      one.maxHp = TYPES.veiled.hp * 1.2;
      one.hp = one.maxHp * 0.62;
      one.hold = true;
      one.mineT = 1e9;
      one.face = one.angleTo(P);
      one.root.rotation.y = one.face;
      {
        const rag = cutVeil(one); // (where it came down)
        rag.fly(1, 1.5, 0.25);
        L.lay(rag, one.pos.x + 1.7, one.pos.z - 0.8, 0.014, 0.7);
      }
      behind().forEach(([x, z], i) => {
        const a = three()[i];
        a.rally();
        a.setMode('cine');
        a.post = null;
        a.place(x + tR[0] * RUN, z + tR[1] * RUN, 0);
        a.face = a.pface = a.angleTo(one);
        a.stop(0.05);
      });
      {
        const t = wa(MK[0] + tR[0] * (RUN + 3.4) + tR[1] * 1.0, MK[1] + tR[1] * (RUN + 3.4) - tR[0] * 1.0);
        cam.shot([t[0], L.height(...t) + 1.5, t[1]], eye(one, 1.2), 0, { lens: 0.8 });
      } // (from ahead of them, back down the narrows: the corporal near, the three, and him beyond)
      ui.fade(0, 0.7);
      await d.wait(1.2);
    }

    // ---- 'wall': and the rest come down. Up at one of them on a rock of the bank against the sky; then, from high behind the
    // squad looking north: six of them drop into the bed in a line across the narrows' mouth, shutting it; and beyond them, small,
    // on the face of the big dune, the boy going up the drivers' tracks between the two. The music comes in on the first shot of them.
    // (L.wash.rims: where one can stand up there. The west bank's places are the built ones; the east's are rocks on its face,
    // `east`. Each jumps to his own place in the line, if the jump is one of theirs: nine metres and a half at most, clear of the
    // rocks.) Most have nothing in their blades and fall once, a couple get up, and one has glass to the forearm. It can be won: the
    // boy is lost all the same. A retry starts here.
    G.beat = 'wall';
    G.seenCaravan = 4;
    G.freezeAI = true;
    one.hold = true;
    for (const a of three()) {
      a.vel.set(0, 0, 0);
      a.layer = null;
      a.stepRound = false;
      a.standBy = false;
      a.post = null;
      a.postSp = null;
      a.unbound = false;
      a.guard = 0;
      a.rig.wTip.parent.visible = true;
      if (a.mode === 'cine') a.setMode('battle');
    }
    const WL = [bedX(-5.9), -5.9],
      wt = bedT(WL[1]),
      RL = [0, 1, 0, 2, 0, 1],
      banks = [];
    {
      const used = new Set(),
        rims = L.wash.rims.filter((r) => r.at[1] > -11.5),
        JD = 9.6;
      const arc = (r, to) => {
        for (let k = 0.1; k < 0.95; k += 0.1) {
          const px = lerp(r.at[0], to[0], k),
            pz = lerp(r.at[1], to[1], k);
          if (L.wash.hl(px, pz) + r.h * (1 - k * k) + Math.sin(PI * k) * JUMP < L.wash.top(px, pz) + 0.15) return false;
        }
        return true;
      }; // (local; as wash.js tries its own)
      // Each place in the line gets a rock of its own: as many filled as can be, and then the shortest jumps. (Taking the nearest in
      // turn left one place with nothing; and the place nearest the east bank is under its rocks, too close for any of them, so the
      // line is tried a little further west until all six have one.)
      let got = null;
      for (const sh of [0, -0.5, -1.0, -1.5, 0.5]) {
        const tos = [-4.2, -2.5, -0.8, 0.8, 2.5, 4.2].map((s) => [WL[0] + wt[1] * (s + sh), WL[1] - wt[0] * (s + sh)]),
          ok = tos.map((to) => {
            const w = wa(...to);
            return (
              freeAt(...w, 0.5) && ![P, one, ...G.allies].some((f) => Math.hypot(f.pos.x - w[0], f.pos.z - w[1]) < 2.2)
            );
          });
        const cost = tos.map((to, i) =>
          rims.map((r) => {
            const l = Math.hypot(r.at[0] - to[0], r.at[1] - to[1]);
            return ok[i] && l > 2.5 && l < JD && arc(r, to) ? l : 0;
          }),
        ); // (0: not a jump of theirs)
        let best = null,
          bn = -1,
          bl = 1e9;
        const pick = [],
          go = (i, n, l) => {
            if (i === tos.length) {
              if (n > bn || (n === bn && l < bl)) {
                bn = n;
                bl = l;
                best = pick.slice();
              }
              return;
            }
            if (n + tos.length - i < bn) return;
            for (let k = 0; k < rims.length; k++)
              if (cost[i][k] && !used.has(k)) {
                used.add(k);
                pick[i] = k;
                go(i + 1, n + 1, l + cost[i][k]);
                used.delete(k);
              }
            pick[i] = -1;
            go(i + 1, n, l);
          };
        go(0, 0, 0);
        if (!got || bn > got.bn) got = { tos, cost, best, bn };
        if (bn === tos.length) break;
      }
      got.tos.forEach((to, i) => {
        const k = got.best[i];
        if (k < 0) return;
        const r = rims[k],
          w = wa(...to),
          l = got.cost[i][k];
        const e = G.spawn('veiled', ...wa(...r.at), {
          lives: RL[i],
          vault: { to: w, h: r.h, dur: l > 7 ? 0.9 : 0.78, arc: JUMP, stand: true },
        });
        e.hold = true;
        e.rim = { h: r.h, at: wa(...r.at), to: w, side: r.side };
        banks.push(e);
      });
    }
    const veiled = [one, ...banks];
    {
      const who = [P, ...three()],
        n = who.map(() => 0); // each goes for the nearest of the four to where he lands, two to a man at most
      for (const e of banks) {
        let b = 0,
          bd = 1e9;
        who.forEach((w, k) => {
          const l = Math.hypot(w.pos.x - e.rim.to[0], w.pos.z - e.rim.to[1]);
          if (n[k] < 2 && l < bd) {
            bd = l;
            b = k;
          }
        });
        n[b]++;
        if (b) e.mark = who[b];
      }
    }
    {
      const up = (e) => {
        const dx = P.pos.x - e.pos.x,
          dz = P.pos.z - e.pos.z,
          l = Math.hypot(dx, dz) || 1,
          ty = L.height(e.pos.x, e.pos.z) + e.rim.h + 1.2; // from down in the bed beside him, up at one of them against the sky
        let cx0 = 0,
          cz0 = 0,
          bs = -1e9;
        for (const k of [1.6, 3.0, 4.4])
          for (const m of [0.9, -0.9, 2.0, -2.0]) {
            const cx = P.pos.x + (dx / l) * k - (dz / l) * m,
              cz = P.pos.z + (dz / l) * k + (dx / l) * m,
              vx = e.pos.x - cx,
              vz = e.pos.z - cz,
              vl = Math.hypot(vx, vz) || 1; // clear of everyone standing in the bed
            let sc = -k * 0.3 - Math.abs(m) * 0.2;
            for (const o of [P, one, ...G.allies]) {
              const wx = o.pos.x - cx,
                wz = o.pos.z - cz,
                f = (wx * vx + wz * vz) / vl,
                side = Math.abs(wx * vz - wz * vx) / vl;
              if (Math.hypot(wx, wz) < 1.0) sc -= 20;
              else if (f > 0 && f < 7 && side < 1.3 + f * 0.25) sc -= 10 - f;
            }
            if (sc > bs) {
              bs = sc;
              cx0 = cx;
              cz0 = cz;
            }
          }
        cam.shot([cx0, L.height(cx0, cz0) + 1.0, cz0], [e.pos.x, ty, e.pos.z], 0, { lens: 0.75, hand: 0.004 });
      };
      const a = [...banks].sort((x, y) => y.rim.h + L.height(...y.rim.at) - x.rim.h - L.height(...x.rim.at))[0];
      playMusic('gait', { cross: 2, fade: 2.5, over: true });
      if (a) {
        up(a);
        await d.wait(1.5);
      }
    } // (the music on the first sight of them: owner, 20 Dec 2026, "showing them is justification for music". It came in as the first one landed)
    {
      let m = 0;
      for (let i = 1; i < WAYL.length && WAYL[i][1] < 50.5; i++)
        m += Math.hypot(WAYL[i][0] - WAYL[i - 1][0], WAYL[i][1] - WAYL[i - 1][1]);
      setHaul(m);
      haul.sp = 1.7;
    } // (behind the cut: the boy and the two on the dune's face, where the high shot has them; and slowly from here, the boy fighting it)
    {
      const c = wa(bedX(MK[1] - 7.5) - wt[1] * 0.6, MK[1] - 7.5),
        ly = L.height(...wa(...WL)),
        [tx, tz] = wa(WL[0] + wt[0] * 9, WL[1] + wt[1] * 9);
      cam.shot([c[0], ly + 7.2, c[1]], [tx, ly + 0.6, tz], 0, { lens: tall ? 1.0 : 0.9, hand: 0.003 });
    }
    banks.forEach((e, i) =>
      d.wait(0.5 + i * 0.22).then(
        () => {
          e.hold = false;
        },
        () => {},
      ),
    );
    await d.wait(3.3);
    give();
    cam.behind(Math.atan2(wt[0], wt[1]) + PI, 0);
    G.quiet = false;
    G.maxAtk = 3;
    one.hold = false;
    for (const e of veiled) e.cd = rnd(0.4, 1.4);
    ui.objective('Get Corin back');
    // The boy goes on up the dune and over it, in sight for ten seconds or so (sooner if the corporal could get near: he cannot be reached).
    {
      const tH = G.time,
        goes = d.every(() => {
          if (!S.corin) {
            goes();
            return;
          }
          haul.sp = S.corin.dist(P) < 9 ? 4.6 : 1.7;
          if (G.time - tH > 10) {
            endHaul();
            goes();
          }
        });
    }
    // The first of them to die for good: his blade breaks as he falls (Enemy.die), and the fight slows on it for a breath.
    let fallen = null,
      broke = false;
    const offK = G.on((k, e) => {
      if (k !== 'kill' || !veiled.includes(e.enemy)) return;
      e.enemy.keep = true;
      fallen = e.enemy;
      if (!broke) {
        broke = true;
        G.slow = Math.max(G.slow, 0.55);
      }
    });
    await d.until(() => veiled.every((e) => e.dead && !e.downed));
    offK();
    endHaul(); // (one lying still is not finished with)
    G.maxAtk = 2;
    ui.objective('');
    stopMusic(2.5);
    SFX.amb('wind', 0.5, 2);
    await d.wait(1.2);
    rallyAll();
    await settled(d);
    hush(); // (the music goes with the last of them: a few seconds of nothing but the wind, and his)

    // ---- the piece, in passing. They go on up the wash at once, after the boy. Something in the sand catches the sun; Wren breaks
    // her stride, goes down at it and takes it up: a piece of one of their blades. The others go by her. Nobody says what it is.
    // (What they make of it is said at the fire, in 'tracks'.) At the narrows' north mouth, going north.
    take();
    G.freezeAI = true;
    G.beat = 'glass'; // (a cut, not a fade: everyone is put on his mark and the camera set before the next frame is drawn)
    // Runs under these scenes (as runTo, but one loop, and stopped by `halt`: a cut puts a runner somewhere else while he is still going).
    const legs = new Map(),
      dash = (a, x, z, sp) => {
        legs.set(a, [x, z, sp]);
      },
      halt = (a) => {
        if (a) {
          legs.delete(a);
          a.vel.set(0, 0, 0);
          return;
        }
        for (const k of legs.keys()) k.vel.set(0, 0, 0);
        legs.clear();
      };
    const legging = d.every(() => {
      for (const [a, [x, z, sp]] of legs) {
        const vx = x - a.pos.x,
          vz = z - a.pos.z,
          l = Math.hypot(vx, vz);
        if (l < 0.25) {
          a.vel.set(0, 0, 0);
          legs.delete(a);
          continue;
        }
        a.face = Math.atan2(vx, vz);
        a.vel.set((vx / l) * sp, 0, (vz / l) * sp);
      }
    });
    const [ex, ez] = [2.9, -3.4],
      [kx, kz] = wa(ex, ez);
    // Four of the fallen lie down the wash behind them, where they came from; the rest are out of sight.
    {
      const fell = G.enemies.filter((e) => e.dead),
        BODY = [
          [-1.9, -6.4],
          [1.3, -7.2],
          [-0.6, -9.2],
          [1.6, -10.4],
        ];
      fell.forEach((e, i) => {
        if (i >= BODY.length) {
          e.setVisible(false);
          return;
        }
        e.pos.x = kx + BODY[i][0];
        e.pos.z = kz + BODY[i][1];
        e.face = 0.8 + i * 1.9;
        e.yoff = 0;
        e.vel.set(0, 0, 0);
        e.setVisible(true);
        FX.stains.add(e.pos.x + 0.2, e.pos.z + 0.1, 0.42, 60, 3, null, 12);
      });
    } // (12: lain a while. It is cut to with no fade now, and a new pool is seen to spread)
    clearGlass(); // (the bits of their blades lying about: the piece she finds is laid down for her, with its own bits round it)
    // Where she will kneel (on the mark, facing north, the way they are going, and the camera); where the piece lies (under her right
    // hand as she reaches for it: found by putting her in the reach for a moment); and the four of them down the wash of it, walking.
    // (Her own sword is put up from here to the chapter's end: the piece is in that hand.)
    const W = S.wren;
    W.rally();
    W.setMode('cine');
    W.post = null;
    W.rig.wTip.parent.visible = false;
    W.guard = 0;
    const kf = 0,
      fs = Math.sin(kf),
      fc = Math.cos(kf); // (her way: forward (fs, fc))
    const REACH = pose(
      {
        spine: [0.62],
        chest: [0.24],
        neck: [0.42],
        shR: [-0.7, 0, 0.18],
        elR: [-0.2],
        haR: [0.25],
        shL: [0.15, 0, 0.32],
        elL: [-0.7],
      },
      PZ.kneelBy,
    ); // down on her knees, the right hand at the sand before her
    W.place(kx, kz, kf);
    W.play(C(0.1, [0, REACH]), 0.001);
    W.animate(0.05, G.time);
    W.root.updateMatrixWorld(true);
    const hand = W.rig.J.haR.getWorldPosition(new T.Vector3()),
      gy = L.height(hand.x, hand.z);
    W.stop(0.001);
    W.place(kx + 0.5, kz - 8.6, kf);
    W.set('loco');
    W.vel.set(0, 0, 0);
    W.gait = 1;
    /* (in 'cine' an Ally keeps the gait of its last frame of the fight: a walk's quick steps, at a run) */ W.animate(
      0.05,
      G.time,
    );
    const piece = makeBead({ dull: 1 });
    piece.rotation.order = 'YXZ';
    piece.rotation.set(-1.25, kf + PI / 2, 0.3);
    piece.scale.setScalar(3.0);
    piece.position.set(hand.x, gy + 0.03, hand.z);
    G.prop(piece); // a hand's length of a blade, on its side in the sand, a face tipped up to the sun
    {
      const q = new T.Vector3();
      for (let k = 0; k < 6; k++) {
        const f = rnd(-0.4, 0.9),
          r = rnd(-0.8, 0.8);
        glassPiece(
          q.set(hand.x + fs * f + fc * r, gy + 0.25, hand.z + fc * f - fs * r),
          new T.Vector3(rnd(-0.3, 0.3), 0.3, rnd(-0.3, 0.3)),
          { size: rnd(0.05, 0.09) },
        );
      }
    } // the rest of it, in bits about it
    // (where she looks, and the arm the piece is in: an Ally has no lookY of its own. up: the piece held up before her.)
    let hy = 0,
      hp = 0,
      up = 0;
    const carry = function (c) {
      if (!hy && !hp && !up) return c;
      const o = this._hl || (this._hl = new Float32Array(c.length));
      o.set(c);
      o[JI.neck * 3 + 1] += hy;
      o[JI.neck * 3] += hp;
      if (up) {
        const j = (n, x, y, z) => {
          const i = JI[n] * 3;
          o[i] = lerp(o[i], x, up);
          o[i + 1] = lerp(o[i + 1], y, up);
          o[i + 2] = lerp(o[i + 2], z, up);
        };
        j('shR', -0.85, 0, 0.3);
        j('elR', -1.4, 0, 0);
        j('haR', 0.4, 0, 0);
      }
      return o;
    };
    W.layer = carry;
    const gl = new T.Vector3(),
      glint = (n = 4, at) => {
        FX.sparks.emit(at ? gl.copy(at) : gl.set(hand.x, gy + 0.07, hand.z), n, 0.2, 0xffffff, 0.22, {
          grav: 0,
          boost: 1.6,
        });
      }; // the sun off it (at: where it is, once it is in her hand)
    P.place(...wa(4.2, -9.0), kf);
    P.state = 'loco';
    P.stop(0.1);
    P.lock = null;
    P.lookY = 0;
    P.lookP = 0;
    delete P.layer;
    P.calm = true;
    for (const [a, x, z] of [
      [S.hale, -0.4, -9.4],
      [S.brann, -2.0, -10.6],
    ]) {
      a.rally();
      a.setMode('cine');
      a.post = null;
      a.layer = null;
      a.place(...wa(x, z), kf);
      a.set('loco');
      a.stop(0.1);
      a.gait = 1;
    }
    // One shot, low on the sand beyond it, back down the wash: the piece in the near ground, the four of them coming on at a walk.
    // It catches the sun, and her eye; she comes in to it and goes down, and it comes up in her hand, and the others go by.
    {
      const R = tall ? 3.0 : 1.6;
      let c = null; /* (upright, further back: at a run three of the four were out of the sides of the frame at once) */
      for (const s of [0.3, -0.3, 0.7, -0.7, 0]) {
        const x = hand.x + s,
          z = hand.z + R;
        if (!c && freeAt(x, z, 0.6)) c = [x, z];
      }
      c ||= [hand.x + 0.3, hand.z + R];
      const cy = Math.max(L.height(...c), gy) + 0.4,
        look = [kx, L.height(kx, kz) + 0.62, kz - 0.2];
      cam.shot([c[0], cy, c[1]], look, 0, { lens: 0.9 });
      cam.shot([c[0], cy + 0.05, c[1] - 0.12], look, 7, { lens: 0.9 });
    }
    // (Owner, 21 Dec 2026, twentieth batch: "the corporal moves too slow for the urgency... he should sprint over to where Corin
    // was". Director's version: no rest between the fight and the bend. It is cut to from the fight with no fade, they run, and she
    // takes the piece up on the run: down on a knee, it is in her hand, and she is up and after them. The slow look at it that the
    // sixteenth batch gave it is gone on purpose; its own moment is when it lights, at the bend.)
    P.walk = { x: WASH.x + 7.0, z: WASH.z + 6.6, sp: 5.4 };
    dash(S.hale, ...wa(3.2, 6.4), 5.0);
    dash(S.brann, ...wa(1.4, 6.4), 5.0);
    dash(W, kx, kz, 4.8);
    const nearW = (r, max) => {
      const t1 = G.time;
      return d.until(() => Math.hypot(W.pos.x - kx, W.pos.z - kz) < r || !legs.has(W) || G.time - t1 > max);
    };
    await d.wait(0.4);
    glint();
    d.tween(0.4, (u) => {
      hp = 0.3 * sm(u);
    }).catch(() => {}); // her head down to it as she comes
    await nearW(2.0, 3);
    glint(6);
    dash(W, kx, kz, 2.5);
    await nearW(0.3, 2);
    halt(W); // (slowed over the last of it: from a run she slid into the kneel)
    G.beat = 'kneel';
    {
      const x0 = W.pos.x,
        z0 = W.pos.z;
      d.tween(0.2, (u) => {
        W.pos.x = lerp(x0, kx, u);
        W.pos.z = lerp(z0, kz, u);
      }).catch(() => {});
      turnTo(d, W, kf, 0.2).catch(() => {});
    } // (the last few centimetres, in her stride)
    W.play(C(0.4, [0.4, REACH]), 0.12);
    d.tween(0.3, (u) => {
      hp = 0.3 * (1 - u);
    }).catch(() => {});
    await d.wait(0.45);
    G.beat = 'take';
    {
      W.root.updateMatrixWorld(true);
      W.rig.J.haR.attach(piece);
      const p0 = piece.position.clone(),
        q0 = piece.quaternion.clone(),
        s0 = piece.scale.x,
        q1 = new T.Quaternion().setFromEuler(new T.Euler(1.57, 0, 0.5)),
        p1 = new T.Vector3(0, -0.05, 0.05); // it is in her hand
      glint();
      await d.tween(0.3, (u) => {
        const k = sm(u);
        piece.position.lerpVectors(p0, p1, k);
        piece.quaternion.slerpQuaternions(q0, q1, k);
        piece.scale.setScalar(lerp(s0, 3.0, k));
      });
    }
    // and up, and after them: round the lens on the side away from it, and on north
    {
      const sd = cam.pos.x > kx ? -1 : 1;
      W.stop(0.25);
      dash(W, kx + sd * 1.7, kz + 2.2, 4.8);
      await d.wait(0.6);
      dash(W, kx + sd * 1.7, kz + 9, 4.8);
    }
    await d.wait(0.6);
    halt();
    P.walk = null;
    hy = hp = 0; // (held a moment on the bits of it left in the sand, and cut)

    // ---- the end, at the bend (owner, 17 Dec 2026: the yard hand "is forced to abandon Corin to keep everyone else safe"; 19 Dec
    // 2026, director: it was a fork south of the narrows, and is here now, where he was taken). The wagons again: the old man
    // dead against his, the boy's buckler on the sand where he knelt, and from it the drag of his heels between two men's tracks,
    // round the overturned wagon, north up the drivers' own tracks and over the big dune. The corporal comes to the buckler and
    // stops; he turns up the drag and takes a step.
    // And it lights. Pale lit glass is the Usurper looking. The wind dies, as it did before the javelin: the player
    // knows it now. (The piece lit in Wren's hand here, until 22 Dec 2026.) Up the dune, along its crest against the sky where the drag goes over, the
    // rest of them stand, every blade lit: far more than the four of them could fight. They start down. He goes for the drag all the
    // same, and Hale has his arm and Brann stands in his way. He goes with the others, south, his head turned back. And black.
    G.beat = 'drag';
    for (const e of G.enemies) if (e.dead) e.setVisible(false);
    SFX.amb('wind', 0.55, 0.6);
    L.wash.still(false);
    clearBlood();
    if (opts.blood) {
      FX.stains.add(drover.pos.x, drover.pos.z, 0.7, 600, 0, null, 30);
      FX.stains.add(drover.pos.x + bx * 0.5, drover.pos.z + bz * 0.5, 0.36, 600, 0, null, 30);
    } // (the old man's is still under him: laid as old blood, dried and at its full size. Owner, 22 Dec 2026: with no fade over it now, it "renders all at once around him" as the corporal ran by)
    for (const a of [S.hale, S.brann, W]) {
      a.stop(0.01);
      a.layer = null;
      a.gait = 1;
      a.setMode('cine');
      a.guard = 0;
      a.unbound = false;
      a.rig.wTip.parent.visible = a !== W;
      a.vel.set(0, 0, 0);
      a.post = null;
      a.postSp = null;
    }
    W.layer = carry;
    hy = hp = up = 0;
    P.state = 'loco';
    P.stop(0.05);
    P.walk = null;
    P.lock = null;
    P.lookY = P.lookP = 0;
    delete P.layer;
    // the drag: two heel lines, a hand apart, and the two men's feet either side of them; from where he knelt, to where they stood, and away
    const DRAG = [[BK[0], BK[1]], [(FROM[0][0] + FROM[1][0]) / 2, (FROM[0][1] + FROM[1][1]) / 2], ...WAYL],
      drag = [];
    {
      let acc = 0;
      for (let i = 0; i < DRAG.length; i++) {
        if (i) acc += Math.hypot(DRAG[i][0] - DRAG[i - 1][0], DRAG[i][1] - DRAG[i - 1][1]);
        drag.push([...DRAG[i], acc]);
      }
    }
    const along = (s) => {
      for (let i = 1; i < drag.length; i++)
        if (s <= drag[i][2] || i === drag.length - 1) {
          const a = drag[i - 1],
            b = drag[i],
            k = clamp((s - a[2]) / (b[2] - a[2]), 0, 1),
            l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), (b[0] - a[0]) / l, (b[1] - a[1]) / l];
        }
    };
    {
      const pos = [],
        idx = [],
        quad = (x, z, tx, tz, w, h) => {
          const nx = -tz,
            nz = tx,
            n = pos.length / 3;
          for (const [u, v] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ]) {
            const px = x + nx * w * u + tx * h * v,
              pz = z + nz * w * u + tz * h * v,
              [gx, gz] = wa(px, pz);
            pos.push(gx, L.height(gx, gz) + 0.014, gz);
          }
          idx.push(n, n + 2, n + 1, n, n + 3, n + 2);
        };
      const len = drag[drag.length - 1][2];
      for (let s = 0.3; s < len; s += 0.3) {
        const [x, z, tx, tz] = along(s);
        for (const o of [-0.1, 0.1]) quad(x - tz * o, z + tx * o, tx, tz, 0.035, 0.17);
      } // the heels, the whole way
      for (let s = drag[1][2] + 0.4, k = 0; s < len; s += 0.62, k++) {
        const [x, z, tx, tz] = along(s);
        for (const o of [-0.85, 0.85]) {
          const q = o + (k % 2 ? 0.12 : -0.12);
          quad(x - tz * q, z + tx * q, tx, tz, 0.06, 0.13);
        }
      } // and their feet, from where they stood
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      const m = new T.Mesh(g, toon(0x8e6e4a));
      m.receiveShadow = true;
      G.prop(m);
    }
    dropBuckler();
    const toDrag = Math.atan2(DRAG[1][0] - BK[0], DRAG[1][1] - BK[1]),
      dx = Math.sin(toDrag),
      dz = Math.cos(toDrag),
      qx = -dz,
      qz = dx; // (the way the drag goes from the buckler; his right: (qx, qz))
    const PT = [BK[0] - dx * 0.95 + qx * 0.5, BK[1] - dz * 0.95 + qz * 0.5]; // where he stops, short of it
    const UP = 1.5; // (how far up the drag he runs before the wind goes)
    P.place(...wa(PT[0] - 0.45, PT[1] - 4.4), 0);
    P.face = P.pface = Math.atan2(0.45, 4.4);
    S.hale.place(...wa(8.6, 6.0), 0);
    S.brann.place(...wa(9.9, 5.0), 0);
    W.place(...wa(9.0, 4.0), 0); // (far enough back to come in at a run)
    // The rest of them, on the dune's skyline as it is seen from behind the corporal at the buckler: put there now, behind the fade,
    // and hidden until he looks up the drag. How much glass is on each says how many lives are in his blade. They are off the walkable
    // ground (unbound), and are never fought.
    const ovr = (() => {
      const [px, pz] = wa(PT[0] + dx * UP, PT[1] + dz * UP),
        [cx, cz] = wa(WAYL[8][0], WAYL[8][1]),
        b = Math.atan2(cx - px, cz - pz),
        ox = Math.sin(b),
        oz = Math.cos(b),
        [wx, wz] = wa(...WAGONS[1]);
      for (const s of [-0.75, 0.75, -1.2, 1.2]) {
        const x = px - ox * 2.5 + oz * s,
          z = pz - oz * 2.5 - ox * s;
        if (Math.hypot(x - wx, z - wz) > 2.5 && Math.hypot(x - drover.pos.x, z - drover.pos.z) > 1.0)
          return { at: [x, L.height(px, pz) + 2.05, z], b, ox, oz };
      }
      return { at: [px - ox * 2.5 - oz * 0.75, L.height(px, pz) + 2.05, pz - oz * 2.5 + ox * 0.75], b, ox, oz };
    })();
    // (Owner, 21 Dec 2026: "The final scene with all the veiled standing in a line needs serious work". Director's version. They were
    // fourteen at even spaces along the crest, all shown at one cut: a fence. Now they stand in clumps and gaps, the drag's own line
    // left empty, each a little off square; and each waits out of sight 2.4 m down the far side, his blade dark, until 'watch' brings
    // him up over the crest (`spot`: where he comes to stand).)
    const watch = [];
    {
      const LV = [0, 2, 1, 0, 3, 1, 4, 2, 0, 0, 1, 2, 0, 1],
        FR = [-0.5, -0.44, -0.36, -0.22, -0.17, -0.1, -0.05, 0.06, 0.1, 0.17, 0.24, 0.33, 0.38, 0.5],
        ARC = tall ? 0.27 : 0.44,
        FWD = [0, 5.0, 0, 0, 3.0, 0, 0, 5.5, 0, 4.0, 0, 0, 6.0, 2.0],
        [ax, ay, az] = ovr.at; // (FWD: how far down the near face of the crest each comes to stand: on one line along it they were a fence still)
      FR.forEach((f0, n) => {
        const b = ovr.b + f0 * ARC,
          sx = Math.sin(b),
          sz = Math.cos(b);
        let bt = 0,
          be = -1e9; // on each bearing, the place that stands highest against the sky
        for (let t = 30; t < 52; t += 0.5) {
          const e = (L.height(ax + sx * t, az + sz * t) + 1.0 - ay) / t;
          if (e > be) {
            be = e;
            bt = t;
          }
        }
        const t1 = bt + rnd(-0.4, 0.8) - FWD[n],
          e = G.spawn('veiled', ax + sx * (t1 + FWD[n] + 2.4), az + sz * (t1 + FWD[n] + 2.4), { lives: LV[n] });
        e.downK = FWD[n];
        e.unbound = true;
        e.hold = true;
        e.litK = 0;
        e.fc = b + PI + rnd(-0.2, 0.2);
        e.face = e.fc;
        e.root.rotation.y = e.face;
        e.yoff = -1.9;
        e.spot = [ax + sx * t1, az + sz * t1];
        e.gait = 2.1;
        /* (owner, 21 Dec 2026: "they just slide down the dune". At a slow walk the stride was too long for the ground covered: more steps to it, as the raiders' walk in) */ e.glint =
          bladeGlint(e);
        e.setVisible(false);
        watch.push(e);
      });
    }
    // 1. Along the wagon's side, the frame the old man died in: he is in the near ground, the buckler beyond him on the sand, the drag
    // going away from it. The corporal comes in to the buckler, and stops, and looks down at it.
    {
      const gy = L.height(...wa(...SIT)),
        a = wa(SIT[0] + bx * 0.8 + p[0] * 1.9, SIT[1] + bz * 0.8 + p[1] * 1.9),
        t = wa(SIT[0] - p[0] * 0.5 + bx * 0.22, SIT[1] - p[1] * 0.5 + bz * 0.22),
        [kx2, kz2] = wa(...BK),
        w = tall ? 0.6 : 0.4;
      cam.hold([a[0], gy + 0.98, a[1]], [lerp(t[0], kx2, w), gy + lerp(0.86, 0.5, w), lerp(t[1], kz2, w)], {
        lens: tall ? 1.0 : 0.85,
      });
    }
    // (Owner, 21 Dec 2026, twentieth batch: "he kinda walks over". He comes in at a run, the three behind him, and it is cut to from
    // the run before, with no black between.)
    P.walk = { x: WASH.x + PT[0], z: WASH.z + PT[1], sp: 5.4 };
    for (const [a, x, z] of [
      [S.hale, 8.5, 13.6],
      [S.brann, 9.9, 12.9],
      [W, 9.0, 14.6],
    ])
      dash(a, ...wa(x, z), 5.0);
    {
      const t1 = G.time,
        far = () => Math.hypot(P.pos.x - WASH.x - PT[0], P.pos.z - WASH.z - PT[1]);
      await d.until(() => far() < 1.6 || G.time - t1 > 3);
      P.walk.sp = 2.2;
      await d.until(() => far() < 0.25 || G.time - t1 > 4.5);
    }
    P.walk = null;
    P.stop(0.15); // (braked over the last of it: at a run he went onto the buckler)
    P.lookY = clamp(wrap(Math.atan2(BK[0] - PT[0], BK[1] - PT[1]) - P.face), -1.1, 1.1);
    P.lookP = 0.35;
    await d.wait(0.7);
    // 2. He turns up the drag and takes a step. The wind goes out.
    const gy0 = L.height(P.pos.x, P.pos.z);
    P.lookY = 0;
    P.lookP = 0.1;
    P.stepRound = true;
    await turnTo(d, P, toDrag, 0.35);
    P.stepRound = false;
    P.walk = { x: P.pos.x + dx * UP + qx * 0.4, z: P.pos.z + dz * UP + qz * 0.4, sp: 5.4 }; // (a little to the side of it: not onto the buckler)
    SFX.amb('wind', 0.1, 1.0);
    L.wash.still(true);
    await d.wait(0.4);
    if (P.walk) P.walk.sp = 2.2;
    await d.wait(0.4);
    P.walk = null;
    P.stop(0.15);
    halt(); // (it is the wind going that stops him)
    // (3. The close shot of the piece lighting in Wren's hand was here. Owner, 22 Dec 2026: it "feels a little too rushed. Maybe better
    // to cut it and we can have her bring it up later in another scene". Cut: the piece is in her hand, unlit, and nothing is made of it here.)
    // 4. Over his shoulder, up the drag: the dune, and all along its crest against the sky, the rest.
    G.beat = 'watch';
    const ncx = watch.reduce((a, e) => a + e.spot[0], 0) / watch.length,
      ncz = watch.reduce((a, e) => a + e.spot[1], 0) / watch.length,
      ncy = watch.reduce((a, e) => a + L.height(...e.spot), 0) / watch.length + 0.9 - (tall ? 2.5 : 1.6),
      LA = tall ? 0.8 : 0.55; // (21 Dec 2026: 0.62 and 1.05 at first, where they were specks; then 0.45 and 0.7, which brought them too near: see below) // (aimed under them: they are along the top of the frame, and his helm is in the bottom of it)
    P.face = P.pface = ovr.b;
    P.lookP = -0.2;
    for (const a of [S.hale, S.brann, W]) a.face = a.pface = Math.atan2(ncx - a.pos.x, ncz - a.pos.z);
    hp = -0.2; // (behind the cut: all of them turned to it)
    cam.shot(ovr.at, [ncx, ncy, ncz], 0, { lens: LA, hand: 0.003 });
    cam.shot([ovr.at[0] + ovr.ox * 0.25, ovr.at[1], ovr.at[2] + ovr.oz * 0.25], [ncx, ncy + 0.2, ncz], 8, {
      lens: LA,
      hand: 0.003,
    });
    // The crest is empty. One comes up over it, by the drag's line, and stands; and his blade lights. Two more. Then the rest, along
    // the whole crest, one after another, each blade lighting as he stands: the number grows while we look. The sound comes in with the rest.
    const rising = new Set(),
      comeUp = (e, lit = 1.0) => {
        e.setVisible(true);
        e.kin = lit;
        rising.add(e);
      };
    const rise = d.every(() => {
      for (const e of rising) {
        const vx = e.spot[0] - e.pos.x,
          vz = e.spot[1] - e.pos.z,
          l = Math.hypot(vx, vz);
        e.face = e.fc;
        if (l < 0.12) {
          e.vel.set(0, 0, 0);
          e.yoff = 0;
          rising.delete(e);
          d.tween(e.kin, (u) => {
            e.litK = kindle(u);
          }).catch(() => {});
          continue;
        }
        e.vel.set((vx / l) * 1.5 * 1.14, 0, (vz / l) * 1.5 * 1.14);
        e.yoff = -1.9 * clamp((l - e.downK) / 2.4, 0, 1);
      }
    }); // (out of sight until he is over the crest; then down its face to his place) // (1.14: the hold's brake, as march)
    const shine = d.every(() => {
      for (const e of watch)
        e.glint.material.opacity = Math.min(1, e.litK) * (0.5 + 0.12 * Math.sin(G.time * 2.6 + e.dir));
    }); // (the light of each blade, seen from here)
    const lone = watch[6],
      rest = watch.filter((e, i) => i !== 6 && i !== 4 && i !== 9);
    // (Owner, 21 Dec 2026, twentieth batch: they looked "15-20 feet away". They are thirty metres and more off; the long lenses and
    // the shot up the dune's face ('come', cut) brought them near. A lens less long here, the timings shorter, and nobody is moved
    // down the dune behind a cut. Under the end of it a few start down, at a walk; and he runs for the drag all the same.)
    await d.wait(0.4);
    comeUp(lone, 1.0);
    await d.wait(1.8);
    comeUp(watch[4], 0.8);
    await d.wait(0.25);
    comeUp(watch[9], 0.8);
    await d.wait(0.5);
    const rum = SFX.quake(0.55, { at: 0.6, in: 1.4, lp: 170 });
    rest.forEach((e, i) => {
      d.wait(i * 0.08)
        .then(() => comeUp(e, 0.8))
        .catch(() => {});
    });
    await d.wait(rest.length * 0.08 + 1.8);
    // `off`: the ones who have started down; `seen`: a shot has the dune in it (they stand still while none does).
    let seen = true;
    const off = new Set(),
      [bkx, bkz] = wa(...BK),
      gt = new T.Vector3();
    const down = d.every((dt) => {
      for (const e of watch) {
        if (rising.has(e)) continue;
        if (!seen || !off.has(e) || G.time < e.goT) {
          e.vel.set(0, 0, 0);
          continue;
        }
        const vx = bkx - e.pos.x,
          vz = bkz - e.pos.z,
          l = Math.hypot(vx, vz) || 1,
          sp = 1.5 * 1.14;
        e.face = Math.atan2(vx, vz);
        e.vel.set((vx / l) * sp, 0, (vz / l) * sp); // (1.14: the hold's brake, as march)
        if (Math.random() < dt * 2.5)
          FX.grit.emit(
            gt.set(e.pos.x + (vx / l) * 0.4, L.height(e.pos.x, e.pos.z) + 0.05, e.pos.z + (vz / l) * 0.4),
            3,
            0.9,
            0x8a6f4a,
            0.6,
            { spread: 0.4, up: 0.2 },
          );
      }
    });
    for (const i of [6, 4, 9, 1, 12]) {
      watch[i].goT = G.time + rnd(0, 0.5);
      off.add(watch[i]);
    }
    await d.wait(0.9);
    P.walk = { x: P.pos.x + dx * 5, z: P.pos.z + dz * 5, sp: 5.4 };
    await d.wait(0.5); // (and he goes for it: the cut is on his first strides)
    // 6. He goes for the drag; they have him. Over Brann's shoulder, in his way, at the corporal: Hale at his arm, Wren by him with the piece.
    // (Owner, 22 Dec 2026: it "happens really quick, which is totally fine, but it's not very smooth. Revisit that frame by frame."
    // Frame by frame (test/held.mjs) it was a cut from his run to the four of them already standing, and then nothing moved for two
    // and a half seconds. Now the stop is in the shot: he comes on at his run toward the lens, Brann steps across into his way with
    // an arm out, Hale comes up at his shoulder and his hand goes onto his arm as he pulls up, Wren a stride behind. About a second.)
    G.beat = 'held';
    seen = false;
    /* (they wait where they are while nobody sees the dune, and come on again under the last shot) */ d.tween(
      0.4,
      (u) => {
        hp = -0.2 * (1 - u);
      },
    ).catch(() => {});
    P.face = P.pface = toDrag;
    P.lookP = 0;
    rise();
    for (const e of watch) {
      e.setVisible(true);
      if (rising.has(e)) {
        e.pos.x = e.spot[0];
        e.pos.z = e.spot[1];
        e.yoff = 0;
        e.vel.set(0, 0, 0);
      }
      if (rising.has(e) || e.litK < 0.05) e.litK = 1;
    }
    rising.clear(); // (whoever was not at his place yet, behind the cut)
    const pf = [P.pos.x + dx * 1.5, P.pos.z + dz * 1.5],
      at = (k, s) => [pf[0] + dx * k + qx * s, pf[1] + dz * k + qz * s]; // (pf: where he is stopped)
    let gH = 0,
      gB = 0;
    const grip = (s, w) =>
      function (c) {
        const k = w();
        if (!k) return c;
        const o = this._gr || (this._gr = new Float32Array(c.length));
        o.set(c);
        const sh = s > 0 ? 'shL' : 'shR',
          el = s > 0 ? 'elL' : 'elR',
          i = JI[sh] * 3,
          j = JI[el] * 3;
        o[i] = lerp(o[i], -1.1, k);
        o[i + 1] = lerp(o[i + 1], 0, k);
        o[i + 2] = lerp(o[i + 2], 0.35 * s, k);
        o[j] = lerp(o[j], -0.5, k);
        o[JI.spine * 3] -= 0.08 * k;
        return o;
      }; // (an arm out to him, coming up as `w` goes to 1)
    S.hale.layer = grip(1, () => gH);
    S.brann.layer = grip(1, () => gB);
    /* (his shield arm: with the other, his sword stood up in the shot) */ S.hale.rig.wTip.parent.visible = false;
    S.brann.rig.wTip.parent.visible = false; // (their swords put up while they have him: Hale's lay across the corporal's middle in the shot, Brann's across his shins)
    for (const [a, k0, s0, k1, s1, sp] of [
      [S.brann, 1.25, -1.5, 1.25, 0.05, 5.0],
      [S.hale, -2.5, tall ? 0.6 : 0.85, -0.3, tall ? 0.55 : 0.75, 5.6],
      [W, -3.6, -0.8, -0.6, -0.8, 5.0],
    ]) {
      a.place(...at(k0, s0), 0);
      a.stop(0.05);
      a.face = a.pface = Math.atan2(at(k1, s1)[0] - a.pos.x, at(k1, s1)[1] - a.pos.z);
      dash(a, ...at(k1, s1), sp);
    }
    P.walk = { x: pf[0], z: pf[1], sp: 5.4 };
    {
      const c = at(1.25 + 1.5, tall ? 0.95 : 1.3);
      cam.hold([c[0], L.height(...c) + 1.6, c[1]], [pf[0], L.height(...pf) + 1.45, pf[1]], { lens: tall ? 1.0 : 0.78 });
    } // (from up the drag, wide of Brann's shoulder: the corporal comes at it)
    {
      const t1 = G.time,
        here = (a, r) => !legs.has(a) || G.time - t1 > r;
      d.tween(0.3, (u) => {
        gB = 0.6 * sm(u);
      }).catch(() => {}); // (Brann is across, his shield coming up, before the corporal brakes: it is he who stops him)
      await d.until(() => here(S.brann, 0.9));
      halt(S.brann);
      S.brann.stepRound = true;
      turnTo(d, S.brann, wrap(toDrag + PI), 0.22).then(
        () => {
          S.brann.stepRound = false;
        },
        () => {},
      );
      await d.until(() => Math.hypot(P.pos.x - pf[0], P.pos.z - pf[1]) < 0.6 || G.time - t1 > 0.8);
      P.walk = null;
      P.stop(0.15); // he pulls up
      d.tween(0.4, (u) => {
        gH = sm(u);
      }).catch(() => {}); // (Hale's arm comes up over his last stride, and he turns in to him as he arrives: in one frame it was a snap)
      await d.until(() => here(S.hale, 1.0));
      halt(S.hale);
      S.hale.stepRound = true;
      turnTo(d, S.hale, S.hale.angleTo(P), 0.4).then(
        () => {
          S.hale.stepRound = false;
        },
        () => {},
      );
      await d.until(() => here(W, 1.3));
      halt(W);
      W.stepRound = true;
      turnTo(d, W, W.angleTo(P), 0.3).then(
        () => {
          W.stepRound = false;
        },
        () => {},
      );
    }
    await d.wait(0.35);
    halt();
    P.lookP = -0.22;
    await passes(d, [['Hale', 'We go now, or none of us goes.']]);
    P.lookP = 0; // (a draft. His eyes over Brann's shoulder, up the dune, as it is said)
    // 6b. He goes, and not with nothing (owner, 1 Jan 2027; everything from here to the end of the black tents was made again: "it feels
    // like AI slop"). Close, by the buckler: what the boy was roped by left something, a tallyman's count, black cord with a pale
    // knot for everyone he has taken. The corporal's hand closes on it and draws it up off the buckler. What it is, the sergeant says at the picket.
    G.beat = 'cord';
    dropCord();
    const gripH = openHand(P),
      gx = WASH.x + BK[0] - dx * AHEAD - qx * ASIDE,
      gz = WASH.z + BK[1] - dz * AHEAD - qz * ASIDE,
      [bx0, bz0] = wa(...BK),
      by0 = L.height(bx0, bz0),
      byB = (r, y, a) => [bx0 + qx * r + dx * a, by0 + y, bz0 + qz * r + dz * a]; // (a place by the buckler: to his right, up, on up the drag)
    P.walk = null;
    P.state = 'cine';
    P.noLayer = true;
    P.rig.wTip.parent.visible = false; // (his sword put up)
    P.place(gx, gz, toDrag);
    P.play(C(0.75, [0, OVER], [0.28, OVER], [0.75, DOWN, 'o']), 0.001);
    cam.hold(byB(tall ? 0.62 : 0.72, 0.42, 0.62), byB(0.02, 0.1, -0.02), { lens: tall ? 0.95 : 0.72 });
    cam.shot(byB(tall ? 0.58 : 0.67, 0.4, 0.57), byB(0.02, 0.14, -0.02), 2.6, {
      lens: tall ? 0.95 : 0.72,
      ease: 'out',
    });
    await d.wait(0.85);
    await d.tween(0.3, (u) => gripH.hold(GRIP.leave, GRIP.haft, sm(u)));
    cordIn(d, P, LOOKS.corporal, 'L', { at: 0.42, K: knot, h: gripH, fall: false });
    knot.take(gripH);
    P.play(C(0.9, [0, DOWN], [0.9, pose({ shL: [-0.95, 0, 0.1], elL: [-1.5] }, KNEE), 'i']), 0.001);
    await d.wait(0.75);
    // 7. He goes with them, last, his head turned back to the drag. From low by the old man: they come by the lens and are gone,
    // south; the buckler, the drag, and on the dune the lit ones coming down.
    G.beat = 'away';
    P.play(C(0.7, [0, KNEE], [0.15, KNEE], [0.7, pose({}, PZ.guard)]), 0.001);
    S.hale.layer = null;
    S.brann.layer = null;
    S.hale.rig.wTip.parent.visible = true;
    S.brann.rig.wTip.parent.visible = true;
    const awayC = wa(SIT[0] + bx * 1.0 + p[0] * 2.9, SIT[1] + bz * 1.0 + p[1] * 2.9),
      awayY = L.height(...awayC) + 0.55;
    const awayT = (() => {
        const [kx2, kz2] = wa(...BK);
        return [kx2 + 0.3, L.height(kx2, kz2) + 1.0, kz2];
      })(),
      awayL = { lens: tall ? 1.0 : 0.82 };
    cam.hold(
      [awayC[0], awayY, awayC[1]],
      tall ? [lerp(awayT[0], P.pos.x, 0.6), awayT[1], lerp(awayT[2], P.pos.z, 0.6)] : awayT,
      awayL,
    ); // (upright, it opens turned toward him and comes back to the buckler as he goes: he and his look back were out of the side of the frame)
    // (Owner, 21 Dec 2026, twentieth batch: "the group just walks away really fast" from men who looked twenty feet off. They run now,
    // and the corporal last, with one look back over his shoulder; the rise to the dune is cut: the last picture is what he leaves,
    // the buckler and the drag and the old man, with the lit ones small on the dune beyond, far off and walking.)
    for (const [a, x, z, k] of [
      [S.hale, 8.9, 0.8, 0],
      [W, 10.2, 2.0, 0.2],
      [S.brann, 9.4, 3.0, 0.4],
    ])
      d.wait(k)
        .then(() => {
          a.stepRound = true;
          return turnTo(d, a, PI, 0.4);
        })
        .then(() => {
          a.stepRound = false;
          dash(a, ...wa(x, z), 5.0);
        })
        .catch(() => {});
    seen = true;
    for (const e of watch) {
      e.goT = G.time + rnd(0, 1.0);
      off.add(e);
    } // (they come on again, all of them, at their walk)
    await d.wait(0.85);
    P.stop(0.25);
    P.noLayer = false;
    P.state = 'loco';
    await d.wait(0.1);
    P.stepRound = true;
    await turnTo(d, P, PI - 0.12, 0.4);
    P.stepRound = false;
    P.walk = { x: WASH.x + 9.0, z: WASH.z + 1.5, sp: 5.4 };
    if (tall) cam.shot([awayC[0], awayY, awayC[1]], awayT, 1.8, awayL); // (the last to turn)
    await d.wait(0.1);
    d.tween(0.75, (u) => {
      P.lookY = Math.sin(PI * u);
    }).then(
      () => {
        P.lookY = 0;
      },
      () => {},
    ); // (one look back, in his first strides: later, he was out of the frame before his head had turned)
    {
      const [kx2, kz2] = wa(...BK),
        vx = kx2 - awayC[0],
        vz = kz2 - awayC[1],
        t1 = G.time;
      await d.until(() => (P.pos.x - awayC[0]) * vx + (P.pos.z - awayC[1]) * vz < 0 || G.time - t1 > 3.5);
    } // (he is by the lens)
    await d.wait(1.5);
    rum(1.5);
    ui.fade(1, 1.6);
    await d.wait(1.8);
    knot.stop();
    down();
    shine();
    legging();
    halt();
    for (const e of watch) {
      e.vel.set(0, 0, 0);
      e.setVisible(false);
    }
    P.walk = null;
    P.lookY = 0;
    P.calm = false;
    for (const a of G.allies) {
      a.vel.set(0, 0, 0);
      a.layer = null;
      a.stepRound = false;
    }
    W.stepRound = false;
    ui.hideDialogue();
    SFX.amb(null, 0, 1.2);
    await d.wait(1.0);

    // ---- home (owner, 17 Dec 2026: "a shot of the sergeant waiting and all of them essentially limping back to camp"). The well picket
    // at dusk, the fire lit behind him: the sergeant at the edge of its light, looking north, big in the near frame. Out of the dark the
    // four come in to him, slowly: Hale holding Brann up, Wren with the piece, the corporal last. He counts them. He looks past them, for
    // the fifth. Nobody says anything. Held, and black: the end of the chapter.
    if (G.offSnare) {
      G.offSnare();
      G.offSnare = null;
    }
    G.snareMax = undefined; /* (the rope's listener and limit end with the wash) */
    G.beat = 'picket';
    G.resetWorld({
      site: 'front',
      sky: 'dusk',
      look: 'corporal',
      player: [...fr(3.6, -16.4), PI],
      corin: null,
      amb: 'fire',
    });
    L.front.light(true);
    G.carry = null;
    take();
    G.freezeAI = true;
    L.front.camp({ grave: true, night: true });
    const sgt = new Extra({ ...TYPES.sergeant.look, fists: true }, ...fr(4.6, -32.4), 0.12, {
      scale: TYPES.sergeant.scale,
    });
    sgt.live = { k: 0.35, seed: 3.1 };
    sgt.rig.wTip.parent.visible = false; // (his sword put up: he holds out that hand)
    // (owner, 21 Dec 2026: the walk back "needs work". Director's version: they came as an upright clump straight at a lens that the
    // sergeant's back half filled. Now the four are small on a long road, strung out, each walking his own way; and the last picture
    // is taken from behind the corporal, of where they stand, with a place among them empty.)
    const START = { hale: [5.9, -18.5], brann: [6.45, -18.6], wren: [8.0, -21.6], me: [3.2, -14.4] },
      STOP = { hale: [6.0, -27.8], brann: [6.55, -27.9], wren: [8.0, -28.6], me: [3.2, -24.2] };
    P.place(...fr(...START.me), PI);
    const H2 = squad([
      [...fr(...START.hale), PI],
      [...fr(...START.brann), PI],
      [...fr(...START.wren), PI],
      [...fr(9, -9), PI],
    ]);
    {
      const k = G.allies.indexOf(H2.corin);
      if (k >= 0) G.allies.splice(k, 1);
      H2.corin.dispose();
    }
    for (const a of [H2.hale, H2.brann, H2.wren]) {
      a.setMode('cine');
      a.guard = 0;
      a.rig.wTip.parent.visible = false;
      a.stop(0.01);
    }
    H2.hale.radius = H2.brann.radius = 0.22; // (close enough for the one to hold the other up: bodies keep their radii apart)
    // Brann's left arm over Hale's shoulders (Hale is on his left as they come south), Hale's right round him; Brann's head down, and
    // his left leg held stiff, so it trails. Wren and the corporal each alone, heads down.
    const lain = (f) =>
      function (c) {
        const o = this._lm || (this._lm = new Float32Array(c.length));
        o.set(c);
        f(o, (n, x, y, z) => {
          const i = JI[n] * 3;
          o[i] = x;
          o[i + 1] = y;
          o[i + 2] = z;
        });
        return o;
      };
    H2.brann.layer = lain((o, j) => {
      j('shL', -0.3, 0, -1.6);
      j('elL', -0.7, 0, 0);
      o[JI.spine * 3] += 0.2;
      o[JI.neck * 3] += 0.32;
      o[JI.thL * 3] = o[JI.thL * 3] * 0.35 + 0.16;
      o[JI.knL * 3] *= 0.3;
    });
    H2.hale.layer = lain((o, j) => {
      j('shR', 0.25, 0, 1.2);
      j('elR', -0.9, 0, 0);
      o[JI.spine * 3] += 0.1;
    });
    H2.wren.layer = lain((o) => {
      o[JI.spine * 3] += 0.1;
      o[JI.neck * 3] += 0.34;
    });
    {
      const pb = Object.getPrototypeOf(P).layer;
      P.layer = (c) => {
        const o = pb.call(P, c);
        o[JI.spine * 3] += 0.08;
        o[JI.neck * 3] += 0.3;
        return o;
      };
    }
    P.rig.wTip.parent.visible = false;
    const count = cordIn(d, P, LOOKS.corporal, 'L', { at: 0.42 }); // (what he took off the buckler, still in his fist)
    {
      const pc = makeBead({ dull: 1 }); // (dark: lit glass is someone watching, and nobody is. It is dark at the picket too.)
      pc.scale.setScalar(3.0);
      pc.position.set(0, -0.05, 0.05);
      pc.rotation.set(1.57, 0, 0.5);
      H2.wren.rig.J.haR.add(pc);
    } // (the piece, in her hand)
    const walkIn = [
      [H2.hale, STOP.hale, 0.6],
      [H2.brann, STOP.brann, 0.6],
      [H2.wren, STOP.wren, 0.72],
    ];
    const limp = d.every(() => {
      for (const [a, to, sp] of walkIn) {
        const [tx, tz] = fr(...to),
          vx = tx - a.pos.x,
          vz = tz - a.pos.z,
          l = Math.hypot(vx, vz);
        a.gait = 2.4;
        /* (short steps: at this pace a full stride slides) */ if (l < 0.2) {
          a.vel.set(0, 0, 0);
          a.face = PI;
          continue;
        }
        const s = sp * (a === H2.wren ? 1 : 0.82 + 0.3 * Math.abs(Math.sin(G.time * 2.1)));
        a.face = Math.atan2(vx, vz);
        a.vel.set((vx / l) * s, 0, (vz / l) * s);
      }
    });
    const [mx, mz] = fr(...STOP.me),
      on = () => {
        P.walk = { x: mx, z: mz, sp: 0.85 };
      };
    on();
    // 1. The road. From off to the east of it, into the low sun: the four far up the road and small, one behind another, dark against
    // the light with their shadows long toward the lens, and it turns with them as they come. (An upright phone sees them from nearer
    // head on, so they stack in its narrow frame.) Half way, the corporal stops and looks back the way they came; then comes on.
    {
      const at = tall ? fr3(7.6, 2.6, -35.8) : fr3(13.8, 2.1, -27.0),
        l0 = tall ? fr3(5.2, 0.9, -20.0) : fr3(5.0, 0.9, -18.8),
        l1 = tall ? fr3(5.4, 0.9, -24.0) : fr3(5.4, 0.9, -24.4),
        lens = tall ? 0.8 : 0.72;
      cam.hold(at, l0, { lens });
      cam.shot(at, l1, 8.1, { lens, ease: 'io' });
    }
    SFX.amb('fire', 0.22, 2);
    ui.fade(0, 2.2);
    await d.wait(2.7);
    P.walk = null;
    P.stepRound = true;
    await turnTo(d, P, 0.25, 0.9);
    P.stepRound = false;
    await d.wait(0.9);
    P.stepRound = true;
    await turnTo(d, P, PI, 0.8);
    P.stepRound = false;
    on();
    await d.wait(1.0);
    // 2. Him, from in front: he looks from one to the next as they come up, stays on the last, and then looks past them, into the north.
    G.beat = 'counts';
    sgt.watch = null;
    {
      const [sx, sz] = [sgt.pos.x, sgt.pos.z];
      cam.hold([sx - 0.5, L.height(sx, sz) + 1.6, sz + 2.4], eye(sgt, 1.62), { lens: tall ? 0.9 : 0.7 });
    }
    const look = (to, dur) => {
      const y0 = sgt.lookY,
        y1 = clamp(wrap(Math.atan2(to.pos.x - sgt.pos.x, to.pos.z - sgt.pos.z) - sgt.face), -0.9, 0.9);
      return d.tween(dur, (u) => {
        sgt.lookY = lerp(y0, y1, u * u * (3 - 2 * u));
      });
    };
    for (const a of [H2.wren, H2.hale, H2.brann, P]) {
      await look(a, 0.4);
      await d.wait(0.35);
    }
    await d.wait(0.6);
    {
      const y0 = sgt.lookY;
      await d.tween(0.9, (u) => {
        const k = u * u * (3 - 2 * u);
        sgt.lookY = lerp(y0, 0.12, k);
        sgt.lookP = lerp(0, -0.2, k);
      });
    }
    await d.wait(1.6); // (past them, into the dark north: for the boy)
    // 3. The gap. From behind the corporal: the four stopped where they came to, apart, the sergeant small beyond them, and nobody
    // says anything. (Behind the cut, whoever is not at his place yet is put there.)
    G.beat = 'five';
    limp();
    for (const [a, to] of walkIn) {
      a.place(...fr(...to), PI);
      a.vel.set(0, 0, 0);
      a.gait = 1;
    }
    P.walk = null;
    P.place(mx, mz, PI);
    P.vel.set(0, 0, 0);
    // Across the frame: the corporal's back, near; then nobody, and the sergeant far off in that space, facing it; then the pair, and Wren.
    {
      const [cx, cz] = fr(STOP.me[0] + 0.2, STOP.me[1] + (tall ? 5.5 : 3.8)),
        y = L.height(cx, cz),
        [sx, sz] = [sgt.pos.x, sgt.pos.z],
        to = [sx + (tall ? 0.9 : 0.8), L.height(sx, sz) + 1.0, sz],
        k = 0.4 / Math.hypot(to[0] - cx, to[2] - cz),
        lens = tall ? 1.05 : 0.62;
      cam.hold([cx, y + 1.6, cz], to, { lens });
      await d.wait(1.5);
      cam.shot([lerp(cx, to[0], k), y + 1.6, lerp(cz, to[2], k)], to, 6.0, { lens, ease: 'io' });
    }
    // 4. And the sergeant comes across that space to the one who led them, and holds out his hand for whatever it is he has got in
    // his. Close: the fist opens, and the cord is in the other hand. He holds it, and looks at it. Nobody has said anything yet.
    sgt.live = null;
    sgt.lookY = 0;
    d.tween(0.6, (u) => {
      sgt.lookP = -0.2 * (1 - u);
    }).catch(() => {});
    const GAP = 0.98,
      toP = Math.atan2(mx - sgt.pos.x, mz - sgt.pos.z);
    sgt.go(mx - Math.sin(toP) * GAP, mz - Math.cos(toP) * GAP, 1.55);
    await d.wait(3.3);
    G.beat = 'gives';
    sgt.to = null;
    sgt.vel.set(0, 0, 0);
    sgt.place(mx, mz - GAP, 0);
    sgt.unbound = true;
    sgt.watch = null;
    P.place(mx, mz, PI);
    delete P.layer;
    P.state = 'cine';
    P.noLayer = true;
    const palm = jointedHand(sgt.rig, { ...TYPES.sergeant.look, fists: true }, 'R'),
      GIVE = pose({ shL: [-0.62, 0, -0.2], elL: [-0.98], haL: [0.1, -1.35, 0], neck: [0.34], spine: [0.06] }),
      TAKE = pose({ shR: [-0.5, 0, 0.16], elR: [-0.95], haR: [-0.1, -1.35, 0], neck: [0.36], spine: [0.05] });
    palm.hold(GRIP.reach);
    sgt.lookP = 0;
    sgt.play(C(0.8, [0, pose({ neck: [0.1] })], [0.8, TAKE]), 0.01);
    P.play(C(1.3, [0, pose({ neck: [0.3] })], [0.35, pose({ neck: [0.3] })], [1.3, GIVE]), 0.01);
    {
      const at = [mx + (tall ? 1.5 : 1.35), L.height(mx, mz) + 1.5, mz - GAP * 0.5 + 0.1],
        on = [mx + 0.05, L.height(mx, mz) + 1.08, mz - GAP * 0.5];
      cam.hold(at, on, { lens: tall ? 0.8 : 0.55 });
      cam.shot([lerp(at[0], on[0], 0.16), at[1] - 0.08, at[2]], on, 7, { lens: tall ? 0.8 : 0.55, ease: 'out' });
    }
    await d.wait(1.7);
    await d.tween(0.35, (u) => count.h.hold(GRIP.haft, GRIP.leave, u));
    count.take(null);
    await d.wait(0.1);
    count.take(palm, count.at(0.5));
    await d.tween(0.4, (u) => palm.hold(GRIP.reach, GRIP.haft, u));
    P.play(C(0.9, [0, GIVE], [0.9, pose({ neck: [0.3] })]), 0.01);
    d.tween(0.5, (u) => count.h.hold(GRIP.leave, GRIP.shut, u)).catch(() => {});
    await d.wait(1.0);
    sgt.play(C(1.0, [0, TAKE], [1.0, pose({ elR: [-1.35], haR: [-0.2, -0.9, 0], neck: [0.42] }, TAKE)]), 0.01);
    await d.wait(1.6);
    ui.fade(1, 2.2);
    await d.wait(2.9);
    for (const a of G.allies) {
      a.vel.set(0, 0, 0);
      a.layer = null;
    }
    count.stop();
    P.noLayer = false;
    P.state = 'loco';
    SFX.amb(null, 0, 1.5);
    await d.wait(1.2);
  },
});
