import type {Profile} from './profile';

export type Song = {id: string; title: string; artist: string; original_key: string; tempo: number | null; links: string[]; revision: number};
export type Version = {id: string; song_id: string; name: string; key: string; content: string; raw_import: string; revision: number};
export type SongNotes = {song_id: string; instrument: Profile; notes: string; revision: number};
export type Program = {id: string; title: string; starts_at: string; location: string; notes: string; revision: number};
export type Item = {id?: string; program_id?: string; song_id: string; song_version_id: string; position: number; display_key: string};
export type ReadEntry = {version: string; key: string};
export type Screen = 'home' | 'songs' | 'calendar' | 'programs' | 'tuner' | 'settings' | 'songEdit' | 'programEdit' | 'detail' | 'reader';
