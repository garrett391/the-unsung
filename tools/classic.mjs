// Builds the game as it was before the first detailed face (commit a156e0e, 22 Dec 2026), for the CHARACTERS switch in Trials
// (src/ui/people.js): public/classic.html and public/classic/, which go into every build as they are. It uses this game's own music and
// sounds. The two files it makes are committed, so this is only run again if the switch itself changes:
//   npm run classic
// tools/classic.patch is all that differs from that commit: the switch, and the captain's old one gone (he could wear a downloaded knight).
// To take the switch away: delete tools/classic.*, public/classic*, src/ui/people.js, test/people.mjs and what names them (grep `people`).
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const COMMIT = 'a156e0e835d988620020de074290539981ec0b0d',
  root = join(dirname(fileURLToPath(import.meta.url)), '..'),
  tmp = mkdtempSync(join(tmpdir(), 'classic-')),
  tree = join(tmp, 'tree'),
  out = join(tmp, 'out'),
  to = join(root, 'public');
const git = (...a) => execFileSync('git', a, { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
try {
  mkdirSync(tree);
  git('archive', '--format=tar', '-o', join(tmp, 'tree.tar'), COMMIT, 'src', 'index.html', 'package.json');
  execFileSync('tar', ['-xf', 'tree.tar', '-C', 'tree'], { cwd: tmp }); // (no whole paths: to some a `C:` is another machine)
  execFileSync('git', ['apply', join(root, 'tools/classic.patch')], { cwd: tree, stdio: 'inherit' });
  copyFileSync(join(root, 'src/ui/people.js'), join(tree, 'src/ui/people.js'));
  symlinkSync(join(root, 'node_modules'), join(tree, 'node_modules'), 'junction');
  await build({
    root: tree,
    base: './',
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    build: { target: 'es2020', outDir: out, assetsDir: 'classic', chunkSizeWarningLimit: 1500 },
  });
  rmSync(join(to, 'classic'), { recursive: true, force: true });
  cpSync(join(out, 'classic'), join(to, 'classic'), { recursive: true });
  copyFileSync(join(out, 'index.html'), join(to, 'classic.html'));
  console.log('public/classic.html, public/classic/' + readdirSync(join(to, 'classic')).join(', '));
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
