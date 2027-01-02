import * as T from 'three';
import { ON } from '../gfx/figure.js';
import {
  bootG,
  boundArmG,
  boundShinG,
  bracerG,
  capeletG,
  capG,
  claspsG,
  E,
  forearmG,
  greaveG,
  jackG,
  sashEndsG,
  sashG,
  shirtG,
  skirtG,
  sleeveG,
  stripeG,
  throatG,
  trouserG,
} from './cloth.js';
import { sabatonG, shoeG } from './feet.js';
import { loose, panel, trunkR } from './form.js';
import {
  armStrapG,
  beltG,
  bladeG,
  bossG,
  CAPE_AT,
  capeG,
  capePinsG,
  gashG,
  glaiveG,
  hangingG,
  javelinG,
  LINK,
  maulHaftG,
  maulHeadG,
  plateR,
  pouchG,
  quiverG,
  satchelG,
  scabbardG,
  shardG,
  shieldBackG,
  shieldFaceG,
  shieldGripG,
  shieldPadG,
  shieldRimG,
  shieldStrapsG,
  spearheadG,
  swordHiltG,
  tabardG,
  tabardSkirtG,
  tabardTopG,
} from './gear.js';
import { bareHandG, gauntletG } from './hands.js';
import { crestG, MAILED } from './headwear.js';
import { breathsG, crownG, eyesG, helmG, helmR, helmRivetsG, helmTrimG, hollowG, hornG, napeG } from './helm.js';
import {
  backplateG,
  badgeG,
  breastplateG,
  couterG,
  cuffG,
  cuisseG,
  fauldG,
  gorgetG,
  greavesG,
  legStrapsG,
  pauldronG,
  poleynG,
  rerebraceG,
  vambraceG,
} from './plate.js';
import { coilG, coilTieG, neckclothG, RANK, rankTieG, sling, slingBuckleG, tail, tallyG } from './straps.js';

// Who wears what (Dec 2026, the graphics audit): the clothes and the armour of a look (data.js, LOOKS), and what he carries, put on the
// joints of a rig (rig.js). The shapes are in cloth.js, plate.js, hands.js, straps.js, gear.js and helm.js.
const EARTH = new T.Color(0xb8966a), // (the road's dust, on whatever has walked it)
  SHADE = new T.Color(0.42, 0.3, 0.26),
  NAIL = new T.Color(0xf0d8c0),
  HIDE = 0x5a3c24, // (straps and belts)
  WOOD = 0x7a5634,
  STEEL = { shine: 0.55 };
const bare = (c) => (new T.Color(c).getHSL({}).s > 0.3 ? 0x9a9ca2 : lerped(c, new T.Color(0xffffff), 0.12));
const lerped = (c, to, k) => new T.Color(c).lerp(to, k);

// What a look is dressed out of. `K`: what the rig builds with: `mk`, `M`, `also`, its joints `J` and those between them `H`.
export function wardrobe(o, K) {
  const { mk, M, also, J, H, mSkin } = K,
    slot = (c, { shine = 0 } = {}) => M(c, { shine }),
    worn = (map, ...slots) => ({ ...also(slots[0], { map }), slots: slots.map((s) => s.slot) }),
    // (dust shows more on a dark cloth: there is less of it there)
    dusty = (c, by, map) => ({
      ...worn(map, slot(c), slot(lerped(c, EARTH, by * (0.3 + 0.7 * Math.min(1, new T.Color(c).getHSL({}).l / 0.3))))),
      over: ON.cloth,
    });
  const k = {
    ...K,
    o,
    fem: !!o.fem,
    slot,
    worn,
    dusty,
    // cloth of a colour, in a weave, with the road on it
    cloth: (c, map = 'weave') => dusty(c, 0.55, map),
    leather(c, ...more) {
      const m = dusty(c, 0.6, 'leather');
      return { ...m, over: ON.plate, slots: [...m.slots, ...more.map((s) => s.slot)] };
    },
    // steel of a colour, its edges in another, and what is under its paint where that is worn through
    steel: (c, edge = c) => ({
      ...worn('steel', slot(c, STEEL), slot(edge, STEEL), slot(bare(c), STEEL)),
      over: ON.plate,
    }),
    skin:
      mSkin &&
      worn(
        undefined,
        mSkin,
        M(new T.Color(o.skin).multiply(SHADE), { skin: true }),
        M(lerped(o.skin, NAIL, 0.28), { skin: true }),
      ),
    // (the leather of his gauntlets, and the steel on it)
    get glove() {
      return { ...worn('steel', slot(o.dark || 0x3a2c22), slot(o.armor, STEEL)), over: ON.hand };
    },
    legs: [J.hips, J.thL, J.knL, J.thR, J.knR],
    trunk: [J.hips, J.spine, J.chest],
    yoke: [J.chest, H.shL, H.shR, ...(o.mantle ? [loose(J.chest, 0.045)] : [])], // (a mantle lies on his back as he lies on his face)
  };
  // each side of him: what is made for his left is turned over for his right
  k.sides = (f) => {
    for (const s of [1, -1]) {
      const S = s > 0 ? 'L' : 'R',
        j = Object.fromEntries(['sh', 'el', 'ha', 'th', 'kn', 'an'].map((n) => [n, J[n + S]]));
      f({
        s,
        ...j,
        half: { sh: H['sh' + S], el: H['el' + S], kn: H['kn' + S] },
        arm: [J.chest, H['sh' + S], j.sh, H['el' + S], j.el],
        leg: [J.hips, j.th, H['kn' + S], j.kn],
        // (a hand that holds something is shut: his sword, and the strap of his shield; a tallyman's both, on his cord)
        shut: !!o.tally || (s < 0 ? o.weapon !== 'none' : o.shield != null),
        put(g, m, on, y = 0) {
          const p = mk(g, m, on, 0, y, 0);
          p.scale.x = s;
          return p;
        },
      });
    }
  };
  // (the shut hand is made for his right, the loose one for his left)
  k.hand = (g, m, on, s, shut) => {
    mk(g(shut), { ...m, over: ON.hand }, H[s > 0 ? 'fistL' : 'fistR'] || on).scale.x = shut ? -s : s;
    if (s < 0 && shut && H.restR) mk(g(false), { ...m, over: ON.hand }, H.restR).scale.x = s; // (and the same hand open, for when his sword is put up)
  };
  return k;
}

// Somebody in a long gown who does not fight: a clerk, an elder, the women and the child of the black tents. (He walks as one does in it:
// `gownPose`, anim.js.)
export const gowned = (o) => !!o.robe && o.weapon === 'none' && !o.half;

export function dress(k) {
  const { o } = k;
  if (o.plain) inCloth(k);
  else if (o.helm === 'wrap') inBronze(k);
  else inPlate(k);
  across(k);
  return k;
}

// ==== cloth and leather
function inCloth(k) {
  const { o, mk, J, H, fem, cloth, leather, skin, slot, worn, sides, hand } = k,
    fat = (o.legs || 1) * 0.93,
    body = cloth(o.armor),
    under = cloth(o.under),
    hide = !!(o.jack || o.jerkin);
  mk(shirtG(fem, 0.05, hide), { ...body, bones: [...k.trunk, H.shL, H.shR] }, J.hips);
  mk(throatG(fem), { ...skin, bones: [J.chest, J.neck] }, J.hips);
  const legs = (k.tunic = gowned(o)
    ? hung(k)
    : o.robe
      ? sinks(k, 0.05, { low: 0.11 })
      : sinks(k, 0.05, { prone: 0.09 }));
  mk(
    o.robe
      ? skirtG(fem, 0.74, 0.12, 11, { rows: 16, soil: 1, robe: gowned(o) })
      : skirtG(fem, 0.274, 0.048, 12, { under: hide && 'coat' }),
    { ...body, over: ON.skirt, two: true, bones: legs }, // (the inside of it is seen as he kneels, or falls)
    J.hips,
  );
  if (o.sash) {
    const m = { ...cloth(o.sash), over: ON.strap, bones: legs };
    mk(sashG(fem), m, J.hips);
    mk(sashEndsG(fem, gowned(o)), { ...m, two: true }, J.hips);
  }
  const boot = o.dark || 0x3a2c22,
    boots = leather(boot, slot(lerped(boot, EARTH, 0.32)));
  sides(({ s, el, ha, sh, th, kn, an, arm, leg, shut, put }) => {
    // his sleeves: long, in the colour of his robe; or his shirt's, rolled to the elbow, and a bare or a bound forearm
    if (gowned(o)) put(sleeveG(E + 0.25, 0.006, 0, 0.0045, 0.085, 0.021), { ...body, bones: arm }, sh);
    else if (o.robe) put(sleeveG(E + 0.232, 0.02, 0), { ...body, bones: arm }, sh);
    else {
      put(sleeveG(E + 0.03, 0.011, 1), { ...under, bones: arm }, sh);
      put(forearmG(), skin, el);
      if (o.wraps) put(boundArmG(), { ...cloth(o.wraps, 'strips'), over: ON.plate }, el);
    }
    hand(bareHandG, skin, ha, s, shut);
    // trousers, into bindings or boots
    // (thinner under a long robe, where nobody sees them: his knees came through it as he sat on the ground)
    const thin = gowned(o) ? 0.62 * fat : fat;
    put(trouserG(o.wraps ? 0.53 : 0.492, o.wraps ? 0.013 : 0.008, thin), { ...under, bones: leg }, th);
    if (o.wraps) put(boundShinG(fat), { ...cloth(o.wraps, 'strips'), over: ON.plate, bones: leg }, th);
    else put(bootG(fat, o.jack), { ...boots, bones: leg }, th);
    put(shoeG(o.wraps ? 'shoe' : 'boot', fat), { ...boots, bones: [kn, an] }, an);
  });
  if (o.mantle) mk(capeletG(), { ...cloth(o.mantle), over: ON.cloak, two: true, bones: k.yoke }, J.hips);
  if (o.jack) {
    const jack = leather(o.jack);
    mk(jackG(fem), { ...jack, bones: [...k.trunk, J.thL, J.thR] }, J.hips);
    mk(
      claspsG(fem),
      { ...worn('leather', slot(new T.Color(o.jack).multiplyScalar(0.6)), slot(o.trim, STEEL)), over: ON.joint },
      J.chest,
      0,
      -0.27,
      0,
    );
    sides(({ sh, el, th, arm, leg, put }) => {
      put(capG(), { ...jack, over: ON.joint, bones: arm }, sh);
      put(bracerG(), jack, el);
      put(greaveG(fat), { ...jack, over: ON.joint, bones: leg }, th);
    });
  }
  // (or a jerkin alone, over his tunic: a raider's. It is soft: it lies down on his legs as they do)
  else if (o.jerkin) mk(jackG(fem), { ...leather(o.jerkin), bones: [...k.trunk, legs[1], legs[3]] }, J.hips);
  if (!o.sash) {
    const on = hide ? (a, y) => trunkR(fem, a, y, 0.026) : (a, y) => trunkR(fem, a, y, 0.02);
    // (the end of it over the cloth that hangs from it, if there is one)
    const over = o.jerkin && o.skirt ? 0.014 : 0;
    belted(k, beltG('cloth' + hide + fem + over, on, 0.024, 0, over), leather(HIDE, slot(o.trim, STEEL)));
  }
}

// ==== bronze, over cloth: a raider who has put plates on what he wears
function inBronze(k) {
  const { o, mk, J, H, fem, cloth, leather, steel, skin, slot, sides, hand } = k,
    fat = (o.legs || 1) * 0.95,
    body = cloth(o.under),
    plate = steel(o.armor, o.trim),
    boot = o.dark || 0x3a2c22,
    boots = leather(boot, slot(lerped(boot, EARTH, 0.32)));
  mk(shirtG(fem, 0.05, true), { ...body, bones: [...k.trunk, H.shL, H.shR] }, J.hips);
  mk(throatG(fem), { ...skin, bones: [J.chest, J.neck] }, J.hips);
  mk(
    skirtG(fem, 0.284, 0.053, 12, { off: 0.016 }),
    { ...body, over: ON.skirt, two: true, bones: (k.tunic = sinks(k, 0.05, { prone: 0.09 })) },
    J.hips,
  );
  mk(breastplateG(fem), { ...plate, bones: k.trunk }, J.hips);
  mk(backplateG(fem), { ...plate, bones: k.trunk }, J.hips);
  sides(({ s, sh, el, ha, th, kn, an, half, arm, leg, shut, put }) => {
    put(sleeveG(E + 0.03, 0.006, 1), { ...body, bones: arm }, sh);
    put(pauldronG(o.pads || 0.9), { ...plate, over: ON.joint, bones: arm }, sh);
    put(forearmG(), skin, el);
    put(vambraceG(), plate, el);
    hand(bareHandG, skin, ha, s, shut);
    put(trouserG(0.5, 0.01, fat, true), { ...body, bones: leg }, th);
    put(poleynG(fat, 0.2), { ...plate, over: ON.joint }, half.kn);
    put(greavesG(fat, 0.757), { ...plate, bones: leg }, th); // (over a soft shoe it ends above the ankle)
    put(shoeG('bronze', fat), { ...boots, bones: [kn, an] }, an);
  });
  belted(k, beltG('bronze' + fem, plateR(fem), 0.032, 0.012), leather(HIDE, slot(o.trim, STEEL)));
}

// The joints of his legs for a cloth that hangs over them, and goes down onto them when they lie level: `by` metres as he sits, or is on his
// back, `prone` on his face; `low`: at the shins, for one that comes down so far (a shorter one slips off a knee drawn up, into his lap)
const sinks = ({ J }, by, { prone = by, low } = {}) => [
  J.hips,
  ...['L', 'R'].flatMap((s) => [
    loose(J['th' + s], by, { prone, lap: low ? 0 : 0.55 }),
    low ? loose(J['kn' + s], low, { prone: Math.max(low, prone) }) : J['kn' + s],
  ]),
];

// ...and those of a long robe: his legs', then the front of it and the back, which hang between them (bendsRobe, cloth.js)
const hung = (k) => [
  ...sinks(k, 0.05, { low: 0.11 }),
  ...[1, -1].flatMap((way) => {
    const p = panel(k.J, way);
    return [loose(p, 0.05), loose(p.low, 0.11)];
  }),
];

// A belt: the end of it hangs, and lies down on him as he does
const belted = ({ mk, J }, g, m) => mk(g, { ...m, over: ON.strap, bones: [J.hips, loose(J.hips, 0.035)] }, J.hips);

// ==== plate, over mail
function inPlate(k) {
  const { o, mk, J, H, fem, cloth, leather, steel, slot, worn, sides, hand } = k,
    fat = 0.62 + 0.38 * (o.legs || 1),
    pad = o.pads || 1,
    plate = steel(o.armor, o.trim),
    plain = steel(o.armor),
    links = slot(MAILED(o.under), { shine: 0.4 }),
    mail = { ...worn('mail', links, links), over: ON.cloth },
    quilt = { ...worn('quilt', slot(o.under), slot(lerped(o.under, EARTH, 0.22))), over: ON.cloth },
    hose = { ...worn('weave', slot(o.under), slot(lerped(o.under, EARTH, 0.22))), over: ON.cloth },
    glove = k.glove,
    hide = leather(HIDE);
  // (what shows of what is under it: at the neck, under his arms, and below the hoops)
  mk(shirtG(fem, 0, true), { ...mail, bones: [...k.trunk, H.shL, H.shR] }, J.hips);
  mk(breastplateG(fem), { ...plate, bones: k.trunk }, J.hips);
  mk(backplateG(fem), { ...plate, bones: k.trunk }, J.hips);
  mk(fauldG(fem), { ...plate, bones: [...k.legs, J.spine] }, J.hips);
  mk(
    skirtG(fem, 0.227, 0.036, 13, { rows: 8, off: 0.012, soil: 0, under: o.skirt && 'cloth' }),
    { ...mail, over: ON.skirt, two: true, bones: sinks(k, 0.045, { prone: 0.08 }) },
    J.hips,
  );
  if (!o.helm) mk(gorgetG(fem), { ...plate, over: ON.joint, two: true, bones: [J.chest, J.neck] }, J.hips); // (one looks down into it as he bends)
  if (!o.tabard) mk(badgeG(fem), { ...worn('steel', slot(o.trim, STEEL)), over: ON.joint, bones: k.trunk }, J.hips);
  sides(({ s, sh, el, ha, th, kn, an, half, arm, leg, shut, put }) => {
    // (one sees into the plates of a bent arm, and up under those of a shoulder: they have an inside)
    const plateIn = { ...plate, two: 'in' },
      jointIn = { ...plateIn, over: ON.joint };
    put(sleeveG(E + 0.1, 0.003, 0, 0.0045, 0.05), { ...quilt, bones: arm }, sh);
    if (!o.mantle) put(pauldronG(pad), { ...jointIn, over: ON.tabard + 2, bones: arm }, sh); // (under a mantle it is not seen, but where it comes through)
    if (o.lames !== false) put(rerebraceG(), { ...plain, bones: arm }, sh);
    put(couterG(1), jointIn, half.el);
    // (a corporal's stripe: a band of cloth round his sword arm, where the shield does not hide it)
    if (o.stripe && s < 0) put(stripeG(), { ...cloth(o.stripe), over: ON.joint, bones: arm }, sh);
    put(vambraceG(), plateIn, el);
    put(cuffG(), { ...plateIn, over: ON.buckle, bones: [el, ha] }, el);
    hand(gauntletG, glove, ha, s, shut);
    put(trouserG(0.5, 0.004, fat, true), { ...hose, bones: leg }, th);
    put(cuisseG(fat), { ...plate, bones: leg }, th);
    put(poleynG(fat, o.knees === false ? 0.3 : 1), jointIn, half.kn);
    put(greavesG(fat), { ...plate, bones: leg }, th);
    put(legStrapsG(fat), { ...hide, bones: leg }, th);
    put(shoeG('greaved', fat, true), { ...glove, over: ON.cloth, bones: [kn, an] }, an);
    put(sabatonG(), { ...glove, over: ON.plate, bones: [kn, an] }, an);
  });
  if (o.tabard) {
    const white = slot(0xffffff),
      up = { ...worn('tabard up', white), over: ON.tabard, bones: k.trunk },
      low = sinks(k, 0.055, { prone: 0.1 }); // (a little farther than the mail under it, which is nearer his legs)
    for (const g of [tabardG(fem), tabardG(fem, true), tabardTopG(fem)]) mk(g, up, J.hips);
    for (const back of [false, true])
      mk(tabardSkirtG(fem, back), { ...worn('tabard low', white), over: ON.tabard, two: true, bones: low }, J.hips);
  }
  belted(k, beltG('plate' + fem, plateR(fem)), leather(0x6a4428, slot(0xd9b24a, STEEL)));
  if (o.mantle) mk(capeletG(0.03), { ...cloth(o.mantle), over: ON.cloak, two: true, bones: k.yoke }, J.hips);
  // (the Usurper's wound, and what grows out of him and his guard: the left shoulder)
  if (o.wound)
    mk(gashG(fem), { ...worn('steel', slot(0x3d0a0d), slot(o.armor, STEEL)), over: ON.joint, bones: k.trunk }, J.hips);
}

// ==== what goes across him, or hangs from him
function across(k) {
  const { o, mk, J, fem, cloth, leather, slot, worn, dusty } = k,
    on = o.plain ? (o.jack || o.jerkin ? 'jack' : 'cloth') : 'plate',
    low = !!o.mantle,
    metal = { ...worn('steel', slot(o.trim, STEEL)), over: ON.buckle },
    belt = (lean, w, m) => {
      mk(sling(on, fem, { lean, w, low }), { ...m, over: ON.strap, bones: k.trunk }, J.hips);
      // (higher up over a jack: whoever has one has a neckcloth too, and the end of that hangs beside it)
      if (!low) mk(slingBuckleG(on, fem, lean, on === 'jack' ? 1.08 : 1.22, w), { ...metal, bones: k.trunk }, J.hips);
    };
  if (o.tabard) belt(0.46, 0.044, leather(0x6a4428)); // (his sword hangs from it)
  if (o.jack) belt(0.54, 0.046, leather(new T.Color(o.jack).multiplyScalar(0.6)));
  if (o.strap) {
    belt(0.52, 0.04, leather(HIDE));
    mk(
      satchelG(`${on} ${fem}`, trunkR(fem, 1.42, -0.08, 0.036)),
      { ...leather(HIDE, slot(o.trim, STEEL)), over: ON.buckle },
      J.hips,
    );
  }
  if (o.quiver) {
    belt(on === 'plate' ? -0.46 : -0.52, 0.04, leather(HIDE));
    const q = k.joint(J.chest, 0.045, 0.14, o.plain ? -0.172 : -0.21);
    q.rotation.set(0.12, 0, -0.42);
    mk(quiverG(), { ...worn('leather', slot(HIDE), slot(WOOD), slot(o.steel || 0xa8a8a2, STEEL)), over: ON.strap }, q);
  }
  if (o.rank) {
    const m = { ...cloth(o.rank), over: ON.buckle };
    mk(sling(on, fem, { lean: RANK, w: 0.092, t: 0.008, off: 0.009, cloth: true }), { ...m, bones: k.trunk }, J.hips);
    mk(rankTieG(on, fem), { ...m, bones: k.trunk }, J.hips);
  }
  if (o.rope) {
    mk(
      coilG(on, fem),
      {
        ...dusty(new T.Color(o.rope === true ? 0xb89a62 : o.rope).multiplyScalar(1.15), 0.5, 'rope'),
        over: ON.buckle,
        bones: k.trunk,
      },
      J.hips,
    );
    mk(coilTieG(on, fem), { ...leather(HIDE), over: ON.face, bones: k.trunk }, J.hips);
  }
  if (o.tally)
    mk(
      tallyG(on, fem, o.tally),
      { ...worn('rope', slot(0x4a3a2c), slot(0x1c1713), slot(0xe0d6ba)), over: ON.strap, bones: k.trunk },
      J.hips,
    );
  if (o.skirt) {
    const m = cloth(o.skirt),
      over = o.jerkin ? 'coat' : o.plain ? 'tunic' : o.helm === 'wrap' ? 'bronze' : 'plate',
      // (over a tunic it goes down onto him, as he lies, by as much as that does: any more, and that came out through it)
      bones = k.tunic
        ? [J.hips, k.tunic[1], loose(J.knL, 0.115), k.tunic[3], loose(J.knR, 0.115)]
        : sinks(k, 0.085, { low: 0.115, prone: 0.1 });
    // (none behind him under a long cape: it is not seen there, but where it comes through)
    for (const back of o.cape && o.capeLen > 4 ? [false] : [false, true])
      mk(
        hangingG(fem, back, over),
        { ...m, over: ON.tabard, slots: [...m.slots, slot(o.trim).slot], two: true, bones },
        J.hips,
      );
  }
  if (o.scarf) {
    const m = { ...cloth(o.scarf), over: ON.scarf },
      wound = mk(neckclothG(!o.helm && !o.plain), m, J.chest);
    if (o.mantle)
      wound.scale.set(1.04, 1.1, 1.08); // (over the mantle, and its ends under it)
    else {
      if (on === 'plate')
        wound.scale.set(fem ? 1.08 : 1.17, 1.04, 1.16); // (over the collar of his mail)
      else if (fem) wound.scale.set(0.9, 1, 0.94);
      // (one end down his chest, on the side the strap across it does not come up, and one thrown back over his shoulder)
      const side = o.jack || on === 'plate' ? 0.055 : -0.05;
      mk(
        tail(on, fem, side, side * 0.9, 0.115, 0.4, 0.62, false, o.jack ? 0.014 : 0.011),
        { ...m, bones: k.trunk },
        J.hips,
      );
      mk(tail(on, fem, -0.06, -0.075, 0.125, 0.33, 0.63, true, 0.012), { ...m, bones: k.trunk }, J.hips);
    }
  }
  if (o.glass) {
    // glass growing out of the left shoulder
    const g = { ...k.glass, over: ON.glass };
    [
      [0.012, 0.03, 0, 0.27, 0.04, -0.34],
      [0.05, 0.004, 0.035, 0.16, 0.4, -0.85],
      [-0.012, 0.022, -0.045, 0.19, -0.5, -0.08],
      [0.036, 0.012, -0.03, 0.12, -0.6, -0.8],
    ].forEach(([x, y, z, h, rx, rz], n) => {
      const p = mk(shardG(n % 3), g, J.shL, x, y, z);
      p.rotation.set(rx, n, rz);
      p.scale.set(h * 0.95, h, h * 0.95);
    });
  }
}

// ==== what hangs from his belt: a pouch behind his right hip, and a scabbard at his left, on a joint of its own (it swings: rig.js)
export function hang(k, scabbard) {
  const { o, mk, J, fem, leather, slot, worn } = k,
    metal = slot(o.trim, STEEL),
    dark = slot(o.dark || 0x3a2c22),
    on = o.plain ? (o.jack || o.jerkin ? 'jack' : 'cloth') : 'plate',
    r0 = o.half
      ? 0.226
      : o.plain
        ? trunkR(fem, -2.3, 0.08, on === 'jack' ? 0.026 : 0.02)
        : plateR(fem)(-2.3, 0.085) + 0.004;
  // (none under a cape: it came out through it)
  if (!o.cape)
    mk(
      pouchG(`${o.half ? 'half' : on} ${fem}`, -2.3, r0),
      { ...leather(o.dark || 0x3a2c22, metal), over: ON.buckle },
      J.hips,
    );
  if (scabbard) mk(scabbardG(), { ...worn('leather', dark, metal), over: ON.held }, scabbard);
}

// ==== what he holds: along +z of `w`, `len` from the guard of a sword to where its point begins; and his shield. `mEdge`: the colour of
// what he strikes with, which is his alone (blood tints it).
export function carry(k, { w, len, mEdge, glassy }) {
  const { o, M, also, J, H, slot, worn, leather } = k,
    mk = (g, m, ...at) => k.mk(g, { ...m, over: ON.held + (m.up || 0) }, ...at),
    edge = also(mEdge, { map: glassy ? undefined : 'steel' }),
    grip = slot(o.dark || 0x3a2c22),
    mount = slot(o.trim, STEEL),
    wood = slot(WOOD);
  if (o.weapon === 'maul') {
    mk(maulHaftG(len), worn('wood', wood, grip), w);
    mk(maulHeadG(len), { ...edge, slots: [mEdge.slot, mount.slot] }, w);
  } else if (o.weapon === 'javelin') {
    mk(javelinG(-0.525, 1.06), worn('wood', wood, slot(HIDE)), w);
    mk(spearheadG(1.06), edge, w);
  } else if (o.weapon === 'spear') {
    // (`len` over all, its middle at the hand; `snap`: its head is gone)
    mk(javelinG(-len / 2, len / 2), worn('wood', wood, slot(HIDE)), w).scale.set(1.4, 1.4, 1);
    if (!o.snap) mk(spearheadG(len / 2), edge, w).scale.set(1.35, 1.35, 1);
  } else if (o.weapon === 'glaive') {
    mk(javelinG(-len + 0.25, len - 0.29), worn('wood', grip, slot(HIDE)), w).scale.set(1.6, 1.6, 1);
    mk(glaiveG(len - 0.3), edge, w);
  } else if (o.weapon !== 'none') {
    mk(swordHiltG(), worn('leather', grip, mount), w);
    // snap: the blade snapped off that far from the guard, with no point (a glass soldier lying dead: his blade broke as he fell)
    mk(bladeG(o.snap || len, !!o.snap), edge, w, 0, 0, 0.126, glassy ? { set: 'blade' } : null);
  }
  if (o.shield == null) return;
  k.shield = M(0xffffff, { own: true }); // (its face, which can be lit by itself)
  mk(shieldFaceG(), also(k.shield, { map: 'shield ' + o.shield }), J.shield);
  mk(shieldBackG(), worn('wood', slot(0x8a6a44)), J.shield);
  mk(shieldRimG(), { ...worn('steel', o.shield === 1 ? slot(0x4c4844, STEEL) : mount), up: 6 }, J.shield);
  if (o.shield === 1) mk(bossG(), { ...worn('steel', slot(o.steel || 0xa8a8a2, STEEL)), up: 6 }, J.shield);
  mk(shieldPadG(), { ...leather(HIDE), up: 6 }, J.shield);
  const strap = { ...leather(HIDE), two: true, up: 6 };
  if (o.only) mk(shieldStrapsG(), strap, J.shield);
  else {
    mk(armStrapG(), strap, H.strap);
    mk(shieldGripG(), leather(HIDE), H.grip);
  }
}

// ==== a helm that shuts, and what may be on it. `mEye`: what looks out of it.
export function closedHelm(k, { mEye }) {
  const { o, slot, worn, neck } = k,
    mk = (g, m, ...at) => k.mk(g, { ...m, over: ON.helm + (m.up || 0) }, ...at),
    steel = slot(o.armor, STEEL),
    trim = slot(o.trim, STEEL),
    dark = slot(0x0a0a0e);
  mk(helmG(), worn('steel', steel, trim, dark, slot(bare(o.armor), STEEL)), neck);
  if (o.only) mk(hollowG(), { ...worn('leather', slot(0x2c211a)), up: -40 }, neck); // (nobody in it)
  mk(breathsG(), { ...worn(undefined, dark, dark, dark), up: 2 }, neck);
  mk(helmTrimG(), { ...worn('steel', trim), up: 4 }, neck);
  mk(helmRivetsG(), worn(undefined, trim, steel), neck);
  mk(napeG(), { ...worn('steel', steel, trim, dark, slot(bare(o.armor), STEEL)), two: true }, neck); // (one sees under it as he bows his head)
  if (!o.only && new T.Color(o.eye || 0).getHSL({}).l > 0.12) mk(eyesG(), { ...mEye, up: 6 }, neck);
  if (o.plume)
    mk(
      crestG(),
      { ...worn('hair', slot(new T.Color(o.plume).multiplyScalar(1.5))), two: true, up: 4 },
      neck,
      0,
      0.012,
      0,
    ).scale.set(1, 1.02, 1.03);
  if (o.horns) for (const s of [1, -1]) mk(hornG(), { ...worn('steel', trim), up: 4 }, neck).scale.x = s;
  if (o.crown) mk(crownG(o.crown === 'glass'), { ...worn('steel', trim), up: 6 }, neck);
  if (o.crown === 'glass')
    // glass standing on it all the way round, some of it broken short
    [0.27, 0.1, 0.2, 0.15, 0.07, 0.19, 0.24, 0.11, 0.3, 0.08, 0.16].forEach((h, i, hs) => {
      const a = (i / hs.length) * Math.PI * 2 - 0.3,
        r = helmR(a, 0.246, -0.017),
        p = mk(shardG(i % 3), k.glass, neck, Math.sin(a) * r, 0.236, Math.cos(a) * r);
      p.rotation.set(Math.cos(a) * 0.12, i * 1.3, -Math.sin(a) * 0.12);
      p.scale.set(0.1 + h * 0.16, h * 1.15, 0.1 + h * 0.16);
    });
}

// ==== a cape, on a chain of joints of its own (Char.animate swings them), which are what this returns
export function capeOf(k, joint) {
  const { o, mk, J, cloth, slot, worn, fem } = k,
    n = o.capeLen || 3,
    chain = [joint(J.chest, ...CAPE_AT)];
  while (chain.length < n) chain.push(joint(chain[chain.length - 1], 0, -LINK, 0));
  const m = cloth(o.cape);
  mk(
    capeG(n, !!o.tatter, !o.plain),
    { ...m, over: ON.cloak, slots: [...m.slots, slot(o.trim).slot], two: true, bones: [J.chest, ...chain] },
    J.chest,
  );
  mk(capePinsG(fem, o.plain), { ...worn('steel', slot(o.trim, STEEL), slot(HIDE)), over: ON.scarf }, J.chest);
  return chain;
}
