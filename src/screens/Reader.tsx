import {PitchPanel} from './PitchPanel';
import {linesFor, PROFILES} from '../profile';
import {useState} from 'react';
import {chordGuide, type ChordGuide} from '../chords';
import {ChordPanel} from './ChordPanel';
import {chordParts, hasTranspositionCollision, parsePaste, renderTransposed, semitones, transposeKey, usesFlats} from '../music';
import type {Band} from '../useBand';

export function Reader({band}: {band: Band}) {
  const {songs, versions, readIds, readIndex, readKey, setReadKey, moveRead, font, smallerText, largerText, selected, go, error, setError} = band;
  const [guide, showGuide] = useState<ChordGuide | null>(null);
  const version = versions.find(v => v.id === readIds[readIndex]?.version);
  const song = songs.find(s => s.id === version?.song_id);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => setError('Full screen is unavailable on this device.'));
  };
  const steps = version ? semitones(version.key, readKey) : 0;
  const preferFlat = usesFlats(readKey);
  const {profile, noteEdit, busy} = band;
  const player = PROFILES.find(p => p.id === profile);
  const notes = song && player && band.notesFor(song.id)?.notes;
  const lines = linesFor(version ? parsePaste(version.content).lines : [], profile);
  const sheet = lines.map(line => ({
    ...line,
    parts: line.kind === 'chords'
      ? chordParts(renderTransposed(line.text, steps, preferFlat)).map(({text, chord}) =>
          ({text, info: chord ? chordGuide(text) : null}))
      : null,
  }));
  const hasGuide = sheet.some(line => line.parts?.some(part => part.info));
  return <div className="reader">
    <header>
      <button onClick={() => go(selected ? 'detail' : 'songs')} aria-label="Back">←</button>
      <span>PERFORMANCE MODE</span>
      <button onClick={toggleFullscreen}>⛶</button>
    </header>
    {version && song ? <>
      <div className="reader-title">
        <div><h1>{song.title}</h1><p>{version.name} · Original {version.key}</p></div>
        <div className="text-controls"><button onClick={smallerText}>A−</button><button onClick={largerText}>A+</button></div>
      </div>
      <div className="transpose">
        <button onClick={() => setReadKey(transposeKey(readKey, -1))}>−</button>
        <div><small>DISPLAY KEY</small><strong>{readKey}</strong></div>
        <button onClick={() => setReadKey(transposeKey(readKey, 1))}>+</button>
        <button onClick={() => setReadKey(version.key)}>Reset</button>
      </div>
      {error && <p className="error">{error}</p>}
      {lines.some((l, i) => l.kind === 'chords' && lines[i + 1]?.kind === 'lyrics' && hasTranspositionCollision(l.text, steps, preferFlat)) && <p className="warning">Some transposed chords need extra spacing and may not align with lyrics. Review before performing.</p>}
      <PitchPanel readKey={band.readKey}/>
      <PitchPanel tuner={profile === 'bass' ? 'bass' : 'guitar'}/>
      {player && <div className="player-notes">
        {noteEdit ? <>
          <label>{player.name} notes
            <textarea autoFocus rows={4} maxLength={5000} value={noteEdit.notes} disabled={busy}
              onChange={event => band.changeNotes(event.target.value)}/>
          </label>
          <button className="link" disabled={busy} onClick={band.saveNotes}>Save notes</button>
          <button className="link" disabled={busy} onClick={band.closeNotes}>Cancel</button>
        </> : <>
          {notes && <div className="note-text"><strong>{player.name} notes</strong>{notes}</div>}
          <button className="link" disabled={busy} onClick={() => band.editNotes(song.id)}>{notes ? 'Edit notes' : 'Add notes'}</button>
        </>}
      </div>}
      {hasGuide && <p className="hint chord-hint">Tap a chord to see how to play it</p>}
      <div className="sheet" style={{fontSize: font}}>
        {!sheet.some(line => line.text.trim()) && <p className="hint">No words in this song yet</p>}
        {sheet.map((l, i) => <div key={i} className={'line ' + l.kind}>{l.parts ? l.parts.map(({text, info}, j) =>
          info ? <button className="chord-tap" key={j} onClick={() => showGuide(info)}>{text}</button> : text
        ) : l.text || '\u00a0'}</div>)}
      </div>
      {guide && <ChordPanel guide={guide} initialInstrument={profile === 'piano' || profile === 'bass' ? profile : 'guitar'} dismiss={() => showGuide(null)}/>}
      <div className="reader-nav">
        <button disabled={readIndex === 0} onClick={() => moveRead(-1)}>← Previous</button>
        <span>{readIndex + 1} / {readIds.length}</span>
        <button disabled={readIndex === readIds.length - 1} onClick={() => moveRead(1)}>Next →</button>
      </div>
    </> : <p>Song no longer available.</p>}
  </div>;
}
