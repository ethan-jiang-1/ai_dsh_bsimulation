import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.mjs';
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.mjs';
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.mjs';
import { freshRun, writeAssessment, writeBasis } from '../../helpers/run.mjs';
import { readText, writeFile } from '../../helpers/paths.mjs';

function read(runDir, rel) {
  return fs.readFileSync(path.join(runDir, rel), 'utf8');
}

function write(runDir, rel, text) {
  writeFile(path.join(runDir, rel), text);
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
  fs.appendFileSync(file, [
    '| decision_id | claim | basis_refs | evidence_refs | confidence | impact | status | reviewer | plan_effect |',
    '|---|---|---|---|---|---|---|---|---|',
    '| D-002 | second claim | B-001 | SRC-9 | medium | high | accepted | human:lead | base |',
    '',
  ].join('\n'), 'utf8');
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


test('malformed source ledgers fail with named errors, not a gate crash', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir);

  fs.rmSync(path.join(runDir, 'basis/sources.json'));
  const missing = runGate(runDir, 'sources');
  assert.equal(missing.ok, false);
  assert.match(missing.errors.join('; '), /missing basis\/sources\.json/);

  writeBasis(runDir);
  write(runDir, 'basis/sources.json', '{');
  const badJson = runGate(runDir, 'sources');
  assert.equal(badJson.ok, false);
  assert.match(badJson.errors.join('; '), /basis\/sources\.json:/);

  writeBasis(runDir);
  write(runDir, 'basis/sources.json', `${JSON.stringify({ schema: 1, sources: [] }, null, 2)}\n`);
  const empty = runGate(runDir, 'sources');
  assert.equal(empty.ok, false);
  assert.match(empty.errors.join('; '), /needs a non-empty sources array/);

  writeBasis(runDir);
  const notObject = readJson(runDir, 'basis/sources.json');
  notObject.sources = [null];
  write(runDir, 'basis/sources.json', `${JSON.stringify(notObject, null, 2)}\n`);
  const object = runGate(runDir, 'sources');
  assert.equal(object.ok, false);
  assert.match(object.errors.join('; '), /sources\[0\] is not an object/);

  writeBasis(runDir);
  const badId = readJson(runDir, 'basis/sources.json');
  badId.sources[0].source_id = 'bad';
  write(runDir, 'basis/sources.json', `${JSON.stringify(badId, null, 2)}\n`);
  const id = runGate(runDir, 'sources');
  assert.equal(id.ok, false);
  assert.match(id.errors.join('; '), /has no SRC-\* source_id/);

  writeBasis(runDir);
  const duplicate = readJson(runDir, 'basis/sources.json');
  duplicate.sources.push({ ...duplicate.sources[0] });
  write(runDir, 'basis/sources.json', `${JSON.stringify(duplicate, null, 2)}\n`);
  const dup = runGate(runDir, 'sources');
  assert.equal(dup.ok, false);
  assert.match(dup.errors.join('; '), /duplicated/);

  writeBasis(runDir);
  const badHash = readJson(runDir, 'basis/sources.json');
  badHash.sources[0].sha256 = 'nope';
  write(runDir, 'basis/sources.json', `${JSON.stringify(badHash, null, 2)}\n`);
  const hash = runGate(runDir, 'sources');
  assert.equal(hash.ok, false);
  assert.match(hash.errors.join('; '), /sha256 must be 64 hex/);

  writeBasis(runDir);
  fs.rmSync(path.join(runDir, 'basis/BASIS.md'));
  const noTable = runGate(runDir, 'sources');
  assert.equal(noTable.ok, false);
  assert.match(noTable.errors.join('; '), /missing basis\/BASIS\.md/);
  assert.doesNotMatch(noTable.errors.join('; '), /gate crashed/);

  writeBasis(runDir);
  write(runDir, 'basis/BASIS.md', read(runDir, 'basis/BASIS.md').replace('## Sources', '## Sources Renamed'));
  const noSources = runGate(runDir, 'sources');
  assert.equal(noSources.ok, false);
  assert.match(noSources.errors.join('; '), /missing ## Sources table/);

  writeBasis(runDir);
  write(runDir, 'basis/BASIS.md', read(runDir, 'basis/BASIS.md').replace('## Coverage', '## Coverage Renamed'));
  const noCoverage = runGate(runDir, 'sources');
  assert.equal(noCoverage.ok, false);
  assert.match(noCoverage.errors.join('; '), /missing ## Coverage table/);

  writeBasis(runDir);
  write(runDir, 'basis/BASIS.md', read(runDir, 'basis/BASIS.md').replace('| SRC-1 | bp |', '| SRC-1 |  |'));
  const blankCell = runGate(runDir, 'sources');
  assert.equal(blankCell.ok, false);
  assert.match(blankCell.errors.join('; '), /has no kind in ## Sources/);

  writeBasis(runDir);
  const badBasis = readJson(runDir, 'basis/basis.json');
  badBasis.items[0].source_ref = 'nope';
  write(runDir, 'basis/basis.json', `${JSON.stringify(badBasis, null, 2)}\n`);
  const token = runGate(runDir, 'sources');
  assert.equal(token.ok, false);
  assert.match(token.errors.join('; '), /not a SRC-\* id/);

  writeBasis(runDir);
  write(runDir, 'basis/basis.json', '{');
  const brokenBasis = runGate(runDir, 'sources');
  assert.equal(brokenBasis.ok, true, 'the basis gate owns the JSON error; sources only resolves tokens');

  const emptyDir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-sources-')), 'missing');
  const noState = runGate(emptyDir, 'sources');
  assert.equal(noState.ok, false);
  assert.match(noState.errors.join('; '), /state/);

  writeBasis(runDir);
  mutateState(runDir, (state) => { delete state.run_schema_version; });
  const legacy = runGate(runDir, 'sources');
  assert.equal(legacy.ok, true);
  assert.equal(legacy.legacy, true);
});

test('a v2 digest ignores readiness with a mixed-case header', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir);
  sevenColumnSources(runDir);
  const md = read(runDir, 'basis/BASIS.md');
  write(runDir, 'basis/BASIS.md', md.replace('| readiness |', '| Readiness |'));
  const before = basisDigest(runDir);
  flipReadiness(runDir, 'SRC-1', 'reference_only');
  assert.equal(basisDigest(runDir), before);
});

test('sources rejects an empty Coverage table', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir);
  const file = path.join(runDir, 'basis/BASIS.md');
  assert.equal(runGate(runDir, 'sources').ok, true, 'the fixture must start green');

  const text = fs.readFileSync(file, 'utf8');
  const scaffold = text.replace(
    /## Coverage\n[\s\S]*?(?=\n## |$)/,
    '## Coverage\n\n| item | requirement | state | route |\n|---|---|---|---|\n',
  );
  fs.writeFileSync(file, scaffold, 'utf8');
  const result = runGate(runDir, 'sources');
  assert.equal(result.ok, false, 'a header-only Coverage table must not satisfy the sources gate');
  assert.match(result.errors.join('; '), /Coverage/);
});

test('sources and assessment gates fail closed on non-object or corrupt basis/sources.json', () => {
  const runDir = freshRun({ type: 'quick_review' });
  writeBasis(runDir);
  writeAssessment(runDir);
  write(runDir, 'basis/sources.json', 'null\n');
  const srcRes = runGate(runDir, 'sources');
  assert.equal(srcRes.ok, false);
  assert.match(srcRes.errors.join('; '), /must be a JSON object/);

  const assessRes = runGate(runDir, 'assessment');
  assert.equal(assessRes.ok, false);
  assert.match(assessRes.errors.join('; '), /must be a JSON object/);
});

