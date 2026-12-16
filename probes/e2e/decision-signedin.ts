#!/usr/bin/env node
/**
 * Controlled observation: the signed-in real page renders the Decision
 * document for a current-shape run.
 *
 *   pnpm test:page:decision
 *
 * Requires provider credentials and the `bizsim` profile. By default it uses
 * the disposable E2E sandbox (`runtime/workspaces/e2e-sandbox/`), copying the
 * operator's credential references once; pass `--dsh-home` to target another
 * home explicitly. It is NOT a keyless gate and never runs in CI.
 *
 * The page uses its remembered workspace. When `--workspace` is omitted, this
 * probe resolves the active workspace registered in `<home>/storages/workspace.json`
 * (`defaultWorkspaceId` or the first existing registered directory), falling
 * back to the sandbox workspace `runtime/workspaces/e2e-sandbox/e2e` when none
 * is registered.
 * If that workspace is itself a legacy run directory, this probe temporarily
 * removes its `state.json` so the page treats it as a project with
 * `<workspace>/runs`, binds the fixture run, and restores the file afterwards.
 * This is fixture plumbing, not product state.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { e2eSandboxPaths, ensureE2eHome } from '../../tools/dev/lib/e2e-sandbox.ts'
import { flag, optionalFlag, readRecord, readTextOrNull } from './shared.ts'

const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))

/** The page-replay report a wrapper reads back from disk. */
interface ReplayReport {
  ok?: boolean
  case?: string | null
  screenshot?: string | null
  checks?: Record<string, boolean> | null
  error?: string | null
}

function isExistingDir(candidate: unknown): candidate is string {
  if (typeof candidate !== 'string' || candidate.trim() === '') return false
  try {
    return fs.statSync(candidate).isDirectory()
  } catch {
    return false
  }
}

/**
 * Resolve the target workspace for a signed-in home: explicit `--workspace`
 * wins; otherwise pick the home's registered `defaultWorkspaceId` (or first
 * existing registered workspace) from `storages/workspace.json` so the page's
 * remembered workspace matches `--bind-run` without cross-workspace 400 refusal.
 */
export function resolveSignedInWorkspace(
  home: string,
  explicitWorkspace: string | null | undefined,
  root: string = ROOT,
): string {
  if (typeof explicitWorkspace === 'string' && explicitWorkspace.trim() !== '') {
    return path.resolve(explicitWorkspace)
  }
  const fallback = e2eSandboxPaths(root).workspace
  const storageFile = path.join(home, 'storages/workspace.json')
  try {
    const raw = readRecord(JSON.parse(fs.readFileSync(storageFile, 'utf8')))
    const workspaces = readRecord(raw?.tables)?.workspaces
    const registry = readRecord(workspaces)
    if (registry) {
      const globals = readRecord(raw?.global)
      const preferredId = globals?.defaultWorkspaceId
      const preferredPath = readRecord(registry[readTextOrNull(preferredId) ?? ''])?.path
      if (typeof preferredId === 'string' && isExistingDir(preferredPath)) {
        return path.resolve(preferredPath)
      }
      const rawIds = globals?.workspaceIds
      const orderedIds = Array.isArray(rawIds) ? rawIds as unknown[] : []
      for (const id of [...orderedIds, ...Object.keys(registry)]) {
        const candidate = readRecord(registry[readTextOrNull(id) ?? ''])?.path
        if (isExistingDir(candidate)) return path.resolve(candidate)
      }
    }
  } catch {
    // Missing or unreadable workspace.json falls back cleanly to the dedicated probe directory.
  }
  return fallback
}

function main(): void {
  const explicitHome = optionalFlag('--dsh-home')
  const home = path.resolve(explicitHome ?? e2eSandboxPaths(ROOT).home)
  const workspace = resolveSignedInWorkspace(home, optionalFlag('--workspace'), ROOT)
  // Its own output directory: this probe and dsh-page both wrap page-replay, and
  // a shared default would leave one overwritable report.json for two verdicts.
  const out = path.resolve(flag('--out', 'runtime/e2e/decision/replay.png'))
  const dshBin = path.resolve(flag('--dsh-bin', process.env.DSH_BIN ?? execFileSync('which', ['dsh'], { encoding: 'utf8' }).trim()))

  if (!explicitHome) ensureE2eHome({ root: ROOT, dshBin })
  if (!fs.existsSync(path.join(home, '.credentials.yaml'))) throw new Error(`${home} has no .credentials.yaml; pass a signed-in --dsh-home`)
  if (!fs.existsSync(path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack'))) throw new Error(`${home} has no bizsim profile with dsh-bizsim-pack installed`)
  fs.mkdirSync(workspace, { recursive: true })

  const stateFile = path.join(workspace, 'state.json')
  const backup = stateFile && fs.existsSync(stateFile) ? path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-decision-')), 'state.json') : null
  if (backup) fs.copyFileSync(stateFile, backup)
  if (backup) fs.rmSync(stateFile, { force: true })

  try {
    const reportFile = path.join(path.dirname(out), 'dsh-page-report.json')
    fs.rmSync(reportFile, { force: true })
    const result = spawnSync(process.execPath, [
      '--import', 'tsx/esm',
      path.join(ROOT, 'probes/e2e/dsh-page.ts'),
      '--dsh-bin', dshBin,
      '--dsh-home', home,
      '--workspace', workspace,
      '--signed-in',
      '--out', out,
    ], { cwd: ROOT, encoding: 'utf8', timeout: 180000 })
    let report: ReplayReport | null = null
    try { report = JSON.parse(fs.readFileSync(reportFile, 'utf8')) as ReplayReport } catch { /* keep null */ }
    const summary = {
      ok: Boolean(report?.ok && result.status === 0),
      mode: 'decision-signedin',
      home,
      workspace,
      case: report?.case ?? null,
      report: path.relative(ROOT, reportFile),
      screenshot: report?.screenshot ?? null,
      checks: report?.checks ?? null,
      error: report?.error ?? (result.status === 0 ? null : result.stderr.slice(-500)),
    }
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`)
    if (!summary.ok) process.exitCode = 1
  } finally {
    if (backup) fs.copyFileSync(backup, stateFile)
    fs.rmSync(path.join(workspace, 'runs', 'case-fixture'), { recursive: true, force: true })
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
