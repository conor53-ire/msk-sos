// Injection Mirror offline support: keeps the page, the hand-tracking library and its model on the phone.
const VERSION = "im-v1";
const MP = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./icon.png"];
const LIBS = [MP + "/vision_bundle.mjs", MP + "/wasm/vision_wasm_internal.js", MP + "/wasm/vision_wasm_internal.wasm", MODEL];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
    // Fetch the tracking files in the background so the app works offline even before the camera is first used.
    const c = await caches.open(VERSION);
    await Promise.all(LIBS.map(async u => { try { if (!(await c.match(u))) { const r = await fetch(u, { mode: "cors" }); if (r.ok) await c.put(u, r); } } catch (err) {} }));
    (await self.clients.matchAll()).forEach(cl => cl.postMessage("offline-ready"));
  })());
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const isLib = url.hostname === "cdn.jsdelivr.net" || url.hostname === "storage.googleapis.com";
  if (isLib) {
    // Library and model: from the phone if saved, otherwise download once and save.
    e.respondWith((async () => {
      const c = await caches.open(VERSION), hit = await c.match(req.url);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok) c.put(req.url, r.clone());
      return r;
    })());
  } else if (url.origin === location.origin) {
    // The app itself: newest version when online, saved copy when offline.
    e.respondWith((async () => {
      const c = await caches.open(VERSION);
      try { const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r; }
      catch (err) { return (await c.match(req)) || (await c.match("./index.html")) || Response.error(); }
    })());
  }
});
