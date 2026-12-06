import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writeProbeReport } from '../../../probes/e2e/report.mjs';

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

test('dsh-page cleanup never deletes an explicit home parent', () => {
  const source = fs.readFileSync(new URL('../../../probes/e2e/dsh-page.mjs', import.meta.url), 'utf8');
  assert.match(source, /const temporaryRoot = !explicitHome;/);
  assert.match(source, /if \(temporaryRoot && !keep && summary\.ok\)/);
  assert.doesNotMatch(source, /if \(!keep && summary\.ok\) fs\.rmSync\(root/);
});

function defaultOut(relative) {
  const source = fs.readFileSync(new URL(relative, import.meta.url), 'utf8');
  const found = /flag\('--out',\s*'([^']+)'\)/.exec(source);
  assert.ok(found, `${relative} has no default --out`);
  return path.posix.dirname(found[1]);
}

test('the two page-replay wrappers own separate report directories', () => {
  const dshPage = defaultOut('../../../probes/e2e/dsh-page.mjs');
  const decision = defaultOut('../../../probes/e2e/decision-signedin.mjs');
  assert.notEqual(
    dshPage,
    decision,
    'two wrappers sharing one --out directory means one overwritable report.json for two verdicts',
  );
});

test('dsh-page refuses a report it did not just write', () => {
  const source = fs.readFileSync(new URL('../../../probes/e2e/dsh-page.mjs', import.meta.url), 'utf8');
  assert.match(source, /fs\.rmSync\(reportFile, \{ force: true \}\)/, 'a stale report must be removed before the run');
  assert.match(source, /staleReport/, 'the wrapper must name a report older than the run');
  assert.match(source, /fresh:/, 'freshness must be a reported check');
  assert.match(source, /dsh-page-reports/, 'the summary needs a dated copy, not only the latest file');
});

test('dsh-page opens a live session instead of the dead fixture session', () => {
  const source = fs.readFileSync(new URL('../../../probes/e2e/dsh-page.mjs', import.meta.url), 'utf8');
  assert.match(source, /'--new-session'/, 'the gate must create the live session the bind route accepts');
  assert.match(source, /'--no-session-click'/, 'clicking the fixture session proves only the empty state');
  assert.doesNotMatch(source, /'--session', SESSION_TITLE/, 'the dead fixture session must not be the one opened');
  assert.match(
    source,
    /'--expect', '完整决策简报\|Full Decision Brief\|FINAL'/,
    'the expectation must match the bilingual Full Decision Brief action across zh and en',
  );
});

test('page-replay supports the live-session path the gate needs', () => {
  const source = fs.readFileSync(new URL('../../../probes/e2e/page-replay.mjs', import.meta.url), 'utf8');
  assert.match(source, /const newSession = has\('--new-session'\)/, 'page-replay must accept --new-session');
  assert.match(source, /New session\|新建会话/, 'it must find the page button in either locale');
  assert.match(source, /needs no tab click/, 'a directly rendered document must not be reported as a missing tab');
  assert.match(source, /sseWarnings/, 'page-replay must capture SSE disconnect/resync console warnings');
  const dshPage = fs.readFileSync(new URL('../../../probes/e2e/dsh-page.mjs', import.meta.url), 'utf8');
  assert.match(dshPage, /noPageErrors:/, 'dsh-page must enforce zero page exceptions');
  assert.match(dshPage, /noSseWarnings:/, 'dsh-page must enforce zero SSE disconnect/resync warnings');
  const domReplay = fs.readFileSync(new URL('../../../probes/e2e/dom-replay.mjs', import.meta.url), 'utf8');
  assert.match(domReplay, /chromeSpawns:\s*1/, 'dom-replay must reuse a single Chrome process across all views');
});
