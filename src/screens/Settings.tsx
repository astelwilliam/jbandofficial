import {PROFILES} from '../profile';
import type {Band} from '../useBand';

export function Settings({band}: {band: Band}) {
  const {font, smallerText, largerText, signOut, leaveSettings} = band;
  return <>
    <button className="back" onClick={leaveSettings}>← Back</button>
    <div className="eyebrow">MAKE IT YOURS</div>
    <h1>Settings<span>.</span></h1>
    <section className="profile-choice" aria-labelledby="profile-title">
      <h2 id="profile-title">What do you play?</h2>
      <p className="hint">Saved on this device. Vocal and Drums hide chords.</p>
      <div>
        {[...PROFILES, {id: null, name: 'Show everything'}].map(({id, name}) =>
          <button key={name} aria-pressed={band.profile === id} onClick={() => band.chooseProfile(id)}>{name}</button>)}
      </div>
    </section>
    <div className="card">
      <h2>Reading size</h2>
      <p className="muted">Saved on this device.</p>
      <div className="actions"><button onClick={smallerText}>A−</button><span>{font}px</span><button onClick={largerText}>A+</button></div>
    </div>
    <div className="card">
      <h2>Install J Band</h2>
      <p><b>iPhone:</b> Open this site in Safari, tap Share, then Add to Home Screen.</p>
      <p><b>Android:</b> Open in Chrome and choose Install app or Add to Home screen from the browser menu.</p>
      <p className="hint">Internet is required for band data. Offline song access is not supported.</p>
    </div>
    <div className="card">
      <h2>Private band account</h2>
      <p className="muted">A shared account cannot identify individual edits.</p>
      <button onClick={() => { if (confirm('Sign out on this device?')) signOut(); }}>Sign out</button>
    </div>
  </>;
}
