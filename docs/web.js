'use strict'; // Phần chỉ có ở bản web: chạy ngoại tuyến, cài lên màn hình chính, báo bản mới
$('ver').textContent = '1.10.0 (web)';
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

/* Số người đang online và lượt truy cập, dùng Firebase chung của các site xã (nhánh xa/chupseri).
   Chỉ gửi một mã ngẫu nhiên cho mỗi lần mở trang; số seri, ảnh, đơn vị không gửi đi. Mất mạng thì tự ẩn, ứng dụng vẫn chạy bình thường. */
(() => {
  const CFG = { apiKey: 'AIzaSyA8xWQ4nKuqOAg_rg-NkUD0z333C6qnkgc', authDomain: 'xaphuong-28262.firebaseapp.com', databaseURL: 'https://xaphuong-28262-default-rtdb.firebaseio.com', projectId: 'xaphuong-28262' };
  const box = el('span'), num = n => Number(n).toLocaleString('vi-VN'), got = {}, V = 'https://www.gstatic.com/firebasejs/10.14.1/'; box.id = 'live'; box.hidden = true; $('sub').after(box);
  const draw = () => { box.hidden = got.on == null; if (box.hidden) return; box.textContent = ''; box.append(el('i'), `${num(got.on)} online` + (got.all ? `, ${num(got.all)} lượt` : '')); };
  const ss = (k, v) => { try { return v === undefined ? sessionStorage.getItem(k) : sessionStorage.setItem(k, v); } catch (e) { return null; } };
  let begun = false; const go = async () => {
    if (begun || !navigator.onLine) return; begun = true;
    try {
      await script(V + 'firebase-app-compat.js'); await script(V + 'firebase-database-compat.js'); firebase.initializeApp(CFG);
      const db = firebase.database(), sid = ss('cs_sid') || Math.random().toString(36).slice(2, 10) + Date.now().toString(36); ss('cs_sid', sid);
      const all = db.ref('xa/chupseri/presence'), me = db.ref('xa/chupseri/presence/' + sid), seen = db.ref('xa/chupseri/stats/visits'); let hear = false;
      db.ref('.info/connected').on('value', async s => {
        if (s.val() !== true) { got.on = null; return draw(); }
        try { await me.onDisconnect().remove(); await me.set(true); if (!hear) { hear = true; all.on('value', x => { got.last = Math.max(1, x.numChildren()); got.on = got.last; draw(); }, () => { }); } else { got.on = got.last; draw(); } } catch (e) { console.warn('online', e); }
      });
      // Trang bị bỏ quên ở phía sau quá 30 giây thì không tính là đang online; mở lại thì tính tiếp
      let idle; const rest = () => { clearTimeout(idle); if (document.hidden) idle = setTimeout(() => db.goOffline(), 30000); else db.goOnline(); };
      document.addEventListener('visibilitychange', rest); addEventListener('pagehide', () => db.goOffline()); addEventListener('pageshow', rest); if (document.hidden) rest();
      const watch = () => seen.on('value', x => { got.all = Number(x.val()) || 0; draw(); }, () => { });
      if (ss('cs_dem')) watch(); else seen.transaction(n => (n || 0) + 1, (e, ok) => { if (!e && ok) ss('cs_dem', '1'); watch(); });
    } catch (e) { begun = false; }
  };
  setTimeout(go, 2500); addEventListener('online', () => setTimeout(go, 1000));
})();
