import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { registerCockpitRoutes } from '../../../packages/bizsim-pack/src/cockpit/routes.mjs';

function tempDir(prefix = 'bsim-intake-route-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeCtx({ rejection = undefined, withConnection = true } = {}) {
  const routes = new Map();
  const services = new Map();
  if (withConnection) {
    services.set('connection', { requestRejection: () => rejection });
  }
  const ctx = {
    webServer: {
      register({ path: routePath, handler }) {
        routes.set(routePath, handler);
        return () => routes.delete(routePath);
      },
    },
    get(name) {
      return services.get(name);
    },
  };
  return { ctx, routes };
}

async function callRoute(routes, routePath, { method = 'POST', body = undefined, query = '' } = {}) {
  const handler = routes.get(routePath);
  assert.ok(handler, `route ${routePath} not registered`);
  const payload = body === undefined ? '' : (typeof body === 'string' ? body : JSON.stringify(body));
  const req = Readable.from(payload ? [Buffer.from(payload, 'utf8')] : []);
  req.method = method;
  req.url = query ? `${routePath}?${query}` : routePath;
  let status = 200;
  let headers = {};
  let raw = '';
  const res = {
    writeHead(code, hdrs = {}) {
      status = code;
      headers = hdrs;
    },
    end(chunk = '') {
      raw += String(chunk);
    },
  };
  await handler(req, res);
  let json = null;
  try {
    json = JSON.parse(raw);
  } catch {
    json = null;
  }
  return { status, headers, raw, json };
}

test('POST /bizsim/intake/import enforces host caller auth before reading body or writing disk', async () => {
  const root = tempDir();
  const ws = path.join(root, 'workspace');
  const ext = path.join(root, 'materials');
  fs.mkdirSync(ws, { recursive: true });
  fs.mkdirSync(ext, { recursive: true });
  fs.writeFileSync(path.join(ext, 'bp.md'), '# Plan\nDetails.');

  const { ctx: unauthCtx, routes: unauthRoutes } = makeCtx({ rejection: 401 });
  registerCockpitRoutes(unauthCtx);
  const res401 = await callRoute(unauthRoutes, '/bizsim/intake/import', {
    body: { workspace: ws, sourcePath: ext },
  });
  assert.equal(res401.status, 401);
  assert.equal(fs.existsSync(path.join(ws, 'runs')), false, 'unauthenticated request must not touch disk');

  const { ctx: noConnCtx, routes: noConnRoutes } = makeCtx({ withConnection: false });
  registerCockpitRoutes(noConnCtx);
  const resNoConn = await callRoute(noConnRoutes, '/bizsim/intake/import', {
    body: { workspace: ws, sourcePath: ext },
  });
  assert.equal(resNoConn.status, 401);

  const { ctx: ctx403, routes: routes403 } = makeCtx({ rejection: 403 });
  registerCockpitRoutes(ctx403);
  const res403 = await callRoute(routes403, '/bizsim/intake/import', {
    body: { workspace: ws, sourcePath: ext },
  });
  assert.equal(res403.status, 403);
});

test('POST /bizsim/intake/import stages an external directory and refuses invalid methods, payloads, DSH default workspace, and Excel standalone', async () => {
  const root = tempDir();
  const home = path.join(root, 'dsh-home');
  const ws = path.join(root, 'bizsim-ws');
  const ext = path.join(root, 'external-docs');
  const dshDefaultWs = path.join(root, 'deepseek-harness', 'default-workspace');
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(ws, { recursive: true });
  fs.mkdirSync(ext, { recursive: true });
  fs.mkdirSync(dshDefaultWs, { recursive: true });
  fs.writeFileSync(path.join(ext, 'plan.md'), '# Coffee Chain\n10 stores in Shanghai.');
  fs.writeFileSync(path.join(ext, 'sheet.xlsx'), 'excel');

  const { ctx, routes } = makeCtx({ rejection: undefined });
  registerCockpitRoutes(ctx, { defaultWorkspace: { home } });

  const getRes = await callRoute(routes, '/bizsim/intake/import', { method: 'GET' });
  assert.equal(getRes.status, 405);

  const badJson = await callRoute(routes, '/bizsim/intake/import', { body: '{broken' });
  assert.equal(badJson.status, 400);

  const defaultWsRes = await callRoute(routes, '/bizsim/intake/import', {
    body: { workspace: dshDefaultWs, sourcePath: ext },
  });
  assert.equal(defaultWsRes.status, 400);
  assert.equal(defaultWsRes.json?.code, 'dsh-default-workspace');

  // Query-string ?workspace=dsh-default-workspace must also be refused
  const queryDefaultWsRes = await callRoute(routes, '/bizsim/intake/import', {
    query: `workspace=${encodeURIComponent(dshDefaultWs)}`,
    body: { sourcePath: ext },
  });
  assert.equal(queryDefaultWsRes.status, 400);
  assert.equal(queryDefaultWsRes.json?.code, 'dsh-default-workspace');

  // Relative sourcePath must be refused without leaking host server CWD
  const relSourceRes = await callRoute(routes, '/bizsim/intake/import', {
    body: { workspace: ws, sourcePath: 'relative/file.md' },
  });
  assert.equal(relSourceRes.status, 400);
  assert.equal(relSourceRes.json?.code, 'invalid_source_path');
  assert.ok(!relSourceRes.raw.includes(process.cwd()), '400 response must never leak host CWD');

  // Non-object JSON array payload must be refused
  const arrPayloadRes = await callRoute(routes, '/bizsim/intake/import', { body: '[]' });
  assert.equal(arrPayloadRes.status, 400);
  assert.equal(arrPayloadRes.json?.code, 'invalid-payload');

  const excelRes = await callRoute(routes, '/bizsim/intake/import', {
    body: { workspace: ws, sourcePath: path.join(ext, 'sheet.xlsx') },
  });
  assert.equal(excelRes.status, 400);
  assert.equal(excelRes.json?.code, 'unsupported_standalone_excel');

  const okRes = await callRoute(routes, '/bizsim/intake/import', {
    body: { workspace: ws, sourcePath: ext },
  });
  assert.equal(okRes.status, 201, `expected 201, got ${okRes.status}: ${okRes.raw}`);
  assert.match(okRes.json.inboxRel, /^runs\/_inbox-/);
  assert.match(okRes.json.manifestRel, /^runs\/_inbox-.*\/manifest\.json$/);
  assert.equal(okRes.json.summary.converted, 1);
  assert.equal(okRes.json.summary.skipped, 1);
  assert.ok(!okRes.raw.includes(ext), 'response must not leak external absolute sourcePath');
  assert.ok(fs.existsSync(path.join(ws, okRes.json.bpRel)));
});
