import type {Band} from '../useBand';

export function Settings({band}: {band: Band}) {
  const {font, smallerText, largerText, signOut} = band;
  return <>
    <div className="eyebrow">MAKE IT YOURS</div>
    <h1>Settings<span>.</span></h1>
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
