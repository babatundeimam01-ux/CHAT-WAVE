# Chatwave

A responsive chat dashboard built with React and Vite, with searchable conversations, group chats, user profiles, and a real-time message composer.

## Firebase setup

The app uses Firebase Authentication (email/password) and Cloud Firestore.

1. In the Firebase console for the configured project, enable **Authentication → Sign-in method → Email/Password**.
2. Create a Cloud Firestore database.
3. Enable Firebase Storage and create its default bucket.
4. Publish `firestore.rules` in the Firestore Rules console and `storage.rules` in the Firebase Storage Rules console. Deploy the indexes in `firestore.indexes.json` with the Firebase CLI (`firebase deploy --only firestore:indexes`). Profiles are searchable by signed-in members when their owner allows it; conversations, messages, typing state, and profile photo uploads are protected by the rules.
5. Add your deployed site hostname under **Authentication → Settings → Authorized domains**.

Registration creates a Firebase Auth account and saves its profile and personal preferences in `users/{uid}` and a searchable record in `publicProfiles/{uid}`. The Settings dashboard includes profile editing, privacy, account security, chat preferences, notifications, and storage/help. Preferences are saved per account and can be changed at any time. Members can find people by name or email; create and manage group chats; and exchange live messages with replies, reactions, sent/delivered/read receipts, typing indicators, editing, and deletion. Conversation search currently searches the latest 200 messages in the open chat. Existing accounts are indexed the next time they sign in after publishing the updated rules.

## Run locally

```sh
npm install
npm run dev
```

## Available scripts

- `npm run dev` — start the local development server
- `npm run build` — create a production build in `dist/`
- `npm run preview` — preview the production build
- `npm run lint` — run ESLint
