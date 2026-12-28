import {useEffect, useRef, useState} from 'react';
import {chordWays, type ChordGuide, type GuitarShape} from '../chords';
import {playChord, type Instrument} from '../sound';

const range = (n: number) => Array.from({length: n}, (_, i) => i);

function Guitar({shape}: {shape: GuitarShape}) {
  const {frets, barre} = shape;
  const pressed = frets.filter((f): f is number => !!f);
  const start = Math.max(...pressed) > 4 ? Math.min(...pressed) : 1;
  const rows = Math.max(4, Math.max(...pressed) - start + 1);
  const x = (i: number) => 48 + i * 26;
  const y = (f: number) => 42 + (f - start) * 26;
  return <>
    <svg viewBox={`0 0 226 ${42 + rows * 26}`} role="img" aria-label={'Low to high: ' + frets.map(f => f ?? 'mute').join(', ')}>
      {range(rows + 1).map(i => <path key={i} d={`M48 ${29+i*26}h130`} stroke="#aaa" strokeWidth={!i && start === 1 ? 4 : 1}/>)}
      {start > 1 && <text x="25" y="47">{start}fr</text>}
      {frets.map((f,i) => <g key={i}>
        <path d={`M${x(i)} 29v${rows*26}`} stroke="#aaa"/>
        {f ? <circle cx={x(i)} cy={y(f)} r="9"/> : <text x={x(i)} y="19">{f === null ? '×' : '○'}</text>}
      </g>)}
      {barre && <line x1={x(frets.indexOf(barre))} x2={x(frets.lastIndexOf(barre))} y1={y(barre)} y2={y(barre)} stroke="currentColor" strokeLinecap="round" strokeWidth="17"/>}
    </svg>
    {barre ? 'Barre at fret ' + barre : '× Mute   ·   ○ Open'}
  </>;
}

function Piano({left, right, top}: ChordGuide['piano'] & {top: number}) {
  const first = Math.floor(left / 12) * 12;
  const keys = range(Math.max(top, 71) - first + 1).map(i => first+i);
  const black = (n: number) => [1,3,6,8,10].includes(n % 12);
  const white = keys.filter(n => !black(n));
  const paint = (n: number) => n === left ? '#89d6ff' : right.includes(n) ? '#ff8eaa' : black(n) ? '#171216' : '#eee';
  return <>
    <svg viewBox={`0 0 ${white.length*16+6} 96`} role="img" aria-label="Piano keyboard">
      {white.map((n,i) => <rect key={n} x={i*16} width="15" height="90" rx="2" fill={paint(n)}/>)}
      {keys.filter(black).map(n => <rect key={n} x={white.indexOf(n-1)*16+11} width="10" height="56" rx="1" stroke="#171216" fill={paint(n)}/>)}
      <text x={white.indexOf(60)*16+8} y="83" fill="#111">C</text>
    </svg>
    <span style={{color:'#89d6ff'}}>Left hand</span> · <span style={{color:'#ff8eaa'}}>Right hand</span> · Middle C
  </>;
}

function Bass({note, string, fret}: ChordGuide['bass']) {
  return <>
    <svg viewBox="0 0 320 132" role="img" aria-label={note + ' on bass'}>
      {range(8).map(i => <path key={i} d={`M${39+i*38} 12v108`} stroke="#aaa" strokeWidth={i ? 1 : 4}/>)}
      {['G','D','A','E'].map((s,i) => <g key={s}>
        <text x="9" y={29+i*28}>{s}</text>
        <path d={`M39 ${24+i*28}h266`} stroke="#aaa" strokeWidth={1+i*.6}/>
      </g>)}
      <circle cx={fret ? 20+38*fret : 26} cy={108-string*28} r={fret ? 10 : 6}/>
    </svg>
    {note} · {'EADG'[string]} string · {fret ? 'Fret ' + fret : 'Open'}
  </>;
}

export function ChordPanel({guide, initialInstrument, dismiss}: {guide: ChordGuide; initialInstrument: Instrument; dismiss: () => void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [instrument, select] = useState<Instrument>(initialInstrument);
  const [way, setWay] = useState(0);
  const [failed, setFailed] = useState(false);
  const ways = chordWays(guide.name, instrument);
  const shown = ways[way];
  useEffect(() => { dialog.current?.showModal(); }, []);
  function hear() {
    try {
      playChord(shown, instrument);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  return <dialog className="chord-panel" ref={dialog} aria-labelledby="chord-name" onClose={dismiss}
    onClick={event => {
      const {target, currentTarget, clientX, clientY} = event;
      if (target !== currentTarget) return;
      const box = currentTarget.getBoundingClientRect();
      if (clientX < box.left || clientX >= box.right || clientY < box.top || clientY >= box.bottom) {
        currentTarget.close();
      }
    }}>
    <div className="heading">
      <div><h2 id="chord-name">{guide.name}</h2>{guide.notes.join(' · ')}</div>
      <button onClick={() => dialog.current?.close()}>Close</button>
    </div>
    <div className="instruments">
      {(['guitar','piano','bass'] as const).map(id =>
        <button key={id} aria-pressed={instrument === id} onClick={() => { select(id); setWay(0); }}>{id[0].toUpperCase()+id.slice(1)}</button>)}
    </div>
    <div className="diagram">
      {instrument === 'guitar' && (shown.guitar ? <Guitar shape={shown.guitar}/> : 'No guitar shape available')}
      {instrument === 'piano' && <Piano {...shown.piano} top={Math.max(...ways.flatMap(w => w.piano.right))}/>}
      {instrument === 'bass' && <Bass {...shown.bass}/>}
    </div>
    {failed && <p role="alert">Sound is unavailable on this device.</p>}
    <div className="play">
      {ways.length > 1 && <div className="ways" role="group" aria-label="Ways to play">
        <span>Ways to play</span>
        {ways.map((_, i) => <button key={i} aria-pressed={way === i} onClick={() => setWay(i)}>{i + 1}</button>)}
      </div>}
      <button className="primary full" disabled={instrument === 'guitar' && !guide.guitar} onClick={hear}>Hear it</button>
    </div>
  </dialog>;
}
