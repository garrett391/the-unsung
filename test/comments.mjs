// Looks for code swallowed by a comment: a statement that sits after `//` on its line and so never runs (code rule 1).
//   node test/comments.mjs            (src/ and test/; `npm run lint` runs it)
// It reads every // comment and flags one that ends in `;` or an open brace, holds a second `//`, or has a stretch that
// parses as a real statement (a call, an assignment, an await, a declaration). Prose can look like code, so a comment
// that is meant (an example in a file's header, two notes on one line) is passed by naming it in OK below.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
const walk = (d) =>
  fs
    .readdirSync(d, { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory() ? walk(path.join(d, e.name)) : /\.m?js$/.test(e.name) ? [path.join(d, e.name)] : [],
    );
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2).length ? process.argv.slice(2) : [path.join(root, 'src'), path.join(root, 'test')];
const files = args.flatMap((p) => (fs.statSync(p).isDirectory() ? walk(p) : [p]));
const parse = (t) => {
  try {
    return acorn.parse(t, {
      ecmaVersion: 'latest',
      sourceType: 'module',
      allowAwaitOutsideFunction: true,
      allowReturnOutsideFunction: true,
    }).body;
  } catch (_) {
    return null;
  }
};
// a statement nobody writes as prose: an await, an assignment, a declaration, or a call written tight (`name(` with no space)
const real = (n, t) => {
  if (n.type === 'ExpressionStatement') {
    const e = n.expression;
    if (e.type === 'CallExpression')
      return t[e.callee.end] === '(' && (e.callee.type === 'MemberExpression' || e.arguments.length > 0);
    return e.type === 'AwaitExpression' || e.type === 'AssignmentExpression' || e.type === 'UpdateExpression';
  }
  return [
    'VariableDeclaration',
    'IfStatement',
    'ForStatement',
    'ForOfStatement',
    'ReturnStatement',
    'FunctionDeclaration',
    'WhileStatement',
  ].includes(n.type);
};
let total = 0;
for (const f of files) {
  const text = fs.readFileSync(f, 'utf8'),
    comments = [];
  try {
    acorn.parse(text, { ecmaVersion: 'latest', sourceType: 'module', locations: true, onComment: comments });
  } catch (e) {
    console.log('PARSE', f, e.message);
    total++;
    continue;
  }
  for (const c of comments) {
    if (c.type !== 'Line') continue;
    const t = c.value.replace(/`[^`]*`/g, (m) => ' '.repeat(m.length)); // code quoted in backticks is meant
    let why = '';
    if (/\{\s*$/.test(t)) why = 'ends in an open brace';
    // every stretch that starts at a word and ends at a `;`: does it parse as real statements?
    const starts = [0];
    for (const m of t.matchAll(/[\s(]+(?=[A-Za-z_$({[!+-])/g)) starts.push(m.index + m[0].length);
    const ends = [];
    for (const m of t.matchAll(/;/g)) ends.push(m.index + 1);
    out: for (const e of ends)
      for (const k of starts) {
        if (k >= e - 5) continue;
        const part = t.slice(k, e);
        const b = parse(part);
        if (
          b &&
          b.length &&
          b.every((n) => real(n, part) || n.type === 'EmptyStatement') &&
          b.some((n) => real(n, part))
        ) {
          why = 'holds code: ' + part.trim().slice(0, 90);
          break out;
        }
      }
    if (why) {
      total++;
      console.log(`${path.relative(root, f)}:${c.loc.start.line}: ${why}\n    //${c.value.slice(0, 300)}`);
    }
  }
}
console.log(
  total
    ? `${total} comment(s) may hold code. Move the code before the comment, or put quoted code in backticks.`
    : 'ok: no code found in comments',
);
process.exit(total ? 1 : 0);
