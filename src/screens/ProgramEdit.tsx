import {keyOpts} from '../format';
import type {Item} from '../types';
import type {Band} from '../useBand';

export function ProgramEdit({band}: {band: Band}) {
  const {prog, changeProg, saveProgram, songs, versions, go, busy} = band;
  const updateItem = (i: number, x: Partial<Item>) => changeProg({items: prog.items.map((v, j) => j === i ? {...v, ...x} : v)});
  const swap = (i: number, j: number) => {
    const items = [...prog.items];
    [items[i], items[j]] = [items[j], items[i]];
    changeProg({items});
  };
  const chooseVersion = (i: number, id: string) => updateItem(i, {song_version_id: id, display_key: versions.find(v => v.id === id)?.key || 'C'});
  const addSong = (id: string) => {
    const v = versions.find(v => v.id === id);
    if (v) changeProg({items: [...prog.items, {song_id: v.song_id, song_version_id: v.id, position: prog.items.length, display_key: v.key}]});
  };
  return <>
    <button className="back" onClick={() => go('programs')}>← Back to programs</button>
    <div className="eyebrow">PLAN TOGETHER</div>
    <h1>{prog.id ? 'Edit program' : 'New program'}<span>.</span></h1>
    <form onSubmit={e => { e.preventDefault(); saveProgram(); }}>
      <label>Program name<input required maxLength={200} value={prog.title} onChange={e => changeProg({title: e.target.value})}/></label>
      <label>Date & time (India)<input type="datetime-local" required value={prog.starts} onChange={e => changeProg({starts: e.target.value})}/></label>
      <label>Location<input value={prog.location} onChange={e => changeProg({location: e.target.value})}/></label>
      <label>Notes<textarea rows={3} value={prog.notes} onChange={e => changeProg({notes: e.target.value})}/></label>
      <div className="section-head"><h2>Setlist</h2><small>{prog.items.length} SONGS</small></div>
      {prog.items.map((x, i) => <div className="card setedit" key={i}>
        <div className="songrow">
          <b>{i + 1}. {songs.find(s => s.id === x.song_id)?.title}</b>
          <div className="grow"/>
          <button type="button" disabled={i === 0} onClick={() => swap(i, i - 1)}>↑</button>
          <button type="button" disabled={i === prog.items.length - 1} onClick={() => swap(i, i + 1)}>↓</button>
          <button type="button" onClick={() => changeProg({items: prog.items.filter((_, j) => j !== i)})}>×</button>
        </div>
        <div className="two">
          <label>Version<select value={x.song_version_id} onChange={e => chooseVersion(i, e.target.value)}>{versions.filter(v => v.song_id === x.song_id).map(v => <option value={v.id} key={v.id}>{v.name}</option>)}</select></label>
          <label>Display key<select value={x.display_key} onChange={e => updateItem(i, {display_key: e.target.value})}>{keyOpts.map(k => <option key={k}>{k}</option>)}</select></label>
        </div>
      </div>)}
      <label>Add song<select value="" onChange={e => addSong(e.target.value)}>
        <option value="">Choose a song and version…</option>
        {songs.map(s => <optgroup label={s.title} key={s.id}>{versions.filter(v => v.song_id === s.id).map(v => <option value={v.id} key={v.id}>{v.name} · {v.key}</option>)}</optgroup>)}
      </select></label>
      <button className="primary full" disabled={busy}>Save program</button>
    </form>
  </>;
}
