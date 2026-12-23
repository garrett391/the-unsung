// The eyes of the check on changing detail, run inside the page (test/swaps.mjs loads it through the playtest).
// Everybody is drawn from one of three selves, by how big he is in the picture (src/actors/join.js). After every frame the playtest
// steps, this asks each person in view which one would be drawn (his mesh is asked as three.js asks it), and notes every change:
//   in shot   the camera has not cut since the frame before: he is seen to change;
//   at a cut  he was in the shot before and is in this one, in another self.
// Each note has the chapter, the beat, whether a cutscene was on, from which self to which, how much of the picture's height a man of
// 1.8 m takes there, and how long the shot had been going. A black screen forgets everyone.
window.swapProbe = (() => {
  const NAMES = ['close', 'near', 'far'],
    seen = new Map(),
    notes = [],
    shown = {};
  let camP = null,
    camD = null,
    frame = 0,
    cutAt = 0;
  const selfOf = (m) => {
    const g = m.geometry,
      { range, near, far } = g.userData;
    m.updateWorldMatrix(true, false);
    m.onBeforeRender(G.renderer, G.scene, G.camera);
    if (range) return NAMES.findIndex((n) => range[n][0] === g.drawRange.start && range[n][1] === g.drawRange.count);
    return far && near ? (g.index === far ? 1 : 0) : -1;
  };
  // (what he wore before he changed his clothes is still in one piece, and stands where he left it)
  const on = (m, root) => {
    while (m && m !== root) m = m.parent;
    return !!m;
  };
  const wornBy = (c) => {
    let m = null;
    c.root.traverse((o) => {
      const { range, near, far } = o.isMesh ? o.geometry.userData : {};
      if (!m && ((range && o.isSkinnedMesh) || (near && far && o.visible))) m = o; // (the second: the bare Veiled, halfface.js)
    });
    return m;
  };
  const nameOf = (c, i) =>
    c === G.player
      ? 'the hero'
      : c === G.corin
        ? 'Corin'
        : (c.type && c.type.name) || c.title || c.kind || `extra ${i}`;
  const step = () => {
    frame++;
    const cam = G.camera;
    if (!cam || !G.player) return;
    cam.updateMatrixWorld();
    const d = cam.getWorldDirection(new cam.position.constructor()),
      cut = !camP || camP.distanceTo(cam.position) > 1 || camD.angleTo(d) > 0.35,
      dark = G.ui && G.ui._fade === 1;
    camP = cam.position.clone();
    camD = d;
    if (cut) cutAt = frame;
    if (dark || G.paused) return seen.clear();
    const all = [...new Set([G.player, G.corin, ...G.allies, ...G.enemies, ...G.extras])].filter(
        (c) => c && c.root && c.pos,
      ),
      stage = G.STAGES[G.stage].name,
      sum = (shown[stage] ||= { cine: [0, 0, 0], play: [0, 0, 0] })[G.cinematic ? 'cine' : 'play'];
    all.forEach((c, i) => {
      const p = seen.get(c),
        v = c.pos.clone();
      v.y += 1;
      const off = v.distanceTo(cam.position);
      v.project(cam);
      if (!c.root.visible || off > 60 || v.z >= 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.3) {
        if (p) p.away = true;
        return;
      }
      const m = p && on(p.m, c.root) ? p.m : wornBy(c);
      if (!m) return;
      const self = selfOf(m);
      if (self < 0) return;
      sum[self]++;
      if (p && p.self !== self && !(p.away && !cut))
        notes.push({
          stage,
          beat: G.beat || '-',
          cine: !!G.cinematic,
          who: nameOf(c, i),
          how: cut || p.away ? 'at a cut' : 'in shot',
          from: NAMES[p.self],
          to: NAMES[self],
          tall: +((0.9 * cam.projectionMatrix.elements[5]) / off).toFixed(2),
          off: +off.toFixed(1),
          into: +((frame - cutAt) / 60).toFixed(1),
          t: +G.time.toFixed(1),
        });
      seen.set(c, { self, m, away: false });
    });
    for (const c of seen.keys()) if (!all.includes(c)) seen.delete(c);
  };
  return { step, report: () => ({ frames: frame, notes, shown }) };
})();
