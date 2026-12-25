import {PitchPanel} from './PitchPanel';
import {dt} from '../format';
import type {Band} from '../useBand';

export function Home({band}: {band: Band}) {
  const {programs, songs, go, openProgram, editProgram} = band;
  const upcoming = programs.filter(p => new Date(p.starts_at) >= new Date());
  return <>
    <div className="eyebrow">WELCOME BACK</div>
    <h1>Make a joyful<br/><em>noise.</em></h1>
    <p className="muted">Everything your band needs, in harmony.</p>
    <PitchPanel readKey={band.readKey}/>
    <PitchPanel tuner={band.profile === 'bass' ? 'bass' : 'guitar'}/>
    <div className="section-head"><h2>Coming up</h2><button className="link" onClick={() => go('calendar')}>View calendar →</button></div>
    {upcoming.slice(0, 1).map(p => <button className="hero" key={p.id} onClick={() => openProgram(p.id)}>
      <span className="pill">NEXT PROGRAM</span>
      <h2>{p.title}</h2>
      <p>{dt(p.starts_at)} · {p.location || 'Location not set'}</p>
      <span>View setlist ↗</span>
    </button>)}
    {!upcoming.length && <div className="empty">No upcoming programs yet. Add one to get started.<button onClick={() => editProgram()}>Create program</button></div>}
    <div className="section-head"><h2>Your library</h2><button className="link" onClick={() => go('songs')}>See all →</button></div>
    <div className="stats">
      <button onClick={() => go('songs')}><b>{songs.length}</b><span>Songs in your library</span><i>↗</i></button>
      <button onClick={() => go('programs')}><b>{programs.length}</b><span>Programs together</span><i>↗</i></button>
    </div>
  </>;
}
