// Comparative measurements ORIGINAL vs IMPROVED (speed, memory, raw outputs for accuracy checks in Python).
import E from '../extracted/na_core_engine.mjs';
import * as V2 from '../adapters/na_math_improved.mjs';
import { writeFileSync } from 'node:fs';

const now = () => Number(process.hrtime.bigint()) / 1e6;
function bench(fn, reps) { const t = []; for (let r = 0; r < reps; r++) { const a = now(); fn(); t.push(now() - a); } t.sort((x, y) => x - y); return { median_ms: t[t.length >> 1], p95_ms: t[Math.floor(t.length * 0.95)] }; }
function heap(fn) { global.gc && global.gc(); const a = process.memoryUsage().heapUsed; const keep = fn(); const b = process.memoryUsage().heapUsed; return { heap_delta_kb: Math.round((b - a) / 1024), keep: !!keep }; }

const out = { env: { node: process.version, platform: process.platform }, louvain: [], lzc: {}, fft: [] };

// ---- Louvain on 30 random weighted graphs of the app's size (51 nodes)
for (let g = 0; g < 30; g++) {
  const n = 51, p = 0.08 + 0.01 * (g % 15), r = E.rng(1000 + g), W = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (r() < p) { const w = 0.1 + r(); W[i * n + j] = W[j * n + i] = w; }
  const alive = new Uint8Array(n).fill(1);
  const o = E.louvain(W, n, alive, E.rng(g)), v = V2.louvain(W, n, alive, E.rng(g));
  out.louvain.push({ n, W: Array.from(W), orig: { com: Array.from(o.com), Q: o.Q }, v2: { com: Array.from(v.com), Q: v.Q } });
}
{
  const n = 51, r = E.rng(5), W = new Float64Array(n * n); for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (r() < 0.15) W[i * n + j] = W[j * n + i] = 0.1 + r();
  const al = new Uint8Array(n).fill(1);
  out.louvain_speed = { orig: bench(() => E.louvain(W, n, al, E.rng(1)), 200), v2: bench(() => V2.louvain(W, n, al, E.rng(1)), 200),
    orig_mem: heap(() => E.louvain(W, n, al, E.rng(1))), v2_mem: heap(() => V2.louvain(W, n, al, E.rng(1))) };
}

// ---- LZc reproducibility: same input called 50 times
{
  const r = E.rng(3), bits = Array.from({ length: 2048 }, () => (r() < 0.3 ? 1 : 0));
  const o = Array.from({ length: 50 }, () => E.lzc(bits));
  const v = Array.from({ length: 50 }, () => V2.lzc(bits, E.lz76, E.rng(2070), 8));
  const vs = Array.from({ length: 50 }, (_, i) => V2.lzc(bits, E.lz76, E.rng(i), 8)); // different seeds: estimator spread
  const sd = a => { const m = a.reduce((x, y) => x + y) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
  out.lzc = { orig_sd_same_input: sd(o), v2_sd_same_seed: sd(v), v2_sd_across_seeds: sd(vs), orig_mean: o.reduce((x, y) => x + y) / 50, v2_mean: vs.reduce((x, y) => x + y) / 50,
    speed: { orig: bench(() => E.lzc(bits), 30), v2: bench(() => V2.lzc(bits, E.lz76, E.rng(1), 8), 30) } };
}

// ---- FFT speed + outputs for accuracy
for (const n of [2048, 16384, 65536, 262144]) {
  const r = E.rng(n), x = Float64Array.from({ length: n }, () => r() * 2 - 1);
  const a = Float64Array.from(x), ai = new Float64Array(n), b = Float64Array.from(x), bi = new Float64Array(n);
  E.fft(a, ai); V2.fft(b, bi);
  const reps = n <= 16384 ? 200 : 20;
  const so = bench(() => { const re = Float64Array.from(x), im = new Float64Array(n); E.fft(re, im); }, reps);
  const sv = bench(() => { const re = Float64Array.from(x), im = new Float64Array(n); V2.fft(re, im); }, reps);
  out.fft.push({ n, speed_orig: so, speed_v2: sv, x: n <= 65536 ? Array.from(x) : null, orig: n <= 65536 ? [Array.from(a), Array.from(ai)] : null, v2: n <= 65536 ? [Array.from(b), Array.from(bi)] : null });
}

// ---- HH step cost (kept original; measured for the registry)
{ const h = E.HH(); out.hh_speed = bench(() => { for (let i = 0; i < 5000; i++) h.step(10, 0.02); }, 20); out.hh_speed.note = '5000 RK4 steps (100 ms simulated)'; }
// ---- Kuramoto model step cost on a 51-node ring-ish graph
{
  const n = 51, adj = Array.from({ length: n }, (_, i) => [(i + 1) % n, 1, (i + n - 1) % n, 1, (i + 5) % n, 0.5, (i + n - 5) % n, 0.5]);
  const M = E.Model({ N: n }, { adj }, 1); out.kuramoto_speed = bench(() => { for (let i = 0; i < 1000; i++) M.stepOnce(); }, 20); out.kuramoto_speed.note = '1000 Euler–Maruyama steps, 51 oscillators';
}

writeFileSync(new URL('../reports/compare_dump.json', import.meta.url), JSON.stringify(out));
console.log(JSON.stringify({ louvain_speed: out.louvain_speed, lzc: out.lzc, fft: out.fft.map(f => ({ n: f.n, o: f.speed_orig.median_ms, v: f.speed_v2.median_ms })), hh: out.hh_speed, kur: out.kuramoto_speed }, null, 1));
