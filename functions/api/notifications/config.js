export async function onRequestGet({ env }) {
  const vapidKey = "BDY6CGuXzpJ4qF3lJ4En-gTdF38xNYGpMiqJVu6BxoJH58s8LsOrBcpX9if5a6o-od-IWFu5LEwYkAN_F_1mO4I";
  return new Response(JSON.stringify({ vapidKey }), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
