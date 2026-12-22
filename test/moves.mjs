// The movement check: the playtest's bot plays the game (or FROM=<stage> TO=<stage> of it) while a probe looks at everyone
// in view after every frame, and notes anyone who jumps without a cut, walks in place, slides, goes backward or sideways
// to the way they face, or snaps round (test/moves-probe.js says how each is told).
//   npm run build && npm run moves            (or node test/moves.mjs phone; FROM= and TO= as the playtest)
// The report is printed at the end and written to test/shots/moves.txt, by chapter: the notes from cutscenes and from quiet
// play are the ones to read; a fight's are counted only, since men back off, circle and are knocked about there.
// The bot plays under G.auto, which shortens waits: a note is a place to look (with a shot script at real timing), not a verdict.
// REAL=1 plays every chapter at real timing where the bot can.
process.env.MOVES = '1';
await import('./playtest.mjs');
