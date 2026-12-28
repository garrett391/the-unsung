// Three moments of the waystation at real timing, each by the scene's own camera and from close by, from the side:
//   dead     the gate's guard, cut down, then lying there (does he lie on the ground, or in it?)
//   hands    the raider standing over the yard hand with the rope, "Hands.", up to the kick (does he look at him?)
//   arrest   the soldiers coming to the yard hand's sides, "Put it down.", and taking him (is a blade in anybody?)
//   recall   the duel after the sword is in his hand, played by the keys: the roll's tip as it begins, a roll each way (`WAYS`,
//            of back, left, right, fore, and late: the tip let go by and the blade taken first), the heavy blow's tip after it, the blow. Says how long each took to come, and fails if
//            a tip did not come, the blade found him after his roll, the blow could not reach, or text was left standing.
//            `RETRY=1`: the same after he has died in it once (it begins with the sword in his hand). `HZ=30`: at half the frames.
//   npm run build && node test/yard.mjs        (test/shots/yard-*.png; W=390 H=780 for a phone)
// `ONLY`: dead, hands, sword (he takes the dead man's), retry (that fight begun again), arrest or recall (each by itself is quicker: run three side by side). `TAG=was` and `DIST` for another build of the game.
// The fights are ended for him.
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
  ONLY = (process.env.ONLY || 'dead,hands,sword,retry,arrest,recall').split(','),
  tag = (W < H ? 'yardp-' : 'yard-') + (process.env.TAG ? process.env.TAG + '-' : '');
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await (await browser.newContext({ viewport: { width: W, height: H }, hasTouch: W < H })).newPage();
let bad = 0;
page.on('pageerror', (e) => {
  bad++;
  console.log('PAGE ERROR', e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/?gfx=high`);
await page.waitForTimeout(800);
// steps on for up to `sec` seconds of play, or until `js` holds; whoever he has to fight is struck down on the way
const steps = (sec, js) =>
  page.evaluate(
    async ({ sec, js }) => {
      const f = js ? new Function('P', 'X', 'return ' + js) : null;
      for (let i = 0; i < sec * 60; i++) {
        if (f && f(G.player, G.extras)) return true;
        if (G.talking && G.ui.lineDone) G.confirm = true;
        if (G.player.controlEnabled && !G.cinematic && !G.freezeAI) {
          G.player.inv = 1;
          for (const e of [...G.enemies])
            if (!e.dead && !e.hold && i % 30 === 0)
              e.takeHit({ dmg: 999, heavy: true, poise: 9, stop: 0 }, G.player, 999);
        }
        G.step(1 / 60, true);
        for (let k = 0; k < 24; k++) await null;
      }
      return !f;
    },
    { sec, js },
  );
const save = (name) => page.screenshot({ path: join(shots, `${tag}${name}.png`) });
const shot = async (name) => {
  await page.evaluate(() => G.step(1 / 600));
  await save(name);
};
// a look from beside somebody: `who` in the page's words, the camera `at` and what it looks at `to`, both [left, up, ahead] of him
const beside = async (name, who, at, to) => {
  await page.evaluate(
    ({ who, at, to }) => {
      const c = new Function('P', 'X', 'return ' + who)(G.player, G.extras),
        s = Math.sin(c.face),
        q = Math.cos(c.face),
        w = ([l, y, a]) => [c.pos.x + q * l + s * a, c.pos.y + y, c.pos.z - s * l + q * a];
      G.step(1 / 600, true);
      G.camera.position.set(...w(at));
      G.camera.lookAt(...w(to));
      G.camera.updateMatrixWorld();
      G.renderer.render(G.scene, G.camera);
    },
    { who, at, to },
  );
  await save(name);
};
const start = (o) =>
  page.evaluate((o) => {
    G.manual = true;
    G.auto = false;
    document.getElementById('title').style.display = 'none';
    document.getElementById('hud').style.visibility = 'visible';
    G.running = true;
    G.player.setVisible(true);
    Object.assign(G, o);
    G.runFrom(G.STAGES.findIndex((s) => s.name === 'waystation'));
  }, o);
const must = async (what, p) => {
  if (!(await p)) {
    bad++;
    console.log('NEVER CAME: ' + what);
  }
};
const says = (s) => `document.getElementById('hud').parentNode.textContent.includes(${JSON.stringify(s)})`;
if (ONLY.includes('dead') || ONLY.includes('hands')) {
  await start({ seenWay: false });
  await must('the guard cut down', steps(60, 'X[0] && X[0].dead'));
  if (ONLY.includes('dead')) {
    for (const t of [0.3, 0.6, 0.9]) {
      await steps(0.3);
      await shot(`dead-falls-${t}`);
      await beside(`dead-falls-side-${t}`, 'X[0]', [2.6, 0.7, 0.6], [0, 0.4, 0.4]);
    }
    await steps(1.2);
    await beside('dead-left', 'X[0]', [2.2, 0.35, 0.2], [0, 0.1, 0.2]);
    await beside('dead-right', 'X[0]', [-2.2, 0.35, 0.2], [0, 0.1, 0.2]);
    await beside('dead-head', 'X[0]', [0.6, 0.6, 2.6], [0, 0.1, 0.4]);
    await beside('dead-above', 'X[0]', [0.3, 3.2, 0.1], [0, 0, 0.3]);
  }
  if (ONLY.includes('hands')) {
    await must('the man with the rope before him', steps(90, `P.state === 'cine' && P.lookP > 0.2`));
    for (let i = 0; i < 30; i++) {
      await shot(`hands-${String(i).padStart(2, '0')}`);
      await steps(0.4);
    }
    await must('play handed over', steps(30, 'P.controlEnabled'));
    await shot('hands-z-play');
  }
}
if (ONLY.includes('sword')) {
  await start({ seenWay: false });
  await must('the one with the rope kicked down', steps(150, `G.enemies.some((e) => e.state === 'down' && !e.dead)`));
  for (let i = 0; i < 24; i++) {
    await steps(0.35);
    await shot(`sword-${String(i).padStart(2, '0')}`);
    if (await page.evaluate(() => G.player.controlEnabled && !G.cinematic)) break;
  } // (to the moment play is handed over: the walk out into the yard is the end of it)
  await beside('sword-z-above', 'X[0]', [0.3, 3.2, 0.1], [0, 0, 0.3]);
}
if (ONLY.includes('retry')) {
  await start({ seenWay: true });
  await steps(1.2);
  await shot('retry');
  await beside('retry-side', 'X[0]', [2.6, 0.9, 0.9], [0, 0.3, 0.9]);
  await beside('retry-above', 'X[0]', [0.3, 3.8, 0.9], [0, 0, 0.9]);
}
if (ONLY.includes('arrest')) {
  await start({ seenWay: true, taughtWay: true });
  await must('the soldiers closing in', steps(400, says("you've run from somewhere")));
  const near = `X.filter((e) => e !== X[0] && Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) < 2.2 && e.watch === P).length > 1`;
  await must('the soldiers at his sides', steps(40, near));
  const his = `X.filter((e) => e !== X[0] && e.rig.scabbard && Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) < 2.2)[0]`; // (one of the two: his scabbard, from in front)
  for (let i = 0; i < 18; i++) {
    const n = String(i).padStart(2, '0');
    await shot(`arrest-${n}`);
    if (i % 3 === 0 || i > 14) {
      await beside(`arrest-front-${n}`, 'P', [0.5, 1.9, 2.9], [0, 1.0, 0]);
      await beside(`arrest-above-${n}`, 'P', [0, 4.2, 0.9], [0, 1.0, 0.1]);
      if (i > 11) await beside(`arrest-hip-${n}`, his, [0.25, 1.15, 1.25], [0.15, 0.95, 0]);
    }
    if (await page.evaluate(() => G.stageName && G.stageName !== 'waystation')) break;
    await steps(i < 11 ? 0.9 : 0.3);
  }
}
if (ONLY.includes('recall')) {
  const KEY = { back: 'KeyS', left: 'KeyA', right: 'KeyD', fore: 'KeyW', late: 'KeyA' },
    HZ = +process.env.HZ || 60;
  // steps on as it is played (nobody struck down for him), until `js` holds: how many seconds of the clock on the wall it took, or -1
  const on = (sec, js) =>
    page.evaluate(
      async ({ sec, js, HZ }) => {
        const f = new Function('P', 'E', 'return ' + js);
        for (let i = 0; i < sec * HZ; i++) {
          if (f(G.player, G.enemies)) return i / HZ;
          if (G.talking && G.ui.lineDone) G.confirm = true;
          G.step(1 / HZ, true);
          for (let k = 0; k < 24; k++) await null;
        }
        return -1;
      },
      { sec, js, HZ },
    );
  const state = () =>
    page.evaluate(() => {
      const P = G.player,
        e = G.enemies.find((x) => !x.hold && !x.dead) || G.enemies[0];
      return {
        d: +P.dist(e).toFixed(2),
        hp: P.hp,
        foe: e.state,
        him: P.state,
        hint: document.getElementById('hint').style.opacity > 0 ? document.getElementById('hint').textContent : '',
        banner:
          +document.getElementById('banner').style.opacity > 0 ? document.getElementById('banner').textContent : '',
        obj: document.getElementById('obj').style.opacity > 0 ? document.getElementById('obj').textContent : '',
      };
    });
  const wrong = (what) => {
    bad++;
    console.log('WRONG: ' + what);
  };
  for (const way of (process.env.WAYS || 'back,left,right,fore').split(',')) {
    await start({ seenWay: !!process.env.RETRY, taughtWay: false });
    await must('the sword in his hand and play handed over', steps(200, 'G.wantRoll && P.controlEnabled'));
    console.log(
      `  ${way}: play begins with him at ` +
        (await page.evaluate(() => {
          const e = G.enemies.find((x) => !x.hold && !x.dead) || G.enemies[0],
            f = (c) => `${c.pos.x.toFixed(1)}, ${(c.pos.z - 120).toFixed(1)}`;
          return `${f(G.player)} and the raider at ${f(e)}`;
        })),
    );
    const hp = (await state()).hp;
    await shot(`recall-${way}-0-begins`);
    const tTip = await on(8, 'G.focus');
    const a = await state();
    if (tTip < 0) wrong(`${way}: the roll's tip never came`);
    await on(1.0, 'false');
    await shot(`recall-${way}-1-roll-tip`);
    if (way === 'late') {
      await on(7, 'false');
      await shot(`recall-${way}-1b-struck`);
    }
    let went = -1;
    for (let i = 0; i < 12 && went < 0; i++) {
      const was = await state();
      await page.evaluate((k) => {
        G.keys[k] = true;
        G.press('d');
      }, KEY[way]);
      went = await on(0.25, `P.state === 'roll'`);
      if (went < 0)
        console.log(`  ${way}: Dodge pressed and no roll (he was in '${was.him}', the raider in '${was.foe}')`);
    } // (pressed again if he was being struck as it was pressed)
    if (went < 0) wrong(`${way}: he did not roll`);
    await on(0.2, 'false');
    await page.evaluate((k) => (G.keys[k] = false), KEY[way]);
    await shot(`recall-${way}-2-rolling`);
    const tHeavy = await on(6, 'G.focus');
    const b = await state();
    if (tHeavy < 0) wrong(`${way}: the heavy blow's tip never came`);
    if (b.hp < hp && way !== 'late') wrong(`${way}: the blade found him (${hp} to ${b.hp})`);
    await on(1.0, 'false');
    await shot(`recall-${way}-3-heavy-tip`);
    console.log(
      `  ${way}: at the heavy blow's tip he is at ` +
        (await page.evaluate(() => {
          const e = G.player.lock || G.enemies.find((x) => !x.hold && !x.dead) || G.enemies[0],
            c = G.camera.position,
            f = (v) => `${v.x.toFixed(1)}, ${(v.z - 120).toFixed(1)}`;
          return `${f(G.player.pos)}, the raider at ${f(e.pos)}, the camera at ${f(c)}, ${c.y.toFixed(1)} up`;
        })),
    ); // (to see where the play camera has gone: it goes round the well house)
    await page.evaluate(() => {
      G.keys.KeyK = true;
      G.press('h');
    });
    if ((await on(2, `P.state === 'wind'`)) < 0) wrong(`${way}: he did not wind up`);
    await on(+process.env.HELD || 0.5, 'false');
    await shot(`recall-${way}-4-wound-up`);
    await page.evaluate(() => (G.keys.KeyK = false));
    const tDone = await on(4, 'G.taughtWay');
    if (tDone < 0) wrong(`${way}: the blow did not reach him`);
    await on(0.25, 'false');
    await shot(`recall-${way}-5-lands`);
    const c = await state();
    await on(2.0, 'false');
    await shot(`recall-${way}-6-after`);
    const z = await state();
    if (c.hint || z.hint) wrong(`${way}: a hint left standing: ${c.hint || z.hint}`);
    if (b.banner || c.banner) wrong(`${way}: a banner: ${b.banner || c.banner}`);
    console.log(
      `${way}: roll's tip ${tTip.toFixed(2)} s after play began, the raider ${a.d} m off (${a.foe}); heavy blow's tip ${(tHeavy + 0.2).toFixed(2)} s after the roll, ${b.d} m off (${b.foe}); done ${tDone.toFixed(2)} s after letting go; then "${z.obj}"`,
    );
  }
}
await browser.close();
server.close();
console.log(bad ? `${bad} WRONG` : 'all came');
process.exit(bad ? 1 : 0);
