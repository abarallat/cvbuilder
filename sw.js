// Service worker: keeps a copy of the app's files on the device so repeat visits load without
// waiting for the network.
//
//   - Pages (index.html): network first, so a new release shows up right away;
//     the saved copy is only used when the network fails (offline).
//   - Everything else (scripts, styles, fonts): answered from the saved copy at once, and
//     refreshed in the background for next time. Scripts and styles carry ?v=... in their URL,
//     so a changed file is a new URL and is fetched fresh.
//
// Only files from this site are handled. Requests to other sites (the icon search API) are untouched.
// To drop every saved copy after a big change, bump CACHE_NAME.

const CACHE_NAME = "cvb-files-02116e1e8b";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name !== CACHE_NAME).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(request.mode === "navigate" ? networkFirst(request) : savedFirst(request));
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (error) {
    const saved = await cache.match(request, { ignoreSearch: true });
    if (saved) return saved;
    throw error;
  }
}

async function savedFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(request);
  const refresh = fetch(request).then(response => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  });
  if (saved) {
    refresh.catch(() => {}); // offline: the saved copy is enough
    return saved;
  }
  return refresh;
}
