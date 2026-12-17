// GENESIS SKILL BANK — improved candidates for NA-CORE math skills.
// louvain and fft keep the original signature; lzc v2 takes (bits, lz76, rnd, reps) instead of (bits). Originals stay untouched in extracted/.
// Kept only if bench/compare.mjs + tests/verify_improved.py show a measured gain.

// ---- louvain v2 -------------------------------------------------------------
// Fixes: (1) reported Q omitted the i=j null-model term Σk_i²/(2m)² and was inflated by it;
//        (2) adds the aggregation phase (classic two-phase Louvain, Blondel et al. 2008) — original ran only local moving.
// Signature: louvain(W, n, alive, rnd) → {com: Int32Array (−1 for dead), Q, n}
// Domain: non-negative weights; self-loops W_ii are ignored. Negative weights throw (Newman Q is undefined for them).
export function louvain(W, n, alive, rnd) {
  for (let i = 0; i < n * n; i++) if (W[i] < 0) throw RangeError('louvain: negative weight at ' + i);
  const nodes = []; for (let i = 0; i < n; i++) if (alive[i]) nodes.push(i);
  const com = new Int32Array(n).fill(-1);
  if (!nodes.length) return { com, Q: 0, n: 0 };
  // working graph: adjacency lists over super-nodes
  let N = nodes.length;
  let adj = nodes.map(i => { const m = new Map(); for (const j of nodes) if (i !== j && W[i * n + j] > 0) m.set(nodes.indexOf(j), W[i * n + j]); return m; });
  let self = new Float64Array(N); // internal weight (counted twice, like degree)
  let member = nodes.map((_, k) => k); // original alive-node index → super-node
  let twoM = 0; const deg0 = new Float64Array(N);
  for (let a = 0; a < N; a++) { for (const w of adj[a].values()) deg0[a] += w; twoM += deg0[a]; }
  if (twoM <= 0) { nodes.forEach((v, k) => (com[v] = k)); return { com, Q: 0, n: N }; }
  for (let level = 0; level < 20; level++) {
    const k = new Float64Array(N); for (let a = 0; a < N; a++) { k[a] = self[a]; for (const w of adj[a].values()) k[a] += w; }
    const c = new Int32Array(N); for (let a = 0; a < N; a++) c[a] = a;
    const tot = Float64Array.from(k);
    const order = Array.from({ length: N }, (_, a) => a);
    let movedAny = false;
    for (let pass = 0; pass < 50; pass++) {
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      let moved = 0;
      for (const a of order) {
        const links = new Map();
        for (const [b, w] of adj[a]) links.set(c[b], (links.get(c[b]) || 0) + w);
        const old = c[a]; tot[old] -= k[a];
        let best = old, gain = (links.get(old) || 0) - tot[old] * k[a] / twoM;
        for (const [cc, w] of links) { const g = w - tot[cc] * k[a] / twoM; if (g > gain + 1e-12) { gain = g; best = cc; } }
        c[a] = best; tot[best] += k[a]; if (best !== old) moved++;
      }
      if (!moved) break; movedAny = true;
    }
    // relabel communities 0..K-1
    const lab = new Map(); for (let a = 0; a < N; a++) if (!lab.has(c[a])) lab.set(c[a], lab.size);
    member = member.map(s => lab.get(c[s]));
    if (!movedAny || lab.size === N) break;
    // aggregate
    const K = lab.size, nadj = Array.from({ length: K }, () => new Map()), nself = new Float64Array(K);
    for (let a = 0; a < N; a++) {
      const A = lab.get(c[a]); nself[A] += self[a];
      for (const [b, w] of adj[a]) { const B = lab.get(c[b]); if (A === B) nself[A] += w; else nadj[A].set(B, (nadj[A].get(B) || 0) + w); }
    }
    adj = nadj; self = nself; N = K;
  }
  // order communities by size (desc), like the original
  const sizes = new Map(); member.forEach(m => sizes.set(m, (sizes.get(m) || 0) + 1));
  const rank = new Map([...sizes.entries()].sort((x, y) => y[1] - x[1]).map(([m], r) => [m, r]));
  nodes.forEach((v, idx) => (com[v] = rank.get(member[idx])));
  // exact Newman modularity incl. diagonal null term
  const deg = new Float64Array(n); for (const i of nodes) for (const j of nodes) if (i !== j) deg[i] += W[i * n + j];
  let Q = 0; const ctot = new Float64Array(sizes.size), cin = new Float64Array(sizes.size);
  for (const i of nodes) { ctot[com[i]] += deg[i]; for (const j of nodes) if (i !== j && com[i] === com[j]) cin[com[i]] += W[i * n + j]; }
  for (let q = 0; q < ctot.length; q++) Q += cin[q] / twoM - (ctot[q] / twoM) ** 2;
  return { com, Q, n: sizes.size };
}

// ---- lzc v2 -----------------------------------------------------------------
// Original normalised by ONE Math.random shuffle → non-reproducible result (contradicts the engine's replay journal).
// v2: seeded shuffle(s); normaliser = mean LZ of `reps` surrogates (ratio-to-mean). reps=1 has the original's distribution;
// reps>1 lowers spread but is ~1 % lower for very short inputs (len 64, Jensen), negligible at len ≥ 2048.
export function lzc(bits, lz76, rnd, reps = 8) {
  const c = lz76(bits); let acc = 0;
  for (let r = 0; r < reps; r++) {
    const s = Uint8Array.from(bits);
    for (let h = s.length - 1; h > 0; h--) { const j = Math.floor(rnd() * (h + 1)); const t = s[h]; s[h] = s[j]; s[j] = t; }
    acc += lz76(s);
  }
  return c / Math.max(1, acc / reps);
}

// ---- fft v2 -----------------------------------------------------------------
// Same in-place radix-2 contract fft(re, im). Twiddles from a cached exact table instead of a recurrence.
const TW = new Map();
export function fft(re, im) {
  const n = re.length;
  let t = TW.get(n);
  if (!t) { t = { c: new Float64Array(n >> 1), s: new Float64Array(n >> 1) }; for (let k = 0; k < n >> 1; k++) { t.c[k] = Math.cos(-2 * Math.PI * k / n); t.s[k] = Math.sin(-2 * Math.PI * k / n); } TW.set(n, t); }
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let x = re[i]; re[i] = re[j]; re[j] = x; x = im[i]; im[i] = im[j]; im[j] = x; } }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, step = n / len;
    for (let p = 0; p < n; p += len) for (let k = 0; k < half; k++) {
      const wr = t.c[k * step], wi = t.s[k * step], u = p + k, v = u + half;
      const xr = re[v] * wr - im[v] * wi, xi = re[v] * wi + im[v] * wr;
      re[v] = re[u] - xr; im[v] = im[u] - xi; re[u] += xr; im[u] += xi;
    }
  }
}
