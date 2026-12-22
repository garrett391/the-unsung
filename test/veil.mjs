// Stills of the end of the caravan's duel (the `caravan` stage, beats 'bare', 'face', 'blow'), at real timing: the first Veiled
// with nothing left in him, the corporal's cut that takes his veil off, his face, the blow that puts him down, and the start of 'back'.
// A still every STEP seconds (0.2), named by the beat and the time since the scene took over.
//   npm run build && node test/veil.mjs     (writes test/shots/veil-*.png; W=390 H=780 for a phone held upright, veilp-*)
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
  await browser.newContext({ viewport: { width: +process.env.W || 960, height: +process.env.H || 560 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log(e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForTimeout(800);
const lvl = 3,
  tag = +process.env.W && +process.env.W < (+process.env.H || 560) ? 'veilp' : 'veil';
await page.evaluate((lvl) => {
  document.getElementById('title').style.display = 'none';
  document.getElementById('hud').style.visibility = 'visible';
  G.manual = true;
  G.running = true;
  G.player.setVisible(true);
  G.seenCaravan = lvl;
  G.runFrom(G.STAGES.findIndex((s) => s.name === 'caravan'));
}, lvl);
// step the game `sec` seconds (or until `until`), the corporal unhurt; `go`: walk him toward that point (local to the wash)
const play = (sec, o = {}) =>
  page.evaluate(
    async ([sec, o]) => {
      for (let i = 0; i < sec * 60; i++) {
        const P = G.player;
        P.inv = 9;
        if (o.until && (0, eval)(o.until)) return true;
        if (!P.controlEnabled && o.go) P.walk = null; // (left set, he walked on through the scene after)
        if (o.go && P.controlEnabled) {
          const dx = -330 + o.go[0] - P.pos.x,
            dz = -120 + o.go[1] - P.pos.z,
            l = Math.hypot(dx, dz) || 1;
          P.walk = l > 0.5 ? { x: -330 + o.go[0], z: -120 + o.go[1], sp: o.sp || 4.5 } : null;
        }
        if (o.kill)
          for (const e of G.enemies)
            if (!e.dead && !e.hold && e.state !== 'spawn' && e.state !== 'rising')
              e.takeHit({ dmg: 999, heavy: true, poise: 9, stop: 0 }, P, 999); // (poise: through a ward)
        if (o.track) (0, eval)(o.track);
        G.step(1 / 60, true);
        for (let k = 0; k < 12; k++) await null;
        if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0)); // (the awaits: whatever the director resolved goes on before the next frame, as it does in play)
      }
      return false;
    },
    [sec, o],
  );
let n = 0;
const shot = async (name) => {
  await page.evaluate(() => {
    G.step(1 / 60, true);
    G.step(1 / 60);
  });
  await page.screenshot({ path: join(shots, `${tag}-${String(n++).padStart(2, '0')}-${name}.png`) });
};
await play(60, { until: "G.beat==='duel'" });
await play(1.5);
await play(40, { kill: true, until: "G.beat==='bare'" });
const STEP = +process.env.STEP || 0.2;
for (let t = 0; t < 10.5; t += STEP) {
  const beat = await page.evaluate(() => G.beat);
  await shot(`${beat}-${t.toFixed(1)}`);
  await play(STEP);
}
if (!(await page.evaluate(() => G.enemies.some((e) => e.downed && e.kind === 'lone'))))
  errors.push('the first Veiled is not down after the scene');
console.log(errors.length ? errors.join('\n') : 'ok');
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
