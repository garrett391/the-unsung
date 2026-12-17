import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), dist = join(root, 'dist'), shots = join(root, 'test/shots');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.mp3': 'audio/mpeg' };
const server = http.createServer(async (q, s) => { try { const f = join(dist, q.url === '/' ? 'index.html' : q.url.split('?')[0]), body = await readFile(f); s.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }); s.end(body); } catch { s.writeHead(404); s.end(); } }).listen(0);
await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: +process.env.W || 960, height: +process.env.H || 560 } })).newPage();
const errors = []; page.on('pageerror', (e) => { errors.push(e.message); console.log(e.stack || e.message); });
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`); await page.waitForTimeout(800);

// Stills of the snatch at the lost caravan's bend (the `caravan` stage in mission.js): the wind stopping, the javelin in the wagon,
// and two raiders hauling Corin off on a rope; nobody stops them, so it also checks that the boy taken starts it again at the drover.
//   npm run build && node test/snatch.mjs     (writes test/shots/snatch-*.png)
await page.evaluate(() => {
  document.getElementById('title').style.display = 'none'; document.getElementById('hud').style.visibility = 'visible';
  G.manual = true; G.running = true; G.player.setVisible(true); G.seenCaravan = 1; G.runFrom(['forecourt', 'halls', 'door', 'ascent', 'road', 'waystation', 'muster', 'patrol', 'beacon', 'picket', 'lesson', 'caravan', 'tracks'].indexOf('caravan'));
});
const play = (sec, o = {}) => page.evaluate(async ([sec, o]) => {
  for (let i = 0; i < sec * 60; i++) {
    const P = G.player; P.inv = 9; if (o.until && (0, eval)(o.until)) return true;
    if (o.track) (0, eval)(o.track);
    G.step(1 / 60, true); for (let k = 0; k < 12; k++) await null; if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  return false;
}, [sec, o]);
let n = 0; const errors2 = []; const shot = async (name) => { await page.evaluate(() => { G.step(1 / 60, true); G.step(1 / 60); }); await page.screenshot({ path: join(shots, `snatch-${String(n++).padStart(2, '0')}-${name}.png`) }); };
const need = (what, ok) => { if (!ok) { errors.push(what); console.log('FAILED:', what); } };
need('no silence', await play(60, { until: "G.beat==='still'" })); await play(1.0); await shot('still'); await play(1.7); await shot('he-turns'); await play(1.3); await shot('the-drover');
need('nothing thrown', await play(10, { until: "G.beat==='throw'" })); await play(0.1); await shot('the-bank'); await play(0.3); await shot('coming');
need('it never hit', await play(10, { until: "G.beat==='hit'" })); await play(0.2); await shot('javelin');
need('no control', await play(40, { until: 'G.player.controlEnabled' }));
// strike four of them down where they stand, so the snatch comes
await play(3); await page.evaluate(() => { let k = 0; for (const e of G.enemies) if (!e.dead && e.state !== 'spawn' && k < 4) { e.takeHit({ dmg: 999, heavy: true, poise: 9, stop: 0 }, G.player, 999); k++; } });
need('no thrower at the edge', await play(30, { until: "G.beat==='bait'" })); await play(1.2); await shot('the-thrower');
await play(10, { until: "G.beat==='runs'" }); await play(0.8); await shot('corin-runs');
need('no leap', await play(10, { until: "G.beat==='leap'" })); await play(0.25); await shot('the-leap');
await play(10, { until: "G.beat==='behind'" }); await play(1.6); await shot('behind-him'); await play(0.9); await shot('they-rise');
need('nobody came for the boy', await play(30, { until: "G.beat==='roped'" })); await play(0.5); await shot('roped');
need('control never came back', await play(10, { until: 'G.player.controlEnabled' }));
// stand him off to the side of the boy, looking at him, and hold still
const look = "{ const P=G.player, C=G.allies[3]; P.controlEnabled=true; G.cam.yaw=Math.atan2(C.pos.x-P.pos.x,C.pos.z-P.pos.z)+Math.PI; G.cam.manualT=1e9; G.cam.pitch=0.12; }";
await page.evaluate(() => { const P = G.player, C = G.allies[3]; P.place(C.pos.x + 6, C.pos.z - 2, 0); for (const e of G.enemies) if (!e.haul) e.hold = true; });
need('they never took hold of him', await play(10, { until: 'G.enemies.some(e=>e.haul&&e.layer)', track: look }));
for (let k = 0; k < 6; k++) { await play(1.6, { track: look + "{ const P=G.player, C=G.allies[3]; P.place(C.pos.x + 5.5, C.pos.z - 1.5, 0); }" }); await shot(`haul-${k}`); console.log('haul', k, await page.evaluate(() => { const C = G.allies[3]; return [C.pos.x + 330, C.pos.z + 120, ...G.enemies.filter((e) => e.haul).map((e) => e.state)].map((v) => typeof v === 'number' ? v.toFixed(1) : v).join(' '); })); }
need('the boy was never taken', await play(40, { until: "G.beat==='taken'" })); await play(0.8); await shot('taken');
need('it did not start again at the drover', await play(20, { until: "G.cinematic&&G.extras.length&&!G.enemies.length&&G.beat!=='taken'" }));
console.log(errors.length ? 'FAILED: ' + errors.join('; ') : 'ok'); await browser.close(); server.close(); process.exit(errors.length ? 1 : 0);
