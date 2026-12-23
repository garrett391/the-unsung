// The bare Veiled beside the corporal, for judging whether they belong in one picture: him as he is, him with the painted
// surface taken off (no weave, his skin's paint blurred to flat tones; his glass is left), and the corporal, at one distance.
//   npm run build && node test/style.mjs   (writes test/shots/style-*.png)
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
      const f = join(dist, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]);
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
  await browser.newContext({ viewport: { width: 600, height: 760 }, deviceScaleFactor: 2 })
).newPage();
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log(e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForTimeout(800);
const X = 0.5,
  Z = 122,
  GAP = 3;
await page.evaluate(
  async ([X, Z, GAP]) => {
    for (const id of ['title', 'hud', 'chron']) document.getElementById(id).style.display = 'none';
    document.getElementById('fade').style.opacity = 0;
    G.director.abort();
    G.running = true;
    G.resetWorld({ site: 'way', sky: 'morning', player: [X + GAP, Z, 0], corin: null });
    G.player.controlEnabled = false;
    G.player.calm = true;
    G.freezeAI = true;
    const mk = (x) => {
      const e = G.spawn('lone', x, Z);
      e.face = 0;
      e.rig.unveil(true);
      return e;
    };
    mk(X - GAP);
    const plain = mk(X);
    // the painted surface off the middle one
    plain.root.traverse((m) => {
      const mat = m.material;
      if (!m.isMesh || !mat) return;
      const t = mat.map;
      if (!t || !t.image || !t.image.getContext) return;
      if (t.wrapS === 1000 && t.wrapT === 1000) mat.map = null;
      else {
        // his skin: the same paint, with everything smaller than a finger's breadth blurred out of it
        const src = t.image,
          sm = document.createElement('canvas'),
          c = document.createElement('canvas');
        sm.width = sm.height = 40;
        sm.getContext('2d').drawImage(src, 0, 0, 40, 40);
        c.width = src.width;
        c.height = src.height;
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(sm, 0, 0, c.width, c.height);
        const n = t.clone();
        n.image = c;
        n.needsUpdate = true;
        mat.map = n;
      }
      mat.needsUpdate = true;
    });
    for (let k = 0; k < 30; k++) {
      G.step(1 / 60, true);
      await null;
    }
  },
  [X, Z, GAP],
);
const files = [];
for (const [row, d, h, at, lens] of [
  ['bust', 1.9, 1.6, 1.5, 0.6],
  ['full', 4.6, 1.2, 0.95, 0.7],
])
  for (const [who, x] of [
    ['asis', X - GAP],
    ['plain', X],
    ['corporal', X + GAP],
  ]) {
    await page.evaluate(
      async ([x, Z, d, h, at, lens]) => {
        G.cam.shot([x + d * 0.25, h, Z + d], [x, at, Z], 0, { lens });
        for (let k = 0; k < 8; k++) {
          G.step(1 / 60, true);
          await null;
        }
        G.step(1 / 60);
      },
      [x, Z, d, h, at, lens],
    );
    const f = `style-${row}-${who}.png`;
    files.push(f);
    await page.screenshot({ path: join(shots, f) });
  }
// the six on one sheet
const sheet = await (await browser.newContext({ viewport: { width: 1800, height: 1580 } })).newPage();
const img = async (f) => `data:image/png;base64,${(await readFile(join(shots, f))).toString('base64')}`;
const cells = [];
for (const f of files) cells.push(`<img src="${await img(f)}">`);
await sheet.setContent(`<style>body{margin:0;background:#111;color:#eee;font:600 26px sans-serif}
  .g{display:grid;grid-template-columns:repeat(3,600px)}img{width:600px;height:760px;display:block}
  .h div{padding:16px 0;text-align:center}</style>
  <div class="g h"><div>As he is now</div><div>Surface detail stripped</div><div>The corporal</div></div>
  <div class="g">${cells.join('')}</div>`);
await sheet.screenshot({ path: join(shots, 'style-sheet.png') });
console.log(errors.length ? errors.join('\n') : 'ok');
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
