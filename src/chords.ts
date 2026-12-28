import {CHORD} from './music';
import type {Instrument} from './sound';

/** Notes are MIDI numbers in this file: 60 is middle C and each step is one half step. */
const LETTERS = 'CDEFGAB';
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
/** Open guitar strings, low E to high E. */
export const STRINGS = [40, 45, 50, 55, 59, 64];

type Tone = {degree: number; steps: number; optional?: boolean};

/** One fret per string, low E to high E. 0 is an open string and null is a string that is not played. */
export type GuitarShape = {frets: (number | null)[]; barre: number | null};
export type ChordGuide = {
  name: string;
  /** Note names from the lowest, such as ['F#', 'D', 'A'] for D/F#. */
  notes: string[];
  /** Piano keys to press: the bass note for the left hand, the others for the right hand. */
  piano: {left: number; right: number[]};
  guitar: GuitarShape | null;
  /** The note a bass player plays. Strings are E (0), A (1), D (2) and G (3). */
  bass: {note: string; string: number; fret: number; midi: number};
};

/** Name of a note as written on a keyboard. Names such as E#, Cb and double flats become plain keys. */
function spell(root: string, tone: Tone) {
  const letter = (LETTERS.indexOf(root[0]) + tone.degree - 1) % 7;
  const pitch = (pitchOf(root) + tone.steps) % 12;
  const natural = NATURAL.indexOf(pitch);
  if (natural >= 0) return LETTERS[natural];
  const offset = (pitch - NATURAL[letter] + 12) % 12;
  if (offset === 1) return LETTERS[letter] + '#';
  if (offset === 11) return LETTERS[letter] + 'b';
  return (root.endsWith('b') ? ['Db', 'Eb', 'Gb', 'Ab', 'Bb'] : ['C#', 'D#', 'F#', 'G#', 'A#']).find(n => pitchOf(n) === pitch)!;
}

function pitchOf(note: string) {
  return (NATURAL[LETTERS.indexOf(note[0])] + (note[1] === '#' ? 1 : note[1] === 'b' ? 11 : 0)) % 12;
}

/** The notes of a chord type such as 'm7' or 'sus4', or null if it is not one we know. */
function tonesOf(type: string): Tone[] | null {
  const text = type.replace(/[()]/g, ' ');
  let third: Tone | null = {degree: 3, steps: 4};
  let fifth: Tone | null = {degree: 5, steps: 7};
  let seventh: Tone | null = null;
  let major = false, diminished = false, position = 0;
  const extra = new Map<number, Tone>();
  const add = (degree: number, steps: number, optional = false) => extra.set(degree, {degree, steps, optional});
  const flatSeventh = () => { seventh = {degree: 7, steps: diminished ? 9 : major ? 11 : 10}; };
  const tokens = text.match(/maj|min|dim|aug|alt|sus[24]?|add[#b]?\d+|6\/?9|[#b+-](?:5|6|9|11|13)|1[13]|\d(?!\d)|[mMø°+-]/g) ?? [];
  if (tokens.join('') !== text.replace(/ /g, '')) return null;
  for (const token of tokens) {
    const first = position++ === 0;
    if (token === 'maj' || token === 'M') major = true;
    else if (token === 'min' || token === 'm' || (token === '-' && first)) third = {degree: 3, steps: 3};
    else if (token === 'dim' || token === '°') { diminished = true; third = {degree: 3, steps: 3}; fifth = {degree: 5, steps: 6}; }
    else if (token === 'ø') { third = {degree: 3, steps: 3}; fifth = {degree: 5, steps: 6}; seventh = {degree: 7, steps: 10}; }
    else if (token === 'aug' || token === '+') fifth = {degree: 5, steps: 8};
    else if (token === 'alt') { flatSeventh(); fifth = {degree: 5, steps: 8}; add(9, 15); }
    else if (token.startsWith('sus')) {
      if (third?.degree === 2) add(4, 5);
      else third = token === 'sus2' ? {degree: 2, steps: 2} : {degree: 4, steps: 5};
    }
    else if (token === '6/9' || token === '69') { add(6, 9); add(9, 14); }
    else if (token === '5') { if (!first) return null; third = null; }
    else if (token === '6') { if (extra.has(9)) return null; add(6, 9); }
    else if (token === '7') { if (!seventh) flatSeventh(); }
    else if (token === '9') { if (extra.has(6)) add(9, 14); else { flatSeventh(); add(9, 14); } }
    else if (token === '11') { flatSeventh(); add(9, 14, true); add(11, 17); if (third?.steps === 4) third = {...third, optional: true}; }
    else if (token === '13') { flatSeventh(); add(9, 14, true); add(13, 21); }
    else if (token === '2') add(9, 14);
    else if (token === '4') third = {degree: 4, steps: 5};
    else {
      const match = token.match(/^(?:add)?([#b+-]?)(\d+)$/);
      if (!match) return null;
      const shift = match[1] === '#' || match[1] === '+' ? 1 : match[1] ? -1 : 0;
      const degree = Number(match[2]);
      if (degree === 5) fifth = {degree: 5, steps: 7 + shift};
      else {
        const steps = ({2: 14, 4: 17, 6: 9, 9: 14, 11: 17, 13: 21} as Record<number, number>)[degree];
        if (!steps) return null;
        const named = degree === 2 ? 9 : degree === 4 ? 11 : degree;
        add(named, steps + shift);
      }
    }
  }
  const tones = [{degree: 1, steps: 0}, third, fifth, seventh, ...extra.values()].filter((t): t is Tone => t !== null);
  // The plain fifth can be left out of bigger chords, as guitarists do.
  return tones.map(t => t.degree === 5 && t.steps === 7 && tones.length > 3 ? {...t, optional: true} : t);
}

/** The shapes guitarists normally use, low E to high E. */
export const OPEN_SHAPES: Record<string, string> = {
  C: 'x32010', D: 'xx0232', E: '022100', G: '320003', A: 'x02220',
  Am: 'x02210', Dm: 'xx0231', Em: '022000',
  A7: 'x02020', B7: 'x21202', C7: 'x32310', D7: 'xx0212', E7: '020100', G7: '320001',
  Am7: 'x02010', Dm7: 'xx0211', Em7: '022030',
  Amaj7: 'x02120', Cmaj7: 'x32000', Dmaj7: 'xx0222', Emaj7: '021100', Fmaj7: 'xx3210', Gmaj7: '320002',
  Asus2: 'x02200', Dsus2: 'xx0230', Asus4: 'x02230', Csus4: 'x33011', Dsus4: 'xx0233', Esus4: '022200', Gsus4: '330013',
  A7sus4: 'x02030', D7sus4: 'xx0213', E7sus4: '020200', Cadd9: 'x32030', Eadd9: '024100', Gadd9: '320203',
  Csus2: 'x30013', Esus2: '024400', Fsus2: 'xx3013', Gsus2: '300033', Aadd9: 'x02420', B6: 'x21102', G6: '320000', G9: '320201', Em9: '020002',
  Amaj9: 'x02424', Cmaj9: 'x30000', Emaj9: '021102', Fmaj9: '102010', Gmaj9: '320202', Aaug: 'x03221', Caug: 'x32110', Gaug: '321003', 'F#m7b5': '202210',
  'D/F#': '200232', 'D/A': 'x00232', 'G/B': 'x20003', 'G/D': 'xx0003', 'C/E': '032010', 'C/G': '332010',
  'A/C#': 'x42220', 'A/E': '002220', 'E/G#': '4x2400', 'F/A': 'x03211', 'F/C': 'x33211', 'Am/G': '302210', 'Am/C': 'x32210',
};
/** Shapes that slide up the neck, given at the open position. The first plays its root on the low E string, the second on the A string. */
export const SLIDING_SHAPES: Record<string, [string, string]> = {
  '': ['022100', 'x02220'], m: ['022000', 'x02210'], 7: ['020100', 'x02020'], m7: ['020000', 'x02010'],
  maj7: ['021100', 'x02120'], sus4: ['022200', 'x02230'], '7sus4': ['020200', 'x02030'], 5: ['022xxx', 'x022xx'],
};
/** Other shapes guitarists know. They slide too, and the lowest string played is the root. */
export const MORE_SHAPES: Record<string, string[]> = {
  '': ['xx0232', 'xx2100', 'x0222x', '320033'], m: ['xx0231', 'xx2000', 'x0221x'], 7: ['xx0212', '020130', 'x3231x'], m7: ['xx0211'],
  maj7: ['xx0222'], sus2: ['x02200', 'xx0230'], sus4: ['xx0233'], '7sus4': ['xx0213'], 5: ['xx023x'], add9: ['x3203x', 'xx2102'],
  6: ['x02222', 'x32210', 'xx0202', 'xx2120', '022120'], m6: ['022020', 'x3121x', 'xx0201', 'x02212'],
  9: ['x1011x', '020102'], m9: ['x2022x', '020002'], maj9: ['x2132x'], dim: ['x0121x', 'xx0131'], dim7: ['x2313x', 'xx0101', 'x01212'],
  m7b5: ['x0101x', 'xx0111'], aug: ['x3211x', 'xx0332', 'xx2110', '032110'],
};
const toFrets = (shape: string, up = 0) => [...shape].map(c => c === 'x' ? null : Number(c) + up);
/** The same for every way of writing a chord type: maj7 and M7, sus and sus4, 2 and add9. */
const typeKey = (tones: Tone[]) => tones.map(t => t.steps).sort((a, b) => a - b).join();
let open: Map<string, string>, sliding: Map<string, [string, string]>, more: Map<string, string[]>;

function usualShape(root: number, bass: number, tones: Tone[]): GuitarShape | null {
  open ??= new Map(Object.entries(OPEN_SHAPES).map(([name, shape]) => {
    const [, note, type, slash] = name.match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/)!;
    return [[pitchOf(note), pitchOf(slash ?? note), typeKey(tonesOf(type)!)].join(), shape];
  }));
  sliding ??= new Map(Object.entries(SLIDING_SHAPES).map(([type, shapes]) => [typeKey(tonesOf(type)!), shapes]));
  const known = open.get([root, bass, typeKey(tones)].join());
  if (known) return {frets: toFrets(known), barre: fingering(toFrets(known)).barre};
  const shapes = root === bass && sliding.get(typeKey(tones));
  if (!shapes) return null;
  const onE = (root - 4 + 12) % 12, onA = (root - 9 + 12) % 12;
  const up = Math.min(onE, onA);
  return {frets: toFrets(shapes[onE < onA ? 0 : 1], up), barre: up && tones.length > 2 ? up : null};
}

/** Fingers a shape needs, and the fret where one finger holds down several strings. */
function fingering(frets: (number | null)[]) {
  const pressed = frets.filter((f): f is number => f !== null && f > 0);
  const low = pressed.length ? Math.min(...pressed) : 0, high = pressed.length ? Math.max(...pressed) : 0;
  const canBarre = pressed.filter(f => f === low).length > 1 && frets.slice(frets.indexOf(low)).every(f => f === null || f >= low);
  const withBarre = 1 + pressed.filter(f => f > low).length;
  const barre = canBarre && pressed.length > 3 && withBarre < pressed.length;
  if (barre || pressed.length < 5) return {low, high, barre: barre ? low : null, fingers: barre ? withBarre : pressed.length};
  // Or one finger holds the strings at the highest fret, as in x24444.
  const top = pressed.filter(f => f === high).length, flat = top > 2 && frets.lastIndexOf(high) - frets.indexOf(high) === top - 1;
  return {low, high, barre: flat ? high : null, fingers: pressed.length - (flat ? top - 1 : 0)};
}

/** Every guitar shape that has the right bass note and every note the chord needs, easiest first. */
function findShapes(needed: number[], allowed: number[], bass: number): GuitarShape[] {
  const found = new Map<string, {shape: GuitarShape; score: number}>();
  for (let start = 1; start <= 10; start++) {
    const choices = STRINGS.map(open => {
      const frets: (number | null)[] = [null];
      for (const fret of [0, start, start + 1, start + 2, start + 3]) if (allowed.includes((open + fret) % 12)) frets.push(fret);
      return frets;
    });
    const frets: (number | null)[] = [];
    const visit = (string: number) => {
      if (string === 6) return consider(frets, start);
      for (const fret of choices[string]) {
        frets[string] = fret;
        visit(string + 1);
      }
    };
    visit(0);
  }
  return [...found.values()].sort((a, b) => a.score - b.score).map(f => f.shape);

  function consider(frets: (number | null)[], start: number) {
    const lowest = frets.findIndex(f => f !== null);
    if (lowest < 0 || (STRINGS[lowest] + frets[lowest]!) % 12 !== bass) return;
    const {low, high, barre, fingers} = fingering(frets);
    if (low && low !== start) return;
    const played = frets.flatMap((f, i) => f === null ? [] : [(STRINGS[i] + f) % 12]);
    if (needed.some(p => !played.includes(p)) || played.length < Math.min(4, allowed.length + 1)) return;
    if (fingers > 4) return;
    const gaps = frets.slice(lowest).filter((f, i, rest) => f === null && rest.slice(i).some(x => x !== null)).length;
    const unplayed = 6 - played.length;
    const open = frets.filter(f => f === 0).length;
    const missing = allowed.filter(p => !played.includes(p)).length;
    const score = fingers * 2 + (barre ? 3 : 0) + gaps * 9 + unplayed * 3 + missing * 4 + low * 1.5 + (high - low) - open + (open && high > 4 ? 20 : 0);
    found.set(frets.join(), {shape: {frets: [...frets], barre}, score});
  }
}

/** The known shapes for a chord that has its root in the bass, nearest the nut first. */
function knownShapes(root: number, tones: Tone[]): GuitarShape[] {
  more ??= new Map(Object.entries(MORE_SHAPES).map(([type, shapes]) => [typeKey(tonesOf(type)!), [...SLIDING_SHAPES[type] ?? [], ...shapes]]));
  return (more.get(typeKey(tones)) ?? []).map(shape => {
    const lowest = toFrets(shape).findIndex(f => f !== null);
    return toFrets(shape, (root - STRINGS[lowest] - toFrets(shape)[lowest]! + 72) % 12);
  }).filter(isEasy).map(frets => ({frets, barre: fingering(frets).barre})).sort((a, b) => position(a) - position(b));
}

const position = (shape: GuitarShape) => fingering(shape.frets).low;

/** A wide stretch behind a barre is too hard, and the highest frets are hard to reach. */
function isEasy(frets: (number | null)[]) {
  const {low, high, barre, fingers} = fingering(frets);
  return fingers <= 4 && high <= 12 && !(barre && high - low > 2);
}

/** Other places on the neck to play a chord, nearest the nut first. */
function otherShapes(usual: GuitarShape, root: number, bass: number, tones: Tone[], needed: number[], allowed: number[]) {
  const ways = [usual];
  const add = (shape: GuitarShape) => {
    // Leaving out strings only helps when it saves a barre.
    if (!ways.some(w => shape.frets.every((f, i) => f === w.frets[i] || (f === null && !w.barre)))) ways.push(shape);
  };
  if (root === bass) knownShapes(root, tones).forEach(add);
  const others = ways.length < 4 ? findShapes(needed, allowed, bass).filter(({frets}) => isEasy(frets) && !(frets.includes(0) && Math.max(...frets.map(Number)) > 4)) : [];
  // Shapes without a gap that sit apart come first. Muted strings inside a shape are only for chords with few other ways.
  for (const [apart, gaps, enough] of [[2, false, 4], [1, false, 3], [1, true, 3]] as const) for (const shape of others) {
    if (ways.length >= enough) break;
    if (!gaps && /\dx+\d/.test(shape.frets.map(f => f ?? 'x').join(''))) continue;
    if (ways.every(w => Math.abs(position(w) - position(shape)) >= apart)) add(shape);
  }
  return ways.slice(1).sort((a, b) => position(a) - position(b));
}

/** Right-hand piano keys one hand can reach. The left hand already plays the bass note. */
function rightHand(keys: number[], left: number) {
  const span = () => Math.max(...keys) - Math.min(...keys);
  if (keys.length > 5 || span() > 14) keys = keys.filter(k => k % 12 !== left % 12);
  while (span() > 14) keys = keys.map(k => k === Math.max(...keys) ? k - 12 : k);
  return keys.sort((a, b) => a - b);
}

const cache = new Map<string, ChordGuide | null>();

/** How to play a chord on each instrument, or null if the chord is not one we know. */
export function chordGuide(name: string): ChordGuide | null {
  if (!cache.has(name)) cache.set(name, build(name));
  return cache.get(name)!;
}

/** Ways to play a chord on one instrument, the usual one first. Each can be shown and played like any other guide. */
export function chordWays(name: string, instrument: Instrument): ChordGuide[] {
  const usual = chordGuide(name);
  if (!usual) return [];
  if (instrument === 'bass') {
    const {note, string, midi} = usual.bass;
    const others = [0, 1, 2, 3].map(s => ({note, string: s, fret: (midi - 28 - s * 5 + 24) % 12}))
      .filter(b => b.string !== string && b.fret <= 7).map(b => ({...b, midi: 28 + b.string * 5 + b.fret}));
    return [usual, ...others.map(bass => ({...usual, bass}))];
  }
  if (instrument === 'piano') {
    const {left, right} = usual.piano;
    // Inversions: the lowest key moves up an octave each time.
    const others = right.slice(1, 4).map((_, i) => {
      const keys = [...right.slice(i + 1), ...right.slice(0, i + 1).map(k => k + 12)].sort((a, b) => a - b);
      return keys[0] > 64 ? keys.map(k => k - 12) : keys;
    }).filter(keys => keys.at(-1)! - keys[0] <= 14);
    return [usual, ...others.map(keys => ({...usual, piano: {left, right: keys}}))];
  }
  if (!usual.guitar) return [usual];
  const {root, bass, tones, needed, allowed} = parse(name)!;
  return [usual, ...otherShapes(usual.guitar, root, bass, tones, needed, allowed).map(guitar => ({...usual, guitar}))];
}

function parse(name: string) {
  const match = CHORD.test(name) && name.match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/);
  if (!match) return null;
  const [, rootName, type, slash] = match;
  const tones = tonesOf(type);
  if (!tones) return null;
  const root = pitchOf(rootName), bass = pitchOf(slash ?? rootName);
  const pitches = tones.map(t => (root + t.steps) % 12);
  const needed = [...new Set([bass, ...tones.flatMap((t, i) => t.optional ? [] : [pitches[i]])])];
  const allowed = [...new Set([bass, ...pitches])];
  return {rootName, slash, tones, root, bass, pitches, needed, allowed};
}

function build(name: string): ChordGuide | null {
  const chord = parse(name);
  if (!chord) return null;
  const {rootName, slash, tones, root, bass, pitches, needed, allowed} = chord;
  const bassName = spell(slash ?? rootName, {degree: 1, steps: 0});
  const names = tones.map(t => spell(rootName, t));
  const base = 60 + root - (root > 6 ? 12 : 0), left = 36 + bass + (bass < 5 ? 12 : 0);
  const fret = (bass - 4 + 12) % 12;
  const string = fret >= 5 ? 1 : 0;
  const bassFret = string ? fret - 5 : fret;
  return {
    name,
    notes: [bassName, ...names.filter((_, i) => pitches[i] !== bass)],
    piano: {left, right: rightHand(tones.map(t => base + t.steps), left)},
    guitar: usualShape(root, bass, tones) ?? (root === bass ? knownShapes(root, tones)[0] : null) ?? findShapes(needed, allowed, bass)[0] ?? null,
    bass: {note: bassName, string, fret: bassFret, midi: (string ? 33 : 28) + bassFret},
  };
}
