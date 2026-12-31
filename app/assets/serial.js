/* Tìm số seri trong chữ đọc được trên tem. */
(function (g) {
  const KEY = /(?:\bS\s?[\/\\|]\s?N\b|\bSN\b|\bSSN\b|\bSERIAL(?:\s*(?:NUMBER|NUM|NO|N[°º]))?\b|\bSERVICE\s*TAG\b|\bSỐ\s*(?:SERI|MÁY)\b)/i;
  const NOT = /(?:\bP\s?[\/\\|]\s?N\b|\bPN\b|\bPART\b|\bPROD(?:UCT)?\b|\bMODEL\b|\bMAC\b|\bMTM\b|\bTYPE\b|\bREV\b|\bFCC\b|\bUUID\b|\bIMEI\b|\bINPUT\b|\bOUTPUT\b|\bEXPRESS\b|\bREG\b|\bDATE\b|\bBATCH\b)/i;
  const MAC = /^(?:[0-9A-F]{2}[:-]?){5}[0-9A-F]{2}$/i;
  const clean = s => String(s || '').toUpperCase().replace(/[^A-Z0-9\-\/.]/g, '').replace(/^[\-\/.]+|[\-\/.]+$/g, '');
  const fold = s => clean(s).replace(/[OQD]/g, '0').replace(/[IL]/g, '1').replace(/S/g, '5').replace(/B/g, '8').replace(/Z/g, '2').replace(/G/g, '6');
  const token = s => { const m = String(s).toUpperCase().match(/[A-Z0-9](?:[A-Z0-9\-\/.]{3,28})[A-Z0-9]/g) || []; return m.filter(t => /\d/.test(t) && !MAC.test(t)); };

  function fromText(text) {
    const out = [], L = String(text || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    L.forEach((l, i) => {
      const k = l.match(KEY);
      if (k) {
        let rest = l.slice(k.index + k[0].length).replace(/^\s*(?:\(S\)|[:.#=\-\s])+/i, '');
        const stop = rest.search(NOT); if (stop > 0) rest = rest.slice(0, stop);
        let t = token(rest)[0];
        if (!t && L[i + 1] && !NOT.test(L[i + 1])) t = token(L[i + 1])[0];
        if (t) out.push({ v: clean(t), s: 90, src: 'Chữ sau S/N' });
      } else if (!NOT.test(l)) token(l).forEach(t => {
        t = clean(t);
        if (/^[\d.\-\/]+(?:VAC|VDC|V|HZ|W|KW|MA|A|KG|MM|CM)$|\dV.{0,8}HZ$|^[\d.\-\/]+HZ/.test(t)) return; // thông số điện, kích thước
        if (t.length >= 7 && t.length <= 24 && (/[A-Z]/.test(t) || t.length >= 9) && !/^\d+(?:[.\-\/]\d+)+$/.test(t)) out.push({ v: t, s: /[A-Z]/.test(t) ? 25 : 12, src: 'Chữ trên tem' });
      });
    });
    return out;
  }
  // Dãy số dưới mã vạch bán hàng (13 số, đúng số kiểm tra): chắc chắn đọc đúng nên lấy được ngay
  const ean = d => /^\d{13}$/.test(d) && [...d].reduce((s, x, i) => s + x * (i % 2 ? 3 : 1), 0) % 10 === 0;
  const goods = t => { // vạch biên của mã vạch hay bị đọc thành dấu nháy hoặc số 1, nên dò dãy 13 số nằm trong dãy hơi dài hơn. Mã hàng thật bắt đầu từ 3 trở lên, nhờ vậy loại được dãy đọc ngược
    const out = []; String(t || '').split(/\r?\n/).forEach(l => (l.match(/\d(?:[ "'‘’“”|,.]{0,3}\d){12,14}(?!\d)/g) || []).forEach(m => {
      if (/\d[.,]\d{1,3}[.,]\d/.test(m)) return; const d = m.replace(/\D/g, ''), w = []; for (let k = 0; k + 13 <= d.length; k++) if (ean(d.slice(k, k + 13)) && d[k] > '2') w.push(d.slice(k, k + 13)); if (w.length === 1 && !out.includes(w[0])) out.push(w[0]);
    })); return out;
  };
  // Số điện thoại, tổng đài in trên tem bảo hành: chỉ để gợi ý, không tự chụp
  const phone = v => /^(?:1[89]00\d{4,6}|0[235789]\d{8}|02\d{9}|84[235789]\d{8})$/.test(v.replace(/[\-.]/g, ''));
  /** Chỉ lấy phần số, chắc nhất đứng đầu: 90 số sau nhãn S/N, 80 dãy 13 số bán hàng, 50 số dài không có nhãn, còn lại chỉ để gợi ý. */
  function rank(text) {
    const T = fromText(text), E = goods(text), res = T.filter(t => t.s === 90 || !E.includes(t.v)); E.forEach(v => res.push({ v, s: 80, src: 'Mã sản phẩm' }));
    res.forEach(x => { if (x.s < 40 && !phone(x.v) && x.v.length >= 8 && x.v.replace(/\D/g, '').length >= 5 && !/[.\/]/.test(x.v)) x.s = 50; });
    const seen = {};
    return res.sort((a, b) => b.s - a.s).filter(x => { const k = fold(x.v); if (seen[k]) return false; return seen[k] = 1; }).slice(0, 6);
  }
  // Có vẻ là tem máy: có nhãn S/N, P/N, Model... hoặc tên hãng. Để không tự chụp giấy tờ, mặt bàn
  const looksLabel = t => { t = String(t || ''); return KEY.test(t) || NOT.test(t) || /\b(?:DELL|LENOVO|THINK(?:PAD|CENTRE)|ASUS|ACER|SAMSUNG|CANON|EPSON|BROTHER|FUJITSU|TOSHIBA|VIEWSONIC|PLUSTEK|KODAK)\b/i.test(t); };
  g.Serial = { goods, hasKey: t => KEY.test(String(t || '')), looksLabel, rank, fromText, clean, fold };
})(typeof window === 'undefined' ? globalThis : window);
