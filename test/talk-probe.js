// The eyes of test/talk.mjs, run inside the page by the playtest (TALK=<seconds> between two stills): each line said, who says it (as
// actors/talk.js has it, or `-` for nobody), and how far his head and his hands go while it is up, against the rest of him.
window.talkProbe = (() => {
  const EVERY = window.talkEvery || 1,
    out = [];
  let line = null,
    n = 0,
    mark = 0,
    row = null;
  const place = (c, j) => {
    const e = c.rig.J[j].matrixWorld.elements,
      r = c.root.matrixWorld.elements;
    return [e[12] - r[12], e[13] - r[13], e[14] - r[14]];
  };
  const wide = (b) => (b ? Math.round(100 * Math.hypot(b[1][0] - b[0][0], b[1][1] - b[0][1], b[1][2] - b[0][2])) : 0);
  const grow = (b, p) =>
    b ? [b[0].map((x, i) => Math.min(x, p[i])), b[1].map((x, i) => Math.max(x, p[i]))] : [[...p], [...p]];
  return {
    look() {
      const l = G.line;
      if (!l) {
        line = null;
        return null;
      }
      if (l !== line) {
        line = l;
        n++;
        mark = 0;
        out.push((row = { stage: G.STAGES[G.stage].name, n, l, box: {}, does: new Set() }));
      }
      const by = l.by;
      if (by?.root.visible) for (const j of ['neck', 'haL', 'haR']) row.box[j] = grow(row.box[j], place(by, j));
      if (by?.tk?.does) row.does.add(by.tk.does);
      if (G.clock - l.at < 0.7 + mark * EVERY) return null;
      return `${String(n).padStart(2, '0')}-${mark++}`;
    },
    report: () =>
      out.map(
        ({ stage, n: k, l, box, does }) =>
          `${stage} ${String(k).padStart(2, '0')} ${l.who.padEnd(13)} ` +
          (l.by
            ? `${(l.by === G.player ? 'the hero' : l.by.voice || l.by.type?.name || '?').padEnd(13)} head ${String(wide(box.neck)).padStart(2)} cm, hands ${String(wide(box.haL)).padStart(2)} ${String(wide(box.haR)).padStart(2)}  ${[...does].join(' ').padEnd(12)}`
            : '-'.padEnd(48)) +
          ` ${l.text}`,
      ),
  };
})();
