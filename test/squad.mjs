// The squad and the faces of the line, stood in rows in the waystation yard in daylight, for judging them together.
//   npm run build && node test/squad.mjs   (writes test/shots/squad-*.png)
// squad-three: Hale, Brann and Wren in the line's kit, front and back; squad-<name>-face: each close; squad-line: the ten faces of
// the line (FACES) in a row, and squad-line-face: their faces close in two groups; squad-off: the three off duty, as at the fire.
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
const W = +process.env.W || 1100,
  H = +process.env.H || 640;
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
page.on('pageerror', (e) => console.log(e.stack || e.message));
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForTimeout(800);
await page.evaluate(() => {
  for (const id of ['title', 'hud', 'chron']) document.getElementById(id).style.display = 'none';
  document.getElementById('fade').style.opacity = 0;
  G.director.abort();
  G.running = true;
  G.resetWorld({ site: 'way', sky: 'morning', player: [0, 136, 0], corin: null });
  G.player.setVisible(false);
  G.player.controlEnabled = false;
  G.freezeAI = true;
});
const shoot = async (name, pos, look, lens) => {
  await page.evaluate(
    async ([pos, look, lens]) => {
      G.cam.shot(pos, look, 0, lens ? { lens } : undefined);
      for (let k = 0; k < 8; k++) {
        G.step(1 / 60, true);
        await null;
      }
      G.step(1 / 60);
    },
    [pos, look, lens],
  );
  await page.screenshot({ path: join(shots, `squad-${name}.png`) });
};
const stand = (list) =>
  page.evaluate((list) => {
    for (const e of window._s || []) e.setVisible(false);
    window._s = list.map(([look, x, z, sc]) => {
      const e = new G.Extra(look, x, z, 0, { scale: sc });
      e.face = 0;
      return e;
    });
  }, list);
const L = await page.evaluate(() => {
  const S = { ...G.LOOKS.soldier, eye: undefined },
    Q = G.SQUAD,
    on = (b, q) => ({ ...b, ...q });
  window._L = { S, Q, on };
  return true;
});
// the three, in the line's kit
await page.evaluate(() => {
  const { S, Q, on } = window._L;
  window._three = [
    [on(S, Q.hale), -1.3, 122, Q.hale.sc],
    [on(S, Q.brann), 0, 122, Q.brann.sc],
    [on(S, Q.wren), 1.3, 122, Q.wren.sc],
  ];
});
await stand(await page.evaluate(() => window._three));
await shoot('three', [0, 1.3, 126.2], [0, 1.0, 122]);
await shoot('three-back', [0, 1.3, 117.8], [0, 1.0, 122]);
for (const [n, x, h] of [
  ['hale', -1.3, 1.06],
  ['brann', 0, 0.95],
  ['wren', 1.3, 0.94],
]) {
  await shoot(`${n}-face`, [x + 0.22, 1.76 * h, 123.0], [x, 1.7 * h, 122], 0.8);
  await shoot(`${n}-34`, [x + 0.75, 1.74 * h, 122.75], [x, 1.68 * h, 122], 0.7);
}
// off duty (as at the fire): the line's kit with no shield and no sword
await page.evaluate(() => {
  const { S, Q, on } = window._L,
    O = { ...S, shield: undefined, weapon: 'none' };
  window._three = [
    [on(O, Q.hale), -1.3, 122, Q.hale.sc],
    [on(O, Q.brann), 0, 122, Q.brann.sc],
    [on(O, Q.wren), 1.3, 122, Q.wren.sc],
  ];
});
await stand(await page.evaluate(() => window._three));
await shoot('off', [0, 1.3, 126.2], [0, 1.0, 122]);
// the ten faces of the line
await stand(await page.evaluate(() => G.FACES.map((f, i) => [{ ...window._L.S, ...f }, -4.95 + i * 1.1, 122, 1])));
await shoot('line', [0, 1.5, 129.5], [0, 1.0, 122]);
await shoot('line-back', [0, 1.5, 114.5], [0, 1.0, 122]);
for (let g = 0; g < 3; g++) {
  const x = -3.85 + g * 3.3;
  await shoot(`line-face${g + 1}`, [x, 1.78, 123.9], [x, 1.68, 122], 0.85);
}
await browser.close();
server.close();
