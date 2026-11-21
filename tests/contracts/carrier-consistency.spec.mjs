import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PHASES, TRANSITIONS } from '../../packages/bizsim-pack/src/lib/state.mjs';
import { V9_FINAL_SECTIONS } from '../../packages/bizsim-pack/src/lib/gates/final.mjs';
import { TABLES } from '../../packages/bizsim-pack/src/lib/gates/plan.mjs';
import { FRAME_SECTIONS, FRAME_TABLES, FRAME_POSTURE_SECTION } from '../../packages/bizsim-pack/src/lib/gates/frame.mjs';
import { PANEL_REPORTS } from '../../packages/bizsim-pack/src/lib/gates/panel.mjs';
import { REQUIRED_COLUMNS, BASIS_SECTIONS } from '../../packages/bizsim-pack/src/lib/gates/basis.mjs';
import { parseDocument, findSection } from '../../packages/bizsim-pack/src/lib/document.mjs';

/**
 * A machine-derived cross-carrier contract: the shipped Lead skills must name an
 * `advance --to <phase>` for every phase the state model can reach, and every
 * scaffolded template must declare the exact sections its gate requires. No
 * per-bug regex here — every constant is imported from its gate/state owner.
 */
const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const LEAD_SKILLS = path.join(ROOT, 'packages/bizsim-pack/presets/lead/skills');
const TEMPLATES = path.join(ROOT, 'packages/bizsim-pack/scaffold/templates/run');

function readShipped(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function leadSkillText() {
  return fs.readdirSync(LEAD_SKILLS)
    .map((name) => fs.readFileSync(path.join(LEAD_SKILLS, name, 'SKILL.md'), 'utf8'))
    .join('\n');
}

function advanceTargets() {
  const targets = new Set();
  for (const match of leadSkillText().matchAll(/\badvance\s+(?:<run>|[^\s]+)\s+--to\s+([a-z_]+)/g)) {
    targets.add(match[1]);
  }
  return targets;
}

/** The section names a heading resolves to under the grammar's normalisation. */
function sectionsOf(text) {
  const doc = parseDocument(text);
  return new Set(doc.sections.map((section) => section.normalized));
}

test('every phase reachable from the state model is reachable from a shipped Lead skill', () => {
  const reachable = new Set();
  for (const from of PHASES) {
    for (const to of TRANSITIONS[from] ?? []) reachable.add(to);
  }
  const targets = advanceTargets();
  const missing = [...reachable].filter((phase) => !targets.has(phase)).sort();
  assert.deepEqual(missing, [], 'a non-terminal phase has no advance --to in the shipped Lead skills');
});

test('the FINAL template declares the exact v9 sections the final gate requires', () => {
  const text = readShipped('packages/bizsim-pack/scaffold/templates/run/deliverables/FINAL.template.md');
  const doc = parseDocument(text);
  assert.deepEqual(doc.issues, []);
  for (const section of V9_FINAL_SECTIONS) {
    assert.ok(findSection(doc, section), `FINAL.template.md lacks ## ${section}`);
  }
});

test('the candidate plan template declares every plan-gate table and the objective section', () => {
  const text = readShipped('packages/bizsim-pack/scaffold/templates/run/candidates/CANDIDATE.template.md');
  const doc = parseDocument(text);
  assert.deepEqual(doc.issues, []);
  for (const heading of [...Object.keys(TABLES), 'Objective And Boundary']) {
    assert.ok(findSection(doc, heading), `CANDIDATE.template.md lacks ## ${heading}`);
  }
});

test('the frame template declares every frame-gate section and table', () => {
  const text = readShipped('packages/bizsim-pack/scaffold/templates/run/frame/GOAL.md');
  const doc = parseDocument(text);
  assert.deepEqual(doc.issues, []);
  for (const heading of [...FRAME_SECTIONS, ...FRAME_TABLES.map((entry) => entry.heading), FRAME_POSTURE_SECTION]) {
    assert.ok(findSection(doc, heading), `GOAL.md lacks ## ${heading}`);
  }
});

test('the panel template declares every panel report section', () => {
  const text = readShipped('packages/bizsim-pack/scaffold/templates/run/panel/PANEL.md');
  const doc = parseDocument(text);
  assert.deepEqual(doc.issues, []);
  for (const report of PANEL_REPORTS) {
    assert.ok(findSection(doc, report), `PANEL.md lacks the ${report} report`);
  }
});

test('the basis skill names every required column and section the basis gate requires', () => {
  const skill = readShipped('packages/bizsim-pack/presets/lead/skills/basis/SKILL.md');
  for (const column of REQUIRED_COLUMNS) {
    assert.match(skill, new RegExp(column.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `basis SKILL.md lacks ${column}`);
  }
  for (const section of BASIS_SECTIONS) {
    assert.match(skill, new RegExp(section.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `basis SKILL.md lacks ${section}`);
  }
});

test('the scaffolded templates and skills parse without grammar issues', () => {
  const docs = [
    ...fs.readdirSync(LEAD_SKILLS).map((name) => `packages/bizsim-pack/presets/lead/skills/${name}/SKILL.md`),
    'packages/bizsim-pack/scaffold/templates/run/deliverables/FINAL.template.md',
    'packages/bizsim-pack/scaffold/templates/run/candidates/CANDIDATE.template.md',
    'packages/bizsim-pack/scaffold/templates/run/frame/GOAL.md',
    'packages/bizsim-pack/scaffold/templates/run/panel/PANEL.md',
    'packages/bizsim-pack/scaffold/templates/run/panel/brief.template.md',
    'packages/bizsim-pack/scaffold/templates/run/pev/a/VALIDATE.template.md',
  ];
  for (const rel of docs) {
    const issues = parseDocument(readShipped(rel)).issues;
    assert.deepEqual(issues, [], `${rel} has grammar issues: ${issues.map((issue) => issue.rule).join(', ')}`);
  }
});
