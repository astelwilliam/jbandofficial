import {describe,it,expect} from 'vitest';
import {parsePaste,transposeChord,transposeKey,usesFlats,chordParts,renderTransposed,semitones,hasTranspositionCollision,serializeParsed,isPlayingNote} from './music';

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

describe('correct key and chord names',()=>{
 const inKey=(from:string,to:string,line:string)=>renderTransposed(line,semitones(from,to),usesFlats(to));
 it.each([['G','F','G C D Em','F Bb C Dm'],['C','F','C F G Am Dm','F Bb C Dm Gm'],['G','Eb','G C D/F# Em','Eb Ab Bb/D Cm'],['G','Bb','G C D Em','Bb Eb F Gm'],['A','E','A D E F#m','E A B C#m'],['C','G','C F G Am','G C D Em'],['Bb','D','Bb Eb F Gm','D G A Bm']])('%s to %s: %s',(from,to,line,want)=>expect(inKey(from,to,line).split(/\s+/).join(' ')).toBe(want));
 it('walks through the keys musicians use, and back',()=>{let k='G';const up=[k];for(let i=0;i<12;i++){k=transposeKey(k,1);up.push(k)}expect(up.join(' ')).toBe('G Ab A Bb B C Db D Eb E F F# G');for(let i=0;i<12;i++)k=transposeKey(k,-1);expect(k).toBe('G');expect(transposeKey('Db',0)).toBe('Db');expect(transposeKey('G#',2)).toBe('Bb');expect(transposeKey('?',1)).toBe('?')});
});
describe('chord lines with bars, repeats and other marks',()=>{
 it.each([['| G | D | Em | C |','| A | E | F#m | D |'],['|G |D |Em |C |','|A |E |F#m |D |'],['|: G D :| x2','|: A E :| x2'],['G D Em C x2','A E F#m D x2'],['G - D - Em','A - E - F#m'],['N.C. G D (x4)','N.C. A E (x4)'],['G6/9 D7alt','A6/9 E7alt'],['Bm7 / G2 / D','C#m7 / A2 / E'],['| A |','| B |']])('%s',(line,want)=>{expect(parsePaste(line).lines[0]).toEqual({kind:'chords',text:line});expect(renderTransposed(line,2)).toBe(want);expect(renderTransposed(line,0)).toBe(line);const saved=serializeParsed(parsePaste(line).lines);expect(parsePaste(saved).lines[0]).toEqual({kind:'chords',text:line})});
 it('cuts a line into chords without changing its spacing',()=>{for(const line of ['  G    D/F#  Em','|G |D | x2','N.C. G - D  ','G'])expect(chordParts(line).map(p=>p.text).join('')).toBe(line);expect(chordParts('|: G  D/F# :| x2').filter(p=>p.chord).map(p=>p.text)).toEqual(['G','D/F#'])});
 it('still keeps words as lyrics',()=>{for(const x of ['Amen','Go to G','A x2','A - men','x2','N.C.','| hello |','- -','Verse: Go to G','Chorus A','Key: G','Bridge: Am I','Intro:','[Chorus] hello'])expect(parsePaste(x).lines[0],x).toEqual({kind:'lyrics',text:x})});
 it('accepts marks in an explicit chord line',()=>expect(parsePaste('{chord:| G | D |}').lines[0]).toEqual({kind:'chords',text:'| G | D |'}));
 it('warns only when a longer chord runs into the next one',()=>{expect(hasTranspositionCollision('|G |D |',2)).toBe(false);expect(hasTranspositionCollision('|G|D|',1,true)).toBe(true);expect(renderTransposed('|G|D|',1,true)).toBe('|Ab|Eb|')});
});

describe('chords after a section name',()=>{
 it.each([['Intro: G C D Em','Intro: A D E F#m'],['Verse 1: G  D/F#','Verse 1: A  E/G#'],['[Intro] G D Em','[Intro] A E F#m'],['[Chorus] | G | C |','[Chorus] | A | D |'],['Instrumental: G D (2x)','Instrumental: A E (2x)'],['Outro - G','Outro - A']])('%s',(line,want)=>{expect(parsePaste(line).lines).toEqual([{kind:'chords',text:line}]);expect(renderTransposed(line,2)).toBe(want);expect(parsePaste(serializeParsed(parsePaste(line).lines)).lines[0].text).toBe(line)});
});

describe('ambiguous single-token regression',()=>{
 it.each(['A','B','C','D','E','F','G','Am'])('keeps %s as lyrics and warns',word=>{const p=parsePaste(word);expect(p.lines[0]).toEqual({kind:'lyrics',text:word});expect(p.warnings.join()).toMatch(/may be a lyric or chord/) });
 it.each(['Em','F#m','Bb','G/B','Cmaj7','Dsus4'])('recognizes a single unambiguous %s',word=>expect(parsePaste(word).lines[0]).toEqual({kind:'chords',text:word}));
 it('keeps chordpro single chords explicit across formatting and preserves Malayalam',()=>{const input='[G]എന്റെ ഗാനം\nA\n[C]Grace';const p=parsePaste(input);const stored=serializeParsed(p.lines);expect(stored).toContain('{chord:G}');expect(stored).toContain('എന്റെ ഗാനം');const roundtrip=parsePaste(stored);expect(roundtrip.lines[0]).toEqual({kind:'chords',text:'G'});expect(roundtrip.lines[1].text).toBe('എന്റെ ഗാനം');expect(roundtrip.lines[2]).toEqual({kind:'lyrics',text:'A'});expect(roundtrip.lines[3]).toEqual({kind:'chords',text:'C'})});
 it('allows manual explicit single chords and retains spacing',()=>{const p=parsePaste('{chord:   G}\nപാട്ട്');expect(p.lines[0]).toEqual({kind:'chords',text:'   G'});expect(parsePaste(serializeParsed(p.lines)).lines).toEqual(p.lines)});
 it('retains malformed explicit notation as lyrics with warning',()=>{const p=parsePaste('{chord: hello}');expect(p.lines[0].text).toBe('{chord: hello}');expect(p.warnings.join()).toMatch(/Invalid explicit/)})
});

describe('a letter alone on a line',()=>{
 const kinds=(s:string)=>parsePaste(s).lines.filter(l=>l.kind!=='blank').map(l=>l.kind+' '+l.text.trim());
 it.each(['A','B','C','D','E','F','G','Am'])('%s is a chord in a song that writes chords above the words',x=>{const p=parsePaste('G#m   A\nMorning light\n\n'+x+'\nShines on us');expect(p.lines[3]).toEqual({kind:'chords',text:x});expect(p.warnings).toEqual([])});
 it('keeps its place over the words',()=>expect(renderTransposed(parsePaste('E  B\nLight\n\n    B\nMorning').lines[3].text,2)).toBe('    C#'));
 it('stays a word right under a chord line, or when the song has no chord lines',()=>{expect(kinds('G  C\nA\nnew day')).toEqual(['chords G  C','lyrics A','lyrics new day']);expect(kinds('[G]Grace\nA\nnew day')).toContain('lyrics A')});
 it('survives Format paste into editor',()=>{const lines=parsePaste('E  B\nLight\n\nB\nMorning').lines;expect(parsePaste(serializeParsed(lines)).lines).toEqual(lines)});
});

describe('strumming notes, tabs and capo',()=>{
 it.each([['E Esus4   (Strumming DDU D)','F# F#sus4 (Strumming DDU D)'],['Esus4 E B5 (DDU DU D)','F#sus4 F# C#5 (DDU DU D)']])('%s changes key without touching the strumming',(line,want)=>{expect(parsePaste(line).lines[0].kind).toBe('chords');expect(renderTransposed(line,2)).toBe(want);expect(chordParts(line).filter(p=>p.chord).map(p=>p.text).join(' ')).toBe(line.split('(')[0].trim().replace(/\s+/g,' '))});
 it.each(['Strum D UDU D UDU DDU','Strumming: DDU D','Strum pattern - D D U U D U','DDU UDU','D U D U x2','e|-----0-----3---|','E|--------------------------------|','B |--2h3--5/7--|','|--0--2--|','Capo 1','Capo: 3rd fret','capo on 2'])('%s is for the player',line=>expect(isPlayingNote(line)).toBe(true));
 it.each(['Slowly start strumming..','Strum my heart','A new day','D','DU','You and I','Dum dum dum','E','B','Oh -- my Lord','എന്റെ ഗാനം','Captain of my soul','G | D','Verse: love -- love','',' '])('"%s" is not',line=>expect(isPlayingNote(line)).toBe(false));
});
