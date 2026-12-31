/* 광림교회 나사렛성가대 수첩 서비스워커
 * ----------------------------------------------------------------
 * 보안 원칙:
 *  · 단원 명단(개인정보)을 내려주는 Apps Script(script.google.com) 응답은
 *    절대 캐시하지 않습니다. (다른 출처 요청은 이 핸들러가 가로채지 않음)
 *  · 같은 출처(klmc-nazareth.github.io)의 정적 셸(HTML·CSS·JS·아이콘·매니페스트)만 다룹니다.
 *  · POST 요청(로그인·데이터 API)은 그대로 네트워크로 보냅니다.
 */
const ASSET_VERSION = '20261231e';          // index.html 의 ?v= 값과 항상 같게 맞춥니다
const CACHE_NAME = 'nasaret-shell-v2-' + ASSET_VERSION;
const STYLES = ['edit', 'base', 'directory', 'worship', 'modals', 'admin', 'stats'];
const SCRIPTS = ['config', 'analytics', 'state', 'api', 'auth', 'directory', 'family', 'worship', 'edit', 'stats', 'admin', 'ui', 'main'];
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/favicon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png',
  './assets/klmc-logo.png'
].concat(
  STYLES.map((n) => './styles/' + n + '.css?v=' + ASSET_VERSION),
  SCRIPTS.map((n) => './scripts/' + n + '.js?v=' + ASSET_VERSION)
);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;                     // 로그인·데이터 API(POST)는 손대지 않음

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;      // script.google.com·youtube 등 외부 요청은 캐시하지 않음

  const p = url.pathname;
  const isHtml = req.mode === 'navigate' || p === '/' || p === '/index.html';
  const isCode = p.indexOf('/styles/') === 0 || p.indexOf('/scripts/') === 0;
  const isShell = p === '/manifest.webmanifest' || p.indexOf('/assets/') === 0;
  if (!isHtml && !isCode && !isShell) return;

  if (isHtml || isCode) {
    // HTML·CSS·JS 는 항상 네트워크 우선 → 온라인일 때 최신 화면, 오프라인일 때만 저장본
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || (isHtml ? caches.match('./index.html') : Response.error())))
    );
    return;
  }

  // 정적 자산은 캐시 우선 + 뒤에서 최신본으로 갱신
  event.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || net;
    })
  );
});
