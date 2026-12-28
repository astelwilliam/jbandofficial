import {Calendar} from './screens/Calendar';
import {Home} from './screens/Home';
import {Login} from './screens/Login';
import {PitchPanel} from './screens/PitchPanel';
import {ProgramDetail} from './screens/ProgramDetail';
import {ProgramEdit} from './screens/ProgramEdit';
import {Programs} from './screens/Programs';
import {Reader} from './screens/Reader';
import {Settings} from './screens/Settings';
import {SongEdit} from './screens/SongEdit';
import {Songs} from './screens/Songs';
import {useBand} from './useBand';

const tabs = [['home', '⌂', 'Home'], ['songs', '♫', 'Songs'], ['calendar', '▦', 'Calendar'], ['programs', '☷', 'Programs']] as const;

export default function App() {
  const band = useBand();
  const {authReady, configured, session, authorized, signOut, screen, go, connection, error, setError, notice} = band;

  if (!authReady) return <div className="center">Loading J Band…</div>;
  if (!configured) return <div className="center"><h1>J Band</h1><p>Supabase is not configured. See README and add the environment variables.</p></div>;
  if (!session) return <Login band={band}/>;
  if (authorized === null) return <div className="center">Checking band access…</div>;
  if (!authorized) {
    return <div className="center">
      <h1>Access unavailable</h1>
      <p>This account is not authorized for this band, or authorization could not be checked. Contact the band owner.</p>
      <p>{error}</p>
      <button onClick={() => signOut()}>Sign out</button>
    </div>;
  }
  if (screen === 'reader') return <Reader band={band}/>;

  return <div className="app">
    <header className="top">
      <div className="brand"><span className="brandmark">J</span><div>J BAND<small>YOUR MUSIC, TOGETHER</small></div></div>
      <button className="settings" aria-label="Settings" onClick={() => go('settings')}>⚙</button>
    </header>
    <div className="status"><span className={connection === 'Live' ? 'dot live' : 'dot'}/>{connection} <span> · Private band space</span></div>
    <main>
      {error && <div className="error" role="alert">{error} <button onClick={() => setError('')}>×</button></div>}
      {notice && <div className="success" role="status">{notice}</div>}
      {screen === 'home' && <Home band={band}/>}
      {screen === 'songs' && <Songs band={band}/>}
      {screen === 'songEdit' && <SongEdit band={band}/>}
      {screen === 'calendar' && <Calendar band={band}/>}
      {screen === 'programs' && <Programs band={band}/>}
      {screen === 'detail' && <ProgramDetail band={band}/>}
      {screen === 'tuner' && <PitchPanel tuner={band.profile === 'bass' ? 'bass' : 'guitar'}/>}
      {screen === 'programEdit' && <ProgramEdit band={band}/>}
      {screen === 'settings' && <Settings band={band}/>}
    </main>
    <nav>
      {tabs.map(([id, icon, label]) => <button key={id} className={screen === id ? 'active' : ''} onClick={() => go(id)}><span>{icon}</span>{label}</button>)}
      <button className={screen === 'tuner' ? 'active' : ''} onClick={() => go('tuner')}><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3v7a4 4 0 0 0 8 0V3M12 14v7"/></svg></span>Tuner</button>
    </nav>
  </div>;
}
