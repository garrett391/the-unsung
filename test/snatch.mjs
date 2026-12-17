// Stills of the lost caravan's bend (the `caravan` stage in mission.js), at real timing: the drover, the raiders walking in from both
// ends with their rope, the fight, the quiet after it and the javelin, who threw it, the boy running south and roped, and the chase.
//   npm run build && node test/snatch.mjs     (writes test/shots/snatch-*.png; W=390 H=780 for a phone held upright, snatchp-*)
//   LVL=1 starts at the raiders closing, LVL=2 as the boy runs (a retry's starts). The fights are ended for him.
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
const lvl = +process.env.LVL || 0, tag = +process.env.W && +process.env.W < (+process.env.H || 560) ? 'snatchp' : 'snatch';
await page.evaluate((lvl) => {
  document.getElementById('title').style.display = 'none'; document.getElementById('hud').style.visibility = 'visible';
  G.manual = true; G.running = true; G.player.setVisible(true); G.seenCaravan = lvl; G.runFrom(G.STAGES.findIndex((s) => s.name === 'caravan'));
}, lvl);
// step the game `sec` seconds (or until `until`), the corporal unhurt; `go`: walk him toward that point (local to the wash)
const play = (sec, o = {}) => page.evaluate(async ([sec, o]) => {
  for (let i = 0; i < sec * 60; i++) {
    const P = G.player; P.inv = 9; if (o.until && (0, eval)(o.until)) return true;
    if (!P.controlEnabled && o.go) P.walk = null; // (left set, he walked on through the scene after)
    if (o.go && P.controlEnabled) { const dx = -330 + o.go[0] - P.pos.x, dz = -120 + o.go[1] - P.pos.z, l = Math.hypot(dx, dz) || 1; P.walk = l > 0.5 ? { x: -330 + o.go[0], z: -120 + o.go[1], sp: o.sp || 4.5 } : null; }
    if (o.kill) for (const e of G.enemies) if (!e.dead && !e.hold && e.state !== 'spawn' && e.state !== 'rising') e.takeHit({ dmg: 999, heavy: true, poise: 9, stop: 0 }, P, 999); // (poise: through a ward)
    if (o.track) (0, eval)(o.track);
    G.step(1 / 60, true); for (let k = 0; k < 12; k++) await null; if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0)); // (the awaits: whatever the director resolved goes on before the next frame, as it does in play)
  }
  return false;
}, [sec, o]);
let n = 0; const shot = async (name) => { await page.evaluate(() => { G.step(1 / 60, true); G.step(1 / 60); }); await page.screenshot({ path: join(shots, `${tag}-${String(n++).padStart(2, '0')}-${name}.png`) }); };
const need = (what, ok) => { if (!ok) { errors.push(what); console.log('FAILED:', what); } }, beat = (b) => `G.beat==='${b}'`;
const at = async (b, times, max = 60, o = {}) => { need(`never came to '${b}'`, await play(max, { ...o, until: beat(b) })); for (const t of times) { await play(t, { until: `G.beat!=='${b}'` }); await shot(b); } };
const tp = (x, z) => page.evaluate(([x, z]) => G.player.place(-330 + x, -120 + z, 0), [x, z]);
if (!lvl) { // on to the drover: past the opening, and put down by each thing there is to find
  await play(90, { until: beat('road') }); await play(20, { until: 'G.player.controlEnabled' }); await tp(6.5, 3); await play(1); await play(10, { until: 'G.player.controlEnabled' });
  for (const [x, z] of [[8.3, 10.4], [5.2, 13.2], [2.6, 25]]) { await tp(x, z); await play(1); await play(20, { until: 'G.player.controlEnabled' }); await play(3); }
  need('no drover', await play(60, { until: "/under the wagon/.test(document.getElementById('obj').textContent)" })); await play(1); await tp(9.4, 14.5);
  await at('witness', [1], 60);
}
if (lvl < 2) {
  await at('walk', [0.9, 1.8, 1.0, 1.4], 30); await at('rope', [0.5, 1.2], 10); await at('bend', [1.5, 4], 20);
  await at('quiet', [0.4, 1.8, 3.0, 4.0, 4.5], 150, { kill: true }); await at('throw', [0.3, 0.2], 30); await at('hit', [0.03, 0.15, 0.5, 1.6], 5); await at('thrower', [0.15, 1.2, 1.2], 10);
  await at('kneels', [1.0, 1.9], 20); await at('red', [0.4, 1.6, 1.4], 10);
}
await at('runs', [0.4, 0.7, 0.6, 0.6, 0.5], 20); await at('roped', [0.15, 0.4, 0.8], 10); await at('haul', [0.6, 2.0, 3.0], 10);
{ const red = await page.evaluate(() => G.enemies.filter((e) => e.kind === 'skirmisher' && !e.dead).length); need('the thrower is not there', red === 1);
  need('the boy was never taken off', await play(40, { until: "!G.allies.some((a) => a.type.name === 'CORIN')" })); await shot('gone');
  need('the three at the mouth were never down', await play(30, { kill: true, until: "!G.enemies.some((e) => !e.dead && !e.hold)" })); await play(0.5); await shot('after-them');
  console.log('with him:', JSON.stringify(await page.evaluate(() => G.allies.map((a) => [a.type.name, +a.dist(G.player).toFixed(1)]))));
  await at('one', [1, 2], 40, { go: [0, -14], sp: 2.4 }); await play(20, { until: "/Stay back/.test(G.ui._full||'')" }); await play(0.8); await shot('stay-back');
  await at('duel', [0.5], 10); need('he never jumped', await play(20, { go: [-4.5, -20], until: "G.enemies.some(e=>e.kind==='lone'&&!e.hold)" })); for (const t of [0.5, 0.45, 0.35, 0.5]) { await play(t); await shot('he-jumps'); }
}
console.log(errors.length ? 'FAILED: ' + errors.join('; ') : 'ok'); await browser.close(); server.close(); process.exit(errors.length ? 1 : 0);
