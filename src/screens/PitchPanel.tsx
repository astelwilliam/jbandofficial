import {CHIME_HOLD, chime, readyChime} from '../sound';
import {TUNINGS, followString, inTuneSignal, lowestFor, readTuner, type StringPitch} from '../tuner';
import {useId, useCallback, useEffect, useRef, useState} from 'react';
import {usesFlats} from '../music';
import {listen, noteAt} from '../pitch';
import {TunerHead} from './TunerHead';

const feedback = {low: 'A little low', good: 'In tune', high: 'A little high'};

const stringFeedback = {low: 'Too low, tighten', good: 'In tune', high: 'Too high, loosen'};
const otherFeedback = {low: 'Too low', good: 'In tune', high: 'Too high'};

type Props = {readKey: string; tuner?: never} | {tuner: 'bass' | 'guitar'; readKey?: never};

export function PitchPanel({readKey, tuner}: Props) {
  const titleId = useId();
  const title = 'Check my pitch';
  const [instrument, setInstrument] = useState<string>(tuner ?? '');
  const [chosen, setChosen] = useState<number | null>(null);
  const tuning = TUNINGS.find(t => t.id === instrument);
  const strings = tuning?.strings ?? [];
  const dialog = useRef<HTMLDialogElement>(null);
  const session = useRef<{release?: () => void} | null>(null);
  const [active, setActive] = useState(false);
  const [pitch, setPitch] = useState<StringPitch | null>(null);
  const [error, setError] = useState('');
  const [trail, setTrail] = useState<(number | null)[]>([]);
  const [done, setDone] = useState<number[]>([]);
  const reading = tuner && pitch ? readTuner(pitch.hz, strings, chosen, pitch.slack) : null;
  const note = reading ?? (pitch && noteAt(pitch.hz, usesFlats(readKey ?? 'C')));
  const messages = !tuner ? feedback : strings.length ? stringFeedback : otherFeedback;
  const prompt = !tuner ? 'Sing or play one note' : strings.length ? 'Play one string' : 'Play one note';

  const signal = useRef(inTuneSignal());
  const follow = useRef(followString());
  const holdUntil = useRef(0);
  const heard = useRef<(value: number | null) => void>(() => {});
  heard.current = value => {
    // The microphone hears the chime too, so keep the last reading until it is over.
    if (performance.now() < holdUntil.current) return;
    const next = tuner ? follow.current(value, strings, chosen) : value === null ? null : {hz: value, slack: 0};
    setPitch(next);
    const read = tuner && next ? readTuner(next.hz, strings, chosen, next.slack) : null;
    if (tuner) setTrail(old => [read ? read.cents : null, ...old].slice(0, 40));
    if (tuner && signal.current(read)) {
      const right = read?.string;
      if (right != null) setDone(old => old.includes(right) ? old : [...old, right]);
      holdUntil.current = performance.now() + CHIME_HOLD;
      chime();
    }
  };

  const stop = useCallback(() => {
    const previous = session.current;
    session.current = null;
    previous?.release?.();
    setActive(false);
    setPitch(null);
    setTrail([]);
  }, []);

  useEffect(() => {
    const onVisibility = () => { if (document.hidden) stop(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', stop);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', stop);
      stop();
    };
  }, [stop]);

  async function start(lowest?: number) {
    const current: {release?: () => void} = {};
    session.current = current;
    signal.current = inTuneSignal();
    follow.current = followString();
    holdUntil.current = 0;
    if (tuner) readyChime();
    setDone([]);
    setActive(true);
    setError('');
    try {
      const release = await listen(value => {
        if (session.current === current) heard.current(value);
      }, lowest);
      // Permission can arrive after Stop, dismissal or a new listening session.
      if (session.current !== current) release();
      else current.release = release;
    } catch (e) {
      if (session.current !== current) return;
      stop();
      setError(e instanceof Error ? e.message : 'Could not start the microphone.');
    }
  }

  function switchInstrument(id: string) {
    const next = TUNINGS.find(t => t.id === id);
    if (!next) return;
    setInstrument(id);
    setChosen(null);
    setDone([]);
    if (active) {
      stop();
      void start(lowestFor(next.strings));
    }
  }

  function close() {
    stop();
    dialog.current?.close();
  }

  if (tuner) {
    const good = reading?.tune === 'good', cents = reading ? Math.round(reading.cents) : 0;
    const at = (c: number) => Math.max(8, Math.min(92, 50 + c * .84));
    return <section className={'tuner-page' + (good ? ' good' : '')} aria-labelledby={titleId}>
      <div className="heading">
        <h1 id={titleId}>Tuner<span>.</span></h1>
        <select aria-label="Instrument" value={instrument} onChange={e => switchInstrument(e.target.value)}>
          {TUNINGS.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </div>
      <div className="tuner-meter">
        <span className="side">Low</span><span className="side high">High</span>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {trail.slice(1).map((c, i) => c !== null && trail[i] !== null && Math.abs(c - trail[i]!) < 60
            ? <line key={i} x1={at(trail[i]!)} x2={at(c)} y1={i * 2.5} y2={i * 2.5 + 2.5} className={Math.abs(c) <= 5 ? 'ok' : ''} opacity={1 - i / 44}/> : null)}
        </svg>
        <b className="bubble" aria-hidden="true" style={{left: at(reading?.cents ?? 0) + '%'}}>{!reading ? '–' : good ? '✓' : Math.abs(cents) > 50 ? (cents > 0 ? '←' : '→') : (cents > 0 ? '+' : '−') + Math.abs(cents)}</b>
      </div>
      <div className="tuner-note">{note ? <>{note.name}<small>{note.octave}</small></> : '–'}</div>
      {error ? <p role="alert">{error}</p> : <p role="status">{note ? messages[note.tune] : prompt}</p>}
      {strings.length > 0 && <TunerHead strings={strings} oneSide={!!tuning?.oneSide} now={reading?.string ?? null} good={good} chosen={chosen} done={done}
        onChoose={i => setChosen(chosen === i ? null : i)}/>}
      <button className="primary full" onClick={active ? stop : () => start(lowestFor(strings))}>{active ? 'Stop' : 'Start listening'}</button>
      <p className="hint">Nothing is recorded.</p>
    </section>;
  }

  return <>
    <button className="link pitch-trigger" onClick={() => {
      setError('');
      dialog.current?.showModal();
    }}>{title}</button>
    <dialog ref={dialog} className="pitch-panel" aria-labelledby={titleId} onCancel={stop}
      onClick={e => {
        if (e.target !== e.currentTarget) return;
        const box = e.currentTarget.getBoundingClientRect();
        if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) close();
      }}>
      <div className="heading">
        <h2 id={titleId}>{title}</h2>
        <button className="link" onClick={close}>Close</button>
      </div>
      <div className="pitch-note">{note ? <>{note.name}<small>{note.octave}</small></> : '–'}</div>
      <div className="pitch-scale" aria-hidden="true">
        {note && <i style={{left: Math.max(0, Math.min(100, 50 + note.cents)) + '%'}}/>}
      </div>
      <div className="pitch-labels" aria-hidden="true"><span>Low</span><span>High</span></div>
      {error ? <p role="alert">{error}</p> :
        <p role="status">{note ? messages[note.tune] : prompt}</p>}
      <button className="primary full" onClick={active ? stop : () => start()}>{active ? 'Stop' : 'Start listening'}</button>
      <p className="hint">Nothing is recorded.</p>
    </dialog>
  </>;
}
