/* PIT EKIBI LEAGUE - Firebase Cloud Messaging service worker */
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
  const targetUrl = data.url || "https://pitekibileague.pages.dev/#live";

  self.registration.showNotification(data.title || "PIT EKIBI LEAGUE", {
    body: data.body || "The race session has started.",
    icon: "https://pitekibileague.pages.dev/images/ferrari.png",
    badge: "https://pitekibileague.pages.dev/images/ferrari.png",
    tag: "pit-ekibi-live-session",
    data: { url: targetUrl }
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "https://pitekibileague.pages.dev/#live";

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("focus" in client) {
        await client.navigate(targetUrl);
        return client.focus();
      }
    }
    return self.clients.openWindow(targetUrl);
  })());
});
