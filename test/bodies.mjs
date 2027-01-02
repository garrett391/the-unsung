// The whole cast stood in rows, for judging how people are built (the look at everybody's proportions, 24 Dec 2026: the notes log's
// forty-third batch). Each row stands in the waystation yard in the morning, at the size the chapters draw them, and is shot from a long
// way off through a long lens, so that nobody is larger for standing nearer.
//   npm run build && node test/bodies.mjs                     (everybody: about a minute; writes test/shots/bodies-*.png)
//   ONLY=realm,squad VIEWS=front,side node test/bodies.mjs    (some of the rows: ROWS below; or `ONLY=boy:0.8,hale,raider` for one of your own)
//   DIST=<dir> TAG=was node test/bodies.mjs                   (another build of the game, kept under another name)
//   BESIDE=was node test/bodies.mjs                           (this build under the one shot as `was`: test/shots/bodies-<row>-<view>-beside.png)
//   POSE=<name>                                               (in a pose of the rig's, PZ in anim.js: guard, kneel, prone, back, r1 ...)
//   MEASURE=1                                                 (a list too: how high his joints are, of his height, beside a man's)
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = process.env.DIST || join(root, 'dist'),
  shots = join(root, 'test/shots'),
  { ONLY, TAG = '', BESIDE, POSE = 'stand', MEASURE } = process.env,
  tag = TAG ? TAG + '-' : '',
  pose = POSE === 'stand' ? '' : POSE + '-';
// (a name, and how large the chapters draw him where it is not what his kind says)
const ROWS = {
  realm: ['captain', 'knight', 'officer', 'soldier', 'ranker', 'sergeant'],
  squad: ['corporal', 'hale', 'brann', 'wren', 'boy:0.84', 'lad:0.84'],
  folk: ['labourer', 'drover', 'carter', 'keeper', 'wayguard', 'scribe'],
  clan: ['clerk:0.96', 'elder:0.96', 'clanwoman:0.92', 'clanchild:0.66', 'clanchief', 'chief'],
  desert: ['raider', 'runner', 'skirmisher', 'tallyman', 'bulwark', 'brute'],
  veiled: ['veiled', 'lone', 'paleblade', 'usurper', 'vessa', 'ranker'],
  glass: ['glass', 'glassguard', 'glassshield', 'glasswarden', 'trooper', 'ranker'],
};
const VIEWS = { front: 0, three: 0.75, side: 1.5708, back: Math.PI };
const rows = !ONLY
  ? Object.entries(ROWS)
  : ONLY.split(',').every((n) => ROWS[n])
    ? ONLY.split(',').map((n) => [n, ROWS[n]])
    : [['mine', ONLY.split(',')]];
const views = (process.env.VIEWS || 'front,side').split(',');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.mp3': 'audio/mpeg' };
const server = http
  .createServer(async (q, s) => {
    try {
      const f = join(dist, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]);
      const body = await readFile(f);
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
const page = await (await browser.newContext({ viewport: { width: 1500, height: 520 } })).newPage();
page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack || e.message));
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/?gfx=ultra`);
await page.waitForFunction(() => window.G && G.level && G.director, null, { timeout: 60000 });
await page.waitForTimeout(400);
await page.evaluate(() => {
  for (const id of ['title', 'hud', 'chron', 'touch']) {
    const e = document.getElementById(id);
    if (e) e.style.display = 'none';
  }
  document.getElementById('fade').style.opacity = 0;
  G.director.abort();
  G.manual = true;
  G.running = true;
  G.resetWorld({ site: 'way', sky: 'morning', player: [0, 130, 0], corin: null });
  G.player.setVisible(false);
  G.player.controlEnabled = false;
  G.freezeAI = true;
  G.scene.fog = null;
});
const table = [];
for (const [row, names] of rows) {
  const wide = names.length * 250;
  await page.setViewportSize({ width: wide, height: 520 });
  const said = await page.evaluate((names) => {
    for (const c of window._cs || []) {
      c.gone = c.dead = true;
      c.setVisible?.(false);
      c.root.visible = false;
      c.shadow && (c.shadow.visible = false);
    }
    const out = [],
      n = names.length,
      line = { ...G.LOOKS.soldier, eye: undefined };
    window._cs = names.map((it, i) => {
      const [k, size] = it.split(':'),
        Q = G.SQUAD[k],
        L =
          (k === 'sergeant' ? G.LOOKS.sergeant : null) ||
          (G.TYPES[k] ? null : G.LOOKS[k]) ||
          (Q ? { ...line, ...Q } : null),
        x = (i - (n - 1) / 2) * 1.22;
      if (!L && !G.TYPES[k]) throw Error('nobody of that name: ' + k);
      const c = L
        ? new G.Extra(L, x, 122, 0, { scale: +size || Q?.sc || 1 })
        : G.spawn(k, x, 122, size ? { scale: +size } : {});
      c._x = x;
      c.hold = true;
      c.unbound = true;
      c.lids = 0;
      return c;
    });
    // how high his joints are, of his height
    const v = new G.camera.position.constructor(),
      y = (c, j) => c.rig.J[j].getWorldPosition(v).y - c.root.position.y;
    G.step(1 / 60, true);
    window._cs.forEach((c, i) => {
      c.root.updateMatrixWorld(true);
      const s = c.scale,
        x = (j) => Math.abs(c.rig.J[j + 'L'].getWorldPosition(v).x - c.pos.x) * 2;
      out.push(
        [names[i], s, y(c, 'hips') - 0.03 * s, y(c, 'shL'), y(c, 'neck'), x('sh')].map((q) =>
          q.toFixed ? +q.toFixed(3) : q,
        ),
      );
    });
    return out;
  }, names);
  table.push(...said.map((s) => [row, ...s]));
  for (const view of views) {
    await page.evaluate(
      async ([a, pose]) => {
        const p = pose !== 'stand' && G.PZ[pose];
        if (pose !== 'stand' && !p) throw Error('no pose of that name: ' + pose);
        for (const c of window._cs) {
          c.speedN = 0;
          c.pface = a;
          c.layer = p ? () => p : null;
        }
        for (let k = 0; k < 30; k++) {
          for (const c of window._cs) {
            c.pos.set(c._x, 0, 122);
            c.vel.set(0, 0, 0);
            c.face = a;
          }
          G.step(1 / 60, true);
          await null;
        }
        // (from so far off that all of them are as large as each other: two and a half metres to the height of the picture)
        const y = G.level.height(0, 122) + 1.16,
          far = 40;
        G.cam.shot([0, y, 122 + far], [0, y, 122], 0, { lens: 1 });
        G.step(1 / 60, true);
        const lens = (2 * Math.atan(1.27 / far)) / ((G.camera.fov * Math.PI) / 180);
        G.cam.shot([0, y, 122 + far], [0, y, 122], 0, { lens });
        for (let k = 0; k < 4; k++) G.step(1 / 60, true);
        G.step(1 / 60);
      },
      [VIEWS[view], POSE],
    );
    await page.screenshot({ path: join(shots, `bodies-${tag}${pose}${row}-${view}.png`) });
  }
}
if (MEASURE) {
  // (a man of his height: Drillis and Contini's shares of it)
  console.log('row, who, size, hip joint, shoulder, neck, shoulders apart (m)');
  for (const t of table) console.log(t.join(', '));
}
if (BESIDE) {
  const img = async (t, r, v) =>
      'data:image/png;base64,' + (await readFile(join(shots, `bodies-${t}${pose}${r}-${v}.png`))).toString('base64'),
    sheet = await (await browser.newContext({ viewport: { width: 1500, height: 400 } })).newPage();
  for (const [r] of rows)
    for (const v of views) {
      let h = '<body style="margin:0;background:#15130f;color:#e8dcc0;font:16px sans-serif">';
      for (const [t, name] of [...BESIDE.split(',').map((b) => [b + '-', b]), [tag, TAG || 'this build']])
        h += `<div style="position:relative"><img src="${await img(t, r, v)}" style="display:block"><div style="position:absolute;left:8px;top:6px">${name}</div></div>`;
      await sheet.setContent(h);
      await sheet.screenshot({ path: join(shots, `bodies-${pose}${r}-${v}-beside.png`), fullPage: true });
    }
}
await browser.close();
server.close();
