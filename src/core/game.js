// Shared game state. Systems import G instead of reaching into each other.
export const G = {
  time: 0,
  rdt: 0,
  hitstop: 0,
  slow: 0,
  shake: 0,
  hurt: 0,
  timeScale: 1,
  focus: 0,
  focusK: 0,
  scene: null,
  camera: null,
  renderer: null,
  player: null,
  corin: null,
  line: null, // what is being said: { who, text, at } (hud.js; actors/talk.js moves whoever says it)
  enemies: [],
  extras: [],
  allies: [],
  spar: false,
  running: false,
  cinematic: false,
  freezeAI: false,
  maxAtk: 2,
  kills: 0,
  stage: 0,
  checkpoint: 0,
  runId: 0,
  confirm: false,
  auto: false,
  hold: null,
  boss: null,
  listeners: new Set(),
  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  },
  emit(kind, data) {
    for (const fn of [...this.listeners]) fn(kind, data || {});
  },
  // Everything the player's sword and lock-on can reach.
  // Under a spar, the partner too: Corin, or any soldier sparring with him (Hale and Brann at the fire, in 'attack' or 'guard').
  targets() {
    if (!this.spar) return this.enemies;
    const s = this.corin && this.corin.root.visible ? [this.corin] : [];
    for (const a of this.allies) if (a.root.visible && (a.mode === 'attack' || a.mode === 'guard')) s.push(a);
    return s.length ? [...s, ...this.enemies] : this.enemies;
  },
};
