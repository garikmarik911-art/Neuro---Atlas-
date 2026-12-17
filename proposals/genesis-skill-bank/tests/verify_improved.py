"""Accuracy side of ORIGINAL vs IMPROVED comparison, using networkx/numpy as the independent judge."""
import json, sys, numpy as np, networkx as nx
D = json.load(open(sys.argv[1])); out = {}

rows = []
for G in D['louvain']:
    n = G['n']; W = np.array(G['W']).reshape(n, n); H = nx.from_numpy_array(W)
    def trueQ(com):
        cs = {}
        for v, c in enumerate(com): cs.setdefault(c, set()).add(v)
        return nx.community.modularity(H, cs.values(), weight='weight')
    best = max(nx.community.modularity(H, nx.community.louvain_communities(H, weight='weight', seed=s), weight='weight') for s in range(10))
    qo, qv = trueQ(G['orig']['com']), trueQ(G['v2']['com'])
    rows.append(dict(orig_true=qo, orig_reported=G['orig']['Q'], v2_true=qv, v2_reported=G['v2']['Q'], nx_best=best))
o_err = [abs(r['orig_reported'] - r['orig_true']) for r in rows]; v_err = [abs(r['v2_reported'] - r['v2_true']) for r in rows]
o_ratio = [r['orig_true'] / r['nx_best'] for r in rows]; v_ratio = [r['v2_true'] / r['nx_best'] for r in rows]
wins = sum(r['v2_true'] > r['orig_true'] + 1e-12 for r in rows); loss = sum(r['v2_true'] < r['orig_true'] - 1e-12 for r in rows)
out['louvain'] = dict(graphs=len(rows), reported_Q_abs_error_orig_mean=float(np.mean(o_err)), reported_Q_abs_error_v2_max=float(np.max(v_err)),
                      true_Q_ratio_to_networkx_best_orig_mean=float(np.mean(o_ratio)), true_Q_ratio_v2_mean=float(np.mean(v_ratio)),
                      true_Q_ratio_orig_min=float(np.min(o_ratio)), true_Q_ratio_v2_min=float(np.min(v_ratio)), v2_better=wins, v2_worse=loss)
# paired sign test on true Q
from scipy.stats import binomtest
out['louvain']['sign_test_p'] = binomtest(wins, wins + loss, 0.5).pvalue if wins + loss else 1.0

ff = []
for f in D['fft']:
    if f['x'] is None: continue
    ref = np.fft.fft(np.array(f['x'])); sc = np.max(np.abs(ref))
    eo = float(np.max(np.abs(np.array(f['orig'][0]) + 1j * np.array(f['orig'][1]) - ref)) / sc)
    ev = float(np.max(np.abs(np.array(f['v2'][0]) + 1j * np.array(f['v2'][1]) - ref)) / sc)
    ff.append(dict(n=f['n'], rel_err_orig=eo, rel_err_v2=ev, ms_orig=f['speed_orig']['median_ms'], ms_v2=f['speed_v2']['median_ms']))
out['fft'] = ff
out['lzc'] = D['lzc']; out['louvain_speed'] = D['louvain_speed']; out['hh_speed'] = D['hh_speed']; out['kuramoto_speed'] = D['kuramoto_speed']; out['env'] = D['env']
json.dump(out, open(sys.argv[2], 'w'), indent=1)
print(json.dumps(out['louvain'], indent=1)); print(json.dumps(ff, indent=1))
