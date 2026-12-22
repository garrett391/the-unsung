import { CL, eClip } from './anim.js';

// Player attacks. Times are seconds into the clip.
//   act: window in which the blade can hit      cancel: earliest time a follow-up may start
//   move: [from, to, speed] forward drive        poise: stagger power (9 breaks anything)
//   next: which attack Strike (l) or Heavy (h) chains into
export const ATK = {
  l1: {
    clip: 'l1',
    act: [0.1, 0.2],
    cancel: 0.23,
    dmg: 14,
    range: 2.3,
    arc: 1.3,
    move: [0, 0.17, 5.5],
    knock: 3,
    poise: 1,
    stop: 0.055,
    next: { l: 'l2', h: 'f1' },
    snd: 1,
  },
  l2: {
    clip: 'l2',
    act: [0.1, 0.2],
    cancel: 0.23,
    dmg: 15,
    range: 2.3,
    arc: 1.3,
    move: [0, 0.17, 4.5],
    knock: 3,
    poise: 1,
    stop: 0.055,
    next: { l: 'l3', h: 'f2' },
    snd: 1.18,
  },
  l3: {
    clip: 'l3',
    act: [0.15, 0.27],
    cancel: 0.45,
    dmg: 24,
    range: 2.9,
    arc: 0.6,
    move: [0.08, 0.23, 11],
    knock: 9,
    poise: 2,
    stop: 0.09,
    next: {},
    snd: 1.4,
  },
  // Strike > Heavy: shield bash. Little damage, breaks any guard.
  f1: {
    clip: 'f1',
    act: [0.1, 0.2],
    cancel: 0.3,
    dmg: 8,
    range: 1.9,
    arc: 1.0,
    move: [0, 0.17, 9],
    knock: 7,
    poise: 9,
    stop: 0.08,
    next: { l: 'l1' },
    snd: 0.6,
    bash: 1,
    st: 8,
  },
  // Strike > Strike > Heavy: rising cut that launches.
  f2: {
    clip: 'f2',
    act: [0.14, 0.26],
    cancel: 0.5,
    dmg: 20,
    range: 2.4,
    arc: 1.1,
    move: [0.1, 0.22, 4],
    knock: 1.5,
    poise: 9,
    stop: 0.09,
    next: {},
    snd: 0.85,
    launch: 8.2,
    st: 10,
  },
  hs: {
    clip: 'hs',
    act: [0.06, 0.17],
    cancel: 0.48,
    dmg: 32,
    range: 2.6,
    arc: 0.8,
    move: [0, 0.12, 6],
    knock: 7,
    poise: 9,
    stop: 0.11,
    next: {},
    snd: 0.55,
    heavy: 1,
    st: 16,
  },
  // Fully charged heavy: adds a shockwave.
  hc: {
    clip: 'hs',
    act: [0.06, 0.17],
    cancel: 0.52,
    dmg: 58,
    range: 2.8,
    arc: 0.9,
    move: [0, 0.12, 7],
    knock: 11,
    poise: 9,
    stop: 0.15,
    next: {},
    snd: 0.45,
    heavy: 1,
    st: 28,
    aoe: 3.6,
  },
  sa: {
    clip: 'sa',
    act: [0.28, 0.4],
    cancel: 0.6,
    dmg: 26,
    range: 2.6,
    arc: 0.9,
    move: [0, 0.3, 10.5],
    knock: 8,
    poise: 3,
    stop: 0.1,
    next: {},
    snd: 0.7,
    st: 10,
    heavy: 1,
  },
  ra: {
    clip: 'l3',
    t0: 0.07,
    act: [0.15, 0.27],
    cancel: 0.45,
    dmg: 20,
    range: 2.9,
    arc: 0.6,
    move: [0.08, 0.23, 10],
    knock: 8,
    poise: 2,
    stop: 0.08,
    next: { l: 'l1' },
    snd: 1.4,
  },
  rp: {
    clip: 'rp',
    act: [0.2, 0.3],
    cancel: 0.72,
    dmg: 80,
    range: 3.2,
    arc: 1.2,
    move: [0.12, 0.22, 6],
    knock: 12,
    poise: 9,
    stop: 0.17,
    next: {},
    snd: 1.5,
    crit: 1,
  },
};
for (const k in ATK) {
  ATK[k].key = k;
  ATK[k].dur = CL[ATK[k].clip].dur;
}

// Enemy kinds. Each has one or more moves; a move picks its clip from style.
//   wind: telegraph time   rec: recovery   lunge: forward speed during the strike
//   minD: only used beyond this range      chain: chance to follow straight into `then`
//   follow: only ever used as the second half of a chain
// Looks for the rig (actors/rig.js), by who wears them. The captain's is his guard armour. In the
// years before the guard he is a yard hand in a quilted jerkin and a desert head-wrap (`labourer`,
// unarmed), who takes up a fallen guard's sword and iron shield (`drifter`).
const PLAIN = {
  armor: 0x8a7a5c,
  trim: 0x5e4a34,
  under: 0x6b6250,
  dark: 0x3a2c22,
  steel: 0xc9ccd2,
  rim: 0x3a2e22,
  /* a warm, faint rim: the blue one turns brown cloth purple in daylight */ helm: 'wrap',
  wrap: 0xcfc2a2,
  skin: 0xc99872,
  plain: true,
  pads: 0.5,
  legs: 1.1,
};
const SOLDIER = {
  crowd: true,
  armor: 0x9aa0aa,
  trim: 0x6c727c,
  under: 0x26305a,
  dark: 0x5a3a24,
  steel: 0xe6e9ef,
  shield: 2,
  rim: 0x23305a,
  helm: 'open',
  tabard: true,
  lames: true,
  knees: true,
  legs: 1.12,
  pads: 1.05,
  eye: 0x08080c,
};
const WAYGUARD = {
  armor: 0x9a8455,
  trim: 0x8a8a86,
  under: 0x6b6250,
  dark: 0x2c2620,
  steel: 0xc9ccd2,
  rim: 0x3a2e22,
  helm: 'open',
  kettle: 0x8d9096,
  coif: 0xb9ad90,
  jack: 0x6e4a2c,
  scarf: 0x6e3229,
  beard: 1,
  shield: 1,
  plain: true,
  pads: 0.8,
  skin: 0xb98a66,
  hair: 0x2c2420,
}; // ochre tunic under a studded leather jack, bracers and greaves, a madder neckcloth, an iron kettle hat over a padded coif
const HAND = { ...PLAIN, scarf: 0x4c4136, sash: 0x222a3e, wraps: 0xa39678 }; // the yard hand (the captain, in the years between): a dark scarf bunched at the neck, a faded navy sash, forearms and shins bound
// The sergeant (the muster, and the well picket): the line's steel, but he is picked out from it by his rank. A crimson
// crest set across his helm (the line's crests, where they have them, run front to back), a crimson sash over the tabard,
// brass where the others have steel, and a grey beard.
const SERGEANT = { ...SOLDIER, trim: 0xb08d45, rank: 0x8e1f2a, beard: 1, hair: 0x9a9690, skin: 0xb98a66 };
// Faces for the line (owner, 14 Dec 2026: the company was all one pale face, against the desert's brown). A soldier of the
// line with no skin of his own (`crowd`, on SOLDIER) takes the next of these as he is built, and keeps it through a change of
// dress (`Char._crowd`). Every shade from fair to very dark, and two in ten are women, with a braid down the back.
// None is a copy of Hale, Brann or Wren (SQUAD, below).
export const FACES = [
  { skin: 0x5e3a24, hair: 0x141010, tache: 1, locks: 1 }, // deep brown, a moustache
  { skin: 0xd9a77e, hair: 0x6a4a2a, locks: 1 }, // light, brown hair
  { skin: 0x9a6440, hair: 0x1a1412, fem: 1, braid: 1, locks: 1 }, // medium brown, a woman
  { skin: 0xc8956c, hair: 0x2a2018, beard: 1 }, // olive, a black beard
  { skin: 0x7a4a2e, hair: 0x1a1614, locks: 1 }, // brown, young and clean-shaven
  { skin: 0xe3b294, hair: 0xb08a4a, locks: 1 }, // fair, fair-haired
  { skin: 0xb07a52, hair: 0x2a1c14, beard: 0x6a6460 }, // tan, a greying beard
  { skin: 0x4a2c1c, hair: 0x100c0a, locks: 1 }, // very dark
  { skin: 0xd2a07a, hair: 0x5a2a16, fem: 1, braid: 1, locks: 1 }, // light, a woman with dark auburn hair
  { skin: 0x8e5a3a, hair: 0x2a2420, beard: 1 }, // brown, bearded
];
let faceN = 0;
export const nextFace = () => FACES[faceN++ % FACES.length];
export const face = (i) => FACES[i % FACES.length];
// Hale, Brann and Wren (owner, 14 Dec 2026: they were the line's look in three skins, and Wren read as a man). Laid over
// whatever they wear (the line's kit, off duty, the drill's), so each is known by shape before face. Their scale is `sc`.
// Hale: the big one, the eldest of the three; deep brown, a full beard going grey, heavier shoulders.
// Brann: younger, fair and ruddy, red hair and a drooping red moustache; an iron kettle hat over a coif, and a mustard scarf.
// Wren: the climber; a woman, slight, in the line's plate without the arm lames or knee wings and with smaller pauldrons;
// the line's open helm (owner, 14 Dec 2026: every soldier keeps his helm), her black hair showing under it and in a long braid
// down her back, the rope coiled over her shoulder, and no shield.
export const SQUAD = {
  hale: { skin: 0x5a3622, hair: 0x161210, beard: 0x5e5854, locks: 1, pads: 1.22, legs: 1.2, sc: 1.06 },
  brann: { skin: 0xe6b496, hair: 0x9a4a22, tache: 1, kettle: 0x8d9096, coif: 0x8a7a5e, scarf: 0x8a6a26, sc: 0.95 },
  wren: {
    skin: 0x7e5036,
    hair: 0x141010,
    fem: 1,
    braid: 1,
    locks: 1,
    rope: 0x7a5e3a,
    shield: undefined,
    lames: false,
    knees: false,
    pads: 0.68,
    legs: 1.02,
    sc: 0.94,
  },
};
export const LOOKS = {
  captain: {
    armor: 0xb3242a,
    trim: 0xdcae45,
    under: 0x40434f,
    dark: 0x25262e,
    steel: 0xe6e9ef,
    plume: 0xf1e7cf,
    cape: 0x27355e,
    shield: 0,
    rim: 0x2c3f86,
    legs: 1.22,
    pads: 0.88,
  },
  labourer: { ...HAND, weapon: 'none' },
  drifter: { ...HAND, shield: 1 },
  // Polished steel over a navy gambeson, white tabard with the company badge, open-faced helm: the guard's line soldiers (Corin adds a crimson crest).
  soldier: SOLDIER,
  officer: {
    ...SOLDIER,
    trim: 0xc9a24a,
    plume: 0xe9e2d0,
    cape: 0x7a2026,
    shield: undefined,
    hair: 0x0e0c0b,
    skin: 0x6b4229,
    tache: 1,
  }, // the lieutenant: his own face, the same in the yard and at the muster (owner, 16 Dec 2026: a Black man, medium-dark brown, a shade lighter than Hale; black hair and moustache)
  // The captain before he is one (owner, Nov 2026): a soldier of the Third Company's line, in the same steel and tabard as the rest. His helm is the closed one: nobody has seen his face yet.
  // (So that the player can find him among them, he has kept the yard hand's dark scarf, and wears a short brown mantle over his shoulders.)
  ranker: { ...SOLDIER, helm: undefined, eye: 0x08080c, legs: 1.18, pads: 0.95, scarf: 0x3c3028, mantle: 0x4a3a2e },
  sergeant: SERGEANT,
  corporal: {
    ...SOLDIER,
    helm: undefined,
    eye: 0x08080c,
    legs: 1.18,
    pads: 0.95,
    scarf: 0x3c3028,
    mantle: 0x4a3a2e,
    stripe: 0x8e1f2a,
  }, // the ranker, with the dead corporal's stripe on his arm (the excursions)
  wayguard: WAYGUARD,
  wayguardBare: { ...WAYGUARD, weapon: 'none', shield: undefined },
  boy: {
    ...WAYGUARD,
    weapon: 'none',
    shield: undefined,
    armor: 0x2a3560,
    under: 0x26305a,
    scarf: 0xb0283c,
    beard: undefined,
    hair: 0x6a4a2a,
    skin: 0xc99872,
  }, // Corin as he is first met (drawn at 0.8): the company's navy under a leather jack, an iron hat, a crimson neckcloth
  // the waystation's own gate guard, in boiled leather and an iron hat; and after his sword is taken
  drover: {
    ...PLAIN,
    armor: 0x8f5f40,
    under: 0xb7a888,
    helm: 'none',
    cloth: 0xd9cfb6,
    beard: 1,
    hair: 0x2e2620,
    skin: 0xc4926c,
    sash: 0x2c3f60,
    wraps: 0xb3a686,
    strap: 1,
    weapon: 'none',
    pads: 0.45,
  }, // a caravan man: head-cloth and cord, beard, indigo sash, satchel
  // The halls above the vault: one of the realm's knights, in his colours with her face bare; and the Usurper's guard, pale plate with glass grown into it.
  knight: {
    armor: 0xb3242a,
    trim: 0xdcae45,
    under: 0x40434f,
    dark: 0x25262e,
    steel: 0xe6e9ef,
    plume: 0xf1e7cf,
    rim: 0x2c3f86,
    legs: 1.1,
    pads: 0.9,
    weapon: 'none',
  }, // helmed, like him (owner: the bare faces are too plain to carry a scene yet)
  line: { armor: 0x8f96a2, trim: 0x4a5a8a, under: 0x2a3050, dark: 0x25262e, steel: 0xdfe3ea, rim: 0x23305a, shield: 2 }, // the realm's line soldiers, in plain steel
  glass: {
    armor: 0xb4ad9c,
    trim: 0x7a6636,
    under: 0x25272c,
    dark: 0x101114,
    steel: 0xbfeee6,
    eye: 0x3fd0bc,
    rim: 0x3c8f84,
    glass: 1,
    pads: 0.92,
  },
  // The Veiled (Act I, the excursions): desert fighters who are not the desert people. Pale where raiders are dark: a long veil
  // over the face from under the eyes, a long robe and a short mantle, and the eyes painted round with a dark band. (The faint
  // violet in the eyes is a hint for later, nothing more.)
  veiled: {
    ...PLAIN,
    armor: 0xcbc1ac,
    trim: 0x6a6050,
    under: 0xbdb39c,
    dark: 0x3a3230,
    steel: 0xb8bcc4,
    rim: 0x40382c,
    wrap: 0xd9d1bf,
    veil: 0xe4ddcd,
    paint: 0x1a1628,
    eye: 0xc9b6ff,
    skin: 0x8a5a3c,
    hair: 0x1a1614,
    robe: 1,
    mantle: 0xc4baa4,
    sash: 0x2c2640,
    blade: 1.12,
    pads: 0.5,
    edge: 'glass',
  }, // (owner, 21 Nov 2026) their blades are glass: the first hint of whose they are
  // Corin a season after the beacon (the excursions): the same jack, hat and neckcloth, and now a short sword and a buckler
  lad: {
    ...WAYGUARD,
    armor: 0x2a3560,
    under: 0x26305a,
    scarf: 0xb0283c,
    beard: undefined,
    hair: 0x6a4a2a,
    skin: 0xc99872,
    shield: 1,
    blade: 0.8,
  },
  // The black tents (Act I, chapter `tents`): the clan's own, who don't fight, in black goat hair like their tents. The old man of
  // the clan (a black head-cloth, a grey beard, a brown mantle), a woman of the clan (a black robe and head-cloth, a madder sash; the
  // stage gives two more their own faces), and a child, drawn small. None of them is seen again.
  elder: {
    ...PLAIN,
    armor: 0x2e2824,
    trim: 0x6a5a40,
    under: 0x3a322a,
    helm: 'none',
    cloth: 0x2b2624,
    robe: 1,
    mantle: 0x5a4636,
    sash: 0x6a2c22,
    beard: 0x9a9690,
    hair: 0x8a8680,
    skin: 0x7a4a2e,
    weapon: 'none',
    pads: 0.4,
  },
  clanwoman: {
    ...PLAIN,
    armor: 0x2a2220,
    trim: 0x6a2c22,
    under: 0x3a2e28,
    helm: 'none',
    cloth: 0x1e1a18,
    robe: 1,
    fem: 1,
    sash: 0x6a2c22,
    hair: 0x141010,
    skin: 0x8a5a3c,
    weapon: 'none',
    pads: 0.4,
  },
  clanchild: {
    ...PLAIN,
    armor: 0x5a4636,
    trim: 0x6a2c22,
    under: 0x6a5a44,
    helm: 'none',
    robe: 1,
    hair: 0x1a1412,
    skin: 0x9a6440,
    weapon: 'none',
    pads: 0.4,
  },
  carter: {
    ...PLAIN,
    armor: 0x6f7446,
    under: 0xa89878,
    helm: 'none',
    hat: 0x6a5a3a,
    hair: 0x5a4028,
    skin: 0xb9855f,
    sash: 0x7a4a2a,
    weapon: 'none',
    pads: 0.45,
  }, // the restored forecourt's carter: not the drover (he recurs)
  keeper: {
    ...PLAIN,
    armor: 0x4f6a78,
    under: 0xa8a08a,
    helm: 'none',
    hair: 0x1e1a16,
    skin: 0xb07a52,
    sash: 0x3a2a20,
    scarf: 0xc9b98a,
    weapon: 'none',
    pads: 0.45,
  }, // the waystation's stable keeper, taken hostage in the raid: bare-headed, young, no beard, slate blue (owner, 5 Dec 2026: he read as the drover, who has the head-cloth and beard)
  scribe: {
    ...PLAIN,
    armor: 0x6a3a34,
    trim: 0x8a7a5c,
    under: 0x4a2a26,
    helm: 'none',
    hair: 0x2e2620,
    skin: 0xc99872,
    weapon: 'none',
    pads: 0.4,
    robe: 1,
    strap: 1,
  }, // the forecourt's clerk: not the muster's
  clerk: {
    ...PLAIN,
    armor: 0x3a4466,
    trim: 0x8a7a5c,
    under: 0x2a3050,
    helm: 'none',
    hair: 0x9a9690,
    skin: 0xd9a77e,
    weapon: 'none',
    pads: 0.4,
    robe: 1,
    mantle: 0x7a6a50,
    hat: 0x5a2630,
    beard: 1,
    strap: 1,
  }, // the guard's clerk: a long robe and sleeves, a short shoulder cape, a felt cap, a grey beard, his papers in a satchel
};

// Raiders are desert people, not knights: leather over loose cloth, bare forearms, a dark head-wrap
// with only the eyes showing, and rust-red cloth hanging from the belt. PLATED keeps the wrap and
// puts bronze over it (shield-bearers); the big ones keep their horned helms.
// tones: each raider takes the next of these skins as he is built (Char._crowd): the desert's people are not one shade either.
const RAIDER = {
  tones: [0x8a5a3c, 0xb07a52, 0x6e4630, 0x9a6440, 0x5a3826, 0xc08a62],
  armor: 0x5a4636,
  trim: 0x9a6a36,
  under: 0x9a8662,
  dark: 0x2a2420,
  steel: 0xa8a8a2,
  eye: 0xff9a3c,
  rim: 0x40281a,
  plain: true,
  helm: 'wrap',
  wrap: 0x2b2624,
  skin: 0x8a5a3c,
  hair: 0x1a1614,
  skirt: 0x6a2c22,
};
const PLATED = { ...RAIDER, plain: false },
  HELMED = { ...PLATED, helm: undefined, skirt: undefined };
export const TYPES = {
  // Owner, Nov 2026 (the waystation was a little easy): the cut now sometimes runs on into an overhead (`follow`: only
  // ever after the cut), so a raised shield after the first blow is not the end of it. Slower than the cut, and it can be read.
  raider: {
    name: 'RAIDER',
    hp: 58,
    speed: 3.6,
    poise: 1,
    scale: 1,
    look: RAIDER,
    moves: [
      { style: 'slash', wind: 0.58, rec: 0.7, dmg: 16, range: 2.35, lunge: 6.5, chain: 0.3, then: 1 },
      { style: 'over', wind: 0.62, rec: 0.9, dmg: 17, range: 2.5, lunge: 6, follow: true },
    ],
  },
  bulwark: {
    name: 'BRONZE SHIELD',
    hp: 84,
    speed: 2.8,
    poise: 2,
    scale: 1.06,
    shield: true,
    look: { ...PLATED, armor: 0x7a5a2c, trim: 0xc08a3a, shield: 1 },
    moves: [{ style: 'thrust', wind: 0.7, rec: 0.85, dmg: 15, range: 2.75, lunge: 8.5 }],
  },
  brute: {
    name: 'BREAKER',
    hp: 200,
    speed: 2.3,
    poise: 6,
    scale: 1.4,
    heavy: true,
    look: {
      ...HELMED,
      armor: 0x3e3230,
      trim: 0x8b3a34,
      steel: 0x77706a,
      eye: 0xff5a30,
      weapon: 'maul',
      blade: 1.0,
      horns: 1,
    },
    moves: [{ style: 'over', wind: 1.0, rec: 1.2, dmg: 30, range: 3.1, lunge: 5, slam: 1.6 }],
  },
  // The Usurper's guard, in the halls above the vault (prologue). The first of them is who the shield is taught on.
  // The game's first foes, in the forecourt, where lock on and strike are taught: the least of them. Slow to swing, and it does not cost much.
  glasssentry: {
    name: 'GLASS SENTRY',
    hp: 64,
    speed: 2.6,
    poise: 1,
    scale: 0.98,
    trail: 0x8fd8cc,
    look: { ...LOOKS.glass, pads: 0.8 },
    moves: [{ style: 'slash', wind: 0.9, rec: 1.0, dmg: 8, range: 2.3, lunge: 5 }],
  },
  glassguard: {
    name: 'GLASS GUARD',
    hp: 60,
    speed: 3.3,
    poise: 1,
    scale: 1.02,
    trail: 0x8fd8cc,
    look: LOOKS.glass,
    moves: [{ style: 'slash', wind: 0.62, rec: 0.75, dmg: 14, range: 2.4, lunge: 6.5 }],
  },
  glassshield: {
    name: 'GLASS SHIELD',
    hp: 84,
    speed: 2.7,
    poise: 2,
    scale: 1.06,
    shield: true,
    trail: 0x8fd8cc,
    look: { ...LOOKS.glass, shield: 1 },
    moves: [{ style: 'thrust', wind: 0.72, rec: 0.85, dmg: 14, range: 2.75, lunge: 8 }],
  },
  glasswarden: {
    name: 'WARDEN OF THE STAIR',
    hp: 210,
    speed: 2.9,
    poise: 5,
    scale: 1.25,
    heavy: true,
    trail: 0x8fd8cc,
    look: { ...LOOKS.glass, crown: 1, cape: 0x14282a, skirt: 0x14282a, blade: 1.15, lames: 1, knees: 1 },
    moves: [
      { style: 'slash', wind: 0.65, rec: 0.85, dmg: 16, range: 2.9, lunge: 7, chain: 0.35, then: 1 },
      { style: 'over', wind: 0.9, rec: 1.15, dmg: 24, range: 3.1, lunge: 6, slam: 1.5 },
    ],
  },
  // Quick and lightly armed: a cut that usually runs straight on into a thrust (`follow`: never used to open).
  runner: {
    name: 'DUNE RUNNER',
    hp: 48,
    speed: 4.9,
    poise: 1,
    scale: 0.94,
    look: {
      ...RAIDER,
      armor: 0x6f5c44,
      trim: 0x2f6a70,
      under: 0xb09a78,
      wrap: 0x2c5a60,
      skirt: undefined,
      blade: 0.78,
    },
    moves: [
      { style: 'slash', wind: 0.44, rec: 0.55, dmg: 9, range: 2.25, lunge: 8.5, chain: 0.6, then: 1 },
      { style: 'thrust', wind: 0.3, rec: 0.8, dmg: 11, range: 2.5, lunge: 9.5, follow: true },
    ],
  },
  // Throws javelins (actors/missile.js) from range and gives ground when closed on (`ranged`: the distance he keeps, and
  // a javelin's damage; see Enemy, 'skirmish'). Caught or cornered he stands and fights with the one in his hand.
  // The throw is `follow`, so he never picks it as a blow: the skirmish starts it.
  skirmisher: {
    name: 'JAVELIN THROWER',
    hp: 44,
    speed: 3.9,
    poise: 1,
    scale: 0.96,
    ranged: { min: 6.5, max: 14, dmg: 12 },
    tele: 0xffc070,
    look: {
      ...RAIDER,
      armor: 0x7a6248,
      trim: 0x8a3226,
      under: 0xb8a37c,
      wrap: 0x6a2a20,
      skirt: undefined,
      weapon: 'javelin',
      blade: 1.05,
      quiver: 1,
    },
    moves: [
      { style: 'thrust', wind: 0.5, rec: 0.8, dmg: 10, range: 2.6, lunge: 7 },
      { style: 'over', wind: 0.85, rec: 0.75, dmg: 12, range: 0, lunge: 0, throw: true, follow: true },
    ],
  },
  // The tallyman (owner, 19 Dec 2026: "a new unit type with a cool name for that sort of roping"; the director's name: a clan's
  // tallyman counts what is owed "to the ones who ask", and collects it). He alone carries rope (actors/snare.js: black cord, a
  // hank at his hip, a string of pale knots across his chest). He keeps his distance as a thrower does (`ranged`), whirls the
  // weighted end over his head (a long wind-up: the tell) and lets it go at the corporal or one of the squad (`snare`): whoever it
  // takes is held, arms pinned, and drawn in to him until it is broken. He has no blade: close in he shoves and gives ground.
  // Indigo from head to knee, so he is picked out among the brown of the rest.
  tallyman: {
    name: 'TALLYMAN',
    hp: 52,
    speed: 3.8,
    poise: 1,
    scale: 1.0,
    ranged: { min: 5, max: 8.5, dmg: 0 },
    snare: true,
    tele: 0xd9cfb4,
    look: {
      ...RAIDER,
      armor: 0x262c4a,
      trim: 0x6a5a40,
      under: 0x343a56,
      wrap: 0x161a30,
      skirt: 0x1c2240,
      weapon: 'none',
    },
    moves: [
      { style: 'bash', wind: 0.55, rec: 0.9, dmg: 6, range: 1.9, lunge: 5 },
      { style: 'over', wind: 1.0, rec: 1.1, dmg: 0, range: 0, lunge: 0, throw: true, snare: true, follow: true },
    ],
  },
  // The Veiled (data above, LOOKS.veiled). `silent`: no breath as they wind up, no cry as they fall; `fearless`: flee() does
  // nothing, so where raiders break and run, these fight until they drop; `lives`: how many lives are in his blade, so how many
  // times he gets up (a stage gives each his own with G.spawn's `lives`; this is the default), shown by the glass on his sword arm
  // (rig option `crust`, one tier a life, up to four); `again`: how many seconds he lies still before he does (Enemy.fell). Each
  // time he gets up he has less health; on the last death his blade breaks (owner, 15 Dec 2026). Owner, 19 Nov 2026: they were too easy
  // for what the chapter makes of them. Now quicker on their feet, closer in, less wait between attacks (`press`), a quicker
  // cut that runs on into the thrust more often.
  veiled: {
    name: 'VEILED',
    hp: 74,
    speed: 4.6,
    poise: 2,
    scale: 1.04,
    silent: true,
    fearless: true,
    lives: 1,
    again: 2.6,
    close: 0.3,
    press: 0.5,
    tele: 0xd8ccff,
    look: LOOKS.veiled,
    moves: [
      { style: 'slash', wind: 0.5, rec: 0.6, dmg: 14, range: 2.45, lunge: 7.5, chain: 0.6, then: 1 },
      { style: 'thrust', wind: 0.32, rec: 0.75, dmg: 12, range: 2.75, lunge: 10, follow: true },
    ],
  },
  // The one who stands alone in the caravan's narrows and is fought alone (owner, 16 Dec 2026: the duel needed to be much harder).
  // The drover knew him as a dying old man; he fights like a boy of twenty. Quicker and closer than the rest, little wait between
  // attacks, a cut that runs on into a thrust and the thrust into an overhead, a long lunge for anyone who stands off (`minD`), and
  // more of him. Light blows don't stagger him (poise 4), and while the stage keeps his ward up (Enemy.ward) his blade turns a light
  // strike aside whenever he is on his feet and not swinging, and he answers it.
  // (Owner, 20 Dec 2026: "even slightly harder": 290 health, was 260; press 0.38, was 0.42, so a little less time between his attacks.)
  lone: {
    name: 'VEILED',
    hp: 290,
    speed: 4.9,
    poise: 4,
    scale: 1.04,
    silent: true,
    fearless: true,
    lives: 1,
    again: 2.6,
    close: 0.45,
    press: 0.38,
    tele: 0xd8ccff,
    look: { ...LOOKS.veiled, half: true, hair: 0x5d5a5c, beard: 0x5d5a5c },
    moves: [
      { style: 'slash', wind: 0.44, rec: 0.55, dmg: 16, range: 2.5, lunge: 8, chain: 0.7, then: 1 },
      { style: 'thrust', wind: 0.3, rec: 0.7, dmg: 14, range: 2.8, lunge: 10.5, follow: true, chain: 0.4, then: 2 },
      { style: 'over', wind: 0.62, rec: 1.0, dmg: 21, range: 2.9, lunge: 7, follow: true },
      { style: 'thrust', wind: 0.4, rec: 0.85, dmg: 15, range: 2.9, lunge: 15, minD: 3.8 },
    ],
  },
  // The last of the Veiled in the narrows (owner, 21 Nov 2026: the fight needed an end): taller, harder, and the same glass in his hand.
  paleblade: {
    name: 'THE PALE BLADE',
    hp: 170,
    speed: 4.4,
    poise: 4,
    scale: 1.2,
    heavy: true,
    silent: true,
    fearless: true,
    lives: 1,
    again: 3.2,
    close: 0.3,
    press: 0.45,
    tele: 0xd8ccff,
    trail: 0x8fd8cc,
    look: { ...LOOKS.veiled, blade: 1.2 },
    moves: [
      { style: 'slash', wind: 0.48, rec: 0.6, dmg: 16, range: 2.8, lunge: 8, chain: 0.7, then: 1 },
      { style: 'thrust', wind: 0.3, rec: 0.7, dmg: 14, range: 3.1, lunge: 10.5, follow: true, chain: 0.35, then: 2 },
      { style: 'over', wind: 0.7, rec: 1.0, dmg: 20, range: 3.0, lunge: 6, follow: true },
    ],
  },
  // Leads the raid on the waystation: a raider's cut that can run on into an overhead with a shockwave.
  chief: {
    name: 'RAID LEADER',
    hp: 220,
    speed: 3.1,
    poise: 4,
    scale: 1.16,
    heavy: true,
    look: {
      ...HELMED,
      armor: 0x4a302a,
      trim: 0xb9853a,
      eye: 0xffb24a,
      horns: 1,
      cape: 0x5a2420,
      skirt: 0x5a2420,
      blade: 1.05,
      lames: 1,
    },
    moves: [
      { style: 'slash', wind: 0.6, rec: 0.8, dmg: 15, range: 2.75, lunge: 7, chain: 0.4, then: 1 },
      { style: 'over', wind: 0.8, rec: 1.1, dmg: 22, range: 3.0, lunge: 6, slam: 1.4 },
    ],
  },
  // The muster's trial bout (G.blunt: nothing bleeds and nobody dies). A line soldier who knows his shield.
  // The bout has two rounds (owner, Nov 2026: it was a few blows and over). First one of the line: no shield work, plain cuts.
  trooper: {
    name: 'SOLDIER OF THE LINE',
    hp: 96,
    speed: 3.3,
    poise: 2,
    scale: 1.0,
    tele: 0xfff0c0,
    look: SOLDIER,
    moves: [
      { style: 'slash', wind: 0.6, rec: 0.75, dmg: 11, range: 2.4, lunge: 6.5, chain: 0.3, then: 1 },
      { style: 'thrust', wind: 0.5, rec: 0.85, dmg: 11, range: 2.7, lunge: 8, follow: true },
    ],
  },
  // Soldiers of the line standing in for foes while Corin is taught (owner, 28 Nov 2026: the player learns a move by showing it
  // to him). A stage drives them (Enemy.puppet) with blunted steel (G.blunt): their blows and practice javelins (the heads off)
  // do nothing, and they can't be beaten (spare). `drill` throws, `drillman` stands to be cut at, `drillshield` keeps his shield up.
  drill: {
    name: 'SOLDIER OF THE LINE',
    hp: 900,
    speed: 3.9,
    poise: 1,
    scale: 1,
    ranged: { min: 6.5, max: 14, dmg: 0 },
    tele: 0xfff0c0,
    look: { ...SOLDIER, shield: undefined, weapon: 'javelin', blade: 1.05, quiver: 1 },
    moves: [
      { style: 'slash', wind: 0.6, rec: 0.8, dmg: 0, range: 2.4, lunge: 6 },
      { style: 'over', wind: 0.85, rec: 0.75, dmg: 0, range: 0, lunge: 0, throw: true, follow: true },
    ],
  },
  drillman: {
    name: 'SOLDIER OF THE LINE',
    hp: 900,
    speed: 3.3,
    poise: 1,
    scale: 1,
    tele: 0xfff0c0,
    look: { ...SOLDIER, shield: undefined },
    moves: [{ style: 'slash', wind: 0.7, rec: 0.8, dmg: 0, range: 2.4, lunge: 6 }],
  },
  drillshield: {
    name: 'SOLDIER OF THE LINE',
    hp: 900,
    speed: 3.0,
    poise: 2,
    scale: 1,
    shield: true,
    guard: 4,
    tele: 0xfff0c0,
    look: SOLDIER,
    moves: [{ style: 'thrust', wind: 0.7, rec: 0.85, dmg: 0, range: 2.6, lunge: 6 }],
  },
  // Then the sergeant, who is harder: more of him, a cut that can run on into a thrust, and a shield rush
  // (`rush`: a raised shield does not stop it, so it has to be rolled or parried; `follow` keeps it out of his
  // own choice of moves: the muster's script calls for it).
  // Owner, Nov 2026: still too easy. Now aggressive: he stands closer (`close`), leaves less time between attacks
  // (`press`), answers a blow on his shield with one of his own more often than not (`counter`), runs his cut into
  // the thrust more often and the thrust sometimes on into the rush. The stage turns `phase2` on below half health.
  // Owner, 16 Nov 2026: mashing the strike button broke his guard before he ever got his rush off. His guard now takes
  // five light blows and mends when left alone (`guard`), blows on his shield while he winds up don't count (`steady`),
  // and the third in a row is answered with the rush (`shove`). A heavy blow or a parry still opens him at once.
  sergeant: {
    name: 'THE SERGEANT',
    hp: 230,
    speed: 3.3,
    poise: 3,
    scale: 1.05,
    shield: true,
    tele: 0xfff0c0,
    close: 0.4,
    press: 0.6,
    counter: 0.6,
    guard: 5,
    steady: true,
    shove: 2,
    look: SERGEANT,
    moves: [
      { style: 'slash', wind: 0.52, rec: 0.7, dmg: 14, range: 2.4, lunge: 6.5, chain: 0.55, then: 1 },
      { style: 'thrust', wind: 0.58, rec: 0.85, dmg: 14, range: 2.8, lunge: 8, chain: 0.3, then: 2 },
      { style: 'bash', wind: 0.9, rec: 1.25, dmg: 16, range: 2.5, lunge: 13, rush: true, follow: true },
    ],
  },
  // The prologue's fight at the Glass Door. The game opens on the last moments of it: he is
  // already beaten (`hurt`: hunched, panting, bleeding; see Enemy) and slow, so the first round can
  // teach the basics (the `door` stage: lock on, strike, shield). He is still dangerous: an
  // overhead cut and a quicker sweep, both telegraphed, and blows that cost a careless player.
  // (Owner, Nov 2026: a little harder than the first pass, which had one weak swing.)
  // A pale, crowned figure in bone-coloured plate, with glass (his sign) for crown and blade.
  usurper: {
    name: 'THE USURPER',
    hp: 320,
    speed: 2.1,
    poise: 3,
    scale: 1.2,
    boss: true,
    heavy: true,
    hurt: true,
    trail: 0x8fd8cc,
    look: {
      armor: 0xb4ad9c,
      trim: 0x7a6636,
      under: 0x25272c,
      dark: 0x101114,
      steel: 0xbfeee6,
      eye: 0x3fd0bc,
      rim: 0x3c8f84,
      blade: 1.2,
      crown: 'glass',
      glass: 1,
      wound: 1,
      cape: 0x14282a,
      capeLen: 5,
      tatter: 1,
      skirt: 0x14282a,
      pads: 0.82,
      lames: 1,
      knees: 1,
    },
    moves: [
      { style: 'over', wind: 0.95, rec: 1.3, dmg: 16, range: 2.95, lunge: 5 },
      { style: 'slash', wind: 0.76, rec: 1.1, dmg: 12, range: 2.7, lunge: 6 },
    ],
  }, // a little harder again (owner, Nov 2026): he is no longer who the basics are taught on
  vessa: {
    name: "VESSA, THE WITCHES' HAND",
    hp: 820,
    speed: 4.2,
    poise: 14,
    scale: 1.22,
    boss: true,
    heavy: true,
    look: {
      armor: 0x2c2440,
      trim: 0xb48cff,
      under: 0x4a4266,
      dark: 0x16121e,
      steel: 0xd8ccff,
      eye: 0xc79bff,
      rim: 0x5a2c9a,
      weapon: 'glaive',
      blade: 1.25,
      crown: 1,
      cape: 0x3a1c5c,
    },
    moves: [
      { style: 'slash', wind: 0.5, rec: 0.55, dmg: 16, range: 3.4, lunge: 9, chain: 0.65, then: 1 },
      { style: 'thrust', wind: 0.42, rec: 0.75, dmg: 20, range: 3.9, lunge: 13 },
      { style: 'over', wind: 0.85, rec: 1.05, dmg: 28, range: 3.6, lunge: 15, slam: 2.6, leap: true, minD: 4.6 },
    ],
  },
};
for (const k in TYPES) for (const m of TYPES[k].moves) m.clip = eClip(m.style, m.wind, m.rec);
