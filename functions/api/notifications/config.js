export async function onRequestGet({ env }) {
  const vapidKey = env.FCM_VAPID_PUBLIC_KEY || "";
  return new Response(JSON.stringify({ vapidKey }), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
