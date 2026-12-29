// How somebody walks, on a sheet: one stride of each in stills, from in front, from three quarters, from the side and from behind,
// at the pace the chapter has him go, then a still of him standing. (Made for the people in long robes, 29 Dec 2026: the notes log's
// fifty-ninth batch.) It also says how long his steps are, how many he takes a second, and how far the foot he stands on slides.
//   npm run build && node test/walk.mjs                      (everybody in a robe, and the carter: test/shots/walk-*.jpg)
//   ONLY=scribe:1.5,elder:0.9:0.96 node test/walk.mjs        (name:pace:size)
//   DIST=<dir> TAG=was node test/walk.mjs                    (another build of the game, under another name)
//   PHASES=16                                               (so many stills of the stride, and not eight)
//   SELF=mid or far                                          (as he is drawn in play, or from a long way off)
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = process.env.DIST || join(root, 'dist'),
  shots = join(root, 'test/shots'),
  { TAG = '', SELF = '', PHASES = '8' } = process.env,
  tag = TAG ? '-' + TAG : '';
const WHO = (
  process.env.ONLY ||
  'scribe:1.5,elder:0.9:0.96,clanwoman:0.9:0.92,clanchild:1:0.66,clerk:1.4:0.96,veiled:1.5,veiled:3,carter:1.5'
).split(',');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.mp3': 'audio/mpeg' };
const server = http
  .createServer(async (q, s) => {
    try {
      const path = q.url.split('?')[0],
        f = join(dist, path === '/' ? 'index.html' : path),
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
const page = await (await browser.newContext({ viewport: { width: 230, height: 400 } })).newPage();
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log(e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/?gfx=ultra`);
await page.waitForFunction(() => window.G && G.level && G.director, null, { timeout: 60000 });
await page.waitForTimeout(400);
await page.evaluate(() => {
  for (const id of ['title', 'hud', 'chron', 'touch']) {
    const e = document.getElementById(id);
    if (e) e.style.display = 'none';
  }
  document.getElementById('fade').style.opacity = 0;
  G.director.abort();
  G.manual = true;
  G.running = true;
  G.resetWorld({ site: 'way', sky: 'morning', player: [0, 130, 0], corin: null });
  G.player.setVisible(false);
  G.player.controlEnabled = false;
  G.freezeAI = true;
  G.scene.fog = null;
});
for (const it of WHO) {
  const [url, said] = await page.evaluate(
    async ([it, self, n]) => {
      const [k, pace, size] = it.split(':'),
        sp = +pace || 1.5,
        s = +size || 1,
        [X, Z] = [0, 118];
      if (window._c) {
        window._c.gone = window._c.dead = true;
        window._c.root.visible = false;
        window._c.shadow && (window._c.shadow.visible = false);
      }
      const look = G.LOOKS[k] || G.TYPES[k]?.look;
      if (!look) throw Error('nobody of that name: ' + k);
      const c = (window._c = new G.Extra(look, X, Z, 0, { scale: s }));
      c.unbound = true;
      c.lids = 0;
      const W = 230,
        H = 400,
        N = n + 1,
        VIEWS = [0, 0.75, Math.PI / 2, Math.PI],
        cv = document.createElement('canvas');
      cv.width = W * N;
      cv.height = H * VIEWS.length;
      const g = cv.getContext('2d'),
        step = () => {
          // (he goes on the spot of ground he is on, so that the light and the ground do not change)
          G.step(1 / 60, true);
          if (c.pos.z > Z + 3) {
            c.pos.z -= 3;
            c.root.position.z -= 3;
          }
        },
        shoot = (col) => {
          for (const [row, a] of VIEWS.entries()) {
            const m = G.camera,
              y = c.pos.y + 0.93 * s,
              far = self === 'far' ? 30 : self === 'mid' ? 9 : 5.4;
            m.position.set(c.pos.x + Math.sin(a) * far, y + 0.25 * (far / 5.4), c.pos.z + Math.cos(a) * far);
            m.fov = ((2 * Math.atan((1.02 * s) / far)) / Math.PI) * 180;
            m.updateProjectionMatrix();
            m.lookAt(c.pos.x, y, c.pos.z);
            G.composer.render();
            g.drawImage(G.renderer.domElement, col * W, row * H, W, H);
          }
        };
      for (let i = 0; i < 30; i++) step();
      shoot(n);
      c.go(X, Z + 40, sp);
      for (let i = 0; i < 90; i++) step();
      // one stride, from the moment his legs pass each other
      const v = c.pos.clone(),
        foot = (n) => c.rig.J[n].getWorldPosition(v).clone(),
        TURN = Math.PI * 2,
        from = Math.ceil(c.phase / TURN) * TURN;
      let col = 0,
        t = 0,
        slid = 0,
        ground = 0;
      while (c.phase < from) step();
      while (c.phase < from + TURN) {
        if (col < n && c.phase >= from + (col * TURN) / n) {
          c.root.updateMatrixWorld(true);
          shoot(col++);
        }
        c.root.updateMatrixWorld(true);
        const L = foot('anL'),
          R = foot('anR'),
          z0 = c.pos.z;
        step();
        t += 1 / 60;
        c.root.updateMatrixWorld(true);
        // (of his two feet, the one that moves less is the one he stands on)
        const back = c.pos.z < z0 - 1 ? 3 : 0;
        ground += c.pos.z + back - z0;
        slid += Math.min(...[L, R].map((at, i) => Math.abs(foot(i ? 'anR' : 'anL').z + back - at.z)));
      }
      return [
        cv.toDataURL('image/jpeg', 0.92),
        `a step ${((ground / 2) * 100).toFixed(0)} cm, ${(2 / t).toFixed(1)} a second; the foot he stands on slides ${((slid / ground) * 100).toFixed(0)}% of the way`,
      ];
    },
    [it, SELF, +PHASES],
  );
  const name = it.replaceAll(':', '-');
  await writeFile(join(shots, `walk-${name}${SELF && '-' + SELF}${tag}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  console.log(it.padEnd(20), said);
}
await browser.close();
server.close();
console.log(errors.length ? 'errors: ' + errors.join('; ') : 'no page errors');
process.exit(errors.length ? 1 : 0);
