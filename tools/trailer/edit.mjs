// The trailer cut together from the takes (capture.mjs) and the cards (cards.mjs): trailer/the-unsung-trailer-<cut>.mp4.
//   node tools/trailer/edit.mjs blade      (or `hollow`, `tail`, `sealed`; DRAFT=1: a quick one at 960 x 540, to look at)
// There is a cut for each piece of music tried, each with its cuts on that music's own strokes. Each shot keeps the game's
// own sound under it, and the game's letterbox is laid on every shot so that they match.
// (Owner, 1 Jan 2027: "Beneath the Sealed Glass" was the first; then "A Blade For The Weary", which he wanted from its first
// note, over a black screen with the first words, and without the hall; and "Before the Ground Settles" as another.)
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '../..'),
  T = join(root, 'trailer');
const BARS = 112,
  SFX = 0.8,
  DRAFT = !!process.env.DRAFT;
// A cut: [what, from (s into the take), how long, { in, out: fades from and to black; hold: black before it comes }].
// `from`: where in the music the trailer begins; `rise` and `end`: how long the music takes to come and to go.
const VERSIONS = {
  // From its first note. Low strokes at 7.3 s, at 14.5 s and every 3.6 s after, a beat every 0.9 s.
  blade: {
    music: 'blade',
    from: 0,
    rise: 0.05,
    end: 2.4,
    fire: { lead: 1, vol: 1.8, out: 11 },
    cut: [
      ['black', 0, 1],
      ['card:saved', 0, 3.7, { hold: 0.7, in: 1.1, out: 0.3 }],
      ['door.rise', 0.3, 3.6],
      ['forecourt.fight', 5.3, 1.8],
      ['halls.rotunda', 1.0, 1.8],
      ['door.lit', 2.2, 0.9, { out: 0.2 }],
      ['card:songs', 0, 2.7, { in: 0.35, out: 0.3 }],
      ['muster.ring', 2.45, 1.8, { in: 0.25 }],
      ['waystation.raid', 2.6, 2.7],
      ['caravan2.rock', 0.6, 2.75],
      ['caravan2.veiled', 0.3, 1.8],
      ['caravan1.line', 0.4, 0.9],
      ['caravan1.rope', 0.2, 0.9],
      ['beacon.charge', 0.5, 1.8],
      ['door.boss', 0.7, 1.8],
      ['beacon.battle', 2.6, 1.8, { out: 0.25 }],
      ['card:again', 0, 2.7, { in: 0.35, out: 0.3 }],
      ['caravan2.duel', 1.9, 0.9, { in: 0.2 }],
      ['muster.ring', 4.3, 1.8],
      ['caravan1.melee', 1.7, 1.8],
      ['beacon.battle', 7.85, 1.8, { out: 0.12 }],
      ['card:title', 0, 5.5, { in: 0.35, out: 1.1 }],
    ],
  },
  // From its first note: fifteen quiet seconds, then strokes at 15.3, 19.1, 21.95, 26.75, 29.6, 30.55, 34.35 and 37.2 s (a beat is 0.95 s).
  hollow: {
    music: 'hollow',
    gain: 0.88,
    from: 0,
    rise: 0.05,
    end: 2.6,
    cut: [
      ['card:saved', 0, 3.9, { hold: 0.7, in: 1.1, out: 0.3 }],
      ['door.rise', 0.3, 3.8],
      ['forecourt.fight', 5.3, 3.8],
      ['door.lit', 2.2, 1.9, { out: 0.25 }],
      ['card:nobody', 0, 1.9, { in: 0.35, out: 0.3 }],
      ['waystation.yard', 0.8, 2.0, { in: 0.3 }],
      ['waystation.gate', 0.05, 1.9],
      ['waystation.stab', 0.13, 0.8],
      ['waystation.raid', 0.3, 1.0],
      ['caravan2.rock', 0.6, 3.8],
      ['caravan2.veiled', 0.3, 1.95],
      ['caravan1.rope', 0.2, 0.95],
      ['beacon.charge', 0.5, 1.9],
      ['door.boss', 1.2, 0.95],
      ['caravan1.melee', 1.7, 1.9],
      ['forecourt.fight', 9.5, 0.95],
      ['caravan2.duel', 1.9, 0.95],
      ['waystation.raid', 3.9, 0.95],
      ['beacon.battle', 7.75, 1.9, { out: 0.12 }],
      ['card:title', 0, 5.5, { in: 0.35, out: 1.1 }],
    ],
  },
  // "A Blade For The Weary" from 128.6 s in, so that it ends as the trailer does (the owner missed its opening).
  tail: {
    music: 'blade',
    from: 128.6,
    rise: 1.5,
    end: 1.2,
    cut: [
      ['halls.enter', 0.6, 3.2, { in: 1.0 }],
      ['card:saved', 0, 1.8, { in: 0.35, out: 0.3 }],
      ['door.rise', 0.3, 3.65],
      ['forecourt.fight', 5.3, 3.6],
      ['door.lit', 2.2, 1.8, { out: 0.25 }],
      ['card:nobody', 0, 1.8, { in: 0.35, out: 0.3 }],
      ['waystation.yard', 0.6, 3.6, { in: 0.5 }],
      ['waystation.gate', 0.0, 1.8],
      ['caravan2.rock', 0.6, 2.7],
      ['caravan2.veiled', 0.3, 1.8],
      ['caravan1.rope', 0.2, 0.9],
      ['beacon.battle', 1.0, 1.8],
      ['door.boss', 0.7, 1.85],
      ['caravan1.melee', 1.7, 1.8],
      ['forecourt.fight', 9.5, 0.9],
      ['caravan2.duel', 1.9, 0.9],
      ['waystation.raid', 3.2, 1.8],
      ['caravan2.walk', 0.9, 1.8, { out: 0.12 }],
      ['card:title', 0, 5.5, { in: 0.35, out: 1.1 }],
    ],
  },
  // "Beneath the Sealed Glass" from 14 s in: the first cut. What was rendered then is kept as it was; this list is near it.
  sealed: {
    music: 'sealed',
    from: 14,
    rise: 1.5,
    end: 1.2,
    gain: 0.72,
    cut: [
      ['halls.enter', 0.6, 3.0, { in: 1.0 }],
      ['card:saved', 0, 2.2, { in: 0.4, out: 0.4 }],
      ['door.rise', 0.4, 2.8],
      ['forecourt.fight', 5.5, 3.0],
      ['door.lit', 2.0, 2.2, { out: 0.25 }],
      ['card:nobody', 0, 2.2, { in: 0.4, out: 0.4 }],
      ['waystation.yard', 0.8, 3.0, { in: 0.5 }],
      ['waystation.gate', 0.0, 1.8],
      ['caravan2.rock', 0.6, 2.8],
      ['caravan2.veiled', 0.3, 1.8],
      ['caravan1.rope', 0.1, 1.2],
      ['beacon.battle', 1.0, 2.0],
      ['door.boss', 0.7, 2.0],
      ['caravan1.melee', 1.6, 2.0],
      ['forecourt.fight', 9.5, 1.0],
      ['caravan2.duel', 1.9, 1.0],
      ['waystation.raid', 3.4, 1.6],
      ['caravan2.walk', 0.9, 1.9, { out: 0.12 }],
      ['card:title', 0, 5.5, { in: 0.35, out: 1.1 }],
    ],
  },
};
const which = process.argv[2],
  V = VERSIONS[which];
if (!V) {
  console.log('which cut?', Object.keys(VERSIONS).join(', '));
  process.exit(1);
}
const CUT = V.cut,
  total = CUT.reduce((a, c) => a + c[2], 0);
const args = ['-hide_banner', '-loglevel', 'error', '-y'],
  f = [];
let t = 0;
CUT.forEach(([what, from, dur, o = {}], i) => {
  const card = what.startsWith('card:') && what.slice(5);
  if (what === 'black') args.push('-f', 'lavfi', '-t', String(dur), '-i', 'color=c=0x05060c:s=1920x1080:r=60');
  else if (card) args.push('-loop', '1', '-framerate', '60', '-t', String(dur), '-i', join(T, 'cards', card + '.png'));
  else args.push('-ss', String(from), '-t', String(dur), '-i', join(T, 'takes', what + '.mov'));
  const fades =
    (o.in ? `,fade=t=in:st=${o.hold || 0}:d=${o.in}` : '') +
    (o.out ? `,fade=t=out:st=${(dur - o.out).toFixed(3)}:d=${o.out}` : '');
  if (card === 'title')
    // the title drifts in a little, so that it is not a still
    f.push(
      `[${i}:v]scale=3840:2160:flags=lanczos,zoompan=z='1+0.00011*on':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1920x1080:fps=60,setsar=1,format=yuv420p${fades}[v${i}]`,
    );
  else if (card || what === 'black') f.push(`[${i}:v]fps=60,setsar=1,format=yuv420p${fades}[v${i}]`);
  else
    f.push(
      `[${i}:v]setpts=PTS-STARTPTS,fps=60,drawbox=x=0:y=0:w=iw:h=${BARS}:c=black:t=fill,drawbox=x=0:y=ih-${BARS}:w=iw:h=${BARS}:c=black:t=fill,setsar=1,format=yuv420p${fades}[v${i}]`,
    );
  if (card || what === 'black') f.push(`anullsrc=r=48000:cl=stereo,atrim=0:${dur}[a${i}]`);
  else
    f.push(
      `[${i}:a]asetpts=PTS-STARTPTS,apad,atrim=0:${dur},afade=t=in:st=0:d=${o.in || 0.04},afade=t=out:st=${(dur - (o.out || 0.06)).toFixed(3)}:d=${o.out || 0.06},volume=${SFX}[a${i}]`,
    );
  console.log(t.toFixed(2).padStart(6), what);
  t += dur;
});
const n = CUT.length,
  FIRE = V.fire,
  lead = FIRE ? FIRE.lead : 0,
  long = total - lead;
args.push('-ss', String(V.from), '-t', String(long), '-i', join(root, 'public/music', V.music + '.mp3'));
f.push(CUT.map((_, i) => `[v${i}][a${i}]`).join('') + `concat=n=${n}:v=1:a=1[v][sfx]`);
f.push(
  `[${n}:a]aresample=48000,afade=t=in:st=0:d=${V.rise},afade=t=out:st=${(long - V.end).toFixed(2)}:d=${V.end},adelay=${lead * 1000}:all=1[mus]`,
);
if (FIRE) {
  // a fire in the dark before the first note, let go slowly under the first card
  args.push('-t', String(lead + FIRE.out), '-i', join(root, 'public/sfx/fire.mp3'));
  f.push(
    `[${n + 1}:a]aresample=48000,aformat=channel_layouts=stereo,afade=t=in:st=0:d=0.12,afade=t=out:st=${lead}:d=${FIRE.out},volume=${FIRE.vol}[fire]`,
  );
}
f.push(
  `[sfx][mus]${FIRE ? '[fire]' : ''}amix=inputs=${FIRE ? 3 : 2}:normalize=0,volume=${process.env.GAIN || V.gain || 1},alimiter=limit=0.84:level=false[a]`,
);
if (DRAFT) f.push('[v]scale=960:540[vo]');
args.push(
  '-filter_complex',
  f.join(';'),
  '-map',
  DRAFT ? '[vo]' : '[v]',
  '-map',
  '[a]',
  '-c:v',
  'libx264',
  '-preset',
  DRAFT ? 'veryfast' : 'slow',
  '-crf',
  DRAFT ? '23' : '15',
  '-pix_fmt',
  'yuv420p',
  '-profile:v',
  'high',
  '-colorspace',
  'bt709',
  '-color_primaries',
  'bt709',
  '-color_trc',
  'bt709',
  '-movflags',
  '+faststart',
  '-c:a',
  'aac',
  '-b:a',
  '320k',
  '-t',
  String(total),
  join(T, DRAFT ? `draft-${which}.mp4` : `the-unsung-trailer-${which}.mp4`),
);
console.log(total.toFixed(2), 'seconds');
const r = spawnSync('ffmpeg', args, { stdio: 'inherit' });
process.exit(r.status || 0);
