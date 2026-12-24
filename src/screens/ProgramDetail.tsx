import {dt} from '../format';
import type {Band} from '../useBand';

export function ProgramDetail({band}: {band: Band}) {
  const {programs, selected, songs, versions, setlist, go, editProgram, del, startRead} = band;
  const program = programs.find(p => p.id === selected);
  if (!program) return null;
  const items = setlist(program.id);
  const list = items.map(x => ({version: x.song_version_id, key: x.display_key}));
  return <>
    <button className="back" onClick={() => go('programs')}>← Programs</button>
    <div className="eyebrow">PROGRAM DETAILS</div>
    <h1>{program.title}<span>.</span></h1>
    <p className="muted">{dt(program.starts_at)} IST<br/>{program.location}</p>
    {program.notes && <p>{program.notes}</p>}
    <div className="actions">
      <button onClick={() => editProgram(program)}>Edit program</button>
      <button onClick={() => del('programs', program.id, program.revision, program.title)}>Delete</button>
    </div>
    <div className="section-head"><h2>Setlist</h2><small>{list.length} SONGS</small></div>
    {items.map((x, i) => <button className="event" key={x.id} onClick={() => startRead(list, i)}>
      <span className="number">{String(i + 1).padStart(2, '0')}</span>
      <span><b>{songs.find(s => s.id === x.song_id)?.title || 'Unavailable song'}</b><small>{versions.find(v => v.id === x.song_version_id)?.name} · Key {x.display_key}</small></span>
      <i>▶</i>
    </button>)}
    {!list.length && <div className="empty">This setlist is empty. Edit the program to add songs.</div>}
    <button className="primary full" disabled={!list.length} onClick={() => startRead(list)}>▶ &nbsp; Start reading</button>
  </>;
}
