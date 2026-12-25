import {useCallback, useEffect, useRef, useState} from 'react';
import type {Session} from '@supabase/supabase-js';
import {emptyProgram, emptySong, inputDate, localDate} from './format';
import {MAX_LINKS, cleanLink} from './links';
import {readProfile, type Profile} from './profile';
import {createRefreshCoordinator, startBandRealtime} from './realtime';
import {db} from './supabase';
import type {Item, Program, ReadEntry, Screen, Song, SongNotes, Version} from './types';

/** Everything the screens share: login, band data, live updates, drafts, saving and the reader. */
export function useBand() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [screen, setScreen] = useState<Screen>('home');
  const [beforeSettings, setBeforeSettings] = useState<Screen>('home');
  const [songs, setSongs] = useState<Song[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [songNotes, setSongNotes] = useState<SongNotes[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [items, setItems] = useState<Item[]>([]);

  const [busy, setBusy] = useState(false);
  const [connection, setConnection] = useState('Connecting');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [dirty, setDirty] = useState(false);

  const [edit, setEdit] = useState(emptySong());
  const [prog, setProg] = useState(emptyProgram());
  const [selected, setSelected] = useState('');
  const [month, setMonth] = useState(() => {
    const [year, month] = localDate(new Date()).split('-').map(Number);
    return new Date(year, month - 1, 1);
  });

  const [readIds, setReadIds] = useState<ReadEntry[]>([]);
  const [readIndex, setReadIndex] = useState(0);
  const [readKey, setReadKey] = useState('C');
  const [font, setFont] = useState(() => Number(localStorage.getItem('jband-font') || 18));

  // The instrument chosen on this phone, and the notes being edited for it
  const [profile, setProfile] = useState(() => readProfile(localStorage.getItem('jband-profile')));
  const [noteEdit, setNoteEdit] = useState<SongNotes | null>(null);

  // Loading band data
  const coordinator = useRef<ReturnType<typeof createRefreshCoordinator<any>> | null>(null);
  if (!coordinator.current) {
    coordinator.current = createRefreshCoordinator(
      async () => {
        if (!db) throw Error('Supabase is not configured.');
        const {data, error} = await db.rpc('get_band_snapshot');
        if (error) throw Error(error.message);
        if (!data || !Array.isArray(data.songs) || !Array.isArray(data.song_versions) || !Array.isArray(data.programs) || !Array.isArray(data.program_songs)) {
          throw Error('Invalid server response.');
        }
        return data;
      },
      data => {
        // A database without the song-links migration sends no links.
        setSongs((data.songs as Song[]).map(s => ({...s, links: s.links ?? []})));
        setVersions(data.song_versions as Version[]);
        // A database without the song-notes migration sends no notes.
        setSongNotes((data.song_notes ?? []) as SongNotes[]);
        setPrograms(data.programs as Program[]);
        setItems(data.program_songs as Item[]);
      },
      error => setError('Unable to load band data: ' + (error instanceof Error ? error.message : String(error))),
    );
  }
  const load = useCallback(() => coordinator.current!.request(), []);

  // Login session
  useEffect(() => {
    if (!db) {
      setAuthReady(true);
      return;
    }
    db.auth.getSession().then(({data}) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const {data} = db.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setAuthReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Band access check, live updates, and refresh on reconnect or return to the app
  useEffect(() => {
    if (!session || !db) {
      coordinator.current!.cancel();
      setAuthorized(null);
      setSongs([]);
      setVersions([]);
      setSongNotes([]);
      setNoteEdit(null);
      setPrograms([]);
      setItems([]);
      return;
    }
    let active = true;
    setAuthorized(null);
    db.rpc('is_band_member').then(({data, error}) => {
      if (active) {
        setAuthorized(!error && data === true);
        if (error) setError('Authorization check failed: ' + error.message);
      }
    });
    load();
    const stop = startBandRealtime(db, session.access_token, () => { void load(); }, status => {
      setConnection(
        status === 'SUBSCRIBED' ? 'Live'
          : status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED' ? 'Reconnecting'
            : 'Connecting',
      );
    });
    const online = () => {
      setConnection('Reconnecting');
      void load();
    };
    const offline = () => setConnection('Offline');
    const foreground = () => {
      if (document.visibilityState === 'visible') void load();
    };
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    document.addEventListener('visibilitychange', foreground);
    return () => {
      active = false;
      stop();
      coordinator.current!.cancel();
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      document.removeEventListener('visibilitychange', foreground);
    };
  }, [session, load]);

  // Warn before closing the page with unsaved changes
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => {
    localStorage.setItem('jband-font', String(font));
  }, [font]);

  // Keep the phone screen on while reading
  useEffect(() => {
    if (screen !== 'reader' || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let active = true;
    const get = () => {
      if (document.visibilityState === 'visible') {
        navigator.wakeLock.request('screen').then(x => {
          if (active) lock = x;
          else x.release();
        }).catch(() => {});
      }
    };
    get();
    document.addEventListener('visibilitychange', get);
    return () => {
      active = false;
      lock?.release();
      document.removeEventListener('visibilitychange', get);
    };
  }, [screen]);

  // Helpers
  const keepDraft = () => dirty && !confirm('Discard unsaved changes?');
  const go = (s: Screen) => {
    if (keepDraft()) return;
    setDirty(false);
    setNoteEdit(null);
    setError('');
    // Going back to a half-typed form would show it empty, so those return to their list.
    if (s === 'settings' && screen !== 'settings') setBeforeSettings(screen === 'songEdit' ? 'songs' : screen === 'programEdit' ? 'programs' : screen);
    setScreen(s);
  };
  const leaveSettings = () => go(beforeSettings);
  const action = async (run: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await run();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const check = (e: {message: string} | null) => {
    if (e) throw new Error(e.message);
  };
  const saved = () => {
    setDirty(false);
    setNotice('Saved successfully');
    setTimeout(() => setNotice(''), 3500);
  };

  // Account
  const signIn = () => action(async () => {
    if (!db) return;
    const {error} = await db.auth.signInWithPassword({email, password});
    check(error);
    setPassword('');
  });
  const signOut = () => db?.auth.signOut();

  // Songs
  const editSong = (song?: Song, version?: Version) => {
    if (keepDraft()) return;
    setEdit(song ? {
      id: song.id,
      revision: song.revision,
      title: song.title,
      artist: song.artist,
      original_key: song.original_key,
      tempo: song.tempo?.toString() || '',
      versionId: version?.id || '',
      versionRevision: version?.revision || 0,
      versionName: version?.name || 'Original',
      versionKey: version?.key || song.original_key,
      content: version?.content || '',
      raw_import: version?.raw_import || '',
      links: song.links,
    } : emptySong());
    setDirty(false);
    setScreen('songEdit');
  };
  const changeEdit = (x: Partial<typeof edit>) => {
    setEdit(now => ({...now, ...x}));
    setDirty(true);
  };
  const saveSong = () => action(async () => {
    if (!db) return;
    if (!edit.title.trim() || !edit.versionName.trim() || !edit.content.trim()) throw Error('Title, version name and song content are required.');
    const links = [...new Set(edit.links.map(cleanLink))];
    if (links.includes(null)) throw Error('One of the reference links is not a web address.');
    if (links.length > MAX_LINKS) throw Error(`A song can have up to ${MAX_LINKS} reference links.`);
    const {data, error} = await db.rpc('save_song', {
      p_id: edit.id || null,
      p_revision: edit.revision,
      p_title: edit.title.trim(),
      p_artist: edit.artist.trim(),
      p_original_key: edit.original_key,
      p_tempo: edit.tempo ? Number(edit.tempo) : null,
      p_version_id: edit.versionId || null,
      p_version_revision: edit.versionRevision,
      p_version_name: edit.versionName.trim(),
      p_version_key: edit.versionKey,
      p_content: edit.content,
      p_raw_import: edit.raw_import,
      p_links: links,
    });
    check(error);
    if (!data) throw Error('Save failed');
    saved();
    setScreen('songs');
  });

  // Instrument profile and notes
  const notesFor = (songId: string) => songNotes.find(n => n.song_id === songId && n.instrument === profile);
  /** Closes the notes being edited. Returns false if the player wants to keep typing. */
  const closeNotes = () => {
    if (!noteEdit) return true;
    if (keepDraft()) return false;
    setDirty(false);
    setNoteEdit(null);
    return true;
  };
  const chooseProfile = (p: Profile | null) => {
    if (!closeNotes()) return;
    if (p) localStorage.setItem('jband-profile', p);
    else localStorage.removeItem('jband-profile');
    setProfile(p);
  };
  const editNotes = (songId: string) => {
    if (!profile || !closeNotes()) return;
    setNoteEdit(notesFor(songId) ?? {song_id: songId, instrument: profile, notes: '', revision: 0});
  };
  const changeNotes = (notes: string) => {
    if (!noteEdit) return;
    setNoteEdit({...noteEdit, notes});
    setDirty(true);
  };
  const saveNotes = () => action(async () => {
    if (!db || !noteEdit) return;
    if (noteEdit.notes.length > 5000) throw Error('Notes can be up to 5000 characters.');
    const {error} = await db.rpc('save_song_notes', {
      p_song_id: noteEdit.song_id,
      p_instrument: noteEdit.instrument,
      p_notes: noteEdit.notes.trim(),
      p_revision: noteEdit.revision,
    });
    check(error);
    saved();
    setNoteEdit(null);
  });

  // Programs
  const setlist = (programId: string) => items.filter(x => x.program_id === programId).sort((a, b) => a.position - b.position);
  const editProgram = (p?: Program, date?: string) => {
    if (keepDraft()) return;
    setProg(p ? {
      id: p.id,
      revision: p.revision,
      title: p.title,
      starts: inputDate(p.starts_at),
      location: p.location,
      notes: p.notes,
      items: setlist(p.id).map(x => ({...x})),
    } : {...emptyProgram(), starts: (date || localDate(new Date())) + 'T18:00'});
    setDirty(false);
    setScreen('programEdit');
  };
  const changeProg = (x: Partial<typeof prog>) => {
    setProg({...prog, ...x});
    setDirty(true);
  };
  const saveProgram = () => action(async () => {
    if (!db) return;
    if (!prog.title.trim() || !prog.starts) throw Error('Enter a program name and date/time.');
    const {error} = await db.rpc('save_program', {
      p_id: prog.id || null,
      p_revision: prog.revision,
      p_title: prog.title.trim(),
      p_starts_at: new Date(prog.starts + (prog.starts.length === 16 ? ':00' : '') + '+05:30').toISOString(),
      p_location: prog.location,
      p_notes: prog.notes,
      p_songs: prog.items,
    });
    check(error);
    saved();
    setScreen('programs');
  });
  const openProgram = (id: string) => {
    setSelected(id);
    go('detail');
  };

  const del = async (table: 'songs' | 'song_versions' | 'programs', id: string, revision: number, label: string) => {
    if (!confirm(`Delete ${label}? This cannot be undone.`)) return;
    await action(async () => {
      if (!db) return;
      const {data, error} = await db.rpc('delete_band_item', {p_table: table, p_id: id, p_revision: revision});
      check(error);
      if (!data) throw Error('Conflict: this item changed or was deleted. Reload and review it.');
      saved();
      setScreen(table === 'programs' ? 'programs' : 'songs');
    });
  };

  // Reader
  const startRead = (list: ReadEntry[], index = 0) => {
    if (!list.length) return;
    setReadIds(list);
    setReadIndex(index);
    setReadKey(list[index].key);
    setScreen('reader');
    window.scrollTo(0, 0);
  };
  const moveRead = (n: number) => {
    const i = readIndex + n;
    if (i >= 0 && i < readIds.length && closeNotes()) {
      setReadIndex(i);
      setReadKey(readIds[i].key);
      window.scrollTo(0, 0);
    }
  };
  const smallerText = () => setFont(Math.max(14, font - 2));
  const largerText = () => setFont(Math.min(32, font + 2));

  return {
    configured: Boolean(db),
    session, authReady, authorized, email, setEmail, password, setPassword, signIn, signOut,
    screen, go, leaveSettings, busy, connection, notice, error, setError,
    songs, versions, programs, items, query, setQuery,
    edit, editSong, changeEdit, saveSong,
    prog, editProgram, changeProg, saveProgram, setlist, selected, setSelected, openProgram, month, setMonth,
    del,
    profile, chooseProfile, notesFor, noteEdit, editNotes, changeNotes, closeNotes, saveNotes,
    readIds, readIndex, readKey, setReadKey, startRead, moveRead, font, smallerText, largerText,
  };
}

export type Band = ReturnType<typeof useBand>;
