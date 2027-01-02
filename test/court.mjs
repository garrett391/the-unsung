// The stone and the cloth of the court, the halls and the vault, a thing to a picture, for judging them (28 Dec 2026):
//   npm run build && node test/court.mjs      (writes test/shots/court-*.png)
//   ONLY=road is the land outside the forecourt's gate; ONLY=road-after of the evening alone
//   ONLY=way is the land outside the waystation's gate, at its three hours (way-late, way-dusk, way-morn); a name with `air` is from where nobody stands
//   ONLY=mesa is the skyline of every other open place (mesa-front, mesa-dusk, mesa-wash, mesa-hollow, mesa-tents), and the beacon's rock from near by
//   ONLY=ox is the caravans' oxen (ox.js), by day and as the chapters see them, in the wash and at the black tents
//   DIST=<dir> another build; TAG=was names the pictures; ONLY=obelisk,rose some of them; W=390 H=780 a phone's screen; PR=2 twice as fine
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = process.env.DIST || join(root, 'dist'),
  shots = join(root, 'test/shots'),
  tag = process.env.TAG ? process.env.TAG + '-' : '',
  only = process.env.ONLY?.split(',');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.mp3': 'audio/mpeg' };
const server = http
  .createServer(async (q, s) => {
    try {
      const f = join(dist, q.url === '/' ? 'index.html' : q.url.split('?')[0]);
      s.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
      s.end(await readFile(f));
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
  await browser.newContext({
    viewport: { width: +process.env.W || 960, height: +process.env.H || 560 },
    deviceScaleFactor: +process.env.PR || 1,
  })
).newPage();
page.on('pageerror', (e) => console.log(e.stack || e.message));
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForTimeout(800);
// [name, which place, where from, at what] in the place's own metres (z north)
const LIST = [
  ['obelisk', 'war', [3.0, 1.7, 9.4], [5.4, 3.2, 5.2]],
  ['obelisk-foot', 'war', [4.0, 1.5, 8.0], [5.4, 1.2, 5.2]],
  ['broken', 'war', [-1.2, 1.9, 6.6], [-4.6, 1.0, 3.4]],
  ['fallen', 'war', [-0.6, 1.6, 0.6], [-3.4, 0.4, 2.2]],
  ['point', 'war', [-0.6, 2.4, -2.6], [-3.4, 0.4, 2.2]],
  ['kerb', 'after', [1.2, 1.2, -6.9], [1.6, 0, -8.4]],
  ['front', 'war', [0, 2.2, 3.5], [0, 7.6, -13.4]],
  ['rose', 'war', [0.6, 5.2, -5.6], [0, 9.6, -13.4]],
  ['doorway', 'war', [1.4, 1.8, -7.6], [0, 2.6, -13.4]],
  ['wing', 'war', [4.6, 1.8, -8.6], [7.0, 4.2, -14.2]],
  ['turret', 'war', [-6.0, 2.2, -5.0], [-11.4, 7.0, -14.7]],
  ['wall', 'war', [6.8, 1.8, -2.0], [11.0, 2.4, 1.6]],
  ['gate', 'war', [0.6, 1.8, 5.0], [0, 4.0, 15.0]],
  ['runner', 'after', [0.9, 1.8, -5.0], [0, 0.4, -12.0]],
  ['runner-near', 'after', [1.5, 0.9, -7.0], [0.2, 0.0, -9.0]],
  ['court', 'after', [0.4, 3.0, 12.5], [0, 2.4, -8]],
  ['front-after', 'after', [0, 2.2, 1.5], [0, 7.6, -13.4]],
  ['bed', 'after', [4.6, 1.5, -10.4], [7.0, 0.5, -13.0]],
  ['halls-drum', 'halls', [0.2, 1.7, -29.4], [3.4, 0.5, -32.4]],
  ['halls-drum2', 'halls', [3.2, 1.6, -38.4], [5.6, 0.4, -34.6]],
  ['halls-stump', 'halls', [2.6, 1.8, -36.8], [4.7, 1.8, -33.3]],
  ['halls-rotunda', 'halls', [-1.0, 1.7, -31.0], [1.5, 4.6, -42]],
  ['halls-gallery', 'halls', [0.4, 1.8, -5.0], [-0.4, 2.0, -16]],
  ['halls-arch', 'halls', [0.4, 1.8, -25.6], [0.6, 3.8, -30]],
  ['halls-stair', 'halls', [0.4, 1.7, -53.4], [0, 1.4, -58]],
  ['halls-stairup', 'halls', [0.3, 1.7, -3.4], [0, 1.9, 1.4]],
  ['halls-rubble', 'halls', [-1.4, 1.2, -13.4], [-3.4, 0.2, -11.4]],
  ['halls-end', 'halls', [-0.6, 1.8, -47.5], [0.6, 3.0, -58]],
  ['halls-side', 'halls', [3.4, 1.7, -41.0], [8.0, 2.0, -38]],
  ['halls-cap', 'halls', [4.6, 1.5, -29.9], [7.0, 0.4, -31.4]],
  ['halls-over', 'halls', [5.2, 4.6, -33.0], [5.3, 0, -34.4]],
  ['halls-end-near', 'halls', [0.6, 1.0, -30.2], [2.2, 0.5, -31.6]],
  ['key', 'after', [0.5, 3.4, -9.6], [0, 4.2, -13.4]],
  ['rose-after', 'after', [0.6, 5.2, -5.6], [0, 9.6, -13.4]],
  ['window', 'after', [4.4, 3.4, -11.0], [5.3, 4.0, -14.2]],
  ['step', 'war', [3.4, 1.3, 7.4], [4.6, 0.3, 5.8]],
  ['vault', 'vault', [0.6, 1.8, -13.2], [-0.4, 3.2, -28]],
  ['vault-up', 'vault', [-0.4, 1.8, -24.0], [0.4, 4.2, -11.2]],
  ['after-gallery', 'halls-after', [0.4, 1.8, -20.0], [-0.4, 2.4, -2]],
  // the land outside the gate, in the war and in the evening: as the opening sees it, as he does on his way out, and from places nobody stands
  ...['war', 'after'].flatMap((p) =>
    [
      ['high', [-0.4, 5.4, 1.6], [0, 1.3, 10.4]],
      ['court', [0.5, 2.6, -3.6], [0, 1.6, 6]],
      ['arch', [0.3, 2.7, 5.6], [0.1, 1.5, 14]],
      ['gate', [0.3, 2.7, 13.0], [0.4, 1.7, 24]],
      ['step', [0.2, 1.9, 19.6], [1.5, 2.3, 45]],
      ['west', [1.6, 2.4, 17.4], [-14, 1.8, 27]],
      ['east', [-1.6, 2.4, 17.4], [16, 1.8, 27]],
      ['foot', [0.6, 1.5, 21.0], [-0.4, 0, 26]],
      ['back', [3.0, 2.2, 38], [0, 4, 14]],
      ['bend', [4, 1.8, 40], [21, 2.5, 64]],
      ['over', [-16, 22, 12], [8, 0, 48]],
    ].map(([n, from, to]) => [`road-${p}-${n}`, p, from, to]),
  ),
  // the land outside the waystation's gate: from the yard as he sees it, in the shots of the chapters that look out, and from outside
  ...['late', 'dusk', 'morn'].flatMap((p) =>
    [
      ['house', [0.4, 2.7, -7.5], [0, 1.8, 6]],
      ['mid', [0.3, 2.7, 1.0], [0.2, 1.7, 14]],
      ['near', [-0.6, 2.6, 6.2], [0.3, 1.7, 16]],
      ['mouth', [0.4, 2.2, 10.6], [0.8, 1.7, 30]],
      ['arrest', [1.5, 1.55, 5.4], [0.0, 1.5, 12.4]],
      ['west', [6.5, 2.7, -6.0], [-6, 3.4, 9]],
      ['east', [-6.5, 2.7, -6.0], [7, 3.4, 9]],
      ['airroad', [0.2, 1.8, 17.0], [1.4, 1.9, 40]],
      ['airfoot', [0.9, 1.5, 19.0], [-0.6, 0, 26]],
      ['airback', [4.0, 2.6, 36], [0, 3, 12]],
      ['airover', [-20, 24, 0], [6, 0, 44]],
    ].map(([n, from, to]) => [`way-${p}-${n}`, 'way-' + p, from, to]),
  ),
  // the mesas of the other open places, all round (heights are above the ground there)
  ...[
    ['front', [2, -30]],
    ['front', [-8.5, 29.5]],
    ['dusk', [3.6, -16.4]],
    ['wash', [0.5, -55]],
    ['wash', [0, 20]],
    ['hollow', [0, 0]],
    ['tents', [0, -6]],
  ].flatMap(([p, [x, z]], i) =>
    ['n', 'e', 's', 'w'].map((n, k) => [
      `mesa-${p}-${i}${n}`,
      p,
      [x, 2.4, z],
      [x + [0, 20, 0, -20][k], 5.2, z + [20, 0, -20, 0][k]],
    ]),
  ),
  ['ox-bay', 'ox-day', [11.2, 1.9, 16.6], [15.2, 0.4, 20.2]],
  ['ox-side', 'ox-day', [7.4, 1.5, 4.6], [9.6, 0.5, 8.8]],
  ['ox-night', 'ox-night', [7.4, 1.5, 4.6], [9.6, 0.5, 8.8]],
  ['ox-red', 'ox-tents', [-7.2, 1.3, 0.6], [-9.8, 0.3, 2.6]],
  ['ox-dun', 'ox-tents', [-7.0, 1.3, -1.2], [-9.4, 0.3, -2.8]],
  ['ox-back', 'ox-tents', [-12.8, 1.8, -3.0], [-9.6, 0.4, -3.4]],
  ['ox-moon', 'tents', [-7.4, 1.7, 5.4], [-10.4, 0.5, 3.0]],
  ['mesa-front-rock1', 'front', [14, 2.2, 42], [28, 6, 53]],
  ['mesa-front-rock2', 'front', [19.5, 1.8, 45.5], [26, 3.4, 51]],
  ['mesa-front-rock3', 'front', [18, 2.2, 58], [28, 6, 53]],
  ['mesa-dusk-rock', 'dusk', [6, 2.2, 32], [28, 6, 53]],
].filter((l) => !only || only.some((o) => l[0].startsWith(o)));
const PLACE = {
  war: { site: 'fore' },
  after: { site: 'fore', after: true, sky: 'evening' },
  halls: { site: 'halls' },
  'halls-after': { site: 'halls', after: true },
  vault: { gate: 'door' },
  front: { site: 'front', sky: 'morning' },
  dusk: { site: 'front', sky: 'dusk' },
  wash: { site: 'wash', sky: 'day' },
  hollow: { site: 'hollow' },
  tents: { site: 'tents' },
  'ox-day': { site: 'wash', before: true, sky: 'day' },
  'ox-night': { site: 'wash', before: true, sky: ['night', 'dawn'] },
  'ox-tents': { site: 'tents', sky: 'day' },
  'way-late': { site: 'way', sky: 'late' },
  'way-dusk': { site: 'way', sky: 'dusk' },
  'way-morn': { site: 'way', sky: 'morning' },
};
let was = '';
for (const [n, place, from, to] of LIST) {
  await page.evaluate(
    async ([o, fresh, from, to]) => {
      const at = {
        halls: [-110, 0],
        way: [0, 120],
        fore: [-150, 60],
        front: [260, -160],
        wash: [-330, -120],
        hollow: [300, 200],
        tents: [-60, 330],
      }[o.site] || [0, 0];
      if (fresh) {
        for (const id of ['title', 'hud', 'chron']) document.getElementById(id).style.display = 'none';
        document.getElementById('fade').style.opacity = 0;
        G.director.abort();
        G.running = true;
        G.manual = true;
        G.resetWorld({ ...o, quiet: true, player: [at[0], at[1] - (o.gate ? 17 : 4), Math.PI] });
        G.player.setVisible(false);
        G.player.controlEnabled = false;
        G.freezeAI = true;
      }
      const y = G.level.height(from[0] + at[0], from[2] + at[1]);
      G.cam.shot([from[0] + at[0], from[1] + y, from[2] + at[1]], [to[0] + at[0], to[1] + y, to[2] + at[1]]);
      for (let k = 0; k < 8; k++) G.step(1 / 60, true);
      G.step(1 / 60);
    },
    [PLACE[place], was !== place, from, to],
  );
  was = place;
  await page.screenshot({ path: join(shots, `court-${tag}${n}.png`) });
}
await browser.close();
server.close();
