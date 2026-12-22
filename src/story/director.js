import { G } from '../core/game.js';
import { SFX, musicVol } from '../core/audio.js';
import { ui } from '../ui/hud.js';

// Lets a stage be written as a straight-line async script:
//   `await d.talk([...]); await d.until(() => enemiesDead()); await d.wait(1);`
// Everything is polled from the game loop, so aborting a stage is just rejecting what's pending.
export class Director {
  constructor() {
    this.waiters = [];
    this.tweens = [];
    this.ticks = new Set();
  }
  until(fn) {
    return new Promise((res, rej) => this.waiters.push({ fn, res, rej }));
  }
  wait(sec) {
    const end = G.clock + (G.auto ? Math.min(sec, 0.05) : sec);
    return this.until(() => G.clock >= end);
  }
  tween(dur, fn) {
    return new Promise((res, rej) => this.tweens.push({ t: 0, dur: G.auto ? 0.05 : dur, fn, res, rej }));
  }
  // Run fn(dt) every frame until the returned function is called or the stage ends.
  every(fn) {
    this.ticks.add(fn);
    return () => this.ticks.delete(fn);
  }
  update(dt) {
    for (const fn of [...this.ticks]) fn(dt);
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      tw.t += dt;
      const u = Math.min(1, tw.t / tw.dur);
      tw.fn(u);
      if (u >= 1) {
        this.tweens.splice(i, 1);
        tw.res();
      }
    }
    const ws = this.waiters;
    this.waiters = [];
    for (const w of ws) {
      let ok = false;
      try {
        ok = w.fn();
      } catch (e) {
        w.rej(e);
        continue;
      }
      if (ok) w.res();
      else this.waiters.push(w);
    }
  }
  abort() {
    const ws = this.waiters,
      ts = this.tweens;
    this.waiters = [];
    this.tweens = [];
    this.ticks.clear();
    G.talking = false;
    for (const w of ws) w.rej('abort');
    for (const t of ts) t.rej('abort');
  }
  confirmed() {
    if (G.auto) return true;
    if (G.confirm) {
      G.confirm = false;
      return true;
    }
    return false;
  }
  async talk(lines, opt = {}) {
    // (Direction pass, Dec 2026, 2.2 and 2.4.) A line `[null, seconds]` is a beat: the box goes and the scene waits that long. The
    // blip is heard only when the speaker changes, at half what it was; a fourth field `{ quiet: true }` leaves it out.
    // (Owner, 8 Dec 2026: some lines waited for a tap and some went by themselves, and which was which seemed random.) Every line
    // goes by on its own now, timed as a passing line is (1.5 s + 50 ms a character, then 0.3 s): nothing in the game waits for a
    // tap except the cards. The player is still held while a scene talks (G.talking). Music is left alone unless `{ duck: true }`.
    const p = G.player,
      was = p.controlEnabled;
    p.controlEnabled = false;
    G.talking = true;
    let last = null;
    const duck = G.cinematic && !G.auto && opt.duck === true;
    if (duck) musicVol(0.6, 0.5);
    for (const [who, text, pre, o] of lines) {
      // pre: a function run as the line comes up (a cut to whoever says it)
      if (who == null) {
        ui.hideDialogue();
        await this.wait(text);
        continue;
      }
      if (typeof pre === 'function') pre();
      const dur = 1.5 + text.length * 0.05;
      ui.say(who, text, dur);
      if (who !== last && !(o && o.quiet)) SFX.blip(0.5);
      last = who;
      if (G.auto) {
        await this.wait(0.03);
        continue;
      }
      await this.wait(dur + 0.3);
    }
    ui.hideDialogue();
    G.confirm = false;
    G.talking = false;
    p.controlEnabled = was;
    p.buf.a = '';
    if (duck) musicVol(1, 1.2);
    G.pressOkT = G.time + 0.25;
  }
  // A card between scenes. With a prompt (`tap`) each line waits for it: story to read. With none it goes by itself, held as long
  // as it takes to read (owner, 9 Dec 2026: a card that is only a place and a time, the same look, no prompt).
  async chronicle(head, lines, tap) {
    const els = ui.chronOpen(head, lines, tap || '');
    await this.wait(0.8); // the header comes in first
    for (const el of els) {
      ui.chronShow(el, !!tap);
      await this.wait(0.5);
      G.confirm = false;
      if (tap) await this.until(() => this.confirmed());
    }
    if (!tap) await this.wait(Math.max(2.0, 1.0 + (head + lines.join(' ')).replace(/<[^>]+>/g, '').length * 0.04));
    ui.chronFade();
    await this.wait(1.1); // the whole page fades out before the scene goes on
  }
}
