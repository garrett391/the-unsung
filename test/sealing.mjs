// The seal taking everything in (the end of the `door` stage): from the leaves meeting on the Usurper's sword to the court seen whole.
// The stage is run quickly to the kick, from several places on the ward, and then shot every EVERY seconds of the game's own time:
// test/shots/sealing-<case>-<n>.png. It fails if the court never comes, if anything the war left is still drawn when it is whole, or if
// what was lent for it (the war's materials, its fires, its smoke) is not as it was.
//   `npm run build && node test/sealing.mjs`
// `W=390 H=780`: a phone held upright. `ONLY=corner`: one case. `EVERY=0.5`, `DIST`, `TAG`. `SECS=5`: only so far. `MID=8`: he quits to the
// title that many seconds in, and the court must be as it was when he comes to it again. `VIDEO=<folder>`: every frame at 30 a second,
// from the leaves closing; with it `PART=ruins` or `PART=fore`, only the vault or only the court (two at once take half as long).
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = process.env.DIST || join(root, 'dist'),
  shots = join(root, 'test/shots');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.mp3': 'audio/mpeg' };
const server = http
  .createServer(async (q, s) => {
    try {
      const f = join(dist, q.url === '/' ? 'index.html' : q.url.split('?')[0]);
      s.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
      s.end(await readFile(f));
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
const W = +process.env.W || 960,
  H = +process.env.H || 560,
  tag = W < H ? 'phone-' : '';
const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
const errors = [];
page.on('pageerror', (e) => {
  if (e.message === 'abort') return; // (a chapter left in the middle)
  errors.push(e.message);
  console.log(e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForTimeout(800);

// Step the game (no drawing) for `sec`, or until `until` holds; the stage script's awaits run between frames.
const play = (sec, until) =>
  page.evaluate(
    async ([sec, until]) => {
      for (let i = 0; i < sec * 60; i++) {
        G.step(1 / 60, true);
        for (let k = 0; k < 24; k++) await null;
        if (until && eval(until)) return true;
      }
      return false;
    },
    [sec, until],
  );
const shot = async (n) => {
  await page.evaluate(() => G.step(1 / 60));
  await page.screenshot({ path: join(shots, `sealing-${process.env.TAG || ''}${tag}${n}.png`) });
};

// [name, the Usurper's x, z, the captain's x, z] (vault coordinates: the ward is z < -20.8, the Door at z -27.7, the hall x ±2.3)
const CASES = [
  ['middle', 0, -23.5, 0.4, -21.4],
  ['corner', -2.3, -26.5, -1.4, -24.9],
  ['shallow', 1.8, -21.2, 1.0, -19.4],
  ['beyond', 0.5, -22.2, 0.1, -24.6],
].filter((c) => !process.env.ONLY || process.env.ONLY.split(',').includes(c[0]));
let bad = 0;
const EVERY = +process.env.EVERY || 0.5;
for (const [name, ux, uz, px, pz] of CASES) {
  // to round two, quickly: dialogue and waits skip under G.auto, and he is cut down at once in round one
  await page.evaluate(() => {
    for (const id of ['title', 'chron']) document.getElementById(id).style.display = 'none';
    document.getElementById('hud').style.visibility = 'visible';
    G.manual = true;
    G.auto = true;
    G.running = true;
    G.player.setVisible(true);
    G.runFrom(G.STAGES.findIndex((s) => s.name === 'door'));
  });
  await play(30, 'G.player.controlEnabled&&G.boss');
  await page.evaluate(() => {
    G.boss.hp = 1;
  });
  await play(60, 'G.player.controlEnabled&&G.boss&&G.boss.phase2');
  await page.evaluate(
    ([ux, uz, px, pz]) => {
      G.auto = false;
      const U = G.boss,
        P = G.player;
      U.pos.set(ux, 0, uz);
      U.vel.set(0, 0, 0);
      P.place(px, pz, Math.atan2(ux - px, uz - pz));
      U.face = Math.atan2(px - ux, pz - uz);
      U.hp = 1;
    },
    [ux, uz, px, pz],
  );
  const began = await play(2, 'G.cinematic');
  await play(40, process.env.VIDEO ? 'G.level.doorU<=0.6' : 'G.level.doorU<=0'); // (a video has the leaves closing, too)
  const state = () =>
      page.evaluate(() => {
        const o = [];
        G.level.court.war.traverse((m) => {
          if (m.isMesh || m.isPointLight)
            o.push([m.material?.uuid, m.customDepthMaterial?.uuid, m.userData.w, m.userData.h, m.userData.base].join());
          if (m.isSprite) o.push([...m.position.toArray(), m.material.opacity].join());
        });
        return o.join('|');
      }),
    was = await state();
  if (process.env.MID) {
    // left for the title in the middle of it, and the court as it was when next it is come to
    await play(+process.env.MID);
    const mid = (await state()) !== was;
    await page.evaluate(() => void G.toTitle());
    await play(0.5);
    await page.evaluate(() => void G.runFrom(G.STAGES.findIndex((s) => s.name === 'forecourt')));
    await play(1);
    const same = (await state()) === was;
    await shot(`${name}-again`);
    if (!mid || !same) bad++;
    console.log(name.padEnd(9), mid && same ? 'ok' : 'FAILED', JSON.stringify({ lent: mid, back: same }));
    continue;
  }
  let n = 0,
    whole = -1,
    left = false; // (the war's things, drawn in the court made whole)
  if (process.env.VIDEO) {
    await mkdir(process.env.VIDEO, { recursive: true });
    // The fades run on the wall clock (CSS), and a frame here takes a second: another black is laid over the game's own and goes by its time.
    await page.evaluate(() => {
      const f = document.getElementById('fade'),
        g = f.cloneNode();
      g.id = 'fade2';
      g.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:${getComputedStyle(f).zIndex};opacity:0`;
      f.after(g);
      f.style.visibility = 'hidden';
      let to = 0,
        now = 0,
        rate = 0;
      window.fadeStep = (dt) => {
        const t = +f.style.opacity || 0;
        if (t !== to) {
          to = t;
          rate = (to - now) / (parseFloat(f.style.transitionDuration) || 0.01);
        }
        now = rate > 0 ? Math.min(to, now + rate * dt) : Math.max(to, now + rate * dt);
        g.style.opacity = now;
        g.style.background = getComputedStyle(f).backgroundColor;
      };
    });
    let place = '';
    for (; n < 30 * 24; n++) {
      const at = await page.evaluate(
        async ([part]) => {
          const mine = !part || G.level.site === part;
          G.step(1 / 60, true);
          for (let k = 0; k < 24; k++) await null;
          G.step(1 / 60, !mine);
          for (let k = 0; k < 24; k++) await null;
          window.fadeStep(1 / 30);
          return [G.level.site + (G.level.doorU <= 0 ? ' shut' : ''), G.level.after, mine];
        },
        [process.env.PART],
      );
      if (place !== at[0] + at[1]) console.log((n / 30).toFixed(2), (place = at[0] + at[1]));
      if (at[0].startsWith('halls') || (process.env.PART === 'ruins' && !at[0].startsWith('ruins'))) break;
      if (at[2])
        await page.screenshot({
          path: join(process.env.VIDEO, `f${String(n).padStart(4, '0')}.jpg`),
          type: 'jpeg',
          quality: 93,
        });
    }
    continue;
  }
  for (; n < (+process.env.SECS || 24) / EVERY; n++) {
    await shot(`${name}-${String(n).padStart(2, '0')}`);
    await play(EVERY);
    const at = await page.evaluate(() => [G.level.site, G.level.after, G.level.court.war.visible]);
    if (at[0] === 'fore' && at[1] && whole < 0) whole = n;
    if (at[1] && at[2]) left = true;
    if (at[0] === 'halls') break;
  }
  const now = await state(),
    ok = began && (!!process.env.SECS || (whole > 0 && now === was && !left)); // (stopped short, there is nothing to say of the end)
  if (!ok) bad++;
  console.log(
    name.padEnd(9),
    ok ? 'ok' : 'FAILED',
    JSON.stringify({ began, whole: whole * EVERY, back: now === was, left, stills: n }),
  );
}
if (errors.length) bad++;
await browser.close();
server.close();
process.exit(bad ? 1 : 0);
