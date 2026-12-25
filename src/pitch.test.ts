import {describe, expect, it} from 'vitest';
import {findPitch, noteAt, steadyPitch} from './pitch';

/** A made-up voice: a note with overtones, and optional hiss. */
function voice(hz: number, hiss = 0, rate = 44100) {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647 * 2 - 1;
  return Float32Array.from({length: 4096}, (_, i) => {
    let value = 0;
    for (let n = 1; n <= 8; n++) value += Math.sin(2 * Math.PI * n * hz * i / rate + n) / n;
    return value * 0.1 + random() * hiss;
  });
}

describe('note names', () => {
  it.each([[440, 'A', 4, 0, 'good'], [261.63, 'C', 4, 0, 'good'], [82.41, 'E', 2, 0, 'good'], [41.2, 'E', 1, 0, 'good'], [445, 'A', 4, 20, 'high'], [432, 'A', 4, -32, 'low']])(
    '%d Hz is %s%i', (hz, name, octave, cents, tune) => expect(noteAt(hz)).toEqual({name, octave, hz, cents, tune}));
  it('uses flats when the song does', () => {
    expect(noteAt(466.16).name).toBe('A#');
    expect(noteAt(466.16, true).name).toBe('Bb');
  });
});

describe('finding the pitch', () => {
  it.each([41.2, 55, 82.41, 110, 146.83, 196, 246.94, 329.63, 440, 659.26, 987.77])('hears %d Hz within 5 cents, also with hiss', hz => {
    for (const rate of [44100, 48000]) for (const hiss of [0, 0.02]) {
      const heard = findPitch(voice(hz, hiss, rate), rate);
      expect(Math.abs(1200 * Math.log2(heard! / hz))).toBeLessThan(5);
    }
  });
  it('hears nothing in silence, very quiet sound or plain noise', () => {
    expect(findPitch(new Float32Array(4096), 44100)).toBeNull();
    expect(findPitch(voice(220).map(v => v * 0.01), 44100)).toBeNull();
    const quiet = voice(220), noisy = voice(220, 1);
    expect(findPitch(noisy.map((v, i) => v - quiet[i]), 44100)).toBeNull();
  });
});

describe('steady reading', () => {
  it('ignores a single jump and clears after silence', () => {
    const steady = steadyPitch();
    expect([220, 221, 440, 220, 219, null, null, null].map(steady)).toEqual([null, null, 221, 221, 220, 221, 220, null]);
  });
});
