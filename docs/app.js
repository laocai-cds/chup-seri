'use strict';
const $ = id => document.getElementById(id), A = window.Android;
const TYPES = ['Máy tính để bàn', 'Laptop', 'Màn hình', 'Máy in', 'Máy scan', 'Khác'];
const S = { units: [], recs: [], unit: '', type: TYPES[0], custom: false, view: 'vChup', dv: 'all', who: '' };
// Ảnh không có số seri: chưa đọc được gì, hoặc chỉ có mã sản phẩm mà chưa ai xác nhận
const junk = r => !r.wait && r.check && (!r.serial || r.via === 'Mã sản phẩm');
const plain = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
const short = u => u.replace(/^Đảng bộ\s+/i, '');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const two = n => String(n).padStart(2, '0');
const when = t => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())} ${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`; };
let tt; function toast(m) { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(tt); tt = setTimeout(() => $('toast').classList.remove('on'), 3200); }
window.toast = toast;

/* ---------- Lưu trữ trong máy ---------- */
let db; const open = () => new Promise((ok, no) => { const r = indexedDB.open('chupseri', 1); r.onupgradeneeded = () => { r.result.createObjectStore('rec', { keyPath: 'id' }); r.result.createObjectStore('kv'); }; r.onsuccess = () => ok(db = r.result); r.onerror = () => no(r.error); });
const tx = (st, mode, f) => new Promise((ok, no) => { const t = db.transaction(st, mode), q = f(t.objectStore(st)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); });
const kv = (k, v) => v === undefined ? tx('kv', 'readonly', s => s.get(k)) : tx('kv', 'readwrite', s => s.put(v, k));

/* ---------- Đọc mã vạch và chữ ---------- */
const url = p => new URL(p, location.href).href;
const zx = { formats: [], tryHarder: true, tryRotate: true, tryInvert: false, maxNumberOfSymbols: 12, minLineCount: 3 };
let zxReady; const initZx = () => zxReady || (zxReady = Promise.resolve(ZXingWASM.prepareZXingModule({ overrides: { locateFile: p => url('lib/' + p) }, fireImmediately: true })));
async function codes(img, fast) { await initZx(); const r = await ZXingWASM.readBarcodes(img, Object.assign({}, zx, fast ? { tryHarder: false, tryRotate: false } : {})); return r.filter(x => x.isValid).map(x => ({ text: x.text, format: x.format })); }
const script = p => new Promise((ok, no) => { const s = document.createElement('script'); s.src = p; s.onload = ok; s.onerror = () => no(new Error('Không nạp được ' + p)); document.head.append(s); });
const blobUrl = async p => { const r = await fetch(url(p)); if (!r.ok) throw new Error(p); return URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: 'text/javascript' })); };
// Nạp sẵn mọi tệp từ trang chính để luồng nhận dạng không phải tự tải
let ocrP; const ocr = () => ocrP || (ocrP = (async () => {
  await script('lib/tesseract.min.js');
  const simd = WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  const core = simd ? 'lib/tesseract-core-simd-lstm.wasm.js' : 'lib/tesseract-core-lstm.wasm.js', src = A ? blobUrl : async p => url(p); // bản web dùng thẳng đường dẫn
  const [w, c, d] = await Promise.all([src('lib/worker.min.js'), src(core), fetch(url('lib/eng.traineddata')).then(r => r.arrayBuffer())]);
  const k = await Tesseract.createWorker([{ code: 'eng', data: new Uint8Array(d) }], 1, { workerPath: w, corePath: A ? c + '#.js' : c, workerBlobURL: false, cacheMethod: 'none', gzip: false });
  await k.setParameters({ user_defined_dpi: '300' });
  return k;
})().catch(e => { ocrP = null; throw e; }));

// Đọc chữ: '6' coi tem là một khối, đúng nhất với tem in; '11' tìm chữ rải rác, dùng khi '6' không ra số seri. Mỗi lần chỉ chạy một lượt
let ocrQ = Promise.resolve(); const ocrRun = (c, m) => { const p = ocrQ.then(async () => { const k = await ocr(); await k.setParameters({ tessedit_pageseg_mode: m }); return (await k.recognize(forOcr(c))).data.text; }); ocrQ = p.catch(() => { }); return p; };
const hasSN = t => Serial.fromText(t).some(x => x.s === 90);
async function readText(c) { const a = await ocrRun(c, '6'); if (hasSN(a)) return a; const b = await ocrRun(c, '11'); return hasSN(b) ? b : a + '\n' + b; }

function canvas(src, x, y, w, h, tw) { const c = document.createElement('canvas'), k = tw / w; c.width = Math.round(tw); c.height = Math.round(h * k); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, w, h, 0, 0, c.width, c.height); return c; }
const pixels = c => c.getContext('2d').getImageData(0, 0, c.width, c.height);
function forOcr(c) { // xám hóa, kéo tương phản, đảo màu nếu tem nền tối
  const o = canvas(c, 0, 0, c.width, c.height, Math.min(2000, Math.max(c.width, 1500))), g = o.getContext('2d'), im = pixels(o), d = im.data, h = new Array(256).fill(0); let sum = 0;
  for (let i = 0; i < d.length; i += 4) { const v = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; d[i] = v; h[v]++; sum += v; }
  const n = d.length / 4; let lo = 0, hi = 255, a = 0; while ((a += h[lo]) < n * .02) lo++; a = 0; while ((a += h[hi]) < n * .02) hi--;
  const inv = sum / n < 100, k = 255 / Math.max(20, hi - lo);
  for (let i = 0; i < d.length; i += 4) { let v = Math.max(0, Math.min(255, (d[i] - lo) * k)); if (inv) v = 255 - v; d[i] = d[i + 1] = d[i + 2] = v; }
  g.putImageData(im, 0, 0); return o;
}

/* ---------- Trùng và gần giống ---------- */
// Hai seri chỉ khác nhau ở các chữ dễ đọc nhầm (0/O, 1/I, 8/B, 5/S, 2/Z). Nếu cả hai đều từ mã vạch thì là hai máy thật.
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
  if (n.unit !== o.unit) { const t = `Cũng chụp ở ${short(n.unit)}`; if (!had.includes(t)) { put(t); m.check = true; } }
  if (extra.length) m.note = [had, ...extra].filter(Boolean).join('; '); if (hit) m.times = (o.times || 1) + 1;
  return ['model', 'user', 'note', 'via', 'check', 'photo', 'times'].some(k => m[k] !== o[k]) ? m : null;
}
async function fuseIn(old, n, drop) { // drop: dòng phải xóa vì đã gộp vào dòng cũ
  const m = fuse(old, n, true); await tx('rec', 'readwrite', s => { if (drop) s.delete(drop.id); return s.put(m); });
  if (drop) S.recs = S.recs.filter(x => x !== drop); S.recs[S.recs.indexOf(old)] = m; return m;
}
const fusedMsg = (v, old, unit) => old.via === 'Mã sản phẩm' && old.unit === unit ? `Mã sản phẩm ${v} đã chụp, tự gộp` : old.unit === unit ? `Seri ${v} đã có, tự gộp vào máy cũ` : `Seri ${v} đã có ở ${short(old.unit)}, đã gộp và đánh dấu xem lại`;
const exact = () => { const g = new Map(); S.recs.slice().sort((a, b) => a.at - b.at).forEach(r => { if (r.serial) g.has(r.serial) ? g.get(r.serial).push(r) : g.set(r.serial, [r]); }); return [...g.values()].filter(a => a.length > 1); };
async function fuseAll() {
  const G = exact(), n = G.reduce((s, a) => s + a.length - 1, 0); if (!n || !await ask(`Gộp ${n} dòng trùng seri vào máy chụp trước? Thông tin khác nhau được ghi vào Ghi chú.`, 'Gộp')) return;
  try { for (const a of G) { let o = a[0]; for (const r of a.slice(1)) o = await fuseIn(o, r, r); } } catch (e) { toast('Không gộp hết được, hãy thử lại'); render(); return; }
  S.chk = ''; render(); toast(`Đã gộp ${n} dòng trùng`);
}

/* ---------- Camera ---------- */
let stream, scanT, torch = false, turn = 0;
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
function layoutCam() { // đặt khung ngắm theo đúng phần hình đang hiện
  const v = $('vid'); if (!stream || !v.videoWidth) return; const st = $('stage'), k = Math.min(st.clientWidth / v.videoWidth, st.clientHeight / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k;
  const fh = Math.min(h * .66, w * .94), fw = Math.min(w * .94, fh * 1.7), x = (st.clientWidth - fw) / 2, y = (st.clientHeight - h) / 2 + (h - fh) * .42, f = $('frame').style;
  f.left = x + 'px'; f.top = y + 'px'; f.width = fw + 'px'; f.height = fh + 'px'; v.style.transformOrigin = `${x + fw / 2}px ${y + fh / 2}px`;
}
function grab(pad) { // cắt đúng vùng khung ngắm từ hình camera
  const v = $('vid'), f = $('frame').getBoundingClientRect(), s = shown_(), p = pad || 0, cl = (n, m) => Math.max(0, Math.min(m, n));
  const x = cl((f.left - s.x) / s.k - p, v.videoWidth), y = cl((f.top - s.y) / s.k - p, v.videoHeight), w = cl((f.right - s.x) / s.k + p, v.videoWidth) - x, h = cl((f.bottom - s.y) / s.k + p, v.videoHeight) - y;
  return canvas(v, x, y, w, h, w);
}
async function scan() {
  if (!stream) return;
  try {
    if (auto) { if ($('vid').videoWidth && $('pick').hidden) await autoStep(); }
    else if (mode === 'form' && $('vid').videoWidth) {
      const c = grab(), all = Serial.rank(await codes(pixels(c), turn++ % 2 === 0), '').filter(x => x.s >= 30); all.forEach(x => Q.L.cnt.set(x.v, (Q.L.cnt.get(x.v) || 0) + 1)); const r = all.filter(x => Q.L.cnt.get(x.v) >= 2).slice(0, 3);
      if (stream && r.length) {
        const key = r.map(x => x.v).join('|');
        if ($('hits').dataset.k !== key || !$('hits').children.length) {
          $('hits').dataset.k = key; $('hits').textContent = '';
          r.forEach(x => { const b = el('button', 'mono', x.v); b.onclick = () => take(x.v); $('hits').append(b); });
          $('camHint').textContent = 'Chạm vào số seri đúng, hoặc bấm nút tròn để đọc cả chữ';
        }
      }
    }
  } catch (e) { console.warn(e); }
  if (stream) { clearTimeout(scanT); scanT = setTimeout(scan, auto ? 120 : 300); }
}
function take(v) { if (mode !== 'form' && !v) return snap(); if (!stream || !$('vid').videoWidth) return; const c = grab(20); closeCam(); openForm({ canvas: c, picked: v }); }
async function fromFile(f) {
  if (!f) return;
  try {
    const u = URL.createObjectURL(f), i = new Image(); i.src = u; await i.decode();
    const w = i.naturalWidth, h = i.naturalHeight, c = canvas(i, 0, 0, w, h, Math.min(2400, w, 2400 * w / h)); URL.revokeObjectURL(u); openForm({ canvas: c });
  } catch (e) { toast('Không mở được ảnh này'); }
}

/* ---------- Tự động chụp liên tiếp ---------- */
let mode = 'form', auto = false, Q = null, ac = null, zoom = 1, zcap = null; // Q: trạng thái của lượt chụp đang mở
const notSerial = new Set();           // mã đi kèm seri trên cùng một tem (P/N, MAC...), dùng chung cho cả lô máy cùng loại
const pats = new Set();                // dạng số seri đã đối chiếu với chữ S/N: máy sau cùng dạng thì lưu ngay, khỏi đọc chữ
const pat = v => v.length + ':' + v.slice(0, 2);
function setMode(m) {
  mode = m; auto = m === 'auto';
  document.querySelectorAll('#modes button').forEach(b => b.classList.toggle('on', b.dataset.m === m)); $('hits').textContent = ''; if (Q) Q.L = label(); if (stream) modeHint(); if (m !== 'form') ocr().catch(() => { });
}
const modeHint = () => hint(mode === 'snap' ? 'Bấm nút tròn liên tục, máy đọc seri sau' : 'Đưa tem seri vào khung, giữ chắc tay');
function setZoom(z) { // máy có zoom thật thì dùng, không thì phóng hình
  zoom = z; const t = stream && stream.getVideoTracks()[0]; $('camZ').textContent = z + '×'; $('vid').style.transform = '';
  if (zcap && t) t.applyConstraints({ advanced: [{ zoom: Math.min(zcap.max, Math.max(zcap.min, z)) }] }).catch(() => { zcap = null; setZoom(z); }); else if (z > 1) $('vid').style.transform = `scale(${z})`;
}
const label = () => ({ cnt: new Map(), acc: new Map(), n: 0, tried: 0, miss: 0, vote: '', votes: 0 });
function autoStart() {
  Q = { L: label(), last: '', set: new Set(), ref: null, since: 0, reads: 0, label: false, sn: false, pn: 0, text: '', held: '', ids: [], skip: '', skipAt: 0, done: null, prev: null, n: 0, rec: null }; $('saved').hidden = true; $('camType').value = S.type; camUnit();
  { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) { } ocr().catch(() => { }); }
}
function camUnit() { $('camUnit').textContent = `${cap(short(S.unit))}, ${counts()[S.unit] || 0} máy`; }
const hint = t => { if ($('camHint').textContent !== t) $('camHint').textContent = t; };
function beep(ok) { try { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = ok ? 1250 : 420; g.gain.value = .25; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + (ok ? .12 : .25)); } catch (e) { } if (navigator.vibrate) navigator.vibrate(ok ? 90 : [60, 60, 60]); }
function gray(c) { const t = canvas(c, 0, 0, c.width, c.height, 32), d = pixels(t).data, o = []; for (let i = 0; i < d.length; i += 4) o.push((d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8); return o; }
const diff = (a, b) => !a || !b || a.length !== b.length ? 255 : a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;
// Seri đọc bằng chữ gần giống máy vừa lưu: có thể là máy cùng lô, cũng có thể là đọc sai cùng một tem
const near = v => S.recs.slice(-30).find(r => { const a = Serial.fold(v), b = Serial.fold(r.serial); return a.length === b.length && [...a].filter((x, i) => x !== b[i]).length <= 2; });
function chips(list, via) {
  const key = list.join('|'); if ($('hits').dataset.k === key && $('hits').children.length) return; $('hits').dataset.k = key; $('hits').textContent = '';
  list.slice(0, 4).forEach(v => { const b = el('button', 'mono', v); b.onclick = () => { if (!stream) return; if (S.recs.some(r => r.serial === v)) return accept(v, via, false, grab(20), []); list.forEach(x => { if (x !== v && via === 'Mã vạch') notSerial.add(x); }); autoSave(v, via, false, grab(20)); }; $('hits').append(b); });
}
async function autoSave(v, via, flag, c, note) {
  const s = canvas(c, 0, 0, c.width, c.height, Math.min(1100, c.width)), r = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), at: Date.now(), unit: S.unit, type: S.type, serial: v, model: '', user: '', note: note || '', via, check: flag, photo: s.toDataURL('image/jpeg', .72) };
  Q.set = new Set(Q.L.acc.keys()); Q.last = v; Q.done = gray(c); Q.L = label(); fresh(Q); S.recs.push(r); // ghi nhận ngay để lượt quét sau không lưu trùng
  try { await tx('rec', 'readwrite', x => x.put(r)); } catch (e) { S.recs = S.recs.filter(x => x !== r); Q.last = ''; beep(false); return hint('Không lưu được, bộ nhớ máy có thể đã đầy'); }
  Q.n++; Q.rec = r; Q.ids.push(r.id); beep(true); $('hits').textContent = ''; $('frame').classList.add('ok'); setTimeout(() => $('frame').classList.remove('ok'), 700);
  $('saved').hidden = false; $('savedN').textContent = v; $('savedT').textContent = `Đã lưu máy thứ ${Q.n}${flag ? ', cần xem lại' : ''}`; hint('Đưa máy tiếp theo vào khung'); camUnit(); render();
}
// Vừa xóa mà tem còn trong khung thì chưa chụp lại; tem rời khung 4 giây mới tính là chụp mới
const skipping = L => { if (!Q.skip || !L.some(v => Q.skip.includes(v))) return false; if (Date.now() - Q.skipAt > 4000) { Q.skip = ''; return false; } Q.skipAt = Date.now(); return true; };
async function accept(v, via, flag, c, others, note) {
  const old = S.recs.find(r => r.serial === v); others.forEach(x => { if (x !== v) notSerial.add(x); });
  if (old) { const same = v === Q.last; Q.set = new Set([...(same ? Q.set : []), ...Q.L.acc.keys()]); Q.last = v; Q.done = gray(c); Q.L = label(); fresh(Q); if (same) return;
    try { await fuseIn(old, { unit: S.unit, via, check: flag, note: '', photo: canvas(c, 0, 0, c.width, c.height, Math.min(1100, c.width)).toDataURL('image/jpeg', .72) }); } catch (e) { beep(false); return hint('Không lưu được, bộ nhớ máy có thể đã đầy'); }
    $('hits').textContent = ''; beep(old.unit === S.unit); hint(fusedMsg(v, old, S.unit)); render(); return;
  }
  const tw = twin(v, via === 'Mã vạch'); if (tw) { Q.done = gray(c); Q.L = label(); chips([v], via); return hint(`Gần giống ${tw.serial} ở ${short(tw.unit)}. Máy khác thì chạm vào seri`); }
  if (via === 'Đọc chữ' && near(v) && Q.L.votes < 4) return hint('Gần giống máy vừa lưu, đang đọc lại cho chắc'); // đọc ra như nhau 4 lần thì coi là máy khác cùng lô
  await autoSave(v, via, flag, c, note);
}
// Hai lần đọc chữ có phải cùng một tem không: so các cụm 3 ký tự, chịu được đọc sai vài chỗ
const grams = t => { const s = String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), g = new Set(); for (let i = 0; i + 3 <= s.length; i++) g.add(s.slice(i, i + 3)); return g; };
const alike = (a, b) => { const x = grams(a), y = grams(b), n = Math.min(x.size, y.size); if (n < 6) return true; let k = 0; x.forEach(v => { if (y.has(v)) k++; }); return k / n >= .2; };
const fresh = q => { q.text = ''; q.since = Date.now(); q.reads = 0; q.label = false; q.sn = false; }; // xong một tem thì tính lại từ đầu
async function autoStep() {
  const q = Q, c = grab(60), th = gray(c), steady = diff(th, q.prev) < 12; q.prev = th;
  if (q.done && diff(th, q.done) >= 14) q.done = null; // tem cũ đã rời khung: hai máy cùng loại có tem gần giống hệt nhau nên không so với ảnh cũ nữa
  if (diff(th, q.ref) >= 14) { q.ref = th; q.refAt = Date.now(); q.reads = Math.min(q.reads, 3); q.pn = Math.min(q.pn, 3); } // hình đổi: đọc lại ít nhất một lần, có thể chỉ do rung tay
  const B = await codes(pixels(c)), alive = () => stream && auto && q === Q && $('pick').hidden; if (!alive()) return;
  const all = Serial.rank(B, ''), P = all.find(x => x.src === 'Mã sản phẩm'), R = all.filter(x => x.s >= 30 && x.src !== 'Mã sản phẩm' && !notSerial.has(x.v)); let L = q.L;
  if (P) { q.label = true; if (!R.length && !q.sn && q.pn >= 4) return; } else q.pn = 0; // hộp chỉ có mã sản phẩm: thôi đọc cho đỡ nóng máy
  if (R.length) {
    if (L.acc.size && !R.some(x => L.acc.has(x.v))) { L = q.L = label(); $('hits').textContent = ''; }
    if (!L.acc.size) L.tried = 0; // những lần đọc khi chưa thấy mã vạch không tính vào tem này
    R.forEach(x => L.cnt.set(x.v, (L.cnt.get(x.v) || 0) + 1)); // mã vạch mờ đôi khi đọc sai, chỉ tin mã đọc ra giống nhau ít nhất hai lần
    R.forEach(x => L.acc.set(x.v, Math.max(x.s, L.acc.get(x.v) || 0))); L.n++; L.miss = 0;
    if ([...L.acc.keys()].every(k => k === q.last || q.set.has(k))) { // chỉ thấy mã của tem vừa chụp
      if (q.done || S.recs.some(r => r.wait)) return; // hình đã đổi thì đọc thêm chữ: có thể là máy cùng loại, chung mã P/N
    } else {
      if (skipping(R.map(x => x.v))) return; const had = R.find(x => S.recs.some(r => r.serial === x.v)), hr = had && S.recs.find(r => r.serial === had.v), unsure = hr && hr.check && byCode(hr); if (had) return accept(had.v, 'Mã vạch', !!unsure, c, unsure ? [] : R.map(x => x.v));
      if (R.some(x => x.s >= 35 && L.cnt.get(x.v) >= 2)) return shoot(c, th, R.map(x => x.v), all.length ? B : [], ''); // thấy số là chụp ngay
      return;
    }
    const same = R.filter(x => pats.has(pat(x.v)) && L.cnt.get(x.v) >= 2); if (same.length === 1) return accept(same[0].v, 'Mã vạch', false, c, R.map(x => x.v));
    if (L.n < 2) return hint('Giữ yên máy');
  } else {
    if (++L.miss >= 3 && L.acc.size) { L = q.L = label(); $('hits').textContent = ''; }
    if (!steady || q.done) return;
  }
  let text = '';
  if (!R.length || L.tried < 4) { L.tried++; try { text = await ocrRun(c, L.tried % 2 ? '6' : '11'); } catch (e) { console.warn(e); } if (!alive() || L !== q.L) return; }
  // Chữ khác hẳn lần trước mới là sang tem khác, lúc đó đếm lại từ đầu
  if (text && (!q.text || !alike(q.text, text))) { q.since = Date.now(); q.reads = 0; q.label = false; q.sn = false; q.text = text; } else if (text) q.text = (q.text + ' ' + text).slice(-1500);
  q.reads++; if (Serial.hasKey(text)) q.sn = true; if (R.length || P || Serial.looksLabel(text)) q.label = true; else if (text) q.held = ''; // tem cũ đã rời khung hẳn
  const K = Serial.rank(B, text), sure = K.find(x => /^Mã vạch/.test(x.src) && x.s >= 95), t = K.find(x => x.src === 'Chữ sau S/N');
  K.forEach(x => { if (x.s <= 10 && L.acc.has(x.v)) { L.acc.delete(x.v); notSerial.add(x.v); } });
  if (sure) pats.add(pat(sure.v)); if (sure) return accept(sure.v, 'Mã vạch', false, c, [...L.acc.keys()]);
  if (t && skipping([t.v])) return;
  if (t) { // chỉ có chữ: phải đọc ra giống nhau ở hai khung hình
    L.votes = L.vote === t.v ? L.votes + 1 : 1; L.vote = t.v; if (S.recs.some(r => r.serial === t.v) || twin(t.v, false)) return L.votes >= 2 ? accept(t.v, 'Đọc chữ', true, c, []) : undefined;
    if (near(t.v) && L.votes < 4) return hint('Gần giống máy vừa lưu, đang đọc lại cho chắc'); return shoot(c, th, [], [], t.v);
  }
  // Tem nằm yên mà vẫn chưa chắc số seri: tự chụp luôn, đánh dấu để xem lại, không bắt bấm nút
  if (P && !R.length && !q.sn) { if (++q.pn >= 2) hint('Đây là mã sản phẩm, không phải seri. Tìm tem ghi S/N'); return; }
  if (q.held && !R.length && alike(q.held, text)) { q.held = (q.held + ' ' + text).slice(-3000); return hint('Tem này đã chụp, đưa máy tiếp theo vào'); }
  if (q.label && (q.reads >= 3 || L.tried >= 4) && Date.now() - q.since > 4500 && !L.acc.has(q.last)) {
    const left = [...L.acc.entries()].filter(([v]) => L.cnt.get(v) >= 2).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    if (left.length) return accept(left[0], 'Mã vạch', true, c, [], left.length > 1 ? 'Mã khác trên tem: ' + left.slice(1, 4).join(', ') : '');
    if (Date.now() - (q.refAt || 0) < 1500) return; // hình vừa đổi, chờ đọc thêm
    if (!q.sn) return hint('Tem này không có số seri, tìm tem ghi S/N'); // chỉ tự giữ ảnh khi tem có ghi S/N mà đọc chưa ra
    q.done = th; q.held = text || '-'; q.L = label(); fresh(q); hint('Chưa đọc rõ, đã tự chụp để xem lại'); return snap();
  }
  if (!R.length) { if (text) hint(q.label ? 'Thấy tem, đang đọc số seri' : 'Đưa tem seri vào khung, giữ chắc tay'); return; }
  if (L.n >= 5 && !L.acc.has(q.last)) { const left = [...L.acc.keys()].filter(v => L.cnt.get(v) >= 2); if (left.length === 1 && L.acc.get(left[0]) >= 60) return accept(left[0], 'Mã vạch', true, c, []); if (left.length) { chips(left, 'Mã vạch'); hint('Chạm vào số seri đúng, hoặc giữ yên để máy tự lưu'); } }
}
/* Bấm nhanh: lưu ảnh ngay, đọc seri ở phía sau. Ảnh chưa đọc xong vẫn còn nếu ứng dụng bị tắt giữa chừng. */
function shoot(c, th, codes_, B, guess) { // tự chụp ngay khung hình vừa thấy số, đọc kỹ ở phía sau
  Q.set = new Set(codes_); Q.last = guess || codes_[0] || ''; Q.done = th; Q.held = ''; Q.L = label(); fresh(Q); $('hits').textContent = ''; beep(true); $('frame').classList.add('ok'); setTimeout(() => $('frame').classList.remove('ok'), 700); hint('Đã chụp, đưa máy tiếp theo vào');
  return snap(c, { codes: B, guess });
}
async function snap(c0, more) {
  if (!stream || !$('vid').videoWidth) return; const c = c0 && c0.getContext ? c0 : grab(60), s = canvas(c, 0, 0, c.width, c.height, Math.min(1800, c.width)), q = Q;
  const r = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), at: Date.now(), unit: S.unit, type: S.type, serial: '', model: '', user: '', note: '', via: 'Chưa đọc được', check: true, wait: true, photo: s.toDataURL('image/jpeg', .86) }; if (more) Object.assign(r, more);
  if (!more) { $('cam').classList.add('flash'); setTimeout(() => $('cam').classList.remove('flash'), 90); if (navigator.vibrate) navigator.vibrate(40); }
  S.recs.push(r); try { await tx('rec', 'readwrite', x => x.put(r)); } catch (e) { S.recs = S.recs.filter(x => x !== r); beep(false); return hint('Không lưu được, bộ nhớ máy có thể đã đầy'); }
  q.n++; q.rec = r; q.ids.push(r.id); banner(`Máy thứ ${q.n}`, 'Đang đọc số seri'); camUnit(); render(); readQueue();
}
const banner = (a, b) => { $('saved').hidden = false; $('savedN').textContent = a; $('savedT').textContent = b; };
const toCanvas = async src => { const i = new Image(); i.src = src; await i.decode(); return canvas(i, 0, 0, i.naturalWidth, i.naturalHeight, i.naturalWidth); };
let reading = false;
async function readQueue() {
  if (reading) return; reading = true;
  for (let r; r = S.recs.find(x => x.wait);) {
    let K = [], c = null; try { c = await toCanvas(r.photo); const B = await codes(pixels(c)); (r.codes || []).forEach(x => { if (!B.some(y => y.text === x.text)) B.push(x); }); K = Serial.rank(B, ''); const p = K.filter(x => pats.has(pat(x.v))); if (p.length === 1) K = [{ v: p[0].v, s: 100, src: 'Mã vạch' }]; else K = Serial.rank(B, await readText(c)); } catch (e) { console.warn(e); }
    if (!S.recs.includes(r)) continue; // đã sửa hoặc xóa trong lúc đọc
    const t = K.find(x => x.s >= 35 && !notSerial.has(x.v)) || (r.guess ? { v: r.guess, s: 90, src: 'Chữ sau S/N' } : K.find(x => x.src === 'Mã sản phẩm')), old = t && S.recs.find(x => x !== r && x.serial === t.v), n = Object.assign({}, r, { wait: false, codes: undefined, guess: undefined }), left = S.recs.filter(x => x.wait).length - 1;
    if (old) {
      try { await fuseIn(old, Object.assign({}, r, { serial: t.v, via: viaOf(t.src), check: t.s < 95, photo: c ? canvas(c, 0, 0, c.width, c.height, Math.min(1100, c.width)).toDataURL('image/jpeg', .72) : r.photo }), r); } catch (e) { console.warn(e); r.wait = false; continue; }
      if (Q && Q.n) Q.n--; if (Q && Q.rec === r) { Q.last = t.v; lastShot(); } if (stream) { beep(old.unit === r.unit); hint(fusedMsg(t.v, old, r.unit)); }
    } else {
      if (t) { n.serial = t.v; n.via = viaOf(t.src); n.check = t.s < 95 || !!twin(t.v, n.via === 'Mã vạch', r); if (r.guess && r.guess !== t.v && t.s < 95) n.note = `Lần đọc khác: ${r.guess}`; if (r.codes && t.s < 90) { const o = K.filter(x => x !== t && /^Mã vạch/.test(x.src) && x.s >= 35).map(x => x.v); if (o.length) n.note = 'Mã khác trên tem: ' + o.slice(0, 3).join(', '); } if (r.codes && t.s >= 95) K.forEach(x => { if (x !== t && /^Mã vạch/.test(x.src)) notSerial.add(x.v); }); if (t.s >= 95) pats.add(pat(t.v)); if (c) n.photo = canvas(c, 0, 0, c.width, c.height, Math.min(1100, c.width)).toDataURL('image/jpeg', .72); }
      S.recs[S.recs.indexOf(r)] = n; try { await tx('rec', 'readwrite', s => s.put(n)); } catch (e) { console.warn(e); }
      if (Q && Q.rec === r) { Q.rec = n; if (n.serial) Q.last = n.serial; banner(n.serial || 'Chưa đọc được seri', n.serial ? `Đã lưu máy thứ ${Q.n}${n.check ? ', cần xem lại' : ''}` : 'Đã giữ ảnh, xem lại sau trong Danh sách máy'); }
      if (stream && !left && !r.codes) beep(!!n.serial);
    }
    if (stream) camUnit(); render();
  }
  reading = false;
}
/* Xóa một máy, giữ lại vài giây để hoàn tác */
let lastDel = null, delT;
async function drop(r) {
  try { await tx('rec', 'readwrite', s => s.delete(r.id)); } catch (e) { toast('Không xóa được'); return false; }
  S.recs = S.recs.filter(x => x.id !== r.id); lastDel = r; clearTimeout(delT); $('undoT').textContent = 'Đã xóa ' + (r.serial || 'ảnh chưa có seri'); $('undo').hidden = false; delT = setTimeout(() => { $('undo').hidden = true; lastDel = null; }, 7000); render(); return true;
}
async function undrop() {
  const r = lastDel; if (!r) return; clearTimeout(delT); lastDel = null; $('undo').hidden = true;
  try { await tx('rec', 'readwrite', s => s.put(r)); } catch (e) { return toast('Không khôi phục được'); } S.recs.push(r); S.recs.sort((a, b) => a.at - b.at); if (Q) { Q.skip = ''; Q.last = r.serial; if (stream) { Q.ids.push(r.id); Q.n++; lastShot(); camUnit(); } } render(); toast('Đã khôi phục'); if (r.wait) readQueue(); // xóa lúc chưa đọc xong thì đọc tiếp
}
function lastShot() { // hiện lại máy chụp ngay trước đó để có thể xóa tiếp
  let r = null; while (Q.ids.length && !(r = S.recs.find(x => x.id === Q.ids[Q.ids.length - 1]))) Q.ids.pop();
  Q.rec = r || null; if (r) banner(r.serial || 'Chưa đọc được seri', r.wait ? 'Đang đọc số seri' : `Máy vừa chụp${r.check ? ', cần xem lại' : ''}`); else $('saved').hidden = true;
}
async function undoAuto() {
  const r = Q && Q.rec && S.recs.find(x => x.id === Q.rec.id); if (!r || !await drop(r)) return;
  Q.n = Math.max(0, Q.n - 1); Q.skip = [r.serial, r.guess, ...Q.set].filter(Boolean); Q.skipAt = Date.now(); Q.last = ''; Q.L = label(); fresh(Q); lastShot(); camUnit(); hint('Đã xóa. Muốn chụp lại thì đưa tem ra rồi đưa vào'); // tem còn trong khung thì chưa tự lưu lại
}

/* ---------- Phiếu nhập ---------- */
let F = null, job = 0;
function openForm(o) {
  const r = o.rec; F = { rec: r, unit: r ? r.unit : S.unit, photo: r ? r.photo : '', via: r ? r.via : 'Nhập tay', touched: !!(r || o.picked) };
  $('fT').textContent = r ? 'Sửa thông tin máy' : 'Kiểm tra số seri'; $('fDel').style.visibility = r ? 'visible' : 'hidden'; $('fNext').textContent = r ? 'Lưu thay đổi' : 'Lưu, chụp máy tiếp'; $('fSave').hidden = !!r; $('fNext').style.gridColumn = r ? '1/3' : '';
  $('iSerial').value = r ? r.serial : o.picked || ''; $('iType').value = r ? r.type : S.type; $('iModel').value = r ? r.model : ''; $('iUser').value = r ? r.user : ''; $('iNote').value = r ? r.note : '';
  $('fUnit').textContent = F.unit ? cap(short(F.unit)) : ''; $('cands').textContent = ''; $('fState').textContent = ''; $('form').querySelector('.body').scrollTop = 0; $('fPic').classList.remove('big');
  if (o.canvas) { const c = o.canvas, s = canvas(c, 0, 0, c.width, c.height, Math.min(1100, c.width)); F.photo = s.toDataURL('image/jpeg', .72); }
  if (o.picked) F.via = 'Mã vạch';
  if (r && !r.serial && r.photo) toCanvas(r.photo).then(c => { if (F && F.rec === r) { F.touched = false; read(c); } }).catch(() => { });
  if (r && r.check) $('fState').textContent = 'So số seri với ảnh. Đúng thì bấm Lưu để bỏ dấu cần xem lại.';
  $('fPic').hidden = !F.photo; if (F.photo) $('fPic').src = F.photo; else $('fPic').removeAttribute('src');
  $('form').hidden = false; check(); if (o.canvas) read(o.canvas, o.picked); else if (!r) $('iSerial').focus();
}
async function read(c, picked) {
  const me = ++job, live = () => me === job && F; let B = [], text = '';
  $('fState').textContent = 'Đang đọc mã vạch…';
  try { B = await codes(pixels(c)); } catch (e) { console.warn(e); }
  if (!live()) return; show(Serial.rank(B, ''));
  if (picked) { $('fState').textContent = 'Đã lấy từ mã vạch.'; return; }
  $('fState').textContent = 'Đang đọc chữ trên tem…'; let bad = false;
  try { text = await readText(c); } catch (e) { console.warn(e); bad = true; }
  if (!live()) return;
  const R = Serial.rank(B, text); show(R); F.text = text;
  $('fState').textContent = R.length && R[0].src === 'Mã sản phẩm' ? 'Tem này chỉ có mã sản phẩm, máy cùng loại đều giống nhau. Nên tìm tem ghi S/N trên máy.' : R.length ? (R[0].s >= 60 && /^Mã vạch/.test(R[0].src) ? 'Đã đọc từ mã vạch. So lại với ảnh trước khi lưu.' : 'Đọc từ chữ in. Dễ nhầm 0 với O, 1 với I, 8 với B, hãy so lại với ảnh.') : bad ? 'Không đọc được chữ trên máy này. Hãy gõ số seri theo ảnh.' : 'Không thấy số seri. Hãy chụp gần hơn hoặc gõ tay theo ảnh.';
}
const viaOf = s => /^Mã vạch/.test(s) ? 'Mã vạch' : s === 'Mã sản phẩm' ? s : 'Đọc chữ';
function show(R) {
  if (R[0] && !F.touched) { $('iSerial').value = R[0].v; F.via = viaOf(R[0].src); }
  $('cands').textContent = ''; const cur = $('iSerial').value;
  if (R.length > 1 || (R[0] && R[0].v !== cur)) R.forEach(x => { const b = el('button', x.v === cur ? 'on' : ''); b.append(el('span', 'mono', x.v), el('small', '', x.src)); b.onclick = () => { $('iSerial').value = x.v; F.touched = true; F.via = viaOf(x.src); show(R); check(); }; $('cands').append(b); });
  check();
}
function dup() { const v = Serial.clean($('iSerial').value); return v && S.recs.find(r => r.serial === v && (!F.rec || r.id !== F.rec.id)); }
const formTwin = () => twin(Serial.clean($('iSerial').value), F.via === 'Mã vạch', F.rec);
function check() { draft(); const d = dup(), t = !d && formTwin(); $('fWarn').hidden = !d && !t; if (d) $('fWarn').textContent = `Seri này đã có ở ${short(d.unit)} (${when(d.at)}). Lưu sẽ gộp vào máy đó`; else if (t) $('fWarn').textContent = `Gần giống ${t.serial} đã có ở ${short(t.unit)}. Xem kỹ 0 với O, 1 với I, 8 với B`; }
/* Phiếu đang nhập dở: giữ lại nếu ứng dụng bị tắt ngang */
let draftT; const FIELDS = { serial: 'iSerial', type: 'iType', model: 'iModel', user: 'iUser', note: 'iNote' };
function draft() { clearTimeout(draftT); draftT = setTimeout(() => { if (!F) return; const d = { rec: F.rec && F.rec.id, unit: F.unit, photo: F.photo, via: F.via }; Object.keys(FIELDS).forEach(k => { d[k] = $(FIELDS[k]).value; }); if (d.photo || d.serial) kv('nhap', d).catch(() => { }); }, 250); }
async function restoreDraft() {
  const d = await kv('nhap').catch(() => null); if (!d) return false; const rec = d.rec && S.recs.find(r => r.id === d.rec); if (d.rec && !rec) { clearDraft(); return false; }
  openForm(rec ? { rec } : {}); F.unit = d.unit; F.photo = d.photo; F.via = d.via; F.touched = !!d.serial; $('fUnit').textContent = cap(short(d.unit)); Object.keys(FIELDS).forEach(k => { $(FIELDS[k]).value = d[k]; });
  $('fPic').hidden = !d.photo; if (d.photo) $('fPic').src = d.photo; check(); $('iSerial').blur(); $('fState').textContent = 'Phiếu đang nhập dở lần trước. Kiểm tra rồi bấm Lưu.'; toast('Đã khôi phục máy đang nhập dở');
  if (!d.serial && d.photo) toCanvas(d.photo).then(c => { if (F) read(c); }).catch(() => { }); return true;
}
const clearDraft = () => { clearTimeout(draftT); tx('kv', 'readwrite', s => s.delete('nhap')).catch(() => { }); };
const closeForm = () => { clearDraft(); job++; F = null; $('form').hidden = true; };
async function save(next) {
  const serial = Serial.clean($('iSerial').value); if (!serial) { toast('Chưa có số seri'); return $('iSerial').focus(); }
  if (!F.unit) return toast('Chưa chọn đơn vị');
  const d = dup(); if (d && F.rec && !await ask(`Seri ${serial} đã có ở ${short(d.unit)}. Gộp máy đang sửa vào máy đó, còn một dòng?`, 'Gộp')) return;
  const t = !d && formTwin(); if (t && !(F.rec && F.rec.serial === serial) && !await ask(`Seri ${serial} gần giống ${t.serial} đã có ở ${short(t.unit)}. Đây có đúng là máy khác không?`, 'Đúng, lưu máy này', 'Xem lại')) return;
  if (!F) return;
  const old = F.rec, r = { id: old ? old.id : Date.now() + '-' + Math.random().toString(36).slice(2, 7), at: old ? old.at : Date.now(), unit: F.unit, type: $('iType').value, serial, model: $('iModel').value.trim(), user: $('iUser').value.trim(), note: $('iNote').value.trim(), via: F.via, photo: F.photo, check: false, who: old && old.who, times: old && old.times };
  if (d) {
    try { await fuseIn(d, r, old); } catch (e) { return toast('Không lưu được, bộ nhớ máy có thể đã đầy'); }
    closeForm(); render(); toast(fusedMsg(serial, d, r.unit)); if (next && !old) openCam(); return;
  }
  try { await tx('rec', 'readwrite', s => s.put(r)); } catch (e) { return toast('Không lưu được, bộ nhớ máy có thể đã đầy'); }
  if (old) S.recs[S.recs.findIndex(x => x.id === old.id)] = r; else S.recs.push(r);
  closeForm(); render(); if (S.recs.some(x => x.wait)) readQueue(); toast('Đã lưu ' + serial); if (next && !old) openCam();
}
const ask = (t, y, n) => new Promise(ok => { $('askN').textContent = n || 'Không'; $('askT').textContent = t; $('askY').textContent = y; $('ask').hidden = false; const end = v => { $('ask').hidden = true; askEnd = null; ok(v); }; askEnd = end; $('askY').onclick = () => end(true); $('askN').onclick = () => end(false); }); let askEnd = null;

/* ---------- Đơn vị ---------- */
let pickCb; function pickUnit(cb) { pickCb = cb; $('qPick').value = ''; drawPick(); $('pick').hidden = false; }
const counts = L => (L || S.recs).reduce((m, r) => (m[r.unit] = (m[r.unit] || 0) + 1, m), {});
function unitRow(u, n, go) { const b = el('button', 'item'), d = el('div'); d.append(el('b', '', cap(short(u)))); b.append(d, el('span', 'n' + (n ? '' : ' z'), n ? n + ' máy' : 'Chưa có')); b.onclick = go; return b; }
function drawPick() { const q = plain($('qPick').value.trim()), c = counts(), box = $('pList'); box.textContent = ''; const L = S.units.filter(u => plain(u).includes(q)); L.forEach(u => box.append(unitRow(u, c[u] || 0, () => { $('pick').hidden = true; pickCb(u); }))); if (!L.length) box.append(el('p', 'empty', 'Không có đơn vị nào khớp.')); }
function setUnit(u) { S.unit = u; kv('unit', u); render(); }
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
function recRow(r, showUnit, w) { const b = el('button', 'item'); if (r.photo) { const i = el('img'); i.loading = 'lazy'; i.src = r.photo; i.alt = ''; b.append(i); } const d = el('div'); d.append(el('b', 'mono', r.serial || (r.wait ? 'Đang đọc…' : 'Chưa có seri')), el('small', '', [showUnit && cap(short(r.unit)), r.type, r.model, r.user].filter(Boolean).join(', ')), el('small', r.check ? 'flag' : '', r.check ? (r.via === 'Mã sản phẩm' ? 'Mã sản phẩm, chưa phải số seri' : r.serial ? 'Cần xem lại, so với ảnh' : 'Mở ảnh để nhập số seri') : when(r.at))); if (r.times > 1) d.append(el('small', '', `Đã gộp ${r.times} lần chụp`)); if (w) d.append(el('small', w.bad ? 'bad' : 'flag', `${w.bad ? 'Trùng' : 'Gần giống'} ${w.other.serial}, ${short(w.other.unit)}`)); b.append(d); b.onclick = () => openForm({ rec: r }); const w2 = el('div', 'rw'), x = el('button', 'delx'); x.setAttribute('aria-label', 'Xóa ' + (r.serial || 'ảnh này')); x.innerHTML = '<svg class="i"><use href="#i-del"/></svg>'; x.onclick = () => drop(r); w2.append(b, x); return w2; }
let shown = 100;
function render() {
  const c = counts(), done = S.units.filter(u => c[u]).length;
  $('sub').textContent = `${S.recs.length} máy, ${done}/${S.units.length} đơn vị`;
  $('unitName').textContent = S.unit ? cap(short(S.unit)) : 'Chạm để chọn';
  const nj = S.recs.filter(junk).length, need = S.recs.filter(r => r.check && !r.wait).length - nj; $('bNeed').hidden = !need && !nj; $('needT').textContent = need ? `${need} máy cần xem lại số seri` : `${nj} ảnh không có số seri`; $('bNeed').dataset.k = need ? 'x' : 'n'; $('bAll').hidden = !S.recs.length;
  if (stream) { const l = S.recs[S.recs.length - 1], p = l && l.photo; $('camLast').classList.toggle('has', !!p); $('camLast').style.backgroundImage = p ? `url(${p})` : ''; } $('unitCount').textContent = S.unit ? (c[S.unit] || 0) + ' máy' : '';
  $('types').textContent = ''; TYPES.forEach(t => { const b = el('button', t === S.type ? 'on' : '', t); b.onclick = () => { S.type = t; kv('type', t); render(); }; $('types').append(b); });
  const byNew = S.recs.slice().sort((a, b) => b.at - a.at);
  $('recent').textContent = ''; byNew.slice(0, 5).forEach(r => $('recent').append(recRow(r, true))); if (!byNew.length) $('recent').append(el('p', 'empty', 'Chưa có máy nào. Chọn đơn vị rồi bấm Tự động chụp liên tiếp.'));
  if (S.view === 'vMay') {
    const W = warnings(S.recs), nc = S.recs.filter(r => r.check && !junk(r)).length, nj = S.recs.filter(junk).length; if ((S.chk === 'x' && !nc) || (S.chk === 'n' && !nj) || (S.chk === 'd' && !W.size)) S.chk = '';
    $('mFilter').textContent = ''; if (nc || nj || W.size) [['', 'Tất cả'], nc && ['x', `Cần xem lại (${nc})`], nj && ['n', `Không có seri (${nj})`], W.size && ['d', `Trùng, gần giống (${W.size})`]].filter(Boolean).forEach(([k, t]) => { const b = el('button', (S.chk || '') === k ? 'on' : '', t); b.onclick = () => { S.chk = k; render(); }; $('mFilter').append(b); });
    const q = plain($('qMay').value.trim()), L = (S.chk === 'd' ? byNew.slice().sort((a, b) => Serial.fold(a.serial) < Serial.fold(b.serial) ? -1 : 1) : byNew).filter(r => (!S.chk || (S.chk === 'd' ? W.has(r.id) : S.chk === 'n' ? junk(r) : r.check && !junk(r))) && (!q || plain([r.serial, r.unit, r.type, r.model, r.user, r.note].join(' ')).includes(q))), box = $('list'); box.textContent = ''; $('bFuse').hidden = S.chk !== 'd' || !exact().length; $('bBlank').hidden = S.chk !== 'n' || !nj; $('bBlank').textContent = `Xóa ${nj} ảnh không có số seri`;
    L.slice(0, shown).forEach(r => box.append(recRow(r, true, W.get(r.id))));
    if (L.length > shown) { const m = el('button', 'btn wide', `Xem thêm ${L.length - shown} máy`); m.onclick = () => { shown += 100; render(); }; box.append(m); }
    if (!L.length) box.append(el('p', 'empty', q ? 'Không tìm thấy.' : 'Chưa có máy nào.'));
  }
  if (S.view === 'vDv') {
    $('dvSum').textContent = `Đã có máy: ${done}/${S.units.length} đơn vị`; $('bDef').hidden = !S.custom; $('dvBar').style.width = (S.units.length ? done / S.units.length * 100 : 0) + '%';
    $('dvFilter').textContent = ''; [['all', 'Tất cả'], ['no', 'Chưa có'], ['yes', 'Đã có']].forEach(([k, t]) => { const b = el('button', S.dv === k ? 'on' : '', t); b.onclick = () => { S.dv = k; render(); }; $('dvFilter').append(b); });
    const q = plain($('qDv').value.trim()), box = $('dvList'); box.textContent = '';
    S.units.filter(u => plain(u).includes(q) && (S.dv === 'all' || !!c[u] === (S.dv === 'yes'))).forEach(u => box.append(unitRow(u, c[u] || 0, () => { setUnit(u); go('vChup'); })));
    if (!box.children.length) box.append(el('p', 'empty', 'Không có đơn vị nào.'));
  }
}
function go(v) { S.view = v; ['vChup', 'vMay', 'vDv'].forEach(x => $(x).hidden = x !== v); document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); shown = 100; render(); scrollTo(0, 0); }

/* ---------- Excel ---------- */
async function thumb(src) { const i = new Image(); i.src = src; await i.decode(); const w = Math.min(360, i.naturalWidth), c = canvas(i, 0, 0, i.naturalWidth, i.naturalHeight, w); return { b: c.toDataURL('image/jpeg', .7), w: c.width, h: c.height }; }
async function workbook(pics, D) {
  if (!window.ExcelJS) await script('lib/exceljs.min.js');
  const people = [...new Set(D.map(r => r.who || S.who).filter(Boolean))], wb = new ExcelJS.Workbook(), c = counts(D), extra = Object.keys(c).filter(u => !S.units.includes(u)), units = S.units.concat(extra), at = new Map(units.map((u, i) => [u, i]));
  const line = { style: 'thin', color: { argb: 'FFB8C0C7' } }, border = { top: line, left: line, bottom: line, right: line }, font = { name: 'Times New Roman', size: 12 };
  const sheet = (name, title, cols) => {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 3 }], pageSetup: { paperSize: 9, orientation: cols.length > 5 ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '3:3' } });
    ws.columns = cols.map(x => ({ width: x[1] })); ws.mergeCells(1, 1, 1, cols.length); ws.getCell(1, 1).value = title; ws.getCell(1, 1).font = { name: font.name, size: 14, bold: true }; ws.getCell(1, 1).alignment = { horizontal: 'center', vertical: 'middle' }; ws.getRow(1).height = 26;
    ws.mergeCells(2, 1, 2, cols.length); ws.getCell(2, 1).value = (people.length > 3 ? `Người chụp: ${people.length} người. ` : people.length ? `Người chụp: ${people.join(', ')}. ` : '') + 'Xuất lúc ' + when(Date.now()); ws.getCell(2, 1).font = { name: font.name, size: 11, italic: true }; ws.getCell(2, 1).alignment = { horizontal: 'center' };
    const h = ws.getRow(3); h.height = 32; cols.forEach((x, i) => { const k = h.getCell(i + 1); k.value = x[0]; k.font = { name: font.name, size: 12, bold: true, color: { argb: 'FFFFFFFF' } }; k.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E7B45' } }; k.border = border; k.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; }); return ws;
  };
  const cols = [['TT', 6], ['Đơn vị', 38], ['Loại thiết bị', 18], ['Hãng, model', 22], ['Số seri', 24], ['Người sử dụng, phòng', 24], ['Ghi chú', 22], ['Cách đọc', 16], ['Thời gian chụp', 18], ['Người chụp', 20], ['Cảnh báo trùng', 26]]; if (pics) cols.push(['Ảnh tem', 27]);
  const ws = sheet('Danh sách máy', 'DANH SÁCH SỐ SERI THIẾT BỊ', cols), L = D.slice().sort((a, b) => at.get(a.unit) - at.get(b.unit) || a.at - b.at), W = warnings(L), no = new Map(L.map((r, i) => [r.id, i + 1]));
  for (let i = 0; i < L.length; i++) {
    const r = L[i], row = ws.getRow(i + 4), d = new Date(r.at), wn = W.get(r.id); row.values = [i + 1, cap(short(r.unit)), r.type, r.model || null, r.serial || null, r.user || null, r.note || null, r.via + (r.check && r.serial ? ', cần xem lại' : ''), new Date(r.at - d.getTimezoneOffset() * 60000), r.who || S.who || null, wn ? `${wn.bad ? 'Trùng' : 'Gần giống'} dòng TT ${no.get(wn.other.id)}` : null];
    for (let k = 1; k <= cols.length; k++) { const x = row.getCell(k); x.font = k === 5 ? { name: font.name, size: 12, bold: true } : font; x.border = border; x.alignment = { vertical: 'middle', wrapText: true, horizontal: [1, 8, 9].includes(k) ? 'center' : 'left' }; }
    if (wn) [5, 11].forEach(k => { const x = row.getCell(k); x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: wn.bad ? 'FFF8C7CC' : 'FFFFE7B3' } }; x.font = { name: font.name, size: 12, bold: true, color: { argb: wn.bad ? 'FFB00020' : 'FF7A4B00' } }; });
    row.getCell(5).numFmt = '@'; row.getCell(9).numFmt = 'dd/mm/yyyy hh:mm'; row.height = 34;
    if (pics && r.photo) try { const t = await thumb(r.photo), k = Math.min(180 / t.w, 84 / t.h); row.height = 68; ws.addImage(wb.addImage({ base64: t.b, extension: 'jpeg' }), { tl: { col: 11.03, row: i + 3.04 }, ext: { width: t.w * k, height: t.h * k }, editAs: 'oneCell' }); } catch (e) { console.warn(e); }
    if (i % 20 === 19) { $('expInfo').textContent = `Đang xử lý ${i + 1}/${L.length} máy…`; await new Promise(z => setTimeout(z)); }
  }
  const last = Math.max(4, L.length + 3); ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: last, column: 11 } };
  const w2 = sheet('Tổng hợp đơn vị', `TỔNG HỢP THEO ${units.length} ĐƠN VỊ`, [['TT', 6], ['Đơn vị', 52], ['Số máy', 12], ['Tình trạng', 16]]);
  units.forEach((u, i) => { const n = i + 4, v = c[u] || 0, row = w2.getRow(n); row.values = [i + 1, cap(short(u)), { formula: `COUNTIF('Danh sách máy'!$B$4:$B$${last},B${n})`, result: v }, { formula: `IF(C${n}>0,"Đã có","Chưa có")`, result: v ? 'Đã có' : 'Chưa có' }]; for (let k = 1; k < 5; k++) { const x = row.getCell(k); x.font = font; x.border = border; x.alignment = { vertical: 'middle', wrapText: true, horizontal: k === 2 ? 'left' : 'center' }; } });
  const e = units.length + 3, tr = w2.getRow(e + 1); tr.values = [null, 'Tổng số máy', { formula: `SUM(C4:C${e})`, result: L.length }, { formula: `COUNTIF(C4:C${e},">0")&"/${units.length} đơn vị"`, result: `${units.filter(u => c[u]).length}/${units.length} đơn vị` }];
  for (let k = 1; k < 5; k++) { const x = tr.getCell(k); x.font = { name: font.name, size: 12, bold: true }; x.border = border; x.alignment = { horizontal: k === 2 ? 'left' : 'center' }; }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
/* Gộp tệp Excel do Chụp Seri Lào Cai xuất từ máy khác: seri đã có thì bỏ qua, còn lại thêm vào danh sách */
const toB64 = u8 => { let s = ''; for (let j = 0; j < u8.length; j += 8192) s += String.fromCharCode.apply(null, u8.subarray(j, j + 8192)); return btoa(s); };
async function readExport(f) {
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await f.arrayBuffer());
  const txt = c => { try { return String(c.text == null ? '' : c.text).trim(); } catch (e) { return ''; } }, ws = wb.getWorksheet('Danh sách máy') || wb.worksheets[0]; if (!ws) return null;
  let H = null, hr = 0; for (let i = 1; i <= Math.min(10, ws.rowCount) && !H; i++) { const m = {}; ws.getRow(i).eachCell((c, k) => { m[plain(txt(c))] = k; }); if (m['so seri'] && m['don vi']) { H = m; hr = i; } } if (!H) return null;
  const pic = new Map(); ws.getImages().forEach(i => { try { const m = wb.getImage(+i.imageId); pic.set(Math.floor(i.range.tl.nativeRow) + 1, m); } catch (e) { } });
  const w0 = (/Người chụp: ([^.]+)\./.exec(txt(ws.getCell(2, 1))) || [])[1] || '', unit = new Map(S.units.map(u => [plain(short(u)), u])), out = [];
  for (let i = hr + 1; i <= ws.rowCount; i++) {
    const row = ws.getRow(i), g = k => H[k] ? txt(row.getCell(H[k])) : '', u = g('don vi'), serial = Serial.clean(g('so seri')); if (!u) continue;
    const v = H['thoi gian chup'] && row.getCell(H['thoi gian chup']).value, d = v instanceof Date ? v : null, how = g('cach doc'), m = pic.get(i), t = g('loai thiet bi');
    out.push({ id: Date.now() + '-g' + Math.random().toString(36).slice(2, 9), at: d ? Math.round(d.getTime() + d.getTimezoneOffset() * 60000) : Date.now(), unit: unit.get(plain(short(u))) || u, type: TYPES.includes(t) ? t : 'Khác', serial, model: g('hang, model'), user: g('nguoi su dung, phong'), note: g('ghi chu'), who: g('nguoi chup') || w0, via: how.split(',')[0] || 'Nhập tay', check: !serial || /cần xem lại/.test(how), photo: m && m.buffer ? `data:image/${m.extension};base64,` + toB64(new Uint8Array(m.buffer)) : '' });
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
      if (o) { same++; if (r.serial && o.unit !== r.unit) moved.push(`${r.serial}: ${short(o.unit)} / ${short(r.unit)}`); if (r.serial) { const m = fuse(o, r); if (m) { have.set(r.serial, m); const i = add.indexOf(o); if (i >= 0) add[i] = m; else upd.set(m.id, m); } } return; }
      add.push(r); r.serial ? have.set(r.serial, r) : blank.push(r);
    });
  }
  const s = [`Có ${add.length} máy mới, ${same} máy trùng seri sẽ gộp vào dòng có sẵn.`]; if (moved.length) s.push(`\nTrùng seri nhưng khác đơn vị, cần kiểm tra:\n${moved.slice(0, 8).join('\n')}${moved.length > 8 ? `\nvà ${moved.length - 8} máy nữa` : ''}`); if (bad.length) s.push(`\nKhông đọc được: ${bad.join(', ')}. Cần tệp do Chụp Seri Lào Cai xuất ra.`);
  $('toast').classList.remove('on'); if (!add.length && !upd.size) { await ask(s.join('\n'), 'Đã hiểu', 'Đóng'); return; }
  if (!await ask(s.join('\n'), add.length ? `Gộp ${add.length} máy vào danh sách` : `Bổ sung thông tin cho ${upd.size} máy`)) return;
  try { await tx('rec', 'readwrite', st => { add.forEach(r => st.put(r)); upd.forEach(r => st.put(r)); }); } catch (e) { return toast('Không lưu được, bộ nhớ máy có thể đã đầy'); }
  S.recs = S.recs.map(r => upd.get(r.id) || r); S.recs.push(...add); const n = [...warnings(S.recs).values()].filter(x => !x.bad).length; S.chk = ''; render(); toast(`Đã thêm ${add.length} máy${upd.size ? `, bổ sung ${upd.size} máy` : ''}${n ? `. Có ${n} máy seri gần giống nhau, xem mục Trùng` : ''}`);
}
async function webShare(share, u8, name) { // bản web: mở bảng chia sẻ của máy, không có thì tải tệp về
  if (!share || !navigator.canShare) return false;
  const f = new File([u8], name, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }); if (!navigator.canShare({ files: [f] })) return false;
  try { await navigator.share({ files: [f] }); return true; } catch (e) { return e.name === 'AbortError'; }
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
async function sendFile(u8, name) { if (A) { native(u8, name); const r = A.finish(true); if (r.startsWith('LOI:')) throw new Error(r.slice(4)); } else if (!await webShare(true, u8, name)) download(u8, name); }
async function exportXlsx(share) {
  const bs = ['expSend', 'expSave', 'expFiles', 'expX'].map($); bs.forEach(b => b.disabled = true); $('expInfo').textContent = 'Đang tạo tệp…'; let saved = '';
  try {
    const name = fileName(), D = exportRows(), u8 = await workbook($('expPic').checked, D); let r = '';
    if (share) await sendFile(u8, name);
    else { if (A) { native(u8, name); r = A.finish(false); if (r.startsWith('LOI:')) throw new Error(r.slice(4)); } else download(u8, name); if (r !== 'CHO') saved = A ? 'Đã lưu vào ' + r : 'Đã tải tệp ' + name; }
    if (share || saved) try { await keepFile(name, u8, D.length); } catch (e) { console.warn(e); }
    $('exp').hidden = true; bs.forEach(b => b.disabled = false);
    if (saved && await ask(saved, 'Mở tệp', 'Đóng')) await viewFile(u8, name);
  } catch (e) { console.warn(e); toast('Không xuất được: ' + e.message); info(); }
  bs.forEach(b => b.disabled = false);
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
const idle = () => ['cam', 'form', 'pick', 'exp', 'ask', 'files', 'view'].every(x => $(x).hidden);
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
$('bUpd').onclick = () => checkUpd(true); $('bUpd').hidden = !(A && A.checkUpdate); $('ver').textContent = A && A.version ? 'Phiên bản ' + A.version() : '';
window.goBack = () => { if (!$('ask').hidden) { askEnd && askEnd(false); return true; } if (!$('exp').hidden) { if (!$('expX').disabled) $('exp').hidden = true; return true; } if (!$('pick').hidden) { $('pick').hidden = true; return true; } if (!$('view').hidden) { closeView(); return true; } if (!$('files').hidden) { $('files').hidden = true; return true; } if (!$('cam').hidden) { closeCam(); return true; } if (!$('form').hidden) { leave(); return true; } if (S.view !== 'vChup') { go('vChup'); return true; } return false; };
const leave = async () => { if (F && !F.rec && $('iSerial').value && !await ask('Bỏ máy này, không lưu?', 'Bỏ')) return; closeForm(); };
let camBack = false; // đang chụp mà chuyển ứng dụng: tắt camera cho đỡ pin, quay lại thì tự mở tiếp
window.appPaused = () => { if (stream) { closeCam(); camBack = true; } }; // hộp xin quyền camera cũng gây tạm dừng, lúc đó chưa có stream
document.querySelectorAll('nav button').forEach(b => b.onclick = () => go(b.dataset.v));
$('bUnit').onclick = () => pickUnit(setUnit); $('bAuto').onclick = () => openCam('auto');
document.querySelectorAll('#modes button').forEach(b => b.onclick = () => setMode(b.dataset.m)); $('camZ').onclick = () => setZoom(zoom >= 3 ? 1 : zoom + 1); $('camType').onchange = e => { S.type = e.target.value; kv('type', S.type); render(); };
$('expWho').oninput = e => { S.who = e.target.value.trim().replace(/\s+/g, ' '); kv('who', S.who); $('expName').textContent = 'Tên tệp: ' + fileName(); }; $('savedX').onclick = undoAuto; $('undoB').onclick = undrop; $('camUnit').onclick = () => pickUnit(u => { setUnit(u); if (Q) Q.L = label(); camUnit(); }); $('bHand').onclick = () => S.unit ? openForm({}) : pickUnit(u => { setUnit(u); openForm({}); });
['fCam', 'fImg'].forEach(i => { $(i).onclick = e => { if (!S.unit) { e.preventDefault(); pickUnit(setUnit); toast('Chọn đơn vị trước'); } }; $(i).onchange = e => { const f = e.target.files[0]; e.target.value = ''; fromFile(f); }; });
$('expOnly').onchange = info; $('expFiles').onclick = openFiles; $('flX').onclick = () => { $('files').hidden = true; }; $('vwX').onclick = closeView; $('fOpen').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) viewFile(new Uint8Array(await f.arrayBuffer()), f.name); };
$('vwSend').onclick = () => sendFile(V.u8, V.name).catch(e => toast('Không gửi được: ' + e.message)); $('vwOpen').onclick = () => { try { if (!A) return download(V.u8, V.name); if (!A.openIt) return toast('Cần cập nhật ứng dụng'); native(V.u8, /\.xlsx$/i.test(V.name) ? V.name : V.name + '.xlsx'); const e = A.openIt(); if (e) toast('Không mở được: ' + e); } catch (e) { toast('Không mở được: ' + e.message); } };
$('bBlank').onclick = async () => { const L = S.recs.filter(junk); if (!L.length || !await ask(`Xóa ${L.length} ảnh không có số seri? Không lấy lại được.`, 'Xóa')) return; try { await tx('rec', 'readwrite', s => { L.forEach(r => s.delete(r.id)); }); } catch (e) { return toast('Không xóa được'); } S.recs = S.recs.filter(r => !L.includes(r)); render(); toast(`Đã xóa ${L.length} ảnh`); };
$('bFuse').onclick = fuseAll; $('tBoot').onchange = e => { S.boot = e.target.checked; kv('boot', S.boot); toast(S.boot ? 'Lần sau mở ứng dụng sẽ vào camera ngay' : 'Đã tắt'); };
$('fMerge').onchange = e => { const f = [...e.target.files]; e.target.value = ''; mergeFiles(f); };
$('fXls').onchange = e => { const f = e.target.files[0]; e.target.value = ''; importUnits(f); };
$('bDef').onclick = async () => { S.units = await (await fetch('units.json')).json(); S.custom = false; await tx('kv', 'readwrite', s => s.delete('units')); if (!S.units.includes(S.unit)) S.unit = ''; render(); };
$('camX').onclick = closeCam; $('camLast').onclick = () => { closeCam(); go('vMay'); }; $('bAll').onclick = () => go('vMay'); $('bNeed').onclick = () => { S.chk = $('bNeed').dataset.k; go('vMay'); }; $('fPic').onclick = () => $('fPic').classList.toggle('big');
addEventListener('resize', layoutCam); $('vid').addEventListener('resize', layoutCam); $('camGo').onclick = () => take(); $('camT').onclick = () => { torch = !torch; $('camT').classList.toggle('on', torch); stream && stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch }] }).catch(() => toast('Không bật được đèn')); };
$('fX').onclick = leave; $('fSave').onclick = () => save(false); $('fNext').onclick = () => save(true); $('fUnit').onclick = () => pickUnit(u => { F.unit = u; $('fUnit').textContent = cap(short(u)); draft(); if (!F.rec) setUnit(u); });
$('fDel').onclick = async () => { const r = F.rec; if (!r || !await ask(`Xóa máy ${r.serial || 'chưa có seri'}?`, 'Xóa')) return; if (await drop(r)) closeForm(); };
['iType', 'iModel', 'iUser', 'iNote'].forEach(k => { $(k).oninput = draft; $(k).onchange = draft; }); $('iSerial').oninput = () => { F.touched = true; F.via = 'Nhập tay'; check(); }; $('pX').onclick = () => { $('pick').hidden = true; };
$('qPick').oninput = drawPick; $('qMay').oninput = () => { shown = 100; render(); }; $('qDv').oninput = render;
$('bExcel').onclick = () => { $('toast').classList.remove('on'); info(); $('exp').hidden = false; }; $('expX').onclick = () => { $('exp').hidden = true; }; $('expSend').onclick = () => exportXlsx(true); $('expSave').onclick = () => exportXlsx(false);
TYPES.forEach(t => { $('iType').append(new Option(t, t)); $('camType').append(new Option(t, t)); });
(async () => {
  try {
    await open(); const own = await kv('units'); S.custom = !!own; S.units = own || await (await fetch('units.json')).json();
    S.recs = await tx('rec', 'readonly', s => s.getAll()); S.unit = await kv('unit') || ''; S.type = await kv('type') || S.type; S.who = await kv('who') || ''; if (!S.units.includes(S.unit)) S.unit = '';
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  } catch (e) { console.warn(e); toast('Không mở được bộ nhớ ứng dụng'); }
  S.boot = !!await kv('boot').catch(() => false); $('tBoot').checked = S.boot; render(); if (!await restoreDraft() && S.boot && S.unit) openCam('auto');
  // Cách đọc vừa cải tiến: đọc lại một lần các ảnh cũ chưa có seri, trùng thì tự gộp
  if (await kv('docLai').catch(() => 2) !== 2) { S.recs = S.recs.map(r => !r.serial && r.photo && !r.wait ? Object.assign({}, r, { wait: true }) : r); if (S.recs.some(r => r.wait)) { render(); toast('Đang đọc lại các ảnh chưa có seri'); readQueue().then(() => kv('docLai', 2)); } else kv('docLai', 2); }
  else if (S.recs.some(r => r.wait)) readQueue(); setTimeout(checkUpd, 2500); initZx().catch(e => console.warn(e)); setTimeout(() => ocr().catch(e => console.warn(e)), 1500);
})();
