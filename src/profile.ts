import {chordLabel, isPlayingNote, type Line} from './music';

export type Profile = 'vocal' | 'guitar' | 'piano' | 'bass' | 'drums';

/** What each player sees. Singers and drummers get the words and sections without chords, tabs, strumming or the capo. */
export const PROFILES: {id: Profile; name: string; chords: boolean}[] = [
  {id: 'vocal', name: 'Vocal', chords: false},
  {id: 'guitar', name: 'Guitar', chords: true},
  {id: 'piano', name: 'Piano', chords: true},
  {id: 'bass', name: 'Bass', chords: true},
  {id: 'drums', name: 'Drums', chords: false},
];

/** The instrument saved on this phone, or null if none was chosen. Then the app shows everything, as before. */
export function readProfile(saved: string | null): Profile | null {
  return PROFILES.find(p => p.id === saved)?.id ?? null;
}

/** The lines of a song that this player sees. */
export function linesFor(lines: Line[], profile: Profile | null): Line[] {
  const hidden = PROFILES.find(p => p.id === profile)?.chords === false;
  if (!hidden) return lines;
  return lines.flatMap((l): Line[] => {
    if (l.kind === 'lyrics' && isPlayingNote(l.text)) return [];
    if (l.kind !== 'chords') return [l];
    const name = chordLabel(l.text);
    return name ? [{kind: 'section', text: name}] : [];
  });
}
