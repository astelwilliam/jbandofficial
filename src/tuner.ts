import {noteAt} from './pitch';

/**
 * Strings are note numbers (69 is A at 440 Hz) in the order they sit on the instrument.
 * oneSide is for a head with every peg on the same side.
 */
export type Tuning = {id: string; name: string; strings: number[]; oneSide?: boolean};

/** The usual tuning of each instrument. "Any other" has no strings, so it goes to the nearest note. */
export const TUNINGS: Tuning[] = [
  {id: 'guitar', name: 'Guitar', strings: [40, 45, 50, 55, 59, 64]},
  {id: 'electric', name: 'Electric guitar', strings: [40, 45, 50, 55, 59, 64], oneSide: true},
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

/** Compares a heard pitch with the chosen string, or with the nearest one when none is chosen. Within slack cents is in tune. */
export function readTuner(hz: number, strings: number[], chosen: number | null = null, slack = 5): TunerReading {
  const heard = 69 + 12 * Math.log2(hz / 440);
  const nearest = strings.reduce((best, note, i) => Math.abs(note - heard) < Math.abs(strings[best] - heard) ? i : best, 0);
  const string = strings.length ? chosen ?? nearest : null;
  const target = string === null ? Math.round(heard) : strings[string];
  const cents = Math.round((heard - target) * 100) + 0; // + 0 turns -0 into 0
  const {name, octave} = noteAt(pitchOf(target));
  return {string, name, octave, cents, tune: cents < -slack ? 'low' : cents > slack ? 'high' : 'good'};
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

/** A heard pitch, and how many cents off still counts as in tune. Pass both to readTuner(). */
export type StringPitch = {hz: number; slack: number};

/**
 * Follows one string while it rings. Give it every pitch, and null for silence.
 * A fading low string leaves its octave ringing, which looks like another string that is too high. No two strings
 * of these instruments are an octave apart, so an octave above anything heard in the last half second is still the same string.
 * Once in tune, a string may drift 8 cents instead of 5, and one or two odd readings are skipped, so the answer does not flicker.
 */
export function followString() {
  let recent: (number | null)[] = [], good: StringPitch | null = null, odd = 0;
  return (hz: number | null, strings: number[], chosen: number | null = null): StringPitch | null => {
    const heard = hz;
    if (heard !== null && strings.length && recent.some(r => r !== null && Math.abs(1200 * Math.log2(heard / r) - 1200) < 50)) hz = heard / 2;
    recent = [...recent, hz].slice(-8);
    const pitch = hz === null ? null : {hz, slack: good ? 8 : 5};
    if (pitch && readTuner(pitch.hz, strings, chosen, pitch.slack).tune === 'good') {
      odd = 0;
      return good = pitch;
    }
    if (pitch && good && ++odd <= 2) return good;
    good = null;
    odd = 0;
    return pitch;
  };
}
