/* Tìm số seri trong kết quả mã vạch và chữ đọc được trên tem. */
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
        if (t.length >= 7 && t.length <= 24 && (/[A-Z]/.test(t) || t.length >= 9) && !/^\d+(?:[.\-\/]\d+)+$/.test(t)) out.push({ v: t, s: /[A-Z]/.test(t) ? 25 : 12, src: 'Chữ trên tem' });
      });
    });
    return out;
  }
  function fromCodes(codes) {
    const out = [];
    (codes || []).forEach(c => {
      const raw = String(c.text || '').trim(), f = String(c.format || '');
      if (!raw) return;
      if (KEY.test(raw)) { fromText(raw.replace(/[;,&|]/g, '\n').replace(/=/g, ': ')).filter(x => x.s === 90).forEach(x => out.push({ v: x.v, s: 95, src: 'Mã vạch' })); return; }
      if (/^https?:/i.test(raw) || raw.length > 60) return;
      let v = clean(raw); if (v.length < 4 || MAC.test(v)) return;
      // Tem Lenovo: 1S + mã máy 10 ký tự + seri 8 ký tự
      if (/^1S[A-Z0-9]{18}$/.test(v)) { out.push({ v: v.slice(-8), s: 88, src: 'Mã vạch Lenovo' }); return; }
      let s = 60;
      // Mã vạch bán hàng: máy cùng loại đều giống nhau, chỉ dùng khi trên tem không có số seri
      if (/EAN|UPC/i.test(f)) { out.push({ v, s: 30, src: 'Mã sản phẩm' }); return; }
      if (!/\d/.test(v)) s = 15;
      else if (/^\d+$/.test(v)) s = v.length >= 12 ? 40 : 35;
      if (v.length < 7 || v.length > 24) s -= 20;
      out.push({ v, s, src: 'Mã vạch' });
    });
    return out;
  }
  /** Gộp hai nguồn. Mã vạch trùng với chữ sau S/N là chắc nhất, và lấy cách viết của mã vạch. */
  function rank(codes, text) {
    const B = fromCodes(codes), T = fromText(text), res = [];
    const pn = String(text || '').split(/\r?\n/).filter(l => NOT.test(l) && !KEY.test(l)).map(fold).join('|');
    B.forEach(b => {
      const hit = T.find(t => t.s === 90 && (fold(t.v) === fold(b.v) || (fold(b.v) === '5' + fold(t.v))));
      if (hit) { if (fold(b.v) !== fold(hit.v)) b.v = b.v.slice(1); b.s = 100; b.src = 'Mã vạch, khớp S/N'; hit.used = 1; }
      else if (fold(b.v).length > 4 && pn.includes(fold(b.v))) b.s = Math.min(b.s, 10);
      res.push(b);
    });
    T.forEach(t => { if (!t.used) res.push(t); });
    const seen = {};
    return res.sort((a, b) => b.s - a.s).filter(x => { const k = fold(x.v); if (seen[k]) return false; return seen[k] = 1; }).slice(0, 6);
  }
  // Có vẻ là tem máy: có nhãn S/N, P/N, Model... hoặc tên hãng. Để không tự chụp giấy tờ, mặt bàn
  const looksLabel = t => { t = String(t || ''); return KEY.test(t) || NOT.test(t) || /\b(?:DELL|LENOVO|THINK(?:PAD|CENTRE)|ASUS|ACER|SAMSUNG|CANON|EPSON|BROTHER|FUJITSU|TOSHIBA|VIEWSONIC|PLUSTEK|KODAK)\b/i.test(t); };
  g.Serial = { hasKey: t => KEY.test(String(t || '')), looksLabel, rank, fromText, fromCodes, clean, fold };
})(typeof window === 'undefined' ? globalThis : window);
