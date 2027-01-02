// Can every kind of raider get from where it spawns to the captain? Spawns each kind at each entrance
// (the breach and the east gap at the camp; both flanks at the waystation; the doors at the forecourt; the rotunda), steps the game, and reports
// any that are still far from him.   npm run build && node test/paths.mjs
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
      const f = join(dist, q.url === '/' ? 'index.html' : q.url.split('?')[0]);
      s.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
      s.end(await readFile(f));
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
const page = await (await browser.newContext({ viewport: { width: 480, height: 280 } })).newPage();
page.on('pageerror', (e) => console.log(e.stack || e.message));
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForTimeout(800);
const run = (name, world, at, spawns, secs = 30) =>
  page.evaluate(
    async ([name, world, at, spawns, secs]) => {
      for (const id of ['title', 'hud', 'chron']) document.getElementById(id).style.display = 'none';
      const bad = [];
      for (const [kind, pts] of spawns)
        for (const [x, z] of pts) {
          G.director.abort();
          G.running = true;
          G.resetWorld(world);
          G.player.controlEnabled = false;
          G.player.inv = 1e9;
          G.maxAtk = 0;
          G.freezeAI = false;
          G.player.place(at[0], at[1], 0);
          const e = G.spawn(kind, x, z);
          for (let k = 0; k < secs * 60; k++) {
            G.step(1 / 60, true);
            G.player.inv = 1e9;
            if (k % 600 === 0) await null;
          }
          const d = Math.hypot(e.pos.x - G.player.pos.x, e.pos.z - G.player.pos.z); // (a javelin thrower stops at throwing range on purpose: he only has to get within it)
          if (d > (kind === 'skirmisher' ? 16 : 6))
            bad.push(
              `${name}: ${kind} from ${x},${z} stuck at ${e.pos.x.toFixed(1)},${e.pos.z.toFixed(1)} (${d.toFixed(1)} m off)`,
            );
        }
      return bad;
    },
    [name, world, at, spawns, secs],
  );
const KINDS = ['raider', 'runner', 'bulwark', 'chief', 'clanchief', 'brute'],
  each = (pts) => KINDS.map((k) => [k, pts]);
const BREACH = [
    [-2.6, 29],
    [2.6, 36],
    [0, 32],
  ],
  EAST = [
    [22, -4],
    [26, -2],
    [24, -3],
    [26, -4],
    [22, -2],
  ];
let bad = [];
const ONLY = process.env.ONLY; // ONLY=front: just the frontier (and wash, hollow, tents, fore, halls)
if (!ONLY)
  for (const at of [
    [0, 6],
    [0, -7.1],
    [-12, 16],
    [12, -6],
    [-1.8, -6.8],
    [9, 9],
    [-13, -6],
    [6, -8.5],
    [0, -20],
  ])
    bad = bad.concat(
      await run(`camp, captain at ${at}`, { player: [0, 8, 0], corin: null }, at, each([...BREACH, ...EAST])),
    );
const WAY = [
  [8, 135.6],
  [13, 139.6],
  [-8, 135.6],
  [-13, 139.6],
  [-8.5, 137.5],
  [10, 137],
];
if (!ONLY)
  for (const at of [
    [0, 120],
    [-9, 112],
    [10, 128],
    [0, 110.5],
  ])
    bad = bad.concat(
      await run(`yard, captain at ${at}`, { site: 'way', sky: 'day', player: [0, 120, 0], corin: null }, at, each(WAY)),
    );
if (!ONLY || ONLY === 'fore')
  for (const at of [
    [-150, 71],
    [-158, 66],
    [-141, 50],
    [-150, 62],
    [-144, 55.5],
  ])
    bad = bad.concat(
      await run(`forecourt, captain at ${at}`, { site: 'fore', player: [-150, 60, 0], corin: null }, at, [
        [
          'glasssentry',
          [
            [-150.4, 44.8],
            [-149.6, 43.9],
          ],
        ],
      ]),
    );
// The rotunda of the halls: from the ways in to him, among what fell of the broken column and behind it.
if (!ONLY || ONLY === 'halls')
  for (const at of [
    [6.9, -33],
    [5.4, -31],
    [7.2, -35.9],
    [2, -34],
    [-6, -32],
  ])
    bad = bad.concat(
      await run(
        `rotunda, captain at ${at}`,
        { site: 'halls', player: [-110, -20, 0], corin: null },
        [-110 + at[0], at[1]],
        [
          [
            'glassguard',
            [
              [-101, -38],
              [-119.4, -38.4],
              [-110, -26],
              [-110, -49],
            ],
          ],
        ],
        20,
      ),
    );
// The frontier: open ground made of circles, with a riverbed that bends. From every place raiders get up out of the sand, to him anywhere on it.
const FR = [
  [17.5, -17],
  [28, -21],
  [28, -12],
  [30, -17],
  [32, -8],
  [36, -12],
  [46, -14],
  [48, -8],
  [44, -4],
  [42, -13],
  [50, -12],
  [38, -16],
  [34, -19],
  [44, -9],
  [41.5, -17.5],
  [-16.5, 19],
  [-27, 8],
  [-3, -1.5],
  [9, 70],
  [42, 38],
  [11.5, 39.5],
].map(([x, z]) => [260 + x, -160 + z]);
if (!ONLY || ONLY === 'front')
  for (const at of [
    [0, -40],
    [8, -17],
    [-15, 12],
    [18, 43],
    [-25, 10],
    [47, -10],
  ])
    bad = bad.concat(
      await run(
        `frontier, captain at ${at}`,
        { site: 'front', player: [260, -200, 0], corin: null },
        [260 + at[0], -160 + at[1]],
        [
          ['raider', FR],
          ['brute', FR],
          ['skirmisher', FR],
        ],
        75,
      ),
    ); // (75 s: a Breaker walks, and it is a long way)
// The wash (the lost caravan): a winding bed between banks, the plain at its south end and the caravan's bend at its north. From where they get up in the narrows and by the caravan.
const WS = [
  [-1.2, -23],
  [-2.2, -31],
  [6.4, 4.5],
  [8.4, 7.5],
  [-4.6, -9],
  [-2.4, -17.6],
  [3.0, 27],
].map(([x, z]) => [-330 + x, -120 + z]);
if (!ONLY || ONLY === 'wash')
  for (const at of [
    [0, -50],
    [-6.5, -14],
    [12, 17],
    [3, 27],
    [5, -2],
  ])
    bad = bad.concat(
      await run(
        `wash, captain at ${at}`,
        { site: 'wash', player: [-330, -170, 0], corin: null },
        [-330 + at[0], -120 + at[1]],
        [
          ['raider', WS],
          ['veiled', WS],
          ['skirmisher', WS],
          ['brute', WS],
        ],
        60,
      ),
    );
// The hollow (the tracks north): from round the door and up the tracks.
const HS = [
  [-9, -8],
  [10, 0],
  [0, -14],
  [-6, 9],
  [-11.7, -51.2],
  [-15.6, -71],
].map(([x, z]) => [300 + x, 200 + z]);
if (!ONLY || ONLY === 'hollow')
  for (const at of [
    [-15.6, -60.3],
    [-2.5, -39.4],
    [0, -25],
    [0, 2.9],
    [-8, 4],
  ])
    bad = bad.concat(
      await run(
        `hollow, captain at ${at}`,
        { site: 'hollow', player: [300, 140, 0], corin: null },
        [300 + at[0], 200 + at[1]],
        [
          ['veiled', HS],
          ['raider', HS],
          ['brute', HS],
        ],
        60,
      ),
    );
// The black tents: from the tents' mouths and about the bowl, to him anywhere in the bowl or up the gully.
const TS = [
  [-6.6, 9.4],
  [-3.4, 13.2],
  [3.6, 13.4],
  [7.2, 9.2],
  [0, 4],
  [8.4, -1.4],
  [-8.4, -1],
].map(([x, z]) => [-60 + x, 330 + z]);
if (!ONLY || ONLY === 'tents')
  for (const at of [
    [0.6, -8],
    [4.4, -1],
    [0, 6],
    [-7, 2],
    [1.2, -18],
  ])
    bad = bad.concat(
      await run(
        `tents, captain at ${at}`,
        { site: 'tents', player: [-60, 290, 0], corin: null },
        [-60 + at[0], 330 + at[1]],
        [
          ['raider', TS],
          ['clanchief', TS],
        ],
        60,
      ),
    );
console.log(bad.length ? bad.join('\n') : 'every spawn reaches the captain');
await browser.close();
server.close();
process.exit(bad.length ? 1 : 0);
