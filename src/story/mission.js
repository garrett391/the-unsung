// The campaign: each chapter is a file in chapters/, and registers its stage with stage() (helpers.js) as it loads.
// What chapters share is in helpers.js. The order of play is ORDER below, whatever order the files load in.
import { STAGES, LATER } from './helpers.js';
import './chapters/forecourt.js';
import './chapters/halls.js';
import './chapters/door.js';
import './chapters/ascent.js';
import './chapters/road.js';
import './chapters/waystation.js';
import './chapters/muster.js';
import './chapters/patrol.js';
import './chapters/beacon.js';
import './chapters/picket.js';
import './chapters/lesson.js';
import './chapters/caravan.js';
import './chapters/tents.js';
import './chapters/tracks.js';
import './chapters/later.js';

// The order the chapters are played in (saves store these names: never rename a checkpoint stage).
const ORDER = [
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
];
for (const s of STAGES)
  if (!ORDER.includes(s.name)) throw new Error(`stage '${s.name}' is not in ORDER (story/mission.js)`);
STAGES.sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name));
export { STAGES, LATER };
