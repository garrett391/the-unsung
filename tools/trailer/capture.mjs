// Footage for a trailer: one take of the game, every frame at 60 a second and the game's own sound with it.
//   npm run build && node tools/trailer/capture.mjs <take> [<take> ...]      (the takes are in takes.mjs; `list` names them)
// Each take comes out as trailer/takes/<take>.mp4 (and <take>.wav, its sound alone), with a sheet of stills, <take>.jpg.
// `CHROME`: the browser (Edge on this machine, by default). `KEEP=1`: the frames are left in trailer/frames/<take>.
//
// How it keeps time. The game is stepped by hand (`G.manual`), a sixtieth of a second a frame, however long a frame takes to shoot:
//   - timers (`setTimeout`, `setInterval`) go by a clock of the page's own that is moved on with each frame;
//   - CSS transitions and animations (fades, the letterbox, the cards) are held and moved on the same way;
//   - sound is made in an OfflineAudioContext put in the place of the real one, and rendered a frame's length at a time.
// So what is seen and heard is what a player has at an even sixty frames a second.
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { TAKES } from './takes.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..'),
  dist = process.env.DIST || join(root, 'dist'),
  out = join(root, 'trailer');
const names = process.argv.slice(2);
if (!names.length || names[0] === 'list') {
  console.log(Object.keys(TAKES).join('\n'));
  process.exit(0);
}
const MIME = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};
const server = http
  .createServer(async (q, s) => {
    try {
      const u = decodeURIComponent(q.url.split('?')[0]),
        f = join(dist, u === '/' ? 'index.html' : u);
      s.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
      s.end(await readFile(f));
    } catch {
      if (!s.headersSent) s.writeHead(404);
      s.end();
    }
  })
  .listen(0);
const browser = await chromium.launch({
  executablePath: process.env.CHROME || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'],
});

// What is put into the page before any of the game runs.
const inPage = () => {
  let seed = 20270101;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const RATE = 48000,
    Q = 128,
    SECS = 240;
  const Native = window.OfflineAudioContext;
  let ac = null,
    begun = false,
    at = 0;
  class Shim extends Native {
    constructor() {
      super(2, RATE * SECS, RATE);
      ac = this;
    }
    get state() {
      return 'running';
    }
    resume() {
      return Promise.resolve();
    }
    suspend() {
      return Promise.resolve();
    }
    close() {
      return Promise.resolve();
    }
  }
  window.AudioContext = window.webkitAudioContext = Shim;
  const real = {
    st: window.setTimeout.bind(window),
    ct: window.clearTimeout.bind(window),
    si: window.setInterval.bind(window),
    ci: window.clearInterval.bind(window),
  };
  let virtual = false,
    vt = 0,
    ids = 1e7;
  const due = new Map();
  window.setTimeout = (fn, ms = 0, ...a) => {
    if (!virtual || ms < 1 || typeof fn !== 'function') return real.st(fn, ms, ...a);
    due.set(++ids, { at: vt + ms, fn, a });
    return ids;
  };
  window.setInterval = (fn, ms = 0, ...a) => {
    if (!virtual || typeof fn !== 'function') return real.si(fn, ms, ...a);
    due.set(++ids, { at: vt + ms, fn, a, every: Math.max(1, ms) });
    return ids;
  };
  window.clearTimeout = window.clearInterval = (i) => {
    due.delete(i);
    real.ct(i);
    real.ci(i);
  };
  const held = new WeakSet();
  const T = (window.TRAILER = {
    real,
    get time() {
      return at;
    },
    // from here on the page's clocks are the game's
    hold() {
      virtual = true;
      for (const a of document.getAnimations()) {
        held.add(a);
        a.pause();
      }
    },
    // one frame's length of timers, transitions and sound
    async tick(sec) {
      const ms = sec * 1000;
      vt += ms;
      for (let n = 0; n < 1000; n++) {
        let next = null,
          id = 0;
        for (const [i, d] of due)
          if (d.at <= vt && (!next || d.at < next.at)) {
            next = d;
            id = i;
          }
        if (!next) break;
        if (next.every) next.at += next.every;
        else due.delete(id);
        try {
          next.fn(...next.a);
        } catch (e) {
          console.error(e);
        }
      }
      for (const a of document.getAnimations()) {
        if (!held.has(a)) {
          held.add(a);
          a.pause();
          a.currentTime = 0;
        }
        a.currentTime = (+a.currentTime || 0) + ms;
        const end = a.effect ? a.effect.getComputedTiming().endTime : Infinity;
        if (Number.isFinite(+end) && a.currentTime >= end) a.finish();
      }
      await T.sound(sec);
    },
    async sound(sec) {
      if (!ac) return;
      at += sec;
      const to = (Math.ceil((at * RATE) / Q) * Q) / RATE;
      if (to <= ac.currentTime) return;
      const p = Native.prototype.suspend.call(ac, to);
      if (!begun) {
        begun = true;
        ac.startRendering().then((b) => (T.buffer = b));
      } else Native.prototype.resume.call(ac);
      await p;
    },
    // the sound between two times, as a WAV in base64
    async wav(from, to) {
      if (!ac) return '';
      if (!begun) {
        begun = true;
        ac.startRendering().then((b) => (T.buffer = b));
      } else if (!T.buffer) Native.prototype.resume.call(ac).catch(() => {});
      while (!T.buffer) await new Promise((r) => real.st(r, 50));
      const a = Math.floor(from * RATE),
        n = Math.floor((to - from) * RATE),
        L = T.buffer.getChannelData(0),
        R = T.buffer.getChannelData(1),
        v = new DataView(new ArrayBuffer(44 + n * 4)),
        str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
      str(0, 'RIFF');
      v.setUint32(4, 36 + n * 4, true);
      str(8, 'WAVEfmt ');
      v.setUint32(16, 16, true);
      v.setUint16(20, 1, true);
      v.setUint16(22, 2, true);
      v.setUint32(24, RATE, true);
      v.setUint32(28, RATE * 4, true);
      v.setUint16(32, 4, true);
      v.setUint16(34, 16, true);
      str(36, 'data');
      v.setUint32(40, n * 4, true);
      let peak = 0;
      for (let i = 0; i < n; i++) {
        const l = L[a + i],
          r = R[a + i];
        peak = Math.max(peak, Math.abs(l), Math.abs(r));
        v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, l)) * 32767, true);
        v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, r)) * 32767, true);
      }
      T.peak = peak;
      const u = new Uint8Array(v.buffer);
      let s = '';
      for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
      return btoa(s);
    },
  });
};

const ffmpeg = (...a) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a], { stdio: 'inherit' });
  if (r.status) throw new Error('ffmpeg failed');
};

// A take (takes.mjs): { stage, set, go(S), opts, secs, cuts: { name: [from, to] }, music }. Its clock starts when `go` is done
// (or as the stage begins), and `cuts` are in its seconds. `SURVEY=1`: no cuts are shot; a still every third of a second of all
// `secs` goes on sheets, trailer/survey/<take>-<n>.jpg, each with its second on it, to choose the cuts from.
const SURVEY = !!process.env.SURVEY,
  EVERY = 20;
for (const arg of names) {
  const [name, only] = arg.split('.'),
    take = TAKES[name];
  if (!take) {
    console.log('no such take:', name);
    continue;
  }
  const cuts = SURVEY
    ? []
    : Object.entries(take.cuts || {})
        .filter(([k]) => !only || k === only)
        .map(([k, [a, b]]) => ({
          k,
          a: Math.round(a * 60),
          b: Math.round(b * 60),
          n: 0,
          dir: join(out, 'frames', `${name}.${k}`),
        }));
  const sdir = join(out, 'frames', `${name}.survey`);
  for (const d of SURVEY ? [sdir] : cuts.map((c) => c.dir)) {
    await rm(d, { recursive: true, force: true });
    await mkdir(d, { recursive: true });
  }
  await mkdir(join(out, 'takes'), { recursive: true });
  await mkdir(join(out, 'survey'), { recursive: true });
  const total = Math.round((SURVEY ? take.secs : Math.max(0, ...cuts.map((c) => c.b / 60))) * 60);
  // 1280 x 720 drawn at one and a half times: 1920 x 1080, with the HUD and the words at the size a player's screen has them
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: SURVEY ? 0.5 : 1.5,
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => {
    if (e.message !== 'abort') console.log('PAGE ERROR', (e.stack || e.message).slice(0, 600));
  });
  await page.addInitScript(inPage);
  if (!take.music) await page.route('**/music/**', (r) => r.abort()); // (the trailer has one piece of music of its own laid over all of it)
  await page.goto(`http://localhost:${server.address().port}/?gfx=ultra`);
  await page.waitForTimeout(2500);
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F13' })); // (the game makes its sound at the first key)
    window.BOT = { f: 0 };
  });
  const S = {
    page,
    eval: (fn, arg) => page.evaluate(fn, arg),
    // Into a chapter, as the tests go: the title put away, the stage begun.
    start: (stage, set = {}) =>
      page.evaluate(
        ([stage, set]) => {
          for (const id of ['title', 'chron']) document.getElementById(id).style.display = 'none';
          document.getElementById('hud').style.visibility = 'visible';
          G.manual = true;
          G.auto = false;
          G.running = true;
          Object.assign(G, set);
          G.player.setVisible(true);
          G.runFrom(G.STAGES.findIndex((s) => s.name === stage));
        },
        [stage, set],
      ),
    // `frames` of the game, or until `until` holds. `o.fast`: as the playtest does, waits and lines skipped, nothing heard.
    // `o.draw`: the last of them is drawn. Otherwise at the game's own pace, unseen.
    // `o.bot`: he fights whoever is nearest; `o.act`: a line of code run each frame; `o.tap`: cards are tapped through; `o.god`: unhurt.
    step: (frames, until, o = {}) =>
      page.evaluate(
        async ([frames, until, o]) => {
          const p = G.player;
          G.auto = !!o.fast;
          if (!o.fast) TRAILER.hold();
          for (let i = 0; i < frames; i++) {
            if (o.bot && p.controlEnabled) {
              let e = null,
                bd = 1e9;
              for (const x of G.targets().filter((e) => !e.dead && e.root.visible)) {
                const d = p.dist(x);
                if (d < bd) {
                  bd = d;
                  e = x;
                }
              }
              if (e) {
                p.lock = e;
                G.keys.KeyW = bd > 2.3;
                if (bd < 2.9 && BOT.f++ % 14 === 0) G.press(o.heavy && BOT.f % 3 === 0 ? 'h' : 'l');
              } else G.keys.KeyW = false;
            }
            if (o.act) eval(o.act);
            if (o.god) p.hp = Math.max(p.hp, 100);
            if (o.tap) G.confirm = true;
            G.step(1 / 60, !(o.draw && i === frames - 1));
            for (let k = 0; k < 24; k++) await null;
            if (!o.fast) await TRAILER.tick(1 / 60);
            if (until && eval(until)) return true;
          }
          return false;
        },
        [frames, until || '', o],
      ),
    async run(sec, until, o = {}) {
      for (let left = Math.round(sec * 60); left > 0; left -= 30)
        if (await S.step(Math.min(30, left), until, o)) return true;
      return false;
    },
    fast: (sec, until, o = {}) => S.run(sec, until, { ...o, fast: true }),
    log: (...a) => console.log(name, ...a),
  };
  const began = Date.now();
  try {
    if (take.stage) await S.start(take.stage, take.set);
    if (take.go) await take.go(S);
    const o = take.opts || {},
      want = (f) => (SURVEY ? f % EVERY === 0 : cuts.some((c) => f >= c.a && f < c.b));
    for (let f = 0; f < total;) {
      if (!want(f)) {
        let k = 1;
        while (k < 30 && f + k < total && !want(f + k)) k++;
        await S.step(k, '', o);
        f += k;
        continue;
      }
      const c = cuts.find((c) => f >= c.a && f < c.b);
      if (c && f === c.a) c.t0 = await page.evaluate(() => TRAILER.time);
      await S.step(1, '', { ...o, draw: true });
      await page.screenshot({
        path: SURVEY
          ? join(sdir, `f${String(f / EVERY).padStart(5, '0')}.jpg`)
          : join(c.dir, `f${String(c.n++).padStart(5, '0')}.jpg`),
        type: 'jpeg',
        quality: SURVEY ? 80 : 96,
      });
      f++;
      if (c && f === c.b) c.t1 = await page.evaluate(() => TRAILER.time);
      if (f % 600 === 0) console.log(name, (f / 60).toFixed(0) + ' s');
    }
  } catch (e) {
    console.log(name, 'FAILED', e.message);
  }
  if (SURVEY) {
    ffmpeg(
      '-framerate',
      '1',
      '-i',
      join(sdir, 'f%05d.jpg'),
      '-vf',
      `scale=400:225,drawtext=fontfile='C\\:/Windows/Fonts/arial.ttf':text='%{eif\\:n*${EVERY}/60\\:d}.%{eif\\:mod(n*${EVERY}\\,60)/6\\:d}':fontcolor=yellow:fontsize=22:x=6:y=4:box=1:boxcolor=black@0.6,tile=8x6`,
      '-q:v',
      '4',
      join(out, 'survey', `${name}-%d.jpg`),
    );
    await rm(sdir, { recursive: true, force: true });
  }
  for (const c of cuts) {
    if (!c.n || c.t1 === undefined) {
      console.log(name, c.k, 'not shot');
      continue;
    }
    const wav = await page.evaluate(([a, b]) => TRAILER.wav(a, b), [c.t0, c.t1]);
    const peak = await page.evaluate(() => TRAILER.peak);
    const base = join(out, 'takes', `${name}.${c.k}`);
    if (wav) await writeFile(base + '.wav', Buffer.from(wav, 'base64'));
    ffmpeg(
      '-framerate',
      '60',
      '-i',
      join(c.dir, 'f%05d.jpg'),
      ...(wav ? ['-i', base + '.wav'] : []),
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '12',
      '-g',
      '30',
      '-pix_fmt',
      'yuv420p',
      '-vf',
      'scale=1920:1080:flags=lanczos:out_color_matrix=bt709,setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709',
      ...(wav ? ['-c:a', 'pcm_s16le'] : []),
      base + '.mov',
    );
    console.log(name, c.k, `${c.n} frames (${(c.n / 60).toFixed(1)} s), sound peak ${(peak || 0).toFixed(2)}`);
    if (!process.env.KEEP) await rm(c.dir, { recursive: true, force: true });
  }
  console.log(name, `done in ${((Date.now() - began) / 1000).toFixed(0)} s`);
  await ctx.close();
}
await browser.close();
server.close();
