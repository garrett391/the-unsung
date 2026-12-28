// Stills of the lost caravan's bend (the `caravan` stage, story/chapters/caravan.js), at real timing: the drover, the raiders walking in from both
// ends with their rope, the fight; then everyone getting their breath, the boy and the old man, the pale one pointed out on his rock
// and coming down, "Stay with him" (the squad coming with him), the blade and the shard lit and "Stay back", the walk out to him and the duel's start; and (the duel ended for him) the walk
// back, the old man's last words with the corporal far down the bed, the javelin, who threw it, the boy roped where he kneels and
// dragged off north, the corporal's run, the ground shaking, the dead man up, and the rest coming down across the narrows' mouth.
//   npm run build && node test/snatch.mjs     (writes test/shots/snatch-*.png; W=390 H=780 for a phone held upright, snatchp-*)
//   STOP=duel ends it as the duel starts. LVL=1 starts at the raiders closing, LVL=2 as they get their breath, LVL=3 at the duel (a retry's starts). The fights are ended for him.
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
const lvl = +process.env.LVL || 0,
  tag = +process.env.W && +process.env.W < (+process.env.H || 560) ? 'snatchp' : 'snatch';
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
        P.inv = 9;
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
if (!lvl) {
  // on to the drover: past the opening, and put down by each thing there is to find
  await play(90, { until: beat('road') });
  await play(20, { until: 'G.player.controlEnabled' });
  await tp(6.5, 3);
  await play(1);
  await play(10, { until: 'G.player.controlEnabled' });
  for (const [x, z] of [
    [8.3, 10.4],
    [5.2, 13.2],
    [2.6, 25],
  ]) {
    await tp(x, z);
    await play(1);
    await play(20, { until: 'G.player.controlEnabled' });
    await play(3);
  }
  need('no drover', await play(60, { until: "/under the wagon/.test(document.getElementById('obj').textContent)" }));
  await play(1);
  await tp(9.4, 14.5);
  await at('witness', [1], 60);
}
if (lvl < 2) {
  await at('walk', [0.9, 1.8, 1.0, 1.4], 30);
  await at('south', [1.6], 30);
  await at('closed', [1.0, 1.4, 1.4, 1.0], 30);
  await play(30, { until: "G.beat !== 'closed'" });
  await shot('terms');
  await at('rope', [0.5, 1.2], 60);
  await at('bend', [1.5, 4], 60);
}
const ONE = "G.enemies.find((e) => e.kind === 'lone')",
  toOne = `{ const o = ${ONE}, P = G.player; if (o && P.controlEnabled) P.walk = P.dist(o) > 4.5 ? { x: o.pos.x, z: o.pos.z, sp: 4 } : null; }`;
if (lvl < 3) {
  await at('spent', [0.7, 2.4, 3.8, 5.0], 150, { kill: true });
  await at('quiet', [0.4, 2.4, 5.5, 8.5, 9.6], 20);
  await at('far', [0.4, 1.5, 2.9, 3.7, 4.3, 5.2], 20);
  await at('stay', [0.4, 1.3, 2.4, 3.4, 4.2], 20);
  need('play never came back', await play(10, { until: 'G.player.controlEnabled' }));
  await play(0.6);
  await shot('out');
  for (const t of [3, 3]) {
    await play(t, { track: toOne });
    await shot('out');
  }
}
if (lvl < 3)
  await at('hold', [1.0, 2.0, 1.5, 1.7, 1.0, 1.1, 1.5, 1.0, 0.9, 0.9, 0.7, 1.2, 1.5, 1.5, 1.1], 40, { track: toOne }); // (he walks into a stop; the pale one's blade, dark, lighting, held lit; him standing, his hand to his hip and up with the shard, which lights; his head up from it, the hand back down; "Stay back.")
need(
  'they never stopped for the duel',
  await play(40, { track: toOne, until: 'G.seenCaravan === 3 && G.allies.some((a) => a.standBy)' }),
);
await play(1.2, { track: toOne });
await shot('they-stop');
need(
  'the squad is not standing by',
  await page.evaluate(() => G.allies.filter((a) => a.soldier && a.standBy).length === 3),
);
need('never the duel', await play(40, { track: toOne, until: beat('duel') }));
await shot('duel');
await play(1.5);
await shot('duel');
await play(1.5);
await shot('duel');
if (process.env.STOP === 'duel') {
  console.log(errors.length ? 'FAILED: ' + errors.join('; ') : 'ok (stopped at the duel)');
  await browser.close();
  server.close();
  process.exit(errors.length ? 1 : 0);
} // (STOP=duel: only as far as the duel's start)
need('a soldier joined his fight', !(await page.evaluate(() => G.allies.some((a) => a.foe))));
need('no walk back', await play(20, { kill: true, until: beat('back') }));
await play(1.2);
await shot('back');
await at('walks', [0.5, 1.6, 2.6], 10);
await at('passes', [0.3, 1.2, 2.2, 3.2], 10);
await at('walkback', [0.5, 2.0, 4.0, 6.2, 8.5], 10);
await at('throw', [0.3, 0.2], 30);
await at('hit', [0.03, 0.15, 0.5, 1.6], 5);
await at('thrower', [0.15, 1.2, 1.2], 10);
await at('kneels', [0.8, 2.0, 2.9], 20);
await at('whirl', [0.3, 1.0, 1.7], 20);
await at('roped', [0.1, 0.3, 0.5, 0.8, 1.2, 1.5], 10);
need(
  'his buckler is not on the sand',
  await page.evaluate(() => !G.allies.find((a) => a.type.name === 'CORIN').rig.J.shield.visible),
);
await at('dragged', [0.4, 1.3, 2.2, 2.6], 10);
await at('rumble', [0.3, 0.9, 1.6, 2.6, 3.4], 10);
await at('hand', [0.8, 1.5], 10);
await at('rise', [0.15, 0.4, 0.9, 1.6], 10);
need(
  'the old man is not still by the time they fight',
  await page.evaluate(() => {
    const o = G.extras.find((e) => e.voice === 'Drover');
    return !!o && !o.pant && !o.lookY && !o.lookP;
  }),
); // (speared, he breathes a while: he is still before the rumble)
await at('wall', [0.6, 1.4, 2.2, 2.7, 3.1, 3.6, 4.4], 10);
need('play never came back', await play(10, { until: 'G.player.controlEnabled' }));
await play(0.3);
await shot('fight');
await play(2.5);
await shot('fight');
const wall = await page.evaluate(() => {
  const P = G.player,
    v = G.enemies.filter((e) => e.kind === 'veiled' && !e.dead);
  return {
    n: v.length,
    north: v.filter((e) => e.rim && e.rim.to[1] > -120 - 10.4 + 1.5).length,
    air: v.filter((e) => e.vault).length,
    obj: document.getElementById('obj').textContent,
  };
});
console.log('the wall:', JSON.stringify(wall));
need('fewer than six came down across the mouth', wall.n === 6 && wall.north === 6);
need('one never came down off the bank', !wall.air);
need('the boy was never taken off', await play(40, { until: "!G.allies.some((a) => a.type.name === 'CORIN')" }));
await shot('gone');
console.log(
  'with him:',
  JSON.stringify(await page.evaluate(() => G.allies.map((a) => [a.type.name, +a.dist(G.player).toFixed(1)]))),
  'foes:',
  JSON.stringify(await page.evaluate(() => G.enemies.filter((e) => !e.dead).map((e) => e.kind))),
);
console.log(errors.length ? 'FAILED: ' + errors.join('; ') : 'ok');
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
