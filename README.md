# The Unsung

A third-person sword-combat game for the browser, built on three.js. This is a ground-up rebuild: an original setting, a new knight with a full combat system, and a cel-shaded night look.

## The story so far

A man nobody knows saves the realm, and nobody sees it. Years later he is a guard captain on the desert frontier. The full outline is in `docs/story.md`.

**Prologue.**

0. **The forecourt**: the court before the doors, where the realm's last stand was broken; lock on and strike are taught on a sentry who holds the breach in the barricade.
1. **The halls**: down through the dead of both sides to the vault; the shield is taught on the way.
2. **The Glass Door**: the end of the fight with the Usurper, and the sealing.
3. **The walk back up**: the same halls, and none of it happened.
3. **The road**: the years between, as cards.
4. **The waystation**: raiders hit the yard where he works; he takes up a fallen guard's sword. Three waves, as the light goes.
5. **The muster**: a trial bout against the column's sergeant, and the clerk asks his name.

**Act I, the first night at the ruins.**

1. **Sparring** with Corin, the squire: a bout against the boy he taught (the moves are taught earlier, by teaching them to Corin at the well picket and the night before the tracks north).
2. **The raid**: raiders come through the breach, then bronze shields.
3. **Holding the Narrows** while the stretchers get through to the sanctum.
4. **Vessa, the Witches' Hand**, who is driven off and will be back.
5. **Dawn**, and the Western Watch's report.

Still to come: the rest of Act I, and gamepad support.

## Controls

| Action | Keyboard / mouse | Touch |
| --- | --- | --- |
| Move | W A S D | Left thumb |
| Camera | Mouse, or Q / E | Drag the right side |
| Strike (chain up to three) | J or left click | STRIKE |
| Heavy (hold to charge; ends a combo) | K or right click | HEAVY |
| Guard (tap just before a hit to parry) | L or Shift | GUARD |
| Dodge (roll, side roll, backstep) | Space | DODGE |
| Lock on | F or Tab | LOCK |
| Throw back a javelin lying near you | R | THROW (shows only then) |
| Pause (camera sensitivity is in here) | Esc or P | II, top right |

Combos: Strike, Heavy is a shield bash that breaks guards. Strike, Strike, Heavy is a rising cut that launches. Strike after a parry is a riposte. Strike after half a second of running is a leaping slash. A javelin on the ground (a miss, or one you parried, which drops at your feet) can be picked up and thrown back.

## Run it

```sh
npm install
npm run dev        # local server with hot reload
npm run build      # static build in dist/, runs from any host or folder
```

Every push to `main` builds the game and publishes it to GitHub Pages (`.github/workflows/pages.yml`). One-time setup: Settings → Pages → Source: GitHub Actions.

## Test

A bot plays every stage in headless Chrome and saves screenshots to `test/shots/`.

```sh
npm run build && npm test
CHROME=/path/to/chrome npm test     # if Chrome is somewhere else
FROM=raid npm test                  # start at a stage (door, waystation, muster, patrol, beacon, picket, caravan, tracks, spar, raid, fallback, hold, vessa)
TO=door npm test                    # stop after the prologue
node test/playtest.mjs phone        # phone-sized touch layout
node test/look.mjs                  # close-up turnarounds of the opening foe and the captain
node test/cast.mjs                  # every look and enemy type, in daylight
node test/halls.mjs                 # a tour of the empty halls
node test/fore.mjs                  # the forecourt (as the war left it, and whole), the road outside, the stair mouth, the pause menu
node test/places.mjs                # the camp (night and dawn) and the waystation yard, empty
node test/gpu.mjs                   # graphics tiers: picked in the menu, a slow device, a PowerVR phone, a lost context, a refused one
```

## Layout

| Path | What it holds |
| --- | --- |
| `src/main.js` | Boot, game loop, stage runner |
| `src/core/` | Shared state (`game.js`), input, synthesized sound effects and title music, helpers |
| `public/music/`, `public/sfx/` | Music and recorded sword sounds, copied as-is into the build (sources and credits in `docs/music.md`) |
| `src/gfx/` | Renderer and post-processing, toon materials and painted textures, particles and sword trails |
| `src/actors/rig.js` | The procedural armored figure every character is built from |
| `src/actors/anim.js` | Poses, attack clips and generated locomotion |
| `src/actors/data.js` | Attack and enemy numbers: tune combat here |
| `src/actors/player.js`, `enemy.js`, `ally.js`, `extra.js`, `missile.js` | The captain, raiders and Vessa, Corin and the soldiers of the line, scripted bystanders, thrown javelins |
| `src/world/` | Level geometry (the ruins and vault in `level.js`, the halls in `halls.js`, the forecourt in `forecourt.js`, the waystation in `waystation.js`, the open frontier in `front.js`, the hollow of the glass drivers in `hollow.js`, the wash of the lost caravan in `wash.js`), collision, sky and lighting; camera |
| `src/story/director.js` | Awaitable waits, tweens and dialogue for stage scripts |
| `src/story/mission.js` | The stages, written as straight-line scripts |
| `src/story/stretchers.js` | The stretcher bearers crossing the Narrows during the hold |
| `src/ui/hud.js`, `index.html` | HUD, dialogue and the chronicle screens |

Development happens on `main`. The earlier proof of concept is kept on the `proof-of-concept` branch.
