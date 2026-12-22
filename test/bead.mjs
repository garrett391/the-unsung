// Stills of the glass shard he carries (makeBead in story/helpers.js): in his hand, unlit and lit, in the yard at the muster's light.
//   npm run build && node test/bead.mjs            (writes test/shots/bead-*.png)
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = join(root, 'dist'),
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
const page = await (
  await browser.newContext({ viewport: { width: +process.env.W || 960, height: +process.env.H || 560 } })
).newPage();
page.on('pageerror', (e) => console.log(e.stack || e.message));
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForTimeout(800);
const run = (sec) =>
  page.evaluate(async (sec) => {
    for (let i = 0; i < sec * 60; i++) {
      G.step(1 / 60, i < sec * 60 - 1);
      for (let k = 0; k < 8; k++) await null;
    }
  }, sec);
const shot = async (n) => {
  await page.waitForTimeout(500);
  return page.screenshot({ path: join(shots, `bead-${n}.png`) });
};
await page.evaluate(
  ([site, sky]) => {
    for (const id of ['title', 'chron']) document.getElementById(id).style.display = 'none';
    document.getElementById('fade').style.opacity = 0;
    G.director.abort();
    G.running = true;
    G.resetWorld({ site, sky, look: 'drifter', corin: null, player: [1.5, 120 - 2.4, 0.6] });
    G.player.setVisible(true);
    window.B = G.bead.takeOut(G.player, 0, 0.3);
    G.bead.beadShot(G.player, 0.1);
  },
  [process.env.SITE || 'way', process.env.SKY || 'dusk'],
);
await run(1.2);
await shot('0-dark');
await page.evaluate(() => B.lit(0.5));
await run(0.2);
await shot('1-half');
await page.evaluate(() => B.lit(1));
await run(0.2);
await shot('2-lit');
// TRY='[[rx, ry, rz, x, y, z], ...]' shoots the shard turned and placed each way in the hand (for choosing how it is held)
if (process.env.TRY) {
  for (const [i, r] of JSON.parse(process.env.TRY).entries()) {
    await page.evaluate((r) => {
      B.lit(0);
      B.rotation.set(r[0], r[1], r[2]);
      if (r[3] != null) B.position.set(r[3], r[4], r[5]);
      if (r[6]) B.scale.setScalar(r[6]);
      G.bead.beadShot(G.player, 0.1);
    }, r);
    await run(0.3);
    await shot('try' + i);
  }
}
// and very close, to judge its shape
await page.evaluate(() => {
  const p = new G.player.pos.constructor();
  B.getWorldPosition(p);
  G.cam.hold([p.x + 0.22, p.y + 0.08, p.z + 0.22], [p.x, p.y, p.z], {});
  B.lit(0);
});
await run(0.2);
await shot('3-close-dark');
await page.evaluate(() => B.lit(1));
await run(0.2);
await shot('4-close-lit');
// lying in the dirt, as by the raid leader's body: the same low long-lens lock-off the waystation uses
await page.evaluate(() => {
  G.bead.putAway(G.player, B, 0.1);
  const x = G.player.pos.x + 1.6,
    z = G.player.pos.z + 1.2;
  window.D = G.bead.make().lit(0.3);
  D.position.set(x, 0.04, z);
  D.rotation.set(-0.75, 0.9, 0.5);
  D.scale.setScalar(1.9);
  G.scene.add(D);
  G.cam.hold([x + 1.7, 0.22, z + 0.4], [x, 0.05, z], { lens: 0.66 });
});
await run(0.2);
await shot('5-ground');
await page.evaluate(() => D.lit(0.75));
await run(0.2);
await shot('6-ground-lit');
await browser.close();
server.close();
