// Two beats the playtest never reaches (its bot has god mode and plays with tips off):
//  1. the waystation's lesson with tips on: rolls under the first swing, then times how soon the heavy blow's tip follows;
//  2. the muster: loses each round once on purpose, and shoots him beaten on one knee.
//   npm run build && node test/beaten.mjs        (test/shots/beat-*.png; W=390 H=780 for a phone; ONLY=muster or ONLY=lesson)
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = join(root, 'dist'),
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
  tag = W < H ? 'beatp-' : 'beat-';
for (const f of await readdir(shots)) if (f.startsWith(tag)) await unlink(join(shots, f));
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await (await browser.newContext({ viewport: { width: W, height: H }, hasTouch: W < H })).newPage();
page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack || e.message));
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/?gfx=high`);
await page.waitForTimeout(800);
let n = 0;
const shot = (name) => page.screenshot({ path: join(shots, `${tag}${String(n++).padStart(2, '0')}-${name}.png`) });
const steps = (sec, js) =>
  page.evaluate(
    async ({ sec, js }) => {
      const f = js ? new Function(js) : null;
      for (let i = 0; i < sec * 60; i++) {
        if (f && f()) return true;
        if (G.talking && G.ui.lineDone) G.confirm = true;
        G.step(1 / 60, true);
        for (let k = 0; k < 24; k++) await null;
      }
      return false;
    },
    { sec, js },
  );
const draw = () => page.evaluate(() => G.step(1 / 60));
const start = (from, o) =>
  page.evaluate(
    ({ from, o }) => {
      G.manual = true;
      G.auto = false;
      document.getElementById('title').style.display = 'none';
      document.getElementById('hud').style.visibility = 'visible';
      G.running = true;
      G.player.setVisible(true);
      Object.assign(G, o);
      G.runFrom(G.STAGES.findIndex((s) => s.name === from));
    },
    { from, o },
  );
let fail = false;
if (process.env.ONLY !== 'muster') {
  await start('waystation', { seenWay: true, taughtWay: false });
  await steps(60, 'return G.player.controlEnabled && G.enemies.some(e => e.spare)');
  // stand off him and wait for his swing; roll on the wind-up
  const rolled = await steps(
    30,
    `const P = G.player, f = G.enemies.find(e => e.spare && !e.dead); if (!f) return false; G.keys.KeyW = P.dist(f) > 2.2;
    if (f.state === 'wind' && P.state === 'loco' && G.focus) { G.keys.KeyW = true; G.press('d'); } if (P.state === 'roll') { window.rollT = G.time; return true; } return false;`,
  );
  await steps(0.3);
  await page.evaluate(() => {
    G.keys.KeyW = false;
  });
  await draw();
  await shot('rolled');
  const tip = await steps(12, `return (G.ui._hint || '').includes('HEAVY BLOW') && G.focus;`);
  const gap = await page.evaluate(() => G.time - window.rollT);
  console.log('rolled', rolled, '| heavy tip came', tip, 'after', gap.toFixed(2), 's of game time');
  await draw();
  await shot('heavy-tip');
  if (!tip || gap > 4) {
    console.log('FAIL: the heavy tip did not follow the roll');
    fail = true;
  }
  await steps(
    3,
    'const P = G.player, f = G.enemies.find(e => e.spare !== undefined && !e.dead && !e.hold); if (!f) return true; P.lock = f; G.keys.KeyW = P.dist(f) > 1.8; return P.dist(f) <= 1.8;',
  );
  await page.evaluate(() => {
    G.keys.KeyW = false;
    G.keys.KeyK = true;
    G.press('h');
  });
  await steps(0.9);
  await page.evaluate(() => {
    G.keys.KeyK = false;
  });
  await steps(0.6);
  await draw();
  await shot('heavy');
  const done = await steps(15, 'return G.taughtWay');
  console.log(
    'lesson finished',
    done,
    await page.evaluate(() => JSON.stringify(G.enemies.map((e) => [e.kind, e.state, e.dead, e.hold, e.gone]))),
  );
  if (!done) fail = true;
}
if (process.env.ONLY !== 'lesson') {
  await start('muster', { seenWay: true, taughtWay: true });
  for (const [round, until] of [
    ['one', "G.boss && G.boss.kind === 'trooper'"],
    ['two', "G.boss && G.boss.kind === 'sergeant' && !G.enemies.some(e => e.kind === 'trooper' && !e.dead && !e.gone)"],
    ['three', "G.enemies.filter(e => e.kind === 'trooper').length === 2"],
  ]) {
    const ok = await steps(
      240,
      `if (G.player.controlEnabled && !G.talking && (${until})) return true; for (const e of G.enemies) if (!e.dead && e.spare && G.player.controlEnabled && !(${until})) e.hp = 1; return false;`,
    );
    if (!ok) {
      console.log('FAIL: never reached round', round);
      fail = true;
      break;
    }
    await steps(2.5);
    await page.evaluate(() => {
      G.player.hp = 1;
    }); // beaten
    for (const t of [0.5, 1.0, 1.4, 1.8, 2.6]) {
      await steps(t === 0.5 ? 0.5 : 0.45);
      await draw();
      await shot(`${round}-down-${t}`);
    }
    const st = await page.evaluate(() => G.player.state);
    if (st !== 'cine') {
      console.log('FAIL: not down in round', round, st);
      fail = true;
    }
    const up = await steps(20, 'return G.player.controlEnabled && G.player.state === "loco"');
    await steps(0.5);
    await draw();
    await shot(`${round}-up`);
    console.log('round', round, 'beaten -> down', st, '| back up with control', up);
    if (!up) fail = true;
  }
}
await browser.close();
server.close();
if (fail) process.exit(1);
