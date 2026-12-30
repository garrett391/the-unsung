// The four times he has the shard in his hand, at real timing, by each scene's own camera: from just before it comes out until a little after
// it is put away.
//   npm run build && node test/holds.mjs        (test/shots/holds-<which>-*.png; W=390 H=780 for a phone, holdsp-*)
// `ONLY`: find (the waystation: taken out of the dirt), muster, beacon, caravan (each by itself is quicker). `EVERY`: seconds between two stills
// (0.5). `SIDES=1`: each time also from beside him, close. `TAG=was` and `DIST` for another build of the game. The fights are ended for him.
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
      const u = q.url.split('?')[0],
        f = join(dist, u === '/' ? 'index.html' : u),
        b = await readFile(f);
      s.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
      s.end(b);
    } catch {
      s.writeHead(404);
      s.end();
    }
  })
  .listen(0);
await mkdir(shots, { recursive: true });
const W = +process.env.W || 960,
  H = +process.env.H || 560,
  ONLY = (process.env.ONLY || 'find,muster,beacon,caravan').split(','),
  EVERY = +process.env.EVERY || 0.5,
  tag = (W < H ? 'holdsp-' : 'holds-') + (process.env.TAG ? process.env.TAG + '-' : '');
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await (
  await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: +process.env.DSF || 1,
    hasTouch: W < H,
  })
).newPage();
let bad = 0;
page.on('pageerror', (e) => {
  bad++;
  console.log('PAGE ERROR', e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/?gfx=high`);
await page.waitForTimeout(800);
// steps on for up to `sec` seconds of play, or until `js` holds; whoever he has to fight is struck down on the way, and he walks to the one in
// white when there is one
const steps = (sec, js) =>
  page.evaluate(
    async ({ sec, js }) => {
      const f = js ? new Function('P', 'X', 'return ' + js) : null;
      for (let i = 0; i < Math.round(sec * 60); i++) {
        const P = G.player;
        if (f && f(P, G.extras)) return true;
        if (G.talking && G.ui.lineDone) G.confirm = true;
        const one = G.enemies.find((e) => e.kind === 'lone');
        if (P.controlEnabled && !G.cinematic && !G.freezeAI) {
          P.inv = 1;
          for (const e of [...G.enemies])
            if (!e.dead && !e.hold && e !== one && i % 30 === 0)
              e.takeHit({ dmg: 999, heavy: true, poise: 9, stop: 0 }, P, 999);
        }
        if (one && P.controlEnabled) P.walk = P.dist(one) > 4.5 ? { x: one.pos.x, z: one.pos.z, sp: 4 } : null;
        G.step(1 / 60, true);
        for (let k = 0; k < 24; k++) await null;
      }
      return !f;
    },
    { sec, js },
  );
const save = (name) => page.screenshot({ path: join(shots, `${tag}${name}.png`) });
const shot = async (name) => {
  await page.evaluate(() => G.step(1 / 600));
  await save(name);
};
// from beside him: the camera `at` and what it looks at `to`, both [left, up, ahead] of him
const beside = async (name, at, to) => {
  await page.evaluate(
    ({ at, to }) => {
      const c = G.player,
        s = Math.sin(c.face),
        q = Math.cos(c.face),
        w = ([l, y, a]) => [c.pos.x + q * l + s * a, c.pos.y + y, c.pos.z - s * l + q * a],
        f = G.camera.fov;
      G.step(1 / 600, true);
      G.camera.position.set(...w(at));
      G.camera.lookAt(...w(to));
      G.camera.fov = 34;
      G.camera.updateProjectionMatrix();
      G.camera.updateMatrixWorld();
      G.renderer.render(G.scene, G.camera);
      G.camera.fov = f;
      G.camera.updateProjectionMatrix();
    },
    { at, to },
  );
  await save(name);
};
const start = (stage, o = {}) =>
  page.evaluate(
    ({ stage, o }) => {
      G.manual = true;
      G.auto = false;
      document.getElementById('title').style.display = 'none';
      document.getElementById('hud').style.visibility = 'visible';
      G.running = true;
      G.player.setVisible(true);
      Object.assign(G, o);
      G.runFrom(G.STAGES.findIndex((s) => s.name === stage));
    },
    { stage, o },
  );
const must = async (what, p) => {
  if (!(await p)) {
    bad++;
    console.log('NEVER CAME: ' + what);
  }
};
// stills until it has been put away `after` seconds
const watch = async (name, after) => {
  let gone = 0;
  for (let i = 0; i < 60 && gone < after; i++) {
    const n = `${name}-${String(i).padStart(2, '0')}`;
    await shot(n);
    if (process.env.SIDES) {
      await beside(n + '-front', [-0.35, 1.62, 1.5], [0.06, 1.42, 0]);
      await beside(n + '-side', [-1.5, 1.6, 0.7], [0, 1.42, 0.12]);
    }
    await steps(EVERY);
    if (!(await page.evaluate(() => !!G.beadOut))) gone += EVERY;
  }
};
for (const which of ONLY) {
  if (which === 'find') {
    await start('waystation', { seenWay: true, taughtWay: true });
    await must('the shard in the dirt', steps(400, 'G.beadOut'));
    await must(
      'him on his knee',
      steps(60, `P.state === 'loco'`).then(() => steps(60, `P.state === 'cine'`)),
    );
  } else if (which === 'muster') {
    await start('muster');
    await must('it out at the muster', steps(20, 'G.beadOut'));
    await steps(0.4);
  } else if (which === 'beacon') {
    await start('beacon');
    await must('it out at the beacon', steps(400, 'G.beadOut'));
  } else {
    await start('caravan', { seenCaravan: 2 });
    await must('him stopped before the one in white', steps(200, `G.beat === 'hold'`));
    await must('his hand to his belt', steps(20, `P.state === 'cine'`));
  }
  await watch(which, which === 'muster' ? 2.6 : 1.6);
}
await browser.close();
server.close();
console.log(bad ? `${bad} WRONG` : 'all came');
process.exit(bad ? 1 : 0);
