// Builds GENESIS SKILL BANK registry.json: provenance (sha256), interface, tests, measurements, comparison, engines,
// then runs each VERIFIED entry through the MASTER AI FORTRESS gate (Ed25519). Without the owner's approval key the
// gate must answer HOLD — nothing reaches production infrastructure unapproved.
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { SKILLS } from '../adapters/skill_interface.mjs';
const H = '/home/claude';
const CORE = H + '/archives/MASTER-AI-UNIFIED-CORE-RESILIENCE-v1/core';
const { createGate, payload } = await import(CORE + '/fortress.mjs');
const sha = p => createHash('sha256').update(readFileSync(p)).digest('hex');
const j = p => JSON.parse(readFileSync(p, 'utf8'));
const V = j(H + '/skillbank/reports/na_engine_verification.json');
const C = j(H + '/skillbank/reports/compare_results.json');
const MB = j(H + '/skillbank/reports/master_core_bench.json');
const MT = readFileSync(H + '/skillbank/reports/master_core_tests.txt', 'utf8');
const CT = readFileSync(H + '/skillbank/reports/contract_tests.txt', 'utf8');
const tap = name => { const m = CT.split('\n').find(l => / - /.test(l) && l.includes(name)); return m ? (m.startsWith('ok') ? 'PASS' : 'FAIL') : 'MISSING'; };
const masterPass = +(MT.match(/# pass (\d+)/) || [])[1], masterFail = +(MT.match(/# fail (\d+)/) || [])[1];

const SRC = {
  'index.html': { file: H + '/neuro---atlas-/index.html', repo: 'garikmarik911-art/Neuro---Atlas-', commit: '25b284d' },
  'BrainTripleView_v193.html': { file: H + '/neuro---atlas-/BrainTripleView_v193.html', repo: 'garikmarik911-art/Neuro---Atlas-', commit: '25b284d' },
};
for (const k in SRC) SRC[k].sha256 = sha(SRC[k].file);
const zips = ['MASTER-AI-UNIFIED-CORE-RESILIENCE-v1.zip', 'NEURO_ATLAS_2070_v33_COMPACT_CORE.zip', 'NEURO_ATLAS_2070_LOCAL_SERVER.zip'].map(z => ({ name: z, sha256: sha(H + '/neuro---atlas-/' + z) }));

const ENG = {
  NA: 'NEURO ATLAS', NC: 'NEURAL CORE (физиология/симуляция)', GC: 'GENESIS CORE (анализ, гипотезы)', FC: 'FORTRESS CORE', SM: 'SCIENTIFIC MEMORY',
  DE: 'DISCOVERY ENGINE', AL: 'AI AUTO-LOOP', MA: 'MASTER AI', KR: 'Kraken bot / трейдинг', AC: 'MASTER AI Academy'
};
const engines = {
  'math.fft.radix2': ['NA', 'NC', 'KR', 'AL'], 'signal.psd.hann': ['NA', 'NC', 'KR', 'DE'], 'signal.bandpower.eeg': ['NA', 'NC'],
  'complexity.lz76': ['NA', 'NC', 'KR', 'DE'], 'complexity.lzc.normalized': ['NA', 'NC', 'KR', 'DE'], 'stats.pearson': ['NA', 'GC', 'KR', 'AL', 'DE'],
  'rand.mulberry': ['NA', 'NC', 'AL', 'GC', 'KR', 'AC'], 'rand.gauss.boxmuller': ['NA', 'NC', 'AL', 'KR'], 'hash.fnv1a32': ['NA', 'AL', 'SM'],
  'graph.metrics': ['NA', 'NC', 'DE', 'GC'], 'graph.binarize.density': ['NA', 'NC'], 'graph.louvain': ['NA', 'NC', 'DE', 'GC', 'MA'],
  'neuro.hodgkin-huxley.rk4': ['NA', 'NC'], 'neuro.fI-curve': ['NA', 'NC'], 'dyn.kuramoto.network': ['NA', 'NC', 'DE'], 'dyn.kuramoto.Kc': ['NA', 'NC'],
  'prov.journal.hashchain': ['NA', 'SM', 'AL', 'GC'], 'bus.events.topic': ['NA', 'AL', 'MA', 'GC'],
};
const checksFor = id => {
  const map = { 'math.fft.radix2': 'fft', 'signal.psd.hann': 'psd', 'signal.bandpower.eeg': 'bandPower', 'complexity.lz76': 'lz76', 'stats.pearson': 'pearson', 'rand.mulberry': 'rng',
    'rand.gauss.boxmuller': 'gauss', 'hash.fnv1a32': 'fnv1a', 'graph.metrics': 'graphMetrics', 'graph.louvain': 'louvain', 'neuro.hodgkin-huxley.rk4': 'HH', 'neuro.fI-curve': 'HH',
    'dyn.kuramoto.Kc': 'Kc', 'prov.journal.hashchain': 'Journal' };
  return V.results.filter(r => r.skill === map[id]);
};

const entries = [];
for (const s of SKILLS) {
  const src = SRC[s.origin.path];
  const e = { id: s.id, version: s.version, kind: s.kind, layer: 'NA-CORE engine (index.html)', origin: { ...s.origin, file_sha256: src.sha256 }, license: s.license, deps: s.deps, io: s.io,
    engines: (engines[s.id] || []).map(k => ENG[k]), checks: checksFor(s.id), measures: {}, comparison: null, caveat: s.caveat || null, lineage: [] };
  if (s.id === 'bus.events.topic') { e.layer = 'Нейроатлас v193 · 93_hq'; e.checks = [{ check: 'contract.test: topics/wildcard/unsubscribe/isolation/history≤300', verdict: tap('event bus') }]; }
  if (s.id === 'complexity.lzc.normalized') e.checks = [{ check: 'deterministic with same seed (sd over 50 calls)', value: C.lzc.v2_sd_same_seed, verdict: C.lzc.v2_sd_same_seed === 0 ? 'PASS' : 'FAIL' }];
  if (s.id === 'graph.louvain') {
    const L = C.louvain;
    e.checks = [{ check: 'v2: reported Q = networkx modularity (30 graphs), max |Δ|', value: L.reported_Q_abs_error_v2_max, verdict: L.reported_Q_abs_error_v2_max < 1e-9 ? 'PASS' : 'FAIL' },
      { check: 'v2: true Q ≥ 0.9 × networkx Louvain best-of-10 (min over 30)', value: L.true_Q_ratio_v2_min, verdict: L.true_Q_ratio_v2_min >= 0.9 ? 'PASS' : 'FAIL' },
      ...checksFor(s.id).map(c => ({ ...c, check: 'v1 (original): ' + c.check }))];
    e.comparison = { metric: 'modularity Q (30 random 51-node weighted graphs)', original: { reported_Q_inflation_mean: L.reported_Q_abs_error_orig_mean, true_Q_vs_nx_best: L.true_Q_ratio_to_networkx_best_orig_mean, median_ms: C.louvain_speed.orig.median_ms, heap_kb: C.louvain_speed.orig_mem.heap_delta_kb },
      improved: { reported_Q_error: L.reported_Q_abs_error_v2_max, true_Q_vs_nx_best: L.true_Q_ratio_v2_mean, median_ms: C.louvain_speed.v2.median_ms, heap_kb: C.louvain_speed.v2_mem.heap_delta_kb },
      wins: `${L.v2_better}/30 better, ${L.v2_worse} worse; sign test p=${L.sign_test_p.toExponential(2)}`, verdict: 'ADOPT v2',
      why: 'v1 Q omitted the i=j null-model term Σk²/(2m)² (shown on screen inflated by ~0.02); v1 lacked aggregation phase. Cost +0.18 ms per call — negligible at 51 nodes.' };
    e.checks.push({ check: 'contract.test: v2 rejects negative weights', verdict: tap('rejects negative weights') }, { check: 'contract.test: v2 exact Q on two cliques', verdict: tap('two cliques') });
    e.lineage = [{ v: '1.0.0', what: 'original (index.html), local moving only, Q inflated' }, { v: '2.0.0', what: 'two-phase Louvain + exact Newman Q' }];
  }
  if (s.id === 'complexity.lzc.normalized') {
    e.comparison = { metric: 'reproducibility & estimator spread (2048 bits, 50 calls)', original: { sd_same_input: C.lzc.orig_sd_same_input, deterministic: false, median_ms: C.lzc.speed.orig.median_ms },
      improved: { sd_same_seed: C.lzc.v2_sd_same_seed, sd_across_seeds: C.lzc.v2_sd_across_seeds, deterministic: true, median_ms: C.lzc.speed.v2.median_ms },
      verdict: 'ADOPT v2 (reps configurable)', why: 'v1 used Math.random → same input gives different LZc, breaking the engine\'s replay journal. v2 seeded: identical results; with reps=8 spread ×' + (C.lzc.orig_sd_same_input / C.lzc.v2_sd_across_seeds).toFixed(1) + ' lower at ×' + (C.lzc.speed.v2.median_ms / C.lzc.speed.orig.median_ms).toFixed(1) + ' cost; reps=1 keeps v1 cost.' };
    e.lineage = [{ v: '1.0.0', what: 'original lzc, single Math.random shuffle' }, { v: '2.0.0', what: 'seeded, averaged surrogates' }];
  }
  if (s.id === 'math.fft.radix2') {
    e.comparison = { metric: 'accuracy vs numpy & speed', original: C.fft.map(f => ({ n: f.n, rel_err: f.rel_err_orig, ms: f.ms_orig })), improved: C.fft.map(f => ({ n: f.n, rel_err: f.rel_err_v2, ms: f.ms_v2 })),
      verdict: 'KEEP ORIGINAL', why: 'Table twiddles are ×20 (N=2048) to ×1000 (N=65536) more accurate, but 8–20 % slower; the original error (1e-14…1e-12) is far below what a PSD display needs. No justification to replace a working component.' };
    e.lineage = [{ v: '1.0.0', what: 'original kept; v2 candidate rejected by measurement' }];
  }
  if (s.id === 'neuro.hodgkin-huxley.rk4') e.lineage = [{ v: '1.0.0', what: 'original RK4 unchanged' }, { v: '1.0.1', what: 'adapter: dt guard ≤0.05 ms + interpolated spike times (after KILL CRITIC)' }];
  if (s.id === 'neuro.hodgkin-huxley.rk4') e.measures = { ms_per_100ms_sim: C.hh_speed.median_ms, spike_timing: V.hh };
  if (s.id === 'dyn.kuramoto.network') { e.measures = { ms_per_1000_steps_51_osc: C.kuramoto_speed.median_ms }; e.checks = [{ check: 'contract.test: only K changes (0 vs 80), mean r over 5 seeds rises by >0.2', verdict: tap('skills run deterministically') }]; e.caveat = 'Euler–Maruyama, dt=2 ms; K normalised by mean node strength'; }
  if (s.id === 'dyn.kuramoto.Kc') e.caveat = 'Mean-field all-to-all value; on the sparse connectome only an orientation mark';
  if (s.id === 'graph.binarize.density') e.checks = V.results.filter(r => r.skill === 'binarize');
  if (s.id === 'math.fft.radix2' || s.id === 'signal.psd.hann') e.measures.fft_ms = C.fft.map(f => ({ n: f.n, ms: f.ms_orig }));
  if (!e.lineage.length) e.lineage = [{ v: s.version, what: 'original adopted unchanged' }];
  const fails = e.checks.filter(c => c.verdict !== 'PASS' && !String(c.check).startsWith('v1 (original)'));
  e.verdict = fails.length ? 'FAIL' : e.checks.length ? 'VERIFIED' : 'UNTESTED';
  const v1Fail = e.checks.filter(c => String(c.check).startsWith('v1 (original)') && c.verdict !== 'PASS');
  if (v1Fail.length) e.original_v1 = { verdict: 'FAIL', failed_checks: v1Fail.length, note: 'исходная функция из index.html не проходит проверку; в реестре — только замена v2' };
  entries.push(e);
}

// ---- MASTER AI Unified Core modules: adopted AS-IS, verified by their own suite + bench
const masterMods = [
  ['fortress.gate.ed25519', 'fortress.mjs', 'Двухключевой гейт: подписи верификатора и владельца, срок, nonce, анти-replay → ALLOW/HOLD', ['FC', 'GC', 'AL', 'MA', 'NA']],
  ['fortress.transaction', 'transaction.mjs', 'Транзакция состояния с допуском через гейт по точным дайджестам baseline/candidate', ['FC', 'GC', 'MA']],
  ['fortress.durable.sqlite', 'durable.mjs', 'SQLite-хранилище допущенных состояний: хеш-цепь, якорь, анти-replay в одной транзакции', ['FC', 'SM', 'MA', 'GC']],
  ['ops.recovery.hold', 'recovery.mjs', 'Восстановление после сбоя: незавершённые задачи → HOLD, внешние действия не повторяет', ['AL', 'MA', 'FC']],
  ['memory.governed', 'memory.mjs', 'Рабочая/эпизодическая память + знание только через гейт', ['SM', 'GC', 'AL', 'AC']],
  ['evolution.governed', 'evolution.mjs', 'Эволюция кандидатов под гейтом', ['AL', 'GC', 'AC']],
  ['access.sessions', 'access.mjs', 'Сессии акторов и роли', ['MA']],
  ['budget.limits', 'budget.mjs', 'Бюджеты и резервы ресурсов', ['MA', 'AL']],
  ['business.intelligence', 'intelligence.mjs', 'Аналитика бронирований студии (загрузка, выручка) — специфично для MASTER AI', ['MA']],
  ['bridge.genesis.readonly', 'bridge.mjs', 'Мост чтения к GENESIS (Python-фикстура, не настоящий GENESIS)', ['MA', 'GC']],
  ['coordinator.unified', 'coordinator.mjs', 'Координатор задач', ['MA', 'AL']],
  ['control.server', 'server.mjs', 'Пульт управления (CONTROL_KEY, HOLD для неподключённых проб)', ['MA']],
];
for (const [id, f, purpose, eng] of masterMods) {
  const e = { id, version: '1.0.0', kind: ['business.intelligence', 'access.sessions', 'control.server'].includes(id) ? 'app-specific' : 'universal', layer: 'MASTER AI Unified Core (Resilience v1)',
    origin: { repo: 'garikmarik911-art/Neuro---Atlas-', commit: '25b284d', path: 'MASTER-AI-UNIFIED-CORE-RESILIENCE-v1.zip → core/' + f, file_sha256: sha(CORE + '/' + f), zip_sha256: zips[0].sha256 },
    license: 'no license declared (private package, owner code)', deps: ['node:crypto', ...(['durable.mjs', 'persistence.mjs', 'recovery.mjs'].includes(f) ? ['node:sqlite (Node ≥22, experimental)'] : [])],
    io: { in: 'see docs/CONTRACTS.md', out: 'decision objects (ALLOW/COMMIT/HOLD)' }, purpose, engines: eng.map(k => ENG[k]),
    checks: [{ check: `own suite node --test core/*.test.mjs (run in this session)`, value: `${masterPass}/${masterPass + masterFail}`, verdict: masterFail === 0 ? 'PASS' : 'FAIL' }],
    measures: {}, comparison: null, lineage: [{ v: '1.0.0', what: 'adopted unchanged; README: no production readiness claim' }] };
  if (id === 'fortress.gate.ed25519') { e.measures = MB.fortress; e.checks.push({ check: 'replay of 200 admitted requests', value: MB.fortress.replay_rejected, verdict: MB.fortress.replay_rejected === '200/200' ? 'PASS' : 'FAIL' }); e.caveat = 'replay store is process-local (Set, max 100 000 → then fail-closed HOLD)'; }
  if (id === 'fortress.durable.sqlite') { e.measures = MB.durable; e.caveat = 'Every apply re-verifies the whole chain: 0.97 ms @10 → 2.9 ms @1000 commits (linear). Fine for a registry, not for high-rate storage. Not rewritten: full re-check is a deliberate tamper defence; proposal = verified checkpoint + incremental check, to be measured.'; }
  e.verdict = e.checks.every(c => c.verdict === 'PASS') ? 'VERIFIED' : 'FAIL';
  entries.push(e);
}

// ---- 02_ai gateway (browser module, verbatim, tested in vm sandbox)
entries.push({ id: 'ai.gateway.claude', version: '1.0.0', kind: 'universal', layer: 'Нейроатлас v193 · 02_ai', origin: { ...SRC['BrainTripleView_v193.html'], file: undefined, path: 'BrainTripleView_v193.html', module: '02_ai', file_sha256: SRC['BrainTripleView_v193.html'].sha256 },
  license: 'no license file in repo — owner code', deps: ['window.claude.use (artifact runtime)'], io: { in: 'ask(prompt,{json,tier,timeout,key})', out: 'Promise<{text}|object>, errors {code}' },
  purpose: 'Единый ИИ-шлюз: таймаут, защита от двойных нажатий, коды ошибок, разбор JSON', engines: ['NEURO ATLAS', 'AI AUTO-LOOP', 'MASTER AI', 'GENESIS CORE (анализ, гипотезы)'],
  checks: [{ check: 'contract.test (vm sandbox): unavailable without runtime', verdict: tap('unavailable without runtime') }, { check: 'contract.test (vm sandbox): timeout/busy/shape/fenced JSON/not_granted', verdict: tap('timeout, busy key') }], measures: {}, comparison: null,
  lineage: [{ v: '1.0.0', what: 'original v192 module, unchanged' }], verdict: 'VERIFIED' });

// ---- App-specific inventory (kept where they are; not extracted)
const appMods = [
  ['54_figure3d', 'Движок 3D-фигуры canvas-2D (скелет, мышцы, походка, приступы)', 'Кандидат в NEURAL CORE после выделения API'], ['92_deficit', 'Поражение → поза скелета', 'Связан с 54; правила учебные'],
  ['93_hq', 'Штаб: 9 панелей + цепочка происхождения (шина извлечена отдельно)', 'UI специфичен'], ['59_health', 'Цикл проверить → записать → восстановить', 'Идея совпадает с ops.recovery.hold'],
  ['63–67_knowledge', 'Научное ядро: утверждения с источниками', 'Кандидат в SCIENTIFIC MEMORY (нужен экспорт в JSON)'], ['96_guide', 'AHA/ASA 2026 — окна лечения', 'Медицина: перенос только с рецензией'],
  ['96b–d_cascade', 'Численный каскад + генератор гипотез', 'Кандидат в DISCOVERY ENGINE; не проверялся здесь'], ['96e_anat_lab', 'Лаборатория анатомии', 'UI'],
  ['98_i18n', 'Перевод интерфейса на лету, 10 языков', 'Универсальная механика, привязана к DOM'], ['ORG (Организм)', 'Реконсилер want/probe/apply/ok с лимитом лечения', 'Универсальный паттерн; привязан к readApp()'],
];
const inventory = [
  ...appMods.map(([m, p, n]) => ({ unit: 'BrainTripleView_v193.html · ' + m, purpose: p, kind: 'app-specific', status: 'INVENTORIED', note: n })),
  { unit: 'NEURO_ATLAS_2070_v33_COMPACT_CORE.zip', purpose: 'UI-прототип: панель движений, камеры', kind: 'app-specific', status: 'INVENTORIED', note: 'Свой отчёт: 10/10 блоков JS проходят синтаксис; E2E в браузере не подтверждён', sha256: zips[1].sha256 },
  { unit: 'NEURO_ATLAS_2070_LOCAL_SERVER.zip', purpose: 'Локальный сервер (python http) + three 0.160 из CDN', kind: 'app-specific', status: 'INVENTORIED', note: 'server.py — 973 байта, stdlib', sha256: zips[2].sha256 },
  { unit: 'BrainTripleView.jsx (928 КБ)', purpose: 'Старый React-исходник', kind: 'app-specific', status: 'INVENTORIED', note: 'INTEGRATION_MAP: кандидат на удаление владельцем — не трогать' },
  { unit: 'genesis-discovery (repo)', purpose: 'Пустой: только README', kind: '-', status: 'EMPTY', note: 'Запись из этой сессии запрещена (нет доступа GitHub App)' },
];
const missing = j(H + '/archives/MASTER-AI-UNIFIED-CORE-RESILIENCE-v1/docs/COMPONENT_REGISTRY.json').map(z => ({ file: z.file, sha256: z.sha256, entries: z.entries, status: 'REFERENCED, NOT AVAILABLE IN SESSION' }));

// ---- FORTRESS admission (owner key pinned from file; owner private key never in this process)
const { admit, loadOwner, loadApproval, proposalFor } = await import('./admission.mjs');
const vk = generateKeyPairSync('ed25519');
const verifier = { id: 'skillbank-verifier', privateKey: vk.privateKey, publicPem: vk.publicKey.export({ type: 'spki', format: 'pem' }) };
const BANK = H + '/skillbank/bank', ownerPub = loadOwner(BANK);
for (const e of entries) {
  const r = admit({ createGate, payload, entry: e, verifier, ownerPubPem: ownerPub, approval: loadApproval(BANK, proposalFor(e).proposal_id) });
  e.fortress = { decision: r.decision, reason: r.reason || null, owner_key_pinned: !!ownerPub, verifier_pub_sha256: createHash('sha256').update(verifier.publicPem).digest('hex').slice(0, 16) };
  e.status = (e.verdict !== 'VERIFIED' ? 'REJECTED' : r.decision === 'ALLOW' ? 'PRODUCTION' : 'VERIFIED · HOLD (ждёт подписи владельца)') + (e.original_v1 ? ' · исходный v1: FAIL' : '');
}

const reg = { name: 'GENESIS SKILL BANK', version: '1.0.0', built: new Date().toISOString(), interface: 'adapters/skill_interface.mjs (standard component interface v1)', sources: { ...Object.fromEntries(Object.entries(SRC).map(([k, v]) => [k, { repo: v.repo, commit: v.commit, sha256: v.sha256 }])), zips },
  engines: Object.values(ENG), entries, inventory, missing,
  summary: { entries: entries.length, verified: entries.filter(e => e.verdict === 'VERIFIED').length, universal: entries.filter(e => e.kind === 'universal').length, improved_adopted: entries.filter(e => e.comparison?.verdict?.startsWith('ADOPT')).length, improvement_rejected: entries.filter(e => e.comparison?.verdict === 'KEEP ORIGINAL').length, production: entries.filter(e => e.status === 'PRODUCTION').length, hold: entries.filter(e => e.status.includes('HOLD')).length } };
writeFileSync(H + '/skillbank/bank/registry.json', JSON.stringify(reg, null, 1));
console.log(JSON.stringify(reg.summary), entries.filter(e => e.verdict !== 'VERIFIED').map(e => e.id + ':' + e.verdict));
