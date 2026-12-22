// Stills of the raiders closing on the lost caravan's bend (the `caravan` stage, G.seenCaravan 1), at real timing: the walk-in shot
// every 0.6 s, then the fight with the corporal standing (unhurt), every few seconds, and its end.
//   ROPE=1: he can be hit and roped (else nothing touches him, and a cast at him misses).
//   npm run build && node test/bend.mjs     (writes test/shots/bend-*.png; W=390 H=780 for a phone held upright, bendp-*)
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
      const f = join(dist, q.url === '/' ? 'index.html' : q.url.split('?')[0]),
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
const page = await (
  await browser.newContext({ viewport: { width: +process.env.W || 960, height: +process.env.H || 560 } })
).newPage();
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log(e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForTimeout(800);
const lvl = 1,
  tag = +process.env.W && +process.env.W < (+process.env.H || 560) ? 'bendp' : 'bend';
await page.evaluate((lvl) => {
  document.getElementById('title').style.display = 'none';
  document.getElementById('hud').style.visibility = 'visible';
  G.manual = true;
  G.running = true;
  G.player.setVisible(true);
  G.seenCaravan = lvl;
  G.runFrom(G.STAGES.findIndex((s) => s.name === 'caravan'));
}, lvl);
// step the game `sec` seconds (or until `until`), the corporal unhurt; `go`: walk him toward that point (local to the wash)
const play = (sec, o = {}) =>
  page.evaluate(
    async ([sec, o]) => {
      for (let i = 0; i < sec * 60; i++) {
        const P = G.player;
        if (o.rope) P.hp = 100;
        else P.inv = 9;
        if (o.until && (0, eval)(o.until)) return true;
        if (!P.controlEnabled && o.go) P.walk = null; // (left set, he walked on through the scene after)
        if (o.go && P.controlEnabled) {
          const dx = -330 + o.go[0] - P.pos.x,
            dz = -120 + o.go[1] - P.pos.z,
            l = Math.hypot(dx, dz) || 1;
          P.walk = l > 0.5 ? { x: -330 + o.go[0], z: -120 + o.go[1], sp: o.sp || 4.5 } : null;
        }
        if (o.kill)
          for (const e of G.enemies)
            if (!e.dead && !e.hold && e.state !== 'spawn' && e.state !== 'rising')
              e.takeHit({ dmg: 999, heavy: true, poise: 9, stop: 0 }, P, 999); // (poise: through a ward)
        if (o.track) (0, eval)(o.track);
        G.step(1 / 60, true);
        for (let k = 0; k < 12; k++) await null;
        if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0)); // (the awaits: whatever the director resolved goes on before the next frame, as it does in play)
      }
      return false;
    },
    [sec, o],
  );
let n = 0;
const shot = async (name) => {
  await page.evaluate(() => {
    G.step(1 / 60, true);
    G.step(1 / 60);
  });
  await page.screenshot({ path: join(shots, `${tag}-${String(n++).padStart(2, '0')}-${name}.png`) });
};
const need = (what, ok) => {
    if (!ok) {
      errors.push(what);
      console.log('FAILED:', what);
    }
  },
  beat = (b) => `G.beat==='${b}'`;
const at = async (b, times, max = 60, o = {}) => {
  need(`never came to '${b}'`, await play(max, { ...o, until: beat(b) }));
  for (const t of times) {
    await play(t, { until: `G.beat!=='${b}'` });
    await shot(b);
  }
};
const tp = (x, z) => page.evaluate(([x, z]) => G.player.place(-330 + x, -120 + z, 0), [x, z]);
const tick = async (name) => {
  const b = await page.evaluate(() => G.beat);
  await shot(`${name}-${b}`);
};
need('never opened', await play(20, { until: "G.beat==='walk'" }));
for (let i = 0; i < 90 && !(await page.evaluate(() => G.player.controlEnabled)); i++) {
  await play(+process.env.EVERY || 0.6, { until: 'G.player.controlEnabled' });
  await tick('in');
}
const obj = () =>
  page.evaluate(() =>
    [
      document.getElementById('obj').textContent,
      +G.time.toFixed(1),
      G.enemies.filter((e) => !e.dead).length,
      G.allies.map((a) => a.type.name + ':' + Math.round(a.hp) + (a.out ? '(out)' : '')).join(' '),
      'P-Corin ' + G.player.dist(G.allies.find((a) => a.type.name === 'CORIN')).toFixed(1),
      'tallymen ' +
        G.enemies
          .filter((e) => e.kind === 'tallyman')
          .map((e) => (e.dead ? 'dead' : e.state))
          .join(',') +
        ' | lines ' +
        G.snares.length +
        ' | roped ' +
        [G.player, ...G.allies]
          .filter((c) => c.snared)
          .map((c) => (c.type ? c.type.name : 'corporal'))
          .join(',') +
        ' | the one ' +
        G.enemies
          .filter((e) => e.kind === 'lone')
          .map((e) => e.root.visible + ' ' + e.dist(G.player).toFixed(0) + 'm')
          .join(','),
    ].join(' | '),
  );
for (const t of [0.5, 1.5, 2, 3, 3, 3, 3, 4]) {
  await play(t, { ...(process.env.BACK ? { go: [9, 15] } : {}), rope: !!process.env.ROPE });
  await tick('fight');
  console.log(await obj());
} // (BACK=1: he goes back to the boy; else he stands at the north line)
need('the fight never ended', await play(150, { kill: true, until: "G.beat==='quiet'" }));
await play(0.6);
await tick('after');
console.log(errors.length ? 'FAILED: ' + errors.join('; ') : 'ok');
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
