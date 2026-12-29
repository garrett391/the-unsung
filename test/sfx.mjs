// Checks that every recorded take named in audio.js is in the build and decodes in a browser.
//   npm run build && node test/sfx.mjs
import { chromium } from 'playwright-core';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  dist = join(root, 'dist');
const src = await readFile(join(root, 'src/core/audio.js'), 'utf8');
const list = (name, f) =>
  Object.entries((0, eval)('(' + src.match(new RegExp(`const ${name} = (\{[^}]*\})`))[1] + ')')).flatMap(([k, n]) =>
    Array.from({ length: n }, (_, i) => f(k, i + 1)),
  );
const files = [
  ...list('TAKES', (k, i) => `sfx/${k}${i}.wav`),
  ...list('STEPS', (k, i) => `sfx/step-${k}${i}.mp3`),
  ...Object.values((0, eval)('(' + src.match(/const LONG = (\{[^}]*\})/)[1] + ')')),
];
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const server = http
  .createServer(async (q, s) => {
    try {
      const f = join(dist, q.url === '/' ? 'index.html' : q.url.split('?')[0]);
      const b = await readFile(f);
      s.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
      s.end(b);
    } catch (e) {
      s.writeHead(404);
      s.end();
    }
  })
  .listen(0);
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--no-sandbox',
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const page = await browser.newPage({ viewport: { width: 320, height: 180 } }); // (nothing to see: drawn at full size, the menu can keep the sounds from ever getting a turn)
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.route('**/fonts.googleapis.com/**', (r) => r.abort());
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForTimeout(1500);
const res = await page.evaluate(async (files) => {
  const ac = new AudioContext(),
    out = [];
  for (const f of files) {
    try {
      const r = await fetch(f);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const b = await ac.decodeAudioData(await r.arrayBuffer());
      out.push([f, b.duration.toFixed(2), b.sampleRate]);
    } catch (e) {
      out.push([f, 'FAILED: ' + e.message]);
    }
  }
  return out;
}, files);
// and the cues themselves run without throwing once the game's own context has them
const ran = await page.evaluate(async () => {
  document.body.click();
  await new Promise((r) => setTimeout(r, 1500));
  const m = G.sfx;
  for (const k of ['hurt', 'pierce', 'stick', 'charged', 'shatter', 'sunder', 'bite', 'slam']) m[k](true);
  const v = m.pull();
  v.to(0.5, 0.1);
  v.end(0.1);
  return 'cues played';
});
let bad = 0;
for (const r of res) {
  if (String(r[1]).startsWith('FAILED')) {
    bad++;
    console.log(r.join(' '));
  }
}
console.log(
  `${res.length - bad}/${res.length} takes decode; ${ran}; page errors: ${errs.length ? errs.join(' | ') : 'none'}`,
);
await browser.close();
server.close();
process.exit(bad || errs.length ? 1 : 0);
