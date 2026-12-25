import {KEYS, usesFlats} from './music';

/** What was heard in a recording. It is a first draft for the band to correct, not a finished chart. */
export type HeardSong = {key: string; tempo: number; beatsPerBar: number; bars: string[]};

/** Recordings are listened to at this many samples a second. It keeps everything up to 5 kHz, which is enough for chords. */
export const RATE = 11025;
const BEAT_STEP = 128, CHORD_STEP = 1024;
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
/** The six common chords of a major key as half steps from the key note, with how much each says about the key. */
const FAMILY: [step: number, minor: boolean, weight: number][] = [[0, false, 1.2], [2, true, 0.8], [4, true, 0.7], [5, false, 1], [7, false, 1], [9, true, 1]];

/** Loudness of each frequency in a stretch of sound (a radix-2 fast Fourier transform). */
function spectrum(size: number) {
  const window = Float64Array.from({length: size}, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / size));
  const cos = Float64Array.from({length: size / 2}, (_, i) => Math.cos(2 * Math.PI * i / size));
  const sin = Float64Array.from({length: size / 2}, (_, i) => -Math.sin(2 * Math.PI * i / size));
  const order = new Uint32Array(size);
  for (let i = 1; i < size; i++) order[i] = (order[i >> 1] >> 1) | (i & 1 ? size >> 1 : 0);
  const re = new Float64Array(size), im = new Float64Array(size), out = new Float64Array(size / 2);
  return (sound: Float32Array, start: number) => {
    for (let i = 0; i < size; i++) {
      re[order[i]] = (sound[start + i] ?? 0) * window[i];
      im[i] = 0;
    }
    for (let half = 1; half < size; half *= 2) {
      const step = size / half / 2;
      for (let i = 0; i < size; i += half * 2) for (let j = 0; j < half; j++) {
        const a = i + j, b = a + half, c = cos[j * step], s = sin[j * step];
        const x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
        re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
      }
    }
    for (let i = 0; i < out.length; i++) out[i] = Math.hypot(re[i], im[i]);
    return out;
  };
}

/** Chords are numbered 0-11 for major and 12-23 for minor. -1 is no chord. */
const chordName = (chord: number, flats: boolean) => chord < 0 ? 'N.C.' : (flats ? FLATS : SHARPS)[chord % 12] + (chord > 11 ? 'm' : '');

/** The major key that best fits a list of chords. A song in A minor gives C, because the app lists major keys only. */
export function keyOfChords(chords: number[]): number {
  const count = new Array<number>(24).fill(0);
  const heard = chords.filter(c => c >= 0);
  for (const c of heard) count[c]++;
  // Songs usually start or end on their home chord, so that counts extra.
  const home = (chord: number, key: number) => chord === key || chord === (key + 9) % 12 + 12 ? 0.15 * heard.length : 0;
  const fit = KEYS.map((_, key) => home(heard[0], key) + home(heard[heard.length - 1], key)
    + FAMILY.reduce((sum, [step, minor, weight]) => sum + weight * count[(key + step) % 12 + (minor ? 12 : 0)], 0));
  return fit.indexOf(Math.max(...fit));
}

/** Finds the beats: where they are, in steps of BEAT_STEP samples. */
function findBeats(hits: Float32Array): number[] {
  const perSecond = RATE / BEAT_STEP;
  const shortest = Math.round(perSecond * 60 / 180), longest = Math.round(perSecond * 60 / 50);
  let period = shortest, best = -Infinity;
  const echo = (lag: number) => {
    let sum = 0;
    for (let i = lag; i < hits.length; i++) sum += hits[i] * hits[i - lag];
    return sum / (hits.length - lag);
  };
  for (let lag = shortest; lag <= longest; lag++) {
    // Most songs are near 100 beats a minute, so prefer that over half or double the speed.
    const usual = Math.exp(-0.5 * (Math.log2(60 * perSecond / lag / 100) / 1.2) ** 2);
    const score = usual * (echo(lag) + 0.5 * echo(lag * 2));
    if (score > best) { best = score; period = lag; }
  }
  const score = new Float32Array(hits.length), from = new Int32Array(hits.length).fill(-1);
  for (let i = 0; i < hits.length; i++) {
    let top = 0;
    for (let j = Math.max(0, i - period * 2); j <= i - Math.round(period / 2); j++) {
      const value = score[j] - 100 * Math.log((i - j) / period) ** 2;
      if (value > top) { top = value; from[i] = j; }
    }
    score[i] = hits[i] + top;
  }
  let at = score.length - 1;
  for (let i = Math.max(0, score.length - period); i < score.length; i++) if (score[i] > score[at]) at = i;
  const beats: number[] = [];
  for (; at >= 0; at = from[at]) beats.unshift(at);
  return beats;
}

/** Listens to one channel of sound at RATE and works out the key, speed and chords. */
export async function hearSong(sound: Float32Array, onProgress: (part: number) => void = () => {}): Promise<HeardSong> {
  let rested = performance.now();
  // Lets the screen redraw now and then, so the app does not look frozen.
  const rest = async (part: number) => {
    if (performance.now() - rested < 40) return;
    onProgress(part);
    await new Promise(done => setTimeout(done));
    rested = performance.now();
  };

  // 1. Hits: moments when the sound gets louder, such as drums and strums.
  const short = spectrum(1024), frames = Math.floor(sound.length / BEAT_STEP);
  const rise = new Float32Array(frames);
  let previous = new Float64Array(512);
  for (let f = 0; f < frames; f++) {
    const now = short(sound, f * BEAT_STEP - 512).map(v => Math.log1p(v * 10));
    for (let i = 1; i < 512; i++) rise[f] += Math.max(0, now[i] - previous[i]);
    previous = now;
    if (f % 64 === 0) await rest(0.5 * f / frames);
  }
  const around = Math.round(RATE / BEAT_STEP / 2), hits = new Float32Array(frames);
  let spread = 0;
  for (let f = 0; f < frames; f++) {
    let sum = 0, n = 0;
    for (let i = Math.max(0, f - around); i <= Math.min(frames - 1, f + around); i++, n++) sum += rise[i];
    hits[f] = Math.max(0, rise[f] - sum / n);
    spread += hits[f] ** 2;
  }
  spread = Math.sqrt(spread / frames) || 1;
  const beats = findBeats(hits.map(v => v / spread));
  if (beats.length < 8) throw Error('No steady beat was found in this recording.');

  // 2. Notes: how strong each of the 12 notes is, for the whole sound and for the bass.
  const long = spectrum(4096), chordFrames = Math.floor(sound.length / CHORD_STEP);
  const peaks: {pitch: number; power: number}[][] = [], loud: number[] = [];
  let sideways = 0, upright = 0;
  for (let f = 0; f < chordFrames; f++) {
    const s = long(sound, f * CHORD_STEP - 2048), found: {pitch: number; power: number}[] = [];
    let energy = 0;
    for (let i = 20; i < 780; i++) {
      energy += s[i];
      if (s[i] <= s[i - 1] || s[i] < s[i + 1]) continue;
      const bend = s[i - 1] - 2 * s[i] + s[i + 1];
      const hz = (i + (bend ? (s[i - 1] - s[i + 1]) / (2 * bend) : 0)) * RATE / 4096;
      const pitch = 69 + 12 * Math.log2(hz / 440), power = Math.sqrt(s[i]);
      found.push({pitch, power});
      sideways += power * Math.sin(2 * Math.PI * pitch);
      upright += power * Math.cos(2 * Math.PI * pitch);
    }
    peaks.push(found);
    loud.push(energy);
    if (f % 16 === 0) await rest(0.5 + 0.4 * f / chordFrames);
  }
  // Old recordings and guitars are often a little sharp or flat as a whole.
  const tuning = Math.atan2(sideways, upright) / (2 * Math.PI);
  const quiet = [...loud].sort((a, b) => b - a)[Math.floor(loud.length / 10)] * 0.05;

  // 3. How well each chord fits each beat.
  const fits = beats.slice(0, -1).map((beat, b) => {
    const first = Math.round(beat * BEAT_STEP / CHORD_STEP), last = Math.max(first + 1, Math.round(beats[b + 1] * BEAT_STEP / CHORD_STEP));
    // The middle of the beat, because the note before can still ring at its start.
    if (!(loud[(first + last) >> 1] >= quiet)) return null;
    const notes = new Float64Array(12), bass = new Float64Array(12);
    for (let f = first; f < Math.min(last, chordFrames); f++) {
      for (const {pitch, power} of peaks[f]) {
        const near = Math.round(pitch - tuning), off = pitch - tuning - near;
        const weight = power * Math.exp(-0.5 * (off / 0.2) ** 2);
        notes[near % 12] += weight;
        if (near < 52) bass[near % 12] += weight;
      }
    }
    const length = Math.hypot(...notes) || 1, deepest = Math.max(...bass) || 1;
    return Array.from({length: 24}, (_, chord) => {
      const root = chord % 12, third = (root + (chord > 11 ? 3 : 4)) % 12, fifth = (root + 7) % 12;
      return (notes[root] + notes[third] + notes[fifth]) / (length * Math.sqrt(3)) + 0.12 * bass[root] / deepest;
    });
  });

  // 4. The most likely run of chords. Chords rarely change on every beat and mostly belong to the key.
  const follow = (key: number | null) => {
    const bonus = Array.from({length: 24}, (_, c) => key !== null && FAMILY.some(([step, minor]) => (key + step) % 12 + (minor ? 12 : 0) === c) ? 0.08 : 0);
    let totals = new Array<number>(24).fill(0);
    const steps: number[][] = [];
    for (const fit of fits) {
      const top = totals.indexOf(Math.max(...totals));
      const came = totals.map((t, c) => t >= totals[top] - 0.25 ? c : top);
      totals = came.map((c, now) => totals[c] - (c === now ? 0 : 0.25) + (fit ? fit[now] + bonus[now] : 0));
      steps.push(came);
    }
    let chord = totals.indexOf(Math.max(...totals));
    const path = new Array<number>(fits.length);
    for (let b = fits.length - 1; b >= 0; b--) {
      path[b] = fits[b] ? chord : -1;
      chord = steps[b][chord];
    }
    return path;
  };
  const key = keyOfChords(follow(null)), path = follow(key);

  // 5. Bars: start them where the chords change most often.
  const changes = path.flatMap((c, b) => b > 0 && c !== path[b - 1] ? [b] : []);
  let beatsPerBar = 4, start = 0, bestBar = -Infinity;
  for (const size of [4, 3]) for (let phase = 0; phase < size; phase++) {
    const share = changes.filter(b => b % size === phase).length / (changes.length || 1);
    const score = (share - 1 / size) / (1 - 1 / size) - (size === 3 ? 0.15 : 0);
    if (score > bestBar) { bestBar = score; beatsPerBar = size; start = phase; }
  }
  const flats = usesFlats(KEYS[key]), bars: string[] = [];
  const most = (part: number[]) => [...part].sort((a, b) => part.filter(x => x === b).length - part.filter(x => x === a).length)[0];
  for (let b = start ? start - beatsPerBar : 0; b < path.length; b += beatsPerBar) {
    const beat = (from: number, to: number) => path.slice(Math.max(0, b + from), Math.max(0, b + to));
    const halves = beatsPerBar === 4 ? [beat(0, 2), beat(2, 4)] : [beat(0, 3)];
    const names = halves.filter(h => h.length).map(h => chordName(most(h), flats));
    bars.push(names.filter((n, i) => n !== names[i - 1]).join(' '));
  }
  while (bars[0] === 'N.C.') bars.shift();
  while (bars.at(-1) === 'N.C.') bars.pop();
  if (!bars.length) throw Error('No chords were found in this recording.');
  onProgress(1);
  const tempo = Math.round(60 * RATE / BEAT_STEP * (beats.length - 1) / (beats.at(-1)! - beats[0]));
  return {key: KEYS[key], tempo, beatsPerBar, bars};
}
