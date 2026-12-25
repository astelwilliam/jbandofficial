import {readSongFile} from '../importFile';
import {useState, useRef, useEffect, useLayoutEffect} from 'react';
import {cleanLink, MAX_LINKS, linkName} from '../links';
import {keyOpts} from '../format';
import {parsePaste, serializeParsed} from '../music';
import type {Band} from '../useBand';

export function SongEdit({band}: {band: Band}) {
  const {edit, changeEdit, saveSong, del, go, busy} = band;
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const pending = useRef<File | null>(null);
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [fileError, setFileError] = useState('');

  useEffect(() => {
    function protectForm(event: DragEvent) {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
    }
    window.addEventListener('dragover', protectForm);
    window.addEventListener('drop', protectForm);
    return () => {
      pending.current = null;
      window.removeEventListener('dragover', protectForm);
      window.removeEventListener('drop', protectForm);
    };
  }, []);

  async function importFile(file?: File) {
    if (!file || pending.current || busy) return;
    if ((edit.title || edit.content || edit.raw_import || edit.artist || edit.tempo || edit.original_key !== 'C' || edit.versionKey !== 'C') &&
        !confirm('Replace the current song details and content with this file?')) return;
    pending.current = file;
    setReading(true);
    setProgress(file.type.startsWith('audio/') ? 0 : null);
    setFileError('');
    try {
      const {notice, ...song} = await readSongFile(file, part => {
        if (pending.current === file) setProgress(part);
      });
      if (pending.current !== file) return;
      changeEdit(song);
      setNotice(notice);
    } catch (e) {
      if (pending.current === file) setFileError(e instanceof Error ? e.message : 'Could not read this file.');
    } finally {
      if (pending.current === file) {
        pending.current = null;
        setReading(false);
      }
    }
  }

  function warn(message: string) {
    setError(message);
    input.current?.focus();
  }
  const savedLinks = useRef<HTMLDivElement>(null);
  const revealLink = useRef(false);
  useLayoutEffect(() => {
    if (!revealLink.current) return;
    revealLink.current = false;
    savedLinks.current?.lastElementChild?.scrollIntoView({block: 'nearest'});
  }, [edit.links.length]);

  function addLink() {
    const link = cleanLink(draft);
    if (edit.links.length >= MAX_LINKS) return warn('You can add up to ' + MAX_LINKS + ' links. Remove one first.');
    if (!link) return warn('Enter a web address like example.com.');
    changeEdit({links: [...edit.links, link]});
    revealLink.current = true;
    input.current?.scrollIntoView();
    setDraft('');
    setError('');
    input.current?.focus();
  }
  const parsed = parsePaste(edit.content);
  const formatPaste = () => {
    if (edit.content && !confirm('Replace the editable content with the formatted paste?')) return;
    const p = parsePaste(edit.raw_import);
    changeEdit({content: serializeParsed(p.lines), title: edit.title || p.title});
  };
  return <>
    <button className="back" onClick={() => go('songs')}>← Back to songs</button>
    <div className="eyebrow">SONG LIBRARY</div>
    <h1>{edit.id ? 'Edit song' : 'Add a song'}<span>.</span></h1>
    <p className="muted">Paste your lyrics and chords, then review the preview.</p>
    {!edit.id && <>
      <div className="song-drop" onDragOver={e => e.preventDefault()} onDrop={e => {
        e.preventDefault();
        importFile(e.dataTransfer.files[0]);
      }}>
        <input hidden type="file" ref={picker} disabled={reading || busy} onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = '';
          importFile(file);
        }}/>
        {reading ? <>
          <span role="status">{progress === null ? 'Reading file\u2026' : 'Listening\u2026'}</span>
          <progress aria-label="File progress" max={1} value={progress ?? undefined}/>
        </> : <>
          <span>Drop a chord sheet or MP3 here</span>
          <button className="link" disabled={busy} onClick={() => picker.current?.click()}>Choose a file</button>
        </>}
      </div>
      <p className="hint">The file stays on this device. Only the song you save is shared.</p>
      {fileError && <p className="warning" role="alert">{fileError}</p>}
      {notice && <p className="warning" role="status">{notice}</p>}
    </>}
    <form onSubmit={e => { e.preventDefault();
      if (reading) return;
      if (draft.trim()) return warn('Add the link or clear the box before saving.');
      saveSong(); }}>
      <fieldset className="song-fields" disabled={reading}>
      <label>Song title<input required maxLength={200} value={edit.title} onChange={e => changeEdit({title: e.target.value})}/></label>
      <label>Artist<input maxLength={200} value={edit.artist} onChange={e => changeEdit({artist: e.target.value})}/></label>
      <div className="two">
        <label>Original key<select value={edit.original_key} onChange={e => changeEdit({original_key: e.target.value})}>{keyOpts.map(k => <option key={k}>{k}</option>)}</select></label>
        <label>Tempo (BPM)<input type="number" min="20" max="300" value={edit.tempo} onChange={e => changeEdit({tempo: e.target.value})}/></label>
      </div>
      <label htmlFor="reference">Reference links</label>
      <div className="reference-row">
        <input id="reference" ref={input} inputMode="url" placeholder="https://example.com" value={draft}
          onChange={e => { setDraft(e.target.value); setError(''); }}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              addLink();
            }
          }}/>
        <button type="button" onClick={addLink}>Add link</button>
      </div>
      {error && <p role="alert" className="warning">{error}</p>}
      {edit.links.length > 0 && <div className="saved-links" ref={savedLinks}>{edit.links.map((url, i) => <div key={i}>
        <b>{linkName(url)}</b>
        <span>{url.replace(/^https?:\/\/(www\.)?/, '')}</span>
        <button type="button" aria-label={'Remove ' + linkName(url) + ' link'} onClick={() => {
          changeEdit({links: edit.links.filter((_, index) => index !== i)});
          setError('');
        }}>×</button>
      </div>)}</div>}
      <div className="divider"/>
      <div className="two">
        <label>Version name<input required maxLength={100} value={edit.versionName} onChange={e => changeEdit({versionName: e.target.value})}/></label>
        <label>Version key<select value={edit.versionKey} onChange={e => changeEdit({versionKey: e.target.value})}>{keyOpts.map(k => <option key={k}>{k}</option>)}</select></label>
      </div>
      <label>Paste lyrics & chords<textarea rows={12} value={edit.raw_import} onChange={e => changeEdit({raw_import: e.target.value})} placeholder={'[Verse 1]\nG        Em\nThis is my song'}/></label>
      <button type="button" onClick={formatPaste}>Format paste into editor ↓</button>
      <p className="hint">The original paste is preserved separately. Formatting replaces the editable content below. A single ambiguous chord can be marked explicitly, for example {'{chord:G}'}.</p>
      {parsePaste(edit.raw_import).warnings.map(w => <p className="warning" key={w}>{w}</p>)}
      <label>Editable content<textarea rows={12} required value={edit.content} onChange={e => changeEdit({content: e.target.value})}/></label>
      <h3>Live preview</h3>
      {parsed.warnings.map(w => <p className="warning" key={w}>{w}</p>)}
      <div className="preview">{parsed.lines.map((l, i) => <div className={'line ' + l.kind} key={i}>{l.text || '\u00a0'}</div>)}</div>
      <button className="primary full" disabled={busy}>Save song</button>
      </fieldset>
    </form>
    {edit.versionId && <button className="dangerlink" onClick={() => del('song_versions', edit.versionId, edit.versionRevision, 'this version')}>Delete this version</button>}
  </>;
}
