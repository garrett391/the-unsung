// The play camera round the waystation's well house (its roof is as high as the camera, and used to fill the picture when
// he fought on the far side of it). He is stood at places round the well, locked on a raider at each of two spots, and
// then with nobody locked and the camera turned each way; at each, once the camera has come to rest, it says whether
// the well house is between the camera and him (his head or his chest), whether the camera is in it, and whether he is in
// the picture at all. It counts, so two builds compare: `DIST=<another build's dist> node test/well.mjs`.
//   npm run build && node test/well.mjs        (W=390 H=780 for a phone; LIST=1 names each bad place)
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
const W = +process.env.W || 960,
  H = +process.env.H || 560;
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await (await browser.newContext({ viewport: { width: W, height: H }, hasTouch: W < H })).newPage();
let errors = 0;
page.on('pageerror', (e) => {
  errors++;
  console.log('PAGE ERROR', e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/?gfx=high`);
await page.waitForTimeout(800);
await page.evaluate(() => {
  G.manual = true;
  G.auto = false;
  document.getElementById('title').style.display = 'none';
  G.running = true;
  G.player.setVisible(true);
  Object.assign(G, { seenWay: true, taughtWay: true });
  G.runFrom(G.STAGES.findIndex((s) => s.name === 'waystation'));
});
const ready = await page.evaluate(async () => {
  for (let i = 0; i < 200 * 60; i++) {
    if (G.player.controlEnabled && !G.cinematic && G.enemies.some((e) => !e.dead)) return true;
    if (G.talking && G.ui.lineDone) G.confirm = true;
    G.step(1 / 60, true);
    for (let k = 0; k < 24; k++) await null;
  }
  return false;
});
if (!ready) {
  console.log('WRONG: play was never handed over');
  process.exit(1);
}
const out = await page.evaluate(async () => {
  const P = G.player,
    WELL = [-6.0, 120 + 5.4],
    foe = G.enemies.find((e) => !e.dead);
  G.freezeAI = true;
  for (const e of G.enemies) e.hold = true;
  const rows = [];
  // is the well house between the camera and a place on him? Its roof: about 1.5 m out from its middle, from 2.2 to 3.3 m up.
  const behind = (c, x, y, z) => {
    for (let i = 1; i < 40; i++) {
      const u = i / 40,
        px = c.x + (x - c.x) * u,
        py = c.y + (y - c.y) * u,
        pz = c.z + (z - c.z) * u;
      if (py > 2.2 && py < 3.3 && Math.hypot(px - WELL[0], pz - WELL[1]) < 1.5) return true;
    }
    return false;
  };
  const look = async (what, n) => {
    for (let i = 0; i < n; i++) {
      P.inv = 1;
      P.vel.set(0, 0, 0);
      G.step(1 / 60, true);
      if (i % 8 === 0) for (let k = 0; k < 24; k++) await null;
    }
    G.step(1 / 600);
    const c = G.camera.position,
      v = P.pos.clone();
    v.y += 1.6;
    const head = v.clone().project(G.camera);
    v.y -= 1.5;
    const feet = v.clone().project(G.camera);
    const seen = (q) => Math.abs(q.x) < 1 && Math.abs(q.y) < 1 && q.z < 1;
    rows.push({
      what,
      head: behind(c, P.pos.x, P.pos.y + 1.6, P.pos.z),
      chest: behind(c, P.pos.x, P.pos.y + 1.1, P.pos.z),
      inside: c.y < 3.4 && Math.hypot(c.x - WELL[0], c.z - WELL[1]) < 1.6,
      out: !seen(head) || !seen(feet),
    });
  };
  const put = (c, x, z) => {
    c.pos.set(x, 0, z);
    c.vel.set(0, 0, 0);
    if (c.home) c.home.set ? c.home.set(x, 0, z) : (c.home = { x, z });
  };
  // locked on a raider in the middle of the yard, and on one by the gate
  for (const [fx, fz] of [
    [0, 120],
    [-2, 129],
  ])
    for (const r of [2.3, 3.6])
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2,
          x = WELL[0] + Math.sin(a) * r,
          z = WELL[1] + Math.cos(a) * r;
        if (Math.abs(x) > 10 || Math.abs(z - 120) > 10.5) continue;
        put(P, x, z);
        put(foe, fx, fz);
        P.lock = foe;
        G.cam.yaw = Math.atan2(x - fx, z - fz);
        await look(`locked on (${fx}, ${fz - 120}) from ${r} m, ${Math.round((a * 180) / Math.PI)}°`, 80);
      }
  // nobody locked, the camera turned each way
  P.lock = null;
  put(foe, 8, 112);
  for (const r of [2.3, 3.6])
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2,
        x = WELL[0] + Math.sin(a) * r,
        z = WELL[1] + Math.cos(a) * r;
      if (Math.abs(x) > 10 || Math.abs(z - 120) > 10.5) continue;
      for (let h = 0; h < 8; h++) {
        put(P, x, z);
        P.lock = null;
        G.cam.manualT = G.time;
        G.cam.yaw = (h / 8) * Math.PI * 2;
        await look(`free, ${r} m, ${Math.round((a * 180) / Math.PI)}°, camera ${h * 45}°`, 40);
      }
    }
  return rows;
});
const n = out.length,
  count = (f) => out.filter(f).length,
  hid = (r) => r.head || r.chest || r.inside;
for (const kind of ['locked', 'free']) {
  const of = out.filter((r) => r.what.startsWith(kind));
  console.log(
    `${kind}: ${of.length} places; the well house before him at ${of.filter(hid).length} (his head ${of.filter((r) => r.head).length}, his chest ${of.filter((r) => r.chest).length}, the camera in it ${of.filter((r) => r.inside).length}); he is out of the picture at ${of.filter((r) => r.out).length}`,
  );
}
if (process.env.LIST)
  for (const r of out)
    if (hid(r) || r.out)
      console.log('  ' + r.what + ': ' + ['head', 'chest', 'inside', 'out'].filter((k) => r[k]).join(', '));
console.log(
  `${W < H ? 'phone' : 'wide'}: ${count(hid)} of ${n} with the well house before him, ${count((r) => r.out)} with him out of the picture`,
);
await browser.close();
server.close();
process.exit(errors ? 1 : 0);
