import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { SKILLS, byId } from '../adapters/skill_interface.mjs';

test('every skill satisfies the standard interface', () => {
  const ids = new Set();
  for (const s of SKILLS) {
    for (const k of ['id', 'version', 'kind', 'origin', 'license', 'deps', 'io', 'run']) assert.ok(s[k] !== undefined, `${s.id} missing ${k}`);
    assert.match(s.version, /^\d+\.\d+\.\d+$/); assert.ok(['universal', 'app-specific'].includes(s.kind));
    assert.ok(s.origin.repo && s.origin.commit && s.origin.path, s.id + ' origin');
    assert.ok(!ids.has(s.id), 'duplicate ' + s.id); ids.add(s.id);
  }
  for (const s of SKILLS) for (const d of s.deps) assert.ok(ids.has(d), `${s.id} → unknown dep ${d}`);
});

test('skills run deterministically on sample inputs', () => {
  const a = byId('rand.mulberry').run({ seed: 7, n: 5 }), b = byId('rand.mulberry').run({ seed: 7, n: 5 });
  assert.deepEqual(a, b);
  assert.equal(byId('hash.fnv1a32').run('a'), 'e40c292c');
  const lz1 = byId('complexity.lzc.normalized').run({ bits: [0, 1, 1, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 1, 1], seed: 3 });
  const lz2 = byId('complexity.lzc.normalized').run({ bits: [0, 1, 1, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 1, 1], seed: 3 });
  assert.equal(lz1, lz2);
  const hh = byId('neuro.hodgkin-huxley.rk4').run({ I: 10, T: 100 }); assert.equal(hh.spikes.length, 7);
  assert.equal(byId('neuro.hodgkin-huxley.rk4').run({ I: 0, T: 100 }).spikes.length, 0);
  assert.throws(() => byId('neuro.hodgkin-huxley.rk4').run({ I: 10, T: 100, dt: 0.1 }), RangeError);
  const ring = Array.from({ length: 20 }, (_, i) => [(i + 1) % 20, 1, (i + 19) % 20, 1]);
  // only K differs; mean order parameter over the last half, averaged over 5 seeds
  const meanR = (K) => { let acc = 0; for (let seed = 1; seed <= 5; seed++) { const r = byId('dyn.kuramoto.network').run({ adj: ring, K, sigma: 0, df: 0.3, steps: 4000, seed }).r; const h = r.slice(r.length >> 1); acc += h.reduce((a, b) => a + b) / h.length; } return acc / 5; };
  const weak = meanR(0), strong = meanR(80);
  assert.ok(strong > weak + 0.2, `coupling must raise synchrony (${weak} → ${strong})`);
});

test('louvain v2 reports Newman modularity exactly on two cliques', () => {
  const n = 8, W = new Array(n * n).fill(0);
  const e = (i, j) => (W[i * n + j] = W[j * n + i] = 1);
  for (const g of [[0, 1, 2, 3], [4, 5, 6, 7]]) for (let x = 0; x < 4; x++) for (let y = x + 1; y < 4; y++) e(g[x], g[y]);
  e(3, 4);
  const r = byId('graph.louvain').run({ W, n });
  // m=13, each community: L_c=6, d_c=13 → Q = 2·(6/13 − (13/26)²) = 0.42307…
  assert.equal(r.n, 2); assert.ok(Math.abs(r.Q - (2 * (6 / 13 - 0.25))) < 1e-12, String(r.Q));
});

test('louvain v2 rejects negative weights', () => {
  assert.throws(() => byId('graph.louvain').run({ W: [0, -1, -1, 0], n: 2 }), RangeError);
});

test('event bus: topics, wildcard, unsubscribe, isolation, bounded history', () => {
  const B = byId('bus.events.topic').run(); const got = [];
  const off = B.on('body.*', e => got.push(e.topic)); B.on('body.injury', () => { throw Error('bad subscriber'); });
  B.emit('body.injury', { x: 1 }); B.emit('chain.obs', {}); off(); B.emit('body.seizure', {});
  assert.deepEqual(got, ['body.injury']);
  for (let i = 0; i < 400; i++) B.emit('t', i);
  assert.equal(B.history().length, 300); assert.equal(B.count(), 403);
});

// ---- 02_ai gateway (verbatim) in a sandbox with a mock window.claude
function loadGateway(claude) {
  const window = { claude }; const ctx = vm.createContext({ window, setTimeout, clearTimeout, Promise, AbortController, JSON, String });
  vm.runInContext(readFileSync(new URL('../extracted/na_ai_gateway.js', import.meta.url), 'utf8'), ctx); return window.__NR_AI;
}
test('ai gateway: unavailable without runtime', async () => {
  const G = loadGateway(undefined); await assert.rejects(G.ask('hi'), e => e.code === 'unavailable');
});
test('ai gateway: timeout, busy key, shape, fenced JSON, not_granted', async () => {
  const slow = Object.assign(() => new Promise(r => setTimeout(() => r({ text: 'late' }), 300)), {});
  const G = loadGateway({ use: () => slow });
  await assert.rejects(G.ask('x', { timeout: 30 }), e => e.code === 'timeout');
  const p1 = G.ask('x', { key: 'k', timeout: 1000 }); await assert.rejects(G.ask('x', { key: 'k' }), e => e.code === 'busy'); await p1;
  const G2 = loadGateway({ use: () => async () => ({ text: '' }) }); await assert.rejects(G2.ask('x'), e => e.code === 'shape');
  const G3 = loadGateway({ use: () => async () => ({ text: '```json\n{"a":1}\n```' }) }); assert.deepEqual({ ...(await G3.ask('x', { json: true })) }, { a: 1 });
  const G4 = loadGateway({ use: () => { throw { code: 'not_granted' }; } }); await assert.rejects(G4.ask('x'), e => e.code === 'not_granted');
  assert.equal(G.stats().timeouts, 1);
});
