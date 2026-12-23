// The weighing (node test/weigh.mjs): added to the page by the playtest, it draws one frame in every second of play, very small, and
// counts what that frame asked of the graphics card: draw calls and triangles, for the picture and again for the shadows, and how
// much of each was people, how much the place. A phone pays for draw calls in script time and for triangles on its graphics chip.
(() => {
  const R = G.renderer,
    I = R.info,
    rows = [],
    raw = R.renderBufferDirect,
    figs = new Set();
  let now = null,
    n = 0;
  const kindOf = (o) => {
    for (let q = o; q; q = q.parent) if (figs.has(q)) return 'people';
    return 'place';
  };
  R.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    if (!now) return raw.call(this, camera, scene, geometry, material, object, group);
    const c = I.render.calls,
      t = I.render.triangles;
    raw.call(this, camera, scene, geometry, material, object, group);
    const post = camera.isOrthographicCamera && scene && !object.castShadow && !object.parent,
      k = post ? 'post' : (scene === null || camera !== G.camera ? 'shadow ' : 'picture ') + kindOf(object);
    const e = (now[k] ||= [0, 0]);
    e[0] += I.render.calls - c;
    e[1] += I.render.triangles - t;
  };
  G.composer.setPixelRatio(0.2);
  const draw = () => {
    figs.clear();
    const all = [G.player, G.corin, ...G.allies, ...G.enemies, ...G.extras].filter(Boolean);
    for (const c of all) figs.add(c.root);
    now = {};
    I.autoReset = false;
    I.reset();
    G.composer.render();
    I.autoReset = true;
    const sum = (i, re) => Object.entries(now).reduce((a, [k, v]) => a + (re.test(k) ? v[i] : 0), 0);
    rows.push({
      stage: G.STAGES[G.stage].name,
      beat: G.beat || '-',
      cine: !!G.cinematic,
      t: +G.time.toFixed(1),
      seen: all.filter((c) => c.root.visible).length,
      calls: I.render.calls,
      tris: I.render.triangles,
      people: [sum(0, /people/), sum(1, /people/)],
      shadow: [sum(0, /shadow/), sum(1, /shadow/)],
      geo: I.memory.geometries,
    });
    now = null;
  };
  window.weighProbe = {
    step() {
      if (n++ % 60 === 0) draw();
    },
    report: () => rows,
  };
})();
