// Run on the OWNER's machine only. Signs an approval for one registry entry with the owner's private key.
//   node bank/owner_sign.mjs <owner_private.pem> <entry-id> [registry.json]
// Writes bank/approvals/<proposal_id>.json. Valid 5 minutes (gate limit) — run build_registry right after.
// One-time setup: openssl genpkey -algorithm ed25519 -out owner_private.pem && openssl pkey -in owner_private.pem -pubout -out bank/owner_key.pub.pem
import { createPrivateKey, sign, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const [keyPath, id, regPath = join(here, 'registry.json')] = process.argv.slice(2);
const CORE = process.env.FORTRESS_CORE || '/home/claude/archives/MASTER-AI-UNIFIED-CORE-RESILIENCE-v1/core';
const { payload } = await import(CORE + '/fortress.mjs');
const { proposalFor } = await import('./admission.mjs');
const reg = JSON.parse(readFileSync(regPath, 'utf8'));
const e = reg.entries.find(x => x.id === id); if (!e) throw Error('no entry ' + id);
const p = proposalFor(e);
const a = { actor_id: 'owner', expiry: Date.now() + 290000, nonce: 'a_' + randomBytes(8).toString('hex') };
a.signature = sign(null, payload('approval', p, a), createPrivateKey(readFileSync(keyPath))).toString('hex');
mkdirSync(join(here, 'approvals'), { recursive: true });
writeFileSync(join(here, 'approvals', p.proposal_id + '.json'), JSON.stringify(a));
console.log('approved', id, '→', p.proposal_id);
