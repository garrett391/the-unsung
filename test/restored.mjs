// He comes out into the restored court (the end of `ascent`), at real timing: from the fade up to a second and a half after he has control, a
// still every EVERY seconds (0.5), with where he stands, which way he faces and how far his head is turned in its log.
//   npm run build && node test/restored.mjs        (test/shots/restored-*.png; W=390 H=780 for a phone; TAG=was and DIST for another build)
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
      const u = q.url.split('?')[0],
        f = join(dist, u === '/' ? 'index.html' : u),
        b = await readFile(f);
      s.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
      s.end(b);
    } catch {
      s.writeHead(404);
      s.end();
    }
  })
  .listen(0);
await mkdir(shots, { recursive: true });
const { W = 960, H = 560, EVERY = 0.5, TAG = '' } = process.env,
  tag = (+W < +H ? 'restoredp-' : 'restored-') + (TAG ? TAG + '-' : '');
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await (await browser.newContext({ viewport: { width: +W, height: +H }, hasTouch: +W < +H })).newPage();
let bad = 0;
page.on('pageerror', (e) => {
  bad++;
  console.log('PAGE ERROR', e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/?gfx=high`);
await page.waitForTimeout(800);
// up the halls and out by the stair: he is set down at its head
await page.evaluate(async () => {
  document.getElementById('title').style.display = 'none';
  G.manual = true;
  G.running = true;
  G.player.setVisible(true);
  const draw = G.composer.render;
  G.composer.render = () => {};
  G.runFrom(G.STAGES.findIndex((s) => s.name === 'ascent'));
  window.go = async (n, f) => {
    for (let i = 0; i < n; i++) {
      G.step(1 / 60, true);
      await null;
      await null;
      if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0));
      if (f && f()) return true;
    }
    return false;
  };
  window.shoot = () => {
    G.composer.render = draw;
    G.step(1 / 60);
    G.composer.render = () => {};
  };
  await go(60 * 30, () => G.player.controlEnabled);
  G.player.pos.z = -0.8;
  await go(60 * 8, () => G.player.pos.z > 20);
});
let was = 0,
  after = 0;
for (let i = 0; i < 60; i++) {
  const s = await page.evaluate(async () => {
    shoot();
    const P = G.player;
    return {
      t: +G.clock.toFixed(1),
      cine: G.cinematic,
      p: [P.pos.x + 150, P.pos.z - 60, P.face, P.lkY || 0, P.lkP || 0].map((v) => +v.toFixed(2)),
    };
  });
  if (!i) was = s.t;
  await page.screenshot({ path: join(shots, `${tag}${String(i).padStart(2, '0')}.png`) });
  console.log(String(i).padStart(2, '0'), (s.t - was).toFixed(1), s.cine ? '' : 'his', ...s.p);
  if (!s.cine && ++after > 3) break;
  await page.evaluate((n) => go(n), Math.round(+EVERY * 60) - 1);
}
console.log(bad ? 'PAGE ERRORS' : 'no page errors');
await browser.close();
server.close();
process.exit(bad ? 1 : 0);
