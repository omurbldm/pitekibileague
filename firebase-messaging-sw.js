importScripts("https://www.gstatic.com/firebasejs/13.3.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/13.3.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyCtxBohdFdm9pm6yVlX9KGm5PoCuTpTrc4",
  authDomain: "pit-ekibi-live.firebaseapp.com",
  databaseURL: "https://pit-ekibi-live-default-rtdb.firebaseio.com",
  projectId: "pit-ekibi-live",
  storageBucket: "pit-ekibi-live.firebasestorage.app",
  messagingSenderId: "568743249649",
  appId: "1:568743249649:web:9d4061133a7af631fd0b50"
});

const messaging = firebase.messaging();
messaging.onBackgroundMessage(payload => {
  self.registration.showNotification(payload.notification?.title || "PIT EKIBI LEAGUE", {
    body: payload.notification?.body || "Yayın başladı!",
    icon: "/images/logo.png",
    data: { url: payload.fcmOptions?.link || "https://pitekibileague.pages.dev/" }
  });
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = event.notification.data?.url || "https://pitekibileague.pages.dev/";
  event.waitUntil(clients.openWindow(url));
});