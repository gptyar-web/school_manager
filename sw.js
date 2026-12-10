const CACHE_NAME = "school-manager-shell-v3";
const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./config.js",
  "./manifest.webmanifest",
  "./src/main.js",
  "./src/app.js",
  "./src/services/modules.js",
  "./src/ui/modules.js",
  "./src/lib/supabase.js",
  "./src/services/auth.js",
  "./src/services/dashboard.js",
  "./src/services/modules.js",
  "./src/ui/modules.js",
  "./src/domain/permissions.js",
  "./src/utils/format.js",
  "./assets/logo.svg",
  "./assets/favicon.svg",
  "./assets/favicon-16x16.png",
  "./assets/favicon-32x32.png",
  "./assets/favicon.ico",
  "./assets/apple-touch-icon.png",
  "./assets/icon-192.png",
  "./assets/icon-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(async cache => {
    await cache.addAll(APP_SHELL);
    await cache.add("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2").catch(() => {});
  }).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  const isSupabaseLibrary = url.origin === "https://cdn.jsdelivr.net" &&
    url.pathname.startsWith("/npm/@supabase/supabase-js@2");
  if (request.method !== "GET" || (url.origin !== self.location.origin && !isSupabaseLibrary)) return;
  if (url.origin === self.location.origin &&
      (url.pathname.includes("/auth/") || url.pathname.includes("/rest/") || url.pathname.includes("/storage/"))) return;
  event.respondWith(fetch(request).then(response => {
    if (response.ok && (response.type === "basic" || response.type === "cors")) {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
    }
    return response;
  }).catch(() => caches.match(request).then(cached => {
    if (cached) return cached;
    return url.origin === self.location.origin ? caches.match("./index.html") : Response.error();
  })));
});
