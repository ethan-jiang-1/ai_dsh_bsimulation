import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  REGION_END,
  REGION_START,
  briefDigest,
  readiness,
  readBrief,
  readRegion,
  regionDigest,
  renderBriefText,
  validateBrief,
  writeBrief,
} from '../../packages/bizsim-pack/src/lib/brief.mjs';
import { runGate } from '../../packages/bizsim-pack/src/lib/check.mjs';
import { basisDigest } from '../../packages/bizsim-pack/src/lib/digest.mjs';
import { FINAL_SECTIONS, V9_FINAL_SECTIONS } from '../../packages/bizsim-pack/src/lib/gates/final.mjs';
import { appendDecision } from '../../packages/bizsim-pack/src/lib/ledger.mjs';
import { mutateState, readState, writeCurrent } from '../../packages/bizsim-pack/src/lib/state.mjs';
import { bsim, freshRun, writeAssessment, writeBasis, writeFinal, writeScenarios } from '../helpers/run.mjs';
import { ensureBrief, sampleBrief, writeBriefFile } from '../helpers/brief.mjs';

function assessedRun(type = 'quick_review') {
  const runDir = freshRun({ type });
  writeBasis(runDir);
  writeScenarios(runDir);
  writeAssessment(runDir);
  return runDir;
}

test('a complete v9 brief validates for every run type', () => {
  const runDir = freshRun({ type: 'decision_review' });
  const brief = sampleBrief(runDir);
  for (const type of ['quick_review', 'stress_test', 'decision_review']) {
    assert.deepEqual(validateBrief(brief, { runType: type }).errors, [], `${type} should accept the sample`);
  }
});

test('a missing field is named and a placeholder is rejected', () => {
  const runDir = freshRun({ type: 'quick_review' });
  const brief = sampleBrief(runDir);
  const missing = structuredClone(brief);
  delete missing.call.confidence_reason;
  assert.match(validateBrief(missing).errors.join('; '), /call\.confidence_reason/);

  const hollow = structuredClone(brief);
  hollow.crux[0].claim = 'Cited B-001.';
  assert.match(validateBrief(hollow).errors.join('; '), /placeholder/);

  const unowned = structuredClone(brief);
  unowned.crux[0].status = 'not_verified';
  unowned.crux[0].owner = '';
  unowned.crux[0].route = '';
  assert.match(validateBrief(unowned).errors.join('; '), /owner|route/);

  const circular = structuredClone(brief);
  circular.gaps[0].route = 'candidate:C1';
  assert.match(validateBrief(circular).errors.join('; '), /evidence route cannot be the candidate decision/);
});

test('a decision_review needs a clock and a review date', () => {
  const runDir = freshRun({ type: 'quick_review' });
  const brief = sampleBrief(runDir);
  brief.call.clock = '';
  brief.call.review_date = '';
  const errors = validateBrief(brief, { runType: 'decision_review' }).errors.join('; ');
  assert.match(errors, /call\.clock/);
  assert.match(errors, /call\.review_date/);
});

test('legacy is a schema fact; a v9 run without the brief is not_ready', () => {
  const v9 = freshRun({ type: 'quick_review' });
  const absent = readiness(v9);
  assert.equal(absent.state, 'not_ready');
  assert.deepEqual(absent.missing.map((item) => item.field), ['brief']);

  mutateState(v9, (state) => { state.run_schema_version = 8; });
  const legacy = readiness(v9);
  assert.equal(legacy.state, 'legacy');
  assert.equal(legacy.completeness, 'legacy');
});

test('readiness becomes ready_with_gaps for an owned critical gap', () => {
  const runDir = assessedRun();
  const body = readBrief(runDir).brief;
  const state = readiness(runDir, { brief: body });
  assert.equal(state.state, 'ready_with_gaps');
  assert.equal(state.completeness, 'complete');
  assert.match(state.evidence, /gaps:/);
});

test('the gate passes a rendered brief and fails a stale digest', () => {
  const runDir = assessedRun();
  const passed = runGate(runDir, 'brief');
  assert.equal(passed.ok, true, passed.errors.join('; '));
  assert.equal(passed.readiness.state, 'ready_with_gaps');

  mutateState(runDir, (state) => { state.phase = 'reviewed'; });
  appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt' });
  const stale = runGate(runDir, 'brief');
  assert.equal(stale.ok, false);
  assert.match(stale.errors.join('; '), /digest/);

  assert.equal(bsim(['brief', runDir, '--write']).status, 0);
  const fresh = runGate(runDir, 'brief');
  assert.equal(fresh.ok, true, fresh.errors.join('; '));
});

test('a v8 run keeps the legacy gate and refuses --write', () => {
  const runDir = assessedRun();
  mutateState(runDir, (state) => { state.run_schema_version = 8; });
  assert.equal(bsim(['brief', runDir, '--write']).status, 2);
  const gate = runGate(runDir, 'brief');
  assert.equal(gate.ok, true);
  assert.equal(gate.legacy, true);
});

test('the renderer replaces only the region and is idempotent', () => {
  const runDir = assessedRun();
  const assessment = path.join(runDir, 'assessment/ASSESSMENT.md');
  const before = fs.readFileSync(assessment, 'utf8');
  const head = before.slice(0, before.indexOf(REGION_START));
  const tail = before.slice(before.indexOf(REGION_END) + REGION_END.length);
  assert.match(before, /## Decision brief/);
  assert.ok(regionDigest(before), 'the rendered region carries a digest');

  assert.equal(bsim(['brief', runDir, '--write']).status, 0);
  const after = fs.readFileSync(assessment, 'utf8');
  assert.equal(after.slice(0, after.indexOf(REGION_START)), head);
  assert.equal(after.slice(after.indexOf(REGION_END) + REGION_END.length), tail);
  assert.equal(readRegion(after).body, readRegion(before).body);
});

test('the renderer refuses a missing marker and writes nothing', () => {
  const runDir = freshRun({ type: 'quick_review' });
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true });
  fs.writeFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), '# Assessment\n\nno region\n', 'utf8');
  writeBriefFile(runDir, sampleBrief(runDir));
  const before = fs.readFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), 'utf8');
  const result = writeBrief(runDir);
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /marked/);
  assert.equal(fs.readFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), 'utf8'), before);
});

test('the final gate requires the v9 brief region', () => {
  const runDir = assessedRun();
  mutateState(runDir, (state) => { state.phase = 'reviewed'; });
  appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt' });
  writeFinal(runDir);
  const ok = runGate(runDir, 'final');
  assert.equal(ok.ok, true, ok.errors.join('; '));

  const final = path.join(runDir, 'deliverables/FINAL.md');
  const text = fs.readFileSync(final, 'utf8');
  fs.writeFileSync(final, text.replace(REGION_START, REGION_START).replace(/\n- brief_digest: [a-f0-9]{64}/, '\n- brief_digest: ' + '0'.repeat(64)), 'utf8');
  const stale = runGate(runDir, 'final');
  assert.equal(stale.ok, false);
  assert.match(stale.errors.join('; '), /digest/);
});

test('the v9 template, skills, persona, and ledger carry the contract', () => {
  const root = path.resolve(new URL('../..', import.meta.url).pathname);
  const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
  const template = read('packages/bizsim-pack/workspace/templates/run/deliverables/FINAL.template.md');
  assert.match(template, /## Decision brief/);
  assert.match(template, /bizsim:brief:start/);
  assert.equal(template.includes('## One-minute summary'), false);

  const ledger = read('packages/bizsim-pack/workspace/templates/run/decisions/DECISIONS.md');
  assert.match(ledger, /\| note \|/);

  const synthesize = read('packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md');
  assert.match(synthesize, /assessment\/DECISION\.json/);
  assert.match(synthesize, /brief <run> --write/);
  assert.match(synthesize, /--gate brief/);

  const deliver = read('packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md');
  assert.match(deliver, /brief <run> --write/);
  assert.match(deliver, /--gate brief/);

  const persona = read('packages/bizsim-pack/presets/lead/preset.patch.yml');
  assert.match(persona, /H1\/H2 合成一张决策卡/);
  assert.match(persona, /不加 `\(Recommended\)`/);
});

test('structure requires the brief at simulated for v9', () => {
  const runDir = assessedRun();
  assert.equal(runGate(runDir, 'structure').ok, true);
  mutateState(runDir, (state) => {
    state.phase = 'simulated';
    state.basis_digest = basisDigest(runDir);
  });
  writeCurrent(runDir, readState(runDir));
  fs.rmSync(path.join(runDir, 'assessment/DECISION.json'));
  const missing = runGate(runDir, 'structure');
  assert.equal(missing.ok, false);
  assert.match(missing.errors.join('; '), /assessment\/DECISION\.json/);
});

test('a v8 FINAL keeps the twelve-section list and needs no region', () => {
  const runDir = freshRun({ type: 'quick_review' });
  const record = path.join(runDir, 'RUN_RECORD.md');
  fs.writeFileSync(record, fs.readFileSync(record, 'utf8').replace('| run_schema_version | 10 |', '| run_schema_version | 8 |'), 'utf8');
  mutateState(runDir, (state) => { state.run_schema_version = 8; state.phase = 'reviewed'; });
  appendDecision(runDir, { type: 'candidate_disposition', option: 'adopt' });
  writeFinal(runDir, { sections: FINAL_SECTIONS });
  const result = runGate(runDir, 'final');
  assert.equal(result.ok, true, result.errors.join('; '));
  const text = fs.readFileSync(path.join(runDir, 'deliverables/FINAL.md'), 'utf8');
  assert.match(text, /## One-minute summary/);
  assert.equal(text.includes('## Decision brief'), false);
  assert.deepEqual(FINAL_SECTIONS.filter((section) => !V9_FINAL_SECTIONS.includes(section)), ['One-minute summary']);
});

test('the committed brief corpus fails with named fields', () => {
  const root = path.resolve(new URL('../..', import.meta.url).pathname);
  const parse = (name) => JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/brief', name), 'utf8'));
  assert.deepEqual(validateBrief(parse('valid.json'), { runType: 'quick_review' }).errors, []);
  assert.match(validateBrief(parse('hollow.json'), { runType: 'quick_review' }).errors.join('; '), /placeholder/);
  assert.match(validateBrief(parse('circular.json'), { runType: 'quick_review' }).errors.join('; '), /evidence route cannot be the candidate decision/);
});

test('a hollow FINAL with no region fails the brief gate', () => {
  const runDir = assessedRun();
  const body = V9_FINAL_SECTIONS.map((section) => `## ${section}\n\nCited B-001.`).join('\n\n');
  fs.mkdirSync(path.join(runDir, 'deliverables'), { recursive: true });
  fs.writeFileSync(path.join(runDir, 'deliverables/FINAL.md'), `# FINAL\n\n${body}\n`, 'utf8');
  const result = runGate(runDir, 'brief');
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /no marked decision-brief region|placeholder/);
});

test('a legacy row shape renders its text, never undefined', () => {
  const runDir = freshRun({ type: 'decision_review' });
  const legacy = sampleBrief(runDir);
  legacy.against = {
    dissent: [{ lens: 'finance', dissent: 'the cut is not the value lever' }],
    red_team: [{ id: 'KT-1', source: 'work/red-team.md', criterion: 'backlog is unexecutable' }],
  };
  legacy.change = [{
    variable: 'headcount envelope',
    unit: 'person',
    period: '2026',
    effect: 'bound the irreversible action',
    effect_kind: 'level',
    threshold: 'no tranche before B-035 gates pass',
  }];
  const block = renderBriefText(legacy, 'test-digest');
  assert.doesNotMatch(block, /\bundefined\b/);
  assert.match(block, /the cut is not the value lever/);
  assert.match(block, /backlog is unexecutable/);
  assert.match(block, /not stated/);
});

test('writeBrief refuses a render that would publish undefined', () => {
  const runDir = assessedRun();
  ensureBrief(runDir);
  const before = fs.readFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), 'utf8');
  const bad = sampleBrief(runDir);
  bad.call.owner = 'undefined';
  writeBriefFile(runDir, bad);
  const result = writeBrief(runDir);
  assert.equal(result.ok, false);
  assert.match(result.errors.join('; '), /undefined/);
  assert.equal(fs.readFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), 'utf8'), before);
});

