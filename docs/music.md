# Music

Owner's direction: melancholy over adventurous. Instrumental only, no singing.

## Title theme: "Nightfall Over Dunes"

- File: `public/music/title.mp3` (trimmed to a 49.75 s loop, 160 kbps). Played by `playMusic` / `stopMusic` in `src/core/audio.js`.
- Generated with an AI music tool built on MiniMax's music model (the earlier drafts' tags say MiniMax), from this prompt:

> Instrumental, no vocals. Melancholy dark fantasy title theme, desert at night. Solo duduk or cello melody, soft string drone, sparse oud, distant frame drum heartbeat. Slow, 66 BPM, D minor. One restrained swell, then a quiet return. Mournful, spacious, not heroic. Loopable ending.

- Notes from the drafts: the tool has no instrumental toggle, only the text description, so the prompt itself must keep voices out: lead with "Instrumental, no vocals" and avoid words like "lament" or "choir", which invite singing. The long form of the prompt produced only a 29 s clip with no swell.

### Long form of the prompt (kept for reference)

> Instrumental only, no vocals, no choir, no humming. Melancholy orchestral title theme for a dark fantasy game set in a ruined desert camp at night. Slow and mournful, around 66 BPM, D minor. It opens with a solo duduk, or a cello if there's no duduk, playing a simple, sorrowful melody over a soft string drone and sparse plucked oud. Low strings swell slowly underneath. A distant frame drum pulses softly, like a heartbeat. The middle builds to one restrained, aching high point with full strings and a lone French horn, then falls back to the solo melody. A wide, cold, moonlit sound with lots of space and reverb. It should feel like grief for the forgotten dead, not heroism. No big percussion, no triumphant brass, no epic battle drums. Ends quietly on the drone so it can loop.

## The fight at the Glass Door: "A Blade For The Weary"

- File: `public/music/blade.mp3` (the owner's track, whole, re-encoded at 128 kbps; 2 min 56 s, looped). `playMusic('blade')`.
- Starts as the cold open fades up, taking over from the title theme. It stops when the Usurper drops to his knees, so the false ending plays in silence, and comes back as he lands on his feet.

## The sealing: "Beneath the Sealed Glass"

- File: `public/music/sealed.mp3` (the owner's track, whole, 128 kbps; 59 s, played once). `playMusic('sealed', { loop: false })`.
- Starts when the Usurper is beaten the second time and is dragged to the Door. It opens very quietly and builds, so it carries the sealing, the parting line and the cards of the road; whatever is left fades as the spar begins.

## Act I: "Beneath the Flagstones"

- File: `public/music/flagstones.mp3` (the owner's track, 128 kbps; the 1.5 s of silence at the start and 2.1 s at the end were cut so it loops without a gap: 57.55 s, looped). `actOne()` in `src/story/mission.js` plays it.
- Fades in over the Act I cards and loops through the whole first night, the Vessa fight and the dawn report included. Every Act I stage asks for it, so CONTINUE and retries from a checkpoint have it too.

## Act I, the fighting: "The Weight of Granite"

- File: `public/music/granite.mp3` (the owner's track, 128 kbps; the 2.3 s of silence at the end was cut: 2 min 58.7 s, looped). `actOne(true)` in `src/story/mission.js` plays it.
- Comes in when the "Raiders in the dunes" banner shows at the end of the spar and runs through the raid, the fall back, the hold and Vessa; "Beneath the Flagstones" returns at dawn. So the camp's theme is now only the quiet before and after.

## The waystation and the muster (Nov 2026)

Three tracks the owner made from the prompts below (Gemini), in the prompts' order. Each had about 2 s of silence at the end, cut so it loops (with a 60 ms fade against a click), and was re-encoded at 128 kbps. Their loudness already matched the others (about -12 LUFS), so the levels were left alone.

- "Twilight at the Well" (`well`, 62.4 s, looped): the yard. It comes in with the opening shot of the waystation, returns under the officer's column after the fight, and plays through the muster's talk and the clerk's table and on under the Act I cards, where "Beneath the Flagstones" takes over.
- "Iron Hinges, Silent" (`hinges`, 57.5 s, looped): not used (owner, Nov 2026: the switch from the yard's theme was unnecessary; "Twilight at the Well" now runs on until his hand closes on the sword). It used to play from about three seconds after the horn until the sword. The prompt asked for a slow tightening; the measured loudness is nearly flat (about -15 dB throughout, a little up past the halfway mark), so it is a held tension, not a build.
- "The Measure of a Blade" (`measure`, 2 min 58.6 s, looped): the muster's bout. It has a quiet passage of about 10 s a little past the two-minute mark.
- The raid itself, from the sword on: "The Weight of Granite" (owner: for variety; it used to be "A Blade For The Weary").
- `musicVol(vol, dur)` in `audio.js` raises or lowers the playing track without restarting it (unused for now).

### Prompts for tracks of their own (for Gemini, or any music tool)

These made the three tracks above. Same palette and key as the rest. Each leads with "Instrumental, no vocals" and stays short, which is what has worked.

**The yard** (the waystation at the end of a working day; after the fight; the muster's talk and the clerk's table). Replaces the borrowed title theme. Loop, 60 to 90 s.

> Instrumental, no vocals. Quiet, weary desert theme for the end of a working day at a caravan waystation. Solo oud picking a slow, plain figure, a low cello holding long notes under it, soft frame drum like slow footsteps, a few notes of duduk answering near the end. 60 BPM, D minor. Warm, dusty, patient, a little lonely. No swell, no percussion hits, nothing heroic. Even volume throughout. Loopable ending.

**The horn** (from the raiders' horn until he takes up the sword: the guard is cut down and nobody looks at the yard hand). Would replace the low-volume opening of "The Weight of Granite". 40 to 60 s, need not loop.

> Instrumental, no vocals. Tense, held-breath underscore for a dark fantasy game: raiders have just come through a gate. Low string drone on D, slow frame drum pulse like a heartbeat, bowed cello harmonics, a single oud string plucked now and then. 60 BPM, D minor. Starts almost silent and tightens steadily for 45 seconds without ever breaking into a theme or a big hit. Dread, not action. Ends on an unresolved held note.

**The bout** (the muster's trial with blunt steel: a test, not a battle). Replaces "A Blade For The Weary" there. Loop, 60 to 90 s.

> Instrumental, no vocals. Brisk, wary sparring music for a trial bout between two soldiers, watched by a company. Driving oud ostinato, frame drum and hand drum in a steady 6/8, pizzicato low strings, short cello phrases that push and pull back. 100 BPM, D minor. Focused and dry, a contest of skill, not a war: no brass, no big drums, no triumphant melody. Even energy throughout. Loopable ending.

## The picket: the corporal's death (Nov 2026)

Two tracks the owner made with Gemini from the prompts below. Neither had silence at the start; the 1.7 s and 2.6 s of silence at their ends were cut so they loop (with a 60 ms fade against a click), and both were re-encoded at 128 kbps. Loudness already matched the others (-12.3 and -12.0 LUFS after the cut), so the levels were left alone. Unheard: the owner's ear decides.

- "Only the Wind Remains" (`wind`, 63.3 s): no longer played (owner, 19 Nov 2026: he didn't like it). The file and its `TRACKS` entry are kept.
- "A Brother's Final Watch" (`watch`, 64.0 s, looped): the whole chapter. It takes over from "Beneath the Flagstones" as the picket fades up, runs while he walks in past Hale, Brann and Wren to the corporal and through the corporal's death, carries on across the dip to black into the morning, while he talks to the sergeant, looks for Corin on the rise and finds him, and under the next chapter's cards until `actOne()` crossfades to the camp's theme.
- It is preloaded once the beacon is lit, so it is ready when the picket starts.

**The night** ("Only the Wind Remains"):

> For a video game cut scene. Instrumental, no vocals, no choir, no humming. Sincere, simple elegy for a dark fantasy war game: a soldier has died, and his comrades stand over him. Solo duduk playing a slow, plain, legato melody, long breaths and held notes, over warm low strings sustaining soft chords. A cello joins in the second half, doubling the melody an octave below. 50 BPM, D minor. Earnest and grave, like a war film elegy. No plucked strings, no staccato, no waltz, no music box, no celesta, no bells, nothing quirky, whimsical or spooky. No percussion. About 50 seconds. Ends on a held low string chord that fades to silence

**The morning** ("A Brother's Final Watch"):

> Make a song to this spec for a video game scene. Instrumental, no vocals, no choir, no humming. Short, intimate, grieving piece for a dark fantasy game: a soldier dies of his wounds at a desert camp at dawn, and his young brother is left behind. Solo cello playing a slow, plain, broken melody, with a single plucked oud answering in the gaps. One soft, sustained string note underneath, and nothing else. 54 BPM, D minor. No percussion. It stays quiet and close, with one small rise near the middle, as if someone is holding back tears, then falls away. Warm and dusty, not epic, not heroic. About 50 seconds. Ends on one held cello note that fades to silence

Notes from these: the long "no ..." lists (no plucked strings, no music box, nothing whimsical) are what kept earlier drafts from turning quirky; keep them for other quiet cues.

Tracks are named in `TRACKS` in `src/core/audio.js`; one plays at a time. A new one waits for the old one to fade out, then fades in. A decoded track is large (about 60 MB for the three-minute one): `forgetMusic()` drops the ones not playing, and a long track could be cut down to a loop if phones struggle.

For new tracks (in-game music, stingers for the lesson, Corin's fall, dawn), keep the same palette and key so they sit together.

## The lost caravan (prompts written 21 Nov 2026; both tracks made by the owner with Gemini the same day)

Owner: the Act I pair ("Beneath the Flagstones", "The Weight of Granite") is carrying the patrol, the beacon and the caravan, and is getting repetitive. Two prompts for tracks of the caravan's own. As made, and placed by the owner (21 Nov 2026): "Midday Vigil" (`vigil`, 89.04 s, looped; the faster one, a placeholder he doesn't like much) plays from the picket scene through the old road, the search and the drover; "The Unceasing Gait" (`gait`, 89.45 s, looped) from the first fight at the bend to the end of the chapter, the Veiled and the after-scene included. No Act I track plays in the caravan. Each had about 2.1 s of silence at the end, cut so it loops (with a 60 ms fade against a click), re-encoded at 128 kbps; loudness already matched the others (about -13 and -12 LUFS). `wash()` in `mission.js` switches between them.

1. The wash, searching (replaces "Beneath the Flagstones" in the caravan):

> Instrumental, no vocals, no choir. A slow, uneasy desert piece for searching an abandoned caravan at midday. Sparse and dry: a lone low oud or nylon guitar picking a hesitant minor figure, long pauses between phrases, a bowed cello drone far underneath, soft frame drum struck only now and then like a slow heartbeat. High, faint glassy harmonics (bowed glass or a glass harmonica, very quiet) that drift in and out and never resolve. Melancholy and watchful rather than frightening; no melody that swells, no percussion build. About 70 bpm, D minor, 90 seconds, ends as quietly as it starts so it can loop.

2. The Veiled (replaces "The Weight of Granite" for the fight in the narrows):

> Instrumental, no vocals, no choir. Cold, relentless combat music for silent enemies who do not shout or run. Low strings in a driving ostinato, heavy frame drums and a deep tom on an uneven pulse (7/8 or a limping 4/4), no brass fanfare, no heroics. Over it a brittle, glassy lead: struck glass, celesta or high bowed metal playing a short falling figure that repeats like something that will not stop. Tension without triumph, melancholy underneath the drive. About 120 bpm, D minor to match the piece above, 90 seconds, steady intensity start to finish with no intro and no fade so it can loop.

## The tracks north: the drivers and the door (prompt written 24 Nov 2026; track made by the owner the same day)

"Before the Ground Settles" (`hollow`, 81.6 s, looped), made by the owner from the prompt below. It plays from the "The deep desert" card (owner, 25 Nov 2026: it used to wait for the first glass driver on the crest), and from the start of a retry before the door, until the Veiled get up. The 2.4 s of silence at its end was cut so it loops (with a 60 ms fade against a click), and it was re-encoded at 128 kbps. Its loudness already matched the others (-12.1 LUFS), so the level was left alone. "Beneath the Sealed Glass" stays for the sergeant's death. Unheard: the owner's ear decides.

Owner: from the first driver on the crest to the door, the chapter borrows "Beneath the Sealed Glass", which is the sealing's music (the Usurper beaten and shut in). A prompt for a track of its own. It would play from the first glass driver (`deep('sealed')` after the crest trigger in the `tracks` stage, and on a retry before the door) through the hollow, the walk down among the drivers and the talk at the door, until the Veiled get up and "The Unceasing Gait" takes over: about a minute and a half if he doesn't dawdle, so it loops. Suggested key `hollow` in `TRACKS`. Recommendation: keep "Beneath the Sealed Glass" for the sergeant's death after the fight, where the Usurper speaks through him; hearing the sealing's music again there is the callback.

> Instrumental, no vocals, no choir, no humming. Slow, cold, hushed dread for a dark fantasy game. Soldiers come over a dune in the deep desert and find the drivers of a lost caravan standing in a line, turned to glass. At the bottom of the hollow there is a door of glass standing in the sand with no wall around it. One of them has seen a door like it before and hoped he never would again. A low string drone on D that hardly moves. Bowed glass or a glass harmonica holding high, pale notes that drift slightly against each other. A solo cello playing a few slow, falling phrases, with long silences between them. Near the end, one duduk holds three or four long notes, then stops. Now and then a single soft, deep drum stroke, far away. 52 BPM, D minor. Still and uneasy: recognition, not surprise. No melody that swells, no build, no rhythm, no brass, no climax, nothing heroic. No music box, no celesta, no chimes, no bells, nothing whimsical or spooky. Even volume throughout. About 80 seconds. Loopable ending.

Notes: the long "no ..." list is what kept the picket's quiet cues from turning quirky; keep it. If the glass comes out as a twinkly celesta anyway, drop "glass harmonica" and ask for "high violin harmonics, sul ponticello" instead. If the duduk turns into a lament or a melody, cut that sentence.

## Sound effects

In use (Nov 2026): **20 Sword Sound Effects (Attacks and Clashes)** by StarNinjas, CC0, credit appreciated: https://opengameart.org/content/20-sword-sound-effects-attacks-and-clashes

- Sixteen of the twenty takes are in `public/sfx/` as short mono WAVs (24 kHz; WAV because older iPhones can't decode Ogg, and it has no encoder delay). Each was cut to start 35 ms before its strike and end where it dies away, so the sound lands with the blow.
- `hit1-5` (sword 1, 2, 3, 4, 7): a blow landing. `big1-3` (sword 5, 8, 10): heavy blows and ripostes. `clang1-4` (clash 2, 3, 4, 5): a block. `parry1-4` (clash 1, 6, 8, 10): a parry.
- `SFX.hit`, `big`, `clang` and `parry` play a random take (never the same twice running, pitch varied a little) over a low synthesized thump; the old synthesized versions remain as the fallback until the files load. Everything else (swings, rolls, the boom) is still synthesized, apart from the cues listed below.
- The war horn: removed (owner, 19 Nov 2026: it didn't sound good). `horn.mp3` and `SFX.horn()` are gone; the waystation, the beacon and the end of the spar play no horn. It was "Nordic warhorns sound effects" by fronbondi_skegs on Pixabay.
- Chosen by measurement (length, onset, decay), not by ear: the session can't listen. If a take sounds wrong, delete its file and lower the count in `TAKES`.
- `quake.mp3`: the vault shaking in the false ending, supplied by the owner (Nov 2026; source not recorded). Loudness-normalized to -16 LUFS, true peak -1.5 dB (two-pass `loudnorm`, linear), 24 kHz, 128 kbps. Twelve seconds: it hits at about 0.5 s and holds; `SFX.quake()` starts it with the first tremor and the scene fades it over 1.2 s when the Usurper lands. Its level is 1.6 in `SFX.quake`. `SFX.rumble` (20 Dec 2026) plays 1.7 s of it, from 1.6 s in and low-passed at 320 Hz, when a Veiled gets back up in a fight.

### Recorded cues from the Sonniss bundles (2 Dec 2026)

Five cues that were synthesized are now recordings, cut from the Sonniss #GameAudioGDC bundles (2019, 2020, 2023, 2024: royalty-free, commercial use, no credit required; never resold as they are or used to train AI). The picks were made from the owner's 162 flagged files by measurement (onset, length, decay, spectrum, voice pitch), not by ear: the session can't listen. `test/sounds.html` plays every take (open it in a browser). If a take sounds wrong, delete its file and lower its count in `TAKES` in `audio.js`; the synthesized version of each cue is still there as the fallback until the files load.

| Cue | Files | Cut from | What was done |
|---|---|---|---|
| `SFX.hurt` (the captain struck) | `hurt1-4` | Justsoundeffects, Melee Weapons: "WEAPAxe_Long Two-Handed Axe Flesh Hit" (hits at 2.4, 7.2, 9.6, 4.8 s) | 0.6 s each, low-passed at 7 kHz |
| the grunt under it | `grunt1-2` | Articulated Sounds, Fight Vocalizations: "EMOTE Joshua, Man, Pain Hurt Grunt Big 03"; 344 Audio, British Soldier Voices: "Grunts 16" | pitched down a tenth (both are high, strained cries); played quietly, at most once every 1.6 s, and only when he is under a quarter of his health (owner, 2 Dec 2026: on every blow they felt out of place) |
| `SFX.pierce` (a javelin strikes someone) | `pierce1` | SmartSoundFX, Medieval: "BOW Arrow Hit 05" | pitched down by 0.87 for the heavier shaft |
| `SFX.stick` (a javelin into sand) | `stick1-4` | TheWorkRoom Audio Post, Digging: "DIG002" (a spade going into sand, at 8.5, 43.4, 4.6, 30.8 s), over Neoprene Wet: "NEOW003" (gear set down on sand, at 3.7, 9.4, 15.0, 24.6 s) | the thud low-passed at 1.8 kHz and 7 dB under the spade, its peak 20 ms after the spade's onset |
| `SFX.charged` (the heavy blow wound up full) | `charged1-4` | 344 Audio, Medieval Battle: "Sword Scrapes Multiple, Battle, Metal, Slash, Draw" (its four scrapes) | 0.5 s each; a noisy scrape that rises and stops, with no ring |
| `SFX.shatter` (a glass blade breaks) | `shatter1-3` | Mechanical Wave, Glass: "GLASBrk_Glass Break Hit_04"; BluezoneCorp, Broken Glass: "glass_impact_break_002" and "glass_impact_break_small_014" | |
| `SFX.shatter(true)` (the door in the sand) | `pane1` | Airborne Sound, Elements Glass: "Glass,Plate Glass,Thick,Break,Topple,Schoeps" | 1.5 s; played with one of the three above, quieter |

All are mono 16-bit WAV like the sword takes, each cut to start 10 to 35 ms before its onset, faded out over its tail, high-passed at 45 Hz and set to a peak of -1 dB. The glass and the scrapes are 44.1 kHz (most of their sound is above 3 kHz); the rest are 24 kHz. Nineteen files, 0.85 MB.

Tried and dropped: a recorded tick of struck steel for `SFX.cue` (the fourth hit of Pole Position's "Spade - HIT - Drumstick - Ring - Mute", a fourth down). Owner, 2 Dec 2026: a downgrade from the two soft notes; a struck gong or cymbal might do, and the picks have none (the bowed cymbal and the dark chimes are long swells, not strikes). Levels in `audio.js` are guesses.

Candidates in the same folders for the cues still synthesized, not yet cut: swings ("SWSH_Woodstick Swish 03", four quick swishes with a 20 ms attack, which would keep the swing's timing; the MeleeSwingsPack takes peak 175 ms in), a body falling on a kill ("RL_bodyfall_Dirt_M4_Close_Stereo_Hard_Impact_10", "ARMOR Body Drop Chain Leather Short 02"), a shield block ("WEAPArmr_Metal Shield Block Hits", five takes). The swing is part of how the fighting feels: change it only on the owner's word.

### The sword breaks in the Glass Door, the first time (27 Dec 2026; replaced the next day, see below)

Owner: "Right now it sounds like a glass bottle breaking." It was one of the three `shatter` takes, small breaks with nothing under 800 Hz (their weight is at 5 to 9 kHz). `public/sfx/sunder1.wav` (`SFX.sunder`, 2 s, mono 44.1 kHz) is made of eight CC0 recordings laid over each other; none needs a credit:

| Part | When | Recording | What was done |
|---|---|---|---|
| the crack | 0 | Zane Little Music, "Deep Break 1" (a low, hard break); Kenney, Impact Sounds: "impactGlass_heavy_004"; IgnasD, "Ice breaking/shattering": the 0.59 s take, played at 0.7 | the first 0.5 s of the break; the glass thud 3 dB under it, the ice 4 dB |
| the blade going | 10 to 30 ms | IgnasD, the same set: its longest take (1.32 s) played at 0.72; the game's own `pane1` (thick plate glass) at 0.8, 7 dB under | slowed, so the pieces are bigger |
| more of it | 160 ms | IgnasD, the 1.04 s take at 0.8 | 9 dB under |
| pieces on the stone | 0.42, 0.55, 0.8 s | rubberduck, "75 CC0 breaking / falling / hit sfx": "bfh1_glass_falling_01" and "_04" slowed to 0.75 and 0.8, "bfh1_metal_falling_02" high-passed at 700 Hz | 13 to 17 dB under |

Then a little of the hall round it (the mix through 1.3 s of falling noise, 15 dB under), a high-pass at 45 Hz, a soft limit and a peak of -1 dB. Its weight is now at 0.8 to 6 kHz, with a tenth under 800 Hz. The recordings came from mirrors of OpenGameArt and Kenney on GitHub (`zuujis-cc0/opengameart-sound-effect-9`, `-10` and `-11`, `lavenderdotpet/CC0-Public-Domain-Sounds`), each with a CC0 licence file: this session reaches no other site. **Unheard:** made by measurement, and two other mixes were sent to the owner beside it (one with steel in it, one deeper, with stone). The glass blades that break in fights still play `shatter`.

### The Usurper goes into the Glass Door (28 Dec 2026, made again the same day)

Owner, of the first set: "a little too cartoonish". What was: one wind whose pitch, top and speed the scene moved (it wobbled, like a drawn whirlwind), and short dry blows with no room round them. Now his flight back is silent (only the kick, the boom and the hall), and from the moment his point goes in the stone until the leaves meet there is one recording of force that comes up in half a second and climbs; the scene moves only how loud it is (it gives way a little for the break). (Owner, 29 Dec 2026, of the first levels: "a little quieter when the usurper is pulled in. The quiet to loud is a little jarring." It was 4 to 5 dB louder, opened at full force, and leapt from a third to all of it as he went.) Every blow is played in a real church: the recorded echo of one (Nox_Sound, "IR_Church_Small_5m_Stereo", 585739; the break in "IR_Cathedral_5m_Stereo", 648945).

All from Freesound (the high-quality previews; each licence read on its page), all CC0, no credit needed:

| File | Cue | Made of |
|---|---|---|
| `pull.mp3` (6 s, mono, 112 kbps) | `SFX.pull()`: `to(k, sec)` (volume only), `end(sec)`; `SFX.pull(vol, rise, true)` as a loop, for the seal taking the court (30 Dec 2026) | Hendrik, a small eruption of the volcano Yasur (176589), the voice of it; FALL-E, "Avalanche, snowstorm" (702903); ThomEvans, "Tam tam (soft)" (423477); jfmcrae, "Thunder Sheet" (512928); CHallSmith, "Metal Distress, Barbed Wire in Windstorm" (870790); phonoflora, "liner gangplank groaning" (500008), coming up as he hangs. Most of it is over 200 Hz, so a phone plays it |
| `bite1.wav` | `SFX.bite`, the point into the stone | NeoSpica, "Rock Smash" (512243); ivolipa, "Hammering_rock" (332163); petebuchwald, "Sledgehammer Hitting Spike" (351312) slowed to 0.55; a little of xkeril, "Big falling debris" (703247) |
| `sunder1.wav` | `SFX.sunder`, the blade breaks | Euphrosyyn, "SFX_Destruction_Ice_x04" (380493), the body of it; Bini_trns, "splitting an old tree trunk" (354104) slowed to 0.75; ozymandias37, "Dead tree cracking" (867720); gladkiy, "breaking_glass_mirror" (276939) slowed to 0.7, low; 703247 |
| `slam1.wav` | `SFX.slam`, the leaves meeting (it was `boom`, a synthesized one, which other scenes still use) | TurtleLG, "JailDoorClose" (80449); kyles, "door metal big heavy close" (406197); j1987, "halldoor" (106128) |

**Unheard** by whoever made it: chosen by two machine listeners (one that names a sound, one that says how near it is to a sentence) and by measurement. What they said was wrong on the way, to save doing it twice: a rocket, a volcano or a drone as the voice of the pull is heard as a car or an aircraft; a tornado as a train; the first set as a train, a crowd and a whale. Two pulls were sent to the owner, and **he chose this one, the deeper** (28 Dec 2026). The other had the wind on steel wire as its voice, with a brighter, gusting top, and the volcano low under it.

### Birds in the restored court (2 Dec 2026)

`public/sfx/birds.mp3`: 42.5 s from 50.5 s of "MOROCCO Desert Camp Morning Birds 2.wav" (Sonniss GDC 2019 picks, ambience), mono, 32 kHz, high-passed twice at 700 Hz to take out the rumble, raised 38 dB (the recording is very quiet), then denoised hard (`afftdn=nr=30:nf=-25`: the owner heard hiss after the first, light pass) and low-passed at 10 kHz. Played by `SFX.amb('birds', 0.3, 5)` in the `ascent` stage once he is out in the court, looped with a 2.5 s crossfade made in the browser. The level is a guess for the owner's ear. Second pass (owner, Dec 2026: "very wavy when the birds aren't whistling"): the hard denoise had left the wind's remains at 0.7 to 1.5 kHz as a watery, flickering band between calls. Re-cut from the shipped mp3 (the source wasn't to hand): high-passed steeply at 1.9 kHz (six poles) and low-passed at 8.5 kHz. The birds are 2 to 7 kHz and keep their level; the gaps are a steady faint hiss. A gate was tried and dropped: it made the hiss pump.

### Footsteps (1 Dec 2026)

Two recordings by Nox_Sound on Freesound, both CC0, found and downloaded by the owner:

- "Footsteps_Mountain_Boots_Wet_Sand_Sequence_Mono.wav": https://freesound.org/people/Nox_Sound/sounds/564893/
- "Footsteps_Mountain_Boots_Gravel_Mono.wav": https://freesound.org/people/Nox_Sound/sounds/556002/

They were cut into single steps (each found where its loudness rises sharply), with a 4 ms fade in, a fade out over the last 45% and a high-pass at 45 Hz. Each step's first 150 ms was evened out to the same level (-22 dB RMS, peaks under -1 dB), and saved as mono 44.1 kHz VBR MP3s, about 8 KB each (200 KB in all).

- `step-sand1-10`: the walk at the start of the sand recording (0 to 20 s), which the owner liked best. 0.5 s each.
- `step-run1-9`: its run section (27.6 to 34.4 s), 0.34 s each, since run steps come 0.38 s apart.
- `step-gravel1-6`: the gravel walk (0 to 12 s). The run in that recording is a continuous crunch with no separate steps, and its later section is louder scuffs and scrapes, so neither was used. Second pass (owner, 2 Dec 2026: in the opening scene they sounded like Minecraft's): each gravel step pitched down by a fifth (resampled at 0.8, so about four semitones lower and a quarter longer), low-passed at 3.2 kHz with a 4 dB cut above 2 kHz to take the clicky top off the crunch, a 3 dB lift under 180 Hz for weight, and set back to the old level (about -26.5 dB mean). Sand and run steps are unchanged.

`SFX.step(kind, vol, rate)` plays them, and `footstep()` in `src/actors/char.js` calls it as each foot lands: at either end of the stride, when sin(phase) reaches ±1. Sand is used on the frontier, the wash, the hollow and the ruins' court; gravel in the waystation yard, the forecourt, the halls and the vault. Gravel stands in for stone there until a stone recording is found. The captain's steps are at full level. Anyone else's fall away with distance from him and stop at 16 m, with at most four in any fifth of a second. Bigger figures are pitched a little lower. The levels are `STEP_VOL`, `STEP_RUN` and `STEP_OTHER` in `char.js`. Still wanted: stone footsteps, and a mail or armour jingle to layer under a run.

Other sources, not yet used:

- Medieval Sound Effects: Weapon Impacts (CC0, real blade and haft clashes): https://opengameart.org/node/146863
- Kenney Impact Sounds (CC0): https://kenney.nl/assets/impact-sounds
- Kenney RPG Audio (CC0): https://kenney.nl/assets/rpg-audio
- Sonniss GDC bundle (royalty-free, no credit): https://sonniss.com/gameaudiogdc

The session sandbox can't download from these sites; the owner downloads the zips and attaches them.

### Beds under places, and where the music is left out (3 Dec 2026, director's audit item 12)

Three more looped beds, played by `SFX.amb` like the birds. `resetWorld` picks one by the place (`o.amb` overrides it; `null` for none), and a stage may ask for another afterwards. All three are from the Sonniss picks, cut by measurement and unheard: the owner's ear decides, and a wrong one is deleted from `AMB` in `audio.js`.

- `public/sfx/wind.mp3` ('wind': the frontier by day, the wash, the hollow): 46 s from 10 s of "Desert Soundscape - Wind - Loop.wav" (GDC 2019), mono, high-passed at 40 Hz, levelled to -23 LUFS.
- `public/sfx/fire.mp3` ('fire': the picket at night, the burning forecourt): 42 s from 4 s of "Campfire.wav" (GDC 2023), mono, high-passed at 60 Hz, levelled to -24 LUFS.
- `public/sfx/room.mp3` ('room': the halls and the vault): all 22 s of "AMBUndr_CaveDesign01_InMotionAudio_CaveDesign.wav" (GDC 2024), mono, levelled to -26 LUFS.

Stretches with no music now: the walk back up (the halls' air, then the court's birds; "Beneath the Sealed Glass" ends at the cut from the vault); the tracks north from the first glass driver until the Veiled get up (wind only; "Before the Ground Settles" plays from the card to the first driver); the sergeant's death until "It's just cold." ("Beneath the Sealed Glass" comes in after the line); the ending at the broken door. Rule: music arrives on or after the moment it scores, never before.

## The company round the ring (2 Jan 2027)

Made for the muster's onlookers, mono, 24 kHz, in `public/sfx/`. All from Freesound (previews), all CC0, no credit needed. Unheard by Claude: a listening model names the bed a crowd of men yelling at a fist fight and men cheering at a fight, the shouts men shouting, the knocks wood banged on a shield. (The first shouts, made the same day of men shouting "Hey" together, were too much in time: owner.)

| File | In the game | Made of |
| --- | --- | --- |
| `brawl.mp3` | `SFX.amb('brawl', vol)`: the din through a round, as loud as they are roused (12 s, looped, 100 KB) | "R15-73-Small Group of Men Shouting" (480805) twice over itself; under it "Medium Crowd Yelling At Street Fight" (834338) and "S06-14 Large group of men cheer clap and whistle" (675058) |
| `shout1` to `5` | `SFX.cheer`: a few of them at a blow, none with another | cuts of 480805 |
| `roar1` | `SFX.roar`: the longer one, when a round is lost or won | cuts of 480805 and 834338 |
| `rap1` to `3` | `SFX.rap`: swords knocked on shields, one file a knock | unfa, "Barrel Bangs" (212463), under the game's own clang |
