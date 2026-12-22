// The waystation's opening: shoots the yard's people at their chores (the carter at the windlass, the keeper carrying hay,
// the drover at his stall, the guard dozing), each from close, four times over the first seven seconds.
//   npm run build && node test/chores.mjs        (test/shots/chore-*.png)
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = join(root, 'dist'),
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
const W = +process.env.W || 960,
  H = +process.env.H || 560,
  tag = 'chore-';
for (const f of await readdir(shots)) if (f.startsWith(tag)) await unlink(join(shots, f));
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await (await browser.newContext({ viewport: { width: W, height: H }, hasTouch: W < H })).newPage();
page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack || e.message));
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/?gfx=high`);
await page.waitForTimeout(800);
let n = 0;
const shot = (name) => page.screenshot({ path: join(shots, `${tag}${String(n++).padStart(2, '0')}-${name}.png`) });
const steps = (sec, js) =>
  page.evaluate(
    async ({ sec, js }) => {
      const f = js ? new Function(js) : null;
      for (let i = 0; i < sec * 60; i++) {
        if (f && f()) return true;
        if (G.talking && G.ui.lineDone) G.confirm = true;
        G.step(1 / 60, true);
        for (let k = 0; k < 24; k++) await null;
      }
      return false;
    },
    { sec, js },
  );
const draw = () => page.evaluate(() => G.step(1 / 60));
const start = (from, o) =>
  page.evaluate(
    ({ from, o }) => {
      G.manual = true;
      G.auto = false;
      document.getElementById('title').style.display = 'none';
      document.getElementById('hud').style.visibility = 'visible';
      G.running = true;
      G.player.setVisible(true);
      Object.assign(G, o);
      G.runFrom(G.STAGES.findIndex((s) => s.name === from));
    },
    { from, o },
  );
await start('waystation', { seenWay: false });
// stop the cutscene camera from moving us: after each step, put the camera where we want and draw
const W0 = [0, 120];
const views = {
  carter: [
    [-2.6, 1.7, 7.4],
    [-5.0, 1.1, 5.2],
  ],
  keeper: [
    [-4.2, 1.6, -2.0],
    [-7.0, 0.9, -4.4],
  ],
  drover: [
    [6.2, 1.8, 6.4],
    [9.0, 1.0, 3.6],
  ],
  guard: [
    [0.2, 1.7, 7.4],
    [1.7, 1.3, 9.4],
  ],
};
for (let t = 0; t < 4; t++) {
  await steps(t ? 1.6 : 0.4);
  for (const [k, [p, a]] of Object.entries(views)) {
    await page.evaluate(
      ({ p, a, W0 }) => {
        const c = G.camera;
        c.position.set(p[0] + W0[0], p[1], p[2] + W0[1]);
        c.lookAt(a[0] + W0[0], a[1], a[2] + W0[1]);
        c.updateMatrixWorld();
      },
      { p, a, W0 },
    );
    await shot(`${k}-${t}`);
  }
}
await browser.close();
server.close();
