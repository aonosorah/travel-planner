# Collaboration and travel tools (beta)

## Update

1. Apply `supabase/migrations/20261221001300_collaboration_tools.sql` after migration 012.
2. Run `npm ci` and restart Expo. The SDK-compatible print, sharing and notifications packages are new.
3. In a deployed web app, set `EXPO_PUBLIC_APP_URL` to your public HTTPS origin for portable invite links. During Codespaces testing links use the current browser origin; the forwarded port must be reachable by the recipient. Native builds use the configured origin or Expo deep link.
4. Organizers open **Manage people** and create an invitation link on a non-private trip. The link expires in seven days, can be replaced or revoked, and lets signed-in people request approval only. No itinerary access is granted before approval. Existing pending requests are not automatically withdrawn by revoking a link; switching a trip to private cancels pending requests and links.
5. Participants can vote yes/maybe/no on itinerary entries; the organizer still confirms activities. Leaving/removal deletes the member's votes.

## Travel tools (within a trip)

- PDF: browser print/save-as-PDF dialog; native uses Expo PDF generation and sharing.
- Calendar: export a standard .ics file, import into your calendar. Confirmed dated activities only, using floating destination-local times (no automatic timezone conversion); no live calendar synchronization.
- Offline: explicitly save a read-only snapshot of confirmed activity titles, dates, times and places. No notes, documents, budgets or account data are copied. In the production web export, a service worker caches the application shell/static assets only. Open the offline screen once while online before relying on it; Metro development does not cache a reloadable shell. Saved snapshots are per-account on this device and accessible with a locally restored session. They are not encrypted and cannot be remotely revoked. Downloaded files likewise cannot be revoked.
- Currency: Frankfurter reference rates, not bank/card rates; transaction fees excluded.
- Weather: seven-day destination forecast via Open-Meteo, with city selection and provider attribution. Free hosted API is for noncommercial use; review terms before commercial release.
- Hotels/flights: external searches/links only, no live inventory, availability, or automatic booking. Provider partnership/credentials remain pending.

## Localization

Select English or Português (Brasil) from Profile. Main navigation, static headings, major form labels and new tools have translations, persisted locally. Some dynamic notices, error messages, category names, and provider content still fall back to English; user-entered text is not automatically translated.

## Push notifications (native only; opt-in)

The database queues generic push notices when a notification is created and a recipient has registered a device. To activate real delivery:

- Configure an EAS project and native development build with FCM/APNs credentials. Expo Go/web do not support this native flow.
- Deploy the worker: `npx supabase functions deploy send-push --project-ref YOUR_PROJECT_REF --no-verify-jwt`.
- Generate a random high-entropy secret and store it as Edge Function secret `GACHI_PUSH_SECRET`. If Expo enhanced push security is enabled, store `EXPO_ACCESS_TOKEN` there too. Never put them in app config or GitHub.
- Schedule a private HTTPS POST to `https://YOUR_PROJECT_REF.supabase.co/functions/v1/send-push` every minute with `Authorization: Bearer YOUR_GACHI_PUSH_SECRET`. Use Supabase Cron with Vault-stored secret or another trusted scheduler. Do not expose this endpoint secret in app code or public SQL. No scheduling/credentials are activated by the migration.
- Enable notifications on a real test device from Profile, then send a friend request from another account. Generic bilingual notices hide trip/profile details on lock screens. Delivery is best-effort; the worker leases batches, retries temporary errors, drops stale items, and removes invalid devices identified by immediate Expo tickets. Expo receipt processing and production monitoring are still pending.

## Privacy/terms

The app includes bilingual beta notices, not a final legal policy. Before public release, add the actual operator identity, privacy contact, current retention periods, applicable rights and moderation process. Test SMTP recovery, deletion and push on dedicated accounts before publication.

## QA

Run `npm run typecheck`, `npm run lint`, `npm run test:e2e`, and the SQL fixture `supabase/tests/collaboration_tools.sql` on an isolated database. Verify a link with a different signed-in account, approval, voting, revocation, calendar/PDF exports, offline snapshot, API failures and language persistence. Test native file sharing and push only on an appropriate native build.
