import {describe, expect, it} from 'vitest';
import {parsePaste} from './music';
import {PROFILES, linesFor, readProfile} from './profile';

const song = parsePaste('[Verse 1]\nG    D\nMorning light\n\n[Chorus]\nEm C\nഎന്റെ ഗാനം').lines;
const text = (profile: Parameters<typeof linesFor>[1]) => linesFor(song, profile).map(l => l.text);

describe('instrument profiles', () => {
  it('remembers only instruments the app knows', () => {
    for (const p of PROFILES) expect(readProfile(p.id)).toBe(p.id);
    for (const saved of [null, '', 'Guitar', 'violin', 'null', '__proto__']) expect(readProfile(saved)).toBeNull();
  });
  it('hides chord lines from singers and drummers, and keeps words, sections and gaps', () => {
    for (const p of ['vocal', 'drums'] as const) expect(text(p)).toEqual(['[Verse 1]', 'Morning light', '', '[Chorus]', 'എന്റെ ഗാനം']);
  });
  it.each([['Intro: G C D Em', 'Intro'], ['Verse 1: G  D/F#', 'Verse 1'], ['[Chorus] | G | C |', '[Chorus]'], ['Pre-Chorus - Am F x2', 'Pre-Chorus']])('leaves only the section name of "%s"', (line, name) => {
    for (const p of ['vocal', 'drums'] as const) expect(linesFor(parsePaste(line).lines, p)).toEqual([{kind: 'section', text: name}]);
  });
  it('shows the whole song to everyone else, and when nothing is chosen', () => {
    for (const p of ['guitar', 'piano', 'bass', null] as const) expect(linesFor(song, p)).toEqual(song);
  });
});
