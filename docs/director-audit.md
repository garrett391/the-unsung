# Director's audit: what must change

This audit covers the whole built game, from the forecourt to the first night's dawn. It is about story, structure, picture and sound. It sits above `docs/direction.md`. That brief is about execution (camera grammar, timing, inserts, line trims), and nearly all of it still stands. This audit asks the bigger question: is this the right story, told in the right order, with the right images? Nothing here is locked, including lines the owner has kept. Where I recommend changing one of those, I say so plainly, and it is the owner's call.

Combat feel is the one thing not on the table. Every change here is to what surrounds the fighting.

---

## For the implementer: how to use this document

The owner has chosen this audit as the brief (Dec 2026). Treat every "Must change" and "Should change" item below as decided, unless the item itself says to ask.

**How it relates to `docs/direction.md`.** This document governs. Use `direction.md` for two things only:
- **Its tools** (section 2): the camera grammar, beat entries in `d.talk`, `insert()`, music on the event with ducking, and `glassClimb`.
- **Its scene notes** (sections 3 and 4), but only where they don't conflict with this document.

Where the two disagree, this one wins. These conflicts are settled:
- **The Usurper's lines at the Door** are no longer locked: cut them as in item 1.
- **His last line through the sergeant** changes as in item 9.
- **The fire scene before the tracks north** ends on "...Break it, Wren.", followed by him alone at the stakes. The drill moves out, as in item 14. This replaces `direction.md`'s reordering.
- **The Book One ending** is built as in item 4. Don't ask about it.
- **The first night** (`intro` through `dawn`) comes out of the campaign as in item 5:
  - Take it out of the stage order and leave its code in place.
  - Update `ACTS`, `LESSONS`, the chapter list, saves that point into it (map them to `tracks`), `G.finish` and the playtest's `TO=` defaults.
- **"Then we put them down twice."** stays, said by Corin.
- **The opening cards** are cut, as in item 2. The forecourt still sets `G.seenHalls`, since the halls depend on it.

**Ground rules**, carried over from `direction.md` section 0:
- Don't change combat feel: no changes to `data.js`, the player's clips, or gameplay shake and hitstop.
- **The sword pickup at the waystation stays exactly as built**, with its gold flash, ring, sparks and slow motion. So does the flourish on the remembered moves.
- Never add anyone asking the hero's name, act numbers on screen, or pitched or sweeping synthesized cues on the Door. Never move the sun in view.
- Every new or changed line is a draft. Mark it `// (draft)` in the code and list it in your closing note in `CLAUDE.md`.
- **Never put code after a `//` comment on the same line.**
- Do one item per commit, in the order of the "Order of work" section at the end of this document.
- After each item, run `npm run build && npm test` with `FROM`/`TO` set to the stage, and look at the shots. The bot runs with `G.auto`, which shrinks waits, so it can't judge timing. Say in each commit message what the owner should play to judge it.
- Check every reshot scene on a phone: `node test/playtest.mjs phone`.
- Read `CLAUDE.md` and `docs/story.md` first.

**Still the owner's to decide.** When you reach one of these, stop and ask:
- What the bead looks like up close, and whether it has a name (item 3). Build the beats with a plain lit bead.
- The squad's new looks and faces (item 6): built 14 Dec 2026 (`SQUAD` in `src/actors/data.js`, `test/squad.mjs`).
- Anything that changes how a fight plays.

---

## The verdict in one paragraph

The premise is excellent and rare: a man saves the world, and the price is that the world never happened to anyone but him. The Book One / Book Two frame (the broken sword, glass as stolen time, every piece an eye) gives it a spine most games never find. But the build tells this story the way a wiki would. It opens on two cards of backstory. It explains the twist before it shows it. It keeps the hero passive for six chapters, and it reads him to us through floating thoughts. It scores every minute with music, and it ends on a proof-of-concept chapter that belongs to a different, cheaper game. The fix is not more content. It is **withholding, reordering and cutting**, so the player is put in the hero's state of mind instead of being told about it.

---

## Must change (in order of how much they matter)

### 1. Stop explaining the twist before you show it

**The problem.** At the Door, the Usurper says what the seal does ("Everything I took goes in with me... Out there, none of it will have happened. ...Only you will remember this."). Then the game shows the court restored. The player receives the explanation, then watches an illustration of it. The walk back up, the best idea in the prologue, is a man who can't take in what has happened. But the player already knows exactly what happened, so they watch him being confused instead of being confused with him.

**The change.** Cut the Usurper's first two lines. He goes through the Door in silence, or with one personal line that explains nothing (draft: "...You'll see."). Then cut hard to the court, whole. The player walks up through empty halls and into a living court with no idea why, sharing the hero's vertigo. The strangers' blank looks become genuinely unsettling instead of illustrative. The rule ("only you will remember") is said once, later, by the voice in the sergeant, where it is a horror instead of a briefing. That scene's line "I told you only you would remember" then becomes the reveal of the whole prologue (reword it to suit; see 9).

This is the single highest-value change in the game. It costs two deleted lines and a reworded one.

### 2. Open on motion, not on cards

**The problem.** The first thing the player sees is two cards: "At the end of the war, the Usurper nearly took the realm." / "Many tried to intervene, but only one succeeded." Then comes a slow walk, then a sentry who stands still at 40% damage while hints teach the lock-on. The game's first image of its hero is a man being tutored by an enemy who doesn't fight back.

**The change.**
- **Cut the opening cards.** The forecourt full of the dead *is* "many tried". The cold light in the doorway *is* "nearly took the realm". The cards are the only place the game tells the player what it is about to show them twice.
- **Build the tabled cutscene**: him fighting his way in through the gate. Make it twenty seconds at most, three cuts, no music until his first blow. Hand over control **mid-motion**, with him already running at the barricade.
- **Make the lock-on lesson happen in a fight.** The sentry holds the breach and swings properly. The hint comes on his first wind-up (the same rule the waystation's tips already follow: slow the fight for the thing that calls for the move). A tutorial foe who doesn't threaten teaches the player that this game's fights are fake.

### 3. Give the hero a want before the tracks north

**The problem.** From the walk-out to the tracks north, everything happens *to* him. Raiders come, and he picks up a sword. The Watch takes him. The sergeant sends him on patrol. The corporal gives him a boy. The sergeant gives him a stripe and an errand. The first thing he goes after himself is the tracks north, about eight chapters in. A protagonist with no want reads as a camera with a sword. Players feel this as "why am I here?", even when every individual scene is good.

**The change: plant a piece of the sword early, and make it his private reason.** Five pieces flew out over the court. One should reach him in Book One long before the hollow:
- **At the waystation**, the raid leader wears something at his throat: a bead of pale glass, faintly lit. Only the player and the hero register it, in one insert as the leader dies. He takes it. Nobody sees him do it.
- **At the muster**, he could escape, and the build makes him a prisoner. Keep the coercion, but add one shot: alone, he turns the bead in his fingers. It is dark. It lights for a moment. **He chooses the frontier**, because that is where it came from. The lieutenant's "walking away would make you a deserter" is then not his cage but his cover.
- **On the frontier** the bead is his secret. He takes it out at night. It lights at the beacon when the raiders come, and at the caravan when the Veiled stand. The player learns rule 2 of glass ("if it is lit, he is watching") by watching the hero learn it, years before anyone says it.
- **At the tracks north**, "...It was shut. I shut it." becomes a man who has carried proof in his pocket for months and finally can't pretend.

This gives Book One a throughline, a secret (dramatic irony that lasts, instead of being spent on "nobody knows his name"), and a payoff the Book Two frame already needs. It also means the Usurper has been watching him through his own pocket. When the voice says "There you are", it lands twice.

### 4. "Break it" is the mistake, and Book One should end on it

**The problem.** The story's own rule 3 says glass can't be destroyed: break it and you only get more pieces. In the build, the hero orders it broken twice: "...Break it, Wren." and "Break it. The door. Every piece of it." The story doesn't know yet that this is his error. The current ending fades to black, plays a shatter sound and hides the door.

**The change. Make Book One end on the consequence.** He has the door broken, and this time we see it: the corporal's own first blow, then the door going over. Then hold on the rubble. In the sand lie hundreds of shards, and one by one they light. Every piece is an eye. The hero stands in a field of them. Among them is the piece of the blade itself (the "...His sword." beat the Books outline already plans). Cut to the Usurper at his Door, looking out. Black.

The protagonist's instinct, the thing a soldier does to a threat, has multiplied it. That is a Book One ending: the hero learns the rules of the war by losing a round. It also turns "...Break it, Wren." from a cool line into dramatic irony on a replay.

### 5. End the build at the tracks north, not on the first night

**The problem.** The first night at the ruins (`intro` through `dawn`) is the proof of concept, and it plays like one. "Always, Captain." "That was not a request." A boss who announces herself in purple shock rings, and a banner reading "SHE STOPS HOLDING BACK". Then "End of the first night. More to come." Everything before it has grown up; this hasn't. Because it is last, it is what players remember.

**The change.** Make the tracks north, with the ending from 4, the last chapter of Book One and of the current build. Close it with one card that does what the dawn report did well, an official record that is wrong. Draft: *"Report of the Western Watch. Sergeant of the well picket: killed by raiders. Twelve drivers: not found."* "The unsung" is the record being wrong, and the player knowing it.

Keep the first night's level and systems (the Narrows, the stretchers, the hold) for Book Two, rewritten. Specifically:
- Vessa's lines are speeches.
- The phase-two banner is an arcade title card and goes.
- The spar's "Where did you learn all this?" exchange is good. Keep it, and move it wherever Book Two opens.

### 6. Fewer people, each one unmistakable

**The problem.** Hale, Brann and Wren are three closed helms in the same steel, told apart by nameplates and hair colour nobody can see. Their lines are interchangeable: you could swap almost any line of Hale's with one of Brann's and nobody would notice. The outline needs the player to love them, because their deaths are Book Two's cost. Nameplates are a HUD solution to a casting problem.

**The change.** Give each one a silhouette, a job and a single behaviour, and write every line to it:
- **Hale.** The biggest man in the line, carrying something long (a spear or a two-hander). **Gives the credit away.** It is his whole character, and the outline already plants it.
- **Brann.** Shield, stocky, closest to the hero in every formation. **Asks how.** He is the one who wants to learn, and who watches the hero fight.
- **Wren.** Light kit, no shield, a climbing rope coiled over one shoulder. **Notices.** She sees the glass, the helm he never takes off, the bead in his hand. She is the one who survives, so she is the witness.
- Faces: open helms or none at the fire, at least. Real faces carry grief scenes; that is why the owner keeps choosing helms ("until the face art is better"). Getting those faces good is worth an art pass of its own, before Book Two kills these people.

Once they are distinct, delete the line that tells you which is which (Brann's "His brother was the same") and let behaviour do it.

### 7. The sergeant needs one scene of his own before he dies

**The problem.** The sergeant has been a function in every scene: the bout, the briefing, the stripe, the order. We respect him, but we never see him off duty. So his death is sad in principle, and tense because of the staging, but not *personal*.

**The change.** Give him one quiet minute somewhere before the tracks north. Two candidates already exist:
- At the whetstone by the palms (the camp has one).
- At the corporal's grave on the picket's morning.

He sharpens the squad's swords. He sharpens the dead corporal's sword, which nobody has claimed, and lays it on the grave. Then plant "get them home" (`direction.md` 3.10 item 8) as an ordinary order. At the tracks north, the sword he dies holding is one he sharpened. No new dialogue is needed beyond a line or two.

### 8. Kill the thoughts, almost all of them

**The problem.** There are twelve `ui.thought` calls, and most of them caption the picture: "The glass is gone. ...And the dead.", "...A door.", "...Their blades. Glass.", "Not here. Into the Door.". Floating italic text over a man's head is the game reading his mind aloud. It also lets every other tool off the hook: why stage a reaction when you can caption it?

**The change.** Keep at most four in Book One, chosen because the picture *cannot* say them:
- "...It was shut. I shut it."
- "...No. Not out here."
- "...Him."
- the heavy blow's "...The weight of it.", which answers a card

Every other thought becomes a piece of staging: where he looks, how long, what he does with his hands. That needs a small vocabulary of body language for the hero, which the rig can do today: a head turn held too long, a hand that closes, a step that stops. Build those, and the hero gets an inner life without words.

### 9. Rewrite the Usurper as a person, not a narrator

**The problem.** All six of his lines are about the rules of the plot. A villain who only explains has no appetite. The Books outline gives him a real one: a man handed forever, who chose to keep it. He should sound like someone who has lived too long and finds the hero the only interesting thing left.

**The change.** He gets fewer lines, and each one is about the two of them, not the mechanics. Drafts, for tone only:
- At the Door (after 1): "...You'll see." Or nothing at all: his eyes, behind the glass, as the leaves close.
- Through the sergeant:
  - "...There you are." Keep it; it's perfect.
  - "A yard hand. A corporal. You do keep starting again, don't you?" Keep it.
  - "I told you only you would remember. I never said that I would forget." It is clunky and refers to a line that, after 1, he no longer said. Replace it with one that delivers the rule as a threat, draft: **"Nobody remembers you. ...Except me."**

### 10. Turn the cards into pictures

**The problem.** There are twelve card screens. The road's two pages are the emotional heart of the prologue: he asks which war; he sells the armour, the sword last; his hands forget. They are delivered as text on black, which is the cheapest possible way to tell the most expensive part of his life.

**The change.** Make "The road" and "The years" a **playable montage**: three or four tiny scenes of 15 to 30 seconds each, under the same track, each ending on a hard cut.
- A well: he asks a woman about the war. She asks which war. He doesn't ask again. **One line.**
- A trader's stall: he lays down a pauldron, then a helm. Last, the sword. **No lines.**
- Years later: a man with a head-wrap carries water at the waystation. He passes a rack of tools and doesn't look at the old spear in it. **No lines.**

Then the waystation proper. The card text can stay underneath as a single line per vignette if the owner wants the words. Reuse sites that exist; this needs staging, not levels.

The other cards ("The well picket, that night", "Before light", "The deep desert") are scene headings. Replace each with an establishing shot that does the job: the picket's fire at night; the stakes, grey before dawn; a wide of dunes with five figures small in it. A heading should be a picture.

### 11. Take the HUD out of the horror

**The problem.** In the hollow, the most frightening place in the game, a gold-flashing objective arrives with a two-note chime ("Stand together"), a chevron points at the door with a distance in metres, and nameplates float over the squad. Every one of these says "this is a level". The dread the drivers build is spent the moment the UI says "objective updated".

**The change.** Add a per-scene `quiet` mode: no objective arrival flash or chime, no waypoint, no nameplates, and passing lines only. Use it in:
- the halls before the knight
- the walk back up
- the picket's night
- the whole of the hollow

The track is the waypoint. The ring of Veiled is the objective. Players will find their way; the testers' complaint about getting lost was in open country, not on a track between dunes.

### 12. Silence is a sound; score less

**The problem.** Every chapter has a track under nearly every minute. Fourteen named tracks crossfade at scene boundaries. The music tells the player what to feel before the scene has earned it. And there is almost no ambience to fall back on: the only bed is birds in the restored court.

**The change.**
- **Ambience beds are cheaper than music and do more:** wind and grit for open desert, fire crackle at the picket, low room tone in the vault and the halls. The Sonniss picks include desert and cave ambience.
- **Silence these stretches outright:**
  - the walk back up, until he reaches the court and hears birds
  - the walk north from the first driver to the rim of the hollow, with wind only
  - the sergeant's death until "It's just cold."
  - the Door's light finding the Usurper, with room tone only
- **One rule:** music arrives *after* the moment it scores, never before (`direction.md` 2.4).

### 13. One kind of spectacle per thing

**The problem.** Gold flashes, shock rings, sparks and hitstop mark the sword pickup (the owner likes it, and it stays). The same kit marks remembered moves, Vessa's entrance and phase change, a Veiled getting up, the knight's death and the Usurper's blows. When the same flourish marks a power-up and a death, it means nothing.

**The change.** Give each effect one meaning, and audit every use against it:
- **Gold** is the hero's own strength coming back: the sword pickup and remembered moves. Use it nowhere else.
- **Pale, cold, lit glass** is the Usurper watching. It appears only when he is: the Door, lit pieces, the voice, the bead from 3. Reserve that colour.
- **Hitstop and shake** belong to the player's own blows and to impacts that hit the hero. A death the player watches gets none (`direction.md` 3.1).
- **Purple** is the Witches'. It is barely earned yet; keep it off screen in Book One except as the faint violet in the Veiled's eyes.

### 14. Don't put lessons inside grief

**The problem.**
- The day after the corporal is buried, the drill plays as comedy.
- The night they come back from the caravan, the drill follows "...Break it, Wren." and turns the scene's ominous end into a training montage with a pratfall.
- The camera hint sits inside the wordless walk back up.

Each one is a good idea in the wrong room.

**The change.**
- **The picket's drill** moves to a later sunrise, or keeps its place with its comedy cut to one laugh (`direction.md` 3.8).
- **The fire's drill** moves to the start of the tracks north's walk out, or to the caravan's opening: anywhere that isn't right after the glass. Then the fire scene ends on "...Break it, Wren.", and the next image is him alone at the stakes. The motive ("It was two today. It won't be two again.") still works the next morning, said as they arm.
- **The camera hint** moves out of the ascent to the waystation's first free walk.

---

## Should change

- **The forecourt and the halls teach in the same shape.** Both open on a foe finishing off one of ours before control is given. Keep it in the halls, where it's better staged, and give the forecourt the fight-your-way-in opening from 2.
- **The dying knight explains too much and too cleanly.** "We all cut him. He bled like a man, and got up again. Three times I watched him not die." is good. "The Door below is his. It is what he came down here for." is a briefing. She is dying, so give her fewer, broken words, draft: "...The Door. Put him through it. ...Shut it." The player can work out the rest.
- **The false ending has two raises.** The execution raise has a gold flash and a held top. Then the Usurper's own raise before the kick has a held top too. Two "held blade at the top" beats in one scene blunt both. Keep the hold on the kick, and cut the execution's hold to a beat.
- **The muster is two scenes wearing one coat.** It holds the trial (good, and kinetic) and the hero's legal status (dry). Let the bout carry the scene. The posting ("Western Watch. Third Company." / "...Poor devil.") is the right button. Move everything about deserters and the raiders' man into the waystation's arrest, where it's motivated.
- **The beacon is the game's first triumph and it lacks a picture.** One wide: the fire catching against the dusk, the raiders running across the bottom of the frame, and the hero turned away from the credit Hale is giving him (`direction.md` 3.7). That frame is the game's thesis in one shot; it should be the screenshot on the store page.
- **The caravan's walk out has the plainest image in the game, and doesn't use it.** The water casks poured out "so nobody walks back" is a chilling detail delivered as a line. Show it first: a wet stain going dark on the sand, the hero crouching to touch it. *Then* Corin asks why.
- **"Then we put them down twice."** (owner-kept). It is an action-movie button and the scene doesn't need one. If it stays, give it to the youngest voice, so it's bravado and not a quip.
- **Corin's crimson.** He wears the colour of his later crest from the start. Good. Make sure nobody else on the frontier wears crimson in Book One, so it reads as his.
- **The ending of every scene is a fade 0.6 s after the last line.** Every scene should end on a held image (1.5 to 3 s), and roughly one in three should end on a hard cut instead of a fade (`direction.md` 2.1).

---

## What to protect

These are the bar. Don't let any change above sand them down.

- The premise, and the court restored at the same evening hour.
- The yard hand nobody looks at: "Him? He's the yard hand. He hasn't even got a knife."
- The raider under the arch behind the dozing guard.
- The kick, and the sword breaking in the closing Door.
- The corporal at the trough: "I'll hold it."
- "Where he sat: nobody." on the picket's morning.
- The drivers turned to glass, the first one facing home.
- "It doesn't even hurt. It's just cold."
- "...There you are."
- The learning-by-teaching idea itself: the player learns by teaching the boy who will die.

---

## Order of work

1. **The story changes** (decided by the owner, Dec 2026):
   - Cut the Door's explanation (1).
   - Cut the opening cards (2).
   - End the build at the tracks (5), then build the Book One ending (4).
   - The Usurper's lines (9).
   - The bead (3), which plants in the waystation, the muster and the frontier.

   These change what the story *is*, so do them first. Everything else follows from them.
2. **Cheap and big:**
   - Thoughts cut (8).
   - Quiet mode in the hollow and the ascent (11).
   - Silences and ambience beds (12).
   - The drills moved out of grief (14).
   - `direction.md` P1.
3. **Building:**
   - The camera grammar from `direction.md` section 2, then:
     - the forecourt's opening (2)
     - the bead's inserts (3)
     - the Book One ending (4)
     - the sergeant's whetstone (7)
     - the road montage (10)
4. **Art:**
   - Squad silhouettes and faces (6), before Book Two kills them.
