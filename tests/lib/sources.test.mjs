import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runGate } from '../../packages/bizsim-pack/src/lib/check.mjs';
import { basisDigest } from '../../packages/bizsim-pack/src/lib/digest.mjs';
import { mutateState } from '../../packages/bizsim-pack/src/lib/state.mjs';
import { freshRun, writeBasis } from '../helpers/run.mjs';

function read(runDir, rel) {
  return fs.readFileSync(path.join(runDir, rel), 'utf8');
}

function write(runDir, rel, text) {
  fs.writeFileSync(path.join(runDir, rel), text, 'utf8');
}

function readJson(runDir, rel) {
  return JSON.parse(read(runDir, rel));
}

test('a valid source ledger, coverage, and Basis refs pass the sources gate', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir);
  const result = runGate(runDir, 'sources');
  assert.equal(result.ok, true, result.errors.join('; '));
});

test('an unknown source_ref fails and names the row', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir);
  const data = readJson(runDir, 'basis/basis.json');
  data.items[0].source_ref = 'SRC-9';
  write(runDir, 'basis/basis.json', `${JSON.stringify(data, null, 2)}\n`);
  const result = runGate(runDir, 'sources');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /B-001 source_ref "SRC-9" is not in basis\/sources\.json/);
});

test('a secret source fails the gate', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir);
  const data = readJson(runDir, 'basis/sources.json');
  data.sources.push({
    source_id: 'SRC-2',
    kind: 'human_statement',
    locator: 'interview',
    owner: 'lead',
    sha256: 'not_available',
    readiness: 'reference_only',
    sensitivity: 'secret',
    note: 'do not persist',
  });
  write(runDir, 'basis/sources.json', `${JSON.stringify(data, null, 2)}\n`);
  const result = runGate(runDir, 'sources');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /SRC-2 is secret/);
});

test('a required missing coverage row needs a route', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir);
  const basis = read(runDir, 'basis/BASIS.md').replace('| pricing | required | available | none |', '| pricing | required | missing |  |');
  write(runDir, 'basis/BASIS.md', basis);
  const result = runGate(runDir, 'sources');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /required\+missing/);
});

test('the Markdown Sources table and the JSON ledger must name the same ids', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir);
  const basis = read(runDir, 'basis/BASIS.md').replace(/\| SRC-1 \| bp \| input\/BP\.md \| lead \| [a-f0-9]{64} \| evidence_ready \| internal \| fixture BP \|/, '');
  write(runDir, 'basis/BASIS.md', basis);
  const result = runGate(runDir, 'sources');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /SRC-1 is missing from ## Sources/);
});

test('a D-ID evidence token must resolve', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir);
  const file = path.join(runDir, 'assessment/DECISIONS.md');
  fs.appendFileSync(file, '| D-002 | second claim | B-001 | SRC-9 | medium | high | accepted | base |\n', 'utf8');
  const result = runGate(runDir, 'sources');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /D-002 evidence cites SRC-9/);
});

test('the Basis digest includes the source ledger', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir);
  const before = basisDigest(runDir);
  const data = readJson(runDir, 'basis/sources.json');
  data.sources[0].note = 'changed note';
  write(runDir, 'basis/sources.json', `${JSON.stringify(data, null, 2)}\n`);
  assert.notEqual(basisDigest(runDir), before);
});

function sevenColumnSources(runDir, readiness = 'evidence_ready') {
  const bpSha = JSON.parse(read(runDir, 'state.json')).bp_sha256;
  const text = read(runDir, 'basis/BASIS.md');
  const start = text.indexOf('## Sources');
  const end = text.indexOf('## Coverage');
  assert.ok(start >= 0 && end > start, 'fixture needs Sources and Coverage sections');
  const table = [
    '## Sources',
    '',
    '| source_id | kind | locator | owner | sha256 | readiness | sensitivity |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    `| SRC-1 | bp | input/BP.md | lead | ${bpSha} | ${readiness} | internal |`,
    '',
  ].join('\n');
  write(runDir, 'basis/BASIS.md', text.slice(0, start) + table + text.slice(end));
}

function flipReadiness(runDir, sourceId, readiness) {
  const md = read(runDir, 'basis/BASIS.md');
  const row = `| ${sourceId} | bp | input/BP.md | lead | ${JSON.parse(read(runDir, 'state.json')).bp_sha256} | evidence_ready | internal |`;
  assert.ok(md.includes(row), 'fixture row must be the 7-column shape');
  write(runDir, 'basis/BASIS.md', md.replace(row, row.replace('evidence_ready', readiness)));
  const data = readJson(runDir, 'basis/sources.json');
  data.sources.find((source) => source.source_id === sourceId).readiness = readiness;
  write(runDir, 'basis/sources.json', `${JSON.stringify(data, null, 2)}\n`);
}

test('a v2 digest ignores a readiness-only flip on a 7-column Sources table', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir);
  sevenColumnSources(runDir);
  const before = basisDigest(runDir);
  flipReadiness(runDir, 'SRC-1', 'reference_only');
  assert.equal(basisDigest(runDir), before);
});

test('a v2 digest still moves on a content change', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir);
  sevenColumnSources(runDir);
  const before = basisDigest(runDir);
  const data = readJson(runDir, 'basis/sources.json');
  data.sources[0].locator = 'input/BP-renamed.md';
  write(runDir, 'basis/sources.json', `${JSON.stringify(data, null, 2)}\n`);
  assert.notEqual(basisDigest(runDir), before);
});

test('a v1 digest keeps the legacy readiness sensitivity', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir);
  sevenColumnSources(runDir);
  mutateState(runDir, (state) => { state.basis_digest_version = 1; });
  const before = basisDigest(runDir);
  flipReadiness(runDir, 'SRC-1', 'reference_only');
  assert.notEqual(basisDigest(runDir), before);
});

