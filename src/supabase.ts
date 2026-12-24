import {createClient} from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** null when the environment variables are missing; App shows a setup message. */
export const db = url && anon ? createClient(url, anon) : null;
