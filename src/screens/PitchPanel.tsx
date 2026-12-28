import {CHIME_HOLD, chime, readyChime} from '../sound';
import {TUNINGS, followString, inTuneSignal, lowestFor, readTuner, stringName, type StringPitch} from '../tuner';
import {useId, useCallback, useEffect, useRef, useState} from 'react';
import {usesFlats} from '../music';
import {listen, noteAt} from '../pitch';

const feedback = {low: 'A little low', good: 'In tune', high: 'A little high'};

const stringFeedback = {low: 'Too low, tighten', good: 'In tune', high: 'Too high, loosen'};
const otherFeedback = {low: 'Too low', good: 'In tune', high: 'Too high'};

type Props = {readKey: string; tuner?: never} | {tuner: 'bass' | 'guitar'; readKey?: never};

export function PitchPanel({readKey, tuner}: Props) {
  const titleId = useId();
  const title = tuner ? 'Tuner' : 'Check my pitch';
  const [instrument, setInstrument] = useState<string>(tuner ?? '');
  const [chosen, setChosen] = useState<number | null>(null);
  const strings = TUNINGS.find(t => t.id === instrument)?.strings ?? [];
  const dialog = useRef<HTMLDialogElement>(null);
  const session = useRef<{release?: () => void} | null>(null);
  const [active, setActive] = useState(false);
  const [pitch, setPitch] = useState<StringPitch | null>(null);
  const [error, setError] = useState('');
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
    if (tuner && signal.current(next && readTuner(next.hz, strings, chosen, next.slack))) {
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
    if (active) {
      stop();
      void start(lowestFor(next.strings));
    }
  }

  function close() {
    stop();
    dialog.current?.close();
  }

  return <>
    <button className={tuner ? undefined : 'link pitch-trigger'} onClick={() => {
      setError('');
      if (tuner) {
        setInstrument(tuner);
        setChosen(null);
      }
      dialog.current?.showModal();
    }}>{tuner && <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3v7a4 4 0 0 0 8 0V3M12 14v7"/></svg></span>}{title}</button>
    <dialog ref={dialog} className={tuner ? 'pitch-panel tuner' + (reading?.tune === 'good' ? ' in-tune' : '') : 'pitch-panel'} aria-labelledby={titleId} onCancel={stop}
      onClick={e => {
        if (e.target !== e.currentTarget) return;
        const box = e.currentTarget.getBoundingClientRect();
        if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) close();
      }}>
      <div className="heading">
        <h2 id={titleId}>{title}</h2>
        <button className="link" onClick={close}>Close</button>
      </div>
      {tuner && <>
        <label>Instrument
          <select value={instrument} onChange={e => switchInstrument(e.target.value)}>
            {TUNINGS.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        {strings.length > 0 && <div className="tuner-strings" role="group" aria-label="Strings">
          {strings.map((midi, i) => <button key={midi} aria-pressed={chosen === i}
            aria-label={stringName(midi) + ', string ' + (strings.length - i)}
            aria-current={reading?.string === i}
            onClick={() => setChosen(chosen === i ? null : i)}>{stringName(midi)}</button>)}
        </div>}
      </>}
      <div className="pitch-note">{note ? <>{note.name}<small>{note.octave}</small></> : '–'}</div>
      <div className="pitch-scale" aria-hidden="true">
        {note && <i style={{left: Math.max(0, Math.min(100, 50 + note.cents)) + '%'}}/>}
      </div>
      <div className="pitch-labels" aria-hidden="true"><span>Low</span><span>High</span></div>
      {error ? <p role="alert">{error}</p> :
        <p role="status">{note ? messages[note.tune] : prompt}</p>}
      <button className="primary full" onClick={active ? stop : () => start(tuner ? lowestFor(strings) : undefined)}>{active ? 'Stop' : 'Start listening'}</button>
      <p className="hint">Nothing is recorded.</p>
    </dialog>
  </>;
}
