import {linkName} from '../links';
import type {Band} from '../useBand';

export function Songs({band}: {band: Band}) {
  const {songs, versions, query, setQuery, editSong, setSelected, startRead, del} = band;
  const found = songs.filter(s => (s.title + ' ' + s.artist).toLowerCase().includes(query.toLowerCase()));
  return <>
    <div className="eyebrow">YOUR SHARED COLLECTION</div>
    <div className="heading"><h1>Song library<span>.</span></h1><button className="round primary" onClick={() => editSong()} aria-label="Add song">+</button></div>
    <p className="muted">The songs that bring us together.</p>
    <input className="search" placeholder="⌕  Search songs or artists" value={query} onChange={e => setQuery(e.target.value)}/>
    <div className="section-head"><h2>All songs</h2><small>{songs.length} SONGS</small></div>
    {found.map(s => <article className="card" key={s.id}>
      <div className="songrow">
        <div className="songicon">♫</div>
        <div className="grow"><h3>{s.title}</h3><p>{s.artist || 'Unknown artist'} · {s.original_key}{s.tempo ? ' · ' + s.tempo + ' BPM' : ''}</p></div>
        <button onClick={() => editSong(s, versions.find(v => v.song_id === s.id))} aria-label={'Edit ' + s.title}>✎</button>
      </div>
      {s.links.length > 0 && <div className="references">
        {s.links.map((url, i) => {
          const name = linkName(url);
          const count = s.links.slice(0, i).filter(other => linkName(other) === name).length + 1;
          return <a key={i} href={url} target="_blank" rel="noopener noreferrer">{name}{count > 1 && ' ' + count}</a>;
        })}
      </div>}
      <div className="versionlist">
        {versions.filter(v => v.song_id === s.id).map(v => <div className="version" key={v.id}>
          <button className="link" onClick={() => { setSelected(''); startRead([{version: v.id, key: v.key}]); }}>▶ &nbsp;{v.name} · {v.key}</button>
          <button onClick={() => editSong(s, v)}>Edit</button>
        </div>)}
        <button className="link" onClick={() => editSong(s)}>+ Add version</button>
        <button className="dangerlink" onClick={() => del('songs', s.id, s.revision, s.title)}>Delete song</button>
      </div>
    </article>)}
    {!found.length && <div className="empty">No songs found. Add a song or try another search.</div>}
  </>;
}
