async function hasFirebaseUser(idToken) {
  if (!idToken) return false;
  const response = await fetch(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=AIzaSyCtxBohdFdm9pm6yVlX9KGm5PoCuTpTrc4",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken })
    }
  );
  if (!response.ok) return false;
  const result = await response.json();
  return Array.isArray(result.users) && result.users.length > 0;
}

export async function onRequestPost({ request, env }) {
  const origin = request.headers.get("Origin");
  const authorization = request.headers.get("Authorization") || "";
  const idToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!(await hasFirebaseUser(idToken))) {
    return Response.json({ error: "Firebase sign-in required." }, { status: 401 });
  }
  if (origin && origin !== "https://pitekibileague.pages.dev") {
    return Response.json({ error: "Origin not allowed." }, { status: 403 });
  }

  if (!env.PUSH_SUBSCRIPTIONS) {
    return Response.json({ error: "Push storage is not configured." }, { status: 503 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const fid = typeof body.fid === "string" ? body.fid.trim() : "";
  if (!/^[A-Za-z0-9_-]{10,128}$/.test(fid)) {
    return Response.json({ error: "Invalid Firebase Installation ID." }, { status: 400 });
  }

  await env.PUSH_SUBSCRIPTIONS.put("fid:" + fid, JSON.stringify({
    fid,
    updatedAt: new Date().toISOString()
  }));

  return Response.json({ ok: true });
}
