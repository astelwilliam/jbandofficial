import {describe, expect, it} from 'vitest';
import {parsePaste} from './music';
import {fromText, readSongFile} from './importFile';

const file = (content: BlobPart, name: string, type = '') => new File([content], name, {type});

describe('chord sheets', () => {
  it('reads a plain text sheet', async () => {
    const draft = await readSongFile(file('Key: D\nTempo: 72 BPM\n\n[Verse 1]\nD        Bm\nThis is my song\n', '03 - My_Song.txt'));
    expect(draft).toMatchObject({title: 'My Song', original_key: 'D', versionKey: 'D', tempo: '72', artist: ''});
    expect(parsePaste(draft.content).lines.filter(l => l.kind === 'chords').map(l => l.text)).toEqual(['D        Bm']);
  });
  it('reads ChordPro details and leaves them out of the words', async () => {
    const draft = await readSongFile(file('{title: Joy}\n{artist: Our Band}\n{key: Eb}\n{tempo: 120}\n[Eb]Sing for [Ab]joy', 'x.cho'));
    expect(draft).toMatchObject({title: 'Joy', artist: 'Our Band', original_key: 'Eb', tempo: '120', content: 'Eb       Ab\nSing for joy'});
    expect(draft.raw_import).toContain('{key: Eb}');
  });
  it('works out a missing key, and says so', () => {
    const draft = fromText('G  C  D  G\nWords\nEm  C  D  G\nWords', 'Song');
    expect(draft.original_key).toBe('G');
    expect(draft.notice).toContain('G fits the chords best');
  });
  it('saves a minor key as the major key with the same notes', () => {
    expect(fromText('Key: Am\nAm F C G', 'x').original_key).toBe('C');
    expect(fromText('Key: C#\nC# F#', 'x').original_key).toBe('Db');
  });
  it('keeps numbers that belong to the title, and does not take words for details', async () => {
    expect((await readSongFile(file('G C D', '10,000 Reasons.txt'))).title).toBe('10,000 Reasons');
    expect(fromText('G C D\nThe key to my heart\nTempo rises', 'x')).toMatchObject({original_key: 'G', tempo: ''});
  });
  it('keeps Malayalam words, also from old Windows files', async () => {
    const words = 'G  C\nസ്തോത്രം';
    expect((await readSongFile(file(words, 'a.txt'))).content).toBe(words);
    const utf16 = new Uint8Array([0xff, 0xfe, ...[...words].flatMap(c => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8])]);
    expect((await readSongFile(file(utf16, 'a.txt'))).content).toBe(words);
  });
});

describe('Word files', () => {
  /** A zip file holding word/document.xml. */
  async function word(xml: string) {
    const name = new TextEncoder().encode('word/document.xml');
    const data = new Uint8Array(await new Response(new Blob([xml]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    const local = new DataView(new ArrayBuffer(30)), central = new DataView(new ArrayBuffer(46)), end = new DataView(new ArrayBuffer(22));
    local.setUint32(0, 0x04034b50, true); local.setUint16(26, name.length, true);
    central.setUint32(0, 0x02014b50, true); central.setUint16(10, 8, true); central.setUint32(20, data.length, true); central.setUint16(28, name.length, true);
    end.setUint32(0, 0x06054b50, true); end.setUint16(10, 1, true); end.setUint32(16, 30 + name.length + data.length, true);
    return new File([local, name, data, central, name, end], 'Song.docx');
  }
  it('reads the lines, spaces and tabs', async () => {
    const draft = await readSongFile(await word('<w:p><w:pPr><w:tabs><w:tab w:val="left"/></w:tabs></w:pPr><w:r><w:t xml:space="preserve">G     </w:t></w:r><w:r><w:t>C</w:t><w:tab/><w:t>D</w:t></w:r></w:p><w:p><w:r><w:t>Rock &amp; roll</w:t></w:r></w:p>'));
    expect(draft).toMatchObject({title: 'Song', content: 'G     C    D\nRock & roll', original_key: 'G'});
  });
  it('explains a broken one', async () => {
    await expect(readSongFile(file('not a zip', 'a.docx'))).rejects.toThrow('This Word file could not be opened');
  });
});

describe('files it cannot use', () => {
  it.each([
    ['', 'a.txt', '', 'empty'], ['   \n', 'a.txt', '', 'No words or chords'], ['%PDF', 'a.pdf', 'application/pdf', 'PDFs and pictures'],
    ['x', 'a.jpg', 'image/jpeg', 'PDFs and pictures'], ['a\x00b', 'a.exe', '', 'cannot be read'], ['{\\rtf1 x}', 'a.rtf', '', 'cannot be read'],
  ])('%j in %s', async (content, name, type, message) => {
    await expect(readSongFile(file(content, name, type))).rejects.toThrow(message);
  });
});
