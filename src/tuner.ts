import {noteAt} from './pitch';

/** Strings are note numbers (69 is A at 440 Hz) in the order they sit on the instrument. */
export type Tuning = {id: string; name: string; strings: number[]};

/** The usual tuning of each instrument. "Any other" has no strings, so it goes to the nearest note. */
export const TUNINGS: Tuning[] = [
  {id: 'guitar', name: 'Guitar', strings: [40, 45, 50, 55, 59, 64]},
  {id: 'bass', name: 'Bass', strings: [28, 33, 38, 43]},
  {id: 'bass5', name: '5-string bass', strings: [23, 28, 33, 38, 43]},
  {id: 'ukulele', name: 'Ukulele', strings: [67, 60, 64, 69]},
  {id: 'violin', name: 'Violin or mandolin', strings: [55, 62, 69, 76]},
  {id: 'any', name: 'Any other', strings: []},
];

const pitchOf = (note: number) => 440 * 2 ** ((note - 69) / 12);

/** The lowest pitch to listen for, to pass to listen(). It is a little under the lowest string, which keeps out the hum of mains power. */
export const lowestFor = (strings: number[]) => Math.max(28, strings.length ? pitchOf(Math.min(...strings) - 5) : 0);

/** The name of a string, such as E, for its button. */
export const stringName = (note: number) => noteAt(pitchOf(note)).name;

/**
 * What to do next. cents is how far off it is, and can be large when a string is very loose.
 * string is the place of the string in the list, or null for "Any other".
 */
export type TunerReading = {string: number | null; name: string; octave: number; cents: number; tune: 'low' | 'good' | 'high'};

/** Compares a heard pitch with the chosen string, or with the nearest one when none is chosen. Within 5 cents is in tune. */
export function readTuner(hz: number, strings: number[], chosen: number | null = null): TunerReading {
  const heard = 69 + 12 * Math.log2(hz / 440);
  const nearest = strings.reduce((best, note, i) => Math.abs(note - heard) < Math.abs(strings[best] - heard) ? i : best, 0);
  const string = strings.length ? chosen ?? nearest : null;
  const target = string === null ? Math.round(heard) : strings[string];
  const cents = Math.round((heard - target) * 100) + 0; // + 0 turns -0 into 0
  const {name, octave} = noteAt(pitchOf(target));
  return {string, name, octave, cents, tune: cents < -5 ? 'low' : cents > 5 ? 'high' : 'good'};
}

/**
 * Says when to play the in-tune sound: true once, after a string has stayed in tune for about half a second.
 * It is ready again after another string, or after this one goes clearly out of tune. Give it every reading, and null for silence.
 */
export function inTuneSignal() {
  let held = 0, last = '', done = '';
  return (reading: TunerReading | null): boolean => {
    if (!reading) {
      held = 0;
      return false;
    }
    const note = reading.name + reading.octave;
    if (reading.tune !== 'good' || note !== last) held = 0;
    last = note;
    if (Math.abs(reading.cents) > 10 || note !== done) done = '';
    if (reading.tune !== 'good' || ++held < 8 || done) return false;
    done = note;
    return true;
  };
}
