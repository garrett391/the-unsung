// Broken pixels: a number in a picture that is not one (a point with no way it faces, a root of less than nothing). One of them is
// enough: the glow spreads it into a black block right across the screen. This draws everybody in the game by himself, from all round,
// in each of the selves a figure has for near and far (actors/join.js), large enough to see every part of it, and reads the pictures back.
//   npm run build && node test/broken.mjs          (under a minute; ONLY=elder,raider for some; DIST=<dir> for another build)
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = process.env.DIST || join(root, 'dist');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.mp3': 'audio/mpeg' };
const server = http
  .createServer(async (q, s) => {
    try {
      const f = join(dist, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]);
      s.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
      s.end(await readFile(f));
    } catch {
      s.writeHead(404);
      s.end();
    }
  })
  .listen(0);
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await (await browser.newContext({ viewport: { width: 200, height: 240 } })).newPage(),
  errors = [];
page.on('pageerror', (e) => errors.push(e.stack || e.message));
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/?gfx=high`);
await page.waitForFunction(() => window.G && G.ui && G.LOOKS);
await page.waitForTimeout(500);
const { rows, looked } = await page.evaluate((only) => {
  G.manual = true;
  G.director.abort();
  G.running = true;
  G.resetWorld({ site: 'way', sky: 'morning', player: [0, 130, 0], corin: null });
  G.freezeAI = true;
  G.player.setVisible(false);
  // everybody there is, by name
  const who = {},
    line = { ...G.LOOKS.soldier, eye: undefined };
  for (const [k, look] of Object.entries(G.LOOKS)) who[k] = { look };
  for (const [k, f] of Object.entries(G.SQUAD)) who[k] = { look: { ...line, ...f } };
  G.FACES.forEach((f, i) => (who['face ' + i] = { look: { ...line, ...f } }));
  for (const k of Object.keys(G.TYPES || {})) who['a ' + k] = { kind: k };
  for (const n of [1, 2, 3, 4]) who['a veiled of ' + n] = { kind: 'veiled', o: { lives: n } };
  const R = G.renderer,
    cam = G.camera,
    game = G.composer.renderTarget1,
    T8 = new game.constructor(120, 160, { type: game.texture.type, samples: game.samples }),
    px = new Uint16Array(T8.width * T8.height * 4),
    seen = G.scene.children.filter((c) => !c.isLight && c.visible);
  for (const c of seen) c.visible = false; // (nothing in the picture but the one figure)
  cam.aspect = T8.width / T8.height;
  const rows = [];
  let looked = 0;
  for (const [name, w] of Object.entries(who)) {
    if (only && !only.includes(name)) continue;
    const c = w.kind ? G.spawn(w.kind, 0.5, 122, w.o) : new G.Extra(w.look, 0.5, 122, 0);
    if (c.state === 'spawn') c.set('circle');
    c.yoff = 0;
    for (let i = 0; i < 3; i++) c.animate(1 / 60, 10);
    const parts = [];
    c.root.traverse((o) => o.isMesh && o.geometry.userData.range && parts.push(o));
    for (const self of ['close', 'near', 'far', 'cast']) {
      for (const m of parts) m.onBeforeRender = () => m.geometry.setDrawRange(...m.geometry.userData.range[self]); // (that self, however near the lens is)
      for (const [side, a, off, y] of [
        ['before', 0.3, 2.6, 0.95],
        ['his left', 1.7, 2.6, 0.95],
        ['behind', 3.3, 2.6, 0.95],
        ['his right', 4.8, 2.6, 0.95],
        ['before, his head', 0.25, 0.9, 1.6],
        ['one side, his head', 1.5, 0.9, 1.6],
      ]) {
        const s = c.scale || 1;
        cam.position.set(0.5 + Math.sin(a) * off * s, c.pos.y + (y + 0.15) * s, 122 + Math.cos(a) * off * s);
        cam.lookAt(0.5, c.pos.y + y * s, 122);
        cam.updateProjectionMatrix();
        R.setRenderTarget(T8);
        R.clear();
        R.render(G.scene, cam);
        R.readRenderTargetPixels(T8, 0, 0, T8.width, T8.height, px);
        looked++;
        let bad = 0;
        for (const x of px) if ((x & 0x7c00) === 0x7c00) bad++;
        if (bad) rows.push(`${name}: ${bad} from ${side}, the '${self}' self`);
      }
    }
    R.setRenderTarget(null);
    c.dispose();
    G.enemies.length = G.extras.length = 0;
  }
  return { rows, looked };
}, process.env.ONLY?.split(','));
for (const e of errors) console.log('PAGE ERROR', e.slice(0, 600));
console.log(rows.length ? 'BROKEN PIXELS\n  ' + rows.join('\n  ') : `no broken pixels, in ${looked} pictures`);
await browser.close();
server.close();
process.exit(rows.length || errors.length ? 1 : 0);
