import {dt, localDate} from '../format';
import type {Band} from '../useBand';

const part = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-IN', {timeZone: 'Asia/Kolkata', ...options}).format(new Date(iso));

export function Calendar({band}: {band: Band}) {
  const {programs, month, setMonth, editProgram, openProgram} = band;
  const year = month.getFullYear();
  const index = month.getMonth();
  const blanks = new Date(year, index, 1).getDay();
  const days = new Date(year, index + 1, 0).getDate();
  return <>
    <div className="eyebrow">PLAN TOGETHER</div>
    <div className="heading"><h1>Calendar<span>.</span></h1><button className="round primary" onClick={() => editProgram()} aria-label="Add event">+</button></div>
    <p className="muted">All times in India Standard Time.</p>
    <div className="calendar">
      <div className="month">
        <button onClick={() => setMonth(new Date(year, index - 1, 1))}>←</button>
        <b>{month.toLocaleDateString('en-IN', {month: 'long', year: 'numeric'})}</b>
        <button onClick={() => setMonth(new Date(year, index + 1, 1))}>→</button>
      </div>
      <div className="grid">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((x, i) => <small key={i}>{x}</small>)}
        {Array.from({length: blanks}, (_, i) => <span key={'e' + i}/>)}
        {Array.from({length: days}, (_, i) => {
          const day = i + 1;
          const date = `${year}-${String(index + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          const hasEvent = programs.some(p => localDate(new Date(p.starts_at)) === date);
          return <button key={day} className={hasEvent ? 'has-event' : ''} onClick={() => editProgram(undefined, date)} aria-label={'Create event on ' + date}>{day}</button>;
        })}
      </div>
    </div>
    <div className="section-head"><h2>All events</h2><small>UPCOMING & PAST</small></div>
    {programs.length ? programs.map(p => <button className="event" key={p.id} onClick={() => openProgram(p.id)}>
      <span className="datebox">{part(p.starts_at, {month: 'short'})}<b>{part(p.starts_at, {day: 'numeric'})}</b></span>
      <span><b>{p.title}</b><small>{dt(p.starts_at)} · {p.location || 'No location'}</small></span>
      <i>↗</i>
    </button>) : <div className="empty">No events yet. Tap a date or the + button to create one.</div>}
  </>;
}
