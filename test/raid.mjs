// The night raid, from the line that sends them home from the lost caravan to the guard left at the black tents, at even frames: a still every
// STEP seconds (0.8), each with its beat and its time on it, laid on sheets of 24.
//   npm run build && node test/raid.mjs                        (writes test/shots/raid-*.png; W=390 H=780 for a phone held upright)
//   PART=home    the end of the caravan: the cord taken, the way home, the count, the cord given
//   PART=dusk    the picket at nightfall, and the rim
//   PART=camp    the camp played quietly, as a player would: every man taken from behind, the boy cut loose, the fight, the morning
//   PART=wake    from the camp awake on, and PART=morning from first light
//   PART=loud    the same, but he walks up to the first man's face: the alarm, the fight, the morning
//   FROM=<beat>  only from that beat on, and TO=<beat> up to one; DIST=<folder> another build
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { takeMan } from './quiet.mjs';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = process.env.DIST || join(root, 'dist'),
  shots = join(root, 'test/shots'),
  W = +process.env.W || 640,
  H = +process.env.H || 360,
  STEP = +process.env.STEP || 0.8,
  part = process.env.PART || 'home',
  from = process.env.FROM || null,
  to = process.env.TO || null,
  tag = `raid-${process.env.TAG || part}${W < H ? '-p' : ''}`;
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.mp3': 'audio/mpeg' };
const server = http
  .createServer(async (q, s) => {
    try {
      const f = join(dist, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]),
        body = await readFile(f);
      s.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
      s.end(body);
    } catch {
      s.writeHead(404);
      s.end();
    }
  })
  .listen(0);
await mkdir(shots, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log('PAGE ERROR', e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/?gfx=${process.env.GFX || 'low'}`);
await page.waitForFunction(() => window.G && G.level && G.STAGES);
await page.evaluate((part) => {
  document.getElementById('title').style.display = 'none';
  document.getElementById('hud').style.visibility = 'visible';
  G.manual = true;
  G.running = true;
  G.player.setVisible(true);
  G.seenCaravan = 4;
  G.seenTents = { dusk: 0, wake: 2, morning: 3 }[part] ?? 1;
  G.runFrom(G.STAGES.findIndex((s) => s.name === (part === 'home' ? 'caravan' : 'tents')));
}, part);
const play = (sec, o = {}) =>
  page.evaluate(
    async ([sec, o]) => {
      for (let i = 0; i < sec * 60; i++) {
        const P = G.player;
        P.inv = Math.max(P.inv, o.hurt ? 0 : 9);
        if (o.until && (0, eval)(o.until)) return true;
        if (o.tap && i % 45 === 0) G.confirm = true;
        if (o.kill)
          for (const e of G.enemies)
            if (!e.dead && !e.hold && e.state !== 'spawn' && e.state !== 'rising')
              e.takeHit({ dmg: 999, heavy: true, poise: 9, stop: 0 }, P, 999);
        G.step(1 / 60, true);
        for (let k = 0; k < 12; k++) await null;
        if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0));
      }
      return false;
    },
    [sec, o],
  );
const T0 = Date.now(),
  clock = () => ((Date.now() - T0) / 1000).toFixed(0) + ' s';
const need = (what, ok) => {
  if (!ok) {
    errors.push(what);
    console.log('FAILED:', what);
  }
  return ok;
};
const beatIs = (b) => `G.beat==='${b}'`;
let sheet = [],
  n = 0,
  t = 0;
const lay = async () => {
  if (!sheet.length) return;
  const w = W < H ? 200 : 400,
    h = Math.round((w * H) / W),
    cols = W < H ? 8 : 4,
    pg = await browser.newPage({ viewport: { width: cols * w, height: Math.ceil(sheet.length / cols) * h } });
  await pg.setContent(
    '<body style="margin:0;background:#000;font:11px monospace;color:#ff6">' +
      sheet
        .map(
          ([s, l], i) =>
            `<div style="position:absolute;left:${(i % cols) * w}px;top:${Math.floor(i / cols) * h}px"><img src="data:image/jpeg;base64,${s}" style="width:${w}px;display:block"><span style="position:absolute;left:2px;top:0;background:#000a">${l}</span></div>`,
        )
        .join(''),
  );
  await pg.waitForTimeout(250);
  await pg.screenshot({ path: join(shots, `${tag}-${n++}.png`) });
  await pg.close();
  sheet = [];
};
const shot = async (label) => {
  await page.evaluate(() => G.step(1 / 60));
  const b = label || (await page.evaluate(() => G.beat));
  sheet.push([(await page.screenshot({ type: 'jpeg', quality: 86 })).toString('base64'), `${b} ${t.toFixed(1)}`]);
  if (sheet.length === (W < H ? 16 : 24)) await lay();
};
// a still every STEP seconds until `until`, tapping through lines
const film = async (until, max = 90, o = {}) => {
  const t0 = t;
  for (;;) {
    await shot();
    const done = await play(STEP, { tap: true, ...o, until });
    t += STEP;
    if (done) return true;
    if (t - t0 > max) return false;
    // (LIMIT=<seconds>: what there is by then is laid out, and it says how far it came)
    if (process.env.LIMIT && Date.now() - T0 > process.env.LIMIT * 1000) {
      await lay();
      console.log('out of time at', await page.evaluate(() => G.beat), t.toFixed(1));
      process.exit(2);
    }
  }
};
const end = to ? beatIs(to) : null;
if (part === 'home') {
  need('the wall never came', await play(60, { until: beatIs('wall') }));
  await play(20, { until: 'G.player.controlEnabled' });
  need('the fight never ended', await play(120, { kill: true, until: beatIs('glass') }));
  need('he was never held', await play(60, { until: beatIs(from || 'held') }));
  console.log('at the scene after', clock());
  need('the chapter never ended', await film(end || "G.STAGES[G.stage].name!=='caravan'", 75));
} else {
  if (part === 'dusk') {
    need('no dusk', await play(60, { tap: true, until: beatIs(from || 'dusk') }));
    need('the rim never came', await film(end || "G.level.site==='tents'&&G.player.controlEnabled", 60));
  } else if (part === 'morning') {
    if (from) need('no ' + from, await play(90, { tap: true, until: beatIs(from) }));
    need('the chapter never ended', await film(end || "G.STAGES[G.stage].name!=='tents'", 110));
  } else if (part === 'wake') await wake();
  else await camp();
}
async function camp() {
  need('never free to go down', await play(60, { tap: true, until: 'G.player.controlEnabled&&!!G.sneak' }));
  await shot();
  // (up to the first man's face: he has to be seen)
  if (part === 'loud')
    need(
      'nobody saw him',
      await page.evaluate(async () => {
        const P = G.player;
        for (let i = 0; i < 60 * 30; i++) {
          if (!G.sneak || G.sneak.seen) return true;
          const c = G.sneak.marks[0].c,
            x = c.pos.x + Math.sin(c.face) * 3,
            z = c.pos.z + Math.cos(c.face) * 3;
          P.walk = { x, z, sp: 2.7 };
          G.step(1 / 60, true);
          for (let q = 0; q < 12; q++) await null;
        }
        return false;
      }),
    );
  // one man after another, each from behind: to a place some way at his back, then up to him; and the boy's rope the last
  const count = await page.evaluate(() => G.sneak?.marks.length || 0),
    list = process.env.ORDER ? process.env.ORDER.split(',').map(Number) : [...Array(count).keys()];
  for (const k of part === 'loud' ? [] : list) {
    let r = 'half';
    for (let go = 0; go < 2 && r === 'half'; go++) {
      r = await page.evaluate(takeMan, [k, go]);
      await shot(`${k}: ${r}`);
    }
    need(`man ${k}: ${r}`, r === 'down' || r === 'theirs');
    if (r.startsWith?.('seen')) break;
  }
  await page.evaluate(() => (G.player.walk = null));
  need('the fight never came', await film(beatIs('wake'), 30));
  await wake();
}
async function wake() {
  for (let i = 0; i < 4; i++) {
    await play(1.2);
    await shot();
  }
  need('the chief never gave in', await play(90, { kill: true, until: beatIs('yield') }));
  need('the chapter never ended', await film(end || "G.STAGES[G.stage].name!=='tents'", 110));
}
await lay();
console.log(errors.length ? `${errors.length} problem(s):\n` + errors.join('\n') : 'ok', `(${t.toFixed(0)} s filmed)`);
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
