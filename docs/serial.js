/* Tìm số seri trong chữ đọc được trên tem. */
(function (g) {
  const KEY = /(?:\bS\s?[\/\\|]\s?N\b|\bSN\b|\bSSN\b|\bSER[I1L|][A4][L1I|](?:[\s.\-]*(?:NUM[B8]ER|NUM|NO|N[°º]))?\b|\bSERVICE\s*TAG\b|\bSỐ\s*(?:SERI|MÁY)\b)/i;
  const NOT = /(?:\bP\s?[\/\\|]\s?N\b|\bPN\b|\bPART\b|\bPROD(?:UCT)?\b|\bMODEL\b|\bMAC\b|\bMTM\b|\bTYPE\b|\bREV\b|\bFCC\b|\bUUID\b|\bIMEI\b|\bINPUT\b|\bOUTPUT\b|\bEXPRESS\b|\bREG\b|\bDATE\b|\bBATCH\b|\bC[AO]{0,2}DE\b|\bHOTLINE\b|\bISO\b|\bPAR?T\s*N)/i;
  const MAC = /^(?:[0-9A-F]{2}[:-]?){5}[0-9A-F]{2}$/i;
  // Nhãn đúng nghĩa số seri: Serial Number, Serial No, S/N. Chịu được vài chữ đọc nhầm
  const SER = /(?:\bSER[I1L|][A4][L1I|](?:[\s.\-]*(?:NUM[B8]ER|NUM|NO|N[°º]))?\b|\bS\s?[\/\\|]\s?N\b|\bSN\b|\bSSN\b|\bSỐ\s*SERI\b)/i;
  // Điều kiện chụp: only = chỉ lấy số có dòng Serial Number; pre = phần đầu bắt buộc của số, ví dụ A0081
  // Phần đầu đã biết trước thì các chữ nhìn giống nhau coi là một: 0 với O, D, C; 8 với B...
  const LOOK = ['0OQDCGU', '1ILTJ', '8BS3', '5S', '2Z', '6G', '4A'], same = (a, b) => a === b || !/\d\d/.test(a + b) && LOOK.some(g => g.includes(a) && g.includes(b));
  const starts = (v, pre) => v.length > pre.length && [...pre].every((c, i) => same(v[i], c)) && [...pre].filter((c, i) => v[i] !== c).length <= Math.max(1, pre.length - 2);
  const rule = { only: true, pre: 'A0081' };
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
  // Dãy 13 số dưới mã vạch bán hàng là mã sản phẩm, máy nào cùng loại cũng giống nhau: không lấy
  const ean = d => /^\d{13}$/.test(d) && [...d].reduce((s, x, i) => s + x * (i % 2 ? 3 : 1), 0) % 10 === 0;
  // Số điện thoại, tổng đài in trên tem bảo hành: chỉ để gợi ý, không tự chụp
  const phone = v => /^(?:1[89]00\d{4,6}|0[235789]\d{8}|02\d{9}|84[235789]\d{8})$/.test(v.replace(/[\-.]/g, ''));
  /** Chỉ lấy phần số, chắc nhất đứng đầu: 90 số sau nhãn S/N, 50 số dài không có nhãn, còn lại chỉ để gợi ý. */
  function rank(text) {
    const res = fromText(text).filter(t => t.s === 90 || !ean(t.v));
    res.forEach(x => { if (x.s < 40 && !phone(x.v) && x.v.length >= 8 && x.v.replace(/\D/g, '').length >= 5 && !/[.\/]/.test(x.v)) x.s = 50; });
    // Số không đạt điều kiện chỉ để gợi ý khi nhập tay, không tự chụp
    res.forEach(x => { if (rule.only && !x.ser) x.s = Math.min(x.s, 12); if (rule.pre) { const n = rule.pre.length; if (starts(x.v, rule.pre)) x.v = rule.pre + x.v.slice(n); else { x.off = x.s >= 40; x.s = Math.min(x.s, 12); } } });
    const seen = {};
    return res.sort((a, b) => b.s - a.s).filter(x => { const k = fold(x.v); if (seen[k]) return false; return seen[k] = 1; }).slice(0, 6);
  }
  // Có vẻ là tem máy: có nhãn S/N, P/N, Model... hoặc tên hãng. Để không tự chụp giấy tờ, mặt bàn
  const looksLabel = t => { t = String(t || ''); return KEY.test(t) || NOT.test(t) || /\b(?:DELL|LENOVO|THINK(?:PAD|CENTRE)|ASUS|ACER|SAMSUNG|CANON|EPSON|BROTHER|FUJITSU|TOSHIBA|VIEWSONIC|PLUSTEK|KODAK)\b/i.test(t); };
  g.Serial = { rule, alone, zero, bareSN: t => { const k = String(t || '').match(SER); return !!k && !token(String(t).slice(k.index + k[0].length).split(NOT)[0], 1).length; }, hasKey: t => KEY.test(String(t || '')), looksLabel, rank, fromText, clean, fold };
})(typeof window === 'undefined' ? globalThis : window);
