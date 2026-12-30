'use strict'; // Phần chỉ có ở bản web: chạy ngoại tuyến, cài lên màn hình chính, báo bản mới
$('ver').textContent = 'Phiên bản 1.5.3 (web)';
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller; let asked = false, touched = Date.now(); addEventListener('pointerdown', () => { touched = Date.now(); }, true);
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && asked) location.reload(); });
  navigator.serviceWorker.register('sw.js').then(reg => {
    const show = () => { if (!reg.waiting || !navigator.serviceWorker.controller) return; $('upd').hidden = false; $('updT').textContent = 'Có bản mới'; $('updN').textContent = 'Đã tải xong. Các máy đã chụp vẫn giữ nguyên.'; $('updB').hidden = false; $('updB').textContent = 'Cập nhật'; $('updB').onclick = () => { asked = true; reg.waiting.postMessage('cap-nhat'); };
      const auto_ = () => { if (!reg.waiting || asked) return; if (idle() && !stream && !S.recs.some(r => r.wait) && Date.now() - touched > 4000) $('updB').onclick(); else setTimeout(auto_, 3000); }; auto_(); }; // không ai đang chụp hay nhập thì tự cập nhật
    show(); reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', show); });
    let at = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - at > 3600e3) { at = Date.now(); reg.update().catch(() => { }); } });
  }).catch(e => console.warn(e));
}
(() => {
  const app = matchMedia('(display-mode: standalone)').matches || navigator.standalone, ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), b = $('bUpd');
  if (app) return;
  if (ios) { const p = el('p', 'tip', 'Cài lên iPhone: mở bằng Safari, bấm Chia sẻ, chọn "Thêm vào MH chính". Nên cài để dữ liệu không bị Safari tự xóa.'); b.after(p); return; }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); b.hidden = false; b.textContent = 'Cài lên màn hình chính'; b.onclick = async () => { e.prompt(); await e.userChoice; b.hidden = true; }; });
  addEventListener('appinstalled', () => { b.hidden = true; });
})();
// Rời trang khi camera đang mở thì tắt camera
document.addEventListener('visibilitychange', () => { if (document.hidden) window.appPaused(); else window.appResumed(); });
