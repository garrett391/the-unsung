// The company's colours (src/world/banner.js) in every place they hang, each from close in front, and the pennant on the waystation's tower.
//   npm run build && node test/banners.mjs        (test/shots/banner-*.png; ONLY=fore,halls for some of the places)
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
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await (await browser.newContext({ viewport: { width: 640, height: 640 } })).newPage();
page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack || e.message));
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/?gfx=high`);
await page.waitForTimeout(800);
const PLACES = {
  fore: { site: 'fore', sky: 'ember' },
  whole: { site: 'fore', sky: 'evening', before: true, after: true },
  halls: { site: 'halls' },
  way: { site: 'way', sky: 'day' },
  front: { site: 'front', sky: 'day' },
};
const only = process.env.ONLY?.split(',');
for (const [name, o] of Object.entries(PLACES)) {
  if (only && !only.includes(name)) continue;
  const n = await page.evaluate((o) => {
    for (const id of ['title', 'hud', 'chron']) document.getElementById(id).style.display = 'none';
    document.getElementById('fade').style.opacity = 0;
    G.manual = true;
    G.running = true;
    G.director.abort();
    G.resetWorld({ ...o, player: [0, 0, 0], quiet: true });
    if (G.level.way?.muster) G.level.way.muster.visible = true;
    G.step(1 / 60);
    // each cloth has a number of its own on its points, though many are joined in one shape
    const found = new Map(),
      v = G.player.pos.clone();
    G.scene.updateMatrixWorld(true);
    G.scene.traverse((m) => {
      const w = m.geometry?.attributes?.sway;
      if (!w) return;
      for (let p = m; p; p = p.parent) if (!p.visible) return;
      const P = m.geometry.attributes.position,
        N = m.geometry.attributes.normal;
      for (let i = 0; i < P.count; i++) {
        const key = m.id + ':' + w.getZ(i).toFixed(2);
        let b = found.get(key);
        if (!b) found.set(key, (b = { n: 0, at: [0, 0, 0], to: [0, 0, 0] }));
        b.n++;
        v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld);
        [v.x, v.y, v.z].forEach((e, k) => (b.at[k] += e));
        v.fromBufferAttribute(N, i).transformDirection(m.matrixWorld);
        [v.x, v.y, v.z].forEach((e, k) => (b.to[k] += e));
      }
    });
    window.found = [...found.values()].map(({ n, at, to }) => {
      const l = Math.hypot(...to) || 1;
      return { at: at.map((e) => e / n), to: to.map((e) => e / l) };
    });
    return window.found.length;
  }, o);
  console.log(name, n, 'cloths');
  for (let i = 0; i < Math.min(n, 9); i++) {
    await page.evaluate((i) => {
      const { at, to } = window.found[i],
        c = G.camera;
      G.step(1 / 60, true);
      const up = Math.abs(to[1]) > 0.7;
      c.position.set(
        at[0] + to[0] * 3.4 + (up ? 1.5 : to[2] * 1.1),
        at[1] + (up ? 2.6 : -0.5),
        at[2] + to[2] * 3.4 + (up ? 1.5 : -to[0] * 1.1),
      );
      c.lookAt(...at);
      c.fov = 50;
      c.updateProjectionMatrix();
      c.updateMatrixWorld();
      G.renderer.render(G.scene, c);
    }, i);
    await page.screenshot({ path: join(shots, `banner-${name}-${i}.png`) });
  }
}
await browser.close();
server.close();
