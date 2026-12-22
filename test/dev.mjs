// The testing aids (main.js, DEV: the page opened with `?dev`): every chapter open in the title's list with the starts inside
// them, a scene picked there, SKIP (N) through what plays until he has control, END FIGHT (X), and SKIP from a chapter's cards.
//   npm run build && node test/dev.mjs          (takes a few minutes; writes test/shots/dev-*.png; W=390 H=780 for a phone held upright)
// It plays in real time (the page's own loop), so it also says how long each skip took.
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
      const p = q.url.split('?')[0],
        f = join(dist, p === '/' ? 'index.html' : p),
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
  tag = W < H ? 'devp' : 'dev';
const page = await (await browser.newContext({ viewport: { width: W, height: H }, hasTouch: W < H })).newPage();
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log(e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
const url = `http://localhost:${server.address().port}/`;
let n = 0;
const shot = (name) => page.screenshot({ path: join(shots, `${tag}-${String(n++).padStart(2, '0')}-${name}.png`) });
const need = (what, ok) => {
  if (!ok) {
    errors.push(what);
    console.log('FAILED:', what);
  }
};
const inPlay = () => page.evaluate(() => G.running && G.player.controlEnabled && !G.cinematic && !G.talking);
const skip = async (what) => {
  const t = Date.now();
  await page.evaluate(() => G.skip());
  await page.waitForFunction(() => G.player.controlEnabled && !G.cinematic && !G.talking && !G.auto, null, {
    timeout: 120000,
  });
  console.log(
    `skipped ${what} in ${((Date.now() - t) / 1000).toFixed(1)} s, at beat '${await page.evaluate(() => G.beat)}'`,
  );
  await page.waitForTimeout(900);
};

// without ?dev: no bar, nothing open
await page.goto(url);
await page.waitForTimeout(1200);
need(
  'the bar shows without ?dev',
  await page.evaluate(() => getComputedStyle(document.getElementById('dev')).display === 'none'),
);
// with it: the title's list has every chapter and the starts inside them
await page.goto(url + '?dev');
await page.waitForTimeout(1500);
await page.click('#tchaps');
await page.waitForTimeout(400);
await shot('title-list');
need(
  'chapters are closed',
  await page.evaluate(() => [...document.querySelectorAll('#tchap .chap')].every((b) => !b.disabled)),
);
// the duel, picked from the title: it opens in play, as the squad stops in its line and he goes on alone
await page.locator('#tchap .scene', { hasText: 'The duel' }).click();
await page.waitForFunction(() => G.beat === 'out' && G.player.controlEnabled, null, { timeout: 15000 }).catch(() => {});
await shot('duel-opens');
need(
  'the duel did not open on its scene',
  await page.evaluate(() => G.STAGES[G.stage].name === 'caravan' && G.seenCaravan === 3 && G.beat === 'out'),
);
await shot('duel-play');
// walk him in until the Veiled fights, then end it. (The play is stepped here as well as by the page: drawn in software it crawls.)
const run = (until, go) =>
  page.evaluate(
    async ([until, go]) => {
      for (let i = 0; i < 60 * 120; i++) {
        if ((0, eval)(until)) return true;
        if (go) {
          const V = G.enemies.find((e) => e.kind === 'lone');
          if (V) G.player.walk = { x: V.pos.x, z: V.pos.z, sp: 4.5 };
        }
        G.step(1 / 60, true);
        for (let k = 0; k < 12; k++) await null;
        if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0));
      }
      return false;
    },
    [until, go],
  );
need('he never came', await run("G.beat === 'duel'", true));
await page.evaluate(() => {
  G.player.walk = null;
});
await run('false || G.time > ' + (await page.evaluate(() => G.time + 0.5)));
await page.waitForTimeout(400);
await shot('fight-button');
need('END FIGHT is not offered', await page.evaluate(() => !document.getElementById('dfight').hidden));
await page.evaluate(() => G.endFight());
need('the fight did not end', await run("G.beat === 'back'"));
await page.waitForTimeout(500);
await shot('scene-button');
need('SKIP is not offered in the scene', await page.evaluate(() => !document.getElementById('dskip').hidden));
await skip('the walk back and the taking');
await shot('wall-play');
need('not at the wall', await page.evaluate(() => G.seenCaravan === 4));
// a chapter that opens on cards, picked from the pause menu, and skipped from its card
await page.evaluate(() => {
  G.pause(true);
  [...document.querySelectorAll('#pchap .chap')].find((b) => /black tents/i.test(b.textContent)).click();
});
await page.waitForTimeout(1500);
await page.evaluate(() => G.pause(false));
/* (with no pointer lock to be had here, the page pauses again) */ await page.waitForTimeout(300);
await shot('tents-card');
await skip('the fire at the picket');
await shot('tents-play');
need('the save did not move on', await page.evaluate(() => localStorage.getItem('the-unsung.checkpoint') === 'tents'));
console.log(errors.length ? `${errors.length} problem(s)` : 'ok');
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
