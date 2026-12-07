// Stills of the picket's sunrise at the well: his walk round the well (logged against the buckets) and the buckler and sword
// he lays on its footing, close from several sides.
//   npm run build && node test/well.mjs            (writes test/shots/well-*.png)
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), dist = join(root, 'dist'), shots = join(root, 'test/shots');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.mp3': 'audio/mpeg' };
const server = http.createServer(async (q, s) => { try { const f = join(dist, q.url === '/' ? 'index.html' : q.url.split('?')[0]); s.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }); s.end(await readFile(f)); } catch { s.writeHead(404); s.end(); } }).listen(0);
await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: +process.env.W || 960, height: +process.env.H || 560 } })).newPage();
page.on('pageerror', (e) => console.log(e.stack || e.message));
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`); await page.waitForTimeout(800);
await page.evaluate(() => { G.manual = true; G.auto = true; document.getElementById('title').style.display = 'none'; document.getElementById('hud').style.visibility = 'visible'; G.running = true; G.player.setVisible(true); G.runFrom(9); });
const step = (n, render = false) => page.evaluate(async ([n, render]) => { for (let i = 0; i < n; i++) { G.step(1 / 60, !(render && i === n - 1)); if (i % 20 === 0) await null; } }, [n, render]);
// to the sunrise: the wide shot is up once Hale sits at the fire
for (let i = 0; i < 600 && !(await page.evaluate(() => G.props.some((p) => p.parent === G.player.rig.J.haR))); i++) { await page.evaluate(() => { G.confirm = true; const P = G.player, w = G.level.way; if (P.controlEnabled && w) { P.pos.x = w.x + 0.8; P.pos.z = w.z + 0.8; } }); await step(30); }
await page.evaluate(() => { G.auto = false; });
// his walk to the well: closest he comes to each bucket and to the well's footing (local coordinates)
const walk = await page.evaluate(async () => { const F = [260, -160], P = G.player, B = [[0.9, -46.8], [-3.6, -47.0]], W = [-1.5, -45.5]; const m = { b0: 9, b1: 9, well: 9, path: [] };
  for (let i = 0; i < 60 * 14 && G.beat !== 'lay'; i++) { G.step(1 / 60, true); const x = P.pos.x - F[0], z = P.pos.z - F[1]; m.b0 = Math.min(m.b0, Math.hypot(x - B[0][0], z - B[0][1])); m.b1 = Math.min(m.b1, Math.hypot(x - B[1][0], z - B[1][1])); m.well = Math.min(m.well, Math.hypot(x - W[0], z - W[1])); if (i % 15 === 0) m.path.push([+x.toFixed(2), +z.toFixed(2), +(P.face).toFixed(2)]); if (i % 4 === 0) await null; }
  return m; });
console.log('closest to the bucket by the well', walk.b0.toFixed(2), 'the other', walk.b1.toFixed(2), 'the well', walk.well.toFixed(2)); console.log(JSON.stringify(walk.path));
await step(60 * 2.6, true); await page.screenshot({ path: join(shots, 'well-0-laid.png') });
// close on the kit from round it
const views = [[3.2, 0.9, 0.2], [2.6, 1.1, 1.6], [2.6, 1.1, -1.4], [2.0, 2.6, 0.1], [1.9, 0.5, 0.9]];
let n = 1; for (const [r, h, a] of views) {
  await page.evaluate(([r, h, a]) => { const F = [260, -160], W = [-1.5, -45.5], wu = 0.8985, wv = 0.4393, c = Math.cos(a), s = Math.sin(a), ux = wu * c - wv * s, uz = wv * c + wu * s, kx = F[0] + W[0] + wu * 1.6 - wv * 0.2, kz = F[1] + W[1] + wv * 1.6 + wu * 0.2, x = F[0] + W[0] + ux * (1.6 + r), z = F[1] + W[1] + uz * (1.6 + r), gy = G.level.height(kx, kz);
    G.player.setVisible(false); G.cam.hold([x, gy + h, z], [kx, gy + 0.45, kz], { lens: 0.7 }); }, [r, h, a]);
  await step(3, true); await page.screenshot({ path: join(shots, `well-${n++}.png`) });
}
await browser.close(); server.close();
