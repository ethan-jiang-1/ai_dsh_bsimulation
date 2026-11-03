#!/usr/bin/env node
/**
 * P3a real DSH page gate: a fresh, isolated DSH home + synthetic case + sanitized
 * session fixture, then page-replay opens the real Decision tab. No model and no
 * credentials are used.
 *
 *   node probes/e2e/dsh-page.mjs --dsh-bin /path/to/dsh [--out runtime/e2e/dsh-page/replay.png]
 *
 * Requires the npm `dsh` binary and Chrome. This is intentionally not part of
 * `pnpm test`; `pnpm test:page` is the model-free client-document gate.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { freshRun, writeAssessment, writeBasis, writeFinal, writeScenarios } from '../../tests/helpers/run.mjs';
import { readSessionText } from '../../packages/bizsim-pack/src/lib/session-log.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const flag = (name, fallback) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? fallback : fallback;
};
const dshBin = flag('--dsh-bin', process.env.DSH_BIN ?? null);
const out = path.resolve(flag('--out', 'runtime/e2e/dsh-page/replay.png'));
const keep = process.argv.includes('--keep');
const explicitHome = flag('--dsh-home', null);
const explicitWorkspace = flag('--workspace', null);
const signedIn = process.argv.includes('--signed-in');
if (!dshBin) throw new Error('--dsh-bin is required (the npm dsh executable, not the dev shim)');
if (!path.isAbsolute(dshBin) || !fs.existsSync(dshBin)) throw new Error(`--dsh-bin must be an existing absolute path: ${dshBin}`);

const SETUP = path.join(ROOT, 'packages/bizsim-pack/scripts/bsim/cli.mjs');
const CACHE_TEMPLATE = path.join(ROOT, 'tests/fixtures/page/session-cache.json');
const LOG_TEMPLATE = path.join(ROOT, 'tests/fixtures/page/session.v4.jsonl.zstd');
const PLACEHOLDER = '/fixture/case-fixture';
const SESSION_ID = 'session-p3a';
const SESSION_TITLE = 'P3A-FIXTURE session';

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: ROOT, encoding: 'utf8', timeout: 180000, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${path.basename(command)} ${args.join(' ')} failed (${result.status})\n${result.stdout ?? ''}\n${result.stderr ?? ''}`);
  }
  return result;
}

function writeSession(home, project, caseDir) {
  const cache = JSON.parse(fs.readFileSync(CACHE_TEMPLATE, 'utf8').replaceAll(PLACEHOLDER, caseDir));
  cache.record.identity.cwd = project;
  cache.record.rows.workingDirectory.val = caseDir;
  cache.record.rows.title.val = SESSION_TITLE;
  if (cache.record.rows.titleInput?.val?.first) cache.record.rows.titleInput.val.first.text = SESSION_TITLE;
  const cacheDir = path.join(home, 'storages/session_projcache/sessions');
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(path.join(cacheDir, `${SESSION_ID}.json`), `${JSON.stringify(cache, null, 2)}\n`);

  const log = readSessionText(LOG_TEMPLATE).replaceAll(PLACEHOLDER, caseDir).trimEnd();
  const [headerText, ...body] = log.split('\n');
  const header = JSON.parse(headerText);
  header.cwd = project;
  const last = body.length > 0 ? JSON.parse(body[body.length - 1]) : { seq: -1 };
  body.push(JSON.stringify({
    type: 'working-directory/change',
    seq: (last.seq ?? -1) + 1,
    time: Date.now(),
    data: { cwd: caseDir },
  }));
  const group = path.join(home, 'sessions', `--${project.replace(/^\//, '').replace(/[\/\\]/g, '-')}--`, SESSION_ID);
  fs.mkdirSync(group, { recursive: true });
  const frames = [zlib.zstdCompressSync(Buffer.from(`${JSON.stringify(header)}\n`))];
  frames.push(zlib.zstdCompressSync(Buffer.from(`${body.join('\n')}\n`)));
  fs.writeFileSync(path.join(group, 'session.v4.jsonl.zstd'), Buffer.concat(frames));

  const workspace = {
    unit: { name: 'workspace', version: 2 },
    global: { initialized: true, workspaceIds: ['fixture-workspace-0001'], archivedSessionIds: [], pinnedSessionIds: [] },
    tables: {
      workspaces: {
        'fixture-workspace-0001': {
          path: project,
          title: path.basename(project),
          sessionIds: [SESSION_ID],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      },
    },
  };
  fs.mkdirSync(path.join(home, 'storages'), { recursive: true });
  fs.writeFileSync(path.join(home, 'storages/workspace.json'), `${JSON.stringify(workspace, null, 2)}\n`);
}

function main() {
  const temporaryRoot = !explicitHome;
  const root = explicitHome ? path.dirname(path.resolve(explicitHome)) : fs.mkdtempSync(path.join(ROOT, 'runtime/p3a-'));
  const home = explicitHome ? path.resolve(explicitHome) : path.join(root, 'home');
  const project = explicitWorkspace ? path.resolve(explicitWorkspace) : path.join(root, 'cases');
  const caseDir = path.join(project, 'runs', 'case-fixture');
  fs.mkdirSync(path.dirname(caseDir), { recursive: true });
  fs.rmSync(caseDir, { recursive: true, force: true });

  if (!explicitHome) {
    const env = { ...process.env, DSH_HOME: home };
    run(dshBin, ['--profile', 'bizsim', '--from-default-profile', 'web', '--dump-config'], { env });
    run(dshBin, ['plugin', '--profile', 'bizsim', 'add', `link:${path.join(ROOT, 'packages/bizsim-pack')}`], { env });
    run(process.execPath, [SETUP, 'setup', '--home', home, '--workspace', project, '--dsh', dshBin, '--json']);
  } else if (!fs.existsSync(path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack'))) {
    throw new Error(`--dsh-home ${home} has no bizsim profile with dsh-bizsim-pack installed`);
  }
  const runDir = freshRun({ type: 'decision_review' });
  writeBasis(runDir);
  writeScenarios(runDir);
  writeAssessment(runDir);
  writeFinal(runDir);
  fs.cpSync(runDir, caseDir, { recursive: true });
  if (!signedIn) writeSession(home, project, caseDir);

  const port = String(3210 + Math.floor(Math.random() * 300));
  const cdpPort = String(9270 + Math.floor(Math.random() * 300));
  const replay = spawnSync(process.execPath, [
    path.join(ROOT, 'probes/e2e/page-replay.mjs'),
    '--dsh-home', home,
    '--dsh-bin', dshBin,
    '--no-overlays',
    '--profile', 'bizsim',
    '--workspace', project,
    '--bind-run', caseDir,
    '--bind-recent',
    ...(signedIn ? ['--no-session-click'] : ['--session', SESSION_TITLE.split(' ')[0]]),
    '--expect', '不进入',
    '--out', out,
    '--port', port,
    '--cdp-port', cdpPort,
  ], { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  const reportFile = path.join(path.dirname(out), 'report.json');
  let report = null;
  try { report = JSON.parse(fs.readFileSync(reportFile, 'utf8')); } catch { /* keep null */ }
  const checks = {
    exit: replay.status === 0,
    report: Boolean(report),
    surface: report?.surface === 'document',
    found: report?.found === true,
    session: report?.sessionClicked === true,
    decision: report?.decisionClicked === true,
    screenshot: Boolean(report?.screenshot && fs.existsSync(path.join(ROOT, report.screenshot))),
  };
  const summary = {
    ok: Object.values(checks).every(Boolean),
    mode: 'dsh-page',
    root: path.relative(ROOT, root),
    case: path.relative(ROOT, caseDir),
    report: path.relative(ROOT, reportFile),
    screenshot: report?.screenshot ?? null,
    checks,
    error: report?.error ?? (replay.status === 0 ? null : String(replay.stderr ?? '').slice(-500)),
  };
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(path.join(path.dirname(out), 'dsh-page-report.json'), `${JSON.stringify(summary, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  if (temporaryRoot && !keep && summary.ok) fs.rmSync(root, { recursive: true, force: true });
  if (!summary.ok) {
    process.stderr.write(`dsh-page: ${summary.error ?? 'see checks'}\n`);
    process.exitCode = 1;
  }
}

main();
