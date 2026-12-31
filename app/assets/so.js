/* Bộ đọc số seri tự huấn luyện, chạy ngay trên máy: đọc từng dòng đã cắt sẵn, cao 32 điểm. Chịu được mờ, nghiêng nhẹ, dính vạch; dòng lộn ngược thì trả về rỗng.
   Chạy ở luồng riêng (Worker) nên không làm khựng camera. Trọng số nằm trong so.bin */
(function (g) {
  // Lõi tính bằng WebAssembly SIMD (nguồn: bo-doc/so.c), nhanh hơn bản JavaScript nhiều lần. Máy đời cũ không có SIMD thì dùng bản JavaScript, kết quả như nhau
  const LOI = 'AGFzbQEAAAABKgRgAX8Bf2AJf39/f39/f39/AGALf39/f39/f39/f38AYAd/f39/f39/AAMFBAABAgMEBQFwAQEBBQMBAAMGCAF/AUGQiAELByUFBm1lbW9yeQIAA2NhcAAABHRyb24AAQRsb2MzAAIEbG9jNwADCuElBF0BA39BACEBQQBBACgCgIiAgAAiAkGQiIGAACACG0E/akFAcSICIABqIgA2AoCIgIAAAkACQCAAQf//A2pBEHYiAD8AIgNNDQAgACADa0AAQX9GDQELIAIhAQsgAQvHEgQXfwh7AX8Ge0EAIQkCQCAAQQRIDQACQCACQQFIDQAgAkECdCEKIAFBAnQhCyABQQN0IQwgAUEEdCENIAFBDGwhDiACQQNsQQJ0IQ8gAkEBdEECdCEQIAFBAUghESADIRJBBCETQQAhFANAIBMhCSAHIBQgAmxBAnQiE2pBACAHGyIVIA9qIRYgFSAQaiEXIBUgCmohGCAGIBNqIhkgCmoiGiAKaiIbIApqIRwgBCAUQQJ0aiEdIAUhHkEAIR8DQCAd/QkABCIgISEgHf0JAAgiIiEjIB39CQAMIiQhJSAd/QkAACImIScgHiETIBIhFCABISgCQCARDQADQCAUIA5q/QkAACIpIBNBEGr9AAAAIir95gEgJf3kASElIBQgDGr9CQAAIisgKv3mASAj/eQBISMgFCALav0JAAAiLCAq/eYBICH95AEhISAU/QkAACItIBP9AAAAIi795gEgJ/3kASEnICkgLv3mASAk/eQBISQgKyAu/eYBICL95AEhIiAsIC795gEgIP3kASEgIC0gKv3mASAm/eQBISYgEyAKaiETIBRBBGohFCAoQX9qIigNAAsLAkAgFUUNACAWIB9BAnQiFGoiE/0AABAgJf3kASElIBP9AAAAICT95AEhJCAXIBRqIhP9AAAQICP95AEhIyAT/QAAACAi/eQBISIgGCAUaiIT/QAAECAh/eQBISEgE/0AAAAgIP3kASEgIBUgFGoiFP0AABAgJv3kASEmIBT9AAAAICf95AEhJwsCQCAIRQ0A/QwAAAAAAAAAAAAAAAAAAAAAIiogJf3rASElICogJP3rASEkICogI/3rASEjICogIv3rASEiICogIf3rASEhICogIP3rASEgICogJv3rASEmICogJ/3rASEnCyAZIB9BAnQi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';
  function nhanh(M, D) {
    const u8 = Uint8Array.from(atob(LOI), c => c.charCodeAt(0)); if (typeof WebAssembly === 'undefined' || !WebAssembly.validate(u8)) return null;
    const I = new WebAssembly.Instance(new WebAssembly.Module(u8)).exports, RONG = 1024; let p = 0;
    const L = M.L.map(l => ({ l, w: I.cap(l.o * l.i * l.kh * l.kw * 4), b: I.cap(l.o * 4) })), B = [0, 1, 2].map(() => I.cap(320 * RONG * 4)), tam = I.cap((RONG + 16) * 34 * 4); if (!tam) return null; const F = new Float32Array(I.memory.buffer);
    L.forEach(({ l, w, b }) => { const nw = l.o * l.i * l.kh * l.kw; for (let i = 0; i < nw; i++) F[(w >> 2) + i] = D[p++] * l.s; for (let i = 0; i < l.o; i++) F[(b >> 2) + i] = D[p++] * l.t; });
    return (x, W) => {
      F.set(x, B[0] >> 2); let k = 0, H = 32, giu = 0;
      L.forEach(({ l, w, b }, j) => {
        const nx = L[j + 1], a = B[k % 3], y = B[(k + 1) % 3]; if (nx && nx.l.k === 'r') giu = a;
        if (l.kh === 3) { I.loc3(l.o, H, W, l.sh, l.sw, w, b, a, y, tam, l.dw ? 0 : 1); H = (H - 1) / l.sh + 1 | 0; W = (W - 1) / l.sw + 1 | 0; }
        else if (l.kw === 7) I.loc7(l.o, W, w, b, a, y, tam);
        else if (l.kh === 4) { I.tron(l.o, l.i * 4, W, w, b, a, y, 0, 1); H = 1; }
        else I.tron(l.o, l.i, H * W, w, b, a, y, l.k === 'r' ? giu : 0, l.k === 'h' ? 0 : 1);
        k++;
      });
      const o = B[k % 3] >> 2, C = M.L[M.L.length - 1].o; return [F.subarray(o, o + C * W), C, 1, W];
    };
  }
  function engine(buf, cham) { // cham: buộc dùng bản JavaScript, để kiểm tra hai bản ra như nhau
    const n = new Uint32Array(buf, 0, 1)[0], M = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), D = new Int16Array(buf, 4 + n); let lam = null, co = false; try { lam = cham ? null : nhanh(M, D); } catch (e) { lam = null; }
    const nap = () => { let p = 0; co = true; M.L.forEach(l => { const nw = l.o * l.i * l.kh * l.kw; l.w = Float32Array.from(D.subarray(p, p += nw), v => v * l.s); l.b = Float32Array.from(D.subarray(p, p += l.o), v => v * l.t); }); };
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
      if (lam && W % 32 === 0 && W <= 1024) return lam(x, W); if (!co) nap();
      let t = [x, 1, 32, W], keep = null;
      M.L.forEach((l, i) => { const nx = M.L[i + 1]; if (nx && nx.k === 'r') keep = t[0]; const u = conv(l, ...t); if (l.k === 'r') for (let j = 0; j < u[0].length; j++) u[0][j] += keep[j]; if (l.k !== 'h') relu(u[0]); t = u; }); return t;
    }
    // Mỗi ký tự kèm độ chắc (p), phương án thứ hai (d, q) và vị trí giữa chữ trên dòng (t, tính theo điểm)
    function read(x, W) {
      const [y, C, , T] = run(x, W), out = []; let last = 0, t0 = 0;
      for (let t = 0; t < T; t++) {
        let mx = -1e9; for (let c = 0; c < C; c++) mx = Math.max(mx, y[c * T + t]); let sum = 0; const P = new Float32Array(C); for (let c = 0; c < C; c++) sum += P[c] = Math.exp(y[c * T + t] - mx); let a = 0, b = 1; for (let c = 0; c < C; c++) { P[c] /= sum; if (P[c] > P[a]) a = c; } b = a === 1 ? 2 : 1; for (let c = 1; c < C; c++) if (c !== a && P[c] > P[b]) b = c;
        if (a && a !== last) { t0 = t; out.push({ c: M.ch[a - 1], p: P[a], d: M.ch[b - 1], q: P[b], t: t * 4 + 2 }); } else if (a) { const o = out[out.length - 1]; o.t = (t0 + t) * 2 + 2; if (P[a] > o.p) Object.assign(o, { p: P[a], d: M.ch[b - 1], q: Math.max(P[b], o.q) }); } last = a;
      }
      return out;
    }
    return { run, read, nhanh: !!lam };
  }
  g.SoEngine = engine;
  if (typeof document === 'undefined' && g.postMessage) { let E; g.onmessage = e => { const m = e.data; if (m.bin) { E = engine(m.bin); return g.postMessage({ id: 0 }); } g.postMessage({ id: m.id, out: m.list.map(v => E.read(v.x, v.w)) }); }; return; }
  // Phía trang chính: chia các dòng cho vài luồng cùng đọc
  let P = null, id = 0; const wait = new Map();
  const boot = () => P || (P = (async () => {
    const [js, bin] = await Promise.all([fetch('so.js').then(r => r.text()), fetch('so.bin').then(r => { if (!r.ok) throw new Error('so.bin'); return r.arrayBuffer(); })]);
    const u = URL.createObjectURL(new Blob([js], { type: 'text/javascript' })), n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
    return Promise.all(Array.from({ length: n }, async () => {
      const w = new Worker(u); await new Promise((ok, no) => { w.onmessage = ok; w.onerror = no; w.postMessage({ bin }); });
      w.onmessage = e => { const f = wait.get(e.data.id); wait.delete(e.data.id); f && f(e.data.out); }; return w;
    }));
  })().catch(e => { P = null; throw e; }));
  const pack = (c, flip) => { const W = c.width, d = c.getContext('2d').getImageData(0, 0, W, 32).data, w = Math.max(64, Math.ceil((W + 8) / 32) * 32), x = new Float32Array(32 * w); for (let y = 0; y < 32; y++) for (let i = 0; i < W; i++) x[y * w + i] = 1 - d[(flip ? (31 - y) * W + W - 1 - i : y * W + i) * 4] / 255; return { x, w }; };
  // Dòng nào đã đọc theo chiều đó rồi thì lấy lại kết quả. l.w: bề rộng của dòng, tính theo điểm
  const doc = new WeakMap();
  async function read(list, flip) {
    const w = await boot(), f = flip ? 1 : 0, moi = list.filter(c => !(doc.get(c) || [])[f]);
    if (moi.length) {
      const G = w.map(() => ({ L: [], n: 0 })); moi.slice().sort((a, b) => b.width - a.width).forEach(c => { const g = moi.length < 3 ? G[0] : G.reduce((a, b) => b.n < a.n ? b : a); g.L.push(c); g.n += c.width + 40; });
      await Promise.all(G.map((g, i) => g.L.length && new Promise(ok => { const k = ++id, L = g.L.map(c => pack(c, flip)); wait.set(k, out => { g.L.forEach((c, j) => { const l = out[j], o = doc.get(c) || []; l.w = c.width; o[f] = l; doc.set(c, o); }); ok(); }); w[i].postMessage({ id: k, list: L }, L.map(l => l.x.buffer)); })));
    }
    return list.map(c => doc.get(c)[f]);
  }
  g.So = { boot, read };
})(typeof self === 'undefined' ? globalThis : self);
