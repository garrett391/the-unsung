// A phone turned on its side and back, in the browser and as a web app from the Home Screen (src/ui/viewport.js): after each
// turn the page is at 0, 0, the picture is as large as the window, and every button on the title is found where it is drawn.
// Headless Chromium has none of WebKit's faults with a turned web app, so this says only that the guard does no harm and
// does its work; the fault itself is seen on an iPhone alone.
//   npm run build && node test/turn.mjs   (writes test/shots/turn-*.png)
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = join(root, 'dist'),
  shots = join(root, 'test/shots');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg' };
const server = http
  .createServer(async (q, s) => {
    try {
      const at = q.url.split('?')[0],
        f = join(dist, at === '/' ? 'index.html' : at);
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
const url = `http://localhost:${server.address().port}/?view`,
  fail = [];
const UP = { width: 390, height: 780 },
  SIDE = { width: 780, height: 390 };
for (const app of [false, true]) {
  const tag = app ? 'app' : 'web',
    page = await (await browser.newContext({ viewport: UP, hasTouch: true, isMobile: true })).newPage();
  page.on('pageerror', (e) => fail.push(`${tag}: ${e.message}`));
  await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
  if (app) await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => !document.getElementById('title').classList.contains('loading'), null, {
    timeout: 180000,
  });
  await page.touchscreen.tap(195, 300);
  await page.waitForTimeout(900);
  const metas = new Set();
  let last = '';
  for (const [name, vp] of [
    ['side', SIDE],
    ['up', UP],
    ['side2', SIDE],
  ]) {
    await page.setViewportSize(vp);
    await page.evaluate(() => {
      dispatchEvent(new Event('orientationchange'));
      screen.orientation.dispatchEvent(new Event('change'));
    });
    await page.waitForTimeout(1300);
    const got = await page.evaluate(() => {
      const c = document.getElementById('c'),
        missed = [];
      for (const b of document.querySelectorAll('#title button, #touch button')) {
        const r = b.getBoundingClientRect();
        if (!r.width || getComputedStyle(b).pointerEvents === 'none' || +getComputedStyle(b).opacity === 0) continue;
        if (r.bottom < 0 || r.top > innerHeight) continue;
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (at !== b && !b.contains(at)) missed.push(b.id || b.textContent.trim());
      }
      return {
        missed,
        scroll: [scrollX, scrollY],
        win: [innerWidth, innerHeight],
        css: [c.clientWidth, c.clientHeight],
        asp: c.width / c.height,
        meta: document.querySelector('meta[name=viewport]').content,
      };
    });
    metas.add(got.meta);
    last = got.meta;
    const say = (what) => fail.push(`${tag} ${name}: ${what}`);
    if (got.missed.length) say(`not found where drawn: ${got.missed.join(', ')}`);
    if (got.scroll[0] || got.scroll[1]) say(`scrolled ${got.scroll}`);
    if (got.win[0] !== vp.width || got.css[0] !== vp.width || got.css[1] !== vp.height) say(`picture ${got.css}`);
    if (Math.abs(got.asp - vp.width / vp.height) > 0.02) say(`drawn at ${got.asp.toFixed(2)}`);
    await page.screenshot({ path: join(shots, `turn-${tag}-${name}.png`) });
  }
  if (app && (metas.size < 2 || !last.includes('viewport-fit'))) fail.push('app: the viewport was not declared afresh');
  if (!app && metas.size > 1) fail.push('web: the viewport was touched in a browser');
  await page.close();
}
await browser.close();
server.close();
console.log(fail.length ? fail.join('\n') : 'turn: all as it should be');
process.exit(fail.length ? 1 : 0);
