// Who moves by a jerk: a scene is played at real timing and not drawn (some 20 s), and every joint, heading and speed of everybody is laid
// beside the frame before. It lists whoever, in the picture and not at a cut, turns more than 0.1 rad in a frame (FACE) or begins to all at
// once (faceacc), gains or loses 0.35 m/s in one (SPEED), or has a joint go more than 0.12 rad in one from nearly still (j:<joint>).
// In a fight blows are quick and it lists many; in a scene it should list next to nothing (the raiders closing at the bend, 2 Jan 2027).
//   npm run build && node test/jerks.mjs
//   STAGE=caravan LVL=1 UNTIL=bend SEC=80      (the stage, its `seen*` level, the beat (G.beat) at which it ends, the longest it goes on)
//   DIST=<dir>                                 (another build of the game)
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = process.env.DIST || join(root, 'dist');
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
const { STAGE = 'caravan', LVL = '1', UNTIL = 'bend', SEC = '80' } = process.env;
await page.evaluate(
  ([stage, lvl]) => {
    window.requestAnimationFrame = () => 0; // (nothing is drawn: it took nine tenths of the time)
    document.getElementById('title').style.display = 'none';
    G.manual = true;
    G.running = true;
    G.player.setVisible(true);
    G['seen' + stage[0].toUpperCase() + stage.slice(1)] = lvl;
    G.runFrom(G.STAGES.findIndex((s) => s.name === stage));
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
      was = new Map();
    window.found = [];
    let eye = null,
      cut = 0;
    const one = (c, who) => {
      const m = G.camera,
        p = was.get(c),
        v = c.pos
          .clone()
          .setY(c.pos.y + 1.2)
          .project(m),
        seen = Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.2 && Math.abs(v.z) < 1 && G.time > cut,
        r = { q: {}, w: {}, df: 0, face: c.face, sp: Math.hypot(c.vel.x, c.vel.z) };
      for (const k in c.rig.J) if (c.rig.J[k]?.quaternion) r.q[k] = c.rig.J[k].quaternion.clone();
      if (p) {
        const list = [];
        r.df = wrap(c.face - p.face);
        if (Math.abs(r.df) > 0.1) list.push(['FACE', r.df]);
        if (Math.abs(r.df - p.df) > 0.05) list.push(['faceacc', r.df - p.df]);
        if (Math.abs(r.sp - p.sp) > 0.35) list.push(['SPEED', r.sp - p.sp]);
        for (const k in r.q)
          if (p.q[k]) {
            const a = (r.w[k] = 2 * Math.acos(Math.min(1, Math.abs(r.q[k].dot(p.q[k])))));
            if (a > 0.12 && a - (p.w[k] || 0) > 0.06) list.push(['j:' + k, a]);
          }
        list.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
        if (seen && list.length)
          found.push(
            `${G.beat} ${G.time.toFixed(2)} ${who}  ${list
              .slice(0, 5)
              .map(([n, a]) => n + '=' + a.toFixed(2))
              .join(' ')}`,
          );
      }
      was.set(c, r);
    };
    window.look = () => {
      const m = G.camera;
      m.updateMatrixWorld(true);
      if (eye && eye.distanceTo(m.position) > 0.8) cut = G.time;
      eye = m.position.clone();
      G.enemies.forEach((e, i) => !e.dead && e.root.visible && one(e, `${e.kind} ${i}`));
      G.allies.forEach((a) => one(a, a.type?.name || 'ally'));
      one(G.player, 'the hero');
    };
  },
  [STAGE, +LVL],
);
const over = await page.evaluate(
  async ([until, sec]) => {
    for (let i = 0; i < sec * 60; i++) {
      G.player.inv = 9;
      G.step(1 / 60, true);
      for (let k = 0; k < 12; k++) await null;
      if (G.beat === until) return true;
      look();
      if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    return false;
  },
  [UNTIL, +SEC],
);
const found = await page.evaluate(() => found);
console.log(found.join('\n'));
console.log(`${found.length} in all${over ? '' : `; it never came to '${UNTIL}'`}`);
if (errors.length) console.log('FAILED: ' + errors.join('; '));
await browser.close();
server.close();
process.exit(errors.length || !over ? 1 : 0);
