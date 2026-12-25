/** Lowest and highest pitch it listens for: just under a bass guitar's low E, and above any singer. */
const LOWEST = 38, HIGHEST = 1500;
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

/** A heard note. cents is how far off it is: -50 is halfway to the note below, 50 halfway to the note above. */
export type HeardNote = {name: string; octave: number; hz: number; cents: number; tune: 'low' | 'good' | 'high'};

/** The nearest note to a pitch. Within 10 cents counts as in tune. */
export function noteAt(hz: number, preferFlat = false): HeardNote {
  const exact = 69 + 12 * Math.log2(hz / 440), midi = Math.round(exact), cents = Math.round((exact - midi) * 100) + 0; // + 0 turns -0 into 0
  return {
    name: (preferFlat ? FLATS : SHARPS)[midi % 12],
    octave: Math.floor(midi / 12) - 1,
    hz,
    cents,
    tune: cents < -10 ? 'low' : cents > 10 ? 'high' : 'good',
  };
}

/**
 * The pitch of one voice or instrument in hertz, or null for silence and noise. It is for one note at a time:
 * a whole chord gives null or a note far below it.
 * This is the YIN method: slide the sound along itself and find the shortest shift where it matches.
 */
export function findPitch(sound: Float32Array, sampleRate: number, lowest = LOWEST): number | null {
  const longest = Math.min(Math.floor(sampleRate / lowest), Math.floor(sound.length / 2));
  const shortest = Math.floor(sampleRate / HIGHEST), size = sound.length - longest;
  let energy = 0;
  for (const value of sound) energy += value * value;
  if (Math.sqrt(energy / sound.length) < 0.005) return null;

  const difference = new Float32Array(longest + 1);
  let total = 0, best = 0;
  for (let shift = 1; shift <= longest; shift++) {
    let sum = 0;
    for (let i = 0; i < size; i++) {
      const change = sound[i] - sound[i + shift];
      sum += change * change;
    }
    total += sum;
    difference[shift] = total ? sum * shift / total : 1;
    if (shift < shortest) continue;
    if (difference[shift] <= 0.15) {
      if (!best || difference[shift] < difference[best]) best = shift;
    } else if (best) break;
  }
  if (!best || best === longest) return null;
  // The true low point is usually between two samples.
  const before = difference[best - 1], after = difference[best + 1];
  const bend = before - 2 * difference[best] + after;
  return sampleRate / (best + (bend ? (before - after) / (2 * bend) : 0));
}

/** Turns jumpy readings into a steady one: the middle of the last five, or null once most of them are silent. */
export function steadyPitch() {
  let recent: (number | null)[] = [];
  return (hz: number | null) => {
    recent = [...recent, hz].slice(-5);
    const heard = recent.filter((x): x is number => x !== null).sort((a, b) => a - b);
    return heard.length < 3 ? null : heard[Math.floor(heard.length / 2)];
  };
}

/**
 * Listens to the microphone and reports the pitch about 15 times a second, or null when no clear note is heard.
 * lowest is the lowest pitch to listen for, in hertz. Call it from a tap. The sound stays on the phone: nothing is recorded or sent. Call the returned function to stop.
 */
export async function listen(onPitch: (hz: number | null) => void, lowest = LOWEST): Promise<() => void> {
  if (!navigator.mediaDevices?.getUserMedia) throw Error('This browser cannot use the microphone.');
  // Phones clean up speech by default, which bends or mutes long notes.
  const audio = {echoCancellation: false, noiseSuppression: false, autoGainControl: false};
  const context = new AudioContext();
  let microphone: MediaStream;
  try {
    microphone = await navigator.mediaDevices.getUserMedia({audio});
    if (context.state !== 'running') await context.resume();
  } catch (e) {
    void context.close();
    const name = e instanceof Error ? e.name : '';
    throw Error(
      name === 'NotAllowedError' ? 'The microphone is blocked. Allow it for this site in your browser settings.'
        : name === 'NotFoundError' ? 'No microphone was found.'
          : 'The microphone could not be started. Close other apps that use it and try again.',
    );
  }
  const analyser = context.createAnalyser();
  analyser.fftSize = 4096;
  context.createMediaStreamSource(microphone).connect(analyser);
  const sound = new Float32Array(analyser.fftSize), steady = steadyPitch();
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(sound);
    onPitch(steady(findPitch(sound, context.sampleRate, lowest)));
  }, 66);
  return () => {
    clearInterval(timer);
    microphone.getTracks().forEach(track => track.stop());
    if (context.state !== 'closed') void context.close();
  };
}
