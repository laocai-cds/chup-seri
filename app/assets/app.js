'use strict';
const $ = id => document.getElementById(id), A = window.Android;
const TYPES = ['Máy tính để bàn', 'Laptop', 'Máy in', 'Máy scan', 'Switch', 'Khác'];
const TICON = ['pc', 'lap', 'print', 'scanner', 'switch', 'other'];
const TICK = '<i class="tick"><svg><use href="#i-ok"/></svg></i>', bieu = (k, on) => `<i class="ic"><svg class="i"><use href="#i-${k}"/></svg>${on ? TICK : ''}</i>`; // dấu tích xanh: loại thiết bị, đơn vị đang chọn để chụp
// Loại đã bỏ (Màn hình): máy chụp trước đây chuyển sang Khác, giữ tên loại cũ trong Ghi chú để không mất thông tin
const boLoai = r => { if (r.type && !TYPES.includes(r.type)) { r.note = [r.type, r.note].filter(Boolean).join('. '); r.type = 'Khác'; return true; } return false; };
const S = { units: [], recs: [], unit: '', type: TYPES[0], custom: false, view: 'vChup', dv: 'all', who: '' };
// Ảnh không có số: chưa đọc được gì và chưa ai xác nhận
const junk = r => !r.wait && r.check && !r.serial;
const plain = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const short = u => u.replace(/^Đảng bộ\s+/i, ''); // tên gửi lên bảng Google: giữ nguyên vì công thức của bảng đếm theo tên này
// Tên hiện ra và ghi trong Excel: Đảng ủy xã, phường và đảng bộ cấp tỉnh; ban, văn phòng, trường, báo giữ nguyên
const ten = u => /^Đảng bộ\s/i.test(u) ? 'Đảng ủy ' + short(u).replace(/^Các /, 'các ') : /^(Công an|Bộ Chỉ huy Quân sự) tỉnh/.test(u) ? 'Đảng ủy ' + u : u;
const maDv = u => plain(short(u)).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); // tên đơn vị trong link riêng, ví dụ phuong-nam-cuong
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const two = n => String(n).padStart(2, '0');
const when = t => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())} ${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`; };
let tt; function toast(m) { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 3200); }
window.toast = toast;
// Mỗi loại một ô có hình, nhìn thấy đủ, chạm một lần là chọn
function tiles(box, cur, pick, so) {
  box.textContent = ''; TYPES.forEach((t, i) => { const b = el('button', t === cur ? 'on' : ''); b.type = 'button'; b.setAttribute('aria-pressed', t === cur); b.innerHTML = `<svg class="i"><use href="#i-${TICON[i]}"/></svg>${t === cur ? TICK : ''}`; b.append(el('span', '', i ? t : 'Máy bàn')); const x = so && so(t); if (x && (x.pb || x.da)) { const k = el('i', 'pb' + (x.da > x.pb ? ' thua' : x.da === x.pb ? ' du' : ''), `${x.da}/${x.pb}`); k.title = `Đã chụp ${x.da}, phân bổ ${x.pb}`; b.append(k); } b.onclick = () => pick(t); box.append(b); });
}

/* ---------- Lưu trữ trong máy ---------- */
// Kho 'rec' giữ phần chữ, kho 'pic' giữ ảnh. Trong danh sách, ảnh chỉ là dấu '#mã', lúc cần xem mới nạp, nhờ vậy vài nghìn máy vẫn mở nhanh
let db; const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('chupseri', 2);
  r.onupgradeneeded = e => {
    const d = r.result; if (e.oldVersion < 1) { d.createObjectStore('rec', { keyPath: 'id' }); d.createObjectStore('kv'); }
    const pic = d.createObjectStore('pic'); if (e.oldVersion < 1) return;
    r.transaction.objectStore('rec').openCursor().onsuccess = ev => { // chuyển ảnh của bản cũ sang kho riêng; hỏng giữa chừng thì trình duyệt trả lại nguyên như cũ
      const c = ev.target.result; if (!c) return; const v = c.value; if (/^data:/.test(v.photo || '')) { pic.put(v.photo, v.id); c.update(Object.assign({}, v, { photo: '#' + v.id })); } c.continue();
    };
  };
  r.onblocked = () => toast('Hãy đóng các thẻ Chụp Seri Lào Cai khác đang mở');
  r.onsuccess = () => { db = r.result; db.onversionchange = () => db.close(); ok(db); }; r.onerror = () => no(r.error);
});
const tx = (st, mode, f) => new Promise((ok, no) => { const t = db.transaction(st, mode), q = f(t.objectStore(st)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); });
const pics = new Map(), hold = (k, v) => { pics.delete(k); pics.set(k, v); if (pics.size > 40) pics.delete(pics.keys().next().value); }; // giữ 40 ảnh vừa xem
async function photoOf(p) { if (!p || p[0] !== '#') return p || ''; const k = p.slice(1); let v = pics.get(k); if (!v) v = await tx('pic', 'readonly', s => s.get(k)); if (v) hold(k, v); return v || ''; }
// Ghi và xóa máy kèm ảnh trong cùng một lượt: hoặc xong cả hai, hoặc không đổi gì
const keep = f => new Promise((ok, no) => {
  const t = db.transaction(['rec', 'pic'], 'readwrite'), rec = t.objectStore('rec'), pic = t.objectStore('pic'), P = [], D = [], done = []; f({ put: r => P.push(r), delete: id => D.push(id) });
  P.forEach(r => {
    const own = '#' + r.id, ph = r.photo || ''; if (ph[0] !== '#') { if (ph) { pic.put(ph, r.id); done.push([r, ph]); } rec.put(Object.assign({}, r, { photo: ph && own })); return; }
    if (ph === own) return rec.put(r);
    pic.get(ph.slice(1)).onsuccess = e => { const v = e.target.result; if (v) pic.put(v, r.id); rec.put(Object.assign({}, r, { photo: v ? own : '' })); done.push([r, v || '']); }; // ảnh lấy từ dòng vừa gộp
  });
  D.forEach(id => { rec.delete(id); pic.delete(id); });
  t.oncomplete = () => { done.forEach(([r, v]) => { r.photo = v && '#' + r.id; if (v) hold(r.id, v); }); D.forEach(id => pics.delete(id)); ok(); gsKept(P, D, done.map(([r]) => r.id)); }; t.onerror = t.onabort = () => no(t.error);
});
const kv = (k, v) => v === undefined ? tx('kv', 'readonly', s => s.get(k)) : tx('kv', 'readwrite', s => s.put(v, k));

/* ---------- Đọc số in trên tem (không dùng mã vạch) ---------- */
const url = p => new URL(p, location.href).href;
const script = p => new Promise((ok, no) => { const s = document.createElement('script'); s.src = p; s.onload = ok; s.onerror = () => no(new Error('Không nạp được ' + p)); document.head.append(s); });
const blobUrl = async p => { const r = await fetch(url(p)); if (!r.ok) throw new Error(p); return URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'text/javascript' })); };
// Nạp sẵn mọi tệp từ trang chính để luồng nhận dạng không phải tự tải
// Hai bộ đọc: 0 cho khung hình đang ngắm, 1 cho ảnh đã chụp, để hai việc không phải chờ nhau. Máy yếu thì dùng chung một bộ
const duo = (navigator.hardwareConcurrency || 2) >= 4 && (navigator.deviceMemory || 4) >= 3; let libP;
const ocrP = [null, null]; const ocr = (n = 0) => ocrP[n] || (ocrP[n] = (async () => {
  await (libP || (libP = script('lib/tesseract.min.js').catch(e => { libP = null; throw e; })));
  const simd = WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  const core = simd ? 'lib/tesseract-core-simd-lstm.wasm.js' : 'lib/tesseract-core-lstm.wasm.js', src = A ? blobUrl : async p => url(p); // bản web dùng thẳng đường dẫn
  const [w, c, d] = await Promise.all([src('lib/worker.min.js'), src(core), fetch(url('lib/eng.traineddata')).then(r => r.arrayBuffer())]);
  const k = await Tesseract.createWorker([{ code: 'eng', data: new Uint8Array(d) }], 1, { workerPath: w, corePath: A ? c + '#.js' : c, workerBlobURL: false, cacheMethod: 'none', gzip: false });
  await k.setParameters({ user_defined_dpi: '300' });
  return k;
})().catch(e => { ocrP[n] = null; throw e; }));

// Đọc chữ: '6' coi tem là một khối, đúng nhất với tem in; '11' tìm chữ rải rác, dùng khi '6' không ra số seri. Mỗi lần chỉ chạy một lượt
const ocrQ = [Promise.resolve(), Promise.resolve()]; let ocrRun = (c, m, rot, w, n) => { n = n && duo ? 1 : 0; const p = ocrQ[n].then(async () => { const k = await ocr(n); await k.setParameters({ tessedit_pageseg_mode: m }); const d = (await k.recognize(forOcr(rot ? spin(c, rot) : c, w))).data; return { text: d.text, conf: d.confidence }; }); ocrQ[n] = p.catch(() => { }); return p; };
const hasSN = t => Serial.fromText(t).some(x => x.s === 90), sees = o => o.conf >= CONF || hasSN(o.text);
// Tem lộn ngược hoặc nằm ngang: thử đủ bốn chiều, sai chiều thì độ tin cậy thấp hẳn
const TURNS = [0, 180, 90, 270], CONF = 45;
function spin(c, d) { // xoay theo góc bất kỳ
  const o = document.createElement('canvas'), a = d * Math.PI / 180, C = Math.abs(Math.cos(a)), S = Math.abs(Math.sin(a)); o.width = Math.round(c.width * C + c.height * S); o.height = Math.round(c.width * S + c.height * C);
  const g = o.getContext('2d', { willReadFrequently: true }); if (d % 90) { g.fillStyle = '#808080'; g.fillRect(0, 0, o.width, o.height); } g.translate(o.width / 2, o.height / 2); g.rotate(a); g.drawImage(c, -c.width / 2, -c.height / 2); o.quay = { a, w: c.width, h: c.height }; return o;
}
// Ảnh để lưu chỉ xoay theo góc vuông gần nhất, không để lại góc trống
const upright = (c, d) => { const q = Math.round(d / 90) * 90 % 360; return q ? spin(c, q) : c; };
// Bộ đọc số riêng (so.js): đọc từng dòng đã cắt. flip: xuôi hay ngược ở lần đọc được gần nhất, máy sau thường cùng chiều nên thử trước
let flip = 0, turnN = 0;
const alnum = l => l.filter(x => /[0-9A-Za-z\-\/.]/.test(x.c));
// Khoảng cách giữa các chữ của số rộng bất thường, hoặc còn trống một ô ở đầu hay cuối dòng: bộ đọc đã bỏ sót một chữ, dù các chữ còn lại rất rõ
const sot = (l, u) => {
  if (u.length < 5) return false; const d = u.slice(1).map((x, i) => x.t - u[i].t).sort((a, b) => a - b), b = Math.max(8, d[Math.floor((d.length - 1) * .6)]);
  return d[d.length - 1] > b * 1.7 || (u[0] === l[0] && u[0].t > b * 2.1 + 2) || (u[u.length - 1] === l[l.length - 1] && l.w - u[u.length - 1].t > b * 2 + 2);
};
// Độ chắc của số: ký tự kém chắc nhất trong nó. Phần đầu khớp điều kiện chụp thì coi là chắc; chỗ chỉ có số thì 0 với O, 8 với B là một. Nghi sót chữ thì hạ hẳn xuống
const chac = (l, u, top) => {
  const pre = (top && top.pre) || '', n = pre && u.slice(0, pre.length).map(x => x.c).join('').toUpperCase() === pre ? pre.length : 0, so = Serial.toanSo(pre), v = u.map(x => x.c).join('').toUpperCase();
  const p = u.reduce((m, x, i) => Math.min(m, i < n ? 1 : x.d && ((so && i >= pre.length) || Serial.chuSo(v, i) ? Serial.cung(x.c, x.d) : x.c.toUpperCase() === x.d.toUpperCase()) ? Math.min(1, x.p + x.q) : x.p), 1); return sot(l, u) ? Math.min(p, .3) : p;
};
const sureOf = (lines, v, top) => { for (const l of lines) { const a = alnum(l), i = a.map(x => x.c).join('').toUpperCase().indexOf(v); if (i >= 0) return chac(l, a.slice(i, i + v.length), top); } return 0; };
// Chỗ của số v trên tem: spot là khung ôm sát số, cut là phần ảnh giữ lại (cả nhãn đứng trước)
function where(A, top, f) {
  const v = top.raw || top.v; for (const { l, q } of A) {
    const t = l.map(x => x.c).join('').toUpperCase(), i = t.indexOf(v); if (i < 0 || !q) continue; const W = q.len / q.h, p = x => (x.t - l.w / 2) / 19; // dòng đã cắt có chữ cao 19 điểm
    return { v: top.v, spot: Dong.box(q, !!f, [p(l[i]) - .75, -.95, p(l[i + v.length - 1]) + .75, .95]), cut: Dong.box(q, !!f, [-W / 2 - 1.2, -1.8, W / 2 + 1.2, 1.8]) };
  } return null;
}
async function readSo(D) {
  let best = null;
  const read = async (S, f, rot) => {
    const T = f ? S.slice().reverse() : S, A = (await So.read(T, !!f)).map((l, i) => ({ l, q: T[i].geo })).filter(({ l }) => l.length > 2 && l.reduce((s, x) => s + x.p, 0) / l.length > .6), L = A.map(x => x.l);
    const text = L.map(l => l.map(x => x.c).join('').trim()).join('\n'), K = Serial.rank(text), top = K[0], all = L.flat(), conf = all.length ? all.reduce((s, x) => s + x.p, 0) / all.length : 0;
    const r = { text, conf: conf * 100, rot: ((Math.round(rot) + f) % 360 + 360) % 360, k: top ? top.s : 0, sure: top ? Math.min(top.doan ? .6 : 1, sureOf(L, top.raw || top.v, top)) : 0, so: true, len: all.length, off: K.some(x => x.off) }; if (r.k < 80 && conf < .8) r.k = 0; if (r.k) r.at = where(A, top, f); return r;
  };
  // Thấy nhãn Serial Number mà cùng dòng không có số: tìm số ở bên phải và ngay dưới nhãn
  const near_ = async (S, f, rot) => {
    const T = await So.read(S, !!f), str = l => l.map(x => x.c).join('').trim();
    for (let i = 0; i < S.length; i++) {
      if (!S[i].geo || !Serial.bareSN(str(T[i]))) continue; const N = D.around(S[i], !!f); if (!N.length) continue; const O = await So.read(N.map(x => x.c), false); let hit = null;
      N.forEach((x, j) => { const s = str(O[j]), a = alnum(O[j]); if (x.dy < 6.5 && Serial.alone(s) && (!hit || x.dy < hit.dy - .6)) hit = { x, dy: x.dy, v: a.map(q => q.c).join('').toUpperCase(), l: O[j], a }; });
      if (hit) { const text = 'Serial Number: ' + hit.v, top = Serial.rank(text)[0]; if (top && top.s >= 80) { flip = f; const q = S[i].geo, W = q.len / q.h, x = hit.x, x0 = -W / 2 + x.x; return { text, conf: 95, rot: ((Math.round(rot) + f) % 360 + 360) % 360, k: top.s, sure: Math.min(top.doan ? .6 : 1, chac(hit.l, hit.a, top)), so: true, len: text.length, at: { v: top.v, spot: Dong.box(q, !!f, [x0 - .4, x.dy - x.h, x0 + x.len + .4, x.dy + x.h]), cut: Dong.box(q, !!f, [-W / 2 - 1.2, -1.7, Math.max(W / 2, x0 + x.len) + 1.2, Math.max(1.7, x.dy + x.h + .9)]) } }; } }
    } return null;
  };
  const S = D.n ? D.strips() : [];
  if (S.length) for (const f of [flip, 180 - flip]) {
    const r = await read(S, f, D.rot); if (Serial.hasKey(r.text)) { const z = await near_(S, f, D.rot); if (z) return z; } if (r.k >= 80) { flip = f; return r; }
    if (!best || r.k > best.k || (r.k === best.k && r.len > best.len)) best = r; if (r.conf > 88 && r.len > 7) { flip = f; break; }
  }
  if (best && ((best.k >= 40 && best.sure > .8) || (best.off && best.conf > 80))) return best; // đã đọc rõ, nhưng số không đúng điều kiện chụp: khỏi dò thêm
  // Chưa ra số: đọc từng chuỗi chữ theo góc riêng của nó
  const C = D.chains(); if (C.length) for (const f of [0, 180]) {
    const O = await Promise.all(C.map(x => read([x.c], f, -x.a))); for (let i = 0; i < C.length; i++) if (O[i].k < 90 && Serial.hasKey(O[i].text)) { const z = await near_([C[i].c], f, -C[i].a); if (z) return z; } for (const r of O) if (!best || r.k > best.k || (r.k === best.k && r.k && r.sure > best.sure)) best = r; if (best.k >= 80) return best;
  }
  for (const { S: M, rot } of D.more()) for (const f of [flip, 180 - flip]) { const r = await read(M, f, rot); if (Serial.hasKey(r.text)) { const z = await near_(M, f, rot); if (z) return z; } if (r.k >= 80) return r; if (!best || r.k > best.k) best = r; if (r.conf > 88 && r.len > 7) break; }
  return best;
}
/* Lấy hết các dòng số trên tem để chọn. Trả về { Z: tem đã nắn thẳng, L: [{ v, ten, p, b, r }] }; b: khung ôm số, r: phần ảnh giữ lại khi chọn số đó, tính theo điểm của Z.pic */
async function readAll(c, D, type, loc) { // type: loại máy, để dùng đúng điều kiện chụp của loại đó; loc: khung nào thì được lấy (khung nhỏ chỉ lấy số nằm trong khung, nhãn thì ở ngoài cũng được)
  D = D || findD(c); if (!D) return null; const avg = l => l.length ? l.reduce((s, x) => s + x.p, 0) / l.length : 0; let best = null;
  const thu = async S => { if (S.length) for (const f of [flip, 180 - flip]) { const T = await So.read(S, !!f), P = T.map(l => l.length > 3 && avg(l) > .62 ? avg(l) * Math.min(l.length, 14) : 0), w = P.reduce((a, b) => a + b, 0); if (w > 0 && (!best || w > best.w)) best = { w, S, P, f }; if (w >= 30) break; } }; // chữ lộn ngược thì đọc ra rỗng, nên một chiều đã rõ là đủ
  if (D.n) await thu(D.strips()); if (!best || best.w < 14) await thu(D.chains().map(x => x.c)); if (!best || best.w < 14) for (const { S } of D.more()) await thu(S); if (!best) return null;
  const Z = D.sheet(best.S, best.P, !!best.f); if (!Z || !Z.L.length) return null;
  const O = await So.read(Z.L.map(l => l.c), false), so = [], nhan = [], chu = []; let ma = 0; useRule(type);
  Z.L.forEach((l, i) => { const q = O[i], t = q.map(x => x.c).join(''), n = t.length; if (n < 3 || avg(q) < .55) return; chu.push(t.trim()); const X = x => (l.x0 + l.x1) / 2 + (x.t - q.w / 2) / 19 * l.h, dau = k => X(q[k]) - l.h * .35, cuoi = k => X(q[k - 1]) + l.h * .35;
    const P = Serial.parts(t); ma += P.ma || 0; P.forEach(p => p.bare ? nhan.push({ ten: p.ten, x0: dau(p.i), x1: cuoi(p.e), y: l.y, h: l.h }) : so.push({ v: p.v, ten: p.ten, x0: dau(p.i), x1: cuoi(p.e), y: l.y, h: l.h, l: q, u: q.slice(p.i, p.e), l0: p.ten ? l.x0 : dau(p.i), solo: p.e - p.i > t.trim().length * .7 })); });
  let L = []; so.forEach(o => { // số đứng một mình: nhãn trống gần nhất ở bên trái hoặc ngay phía trên là tên của nó
    let n = null, d0 = 1e9; if (!o.ten && o.solo) nhan.forEach(x => { const h = Math.max(x.h, o.h), dy = o.y - x.y, dx = o.x0 - x.x1; if (dy > h * 4.6 || dy < -h * .8 || o.x1 < x.x0 || dx > h * 28 || (Math.abs(dy) < h * .8 && dx < -h)) return; const d = Math.abs(dy) * 3 + Math.max(0, dx); if (d < d0) { d0 = d; n = x; } });
    if (n) o.ten = n.ten; const h = o.h, x0 = Math.min(o.l0, n ? n.x0 : o.x0), y0 = Math.min(o.y, n ? n.y : o.y);
    const x = { v: o.v, ten: o.ten, l: o.l, u: o.u, p: chac(o.l, o.u), h, b: [o.x0 - h * .4, o.y - h * .95, o.x1 + h * .4, o.y + h * .95], r: [x0 - h * 1.2, y0 - h * 1.8, Math.max(o.x1, n ? n.x1 : 0) + h * 1.2, o.y + h * 1.8] }, k = L.find(y => y.v === x.v);
    if (!k) L.push(x); else if (!k.ten && x.ten) Object.assign(k, x); });
  if (loc) L = L.filter(x => loc(Z.spot(...x.b)));
  const m = x => { if (x.ten && x.ten !== 'Serial Number') return null; const t = Serial.rank((x.ten ? 'Serial Number: ' : '') + x.v)[0]; return t && t.s >= 40 ? t : null; }; // dòng đúng điều kiện chụp
  const hang = x => m(x) ? 0 : ['Serial Number', 'Service Tag', '', 'Code', 'Part Number', 'Model', 'IMEI'].indexOf(x.ten) + 1 || 9; L.forEach((x, i) => { x.k = hang(x); x.i = i; x.dat = m(x); }); L.sort((a, b) => a.k - b.k || a.i - b.i);
  const t = L[0] && m(L[0]); if (t) { L[0].v = t.v; L[0].p = Math.min(t.doan ? .6 : 1, chac(L[0].l, L[0].u, t)); } useRule(); const g = Z.spot(0, 0, 1, 1), rot = ((((g.src.quay ? g.src.quay.a : 0) - g.a) * 180 / Math.PI) % 360 + 360) % 360; return { Z, L: L.slice(0, 8), hit: t ? L[0] : null, rot, ma, text: chu.join('\n') }; // ma: số mã vạch sản phẩm đã bỏ qua
}
const jpg = (c, q) => canvas(c, 0, 0, c.width, c.height, Math.min(1400, c.width)).toDataURL('image/jpeg', q || .82);
const cutOf = (Z, x) => Z.crop(...x.r, x.h); // phần ảnh có đúng dòng số đó
const tile = (Z, r) => { const W = Z.pic.width, H = Z.pic.height, k = v => Math.max(0, Math.min(1, v)); return [k(r[0] / W), k(r[1] / H), k(r[2] / W), k(r[3] / H)]; }; // vị trí theo tỉ lệ của ảnh tem
const optsOf = A => A.L.map(x => ({ v: x.v, ten: x.ten, b: tile(A.Z, x.b), r: tile(A.Z, x.r) }));
const cropBy = (c, q) => { const x = q[0] * c.width, y = q[1] * c.height, w = Math.max(20, (q[2] - q[0]) * c.width), h = Math.max(10, (q[3] - q[1]) * c.height); return canvas(c, x, y, w, h, Math.min(1100, w)).toDataURL('image/jpeg', .85); };
// Bộ đọc chung (Tesseract) trên các dòng đã cắt: ý kiến thứ hai khi bộ đọc riêng chưa ra hoặc chưa chắc
async function readTess(D, n) {
  if (!D.n) return null;
  let best = null; const cv = D.canvas();
  for (const f of [flip, 180 - flip]) { const o = await ocrRun(cv, '6', f, cv.width, n), r = { text: o.text, conf: o.conf, rot: (D.rot + f) % 360, k: (Serial.rank(o.text)[0] || { s: 0 }).s, sure: .8 }; if (r.k < 80 && r.conf < 50) r.k = 0; if (r.k >= 80) { flip = f; return r; } if (!best || r.k > best.k || (r.k === best.k && r.conf > best.conf)) best = r; }
  return best;
}
const findD = c => Dong.find(c, spin);
// Ảnh có chữ số nào không (dù chưa ra số seri): để phân biệt tem mờ với mặt bàn, dây cáp
async function hasText(c) { const D = findD(c); if (!D) return false; const S = (D.n ? D.strips() : []).concat(D.chains().map(x => x.c)); if (!S.length) return false; for (const f of [false, true]) if ((await So.read(S, f)).some(l => l.length >= 4 && l.reduce((s, x) => s + x.p, 0) / l.length > .55)) return true; return false; }
async function readLines(c, deep, D0) {
  const D = D0 || findD(c); if (!D) return null; let r = null; try { r = await readSo(D); } catch (e) { console.warn(e); }
  if (r && (r.k >= 80 || (r.k >= 40 && r.sure >= .9))) return r; if (!deep && r && turnN++ % 5) return r;
  const t = await readTess(D, deep ? 1 : 0); if (!t) return r; return !r || t.k > r.k || (t.k === r.k && !r.text) ? t : r;
}
async function readText(c, first) {
  const q = await readLines(c, true).catch(e => { console.warn(e); return null; }); if (q && q.k >= 40) return q;
  let best = q || { text: '', conf: 0, rot: first || 0 }; const L = q ? [q.rot, (q.rot + 180) % 360] : TURNS;
  for (const rot of L) { const a = await ocrRun(c, '6', rot, 1000, 1); if (hasSN(a.text)) return { text: a.text, rot, sure: .5 }; if (a.conf >= CONF && a.conf > best.conf && !best.text) best = { text: a.text, conf: a.conf, rot }; }
  return best;
}

function canvas(src, x, y, w, h, tw) { const c = document.createElement('canvas'), k = tw / w; c.width = Math.round(tw); c.height = Math.round(h * k); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, w, h, 0, 0, c.width, c.height); return c; }
const pixels = c => c.getContext('2d').getImageData(0, 0, c.width, c.height);
function forOcr(c, w) { // xám hóa, kéo tương phản, đảo màu nếu tem nền tối
  const o = canvas(c, 0, 0, c.width, c.height, w || 1500), g = o.getContext('2d'), im = pixels(o), d = im.data, h = new Array(256).fill(0); let sum = 0;
  for (let i = 0; i < d.length; i += 4) { const v = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; d[i] = v; h[v]++; sum += v; }
  const n = d.length / 4; let lo = 0, hi = 255, a = 0; while ((a += h[lo]) < n * .02) lo++; a = 0; while ((a += h[hi]) < n * .02) hi--;
  const inv = sum / n < 100, k = 255 / Math.max(20, hi - lo);
  for (let i = 0; i < d.length; i += 4) { let v = Math.max(0, Math.min(255, (d[i] - lo) * k)); if (inv) v = 255 - v; d[i] = d[i + 1] = d[i + 2] = v; }
  g.putImageData(im, 0, 0); return o;
}

/* ---------- Trùng và gần giống ---------- */
// Hai seri chỉ khác nhau ở các chữ dễ đọc nhầm (0/O, 1/I, 8/B, 5/S, 2/Z). Bản cũ có đọc mã vạch: cả hai đều từ mã vạch thì là hai máy thật.
const byCode = r => r.via === 'Mã vạch';
const twin = (v, code, skip) => { const f = Serial.fold(v); return v && S.recs.find(r => r !== skip && r.serial && r.serial !== v && !(code && byCode(r)) && Serial.fold(r.serial) === f); };
function warnings(list) { // id → { bad: trùng hẳn, other }
  const g = new Map(), out = new Map(); list.forEach(r => { if (!r.serial) return; const k = Serial.fold(r.serial); g.has(k) ? g.get(k).push(r) : g.set(k, [r]); });
  g.forEach(a => { if (a.length > 1) a.forEach(r => { const o = a.find(x => x !== r && x.serial === r.serial) || a.find(x => x !== r && x.serial !== r.serial && !(byCode(x) && byCode(r))); if (o) out.set(r.id, { bad: o.serial === r.serial, other: o }); }); }); return out;
}

/* ---------- Gộp hai lần chụp của cùng một seri ---------- */
// Giữ dòng cũ, bổ sung chỗ còn thiếu. Thông tin khác nhau thì ghi thêm vào Ghi chú, không bỏ mất. Trả về null nếu không có gì mới.
function fuse(o, n, hit) {
  const m = Object.assign({}, o), extra = [], had = o.note || '', put = x => { if (x && !had.includes(x)) extra.push(x); };
  ['model', 'user'].forEach(k => { if (n[k] && n[k] !== o[k]) { if (!o[k]) m[k] = n[k]; else put(`${k === 'user' ? 'Người dùng' : 'Model'} khác: ${n[k]}`); } }); put(n.note);
  const solid = r => byCode(r) && !r.check; if (solid(n) && !solid(o)) { m.via = 'Mã vạch'; if (!had.includes('Cũng chụp ở')) m.check = false; if (n.photo) m.photo = n.photo; } else if (!o.photo && n.photo) m.photo = n.photo;
  if (n.unit !== o.unit) { const t = `Cũng chụp ở ${ten(n.unit)}`; if (!had.includes(t)) { put(t); m.check = true; } }
  if (extra.length) m.note = [had, ...extra].filter(Boolean).join('; '); if (hit) m.times = (o.times || 1) + 1;
  return ['model', 'user', 'note', 'via', 'check', 'photo', 'times'].some(k => m[k] !== o[k]) ? m : null;
}
async function fuseIn(old, n, drop) { // drop: dòng phải xóa vì đã gộp vào dòng cũ
  const m = fuse(old, n, true); await keep(s => { if (drop) s.delete(drop.id); s.put(m); });
  if (drop) S.recs = S.recs.filter(x => x !== drop); S.recs[S.recs.indexOf(old)] = m; return m;
}
const fusedMsg = (v, old, unit) => old.via === 'Mã sản phẩm' && old.unit === unit ? `Mã sản phẩm ${v} đã chụp, tự gộp` : old.unit === unit ? `Seri ${v} đã có, tự gộp vào máy cũ` : `Seri ${v} đã có ở ${ten(old.unit)}, đã gộp và đánh dấu xem lại`;
const exact = () => { const g = new Map(); S.recs.slice().sort((a, b) => a.at - b.at).forEach(r => { if (r.serial) g.has(r.serial) ? g.get(r.serial).push(r) : g.set(r.serial, [r]); }); return [...g.values()].filter(a => a.length > 1); };
async function fuseAll() {
  const G = exact(), n = G.reduce((s, a) => s + a.length - 1, 0); if (!n || !await ask(`Gộp ${n} dòng trùng seri vào máy chụp trước? Thông tin khác nhau được ghi vào Ghi chú.`, 'Gộp')) return;
  try { for (const a of G) { let o = a[0]; for (const r of a.slice(1)) o = await fuseIn(o, r, r); } } catch (e) { toast('Không gộp hết được, hãy thử lại'); render(); return; }
  S.chk = ''; render(); toast(`Đã gộp ${n} dòng trùng`);
}

/* ---------- Camera ---------- */
let stream, scanT, torch = false;
async function openCam(m) {
  if (typeof m === 'string') setMode(m);
  if (!S.unit) return pickUnit(u => { setUnit(u); openCam(); });
  if (!$('cam').hidden) return;
  autoStart();
  $('cam').hidden = false; $('hits').textContent = ''; $('camHint').textContent = 'Đang mở camera';
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
    if ($('cam').hidden) return st.getTracks().forEach(t => t.stop());
    stream = st; $('vid').srcObject = st; await $('vid').play();
    const t = st.getVideoTracks()[0], cp = t.getCapabilities ? t.getCapabilities() : {};
    if (cp.focusMode && cp.focusMode.includes('continuous')) t.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => { });
    $('camT').style.visibility = cp.torch ? 'visible' : 'hidden'; torch = false; $('camT').classList.remove('on');
    zcap = cp.zoom && cp.zoom.max > 1 ? cp.zoom : null; setZoom(1); layoutCam(); modeHint(); if (A && A.awake) A.awake(true); scan();
  } catch (e) { closeCam(); toast(e.name === 'NotAllowedError' ? 'Chưa có quyền camera. Bật quyền Máy ảnh cho ứng dụng trong Cài đặt' : 'Không mở được camera. Hãy vào Danh sách máy, bấm Camera máy'); }
}
function closeCam() { clearTimeout(scanT); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; $('vid').srcObject = null; $('cam').hidden = true; if (A && A.awake) A.awake(false); }
function shown_() { const v = $('vid'), b = v.getBoundingClientRect(), k = Math.min(b.width / v.videoWidth, b.height / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k; return { k, w, h, x: b.left + (b.width - w) / 2, y: b.top + (b.height - h) / 2 }; }
/* Khung ngắm. nho: khung theo ý người dùng, mặc định vừa một dòng số; tắt thì khung lớn ôm cả tem. w, h: cỡ khung nhỏ tính theo bề ngang của hình camera, nên đổi máy hay xoay ngang vẫn đúng tỉ lệ */
const KH = { nho: true, w: .9, h: .14, to: null, r: 1, keo: false, biet: false };
function layoutCam() { // đặt khung ngắm theo đúng phần hình đang hiện
  const v = $('vid'); if (!stream || !v.videoWidth) return; const st = $('stage'), k = Math.min(st.clientWidth / v.videoWidth, st.clientHeight / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k;
  const fh = Math.min(h * .66, w * .94), fw = Math.min(w * .94, fh * 1.7), x = (st.clientWidth - fw) / 2, y = (st.clientHeight - h) / 2 + (h - fh) * .42, e = $('frame'), f = e.style; KH.to = { x, y, w: fw, h: fh }; KH.r = w;
  const W = KH.nho ? Math.min(fw, Math.max(84, KH.w * w)) : fw, H = KH.nho ? Math.min(fh, Math.max(36, KH.h * w)) : fh, l = x + (fw - W) / 2, t = y + (fh - H) / 2;
  f.left = l + 'px'; f.top = t + 'px'; f.width = W + 'px'; f.height = H + 'px'; e.classList.toggle('nho', KH.nho); v.style.transformOrigin = `${x + fw / 2}px ${y + fh / 2}px`;
  const g = $('keo').style; g.left = Math.min(st.clientWidth - 6, l + W + 14) + 'px'; g.top = Math.min(st.clientHeight - 52, t + H + (KH.nho ? 4 : -24)) + 'px'; $('keoT').hidden = KH.biet; $('camKhung').querySelectorAll('button').forEach(b => { const on = !!b.dataset.k === KH.nho; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
}
function grab(pad, to) { // cắt đúng vùng khung ngắm từ hình camera. to: lấy vùng khung lớn dù đang dùng khung nhỏ
  const v = $('vid'), o = $('stage').getBoundingClientRect(), b = to && KH.to, f = b ? { left: o.left + b.x, top: o.top + b.y, right: o.left + b.x + b.w, bottom: o.top + b.y + b.h } : $('frame').getBoundingClientRect(), s = shown_(), p = pad || 0, cl = (n, m) => Math.max(0, Math.min(m, n));
  const x = cl((f.left - s.x) / s.k - p, v.videoWidth), y = cl((f.top - s.y) / s.k - p, v.videoHeight), w = cl((f.right - s.x) / s.k + p, v.videoWidth) - x, h = cl((f.bottom - s.y) / s.k + p, v.videoHeight) - y;
  const c = canvas(v, x, y, w, h, w); c.off = { x, y }; return c;
}
// Khung nhỏ nằm ở đâu trên ảnh c (ảnh cắt bằng grab): [trái, trên, phải, dưới]
const khungTren = c => { const f = $('frame').getBoundingClientRect(), s = shown_(), X = q => (q - s.x) / s.k - c.off.x, Y = q => (q - s.y) / s.k - c.off.y; return [X(f.left), Y(f.top), X(f.right), Y(f.bottom)]; };
// Phần trong khung nhỏ: chừa thêm phía trên, phía dưới và lấy hết bề ngang, để số dài hơn khung không bị cắt cụt
function trongKhung(c) {
  const r = khungTren(c), p = Math.max(24, (r[3] - r[1]) * .35), cl = n => Math.round(Math.max(0, Math.min(c.height, n))), y0 = cl(r[1] - p), y1 = cl(r[3] + p), n = canvas(c, 0, y0, c.width, Math.max(8, y1 - y0), c.width); n.goc = { x: 0, y: y0 }; n.khung = r; return n;
}
const dauVet = () => { const c = grab(60, true); return gray(KH.nho ? trongKhung(c) : c); }; // dấu vết của hình trong khung, để biết tem đã rời đi chưa
const namTrong = (b, r) => { const [x, y] = Dong.turn(b.u, b.v, -b.a), d = (r[3] - r[1]) * .12; if (x > r[0] && x < r[2] && y > r[1] - d && y < r[3] + d) return true;
  const [u, v] = Dong.turn((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, b.a), h = b.th || b.h / 1.9; return Math.abs(u - b.u) < b.w * .4 && Math.abs(v - b.v) < h * .9; }; // tâm của số nằm trong khung, hoặc giữa khung nằm ngay trên dòng số (tem nằm dọc)
// Số chạm mép ảnh thì có thể bị cắt mất một phần, không được lấy
const oMep = (b, c) => { const [x, y] = Dong.turn(b.u, b.v, -b.a), h = (b.th || b.h / 1.9) * .5, dx = Math.cos(b.a) * b.w / 2, dy = Math.sin(b.a) * b.w / 2; return [1, -1].some(k => { const X = x + k * dx, Y = y + k * dy; return X < h || Y < h || X > c.width - h || Y > c.height - h; }); };
async function scan() {
  if (!stream) return;
  try {
    if (auto) { if ($('vid').videoWidth && !KH.keo && $('pick').hidden && $('rule').hidden && $('chon').hidden) await autoStep(); }
  } catch (e) { console.warn(e); }
  if (stream) { clearTimeout(scanT); scanT = setTimeout(scan, auto ? 60 : 300); }
}
function take(v) { if (mode !== 'form' && !v) return snap(); if (!stream || !$('vid').videoWidth) return; const c = grab(20); closeCam(); openForm({ canvas: c, picked: v }); }
async function fromFile(f) {
  if (!f) return;
  try {
    const u = URL.createObjectURL(f), i = new Image(); i.src = u; await i.decode();
    const w = i.naturalWidth, h = i.naturalHeight, c = canvas(i, 0, 0, w, h, Math.min(2400, w, 2400 * w / h)); URL.revokeObjectURL(u); openForm({ canvas: c });
  } catch (e) { toast('Không mở được ảnh này'); }
}

// Khung ngắm co lại ôm sát dòng số vừa thấy. b: vùng trên ảnh gốc, c: khung hình đã cắt từ camera
let hugT; function hug(b, c, ok) {
  const e = $('hug'); if (!b || !c || !c.off || !stream) return unhug(); const st = $('stage').getBoundingClientRect(), s = shown_(); let a = b.a, x = b.u * Math.cos(a) - b.v * Math.sin(a), y = b.u * Math.sin(a) + b.v * Math.cos(a);
  const q = b.src.quay; if (q) { const t = -q.a, u = x - b.src.width / 2, w = y - b.src.height / 2; x = u * Math.cos(t) - w * Math.sin(t) + q.w / 2; y = u * Math.sin(t) + w * Math.cos(t) + q.h / 2; a -= q.a; }
  const X = s.x + (x + c.off.x) * s.k - st.left, Y = s.y + (y + c.off.y) * s.k - st.top, W = b.w * s.k + 10, H = b.h * s.k + 8; a = Math.atan2(Math.sin(a), Math.cos(a)); if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI;
  if (e.hidden) { const f = $('frame').style; e.className = ''; e.style.cssText = `left:${f.left};top:${f.top};width:${f.width};height:${f.height};transform:none`; e.hidden = false; e.getBoundingClientRect(); } // bắt đầu từ khung lớn rồi co dần
  e.className = 'on' + (ok ? ' ok' : ''); e.style.cssText = `left:${X - W / 2}px;top:${Y - H / 2}px;width:${W}px;height:${H}px;transform:rotate(${a}rad)`; $('frame').classList.add('dim2'); clearTimeout(hugT); hugT = setTimeout(unhug, ok ? 900 : 2500);
}
function unhug() { clearTimeout(hugT); $('hug').hidden = true; $('frame').classList.remove('dim2'); }

/* ---------- Tự động chụp liên tiếp ---------- */
let mode = 'auto', auto = true, Q = null, ac = null, zoom = 1, zcap = null; // Q: trạng thái của lượt chụp đang mở
function setMode(m) {
  mode = m; auto = m === 'auto';
  $('hits').textContent = ''; if (Q) Q.L = label(); if (stream) modeHint(); if (m !== 'form') ocr().catch(() => { });
}
const moiDua = () => KH.nho && Serial.rule.pre.length && !Serial.rule.mo ? `Đưa số ${dauSo()} vào khung` : Serial.rule.only ? 'Đưa dòng Serial Number vào khung' : 'Đưa số vào khung, giữ chắc tay';
const modeHint = () => hint(mode === 'snap' ? 'Bấm nút tròn liên tục, máy đọc số sau' : moiDua());
function setZoom(z) { // máy có zoom thật thì dùng, không thì phóng hình
  zoom = z; const t = stream && stream.getVideoTracks()[0]; $('camZ').textContent = z + '×'; $('vid').style.transform = '';
  if (zcap && t) t.applyConstraints({ advanced: [{ zoom: Math.min(zcap.max, Math.max(zcap.min, z)) }] }).catch(() => { zcap = null; setZoom(z); }); else if (z > 1) $('vid').style.transform = `scale(${z})`;
}
const label = () => ({ tried: 0, votes: 0, dem: {} });
// Loại thiết bị theo đầu số trong Điều kiện chụp, đầu dài hơn thắng; đầu một hai chữ dễ trùng nên chỉ tính cho loại đang chọn
const loaiDau = v => { let b = '', n = 0; v = String(v || ''); TYPES.forEach(t => Serial.list(RU.pre[t]).forEach(p => { if (v.startsWith(p) && (p.length > 2 || t === S.type) && (p.length > n || (p.length === n && t === S.type))) { b = t; n = p.length; } })); return b || Serial.loai(v); };
const loaiCua = v => loaiDau(v) || S.type; // đầu số đã biết thì ghi đúng loại máy, dù đang chọn loại khác
function autoStart() {
  Q = { L: label(), last: '', ref: null, since: 0, reads: 0, label: false, sn: false, ri: 0, off: 0, text: '', held: '', ids: [], skip: '', skipAt: 0, nhan: [], opts: [], vong: 0, hep: 0, cat: 0, done: null, prev: null, n: 0, rec: null }; $('saved').hidden = true; camType(); camUnit();
  { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) { } So.boot().catch(e => console.warn(e)); ocr().then(() => duo && ocr(1)).catch(() => { }); }
}
function camType() { const i = TYPES.indexOf(S.type); $('camType').innerHTML = bieu(TICON[i], true); $('camType').append(el('span', '', i ? S.type : 'Máy bàn')); $('camTypes').hidden = true; tiles($('camTypes'), S.type, t => { S.type = t; render(); camType(); drawRule(); if (Q) { Q.L = label(); Q.ref = null; Q.done = null; fresh(Q); modeHint(); } }, t => tdLoai(S.unit, t)); }
function camUnit() { $('camUnit').innerHTML = bieu('unit', !!S.unit); const [so, co] = soMay(S.unit), n = el('em', co ? '' : 'khong', so); n.append(el('small', '', ' máy')); $('camUnit').append(el('span', '', cap(ten(S.unit))), n); }
const hint = t => { if ($('camHint').textContent !== t) $('camHint').textContent = t; };
// Tiếng màn trập: hai tiếng "tách" ngắn liền nhau, tự tạo nên không cần tệp âm thanh
let clickBuf; function shutter() {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume();
    if (!clickBuf) { const R = ac.sampleRate; clickBuf = ac.createBuffer(1, Math.round(R * .17), R); const d = clickBuf.getChannelData(0); [[0, .028, .8], [.075, .04, 1]].forEach(([at, len, v]) => { for (let i = 0, n = R * len, o = Math.round(at * R); i < n * 2.2 && o + i < d.length; i++) d[o + i] += (Math.random() * 2 - 1) * v * Math.exp(-i / n * 4) + Math.sin(i / R * 2 * Math.PI * 1900) * v * .45 * Math.exp(-i / n * 6); }); let m = 0; d.forEach(x => { m = Math.max(m, Math.abs(x)); }); for (let i = 0; i < d.length; i++) d[i] *= .95 / m; }
    const s = ac.createBufferSource(); s.buffer = clickBuf; s.connect(ac.destination); s.start();
  } catch (e) { } if (navigator.vibrate) navigator.vibrate(90);
}
function beep(ok) { try { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = ok ? 1250 : 420; g.gain.value = .25; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + (ok ? .12 : .25)); } catch (e) { } if (navigator.vibrate) navigator.vibrate(ok ? 90 : [60, 60, 60]); }
function gray(c) { const t = canvas(c, 0, 0, c.width, c.height, 32), d = pixels(t).data, o = []; for (let i = 0; i < d.length; i += 4) o.push((d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8); return o; }
const diff = (a, b) => !a || !b || a.length !== b.length ? 255 : a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
// Seri đọc bằng chữ gần giống máy vừa lưu: có thể là máy cùng lô, cũng có thể là đọc sai cùng một tem
const near = v => S.recs.slice(-30).find(r => { const a = Serial.fold(v), b = Serial.fold(r.serial); return a.length === b.length && [...a].filter((x, i) => x !== b[i]).length <= 2; });
function chips(list, via) { // số gần giống máy đã có: chạm để lưu thành máy khác
  const key = list.join('|'); if ($('hits').dataset.k === key && $('hits').children.length) return; $('hits').dataset.k = key; $('hits').textContent = '';
  list.slice(0, 4).forEach(v => { const b = el('button', 'mono', v); b.onclick = () => { if (!stream) return; if (S.recs.some(r => r.serial === v)) return accept(v, via, false, grab(20), []); autoSave(v, via, false, grab(20)); }; $('hits').append(b); });
}
// Tem không có số đúng điều kiện: hiện hết các dòng số thấy được để chạm chọn. Số đọc ra nhiều lần đứng trước, đọc khác nhau một hai chữ coi là một
function gomSo(q, A, c) {
  const gan = (a, b) => a.length === b.length && [...a].filter((x, i) => x !== b[i]).length <= 2; q.vong = (q.vong || 0) + 1;
  A.L.forEach(x => { let o = q.opts.find(y => y.v === x.v) || q.opts.find(y => y.ten === x.ten && gan(y.v, x.v)); if (!o) q.opts.push(o = { v: x.v, ten: x.ten, n: 0, p: 0, lan: q.vong }); o.n++; o.moi = q.vong; if (x.p > o.p) Object.assign(o, { v: x.v, p: x.p, pic: () => cutOf(A.Z, x), c }); });
  q.opts = q.opts.filter(o => q.vong - o.moi < 4); const L = q.opts.filter(o => o.n > 1 || o.p > .8).slice(0, 6), key = 'so:' + L.map(o => o.v + o.ten).join('|'); if ($('hits').dataset.k === key) return L.length; $('hits').dataset.k = key; $('hits').textContent = '';
  L.forEach(o => { const b = el('button', 'so'); b.append(el('small', '', o.ten || 'Số trên tem'), el('b', 'mono', o.v)); b.onclick = () => chamSo(o); $('hits').append(b); }); return L.length;
}
const daLuu = r => `Đã lưu máy thứ ${Q.n}${r.type !== S.type ? ', ' + r.type : ''}${r.check ? ', cần xem lại' : ''}${tdChu(r)}`;
// Vừa lấy tay một số chưa có trong điều kiện: một chạm để thêm đầu số đó, lần sau máy cùng loại tự chụp
function goiY(v) {
  const L = Serial.list(RU.pre[S.type]), d = Serial.dau(v), h = $('hits'); if (!stream || !L.length || Serial.khop(v) || d.length < 3 || loaiCua(v) !== S.type) return;
  h.textContent = ''; h.dataset.k = 'them'; const b = el('button', 'them'); b.append('Thêm ', el('b', 'mono', d), ' vào điều kiện, lần sau tự chụp');
  b.onclick = () => { RU.pre[S.type] = Serial.list(RU.pre[S.type] + ', ' + d).join(', '); luuRule(); drawRule(); h.textContent = ''; h.dataset.k = ''; toast(`Đã thêm ${d} vào điều kiện chụp`); }; h.append(b);
}
async function chamSo(o) {
  if (!stream || !Q) return; const pic = o.pic(), c = grab(60); Q.opts = []; $('hits').textContent = ''; $('hits').dataset.k = '';
  const old = S.recs.find(r => r.serial === o.v); if (old) { Q.last = ''; return accept(o.v, 'Đọc chữ', false, c, null, '', pic); } await autoSave(o.v, 'Đọc chữ', false, c, '', pic);
}
async function autoSave(v, via, flag, c, note, pic) {
  const s = pic || canvas(c, 0, 0, c.width, c.height, Math.min(1100, c.width)), r = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), at: Date.now(), unit: S.unit, type: loaiCua(v), serial: v, who: S.who, model: '', user: '', note: note || '', via, check: flag, photo: s.toDataURL('image/jpeg', .72) };
  Q.last = v; Q.done = dauVet(); Q.L = label(); fresh(Q); S.recs.push(r); // ghi nhận ngay để lượt quét sau không lưu trùng
  try { await keep(x => x.put(r)); } catch (e) { S.recs = S.recs.filter(x => x !== r); Q.last = ''; beep(false); return hint('Không lưu được, bộ nhớ máy có thể đã đầy'); }
  Q.n++; Q.rec = r; Q.ids.push(r.id); shutter(); $('hits').textContent = ''; $('frame').classList.add('ok'); setTimeout(() => $('frame').classList.remove('ok'), 700);
  $('saved').hidden = false; $('savedN').textContent = v; $('savedT').textContent = daLuu(r); hint('Đưa máy tiếp theo vào khung'); camUnit(); render(); goiY(v); nhac(r);
}
// Vừa xóa mà tem còn trong khung thì chưa chụp lại; tem rời khung 4 giây mới tính là chụp mới
const skipping = L => { if (!Q.skip || !L.some(v => Q.skip.includes(v))) return false; if (Date.now() - Q.skipAt > 4000) { Q.skip = ''; return false; } Q.skipAt = Date.now(); return true; };
async function accept(v, via, flag, c, others, note, pic) {
  const old = S.recs.find(r => r.serial === v);
  if (old) { const same = v === Q.last; Q.last = v; Q.done = dauVet(); Q.L = label(); fresh(Q); if (same) return;
    try { await fuseIn(old, { unit: S.unit, via, check: flag, note: '', photo: (pic || canvas(c, 0, 0, c.width, c.height, Math.min(1100, c.width))).toDataURL('image/jpeg', .8) }); } catch (e) { beep(false); return hint('Không lưu được, bộ nhớ máy có thể đã đầy'); }
    $('hits').textContent = ''; beep(old.unit === S.unit); hint(fusedMsg(v, old, S.unit)); render(); return;
  }
  const tw = twin(v, via === 'Mã vạch'); if (tw) { Q.done = dauVet(); Q.L = label(); chips([v], via); return hint(`Gần giống ${tw.serial} ở ${ten(tw.unit)}. Máy khác thì chạm vào seri`); }
  if (via === 'Đọc chữ' && near(v) && Q.L.votes < 4) return hint('Gần giống máy vừa lưu, đang đọc lại cho chắc'); // đọc ra như nhau 4 lần thì coi là máy khác cùng lô
  await autoSave(v, via, flag, c, note, pic);
}
// Hai lần đọc chữ có phải cùng một tem không: so các cụm 3 ký tự, chịu được đọc sai vài chỗ
const grams = t => { const s = String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), g = new Set(); for (let i = 0; i + 3 <= s.length; i++) g.add(s.slice(i, i + 3)); return g; };
const alike = (a, b) => { const x = grams(a), y = grams(b), n = Math.min(x.size, y.size); if (n < 6) return true; let k = 0; x.forEach(v => { if (y.has(v)) k++; }); return k / n >= .2; };
const fresh = q => { q.opts = []; q.vong = 0; if (($('hits').dataset.k || '').startsWith('so:')) { $('hits').textContent = ''; $('hits').dataset.k = ''; } q.cat = 0; q.gan = false; q.text = ''; q.since = Date.now(); q.reads = 0; q.label = false; q.sn = false; }; // xong một tem thì tính lại từ đầu
// Số đáng tin tới mức không cần xem lại: hai lần đọc ra như nhau và không có chữ dễ nhầm với số
const clear = v => !/[OIQ]/.test(v);
/* Mỗi khung hình đọc ra một số là một phiếu. Số rõ thì hai phiếu là chụp, càng mờ càng cần nhiều phiếu giống nhau. Các phiếu sau chỉ đọc lại đúng chỗ vừa thấy số nên rất nhanh */
const ganGiong = (a, b) => { if (a.length === b.length) return [...a].filter((x, i) => x !== b[i]).length <= 2; if (Math.abs(a.length - b.length) > 1) return false; const [m, n] = a.length < b.length ? [a, b] : [b, a]; let i = 0; for (const x of n) if (x === m[i]) i++; return i >= m.length - 1; };
// Các máy cùng lô có seri dài bằng nhau: khác độ dài thì nghi đọc thừa hoặc thiếu chữ
const lech = v => { const L = S.recs.filter(r => r.serial && !r.check && r.type === loaiCua(v) && r.serial !== v && r.serial.slice(0, 4) === v.slice(0, 4)).map(r => r.serial.length); return L.length > 1 && L.every(n => n === L[0]) && L[0] !== v.length; };
function boPhieu(L, v, p, named) { // trả về { n: số phiếu của v, can: cần bao nhiêu, s: độ chắc, nghi }
  for (const k in L.dem) if (k !== v && !ganGiong(k, v)) delete L.dem[k]; const o = L.dem[v] = L.dem[v] || { n: 0, p: 0, x: 0 }; o.n++; o.p = Math.max(o.p, p); if (p <= .3) o.x++; L.votes = o.n;
  const s = o.x * 2 > o.n ? Math.min(.3, o.p) : o.p, dai = lech(v) || Serial.saiKhuon(v), khac = Object.keys(L.dem).reduce((t, k) => t + (k === v ? 0 : L.dem[k].n), 0); let can = s >= .95 && named ? 2 : s >= .8 ? 3 : s >= .6 ? 4 : s >= .4 ? 5 : 8;
  if (near(v)) can = Math.max(can, 3); if (dai) can = Math.max(can, 6); return { n: o.n, can: can + khac * 2, s, nghi: dai || s < .4 };
}
// Chờ khung hình kế tiếp của camera. Trả về true khi trình duyệt báo chắc chắn là khung mới
const khungMoi = () => new Promise(ok => { const v = $('vid'); if (!v.requestVideoFrameCallback) return setTimeout(ok, 45); const t = setTimeout(ok, 200); v.requestVideoFrameCallback(() => { clearTimeout(t); ok(true); }); });
// Đọc lại số ở khung b trên khung hình mới c
async function docLai(c, b, cu) { // cu: số đọc ở lượt trước
  const K = Dong.lai(c, b); if (!K.length) return null; const R = await So.read(K.map(k => k.c), false); let best = null;
  K.forEach((k, j) => {
    const l = R[j]; let u = alnum(l.filter(x => x.t > k.x0 - 9 && x.t < k.x1 + 9)); if (cu && !cu.startsWith('SN') && u.length > 6 && u[0].c + u[1].c === 'SN') u = u.slice(2); if (u.length < 5) return; const top = Serial.rank('Serial Number: ' + u.map(x => x.c).join(''))[0]; if (!top || top.s < 80) return; { const i = u.map(x => x.c).join('').toUpperCase().indexOf(top.raw || top.v); if (i > 0) u = u.slice(i); }
    const p = Math.min(top.doan ? .6 : 1, chac(l, u, top)); if (!best || p > best.p) best = { v: top.v, p, spot: k.box(u[0].t - 7, u[u.length - 1].t + 7) };
  }); return best;
}
async function autoStep() {
  const q = Q, nho = KH.nho; let c = grab(60, true), th = gray(c); const dai = nho ? trongKhung(c) : c, tn = nho ? gray(dai) : th, steady = diff(th, q.prev) < 12, alive = () => stream && auto && q === Q && KH.nho === nho && !KH.keo && $('pick').hidden && $('chon').hidden && $('rule').hidden; q.prev = th;
  if (q.done && diff(tn, q.done) >= (nho ? 9 : 14)) q.done = null; // tem cũ đã rời khung: hai máy cùng loại có tem gần giống hệt nhau nên không so với ảnh cũ nữa
  if (diff(th, q.ref) >= 14) { q.ref = th; q.refAt = Date.now(); q.reads = Math.min(q.reads, 3); } // hình đổi: đọc lại ít nhất một lần, có thể chỉ do rung tay
  if (!steady || q.done) return;
  // Khung nhỏ chỉ là một dải ngang: tem nghiêng hay nằm dọc thì hai đầu số bị cắt cụt. Lượt trước không ra số thì lượt này nhìn cả vùng rộng, vẫn chỉ lấy số có tâm nằm trong khung
  const rong = nho && q.hep % 2 === 1, n = rong ? Object.assign(c, { goc: { x: 0, y: 0 }, khung: khungTren(c) }) : dai; q.hep++;
  const cut_ = b => { if (!nho || rong) return false; const [, y] = Dong.turn(b.u, b.v, -b.a), h = (b.th || b.h / 1.9) * 1.2, d = Math.abs(Math.sin(b.a)) * b.w / 2; return (n.goc.y > 0 && y - d < n.goc.y + h) || (n.goc.y + n.height < c.height && y + d > n.goc.y + n.height - h); };
  const L = q.L; let text = '', rot = 0, sure = 0, spot = null, cut = null, all = null; L.tried++;
  // Đổi khung tìm thấy trên phần trong khung nhỏ (n) về khung hình lớn (c)
  const ve = b => { const g = Dong.goc(b, n); if (!nho) return g; const [x, y] = Dong.turn(g.u, g.v, -g.a), [u, v] = Dong.turn(x + n.goc.x, y + n.goc.y, g.a); return Object.assign(g, { src: c, u, v }); };
  const trong = b => !nho || namTrong(b, n.khung);
  try {
    const D = findD(n), d = D && await readLines(n, false, D); if (!alive() || L !== q.L) return;
    if (d && (d.k >= 40 || sees(d))) { text = d.text; rot = d.rot; sure = d.sure || 0; if (d.at) { spot = ve(d.at.spot); cut = ve(d.at.cut); if (!trong(spot)) spot = cut = null; } }
    if (D && (!d || d.k < 40 || (nho && !spot))) { // chưa ra số đúng điều kiện: lấy hết các dòng số trên tem, hoặc trong khung nhỏ
      all = await readAll(n, D, null, nho ? b => trong(ve(b)) : null); if (!alive() || L !== q.L) return;
      if (all) { if (all.text.length > text.length) text = all.text; rot = all.rot; let x = all.hit;
        // Khung nhỏ chỉ thấy số, không thấy nhãn: nhìn ra cả tem một lần xem đó có phải số sau Serial Number không
        if (!x && nho && all.L.length && Serial.rule.only) { const e = all.L[0]; if (!e.ten && (!Serial.rule.pre.length || Serial.rule.mo || Serial.khop(e.v))) {
          let g = q.nhan.find(y => ganGiong(y.v, e.v)); if (!g) q.nhan = q.nhan.concat(g = { v: e.v, ten: '', dat: false, n: 0 }).slice(-6); if (!g.ten && g.n++ < 4) { const W = await readAll(c); if (!alive() || L !== q.L) return; const y = W && (W.L.find(y => y.v === e.v) || W.L.find(y => ganGiong(y.v, e.v))); if (y) { g.ten = y.ten; g.dat = !!y.dat; } }
          e.ten = g.ten; if (g.dat) { x = e; const t = Serial.rank('Serial Number: ' + e.v)[0]; if (t && t.s >= 80) e.v = t.v; } } }
        if (x) { all.hit = x; sure = x.p; spot = ve(all.Z.spot(...x.b, x.h)); cut = ve(all.Z.spot(...x.r, x.h)); } }
    }
  } catch (e) { console.warn(e); } if (!alive() || L !== q.L) return;
  if (text) q.off = 0; else {
    if (++q.off >= 5) { q.off = 0; q.held = ''; q.label = false; q.sn = false; L.dem = {}; fresh(q); unhug(); modeHint(); } return;
  }
  // Chữ khác hẳn lần trước mới là sang tem khác, lúc đó đếm lại từ đầu
  if (!q.text || !alike(q.text, text)) { if (q.text) L.dem = {}; fresh(q); q.text = text; } else q.text = (q.text + ' ' + text).slice(-1500);
  q.reads++; if (Serial.hasKey(text)) { q.sn = true; if (!rong) q.gan = true; } // gan: nhãn nằm ngay trong khung, không phải ở chỗ khác trên tem
  const K = Serial.rank(text), t = K.find(x => x.s === 90), k0 = !t && K.find(x => x.s >= 40 && (!q.sn || x.tin)), nhanTen = all && all.hit ? all.hit.ten === 'Serial Number' : !!t; let v = all && all.hit ? all.hit.v : nho && !spot ? '' : (t || k0 || {}).v;
  const named = nhanTen || (!!Serial.loai(v) && !Serial.saiKhuon(v)); // đầu số đã biết và đúng khuôn thì chắc là số seri, không cần thấy nhãn cùng dòng
  if (v || Serial.looksLabel(text)) q.label = true; else q.held = ''; // tem cũ đã rời khung hẳn
  if (v && spot && nho && !rong && Math.abs(Math.sin(spot.a)) > .1 && (cut_(spot) || Serial.saiKhuon(v)) && !(Serial.loai(v) && !Serial.saiKhuon(v)) && ++q.cat <= 4) { q.hep = 1; return; } // số cụt đầu: nhìn rộng ngay lượt sau
  if (v) {
    q.hep = 0; if (v === q.last && S.recs.some(r => r.serial === v || r.guess === v)) { q.done = tn; return hint('Đã chụp, đưa máy tiếp theo vào'); } // vẫn là số vừa chụp
    for (let i = 0, hut = 0; ;) {
      if (skipping([v])) return; if (spot && oMep(spot, c)) { L.dem = {}; return hint('Số bị cắt ở mép, đưa cả dòng số vào khung'); } hug(spot, c); const co = S.recs.some(r => r.serial === v) || twin(v, false), b = boPhieu(L, v, sure, named), pic = () => cut && Dong.draw(cut);
      if (b.n >= b.can) {
        const vet = nho ? gray(trongKhung(c)) : th; if (co) { await accept(v, 'Đọc chữ', true, upright(c, rot), null, '', pic()); if (q === Q) q.done = vet; return; }
        hug(spot, c, true); return shoot(c, vet, v, rot, b.nghi ? 0 : b.s, pic(), b.nghi);
      }
      hint(b.n > 3 ? 'Số hơi mờ. Giữ yên, hoặc lùi ra một chút cho rõ' : 'Thấy số, giữ yên máy'); if (!spot) return;
      for (let moi = null; !moi;) { // các khung hình sau: chỉ nhìn lại chỗ đó
        if (++i > 14 || hut > 2) return; const chac_ = await khungMoi(); if (!alive() || L !== q.L) return; const c1 = grab(60, true), t1 = gray(c1), lac = diff(t1, th); if (lac >= 14) return; if (!lac && !chac_) continue; // vẫn là khung hình cũ thì không tính thêm phiếu
        moi = await docLai(c1, Object.assign({}, spot, { src: c1 }), v).catch(e => { console.warn(e); return null; }); if (!alive() || L !== q.L) return; if (!moi) { hut++; continue; } if (nho && !namTrong(moi.spot, khungTren(c1))) return; // số đã ra khỏi khung
        const du = cut ? cut.u - spot.u : 0, dv = cut ? cut.v - spot.v : 0; c = c1; th = t1; q.prev = t1; v = moi.v; sure = moi.p; spot = moi.spot; if (cut) cut = Object.assign({}, cut, { src: c1, a: spot.a, u: spot.u + du, v: spot.v + dv });
      }
    }
  }
  if (q.held && alike(q.held, text)) { q.held = (q.held + ' ' + text).slice(-3000); return hint('Tem này đã chụp, đưa máy tiếp theo vào'); }
  const la = nho && all && all.L[0]; if (la && la.ten && !['Serial Number', 'Service Tag'].includes(la.ten)) { gomSo(q, all, c); return hint(`Số này là ${la.ten}. Đưa khung sang số seri`); }
  if (all && gomSo(q, all, c)) return hint(Serial.rule.mo && Serial.rule.only ? 'Chưa thấy dòng Serial Number. Chạm vào số cần lấy' : Serial.rule.pre.length ? `Chưa thấy số ${dauSo()} Chạm vào số cần lấy` : 'Chạm vào số cần lấy');
  hint(q.gan ? 'Thấy dòng Serial Number nhưng số còn mờ, đưa gần hơn' : nho || Serial.rule.only || !q.label ? moiDua() : 'Thấy tem, đang tìm số');
}
/* Bấm nhanh: lưu ảnh ngay, đọc seri ở phía sau. Ảnh chưa đọc xong vẫn còn nếu ứng dụng bị tắt giữa chừng. */
function shoot(c, th, guess, rot, sure, pic, nghi) { // tự chụp ngay khung hình vừa thấy số, đọc kỹ ở phía sau
  Q.last = guess; Q.done = th; Q.held = ''; Q.L = label(); fresh(Q); $('hits').textContent = ''; shutter(); $('frame').classList.add('ok'); setTimeout(() => $('frame').classList.remove('ok'), 700); hint('Đã chụp, đưa máy tiếp theo vào');
  return snap(c, { guess, rot, sure, nghi: nghi || undefined, crop: pic ? jpg(pic, .85) : undefined });
}
async function snap(c0, more) {
  if (!stream || !$('vid').videoWidth) return; const c = c0 && c0.getContext ? c0 : grab(60, true), s = canvas(c, 0, 0, c.width, c.height, Math.min(1800, c.width)), q = Q, kh = KH.nho && c.off && khungTren(c);
  const r = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), at: Date.now(), unit: S.unit, type: more && more.guess ? loaiCua(more.guess) : S.type, dk: S.type, serial: '', who: S.who, model: '', user: '', note: '', via: 'Chưa đọc được', check: true, wait: true, vung: kh ? [kh[0] / c.width, kh[1] / c.height, kh[2] / c.width, kh[3] / c.height] : undefined, photo: s.toDataURL('image/jpeg', .86) }; if (more) Object.assign(r, more);
  if (!more) { $('cam').classList.add('flash'); setTimeout(() => $('cam').classList.remove('flash'), 90); shutter(); }
  S.recs.push(r); try { await keep(x => x.put(r)); } catch (e) { S.recs = S.recs.filter(x => x !== r); beep(false); return hint('Không lưu được, bộ nhớ máy có thể đã đầy'); }
  q.n++; q.rec = r; q.ids.push(r.id); banner(r.guess || `Máy thứ ${q.n}`, r.guess ? `Máy thứ ${q.n}, đang kiểm tra lại` : 'Đang đọc số seri'); camUnit(); render(); readQueue();
}
const banner = (a, b) => { $('saved').hidden = false; $('savedN').textContent = a; $('savedN').className = /^[\x20-\x7e]+$/.test(a) ? 'mono' : ''; $('savedT').textContent = b; $('savedC').hidden = !(Q && Q.rec && Q.rec.opts); };
const toCanvas = async src => { const i = new Image(); i.src = await photoOf(src); await i.decode(); return canvas(i, 0, 0, i.naturalWidth, i.naturalHeight, i.naturalWidth); };
let reading = false;
async function readQueue() {
  if (reading) return; reading = true;
  for (let r; r = S.recs.find(x => x.wait);) {
    let K = [], c = null, strong = false, alt = '', bare = false, all = null, pic = ''; try {
      c = await toCanvas(r.photo); const doc = loc => readAll(c, null, r.dk || r.type, loc).catch(e => { console.warn(e); return null; }), kh = r.vung && r.vung.map((x, i) => x * (i % 2 ? c.height : c.width));
      if (kh) { all = await doc(b => namTrong(b, kh)); const L = all ? all.L.filter(x => !x.ten || x.ten === 'Serial Number' || x.ten === 'Service Tag') : []; if (all && !all.hit && !r.guess && L.length === 1) { all.hit = L[0]; all.ep = true; } } // người dùng tự ngắm đúng một số rồi bấm nút: lấy luôn số đó, nhưng chưa thấy nhãn số seri nên vẫn nhắc xem lại
      if (!kh || (!r.guess && !(all && all.L.length))) all = await doc(); let rot = all ? all.rot : 0;
      if (all && all.hit) { K = [{ v: all.hit.v, s: 90, src: 'Chữ sau S/N' }]; strong = !all.ep && (all.hit.p >= .85 || (r.guess === all.hit.v && all.hit.p >= .4)); pic = jpg(cutOf(all.Z, all.hit), .85); }
      else if (!r.guess && all && !all.L.length && all.ma && !Serial.hasKey(all.text)) bare = 'Chỉ có mã vạch, đã bỏ ảnh';
      else if (!r.guess && !(all && all.L.length)) { // chưa thấy dòng số nào: đọc kỹ cả ảnh
        const o = await readText(c, r.rot); K = Serial.rank(o.text); rot = o.rot; strong = o.sure >= .95; if (o.at && K[0] && o.at.v === K[0].v) pic = jpg(Dong.draw(o.at.cut), .85);
        if (!K.length && !Serial.looksLabel(o.text)) bare = !await hasText(c);
      }
      if (rot) c = upright(c, rot); } catch (e) { console.warn(e); }
    if (!S.recs.includes(r)) continue; // đã sửa hoặc xóa trong lúc đọc
    if (bare) { // chụp nhầm chỗ không có số: bỏ, vẫn hoàn tác được vài giây
      r.wait = false; const mine = Q && Q.rec === r; if (await drop(r)) { $('undoT').textContent = bare === true ? 'Ảnh không có số, đã bỏ' : bare; if (mine && stream) { Q.n = Math.max(0, Q.n - 1); Q.last = ''; lastShot(); camUnit(); hint('Ảnh vừa rồi không có số. Đưa số vào khung'); } } continue;
    }
    const t = K.find(x => x.s === 90) || (r.guess ? { v: r.guess, s: 90 } : K.find(x => x.s >= 40)), sure = t && !r.nghi && clear(t.v) && (r.guess ? t.v === r.guess && (strong || r.sure >= .9) : strong), full = () => pic || (r.guess && t.v === r.guess && r.crop) || (c ? jpg(c, .75) : r.photo), old = t && S.recs.find(x => x !== r && x.serial === t.v), n = Object.assign({}, r, { wait: false, guess: undefined, rot: undefined, sure: undefined, nghi: undefined, vung: undefined, dk: undefined, crop: undefined }), left = S.recs.filter(x => x.wait).length - 1;
    if (old) {
      try { await fuseIn(old, Object.assign({}, r, { serial: t.v, via: viaOf(t.src), check: !sure, crop: undefined, photo: full() }), r); } catch (e) { console.warn(e); r.wait = false; continue; }
      if (Q && Q.n) Q.n--; if (Q && Q.rec === r) { Q.last = t.v; lastShot(); } if (stream) { beep(old.unit === r.unit); hint(fusedMsg(t.v, old, r.unit)); }
    } else {
      if (t) { n.serial = t.v; n.type = loaiDau(t.v) || r.type; n.via = viaOf(t.src); n.check = !sure || Serial.saiKhuon(t.v) || !!twin(t.v, false, r); if (r.guess && r.guess !== t.v) alt = r.guess; if (alt && alt !== t.v) n.note = `Lần đọc khác: ${alt}`; n.photo = full(); }
      else if (all && all.L.length) { n.opts = optsOf(all); n.via = 'Chưa chọn số'; n.photo = jpg(all.Z.pic); } // không có số đúng điều kiện: giữ cả tem, hiện hết các dòng số để chọn
      S.recs[S.recs.indexOf(r)] = n; try { await keep(s => s.put(n)); } catch (e) { console.warn(e); }
      if (Q && Q.rec === r) { Q.rec = n; if (n.serial) Q.last = n.serial; banner(n.serial || (n.opts ? 'Chưa chọn số' : 'Chưa đọc được seri'), n.serial ? daLuu(n) : n.opts ? `Tem có ${n.opts.length} dòng số` : 'Đã giữ ảnh, xem lại sau trong Danh sách máy'); if (n.serial && stream) nhac(n); if (n.opts && stream) hint('Chưa thấy số đúng điều kiện. Bấm Chọn số, hoặc chụp máy tiếp theo'); }
      if (stream && !left && !r.guess && !n.serial && !n.opts) beep(false);
    }
    if (stream) camUnit(); render();
  }
  reading = false;
}
/* Chọn số: hiện ảnh tem đã nắn thẳng, khoanh từng dòng số, chạm vào số nào thì lấy số đó và ảnh chỉ còn phần có số ấy */
let CH = null;
async function openChon(r) {
  CH = r; const u = await photoOf(r.photo); if (CH !== r) return; const box = $('chBox'), list = $('chList'); $('chImg').src = u; box.querySelectorAll('button').forEach(x => x.remove()); list.textContent = '';
  r.opts.forEach((o, i) => {
    const m = el('button', 'kh'), b = el('button', 'so'); m.setAttribute('aria-label', o.v); m.style.cssText = `left:${o.b[0] * 100}%;top:${o.b[1] * 100}%;width:${(o.b[2] - o.b[0]) * 100}%;height:${(o.b[3] - o.b[1]) * 100}%`;
    b.append(el('small', '', o.ten || 'Số trên tem'), el('b', 'mono', o.v)); m.onclick = b.onclick = () => chonSo(r, o); box.append(m); list.append(b); });
  $('chon').hidden = false;
}
const closeChon = () => { CH = null; $('chon').hidden = true; if (Q) { Q.L = label(); fresh(Q); } };
async function chonSo(r, o) {
  if (!S.recs.includes(r)) return closeChon(); let photo = r.photo; try { photo = cropBy(await toCanvas(r.photo), o.r); } catch (e) { console.warn(e); }
  const n = Object.assign({}, r, { serial: o.v, type: loaiDau(o.v) || r.type, via: 'Đọc chữ', check: !!twin(o.v, false, r), photo, opts: undefined }), old = S.recs.find(x => x !== r && x.serial === o.v), mine = Q && Q.rec === r;
  try { if (old) { await fuseIn(old, n, r); if (mine) { Q.n = Math.max(0, Q.n - 1); Q.last = o.v; lastShot(); } } else { S.recs[S.recs.indexOf(r)] = n; await keep(s => s.put(n)); if (mine) { Q.rec = n; Q.last = o.v; banner(o.v, daLuu(n)); } } } catch (e) { console.warn(e); return toast('Không lưu được, bộ nhớ máy có thể đã đầy'); }
  closeChon(); if (stream) { camUnit(); hint(old ? fusedMsg(o.v, old, r.unit) : 'Đã lưu, đưa máy tiếp theo vào'); if (Q) Q.done = dauVet(); } else toast(old ? fusedMsg(o.v, old, r.unit) : 'Đã lấy số ' + o.v); beep(!old || old.unit === r.unit); render(); if (!old) { goiY(o.v); nhac(n); }
}
/* Xóa một máy, giữ lại vài giây để hoàn tác */
let lastDel = null, delT;
async function drop(r) {
  try { r.photo = await photoOf(r.photo); await keep(s => s.delete(r.id)); } catch (e) { toast('Không xóa được'); return false; }
  S.recs = S.recs.filter(x => x.id !== r.id); lastDel = r; clearTimeout(delT); $('undoT').textContent = 'Đã xóa ' + (r.serial || 'ảnh chưa có seri'); $('undo').hidden = false; delT = setTimeout(() => { $('undo').hidden = true; lastDel = null; }, 7000); render(); return true;
}
async function undrop() {
  const r = lastDel; if (!r) return; clearTimeout(delT); lastDel = null; $('undo').hidden = true;
  try { await keep(s => s.put(r)); } catch (e) { return toast('Không khôi phục được'); } S.recs.push(r); S.recs.sort((a, b) => a.at - b.at); if (Q) { Q.skip = ''; Q.last = r.serial; if (stream) { Q.ids.push(r.id); Q.n++; lastShot(); camUnit(); } } render(); toast('Đã khôi phục'); if (r.wait) readQueue(); // xóa lúc chưa đọc xong thì đọc tiếp
}
function lastShot() { // hiện lại máy chụp ngay trước đó để có thể xóa tiếp
  let r = null; while (Q.ids.length && !(r = S.recs.find(x => x.id === Q.ids[Q.ids.length - 1]))) Q.ids.pop();
  Q.rec = r || null; if (r) banner(r.serial || (r.opts ? 'Chưa chọn số' : 'Chưa đọc được seri'), r.wait ? 'Đang đọc số seri' : r.opts ? `Tem có ${r.opts.length} dòng số` : `Máy vừa chụp${r.check ? ', cần xem lại' : ''}`); else $('saved').hidden = true;
}
async function undoAuto() {
  const r = Q && Q.rec && S.recs.find(x => x.id === Q.rec.id); if (!r || !await drop(r)) return;
  Q.n = Math.max(0, Q.n - 1); Q.skip = [r.serial, r.guess].filter(Boolean); Q.skipAt = Date.now(); Q.last = ''; Q.L = label(); fresh(Q); lastShot(); camUnit(); hint('Đã xóa. Muốn chụp lại thì đưa tem ra rồi đưa vào'); // tem còn trong khung thì chưa tự lưu lại
}

/* ---------- Phiếu nhập ---------- */
let F = null, job = 0;
function openForm(o) {
  const r = o.rec; F = { rec: r, unit: r ? r.unit : S.unit, photo: r ? r.photo : '', via: r ? r.via : 'Nhập tay', touched: !!(r || o.picked) };
  $('fT').textContent = r ? 'Sửa thông tin máy' : 'Kiểm tra số seri'; $('fDel').style.visibility = r ? 'visible' : 'hidden'; $('fNext').textContent = r ? 'Lưu thay đổi' : 'Lưu, chụp máy tiếp'; $('fSave').hidden = !!r; $('fNext').style.gridColumn = r ? '1/3' : '';
  $('iSerial').value = r ? r.serial : o.picked || ''; $('iType').value = r ? r.type : S.type; formType(); $('iModel').value = r ? r.model : ''; $('iUser').value = r ? r.user : ''; $('iNote').value = r ? r.note : '';
  $('fUnit').textContent = F.unit ? cap(ten(F.unit)) : ''; $('cands').textContent = ''; $('fState').textContent = ''; $('form').querySelector('.body').scrollTop = 0; $('fPic').classList.remove('big');
  if (o.canvas) { const c = o.canvas, s = canvas(c, 0, 0, c.width, c.height, Math.min(1100, c.width)); F.photo = s.toDataURL('image/jpeg', .72); }
  if (o.picked) F.via = 'Đọc chữ';
  if (r && r.opts && !r.serial) photoOf(r.photo).then(u => { if (F && F.rec === r) { F.base = u; F.opts = r.opts; $('fState').textContent = 'Chạm vào số cần lấy, hoặc gõ theo ảnh.'; showOpts(); } }).catch(() => { });
  else if (r && !r.serial && r.photo) toCanvas(r.photo).then(c => { if (F && F.rec === r) { F.touched = false; read(c); } }).catch(() => { });
  if (r && r.check) $('fState').textContent = 'So số seri với ảnh. Đúng thì bấm Lưu để bỏ dấu cần xem lại.';
  showPic(F.photo);
  $('form').hidden = false; check(); if (o.canvas) read(o.canvas, o.picked); else if (!r) $('iSerial').focus();
}
const formLoai = v => { const l = loaiDau(v); if (l && $('iType').value !== l) { $('iType').value = l; formType(); } };
function formType() { tiles($('fTypes'), $('iType').value, t => { $('iType').value = t; formType(); draft(); }); }
function showPic(p) { const i = $('fPic'); i.hidden = !p; i.removeAttribute('src'); if (p) photoOf(p).then(u => { if (F && F.photo === p) { if (u) i.src = u; else i.hidden = true; } }).catch(() => { }); }
async function read(c, picked) {
  const me = ++job, live = () => me === job && F; let text = '';
  if (picked) { $('fState').textContent = 'Đã lấy số.'; return; }
  $('fState').textContent = 'Đang đọc số…'; let bad = false;
  try {
    const A = await readAll(c, null, $('iType').value).catch(e => { console.warn(e); return null; }); if (!live()) return;
    if (A && A.L.length) { // hiện hết các dòng số trên tem; số đúng điều kiện thì chọn sẵn
      F.base = jpg(A.Z.pic, .85); F.opts = optsOf(A); F.text = A.text; if (F.touched) { showOpts(); return; }
      if (A.hit) { await layOpt(F.opts[0]); $('fState').textContent = 'Đã lấy số. So lại với ảnh, dễ nhầm 0 với O, 1 với I, 8 với B.'; } else { F.photo = F.base; showPic(F.photo); $('fState').textContent = 'Chạm vào số cần lấy, hoặc gõ theo ảnh.'; showOpts(); } return;
    }
    const o = await readText(c); text = o.text; if (o.rot && live()) { const u = upright(c, o.rot); F.photo = jpg(u, .75); $('fPic').src = F.photo; draft(); }
  } catch (e) { console.warn(e); bad = true; }
  if (!live()) return;
  const R = Serial.rank(text).filter(x => x.s >= 40); show(R); F.text = text;
  $('fState').textContent = R.length ? 'Đã lấy số. So lại với ảnh, dễ nhầm 0 với O, 1 với I, 8 với B.' : bad ? 'Không đọc được chữ trên máy này. Hãy gõ số seri theo ảnh.' : 'Không thấy số seri. Hãy chụp gần hơn hoặc gõ tay theo ảnh.';
}
// Các dòng số trên tem trong phiếu nhập. Chọn số nào thì ảnh co lại đúng phần có số đó
function showOpts() { const cur = $('iSerial').value; $('cands').textContent = ''; (F.opts || []).forEach(o => { const b = el('button', o.v === cur ? 'on' : ''); b.append(el('span', 'mono', o.v), el('small', '', o.ten || 'Số trên tem')); b.onclick = () => { F.touched = true; layOpt(o); }; $('cands').append(b); }); check(); }
async function layOpt(o) { const f = F; $('iSerial').value = o.v; formLoai(o.v); f.via = 'Đọc chữ'; try { const i = new Image(); i.src = f.base; await i.decode(); if (F !== f) return; f.photo = cropBy(canvas(i, 0, 0, i.naturalWidth, i.naturalHeight, i.naturalWidth), o.r); showPic(f.photo); } catch (e) { console.warn(e); } if (F === f) showOpts(); }
const viaOf = s => s === 'Mã sản phẩm' ? s : 'Đọc chữ';
function show(R) {
  if (R[0] && !F.touched) { $('iSerial').value = R[0].v; F.via = viaOf(R[0].src); formLoai(R[0].v); }
  $('cands').textContent = ''; const cur = $('iSerial').value;
  if (R.length > 1 || (R[0] && R[0].v !== cur)) R.forEach(x => { const b = el('button', x.v === cur ? 'on' : ''); b.append(el('span', 'mono', x.v), el('small', '', x.src)); b.onclick = () => { $('iSerial').value = x.v; F.touched = true; F.via = viaOf(x.src); show(R); check(); }; $('cands').append(b); });
  check();
}
function dup() { const v = Serial.clean($('iSerial').value); return v && S.recs.find(r => r.serial === v && (!F.rec || r.id !== F.rec.id)); }
const formTwin = () => twin(Serial.clean($('iSerial').value), F.via === 'Mã vạch', F.rec);
function check() { draft(); const d = dup(), t = !d && formTwin(); $('fWarn').hidden = !d && !t; if (d) $('fWarn').textContent = `Seri này đã có ở ${ten(d.unit)} (${when(d.at)}). Lưu sẽ gộp vào máy đó`; else if (t) $('fWarn').textContent = `Gần giống ${t.serial} đã có ở ${ten(t.unit)}. Xem kỹ 0 với O, 1 với I, 8 với B`; }
/* Phiếu đang nhập dở: giữ lại nếu ứng dụng bị tắt ngang */
let draftT; const FIELDS = { serial: 'iSerial', type: 'iType', model: 'iModel', user: 'iUser', note: 'iNote' };
function draft() { clearTimeout(draftT); draftT = setTimeout(() => { if (!F) return; const d = { rec: F.rec && F.rec.id, unit: F.unit, photo: F.photo, via: F.via }; Object.keys(FIELDS).forEach(k => { d[k] = $(FIELDS[k]).value; }); if (d.photo || d.serial) kv('nhap', d).catch(() => { }); }, 250); }
async function restoreDraft() {
  const d = await kv('nhap').catch(() => null); if (!d) return false; const rec = d.rec && S.recs.find(r => r.id === d.rec); if (d.rec && !rec) { clearDraft(); return false; }
  boLoai(d); openForm(rec ? { rec } : {}); F.unit = d.unit; F.photo = d.photo; F.via = d.via; F.touched = !!d.serial; $('fUnit').textContent = cap(ten(d.unit)); Object.keys(FIELDS).forEach(k => { $(FIELDS[k]).value = d[k]; });
  showPic(d.photo); check(); $('iSerial').blur(); $('fState').textContent = 'Phiếu đang nhập dở lần trước. Kiểm tra rồi bấm Lưu.'; toast('Đã khôi phục máy đang nhập dở');
  if (!d.serial && d.photo) toCanvas(d.photo).then(c => { if (F) read(c); }).catch(() => { }); return true;
}
const clearDraft = () => { clearTimeout(draftT); tx('kv', 'readwrite', s => s.delete('nhap')).catch(() => { }); };
const closeForm = () => { clearDraft(); job++; F = null; $('form').hidden = true; };
async function save(next) {
  const serial = Serial.clean($('iSerial').value); if (!serial) { toast('Chưa có số seri'); return $('iSerial').focus(); }
  if (!F.unit) return toast('Chưa chọn đơn vị');
  const d = dup(); if (d && F.rec && !await ask(`Seri ${serial} đã có ở ${ten(d.unit)}. Gộp máy đang sửa vào máy đó, còn một dòng?`, 'Gộp')) return;
  const t = !d && formTwin(); if (t && !(F.rec && F.rec.serial === serial) && !await ask(`Seri ${serial} gần giống ${t.serial} đã có ở ${ten(t.unit)}. Đây có đúng là máy khác không?`, 'Đúng, lưu máy này', 'Xem lại')) return;
  if (!F) return;
  const old = F.rec, r = { id: old ? old.id : Date.now() + '-' + Math.random().toString(36).slice(2, 7), at: old ? old.at : Date.now(), unit: F.unit, type: $('iType').value, serial, model: $('iModel').value.trim(), user: $('iUser').value.trim(), note: $('iNote').value.trim(), via: F.via, photo: F.photo, check: false, who: old && old.who || S.who, times: old && old.times };
  if (d) {
    try { await fuseIn(d, r, old); } catch (e) { return toast('Không lưu được, bộ nhớ máy có thể đã đầy'); }
    closeForm(); render(); toast(fusedMsg(serial, d, r.unit)); if (next && !old) openCam(); return;
  }
  try { await keep(s => s.put(r)); } catch (e) { return toast('Không lưu được, bộ nhớ máy có thể đã đầy'); }
  if (old) S.recs[S.recs.findIndex(x => x.id === old.id)] = r; else S.recs.push(r);
  closeForm(); render(); if (S.recs.some(x => x.wait)) readQueue(); toast('Đã lưu ' + serial); if (next && !old) openCam();
}
const ask = (t, y, n) => new Promise(ok => { $('askN').textContent = n || 'Không'; $('askT').textContent = t; $('askY').textContent = y; $('ask').hidden = false; const end = v => { $('ask').hidden = true; askEnd = null; ok(v); }; askEnd = end; $('askY').onclick = () => end(true); $('askN').onclick = () => end(false); }); let askEnd = null;

/* ---------- Đơn vị ---------- */
let pickCb, pickOn; function pickUnit(cb, on) { pickCb = cb; pickOn = on === undefined ? S.unit : on; $('qPick').value = ''; drawPick(); $('pick').hidden = false; const B = $('pList').parentNode, x = $('pList').querySelector('.on'); B.scrollTop = 0; if (x) B.scrollTop = x.getBoundingClientRect().top - B.getBoundingClientRect().top - (B.clientHeight - x.offsetHeight) / 2; } // mở ra thấy ngay đơn vị đang chọn
const counts = L => (L || S.recs).reduce((m, r) => (m[r.unit] = (m[r.unit] || 0) + 1, m), {});
function unitRow(u, n, go, m, on) { const b = el('button', on ? 'item on' : 'item'), d = el('div'); if (on) { b.innerHTML = TICK; b.setAttribute('aria-current', 'true'); } d.append(el('b', '', cap(ten(u)))); if (m) d.append(el('small', '', TYPES.filter(t => m[t]).map(t => `${t} ${m[t]}`).join(', '))); b.append(d, el('span', 'n' + (n ? '' : ' z'), n ? n + ' máy' : 'Chưa có')); b.onclick = go; return b; }
function drawPick() { const q = plain($('qPick').value.trim()), c = counts(), box = $('pList'); box.textContent = ''; const L = S.units.filter(u => plain(u + ' ' + ten(u)).includes(q)); L.forEach(u => box.append(unitRow(u, c[u] || 0, () => { $('pick').hidden = true; pickCb(u); }, null, u === pickOn))); if (!L.length) box.append(el('p', 'empty', 'Không có đơn vị nào khớp.')); }
function setUnit(u) { S.unit = u; kv('unit', u); render(); tdTai(); }
async function importUnits(f) {
  if (!f) return;
  try {
    if (!window.ExcelJS) await script('lib/exceljs.min.js');
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await f.arrayBuffer()); let best = [];
    const txt = c => { try { return String(c.text == null ? '' : c.text).trim(); } catch (e) { return ''; } };
    wb.eachSheet(ws => { for (let i = 1; i <= Math.min(20, ws.rowCount); i++) ws.getRow(i).eachCell((c, col) => {
      if (!/^(ten )?(don vi|dang bo|to chuc dang|co quan)/.test(plain(txt(c))) || txt(c).length > 45) return;
      const L = []; for (let j = i + 1; j <= ws.rowCount; j++) { const cell = ws.getRow(j).getCell(col); if (cell.isMerged && cell.master !== cell) continue; const v = txt(cell).replace(/\s+/g, ' '); if (v && !/^\d+$/.test(v) && !/^(tong|cong)( cong)?\b/.test(plain(v)) && !L.includes(v)) L.push(v); }
      if (L.length > best.length) best = L;
    }); });
    if (!best.length) return toast('Không thấy cột có tiêu đề "Đơn vị" trong tệp');
    if (!await ask(`Tìm thấy ${best.length} đơn vị, từ "${best[0]}" đến "${best[best.length - 1]}". Dùng danh sách này thay danh sách hiện tại? Các máy đã chụp vẫn giữ nguyên.`, 'Dùng danh sách này')) return;
    S.units = best; S.custom = true; await kv('units', best); if (!best.includes(S.unit)) S.unit = ''; render(); toast(`Đã nạp ${best.length} đơn vị`);
  } catch (e) { console.warn(e); toast('Không đọc được tệp. Cần tệp .xlsx'); }
}

/* ---------- Màn hình ---------- */
// Ảnh nhỏ trong danh sách: cuộn tới mới nạp
const eye = new IntersectionObserver(L => L.forEach(e => { if (!e.isIntersecting) return; eye.unobserve(e.target); photoOf(e.target.dataset.p).then(u => { if (u) e.target.src = u; }).catch(() => { }); }), { rootMargin: '300px' });
function lazy(i, p) { const u = p[0] === '#' ? pics.get(p.slice(1)) : p; if (u) i.src = u; else { i.dataset.p = p; eye.observe(i); } }
function recRow(r, showUnit, w) { const b = el('button', 'item'); if (r.photo) { const i = el('img'); i.alt = ''; lazy(i, r.photo); b.append(i); } const d = el('div'); d.append(el('b', 'mono', r.serial || (r.wait ? 'Đang đọc…' : r.opts ? 'Chưa chọn số' : 'Chưa có seri')), el('small', '', [showUnit && cap(ten(r.unit)), r.type, r.model, r.user].filter(Boolean).join(', ')), el('small', r.check ? 'flag' : '', r.check ? (r.via === 'Mã sản phẩm' ? 'Mã sản phẩm, chưa phải số seri' : r.wait ? 'Chờ một chút, đang đọc số' : r.serial ? 'Cần xem lại, so với ảnh' : r.opts ? `Tem có ${r.opts.length} dòng số, bấm để chọn` : 'Mở ảnh để nhập số seri') : when(r.at))); if (r.times > 1) d.append(el('small', '', `Đã gộp ${r.times} lần chụp`)); if (w) d.append(el('small', w.bad ? 'bad' : 'flag', `${w.bad ? 'Trùng' : 'Gần giống'} ${w.other.serial}, ${ten(w.other.unit)}`)); b.append(d); b.onclick = () => r.opts && !r.serial ? openChon(r) : openForm({ rec: r }); const w2 = el('div', 'rw'), x = el('button', 'delx'); x.setAttribute('aria-label', 'Xóa ' + (r.serial || 'ảnh này')); x.innerHTML = '<svg class="i"><use href="#i-del"/></svg>'; x.onclick = () => drop(r); w2.append(b, x); return w2; }
// Hiện vừa đủ số máy vừa chụp để cả màn hình chính nằm trong một khung nhìn
function fitHome() { const b = $('recent'), over = () => document.documentElement.scrollHeight > innerHeight, m = $('vChup').classList; m.remove('gon'); if (over()) m.add('gon'); while (b.children.length > 1 && over()) b.lastChild.remove(); }
let shown = 100, fitT; addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(() => { if (S.view === 'vChup' && !stream && $('form').hidden) render(); }, 150); });
function render() {
  const c = counts(), done = S.units.filter(u => c[u]).length; eye.disconnect();
  $('sub').textContent = `${S.recs.length} máy, ${done}/${S.units.length} đơn vị`; gsState();
  $('unitName').textContent = S.unit ? cap(ten(S.unit)) : 'Chạm để chọn'; $('bUnit').classList.toggle('co', !!S.unit);
  const nj = S.recs.filter(junk).length, need = S.recs.filter(r => r.check && !r.wait).length - nj; $('bNeed').hidden = !need && !nj; $('needT').textContent = need ? `${need} máy cần xem lại số seri` : `${nj} ảnh không có số seri`; $('bNeed').dataset.k = need ? 'x' : 'n'; $('bAll').hidden = !S.recs.length;
  if (stream) { const l = S.recs[S.recs.length - 1], p = l && l.photo; $('camLast').classList.toggle('has', !!p); if (p) photoOf(p).then(u => { $('camLast').style.backgroundImage = u ? `url(${u})` : ''; }).catch(() => { }); else $('camLast').style.backgroundImage = ''; } { const [so, co] = soMay(S.unit); $('unitCount').textContent = S.unit ? so + ' máy' : ''; $('unitCount').classList.toggle('khong', !co); }
  $('types').textContent = ''; tiles($('types'), S.type, t => { S.type = t; drawRule(); render(); }, t => tdLoai(S.unit, t));
  const byNew = S.recs.slice().sort((a, b) => b.at - a.at);
  $('recent').textContent = ''; byNew.slice(0, 2).forEach(r => $('recent').append(recRow(r, true))); if (S.view === 'vChup') fitHome(); if (!byNew.length) $('recent').append(el('p', 'empty', 'Chưa có máy nào. Chọn đơn vị rồi bấm Tự động chụp liên tiếp.'));
  if (S.view === 'vMay') {
    const W = warnings(S.recs), nc = S.recs.filter(r => r.check && !junk(r)).length, nj = S.recs.filter(junk).length; if ((S.chk === 'x' && !nc) || (S.chk === 'n' && !nj) || (S.chk === 'd' && !W.size)) S.chk = '';
    $('mFilter').textContent = ''; if (nc || nj || W.size) [['', 'Tất cả'], nc && ['x', `Cần xem lại (${nc})`], nj && ['n', `Không có seri (${nj})`], W.size && ['d', `Trùng, gần giống (${W.size})`]].filter(Boolean).forEach(([k, t]) => { const b = el('button', (S.chk || '') === k ? 'on' : '', t); b.onclick = () => { S.chk = k; render(); }; $('mFilter').append(b); });
    const q = plain($('qMay').value.trim()), L = (S.chk === 'd' ? byNew.slice().sort((a, b) => Serial.fold(a.serial) < Serial.fold(b.serial) ? -1 : 1) : byNew).filter(r => (!S.chk || (S.chk === 'd' ? W.has(r.id) : S.chk === 'n' ? junk(r) : r.check && !junk(r))) && (!q || plain([r.serial, r.unit, ten(r.unit), r.type, r.model, r.user, r.note].join(' ')).includes(q))), box = $('list'); box.textContent = ''; $('bFuse').hidden = S.chk !== 'd' || !exact().length; $('bBlank').hidden = S.chk !== 'n' || !nj; $('bBlank').textContent = `Xóa ${nj} ảnh không có số seri`;
    L.slice(0, shown).forEach(r => box.append(recRow(r, true, W.get(r.id))));
    if (L.length > shown) { const m = el('button', 'btn wide', `Xem thêm ${L.length - shown} máy`); m.onclick = () => { shown += 100; render(); }; box.append(m); }
    if (!L.length) box.append(el('p', 'empty', q ? 'Không tìm thấy.' : 'Chưa có máy nào.'));
  }
  if (S.view === 'vDv') {
    $('dvSum').textContent = `Đã có máy: ${done}/${S.units.length} đơn vị`; $('bDef').hidden = !S.custom; $('dvBar').style.width = (S.units.length ? done / S.units.length * 100 : 0) + '%';
    $('dvFilter').textContent = ''; [['all', 'Tất cả'], ['no', 'Chưa có'], ['yes', 'Đã có']].forEach(([k, t]) => { const b = el('button', S.dv === k ? 'on' : '', t); b.onclick = () => { S.dv = k; render(); }; $('dvFilter').append(b); });
    const q = plain($('qDv').value.trim()), box = $('dvList'), kinds = {}; S.recs.forEach(r => { const m = kinds[r.unit] = kinds[r.unit] || {}; m[r.type] = (m[r.type] || 0) + 1; }); box.textContent = '';
    S.units.filter(u => plain(u + ' ' + ten(u)).includes(q) && (S.dv === 'all' || !!c[u] === (S.dv === 'yes'))).forEach(u => box.append(unitRow(u, c[u] || 0, () => { setUnit(u); go('vChup'); }, kinds[u], u === S.unit)));
    if (!box.children.length) box.append(el('p', 'empty', 'Không có đơn vị nào.'));
  }
}
function go(v) { S.view = v; ['vChup', 'vMay', 'vDv', 'vHd'].forEach(x => $(x).hidden = x !== v); document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); shown = 100; render(); scrollTo(0, 0); }

/* ---------- Excel ---------- */
async function thumb(src) { const i = new Image(); i.src = src; await i.decode(); const w = Math.min(360, i.naturalWidth), c = canvas(i, 0, 0, i.naturalWidth, i.naturalHeight, w); return { b: c.toDataURL('image/jpeg', .7), w: c.width, h: c.height }; }
async function workbook(pics, D) {
  if (!window.ExcelJS) await script('lib/exceljs.min.js');
  const people = [...new Set(D.map(r => r.who || S.who).filter(Boolean))], wb = new ExcelJS.Workbook(), c = counts(D), extra = Object.keys(c).filter(u => !S.units.includes(u)), units = S.units.concat(extra), at = new Map(units.map((u, i) => [u, i]));
  const line = { style: 'thin', color: { argb: 'FFB8C0C7' } }, border = { top: line, left: line, bottom: line, right: line }, font = { name: 'Times New Roman', size: 12 };
  const sheet = (name, title, cols, fix) => {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 3, xSplit: fix || 0 }], pageSetup: { paperSize: 9, orientation: cols.length > 5 ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '3:3' } });
    ws.columns = cols.map(x => ({ width: x[1] })); if (!fix) ws.mergeCells(1, 1, 1, cols.length); ws.getCell(1, 1).value = title; ws.getCell(1, 1).font = { name: font.name, size: 14, bold: true }; ws.getCell(1, 1).alignment = { horizontal: fix ? 'left' : 'center', vertical: 'middle' }; ws.getRow(1).height = 26;
    if (!fix) ws.mergeCells(2, 1, 2, cols.length); ws.getCell(2, 1).value = (people.length > 3 ? `Người chụp: ${people.length} người. ` : people.length ? `Người chụp: ${people.join(', ')}. ` : '') + 'Xuất lúc ' + when(Date.now()); ws.getCell(2, 1).font = { name: font.name, size: 11, italic: true }; ws.getCell(2, 1).alignment = { horizontal: fix ? 'left' : 'center' };
    const h = ws.getRow(3); h.height = 32; cols.forEach((x, i) => { const k = h.getCell(i + 1); k.value = x[0]; k.font = { name: font.name, size: 12, bold: true, color: { argb: 'FFFFFFFF' } }; k.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E7B45' } }; k.border = border; k.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; }); return ws;
  };
  const cols = [['TT', 6], ['Đơn vị', 38], ['Loại thiết bị', 18], ['Hãng, model', 22], ['Số seri', 24], ['Người sử dụng, phòng', 24], ['Ghi chú', 22], ['Cách đọc', 16], ['Thời gian chụp', 18], ['Người chụp', 20], ['Cảnh báo trùng', 26]]; if (pics) cols.push(['Ảnh tem', 27]);
  const ws = sheet('Danh sách máy', 'DANH SÁCH SỐ SERI THIẾT BỊ', cols), L = D.slice().sort((a, b) => at.get(a.unit) - at.get(b.unit) || a.at - b.at), W = warnings(L), no = new Map(L.map((r, i) => [r.id, i + 1]));
  for (let i = 0; i < L.length; i++) {
    const r = L[i], row = ws.getRow(i + 4), d = new Date(r.at), wn = W.get(r.id); row.values = [i + 1, cap(ten(r.unit)), r.type, r.model || null, r.serial || null, r.user || null, r.note || null, r.via + (r.check && r.serial ? ', cần xem lại' : ''), new Date(r.at - d.getTimezoneOffset() * 60000), r.who || S.who || null, wn ? `${wn.bad ? 'Trùng' : 'Gần giống'} dòng TT ${no.get(wn.other.id)}` : null];
    for (let k = 1; k <= cols.length; k++) { const x = row.getCell(k); x.font = k === 5 ? { name: font.name, size: 12, bold: true } : font; x.border = border; x.alignment = { vertical: 'middle', wrapText: true, horizontal: [1, 8, 9].includes(k) ? 'center' : 'left' }; }
    if (wn) [5, 11].forEach(k => { const x = row.getCell(k); x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: wn.bad ? 'FFF8C7CC' : 'FFFFE7B3' } }; x.font = { name: font.name, size: 12, bold: true, color: { argb: wn.bad ? 'FFB00020' : 'FF7A4B00' } }; });
    row.getCell(5).numFmt = '@'; row.getCell(9).numFmt = 'dd/mm/yyyy hh:mm'; row.height = 34;
    if (pics && r.photo) try { const t = await thumb(await photoOf(r.photo)), k = Math.min(180 / t.w, 84 / t.h); row.height = 68; ws.addImage(wb.addImage({ base64: t.b, extension: 'jpeg' }), { tl: { col: 11.03, row: i + 3.04 }, ext: { width: t.w * k, height: t.h * k }, editAs: 'oneCell' }); } catch (e) { console.warn(e); }
    if (i % 20 === 19) { $('expInfo').textContent = `Đang xử lý ${i + 1}/${L.length} máy…`; await new Promise(z => setTimeout(z)); }
  }
  const last = Math.max(4, L.length + 3); ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: last, column: 11 } };
  // Bảng tổng hợp: mỗi đơn vị một dòng, mỗi loại thiết bị một cột, đều là công thức nên sửa Danh sách máy thì số tự đổi
  const nt = TYPES.length, cT = nt + 3, col = k => String.fromCharCode(64 + k), T0 = col(3), T1 = col(nt + 2), CT = col(cT), by = {}; L.forEach(r => { const k = r.unit + '|' + r.type; by[k] = (by[k] || 0) + 1; });
  const w2 = sheet('Tổng hợp đơn vị', `TỔNG HỢP THIẾT BỊ THEO ${units.length} ĐƠN VỊ`, [['TT', 5], ['Đơn vị', 38], ...TYPES.map(t => [t, 10]), ['Tổng', 9], ['Tình trạng', 13]], 2), src = "'Danh sách máy'!";
  units.forEach((u, i) => {
    const n = i + 4, v = c[u] || 0, row = w2.getRow(n), name = cap(ten(u));
    row.values = [i + 1, name, ...TYPES.map((t, k) => ({ formula: `COUNTIFS(${src}$B$4:$B$${last},$B${n},${src}$C$4:$C$${last},${col(k + 3)}$3)`, result: by[u + '|' + t] || 0 })), { formula: `SUM(${T0}${n}:${T1}${n})`, result: v }, { formula: `IF(${CT}${n}>0,"Đã có","Chưa có")`, result: v ? 'Đã có' : 'Chưa có' }];
    for (let k = 1; k <= cT + 1; k++) { const x = row.getCell(k); x.font = k === cT ? { name: font.name, size: 12, bold: true } : font; x.border = border; x.alignment = { vertical: 'middle', wrapText: true, horizontal: k === 2 ? 'left' : 'center' }; if (k > 2 && k <= cT) x.numFmt = '0;-0;"-"'; if (v) x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6F4EA' } }; }
    row.height = name.length > 37 ? 34 : 19;
  });
  const e = units.length + 3, tr = w2.getRow(e + 1), sum = k => ({ formula: `SUM(${col(k)}4:${col(k)}${e})`, result: k === cT ? L.length : L.filter(r => r.type === TYPES[k - 3]).length }); tr.values = [null, 'Tổng cộng', ...TYPES.map((t, k) => sum(k + 3)), sum(cT), { formula: `COUNTIF(${CT}4:${CT}${e},">0")&"/${units.length}"`, result: `${units.filter(u => c[u]).length}/${units.length}` }]; tr.height = 24;
  for (let k = 1; k <= cT + 1; k++) { const x = tr.getCell(k); x.font = { name: font.name, size: 12, bold: true, color: { argb: 'FFFFFFFF' } }; x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E7B45' } }; x.border = border; x.alignment = { vertical: 'middle', horizontal: k === 2 ? 'left' : 'center' }; }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
/* Gộp tệp Excel do Chụp Seri Lào Cai xuất từ máy khác: seri đã có thì bỏ qua, còn lại thêm vào danh sách */
const toB64 = u8 => { let s = ''; for (let j = 0; j < u8.length; j += 8192) s += String.fromCharCode.apply(null, u8.subarray(j, j + 8192)); return btoa(s); };
async function readExport(f) {
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await f.arrayBuffer());
  const txt = c => { try { return String(c.text == null ? '' : c.text).trim(); } catch (e) { return ''; } }, ws = wb.getWorksheet('Danh sách máy') || wb.worksheets[0]; if (!ws) return null;
  let H = null, hr = 0; for (let i = 1; i <= Math.min(10, ws.rowCount) && !H; i++) { const m = {}; ws.getRow(i).eachCell((c, k) => { m[plain(txt(c))] = k; }); if (m['so seri'] && m['don vi']) { H = m; hr = i; } } if (!H) return null;
  const pic = new Map(); ws.getImages().forEach(i => { try { const m = wb.getImage(+i.imageId); pic.set(Math.floor(i.range.tl.nativeRow) + 1, m); } catch (e) { } });
  const w0 = (/Người chụp: ([^.]+)\./.exec(txt(ws.getCell(2, 1))) || [])[1] || '', unit = new Map(S.units.flatMap(u => [[plain(short(u)), u], [plain(ten(u)), u]])), out = [];
  for (let i = hr + 1; i <= ws.rowCount; i++) {
    const row = ws.getRow(i), g = k => H[k] ? txt(row.getCell(H[k])) : '', u = g('don vi'), serial = Serial.clean(g('so seri')); if (!u) continue;
    const v = H['thoi gian chup'] && row.getCell(H['thoi gian chup']).value, d = v instanceof Date ? v : null, how = g('cach doc'), m = pic.get(i), t = g('loai thiet bi');
    out.push({ id: Date.now() + '-g' + Math.random().toString(36).slice(2, 9), at: d ? Math.round(d.getTime() + d.getTimezoneOffset() * 60000) : Date.now(), unit: unit.get(plain(short(u))) || u, type: TYPES.includes(t) ? t : 'Khác', serial, model: g('hang, model'), user: g('nguoi su dung, phong'), note: [t === 'Màn hình' && t, g('ghi chu')].filter(Boolean).join('. '), who: g('nguoi chup') || w0, via: how.split(',')[0] || 'Nhập tay', check: !serial || /cần xem lại/.test(how), photo: m && m.buffer ? `data:image/${m.extension};base64,` + toB64(new Uint8Array(m.buffer)) : '' });
  }
  return out;
}
async function mergeFiles(files) {
  if (!files.length) return; toast('Đang đọc tệp…'); const add = [], bad = [], moved = [], upd = new Map(); let same = 0;
  try { if (!window.ExcelJS) await script('lib/exceljs.min.js'); } catch (e) { return toast('Không mở được phần đọc Excel'); }
  const have = new Map(S.recs.filter(r => r.serial).map(r => [r.serial, r])), blank = S.recs.filter(r => !r.serial);
  for (const f of files) {
    let L = null; try { L = await readExport(f); } catch (e) { console.warn(e); } if (!L) { bad.push(f.name); continue; }
    L.forEach(r => {
      const o = r.serial ? have.get(r.serial) : blank.find(x => x.unit === r.unit && Math.abs(x.at - r.at) < 1500);
      if (o) { same++; if (r.serial && o.unit !== r.unit) moved.push(`${r.serial}: ${ten(o.unit)} / ${ten(r.unit)}`); if (r.serial) { const m = fuse(o, r); if (m) { have.set(r.serial, m); const i = add.indexOf(o); if (i >= 0) add[i] = m; else upd.set(m.id, m); } } return; }
      add.push(r); r.serial ? have.set(r.serial, r) : blank.push(r);
    });
  }
  const s = [`Có ${add.length} máy mới, ${same} máy trùng seri sẽ gộp vào dòng có sẵn.`]; if (moved.length) s.push(`\nTrùng seri nhưng khác đơn vị, cần kiểm tra:\n${moved.slice(0, 8).join('\n')}${moved.length > 8 ? `\nvà ${moved.length - 8} máy nữa` : ''}`); if (bad.length) s.push(`\nKhông đọc được: ${bad.join(', ')}. Cần tệp do Chụp Seri Lào Cai xuất ra.`);
  $('toast').classList.remove('on'); if (!add.length && !upd.size) { await ask(s.join('\n'), 'Đã hiểu', 'Đóng'); return; }
  if (!await ask(s.join('\n'), add.length ? `Gộp ${add.length} máy vào danh sách` : `Bổ sung thông tin cho ${upd.size} máy`)) return;
  try { await keep(st => { add.forEach(r => st.put(r)); upd.forEach(r => st.put(r)); }); } catch (e) { return toast('Không lưu được, bộ nhớ máy có thể đã đầy'); }
  S.recs = S.recs.map(r => upd.get(r.id) || r); S.recs.push(...add); const n = [...warnings(S.recs).values()].filter(x => !x.bad).length; S.chk = ''; render(); toast(`Đã thêm ${add.length} máy${upd.size ? `, bổ sung ${upd.size} máy` : ''}${n ? `. Có ${n} máy seri gần giống nhau, xem mục Trùng` : ''}`);
}
// Bản web: mở bảng chia sẻ của máy. Trình duyệt Android không cho trang web chia sẻ thẳng tệp Excel, khi đó tải tệp về và chỉ cách gửi
async function webShare(share, u8, name) {
  if (!share || !navigator.canShare) return false;
  const f = new File([u8], name, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }); if (!navigator.canShare({ files: [f] })) return false;
  const go = async () => { try { await navigator.share({ files: [f] }); return true; } catch (e) { return e.name === 'AbortError'; } };
  if (!navigator.userActivation || navigator.userActivation.isActive) return go();
  return !await ask('Tệp đã tạo xong.', 'Gửi tệp', 'Đóng') || go(); // tạo tệp lâu quá thì trình duyệt đòi chạm lại một lần
}
const APK = 'https://github.com/laocai-cds/chup-seri/raw/main/phien-ban/ChupSeri.apk';
async function howToSend(name) {
  const droid = /Android/i.test(navigator.userAgent);
  const t = `Đã tải tệp về máy:\n${name}\n\nCách gửi qua Zalo:\n1. Mở Zalo, vào người hoặc nhóm cần gửi.\n2. Bấm nút … cạnh ô nhắn tin, chọn Tài liệu.\n3. Chọn tệp trên trong mục Tải về (Download).` + (droid ? '\n\nTrình duyệt không cho trang web gửi thẳng tệp Excel sang Zalo. Bản ứng dụng Android thì gửi được ngay.' : '');
  if (await ask(t, droid ? 'Tải ứng dụng Android' : 'Đã hiểu', 'Đóng') && droid) location.href = APK;
}
const fileName = () => { // tên không dấu để gửi Zalo, email không bị lỗi chữ
  const d = new Date(), w = plain(S.who).split(/[^a-z0-9]+/).filter(Boolean).map(cap).join('').slice(0, 40);
  return `Seri-${w || 'thiet-bi'}-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.xlsx`;
};
/* Tệp đã xuất được giữ lại 10 bản gần nhất trong ứng dụng để mở, gửi lại */
const FILES = async () => await kv('files') || [];
async function keepFile(name, u8, n) {
  const L = await FILES(), f = { id: 'tep-' + Date.now(), name, at: Date.now(), n, size: u8.length }; await kv(f.id, u8); L.unshift(f);
  for (const o of L.splice(10)) await tx('kv', 'readwrite', s => s.delete(o.id)); await kv('files', L);
}
function native(u8, name) { // chuyển tệp sang phần Android theo từng khúc, chia hết cho 3 để ghép base64 không lệch
  let e = A.begin(name); if (e) throw new Error(e); for (let i = 0, K = 393216; i < u8.length; i += K) if (e = A.append(toB64(u8.subarray(i, i + K)))) throw new Error(e);
}
function download(u8, name) { const a = el('a'); a.href = URL.createObjectURL(new Blob([u8], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
async function sendFile(u8, name) { if (A) { native(u8, name); const r = A.finish(true); if (r.startsWith('LOI:')) throw new Error(r.slice(4)); } else if (!await webShare(true, u8, name)) { download(u8, name); return 'tải'; } }
async function exportXlsx(share) {
  const bs = ['expSend', 'expSave', 'expGs', 'expFiles', 'expX'].map($); bs.forEach(b => b.disabled = true); $('expInfo').textContent = 'Đang tạo tệp…'; let saved = '';
  try {
    const name = fileName(), D = exportRows(), u8 = await workbook($('expPic').checked, D); let r = '';
    let how = ''; if (share) how = await sendFile(u8, name);
    else { if (A) { native(u8, name); r = A.finish(false); if (r.startsWith('LOI:')) throw new Error(r.slice(4)); } else download(u8, name); if (r !== 'CHO') saved = A ? 'Đã lưu vào ' + r : 'Đã tải tệp ' + name; }
    if (share || saved) try { await keepFile(name, u8, D.length); } catch (e) { console.warn(e); }
    $('exp').hidden = true; bs.forEach(b => b.disabled = false);
    if (saved && await ask(saved, 'Mở tệp', 'Đóng')) await viewFile(u8, name); if (how === 'tải') await howToSend(name);
  } catch (e) { console.warn(e); toast('Không xuất được: ' + e.message); info(); }
  bs.forEach(b => b.disabled = false);
}
/* ---------- Lưu lên Google Trang tính: chỉ khi người dùng đã nhập mã gửi. Dòng của máy đi trước, ảnh số seri đi sau ---------- */
const GS_URL = 'https://script.google.com/macros/s/AKfycbytcd0V1Fhdm_G696qO1deToAM2uhcPlbkNmqBRQHoIRzQ0EeBcvYuygCE2z8iEXb9w/exec', GS_XEM = 'https://docs.google.com/spreadsheets/d/1tByKz9Fe6J1nh9-wtCK6pJnSDVJDPHetO0cNglB1SvA/edit', GS_LOI = { 'sai-ma': 'Mã gửi không đúng. Nhập lại mã.', 'chua-dat-ma': 'Bảng chưa đặt mã gửi. Người quản lý vào Google Trang tính, chọn Chụp Seri, Đặt mã gửi.', 'tam-khoa': 'Nhập sai mã quá nhiều lần. Thử lại sau 10 phút.', 'ban': 'Có người khác đang gửi. Thử lại sau ít phút.' };
const gsRow = r => ({ id: r.id, donVi: cap(short(r.unit)), loai: r.type, model: r.model || '', seri: r.serial, nguoiDung: r.user || '', ghiChu: r.note || '', cachDoc: r.via + (r.check ? ', cần xem lại' : ''), luc: r.at, nguoiChup: r.who || S.who || '' });
// anh: mã các máy đã gửi ảnh; pic: máy đã lên bảng mà ảnh chưa gửi; doi: ảnh vừa đổi trong lúc đang gửi; nhan: bảng có nhận ảnh không (chưa hỏi thì để trống); loai: các loại máy bảng nhận; cho: số máy thuộc loại bảng chưa nhận
const GS_CU = ['Máy tính để bàn', 'Laptop', 'Máy in', 'Máy scan', 'Khác']; // bảng dùng mã cũ chỉ nhận các loại này
const GS = { all: [], todo: [], sent: {}, del: [], anh: {}, pic: [], doi: new Set(), hu: {}, loiAnh: '', nhan: null, loai: null, cho: 0, ma: '', auto: true, busy: false, ready: false, wait: 0, t: 0, st: '', at: 0, thieu: 0 };
const gsList = () => { const du = S.recs.filter(r => r.serial && !r.wait && r.unit), nhan = GS.loai || GS_CU; GS.all = du.filter(r => nhan.includes(r.type)).sort((a, b) => a.at - b.at).map(gsRow); GS.cho = du.length - GS.all.length; GS.todo = GS.all.filter(m => GS.sent[m.id] !== JSON.stringify(m)); const co = new Set(GS.all.filter(m => GS.sent[m.id]).map(m => m.id)); GS.pic = S.recs.filter(r => r.photo && co.has(r.id) && !GS.anh[r.id]).map(r => r.id); };
const gsCon = () => GS.nhan ? GS.pic.length : 0; // số ảnh còn phải gửi
const gsBiet = q => { GS.nhan = !!q.nhanAnh; GS.loai = Array.isArray(q.loai) ? q.loai : null; };
async function gsBoot() { if (!GS_URL) return; GS.sent = await kv('gsSent') || {}; GS.del = await kv('gsDel') || []; GS.anh = await kv('gsAnh') || {}; GS.ma = await kv('gsMa') || ''; GS.auto = await kv('gsAuto') !== false; if (GS.ma) tdNap(await kv('gsTd')); GS.ready = true; render(); if (S.who && S.recs.some(r => !r.who)) setWho(S.who); gsKick(3000); setTimeout(gsProbe, 1500); setTimeout(tdTai, 2500); }
// Tiến độ so với phân bổ, tải từ bảng Google sau khi đã nhập mã gửi. Số đã chụp là của mọi người, cộng thêm máy trên điện thoại này chưa kịp lên bảng (co: mã các máy đã lên lúc tải)
const TD = { at: 0, loai: [], dv: new Map(), co: new Set() }, tdKhoa = t => plain(short(String(t || '')).replace(/^Đảng ủy\s+/i, ''));
const tdNap = o => { TD.loai = o ? o.loai : []; TD.dv = new Map((o ? o.dv : []).map(x => [tdKhoa(x[0]), x])); TD.co = new Set(o ? o.co : []); };
async function tdTai(gap) {
  if (!GS.ma || navigator.onLine === false || Date.now() - TD.at < (gap ? 3000 : 45000)) return; TD.at = Date.now(); const co = Object.keys(GS.sent);
  try { const q = await gsPost({ ma: GS.ma, tienDo: 1 }); if (q.loi === 'sai-ma') { tdNap(); kv('gsTd', null).catch(() => { }); } if (!q.ok || !q.tienDo) return; const o = { loai: q.tienDo.loai, dv: q.tienDo.dv, co }; tdNap(o); kv('gsTd', o).catch(() => { }); } catch (e) { return console.warn(e); } // bảng dùng mã cũ thì không có tiến độ, mọi thứ khác vẫn như thường
  if (stream) { const mo = !$('camTypes').hidden; camUnit(); camType(); $('camTypes').hidden = !mo; } render();
}
const tdMoi = u => S.recs.filter(r => r.serial && !r.wait && r.unit === u && !TD.co.has(r.id));
function tdLoai(u, t) { const x = u && TD.dv.get(tdKhoa(u)), i = TD.loai.indexOf(t); return x && i >= 0 ? { pb: x[1][i], da: x[2][i] + tdMoi(u).filter(r => r.type === t).length } : null; }
function tdCa(u) { const L = TD.loai.map(t => tdLoai(u, t)).filter(Boolean); return L.some(x => x.pb) ? { pb: L.reduce((a, x) => a + x.pb, 0), da: L.reduce((a, x) => a + x.da, 0), du: L.every(x => x.da >= x.pb) } : null; }
function soMay(u) { const x = tdCa(u), n = counts()[u] || 0; return x ? [`${x.da}/${x.pb}`, x.da > 0] : [String(n), n > 0]; }
const tdChu = r => { const x = tdCa(r.unit) && tdLoai(r.unit, r.type); return x ? `. ${r.type === TYPES[0] ? 'Máy bàn' : r.type} ${x.da}/${x.pb}${x.da > x.pb ? ', vượt phân bổ' : ''}` : ''; };
// Chụp đủ một loại, đủ cả đơn vị hoặc vượt số phân bổ thì báo ngay trong camera
function nhac(r) {
  const a = tdCa(r.unit), x = a && tdLoai(r.unit, r.type), t = r.type === TYPES[0] ? 'Máy bàn' : r.type; if (!stream || !x) return;
  if (x.da > x.pb) { beep(false); return toast(`${t} ${x.da}/${x.pb}, vượt phân bổ. Xem lại đơn vị và loại thiết bị`); }
  if (a.du) { toast(`Đã đủ ${a.da}/${a.pb} máy của đơn vị này`); const h = $('hits'), b = el('button', 'them', 'Đã đủ, chọn đơn vị khác'); h.textContent = ''; h.dataset.k = 'them'; b.onclick = () => { h.textContent = ''; h.dataset.k = ''; $('camUnit').click(); }; return h.append(b); }
  if (x.da === x.pb) toast(`Đã đủ ${x.pb} ${t}. Còn thiếu ` + TD.loai.map(k => [k, tdLoai(r.unit, k)]).filter(([, y]) => y.da < y.pb).map(([k, y]) => `${y.pb - y.da} ${k === TYPES[0] ? 'Máy bàn' : k}`).join(', '));
}
// Dòng trạng thái cạnh chữ Vừa chụp
function gsState(t) {
  if (t !== undefined) GS.st = t; if (!GS.ready) return; gsList(); const n = GS.todo.length, b = $('gsS'); $('gsBar').hidden = !!(GS.ma && S.who) || !S.recs.length; $('gsBarT').textContent = GS.ma ? 'Chưa có tên người chụp' : 'Chưa lưu lên Google'; $('gsBarN').textContent = GS.ma ? 'Bấm để nhập tên, tự ghi vào từng máy' : 'Bấm để nhập tên và mã gửi, chỉ một lần'; b.hidden = !GS.ma && !$('gsBar').hidden; b.className = 'link gss' + (GS.st && !GS.busy ? ' bad' : '');
  document.querySelectorAll('.gsopen').forEach(x => { x.href = GS_XEM; x.hidden = !GS.ma; }); // xem được hay không là do quyền chia sẻ của bảng
  b.textContent = !GS.ma ? 'Bật tự lưu Google' : GS.busy ? 'Đang lưu lên Google…' : GS.st ? GS.st + (n ? `, còn ${n} máy` : '') : n ? (GS.auto ? `Chờ lưu ${n} máy` : `${n} máy chưa gửi`) : GS.thieu ? `Bảng thiếu ${GS.thieu} máy, gửi lại` : GS.all.length ? `Đã lưu ${GS.all.length} máy` + (GS.cho ? `, ${GS.cho} máy chưa gửi` : gsCon() ? `, còn ${gsCon()} ảnh` : ' lên Google') : GS.cho ? `${GS.cho} máy chưa gửi` : 'Tự lưu Google: bật';
}
// Mỗi lần ghi hoặc xóa máy đều qua đây. Chỉ đặt một hẹn giờ để nhiều ảnh chụp sát nhau đi chung một lượt
function gsKick(ms) { if (!GS.ready || !GS.ma) return; gsState(); if (!GS.auto || GS.t) return; GS.t = setTimeout(async () => { GS.t = 0; if (GS.busy) return gsKick(); gsList(); if (GS.todo.length || GS.del.length || gsCon()) await gsAuto(); }, ms || 5000); }
function gsKept(P, D, A) {
  if (!GS.ready || !GS.ma) return; let k = 0; A.forEach(x => GS.doi.add(x)); if ([...A, ...D].filter(x => GS.anh[x] && delete GS.anh[x]).length) kv('gsAnh', GS.anh).catch(() => { }); const put = new Set(P.map(r => r.id)); // ảnh đã đổi thì gửi lại
  if (GS.del.some(x => put.has(x))) { GS.del = GS.del.filter(x => !put.has(x)); put.forEach(x => delete GS.sent[x]); k = 1; } // hoàn tác: gửi lại dòng vừa xóa
  D.forEach(x => { if (!GS.del.includes(x)) { GS.del.push(x); k = 1; } }); if (k) kv('gsDel', GS.del).catch(() => { }); gsKick();
}
async function gsPost(body) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 60000);
  try { const q = await fetch(GS_URL, { method: 'POST', body: JSON.stringify(body), signal: ac.signal, credentials: 'omit', redirect: 'follow' }); if (!q.ok) throw 0; return await q.json(); }
  catch (e) { const x = new Error(navigator.onLine === false ? 'Điện thoại đang không có mạng.' : 'Chưa nhận được trả lời từ Google. Bấm Gửi lại, máy đã lên bảng không bị nhân đôi.'); x.net = true; throw x; } finally { clearTimeout(t); }
}
// Gửi từng lượt tối đa 200 máy, xong lượt nào nhớ lượt đó
async function gsPush(ma, L, tell) {
  const R = { k: 0, them: 0, sua: 0, bo: 0 }; let del = GS.del.slice(0, 200);
  do {
    const part = L.slice(R.k, R.k + 200); if (tell) tell(Math.min(L.length, R.k + 200)); const q = await gsPost({ ma, may: part, xoa: del });
    if (!q.ok) { const e = new Error(GS_LOI[q.loi] || 'Bảng báo lỗi' + (q.chiTiet ? ': ' + q.chiTiet : '.')); e.loi = q.loi; e.R = R; throw e; }
    R.them += q.them; R.sua += q.sua; R.bo += q.bo; part.forEach(m => GS.sent[m.id] = JSON.stringify(m)); gsBiet(q); if ((q.moi || []).filter(x => GS.anh[x] && delete GS.anh[x]).length) await kv('gsAnh', GS.anh); // dòng mới trên bảng chưa có ảnh
    if (del.length && q.xoa !== undefined) { const x = new Set(del); GS.del = GS.del.filter(y => !x.has(y)); del.forEach(y => delete GS.sent[y]); await kv('gsDel', GS.del); } del = GS.del.slice(0, q.xoa === undefined ? 0 : 200);
    await kv('gsSent', GS.sent); R.k += part.length; R.q = q;
  } while (R.k < L.length || del.length);
  if (R.q) await gsCheck(R.q); return R;
}
// Ảnh thu nhỏ cho vừa ô của bảng: rộng tối đa 640 điểm, khoảng 10 đến 40 KB
async function anhNho(v) { const i = new Image(); i.src = v; await i.decode(); const w = i.naturalWidth, h = i.naturalHeight, c = canvas(i, 0, 0, w, h, Math.max(1, Math.round(w * Math.min(1, 640 / w, 480 / h)))); return { du: c.toDataURL('image/jpeg', .75).split(',')[1], r: c.width, c: c.height }; }
// Gửi mỗi lượt 6 ảnh. Dòng đã bị xóa trên bảng, ảnh hỏng, hoặc Google từ chối đến lần thứ ba thì bỏ qua, không gửi lại mãi. Bảng dùng mã cũ chưa nhận ảnh thì thôi, số liệu vẫn lưu như thường
async function gsAnh(ma, tell) {
  let n = 0; for (gsList(); gsCon(); gsList()) {
    const part = GS.pic.slice(0, 6), anh = []; if (tell) tell(n, n + GS.pic.length); GS.doi.clear();
    for (const id of part) try { const r = S.recs.find(x => x.id === id), v = await photoOf(r.photo); if (v) anh.push(Object.assign({ id }, await anhNho(v))); } catch (e) { console.warn(e); }
    if (anh.length) { const q = await gsPost({ ma, may: [], anh }); if (!q.ok && q.loi !== 'loi') { const e = new Error(GS_LOI[q.loi] || 'Bảng chưa nhận được ảnh.'); e.loi = q.loi; e.anh = 1; throw e; } if (q.ok && !q.nhanAnh) { GS.nhan = false; break; }
      GS.loiAnh = q.anh ? '' : q.chiTiet || (q.ok ? '' : 'lỗi không rõ'); if (GS.loiAnh && part.some(x => (GS.hu[x] = (GS.hu[x] || 0) + 1) < 3)) { const e = new Error('Bảng chưa đặt được ảnh: ' + GS.loiAnh); e.anh = 1; throw e; } }
    part.forEach(x => { if (!GS.doi.has(x)) GS.anh[x] = 1; }); await kv('gsAnh', GS.anh); n += part.length;
  } return n;
}
// Hỏi bảng đang có bao nhiêu dòng. Bảng trống mà điện thoại có máy đã gửi thì gửi lại hết; bảng chỉ thiếu một phần thì báo, không tự ghi đè chỗ đã sửa tay
async function gsCheck(q) { GS.at = Date.now(); GS.thieu = 0; if (typeof q.tong !== 'number') return; gsList(); const had = GS.all.length - GS.todo.length; if (q.tong === 0 && had) { GS.sent = {}; GS.anh = {}; await kv('gsSent', GS.sent); await kv('gsAnh', GS.anh); GS.st = ''; } else GS.thieu = Math.max(0, had - q.tong); }
async function gsProbe() {
  if (!GS.ready || !GS.ma || !GS.auto || GS.busy || navigator.onLine === false || Date.now() - GS.at < 20000) return; GS.busy = true; GS.at = Date.now();
  try { const q = await gsPost({ ma: GS.ma, may: [] }); if (q.ok) { gsBiet(q); await gsCheck(q); } else if (q.loi === 'sai-ma') GS.st = 'Mã gửi không đúng'; } catch (e) { console.warn(e); }
  GS.busy = false; gsState(); if ((GS.todo.length || gsCon()) && !GS.st) { clearTimeout(GS.t); GS.t = 0; gsKick(300); }
}
async function gsAuto() {
  GS.busy = true; gsState(''); let st = '', again = 0;
  try { if (GS.todo.length || GS.del.length) { await gsPush(GS.ma, GS.todo); tdTai(true); } gsState(); await gsAnh(GS.ma); GS.wait = 0; } catch (e) { console.warn(e); const stop = ['sai-ma', 'chua-dat-ma'].includes(e.loi); st = e.loi === 'sai-ma' ? 'Mã gửi không đúng' : e.loi === 'chua-dat-ma' ? 'Bảng chưa đặt mã gửi' : e.net ? 'Chờ mạng' : e.anh ? '' : 'Chưa lưu được lên Google'; // ảnh chưa gửi được thì số liệu vẫn đã lưu, lát nữa thử lại
    if (!stop) again = GS.wait = Math.min(300000, (GS.wait || 15000) * 2); }
  GS.busy = false; gsState(st); if (again) gsKick(again); else if (!st && (GS.todo.length || gsCon())) gsKick();
}
const gsWake = () => { if (GS.st === 'Chờ mạng' && !GS.busy) { clearTimeout(GS.t); GS.t = 0; GS.wait = 0; gsKick(1500); } };
function gsPlan() {
  gsList(); const no = S.recs.length - GS.all.length - GS.cho, n = GS.todo.length; $('gsGo').textContent = !GS.all.length ? 'Lưu mã' : n ? `Gửi ${n} máy` : 'Gửi lại toàn bộ';
  $('gsInfo').textContent = (!GS.all.length ? (GS.cho ? '' : 'Chưa có máy nào có số seri. Lưu mã trước, chụp xong sẽ tự gửi.') : n === GS.all.length ? `${n} máy chưa gửi.` : n ? `${n} máy mới hoặc vừa sửa. ${GS.all.length - n} máy đã gửi trước đó.` : `Cả ${GS.all.length} máy đã gửi.` + (GS.thieu ? ` Bảng đang thiếu ${GS.thieu} máy, bấm Gửi lại toàn bộ để bù.` : '')) + (no ? ` Bỏ qua ${no} ảnh chưa có số seri.` : '') + (GS.cho && GS.nhan !== null ? ` ${GS.cho} máy loại Switch chưa gửi được: người quản lý cần cập nhật mã của bảng.` : '') + (!GS.pic.length || GS.nhan === null ? '' : GS.nhan ? ` Còn ${GS.pic.length} ảnh đang chờ gửi.` + (GS.loiAnh ? ` Google báo: ${GS.loiAnh}` : '') : ' Bảng chưa nhận ảnh: người quản lý cần cập nhật mã của bảng.');
}
// Tên người chụp ghi vào từng máy lúc chụp. Đổi tên: máy chưa có tên nhận tên mới; máy đã mang tên cũ thì hỏi
const nameOf = v => v.trim().replace(/\s+/g, ' ').slice(0, 80);
async function setWho(v) {
  v = nameOf(v); if (!v || !S.recs) return; const old = S.whoOld || ''; S.who = v; await kv('who', v); const mine = old && plain(old) !== plain(v) ? S.recs.filter(r => r.who === old) : S.recs.filter(r => r.who && r.who !== v && plain(r.who) === plain(v)); S.whoOld = v;
  const L = S.recs.filter(r => !r.who); if (mine.length && (plain(old) === plain(v) || await ask(`${mine.length} máy đang ghi người chụp là ${old}. Đổi cả các máy đó sang ${v}?`, 'Đổi cả', 'Giữ tên cũ'))) L.push(...mine);
  if (!L.length) return gsKick(1500); const up = new Map(L.map(r => [r.id, Object.assign({}, r, { who: v })]));
  try { await keep(s => up.forEach(r => s.put(r))); S.recs = S.recs.map(r => up.get(r.id) || r); render(); gsKick(1500); } catch (e) { console.warn(e); toast('Không lưu được tên vào các máy đã chụp'); }
}
function openGs() { $('gsWho').value = S.who; gsProbe().then(() => { if (!$('gs').hidden && !GS.busy) gsPlan(); }); $('exp').hidden = true; $('gsMa').value = GS.ma; $('gsAuto').checked = GS.auto; gsPlan(); $('gs').hidden = false; }
async function sendGs() {
  const ma = $('gsMa').value.trim(); if (GS.busy) { $('gsInfo').textContent = 'Đang tự lưu, đợi vài giây.'; return; } if (!ma) { $('gsInfo').textContent = 'Nhập mã gửi trước.'; $('gsMa').focus(); return; }
  if (!nameOf($('gsWho').value)) { $('gsInfo').textContent = 'Nhập tên người chụp trước.'; $('gsWho').focus(); return; } GS.busy = true; await setWho($('gsWho').value);
  gsList(); const L = GS.todo.length ? GS.todo : GS.all; if (!GS.todo.length) GS.anh = {}; ['gsGo', 'gsX', 'gsMa', 'gsAuto'].forEach(x => $(x).disabled = true); let R = null, err = '';
  try { $('gsInfo').textContent = 'Đang gửi…'; R = await gsPush(ma, L, n => { if (L.length) $('gsInfo').textContent = `Đang gửi ${n}/${L.length} máy…`; }); gsList(); if (GS.todo.length) { const x = await gsPush(ma, GS.todo); R.them += x.them; R.sua += x.sua; R.bo += x.bo; } GS.ma = ma; await kv('gsMa', ma); await kv('gsAuto', GS.auto = $('gsAuto').checked); GS.wait = 0; GS.st = ''; await gsAnh(ma, (n, m) => { $('gsInfo').textContent = `Đang gửi ảnh ${n + 1}/${m}…`; }).then(n => { R.anh = n; }, e => { console.warn(e); R.lai = 1; }); } catch (e) { console.warn(e); err = e.message; R = e.R; }
  GS.busy = false; ['gsGo', 'gsX', 'gsMa', 'gsAuto'].forEach(x => $(x).disabled = false); gsPlan(); gsState(); if (!err) tdTai(true);
  const tail = GS.auto ? ' Từ giờ chụp xong sẽ tự lưu.' : '';
  $('gsInfo').textContent = err ? (R && R.k ? `Đã gửi ${R.k}/${L.length} máy. ` : '') + err : (L.length ? `Đã gửi xong: thêm ${R.them} máy, cập nhật ${R.sua} máy.` + (R.bo ? ` ${R.bo} máy không ghi được vì thiếu thông tin.` : '') + (R.anh ? ` Đã gửi ${R.anh} ảnh.` : '') + (R.lai ? ' Ảnh chưa gửi hết, sẽ tự gửi tiếp.' : '') : 'Đã lưu mã.') + tail; if (R && R.lai) gsKick(15000);
}
async function openFiles() {
  const L = await FILES(), box = $('flList'); box.textContent = ''; $('exp').hidden = true; $('files').hidden = false;
  L.forEach(f => { const b = el('button', 'item'), d = el('div'); d.append(el('b', '', f.name), el('small', '', `${when(f.at)}, ${f.n} máy, ${f.size > 1e6 ? (f.size / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(f.size / 1e3)) + ' KB'}`)); b.append(d); b.onclick = async () => { const u = await kv(f.id); u ? viewFile(u, f.name) : toast('Tệp này không còn trong ứng dụng'); }; box.append(b); });
  if (!L.length) box.append(el('p', 'empty', 'Chưa có tệp nào. Tệp xuất từ bây giờ sẽ hiện ở đây.'));
}
let V = null; // tệp đang xem
async function viewFile(u8, name) {
  toast('Đang mở tệp…'); let wb;
  try { if (!window.ExcelJS) await script('lib/exceljs.min.js'); wb = new ExcelJS.Workbook(); await wb.xlsx.load(u8); if (!wb.worksheets.length) throw new Error('trống'); } catch (e) { console.warn(e); return toast('Không mở được tệp. Cần tệp .xlsx'); }
  $('toast').classList.remove('on'); V = { u8, name, wb, urls: [] }; $('vwT').textContent = name; $('vwOpen').textContent = A ? 'Mở bằng ứng dụng Excel' : 'Tải về máy'; $('view').hidden = false; viewSheet(wb.worksheets[0]);
}
function closeView() { if (V) V.urls.forEach(u => URL.revokeObjectURL(u)); V = null; $('view').hidden = true; $('vwBody').textContent = ''; }
function viewSheet(ws) {
  $('vwTabs').textContent = ''; V.wb.worksheets.forEach(w => { const b = el('button', w === ws ? 'on' : '', w.name); b.onclick = () => viewSheet(w); $('vwTabs').append(b); });
  V.urls.forEach(u => URL.revokeObjectURL(u)); V.urls = []; const pic = new Map();
  ws.getImages().forEach(i => { try { const m = V.wb.getImage(+i.imageId), u = URL.createObjectURL(new Blob([m.buffer], { type: 'image/' + m.extension })); V.urls.push(u); pic.set(`${Math.floor(i.range.tl.nativeRow) + 1}:${Math.floor(i.range.tl.nativeCol) + 1}`, u); } catch (e) { } });
  const text = c => { const v = c.value; if (v == null) return ''; if (v.formula && v.result === undefined) return '0'; const x = v && v.result !== undefined ? v.result : v; if (x instanceof Date) { const t = x.toISOString(); return `${t.slice(8, 10)}/${t.slice(5, 7)}/${t.slice(0, 4)} ${t.slice(11, 16)}`; } if (x && x.error) return x.error; return typeof x === 'object' ? c.text : String(x); };
  const cols = Math.min(40, ws.columnCount), rows = Math.min(2000, ws.rowCount), T = el('table'); let head = 0;
  for (let i = 1; i <= Math.min(20, rows) && !head; i++) { let n = 0; for (let k = 1; k <= cols; k++) { const c = ws.getRow(i).getCell(k); if (!(c.isMerged && c.master !== c) && text(c)) n++; } if (n >= Math.min(3, cols)) head = i; }
  for (let i = 1; i <= rows; i++) {
    const R = ws.getRow(i), tr = el('tr', i === head ? 'h' : i < head ? 't' : '');
    for (let k = 1; k <= cols; k++) {
      const c = R.getCell(k); if (c.isMerged && c.master !== c) { if (i > head) tr.append(el('td')); continue; }
      const td = el('td', '', text(c)), u = pic.get(`${i}:${k}`), f = c.fill && c.fill.type === 'pattern' && c.fill.fgColor && c.fill.fgColor.argb; if (u) { const m = el('img'); m.loading = 'lazy'; m.src = u; m.alt = 'Ảnh tem'; td.append(m); } if (i > head && f) td.style.background = '#' + f.slice(-6); if (i > head && c.font && c.font.bold) td.style.fontWeight = 700; if (i < head) td.colSpan = cols; else if (i === head) td.style.minWidth = Math.min(230, Math.max(44, Math.round((ws.getColumn(k).width || 10) * 6.6))) + 'px'; tr.append(td);
      if (i < head) break;
    }
    T.append(tr);
  }
  $('vwBody').textContent = ''; $('vwBody').append(T); if (ws.rowCount > rows) $('vwBody').append(el('p', 'empty', `Chỉ hiện ${rows} dòng đầu. Mở bằng ứng dụng Excel để xem hết.`)); $('vwBody').scrollTo(0, 0);
}
const exportRows = () => $('expOnly').checked ? S.recs.filter(r => !junk(r)) : S.recs;
const info = () => { const D = exportRows(), nj = S.recs.filter(junk).length, nc = S.recs.filter(r => r.check && !junk(r)).length; $('rowOnly').hidden = !nj; $('onlyT').textContent = `Bỏ ${nj} ảnh không có số seri`; $('expInfo').textContent = `${D.length} máy, kèm bảng tổng hợp ${S.units.length} đơn vị.${nc ? ` Còn ${nc} máy cần xem lại số seri.` : ''}`; $('expWho').value = S.who; $('expName').textContent = 'Tên tệp: ' + fileName(); };

/* ---------- Cập nhật phiên bản ---------- */
const U = { info: null, state: '', at: 0, manual: false, asked: false };
const idle = () => ['cam', 'form', 'pick', 'exp', 'gs', 'rule', 'chon', 'ask', 'files', 'view'].every(x => $(x).hidden);
function checkUpd(manual) { if (!A || !A.checkUpdate) return; U.manual = !!manual; U.at = Date.now(); if (manual) toast('Đang kiểm tra bản mới…'); A.checkUpdate(); }
function drawUpd() {
  $('upd').hidden = !U.info; if (!U.info) return; const v = U.info.versionName, s = U.state, b = $('updB');
  $('updT').textContent = `Có bản mới ${v}`; $('updN').textContent = s === 'ready' ? 'Đã tải xong, bấm để cài. Dữ liệu vẫn giữ nguyên.' : /^\d+$/.test(s) ? `Đang tải ${s}%` : s.startsWith('err:') ? 'Chưa cập nhật được: ' + s.slice(4) : U.info.notes || '';
  b.hidden = /^\d+$/.test(s); b.textContent = s === 'ready' ? 'Cài ngay' : s.startsWith('err:') ? 'Thử lại' : 'Cập nhật';
}
window.updateInfo = t => {
  const m = U.manual; U.manual = false;
  if (t.startsWith('err:')) { if (m) toast('Không kiểm tra được, hãy xem lại mạng'); return; }
  if (!t) { U.info = null; U.state = ''; drawUpd(); if (m) toast('Đang dùng bản mới nhất'); return; }
  const o = JSON.parse(t), same = U.info && U.info.versionCode === o.versionCode; U.info = o; if (!same) { U.state = ''; U.asked = false; }
  if (!/^\d+$/.test(U.state) && U.state !== 'ready' && (m || A.freeNetwork())) { U.state = '0'; A.downloadUpdate(); }
  drawUpd(); if (m && U.state === 'ready') offer(true);
};
window.updateState = s => { U.state = s; drawUpd(); if (s === 'ready') offer(U.tapped); if (s.startsWith('err:') && U.tapped) toast(s.slice(4)); if (!/^\d+$/.test(s)) U.tapped = false; };
async function offer(now) { // đang chụp dở thì không chen ngang, chỉ để dải báo ở màn hình Chụp
  if (now) return A.installUpdate(); if (U.asked || !idle()) return; U.asked = true;
  if (await ask(`Đã tải xong bản ${U.info.versionName}. ${U.info.notes || ''} Cài ngay? Các máy đã chụp vẫn giữ nguyên.`, 'Cài ngay')) A.installUpdate();
}
window.appResumed = () => { if (camBack) { camBack = false; if (idle()) openCam(); } if (Date.now() - U.at > 6 * 3600e3) checkUpd(); };

/* ---------- Nối nút ---------- */
$('updB').onclick = () => { if (U.state === 'ready') A.installUpdate(); else { U.tapped = true; U.state = '0'; drawUpd(); A.downloadUpdate(); } };
$('bUpd').onclick = () => checkUpd(true); $('bUpd').hidden = !(A && A.checkUpdate); $('ver').textContent = A && A.version ? A.version() : '';
window.goBack = () => { if (!$('ask').hidden) { askEnd && askEnd(false); return true; } if (!$('exp').hidden) { if (!$('expX').disabled) $('exp').hidden = true; return true; } if (!$('rule').hidden) { $('rule').hidden = true; return true; } if (!$('chon').hidden) { closeChon(); return true; } if (!$('gs').hidden) { if (!GS.busy) $('gs').hidden = true; return true; } if (!$('pick').hidden) { $('pick').hidden = true; return true; } if (!$('view').hidden) { closeView(); return true; } if (!$('files').hidden) { $('files').hidden = true; return true; } if (!$('cam').hidden) { closeCam(); return true; } if (!$('form').hidden) { leave(); return true; } if (S.view !== 'vChup') { go('vChup'); return true; } return false; };
const leave = async () => { if (F && !F.rec && $('iSerial').value && !await ask('Bỏ máy này, không lưu?', 'Bỏ')) return; closeForm(); };
let camBack = false; // đang chụp mà chuyển ứng dụng: tắt camera cho đỡ pin, quay lại thì tự mở tiếp
window.appPaused = () => { if (stream) { closeCam(); camBack = true; } }; // hộp xin quyền camera cũng gây tạm dừng, lúc đó chưa có stream
document.querySelectorAll('nav button').forEach(b => b.onclick = () => go(b.dataset.v));
$('bUnit').onclick = () => pickUnit(setUnit); $('bAuto').onclick = () => openCam('auto'); $('camZ').onclick = () => setZoom(zoom >= 3 ? 1 : zoom + 1); $('camType').onclick = () => { const mo = $('camTypes').hidden; camType(); $('camTypes').hidden = !mo; };
$('expWho').oninput = e => { S.who = nameOf(e.target.value); kv('who', S.who); $('expName').textContent = 'Tên tệp: ' + fileName(); }; $('savedX').onclick = undoAuto; $('savedC').onclick = () => { const r = Q && Q.rec; if (r && r.opts && S.recs.includes(r)) openChon(r); }; $('undoB').onclick = undrop; $('camUnit').onclick = () => pickUnit(u => { setUnit(u); if (Q) Q.L = label(); camUnit(); }); $('bHand').onclick = () => S.unit ? openForm({}) : pickUnit(u => { setUnit(u); openForm({}); });
['fCam', 'fImg'].forEach(i => { $(i).onclick = e => { if (!S.unit) { e.preventDefault(); pickUnit(setUnit); toast('Chọn đơn vị trước'); } }; $(i).onchange = e => { const f = e.target.files[0]; e.target.value = ''; fromFile(f); }; });
$('expOnly').onchange = info; $('expFiles').onclick = openFiles; $('flX').onclick = () => { $('files').hidden = true; }; $('vwX').onclick = closeView; $('fOpen').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) viewFile(new Uint8Array(await f.arrayBuffer()), f.name); };
$('vwSend').onclick = () => { const n = V.name; return sendFile(V.u8, n).then(h => h === 'tải' && howToSend(n)).catch(e => toast('Không gửi được: ' + e.message)); }; $('vwOpen').onclick = () => { try { if (!A) return download(V.u8, V.name); if (!A.openIt) return toast('Cần cập nhật ứng dụng'); native(V.u8, /\.xlsx$/i.test(V.name) ? V.name : V.name + '.xlsx'); const e = A.openIt(); if (e) toast('Không mở được: ' + e); } catch (e) { toast('Không mở được: ' + e.message); } };
$('bBlank').onclick = async () => { const L = S.recs.filter(junk); if (!L.length || !await ask(`Xóa ${L.length} ảnh không có số seri? Không lấy lại được.`, 'Xóa')) return; try { await keep(s => { L.forEach(r => s.delete(r.id)); }); } catch (e) { return toast('Không xóa được'); } S.recs = S.recs.filter(r => !L.includes(r)); render(); toast(`Đã xóa ${L.length} ảnh`); };
$('bFuse').onclick = fuseAll;
$('fMerge').onchange = e => { const f = [...e.target.files]; e.target.value = ''; mergeFiles(f); };
$('fXls').onchange = e => { const f = e.target.files[0]; e.target.value = ''; importUnits(f); };
$('bDef').onclick = async () => { S.units = await (await fetch('units.json')).json(); S.custom = false; await tx('kv', 'readwrite', s => s.delete('units')); if (!S.units.includes(S.unit)) S.unit = ''; render(); };
$('hdGo').onclick = () => go('vChup');
// Link riêng của đơn vị: mở ra là chọn sẵn đơn vị đó. Link chỉ có tên đơn vị, không có mã gửi
const WEB = 'https://laocai-cds.github.io/chup-seri/', linkDv = u => WEB + '?dv=' + maDv(u); let LK = '';
async function veQr(u) {
  if (!window.qrcode) await script('lib/qrcode.js'); const q = qrcode(0, 'M'); q.addData(linkDv(u)); q.make(); const n = q.getModuleCount(), o = Math.floor(560 / n), c = $('lkQr'), g = c.getContext('2d'); c.width = 720; c.height = 900;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 720, 900); g.fillStyle = '#000'; const x0 = Math.round((720 - n * o) / 2), y0 = 70; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) g.fillRect(x0 + j * o, y0 + i * o, o, o);
  g.textAlign = 'center'; g.fillStyle = '#6e1220'; g.font = '700 36px Roboto, system-ui, sans-serif'; const W = cap(ten(u)).split(' '), D = ['']; W.forEach(w => { const t = (D[D.length - 1] + ' ' + w).trim(); if (g.measureText(t).width > 640 && D[D.length - 1]) D.push(w); else D[D.length - 1] = t; });
  D.slice(0, 3).forEach((t, i) => g.fillText(t, 360, 712 + i * 44)); g.fillStyle = '#3c444c'; g.font = '500 27px Roboto, system-ui, sans-serif'; g.fillText('Quét mã để chụp seri thiết bị', 360, 866);
}
async function moLink(u) { LK = u; $('lkT').textContent = cap(ten(u)); $('lkU').textContent = linkDv(u); $('lkGui').hidden = !navigator.share; $('lkLuu').hidden = !!A; $('lk').hidden = false; try { await veQr(u); $('lkQr').hidden = false; } catch (e) { console.warn(e); $('lkQr').hidden = true; $('lkLuu').hidden = true; } }
$('dvLink').onclick = () => pickUnit(moLink); $('lkX').onclick = () => { $('lk').hidden = true; };
const chepLink = async () => { const url = linkDv(LK); try { await navigator.clipboard.writeText(url); toast('Đã chép link. Dán vào Zalo để gửi'); } catch (e) { ask('Link của đơn vị:\n\n' + url, 'Đã hiểu', 'Đóng'); } };
$('lkChep').onclick = chepLink; $('lkGui').onclick = async () => { try { await navigator.share({ title: 'Chụp seri thiết bị', text: `Chụp seri thiết bị, ${cap(ten(LK))}. Mở link bằng Chrome hoặc trình duyệt của điện thoại:`, url: linkDv(LK) }); } catch (e) { if (e.name !== 'AbortError') chepLink(); } };
$('lkLuu').onclick = () => $('lkQr').toBlob(b => { const a = el('a'); a.href = URL.createObjectURL(b); a.download = `QR-${maDv(LK)}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Đã lưu ảnh mã QR'); });
// Trang mở từ link riêng: chọn sẵn đơn vị. Xong thì bỏ phần ?dv= để lần tải lại không đổi đơn vị; trong Zalo, Facebook giữ nguyên vì còn phải mở sang trình duyệt
function tuLink() {
  const m = new URLSearchParams(location.search).get('dv'); if (!m) return; const u = S.units.find(x => maDv(x) === m.toLowerCase()), app = /Zalo|FBAN|FBAV|Messenger/i.test(navigator.userAgent); if (!app) history.replaceState(null, '', location.pathname);
  if (!u) return () => toast('Không thấy đơn vị trong link. Chọn đơn vị ở màn hình chính'); S.unit = u; kv('unit', u).catch(() => { });
  return () => app ? ask(`Đã chọn sẵn ${cap(ten(u))}.\n\nTrang đang mở trong Zalo hoặc Facebook, camera có thể không chạy. Bấm dấu ⋮ hoặc … ở góc trên, chọn Mở bằng trình duyệt.`, 'Đã hiểu', 'Đóng') : toast('Đã chọn sẵn ' + cap(ten(u)));
}
$('hdLink').onclick = async () => { const url = 'https://laocai-cds.github.io/chup-seri/huong-dan.html'; if (navigator.share) try { return await navigator.share({ title: 'Hướng dẫn chụp seri thiết bị', url }); } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(url); toast('Đã chép link. Dán vào Zalo để gửi'); } catch (e) { ask('Link trang hướng dẫn:\n\n' + url, 'Đã hiểu', 'Đóng'); } };
{ // Hướng dẫn: vuốt hoặc bấm để xem từng bước
  const B = $('buoc'), n = B.children.length, rong = () => B.children[1].offsetLeft - B.children[0].offsetLeft, o = () => B.scrollLeft + B.clientWidth >= B.scrollWidth - 4 ? n - 1 : Math.round(B.scrollLeft / (rong() || 1));
  const ve = () => { const i = o(); $('bSo').textContent = `${i + 1}/${n}`; $('bTr').disabled = !i; $('bSau').disabled = i === n - 1; }, toi = d => B.scrollTo({ left: (o() + d) * rong(), behavior: 'smooth' });
  B.onscroll = ve; $('bTr').onclick = () => toi(-1); $('bSau').onclick = () => toi(1); $('bTr').disabled = true;
  // Gửi ảnh tổng qua bảng chia sẻ của máy (Zalo, email); ảnh nạp sẵn để bấm là mở được ngay. Máy không hỗ trợ thì chỉ còn nút Lưu ảnh
  let tep = null; $('anhGui').hidden = !navigator.canShare; if (A) $('anhNut').closest('section').style.display = 'none'; // trong bản APK mở ảnh sẽ thay mất trang ứng dụng
 
  const nap = async () => { if (tep || !navigator.canShare || A) return; try { const f = new File([await (await fetch($('anhLuu').href)).blob()], 'Huong-dan-chup-seri.jpg', { type: 'image/jpeg' }); if (navigator.canShare({ files: [f] })) tep = f; else $('anhGui').hidden = true; } catch (e) { console.warn(e); } };
  document.querySelector('nav [data-v=vHd]').addEventListener('click', nap);
  $('anhGui').onclick = async () => { if (!tep) { await nap(); if (!tep) return $('anhLuu').click(); } try { await navigator.share({ files: [tep], title: 'Hướng dẫn chụp seri thiết bị' }); } catch (e) { if (e.name !== 'AbortError') $('anhLuu').click(); } };
}
 $('camX').onclick = closeCam; $('camLast').onclick = () => { closeCam(); go('vMay'); }; $('bAll').onclick = () => go('vMay'); $('bNeed').onclick = () => { S.chk = $('bNeed').dataset.k; go('vMay'); }; $('fPic').onclick = () => $('fPic').classList.toggle('big');
// Đổi cỡ khung: nhớ lại cho lần sau, đọc lại từ đầu
const doiKhung = () => { layoutCam(); unhug(); $('hits').textContent = ''; $('hits').dataset.k = ''; if (Q) { Q.L = label(); Q.ref = null; Q.done = null; fresh(Q); modeHint(); } kv('khung', { nho: KH.nho, w: KH.w, h: KH.h, biet: KH.biet }).catch(() => { }); };
$('camKhung').onclick = e => { const b = e.target.closest('button'); if (!b || !!b.dataset.k === KH.nho) return; KH.nho = !!b.dataset.k; doiKhung(); };
{ // kéo góc: khung co giãn đều quanh tâm nên số vẫn ở giữa
  const k = $('keo'); let g = null; const thoi = () => { if (!g) return; g = null; KH.keo = false; KH.biet = true; k.classList.remove('keo'); if (KH.w * KH.r >= KH.to.w - 6 && KH.h * KH.r >= KH.to.h - 6) KH.nho = false; doiKhung(); };
  k.onpointerdown = e => { if (!KH.to) return; const f = $('frame').getBoundingClientRect(); g = { x: (f.left + f.right) / 2, y: (f.top + f.bottom) / 2, dx: f.right - e.clientX, dy: f.bottom - e.clientY }; KH.keo = true; k.classList.add('keo'); unhug(); try { k.setPointerCapture(e.pointerId); } catch (x) { } e.preventDefault(); };
  k.onpointermove = e => { if (!g) return; const cl = (n, a, b) => Math.max(a, Math.min(b, n)); KH.nho = true; KH.w = cl(2 * (e.clientX + g.dx - g.x), 84, KH.to.w) / KH.r; KH.h = cl(2 * (e.clientY + g.dy - g.y), 36, KH.to.h) / KH.r; layoutCam(); k.setAttribute('aria-valuenow', Math.round(KH.h * KH.r / KH.to.h * 100)); };
  k.onpointerup = k.onpointercancel = thoi;
}
addEventListener('resize', layoutCam); $('vid').addEventListener('resize', layoutCam); $('camGo').onclick = () => take(); $('camT').onclick = () => { torch = !torch; $('camT').classList.toggle('on', torch); stream && stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch }] }).catch(() => toast('Không bật được đèn')); };
$('fX').onclick = leave; $('fSave').onclick = () => save(false); $('fNext').onclick = () => save(true); $('fUnit').onclick = () => pickUnit(u => { F.unit = u; $('fUnit').textContent = cap(ten(u)); draft(); if (!F.rec) setUnit(u); }, F.unit);
$('fDel').onclick = async () => { const r = F.rec; if (!r || !await ask(`Xóa máy ${r.serial || 'chưa có seri'}?`, 'Xóa')) return; if (await drop(r)) closeForm(); };
['iType', 'iModel', 'iUser', 'iNote'].forEach(k => { $(k).oninput = draft; $(k).onchange = draft; }); $('iSerial').oninput = () => { F.touched = true; F.via = 'Nhập tay'; check(); }; $('pX').onclick = () => { $('pick').hidden = true; };
$('qPick').oninput = drawPick; $('qMay').oninput = () => { shown = 100; render(); }; $('qDv').oninput = render;
// Làm mới: tải bản mới nếu có rồi mở lại trang. Máy đã chụp nằm trong bộ nhớ nên không mất
$('bRef').onclick = async () => { if ($('bRef').disabled) return; $('bRef').disabled = true; $('bRef').classList.add('spin'); toast('Đang làm mới…'); try { if (window.newVer && await window.newVer()) return; } catch (e) { console.warn(e); } location.reload(); };
// Điều kiện chụp, nhớ cho lần sau. Mỗi loại máy một danh sách đầu số: máy bàn Thánh Gióng A0081, máy in Brother E81695, máy scan Brother E81467
const DAU = { 'Máy tính để bàn': 'A0081', 'Máy in': 'E81695', 'Máy scan': 'E81467' }, RU = { only: true, mo: true, pre: Object.assign({}, DAU) };
const luuRule = () => kv('rule', { only: RU.only, mo: RU.mo, pre: Object.assign({}, RU.pre), ban: 3 }).catch(e => console.warn(e));
const napRule = u => { if (u) { RU.only = u.only !== false; RU.mo = u.mo !== false; if (typeof u.pre === 'string') RU.pre[TYPES[0]] = u.pre; else Object.assign(RU.pre, u.pre || {}); } if (!u || !(u.ban >= 3)) { // bản trước để chung đầu số máy in, máy scan trong ô Máy bàn: tách về đúng loại, chỉ làm một lần
    for (const t in DAU) { let L = Serial.list(RU.pre[t]); if (t === TYPES[0]) L = L.filter(x => x !== DAU['Máy in'] && x !== DAU['Máy scan']); if (!L.includes(DAU[t])) L.unshift(DAU[t]); RU.pre[t] = Serial.list(L.join(', ')).join(', '); } luuRule(); } drawRule(); };
const useRule = t => { Serial.rule.only = RU.only; Serial.rule.mo = RU.mo; Serial.rule.pre = Serial.list(RU.pre[t || S.type]); };
const dauSo = n => { const L = Serial.rule.pre, k = n || 3; return L.slice(0, k).join(', ') + '…' + (L.length > k ? ` (+${L.length - k})` : ''); }; // A0081, E816…

const drawRule = () => { useRule(); const R = Serial.rule; const co = R.pre.length && !(R.mo && R.only); $('camRule').textContent = co ? 'Lấy số ' + dauSo(2) : R.only ? 'Lấy số Serial Number' : 'Lấy mọi số'; $('autoN').textContent = R.only ? co ? 'Chỉ lấy số Serial Number ' + dauSo() : 'Lấy mọi số có dòng Serial Number' : co ? 'Chỉ lấy số ' + dauSo() : 'Nhìn thấy số là chụp ngay'; };
// Hộp Điều kiện chụp: chọn loại thiết bị rồi nhập đầu số của loại đó. RD là bản đang sửa, bấm Lưu mới ghi vào RU
let RD = {}, RT = TYPES[0]; const tenLoai = t => t === TYPES[0] ? 'Máy bàn' : t;
// Cất ô đang nhập vào bản nháp. Đầu số mới thêm mà đang thuộc loại khác thì chuyển hẳn sang loại này, mỗi đầu số chỉ thuộc một loại
const catPre = () => { const L = Serial.list($('ruPre').value), moi = L.filter(v => !Serial.list(RD[RT]).includes(v)); TYPES.forEach(t => { if (t !== RT && RD[t]) RD[t] = Serial.list(RD[t]).filter(v => !moi.includes(v)).join(', '); }); RD[RT] = L.join(', '); };
// Các đầu số vừa nhập hiện thành từng ô để kiểm lại, chạm vào ô để bỏ
const drawPre = () => { const L = Serial.list($('ruPre').value), b = $('ruL'); b.textContent = ''; b.hidden = !L.length; L.forEach(v => { const x = el('button', 'mono', v), l = TYPES.find(t => t !== RT && Serial.list(RD[t]).includes(v)); if (l) x.append(el('small', '', 'chuyển từ ' + tenLoai(l))); x.type = 'button'; x.setAttribute('aria-label', 'Bỏ ' + v); x.onclick = () => { $('ruPre').value = L.filter(y => y !== v).join(', '); drawPre(); }; b.append(x); }); };
const drawLoai = () => { tiles($('ruTypes'), RT, t => { catPre(); RT = t; drawLoai(); }); $('ruPre').value = Serial.list(RD[RT]).join(', '); $('ruT').textContent = `Đầu số của ${tenLoai(RT)}`; drawPre(); };
$('ruPre').oninput = drawPre;
$('camRule').onclick = () => { $('ruOnly').checked = RU.only; $('ruMo').checked = RU.mo; RD = Object.assign({}, RU.pre); RT = S.type; drawLoai(); $('rule').hidden = false; };
$('ruOk').onclick = async () => { catPre(); RU.only = $('ruOnly').checked; RU.mo = $('ruMo').checked; RU.pre = Object.assign({}, RD); $('rule').hidden = true; drawRule(); if (Q) { Q.L = label(); Q.ref = null; fresh(Q); modeHint(); } await luuRule(); };
$('ruX').onclick = () => { $('rule').hidden = true; };
$('chX').onclick = closeChon; $('chBo').onclick = async () => { const r = CH, mine = Q && Q.rec === r; closeChon(); if (r && await drop(r) && mine && stream) { Q.n = Math.max(0, Q.n - 1); lastShot(); camUnit(); } };
$('chTay').onclick = () => { const r = CH; closeChon(); if (!r) return; if (stream) closeCam(); openForm({ rec: r }); };
$('bExcel').onclick = () => { $('toast').classList.remove('on'); info(); $('exp').hidden = false; }; $('expX').onclick = () => { $('exp').hidden = true; }; $('expSend').onclick = () => exportXlsx(true); $('expSave').onclick = () => exportXlsx(false); $('expGs').hidden = !GS_URL; $('expGs').onclick = openGs; $('gsGo').onclick = sendGs; $('gsX').onclick = () => { $('gs').hidden = true; }; $('gsS').onclick = openGs; $('gsBar').onclick = openGs; $('gsAuto').onchange = async () => { if (!GS.ma) return; await kv('gsAuto', GS.auto = $('gsAuto').checked); gsState(); gsKick(1000); }; addEventListener('online', gsWake); document.addEventListener('visibilitychange', () => { if (!document.hidden) { gsWake(); gsProbe(); tdTai(); } }); $('expWho').onchange = e => setWho(e.target.value); $('gsWho').onchange = e => { if (GS.ma) setWho(e.target.value).then(() => { if (!GS.busy) gsPlan(); }); };
TYPES.forEach(t => { $('iType').append(new Option(t, t)); });
(async () => {
  let baoLink; try {
    await open(); const own = await kv('units'); S.custom = !!own; S.units = own || await (await fetch('units.json')).json();
    S.recs = await tx('rec', 'readonly', s => s.getAll()); for (const r of S.recs.filter(boLoai)) await keep(x => x.put(r)).catch(e => console.warn(e)); S.unit = await kv('unit') || ''; S.who = S.whoOld = await kv('who') || ''; napRule(await kv('rule')); { const u = await kv('khung'); if (u) Object.assign(KH, { nho: u.nho !== false, w: +u.w || KH.w, h: +u.h || KH.h, biet: !!u.biet }); } if (!S.units.includes(S.unit)) S.unit = ''; baoLink = tuLink();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  } catch (e) { console.warn(e); toast(/quota/i.test(e && e.name || '') ? 'Điện thoại gần hết chỗ. Giải phóng bớt rồi mở lại, dữ liệu cũ vẫn còn nguyên' : 'Không mở được bộ nhớ ứng dụng. Hãy đóng hẳn rồi mở lại'); }
  render(); if (baoLink) baoLink(); if (db) gsBoot().catch(e => console.warn(e)); await restoreDraft();
  // Cách đọc vừa cải tiến: đọc lại một lần các ảnh cũ chưa có seri, trùng thì tự gộp
  if (await kv('docLai').catch(() => 2) !== 2) { S.recs = S.recs.map(r => !r.serial && r.photo && !r.wait ? Object.assign({}, r, { wait: true }) : r); if (S.recs.some(r => r.wait)) { render(); toast('Đang đọc lại các ảnh chưa có seri'); readQueue().then(() => kv('docLai', 2)); } else kv('docLai', 2); }
  else if (S.recs.some(r => r.wait)) readQueue(); setTimeout(checkUpd, 2500); So.boot().catch(e => console.warn(e)); setTimeout(() => ocr().catch(e => console.warn(e)), 1500);
})();
