// Portraits of everybody whose face is seen, for judging faces (the audit of the look, 24 Dec 2026: the notes log's thirty-ninth batch).
// Each stands in the waystation yard in the morning and is shot at a metre from the front, three quarters and the side, as a talk frames
// him (2.3 m), and closer still on his eyes; then they are laid on contact sheets, six people to a sheet.
//   npm run build && node test/faces.mjs                      (everybody: some minutes; writes test/shots/faces-*.png)
//   ONLY=boy,brann,wren,line5 VIEWS=front,eyes node test/faces.mjs
//   DIST=<dir> TAG=was node test/faces.mjs                    (another build of the game, kept under another name)
//   BESIDE=was ONLY=boy,brann node test/faces.mjs             (this build beside the one shot as `was`: test/shots/faces-beside.png)
//   LIDS=1 VIEWS=eyes,three ONLY=boy node test/faces.mjs      (their eyes held shut: the skin round them is another picture then)
//   MOOD=1 ONLY=lad node test/faces.mjs                       (what a face that `feels` shows in a scene: 0.6 troubled, 1 horror)
//   SKY=<name>                                                (another light: `dusk`, `night`, `day`: SKIES in level.js)
// Who: any look in LOOKS, `hale` / `brann` / `wren`, `line0` to `line9` (the line's faces under the open helm; `line3b` under a closed
// one), any kind in TYPES. He blinks: a still with his eyes shut is a blink, shoot him again.
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = process.env.DIST || join(root, 'dist'),
  shots = join(root, 'test/shots'),
  { ONLY, TAG = '', BESIDE, SKY = 'morning' } = process.env,
  LIDS = +process.env.LIDS || 0,
  MOOD = +process.env.MOOD || 0,
  tag = TAG ? TAG + '-' : '';
// (how far round him, how far off, the lens)
const VIEWS = [
  ['front', 0, 1.05, 0.42],
  ['three', 0.75, 1.05, 0.42],
  ['side', 1.57, 1.05, 0.42],
  ['talk', 0.4, 2.3, 0.6],
  ['eyes', 0.12, 1.05, 0.19],
].filter((v) => !process.env.VIEWS || process.env.VIEWS.split(',').includes(v[0]));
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
const page = await (await browser.newContext({ viewport: { width: 440, height: 440 } })).newPage();
page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack || e.message));
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/?gfx=ultra`);
await page.waitForTimeout(800);
const cast = await page.evaluate((sky) => {
  for (const id of ['title', 'hud', 'chron', 'touch']) {
    const e = document.getElementById(id);
    if (e) e.style.display = 'none';
  }
  document.getElementById('fade').style.opacity = 0;
  G.director.abort();
  G.manual = true;
  G.running = true;
  G.resetWorld({ site: 'way', sky, player: [0, 130, 0], corin: null });
  G.player.setVisible(false);
  G.player.controlEnabled = false;
  G.freezeAI = true;
  return { looks: Object.keys(G.LOOKS), faces: G.FACES.length };
}, SKY);
const who = ONLY
  ? ONLY.split(',')
  : [
      ...cast.looks,
      'hale',
      'brann',
      'wren',
      ...Array.from({ length: cast.faces }, (_, i) => 'line' + i),
      'raider',
      'tallyman',
      'trooper',
      'sergeant',
      'chief',
      'clanchief',
      'lone',
    ];
const done = [];
for (const name of who) {
  const ok = await page.evaluate(
    ([k, lids, mood]) => {
      const was = window._c;
      if (was) {
        was.gone = true;
        was.dead = true;
        if (was.setVisible) was.setVisible(false);
        else was.root.visible = false;
      }
      const S = { ...G.LOOKS.soldier, eye: undefined },
        m = /^line(\d+)(b?)$/.exec(k),
        Q = G.SQUAD[k];
      const L =
        G.LOOKS[k] ||
        (Q ? { ...S, ...Q, _scale: Q.sc } : m ? { ...(m[2] ? G.LOOKS.ranker : S), ...G.FACES[+m[1]] } : null);
      if (!L && !G.TYPES[k]) return 'nobody of that name';
      window._c = L ? new G.Extra(L, 0.5, 122, 0, { scale: L._scale || 1 }) : G.spawn(k, 0.5, 122);
      window._c.face = 0;
      window._c.hold = true;
      if (lids) window._c.lids = lids;
      window._c.mood = mood;
      return '';
    },
    [name, LIDS, MOOD],
  );
  if (ok) {
    console.log(name + ': ' + ok);
    continue;
  }
  for (const [n, a, r, lens] of VIEWS) {
    await page.evaluate(
      async ([a, r, lens]) => {
        const c = window._c,
          J = c.rig.J,
          v = new G.camera.position.constructor();
        for (let k = 0; k < (c.lids ? 90 : 20); k++) {
          G.step(1 / 60, true);
          await null;
        }
        (J.head || J.neck).getWorldPosition(v);
        // (a talk looks at his chest; his eyes are five centimetres over the middle of his face, on a head of the usual size)
        const y = v.y + (r > 2 ? -0.12 : lens < 0.2 ? 0.09 + 0.05 * (c.rig.face?.all.scale.x || 1) : 0.09);
        G.cam.shot([v.x + Math.sin(c.face + a) * r, y + 0.02, v.z + Math.cos(c.face + a) * r], [v.x, y, v.z], 0, {
          lens,
        });
        for (let k = 0; k < 6; k++) {
          G.step(1 / 60, true);
          await null;
        }
        G.step(1 / 60);
      },
      [a, r, lens],
    );
    await page.screenshot({ path: join(shots, `faces-${tag}${name}-${n}.png`) });
  }
  done.push(name);
}
// the sheets: a row a person; with BESIDE, each view of that build and then of this one
const img = async (t, n, v) =>
  'data:image/png;base64,' + (await readFile(join(shots, `faces-${t}${n}-${v}.png`))).toString('base64');
const S = 300,
  sets = BESIDE ? [BESIDE + '-', tag] : [tag],
  wide = 110 + VIEWS.length * sets.length * S + (BESIDE ? VIEWS.length * 14 : 0),
  sheet = await (await browser.newContext({ viewport: { width: wide, height: 400 } })).newPage();
const lay = async (names, file) => {
  let html = '<body style="margin:0;background:#15130f;color:#e8dcc0;font:15px sans-serif">';
  if (BESIDE) {
    html += '<div style="display:flex;padding:8px 0"><div style="width:110px"></div>';
    for (let i = 0; i < VIEWS.length; i++)
      html += `<div style="width:${S}px;text-align:center">${BESIDE}</div><div style="width:${S + 14}px;text-align:center">${TAG || 'this build'}</div>`;
    html += '</div>';
  }
  for (const n of names) {
    html += `<div style="display:flex;align-items:center"><div style="width:110px;text-align:center">${n}</div>`;
    for (const [v] of VIEWS)
      for (const t of sets)
        html += `<img src="${await img(t, n, v)}" style="width:${S}px;height:${S}px${BESIDE && t === tag ? ';margin-right:14px' : ''}">`;
    html += '</div>';
  }
  await sheet.setContent(html + '</body>');
  await sheet.screenshot({ path: join(shots, file), fullPage: true });
};
if (BESIDE) await lay(done, 'faces-beside.png');
else for (let i = 0; i < done.length; i += 6) await lay(done.slice(i, i + 6), `faces-${tag}sheet-${i / 6}.png`);
console.log(`${done.length} people, ${VIEWS.length} views each`);
await browser.close();
server.close();
