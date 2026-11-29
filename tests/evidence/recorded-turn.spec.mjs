import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assertSessionFixtureVersion } from '../../vendor/dsh/packages/test-support/session-snapshot/lib/index.js';
import { at } from '../helpers/paths.mjs';

/**
 * Static fixture-shape contract. It pins the projected `session.v4.jsonl`
 * (header, seq/time projection, tool faces, answer, no credential) so a fixture
 * corruption or an accidental `refresh` rewrite fails here. It does NOT run the
 * host: runtime execution of the same fixture through the real Lead assembly is
 * `tests/evidence/recorded-turn-replay.e2e.mjs`.
 */

const FIXTURE = at('snapshots/session/lead-short/session.v4.jsonl');

function load() {
  return fs.readFileSync(FIXTURE, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

function messageText(message) {
  return (message?.content ?? []).filter((part) => part.type === 'text').map((part) => part.text ?? '').join('\n');
}

/** The fixture contract; exported for the tamper tests below. */
export function inspect(rows) {
  const errors = [];
  const header = rows.find((row) => row.type === 'session');
  if (!header) errors.push('missing session header');
  else {
    if (header.version !== 4) errors.push(`header version ${header.version} is not 4`);
    if (header.agentPreset !== 'lead') errors.push(`header preset ${header.agentPreset} is not lead`);
  }
  for (const row of rows) {
    if ('seq' in row || 'time' in row) errors.push(`${row.type}: body seq/time envelope must be projected away`);
  }
  const messages = rows.filter((row) => /^(system|user|assistant)\/message$/.test(row.type));
  for (const message of messages) {
    if (message.surfaceOp !== 'append') errors.push(`${message.type}: surfaceOp must be append`);
  }
  const system = messages.find((row) => row.type === 'system/message');
  const systemText = messageText(system?.data?.message);
  if (!systemText.includes('BizSim')) errors.push('system prompt lost BizSim');
  if (!systemText.includes('Lead')) errors.push('system prompt lost the Lead persona');
  const request = rows.find((row) => row.type === 'request/header');
  const tools = (request?.data?.header?.tools ?? []).map((tool) => tool.name);
  for (const name of ['panelist', 'validator', 'present', 'ask_user_question']) {
    if (!tools.includes(name)) errors.push(`tool face ${name} is missing`);
  }
  const context = rows.find((row) => row.type === 'request/context');
  if (context?.data?.provider !== 'deepseek-official') errors.push('provider is not deepseek-official');
  const assistant = messages.find((row) => row.type === 'assistant/message');
  const answer = messageText(assistant?.data?.message);
  if (answer !== 'BIZSIM-LEAD-RECORD-OK') errors.push(`answer changed: ${JSON.stringify(answer)}`);
  if (/sk-[A-Za-z0-9]{20,}/.test(JSON.stringify(rows))) errors.push('fixture carries a credential-shaped string');
  return { errors, header, systemText, tools, answer };
}

const rows = load();

test('the recorded turn keeps its header, projection, and answer', () => {
  const raw = fs.readFileSync(FIXTURE, 'utf8');
  assert.equal(assertSessionFixtureVersion('session.v4.jsonl', raw), 4);
  const result = inspect(rows);
  assert.deepEqual(result.errors, []);
  assert.equal(result.header.version, 4);
  assert.equal(result.answer, 'BIZSIM-LEAD-RECORD-OK');
});

test('the model-visible surface still carries the Lead persona and its tools', () => {
  const result = inspect(rows);
  assert.match(result.systemText, /决策简报/);
  assert.ok(result.tools.length >= 20, `expected the full tool surface, got ${result.tools.length}`);
  assert.ok(result.tools.includes('panelist') && result.tools.includes('validator'));
});

test('tampering the transcript goes red', () => {
  const clone = () => JSON.parse(JSON.stringify(rows));
  const dropAnswer = clone();
  dropAnswer.find((row) => row.type === 'assistant/message').data.message.content = [];
  assert.match(inspect(dropAnswer).errors.join('; '), /answer changed/);

  const dropSystem = clone();
  dropSystem.find((row) => row.type === 'system/message').data.message.content = [];
  assert.match(inspect(dropSystem).errors.join('; '), /system prompt lost/);

  const addEnvelope = clone();
  addEnvelope[1].seq = 0;
  assert.match(inspect(addEnvelope).errors.join('; '), /seq\/time envelope/);

  const dropTool = clone();
  const tools = dropTool.find((row) => row.type === 'request/header').data.header.tools;
  tools.splice(tools.findIndex((tool) => tool.name === 'panelist'), 1);
  assert.match(inspect(dropTool).errors.join('; '), /tool face panelist is missing/);

  const secret = clone();
  secret.find((row) => row.type === 'user/message').data.content[0].text += ' sk-abcdefghijklmnopqrstuvwx';
  assert.match(inspect(secret).errors.join('; '), /credential-shaped/);
});
