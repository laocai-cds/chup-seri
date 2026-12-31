/* Tìm số seri trong chữ đọc được trên tem. */
(function (g) {
  const KEY = /(?:\bSER[.,:]{0,2}\s?N[O0º°Q][.,:]?(?![A-Z0-9])|\bS\s?[\/\\|]\s?N\b|\bSN\b|\bSSN\b|\bSER[I1L|][A4][L1I|](?:[\s.\-]*(?:NUM[B8]ER|NUM|NO|N[°º]))?\b|\bSERVICE\s*TAG\b|\bSỐ\s*(?:SERI|MÁY)\b)/i;
  const NOT = /(?:\bP\s?[\/\\|]\s?N\b|\bPN\b|\bPART\b|\bPROD(?:UCT)?\b|\bMODEL\b|\bMAC\b|\bMTM\b|\bTYPE\b|\bREV\b|\bFCC\b|\bUUID\b|\bIMEI\b|\bINPUT\b|\bOUTPUT\b|\bEXPRESS\b|\bREG\b|\bDATE\b|\bBATCH\b|\bC[AO]{0,2}DE\b|\bHOTLINE\b|\bISO\b|\bPAR?T\s*N)/i;
  const MAC = /^(?:[0-9A-F]{2}[:-]?){5}[0-9A-F]{2}$/i;
  // Nhãn đúng nghĩa số seri: Serial Number, Serial No, S/N. Chịu được vài chữ đọc nhầm
  const SER = /(?:\bSER[.,:]{0,2}\s?N[O0º°Q][.,:]?(?![A-Z0-9])|\bSER[I1L|][A4][L1I|](?:[\s.\-]*(?:NUM[B8]ER|NUM|NO|N[°º]))?\b|\bS\s?[\/\\|]\s?N\b|\bSN\b|\bSSN\b|\bSỐ\s*SERI\b)/i;
  // Điều kiện chụp: only = chỉ lấy số có dòng Serial Number; pre = các đầu số được lấy, ví dụ ['A0081', 'E816']; để trống là lấy mọi đầu số
  // Phần đầu đã biết trước thì các chữ nhìn giống nhau coi là một: 0 với O, D, C; 8 với B...
  const LOOK = ['0OQDCGU', '1ILTJ', '8BS3', '5S', '2Z', '6G', '4A'], same = (a, b) => a === b || !/\d\d/.test(a + b) && LOOK.some(g => g.includes(a) && g.includes(b));
  const starts = (v, pre) => v.length > pre.length && [...pre].every((c, i) => same(v[i], c)) && [...pre].filter((c, i) => v[i] !== c).length <= Math.max(1, pre.length - 2);
  // Phần đầu dạng một hai chữ cái rồi toàn số (A0081) thì phần sau cũng là số: O, D, C, Q là số 0, I và L là số 1, B là số 8...
  const DIG = { O: '0', Q: '0', D: '0', C: '0', U: '0', I: '1', L: '1', T: '1', J: '1', Z: '2', A: '4', S: '5', G: '6', B: '8' };
  const digits = (t, pre) => { const u = t.replace(/[A-Z]/g, c => DIG[c] || c); return /^[A-Z]{0,2}\d{3,}$/.test(pre) && /^\d+$/.test(u) ? u : t; };
  // Khớp số với phần đầu bắt buộc. Hai số 0 liền nhau hay bị đếm thừa hoặc thiếu một số: sửa lại nhưng đánh dấu để đọc lại cho chắc
  function fit(v, pre) {
    if (starts(v, pre)) return { v: pre + digits(v.slice(pre.length), pre) }; const p = pre.match(/^([A-Z]{0,2})(0{2,})(\d+)$/); if (!p) return null;
    const m = v.match(new RegExp('^(.{' + p[1].length + '})([0OQDCU]{1,5})(.+)$')); if (!m || [...p[1]].some((c, i) => !same(m[1][i], c)) || Math.abs(m[2].length - p[2].length) !== 1 || m[3].length <= p[3].length || [...p[3]].some((c, i) => !same(m[3][i], c))) return null;
    return { v: pre + digits(m[3].slice(p[3].length), pre), doan: true };
  }
  const rule = { only: true, pre: [] };
  // Chữ c đọc ra, chữ d là phương án thứ hai: hai chữ đó có phải cùng một số không, khi biết chỗ này chỉ có số
  const cung = (c, d) => { c = c.toUpperCase(); d = d.toUpperCase(); return c === d || (DIG[c] || c) === (DIG[d] || d); };
  const toanSo = pre => /^[A-Z]{0,2}\d{3,}$/.test(pre || '');
  // Các đầu số người dùng nhập, cách nhau bằng dấu phẩy. Gõ nhầm dấu khác cũng được: mọi dấu trừ - và / đều coi là ngăn cách.
  // Quên dấu phẩy sau A0081 thì tự tách: sau A0081 chỉ có chữ số, nên chữ cái tiếp theo là đầu số khác
  const list = t => [...new Set(String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'D').toUpperCase().replace(/(^|[^A-Z0-9\-\/])(A\d{4})(?=[A-Z])/g, '$1$2,').split(/[^A-Z0-9\-\/]+/).map(x => clean(x).slice(0, 16)).filter(Boolean))].slice(0, 30);
  // Số có đúng một trong các đầu số không. Đúng từng chữ thì lấy ngay; đọc nhầm chữ giống nhau thì chỉ nhận khi không lẫn giữa hai đầu số
  function match(v) {
    const L = (Array.isArray(rule.pre) ? rule.pre : list(rule.pre)).slice().sort((a, b) => b.length - a.length), p = L.find(x => v.startsWith(x) && (v.length > x.length || x.length >= 6)); if (p) return { v: p + digits(v.slice(p.length), p), pre: p, dung: true };
    const M = L.map(x => Object.assign({ pre: x }, fit(v, x))).filter(x => x.v), k = M.filter(x => !x.doan), U = k.length ? k : M; return U.length && U.every(x => x.v === U[0].v) ? U[0] : null;
  }
  const clean = s => String(s || '').toUpperCase().replace(/[^A-Z0-9\-\/.]/g, '').replace(/^[\-\/.]+|[\-\/.]+$/g, '');
  const fold = s => clean(s).replace(/[OQD]/g, '0').replace(/[IL]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2').replace(/G/g, '6');
  const token = (s, sn) => { const m = String(s).toUpperCase().match(/[A-Z0-9](?:[A-Z0-9\-\/.]{3,28})[A-Z0-9]/g) || []; return m.filter(t => /\d/.test(t) && !(MAC.test(t) && (!sn || /[:-]/.test(t)))); };

  // Dãy gần như toàn số: chữ O giữa các số chính là số 0 (nhiều kiểu chữ in hai ký tự này giống hệt nhau)
  const zero = v => /^[A-NP-Z]?[\dO]{5,}$/.test(v) && v.replace(/\D/g, '').length >= 4 ? v[0] + v.slice(1).replace(/O/g, '0') : v;
  const alone = l => !NOT.test(l) && !KEY.test(l) && /^[^A-Z0-9]*[A-Z0-9][A-Z0-9\-]{4,23}[^A-Z0-9]*$/i.test(l) && (l.match(/\d/g) || []).length >= 2;
  function fromText(text) {
    const out = [], L = String(text || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    L.forEach((l, i) => {
      const k = l.match(KEY);
      if (k) {
        let rest = l.slice(k.index + k[0].length).replace(/^\s*(?:\(S\)|[:.#=\-\s])+/i, '');
        const stop = rest.search(NOT); if (stop >= 0) rest = rest.slice(0, stop);
        let t = token(rest, 1)[0];
        // Số ở dòng dưới: dòng đó phải chỉ có một dãy, không phải ngày tháng hay câu chữ
        if (!t && L[i + 1] && alone(L[i + 1])) t = token(L[i + 1], 1)[0];
        if (t) out.push({ v: zero(clean(t)), raw: clean(t), s: 90, src: 'Chữ sau S/N', ser: SER.test(k[0]) });
      } else if (!NOT.test(l)) token(l).forEach(t => {
        t = clean(t);
        if (/^[\d.\-\/]+(?:VAC|VDC|V|HZ|W|KW|MA|A|KG|MM|CM)$|\dV.{0,8}HZ$|^[\d.\-\/]+HZ/.test(t)) return; // thông số điện, kích thước
        if (t.length >= 7 && t.length <= 24 && (/[A-Z]/.test(t) || t.length >= 9) && !/^\d+(?:[.\-\/]\d+)+$/.test(t)) out.push({ v: t, s: /[A-Z]/.test(t) ? 25 : 12, src: 'Chữ trên tem' });
      });
    });
    return out;
  }
  // Dãy 12, 13 số dưới mã vạch bán hàng là mã sản phẩm, máy nào cùng loại cũng giống nhau: không lấy, không gợi ý. Trừ khi khớp đầu số người dùng đã nhập
  // Vạch biên của mã vạch hay bị đọc thêm thành 1, I, J, L, T nên bỏ các chữ đó ra rồi mới xét
  const ean = d => {
    if (rule.pre.length && match(d)) return false; const s = d.replace(/[IJLT]/g, ''), dung = x => [...x].reverse().reduce((t, c, i) => t + c * (i % 2 ? 3 : 1), 0) % 10 === 0;
    return /^\d{13}$/.test(s) || (/^\d{12}$/.test(s) && (s !== d || dung(s))) || (/^\d{14}$/.test(s) && (s !== d || [...s].some((c, i) => c === '1' && dung(s.slice(0, i) + s.slice(i + 1)))));
  };
  // Số điện thoại, tổng đài in trên tem bảo hành: chỉ để gợi ý, không tự chụp
  const tel = v => /^(?:1[89]00\d{4,6}|0[235789]\d{8}|02\d{9}|84[235789]\d{8})$/.test(v);
  const phone = v => { v = v.replace(/[\-.]/g, ''); return tel(v) || (v.replace(/\D/g, '').length >= 7 && tel(v.replace(/[A-Z]/g, c => DIG[c] || c))); }; // đọc nhầm một hai chữ vẫn nhận ra
  // Các dãy số trên một dòng chữ, kèm tên nhãn đứng trước nó, để người dùng chọn. bare: nhãn đứng một mình, số nằm chỗ khác
  const TEN = [[SER, 'Serial Number'], [/\bSERVICE\s*TAG\b/i, 'Service Tag'], [/\bP\s?[\/\\|]\s?N\b|\bPN\b|\bPA?R?T\s*N\w+|\bPART\b/i, 'Part Number'], [/\bC[AO]{0,2}DE\b/i, 'Code'], [/\bMODEL\b|\bMTM\b/i, 'Model'], [/\bIMEI\b/i, 'IMEI'], [/\bHOTL[I1L]NE\b|\bTEL\b|\bPHONE\b|\bMAC\b|\bINPUT\b|\bOUTPUT\b|\bISO\b|\bDATE\b|\bEXPRESS\b|\bFCC\b/i, '-']];
  const plainNum = v => { const d = v.replace(/\D/g, '').length; return v.length >= 5 && v.length <= 24 && d >= 2 && !/^\d+(?:[.,]\d+)?(?:[GTMK]B|[GMK]?HZ|WH?|VAC|VDC|V|M?AH?|KG|MM|CM|DPI|RPM)$/.test(v) && !/\dV.{0,8}HZ$/.test(v) && !/^[I1L][3579]-?\d{3,5}[A-Z]*$/.test(v) && !/^\d{1,2}[\/.\-]\d{4}[\-.]?$/.test(v) && !/^\d{1,4}[\/.\-]\d{1,2}[\/.\-]\d{1,4}$/.test(v) && !/^(?:19|20)\d\d[\/.\-]\d{1,2}$/.test(v) && !/(?:19|20)\d\d[\/.\-]\d{1,2}[\/.\-]\d{1,2}$|^REV[.\-]/.test(v) && !/^ISO|^DDR|^PSU|^LED|^SSD|^HDD|^RAM|^WIN|[0-9O]GB$|[0-9O]TB$|GHZ$|PRO$/.test(v) && !/^\d{4}[:.\-]?20\d\d/.test(v) && !phone(v); };
  const loose = (v, l) => v.replace(/\D/g, '').length >= 3 && v.length >= l * .45; // số không có nhãn: phải là phần chính của dòng, không phải con số lẫn trong câu
  function parts(t) {
    t = String(t || ''); const M = []; TEN.forEach(([re, ten]) => { const g = new RegExp(re.source, 'gi'); for (let m; (m = g.exec(t));) M.push({ i: m.index, e: m.index + m[0].length, ten }); });
    M.sort((a, b) => a.i - b.i || b.e - a.e); const L = M.filter((m, i) => !M.slice(0, i).some(p => p.e > m.i)), out = [];
    const take = (a, b, ten) => { let n = 0; for (const m of t.slice(a, b).matchAll(/[A-Z0-9](?:[A-Z0-9\-\/.]{3,28})[A-Z0-9]/gi)) { const v = clean(m[0]); if (/[:]/.test(t[a + m.index + m[0].length] || '') || (MAC.test(m[0]) && /[:-]/.test(m[0]))) continue; if (ten !== 'Serial Number' && ean(v)) { out.ma = (out.ma || 0) + 1; continue; } if (ten === 'Serial Number' ? v.length >= 5 && /\d/.test(v) : plainNum(v) && (ten || loose(v, t.trim().length))) { out.push({ v: ten === 'Serial Number' ? zero(v) : v, ten, i: a + m.index, e: a + m.index + m[0].length }); n++; if (ten) break; } } return n; };
    take(0, L.length ? L[0].i : t.length, ''); L.forEach((m, k) => { const b = L[k + 1] ? L[k + 1].i : t.length; if (m.ten === '-') return; if (!take(m.e, b, m.ten)) out.push({ bare: true, ten: m.ten, i: m.i, e: m.e }); });
    return out;
  }
  /** Chỉ lấy phần số, chắc nhất đứng đầu: 90 số sau nhãn S/N, 50 số dài không có nhãn, còn lại chỉ để gợi ý. */
  function rank(text) {
    const res = fromText(text).filter(t => t.s === 90 || !ean(t.v));
    res.forEach(x => { if (x.s < 40 && !phone(x.v) && x.v.length >= 8 && x.v.replace(/\D/g, '').length >= 5 && !/[.\/]/.test(x.v)) x.s = 50; });
    // Số không đạt điều kiện chỉ để gợi ý khi nhập tay, không tự chụp
    // Số không có nhãn Serial Number vẫn lấy nếu khớp đầu số đủ dài: từ 4 chữ, hoặc đúng cả 3 chữ và số dài từ 8 chữ; đã bỏ chọn "chỉ Serial Number" thì đầu 2 chữ cũng đủ
    res.forEach(x => {
      const co = rule.pre.length > 0, hop = co && match(x.v), tin = hop && (hop.pre.length >= 4 || (hop.pre.length === 3 && hop.dung && x.v.length >= 8) || (!rule.only && hop.pre.length > 1 && hop.dung && x.v.length >= 6)); if (tin && !x.ser && x.src === 'Chữ trên tem') x.s = 50; else if (rule.only && !x.ser) x.s = Math.min(x.s, 12);
      if (hop) { x.v = hop.v; x.doan = !!hop.doan; x.pre = hop.pre; x.tin = !!tin; } else if (co) { x.off = x.s >= 40; x.s = Math.min(x.s, 12); }
    });
    const seen = {};
    return res.sort((a, b) => b.s - a.s).filter(x => { const k = fold(x.v); if (seen[k]) return false; return seen[k] = 1; }).slice(0, 6);
  }
  // Có vẻ là tem máy: có nhãn S/N, P/N, Model... hoặc tên hãng. Để không tự chụp giấy tờ, mặt bàn
  const looksLabel = t => { t = String(t || ''); return KEY.test(t) || NOT.test(t) || /\b(?:DELL|LENOVO|THINK(?:PAD|CENTRE)|ASUS|ACER|SAMSUNG|CANON|EPSON|BROTHER|FUJITSU|TOSHIBA|VIEWSONIC|PLUSTEK|KODAK)\b/i.test(t); };
  g.Serial = { parts, rule, list, khop: match, cung, toanSo, alone, zero, bareSN: t => { const k = String(t || '').match(SER); return !!k && !token(String(t).slice(k.index + k[0].length).split(NOT)[0], 1).length; }, hasKey: t => KEY.test(String(t || '')), looksLabel, rank, fromText, clean, fold };
})(typeof window === 'undefined' ? globalThis : window);
