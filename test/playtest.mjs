// Headless playtest: a simple bot plays every stage and saves screenshots to test/shots/.
//   npm run build && npm test            (CHROME=/path/to/chrome if it is not at the default)
//   node test/playtest.mjs phone         (390x800 touch layout)
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = process.env.DIST || join(root, 'dist'),
  shots = join(root, 'test/shots');
const phone = process.argv[2] === 'phone',
  ORDER = [
    'forecourt',
    'halls',
    'door',
    'ascent',
    'road',
    'waystation',
    'muster',
    'patrol',
    'beacon',
    'picket',
    'lesson',
    'caravan',
    'tents',
    'tracks',
  ],
  only = process.env.FROM ? ORDER.indexOf(process.env.FROM) : 0,
  at = (n) => only <= ORDER.indexOf(n); // FROM=raid starts at that stage
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg' };
const server = http
  .createServer(async (q, s) => {
    try {
      const f = join(dist, q.url === '/' ? 'index.html' : q.url.split('?')[0]),
        d = await readFile(f);
      s.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
      s.end(d);
    } catch {
      s.writeHead(404);
      s.end();
    }
  })
  .listen(0);
const port = server.address().port;
await mkdir(shots, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
const page = await (
  await browser.newContext({
    viewport: phone ? { width: 390, height: 800 } : { width: 960, height: 560 },
    hasTouch: phone,
  })
).newPage();
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.stack || e.message);
  console.log('PAGE ERROR', (e.stack || e.message).slice(0, 600));
});
page.on('console', (m) => {
  if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text());
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${port}/`);
await page.waitForTimeout(800);
// MOVES=1 (node test/moves.mjs): the movement check. The probe (test/moves-probe.js) looks at everyone in view after every
// frame and notes jumps, walking in place, sliding, going backward or sideways, and snapped turns; the report is printed
// at the end and written to test/shots/moves.txt. It does not fail the run: a fight's notes are mostly not faults.
const MOVES = !!process.env.MOVES;
if (MOVES) await page.addScriptTag({ path: join(root, 'test/moves-probe.js') });
const movesReport = async ({ frames, notes }) => {
  const out = [
    `The movement check: ${frames} frames, ${notes.length} notes. Read the cutscene and quiet-play notes; a fight's are mostly fighting.`,
  ];
  const line = (n) =>
    `    ${n.kind.padEnd(9)} ${n.who.padEnd(16)} beat ${String(n.beat || '-').padEnd(10)} t ${String(n.t).padStart(7)}  ` +
    (n.secs ? `${n.secs} s` : n.m ? `${n.m} m` : `${n.rad} rad`) +
    `  at ${n.x}, ${n.z}`;
  for (const stage of ORDER) {
    const mine = notes.filter((n) => n.stage === stage);
    if (!mine.length) continue;
    const cine = mine.filter((n) => n.cine),
      quiet = mine.filter((n) => !n.cine && !n.fight),
      fight = mine.filter((n) => !n.cine && n.fight);
    out.push('', `${stage}: ${cine.length} in cutscenes, ${quiet.length} in quiet play, ${fight.length} in fights`);
    if (cine.length) out.push('  in cutscenes:', ...cine.map(line));
    if (quiet.length) out.push('  in quiet play:', ...quiet.map(line));
    if (fight.length) {
      const by = {};
      for (const n of fight) by[n.kind] = (by[n.kind] || 0) + 1;
      out.push(
        '  in fights: ' +
          Object.entries(by)
            .map(([k, v]) => `${v} ${k}`)
            .join(', '),
      );
    }
  }
  const text = out.join('\n') + '\n';
  await writeFile(join(shots, (phone ? 'phone-' : '') + 'moves.txt'), text);
  console.log(text);
};
// WEIGH=1 (node test/weigh.mjs): what the game asks of the graphics card, chapter by chapter (test/weigh-probe.js).
const WEIGH = !!process.env.WEIGH;
if (WEIGH) await page.addScriptTag({ path: join(root, 'test/weigh-probe.js') });
const weighReport = async (rows) => {
  const k = (n) => (n / 1000).toFixed(0).padStart(5) + 'k',
    mid = (a) => a.sort((x, y) => x - y)[a.length >> 1],
    out = [
      `What a frame asks of the graphics card${phone ? ', on a phone' : ''} (${rows.length} frames): draw calls and triangles, the usual and the worst; in brackets, people's share.`,
      'chapter      usual               worst',
    ];
  for (const stage of ORDER) {
    const r = rows.filter((x) => x.stage === stage);
    if (!r.length) continue;
    const top = r.reduce((a, b) => (b.calls > a.calls ? b : a)),
      big = r.reduce((a, b) => (b.tris > a.tris ? b : a));
    out.push(
      `${stage.padEnd(12)} ${String(mid(r.map((x) => x.calls))).padStart(5)} calls ${k(mid(r.map((x) => x.tris)))}` +
        `   ${String(top.calls).padStart(5)} calls (${top.people[0]}; ${top.seen} people, beat ${top.beat})` +
        `   ${k(big.tris)} triangles (${k(big.people[1]).trim()}; ${big.seen} people, beat ${big.beat})`,
    );
  }
  const text = out.join('\n') + '\n',
    tag = (phone ? 'phone-' : '') + 'weigh' + (process.env.TAG ? '-' + process.env.TAG : '');
  await writeFile(join(shots, tag + '.txt'), text);
  await writeFile(join(shots, tag + '.json'), JSON.stringify(rows));
  console.log(text);
};
// SWAPS=1 (node test/swaps.mjs): who changes his detail while he is looked at (test/swaps-probe.js). It takes no stills (STILLS=1: it does).
const SWAPS = !!process.env.SWAPS;
if (SWAPS) await page.addScriptTag({ path: join(root, 'test/swaps-probe.js') });
const swapsReport = async ({ frames, notes, shown }) => {
  const tag = (phone ? 'phone-' : '') + 'swaps' + (process.env.TAG ? '-' + process.env.TAG : ''),
    pct = (a) => a.map((n) => String(Math.round((100 * n) / (a[0] + a[1] + a[2] || 1))).padStart(3) + '%').join(' '),
    out = [
      `People changing their detail in view${phone ? ', on a phone' : ''}: ${frames} frames.`,
      'chapter      cutscenes: in shot, at a cut   play: in shot   selves in cutscenes (close near far)   in play',
    ];
  for (const stage of ORDER) {
    if (!shown[stage]) continue;
    const mine = notes.filter((n) => n.stage === stage),
      count = (cine, how) => String(mine.filter((n) => n.cine === cine && n.how === how).length).padStart(5);
    out.push(
      `${stage.padEnd(12)} ${count(true, 'in shot').padStart(18)}${count(true, 'at a cut').padStart(10)}` +
        `${count(false, 'in shot').padStart(16)}          ${pct(shown[stage].cine)}                      ${pct(shown[stage].play)}`,
    );
  }
  const text = out.join('\n') + '\n';
  await writeFile(join(shots, tag + '.txt'), text);
  await writeFile(join(shots, tag + '.json'), JSON.stringify({ notes, shown }));
  console.log(text);
};
const shot = (n) =>
  (SWAPS && !process.env.STILLS) ||
  page.screenshot({ timeout: 120000, path: join(shots, (phone ? 'phone-' : '') + n + '.png') });
await shot('00-title');

// Simulate `sec` seconds. The bot locks the nearest foe, closes in and swings; `god` keeps it alive.
// THOUGHTS=1: stop at every thought he has, shoot it as thought-<n>-<stage>, and go on (to see where each lands in its shot).
const THINK = !!process.env.THOUGHTS;
let thoughts = 0;
// CINE=<seconds>: a still every that many seconds of game time while a cutscene runs, as cine-<n>-<stage> (to check framing, e.g. on a phone)
const CINE = +process.env.CINE || 0;
let cines = 0;
// TALK=<seconds> (node test/talk.mjs): a still that often while a line is up, as talk-<stage>-<line>-<n>, with who says it and how far his
// head and hands go in it.
const TALK = +process.env.TALK || 0;
if (TALK) await page.evaluate((s) => (window.talkEvery = s), TALK);
if (TALK) await page.addScriptTag({ path: join(root, 'test/talk-probe.js') });
const play = async (sec, o = {}) => {
  for (;;) {
    const r = await play0(sec, o);
    if (r.cine) {
      sec -= r.t;
      await page.evaluate(() => G.step(1 / 60));
      await shot(`cine-${String(++cines).padStart(3, '0')}-${r.stage}`);
      continue;
    }
    if (r.talk) {
      sec -= r.t;
      await page.evaluate(() => G.step(1 / 600));
      await shot(`${process.env.TAG ? process.env.TAG + '-' : ''}talk-${r.stage}-${r.talk}`);
      continue;
    }
    if (!r.thought) return r;
    sec -= r.t;
    await page.evaluate(() => clearTimeout(G.ui._th));
    await play0(0.7, {});
    await page.waitForTimeout(800);
    await shot(`thought-${++thoughts}-${r.stage}`);
    console.log('thought', thoughts, r.stage, JSON.stringify(r.text));
    await page.evaluate(() => {
      const el = document.getElementById('thought');
      el.classList.remove('on');
      el.classList.add('out');
    });
  }
};
const play0 = (sec, o = {}) =>
  page.evaluate(
    async ({ sec, o, THINK, CINE }) => {
      const p = G.player;
      let f = 0;
      const th0 = G.thoughtAt;
      for (let i = 0; i < sec * 60; i++) {
        if (CINE && G.cinematic && (window.cineT = (window.cineT || 0) + 1 / 60) >= CINE) {
          window.cineT = 0;
          return { cine: true, t: i / 60, stage: G.STAGES[G.stage].name };
        }
        if (THINK && G.thoughtAt !== th0)
          return {
            thought: true,
            t: i / 60,
            stage: G.STAGES[G.stage].name,
            text: document.getElementById('thought').textContent,
          };
        if (window.talkProbe) {
          const talk = window.talkProbe.look();
          if (talk) return { talk, t: i / 60, stage: G.STAGES[G.stage].name };
        }
        if (o.bot && p.controlEnabled) {
          let foes = G.targets().filter(
            (e) => !e.dead && e.root.visible && (!o.home || Math.hypot(e.pos.x - o.home[0], e.pos.z - o.home[1]) < 8),
          );
          let e = null,
            bd = 1e9;
          if (foes.some((x) => !x.hold)) foes = foes.filter((x) => !x.hold); // (the ones in the fight first: one held back for a scene, up on the rocks or at a tent's mouth, after)
          for (const x of foes) {
            const d = p.dist(x);
            if (d < bd) {
              bd = d;
              e = x;
            }
          }
          if (e && bd > 20) {
            p.lock = null;
            G.cam.yaw = Math.atan2(e.pos.x - p.pos.x, e.pos.z - p.pos.z) + Math.PI;
            G.cam.manualT = 1e9;
            G.keys.KeyW = true;
          } // too far to lock: run at it
          else if (e) {
            p.lock = e;
            G.keys.KeyW = bd > 2.3;
            if (bd < 2.9 && f++ % 14 === 0) G.press(o.heavy && f % 3 === 0 ? 'h' : 'l');
          } else {
            G.keys.KeyW = false;
          }
          if (o.roll && e && f % 45 === 30) {
            G.keys.KeyW = true;
            G.press('d');
          } // with a direction held: a roll, not a step back (only a roll passes the waystation's lesson)
          if (o.home && !e && Math.hypot(p.pos.x - o.home[0], p.pos.z - o.home[1]) > 2) o.to = o.home;
          else if (o.home) o.to = null;
          if (o.to) {
            p.lock = null;
            const a = Math.atan2(o.to[0] - p.pos.x, o.to[1] - p.pos.z);
            G.cam.yaw = a + Math.PI;
            G.cam.manualT = 1e9;
            G.keys.KeyW = true;
          }
        }
        if (o.act && p.controlEnabled) eval(o.act); // a lesson's own bot (the drills that teach Corin): a snippet run every frame
        if (o.god) p.hp = 100;
        if (o.tap) G.confirm = true; // click through dialogue and cards at their real pace
        G.step(1 / 60, true);
        if (window.moveProbe) window.moveProbe.step(); // MOVES=1 (test/moves.mjs): the movement check looks at every frame
        if (window.weighProbe) window.weighProbe.step(); // WEIGH=1 (test/weigh.mjs)
        if (window.swapProbe) window.swapProbe.step(); // SWAPS=1 (test/swaps.mjs)
        for (let k = 0; k < 24; k++) await null; // let the stage script's awaits run
        if (o.until && eval(o.until)) break;
      }
      G.keys.KeyW = G.keys.KeyA = G.keys.KeyL = G.keys.KeyK = false;
      return {
        stage: G.STAGES[G.stage].name,
        hp: p.hp | 0,
        enemies: G.enemies.filter((e) => !e.dead).length,
        state: p.state,
        hold: G.hold && +G.hold.progress.toFixed(2),
        boss: G.boss && G.boss.hp | 0,
        pos: [p.pos.x.toFixed(1), p.pos.z.toFixed(1)],
        foes: G.enemies.map((e) => [e.kind, e.state, e.pos.x.toFixed(1), e.pos.z.toFixed(1)]).slice(0, 4),
      };
    },
    { sec, o, THINK, CINE },
  );
const finish = async () => {
  if (MOVES) await movesReport(await page.evaluate(() => window.moveProbe.report()));
  if (WEIGH) await weighReport(await page.evaluate(() => window.weighProbe.report()));
  if (TALK) for (const l of await page.evaluate(() => window.talkProbe.report())) console.log(l);
  if (SWAPS) await swapsReport(await page.evaluate(() => window.swapProbe.report()));
  console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no page errors');
  await browser.close();
  server.close();
  process.exit(errors.length ? 1 : 0);
};
const stopAt = async (...names) => {
  if (names.includes(process.env.TO)) await finish();
}; // TO=<stage> stops once that stage has been played
const stageIs = (n) => `G.STAGES[G.stage].name==='${n}'`;
const log = (label, r) => console.log(label.padEnd(18), JSON.stringify(r));

await page.evaluate(
  ([from, real]) => {
    G.manual = true;
    /* the game's own frame loop stops stepping: only play() advances it, so nothing happens during a screenshot */ G.auto =
      !real;
    if (from) {
      document.getElementById('title').style.display = 'none';
      document.getElementById('hud').style.visibility = 'visible';
      G.running = true;
      G.player.setVisible(true);
      G.runFrom(from);
    } else G.begin();
  },
  [
    only,
    [
      'halls',
      'door',
      'waystation',
      'muster',
      'patrol',
      'beacon',
      'picket',
      'lesson',
      'caravan',
      'tents',
      'tracks',
    ].includes(ORDER[only]) || !!process.env.REAL,
  ],
); // REAL=1: real timing whatever the stage (to look at a cutscene the bot normally skips through)
if (!only) {
  await play(0.3);
  await page.evaluate(() => {
    G.auto = false;
  }); // past the opening cards, then real timing through the prologue so the shots catch it
  await play(40, { tap: true, until: 'G.enemies.length>=3' });
  await play(1.2);
  await page.waitForTimeout(1300);
  await shot('0000a-a-fight-going-on');
  /* the fade is a CSS transition, on the real clock */ await play(10, { until: 'G.hitstop>0' });
  await shot('0000a2-first-blow'); // after the cards: a fight already going on inside the gate
  await play(1.3);
  await shot('0000a3-the-third');
  await play(8, { until: 'G.enemies.filter(e=>!e.dead).length<3&&G.hitstop>0' });
  await shot('0000a4-the-other');
  await play(30, { until: 'G.player.controlEnabled' });
  await play(0.3);
  await shot('0000b-forecourt');
  log('sentry', await play(60, { bot: true, god: true, until: 'G.taughtStrike' }));
  await shot('0000c-lesson');
  log('from the doors', await play(60, { bot: true, god: true, until: 'G.cinematic' }));
  await play(2.2);
  await shot('0000d-doors');
  log(
    'court cleared',
    await play(120, { bot: true, god: true, until: "document.getElementById('obj').textContent.startsWith('Go in')" }),
  );
  await shot('0000e-cleared');
  log('in', await play(40, { bot: true, god: true, to: [-150, 44.6], until: stageIs('halls') }));
}
if (at('halls')) {
  await play(3.2);
  await page.waitForTimeout(2500);
  await shot('000a-gallery');
  /* the fade is a CSS transition, on the real clock */ await play(30, { until: 'G.enemies[0].clip' });
  await play(1.1);
  await shot('000a2-finishing');
  await play(30, { until: 'G.player.controlEnabled' });
  await play(0.3);
  await shot('000b-gallery');
  log('first guard', await play(60, { bot: true, god: true, until: 'G.taughtDoor' }));
  await shot('000c-lesson');
  log('the knight', await play(90, { bot: true, god: true, until: 'G.cinematic' }));
  await play(3.2);
  await shot('000d-knight');
  await play(60, { tap: true, until: 'G.enemies.length>4' });
  await play(0.6);
  await shot('000e-knight-close');
  log('they come', await play(60, { tap: true, until: 'G.player.controlEnabled' }));
  await play(1.2);
  await page.waitForTimeout(1000);
  await shot('000f-they-come'); // (the wait lets the thought's CSS fade finish)
  log('rotunda', await play(180, { bot: true, god: true, heavy: true, until: 'G.player.pos.z<-34' }));
  await play(2.2);
  await shot('000g-rotunda');
  await play(8, { bot: true, god: true, heavy: true });
  await shot('000h-rotunda-fight');
  log(
    'waves',
    await play(300, {
      bot: true,
      god: true,
      heavy: true,
      until: "document.getElementById('obj').textContent.startsWith('Go down')",
    }),
  );
  log('the stair', await play(30, { bot: true, god: true, to: [-110, -48.5], until: 'G.boss' }));
  await play(1.5, { bot: true, god: true });
  await shot('000i-warden');
  log('cleared', await play(300, { bot: true, god: true, heavy: true, until: '!G.enemies.some(e=>!e.dead)' }));
  log('down', await play(40, { bot: true, god: true, to: [-110, -56.3], until: stageIs('door') }));
}
if (at('door')) {
  await play(3.4);
  await shot('00a-door');
  await play(30, { until: 'G.extras[0].dead' });
  await play(0.5);
  await shot('00a2-cut-down'); // the last of the many, on her knees before him, and cut down
  log('door opens', await play(30, { until: 'G.player.controlEnabled' }));
  await play(0.3);
  await shot('00b-usurper');
  log('usurper', await play(6, { bot: true, god: true, until: 'G.player.lock' }));
  await play(0.4);
  await shot('00b1-lesson'); // the lessons: the bot locks and strikes; he stands until it has
  log('unleashed', await play(20, { bot: true, god: true, until: "G.boss&&G.boss.state==='wind'" }));
  await play(0.9);
  await shot('00b2-swing');
  log('to his knees', await play(60, { bot: true, god: true, until: 'G.boss&&G.boss.hp<=1' }));
  await play(2.2);
  await shot('00b3-kneels');
  await play(60, { until: "G.player.state==='cine'" });
  await play(1.5);
  await shot('00b4-the-blow-raised');
  await play(60, { until: "G.enemies[0].state==='down'" });
  await play(0.5);
  await shot('00b5-the-blow');
  await play(2.6);
  await shot('00b6-done');
  await play(60, { until: 'G.player.calm' });
  await play(3.6);
  /* (he straightens over the body, then goes to the Door: a short way, if the fight ended before it) */ await shot(
    '00b7-walks-away',
  );
  await play(0.45);
  await shot('00b7b-walks-away');
  await play(60, { until: 'G.level.flare>0.15' });
  await play(1.2);
  await shot('00b8a-looks-round');
  await play(1.7);
  await shot('00b8b-looks-up');
  await play(60, { until: 'G.level.sealT>0.35' });
  await shot('00b8c-seal-breaks'); // the Door answers: the seal goes in front of him
  await play(60, { until: 'G.level.doorU>0.85' });
  await shot('00b8d-door-opens'); // the leaves draw apart
  await play(60, { until: 'G.enemies[0].eyeK>0.4' });
  await shot('00b8e-the-light-finds-him');
  await play(2.6);
  await shot('00b9-rises'); // its light goes down the hall to the body, and hauls him up
  log('round two', await play(60, { until: 'G.player.controlEnabled' }));
  await play(0.3);
  await page.waitForTimeout(1000);
  await shot('00b10-up-again');
  log('sealing', await play(240, { bot: true, god: true, home: [0, -25.5], until: 'G.cinematic' })); // he only stays down on the ward before the Door, so the bot fights there
  await play(0.5);
  await shot('00b11-reels');
  await play(0.45);
  await shot('00b11b-last-swing'); // he reels onto the ward and draws himself up for one more blow
  await play(10, { until: 'G.hitstop>0' });
  await shot('00b12-the-kick');
  await play(0.25);
  await shot('00b12b-the-kick'); // the heel lands (shot in the freeze)
  await play(0.4);
  await shot('00b13-flung');
  await play(10, { until: 'G.level.doorU<0.98' });
  await shot('00b14-hangs'); // back through the doorway, and he hangs there from his sword, its point in the stone
  await play(10, { until: 'G.level.doorU<0.1' });
  await shot('00b15-taken'); // the leaves have broken it, and he is gone
  await play(0.35);
  await shot('00b16-shut');
  await play(0.9);
  await shot('00c-sealing'); // the blood drawn off the floor into the glass
  await play(2.5);
  await shot('00d-sealed');
  await play(1.5);
  await shot('00d1-shut'); // one line from behind the glass
  await play(60, { until: "G.level.site==='fore'" });
  await play(1.6);
  await page.waitForTimeout(1800);
  await shot('00d2-the-court-as-it-was'); // a hard cut: the court above, whole
  await play(1.0);
  await shot('00d3-the-pieces');
  await play(0.5);
  await shot('00d3b-the-pieces');
  await play(3.5);
  await page.waitForTimeout(1800);
  await shot('00d4-whole');
  await page.evaluate(() => {
    G.auto = true;
  });
  log('sealed', await play(8, { until: stageIs('ascent') }));
  await page.evaluate(() => {
    G.auto = false;
  });
  await play(4);
  await page.waitForTimeout(4500);
  await shot('00e-after');
  await play(30, { until: 'G.player.controlEnabled' });
  await play(0.3);
  await shot('00f-after-descent');
  await play(30, { bot: true, to: [-110, -20], until: 'G.player.pos.z>-40' });
  await shot('00g-after-rotunda');
  await play(30, { bot: true, to: [-110, -20], until: 'G.player.pos.z>-26.8' });
  await play(0.8);
  await shot('00h-she-is-gone'); // (a thought by the column; no pan to it any more)
  await play(30, { until: 'G.player.controlEnabled' });
  await play(10, { bot: true, to: [-110, 0.5], until: 'G.player.pos.z>-8' });
  await shot('00i-after-gallery');
  log('out', await play(40, { bot: true, to: [-110, 0.5], until: "G.level.site==='fore'" }));
  await play(4);
  await page.waitForTimeout(4500);
  await shot('00j-the-court-after');
  await play(30, { until: 'G.player.controlEnabled' });
  await play(0.3);
  await shot('00k-the-court-after');
  await play(20, { bot: true, to: [-150, 78], until: 'G.player.pos.z>66' });
  await shot('00l-to-the-gate');
  await play(20, { bot: true, to: [-150, 78], until: "document.getElementById('dlg').style.display==='block'" });
  await play(0.8);
  await shot('00l2-the-watch-speaks');
  log('the gate', await play(40, { bot: true, to: [-150, 78], until: stageIs('road') }));
  log('road', await play(30, { tap: true, until: stageIs('waystation') }));
}
await stopAt('forecourt', 'halls', 'door', 'ascent', 'road'); // TO=door stops after the prologue
if (at('waystation')) {
  // real timing through the opening, so the shots catch it
  await play(4);
  await shot('0e-yard');
  await play(30, { until: 'G.enemies.length' });
  await play(1.7);
  await shot('0f-raiders');
  await play(30, { until: 'G.extras[0].dead' });
  await play(0.5);
  await shot('0g-guard-falls');
  await play(0.7);
  await shot('0g2-he-starts-back');
  await play(30, { until: "(G.ui._full||'').includes('Leave')" });
  await play(0.3);
  await shot('0g3-leave-him'); // the one who killed the guard has his blade up over the yard hand
  await play(2.0);
  await play(2.6);
  await shot('0g3b-drover-sees'); // over the drover's back, crouched by the cart's shafts
  await play(1.9);
  await shot('0g3c-drover-goes');
  await play(30, { tap: true, until: "(G.ui._full||'').includes('use him')" });
  await play(0.8);
  await shot('0g4-use-him'); // over him, peering across the cart
  await play(1.8);
  await play(1.6);
  await shot('0g4b-drover-hides');
  await play(30, { tap: true, until: "(G.ui._full||'').includes('others')" });
  await play(1.0);
  await shot('0g5-rope-him');
  await play(30, { tap: true, until: '!G.talking&&G.player.walk' });
  await play(3.0);
  await shot('0h-walked-to-the-line');
  await play(30, { until: 'G.player.lookP>0.2' });
  for (const [t, n] of [
    [0.8, 'at-the-rope'],
    [1.5, 'the-line'],
    [2.2, 'the-sword'],
    [2.0, 'hands'],
    [1.6, 'he-decides'],
  ]) {
    log(n, await play(t));
    await shot('0h2-' + n);
  } // on his knees, taking it in, until he decides
  await play(30, { until: 'G.player.noLayer' });
  await play(0.33);
  await shot('0i-the-kick');
  await play(0.5);
  await shot('0i2-down');
  await play(30, { until: 'G.player.walk' });
  await play(0.5);
  await shot('0i3-to-the-sword');
  await play(0.6);
  await shot('0i4-runs');
  await play(20, { until: "G.player.look==='drifter'" });
  await play(0.4);
  await shot('0j-takes-the-sword');
  await play(1.2);
  await shot('0j2-stands');
  log('yard fight', await play(30, { until: 'G.player.controlEnabled' }));
  await play(0.4);
  await shot('0k-fight');
  log('it comes back', await play(90, { bot: true, god: true, heavy: true, roll: true, until: 'G.taughtWay' }));
  await play(0.3);
  await page.waitForTimeout(1200);
  await shot('0k2-it-comes-back');
  log('wave 2', await play(90, { bot: true, god: true, until: "G.enemies.some(e=>e.kind==='runner')" }));
  await play(2.0);
  await shot('0l-wave-2');
  log('wave 3', await play(120, { bot: true, god: true, heavy: true, until: "G.enemies.some(e=>e.kind==='chief')" }));
  await play(2.0);
  await shot('0m-leader');
  await play(6, { bot: true, god: true });
  await shot('0m2-leader-fight');
  log('the bead', await play(180, { bot: true, god: true, heavy: true, until: 'G.beadOut' }));
  await play(1.9);
  await shot('0m1-the-bead'); // by the leader's body, faintly lit
  await play(20, { until: "G.player.state==='cine'" });
  await play(1.3);
  await shot('0m2-takes-it');
  await play(2.4);
  await shot('0m3-dark');
  log('column', await play(180, { bot: true, god: true, heavy: true, until: 'G.extras.length>5' }));
  await play(4.5);
  await shot('0n-column');
  await play(30, { until: "(G.ui._full||'').includes('Hold!')" });
  await play(1);
  await shot('0o-hold'); // over the lieutenant's shoulder: what they see
  await play(30, {
    tap: true,
    until: "G.talking&&document.getElementById('dtxt').textContent.includes('Raiders, sir')",
  });
  await play(2.4);
  await shot('0o1-drover'); // he has come round the cart at a run, and points at the yard hand // he has come out from behind the cart
  await play(30, {
    tap: true,
    until: "G.talking&&document.getElementById('dtxt').textContent.includes('two stations')",
  });
  await play(1.2);
  await shot('0o2-challenge');
  await play(30, { tap: true, until: "G.talking&&document.getElementById('dtxt').textContent.includes('deserted')" });
  await play(1.2);
  await shot('0o2b-charge'); // and behind him the two by the tower are cut loose
  await play(30, {
    tap: true,
    until: 'G.extras.some(e=>e.watch===G.player&&Math.hypot(e.pos.x-G.player.pos.x,e.pos.z-G.player.pos.z)<1.8)',
  });
  await play(1.2);
  await shot('0o3-held'); // the soldiers close in on him
  await play(12, { tap: true, until: "G.player.state==='cine'&&!G.talking" });
  await play(1.5);
  await shot('0o4-lays-it-down'); // told to put it down, he does
  log('to muster', await play(60, { tap: true, until: stageIs('muster') }));
}
await stopAt('waystation');
if (at('muster')) {
  await play(20, { until: 'G.beadOut' });
  await play(2.6);
  await shot('0p0-the-bead');
  await play(20, { until: 'G.beadOut&&G.beadOut.k>0.9' });
  await play(0.4);
  await shot('0p0b-it-lights');
  await play(30, { until: '!G.beadOut' });
  await play(4);
  await shot('0p-muster');
  await play(30, { tap: true, until: "(G.ui._full||'').includes('Let me ask him')" });
  await play(1.0);
  await shot('0p2-sergeant-asks'); // each line on whoever says it
  await play(30, { tap: true, until: "(G.ui._full||'').includes('Ask him, then')" });
  await play(0.8);
  await shot('0p3-lieutenant'); // and the lieutenant says yes
  await play(30, { tap: true, until: '!G.talking&&G.enemies[0]&&G.enemies[0].vel.length()>0.5' });
  await play(1.6);
  await shot('0p3b-walks-in'); // the soldier comes into the ring, from above
  await play(30, { tap: true, until: "(G.ui._full||'').includes('Whenever')" });
  await play(1.0);
  await shot('0p4-soldier'); // (before it: the high shot of him walking into the ring)
  log('bout', await play(40, { tap: true, until: 'G.player.controlEnabled' }));
  await play(0.5);
  await shot('0q-bout');
  await play(6, { bot: true, god: true });
  await shot('0q2-bout');
  log(
    'round two',
    await play(180, {
      bot: true,
      god: true,
      heavy: true,
      tap: true,
      until: "G.enemies.some(e=>e.kind==='sergeant')&&G.player.controlEnabled&&!G.talking",
    }),
  );
  await play(1.0);
  await shot('0q3-sergeant'); // the soldier yields, and the sergeant takes the ring
  log('rush', await play(40, { bot: true, god: true, until: "G.enemies[0].mv.rush&&G.enemies[0].state==='strike'" }));
  await shot('0q4-rush');
  log(
    'round three',
    await play(240, {
      bot: true,
      god: true,
      heavy: true,
      tap: true,
      until: "G.enemies.filter(e=>e.kind==='trooper').length===2&&G.player.controlEnabled&&!G.talking",
    }),
  );
  await play(1.0);
  await shot('0q5-three'); // he calls two of the line into the ring
  log('yields', await play(300, { bot: true, god: true, heavy: true, until: 'G.cinematic' }));
  await play(2.0);
  await shot('0r-yields');
  await play(30, { tap: true, until: "G.talking&&document.getElementById('dtxt').textContent.includes('Then he is')" });
  await play(1.5);
  await shot('0r2-officer'); // the officer answers the sergeant
  await play(30, { tap: true, until: "(G.ui._full||'').includes('Posting')" });
  await play(1.2);
  await shot('0s-clerk');
  await play(30, { tap: true, until: "(G.ui._full||'').includes('on the wells')" });
  await play(1.2);
  await shot('0s2-posting');
  await play(3, { tap: true, until: '!G.talking' });
  await play(0.5);
  await shot('0s3-close');
  await play(8, { until: 'G.player.lookP>0.3' });
  await play(0.3);
  await shot('0s3b-nod');
  await play(4.0);
  await shot('0s4-drawn-back');
  log('to act one', await play(60, { tap: true, until: stageIs('patrol') }));
}
await stopAt('muster');
// The drills (Corin's lessons, owner 28 Nov 2026): the bot really does each move, so the lessons and the javelin throw-back are
// played, not faked. Each is a snippet for play()'s `act` (p is the player, f a frame counter).
const D = {
  side: "{const H=G.enemies[0]; p.lock=H; const j=G.missiles.find(m=>!m.spent&&m.at===p), w=(j&&Math.hypot(j.pos.x-p.pos.x,j.pos.z-p.pos.z)<7)||(H.state==='wind'&&H.st>0.5&&H.mv.throw); if(w&&p.state==='loco'){G.keys.KeyA=true;G.press('d');} else if(p.state!=='roll')G.keys.KeyA=false;}",
  parry:
    "{const H=G.enemies[0]; p.lock=H; const j=G.missiles.find(m=>!m.spent&&m.at===p); if(j){const d=Math.hypot(j.pos.x-p.pos.x,j.pos.z-p.pos.z),s=Math.hypot(j.vel.x,j.vel.z); G.keys.KeyL=d/s<0.13;} else G.keys.KeyL=false; if(window.PAR&&p.state==='loco'&&G.stuck.some(s=>Math.hypot(s.at.x-p.pos.x,s.at.z-p.pos.z)<2))G.press('t');}",
  leap: "{const H=G.enemies[0]; p.lock=null; G.cam.yaw=Math.atan2(H.pos.x-p.pos.x,H.pos.z-p.pos.z)+Math.PI; G.cam.manualT=1e9; const near=p.dist(H)<2.6; G.keys.KeyW=!near; G.keys.KeyS=near; if(p.runT>0.6&&p.dist(H)<4.8)G.press('l');}",
  rip: "{const C=G.allies.find(a=>a.mode==='attack')||G.corin; p.lock=C; G.keys.KeyL=(C.state==='wind'&&C.st>0.44)||(C.state==='strike'&&C.st<0.2); if(p.state==='parry')G.press('l'); G.keys.KeyW=p.dist(C)>2.8&&!G.keys.KeyL;}",
  roll: "{const C=G.allies.find(a=>a.mode==='guard')||G.corin; p.lock=C; G.cam.yaw=Math.atan2(C.pos.x-p.pos.x,C.pos.z-p.pos.z)+Math.PI; G.cam.manualT=1e9; const d=p.dist(C); if(p.state==='loco'){G.keys.KeyW=d>3.4; if(d<3.6&&f++%40===0){G.keys.KeyW=true;G.press('d');}} if(p.state==='roll'&&p.aT>0.3)G.press('l');}",
  bash: "{const B=G.enemies.find(e=>e.title==='BRANN'); p.lock=B; G.keys.KeyW=p.dist(B)>2.2; if(p.state==='loco'&&p.dist(B)<2.6&&f++%30===0)G.press('l'); if(p.state==='atk'&&p.at&&p.at.key==='l1'&&p.aT>0.24)G.press('h');}",
  lift: "{const H=G.enemies.find(e=>e.title==='HALE'&&!e.gone&&e.type.name&&!e.type.ranged); p.lock=H; G.keys.KeyW=p.dist(H)>2.2; if(p.state==='loco'&&p.dist(H)<2.6&&f++%30===0)G.press('l'); if(p.state==='atk'&&p.at&&p.at.key==='l1'&&p.aT>0.24)G.press('l'); if(p.state==='atk'&&p.at&&p.at.key==='l2'&&p.aT>0.24)G.press('h');}",
  wave: "{if(p.state==='loco'&&!G.keys.KeyK){G.keys.KeyK=true;G.press('h');} if(p.state==='wind'&&p.charge>=1)G.keys.KeyK=false; if(p.state==='atk')G.keys.KeyK=false;}",
};
const dtxt = (re) => `${re}.test(document.getElementById('dtxt').textContent)`,
  obj = (re) => `${re}.test(document.getElementById('obj').textContent)`;
// The frontier is open country: the bot walks it by a line of points (it only ever heads straight for one).
const walk = async (pts, until) => {
  let r;
  for (const [x, z] of pts) {
    r = await play(25, {
      bot: true,
      god: true,
      to: [260 + x, -160 + z],
      until: `(${until})||Math.hypot(G.player.pos.x-(${260 + x}),G.player.pos.z-(${-160 + z}))<1.6`,
    });
    if (await page.evaluate(until)) break;
  }
  return r;
};
const clear = '!G.enemies.some(e=>!e.dead)',
  foes = 'G.enemies.some(e=>!e.dead)';
if (at('patrol')) {
  log('picket', await play(60, { tap: true, until: "(G.ui._full||'').includes('Dark three days')" }));
  await play(1.2);
  await page.waitForTimeout(2500);
  await shot('0t-beacon-dark'); // the briefing goes by on its own: first, the beacon with no smoke
  await play(30, { until: "(G.ui._full||'').includes('Take the yard hand')" });
  await play(1.5);
  await page.waitForTimeout(2500);
  await shot('0t1-sent'); // the sergeant sends the three of them
  await play(60, { until: 'G.player.controlEnabled' });
  await play(0.5);
  await shot('0t2-sets-out');
  log(
    'the rise',
    await walk(
      [
        [3, -30],
        [8, -17],
        [8, -12.5],
        [20, -17],
        [30, -15.5],
        [36, -14],
      ],
      foes,
    ),
  );
  await play(1.5);
  await shot('0u-throwers'); // the top of the rise, then east along the high ground: two throwers get up
  await play(20, { until: 'G.player.controlEnabled' });
  log('throwers', await play(180, { bot: true, god: true, heavy: true, until: 'G.enemies.length>2' }));
  await play(1.5);
  await shot('0u-the-trap'); // the bait: as the last thrower goes, the rest get up round them
  log('the trap', await play(180, { bot: true, god: true, heavy: true, until: clear }));
  await play(1.5);
  await page.waitForTimeout(600);
  await shot('0u3-cleared');
  log(
    'the runner',
    await walk(
      [
        [22, -14],
        [10, -8],
        [4, -3],
        [-1, -1],
      ],
      'G.cinematic',
    ),
  );
  await play(4.5);
  await shot('0u4-the-runner');
  await play(2.2);
  await shot('0u4b-hale-kneels'); // dead at the riverbed's mouth, a javelin in his back; Hale kneels
  await play(20, { until: 'G.player.controlEnabled' });
  log(
    'riverbed',
    await walk(
      [
        [-2, -2],
        [-9, 4],
        [-13, 9],
        [-15, 12],
      ],
      foes,
    ),
  );
  await play(1.5);
  await shot('0v-riverbed');
  await play(20, { until: 'G.player.controlEnabled' });
  await play(6, { bot: true, god: true });
  await shot('0v2-ambush');
  if (process.env.DOWN) {
    /* DOWN=1: Brann is beaten down in the riverbed and the yard hand is put by the man over him, so his beat plays (0v3-brann) */ await page.evaluate(
      "(()=>{const b=G.allies.find(a=>a.type.name==='BRANN');b.hp=1;})()",
    );
    log('brann', await play(40, { until: "G.allies.find(a=>a.type.name==='BRANN').out" }));
    await page.evaluate(
      "(()=>{const b=G.allies.find(a=>a.type.name==='BRANN');for(const e of G.enemies)if(!e.dead&&e.dist(b)<4.5){G.player.place(e.pos.x+1.2,e.pos.z,0);G.player.lock=e;}})()",
    );
  }
  log('wave 2', await play(240, { bot: true, god: true, heavy: true, until: clear }));
  await play(1.5);
  if (await page.evaluate('G.cinematic')) {
    await play(2.6);
    await shot('0v3-brann');
    await play(20, { until: 'G.player.controlEnabled' });
  } // if he cut down the man over Brann: Brann's look
  log(
    'to the basin',
    await walk(
      [
        [-9, 4],
        [-15, 12],
        [-16, 20],
        [-12, 27],
        [-4, 32],
        [0, 35],
      ],
      stageIs('beacon'),
    ),
  );
}
if (at('beacon')) {
  await play(2.2);
  await shot('0w-under-the-rock');
  await play(20, { until: 'G.player.controlEnabled' });
  await play(0.4);
  await shot('0w2-basin');
  log('to the patrol', await play(240, { bot: true, god: true, heavy: true, until: 'G.cinematic' }));
  await play(40, { until: "(G.ui._full||'').includes('Three of you')" });
  await play(1.0);
  await shot('0x-corporal');
  await play(40, { until: "(G.ui._full||'').includes('Stop talking')" });
  await play(1.2);
  await shot('0x0-corin');
  await play(60, { tap: true, until: 'G.beadOut&&G.beadOut.k>0.9' });
  await play(0.6);
  await shot('0x1b-the-bead-lit');
  await play(60, { tap: true, until: 'G.hold' });
  await play(0.5);
  await shot('0x2-hold');
  log('hold 25s', await play(25, { bot: true, god: true, heavy: true, home: [278.4, -117.2] }));
  await shot('0x3-hold');
  log('hold', await play(240, { bot: true, god: true, heavy: true, home: [278.4, -117.2], until: '!G.hold' }));
  await shot('0x4-dusk');
  await play(30, { until: 'G.cinematic' });
  await play(3.2);
  await shot('0y0-it-catches');
  await play(4.2);
  await shot('0y-lit');
  await play(30, { until: "(G.ui._full||'').includes('burning')" });
  await play(1.0);
  await shot('0y2-after');
  await play(30, { until: "(G.ui._full||'').includes('walking anywhere')" });
  await play(1.6);
  await shot('0y3-not-walking');
  await play(30, { until: "(G.ui._full||'').includes('Help me up')" });
  await play(3.4);
  await shot('0y4-help-me-up'); // the boy at the wound, and the walk home
  log('to the picket', await play(60, { tap: true, until: stageIs('picket') }));
}
await stopAt('patrol', 'beacon');
if (at('picket')) {
  // the night at the well and the morning after: no fighting, he walks up to the corporal, then to the boy
  await play(30, { until: 'G.player.controlEnabled' });
  await play(0.5);
  await shot('0z-picket-night');
  log(
    'to the corporal',
    await walk(
      [
        [2.8, -34],
        [2.85, -41],
      ],
      'G.cinematic',
    ),
  );
  await play(40, { until: "(G.ui._full||'').includes('There he is')" });
  await play(1.0);
  await shot('0z2-corporal');
  await play(20, { tap: true, until: "(G.ui._full||'').includes('fourteen')" });
  await play(0.6);
  await shot('0z3-fourteen');
  await play(20, { tap: true, until: "(G.ui._full||'').includes('say it like')" });
  await play(0.6);
  await shot('0z3a-the-boy');
  await play(20, { tap: true, until: "(G.ui._full||'').includes('Keep him alive')" });
  await play(0.6);
  await shot('0z3b-asked');
  await play(20, { tap: true, until: "(G.ui._full||'').includes('want you to get up')" });
  await play(0.6);
  await shot('0z3c-get-up');
  await play(4.0);
  await shot('0z3d-his-hand');
  await play(3.2);
  await shot('0z3e-gone');
  await play(3.0);
  await shot('0z3e2-bowed');
  await play(30, { until: "G.beat==='bow'" });
  await play(3.4);
  await shot('0z3f-they-bow');
  await play(30, { until: "(G.ui._full||'').includes('yours now')" });
  await play(0.6);
  await shot('0z4a-the-grave');
  await play(30, { until: "(G.ui._full||'').includes('asking for anything')" });
  await play(6.2);
  await shot('0z4b-on-the-crest');
  await play(30, { until: 'G.player.controlEnabled' });
  await play(0.5);
  await shot('0z4-morning');
  log(
    'to the boy',
    await walk(
      [
        [2.6, -33],
        [3, -28],
        [6, -20],
        [8.6, -13.2],
      ],
      'G.cinematic',
    ),
  );
  await play(40, { until: "(G.ui._full||'').includes('Because he asked')" });
  await play(1.0);
  await shot('0z5-beside-him');
  await play(30, { until: "(G.ui._full||'').includes('He was.')" });
  await play(0.6);
  await shot('0z6-he-was');
  await play(30, { until: "(G.ui._full||'').includes('defend yourself')" });
  await play(1.0);
  await shot('0z6b-defend');
  await play(30, { until: "(G.ui._full||'').includes('killed him')" });
  await play(1.0);
  await shot('0z6c-killed-him');
  await play(30, { until: "(G.ui._full||'').includes('Follow me')" });
  await play(2.6);
  await shot('0z6d-follow');
  await play(4.2);
  await shot('0z6e-going');
  log('to the lesson', await play(60, { tap: true, until: stageIs('lesson') }));
}
await stopAt('picket');
if (at('lesson')) {
  // the first lesson
  // the same morning, straight on from the crest: the two of them come out to Hale and Brann on the pan, who nod to each other;
  // then the javelin drill (the bot does each move), and the boy remembers
  log('the pan', await play(60, { tap: true, until: "G.beat==='meet'" }));
  await play(1.4);
  await page.waitForTimeout(2500);
  await shot('0z7-coming-out');
  await play(60, { until: "(G.ui._full||'').includes('wants to learn')" });
  await play(0.8);
  await shot('0z7e-he-wants');
  await play(3.6);
  await shot('0z7f-they-look');
  await play(60, { until: "G.beat==='why'" });
  await play(1.5);
  await shot('0z7g-why');
  await play(60, { until: 'G.player.controlEnabled&&G.enemies.length>0' });
  await play(0.6);
  await page.waitForTimeout(1500);
  await shot('0z8-the-pan');
  // (owner, 18 Dec 2026: every lesson in the one run, the boy looking on; the only cut is to the two of them before the sword)
  await page.evaluate(() => {
    window.PAR = 0;
    G.on((k) => {
      if (k === 'javParried') window.PAR++;
    });
  });
  log('side roll', await play(60, { act: D.side, until: obj('/knock a javelin/') }));
  log('parried', await play(60, { act: D.parry, until: 'window.PAR>0' }));
  await play(0.7, { act: '{G.keys.KeyL=false;}' });
  await shot('0z10-at-his-feet'); // (the prompt over it, R THROW)
  log('thrown back', await play(60, { act: D.parry, until: obj('/run a thrower down/') }));
  log('leaping cut', await play(60, { act: D.leap, until: "G.beat==='sword'" }));
  await page.evaluate(() => {
    G.keys.KeyS = false;
    G.keys.KeyW = false;
  });
  await play(1.4);
  await page.waitForTimeout(1200);
  await shot('0z11-the-sword');
  await play(30, { until: 'G.player.controlEnabled' });
  await play(0.6);
  await shot('0z11a-hale-comes-on');
  log('riposte', await play(90, { act: D.rip, until: obj('/raised shield/') }));
  await shot('0z11b-shield-up');
  log('rolling cut', await play(90, { act: D.roll, until: "G.beat==='crowd'" }));
  await page.evaluate(() => {
    G.keys.KeyW = false;
  });
  await play(1.2);
  await page.waitForTimeout(1000);
  await shot('0z11c-the-two');
  await play(30, { until: 'G.player.controlEnabled' });
  log('bash', await play(60, { act: D.bash, until: obj('/lift one out/') }));
  await play(3.2);
  await shot('0z11d-both-come');
  log('lifted', await play(60, { act: D.lift, until: "G.enemies.some(e=>e.state==='air')||G.cinematic" }));
  await play(0.2);
  await shot('0z11e-lifted');
  log('rising cut', await play(30, { act: D.lift, until: 'G.cinematic' }));
  await page.evaluate(() => {
    G.keys.KeyW = false;
  });
  await play(0.7);
  await shot('0z11f-one-down');
  await play(30, { until: "G.beat==='laugh'" });
  await play(0.5);
  await page.waitForTimeout(600);
  await shot('0z11g-corin-laughs');
  await play(30, { until: "(G.ui._full||'').includes('ask for this')" });
  await play(0.4);
  await shot('0z11h-from-the-sand');
  await play(60, { until: "G.beat==='enough'" });
  await play(0.5);
  await page.waitForTimeout(600);
  await shot('0z12-enough');
  await play(60, { until: "G.beat==='nod'" });
  await play(0.4);
  await shot('0z12a-nod');
  await play(60, { until: "G.beat==='down'" }); // (G.beat marks them: passing lines type out in real time, so neither their text nor a game-time count finds them)
  log('to the caravan', await play(60, { tap: true, until: stageIs('caravan') }));
}
await stopAt('lesson');
// The wash (excursion 1): open country again, at its own place.
const walkW = async (pts, until) => {
  let r;
  for (const [x, z] of pts) {
    r = await play(25, {
      bot: true,
      god: true,
      to: [-330 + x, -120 + z],
      until: `(${until})||Math.hypot(G.player.pos.x-(${-330 + x}),G.player.pos.z-(${-120 + z}))<1.6`,
    });
    if (await page.evaluate(until)) break;
  }
  return r;
};
if (at('caravan')) {
  // the stripe at the picket, the old road, the stopped caravan and the drover under it; then the ambush in the narrows on the way back
  // out of the lesson's black: a card that goes by itself, then the night the caravan is taken: the camp, the sand stirring north of it, the drover looking up; then a second card, four days later, and the sergeant's orders at the well
  await play(60, { until: "G.beat==='card'" });
  await play(1.8);
  await page.waitForTimeout(1600);
  await shot('1a0-the-old-road'); // (the card's fades are CSS transitions, on the real clock)
  await play(60, { until: "G.beat==='camp'" });
  await play(4.5);
  await page.waitForTimeout(2800);
  await shot('1a0a-the-camp');
  await play(20, { until: "G.beat==='sand'" });
  await play(3.2);
  await shot('1a0b-the-sand-stirs');
  await play(1.3);
  await shot('1a0c-it-swells');
  await play(20, { until: "G.beat==='drover'" });
  await play(0.6);
  await shot('1a0d-the-drover');
  await play(2.9);
  await shot('1a0e-he-looks');
  await play(20, { until: "G.beat==='later'" });
  await play(1.8);
  await page.waitForTimeout(1600);
  await shot('1a0f-four-days-later');
  await play(60, { tap: true, until: dtxt('/salt caravan/') });
  await play(1.0);
  await page.waitForTimeout(2500);
  await shot('1a-picket');
  await play(30, { tap: true, until: dtxt('/your arm/') });
  await play(4.0);
  await shot('1b-the-stripe');
  await play(30, { tap: true, until: dtxt('/^Corporal\\.$/') });
  await play(0.6);
  await shot('1b2-corporal');
  await play(2.6);
  await shot('1c-corin');
  await play(30, { tap: true, until: dtxt('/come back/') });
  await play(1.5);
  await shot('1c3-orders');
  await play(30, { until: "G.beat==='card2'" });
  await play(1.8);
  await page.waitForTimeout(1600);
  await shot('1c4-the-next-day');
  log('the old road', await play(90, { until: "G.beat==='road'" }));
  await play(2.6);
  await page.waitForTimeout(1500);
  await shot('1d-the-old-road');
  await play(20, { until: 'G.player.controlEnabled' });
  await play(0.5);
  await shot('1e-sets-out');
  log(
    'the wash',
    await walkW(
      [
        [0.5, -52],
        [0.3, -40],
        [-2.5, -26],
        [-1.2, -14],
        [3.5, -4],
        [6.5, 3],
      ],
      'G.cinematic',
    ),
  );
  await play(20, { until: 'G.cinematic' });
  await play(1.6);
  await shot('1f-the-caravan');
  await play(20, { until: 'G.player.controlEnabled' });
  await play(0.5);
  await shot('1f2-the-caravan');
  for (const [k, pts] of [
    [
      1,
      [
        [8.6, 7.5],
        [8.3, 10.4],
      ],
    ],
    [2, [[8.9, 13.4]]],
    [
      3,
      [
        [5.6, 18.6],
        [2.6, 21.5],
        [3.0, 27],
      ],
    ],
  ]) {
    await walkW(pts, obj(`/${k}\\/3/`));
    log(`found ${k}`, await play(20, { until: obj(`/\\(${k}\\/3/`) }));
    if (k === 2) {
      await play(10, { until: 'G.cinematic' });
      await play(1.2);
      await shot('1g-casks');
      await play(2.2);
      await shot('1g2-he-looks');
      await play(8, { until: '!G.cinematic' });
    }
  }
  log(
    'under the wagon',
    await walkW(
      [
        [3.0, 27],
        [2.6, 21.5],
        [6.4, 19.2],
        [9.9, 15.0],
      ],
      'G.cinematic',
    ),
  );
  await play(40, { bot: true, god: true, home: [-330 + 9.6, -120 + 15.6], until: dtxt('/nobody left/') });
  await play(0.8);
  await shot('1h-under-the-wagon'); // (he goes back to the wagon if one of the squad, walking by, has moved him off it: the scene waits for him there)
  await play(30, { tap: true, until: dtxt('/yard hand/') });
  await shot('1h2-yard-hand');
  await play(10, { tap: true, until: "G.beat==='heard'" });
  await shot('1h2a-heard');
  await play(10, { tap: true, until: dtxt('/^I was/') });
  await play(0.8);
  await shot('1h2b-i-was'); // (no play between them: under G.auto the look up at the bank is a few frames long)
  await play(30, { until: "G.beat==='witness'" });
  await play(1.0);
  await shot('1h3-stay-with-him'); // (owner, 17 Dec 2026: no javelin yet; the raiders come, with rope)
  // (Owner, 18 Dec 2026: the old man hears them, the line forms to the north, Brann turns to the south; then the terms.) Under G.auto
  // most of these beats are a few frames long: a wait for one is followed by its still at once, and every wait also ends when control
  // comes back, or one missed beat leaves the bot standing idle through the fight and everything after it out of step.
  const beatOr = (b) => ({ until: `G.beat==='${b}'||G.player.controlEnabled` });
  await play(20, { until: "G.beat==='walk'" });
  await play(0.1);
  await shot('1i-they-walk-in');
  await play(20, beatOr('south'));
  await shot('1i1-both-ends');
  await play(20, beatOr('closed'));
  await play(0.4);
  await shot('1i1c-closed');
  await play(20, beatOr('knows'));
  await shot('1i1d-knows');
  await play(20, beatOr('answer'));
  await shot('1i1f-answer');
  log('raiders', await play(30, { until: 'G.player.controlEnabled' }));
  await play(6, { bot: true, god: true });
  await shot('1i2-raiders-fight');
  log('they break', await play(400, { bot: true, god: true, heavy: true, until: "G.beat==='quiet'" }));
  await play(3.2);
  await shot('1i3-get-you-up');
  // (19 Dec 2026, the director's order: the quiet, the one on the rocks, "Stay with him", the walk out and the duel; then the walk
  // back, the javelin and the boy taken; the ground, the one who gets up, and the rest across the narrows' mouth.)
  await play(20, beatOr('far'));
  await play(0.5);
  await shot('1j-the-one-on-the-rocks');
  await play(20, beatOr('stay'));
  await play(0.6);
  await shot('1j1-stay-with-him');
  await play(20, { until: 'G.player.controlEnabled' });
  await play(0.5);
  await shot('1k-out');
  const duel = "G.beat==='duel'";
  log(
    'to the one in white',
    await walkW(
      [
        [6.5, 3],
        [3.5, -4],
        [-1.2, -12],
        [-2.2, -17],
        [-2.6, -20],
      ],
      duel,
    ),
  );
  await play(30, { bot: true, god: true, until: duel });
  await play(0.9);
  await shot('1l-the-duel');
  if (await page.evaluate(() => G.allies.some((a) => a.foe && a.foe.kind === 'lone')))
    errors.push("a soldier joined the corporal's own fight in the narrows");
  // (22 Dec 2026: the duel ends in a short scene: the veil is cut off him, his face, and the blow that puts him down)
  log('his veil', await play(240, { bot: true, god: true, heavy: true, until: "G.beat==='bare'" }));
  await play(0.35);
  await shot('1l1a-he-reels');
  await play(20, { until: "G.beat==='face'" });
  await play(0.1);
  await shot('1l1b-the-veil-gone');
  await play(1.4);
  await shot('1l1c-his-face');
  // (23 Dec 2026: every one of him shares his shapes, and played from the start of the chapter he once came to this shot in the rough ones)
  if (
    await page.evaluate(() => {
      let rough = 0;
      for (const e of G.enemies)
        if (e.rig.half)
          e.rig.J.neck.traverse((m) => {
            if (m.visible && m.geometry?.userData.near && m.geometry.index !== m.geometry.userData.near) rough++;
          });
      return rough;
    })
  )
    errors.push('the bare Veiled is drawn rough in his close shot');
  await play(20, { until: "G.beat==='blow'" });
  await play(0.15);
  await shot('1l1d-the-blow');
  await play(0.5);
  await shot('1l1e-he-falls');
  log('the one is down', await play(60, { until: "G.beat==='back'" }));
  await play(0.8);
  await shot('1l2-over-him');
  if (
    !(await page.evaluate(() =>
      G.enemies.some((e) => e.downed && e.rig.blade && e.rig.blade.every((m) => m.visible !== false)),
    ))
  )
    errors.push('the first Veiled is not lying with his blade whole');

  await play(30, { until: "G.beat==='walks'" });
  await play(0.8);
  await shot('1m1a-walks-back');
  await play(30, { until: "G.beat==='passes'" });
  await play(0.6);
  await shot('1m1b-through-the-line');
  await play(30, { until: "G.beat==='walkback'" });
  await play(0.8);
  await shot('1m1c-he-knew-him');
  await play(30, { until: "G.beat==='hit'" });
  await play(0.2);
  await shot('1h4-the-javelin');
  await play(1.8);
  await shot('1h5-nobody-moves');
  await play(10, { until: "G.beat==='thrower'" });
  await play(0.8);
  await shot('1h6-who-threw-it');
  await play(20, { until: "G.beat==='kneels'" });
  await play(1.8);
  await shot('1j-the-boy');
  await play(20, { until: "G.beat==='whirl'" });
  await play(1.0);
  await shot('1j0-the-loops');
  await play(20, { until: "G.beat==='roped'" });
  await play(0.7);
  await shot('1j2-roped');
  await play(20, { until: "G.beat==='dragged'" });
  await play(0.5);
  await shot('1j3-dragged');
  await play(30, { until: "G.beat==='rumble'" });
  await play(1.6);
  await shot('1m1b-the-ground-shakes');
  await play(30, { until: "G.beat==='hand'" });
  await play(1.0);
  await shot('1m2-his-blade');
  await play(30, { until: "G.beat==='rise'" });
  await play(0.3);
  await shot('1m3-he-springs');
  await play(0.9);
  await shot('1m4-up');
  if (await page.evaluate(() => G.player.hp < 99)) errors.push('his health did not come back after the duel');
  await play(30, { until: "G.beat==='wall'" });
  await play(0.5);
  await shot('1n-on-the-bank');
  await play(1.2);
  await shot('1n1-across-the-mouth');
  await play(20, { until: 'G.player.controlEnabled' });
  await play(6, { bot: true, god: true });
  await shot('1n4-fight');
  if (await page.evaluate(() => G.enemies.some((e) => !e.dead && e.vault)))
    errors.push('a Veiled never came down off the bank');
  log('narrows won', await play(500, { bot: true, god: true, heavy: true, until: "G.beat==='glass'" }));
  await play(10, { until: "G.beat==='kneel'" });
  await play(0.3);
  await shot('1o1-she-kneels');
  await play(10, { until: "G.beat==='take'" });
  await play(0.3);
  await shot('1o2-the-piece');
  await play(20, { until: "G.beat==='drag'" });
  await play(1.0);
  await shot('1o3-the-drag');
  await play(20, { until: "G.beat==='watch'" });
  await play(1.5);
  await shot('1o6-the-crest');
  await play(20, { until: "G.beat==='held'" });
  await play(1.4);
  await shot('1o12-held');
  await play(4.0);
  await shot('1o12b-we-go-now');
  await play(30, { until: "G.beat==='away'" });
  await play(2.0);
  await shot('1o13-away');
  await play(30, { until: "G.beat==='picket'" });
  await play(3.6);
  await page.waitForTimeout(2400);
  await shot('1o14-the-sergeant-waits');
  await play(30, { until: "G.beat==='counts'" });
  await play(2.0);
  await shot('1o15-he-counts');
  await play(30, { until: "G.beat==='five'" });
  await play(2.0);
  await shot('1o16-the-fifth');
  log('to the tents', await play(60, { tap: true, until: stageIs('tents') }));
}
await stopAt('caravan');
// The black tents: the fire at the picket (the drill that followed it is cut: owner, 18 Dec 2026), then the clan's camp at the mouth of the wash before light.
const walkT = async (pts, until) => {
  let r;
  for (const [x, z] of pts) {
    r = await play(25, {
      bot: true,
      god: true,
      to: [-60 + x, 330 + z],
      until: `(${until})||Math.hypot(G.player.pos.x-(${-60 + x}),G.player.pos.z-(${330 + z}))<1.3`,
    });
    if (await page.evaluate(until)) break;
  }
  return r;
};
if (at('tents')) {
  await play(60, { until: "G.beat==='log'" });
  await play(1.0);
  await page.waitForTimeout(1500);
  await shot('1p0-the-empty-log');
  await play(3.6);
  await shot('1p1-he-goes'); // (owner, 22 Dec 2026: the picket cut down to the sergeant's two lines and Wren's piece)
  await play(30, { until: "G.beat==='sgt'" });
  await play(1.2);
  await shot('1p2-that-clan');
  await play(30, { until: dtxt('/where they pitch/') });
  await play(1.2);
  await shot('1p3-before-light');
  await play(30, { until: "G.beat==='glass'" });
  await play(0.6);
  await shot('1p4-wren-in-his-way');
  await play(1.4);
  await shot('1p4b-the-piece');
  await play(30, { until: dtxt('/Right through/') });
  await play(0.6);
  await shot('1p4c-its-glass');
  await play(30, { tap: true, until: dtxt('/cut yourself/') });
  await play(0.6);
  await shot('1p4d-his-answer');
  await play(30, { tap: true, until: "G.beat==='out'" });
  await play(2.6);
  await shot('1p5-she-stays');
  log('the mouth of the wash', await play(90, { tap: true, until: "G.level.site==='tents'" }));
  await play(2.6);
  await page.waitForTimeout(1500);
  await shot('1q5-the-rim');
  await play(20, { until: "G.beat==='stake'" });
  await play(1.2);
  await shot('1q6-the-stake');
  await play(20, { until: "G.beat==='orders'" });
  await play(0.8);
  await shot('1q6b-orders');
  await play(30, { tap: true, until: 'G.player.controlEnabled' });
  await play(0.5);
  await shot('1q7-going-down');
  log(
    'the way in',
    await walkT(
      [
        [0.3, -20],
        [1.3, -15],
        [1.6, -10],
        [3.2, -7.0],
      ],
      'G.cinematic',
    ),
  );
  await shot('1q7b-the-camp-asleep');
  log(
    'the alarm',
    await walkT(
      [
        [4.4, -5.4],
        [6.2, -3.0],
        [7.0, -1.6],
      ],
      'G.cinematic',
    ),
  );
  await play(20, { until: "G.beat==='alarm'" });
  await play(0.6);
  await shot('1q8-the-alarm');
  await play(1.2);
  await shot('1q9-they-wake');
  await play(20, { until: 'G.player.controlEnabled' });
  await play(0.4);
  await shot('1r0-the-haul');
  await play(5, { bot: true, god: true });
  await shot('1r0b-fight');
  log('more', await play(400, { bot: true, god: true, heavy: true, until: "G.beat==='more'" }));
  await play(3);
  await shot('1r1-more');
  log('the clan', await play(400, { bot: true, god: true, heavy: true, until: "G.beat==='chief'" }));
  await play(5);
  await shot('1r1b-the-chief');
  log('he yields', await play(240, { bot: true, god: true, heavy: true, until: "G.beat==='yield'" }));
  await play(1.2);
  await shot('1r2-he-yields');
  await play(2.6);
  await shot('1r2b-his-head-goes-down');
  await play(30, { until: dtxt('/came back/') });
  await play(0.8);
  await shot('1r3-you-came-back');
  await play(30, { tap: true, until: "G.beat==='elder'" });
  await play(2.0);
  await shot('1r4-the-elder-comes');
  await play(30, { tap: true, until: dtxt('/Where/') });
  await play(0.8);
  await shot('1r5-where');
  await play(30, { tap: true, until: dtxt('/gone to glass/') });
  await play(0.8);
  await shot('1r6-glass');
  await play(30, { tap: true, until: dtxt('/in veils/') });
  await play(0.8);
  await shot('1r7-veils');
  await play(30, { tap: true, until: dtxt('/front of the child/') });
  await play(0.8);
  await shot('1r8-not-in-front');
  await play(30, { tap: true, until: "G.beat==='climb'" });
  await play(6.0);
  await shot('1r9-the-climb');
  await play(5.0);
  await shot('1s0-he-looks-back');
  log('to the tracks', await play(60, { tap: true, until: stageIs('tracks') }));
}
await stopAt('tents');
// The hollow (the tracks north): the picket at night, the drivers turned to glass, the door, the Veiled, and the sergeant.
const walkH = async (pts, until) => {
  let r;
  for (const [x, z] of pts) {
    r = await play(25, {
      bot: true,
      god: true,
      to: [300 + x, 200 + z],
      until: `(${until})||Math.hypot(G.player.pos.x-(${300 + x}),G.player.pos.z-(${200 + z}))<1.3`,
    });
    if (await page.evaluate(until)) break;
  }
  return r;
};
if (at('tracks')) {
  log('the tracks', await play(90, { tap: true, until: "G.level.site==='hollow'" }));
  await play(2.6);
  await page.waitForTimeout(1500);
  await shot('2c-the-tracks'); // (the fire is the black tents' now; the drill is the first lesson's)
  await play(20, { until: 'G.player.controlEnabled' });
  await play(0.5);
  await shot('2c2-sets-out');
  log(
    'the crest',
    await walkH(
      [
        [-7.7, -82.2],
        [-13.4, -76.7],
        [-16.0, -70.2],
        [-16.4, -65.3],
        [-15.6, -60.3],
        [-14.0, -55.6],
        [-11.7, -51.2],
        [-9.0, -47.0],
        [-4.5, -41.6],
        [-2.5, -39.4],
      ],
      'G.cinematic',
    ),
  );
  await play(20, { until: 'G.cinematic' });
  await play(1.8);
  await shot('2d-the-first'); // (the way in winds: west, north round a dune, then north-east up to the crest)
  await play(20, { until: 'G.player.controlEnabled' });
  await play(0.5);
  log(
    'the rim',
    await walkH(
      [
        [-0.8, -35],
        [-0.4, -30],
        [0, -25],
      ],
      'G.cinematic',
    ),
  );
  await play(20, { until: 'G.cinematic' });
  await play(2.0);
  await shot('2e-the-hollow');
  await play(20, { until: 'G.player.controlEnabled' });
  await play(0.5);
  await shot('2e2-rim');
  log(
    'down',
    await walkH(
      [
        [-0.2, -20],
        [0.6, -15.5],
        [0.6, -12],
        [0, -9],
        [-0.8, -6.3],
        [-1, -3.5],
        [0, -1],
        [0, 1],
      ],
      'G.cinematic',
    ),
  );
  await play(40, { until: 'G.talking' });
  await page.waitForTimeout(1200);
  await shot('2f-the-door');
  await play(30, { tap: true, until: dtxt('/seen one/') });
  await play(0.8);
  await shot('2f2-seen-one');
  log('the veiled', await play(60, { tap: true, until: 'G.enemies.length>0' }));
  await play(2.2);
  await shot('2g-veiled');
  await play(20, { until: 'G.player.controlEnabled' });
  await play(8, { bot: true, god: true });
  await shot('2h-fight');
  log('cleared', await play(700, { bot: true, god: true, heavy: true, until: 'G.cinematic' }));
  log('the blade', await play(20, { until: "G.beat==='blade'" }));
  await play(3.4);
  await shot('2h2-his-blade'); // the cutaway: the one who will get up again, his blade whole, the light coming up in it
  await play(40, { until: 'G.talking' });
  await play(0.8);
  await shot('2i-the-last');
  await play(30, { tap: true, until: '!G.talking&&G.extras.length>1&&G.extras[1].clip&&!G.extras[1].dead' });
  await play(1.2);
  await shot('2j-gets-up');
  await play(30, { until: "G.beat==='thrust'" });
  await play(0.25);
  await shot('2k-run-through');
  await play(30, { tap: true, until: dtxt('/just cold/') });
  await play(0.8);
  await shot('2l-cold');
  await play(30, { tap: true, until: dtxt('/There you are/') });
  await play(0.8);
  await shot('2m-the-glass');
  await play(30, { tap: true, until: dtxt('/Sergeant!/') });
  await play(0.8);
  await shot('2n-glass');
  await play(30, { tap: true, until: dtxt('/Break it/') });
  await play(0.8);
  await shot('2o-break-it');
  {
    const RB = 'G.level.hollow.rubble'; // the end of Book One: his own blow, the door going over, the pieces lighting, the blade, the Door
    await play(30, { tap: true, until: "G.player.state==='cine'&&!G.talking" });
    await play(0.7);
    await shot('2p-his-blow');
    await play(10, { until: RB + '.group.visible' });
    await play(0.35);
    await shot('2q-it-goes-over');
    await play(2.2);
    await shot('2q2-what-is-left');
    await play(20, { until: RB + '.u>0.012' });
    await play(0.3);
    await shot('2r-one-lights');
    await play(20, { until: RB + '.u>0.1' });
    await play(0.3);
    await shot('2s-on-him');
    await play(20, { until: RB + '.u>0.3' });
    await play(0.2);
    await shot('2t-the-field');
    await play(20, { until: RB + '.u>=1' });
    await play(1);
    await shot('2t2-all-lit');
    await play(20, { until: RB + '.k>0' });
    await play(0.2);
    await shot('2u-the-blade');
    await play(20, { until: RB + '.k>=1' });
    await play(1);
    await shot('2u2-the-blade-lit');
    await play(20, { until: '!' + RB + '.group.visible' });
    await play(0.5);
    await shot('2v-the-door');
    await play(20, { until: 'G.level.shadeK>=1' });
    await play(0.8);
    await shot('2v2-looking-out');
  }
  log('the report', await play(60, { tap: true, until: "document.getElementById('chron').style.display==='flex'" }));
  await play(2.5);
  await page.waitForTimeout(1500);
  await shot('2z-report'); // Book One ends on the record, which is wrong (not tapped through: the page reloads after it)
}
await finish();
