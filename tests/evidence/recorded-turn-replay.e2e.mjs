import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import {
  assertPersistedSessionVersion,
  captureWorkspaceSnapshot,
  latestPersistedSessionPaths,
} from '../../vendor/dsh/packages/test-support/session-snapshot/lib/index.js';
import { at, tempDir } from '../helpers/paths.mjs';

/**
 * Keyless runtime replay of the recorded Lead turn. This is the real-execution
 * upgrade of `recorded-turn.spec.mjs`: it boots the vendored DSH source CLI on
 * an isolated home, installs the live pack, mounts `@deepseek-ai/dsh-llm-replay`
 * over the recorded `lead-short` fixture, and drives one turn over the Web RPC.
 * The assertions read the regenerated model-visible surface from the on-disk
 * session log, so breaking the pack's preset changes them — the proof that this
 * test runs today's assembly, not a static read of the fixture.
 *
 * It never talks to a model provider: the replay adapter performs no provider
 * I/O, the home has no credential store, and no API-key env var is inherited.
 */

const ROOT = at('');
const SOURCE_CLI = at('vendor/dsh/apps/cli/src/bin.ts');
const FIXTURE = at('snapshots/session/lead-short/session.v4.jsonl');
/** Where DSH's environment-bound runtime context begins in the assembled prompt. */
const VOLATILE_PROMPT_MARKER = 'The runtime context names the DeepSeek Harness implementation checkout.';
const PACK = at('packages/bizsim-pack');

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: ROOT, encoding: 'utf8', timeout: 120000, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed (${result.status})\n${result.stdout ?? ''}\n${result.stderr ?? ''}`);
  }
  return result;
}

/** The vendored source CLI is the host that bundles `@deepseek-ai/dsh-llm-replay`. */
function dsh(args, env) {
  return run(process.execPath, ['--import', 'tsx/esm', SOURCE_CLI, ...args], { env });
}

/** A child environment that cannot reach a model provider. */
function cleanEnv(home) {
  const env = { ...process.env, DSH_HOME: home, NODE_V8_COVERAGE: '', BSIM_INHERIT_CREDENTIALS: '0' };
  delete env.DEEPSEEK_API_KEY;
  delete env.OPENROUTER_API_KEY;
  delete env.OPENAI_API_KEY;
  return env;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });
}

function waitForToken(child, output, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const attempt = () => {
      const match = output().match(/http:\/\/127\.0\.0\.1:[0-9]+\/\?token=[A-Za-z0-9_-]+/);
      if (match) return resolve(match[0]);
      if (child.exitCode !== null) return reject(new Error(`dsh exited (${child.exitCode}): ${output().slice(-800)}`));
      if (Date.now() - started > timeoutMs) return reject(new Error(`no token URL in ${timeoutMs}ms: ${output().slice(-800)}`));
      setTimeout(attempt, 150);
    };
    attempt();
  });
}

/** One turn through the live pack + lead preset. `mountReplay: false` breaks the replay mount. */
async function bootAndReplay(home, workspace, { mountReplay = true } = {}) {
  fs.mkdirSync(path.join(workspace, 'runs'), { recursive: true });
  const initialWorkspace = await captureWorkspaceSnapshot(workspace);
  const env = cleanEnv(home);
  // Bootstrap the profile from the web template before the pack layer is added;
  // the dump proves the base profile composes and gives the source CLI a warm boot.
  dsh(['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], env);
  dsh(['plugin', '--profile', 'bizsim', 'add', `link:${PACK}`], env);
  const rows = [
    '- id: llm-deepseek',
    '  disabled: true',
    // The title call is fire-and-forget and would race the loop for this
    // session's replay cursor. DSH disables it in every replay composition.
    '- id: session-title-llm',
    '  disabled: true',
  ];
  if (mountReplay) {
    rows.push(
      '- insert:',
      '    - id: llm-replay',
      "      name: '@deepseek-ai/dsh-llm-replay'",
      '      config:',
      '        providers:',
      '          - id: deepseek-official',
      `        file: ${FIXTURE}`,
    );
  }
  fs.writeFileSync(path.join(home, 'profiles/bizsim/cordis.patch.yml'), `${rows.join('\n')}\n`, 'utf8');

  const port = await freePort();
  const child = spawn(process.execPath, ['--import', 'tsx/esm', SOURCE_CLI, '--profile', 'bizsim', '--port', String(port), '--no-open'], {
    cwd: ROOT,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  const exited = new Promise((resolve) => child.once('exit', (code, signal) => resolve({ code, signal })));
  let tokenUrl;
  try {
    tokenUrl = await waitForToken(child, () => output);
  } catch (error) {
    child.kill('SIGTERM');
    await exited;
    throw error;
  }
  const base = `http://127.0.0.1:${port}`;
  const token = tokenUrl.match(/token=([A-Za-z0-9_-]+)/)[1];
  try {
    const auth = await fetch(`${base}/?token=${token}`, { redirect: 'manual' });
    const cookie = [...auth.headers.getSetCookie()].map((entry) => entry.split(';')[0]).join('; ');
    if (!cookie) throw new Error('token exchange failed');
    let rpcId = 0;
    async function rpc(method, args) {
      const response = await fetch(`${base}/api/${method}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ type: 'client-request', rpcId: `rr-${++rpcId}`, method, payload: { args } }),
      });
      const text = await response.text();
      let body;
      try { body = JSON.parse(text); } catch { throw new Error(`${method}: non-JSON ${response.status}: ${text.slice(0, 300)}`); }
      if (body?.result?.ok !== true) throw new Error(`${method}: ${JSON.stringify(body).slice(0, 800)}`);
      return body.result.value;
    }
    const workspaceResult = await rpc('workspace/create', { request: { path: workspace } });
    const workspaceId = workspaceResult?.workspace?.workspaceId ?? workspaceResult?.workspaceId;
    const created = await rpc('session/create', { request: { workspaceId, agentPreset: 'lead' } });
    const sessionId = created?.id ?? created?.sessionId;
    if (typeof sessionId !== 'string') throw new Error('no session id');
    await rpc('session/prompt', {
      request: { requestId: `rr-${Date.now()}`, sessionId, mode: 'queue', content: [{ type: 'text', text: 'Reply with exactly: BIZSIM-LEAD-RECORD-OK. Do not read files, call tools, or ask questions.' }] },
    });

    const { findSessionDir, resolveSessionLog, readEvents, readSessionText } = await import('../../packages/bizsim-pack/src/lib/session-log.mjs');
    const sessionsRoot = path.join(home, 'sessions');
    const deadline = Date.now() + 90000;
    let events = [];
    let logPath = null;
    let done = false;
    while (Date.now() < deadline && !done) {
      const dir = findSessionDir(sessionId, sessionsRoot);
      logPath = dir ? resolveSessionLog(dir) : null;
      if (logPath) {
        try {
          events = readEvents(logPath);
          done = events.some((event) => /turn\/(end|failed|aborted)/.exec(String(event.type ?? '')) !== null);
        } catch { /* log mid-write; retry */ }
      }
      if (!done) await new Promise((resolve) => setTimeout(resolve, 400));
    }
    if (!done) throw new Error('turn did not settle within 90s');

    const compression = logPath.endsWith('.zstd') ? 'zstd' : 'raw';
    const latestLogs = latestPersistedSessionPaths([logPath], compression);
    const persistedVersion = assertPersistedSessionVersion(
      path.basename(logPath).replace(/\.zstd$/, ''),
      readSessionText(logPath),
    );
    const header = events.find((event) => event.type === 'session');
    const requestHeader = events.find((event) => event.type === 'request/header');
    const system = events.find((event) => event.type === 'system/message');
    const assistant = events.find((event) => event.type === 'assistant/message' || event.type === 'assistant/attempt');
    // The skill catalog travels as a user message (`<system-reminder>` +
    // `<available_skills>`), not in the system prompt; `data.content` is the
    // user-message shape, while the system message nests under `data.message`.
    const messageText = (event) => (event?.data?.content ?? event?.data?.message?.content ?? [])
      .filter((block) => block.type === 'text').map((block) => block.text ?? '').join('\n');
    const catalog = events.find((event) => event.type === 'user/message' && messageText(event).includes('<available_skills>'));
    const catalogText = catalog ? messageText(catalog) : '';
    const toolSchemas = requestHeader?.data?.header?.tools ?? [];
    const tools = toolSchemas.map((tool) => tool.name);
    const systemText = (system?.data?.message?.content ?? []).filter((block) => block.type === 'text').map((block) => block.text ?? '').join('\n');
    const answer = (assistant?.data?.message?.content ?? []).filter((block) => block.type === 'text').map((block) => block.text ?? '').join(' ').trim();
    const logText = events.map((event) => JSON.stringify(event)).join('\n');

    return {
      catalogText,
      tools,
      toolSchemas,
      answer,
      agentPreset: header?.agentPreset,
      cwd: header?.cwd,
      version: header?.version,
      persistedVersion,
      latestLogs,
      initialWorkspace,
      systemText,
      logText,
    };
  } finally {
    child.kill('SIGTERM');
    await exited;
  }
}

/** The tool faces the Lead preset must mount into the live request. */
function assertLeadSurface(tools) {
  for (const name of ['present', 'panelist', 'validator', 'analyst', 'critic']) {
    assert.ok(tools.includes(name), `tool face ${name} is missing from the live surface`);
  }
}

test('the recorded turn replays through the real host with today lead preset and answer', async () => {
  const root = tempDir('bsim-replay-');
  const home = path.join(root, 'home');
  const workspace = path.join(root, 'workspace');
  const result = await bootAndReplay(home, workspace);
  const finalWorkspace = await captureWorkspaceSnapshot(workspace);

  assert.equal(result.answer, 'BIZSIM-LEAD-RECORD-OK', 'the replay must serve the recorded answer');
  assert.equal(result.agentPreset, 'lead');
  assert.equal(fs.realpathSync(result.cwd), fs.realpathSync(workspace));
  assert.equal(result.version, 4);
  assert.equal(result.persistedVersion, 4);
  assert.equal(result.latestLogs.length, 1);
  assert.deepEqual(finalWorkspace, result.initialWorkspace, 'replay turn must leave workspace untouched (Mb = 0)');
  assert.match(result.systemText, /推演主编/);
  assert.ok(result.systemText.includes('Lead'), 'the Lead persona must be regenerated');
  assertLeadSurface(result.tools);

  // The pinned request, not a substring. The sidecar holds the stable prompt —
  // harness preamble, persona, workspace instructions, tool-use policy. Skills
  // arrive in their own user message and are pinned separately below. The tail is DSH's
  // runtime context (checkout path, GUI URL, browser facts), which is
  // environment-bound; DSH's own normalizer tokenizes exactly that class of text,
  // so pinning it here would fail on every machine for no behavioral reason.
  // Assert the boundary before slicing: `indexOf` returning -1 would otherwise
  // compare "everything but the last character" and look like a real diff.
  assert.ok(result.systemText.includes(VOLATILE_PROMPT_MARKER), 'the runtime-context block is missing from the assembled prompt');
  const stablePrompt = result.systemText.slice(0, result.systemText.indexOf(VOLATILE_PROMPT_MARKER)).trimEnd();
  const promptSidecar = at('snapshots/session/lead-short/system-prompt.expected.md');
  const schemaSidecar = at('snapshots/session/lead-short/tool-schemas.expected.json');
  const catalogSidecar = at('snapshots/session/lead-short/skill-catalog.expected.md');
  if (process.env.BSIM_SNAPSHOT_REFRESH === '1') {
    // Explicit write mode, DSH's `refresh`: the recorded stream is still valid,
    // so the assembled prompt/schema sidecars are regenerated from today's run
    // and the resulting diff is reviewed before commit. Never set in CI.
    fs.writeFileSync(promptSidecar, `${stablePrompt}\n`, 'utf8');
    fs.writeFileSync(schemaSidecar, `${JSON.stringify({ initial: result.toolSchemas, changes: [] }, null, 2)}\n`, 'utf8');
    assert.ok(result.catalogText.length > 0, 'refresh cannot write an empty skill-catalog sidecar');
    fs.writeFileSync(catalogSidecar, `${result.catalogText.trimEnd()}\n`, 'utf8');
    process.stdout.write(`snapshot refresh: wrote ${[promptSidecar, schemaSidecar, catalogSidecar].join(', ')} — review the diff\n`);
    return;
  }
  const expectedPrompt = fs.readFileSync(promptSidecar, 'utf8');
  assert.equal(stablePrompt, expectedPrompt.trimEnd(), 'the assembled system prompt drifted from the pinned sidecar');
  // The skill catalog is a user message, so the system prompt alone would miss
  // every skill description the model was handed.
  assert.ok(result.catalogText.length > 0, 'the skill-catalog message is missing from the live request');
  assert.equal(result.catalogText.trimEnd(), fs.readFileSync(catalogSidecar, 'utf8').trimEnd(),
    'the assembled skill catalog drifted from the pinned sidecar');
  const expectedSchemas = JSON.parse(fs.readFileSync(schemaSidecar, 'utf8'));
  assert.deepEqual(result.toolSchemas, expectedSchemas.initial, 'the assembled tool schemas drifted from the pinned sidecar');
  assert.doesNotMatch(result.logText, /sk-[A-Za-z0-9]{20,}/, 'the live log must carry no credential-shaped string');
});

test('breaking the replay mount goes red (negative control)', async () => {
  const root = tempDir('bsim-replay-neg-');
  const home = path.join(root, 'home');
  const workspace = path.join(root, 'workspace');
  const result = await bootAndReplay(home, workspace, { mountReplay: false });

  // With the replay mount removed and the real provider disabled, the turn has
  // no model route: the recorded answer cannot appear, so the replay test's
  // answer assertion goes red. This proves the answer is replayed, not static.
  assert.notEqual(result.answer, 'BIZSIM-LEAD-RECORD-OK', 'the recorded answer must come from the replay mount');
});
