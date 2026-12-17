"""Flattens bank/registry.json into row files for the SKILL BANK dashboard and the Airtable import (CSV)."""
import json, csv, os, sys
H = '/home/claude/skillbank'
R = json.load(open(f'{H}/bank/registry.json'))
OUT = f'{H}/bank/dashboard'; os.makedirs(OUT, exist_ok=True)
code = open(__file__).read()
def fmt(v):
    if isinstance(v, float): return f'{v:.3g}'
    if isinstance(v, (list, dict)): return json.dumps(v, ensure_ascii=False)[:160]
    return '' if v is None else str(v)

entries, checks, engines, comps = [], [], [], []
for e in R['entries']:
    cs = e['checks']; cur = [c for c in cs if not str(c['check']).startswith('v1 (original)')]
    entries.append(dict(id=e['id'], layer=e['layer'], kind=e['kind'], version=e['version'], verdict=e['verdict'], status=e['status'],
        fortress=e['fortress']['decision'], checks_pass=sum(c['verdict'] == 'PASS' for c in cur), checks_total=len(cur), checks_v1_failed=sum(c['verdict'] != 'PASS' for c in cs if c not in cur),
        engines_count=len(e['engines']), source_file=e['origin']['path'], source_sha256=(e['origin'].get('file_sha256') or '')[:12],
        license=e['license'], lineage=' → '.join(f"v{l['v']}: {l['what']}" for l in e['lineage']), caveat=e.get('caveat') or ''))
    for c in cs:
        checks.append(dict(id=e['id'], check=c['check'], value=fmt(c.get('value')), threshold=fmt(c.get('threshold')), verdict=c['verdict']))
    for g in e['engines']:
        engines.append(dict(id=e['id'], engine=g, kind=e['kind']))
    cp = e.get('comparison')
    if cp:
        if e['id'] == 'graph.louvain':
            comps += [dict(id=e['id'], measure='Истинная Q / лучший Louvain networkx', original=cp['original']['true_Q_vs_nx_best'], improved=cp['improved']['true_Q_vs_nx_best'], better='выше', verdict=cp['verdict']),
                      dict(id=e['id'], measure='Ошибка показанной Q', original=cp['original']['reported_Q_inflation_mean'], improved=cp['improved']['reported_Q_error'], better='ниже', verdict=cp['verdict']),
                      dict(id=e['id'], measure='Время, мс (медиана)', original=cp['original']['median_ms'], improved=cp['improved']['median_ms'], better='ниже', verdict=cp['verdict'])]
        elif e['id'] == 'complexity.lzc.normalized':
            comps += [dict(id=e['id'], measure='Разброс при одном входе (sd)', original=cp['original']['sd_same_input'], improved=cp['improved']['sd_same_seed'], better='ниже', verdict=cp['verdict']),
                      dict(id=e['id'], measure='Разброс оценки между сидами (sd)', original=cp['original']['sd_same_input'], improved=cp['improved']['sd_across_seeds'], better='ниже', verdict=cp['verdict']),
                      dict(id=e['id'], measure='Время, мс (медиана)', original=cp['original']['median_ms'], improved=cp['improved']['median_ms'], better='ниже', verdict=cp['verdict'])]
        elif e['id'] == 'math.fft.radix2':
            for o, v in zip(cp['original'], cp['improved']):
                comps += [dict(id=e['id'], measure=f"Отн. ошибка, N={o['n']}", original=o['rel_err'], improved=v['rel_err'], better='ниже', verdict=cp['verdict']),
                          dict(id=e['id'], measure=f"Время, мс, N={o['n']}", original=o['ms'], improved=v['ms'], better='ниже', verdict=cp['verdict'])]
for c in comps: c['why'] = next(e['comparison']['why'] for e in R['entries'] if e['id'] == c['id'])

bench = []
def add(comp, measure, value, unit): bench.append(dict(component=comp, measure=measure, value=value, unit=unit))
E = {e['id']: e for e in R['entries']}
f = E['fortress.gate.ed25519']['measures']; add('fortress.gate.ed25519', 'Допусков в секунду', f['admits_per_s'], '1/с'); add('fortress.gate.ed25519', 'Время допуска', f['per_admit_ms'], 'мс')
for k, v in E['fortress.durable.sqlite']['measures']['apply_median_ms_at_history'].items(): add('fortress.durable.sqlite', f'Коммит при истории {k}', v, 'мс')
add('neuro.hodgkin-huxley.rk4', '100 мс симуляции (5000 шагов RK4)', E['neuro.hodgkin-huxley.rk4']['measures']['ms_per_100ms_sim'], 'мс')
add('dyn.kuramoto.network', '1000 шагов, 51 осциллятор', E['dyn.kuramoto.network']['measures']['ms_per_1000_steps_51_osc'], 'мс')
for r in E['math.fft.radix2']['measures']['fft_ms']: add('math.fft.radix2', f"FFT N={r['n']}", r['ms'], 'мс')

inv = [dict(unit=i['unit'], purpose=i['purpose'], kind=i['kind'], status=i['status'], note=i.get('note', '')) for i in R['inventory']]
inv += [dict(unit=m['file'], purpose=(f"{m['entries']} файлов в архиве" if m.get('entries') else 'архив'), kind='-', status=m['status'], note='Указан в COMPONENT_REGISTRY пакета MASTER AI; в сессии файла нет') for m in R['missing']]

meta = [{'label': 'export_dashboard_data.py', 'value': code, 'type': 'code', 'lang': 'python'}, {'label': 'Input', 'value': f"bank/registry.json, built {R['built']}"}]
for name, rows in [('entries', entries), ('checks', checks), ('engines', engines), ('comparisons', comps), ('bench', bench), ('inventory', inv)]:
    json.dump({'rows': rows, 'meta': meta}, open(f'{OUT}/{name}.json', 'w'), ensure_ascii=False)
    with open(f'{OUT}/{name}.csv', 'w', newline='') as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
    print(name, len(rows))
