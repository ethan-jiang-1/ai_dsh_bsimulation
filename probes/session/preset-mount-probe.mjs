#!/usr/bin/env node
/**
 * L1 preset-session probe.
 *
 * What it proves: the running Web profile accepts a session with the requested
 * `agentPreset` and returns a session id. What it does NOT prove: persona text,
 * skill loading, or tool-face correctness inside a model turn.
 *
 * Usage:
 *   node probes/session/preset-mount-probe.mjs --port 3102 --token <token> [--preset lead] [--workspace runs/l1-workspace]
 *
 * The token is printed by `dsh --profile <p> --port <n> --no-open`. It is
 * single-use: this probe exchanges it for a cookie, then uses the cookie.
 */
import fs from 'node:fs';
import path from 'node:path';

function flag(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

const port = flag('--port', '3102');
const token = flag('--token', null);
const preset = flag('--preset', 'lead');
const workspacePath = path.resolve(flag('--workspace', 'runs/l1-workspace'));
if (!token) {
  console.error('preset-mount-probe: missing --token (the web banner prints it)');
  process.exit(2);
}
fs.mkdirSync(workspacePath, { recursive: true });

const base = `http://127.0.0.1:${port}`;
const auth = await fetch(`${base}/?token=${token}`, { redirect: 'manual' });
const cookie = [...auth.headers.getSetCookie()].map((entry) => entry.split(';')[0]).join('; ');
if (!cookie) {
  console.error(`preset-mount-probe: token exchange failed (status ${auth.status})`);
  process.exit(1);
}

let rpcId = 0;
async function rpc(method, args) {
  const response = await fetch(`${base}/api/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ type: 'client-request', rpcId: `l1-${++rpcId}`, method, payload: { args } }),
  });
  const text = await response.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error(`${method}: non-JSON ${response.status}: ${text.slice(0, 300)}`);
  }
  if (body?.result?.ok !== true) {
    throw new Error(`${method}: ${JSON.stringify(body).slice(0, 800)}`);
  }
  return body.result.value;
}

const workspace = await rpc('workspace/create', { request: { path: workspacePath } });
const workspaceId = workspace?.workspace?.workspaceId ?? workspace?.workspaceId;
if (typeof workspaceId !== 'string') {
  throw new Error(`workspace/create returned no workspaceId: ${JSON.stringify(workspace).slice(0, 300)}`);
}
const created = await rpc('session/create', { request: { workspaceId, agentPreset: preset } });
const sessionId = created?.id ?? created?.sessionId;
if (typeof sessionId !== 'string') {
  throw new Error(`session/create returned no session id: ${JSON.stringify(created).slice(0, 300)}`);
}

console.log(JSON.stringify({
  workspaceId,
  sessionId,
  agentPreset: created.agentPreset ?? preset,
  evidence: 'session/create accepted the preset',
}, null, 2));
