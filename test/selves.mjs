// The selves of a figure, side by side. Everybody in the game is drawn from fewer and fewer points as he gets farther off (actors/join.js):
// one self of him close to, one in play (from about three metres), one from far off (about seven). A shape that is right in a close shot can
// be wrong in the other two, and those are what is mostly seen: a row of points that carries it is left out (a grip loses its ends, a jaw
// its under side), or of two layers a few millimetres apart the lower comes out through the upper.
//   npm run build && ONLY=hale,drover,'a raider' node test/selves.mjs
// Without ONLY, everybody (some minutes). For each: test/shots/selves-<who>.png, a row for each self, from six sides; and here how unlike
// each other they are (the mean difference of the figure's own dots, 0 to 255: near by close, far by near). About 2.3 and 5 is usual for a man
// in plate, 1.5 and 3 for one in cloth: more, or more than it was, is a place to look.
// LAYERS=1 also says where something that should lie under another thing (`over`, gfx/figure.js) stands out past it, in his close self and in
// the one in play: what, over what, how many places, how far, and where (`y` its height in metres, `a` the angle round him, 0 before, his left
// a quarter turn on). Many of them are only edges, where the one ends and the other goes on: look at the place before mending it.
// DIST=<dir> for another build.
import { chromium } from 'playwright-core';
import http from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = process.env.DIST || join(root, 'dist'),
  shots = join(root, 'test', 'shots');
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
// what each number in `over` stands for, as the source has it
const figure = await readFile(join(root, 'src', 'gfx', 'figure.js'), 'utf8'),
  NAMES = Object.fromEntries(
    [...figure.match(/export const ON = \{([\s\S]*?)\n\};/)[1].matchAll(/^ {2}(\w+): (\d+)/gm)].map(([, k, n]) => [
      n,
      k,
    ]),
  );
await mkdir(shots, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await (await browser.newContext({ viewport: { width: 240, height: 400 } })).newPage(),
  errors = [];
page.on('pageerror', (e) => errors.push(e.stack || e.message));
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/?gfx=high`);
await page.waitForFunction(() => window.G && G.ui && G.LOOKS);
await page.waitForTimeout(500);
const names = await page.evaluate((only) => {
  G.manual = true;
  G.director.abort();
  G.running = true;
  G.resetWorld({ site: 'way', sky: 'morning', player: [0, 130, 0], corin: null });
  G.freezeAI = true;
  G.player.setVisible(false);
  // everybody there is, by name (as test/broken.mjs has them)
  const who = (window.WHO = {}),
    line = { ...G.LOOKS.soldier, eye: undefined };
  for (const [k, look] of Object.entries(G.LOOKS)) who[k] = { look };
  for (const [k, f] of Object.entries(G.SQUAD)) who[k] = { look: { ...line, ...f } };
  for (const k of Object.keys(G.TYPES || {})) who['a ' + k] = { kind: k };
  who['a veiled of 4'] = { kind: 'veiled', o: { lives: 4 } }; // (all the glass there is on his arm)
  for (const c of G.scene.children) if (!c.isLight && c.visible) c.visible = false; // (nothing in the picture but the one figure)
  const unknown = (only || []).filter((n) => !who[n]);
  if (unknown.length) throw new Error(`nobody is called ${unknown}: there are ${Object.keys(who).join(', ')}`);
  return only || Object.keys(who);
}, process.env.ONLY?.split(','));
for (const name of names) {
  const { url, unlike, layers } = await page.evaluate(
    ([name, layersToo, NAMES]) => {
      const w = window.WHO[name],
        c = w.kind ? G.spawn(w.kind, 0.5, 122, w.o) : new G.Extra(w.look, 0.5, 122, 0);
      if (c.state === 'spawn') c.set('circle');
      c.yoff = 0;
      for (let i = 0; i < 3; i++) c.animate(1 / 60, 10);
      G.composer.render(); // (his shader is made)
      const parts = [];
      c.root.traverse((o) => o.isMesh && o.geometry.userData.range && parts.push(o));
      const SELVES = ['close', 'near', 'far'],
        SIDES = [0.35, 1.4, 2.45, 3.5, 4.55, 5.6],
        canvas = G.renderer.domElement,
        [W, H] = [240, 400],
        sheet = Object.assign(document.createElement('canvas'), { width: W * SIDES.length, height: H * SELVES.length }),
        g = sheet.getContext('2d', { willReadFrequently: true }),
        s = c.scale || 1,
        cam = G.camera,
        dots = {};
      g.font = '13px sans-serif';
      for (const [row, self] of SELVES.entries()) {
        for (const m of parts) {
          m.onBeforeRender = () => m.geometry.setDrawRange(...m.geometry.userData.range[self]); // (that self, however near the lens is)
          const far = G.renderer.properties.get(m.material).uniforms?.uFar;
          if (far) far.value = self === 'far' ? 0 : 1e9; // (from far off what lies over a thing is drawn over it: gfx/figure.js)
        }
        SIDES.forEach((a, i) => {
          cam.position.set(0.5 + Math.sin(a) * 4.6 * s, c.pos.y + 1.25 * s, 122 + Math.cos(a) * 4.6 * s);
          cam.fov = 26;
          cam.aspect = W / H;
          cam.updateProjectionMatrix();
          cam.lookAt(0.5, c.pos.y + 0.92 * s, 122);
          G.composer.render();
          g.drawImage(canvas, i * W, row * H, W, H);
        });
        dots[self] = g.getImageData(0, row * H, sheet.width, H).data;
        g.fillText(`${name}: ${self}`, 6, row * H + 16);
      }
      // (of the dots that are not the empty air behind him, which is the same in both)
      const apart = (p, q) => {
        let sum = 0,
          n = 0;
        for (let i = 0; i < p.length; i += 4) {
          const d = (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2])) / 3,
            air = [0, 1, 2].every((k) => Math.abs(p[i + k] - p[k]) < 12 && Math.abs(q[i + k] - p[k]) < 12);
          if (air) continue;
          sum += d;
          n++;
        }
        return sum / (n || 1);
      };
      // what stands out past what should be over it: he is cut across every nine millimetres, and in each slice a line is drawn from the
      // middle of him to every side
      const called = (x) => {
        const mm = x * 2, // (two millimetres to one of them)
          at = Object.keys(NAMES).findLast((n) => +n <= mm);
        return !mm ? 'skin' : +at === mm ? NAMES[at] : `${NAMES[at]} + ${mm - at}`;
      };
      const stands = (self) => {
        const m = parts.find((o) => o.isSkinnedMesh) || parts[0],
          P = m.geometry.attributes.position.array,
          on = m.geometry.attributes.aMap.array,
          ix = m.geometry.index.array,
          [first, count] = m.geometry.userData.range[self],
          ROUND = 160,
          rows = [],
          found = new Map();
        for (let y = 0.02; y < 1.82; y += 0.009) {
          const cuts = [];
          for (let i = first; i < first + count; i += 3) {
            const t = [0, 1, 2].map((k) => ix[i + k] * 3),
              q = [];
            for (let e = 0; e < 3; e++) {
              const [a, b] = [t[e], t[(e + 1) % 3]];
              if (P[a + 1] < y === P[b + 1] < y) continue;
              const k = (y - P[a + 1]) / (P[b + 1] - P[a + 1]);
              q.push([P[a] + (P[b] - P[a]) * k, P[a + 2] + (P[b + 2] - P[a + 2]) * k]);
            }
            if (q.length < 2) continue;
            const [u, v] = [1, 2].map((k) => [0, 1, 2].map((n) => P[t[k] + n] - P[t[0] + n]));
            cuts.push([...q, u[1] * v[2] - u[2] * v[1], u[0] * v[1] - u[1] * v[0], on[ix[i] * 4 + 1]]);
          }
          const row = [];
          for (let k = 0; k < ROUND; k++) {
            const a = (k / ROUND) * Math.PI * 2,
              [dx, dz] = [Math.sin(a), Math.cos(a)],
              hits = [];
            for (const [p, q, nx, nz, over] of cuts) {
              const [ex, ez] = [q[0] - p[0], q[1] - p[1]],
                den = dx * ez - dz * ex;
              if (Math.abs(den) < 1e-12 || nx * dx + nz * dz <= 0) continue;
              const far = (p[0] * ez - p[1] * ex) / den,
                along = (p[0] * dz - p[1] * dx) / den;
              if (along >= 0 && along <= 1 && far >= 0) hits.push([far, over]);
            }
            hits.sort((p, q) => q[0] - p[0]);
            const [top, next] = hits;
            row.push(
              top ? [top[1], next && top[0] - next[0] < 0.02 ? next[1] : -1, next ? top[0] - next[0] : 0] : [-1, -1, 0],
            );
          }
          rows.push([y, row]);
        }
        // (only what is an island in the other: that is there on both sides of the place, or above and below it)
        const at = (j, k) => rows[j]?.[1][(k + ROUND) % ROUND][0],
          both = (is) => [1, -1].every((d) => [1, 2, 3, 4, 5].some((n) => is(n * d)));
        rows.forEach(([y, row], j) =>
          row.forEach(([a, b, gap], k) => {
            if (b <= a || (!both((n) => at(j, k + n) === b) && !both((n) => at(j + n, k) === b))) return;
            const what = `${called(a)} over ${called(b)}`,
              turn = (k / ROUND) * Math.PI * 2;
            if (!found.has(what)) found.set(what, []);
            found.get(what).push([gap * 1000, y, turn > Math.PI ? turn - Math.PI * 2 : turn]);
          }),
        );
        return [...found]
          .filter(([, l]) => l.length > 2)
          .sort((p, q) => q[1].length - p[1].length)
          .map(([what, l]) => {
            const worst = l.sort((p, q) => q[0] - p[0]).slice(0, 4);
            return `  ${self}: ${what}, ${l.length} places: ${worst.map(([d, y, a]) => `${d.toFixed(1)} mm at y ${y.toFixed(2)}, a ${a.toFixed(2)}`).join('; ')}`;
          });
      };
      const out = {
        url: sheet.toDataURL('image/png'),
        unlike: [apart(dots.close, dots.near), apart(dots.near, dots.far)],
        layers: layersToo ? ['close', 'near'].flatMap(stands) : [],
      };
      c.dispose();
      G.enemies.length = G.extras.length = 0;
      return out;
    },
    [name, !!process.env.LAYERS, NAMES],
  );
  await writeFile(join(shots, `selves-${name.replace(/\W+/g, '-')}.png`), Buffer.from(url.split(',')[1], 'base64'));
  console.log(`${name.padEnd(16)} near by close ${unlike[0].toFixed(2)}   far by near ${unlike[1].toFixed(2)}`);
  for (const l of layers) console.log(l);
}
for (const e of errors) console.log('PAGE ERROR', e.slice(0, 600));
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
