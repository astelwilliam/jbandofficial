export const KEYS=['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const pitch:Record<string,number>={C:0,'C#':1,Db:1,D:2,'D#':3,Eb:3,E:4,F:5,'F#':6,Gb:6,G:7,'G#':8,Ab:8,A:9,'A#':10,Bb:10,B:11,'B#':0,Cb:11,'E#':5,Fb:4};
const sharp=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'],flat=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
export const CHORD=/^[A-G](?:#|b)?(?:(?:maj|min|m|dim|aug|sus|add|M|ø|°|\+|-|6\/9|alt|\d|\(|\)|#|b)*)?(?:\/[A-G](?:#|b)?)?$/;
export function transposeChord(chord:string,steps:number,preferFlat=false):string { if(!CHORD.test(chord)||steps%12===0)return chord; return chord.replace(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/,(_m,root:string,suffix:string,bass?:string)=>{const names=preferFlat?flat:sharp; const shift=(p:string)=>names[(pitch[p]+steps%12+12)%12];return shift(root)+suffix+(bass?'/'+shift(bass):'')}); }
export function semitones(from:string,to:string){return ((pitch[to]??0)-(pitch[from]??0)+12)%12}
/** The key n half steps away, using the names musicians use (Eb, Ab and Bb rather than D#, G# and A#). */
export function transposeKey(key:string,n:number){const steps=(n%12+12)%12;return steps===0||!(key in pitch)?key:KEYS[(pitch[key]+steps)%12]}
/** True when chords in this major key are written with flats. F has a Bb although its own name has no flat sign. */
export function usesFlats(key:string){return key==='F'||key.endsWith('b')}
/** A strumming note in brackets, such as (Strumming DDU D). Its D means down, not the chord. */
const STRUM_NOTE='\\((?=[^()]*(?:[Ss]trum|\\b[DU]*(?:DU|UD)[DU]*\\b))[^()]*\\)';
const PIECE=new RegExp(STRUM_NOTE+'|[^\\s|:]+|[|:]+','g');
/** Splits a line into chords, words and bar lines, so "|G" gives "|" and "G". A strumming note stays in one piece. */
const splitChords=(line:string)=>[...line.matchAll(PIECE)];
/** Marks that can sit between chords: bar lines, dashes, slashes, repeats such as x2, and N.C. */
const MARK=/^(?:[|:]+|[-–—/%]|\(?(?:[x×]\d+|\d+[x×])\)?|N\.?C\.?)$/i;
const ONLY_STRUM_NOTE=new RegExp(`^${STRUM_NOTE}$`);
/** The chords in a line that holds only chords and marks, or none if it holds anything else. */
function chordsOnly(line:string):string[]{const found=splitChords(line).map(m=>m[0]).filter(x=>!MARK.test(x)&&!ONLY_STRUM_NOTE.test(x));return found.every(x=>CHORD.test(x))?found:[]}
const NAME='(?:verse|pre[- ]?chorus|chorus|bridge|intro|outro|interlude|instrumental|tag|refrain|solo|turnaround|ending|coda)';
const LABEL=new RegExp(`^\\s*(?:(\\[${NAME}[^\\]]*\\])\\s*[:–—-]?|(${NAME}(?:\\s*\\d+)?)\\s*[:–—-])`,'i');
/** The section name that starts a chord line, such as Intro in "Intro: G C D", or an empty string. */
export function chordLabel(line:string):string{const m=line.match(LABEL);return m&&chordsOnly(line.slice(m[0].length)).length?m[1]??m[2]:''}
const ambiguousSingle=(s:string)=>/^(?:[A-G]|Am)$/.test(s);
/** True when the song writes chords on lines of their own, so a letter alone on a line is a chord too. */
const hasChordLines=(rows:string[])=>rows.some(row=>{const found=chordsOnly(row);return found.length>1||found.length===1&&!ambiguousSingle(found[0])});
const TAB=/^\s*(?:[A-Ga-g][#b]?)?\s*[|:](?=.*--)[-\d\s|:()/\\~*^.=hpbrstvxX]*$/;
const STRUM=/^\s*(?:(?:strum|Strum|STRUM)\w*(?:\s+pattern)?[\s:–-]*|(?=.*D)(?=.*U)(?=(?:[^DU]*[DU]){3}))[(]?[DUXx↓↑][DUXx↓↑\s|.,–-]*[)]?(?:\s*[x×]?\d+[x×]?)?\s*$/;
/** True for a line that only tells a player what to do: guitar tab, a strumming pattern or the capo. */
export function isPlayingNote(line:string):boolean{return TAB.test(line)||STRUM.test(line)||/^\s*capo\b\D{0,6}\d/i.test(line)}
export type Line={kind:'section'|'chords'|'lyrics'|'blank';text:string};
export function parsePaste(raw:string):{lines:Line[],warnings:string[],title:string} {
 const warnings:string[]=[];let title=''; const lines:Line[]=[];
 const rows=raw.replace(/\r\n?/g,'\n').split('\n'),chordLines=hasChordLines(rows);
 for(const line of rows){
  const t=line.trim(); const directive=t.match(/^\{(?:title|t):\s*(.*?)\}$/i); if(directive){title=directive[1];continue}
  if(!t){lines.push({kind:'blank',text:''});continue}
  const explicit=t.match(/^\{chord:(.*)\}$/i);if(explicit){const chordText=explicit[1];if(chordsOnly(chordText).length){lines.push({kind:'chords',text:chordText});continue}warnings.push('Invalid explicit chord line was retained as lyrics.');lines.push({kind:'lyrics',text:line});continue}
  const section=t.match(/^\{(?:start_of_)?(verse|chorus|bridge)(?:\s*:\s*(.*?))?\}$/i);if(section){lines.push({kind:'section',text:`[${section[1]}${section[2]?' '+section[2]:''}]`});continue}
  if(/^\{end_of_(verse|chorus|bridge)\}$/i.test(t))continue;
  if(/^\[(?:verse|chorus|bridge|intro|outro|interlude|pre-chorus|tag|refrain)[^\]]*\]$/i.test(t)){lines.push({kind:'section',text:t});continue}
  if(chordLabel(line)){lines.push({kind:'chords',text:line});continue}
  if(/\[[A-G][^\]]*\]/.test(line)){
   let lyric='', chordLine=''; let last=0; const re=/\[([^\]]+)\]/g;let m:RegExpExecArray|null;let bad=false,overlap=false;
   while((m=re.exec(line))){lyric+=line.slice(last,m.index); if(CHORD.test(m[1])){const pos=Array.from(lyric).length; if(chordLine && pos<=chordLine.length)overlap=true; chordLine=chordLine.padEnd(Math.max(pos,chordLine.length+Number(Boolean(chordLine))),' ')+m[1]}else{lyric+=m[0];bad=true}last=re.lastIndex}
   lyric+=line.slice(last);if(bad)warnings.push('Unrecognized bracketed text was kept as lyrics.');if(overlap){warnings.push('ChordPro chords are too close to preserve their positions; the original line was retained for manual correction.');lines.push({kind:'lyrics',text:line});continue}if(/[^\x00-\x7f]/.test(lyric)&&chordLine)warnings.push('Unicode chord alignment may vary by device; review the original and preview.');if(chordLine)lines.push({kind:'chords',text:chordLine});lines.push({kind:'lyrics',text:lyric});continue;
  }
  const tokens=t.split(/\s+/),chords=chordsOnly(t); if(chords.length===1&&ambiguousSingle(chords[0])&&!t.includes('|')&&(!chordLines||lines.at(-1)?.kind==='chords')){warnings.push('A single token may be a lyric or chord; kept as lyrics. To mark it as a chord use {chord:'+chords[0]+'}.');lines.push({kind:'lyrics',text:line});continue} if(chords.length){lines.push({kind:'chords',text:line});continue}
  if(tokens.some(x=>CHORD.test(x)) && tokens.length>1)warnings.push('A mixed or ambiguous line was kept as lyrics; review it manually.');
  if(/^\{.*\}$/.test(t))warnings.push('Unknown directive retained; review the formatting.');
  lines.push({kind:'lyrics',text:line});
 }
 return {lines,warnings:[...new Set(warnings)],title};
}
export function renderTransposed(line:string,steps:number,preferFlat=false){let result='',before=0; for(const m of splitChords(line)){const pos=m.index,gap=Number(Boolean(result)&&pos>before); result=result.padEnd(Math.max(pos,result.length+gap),' ')+transposeChord(m[0],steps,preferFlat); before=pos+m[0].length;} return result;}

/** A chord line cut into chords and everything between them. Joined together, the parts are the same line again. */
export function chordParts(line:string):{text:string;chord:boolean}[]{const parts:{text:string;chord:boolean}[]=[];let end=0;for(const m of splitChords(line)){if(!CHORD.test(m[0]))continue;if(m.index>end)parts.push({text:line.slice(end,m.index),chord:false});parts.push({text:m[0],chord:true});end=m.index+m[0].length}if(end<line.length)parts.push({text:line.slice(end),chord:false});return parts}

export function hasTranspositionCollision(line:string,steps:number,preferFlat=false){let end=0,before=0;for(const m of splitChords(line)){const pos=m.index,gap=Number(before>0&&pos>before);if(pos<end+gap)return true;end=pos+transposeChord(m[0],steps,preferFlat).length;before=pos+m[0].length}return false}

/** Preserve explicit single-chord intent through the plain-text editor and later parsing. */
export function serializeParsed(lines:Line[]):string{return lines.map(l=>l.kind==='chords'&&ambiguousSingle(l.text.trim())?'{chord:'+l.text+'}':l.text).join('\n')}
