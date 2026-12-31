'use strict'; // Phần chỉ có ở bản web: chạy ngoại tuyến, cài lên màn hình chính, báo bản mới
$('ver').textContent = '1.21.1 (web)';
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller; let asked = false, touched = Date.now(); addEventListener('pointerdown', () => { touched = Date.now(); }, true);
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && asked) location.reload(); });
  navigator.serviceWorker.register('sw.js').then(reg => {
    const show = () => { if (!reg.waiting || !navigator.serviceWorker.controller) return; $('upd').hidden = false; $('updT').textContent = 'Có bản mới'; $('updN').textContent = 'Đã tải xong. Các máy đã chụp vẫn giữ nguyên.'; $('updB').hidden = false; $('updB').textContent = 'Cập nhật'; $('updB').onclick = () => { asked = true; reg.waiting.postMessage('cap-nhat'); };
      const auto_ = () => { if (!reg.waiting || asked) return; if (idle() && !stream && !S.recs.some(r => r.wait) && Date.now() - touched > 4000) $('updB').onclick(); else setTimeout(auto_, 3000); }; auto_(); }; // không ai đang chụp hay nhập thì tự cập nhật
    show(); reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', show); });
    // Nút Làm mới: chờ bản mới tải xong rồi chuyển sang, trả về false nếu đang là bản mới nhất
    window.newVer = async () => {
      if (!navigator.onLine) return false; const cho = ms => new Promise(z => setTimeout(z, ms)); await Promise.race([reg.update().catch(() => { }), cho(8000)]);
      for (let i = 0; i < 100 && reg.installing; i++) await cho(200); if (!reg.waiting) return false; asked = true; reg.waiting.postMessage('cap-nhat'); await cho(4000); return false;
    };
    let at = Date.now(); const look = ms => { if (!document.hidden && navigator.onLine && Date.now() - at > ms) { at = Date.now(); reg.update().catch(() => { }); } }; // mở lại sau 1 phút, có mạng lại, hoặc đang mở mỗi 10 phút thì xem có bản mới
    document.addEventListener('visibilitychange', () => look(60e3)); addEventListener('online', () => look(60e3)); setInterval(() => look(600e3), 60e3);
  }).catch(e => console.warn(e));
}
/* Dải Cài ứng dụng ngay trên màn hình chính. Bấm là cài nếu trình duyệt cho phép, nếu không thì chỉ từng bước. Bấm dấu × thì dải ẩn, còn nút nhỏ ở cuối trang */
(() => {
  const UA = navigator.userAgent, app = matchMedia('(display-mode: standalone)').matches || navigator.standalone, ios = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1), b = $('bUpd'); if (app) return;
  const mem = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v); } catch (e) { return null; } }; let ev = null;
  const bar = el('div'), t = el('div'), go = el('button', '', 'Cài đặt'), x = el('button', 'x', '×'); bar.id = 'inst'; x.setAttribute('aria-label', 'Ẩn'); t.append(el('b', '', 'Cài ra màn hình'), el('small', '', 'Chạy cả khi mất mạng')); bar.append(t, go, x); $('upd').after(bar);
  const HOW = /Zalo|FBAN|FBAV|Messenger/i.test(UA) ? `Trang đang mở trong Zalo hoặc Facebook nên chưa cài được.\n\n1. Bấm dấu ⋮ hoặc … ở góc trên.\n2. Chọn Mở bằng trình duyệt.\n3. Bấm Cài đặt lại một lần nữa.`
    : ios ? 'Cài lên iPhone, iPad:\n\n1. Bấm nút Chia sẻ (ô vuông có mũi tên lên).\n2. Chọn Thêm vào MH chính.\n3. Bấm Thêm.\n\nNên cài trước khi chụp: máy đã chụp trong trình duyệt không tự chuyển sang biểu tượng mới.'
    : /SamsungBrowser/.test(UA) ? 'Cài trên trình duyệt Samsung:\n\n1. Bấm dấu ☰ ở góc dưới.\n2. Chọn Thêm trang vào, rồi chọn Màn hình chờ.\n3. Bấm Thêm.\n\nNếu đã cài rồi thì mở bằng biểu tượng Chụp Seri Lào Cai trên màn hình.'
    : 'Cài trên Chrome:\n\n1. Bấm dấu ⋮ ở góc trên.\n2. Chọn Thêm vào màn hình chính hoặc Cài đặt ứng dụng.\n3. Bấm Cài đặt.\n\nNếu đã cài rồi thì mở bằng biểu tượng Chụp Seri Lào Cai trên màn hình.';
  const show = () => { const off = mem('cs_cai') === '1'; bar.hidden = off; b.hidden = !off; b.textContent = 'Cài ra màn hình'; };
  const run = async () => { if (!ev) return ask(HOW, 'Đã hiểu', 'Đóng'); const e = ev; ev = null; e.prompt(); const r = await e.userChoice; if (r && r.outcome === 'accepted') { bar.hidden = true; b.hidden = true; } };
  go.onclick = run; b.onclick = run; x.onclick = () => { mem('cs_cai', '1'); show(); }; show();
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ev = e; }); addEventListener('appinstalled', () => { bar.hidden = true; b.hidden = true; toast('Đã cài. Mở bằng biểu tượng trên màn hình'); });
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
