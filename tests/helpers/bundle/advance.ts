import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { basisDigest } from '../../../packages/bizsim-pack/src/lib/digest.ts'
import { latestDecision } from '../../../packages/bizsim-pack/src/lib/ledger.ts'
import { BP, bsim } from './env.ts'
import { writeBasis } from './basis.ts'
import { writeAssessment, writeScenarios } from './assessment.ts'
import { confirmFrame } from './frame.ts'
import { syncEvidenceHeaders } from './final.ts'
import { writePanel, writePevLane } from './panel.ts'
import { main as cliMain } from '../../../packages/bizsim-pack/scripts/bsim/cli-main.ts'
import { advance as advanceCmd } from '../../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts'
import { decide as decideCmd } from '../../../packages/bizsim-pack/scripts/bsim/commands/ledger.ts'
import { readStateDoc } from './state-doc.ts'

/**
 * In-process invocation of the real CLI `main(raw)` entry with isolated env and
 * captured stdout/stderr, matching `isDirectEntry()` error handling (exit 2 +
 * `bsim: ...`). Runs the exact command parser, flag schema, and handler in ~2ms
 * without spawning a Node subprocess for every branch/error matrix cell.
 * @param {string[]} argv
 * @param {Record<string, string | undefined>} [envOverrides]
 * @returns {Promise<{ status: number; stdout: string; stderr: string }>}
 */
export async function runCliInProcess(argv: string[], envOverrides: Record<string, string | undefined> = {}) {
  const prevEnv: Record<string, string | undefined> = {}
  for (const [k, v] of Object.entries(envOverrides)) {
    prevEnv[k] = Object.hasOwn(process.env, k) ? process.env[k] : undefined
    if (v === undefined) Reflect.deleteProperty(process.env, k)
    else process.env[k] = v
  }
  const prevExitCode = process.exitCode
  const origOut = process.stdout.write.bind(process.stdout)
  const origErr = process.stderr.write.bind(process.stderr)
  let stdout = ''
  let stderr = ''
  process.stdout.write = (chunk) => { stdout += String(chunk); return true }
  process.stderr.write = (chunk) => { stderr += String(chunk); return true }
  try {
    const code = await cliMain(argv)
    return { status: typeof code === 'number' ? code : 0, stdout, stderr }
  } catch (error) {
    stderr += `bsim: ${error instanceof Error ? error.message : String(error)}\n`
    return { status: 2, stdout, stderr }
  } finally {
    process.stdout.write = origOut
    process.stderr.write = origErr
    process.exitCode = prevExitCode
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) Reflect.deleteProperty(process.env, k)
      else process.env[k] = v
    }
  }
}

const templateCache = new Map<string, string>()
let cleanupRegistered = false

function registerTemplateCleanup(): void {
  if (cleanupRegistered) return
  cleanupRegistered = true
  process.once('exit', () => {
    for (const root of templateCache.values()) {
      try { fs.rmSync(root, { recursive: true, force: true }) } catch { /* best-effort tmp cleanup */ }
    }
    templateCache.clear()
  })
}

function envCacheKey() {
  return `${process.env.BSIM_HOME ?? ''}|${process.env.DSH_HOME ?? ''}|${process.env.BSIM_CASES ?? ''}`
}

function cloneTemplate(templateRoot: string): string {
  const freshRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cli-'))
  fs.cpSync(templateRoot, freshRoot, { recursive: true })
  return path.join(freshRoot, 'project', 'runs', 'case-run')
}

/**
 * Everything a `reviewed` advance needs: Basis, assessment row, scenarios.
 * @param {string} runDir
 * @returns {void}
 */
export function seedReviewed(runDir: string): void {
  writeBasis(runDir)
  writeAssessment(runDir)
  writeScenarios(runDir)
}

/**
 * Temp run bundle created through the real CLI `init` (optionally seeded).
 * @param {'quick_review' | 'decision_review' | 'validation'} [type]
 * @param {{ seed?: boolean }} [opts]
 * @returns {string}
 */
export function initViaCli(type = 'quick_review', { seed = false } = {}) {
  const key = `init:${type}:${seed ? '1' : '0'}:${envCacheKey()}`
  let templateRoot = templateCache.get(key)
  if (!templateRoot || !fs.existsSync(templateRoot)) {
    templateRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cli-tpl-'))
    const workspace = path.join(templateRoot, 'project')
    fs.mkdirSync(workspace, { recursive: true })
    const init = bsim(['init', '--workspace', workspace, '--slug', 'run', '--bp', BP, '--type', type])
    if (init.status !== 0) throw new Error(`init failed: ${init.stderr}`)
    const runDir = path.join(workspace, 'runs', 'case-run')
    if (seed) seedReviewed(runDir)
    templateCache.set(key, templateRoot)
    registerTemplateCleanup()
  }
  return cloneTemplate(templateRoot)
}

/**
 * Build one real-CLI run bundle once per `(key, env)` inside the current test
 * process and return an isolated `fs.cpSync` clone on every call. Preserves
 * 100% real CLI artifacts without repeating multi-subprocess fixture setup.
 * @param {string} key
 * @param {() => string} buildRunDir
 * @returns {string}
 */
export function cachedCliTemplate(key: string, buildRunDir: () => unknown): string {
  const cacheKey = `custom:${key}:${envCacheKey()}`
  let templateRoot = templateCache.get(cacheKey)
  if (!templateRoot || !fs.existsSync(templateRoot)) {
    const runDir = String(buildRunDir())
    templateRoot = path.dirname(path.dirname(path.dirname(runDir)))
    templateCache.set(cacheKey, templateRoot)
    registerTemplateCleanup()
  }
  return cloneTemplate(templateRoot)
}

/**
 * Synchronous in-process CLI advance using the real `decide.run` and
 * `advance.run` command handlers. Used to build cached templates in ~50ms
 * instead of spawning 6 Node subprocesses per test file.
 */
function advanceTemplateInProcess(runDir: string, phases: string[]): unknown {
  const origOut = process.stdout.write.bind(process.stdout)
  const origErr = process.stderr.write.bind(process.stderr)
  process.stdout.write = () => true
  process.stderr.write = () => true
  try {
    for (const phase of phases) {
      if (phase === 'framed') confirmFrame(runDir)
      if (phase === 'simulated') {
        decideCmd.run({
          positional: ['decide', runDir],
          flags: { type: 'basis_authorize', option: 'approve', digest: basisDigest(runDir), owner: 'operator' },
        })
      }
      if (phase === 'candidates') {
        decideCmd.run({
          positional: ['decide', runDir],
          flags: { type: 'review_route', option: 'candidates', owner: 'operator' },
        })
      }
      if (phase === 'closed') {
        const route = latestDecision(runDir, 'review_route', ['reviewed'])
        const state = readStateDoc(runDir)
        const candidateClose = route?.option === 'candidates' && state.phase === 'validated' && state.run_type === 'decision_review'
        if (!candidateClose) {
          decideCmd.run({
            positional: ['decide', runDir],
            flags: { type: 'review_route', option: 'finalize', owner: 'operator' },
          })
        }
      }
      syncEvidenceHeaders(runDir)
      advanceCmd.run({ positional: ['advance', runDir], flags: { to: phase } })
    }
    return runDir
  } finally {
    process.stdout.write = origOut
    process.stderr.write = origErr
  }
}

/**
 * Isolated reviewed run cloned from a single real-CLI `init` + `advance`
 * template per process. Preserves 100% real CLI artifacts while avoiding
 * repeating 6 child-process spawns inside every single test case.
 * @param {'quick_review' | 'decision_review' | 'validation'} [type]
 * @param {string[]} [phases]
 * @returns {string}
 */
export function reviewedViaCli(type = 'quick_review', phases = ['framed', 'basis', 'simulated', 'reviewed']) {
  return cachedCliTemplate(`reviewed:${type}:${phases.join(',')}`, () => {
    const runDir = initViaCli(type, { seed: true })
    return advanceTemplateInProcess(runDir, phases)
  })
}

/**
 * Isolated `decision_review` (or specified type) run advanced through real CLI
 * `simulated` → panel + passing PEV-A lane → `reviewed`, cached once per process.
 * @param {'quick_review' | 'decision_review' | 'validation'} [type]
 * @returns {string}
 */
export function decisionReviewedViaCli(type = 'decision_review') {
  return cachedCliTemplate(`decision-reviewed:${type}`, () => {
    const runDir = initViaCli(type, { seed: true })
    advanceTemplateInProcess(runDir, ['framed', 'basis', 'simulated'])
    writePanel(runDir)
    writePevLane(runDir, 'pev/a', 1, 'pass')
    syncEvidenceHeaders(runDir)
    return advanceTemplateInProcess(runDir, ['reviewed'])
  })
}

/**
 * Advance through the CLI, seeding the human decisions a happy path needs.
 * @param {string} runDir
 * @param {string[]} phases
 * @returns {string}
 */
export function advanceViaCli(runDir: string, phases: string[]): unknown {
  for (const phase of phases) {
    if (phase === 'framed') confirmFrame(runDir)
    if (phase === 'simulated') {
      const result = bsim(['decide', runDir, '--type', 'basis_authorize', '--option', 'approve', '--digest', basisDigest(runDir), '--owner', 'operator'])
      if (result.status !== 0) throw new Error(`basis_authorize: ${result.stderr}`)
    }
    if (phase === 'candidates') {
      const result = bsim(['decide', runDir, '--type', 'review_route', '--option', 'candidates', '--owner', 'operator'])
      if (result.status !== 0) throw new Error(`review_route: ${result.stderr}`)
    }
    if (phase === 'closed') {
      const route = latestDecision(runDir, 'review_route', ['reviewed'])
      const state = readStateDoc(runDir)
      const candidateClose = route?.option === 'candidates' && state.phase === 'validated' && state.run_type === 'decision_review'
      if (!candidateClose) {
        const result = bsim(['decide', runDir, '--type', 'review_route', '--option', 'finalize', '--owner', 'operator'])
        if (result.status !== 0) throw new Error(`review_route: ${result.stderr}`)
      }
    }
    syncEvidenceHeaders(runDir)
    const result = bsim(['advance', runDir, '--to', phase])
    if (result.status !== 0) throw new Error(`${phase}: ${result.stderr}`)
  }
  return runDir
}
