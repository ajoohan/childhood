// 앱 화면(HTML·JS·CSS·그림)만 기기에 저장한다. /api/ 와 다른 주소는 건드리지 않는다 — 대화는 저장하지 않는다.
// vite.config.js가 빌드할 때 VERSION·ENTRY·FILES를 채워 dist/sw.js로 만든다.
const VERSION = "__VERSION__";
const ENTRY = "__ENTRY__";
const FILES = __FILES__;
const PREFIX = "childhood-app-";
const NAME = PREFIX + VERSION;
const FONTS = "childhood-fonts";

self.addEventListener("install", (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(NAME);
      await Promise.all(
        FILES.map(async (path) => {
          // assets/는 이름에 해시가 있어 그대로 쓰고, 나머지는 서버에 바뀌었는지 물어본다.
          const res = await fetch(path, { cache: path.startsWith("/assets/") ? "default" : "no-cache" });
          if (!res.ok || res.redirected) throw new Error(path + " " + res.status);
          // 서버가 깨는 중의 안내 화면이나 다른 버전의 HTML을 앱으로 저장하지 않는다.
          if (path === "/" && !(await res.clone().text()).includes(ENTRY)) throw new Error("다른 버전의 화면");
          await cache.put(path, res);
        })
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      // 바로 앞 버전은 남겨 둔다. 열려 있는 옛 화면이 아직 안 받은 파일을 찾을 수 있다.
      const old = (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== NAME);
      await Promise.all(old.slice(0, -1).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    if (url.pathname === "/") e.respondWith(fromCache("/", request));
    return;
  }
  if (url.pathname.endsWith(".woff2")) e.respondWith(font(request));
  else if (url.pathname.startsWith("/assets/") || FILES.includes(url.pathname)) e.respondWith(fromCache(url.pathname, request));
});

async function fromCache(path, request) {
  const hit = (await (await caches.open(NAME)).match(path)) || (path === "/" ? null : await caches.match(path));
  return hit || fetch(request);
}

async function font(request) {
  const cache = await caches.open(FONTS);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) await cache.put(request, res.clone());
  return res;
}
