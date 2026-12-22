// Stills of the squad looking about the lost caravan's bend while the corporal searches it (the `caravan` stage, from its start,
// hurried to the bend with G.auto and then at real timing): one every 1.5 s from high at the south end of the bend, looking up it, and a line saying what each is doing.
//   npm run build && node test/search.mjs     (writes test/shots/search-*.png)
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
      const f = join(dist, q.url === '/' ? 'index.html' : q.url.split('?')[0]),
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
const page = await (
  await browser.newContext({ viewport: { width: +process.env.W || 1600, height: +process.env.H || 900 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log(e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForTimeout(800);
await page.evaluate(() => {
  document.getElementById('title').style.display = 'none';
  document.getElementById('hud').style.visibility = 'visible';
  G.manual = true;
  G.running = true;
  G.auto = true;
  G.player.setVisible(true);
  G.seenCaravan = 0;
  G.runFrom(G.STAGES.findIndex((s) => s.name === 'caravan'));
});
const play = (sec, until, tap) =>
  page.evaluate(
    async ([sec, until, tap]) => {
      for (let i = 0; i < sec * 60; i++) {
        if (until && (0, eval)(until)) return true;
        if (tap) G.confirm = true;
        G.step(1 / 60, true);
        for (let k = 0; k < 12; k++) await null;
        if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0));
      }
      return false;
    },
    [sec, until, tap],
  );
const obj = "document.getElementById('obj').textContent";
const need = (what, ok) => {
  if (!ok) {
    errors.push(what);
    console.log('FAILED:', what);
  }
};
need('never got to the old road', await play(400, "G.beat==='road'&&G.player.controlEnabled", true));
await page.evaluate(() => G.player.place(-330 + 3.5, -120 - 2, 0));
await play(3);
await page.evaluate(() => G.player.place(-330 + 6.5, -120 + 2.4, 0));
need('never began the search', await play(60, obj + ".includes('Search')&&G.player.controlEnabled"));
await page.evaluate(() => {
  G.auto = false;
  G.player.place(-330 + 7.5, -120 + 2.2, 0);
  G.allies.forEach((a, i) => a.place(-330 + 5 + i * 1.6, -120 + 4.5, 0));
}); // (the squad, left behind down the wash by the hurry, is brought up to him)
for (let n = 0; n < 20; n++) {
  await play(1.5);
  await page.evaluate(() => {
    G.step(1 / 60, true);
    const y = G.level.height(-330 + 8, -120 + 13);
    G.camera.position.set(-330 + 9.5, y + 5.5, -120 + 0.5);
    G.camera.lookAt(-330 + 8, y + 0.6, -120 + 14);
    G.camera.updateMatrixWorld(true);
    G.composer.render();
  }); // (its own camera, high at the south end: his own is behind his back)
  await page.screenshot({ path: join(shots, `search-${String(n).padStart(2, '0')}.png`) });
  console.log(
    await page.evaluate(() =>
      G.allies
        .map(
          (a) =>
            a.type.name +
            ' ' +
            (a.act || '-') +
            ' ' +
            (a.actK || 0).toFixed(2) +
            ' @' +
            (a.pos.x + 330).toFixed(1) +
            ',' +
            (a.pos.z + 120).toFixed(1),
        )
        .join(' | '),
    ),
  );
}
console.log(errors.length ? 'FAILED: ' + errors.join('; ') : 'ok');
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
