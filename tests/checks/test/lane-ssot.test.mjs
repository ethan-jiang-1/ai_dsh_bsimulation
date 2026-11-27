import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { at } from '../../helpers/paths.mjs';
import { LANES } from '../../../checks/test/lanes.mjs';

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
