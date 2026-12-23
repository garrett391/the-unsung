// Who changes his detail while he is looked at: the playtest's bot plays the game (or FROM=<stage> TO=<stage> of it) while a probe
// asks, after every frame, from which of his three selves each person in view would be drawn (test/swaps-probe.js; the selves are in
// src/actors/join.js), and notes every change, in the middle of a shot or from one shot to the next.
//   npm run build && node test/swaps.mjs phone      (REAL=1: every chapter at its real timing; DIST=<folder> for another build; TAG=)
// No stills are taken (STILLS=1: they are). The report is printed at the end and written to test/shots/swaps.txt (and .json, every note).
process.env.SWAPS = '1';
await import('./playtest.mjs');
