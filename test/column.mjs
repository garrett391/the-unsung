// Stills of the waystation's column and the muster, at real timing, without playing the fights: every foe that gets up is
// struck down at once (the muster's are brought to 1 hp, so they yield). A still at each new line, and every SHOTEVERY
// seconds of game time between (default 1.2). Taps through tapped lines after TAPWAIT seconds (default 1.6).
//   npm run build && node test/column.mjs            (test/shots/col-*.png; W=390 H=780 for a phone; FROM=muster for that only; ALL=1 for the waystation's raid too)
//   FROM=beacon: the beacon's scenes (stills only while it is a cutscene; stops at the picket)
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir, readdir, unlink } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = join(root, 'dist'),
  shots = join(root, 'test/shots');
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
await mkdir(shots, { recursive: true });
const W = +process.env.W || 960,
  H = +process.env.H || 560,
  tag = W < H ? 'colp-' : 'col-';
for (const f of await readdir(shots)) if (f.startsWith(tag)) await unlink(join(shots, f));
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await (await browser.newContext({ viewport: { width: W, height: H }, hasTouch: W < H })).newPage();
page.on('pageerror', (e) => console.log('PAGE ERROR', e.stack || e.message));
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/?gfx=high`);
await page.waitForTimeout(800);
const from = process.env.FROM || 'waystation';
await page.evaluate((from) => {
  G.manual = true;
  G.auto = false;
  document.getElementById('title').style.display = 'none';
  document.getElementById('hud').style.visibility = 'visible';
  G.running = true;
  G.player.setVisible(true);
  G.seenWay = true;
  G.taughtWay = true;
  G.runFrom(G.STAGES.findIndex((s) => s.name === from));
}, from);
const EVERY = +process.env.SHOTEVERY || 1.2,
  TAP = +process.env.TAPWAIT || 1.6;
let n = 0,
  taps = 0,
  says = 0;
const shot = (name) => page.screenshot({ path: join(shots, `${tag}${String(n++).padStart(3, '0')}-${name}.png`) });
for (let sec = 0; sec < 900;) {
  const r = await page.evaluate(
    async ({ EVERY, TAP }) => {
      const st = () => G.STAGES[G.stage].name;
      const s0 = st();
      let line = G.ui._full,
        out = {};
      for (let i = 0; i < EVERY * 60; i++) {
        for (const e of G.enemies)
          if (!e.dead && !e.gone && e.root.visible && !G.freezeAI) {
            if (e.spare) e.hp = 1;
            else {
              e.hp = 0;
              e.die();
            }
          }
        if (G.player.controlEnabled) G.player.hp = 100;
        if (G.talking && G.ui.lineDone) {
          window.tapT ??= G.time;
          if (G.time - window.tapT > TAP) {
            G.confirm = true;
            window.tapT = null;
            out.tap = (out.tap || 0) + 1;
          }
        } else window.tapT = null;
        G.step(1 / 60, true);
        for (let k = 0; k < 24; k++) await null;
        if (G.ui._full !== line && document.getElementById('dlg').style.display === 'block') {
          out.line = G.ui._full;
          out.wait = document.getElementById('dlg').classList.contains('wait');
          out.t = i / 60;
          break;
        }
        if (st() !== s0) {
          out.stage = st();
          break;
        }
      }
      out.show = st() === 'beacon' ? G.cinematic : st() !== 'waystation' || G.extras.length > 5;
      if (out.show) G.step(1 / 60);
      out.name = st();
      return out;
    },
    { EVERY, TAP },
  );
  sec += r.t ?? EVERY;
  taps += r.tap || 0;
  if (r.line) {
    if (r.wait) console.log('TAP ', r.line);
    else {
      says++;
      console.log('pass', r.line);
    }
    await page.evaluate(async () => {
      for (let i = 0; i < 50; i++) {
        G.step(1 / 60, true);
        for (let k = 0; k < 24; k++) await null;
      }
      G.step(1 / 60);
    });
  }
  if (r.show || r.line) await shot((r.line ? (r.wait ? 'T-' : 'S-') : '') + r.name);
  if (r.stage === 'patrol' || r.stage === 'picket' || (r.stage && process.env.ONE)) break;
}
console.log(`taps on lines: ${taps}`);
await browser.close();
server.close();
