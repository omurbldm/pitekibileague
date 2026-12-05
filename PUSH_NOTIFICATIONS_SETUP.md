# Web push setup

The site uses Firebase Cloud Messaging with the existing Firebase project. Firebase Admin SDK runs only in Cloud Functions; no service-account JSON or private key belongs in the repository or browser.

## Firebase console setup

1. In Firebase project `pit-ekibi-live`, open **Project settings → Cloud Messaging → Web Push certificates**. Create a key pair if none exists.
2. Copy only the **public VAPID key** into `FCM_VAPID_PUBLIC_KEY` in `index.html`. This key is public and is not a secret.
3. In **App Check**, register the web app with reCAPTCHA v3, copy the site key to `FIREBASE_APP_CHECK_SITE_KEY` in `index.html`, and enable enforcement for Cloud Functions. Both token callables also enforce App Check on the server.
4. In **Authentication → Sign-in method**, enable **Anonymous**. The callable functions require Firebase Auth and associate each device with its anonymous account.
5. In **Realtime Database → Rules**, keep direct client writes to `pushTokens` and `pushEventClaims` denied. The Admin SDK bypasses client rules and the Functions manage these paths.
6. Have the Firebase project owner review billing, then upgrade to the **Blaze** plan and enable the Cloud Functions, Cloud Build, and Artifact Registry APIs if Firebase requests it. Functions deployment requires a billing account; pay-as-you-go charges can apply, so set a budget alert before enabling it.

## Deploy

From the repository root, install Firebase CLI and sign in with an account that has Firebase project deploy access. Then run:

```sh
firebase deploy --only functions
```

Cloudflare Pages can continue serving the static site and its existing `functions/api/latest-video.js`. The root `firebase.json` configures only the separate `firebase-functions/` source. A Pages deployment from the feature branch can be previewed before merging.

## Verify

Use two browser sessions. On one, select **Bildirimleri Aç** and allow notifications. In Firebase Realtime Database, set `/live/status` to `stopped`, then use the existing admin control to start a session. Each stopped-to-running transition is claimed by its Realtime Database event ID and sent once to registered tokens. An FCM token that is no longer registered is removed from `/pushTokens`.

The event claim gives duplicate event deliveries an idempotency guard. FCM itself does not offer exactly-once delivery guarantees; browser and operating-system notification settings can also suppress or group notifications.
