#!/usr/bin/env node
/**
 * Controlled observation: the signed-in real page renders the Decision
 * document for a current-shape run.
 *
 *   DSH_HOME?=runtime/harness-home pnpm test:page:decision
 *
 * Requires a home with provider credentials and the `bizsim` profile (the
 * operator's dev home). It is NOT a keyless gate and never runs in CI.
 *
 * The page uses its remembered workspace. If that workspace is itself a legacy
 * run directory, this probe temporarily removes its `state.json` so the page
 * treats it as a project with `<workspace>/runs`, binds the fixture run, and
 * restores the file afterwards. This is fixture plumbing, not product state.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const flag = (name, fallback) => {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? fallback : fallback;
};
const home = path.resolve(flag('--dsh-home', path.join(ROOT, 'runtime/harness-home')));
const workspace = path.resolve(flag('--workspace', path.join(ROOT, 'runtime/workspaces/page-decision/project')));
// Its own output directory: this probe and dsh-page both wrap page-replay, and
// a shared default would leave one overwritable report.json for two verdicts.
const out = path.resolve(flag('--out', 'runtime/e2e/decision/replay.png'));
const dshBin = path.resolve(flag('--dsh-bin', process.env.DSH_BIN ?? execFileSync('which', ['dsh'], { encoding: 'utf8' }).trim()));

if (!fs.existsSync(path.join(home, '.credentials.yaml'))) throw new Error(`${home} has no .credentials.yaml; pass a signed-in --dsh-home`);
if (!fs.existsSync(path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack'))) throw new Error(`${home} has no bizsim profile with dsh-bizsim-pack installed`);
fs.mkdirSync(workspace, { recursive: true });

const stateFile = path.join(workspace, 'state.json');
const backup = stateFile && fs.existsSync(stateFile) ? path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-decision-')), 'state.json') : null;
if (backup) fs.copyFileSync(stateFile, backup);
if (backup) fs.rmSync(stateFile, { force: true });

try {
  const reportFile = path.join(path.dirname(out), 'dsh-page-report.json');
  fs.rmSync(reportFile, { force: true });
  const result = spawnSync(process.execPath, [
    path.join(ROOT, 'probes/e2e/dsh-page.mjs'),
    '--dsh-bin', dshBin,
    '--dsh-home', home,
    '--workspace', workspace,
    '--signed-in',
    '--out', out,
  ], { cwd: ROOT, encoding: 'utf8', timeout: 180000 });
  let report = null;
  try { report = JSON.parse(fs.readFileSync(reportFile, 'utf8')); } catch { /* keep null */ }
  const summary = {
    ok: Boolean(report?.ok && result.status === 0),
    mode: 'decision-signedin',
    home,
    workspace,
    case: report?.case ?? null,
    report: path.relative(ROOT, reportFile),
    screenshot: report?.screenshot ?? null,
    checks: report?.checks ?? null,
    error: report?.error ?? (result.status === 0 ? null : String(result.stderr ?? '').slice(-500)),
  };
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  if (!summary.ok) process.exitCode = 1;
} finally {
  if (backup) fs.copyFileSync(backup, stateFile);
  fs.rmSync(path.join(workspace, 'runs', 'case-fixture'), { recursive: true, force: true });
}
