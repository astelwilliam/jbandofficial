import {describe, expect, it} from 'vitest';
import {OPEN_SHAPES, SLIDING_SHAPES, STRINGS, chordGuide} from './chords';
import {notesFor} from './sound';

const shape = (name: string) => chordGuide(name)?.guitar?.frets.map(f => f ?? 'x').join('');
const pitches = (notes: number[]) => [...new Set(notes.map(n => n % 12))].sort((a, b) => a - b);

describe('chord notes', () => {
  it.each([
    ['C', 'C E G'], ['F#m', 'F# A C#'], ['Bb', 'Bb D F'], ['Ebm', 'Eb Gb Bb'], ['G7', 'G B D F'], ['Cmaj7', 'C E G B'], ['CM7', 'C E G B'],
    ['Dm7', 'D F A C'], ['Dsus4', 'D G A'], ['Dsus', 'D G A'], ['Asus2', 'A B E'], ['Cadd9', 'C E G D'], ['A6', 'A C# E F#'], ['G6/9', 'G B D E A'],
    ['Bm7b5', 'B D F A'], ['Bdim', 'B D F'], ['Cdim7', 'C Eb Gb A'], ['Caug', 'C E G#'], ['E7#9', 'E G# B D G'], ['A7sus4', 'A D E G'],
    ['CmM7', 'C Eb G B'], ['A5', 'A E'], ['D/F#', 'F# D A'], ['C/D', 'D C E G'], ['G/B', 'B G D'], ['C9', 'C E G Bb D'], ['C69', 'C E G A D'], ['C6(9)', 'C E G A D'], ['Gsus7', 'G C D F'], ['C7(b9)', 'C E G Bb Db'],
  ])('%s is %s', (name, notes) => expect(chordGuide(name)?.notes.join(' ')).toBe(notes));

  it('has nothing to show for words and unknown chords', () => {
    for (const name of ['hello', 'x2', '|', 'H', '', 'C99', 'C713', 'C3']) expect(chordGuide(name), name).toBeNull();
  });
});

describe('guitar shapes', () => {
  it.each([
    ['C', 'x32010'], ['G', '320003'], ['D', 'xx0232'], ['F', '133211'], ['Bm', 'x24432'], ['Bb', 'x13331'], ['A#', 'x13331'], ['F#m', '244222'], ['Ab', '466544'],
    ['Eb', 'x68886'], ['C#m7', 'x46454'], ['B7', 'x21202'], ['D/F#', '200232'], ['G/B', 'x20003'], ['CM7', 'x32000'], ['C2', 'x32030'], ['F5', '133xxx'],
  ])('%s is %s', (name, frets) => expect(shape(name)).toBe(frets));

  it('marks where one finger holds down several strings', () => {
    expect(chordGuide('F')?.guitar?.barre).toBe(1);
    expect(chordGuide('Bm')?.guitar?.barre).toBe(2);
    expect(chordGuide('G')?.guitar?.barre).toBeNull();
  });

  it('gives every instrument the right notes for over a thousand chords', () => {
    const roots = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'];
    const types = ['m7', 'maj7', 'sus2', 'sus4', '7sus4', 'add9', '2', '4', '6', 'm6', '9', 'm9', 'maj9', '11', 'm11', '13', 'dim', 'dim7', 'm7b5', 'ø7', 'aug', '7#5', '7b9', '7#9', '7(b5)', '6/9', '5', 'mM7', 'madd9', 'alt', 'maj7#11', '9sus4', '-7'];
    const names = roots.flatMap(r => [...types.map(t => r + t), ...['', 'm', '7'].flatMap(t => [r + t, ...roots.map(b => `${r}${t}/${b}`)])]);
    names.push(...Object.keys(OPEN_SHAPES), ...Object.keys(SLIDING_SHAPES).flatMap(t => roots.map(r => r + t)));
    const problems = names.filter(name => {
      const guide = chordGuide(name);
      if (!guide?.guitar) return true;
      const piano = pitches(notesFor(guide, 'piano')), guitar = notesFor(guide, 'guitar');
      const pressed = guide.guitar.frets.filter((f): f is number => !!f);
      return guitar.some(n => !piano.includes(n % 12)) || guitar[0] % 12 !== guide.piano.left % 12 || guide.bass.midi % 12 !== guide.piano.left % 12
        || (pressed.length > 0 && Math.max(...pressed) - Math.min(...pressed) > 3);
    });
    expect(names.length).toBeGreaterThan(1000);
    expect(problems).toEqual([]);
  });

  it('keeps every shape on a standard-tuned guitar', () => expect(STRINGS).toEqual([40, 45, 50, 55, 59, 64]));
});
