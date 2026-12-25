# J Band V1 — complete and deployed

Private worship-band library and program planner. "J" stands for Jesus.

J Band is a private music and event management app for one worship band: one place for songs, lyrics and chords, rehearsals, programs and setlists, instead of scattered documents and messaging apps. It works on desktop and mobile and can be installed on a phone like a normal app.

On Home or in a song, open **Tuner** and start listening. Play one string at a time, tap a string to lock it or tap again for automatic detection. Choose **Any other** to tune to the nearest note. Nothing is recorded.

**Stack:** React + TypeScript, Vite 6.4.5, CSS-based responsive interface, PWA. Supabase (PostgreSQL 17, Supabase Auth, Row Level Security, PostgreSQL RPC functions, Supabase Realtime Broadcast). Cloudflare Pages, HTTPS, with separate testing and production deployments. Free / low-cost infrastructure.

**This repository is public code. The app itself is private:** one shared band account, public sign-up disabled, and unauthorized accounts cannot access band data. Never put a password, secret key, or service-role key in this repository or in frontend environment variables — only the Supabase publishable/anon key belongs in the browser build, and Row Level Security is the security boundary.

## Status — V1 complete (November 2026)

V1 is functionally complete and deployed, and was tested in production by the owner.

Owner-verified in production:

- Private login, persistent sessions, and logout
- Home, song creation and saving
- Desktop and phone use, and installable on a phone in a standalone window
- Song changes syncing between devices, with Realtime showing "Live"
- Calendar and programs, and setlist functionality

Development test reports (Codex-reported, not independent proof): 42 unit tests and 17 mocked Playwright tests, plus local PostgreSQL security verification and music parsing/transposition checks.

### Not in V1, and still to verify

- Member selection and My Space are not completed V1 features (early prototypes only). There are no individual member accounts or permissions, and a shared account cannot identify individual edits.
- Full offline song access is **not** a verified V1 feature. Internet is required for band data; the service worker caches only the application shell.
- A final live security audit is still pending, including negative authorization testing (an unauthorized account must not access band data), logout/session-expiry checks, and account-recovery tests.
- Separate iOS / iPhone and Safari testing has not been documented.
- Complex chord formatting still needs edge-case testing, and simultaneous-edit conflict handling, network interruptions, and Realtime reconnection still need testing in practice.
- No native Android/iOS apps, no automatic scrolling or advanced performance controls, no financial/payment management, and no advanced analytics.

## Features

### Songs

- Add, edit, and delete songs; search by title or artist
- Song metadata, original key, and tempo (BPM)
- Up to 10 reference links (YouTube and similar) saved with each song
- An instrument chosen on each phone, with notes for each instrument on every song
- Multiple versions of a song, with lyrics and chords
- Paste lyrics and chords into the editor, with a formatted preview
- Open song versions in a performance-friendly reader

### Chords and transposition

- Chord-aware display, change the displayed key, transpose up/down, reset to original
- Font-size adjustment, with a warning when transposition may affect spacing/alignment

### Performance mode

- Minimal dark interface, large readable lyrics and chords, adjustable font, transposition, fullscreen option, wake-lock where permitted, previous/next song navigation
- Pure black, no glass effects behind lyrics — readability over decoration

### Programs, setlists, and calendar

- Create, edit, and delete programs (name, date/time, location, notes), with upcoming and past views
- Setlists: add songs, select versions, choose display keys, arrange order, save, and open songs in the reader
- Browse programs by date, create programs for selected dates, and view upcoming and historical events

### Realtime

- Supabase Realtime via a private, payload-free Broadcast channel on topic `jband-changes`. Clients fetch an updated snapshot via `get_band_snapshot` on a notification. No private song content is sent in Realtime events.
- Band tables are deliberately kept out of the Postgres Changes publication, because its DELETE notifications are not protected by row-level filtering.

## Database

5 tables: `band_authorized_accounts` (access allowlist), `songs`, `song_versions`, `programs`, `program_songs`.

RPCs: `is_band_member`, `save_song`, `save_program`, `delete_band_item`, `get_band_snapshot`.

Row Level Security is enabled on all 5 tables. Direct client writes are restricted; mutations go through authorized functions, with revision checks for conflicting edits.

Environments must stay separate. Never copy test data into production without approval, and never experiment directly in production.

- **Test:** Supabase project `jband-test`, test site `https://jband-app.pages.dev`
- **Production:** Supabase project `jband-prod`, Mumbai region. Production migration `jband_initial` (version `20261107131239`) was applied successfully, without copying testing data.
- **Song links:** `supabase/migrations/202612250001_song_links.sql` must be applied to a project before the app version that uses reference links is deployed there. Without it, saving any song fails. The older app version keeps working after it is applied.
- **Instrument notes:** apply `supabase/migrations/202612250002_song_notes.sql` after the song links one, before the app version with instrument profiles is deployed. Without it, saving notes fails; everything else works.

## Project structure

```
src/main.tsx         starts the app and registers the service worker
src/App.tsx          login and access checks, header, navigation and current screen
src/screens/         one file per screen
src/useBand.ts       shared state, data loading, saving, login and live updates
src/supabase.ts      Supabase client
src/format.ts        India-time dates, key list and empty drafts
src/types.ts         shared types
src/links.ts         reference link checks and names
src/profile.ts       instruments and what each player sees
src/music.ts         deterministic paste parser and transposition
src/realtime.ts      private broadcast invalidation registration
src/music.test.ts    parser and transpose unit tests
src/style.css        responsive visual styles
supabase/migrations/ SQL schema, policies, revision triggers and atomic RPCs
public/              manifest, icons and shell-only service worker
tests/               mocked browser workflows and local database harness
```

CSS is custom rather than Tailwind; long chord/lyric lines scroll inside the reader.

## Local setup

Requires Node 20+ and npm. Run `npm ci`, copy `.env.example` to `.env.local`, and fill in the project URL and **publishable/anon** key. Never put a service-role/secret key or a password in Vite variables. Run `npm run dev`. An unset configuration shows a setup message. The public key is intentionally visible in the browser; RLS is the security boundary.

## Supabase setup (owner action; use a fresh project for a new install)

1. Create a Supabase project; secure its dashboard and enable backups appropriate to your needs. In Authentication settings disable public sign-ups, including all unnecessary providers. Configure email/password login. Use Authentication > Users to create the single shared account securely, with a strong password, and communicate credentials privately. Never put credentials in source code.
2. After approving a database change, apply the migration through the SQL editor or a migration workflow as a privileged owner. **Do not re-run a migration on a project where it has already been applied, and do not edit migration history:** prepare and review a separate forward-only migration against that project's actual state. The migration uses private Realtime Broadcast and requires the Supabase `realtime.messages`, `realtime.topic()` and `realtime.send()` resources. **Do not add private band tables to the Postgres Changes publication**: its DELETE notifications are not protected by row-level filtering. Enable private Realtime channels and check all existing Realtime policies for permissive access. If the project differs, review and adapt before applying.
3. Obtain the shared account UUID from Authentication > Users, then run as database owner (replace with that actual UUID):
   ```sql
   insert into public.band_authorized_accounts(user_id) values ('<shared-account-uuid>');
   ```
   This table is not accessible to browser roles. `is_band_member()` checks `auth.uid()` against it; RLS permits only that account. Other authenticated accounts are not authorized. Keep the allowlist to one account. Deleting the Auth user cascades to the allowlist. The security-definer function has a fixed empty search path.
4. Verify Data API table grants and RPC execute permissions in your project; test anon and an unrelated authenticated user cannot read or write any band data. Sign in as the authorized account and test access. The migration revokes browser-role writes and exposes security-definer transactional RPCs with an explicit account-allowlist check and fixed search path. Read access uses RLS. The RPCs check revisions; a stale save returns an error. When editing, copy your unsaved work if needed, leave the editor, reload the latest item, and manually reconcile before retrying. No individual edit attribution is possible with shared credentials.
5. Set `.env.local` with the project URL and publishable/anon key. Test locally. Do not share `.env.local`, credentials or the service-role key. Supabase Auth persists its session using the SDK's browser storage; use device security and sign out on shared devices. Access tokens on a compromised device remain a risk.

## Cloudflare Pages

Use framework preset Vite, build command `npm run build`, output directory `dist`, Node 20 or later, and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as build environment variables. Deploy over HTTPS, with separate test and production deployments. Set appropriate Supabase authentication URL settings if needed. Verify the deployed URL before sharing credentials.

## Usage

- Create a song, paste source in the first box, press **Format paste into editor**, and review/correct the editable content and live preview. The unmodified source is saved separately. Bracketed ChordPro chords and standard separate chord lines are recognized; ambiguous lines are retained as lyrics with a warning. Formatting replaces the editor after confirmation. Enter headings in brackets. Title auto-detection is limited to ChordPro title directives. A bare single A–G or `Am` counts as a chord in a song that writes chord lines above the words, unless it sits right under a chord line. Otherwise it is kept as lyrics with a warning. To mark one as a chord, enter `{chord:G}` (or the intended token) on its own line. ChordPro single-chord lines are serialized in this notation.
- Each song has separate versions; editing a version also edits the song's shared metadata. Versions in a setlist cannot be deleted until removed from the program. A song in a setlist similarly cannot be deleted. Changes to a version affect programs referring to that version; the program-specific display key does not alter it.
- Calendar and programs are the same records. Date/time input is interpreted as Asia/Kolkata and stored as UTC. Tap a calendar date to create an event; tap an event to view and edit it. Use the arrows in the program editor to reorder songs.
- Reader uses a black screen, font controls, transposition and ordered navigation. Wake Lock and full screen are best effort and browser dependent; iOS Safari may not support full screen. No audio is played. Font size is device-local.
- Install: Android Chrome menu > Install app / Add to Home screen; iPhone Safari Share > Add to Home Screen. The service worker caches only the application shell; **offline song data and editing are not supported**. Signing in and accessing band data require a connection.

## Validation and known limitations

`npm run build`, `npm test`, `npx playwright install --with-deps chromium`, `npm run test:e2e`. Browser tests check the login page at 360, 375, 390, 428, 768 and 1440px and several authenticated screens at 360px, using a mock endpoint. They do not verify real authentication or backend interactions. The unit suite tests parser and transpose cases; browser workflows use an in-memory HTTP mock, not Supabase. The separate local PostgreSQL script exercises RLS and transactional routines using a simplified Supabase auth harness. Real Supabase end-to-end tests, actual cross-device Realtime, reconnection, deployed permissions and physical-device tests are still needed for the hardening items listed above.

Chord placement uses a monospaced, whitespace-based representation, not a structured grapheme-aware notation engine. Adjacent expanding chords can overlap or shift; ChordPro chords at the same position, complex Unicode shaping (including Malayalam), and ambiguous mixed chord/lyric lines may not align precisely. Manually inspect and correct the editable content, and test songs on actual devices before performance. Transposition changes only lines identified as chord-only, and returns the original content unchanged in storage.

The browser can preserve unsaved changes on a rejected save, but session expiry, browser crashes, forced reloads, and operating-system termination can still lose drafts. Realtime-triggered refresh is not proven under high-volume events or mobile reconnects; list reads use a single stable SQL snapshot, but lost notifications can still leave a device stale until a refresh. Always verify live behavior before use.

## Pre-release checklists (historical)

[RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) and [SUPABASE_TEST_PLAN.md](SUPABASE_TEST_PLAN.md) are the pre-release owner checklists, written before V1 was deployed. Their "do not use real band data until this checklist passes" warnings are superseded by the V1 status above; they are kept here as the record of what was checked before release. Changes to the initial migration are intended for a **fresh, unapplied** project. If the previous migration has already been applied anywhere, do not re-run it or edit migration history: prepare and review a separate forward-only migration against that project's actual state.

## Realtime notes

The app uses a private `jband-changes` Broadcast channel. Statement triggers send only `{}` as an invalidation; the client refetches through an allowlist-checked snapshot RPC on a notification, successful subscription, foreground and online event. Direct table reads are protected by RLS. Old subscriptions are cleaned up on session changes and fetched lists replace the previous lists. The migration deliberately keeps private tables out of the `supabase_realtime` Postgres Changes publication because DELETE events are not row-filtered. See the [Supabase Postgres Changes documentation](https://supabase.com/docs/guides/realtime/postgres-changes) and [Realtime Authorization](https://supabase.com/docs/guides/realtime/authorization). In Realtime settings disable public access and review *all* `realtime.messages` policies: permissive policies combine with OR, so another broad policy could expose the topic. Do not assume topic secrecy is security. Validate as anonymous, unrelated authenticated and authorized accounts on an actual project.

For the latest test execution and exact owner-approved live test procedures, see [SUPABASE_TEST_PLAN.md](SUPABASE_TEST_PLAN.md). Foreground, online, subscription and notification refreshes are coalesced while a request is in flight; stale responses and old-session responses are suppressed. Live delivery and browser lifecycle behavior require actual device tests.

## Project rules

- Do not overwrite the production database, and do not experiment directly in production.
- Do not copy testing data into production without approval.
- Do not change production authentication without approval.
- Do not redesign the existing UI without approval.
- Do not expose passwords, access tokens, or secret keys.
- Avoid paid infrastructure unless explicitly approved.
- Keep development changes small and testable, and test new features before a production release.
- Do not automatically implement V2 features.
