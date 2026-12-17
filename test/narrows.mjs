// Stills of the end of the lost caravan (the `caravan` stage in mission.js): the duel with the first Veiled, the cup by his body, the
// corporal's fight with him, the corporal walking back to the others, the rumble and the blade lighting,
// him springing up, the others on the banks, Wren finding the piece of glass and taking it up, more of them coming, the drag at the fork
// where they pull him away, and home to the sergeant at the picket.
//   npm run build && node test/narrows.mjs          (writes test/shots/narrows-*.png; W=390 H=780 for a phone held upright)
//   LVL=3 starts at the duel, LVL=4 at the banks (a retry's starts); the fights are ended for him (every foe struck down), so it
//   shoots the scenes. It fails if the body is turned where it lies, if the corporal comes within a metre of it before it gets
//   up, or if his health is not back by the banks.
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
const lvl = +process.env.LVL || 3, tag = innerTag();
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
    if (o.go && P.controlEnabled) { const dx = -330 + o.go[0] - P.pos.x, dz = -120 + o.go[1] - P.pos.z, l = Math.hypot(dx, dz) || 1; P.walk = l > 0.5 ? { x: -330 + o.go[0], z: -120 + o.go[1], sp: o.sp || 4.5 } : null; }
    if (o.kill) for (const e of G.enemies) if (!e.dead && !e.hold && e.state !== 'spawn' && e.state !== 'rising') e.takeHit({ dmg: 999, heavy: true, poise: 9, stop: 0 }, P, 999); // (poise: through a ward)
    if (o.track) (0, eval)(o.track);
    G.step(1 / 60, true); for (let k = 0; k < 12; k++) await null; if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0)); // (the awaits: whatever the director resolved goes on before the next frame, as it does in play)
  }
  return false;
}, [sec, o]);
let n = 0; const shot = async (name) => { await page.evaluate(() => { G.step(1 / 60, true); G.step(1 / 60); }); await page.screenshot({ path: join(shots, `${tag}-${String(n++).padStart(2, '0')}-${name}.png`) }); };
const beat = (b) => `G.beat==='${b}'`, said = (re) => `${re}.test(G.ui._full||'')`;
const need = async (what, ok) => { if (!ok) { errors.push(what); console.log('FAILED:', what); } };
// how near the corporal is to the body lying on the sand (its feet to its head), the least since `G._gap` was cleared
const GAP = "{ const V=G.enemies.find(e=>e.kind==='lone'); if(V&&V.state==='felled'){ V.root.updateMatrixWorld(true); const j=(n)=>V.rig.J[n].getWorldPosition(new V.pos.constructor()), h=j('neck'), f=j('anL').add(j('anR')).multiplyScalar(0.5), P=G.player, vx=h.x-f.x, vz=h.z-f.z, t=Math.max(0,Math.min(1,((P.pos.x-f.x)*vx+(P.pos.z-f.z)*vz)/(vx*vx+vz*vz||1))); G._gap=Math.min(G._gap??9, Math.hypot(P.pos.x-f.x-vx*t,P.pos.z-f.z-vz*t)); } }";
if (lvl < 4) { await need('nobody was standing in the narrows', await play(10, { until: beat('one') })); await play(1.2); await shot('one-of-them'); }
if (lvl < 4) {
  await play(20, { until: "G.player.controlEnabled" }); await play(0.4); await shot('go-on-alone');
  await play(30, { go: [-2.4, -15], until: "G.enemies.some(e=>!e.hold&&!e.dead)" }); await play(0.8); await shot('he-comes');
  await play(2.5); await need('a soldier joined his fight', !(await page.evaluate(() => G.allies.some((a) => a.foe))));
  await page.evaluate(() => { G.player.hp = 40; }); // (to see it come back)
  await play(10, { kill: true, until: beat('back') }); const face0 = await page.evaluate(() => G.enemies.find((e) => e.kind === 'lone').face);
  const at0 = await page.evaluate(() => [G.player.pos.x, G.player.pos.z]);
  await page.evaluate(() => { G._gap = 9; }); await play(0.4, { track: GAP }); await shot('over-him'); await play(1.4, { track: GAP }); await shot('getting-his-breath');
  await need('no cup', await play(30, { track: GAP, until: beat('cup') })); await play(0.8, { track: GAP }); await shot('the-cup');
  await need('he never started back', await play(30, { track: GAP, until: 'G.player.walk' })); await play(0.2, { track: GAP }); await shot('he-turns-away'); await play(0.9, { track: GAP }); await shot('starts-back');
  await need('the ground never shook', await play(30, { track: GAP, until: beat('rumble') })); await play(0.7, { track: GAP }); await shot('rumble'); await play(1.0, { track: GAP }); await shot('he-stops'); await play(1.0, { track: GAP }); await shot('he-turns');
  const walked = await page.evaluate((a) => Math.hypot(G.player.pos.x - a[0], G.player.pos.z - a[1]), at0); console.log('he walked back', walked.toFixed(2), 'm before the ground shook');
  await play(30, { track: GAP, until: beat('hand') }); await play(0.9); await shot('his-blade'); await play(0.6); await shot('his-blade-lit');
  await need('his blade broke', await page.evaluate(() => G.enemies.find((e) => e.kind === 'lone').rig.blade.every((m) => m.visible !== false)));
  await need('he was turned where he lay', Math.abs((await page.evaluate(() => G.enemies.find((e) => e.kind === 'lone').face)) - face0) < 1e-6);
  const gap = await page.evaluate(() => G._gap); console.log('nearest the corporal came to the body:', gap.toFixed(2), 'm'); await need('the corporal stood in the body', gap > 1.0);
  await play(30, { until: beat('rise') }); await play(0.12); await shot('he-springs'); await play(0.16); await shot('off-his-hands'); await play(0.16); await shot('in-the-air'); await play(0.2); await shot('landing'); await play(0.4); await shot('up'); await play(0.6); await shot('facing-him');
}
await need('they never stood on the banks', await play(60, { until: beat('banks') }));
if (lvl < 4) { const hp = await page.evaluate(() => G.player.hp); console.log('his health at the banks:', hp.toFixed(1)); await need('his health did not come back', hp > 99); }
await play(0.8); await shot('on-the-banks'); await play(1.5); await shot('the-other-bank'); await play(1.6); await shot('they-jump'); await play(0.45); await shot('in-the-air'); await play(0.5); await shot('landed');
await play(20, { until: 'G.player.controlEnabled' }); await play(1.5); await shot('the-fight');
await need('one never came down off the bank', !(await page.evaluate(() => G.enemies.some((e) => !e.dead && e.vault))));
await need('the fight never ended', await play(120, { kill: true, until: beat('glass') }));
for (const [b, ts] of [['after', [1.6, 2.0]], ['sure', [0.8, 1.5, 2.2]]]) { await need(`never came to '${b}'`, await play(20, { until: beat(b) })); for (const t of ts) { await play(t, { until: `G.beat!=='${b}'` }); await shot(b); } }
await need('no glint', await play(10, { until: beat('glint') })); await play(1.0); await shot('wren'); await play(1.15); await shot('a-glint');
await play(10, { until: beat('sees') }); await play(0.3); await shot('she-sees'); await play(10, { until: beat('goes') }); await play(0.6); await shot('she-goes');
await need('she never came to it', await play(10, { until: beat('kneel') })); await play(0.05); await shot('she-comes-in'); await play(0.85); await shot('she-kneels');
await play(10, { until: beat('take') }); await play(0.4); await shot('she-takes-it'); await play(10, { until: beat('piece') }); await play(1.2); await shot('the-piece');
await play(10, { until: beat('look') }); await play(0.3); await shot('he-looks'); await play(1.3); await shot('she-looks-up');
await play(10, { until: beat('lit') }); await play(1.6); await shot('it-lights'); await play(10, { until: beat('watch') }); await play(1.5); await shot('the-rims'); await play(2.6); await shot('the-other-bank'); await play(2.4); await shot('from-high');
// (owner, 17 Dec 2026) more of them: the rims step to the lip, a file walks in behind; the drag at the fork, and they pull him away; home to the sergeant
await need('they never came to the lip', await play(10, { until: beat('lip') })); await play(1.4); await shot('the-lip');
await play(10, { until: beat('more') }); await play(0.6); await shot('more'); await play(1.6); await shot('more-he-turns'); await play(1.0); await shot('more');
await need('no fork', await play(20, { until: beat('fork') })); await play(0.8); await shot('fork'); await play(1.8); await shot('fork-he-stops'); await play(0.9); await shot('fork-he-looks');
await need('nobody held him', await play(20, { until: beat('held') })); await play(1.6); await shot('held'); await play(20, { until: "/none of us/.test(G.ui._full||'')" }); await play(0.6); await shot('we-go-now');
await play(20, { until: "/^Corporal!$/.test(G.ui._full||'')" }); await play(0.5); await shot('corporal'); await play(2.6); await shot('the-file-behind');
await need('they never went', await play(20, { until: beat('away') })); await play(1.6); await shot('goes'); await play(2.4); await shot('goes-head-back'); await play(2.4); await shot('the-drag');
await need('never home', await play(30, { until: beat('picket') })); await play(2.5); await shot('picket'); await play(3.0); await shot('picket'); await play(10, { until: beat('counts') }); await play(1.6); await shot('counts'); await play(3.0); await shot('past-them');
await play(10, { until: beat('five') }); await play(2.4); await shot('five');
console.log(errors.length ? `${errors.length} problem(s):\n` + errors.join('\n') : 'ok');
await browser.close(); server.close(); process.exit(errors.length ? 1 : 0);
