# Gachi 0.1.0 — acceptance test checklist

## Before testing

- Pull current main, use Node 24, run `npm ci`.
- Apply migrations 001 through 011 in chronological order on a dedicated test Supabase project. Do not re-run already applied migrations; they are intentionally not idempotent.
- Check `.env.local` contains the test project's HTTPS origin and publishable key only. Restart Expo after editing environment variables.
- Use three disposable test accounts: A (organizer), B (friend/participant), C (outsider). Use separate browser profiles or incognito sessions. Use synthetic content, not real tickets, identity documents or travel data.
- Record device/browser, viewport, account role, reproduction steps, expected/actual behavior and any console error for each failure.

If already migrated through notifications, verify map + membership state using SQL Editor:

```sql
select
  exists(select 1 from information_schema.columns
         where table_schema='public' and table_name='itinerary_items' and column_name='latitude') as map_applied,
  exists(select 1 from pg_trigger
         where tgname='membership_request_cleanup' and tgrelid='public.trip_members'::regclass
         and not tgisinternal) as membership_controls_applied;
```

Run only missing migrations 20261221001000_itinerary_map.sql and 20261221001100_membership_controls.sql, respectively, in that order. If an earlier table is missing, apply its migration before later ones.

## Automated local checks

```sh
npm run typecheck
npm run lint
npx playwright install chromium
npm run test:e2e
npm run test:report
npm run build:web
```

The browser suite runs at 1440 and 320 CSS px using a synthetic API on an invalid domain intercepted by Playwright. It does not contact the configured Supabase project, public geocoding or map services, or alter real records. It checks theme persistence, guest trip-creation gate, legacy draft viewing/removal, navigation, signed-in trip screen routing, cloud trip create/delete against fixtures, sign-out, and denied-route UI. It does **not** establish live backend authorization or native compatibility. Run the existing rollback-only `supabase/tests/membership_security.sql` using an administrator connection and `psql -v ON_ERROR_STOP=1 -f ...` only on a dedicated test database.

## Real accounts — release acceptance

| Area | Scenario and expected outcome |
| --- | --- |
| Auth | A/B/C register, confirm email, sign in, choose unique username. Wrong passwords and duplicate usernames show errors. Reload preserves session, sign out removes access. |
| Appearance | Select all three themes; reload; verify preference persists on that device, desktop sidebar and lower tabs on small widths. |
| Trips and legacy drafts | Guest cannot create or view trips; direct route and sign-out show the login gate. Sign in to view/remove old local drafts; no new local draft creation and no automatic publication. |
| Friends | A requests B; B accepts; C stays unrelated. Search by username. Verify no email exposure. |
| Trip visibility | A creates private, friend-visible and invite-only test trips. C cannot see them. B sees only permitted summaries; pending join/invite cannot open private modules. |
| Membership | B requests to join; A accepts. B gains access. A removes B, B refreshes and loses access. Old invitation cannot rejoin; fresh request or invite can. B can also leave voluntarily. |
| Itinerary | A adds confirmed activity; B proposes an activity, edits own proposal; A confirms. B cannot edit confirmed stops owned by A. Verify valid/invalid dates and time. |
| Map | Search a city, select an itinerary stop, tap map, save coordinates, reload; B sees the pin. Try manual coordinates, remove pin; test unavailable network. |
| Budget | Add personal expense on both accounts and verify neither sees the other's private expenses. Split R$100.01 between two members, check shares total R$100.01; add a USD item to confirm totals are separate. |
| Stays | Add valid HTTPS hotel link and manual quote; B votes and unvotes; invalid URL rejected. Visit site opens external provider without creating a booking. |
| Checklist | A/B add personal tasks; verify private visibility. Add shared task assigned to B, verify completion permissions and progress. |
| Reservations | A saves personal reference and shared itinerary schedule; B sees shared schedule, not personal booking reference. Confirm masking and validation. |
| Album | Upload harmless JPEG/PNG, acknowledge max 3 MiB; B sees photo, C cannot request image. Edit caption/delete photo; refresh after signed URL expires. |
| Documents | Upload harmless PDF/PNG <=5 MiB, prepare download, open promptly. B and C cannot access A's metadata or new signed URL. Test expiry and removal. |
| Notifications | Friendship, invitation, membership and itinerary/checklist events trigger recipient's inbox; mark read, mark all, link opens relevant page. No push expected. |
| Network / errors | Simulate offline/slow network, wait for feedback, retry and verify no duplicated write. Test refresh, back, sign-in persistence and reload of deep routes. |
| Responsive | Browser at 320, 375, 768, 1050, 1440 px; long title and Spanish/Portuguese characters; check keyboard, focus, scrolling, no clipped actions. On Android/iOS repeat with actual devices and verify image/document pickers, map WebView, safe area and external links. |

## Exit criteria

Do not mark public release ready until real-account tests and actual Android/iOS devices pass. Known public-launch blockers are listed in RELEASE.md. Never test against personal or production documents. Signed URLs already issued remain valid until expiry; downloaded copies cannot be recalled.
