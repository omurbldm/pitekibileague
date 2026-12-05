const { onValueWritten } = require("firebase-functions/v2/database");
const { initializeApp } = require("firebase-admin/app");
const { getDatabase } = require("firebase-admin/database");
const { getMessaging } = require("firebase-admin/messaging");

initializeApp();

exports.notifyWhenLiveStarts = onValueWritten("/live", async (event) => {
  const before = event.data.before.val();
  const after = event.data.after.val();

  // Send only on the transition into running, never on unrelated edits.
  if (after?.status !== "running" || before?.status === "running") return;

  const snapshot = await getDatabase().ref("pushTokens").get();
  if (!snapshot.exists()) return;

  const entries = Object.entries(snapshot.val() || {});
  const tokens = entries.map(([, value]) => value?.token).filter(Boolean);
  if (!tokens.length) return;

  for (let i = 0; i < tokens.length; i += 500) {
    const batch = tokens.slice(i, i + 500);
    const response = await getMessaging().sendEachForMulticast({
      tokens: batch,
      notification: {
        title: "PIT EKIBI LEAGUE",
        body: "🏎️ Yayın başladı! Canlı yayına katıl."
      },
      webpush: {
        fcmOptions: { link: "https://pitekibileague.pages.dev/#live" },
        notification: { icon: "/images/logo.png", badge: "/images/logo.png" }
      }
    });

    const stale = [];
    response.responses.forEach((result, index) => {
      if (!result.success && [
        "messaging/registration-token-not-registered",
        "messaging/invalid-registration-token"
      ].includes(result.error?.code)) {
        const uid = entries.find(([, value]) => value?.token === batch[index])?.[0];
        if (uid) stale.push(getDatabase().ref("pushTokens/" + uid).remove());
      }
    });
    await Promise.all(stale);
  }
});