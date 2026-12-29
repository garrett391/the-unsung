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

**The Western Watch.** The patrol and the beacon, the well picket, the lost caravan, the black tents, and the tracks north, where Book One ends.

The first night at the ruins (the spar, the raid, the Narrows, Vessa, dawn) was the proof of concept. Its stages are kept in `src/story/chapters/later.js` (`LATER`) but are not played: they are to be rewritten for Book Two.

Still to come: Book Two, and gamepad support.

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

## Testing aids

Add `?dev` to the game's address (it is remembered in that browser; `?dev=0` turns it off). With it on:

- every chapter is open in the chapter lists (title and pause menu), and the starts inside a chapter are listed under it (the lost caravan, the black tents, the tracks north);
- **SKIP** (`N`, or the button at the top) runs whatever scene is playing fast, until you have control again. Press it again to stop;
- **END FIGHT** (`X`, or the button) strikes down everyone you are fighting.

## Test

A bot plays every stage in headless Chrome and saves screenshots to `test/shots/`.

```sh
npm run build && npm test
CHROME=/path/to/chrome npm test     # if Chrome is somewhere else
FROM=muster npm test                # start at a stage (forecourt, halls, door, waystation, muster, patrol, beacon, picket, lesson, caravan, tents, tracks)
TO=door npm test                    # stop once that stage is played (TO=door: after the prologue)
npm run moves                       # the same play with the movement check on: who slides, walks in place, jumps or faces the wrong way (test/shots/moves.txt)
npm run lint                        # ESLint, then a check for code swallowed by a // comment (test/comments.mjs)
npm run format                      # Prettier over src/, test/ and tools/
npm run classic                     # makes the old game again, for the CHARACTERS switch in Trials (public/classic*; tools/classic.mjs)
node test/people.mjs                # that switch, from the new people to the old and back, on both screens (`desktop` or `phone` for one)
node test/playtest.mjs phone        # phone-sized touch layout
node test/look.mjs                  # close-up turnarounds of the opening foe and the captain
node test/cast.mjs                  # every look and enemy type, in daylight
node test/halls.mjs                 # a tour of the empty halls
node test/fore.mjs                  # the forecourt (as the war left it, and whole), the road outside, the stair mouth, the pause menu
node test/places.mjs                # the camp (night and dawn) and the waystation yard, empty
node test/gpu.mjs                   # graphics tiers: picked in the menu, a slow device, a PowerVR phone, a lost context, a refused one
node test/cost.mjs                  # what one moment costs to draw on a phone's settings, to compare two builds
node test/broken.mjs                # everybody from all round, looking for broken pixels (after any new shape on a figure)
node test/selves.mjs                # each figure as he is drawn close to, in play and from far off, side by side (ONLY=hale,drover)
node test/memory.mjs                # what the game holds in memory, chapter by chapter, in script and on the graphics chip, to compare two builds
node test/weigh.mjs phone           # draw calls and triangles over the whole game, by chapter, to compare two builds (test/shots/weigh.txt)
```

## Layout

| Path | What it holds |
| --- | --- |
| `src/main.js` | Boot, game loop, stage runner |
| `src/core/` | Shared state (`game.js`), input, synthesized sound effects and title music, helpers |
| `public/music/`, `public/sfx/` | Music and recorded sword sounds, copied as-is into the build (sources and credits in `docs/music.md`) |
| `src/gfx/` | Renderer and post-processing, toon materials and painted textures, particles and sword trails |
| `src/actors/rig.js` | The procedural armored figure every character is built from |
| `src/actors/join.js`, `src/gfx/figure.js` | The pieces of a figure joined into one shape, and the one material everybody is drawn in |
| `src/actors/skull.js`, `head.js`, `headwear.js`, `helm.js`, `wrapped.js`, `src/gfx/faces.js` | The head every bare face is made from; its skin, eyes, hair and beard; open helms, hats and cloths; the closed helm; a head wrapped for the desert; and the paintings of faces |
| `src/actors/dress.js`, `form.js`, `cloth.js`, `plate.js`, `gear.js`, `straps.js`, `hands.js`, `feet.js`, `src/gfx/coats.js` | Who wears what; the sheet all of it is made of; clothes, armour, what they carry, straps and ropes, hands, shoes; and the paintings of all that |
| `src/actors/bed.js` | Somebody asleep on the ground: the blanket over him, his mat, his pack, his boots |
| `src/actors/halfface.js`, `wraps.js` | The half-glass head under the first Veiled's veil, and the cloth he wears |
| `src/actors/anim.js` | Poses, attack clips and generated locomotion |
| `src/actors/data.js` | Attack and enemy numbers: tune combat here |
| `src/actors/player.js`, `enemy.js`, `ally.js`, `extra.js`, `missile.js` | The captain, raiders and Vessa, Corin and the soldiers of the line, scripted bystanders, thrown javelins |
| `src/world/` | Level geometry (the ruins and vault in `level.js`, the halls in `halls.js`, the forecourt in `forecourt.js` and the land outside its gate in `gateland.js`, the waystation in `waystation.js`, the open frontier in `front.js`, the hollow of the glass drivers in `hollow.js`, the wash of the lost caravan in `wash.js`, the clan's camp of the black tents in `tents.js`; what is made by hand in them: its shapes in `craft.js`, gates, doors, carts and columns in `joinery.js`, the Glass Door in `glassdoor.js`, veins of glass and wards in `veins.js`), collision, sky and lighting; camera |
| `src/story/director.js` | Awaitable waits, tweens and dialogue for stage scripts |
| `src/story/chapters/` | The stages, one chapter to a file, written as straight-line scripts (`later.js`: the unplayed first night) |
| `src/story/helpers.js` | What the chapters share: the stage list, shots, lines, moving people, props, the shard, the squad |
| `src/story/mission.js` | Loads the chapters and sets the order they are played in (`ORDER`) |
| `src/story/stretchers.js` | The stretcher bearers crossing the Narrows during the hold |
| `src/ui/hud.js`, `index.html` | HUD, dialogue and the chronicle screens |

Development happens on `main`. The earlier proof of concept is kept on the `proof-of-concept` branch.
