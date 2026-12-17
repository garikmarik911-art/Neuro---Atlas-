// FORTRESS admission for SKILL BANK entries, using the MASTER AI Ed25519 gate unchanged.
// The OWNER's private key never exists in this process: the owner's PUBLIC key is pinned in a file
// (bank/owner_key.pub.pem) and each approval arrives as a file signed offline (bank/approvals/<proposal_id>.json,
// produced by bank/owner_sign.mjs on the owner's machine). Without both, the answer is HOLD.
import { createHash, sign } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
const dig = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');

export function proposalFor(e) {
  return { proposal_id: e.id.replace(/[^\w-]/g, '_'), tenant_id: 'genesis', author_id: 'claude-session', baseline_digest: dig(e.origin), candidate_digest: dig({ id: e.id, version: e.version, checks: e.checks }), scope: 'skill_bank' };
}

// verifier: {id, privateKey, publicPem}; ownerPubPem: string|null; approval: object|null; now: ms
export function admit({ createGate, payload, entry, verifier, ownerPubPem, approval, now = Date.now() }) {
  const p = proposalFor(entry);
  if (entry.verdict !== 'VERIFIED') return { decision: 'HOLD', reason: 'verification not passed', proposal: p };
  if (!ownerPubPem) return { decision: 'HOLD', reason: 'owner public key not pinned', proposal: p };
  if (!approval) return { decision: 'HOLD', reason: 'no owner approval file', proposal: p };
  const v = { actor_id: verifier.id, expiry: now + 60000, nonce: ('v_' + p.proposal_id + '_' + entry.version).replace(/[^\w-]/g, '_'), outcome: 'PASS', evidence_digest: dig(entry.checks) };
  v.signature = sign(null, payload('verification', p, v), verifier.privateKey).toString('hex');
  const gate = createGate({ verifier: { id: verifier.id, key: verifier.publicPem }, approver: { id: 'owner', key: ownerPubPem }, now: () => now });
  const r = gate(p, v, approval, { tenant_id: 'genesis', baseline_digest: p.baseline_digest, candidate_digest: p.candidate_digest, allowed_scopes: ['skill_bank'] });
  return { ...r, proposal: p };
}

export function loadOwner(dir) {
  const k = dir + '/owner_key.pub.pem';
  return existsSync(k) ? readFileSync(k, 'utf8') : null;
}
export function loadApproval(dir, proposal_id) {
  const f = `${dir}/approvals/${proposal_id}.json`;
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null;
}
