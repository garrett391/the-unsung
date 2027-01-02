// What people do with their hands as they talk (src/actors/talk.js), one gesture beside another, from two sides: to judge them, and to lay
// another build beside this one.
//   npm run build && node test/gestures.mjs                    (test/shots/gestures-sheet.png)
//   ONLY=drover,officer DOES=offer,tell VIEWS=front,side TAG=was DIST=<dir> node test/gestures.mjs
// Who: as in faces.mjs. What: the names in GESTURE (talk.js), `none`, and `plead` (extra.js).
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = process.env.DIST || join(root, 'dist'),
  shots = join(root, 'test/shots'),
  { ONLY = 'drover,officer,hale,elder', TAG = '', SKY = 'morning' } = process.env,
  LIDS = 0,
  tag = TAG ? TAG + '-' : '';
// (how far round him, how far off, the lens)
const VIEWS = (process.env.VIEWS || 'three,side').split(','),
  ROUND = { front: 0.05, three: 0.65, left: -0.65, side: 1.5 },
  DOES = (process.env.DOES || 'none,offer,tell,away,self,both,plead').split(',');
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
    ([k, lids]) => {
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
      return '';
    },
    [name, LIDS],
  );
  if (ok) {
    console.log(name + ': ' + ok);
    continue;
  }
  for (const does of DOES)
    for (const v of VIEWS) {
      await page.evaluate(
        async ([does, a]) => {
          const c = window._c;
          c.idle = null;
          c.plead = does === 'plead' ? 1 : 0;
          c.tk = null;
          G.line = null;
          for (let k = 0; k < 6; k++) G.step(1 / 60, true);
          c.voice = 'HE';
          if (does !== 'plead')
            G.line = {
              who: 'HE',
              text: 'He says it.',
              at: G.clock,
              by: c,
              plan: [{ from: 0, to: 60, nods: [], loud: 1, does: does === 'none' ? null : does }],
            };
          for (let k = 0; k < 60; k++) {
            G.step(1 / 60, true);
            await null;
          }
          const f = c.face + a,
            h = c.scale;
          G.cam.shot(
            [c.pos.x + Math.sin(f) * 3.4, 1.35 * h, c.pos.z + Math.cos(f) * 3.4],
            [c.pos.x, 1.0 * h, c.pos.z],
            0,
            {
              lens: 0.62,
            },
          );
          for (let k = 0; k < 3; k++) G.step(1 / 60, true);
          G.step(1 / 60);
          document.getElementById('dlg').style.display = 'none';
        },
        [does, ROUND[v]],
      );
      await page.screenshot({ path: join(shots, `gest-${tag}${name}-${does}-${v}.png`) });
    }
  done.push(name);
}
const sheet = await (await browser.newContext({ viewport: { width: 110 + DOES.length * 230, height: 400 } })).newPage();
let html = '<body style="margin:0;background:#15130f;color:#e8dcc0;font:14px sans-serif">';
for (const n of done)
  for (const v of VIEWS) {
    html += `<div style="display:flex;align-items:center"><div style="width:110px;text-align:center">${n}<br>${v}</div>`;
    for (const x of DOES)
      html += `<div>${x}<br><img style="width:230px" src="data:image/png;base64,${(await readFile(join(shots, `gest-${tag}${n}-${x}-${v}.png`))).toString('base64')}"></div>`;
    html += '</div>';
  }
await sheet.setContent(html);
await sheet.screenshot({ path: join(shots, `gestures-${TAG || 'sheet'}.png`), fullPage: true });
await browser.close();
server.close();
