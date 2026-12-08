// OffCampus service worker.
// 1. Lets the app be installed on a phone's home screen (a "PWA").
// 2. Shows push notifications sent by the server (src/lib/push.ts), and opens
//    the right page when the student taps one.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = { title: "OffCampus", body: "", url: "/notifications" };
  try {
    data = { ...data, ...event.data.json() };
  } catch {
    // Not JSON: show a generic notification.
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: data.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Only open pages on our own site.
  const url = new URL(event.notification.data?.url || "/notifications", self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      // Reuse an open OffCampus tab if there is one.
      for (const w of windows) {
        if ("focus" in w) {
          w.navigate(url.href);
          return w.focus();
        }
      }
      return self.clients.openWindow(url.href);
    }),
  );
});
