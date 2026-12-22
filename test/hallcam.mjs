// The halls' camera at the two ends he comes in by (the gallery's steps, the stair's head) and along a wall: where it sits when
// control is given, and that turning it by hand moves it. Fails if it starts in front of him or ignores the mouse.
//   npm run build && node test/hallcam.mjs   (stills in test/shots/hallcam-*.png)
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
let bad = 0;
// [name, world, player x, z (halls' own), facing]
const CASES = [
  ['gallery-in', {}, 0, -3.8, Math.PI],
  ['gallery-end', {}, 0, -0.4, Math.PI],
  ['stair-head', { after: true }, 0, -52.6, 0],
  ['stair-foot', { after: true }, 0, -56.6, 0],
  ['gallery-wall', {}, 3.0, -15, -Math.PI / 2],
  ['passage', {}, 10, -38, -Math.PI / 2],
];
for (const [name, world, x, z, face] of CASES) {
  const r = await page.evaluate(
    async ([world, x, z, face]) => {
      for (const id of ['title', 'chron']) document.getElementById(id).style.display = 'none';
      document.getElementById('fade').style.opacity = 0;
      G.manual = true;
      G.director.abort();
      G.running = true;
      G.resetWorld({ site: 'halls', corin: null, player: [-110 + x, z, face], ...world });
      G.freezeAI = true;
      G.cinematic = false;
      G.player.setVisible(true);
      G.player.controlEnabled = true;
      const P = G.player,
        C = G.cam,
        rel = () => {
          const dx = G.camera.position.x - P.pos.x,
            dz = G.camera.position.z - P.pos.z;
          return {
            d: +Math.hypot(dx, dz).toFixed(2),
            behind: +(-(dx * Math.sin(P.face) + dz * Math.cos(P.face))).toFixed(2),
            side: +(dx * Math.cos(P.face) - dz * Math.sin(P.face)).toFixed(2),
            y: +G.camera.position.y.toFixed(2),
          };
        };
      C.behind();
      for (let k = 0; k < 30; k++) G.step(1 / 60, true);
      const start = rel();
      // the mouse, each way: a third of a turn over a second
      const out = { start, turns: [] };
      for (const sg of [1, -1]) {
        C.behind();
        for (let k = 0; k < 20; k++) G.step(1 / 60, true);
        const a = { x: G.camera.position.x, z: G.camera.position.z };
        let first = 0;
        for (let k = 0; k < 60; k++) {
          C.yaw += sg * 0.035;
          C.manualT = G.time;
          G.step(1 / 60, true);
          if (!first && Math.hypot(G.camera.position.x - a.x, G.camera.position.z - a.z) > 0.15) first = k + 1;
        }
        out.turns.push({
          movedAfterFrames: first,
          moved: +Math.hypot(G.camera.position.x - a.x, G.camera.position.z - a.z).toFixed(2),
          end: rel(),
        });
      }
      C.behind();
      for (let k = 0; k < 30; k++) G.step(1 / 60, true);
      G.step(1 / 60);
      return out;
    },
    [world, x, z, face],
  );
  await page.screenshot({ path: join(shots, `hallcam-${name}.png`) });
  const inFront = r.start.behind < -1.5,
    dead = r.turns.every((t) => !t.movedAfterFrames || t.movedAfterFrames > 20);
  if (inFront || dead) bad++;
  console.log(name.padEnd(14), inFront ? 'IN FRONT' : 'ok', dead ? 'MOUSE DEAD' : 'ok', JSON.stringify(r));
}
await browser.close();
server.close();
process.exit(bad ? 1 : 0);
