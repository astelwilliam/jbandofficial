import {CHORD, KEYS, parsePaste, semitones, serializeParsed} from './music';
import {RATE, hearSong, keyOfChords} from './listenChords';

/** What a file gave, ready for the song form. notice tells the band what to check before saving. */
export type SongDraft = {
  title: string; artist: string; original_key: string; versionKey: string; tempo: string;
  content: string; raw_import: string; notice: string;
};

const AUDIO = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|weba|mp4|mov|webm)$/i;
const LARGEST = 60 * 1024 * 1024;

/** Reads a dropped file into a song draft. The file stays on the phone: only what the band saves is kept. */
export async function readSongFile(file: File, onProgress: (part: number) => void = () => {}): Promise<SongDraft> {
  if (!file.size) throw Error('This file is empty.');
  if (file.size > LARGEST) throw Error('This file is too big. Use one under 60 MB.');
  const title = file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/^0\d[\s.-]+/, '').trim().slice(0, 200);
  if (/^(audio|video)\//.test(file.type) || AUDIO.test(file.name)) return fromRecording(await file.arrayBuffer(), title, onProgress);
  if (/\.pdf$/i.test(file.name) || file.type.startsWith('image/')) throw Error('PDFs and pictures cannot be read yet. Copy the words and chords and paste them instead.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  return fromText(/\.docx$/i.test(file.name) ? await wordText(bytes) : plainText(bytes), title);
}

/** Turns a chord sheet into a song. Plain text and ChordPro both work. */
export function fromText(raw: string, fileTitle: string): SongDraft {
  const text = raw.replace(/\r\n?/g, '\n').trimEnd();
  if (!text.trim()) throw Error('No words or chords were found in this file.');
  const detail = (names: string) => text.match(new RegExp(`^[ \\t]*(?:\\{(?:${names})\\s*:\\s*(.*?)\\s*\\}|(?:${names})[ \\t]*:[ \\t]*(.+?))[ \\t]*$`, 'im'))?.slice(1).find(Boolean) ?? '';
  // These have their own boxes in the form. Everything else in the sheet is kept.
  const parsed = parsePaste(text.replace(/^[ \t]*\{(?:artist|subtitle|st|key|tempo)\s*:.*\}[ \t]*\n?/gim, ''));
  const written = detail('key').match(/^([A-G][#b]?)\s*(m(?!aj)|min)?/), tempo = Number(detail('tempo|bpm').match(/\d+/)?.[0]);
  const chords = parsed.lines.filter(l => l.kind === 'chords').flatMap(l => l.text.split(/[\s|]+/)).filter(x => CHORD.test(x)).map(chordNumber);
  // The app lists major keys only, so a song in A minor is saved as C, which has the same notes.
  const key = written ? KEYS[(semitones('C', written[1]) + (written[2] ? 3 : 0)) % 12] : chords.length ? KEYS[keyOfChords(chords)] : 'C';
  return {
    title: (parsed.title || fileTitle).slice(0, 200),
    artist: detail('artist|subtitle|st').slice(0, 200),
    original_key: key, versionKey: key,
    tempo: tempo >= 20 && tempo <= 300 ? String(tempo) : '',
    content: serializeParsed(parsed.lines).trim(),
    raw_import: text,
    notice: !chords.length ? 'No chords were found, only words. Choose the key yourself.'
      : written ? 'Check the chords before you save.' : `The file does not say the key. ${key} fits the chords best. Check it before you save.`,
  };
}

/** Chords are numbered 0-11 for major and 12-23 for minor, as in listenChords. */
const chordNumber = (chord: string) => semitones('C', chord.match(/^[A-G][#b]?/)![0]) + (/^[A-G][#b]?m(?!aj)/.test(chord) ? 12 : 0);

async function fromRecording(data: ArrayBuffer, title: string, onProgress: (part: number) => void): Promise<SongDraft> {
  let audio: AudioBuffer;
  try {
    audio = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(data);
  } catch {
    throw Error('This recording could not be opened. Try an MP3.');
  }
  const sound = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) audio.getChannelData(c).forEach((v, i) => { sound[i] += v / audio.numberOfChannels; });
  const heard = await hearSong(sound, onProgress);
  const rows: string[] = [];
  for (let i = 0; i < heard.bars.length; i += 4) rows.push('| ' + heard.bars.slice(i, i + 4).join(' | ') + ' |');
  const content = rows.join('\n');
  return {
    title, artist: '', original_key: heard.key, versionKey: heard.key, tempo: String(heard.tempo), content, raw_import: content,
    notice: `This is a first draft made by listening, so some chords will be wrong. Check the key, speed and chords, and add the words.${heard.beatsPerBar === 3 ? ' It sounds like 3 beats in a bar.' : ''}`,
  };
}

function plainText(bytes: Uint8Array): string {
  const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : '';
  let text: string;
  try {
    text = new TextDecoder(utf16 || 'utf-8', {fatal: true}).decode(bytes);
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes);
  }
  if (/[\x00-\x08]/.test(text) || /^\{\\rtf/.test(text)) throw Error('This kind of file cannot be read. Use a text file, a Word file (.docx) or a recording.');
  return text;
}

/** The text of a Word file. A .docx is a zip file, and the words are in word/document.xml. */
async function wordText(bytes: Uint8Array): Promise<string> {
  const broken = Error('This Word file could not be opened. Copy the words and chords and paste them instead.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let xml = '';
  try {
    let end = bytes.length - 22;
    while (view.getUint32(end, true) !== 0x06054b50) end--;
    let at = view.getUint32(end + 16, true);
    for (let left = view.getUint16(end + 10, true); left > 0 && !xml; left--) {
      const nameLength = view.getUint16(at + 28, true);
      if (new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)) === 'word/document.xml') {
        const local = view.getUint32(at + 42, true);
        const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
        const packed = new Blob([bytes.slice(start, start + view.getUint32(at + 20, true))]);
        const compressed = view.getUint16(at + 10, true) === 8;
        xml = await new Response(compressed ? packed.stream().pipeThrough(new DecompressionStream('deflate-raw')) : packed).text();
      }
      at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
  } catch {
    throw broken;
  }
  if (!xml) throw broken;
  const named: Record<string, string> = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'"};
  return [...xml.replace(/<w:pPr>.*?<\/w:pPr>|<mc:Fallback>.*?<\/mc:Fallback>/gs, '').matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr)\b[^>]*>|<\/w:p>/g)]
    .map(m => m[1] ?? (m[2] === 'tab' ? '    ' : '\n')).join('')
    .replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, code, name) => hex ? String.fromCodePoint(parseInt(hex, 16)) : code ? String.fromCodePoint(Number(code)) : named[name] ?? all);
}
