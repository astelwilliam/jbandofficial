import {describe, expect, it} from 'vitest';
import {findPitch} from './pitch';
import {TUNINGS, inTuneSignal, lowestFor, readTuner, stringName} from './tuner';

const pitchOf = (note: number, cents = 0) => 440 * 2 ** ((note - 69 + cents / 100) / 12);
const strings = (id: string) => TUNINGS.find(t => t.id === id)!.strings;

/** A string as a phone hears it: strong overtones and hardly any low end. */
function plucked(hz: number, rate: number) {
  return Float32Array.from({length: 4096}, (_, i) => {
    let value = 0;
    for (let n = 1; n <= 10; n++) value += Math.sin(2 * Math.PI * n * hz * i / rate + n * 1.7) / n * Math.min(1, (n * hz / 200) ** 2);
    return value * 0.2;
  });
}

describe('the strings of each instrument', () => {
  it.each([['guitar', 'E A D G B E'], ['bass', 'E A D G'], ['bass5', 'B E A D G'], ['ukulele', 'G C E A'], ['violin', 'G D A E'], ['any', '']])(
    '%s is %s', (id, names) => expect(strings(id).map(stringName).join(' ')).toBe(names));
  it('uses the right height, so a guitar and a bass E are not mixed up', () => {
    expect(readTuner(82.41, strings('guitar'))).toEqual({string: 0, name: 'E', octave: 2, cents: 0, tune: 'good'});
    expect(readTuner(41.2, strings('bass'))).toEqual({string: 0, name: 'E', octave: 1, cents: 0, tune: 'good'});
    expect(readTuner(30.87, strings('bass5'))).toMatchObject({string: 0, name: 'B', octave: 0, tune: 'good'});
  });
});

describe('what to do next', () => {
  it.each([[-30, 'low'], [-6, 'low'], [-5, 'good'], [0, 'good'], [5, 'good'], [6, 'high'], [30, 'high']])('%i cents off is %s', (cents, tune) => {
    for (const {strings} of TUNINGS) strings.forEach((note, string) =>
      expect(readTuner(pitchOf(note, cents), strings)).toMatchObject({string, cents, tune}));
  });
  it('sticks to a chosen string, also when it is very loose', () => {
    expect(readTuner(146.83, strings('guitar'))).toMatchObject({string: 2, name: 'D', tune: 'good'});
    expect(readTuner(146.83, strings('guitar'), 3)).toEqual({string: 3, name: 'G', octave: 3, cents: -500, tune: 'low'});
  });
  it('goes to the nearest note for any other instrument', () => {
    expect(readTuner(445, [])).toEqual({string: null, name: 'A', octave: 4, cents: 20, tune: 'high'});
    expect(readTuner(261.63, [])).toMatchObject({string: null, name: 'C', octave: 4, tune: 'good'});
  });
});

describe('hearing real strings', () => {
  it.each(TUNINGS.filter(t => t.strings.length))('hears every string of $name within 2 cents, in and out of tune', ({strings}) => {
    for (const rate of [44100, 48000]) strings.forEach((note, string) => {
      for (const off of [-40, 0, 40]) {
        const hz = pitchOf(note, off), heard = findPitch(plucked(hz, rate), rate, lowestFor(strings))!;
        expect(Math.abs(1200 * Math.log2(heard / hz))).toBeLessThan(2);
        expect(readTuner(heard, strings).string).toBe(string);
      }
    });
  });
  it('does not take mains hum for a guitar string', () => {
    const hum = Float32Array.from({length: 4096}, (_, i) => Math.sin(2 * Math.PI * 50 * i / 44100) * 0.05);
    expect(findPitch(hum, 44100, lowestFor(strings('guitar')))).toBeNull();
  });
});

describe('when to play the in-tune sound', () => {
  const play = (steps: [note: number | null, cents: number, times: number][]) => {
    const signal = inTuneSignal();
    return steps.map(([note, cents, times]) => Array.from({length: times}, () =>
      signal(note === null ? null : readTuner(pitchOf(note, cents), strings('guitar')))).filter(Boolean).length);
  };
  it('plays once when a string stays in tune, not for a quick pass', () => {
    expect(play([[40, -30, 20], [40, 0, 7], [40, 20, 5], [40, 2, 100]])).toEqual([0, 0, 0, 1]);
  });
  it('does not repeat when the string fades, is played again or wobbles a little', () => {
    expect(play([[40, 0, 20], [null, 0, 20], [40, 0, 20], [40, 7, 5], [40, 0, 20]])).toEqual([1, 0, 0, 0, 0]);
  });
  it('plays again for the next string, and after going out of tune', () => {
    expect(play([[40, 0, 20], [45, 0, 20], [45, -25, 5], [45, 0, 20], [40, 0, 20]])).toEqual([1, 1, 0, 1, 1]);
  });
});
