import {CHORD} from './music';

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
  /** The note a bass player plays, on the E (0) or A (1) string. */
  bass: {note: string; string: 0 | 1; fret: number; midi: number};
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
    else if (token.startsWith('sus')) third = token === 'sus2' ? {degree: 2, steps: 2} : {degree: 4, steps: 5};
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
  'D/F#': '200232', 'D/A': 'x00232', 'G/B': 'x20003', 'G/D': 'xx0003', 'C/E': '032010', 'C/G': '332010',
  'A/C#': 'x42220', 'A/E': '002220', 'E/G#': '4x2400', 'F/A': 'x03211', 'F/C': 'x33211', 'Am/G': '302210', 'Am/C': 'x32210',
};
/** Shapes that slide up the neck, given at the open position. The first plays its root on the low E string, the second on the A string. */
export const SLIDING_SHAPES: Record<string, [string, string]> = {
  '': ['022100', 'x02220'], m: ['022000', 'x02210'], 7: ['020100', 'x02020'], m7: ['020000', 'x02010'],
  maj7: ['021100', 'x02120'], sus4: ['022200', 'x02230'], '7sus4': ['020200', 'x02030'], 5: ['022xxx', 'x022xx'],
};
const toFrets = (shape: string, up = 0) => [...shape].map(c => c === 'x' ? null : Number(c) + up);
/** The same for every way of writing a chord type: maj7 and M7, sus and sus4, 2 and add9. */
const typeKey = (tones: Tone[]) => tones.map(t => t.steps).sort((a, b) => a - b).join();
let open: Map<string, string>, sliding: Map<string, [string, string]>;

function usualShape(root: number, bass: number, tones: Tone[]): GuitarShape | null {
  open ??= new Map(Object.entries(OPEN_SHAPES).map(([name, shape]) => {
    const [, note, type, slash] = name.match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/)!;
    return [[pitchOf(note), pitchOf(slash ?? note), typeKey(tonesOf(type)!)].join(), shape];
  }));
  sliding ??= new Map(Object.entries(SLIDING_SHAPES).map(([type, shapes]) => [typeKey(tonesOf(type)!), shapes]));
  const known = open.get([root, bass, typeKey(tones)].join());
  if (known) return {frets: toFrets(known), barre: null};
  const shapes = root === bass && sliding.get(typeKey(tones));
  if (!shapes) return null;
  const onE = (root - 4 + 12) % 12, onA = (root - 9 + 12) % 12;
  const up = Math.min(onE, onA);
  return {frets: toFrets(shapes[onE < onA ? 0 : 1], up), barre: up && tones.length > 2 ? up : null};
}

/** For less common chords: the easiest guitar shape that has the right bass note and every note the chord needs. */
function findShape(needed: number[], allowed: number[], bass: number): GuitarShape | null {
  let best: GuitarShape | null = null, bestScore = Infinity;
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
  return best;

  function consider(frets: (number | null)[], start: number) {
    const lowest = frets.findIndex(f => f !== null);
    if (lowest < 0 || (STRINGS[lowest] + frets[lowest]!) % 12 !== bass) return;
    const pressed = frets.filter((f): f is number => f !== null && f > 0);
    const low = pressed.length ? Math.min(...pressed) : 0;
    if (pressed.length && low !== start) return;
    const played = frets.flatMap((f, i) => f === null ? [] : [(STRINGS[i] + f) % 12]);
    if (needed.some(p => !played.includes(p)) || played.length < Math.min(4, allowed.length + 1)) return;
    const from = frets.indexOf(low);
    const canBarre = pressed.filter(f => f === low).length > 1 && frets.slice(from).every(f => f === null || f >= low);
    const withBarre = 1 + pressed.filter(f => f > low).length;
    const barre = canBarre && pressed.length > 3 && withBarre < pressed.length;
    const fingers = barre ? withBarre : pressed.length;
    if (fingers > 4) return;
    const gaps = frets.slice(lowest).filter((f, i, rest) => f === null && rest.slice(i).some(x => x !== null)).length;
    const unplayed = 6 - played.length;
    const open = frets.filter(f => f === 0).length;
    const missing = allowed.filter(p => !played.includes(p)).length;
    const high = pressed.length ? Math.max(...pressed) : 0;
    const score = fingers * 2 + (barre ? 3 : 0) + gaps * 9 + unplayed * 3 + missing * 4 + low * 1.5 + (high - low) - open + (open && high > 4 ? 6 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = {frets: [...frets], barre: barre ? low : null};
    }
  }
}

const cache = new Map<string, ChordGuide | null>();

/** How to play a chord on each instrument, or null if the chord is not one we know. */
export function chordGuide(name: string): ChordGuide | null {
  if (!cache.has(name)) cache.set(name, build(name));
  return cache.get(name)!;
}

function build(name: string): ChordGuide | null {
  const match = CHORD.test(name) && name.match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/);
  if (!match) return null;
  const [, root, type, slash] = match;
  const tones = tonesOf(type);
  if (!tones) return null;
  const rootPitch = pitchOf(root), bassPitch = pitchOf(slash ?? root);
  const pitches = tones.map(t => (rootPitch + t.steps) % 12);
  const needed = [...new Set([bassPitch, ...tones.flatMap((t, i) => t.optional ? [] : [pitches[i]])])];
  const allowed = [...new Set([bassPitch, ...pitches])];
  const bassName = slash ? spell(slash, {degree: 1, steps: 0}) : spell(root, {degree: 1, steps: 0});
  const names = tones.map(t => spell(root, t));
  const base = 60 + rootPitch - (rootPitch > 6 ? 12 : 0);
  const fret = (bassPitch - 4 + 12) % 12;
  const string = fret >= 5 ? 1 : 0;
  const bassFret = string ? fret - 5 : fret;
  return {
    name,
    notes: [bassName, ...names.filter((_, i) => pitches[i] !== bassPitch)],
    piano: {left: 36 + bassPitch + (bassPitch < 5 ? 12 : 0), right: tones.map(t => base + t.steps)},
    guitar: usualShape(rootPitch, bassPitch, tones) ?? findShape(needed, allowed, bassPitch),
    bass: {note: bassName, string, fret: bassFret, midi: (string ? 33 : 28) + bassFret},
  };
}
