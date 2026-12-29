// Quitting to the title (G.toTitle, src/main.js) without the page being loaded again: from the middle of a chapter, by the button of the
// pause menu, and at the end of the book. The title after it must be the title of a page just opened: the same picture, the same state in
// `G` and on the page, nothing left in the scene, and what it offers must be what was reached.
//   npm run build && node test/quit.mjs         (about a minute a third; writes test/shots/quit-*.png; W=390 H=780 for a phone held upright)
// FROM=<stage>,<stage> only from these (`<stage>:<beat>` waits for that beat, `<stage>:card` for a card on the screen, `waystation:held` for the guards at his arms, `end` is the end of
// the book). DIST=<folder> another build. It fails if anything differs, and says how long each took from the tap to the buttons.
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = process.env.DIST || join(root, 'dist'),
  shots = join(root, 'test/shots');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.mp3': 'audio/mpeg' };
const server = http
  .createServer(async (q, s) => {
    try {
      const p = q.url.split('?')[0],
        f = join(dist, p === '/' ? 'index.html' : p),
        body = await readFile(f);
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
const W = +process.env.W || 960,
  H = +process.env.H || 560,
  phone = W < H,
  tag = phone ? 'quitp' : 'quit';
const page = await (
  await browser.newContext({ viewport: { width: W, height: H }, hasTouch: phone, isMobile: phone })
).newPage();
const errors = [];
let loads = 0;
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log(e.stack || e.message);
});
page.on('load', () => loads++);
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
const need = (ok, what) => {
  if (!ok) {
    errors.push(what);
    console.log('  FAILED:', what);
  }
};
const titled = () =>
  page.waitForFunction(() => !document.getElementById('title').classList.contains('loading'), null, { timeout: 50000 });

// what the game is, in words: every plain value of `G`, who listens, what stands in the scene, what the page shows
const state = () =>
  page.evaluate(() => {
    const skip = new Set(['time', 'clock', 'rdt', 'runId', 'manual', 'auto', 'shake', 'hurt', 'focusK']),
      out = {};
    for (const [k, v] of Object.entries(G)) {
      if (skip.has(k)) continue;
      if (v === null || typeof v !== 'object') out['G.' + k] = typeof v === 'function' ? 'fn' : String(v);
      else if (Array.isArray(v)) out['G.' + k] = 'list of ' + v.length;
      else if (v instanceof Set) out['G.' + k] = 'set of ' + v.size;
    }
    out.scene = G.scene.children
      .filter((o) => o.visible)
      .map((o) => o.type + ':' + (o.name || o.children.length))
      .sort()
      .join(' ');
    out.children = G.scene.children.length;
    const L = G.level,
      f = G.scene.fog;
    out.light = [f.color.getHexString(), f.near, f.far, L.site, L.doorMode, L.doorU || 0, L.after].join(' ');
    out.director = [G.director.waiters.length, G.director.tweens.length, G.director.ticks.size].join(' ');
    out.player = ['state', 'controlEnabled', 'hp', 'calm', 'walk', 'lock', 'gait', 'fixed']
      .map((k) => k + '=' + G.player[k])
      .join(' ');
    for (const id of ['hud', 'touch', 'pause', 'title', 'chron', 'dlg', 'lbox', 'tmenu', 'tconf', 'tmorep', 'dev']) {
      const e = document.getElementById(id),
        c = getComputedStyle(e);
      out['#' + id] =
        c.display === 'none'
          ? 'none'
          : [c.display, c.visibility, c.pointerEvents, id === 'lbox' && e.className].join(' ');
    }
    out.held = [G.I.mx, G.I.my, G.I.block, G.I.heavy, G.I.touch].join(' ');
    return out;
  });
// the same moment of the title's drift each time, to lay one picture on another
const picture = async (name) => {
  await page.waitForTimeout(1800); // (the fade)
  await page.screenshot({ path: join(shots, `${tag}-${name}-menu.png`) });
  await page.evaluate(() => {
    document.getElementById('title').style.visibility = 'hidden'; // (what the menu offers is looked at apart)
    G.manual = true;
    G.cam.cine.t = 30;
    G.fx.sparks.clear?.();
    const t = G.time;
    G.time = 100;
    G.step(0.0001, true);
    G.time = t;
  });
  await page.waitForTimeout(300);
  const png = await page.locator('#c').screenshot({ path: join(shots, `${tag}-${name}.png`) });
  await page.evaluate(() => {
    G.manual = false;
    document.getElementById('title').style.visibility = '';
  });
  return png.toString('base64');
};
const apart = (a, b) =>
  page.evaluate(
    async ([a, b]) => {
      const px = async (s) => {
        const i = new Image();
        i.src = 'data:image/png;base64,' + s;
        await i.decode();
        const c = new OffscreenCanvas(i.width, i.height).getContext('2d');
        c.drawImage(i, 0, 0);
        return c.getImageData(0, 0, i.width, i.height).data;
      };
      const [p, q] = [await px(a), await px(b)];
      let n = 0;
      for (let i = 0; i < p.length; i += 4)
        if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 36) n++;
      return (400 * n) / p.length;
    },
    [a, b],
  );

const t0 = Date.now();
await page.goto(`http://localhost:${server.address().port}/`);
await titled();
console.log(`the page opened in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
const was = await state(),
  pic = await picture('0-opened');

const ALL =
  'forecourt:card,forecourt,halls,door,waystation,muster,patrol,beacon,picket,lesson,caravan,tents,tracks,end,waystation:held';
for (const from of (process.env.FROM || ALL).split(',')) {
  const [name, beat] = from.split(':'),
    end = name === 'end';
  // in: the chapter begun as CONTINUE begins it, and run on fast for a while, or as far as was asked
  await page.evaluate(
    ([name, end, held]) => {
      const k = G.STAGES.findIndex((s) => s.name === (end ? 'tracks' : name));
      localStorage.setItem('the-unsung.checkpoint', G.STAGES[k].name);
      if (end) G.seenTracks = 1;
      if (held) G.seenWay = G.taughtWay = true;
      G.begin(k);
    },
    [name, end, beat === 'held'],
  );
  let how = '';
  if (end) {
    // the last chapter's last scene is played by the playtest; here only what it ends with: the last card tapped, and the title
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      G.ui.chronOpen('Report', ['...'], '');
      G.finish();
    });
  } else if (beat === 'card') {
    await page.waitForFunction(() => getComputedStyle(document.getElementById('chron')).display === 'flex');
    await page.waitForTimeout(1500);
  } else {
    await page.waitForTimeout(700);
    how = await page.evaluate(async (beat) => {
      G.manual = G.auto = true;
      const t = performance.now();
      let n = 0;
      const held = beat === 'held',
        P = G.player;
      while (
        performance.now() - t < (held ? 40000 : 6000) &&
        n < 60 * (held ? 600 : 45) &&
        !(held ? P.fixed : beat && G.beat === beat)
      ) {
        P.inv = 9;
        if (held && P.controlEnabled && !G.cinematic && n % 30 === 0)
          for (const e of [...G.enemies])
            if (!e.dead && !e.hold) e.takeHit({ dmg: 999, heavy: true, poise: 9, stop: 0 }, P, 999);
        G.step(1 / 60, true);
        n++;
        for (let k = 0; k < 12; k++) await null;
        if (n % 60 === 0) await new Promise((r) => setTimeout(r));
      }
      G.manual = G.auto = false;
      return `${(n / 60).toFixed(0)} s in, at '${G.beat}', ${G.enemies.length} against him, ${G.extras.length + G.allies.length} others${P.fixed ? ', held' : ''}`;
    }, beat);
    await page.waitForTimeout(400);
  }
  // out: the button, as a player presses it
  const before = loads;
  if (!end) {
    await page.evaluate(() => G.pause(true));
    await page.waitForTimeout(150);
  }
  const took = await page.evaluate(async (end) => {
    const t = performance.now(),
      title = document.getElementById('title');
    if (end) G.toTitle();
    else document.getElementById('pquit').click();
    const at = getComputedStyle(title).display;
    while (title.classList.contains('loading') || G.running) await new Promise((r) => setTimeout(r, 5));
    return [performance.now() - t, at];
  }, end);
  console.log(`${from}: ${how}\n  back at the title in ${(took[0] / 1000).toFixed(2)} s`);
  need(took[1] === 'flex', 'the title is up as soon as the button is pressed');
  need(loads === before, 'the page was loaded again');
  const now = await state(),
    off = apart(pic, await picture(from.replace(':', '-')));
  for (const k of new Set([...Object.keys(was), ...Object.keys(now)]))
    if (was[k] !== now[k] && !/^G\.(seen|taught)/.test(k)) need(false, `${k}: '${was[k]}' on opening, '${now[k]}' now`);
  for (const k in now) if (/^G\.(seen|taught)/.test(k)) need(now[k] === 'false', `${k} is ${now[k]}`);
  need((await off) < 0.4, `the picture differs in ${(await off).toFixed(2)}% of its points`);
  // what it offers
  const menu = await page.evaluate(() => {
    const on = (id) => document.getElementById(id).style.display !== 'none';
    return [on('tcont'), on('tchaps'), document.getElementById('tcname').textContent];
  });
  if (end) need(!menu[0] && menu[1], 'after the end it offers the chapters, and nothing to continue');
  else if (!['forecourt', 'ascent'].includes(name)) need(menu[0] && !menu[1], 'it offers to continue'); // (the first stage, and the walk back up: no save of theirs)
  if (menu[0]) console.log(`  CONTINUE: ${menu[2]}`);
}
// and in again, by the title's own buttons: a new game, and out once more at once
await page.click('#tplay');
await page.waitForFunction(() => G.running, null, { timeout: 8000 });
await page.waitForTimeout(1200);
need(
  await page.evaluate(
    () =>
      getComputedStyle(document.getElementById('title')).display === 'none' && G.STAGES[G.stage].name === 'forecourt',
  ),
  'NEW GAME starts after a quit',
);
if (phone)
  need(
    await page.evaluate(() => G.I.touch && document.getElementById('touch').style.display === 'block'),
    'the buttons of a phone are there again',
  );
await page.screenshot({ path: join(shots, `${tag}-again.png`) });
await browser.close();
server.close();
console.log(errors.length ? `${errors.length} FAILED` : 'all right');
process.exit(errors.length ? 1 : 0);
