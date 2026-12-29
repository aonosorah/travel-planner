# Gachi · Travel together

A social travel planner that turns travel ideas into shared adventures with friends.

## Run locally or in GitHub Codespaces

Use Node.js 24 and npm.

```bash
npm ci
npm run web -- --host lan
```

Open the forwarded port (usually 8081) using the **Ports** tab in Codespaces. For native development, run `npm start` and use a compatible Expo Go client or a development build.

```bash
npm run typecheck
```

## Current scope — private beta
Expo + React Native + TypeScript with Expo Router; legacy local drafts, Supabase authentication and profiles, friends, shared trips, itineraries and maps, budgets, accommodation shortlist, photo albums, checklist, reservations, private documents, inbox notifications, membership controls and three responsive themes.

See [QA checklist](docs/QA.md) and [beta release guide](docs/RELEASE.md). Public store publication is not ready until its release gates are complete.

Never commit environment secrets or personal photos. Add only public client-side configuration to the Expo app; keep privileged keys on the server.

## Appearance

Three selectable themes are available in Profile → Appearance: Editorial Explorer, Soft Social (default), and Night Passport. Theme selection is independent of local trip drafts and is stored on the device. The Seoul hero images are generated travel inspiration, not user trip photos.

## Supabase setup (phase 2)

1. Create a Supabase project in your account. Do not use a production database for the first test.
2. In Supabase SQL Editor, run the entire file `supabase/migrations/20261221000100_social_foundation.sql` once. Keep the `gachi_private` schema out of exposed API schemas.
3. In the project's Connect/API settings copy the Project URL and public publishable key (`sb_publishable_...`).
4. Copy `.env.example` to `.env.local`, set those two values, then restart Expo. Never put a secret or service_role key in an EXPO_PUBLIC variable.
5. Enable email/password signup, keep email confirmation enabled, and set the Auth Site URL and allowed redirect URLs to your trusted app URL for confirmation links.
6. Open Profile, register a test account, confirm the email and return to Profile to sign in. Choose a unique username.

The app retains existing local trip drafts and themes; creating new trips requires a signed-in account. Account trips and the social features below require the relevant migrations. Theme preference and local drafts remain device-local. Email confirmation requires returning to the app and signing in. Password recovery and native authentication deep links are not implemented yet.

### Friends

After signing in and saving a username, use Friends to search an exact username or prefix, request a friendship, respond to incoming requests, cancel sent requests, and remove accepted friends. The page refreshes on focus or with its refresh button. No trip or album is published by creating a friendship. Test with two separately confirmed accounts (different browser profiles or windows); the original social migration is sufficient.

### Shared trips

Signed-in users now create, edit and delete trips in Supabase. New trips default to private; choose Friends to show them to accepted friends and enable Open to friends to accept join requests. Invite-only trips are visible to invitees and members. Owners manage incoming join requests and can invite accepted friends; accepting a request or invitation adds membership via the existing secured RPCs. Accepted participants retain access even if the owner changes feed visibility. Old device-local drafts are available to signed-in users under View local drafts for viewing/removal only; new trips require an account and are never automatically published from legacy drafts. Shared trip edits are owner-only; collaboration and additional modules are described below.

### Collaborative itinerary

Run the second migration, `supabase/migrations/20261221000200_itinerary.sql`, once in Supabase SQL Editor after the original social migration. Open a trip from My trips or Trips I joined, then select Itinerary. Organizers can create confirmed activities and approve participant proposals. Accepted members can read the entire itinerary and create, edit or delete their own unconfirmed proposals. A visible friend plan, pending join request or pending invitation does not grant itinerary access. Dates and times are optional and use YYYY-MM-DD / HH:MM (local destination time). The page refreshes when opened or via Refresh. There is no real-time subscription yet.

### Trip budget

Run the third migration, `supabase/migrations/20261221000300_trip_budget.sql`, once in the Supabase SQL Editor after the itinerary migration. Owners and accepted members can open Budget. Personal expenses are visible only to the account that created them; shared expenses and their allocated shares are visible to accepted trip members. The organizer or creator can edit/remove shared expenses. Planned and actual amounts are tracked separately, and shared expenses are split equally among selected participants with exact minor-unit rounding. Totals are grouped by currency; there is no currency conversion or automatic reimbursement. The recorded payer is informational.

### Accommodation shortlist

Run `supabase/migrations/20261221000400_trip_stays.sql` once after the budget migration. From an owned or joined trip, open Stays. The provider buttons open public hotel search websites; no booking API credentials, scraping, live rates or checkout are used. Save a hotel HTTPS link, optional neighborhood/notes, currency, manually quoted total cost and number of travelers covered. Participants can like/unlike any number of options; one vote per person per option. The organizer and the suggestion author may edit/delete saved options. Quotes are estimates, not bookings; the shortlist is private to accepted members. Add chosen hotel costs to Trip budget manually. Production travel API access would require provider approval and server-side credentials.

### Private travel albums

Run `supabase/migrations/20261221000500_trip_memories.sql` once after the previous migrations. This creates a private Supabase Storage bucket with a 3 MiB per-image limit and JPEG/PNG/WebP MIME restrictions, and adds participant-only access policies. Install dependencies with `npm ci` before restarting Expo. From Memories or Album inside a trip, add a photo and optional caption. Accepted participants can view/upload; an uploader or organizer can edit captions and remove photos. Image URLs are signed for 10 minutes; refresh the album when they expire. There is no public sharing, video upload, or quota upgrade. Deleting a trip or account cascades metadata, but does not automatically remove physical Storage files; remove photos first or clean orphaned objects using the Supabase dashboard. The free storage and egress quotas still apply.

### Trip preparation checklist

Run `supabase/migrations/20261221000600_trip_checklist.sql` once in Supabase SQL Editor. From an owned or joined trip, open Checklist. My checklist is private even from the organizer; Group checklist is visible to accepted members. Add optional starter tasks to the personal list, or create tasks by category. Shared tasks may be assigned to an accepted participant or anyone. The creator and organizer may edit/remove shared tasks; the creator, organizer, responsible participant or any participant for unassigned tasks may mark them complete. Progress counts all tasks in the selected list; Hide completed is a display filter. In-app assignment notifications are available after migration 009; no deadline reminders yet.

### Tickets and reservations

Run `supabase/migrations/20261221000700_trip_reservations.sql` once. Open Reservations from an owned or joined trip. Record flights, trains, buses, accommodations, cars and activities manually, including dates, local departure/arrival times, provider and planned/confirmed/cancelled status. My bookings are private to their author; Group bookings expose schedules and notes to confirmed members. Booking references are stored only in personal rows, masked in the interface and protected by row-level security (not end-to-end encrypted). Do not enter passport, card or password data. Shared rows can be edited/deleted by their author or organizer. Records do not perform actual bookings, synchronize live schedules, or automatically update the itinerary/budget. Files can be saved separately under My documents after migration 008.

### Private travel documents

Run `supabase/migrations/20261221000800_trip_documents.sql` once. Install updated dependencies with `npm ci`. Open Documents inside a trip. PDF/JPEG/PNG files up to 5 MiB may be uploaded with a title and category. The metadata and private Storage bucket are restricted to the uploader (including against the trip organizer). Uploads require accepted membership; own known object paths remain accessible to the uploader after leaving. Prepare download generates a 60-second signed attachment link; click Download now promptly. Native picker cache copies are discarded after reading. Files are not end-to-end encrypted or malware-scanned; do not upload passports, IDs, financial credentials or payment cards. Removing a document deletes the object before metadata. Deleting whole trips/accounts does not yet clean Storage objects automatically, so delete documents first or perform admin cleanup. Free Storage/egress quotas still apply. No sharing or offline vault.

### In-app notifications

Run `supabase/migrations/20261221000900_notifications.sql` after the social, itinerary and checklist migrations. The bell on Home and Trips opens a private inbox with unread count, individual read status, mark-all-read and links to relevant screens. The inbox and bell refresh every 30 seconds while focused. Database triggers generate notifications for friendship requests/acceptance, trip applications/invitations and their responses, trip schedule updates, itinerary proposals/confirmations/confirmed edits and shared task assignments. Existing pending friendship, invitation and join requests are backfilled once. Private records are never copied to notifications. Only the recipient reads/marks notifications, and clients cannot directly create or change other fields. No push notifications, emails, background reminders, or delete-event notices yet.

### Interactive trip map

Run `supabase/migrations/20261221001000_itinerary_map.sql` once after the itinerary migration. Install dependencies with `npm ci`. Open Trip map inside a trip or View trip map from its itinerary. Search a city to center the map, select an activity, click/tap its location or enter latitude/longitude, then save its pin. Existing itinerary permissions govern edits and reads. The numbered map markers follow itinerary order. No street-level geocoding, computed routes or live GPS. MapLibre GL JS 5.6.0 is loaded from a pinned CDN with integrity checks; [OpenFreeMap](https://openfreemap.org/) serves vector maps based on OpenStreetMap data, with attribution. The public provider is free and best-effort; review availability and terms before production expansion. No offline download or bulk prefetch. WebGL is required for rendering; manual coordinates and external map links remain available on unsupported devices. Manual city search uses Open-Meteo/GeoNames, free for non-commercial use under its limits; commercial launch requires reviewing its terms. The external services receive the map viewport or a city typed into search, not trip names, activity labels or account data. Native map rendering uses WebView; web uses an isolated iframe.

### Membership controls and security checks

Apply `supabase/migrations/20261221001100_membership_controls.sql` after the first ten migrations. In Trips, organizers can remove travelers under Manage people; travelers can leave their own trips. A confirmation is required. Shared access is revoked by the existing database membership policies on subsequent requests; previously downloaded files and previously issued short-lived signed URLs cannot be recalled. Shared contributions remain, and personal records are not erased by leaving. Save personal files before leaving (the trip screen is no longer available). Former travelers must receive a new invite or approval to rejoin. Duplicate pending requests/invites are cleaned on joining and old requests/invites are cleared on removal. Private trips cancel pending invitations, while already accepted members retain access.

Run the rollback-only authorization regression suite with `psql ... -v ON_ERROR_STOP=1 -f supabase/tests/membership_security.sql` on a **test database** after applying all migrations. It simulates authenticated users using PostgreSQL roles and synthetic accounts; it does not test hosted Storage HTTP, already issued signed URLs, or the UI.


### Responsive visual refinement

All three appearance preferences remain available in Profile. Web uses a left sidebar at viewport widths of 1050 px and above, and a bottom tab bar on narrower screens; native retains the bottom tabs. Shared cards, inputs, typography, and touch targets scale for smaller screens. Trip actions are grouped in a measured responsive grid; the create/edit form and trip list sit side by side when space permits. On narrower screens with existing trips, use New trip to expand the form. Album and theme previews use responsive grids, and the map height adapts to available screen height. No database migration or package changes are required.


### Release preparation and automated tests

Run `npm run validate` after installing Chromium with `npx playwright install chromium`. The E2E fixture suite is isolated from configured Supabase accounts. The web export command is `npm run build:web`; beta configuration can be checked via `npm run release:check`. App icon, favicon, native identifiers and EAS preview/production profiles are included. See [docs/QA.md](docs/QA.md) for the real-account/device test checklist and [docs/RELEASE.md](docs/RELEASE.md) for deployment preparation and unresolved public-release blockers. Build profiles are not a deployment, approval or purchase.

## Profile and account security

See [Account setup and moderation](docs/ACCOUNT.md) for migration 012, recovery email template, Edge Function deployment, avatar storage, block/report controls and QA.

## Collaboration and travel tools

See [the beta setup guide](docs/TRAVEL_TOOLS.md) for migration 013, invite links, voting, PDF/calendar exports, offline itineraries, bilingual UI, currency/weather and optional native push configuration.

### Direct messages

Apply `supabase/migrations/20261221001500_direct_messages.sql` after the profile safety migration. Messages appear in the Messages tab, accepted friends list and traveler profile. Conversations refresh while open, have unread counts and read receipts, and use database-level participant/accepted-friend checks. Text only (2,000 characters); no push, attachments, group chats or end-to-end encryption. Removing/blocking a friend hides the conversation; history is retained and can reappear after a new accepted friendship. Account deletion cascades to messages. Run `supabase/tests/direct_messages.sql` in a development database to verify access controls (the test rolls back).

### Travel together and richer chat

Apply `supabase/migrations/20261221001600_travel_together.sql` once, after migration 015. In an owned or accepted trip, choose **Plan together** to set exact departure/return dates (organizer), see the countdown, and create destination/hotel/activity/date polls. Each traveler can vote yes/maybe/no on multiple options; date polls show unanimous availability, not access to personal calendars. The poll author or organizer can close/reopen voting. **Budget → Who owes whom** nets opposite actual debts between the same people per currency, using recorded payer and shares (no repayment tracking, transfers or exchange-rate conversion).

**Trip group chat** is available from Trips and Messages. Only approved participants can access it; existing friend/block controls still protect DMs. Both chats support replies, emoji reactions, clickable HTTP(S) links, typing signals with short expiration and JPEG/PNG/WebP attachments up to 3 MiB. The browser title includes group unread messages. Chats poll periodically, not realtime subscriptions, and are not end-to-end encrypted. Attachment URLs expire after five minutes; avoid sharing them externally. Account deletion enumerates the new bucket too; deleting a trip alone can leave orphaned photos, for admin cleanup. Existing free Supabase Storage and bandwidth quotas apply.

**Travel passport** includes dated recent album memories, country stamps and achievements based on self-reported visits. Travel Match compares your wishlist with a friend's opted-in shared wishlist (normalized spelling, not geographic equivalence). Dream-map city lookup is explicitly initiated by the viewer; coordinates are session-local and approximate. All existing section and album privacy settings apply.

Run `supabase/tests/travel_together.sql` on a migrated **test database** (rollback-only) and `npm run test:e2e` for browser fixtures. The browser tests use mocked Supabase; they do not verify hosted RLS or Storage.
