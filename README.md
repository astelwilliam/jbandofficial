# J Band V1 — standalone beta candidate

Private worship-band library and program planner. React, TypeScript, Vite, Supabase Auth/Postgres/Realtime and a PWA shell. **This is not yet a verified deployable beta**: the repository was inaccessible, no Supabase project was provided, the SQL has not been applied to a Supabase project, and authenticated CRUD, RLS, concurrency and live two-device synchronization have not been verified against Supabase. Complete the verification checklist below before real use. CSS is custom rather than the requested Tailwind; long chord/lyric lines scroll inside the reader.

## Project structure

```
src/main.tsx         screens, Supabase client, data operations and Realtime
src/music.ts         deterministic paste parser and transposition
src/realtime.ts      private broadcast invalidation registration
src/music.test.ts    parser and transpose unit tests
src/style.css        responsive visual styles
supabase/migrations/ SQL schema, policies, revision triggers and atomic RPCs
public/              manifest, icons and shell-only service worker
tests/               mocked browser workflows and local database harness
```

## Local setup

Requires Node 20+ and npm. Run `npm ci`, copy `.env.example` to `.env.local`, and fill in the project URL and **publishable/anon** key. Never put a service-role/secret key or a password in Vite variables. Run `npm run dev`. An unset configuration shows a setup message. The public key is intentionally visible in the browser; RLS is the security boundary.

## Supabase setup (owner action; use a fresh project)

1. Create a Supabase project; secure its dashboard and enable backups appropriate to your needs. In Authentication settings disable public sign-ups, including all unnecessary providers. Configure email/password login. Use Authentication > Users to create the single shared account securely, with a strong password, and communicate credentials privately. Never put credentials in source code.
2. After approving a database change, apply `supabase/migrations/202611060001_initial.sql` through the SQL editor or a migration workflow as a privileged owner. **No remote migrations have been run by this project.** The migration uses private Realtime Broadcast and requires the Supabase `realtime.messages`, `realtime.topic()` and `realtime.send()` resources. **Do not add private band tables to the Postgres Changes publication**: its DELETE notifications are not protected by row-level filtering. Enable private Realtime channels and check all existing Realtime policies for permissive access. If the project differs, review and adapt before applying.
3. Obtain the shared account UUID from Authentication > Users, then run as database owner (replace with that actual UUID):
   ```sql
   insert into public.band_authorized_accounts(user_id) values ('<shared-account-uuid>');
   ```
   This table is not accessible to browser roles. `is_band_member()` checks `auth.uid()` against it; RLS permits only that account. Other authenticated accounts are not authorized. Keep the allowlist to one account. Deleting the Auth user cascades to the allowlist. The security-definer function has a fixed empty search path.
4. Verify Data API table grants and RPC execute permissions in your project; test anon and an unrelated authenticated user cannot read or write any band data. Sign in as the authorized account and test access. The migration revokes browser-role writes and exposes security-definer transactional RPCs with an explicit account-allowlist check and fixed search path. Read access uses RLS. The RPCs check revisions; a stale save returns an error. When editing, copy your unsaved work if needed, leave the editor, reload the latest item, and manually reconcile before retrying. No individual edit attribution is possible with shared credentials.
5. Set `.env.local` with the project URL and publishable/anon key. Test locally. Do not share `.env.local`, credentials or the service-role key. Supabase Auth persists its session using the SDK's browser storage; use device security and sign out on shared devices. Access tokens on a compromised device remain a risk.

## Cloudflare Pages

After owner's approval to push and deploy, connect the intended GitHub repository (the standalone workspace is not integrated with it). Use framework preset Vite, build command `npm run build`, output directory `dist`, Node 20 or later, and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as build environment variables. Deploy over HTTPS. Set appropriate Supabase authentication URL settings if needed. Verify the deployed URL and perform the checklist before sharing credentials.

## Usage

- Create a song, paste source in the first box, press **Format paste into editor**, and review/correct the editable content and live preview. The unmodified source is saved separately. Bracketed ChordPro chords and standard separate chord lines are recognized; ambiguous lines are retained as lyrics with a warning. Formatting replaces the editor after confirmation. Enter headings in brackets. Title auto-detection is limited to ChordPro title directives. Bare single A–G and `Am` are ambiguous and are kept as lyrics with a warning. To mark one as a chord, enter `{chord:G}` (or the intended token) on its own line. ChordPro single-chord lines are serialized in this notation. Review older saved plain one-token chord lines and mark them explicitly; their original intent cannot be inferred safely.
- Each song has separate versions; editing a version also edits the song's shared metadata. Versions in a setlist cannot be deleted until removed from the program. A song in a setlist similarly cannot be deleted. Changes to a version affect programs referring to that version; the program-specific display key does not alter it.
- Calendar and programs are the same records. Date/time input is interpreted as Asia/Kolkata and stored as UTC. Tap a calendar date to create an event; tap an event to view and edit it. Use the arrows in the program editor to reorder songs.
- Reader uses a black screen, font controls, transposition and ordered navigation. Wake Lock and full screen are best effort and browser dependent; iOS Safari may not support full screen. No audio is played. Font size is device-local.
- Install: Android Chrome menu > Install app / Add to Home screen; iPhone Safari Share > Add to Home Screen. The service worker caches only the application shell; **offline song data and editing are not supported**. Signing in and accessing band data require a connection.

## Validation and known limitations

`npm run build`, `npm test`, `npx playwright install --with-deps chromium`, `npm run test:e2e`. Browser tests check the login page at 360, 375, 390, 428, 768 and 1440px and several authenticated screens at 360px, using a mock endpoint. They do not verify real authentication or backend interactions. The unit suite tests parser and transpose cases; browser workflows use an in-memory HTTP mock, not Supabase. The separate local PostgreSQL script exercises RLS and transactional routines using a simplified Supabase auth harness. Real Supabase end-to-end tests, actual cross-device Realtime, reconnection, deployed permissions and physical-device tests are still needed.

Chord placement uses a monospaced, whitespace-based representation, not a structured grapheme-aware notation engine. Adjacent expanding chords can overlap or shift; ChordPro chords at the same position, complex Unicode shaping (including Malayalam), and ambiguous mixed chord/lyric lines may not align precisely. Manually inspect and correct the editable content, and test songs on actual devices before performance. Transposition changes only lines identified as chord-only, and returns the original content unchanged in storage. This app is not suitable for production until its import alignment, all mandatory end-to-end tests, database migration and security policies are verified and any failures fixed. No claims of offline song access or tested device installation are made.

### Required pre-release checklist

- Run migration in an approved test project, verify RLS for anonymous, unauthorized authenticated, and authorized sessions; confirm no secrets exposed and public sign-up disabled.
- Exercise create/edit/delete/search/version operations and persistence, including deletion restrictions.
- Exercise all importer formats, malformed content, Unicode rendering, and transpose in browser on real iPhone and Android.
- Create/edit/delete events, reorder/remove/version/key setlist items, navigate songs, and confirm saved persistence.
- Use two independently signed-in devices to verify songs, programs, calendar, reconnect refresh, no duplicate lists, and stale edits/deletes. Verify private Realtime Broadcast authorization, RLS, and that band tables are absent from the Postgres Changes publication.
- Check authenticated screens and keyboard/safe-area behavior at all requested viewports and on physical devices; verify install and shell caching under HTTPS.


## Phase 2 review and test notes

See [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) for owner actions and two-device verification. Changes to the initial migration are intended for a **fresh, unapplied** project. If the previous migration has already been applied anywhere, do not re-run it or edit migration history: prepare and review a separate forward-only migration against that project's actual state.

## Phase 3 Realtime and local verification

The app uses a private `jband-changes` Broadcast channel. Statement triggers send only `{}` as an invalidation; the client refetches through an allowlist-checked snapshot RPC on a notification, successful subscription, foreground and online event. Direct table reads are protected by RLS. Old subscriptions are cleaned up on session changes and fetched lists replace the previous lists. The migration deliberately keeps private tables out of the `supabase_realtime` Postgres Changes publication because DELETE events are not row-filtered. See the [Supabase Postgres Changes documentation](https://supabase.com/docs/guides/realtime/postgres-changes) and [Realtime Authorization](https://supabase.com/docs/guides/realtime/authorization). In Realtime settings disable public access and review *all* `realtime.messages` policies: permissive policies combine with OR, so another broad policy could expose the topic. Do not assume topic secrecy is security. Validate as anonymous, unrelated authenticated and authorized accounts on an actual project. No Supabase Realtime connection has been verified.

The Phase 3 local run: 21 Vitest tests; 15 Playwright tests using a mock HTTP backend; and `tests/local-db.sql` against disposable PostgreSQL 17 with simulated auth, messages and `realtime.send`. The database test checks RLS, ACLs, SQL RPC conflicts, atomic rollback, private-message policy and publication capability; it does not replicate Supabase Auth, Realtime, JWT verification, network delivery, or concurrency under parallel real connections. `npm audit` reported zero advisories. SQL notifications and subscription/reconnection still need actual Supabase validation. The stable snapshot RPC returns all four lists in one database statement; real concurrent behavior still needs testing.

To reproduce local SQL tests, on a **disposable local PostgreSQL cluster only**, run `tests/local-setup.sql`, the migration, then `tests/local-db.sql` as a local database owner with `psql -v ON_ERROR_STOP=1`. This harness creates cluster-wide roles and a fake Realtime schema; never run it on Supabase or production. The tests roll back their fixture data.

The browser can preserve unsaved changes on a rejected save, but session expiry, browser crashes, forced reloads, and operating-system termination can still lose drafts. Realtime-triggered refresh is not proven under high-volume events or mobile reconnects; list reads use a single stable SQL snapshot, but lost notifications can still leave a device stale until a refresh. Always verify live behavior before use.

For the latest test execution and exact owner-approved live test procedures, see [SUPABASE_TEST_PLAN.md](SUPABASE_TEST_PLAN.md). Foreground, online, subscription and notification refreshes are coalesced while a request is in flight; stale responses and old-session responses are suppressed. Live delivery and browser lifecycle behavior require actual device tests.
