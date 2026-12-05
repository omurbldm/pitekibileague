const { createHash } = require("node:crypto");
const admin = require("firebase-admin");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onValueUpdated } = require("firebase-functions/v2/database");

admin.initializeApp({
  databaseURL: "https://pit-ekibi-live-default-rtdb.firebaseio.com"
});

const db = admin.database();
const messaging = admin.messaging();
const REGION = "us-central1";
const SITE_URL = "https://pitekibileague.pages.dev/#live";
const MAX_TOKENS_PER_USER = 5;

function hash(value) {
  return createHash("sha256").update(value).digest("hex");
}

exports.registerPushToken = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Sign in before registering a device.");
  }

  const token = request.data && request.data.token;
  if (typeof token !== "string" || token.length < 100 || token.length > 4096) {
    throw new HttpsError("invalid-argument", "A valid FCM token is required.");
  }

  const uid = request.auth.uid;
  const tokenId = hash(token);
  const userTokensRef = db.ref(`pushTokens/${uid}`);
  const result = await userTokensRef.transaction((current) => {
    const tokens = current && typeof current === "object" ? current : {};
    const keys = Object.keys(tokens);
    if (!tokens[tokenId] && keys.length >= MAX_TOKENS_PER_USER) return;
    tokens[tokenId] = { token, updatedAt: admin.database.ServerValue.TIMESTAMP };
    return tokens;
  });

  if (!result.committed) {
    throw new HttpsError("resource-exhausted", "This account already has the maximum number of devices.");
  }

  return { registered: true };
});

exports.removePushToken = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Sign in before removing a device.");
  }

  const token = request.data && request.data.token;
  if (typeof token !== "string" || token.length < 100 || token.length > 4096) {
    throw new HttpsError("invalid-argument", "A valid FCM token is required.");
  }

  await db.ref(`pushTokens/${request.auth.uid}/${hash(token)}`).remove();
  return { removed: true };
});

exports.notifyLiveStarted = onValueUpdated(
  {
    ref: "/live/status",
    instance: "pit-ekibi-live-default-rtdb",
    region: REGION,
    retry: false
  },
  async (event) => {
    if (event.data.before.val() !== "stopped" || event.data.after.val() !== "running") return;

    // A transaction prevents duplicate sends if Firebase redelivers the same event.
    const eventId = hash(event.id);
    const claimRef = db.ref(`pushEventClaims/${eventId}`);
    const claim = await claimRef.transaction((current) => {
      if (current) return;
      return { status: "sending", claimedAt: admin.database.ServerValue.TIMESTAMP };
    });
    if (!claim.committed) return;

    const tokensSnapshot = await db.ref("pushTokens").get();
    const targets = [];
    tokensSnapshot.forEach((userSnapshot) => {
      userSnapshot.forEach((tokenSnapshot) => {
        const value = tokenSnapshot.val();
        if (value && typeof value.token === "string") {
          targets.push({
            token: value.token,
            path: `pushTokens/${userSnapshot.key}/${tokenSnapshot.key}`
          });
        }
      });
    });

    if (!targets.length) {
      await claimRef.update({ status: "sent", tokenCount: 0, completedAt: admin.database.ServerValue.TIMESTAMP });
      return;
    }

    let successCount = 0;
    let failureCount = 0;
    const stalePaths = [];

    for (let offset = 0; offset < targets.length; offset += 500) {
      const batch = targets.slice(offset, offset + 500);
      const response = await messaging.sendEachForMulticast({
        tokens: batch.map((target) => target.token),
        data: {
          title: "🏎️ Yayın başladı",
          body: "Pit Ekibi League canlı yayında.",
          url: SITE_URL,
          eventId
        },
        webpush: {
          headers: { Urgency: "high" },
          fcmOptions: { link: SITE_URL }
        }
      });

      successCount += response.successCount;
      failureCount += response.failureCount;
      response.responses.forEach((result, index) => {
        const code = result.error && result.error.code;
        if (code === "messaging/registration-token-not-registered" ||
            code === "messaging/invalid-registration-token") {
          stalePaths.push(batch[index].path);
        }
      });
    }

    const cleanup = {};
    stalePaths.forEach((path) => { cleanup[path] = null; });
    if (stalePaths.length) await db.ref().update(cleanup);

    await claimRef.update({
      status: "sent",
      tokenCount: targets.length,
      successCount,
      failureCount,
      staleTokenCount: stalePaths.length,
      completedAt: admin.database.ServerValue.TIMESTAMP
    });
  }
);
