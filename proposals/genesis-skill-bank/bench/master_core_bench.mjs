// Measurements of MASTER AI Unified Core modules used AS-IS (no rewrite). Path to core given as argv[2].
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
const core = process.argv[2];
const { createGate, payload } = await import(join(core, 'fortress.mjs'));
const { openDurable } = await import(join(core, 'durable.mjs'));
const { digest } = await import(join(core, 'transaction.mjs'));
const ms = () => Number(process.hrtime.bigint()) / 1e6;
const vk = generateKeyPairSync('ed25519'), ak = generateKeyPairSync('ed25519');
const pem = k => k.publicKey.export({ type: 'spki', format: 'pem' });
const out = {};

// ---- FORTRESS gate: admit throughput with fresh signed attestations
{
  let t0 = 1e6; const gate = createGate({ verifier: { id: 'v', key: pem(vk) }, approver: { id: 'o', key: pem(ak) }, now: () => t0 });
  const N = 2000, reqs = [];
  for (let i = 0; i < N; i++) {
    const p = { proposal_id: 'p' + i, tenant_id: 't', author_id: 'agent', baseline_digest: 'a'.repeat(64), candidate_digest: 'b'.repeat(64), scope: 'skill' };
    const v = { actor_id: 'v', expiry: t0 + 1000, nonce: 'v' + i, outcome: 'PASS', evidence_digest: 'c'.repeat(64) }, a = { actor_id: 'o', expiry: t0 + 1000, nonce: 'a' + i };
    v.signature = sign(null, payload('verification', p, v), vk.privateKey).toString('hex'); a.signature = sign(null, payload('approval', p, a), ak.privateKey).toString('hex');
    reqs.push([p, v, a]);
  }
  const ctx = { tenant_id: 't', baseline_digest: 'a'.repeat(64), candidate_digest: 'b'.repeat(64), allowed_scopes: ['skill'] };
  const a = ms(); let allow = 0; for (const [p, v, aa] of reqs) allow += gate(p, v, aa, ctx).decision === 'ALLOW'; const dt = ms() - a;
  let replayHold = 0; for (const [p, v, aa] of reqs.slice(0, 200)) replayHold += gate(p, v, aa, ctx).decision === 'HOLD';
  out.fortress = { admitted: allow, of: N, per_admit_ms: dt / N, admits_per_s: Math.round(N / (dt / 1000)), replay_rejected: replayHold + '/200' };
}

// ---- Durable SQLite store: apply latency vs history length (full-chain check per apply)
{
  const dir = mkdtempSync(join(tmpdir(), 'skb-'));
  try {
    const now = () => 1000;
    const d = openDurable({ path: join(dir, 'db'), tenant: 'bank', initial: { n: 0 }, verifier: { id: 'v', key: pem(vk) }, approver: { id: 'o', key: pem(ak) }, now });
    const lat = {}; let cur = 0;
    const apply1 = () => {
      const p = { proposal_id: 'p' + (cur + 1), tenant_id: 'bank', author_id: 'e', baseline_digest: digest({ n: cur }), candidate_digest: digest({ n: cur + 1 }), scope: 'state_update' };
      const v = { actor_id: 'v', expiry: 2000, nonce: 'v' + cur, outcome: 'PASS', evidence_digest: digest('ev' + cur) }, a = { actor_id: 'o', expiry: 2000, nonce: 'a' + cur };
      v.signature = sign(null, payload('verification', p, v), vk.privateKey).toString('hex'); a.signature = sign(null, payload('approval', p, a), ak.privateKey).toString('hex');
      const t = ms(); const r = d.apply({ proposal: p, verification: v, approval: a, candidate: { n: cur + 1 } }); const e = ms() - t;
      if (r.decision !== 'COMMIT') throw Error('unexpected ' + JSON.stringify(r)); cur++; return e;
    };
    for (const target of [10, 100, 500, 1000]) { while (cur < target - 5) apply1(); const s = []; for (let k = 0; k < 5; k++) s.push(apply1()); s.sort((x, y) => x - y); lat[target] = +s[2].toFixed(3); }
    out.durable = { apply_median_ms_at_history: lat, db_bytes: statSync(join(dir, 'db')).size + (() => { try { return statSync(join(dir, 'db-wal')).size } catch { return 0 } })(), note: 'check() re-verifies the full hash chain on every apply → O(n) per commit' };
    d.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
writeFileSync(process.argv[3], JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
