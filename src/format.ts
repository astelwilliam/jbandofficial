import type {Item} from './types';

export const keyOpts = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'];

const timeZone = 'Asia/Kolkata';

/** Date and time as shown on screen, in India time. */
export const dt = (s: string) =>
  new Intl.DateTimeFormat('en-IN', {timeZone, dateStyle: 'medium', timeStyle: 'short'}).format(new Date(s));

/** YYYY-MM-DD in India time. */
export const localDate = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', {timeZone, year: 'numeric', month: '2-digit', day: '2-digit'}).format(d);

/** Value for a datetime-local input, in India time. */
export const inputDate = (s: string) =>
  new Intl.DateTimeFormat('sv-SE', {timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false})
    .format(new Date(s))
    .replace(' ', 'T');

export const emptySong = () => ({
  id: '', revision: 0, title: '', artist: '', original_key: 'C', tempo: '',
  versionId: '', versionRevision: 0, versionName: 'Original', versionKey: 'C', content: '', raw_import: '', links: [] as string[],
});

export const emptyProgram = () => ({
  id: '', revision: 0, title: '', starts: localDate(new Date()) + 'T18:00', location: '', notes: '', items: [] as Item[],
});
