// The kick that puts the Usurper through the Door (the end of the `door` stage), from several places on the ward: the stage
// is run quickly to round two, the Usurper and the captain are set where a fight might end, and he is brought to 1 hp there.
// Shoots each beat as kick-<case>-<beat>.png and fails if the kick never lands, he never goes into the Door, or his sword
// doesn't break in it.
//   npm run build && node test/kick.mjs        (W=390 H=780 for a phone held upright; ONLY=corner for one case)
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

// Step the game (no drawing) for `sec`, or until `until` holds; the stage script's awaits run between frames.
const play = (sec, until) =>
  page.evaluate(
    async ([sec, until]) => {
      for (let i = 0; i < sec * 60; i++) {
        G.step(1 / 60, true);
        for (let k = 0; k < 24; k++) await null;
        if (until && eval(until)) return true;
      }
      return false;
    },
    [sec, until],
  );
const shot = async (n) => {
  await page.evaluate(() => G.step(1 / 60));
  await page.screenshot({ path: join(shots, `kick-${tag}${n}.png`) });
};

// [name, the Usurper's x, z, the captain's x, z] (vault coordinates: the ward is z < -20.8, the Door at z -27.7, the hall x ±2.3)
const CASES = [
  ['middle', 0, -23.5, 0.4, -21.4],
  ['corner', -2.3, -26.5, -1.4, -24.9],
  ['shallow', 1.8, -21.2, 1.0, -19.4],
  ['beyond', 0.5, -22.2, 0.1, -24.6],
].filter((c) => !process.env.ONLY || process.env.ONLY.split(',').includes(c[0]));
let bad = 0;
for (const [name, ux, uz, px, pz] of CASES) {
  // to round two, quickly: dialogue and waits skip under G.auto, and he is cut down at once in round one
  await page.evaluate(() => {
    for (const id of ['title', 'chron']) document.getElementById(id).style.display = 'none';
    document.getElementById('hud').style.visibility = 'visible';
    G.manual = true;
    G.auto = true;
    G.running = true;
    G.player.setVisible(true);
    G.runFrom(G.STAGES.findIndex((s) => s.name === 'door'));
  });
  await play(30, 'G.player.controlEnabled&&G.boss');
  await page.evaluate(() => {
    G.boss.hp = 1;
  });
  await play(60, 'G.player.controlEnabled&&G.boss&&G.boss.phase2');
  await page.evaluate(
    ([ux, uz, px, pz]) => {
      G.auto = false;
      const U = G.boss,
        P = G.player;
      U.pos.set(ux, 0, uz);
      U.vel.set(0, 0, 0);
      P.place(px, pz, Math.atan2(ux - px, uz - pz));
      U.face = Math.atan2(px - ux, pz - uz);
      U.hp = 1;
    },
    [ux, uz, px, pz],
  );
  const began = await play(2, 'G.cinematic');
  await play(0.5);
  await shot(`${name}-1-reels`);
  await play(0.45);
  await shot(`${name}-2-last-swing`);
  const landed = await play(3, 'G.hitstop>0');
  if (process.env.DEBUG)
    console.log(
      await page.evaluate(() => {
        const U = G.enemies[0],
          P = G.player;
        return {
          last: [G.extras[0].pos.x.toFixed(2), G.extras[0].pos.z.toFixed(2)],
          uFace: U.face.toFixed(2),
          toCaptain: U.angleTo(P).toFixed(2),
          pFace: P.face.toFixed(2),
          u: [U.pos.x.toFixed(2), U.pos.z.toFixed(2)],
          p: [P.pos.x.toFixed(2), P.pos.z.toFixed(2)],
          state: U.state,
        };
      }),
    );
  await shot(`${name}-3-the-kick`);
  await play(0.25);
  await shot(`${name}-4-the-kick`);
  await play(0.4);
  await shot(`${name}-5-flung`);
  await play(0.9);
  await shot(`${name}-6-flung`);
  const taken = await play(6, 'G.level.flare>0.95');
  await shot(`${name}-7-into-the-light`);
  await play(0.6);
  await shot(`${name}-7b-the-blade`);
  const shut = await play(4, 'G.level.doorU<0.1');
  await shot(`${name}-7c-shut-on-it`);
  await play(0.35);
  await shot(`${name}-7d-pieces`);
  const pieces = await page.evaluate(() =>
    G.scene.children.some((c) => c.type === 'Group' && c.children.some((m) => m.userData && m.userData.v)),
  ); // the sword broke into pieces
  await play(2.4);
  await shot(`${name}-8-shut`);
  const talk = await play(8, "document.getElementById('dlg').style.display==='block'");
  await play(0.5);
  await shot(`${name}-9-talk`);
  const at = await page.evaluate(() => [G.player.pos.x.toFixed(2), G.player.pos.z.toFixed(2)]);
  const ok = began && landed && taken && shut && pieces && talk;
  if (!ok) bad++;
  console.log(
    name.padEnd(9),
    ok ? 'ok' : 'FAILED',
    JSON.stringify({ began, landed, taken, shut, pieces, talk, captainEndsAt: at }),
  );
}
if (errors.length) bad++;
await browser.close();
server.close();
process.exit(bad ? 1 : 0);
