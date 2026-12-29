# Gachi — beta build and publication preparation

Status: **private beta**, version 0.1.0. The repo contains a build setup, not a published app, store approval, EAS project or signed binary. No accounts, purchases, deployment or submission are performed by these files.

## Local and web

1. Finish [QA](QA.md) on a test project; keep environment secrets out of git. Use only the public Supabase publishable key in the client.
2. `npm run release:check` validates local beta configuration, identifiers, icon assets and version. It does not test backend availability or assert legal/store readiness.
3. `npm run build:web` exports `dist/`. Without a configured Supabase project it remains a guest preview. With the environment configured, Expo embeds its public URL/key at build time. Never upload an E2E fixture build or a build containing privileged secrets.
4. Choose a static host with HTTPS and SPA fallback to `index.html` for application routes (serve existing assets first). Confirm direct URLs like /itinerary/UUID work; configure Supabase Auth site URL and redirect allowlist for the actual trusted host. Review hosting limits/charges before deploying. No host is selected yet.

## Native builds (optional, not run)

Proposed identifiers: `com.aonosorah.gachi` on Android and iOS. Confirm ownership/availability and final choice before first store upload. App icon, Android adaptive icon and favicon are provided. Native build number / versionCode start at 1. Increment them before future uploads.

The included `eas.json` defines:
- `preview`: internal distribution, Android APK (direct device testing), iOS ad hoc provisioning.
- `production`: store distribution, Android AAB and iOS store build.

If you decide to use EAS, install or invoke the official CLI, log in with your own Expo account, link/create the project (`eas init`), and configure the preview/production EAS environments with the public Supabase URL and publishable key. Inspect generated credentials and permissions yourself. Check EAS build limits and any costs before running builds; do not execute a production build or submit yet.

```sh
# Only after linking the Expo project and checking quota:
npx eas-cli build --platform android --profile preview
```

The corresponding iOS preview requires the appropriate Apple signing/provisioning. Leave store builds/submission for after the public-launch gate is satisfied. Expo Go may help during development if it supports the required SDK/modules; verify on actual devices.

## Public-launch gate — still open

- [ ] Real multi-user test suite and Android/iOS device smoke tests complete; no unresolved critical defects.
- [ ] Account recovery and password reset with trusted links tested.
- [ ] In-app account deletion, authenticated deletion request web page, and associated data cleanup implemented and tested. Supabase Storage objects must be removed or reassigned before deleting their owner. Decide how shared contributions and owned trips are treated. Document legitimate retention and deletion timelines; do not promise immediate revocation of existing signed links or downloaded copies.
- [ ] Public privacy policy and applicable data protection/legal review, responsible operator and working support contact, retention and backup/deletion procedures, store privacy declarations/data safety form.
- [ ] User-generated content safety: reporting, blocking, moderation process and support contact; test abuse/spam and rate limits.
- [ ] Verify deployed Supabase Auth settings, allowed origins, RLS/policies, bucket privacy, upload limits, monitoring, dependency review, backups/restoration, and no privileged secrets in client.
- [ ] Review OpenFreeMap public service availability and Open-Meteo non-commercial geocoding limits/licensing for intended production usage. Select suitable providers if required; no paid API selected.
- [ ] Final store name/bundle IDs, descriptions, screenshots, age rating, device requirements, developer accounts, signing, store fees, and review requirements verified.

Apple's account-deletion guidance: https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion
Google Play data deletion: https://support.google.com/googleplay/android-developer/answer/13327111
Supabase user deletion: https://supabase.com/docs/guides/auth/managing-user-data
Expo EAS build profiles: https://docs.expo.dev/build/eas-json/

## Privacy inventory (internal draft, not a published policy)

Gachi currently processes the account email (Supabase Auth); publicly searchable username/display name; friendship and trip participation; destination, dates, itinerary and coordinates; personal/shared budgets, lodging links and reservations; task records and notifications; user-uploaded photos/captions and documents. Device-local drafts and theme preference remain on the device. Photos and documents are stored in private buckets. Authorization policies restrict personal records and shared content, but this is not end-to-end encryption; authorized project administrators can access stored data. Existing signed links may work until expiry. External maps/geocoding receive map requests or a user-entered city; external hotel links and bookings go to third parties. No live GPS, ad SDK, payments, or hotel booking checkout is implemented in this code.

For beta, use synthetic records: do not upload IDs/passports, payment data or sensitive documents. Before publication, document the actual responsible operator, contact, purposes, recipients/processors, retention/deletion and rights workflows. Arrange cleanup of orphaned files and test accounts; do not delete metadata independently of physical storage objects without a cleanup plan.
