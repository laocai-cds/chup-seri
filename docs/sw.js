// Lưu sẵn toàn bộ ứng dụng để chạy không cần mạng. @BAN@ và @TEP@ do build-web.sh điền.
const NAME = 'chupseri-1.18.1-8248c67b', FILES = ["./", "app.css", "app.js", "dong.js", "huong-dan/b1.jpg", "huong-dan/b2.jpg", "huong-dan/b3.jpg", "huong-dan/b4.jpg", "huong-dan/b5.jpg", "huong-dan/ban.jpg", "huong-dan/in.jpg", "huong-dan/scan.jpg", "icon.png", "icons/192.png", "icons/512.png", "icons/apple.png", "icons/mask.png", "lib/eng.traineddata", "lib/exceljs.min.js", "lib/tesseract-core-simd-lstm.wasm.js", "lib/tesseract.min.js", "lib/worker.min.js", "manifest.webmanifest", "serial.js", "so.bin", "so.js", "units.json", "web.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' }))))));
// Địa chỉ github.io dùng chung với các trang khác, chỉ dọn bộ nhớ của riêng ứng dụng này
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('chupseri-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'cap-nhat') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(NAME).then(async c => {
    const hit = await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true }); if (hit) return hit;
    const r = await fetch(e.request); if (r.ok && r.status === 200) c.put(e.request, r.clone()); return r;
  }));
});
