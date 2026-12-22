// Stills of the end of the lost caravan (the `caravan` stage, story/chapters/caravan.js), in the order of 19 Dec 2026: the squad stopping in its
// line and the duel with the one in white, the corporal walking back north through the line; then (briefly: test/snatch.mjs
// shoots them closely) the old man's last words, the javelin and the boy taken; the rumble, the blade lighting, him springing up; the
// rest coming down across the narrows' mouth; Wren taking up the piece of glass as they go on; and at the bend the drag, the buckler,
// the piece lighting, the crest lined with them, Hale's hand, and home to the sergeant at the picket.
//   npm run build && node test/narrows.mjs          (writes test/shots/narrows-*.png; W=390 H=780 for a phone held upright)
//   LVL=3 starts as the squad stops for the duel, LVL=4 at the wall (a retry's starts); the fights are ended for him (every foe
//   struck down), so it shoots the scenes. It fails if the body is turned where it lies, if the corporal comes within a metre of
//   it before it gets up, if his health is not back by the wall, or if the old man is not as the retry should have him.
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
const lvl = +process.env.LVL || 3,
  tag = innerTag();
function innerTag() {
  return +process.env.W && +process.env.W < (+process.env.H || 560) ? 'narrowsp' : 'narrows';
}
await page.evaluate((lvl) => {
  document.getElementById('title').style.display = 'none';
  document.getElementById('hud').style.visibility = 'visible';
  G.manual = true;
  G.running = true;
  G.player.setVisible(true);
  G.seenCaravan = lvl;
  G.runFrom(
    [
      'forecourt',
      'halls',
      'door',
      'ascent',
      'road',
      'waystation',
      'muster',
      'patrol',
      'beacon',
      'picket',
      'lesson',
      'caravan',
      'tracks',
    ].indexOf('caravan'),
  );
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
const beat = (b) => `G.beat==='${b}'`,
  said = (re) => `${re}.test(G.ui._full||'')`;
const need = async (what, ok) => {
  if (!ok) {
    errors.push(what);
    console.log('FAILED:', what);
  }
};
// how near the corporal is to the body lying on the sand (its feet to its head), the least since `G._gap` was cleared
const GAP =
  "{ const V=G.enemies.find(e=>e.kind==='lone'); if(V&&V.state==='felled'){ V.root.updateMatrixWorld(true); const j=(n)=>V.rig.J[n].getWorldPosition(new V.pos.constructor()), h=j('neck'), f=j('anL').add(j('anR')).multiplyScalar(0.5), P=G.player, vx=h.x-f.x, vz=h.z-f.z, t=Math.max(0,Math.min(1,((P.pos.x-f.x)*vx+(P.pos.z-f.z)*vz)/(vx*vx+vz*vz||1))); G._gap=Math.min(G._gap??9, Math.hypot(P.pos.x-f.x-vx*t,P.pos.z-f.z-vz*t)); } }";
const toOne =
  "{ const P=G.player, V=G.enemies.find(e=>e.kind==='lone'); if (P.controlEnabled&&V&&!V.dead) P.walk={x:V.pos.x,z:V.pos.z,sp:4.5}; else if (!P.controlEnabled&&P.walk&&P.walk.sp===4.5) P.walk=null; }";
if (lvl < 4) {
  await need('no duel', await play(20, { until: 'G.seenCaravan === 3 && G.player.controlEnabled' }));
  await play(0.5);
  await shot('the-line');
  await need(
    'the squad is not standing by',
    await page.evaluate(() => G.allies.filter((a) => a.soldier && a.standBy).length === 3),
  );
  await need('never the duel', await play(40, { track: toOne, until: beat('duel') }));
  await play(0.8);
  await shot('the-duel');
  await play(2.5);
  await need('a soldier joined his fight', !(await page.evaluate(() => G.allies.some((a) => a.foe))));
  await page.evaluate(() => {
    G.player.hp = 40;
  }); // (to see it come back)
  await play(10, { kill: true, until: beat('back') });
  const face0 = await page.evaluate(() => G.enemies.find((e) => e.kind === 'lone').face);
  await page.evaluate(() => {
    G._gap = 9;
  });
  await play(0.4, { track: GAP });
  await shot('over-him');
  await play(1.4, { track: GAP });
  await shot('getting-his-breath');

  await need('he never started back', await play(30, { track: GAP, until: beat('walks') }));
  for (const t of [0.6, 1.2, 1.2]) {
    await play(t, { track: GAP });
    await shot('walks-north');
  }
  await need('he never passed them', await play(30, { track: GAP, until: beat('passes') }));
  for (const t of [0.5, 1.4, 1.4]) {
    await play(t, { track: GAP });
    await shot('through-the-line');
  }
  await need('never the wagons', await play(30, { track: GAP, until: beat('walkback') }));
  await play(1.6);
  await shot('walkback');
  await play(4.5);
  await shot('walkback');
  await need('no javelin', await play(30, { until: beat('hit') }));
  await play(0.3);
  await shot('hit');
  await need('the boy never roped', await play(30, { until: beat('roped') }));
  await play(0.8);
  await shot('roped');
  await need('never dragged', await play(30, { until: beat('dragged') }));
  await play(1.2);
  await shot('dragged');
  await need('the ground never shook', await play(30, { track: GAP, until: beat('rumble') }));
  await play(0.7, { track: GAP });
  await shot('rumble');
  await play(1.0, { track: GAP });
  await shot('he-stops');
  await play(1.0, { track: GAP });
  await shot('he-turns');
  await play(30, { track: GAP, until: beat('hand') });
  await play(0.9);
  await shot('his-blade');
  await play(0.6);
  await shot('his-blade-lit');
  await need(
    'his blade broke',
    await page.evaluate(() => G.enemies.find((e) => e.kind === 'lone').rig.blade.every((m) => m.visible !== false)),
  );
  await need(
    'he was turned where he lay',
    Math.abs((await page.evaluate(() => G.enemies.find((e) => e.kind === 'lone').face)) - face0) < 1e-6,
  );
  const gap = await page.evaluate(() => G._gap);
  console.log('nearest the corporal came to the body:', gap.toFixed(2), 'm');
  await need('the corporal stood in the body', gap > 1.0);
  await play(30, { until: beat('rise') });
  await play(0.12);
  await shot('he-springs');
  await play(0.16);
  await shot('off-his-hands');
  await play(0.16);
  await shot('in-the-air');
  await play(0.2);
  await shot('landing');
  await play(0.4);
  await shot('up');
  await play(0.6);
  await shot('facing-him');
}
await need('the wall never came', await play(60, { until: beat('wall') }));
if (lvl < 4) {
  const hp = await page.evaluate(() => G.player.hp);
  console.log('his health at the wall:', hp.toFixed(1));
  await need('his health did not come back', hp > 99);
}
await play(0.7);
await shot('on-the-bank');
await play(1.4);
await shot('from-high');
await play(0.7);
await shot('they-jump');
await play(0.5);
await shot('they-land');
await play(0.7);
await shot('the-wall');
await play(20, { until: 'G.player.controlEnabled' });
await play(0.4);
await shot('the-fight');
await play(1.5);
await shot('the-fight');
await need(
  'fewer than six across the mouth',
  await page.evaluate(() => G.enemies.filter((e) => e.kind === 'veiled' && !e.dead).length === 6),
);
await need('one never came down off the bank', !(await page.evaluate(() => G.enemies.some((e) => !e.dead && e.vault))));
await need('the fight never ended', await play(120, { kill: true, until: beat('glass') }));
// (21 Dec 2026, twentieth batch: no fade from the fight; they run, she takes the piece up on the run, he runs in to the buckler and up
// the drag; the shot up the dune's face is gone, and they leave at a run. NEAR: the nearest any of the ones on the dune comes to him
// while they are in sight: they are meant to be far off.)
const NEAR =
  '{ const P=G.player; for (const e of G.enemies) if (e.unbound && e.glint && e.root.visible) G._near=Math.min(G._near??999, Math.hypot(e.pos.x-P.pos.x, e.pos.z-P.pos.z)); }';
await need(
  'the screen went black between the fight and the run',
  await page.evaluate(() => +getComputedStyle(document.getElementById('fade')).opacity < 0.05),
);
await play(0.25);
await shot('they-run');
await play(0.45);
await shot('they-run');
await play(0.5);
await shot('they-run');
await need('she never came to it', await play(10, { until: beat('kneel') }));
await play(0.4);
await shot('she-kneels');
await play(10, { until: beat('take') });
await play(0.3);
await shot('she-takes-it');
await play(0.5);
await shot('she-runs-on');
await play(0.5);
await shot('the-bits');
await need('no drag at the bend', await play(20, { until: beat('drag') }));
for (const [t, nm] of [
  [0.1, 'run-in'],
  [0.5, 'run-in'],
  [0.5, 'run-in'],
  [0.6, 'the-buckler'],
  [0.7, 'the-buckler'],
  [0.7, 'up-the-drag'],
  [0.5, 'he-stops'],
]) {
  await play(t, { until: beat('watch') });
  await shot(nm);
}
await need('nobody on the crest', await play(10, { until: beat('watch') }));
for (const t of [0.3, 1.7, 1.0, 0.8, 0.8, 0.8, 0.8, 0.5]) {
  await play(t, { until: beat('held'), track: NEAR });
  await shot('the-crest');
}
await need('nobody held him', await play(20, { until: beat('held'), track: NEAR }));
await play(0.4);
await shot('held');
await play(20, { until: "/none of us/.test(G.ui._full||'')" });
await play(0.6);
await shot('we-go-now');
await need('they never went', await play(20, { until: beat('away') }));
for (const [t, nm] of [
  [0.7, 'they-turn'],
  [0.8, 'they-run-south'],
  [0.7, 'he-turns'],
  [0.35, 'he-turns'],
  [0.3, 'looks-back'],
  [0.3, 'looks-back'],
  [0.6, 'gone-by'],
  [1.0, 'left-behind'],
  [1.0, 'left-behind'],
]) {
  await play(t, { until: beat('picket'), track: NEAR });
  await shot(nm);
}
{
  const near = await page.evaluate(() => G._near);
  console.log('nearest one of the ones on the dune came to him:', (near ?? 0).toFixed(1), 'm');
  await need('one on the dune came within 25 m of him', near > 25);
}
await need('never home', await play(30, { until: beat('picket') }));
for (const t of [2.6, 1.8, 1.6, 1.4, 1.4]) {
  await play(t, { until: beat('counts') });
  await shot('the-road');
}
await play(10, { until: beat('counts') });
await play(1.2);
await shot('counts');
await play(2.2);
await shot('counts');
await play(2.2);
await shot('past-them');
await play(10, { until: beat('five') });
await play(1.5);
await shot('the-gap');
await play(5.5);
await shot('the-gap');
console.log(errors.length ? `${errors.length} problem(s):\n` + errors.join('\n') : 'ok');
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
