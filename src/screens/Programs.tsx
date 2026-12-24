import {dt} from '../format';
import type {Band} from '../useBand';

export function Programs({band}: {band: Band}) {
  const {programs, setlist, editProgram, openProgram} = band;
  return <>
    <div className="eyebrow">GATHER & PLAY</div>
    <div className="heading"><h1>Programs<span>.</span></h1><button className="round primary" onClick={() => editProgram()} aria-label="Add program">+</button></div>
    <p className="muted">Your setlists for every gathering.</p>
    {programs.map(p => <button className="event" key={p.id} onClick={() => openProgram(p.id)}>
      <span className="songicon">♫</span>
      <span><b>{p.title}</b><small>{dt(p.starts_at)} · {setlist(p.id).length} songs</small></span>
      <i>↗</i>
    </button>)}
    {!programs.length && <div className="empty">No programs yet. Create one and build your first setlist.</div>}
  </>;
}
