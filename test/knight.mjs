// The dying knight of the halls, at real timing: from the moment he comes to her to where he has control again, a still every EVERY seconds
// (0.8), each with the line on the screen in its log, and a look at her from close by (CLOSE=1) that no shot of the scene has.
//   npm run build && node test/knight.mjs        (test/shots/knight-*.png; W=390 H=780 for a phone; TAG=was and DIST for another build)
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
const { W = 960, H = 560, EVERY = 0.8, TAG = '', CLOSE } = process.env,
  tag = (+W < +H ? 'knightp-' : 'knight-') + (TAG ? TAG + '-' : '');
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
// up to her: the first of the guard is struck down for him, and he is set down a few steps short of where she sits
await page.evaluate(async () => {
  document.getElementById('title').style.display = 'none';
  G.manual = true;
  G.running = true;
  G.player.setVisible(true);
  G.taughtDoor = true;
  const draw = G.composer.render;
  G.composer.render = () => {};
  G.runFrom(G.STAGES.findIndex((s) => s.name === 'halls'));
  window.go = async (n, f) => {
    for (let i = 0; i < n; i++) {
      G.player.inv = 1;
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
  G.player.pos.z = -10.5;
  await go(60);
  for (const e of [...G.enemies])
    if (!e.hold || e.pos.z > -20) e.takeHit({ dmg: 999, kind: 'l', knock: 0 }, G.player, 999);
  await go(90);
  G.player.pos.x = -110;
  G.player.pos.z = -21.6;
  await go(60 * 6, () => {
    G.player.walk = G.cinematic ? G.player.walk : { x: -110, z: -23, sp: 2 };
    return G.cinematic;
  });
});
let was = 0;
for (let i = 0; i < 60; i++) {
  const s = await page.evaluate(async () => {
    shoot();
    const K = G.extras[0];
    return {
      t: +G.clock.toFixed(1),
      cine: G.cinematic,
      say: document.getElementById('dtxt')?.textContent || G.speaker || '',
      k: [K.pos.x, K.pos.y, K.pos.z].map((v) => +v.toFixed(2)),
    };
  });
  if (!i) was = s.t;
  await page.screenshot({ path: join(shots, `${tag}${String(i).padStart(2, '0')}.png`) });
  if (CLOSE && i % 6 === 2) {
    await page.evaluate(([x, y, z]) => {
      const c = G.camera,
        p = c.position.clone(),
        q = c.quaternion.clone();
      c.position.set(x + 1.5, y + 0.95, z + 0.7);
      c.lookAt(x + 0.1, y + 0.5, z);
      c.updateMatrixWorld();
      G.renderer.render(G.scene, c);
      c.position.copy(p);
      c.quaternion.copy(q);
    }, s.k);
    await page.screenshot({ path: join(shots, `${tag}close-${String(i).padStart(2, '0')}.png`) });
  }
  console.log(String(i).padStart(2, '0'), (s.t - was).toFixed(1), s.cine ? '' : 'his', s.say);
  if (!s.cine) break;
  await page.evaluate((n) => go(n), Math.round(+EVERY * 60) - 1);
}
console.log(bad ? 'PAGE ERRORS' : 'no page errors');
await browser.close();
server.close();
process.exit(bad ? 1 : 0);
