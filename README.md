# Gachi · Travel together

A social travel planner that turns travel ideas into shared adventures with friends.

## Run locally or in GitHub Codespaces

Use Node.js 24 and npm.

```bash
npm install
npm run web -- --host lan
```

Open the forwarded port (usually 8081) using the **Ports** tab in Codespaces. For native development, run `npm start` and use a compatible Expo Go client or a development build.

```bash
npm run typecheck
```

## Phase 1

- Expo + React Native + TypeScript with Expo Router
- Home, Trips, Friends, Memories and Profile tabs
- Create and remove private trip drafts, with optional dates and a local open-to-friends preference
- Device-local persistence, no sign-in required for the preview

Friends, shared trip invitations, and photo albums are explicitly placeholders until the backend and permission model are configured.

## Next milestones

1. Accounts and profile identities, with secure backend authorization.
2. Friendship requests and accepted connections.
3. Trip visibility (private, friends-only, invite-only) and join requests.
4. Collaborative itinerary, travel logistics, and separate personal/shared budgets.
5. Trip albums with private storage and participant access.

Never commit environment secrets or personal photos. Add only public client-side configuration to the Expo app; keep privileged keys on the server.

## Appearance

Three selectable themes are available in Profile → Appearance: Editorial Explorer, Soft Social (default), and Night Passport. Theme selection is independent of local trip drafts and is stored on the device. The Seoul hero images are generated travel inspiration, not user trip photos.
