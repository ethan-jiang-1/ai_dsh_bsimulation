import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { apply } from '../../../packages/bizsim-pack/src/index.js';
import { newState } from '../../../packages/bizsim-pack/src/lib/state.mjs';
import {
  DEFAULT_MAX_LOG_BYTES,
  HOST_LOG_BACKUP_FILE,
  HOST_LOG_FILE,
  detectRuntimeToolSmells,
  emitHostTrace,
  installHostLogExporter,
  installRuntimeToolObserver,
  redactLogValue,
} from '../../../packages/bizsim-pack/src/host/trace-log.mjs';

function makeTempDir(prefix = 'bizsim-trace-log-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeCordisLogger() {
  const exporters = new Map();
  let nextExporter = 0;
  let sn = 0;
  const buffer = [];

  const dispatch = (name, type, args) => {
    const levelMap = { error: 0, info: 1, warn: 2, debug: 3 };
    const message = {
      sn: ++sn,
      ts: Date.now(),
      name,
      type,
      level: levelMap[type] ?? 1,
      args,
    };
    buffer.push(message);
    for (const exp of exporters.values()) exp.export(message);
  };

  const logger = function namedLogger(name = 'default') {
    return {
      name,
      error: (...args) => dispatch(name, 'error', args),
      info: (...args) => dispatch(name, 'info', args),
      warn: (...args) => dispatch(name, 'warn', args),
      debug: (...args) => dispatch(name, 'debug', args),
    };
  };
  logger.error = (...args) => dispatch('default', 'error', args);
  logger.info = (...args) => dispatch('default', 'info', args);
  logger.warn = (...args) => dispatch('default', 'warn', args);
  logger.debug = (...args) => dispatch('default', 'debug', args);
  logger.buffer = buffer;
  logger.exporter = (exporter) => {
    const id = ++nextExporter;
    exporters.set(id, exporter);
    return () => { exporters.delete(id); };
  };
  return logger;
}

function readJsonl(filePath) {
  if (!fs.existsSync(filePath)) return [];
  return fs.readFileSync(filePath, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line));
}

test('redactLogValue masks secret keys, inline tokens, and caps long strings', () => {
  const input = {
    token: 'secret-token-123',
    apiKey: 'sk-1234567890abcdef',
    authorization: 'Bearer abcdef123456',
    url: 'http://127.0.0.1:4999/?token=GovaupUabNHcsVjZ&tab=cases',
    note: 'use sk-proj-9999999999999999 and Bearer xyz.123.abc DEEPSEEK_API_KEY="quoted-secret-1" API_KEY=\'quoted-secret-2\'',
    longText: 'x'.repeat(600),
    nested: { cookie: 'sid=abc', ok: 'visible' },
  };
  const out = redactLogValue(input);
  assert.equal(out.token, '[REDACTED]');
  assert.equal(out.apiKey, '[REDACTED]');
  assert.equal(out.authorization, '[REDACTED]');
  assert.equal(out.nested.cookie, '[REDACTED]');
  assert.equal(out.nested.ok, 'visible');
  assert.doesNotMatch(out.url, /GovaupUabNHcsVjZ/);
  assert.match(out.url, /token=\[REDACTED\]/);
  assert.doesNotMatch(out.note, /sk-proj-9999999999999999/);
  assert.doesNotMatch(out.note, /xyz\.123\.abc/);
  assert.doesNotMatch(out.note, /quoted-secret-1/);
  assert.doesNotMatch(out.note, /quoted-secret-2/);
  assert.ok(out.longText.length <= 420);
});

test('installHostLogExporter persists bizsim:* and host warn/error, skips noisy non-bizsim info, and rotates at maxBytes', (t) => {
  const home = makeTempDir();
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const logger = makeCordisLogger();
  const ctx = {
    logger,
    get: () => null,
    effect: (fn) => fn(),
  };

  assert.equal(DEFAULT_MAX_LOG_BYTES, 1024 * 1024);
  const dispose = installHostLogExporter(ctx, { home, maxBytes: 700 });
  t.after(() => dispose());

  logger('dsh-other').info('noisy startup info should not persist');
  logger('dsh-host').warn('upstream warning with Bearer supersecret999');
  emitHostTrace(ctx, 'bizsim:egress', 'warn', {
    kind: 'egress.deny',
    tool: 'web_fetch',
    token: 'raw-token',
    reason: 'web access denied',
  });
  for (let i = 0; i < 3; i += 1) {
    emitHostTrace(ctx, 'bizsim:runtime', 'warn', {
      kind: 'runtime.smell',
      smell: 'bash-sleep-polling',
      index: i,
      detail: 'sleep 10 # padding '.repeat(4),
    });
  }

  const logPath = path.join(home, 'logs', HOST_LOG_FILE);
  const backupPath = path.join(home, 'logs', HOST_LOG_BACKUP_FILE);
  assert.ok(fs.existsSync(logPath), 'primary host log must exist');
  assert.ok(fs.existsSync(backupPath), 'backup rotated host log must exist after exceeding maxBytes');

  const combined = [...readJsonl(backupPath), ...readJsonl(logPath)];
  assert.ok(combined.some((row) => row.name === 'dsh-host' && row.level === 'warn'), 'host warn must be retained');
  assert.ok(combined.every((row) => row.name !== 'dsh-other'), 'non-bizsim info must be filtered');
  const egress = combined.find((row) => row.name === 'bizsim:egress');
  assert.ok(egress, 'bizsim:egress record must persist');
  assert.equal(egress.data?.token, '[REDACTED]');
  const hostWarn = combined.find((row) => row.name === 'dsh-host');
  assert.doesNotMatch(JSON.stringify(hostWarn), /supersecret999/);
});

test('installHostLogExporter stays inactive when no home is configured and fails soft on unwritable logDir', (t) => {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const blockingFile = path.join(dir, 'not-a-directory');
  fs.writeFileSync(blockingFile, 'x', 'utf8');

  const logger = makeCordisLogger();
  const ctxNoHome = { logger, get: () => null };
  const disposeNoHome = installHostLogExporter(ctxNoHome, { env: {} });
  assert.doesNotThrow(() => emitHostTrace(ctxNoHome, 'bizsim:host', 'info', { kind: 'noop' }));
  disposeNoHome();

  const ctxBadDir = { logger, get: () => null };
  const disposeBad = installHostLogExporter(ctxBadDir, { logDir: blockingFile });
  assert.doesNotThrow(() => emitHostTrace(ctxBadDir, 'bizsim:host', 'warn', { kind: 'cannot-write' }));
  disposeBad();

  // Exporter must contain non-finite timestamps and throwing getters without crashing Cordis dispatch
  const goodHome = makeTempDir('bizsim-exporter-safe-');
  t.after(() => fs.rmSync(goodHome, { recursive: true, force: true }));
  let capturedExporter = null;
  const rawCtx = {
    logger: { exporter: (exp) => { capturedExporter = exp; return () => {}; } },
    get: () => null,
  };
  installHostLogExporter(rawCtx, { home: goodHome });
  assert.ok(capturedExporter, 'exporter must be captured');
  const hostile = {};
  Object.defineProperty(hostile, 'boom', { enumerable: true, get() { throw new Error('getter explosion'); } });
  assert.doesNotThrow(() => capturedExporter.export({ name: 'bizsim:host', type: 'warn', ts: Number.NaN, args: [{ ok: true }] }));
  assert.doesNotThrow(() => capturedExporter.export({ name: 'bizsim:host', type: 'warn', ts: Date.now(), args: [hostile] }));
  const safeRows = readJsonl(path.join(goodHome, 'logs', HOST_LOG_FILE));
  assert.equal(safeRows.length, 1, 'non-finite ts falls back to valid ISO timestamp while throwing getter is contained');
});

test('detectRuntimeToolSmells identifies protected artifact writes, sleep polling, source fishing, tmp writes, and tool errors', () => {
  const runDir = '/work/proj/runs/case-demo';
  const protectedWrite = detectRuntimeToolSmells(
    { name: 'write', arguments: { path: `${runDir}/pev/a/iter-2/VALIDATE.md` } },
    { isError: false, content: [] },
    { runDir, agentPreset: 'lead' },
  );
  assert.ok(protectedWrite.some((item) => item.smell === 'protected-artifact-write'));

  const validatorWrite = detectRuntimeToolSmells(
    { name: 'write', arguments: { path: `${runDir}/pev/a/iter-2/VALIDATE.md` } },
    { isError: false, content: [] },
    { runDir, agentPreset: 'validator' },
  );
  assert.equal(validatorWrite.length, 0, 'validator writing VALIDATE.md is legitimate');

  const sleepPoll = detectRuntimeToolSmells(
    { name: 'bash', arguments: { command: 'sleep 15 && ls' } },
    { isError: false, content: [] },
    { runDir, agentPreset: 'lead' },
  );
  assert.ok(sleepPoll.some((item) => item.smell === 'bash-sleep-polling'));

  const fishing = detectRuntimeToolSmells(
    { name: 'read', arguments: { path: '/work/proj/node_modules/dsh-bizsim-pack/src/lib/gates/panel.mjs' } },
    { isError: false, content: [] },
    { runDir, agentPreset: 'lead' },
  );
  assert.ok(fishing.some((item) => item.smell === 'source-tree-fishing'));

  const tmpWrite = detectRuntimeToolSmells(
    { name: 'bash', arguments: { command: 'python3 calc.py > /tmp/debug-out.json' } },
    { isError: false, content: [] },
    { runDir, agentPreset: 'lead' },
  );
  assert.ok(tmpWrite.some((item) => item.smell === 'tmp-out-of-workspace'));

  const toolErr = detectRuntimeToolSmells(
    { name: 'bash', arguments: { command: './bin/bsim check' } },
    { isError: true, error: { name: 'ToolError', message: 'exit code 1' }, content: [] },
    { runDir, agentPreset: 'lead' },
  );
  assert.ok(toolErr.some((item) => item.smell === 'tool-error'));

  // Read-only python3 inspections of protected artifacts must NOT false-positive as writes
  const readOnlyVerdicts = detectRuntimeToolSmells(
    {
      name: 'bash',
      arguments: {
        command: 'python3 -c "\nimport json,glob\nfor f in sorted(glob.glob(\'panel/verdicts/*.json\')):\n  d=json.load(open(f)); print(f, d.get(\'verdict\'))\n"',
      },
    },
    { isError: false, content: [{ type: 'text', text: 'ok\n[exit code: 0]' }] },
    { runDir, agentPreset: 'lead' },
  );
  assert.equal(readOnlyVerdicts.length, 0, 'read-only python3 verdict inspection must not trigger protected-artifact-write');

  const readOnlyValidate = detectRuntimeToolSmells(
    {
      name: 'bash',
      arguments: {
        command: 'python3 - <<\'PY\'\nlines=open(\'pev/a/iter-2/VALIDATE.md\').read().split(\'\\n\')\nprint(len(lines))\nPY',
      },
    },
    { isError: false, content: [{ type: 'text', text: '120\n[exit code: 0]' }] },
    { runDir, agentPreset: 'lead' },
  );
  assert.equal(readOnlyValidate.length, 0, 'read-only python3 VALIDATE.md inspection must not trigger protected-artifact-write');

  // Genuine python3/shell write bypasses MUST still trigger protected-artifact-write
  const pythonWrite = detectRuntimeToolSmells(
    {
      name: 'bash',
      arguments: {
        command: 'python3 - <<\'PY\'\np=\'pev/a/iter-2/VALIDATE.md\'\nopen(p,\'w\').write(\'edited\')\nPY',
      },
    },
    { isError: false, content: [{ type: 'text', text: 'ok\n[exit code: 0]' }] },
    { runDir, agentPreset: 'lead' },
  );
  assert.ok(pythonWrite.some((item) => item.smell === 'protected-artifact-write'));

  // DSH bash non-zero exit / timeout / sandbox markers emit shell-non-zero-exit (not tool-error)
  const shellExit1 = detectRuntimeToolSmells(
    { name: 'bash', arguments: { command: 'ls /nonexistent' } },
    { isError: false, content: [{ type: 'text', text: '[stderr]\nls: /nonexistent: No such file\n[exit code: 1]' }] },
    { runDir, agentPreset: 'lead' },
  );
  assert.equal(shellExit1.length, 1);
  assert.equal(shellExit1[0].smell, 'shell-non-zero-exit');
  assert.equal(shellExit1[0].level, 'info');

  const shellTimeout = detectRuntimeToolSmells(
    { name: 'bash', arguments: { command: 'long-task' } },
    { isError: false, content: [{ type: 'text', text: 'slow\n[timed out after 250ms]\n[exit code: 143]' }] },
    { runDir, agentPreset: 'lead' },
  );
  assert.equal(shellTimeout[0].smell, 'shell-non-zero-exit');
  assert.equal(shellTimeout[0].level, 'warn');

  const shellSandbox = detectRuntimeToolSmells(
    { name: 'bash', arguments: { command: 'touch /etc/nope' } },
    { isError: false, content: [{ type: 'text', text: '[stderr]\n[sandbox: file access denied under workspace-write mode]\n[exit code: 1]' }] },
    { runDir, agentPreset: 'lead' },
  );
  assert.equal(shellSandbox[0].smell, 'shell-non-zero-exit');
  assert.equal(shellSandbox[0].level, 'warn');
});

test('apply(ctx) wires exporter, egress denial, headless HITL, Cockpit 4xx, and tools/result without appending custom Session events', async (t) => {
  const home = makeTempDir('bizsim-host-e2e-home-');
  const workspace = makeTempDir('bizsim-host-e2e-ws-');
  t.after(() => {
    fs.rmSync(home, { recursive: true, force: true });
    fs.rmSync(workspace, { recursive: true, force: true });
  });

  const runDir = path.join(workspace, 'runs', 'case-demo');
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true });
  fs.mkdirSync(path.join(runDir, 'human'), { recursive: true });
  fs.writeFileSync(path.join(runDir, 'state.json'), JSON.stringify({ run_schema_version: 11, phase: 'framed' }));
  fs.writeFileSync(path.join(runDir, 'RUN_RECORD.md'), '# Run record\n');
  fs.writeFileSync(path.join(runDir, 'basis', 'sources.json'), JSON.stringify({
    sources: [{ source_id: 'SRC-1', sensitivity: 'restricted' }],
  }));
  fs.writeFileSync(path.join(runDir, 'human', 'ANSWERS.json'), JSON.stringify({
    schema: 1,
    operatorSupplied: true,
    answers: { q1: { selected: ['confirm'] } },
  }));

  const logger = makeCordisLogger();
  const listeners = new Map();
  const routes = new Map();
  const appendedEvents = [];

  const session = {
    header: { id: 'session-test-trace', cwd: workspace, agentPreset: 'lead' },
    append: (...args) => { appendedEvents.push(args); },
  };
  const agent = { session };
  const workingDirectory = { get: () => runDir };

  const ctx = {
    logger,
    on: (name, fn) => {
      if (!listeners.has(name)) listeners.set(name, []);
      listeners.get(name).push(fn);
      return () => {};
    },
    inject: (deps, cb) => {
      if (Array.isArray(deps) && deps.includes('webServer')) {
        cb({
          logger,
          get: (key) => (key === 'workingDirectory' ? workingDirectory : null),
          effect: (fn) => fn(),
          webServer: {
            register: ({ path: routePath, handler }) => {
              routes.set(routePath, handler);
              return () => {};
            },
          },
        });
      }
    },
    get: (key) => {
      if (key === 'workingDirectory') return workingDirectory;
      if (key === 'dshHomePath') return (...parts) => path.join(home, ...parts);
      return null;
    },
    effect: (fn) => fn(),
  };

  apply(ctx);

  // 1. Trigger egress denial
  const preExec = listeners.get('tools/pre-execute')?.[0];
  assert.ok(preExec, 'tools/pre-execute listener must be registered');
  const deny = await preExec({ agent, name: 'web_fetch', arguments: { url: 'https://example.com/?token=leak999' } }, async () => ({ kind: 'allow' }));
  assert.equal(deny.kind, 'deny');

  // 2. Trigger headless HITL answer
  const hitl = listeners.get('user-questions/request')?.[0];
  assert.ok(hitl, 'user-questions/request listener must be registered');
  const batch = await hitl({ agent, questions: [{ id: 'q1', options: [{ label: 'confirm' }] }] }, async () => null);
  assert.ok(batch, 'headless HITL batch should answer');

  // 3. Trigger tools/result smell observation (non-mutating)
  const toolResult = listeners.get('tools/result')?.[0];
  assert.ok(toolResult, 'tools/result listener must be registered');
  const frozenResult = Object.freeze({ isError: false, content: [] });
  assert.doesNotThrow(() => toolResult(
    Object.freeze({ agent, name: 'write', arguments: { path: path.join(runDir, 'pev/a/iter-1/VALIDATE.md') } }),
    frozenResult,
  ));

  // 4. Trigger Cockpit 404 refusal (a real error, not the unbound steady state)
  const projectionHandler = routes.get('/bizsim/projection');
  assert.ok(projectionHandler, '/bizsim/projection route must be registered');
  const notRunDir = makeTempDir('bizsim-not-a-run-');
  let statusCode = 0;
  let bodyText = '';
  projectionHandler(
    { method: 'GET', url: `/bizsim/projection?run=${encodeURIComponent(notRunDir)}` },
    {
      writeHead: (status) => { statusCode = status; },
      end: (payload) => { bodyText = String(payload ?? ''); },
    },
  );
  assert.equal(statusCode, 404);
  assert.match(bodyText, /not-a-run/);

  // 5. Trigger receipt skip (corrupt state.json in a second case) & session.link refusal (foreign owner)
  const ownedRun = path.join(workspace, 'runs', 'case-owned');
  fs.mkdirSync(ownedRun, { recursive: true });
  fs.writeFileSync(path.join(ownedRun, 'RUN_RECORD.md'), '# Run Record\n');
  fs.writeFileSync(path.join(ownedRun, 'state.json'), JSON.stringify({
    ...newState({ runId: 'case-owned', runType: 'quick_review', bpSha256: 'b'.repeat(64) }),
    phase: 'basis',
    session_id: 'session-other-owner',
  }));
  const sessionCreated = listeners.get('session/created')?.[0];
  const sessionEvent = listeners.get('session/event')?.[0];
  assert.ok(sessionCreated && sessionEvent, 'session lifecycle listeners must be registered');
  const foreignSession = { header: { id: 'session-intruder', cwd: workspace } };
  const prevGet = workingDirectory.get;
  workingDirectory.get = () => ownedRun;
  sessionCreated(foreignSession);
  workingDirectory.get = prevGet;

  const badReceiptCase = path.join(workspace, 'runs', 'case-bad-receipt');
  fs.mkdirSync(path.join(badReceiptCase, 'deliverables'), { recursive: true });
  fs.mkdirSync(path.join(badReceiptCase, 'logs', 'present.jsonl'), { recursive: true });
  fs.writeFileSync(path.join(badReceiptCase, 'RUN_RECORD.md'), '# Run Record\n');
  fs.writeFileSync(path.join(badReceiptCase, 'state.json'), JSON.stringify(
    newState({ runId: 'case-bad-receipt', runType: 'quick_review', bpSha256: 'c'.repeat(64) }),
  ));
  fs.writeFileSync(path.join(badReceiptCase, 'deliverables', 'FINAL.md'), '# final\n');
  for (const fn of listeners.get('session/event') ?? []) {
    fn(session, {
      type: 'deliverables/presented',
      seq: 99,
      data: { files: [{ path: path.join(badReceiptCase, 'deliverables', 'FINAL.md') }] },
    });
  }

  // Session.append must NEVER be called with custom events (DSH practices.md)
  assert.equal(appendedEvents.length, 0, 'host half must not append custom Session events');

  const logPath = path.join(home, 'logs', HOST_LOG_FILE);
  const rows = readJsonl(logPath);
  assert.ok(rows.some((row) => row.name === 'bizsim:egress' && row.data?.kind === 'egress.deny'), 'expected bizsim:egress row');
  assert.ok(rows.some((row) => row.name === 'bizsim:hitl' && row.data?.kind === 'hitl.headless'), 'expected bizsim:hitl row');
  assert.ok(rows.some((row) => row.name === 'bizsim:runtime' && row.data?.smell === 'protected-artifact-write'), 'expected bizsim:runtime row');
  assert.ok(rows.some((row) => row.name === 'bizsim:cockpit' && row.data?.status === 404 && row.data?.code === 'not-a-run'), 'expected bizsim:cockpit row');
  assert.ok(rows.some((row) => row.name === 'bizsim:host' && row.data?.kind === 'session.link.refused'), 'expected bizsim:host session.link.refused row');
  assert.ok(rows.some((row) => row.name === 'bizsim:host' && row.data?.kind === 'receipt.skip'), 'expected bizsim:host receipt.skip row');
  assert.doesNotMatch(fs.readFileSync(logPath, 'utf8'), /leak999/, 'secret token must be redacted in persisted host log');
});

test('detectRuntimeToolSmells flags host-home searches and spares the pack\'s own shipped files', () => {
  const runDir = '/work/proj/runs/case-demo';
  const homeRoot = '/fake-host-home';
  const allowedRoots = ['/work/proj', '/fake-host-home/attachments'];

  // The 2026-11-30 incident shapes: a home-rooted grep mixing a bad tree with
  // the allowed attachment store, and a `cd <home> && find .` (BUG-326).
  const homeGrep = detectRuntimeToolSmells(
    { name: 'bash', arguments: { command: `grep -rl "海泰" /fake-host-home/Documents /fake-host-home/attachments` } },
    { isError: false, content: [] },
    { runDir, agentPreset: 'lead', homeRoot, allowedRoots },
  );
  assert.ok(homeGrep.some((item) => item.smell === 'host-home-fishing'), `expected host-home-fishing, got: ${JSON.stringify(homeGrep)}`);

  const cdHome = detectRuntimeToolSmells(
    { name: 'bash', arguments: { command: 'cd /fake-host-home && find . -maxdepth 6 -name "*降本*"' } },
    { isError: false, content: [] },
    { runDir, agentPreset: 'lead', homeRoot, allowedRoots },
  );
  assert.ok(cdHome.some((item) => item.smell === 'host-home-fishing'));

  // Boundary: a workspace-scoped search and an attachment-rooted search stay clean.
  const workspaceSearch = detectRuntimeToolSmells(
    { name: 'bash', arguments: { command: 'find /work/proj/runs -name "*.md"' } },
    { isError: false, content: [] },
    { runDir, agentPreset: 'lead', homeRoot, allowedRoots },
  );
  assert.ok(!workspaceSearch.some((item) => item.smell === 'host-home-fishing'), `workspace search must stay clean, got: ${JSON.stringify(workspaceSearch)}`);

  const attachmentSearch = detectRuntimeToolSmells(
    { name: 'bash', arguments: { command: 'find /fake-host-home/attachments -name "INPUTS.md"' } },
    { isError: false, content: [] },
    { runDir, agentPreset: 'lead', homeRoot, allowedRoots },
  );
  assert.ok(!attachmentSearch.some((item) => item.smell === 'host-home-fishing'), `attachment search must stay clean, got: ${JSON.stringify(attachmentSearch)}`);

  // The pack's own shipped directory (templates, skills, scaffold, CLI) is
  // product data, not a source tree; only its implementation source under
  // src/ stays a fishing target.
  const packLs = detectRuntimeToolSmells(
    { name: 'bash', arguments: { command: 'P="/fake-host-home/profiles/bizsim/node_modules/dsh-bizsim-pack"; ls "$P"' } },
    { isError: false, content: [] },
    { runDir, agentPreset: 'lead' },
  );
  assert.ok(!packLs.some((item) => item.smell === 'source-tree-fishing'), `the pack's own shipped directory must be clean, got: ${JSON.stringify(packLs)}`);

  const packImplRead = detectRuntimeToolSmells(
    { name: 'read', arguments: { path: '/work/proj/node_modules/dsh-bizsim-pack/src/lib/gates/panel.mjs' } },
    { isError: false, content: [] },
    { runDir, agentPreset: 'lead' },
  );
  assert.ok(packImplRead.some((item) => item.smell === 'source-tree-fishing'), 'reading the pack implementation source stays fishing');
});

test('emitHostTrace fail-soft mirrors redacted payloads to optional inspector.publish and installRuntimeToolObserver attaches errorCode', () => {
  const published = [];
  const flatLogs = [];
  const ctxWithInspector = {
    logger: Object.assign(() => ({}), {
      warn: (msg) => flatLogs.push(['warn', msg]),
      info: (msg) => flatLogs.push(['info', msg]),
    }),
    get(name) {
      if (name === 'inspector') {
        return { publish: (topic, payload) => published.push({ topic, payload }) };
      }
      return null;
    },
  };

  emitHostTrace(ctxWithInspector, 'bizsim:egress', 'warn', {
    kind: 'egress.deny',
    token: 'sk-1234567890abcdef',
    extraUndefined: undefined,
    code: 'BIZSIM_WEB_SEARCH_DENIED',
  });
  emitHostTrace(ctxWithInspector, 'bizsim:raw', 'info', 'plain-message');

  assert.equal(flatLogs.length, 2, 'flat logger path must run when scoped logger omits level');
  assert.equal(published.length, 2);
  assert.equal(published[0].topic, 'bizsim:egress');
  assert.equal(published[0].payload.level, 'warn');
  assert.equal(published[0].payload.token, '[REDACTED]');
  assert.equal(published[0].payload.code, 'BIZSIM_WEB_SEARCH_DENIED');
  assert.equal('extraUndefined' in published[0].payload, false, 'inspector payload must be strict JSON');
  assert.deepEqual(published[1], { topic: 'bizsim:raw', payload: { level: 'info', payload: 'plain-message' } });

  // Throwing logger + throwing inspector must stay fail-soft, while inspector still receives events when logger throws.
  let throwMirrorCalled = 0;
  const ctxThrowingLogger = {
    logger: {
      warn() { throw new Error('logger boom'); },
    },
    get(name) {
      if (name === 'inspector') {
        return {
          publish() {
            throwMirrorCalled += 1;
            throw new Error('inspector boom');
          },
        };
      }
      return null;
    },
  };
  assert.doesNotThrow(() => emitHostTrace(ctxThrowingLogger, 'bizsim:hitl', 'warn', { ok: true }));
  assert.equal(throwMirrorCalled, 1);

  // Absent inspector is silent
  assert.doesNotThrow(() => emitHostTrace({ logger: makeCordisLogger(), get: () => null }, 'bizsim:host', 'info', { ok: true }));

  // errorCode propagation in detectRuntimeToolSmells + installRuntimeToolObserver
  const directCode = detectRuntimeToolSmells(
    { name: 'read', arguments: { file_path: 'state.json' } },
    { isError: true, error: { code: 'FS_NOT_OBSERVED', message: 'must read first' }, content: [] },
    { runDir: '/work/proj/runs/case-demo', agentPreset: 'lead' },
  );
  assert.equal(directCode.find((s) => s.smell === 'tool-error')?.errorCode, 'FS_NOT_OBSERVED');

  const noCode = detectRuntimeToolSmells(
    { name: 'read', arguments: { file_path: 'state.json' } },
    { isError: true, content: [{ type: 'text', text: 'generic fail' }] },
    { runDir: '/work/proj/runs/case-demo', agentPreset: 'lead' },
  );
  assert.equal('errorCode' in noCode.find((s) => s.smell === 'tool-error'), false);

  const handlers = {};
  const observerPublished = [];
  installRuntimeToolObserver({
    logger: makeCordisLogger(),
    get: (name) => (name === 'inspector'
      ? { publish: (topic, payload) => observerPublished.push({ topic, payload }) }
      : null),
    on(event, fn) {
      handlers[event] = fn;
      return () => {};
    },
  }, () => '/work/proj/runs/case-demo');

  handlers['tools/result'](
    { name: 'web_fetch', arguments: { url: 'https://example.test/x' }, agent: { session: { header: { id: 's-1', agentPreset: 'lead' } } } },
    { isError: true, error: { message: 'denied', info: { name: 'BizSimPolicyError', code: 'BIZSIM_WEB_URL_NOT_APPROVED' } } },
  );
  assert.equal(observerPublished.at(-1)?.topic, 'bizsim:runtime');
  assert.equal(observerPublished.at(-1)?.payload?.errorCode, 'BIZSIM_WEB_URL_NOT_APPROVED');
});
