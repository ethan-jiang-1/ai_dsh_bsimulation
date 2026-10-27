import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildProjection, isRunDir } from '../../../packages/bizsim-pack/src/cockpit/projection.mjs';
import { registerCockpitRoutes } from '../../../packages/bizsim-pack/src/cockpit/routes.mjs';
import { mutateState } from '../../../packages/bizsim-pack/src/lib/state.mjs';
import { advanceViaCli, initViaCli, writeFinal } from '../../helpers/run.mjs';

function reviewedRun() {
  const runDir = initViaCli('quick_review', { seed: true });
  advanceViaCli(runDir, ['framed', 'basis', 'simulated', 'reviewed']);
  return runDir;
}

function fileHashes(dir) {
  const hashes = {};
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else hashes[path.relative(dir, full)] = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
    }
  };
  walk(dir);
  return hashes;
}

test('the projection returns the v2 run, readiness, brief, ask, and FINAL', () => {
  const runDir = reviewedRun();
  writeFinal(runDir);
  const data = buildProjection(runDir);
  assert.equal(data.run.id, path.basename(runDir));
  assert.equal(data.run.type, 'quick_review');
  assert.equal(data.run.schema, 10);
  assert.equal(data.legacy, false);
  assert.equal(data.readiness.state, 'ready_with_gaps');
  assert.equal(data.readiness.completeness, 'complete');
  assert.equal(data.brief.schema, 'decision-brief/1');
  assert.equal(data.brief.call.recommendation, 'no_go');
  assert.ok(data.brief.ask.options.length >= 2);
  assert.equal(data.ask.hitl.type, 'review_route');
  assert.equal(data.ask.recorded, null);
  assert.ok(data.process.steps.some((step) => step.id === 'basis' && step.state === 'ran'));
  assert.equal(data.process.level, 'quick');
  assert.ok(data.process.gates.includes('brief'));
  assert.equal(data.audit.dids, 1);
  assert.ok(data.audit.sources >= 1);
  assert.deepEqual(data.final, { path: 'deliverables/FINAL.md', exists: true });
  assert.deepEqual(data.errors, []);
  assert.deepEqual(data.missing, []);
});

test('the projection writes nothing', () => {
  const runDir = reviewedRun();
  const before = fileHashes(runDir);
  buildProjection(runDir);
  buildProjection(runDir);
  assert.deepEqual(fileHashes(runDir), before);
});

test('a non-run directory is rejected', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-not-run-'));
  assert.equal(isRunDir(dir), false);
  assert.throws(() => buildProjection(dir), /not a BizSim run bundle/);
  assert.equal(isRunDir(path.join(dir, 'missing')), false);
});

test('a v8 run is legacy with no brief and no readiness word', () => {
  const runDir = reviewedRun();
  mutateState(runDir, (state) => { state.run_schema_version = 8; });
  const data = buildProjection(runDir);
  assert.equal(data.legacy, true);
  assert.equal(data.readiness.state, 'legacy');
  assert.equal(data.brief, null);
  assert.equal(data.ask.question, null);
});

test('a v9 run without a brief is not_ready, never legacy', () => {
  const runDir = reviewedRun();
  fs.rmSync(path.join(runDir, 'assessment/DECISION.json'));
  const data = buildProjection(runDir);
  assert.equal(data.legacy, false);
  assert.equal(data.readiness.state, 'not_ready');
  assert.deepEqual(data.missing.map((item) => item.field), ['brief']);
  assert.equal(data.brief, null);
});

test('a truncated brief degrades with errors, not a 500', () => {
  const runDir = reviewedRun();
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), '{"schema": "decision-brief/1",', 'utf8');
  const data = buildProjection(runDir);
  assert.equal(data.legacy, false);
  assert.equal(data.brief, null);
  assert.ok(data.errors.some((error) => /assessment\/DECISION\.json/.test(error)));
});

test('the host routes return a projection, FINAL, and 404 for a non-run', () => {
  const runDir = reviewedRun();
  writeFinal(runDir);
  const routes = new Map();
  const ctx = { webServer: { register: (route) => { routes.set(route.path, route.handler); return () => {}; } } };
  registerCockpitRoutes(ctx);
  assert.deepEqual([...routes.keys()], ['/bizsim/projection', '/bizsim/final', '/bizsim/cases']);

  const response = () => {
    const out = { status: 0, headers: {}, body: '' };
    return { out, res: { writeHead: (status, headers) => { out.status = status; out.headers = headers; }, end: (body) => { out.body = body; } } };
  };
  const ok = response();
  routes.get('/bizsim/projection')({ url: `/bizsim/projection?run=${encodeURIComponent(runDir)}` }, ok.res);
  assert.equal(ok.out.status, 200);
  assert.equal(JSON.parse(ok.out.body).run.type, 'quick_review');

  const missing = response();
  routes.get('/bizsim/projection')({ url: '/bizsim/projection?run=%2Ftmp%2Fnope' }, missing.res);
  assert.equal(missing.out.status, 404);

  const final = response();
  routes.get('/bizsim/final')({ url: `/bizsim/final?run=${encodeURIComponent(runDir)}` }, final.res);
  assert.equal(final.out.status, 200);
  assert.match(final.out.body, /# FINAL/);
  assert.match(final.out.headers['Content-Type'], /text\/markdown/);
});
