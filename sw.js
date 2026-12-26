/*!
 * 심쿵역사 — 서비스 워커 (GitHub Pages 웹앱/PWA)
 *
 * 전략: 가벼운 네트워크 우선(network-first) + 캐시 폴백(cache-fallback)
 *  - 앱 셸(HTML·CSS·JS·매니페스트·아이콘·개인정보처리방침)만 설치 시 미리 캐시(precache)
 *  - 그 밖의 같은 출처 정적 파일(썸네일·지도·스프라이트)은 방문할 때마다 런타임 캐시
 *  - 페이지 이동(navigation): 네트워크 우선 → 오프라인이면 캐시된 index.html
 *  - 구글 드라이브 등 다른 출처 요청은 가로채지 않음
 *  - 온라인일 때는 항상 최신 파일을 받아 캐시를 갱신하므로, 내용을 고친 뒤
 *    VERSION을 올리면 옛 캐시가 activate에서 정리됨
 */
const VERSION = "1.3.11";
const PREFIX = "simkong-gh-";
const SHELL_CACHE = PREFIX + "shell-" + VERSION;
const RUNTIME_CACHE = PREFIX + "runtime-" + VERSION;

const SHELL = [
  "./",
  "index.html",
  "app.css",
  "app.js",
  "data_core.js",
  "data_maps.js",
  "manifest.json",
  "privacy.html",
  "favicon.ico",
  "favicon-32.png",
  "favicon-16.png",
  "apple-touch-icon.png",
  "icon-192.png",
  "icon-512.png",
  "icon-192-maskable.png",
  "icon-512-maskable.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(PREFIX) && key !== SHELL_CACHE && key !== RUNTIME_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  let url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }
  if (url.origin !== self.location.origin) return; // 구글 드라이브 등 외부 요청은 통과

  // 페이지 이동: 네트워크 우선 → 오프라인이면 캐시된 index.html
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put("./index.html", copy));
          }
          return res;
        })
        .catch(() =>
          caches.match("./index.html").then((hit) => hit || caches.match("./") || Response.error())
        )
    );
    return;
  }

  // 정적 리소스: 네트워크 우선 → 성공하면 런타임 캐시 갱신 → 실패하면 캐시 폴백
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const copy = res.clone();
          caches.open(RUNTIME_CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((hit) => hit || caches.match(req, { ignoreSearch: true }) || Response.error())
      )
  );
});
