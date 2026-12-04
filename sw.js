// Lưu app vào máy để mở được khi không có mạng.
// Có mạng: lấy bản mới nhất từ máy chủ. Mất mạng hoặc mạng quá chậm (quá 4 giây): dùng bản đã lưu.
const CACHE = "lichtrinh-v4";
const FILES = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];
const url = f => new URL(f, self.registration.scope).href;

// iPhone không chịu mở trang từ phản hồi "đã chuyển hướng", nên chép ra một phản hồi sạch.
const clean = r => r.redirected
  ? r.blob().then(b => new Response(b, { status: r.status, statusText: r.statusText, headers: r.headers }))
  : Promise.resolve(r);

const net = (u, ms) => new Promise((ok, fail) => {
  const t = setTimeout(() => fail(new Error("timeout")), ms);
  fetch(u, { cache: "no-store" }).then(r => { clearTimeout(t); r.ok ? ok(r) : fail(new Error(r.status)); },
                                      e => { clearTimeout(t); fail(e); });
});

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(FILES.map(f => fetch(url(f), { cache: "reload" }).then(clean).then(r => r.ok && c.put(url(f), r)))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  const isPage = req.mode === "navigate";
  const u = req.url.split("#")[0];
  e.respondWith(
    net(u, 4000)
      .then(clean)
      .then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(isPage ? url("./index.html") : u, copy));
        return res;
      })
      .catch(async () => {
        const c = await caches.open(CACHE);
        const hit = await c.match(u, { ignoreSearch: true, ignoreVary: true })
          || (isPage && (await c.match(url("./index.html"), { ignoreSearch: true }) || await c.match(url("./"), { ignoreSearch: true })));
        return hit || new Response("Chưa lưu được app vào máy. Hãy mở app khi có mạng một lần.", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      })
  );
});
