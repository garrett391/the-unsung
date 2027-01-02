# The Unsung: notes for Claude

A third-person sword-combat game for the browser, in three.js. It is a story campaign in chapters, built one batch of the owner's playtest notes at a time.

**The docs:**
- `README.md`: controls, scripts, file layout.
- **`docs/bible.md`**: the design rules as they stand now: telling, picture, sound, HUD, cast, places, what to protect. Read it before any story, scene, art, sound or UI work.
- **`docs/story.md`**: the story outline. It is solid up to the sergeant's death in the tracks north, and only pointers after that.
- **`docs/notes-log.md`**: the dated log of every batch of notes since November 2026 and what was built for it. It is not loaded automatically. Before changing a stage, a system or a helper, grep the log for its name: most entries say why a thing is as it is, what was tried and dropped, and which test shoots it.
- `docs/music.md`: tracks, prompts, sound sources and credits.
- `docs/models.md`: models downloaded and not used, with their credits.
- `docs/director-audit.md`: the December brief, now built; its "What to protect" is copied into the bible.
- `docs/direction.md`: an older brief, overruled by the audit where they differ.

## Where things stand

- Work happens on `main`. The old proof of concept is on the `proof-of-concept` branch: don't build on it.
- Every push to `main` deploys to GitHub Pages (`.github/workflows/pages.yml`). Push only when the owner says so ("push main").
- **Book One is the campaign.** Its stages, in order (`STAGES` in `src/main.js`; checkpoints and chapter list in `ACTS`, labels in `LABEL`):
  - forecourt, halls, door, ascent: the prologue;
  - road: cards;
  - waystation, muster;
  - patrol, beacon, picket, lesson, caravan, tents, tracks.
- The first night at the ruins (`intro` to `dawn`) is the proof of concept. It is in `LATER`, unreachable; old saves inside it map to `tracks`.
- Latest work (Dec 2026): the Tallymen and their rope (19 Dec), the lost caravan (`caravan`) and the black tents (`tents`, the rescue of Corin); every move is taught in the one `lesson` chapter, to Corin, who only looks on. The end of `caravan` runs in order since 19 Dec (fifth batch): the quiet, the one on the rocks, the duel with the squad standing by (his blade lights, then the corporal's shard, and he keeps them back: 'hold'), the walk back, the javelin and the boy taken north, the wall at the narrows' mouth, the end at the bend; retries by `G.seenCaravan` 1 to 4. The tail of `docs/notes-log.md` has the detail.
- The caravan's duel ends in a short scene since 22 Dec 2026: the first Veiled is `spare`, and at 1 hp the corporal cuts his veil off, his half-glass face is shown, and a heavy blow puts him down (beats `bare`, `face`, `blow`; `test/veil.mjs` shoots it at real timing). His head and his cloth were made again on 23 Dec, before everybody else's (`halfface.js`, `wraps.js`, `hands.js`: "The bare Veiled" in the toolbox).
- The graphics audit (23 Dec 2026) made everybody again: joined into one shape each (the notes log's twenty-eighth batch), then the faces (twenty-ninth), then the bodies (thirtieth), then how all of them look from farther off (thirty-first), each weighed against the build before. On `main` since 23 Dec 2026.
- The faces were made again on 24 Dec 2026 (the thirty-ninth batch: the owner had found some of them uncanny). Judge any change to them on portraits beside the build before (`test/faces.mjs`).
- The objects are being brought up to the people since 24 Dec 2026 (the fortieth batch): the Glass Door and the vault, the waystation's gate, doors, windows, cart and sacks, the forecourt's gate and carts (all on `main`), then the caravan's wagons and loads, the shard and Wren's piece, the picket's well, trough, stores and logs, and every fire (the forty-first batch), then the hollow's door of glass and the glass people round it, and all the small things of the waystation, the forecourt and the halls (the forty-second batch). Only the camp of the ruins is left as it was: no chapter that is played shows it.
- The stonework of the forecourt, the halls and the vault (obelisks, fallen columns, arches, ribs, steps, the round window, the runner, rubble, roofs) was made again on 28 Dec 2026 (the forty-eighth batch).
- The land outside the forecourt's gate was made again on 29 Dec 2026 (the sixty-second batch; `src/world/gateland.js`): ground, road, trees, mesas and a farm, whole in the evening and burnt in the war. It is only looked at.
- The land outside the waystation's gate was made again on 30 Dec 2026 (the sixty-ninth batch; `src/world/wayland.js`), and with it the mesas on the skyline of every open place (`mesa.js`) and the top of the sky by day and at dusk.
- The bodies were measured against real ones on 24 Dec 2026 (the forty-third batch): everybody's legs are 7 cm longer and the trunk as much shorter (`tall`, one number a build), the short hems are higher, and Corin (one size in every chapter, `BOY_SCALE`), the clan's child and its women have builds of their own.
- The code of that audit was looked over on 23 Dec 2026 (the notes log's thirty-sixth batch): a leak at every retry, empty draw calls and work on places not shown were put right; what is left for the owner is there (which self an upright phone draws, the shadow of a place as one shape, the memory places take).
- **The old people can be switched back to** (Trials, CHARACTERS: NEW / OLD; owner, 23 Dec 2026, to compare them on his phone). OLD is the whole game as it was at `a156e0e`, before the first detailed face, built once and committed: `public/classic.html` and `public/classic/`. Never edit those by hand; `npm run classic` makes them again (`tools/classic.mjs`, `tools/classic.patch`). It is frozen: new chapters do not go into it, and for a checkpoint it does not know it has no CONTINUE, so take the switch away (the head of `tools/classic.mjs` says how) before a new chapter ships. `src/ui/people.js` is in both games. `test/people.mjs` checks it.
- From "We go now, or none of us goes." to the end of the black tents all was made again on 1 Jan 2027 (the eighty-first batch; the owner's plan): a Tallyman's knotted cord goes from hand to hand, the sergeant's whole troop goes, the camp is played quietly (`stealth.js`) and every man put down there is one fewer in the one fight, the clan's child ends the silence, the chief has a figure of his own (`clanchief`; the horned `chief` is the waystation's), the clan's dead lie in a row in the morning. `G.seenTents`: 1 the rim, 2 the camp awake, 3 first light. `test/raid.mjs` films it.
- The code was tidied on 22 Dec 2026 with no change to the game: `mission.js` split into a file per chapter, a scan for code swallowed by comments, Prettier and ESLint, and the movement check saved as a test. The build before it is commit `ffeec29` (tag `pre-cleanup-2026-12-21`). `.git-blame-ignore-revs` names the commit that only reformatted.
- The owner hand-plays every build on desktop and phone. The headless bot is a regression check, not a judge of timing or feel.

## Decisions already made

The full set is in `docs/bible.md`, section 2. The ones that bite in code:
- **Original IP only.** No Nintendo names, characters, places or move names.
- **The hero is unnamed**, and nobody asks his name.
- **Combat feel is the core asset.** Don't touch `ATK` in `data.js`, the player's clips, or gameplay hitstop and shake as a side effect. Changes to feel are the owner's call, in small steps.
- **Browser only, phones included.** Every feature needs touch controls and must run acceptably on a phone.
- **Graphics quality** is decided only in `src/gfx/quality.js` (`PRESET` rows per tier, read as `G.gfx.<field>`; bad drivers go in `KNOWN`). No `coarse` or screen-size checks for quality anywhere else.
- **Characters are built in code** (`src/actors/rig.js`) with keyed poses and generated locomotion (`src/actors/anim.js`).
- **Collision is simple:** walkable areas (rectangles; circles on open sites) plus round obstacles (`confine` in `level.js`); open sites have a heightfield. Add Rapier only when levels need stairs or overhangs.

## How the code fits together

**Core.**
- **`G`** (`src/core/game.js`) is the shared state; systems import it rather than each other. `G.emit` / `G.on` carry events: `kill`, `playerDead`, `struck`, `landed`, `flanked`, `rising`, `javelin`, `rush`, ...
- **Combat numbers:** `src/actors/data.js` (`ATK` for the player, `TYPES` for enemies, `LOOKS` for how everyone is dressed, `FACES`, `SQUAD`). Tune enemies there first.
- **Poses** are flat `Float32Array`s (3 Euler angles per joint in `JN` order, then a hip offset). `P({...}, base)` builds one; `C(dur, [t, pose, ease], ...)` builds a clip; named ones live in `PZ` and `CL`.

**Stages** are async scripts on the `Director` (`src/story/director.js`). Since 22 Dec 2026 each chapter has its own file:
- `src/story/chapters/<stage>.js` holds one chapter (its `stage('<name>', { ... })` and the helpers only it uses); `later.js` holds the unplayed first night.
- `src/story/helpers.js` holds what chapters share (everything under "Stage helpers" below). A helper that a second chapter comes to need moves there, with `export`.
- `src/story/mission.js` only loads the chapters and sorts `STAGES` by its `ORDER` list: a new chapter is a new file, an import there and a name in `ORDER`.

What a stage script has:
- `talk`, `wait`, `until`, `tween`, `every`, `chronicle`.
- `wait` and `tween` run in **real time**. Under slow motion, use a game-time wait (`gw` / `slowly` in the stages that have them).
- `setup()` runs only when a stage is started directly (first load, retry, chapter pick), so it must build the whole world for the stage.
- Stage fields: `checkpoint`, `cards: true` (keeps the music playing when picked, because the chapter opens on cards).

**The game loop** (`src/main.js`): `runFrom`, saves, the chapter list.
- Saves store the stage's name (`the-unsung.checkpoint`), so never rename a checkpoint stage.
- `LESSONS` says which chapter teaches which `taught*` flag.
- `fresh()` clears the `seen*` / `taught*` flags when a chapter is picked.
- **Back to the title** (`G.toTitle()`: QUIT TO TITLE, and the end of the book) does not load the page again since 29 Dec 2026: that cost as long as opening the game. `G` is put back to what it was when the page had loaded (`blank`), and so is who listens; `resetWorld` does the rest. So a chapter or a system that keeps something of its own outside `G` (a `let` at the head of a file) sets it at its start. Never `location.reload()` for it.

**`G.resetWorld(o)`** builds a stage's world. Its options:
- `site`, `sky` (a name or `[a, b]` for `setDawn`), `player: [x, z, face]`, `look`;
- `after`, `before`, `gate`, `quiet`, `amb`, `pull` (the wind of the seal is not stopped);
- `corin`, `corinLook`, `corinScale`.

It clears enemies, allies, extras, props, blood, beams, glass, the letterbox and the HUD.

**Places.**
- `level.setSite(name)` switches walkable ground, obstacles, sky and light. The place left behind is let go from the graphics chip (`PLACES`) and is sent there again if he comes back: a new site needs its group in that list. A place not shown is also left out of three.js's walk of where everything is; all of it is worked out again in the first frame it is shown.
- The sites, each with its own file in `src/world/`: `ruins` / vault (`level.js`), `halls`, `fore`, `way`, `front`, `wash`, `hollow`, `tents`.
- **Ground height:** `G.level.height(x, z)`. `Char.animate` sets `pos.y` to it every frame, so anything placed relative to a figure adds `pos.y`; never assume the ground is at 0. `G.level.lay(mesh, x, z, ...)` lays a flat thing along the slope.
- **The forecourt has ground of its own** (`gateland.js`), not the sheet the camp and the waystation share. Its land is seen through the gate and nobody walks on it; what changes with the war goes in its `war` or `whole` group, and `look(after)` switches them and the sand's colour. `ONLY=road node test/court.mjs` shoots it.
- **So has the waystation, outside its walls** (`wayland.js`, 30 Dec 2026): raiders and the guard come and go there (its head says where), so nothing stands in their way and it is level. `ONLY=way` shoots it at its three hours.
- **What both are made of** is in `land.js`: `landscape(hl, tint, q)` gives `road`, `tuft`, `grown`, `mound`, `heap` (sand against a wall or a stone), and `rippled()` the ripples.
- **A mesa** is `MESA.of(r, h, { sx, tilt, ta, ph, seed, falls, far })` with `mesaMat()` (`mesa.js`); in a place, through the waystation's `kit.mesa` (its outlines come from one run of random numbers: give a new one a `seed` of its own, or every one after it changes). `far` for one seen only as an outline; `falls: []` for one something stands on. `ONLY=mesa node test/court.mjs` shoots every skyline.
- **A sky by day or at dusk has `high`** (`level.js`): how far up its darkest blue is reached. Without it that is a quarter of the way, a dark band along the top of the picture.
- **Open sites** share `openArea` / `openSheet` / `rockSet` (`front.js`), and each needs the hooks the wash and the hollow have in `level.js`.

**Input** (`src/core/input.js`).
- Mouse buttons use `mousedown`/`mouseup`, and heavy and guard state is resynced on every event. `releaseAll()` runs on blur, pause and pointer-lock loss.
- `G.talking` is true during dialogue. `G.paused` freezes everything.
- `G.auto` makes dialogue and waits skip (the playtest), and `G.step(dt, true)` steps a frame without drawing. `G.manual` lets a test step and draw by hand.

## Toolbox

The helpers most stage work uses. Grep `docs/notes-log.md` for any of them for the story behind it.

**Figures.**
- **How one is drawn** (23 Dec 2026; `src/actors/join.js`, `src/gfx/figure.js`): `rig.js` still builds a figure piece by piece, but the pieces are joined at the end into one skinned shape (`Worn`), with a second for his sword and a third for his shield (`Held`), all in one material that everybody shares. A person costs two or three draw calls, not 120.
  - `M(colour, { map, side, shine, flat, skin, own })` is a colour of his: a slot in his palette (`SLOTS`, 40 of them), taken when something is first made in it. The same colour asked for twice is one slot, unless it is `own` (what changes by itself: eyes, hair, blade, the shield's face). Out of slots he uses the nearest colour he has; `node test/broken.mjs` says who does.
  - `also(m, { map, side })` wears a slot another way. In what `mk` is given, `two: true` draws both sides of a shape (cloth), and `two: 'in'` its inside too, dark, from near by (armour one can see into).
  - `mk(geo, m, joint, x, y, z)` puts a piece on and returns **only its place** (position, rotation, scale: set them at once, they are read when the pieces are joined). There is no mesh to a piece: nothing can be hidden, moved or recoloured by itself afterwards unless it hangs on a joint of its own or has a slot of its own. A shield comes off with `rig.unshield()`, and not by hiding `J.shield`: the strap on his arm and the grip in his hand are part of him.
  - A colour of a figure is changed through its slot: `rig.hair.setHex`, `rig.bladeMat.color`, `slotColor(pal, i)`. `emissive` lights all of him (a hit); `glow` only the slot given as `lit` (the blade as it is charged, the shield's face as it comes up).
  - What people wear is painted in `src/gfx/coats.js`, near white, one layer each of one texture array: a painting used on a figure (`map: 'leather'`) must be in the list in `figure.js`.
  - Every shape has lighter selves: `mid` in play (from three metres to twelve or so: the one mostly seen), `far` (or points of its own, `rough`) from farther off and always for the shadow. Only the first is dear, and only a close shot draws it. **Look at a new shape in all three:** `ONLY=hale node test/selves.mjs` lays them side by side (`LAYERS=1` lists what comes out through what). The lighter ones take every second or fourth row, so name the rows that carry the shape (its ends, a trim, a turned edge) in `even(n, near, far, rough)` or `at(list, near, far, rough)`, and leave 5 mm between two layers.
  - Rough layers go through each other, so from far off each thing counts as some millimetres nearer the farther out it is worn: `over: ON.<what>` in what a piece is worn in (`ON` in `figure.js`). A new thing to wear needs one, or it lies under everything. What is on him in a material of its own (glass, a rope) needs `outermost(material)`, or from far off it is gone into him. `low` on a point puts that point under all of it (a neck in its collar).
  - **Which self is drawn** is said in `src/gfx/selves.js` (`selfOf`), and nowhere else (owner, 23 Dec 2026: people changing their detail as he looked at them seemed "not properly loading"): the right one as a shot begins, never a rougher one while it lasts in a cutscene, and in play only well past the line. How small somebody is before he gets the roughest is `far` in `quality.js`. A shape may say `userData.low` (it lies on the ground: nearer lines). `test/swaps.mjs` counts who is still seen to change.
  - While a shape's `rough` points are worked out, `OFF.far` is true (`form.js`): leave out what is too small to be seen from there (the dark of a groove, a rolled edge). `trim` in `edged` keeps a band of another colour from running.
  - `rig.skel.dispose()` when a figure is thrown away (`Char` does it). `trimFigures()` runs in `resetWorld`: joined shapes nobody wears any more are dropped there. `setStill` is for figures that never move (`bakeFigure`: the dead in the halls, the glass drivers; `afar: true` for one no camera comes within two and a half metres of: he has no close self, and is a third of the size; `bakeGear(look, 'helm' | 'hat' | 'shield' | 'sword' | 'blade' | 'boots')`: a thing of his lying about).
- **Faces** (23 Dec 2026; `src/actors/skull.js` the sculpt, `head.js` skin, eyes, hair and beard, `headwear.js` what covers it, `src/gfx/faces.js` the paintings):
  - A new face is a row of numbers in `FACE` (`data.js`) and `face: FACE.<name>` in the look; what is left out is the usual man (`MAN` in `skull.js`). `kind` picks the painting.
  - What a face says when it says nothing is in three numbers of its row: `corner` (the corners of his mouth up or down), `browIn` (the inner ends of his brows: up, troubled; down, stern), `browY`. A millimetre is a lot. **A face that has to change in a scene** has `feels: true` in its row (2 Jan 2027; only Corin's): `c.mood = 0.6` is troubled, `1` horror, `0` as he was cut (`lively`, `head.js`; `MOOD=1` in `faces.mjs`). Only a face with no beard, no moustache and no `brows`: those do not go with it. For somebody young: `big` (his eyes, lids and all), not `eyes` (how far open: much over 1.05 is a stare).
  - Skin has a light of its own, soft where all else has four bands (`skin: true` on a colour, `SKINNED` / `fleshLight` / `flesh` in `figure.js`); so paint little light and shade into a face, and lines as folds, wide and faint (`soft` in `faces.js`).
  - The sculpt's grid has the lids **shut**, and opens them as each face is made. Anything painted near the eyes goes through `at()` in `faces.js`, which asks `underLid` (`skull.js`) where a place seen on an open eye is on the grid.
  - **To judge faces, `node test/faces.mjs`** (portraits of everybody on sheets, one build beside another with `BESIDE`; `LIDS=1` with their eyes shut). Look at them side by side with the build before: one face alone always looks all right.
  - `lids` on a figure (0 to 1) holds his eyes shut for a scene; `lie()` and death do it by themselves, and he blinks by himself (`rig.face.live`).
  - `ready(...looks)` (`char.js`) makes looks ahead of time, and has each drawn once, deep under the ground, in the frames a fade up draws first (`drawOnce`): a phone stops for what is new to its graphics card. Call it under a black screen, before the fade, for anybody who comes into view for the first time in the open. `lookOf(kind, lives)` is an enemy's look.
  - A shape for a figure is made of points (`shapeOf` in `head.js`): each says its colours (`a` toward `b` by `k`), how light it is (`c`), and which joints it goes with (`much`, or `on` over the `bones` given to `mk`). `userData.mid` / `.far` are its selves for farther off.
  - Run `node test/broken.mjs` after any new shape: a point with no way it faces makes black blocks over the whole screen, and a shape can be inside out without its being plain what is wrong.
- **A hand whose fingers move** (`src/actors/fingers.js`, 27 Dec 2026): everybody's hands are one shape, shut or loose, that goes with the wrist. For something he holds up and looks at, `jointedHand(rig, look, 'L' | 'R')` (`rig.js`) gives him another in place of it, bare or in his gauntlet, until `away()`; his look needs `fists: true`. What it does is a row of `GRIP` (`flat`, `reach`, `hold`, `shut`; `haft` round a hilt and `leave` off it: how he lays his sword and shield down is `laysDown` in `waystation.js`), and `hold(a, b, k)` goes from one to another. The hand is palm up when `haL` is turned about 1.35 on y (`haR`: -1.35).
- **A sword put up** (`sheathe`, or `wTip.parent.visible = false`; 2 Jan 2027): the right hand of anybody armed is a fist made for a hilt. `rests: true` in his look makes it twice, and it hangs open by itself whenever his sword is out of it, unless he is at a chore done with a shut one (`FISTS`, `char.js`). The sergeant, the lieutenant and the two guards of the muster have it; anybody else who is looked at with his sword put up needs it.
- **How they walk:** `locoPose` (`anim.js`) for the player and an Extra; `stepPose` for an Enemy and an Ally (`steps`), who side-step round a man. `loosen` is what the hero alone has over it at a run (`loose`: his trunk winds, dips and gives, each part a little after the one under it). After a change to either, `node test/circle.mjs` (`KIND=lone` and so on).
  - **Whoever wears a long robe and does not fight** (`gowned` in `dress.js`: the two clerks, the elder, the clan's women and child; 29 Dec 2026) walks by `gownPose`: short steps, each foot put where it is to stand and his knee worked out from that, so that it does not slide. The front and the back of the robe hang on joints of their own between his legs (`panel`, `form.js`; `bendsRobe`, `cloth.js`), and go with whichever leg is foremost, or hindmost. Keep his pace at 1.25 or under. The Veiled fight in a robe and are not in this.
  - To judge a walk, `node test/walk.mjs` (`ONLY=<look>:<pace>:<size>`, `PHASES=16`, `DIST` and `TAG` for another build): one stride of each from four sides, and how far the foot he stands on slides.
- **How they talk** (30 Dec 2026; `src/actors/talk.js`, laid over the pose in `Char.apply`): while a line is up (`G.line`), whoever says it shifts his weight, nods on his words and has a gesture of a free hand (`GESTURE`, picked by the words in `gestureOf`), and in a scene the others turn their heads to him. No stage has to ask for it. Nobody's lips move (owner).
  - He is found by the label on the box: `voice` on the figure or in his look, or his title, or his kind. **Somebody new who speaks under a label that is not his title needs a `voice`,** or nobody moves.
  - It keeps off whatever a script does: a clip, `lookY` / `lookP`, `work`, `plead`, `point`, a guard, the shard in his hand. `c.arms = 0` keeps his hands down, `c.still = true` leaves him out altogether; both are taken off again after the beat.
  - `finger(c, look)` (`helpers.js`): a right hand with its first finger out, for `point`; call what it returns to give him his own back.
  - `node test/gestures.mjs` lays the gestures side by side; `node test/talk.mjs` (`FROM`, `TO`, `phone`) shoots every line of a chapter, a still a second, and lists who says it and how far his head and hands go.
- **Bodies** (23 Dec 2026; `src/actors/dress.js` says who wears what, from his look):
  - The shapes: cloth in `cloth.js`, plate in `plate.js`, what is carried in `gear.js`, straps and ropes in `straps.js`, hands in `hands.js`, shoes in `feet.js`, the closed helm in `helm.js`, a wrapped head in `wrapped.js`. What they share is in `form.js`.
  - `form(key, U, V, f, { down })` is a sheet laid on the man under it (`onTrunk`, `onArm`, `onLeg`: round it, along it, off it). It faces outward when `u` goes round toward his left and `v` up; give `down: true` if one of the two goes the other way, or it is inside out: an open sheet is not seen, and of a round thing one sees the far wall, lit from the wrong side. `wound: true` for one whose lines climb as they go round (a head-wrap: a line kept level catches each turn of it at another place, and from farther off that is blotches).
  - `bendsArm`, `bendsLeg`, `bendsTrunk` say which joints a place goes with (at most four a point). `between` (`form.js`) is a joint that turns half as far as the one below it: elbows, knees and shoulders bend round it, and their plates hang on it. `loose(on, by, { prone, lap })` is one that sinks toward the ground as `on` lies level: cloth that hangs from him goes with it, and lies down when he does (`prone`: how far when he is on his face; `lap`: it slips off a knee drawn up as he sits on the ground).
  - A look may also have `jerkin` (a leather coat of that colour), `tally: n` (a Tallyman's knots), `snap` (his blade broken off that far from the guard).
  - **How somebody is built** is one row of `BUILD` in `src/actors/build.js` (`man`, `elite`, `great`, `heavy`, `lean`, `woman`, `slight`, `clerk`, `boy`, `child`), asked for by `build` in his look; without it, `fem` gives `woman`, `plain` gives `lean`, and the rest are `man`. Every shape is still made to the measure of one man, and each point and joint is moved once as he is joined (`refit`): nothing more to draw, and no clip or pose knows of it (his shoulders are farther out, his hands are where they were). So make a new shape on the usual man, and look at it on a `heavy` and a `lean` one. The bare Veiled has a measure of his own. `skull` (how many times as large a head) may stand in a look too.
  - **How long his legs are** is `tall` in that row (metres more than the clips are keyed for, and his trunk as much shorter). A script never sets the height of anybody's hips: `rig.stand(x, y, z)` takes what a pose says and has his feet, or his knee, on the ground. What is hung against somebody's chest goes on `rig.breast` and not on `rig.J.chest`, which is nearer his shoulders the longer his legs are.
  - **To judge bodies, `node test/bodies.mjs`** (everybody in rows from far off through a long lens, at the sizes the chapters use; `POSE=kneel` and so on; one build under another with `BESIDE`).
  - Something laid against a body (a javelin, a shard, a rope) is placed by looking at it from the side, on the one who has it.
  - **Lying:** `PZ.prone` (face down) in `anim.js`; `PZ.back`, `PZ.prone2`, `PZ.side`, `PZ.back2`, `PZ.crawl` in `halls.js`. They lie on the floor with the sword flat. `PZ.d2` and `PZ.down` are what a fight leaves, with an arm in the sand: they belong to the player's clips. On a slope, `lieOn(c, k)` (`helpers.js`; 1 along the ground, 0 level again).
  - **Asleep in a camp:** `asleep(to, on, list)` (`front.js`) makes beds the first time they are shown (`actors/bed.js`, `bakeSleeper` in `rig.js`: a real head, a blanket over him, a mat, a pack; `kit`: his boots and helm set by), each bent to the ground under it. One of them is one draw call. The well picket, the caravan's drivers and the black tents have them.
- **`Player`** (`G.player`, `P` in stages):
  - `walk = { x, z, sp }` walks him to a point;
  - `state = 'cine'` lets a script play clips on him; `controlEnabled`, `calm`;
  - `lookY` / `lookP` / `lookR` (eased; `lookR` tips his head to one side); `stepRound` (steps when a script turns him);
  - `noLayer` (draw a clip exactly as keyed); `wear(look)`; `fixed`.
- **`Enemy`** (`G.spawn(kind, x, z, { rise, vault, lives, spare, look, scale })`):
  - fight state: `hold`, `mark` (fight an ally), `post`, `spare` (hp stops at 1), `freezeAI` (all), `puppet`;
  - getting up: `lives`, `stay`, `upClip`;
  - defence: `ward`, `turns`, `firm`, `dmgK`; `drives` in his type (light strikes don't stop a swing he has begun), `braces` (seconds: put off his balance once by light strikes, he turns them on his blade for so long); a move with `run` is a charge, ending in its `cut` (`CHARGE` in `muster.js`; `charges` in his type);
  - script hooks: `haul`, `standFace`, `keep`, `title`, `litK`;
  - `flee()`; `startMove(i)`; `layer` (a pose laid over everything);
  - `duel` (the squad leaves this one to the hero).
- **The rope** (`src/actors/snare.js`; `TYPES.tallyman` casts it):
  - `c.snared` is set on whoever is held (the player or an Ally): arms pinned, no guard, slowed. The player breaks it with `NEED` strike presses; a blow on the holder cuts it; any cutscene lets go.
  - `G.snareMax` (lines out at once, 2 by default); events `cast`, `snared`, `loosed`; `cord()`, `loopOf()`, `tally(c)` (the hank at his belt) build the rope for a scene. `coilOn(c)` hangs a coil over his left hand (`.put(x, z)` lays it on the ground); `woundOn(c)` binds two wrists held about 8 cm apart (`removeFromParent()` cuts them loose).
  - How it moves is in `lasso.js` (2 Jan 2027): `c.whirl = whirlOf(c)`, then `begin(sec)`, `visible = true`, `c.hank.held = true` and `spin(dt)` each frame (true once a turn: its sound); his arms come from it by themselves, over a clip that only says how he stands (`PZ.swings`). `lineOf(c)` is a line that is out: `after(c.whirl, v)` lets go, then each frame `fly(u, v, x, y, z)`, `taut(place, slack)` or `lies(u, x, z)`. `nooseOn(c)` hangs the loop from his left hand. `node test/whirl.mjs` lays it all out, moment by moment.
  - `test/snare.mjs` plays it. `P.inv` makes every cast miss, so a shot script that keeps the hero unhurt never sees him roped (`ROPE=1` in `bend.mjs`).
- **A man beaten to his knees who speaks:** `speaks = true` (he is `dead` as the fight has it); take it off as he gets up, or his head is lifted on his feet too.
- **Going quietly** (`src/actors/stealth.js`, 1 Jan 2027; only the black tents use it):
  - `G.sneak = sneaking(marks, { down, screens })` while it lasts, `null` when it is over (the stage clears it; `resetWorld` does too). A mark is `{ c, sees, asleep, seat }`, `c` an Extra and no enemy yet; `does` in place of a man is something to do there with the same button (`word` its prompt, `when` from when on). It says `at` (who is in reach), `seen` (who saw him), `busy` (somebody is being put down). The player's low walk, the shield on his back, the strike button and its prompt all follow from `G.sneak`.
  - `takeDown(who, c, seat)` is the same for anybody else, run by the script every frame (`second` in `tents.js`: the troop's). `crouch(pose, k)` is the low walk as a layer, `sling(rig, on)` the shield on a back.
  - A test goes about it with `takeMan` (`test/quiet.mjs`).
- **The Tallyman's cord in a hand:** `cordIn(d, c, look, side, { at })` (`helpers.js`), made by `knotted()` (`snare.js`).
- **The bare Veiled** (`src/actors/halfface.js`; a look with `half: true`, which only `TYPES.lone` has): one head cut from one shape, `faceAt(th, v)`; the skin, the glass, the lips and the teeth are all laid on it by the same two numbers.
  - `readyHalf()` makes it ahead of time (0.3 s on a desktop, 1.5 s with the CPU slowed four times): the caravan calls it while its card "The next day." is read, when nothing moves. A stage calls `readyLone()` (`caravan.js`) where the screen is black: it makes one of him and has him drawn there (`drawOnce`), bare and veiled, so that no shader loads in view.
  - `rig.unveil(on)`; `rig.half.at` (where he looks; null: at the hero), `rig.half.lids` (0 open, 1 shut), `rig.half.life` (the light in his eye; null: as the fight has it), `rig.half.sunk` (1: his glass a little back inside his head, for a look at him from the side that is a man's; edges of it stood past his brow and lip).
  - **Cloth** (`src/actors/wraps.js`; `halfBody` puts it on him): a robe, a sleeve or a mantle is one sheet that bends with the joints, as skin does (`bends`, up to four a point), and hangs: an extra joint (`hung` in `halfface.js`) sinks toward the ground as its limb lies level. `clothMat` is the weave, `scrapOf` the rag his veil becomes, `shadeOf(w, h)` the dark laid close under something that rests on the ground, for a close shot. Hands, boots and hilt are in `src/actors/hands.js`.
  - **Near and far:** every shape of his has a lighter self, about a quarter of the triangles (`twoWays`, `net`, `joined`, `rougher` in `wraps.js`), and `hanger` in `halfface.js` draws that one from about five metres off and always for his shadow. The two are kept by name (`geometry.userData.near` / `.far`), and every one of him shares them: never take `geometry.index` for the fine one, it is whichever was drawn last. Any figure made this fine needs the same.
  - Its meshes have `renderOrder = -1`: drawn before the land, a close-up is a fifth quicker and looks the same.
- **`Ally`** (`G.enlist({ soldier, name, look, scale, slot, at })`; `G.corin`):
  - placing: `slot`, `post` / `postSp` / `postR`, `fallIn(h, lag)`;
  - modes: `setMode('cine')` (nothing brakes it), `standBy`, `rally()`;
  - `wear(look, scale)`; `layer`; `guard`.
- **`Extra`** (`src/actors/extra.js`, a scripted bystander):
  - moving: `go`, `watch`, `lie`, `lookY` / `lookP` (raw: tween them), `unbound`;
  - life: `idle` / `live` (breathing), `work` (chores: `crank`, `lift`, `carry`, `load`, `take`, `put`, `toss`, `reach`, `doze`, `press`, `shake`; for men looking on at a fight `cheer`, `beat` (sword on shield, `deep` seconds apart), bare-handed `fist` and `jab`, and `wince` and `scoff`, which `up` and `groan` in `muster.js` hand out, each man out of time with the next);
  - gestures: `sneak`, `plead`, `point`, `pant`.

**Things made by hand** (24 Dec 2026; `src/world/craft.js`, `joinery.js`, `wares.js`, `fittings.js`, `flame.js`, `glassdoor.js`, `sandglass.js`, `veins.js`; `src/gfx/shard.js`).
- `work()` is a bench: `W.put(stuff, shape, { at, turn, size, tint, paint })` lays a piece on it, `W.at(x, y, z, ry, fn)` and `W.within(matrix, fn)` lay down all that `fn` puts in a place of its own, and `W.done(group)` makes ONE shape for each stuff: `wood`, `iron`, `stone`, `hemp`, `water`. The stuffs are near white, one material each for the whole game, and the colour is each piece's `tint`: so a gate of three hundred pieces is two draw calls, and a new thing should be made of these and not of a `toon` of its own.
- The shapes (`plank`, `block`, `cut`, `nail`, `ring`, `turned`, `pole`, `arc`) are in metres, and so is their painting. A plank stands on end with its grain up: `turn: [0, 0, PI / 2]` lays it along x, `[PI / 2, 0, 0]` along z with its face up, `[PI / 2, PI / 2, 0]` along z on its edge. `back: false` where nobody sees behind it. `skin(nu, nv, (u, v, i, j) => [x, y, z, across, along, light, colour])` lays a sheet over any points (cloth, bark, clay); it faces the way that has v to the left of u, so if it cannot be seen, turn one of the two round. `paint(p, c, n)` is given places on the BENCH, not on the piece: for a height above the ground there, take the bench's own height off.
- Ready made (`joinery.js`): `gateLeaf` (`wicket`, `broken`, `back`, `dust`), `houseDoor`, `casement` (a window), `cart`, `wheel`, `chest`, `sack`, `pillar`. In `wares.js`: `wagon`, `cask` (`broken`), `bale`, `bolt`, `leftBed`, `jar`, `pot` (`hung`), `billet` (a log), `hearth` (stones and burnt sticks), `cobble`, `trough`, `pool`, `well`, `wellHouse` (with a roof and a crank), `bucket`, `yoke`, `strap`, `skinBag`; `jar` takes `rough: true` where nobody comes near it. In `fittings.js`: `trestle` (a table), `stool`, `bench`, `ladder`, `post`, `canopy` (an awning), `rod`, `hung` (a cloth on a line), `straw`, `thatch`, `basket`, `broom`, `bowl`, `jug`, `sherd`, `lantern` (its lit part apart: `lampLight`), `sconce`, `brazier`, `spear`, `spikes`, `rack`, `tub`, `book`, `inkpot`. The open places have a helper that lays such a thing on their ground (`over` in `wash.js`, `here` in `front.js` and `tents.js`). In `forecourt.js`, `leafAt` and `wreck` place a fallen leaf and a cart on its side.
- **An ox lying down** (`src/world/ox.js`, 2 Jan 2027): `W.within(settled(hl, x, z, ry, size), () => ox(W, { pose, hide, flip }))`, in the bench's stuff `hide`; `tieOf` is where its tether is tied, `cord(W, points)` a rope. It is cut as a solid (`solid`, `bone`, `ball`, `twin`) with a net laid on it (`lay`): another beast would be made the same way. `ONLY=ox node test/court.mjs` shoots them.
- **The company's red colours** (`src/world/banner.js`, 25 Dec 2026): `colours(w, h, { seed, wind, torn, flat })` is a cloth whose rod's middle is at 0, 0, 0, hanging down from it (`flat`: it lies, about 0); `hungColours(w, h, o)` has its rod and swings (put it in `W.banners`); `pennant(l, h, o)` streams along +x. One material and one painting for all of them; `torn` (0 to 1) is the war's, `wind` about 0.25 indoors. A cloth needs 10 cm clear behind its rod for its folds, and 20 over a ledge. `node test/banners.mjs` shoots every one from in front.
- **Mason's work** (`src/world/masonry.js`, 28 Dec 2026), on the same bench, in its stuff `fair` (rubbed stone; `stone` is rough, for small things and columns): `surround` (jambs and arch of an opening, `key`), `voussoirs`, `rib`, `course(W, l, CORNICE | SKIRTING)`, `flight` (steps), `drum` and `stump` (a broken column), `capital` (`joinery.js`), `chunk` and `rubble` (broken stone), `obelisk`, `roseStone` / `roseGlass` (the round window), `spire` / `slates` (roofs). No more tori and cylinders for mouldings. The carpet is `runner(w, l)` in `runner.js`. `node test/court.mjs` (`ONLY=<beginnings of names>`, `TAG`, `DIST`) shoots each of them from a fixed place, to lay beside another build.
- **What casts its shadow** (`Laid` in `craft.js`): a thing of many small pieces has a plain shape in the shadow and none of its pieces, or it is paid for twice. `W.shade(list, fn)`: what `fn` lays is only seen, and `list` (`[stuff, geometry, { at, turn, size }]`) is only in the shadow; `W.seen(fn)`: seen, and no shadow at all (what is small, or lies flat). A maker says it once for all: `export const chest = simply((w, h, d) => [...], makeChest)` (`[]`: no shadow; `null`: as it is drawn). It is still one shape for each stuff, in three runs. **A shadow is drawn from the faces turned away from the sun:** a single sheet in such a list must face down, or be a thin box, or it casts nothing.
- **`pack(scene)`** (`craft.js`, once, at the end of `level.js`) keeps the directions and colours of everything built by then in less room (small whole numbers, not floats). Nothing to do for it, but: a shape it has been over can't be joined with one it has not (`mergeGeometries` wants the same kinds), so join before it runs; and it leaves alone figures, instanced things, and colours brighter than white.
- **The hollow's glass** (`sandglass.js`, laid in `hollow.js`): the crystals up both sides (`jambs`), the leaded pane (`pane`), the sand run to glass with the door's reflection in it (`pan`), the pieces when it breaks (`bits`; `rubble.show`, `.light(u)`, `.sword(k)`). `deepen` gives the day's crystals their flaws and their depth. The people turned to glass (`mGlassFig` in `hollow.js`) have the crystals' light, and are not lit from inside: lit glass is somebody watching.
- **`settle(group, { cell, keep, mine })`** joins what stands directly in a place's group and never moves, by what it is made of. A place calls it once it is built (the end of `level.js`). Whatever a script moves, hides or recolours by itself must hang in a group of its own (those are left alone) or be in `keep`. The frontier, the wash and the tents need no `settle`: what is built there is laid on benches, or merged by its material.
- The camp of the ruins hangs in `campG`, and is shown only there: it used to be drawn behind the walls of the waystation and of the vault.
- **A fire** is one thing to draw (`flame.js`): `kit.fire(x, y, z, size, { coals, rate })`, x, y, z its foot; `coals` is how far out its embers lie (none on a torch). All fires share one material and the shader moves them; its size is `userData.w` / `h`, read each frame. Its light is a `PointLight` set beside it, as before. Stones and sticks round it are `hearth`.
- **The shard** (`shard.js`; `makeBead()` in `helpers.js`, `{ dull: 1 }` for Wren's dead piece): one thing to draw, with `.lit(k)`. It has no children any more. Lit, it lights whoever is near it (`SHARDLIGHT` in `figure.js`: figures only, told afresh each frame; it is not a light of the scene, for one of those more makes every shader again, in view).
- `rock.stones(list)` (`front.js`) draws those under 13 cm as pebbles of 20 triangles, and gives back `{ set(i, m) }` to move one.
- **The seal taking things in** (30 Dec 2026; the end of `door.js`). `takes(root, of)` (`src/gfx/taken.js`) has everything under `root` go to light where it is farther from `taking.door` than `taking.front`, and returns what gives the materials back; call it under a covered screen (it makes shaders). `draught()` (`src/gfx/draught.js`): streaks drawn to a place, one lot for the game; `.behind(piece, o)` one behind a `glassPiece`. `G.level.court` (`src/world/taking.js`): the court's war taken in by its doors (`begin`, `to`, `shed`, `fly`, `dim`, `end`; `setSite` and `setAfter` end it). `FX.stains.take(sec, to)` draws the blood out along the ground; `draft` on a figure (0 to 1) is the wind in his cape, `draftTo` the way it goes; `uDraw` (`flame.js`) bends every fire. `node test/sealing.mjs` shoots it, and with `VIDEO` films it.
- The Glass Door (`W.theDoor`): `doorOpen(u)`, `sealBreak(t)` and `shade(u, eyes)` on the level, as before; they set `doorU`, `sealT` and `shadeK`, which the playtest waits for. The Usurper's shade is in the shader of its glass.

**Stage helpers** (`src/story/helpers.js`; a chapter imports the ones it uses).
- Taking and giving control: `take()` / `give()` (per stage), `settled(d)`.
- Lines: `pass(d, who, text, f)` (a timed line, with `f` as the cut).
- Shots:
  - `closeOn(e, to, o)` (a close shot of a speaker, clear of everyone);
  - `glance(d, x, z, o)` (turn to an event and back); `faceTo(d, x, z, o)` where he stands in the same room with it: the play camera comes round him to it, once, and stays;
  - `insert(d, pos, look, secs)`;
  - `beside(a, b, ...)` (a two-shot, in depth on an upright phone).
- Moving people:
  - `march(d, e, x, z, sp)` (walk an enemy);
  - `stroll` / `strollPath` (walk the hero; use the path for corners);
  - `runTo(d, c, x, z, sp)`, `turnTo(d, c, to, dur)`, `headTo(d, y, p, r, dur)` (the hero's head);
  - `strideTo(d, c, x, z, sp)` (2 Jan 2027; `strides` is one frame of it): as `runTo`, but he comes up to his pace, turns as he goes and slows to his place. `raise(d, c, 1 | 0, sec)`: a guard coming up or down. `c.guard = 1` in view is a jump of his whole body in one frame, and so is `c.face = ...`: `node test/jerks.mjs` lists who does it;
  - `chores(d, e, steps)` / `unchore(e)`.
- Lessons: `teach(d, name, objective, hint, done)` and `learned(d, name)` (the flourish), `drillWith(...)` (a puppet partner).
- Props:
  - `G.prop(obj)` (removed by the next `resetWorld`);
  - `glide`, `rest`, `onJoint`, `copyOf`;
  - `shortSword()`, `buckler()`, `snapped()`, `layBlade(V, who)`.
- The shard: `makeBead`; `inHand(c, k, { side, grip, b, h })` puts it in fingers that move (below) and gives it back with `b.grip(from, to, u)`; `openHand(c, side)` is that hand empty and open, for reaching (hand it on as `h`; how he takes a thing off the ground: shot 5 of `findShard`); `glow`, `turnOver` (between his fingers), `putAway`; `handOf(look)` for `ready` under a black screen. `eyesOn(d, c, () => place)` keeps his eyes on something, however his head is turned, until what it returns is called.
- Coordinates per place: `wy()` / `wy3()`, `fr()` / `fr3()`, `wa()` / `wa3()`.
- Faces: `LF(i, base)` (a fixed face), `SQ(who, base)` / `SC(who)` (the squad's looks and sizes).
- Music: `actOne()`, `wash()`, `deep()`.

**Camera** (`src/world/camera.js`).
- Shots: `cam.shot(pos, look, dur, { ease, lens, hand })`, `cam.hold`, `cam.pan`, `cam.follow(fig, off, lookOff, o)`. A lens under 1 is long, over 1 is wide.
- Handing back and recentring: `cam.behind(yaw, dur)`, `cam.recenter()`.
- `clampCamera` does **not** see props.
- **The play camera goes round a tall thing** (28 Dec 2026; `src/world/sight.js`): an obstacle with `tall` (how high it shuts off the view) and `see` (how wide) is listed in `TALL` (`level.js`), and where one stands `round` says each frame where the heading goes and how fast; nothing else in `updateCamera` may pull or push `cam.yaw` there (two things turning it went on against each other for good; the player's hand and `cam.behind` still set it). Only the waystation's well house is one. Marking another: `Object.assign(obs[obs.length - 1], { tall, see })` after its `block`, then put its numbers in place of `WELL` and the yard's bounds in `test/round.mjs` and `test/well.mjs` (both know only the well) and run them.
- **A gate the play camera can back into** (`gate` of a site in `SITES`, `throughGate` in `level.js`; only the waystation's): it is a wall to the camera except as far as its line to what it looks at goes through the middle of the mouth (or the camera stood in the passage with an open leaf for half its picture), and not at all while he is in the gate himself. It moves only the camera's place, never the heading.
- **A tent the play camera could be in or over** is listed in `roofs` of its site (`SITES`, `beforeRoof` in `level.js`; the black tents' four): a wall to the camera, which comes in behind his shoulder.
- **An awning the play camera could be in** is listed in `shades` of its site (`SITES`, `underShade` in `level.js`): the camera stays under it. Only the waystation's two are. Look at a new one on an upright phone, where the camera stands a metre farther back.
- From half a metre up, a loose stone fills the foot of the picture, and through a long lens one far off is as big as a fist. The wash's are listed in `L.wash.loose` (`stoneIn` in `caravan.js` asks); `L.wash.sweep((x, z) => ...)` leaves out those where it holds (world places), `L.wash.sweep()` puts them all back. `rock.stones(list)` (`front.js`) makes loose stones of a place's own rock.

**UI** (`src/ui/hud.js`, `ui`).
- Text: `ui.say` (a passing line), `ui.hint`, `ui.tip(text, done, min)` (the slowed tip), `ui.banner`.
- State: `ui.objective`, `ui.cinematic`, `ui.letterbox`, `ui.fade(to, sec, col)`.
- `level.marker(x, z)` sets a beam and the pointer; `level.goal(x, z)` sets the pointer only.

**Sound** (`src/core/audio.js`).
- Music: `playMusic(name, { cross, fade, over })`, `stopMusic`, `musicVol(vol, dur, eased)`.
- Beds: `SFX.amb(bed, vol, fade)`.
- Recorded takes are counted in `TAKES`.
- A sound a scene drives: `const draw = SFX.pull()`, `draw.to(k, sec)` (volume only), `draw.end(sec)` (the Door's force on the Usurper as he hangs; recordings, 28 Dec 2026). `SFX.pull(vol, rise, true)` goes on in a loop with no seam till it is ended, or till a `resetWorld` without `pull: true`.

**Effects** (`src/gfx/fx.js`): `blood`, `poof`, `beam`, `breakGlass`, `FX.glass`, `FX.stains` (`add`, and `wipe(x, z, r)` before something flat is laid down: a stain is drawn over it), `FX.grit.clear()` (thrown sand, at a cut to a close shot: a grain is up to 10 cm across), `setSand([lit, deep])` (the colour of the sand a place throws up; `setSite` sets it). A blade's `Trail` is hidden while nothing of it is in the air, and is let go with its figure (`dispose`); `trail.film = true` makes it a thin line for a staged fight and `flashK` (on a `Char`, 1 in play) says how much of a hit's flash is seen: take both off again before play (`Player.reset` does it for him); `spareTrail()` is the one `G.warm` draws under a black screen.

## Code rules

Each of these has caused a real bug. The `rules-reviewer` agent checks them.

1. **Never put code after a `//` comment on the same line.** Comments go at the end of a line, never before code. This has swallowed code at least seven times (the frontier's scrub, the shard on the ground, a stage's setup loop, two pieces of armour in the rig, never drawn and since removed, two steps of the playtest). `npm run lint` checks for it (`test/comments.mjs`); code quoted in a comment goes in backticks, which the check passes.
2. **Keep LF line endings.** A Python edit must write with `newline=''` (or run `sed -i 's/\r$//'` afterwards). The code is formatted by Prettier (`npm run format`; one statement to a line): format what you changed before committing.
3. **A stage's `d.every` loops end with the stage.** Don't write one meant to outlive it; hand things on through `G.carry`.
4. **Clean up after a beat.** A script that sets `mark`, `hold`, `layer`, `guard`, `lookY`, `stepRound` or a mode clears it when the beat is over.
5. **A figure placed inside an obstacle laid for it must be `unbound`,** or `confine` pushes it out.
6. **Before adding a field to `Char`, grep the subclasses for the name.** `stepK` was both a footfall counter and an Extra's turn, and broke every Extra.
7. **Ease script head turns on an `Extra`.** Its `lookY` / `lookP` are applied raw, so setting them jumps the head.
8. **Stop and brake scripted movement.** `stop()` a clip a script played on an enemy before `march()`. Zero `vel` after moving anything that doesn't brake itself (an Ally in 'cine').
9. **Props a stage adds go through `G.prop`.** Glass pieces go through `FX.glass`. Both are cleared by `resetWorld`.
10. **Keep the bookkeeping in step.**
    - A new `taught*` flag goes in `LESSONS`.
    - A new checkpoint stage goes in `ACTS` and `LABEL`.
    - A chapter that opens on cards gets `cards: true`.
    - A new `seen*` / `taught*` flag is cleared in `fresh()`.
11. **A figure who appears in more than one scene gets a fixed face** (`LF(i)` or its own `skin`).
12. **A puppet that a stage moves needs its `home` moved too.** A throw asked of a puppet while it recovers is lost, so wait for `ready()`.
13. **Walkable shapes overlap their neighbours by more than the widest walker's diameter** (the Breaker: about 1.3 m). After changing walkable ground or spawn points, run `node test/paths.mjs`.
14. **Sky things hang in the group that follows the camera** (`W.skyAt`), never in the scene directly.
15. **Two faces of different materials never share a plane:** keep them 1 cm apart. Shared planes flicker. **What lies on the ground and can be seen through** (blood, prints, light in the paving) takes its `renderOrder` from `ON_GROUND` (`src/gfx/decals.js`), below 0: drawn after what is in the air, it cuts off every ember and flame that passes before it, and two things with one number are sorted anew as the camera turns.
16. **Lines.** Nobody asks the hero's name, no `ui.thought`, every new line is a draft. Name buttons in hints with placeholders (`{b}`, `{d}`, `{k}`, `{h}`, `{l}`, `{t}`).
17. **`cam.behind()` and `clampCamera` don't see props.** Check where the camera lands near anything tall. (An obstacle marked `tall` is the one thing the play camera does go round: `sight.js`.)
18. **Never move the sun in view.** Change the sky behind a fade (`level.setSky`).
19. **A chapter is one long function: grep it for a name before you declare one.** A `let from` in the duel hid the `from` the javelin is thrown from, five hundred lines on, and the chapter stopped there. Lint does not see it.

## Working rules

**Build and test.**
- After changes, run `npm run format && npm run lint && npm run build && npm test`. Lint must have no errors (its warnings are names never used).
- After a change to who walks where, `npm run moves` (or `FROM=<stage> TO=<stage> node test/moves.mjs`) plays it with the movement check on: jumps without a cut, walking in place, sliding, going backward or sideways, snapped turns, by chapter, in `test/shots/moves.txt`. A note is a place to look, not a verdict; a fight's notes are mostly fighting.
- Then look at the screenshots in `test/shots/`; don't just check for errors.
- On this machine the browser is Edge: `CHROME="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" npm test`.
- `FROM=<stage> TO=<stage>` plays only part of the game.

**Phones.**
- `node test/playtest.mjs phone` plays it at phone size.
- `CINE=<seconds>` shoots a still that often through every cutscene, the way to check framing on an upright phone.
- `W=390 H=780` gives most shot scripts a phone screen.

**Test scripts.**
- Most areas have their own scripts in `test/` (`snatch.mjs`, `bend.mjs`, `narrows.mjs`, `column.mjs`, `paths.mjs`, `cast.mjs`, `shot.mjs`, ...). Each one's header says what it shoots.
- `test/cost.mjs` measures one moment on a phone's settings (time to draw, draw calls, triangles, memory, shaders loaded there), to compare with another build of the game (`DIST`). Run it when a figure or a place gets heavier.
- `test/opening.mjs` (`W=390 H=780`) shoots the opening fight, then plays it twelve times at uneven frame rates (`TRIES`; `ONLY=tries` for that alone) and fails if anybody stands about. A scene in which several scripts run side by side is right only if it is right at uneven frames: give each the time it has to be done by, and don't have one ask now and then whether the other is.
- `test/quit.mjs` (`FROM=<stage>,<stage>:card,end`, `W=390 H=780`) quits to the title from the middle of each chapter and lays the title, its picture and the state of the game beside a page just opened: it fails at any difference. Run it after a change to `resetWorld`, to what a stage puts in `G`, or to the menus.
- `test/restored.mjs` (`W=390 H=780`) shoots him coming out into the restored court, at real timing.
- `test/rotunda.mjs` (`AT=<x>,<z>,<degrees>`, `W=390 H=780`, `SHOOT=1`) says how far and how fast the camera turns as the second of the guard come out in the halls, from several places.
- `test/knight.mjs` (`W=390 H=780`, `CLOSE=1`) shoots the dying knight of the halls at real timing.
- `test/raid.mjs` (`PART=home|dusk|camp|wake|morning|loud`, `FROM`, `TO`, `STEP`, `ORDER`, `LIMIT`, `W=390 H=780`) lays out the way home and the night raid on sheets, beat by beat; on the slow browser here give it one part at a time.
- `test/yard.mjs` (`ONLY=dead`, `hands`, `sword`, `retry`, `arrest` or `recall`) shoots the waystation's guard lying dead, the raider with the rope, the dead man's sword taken, that fight begun again and the arrest, at real timing. `recall` plays the lesson of the roll and the heavy blow by the keys (`WAYS=back,left,right,fore,late`, `RETRY=1`, `HZ=30`), says how long each tip took to come, and fails if one did not, if the blow could not reach, or if text was left standing.
- `test/well.mjs` (`W=390 H=780`, `LIST=1`, `DIST`, `SHOOT=1 TAG=<name>` for stills, `GATE=1` with it for the gate's) counts, at 176 places round the waystation's well, where the well house is between the play camera and him and where he is out of the picture, and at 63 places before and in the gate, where an open leaf takes the side of the picture or the camera is before him: to lay one build beside another when the play camera is changed (28 Dec 2026: none of either on either screen, where there were 22 and 21 at the well, 5 and 6 at the gate).
- `node test/round.mjs` (no browser, about a minute) runs the camera's heading round the well house for every pair of places in the yard, and for men who move: it fails if anywhere the heading does not come to rest, turns back on its way, rests with the well house before him, or goes back and forth under a hand that holds it turned into the well house. Run it after any change to `sight.js` or to how `updateCamera` turns `cam.yaw`.
- `test/holds.mjs` (`ONLY=find,muster,beacon,caravan`) shoots the four times he has the shard in his hand, at real timing.
- `test/swaps.mjs phone` (`REAL=1`) says who changes his detail while he is looked at, by chapter, in the middle of a shot, at a cut and in play. Run it after anything that touches the selves of a figure or a shot's lens.
- `test/weigh.mjs phone` weighs the whole game: draw calls and triangles by chapter, the usual and the worst (as long as a playtest; `FROM` and `TO` for a part). Counts, so two builds compare exactly. `test/memory.mjs` says what is held in memory as each chapter starts (a phone shuts a page that holds too much). **The owner's first concern is that phones stay as quick as they are (23 Dec 2026): weigh before and after anything that touches figures or places.**
- `G.auto` shrinks waits, so the playtest can't judge timing. Scripts that play at real timing (`column.mjs`, `kick.mjs`, `opening.mjs`, ...) can.

**The playtest.**
- Keep it passing. When a stage's flow changes, update its bot or `until` conditions.
- A lesson step that times out only logs and goes on. Read the shots, not only the log; and "no page errors" does not say how far the run got: look that its last chapters are there (24 Dec 2026: the bot was cut down at the Door, and two chapters were never played).
- The waystation lesson fails about one run in five (the bot misses the heavy blow): rerun before suspecting a change.

**Testing aids in the page.** `?dev` in the address (`DEV` in `src/main.js`): all chapters open, the starts inside a chapter listed (`SCENES`: add a label there when a stage gains a `seen*` level), SKIP (`G.skip`, N) and END FIGHT (`G.endFight`, X). `node test/dev.mjs` checks them.

**Recording a video.** Use `G.manual` and step frames by hand (the notes log has the recipe).

**After each batch of work:**
- append a dated entry to `docs/notes-log.md`: what the owner asked, what was built and where, which lines are drafts, and how it was checked (stills only, sound unheard, ...);
- change `docs/bible.md` if the owner set or changed a rule;
- change this file only for code rules, the toolbox, or where things stand.

**Commits and pushes.**
- One batch to a commit, with no attribution lines.
- Push only when the owner asks.

## Agents

Three agents in `.claude/agents/`. Use them at these points, as the owner has asked (16 Dec 2026). Their reports go to Claude, not to the owner: relay what matters and say what you did about it. They run on Sonnet (`model: sonnet` in each file; owner, 16 Dec 2026: two reviews on the session's model spent a large share of his credits). Keep it that way, and bound what each is given. On Sonnet their cost is not a reason to skip a review (owner, 18 Dec 2026).

- **`director`**: before building, when the owner says a chapter or scene isn't working, or a new scene or mission is about to be built.
  - Give it the stage, the owner's notes in his words, and the latest shots.
  - It pitches one version and decides; Claude builds it. Its lines are drafts.
- **`shot-reviewer`**: after the build and the stage's shots, before committing, on any change to a cutscene, camera, staging or HUD.
  - Give it the stage, what each beat is meant to show, and at most about 25 stills a call (owner, 17 Dec 2026: raised from 15; desktop and, for cutscenes, an upright phone), or a few contact sheets; run it in batches for more. Opened all at once, too many images are dropped and it judges nothing: if a review says it could not see them, go back to 15.
  - Send it cutscene stills; a play still only with one plain question about it (where someone stands). For a stage with look-alike figures, say who is who beyond the cast marks in its file (owner, 18 Dec 2026: about half its flags were misreadings of who a figure was, or of play frames).
  - It stays on Sonnet while the cast marks are tried; the owner has allowed a stronger model for it if the misreadings go on (18 Dec 2026).
  - Fix what it flags, or say why not.
- **`rules-reviewer`**: after building, before committing, on any change to `src/`.
  - Give it the files and functions changed (it can't run git) and what the change was for.
  - Fix the real problems.
