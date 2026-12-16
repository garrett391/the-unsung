// Stills of the lost caravan's way back (the `caravan` stage in mission.js): one of the Veiled standing in the narrows, the
// corporal's fight with him, the drover knowing him, him getting up, the others on the banks, and Wren with the piece of glass.
//   npm run build && node test/narrows.mjs          (writes test/shots/narrows-*.png; W=390 H=780 for a phone held upright)
//   LVL=3 starts at the banks (a retry's start); the fights are ended for him (every foe struck down), so it shoots the scenes.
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
const lvl = +process.env.LVL || 2, tag = innerTag();
function innerTag() { return +process.env.W && +process.env.W < (+process.env.H || 560) ? 'narrowsp' : 'narrows'; }
await page.evaluate((lvl) => {
  document.getElementById('title').style.display = 'none'; document.getElementById('hud').style.visibility = 'visible';
  G.manual = true; G.running = true; G.player.setVisible(true); G.seenCaravan = lvl; G.runFrom(['forecourt', 'halls', 'door', 'ascent', 'road', 'waystation', 'muster', 'patrol', 'beacon', 'picket', 'lesson', 'caravan', 'tracks'].indexOf('caravan'));
}, lvl);
// step the game `sec` seconds (or until `until`), the corporal unhurt; `go`: walk him toward that point (local to the wash)
const play = (sec, o = {}) => page.evaluate(async ([sec, o]) => {
  for (let i = 0; i < sec * 60; i++) {
    const P = G.player; P.inv = 9; if (o.until && (0, eval)(o.until)) return true;
    if (!P.controlEnabled && o.go) P.walk = null; // (left set, he walked on through the scene after)
    if (o.go && P.controlEnabled) { const dx = -330 + o.go[0] - P.pos.x, dz = -120 + o.go[1] - P.pos.z, l = Math.hypot(dx, dz) || 1; P.walk = l > 0.5 ? { x: -330 + o.go[0], z: -120 + o.go[1], sp: 4.5 } : null; }
    if (o.kill) for (const e of G.enemies) if (!e.dead && !e.hold && e.state !== 'spawn' && e.state !== 'rising') e.takeHit({ dmg: 999, heavy: true, stop: 0 }, P, 999);
    G.step(1 / 60, true); if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  return false;
}, [sec, o]);
let n = 0; const shot = async (name) => { await page.evaluate(() => { G.step(1 / 60, true); G.step(1 / 60); }); await page.screenshot({ path: join(shots, `${tag}-${String(n++).padStart(2, '0')}-${name}.png`) }); };
const beat = (b) => `G.beat==='${b}'`, said = (re) => `${re}.test(G.ui._full||'')`;
const need = async (what, ok) => { if (!ok) { errors.push(what); console.log('FAILED:', what); } };
if (lvl < 3) {
  await need('the way back never began', await play(40, { until: "G.player.controlEnabled&&/picket/.test(document.getElementById('obj').textContent)" }));
  await need('nobody was standing in the narrows', await play(90, { go: [2.6, -7.5], until: beat('one') }));
  await play(1.6); await shot('one-of-them'); await play(2.4); await shot('the-drover');
  await play(20, { until: 'G.beadOut' }); await play(1.2); await shot('the-shard');
  await play(20, { until: "G.player.controlEnabled" }); await play(0.4); await shot('go-on-alone');
  await play(30, { go: [-2.4, -15], until: "G.enemies.some(e=>!e.hold&&!e.dead)" }); await play(0.8); await shot('he-comes');
  await play(2.5); await need('a soldier joined his fight', !(await page.evaluate(() => G.allies.some((a) => a.foe))));
  await play(10, { kill: true, until: beat('known') }); await play(0.6); await shot('down');
  await play(3.0); await shot('they-come-up');
  await need('the drover never spoke', await play(30, { until: said('/I know him/') })); await play(1.0); await shot('i-know-him');
  await play(30, { until: said('/dying/') }); await play(2.0); await shot('dying');
  await play(30, { until: beat('hand') }); await play(0.9); await shot('his-blade');
  await need('his blade broke', await page.evaluate(() => G.enemies[G.enemies.length - 1].rig.blade.every((m) => m.visible !== false)));
  await play(30, { until: beat('rise') }); await play(0.5); await shot('he-gets-up'); await play(0.7); await shot('up');
}
await need('they never stood on the banks', await play(60, { until: beat('banks') }));
await play(0.8); await shot('on-the-banks'); await play(1.5); await shot('the-other-bank'); await play(1.6); await shot('they-jump'); await play(0.45); await shot('in-the-air'); await play(0.5); await shot('landed');
await play(20, { until: 'G.player.controlEnabled' }); await play(1.5); await shot('the-fight');
await need('one never came down off the bank', !(await page.evaluate(() => G.enemies.some((e) => !e.dead && e.vault))));
await need('the drover is not sitting through it', await page.evaluate(() => { const v = G.extras[0]; return !!v.clip && !v.to; }));
await need('the fight never ended', await play(120, { kill: true, until: beat('glass') }));
await play(2.2); await shot('the-piece'); await play(2.0); await shot('the-piece-2'); await play(1.6); await shot('he-looks'); await play(2.5); await shot('we-dont-stop');
console.log(errors.length ? `${errors.length} problem(s):\n` + errors.join('\n') : 'ok');
await browser.close(); server.close(); process.exit(errors.length ? 1 : 0);
