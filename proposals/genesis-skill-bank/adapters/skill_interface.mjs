// GENESIS SKILL BANK — standard component interface v1.
// Every bank entry is exposed as:
//   { id, version, kind: 'universal'|'app-specific', origin:{repo,commit,path,sha256,range?}, license, deps:[],
//     io:{in, out},                // human-readable schema
//     run(input) → output,         // pure where possible; no network, no eval
//     status }                     // CANDIDATE | VERIFIED | HOLD (owner approval) | REJECTED
// Adapters wrap ORIGINAL code; they never modify it.
import E from '../extracted/na_core_engine.mjs';
import * as V2 from './na_math_improved.mjs';
import { createBus } from '../extracted/na_bus.mjs';

const NA = { repo: 'garikmarik911-art/Neuro---Atlas-', commit: '25b284d', path: 'index.html' };
const NA193 = { repo: 'garikmarik911-art/Neuro---Atlas-', commit: '25b284d', path: 'BrainTripleView_v193.html' };
const own = 'no license file in repo — owner code (Maris); internal reuse only until a license is chosen';

const f64 = a => Float64Array.from(a);
export const SKILLS = [
  { id: 'math.fft.radix2', version: '1.0.0', kind: 'universal', origin: NA, license: own, deps: [], io: { in: '{re:number[2^k], im?:number[]}', out: '{re,im}' },
    run: ({ re, im }) => { const r = f64(re), i = im ? f64(im) : new Float64Array(re.length); E.fft(r, i); return { re: r, im: i }; } },
  { id: 'signal.psd.hann', version: '1.0.0', kind: 'universal', origin: NA, license: own, deps: ['math.fft.radix2'], io: { in: '{x:number[2^k], fs}', out: 'Float64Array one-sided density (no Nyquist bin)' },
    run: ({ x, fs }) => E.psd(f64(x), fs) },
  { id: 'signal.bandpower.eeg', version: '1.0.0', kind: 'universal', origin: NA, license: own, deps: ['signal.psd.hann'], io: { in: '{P, fs, n}', out: '[δ,θ,α,β,γ] power' },
    run: ({ P, fs, n }) => E.bandPower(P, fs, n) },
  { id: 'complexity.lz76', version: '1.0.0', kind: 'universal', origin: NA, license: own, deps: [], io: { in: 'bits:0/1[]', out: 'int phrase count' }, run: bits => E.lz76(bits) },
  { id: 'complexity.lzc.normalized', version: '2.0.0', kind: 'universal', origin: { ...NA, improved: 'adapters/na_math_improved.mjs#lzc' }, license: own, deps: ['complexity.lz76', 'rand.mulberry'],
    io: { in: '{bits, seed, reps=8}', out: 'LZc / mean(LZc of shuffles)' }, caveat: 'reps>1 ≈1 % lower than v1 for len≈64 (ratio-to-mean); negligible at len≥2048. reps=1 = v1 distribution, seeded.', run: ({ bits, seed = 2070, reps = 8 }) => V2.lzc(bits, E.lz76, E.rng(seed), reps) },
  { id: 'stats.pearson', version: '1.0.0', kind: 'universal', origin: NA, license: own, deps: [], io: { in: '{a,b}', out: 'r' }, run: ({ a, b }) => E.pearson(a, b) },
  { id: 'rand.mulberry', version: '1.0.0', kind: 'universal', origin: NA, license: own, deps: [], io: { in: '{seed, n}', out: 'number[n] in [0,1)' },
    run: ({ seed, n }) => { const r = E.rng(seed); return Array.from({ length: n }, r); } },
  { id: 'rand.gauss.boxmuller', version: '1.0.0', kind: 'universal', origin: NA, license: own, deps: ['rand.mulberry'], io: { in: '{seed,n}', out: 'N(0,1)[]' },
    run: ({ seed, n }) => { const r = E.rng(seed); return Array.from({ length: n }, () => E.gauss(r)); } },
  { id: 'hash.fnv1a32', version: '1.0.0', kind: 'universal', origin: NA, license: own, deps: [], io: { in: 'string', out: 'hex8' }, run: s => E.hex(E.fnvStr(s)) },
  { id: 'graph.metrics', version: '1.0.0', kind: 'universal', origin: NA, license: own, deps: [], io: { in: '{A:0/1 n×n, n, alive}', out: '{deg,kbar,C,Cl,L,E,BC,sigma}' },
    run: ({ A, n, alive }) => E.graphMetrics(Uint8Array.from(A), n, alive ? Uint8Array.from(alive) : new Uint8Array(n).fill(1)) },
  { id: 'graph.binarize.density', version: '1.0.0', kind: 'universal', origin: NA, license: own, deps: [], io: { in: '{W,n,alive,density}', out: 'Uint8Array adjacency' },
    run: ({ W, n, alive, density }) => E.binarize(f64(W), n, alive ? Uint8Array.from(alive) : new Uint8Array(n).fill(1), density) },
  { id: 'graph.louvain', version: '2.0.0', kind: 'universal', origin: { ...NA, improved: 'adapters/na_math_improved.mjs#louvain' }, license: own, deps: ['rand.mulberry'],
    io: { in: '{W (≥0),n,alive,seed}', out: '{com,Q,n}' }, caveat: 'Non-negative weights only (throws otherwise); self-loops ignored.', run: ({ W, n, alive, seed = 1 }) => V2.louvain(f64(W), n, alive ? Uint8Array.from(alive) : new Uint8Array(n).fill(1), E.rng(seed)) },
  { id: 'neuro.hodgkin-huxley.rk4', version: '1.0.1', kind: 'universal', origin: NA, license: own, deps: [], io: { in: '{I µA/cm², T ms, dt ms}', out: '{spikes:t[], V:number[]}' },
    caveat: 'dt ≤ 0.05 ms enforced: at dt=0.1 RK4 gives 2 spikes instead of 7 (I=10, 100 ms). Spike times from step crossings are quantised to dt; adapter interpolates the 0 mV crossing.',
    run: ({ I, T, dt = 0.02 }) => { if (!(dt > 0 && dt <= 0.05)) throw RangeError('HH: dt must be in (0, 0.05] ms'); const h = E.HH(), sp = [], V = []; for (let t = 0; t < T - 1e-9; t += dt) { if (h.step(I, dt)) sp.push(h.t); V.push(h.y[0]); } return { spikes: sp, V }; } },
  { id: 'neuro.fI-curve', version: '1.0.0', kind: 'universal', origin: NA, license: own, deps: ['neuro.hodgkin-huxley.rk4'], io: { in: '{I:number[], T}', out: 'Hz[]' }, run: ({ I, T = 400 }) => E.fICurve(I, T) },
  { id: 'dyn.kuramoto.network', version: '1.0.0', kind: 'universal', origin: NA, license: own, deps: ['rand.mulberry', 'rand.gauss.boxmuller'],
    io: { in: '{adj (flat [j,w,...] per node), K, sigma, f0, df, steps, seed}', out: '{r: order parameter series}' },
    run: ({ adj, K = 13, sigma = 2.2, f0 = 10, df = 1.2, steps = 1000, seed = 1 }) => { const M = E.Model({ N: adj.length }, { adj }, seed); Object.assign(M, { K, sigma, f0, df }); const r = []; for (let i = 0; i < steps; i++) { M.stepOnce(); if (i % 10 === 0) r.push(M.order()); } return { r }; } },
  { id: 'dyn.kuramoto.Kc', version: '1.0.0', kind: 'universal', origin: NA, license: own, deps: [], io: { in: 'df (Hz, Gaussian sd)', out: 'Kc (rad/s), mean-field' }, run: df => E.Kc(df) },
  { id: 'prov.journal.hashchain', version: '1.0.0', kind: 'universal', origin: NA, license: own, deps: ['hash.fnv1a32'], io: { in: 'model with step/hash/apply', out: 'journal{record,verifyChain,replay}' }, run: model => E.Journal(model),
    caveat: 'FNV-1a 32-bit is a checksum, not cryptographic: detects accidents, not a forger. Use fortress.gate / durable for adversarial integrity.' },
  { id: 'bus.events.topic', version: '1.0.0', kind: 'universal', origin: { ...NA193, module: '93_hq (bus part)' }, license: own, deps: [], io: { in: '-', out: '{emit,on,history,count,hash}' }, run: () => createBus() },
];
export const byId = id => SKILLS.find(s => s.id === id);
