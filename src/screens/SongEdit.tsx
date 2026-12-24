import {keyOpts} from '../format';
import {parsePaste, serializeParsed} from '../music';
import type {Band} from '../useBand';

export function SongEdit({band}: {band: Band}) {
  const {edit, changeEdit, saveSong, del, go, busy} = band;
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
    <form onSubmit={e => { e.preventDefault(); saveSong(); }}>
      <label>Song title<input required maxLength={200} value={edit.title} onChange={e => changeEdit({title: e.target.value})}/></label>
      <label>Artist<input maxLength={200} value={edit.artist} onChange={e => changeEdit({artist: e.target.value})}/></label>
      <div className="two">
        <label>Original key<select value={edit.original_key} onChange={e => changeEdit({original_key: e.target.value})}>{keyOpts.map(k => <option key={k}>{k}</option>)}</select></label>
        <label>Tempo (BPM)<input type="number" min="20" max="300" value={edit.tempo} onChange={e => changeEdit({tempo: e.target.value})}/></label>
      </div>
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
    </form>
    {edit.versionId && <button className="dangerlink" onClick={() => del('song_versions', edit.versionId, edit.versionRevision, 'this version')}>Delete this version</button>}
  </>;
}
