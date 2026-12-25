import {useCallback, useEffect, useRef, useState} from 'react';
import {usesFlats} from '../music';
import {listen, noteAt} from '../pitch';

const feedback = {low: 'A little low', good: 'In tune', high: 'A little high'};

export function PitchPanel({readKey}: {readKey: string}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const session = useRef<{release?: () => void} | null>(null);
  const [active, setActive] = useState(false);
  const [hz, setHz] = useState<number | null>(null);
  const [error, setError] = useState('');
  const note = hz === null ? null : noteAt(hz, usesFlats(readKey));

  const stop = useCallback(() => {
    const previous = session.current;
    session.current = null;
    previous?.release?.();
    setActive(false);
    setHz(null);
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

  async function start() {
    const current: {release?: () => void} = {};
    session.current = current;
    setActive(true);
    setError('');
    try {
      const release = await listen(value => {
        if (session.current === current) setHz(value);
      });
      // Permission can arrive after Stop, dismissal or a new listening session.
      if (session.current !== current) release();
      else current.release = release;
    } catch (e) {
      if (session.current !== current) return;
      stop();
      setError(e instanceof Error ? e.message : 'Could not start the microphone.');
    }
  }

  function close() {
    stop();
    dialog.current?.close();
  }

  return <>
    <button className="link pitch-trigger" onClick={() => {
      setError('');
      dialog.current?.showModal();
    }}>Check my pitch</button>
    <dialog ref={dialog} className="pitch-panel" aria-labelledby="pitch-title" onCancel={stop}
      onClick={e => {
        if (e.target !== e.currentTarget) return;
        const box = e.currentTarget.getBoundingClientRect();
        if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) close();
      }}>
      <div className="heading">
        <h2 id="pitch-title">Check my pitch</h2>
        <button className="link" onClick={close}>Close</button>
      </div>
      <div className="pitch-note">{note ? <>{note.name}<small>{note.octave}</small></> : '–'}</div>
      <div className="pitch-scale" aria-hidden="true">
        {note && <i style={{left: (50 + note.cents) + '%'}}/>}
      </div>
      <div className="pitch-labels" aria-hidden="true"><span>Low</span><span>High</span></div>
      {error ? <p role="alert">{error}</p> :
        <p role="status">{note ? feedback[note.tune] : 'Sing or play one note'}</p>}
      <button className="primary full" onClick={active ? stop : start}>{active ? 'Stop' : 'Start listening'}</button>
      <p className="hint">Nothing is recorded.</p>
    </dialog>
  </>;
}
