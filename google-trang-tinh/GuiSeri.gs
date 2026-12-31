/**
 * Chụp Seri Lào Cai: nhận danh sách máy từ ứng dụng, ghi vào trang "Danh sách máy".
 * Tác giả: Mr.Dũng - Phòng CĐS-CY, VPTU Lào Cai
 * Mã gửi đặt trong Google Trang tính: Chụp Seri > Đặt mã gửi. Chỉ lưu dạng băm, không nằm trong tệp này.
 * @OnlyCurrentDoc
 */
const TRANG = 'Danh sách máy', DAU = 4, COT = 12, LOAI = ['Máy tính để bàn', 'Laptop', 'Màn hình', 'Máy in', 'Máy scan', 'Khác'];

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
function doGet() { return tra_({ ok: true, ten: 'Chụp Seri Lào Cai', ban: 2 }); }

function doPost(e) {
  const khoa = LockService.getScriptLock();
  try {
    const d = JSON.parse(e.postData.contents), P = PropertiesService.getScriptProperties(), C = CacheService.getScriptCache(), bam = P.getProperty('bam'), sai = +(C.get('sai') || 0);
    if (!bam) return tra_({ ok: false, loi: 'chua-dat-ma' });
    if (sai >= 30) return tra_({ ok: false, loi: 'tam-khoa' });
    if (bam_(P.getProperty('muoi'), String(d.ma || '')) !== bam) { C.put('sai', String(sai + 1), 600); return tra_({ ok: false, loi: 'sai-ma' }); }
    if (d.thu) return tra_({ ok: true });
    const xoa = Array.isArray(d.xoa) ? d.xoa.map(String) : [];
    if (!Array.isArray(d.may) || d.may.length > 300 || xoa.length > 300) return tra_({ ok: false, loi: 'du-lieu' });
    if (!khoa.tryLock(25000)) return tra_({ ok: false, loi: 'ban' });
    const nx = xoa_(xoa), k = ghi_(d.may); k.xoa = nx; SpreadsheetApp.flush(); return tra_(k);
  } catch (err) { console.error(err); return tra_({ ok: false, loi: 'loi', chiTiet: String(err.message || err).slice(0, 200) }); } finally { khoa.releaseLock(); }
}

// Chữ bắt đầu bằng = + - @ hoặc dấu nháy được giữ là chữ, không thành công thức
function chu_(v, n) { v = String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); return /^[=+\-@']/.test(v) ? "'" + v : v; }
function tron_(v) { return String(v == null ? '' : v).replace(/^'/, '').trim().toUpperCase(); }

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
  cu.forEach((r, i) => { if (r[11]) theoMa[r[11]] = i; else if (r[4]) theoSo[[r[1], r[2], tron_(r[4])].join('|')] = i; });
  may.forEach(m => {
    const ma = String(m.id || ''), seri = chu_(m.seri, 60), luc = new Date(+m.luc);
    if (!/^[\w-]{6,60}$/.test(ma) || !seri || !m.donVi || !LOAI.includes(m.loai) || isNaN(luc)) { bo++; return; }
    const r = [chu_(m.donVi, 120), m.loai, chu_(m.model, 120), seri, chu_(m.nguoiDung, 120), chu_(m.ghiChu, 300), chu_(m.cachDoc, 60), luc, chu_(m.nguoiChup, 80), '', ma];
    // Đã có đúng mã dòng, hoặc dòng dán tay cùng đơn vị, loại máy, số seri: cập nhật tại chỗ
    const kk = [m.donVi, m.loai, tron_(seri)].join('|'); let i = theoMa[ma]; if (i === undefined && theoSo[kk] !== undefined) { i = theoSo[kk]; delete theoSo[kk]; }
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
  return { ok: true, them: moi.length, sua: sua, bo: bo, tong: tong };
}
// Trang bị chuyển sang dạng Bảng thì Google không cho đặt định dạng số, bỏ qua để vẫn ghi được
function dang_(ws, dong, so) { try { ws.getRange(dong, 5, so, 1).setNumberFormat('@'); ws.getRange(dong, 9, so, 1).setNumberFormat('dd/mm/yyyy hh:mm'); } catch (e) { console.warn(e); } return ws.getRange(dong, 2, so, 11); }
