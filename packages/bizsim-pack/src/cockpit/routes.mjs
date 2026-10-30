import fs from 'node:fs';
import path from 'node:path';
import { buildProjection, isRunDir } from './projection.mjs';
import { buildProcessDetail } from './process.mjs';
import { MAX_BP_BYTES, createCase } from './new-case.mjs';
import { readState } from '../lib/state.mjs';
import { MAX_CASE_PATHS, readCases } from './cases.mjs';

/** Raw-body ceiling for the bounded cases request. */
const MAX_CASE_BODY_BYTES = 256 * 1024;
/** Create request carries the BP text; leave JSON overhead headroom. */
const MAX_CREATE_BODY_BYTES = MAX_BP_BYTES + 64 * 1024;

function send(res, status, body, type = 'application/json') {
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(payload);
}

function runFrom(req) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  return url.searchParams.get('run');
}

function projectionRoute(req, res) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const run = url.searchParams.get('run');
  const detail = url.searchParams.get('detail');
  if (!run || !isRunDir(run)) {
    send(res, 404, { error: 'run bundle not found' });
    return;
  }
  try {
    if (detail === 'process') {
      send(res, 200, buildProcessDetail(run, readState(run)));
      return;
    }
    send(res, 200, buildProjection(run));
  } catch (error) {
    send(res, 400, { error: error.message });
  }
}

function finalRoute(req, res) {
  const run = runFrom(req);
  if (!run || !isRunDir(run)) {
    send(res, 404, { error: 'run bundle not found' });
    return;
  }
  const file = path.join(run, 'deliverables/FINAL.md');
  if (!fs.existsSync(file)) {
    send(res, 404, { error: 'FINAL.md not found' });
    return;
  }
  send(res, 200, fs.readFileSync(file, 'utf8'), 'text/markdown; charset=utf-8');
}

/** Read the JSON body of one request under a fixed ceiling. */
async function readJsonBody(req, limit = MAX_CASE_BODY_BYTES) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > limit) throw new Error('request body too large');
    chunks.push(buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

/**
 * Read-only cases projection: the client posts the workspace paths it already
 * has, and the host validates and reads only those run bundles. A path that is
 * not a run becomes an `isRun: false` row; a malformed request is a 400, never
 * a 500. Nothing is written and no runs root is scanned.
 */
async function casesRoute(req, res) {
  if (req.method !== undefined && req.method !== 'POST') {
    send(res, 405, { error: 'POST required' });
    return;
  }
  let payload;
  try {
    payload = await readJsonBody(req);
  } catch (error) {
    send(res, 400, { error: error.message });
    return;
  }
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.paths)) {
    send(res, 400, { error: 'paths must be an array' });
    return;
  }
  if (payload.paths.length > MAX_CASE_PATHS) {
    send(res, 400, { error: `at most ${MAX_CASE_PATHS} paths` });
    return;
  }
  send(res, 200, { cases: readCases(payload.paths) });
}

/**
 * Host write path for one new simulation. The case root, slug, BP size, and
 * init are validated in `createCase`; the client never writes the case.
 */
async function newCaseRoute(req, res) {
  if (req.method !== undefined && req.method !== 'POST') {
    send(res, 405, { error: 'POST required' });
    return;
  }
  let payload;
  try {
    payload = await readJsonBody(req, MAX_CREATE_BODY_BYTES);
  } catch (error) {
    send(res, 400, { error: error.message });
    return;
  }
  if (!payload || typeof payload !== 'object') {
    send(res, 400, { error: 'expected a JSON object' });
    return;
  }
  try {
    const created = createCase({
      question: payload.question,
      slug: payload.slug,
      bpText: payload.bpText,
      runType: payload.runType,
    });
    // The case exists; session linking happens asynchronously through the
    // public session/created event, so the client must not claim a live link.
    send(res, 201, { ...created, session: 'pending' });
  } catch (error) {
    send(res, 400, { error: error.message });
  }
}

/** Register the pack's three read-only routes on the host webserver. */
export function registerCockpitRoutes(ctx) {
  const disposers = [
    ctx.webServer.register({ kind: 'exact', path: '/bizsim/projection', handler: projectionRoute }),
    ctx.webServer.register({ kind: 'exact', path: '/bizsim/final', handler: finalRoute }),
    ctx.webServer.register({ kind: 'exact', path: '/bizsim/cases', handler: casesRoute }),
    ctx.webServer.register({ kind: 'exact', path: '/bizsim/cases/new', handler: newCaseRoute }),
  ];
  return () => {
    for (const dispose of disposers) dispose();
  };
}
