// The test plays the owner's machine (its own key pair); the build itself never holds an owner private key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { admit, proposalFor } from '../bank/admission.mjs';
const CORE = process.env.FORTRESS_CORE || '/home/claude/archives/MASTER-AI-UNIFIED-CORE-RESILIENCE-v1/core';
const { createGate, payload } = await import(CORE + '/fortress.mjs');
const pem = k => k.publicKey.export({ type: 'spki', format: 'pem' });
const vk = generateKeyPairSync('ed25519'), owner = generateKeyPairSync('ed25519'), intruder = generateKeyPairSync('ed25519');
const verifier = { id: 'skillbank-verifier', privateKey: vk.privateKey, publicPem: pem(vk) };
const entry = () => ({ id: 'graph.louvain', version: '2.0.0', origin: { repo: 'r', commit: 'c', path: 'p' }, checks: [{ check: 'x', verdict: 'PASS' }], verdict: 'VERIFIED' });
const NOW = 1e12;
const approve = (e, key, nonce = 'a1') => { const p = proposalFor(e), a = { actor_id: 'owner', expiry: NOW + 1000, nonce }; a.signature = sign(null, payload('approval', p, a), key.privateKey).toString('hex'); return a; };
const run = (e, ownerPubPem, approval) => admit({ createGate, payload, entry: e, verifier, ownerPubPem, approval, now: NOW });

test('owner key not pinned → HOLD', () => assert.equal(run(entry(), null, approve(entry(), owner)).decision, 'HOLD'));
test('no approval file → HOLD', () => assert.equal(run(entry(), pem(owner), null).decision, 'HOLD'));
test('approval signed by a different key → HOLD', () => assert.equal(run(entry(), pem(owner), approve(entry(), intruder)).decision, 'HOLD'));
test('approval for other evidence (checks changed after signing) → HOLD', () => { const a = approve(entry(), owner); const e = entry(); e.checks.push({ check: 'y', verdict: 'PASS' }); assert.equal(run(e, pem(owner), a).decision, 'HOLD'); });
test('failed verification → HOLD even with valid owner approval', () => { const e = entry(); e.verdict = 'FAIL'; assert.equal(run(e, pem(owner), approve(e, owner)).decision, 'HOLD'); });
test('pinned owner key + valid signed approval → ALLOW', () => assert.equal(run(entry(), pem(owner), approve(entry(), owner)).decision, 'ALLOW'));
test('build script holds no owner private key', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../bank/build_registry.mjs', import.meta.url), 'utf8');
  assert.ok(!/ak\.privateKey|owner.*privateKey|'0'\.repeat\(128\)/.test(src));
});
