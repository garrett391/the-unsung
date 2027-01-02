# The Unsung: the bible

The game's design rules as they stand now: story, telling, picture, sound, HUD, cast and places. It holds only what is current. The history behind each rule is in `docs/notes-log.md`, and the story itself is in `docs/story.md`.

**Who wins.** The owner's word in the current chat comes first, then this file, then `docs/story.md`, then the notes log.

**Keeping it true.** When the owner sets, changes or drops a rule, change it here in the same commit, and add the dated entry to the notes log. Leave out anything that only applies to one scene.

---

## 1. What the game is

- A third-person sword-combat game for the browser, phones included. It is a story campaign told in chapters, and fighting is its core.
- **The premise.** A man stops the Usurper in a vault and drives him through the Glass Door. The Door takes everything that was the Usurper's out of the world: his years, his war, and everyone who stood against him. The man walks out into a world where none of it happened. Only he and the Usurper remember. Nobody ever knew his name, because everyone who did is behind the Door.
- **The heart:** "A man who has lost his identity, who happens to be a terrifying fighter, going through a war."
- **The themes:**
  - doing the work without being thanked;
  - what you leave behind in the people you train;
  - losing someone right after they come into their own;
  - choosing peace after war.
- **Tone:**
  - Brutal, in the manner of the *Red Rising* books. People the player has come to like die, but only after they have become friends.
  - Melancholy over adventurous.
  - The frontier is *Dune*: sand, scarcity, and an enemy that knows the land.
- **Structure.**
  - **Book One** is built. It runs from the forecourt to the tracks north and ends on a piece of the Usurper's sword.
  - **Book Two** (proposed, liked) is the hunt for the sword's pieces.
  - The story is solid up to the sergeant turned to glass. After that, `story.md` is only pointers, and a new idea need not be bent to fit them.
- **The chapters of Book One**, in order:
  - Prologue: forecourt, halls, the Glass Door, the walk back up (`ascent`).
  - The road (cards).
  - The years between: the waystation, the muster.
  - The Western Watch: the patrol, the beacon, the picket, the first lesson, the lost caravan, the black tents, the tracks north.
  - The first night at the ruins (the proof of concept) is out of the campaign. Its code is kept for Book Two to draw on.

## 2. Hard rules

These are never broken without the owner saying so.

1. **Original IP only.** The story began as Zelda fan fiction and was rewritten.
   - Never use Nintendo names, characters, places or move names.
   - From any outside reference, borrow only generic features, never its design, crest or gear.
   - Echoes of other stories' ideas are fine (the owner doesn't mind the broken sword or the Horcruxes).
2. **The hero is never named, and nobody asks his name.** Nobody ever knew it, and nothing was struck out. His speaker label is:
   - "Stranger" in the restored court;
   - "Yard hand" from the waystation to the first lesson;
   - "Corporal" from the caravan;
   - "Captain" later.
3. **Combat feel is the core asset.** Never change the player's moves, clips, numbers, or gameplay hitstop and shake as a side effect of other work. Change them only deliberately, in small steps, on the owner's word. Ask before anything that changes how a fight plays. The owner wants fights hard, not easy.
4. **Browser only, phone first.**
   - Every feature has touch controls and runs acceptably on a phone.
   - Every cutscene is framed for a phone held upright.
   - Graphics quality is decided only in `src/gfx/quality.js`.
5. **The seal takes; it never rewinds.**
   - Nothing goes back in time. The hour doesn't change.
   - The people who fought the Usurper are gone, not alive somewhere and younger.
6. **No thoughts.** The hero's inner lines are all cut, and none are to be added. Use a picture or a head turn instead.
7. **No act numbers on screen.** "Act I" is a working name only.
8. **Never move the sun in view.** The one exception is slowly, through a hold.
9. **Every new line is a draft** until the owner approves it, and gets listed as one in the log.

## 3. Telling the story

**Show, don't tell.**
- Never explain a twist before it has been shown.
- Never restate the theme (no "nobody saw it").
- The rules of glass, below, are shown and never said in Book One.
- Say more with less: when a scene drags, cut before adding.

**Words between scenes go on black cards** (`d.chronicle`).
- A card that tells story waits for a tap: the prologue, the road, the Western Watch, the reports.
- A card that only gives a place and a time goes by itself.
- The owner prefers a clear card to a staged scene the player has to work out.
- No errands without a point.

**Dialogue in play is never tapped.**
- Every line goes by on its own: 1.5 s plus 50 ms a character, then 0.3 s.
- Nothing waits for a tap except the story cards.
- Keep exchanges in missions short, as passing lines where nothing depends on them being read: testers skip tapped back-and-forth and do read the cards.
- Lines should sound spoken, with contractions and plain words.
- A line that everybody stands and listens to is about twelve words; one that needs more is two, with something done between them (owner, 30 Dec 2026: cut to "fit the more realistic look"). Passing lines that people say at their work may be longer.
- The hero answers his own people, briefly. He has no small talk and never tells stories about himself.

**Scenes.**
- Give a scene with several speakers a shot per speaker, and keep the speaker on screen when he speaks.
- Hold a set-up rather than cutting on every line.
- Cut on action.
- End scenes on a held picture, not on a line.

**Pace.**
- Gaps between the Western Watch chapters are weeks.
- "The seasons after" is the one long jump, and it is the break between the books.

**Lessons.**
- Moves are taught, never unlocked.
- The forecourt and the halls are the only tutorial; the Glass Door teaches nothing.
- At the waystation the roll and the heavy blow come back to him as memories.
- From the first lesson on, the player learns moves by teaching them to Corin.
- No lesson inside grief.
- Every move taught gets the flourish the first time it is done: its name as a banner, the gold flash, the ring. The forecourt's strike is the exception, being too early to make an achievement of.
- At the waystation the two moves have the gold flash and the ring and no banner: the move's name heads its tip, and goes with it (owner, 28 Dec 2026: "once it's done the text goes away"). No objective stands over a lesson of that kind either: the tip is what is asked.

**Slowed tips** (`ui.tip`).
- Use them only for first-time tips while a foe is loose, once or twice a chapter.
- Bring one in at the moment the move is called for (a wind-up, an opening), never at the start of a fight with nothing coming. A fight may open on that moment: the waystation's duel begins with the raider's swing, and the roll's tip with it (owner, 28 Dec 2026: "it should be like the opening where it happens right away").
- The second tip follows the first at once, as the forecourt's strike follows its lock. A tip for a blow comes when the foe is within that blow's reach: slowed to a tenth, nobody can walk to him.
- Nobody is stunned to make room for a tip (owner, 28 Dec 2026, of the raider left reeling after the roll: "Seems odd to me"). The foe stands as he fights and only holds his next cut while the tip is read and the move made.
- A lesson where the foe stands still gets a plain hint.
- Name buttons with placeholders (`{b}`, `{d}`, `{k}`, ...), never in words.
- A parry is "press and hold", never a tap.
- The reminder to lock on appears only in the halls, the waystation and the muster. After that, players play how they play.

**Glass** (the full rules are in `story.md`, under "What glass is").
1. A glass blade takes the years its victim had left and leaves glass, still and cold.
2. The years stay in the blade, so its bearer can't stay dead. He spends a life each time he falls, and glass grows over him the more he carries: the hand, the forearm, the arm, then up to the jaw. One has gone further (owner, 22 Dec 2026): the first Veiled of the lost caravan, whose veil is cut off him at the end of the duel, has the sword side of his face gone to glass, the eye a black hollow and the teeth bare back to the ear. Only he is shown without his veil: it is what lets the drover know him.
3. A blade with nothing left in it breaks when its bearer dies.
4. Only people have time to take.

Following from these:
- **Lit glass means the Usurper is watching**, every time. A window or a bottle is only glass.
- **Everyone bleeds**, glass soldiers too. What breaks is the blade, never the body.
- **The shard** he carries is the only one. It has no name, nobody speaks of it, and it lights only when the Usurper is watching. It is not a collectible.
- **The monster is held back.** The shape behind the Door is seen only at the end of the tracks north. It may come back in a nightmare or flashback, never early.

## 4. Picture

**The look.**
- Stylized and cel-shaded (`toon()`), with rim-lit figures, bloom and a grade.
- The owner is willing to go as far as *Breath of the Wild* detail. Nothing may read as Lego or Roblox.
- The vault and the halls are the bar: "everywhere should look that good."
- What makes them work: they are enclosed and composed, lit to say where to go, and lived in. Do that out of doors too.

**Colour script.** Each place has its own (see Places).
- Bright emissive colours (above 1) are what bloom, so keep them sparing.
- Blood is dark and muted, never bright red or cartoony.

**One meaning per effect.**
- **Gold** is the hero's strength coming back (the sword pickup, the remembered and taught moves) and nothing else.
- **Pale lit glass** is the Usurper watching.
- **Hitstop and shake** in play belong to the blows the player strikes or takes. In cutscenes, slow motion and hitstop may be used where the scene wants them.

**People.**
- Bare faces can carry a scene since the graphics audit (23 Dec 2026; owner: "The faces are looking cool and hyper realistic"). Until then helms were preferred, because faces were too plain for it.
- Anyone who appears in more than one scene keeps one fixed face.
- **Nobody changes while he is looked at** (owner, 23 Dec 2026: people's detail changing, "especially in cut scenes", looked like "something isn't properly loading right"). What a phone saves by drawing people plainer is saved where they are small.
- The line and the raiders are mixed in skin tone, and the line has women in it (`FACES`).

**Things beside people.**
- What people stand by, lean on or hold in a close shot is made as they are: boards, nails and straps, not a brown box (owner, 24 Dec 2026, of the Glass Door and the waystation's doors: "so the art doesn't look mismatched"). What it costs a phone is paid for in the same place, by drawing what never moves there as one.

**A staged fight.**
- Nobody in it stands and waits his turn (owner, 24 Dec 2026, of the opening: "weird with them all standing and waiting for their turn to get slashed"). Whoever is in the picture is at swords with somebody, on his way, or off his balance, and the next is on the hero before the last is done with. If there are more foes than he can fight at once, others of ours are fighting them. (Of the scenes; how foes take turns in play is how the fight plays, and is the owner's.)
- The hero never turns his back on a foe he knows is there, or walks away from one, so that the next move can be staged (owner, 28 Dec 2026, of the opening: "why are you shuffling away when you know there is another enemy right there"). He faces him, and what he dodges he goes in under.
- The blow is what is seen, not the light round it: in a staged fight a blade leaves a thin line and a man struck keeps his colours. Play has its streaks and its flash as before; they are part of how a blow feels, and the owner's to change. (Owner, 28 Dec 2026, passing on an audit of the opening to take or leave.)

**Camera.**
- Use held set-ups, not shot and reverse shot.
- Use inserts (a locked-off cutaway) instead of dips to black.
- Nothing stands between the lens and the subject: no props, backs, helms or crates.
- The camera is never inside geometry.
- Control is handed back by easing from the shot to the chase camera (`cam.behind`).
- The last move of a scene ends where the play camera stands, and goes there one way: it does not rise to look at something and come down again as he is handed over (owner, 28 Dec 2026, of the opening fight: "It shifts up very briefly and then shifts back down"). A camera that follows people gathers way and loses it; it is never at full speed at once.
- A turn of the camera to show who is coming starts from where he stands and looks: to the nearest door, the shorter way round him, once, and it stays there (owner, 29 Dec 2026, of the halls' second wave: "a little dizzying"). No flight across a room and back.
- A wait in a scene is as long as what is done in it: if he is already where he was to walk, the next thing happens (owner, 29 Dec 2026, of the captain standing at the Glass Door).
- The camera is fitted to the place, not the people to the camera: nobody walks farther than the scene needs so that the play camera has room (owner, 28 Dec 2026, of the duel moved down the waystation's yard to keep the well house out of its way: "the run a few extra meters back looks a little silly"). In play the camera goes round a tall thing marked for it (`sight.js`; so far only the waystation's well house), and keeps out of a gate it cannot see him through.

**The letterbox** is for turning points only:
- the opening fight;
- the Door's false ending and the sealing;
- the waystation's raid up to the sword;
- the beacon catching;
- the sergeant's death.

Dialogue scenes, glances and cards stay full-frame.

**A phone held upright** sees about 35° across, against about 82° on a wide screen.
- Two people side by side don't fit, so frame them in depth.
- Every cutscene is checked upright.

**Motion.**
- Nobody stands like a statue. Bystanders breathe, and people go about chores.
- Who speaks moves with his words, and in a scene the others look at him (owner, 30 Dec 2026: "Everyone is standing pretty still"). **Nobody's lips move** (owner, the same day): faces are left as they are.
- Heads lead turns, and turns are stepped round, never swivelled on still legs. Scripted head turns are eased.
- People walk with real steps and never slide. They go round each other and round props.

## 5. Sound

**Music.**
- Melancholy over adventurous, no vocals. The owner makes the tracks; prompts and sources are in `docs/music.md`.
- Music comes in on the event, never before it.
- Score less: silence is a sound. Music is left out for the first glass driver, the sergeant's death and the door in the sand breaking.
- But never no sound at all (owner, 19 Dec 2026: with the wind cut out in the drover's scene "it feels like something's broken"). Where the wind dies it drops low and stays; music goes out over many seconds, not two.
- Each chapter's tracks are set in `music.md` and the stage code. Don't reuse a chapter's theme elsewhere without a reason.

**Beds.** Each place has a bed of sound under it (wind, fire, the halls' room tone, birds in the restored court), and the owner likes them. Keep the room tone low: it competed with the music.

**Effects.**
- Use recordings over synthesis.
- No pitched or sweeping synthesized cues, nothing that sounds 8-bit or 16-bit, no cheesy swooshes or chimes, and none at all on the Door.
- From the sound library, nothing cinematic: no booms, airy whooshes or doors.
- The one exception (owner, 28 Dec 2026): the Usurper going into the Glass Door. While he hangs from his sword the Door's pull is a real force (a recorded eruption and storm, deep: the owner's pick of two), and the leaves meet with a recorded slam. They belong to that moment only. His flight back is silent, and the pull comes up out of that and never leaps from quiet to loud (owner, 29 Dec 2026).
- No sound whose pitch or tone is moved about by the scene, and no short dry blow without the room round it: the owner hears both as cartoonish (28 Dec 2026).
- Glass that matters must not break like a bottle: weight and stone in it, little above 5 kHz.
- The objective cue and the swings stay synthesized on purpose. The swings are part of combat feel.
- Footsteps are quiet.
- The owner judges every sound by ear. Nothing is final until he has heard it.

## 6. HUD and UI

- **Quiet** (`resetWorld({ quiet: true })`): for the halls before the fighting, the walk back up, the picket's night, the hollow and the like. Objectives arrive without the flash, with no nameplates and no pointer.
- **Hidden in cutscenes.** The HUD hides in cutscenes and under dialogue. The touch buttons are put away whenever the hero isn't the player's (the pause button stays).
- **Objectives** are short enough to fit a phone, and arrive with a gold flash and two soft notes. "Go there" objectives also set a place.
- **The waypoint** pointer appears only after 20 s of play without arriving, and never in a fight. Use marker beams sparingly.
- **Nameplates** show only in a fight: names and bars over soldiers, Corin's name alone. Out of a fight, a name shows over anyone named who is close by.
- **Health and stamina.** The ring at his side shows his guard and his stamina. The red mark round him shows where a javelin is coming from. The boss's bar or the lock-on's bar is at the top.
- **The title and menus** are subtle: plain gold-bordered buttons, quiet text links, one panel at a time. New settings go in a pause-menu group.

## 7. Cast

| Who | Look | Voice and part | Fate |
|---|---|---|---|
| **The hero** | The knights' colours in the prologue; a labourer's head-wrap in the years between; the line's steel with a closed helm, dark scarf and short brown mantle; the corporal's crimson stripe on his sword arm | Few words. Answers his own people. At home only in a fight | Lives. Saves the realm twice, unknown |
| **The Usurper** | Pale plate, tarnished gold, a crown and sword of glass, glass growing from his shoulder | A man given the sword to see what he would do with forever. Says almost nothing in Book One; speaks through lit glass ("...There you are.") | Sealed, not killed. His sword broke in the Door |
| **The dying knight** (halls) | Helmed in the captain's colours, a woman; the snapped end of a guard's blade in her side | Two lines, no more (owner, 27 Dec 2026): put the Usurper through the Door and shut it | Dies in the shot, where we see it; gone with the war |
| **The drover** | A cloth figure | A witness. Hid at the waystation; the caravan's survivor ("You're the yard hand." / "I was."), who knew one of the Veiled | Dies: a javelin at the caravan, before he can finish saying it (owner, 16 Dec 2026) |
| **The lieutenant** | A Black man, medium-dark brown, black hair and moustache | Decides. "The cellar, or the wells. Choose." | Open |
| **The sergeant** | A crimson crest across the helm from ear to ear, crimson sash, grey beard, shield | Tests him at the muster, gives him the stripe, has a minute of his own at the whetstone | Run through with a glass blade in the tracks north, saving the corporal with his shield rush; turned to glass; the Usurper speaks through him |
| **The corporal** (Corin's brother) | The boy's colouring and a short beard | "Keep him alive." | Dies of a javelin wound at the picket's trough |
| **Corin** | 14 (told them 16); iron hat, crimson neckcloth, leather jack over navy; his brother's short sword and buckler | Pushes back, asks questions, never asks the hero's name. Learns as the player teaches him | Dies in Act II, in the Long Cut, after he comes into his own. Not before |
| **Hale** | Big, deep brown, full beard going grey | Gives the credit away (waits for a lighter scene) | Dies in the run-up to the Long Cut |
| **Brann** | Fair, ruddy, red hair and moustache, kettle hat, mustard scarf | At the hero's shoulder from the riverbed on | Dies close to him in Act II |
| **Wren** | A woman, medium brown, the line's helm with her hair under the brim, a long black braid, a climbing rope, no shield | Climbs the beacon; finds the piece of glass | Survives; teaches in the epilogue |
| **The clerk** | Robe, mantle, felt cap, grey beard | Writes, and says nothing (since 2 Jan 2027) | |
| **Raiders** | Dark head-wraps, leather, bare forearms, rust cloth; throwers in red wraps with a case of javelins; only the **Tallymen** carry rope (owner, 19 Dec 2026: rope that is shown is rope that is used): indigo, a black goat-hair cord knotted in pale knots across the chest, one knot for each one taken, and a loop they whirl overhead and cast; a roped man's arms are pinned until he breaks it or the holder is struck | Clans who bring the Witches strangers so they keep their own. They run when a fight turns: a raider has one life and someone to go home to | |
| **The clan's elder** (the black tents) | Black head-cloth and robe, a grey beard, a brown mantle; a child at his side | Asks, and does not explain (owner, 1 Jan 2027): "So tell me. Which of these do I give them?" | |
| **The clan's chief** (the black tents) | Tall, bareheaded, bearded, in a black coat with a red sash, a torn camel cloak and a long sword (`clanchief`; owner, 1 Jan 2027: the one before was "pretty much a breaker". The horned one, `chief`, still leads the raid on the waystation) | The child's father. He yields, and lives | |
| **The Veiled** | Pale robe and mantle, a veil from under the eyes, painted eyes, glass up the sword arm a tier a life | People who chose more time. Silent, fearless; they get up once for each life in the blade | |
| **Not yet built** | | The Glassblower (a trickster who never lies and never tells the whole truth), the Witches of the dunes, Vessa (a proof-of-concept holdover; the story need not keep her), the sand-caller | |

## 8. Places

| Place | Site | Colour and feel |
|---|---|---|
| The forecourt | `fore` | A smoke-red sky and fire everywhere; the only cold light is the doorway. Whole, it is a gold evening with birds |
| The halls | `halls` | Holy and quiet, the room tone, torches, the realm's dead lining the way, glass thickening toward the Door |
| The vault | `ruins` with the Door's gate | Dressed stone, a barrel vault, glass veins, and the Door's light down the hall |
| The waystation | `way` | Late afternoon to dusk, the gatehouse dark against a low sun, each corner somebody's |
| The frontier and the well picket | `front` | Open ground with real height, not a walled box. The picket is a lived-in forward post for a dozen men |
| The wash | `wash` | Gravel and wind, the caravan's bend, the narrows between rock banks |
| The black tents | `tents` | Before light, under a moon (cold blue; the fires and two lamplit tents are the only warm things; the sky greys through the chapter): a bowl among rocks at the wash's mouth, a gully down into it, low tents of black goat hair round a fire, the caravan's oxen, a stake by the guard's fire, the caravan's salt and its drivers' things on a rail. In the morning the clan's dead in a row between the fire and the gully, one for each that was killed |
| The hollow | `hollow` | A bowl in the dunes, the drivers turned to glass, a door of glass with no wall |

## 9. Working with the owner

- He plays every build, on desktop and on his phone, and sends notes in batches. One batch is one chat.
- He wants the director to decide, not offer ("you're the director"). Make the call and say what it was.
- Nothing is set in stone except the hard rules above and what to protect below. He would rather cut than add.
- Say what has been checked only in stills, and what sound nobody has heard yet.

## 10. What to protect

These are the bar; don't let a change sand them down (from `director-audit.md`):
- The premise, and the court restored at the same evening hour.
- The yard hand nobody looks at: "Him? He's the yard hand. He hasn't even got a knife."
- The raider under the arch behind the dozing guard.
- The kick, and the sword breaking in the closing Door.
- The corporal at the trough.
- The drivers turned to glass, the first one facing home.
- "It doesn't even hurt. It's just cold."
- "...There you are."
- Learning by teaching: the player learns from teaching the boy who will die.

## 11. Open, for the owner

- What comes after the tracks north: the Book One ending beat (the piece in the rubble, "...His sword."), the camp scene, excursion 2, Book Two.
- The Glassblower's price, and how many pieces and regions there are.
- The ending.
- Health refills (a bandage or patch, maybe an inventory).
- Finishing moves and upgrades. The proposal is finishers quick and grim on people with the spectacle kept for glass, and no upgrade system.
- Whether the shard ever has a name.
- Faces and hands in the door in the sand (tried and reverted).
