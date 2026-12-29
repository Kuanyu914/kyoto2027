/* 京都 2027 行程 App：離線用的 service worker
   - 頁面本身：有網路先抓新版，沒網路用存好的那份
   - 函式庫、字型：先用存好的，背景再更新
   - 地圖底圖：看過的區域會存起來（最多約 800 張）
   - 匯率、天氣、雲端同步：不經過這裡，app 自己記上次的資料 */
const VERSION = "kyoto2027-v3-2";
const CORE = VERSION + "-core";
const TILES = "kyoto2027-tiles";
const MAX_TILES = 800;

const SKIP = /open\.er-api\.com|api\.open-meteo\.com|firestore\.googleapis\.com|identitytoolkit\.googleapis\.com|securetoken\.googleapis\.com|firebaseinstallations|google-analytics|translate\.google/;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CORE && k !== TILES && k.startsWith("kyoto2027")).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Leaflet and font files are loaded with CORS, so they must never be saved as an
// opaque copy (the browser would refuse it and the map would break).
const NEEDS_CORS = /unpkg\.com|fonts\.gstatic\.com/;

async function fetchForCache(url) {
  try {
    const res = await fetch(url, { mode: "cors", credentials: "omit", cache: "no-cache" });
    if (res.ok) return res;
  } catch (e) {}
  if (NEEDS_CORS.test(url)) return null;
  return fetch(url, { mode: "no-cors", credentials: "omit" });
}

function usable(hit, req) {
  return hit && !(hit.type === "opaque" && req.mode === "cors");
}

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type !== "precache" || !Array.isArray(data.urls)) return;
  event.waitUntil((async () => {
    const cache = await caches.open(CORE);
    for (const url of data.urls.slice(0, 300)) {
      if (SKIP.test(url) || /tile\.openstreetmap\.org/.test(url)) continue;
      try {
        const sameOrigin = new URL(url).origin === self.location.origin;
        if (!sameOrigin && (await cache.match(url))) continue;
        const res = sameOrigin ? await fetch(url, { cache: "no-cache" }) : await fetchForCache(url);
        if (res && (res.ok || res.type === "opaque")) await cache.put(stripSearch(url), res);
      } catch (e) {}
    }
  })());
});

function stripSearch(url) {
  const u = new URL(url);
  if (u.origin === self.location.origin) { u.search = ""; u.hash = ""; }
  return u.href;
}

async function trimTiles() {
  const cache = await caches.open(TILES);
  const keys = await cache.keys();
  if (keys.length > MAX_TILES) {
    await Promise.all(keys.slice(0, keys.length - MAX_TILES).map((k) => cache.delete(k)));
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = req.url;
  if (!/^https?:/.test(url) || SKIP.test(url)) return;

  // Page itself: network first, fall back to the saved copy
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CORE);
      const saved = await cache.match(stripSearch(url), { ignoreSearch: true });
      const network = fetch(req).then((res) => {
        if (res && res.ok) cache.put(stripSearch(url), res.clone());
        return res;
      });
      if (!saved) return network;
      // Weak signal: wait at most 3.5 s for the new version, then open the saved one
      const timeout = new Promise((resolve) => setTimeout(() => resolve(null), 3500));
      try {
        const res = await Promise.race([network, timeout]);
        if (res && res.ok) return res;
      } catch (e) {}
      event.waitUntil(network.catch(() => null));
      return saved;
    })());
    return;
  }

  // Map tiles: saved copy first, keep what was viewed
  if (/tile\.openstreetmap\.org/.test(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(TILES);
      const hit = await cache.match(url);
      if (hit) return hit;
      let res = null;
      try { res = await fetch(url, { mode: "cors", credentials: "omit" }); } catch (e) {}
      if (!res || !res.ok) res = await fetch(req);
      if (res && (res.ok || res.type === "opaque")) {
        cache.put(url, res.clone()).then(() => (Math.random() < 0.05 ? trimTiles() : null));
      }
      return res;
    })());
    return;
  }

  // Libraries, fonts, other files: saved copy first, refresh in the background
  event.respondWith((async () => {
    const cache = await caches.open(CORE);
    const key = new URL(url).origin === self.location.origin ? stripSearch(url) : req;
    const hit = await cache.match(key);
    const network = fetch(req).then((res) => {
      if (res && (res.ok || (res.type === "opaque" && !NEEDS_CORS.test(url)))) cache.put(key, res.clone());
      return res;
    }).catch(() => null);
    if (usable(hit, req)) { event.waitUntil(network); return hit; }
    const res = await network;
    if (res) return res;
    return new Response("", { status: 504, statusText: "offline" });
  })());
});
