# Profile and account security

## Setup (after migrations 001–011)

Run `supabase/migrations/20261221001200_profiles_safety.sql` in the Supabase SQL editor, or apply it with psql and ON_ERROR_STOP. This adds optional profile fields, the private avatar bucket, blocks, reports, and service-only storage enumeration.

In Supabase **Authentication → Email Templates → Reset password**, replace the recovery link body with a code-only template, then save:

```html
<h2>Reset your Gachi password</h2>
<p>Enter this recovery code in Gachi:</p>
<p><strong>{{ .Token }}</strong></p>
<p>If you did not request this, ignore this email.</p>
```

The app verifies the recovery code using the email and recovery OTP type, then updates the password on an isolated authentication client. No localhost or custom redirect URL is necessary. Email deliverability and rate limits depend on the project's configured SMTP service.

## Deploy permanent account deletion

The Edge Function must be deployed before the Delete account action works. In Codespaces:

```sh
npx supabase login
npx supabase functions deploy delete-account --project-ref jlrgtucwzkjlcwhdxepb --no-verify-jwt
```

For another project, replace the project ref. The function verifies the access token itself with Supabase Auth and checks the current password on the server before deletion. Do not put the service-role key in the app, .env.local, or GitHub. Supabase provides the function's server environment variables.

Deletion is irreversible. It removes storage objects from the three app buckets, including all files on trips the user owns, then hard-deletes the Auth user and relies on database foreign keys to cascade or anonymize rows. Some shared expenses and stays remain with identity fields cleared. Storage and Auth are separate systems: a failed operation may partially remove files and can be retried. Test only with disposable accounts. Existing local guest drafts are separate.

## Moderation

Reports are private and available to the project operator in Table Editor → user_reports (or SQL Editor as administrator). The reporting user cannot read the report queue or assign a status. One pending report per pair is allowed; review and set status to reviewed or dismissed before accepting a subsequent report. Assign a human moderator and define a review procedure before public launch. Reports are not automatically actioned and records referencing a deleted account cascade.

Block cancels friendship, requests, invitations and memberships between the two travelers for trips either owns. Both are hidden from each other's profile search; unblock does not restore relationships. People may still participate in the same trip created by a third traveler. Previously issued avatar/album signed URLs can remain usable until expiry.

## Verify

- Save optional profile details; open a second test account and view the traveler via Friends.
- Upload JPG, PNG or WebP (max 3 MB), replace, remove, reload. Try both mobile and desktop.
- Reset password with the emailed code, reject an incorrect code and mismatched password, then sign in with the new password.
- Change password with an incorrect and then correct current password.
- Report and block a test account; check both directions and previously shared trip access. Unblock without restoring friendship.
- Delete a disposable account, verify Auth user and profile are removed and storage paths cleared.
- Run `supabase/tests/profile_safety.sql` on a disposable test database.
