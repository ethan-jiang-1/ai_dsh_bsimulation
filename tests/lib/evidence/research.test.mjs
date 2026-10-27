import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readState } from '../../../packages/bizsim-pack/src/lib/state.mjs';
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.mjs';
import { advanceViaCli, bsim, initViaCli } from '../../helpers/run.mjs';

const URL_A = 'https://example.test/a';
const HASH = 'a'.repeat(64);

function planFile() {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-plan-')), 'plan.json');
  fs.writeFileSync(file, `${JSON.stringify({
    schema: 1,
    plan_id: 'RP-1',
    gap_basis_refs: ['B-001'],
    purpose: 'resolve the pricing gap',
    urls: [{ url: URL_A, purpose: 'pricing fact' }],
    limits: { max_requests: 1, timeout_ms: 10000 },
    output_handling: 'metadata and hash only',
    status: 'draft',
  }, null, 2)}\n`, 'utf8');
  return file;
}

function plannedAtBasis() {
  const runDir = initViaCli('quick_review', { seed: true });
  assert.equal(bsim(['research', 'plan', runDir, '--file', planFile()]).status, 0);
  assert.equal(bsim(['research', 'approve', runDir, '--plan', 'RP-1']).status, 0);
  advanceViaCli(runDir, ['framed', 'basis']);
  return runDir;
}

test('plan, approve, record, and accept form one auditable batch', () => {
  const runDir = plannedAtBasis();
  const record = bsim(['research', 'record', runDir, '--url', URL_A, '--sha256', HASH, '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', '2026-10-22', '--quality', 'primary']);
  assert.equal(record.status, 0, record.stderr);
  assert.match(record.stdout, /SRC-2/);
  const sources = JSON.parse(fs.readFileSync(path.join(runDir, 'basis/sources.json'), 'utf8'));
  assert.equal(sources.sources[1].readiness, 'reference_only');
  assert.match(fs.readFileSync(path.join(runDir, 'basis/BASIS.md'), 'utf8'), /\| SRC-2 \| url \|/);
  assert.equal(runGate(runDir, 'sources').ok, true);

  advanceViaCli(runDir, ['simulated', 'reviewed']);
  const accept = bsim(['research', 'accept', runDir, '--source', 'SRC-2', '--reviewer', 'DEC-001']);
  assert.equal(accept.status, 0, accept.stderr);
  const accepted = JSON.parse(fs.readFileSync(path.join(runDir, 'basis/sources.json'), 'utf8'));
  assert.equal(accepted.sources[1].readiness, 'evidence_ready');
  assert.equal(runGate(runDir, 'structure').ok, true, 'readiness is review state, not the frozen material identity');
  assert.equal(runGate(runDir, 'sources').ok, true);
});

test('captured research is reference-only until a human accepts it', () => {
  const runDir = plannedAtBasis();
  const record = bsim(['research', 'record', runDir, '--url', URL_A, '--sha256', HASH, '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', '2026-10-22', '--quality', 'primary']);
  assert.equal(record.status, 0, record.stderr);
  const sources = JSON.parse(fs.readFileSync(path.join(runDir, 'basis/sources.json'), 'utf8'));
  const captured = sources.sources.find((source) => source.locator === URL_A);
  assert.equal(captured.readiness, 'reference_only');
  assert.equal(runGate(runDir, 'sources').ok, true);
});

test('record rejects a missing hash and an unapproved URL', () => {
  const runDir = plannedAtBasis();
  const noHash = bsim(['research', 'record', runDir, '--url', URL_A, '--sha256', 'nope', '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', 'x', '--quality', 'y']);
  assert.equal(noHash.status, 2);
  const other = bsim(['research', 'record', runDir, '--url', 'https://example.test/other', '--sha256', HASH, '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', 'x', '--quality', 'y']);
  assert.equal(other.status, 2);
  assert.match(other.stderr, /not in the approved plan/);
});

test('record is pre-simulation and approve needs a plan', () => {
  const runDir = initViaCli('quick_review', { seed: true });
  assert.equal(bsim(['research', 'approve', runDir, '--plan', 'RP-1']).status, 2);
  assert.equal(bsim(['research', 'plan', runDir, '--file', planFile()]).status, 0);
  assert.equal(bsim(['research', 'approve', runDir, '--plan', 'RP-1']).status, 0);
  advanceViaCli(runDir, ['framed', 'basis', 'simulated']);
  const late = bsim(['research', 'record', runDir, '--url', URL_A, '--sha256', HASH, '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', 'x', '--quality', 'y']);
  assert.equal(late.status, 2);
  assert.match(late.stderr, /pre-simulation/);
});

test('accept needs reviewed and a real DEC reviewer', () => {
  const runDir = plannedAtBasis();
  assert.equal(bsim(['research', 'record', runDir, '--url', URL_A, '--sha256', HASH, '--retrieved-at', '2026-10-23T00:00:00.000Z', '--license', 'CC-BY', '--freshness', 'x', '--quality', 'y']).status, 0);
  const early = bsim(['research', 'accept', runDir, '--source', 'SRC-2', '--reviewer', 'DEC-001']);
  assert.equal(early.status, 2);
  assert.match(early.stderr, /reviewed/);
  advanceViaCli(runDir, ['simulated', 'reviewed']);
  assert.equal(bsim(['research', 'accept', runDir, '--source', 'SRC-2', '--reviewer', 'DEC-999']).status, 2);
});
