// OffCampus service worker.
// Right now it only exists so the app can be installed as a PWA.
// Milestone 6 adds push notification handling here.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
