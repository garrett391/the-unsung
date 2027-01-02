// The takes of the trailer (capture.mjs). Each starts a chapter (`stage`, with `set` put on G first), may get to a moment of its
// own (`go`), and from there its clock runs: `secs` of it are surveyed with SURVEY=1, and `cuts` are what is shot of it.
// `opts`: who plays it (`bot`, `god`, `tap`, `act`).
const PLAY = { bot: true, god: true, tap: true };
export const TAKES = {
  forecourt: {
    stage: 'forecourt',
    set: { seenHalls: true },
    go: (S) => S.run(40, 'G.cinematic', { tap: true }),
    opts: PLAY,
    secs: 40,
    cuts: { fight: [0, 22] },
  },
  halls: { stage: 'halls', opts: PLAY, secs: 100, cuts: { enter: [0, 4.2], rotunda: [41.4, 46.2] } },
  door: { stage: 'door', opts: PLAY, secs: 90, cuts: { rise: [1.6, 6.4], boss: [8.6, 16.6], lit: [33, 38.4] } },
  waystation: {
    stage: 'waystation',
    opts: PLAY,
    secs: 130,
    cuts: { yard: [0, 4.5], gate: [4.5, 8.4], stab: [7.5, 8.75], raid: [9.8, 15.2] },
  },
  muster: { stage: 'muster', opts: PLAY, secs: 130, cuts: { ring: [48, 55] } },
  patrol: { stage: 'patrol', opts: PLAY, secs: 110, cuts: {} },
  beacon: { stage: 'beacon', opts: PLAY, secs: 120, cuts: { charge: [0.2, 2.8], battle: [2.8, 12.5] } },
  caravan1: {
    stage: 'caravan',
    set: { seenCaravan: 1 },
    opts: PLAY,
    secs: 90,
    cuts: { line: [2.8, 6.5], over: [13.2, 17.8], rope: [47.2, 49.5], melee: [49.5, 53.5] },
  },
  caravan2: {
    stage: 'caravan',
    set: { seenCaravan: 2 },
    opts: PLAY,
    secs: 90,
    cuts: { rock: [15.8, 20.5], walk: [26.4, 32], veiled: [34.4, 38.8], duel: [50.4, 61.4] },
  },
  caravan3: { stage: 'caravan', set: { seenCaravan: 3 }, opts: PLAY, secs: 70, cuts: {} },
  tents: { stage: 'tents', opts: PLAY, secs: 110, cuts: { dusk: [5.6, 10.2] } },
  tents1: { stage: 'tents', set: { seenTents: 1 }, opts: PLAY, secs: 90, cuts: { camp: [0, 2.2] } },
  tracks: { stage: 'tracks', opts: PLAY, secs: 90, cuts: {} },
};
