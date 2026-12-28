import {STRINGS, type ChordGuide} from './chords';

export type Instrument = 'guitar' | 'piano' | 'bass';

/** The notes an instrument plays for a chord, lowest first, as MIDI numbers. */
export function notesFor(guide: ChordGuide, instrument: Instrument): number[] {
  if (instrument === 'bass') return [guide.bass.midi];
  if (instrument === 'piano') return [guide.piano.left, ...guide.piano.right];
  return guide.guitar?.frets.flatMap((fret, i) => fret === null ? [] : [STRINGS[i] + fret]) ?? [];
}

/** How each instrument sounds: overtone strength, brightness at the start and end, length in seconds and gap between strummed strings. */
const SOUND: Record<Instrument, {overtone: (n: number) => number; bright: number; dull: number; seconds: number; strum: number}> = {
  guitar: {overtone: n => Math.sin(n * Math.PI / 5) / n, bright: 9, dull: 1.5, seconds: 2.4, strum: 0.03},
  piano: {overtone: n => 1 / n ** 1.6, bright: 7, dull: 1.5, seconds: 2.8, strum: 0},
  // Phone speakers cannot play the lowest notes, so the bass needs strong overtones to be heard.
  bass: {overtone: n => 1 / n, bright: 24, dull: 8, seconds: 2.2, strum: 0},
};

/** Adds the notes to an audio context and returns the volume control for all of them. */
export function schedule(context: BaseAudioContext, notes: number[], instrument: Instrument): GainNode {
  const {overtone, bright, dull, seconds, strum} = SOUND[instrument];
  const wave = context.createPeriodicWave(new Float32Array(16), Float32Array.from({length: 16}, (_, n) => n && overtone(n)));
  const volume = context.createGain();
  volume.gain.value = 0.9 / Math.max(notes.length, 2);
  volume.connect(context.destination);
  notes.forEach((note, i) => {
    const pitch = 440 * 2 ** ((note - 69) / 12), start = context.currentTime + i * strum, end = start + seconds;
    const string = context.createOscillator(), tone = context.createBiquadFilter(), fade = context.createGain();
    string.setPeriodicWave(wave);
    string.frequency.value = pitch;
    tone.type = 'lowpass';
    tone.frequency.setValueAtTime(pitch * bright, start);
    tone.frequency.exponentialRampToValueAtTime(pitch * dull, end);
    fade.gain.setValueAtTime(0, start);
    fade.gain.linearRampToValueAtTime(1, start + 0.006);
    fade.gain.exponentialRampToValueAtTime(0.001, end);
    string.connect(tone).connect(fade).connect(volume);
    string.start(start);
    string.stop(end);
  });
  return volume;
}

let context: AudioContext | undefined;
let playing: GainNode | undefined;

/** Plays a chord now and stops the one before it. Call it from a tap: phones block sound that no tap started. */
export function playChord(guide: ChordGuide, instrument: Instrument) {
  context ??= new AudioContext();
  if (context.state !== 'running') void context.resume();
  playing?.gain.setTargetAtTime(0, context.currentTime, 0.02);
  playing = schedule(context, notesFor(guide, instrument), instrument);
}

/** Milliseconds the tuner should ignore the microphone after chime(), which would hear the chime itself. Bluetooth speakers play it up to half a second late. */
export const CHIME_HOLD = 1400;

/** Lets chime() play later. Call it from a tap: phones block sound that no tap started. */
export function readyChime() {
  context ??= new AudioContext();
  if (context.state !== 'running') void context.resume();
}

/** Two short high notes that mean "in tune". */
export function chime() {
  if (!context) return;
  for (const [pitch, after] of [[1319, 0], [1976, 0.11]]) {
    const start = context.currentTime + after, end = start + 0.28;
    const tone = context.createOscillator(), fade = context.createGain();
    tone.frequency.value = pitch;
    fade.gain.setValueAtTime(0, start);
    fade.gain.linearRampToValueAtTime(0.35, start + 0.01);
    fade.gain.exponentialRampToValueAtTime(0.001, end);
    tone.connect(fade).connect(context.destination);
    tone.start(start);
    tone.stop(end);
  }
}
