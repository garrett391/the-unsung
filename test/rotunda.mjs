// The halls' rotunda, as the second of the guard come out of the side passages: he is stood where the first of them might have
// fallen, looking some way, and the play camera is to come round him to the passage nearest to where he looks (`faceTo` in
// helpers.js; owner, 29 Dec 2026: the old one, a flight across the room and back, was dizzying). Says how far and how fast it
// turned and where he and the guard are, and fails if it goes farther or faster than it should, or if they are not before him.
//   npm run build && node test/rotunda.mjs     (AT=<x>,<z>,<degrees: 0 south, 90 east, 180 north>;... for places of your own;
//   W=390 H=780 for a phone held upright; SHOOT=1 for stills, test/shots/rotunda-*.png; about half a minute a place)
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
let bad = 0;
page.on('pageerror', (e) => {
  bad++;
  console.log(e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForTimeout(800);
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
const CASES = (process.env.AT || '0,-36,0;0,-36,180;-2,-37,-90;6,-37,-90;10,-38,90')
  .split(';')
  .map((s) => s.split(',').map(Number));
for (const [x, z, deg] of CASES) {
  // quickly to where the first of them come out into the rotunda
  await page.evaluate(() => {
    for (const id of ['title', 'chron']) document.getElementById(id).style.display = 'none';
    G.manual = true;
    G.auto = true;
    G.running = true;
    G.taughtDoor = true;
    G.player.setVisible(true);
    G.runFrom(G.STAGES.findIndex((s) => s.name === 'halls'));
  });
  await play(20, 'G.player.controlEnabled');
  await page.evaluate(() => G.player.place(-109.4, -11, Math.PI));
  await play(3, 'G.enemies.some((e) => !e.dead && !e.hold)');
  await play(0.2);
  await page.evaluate(() => {
    const F = G.enemies.find((e) => !e.hold);
    F.hp = 0;
    F.die(G.player);
  });
  await play(1.5);
  await page.evaluate(() => G.player.place(-110, -23, Math.PI));
  await play(0.5);
  const ok = await play(60, 'G.player.controlEnabled');
  await play(0.1);
  await page.evaluate(
    ([x, z, deg]) => {
      G.auto = false;
      const P = G.player;
      P.lock = null;
      P.inv = 99;
      for (const e of G.enemies)
        if (!e.hold && !e.dead) {
          e.hp = 0;
          e.die(P);
        }
      P.place(-110 + x, z, Math.PI - (deg * Math.PI) / 180);
      G.cam.behind();
      window.__h = [];
    },
    [x, z, deg],
  );
  const look = () =>
    page.evaluate(() => {
      G.camera.updateMatrixWorld();
      const e = G.camera.matrixWorld.elements;
      return Math.atan2(-e[8], e[10]) * 57.2958;
    });
  // in a passage they wait till he is out of it, so he is walked out
  if (Math.abs(x) > 6.2 && Math.abs(z + 38) < 2.6) {
    await play(1.5);
    const early = await page.evaluate(() => G.enemies.some((e) => !e.dead && !e.hold));
    if (early) bad++;
    console.log(`${x},${z}: in the passage, ${early ? 'BAD: they came out with him in it' : 'nobody comes out yet'}`);
    await page.evaluate((x) => G.player.place(-110 + Math.sign(x) * 5.6, -38, -Math.sign(x) * (Math.PI / 2)), x);
    await page.evaluate(() => G.cam.behind());
  }
  let h = await look(),
    turned = 0,
    fast = 0,
    back = 0;
  for (let i = 1; i <= 45; i++) {
    await play(0.1);
    const n = await look(),
      a = ((n - h + 540) % 360) - 180;
    h = n;
    turned += Math.abs(a);
    fast = Math.max(fast, Math.abs(a) / 0.1);
    const free = await page.evaluate(() => G.player.controlEnabled && G.enemies.some((e) => !e.dead && !e.hold));
    if (free && i > 3) {
      back = i / 10;
      break;
    }
    if (process.env.SHOOT && i % 4 === 0) {
      await page.evaluate(() => G.step(1 / 60));
      await page.screenshot({ path: join(shots, `rotunda-${tag}${x}_${z}_${deg}-${String(i).padStart(2, '0')}.png`) });
    }
  }
  const seen = await page.evaluate(() => {
    const v = G.player.pos.clone();
    return G.enemies.filter((e) => {
      if (e.dead || e.hold) return false;
      v.copy(e.pos);
      v.y += 1;
      v.project(G.camera);
      return v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
    }).length;
  });
  const fail = !ok || !back || turned > 140 || fast > 150 || seen < 2;
  if (fail) bad++;
  console.log(
    `${x},${z} looking ${deg}: turned ${turned.toFixed(0)} degrees, at most ${fast.toFixed(0)} a second; control after ${back} s; ${seen} of them in the picture${fail ? '  BAD' : ''}`,
  );
}
await browser.close();
server.close();
console.log(bad ? 'BAD' : 'ok');
process.exit(bad ? 1 : 0);
