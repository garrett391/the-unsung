// What the game holds in memory as its chapters are started one after another, on a phone's settings (390x780, graphics HIGH), in
// megabytes: script (its own, and the arrays behind the shapes) and the graphics chip (shapes, pictures, what is drawn into: counted from
// what WebGL is asked for). A phone shuts a page that holds too much. Counts, not times: two builds of the game (DIST) compare exactly,
// and it does not matter what else is running.
//   npm run build && node test/memory.mjs
// STAGES: which chapters, in order (the campaign's checkpoints).
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const { DIST, STAGES = 'forecourt,halls,waystation,muster,patrol,beacon,picket,lesson,caravan,tents,tracks' } =
  process.env;
const dist = DIST || join(dirname(fileURLToPath(import.meta.url)), '../dist');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.mp3': 'audio/mpeg' };
const server = http
  .createServer(async (q, s) => {
    try {
      const f = join(dist, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]),
        body = await readFile(f);
      s.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
      s.end(body);
    } catch {
      s.writeHead(404);
      s.end();
    }
  })
  .listen(0);
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--no-sandbox',
    '--js-flags=--expose-gc',
  ],
});
const page = await (
  await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1, hasTouch: true })
).newPage();
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log(e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.addInitScript(() => {
  const gl = WebGL2RenderingContext.prototype,
    held = (window.chip = { shapes: 0, pictures: 0, targets: 0 }),
    size = new Map(), // of each buffer and picture: [which of the three, bytes]
    on = {}; // what is bound where
  let unit = 0;
  const put = (o, kind, bytes) => {
      if (!o) return;
      drop(o);
      size.set(o, [kind, bytes]);
      held[kind] += bytes;
    },
    drop = (o) => {
      if (!size.has(o)) return;
      const [kind, bytes] = size.get(o);
      held[kind] -= bytes;
      size.delete(o);
    },
    after = (name, f) => {
      const was = gl[name];
      gl[name] = function (...a) {
        const r = was.apply(this, a);
        f(...a);
        return r;
      };
    };
  // (bytes to a dot, by the name of the format; the rest are four)
  const DOT = {
      R8: 1,
      RED: 1,
      LUMINANCE: 1,
      R16F: 2,
      RG8: 2,
      DEPTH_COMPONENT16: 2,
      RGBA16F: 8,
      RG32F: 8,
      RGBA32F: 16,
      DEPTH32F_STENCIL8: 8,
    },
    of = Object.fromEntries(Object.entries(DOT).map(([k, n]) => [gl[k], n])),
    dot = (format) => of[format] || 4,
    face = (t) => t >= gl.TEXTURE_CUBE_MAP_POSITIVE_X && t <= gl.TEXTURE_CUBE_MAP_NEGATIVE_Z,
    tex = (t) => on[unit + ':' + (face(t) ? gl.TEXTURE_CUBE_MAP : t)],
    small = (levels) => (levels > 1 ? 4 / 3 : 1); // (its smaller copies)
  after('bindBuffer', (t, b) => (on[t] = b));
  after('bufferData', (t, d) => put(on[t], 'shapes', typeof d === 'number' ? d : d?.byteLength || 0));
  after('activeTexture', (u) => (unit = u));
  after('bindTexture', (t, o) => (on[unit + ':' + t] = o));
  after('texStorage2D', (t, l, f, w, h) =>
    put(tex(t), 'pictures', dot(f) * w * h * small(l) * (t === gl.TEXTURE_CUBE_MAP ? 6 : 1)),
  );
  after('texStorage3D', (t, l, f, w, h, d) => put(tex(t), 'pictures', dot(f) * w * h * d * small(l)));
  after('texImage2D', (t, l, f, ...a) => {
    if (l) return;
    const [w, h] = a.length > 3 ? a : [a[2].width, a[2].height];
    put(tex(t), 'pictures', dot(f) * w * h * (face(t) ? 6 : 1));
  });
  after('texImage3D', (t, l, f, w, h, d) => l || put(tex(t), 'pictures', dot(f) * w * h * d));
  after('bindRenderbuffer', (_, o) => (on.target = o));
  after('renderbufferStorage', (_, f, w, h) => put(on.target, 'targets', dot(f) * w * h));
  after('renderbufferStorageMultisample', (_, n, f, w, h) =>
    put(on.target, 'targets', dot(f) * w * h * Math.max(1, n)),
  );
  for (const f of ['deleteBuffer', 'deleteTexture', 'deleteRenderbuffer']) after(f, drop);
});
await page.goto(`http://localhost:${server.address().port}/?gfx=high`);
await page.waitForTimeout(1500);
await page.evaluate(() => {
  document.getElementById('title').style.display = 'none';
  G.manual = G.running = G.auto = true;
  G.player.setVisible(true);
});
const cdp = await page.context().newCDPSession(page);
const row = (...a) => console.log(String(a[0]).padEnd(12), ...a.slice(1).map((v) => String(v).padStart(9)));
row('', 'script', 'arrays', 'shapes', 'pictures', 'targets', 'in all');
for (const name of ['(title)', ...STAGES.split(',')]) {
  if (name !== '(title)')
    await page.evaluate(async (n) => {
      G.runFrom(G.STAGES.findIndex((s) => s.name === n));
      for (let i = 0; i < 12; i++) {
        G.step(1 / 60, true);
        await new Promise((r) => setTimeout(r));
      }
      // (what the game draws under the black before a fade up: all of the place, in view or not)
      G.auto = false;
      G.warm();
      G.auto = true;
      G.composer.render();
    }, name);
  const chip = await page.evaluate(() => (gc(), gc(), window.chip)),
    { usedSize, backingStorageSize = 0 } = await cdp.send('Runtime.getHeapUsage'),
    all = [usedSize, backingStorageSize, chip.shapes, chip.pictures, chip.targets].map((n) => Math.round(n / 1e6));
  row(
    name,
    ...all,
    all.reduce((a, b) => a + b),
  );
}
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
