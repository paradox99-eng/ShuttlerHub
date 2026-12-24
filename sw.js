const CACHE = "shuttlerhub-shell-v6";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(["/offline.html", "/icon.svg"])),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("shuttlerhub-shell-") && k !== CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  if (e.request.url === self.location.origin + "/icon.svg") {
    e.respondWith(caches.match("/icon.svg").then(icon => icon || fetch(e.request)));
    return;
  }
  if (e.request.mode === "navigate")
    e.respondWith(fetch(e.request).catch(() => caches.match("/offline.html")));
});
