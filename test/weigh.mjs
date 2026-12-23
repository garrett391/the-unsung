// The weighing: the playtest's bot plays the game (or FROM=<stage> TO=<stage> of it) while a probe draws one frame a second, very
// small, and counts what it asked of the graphics card (test/weigh-probe.js): draw calls and triangles, by chapter, the usual and
// the worst, and how much of it was people. Counts, not times: they are the same on any machine, so two builds compare exactly.
//   npm run build && node test/weigh.mjs phone       (FROM= and TO= as the playtest; DIST=<dir> weighs another build)
// The report is printed at the end and written to test/shots/weigh.txt. For the time one moment takes, test/cost.mjs.
process.env.WEIGH = '1';
await import('./playtest.mjs');
