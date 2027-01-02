// The tallyman and his cord (actors/snare.js), played in the wash's bend with nobody else about: one tallyman on the corporal,
// one on Hale. Shoots him as he stands, the whirl, the loop in the air, the corporal held (the prompt and its meter), the
// corporal breaking it and the tallyman thrown open; then Hale held and cut loose by a blow on the man holding him. Fails if a
// line never takes, if Strike does not break it, or if anyone is still held at the end.
//   npm run build && node test/snare.mjs      (writes test/shots/snare-*.png; W=390 H=780 for a phone held upright, snarep-*)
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
const W = +process.env.W || 960,
  H = +process.env.H || 560,
  tag = W < H ? 'snarep' : 'snare';
const page = await (await browser.newContext({ viewport: { width: W, height: H }, hasTouch: W < H })).newPage();
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log(e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForTimeout(800);
await page.evaluate(() => {
  document.getElementById('title').style.display = 'none';
  document.getElementById('hud').style.visibility = 'visible';
  document.getElementById('fade').style.opacity = 0;
  G.director.abort();
  G.manual = true;
  G.running = true;
  const X = -330,
    Z = -120;
  G.resetWorld({ site: 'wash', sky: 'morning', look: 'corporal', player: [X + 3.5, Z + 16, 0], corin: null });
  G.player.setVisible(true);
  G.player.controlEnabled = true;
  G.maxAtk = 2;
  window.T1 = G.spawn('tallyman', X + 2.5, Z + 23);
  window.HA = G.enlist({ soldier: true, name: 'HALE', look: G.LOOKS.soldier, slot: [3, 1], at: [X + 6.5, Z + 15, 0] });
  HA.standBy = true;
  HA.post = [X + 6.5, Z + 15, 0]; // (he keeps out of it: left to himself he goes for the tallyman and cuts the corporal loose, which is the game's way, and not this test's)
  G.cam.behind(Math.PI, 0);
  window.LOG = [];
  G.on((k, e) => {
    if (k === 'snared' || k === 'loosed' || k === 'cast')
      LOG.push(k + ':' + (e.how || '') + '@' + G.time.toFixed(2) + ' got ' + (G.snares[0] ? G.snares[0].got : '-'));
  });
});
const play = (sec, until) =>
  page.evaluate(
    async ([sec, until]) => {
      for (let i = 0; i < sec * 60; i++) {
        if (until && (0, eval)(until)) return true;
        G.player.hp = 100;
        G.step(1 / 60, true);
        // (every line that is out, and the arm of whoever has it, is somewhere)
        const lines = [
          ...[...G.casts, ...G.snares].map((c) => c.line.line.p),
          ...G.enemies.filter((e) => e.whirl?.visible).map((e) => e.whirl.line.p),
        ];
        if (
          [...lines, ...G.enemies.map((e) => e.cur)].some((p) => p.some(Number.isNaN)) ||
          (window.T1 &&
            [T1.rig.J.elR, T1.rig.J.shR].some((j) => Number.isNaN(j.rotation.x + j.rotation.y + j.rotation.z)))
        )
          throw Error('a line or an arm is nowhere, at ' + G.time.toFixed(2));
        for (let k = 0; k < 8; k++) await null;
      }
      return false;
    },
    [sec, until],
  );
let n = 0;
const shot = async (name) => {
  await page.evaluate(() => {
    G.step(1 / 60, true);
    G.step(1 / 60);
  });
  await page.screenshot({ path: join(shots, `${tag}-${String(n++).padStart(2, '0')}-${name}.png`) });
};
const need = (what, ok) => {
  if (!ok) {
    errors.push(what);
    console.log('FAILED:', what);
  }
};
await play(0.5);
await page.evaluate(() => {
  T1.cd = 0.3;
  T1.mark = null;
});
await shot('stands');
need('he never whirled', await play(12, "T1.state==='wind'&&T1.st>0.6"));
await shot('whirl');
need('nothing thrown', await play(4, 'G.casts.length'));
await play(0.12);
await shot('in-the-air');
need('the corporal was never held', await play(4, 'G.player.snared'));
await play(0.5);
await shot('held');
await play(1.4);
await shot('drawn-in');
for (let i = 0; i < 3; i++) {
  await page.evaluate(() => {
    G.player.buf = { a: 'l', t: G.time };
  });
  await play(0.15);
}
await shot('heaving');
let presses = 3;
for (; presses < 12 && (await page.evaluate(() => G.player.snared)); presses++) {
  await page.evaluate(() => {
    G.player.buf = { a: 'l', t: G.time };
  });
  await play(0.15);
}
console.log('presses to break:', presses);
need('Strike did not break it', await page.evaluate(() => !G.player.snared && T1.open));
await shot('broke-open');
await page.evaluate(() => {
  G.player.buf = { a: 'l', t: G.time };
});
await play(0.35);
await shot('riposte');
await play(1.5);
await page.evaluate(() => {
  for (const e of G.enemies) {
    e.dead = true;
    e.gone = true;
    e.setVisible(false);
  }
  window.T1 = G.spawn('tallyman', -330 + 2.5, -120 + 24);
  T1.cd = 9; // (not before he is told to: left to himself he threw while nobody was looking, about one run in five)
  G.player.place(-330 + 3.5, -120 + 16, 0);
});
// a roll goes through it
await play(2.5);
await page.evaluate(() => {
  T1.cd = 0;
});
need('no second throw', await play(14, 'G.casts.length'));
await page.evaluate(() => {
  G.player.inv = 1.2;
});
await play(1.2);
need('a roll did not go through it', await page.evaluate(() => !G.player.snared));
await shot('missed');
// Hale held, and cut loose by the corporal
await page.evaluate(() => {
  T1.mark = HA;
  T1.cd = 0;
  T1.mineT = 0;
  G.player.controlEnabled = false;
}); // (out of it: the tallyman is Hale's now)
need('Hale was never held', await play(25, 'HA.snared'));
await play(0.6);
await page.evaluate(() => {
  const P = G.player;
  G.cam.shot(
    [(HA.pos.x + T1.pos.x) / 2 + 5, P.pos.y + 2.2, (HA.pos.z + T1.pos.z) / 2 - 3],
    [(HA.pos.x + T1.pos.x) / 2, P.pos.y + 1, (HA.pos.z + T1.pos.z) / 2],
    0,
  );
});
await shot('hale-held');
await page.evaluate(() => {
  T1.takeHit({ dmg: 5, poise: 1, knock: 2 }, G.player, 5);
});
await play(0.3);
need('a blow on the holder did not free Hale', await page.evaluate(() => !HA.snared));
await shot('hale-loose');
need('someone is still held', await page.evaluate(() => !G.snares.length));
console.log(await page.evaluate(() => LOG.join(' | ')));
console.log(errors.length ? 'FAILED: ' + errors.join('; ') : 'ok');
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
