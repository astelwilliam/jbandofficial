import {describe, expect, it} from 'vitest';
import {RATE, hearSong, keyOfChords} from './listenChords';

/** A made-up band: a bass note, a strummed chord and a click on every beat. */
function play(chords: number[][], bpm: number, beatsPerBar = 4) {
  const beat = Math.round(RATE * 60 / bpm), sound = new Float32Array(chords.length * beatsPerBar * beat + RATE);
  chords.forEach((chord, bar) => {
    for (let b = 0; b < beatsPerBar; b++) for (const note of [chord[0] - 12, ...chord]) for (let n = 1; n <= 4; n++) {
      const start = (bar * beatsPerBar + b) * beat, step = 2 * Math.PI * n * 440 * 2 ** ((note - 69) / 12) / RATE;
      for (let i = 0; i < beat; i++) sound[start + i] += 0.08 / n * Math.sin(step * i) * Math.exp(-3 * i / RATE);
    }
  });
  return sound;
}
const C = [48, 52, 55], G = [43, 47, 50], Am = [45, 48, 52], F = [41, 45, 48], Bb = [46, 50, 53], Dm = [50, 53, 57];

describe('listening to a recording', () => {
  it('finds the key, speed and chords', async () => {
    const heard = await hearSong(play([C, G, Am, F, C, G, Am, F, C, G, F, C], 100));
    expect(heard.key).toBe('C');
    expect(Math.abs(heard.tempo - 100)).toBeLessThanOrEqual(2);
    expect(heard.beatsPerBar).toBe(4);
    expect(heard.bars).toEqual(['C', 'G', 'Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G', 'F', 'C']);
  });
  it('hears 3 beats in a bar, and writes flats in F', async () => {
    const heard = await hearSong(play([F, Bb, C, F, Dm, Bb, C, F, F, Bb, C, F], 110, 3));
    expect([heard.key, heard.beatsPerBar]).toEqual(['F', 3]);
    expect(heard.bars).toEqual(['F', 'Bb', 'C', 'F', 'Dm', 'Bb', 'C', 'F', 'F', 'Bb', 'C', 'F']);
  });
  it('says so when there is nothing to hear', async () => {
    await expect(hearSong(new Float32Array(RATE * 10))).rejects.toThrow('No steady beat');
    await expect(hearSong(new Float32Array(100))).rejects.toThrow('No steady beat');
  });
});

describe('the key of some chords', () => {
  it('uses the chords, and the first and last one', () => {
    expect(keyOfChords([7, 0, 2, 7])).toBe(7);        // G C D G
    expect(keyOfChords([0, 7, 21, 5])).toBe(0);       // C G Am F
    expect(keyOfChords([21, 5, 0, 7, 21])).toBe(0);   // Am F C G Am
  });
});
