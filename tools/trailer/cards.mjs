// The trailer's cards, shot from the game's own page so that they have its typeface and its title screen:
// trailer/cards/title.png (the title, with where to play it in place of its buttons) and one card a line of CARDS.
//   npm run build && node tools/trailer/cards.mjs
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..'),
  dist = join(root, 'dist'),
  out = join(root, 'trailer/cards');
export const CARDS = {
  saved: 'He saved the realm.',
  nobody: 'No one remembers.',
  songs: 'There were no songs. No celebrations.',
  again: 'Now it must be saved again.',
};
const WHERE = 'garrett391.github.io/the-unsung',
  LINE = 'Play it free in your browser';
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css' };
const server = http
  .createServer(async (q, s) => {
    try {
      const u = decodeURIComponent(q.url.split('?')[0]),
        f = join(dist, u === '/' ? 'index.html' : u);
      s.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
      s.end(await readFile(f));
    } catch {
      if (!s.headersSent) s.writeHead(404);
      s.end();
    }
  })
  .listen(0);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await (
  await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 })
).newPage();
await page.route('**/music/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/?gfx=ultra`);
await page.waitForTimeout(3000);
await page.evaluate(() => document.fonts.ready);
// the title as the game shows it, and under it where it is played
await page.evaluate(
  ([line, where]) => {
    const t = document.getElementById('title');
    t.classList.remove('loading', 'wake');
    for (const id of ['tmenu', 'tload']) document.getElementById(id).style.display = 'none';
    const add = (text, css) => {
      const p = document.createElement('p');
      p.textContent = text;
      p.style.cssText = css;
      t.appendChild(p);
    };
    add(line, 'margin-top:36px;font-size:30px;font-style:italic;letter-spacing:.06em;opacity:.92');
    add(where, 'margin-top:20px;font-size:23px;font-weight:700;letter-spacing:.2em;text-indent:.2em;color:#e9c15a');
  },
  [LINE, WHERE],
);
await page.waitForTimeout(600);
await page.screenshot({ path: join(out, 'title.png') });
// the words between, on the black of the game's own cards
for (const [name, text] of Object.entries(CARDS)) {
  await page.evaluate((text) => {
    let c = document.getElementById('tcard');
    if (!c) {
      c = document.createElement('div');
      c.id = 'tcard';
      c.style.cssText =
        'position:fixed;inset:0;z-index:99999;background:#05060c;display:flex;align-items:center;justify-content:center;' +
        'font:500 62px "Cormorant Garamond",Georgia,serif;letter-spacing:.08em;color:#efe6d2';
      document.body.appendChild(c);
    }
    c.textContent = text;
  }, text);
  await page.waitForTimeout(200);
  await page.screenshot({ path: join(out, name + '.png') });
}
await browser.close();
server.close();
