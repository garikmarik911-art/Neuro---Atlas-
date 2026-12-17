// Runs the ORIGINAL extracted NA-CORE Engine on fixed inputs and writes outputs for independent comparison in Python.
import E from '../extracted/na_core_engine.mjs';
import { writeFileSync } from 'node:fs';

const out = {};
const R = E.rng(12345);

// 1. FNV-1a known vectors
out.fnv = ['', 'a', 'foobar'].map(s => E.hex(E.fnvStr(s)));

// 2. RNG / gauss samples
out.rng = Array.from({ length: 20000 }, () => R());
const R2 = E.rng(777);
out.gauss = Array.from({ length: 20000 }, () => E.gauss(R2));
out.rng_repeat = [E.rng(42)(), E.rng(42)()];

// 3. FFT on several sizes
out.fft = [];
for (const n of [8, 256, 4096, 65536]) {
  const r = E.rng(n), re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = r() * 2 - 1;
  const x = Array.from(re);
  E.fft(re, im);
  out.fft.push({ n, x, re: Array.from(re), im: Array.from(im) });
}

// 4. PSD + band power
{
  const fs = 250, n = 2048, r = E.rng(9), x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = Math.sin(2 * Math.PI * 10 * i / fs) + 0.5 * Math.sin(2 * Math.PI * 22 * i / fs) + 0.3 * (r() - 0.5);
  const P = E.psd(x, fs);
  out.psd = { fs, x: Array.from(x), P: Array.from(P), bands: E.bandPower(P, fs, n) };
}

// 5. LZ76 on binary sequences
out.lz = [];
for (const [len, seed, p] of [[16, 1, 0.5], [100, 2, 0.5], [1000, 3, 0.5], [1000, 4, 0.1], [2000, 5, 0.5]]) {
  const r = E.rng(seed), s = Array.from({ length: len }, () => (r() < p ? 1 : 0));
  out.lz.push({ s, c: E.lz76(s) });
}
out.lz.push({ s: [0, 0, 0, 0, 0, 0, 0, 0], c: E.lz76([0, 0, 0, 0, 0, 0, 0, 0]) });
out.lz.push({ s: [0, 1, 0, 1, 0, 1, 0, 1], c: E.lz76([0, 1, 0, 1, 0, 1, 0, 1]) });
// Kaspar–Schuster paper example: 0001101001000101 → 6
{ const s = '0001101001000101'.split('').map(Number); out.lz.push({ s, c: E.lz76(s) }); }

// 6. pearson
{
  const r = E.rng(5), a = [], b = [];
  for (let i = 0; i < 500; i++) { const u = r(); a.push(u); b.push(0.6 * u + 0.4 * r()); }
  out.pearson = { a, b, r: E.pearson(a, b) };
}

// 7. graph metrics + louvain on random weighted graphs
out.graphs = [];
for (const [n, p, seed] of [[20, 0.25, 1], [51, 0.15, 2], [51, 0.3, 3]]) {
  const r = E.rng(seed), W = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (r() < p) { const w = 0.1 + r(); W[i * n + j] = W[j * n + i] = w; }
  const alive = new Uint8Array(n).fill(1);
  const A = E.binarize(W, n, alive, p);
  const gm = E.graphMetrics(A, n, alive);
  const lv = E.louvain(W, n, alive, E.rng(seed + 100));
  out.graphs.push({ n, dens: p, W: Array.from(W), A: Array.from(A), gm: { kbar: gm.kbar, C: gm.C, Cl: Array.from(gm.Cl), L: gm.L, E: gm.E, BC: Array.from(gm.BC), deg: Array.from(gm.deg), sigma: gm.sigma }, lv: { com: Array.from(lv.com), Q: lv.Q, n: lv.n } });
}

// 8. Hodgkin–Huxley: trajectory at several dt with constant current
out.hh = [];
for (const dt of [0.005, 0.01, 0.02, 0.05]) {
  const h = E.HH(); const V = [], spikes = [], spikes_interp = [];
  for (let t = 0, k = 0; t < 100 - 1e-9; t += dt, k++) { const v0 = h.y[0]; if (h.step(10, dt)) { spikes.push(h.t); spikes_interp.push(h.t - dt * h.y[0] / (h.y[0] - v0)); } if (Math.abs((h.t * 1000) % 1000) < 1e-6 || Math.abs(h.t - Math.round(h.t)) < 1e-9) V.push([+h.t.toFixed(6), h.y[0]]); }
  out.hh.push({ dt, spikes, spikes_interp, V });
}
{ const h = E.HH(); let c = 0; for (let t = 0; t < 100 - 1e-9; t += 0.1) c += h.step(10, 0.1) ? 1 : 0; out.hh_dt01 = c; }
out.fI = { I: [0, 5, 10, 20, 40], f: E.fICurve([0, 5, 10, 20, 40], 400) };

// 9. Kc formula
out.Kc = [1, 1.2, 2.4].map(df => E.Kc(df));

// 10. Journal hash chain tamper detection on a real Model
{
  const brain = { N: 4, list: [] };
  const SC = { adj: [[1, 1], [0, 1, 2, 1], [1, 1, 3, 1], [2, 1]] };
  const M = E.Model({ N: 4 }, SC, 7); const J = E.Journal(M);
  J.record('param', { k: 'K', v: 20 }); for (let i = 0; i < 5; i++) M.stepOnce(); J.record('lesion', { i: 2 });
  const okBefore = J.verifyChain();
  J.events[0].data.v = 21; const okAfter = J.verifyChain();
  out.journal = { okBefore, okAfterTamper: okAfter };
}

writeFileSync(new URL('../reports/na_engine_dump.json', import.meta.url), JSON.stringify(out));
console.log('dumped', Object.keys(out).join(','));
