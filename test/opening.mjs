// The forecourt's opening fight (after the two cards), at real timing: a shot every 0.35 s of game time until he is the player's,
// as opening-<n>.png. Fails if control never comes, if any of the sentries is left standing, or if anybody in the fight stands
// waiting for longer than a second (owner, 24 Dec 2026: "weird with them all standing and waiting for their turn to get slashed").
// Then the whole of it again with no pictures, TRIES times (12), at other frame rates and at uneven ones, as a phone has it: fails if
// in any of them one of the others stands for longer than 0.6 s, or the captain for longer than 0.95 between his first kill and his last.
// (Owner, 29 Dec 2026: "Sometimes the two glass guard who run around the corner come early and they just stand there." It was one run in
// six, and never at an even sixty frames a second, which was all that was tried here.) TRIES=0 leaves that out; ONLY=tries, the pictures.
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
const only = process.env.ONLY === 'tries';
let n = 0,
  ok = only;
for (; n < 80 && !only; n++) {
  if (await play(0.35, 'G.player.controlEnabled')) {
    ok = true;
    break;
  }
  await page.evaluate(() => G.step(1 / 60));
  await page.screenshot({ path: join(shots, `opening-${tag}${String(n).padStart(2, '0')}.png`) });
}
if (!only) {
  await play(1.2);
  await page.waitForTimeout(1300);
  await page.evaluate(() => G.step(1 / 60));
  await page.screenshot({ path: join(shots, `opening-${tag}control.png`) });
}
const tries = [],
  RATES = ['jitter', 'stops', 60, 30, 20, 45];
for (let i = 0; i < +(process.env.TRIES ?? 12); i++) {
  const rate = RATES[i % RATES.length],
    got = await page.evaluate(
      async ([rate, seed]) => {
        let s = seed * 7919 + 13;
        const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff,
          frame = () => {
            if (rate === 'jitter') return 0.012 + rnd() * 0.02;
            if (rate === 'stops') return rnd() < 0.04 ? 0.05 : 1 / 60;
            return (1 / rate) * (0.97 + rnd() * 0.06);
          };
        G.seenFore = G.taughtStrike = false;
        G.runFrom(G.STAGES.findIndex((x) => x.name === 'forecourt'));
        const P = G.player,
          stood = new Map(),
          worst = { others: 0, him: 0, control: false };
        for (let t = 0; t < 30;) {
          const dt = frame();
          t += dt;
          G.step(dt, true);
          for (let k = 0; k < 24; k++) await null;
          if (P.controlEnabled) {
            worst.control = true;
            break;
          }
          const foes = G.enemies.filter((e) => !e.spare),
            down = foes.filter((e) => e.dead).length;
          for (const c of [...foes, ...G.extras, P]) {
            const busy =
              c.dead ||
              !c.root.visible ||
              (c.clip && !c.hold && c.ct < c.clip.dur) ||
              Math.hypot(c.vel.x, c.vel.z) > 0.3 ||
              (c === P && (!down || down === foes.length));
            const was = busy ? 0 : (stood.get(c) || 0) + dt;
            stood.set(c, was);
            const who = c === P ? 'him' : 'others';
            worst[who] = Math.max(worst[who], was);
          }
        }
        return worst;
      },
      [rate, i + 1],
    );
  tries.push(got.control && got.others <= 0.6 && got.him <= 0.95);
  console.log(
    `  ${tries[i] ? 'ok' : 'FAILED'} ${rate}: others stood ${got.others.toFixed(2)} s, he ${got.him.toFixed(2)} s`,
  );
}
const left = only ? 0 : await page.evaluate(() => G.enemies.filter((e) => !e.dead && !e.spare).length),
  waited = await page.evaluate(() => +(window.waited || 0).toFixed(2)),
  good = ok && !left && waited <= 1 && !errors.length && tries.every(Boolean);
console.log(good ? 'ok' : 'FAILED', {
  frames: n,
  control: ok,
  standing: left,
  waited,
  errors: errors.length,
  tries: tries.length,
});
await browser.close();
server.close();
process.exit(good ? 0 : 1);
