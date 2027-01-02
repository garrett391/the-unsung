// Most sound effects are synthesized. Music, and the steel of blows landing and being stopped, are loaded from files.
let AC = null,
  master = null,
  nbuf = null;
// Called on every tap, click and key. It wakes the context whenever it is not running: not only the
// 'suspended' of a fresh page but iOS's 'interrupted', which is what switching away from Safari leaves it in
// (owner, Nov 2026: on a phone the music stopped when he left the browser and never came back; only
// 'suspended' used to be resumed). If iOS won't wake it, the context is rebuilt and the music started again.
let waking = 0;
export function initAudio() {
  if (!AC) makeContext();
  if (!AC || AC.state === 'running' || document.hidden) return;
  try {
    const p = AC.resume();
    if (p && p.catch) p.catch(() => {});
  } catch (e) {
    /* ignore */
  }
  const ctx = AC;
  clearTimeout(waking);
  waking = setTimeout(() => {
    if (AC === ctx && AC.state !== 'running' && !document.hidden) rebuild();
  }, 900); // a tap should wake it at once: still asleep after one, it is dead
}
// Leaving the page: let the music rest (phones stop it anyway). Coming back: wake it where the browser
// allows it without a tap (desktop, Android); on iOS the next tap does it.
document.addEventListener('visibilitychange', () => {
  if (!AC) return;
  if (document.hidden) {
    if (AC.state === 'running') AC.suspend().catch(() => {});
  } else AC.resume().catch(() => {});
});
// A new context in place of one that will not wake. Decoded buffers carry over; the track that was wanted starts again from its top.
function rebuild() {
  const old = AC,
    w = want;
  try {
    old.close();
  } catch (e) {
    /* ignore */
  }
  AC = null;
  mus = null;
  amb = null;
  for (const k in ambs) delete ambs[k];
  quietAt = 0;
  makeContext();
  if (!AC) return;
  try {
    AC.resume().catch(() => {});
  } catch (e) {
    /* ignore */
  }
  if (w) {
    want = { ...w, at: 0, fade: 1.5 };
    AC.addEventListener('statechange', startMusic);
    loadTrack(w.name).then(startMusic);
  }
}
// Creating the context needs no gesture; it simply stays suspended (silent) until
// initAudio() runs from a tap, click or key, which is when browsers allow sound.
function makeContext() {
  if (AC) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain();
    master.gain.value = 0.45;
    master.connect(AC.destination);
    nbuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
    const d = nbuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (!takes.hit) loadTakes();
    if (!Object.keys(longs).length) loadLongs(); // (a rebuilt context keeps what was already decoded)
  } catch (e) {
    AC = null;
  }
}

// Music. Played through Web Audio rather than an <audio> element so loops have no gap. A
// track is decoded when first asked for, and only started once the context is really running:
// a source started while it is still suspended stutters as the context wakes. One track plays
// at a time; asking for another fades the current one out first, and the new one fades in after it.
const BASE = import.meta.env.BASE_URL,
  MUSIC_VOL = 0.55;
export const TRACKS = {
  title: 'music/title.mp3',
  blade: 'music/blade.mp3',
  sealed: 'music/sealed.mp3',
  flagstones: 'music/flagstones.mp3',
  granite: 'music/granite.mp3',
  well: 'music/well.mp3',
  hinges: 'music/hinges.mp3',
  measure: 'music/measure.mp3',
  wind: 'music/wind.mp3',
  watch: 'music/watch.mp3',
  gait: 'music/gait.mp3',
  vigil: 'music/vigil.mp3',
  hollow: 'music/hollow.mp3',
};
const bufs = new Map(); // name -> AudioBuffer, or the promise of one
let mus = null,
  want = null,
  quietAt = 0; // quietAt: when the last track faded out will be silent
function loadTrack(name) {
  if (!bufs.has(name))
    bufs.set(
      name,
      fetch(BASE + TRACKS[name])
        .then((r) => r.arrayBuffer())
        .then((b) => new Promise((ok, no) => AC.decodeAudioData(b, ok, no)))
        .then((buf) => {
          bufs.set(name, buf);
          return buf;
        })
        .catch(() => {
          bufs.delete(name); /* no music: the game plays on without it */
        }),
    );
  return Promise.resolve(bufs.get(name));
}
function startMusic() {
  if (!want || mus || !AC || AC.state !== 'running') return;
  const buf = bufs.get(want.name);
  if (!buf || !buf.getChannelData) return;
  const src = AC.createBufferSource(),
    g = AC.createGain(),
    w = want,
    t = Math.max(AC.currentTime + 0.25, w.at); // a beat for the output to settle, and the old track gone
  src.buffer = buf;
  src.loop = w.loop;
  g.gain.setValueAtTime(0, AC.currentTime);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(MUSIC_VOL * w.vol, t + w.fade);
  src.connect(g);
  g.connect(AC.destination);
  src.start(t);
  mus = { src, g, name: w.name };
  if (!w.loop)
    src.onended = () => {
      if (mus && mus.src === src) {
        mus = null;
        want = null;
      }
    };
}
function fadeOut(fade) {
  // returns when the track will be silent
  if (!mus || !AC) return quietAt;
  const { src, g } = mus,
    t = AC.currentTime;
  mus = null;
  try {
    // Fade from wherever the volume is now, including part-way through the fade-in. Not
    // cancelAndHoldAtTime: in Chrome it drops a finished fade-in to half volume at once.
    const v = g.gain.value;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(v, t);
    g.gain.linearRampToValueAtTime(0, t + fade);
    src.stop(t + fade + 0.05);
  } catch (e) {
    /* ignore */
  }
  return (quietAt = t + fade);
}
// playMusic('blade', { loop, fade: seconds to come in, cross: seconds for the old track to go out first, over: overlap the two instead, vol })
export function playMusic(name, o = {}) {
  makeContext();
  if (!AC || (want && want.name === name)) return;
  const q = fadeOut(o.cross == null ? 2 : o.cross),
    at = o.over ? 0 : q; // over: the new track comes in while the old goes out (a true crossfade, no gap)
  want = { name, at, loop: o.loop !== false, fade: o.fade == null ? 3 : o.fade, vol: o.vol == null ? 1 : o.vol };
  AC.removeEventListener('statechange', startMusic);
  AC.addEventListener('statechange', startMusic);
  loadTrack(name).then(startMusic);
}
// Raise or lower the track that is playing (or on its way in) without restarting it: vol is 0 to 1 of the music's level.
// soft: the level follows an eased curve, so a slow return from near silence creeps in instead of jumping up in its first second (a straight ramp in gain is heard as most of the rise at once).
export function musicVol(vol, dur = 2, soft = false) {
  if (want) want.vol = vol;
  if (!mus || !AC) return;
  try {
    const g = mus.g.gain,
      t = AC.currentTime,
      v = g.value,
      to = MUSIC_VOL * vol;
    g.cancelScheduledValues(t);
    g.setValueAtTime(v, t);
    if (!soft || dur <= 0) {
      g.linearRampToValueAtTime(to, t + dur);
      return;
    }
    const n = 64,
      c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1),
        e = u * u * (3 - 2 * u);
      c[i] = v + (to - v) * (to > v ? e * e : e);
    }
    g.setValueCurveAtTime(c, t + 0.01, dur);
  } catch (e) {
    /* ignore */
  }
}
export function preloadMusic(...names) {
  makeContext();
  if (AC) for (const n of names) loadTrack(n);
}
// Everything silent, or back (the testing aids' fast-forward, main.js: a scene run through in a second would play all its sounds at once).
export function muteAll(on) {
  if (AC && master)
    try {
      master.gain.setTargetAtTime(on ? 0 : 0.45, AC.currentTime, 0.03);
    } catch (_) {
      /* ignore */
    }
}
// Whatever is still sounding ends here, the bed under the place too, and what is played from now on is heard as ever (back to the title,
// main.js: a long rumble begun in a scene would go on over it). The music has a way out of its own and is not touched.
export function hush(fade = 0.15) {
  stopPull();
  ambience(null, 0, fade);
  if (!AC || !master) return;
  const old = master.gain,
    t = AC.currentTime;
  try {
    old.cancelScheduledValues(t);
    old.setValueAtTime(old.value, t);
    old.linearRampToValueAtTime(0, t + fade);
    master = AC.createGain();
    master.gain.value = 0.45;
    master.connect(AC.destination);
  } catch (_) {
    /* ignore */
  }
}
export function stopMusic(fade = 2.5) {
  want = null;
  fadeOut(fade);
}
// Drop decoded tracks that are not playing (a few minutes of stereo is tens of megabytes).
export function forgetMusic() {
  for (const k of [...bufs.keys()]) if (!(mus && mus.name === k) && !(want && want.name === k)) bufs.delete(k);
}

// Recorded steel for the blows that land or are stopped (docs/music.md has the source). Each
// kind has a few takes; one is picked at random, never the same twice running, at a slightly
// varied pitch. Until they have loaded, or if they fail to, the synthesized versions play.
const TAKES = {
    hit: 5,
    big: 3,
    clang: 4,
    parry: 4,
    hurt: 4,
    grunt: 2,
    pierce: 1,
    stick: 4,
    charged: 4,
    shatter: 3,
    pane: 1,
    sunder: 1,
    bite: 1,
    slam: 1,
    shout: 5,
    roar: 1,
    rap: 3,
  },
  takes = {},
  lastTake = {};
// (hurt to pane, cue excepted: cut from the Sonniss GDC bundles, Dec 2026; docs/music.md says which recording each is. Chosen by measurement, unheard.)
// Footsteps (docs/music.md has the sources): cut from two of Nox_Sound's recordings, one step to a file, evened out.
// 'sand' is a walk, 'run' a run on the same sand, 'gravel' a walk on gravel (also standing in for stone, until there is a stone recording).
const STEPS = { sand: 10, run: 9, gravel: 6 };
function loadTakes() {
  const get = (k, url) =>
    fetch(url)
      .then((r) => r.arrayBuffer())
      .then((b) => new Promise((ok, no) => AC.decodeAudioData(b, ok, no)))
      .then((buf) => takes[k].push(buf))
      .catch(() => {});
  for (const k in TAKES) {
    takes[k] = [];
    for (let i = 1; i <= TAKES[k]; i++) get(k, `${BASE}sfx/${k}${i}.wav`);
  }
  for (const k in STEPS) {
    takes['step-' + k] = [];
    for (let i = 1; i <= STEPS[k]; i++) get('step-' + k, `${BASE}sfx/step-${k}${i}.mp3`);
  }
}
// Longer recorded effects that a scene starts and stops: SFX.quake() returns a stop(fade).
const LONG = { quake: 'sfx/quake.mp3', pull: 'sfx/pull.mp3' },
  longs = {};
let rumT = -9;
function loadLongs() {
  for (const k in LONG)
    fetch(BASE + LONG[k])
      .then((r) => r.arrayBuffer())
      .then((b) => new Promise((ok, no) => AC.decodeAudioData(b, ok, no)))
      .then((buf) => {
        longs[k] = buf;
      })
      .catch(() => {});
}
// o.at: seconds into the file to start from; o.in: a fade in; o.lp: a low-pass cutoff (the vault's quake as a rumble under sand);
// o.len: if given, it ends by itself that many seconds in, fading over its last o.out.
function long(name, vol, o = {}) {
  const none = () => {};
  if (!AC || !longs[name]) return none;
  try {
    const s = AC.createBufferSource(),
      g = AC.createGain(),
      t0 = AC.currentTime;
    s.buffer = longs[name];
    let out = s;
    if (o.lp) {
      const f = AC.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lp;
      s.connect(f);
      out = f;
    }
    if (o.in) {
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol, t0 + o.in);
    } else g.gain.value = vol;
    out.connect(g);
    g.connect(master);
    s.start(0, o.at || 0);
    if (o.len) {
      const t1 = t0 + o.len,
        fo = Math.min(o.out || 0.5, o.len - (o.in || 0));
      g.gain.setValueAtTime(vol, t1 - fo);
      g.gain.linearRampToValueAtTime(0, t1);
      s.stop(t1 + 0.05);
    }
    return (fade = 1) => {
      try {
        const t = AC.currentTime;
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(g.gain.value, t);
        g.gain.linearRampToValueAtTime(0, t + fade);
        s.stop(t + fade + 0.05);
      } catch (e) {
        /* ignore */
      }
    };
  } catch (e) {
    return none;
  }
}
// The pull of the open Glass Door on the Usurper as he hangs there (docs/music.md): one recording that opens at full force and
// has its own rise in it. The scene moves only how loud it is (owner, 28 Dec 2026: one whose pitch and top moved with the scene
// was "a little too cartoonish"): `to(k, sec)`, `end(sec)`. resetWorld ends one that its scene never got to (`stopPull`).
// `on` (owner, 30 Dec 2026: "keep that windy noise playing the whole way through until the courtyard is cleaned up"): it goes on for as
// long as it is wanted, in a loop with no seam, and comes up from next to nothing.
let pulling = null;
export const stopPull = () => pulling?.end(0.2);
// It comes up over `rise` seconds from half of that (owner, 29 Dec 2026: from his silent flight to all of it at once was "a
// little jarring", and all of it was too loud).
function pull(vol, rise, on) {
  stopPull();
  const none = { to() {}, end() {} };
  if (!AC || !longs.pull) return none;
  try {
    const s = AC.createBufferSource(),
      g = AC.createGain();
    let over = false;
    s.buffer = on ? (longs.pullOn ??= looped(longs.pull, 1)) : longs.pull;
    s.loop = !!on;
    g.gain.value = vol * (on ? 0.08 : 0.5);
    s.connect(g);
    g.connect(master);
    s.start();
    const go = (v, sec) => {
      const t = AC.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(v, t + sec);
      return t + sec;
    };
    go(vol, rise);
    const me = {
      to: (k, sec) => {
        if (!over) go(vol * k, sec);
      },
      end: (sec) => {
        if (over) return;
        over = true;
        if (pulling === me) pulling = null;
        s.stop(go(0, sec) + 0.05);
      },
    };
    return (pulling = me);
  } catch (e) {
    return none;
  }
}
// A bed of sound under a place (`SFX.amb('birds', vol, fade)`; `SFX.amb(null, 0, fade)` to end it): one at a time, fetched when
// first asked for, looped. The loop is made here from the decoded samples (the tail faded over the head), since an mp3's
// padding would leave a gap. resetWorld ends it.
// (Director's audit, Dec 2026, item 12: beds under places, so that music can be left out. 'wind': open desert. 'fire': a
// fire near by, the picket at night and the burning court. 'room': the air of the halls and the vault. resetWorld picks one
// by the place; asking for the bed that is already playing leaves it running.)
const AMB = {
    birds: 'sfx/birds.mp3',
    wind: 'sfx/wind.mp3',
    fire: 'sfx/fire.mp3',
    room: 'sfx/room.mp3',
    brawl: 'sfx/brawl.mp3',
  }, // (brawl: the company round the muster's ring)
  ambs = {};
let amb = null,
  ambWant = null;
function looped(buf, x = 2.5) {
  const sr = buf.sampleRate,
    cut = (0.1 * sr) | 0,
    X = (x * sr) | 0,
    src = buf.getChannelData(0),
    n = src.length - cut * 2 - X;
  if (n < X * 2) return buf;
  const out = AC.createBuffer(1, n, sr),
    d = out.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = src[cut + i];
  for (let i = 0; i < X; i++) {
    const u = i / X;
    d[i] = d[i] * Math.sqrt(u) + src[cut + n + i] * Math.sqrt(1 - u);
  } // the end runs on under the start
  return out;
}
function ambience(name, vol = 0.3, fade = 3) {
  if (name && name === ambWant) {
    if (amb && AC)
      try {
        const t = AC.currentTime,
          g = amb.g;
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(g.gain.value, t);
        g.gain.linearRampToValueAtTime(vol, t + fade);
      } catch (e) {
        /* ignore */
      }
    return;
  } // the bed already playing: only its level changes (the yard's own wind brought up for the roping: it used to be left as it was)
  if (amb && AC) {
    const { s, g } = amb;
    amb = null;
    try {
      const t = AC.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0, t + fade);
      s.stop(t + fade + 0.05);
    } catch (e) {
      /* ignore */
    }
  }
  ambWant = name || null;
  if (!name) return;
  makeContext();
  if (!AC) return;
  const start = () => {
    if (ambWant !== name || amb || !ambs[name] || !ambs[name].getChannelData) return;
    try {
      const s = AC.createBufferSource(),
        g = AC.createGain(),
        t = AC.currentTime;
      s.buffer = ambs[name];
      s.loop = true;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + fade);
      s.connect(g);
      g.connect(master);
      s.start();
      amb = { s, g };
    } catch (e) {
      /* ignore */
    }
  };
  if (!ambs[name])
    ambs[name] = fetch(BASE + AMB[name])
      .then((r) => r.arrayBuffer())
      .then((b) => new Promise((ok, no) => AC.decodeAudioData(b, ok, no)))
      .then((buf) => {
        ambs[name] = looped(buf);
        start();
      })
      .catch(() => {
        delete ambs[name];
      });
  else start();
}
function take(kind, vol, rate = 1, jit = 0.06) {
  // jit: how far the pitch may wander either way (0 for a cue that should always sound the same)
  const list = takes[kind];
  if (!AC || !list || !list.length) return false;
  try {
    let i = (Math.random() * list.length) | 0;
    if (list.length > 1 && i === lastTake[kind]) i = (i + 1) % list.length;
    lastTake[kind] = i;
    const s = AC.createBufferSource(),
      g = AC.createGain();
    s.buffer = list[i];
    s.playbackRate.value = rate * (1 - jit + Math.random() * jit * 2);
    g.gain.value = vol;
    s.connect(g);
    g.connect(master);
    s.start();
    return true;
  } catch (e) {
    return false;
  }
}
function tone(f, dur, type, vol, to, delay) {
  if (!AC) return;
  try {
    const t = AC.currentTime + (delay || 0),
      o = AC.createOscillator(),
      g = AC.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  } catch (e) {
    /* ignore */
  }
}
function noise(dur, vol, f0, f1, ft, q) {
  if (!AC) return;
  try {
    const t = AC.currentTime,
      s = AC.createBufferSource(),
      fl = AC.createBiquadFilter(),
      g = AC.createGain();
    s.buffer = nbuf;
    s.loop = true;
    fl.type = ft || 'bandpass';
    fl.Q.value = q || 1;
    fl.frequency.setValueAtTime(f0, t);
    fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(fl);
    fl.connect(g);
    g.connect(master);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  } catch (e) {
    /* ignore */
  }
}
// Noise that builds and then falls away (noise() only decays): rise seconds up to vol, then fall seconds down, the filter
// sweeping from f0 to f1 over the whole.
function swell(rise, fall, vol, f0, f1, ft, q) {
  if (!AC) return;
  try {
    const t = AC.currentTime,
      s = AC.createBufferSource(),
      fl = AC.createBiquadFilter(),
      g = AC.createGain();
    s.buffer = nbuf;
    s.loop = true;
    fl.type = ft || 'bandpass';
    fl.Q.value = q || 1;
    fl.frequency.setValueAtTime(f0, t);
    fl.frequency.exponentialRampToValueAtTime(f1, t + rise + fall);
    g.gain.setValueAtTime(0.0008, t);
    g.gain.exponentialRampToValueAtTime(vol, t + rise);
    g.gain.exponentialRampToValueAtTime(0.0008, t + rise + fall);
    s.connect(fl);
    fl.connect(g);
    g.connect(master);
    s.start(t, Math.random() * 0.5);
    s.stop(t + rise + fall + 0.02);
  } catch (e) {
    /* ignore */
  }
}
// Steel on steel: a noise scrape plus a few inharmonic partials that die fast, so it
// reads as metal rather than a musical ping.
function steel(base, vol, ring) {
  noise(0.06, vol * 1.4, 4200, 1800, 'bandpass', 0.9);
  [1, 2.76, 5.4, 8.9].forEach((m, i) =>
    tone(base * m, ring / (1 + i * 0.7), 'triangle', vol / (1 + i * 1.3), base * m * 0.985),
  );
}
let gruntAt = -9;
export const SFX = {
  swing: (p = 1) => noise(0.17, 0.22, 700 * p, 3000 * p, 'bandpass', 1.4),
  hit: () => {
    if (!take('hit', 0.85)) noise(0.11, 0.5, 2400, 400, 'bandpass', 0.7);
    tone(120, 0.13, 'triangle', 0.3, 48);
  }, // the recorded cut, over a low thump for weight
  big: () => {
    if (!take('big', 1.0, 0.92)) noise(0.2, 0.6, 1800, 200, 'bandpass', 0.6);
    tone(90, 0.25, 'triangle', 0.45, 35);
  },
  // (k: how loud, for steel some way off)
  clang: (k = 1) => {
    if (!take('clang', 0.8 * k)) {
      steel(410, 0.09 * k, 0.16);
      noise(0.09, 0.3 * k, 900, 300, 'bandpass', 0.8);
    }
  },
  // Glass breaking: a recorded small break for a glass blade; big adds a thick plate going over, for the door in the sand.
  shatter: (big) => {
    if (big) take('pane', 0.9, 1, 0.03);
    if (!take('shatter', big ? 0.5 : 0.7)) {
      noise(0.55, 0.2, 9000, 3200, 'highpass', 0.9);
      steel(2300, 0.09, 0.5);
      steel(3400, 0.07, 0.38);
      steel(1650, 0.07, 0.7);
    }
  },
  // The sword the Door shuts on, and what is round it: each made of several recordings, in a church's echo (docs/music.md).
  sunder: () => {
    if (!take('sunder', 1, 1, 0)) SFX.shatter();
  },
  bite: () => {
    if (!take('bite', 0.8, 1, 0)) SFX.clang();
  }, // its point driven into the stone beside the Door
  slam: () => {
    if (!take('slam', 1, 1, 0)) SFX.boom();
  }, // the leaves of the Glass Door meeting
  pull: (vol = 0.86, rise = 0.5, on = false) => pull(vol, rise, on),
  // A life spent off a Veiled (Enemy.spend): the same recorded break, quieter and higher, so it is not taken for his blade going.
  chip: () => {
    if (!take('shatter', 0.3, 1.45)) {
      noise(0.25, 0.12, 9000, 4200, 'highpass', 0.9);
      steel(3800, 0.05, 0.3);
    }
  },
  parry: () => {
    if (!take('parry', 1.0, 1.06)) {
      steel(560, 0.13, 0.32);
      noise(0.28, 0.16, 6000, 2200, 'bandpass', 1.2);
    }
    tone(140, 0.16, 'triangle', 0.22, 70);
  },
  roll: () => noise(0.26, 0.14, 250, 800, 'bandpass', 0.8),
  // A foot landing (kind: 'sand', 'run' or 'gravel'; no synthesized fallback: until they load, steps are silent).
  step: (kind, vol, rate = 1) => take('step-' + kind, vol, rate),
  // The captain is struck: a recorded heavy blade into a body. No pitched tone (owner, Nov 2026: the old falling sawtooth
  // sounded like an 8-bit game). low: he is under 35 hp, and only then a man's short grunt goes under it,
  // quiet, at most every 1.6 s (owner, 2 Dec 2026: on every blow the grunts felt out of place). heavy: a heavy blow; a light
  // one is quieter (owner, 2 Dec 2026: the wet of it was a little much for light hits, and right for heavy ones).
  hurt: (low, heavy) => {
    if (!take('hurt', heavy ? 0.75 : 0.5)) {
      noise(0.2, 0.6, 420, 80, 'lowpass', 0.9);
      noise(0.1, 0.1, 5600, 3200, 'bandpass', 1.4);
    }
    if (low && AC && AC.currentTime - gruntAt > 1.6 && take('grunt', 0.38, 1, 0.04)) gruntAt = AC.currentTime;
  },
  // A javelin striking home: a recorded arrow's hit, pitched down for the heavier shaft.
  pierce: () => {
    if (!take('pierce', 0.8)) {
      if (!take('clang', 0.32, 0.55)) noise(0.06, 0.3, 2600, 900, 'bandpass', 1.2);
      noise(0.08, 0.5, 1400, 160, 'lowpass', 1);
    }
  },
  // Somebody taken from behind (actors/stealth.js): the blade, low and close, and nothing of him but his breath; and the man let down. `k`: how near.
  hush: (k = 1) => {
    if (!take('pierce', 0.42 * k, 0.78)) noise(0.08, 0.3 * k, 1200, 160, 'lowpass', 1);
    noise(0.34, 0.1 * k, 900, 260, 'bandpass', 0.7);
  },
  lay: (k = 1) => {
    if (!take('step-sand', 0.42 * k, 0.72)) noise(0.12, 0.16 * k, 420, 120, 'lowpass', 1);
  },
  // The company round the ring at the muster: a few men's shout together, a longer one, and swords knocked on shields (docs/music.md). `k`: how loud.
  cheer: (k = 1) => take('shout', 0.34 * k, 1, 0.07),
  roar: (k = 1) => take('roar', 0.42 * k, 1, 0.03),
  rap: (k = 1) => take('rap', 0.4 * k, 1, 0.08),
  // A javelin that misses goes into the sand: a recorded spade going into sand over a soft thud.
  stick: () => {
    if (!take('stick', 0.5)) {
      noise(0.1, 0.22, 600, 120, 'lowpass', 1);
      noise(0.07, 0.06, 2400, 1200, 'bandpass', 1);
    }
  },
  // an enemy draws back to strike: a short breath of cloth and leather, not a beep
  tele: () => noise(0.16, 0.12, 380, 1100, 'bandpass', 0.9),
  // The heavy blow is wound up full: the blade turning in the hand, a short recorded scrape of steel that rises and stops, no ring.
  // (Owner, 19 Nov 2026: the old rising triangle tone sounded like a 16-bit game; no pitched sweep.)
  charged: () => {
    if (!take('charged', 0.42)) {
      noise(0.32, 0.1, 1800, 5200, 'bandpass', 1.6);
      noise(0.12, 0.08, 300, 900, 'bandpass', 0.8);
      steel(1240, 0.018, 0.28);
    }
  },
  // The killing blow over the Usurper, raised and held (owner, 30 Nov 2026: the charged cue's little ring of steel at the
  // top read as a cheesy ding). A low rush that gathers through the raise, a breath of steel under it, no pitched ring;
  // at the top (top()) a dull weight settles. Synthesized.
  gather: (sec = 1) => {
    swell(sec, 0.5, 0.32, 70, 260, 'lowpass', 0.8);
    swell(sec * 0.9, 0.35, 0.035, 1400, 3200, 'bandpass', 1.2);
  },
  top: () => {
    noise(0.45, 0.32, 260, 60, 'lowpass', 0.8);
    tone(58, 0.5, 'sine', 0.3, 40);
  },
  // A heel driven into a breastplate (the kick that puts the Usurper through the Door, owner 3 Dec 2026): the recorded clang
  // an octave down, so it is plate struck dull rather than steel ringing, a heavy blow under it, and a low thump for the weight. No sweep.
  kick: () => {
    if (!take('clang', 0.55, 0.5, 0.03)) noise(0.14, 0.5, 900, 120, 'lowpass', 0.8);
    take('big', 0.6, 0.72, 0.03);
    tone(62, 0.34, 'sine', 0.55, 30);
    noise(0.32, 0.4, 360, 55, 'lowpass', 0.7);
  },
  quake: (vol = 1.6, o) => long('quake', vol, o), // the vault shaking; the file is normalized to -16 LUFS, quieter than the blows, so it is lifted here
  // A Veiled getting back up in a fight (owner, 20 Dec 2026, his idea): a short low rumble under him, the ground and not him (they
  // make no sound). The same quake as the one under the pale one rising, cut short: its steady middle, low-passed a little higher
  // than the scenes' (felt more than heard there) so a phone's speaker gives some of it. Two never start within 0.8 s of each other.
  rumble: (vol = 1) => {
    if (!AC || AC.currentTime - rumT < 0.8) return;
    rumT = AC.currentTime;
    long('quake', 0.8 * vol, { at: 1.6, in: 0.25, lp: 320, len: 1.7, out: 0.9 });
  },
  boom: () => {
    noise(0.55, 0.7, 500, 50, 'lowpass', 0.7);
    tone(74, 0.5, 'sine', 0.6, 30);
  },
  die: () => noise(0.7, 0.22, 2600, 160, 'bandpass', 0.5),
  amb: ambience,
  cue: () => {
    tone(587, 0.34, 'sine', 0.13);
    tone(880, 0.5, 'sine', 0.105, null, 0.1);
  }, // a new objective or hint: two soft notes (owner, 2 Dec 2026: louder; it was hard to hear) (owner, 2 Dec 2026: kept over a recorded tick of steel, which was a downgrade; a struck gong or cymbal might do, and the Sonniss picks have none)
  blip: (k = 1) => noise(0.035, 0.05 * k, 1800, 1400, 'bandpass', 1.5),
  learn: () => {
    tone(98, 0.9, 'triangle', 0.16, 96);
    tone(147, 0.9, 'triangle', 0.08, 145, 0.04);
    noise(0.3, 0.12, 200, 90, 'lowpass');
  },
  fall: () => {
    [294, 247, 196, 147].forEach((f, i) => tone(f, 0.8, 'triangle', 0.1, null, i * 0.22));
  },
  dawn: () => {
    [262, 330, 392, 523, 659].forEach((f, i) => tone(f, 2.2, 'sine', 0.08, null, i * 0.35));
  },
  flame: () => {
    noise(0.9, 0.5, 200, 1800, 'bandpass', 0.6);
    tone(60, 0.8, 'sine', 0.4, 40);
  },
};
