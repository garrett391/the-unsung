// The movement check's eyes, run inside the page (test/moves.mjs loads it through the playtest).
// After every frame the playtest steps, it looks at everyone who is in view and notes anyone who:
//   jump      moved more than 0.5 m in a frame without a cut;
//   in-place  walked in place (legs going, not moving) for 0.5 s or more;
//   slide     slid (moving, legs still, no clip playing) for 0.4 s or more;
//   backward  moved backward, or
//   sideways  sideways, to the way they faced for 0.5 s or more;
//   snap      turned more than 0.35 rad in a frame without a cut.
// A cut (the camera jumping) or a covered screen forgets everyone's last place, since a script re-places people there.
// Each note carries the chapter, the beat (G.beat), whether a cutscene was on, and whether enemies were up: in a fight
// men back off, circle and are knocked about, so the fight's notes are listed apart and are mostly not faults.
window.moveProbe = (() => {
  const seen = new Map(),
    notes = [],
    runs = new Map();
  let camP = null,
    camD = null,
    frame = 0;
  const WALKING = ['loco', 'cine', 'chase', 'circle', 'flee']; // the states a figure is on its own legs in: anything else (a blow, a roll, a fall) moves it by its clip
  const DT = 1 / 60,
    wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const nameOf = (c, kind, i) =>
    kind === 'hero'
      ? 'the hero'
      : c === G.corin
        ? 'Corin'
        : kind === 'ally'
          ? `${(c.type && c.type.name) || 'ally'} ${i}`
          : kind === 'enemy'
            ? `${c.title || c.kind} ${i}`
            : `extra ${i}`;
  const note = (kind, who, o) =>
    notes.push({
      kind,
      who,
      stage: G.STAGES[G.stage] ? G.STAGES[G.stage].name : '?',
      beat: G.beat || '',
      cine: !!G.cinematic,
      fight: G.enemies.some((e) => !e.dead && !e.hold),
      t: +G.time.toFixed(2),
      ...o,
    });
  // a condition that lasts: open a run, and note it when it ends if it went on long enough
  const run = (key, on, kind, who, min, c, extra) => {
    const r = runs.get(key);
    if (on) {
      if (r) {
        r.n++;
        if (extra > r.max) r.max = extra;
      } else
        runs.set(key, {
          n: 1,
          x: c.pos.x,
          z: c.pos.z,
          max: extra || 0,
          kind,
          who,
          at: {
            stage: G.STAGES[G.stage].name,
            beat: G.beat || '',
            cine: !!G.cinematic,
            fight: G.enemies.some((e) => !e.dead && !e.hold),
            t: +G.time.toFixed(2),
          },
        });
    } else if (r) {
      runs.delete(key);
      if (r.n * DT >= min)
        notes.push({
          kind: r.kind,
          who: r.who,
          ...r.at,
          secs: +(r.n * DT).toFixed(2),
          x: +r.x.toFixed(1),
          z: +r.z.toFixed(1),
        });
    }
  };
  const flush = () => {
    for (const [k, r] of runs) {
      runs.delete(k);
      if (r.n * DT >= 0.5)
        notes.push({
          kind: r.kind,
          who: r.who,
          ...r.at,
          secs: +(r.n * DT).toFixed(2),
          x: +r.x.toFixed(1),
          z: +r.z.toFixed(1),
        });
    }
  };
  const step = () => {
    frame++;
    const cam = G.camera;
    if (!cam || !G.player) return;
    const d = cam.getWorldDirection(new cam.position.constructor());
    const cut = !camP || camP.distanceTo(cam.position) > 2 || camD.angleTo(d) > 0.5,
      dark = G.ui && G.ui._fade === 1;
    camP = cam.position.clone();
    camD = d;
    if (cut || dark || G.paused) {
      flush();
      seen.clear();
      if (dark || G.paused) return;
    }
    const all = [
      [G.player, 'hero', 0],
      ...G.allies.map((a, i) => [a, 'ally', i]),
      ...G.enemies.map((e, i) => [e, 'enemy', i]),
      ...G.extras.map((e, i) => [e, 'extra', i]),
    ];
    if (G.corin && !all.some(([c]) => c === G.corin)) all.push([G.corin, 'extra', 99]);
    for (const [c, kind, i] of all) {
      if (!c || !c.root || !c.pos) continue;
      const p = seen.get(c),
        who = nameOf(c, kind, i);
      // in view: drawn, in front of the lens, inside the frame, within 60 m
      const v = c.pos.clone();
      v.y += 1;
      const far = v.distanceTo(cam.position);
      v.project(cam);
      const inView = c.root.visible && !c.dead && far < 60 && v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.2;
      const now = { x: c.pos.x, z: c.pos.z, face: c.face, phase: c.phase || 0 };
      seen.set(c, now);
      if (!p || !inView) {
        for (const k of ['in-place', 'slide', 'backward', 'sideways']) run(who + k, false);
        continue;
      }
      const dx = now.x - p.x,
        dz = now.z - p.z,
        moved = Math.hypot(dx, dz),
        sp = moved / DT;
      const want = c.vel ? Math.hypot(c.vel.x, c.vel.z) : 0,
        legs = Math.abs(now.phase - p.phase) / DT,
        busy = !!c.clip || !!c.snared || !!c.lie || (typeof c.state === 'string' && !WALKING.includes(c.state));
      if (moved > 0.5) note('jump', who, { m: +moved.toFixed(2), x: +now.x.toFixed(1), z: +now.z.toFixed(1) });
      const turn = Math.abs(wrap(now.face - p.face));
      if (turn > 0.35) note('snap', who, { rad: +turn.toFixed(2), x: +now.x.toFixed(1), z: +now.z.toFixed(1) });
      // legs going (the stride's phase runs at 1.72 a metre): asked to move at a walk or more, and hardly moving
      run(who + 'in-place', legs > 1.4 && want > 0.8 && sp < 0.3 * want, 'in-place', who, 0.5, c);
      // moving with the legs still: pushed, or carried by a script that set no velocity
      run(who + 'slide', !busy && sp > 0.8 && legs < 0.3 * sp * 1.72, 'slide', who, 0.4, c);
      const off = sp > 1.0 && !busy ? Math.abs(wrap(Math.atan2(dx, dz) - now.face)) : 0;
      run(who + 'backward', off > 2.2, 'backward', who, 0.5, c);
      run(who + 'sideways', off > 1.0 && off <= 2.2, 'sideways', who, 0.5, c);
    }
    for (const c of seen.keys())
      if (
        c.gone ||
        (c !== G.player && c !== G.corin && !G.allies.includes(c) && !G.enemies.includes(c) && !G.extras.includes(c))
      )
        seen.delete(c);
  };
  return {
    step,
    report: () => {
      flush();
      return { frames: frame, notes };
    },
  };
})();
