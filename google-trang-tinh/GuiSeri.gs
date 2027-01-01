/**
 * Chụp Seri Lào Cai: nhận danh sách máy và ảnh số seri từ ứng dụng, ghi vào trang "Danh sách máy".
 * Tác giả: Mr.Dũng - Phòng CĐS-CY, VPTU Lào Cai
 * Mã gửi đặt trong Google Trang tính: Chụp Seri > Đặt mã gửi. Chỉ lưu dạng băm, không nằm trong tệp này.
 * @OnlyCurrentDoc
 */
const TRANG = 'Danh sách máy', DAU = 4, COT = 12, COT_ANH = 13, TEN_ANH = 'Ảnh số seri', RONG = 300, CAO = 56, LOAI = ['Máy tính để bàn', 'Laptop', 'Màn hình', 'Máy in', 'Máy scan', 'Switch', 'Khác'];

function onOpen() { SpreadsheetApp.getUi().createMenu('Chụp Seri').addItem('Đặt mã gửi', 'datMaGui').addToUi(); }

function datMaGui() {
  const ui = SpreadsheetApp.getUi(), r = ui.prompt('Đặt mã gửi', 'Nhập mã từ 8 ký tự trở lên. Người chụp nhập đúng mã này trong ứng dụng mới gửi được dữ liệu.', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const ma = r.getResponseText().trim(); if (ma.length < 8) return ui.alert('Mã cần ít nhất 8 ký tự. Chưa thay đổi gì.');
  const muoi = Utilities.getUuid(); PropertiesService.getScriptProperties().setProperties({ muoi: muoi, bam: bam_(muoi, ma) }); CacheService.getScriptCache().remove('sai');
  ui.alert('Đã đặt mã gửi.');
}

function bam_(muoi, ma) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, muoi + '|' + ma, Utilities.Charset.UTF_8)); }
function tra_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return tra_({ ok: true, ten: 'Chụp Seri Lào Cai', ban: 4 }); }

function doPost(e) {
  const khoa = LockService.getScriptLock();
  try {
    const d = JSON.parse(e.postData.contents), P = PropertiesService.getScriptProperties(), C = CacheService.getScriptCache(), bam = P.getProperty('bam'), sai = +(C.get('sai') || 0);
    if (!bam) return tra_({ ok: false, loi: 'chua-dat-ma' });
    if (sai >= 30) return tra_({ ok: false, loi: 'tam-khoa' });
    if (bam_(P.getProperty('muoi'), String(d.ma || '')) !== bam) { C.put('sai', String(sai + 1), 600); return tra_({ ok: false, loi: 'sai-ma' }); }
    if (d.thu) return tra_({ ok: true });
    if (d.tienDo) return tra_({ ok: true, tienDo: tienDo_() });
    const xoa = Array.isArray(d.xoa) ? d.xoa.map(String) : [], anh = Array.isArray(d.anh) ? d.anh : [];
    if (!Array.isArray(d.may) || d.may.length > 300 || xoa.length > 300 || anh.length > 20) return tra_({ ok: false, loi: 'du-lieu' });
    if (!khoa.tryLock(25000)) return tra_({ ok: false, loi: 'ban' });
    if (anh.length) { const k = anh_(anh); SpreadsheetApp.flush(); return tra_(k); }
    const nx = xoa_(xoa), k = ghi_(d.may); k.xoa = nx; k.nhanAnh = 1; k.loai = LOAI; SpreadsheetApp.flush(); return tra_(k);
  } catch (err) { console.error(err); return tra_({ ok: false, loi: 'loi', chiTiet: String(err.message || err).slice(0, 200) }); } finally { khoa.releaseLock(); }
}

// Chữ bắt đầu bằng = + - @ hoặc dấu nháy được giữ là chữ, không thành công thức
function chu_(v, n) { v = String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); return /^[=+\-@']/.test(v) ? "'" + v : v; }
function tron_(v) { return String(v == null ? '' : v).replace(/^'/, '').trim().toUpperCase(); }

// Tên đơn vị ghi trên bảng có chữ Đảng ủy ở đầu; ban, văn phòng, trường, báo giữ nguyên. Ứng dụng bản nào gửi lên cũng ra cùng một tên
function donVi_(v) {
  v = String(v == null ? '' : v).trim(); if (/^(Xã|Phường) /.test(v)) return 'Đảng ủy ' + v.charAt(0).toLowerCase() + v.slice(1); if (/^Các cơ quan Đảng/.test(v)) return 'Đảng ủy c' + v.slice(1);
  return /^(Công an|Bộ Chỉ huy Quân sự|Ủy ban nhân dân|Hội đồng nhân dân|Mặt trận Tổ quốc)/.test(v) ? 'Đảng ủy ' + v : v;
}

// Tiến độ của từng đơn vị lấy từ trang Đối chiếu phân bổ: dv là [tên, số phân bổ từng loại, số đã chụp từng loại]. Chỉ trả về khi đúng mã gửi
function tienDo_() {
  const ws = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Đối chiếu phân bổ'); if (!ws || ws.getLastRow() < 7) return null;
  const V = ws.getRange(4, 1, ws.getLastRow() - 3, 18).getValues(), cot = []; V[0].forEach((t, i) => { if (LOAI.includes(t)) cot.push(i); });
  return { loai: cot.map(i => V[0][i]), dv: V.slice(3).filter(r => r[1]).map(r => [r[1], cot.map(i => +r[i] || 0), cot.map(i => +r[i + 1] || 0)]) };
}

// Máy đã xóa hoặc đã gộp trên điện thoại: chỉ xóa đúng dòng mang mã của máy đó, dòng nhập tay không bao giờ bị xóa
function xoa_(ds) {
  const ws = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TRANG); if (!ds.length || !ws || ws.getMaxColumns() < COT || ws.getLastRow() < DAU) return 0;
  const can = {}; ds.forEach(x => { if (/^[\w-]{6,60}$/.test(x)) can[x] = 1; }); const ma = ws.getRange(DAU, COT, ws.getLastRow() - DAU + 1, 1).getValues(); let n = 0;
  for (let i = ma.length - 1; i >= 0; i--) if (can[String(ma[i][0])] === 1) { ws.deleteRow(DAU + i); n++; }
  return n;
}

function ghi_(may) {
  const ws = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TRANG); if (!ws) throw new Error('Không thấy trang ' + TRANG);
  if (ws.getMaxColumns() < COT) ws.insertColumnsAfter(ws.getMaxColumns(), COT - ws.getMaxColumns());
  if (ws.getRange(DAU - 1, COT).getValue() !== 'Mã dòng') { ws.getRange(DAU - 1, COT).setValue('Mã dòng'); ws.hideColumns(COT); }
  // Dòng cuối tính theo cột đơn vị và seri, để dòng chỉ có định dạng không bị tính
  let cu = ws.getLastRow() >= DAU ? ws.getRange(DAU, 1, ws.getLastRow() - DAU + 1, COT).getValues() : [], n = cu.length;
  while (n && !cu[n - 1][1] && !cu[n - 1][4] && !cu[n - 1][11]) n--; cu = cu.slice(0, n);
  const theoMa = {}, theoSo = {}, moi = []; let sua = 0, bo = 0;
  cu.forEach((r, i) => { if (r[11]) theoMa[r[11]] = i; else if (r[4]) theoSo[[donVi_(r[1]), r[2], tron_(r[4])].join('|')] = i; });
  may.forEach(m => {
    const ma = String(m.id || ''), seri = chu_(m.seri, 60), luc = new Date(+m.luc);
    if (!/^[\w-]{6,60}$/.test(ma) || !seri || !m.donVi || !LOAI.includes(m.loai) || isNaN(luc)) { bo++; return; }
    const r = [chu_(donVi_(m.donVi), 120), m.loai, chu_(m.model, 120), seri, chu_(m.nguoiDung, 120), chu_(m.ghiChu, 300), chu_(m.cachDoc, 60), luc, chu_(m.nguoiChup, 80), '', ma];
    // Đã có đúng mã dòng, hoặc dòng dán tay cùng đơn vị, loại máy, số seri: cập nhật tại chỗ
    const kk = [donVi_(m.donVi), m.loai, tron_(seri)].join('|'); let i = theoMa[ma]; if (i === undefined && theoSo[kk] !== undefined) { i = theoSo[kk]; delete theoSo[kk]; }
    if (i === undefined) { theoMa[ma] = n + moi.length; moi.push(r); } else if (i >= n) moi[i - n] = r; else { theoMa[ma] = i; dang_(ws, DAU + i, 1).setValues([r]); sua++; }
  });
  if (moi.length) {
    const can = DAU + n + moi.length - 1; if (can > ws.getMaxRows()) ws.insertRowsAfter(ws.getMaxRows(), can - ws.getMaxRows() + 200);
    dang_(ws, DAU + n, moi.length).setValues(moi);
  }
  // Đánh lại số thứ tự và cảnh báo trùng cho cả danh sách
  const tong = n + moi.length;
  if (tong) {
    const so = ws.getRange(DAU, 5, tong, 1).getValues().map(r => tron_(r[0])), dau = {}, dem = {}; so.forEach((s, i) => { if (s) { dem[s] = (dem[s] || 0) + 1; if (!(s in dau)) dau[s] = i; } });
    ws.getRange(DAU, 1, tong, 1).setValues(so.map((s, i) => [i + 1]));
    ws.getRange(DAU, 11, tong, 1).setValues(so.map((s, i) => [!s || dem[s] < 2 ? '' : 'Trùng dòng TT ' + (dau[s] === i ? so.indexOf(s, i + 1) + 1 : dau[s] + 1)]));
  }
  return { ok: true, them: moi.length, sua: sua, bo: bo, tong: tong, moi: moi.map(r => r[10]) };
}

// Ảnh số seri nằm ngay trong ô của cột Ảnh, đúng dòng mang mã của máy; xóa hay sắp xếp dòng thì ảnh đi theo. du: ảnh JPEG dạng base64, r và c: cỡ ảnh
function anh_(ds) {
  const ws = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TRANG); if (!ws) throw new Error('Không thấy trang ' + TRANG);
  if (ws.getMaxColumns() < COT_ANH) { ws.insertColumnsAfter(ws.getMaxColumns(), COT_ANH - ws.getMaxColumns()); ws.setColumnWidth(COT_ANH, RONG); }
  if (!ws.getRange(DAU - 1, COT_ANH).getValue()) ws.getRange(DAU - 1, COT_ANH).setValue(TEN_ANH);
  const so = ws.getLastRow() - DAU + 1, dong = {}, thieu = [], hong = []; let dat = 0, loi = '';
  if (so > 0) ws.getRange(DAU, COT, so, 1).getValues().forEach((r, i) => { if (r[0]) dong['m' + r[0]] = DAU + i; });
  ds.forEach(a => {
    const id = String(a.id || ''), du = String(a.du || ''), d = dong['m' + id];
    if (!d) { thieu.push(id); return; }
    if (du.length > 500000 || !/^\/9j\/[A-Za-z0-9+\/]+=*$/.test(du)) { hong.push(id); return; }
    try {
      ws.getRange(d, COT_ANH).setValue(SpreadsheetApp.newCellImage().setSourceUrl('data:image/jpeg;base64,' + du).build());
      const cao = Math.max(CAO, Math.min(140, Math.round(RONG * (+a.c || 0) / (+a.r || 1)) + 6)); if (ws.getRowHeight(d) < cao) ws.setRowHeight(d, cao); dat++;
    } catch (e) { console.error(e); loi = String(e.message || e).slice(0, 200); hong.push(id); }
  });
  return { ok: true, anh: dat, thieu: thieu, hong: hong, chiTiet: loi, nhanAnh: 1 };
}
// Trang bị chuyển sang dạng Bảng thì Google không cho đặt định dạng số, bỏ qua để vẫn ghi được
function dang_(ws, dong, so) { try { ws.getRange(dong, 5, so, 1).setNumberFormat('@'); ws.getRange(dong, 9, so, 1).setNumberFormat('dd/mm/yyyy hh:mm'); } catch (e) { console.warn(e); } return ws.getRange(dong, 2, so, 11); }
