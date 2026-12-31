/* Tìm các dòng chữ, số trong khung hình rồi cắt riêng, nắn thẳng, xếp lại thành một ảnh nhỏ nền trắng.
   Bỏ được nền, hoa văn, vạch của mã vạch nên đọc nhanh và ít rối hơn đọc cả khung hình. */
(function (g) {
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const ctx = c => c.getContext('2d', { willReadFrequently: true });
  // Vạch của mã vạch chỉ đổi sáng tối theo một chiều, chữ thì đổi theo cả hai chiều
  function wavy(v, W, x0, y0, w, h) {
    let dx = 0, dy = 0; const a = y0 + Math.ceil(h * .2), b = y0 + Math.floor(h * .8);
    for (let y = a; y < b; y++) for (let x = x0 + 1, i = y * W + x; x < x0 + w - 1; x++, i++) { dx += Math.abs(v[i + 1] - v[i - 1]); dy += Math.abs(v[i + W] - v[i - W]); }
    return dy > dx * .3 && dx > dy * .3 && dx > 5.5 * Math.max(1, (b - a) * (w - 2)); // quá phẳng là nhiễu ở vùng tối
  }
  // Các ô có dáng một chữ cái: tách nền theo độ sáng quanh nó, chịu được bóng và lóa một phần
  const kho = {}, lay = (ten, T, n) => { let b = kho[ten]; if (!b || b.length < n) b = kho[ten] = new T(n); return b; }; // vùng nhớ dùng lại giữa các lần, khỏi cấp phát hàng chục triệu ô mỗi khung hình
  function boxes(v, W, H, I, light, soft, raw, r) { // raw: ghi thêm mọi mảng chữ, để dò hướng của dòng; r: bán kính lấy nền quanh mỗi điểm. Chữ không cao quá một phần sáu khung hình; khung dẹt thì tính như khung có tỉ lệ thường
    const cao = r ? 1e9 : Math.max(H, W * .6); r = r || Math.round(W / 36); const S = W + 1, bin = lay('bin', Uint8Array, W * H), out = [], add = soft ? 6 : 10, pc = soft ? .045 : .1;
    for (let y = 0; y < H; y++) {
      const a = Math.max(0, y - r) * S, yb = Math.min(H, y + r + 1), b = yb * S, hh = yb - Math.max(0, y - r); let i = y * W;
      if (!y || y === H - 1) { bin.fill(0, i, i + W); continue; } // viền ngoài để trống, lúc loang khỏi phải kiểm biên
      for (let x = 0; x < W; x++, i++) { const l = x > r ? x - r : 0, q = x + r + 1 < W ? x + r + 1 : W, n = hh * (q - l), m = I[b + q] - I[a + q] - I[b + l] + I[a + l], d = light ? v[i] * n - m : m - v[i] * n; bin[i] = d > add * n && d > pc * m ? 1 : 0; }
      bin[y * W] = bin[y * W + W - 1] = 0;
    }
    const st = lay('st', Int32Array, W * H), HET = W * H;
    for (let i = 0; i < HET; i++) {
      if (!bin[i]) continue; let n = 0, k = 0, x0 = W, x1 = 0, y0 = H, y1 = 0, sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0; const X0 = i % W, Y0 = (i - X0) / W; st[k++] = i; bin[i] = 0;
      while (k) { const p = st[--k], x = p % W, y = (p - x) / W, u = x - X0, z = y - Y0; n++; syy += z * z; sx += u; sy += z; sxx += u * u; sxy += u * z; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        let t = p - W - 1; if (bin[t]) { bin[t] = 0; st[k++] = t; } if (bin[++t]) { bin[t] = 0; st[k++] = t; } if (bin[++t]) { bin[t] = 0; st[k++] = t; }
        t = p - 1; if (bin[t]) { bin[t] = 0; st[k++] = t; } t = p + 1; if (bin[t]) { bin[t] = 0; st[k++] = t; }
        t = p + W - 1; if (bin[t]) { bin[t] = 0; st[k++] = t; } if (bin[++t]) { bin[t] = 0; st[k++] = t; } if (bin[++t]) { bin[t] = 0; st[k++] = t; } }
      const w = x1 - x0 + 1, h0 = y1 - y0 + 1; let h = h0, a = 0;
      if (raw && n >= 14 && Math.max(w, h0) >= 7 && Math.max(w, h0) < W * .45) { const A = sxx - sx * sx / n, C = syy - sy * sy / n, Bx = sxy - sx * sy / n, d = Math.hypot(A - C, 2 * Bx), l1 = (A + C + d) / 2 / n, l2 = Math.max(.1, (A + C - d) / 2 / n); raw.push({ cx: x0 + w / 2, cy: y0 + h0 / 2, s: Math.max(w, h0), t: Math.sqrt(l2) * 3.4, long: Math.sqrt(l1 / l2), th: Math.atan2(2 * Bx, A - C) / 2, A: A / n, B: Bx / n, C: C / n }); } // ảnh mờ: nhiều chữ dính thành một mảng dài, tính luôn độ nghiêng của mảng
      if (w > h0 * 2) { a = (sxy - sx * sy / n) / Math.max(1, sxx - sx * sx / n); h = Math.max(4, h0 - Math.abs(a) * w); }
      if (h >= 8 && h0 <= cao * .2 && h <= cao * .16 && w <= h * 16 && h <= w * 7 && n >= w * h * (w > h * 2 ? .25 : .14) && (w < h * 2 || (n < w * h * .85 && wavy(v, W, x0, y0, w, h0)))) out.push({ x: x0, y: y0, w, h, a, e: Math.max(1, Math.round(w / h / .75)), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
    }
    return out;
  }
  const many = l => l.reduce((s, b) => s + b.e, 0); // số chữ ước chừng
  function group(B) {
    const L = []; B.sort((a, b) => a.x - b.x);
    for (const b of B) {
      let best = null, bg = 1e9;
      for (const l of L) { const e = l[l.length - 1], h = Math.max(e.h, b.h), gap = b.x - (e.x + e.w); if (gap < bg && gap > -h * .3 && gap < h * 1.7 && Math.abs(b.cy - e.cy) < h * .35 && Math.min(e.h, b.h) > h * .55) { best = l; bg = gap; } }
      if (best) best.push(b); else L.push([b]);
    }
    // vạch của mã vạch: ô nào cũng cao và hẹp
    return L.filter(l => many(l) >= 4 && l.map(b => b.w / b.h).sort((a, b) => a - b)[l.length >> 1] > .3);
  }
  const mid = (a, q) => a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * q)];
  // Đường nằm giữa dòng: chỉ tính theo các chữ còn nguyên, bỏ chữ bị vỡ vì mờ
  let tilt = 0; // độ nghiêng chung của cả tem, dùng cho dòng ngắn
  const span = l => Math.max(...l.map(b => b.x + b.w)) - Math.min(...l.map(b => b.x));
  function fit(l, own) {
    const h = mid(l.map(b => b.h), .75), W = l.filter(b => b.h > h * .8), n = W.length, mx = W.reduce((s, b) => s + b.cx, 0) / n, my = W.reduce((s, b) => s + b.cy, 0) / n, long = W.slice().sort((p, q) => q.w - p.w)[0], a = n < 3 ? long.a : W.reduce((s, b) => s + (b.cx - mx) * (b.cy - my), 0) / Math.max(1, W.reduce((s, b) => s + (b.cx - mx) ** 2, 0)); return { h, a: own || span(l) > h * 14 ? a : tilt, mx, my };
  }
  // Kéo dài dòng: gom các nhóm số cách xa và các mảnh chữ nằm trên cùng một đường
  function extend(L, B, v, W) {
    const out = []; L.sort((a, b) => span(b) - span(a));
    const sl = L.map(l => [fit(l, true).a, span(l) ** 2]).sort((a, b) => a[0] - b[0]), all = sl.reduce((s, x) => s + x[1], 0); let acc = 0; tilt = 0; for (const [a, w] of sl) if ((acc += w) >= all / 2) { tilt = a; break; }
    for (let l of L) {
      if (out.some(o => l.filter(b => o.includes(b)).length > l.length / 2)) continue; l = l.slice();
      for (let more = true; more;) {
        more = false; const f = fit(l), x0 = Math.min(...l.map(b => b.x)), x1 = Math.max(...l.map(b => b.x + b.w));
        for (const b of B) if (!l.includes(b) && b.h > f.h * .28 && b.h < f.h * 1.35 && b.w < f.h * 16 && Math.abs(b.cy - (f.my + f.a * (b.cx - f.mx))) < f.h * .42 && b.x - x1 < f.h * 4.5 && x0 - b.x - b.w < f.h * 4.5) { l.push(b); more = true; }
      }
      out.push(l.sort((a, b) => a.x - b.x));
    }
    return out.filter(l => { if (many(l) < 5) return false; const x0 = l[0].x, x1 = Math.max(...l.map(b => b.x + b.w)), y0 = Math.min(...l.map(b => b.y)), y1 = Math.max(...l.map(b => b.y + b.h)); return wavy(v, W, x0, y0, x1 - x0, y1 - y0); });
  }
  let cu = null; // khung hình vừa đổi sang xám: dò lại với ngưỡng khác thì dùng luôn
  function scan(c, light, soft, raw, r) {
    const W = c.width, H = c.height, v = lay('v', Uint8Array, W * H), S = W + 1, I = lay('I', Uint32Array, S * (H + 1));
    if (cu !== c) {
      const d = ctx(c).getImageData(0, 0, W, H).data; I.fill(0, 0, S);
      for (let y = 0, i = 0, j = 0, k = S; y < H; y++) { let s = 0; I[k++] = 0; for (let x = 0; x < W; x++, i++, j += 4, k++) { s += v[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8; I[k] = I[k - S] + s; } }
      cu = c;
    }
    const B = boxes(v, W, H, I, light, soft, raw, r); return extend(group(B), B, v, W).map(l => {
      const f = fit(l), x0 = l[0].x, x1 = Math.max(...l.map(b => b.x + b.w)), n = many(l.filter(b => b.h > f.h * .7)); return { n, a: Math.atan(f.a), h: f.h, len: x1 - x0, cx: (x0 + x1) / 2, cy: f.my + f.a * ((x0 + x1) / 2 - f.mx), light };
    });
  }
  // Hướng của dòng chữ: chữ cạnh nhau gần hơn chữ khác dòng, nên lấy hướng nối tới chữ gần nhất rồi bỏ phiếu. Trả về tối đa hai hướng, 0-179 độ
  function headings(raw) {
    const V = new Float32Array(180), R = raw.length > 700 ? raw.sort((a, b) => b.s - a.s).slice(0, 700) : raw, put = (r, w) => { let d = Math.round(r * 180 / Math.PI) % 180; if (d < 0) d += 180; for (let k = -6; k <= 6; k++) V[(d + k + 180) % 180] += w * Math.exp(-k * k / 12); };
    for (const a of R) {
      if (a.long > 3.2 && a.t >= 6 && a.long < 14) put(a.th, Math.min(8, a.long)); // mảng nhiều chữ dính nhau
      const N = []; for (const b of R) { if (a === b || Math.min(a.s, b.s) < Math.max(a.s, b.s) * .5) continue; const d = Math.hypot(a.cx - b.cx, a.cy - b.cy); if (d < Math.max(a.s, b.s) * 1.9 && d > 3) N.push([d, b]); }
      N.sort((p, q) => p[0] - q[0]); N.slice(0, 2).forEach(([, b]) => put(Math.atan2(b.cy - a.cy, b.cx - a.cx), 1));
    }
    const top = () => V.reduce((m, x, i) => x > V[m] ? i : m, 0), a = top(), m = V[a]; if (m < 3) return [0, 90]; for (let k = -25; k <= 25; k++) V[(a + k + 180) % 180] = 0; const b = top(); return V[b] > m * .4 ? [a, b] : [a];
  }
  // Nối các chữ cạnh nhau thành chuỗi theo hướng bất kỳ. Mỗi chuỗi có góc riêng nên không bị chữ ở mặt khác của hộp kéo lệch hướng
  function chains(raw, W, least = 6) {
    const R = raw.filter(r => r.s >= 7 && r.s < W * .16 && r.long < 9), out = [], used = new Set(), cell = 40, G = new Map(), key = (x, y) => Math.floor(x / cell) * 4096 + Math.floor(y / cell);
    if (R.length > 900) R.sort((a, b) => b.s - a.s).length = 900; R.forEach((r, i) => { r.i = i; const k = key(r.cx, r.cy); if (!G.has(k)) G.set(k, []); G.get(k).push(r); });
    const near = (x, y, d) => { const o = []; for (let gx = Math.floor((x - d) / cell); gx <= Math.floor((x + d) / cell); gx++) for (let gy = Math.floor((y - d) / cell); gy <= Math.floor((y + d) / cell); gy++) { const c = G.get(gx * 4096 + gy); if (c) for (const r of c) if (Math.hypot(r.cx - x, r.cy - y) <= d) o.push(r); } return o; };
    const tall = (r, ux, uy) => Math.sqrt(Math.max(.1, r.A * uy * uy - 2 * r.B * ux * uy + r.C * ux * ux)) * 3.2; // chiều cao chữ, đo vuông góc với dòng
    const walk = (a, b, H) => { // đi tiếp từ a qua b, được bước qua chỗ trống hoặc chữ bị vẽ đè
      const L = [], seen = new Set([a.i, b.i]); let ux = b.cx - a.cx, uy = b.cy - a.cy, d = Math.hypot(ux, uy), p = b; ux /= d; uy /= d;
      for (;;) {
        let best = null, bs = 1e9; for (const r of near(p.cx, p.cy, Math.min(d * 3.6, H * 3.4))) { if (seen.has(r.i)) continue; const x = r.cx - p.cx, y = r.cy - p.cy, f = x * ux + y * uy, e = Math.abs(x * uy - y * ux), t = tall(r, ux, uy); if (f < d * .45 || e > H * .2 + f * .1 || t < H * .6 || t > H * 1.5) continue; const q = f + e * 2; if (q < bs) { bs = q; best = r; } }
        if (!best) return L; const x = best.cx - p.cx, y = best.cy - p.cy, m = Math.hypot(x, y); ux = ux * .75 + x / m * .25; uy = uy * .75 + y / m * .25; const n = Math.hypot(ux, uy); ux /= n; uy /= n; if (m < d * 1.6) d = d * .7 + m * .3; L.push(best); seen.add(best.i); p = best;
      }
    };
    const C = [];
    for (const a of R) for (const b of near(a.cx, a.cy, a.s * 1.9)) {
      if (b.i <= a.i) continue; const d = Math.hypot(b.cx - a.cx, b.cy - a.cy); if (d < 4) continue; const ux = (b.cx - a.cx) / d, uy = (b.cy - a.cy) / d, ta = tall(a, ux, uy), tb = tall(b, ux, uy), H = (ta + tb) / 2; if (Math.min(ta, tb) < Math.max(ta, tb) * .65 || d < H * .3 || d > H * 1.6 || H < 7) continue;
      const l = [...walk(b, a, H).reverse(), a, b, ...walk(a, b, H)]; if (l.length >= least) C.push(l);
    }
    C.sort((a, b) => b.length - a.length);
    for (const l of C) {
      if (out.length >= 10) break; if (l.filter(r => used.has(r.i)).length > l.length * .4) continue; l.forEach(r => used.add(r.i));
      const n = l.length, mx = l.reduce((s, r) => s + r.cx, 0) / n, my = l.reduce((s, r) => s + r.cy, 0) / n; let xx = 0, yy = 0, xy = 0; l.forEach(r => { const x = r.cx - mx, y = r.cy - my; xx += x * x; yy += y * y; xy += x * y; }); const a = Math.atan2(2 * xy, xx - yy) / 2, ux = Math.cos(a), uy = Math.sin(a), P = l.map(r => (r.cx - mx) * ux + (r.cy - my) * uy), h = l.map(r => tall(r, ux, uy)).sort((x, y) => x - y)[Math.floor(n * .6)], lo = Math.min(...P) - h * .4, hi = Math.max(...P) + h * .4, m = (lo + hi) / 2;
      out.push({ n, a, h, len: hi - lo, cx: mx + ux * m, cy: my + uy * m });
    }
    return out;
  }
  // Vẽ lại một vùng của ảnh gốc cho chữ nằm ngang. a: góc của dòng chữ; u, v: tọa độ trong hệ trục đã xoay; z: độ phóng
  const view = (src, a, u0, v0, u1, v1, z) => { const o = mk(Math.max(8, Math.round((u1 - u0) * z)), Math.max(8, Math.round((v1 - v0) * z))), x = ctx(o); x.fillStyle = '#8a8a8a'; x.fillRect(0, 0, o.width, o.height); x.imageSmoothingQuality = 'high'; x.scale(z, z); x.translate(-u0, -v0); x.rotate(-a); x.drawImage(src, 0, 0); return o; };
  const turn = (x, y, a) => [x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a)];
  const weigh = L => L.reduce((s, l) => s + l.n * l.n, 0);
  // Cắt các dòng ra khỏi ảnh, nắn thẳng, kéo tương phản. one: chỉ một dòng, cao đúng 32 điểm cho bộ đọc riêng; K: tỉ lệ giữa tọa độ dòng và ảnh
  const cat = (list, TH, one, src, K) => { // one: chỉ một dòng, cao đúng 32 điểm, cho bộ đọc riêng
    const L = list, P = 12, R = L.map(l => { const z = TH / l.h; return { l, z, w: Math.min(one ? 900 : 1500, Math.ceil((l.len + l.h * (one ? 1.8 : 2.6)) * z)), h: one ? 32 : Math.ceil(l.h * 1.7 * z) }; });
    const o = mk(Math.max(...R.map(r => r.w)) + 40, R.reduce((s, r) => s + r.h + P, P)), x = ctx(o); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); let y = P;
    for (const r of R) {
      const t = mk(r.w, r.h), u = ctx(t); u.imageSmoothingQuality = 'high'; u.translate(r.w / 2, r.h / 2); u.scale(r.z * K, r.z * K); u.rotate(-r.l.a); u.drawImage(src, -r.l.cx / K, -r.l.cy / K); if (one) t.geo = { cx: r.l.cx / K, cy: r.l.cy / K, h: r.l.h / K, len: r.l.len / K, a: r.l.a, light: r.l.light, src };
      const im = u.getImageData(0, 0, r.w, r.h), d = im.data, q = new Array(256).fill(0); for (let i = 0; i < d.length; i += 4) { const v = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; d[i] = r.l.light ? 255 - v : v; q[d[i]]++; }
      const n = d.length / 4; let lo = 0, hi = 255, a = 0; while ((a += q[lo]) < n * .03) lo++; a = 0; while ((a += q[hi]) < n * .35) hi--; const f = 255 / Math.max(25, hi - lo);
      for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, (d[i] - lo) * f)); for (let i = 3; i < d.length; i += 4) d[i] = 255;
      u.setTransform(1, 0, 0, 1, 0, 0); u.putImageData(im, 0, 0); if (one) return t; x.drawImage(t, 20, y); y += r.h + P;
    }
    return o; };
  /** find(ảnh) → { canvas, rot, n } : rot là 0 hoặc 90, còn ngược hay xuôi thì phải đọc thử mới biết. Không có dòng nào thì trả về null */
  g.Dong = { view, turn,
    // Nhìn lại đúng chỗ vừa thấy số trên khung hình mới: chỉ dò một dải nhỏ quanh khung b nên nhanh gấp nhiều lần dò cả khung. Trả về các dòng gần giữa nhất, kèm chỗ của số trong dòng (tính theo điểm của dải đã cắt) và khung mới
    lai(src, b) {
      const h = b.th || b.h / 1.9, z = 24 / h, W = b.w + h * 3, H = h * 4.4, o = view(src, b.a, b.u - W / 2, b.v - H / 2, b.u + W / 2, b.v + H / 2, z), L = []; if (o.width < 40 || o.width > 1500) return L;
      for (const soft of [false, true]) { for (const l of scan(o, !!b.light, soft, null, 22)) if (l.h > 13 && l.h < 36 && Math.abs(l.a) < .16 && Math.abs(l.cy - o.height / 2) < 34 && !L.some(p => Math.abs(p.cy - l.cy) < 12)) L.push(l); if (L.length) break; }
      return L.sort((p, q) => Math.abs(p.cy - o.height / 2) - Math.abs(q.cy - o.height / 2)).slice(0, 2).map(l => { const c = cat([l], 19, true, o, 1), k = 19 / l.h, at = x => (x - l.cx) * k + c.width / 2; // x trên dải o → x trên dòng đã cắt
        return { c, x0: at((o.width - b.w * z) / 2), x1: at((o.width + b.w * z) / 2), box: (p0, p1) => { const x = l.cx + ((p0 + p1) / 2 - c.width / 2) / k, [X, Y] = turn(b.u - W / 2 + x / z, b.v - H / 2 + (l.cy + Math.tan(l.a) * (x - l.cx)) / z, -b.a), a = b.a + l.a, [u, v] = turn(X, Y, a); return { src, a, u, v, w: (p1 - p0) / k / z + h * .8, h: b.h, th: l.h / z, light: b.light }; } }; });
    },
    // Đổi khung về hệ tọa độ của khung hình gốc, kể cả khi nó được tìm thấy trên ảnh đã xoay
    goc(b, src) { if (!b.src.quay) return Object.assign({}, b, { src }); const q = b.src.quay, [x, y] = turn(b.u, b.v, -b.a), t = -q.a, m = x - b.src.width / 2, n = y - b.src.height / 2, X = m * Math.cos(t) - n * Math.sin(t) + q.w / 2, Y = m * Math.sin(t) + n * Math.cos(t) + q.h / 2, a = b.a - q.a, [u, v] = turn(X, Y, a); return Object.assign({}, b, { src, a, u, v }); },
    // Vùng quanh dòng đã cắt, tính theo chiều cao chữ, gốc ở giữa dòng: [trái, trên, phải, dưới]
    box: (q, flip, r) => { const a = q.a + (flip ? Math.PI : 0), [u, v] = turn(q.cx, q.cy, a), h = q.h; return { src: q.src, a, u: u + (r[0] + r[2]) / 2 * h, v: v + (r[1] + r[3]) / 2 * h, w: (r[2] - r[0]) * h, h: (r[3] - r[1]) * h, th: h, light: q.light }; },
    draw: b => view(b.src, b.a, b.u - b.w / 2, b.v - b.h / 2, b.u + b.w / 2, b.v + b.h / 2, Math.min(1100 / b.w, Math.max(1, 30 / (b.th || 20)))),
    find(c, spin) {
    let win = null; const k = Math.min(1, 900 / Math.max(c.width, c.height));
    const small = s => { const t = mk(Math.round(s.width * k), Math.round(s.height * k)), x = ctx(t); x.imageSmoothingQuality = k > .5 ? 'low' : 'high'; x.drawImage(s, 0, 0, t.width, t.height); return t; };
    const pool = [], xoay = {}; const t0 = small(c), take = (L, w, rot) => { if (L.length && (!win || w > win.w)) win = { L, w, k, rot }; };
    for (const soft of [false, true]) { if (soft && win && win.w >= 60) break; // chữ rõ thì một lượt là đủ, mờ mới nới ngưỡng
      for (const light of [false, true]) {
        if (light && win && win.w >= 250) break; // chữ tối nền sáng đã rõ, khỏi dò chữ sáng nền tối
        if (light && pool.length && pool[pool.length - 1].raw.length < 3) break; // khung hình trống, không có nét chữ nào
        const raw = [], L0 = scan(t0, light, soft, raw), m = light ? .77 : 1; take(L0, weigh(L0) * m, 0); if (soft && pool.length && pool[0].raw.length < 3) pool.length = 0; if (!soft || !pool.length) pool.push({ raw, light });
        for (const h of headings(raw)) { if (h <= 9 || h >= 171) continue; const s = xoay[h] = xoay[h] || spin(t0, 180 - h), L = scan(s, light, soft); take(L, weigh(L) * m, 180 - h); }
      }
    }
    if (!win) win = { L: [], w: 0, k, rot: 0 };
    const cut = (list, TH, one, src = c, K = win.k) => cat(list, TH, one, src, K);
    const all = win.L.sort((a, b) => b.n - a.n).slice(0, 16).sort((a, b) => a.cy - b.cy);
    if (win.rot) { const s = xoay[180 - win.rot], g = win.rot * Math.PI / 180, C = Math.cos(g), N = Math.sin(g); for (const l of all) { const x = l.cx - s.width / 2, y = l.cy - s.height / 2; l.cx = x * C + y * N + t0.width / 2; l.cy = -x * N + y * C + t0.height / 2; l.a -= g; } }
    return { canvas: () => cut(all, 30), rot: win.rot, n: all.length,
      // Từ dòng nhãn Serial Number đã cắt: phóng to vùng bên phải và ngay dưới nhãn rồi tìm dòng trong đó (số hay nằm dưới mã vạch). flip: chữ đang lộn ngược
      around(t, flip) {
        const q = t.geo, h = q.h, z = 24 / h, w = Math.min(1000, Math.round((q.len + h * 24) * z)), H = Math.round(h * 9.5 * z), o = mk(w, H), u = ctx(o), up = h * 1.6; u.fillStyle = '#808080'; u.fillRect(0, 0, w, H); u.imageSmoothingQuality = 'high';
        u.scale(z, z); u.translate(h * 1.5 + q.len / 2, up); u.rotate(-q.a + (flip ? Math.PI : 0)); u.drawImage(q.src, -q.cx, -q.cy);
        const k1 = Math.min(1, 900 / Math.max(w, H)), t1 = mk(Math.round(w * k1), Math.round(H * k1)), y0 = up * z * k1, h1 = h * z * k1, out = []; ctx(t1).drawImage(o, 0, 0, t1.width, t1.height);
        for (const soft of [false, true]) for (const l of scan(t1, false, soft)) if (l.cy > y0 - h1 * .8 && l.h > h1 * .45 && l.h < h1 * 2 && Math.abs(l.a) < .2 && l.cx > h1 * 1.5 && !out.some(p => Math.abs(p.cy - l.cy) < h1 * .5 && Math.abs(p.cx - l.cx) < Math.min(p.len, l.len) * .3)) out.push(l);
        return out.sort((a, b) => a.cy - b.cy).slice(0, 10).map(l => ({ c: cut([l], 19, true, o, k1), dy: (l.cy - y0) / h1, x: (l.cx - l.len / 2) / h1 - 1.5, len: l.len / h1, h: l.h / h1 }));
      },
      // Ảnh mờ, chữ bị vỡ: lấy góc của các chuỗi ngắn, xoay cả ảnh theo góc đó rồi tìm lại dòng (gom được nhóm số ở xa)
      *more() {
        const A = []; pool.flatMap(p => chains(p.raw, t0.width, 4).map(l => ({ l, light: p.light }))).sort((a, b) => b.l.n - a.l.n).forEach(({ l, light }) => { const d = l.a * 180 / Math.PI; if (A.length < 3 && !A.some(x => Math.abs(((x.d - d + 270) % 180) - 90) < 10)) A.push({ d, light }); });
        for (const { d, light } of A) { const s = spin(c, -d), t = small(s), L = scan(t, light, true).sort((a, b) => b.n - a.n).slice(0, 8).sort((a, b) => a.cy - b.cy); if (L.length) yield { S: L.map(l => cut([l], 19, true, s)), rot: -d }; }
      },
      // Cả tem: từ các dòng đã đọc ra chữ, lan sang các dòng ở gần thành một vùng, nắn thẳng, phóng đủ to rồi dò lại cho đủ mọi dòng, kể cả dòng số nhỏ dưới mã vạch
      sheet(S, P, flip) { // P: điểm tin cậy của từng dòng, 0 là bỏ
        let I = S.map((t, i) => ({ q: t.geo, p: P[i] })).filter(x => x.q && x.p > 0).sort((a, b) => b.p - a.p); if (!I.length) return null;
        const q0 = I[0].q, a = q0.a + (flip ? Math.PI : 0), src = q0.src; I = I.filter(x => x.q.src === src && Math.abs(Math.sin(x.q.a - q0.a)) < .14 && Math.cos(x.q.a - q0.a) > 0).map(x => { const [u, v] = turn(x.q.cx, x.q.cy, a); return { u, v, h: x.q.h, w: x.q.len / 2 }; });
        const G = [I.shift()]; for (let more = true; more;) { more = false; for (let i = I.length; i--;) { const x = I[i]; if (G.some(g => { const h = Math.max(g.h, x.h); return Math.abs(g.v - x.v) < h * 9 && Math.abs(g.u - x.u) < g.w + x.w + h * 14; })) { G.push(x); I.splice(i, 1); more = true; } } }
        const h = mid(G.map(g => g.h), .5), K = [[0, 0], [src.width, 0], [0, src.height], [src.width, src.height]].map(([x, y]) => turn(x, y, a)), U = K.map(k => k[0]), V = K.map(k => k[1]); // không lan ra ngoài ảnh
        const u0 = Math.max(Math.min(...U), Math.min(...G.map(g => g.u - g.w)) - h * 2), u1 = Math.min(Math.max(...U), Math.max(...G.map(g => g.u + g.w)) + h * 8), v0 = Math.max(Math.min(...V), Math.min(...G.map(g => g.v - g.h / 2)) - h * 3), v1 = Math.min(Math.max(...V), Math.max(...G.map(g => g.v + g.h / 2)) + h * 5);
        const z = Math.min(24 / h, 1500 / (u1 - u0), 1300 / (v1 - v0)), o = view(src, a, u0, v0, u1, v1, z), hz = h * z, out = [];
        for (const soft of [false, true]) for (const l of scan(o, !!q0.light, soft)) if (l.h > hz * .4 && l.h < hz * 3.2 && Math.abs(l.a) < .16 && !out.some(p => Math.abs(p.cy - l.cy) < Math.max(p.h, l.h) * .6 && Math.abs(p.cx - l.cx) < (p.len + l.len) * .4)) out.push(l);
        return { pic: o, h: hz, L: out.sort((p, q) => p.cy - q.cy).slice(0, 26).map(l => ({ c: cut([l], 19, true, o, 1), x0: l.cx - l.len / 2, x1: l.cx + l.len / 2, y: l.cy, h: l.h })),
          // Vùng [x0, y0, x1, y1] của ảnh pic, vẽ lại từ ảnh gốc cho nét; và bốn góc của vùng đó trên ảnh gốc
          crop: (x0, y0, x1, y1, th) => view(src, a, u0 + x0 / z, v0 + y0 / z, u0 + x1 / z, v0 + y1 / z, Math.min(1100 / ((x1 - x0) / z), Math.max(1, 30 / (th / z)))),
          spot: (x0, y0, x1, y1, th) => ({ src, a, th: th && th / z, u: u0 + (x0 + x1) / 2 / z, v: v0 + (y0 + y1) / 2 / z, w: (x1 - x0) / z, h: (y1 - y0) / z, light: q0.light }) };
      },
      strips: () => all.map(l => cut([l], 19, true)), chains: () => pool.flatMap(p => chains(p.raw, t0.width).map(l => ({ l, light: p.light }))).slice(0, 12).map(({ l, light }) => ({ c: cut([Object.assign(l, { light })], 19, true, c), a: l.a * 180 / Math.PI })) };
  } };
})(window);
