# PIT EKIBI LEAGUE — Push notification setup

This branch adds browser opt-in, Firebase Cloud Messaging (FID-based registration), a root service worker, and a Cloudflare Pages Function that sends a notification when the admin starts a new live session.

## One-time Firebase setup

1. Open Firebase Console → Project settings → Cloud Messaging.
2. Under Web Push certificates, generate a key pair. Copy the **public key** only.
3. Open Firebase Console → Project settings → Service accounts → Generate new private key. Keep the downloaded JSON private; do not commit it or paste it into chat.
4. In Google Cloud Console, ensure both the Firebase Cloud Messaging API and the FCM Registration API are enabled for project `pit-ekibi-live`. The service account must have permission to send FCM messages (Firebase Cloud Messaging API Admin / `cloudmessaging.messages.create`).

## One-time Cloudflare Pages setup

Open Workers & Pages → `pitekibileague`.

### KV binding
1. Create a Workers KV namespace, e.g. `pitekibileague-push`.
2. In the Pages project, Settings → Bindings, add a KV namespace binding:
   - Variable name: `PUSH_SUBSCRIPTIONS`
   - KV namespace: `pitekibileague-push`
3. Save and redeploy.

### Variables and secret
Under Settings → Variables and Secrets, add these to the **Production** environment:
- Plain variable `FCM_VAPID_PUBLIC_KEY`: paste the Firebase Web Push **public key** from step 2.
- Secret `FIREBASE_SERVICE_ACCOUNT_JSON`: paste the entire contents of the downloaded service-account JSON file. Use the encrypted Secret option. Never put this value in GitHub or share it publicly.

## How it works
- Visitors click **ENABLE NOTIFICATIONS** and grant browser permission.
- The Firebase Installation ID is stored in the Cloudflare KV namespace.
- The existing admin GO LIVE action starts the Firebase Realtime Database session, then calls the protected send endpoint.
- The send endpoint verifies the Firebase ID token against the existing admin UID, confirms the session is currently running, and sends one message per device for that session.
- STOP SESSION does not send a notification.

## Notes
- Push messages require HTTPS, a supported browser, and user permission.
- The public VAPID key is not a secret. The service-account JSON is sensitive and must remain in Cloudflare's encrypted secret store.
- Cloudflare Pages Functions read the KV binding and encrypted secret at runtime. If you add these after the first deployment, redeploy the Pages project.
