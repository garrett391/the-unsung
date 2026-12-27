// The forecourt's opening fight (after the two cards), at real timing: a shot every 0.35 s of game time until he is the player's,
// as opening-<n>.png. Fails if control never comes, if any of the sentries is left standing, or if anybody in the fight stands
// waiting for longer than a second (owner, 24 Dec 2026: "weird with them all standing and waiting for their turn to get slashed").
//   npm run build && node test/opening.mjs        (W=390 H=780 for a phone held upright; TOUCH=1 shows the buttons, to check they are put away)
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
      const f = join(dist, q.url === '/' ? 'index.html' : q.url.split('?')[0]);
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
const W = +process.env.W || 960,
  H = +process.env.H || 560,
  tag = W < H ? 'phone-' : '';
const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log(e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForTimeout(800);
const play = (sec, until) =>
  page.evaluate(
    async ([sec, until]) => {
      for (let i = 0; i < sec * 60; i++) {
        G.step(1 / 60, true);
        for (let k = 0; k < 24; k++) await null;
        if (!G.player.controlEnabled)
          for (const c of [...G.enemies, ...G.extras]) {
            // nobody waits: how long each has stood with no blow, no step and nothing done to him
            const busy =
              c.dead ||
              c.spare ||
              !c.root.visible ||
              (c.clip && !c.hold && c.ct < c.clip.dur) ||
              Math.hypot(c.vel.x, c.vel.z) > 0.3;
            c.stood = busy ? 0 : (c.stood || 0) + 1 / 60;
            if (c.stood > (window.waited || 0)) window.waited = c.stood;
          }
        if (until && eval(until)) return true;
      }
      return false;
    },
    [sec, until],
  );
await page.evaluate((touch) => {
  for (const id of ['title', 'chron']) document.getElementById(id).style.display = 'none';
  document.getElementById('hud').style.visibility = 'visible';
  if (touch) document.getElementById('touch').style.display = 'block';
  G.manual = true;
  G.auto = false;
  G.seenHalls = true;
  G.running = true;
  G.player.setVisible(true);
  G.runFrom(G.STAGES.findIndex((s) => s.name === 'forecourt'));
}, !!process.env.TOUCH);
let n = 0,
  ok = false;
for (; n < 80; n++) {
  if (await play(0.35, 'G.player.controlEnabled')) {
    ok = true;
    break;
  }
  await page.evaluate(() => G.step(1 / 60));
  await page.screenshot({ path: join(shots, `opening-${tag}${String(n).padStart(2, '0')}.png`) });
}
await play(1.2);
await page.waitForTimeout(1300);
await page.evaluate(() => G.step(1 / 60));
await page.screenshot({ path: join(shots, `opening-${tag}control.png`) });
const left = await page.evaluate(() => G.enemies.filter((e) => !e.dead && !e.spare).length),
  waited = await page.evaluate(() => +(window.waited || 0).toFixed(2)),
  good = ok && !left && waited <= 1 && !errors.length;
console.log(good ? 'ok' : 'FAILED', { frames: n, control: ok, standing: left, waited, errors: errors.length });
await browser.close();
server.close();
process.exit(good ? 0 : 1);
