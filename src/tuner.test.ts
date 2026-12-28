import {describe, expect, it} from 'vitest';
import {findPitch, steadyPitch} from './pitch';
import {TUNINGS, followString, inTuneSignal, lowestFor, readTuner, stringName} from './tuner';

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

describe('following one string', () => {
  /** A string whose odd overtones die away first, so only its octave is left at the end. */
  function fading(note: number, lowest: number, follow: ReturnType<typeof followString> | null, list: number[]) {
    const rate = 48000, hz = pitchOf(note), steady = steadyPitch(), names: string[] = [];
    for (let start = 0; start < rate * 2.5; start += 3168) {
      const sound = Float32Array.from({length: 4096}, (_, i) => {
        const t = (start + i) / rate;
        let value = 0;
        for (let n = 1; n <= 8; n++) value += Math.sin(2 * Math.PI * n * hz * t + n) / n * 0.3 * Math.exp(-t * (n % 2 ? 6 : 0.8));
        return value;
      });
      const heard = steady(findPitch(sound, rate, lowest));
      const pitch = follow ? follow(heard, list) : heard && {hz: heard, slack: 5};
      if (pitch) names.push(readTuner(pitch.hz, list, null, pitch.slack).name + readTuner(pitch.hz, list, null, pitch.slack).tune);
    }
    return [...new Set(names)];
  }
  it('shows the mistake without it: a fading low E turns into a D that is too high', () => {
    expect(fading(40, lowestFor(strings('guitar')), null, strings('guitar'))).toEqual(['Egood', 'Dhigh']);
  });
  it.each(TUNINGS.filter(t => t.strings.length))('stays on every fading string of $name', ({strings: list}) => {
    for (const note of list) expect(fading(note, lowestFor(list), followString(), list)).toEqual([stringName(note) + 'good']);
  });
  it('has no two strings an octave apart, so a jump of an octave is never the next string', () => {
    for (const {strings: list} of TUNINGS) for (const a of list) expect(list).not.toContain(a + 12);
  });
  const names = (notes: (number | null)[], list = strings('guitar')) => {
    const follow = followString();
    return notes.map(n => { const p = follow(n === null ? null : pitchOf(n), list); return p && readTuner(p.hz, list, null, p.slack).name + Math.round(69 + 12 * Math.log2(p.hz / 440)); });
  };
  it('still goes to the next string, and hears a slack string being tightened', () => {
    expect(names([40, 45, 50, 55, 59, 64, 40, 59, 40, 64])).toEqual(['E40', 'A45', 'D50', 'G55', 'B59', 'E64', 'E40', 'B59', 'E40', 'E64']);
    expect(names([40, 47, 47, 47])).toEqual(['E40', 'E40', 'E40', 'A47']);
    expect(names([57, 57.5, 58, 58.5, 59]).at(0)).toBe('G57');
  });
  it('remembers the string through a short gap, not a long one', () => {
    expect(names([40, null, 52]).at(-1)).toBe('E40');
    expect(names([40, ...Array(9).fill(null), 52]).at(-1)).toBe('D52');
  });
  it('is not thrown off by one odd reading during the change', () => {
    for (const odd of [40.7, 39.2, 43, 47, 51]) expect(names([40, 40, odd, 52, 52, ...Array(30).fill(52)]).at(-1)).toBe('E40');
  });
  it('leaves octaves alone for any other instrument', () => expect(names([60, 72], [])).toEqual(['C60', 'C72']));
  it('does not flicker at the edge', () => {
    const follow = followString(), list = strings('guitar');
    const tune = (cents: number) => { const p = follow(pitchOf(55, cents), list)!; return readTuner(p.hz, list, null, p.slack).tune; };
    expect([-7, -5, -6, -4, -7, -5, -8].map(tune)).toEqual(['low', 'good', 'good', 'good', 'good', 'good', 'good']);
    expect([-9, -7, 40, 1].map(tune)).toEqual(['good', 'good', 'good', 'good']);
    expect([-9, -9, -9, -7, -5].map(tune)).toEqual(['good', 'good', 'low', 'low', 'good']);
  });
});

describe('electric guitar', () => {
  it('has the same strings as a guitar, with every peg on one side', () => {
    const [guitar, electric] = ['guitar', 'electric'].map(id => TUNINGS.find(t => t.id === id)!);
    expect(electric.strings).toEqual(guitar.strings);
    expect([guitar.oneSide, electric.oneSide]).toEqual([undefined, true]);
  });
});
