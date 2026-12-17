"""Independent verification of NA-CORE Engine outputs against reference implementations
(numpy, scipy, networkx, own textbook LZ76, scipy high-precision ODE). Writes reports/na_engine_verification.json."""
import json, math, sys
import numpy as np, scipy.signal, scipy.stats, scipy.integrate, networkx as nx

D = json.load(open(sys.argv[1]))
res = []
def rec(skill, check, value, threshold, ok, note=''):
    res.append(dict(skill=skill, check=check, value=value, threshold=threshold, verdict='PASS' if ok else 'FAIL', note=note))

# FNV-1a published test vectors
exp = ['811c9dc5', 'e40c292c', 'bf9cf968']
rec('fnv1a', 'test vectors "", "a", "foobar"', D['fnv'], exp, D['fnv'] == exp)

# RNG uniformity + determinism
u = np.array(D['rng'])
ks = scipy.stats.kstest(u, 'uniform')
rec('rng', 'KS vs U(0,1), n=20000 (p-value)', round(ks.pvalue, 4), '>0.01', ks.pvalue > 0.01)
rec('rng', 'same seed → same value', D['rng_repeat'], 'equal', D['rng_repeat'][0] == D['rng_repeat'][1])
lag = np.corrcoef(u[:-1], u[1:])[0, 1]
rec('rng', 'lag-1 autocorrelation', round(lag, 5), '|r|<0.03', abs(lag) < 0.03)
g = np.array(D['gauss'])
ksg = scipy.stats.kstest(g, 'norm')
rec('gauss', 'KS vs N(0,1) (p-value)', round(ksg.pvalue, 4), '>0.01', ksg.pvalue > 0.01, f'mean={g.mean():.4f} sd={g.std():.4f}')

# FFT vs numpy
for f in D['fft']:
    ref = np.fft.fft(np.array(f['x']))
    got = np.array(f['re']) + 1j * np.array(f['im'])
    rel = float(np.max(np.abs(got - ref)) / np.max(np.abs(ref)))
    rec('fft', f'radix-2 N={f["n"]} max rel error vs numpy', rel, '<1e-9', rel < 1e-9)

# PSD vs scipy periodogram with the same (symmetric) Hann window, density scaling, one-sided
p = D['psd']; x = np.array(p['x']); n = len(x)
fr, Pref = scipy.signal.periodogram(x, fs=p['fs'], window=scipy.signal.windows.hann(n, sym=True), detrend='constant', scaling='density', return_onesided=True)
Pgot = np.array(p['P'])
rel = float(np.max(np.abs(Pgot - Pref[:n // 2])) / np.max(Pref))
rec('psd', 'Hann periodogram vs scipy (density, one-sided), max rel err', rel, '<1e-9', rel < 1e-9, 'Nyquist bin omitted by design')
peak = fr[np.argmax(Pgot)]
rec('psd', 'peak frequency of 10 Hz test tone', float(peak), '10±0.13 Hz', abs(peak - 10) <= p['fs'] / n)
alpha = p['bands'][2]; tot = sum(p['bands'])
rec('bandPower', 'alpha share for 10 Hz tone', round(alpha / tot, 3), '>0.6', alpha / tot > 0.6)

# LZ76 vs textbook Kaspar–Schuster (written independently here from the 1987 algorithm)
def lz76_ref(s):
    s = ''.join(map(str, s)); n = len(s)
    if n < 2: return n
    c, i = 1, 1   # first symbol is a phrase
    while i < n:
        l = 1
        while i + l <= n and s[i:i + l] in s[0:i + l - 1]:
            l += 1
        c += 1; i += l
    return c
bad = [(len(t['s']), t['c'], lz76_ref(t['s'])) for t in D['lz'] if t['c'] != lz76_ref(t['s'])]
rec('lz76', f'{len(D["lz"])} sequences vs textbook LZ76', 'mismatches: %d' % len(bad), '0', not bad, str(bad[:4]))
ks_ex = [t for t in D['lz'] if ''.join(map(str, t['s'])) == '0001101001000101'][0]
rec('lz76', 'Kaspar–Schuster 1987 worked example 0001101001000101', ks_ex['c'], 6, ks_ex['c'] == 6)

# Pearson
r_ref = np.corrcoef(D['pearson']['a'], D['pearson']['b'])[0, 1]
rec('pearson', 'vs numpy corrcoef', abs(D['pearson']['r'] - r_ref), '<1e-12', abs(D['pearson']['r'] - r_ref) < 1e-12)

# Graph metrics + Louvain vs networkx
for gi, G in enumerate(D['graphs']):
    n = G['n']; A = np.array(G['A']).reshape(n, n); W = np.array(G['W']).reshape(n, n)
    H = nx.from_numpy_array(A)
    # binarize: keeps the strongest edges so that density ≈ requested, threshold = k-th largest weight
    w = np.sort(W[np.triu_indices(n, 1)][W[np.triu_indices(n, 1)] > 0])[::-1]
    k = max(1, round(G['dens'] * n * (n - 1) / 2)); thr = w[min(len(w) - 1, k - 1)]
    A_ref = ((W >= thr) & (W > 0)).astype(int); np.fill_diagonal(A_ref, 0)
    rec('binarize', f'graph{gi} adjacency vs numpy top-k threshold', int((A_ref != A).sum()), '0 differing cells', int((A_ref != A).sum()) == 0)
    C_ref = nx.average_clustering(H)
    rec('graphMetrics', f'graph{gi} n={n} mean clustering vs networkx', abs(G['gm']['C'] - C_ref), '<1e-12', abs(G['gm']['C'] - C_ref) < 1e-12)
    E_ref = nx.global_efficiency(H)
    rec('graphMetrics', f'graph{gi} global efficiency vs networkx', abs(G['gm']['E'] - E_ref), '<1e-12', abs(G['gm']['E'] - E_ref) < 1e-12)
    # characteristic path length over reachable pairs
    d = dict(nx.all_pairs_shortest_path_length(H)); tot = cnt = 0
    for a in d:
        for b, l in d[a].items():
            if a != b: tot += l; cnt += 1
    L_ref = tot / cnt
    rec('graphMetrics', f'graph{gi} char. path length vs networkx', abs(G['gm']['L'] - L_ref), '<1e-12', abs(G['gm']['L'] - L_ref) < 1e-12)
    bc = nx.betweenness_centrality(H, normalized=True)
    err = max(abs(G['gm']['BC'][k] - bc[k]) for k in range(n))
    rec('graphMetrics', f'graph{gi} betweenness vs networkx (normalized)', err, '<1e-9', err < 1e-9)
    # Louvain: recompute modularity of returned partition independently
    HW = nx.from_numpy_array(W)
    comms = {}
    for v, c in enumerate(G['lv']['com']): comms.setdefault(c, set()).add(v)
    Q_ref = nx.community.modularity(HW, comms.values(), weight='weight')
    rec('louvain', f'graph{gi} reported Q vs networkx modularity of same partition', abs(G['lv']['Q'] - Q_ref), '<1e-9', abs(G['lv']['Q'] - Q_ref) < 1e-9)
    best = max(nx.community.modularity(HW, nx.community.louvain_communities(HW, weight='weight', seed=s), weight='weight') for s in range(10))
    rec('louvain', f'graph{gi} TRUE Q of partition vs networkx Louvain best-of-10', round(Q_ref / best, 4), 'ratio ≥0.9', Q_ref / best >= 0.9, 'single-level local moving only (no aggregation phase)')

# Hodgkin–Huxley vs high-precision reference (scipy Radau, rtol 1e-10)
def a_m(V): x = V + 40; return 1.0 if abs(x) < 1e-6 else 0.1 * x / (1 - math.exp(-x / 10))
def b_m(V): return 4 * math.exp(-(V + 65) / 18)
def a_h(V): return 0.07 * math.exp(-(V + 65) / 20)
def b_h(V): return 1 / (1 + math.exp(-(V + 35) / 10))
def a_n(V): x = V + 55; return 0.1 if abs(x) < 1e-6 else 0.01 * x / (1 - math.exp(-x / 10))
def b_n(V): return 0.125 * math.exp(-(V + 65) / 80)
def hh(t, y, I=10):
    V, m, h, nn = y
    return [I - 120 * m**3 * h * (V - 50) - 36 * nn**4 * (V + 77) - 0.3 * (V + 54.387),
            a_m(V) * (1 - m) - b_m(V) * m, a_h(V) * (1 - h) - b_h(V) * h, a_n(V) * (1 - nn) - b_n(V) * nn]
ev = lambda t, y, I=10: y[0]; ev.direction = 1
sol = scipy.integrate.solve_ivp(hh, (0, 100), [-65, .0529, .5961, .3177], method='DOP853', rtol=1e-12, atol=1e-12, events=ev)
ref_sp = list(sol.t_events[0])
hh_rows = []
for h in D['hh']:
    sp = h['spikes_interp']; m = min(len(sp), len(ref_sp))
    dtmax = max(abs(a - b) for a, b in zip(sp[:m], ref_sp[:m])) if m else None
    hh_rows.append(dict(dt=h['dt'], spikes=len(sp), ref_spikes=len(ref_sp), max_spike_time_err_ms=dtmax))
    lim = 0.01 * h['dt']
    rec('HH', f'RK4 dt={h["dt"]} ms: interpolated spike times vs DOP853 events (1e-12)', f'{len(sp)}/{len(ref_sp)} spikes, max Δt={dtmax:.2e} ms', f'same count, Δt < 1% of dt ({lim:g} ms)', len(sp) == len(ref_sp) and dtmax < lim, 'raw step-crossing times are quantised to dt; interpolation isolates integration error')
rec('HH', 'dt=0.1 ms (outside guard) loses spikes — guard justified', D['hh_dt01'], '≠ reference count', D['hh_dt01'] != len(ref_sp), 'adapter rejects dt > 0.05')
rec('HH', 'rheobase behaviour: f(I=0)=0 and f increases with I', D['fI']['f'], 'f0=0, monotone ≥5 µA/cm²', D['fI']['f'][0] == 0 and all(b >= a for a, b in zip(D['fI']['f'][1:], D['fI']['f'][2:])))

# Kuramoto Kc: theory Kc = 2/(π g(0)), ω = 2π(f0 + df·z) ⇒ σ_ω = 2π·df ⇒ Kc = 4·√(2π)·df
th = [4 * math.sqrt(2 * math.pi) * df for df in [1, 1.2, 2.4]]
rec('Kc', 'formula vs Kuramoto mean-field theory (Gaussian g, σ in Hz)', max(abs(a - b) for a, b in zip(D['Kc'], th)), '<1e-12', max(abs(a - b) for a, b in zip(D['Kc'], th)) < 1e-12, 'valid for all-to-all mean field; on sparse connectome only an approximation')

rec('Journal', 'hash chain valid before tamper', D['journal']['okBefore'], True, D['journal']['okBefore'] is True)
rec('Journal', 'tamper of past event detected', D['journal']['okAfterTamper'], False, D['journal']['okAfterTamper'] is False)

json.dump(dict(results=res, hh=hh_rows), open(sys.argv[2], 'w'), indent=1, default=float)
fails = [r for r in res if r['verdict'] == 'FAIL']
print(f'{len(res) - len(fails)}/{len(res)} PASS')
for r in fails: print('FAIL', r['skill'], r['check'], r['value'], r['note'])
for r in hh_rows: print(r)
