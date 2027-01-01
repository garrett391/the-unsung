# Hand-off: the black tents, made again as a night raid

For the session that builds it. Written 1 Jan 2027 from the owner's notes and the `director`'s plan. Nothing here is built yet. Every line of dialogue is a draft for the owner.

## What the owner said

- "Everything from the end of the lost caravan chapter to the nighttime raid chapter needs work. I like the lost caravan immediately up to the point where the corporal gets told it's now or never for them to leave. Then from that point through the night raid chapter it feels like AI slop."
- "Make it more like a sneaking / assassination mission in the first half. I imagined the sergeant's entire troop (not just the small group) would have sneaking up and stabbing in the back missions, almost like assassins creed."
- On the plan below, the dark ending included: "Yes yes yes I like it. I'm down for the dark point 5. It fills plot holes."
- "I want to change the clan chief's design. I think he's pretty much a breaker now." (He is `TYPES.chief`, the waystation's RAID LEADER, with only his title changed.)

## Why it read as slop (so the fix is not undone)

- The loss at "We go now, or none of us goes" is undone two lines later.
- The sneaking is a walk to a trigger: the camp wakes whatever the player does.
- Then waves out of the tents, a boss who yields on his knees, "...You came back.", and an elder who explains the plot.
- Brann is carried home at noon and fights before light.

The idea that runs through the new version: **he gets the boy back quietly, and the quiet is the crime.** The Watch kills half the clan's men in their sleep for one boy, and by the clan's own rule ("a clan that brings too few is walked north itself") that clan is now short.

## Where it is

- `src/story/chapters/caravan.js` from about line 5280 (after Hale's line: `away`, then `home` at about 5374).
- `src/story/chapters/tents.js` (all of it), `src/world/tents.js` (the place).
- `src/actors/data.js`: `chief` at about line 1566, `CLAN`, `LOOKS.clanchild`, `LOOKS.elder`.
- `docs/story.md` lines 88 to 93 and 162 to 200; grep `docs/notes-log.md` for "tents" for what was tried and dropped.

## The beats

Coordinates are tents-local. Shots must be right on desktop and on an upright phone.

**1. Leaving** (caravan, no letterbox)
- Hale: "We go now, or none of us goes." (built; keep everything before it as it is)
- Hold on the corporal looking up the drag, 2 s. Cut to a low, long lens on the boy's buckler in the drag, the lit ones small on the dune behind. Nobody enters. Wind, 4 s, black.
- The run south is not shown. Upright: the buckler under the dune.

**2. Home**
- As built and silent: four come in, the sergeant counts and looks past them.
- Trim the road shot to about 6 s, drop the corporal's stop and look back; trim the gap shot to about 6 s.

**3. Dusk** (the card "The black tents" as built)
- One held shot from north of the gap in the stakes, long lens: the corporal already walking at us, the Tallyman's black cord wound in his fist.
- The sergeant draws level, takes the end of the cord, both stop. Insert: the pale knots in his glove.
- Sergeant: "Black cord, pale knots. I've bought salt off them twenty years."
- They walk on past the lens. Behind them, unordered, Hale and three of the picket's people (one a woman) stand up from the fire with their kit and follow. Brann stays on the log, his leg bound, Wren kneeling by it.
- Music `watch` comes in quietly as the first one stands.
- Then the card "The mouth of the wash / Before light."

**4. The rim**
- The built rim shot, then the long lens on the boy, the sleeping guard and the rail.
- The sergeant close, low: he draws his knife and shows it.
- Sergeant: "Quiet. From behind."
- The troop goes left and right into the dark. Control comes back. Objective: "Reach the boy".

**5. The raid** (played; wind only, no music)

*The troop:* sergeant, Hale, three of the picket. Six with him.

*The clan outside:* ten men, all real figures.
- **His six:** a lookout at the gully's foot with his back to him; the walker on his beat; a man tending the oxen, back turned; two asleep at the clan's fire; the Tallyman asleep by the boy.
- **The troop's four:** far men at the camp's edges, about (-9, 5), (-6, 12), (9, 6), (2, 13). He is kept out of their ground until the alarm.

*The takedown:*
- Within 1.8 m, behind a man who has not seen him (from any side if he sleeps), the strike button takes him down. The button pulses; the only hint, the first time, is "{b} Take him".
- One paired clip, about 1.1 s: hand over his mouth, the blade in, he is lowered. Play camera; no hitstop, no shake, no flourish. He can't be hurt during it. A new clip: `ATK` and the player's combat clips are not touched.
- The body stays. Sound: cloth, a caught breath, weight in sand.

*The troop answers:*
- For each of his takedowns one far man goes down: a dark figure rises behind him and drags him out of the firelight. Pick one the camera can see.
- The first time only, a 2 s insert over the corporal's shoulder makes sure it is seen.

*Being seen:*
- A watcher sees about 60 degrees each side of his facing, to 7 m, not through tents or rocks.
- Seen, his head turns to him (eased) and the player has 0.7 s: take him or break sight, or he shouts.
- In place of today's "3.2 m from any side": 1.2 m for 1 s without striking.
- A sleeper wakes if he stays within 2 m for 1.5 s without taking him. An ordinary swing that wakes someone is an alarm.
- Bodies are not found, and running makes no noise.

*Failing is not death.* "Up! UP! The Watch!", `granite` comes in, the troop charges, and every man still standing fights. If the Tallyman lives he hauls the boy, as built.

**6. The child** (if he got there quietly)
- With the Tallyman down, strike at the stake cuts the boy loose. A two-shot: wrists, the cord parting, no words.
- The boy's eyes go past the corporal. Cut to the big tent's mouth, at a child's height: the clan's child stands looking.
- Back to the corporal, knife still out, beside a body. Hold 1.5 s.
- Child: "...Da?" Then, loud: "Da!"
- `granite` comes in on the shout. Behind the cut the ones left stand up and the troop comes out of the dark.

**7. The fight**
- The boy goes behind the salt.
- Three come out of the tents (raider, bulwark, runner) once two or fewer are left. So the fight is 3 at best and 13 at worst. `maxAtk` 3. Objective: "Break the clan".

**8. The chief**
- He comes out of the big tent, stops, puts the child behind him with one hand, and only then levels his spear. His men give way.
- Sergeant: "Hold! That one's theirs."
- No letterbox and no cut away from play.

**9. He yields** (as built, behind a cut)
- From behind the kneeling chief at the corporal, the child in his mother's skirts at the edge. Music out over 3 s or more.

**10. The elder**
- The corporal walks the boy toward the fire. Four of the dead lie on marks across the foreground. The elder sits by them with the child.
- Sergeant: "The twelve off the salt caravan. Where?"
- Elder: "North. Two days. Where the sand's gone to glass." (the next chapter needs this)
- A long silence. The elder looks past the sergeant at the corporal.
- Elder: "Half our men. For one boy."
- Elder: "A clan that brings too few is walked north itself."
- Held on the corporal; the boy in the same frame, in depth, looking at the dead and not at him. No answer.

**11. The climb**
- As built, under a greying sky. The boy looks back once, at the child. Fade.

**12. Coda** (the picket, morning, loaded under the black, no card)
- Wren is in the gap where the troop left. The boy walks past her to the log and sits.
- She holds the piece up between herself and the corporal; it is dark. (The built over-shoulder and the insert of her glove.)
- Wren: "It's glass, Corporal. Right through."
- He does not answer. His head turns north. Hold, wind, black. Then the tracks' card.

## The chief, made again

A salt man defending his tent. New `TYPES.clanchief` and `LOOKS.clanchief`; `chief` stays the waystation's.

- **Look:** from the raiders', `plain: true`. A bare face (a new `FACE` row, a greying beard), a black head-cloth down onto his shoulders, a long black goat-hair mantle (the tents' cloth), a rust skirt, a leather jerkin, a string of pale knots round one forearm. No horns, no plate, no closed helm.
- **Build:** `lean`, scale 1.08. A spear, about 1.4 long.
- **Numbers to start from:** hp 190, speed 3.8, poise 4, not `heavy`, press 0.4, `spare`, `duel`.
- **Moves:** a long thrust (wind 0.55, rec 0.75, dmg 16, range 3.3) that can run on into a second; a sweep when the player is close (wind 0.6, dmg 14, range 2.9); a shove with the butt that wins his distance back (wind 0.35, dmg 6, range 1.9); a lunge if the player stands off (from 3.8 m, dmg 18).
- **How it plays:** get inside the point and live through the shove. Short, not soft. The owner tunes it by hand.
- Judge the look on `node test/faces.mjs` and `node test/bodies.mjs` beside the build before, and in all three selves (`test/selves.mjs`); `node test/broken.mjs` after the new shapes.

## What goes

- Caravan: the run south and the look back in `away`.
- Dusk: the empty log, the old fire and gap staging, "I know where they pitch", "You know what it is", "...Don't cut yourself on it".
- Rim: "One man goes down quiet..." and "When they wake, we come".
- Fight: Corin's "Corporal!", the second wave of four, "Put him down, Corporal, and it stops".
- Ending: "...You came back.", "And the ones in veils?" and "...Not in front of the child."

## Retries (`G.seenTents`)

- 1: the rim, everybody alive.
- 2: the alarm, or the child's shout. Who was already down is kept in `G` and laid where he fell; cleared in `fresh()`.
- 3: the chief comes out.
- Add the new starts to `SCENES` for `?dev`.

## What to watch

- **Phones first.** At most about 25 figures (6 of the troop, the boy, up to 14 clan men, 3 women, the child, the elder). Run `node test/weigh.mjs phone` (`FROM=tents TO=tents`) and `test/cost.mjs` before and after, and `test/memory.mjs`. The beds inside the tents stay `asleep()` scenery and are never targets. Bake or hide far bodies behind the cut to the chief on his knees.
- **The play camera does not see tents.** Check it at every takedown place; offer no takedown where the pair would be in a tent, the rail or an ox.
- **The takedown:** ease both to their marks over 0.15 s; lay bodies with `lieOn`; check it on the slope.
- **An Extra becomes an Enemy only behind a cut,** and a dead one never comes back as an enemy.
- **The drags:** clear of the tents' obstacles.
- **Five allies may make the fight soft:** judge it at its worst (13).
- `ready()` for the new looks under the black; a `voice` for anyone who speaks under a label that is not his title (the child).
- Update the playtest's bot for the takedowns; `test/quit.mjs` (what the stage keeps in `G` changes); `npm run moves` for tents; `node test/paths.mjs`.
- Afterwards: `docs/story.md`, the bible's cast rows for the chief and the elder, the notes log, and CLAUDE.md's "Where things stand".
- The usual: `rules-reviewer` on every change to `src/`, `shot-reviewer` on the cutscene stills (desktop and upright phone), one batch to a commit, no push to `main` until the owner says.

## In three batches, each hand-played by the owner before the next

1. **The chief:** his look, his spear and his moves, in the chapter as it stands. Small, and it can be judged alone.
2. **The raid:** the takedown, being seen, the troop and its four, the count carried into the fight, the retries. The largest; nothing of the scenes round it changes yet.
3. **The scenes:** leaving, home, dusk, the rim, the child, the yield, the elder, the climb, the coda, and the cuts.

## Open, for the owner

1. The child is the chief's own: it is why he comes out, and why the child shouts "Da". New canon.
2. "And the ones in veils?" / "...Not in front of the child." is cut, so that the scene ends on the accusation. The bible's cast table quotes it.
3. Brann's bound leg: he is hurt at the caravan's wall. How long he is off his feet in the next chapter is not decided.
