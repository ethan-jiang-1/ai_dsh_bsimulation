import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { at } from '../../helpers/paths.mjs';
import { LANES } from '../../../checks/test/lanes.mjs';
import { LADDER_FIELDS, LADDER_RUNGS } from '../../../checks/gates/openspec.mjs';

const POLICY = at('docs/engineering/testing.md');
const SCHEMA = at('openspec/schemas/bizsim/schema.yaml');
const TEMPLATE = at('openspec/schemas/bizsim/templates/tasks.md');

function text(file) {
  return fs.readFileSync(file, 'utf8');
}

test('the policy table names every lane suffix the runner knows', () => {
  const policy = text(POLICY);
  for (const lane of LANES) {
    assert.ok(policy.includes(lane.suffix), `docs/testing.md does not name ${lane.suffix} (lane ${lane.id})`);
  }
  assert.match(policy, /This table is the SSOT/, 'the policy must declare itself the naming SSOT');
});

test('the landing schema projects every lane suffix and points at the policy', () => {
  const schema = text(SCHEMA);
  for (const lane of LANES) {
    assert.ok(schema.includes(lane.suffix), `schema.yaml does not name ${lane.suffix} (lane ${lane.id})`);
  }
  assert.match(schema, /docs\/engineering\/testing\.md/, 'schema.yaml must name the naming SSOT');
  assert.match(schema, /tests\/checks\/test\/lane-ssot\.test\.mjs/, 'schema.yaml must name the projection guard');
});

test('the tasks template asks for a lane suffix and names every lane id', () => {
  const template = text(TEMPLATE);
  assert.match(template, /lane suffix/, 'tasks.md must ask the author for the lane suffix');
  for (const lane of LANES) {
    assert.match(template, new RegExp(`\\b${lane.id}\\b`), `tasks.md does not name the ${lane.id} lane`);
  }
});

/**
 * The evidence ladder is DSH's five-step doctrine (export shape → behavior →
 * registry lifecycle → REAL composition → assembled transcript). A rung with no
 * asset is allowed only when the policy says so out loud with `缺口:`; a silent
 * omission is how a whole rung disappears from a repo without anyone noticing.
 */
test('the policy names every rung of the evidence ladder', () => {
  const policy = text(POLICY);
  for (const rung of LADDER_RUNGS) {
    assert.ok(policy.includes(rung), `docs/engineering/testing.md does not name rung "${rung}"`);
  }
});

test('every ladder rung points at an existing asset or declares its gap', () => {
  const lines = text(POLICY).split('\n');
  for (const rung of LADDER_RUNGS) {
    const row = lines.find((line) => line.startsWith('|') && line.includes(rung));
    assert.ok(row, `the ladder row for "${rung}" must be a table row that starts with "|"`);
    const cells = row.split('|').slice(1, -1).map((cell) => cell.trim());
    // Only a token that can carry evidence counts: a suite suffix from the lane
    // grammar, or a snapshot tree. Any other existing path (`docs/`) would make
    // the row green while naming nothing that could fail.
    const assets = [...row.matchAll(/`([^`]+)`/g)]
      .map((match) => match[1])
      .filter((token) => !token.includes('<'))
      .filter((token) => /\.(spec|e2e|entry|test)\.mjs$/.test(token) || token.startsWith('snapshots/'))
      .map((token) => token.replace(/^\.\//, ''));
    const existing = assets.filter((token) => {
      const candidate = token.replace(/\/\*\*.*$/, '').replace(/\/\*.*$/, '');
      return fs.existsSync(at(candidate));
    });
    const declaredGap = /缺口[:：]/.test(row);
    assert.ok(
      existing.length > 0 || declaredGap,
      `rung "${rung}" names no existing asset and carries no 缺口: marker (row: ${row.trim()})`,
    );
  }
});

test('the tasks template records the failure class, the lane choice, and the rung', () => {
  const template = text(TEMPLATE);
  for (const label of LADDER_FIELDS) {
    assert.match(template, new RegExp(`^- ${label}:`, 'm'), `tasks.md Delivery Record is missing "${label}"`);
  }
});
