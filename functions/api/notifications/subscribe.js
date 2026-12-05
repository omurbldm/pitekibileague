export async function onRequestPost({ request, env }) {
  const origin = request.headers.get("Origin");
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
