// How an enemy moves round him: one of a kind circling at blade's length and never striking, then drifting back from him, then turning
// where he stands as the captain runs round him. Each is a strip of stills a tenth of a second apart, square on and from the side.
// It also counts, over eight seconds of it, how far the hips are turned from the chest (degrees) and how fast that changes.
//   npm run build && node test/circle.mjs      (KIND=raider for another; DIST=<folder> for another build; writes test/shots/circle-<kind>-*.png)
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = process.env.DIST || join(root, 'dist'),
  shots = join(root, 'test/shots'),
  kind = process.env.KIND || 'glasssentry',
  tag = process.env.TAG || '';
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
const page = await (await browser.newContext({ viewport: { width: 330, height: 460 } })).newPage();
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log(e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForTimeout(800);
const out = await page.evaluate(async (kind) => {
  document.getElementById('title').style.display = 'none';
  document.getElementById('fade').style.opacity = 0;
  G.director.abort();
  G.manual = true;
  G.running = true;
  const X = -150,
    Z = 71;
  G.resetWorld({ site: 'fore', after: false, look: 'captain', player: [X, Z, 0], corin: null });
  const P = G.player,
    e = G.spawn(kind, X, Z + 2.9);
  P.setVisible(false);
  P.controlEnabled = false;
  P.inv = 1e9;
  const J = (n) => e.rig.J[n].rotation,
    deg = (a) => (a * 180) / Math.PI,
    strips = {},
    said = {};
  // how near his shins come to each other: from the middle of one to the middle of the other, at five heights
  const at = (n) => e.rig.J[n].getWorldPosition(e.pos.clone()),
    apart = () => {
      e.root.updateMatrixWorld(true);
      const [a, b, c, d] = ['knL', 'anL', 'knR', 'anR'].map(at);
      let m = 9;
      for (let i = 0; i <= 4; i++)
        for (let j = 0; j <= 4; j++)
          m = Math.min(
            m,
            a
              .clone()
              .lerp(b, i / 4)
              .distanceTo(c.clone().lerp(d, j / 4)),
          );
      return m;
    };
  const run = async (name, sec, from, each) => {
    const cv = document.createElement('canvas'),
      n = 9;
    cv.width = 330 * n;
    cv.height = 460 * 2;
    const g = cv.getContext('2d'),
      tw = [],
      legs = [];
    let k = 0,
      last = null,
      fast = 0;
    for (let i = 0; i < sec * 60; i++) {
      e.cd = 9;
      P.hp = 100;
      each(i / 60);
      G.step(1 / 60, true);
      for (let q = 0; q < 8; q++) await null;
      const t = deg(J('spine').y + J('chest').y);
      tw.push(Math.abs(t));
      legs.push(apart());
      if (last != null) fast = Math.max(fast, Math.abs(t - last) * 60);
      last = t;
      if (i >= from * 60 && i % 6 === 0 && k < n) {
        for (const [row, off] of [0, Math.PI / 2].entries()) {
          const a = Math.atan2(P.pos.x - e.pos.x, P.pos.z - e.pos.z) + off,
            c = G.camera;
          c.position.set(e.pos.x + Math.sin(a) * 5, e.pos.y + 1.25, e.pos.z + Math.cos(a) * 5);
          c.fov = 26;
          c.updateProjectionMatrix();
          c.lookAt(e.pos.x, e.pos.y + 1, e.pos.z);
          G.composer.render();
          g.drawImage(G.renderer.domElement, k * 330, row * 460, 330, 460);
        }
        k++;
      }
    }
    tw.sort((a, b) => a - b);
    legs.sort((a, b) => a - b);
    said[name] =
      `twist at the waist: usual ${tw[tw.length >> 1].toFixed(0)}, most ${tw.at(-1).toFixed(0)} degrees; fastest ${fast.toFixed(0)} a second; shins at the nearest ${(legs[0] * 100).toFixed(0)} cm`;
    strips[name] = cv.toDataURL('image/jpeg', 0.92);
  };
  await run('circling', 8, 2, (t) => (e.dir = t < 4 ? 1 : -1));
  await run('changing', 3, 0.9, (t) => (e.dir = t < 1 ? -1 : 1));
  await run('giving-ground', 3, 0.8, () => {
    // he is walked at, and a little to one side
    P.pos.x += (e.pos.x - P.pos.x) * 0.012;
    P.pos.z += (e.pos.z - P.pos.z) * 0.012;
  });
  // straight at him, and then straight back: how long till his legs go the other way too (they stuck, once, and he walked on as he went back)
  let since = null;
  e.hold = true;
  for (let i = 0; i < 150; i++) {
    const v = i < 60 ? 1.5 : -1.5;
    e.face = 0;
    e.vel.set(0, 0, v);
    e.setLoco(4, 1 / 60);
    if (i >= 60 && since == null && e.goZ < -0.5) since = (i - 60) / 60;
  }
  e.hold = false;
  said['about-turn'] = since == null ? 'STUCK: his legs never turned' : `his legs follow in ${since.toFixed(2)} s`;
  let a = 0;
  await run('turning', 3, 0.5, () => {
    // the captain runs round him
    a += 1.9 / 60;
    P.pos.x = e.pos.x + Math.sin(a) * 2.8;
    P.pos.z = e.pos.z + Math.cos(a) * 2.8;
  });
  return { strips, said };
}, kind);
const stuck = out.said['about-turn'].startsWith('STUCK');
console.log(kind, 'about-turn    ', out.said['about-turn']);
for (const [n, url] of Object.entries(out.strips)) {
  await writeFile(join(shots, `circle-${kind}-${n}${tag}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  console.log(kind, n.padEnd(14), out.said[n]);
}
await browser.close();
server.close();
console.log(errors.length ? 'errors: ' + errors.join('; ') : 'no page errors');
process.exit(errors.length || stuck ? 1 : 0);
