import {describe, expect, it} from 'vitest';
import {MORE_SHAPES, OPEN_SHAPES, SLIDING_SHAPES, STRINGS, chordGuide, chordWays} from './chords';
import {notesFor} from './sound';

const shape = (name: string) => chordGuide(name)?.guitar?.frets.map(f => f ?? 'x').join('');
const pitches = (notes: number[]) => [...new Set(notes.map(n => n % 12))].sort((a, b) => a - b);

describe('chord notes', () => {
  it.each([
    ['C', 'C E G'], ['F#m', 'F# A C#'], ['Bb', 'Bb D F'], ['Ebm', 'Eb Gb Bb'], ['G7', 'G B D F'], ['Cmaj7', 'C E G B'], ['CM7', 'C E G B'],
    ['Dm7', 'D F A C'], ['Dsus4', 'D G A'], ['Dsus', 'D G A'], ['Asus2', 'A B E'], ['Cadd9', 'C E G D'], ['A6', 'A C# E F#'], ['G6/9', 'G B D E A'],
    ['Bm7b5', 'B D F A'], ['Bdim', 'B D F'], ['Cdim7', 'C Eb Gb A'], ['Caug', 'C E G#'], ['E7#9', 'E G# B D G'], ['A7sus4', 'A D E G'],
    ['CmM7', 'C Eb G B'], ['A5', 'A E'], ['D/F#', 'F# D A'], ['C/D', 'D C E G'], ['G/B', 'B G D'], ['C9', 'C E G Bb D'], ['C69', 'C E G A D'], ['C6(9)', 'C E G A D'], ['Gsus7', 'G C D F'], ['C7(b9)', 'C E G Bb Db'], ['Csus2sus4', 'C D G F'],
  ])('%s is %s', (name, notes) => expect(chordGuide(name)?.notes.join(' ')).toBe(notes));

  it('has nothing to show for words and unknown chords', () => {
    for (const name of ['hello', 'x2', '|', 'H', '', 'C99', 'C713', 'C3']) expect(chordGuide(name), name).toBeNull();
  });
});

describe('guitar shapes', () => {
  it.each([
    ['C', 'x32010'], ['G', '320003'], ['D', 'xx0232'], ['F', '133211'], ['Bm', 'x24432'], ['Bb', 'x13331'], ['A#', 'x13331'], ['F#m', '244222'], ['Ab', '466544'],
    ['Eb', 'x68886'], ['C#m7', 'x46454'], ['B7', 'x21202'], ['D/F#', '200232'], ['G/B', 'x20003'], ['CM7', 'x32000'], ['C2', 'x32030'], ['F5', '133xxx'], ['Bdim', 'x2343x'], ['D9', 'x5455x'], ['G6', '320000'], ['Dadd9', 'x5425x'], ['F/C', 'x33211'],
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

describe('more ways to play a chord', () => {
  const ways = (name: string) => chordWays(name, 'guitar').map(w => w.guitar!.frets.map(f => f ?? 'x').join('-'));

  it('starts with the usual shape and moves up the neck', () => {
    expect(ways('C')).toEqual(['x-3-2-0-1-0', 'x-3-5-5-5-3', 'x-3-5-5-5-x', '8-10-10-9-8-8', 'x-x-10-9-8-8']);
    expect(ways('F').slice(0, 3)).toEqual(['1-3-3-2-1-1', 'x-x-3-2-1-1', 'x-x-3-5-6-5']);
    expect(ways('hello')).toEqual([]);
  });

  it('gives piano inversions and other places on the bass', () => {
    expect(chordWays('C', 'piano').map(w => w.piano)).toEqual([{left: 48, right: [60, 64, 67]}, {left: 48, right: [64, 67, 72]}, {left: 48, right: [55, 60, 64]}]);
    expect(chordWays('D', 'bass').map(({bass}) => [bass.string, bass.fret, bass.midi])).toEqual([[1, 5, 38], [2, 0, 38], [3, 7, 50]]);
  });

  it('has only right notes that a hand can reach, for every chord and instrument', () => {
    const roots = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
    const types = [...new Set([...Object.keys(SLIDING_SHAPES), ...Object.keys(MORE_SHAPES), '11', '13', 'm11', '7#5', '7b9', '7#9', '6/9', 'mM7', 'madd9', 'maj7#11'])];
    const names = roots.flatMap(r => [...types.map(t => r + t), ...roots.filter(b => b !== r).flatMap(b => [`${r}/${b}`, `${r}m/${b}`])]);
    const problems: string[] = [];
    for (const name of names) for (const instrument of ['guitar', 'piano', 'bass'] as const) {
      const usual = chordGuide(name)!, all = chordWays(name, instrument);
      const chord = pitches(notesFor(usual, 'piano')), bass = usual.piano.left % 12;
      if (all[0] !== usual || new Set(all.map(w => notesFor(w, instrument).join() + JSON.stringify(w[instrument]))).size !== all.length) problems.push(name + ' ' + instrument);
      for (const way of all) {
        const notes = notesFor(way, instrument), right = way.piano.right, pressed = way.guitar!.frets.filter((f): f is number => !!f);
        const reach = instrument === 'piano' ? right.length <= 5 && right.at(-1)! - right[0] <= 14 && right[0] > way.piano.left
          : instrument === 'bass' ? way.bass.fret <= 7 : Math.max(...pressed) <= 12 && Math.max(...pressed) - Math.min(...pressed) <= 3;
        if (!reach || notes[0] % 12 !== bass || notes.some(n => !chord.includes(n % 12)) || (instrument === 'piano' && pitches(notes).length !== chord.length)) problems.push(name + ' ' + instrument + ' ' + notes);
      }
    }
    expect(names.length).toBeGreaterThan(500);
    expect(problems).toEqual([]);
  });

  it('has at least three guitar shapes for the chords songs use most', () => {
    const few = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'].flatMap(r => ['', 'm', '7', 'm7', 'maj7', 'sus2', 'sus4', 'add9'].map(t => r + t)).filter(n => ways(n).length < 3);
    expect(few).toEqual([]);
  });
});
