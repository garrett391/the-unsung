// The CHARACTERS switch in Trials (src/ui/people.js): from the new people to the old and back, on a desktop and on a phone, from the
// title's More and from the pause menu. The page asked for is the page that opens (after a reload too), the save and the settings are the
// same in both, nothing is missing, and only one game is loaded at a time. Run after a build: node test/people.mjs (DIST for another;
// `desktop` or `phone` after it for one of them: without a graphics card the two are quicker as two runs).
// Shots: test/shots/people-*.png
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = process.env.DIST || join(root, 'dist'),
  out = join(root, 'test/shots'),
  TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mp3': 'audio/mpeg' };
let bad = 0;
const check = (what, ok) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
};
await mkdir(out, { recursive: true });
// (served from a folder, as it is on GitHub Pages)
const server = createServer(async (q, r) => {
  const p = q.url.split('?')[0].replace(/^\/game\//, '/');
  try {
    const f = join(dist, p === '/' ? 'index.html' : p),
      b = await readFile(f);
    r.writeHead(200, { 'content-type': TYPE[extname(f)] || 'application/octet-stream' }).end(b);
  } catch (_) {
    r.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, done));
const url = `http://localhost:${server.address().port}/game/`;
const browser = await chromium.launch({
  executablePath: process.env.CHROME,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

const run = async (dev, viewport, hasTouch) => {
  const page = await (
      await browser.newContext({ viewport, hasTouch, isMobile: hasTouch, deviceScaleFactor: hasTouch ? 2 : 1 })
    ).newPage(),
    errors = [];
  let scripts = [];
  page.setDefaultTimeout(90000);
  await page.route(
    (u) => !u.href.startsWith(url),
    (r) => r.abort(),
  ); // (the font: not waited for)
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400 && r.url().startsWith(url)) errors.push(`${r.status()} ${r.url()}`);
    if (r.url().startsWith(url) && /\.js$/.test(r.url())) scripts.push(r.url().slice(url.length));
  });
  const tap = (id) => (hasTouch ? page.tap(id) : page.click(id)),
    up = () =>
      page.waitForFunction(() => window.G?.ui && !document.querySelector('#title.loading'), null, { timeout: 60000 }),
    at = () => page.url().slice(url.length),
    says = () => page.textContent('#ppeople'),
    // the click leaves the page: wait for the other one to be up
    over = async (to) => {
      scripts = [];
      await Promise.all([page.waitForURL(url + to), tap('#ppeople')]);
      await up();
    },
    shot = (n) => page.screenshot({ path: join(out, `people-${dev}-${n}.png`) });

  await page.goto(url);
  await up();
  check(`${dev}: it opens on the new people`, at() === '' && (await says()) === 'CHARACTERS: NEW');
  check(`${dev}: the captain's old switch is gone`, !(await page.$('#pmodel')));
  await page.evaluate(() => {
    localStorage.setItem('the-unsung.checkpoint', 'caravan');
    localStorage.setItem('unsung.blood', 'off');
    localStorage.setItem('the-unsung.gfx', '"low"'); // (quicker to draw here)
  });
  await page.reload();
  await up();
  await tap('#tmore');
  await tap('#ptrial summary');
  await page.waitForTimeout(300);
  await shot('1-title-new');
  await over('classic.html');
  check(`${dev}: the switch goes to the old people`, (await says()) === 'CHARACTERS: OLD');
  check(`${dev}: only the old game is loaded (${scripts})`, scripts.length === 1 && scripts[0].startsWith('classic/'));
  const kept = () => page.evaluate(() => [G.opts.blood, document.querySelector('#tcname').textContent]),
    old = await kept();
  check(`${dev}: the settings and the save go with it (${old})`, old[0] === false && !!old[1]);
  await page.goto(url);
  await page.waitForURL(url + 'classic.html');
  await up();
  check(
    `${dev}: opened again at the game's own address, it is still the old people`,
    (await says()) === 'CHARACTERS: OLD',
  );

  // CONTINUE, and back from the pause menu of a running game
  const play = async (n) => {
    await tap('#tcont');
    await tap('#tgo');
    await page
      .waitForFunction(() => G.running && G.stage?.name === 'caravan', null, { timeout: 60000 })
      .catch(() => {});
    await page.waitForTimeout(6000);
    check(`${dev}: CONTINUE plays the ${n} people's caravan`, await page.evaluate(() => G.running));
    await shot(`${n === 'old' ? 2 : 4}-plays-${n}`);
    await page.evaluate(() => G.pause(true));
    await tap('#ptrial summary');
    await page.waitForTimeout(300);
    await page.locator('#ppeople').scrollIntoViewIfNeeded();
    await shot(`${n === 'old' ? 3 : 5}-pause-${n}`);
  };
  await play('old');
  await over('');
  check(`${dev}: and back to the new people from the pause menu`, (await says()) === 'CHARACTERS: NEW');
  check(`${dev}: only the new game is loaded (${scripts})`, scripts.length === 1 && scripts[0].startsWith('assets/'));
  check(`${dev}: with the same save`, String(await kept()) === String(old));
  await play('new');
  await page.goto(url + '?dev');
  await up();
  await tap('#tmore');
  await tap('#ptrial summary');
  await over('classic.html?dev');
  check(`${dev}: what is in the address goes along`, (await says()) === 'CHARACTERS: OLD');
  await page.evaluate(() => localStorage.clear());
  await page.goto(url + 'classic.html');
  await page.waitForURL(url);
  await up();
  check(`${dev}: the old page by itself, not asked for, gives the new`, (await says()) === 'CHARACTERS: NEW');
  check(`${dev}: no errors, nothing missing ${errors.join('; ')}`, !errors.length);
};
const only = process.argv[2];
if (only !== 'phone') await run('desktop', { width: 1280, height: 720 }, false);
if (only !== 'desktop') await run('phone', { width: 390, height: 780 }, true);
await browser.close();
server.close();
console.log(bad ? `${bad} FAILED` : 'all well');
process.exit(bad ? 1 : 0);
