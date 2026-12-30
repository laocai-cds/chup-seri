/* Tìm các dòng chữ, số trong khung hình rồi cắt riêng, nắn thẳng, xếp lại thành một ảnh nhỏ nền trắng.
   Bỏ được nền, hoa văn, vạch của mã vạch nên đọc nhanh và ít rối hơn đọc cả khung hình. */
(function (g) {
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const ctx = c => c.getContext('2d', { willReadFrequently: true });
  // Các ô có dáng một chữ cái: tách nền theo độ sáng quanh nó, chịu được bóng và lóa một phần
  function boxes(v, W, H, I, light) {
    const r = Math.round(W / 36), S = W + 1, bin = new Uint8Array(W * H), out = [];
    for (let y = 0; y < H; y++) {
      const a = Math.max(0, y - r), b = Math.min(H, y + r + 1);
      for (let x = 0; x < W; x++) { const l = Math.max(0, x - r), q = Math.min(W, x + r + 1), m = (I[b * S + q] - I[a * S + q] - I[b * S + l] + I[a * S + l]) / ((b - a) * (q - l)), d = light ? v[y * W + x] - m : m - v[y * W + x]; if (d > Math.max(10, m * .1)) bin[y * W + x] = 1; }
    }
    const st = new Int32Array(W * H);
    for (let i = 0; i < bin.length; i++) {
      if (!bin[i]) continue; let n = 0, k = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; st[k++] = i; bin[i] = 0;
      while (k) { const p = st[--k], x = p % W, y = (p - x) / W; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy, t = Y * W + X; if (X >= 0 && Y >= 0 && X < W && Y < H && bin[t]) { bin[t] = 0; st[k++] = t; } } }
      const w = x1 - x0 + 1, h = y1 - y0 + 1; if (h >= 8 && h <= H * .16 && w <= h * 2.4 && h <= w * 7 && n >= w * h * .14) out.push({ x: x0, y: y0, w, h, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
    }
    return out;
  }
  function group(B) {
    const L = []; B.sort((a, b) => a.x - b.x);
    for (const b of B) {
      let best = null, bg = 1e9;
      for (const l of L) { const e = l[l.length - 1], h = Math.max(e.h, b.h), gap = b.x - (e.x + e.w); if (gap < bg && gap > -h * .3 && gap < h * 1.7 && Math.abs(b.cy - e.cy) < h * .35 && Math.min(e.h, b.h) > h * .55) { best = l; bg = gap; } }
      if (best) best.push(b); else L.push([b]);
    }
    // vạch của mã vạch: ô nào cũng cao và hẹp
    return L.filter(l => l.length >= 5 && l.map(b => b.w / b.h).sort((a, b) => a - b)[l.length >> 1] > .3);
  }
  function scan(c, light) {
    const W = c.width, H = c.height, d = ctx(c).getImageData(0, 0, W, H).data, v = new Uint8Array(W * H), S = W + 1, I = new Float64Array(S * (H + 1));
    for (let y = 0, i = 0; y < H; y++) { let s = 0; for (let x = 0; x < W; x++, i++) { v[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8; s += v[i]; I[(y + 1) * S + x + 1] = I[y * S + x + 1] + s; } }
    return group(boxes(v, W, H, I, light)).map(l => {
      const n = l.length, mx = l.reduce((s, b) => s + b.cx, 0) / n, my = l.reduce((s, b) => s + b.cy, 0) / n, a = l.reduce((s, b) => s + (b.cx - mx) * (b.cy - my), 0) / Math.max(1, l.reduce((s, b) => s + (b.cx - mx) ** 2, 0)), hs = l.map(b => b.h).sort((p, q) => p - q);
      const h = hs[Math.floor(n * .7)], x0 = l[0].x, x1 = Math.max(...l.map(b => b.x + b.w)); return { n, a: Math.atan(a), h, len: x1 - x0, cx: (x0 + x1) / 2, cy: my + a * ((x0 + x1) / 2 - mx), light };
    });
  }
  const weigh = L => L.reduce((s, l) => s + l.n * l.n, 0);
  /** find(ảnh) → { canvas, rot, n } : rot là 0 hoặc 90, còn ngược hay xuôi thì phải đọc thử mới biết. Không có dòng nào thì trả về null */
  g.Dong = { find(c, spin) {
    let win = null;
    for (const rot of [0, 90]) {
      const s = rot ? spin(c, 90) : c, k = Math.min(1, 900 / Math.max(s.width, s.height)), t = mk(Math.round(s.width * k), Math.round(s.height * k)), x = ctx(t); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, t.width, t.height);
      for (const light of [false, true]) { const L = scan(t, light), w = weigh(L); if (L.length && (!win || w > win.w * (light ? 1.3 : 1))) win = { L, w, s, k, rot }; }
    }
    if (!win) return null;
    const cut = (list, TH) => {
    const L = list, P = 12, R = L.map(l => { const z = TH / l.h; return { l, z, w: Math.min(1500, Math.ceil((l.len + l.h * 2.6) * z)), h: Math.ceil(l.h * 1.7 * z) }; });
    const o = mk(Math.max(...R.map(r => r.w)) + 40, R.reduce((s, r) => s + r.h + P, P)), x = ctx(o); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); let y = P;
    for (const r of R) {
      const t = mk(r.w, r.h), u = ctx(t); u.imageSmoothingQuality = 'high'; u.translate(r.w / 2, r.h / 2); u.scale(r.z * win.k, r.z * win.k); u.rotate(-r.l.a); u.drawImage(win.s, -r.l.cx / win.k * 1, -r.l.cy / win.k * 1);
      const im = u.getImageData(0, 0, r.w, r.h), d = im.data, q = new Array(256).fill(0); for (let i = 0; i < d.length; i += 4) { const v = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; d[i] = r.l.light ? 255 - v : v; q[d[i]]++; }
      const n = d.length / 4; let lo = 0, hi = 255, a = 0; while ((a += q[lo]) < n * .03) lo++; a = 0; while ((a += q[hi]) < n * .35) hi--; const f = 255 / Math.max(25, hi - lo);
      for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, (d[i] - lo) * f)); for (let i = 3; i < d.length; i += 4) d[i] = 255;
      u.setTransform(1, 0, 0, 1, 0, 0); u.putImageData(im, 0, 0); x.drawImage(t, 20, y); y += r.h + P;
    }
    return o; };
    const all = win.L.sort((a, b) => b.n - a.n).slice(0, 12).sort((a, b) => a.cy - b.cy);
    // nums: từng dòng có thể là dãy 13 số, cắt riêng ở cỡ lớn
    return { canvas: cut(all, 30), rot: win.rot, n: all.length, nums: th => all.filter(l => l.n >= 11 && l.n <= 18).slice(0, 3).map(l => cut([l], th)) };
  } };
})(window);
