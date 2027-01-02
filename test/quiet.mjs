// How a test goes about the black tents quietly (raid.mjs, playtest.mjs): `page.evaluate(takeMan, [k, go])` has the hero go round behind the
// k-th of `G.sneak.marks` and take him, as a player would, with the strike button. It says how it came out: 'down', 'theirs' (the troop had
// him first), 'half' (in the middle of it, for a picture: call it again with `go` 1), 'seen by <who>'.
export const takeMan = async ([k, go]) => {
  const P = G.player,
    m = G.sneak?.marks[k],
    wait = async () => {
      G.step(1 / 60, true);
      for (let q = 0; q < 12; q++) await null;
    };
  if (!m) return G.beat;
  if (m.theirs) return 'theirs';
  G.cam.yaw = P.face + Math.PI;
  for (let i = 0; i < 60 * 45; i++) {
    if (!G.sneak) return m.down ? 'down' : 'over';
    if (G.sneak.seen) return 'seen by ' + G.sneak.marks.indexOf(G.sneak.seen);
    P.inv = 9;
    if (m.down) {
      if (P.state === 'loco') return 'down';
      if (!go && P.state === 'hush' && P.aT > 0.5) return 'half';
    } else if (P.state === 'loco') {
      const off = G.wrap(m.c.angleTo(P) - m.c.face),
        // (round him at four metres, to whichever side he is on already, until he is at his back)
        a = Math.abs(off) < 2.2 ? m.c.face + off + Math.sign(off) * 0.7 : m.c.face + Math.PI,
        r = m.does ? 0.9 : Math.abs(off) < 2.2 ? (k === 4 ? 2.6 : 4) : 0.9;
      P.walk = { x: m.c.pos.x + Math.sin(a) * r, z: m.c.pos.z + Math.cos(a) * r, sp: 2.7 };
      // (one who walks up and down: wait until he is going the other way)
      if (k === 2 && Math.abs(off) < 2.2) P.walk = null;
      if (G.sneak.at === m) {
        P.walk = null;
        G.press('l');
      }
    }
    if (i % 30 === 0) G.cam.yaw = P.face + Math.PI;
    await wait();
  }
  P.walk = null;
  return 'never reached';
};
