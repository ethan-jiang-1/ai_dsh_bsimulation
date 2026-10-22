import fs from 'node:fs';
import path from 'node:path';
import { buildProjection, isRunDir } from './projection.mjs';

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
  const run = runFrom(req);
  if (!run || !isRunDir(run)) {
    send(res, 404, { error: 'run bundle not found' });
    return;
  }
  try {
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

/** Register the pack's two read-only cockpit routes on the host webserver. */
export function registerCockpitRoutes(ctx) {
  const disposers = [
    ctx.webServer.register({ kind: 'exact', path: '/bizsim/projection', handler: projectionRoute }),
    ctx.webServer.register({ kind: 'exact', path: '/bizsim/final', handler: finalRoute }),
  ];
  return () => {
    for (const dispose of disposers) dispose();
  };
}
