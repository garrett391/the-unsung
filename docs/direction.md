# Direction pass: the Glass Door to the tracks north

A director's notes on the cutscenes, the storytelling and how the scenes play, from the fight at the Glass Door to the sergeant's death in the tracks north. They are instructions for whoever implements them. The scenes are the stages `door`, `ascent`, `road`, `waystation`, `muster`, `patrol`, `beacon`, `picket`, `caravan` and `tracks` in `src/story/mission.js` (lines 227 to 2002 as of 4 Dec 2026). The forecourt and the halls are out of scope.

The game has good bones. The structure is sound: the false ending, the sealing, the wordless walk back up, the yard hand who is nobody, the corporal giving away his brother, and the drivers turned to glass. What lets it down is the *execution grammar*. It has one camera move, one way of delivering a line, one way of hiding a scene change, and one way of marking a big moment, and they repeat until they read as machinery. Most of the "cheese" comes from the captions, the delivery and the telegraphing, not from the story. Fix the grammar and the same story will play twice as well.

---

## 0. Ground rules

- Read `CLAUDE.md` and `docs/story.md` first. Everything in "Decisions already made" holds.
- **Don't change combat feel.** Leave `data.js` (`ATK`, `TYPES`), the player's clips and timings, gameplay camera shake and gameplay hitstop alone. Everything here applies to cutscenes, scripted beats, dialogue, music cues and VFX in scripted moments.
- **Lines the owner wrote or chose to keep are locked.** Stage them better, but don't reword them:
  - The Usurper's three lines at the Door ("Shut it, then. ..." / "My war. My years. ..." / "Out there, none of it will have happened. ...Only you will remember this.")
  - Every chronicle card in these chapters (the road, the years, the Western Watch, Weeks later, the tracks north)
  - "...Break it, Wren."
  - The sergeant's four lines before light in `tracks`
  - The exchange after the narrows, ending "Then we put them down twice." The owner kept it on 22 Nov 2026.
  - "Corporal! In the sand! All round us!"
  - The lieutenant's and clerk's posting lines
- **The sword pickup at the waystation stays as built.** That means the gold flash, the shock ring, the sparks, `SFX.learn` and the slow motion as his hand closes on the grip (owner, 4 Dec 2026: he likes it). The same applies to the flourish on the remembered moves, which uses the same language. Don't strip either one.
- Never reintroduce: anyone asking the hero's name, act numbers on screen, the sun moving in view (except slowly through holds), or pitched or sweeping synthesized cues on the Door.
- Every new or changed line is a draft. Mark it with `// (draft)` and list it in the closing note in `CLAUDE.md`.
- Work **one scene per commit**, in the priority order of section 5. After each one, run `npm run build && npm test` with `FROM`/`TO` set to the stage, then look at the shots. The bot runs with `G.auto`, which shrinks every `d.wait` and `d.tween` to 0.05 s. The playtest will therefore pass whatever the timing is and **can't judge it**. Say in each commit message which timings changed, so the owner knows what to play.
- Phones: check every reshot scene with `node test/playtest.mjs phone`. Upright, the view is about 35° across (fov 66 vertical in `renderer.js`), so a two-shot that works on a desktop loses a person on a phone. Any shot with two or more people needs a portrait variant (see how the kick does it, around `mission.js:411`).
- **Never put code after a `//` comment on the same line.** This has already eaten two beats in the sergeant's death (see 1.10).

---

## 1. Diagnosis

1. **One camera move.** Almost every shot is `cam.shot(A); cam.shot(A', dur)`: a cut, then a slow drift about 10% closer. A push-in tells the audience "this matters". When every shot pushes in, nothing matters, and the whole game feels like a slideshow being zoomed. There are no locked-off holds, no pans that follow action, no tracking shots, and no change of lens.
2. **Every line is tapped and blips.** In `d.talk` every line waits for a tap and plays `SFX.blip` (`director.js:33`). Timing is the director's main tool, and tapping hands it to the player: a pause before "...I'll hold it." doesn't exist if the player taps through. The blip on every line is a JRPG typewriter tic. It cheapens grief scenes most of all.
3. **Dips to black as a reset crutch.** Nine short `ui.fade(1, 0.5)` dips sit mid-scene so figures can be teleported to marks. Each one says "the game is reloading". Film hides a reset with a cutaway: an insert of a hand, the fire, the sky.
4. **Effects stacked on every beat.** At the Door, nearly every beat layers sparks, flare, shake, a shock ring and a boom at once. The knight's death gets the same hitstop and shake as a blow the player lands. Spectacle hits hardest when it is rare, so thin it where it only repeats (counts are in 3.1). Don't touch the gold flourish when the yard hand takes up the sword: the owner likes it, and it is the game's mark for power coming back.
5. **Saying what the shot shows.** Thoughts and shouts caption the picture: "The glass is gone. ...And the dead.", "...A door.", "...Him.", "Up there! In the sand!", "All round us! Both kinds!". Every ambush gets the same three things: the `SFX.tele` sting, a shouted caption and a `glance`. That happens seven times in these chapters, so ambushes stop surprising.
6. **Theme statements.** Characters announce the theme: "That's all the job ever is.", "He fights fair. I stopped doing that twenty years ago.", "Backs together! Nobody stands alone!". A theme line earns its place only if it was planted earlier as something ordinary.
7. **Telegraphing.** The music changes before the event (`deep('sealed')` starts before the Veiled gets up behind the corporal). Hale says "Somebody tell me that's the last of them." Corin shouts "Behind you!". The audience knows a death is coming before it comes, so it lands as a formality.
8. **Tone whiplash.** The sunrise after the burial is a drill full of "Ooh." and "Ha! He's got you, Hale." In the fire scene, "...Break it, Wren." is the scene's strongest note, and it is followed at once by "Corin. Get your shield." and slapstick.
9. **Things said to happen that pop instead.** "The glass is climbing" is an instant re-dress (`sg.dress`), followed by an instant swap to a glass statue. The audience is told something is happening and shown it already done.
10. **Two bugs eat beats.** `mission.js:1980` and `mission.js:1988` each end in a comment that swallows an `await d.wait(...)`. The sergeant kneels and the shot cuts away at once; the close on his lifted face gets no 1.2 s beat before the voice.

**What works.** Keep it, and treat it as the bar:
- The raider walking in under the arch behind the dozing guard.
- The yard hand's recoil.
- "Him? He's the yard hand. He hasn't even got a knife."
- The shape of the false ending, the kick, and the restored court at the same evening hour.
- The strangers in the court.
- "I'll hold it." and the whole corporal scene at the trough.
- "Where he sat: nobody."
- The drivers in the hollow.
- "It doesn't even hurt. It's just cold."

---

## 2. Build these tools first

Without these, the scene notes below can't be carried out.

### 2.1 Camera grammar (`src/world/camera.js`)

Extend `cam.shot(pos, look, dur, o)` with an optional `o`, and add a few kinds of shot. Keep the existing two-call idiom working, so nothing breaks before it is reshot.

- `o.ease`: `'smooth'` (today's `sstep`, the default), `'in'`, `'out'` or `'linear'`. A push-in should ease out; a reveal should ease in and out.
- `o.lens`: a field-of-view multiplier against the screen's base fov (54 landscape, 66 portrait in `renderer.js:81`). Use 0.6 to 0.75 for long-lens closes (compressed, intimate) and 1.2 for a wide. Set it on the camera while `cam.cine` is live, and restore the base fov in `cam.release()` / `cam.behind()`. Never hardcode an fov, or portrait breaks.
- `o.hand`: a handheld amplitude, 0.01 to 0.04. Make it slow drift from a sum of two or three low-frequency sines on position and look (0.3 to 1.2 Hz), not per-frame noise. Use it only in tense scenes (the tremor, the hollow, the death).
- `cam.hold(pos, look, o)`: a locked-off shot with no drift. **Make it the default for dialogue.** Push-ins are kept for the few moments that earn them; see the per-scene notes.
- `cam.pan(pos, look0, look1, dur, o)`: the camera stays put and only the look turns. Use it for reveals (the caravan's bend, the Usurper turning from the knight).
- `cam.follow(fig, off, lookOff, o)`: position and look are worked out each frame from a figure's position (and facing, if `o.facing`). Use it for walk-and-talks and for following someone across a room. Ease in from the current shot over `o.dur`.
- **Cutscene shake:** in the `cam.cine` branch of `updateCamera` (line 28), replace `rnd(-sh, sh)` with smoothed noise (filtered sines at about 8 to 14 Hz with an envelope), so shake in scenes reads as weight and not as video jitter. **Leave the gameplay branch's shake untouched** (combat feel). If both share `G.shake`, branch on `cam.cine`.

Rules for using them, and Fable should follow them in every scene:
- **Default to the lock-off.** Move the camera only when something motivates it: a figure moving, a reveal, or rising tension.
- **At most one push-in per scene**, on the line or look the scene is about.
- **Cut on action** (a turn, a stand, a strike) rather than in stillness.
- **Show consequence wide and intent close.** Close on the raised blade; wide when it lands.
- **Hold after the last line** for 1.5 to 3 s in silence before a fade. Every scene here currently fades about 0.6 s after its last line.

### 2.2 Authored pauses and the blip (`src/story/director.js`)

- Let `d.talk` take a **beat entry**, `[null, seconds]`. It hides the dialogue box (`ui.hideDialogue()`), waits that long, takes no tap, and goes on. A scene can then put silence where it belongs, for example before "...I'll hold it." or after "It's just cold.".
- **The blip:** play `SFX.blip` only when the speaker changes, and at about half its current level. If the owner dislikes it in grief scenes, add a fourth line field `{ quiet: true }` that skips it. The owner's ear decides; say so in the commit.
- **Proposal: ask the owner before building.** Add `d.scene(lines)`, in which each line advances by itself after its reading time plus an authored hold, and a tap only hurries it. This would be used for the big emotional scenes only (the corporal, the sergeant, the Usurper behind the glass), where tapping destroys the rhythm. It changes the owner's settled split between tapped and passing dialogue, so don't build it without a yes.

### 2.3 Inserts instead of dips (`mission.js`)

Add `insert(d, pos, look, secs, o)`. It cuts to a detail shot, and while that shot holds, the script can re-place figures who are off screen. Use it to replace the mid-scene dips in this table:

| Where | Dip today | Insert instead |
|---|---|---|
| `muster` round 1 to 2 (`:830`) | `ui.fade(1, 0.5)` | Close on the sergeant at the ring's edge, pulling his gauntlet tight. Swap the Extra for the Enemy during it. |
| `muster` lost round three (`:881`) | dip | Leave this dip: it is a retry, not a scene. |
| `beacon` before the corporal (`:1112`) | dip | Can stay (it hides a time skip), but **open on an insert**: Corin's hands pressing cloth to the wound, then the wider shot. |
| `beacon` after the fire is lit (`:1161`) | dip | Cut straight from the beacon wide to a close of the corporal looking up at it, firelight on him; the others are re-placed during that close. |
| `caravan` after the bend's drover (`:1603`) | dip | Insert: the drover's hand, shaking, gripping the wagon's wheel. |
| `caravan` after the last fight (`:1701`) | dip | Insert: the broken glass blade in the sand, wind moving grit over it. **This is the story's first glass, and it deserves a shot (see 3.9).** |
| `tracks` before the death (`:1956`) | dip | Insert: a kneeling glass driver's face, close and long-lens, still; then wide. |

### 2.4 Music on the event, never before it

- Rule: a track starts **on** the moment it scores, or after it, never before. `deep('sealed')` at `:1956` moves to just after "It's just cold." (see 3.10).
- Use `musicVol(vol, dur)` in `audio.js` (it exists and is unused) to **duck the music to about 60% under spoken lines** in cutscenes. Before a big line, pull it to 0 for the silence and bring it back after.

### 2.5 Glass that climbs (`src/world/hollow.js`)

`glassFigure(look, pose, scale, lvl, mGl)` already deals triangles to glass below `lvl` metres. Export `glassClimb(look, pose, scale)`, which returns a group holding about six bakes, at levels 0.2, 0.5, 0.8, 1.1, 1.4 and 9, and a `.set(u)` that shows the right bake. Watch the memory: build it only in the `tracks` death and dispose of it with `hollow.temp`. If a shader clip plane is cheaper and looks the same, use that instead. The sergeant's death then shows the glass rising from the wound over the dialogue, in steps, instead of popping (see 3.10).

---

## 3. Scene by scene

Each scene lists what to keep, what to change, and the shots.

### 3.1 The Glass Door (`door`, `:227`)

**The opening (`:236` to `:245`).** The knight on her knees, the Usurper's blow, and him turning from her body.
- Hold the low two-shot from the stair (it's good) as a **lock-off**, not a drift.
- On the 0.7 s where she lifts her head, cut to a **long-lens close of her face** (`lens 0.65`).
- As his blade lands, cut **wide** (show consequence wide). Take out the hitstop and shake for her death: she isn't the player's fight, and the effect turns her death into a hit-confirm. Keep the blood and the sound.
- His turn from the body is a `cam.pan` from her up to him, about 2 s, ending on his bent, heaving silhouette against the Door. Then hand over control.

**The false ending (`:262` onward).** The structure is excellent. Changes:
- **The raise (`:279` to `:282`):** keep the gold flash and `SFX.charged` (the owner asked for it), and halve the spark burst. Lengthen the hold at the top from 0.7 s to about 1.2 s, in silence: the music has already stopped (`:262`), so let the room tone be the only sound.
- **The blow (`:283` to `:290`): put the impact off screen.** Shoot the raise low and close, looking up at the blade. On the downswing, **cut wide** to a lock-off of the hall as the sound lands, with the body falling in that wide. Halve the sparks there and drop `SFX.boom` (the blade's sound is enough). Keep the hitstop and slow motion.
- **Standing over him (`:294`):** it's good. Make it a lock-off and keep the 2.4 s.
- **The walk to the Door and the floor shot (`:299` to `:310`):** keep.
- **The tremor (`:313` to `:325`):** keep the first look shot (at the wall), and make the second (up into the roof, from low) **handheld** (`o.hand 0.02`) rather than a second drift. Two drifting shots in a row read as filler.
- **The seal breaking and the leaves opening (`:334` to `:347`):** the light is the event, so stop cutting. Use **one locked-off wide from behind the body**, the captain small and turned toward the Door, for the whole strain, break and opening: about 3 s, no cuts. Halve every spark count in this block. The doorway's light should do the work.
- **He rises on the light (`:348` to `:358`):** keep. It's one of the best moments in the game.

**Round two.** Keep the loop. The thought "He won't stay down. ...Through the Door, then." duplicates the objective, so shorten it to "...Through the Door, then." Cut "Not here. Into the Door." (`:373`): the shaft of light finding him again is the instruction.

**The kick and the sword breaking (`:381` to `:471`).** The owner asked for "something sick"; keep the full spectacle, since this is glass meeting his blow. One note: the kick shot is a 1.2 s push. Make it a **lock-off with lens 0.75**: compression makes the distance between them read as nothing.

The sword left lodged in the doorway and broken as the leaves shut on it (built 4 Dec 2026) is glass, so spectacle is right there. Keep it as it is, with two notes:
- Shoot the blade in the doorway (`cam1`) as a **lock-off**, so the only thing moving is the leaf closing on it.
- Let the pieces flying off up the hall be the shot's last image: hold 0.8 s on the empty air they leave before cutting to the shut Door. They are what Book Two is about, so the player has to see them go.

**The Usurper behind the glass (`:486` to `:491`).**
- Show him as a dim **silhouette pressed behind the leaded panes**, lit eyes only. One option is a darkened copy of his rig placed just behind the glass, faded in over 1.5 s. The speaker label stays.
- Frame it as a single slow **push-in from behind the captain's shoulder** over the three lines. This is the scene's earned push.
- Put a **1.0 s beat** (2.2) between each of his lines, and duck the `sealed` music under them.
- Locked text; staging only.

**What the seal takes (`:475` to `:483`).** Halve the mote emission (`rev` emits about 120 sparks a second). Keep the blood drawn into the glass.

**The court (`:496` to `:513`).** There are two pale washes 4 s apart.
- Make the first one a **hard cut on the boom**: from the Door shutting in the vault straight to the ember court, no wash. A hard cut on a sound is stronger than a fade.
- The five pieces of the sword going out of the doors and over the walls (built 4 Dec 2026) must be readable: check in the shots that each streak crosses open sky, not the dark front of the building. If they get lost, aim the five a little higher and slow them, rather than making them brighter.
- Keep the second wash, which covers the swap to the whole court.
- After the clerk crosses, hold the whole court for 3 s in a lock-off before the fade.

### 3.2 The walk back up (`ascent`, `:523`)

The silence is the point; protect it.
- **Cut "The glass is gone. ...And the dead."** (`:532`). The empty rotunda says it.
- Trim "She was here. ...She died here." to **"...She died here."**
- **Ask the owner** about the lock-to-recentre hint (`taughtCam`, `:570`). It is a control tip inside the most lyrical scene of the prologue. Suggest moving it to the waystation's opening walk across the yard. It was placed here on purpose (30 Nov), so ask first.
- The strangers in the court: keep every line. Stage their reactions in bodies: after each exchange, the person turns back to their task a beat sooner than is polite.
- **The exit (`:572`):** add a last shot before the fade. Lock the camera off **outside the gate, on the road**, and have him walk toward and past it while the court goes on behind him; hold 2.5 s after he leaves the frame, then fade. Right now the fade starts the moment he crosses the line, so the walk out never gets its picture.

### 3.3 The road (`road`, `:578`)

The cards are locked. **Optional, ask the owner:** under "The years", instead of black, a slow wide of the waystation's road at the `late` sky, faded to 35% behind the text. A picture under the years turns a reading break into a passage of time.

### 3.4 The waystation (`waystation`, `:607`)

**Keep:** the creep under the arch, the kill from behind, the recoil pose, and the three raiders' lines with `closeOn`.

**Taking up the sword (`:672` to `:678`).** Keep it exactly as built: the owner likes the flourish.

**The remembered moves (`:690`, `back`).** Keep the banners and the flourish. Change the roll's thought from "I know this. ...My feet never forgot it." to **"...I know this."** Keep "And this. ...The weight of it." (it answers the card).

**The lieutenant (`:747` to `:779`).**
- Make every `onOfficer` shot a lock-off, not a drift.
- Shoot the two soldiers closing in on him from **behind him, low and wide**, so the flanking reads as a threat.
- **Add a gesture: he lays the sword down.** On "Put it down.", give a beat (0.8 s), then he crouches and sets the sword on the flagstones. Show it in an insert of the blade meeting the stone, with its sound. Use `P.wear('labourer')` behind the insert, or a dropped-sword prop. It rhymes with the road card ("the sword last"), and it is the first choice he makes in front of the Watch. Then "I did not open your gate."
- After "Hold him.", hold 1.5 s on the yard hand before the fade.

### 3.5 The muster (`muster`, `:787`)

- Replace the round 1 to 2 dip with the gauntlet insert (2.3).
- "He fights fair. I stopped doing that twenty years ago." is an action-movie quip. Replace it with something dry and practical; draft: **"Blunt steel. You'll still feel it tomorrow."** (draft)
- Keep "On my knees is not the same as yielding." and "let us see it go bad". They're good.
- **The ending (`:908`):** after "You belong to the Watch now...", cut to the yard hand and hold. He looks past the lieutenant to the **gate**, where walking away would take him, for 1.5 s of silence. Then fade. The scene is about the door closing on his freedom, so give it a look.

### 3.6 The patrol (`patrol`, `:1017`)

**The ambush grammar.** Vary the three ambushes:
1. **The throwers on the high ground (`:1064`):** **no glance.** Let the first javelin come out of nowhere. The tip already waits for a wind-up aimed at him, and Brann's shout follows the tip. Keep the owner's glance east from the top of the rise (`:1061`); that one shows the way, not the enemy.
2. **"Behind us!" (`:1070`):** **no glance.** The shout makes the player turn round, which is the experience.
3. **The riverbed (`:1079`):** **keep the glance.** "Both ends at once" needs the geography shown.

Shouts are orders or warnings, never descriptions. "Up there! In the sand!" is fine. Make "Behind us! They're coming up out of the sand!" just **"Behind us!"**.

Keep "They were waiting on that beacon. For whoever came." and "...I'm sticking close to him." (a plant).

### 3.7 The beacon (`beacon`, `:1091`)

- **The corporal's scene:** open on the insert (2.3). "My runner. He thinks he outranks me, because he is also my brother." is a set-up joke; trim it to **"My runner. ...And my brother."** (draft). Keep the rest.
- **The beacon lit (`:1158`):** this is the act's first triumph, and today it is 4 s of a camera drifting up a rock. Do it this way:
  - A **low wide, lens 1.2**, the beacon catching against the dusk sky.
  - The raiders' silhouettes turning and running across the bottom of the frame.
  - Music swells on the flame, then a **3 s hold**.
  - Then the cut to the corporal's face (2.3).
- **"That was him, Corporal. We just tried to keep up."** is Hale's planned character beat (see `docs/story.md`), so keep it. Stage it: Hale says it to the corporal **while the hero has his back to them, looking up at the fire**. He doesn't take the credit, and the shot shows it.

### 3.8 The picket (`picket`, `:1221`)

**The night: the best-written scene in the game.** Make it a lock-off throughout, with authored beats (2.2):
- 1.5 s before "...I'll hold it." The existing 1.0 s wait is tapped past anyway.
- 1.0 s after "I know you do."
- The fade after the sergeant's "Rest now" starts after a 2.5 s hold on the fire.

**The morning.** "Where he sat: nobody" (`:1294`) is a superb idea: make it a **lock-off held 4 s** with no push. The sergeant's lines are fine. Corin on the rise: keep every line, and give 1.5 s before "...I fetch the water at sunrise." as he turns.

**The next sunrise, and the drill.** The day after a burial, the boy asks to learn the weapon that killed his brother. Today it plays as a sitcom. Rebalance it:
- **Corin's failed side roll** (`:1370` to `:1373`): cut "Ooh." Instead, the hero takes a step toward him, and Corin, on his back, says "...I'm all right." **without looking at him**. There's a 1 s silence before he gets up. That moment is real fear.
- Keep "Watch his arm, not the point." (good teaching).
- **The laughter goes to one place:** the leaping cut, where Corin finally wins something ("Ha! He's got you, Hale." / "...Lucky."). Everything before it is quiet.
- "...I did it." on the riposte: let it sit 1 s, and have the hero answer only with a nod. Today there's no line, so add the nod as a `lookP` dip.

### 3.9 The caravan (`caravan`, `:1473`)

- **The stripe:** keep; the insert on the arm is right.
- **The bend's reveal (`:1562`):** replace the glance's cut with a **crane**. Start low behind the squad, rise over the bank, and ease in and out over 3 s to reveal the stopped wagons. Use it as `glance`'s `from`, with a moving start, or write a one-off.
- **The third fight's call (`:1690`):** cut "All round us! Both kinds!". The ring of figures rising is the caption.
- **The glass blade breaking (`:1695`): the story's first glass, which today is a spark burst lost in a melee.**
  - When the last Veiled falls for good, go to slow motion (`G.slow`). Take a short `glance`-style cut, about 1.2 s, to a close of the blade shattering in the sand, then back.
  - Lose the after-fight dip: replace it with the broken-blade insert (2.3).
- **"Corporal! In the sand! All round us!"** and **"Then we put them down twice."** are locked; leave them.

### 3.10 The tracks north (`tracks`, `:1724`)

**The fire: reorder it** (keep every line, change the order):
1. The raiders and the ones in white (as now)
2. The boy: "...It was only two."
3. **The drill**, which now follows directly from that line: "It was two today. It won't be two again."
4. **The glass, last:** Wren's piece, "Who makes a sword out of glass?", "He knows. ...You've seen it before.", and **"...Break it, Wren."**
5. He walks out to the stakes.

This keeps the owner's placement of the drill (the night before the tracks), gives it its motive straight from Corin's line, and lets the scene end on its strongest and most ominous note, which carries straight into "It was shut. I shut it." Today the dread is spent before the slapstick.

**Before light, and the walk north:** keep, all of it. "...No. Not out here." is a good thought.

**The door in the sand:**
- Cut the thought "...A door." (`:1938`). Corin's line says it.
- "Backs together! Nobody stands alone!" is a slogan. Make it an order: **"Close up! On me!"** (draft)

**The death (`:1955` to `:2000`).** Take out every telegraph, then let it land.
1. **Fix the two swallowed waits:** `:1980` (`await d.wait(1.0)` after he kneels) and `:1988` (`await d.wait(1.2)` on the lifted face). Each goes on its own line.
2. **Cut Hale's "Somebody tell me that's the last of them."** Keep the sergeant's "Corporal. Come away from it." It's a plain order, and it becomes the last thing he asks of him.
3. **Move `deep('sealed')`** from the start of the scene to just after "It's just cold." Until then, only the wind and the music's absence.
4. "Corporal! Behind you!" becomes just **"Corporal—!"**
5. The thrust: show it from the side (as now), a lock-off, **and no blood burst**. The blade is glass and takes time, not blood (rule 1 of glass in `docs/story.md`). Use a pale cold flash on him and a dull `SFX.hit`, with no chime or sweep. That needs the owner's OK, since it changes the blood rules; mention it in the commit. Note that `blood()` is called at `:1973`.
6. **The glass climbs, in view.** Use `glassClimb` (2.5) on his kneeling pose, `u` from 0 to about 0.6 over his two lines, and to 1 under the Usurper's voice.
7. **The voice:**
   - Cut to a long-lens insert (lens 0.6) of his eyes lighting, alone, 1.0 s.
   - Then the **scene's one push-in**, slow, across the three lines, with 1.0 s beats between them.
   - All music out under the voice: `musicVol(0, 0.5)`.
   - Thought "...Him.": keep it, but put the hero in the shot (CLAUDE.md notes that it is out of shot today).
8. **"Get them home, Corporal. That's all the job ever is."** is a theme statement. Earn it with a plant: in the caravan briefing, the sergeant's order ends **"...and get them home."** (draft). Then the dying line can drop its second half: **"Get them home, Corporal."** It lands because it's an order he has heard before.
9. **The ending:** the door is broken over black today. Show the **first blow**: the corporal himself strikes it (a lock-off from behind him). Then the shatter wide, then black.
   - **Ask the owner** whether to add the Books ending now: a piece of the sword in the rubble, a cut to the Usurper raising it at the Door, the thought "...His sword.", end of Book One. `docs/story.md` lists it under "Changes to what is built" as not yet made. Since the sword now breaks at the kick and its pieces fly out over the court, this is the payoff the prologue has set up; until it is built, that setup has nothing to land on.

---

## 4. Lines

| Line | Where | Do | Why |
|---|---|---|---|
| "The glass is gone. ...And the dead." | ascent | cut | the picture says it |
| "She was here. ...She died here." | ascent | "...She died here." | one beat, not two |
| "Not here. Into the Door." | door | cut | the beam is the instruction |
| "I know this. ...My feet never forgot it." | waystation | "...I know this." | cheesy self-narration |
| "He fights fair. I stopped doing that twenty years ago." | muster | replace | action-movie quip |
| "Behind us! They're coming up out of the sand!" | patrol | "Behind us!" | shouts are orders |
| "My runner. He thinks he outranks me, because he is also my brother." | beacon | "My runner. ...And my brother." | set-up joke over a dying man |
| "Ooh." | picket drill | cut | grief morning |
| "All round us! Both kinds!" | caravan | cut | the ring is the caption |
| "...A door." | tracks | cut | Corin says it |
| "Backs together! Nobody stands alone!" | tracks | "Close up! On me!" | slogan |
| "Somebody tell me that's the last of them." | tracks | cut | telegraphs the death |
| "Corporal! Behind you!" | tracks | "Corporal—!" | cliché |
| "That's all the job ever is." | tracks | cut, after planting "get them home" | theme statement |

Don't add new quips anywhere. A new line should be shorter than the one it replaces.

---

## 5. Priorities

**P1. Cheap, and the biggest gain**
1. The two swallowed waits in `tracks` (1.10).
2. The death's telegraphs: Hale's line, the music moved to the event, "Corporal—!" (3.10, items 2 to 4).
3. The fire scene reordered (3.10).
4. The cuts in the line table (section 4).
5. Ambush glances cut to one in three in the patrol (3.6).
6. The drill's tone at the picket (3.8).

**P2. Needs the tools**
1. Camera grammar (2.1), then re-shoot the Door, the picket night, the beacon fire and the sergeant's death with lock-offs and one push each.
2. Beat entries in `d.talk` and the quieter blip (2.2).
3. Inserts replacing the dips (2.3).
4. Glass that climbs (2.5).
5. Music ducking (2.4).
6. The yard hand lays the sword down (3.4).
7. The first glass blade's shot (3.9).
8. The court's hard cut (3.1).
9. The exit shot from the gate (3.2).

**P3. Ask the owner first**
1. `d.scene`, auto-advancing dialogue for the big scenes (2.2).
2. Moving the camera hint out of the ascent (3.2).
3. A picture under "The years" (3.3).
4. No blood on the sergeant's thrust (3.10, item 5).
5. The Book One ending in the hollow (3.10, item 9).

---

## 6. Checking it

- After each scene: build, `FROM=<stage> TO=<stage> npm test`, read the shots in `test/shots/`, then `node test/playtest.mjs phone` for anything reshot.
- For timing, the playtest is no help (`G.auto` shrinks every wait). `FROM=door` already runs the Door at real timing: see how `test/playtest.mjs` does it, and do the same for each reshot scene, so its shots catch the right moments.
- Leave the owner a list: what to watch in each changed scene, the timings changed, and the drafts to judge.
- Add one short note to the end of `CLAUDE.md` saying what this pass did and what is still open.
