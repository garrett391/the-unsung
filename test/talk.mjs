// Every line that is said, as it is seen: a still each second or so while it is up (test/shots/talk-<chapter>-<line>-<n>.png), at real timing,
// and a list of who says it and how far his head and hands move in it. Played by the playtest's bot.
//   npm run build && FROM=waystation TO=waystation node test/talk.mjs        (phone: node test/talk.mjs phone; TALK=0.5: stills oftener)
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
process.env.TALK ||= '1';
process.env.REAL = '1';
await import(join(dirname(fileURLToPath(import.meta.url)), 'playtest.mjs'));
