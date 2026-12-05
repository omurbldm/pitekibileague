const FIREBASE_WEB_API_KEY = "AIzaSyCtxBohdFdm9pm6yVlX9KGm5PoCuTpTrc4";
const FIREBASE_ADMIN_UID = "dtF2CjpDCmbBxit32AnRLjFfEE13";
const REALTIME_DATABASE_URL = "https://pit-ekibi-live-default-rtdb.firebaseio.com";
const SITE_URL = "https://pitekibileague.pages.dev";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

function base64Url(value) {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : new Uint8Array(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

async function createGoogleAccessToken(serviceAccount) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64Url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  }));

  const unsignedJwt = header + "." + claims;
  const pem = serviceAccount.private_key
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s/g, "");
  const keyBytes = Uint8Array.from(atob(pem), character => character.charCodeAt(0));
  const privateKey = await crypto.subtle.importKey(
    "pkcs8",
    keyBytes,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    new TextEncoder().encode(unsignedJwt)
  );
  const assertion = unsignedJwt + "." + base64Url(signature);

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });

  const result = await response.json();
  if (!response.ok || !result.access_token) {
    throw new Error("Google OAuth token could not be created: " + (result.error_description || result.error || response.status));
  }
  return result.access_token;
}

async function verifyAdmin(idToken) {
  const response = await fetch(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + FIREBASE_WEB_API_KEY,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken })
    }
  );
  if (!response.ok) return false;
  const result = await response.json();
  return result.users?.[0]?.localId === FIREBASE_ADMIN_UID;
}

async function sendToFid(fid, accessToken, projectId) {
  return fetch("https://fcm.googleapis.com/v1/projects/" + encodeURIComponent(projectId) + "/messages:send", {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + accessToken,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      message: {
        fid,
        data: {
          title: "PIT EKIBI LEAGUE",
          body: "YAYIN BAŞLADI! Canlı yayına katıl.",
          url: SITE_URL + "/#live"
        },
        webpush: {
          fcmOptions: { link: SITE_URL + "/#live" }
        }
      }
    })
  });
}

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get("Origin");
  if (origin && origin !== SITE_URL) return json({ error: "Origin not allowed." }, 403);

  if (!env.PUSH_SUBSCRIPTIONS) {
    return json({ error: "Push storage is not configured. Add the PUSH_SUBSCRIPTIONS KV binding." }, 503);
  }
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return json({ error: "Firebase service-account secret is not configured." }, 503);
  }

  const authorization = request.headers.get("Authorization") || "";
  const idToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!idToken || !(await verifyAdmin(idToken))) {
    return json({ error: "Admin authorization required." }, 403);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON body." }, 400);
  }

  const startedAt = Number(body.startedAt);
  if (!Number.isFinite(startedAt) || startedAt <= 0) {
    return json({ error: "Invalid live-session timestamp." }, 400);
  }

  const liveResponse = await fetch(REALTIME_DATABASE_URL + "/live.json");
  if (!liveResponse.ok) return json({ error: "Could not verify the current live session." }, 502);
  const live = await liveResponse.json();

  if (!live || live.status !== "running" || Number(live.startedAt) !== startedAt) {
    return json({ error: "The requested session is not the current running session." }, 409);
  }

  const sentKey = "sent-live:" + String(startedAt);
  const lockKey = "lock-live:" + String(startedAt);
  if (await env.PUSH_SUBSCRIPTIONS.get(sentKey)) {
    return json({ ok: true, alreadySent: true, sent: 0 });
  }
  if (await env.PUSH_SUBSCRIPTIONS.get(lockKey)) {
    return json({ ok: true, alreadySending: true, sent: 0 });
  }

  await env.PUSH_SUBSCRIPTIONS.put(lockKey, "sending", { expirationTtl: 120 });

  try {
    const serviceAccount = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
    if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
      throw new Error("Service-account JSON is missing project_id, client_email, or private_key.");
    }

    const fids = [];
    let cursor;
    do {
      const page = await env.PUSH_SUBSCRIPTIONS.list({
        prefix: "fid:",
        limit: 1000,
        ...(cursor ? { cursor } : {})
      });
      for (const key of page.keys) fids.push(key.name.slice(4));
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);

    if (fids.length === 0) {
      await env.PUSH_SUBSCRIPTIONS.put(sentKey, "no-subscribers", { expirationTtl: 60 * 60 * 24 * 30 });
      return json({ ok: true, sent: 0, message: "No subscribed devices yet." });
    }

    const accessToken = await createGoogleAccessToken(serviceAccount);
    let sent = 0;
    let removed = 0;
    const failures = [];

    for (let start = 0; start < fids.length; start += 40) {
      const batch = fids.slice(start, start + 40);
      const results = await Promise.all(batch.map(async fid => {
        const response = await sendToFid(fid, accessToken, serviceAccount.project_id);
        if (response.ok) return { ok: true };

        const errorText = await response.text();
        if (response.status === 404 || errorText.includes("UNREGISTERED")) {
          await env.PUSH_SUBSCRIPTIONS.delete("fid:" + fid);
          return { ok: false, removed: true };
        }
        return { ok: false, error: response.status + " " + errorText.slice(0, 250) };
      }));

      for (const result of results) {
        if (result.ok) sent++;
        else if (result.removed) removed++;
        else if (result.error) failures.push(result.error);
      }
    }

    await env.PUSH_SUBSCRIPTIONS.put(sentKey, String(Date.now()), { expirationTtl: 60 * 60 * 24 * 30 });
    return json({ ok: true, sent, removed, failed: failures.length });
  } catch (error) {
    console.error("Push notification send error:", error);
    return json({ error: error.message || "Notification sending failed." }, 500);
  } finally {
    await env.PUSH_SUBSCRIPTIONS.delete(lockKey);
  }
}
