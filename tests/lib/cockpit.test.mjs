import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildProjection, isRunDir } from '../../packages/bizsim-pack/src/cockpit/projection.mjs';
import { registerCockpitRoutes } from '../../packages/bizsim-pack/src/cockpit/routes.mjs';
import { advanceViaCli, initViaCli, writeBasis, writeFinal, writePanel, writeScenarios } from '../helpers/run.mjs';

function reviewedRun() {
  const runDir = initViaCli('quick_review', { seed: true });
  writeBasis(runDir);
  writeScenarios(runDir);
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

test('the projection names the run, Basis gaps, scenarios, panel, HITL, and FINAL', () => {
  const runDir = reviewedRun();
  const basisFile = path.join(runDir, 'basis/basis.json');
  const basis = JSON.parse(fs.readFileSync(basisFile, 'utf8'));
  basis.items[0].status = 'missing';
  basis.items[0].materiality = 'decision_critical';
  fs.writeFileSync(basisFile, `${JSON.stringify(basis, null, 2)}\n`, 'utf8');
  writePanel(runDir);
  writeFinal(runDir);

  const data = buildProjection(runDir);
  assert.equal(data.phase, 'reviewed');
  assert.equal(data.iteration, 0);
  assert.equal(data.run_id, path.basename(runDir));
  assert.deepEqual(data.basis, { total: 1, gaps: 1, decision_critical: 1 });
  assert.deepEqual(data.scenarios, ['base', 'upside']);
  assert.equal(data.panel.status, 'recorded');
  assert.match(data.panel.consensus, /conditional/);
  assert.match(data.panel.dissent, /ops/);
  assert.equal(data.pending_hitl.type, 'candidate_disposition');
  assert.equal(data.blocked.requested, false);
  assert.deepEqual(data.final, { path: 'deliverables/FINAL.md', exists: true });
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

test('the host routes return a projection, FINAL, and 404 for a non-run', () => {
  const runDir = reviewedRun();
  writeFinal(runDir);
  const routes = new Map();
  const ctx = { webServer: { register: (route) => { routes.set(route.path, route.handler); return () => {}; } } };
  registerCockpitRoutes(ctx);
  assert.deepEqual([...routes.keys()], ['/bizsim/projection', '/bizsim/final']);

  const response = () => {
    const out = { status: 0, headers: {}, body: '' };
    return { out, res: { writeHead: (status, headers) => { out.status = status; out.headers = headers; }, end: (body) => { out.body = body; } } };
  };
  const ok = response();
  routes.get('/bizsim/projection')({ url: `/bizsim/projection?run=${encodeURIComponent(runDir)}` }, ok.res);
  assert.equal(ok.out.status, 200);
  assert.equal(JSON.parse(ok.out.body).phase, 'reviewed');

  const missing = response();
  routes.get('/bizsim/projection')({ url: '/bizsim/projection?run=%2Ftmp%2Fnope' }, missing.res);
  assert.equal(missing.out.status, 404);

  const final = response();
  routes.get('/bizsim/final')({ url: `/bizsim/final?run=${encodeURIComponent(runDir)}` }, final.res);
  assert.equal(final.out.status, 200);
  assert.match(final.out.body, /# FINAL/);
  assert.match(final.out.headers['Content-Type'], /text\/markdown/);
});
