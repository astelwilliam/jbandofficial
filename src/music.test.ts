import {describe,it,expect} from 'vitest';
import {parsePaste,transposeChord,renderTransposed,semitones,hasTranspositionCollision,serializeParsed} from './music';

describe('transpose',()=>{
 it.each([['G',2,'A'],['Em',2,'F#m'],['C',2,'D'],['G/B',2,'A/C#'],['Cmaj7',2,'Dmaj7'],['Dsus4',-2,'Csus4'],['Fdim',2,'Gdim'],['Bb',2,'C'],['F#m7',1,'Gm7'],['C/E',-1,'B/D#']])('%s by %i → %s',(c,n,want)=>expect(transposeChord(c,n)).toBe(want));
 it('preserves originals and leaves unknown tokens alone',()=>{const x=['G','Em','C'];expect(x.map(c=>transposeChord(c,2))).toEqual(['A','F#m','D']);expect(x).toEqual(['G','Em','C']);expect(transposeChord('hello',2)).toBe('hello')});
 it('supports flat spelling and octave reset',()=>{expect(transposeChord('C',1,true)).toBe('Db');expect(transposeChord('Bb',12)).toBe('Bb');expect(semitones('G','A')).toBe(2)});
 it('keeps original chord columns when space permits',()=>{expect(renderTransposed('G     Em  C',2)).toBe('A     F#m D');expect(hasTranspositionCollision('G     Em  C',2)).toBe(false)});
 it('detects collisions and never joins adjacent transposed chords',()=>{expect(hasTranspositionCollision('Em C',2)).toBe(true);expect(renderTransposed('Em C',2)).toBe('F#m D')});
});
describe('smart paste',()=>{
 it('identifies chord-only lines, sections, slash and extensions',()=>{const p=parsePaste('[Verse 1]\nG   Em7  Dsus4 G/B\nMy song\n\n[Chorus]\nCmaj7 Fdim');expect(p.lines.map(x=>x.kind)).toEqual(['section','chords','lyrics','blank','section','chords']);expect(p.lines[1].text).toBe('G   Em7  Dsus4 G/B')});
 it('extracts basic ChordPro title and aligned chords',()=>{const p=parsePaste('{title: Grace}\n{start_of_verse}\n[G]Amazing [D]grace');expect(p.title).toBe('Grace');expect(p.lines).toEqual([{kind:'section',text:'[verse]'},{kind:'chords',text:'G       D'},{kind:'lyrics',text:'Amazing grace'}])});
 it('keeps overlapping ChordPro source rather than moving chords silently',()=>{const p=parsePaste('[G][C]hello');expect(p.lines[0]).toEqual({kind:'lyrics',text:'[G][C]hello'});expect(p.warnings.join()).toMatch(/too close/)});
 it('preserves Malayalam, English, emoji and combining text exactly',()=>{const x='എന്റെ ഗാനം 🙏 café e\u0301';expect(parsePaste(x).lines[0].text).toBe(x);expect(parsePaste('[G]എന്റെ').warnings.join()).toMatch(/Unicode/)});
 it('warns and preserves ambiguous and malformed input',()=>{const p=parsePaste('G hello world\n{broken}\n[H]line');expect(p.warnings.length).toBeGreaterThan(0);expect(p.lines.map(x=>x.text)).toEqual(['G hello world','{broken}','[H]line'])});
 it('keeps explicit chord spaces and empty lines',()=>{const p=parsePaste('   G      D\nhello there\n\n');expect(p.lines[0].text).toBe('   G      D');expect(p.lines.slice(2).map(x=>x.kind)).toEqual(['blank','blank'])});
});

describe('ambiguous single-token regression',()=>{
 it.each(['A','B','C','D','E','F','G','Am'])('keeps %s as lyrics and warns',word=>{const p=parsePaste(word);expect(p.lines[0]).toEqual({kind:'lyrics',text:word});expect(p.warnings.join()).toMatch(/may be a lyric or chord/) });
 it.each(['Em','F#m','Bb','G/B','Cmaj7','Dsus4'])('recognizes a single unambiguous %s',word=>expect(parsePaste(word).lines[0]).toEqual({kind:'chords',text:word}));
 it('keeps chordpro single chords explicit across formatting and preserves Malayalam',()=>{const input='[G]എന്റെ ഗാനം\nA\n[C]Grace';const p=parsePaste(input);const stored=serializeParsed(p.lines);expect(stored).toContain('{chord:G}');expect(stored).toContain('എന്റെ ഗാനം');const roundtrip=parsePaste(stored);expect(roundtrip.lines[0]).toEqual({kind:'chords',text:'G'});expect(roundtrip.lines[1].text).toBe('എന്റെ ഗാനം');expect(roundtrip.lines[2]).toEqual({kind:'lyrics',text:'A'});expect(roundtrip.lines[3]).toEqual({kind:'chords',text:'C'})});
 it('allows manual explicit single chords and retains spacing',()=>{const p=parsePaste('{chord:   G}\nപാട്ട്');expect(p.lines[0]).toEqual({kind:'chords',text:'   G'});expect(parsePaste(serializeParsed(p.lines)).lines).toEqual(p.lines)});
 it('retains malformed explicit notation as lyrics with warning',()=>{const p=parsePaste('{chord: hello}');expect(p.lines[0].text).toBe('{chord: hello}');expect(p.warnings.join()).toMatch(/Invalid explicit/)})
});
