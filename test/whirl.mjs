// The tallyman's cord, moment by moment (actors/snare.js): he swings it over his head, lets it go, it flies, it takes the corporal and he is
// drawn in. On sheets: himself from three sides, close (`swing`), and the two of them from beside and from the play camera (`throw`).
//   npm run build && node test/whirl.mjs        (writes test/shots/whirl-swing.jpg, whirl-throw.jpg)
//   DIST=<dir> TAG=was                          (another build of the game, under another name)
//   STEP=0.05                                   (seconds of the game between two stills)
//   AT=0.9                                      (`swing` from that far into it: the moment he lets go)
//   MISS=1                                      (the corporal is not there any more when it comes down)
//   ONLY=swing or throw    HZ=30                (frames a second the game goes at)
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = process.env.DIST || join(root, 'dist'),
  shots = process.env.OUT || join(root, 'test/shots'),
  { TAG = '', ONLY = '', STEP = '0.1', HZ = '60', AT = '0', MISS = '' } = process.env,
  tag = TAG ? '-' + TAG : '';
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
const page = await (await browser.newContext({ viewport: { width: 400, height: 400 } })).newPage();
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log(e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/?gfx=high`);
await page.waitForFunction(() => window.G && G.level && G.director, null, { timeout: 25000 });
await page.waitForTimeout(400);
for (const what of ['swing', 'throw']) {
  if (ONLY && ONLY !== what) continue;
  const [url, said] = await page.evaluate(
    async ([what, every, hz, at, miss]) => {
      for (const id of ['title', 'hud', 'chron', 'touch']) {
        const e = document.getElementById(id);
        if (e) e.style.display = 'none';
      }
      document.getElementById('fade').style.opacity = 0;
      G.director.abort();
      G.manual = true;
      G.running = true;
      const X = -326.5,
        Z = -104;
      G.resetWorld({ site: 'wash', sky: 'morning', look: 'corporal', player: [X, Z, 0], corin: null });
      const P = G.player;
      P.setVisible(true);
      P.controlEnabled = true;
      G.scene.fog = null;
      const c = G.spawn('tallyman', X, Z + 6.8),
        swing = what === 'swing',
        W = 400,
        H = 400,
        VIEWS = swing ? [0.5, 1.57, 3.6] : ['side', 'play'],
        N = swing ? 12 : 14,
        cv = document.createElement('canvas'),
        said = [];
      cv.width = W * N;
      cv.height = H * VIEWS.length;
      const g = cv.getContext('2d'),
        step = () => {
          P.hp = 100;
          if (miss) P.inv = 1;
          G.step(1 / hz, true);
        },
        shoot = (col) => {
          G.scene.updateMatrixWorld(true);
          for (const [row, a] of VIEWS.entries()) {
            const m = G.camera,
              y = c.pos.y;
            if (a === 'side') {
              m.position.set(X + 9.5, y + 2, (c.pos.z + P.pos.z) / 2);
              m.fov = 47;
              m.lookAt(X, y + 1.3, (c.pos.z + P.pos.z) / 2);
            } else if (a === 'play') {
              m.position.set(P.pos.x - 0.9, y + 2.1, P.pos.z - 3.6);
              m.fov = 50;
              m.lookAt(c.pos.x, y + 1.3, c.pos.z);
            } else {
              m.position.set(c.pos.x + Math.sin(c.face + a) * 6, y + 1.7, c.pos.z + Math.cos(c.face + a) * 6);
              m.fov = 31;
              m.lookAt(c.pos.x, y + 1.45, c.pos.z);
            }
            m.updateProjectionMatrix();
            G.composer.render();
            g.drawImage(G.renderer.domElement, col * W, row * H, W, H);
          }
          g.fillStyle = '#ff0';
          g.font = '20px monospace';
          g.fillText(`${c.state} ${c.st.toFixed(2)}`, col * W + 6, 22);
        };
      for (let i = 0; i < hz; i++) step();
      c.pos.set(X, 0, Z + 6.8);
      P.place(X, Z, 0);
      c.face = Math.PI;
      c.startMove(c.type.moves.find((m) => m.snare));
      while (c.st < at) step();
      for (let col = 0, t = 0, next = 0; col < N; t += 1 / hz) {
        if (t >= next - 1e-6) {
          shoot(col++);
          next += every * (swing ? 1 : 1);
          said.push(c.state);
          if (!swing && c.state === 'wind') {
            while (c.state === 'wind' && c.st < 0.9) step();
            next = t;
          }
        }
        step();
      }
      return [cv.toDataURL('image/jpeg', 0.85), said.join(' ') + (P.snared ? ' held' : '')];
    },
    [what, +STEP, +HZ, +AT, !!MISS],
  );
  await writeFile(join(shots, `whirl-${what}${tag}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  console.log(what, said);
}
console.log(errors.length ? 'FAILED: ' + errors.join('; ') : 'ok');
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
