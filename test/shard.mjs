// Stills of the waystation's shard scene (findShard in story/helpers.js): he is winded where the fight ended, sees the shard
// beating with light in the dirt by the raid leader's body, walks to it and takes it.
//   npm run build && node test/shard.mjs            (writes test/shots/shard-*.png; AT='[x, z]' sets where he stands, yard coordinates)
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
const at = JSON.parse(process.env.AT || '[3.5, 4]');
await page.evaluate((at) => {
  for (const id of ['title', 'chron']) document.getElementById(id).style.display = 'none';
  document.getElementById('fade').style.opacity = 0;
  document.getElementById('hud').style.visibility = 'visible';
  G.director.abort();
  G.running = true;
  G.resetWorld({ site: 'way', sky: 'dusk', look: 'drifter', corin: null, player: [at[0], 120 + at[1], 2.5] });
  G.player.setVisible(true);
  const c = G.spawn('chief', -2.5, 120 + 6.5);
  c.keep = true;
  c.face = 0.4;
  c.die();
  window.chief = c;
  G.freezeAI = true;
  G.cinematic = true;
  G.player.controlEnabled = false;
  window.done = false;
  G.bead.find(G.director, c, null).then(
    () => {
      done = true;
    },
    (e) => {
      console.error(e);
      done = true;
    },
  );
}, at);
let n = 0;
for (let s = 0; s < 40 && !(await page.evaluate(() => done)); s++) {
  await page.evaluate(async () => {
    for (let i = 0; i < 30; i++) {
      G.step(1 / 60, i < 29);
      for (let k = 0; k < 8; k++) await null;
    }
  });
  if (s % 2 === 0 || process.env.ALL)
    await page.screenshot({ path: join(shots, `shard-${String(n++).padStart(2, '0')}.png`) });
}
console.log(await page.evaluate(() => `done ${done}, in hand: ${!!G.player.rig.J.haL.children.length}`));
await browser.close();
server.close();
