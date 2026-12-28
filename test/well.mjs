// The play camera round the waystation's well house (its roof is as high as the camera, and used to fill the picture when
// he fought on the far side of it). He is stood at places round the well, locked on a raider at each of two spots, and
// then with nobody locked and the camera turned each way; at each, once the camera has come to rest, it says whether
// the well house is between the camera and him (his head or his chest), whether the camera is in it, and whether he is in
// the picture at all. It counts, so two builds compare: `DIST=<another build's dist> node test/well.mjs`.
//   npm run build && node test/well.mjs        (W=390 H=780 for a phone; LIST=1 names each bad place; SHOOT=1 TAG=<name>
//   saves stills of eight of them)
// Since 28 Dec 2026 the camera goes round the well house (`src/world/sight.js`): none of the 176 on either screen, where
// there were 22 and 21. Whether the heading comes to rest everywhere is `node test/round.mjs`, which needs no browser.
// It also stands him at 56 places before the gate, and counts where an open leaf of it takes more than a twelfth of the
// picture from nearer than two and a half metres.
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
    // how much of the picture a leaf of the gate takes from nearer than 2.5 m: 144 lines out through the picture, each
    // met with the two leaves (x = 2.92 either side, z from 131.15 to 134.05, 3.67 m tall)
    const leafShare = (c) => {
      let n = 0;
      for (let i = 0; i < 12; i++)
        for (let j = 0; j < 12; j++) {
          v.set((i + 0.5) / 6 - 1, (j + 0.5) / 6 - 1, 0.5)
            .unproject(G.camera)
            .sub(c)
            .normalize();
          for (const lx of [-2.92, 2.92]) {
            const t = (lx - c.x) / v.x,
              y = c.y + v.y * t,
              z = c.z + v.z * t;
            if (t > 0 && t < 2.5 && y > 0.05 && y < 3.67 && z > 131.15 && z < 134.05) {
              n++;
              break;
            }
          }
        }
      return n / 144;
    };
    rows.push({
      what,
      head: behind(c, P.pos.x, P.pos.y + 1.6, P.pos.z),
      chest: behind(c, P.pos.x, P.pos.y + 1.1, P.pos.z),
      inside: c.y < 3.4 && Math.hypot(c.x - WELL[0], c.z - WELL[1]) < 1.6,
      leaf: leafShare(c) > 0.08,
      cam: [c.x, c.z - 120, c.y].map((n) => n.toFixed(1)).join(', '),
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
  // The gate. Its leaves stand open along the walls of the passage (2.92 m either side of the middle, from 11.15 to 14.05 m
  // north of the yard's), 3.6 m tall, and the passage is ground to walk on: so the camera could stand against one and
  // have it for its picture. He stands at places before the gate, locked on a man south of him: the camera is behind
  // him, toward the gate.
  for (let x = -4.5; x <= 4.5; x += 1.5)
    for (const z of [5.5, 7, 8.5, 10])
      for (const fx of [x * 0.6, x * 1.5]) {
        put(P, x, 120 + z);
        put(foe, fx, 120 + z - 3.2);
        P.lock = foe;
        G.cam.yaw = Math.atan2(x - fx, 3.2);
        await look(`gate: he at ${x}, ${z}, his man at ${fx.toFixed(1)}, ${(z - 3.2).toFixed(1)}`, 80);
      }
  // and in the mouth of the gate itself, locked on a man in the yard: the camera stays behind him
  for (const [x, z, fx, fz] of [
    [2.0, 11.5, 2.0, 4],
    [-2.0, 11.0, -3, 5],
    [0, 11.5, 0, 6],
    [2.4, 12.5, 4, 7],
    [-2.4, 13.5, -1, 8],
    [1.5, 10.5, 3, 6],
    [-2.5, 10.3, -2.5, 5],
  ]) {
    put(P, x, 120 + z);
    put(foe, fx, 120 + fz);
    P.lock = foe;
    G.cam.yaw = Math.atan2(x - fx, z - fz);
    await look(`gate: he in the mouth at ${x}, ${z}, his man at ${fx}, ${fz}`, 80);
    const c = G.camera.position;
    rows[rows.length - 1].front = Math.hypot(c.x - fx, c.z - 120 - fz) < Math.hypot(x - fx, z - fz) + 0.5;
  }
  return rows;
});
const gate = out.filter((r) => r.what.startsWith('gate'));
out.splice(0, out.length, ...out.filter((r) => !r.what.startsWith('gate')));
const n = out.length,
  count = (f) => out.filter(f).length,
  hid = (r) => r.head || r.chest || r.inside;
for (const kind of ['locked', 'free']) {
  const of = out.filter((r) => r.what.startsWith(kind));
  console.log(
    `${kind}: ${of.length} places; the well house before him at ${of.filter(hid).length} (his head ${of.filter((r) => r.head).length}, his chest ${of.filter((r) => r.chest).length}, the camera in it ${of.filter((r) => r.inside).length}); he is out of the picture at ${of.filter((r) => r.out).length}`,
  );
}
console.log(
  `the gate: ${gate.length} places (seven of them with him in its mouth); a leaf fills the picture's side at ${gate.filter((r) => r.leaf).length}; he is out of the picture at ${gate.filter((r) => r.out).length}; the camera before him at ${gate.filter((r) => r.front).length}`,
);
if (process.env.LIST)
  for (const r of gate)
    if (r.leaf || r.out || r.front)
      console.log(
        '  ' +
          r.what +
          ': ' +
          ['leaf', 'out', 'front'].filter((k) => r[k]).join(', ') +
          ' (the camera at ' +
          r.cam +
          ')',
      );
if (process.env.LIST)
  for (const r of out)
    if (hid(r) || r.out)
      console.log('  ' + r.what + ': ' + ['head', 'chest', 'inside', 'out'].filter((k) => r[k]).join(', '));
console.log(
  `${W < H ? 'phone' : 'wide'}: ${count(hid)} of ${n} with the well house before him, ${count((r) => r.out)} with him out of the picture`,
);
// SHOOT=1: stills of eight of those places (the ones the well house hid him at, before the camera went round it), to lay
// one build beside another: test/shots/well-<TAG>-<n>.png (wellp- on a phone).
if (process.env.SHOOT && process.env.GATE) {
  // GATE=1 too: the places before the gate where a leaf took the picture's side, instead
  const tag = (W < H ? 'gatep-' : 'gate-') + (process.env.TAG || 'now');
  for (const [i, [x, z, fx]] of [
    [3, 8.5, 4.5],
    [3, 10, 4.5],
    [-3, 8.5, -1.8],
    [1.5, 10, 2.3],
    [4.5, 10, 6.8],
    [-1.5, 10, -0.9],
  ].entries()) {
    await page.evaluate(
      async ([x, z, fx]) => {
        const P = G.player,
          foe = G.enemies.find((e) => !e.dead);
        P.pos.set(x, 0, 120 + z);
        foe.pos.set(fx, 0, 120 + z - 3.2);
        P.lock = foe;
        P.face = Math.atan2(fx - x, -3.2);
        G.cam.yaw = Math.atan2(x - fx, 3.2);
        for (let k = 0; k < 90; k++) {
          P.inv = 1;
          P.vel.set(0, 0, 0);
          G.step(1 / 60, true);
          if (k % 8 === 0) for (let j = 0; j < 24; j++) await null;
        }
        G.step(1 / 600);
      },
      [x, z, fx],
    );
    await page.screenshot({ path: `test/shots/${tag}-${i + 1}.png` });
  }
} else if (process.env.SHOOT) {
  const tag = (W < H ? 'wellp-' : 'well-') + (process.env.TAG || 'now');
  const places = [
    [0, 120, 2.3, 150],
    [0, 120, 2.3, 180],
    [0, 120, 3.6, 150],
    [-2, 129, 2.3, 60],
    [-2, 129, 3.6, 60],
    [null, 180, 2.3, 0],
    [null, 270, 2.3, 90],
    [null, 45, 3.6, 225],
  ];
  for (const [i, [fx, fz, r, deg]] of places.entries()) {
    await page.evaluate(
      async ([fx, fz, r, deg]) => {
        const P = G.player,
          foe = G.enemies.find((e) => !e.dead),
          a = (deg * Math.PI) / 180,
          x = -6.0 + Math.sin(a) * r,
          z = 125.4 + Math.cos(a) * r;
        P.pos.set(x, 0, z);
        P.vel.set(0, 0, 0);
        if (fx === null) {
          foe.pos.set(8, 0, 112);
          P.lock = null;
          G.cam.manualT = G.time;
          G.cam.yaw = (fz * Math.PI) / 180;
        } else {
          foe.pos.set(fx, 0, fz);
          P.lock = foe;
          P.face = Math.atan2(fx - x, fz - z);
          G.cam.yaw = Math.atan2(x - fx, z - fz);
        }
        for (let k = 0; k < 90; k++) {
          P.inv = 1;
          P.vel.set(0, 0, 0);
          G.step(1 / 60, true);
          if (k % 8 === 0) for (let j = 0; j < 24; j++) await null;
        }
        G.step(1 / 600);
      },
      [fx, fz, r, deg],
    );
    await page.screenshot({ path: join(root, 'test', 'shots', `${tag}-${i + 1}.png`) });
  }
}
await browser.close();
server.close();
process.exit(errors ? 1 : 0);
