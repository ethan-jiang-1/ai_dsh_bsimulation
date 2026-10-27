import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeProbeReport } from '../../probes/e2e/report.mjs';

test('a probe report keeps a dated copy when the latest is overwritten', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-probe-report-'));
  const out = path.join(dir, 'turn.png');
  writeProbeReport(out, { startedAt: '2026-10-28T00:00:00.000Z', ok: true });
  writeProbeReport(out, { startedAt: '2026-10-28T00:00:01.000Z', ok: false });

  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8')).ok, false);
  const archived = fs.readdirSync(path.join(dir, 'reports')).sort();
  assert.equal(archived.length, 2);
  assert.ok(archived.some((name) => name.startsWith('2026-10-28T00-00-00')));
  assert.ok(archived.some((name) => name.startsWith('2026-10-28T00-00-01')));
});
