import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bootAndReplay, captureWorkspaceSnapshot } from '../helpers/snapshot-replay.mjs';
import { at, tempDir } from '../helpers/paths.mjs';

/**
 * unit-blind-spot: deterministic mid-stream cancellation (`hang` + `readyFile`
 * barrier + real Web RPC `session/cancel`) can only be proved across the real
 * DSH host, llm-replay cursor, and JSONL session persistence boundary.
 */

const FIXTURE = at('snapshots/session/lead-short/session.v4.jsonl');

async function waitForFile(filePath, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fs.existsSync(filePath)) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
}

test('llm-replay hang + readyFile barrier (0.2.2): session/cancel deterministically interrupts an active Lead turn with zero blind sleep', async () => {
  const root = tempDir('bsim-replay-hang-');
  const home = path.join(root, 'home');
  const workspace = path.join(root, 'workspace');
  const readyFile = path.join(root, 'hang.ready');
  const overrideFile = path.join(root, 'replay.override.json');

  fs.writeFileSync(
    overrideFile,
    JSON.stringify([
      { kind: 'hang', readyFile },
    ], null, 2),
    'utf8',
  );

  let barrierReached = false;
  const result = await bootAndReplay(home, workspace, {
    fixture: FIXTURE,
    overrideFile,
    onPromptSent: async ({ rpc, sessionId }) => {
      barrierReached = await waitForFile(readyFile, 30000);
      assert.equal(barrierReached, true, 'llm-replay hang entry must write readyFile before cancellation');
      await rpc('session/cancel', { request: { sessionId } });
    },
  });
  const finalWorkspace = await captureWorkspaceSnapshot(workspace);

  assert.equal(barrierReached, true, 'deterministic readyFile barrier must fire');
  assert.equal(fs.existsSync(readyFile), true, 'readyFile marker must exist on disk');
  assert.notEqual(result.turnEndReason, 'completed', 'cancelled hang turn must never settle as completed');
  assert.match(String(result.turnEndReason ?? ''), /cancel|abort|interrupt/i, `expected cancelled turnEndReason, got ${result.turnEndReason}`);
  assert.deepEqual(finalWorkspace, result.initialWorkspace, 'cancelled turn must leave workspace untouched (Mb = 0)');
});
