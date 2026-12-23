// What a frame costs at one moment of a chapter, on a phone's settings (390x780, graphics HIGH): the time to draw it, the draw calls,
// the triangles, the pictures and shapes held, and the shaders that had to load there (a hitch on a phone: there should be none at
// a cut). The renderer here is software, so the times say nothing of a phone's own; compare them, with another build of the game
// (DIST) or another moment, and with nothing else running. The least of nine is taken.
//   npm run build && PRE='G.seenCaravan = 3' KILL=1 BEAT=face AT=2.5 node test/cost.mjs
// STAGE (caravan); PRE: what to run before it starts; BEAT: wait for this G.beat (none: from the start); AT: seconds into it;
// KILL=1: strike down whoever he has to fight on the way; WITHOUT: a figure (`G.enemies[0]`), to time the frame with it hidden too.
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const { STAGE = 'caravan', PRE = '', BEAT = '', AT = '1', KILL, WITHOUT = '', DIST } = process.env;
const dist = DIST || join(dirname(fileURLToPath(import.meta.url)), '../dist');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.mp3': 'audio/mpeg' };
const server = http
  .createServer(async (q, s) => {
    try {
      const f = join(dist, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]),
        body = await readFile(f);
      s.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
      s.end(body);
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
const page = await (
  await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 3, hasTouch: true })
).newPage();
const errors = [];
page.on('pageerror', (e) => {
  errors.push(e.message);
  console.log(e.stack || e.message);
});
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/?gfx=high`);
await page.waitForTimeout(800);
const there = await page.evaluate(
  async ([stage, pre, beat, at, kill]) => {
    document.getElementById('title').style.display = 'none';
    G.manual = true;
    G.running = true;
    G.player.setVisible(true);
    // nothing is drawn on the way but the frame under each black, as in the game (G.warm)
    const draw = G.composer.render,
      off = () => (G.composer.render = () => {}),
      on = () => (G.composer.render = draw),
      warm = G.warm;
    G.warm = () => {
      on();
      warm();
      off();
    };
    off();
    if (pre) (0, eval)(pre);
    G.runFrom(G.STAGES.findIndex((s) => s.name === stage));
    let was = null,
      t = 0,
      ok = false;
    for (let i = 0; i < 60 * 180 && !ok; i++) {
      const P = G.player;
      P.inv = 9;
      if (G.beat !== was) {
        was = G.beat;
        t = 0;
      }
      ok = (!beat || G.beat === beat) && t >= at;
      if (ok) break;
      if (kill && P.controlEnabled && t > 1)
        for (const e of G.enemies)
          if (!e.dead && !e.hold && e.state !== 'spawn' && e.state !== 'rising')
            e.takeHit({ dmg: 999, heavy: true, poise: 9, stop: 0 }, P, 999);
      G.step(1 / 60, true);
      t += 1 / 60;
      for (let k = 0; k < 12; k++) await null;
      if (i % 20 === 0) await new Promise((r) => setTimeout(r, 0));
    }
    on();
    return ok;
  },
  [STAGE, PRE, BEAT, +AT, !!KILL],
);
if (!there) console.log(`never got to ${BEAT || STAGE} at ${AT} s`);
else
  console.log(
    await page.evaluate((without) => {
      const R = G.renderer,
        gl = R.getContext(),
        I = R.info,
        px = new Uint8Array(4);
      const done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // (waits for the frame to be finished)
      const once = () => {
        const a = performance.now();
        G.composer.render();
        R.setRenderTarget(null);
        done();
        return performance.now() - a;
      };
      const least = (n = 9) => {
        once();
        return Math.round(Math.min(...Array.from({ length: n }, once)));
      };
      const had = I.programs.length,
        a = performance.now();
      G.step(1 / 60);
      done();
      const first = Math.round(performance.now() - a),
        fresh = I.programs.length - had,
        out = [`draw ${least()} ms (the first time ${first}, ${fresh} new shaders)`];
      I.autoReset = false;
      I.reset();
      once();
      out.push(`${I.render.calls} draw calls, ${I.render.triangles} triangles`);
      I.autoReset = true;
      const tex = new Set(),
        geo = new Set();
      G.scene.traverse((o) => {
        if (o.geometry) geo.add(o.geometry);
        for (const m of [o.material].flat())
          for (const v of [...Object.values(m || {}), ...Object.values(m?.uniforms || {}).map((u) => u.value)])
            if (v?.isTexture && v.image?.width) tex.add(v);
      });
      let tb = 0,
        gb = 0;
      for (const t of tex)
        tb +=
          t.image.width * t.image.height * (t.image.data ? t.image.data.length / (t.image.width * t.image.height) : 4);
      for (const g of geo)
        for (const b of [...Object.values(g.attributes), g.index, ...Object.values(g.morphAttributes).flat()])
          gb += b ? (b.array || b.data.array).byteLength : 0;
      out.push(
        `${tex.size} pictures, ${((tb * 4) / 3 / 2 ** 20).toFixed(1)} MB; ${geo.size} shapes, ${(gb / 2 ** 20).toFixed(1)} MB`,
      );
      const who = without && (0, eval)(without);
      if (who) {
        who.root.visible = false;
        out.push(`without ${without}: ${least()} ms`);
        who.root.visible = true;
      }
      return out.join('\n');
    }, WITHOUT),
  );
await browser.close();
server.close();
process.exit(errors.length || !there ? 1 : 0);
