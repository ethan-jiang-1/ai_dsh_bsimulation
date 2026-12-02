import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { registerCockpitRoutes } from '../../../packages/bizsim-pack/src/cockpit/routes.mjs';
import { initRun } from '../../../packages/bizsim-pack/src/lib/init.mjs';
import { writeRunSetMarker } from '../../../packages/bizsim-pack/src/lib/case-create.mjs';
import { BP, tempDir } from '../../helpers/paths.mjs';

function makeRouter(extras = {}) {
  const routes = new Map();
  const traceRecords = [];
  const ctx = {
    connection: { requestRejection: () => undefined },
    webServer: {
      register: (def) => {
        routes.set(def.path, def.handler);
        return () => { routes.delete(def.path); };
      },
    },
    logger: (name) => ({
      info: (...args) => traceRecords.push({ name, level: 'info', args }),
      warn: (...args) => traceRecords.push({ name, level: 'warn', args }),
      error: (...args) => traceRecords.push({ name, level: 'error', args }),
    }),
    ...extras,
  };
  const dispose = registerCockpitRoutes(ctx, extras.options);
  return { routes, traceRecords, dispose };
}

async function callRoute(routes, routePath, { method = 'GET', query = '', body = undefined } = {}) {
  const handler = routes.get(routePath);
  assert.ok(handler, `route ${routePath} not registered`);
  const chunks = body === undefined ? [] : [typeof body === 'string' ? body : JSON.stringify(body)];
  const req = Object.assign(Readable.from(chunks), {
    method,
    url: query ? `${routePath}?${query}` : routePath,
  });
  const out = { status: 0, headers: {}, raw: '' };
  const res = {
    writeHead: (status, headers) => { out.status = status; out.headers = headers ?? {}; },
    end: (payload = '') => { out.raw = String(payload); },
  };
  await handler(req, res);
  let json = null;
  try { json = JSON.parse(out.raw); } catch { /* non-JSON text/markdown body */ }
  return { ...out, json };
}

function makeProject() {
  const root = tempDir('bsim-routes-adv-');
  const project = path.join(root, 'project');
  const runs = path.join(project, 'runs');
  fs.mkdirSync(runs, { recursive: true });
  writeRunSetMarker(runs);
  const runDir = path.join(runs, 'case-alpha');
  initRun({ runDir, bpPath: BP, runType: 'decision_review' });
  return { root, project, runs, runDir };
}

test('POST /bizsim/run-settings persists to real disk _run-settings.json and rejects invalid values without mutating disk', async () => {
  const { project, runs } = makeProject();
  const { routes, traceRecords } = makeRouter();
  const settingsFile = path.join(runs, '_run-settings.json');

  // Invalid pace and invalid evidence must return 400 and leave disk untouched.
  const badPace = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    body: { workspace: project, settings: { pace: 'warp-speed' } },
  });
  assert.equal(badPace.status, 400);
  assert.equal(badPace.json?.code, 'invalid-settings-value');
  assert.equal(fs.existsSync(settingsFile), false, 'rejected write must never create _run-settings.json');
  assert.ok(traceRecords.some((r) => r.name === 'bizsim:cockpit' && r.level === 'warn'));

  // Valid write must persist to actual disk and round-trip through GET (RE-03 disk oracle).
  const okWrite = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    body: { workspace: project, settings: { pace: 'fast', evidence: 'public_research', output: 'brief', locale: 'en' } },
  });
  assert.equal(okWrite.status, 200);
  assert.equal(fs.existsSync(settingsFile), true, 'valid write must land on disk');
  const onDisk = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
  assert.equal(onDisk.pace, 'fast');
  assert.equal(onDisk.evidence, 'public_research');
  assert.equal(onDisk.output, 'brief');
  assert.equal(onDisk.locale, 'en');

  const okRead = await callRoute(routes, '/bizsim/run-settings', {
    method: 'GET',
    query: `workspace=${encodeURIComponent(project)}`,
  });
  assert.equal(okRead.status, 200);
  assert.equal(okRead.json?.settings?.pace, 'fast');

  // Corrupt JSON on disk must fail loudly with 500 settings-unreadable (never silent defaults).
  fs.writeFileSync(settingsFile, '{corrupt json', 'utf8');
  const corruptRead = await callRoute(routes, '/bizsim/run-settings', {
    method: 'GET',
    query: `workspace=${encodeURIComponent(project)}`,
  });
  assert.equal(corruptRead.status, 500);
  assert.equal(corruptRead.json?.code, 'settings-unreadable');
  assert.ok(traceRecords.some((r) => r.name === 'bizsim:cockpit' && r.level === 'error'));
});

test('/bizsim/final refuses symlink escape and /bizsim/projection refuses run-set-as-workspace and traversal', async () => {
  const { root, runs, runDir } = makeProject();
  const { routes } = makeRouter();

  // Symlink escape on deliverables/FINAL.md
  const outside = path.join(root, 'outside');
  fs.mkdirSync(outside, { recursive: true });
  fs.writeFileSync(path.join(outside, 'FINAL.md'), '# OUTSIDE SECRET\n', 'utf8');
  fs.rmSync(path.join(runDir, 'deliverables'), { recursive: true, force: true });
  fs.symlinkSync(outside, path.join(runDir, 'deliverables'));

  const symFinal = await callRoute(routes, '/bizsim/final', {
    query: `run=${encodeURIComponent(runDir)}`,
  });
  assert.equal(symFinal.status, 400);
  assert.equal(symFinal.json?.code, 'symlink-final');

  // Run set passed as workspace
  const onRunSet = await callRoute(routes, '/bizsim/projection', {
    query: `run=${encodeURIComponent(runs)}`,
  });
  assert.equal(onRunSet.status, 404);
  assert.equal(onRunSet.json?.code, 'run-set-as-workspace');

  // Traversal outside run bundle
  const traversal = await callRoute(routes, '/bizsim/projection', {
    query: `run=${encodeURIComponent(path.join(runDir, '../../../etc'))}`,
  });
  assert.equal(traversal.status, 404);
  assert.equal(traversal.json?.code, 'not-a-run');
});

test('/bizsim/projection?detail=studio degrades cleanly on corrupt basis/model/DECISION artifacts without throwing 500', async () => {
  const { runDir } = makeProject();
  const { routes } = makeRouter();

  fs.writeFileSync(path.join(runDir, 'basis/basis.json'), '{bad json', 'utf8');
  fs.writeFileSync(path.join(runDir, 'basis/sources.json'), '{bad sources', 'utf8');
  fs.writeFileSync(path.join(runDir, 'scenarios/model.json'), '{"derived":"not-array"}', 'utf8');
  fs.mkdirSync(path.join(runDir, 'assessment'), { recursive: true });
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), '{"call":', 'utf8');

  const studio = await callRoute(routes, '/bizsim/projection', {
    query: `run=${encodeURIComponent(runDir)}&detail=studio`,
  });
  assert.equal(studio.status, 200);
  assert.equal(studio.json?.schema, 'bizsim-studio/1');
  assert.ok(Array.isArray(studio.json?.errors) && studio.json.errors.length >= 2, 'corrupt basis & sources must surface in errors[]');
  assert.deepEqual(studio.json?.model?.derived, []);

  // Prototype-pollution detail parameter must fall back cleanly to default projection.
  const proto = await callRoute(routes, '/bizsim/projection', {
    query: `run=${encodeURIComponent(runDir)}&detail=__proto__`,
  });
  assert.equal(proto.status, 200);
  assert.ok(proto.json?.run?.id === 'case-alpha');
});

test('an unbound session reads a 200 empty projection and writes no warn', async () => {
  const { runDir } = makeProject();
  const { routes, traceRecords } = makeRouter();

  // No run bound: the steady state the Cockpit 2s poll hits. Empty, not an error.
  const noQuery = await callRoute(routes, '/bizsim/projection');
  assert.equal(noQuery.status, 200, 'an unbound session must read as empty, not 404');
  assert.equal(noQuery.json?.code, 'no-run');
  assert.equal(noQuery.json?.run, null);
  assert.ok(!('readiness' in (noQuery.json ?? {})), 'the empty read must not carry case fields');

  // The live poll shape: a session the host cannot resolve to a run.
  const unknownSession = await callRoute(routes, '/bizsim/projection', { query: 'session=session-nobody' });
  assert.equal(unknownSession.status, 200);
  assert.equal(unknownSession.json?.code, 'no-run');
  assert.equal(unknownSession.json?.run, null);

  // A steady state is not a failure: the observer must not log a single cockpit row.
  assert.ok(!traceRecords.some((r) => r.name === 'bizsim:cockpit'), 'an unbound read must not write cockpit rows');

  // Boundary: a bound run still answers the full projection, fields intact.
  const bound = await callRoute(routes, '/bizsim/projection', {
    query: `run=${encodeURIComponent(runDir)}`,
  });
  assert.equal(bound.status, 200);
  assert.equal(bound.json?.run?.id, 'case-alpha');
  assert.ok(bound.json?.readiness, 'a bound read still carries the full projection');

  // Boundary: a real refusal (the param names something that is not a run) stays 4xx and still logs.
  const notARun = await callRoute(routes, '/bizsim/projection', {
    query: `run=${encodeURIComponent(tempDir('bsim-not-a-run-'))}`,
  });
  assert.equal(notARun.status, 404);
  assert.equal(notARun.json?.code, 'not-a-run');
  assert.ok(traceRecords.some((r) => r.name === 'bizsim:cockpit' && r.level === 'warn' && r.args[0]?.code === 'not-a-run'));
});

test('/bizsim/session/enter enforces POST, valid JSON, sessionId, and workspace containment', async () => {
  const { project, runDir } = makeProject();
  const other = makeProject();
  const { routes } = makeRouter({
    get: (name) => {
      if (name === 'agents') {
        return {
          get: (id) => (id === 's-1' ? { session: { header: { id: 's-1', cwd: project } } } : null),
        };
      }
      if (name === 'workingDirectory') {
        return { get: () => project, set: () => {} };
      }
      return undefined;
    },
  });

  const wrongMethod = await callRoute(routes, '/bizsim/session/enter', { method: 'GET' });
  assert.equal(wrongMethod.status, 405);

  const badJson = await callRoute(routes, '/bizsim/session/enter', { method: 'POST', body: '{bad' });
  assert.equal(badJson.status, 400);

  const missingSid = await callRoute(routes, '/bizsim/session/enter', { method: 'POST', body: {} });
  assert.equal(missingSid.status, 400);
  assert.match(missingSid.json?.error ?? '', /sessionId/);

  // Cross-workspace run binding MUST be refused (containment invariant).
  const crossWorkspace = await callRoute(routes, '/bizsim/session/enter', {
    method: 'POST',
    body: { sessionId: 's-1', run: other.runDir },
  });
  assert.equal(crossWorkspace.status, 400);
  assert.match(crossWorkspace.json?.error ?? '', /outside/);

  // In-workspace run binding succeeds cleanly.
  const okBind = await callRoute(routes, '/bizsim/session/enter', {
    method: 'POST',
    body: { sessionId: 's-1', run: runDir },
  });
  assert.equal(okBind.status, 200);
});

test('an unauthenticated write route is rejected by the host seam and writes nothing', async () => {
  const { project } = makeProject();
  const bpText = fs.readFileSync(BP, 'utf8');
  // A host whose connection service refuses the caller (401). No cookie is sent.
  const { routes } = makeRouter({ connection: { requestRejection: () => 401 } });

  const created = await callRoute(routes, '/bizsim/cases/new', {
    method: 'POST',
    body: { workspace: project, question: 'Will the renewal plan hold?', slug: 'unauth-slip', bpText },
  });
  assert.equal(created.status, 401, `unauthenticated case creation returned ${created.status}`);
  assert.equal(fs.existsSync(path.join(project, 'runs/case-unauth-slip')), false, 'an unauthenticated request must not create a case');

  const settings = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    query: `workspace=${encodeURIComponent(project)}`,
    body: { settings: { locale: 'en' } },
  });
  assert.equal(settings.status, 401, `unauthenticated settings write returned ${settings.status}`);
  assert.equal(fs.existsSync(path.join(project, 'runs/_run-settings.json')), false, 'no settings file may be written');

  let boundBy = null;
  const hostCtx = {
    webServer: { register: () => () => {} },
    get: (name) => (name === 'workingDirectory'
      ? { set: async (_target, run) => { boundBy = run; return run; } }
      : undefined),
    connection: { requestRejection: () => 401 },
  };
  const hostRoutes = new Map();
  hostCtx.webServer = {
    register: (def) => { hostRoutes.set(def.path, def.handler); return () => {}; },
  };
  registerCockpitRoutes(hostCtx);
  const entered = await callRoute(hostRoutes, '/bizsim/session/enter', {
    method: 'POST',
    body: { sessionId: 'session-unauth-0001', workspace: project },
  });
  assert.equal(entered.status, 401, `unauthenticated session enter returned ${entered.status}`);
  assert.equal(boundBy, null, 'an unauthenticated request must not rebind the host session');

  const switched = await callRoute(routes, '/bizsim/workspace/default', {
    method: 'POST',
    body: { workspace: project },
  });
  assert.equal(switched.status, 401, `unauthenticated default-workspace switch returned ${switched.status}`);
});

test('a connection service that cannot answer fails closed for writes', async () => {
  const { project } = makeProject();
  const { routes } = makeRouter({ connection: {} });
  const settings = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    query: `workspace=${encodeURIComponent(project)}`,
    body: { settings: { locale: 'en' } },
  });
  assert.equal(settings.status, 401, 'a present service without requestRejection must not serve a write');
  assert.equal(fs.existsSync(path.join(project, 'runs/_run-settings.json')), false);
});

test('an authenticated write route still works through the seam', async () => {
  const { project } = makeProject();
  const { routes } = makeRouter({ connection: { requestRejection: () => undefined } });
  const settings = await callRoute(routes, '/bizsim/run-settings', {
    method: 'POST',
    query: `workspace=${encodeURIComponent(project)}`,
    body: { settings: { locale: 'en' } },
  });
  assert.equal(settings.status, 200, settings.raw);
});
