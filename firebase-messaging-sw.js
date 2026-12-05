/* Firebase Cloud Messaging service worker for Pit Ekibi League. */
importScripts("https://www.gstatic.com/firebasejs/13.3.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/13.3.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyCtxBohdFdm9pm6yVlX9KGm5PoCuTpTrc4",
  authDomain: "pit-ekibi-live.firebaseapp.com",
  databaseURL: "https://pit-ekibi-live-default-rtdb.firebaseio.com",
  projectId: "pit-ekibi-live",
  storageBucket: "pit-ekibi-live.firebasestorage.app",
  messagingSenderId: "568743249649",
  appId: "1:568743249649:web:9d4061133a7af631fd0b50",
  measurementId: "G-W10071D4M7"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const data = payload.data || {};
  const title = data.title || "Pit Ekibi League";
  const options = {
    body: data.body || "Canlı yayın başladı.",
    icon: "/images/favicon.png",
    badge: "/images/favicon.png",
    tag: data.eventId ? "live-start-" + data.eventId : "live-start",
    renotify: false,
    data: { url: data.url || "https://pitekibileague.pages.dev/#live" }
  };
  return self.registration.showNotification(title, options);
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data && event.notification.data.url
    ? event.notification.data.url
    : "https://pitekibileague.pages.dev/#live";

  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("focus" in client) {
        await client.navigate(target);
        return client.focus();
      }
    }
    return clients.openWindow(target);
  })());
});
