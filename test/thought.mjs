// Stills of a thought over his head, on open sand by day and in the halls.
//   npm run build && node test/thought.mjs        (writes test/shots/thought-*.png; W=390 H=780 for a phone, as thought-phone-*.png)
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
const phone = (+process.env.W || 960) < 600;
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await (
  await browser.newContext({
    viewport: { width: +process.env.W || 960, height: +process.env.H || 560 },
    hasTouch: phone,
    isMobile: phone,
  })
).newPage();
page.on('pageerror', (e) => console.log(e.stack || e.message));
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForTimeout(800);
const run = (sec, js) =>
  page.evaluate(
    async ([sec, js]) => {
      const f = js && (0, eval)(js);
      for (let i = 0; i < sec * 60; i++) {
        G.player.hp = 100;
        if (f) f(i);
        G.step(1 / 60, i < sec * 60 - 1);
        for (let k = 0; k < 8; k++) await null;
      }
    },
    [sec, js],
  );
const PLACES = {
  sand: "G.resetWorld({ site: 'front', sky: 'day', look: 'ranker', corin: null, player: [260, -204, 0] }); G.spawn('raider', 263, -194); G.spawn('raider', 256, -195); G.freezeAI = true; G.player.setVisible(true); G.player.controlEnabled = true; G.cam.behind(); G.ui.objective('Run the throwers down');",
  halls:
    "G.resetWorld({ site: 'halls', look: 'captain', corin: null, player: [-110, -12, Math.PI] }); G.player.setVisible(true); G.player.controlEnabled = true; G.cam.behind(); G.ui.objective('Find the way down');",
};
await page.evaluate(() => {
  for (const id of ['title', 'chron']) document.getElementById(id).style.display = 'none';
  document.getElementById('hud').style.visibility = 'visible';
  document.getElementById('fade').style.opacity = 0;
  if (matchMedia('(pointer:coarse)').matches) document.getElementById('touch').style.display = 'block';
  G.director.abort();
  G.running = true;
});
for (const [place, js] of Object.entries(PLACES).filter(([k]) => !process.env.PLACE || k === process.env.PLACE)) {
  await page.evaluate((js) => (0, eval)(js), js);
  await run(0.6);
  for (const [n, text] of [
    ['one', '...A door.'],
    ['two', 'Gone. ...The Door, then.'],
    ['three', 'Gone. ...The Door. It has to be at the Door.'],
  ]) {
    await page.evaluate((text) => {
      G.ui.thought(text, 9);
      clearTimeout(G.ui._th);
    }, text);
    await run(0.8, '(i) => { G.keys.KeyW = i < 20; }');
    await page.evaluate(() => {
      G.keys.KeyW = false;
    });
    await page.waitForTimeout(900);
    await page.screenshot({ path: join(shots, `thought-${phone ? 'phone-' : ''}${place}-${n}.png`) });
    console.log(place, n);
  }
}
await browser.close();
server.close();
