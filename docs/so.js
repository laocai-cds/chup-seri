/* Bộ đọc số seri tự huấn luyện, chạy ngay trên máy: đọc từng dòng đã cắt sẵn, cao 32 điểm. Chịu được mờ, nghiêng nhẹ, dính vạch; dòng lộn ngược thì trả về rỗng.
   Chạy ở luồng riêng (Worker) nên không làm khựng camera. Trọng số nằm trong so.bin */
(function (g) {
  function engine(buf) {
    const n = new Uint32Array(buf, 0, 1)[0], M = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), D = new Int16Array(buf, 4 + n); let p = 0;
    M.L.forEach(l => { const nw = l.o * l.i * l.kh * l.kw; l.w = Float32Array.from(D.subarray(p, p += nw), v => v * l.s); l.b = Float32Array.from(D.subarray(p, p += l.o), v => v * l.t); });
    function conv(l, x, C, H, W) {
      const h = Math.floor((H + 2 * l.ph - l.kh) / l.sh) + 1, w = Math.floor((W + 2 * l.pw - l.kw) / l.sw) + 1, N = h * w, y = new Float32Array(l.o * N), S = H * W;
      for (let o = 0; o < l.o; o++) {
        const Y = y.subarray(o * N, o * N + N); Y.fill(l.b[o]);
        for (let i = 0; i < l.i; i++) {
          const base = (l.dw ? o : i) * S;
          for (let a = 0; a < l.kh; a++) for (let b = 0; b < l.kw; b++) {
            const k = l.w[((o * l.i + i) * l.kh + a) * l.kw + b]; if (!k) continue;
            const c0 = Math.max(0, Math.ceil((l.pw - b) / l.sw)), c1 = Math.min(w, Math.floor((W - 1 + l.pw - b) / l.sw) + 1);
            for (let r = 0; r < h; r++) { const s = r * l.sh - l.ph + a; if (s < 0 || s >= H) continue; let q = base + s * W + c0 * l.sw - l.pw + b; const e = r * w + c1; if (l.sw === 1) for (let t = r * w + c0; t < e; t++, q++) Y[t] += k * x[q]; else for (let t = r * w + c0; t < e; t++, q += l.sw) Y[t] += k * x[q]; }
          }
        }
      }
      return [y, l.o, h, w];
    }
    const relu = y => { for (let i = 0; i < y.length; i++) if (y[i] < 0) y[i] = 0; };
    function run(x, W) {
      let t = [x, 1, 32, W], keep = null;
      M.L.forEach((l, i) => { const nx = M.L[i + 1]; if (nx && nx.k === 'r') keep = t[0]; const u = conv(l, ...t); if (l.k === 'r') for (let j = 0; j < u[0].length; j++) u[0][j] += keep[j]; if (l.k !== 'h') relu(u[0]); t = u; }); return t;
    }
    // Mỗi ký tự kèm độ chắc và phương án thứ hai
    function read(x, W) {
      const [y, C, , T] = run(x, W), out = []; let last = 0;
      for (let t = 0; t < T; t++) {
        let mx = -1e9; for (let c = 0; c < C; c++) mx = Math.max(mx, y[c * T + t]); let sum = 0; const P = new Float32Array(C); for (let c = 0; c < C; c++) sum += P[c] = Math.exp(y[c * T + t] - mx); let a = 0, b = 1; for (let c = 0; c < C; c++) { P[c] /= sum; if (P[c] > P[a]) a = c; } b = a === 1 ? 2 : 1; for (let c = 1; c < C; c++) if (c !== a && P[c] > P[b]) b = c;
        if (a && a !== last) out.push({ c: M.ch[a - 1], p: P[a], d: M.ch[b - 1], q: P[b] }); else if (a && P[a] > out[out.length - 1].p) Object.assign(out[out.length - 1], { p: P[a], d: M.ch[b - 1], q: Math.max(P[b], out[out.length - 1].q) }); last = a;
      }
      return out;
    }
    return { run, read };
  }
  g.SoEngine = engine;
  if (typeof document === 'undefined' && g.postMessage) { let E; g.onmessage = e => { const m = e.data; if (m.bin) { E = engine(m.bin); return g.postMessage({ id: 0 }); } g.postMessage({ id: m.id, out: m.list.map(v => E.read(v.x, v.w)) }); }; return; }
  // Phía trang chính
  let P = null, id = 0; const wait = new Map();
  const boot = () => P || (P = (async () => {
    const [js, bin] = await Promise.all([fetch('so.js').then(r => r.text()), fetch('so.bin').then(r => { if (!r.ok) throw new Error('so.bin'); return r.arrayBuffer(); })]);
    const w = new Worker(URL.createObjectURL(new Blob([js], { type: 'text/javascript' }))); await new Promise((ok, no) => { w.onmessage = ok; w.onerror = no; w.postMessage({ bin }, [bin]); });
    w.onmessage = e => { const f = wait.get(e.data.id); wait.delete(e.data.id); f && f(e.data.out); }; return w;
  })().catch(e => { P = null; throw e; }));
  const pack = (c, flip) => { const W = c.width, d = c.getContext('2d').getImageData(0, 0, W, 32).data, w = Math.max(48, W + 8), x = new Float32Array(32 * w); for (let y = 0; y < 32; y++) for (let i = 0; i < W; i++) x[y * w + i] = 1 - d[(flip ? (31 - y) * W + W - 1 - i : y * W + i) * 4] / 255; return { x, w }; };
  g.So = { boot, read: async (list, flip) => { const w = await boot(), L = list.map(c => pack(c, flip)); return new Promise(ok => { const k = ++id; wait.set(k, ok); w.postMessage({ id: k, list: L }, L.map(l => l.x.buffer)); }); } };
})(typeof self === 'undefined' ? globalThis : self);
