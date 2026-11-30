import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { summarizeSessionLog } from '../../packages/bizsim-pack/src/lib/session-log.mjs';
import { BP, ROOT, at } from '../helpers/paths.mjs';

const fixture = at('tests/fixtures/session/lead-l1.v4.jsonl');

test('session trace fixture exposes preset, persona, tool face, assistant, turn end', () => {
  const summary = summarizeSessionLog(fixture);
  assert.equal(summary.agentPreset, 'lead');
  assert.match(summary.systemText, /BizSim|推演主编/);
  const tools = summary.tools.map((tool) => (typeof tool === 'string' ? tool : tool.name));
  // The fixture is a synthetic historical-shape Lead session; the live fixed
  // role face is covered by the preset and trace-gate tests. Do not rewrite it
  // to chase today's tool roster.
  for (const tool of ['ask_user_question', 'present', 'spawn_teammate']) {
    assert.ok(tools.includes(tool), `missing ${tool}`);
  }
  assert.equal(summary.assistantText.trim(), 'BIZSIM-L1-OK');
  assert.equal(summary.turnEnded, true);
});
