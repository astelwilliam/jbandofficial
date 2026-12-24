import type {Band} from '../useBand';

export function Login({band}: {band: Band}) {
  const {email, setEmail, password, setPassword, signIn, error, busy} = band;
  return <main className="auth">
    <div className="mark">J</div>
    <div className="eyebrow">A SPACE FOR YOUR WORSHIP</div>
    <h1>Music brings<br/>us together.</h1>
    <p>Your band's songs, programs and moments, all in one place.</p>
    <form onSubmit={e => { e.preventDefault(); signIn(); }}>
      <label>Band email<input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com"/></label>
      <label>Password<input type="password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Your shared password"/></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary full" disabled={busy}>Sign in to J Band →</button>
    </form>
    <small>PRIVATE ACCESS · FOR BAND MEMBERS ONLY</small>
  </main>;
}
