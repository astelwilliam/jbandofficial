# J Band — owner release checklist

Do not use real band data until this checklist passes. No remote project has been modified, and no deployment or GitHub push has been performed. Costs and free-tier limits can change; check providers' current terms.

## 1. Project and authentication

1. Create a new Supabase project under an owner-controlled organization, choose a nearby region and strong database password; store the password in a password manager. Enable suitable account security and backups. Record the project URL and publishable/anon key from the project's Connect/API settings.
2. In Authentication configuration, disable public user sign-ups, anonymous sign-ins, and providers not needed by the band. Keep email/password authentication enabled. Review auth rate limits and password policy. Do not depend on the login screen as access control.
3. In Authentication > Users, create one confirmed shared email/password account using the dashboard's administrative flow. Use a strong unique password, distribute it privately, and record its real UUID. Do not add an individual member role system; this account cannot identify individual editors.

## 2. Review and apply database changes — approval required

1. Inspect `supabase/migrations/202611060001_initial.sql`, including RLS, function owner/security-definer behavior, grants, foreign keys and publication membership. This file is for an **empty, fresh** project only. If any earlier version was already applied, develop and review a forward migration instead; do not rewrite history or rerun this file.
2. With explicit owner approval and after a backup, apply the file once using Supabase SQL Editor or approved migration tooling. The migration expects Supabase Realtime resources `realtime.messages`, `realtime.topic()` and `realtime.send()` to exist. Test against a disposable Supabase project first. Do not publish the private tables via Postgres Changes. The migration refuses to proceed if they are already in `supabase_realtime`; if any earlier version was applied, design a separately reviewed forward migration instead.
3. As project owner in SQL Editor, insert the actual UUID from step 1; use a valid UUID, not the literal placeholder:
   ```sql
   insert into public.band_authorized_accounts (user_id) values ('<actual-shared-account-uuid>');
   ```
   The allowlist should contain only the shared account. Verify the allowlist table is not accessible from client roles. Review function ownership, `search_path`, direct table write revocations, function grants, and test RLS and RPC permission denials from anonymous and unrelated authenticated sessions. Confirm authorized reads and writes work. Direct modifications via SQL editor/service role bypass application conflict protections; limit privileged access.
4. In Realtime Settings enable Realtime and disable **Allow public access** to enforce private channels. The migration adds a `realtime.messages` SELECT policy for topic `jband-changes` and the allowlisted account. Inspect *all* existing policies on `realtime.messages`: permissive policies combine with OR and may broaden access. Do not add a broad policy. Verify that `songs`, `song_versions`, `programs` and `program_songs` are **absent** from the `supabase_realtime` Postgres Changes publication, including any FOR ALL TABLES publication. Postgres Changes DELETE events are not RLS-filtered. Statement triggers send empty private broadcast invalidations; confirm authorized clients receive them and anonymous/unrelated authenticated clients cannot join. Check all table grants and Realtime quotas. Migration setup alone is not evidence of live delivery.

## 3. Local configuration and tests

1. Use Node 20+, run `npm ci`; copy `.env.example` to `.env.local`. Fill `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` with the project URL and public publishable/anon key. Never put the service-role/secret key, database password or account password into frontend variables, commits or browser code. Files named `.env` and `.env.local` are ignored, but check for other secret files before handoff.
2. Run `npm run build`, `npm test`, `npx playwright install --with-deps chromium`, and `npm run test:e2e`. Then, using a disposable actual Supabase project and real authorized and unrelated test accounts, manually verify login, token refresh/logout, unauthorized reads and writes, song/version create/edit/search/delete, event/setlist CRUD and persistence. Verify invalid revisions fail and leave drafts available for copying/reconciliation. Test failed network requests and referenced-song deletion.
3. Verify the app works in small and large browser viewports, especially edit forms, keyboard, safe areas and reader. Paste real English and Malayalam examples, inspect exact alignment before and after transposition on actual devices. Existing tests do not establish alignment for shaped Unicode, closely spaced chords or all ChordPro formats.

## 4. Deploy — approval required

1. After owner approval, transfer source to the intended repository without overwriting unrelated work. Review the diff and secrets; push only after approval. The workspace is standalone and not integrated with the existing GitHub repository.
2. Create a Cloudflare Pages project, connect the approved repository/branch, select Vite, set build command `npm run build`, build output `dist` and Node 20 or later. Set the two public `VITE_` environment variables in Pages for the intended environment **before building**. Deploy with HTTPS and verify the resulting URL. The environment keys are public client configuration, not authorization.
3. Check the deployed manifest and service worker, login, RLS, reconnect and browser console. No offline song data is provided; an installed shell does not imply offline reading. Verify deployment using the actual URL before sharing it.

## 5. Installation

- **Android:** open the HTTPS URL in Chrome, sign in, then select Install app or Add to Home screen from the browser menu. Verify opening the installed app and reconnecting.
- **iPhone:** open the URL in Safari, tap Share > Add to Home Screen > Add. Open the home-screen app, sign in and check safe areas, orientation and reader. Wake Lock/full-screen support varies by browser and iOS release.

## 6. Two-device acceptance test

1. Sign in on two separate devices with the allowlisted shared account. Confirm both show Live, and an unauthenticated browser plus an unrelated authenticated account cannot see or change content.
2. On A add/edit a test song and version; confirm B updates without refresh. On B create/edit a calendar program; confirm A updates. On A add, reorder, change version/key and remove setlist items; confirm B sees the correct ordered list and reader keys.
3. Disconnect B, change a song and program on A, reconnect B, and verify it refreshes the latest data without duplicates. Repeat after backgrounding and reopening on both phone platforms.
4. Open the same song on A and B, save A first, then attempt to save B's older draft. Confirm B gets a conflict rather than overwriting, can copy the draft, reload and reconcile. Repeat for program/setlist and stale deletion. Verify persistence after refresh, logout/login and device restart.
5. Remove test data, and record results, device/browser versions, limitations and any failures. Do not proceed to band usage until security, sync and reader checks pass.
